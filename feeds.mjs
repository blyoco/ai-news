// De bronnenlijst staat versleuteld in feeds.enc (AES-256-GCM). De sleutel staat nooit in git:
// op GitHub is het de secret FEEDS_KEY, op een computer het bestand .ainevia/feeds.key in de persoonlijke map.
// Lijst aanpassen: node feeds.mjs open  -> feeds.open.mjs bewerken (gaat niet mee in git)  -> node feeds.mjs close
// Nieuwe sleutel (alleen als er nog geen is): node feeds.mjs key
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

export const bn = (q) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setmkt=en-US&setlang=en&qft=sortbydate%3d%221%22`;
export const bnl = (q) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setmkt=nl-NL`;
export const yt = (id) => `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`;
// filter: AI = alleen berichten die AI noemen (algemene vakbladen)
//         CR = algemene bron: een bericht telt alleen als creatief als het zelf over creatie gaat (de rest staat onder All AI news)
//         GEN = nooit creatief (wetenschappelijke papers)
//         T = alleen de titel telt (algemene YouTube-kanalen: hun beschrijvingen staan vol sponsors en links)
// Bronnen zonder CR of GEN zijn creatieve bronnen: al hun berichten staan onder Creative.
export const AI = 1, CR = 2, GEN = 4, T = 8;

const ENC = path.join(import.meta.dirname, "feeds.enc"), OPEN = path.join(import.meta.dirname, "feeds.open.mjs");
const KEY_FILE = path.join(os.homedir(), ".ainevia", "feeds.key");
function key() {
  const k = (process.env.FEEDS_KEY || (fs.existsSync(KEY_FILE) ? fs.readFileSync(KEY_FILE, "utf8") : "")).trim();
  if (!/^[\w-]{43}$/.test(k)) throw new Error(`De sleutel van de bronnenlijst ontbreekt of klopt niet (secret FEEDS_KEY of ${KEY_FILE})`);
  return Buffer.from(k, "base64url");
}
// in het bestand: 12 bytes iv, 16 bytes controlegetal, daarna de ingepakte tekst
function lock(data) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(zlib.gzipSync(JSON.stringify(data))), c.final()]);
  fs.writeFileSync(ENC, Buffer.concat([iv, c.getAuthTag(), body]).toString("base64") + "\n");
}
// foutmeldingen noemen nooit iets uit de lijst: de logboeken op GitHub zijn openbaar
function unlock() {
  const k = key(), b = Buffer.from(fs.readFileSync(ENC, "utf8"), "base64");
  try {
    const d = crypto.createDecipheriv("aes-256-gcm", k, b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()])));
  } catch { throw new Error("feeds.enc gaat niet open: deze sleutel hoort er niet bij"); }
}
// de lijst zelf: [naam, adres, filter, max. aantal berichten, extra's]
export const loadFeeds = () => unlock().feeds;

async function main(cmd) {
  if (cmd === "key") {
    if (fs.existsSync(KEY_FILE)) return console.log("Er is al een sleutel:", KEY_FILE);
    fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
    fs.writeFileSync(KEY_FILE, crypto.randomBytes(32).toString("base64url"), { mode: 0o600, flag: "wx" });
    return console.log("Sleutel gemaakt:", KEY_FILE);
  }
  if (cmd === "open") {
    if (fs.existsSync(OPEN)) return console.log("feeds.open.mjs is al open. Klaar met bewerken? node feeds.mjs close");
    fs.writeFileSync(OPEN, unlock().src); return console.log("Open: feeds.open.mjs. Klaar met bewerken? node feeds.mjs close");
  }
  if (cmd === "close") {
    const src = fs.readFileSync(OPEN, "utf8"), feeds = (await import("./feeds.open.mjs")).default;
    const same = new Set();
    for (const f of feeds) {
      if (typeof f[0] !== "string" || !/^https?:$/.test(new URL(f[1]).protocol) || same.has(f[1])) throw new Error("Fout of dubbel adres: " + f[0] + " " + f[1]);
      same.add(f[1]);
    }
    if (JSON.stringify(JSON.parse(JSON.stringify(feeds))) !== JSON.stringify(feeds)) throw new Error("De lijst mag alleen tekst, getallen en true/false bevatten");
    lock({ src, feeds });
    if (unlock().src !== src) throw new Error("Controle mislukt, feeds.open.mjs blijft staan");
    fs.rmSync(OPEN); return console.log("Op slot:", feeds.length, "bronnen in feeds.enc");
  }
  console.log("Gebruik: node feeds.mjs open | close | key");
}
// geen await hier: feeds.open.mjs haalt zelf weer iets uit dit bestand
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) main(process.argv[2]).catch((e) => { console.error(e.message); process.exitCode = 1; });
