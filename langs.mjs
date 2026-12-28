// The language of a maker's work (28 December 2026, Rodney's idea: visitors should be able to pick work in their own language later).
// Only arithmetic, so it can be tested without a build (jsc -m). The build writes a proposal per maker to dist/langs.json, with what it is based on;
// Rodney decides on the admin page (Makers > Talen). Codes: M_LG in worker.js knows the same ones. "xx" = no words (instrumental).
export const LANGS = ["en", "nl", "de", "fr", "es", "pt", "it", "ca", "pl", "cs", "sk", "hu", "ro", "sv", "no", "da", "fi", "et", "lv", "lt", "ru", "uk", "bg", "sr", "hr", "sl", "el", "tr", "az", "hy", "ka", "ar", "fa", "he", "ur", "hi", "bn", "pa", "ta", "te", "id", "ms", "tl", "vi", "th", "ja", "ko", "zh", "sw", "af", "xx"];
const OK = new Set(LANGS), ALIAS = { nb: "no", nn: "no", iw: "he", in: "id", fil: "tl", yue: "zh", cmn: "zh", zxx: "xx", hsb: "", und: "", mul: "", mis: "" };
export const langCode = (c) => { const b = String(c || "").toLowerCase().split(/[-_]/)[0], x = Object.hasOwn(ALIAS, b) ? ALIAS[b] : b; return OK.has(x) ? x : ""; };

const SCRIPTS = [["ja", /[\u3040-\u30ff]/g], ["ko", /[\uac00-\ud7af\u1100-\u11ff]/g], ["zh", /[\u4e00-\u9fff]/g], ["cy", /[\u0400-\u04ff]/g], ["ar", /[\u0600-\u06ff\u0750-\u077f]/g], ["he", /[\u0590-\u05ff]/g], ["hi", /[\u0900-\u097f]/g], ["bn", /[\u0980-\u09ff]/g],
  ["pa", /[\u0a00-\u0a7f]/g], ["ta", /[\u0b80-\u0bff]/g], ["te", /[\u0c00-\u0c7f]/g], ["th", /[\u0e00-\u0e7f]/g], ["hy", /[\u0530-\u058f]/g], ["ka", /[\u10a0-\u10ff]/g], ["el", /[\u0370-\u03ff]/g]];
