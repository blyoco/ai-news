// What the home page gets along to show itself at once (29 December 2026): not all makers' work any more, but a fixed amount, however many makers there are.
// Per block of the Community exactly what it shows first, plus the numbers (makers per type, new today, videos per maker), so nothing moves when news.json and older.json come in.
// Which makers can be the big picture is drawn here, every maker the same chance (pool), and so is which of their works you can meet (pk: 3 per maker, old and new the same chance, marked p);
// the page draws from those for every visit and keeps them for the whole visit (index.html HS, pickWork, paintComHero, pickSpot).
// The rules (type of a video, theme, what can play) are taken from index.html itself, so there is no second copy that can differ. Only arithmetic: no internet, no files (can be tested with jsc).
export const HOME = { list: 60, pool: 40, fresh: 12, picks: 3, row: 12, day: 6 };
const H = 36e5, DAY = 864e5;

function rules(html) {
  const grab = (start, end) => { const a = html.indexOf("\n" + start); if (a < 0) throw new Error("home: " + start + " not found in index.html"); const b = html.indexOf(end, a + 1); if (b < 0) throw new Error("home: end of " + start + " not found"); return html.slice(a, b + end.length); };
  const src = grab("const isYT = ", "\n") + grab("const vidOf = ", '; } };\n') + grab("const vmOf = ", "\n") + grab("const playable = ", "\n") + grab("const ytId = ", "\n") + grab("const archItem = ", "\n  crafts:") .replace(/\n  crafts:$/, " });\n")
    + grab("const THEME_W = ", "\n") + grab("const themeOf = ", "\n};\n") + grab("const hashStr = ", "\n") + grab("const lot = ", "\n") + grab("const X_AN = ", "\n") + grab("function xType(", "\n}\n") + grab("const MGN = ", "\n") + grab("const hasGn = ", "\n");
  return new Function(src + "return { playable, ytId, vidOf, archItem, themeOf, hashStr, lot, xType, MGN, G_MIN, hasGn };")();
}

// the video Rodney chose for the poster (SPOT in index.html), as long as it runs; otherwise ""
export const spotId = (html, now) => { const m = /\nconst SPOT = \["([\w-]{11}|vm:\d{5,12})", "([^"]+)"\]/.exec(html); return m && now < Date.parse(m[2]) ? m[1] : ""; };

