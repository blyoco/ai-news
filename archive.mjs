// Het archief van video's (dist/archive.json, sinds 11 december 2026, Rodneys wens: "alles wat komt, blijft").
// YouTube geeft per kanaal alleen de 15 nieuwste video's door; wat daaruit viel, verdween eerst ook van de site.
// Nu bewaart de site elke video een jaar. Alleen wat al openbaar op de site stond (titel, kanaal, datum, labels, een stukje tekst);
// de video en het plaatje komen altijd van YouTube zelf. Weg gaat een video als hij ouder is dan een jaar, als zijn kanaal niet meer
// op de site staat (regel uit de bronnenlijst gehaald, of maker weggehaald), of als YouTube twee keer zegt dat hij weg of privé is.
// Hier alleen rekenwerk, zonder internet of bestanden (te testen met jsc); ophalen en wegschrijven staat in server.mjs.
// ARCH_CHECK: maker videos asked at YouTube per build at most (every 15 minutes, 6 at a time), about once an hour each; what stands in a channel feed right now is not asked.
// ARCH_REST: other videos per build, about every 2 days each. Their own number, so many makers never push them out (25 December 2026: 60 for all together had become too few)
export const ARCH_DAYS = 365, ARCH_MAX = 30000, ARCH_TEXT = 160, ARCH_CHECK = 250, ARCH_REST = 30;
// a YouTube code (11 signs), or a Vimeo video "vm:<number>" (14 December 2026); a Vimeo picture cannot be made from its number, so it is kept (img)
const ID = /^([\w-]{11}|vm:\d{5,12})$/, VM_IMG = /^https:\/\/i\.vimeocdn\.com\/video\/[\w.?=&%-]{5,300}$/;
const idOf = (link) => String(link || "").match(/^https:\/\/www\.youtube\.com\/(?:watch\?v=|shorts\/)([\w-]{11})$/)?.[1] || (String(link || "").match(/^https:\/\/vimeo\.com\/(\d{5,12})$/) ? "vm:" + link.slice(18) : "");
const strs = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string").slice(0, 20) : []);
// the steps of a video (the maker's own chapters, server.mjs chaptersOf): [seconds, text], at least 3
const chOk = (a) => { const out = Array.isArray(a) ? a.filter((x) => Array.isArray(x) && Number.isInteger(x[0]) && x[0] >= 0 && typeof x[1] === "string" && x[1]).slice(0, 40).map(([t, l]) => [t, l.slice(0, 100)]) : []; return out.length >= 3 ? out : null; };

// one video as the archive keeps it: the link and the picture are made again from the video code (id; s = a Short)
export function slim(i) {
  const id = idOf(i?.link);
  if (!id || typeof i.title !== "string" || !i.title || !i.date) return null;
  const r = { id, title: i.title.slice(0, 200), source: String(i.source || "").slice(0, 120), date: String(i.date), kind: String(i.kind || ""), crafts: strs(i.crafts), tools: strs(i.tools), topics: strs(i.topics) };
  if (i.link.includes("/shorts/")) r.s = 1;
  if (id.startsWith("vm:") && VM_IMG.test(i.img || "")) r.img = i.img;
  const t = String(i.text || "");
  if (t) r.text = t.length > ARCH_TEXT ? t.slice(0, ARCH_TEXT - 1).trimEnd() + "…" : t;
  for (const k of ["cr", "learn", "orig", "tg"]) if (i[k]) r[k] = true;
  if (/^(?:sf|an|mv|mu)$/.test(i.ty || "")) r.ty = i.ty;
  for (const k of ["m", "mj", "ol"]) if (typeof i[k] === "string" && i[k]) r[k] = i[k];
  if (Array.isArray(i.mt) && i.mt.length) r.mt = strs(i.mt);
  // the steps stay with the video (18 December 2026, Rodney: a tutorial lost its steps once YouTube no longer sent it among the 15 newest).
  // Only in cache.json: server.mjs writes them to dist/steps/<video>.json and archive.json only says that there are steps (st)
  const ch = chOk(i.ch); if (ch) { r.ch = ch; const ct = strs(i.ct); if (ct.length) r.ct = ct; }
  return r;
}

// prev: the archive of the previous build; current: all stories of this build; keep(r): is the channel of r still on the site.
// The newest version of a video wins (labels can change); what YouTube said earlier (ck, g) stays with it.
export function mergeArchive(prev, current, keep, now) {
  const by = new Map(), from = now - ARCH_DAYS * 864e5;
  for (const r of prev) if (r && typeof r === "object" && ID.test(r.id) && typeof r.title === "string" && typeof r.date === "string") by.set(r.id, r);
  for (const i of current) {
    if (!i.yt && !i.vm) continue;
    const r = slim(i); if (!r) continue;
    const old = by.get(r.id); if (old?.ck) r.ck = old.ck;   // in a feed now: it exists, so an earlier "gone" (g) is forgotten
    // steps: a YouTube feed has the whole description, so what it says counts (cq: when the build last saw the description);
    // Rodney's list of approved work has no description, so what was known stays
    if (i.yt && i.feed !== "Submitted") r.cq = now;
    else { if (!r.ch && old?.ch) { r.ch = old.ch; if (old.ct) r.ct = old.ct; } if (old?.cq) r.cq = old.cq; }
    // but work that makers sent in comes from Rodney's list, not from YouTube: that says nothing about the video still being there (17 December 2026, a maker went private)
    // (sub: it stays in the archive as "gone" instead of leaving, or the list of approved work would bring it back every time)
    if (i.feed === "Submitted") { r.sub = 1; if (old?.g) r.g = old.g; }
    by.set(r.id, r);
  }
  const out = [...by.values()].filter((r) => Date.parse(r.date) >= from && ((r.g || 0) < 2 || r.sub || r.m) && keep(r));
  out.sort((a, b) => b.date.localeCompare(a.date));
  return out.slice(0, ARCH_MAX);
}

