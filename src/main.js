import './style.css'

const room = document.querySelector('.room');

/* ── Mouse-driven rotation ─────────────────────────── */
let mx = 0, my = 0, sx = 0, sy = 0;
let focusActive = false;   // true while a face is focused (full-screen)

document.addEventListener('mousemove', (e) => {
  if (focusActive) return;  // don't rotate while focused
  mx = (e.clientX / window.innerWidth  - 0.5) * 2;   // -1 … +1
  my = (e.clientY / window.innerHeight - 0.5) * 2;
});

function animate() {
  requestAnimationFrame(animate);
  if (focusActive) return;

  sx += (mx - sx) * 0.04;
  sy += (my - sy) * 0.04;

  // Subtle rotation so the room feels alive, but all 5 walls stay visible
  const rotY =  sx * 15;    // max ±15° left-right
  const rotX = -sy * 10;    // max ±10° up-down

  room.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg)`;
}
animate();

/* ── Helper: route URL through local Vite proxy ────── */
function proxyUrl(url) {
  // YouTube videos → embed (works natively)
  const yt = url.match(
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i
  );
  if (yt) return `https://www.youtube.com/embed/${yt[1]}?autoplay=1`;

  // Everything else → local proxy
  return '/proxy/' + encodeURIComponent(url);
}

/* ── Load default sites on page load ───────────────── */
document.querySelectorAll('.face[data-face]').forEach(face => {
  const iframe = face.querySelector('.browser-frame');
  const defaultUrl = iframe?.dataset.url;
  if (iframe && defaultUrl) {
    iframe.src = proxyUrl(defaultUrl);
  }
});

/* ── URL Navigation ────────────────────────────────── */
const urlInput  = document.getElementById('global-url');
const goBtn     = document.getElementById('global-go');
const selScreen = document.getElementById('screen-selector');

function loadSite() {
  let url = urlInput.value.trim();
  if (!url) return;

  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
    urlInput.value = url;
  }

  const face = document.querySelector(`.face[data-face="${selScreen.value}"]`);
  if (!face) return;

  const iframe = face.querySelector('.browser-frame');
  if (iframe) iframe.src = proxyUrl(url);
}

goBtn.addEventListener('click', loadSite);
urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') loadSite(); });

/* ── Focus Overlay (click a face → fullscreen interactive view) ── */
const focusOverlay = document.getElementById('focus-overlay');
const focusIframe  = document.getElementById('focus-iframe');
const focusLabel   = document.getElementById('focus-label');
const focusUrl     = document.getElementById('focus-url');
const focusClose   = document.getElementById('focus-close');

function openFocus(face) {
  const iframe = face.querySelector('.browser-frame');
  if (!iframe || !iframe.src) return;

  const faceName = face.dataset.face?.toUpperCase() || 'SCREEN';
  const originalUrl = iframe.dataset.url || '';

  focusLabel.textContent = faceName;
  focusUrl.textContent = originalUrl;

  // Load the same proxied URL in the focus iframe
  focusIframe.src = iframe.src;

  focusOverlay.classList.add('active');
  focusActive = true;
}

function closeFocus() {
  focusOverlay.classList.remove('active');
  focusIframe.src = '';   // stop loading / free resources
  focusActive = false;
}

// Click a face → open it fullscreen
document.querySelectorAll('.face[data-face]').forEach(face => {
  face.addEventListener('click', (e) => {
    // Don't fire if clicking on the iframe itself (shouldn't happen due to pointer-events:none)
    if (e.target.tagName === 'IFRAME') return;
    openFocus(face);
  });
});

// Close button
focusClose.addEventListener('click', closeFocus);

// Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && focusActive) closeFocus();
});
