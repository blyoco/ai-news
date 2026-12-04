// De Worker van de site: serveert de pagina, synchroniseert favorieten tussen apparaten en geeft elke 15 minuten het startsein.
// - Klok: elke 15 minuten vraagt deze Worker aan GitHub om de workflow "update news" te starten.
//   GitHub haalt dan het nieuws op en zet de site live. Op je eigen computer hoeft niets te draaien.
//   Nodig: Worker-secret GITHUB_TOKEN (fine-grained token, alleen deze repo, recht "Actions: Read and write").
// - Favorieten-sync: /api/sync (POST = nieuwe code) en /api/sync/CODE (GET, PUT, DELETE).
//   Per code staat in Workers KV (binding FAVS) alleen de lijst bewaarde berichten: geen naam, e-mail of IP-adres.
//   Wrangler maakt de KV-opslag zelf aan bij de eerste deploy.

// - Vertalen: /api/translate vertaalt koppen en intro's van de site naar de gekozen taal (zie onderaan bij "The news in your language").
// - Online zoeken: /api/find zoekt nieuws over een eigen onderwerp van een bezoeker op bij Bing Nieuws, met limieten (zie "Search online").

import { DurableObject } from "cloudflare:workers";

const ABC = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";      // geen 0/O en 1/I/L: makkelijk over te tikken
const CODE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/;
// een lijst die een jaar niet gebruikt wordt, verdwijnt vanzelf; een opgeslagen lijst is hooguit 1 MB (niemand kan de opslag volstoppen)
const MAX_ITEMS = 1000, MAX_BODY = 1_000_000, MAX_STORED = 1_000_000, KEEP_SECONDS = 365 * 86400;

