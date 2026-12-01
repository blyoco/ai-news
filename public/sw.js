// Service worker of Creative AI News: only for alerts (notifications) and installing the site as an app.
// It does not cache pages, so you always get the newest version of the site.
// A push from the server carries no data: this worker looks up the newest launches itself and shows the ones that fit your My feed.

const STORE = "ainews-sw";
const get = async (k) => { const r = await (await caches.open(STORE)).match("/__" + k); return r ? r.json() : null; };
const put = async (k, v) => (await caches.open(STORE)).put("/__" + k, new Response(JSON.stringify(v)));

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// the page sends your My feed choices, so the worker knows what to show, and the words for the notification in your language
self.addEventListener("message", (e) => {
  if (e.data?.type !== "mine") return;
  const ui = e.data.ui && typeof e.data.ui === "object" ? e.data.ui : null;
  e.waitUntil(Promise.all([put("mine", e.data.mine), ui ? put("ui", ui) : null]));
});
// "and 2 more new launches", in the language of the page (the right plural form via the browser)
function moreText(ui, n) {
  let v = ui?.more;
  if (v && typeof v === "object") { try { v = v[new Intl.PluralRules(ui.lang).select(n)] ?? v.other; } catch { v = v.other; } }
  return typeof v === "string" ? v.replace("{n}", n) : `and ${n} more new launch${n === 1 ? "" : "es"}`;
}

const slug = (n) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// the same rule as on the site: a story fits when it is about any of your choices; without choices: every creative launch
function fits(i, mine) {
  const items = mine?.items || [];
  if (!items.length) return i.cr !== false;
  return items.some((key) => {
    const t = key[0], s = key.slice(2);
    if (t === "k") return slug(i.kind || "") === s;
    if (t === "c") return (i.crafts || []).some((c) => slug(c) === s);
    if (t === "p") return (i.topics || []).some((c) => slug(c) === s);
    if (t === "z") return ((i.title || "") + " " + (i.text || "")).toLowerCase().includes(s);   // an own topic: the words in the story
    if (s === "claude-chatgpt") return (i.tools || []).some((x) => x === "Claude" || x === "ChatGPT");
    return (i.tools || []).some((x) => slug(x) === s);
  });
}

self.addEventListener("push", (e) => e.waitUntil((async () => {
  const mine = await get("mine"), seen = (await get("seen")) || [], ui = (await get("ui")) || {};
  let list = [];
  try { list = (await (await fetch("/launches.json", { cache: "no-store" })).json()).items || []; } catch {}
  const hits = list.filter((i) => !seen.includes(i.link) && fits(i, mine));
  if (!hits.length) return self.registration.showNotification("Creative AI News", { body: typeof ui.one === "string" ? ui.one : "Something new launched in your feed.", icon: "/icon-192.png", badge: "/icon-192.png", tag: "launch", data: { url: "/#my-feed" } });
  await put("seen", [...hits.map((h) => h.link), ...seen].slice(0, 400));
  const top = hits[0], more = hits.length - 1;
  return self.registration.showNotification(top.title, {
    body: top.source + (more ? " · " + moreText(ui, more) : ""),
    icon: "/icon-192.png", badge: "/icon-192.png", tag: "launch", data: { url: more ? "/#my-feed,new-models" : top.link },
  });
})()));

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data?.url || "/"));
});
