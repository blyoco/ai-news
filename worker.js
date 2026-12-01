// De Worker van de site: serveert de pagina, synchroniseert favorieten tussen apparaten en geeft elke 15 minuten het startsein.
// - Klok: elke 15 minuten vraagt deze Worker aan GitHub om de workflow "update news" te starten.
//   GitHub haalt dan het nieuws op en zet de site live. Op je eigen computer hoeft niets te draaien.
//   Nodig: Worker-secret GITHUB_TOKEN (fine-grained token, alleen deze repo, recht "Actions: Read and write").
// - Favorieten-sync: /api/sync (POST = nieuwe code) en /api/sync/CODE (GET, PUT, DELETE).
//   Per code staat in Workers KV (binding FAVS) alleen de lijst bewaarde berichten: geen naam, e-mail of IP-adres.
//   Wrangler maakt de KV-opslag zelf aan bij de eerste deploy.

// - Vertalen: /api/translate vertaalt koppen en intro's van de site naar de gekozen taal (zie onderaan bij "The news in your language").

import { DurableObject } from "cloudflare:workers";

const ABC = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";      // geen 0/O en 1/I/L: makkelijk over te tikken
const CODE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/;
// een lijst die een jaar niet gebruikt wordt, verdwijnt vanzelf; een opgeslagen lijst is hooguit 1 MB (niemand kan de opslag volstoppen)
const MAX_ITEMS = 1000, MAX_BODY = 1_000_000, MAX_STORED = 1_000_000, KEEP_SECONDS = 365 * 86400;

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

// My feed: de gekozen soorten, vakken, onderwerpen en tools ("k:new-models", "c:animation", "p:code", "t:claude"); de nieuwste versie wint
function cleanMine(m) {
  if (!m || typeof m !== "object" || !Array.isArray(m.items)) return null;
  return { items: [...new Set(m.items.filter((s) => typeof s === "string" && /^[kcpt]:[a-z0-9-]{1,60}$/.test(s)))].slice(0, 200), start: m.start === true, at: str(m.at, 40) };
}
const newerMine = (a, b) => (!b ? a : !a ? b : (b.at || "") > (a.at || "") ? b : a);

class BadRequest extends Error {}
class TooBig extends Error {}
async function readBody(request) {
  if (+(request.headers.get("content-length") || 0) > MAX_BODY) throw new TooBig("too big");
  const t = await request.text();
  if (t.length > MAX_BODY) throw new TooBig("too big");
  let j; try { j = JSON.parse(t); } catch { throw new BadRequest("no json"); }
  return { items: (Array.isArray(j?.items) ? j.items : []).map(clean).filter(Boolean), mine: cleanMine(j?.mine) };
}
function store(env, code, items, mine) {
  const value = JSON.stringify({ items, mine, updated: Date.now() });
  if (value.length > MAX_STORED) throw new TooBig("list too big");
  return env.FAVS.put("fav:" + code, value, { expirationTtl: KEEP_SECONDS });
}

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
    if (s === "claude-chatgpt") return (i.tools || []).some((x) => x === "Claude" || x === "ChatGPT");
    return (i.tools || []).some((x) => slug(x) === s);
  });
}

// ---- Today: een korte samenvatting van de grootste verhalen, geschreven door de AI van Cloudflare (gratis dagtegoed) ----
// Hooguit één keer per uur een nieuwe (in KV bewaard), zodat het tegoed ruim genoeg is.
const AI_MODELS = ["@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.1-8b-instruct", "@cf/meta/llama-3.2-3b-instruct"];
async function summarize(env, items, scope) {
  const list = items.slice(0, 10).map((i, k) => `${k + 1}. ${i.title} (${i.source}${i.n > 1 ? `, covered by ${i.n} sources` : ""})${i.text ? ": " + i.text.slice(0, 160) : ""}`).join("\n");
  const messages = [
    { role: "system", content: "You write a short daily news briefing for a website about AI. Use only facts from the headlines you are given. Write 3 or 4 plain sentences in English, at most 90 words in total. No lists, no hype, no introduction such as 'Here is', no closing remark. Mention company and tool names." },
    { role: "user", content: `Today's biggest ${scope === "creative" ? "creative AI stories (video, image, music, 3D and design)" : "AI stories"}:\n${list}\n\nBriefing:` },
  ];
  for (const model of AI_MODELS) {
    try {
      const r = await env.AI.run(model, { messages, max_tokens: 220, temperature: 0.3 });
      let t = typeof r?.response === "string" ? r.response.trim() : "";
      t = t.replace(/^(here is|here's)[^:]*:\s*/i, "").replace(/^["“]|["”]$/g, "").trim();
      if (t.length > 60) return t.slice(0, 900);
    } catch {}
  }
  return null;
}
async function briefing(env, url) {
  const scope = url.searchParams.get("scope") === "all" ? "all" : "creative", lang = url.searchParams.get("lang") || "";
  const res = await briefingEn(env, scope);
  // in another language: the translation, or the English one when that is not possible right now
  if (TR_LANGS.has(lang) && res.text) { const t = await briefIn(env, lang, scope, res).catch(() => null); if (t) return json({ ...res, text: t, lang }); }
  return json(res);
}
async function briefingEn(env, scope) {
  const today = await asset(env, "/today.json");
  const items = today[scope] || [], links = items.map((i) => i.link);
  const key = "brief:" + scope, cur = env.FAVS ? await env.FAVS.get(key, { type: "json" }) : null;
  if (cur?.text && (cur.basis === today.updated || Date.now() - cur.at < 60 * 60e3)) return { text: cur.text, links: cur.links, at: cur.at };
  if (!env.AI || items.length < 3) return { text: cur?.text ?? null, links: cur?.links ?? links, at: cur?.at ?? null };
  const text = await summarize(env, items, scope);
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
  const body = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.SITE || "https://ainews.rodneybalai.workers.dev" }));
  const key = await crypto.subtle.importKey("jwk", v.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head + "." + body)));
  return fetch(endpoint, { method: "POST", headers: { TTL: "43200", Urgency: "normal", Authorization: `vapid t=${head}.${body}.${b64u(sig)}, k=${v.pub}`, "Content-Length": "0" } });
}
const subKey = async (endpoint) => "sub:" + [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint)))].slice(0, 20).map((b) => b.toString(16).padStart(2, "0")).join("");
async function push(request, env, path) {
  if (!env.FAVS) return json({ error: "alerts are not set up" }, 503);
  if (path === "/api/push/key" && request.method === "GET") return json({ key: (await vapid(env)).pub });
  if (path !== "/api/push/sub") return json({ error: "not found" }, 404);
  const t = await request.text(); if (t.length > 20000) throw new BadRequest("too big");
  let j; try { j = JSON.parse(t); } catch { throw new BadRequest("no json"); }
  const endpoint = str(j?.endpoint, 1000);
  if (!PUSH_HOSTS.test(endpoint)) return json({ error: "unknown push service" }, 400);
  const key = await subKey(endpoint);
  if (request.method === "DELETE") { await env.FAVS.delete(key); return new Response(null, { status: 204 }); }
  if (request.method === "POST") { await env.FAVS.put(key, JSON.stringify({ endpoint, mine: cleanMine(j.mine), at: Date.now() }), { expirationTtl: KEEP_SECONDS }); return json({ ok: true }, 201); }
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
const TR_MODEL = "@cf/meta/m2m100-1.2b", TR_DAY = 1500, TR_ASK = 40, TR_MAKE = 6, TR_KEEP = 60 * 864e5;
const shorten = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s);
const fingerprint = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 24);

