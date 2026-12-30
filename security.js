/*
 * Client-side anti-debugging deterrent.
 * IMPORTANT: this is NOT a security boundary. Secrets are protected because
 * the AM logic/credentials live only in Vercel serverless functions.
 */
(() => {
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const block = e => e.preventDefault();

  // Deterrent copy/context-menu: halaman publik tetap diblok,
  // tapi /admin, form, kode, dan elemen [data-selectable] boleh di-select/salin.
  const isAdmin = () => location.pathname.replace(/\/$/, '') === '/admin';
  const allowSelect = t => {
    if (isAdmin()) return true;
    const el = t && t.nodeType === 1 ? t : (t && t.parentElement);
    return !!(el && el.closest && el.closest('input,textarea,code,pre,[data-selectable]'));
  };
  const markAdmin = () => document.body && document.body.classList.toggle('is-admin', isAdmin());
  if (document.body) markAdmin(); else document.addEventListener('DOMContentLoaded', markAdmin);
  document.addEventListener('contextmenu', e => { if (!allowSelect(e.target)) block(e); });
  document.addEventListener('selectstart', e => { if (!allowSelect(e.target)) block(e); });

  document.addEventListener('keydown', e => {
    const k = String(e.key).toLowerCase();
    const devtools = e.key === 'F12' ||
      (e.ctrlKey && e.shiftKey && ['i','j','c'].includes(k)) ||
      (e.ctrlKey && e.shiftKey && e.key === 'I') ||
      (e.ctrlKey && k === 'u');

    if (devtools) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  // Cheap debugger timing deterrent. Disabled on touch devices to avoid false positives.
  let warned = false;
  setInterval(() => {
    if (isTouch || warned) return;
    const start = performance.now();
    debugger;
    if (performance.now() - start > 120) {
      warned = true;
      document.documentElement.dataset.debug = '1';
      console.warn('Developer tools detected.');
    }
  }, 1500);
})();