// a visitor, for counting: the IPv4 address, or the IPv6 /64 block (one internet connection gets a whole block of IPv6 addresses)
function ipOf(request) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [a, b] = ip.split("::"), head = a ? a.split(":") : [], tail = b ? b.split(":") : [];
  const all = b === undefined ? head : [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail];
  return all.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(":") + "::/64";
}
// read a request body, but never more than max bytes (also when the sender does not say how big it is)
async function readText(request, max) {
  if (+(request.headers.get("content-length") || 0) > max) throw new TooBig("too big");
  if (!request.body) return "";
  const reader = request.body.getReader(), parts = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    n += value.byteLength; if (n > max) { reader.cancel().catch(() => {}); throw new TooBig("too big"); }
    parts.push(value);
  }
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.byteLength; }
  return new TextDecoder().decode(all);
}
// writes to the shared storage (KV, free plan: 1000 a day for the whole site) are counted per visitor and per day, so nobody can use them all up
const WRITES = { new: [5, 150], put: [200, 450], sub: [5, 100] };   // [per visitor, whole site] per day
async function mayWrite(env, request, kind) {
  if (!env.TR) return true;
  const [mine, all] = WRITES[kind];
  if (await trStore(env).allow(kind, ipOf(request), mine, all)) return true;
  throw new TooMany("daily limit");
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const words = (v) => (Array.isArray(v) ? v.filter((s) => typeof s === "string").slice(0, 12).map((s) => s.slice(0, 40)) : []);

// alleen bekende velden, korte teksten en echte webadressen
function clean(x) {
  if (!x || typeof x !== "object") return null;
  const link = str(x.link, 1500); if (!/^https?:\/\//i.test(link)) return null;
  const img = str(x.img, 1000);
  const out = { link, title: str(x.title, 300), text: str(x.text, 300), img: /^https:\/\//i.test(img) ? img : "", source: str(x.source, 120), feed: str(x.feed, 120),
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

// My feed: de gekozen soorten, vakken, onderwerpen en tools ("k:new-models", "c:animation", "p:code", "t:claude"),
// plus eigen onderwerpen uit Online zoeken ("z:gaussian splatting"); de nieuwste versie wint
const MINE_KEY = /^[kcpt]:[a-z0-9-]{1,60}$/, OWN_KEY = /^z:[\p{L}\p{N} .+#&'-]{2,60}$/u;
function cleanMine(m) {
  if (!m || typeof m !== "object" || !Array.isArray(m.items)) return null;
  return { items: [...new Set(m.items.filter((s) => typeof s === "string" && (MINE_KEY.test(s) || OWN_KEY.test(s))))].slice(0, 200), start: m.start === true, at: str(m.at, 40) };
}
const newerMine = (a, b) => (!b ? a : !a ? b : (b.at || "") > (a.at || "") ? b : a);

class BadRequest extends Error {}
class TooBig extends Error {}
class TooMany extends Error {}
async function readBody(request) {
  const t = await readText(request, MAX_BODY);
  let j; try { j = JSON.parse(t); } catch { throw new BadRequest("no json"); }
  return { items: (Array.isArray(j?.items) ? j.items : []).map(clean).filter(Boolean), mine: cleanMine(j?.mine) };
}
function store(env, code, items, mine) {
  const value = JSON.stringify({ items, mine, updated: Date.now() });
  if (new TextEncoder().encode(value).length > MAX_STORED) throw new TooBig("list too big");
  return env.FAVS.put("fav:" + code, value, { expirationTtl: KEEP_SECONDS });
}

async function sync(request, env, path) {
  if (!env.FAVS) return json({ error: "sync is not set up" }, 503);
  // nieuwe code: 10 willekeurige tekens (31^10 mogelijkheden, niet te raden)
  if (path === "/api/sync") {
    if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
    const body = await readBody(request), items = merge([], body.items);
    await mayWrite(env, request, "new");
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
    if (sig(items) !== sig(cur.items) || mine !== (cur.mine ?? null)) { await mayWrite(env, request, "put"); await store(env, code, items, mine); }
    return json({ items, mine });
  }
  if (request.method === "DELETE") { await env.FAVS.delete("fav:" + code); return new Response(null, { status: 204 }); }
  return json({ error: "method not allowed" }, 405);
}

// ---- kleine bestanden uit de site (today.json, launches.json); het grote nieuwsbestand is te zwaar voor het gratis plan ----
async function asset(env, path) {
  const r = await env.ASSETS.fetch(new Request(new URL(path, "https://assets.local/")));
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}
const slug = (n) => String(n).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// dezelfde regel als op de site: past een bericht bij My feed? Zonder keuzes: elke creatieve lancering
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

// ---- Today: een korte samenvatting van de grootste verhalen, geschreven door de AI van Cloudflare (gratis dagtegoed) ----
// Hooguit één keer per uur een nieuwe (in KV bewaard), zodat het tegoed ruim genoeg is.
// Two kinds: the normal briefing, and "simply explained" for people who do not follow AI (what happened, what a tool is, why it matters).
// Visitors cannot give the AI anything: it only gets the site's own top headlines (today.json) and the site's own tool descriptions (tools.json);
// a visitor only chooses the page, the kind and the language. And what the AI writes is only shown when it is plain sentences (plainText).
const AI_MODELS = ["@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.1-8b-instruct", "@cf/meta/llama-3.2-3b-instruct"];
const SIMPLE_V = 2;   // part of the stored key: a new version of the instruction starts a new summary at once
// only plain sentences: no links, no markup, no code (so a headline in a feed can never make the summary point somewhere else)
const plainText = (t) => !/https?:|www\.|<|>|\{|\}|`|\[|\]/i.test(t);
// the small model sometimes writes on and on: keep at most n whole sentences (never a sentence cut off halfway)
function wholeSentences(t, n, max) {
  // a sentence ends at . ! or ? followed by a space (so "Engine 5.6" stays whole)
  const parts = t.split(/(?<=[.!?]["”’)]?)\s+/).map((x) => x.trim()).filter(Boolean);
  let out = "", k = 0;
  for (const s of parts) {
    if (k === n || !/[.!?]["”’)]?$/.test(s) || (out + " " + s).length > max) break;
    out = out ? out + " " + s : s; k++;
  }
  return out;
}
async function summarize(env, items, scope, simple = false, tools = {}) {
  const top = items.slice(0, simple ? 6 : 10);
  const list = top.map((i, k) => `${k + 1}. ${i.title} (${i.source}${i.n > 1 ? `, covered by ${i.n} sources` : ""})${i.text ? ": " + i.text.slice(0, 160) : ""}`).join("\n");
  const what = scope === "creative" ? "creative AI stories (video, image, music, 3D and design)" : "AI stories";
  let messages;
  if (simple) {
    // what the tools in these stories are, from the site's own list, so the AI does not have to guess
    const names = [...new Set(top.flatMap((i) => (Array.isArray(i.tools) ? i.tools : [])))].filter((n) => typeof tools[n]?.[0] === "string").slice(0, 12);
    const facts = names.map((n) => `- ${n}: ${tools[n][0]}`).join("\n");
    messages = [
      { role: "system", content: "You explain today's AI news to people who do not follow AI and do not know the jargon, such as friends and family. Use only facts from the headlines and descriptions you are given; never guess or add facts. Write 4 to 6 short, plain sentences in English, at most 120 words in total. When you name a tool or company, say in a few words what it is, using the descriptions given. Avoid technical words; if you need one, explain it in a few words. Say what happened and, only where the headlines make it clear, what it means for ordinary people. Write in a calm, friendly tone. No lists, no hype, no introduction such as 'Here is', no closing remark, no links." },
      { role: "user", content: `Today's biggest ${what}:\n${list}${facts ? `\n\nWhat some names are:\n${facts}` : ""}\n\nPlain explanation:` },
    ];
  } else {
    messages = [
      { role: "system", content: "You write a short daily news briefing for a website about AI. Use only facts from the headlines you are given. Write 3 or 4 plain sentences in English, at most 90 words in total. No lists, no hype, no introduction such as 'Here is', no closing remark. Mention company and tool names." },
      { role: "user", content: `Today's biggest ${what}:\n${list}\n\nBriefing:` },
    ];
  }
  for (const model of AI_MODELS) {
    try {
      const r = await env.AI.run(model, { messages, max_tokens: simple ? 300 : 220, temperature: 0.3 });
      let t = typeof r?.response === "string" ? r.response.trim() : "";
      t = t.replace(/^(here is|here's)[^:]*:\s*/i, "").replace(/^(plain explanation|briefing)\s*:\s*/i, "").replace(/^["“]|["”]$/g, "").replace(/\s+/g, " ").trim();
      t = wholeSentences(t, simple ? 6 : 5, simple ? 850 : 900);
      if (t.length > 60 && plainText(t)) return t;
    } catch {}
  }
  return null;
}
async function briefing(env, url) {
  const scope = url.searchParams.get("scope") === "all" ? "all" : "creative", lang = url.searchParams.get("lang") || "";
  const simple = url.searchParams.get("style") === "simple";
  const res = await briefingEn(env, scope, simple);
  // in another language: the translation, or the English one when that is not possible right now
  if (TR_LANGS.has(lang) && res.text) { const t = await briefIn(env, lang, scope + (simple ? ":simple" : ""), res).catch(() => null); if (t) return json({ ...res, text: t, lang, simple }); }
  return json({ ...res, simple });
}
async function briefingEn(env, scope, simple = false) {
  const today = await asset(env, "/today.json");
  const items = today[scope] || [], links = items.map((i) => i.link);
  const key = "brief:" + scope + (simple ? ":simple" + SIMPLE_V : ""), cur = env.FAVS ? await env.FAVS.get(key, { type: "json" }) : null;
  if (cur?.text && (cur.basis === today.updated || Date.now() - cur.at < 60 * 60e3)) return { text: cur.text, links: cur.links, at: cur.at };
  if (!env.AI || items.length < 3) return { text: cur?.text ?? null, links: cur?.links ?? links, at: cur?.at ?? null };
  // one new attempt per 10 minutes for the whole site, also when it fails: visitors never make the AI run over and over
  if (env.TR && !(await trStore(env).once(key, 10 * 60e3))) return { text: cur?.text ?? null, links: cur?.links ?? links, at: cur?.at ?? null };
  const text = await summarize(env, items, scope, simple, simple ? await asset(env, "/tools.json").catch(() => ({})) : {});
  if (!text) return { text: cur?.text ?? null, links: cur?.links ?? links, at: cur?.at ?? null };
  const at = Date.now();
  if (env.FAVS) await env.FAVS.put(key, JSON.stringify({ basis: today.updated, text, links, at }));
  return { text, links, at };
}

// ---- Alerts: browsermeldingen (Web Push) als er iets nieuws uitkomt dat bij iemands My feed past ----
// Opgeslagen per aanmelding: alleen het adres van de meldingsdienst van de browser en de My feed-keuzes.
// De sleutels voor het ondertekenen (VAPID) maakt de Worker zelf één keer aan en bewaart hij in KV.
const PUSH_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)\//i;
const b64u = (data) => btoa(String.fromCharCode(...(typeof data === "string" ? new TextEncoder().encode(data) : data))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function vapid(env) {
  let v = await env.FAVS.get("vapid", { type: "json" });
  if (!v) {
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    v = { jwk: await crypto.subtle.exportKey("jwk", kp.privateKey), pub: b64u(new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey))) };
    await env.FAVS.put("vapid", JSON.stringify(v));
  }
  return v;
}
// een lege melding: de service worker op het apparaat zoekt zelf op wat er nieuw is (dan hoeft er niets versleuteld te worden)
async function sendPush(env, endpoint, v) {
  const head = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const body = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.SITE || "https://ainevia.com" }));
  const key = await crypto.subtle.importKey("jwk", v.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head + "." + body)));
  return fetch(endpoint, { method: "POST", headers: { TTL: "43200", Urgency: "normal", Authorization: `vapid t=${head}.${body}.${b64u(sig)}, k=${v.pub}`, "Content-Length": "0" } });
}
const subKey = async (endpoint) => "sub:" + [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint)))].slice(0, 20).map((b) => b.toString(16).padStart(2, "0")).join("");
async function push(request, env, path) {
  if (!env.FAVS) return json({ error: "alerts are not set up" }, 503);
  if (path === "/api/push/key" && request.method === "GET") return json({ key: (await vapid(env)).pub });
  if (path !== "/api/push/sub") return json({ error: "not found" }, 404);
  const t = await readText(request, 20000);
  let j; try { j = JSON.parse(t); } catch { throw new BadRequest("no json"); }
  const endpoint = str(j?.endpoint, 1000);
  if (!PUSH_HOSTS.test(endpoint)) return json({ error: "unknown push service" }, 400);
  const key = await subKey(endpoint);
  if (request.method === "DELETE") { await env.FAVS.delete(key); return new Response(null, { status: 204 }); }
  if (request.method === "POST") { await mayWrite(env, request, "sub"); await env.FAVS.put(key, JSON.stringify({ endpoint, mine: cleanMine(j.mine), at: Date.now() }), { expirationTtl: KEEP_SECONDS }); return json({ ok: true }, 201); }
  return json({ error: "method not allowed" }, 405);
}
// elke 15 minuten: nieuwe lanceringen sinds de vorige keer? Dan een melding naar wie het in My feed heeft (max. 40 per ronde: limiet gratis plan)
async function alerts(env) {
  if (!env.FAVS) return;
  const data = await asset(env, "/launches.json");
  const now = new Date(Date.now() + 5 * 60e3).toISOString();
  const last = (await env.FAVS.get("push:last")) || new Date(Date.now() - 30 * 60e3).toISOString();
  const fresh = (data.items || []).filter((i) => i.date > last && i.date <= now);
  if (!fresh.length) return;
  await env.FAVS.put("push:last", fresh.reduce((m, i) => (i.date > m ? i.date : m), last));
  const subs = (await env.FAVS.list({ prefix: "sub:" })).keys;
  if (!subs.length) return;
  subs.sort(() => Math.random() - 0.5);   // a different order every round: the 40 per round are not always the same ones
  const v = await vapid(env);
  let sent = 0;
  for (const k of subs) {
    if (sent >= 40) break;
    const s = await env.FAVS.get(k.name, { type: "json" });
    if (!s || !fresh.some((i) => fits(i, s.mine))) continue;
    const r = await sendPush(env, s.endpoint, v); sent++;
    if (r.status === 404 || r.status === 410) await env.FAVS.delete(k.name);   // aanmelding bestaat niet meer
  }
}