// news: the news of this build (updated, items, fame, ncw); archive: the archive as it is published; top: /api/top. Gives { items, old, sum }: work from the news, work from the archive, the numbers
export function homeFirst(html, news, archive, top, n = HOME) {
  const R = rules(html), T0 = Date.parse(news.updated); if (!T0 || !top || typeof top !== "object") throw new Error("home: no time or no votes");
  const now = news.items.filter((i) => i.m), ids = new Set(news.items.map((i) => R.ytId(i.link)).filter(Boolean));
  const raw = new Map(), old = []; for (const r of archive) if (r.m && !ids.has(r.id)) { const i = R.archItem(r); raw.set(i.link, r); old.push(i); }
  const byDate = (a, b) => (b.date || "").localeCompare(a.date || ""), all = [...now, ...old].sort(byDate), who = (i) => i.m.toLowerCase(), https = (i) => /^https:\/\//.test(i.img || "");
  const uniq = (l) => { const s = new Set(); return l.filter((i) => !s.has(who(i)) && s.add(who(i))); };
  const by = new Map(); for (const i of all) (by.get(who(i)) || by.set(who(i), []).get(who(i))).push(i);
  const need = new Map(), take = (l) => { for (const i of l) if (i) need.set(i.link, i); }, draw = (l, key, k) => l.map((x) => [R.lot(key(x) + news.updated), x]).sort((a, b) => a[0] - b[0]).slice(0, k).map((x) => x[1]);
  const nw = (i) => Date.parse(i.date) || 0;

  // the list: the first makers for every way to sort it
  const newest = new Map(), ord = [...now].sort(byDate); for (const i of ord) if (!newest.has(who(i))) newest.set(who(i), i);
  const makers = [...by.keys()], rank = new Map([...newest.keys()].map((k, x) => [k, x])), at = (k) => rank.get(k) ?? 1e6, shown = new Set();
  for (const votes of [top.week || {}, top.all || {}, null]) {
    const val = new Map(makers.map((k) => [k, votes ? Math.max(...by.get(k).map((i) => votes[R.ytId(i.link)] || 0)) : Math.max(...(newest.has(k) ? now.filter((i) => who(i) === k) : by.get(k)).map(nw))]));
    for (const k of [...makers].sort((a, b) => val.get(b) - val.get(a) || at(a) - at(b)).slice(0, n.list)) shown.add(k);
  }
  // the big picture and the six next to it, and the poster when there is no Maker of the week: every maker the same chance; the two places for new makers have their own draw
  const can = makers.filter((k) => by.get(k).some((i) => R.playable(i) && https(i))), first = (k) => Math.min(...by.get(k).map((i) => Date.parse(i.mj || "")).filter(Boolean));
  const pool = draw(can, (k) => k + "p", n.pool), fresh = draw(can.filter((k) => first(k) > T0 - 3 * DAY && first(k) < Infinity), (k) => k + "f", n.fresh);
  const cn = {}, pk = new Set();
  for (const k of new Set([...shown, ...pool, ...fresh])) {
    const l = by.get(k), good = l.filter((i) => R.playable(i) && https(i)), pick = draw(good.length ? good : l, (i) => i.link, n.picks);
    take(pick); take([newest.get(k) || l[0]]); for (const i of pick) pk.add(i.link); cn[k] = l.length;
    if (first(k) < Infinity) take([l.find((i) => Date.parse(i.mj || "") === first(k))]);   // since when they are here: the label New goes by their first approval
  }

  // New from makers: the rows for a visitor who opens the page now, and up to a few hours later
  const vids = all.filter((i) => i.date && R.playable(i) && https(i));
  for (const h of [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6]) {
    const t = T0 + h * H, age = (i) => (t - nw(i)) / DAY, fr = (i) => { const j = Date.parse(i.mj || ""); return t - j < 2 * DAY ? j : 0; };
    for (const [a, b] of [[0, 1], [1, 2], [2, 7]]) take(uniq(vids.filter((i) => (a ? age(i) >= a : true) && age(i) < b).sort((x, y) => (a ? 0 : fr(y) - fr(x)))).slice(0, n.day));
  }
  let last = 0; const td = vids.map((i) => Math.round((T0 - nw(i)) / 1000)).filter((s) => s < 86400).sort((a, b) => a - b).map((s) => { const d = s - last; last = s; return d; });   // how old, in seconds, each counted from the one before

  // By type, and by genre for music
  const ty = {}, gn = {}, kinds = { sf: [], an: [], mv: [], mu: [] }; for (const i of vids) kinds[R.xType(i)]?.push(i);
  for (const [k, l] of Object.entries(kinds)) {
    const one = uniq(l); ty[k] = one.length; take(one.slice(0, n.row));
    if (k === "mu" || k === "mv") { gn[k] = {}; for (const g of R.MGN) { const o = uniq(l.filter((i) => R.hasGn(i, g))); if (o.length >= R.G_MIN) { gn[k][g] = o.length; take(o.slice(0, n.row)); } } }
  }

  // the theme of the month, Maker of the week, newcomer, and the best-rated work (a new week may just have begun)
  for (const m of new Set([T0, T0 + 6 * H].map((t) => new Date(t).toISOString().slice(0, 7)))) { const TH = R.themeOf(m); if (TH) take(uniq(all.filter((i) => i.img && String(i.date).slice(0, 7) === m && TH.re.test(i.title))).slice(0, 4)); }
  const best = (o) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id]) => id), code = new Map(all.map((i) => [R.ytId(i.link), i]));
  take([spotId(html, T0), top.motw?.vid, news.ncw?.id, ...(news.fame || []).slice(0, 2).map((x) => x.id), ...best(top.last), ...best(top.week)].map((id) => code.get(id)));

  // whose the rated works are (the order of the list), and who made something this week (3 signs per maker: is there a row "From makers you follow" to come)
  const apv = {}; for (const id of new Set([...Object.keys(top.week || {}), ...Object.keys(top.all || {})])) { const i = code.get(id); if (i && shown.has(who(i))) apv[id] = i.m; }
  const B = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", aw = uniq(vids.filter((i) => T0 - nw(i) < 7 * DAY)).map((i) => { const h = R.hashStr(who(i)); return B[h & 63] + B[h >>> 6 & 63] + B[h >>> 12 & 63]; }).join("");
  const out = [...need.values()].sort(byDate), p = (i, r) => (pk.has(i.link) ? { ...r, p: 1 } : r);
  return { items: out.filter((i) => !raw.has(i.link)).map((i) => p(i, i)), old: out.filter((i) => raw.has(i.link)).map((i) => { const { ck, g, ...r } = raw.get(i.link); return p(i, r); }), sum: { at: news.updated, pool: pool.map((k) => by.get(k)[0].m), fresh: fresh.map((k) => by.get(k)[0].m), cn, td, ty, gn, apv, aw } };
}
