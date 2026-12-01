// De Worker van de site: serveert de pagina, synchroniseert favorieten tussen apparaten en geeft elke 15 minuten het startsein.
// - Klok: elke 15 minuten vraagt deze Worker aan GitHub om de workflow "update news" te starten.
//   GitHub haalt dan het nieuws op en zet de site live. Op je eigen computer hoeft niets te draaien.
//   Nodig: Worker-secret GITHUB_TOKEN (fine-grained token, alleen deze repo, recht "Actions: Read and write").
// - Favorieten-sync: /api/sync (POST = nieuwe code) en /api/sync/CODE (GET, PUT, DELETE).
//   Per code staat in Workers KV (binding FAVS) alleen de lijst bewaarde berichten: geen naam, e-mail of IP-adres.
//   Wrangler maakt de KV-opslag zelf aan bij de eerste deploy.

const ABC = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";      // geen 0/O en 1/I/L: makkelijk over te tikken
const CODE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/;
const MAX_ITEMS = 1000, MAX_BODY = 2_000_000, KEEP_SECONDS = 365 * 86400;   // een lijst die een jaar niet gebruikt wordt, verdwijnt vanzelf

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const words = (v) => (Array.isArray(v) ? v.filter((s) => typeof s === "string").slice(0, 12).map((s) => s.slice(0, 40)) : []);

// alleen bekende velden, korte teksten en echte webadressen
function clean(x) {
  if (!x || typeof x !== "object") return null;
  const link = str(x.link, 2000); if (!/^https?:\/\//i.test(link)) return null;
  const img = str(x.img, 2000);
  const out = { link, title: str(x.title, 400), text: str(x.text, 400), img: /^https:\/\//i.test(img) ? img : "", source: str(x.source, 120), feed: str(x.feed, 120),
    date: str(x.date, 40), kind: str(x.kind, 40), crafts: words(x.crafts), tools: words(x.tools), topics: words(x.topics), cr: x.cr !== false, yt: x.yt === true, saved: str(x.saved, 40) };
  if (x.removed) out.removed = str(x.removed, 40);
  return out;
}

// per bericht wint de nieuwste actie (bewaard of weggehaald); weggehaalde worden 30 dagen onthouden, zodat andere apparaten het ook horen
const stamp = (x) => x.removed || x.saved || "";
function merge(a = [], b = []) {
  const m = new Map();
  for (const x of [...a, ...b]) { const o = m.get(x.link); if (!o || stamp(x) > stamp(o)) m.set(x.link, x); }
  const old = new Date(Date.now() - 30 * 864e5).toISOString();
  let n = 0;
  return [...m.values()].filter((x) => !x.removed || x.removed > old).sort((x, y) => stamp(y).localeCompare(stamp(x)))
    .filter((x) => x.removed || ++n <= MAX_ITEMS).slice(0, MAX_ITEMS * 2);
}
const sig = (items) => items.map((x) => x.link + "|" + stamp(x)).sort().join("\n");

// My feed: de gekozen soorten, vakken, onderwerpen en tools ("k:new-models", "c:animation", "p:code", "t:claude"); de nieuwste versie wint
function cleanMine(m) {
  if (!m || typeof m !== "object" || !Array.isArray(m.items)) return null;
  return { items: [...new Set(m.items.filter((s) => typeof s === "string" && /^[kcpt]:[a-z0-9-]{1,60}$/.test(s)))].slice(0, 200), start: m.start === true, at: str(m.at, 40) };
}
const newerMine = (a, b) => (!b ? a : !a ? b : (b.at || "") > (a.at || "") ? b : a);

class BadRequest extends Error {}
async function readBody(request) {
  const t = await request.text();
  if (t.length > MAX_BODY) throw new BadRequest("too big");
  let j; try { j = JSON.parse(t); } catch { throw new BadRequest("no json"); }
  return { items: (Array.isArray(j?.items) ? j.items : []).map(clean).filter(Boolean), mine: cleanMine(j?.mine) };
}
const store = (env, code, items, mine) => env.FAVS.put("fav:" + code, JSON.stringify({ items, mine, updated: Date.now() }), { expirationTtl: KEEP_SECONDS });

async function sync(request, env, path) {
  if (!env.FAVS) return json({ error: "sync is not set up" }, 503);
  // nieuwe code: 10 willekeurige tekens (31^10 mogelijkheden, niet te raden)
  if (path === "/api/sync") {
    if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
    const body = await readBody(request), items = merge([], body.items);
    for (let n = 0; n < 5; n++) {
      const code = Array.from(crypto.getRandomValues(new Uint32Array(10)), (v) => ABC[v % ABC.length]).join("");
      if ((await env.FAVS.get("fav:" + code)) !== null) continue;
      await store(env, code, items, body.mine);
      return json({ code, items, mine: body.mine }, 201);
    }
    return json({ error: "try again" }, 503);
  }
  const code = (path.match(/^\/api\/sync\/([A-Za-z0-9]+)$/)?.[1] ?? "").toUpperCase();
  if (!CODE.test(code)) return json({ error: "unknown code" }, 404);
  const cur = await env.FAVS.get("fav:" + code, { type: "json" });
  if (!cur) return json({ error: "unknown code" }, 404);
  if (request.method === "GET") {
    // af en toe opnieuw wegschrijven, zodat een lijst die alleen gelezen wordt niet na een jaar verdwijnt
    if (Date.now() - (cur.updated || 0) > 30 * 864e5) await store(env, code, cur.items, cur.mine);
    return json({ items: cur.items, mine: cur.mine ?? null });
  }
  if (request.method === "PUT") {
    const body = await readBody(request), items = merge(cur.items, body.items), mine = newerMine(cur.mine ?? null, body.mine);
    if (sig(items) !== sig(cur.items) || mine !== (cur.mine ?? null)) await store(env, code, items, mine);
    return json({ items, mine });
  }
  if (request.method === "DELETE") { await env.FAVS.delete("fav:" + code); return new Response(null, { status: 204 }); }
  return json({ error: "method not allowed" }, 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/sync" || url.pathname.startsWith("/api/sync/")) {
      try { return await sync(request, env, url.pathname); }
      catch (e) { return e instanceof BadRequest ? json({ error: "bad request" }, 400) : json({ error: "sync is busy, try again later" }, 503); }
    }
    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env) {
    if (!env.GITHUB_TOKEN) throw new Error("GITHUB_TOKEN ontbreekt (Worker-secret)");
    const r = await fetch(`https://api.github.com/repos/${env.GH_REPO}/actions/workflows/update.yml/dispatches`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.GITHUB_TOKEN}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "ai-news-updater (Cloudflare Worker cron)",
      },
      body: JSON.stringify({ ref: "main" }),
    });
    // een fout laat de cron-run in Cloudflare als mislukt zien, zodat je het in het dashboard terugvindt
    if (r.status !== 204) throw new Error(`GitHub gaf ${r.status}: ${(await r.text()).slice(0, 300)}`);
  },
};
