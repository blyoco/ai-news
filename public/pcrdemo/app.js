// A private design proposal. The content (data.bin) is locked with a code: PBKDF2 + AES-GCM, opened only in the browser.
(() => {
  const $ = (s) => document.querySelector(s), app = $("#app"), REAL = "https://pcr.fm/";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const safe = (u) => (/^https?:\/\//i.test(u) ? esc(u) : "#/");
  let A, S, W, H, M, by, key = "", off = 0, tick, limit = 30;
  const now = () => Date.now() + off;

  async function unlock(code) {
    const buf = new Uint8Array(await (await fetch("data.bin", { cache: "no-cache" })).arrayBuffer());
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: buf.slice(0, 16), iterations: 600000 }, k, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const gz = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(16, 28) }, key, buf.slice(28));
    return JSON.parse(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
  }
  async function open(code) {
    // a link from the calendar: #code/<start of the show in seconds>
    const [c, start] = code.trim().toLowerCase().split("/"); code = c;
    try { ({ A, S, W, H, M } = await unlock(code)); } catch (e) { $("#err").textContent = e.name === "OperationError" ? "That code is not right. Please check it." : "This did not load. Please try again."; return; }
    key = code; try { sessionStorage.setItem("demoCode", code); } catch {}
    by = new Map(A.map((a) => [a.s, a]));
    // a show ends when the next one starts; after a gap of more than two hours we do not know
    S = S.map(([t, title, dj, slug], i, all) => ({ i, t: t * 1000, e: Math.min((all[i + 1]?.[0] ?? t + 3600) * 1000, (t + 7200) * 1000), title, dj, slug }));
    if (!/^#\//.test(location.hash)) { const s = start && S.find((x) => x.t === +start * 1000); history.replaceState(null, "", location.pathname + (s ? showA(s) : "#/")); }
    shell(); route();
  }

  const D = (t, o) => new Intl.DateTimeFormat("en-GB", o).format(t);
  const hm = (t) => D(t, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const dk = (t) => D(t, { year: "numeric", month: "2-digit", day: "2-digit" });
  const day = (t) => dk(t) === dk(now()) ? "Today" : dk(t) === dk(now() + 864e5) ? "Tomorrow" : D(t, { weekday: "short", day: "numeric", month: "short" });
  const who = (s) => (s.slug && by.get(s.slug)?.n) || s.dj || s.title;
  const what = (s) => (who(s) === s.title ? "" : s.title);
  const im = (slug, name, big) => { const a = by.get(slug), u = a && (big ? a.p : a.t); return u ? `<img class="im" src="${safe(u)}" alt="" loading="lazy" data-n="${esc(name[0] || "")}">` : `<span class="im ph" aria-hidden="true">${esc(name[0] || "")}</span>`; };
  const at = () => { const n = now(), i = S.findIndex((s) => s.t <= n && n < s.e); const live = S[i]; return { live, last: S.filter((s) => s.e <= n).pop(), next: S.find((s) => s.t > n) }; };
  const showA = (s) => `#/show/${s.i}`;
  const row = (s, on) => `<a class="row${on ? " on" : ""}" href="${showA(s)}"><time>${hm(s.t)}</time>${im(s.slug, who(s))}<span><b>${esc(who(s))}</b><small>${on ? "Live now. " : ""}${esc(what(s))}</small></span></a>`;
  const trow = (s, old) => `<a class="row t${old ? " old" : ""}" href="${showA(s)}"><time>${day(s.t)}</time><span><b>${esc(what(s) || who(s))}</b><small>${hm(s.t)}</small></span></a>`;
  const bar = (s) => `<div class="bar"><i style="width:${Math.min(100, ((now() - s.t) / (s.e - s.t)) * 100).toFixed(1)}%"></i></div><div class="tm"><span>${hm(s.t)}</span><span>${hm(s.e)}</span></div>`;
  const listen = `<a class="cta" href="${REAL}" target="_blank" rel="noopener">▶ Listen live</a>`;
  const links = (l) => (l.length ? `<div class="links">${l.map(([n, u]) => `<a href="${safe(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div>` : "");
  const none = `<p class="mut">The copied schedule ends here. With the live schedule of PCR this goes on by itself.</p>`;

  function shell() {
    app.innerHTML = `<div class="demo"><div class="in"><span>Design proposal by BALAI. Not the official PCR site.</span><button id="tb">Test another time</button><div id="tt" hidden><input type="datetime-local" id="ti" aria-label="Date and time to test"><button id="tn">Back to now</button></div></div></div>
<div class="top"><div class="in"><a class="logo" href="#/">PCR<i>.fm</i></a><nav aria-label="Menu"><a href="#/">Live</a><a href="#/schedule">Schedule</a><a href="#/djs">DJs</a><a href="#/shows">Shows</a></nav></div></div>
<main id="view" class="in"></main>
<footer><div class="in"><p class="mut">Pärnu Club Radio. Electronic music from DJs all over the world, 24/7.</p><div class="links"><a href="${REAL}" target="_blank" rel="noopener">Submit a mix</a><a href="mailto:${esc(M)}">Contact</a><a href="https://www.instagram.com/parnuclubradio/" target="_blank" rel="noopener">Instagram</a><a href="https://soundcloud.com/pcr-fm" target="_blank" rel="noopener">SoundCloud</a><a href="${REAL}support-us.html" target="_blank" rel="noopener">Support PCR</a></div></div></footer><dialog id="dl"></dialog>`;
  }

  function home() {
    const { live, last, next } = at(), soon = S.filter((s) => s.t > now()).slice(0, 6);
    const side = (s, l) => s ? `<a class="side" href="${showA(s)}"><span class="lab">${l}</span>${im(s.slug, who(s))}<span class="nm">${esc(who(s))}</span><small>${hm(s.t)}</small></a>` : "<span></span>";
    return `<div class="trio">${side(last, "Last")}${live ? `<a class="mid" href="${showA(live)}"><span class="lab">Live now</span>${im(live.slug, who(live), 1)}</a>` : `<span class="mid"><span class="lab">Live now</span><span class="im ph">PCR</span></span>`}${side(next, "Next")}</div>
<div class="now"><span class="nm">${esc(live ? who(live) : "PCR.fm")}</span><p class="mut">${esc(live ? what(live) : "Electronic music, 24/7")}</p>${live ? bar(live) : ""}${listen}</div>
<h2>Coming up</h2><div class="rows">${soon.map((s) => row(s)).join("") || none}</div><a class="cta alt" href="#/schedule">Full schedule</a>
<a class="ad" href="https://www.punchclub.com" target="_blank" rel="noopener"><b>Punch Club</b><br>Partner of PCR. Sponsors keep a fixed place here.</a>
<h2>Popular DJs</h2><div class="grid">${[...A].sort((a, b) => a.r - b.r).slice(0, 10).map(card).join("")}</div><a class="cta alt" href="#/djs">All ${A.length} DJs</a>`;
  }

  function schedule(d) {
    const days = [...new Map(S.map((s) => [dk(s.t), s.t])).entries()], cur = days.some(([k]) => k === d) ? d : days.some(([k]) => k === dk(now())) ? dk(now()) : days[0][0];
    const L = S.filter((s) => dk(s.t) === cur), n = now(), gone = L.filter((s) => s.e <= n), rest = L.filter((s) => s.e > n);
    return `<h1>Schedule</h1><p class="mut">All times are in your own time zone.</p><div class="days">${days.map(([k, t]) => `<button data-day="${k}" aria-pressed="${k === cur}">${day(t)}</button>`).join("")}</div>
<div class="rows">${rest.map((s) => row(s, s.t <= n)).join("")}</div>${gone.length ? `<h2>Played earlier</h2><div class="rows">${[...gone].reverse().map((s) => row(s)).join("")}</div>` : ""}`;
  }

  const card = (a) => `<a href="#/dj/${esc(a.s)}">${im(a.s, a.n)}<span class="nm">${esc(a.n)}</span><small>${esc(a.g.slice(0, 2).join(", "))}</small></a>`;
  const F = { q: "", g: "", c: "", o: "top" }, fold = (s) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  function list() {
    const q = fold(F.q.trim());
    const L = A.filter((a) => (!q || fold(a.n + " " + a.g.join(" ") + " " + a.c).includes(q)) && (!F.g || a.g.includes(F.g)) && (!F.c || a.c === F.c)).sort(F.o === "az" ? (a, b) => a.n.localeCompare(b.n) : (a, b) => a.r - b.r);
    return `<p class="mut" style="margin-bottom:14px" role="status">${L.length} DJ${L.length === 1 ? "" : "s"}</p><div class="grid">${L.slice(0, limit).map(card).join("")}</div>${L.length > limit ? `<button class="cta alt" id="more">Show more</button>` : ""}`;
  }
  function djs() {
    const op = (k, all, L) => `<select data-f="${k}" aria-label="${all}"><option value="">${all}</option>${[...new Set(L)].filter(Boolean).sort().map((x) => `<option${F[k] === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
    return `<h1>DJs</h1><div class="fil"><input id="q" type="search" placeholder="Search a DJ, genre or country" aria-label="Search" value="${esc(F.q)}">${op("g", "All genres", A.flatMap((a) => a.g))}${op("c", "All countries", A.map((a) => a.c))}<select data-f="o" aria-label="Order"><option value="top">Popular first</option><option value="az"${F.o === "az" ? " selected" : ""}>A to Z</option></select></div><div id="list">${list()}</div>`;
  }

  function dj(slug) {
    const a = by.get(slug); if (!a) return `<h1>Not found</h1><a class="cta alt" href="#/djs">All DJs</a>`;
    const n = now(), mine = S.filter((s) => s.slug === slug), up = mine.filter((s) => s.e > n), old = mine.filter((s) => s.e <= n).reverse(), first = up[0], on = first && first.t <= n;
    const older = (H[slug] || []).map(([d, t]) => `<div class="row t old"><time>${D(new Date(d + "T12:00"), { weekday: "short", day: "numeric", month: "short" })}</time><span><b>${esc(t)}</b></span></div>`).join("");
    return `<div class="two"><div class="hero">${im(slug, a.n, 1)}<span class="ov"></span><div class="tx"><h1>${esc(a.n)}</h1><p>${esc([a.g.slice(0, 3).join(", "), a.c].filter(Boolean).join(" · "))}</p></div></div>
<div>${first ? `<a class="box" href="${showA(first)}"><span class="mut">${on ? "Live now" : "Next show"}</span><span class="nm">${esc(what(first) || who(first))}</span><b>${day(first.t)}, ${hm(first.t)} to ${hm(first.e)}</b></a>${on ? listen : ""}<button class="cta alt" data-share="${first.i}">Share this show</button>` : `<p class="when">No show planned this week</p>`}
${up.length > 1 ? `<h2>Also coming up</h2>${up.slice(1).map((s) => trow(s)).join("")}` : ""}${old.length || older ? `<h2>Played on PCR</h2>${old.map((s) => trow(s, 1)).join("")}${older}` : ""}
${a.b ? `<h2>About</h2><div class="bio">${a.b.split("\n").filter((x) => x.trim()).map((p) => `<p>${esc(p)}</p>`).join("")}</div>` : ""}${links(a.l)}<a class="cta alt" href="${REAL}${encodeURIComponent(slug)}" target="_blank" rel="noopener">Book ${esc(a.n)}</a></div></div>`;
  }

  function show(i) {
    const s = S[i]; if (!s) return `<h1>Not found</h1><a class="cta alt" href="#/schedule">Schedule</a>`;
    const n = now(), st = n < s.t ? 0 : n < s.e ? 1 : 2, m = Math.ceil((s.t - n) / 6e4), a = by.get(s.slug);
    const left = m < 60 ? `${m} minute${m === 1 ? "" : "s"}` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.round(m / 1440)} day${Math.round(m / 1440) === 1 ? "" : "s"}`;
    return `<div class="two"><div class="hero">${im(s.slug, who(s), 1)}<span class="ov"></span><div class="tx"><span class="chip${st === 2 ? " g" : ""}">${["Coming up", "Live now", "Played"][st]}</span><h1>${esc(who(s))}</h1><p style="font-size:20px;color:#fff">${esc(what(s))}</p></div></div>
<div><p class="when">${st === 1 ? `On air until ${hm(s.e)}` : `${day(s.t)}, ${hm(s.t)} to ${hm(s.e)}`}</p><p class="mut">${st === 0 ? `Starts in ${left}` : st === 1 ? "You can listen right now" : "This show was on air. A tracklist and a recording can go here."}</p>${st === 1 ? bar(s) + listen : ""}${st === 0 ? `<button class="cta" data-cal="${s.i}">Put it in my calendar</button>` : ""}<button class="cta alt" data-share="${s.i}">Share this show</button>
${a ? `<a class="by" href="#/dj/${esc(a.s)}">${im(a.s, a.n)}<span><b>${esc(a.n)}</b><small>${esc([a.g.slice(0, 2).join(", "), a.c].filter(Boolean).join(" · "))}</small></span></a>` : ""}
<h2>${st === 2 ? "Played after this" : "After this"}</h2>${S.slice(s.i + 1, s.i + 4).map((x) => row(x, x.t <= n && n < x.e)).join("") || none}</div></div>`;
  }

  const shows = () => `<h1>Weekly shows</h1><p class="mut" style="margin-bottom:14px">All times are in your own time zone.</p><div class="grid">${W.map((w, i) => { const x = w.x.map((t) => t * 1000).find((t) => t > now()); return `<a href="#/weekly/${i}">${w.i ? `<img class="im" src="${safe(w.i)}" alt="" loading="lazy" data-n="${esc(w.n[0])}">` : im(w.a, w.n)}<span class="nm">${esc(w.n)}</span><small>${x ? `Next: ${day(x)}, ${hm(x)}` : `Every ${esc(w.d)}`}</small></a>`; }).join("")}</div>`;
  function weekly(i) {
    const w = W[i]; if (!w) return shows(); const up = S.filter((s) => w.x.includes(s.t / 1000) && s.e > now()), a = by.get(w.a);
    return `<div class="two"><div class="hero">${w.i ? `<img class="im" src="${safe(w.i)}" alt="" data-n="${esc(w.n[0])}">` : im(w.a, w.n, 1)}<span class="ov"></span><div class="tx"><h1>${esc(w.n)}</h1><p>${esc(w.g.join(", "))}</p></div></div><div><p class="when">Every ${esc(w.d)}</p><div class="bio" style="margin-top:8px"><p>${esc(w.b)}</p></div>${links(w.l)}${a ? `<a class="by" href="#/dj/${esc(a.s)}">${im(a.s, a.n)}<span><b>${esc(a.n)}</b><small>See the DJ page</small></span></a>` : ""}${up.length ? `<h2>On air this week</h2>${up.map((s) => trow(s)).join("")}` : ""}</div></div>`;
  }

  function route(keep) {
    if (!A) return;
    const [, p = "", x = ""] = location.hash.slice(1).split("/").map(decodeURIComponent);
    $("#view").innerHTML = p === "schedule" ? schedule(x) : p === "djs" ? djs() : p === "dj" ? dj(x) : p === "show" ? show(+x) : p === "shows" ? shows() : p === "weekly" ? weekly(+x) : home();
    const tab = { schedule: 1, show: 1, djs: 2, dj: 2, shows: 3, weekly: 3 }[p] || 0;
    document.querySelectorAll("nav a").forEach((a, i) => (i === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    if (!keep) scrollTo(0, 0);
    // only redraw by itself when the show on air changes
    clearTimeout(tick); const ch = S.flatMap((s) => [s.t, s.e]).find((t) => t > now()); if (ch && ch - now() < 2e9) tick = setTimeout(() => (p === "djs" ? 0 : route(1)), Math.min(ch - now() + 500, p === "" || p === "show" ? 6e4 : 2e9));
  }
  const slugOf = (s) => `pcr.fm/${s.slug || "show"}/${fold(s.title).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  function share(s) {
    const d = $("#dl");
    d.innerHTML = `<p style="margin-bottom:10px">This is how the link could look when a DJ sends it:</p>${im(s.slug, who(s), 1)}<b>${esc(who(s))} on PCR.fm</b><small>${esc([what(s), day(s.t) + ", " + hm(s.t)].filter(Boolean).join(", "))}</small><small style="color:#1464b4">${esc(slugOf(s))}</small><button class="cta" data-close>Close</button>`;
    d.showModal();
  }
  function cal(s) {
    const link = `${location.origin}/pcrdemo/#${key}/${s.t / 1000}`, z = (t) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ""), tx = (x) => x.replace(/[\\;,]/g, "\\$&");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//demo//EN", "BEGIN:VEVENT", `UID:demo-${s.t}@demo`, `DTSTAMP:${z(Date.now())}`, `DTSTART:${z(s.t)}`, `DTEND:${z(s.e)}`, `SUMMARY:${tx(who(s) + " on PCR.fm")}`, `DESCRIPTION:${tx(s.title)}\\n\\nShow: ${link}\\nListen: ${REAL}`, `URL:${link}`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:PCR.fm", "TRIGGER:-PT10M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n")], { type: "text/calendar" }));
    a.download = "pcr-show.ics"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.day) location.hash = "#/schedule/" + encodeURIComponent(b.dataset.day);
    else if (b.dataset.share) share(S[+b.dataset.share]);
    else if (b.dataset.cal) cal(S[+b.dataset.cal]);
    else if ("close" in b.dataset) $("#dl").close();
    else if (b.id === "more") { limit += 30; $("#list").innerHTML = list(); }
    else if (b.id === "tb") $("#tt").hidden = !$("#tt").hidden;
    else if (b.id === "tn") { off = 0; $("#ti").value = ""; $("#tb").textContent = "Test another time"; route(1); }
  });
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "q") { F.q = t.value; limit = 30; $("#list").innerHTML = list(); }
    else if (t.dataset.f) { F[t.dataset.f] = t.value; limit = 30; $("#list").innerHTML = list(); }
    else if (t.id === "ti" && t.value) { off = new Date(t.value).getTime() - Date.now(); $("#tb").textContent = "Testing: " + D(now(), { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); route(1); }
  });
  document.addEventListener("error", (e) => { const i = e.target; if (i.tagName === "IMG") { const s = document.createElement("span"); s.className = i.className + " ph"; s.textContent = i.dataset.n || ""; i.replaceWith(s); } }, true);
  addEventListener("hashchange", () => { const c = location.hash.slice(1); if (!c || c[0] === "/") route(); else if (A) { const s = S.find((x) => x.t === +c.split("/")[1] * 1000); history.replaceState(null, "", location.pathname + (s ? showA(s) : "#/")); route(); } else open(c); });
  $("#gate").addEventListener("submit", (e) => { e.preventDefault(); $("#err").textContent = "One moment…"; open($("#code").value); });
  let c = location.hash.slice(1); if (c[0] === "/" || !c) { try { c = sessionStorage.getItem("demoCode") || ""; } catch { c = ""; } }
  if (c) { $("#err").textContent = "One moment…"; open(c); }
})();