// the language of a script, "" when it is only a few letters between other words (a Japanese title may hold more kanji than kana: any two kana make it Japanese)
export function scriptOf(t) {
  const all = (t.match(/\p{L}/gu) || []).length; if (!all) return "";
  const n = Object.fromEntries(SCRIPTS.map(([k, re]) => [k, (t.match(re) || []).length]));
  if (n.ja >= 2 && n.ja + n.zh >= 4) return n.ja + n.zh >= all * 0.25 ? "ja" : "";
  const [k, c] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  if (c < 3 || c < all * 0.25) return "";
  if (k === "cy") return /[іїєґ]/i.test(t) ? "uk" : /[ђћџјљњ]/i.test(t) ? "sr" : "ru";
  if (k === "ar") return /[ٹڈڑںے]/.test(t) ? "ur" : /[پچژگ]/.test(t) ? "fa" : "ar";
  return k;
}
const W = (s) => new Set(s.split(" "));
const WORDS = {
  en: W("the and of to is you your in for with this that my we are it was from what when who her his they not where every i she he"),
  nl: W("de het een en van ik je niet dat met voor op zijn mijn maar wat jij wij naar ook nog als er deze jouw"),
  de: W("der die das und ich nicht ist ein eine mit für auf du wir sich dem den im von zu wenn mein dein auch wie noch über"),
  fr: W("le la les des et je tu une est dans pour que qui sur avec pas nous vous mon ton ce cette au du elle il où"),
  es: W("el la los las y que una es en por para con mi tu del no se su como pero cuando donde yo más este esta sin al"),
  pt: W("o os as e que uma é em por para com meu minha teu seu do da dos das não se como mas quando você eu mais este esta sem ao no na"),
  it: W("il lo gli e che una è di per con mio tuo del della non si come ma quando io più questo questa senza nel nella sono"),
  pl: W("w na nie się z jest że jak ale czy ty ja mój dla po tylko gdy który przez"),
  tr: W("ve bir bu için ile ne ben sen o da de gibi ama çok daha var yok her benim senin kadar değil"),
  sv: W("och att det är jag du en ett som på för med inte av den till min din har om när vi"),
  no: W("og at det er jeg du en et som på for med ikke av den til min din har om når vi"),
  da: W("og at det er jeg du en et som på for med ikke af den til min din har om når vi"),
  fi: W("ja ei se että minä sinä kun niin mutta oli hän kuin olen joka tämä"),
  id: W("dan yang di ini itu dengan untuk aku kamu tidak dari ke ada akan dalam kau cinta"),
  tl: W("ang ng mga sa ko mo ay na hindi ako ikaw kung para pag ibig"),
  vi: W("và là của không anh em một người cho trong những tôi có được với"),
  ro: W("și de la nu o un în cu pe este că mai din eu tu pentru ce sunt"),
  cs: W("je se na že jak ale jsem ty já pro když není jsi mi tě"),
  hu: W("a az és hogy nem egy van én te mint de csak ha meg már"),
  hr: W("je da se u na ne sam si što za kao ali samo ti ja moj"),
};
const MARK = { pt: /[ãõ]|ção\b/i, es: /[ñ¿¡]|ción\b/i, de: /ß/, pl: /[łąęśżź]/i, tr: /[ğış]/, sv: /[ä]/i, vi: /[ơưđạảấầẩậắằặẹẻẽếềểệỉịọỏốồổỗộớờởợụủứừửữựỳỵỷỹ]/i, da: /[æ]/i, no: /[æ]/i, cs: /[řěů]/i, hu: /[őű]/i, ro: /[țșă]/i };
const clean = (t) => String(t || "").replace(/https?:\/\/\S+|www\.\S+|[#@][\p{L}\p{N}_.-]+/gu, " ").replace(/\s+/g, " ").trim();
// the language of ordinary words in Latin letters; "" when it is not clear (short titles usually are not)
export function wordsOf(t) {
  const ws = clean(t).toLowerCase().split(/[^\p{L}]+/u).filter(Boolean); if (ws.length < 3) return "";
  const s = Object.entries(WORDS).map(([k, set]) => { const hit = ws.filter((w) => set.has(w)); return [k, hit.length + new Set(hit).size + (hit.length && MARK[k]?.test(t) ? 2 : 0)]; }).sort((a, b) => b[1] - a[1]);
  return s[0][1] >= 4 && s[0][1] >= s[1][1] * 1.25 ? s[0][0] : "";
}
export const textLang = (title, text) => scriptOf(clean(title)) || wordsOf(title) || scriptOf(clean(text)) || wordsOf(clean(title) + " . " + clean(text));

// a maker who names the language: "#russian...", "Spanish song", "auf Deutsch". Not a bare "Spanish guitar" or "Korean drama"
const NAMED = { en: "english", nl: "dutch|nederlandse?|nederlandstalige?", de: "german|deutsche?[rs]?", fr: "french|française?", es: "spanish|española?|castellano", pt: "portuguese|brazilian|português|brasileir[ao]", it: "italian|italian[oae]", pl: "polish|polska", ru: "russian|русск\\p{L}+", uk: "ukrainian|українськ\\p{L}+", tr: "turkish|türkçe", ar: "arabic|moroccan|darija|عرب\\p{L}+", fa: "persian|farsi", he: "hebrew",
  hi: "hindi", ur: "urdu", bn: "bengali|bangla", pa: "punjabi", ta: "tamil", te: "telugu", id: "indonesian|bahasa indonesia", ms: "malay", tl: "tagalog|filipino", vi: "vietnamese", th: "thai", ja: "japanese", ko: "korean", zh: "chinese|mandarin|cantonese|taiwanese", hy: "armenian|հայ\\p{L}+", ka: "georgian", sv: "swedish|svenska?", no: "norwegian|norske?", da: "danish|danske?", fi: "finnish", el: "greek", ro: "romanian", hu: "hungarian", cs: "czech", hr: "croatian", sr: "serbian", bg: "bulgarian", sw: "swahili", af: "afrikaans" };
const NX = "songs?|music|musik|música|musique|lyrics?|vocals?|version|versión|versão|language|rap|pop|rock|ballads?|audio|dub|lied|liedje|muziek|şarkı|песн\\p{L}+|музык\\p{L}+";
const NRE = Object.entries(NAMED).map(([k, n]) => [k, new RegExp(`(?<![\\p{L}#])(?:${n})[ -](?:language[ -])?(?:${NX})(?!\\p{L})|#(?:${n})(?:${NX})?(?!\\p{L})|(?<!subtitles )(?<!subs )(?<!\\p{L})(?:sung in|lyrics in|en|auf|em|in lingua) (?:${n})(?!\\p{L})`, "iu")]);
export const namedIn = (t) => NRE.filter(([, re]) => re.test(t)).map(([k]) => k);
const INSTR = /\binstrumentals?\b|\bno (?:vocals?|lyrics|words)\b|\bwithout (?:vocals?|lyrics)\b|\b(?:ambient|sleep|study|meditation|relaxing|focus|background|coding) (?:music|sounds?|beats?|mix)\b|#(?:instrumental|ambient|studymusic|sleepmusic|lofibeats)\w*|\bbeats? to\b/i;

const top = (c) => Object.entries(c).sort((a, b) => b[1] - a[1]);
// vids: one maker's videos [{ title, text, a }] (a: the spoken language YouTube gives, "" none). Out: l = the proposal (at most 3 codes), s = 1 when it is fairly certain,
// w = what it is based on: [kind, code, how many, of how many, an example title]; kinds: a = YouTube says so, n = the maker names it, t = the language of titles and texts, i = instrumental words
export function guessLangs(vids) {
  const a = {}, n = {}, t = {}, ex = {}; let A = 0, T = 0, I = 0;
  const add = (c, kind, k, title) => { c[k] = (c[k] || 0) + 1; ex[kind + k] ||= title; };
  for (const v of vids) {
    const ti = String(v.title || ""), tx = String(v.text || ""), al = langCode(v.a), tl = textLang(ti, tx);
    if (al) { A++; add(a, "a", al, ti); }
    if (tl) { T++; add(t, "t", tl, ti); }
    for (const k of namedIn(ti + " " + tx)) add(n, "n", k, ti);
    if (INSTR.test(ti + " " + tx)) { I++; ex.ixx ||= ti; }
  }
  const N = vids.length, w = [];
  for (const [k, c] of top(a).slice(0, 3)) w.push(["a", k, c, A, ex["a" + k]]);
  for (const [k, c] of top(n).slice(0, 3)) w.push(["n", k, c, N, ex["n" + k]]);
  for (const [k, c] of top(t).slice(0, 3)) w.push(["t", k, c, T, ex["t" + k]]);
  if (I) w.push(["i", "xx", I, N, ex.ixx]);
  for (const x of w) x[4] = String(x[4] || "").slice(0, 90);
  const big = (c, tot, p = 0.25) => top(c).filter(([, x]) => x >= tot * p && (x > 1 || tot <= 3)).map(([k]) => k);
  const aB = big(a, A), nB = top(n).filter(([, x]) => x >= Math.max(1, N * 0.2)).map(([k]) => k), tB = big(t, T, 0.3), inst = I >= N * 0.5;
  // the text says another language than English while YouTube only says English: an uploader often leaves that setting as it is, so Rodney has to look
  const odd = aB.length > 0 && aB.every((k) => k === "en" || k === "xx") && (tB.some((k) => k !== "en") || nB.some((k) => k !== "en"));
  let l;
  if (inst && !aB.some((k) => k !== "en" && k !== "xx") && !nB.length) l = ["xx"];
  else if (aB.length && !odd) l = aB;
  else l = nB.length ? nB : tB.some((k) => k !== "en") ? tB.filter((k) => k !== "en") : tB;
  l = [...new Set(l)].slice(0, 3);
  const share = A ? top(a)[0][1] / A : 0, s = !odd && !inst && A >= 2 && share >= 0.8 && l.length === 1 && l[0] === top(a)[0][0] && nB.every((k) => k === l[0]) && (!tB.length || tB.includes(l[0]) || nB.includes(l[0]));
  return { n: N, l, s: s ? 1 : 0, w };
}

// the languages as their own speakers write them, for the choice on /submit/ (seo.mjs): English first, then by alphabet, other scripts after that
export const NATIVE = { en: "English", af: "Afrikaans", az: "Azərbaycanca", id: "Bahasa Indonesia", ms: "Bahasa Melayu", ca: "Català", cs: "Čeština", da: "Dansk", de: "Deutsch", et: "Eesti", es: "Español", tl: "Filipino", fr: "Français", hr: "Hrvatski", it: "Italiano", sw: "Kiswahili", lv: "Latviešu", lt: "Lietuvių", hu: "Magyar", nl: "Nederlands", no: "Norsk", pl: "Polski", pt: "Português", ro: "Română", sk: "Slovenčina", sl: "Slovenščina", fi: "Suomi", sv: "Svenska", vi: "Tiếng Việt", tr: "Türkçe",
  el: "Ελληνικά", bg: "Български", ru: "Русский", sr: "Српски", uk: "Українська", hy: "Հայերեն", ka: "ქართული", he: "עברית", ar: "العربية", fa: "فارسی", ur: "اردو", hi: "हिन्दी", bn: "বাংলা", pa: "ਪੰਜਾਬੀ", ta: "தமிழ்", te: "తెలుగు", th: "ไทย", zh: "中文", ja: "日本語", ko: "한국어" };
