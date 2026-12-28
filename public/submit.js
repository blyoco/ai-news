// the form on /submit/ (worker.js, "Submit your AI work"). Messages are put in as plain text.
(() => {
  const $ = (id) => document.getElementById(id), say = (t) => { $("subMsg").textContent = t; };
  // the contact address is put together here, so it is not written out in the page for spam bots to collect
  for (const el of document.querySelectorAll(".mail")) { const a = document.createElement("a"), m = ["info", "bassfactor.com"].join("@"); a.href = "mailto:" + m; a.textContent = m; el.replaceChildren(a); }
  const MSG = {
    ok: "Thank you! Your channel is in. It will be checked by hand first.", known: "This video or channel was already submitted. Thank you!",
    listed: "Your channel is already on Ainevia. Your new videos appear by themselves, so there is no need to send them.",
    banned: "This channel was removed from Ainevia because it showed other work than AI. It cannot be sent in again.",
    declined: "Sorry, this channel was sent in before and did not get through. Ainevia is for people who create with AI themselves, big or small, not for channels full of automatically mass-produced videos. Do you have a question, or do you think this is a mistake? Just mail me:",
    again: "This channel was sent in before and did not get through as a whole. Do you have work on it that is made with AI? Put only that work in a playlist on YouTube, or in a showcase on Vimeo, and paste that link here. Questions? Mail me:",
    waiting: "Your channel is already waiting to be checked. Once it is approved, all your videos come along.",
    full: "There are too many submissions waiting right now. Please try again in a few days.",
    link: "This is not a link to a YouTube channel, playlist or video, or to a Vimeo profile, showcase or video. Example: https://www.youtube.com/@YourName or https://vimeo.com/YourName",
    playlist: "This playlist or showcase cannot be found. Is it public? Check the link.",
    channel: "This channel or profile cannot be found. Check the link, for example https://www.youtube.com/@YourName or https://vimeo.com/YourName",
    empty: "This channel has no public videos yet.",
    video: "This video cannot be found, or it is private or may not play on other sites.",
    429: "That was your maximum for now. Please try again tomorrow.", fail: "That did not work. Please try again later.",
    noPrev: "We can't show a preview of your videos right now, but that's no problem: fill in the rest and send it. I check your link after you submit.",
  };
  // the words in the visitor's language (page.js, public/ui-*.json); without them the English here
  const t = (k, en, p = {}) => (window.aiT ? window.aiT(k, en, p) : en.replace(/\{(\w+)\}/g, (m, x) => (x in p ? String(p[x]) : m)));
  const M = (k) => t("sj:" + k, MSG[k] ?? MSG.fail);
  // turned down before: the message with Rodney's address as a link (16 December 2026, Rodney's wish)
  const mailTo = () => { const a = document.createElement("a"), m = ["info", "bassfactor.com"].join("@"); a.href = "mailto:" + m; a.textContent = m; return a; };
  const declined = (p) => { p.append(" ", mailTo()); return p; };
  // turned down before, or taken off the site: a window in the middle instead of a small line (25 December 2026, Rodney's wish), kind, with his address large
  const sorry = (k) => {
    if (document.querySelector(".subDone[open]")) return;
    const d = el("dialog", "", "subDone no"), ck = el("div", "", "ck"), ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path"), b = el("button", t("close", "Close")), m = mailTo();
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); p.setAttribute("d", "M4 6.5h16v11H4zM4 7l8 6 8-6"); svg.append(p); ck.append(svg);
    if (document.documentElement.lang === "ar") d.dir = "rtl";
    b.type = "button"; m.className = "ml"; m.dir = "ltr";
    d.append(ck, ...(k === "declined" || k === "again" ? [el("h2", t("myNoH", "Your work was not added this time"))] : []), el("p", M(k)), m, b);   // taken off the site: the sentence says it all
    b.addEventListener("click", () => d.close());
    d.addEventListener("click", (e) => { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); });
    d.addEventListener("close", () => d.remove());
    document.body.append(d); d.showModal(); b.focus();
  };
  // a preview while you type: which videos will appear on Ainevia (worker.js /api/preview). Titles come from YouTube, so only as plain text.
  const box = $("subPrev"), el = (tag, text, cls) => { const x = document.createElement(tag); if (text) x.textContent = text; if (cls) x.className = cls; return x; };
  let timer = 0, asked = "";
  const preview = async () => {
    const link = $("subLink").value.trim();
    if (link === asked) return; asked = link;
    if (!/youtu|vimeo\.com|^@?[\w.-]{3,}$/i.test(link)) { box.hidden = true; return; }
    box.hidden = false; box.replaceChildren(el("p", t("sjLook", "Looking it up…")));
    let r, j; try { r = await fetch("/api/preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link }) }); j = await r.json().catch(() => ({})); } catch { j = {}; }
    if (link !== $("subLink").value.trim()) return;   // typed on in the meantime
    // only a real problem with the link is shown as a warning; when YouTube does not answer, the preview just stays away (sending still works)
    if (!j.items) { const bad = ["link", "playlist", "channel", "empty", "video"].includes(j.error); box.replaceChildren(bad ? el("p", M(j.error), "warn") : el("p", M("noPrev"))); return; }
    // it cannot be sent in (again): only say that, not also which videos "will appear"
    const no = { ok: "listed", new: "waiting", ban: "banned", no: "declined", again: "again" }[j.state];
    if (no) {
      const p = el("p", M(no), "warn"); if (no === "declined" || no === "banned" || no === "again") declined(p);
      if (no === "listed" && /^[\w][\w.-]{1,59}$/.test(j.page || "")) { const a = el("a", t("mpOpen", "See your page")); a.href = "/@" + encodeURIComponent(j.page); p.append(" ", a); }
      box.replaceChildren(p); if (no === "declined" || no === "banned" || no === "again") sorry(no); return;
    }
    const parts = [];
    if (j.kind === "playlist") {   // a playlist: ask what the maker wants, only this list or the whole channel
      const fs = el("fieldset"), choice = (value, text, on) => { const l = el("label"), r = el("input"); r.type = "radio"; r.name = "subWhole"; r.value = value; r.checked = on; l.append(r, el("span", text)); return l; };
      fs.append(el("legend", t("sjWhat", "What should appear on Ainevia?")), choice("list", j.name ? t("sjOnlyBy", "Only this playlist by {name}. The rest of my channel stays off Ainevia.", { name: j.name }) : t("sjOnly", "Only this playlist. The rest of my channel stays off Ainevia."), true), choice("all", t("sjAll", "My whole channel. Everything on it is my own AI work."), false));
      parts.push(fs, el("p", t("sjTop", "The videos at the top of this playlist:")));
    } else { if (/youtube\.com\/(?:watch|shorts\/|live\/)|youtu\.be\/|vimeo\.com\/(?:\d|video\/)/i.test(link)) parts.push(el("p", t("sjOneVid", "Careful: a video link puts your whole channel on Ainevia, not only this video. Only want this one or a few? Put them in a playlist (on Vimeo: a showcase) and paste that link."), "warn"));   // a video link puts the whole channel on, not only that video
      parts.push(el("p", j.name ? t("sjWholeBy", "Your whole channel, {name}, will appear on Ainevia. Its newest videos:", { name: j.name }) : t("sjWhole", "Your whole channel will appear on Ainevia. Its newest videos:"))); }
    const ul = el("ul");
    for (const i of j.items) { const li = el("li"), img = el("img"); img.src = j.site === "vimeo" ? (/^https:\/\/i\.vimeocdn\.com\//.test(i.img || "") ? i.img : "") : `https://i.ytimg.com/vi/${i.vid}/mqdefault.jpg`; img.alt = ""; img.loading = "lazy"; img.referrerPolicy = "no-referrer"; li.append(img, el("span", i.title)); ul.append(li); }
    parts.push(ul);
    if (j.site !== "vimeo") parts.push(el("p", j.kind === "playlist" ? t("sjTipList", "Tip for a playlist: in the settings of your playlist on YouTube, turn on “Add new videos to top of playlist”. Ainevia shows the 15 videos at the top of the list, so new ones then appear by themselves.") : t("sjTipChan", "Not everything on your channel is AI work? Send a playlist with only your AI work instead: then only that list appears."), "tip"));
    box.replaceChildren(...parts);
  };
  $("subLink").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(preview, 900); });
  $("subLink").addEventListener("change", () => { clearTimeout(timer); preview(); });
  // at most 8 tools: when 8 are ticked, the others wait
  const tick = () => { const all = [...document.querySelectorAll("input[name=subTool]")], n = all.filter((x) => x.checked).length; for (const x of all) x.disabled = !x.checked && n >= 8; };
  $("sub").addEventListener("change", (e) => { if (e.target.name === "subTool") tick(); });
  $("sub").addEventListener("reset", () => { asked = ""; box.hidden = true; setTimeout(tick); });
  // the maker's own numbers, the same three as on their page; only what is more than zero, and nothing at all when there is nothing
  const numbers = (v) => {
    if (!v?.week) return null;
    const sum = (o) => Object.entries(o).reduce((a, [k, n]) => a + (k === "play" ? 0 : +n || 0), 0), now = [+v.week.play || 0, sum(v.week)], was = [+v.lastPlay || 0, +v.last || 0], cur = now[0] + now[1] > 0, [play, link] = cur ? now : was, fol = +v.fol || 0;
    const all = [["▶", play, t("vsPlay", "plays of your videos on Ainevia")], ["↗", link, t("vsLink", "visits via links from outside Ainevia")], ["♥", fol, t("fwCnt", "follow your page")]].filter((x) => x[1] > 0);
    if (!all.length) return null;
    const w = el("div", "", "nums"); if (play + link > 0) w.append(el("span", cur ? t("sjWk", "Your page this week") : t("sjLw", "Your page last week"), "pl"));
    const g = el("div", "", "ng"); for (const [i, n, s] of all) { const c = el("div"); c.append(el("b", i + " " + n), el("span", s)); g.append(c); }
    w.append(g); return w;
  };
  // their numbers, at most 1.5 seconds: the window never waits longer for them
  const visitsOf = (page) => Promise.race([fetch("/api/visits?m=" + encodeURIComponent(page.toLowerCase())).then((r) => (r.ok ? r.json() : null)).catch(() => null), new Promise((ok) => setTimeout(ok, 1500, null))]);
  // sent: a window that stands out (Rodney's wish), the page blurred behind it; Great, Esc or a click beside it closes it, and with a page every way out goes to ainevia.com/@Name
  // back (23 December 2026, Rodney's wish): a maker we know already sends in one more playlist: "page" (their page is live) or "wait" (not yet). Their own link comes first,
  // with a line for under their videos, and their numbers of this week (or last week) when there is something to show (vs: /api/visits)
  const done = (page, list, back = "", vs = null) => {
    const d = el("dialog", "", "subDone"), ck = el("div", "", "ck"), ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path"), b = el("button", t("sjGreat", "Great")), go = typeof page === "string" && /^[\w][\w.-]{1,59}$/.test(page);
    svg.setAttribute("viewBox", "0 0 24 24"); p.setAttribute("d", "M5 12.5l4.5 4.5L19 7.5"); svg.append(p); ck.append(svg);
    b.type = "button";
    if (document.documentElement.lang === "ar") d.dir = "rtl";
    if (back) { d.classList.add("back"); b.textContent = back === "page" ? t("mpOpen", "See your page") : b.textContent; }
    if (back) d.append(ck, el("h2", t("sjBackH", "Welcome back, @{name}!", { name: page })), el("p", back === "page" ? t("sjBackP", "Thank you for adding another playlist, and for your trust in Ainevia. I check it by hand. Then its videos appear on the page you already have.") : t("sjBackW", "Thank you for adding another playlist, and for your trust in Ainevia. I check it by hand. Its videos come on the same page as your first playlist.")));
    else d.append(ck, el("h2", t("sjThanks", "Thank you!")), el("p", list ? t("sjInList", "Your playlist is in. Only this playlist will appear on Ainevia, not the rest of your channel. I check it by hand, then it goes live.") : t("sjInAll", "Your whole channel is in. All your videos will appear on Ainevia. I check it by hand, then it goes live.")));
    // their own page (ainevia.com/@Name, the name comes from YouTube via the Worker): to keep and share from day one, with a copy button
    if (go) {
      const url = "ainevia.com/@" + page, box = el("div", "", "pg"), lab = el("span", t("sjPage", "Your page on Ainevia"), "pl"), row = el("div", "", "pr"), link = el("span", "", "pu"), cp = el("button", t("sjCopyL", "Copy link"), "pc");
      link.append("ainevia.com/", document.createElement("wbr"), "@" + page);   // a long name breaks before the @, not in the middle
      link.dir = "ltr"; cp.type = "button";
      cp.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText("https://" + url); cp.textContent = t("shCopied", "Copied ✓"); }
        catch { const r = document.createRange(); r.selectNodeContents(link); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); cp.textContent = t("sjSel", "Select and copy"); }
        setTimeout(() => { cp.textContent = t("sjCopyL", "Copy link"); }, 2500);
      });
      row.append(link, cp);
      if (back) {
        const line = t("shLineYt", "🎬 More of my AI work on Ainevia: {url}", { url: "https://" + url }), lt = el("span", "", "pu"), lr = el("div", "", "pr"), lc = el("button", t("shCopy", "Copy"), "pc");
        const at = line.lastIndexOf("@"); if (at > 0) lt.append(line.slice(0, at), document.createElement("wbr"), line.slice(at)); else lt.textContent = line;   // a long name breaks before the @
        lc.type = "button";
        lc.addEventListener("click", async () => {
          try { await navigator.clipboard.writeText(line); lc.textContent = t("shCopied", "Copied ✓"); }
          catch { const r = document.createRange(); r.selectNodeContents(lt); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); lc.textContent = t("sjSel", "Select and copy"); }
          setTimeout(() => { lc.textContent = t("shCopy", "Copy"); }, 2500);
        });
        lr.append(lt, lc); box.append(lab, row, el("span", t("shYt", "Put this line in the description of your videos:"), "pl pl2"), lr, el("span", t("sjBackS", "Every link to your page helps new people find you, and it helps all the other makers here too."), "pn"));
        const nums = numbers(vs); if (nums) d.append(nums);
      } else box.append(lab, row, el("span", list ? t("sjSaveList", "Save it and share it. It goes live after approval. Every new video you add to this playlist appears on it by itself.") : t("sjSave", "Save it and share it. It goes live after approval. Every new video appears on it by itself."), "pn"));
      d.append(box);
    }
    d.append(b);
    if (back) d.append(declined(el("p", t("sjBackM", "New videos in this playlist appear by themselves. Another playlist is always welcome. Questions? Mail me:"), "pm")));
    // with a page: every way out (Great, Esc, a click beside it) takes the maker to their own address (before approval it shows "under review", then their page)
    b.addEventListener("click", () => d.close());
    d.addEventListener("click", (e) => { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); });
    d.addEventListener("close", () => { d.remove(); if (go) location.href = "/@" + encodeURIComponent(page); });
    document.body.append(d); d.showModal();
    if (back) { const h = d.querySelector("h2"); h.tabIndex = -1; h.focus({ preventScroll: true }); d.scrollTop = 0; } else b.focus();   // the longer window starts at the top, not at its button
  };
  // "Already sent in your work? Find your page": the makers on the site are in the page itself (data-mk), nothing is sent anywhere
  const fy = document.querySelector(".fy[data-mk]"); let mks = []; try { mks = JSON.parse(fy?.dataset.mk || "[]"); } catch {}
  // the list folds out over the page; it closes when you click next to it or press Esc, and opens again when you go back into the field
  document.addEventListener("click", (e) => { const r = $("fyR"); if (r?.firstChild && !e.target.closest(".fy")) r.replaceChildren(); });
  $("fyQ")?.addEventListener("keydown", (e) => { if (e.key === "Escape") $("fyR")?.replaceChildren(); });
  $("fyQ")?.addEventListener("focus", (e) => { if (!$("fyR")?.firstChild) e.target.dispatchEvent(new Event("input")); });
  $("fyQ")?.addEventListener("input", (e) => {
    // a link pasted here was meant for the form: put it there and go there (28 December 2026)
    const raw = e.target.value.trim();
    if (/youtu\.?be|vimeo\.com/i.test(raw) && /[/.]/.test(raw)) { e.target.value = ""; $("fyR")?.replaceChildren(); $("subLink").value = raw; $("subLink").dispatchEvent(new Event("input", { bubbles: true })); $("subLink").focus({ preventScroll: true }); $("subLink").scrollIntoView({ block: "center" }); return; }
    const q = raw.toLowerCase().replace(/^@/, ""), r = $("fyR"); if (!r) return; r.replaceChildren();
    if (q.length < 2) return;
    const hits = mks.filter(([m, n]) => typeof m === "string" && /^[\w][\w.-]{1,59}$/.test(m) && (String(n).toLowerCase().includes(q) || m.toLowerCase().includes(q))).slice(0, 6);
    if (!hits.length) { r.append(el("p", t("fyNo", "Not here yet. Your page appears after your work is approved."))); return; }
    for (const [m, n] of hits) { const a = el("a", String(n) + " "), s2 = el("span", "→"), sm = el("small", "ainevia.com/@" + m); a.href = "/@" + encodeURIComponent(m); a.append(s2, sm); r.append(a); }
  });
  // what a maker has to choose (28 December 2026): the style of music only for music (at most 2), a second language only once the first is a language
  const gns = [...document.querySelectorAll("input[name=subGn]")], isMus = () => ["Audio & Music", "Music video"].includes($("subCraft").value);
  const need = () => {
    const n = gns.filter((x) => x.checked).length, l = $("subLang").value;
    $("subGnB").hidden = !isMus(); for (const x of gns) { x.disabled = !x.checked && n >= 2; x.setCustomValidity(""); }
    if (isMus() && !n) gns[0].setCustomValidity(t("nbGnN", "Choose at least one style of music."));
    $("subLang2B").hidden = !l || l === "xx"; if ($("subLang2B").hidden) $("subLang2").value = "";
    for (const s of document.querySelectorAll(".st1, .st3")) s.classList.toggle("dn", !s.querySelector("input:invalid, select:invalid"));   // the number of a block that is filled in becomes a tick
  };
  $("sub").addEventListener("input", need); $("sub").addEventListener("change", need); $("sub").addEventListener("reset", () => setTimeout(need)); need();
  $("sub").addEventListener("submit", async (e) => {
    e.preventDefault();
    const go = $("subGo"); go.disabled = true; say(t("sjWait", "One moment…"));
    try {
      // never wait forever: after 30 seconds without an answer the message says so. Did it arrive after all, then a second try says the channel is already waiting
      const r = await fetch("/api/submit", { signal: AbortSignal.timeout?.(3e4), method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link: $("subLink").value.trim(), craft: $("subCraft").value, via: $("subVia").value, own: $("subOwn").checked, lg: [$("subLang").value, $("subLang2").value].filter(Boolean), gn: isMus() ? gns.filter((x) => x.checked).map((x) => x.value) : [], tools: [...document.querySelectorAll("input[name=subTool]:checked")].map((x) => x.value).slice(0, 8), whole: document.querySelector("input[name=subWhole]:checked")?.value === "all" }) });
      const j = await r.json().catch(() => ({}));
      if (j.result === "ok") { const back = typeof j.page === "string" && (j.back === "page" || j.back === "wait") ? j.back : "", vs = back === "page" ? await visitsOf(j.page) : null; say(""); done(j.page, j.what === "list", back, vs);
        // one more playlist: this browser keeps its code, so the maker's page can say how it goes (index.html, sentBox)
        if (back && /^[0-9a-f]{32}$/.test(j.rc || "")) try { let l = JSON.parse(localStorage.getItem("mySent") || "[]"); if (!Array.isArray(l)) l = []; l.push({ p: j.page, r: j.rc, at: Date.now() }); localStorage.setItem("mySent", JSON.stringify(l.slice(-8))); } catch {}
        let had = ""; try { had = JSON.parse(localStorage.getItem("myPage") || "null")?.p || ""; } catch {}
        if (typeof j.page === "string" && j.own !== true && !(back && String(had).toLowerCase() === j.page.toLowerCase())) { try { localStorage.setItem("myPage", JSON.stringify({ p: j.page, at: Date.now(), ...(!back && /^[0-9a-f]{32}$/.test(j.rc || "") && { r: j.rc }) })); localStorage.removeItem("myPageX"); localStorage.removeItem("myPageOff"); } catch {} } }   // this browser remembers the maker's page, so the site can tell them when it is live; r: the code to ask why when it is not added
      else say(M(MSG[j.result] ? j.result : MSG[r.status] ? r.status : MSG[j.error] ? j.error : "fail"));
      if (j.result === "declined" || j.result === "banned" || j.result === "again") { say(M(j.result)); declined($("subMsg")); sorry(j.result); }
      if (["ok", "known", "listed", "waiting", "banned", "declined"].includes(j.result)) $("sub").reset();
    } catch { say(M("fail")); }
    go.disabled = false;
  });
})();