// ---- The news in your language: titles and intros translated by Cloudflare's translation model (m2m100, free daily allowance) ----
// Only real stories from the site are translated: the build writes a fingerprint of every title + intro to tk.txt, and the Worker
// checks each one against it. So nobody can put their own text on the site through this, and the allowance only goes to the site's news.
// m2m100 only translates, it does not follow instructions, so a headline can never tell it to write something else.
// Every translation is made once and kept for everyone who reads in that language (Durable Object "Translations", SQLite),
// at most TR_DAY new ones a day; after that the site simply shows English until the next day.
// TR_MAKE: new translations per request; 6 at a time is the quickest (measured: 6 take ~3 s, 12 take ~9 s), the page asks again for the rest
const TR_LANGS = new Set(["nl", "fr", "de", "es", "it", "pt", "pl", "tr", "uk", "ar", "hi", "id", "ja", "ko", "zh-CN"]);
// TR_IP: new translations per visitor per day (a visitor who reads everything in one language needs far fewer; translations made by others are free)
const TR_MODEL = "@cf/meta/m2m100-1.2b", TR_DAY = 1500, TR_IP = 300, TR_ASK = 40, TR_MAKE = 6, TR_KEEP = 60 * 864e5;
const shorten = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s);
const fingerprint = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 24);

