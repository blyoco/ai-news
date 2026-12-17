// Het archief van video's (dist/archive.json, sinds 11 december 2026, Rodneys wens: "alles wat komt, blijft").
// YouTube geeft per kanaal alleen de 15 nieuwste video's door; wat daaruit viel, verdween eerst ook van de site.
// Nu bewaart de site elke video een jaar. Alleen wat al openbaar op de site stond (titel, kanaal, datum, labels, een stukje tekst);
// de video en het plaatje komen altijd van YouTube zelf. Weg gaat een video als hij ouder is dan een jaar, als zijn kanaal niet meer
// op de site staat (regel uit de bronnenlijst gehaald, of maker weggehaald), of als YouTube twee keer zegt dat hij weg of privé is.
// Hier alleen rekenwerk, zonder internet of bestanden (te testen met jsc); ophalen en wegschrijven staat in server.mjs.
// ARCH_CHECK: videos asked at YouTube per build (every 15 minutes, 6 at a time): 60 is enough for every maker video every 6 hours and the rest every 2 days
export const ARCH_DAYS = 365, ARCH_MAX = 30000, ARCH_TEXT = 160, ARCH_CHECK = 60;
// a YouTube code (11 signs), or a Vimeo video "vm:<number>" (14 December 2026); a Vimeo picture cannot be made from its number, so it is kept (img)
const ID = /^([\w-]{11}|vm:\d{5,12})$/, VM_IMG = /^https:\/\/i\.vimeocdn\.com\/video\/[\w.?=&%-]{5,300}$/;
const idOf = (link) => String(link || "").match(/^https:\/\/www\.youtube\.com\/(?:watch\?v=|shorts\/)([\w-]{11})$/)?.[1] || (String(link || "").match(/^https:\/\/vimeo\.com\/(\d{5,12})$/) ? "vm:" + link.slice(18) : "");
const strs = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string").slice(0, 20) : []);

// one video as the archive keeps it: the link and the picture are made again from the video code (id; s = a Short)
export function slim(i) {
  const id = idOf(i?.link);
  if (!id || typeof i.title !== "string" || !i.title || !i.date) return null;
  const r = { id, title: i.title.slice(0, 200), source: String(i.source || "").slice(0, 120), date: String(i.date), kind: String(i.kind || ""), crafts: strs(i.crafts), tools: strs(i.tools), topics: strs(i.topics) };
  if (i.link.includes("/shorts/")) r.s = 1;
  if (id.startsWith("vm:") && VM_IMG.test(i.img || "")) r.img = i.img;
  const t = String(i.text || "");
  if (t) r.text = t.length > ARCH_TEXT ? t.slice(0, ARCH_TEXT - 1).trimEnd() + "…" : t;
  for (const k of ["cr", "learn", "orig"]) if (i[k]) r[k] = true;
  for (const k of ["m", "mj", "ol"]) if (typeof i[k] === "string" && i[k]) r[k] = i[k];
  if (Array.isArray(i.mt) && i.mt.length) r.mt = strs(i.mt);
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
    // but work that makers sent in comes from Rodney's list, not from YouTube: that says nothing about the video still being there (17 December 2026, TinySongCrew went private)
    // (sub: it stays in the archive as "gone" instead of leaving, or the list of approved work would bring it back every time)
    if (i.feed === "Submitted") { r.sub = 1; if (old?.g) r.g = old.g; }
    by.set(r.id, r);
  }
  const out = [...by.values()].filter((r) => Date.parse(r.date) >= from && ((r.g || 0) < 2 || r.sub || r.m) && keep(r));
  out.sort((a, b) => b.date.localeCompare(a.date));
  return out.slice(0, ARCH_MAX);
}

// which videos to ask YouTube about this time: not the ones still in a feed, not more than once in two days, never asked first.
// Work of makers (m) is asked every 6 hours and first: a maker who makes a channel private should not leave broken videos for days
export const due = (r, now) => now - (r.ck || 0) > (r.m ? 6 * 36e5 : 2 * 864e5);
export function toCheck(items, currentIds, n, now) {
  return items.filter((r) => !currentIds.has(r.id) && due(r, now)).sort((a, b) => (b.m ? 1 : 0) - (a.m ? 1 : 0) || (a.ck || 0) - (b.ck || 0)).slice(0, n);
}

// res: id -> "ok" | "gone" | "?" (no clear answer: nothing changes). Gone on two different runs (hours or days apart, see due) and it leaves.
// Gone once (g = 1): it stays in the archive, but the site no longer shows it (server.mjs); an "ok" later brings it back.
// Work of makers (m, sub) never leaves this way: private is their choice, so it is only out for a while and comes back when it is public
// again (17 December 2026, Rodney's wish). It leaves only when Rodney takes the maker off the site, or after a year.
// When most of a batch looks gone, something else is wrong (YouTube blocking the build, say): then nothing counts.
export function applyChecks(items, res, now) {
  const vals = Object.values(res), gone = vals.filter((x) => x === "gone").length;
  if (vals.length >= 6 && gone > vals.length / 2) return { items, gone: 0, skipped: true };
  const out = [];
  for (const r of items) {
    const x = res[r.id];
    if (x === "ok") { r.ck = now; delete r.g; }
    else if (x === "gone") { r.g = Math.min((r.g || 0) + 1, 2); r.ck = now; if (r.g >= 2 && !r.sub && !r.m) continue; }
    out.push(r);
  }
  return { items: out, gone, skipped: false };
}

// never shrink by accident: a drop of more than 15% (and more than 300 videos) in one go is not believed
export const tooSmall = (before, after) => before - after > 300 && after < before * 0.85;
