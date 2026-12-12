// the text pages (seo.mjs: submit, about, makers, tools ...) have the menu of the main page itself (<header> and /* MENU */ in index.html).
// The main page's own script makes its buttons work there; here the same three buttons: search and favorites open on the main page,
// light/dark works as on the main page (localStorage "theme"; the early script in the head already set it).
(() => {
  const root = document.documentElement;
  const ICON = (d) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const MOON = ICON('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
  const SUN = ICON('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
  const isDark = () => root.dataset.theme === "dark";
  const showTheme = (b) => { const d = isDark(); b.innerHTML = d ? SUN : MOON; b.title = d ? "Switch to light mode" : "Switch to dark mode"; b.setAttribute("aria-label", b.title); };
  document.addEventListener("DOMContentLoaded", () => {
    const $ = (s) => document.querySelector(s), t = $("#themeBtn");
    $("#qBtn")?.addEventListener("click", () => { location.href = "/#search"; });
    $("#favBtn")?.addEventListener("click", () => { location.href = "/#favorites"; });
    if (!t) return;
    showTheme(t);
    t.addEventListener("click", () => { const v = isDark() ? "light" : "dark"; root.dataset.theme = v; try { localStorage.setItem("theme", v); } catch {} showTheme(t); });
  });
})();