export class Translations extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS tr (lang TEXT NOT NULL, k TEXT NOT NULL, t TEXT NOT NULL, x TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (lang, k))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS used (day TEXT PRIMARY KEY, n INTEGER NOT NULL)");
    // Search online: kept results per topic, fingerprints of the stories found (so they can be translated), and the counts per day
    this.sql.exec("CREATE TABLE IF NOT EXISTS find (q TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS ffp (k TEXT PRIMARY KEY, at INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS fday (day TEXT PRIMARY KEY, n INTEGER NOT NULL, salt TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS fwho (day TEXT NOT NULL, h TEXT NOT NULL, n INTEGER NOT NULL, hits INTEGER NOT NULL, PRIMARY KEY (day, h))");
    // writes per visitor per day (h = scrambled address, "*" = the whole site), and when something was last tried (briefing)
    this.sql.exec("CREATE TABLE IF NOT EXISTS wday (day TEXT NOT NULL, kind TEXT NOT NULL, h TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, kind, h))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS once (k TEXT PRIMARY KEY, at INTEGER NOT NULL)");
  }
  // may this visitor write once more today (kind: new code, update, alert sign-up)? Counted right away.
  async allow(kind, ip, mine, all) {
    const day = new Date().toISOString().slice(0, 10), h = await fingerprint(this.dayStart(day, Date.now()) + "|" + ip);
    // (read after the await: another request may have counted in between)
    const n = (who) => this.sql.exec("SELECT n FROM wday WHERE day = ? AND kind = ? AND h = ?", day, kind, who).toArray()[0]?.n ?? 0;
    if (n(h) >= mine || n("*") >= all) return false;
    for (const who of [h, "*"]) this.sql.exec("INSERT INTO wday (day, kind, h, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, kind, h) DO UPDATE SET n = n + 1", day, kind, who);
    return true;
  }
  // today's random value for scrambling addresses; the first call of a new day forgets yesterday's counts and results older than FIND_KEEP
  dayStart(day, now) {
    const d = this.sql.exec("SELECT salt FROM fday WHERE day = ?", day).toArray()[0];
    if (d) return d.salt;
    for (const t of ["fday", "fwho", "wday"]) this.sql.exec(`DELETE FROM ${t} WHERE day < ?`, day);
    this.sql.exec("DELETE FROM find WHERE at < ?", now - FIND_KEEP);
    this.sql.exec("DELETE FROM ffp WHERE at < ?", now - FIND_KEEP);
    this.sql.exec("DELETE FROM once WHERE at < ?", now - 864e5);
    const salt = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    this.sql.exec("INSERT OR IGNORE INTO fday (day, n, salt) VALUES (?, 0, ?)", day, salt);
    return this.sql.exec("SELECT salt FROM fday WHERE day = ?", day).toArray()[0].salt;
  }
  // true for the first one in `ms` milliseconds (then it is noted), false for everyone after that
  once(k, ms) {
    const now = Date.now(), at = this.sql.exec("SELECT at FROM once WHERE k = ?", k).toArray()[0]?.at ?? 0;
    if (now - at < ms) return false;
    this.sql.exec("INSERT OR REPLACE INTO once (k, at) VALUES (?, ?)", k, now);
    return true;
  }
  // Search online: the kept result of a topic, and whether a new look-up is allowed now.
  // The internet address is only used as a scrambled code (sha256 with a random value of today), and today's counts are deleted tomorrow.
  async findBegin(q, ip) {
    const day = new Date().toISOString().slice(0, 10), now = Date.now();
    const h = await fingerprint(this.dayStart(day, now) + "|" + ip);
    // (read after the await: another request may have counted in between)
    const total = this.sql.exec("SELECT n FROM fday WHERE day = ?", day).toArray()[0]?.n ?? 0;
    const who = this.sql.exec("SELECT n, hits FROM fwho WHERE day = ? AND h = ?", day, h).toArray()[0] || { n: 0, hits: 0 };
    const keep = (n) => this.sql.exec("INSERT INTO fwho (day, h, n, hits) VALUES (?, ?, ?, ?) ON CONFLICT(day, h) DO UPDATE SET n = excluded.n, hits = excluded.hits", day, h, n, who.hits + 1);
    if (who.hits >= FIND_HITS) { keep(who.n); return { data: null, at: 0, look: false, over: "you" }; }   // far too many requests from one address
    const row = this.sql.exec("SELECT at, data FROM find WHERE q = ?", q).toArray()[0] || null;
    const fresh = !!row && now - row.at < FIND_FRESH;
    const over = fresh ? "" : who.n >= FIND_IP ? "you" : total >= FIND_DAY ? "day" : "";
    const look = !fresh && !over;
    keep(who.n + (look ? 1 : 0));
    if (look) this.sql.exec("UPDATE fday SET n = n + 1 WHERE day = ?", day);
    return { data: row?.data ?? null, at: row?.at ?? 0, look, over };
  }
  findSave(q, data, keys) {
    const now = Date.now();
    this.sql.exec("INSERT OR REPLACE INTO find (q, at, data) VALUES (?, ?, ?)", q, now, data);
    for (const k of keys.slice(0, FIND_MAX)) this.sql.exec("INSERT OR REPLACE INTO ffp (k, at) VALUES (?, ?)", k, now);
    return now;
  }
  // which of these fingerprints belong to stories the server found online itself
  known(keys) {
    keys = keys.slice(0, TR_ASK);
    return keys.length ? this.sql.exec(`SELECT k FROM ffp WHERE k IN (${keys.map(() => "?").join(",")})`, ...keys).toArray().map((r) => r.k) : [];
  }
  // what is already translated, and how many new ones may be made now (counted against the daily maximum,
  // and with ip also against TR_IP per visitor, so one visitor cannot use up the whole day for everybody)
  async begin(lang, keys, max, ip = "") {
    keys = keys.slice(0, TR_ASK);
    const h = ip ? await fingerprint(this.dayStart(new Date().toISOString().slice(0, 10), Date.now()) + "|" + ip) : "";
    // (read after the await: another request may have counted in between)
    const found = keys.length ? this.sql.exec(`SELECT k, t, x FROM tr WHERE lang = ? AND k IN (${keys.map(() => "?").join(",")})`, lang, ...keys).toArray().map((r) => [r.k, r.t, r.x]) : [];
    const want = Math.min(max, keys.length - found.length);
    if (want <= 0) return { found, allowed: 0, full: false };
    const day = new Date().toISOString().slice(0, 10);
    const row = this.sql.exec("SELECT n FROM used WHERE day = ?", day).toArray()[0];
    if (!row) {   // the first one of a new day: forget translations older than 60 days
      this.sql.exec("DELETE FROM used WHERE day < ?", day);
      this.sql.exec("DELETE FROM tr WHERE at < ?", Date.now() - TR_KEEP);
    }
    const mine = h ? this.sql.exec("SELECT n FROM wday WHERE day = ? AND kind = 'tr' AND h = ?", day, h).toArray()[0]?.n ?? 0 : 0;
    const used = row?.n || 0, allowed = Math.max(0, Math.min(want, TR_DAY - used, h ? TR_IP - mine : want));
    this.sql.exec("INSERT INTO used (day, n) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET n = excluded.n", day, used + allowed);
    if (h && allowed) this.sql.exec("INSERT INTO wday (day, kind, h, n) VALUES (?, 'tr', ?, ?) ON CONFLICT(day, kind, h) DO UPDATE SET n = n + excluded.n", day, h, allowed);
    return { found, allowed, full: allowed < want };
  }
  save(lang, rows) {
    const now = Date.now();
    for (const [k, t, x] of rows.slice(0, TR_ASK)) this.sql.exec("INSERT OR REPLACE INTO tr (lang, k, t, x, at) VALUES (?, ?, ?, ?, ?)", lang, k, t, x, now);
  }
}
const trStore = (env) => env.TR.get(env.TR.idFromName("all"));

