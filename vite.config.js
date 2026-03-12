import { defineConfig } from 'vite'

// Script injected into every proxied HTML page.
// It intercepts link clicks & form submissions so navigation stays inside the proxy.
const INJECTED_SCRIPT = `
<script data-proxy-helper>
(function(){
  // Intercept link clicks → route through proxy
  document.addEventListener('click', function(e) {
    var a = e.target.closest('a[href]');
    if (!a) return;
    var h = a.href;
    if (!h || h.startsWith('javascript:') || h.startsWith('#') || h.startsWith('mailto:') || h.startsWith('blob:')) return;
    if (h.startsWith('http://') || h.startsWith('https://')) {
      e.preventDefault();
      e.stopPropagation();
      window.location.href = '/proxy/' + encodeURIComponent(h);
    }
  }, true);

  // Intercept form submissions → route through proxy
  document.addEventListener('submit', function(e) {
    var form = e.target;
    var action = form.action || window.location.href;
    if (action && (action.startsWith('http://') || action.startsWith('https://'))) {
      e.preventDefault();
      var fd = new FormData(form);
      var qs = new URLSearchParams(fd).toString();
      var sep = action.includes('?') ? '&' : '?';
      window.location.href = '/proxy/' + encodeURIComponent(action + sep + qs);
    }
  }, true);

  // Intercept window.open → route through proxy
  var origOpen = window.open;
  window.open = function(url) {
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
      window.location.href = '/proxy/' + encodeURIComponent(url);
      return null;
    }
    return origOpen.apply(this, arguments);
  };
})();
</script>
`;

function iframeProxyPlugin() {
  return {
    name: 'iframe-proxy',
    configureServer(server) {
      server.middlewares.use('/proxy', async (req, res) => {
        const raw = req.url.slice(1);
        const targetUrl = decodeURIComponent(raw);

        if (!targetUrl || !targetUrl.startsWith('http')) {
          res.statusCode = 400;
          res.end('Usage: /proxy/<encoded-url>');
          return;
        }

        try {
          const response = await fetch(targetUrl, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ' +
                'AppleWebKit/537.36 (KHTML, like Gecko) ' +
                'Chrome/124.0.0.0 Safari/537.36',
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              'Accept-Language': 'en-US,en;q=0.9',
              'Accept-Encoding': 'identity',
            },
            redirect: 'follow',
          });

          // Headers to strip
          const skipHeaders = new Set([
            'x-frame-options',
            'content-security-policy',
            'content-security-policy-report-only',
            'content-encoding',
            'content-length',
            'transfer-encoding',
            'strict-transport-security',
          ]);

          for (const [key, value] of response.headers.entries()) {
            if (!skipHeaders.has(key.toLowerCase())) {
              try { res.setHeader(key, value); } catch (_) {}
            }
          }

          const contentType = response.headers.get('content-type') || '';

          if (contentType.includes('text/html')) {
            let html = await response.text();

            // Inject <base> tag so relative URLs resolve to the original site
            const urlObj = new URL(targetUrl);
            const baseHref = urlObj.origin + '/';
            const baseTag = `<base href="${baseHref}">`;

            if (/<head[^>]*>/i.test(html)) {
              html = html.replace(/<head([^>]*)>/i, `<head$1>${baseTag}`);
            } else {
              html = baseTag + html;
            }

            // Inject navigation interceptor script before </body>
            if (/<\/body>/i.test(html)) {
              html = html.replace(/<\/body>/i, INJECTED_SCRIPT + '</body>');
            } else {
              html += INJECTED_SCRIPT;
            }

            res.setHeader('Content-Type', contentType);
            res.end(html);
          } else {
            const buf = Buffer.from(await response.arrayBuffer());
            res.end(buf);
          }
        } catch (err) {
          res.statusCode = 502;
          res.end(`
            <html><body style="font-family:system-ui;background:#1a0033;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;flex-direction:column">
              <h2 style="color:#ff00ff">⚠ Could not load this site</h2>
              <p style="color:#aaa">${err.message}</p>
              <p style="color:#666;font-size:12px">${targetUrl}</p>
            </body></html>
          `);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [iframeProxyPlugin()],
});