export class Translations extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS tr (lang TEXT NOT NULL, k TEXT NOT NULL, t TEXT NOT NULL, x TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (lang, k))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS used (day TEXT PRIMARY KEY, n INTEGER NOT NULL)");
  }
  // what is already translated, and how many new ones may be made now (counted against the daily maximum)
  begin(lang, keys, max) {
    keys = keys.slice(0, TR_ASK);
    const found = keys.length ? this.sql.exec(`SELECT k, t, x FROM tr WHERE lang = ? AND k IN (${keys.map(() => "?").join(",")})`, lang, ...keys).toArray().map((r) => [r.k, r.t, r.x]) : [];
    const want = Math.min(max, keys.length - found.length);
    if (want <= 0) return { found, allowed: 0, full: false };
    const day = new Date().toISOString().slice(0, 10);
    const row = this.sql.exec("SELECT n FROM used WHERE day = ?", day).toArray()[0];
    if (!row) {   // the first one of a new day: forget translations older than 60 days
      this.sql.exec("DELETE FROM used WHERE day < ?", day);
      this.sql.exec("DELETE FROM tr WHERE at < ?", Date.now() - TR_KEEP);
    }
    const used = row?.n || 0, allowed = Math.max(0, Math.min(want, TR_DAY - used));
    this.sql.exec("INSERT INTO used (day, n) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET n = excluded.n", day, used + allowed);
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
  const body = await request.text(); if (body.length > 60000) throw new TooBig("too big");
  let j; try { j = JSON.parse(body); } catch { throw new BadRequest("no json"); }
  const lang = str(j?.lang, 8); if (!TR_LANGS.has(lang)) throw new BadRequest("unknown language");
  const items = (Array.isArray(j?.items) ? j.items : []).slice(0, TR_ASK).map((x) => [str(x?.[0], 400), str(x?.[1], 400)]);
  const r = await env.ASSETS.fetch(new Request("https://assets.local/tk.txt"));
  if (!r.ok) return json({ error: "translation is not set up" }, 503);
  const list = await r.text(), to = lang.slice(0, 2);
  const keys = await Promise.all(items.map(([t, x]) => fingerprint(t + "\n" + x)));
  // the language a story is in: English, or Dutch for the Dutch news sources; "" = not a story from this site
  const from = keys.map((k) => (list.includes("\n" + k + "\n") ? "en" : list.includes("\n" + k + " nl\n") ? "nl" : ""));
  const can = (n) => from[n] && from[n] !== to;
  const ask = [...new Set(keys.filter((k, n) => can(n)))];
  const done = new Map();
  let wait = false;
  if (ask.length) {
    const store = trStore(env), { found, allowed, full } = await store.begin(lang, ask, TR_MAKE);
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url), p = url.pathname;
    const fail = (e) => (e instanceof BadRequest ? json({ error: "bad request" }, 400) : e instanceof TooBig ? json({ error: "too big" }, 413) : json({ error: "busy, try again later" }, 503));
    // schrijven (sync, meldingen) hooguit 30 keer per minuut per bezoeker, tegen volspammen; het IP-adres wordt alleen hiervoor even geteld, niet bewaard
    if (request.method !== "GET" && p.startsWith("/api/") && env.LIMIT) {
      try { if (!(await env.LIMIT.limit({ key: request.headers.get("cf-connecting-ip") || "unknown" })).success) return json({ error: "too many requests, try again in a minute" }, 429); } catch {}
    }
    if (p === "/api/sync" || p.startsWith("/api/sync/")) { try { return await sync(request, env, p); } catch (e) { return fail(e); } }
    if (p === "/api/briefing") { try { return await briefing(env, url); } catch (e) { return fail(e); } }
    if (p === "/api/translate") { try { return await translate(request, env); } catch (e) { return fail(e); } }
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