// which videos to ask YouTube about this time: not the ones still in a feed, not more than once in two days, never asked first.
// Work of makers (m) is asked about every hour and first (was 6 hours until 25 December 2026): a maker who makes videos private should not leave broken ones for long.
// A video that was gone (g) is always asked again, also when it is back in a feed: only a clear "ok" brings it back
export const due = (r, now) => now - (r.ck || 0) > (r.m ? 50 * 6e4 : 2 * 864e5);
export function toCheck(items, currentIds, n, now, rest = ARCH_REST) {
  const ask = items.filter((r) => (r.g || !currentIds.has(r.id)) && due(r, now)).sort((a, b) => (a.ck || 0) - (b.ck || 0));
  return [...ask.filter((r) => r.m).slice(0, n), ...ask.filter((r) => !r.m).slice(0, rest)];
}

// res: id -> "ok" | "gone" | "?" (no clear answer: nothing changes). Gone on two different runs (hours or days apart, see due) and it leaves.
// Gone once (g = 1): it stays in the archive, but the site no longer shows it (server.mjs); an "ok" later brings it back.
// Work of makers (m, sub) never leaves this way: private is their choice, so it is only out for a while and comes back when it is public
// again (17 December 2026, Rodney's wish). It leaves only when Rodney takes the maker off the site, or after a year.
// When most of a batch that was fine before now looks gone, and it is not just the work of one or two channels, something else is wrong (YouTube blocking the build, say):
// then nothing counts. Videos that were gone already do not count for this (there are always some, and they are asked every time)
export function applyChecks(items, res, now) {
  const gone = Object.values(res).filter((x) => x === "gone").length, was = items.filter((r) => res[r.id] && !r.g), now0 = was.filter((r) => res[r.id] === "gone");
  if (was.length >= 6 && now0.length > was.length / 2 && new Set(now0.map((r) => r.m || r.source)).size > 2) return { items, gone: 0, skipped: true };
  const out = [];
  for (const r of items) {
    const x = res[r.id];
    if (x === "ok") { r.ck = now; delete r.g; }
    else if (x === "gone") { r.g = Math.min((r.g || 0) + 1, 2); r.ck = now; if (r.g >= 2 && !r.sub && !r.m) continue; }
    out.push(r);
  }
  return { items: out, gone, skipped: false };
}

// which archive videos to ask YouTube for their description (server.mjs, through the Worker): YouTube videos whose description the build never saw
// (in the archive from before 18 December 2026, or only sent in by a maker). Tutorials first, then the work of makers, newest first; never what is gone.
export const CH_ASK = 250;
const chScore = (r) => (r.learn ? 4 : 0) + (r.kind === "Tutorials" ? 2 : 0) + (r.m ? 1 : 0);
// YouTube's rules (21 December 2026): data from the API may be kept, but after 30 days it must be refreshed or deleted. So steps the build saw
// more than CH_OLD ago are asked again (a maker may have changed the description, or the video is gone: then the steps go). Never seen first, then the oldest
export const CH_OLD = 27 * 864e5;
export const chDue = (r, now) => /^[\w-]{11}$/.test(r.id) && !r.g && (!r.cq || (+now || Date.now()) - +r.cq > CH_OLD);
export function chToAsk(items, n, now) {
  return items.filter((r) => chDue(r, now)).sort((a, b) => !a.cq - !b.cq ? !b.cq - !a.cq : !a.cq ? chScore(b) - chScore(a) || b.date.localeCompare(a.date) : a.cq - b.cq).slice(0, n);
}
// descs: id -> the description YouTube gave (a video YouTube did not give is private or gone: no steps). Only with a real answer from YouTube.
// parse(desc, r) -> { ch, ct } or null. Every video asked gets cq, so it is asked only once.
export function applySteps(asked, descs, parse, now) {
  let n = 0;
  for (const r of asked) {
    r.cq = now; const s = typeof descs[r.id] === "string" ? parse(descs[r.id], r) : null, ch = chOk(s?.ch);
    delete r.ch; delete r.ct;
    if (ch) { r.ch = ch; const ct = strs(s.ct); if (ct.length) r.ct = ct; n++; }
  }
  return n;
}

// never shrink by accident: a drop of more than 15% (and more than 300 videos) in one go is not believed
export const tooSmall = (before, after) => before - after > 300 && after < before * 0.85;
