// the text pages (seo.mjs: submit, about, makers, tools ...): the same round icons as on the main page.
// Light or dark as chosen on the site (localStorage "theme", the site starts light); search and favorites open on the main page.
(() => {
  const root = document.documentElement;
  try { const t = localStorage.getItem("theme"); if (t === "dark" || t === "light") root.dataset.theme = t; } catch {}
  const svg = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const MOON = svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
  const SUN = svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
  const show = (b) => { const d = root.dataset.theme === "dark"; b.innerHTML = d ? SUN : MOON; b.title = d ? "Switch to light mode" : "Switch to dark mode"; b.setAttribute("aria-label", b.title); };
  document.addEventListener("DOMContentLoaded", () => {
    const b = document.getElementById("themeBtn"); if (!b) return;
    show(b);
    b.addEventListener("click", () => { const t = root.dataset.theme === "dark" ? "light" : "dark"; root.dataset.theme = t; try { localStorage.setItem("theme", t); } catch {} show(b); });
  });
})();