// one piece of text; null when it did not work (then nothing is kept and the site shows the original)
async function translateText(env, text, from, to) {
  if (!text) return "";
  if (!env.AI) return env.FAKE_AI ? `[${to}] ${text}` : null;   // FAKE_AI: only in the local test setup
  try {
    const r = await env.AI.run(TR_MODEL, { text, source_lang: from, target_lang: to === "zh-CN" ? "zh" : to });
    const t = typeof r?.translated_text === "string" ? r.translated_text.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim() : "";
    return t ? t.slice(0, text.length * 3 + 40) : null;
  } catch { return null; }
}

// POST {lang, items: [[title, intro], ...]} -> {tr: [[title, intro] | null (not yet, ask again) | 0 (never: not from the site, or already that language)]}
async function translate(request, env) {
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!env.TR) return json({ error: "translation is not set up" }, 503);
  const body = await readText(request, 60000);
  let j; try { j = JSON.parse(body); } catch { throw new BadRequest("no json"); }
  const lang = str(j?.lang, 8); if (!TR_LANGS.has(lang)) throw new BadRequest("unknown language");
  const items = (Array.isArray(j?.items) ? j.items : []).slice(0, TR_ASK).map((x) => [str(x?.[0], 400), str(x?.[1], 400)]);
  const r = await env.ASSETS.fetch(new Request("https://assets.local/tk.txt"));
  if (!r.ok) return json({ error: "translation is not set up" }, 503);
  const list = await r.text(), to = lang.slice(0, 2);
  const keys = await Promise.all(items.map(([t, x]) => fingerprint(t + "\n" + x)));
  // the language a story is in: English, or Dutch for the Dutch news sources; "" = not a story from this site
  const from = keys.map((k) => (list.includes("\n" + k + "\n") ? "en" : list.includes("\n" + k + " nl\n") ? "nl" : ""));
  // stories that Search online found for a visitor count too: the server fetched those itself (English news)
  const unknown = [...new Set(keys.filter((k, n) => !from[n]))];
  if (unknown.length) { const kn = new Set(await trStore(env).known(unknown)); keys.forEach((k, n) => { if (!from[n] && kn.has(k)) from[n] = "en"; }); }
  const can = (n) => from[n] && from[n] !== to;
  const ask = [...new Set(keys.filter((k, n) => can(n)))];
  const done = new Map();
  let wait = false;
  if (ask.length) {
    const store = trStore(env), { found, allowed, full } = await store.begin(lang, ask, TR_MAKE, ipOf(request));
    for (const [k, t, x] of found) done.set(k, [t, x]);
    wait = full;
    const todo = ask.filter((k) => !done.has(k)).slice(0, allowed);
    const made = await Promise.all(todo.map(async (k) => {
      const n = keys.indexOf(k), [t, x] = items[n];
      const [tt, tx] = await Promise.all([translateText(env, t, from[n], lang), translateText(env, shorten(x, 200), from[n], lang)]);
      return tt && tx !== null ? [k, tt, tx] : null;
    }));
    const rows = made.filter(Boolean);
    if (rows.length < todo.length) wait = true;   // the translation service did not answer for some: try again later
    if (rows.length) { await store.save(lang, rows); for (const [k, t, x] of rows) done.set(k, [t, x]); }
  }
  return json({ tr: keys.map((k, n) => done.get(k) || (can(n) ? null : 0)), wait });
}

