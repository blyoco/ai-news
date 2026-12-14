// the text pages (seo.mjs: submit, about, makers, tools ...) have the menu of the main page itself (<header> and /* MENU */ in index.html).
// The main page's own script makes its buttons work there; here the same three buttons: search and favorites open on the main page,
// light/dark works as on the main page (localStorage "theme"; the early script in the head already set it).
// And the words: in the language the visitor chose on the main page (localStorage "lang", the same public/ui-<language>.json).
(() => {
  const root = document.documentElement;
  // ---------- the visitor's language ----------
  // a word that is missing stays as the server wrote it (English). Translations are only ever put in as text:
  // data-ix may hold <1>..</1> slots, which stand for the links and bold words the server wrote there (the nth child element, its href stays);
  // <1/> keeps that element as it is (a name, an e-mail address)
  let lang = "", UI = {};
  try { lang = localStorage.getItem("lang") || ""; } catch {}
  const V = root.dataset.v || "";
  let plr = null;
  const plural = (n) => { try { plr ||= new Intl.PluralRules(lang); } catch { plr = new Intl.PluralRules("en"); } return plr.select(n); };
  const word = (k, n) => { let v = UI[k]; if (v && typeof v === "object") v = v[plural(n)] ?? v.other; return typeof v === "string" && v !== "" ? v : null; };
  const fill = (s, p) => s.replace(/\{(\w+)\}/g, (m, x) => (Object.prototype.hasOwnProperty.call(p, x) ? String(p[x]) : m));
  // for other scripts (submit.js): the text in the visitor's language, or the English that was given
  window.aiT = (k, en, p = {}) => { const w = word(k, p.n ?? 0); return fill(w ?? en, p); };
  const vars = (el) => { try { const v = JSON.parse(el.dataset.iv || "{}"), k = JSON.parse(el.dataset.ik || "{}"), en = JSON.parse(el.dataset.ien || "{}"); for (const x of Object.keys(k)) v[x] = word(k[x], 0) ?? en[x] ?? ""; return v; } catch { return {}; } };
  const kids = new WeakMap();
  function mix(el, s) {
    if (!kids.has(el)) kids.set(el, [...el.children].map((c) => c.cloneNode(true)));
    const ks = kids.get(el), out = [], re = /<(\d)>([\s\S]*?)<\/\1>|<(\d)\/>/g;
    let at = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > at) out.push(document.createTextNode(s.slice(at, m.index)));
      const c = ks[Number(m[1] || m[3]) - 1]?.cloneNode(true);
      if (!c) out.push(document.createTextNode(m[2] || ""));
      else { if (m[1] && !c.children.length) c.textContent = m[2]; out.push(c); }
      at = re.lastIndex;
    }
    if (at < s.length) out.push(document.createTextNode(s.slice(at)));
    el.replaceChildren(...out);
  }
  function paint() {
    if (!lang) return;
    root.lang = lang;
    // Arabic reads from right to left: the text of the page (the menu stays as on the main page)
    const m = document.querySelector("main"); if (m) { if (lang === "ar") m.dir = "rtl"; else m.removeAttribute("dir"); }
    for (const el of document.querySelectorAll("[data-i], [data-ix], [data-ih]")) {
      const k = el.dataset.i ?? el.dataset.ix ?? el.dataset.ih, v = vars(el), w = word(k, v.n ?? 0);
      if (w === null) continue;
      if (el.dataset.i !== undefined) el.textContent = fill(w, v);
      else mix(el, fill(w.replace(/<(\/?)b>/g, ""), v));
    }
    for (const [a, set] of [["ia", (el, t) => el.setAttribute("aria-label", t)], ["it", (el, t) => { el.title = t; }], ["ip", (el, t) => { el.placeholder = t; }]])
      for (const el of document.querySelectorAll(`[data-${a}]`)) { const w = word(el.dataset[a], 0); if (w !== null) set(el, w); }
    const t = document.querySelector("#themeBtn"); if (t) showTheme(t);
    document.dispatchEvent(new Event("ainevia:words"));
  }
  if (lang) {
    let fresh = false;
    try { const s = JSON.parse(localStorage.getItem("ui:" + lang) || "null"); if (s?.d && typeof s.d === "object" && !Array.isArray(s.d)) { UI = s.d; fresh = !!V && s.v === V; } } catch {}
    if (!fresh) fetch(`/ui-${encodeURIComponent(lang)}.json?v=${encodeURIComponent(V)}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d || typeof d !== "object" || Array.isArray(d)) return;
      UI = d; if (V) try { localStorage.setItem("ui:" + lang, JSON.stringify({ v: V, d })); } catch {}
      if (document.readyState === "loading") return; paint();
    }).catch(() => {});
  }
  // ---------- the buttons ----------
  const ICON = (d) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const MOON = ICON('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
  const SUN = ICON('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
  const isDark = () => root.dataset.theme === "dark";
  function showTheme(b) { const d = isDark(); b.innerHTML = d ? SUN : MOON; b.title = d ? aiT("toLight", "Switch to light mode") : aiT("toDark", "Switch to dark mode"); b.setAttribute("aria-label", b.title); }
  document.addEventListener("DOMContentLoaded", () => {
    const $ = (s) => document.querySelector(s), t = $("#themeBtn");
    $("#qBtn")?.addEventListener("click", () => { location.href = "/#search"; });
    $("#favBtn")?.addEventListener("click", () => { location.href = "/#favorites"; });
    if (t) {
      showTheme(t);
      t.addEventListener("click", () => { const v = isDark() ? "light" : "dark"; root.dataset.theme = v; try { localStorage.setItem("theme", v); } catch {} showTheme(t); });
    }
    paint();
  });
})();
