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
  // the example tags (seo.mjs, tagBox): a tap copies one, "Copy all" copies the whole row
  document.addEventListener("click", async (e) => {
    const b = e.target.closest?.(".tgc"); if (!b) return;
    const s = b.closest(".tgs").nextElementSibling.querySelector("[role=status]"), one = b.classList.contains("all") ? "" : b.dataset.tag + " ";
    let ok = true; try { await navigator.clipboard.writeText(b.dataset.tag); } catch { ok = false; }
    s.textContent = ok ? one + window.aiT("shCopied", "Copied ✓") : b.dataset.tag;   // no copying here: then the text itself, to select by hand
    b.classList.add("on"); setTimeout(() => b.classList.remove("on"), 2500);
  });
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
    // the bell: glows while the newest update (data-u, filled in by the build) has not been seen; the list itself opens on the main page
    const wb = $("#wnBtn");
    if (wb) {
      let seen = ""; try { seen = localStorage.getItem("wnSeen") || ""; } catch {}
      wb.classList.toggle("new", /^upd_\w{7}$/.test(wb.dataset.u || "") && seen !== wb.dataset.u);
      wb.addEventListener("click", () => { location.href = "/#site-updates"; });
    }
    $("#favBtn")?.addEventListener("click", () => { location.href = "/#favorites"; });
    if (t) {
      showTheme(t);
      t.addEventListener("click", () => { const v = isDark() ? "light" : "dark"; root.dataset.theme = v; try { localStorage.setItem("theme", v); } catch {} showTheme(t); });
    }
    paint();
    // the globe: the list of languages. A choice is kept like on the main page (localStorage "lang"), then the page loads again in it
    const m = $("#langMenu"), lb = $("#langBtn");
    const menu = (open) => {
      if (!m || !lb) return;
      if (open) for (const x of m.querySelectorAll("button")) x.setAttribute("aria-checked", String(x.dataset.lang === lang));
      m.hidden = !open; lb.setAttribute("aria-expanded", String(open));
      if (open) m.querySelector('[aria-checked="true"]')?.focus();
    };
    const choose = (v) => { try { localStorage.setItem("lang", v); localStorage.setItem("langAsked2", "1"); } catch {} if (v !== lang) location.reload(); };
    lb?.addEventListener("click", (e) => { e.stopPropagation(); menu(m.hidden); });
    m?.addEventListener("click", (e) => { const x = e.target.closest("button[data-lang]"); if (x) { menu(false); choose(x.dataset.lang); } });
    document.addEventListener("click", (e) => { if (m && !m.hidden && !e.target.closest("#langMenu")) menu(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && m && !m.hidden) { menu(false); lb.focus(); } });
    ask(m);
  });
  // a visitor whose browser speaks one of our languages and who never chose: asked once, in that language, at the top of the page
  async function ask(m) {
    let asked = "", chosen = null; try { asked = localStorage.getItem("langAsked2") || ""; chosen = localStorage.getItem("lang"); } catch { return; }
    if (lang || asked || chosen !== null || !m) return;
    const nav = (navigator.language || "").toLowerCase(), code = nav.startsWith("zh") ? (/^zh-(tw|hk|mo|hant)/.test(nav) ? "zh-TW" : "zh-CN") : nav.split("-")[0];
    const b = code && [...m.querySelectorAll("button[data-lang]")].find((x) => x.dataset.lang === code); if (!b) return;
    const name = b.textContent;
    let d = null; try { const r = await fetch(`/ui-${encodeURIComponent(code)}.json?v=${encodeURIComponent(V)}`); d = r.ok ? await r.json() : null; } catch {}
    if (!d || typeof d !== "object") return;
    try { localStorage.setItem("langAsked2", "1"); } catch {}
    const q = typeof d.suggestPage === "string" ? d.suggestPage : "See this page in {lang}?", sh = typeof d.showIn === "string" ? d.showIn : "Show in {lang}";
    const box = document.createElement("div"), p = document.createElement("p"), bs = document.createElement("span"), y = document.createElement("button"), n = document.createElement("button");
    box.className = "lask"; box.lang = code; if (code === "ar") box.dir = "rtl";
    p.textContent = "🌐 " + q.replace("{lang}", name); y.type = n.type = "button"; y.textContent = sh.replace("{lang}", name); n.textContent = "English"; n.lang = "en";
    y.addEventListener("click", () => { box.remove(); choose(code); }); n.addEventListener("click", () => box.remove());
    bs.append(y, n); box.append(p, bs);
    const main = document.querySelector("main"); if (main) main.prepend(box);
  }
  // ainevia.com/@name that was sent in and not added: the browser that sent it in reads a kind message here instead of "page not found" (16 December 2026, Rodney's wish)
  function notAdded() {
    const h = document.querySelector("#loH, [data-i=\"loH\"]"), m = location.pathname.match(/^\/(?:@|%40)([\w][\w.-]{1,59})\/?$/); if (!h || !m) return;
    let mp = null; try { mp = JSON.parse(localStorage.getItem("myPage") || "null"); } catch {}
    if (!mp || typeof mp.p !== "string" || mp.p.toLowerCase() !== m[1].toLowerCase()) return;
    // with its code this browser hears why (27 December 2026, Rodney's wish); a no of more than 14 days ago, or withdrawn: just "page not found"
    if (/^[0-9a-f]{32}$/.test(mp.r || "")) {
      no ||= fetch("/api/sent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ r: [mp.r], l: lang || "en" }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      return no.then((j) => { const st = j?.st?.[0]; if (!j || st === "no") tell(h, (Array.isArray(j?.rs?.[0]) ? j.rs[0] : []).filter((k) => Object.hasOwn(NR, k)), j?.ag?.[0] === true, String(j?.ms?.[0] || "").slice(0, 800), String(j?.mt?.[0] || "").slice(0, 2500)); });
    }
    if (Date.now() - (+mp.at || 0) < 90 * 864e5) tell(h, [], false);
  }
  let no = null;
  const NR = {"noai": "I could not see AI in it. The images or the music have to be made with AI, completely or partly. Only an AI voice is not enough.", "little": "Only a small part of this channel is made with AI.", "clips": "It shows clips made by others, for example from films, TV, sports or music. Ainevia is for your own work.", "mass": "It looks like automatic mass production. Ainevia is for people who make something themselves with AI, big or small.", "ads": "It is there to advertise or sell something. Ainevia has no ads and no sponsored work.", "harm": "It shows violence for its own sake, or it encourages people to hurt someone.", "hate": "It puts other people down. Everyone should feel welcome on Ainevia.", "adult": "It shows sex or nudity. That does not belong on Ainevia."};   // the same words as in index.html ("nr:<code>")
  function tell(h, rs, ag, ms = "", mt = "") {
    h.id = "loH"; h.removeAttribute("data-i"); h.textContent = aiT("mpNoH", "Your work was not added this time");
    const box = document.createElement("div"), ad = ["info", "bassfactor.com"].join("@"), link = (href, s) => { const a = document.createElement("a"); a.href = href; a.textContent = s; return a; }, p = (...x) => { const e = document.createElement("p"); e.style.margin = "0 0 14px"; e.append(...x); box.append(e); };
    box.id = "noBox"; box.style.cssText = "column-span:all; max-width:62ch; font-size:17px; line-height:1.6;";
    if (rs.length || ms) {
      p(aiT("nrP", "Thank you for sending in your work. I looked at it by hand, and this time it was not added to Ainevia. This is why:"));
      if (rs.length) { const ul = document.createElement("ul"); ul.style.cssText = "margin:0 0 14px; padding-inline-start:22px;"; for (const k of rs) { const li = document.createElement("li"); li.textContent = window.aiT("nr:" + k, NR[k]); ul.append(li); } box.append(ul); }
      // Rodney's own message (1 January 2027): only ever as text; a translation has his English under it
      if (ms) for (const [t, en] of mt ? [[mt, 0], [ms, 1]] : [[ms, 1]]) { const e = document.createElement("p"); e.dir = "auto"; if (en) e.lang = "en"; e.style.cssText = "margin:0 0 14px; padding-inline-start:14px; border-inline-start:3px solid #e96b22; overflow-wrap:anywhere;" + (en && mt ? " font-size:14px; opacity:.75;" : ""); e.textContent = t; box.append(e); }
      if (ag) p(aiT("nrOk", "Do you have other work made with AI? You are welcome to send it in right away. Put only that work in a playlist on YouTube, or in a showcase on Vimeo, and send in that link.") + " ", link("/submit/", aiT("nrGo", "Send in a playlist") + " →"));
      p(aiT("nrQ", "Do you have a question, or do you think this is a mistake? Mail me:") + " ", link("mailto:" + ad, ad));
    } else p(aiT("mpNo", "Thank you for sending in your work. This time it was not added to Ainevia. I look at every channel by hand. Do you have a question, or do you think this is a mistake? Just mail me:") + " ", link("mailto:" + ad, ad));
    const old = h.nextElementSibling; if (old && (old.tagName === "P" || old.id === "noBox")) old.replaceWith(box); else h.after(box);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", notAdded); else notAdded();   // page.js runs in the <head>, before the page is there
  document.addEventListener("ainevia:words", notAdded);
})();
// the contact address in the footer, put together here (not whole in the page, against spam bots)
{ const mail = () => { const ml = document.getElementById("mail"); if (ml) { const m = ["info", "bassfactor.com"].join("@"); ml.href = "mailto:" + m; ml.textContent = m; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mail); else mail(); }