// the daily summary in the chosen language (one translation per summary and language, kept like the stories)
async function briefIn(env, lang, scope, res) {
  if (!env.TR || !res.text || !res.at) return null;
  const store = trStore(env), key = `brief:${scope}:${res.at}`, { found, allowed } = await store.begin(lang, [key], 1);
  if (found.length) return found[0][1];
  if (!allowed) return null;
  const parts = res.text.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean).slice(0, 8) ?? [];
  const out = await Promise.all(parts.map((s) => translateText(env, s, "en", lang)));
  if (!out.length || out.some((s) => !s)) return null;
  const text = out.join(" ").slice(0, 1500);
  await store.save(lang, [[key, text, ""]]);
  return text;
}

// ---- Search online: news about a topic of a visitor's own, shown only to that visitor ----
// GET /api/find?q=<words> -> {q, items, at, limit}. The server looks the words up at Bing News (Google News when Bing gives nothing).
// Three limits, so a thousand visitors do not add up to a thousand times as many look-ups:
// - a result is kept FIND_FRESH (an hour) for everybody: a topic that 1000 people follow is looked up at most 24 times a day;
// - one internet address may start at most FIND_IP new look-ups a day (and FIND_HITS requests in all);
// - the whole site does at most FIND_DAY new look-ups a day; after that everybody gets the kept results until the next day.
// What is found is shown as plain text with only web links (like all news on the site) and is never shown to other visitors.
const FIND_DAY = 1500, FIND_IP = 25, FIND_HITS = 400, FIND_FRESH = 60 * 60e3, FIND_KEEP = 3 * 864e5, FIND_MAX = 30;
// the same rule as in the page: letters, digits and a few signs, lower case, at most 60 characters
const findTerm = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\s.+#&'-]/gu, " ").replace(/\s+/g, " ").slice(0, 60).trim();
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const cp = (n) => { try { return String.fromCodePoint(n); } catch { return ""; } };
const decode = (s = "") => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&#x([0-9a-f]+);/gi, (_, h) => cp(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => cp(+d)).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m);
const strip = (s = "") => decode(decode(s)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (x, n) => x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i"))?.[1];
// other scripts than Latin: English news is asked for, so these are skipped (as for the site's own Bing searches)
const OTHER_SCRIPT = /[Ѐ-ӿ֐-׿؀-ۿऀ-ॿ฀-๿぀-ヿ一-鿿가-힯]/;
const OTHER_WORDS = /\b(de|le|les|des|pour|une|est|avec|dans|sur|el|los|las|para|una|con|del|da|dos|das|em|não|der|die|und|mit|ist|il|di|che|per|nel)\b/gi;
function readFeed(xml, google) {
  const out = [];
  for (const b of (xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? []).slice(0, 80)) {
    let title = strip(tag(b, "title")), link = decode(tag(b, "link") ?? "").trim(), src = "", img = "", text = "";
    if (google) { src = strip(tag(b, "source")); if (src && title.endsWith(" - " + src)) title = title.slice(0, -(src.length + 3)); }
    else {
      src = strip(tag(b, "News:Source")); text = shorten(strip(tag(b, "description") ?? ""), 280);
      try { link = new URL(link).searchParams.get("url") || link; } catch {}
      const bi = decode(tag(b, "News:Image") ?? ""); if (/^https?:\/\//i.test(bi)) img = bi.replace(/^http:/, "https:") + "&w=640&h=360&c=14";
    }
    const d = new Date(strip(tag(b, "pubDate") ?? ""));
    if (!title || !/^https?:\/\//i.test(link) || OTHER_SCRIPT.test(title + src) || (title.match(OTHER_WORDS) ?? []).length >= 2 || /^(note|vc\.ru)$/i.test(src)) continue;   // only real web links, English news, no blog platforms
    out.push({ title: title.slice(0, 300), text, link: link.slice(0, 1500), img: img.slice(0, 1000), source: (src || (google ? "Google News" : "Bing News")).slice(0, 120), date: isNaN(d) ? "" : d.toISOString() });
    if (out.length === FIND_MAX) break;
  }
  return out;
}
// null when neither answered
async function lookUp(q) {
  const get = async (u) => {
    const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (ai-news-reader/1.0)", accept: "application/rss+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return (await r.text()).slice(0, 800000);
  };
  let items = null;
  try { items = readFeed(await get(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setmkt=en-US&setlang=en&qft=sortbydate%3d%221%22`), false); } catch {}
  if (!items?.length) try { items = readFeed(await get(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`), true); } catch {}
  return items;
}
async function find(request, env, url) {
  if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
  if (!env.TR) return json({ error: "search is not set up" }, 503);
  const q = findTerm(url.searchParams.get("q"));
  if (q.length < 2) throw new BadRequest("too short");
  const store = trStore(env), b = await store.findBegin(q, ipOf(request));
  const kept = b.data ? JSON.parse(b.data) : null;
  // kept result (fresh, or the last one when a limit is reached), or only the limit
  if (!b.look) return kept ? json({ q, items: kept, at: b.at, limit: b.over }) : json({ q, limit: b.over || "busy" }, 429);
  const items = await lookUp(q);
  if (!items) return kept ? json({ q, items: kept, at: b.at, limit: "" }) : json({ q, error: "busy, try again later" }, 503);
  const keys = await Promise.all(items.map((i) => fingerprint(i.title + "\n" + i.text)));
  const at = await store.findSave(q, JSON.stringify(items), keys);
  return json({ q, items, at, limit: "" });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), p = url.pathname;
    // www.ainevia.com -> ainevia.com (one address for the site; same page, same filters)
    if (url.hostname === "www.ainevia.com") { url.hostname = "ainevia.com"; return Response.redirect(url.toString(), 301); }
    const fail = (e) => (e instanceof BadRequest ? json({ error: "bad request" }, 400) : e instanceof TooBig ? json({ error: "too big" }, 413)
      : e instanceof TooMany ? json({ error: "daily limit reached, try again tomorrow" }, 429) : json({ error: "busy, try again later" }, 503));
    // schrijven (sync, meldingen) hooguit 30 keer per minuut per bezoeker, tegen volspammen (binding LIMIT in wrangler.jsonc);
    // het IP-adres wordt alleen hiervoor even geteld, niet bewaard
    if (request.method !== "GET" && (p.startsWith("/api/sync") || p.startsWith("/api/push/")) && env.LIMIT) {
      try { if (!(await env.LIMIT.limit({ key: ipOf(request) })).success) return json({ error: "too many requests, try again in a minute" }, 429); } catch {}
    }
    // een synccode opvragen ook hooguit ~30 keer per minuut per bezoeker (binding READS): een rem tegen het gokken van duizenden codes,
    // die anders de leesruimte van de opslag opmaken. Cloudflare telt per machine, dus het is een ruwe rem, geen exacte grens.
    // De pagina zelf vraagt normaal maar af en toe (na een wijziging, bij terugkomen, elke 10 minuten); een 429 toont ze als "offline"
    if (request.method === "GET" && p.startsWith("/api/sync/") && env.READS) {
      try { if (!(await env.READS.limit({ key: ipOf(request) })).success) return json({ error: "too many requests, try again in a minute" }, 429); } catch {}
    }
    if (p === "/api/sync" || p.startsWith("/api/sync/")) { try { return await sync(request, env, p); } catch (e) { return fail(e); } }
    if (p === "/api/briefing") { try { return await briefing(env, url); } catch (e) { return fail(e); } }
    if (p === "/api/translate") { try { return await translate(request, env); } catch (e) { return fail(e); } }
    if (p === "/api/find") { try { return await find(request, env, url); } catch (e) { return fail(e); } }
    if (p.startsWith("/api/push/")) { try { return await push(request, env, p); } catch (e) { return fail(e); } }
    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    // meldingen versturen mag nooit het startsein voor het verversen in de weg zitten
    ctx.waitUntil(alerts(env).catch((e) => console.error("alerts:", e)));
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
