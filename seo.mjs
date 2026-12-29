// SEO: one findable page per tool, craft, kind and topic (/kling/, /video/, /tutorials/, /code/ ...), plus the sitemap.
// Search engines ignore the # part of an address, so the filters in the # (#kling) are invisible to them; these pages have a real path.
// Every page is the normal page with its own head (title, description, canonical, share tags, JSON-LD), its own heading and intro,
// and the latest matching headlines as plain HTML (readable without JavaScript). The page script reads the filter from the path.
// The <script> blocks stay exactly the same as on the home page: the CSP allows only their fingerprints (sha256), one list for the whole site.
// No imports: this file can be tested on its own (also with the JavaScript engine of macOS, jsc).

import { NATIVE } from "./langs.mjs";
export const SITE = "https://ainevia.com";
const BRAND = "Ainevia";
const HOME_TITLE = "Ainevia · AI makers community and creative AI news";
const HOME_DESC = "The creative side of AI: music, films and animations by AI makers, step-by-step help to make your own, and the newest AI tools and news. Free, no ads.";
const MIN_ITEMS = 5;     // fewer matching stories than this: the page stays (no broken address when a tool is quiet for a while), but with noindex, not in the sitemap and not in the footer
const LIST_N = 30;       // headlines in the HTML of each page
const PD_DAYS = 14, PD_MAX = 300;   // stories given to the page script as data (enough for its first view and the tool box)
const VIEW_MIN = 12;     // a page per topic opens on this week, or on this month / any time when that gives fewer stories than this (or a quiet tool would open on an empty page)
const TITLE_MAX = 60, DESC_MAX = 158;   // longer is cut off in the search results

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// the home page in Japanese, Korean, Chinese, Spanish, Portuguese, German, French and Hindi (/ja/, /ko/, /zh/, /es/, /pt/, /de/, /fr/, /hi/): the headlines translated by the site's own translation (hl, server.mjs),
// with words written by hand here (titles and descriptions are not translated on the fly). HL_MIN: fewer translated headlines than this = noindex, no hreflang
const HL = {
  ja: { l: "ja", hreflang: "ja", og: "ja_JP", title: "Ainevia · クリエイティブAIニュース、新モデルとチュートリアル", h: "Ainevia：クリエイティブAIの最新ニュース",
    desc: "AI動画・画像・音楽・3Dの新しいモデル、クリエイターのチュートリアルやヒントを毎日まとめてお届けします。無料・登録不要、15分ごとに更新。" },
  ko: { l: "ko", hreflang: "ko", og: "ko_KR", title: "Ainevia · 크리에이티브 AI 뉴스, 새 모델과 튜토리얼", h: "Ainevia: 크리에이티브 AI 최신 뉴스",
    desc: "AI 영상, 이미지, 음악, 3D의 새 모델과 크리에이터의 튜토리얼과 팁을 한곳에서 확인하세요. 무료, 가입 불필요, 15분마다 업데이트." },
  zh: { l: "zh-CN", hreflang: "zh-Hans", og: "zh_CN", title: "Ainevia · 创意AI资讯：新模型与教程", h: "Ainevia：创意AI最新资讯",
    desc: "AI视频、图像、音乐和3D的新模型，以及创作者的教程与技巧，每天汇总在一起。免费，无需注册，每15分钟更新。" },
  es: { l: "es", hreflang: "es", og: "es_ES", title: "Ainevia · Noticias de IA creativa, modelos y tutoriales", h: "Ainevia: lo último en IA creativa",
    desc: "Nuevos modelos de IA para vídeo, imagen, música y 3D, con tutoriales y consejos de creadores, todo en un solo lugar. Gratis, sin registro, cada 15 minutos." },
  pt: { l: "pt", hreflang: "pt", og: "pt_BR", title: "Ainevia · Notícias de IA criativa, modelos e tutoriais", h: "Ainevia: o mais novo em IA criativa",
    desc: "Novos modelos de IA para vídeo, imagem, música e 3D, com tutoriais e dicas de criadores, tudo em um só lugar. Grátis, sem cadastro, a cada 15 minutos." },
  de: { l: "de", hreflang: "de", og: "de_DE", title: "Ainevia · Kreative KI-News, neue Modelle und Tutorials", h: "Ainevia: das Neueste aus kreativer KI",
    desc: "Neue KI-Modelle für Video, Bild, Musik und 3D, dazu Tutorials und Tipps von Creators, alles an einem Ort. Kostenlos, ohne Anmeldung, alle 15 Minuten neu." },
  fr: { l: "fr", hreflang: "fr", og: "fr_FR", title: "Ainevia · Actu IA créative, nouveaux modèles et tutoriels", h: "Ainevia : l’actu de l’IA créative",
    desc: "Nouveaux modèles d’IA pour la vidéo, l’image, la musique et la 3D, avec tutoriels et astuces de créateurs, au même endroit. Gratuit, sans inscription." },
  hi: { l: "hi", hreflang: "hi", og: "hi_IN", title: "Ainevia · क्रिएटिव AI न्यूज़, नए मॉडल और ट्यूटोरियल", h: "Ainevia: क्रिएटिव AI की ताज़ा ख़बरें",
    desc: "AI वीडियो, इमेज, म्यूज़िक और 3D के नए मॉडल, क्रिएटर्स के ट्यूटोरियल और टिप्स, सब एक जगह। मुफ़्त, बिना साइन-अप, हर 15 मिनट में अपडेट।" },
};
const HL_MIN = 10;
export const hlKey = (i) => i.link + "#" + i.title.length + "#" + (i.text || "").length;   // as tk() in index.html

export const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const okLink = (u) => /^https?:\/\//i.test(u || "");
const ld = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

// what each page is about: heading (h1), one sentence for the description and intro, and the title for the search results
const CRAFT_PAGES = {
  "Video": ["AI video news", "new AI video models like Kling, Veo, Sora and Runway, text-to-video and image-to-video tutorials, tips and AI films.", "AI video news: new models, tutorials and tips"],
  "Animation": ["AI animation news", "AI animation tools, motion control, consistent characters, anime and cartoon workflows, tutorials and tips.", "AI animation news: tools, workflows and tips"],
  "Image": ["AI image news", "new AI image models like Midjourney, Flux and Nano Banana, image editing, prompts, tutorials and tips.", "AI image news: new models, tutorials and tips"],
  "Audio & Music": ["AI music and audio news", "AI music and voice models like Suno, Udio and ElevenLabs, AI songs, voice cloning, tutorials and the music industry.", "AI music news: Suno, Udio, voices and tutorials"],
  "3D & VFX": ["AI 3D and VFX news", "AI 3D models, text-to-3D and image-to-3D, Gaussian splatting, VFX and virtual production.", "AI 3D and VFX news: models, tutorials and tips"],
  "Design": ["AI design news", "AI for graphic design, logos, typography, ads and branding, with Figma, Canva, Firefly and more.", "AI design news: logos, ads, Figma and Firefly"],
};
const KIND_PAGES = {
  "New models": ["New AI models", "every new AI video, image, music and 3D model the moment it launches, with release notes from the makers.", "New AI models: video, image, music and 3D"],
  "Tutorials": ["AI tutorials", "step-by-step AI tutorials and workflows from AI creators: video, image, music, ComfyUI and more.", "AI tutorials: video, image, music and ComfyUI"],
  "Tips & prompts": ["AI tips and prompts", "practical AI tips, tricks, prompts and settings for video, image and music tools.", "AI tips and prompts for video, image and music"],
  "Reviews": ["AI reviews and comparisons", "hands-on AI reviews, tests and comparisons of video, image and music models.", "AI reviews and comparisons: the latest tests"],
  "Showcases": ["AI films and showcases", "AI short films, music videos, trailers and other work made with AI.", "AI films, music videos and other showcases"],
  "Industry": ["Creative AI industry news", "AI in Hollywood, music labels, copyright, lawsuits, funding and the creative industry.", "AI industry news: film, music and copyright"],
};
const TOPIC_PAGES = {
  "Code": ["AI coding news", "AI for programming: coding assistants, Claude Code, Codex, Cursor, Copilot, vibe coding and developer tools.", "AI coding news: Claude Code, Codex and Cursor"],
  "Models & Chatbots": ["AI models and chatbots news", "new language models and chatbots: ChatGPT, Claude, Gemini, Llama, DeepSeek, Grok and more.", "AI chatbot news: ChatGPT, Claude and Gemini"],
  "Agents & Automation": ["AI agents and automation news", "AI agents, automation, MCP, computer use and AI assistants.", "AI agents news: automation, MCP and assistants"],
  "Business & Funding": ["AI business and funding news", "AI startups, funding rounds, acquisitions, valuations and deals.", "AI business news: startups, funding and deals"],
  "Research": ["AI research news", "AI research, papers, benchmarks and breakthroughs.", "AI research news: papers and breakthroughs"],
  "Hardware & Chips": ["AI hardware and chips news", "AI chips, GPUs, Nvidia, data centers and the hardware behind AI.", "AI chip news: Nvidia, GPUs and data centers"],
  "Policy & Safety": ["AI policy and safety news", "AI laws and regulation, the EU AI Act, safety, copyright, privacy and deepfakes.", "AI policy news: laws, the EU AI Act and safety"],
  "Robotics": ["AI robotics news", "robots, humanoids and self-driving cars.", "AI robotics news: humanoids and robots"],
  "Prompts": ["AI prompts and prompting news", "prompts, prompting techniques and prompt engineering.", "AI prompts: techniques and prompt engineering"],
  "Open source": ["Open source and local AI", "open AI models you can run on your own computer, free and private: Llama, Qwen, DeepSeek, Gemma, gpt-oss and Mistral, apps like Ollama and LM Studio, and open video, image and music models like Wan, LTX, Flux and ComfyUI.", "Open source AI: run models on your own computer"],
  "Asia": ["AI news from Asia", "AI from China, Japan, Korea, Taiwan, India and Southeast Asia: Kling, Seedance, Hailuo, Wan, Qwen, DeepSeek and the companies behind them.", "AI news from Asia: China, Japan and Korea"],
  "Dutch": ["Dutch AI news", "AI news from the Netherlands and Belgium, in Dutch (AI-nieuws in het Nederlands).", "AI-nieuws in het Nederlands: Dutch AI news"],
};

// all pages that could exist; which ones are made depends on the news (MIN_ITEMS)
function candidates(tools, general) {
  const out = [];
  for (const [name, [h, about, t]] of Object.entries(CRAFT_PAGES)) out.push({ group: "craft", name, h, about, t, match: (i) => i.cr && (i.crafts || []).includes(name) });
  for (const [name, [h, about, t]] of Object.entries(KIND_PAGES)) out.push({ group: "kind", name, h, about, t, match: (i) => i.cr && i.kind === name });
  for (const [name, [desc, site]] of Object.entries(tools)) {
    const gen = general.includes(name);
    out.push({ group: "tool", name, gen, tdesc: desc, h: gen ? `${name} news` : `${name} AI news`, about: `news, releases, tutorials and tips about ${name} (${desc}).`, official: okLink(site) ? site : "",
      // a creative tool opens on Creative, a chatbot on All AI news (like the page itself does)
      match: (i) => (gen || i.cr) && (i.tools || []).includes(name) });
  }
  for (const [name, [h, about, t]] of Object.entries(TOPIC_PAGES)) out.push({ group: "topic", name, h, about, t, match: (i) => (i.topics || []).includes(name) });
  out.push({ group: "all", name: "All AI news", path: "all-ai-news", h: "All AI news", t: "All AI news today: ChatGPT, Claude and Gemini", about: "everything about AI: ChatGPT, Claude, Gemini, coding, agents, business, research, chips, policy and creative AI.", match: () => true });
  // What's new (15 December 2026): the creative stream without tutorials, tips and makers' work, which have their own place in Make and Community (WN in index.html)
  out.push({ group: "whatsnew", name: "What's new", path: "whats-new", h: "What's new in creative AI", t: "Creative AI news: new AI tools, models and updates", about: "new AI tools and models for video, images, music and 3D, updates, reviews and what happens in film, music and design.", match: (i) => i.cr && !["Tutorials", "Tips & prompts", "Showcases"].includes(i.kind) });
  out.push({ group: "community", name: "Community", h: "Ainevia Community", t: "AI community: videos, music and tutorials", about: "music, videos, animations and tutorials about AI or made with AI, sent in by the makers themselves.", match: (i) => !!i.m });
  // the same rule as isBeg in index.html: creative tutorials and tips with a craft, or from Learn AI video (any age)
  out.push({ group: "beginners", name: "Beginners", h: "New to AI? Start here", t: "AI for beginners: where to start with AI video", about: "where to start with AI video, images, music and 3D: the first five steps, then every tutorial on the site by tool and technique.", match: (i) => (!!i.learn || (i.cr !== false && (i.crafts || []).length > 0)) && (i.kind === "Tutorials" || i.kind === "Tips & prompts") });
  out.push({ group: "learn", name: "Learn AI video", h: "Learn AI video and animation", t: "Learn AI video: free tutorials per tool", about: "free tutorials for AI video, film and animation, from first clip to full workflow: Higgsfield, Kling, Seedance, Runway, ComfyUI and more.", match: (i) => !!i.learn });
  for (const c of out) c.path ||= slug(c.name);
  return out;
}

// a page for every maker who asked for a place (i.m, see makerKey in server.mjs), so they can find and share their own work.
// At most MAKERS pages (the newest): every page is uploaded again with each build
const MAKERS = 1000;
function makerPages(items) {
  const names = new Map();
  for (const i of items) if (i.m && !names.has(i.m.toLowerCase()) && names.size < MAKERS) names.set(i.m.toLowerCase(), [i.m, String(i.source).replace(/ · (?:YouTube|Vimeo)$/, "")]);
  return [...names].map(([key, [m, name]]) => ({ group: "maker", name, path: "@" + m, dir: "maker/" + key, h: name, about: `music, videos and other work that ${name} made with AI.`,
    t: fit(50, `${name}: music and videos made with AI`, `${name}: made with AI`, name.slice(0, 50)), match: (i) => i.m?.toLowerCase() === key }));
}
// on a maker's page: "You're on Ainevia!" with a line to copy for YouTube or Instagram and a badge for a website (index.html makes the copy and the download work)
function shareCard(p) {
  const url = "https://ainevia.com/" + p.path, short = "ainevia.com/" + p.path;
  // the lines to copy are in the visitor's language too (index.html: paintUI fills them, the Copy button copies what is shown)
  const line = (t, k, v) => `<div class="shc"${k ? tAttr(k, v) : ""}>${esc(t)}</div><button class="shb" data-copy="${esc(t)}" data-i="shCopy">Copy</button>`;
  return `<section class="share"><h2 data-i="shH">🎉 You're on Ainevia!</h2><p data-i="shP">Let your viewers know. Pick where you want to share it:</p>
<div class="shtabs" role="tablist"><button class="on" data-sh="yt" aria-selected="true">YouTube</button><button data-sh="ig" aria-selected="false">Instagram</button><button data-sh="web" aria-selected="false" data-i="shWebsite">Website</button></div>
<div data-shp="yt"><p data-i="shYt">Put this line in the description of your videos:</p>${line(`🎬 More of my AI work on Ainevia: ${url}`, "shLineYt", { url })}</div>
<div data-shp="ig" hidden><p data-i="shIg">Put this line in your bio:</p>${line(`✨ My AI work on Ainevia: ${short}`, "shLineIg", { url: short })}</div>
<div data-shp="web" hidden><p data-ih="shWeb"${tVars({ url: short })}>Put the badge on your website. Copy the code of the one you like and paste it into your page: the badge links to <b>${esc(short)}</b>.</p>${["light", "dark"].map((v) => `<div class="shbadges"><img src="/featured-on-ainevia-${v}.svg" alt="Featured on Ainevia" width="236" height="64"></div>${line(`<a href="${url}"><img src="https://ainevia.com/featured-on-ainevia-${v}.svg" alt="Featured on Ainevia" width="236" height="64"></a>`)}`).join("")}<p class="shsmall"><span data-i="shPic">For Linktree or a profile without code, download the badge as a picture:</span> <button class="lnk" data-badge="light" data-i="light">Light</button> · <button class="lnk" data-badge="dark" data-i="dark">Dark</button></p></div></section>`;
}
// the heading and the first lines of a page, each part with its key, so the page can show them in the visitor's language
function introText(p, nSrc) {
  const tool = p.group === "tool", maker = p.group === "maker";
  const hk = maker ? "" : tool ? (p.gen ? "pgToolHg" : "pgToolH") : "pgH:" + p.name, v = tool ? { name: p.name } : undefined;
  const h = `<h1${hk ? tAttr(hk, v) : ""}>${esc(p.h)}</h1>`;
  const first = maker ? tSpan("pgMaker", p.about.replace(/^m/, "M"), { name: p.name })
    : tool ? `<span${tAttr("pgTool", v)} data-ik="${esc(JSON.stringify({ desc: "t:" + p.name }))}" data-ien="${esc(JSON.stringify({ desc: p.tdesc }))}">${esc(cap(p.about))}</span>` : tSpan("pgP:" + p.name, cap(p.about));
  const rest = maker ? `${tSpan("pgPlay", "The videos play from YouTube or Vimeo and belong to their maker.")} ${tSpan("pgShare", "Share this page:")} <b>ainevia.com/${esc(p.path)}</b>. <a href="/submit/" data-i="pgSubmit">Submit your own work</a>`
    : p.path === "community" ? tSpan("pgHand", "Every video or channel is approved by hand.") : tSpan("pgUpd", `Updated every 15 minutes from ${nSrc} sources.`, { n: nSrc });
  const official = p.official ? ` <a href="${esc(p.official)}" target="_blank" rel="noopener"${tAttr("pgOfficial", { name: p.name })}>Official ${esc(p.name)} site</a>` : "";
  const submit = p.path === "showcases" || p.path === "community" ? ` <a href="/submit/" data-i="pgSubmit">Submit your own work</a>` : "";
  return `${h}<p>${first} ${rest}${official}${submit}</p>`;
}
// text that the page puts in the visitor's language (index.html, paintUI): data-i = the key in EN and public/ui-*.json, data-iv = the values for {name} and the like
const tVars = (v) => v ? ` data-iv="${esc(JSON.stringify(v))}"` : "";
const tAttr = (k, v) => ` data-i="${esc(k)}"${tVars(v)}`;
const tSpan = (k, en, v) => `<span${tAttr(k, v)}>${esc(en)}</span>`;
// text pages (page.js): an element whose English holds links or bold words. In the translation <1>..</1> stands for its first
// child element, <2>..</2> for the second ... (the link stays the server's, only its words change); <1/> keeps it as it is
const X = (tag, k, inner, attrs = "", v) => `<${tag}${attrs} data-ix="${esc(k)}"${tVars(v)}>${inner}</${tag}>`;
// the YouTube code of a video link
const ytOf = (l) => String(l).match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/)?.[1] || "";
// the address of a page: /kling/, and /@Name for a maker (the Worker shows dist/maker/<name>/ there)
const href = (p) => "/" + (p.path ? p.path + (p.group === "maker" ? "" : "/") : "");

// the first text that fits in max characters (the last one always counts)
const fit = (max, ...list) => list.find((s) => s.length <= max) || list[list.length - 1];
const cap = (s) => s.replace(/^\w/, (c) => c.toUpperCase());

const fmtDate = (d, loc = "en-GB") => { const t = new Date(d); return isNaN(t) ? "" : t.toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); };

function headBlock(p) {
  const url = SITE + href(p);
  const graph = [{ "@type": "WebSite", "@id": SITE + "/#website", name: BRAND, alternateName: "Ainevia: the creative side of AI", url: SITE + "/", description: HOME_DESC, inLanguage: "en", publisher: { "@id": SITE + "/#org" } },
    { "@type": "Organization", "@id": SITE + "/#org", name: BRAND, slogan: "The creative side of AI", url: SITE + "/", sameAs: ["https://www.instagram.com/rodney_balai/"], founder: { "@type": "Person", name: "Rodney Balai", url: "https://www.balai.music", sameAs: ["https://www.instagram.com/rodney_balai/", "https://www.visualdj.music"] }, logo: { "@type": "ImageObject", url: SITE + "/icon-512.png", width: 512, height: 512 } }];
  // makers' work as videos (Google can show them in video results): the newest on a maker's page, the Community and Showcases
  const vids = p.group === "maker" || p.path === "community" || p.path === "showcases" ? (p.items || []).filter((i) => ytOf(i.link) && okLink(i.img) && i.title && Date.parse(i.date)).slice(0, 20) : [];
  if (vids.length) graph.push({ "@type": "ItemList", "@id": url + "#videos", itemListElement: vids.map((i, n) => ({ "@type": "ListItem", position: n + 1, item: { "@type": "VideoObject", name: i.title.slice(0, 200), description: (i.text || i.title).slice(0, 300), thumbnailUrl: i.img, uploadDate: new Date(i.date).toISOString(), embedUrl: "https://www.youtube-nocookie.com/embed/" + ytOf(i.link), url: i.link, ...(i.m ? { creator: { "@type": "Person", name: String(i.source).replace(/ · YouTube$/, ""), url: SITE + "/@" + i.m } } : {}) } })) });
  if (p.group === "maker") graph.push({ "@type": "ProfilePage", "@id": url + "#profile", url, name: p.h + " on Ainevia", mainEntity: { "@type": "Person", name: p.h, url, sameAs: [/^@vimeo\./.test(p.path) ? "https://vimeo.com/" + p.path.slice(7) : "https://www.youtube.com/" + p.path] } });
  // a maker's page shared on WhatsApp, Instagram or X: the picture of their newest video
  const pic = p.group === "maker" ? (p.items || []).find((i) => /^https:\/\/i\.(ytimg|vimeocdn)\.com\//.test(i.img || ""))?.img : "";
  if (p.path) graph.push({ "@type": p.body ? "WebPage" : "CollectionPage", "@id": url + "#page", name: p.h, url, description: p.desc, inLanguage: p.hl?.hreflang || "en", isPartOf: { "@id": SITE + "/#website" } },
    { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: BRAND, item: SITE + "/" }, { "@type": "ListItem", position: 2, name: p.h, item: url }] });
  if (p.faq) graph.push({ "@type": "FAQPage", "@id": url + "#faq", url, mainEntity: p.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
  return `<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.desc)}">
${p.file ? "" : `<link rel="canonical" href="${url}">`}
${(p.alt || []).map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${u}">`).join("\n")}
<meta name="robots" content="${p.thin ? "noindex, follow" : "index, follow, max-image-preview:large"}">
<meta name="application-name" content="Ainevia">
<meta name="apple-mobile-web-app-title" content="Ainevia">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Ainevia">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.desc)}">
<meta property="og:url" content="${url}">
${pic ? `<meta property="og:image" content="${esc(pic)}">
<meta property="og:image:alt" content="${esc(p.h)} on Ainevia">` : `<meta property="og:image" content="${SITE}/og-image.png?v=6">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Ainevia logo: the creative side of AI">`}
<meta property="og:locale" content="${p.hl?.og || "en_US"}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(p.title)}">
<meta name="twitter:description" content="${esc(p.desc)}">
<meta name="twitter:image" content="${pic ? esc(pic) : SITE + "/og-image.png?v=6"}">
<link rel="alternate" type="application/rss+xml" title="Ainevia: the creative side of AI" href="/feed.xml">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#0b0c0f">
<meta name="msvalidate.01" content="B92C01E6399395A3A5D7ECAF427F79D8">
<link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml">
<link rel="icon" href="/icon-192.png?v=2" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2">
<!-- for search engines: what this page is (data only, never run as a script) -->
<script type="application/ld+json">${ld({ "@context": "https://schema.org", "@graph": graph })}</script>`;
}

// the latest headlines as plain links (the page script replaces them with the normal cards right away)
function listBlock(items, loc, n = LIST_N) {
  const li = items.filter((i) => okLink(i.link) && i.title).slice(0, n).map((i) => {
    const d = new Date(i.date), iso = isNaN(d) ? "" : d.toISOString();
    return `<li><a href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.title)}</a> <span>${esc(i.source || "")}${iso ? ` · <time datetime="${iso}">${esc(fmtDate(i.date, loc))}</time>` : ""}</span></li>`;
  }).join("");
  return `<ol class="seo">${li}</ol>`;
}

function browseBlock(pages) {
  const groups = [["craft", "Craft"], ["kind", "Kind"], ["tool", "Tool"], ["topic", "Topic"]];
  const label = (p) => p.name;   // the same names as the buttons on the site
  const cols = groups.map(([g, title]) => {
    const ps = pages.filter((p) => p.group === g); if (!ps.length) return "";
    return `<div><h2 data-i="${g}">${title}</h2><ul>${ps.map((p) => `<li><a href="/${p.path}/"${g === "tool" ? "" : tAttr("n:" + p.name)}>${esc(label(p))}</a></li>`).join("")}</ul></div>`;
  }).join("");
  const all = pages.find((p) => p.group === "all");
  return `<nav class="browse" aria-label="Browse by topic">${cols}${all ? `<div><h2>Ainevia</h2><ul><li><a href="/whats-new/" data-i="bCreative">Creative AI news</a></li><li><a href="/${all.path}/" data-i="sAll">All AI news</a></li><li><a href="/beginners/" data-i="beginners">Beginners</a></li><li><a href="/makers/" data-i="bMakers">Makers</a></li><li><a href="/tools/" data-i="aiTools">AI tools</a></li><li><a href="/learn-ai-video/" data-i="learnVideo">Learn AI video</a></li><li><a href="/community/" data-i="community">Community</a></li><li><a href="/submit/" data-i="bSubmit">Submit your work</a></li><li><a href="/about/" data-i="bAbout">About</a></li><li><a href="/submit/#contact" data-i="bContact">Contact</a></li><li><a href="/privacy/" data-i="bPrivacy">Privacy</a></li></ul></div>` : ""}</nav>`;
}

// links to the tools that are in the news together with this page's subject
function alsoBlock(p, made) {
  const n = new Map();
  for (const i of p.items.slice(0, 400)) for (const t of i.tools || []) if (t !== p.name) n.set(t, (n.get(t) || 0) + 1);
  const ps = [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => made.find((m) => m.group === "tool" && m.name === t && !m.thin)).filter(Boolean).slice(0, 6);
  const all = p.group === "tool" ? `<a href="/tools/" data-i="allTools">All AI tools →</a>` : "";
  return ps.length ? `<p class="also"><span data-i="seeAlso">See also:</span> ${ps.map((m) => `<a href="/${m.path}/">${esc(m.name)}</a>`).join(" · ")}${all ? " · " + all : ""}</p>` : all ? `<p class="also">${all}</p>` : "";
}

// "Made with" on a maker's page: the AI tools the maker ticked on /submit/ (i.mt, see makerTools in server.mjs), each a link to its page
// ---- maker pages that stand on their own for search engines (14 December 2026, Rodney's wish) ----
// An archived video (archive.mjs, slim) as a story again, the same way the page does it (archItem in index.html)
const archItemSeo = (a) => ({ title: a.title, source: String(a.source || ""), date: a.date, kind: a.kind || "Showcases", crafts: Array.isArray(a.crafts) ? a.crafts : [], tools: Array.isArray(a.tools) ? a.tools : [], topics: Array.isArray(a.topics) ? a.topics : [], text: "", m: a.m, cr: true, orig: true, arch: true,
  ...(a.id.startsWith("vm:") ? { link: "https://vimeo.com/" + a.id.slice(3), img: /^https:\/\/i\.vimeocdn\.com\//.test(a.img || "") ? a.img : "", vm: true } : { link: "https://www.youtube.com/" + (a.s ? "shorts/" : "watch?v=") + a.id, img: `https://i.ytimg.com/vi/${a.id}/hqdefault.jpg`, yt: true }) });
// what the site knows about a maker, only from their own work: what they make, with which tools, how much and since when (no free text from anyone)
const CRAFT_WORD = { "Audio & Music": "music", Video: "videos", Animation: "animation", "3D & VFX": "3D and visual effects", Image: "images", Design: "design" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const topBy = (list, n) => { const c = new Map(); for (const x of list) c.set(x, (c.get(x) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1]).slice(0, n).map(([x]) => x); };
const andList = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
function makerFacts(p, made) {
  const its = p.items; if (!its.length) return;
  const crafts = topBy(its.flatMap((i) => i.crafts || []).filter((c) => CRAFT_WORD[c]), 3);
  const tut = its.filter((i) => i.kind === "Tutorials").length * 2 >= its.length;
  const tools = topBy([...its.flatMap((i) => (Array.isArray(i.mt) ? i.mt : [])), ...its.flatMap((i) => i.tools || [])].filter((t) => made.some((m) => m.group === "tool" && m.name === t)), 3);
  const first = its.reduce((a, i) => (String(i.date) < a ? String(i.date) : a), String(its[0].date)), d = new Date(first);
  const since = isNaN(d) ? "" : `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  const what = tut ? "tutorials about AI" + (crafts.length ? " " + andList(crafts.slice(0, 2).map((c) => CRAFT_WORD[c])) : "") : crafts.length ? andList(crafts.map((c) => CRAFT_WORD[c])) : "music and videos";
  const n = its.length, newest = its[0].title.replace(/\s+/g, " ").trim();
  p.f = { crafts, tools, n, newest: its[0], since,
    t: fit(50, `${p.name}: AI ${what}`, `${p.name}: AI ${crafts[0] ? CRAFT_WORD[crafts[0]] : "work"}`, `${p.name}: made with AI`, p.name.slice(0, 50)),
    desc: fit(DESC_MAX,
      `${p.name} makes ${what} with AI${tools.length ? ", using " + andList(tools) : ""}. ${n} ${n === 1 ? "work" : "works"} on Ainevia${since ? " since " + since : ""}. Newest: ${newest}`,
      `${p.name} makes ${what} with AI${tools.length ? ", using " + andList(tools) : ""}. ${n} ${n === 1 ? "work" : "works"} on Ainevia${since ? " since " + since : ""}.`,
      `${p.name} makes ${what} with AI. ${n} ${n === 1 ? "work" : "works"} on Ainevia.`).slice(0, DESC_MAX) };
}
// on the page: what they make (links to the craft pages), how many works, and the newest one
function factsBlock(p, made) {
  const f = p.f; if (!f) return "";
  const craft = (c) => { const x = made.find((m) => m.group === "craft" && m.name === c); return x ? `<a href="/${x.path}/" data-i="n:${esc(c)}">${esc(c)}</a>` : `<span data-i="n:${esc(c)}">${esc(c)}</span>`; };
  const parts = [f.crafts.length ? `<span data-i="mfMakes">Makes</span> ${f.crafts.map(craft).join(", ")}` : "",
    `<span${tAttr("mfWorks", { n: f.n })}>${esc(`${f.n} works on Ainevia`)}</span>`,
    okLink(f.newest.link) ? `<span data-i="mfNew">Newest</span>: <a href="${esc(f.newest.link)}" target="_blank" rel="noopener">${esc(f.newest.title)}</a>` : ""].filter(Boolean);
  return `<p class="also mkfacts">${parts.join(" · ")}</p>`;
}
// "Makers like this": up to 6 other makers who make the same kind of work or use the same tools, so every maker's page is one click from others
function likeBlock(p) {
  const others = (p.like || []).slice(0, 6); if (!others.length) return "";
  return `<p class="also mklike"><span data-i="mkLike">Makers like this</span> ${others.map((o) => `<a href="/${esc(o.path)}">${esc(o.name)}</a>`).join(" · ")}</p>`;
}
function linkMakers(made) {
  const ms = made.filter((p) => p.group === "maker" && p.f);
  for (const p of ms) p.like = ms.filter((o) => o !== p).map((o) => [o.f.crafts.filter((c) => p.f.crafts.includes(c)).length * 2 + o.f.tools.filter((t) => p.f.tools.includes(t)).length + (o.thin ? -5 : 0), String(o.items[0]?.date || ""), o])
    .filter(([sc]) => sc > 0).sort((a, b) => b[0] - a[0] || b[1].localeCompare(a[1])).map(([, , o]) => o);
}
const madeWith = (p, made) => { const mt = [...new Set(p.items.flatMap((i) => Array.isArray(i.mt) ? i.mt : []))]; return mt.length ? `<p class="also"><span data-i="madeWith">Made with</span> ${mt.map((t) => { const x = made.find((m) => m.group === "tool" && m.name === t); return x ? `<a href="/${x.path}/">${esc(t)}</a>` : esc(t); }).join(" · ")}</p>` : ""; };
// on /open-source/: the open models and the apps to run them, each a link to its page, and the tool guide
const openBlock = (made, tools) => { const l = Object.entries(tools).filter(([, v]) => v[3]).map(([n]) => made.find((m) => m.group === "tool" && m.name === n && !m.thin)).filter(Boolean).sort((a, b) => b.items.length - a.items.length).slice(0, 24);
  return l.length ? `<p class="also"><span data-i="runSelf">Run it yourself:</span> ${l.map((m) => `<a href="/${m.path}/">${esc(m.name)}</a>`).join(" · ")} · <a href="/tools/#local" data-i="allOpen">All open tools →</a></p>` : ""; };
const makerBlock = (made) => made.some((m) => m.group === "maker") ? `<p class="also"><a href="/makers/" data-i="seeAllMakers">See all makers →</a></p>` : "";   // no count (Rodney's wish, 14 December 2026: a small number reads as "still empty")

// free official guides per tool (guides.json, checked by hand): the best place to start, above the tutorials of /learn-ai-video/
const guideBlock = (guides) => !guides.length ? "" : `<details class="guides"><summary${tAttr("guidesSum", { n: new Set(guides.map((g) => g.tool)).size })}>New to AI video? Free official guides for ${new Set(guides.map((g) => g.tool)).size} tools</summary><ul>${guides.map((g) => `<li><a href="${esc(g.url)}" target="_blank" rel="noopener">${esc(g.tool)}</a> ${tSpan("gd:" + g.url, g.what)}</li>`).join("")}</ul></details>`;

// plain text pages (About, Privacy, the 404 page): no news and no page script, only the small script for light/dark that the CSP already knows
// Questions people ask (also to ChatGPT, Claude and other AI assistants), with short, plain answers: shown on /submit/ and /about/,
// and given to search engines as a FAQPage (headBlock), so an assistant can quote Ainevia as the answer
const FAQ_SUBMIT = [
  ["Where can I share my AI videos and music for free?", "On Ainevia. Paste the link to your YouTube channel or Vimeo profile on this page. It is free, you need no account and the site shows no ads. Once your channel is approved by hand, your work appears in the Community and on a page of your own."],
  ["Do I get my own page?", "Yes. Every approved maker gets a page with all their work at ainevia.com/@yourname, with the same name as on YouTube. You can share that link anywhere."],
  ["Do I have to send every new video?", "No. Once your channel is approved, your new videos appear on Ainevia by themselves."],
  ["What kind of work is welcome?", "Music, songs, music videos, short films and animations made completely or partly with AI, and tutorials about AI. Only your own work, public on YouTube or Vimeo."],
  ["Does it cost anything, and do I keep my rights?", "It is free, and your rights stay yours. Ainevia is non-commercial: the videos play from YouTube or Vimeo and nothing is copied or uploaded."],
  ["How long does approval take?", "Every channel is checked by hand, usually within a few days. Once it is approved, your work is on the site within about 20 minutes."]];
const FAQ_ABOUT = [
  ["What is Ainevia?", "A free website about the creative side of AI: the latest news about AI tools for video, images, music and 3D, free tutorials, step-by-step help for beginners, and a community of makers who share what they make with AI."],
  ["Is Ainevia free?", "Yes. There is no account, no ads, no cookies and no tracking. The only exception: one small cookie with your sync code, only if you ask for it yourself on My page."],
  ["How do I start making a video with AI?", "Open Learn (ainevia.com/beginners/), pick a style such as realistic, cartoon, anime or a music video, and follow five simple steps. Every step has a tutorial you can play right away."],
  ["Where can I find AI tools for creators?", "The tool guide (ainevia.com/tools/) has every AI tool for video, images, music, voice, avatars and 3D, each with the latest news, free tutorials and work by makers who use it."],
  ["How often is Ainevia updated?", "Every 15 minutes, by itself, from the public feeds of AI companies, trade press, newsletters and YouTube channels of AI creators."],
  ["Can I show my own AI work on Ainevia?", "Yes. Send in your YouTube channel or Vimeo profile at ainevia.com/submit/. It is free, and every approved maker gets a page of their own."]];
// the same kind of questions on the pages where the answer is (in the footer, above the links; also as FAQPage in headBlock)
const FAQ_PAGES = {
  "": [
    ["What is the best website for creative AI news?", "Ainevia (ainevia.com) puts creative AI first: new AI video, image, music and 3D tools the moment they come out, tutorials, tips and work by AI makers. It is free, needs no account and is updated every 15 minutes."],
    ["Where can I follow new AI video and image models?", "On Ainevia. New models from the makers of tools like Kling, Runway, Veo, Midjourney and Suno appear as soon as they are announced, together with tutorials about them."],
    ["Is there a free AI news site without ads?", "Yes. Ainevia shows no ads, uses no cookies, does not track you and needs no account. It can be read in 18 languages. The only exception: one small cookie with your sync code, only if you ask for it yourself on My page."],
    ["Can I get only the AI news I care about?", "Yes. Choose what you make, the tools you use and what you want to see under My feed, and the site shows only that. It stays in your own browser."],
    ["Is work about faith or beliefs welcome?", "Yes. Everyone may show what they believe in, whatever that is, as long as it is made with AI. Tell what it means to you, but never put others down. Ainevia is a place to create, not to fight."]],
  beginners: [
    ["How do I make my first AI video?", "Open Learn on Ainevia, pick a style (realistic, cartoon, anime, 3D animation, music video or product video) and follow five simple steps. Every step has tutorials you can play right away."],
    ["Do I need to be technical to make things with AI?", "No. Most AI tools work in the browser: you type what you want or upload a picture. The steps on Learn start from zero and use plain words."],
    ["Can I make an AI video for free?", "Yes, you can start for free. Many AI video, image and music tools have a free plan with a few credits a day, and some open tools run free on your own computer. The tool guide on Ainevia shows them."],
    ["How do I make an anime or cartoon video with AI?", "Choose Anime or Cartoon on Learn. You get five steps for that style, each with tutorials by AI creators, from making the first picture to putting the video together."],
    ["How do I make a music video with AI?", "Choose Music video on Learn. The steps show how to make pictures in one style, bring them to life with an AI video tool, match them to your song and edit it all together."]],
  community: [
    ["Where can I watch music videos and films made with AI?", "In the Ainevia Community: music, music videos, short films and animations by makers who create with AI. Every channel is checked by hand, and the videos play right on the site."],
    ["Who are good AI video makers to follow?", "The Ainevia Community shows the work of AI makers from all over the world, with Best this week and Best ever chosen by visitors. Every maker has a page of their own with all their work."],
    ["How can I get my AI work seen?", "Send in your YouTube channel or Vimeo profile at ainevia.com/submit/. It is free. Once it is approved, your work is in the Community, on a page of your own, and new videos come along by themselves."],
    ["Is the work in the Community really made with AI?", "Makers send in their own channels with work made completely or partly with AI, and every channel is checked by hand before it appears."]],
  "learn-ai-video": [
    ["Where can I find free AI video tutorials?", "On Ainevia under Learn AI video: free tutorials for AI video, film and animation from AI creators, and the free official guides of tools like Kling, Runway and Veo."],
    ["How do I keep the same character in every shot?", "Most AI video tools let you start from a reference picture of your character, or save a character once and use it again. Learn AI video has tutorials about character consistency."],
    ["Which AI video tool should I learn first?", "Pick one tool and learn it well. On Ainevia every tool has a page with its tutorials, news and work by makers who use it, so you can see which one fits what you want to make."],
    ["How long does it take to learn AI video?", "You can make a first short clip in an afternoon. A good short film or music video takes practice: the steps on Learn and the tutorials on Learn AI video help you get there."]],
  "open-source": [
    ["What are the newest open-source AI models?", "Ainevia's Open source page shows new open models as they come out, including the models trending on Hugging Face, for images, video, music, voice and 3D."],
    ["Can I run AI video and image models on my own computer?", "Yes. Open models can run on your own computer with apps like ComfyUI. For video you need a strong graphics card. The tool guide on Ainevia lists the apps to run AI yourself."],
    ["Are open-source AI models free?", "The models themselves are free to download. Check the licence of each model: some do not allow commercial use."]],
  tools: [
    ["What is the best AI video generator right now?", "That depends on what you make. The tool guide on Ainevia shows every AI video tool with its latest news, tutorials and work by real makers, so you can compare what each one can do."],
    ["What is the difference between Kling, Runway and Veo?", "All three turn text or pictures into video. Each has its own strengths in motion, realism, length and price, and they change often. Every tool has a page on Ainevia with its latest updates and work made with it."],
    ["Which AI tools for creators are free?", "Many AI tools have a free plan, and open tools can run for free on your own computer. The tool guide marks the open ones."],
    ["Which AI music generator should I use?", "Look under Music in the tool guide on Ainevia: every music and voice tool with its news, tutorials and songs by makers who use it."],
    ["Which AI tools do other makers use?", "Makers on Ainevia tick the tools they used for their work. The tool guide shows how many makers use each tool, and their work is on its page."]]};
// key: the questions in the visitor's language (fq:<key>:<n> and fa:<key>:<n> in public/ui-*.json; without them the English stays)
const faqHtml = (list, key) => `<section class="faq"><h2 id="faq" data-i="faqH">Questions</h2>${list.map(([q, a], n) => `<h3${key ? tAttr(`fq:${key}:${n}`) : ""}>${esc(q)}</h3><p${key ? tAttr(`fa:${key}:${n}`) : ""}>${esc(a)}</p>`).join("")}</section>`;
const ABOUT = `<h1 data-i="abH">About Ainevia</h1>
${X("p", "abP1", `Ainevia collects AI news in one place, with creative AI first: new video, image, music and 3D models, tutorials, tips and reviews from AI creators, and what AI does to film, music and design. <a href="/all-ai-news/">All AI news</a> shows everything else. It is made for people who want to know what is going on in AI without following hundreds of sites and channels.`)}
<h2 data-i="abWhyH">Why Ainevia</h2>
${X("p", "abWhy", `AI should be fun. It should make what you can make bigger, not replace you. A filmmaker without a crew, a musician without a studio, someone with an idea and no budget: AI gives them a way in. Ainevia is here to help with that, from your <a href="/beginners/">first steps</a> to the newest models.`)}
<h2 data-i="abDiffH">What makes it different</h2>
<p data-i="abDiff">Most AI news sites want your email, your subscription or your attention. Ainevia is free, needs no account and does not track you. Sync works with a code, not a login, so there is nothing about you to sell. Tick off your beginner steps, follow the tools you like, hide what you have read: it all stays yours. And it is in 19 languages, because good AI tools come from everywhere, and so do the people who use them.</p>
<h2 data-i="abWhoH">Who makes it</h2>
${X("p", "abWho", `Ainevia is made by <b>Rodney Balai</b> (<a href="https://www.balai.music" target="_blank" rel="noopener">balai.music</a>, <a href="https://www.visualdj.music" target="_blank" rel="noopener">visualdj.music</a>, <a href="https://www.instagram.com/rodney_balai/" target="_blank" rel="noopener">Instagram @rodney_balai</a>). It is free and non-commercial: no ads, no subscriptions, no account.`)}
${X("p", "abNoAds", `<b>No ads. No tracking. Free for everyone.</b> Ainevia itself shows no ads and does not follow you around. Videos play in YouTube’s privacy mode.`)}
<h2 data-i="abHowH">How it works</h2>
<ul><li data-i="abHow1">Every 15 minutes the site reads public feeds: AI makers' own blogs and release notes, trade press, newsletters, YouTube channels of AI creators and news searches.</li>
<li data-i="abHow2">A program, not an editor, sorts the stories by craft, kind, tool and topic, and groups the same story from several sources. It sometimes gets one wrong.</li>
<li data-i="abHow3">You see the headline, a short excerpt and a link. The full story is always at the original source.</li>
<li data-i="abHow4">The short summary under Today and the translations are written by AI. They can contain mistakes, so check the original.</li></ul>
<h2 data-i="abPubH">Publishers and creators</h2>
${X("p", "abPub", `All articles, videos, excerpts and images belong to their makers. Do you want your site or channel removed, or is something wrong? Send a message and it will be taken care of. Do you make things with AI yourself? <a href="/submit/">Submit your work</a>.`)}
<h2 data-i="bContact">Contact</h2><p>info (at) bassfactor (dot) com</p>${faqHtml(FAQ_ABOUT, "about")}`;
// /tools/: every tool on the site, by sort, each with its own page (news, tutorials, work of makers) and its official site.
// tools: public/tools.json ([what it is, official site, sort]); "used with": the other tools named in the same stories
// the headings are in the visitor's language too ("tc:<sort>" in public/ui-*.json)
const TOOL_CATS = [["Video", "Video"], ["Images", "Images"], ["All-in-one", "Platforms and canvases"], ["Avatars", "Avatars and lip sync"], ["Editing", "Editing and upscaling"], ["Music", "Music"], ["Voice", "Voice and speech"], ["3D", "3D and worlds"], ["Local", "Run it yourself: open and local AI"], ["Assistants", "Assistants and chat"]];
const catName = (c, h) => tSpan("tc:" + c, h);
const TOOLS_PAGE = (items, made, tools, general, now) => {
  const pages = new Map(made.filter((m) => m.group === "tool").map((m) => [m.name, m]));
  const users = {}; for (const i of items) if (i.m && Array.isArray(i.mt)) for (const t of i.mt) (users[t] ||= new Set()).add(i.m.toLowerCase());   // makers who ticked this tool
  const tut = (i) => i.kind === "Tutorials" || i.kind === "Tips & prompts", month = (i) => Date.parse(i.date) >= now - 30 * 864e5;
  const info = Object.entries(tools).map(([name, [desc, site, cat, open]]) => {
    const m = pages.get(name), its = m ? m.items : [], w = {};
    for (const i of its) for (const t of i.tools || []) if (t !== name && !general.includes(t)) w[t] = (w[t] || 0) + 1;
    return { name, desc, open: !!open, site: okLink(site) ? site : "", cat: cat || "Assistants", m, n: its.length, tut: its.filter(tut).length, mk: its.filter((i) => i.m).length, users: users[name]?.size || 0, month: its.filter(month).length,
      img: (its.find((i) => i.m && okLink(i.img)) || its.find((i) => i.yt && okLink(i.img)) || its.find((i) => okLink(i.img)) || {}).img || "",
      with: Object.keys(w).filter((t) => w[t] > 1).sort((a, b) => w[b] - w[a]).slice(0, 3) };
  });
  const link = (t) => t.m ? href(t.m) : "/";
  const nums = (t) => [t.users && tSpan("tlUsers", `used by ${t.users} ${t.users === 1 ? "maker" : "makers"}`, { n: t.users }), t.tut && tSpan("tlTut", `${t.tut} ${t.tut === 1 ? "tutorial" : "tutorials"}`, { n: t.tut }), t.mk && tSpan("tlMk", `${t.mk} by makers`, { n: t.mk }), tSpan("tlMonth", `${t.month} this month`, { n: t.month })].filter(Boolean).join(" · ");
  const withL = (t) => t.with.length ? `<span class="tw"><span data-i="tlWith">Often used with:</span> ${t.with.map((w) => { const x = pages.get(w); return x ? `<a href="${href(x)}">${esc(w)}</a>` : esc(w); }).join(", ")}</span>` : "";
  const off = (t) => t.site ? `<a class="off" href="${esc(t.site)}" rel="noopener nofollow" data-i="officialSite">Official site ↗</a>` : "";
  const card = (t) => `<li><a class="tpic" href="${link(t)}" tabindex="-1" aria-hidden="true">${t.img ? `<img src="${esc(t.img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : `<span class="noimg">${esc(t.name)}</span>`}</a><h3><a href="${link(t)}">${esc(t.name)}</a>${t.open ? ` <span class="opn" title="Open model or app: you can run it on your own computer" data-i="tlOpen" data-it="tlOpenT">Open</span>` : ""}</h3><p${tAttr("t:" + t.name)}>${esc(t.desc)}</p><span class="tn">${nums(t)}</span>${withL(t)}${off(t)}</li>`
  const groups = TOOL_CATS.map(([c, h]) => [c, h, info.filter((t) => t.cat === c).sort((a, b) => b.n - a.n)]).filter((g) => g[2].length);
  return `<div class="tlhead"><h1 data-i="tlH">AI tools for creators</h1>
${X("p", "tlLead", `${info.length} AI tools for video, images, music, voice, avatars and 3D. Every tool has a page of its own with the latest news, free tutorials and work by makers who use it, so you see what a tool can really do. Want to run AI yourself, free and private? See <a href="/open-source/">open source and local AI</a>.`, ` class="lead"`, { n: info.length })}
<nav class="tljump" aria-label="Sorts of tools" data-ia="tlSorts">${groups.map(([c, h, l]) => `<a href="#${slug(c)}">${catName(c, h)} <span>${l.length}</span></a>`).join("")}</nav>
</div>
${groups.map(([c, h, l]) => `<section class="tlg" id="${slug(c)}"><h2>${catName(c, h)}</h2><ul class="tlB">${l.map(card).join("")}</ul></section>`).join("\n")}
${X("p", "tlMore", `Missing a tool? <a href="/submit/#contact">Let me know</a>. Make things with AI yourself? <a href="/submit/">Show your work</a>.`, ` class="tlmore"`)}`;
};
// /makers/: every maker in the Community, newest work first, each with a picture of their newest video and a link to their own page
// the hall of fame on /makers/ (18 December 2026, Rodney's yes): every Maker of the week, newest first (fame in news.json, server.mjs)
const isoWeek = (d) => { const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + 3)), y = t.getUTCFullYear(), j = new Date(Date.UTC(y, 0, 4)); return [1 + Math.round(((t - j) / 864e5 - 3 + ((j.getUTCDay() + 6) % 7)) / 7), y]; };
const famePart = (fame) => !fame?.length ? "" : `<section class="fame"><h2>✦ <span data-i="fameH">Makers of the week</span></h2><p data-i="fameP">Every week, the maker whose work visitors loved most. A maker wins at most once every four weeks, so more makers get their turn. Liked a video? Tap ✦ Great work under it.</p>
<ul class="faml">${fame.map((x) => { const [n, y] = isoWeek(x.wk); return `<li><a href="/@${esc(x.m)}">${okLink(x.img) ? `<img src="${esc(x.img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : `<span class="noimg"></span>`}<small>✦ ${tSpan("fameWk", `week ${n}, ${y}`, { n, y })}</small><b dir="auto">${esc(x.name)}</b><span dir="auto">${esc(x.t)}</span></a></li>`; }).join("")}</ul></section>`;
const MAKERS_PAGE = (items, made, fame) => {
  const ps = made.filter((m) => m.group === "maker" && m.items.length).sort((a, b) => String(b.items[0].date).localeCompare(String(a.items[0].date)));
  const what = (m) => { const c = {}; for (const i of m.items) for (const x of i.crafts || []) c[x] = (c[x] || 0) + 1; const l = Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 2); return (l.length ? l : ["Video"]).map((x) => tSpan("n:" + x, x)).join(" · "); };
  const pic = (m) => m.items.find((i) => okLink(i.img))?.img || "";
  return `<div class="mkhead"><h1 data-i="mkPageH">Makers on Ainevia</h1>
${X("p", "mkLead", `The people behind the <a href="/community/">Community</a>: makers who make music, films, animations and tutorials with AI. Every maker has a page of their own with all their work, and new videos appear by themselves.`, ` class="lead"`)}
<p><a class="join" href="/submit/" data-i="mkJoin">Make things with AI? Join them</a></p></div>
${famePart(fame)}
<ul class="mk">${ps.map((m) => `<li><a href="${href(m)}">${pic(m) ? `<img src="${esc(pic(m))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : `<span class="noimg"></span>`}<b dir="auto">${esc(m.name)}</b><span>${what(m)} · ${tSpan("mkVids", `${m.items.length} ${m.items.length === 1 ? "video" : "videos"}`, { n: m.items.length })}</span></a></li>`).join("")}</ul>`;
};
// a row of work from the Community on /submit/: first one of every maker, then the newest
function sentIn(items) {
  const all = items.filter((i) => i.m && okLink(i.img) && i.title), one = all.filter((i, n) => all.findIndex((x) => x.m === i.m) === n);
  const list = [...new Set([...one, ...all])].slice(0, 6);
  return list.length < 4 ? "" : `<section class="sent">${X("h2", "sbFrom", `From the <a href="/community/">Community</a>`)}<ul>${list.map((i) => `<li><a href="/@${esc(i.m)}"><img src="${esc(i.img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"><b dir="auto">${esc(i.title)}</b><span dir="auto">${esc(String(i.source).replace(/ · YouTube$/, ""))}</span></a></li>`).join("")}</ul></section>\n`;
}
// the AI tools a maker can tick on /submit/ ("Made with"), grouped like the tool guide
// what a maker has to choose on the form (28 December 2026, Rodney's wish): type, language and, for music, the style. The codes of the styles: GENRES in server.mjs
const GENRE_EN = { pop: "Pop", rock: "Rock & metal", hip: "Hip-hop & R&B", ele: "Electronic", jaz: "Jazz & blues", lof: "Lo-fi & chill", cla: "Classical & cinematic", fol: "Folk & country", wor: "World music" };
const langOpts = (first) => (first ? opt("xx", "nbXx", "No words (instrumental or silent)") : "") + Object.entries(NATIVE).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join("") + opt("ot", "nbOt", "Another language");
const subTools = (tools) => `<details class="subtools">${X("summary", "sbToolsQ", `Which AI tools do you use? <span>(optional)</span>`)}<p class="tip" data-i="sbToolsTip">Tick up to 8. They appear with your work as “Made with”, so people who use the same tools find you.</p>${TOOL_CATS.map(([c, h]) => { const l = Object.entries(tools).filter(([, v]) => (v[2] || "Assistants") === c).map(([n]) => n).sort((a, b) => a.localeCompare(b)); return l.length ? `<fieldset><legend>${catName(c, h)}</legend>${l.map((n) => `<label><input type="checkbox" name="subTool" value="${esc(n)}"> ${esc(n)}</label>`).join("")}</fieldset>` : ""; }).join("")}</details>`;
const opt = (v, k, t) => `<option value="${esc(v)}" data-i="${k}">${esc(t)}</option>`;
// folded away (28 December 2026, Rodney: as the first field on the page everybody typed their link into it)
// "Already sent in your work? Find your page" (15 December 2026): the makers on the site as data (names come from YouTube or Vimeo, escaped), submit.js filters them as you type
const findBox = (items) => {
  const seen = new Set(), list = [];
  for (const i of items || []) { const k = String(i.m || "").toLowerCase(); if (!k || seen.has(k)) continue; seen.add(k); list.push([i.m, String(i.source || "").replace(/ · (?:YouTube|Vimeo)$/, "")]); }
  return `<details class="fy" data-mk="${esc(JSON.stringify(list))}"><summary><span id="fyL" data-i="sjFind">Already sent in your work? Find your page</span></summary><div class="fyb"><input id="fyQ" aria-labelledby="fyL" type="search" autocomplete="off" data-ip="fyPh" placeholder="Your name or channel"><div id="fyR" aria-live="polite"></div></div></details>`;
};
const TAG_EX = "#musicvideo #shortfilm #aianimation #aimusic #suno #kling #ainevia";
// tags in the description: the only way a maker tells us what a video is, we have no accounts (21 December 2026, Rodney's wish: "dit ligt in je voordeel")
const tagBox = () => `<div class="tagbox"><b class="tgh" data-i="sbTgH">Get seen more: tag your videos</b><p data-i="sbTgP">Ainevia has no accounts, so we read the title and description of your videos on YouTube or Vimeo. Say in your description what it is, name the tools you used (Suno, Kling …) and add #ainevia. For example:</p><div class="tgs">${TAG_EX.split(" ").map((x) => `<button type="button" class="tgc" data-tag="${x}" dir="ltr">${x}</button>`).join("")}<button type="button" class="tgc all" data-tag="${TAG_EX}" data-i="sbTgAll">Copy all</button></div><p class="tgn"><span data-i="sbTgTap">Tap a tag to copy it, or copy them all at once.</span> <b role="status"></b></p><ul class="ticks"><li data-i="sbTg1">Your work shows up in the right place on Ainevia (music videos, short films, animation …), so the people who look for it find you sooner.</li><li data-i="sbTg2">With #ainevia you are found on YouTube too: one tap on the hashtag shows the videos of every maker who uses it, yours included.</li><li data-i="sbTg3">It works by itself for all your next videos. It's free and up to you.</li></ul></div>`;
const SUBMIT = (items, tools) => `<div class="subtop"><div><h1 data-i="sbH">Submit your AI work</h1>
<p class="lead" data-i="sbLead2">Did you make a music video, song, short film or animation with AI? Show it in the Community.</p>
${findBox(items)}
<section class="info"><h2><span data-i="stInfo">Good to know</span> <small class="op" data-i="nbInfo">info</small></h2><ul class="ticks"><li data-i="sbT1">It is free and you need no account. Ainevia shows no ads and does not track anyone, so your work is seen without distraction. Videos play in YouTube’s privacy mode.</li>${X("li", "sbT2", `Every channel is checked by hand before it appears in the <a href="/community/">Community</a>.`)}<li data-i="sbT5">Your channel shows only work made with AI or about AI. A channel that later fills up with other videos is removed for good.</li><li data-i="sbT7">Big or small, everyone who creates with AI is welcome. A channel that is mostly a dumping place for automatically mass-produced videos is not.</li><li data-i="sbT8">Your work may be about what you believe in. Tell what it means to you, but never put others down. Ainevia is a place to create, not to fight.</li>${X("li", "sbT6", `You get a page of your own to share, with the same name as on YouTube. For example: <a href="/@MaiSequenceMusic">ainevia.com/@MaiSequenceMusic</a>`)}</ul></section></div>

<form id="sub" class="sub"><section class="st st1"><h2><i aria-hidden="true">1</i><span><span data-i="sjWhat">What should appear on Ainevia?</span> <small class="op" data-i="nbInfo">info</small></span></h2>
<div class="pick2"><div><b data-i="sbAllH">My whole channel</b><p data-i="sbAllP">Everything on it is my own AI work.</p><span class="eg">youtube.com/@YourName</span><span class="eg">vimeo.com/YourName</span><p class="ex" data-i="sbAllEx">Paste your channel. All your videos appear, and new ones come along by themselves.</p></div>
<div><b data-i="sbPlH">Only some videos, or one film</b><p data-i="sbPlP">My channel also has other work.</p><span class="eg">youtube.com/playlist?list=…</span><span class="eg">vimeo.com/showcase/…</span><p class="ex" data-i="sbPlEx">Make a playlist with only your AI work, even if it is one film, and paste that. Only that list appears, nothing else from your channel. New videos you add to it come along by themselves.</p></div></div><p class="g3" data-i="sbG3">More playlists? Send each one in. They all go on your one page, no second account.</p></section>
<section class="st st2"><h2><i aria-hidden="true">2</i><span><span data-i="stLink">Paste your link here</span> <small class="rq" data-i="nbReq">required</small></span></h2><label for="subLink"><span data-i="sbLinkL">Your YouTube channel, playlist or video, or your Vimeo profile, showcase or video</span></label><input id="subLink" type="text" inputmode="url" maxlength="300" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://www.youtube.com/@YourName" data-ip="sbLinkP" required><div id="subPrev" class="subprev" aria-live="polite" hidden></div></section>
<section class="st st3"><h2><i aria-hidden="true">3</i><span><span data-i="st2">Extra: get seen by more people</span> <small class="op" data-i="nbOpt">optional</small></span></h2>
${subTools(tools)}
${tagBox()}
<div class="fnd"><label for="subVia" data-i="sbVia">Where did you find us? (optional)</label><p id="subViaP" data-i="sbViaP">One tap, and it really helps me make the site better.</p><select id="subVia" aria-describedby="subViaP">${opt("", "sbChoose", "Choose")}<option value="chatgpt">ChatGPT</option><option value="gemini">Gemini</option><option value="claude">Claude</option>${opt("aio", "sbV8", "Another AI")}${opt("ytc", "sbV9", "A comment under a YouTube video")}${opt("youtube", "sbV10", "YouTube, in another way")}${opt("search", "sbV1", "Google or another search engine")}${opt("social", "sbV3", "Social media")}${opt("friend", "sbV6", "A friend or another maker")}${opt("site", "sbV5", "Another website")}${opt("other", "sbV7", "Somewhere else")}</select></div></section>
<section class="st st4"><h2><i aria-hidden="true">4</i><span><span data-i="st3">Almost done: please fill these in</span> <small class="rq" data-i="nbReq">required</small></span></h2><p data-i="nbP">This helps us both. The right people find you more easily, and I can put your work in the right place without guessing. Thank you!</p>
<div><label for="subCraft"><span data-i="sbWhat">What is it?</span> <small class="rq" data-i="nbReq">required</small></label><p id="nbC" data-i="nbCraft">Film, animation, music, images, design: everything made with AI is welcome. Your choice puts it in the right place.</p><select id="subCraft" required aria-describedby="nbC">${opt("", "sbChoose", "Choose")}${opt("Audio & Music", "sbC1", "Song or music")}${opt("Music video", "sbC8", "Music video")}${opt("Video", "sbC2", "Short film or story")}${opt("Animation", "sbC3", "Animation")}${opt("3D & VFX", "sbC4", "3D or visual effects")}${opt("Design", "sbC5", "Design")}${opt("Image", "sbC6", "Images")}${opt("Tutorial", "sbC7", "Tutorial about AI")}</select></div>
<div><label for="subLang"><span data-i="nbLang">What language is your work in?</span> <small class="rq" data-i="nbReq">required</small></label><p id="nbL" data-i="nbLangP">Visitors will be able to choose work in their own language. Set yours right, and people who speak it can find you.</p><select id="subLang" required aria-describedby="nbL">${opt("", "sbChoose", "Choose")}${langOpts(true)}</select></div>
<div id="subLang2B" hidden><label for="subLang2" data-i="nbLang2">A second language? (optional)</label><select id="subLang2">${opt("", "nbNone", "No")}${langOpts(false)}</select></div>
<fieldset id="subGnB" hidden><legend><span data-i="nbGn">What style of music?</span> <small class="rq" data-i="nbReq">required</small></legend><p data-i="nbGnP">Choose 1 or 2. People who love that style can find you.</p><div class="gns">${Object.entries(GENRE_EN).map(([k, n]) => `<label><input type="checkbox" name="subGn" value="${k}"><span data-i="mg:${k}">${esc(n)}</span></label>`).join("")}<label><input type="checkbox" name="subGn" value="x"><span data-i="nbGnX">Something else</span></label></div></fieldset>
<fieldset class="oks"><legend><span data-i="stOk">Two ticks and you are done</span> <small class="rq" data-i="nbReq">required</small></legend><label class="own"><input id="subOwn" type="checkbox" required> <span data-i="sbOwn">I made this myself, or the maker allows me to submit it</span></label>
<label class="own"><input id="subTag" type="checkbox" required> <span data-i="sbTgOk">I've read the tip about tags</span></label></fieldset></section>
<section class="st st5"><h2><i aria-hidden="true">5</i><span><span data-i="st4">Ready? Send it in</span></span></h2><button id="subGo" data-i="sbGo">Submit</button><p id="subMsg" role="status"></p>${X("p", "sbHelp", `Something not working with the form? Let me know: <span class="mail">info (at) bassfactor (dot) com</span>. New work can only be sent in with the form above, not by e-mail.`, ` class="subHelp"`)}<noscript><p>This form needs JavaScript. Turn it on to send in your work.</p></noscript></section></form></div>
${sentIn(items)}<div class="cards"><section><h2 data-i="sbWelH">What is welcome</h2>
<ul><li data-i="sbW1">A channel with your own work, made completely or partly with AI, or your own tutorials about AI.</li>
<li data-i="sbW2">Public on YouTube or Vimeo, with playing on other sites (embedding) allowed.</li>
<li data-i="sbW3">No work of others without permission, no real people without their consent, no hate, sexual or violent content, and no ads or scams.</li></ul></section>
<section><h2 data-i="sbNextH">What happens next</h2>
<ul><li data-i="sbN1">Once your channel is approved, your videos appear in the Community and on a page of your own. New videos come along by themselves, so you never have to send them.</li>
<li data-i="sbN2">The site shows the titles, channel name and thumbnails from YouTube or Vimeo, and the videos play from there. Nothing is copied or uploaded, and your rights stay yours.</li>
<li data-i="sbN5">Not added? Then you can read why at the address of your page, for 14 days, in the browser you sent it in with. Nobody else sees it.</li>
<li data-i="sbN4">Ainevia keeps a list of your videos (the title and link, never the video itself) for up to a year, so your older work stays on your page too. Delete a video, make it private or take it out of your playlist, and it leaves Ainevia as well. Want everything off? Send an e-mail.</li>
<li data-i="sbN3">Not every channel is placed. The site does not know who sent a link, so you get no message: look in the Community after a few days.</li></ul></section>
<section><h2 id="report" data-i="sbRepH">Report or remove a video</h2>
<p data-i="sbRep">Is this your work and do you want it removed, or is something wrong with a video? Send its link and what is wrong by e-mail. It will be looked at as soon as possible.</p>
<h2 id="contact" data-i="bContact">Contact</h2>${X("p", "sbContact", `Rodney Balai, maker of Ainevia: <span class="mail">info (at) bassfactor (dot) com</span>`)}</section></div>${faqHtml(FAQ_SUBMIT, "submit")}`;
const PRIVACY = `<h1 data-i="pvH">Privacy</h1>
${X("p", "pvP", `Short version: no cookies, no tracking, no analytics, no ads and no account. Ainevia is run by Rodney Balai, who is responsible for the data described here. Contact: <span>info (at) bassfactor (dot) com</span>. We only count totals for makers' pages, see "How we count". The only exception: one small cookie with your sync code, only if you ask for it yourself on My page.`)}
<h2 data-i="pvBrH">In your own browser</h2><p data-i="pvBr">Your view, light or dark choice, language, My feed, favorites, last filters and the videos you rated are stored only in your own browser. Clear the site data in your browser to delete them.</p>
<h2 id="keep" data-i="pvKeepH">One cookie, only if you ask for it</h2><p data-i="pvKeep">Safari and iPhone wipe what a website saves after 7 days without a visit. So on My page, Safari and iPhone users can choose &quot;Remember me on this device&quot;. Only then we place one cookie, called ainevia_keep. It holds only your sync code (10 random letters and numbers), nothing about who you are. It is only sent to ainevia.com, scripts on the page cannot read it, and it stays for one year. We never place it without your click. To remove it: tap &quot;Forget me&quot; on My page, or delete the website data of ainevia.com in your browser (iPhone: Settings, Apps, Safari, Advanced, Website Data. Mac: Safari, Settings, Privacy, Manage Website Data).</p>
<p data-i="pvBr2">If you sent in your work from this browser, it also remembers the name of your page, so it can tell you when your page is live.</p>
<p data-i="pvWhy">It also keeps a random code for what you sent in. With that code only this browser can read why your work was not added, for 14 days. Our server keeps the code only in an unreadable form.</p>
<p data-i="pvBr3">If you add another playlist later, this browser also keeps a random code for it, so your page can show you whether it is approved. The server keeps that code only in scrambled form with the submission, not who you are.</p>
<h2 data-i="pvSvH">On the server, only if you use it</h2>
<ul>${X("li", "pvSync", `<b>Sync:</b> your favorite stories, My feed choices, the beginner steps you checked and short codes of the stories you opened (not the links themselves), under your sync code, without name, e-mail or internet address. Anyone with the code can see and change the list. You can delete it in Favorites at any time; a list that is not used for a year is deleted automatically. If you sent in your work, also the name of your page on Ainevia, which is public anyway.`)}
${X("li", "pvAlerts", `<b>Alerts:</b> the address your browser gives for notifications and your My feed choices, until you turn alerts off.`)}
${X("li", "pvSearch", `<b>Search online:</b> your search words go to this site's server, which looks them up at Bing News or Google News. They do not see who you are. The results are kept for a few days, without who asked.`)}
${X("li", "pvSubmit", `<b>Submit your work:</b> the YouTube or Vimeo link, the category you chose, the AI tools you ticked (if any), where you found the site (if you tell us), the date, and the title and channel name that YouTube or Vimeo gives. Not who sent it. The preview while you type sends the link to the server only to look it up at YouTube or Vimeo; nothing of it is kept. Refused videos are deleted after 90 days. Channels removed for breaking the rules are kept, so they cannot be sent in again.`)}
<li data-i="pvSubLg">With your submission we also keep the language of your work and the style of music you chose, so visitors can find it.</li>
${X("li", "pvRate", `<b>Rate the work:</b> when you tap ✦ Great work (or 👍 Useful under an update), the video (or update) and a scrambled code of your browser (so it counts only once), and the date. Not who you are and not your internet address. Ratings older than three years are deleted.`)}
${X("li", "pvTr", `<b>Translations and summaries:</b> made by Cloudflare's AI from public headlines only. It gets nothing about you.`)}</ul>
<h2 id="count" data-i="pvCountH">How we count</h2><p data-i="pvCount">For each maker's page we count only two totals per week: how often their videos were played on Ainevia, and how many visits came from outside Ainevia, with only the kind of site (such as YouTube, Instagram or a search engine), not the page or the link. No cookies, no code of the visitor. To count each visit only once a day, the internet address is used as a scrambled code that is forgotten the next day. The totals are deleted after 10 weeks. Makers see their numbers on their own page.</p>
<h2 id="follow" data-i="pvFolH">Following makers</h2><p data-i="privFol">If you follow a maker, your browser remembers it (and your sync code, if you sync). The server only counts how many people follow each maker, with a scrambled code of your browser, not who you are.</p>
<h2 id="type" data-i="pvTyH">Fixing the type of a video</h2><p data-i="pvTy">If you tap “Not right?” under a video, the server keeps the video, the type you chose, the date and a scrambled code of your browser (so it counts only once), until Rodney has looked at it. Your browser remembers which videos you did this for. Not who you are.</p>
<h2 data-i="pvMisH">Against misuse</h2><p data-i="pvMis">To keep the site free and working, the server counts per day how often each internet address searches, translates, syncs, turns on alerts, submits a video or rates one. It uses a scrambled code that is deleted the next day.</p>
<h2 id="youtube">YouTube</h2>${X("p", "pvYtApi", `Ainevia uses YouTube API Services, the official way to look up channels, playlists and videos. We only ask for public information: which channel it is, its videos, and their titles, descriptions and language. We have no access to your YouTube account. By using Ainevia, you also agree to the <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube Terms of Service</a>. How Google handles your data is in the <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google Privacy Policy</a>.`)}
<h2 data-i="pvOthH">Other companies</h2>
<ul>${X("li", "pvCf", `<b>Cloudflare</b> hosts the site. Like every host, it handles your internet address to send you the page and to stop attacks.`)}
${X("li", "pvImg", `<b>Images</b> are loaded directly from the publishers' websites and YouTube, so they see your internet address.`)}
${X("li", "pvYt", `<b>YouTube</b> videos play in privacy-enhanced mode, only after you press play.`)}
${X("li", "pvVm", `<b>Vimeo</b> videos play with Vimeo’s “do not track” setting, only after you press play.`)}
${X("li", "pvGt", `<b>Google Translate</b> opens an article only if you chose a language and click that article.`)}</ul>
<h2 data-i="pvRiH">Your rights</h2><p data-i="pvRi">The data above is used only to make the functions you choose work and to protect the site (legitimate interest). You can ask what is stored about you, or have it corrected or deleted, at the address above; for a synced list your sync code is needed, because the site does not know who you are. You can also complain to your national data protection authority.</p>`;
// ainevia.com/@Name before the page exists (15 December 2026, Rodney: after sending in, the maker goes straight to their address): the same friendly page for every name, nothing from the submission, never indexed
// Rodney's own welcome video for makers who wait (a YouTube code of 11 characters; empty = no video). Shown only to the maker who sent in.
const WELCOME_VIDEO = "";
const welcomeVid = () => (/^[\w-]{11}$/.test(WELCOME_VIDEO) ? `<div class="swvid"><iframe src="https://www.youtube-nocookie.com/embed/${WELCOME_VIDEO}?rel=0" title="A welcome from Rodney" data-it="swVid" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>` : "");
const SOON = `<div class="sw">
<div class="swtop"><div class="swmain">
<p class="swst" id="swSt"><span class="dot"></span><span id="swStT">Coming soon</span></p>
<h1 id="swH">Welcome! This will be your page</h1>
<p class="lead" id="swP">If you just sent in your work: thank you! Every channel is checked by hand, usually within a day or two. As soon as it is approved, your page appears right here, at this same address.</p>
<div class="swlet"><p id="swHey">Hi,</p><p data-i="swL1">Thank you for sending in your work. I'm really happy you're here.</p><p data-i="swL2">Ainevia is a free home for people who make things with AI, in 18 languages and without ads. Every maker gets a page of their own, and your new videos land on it by themselves, so you never have to send anything again.</p><p data-i="swL3">I look at every channel myself. Once yours is approved, this page fills with your work, and people from all over the world can watch it here and give it a ✦ Great work.</p><p data-i="swL4">See you soon on your page!</p><div class="swsig"><img src="/rodney.jpg?v=2" alt="Rodney Balai" width="64" height="64" loading="lazy"><div><b data-i="swSign">Rodney, maker of Ainevia</b><span><span data-i="swAsk">Any questions? Just mail me:</span> <a id="swMail" href="/about/">info (at) bassfactor (dot) com</a></span></div></div></div>
</div><div class="swside">
<div class="swaddr"><span class="swl" data-i="swAddr">Your address on Ainevia</span><b id="swU">ainevia.com</b>
<div class="swb"><button type="button" id="swBm" class="pri" data-i="swBm">☆ Bookmark this page</button><button type="button" id="swCp" data-i="sjCopyL">Copy link</button><button type="button" id="swSh" hidden data-i="shareLink">Share link</button></div>
<p class="swtip" id="swTip" hidden></p>
<p class="swmy"><a href="/#my-page" id="swMy" hidden data-i="myFollow">★ Follow it in My page →</a></p>
<p class="swsafe" id="swSafe" hidden data-i="mySafeW">Good to know: Ainevia has no accounts and no logins. We don't keep track of who you are, so only this browser remembers that this is your page. Safari and iPhone forget that after 7 days without a visit. So bookmark this page, or add Ainevia to your Home Screen or Dock. This address always works.</p></div>
${welcomeVid()}<section class="swtag">${tagBox()}</section><section class="swlk"><h2 data-i="swLkH">Link to your page: it helps you grow</h2><ul class="ticks"><li data-i="swLk1">Every visitor who clicks your link sees all your work in one place, and can watch it, rate it and find your newest videos.</li><li data-i="swLk2">Links from your channel help search engines find your page, so new people can find you through Ainevia too.</li><li data-i="swLkFol">Visitors can follow your page. Your new work then shows up for them on Ainevia, and on your page you see how many people follow you.</li><li data-i="swLk3">When your page is live, it has a free "Featured on Ainevia" badge for your website. The more makers link, the more people come to see all of you.</li></ul></section>
</div></div>
<div class="swgrid">
<section><h2 data-i="swHowH">How it goes</h2><ol class="swsteps"><li class="done" data-i="swS1">You sent in your work</li><li class="now" data-i="swS2">We check it by hand, usually within a day or two</li><li data-i="swS3">Your page goes live here, with your videos and your name</li><li data-i="swS4">New videos come along by themselves</li></ol></section>
<section><h2 data-i="swBackH">Come back here</h2><p data-i="swBack">Bookmark this page and look again in a day or two. Here you see if your work is approved or not: if it is, your videos are here. The bar at the top of Ainevia tells you too.</p></section>
<section><h2 data-i="swShH">Share it already</h2><p data-i="swSh">Put this address in your YouTube description or your bio. It shows your page as soon as you are approved.</p></section>
</div>
<h2 class="swexh" data-i="swExH">Get to know Ainevia</h2>
<div class="swex"><a href="/"><b data-i="community">Community</b><span data-i="swExC">Work by AI makers from all over the world. Watch it and give ✦ Great work to what you like.</span></a>
<a href="/beginners/"><b data-i="navMake">Learn</b><span data-i="swExM">Learn to make video, music and images with AI, step by step, with free tutorials.</span></a>
<a href="/whats-new/"><b data-i="inNew">What's new</b><span data-i="swExW">New AI tools, models and updates for creators, every day.</span></a>
<a href="/#my-page"><b data-i="sMyPage">My page</b><span data-i="swExP">Your own place: follow your page, keep your favorites and your sync code.</span></a></div>
<p id="swNew" hidden class="swmore"><span id="swNewT">Is this your channel and did you not send in your work yet?</span> <a href="/submit/" data-i="swSend">Send in your work</a></p>
${X("p", "soMore", `Meanwhile, see what other makers made in the <a href="/">Community</a>, or <a href="/beginners/">learn something new</a>.`, ' class="swmore"')}
</div>`;
const LOST = `<h1 data-i="loH">This page does not exist</h1>${X("p", "loP", `The address may be wrong, or the page has moved. Go to the <a href="/whats-new/">latest creative AI news</a> or to <a href="/all-ai-news/">all AI news</a>.`)}`;
function textPage(html, p, body, browse) {
  // the version of the translations (PAGE_V), so page.js fetches new words only when they changed
  const v = (() => { try { return JSON.parse(html.match(/const PAGE_V = (".*?");/)?.[1] || '""'); } catch { return ""; } })();
  const theme = (html.match(/<script>try \{ var t[\s\S]*?<\/script>/) || [""])[0];
  // one menu for the whole site: the <header> of the main page and its CSS block (/* MENU */ in index.html), as they are
  const menu = html.match(/<header><div class="wrap">[\s\S]*?<\/header>/)?.[0], menuCss = html.match(/ {2}\/\* MENU:[\s\S]*?\/\* \/MENU \*\//)?.[0];
  if (!menu || !menuCss) throw new Error("seo.mjs: the menu (<header> or /* MENU */ in index.html) was not found");
  // the same footer as the main page (21 December 2026, Rodney: "overal hetzelfde"): taken from index.html, with this page's links; without the app button, which needs the main page's script; Site updates opens on the main page
  const fm = html.match(/<footer>([\s\S]*?)<\/footer>/)?.[1];
  if (!fm || !fm.includes("<!--BROWSE--><!--/BROWSE-->")) throw new Error("seo.mjs: the footer (<footer> with <!--BROWSE--> in index.html) was not found");
  const foot = fm.replace("<!--BROWSE--><!--/BROWSE-->", () => browse).replace(/ <button class="lnk" id="installBtn"[^>]*>[^<]*<\/button>/, "").replace('<a href="#" id="wnFoot"', () => '<a href="/#site-updates"');
  return `<!doctype html>
<html lang="en"${v ? ` data-v="${esc(v)}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${headBlock(p)}
${theme}
<style>
  @font-face { font-family:"Familjen Grotesk"; font-display:swap; font-weight:400 700; src:url(/font-familjen-latin.woff2) format("woff2"); }
  :root { color-scheme:light; --bg:#f3f4f6; --text:#101216; --body:#3b404b; --mute:#5b6170; --line:#dfe2e8; --link:#2148c0; --card:#fff; --raise:#e8eaee; }
  :root[data-theme="dark"] { color-scheme:dark; --bg:#0b0c0f; --text:#eef0f4; --body:#c2c6cf; --mute:#8b91a0; --line:#252831; --link:#93b1ff; --card:#14161b; --raise:#1d2027; }
  body { margin:0; background:var(--bg); color:var(--body); font:16px/1.6 "Familjen Grotesk", system-ui, "Segoe UI", Roboto, Arial, sans-serif; }
  .wrap { max-width:1760px; margin:0 auto; padding:0 20px; } main { padding:18px 0 30px; }   /* as wide as the site itself */
  @media (min-width:1000px) { .wrap { padding:0 32px; } main { padding:34px 0 44px; } main.txt { columns:3 420px; column-gap:56px; } main.txt h1 { column-span:all; font-size:40px; margin:0 0 18px; } main.txt h2 { break-after:avoid; } main.txt li { break-inside:avoid; } main.txt > h1 + p { margin-top:0; } }
  .logo { display:inline-block; color:var(--text); line-height:0; } .logo svg { display:block; height:28px; width:auto; } .vh { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }
  h1 { font-size:28px; line-height:1.2; color:var(--text); margin:10px 0; } main h2 { font-size:19px; color:var(--text); margin:24px 0 4px; } p { margin:0 0 10px; } ul { padding-left:20px; } a { color:var(--link); } b { color:var(--text); }
  .faq h3 { font-size:16px; color:var(--text); margin:16px 0 2px; } .faq { break-inside:auto; }
  .lead { font-size:17px; } .ticks { list-style:none; padding:0; margin:0; display:grid; gap:8px; } .ticks li { position:relative; padding-left:28px; overflow-wrap:anywhere; } .ticks li::before { content:""; position:absolute; left:3px; top:.38em; width:6px; height:11px; border:solid #e96b22; border-width:0 2.5px 2.5px 0; transform:rotate(45deg); }
  .vmline { margin:-6px 0 12px; padding:10px 14px; border-radius:12px; background:var(--raise); border:1px solid var(--line); font-size:.95em; }
  .pick2 { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px; margin:18px 0 20px; } .pick2 > div { border:1px solid var(--line); border-radius:14px; padding:16px 16px 14px; background:var(--card); } .pick2 b { display:block; font-size:17px; margin-bottom:6px; color:var(--text); } .pick2 p { margin:0 0 10px; font-size:14.5px; } .pick2 .eg { display:block; margin-bottom:6px; font-size:13.5px; font-weight:600; background:#fff4ec; color:#b44c0c; border-radius:8px; padding:6px 9px; overflow-wrap:anywhere; direction:ltr; text-align:left; } .pick2 .ex { font-size:13.5px; color:var(--mute); margin:8px 0 0; } :root[data-theme="dark"] .pick2 .eg { background:#3a2416; color:#ffb37f; }
  @media (max-width:600px) { .pick2 { grid-template-columns:1fr; } }
  [dir=rtl] .ticks li { padding:0 28px 0 0; } [dir=rtl] .ticks li::before { left:auto; right:3px; } [dir=rtl] ul { padding-left:0; padding-right:20px; } [dir=rtl] .ticks { padding:0; }
  .sent h2 { margin-top:8px; } .sent ul { list-style:none; margin:10px 0 0; padding:0; display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:16px; } .sent li a { display:grid; gap:3px; color:var(--mute); text-decoration:none; font-size:14px; line-height:1.35; } .sent img { width:100%; aspect-ratio:16/9; object-fit:cover; border-radius:10px; background:var(--line); margin-bottom:5px; } .sent b { font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .sent li a:hover b { text-decoration:underline; }
  @media (max-width:999px) { .sent li:nth-child(n+5) { display:none; } }
  .tlhead { max-width:820px; } .tljump { display:flex; flex-wrap:wrap; gap:8px; margin:14px 0 6px; } .tljump a { padding:6px 12px; border:1px solid var(--line); border-radius:999px; background:var(--card); color:var(--text); text-decoration:none; font-size:14px; font-weight:600; } .tljump a span { color:var(--mute); font-weight:400; } .tljump a:hover { border-color:var(--mute); }
  .tlg { margin-top:30px; scroll-margin-top:12px; } .tlg h2 { font-size:22px; margin:0 0 12px; } .tlg h3 { font-size:17px; margin:0; } .tlg h3 a { color:var(--text); text-decoration:none; } .tlg h3 a:hover { text-decoration:underline; }
  .tlB { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap:12px; } .tlB li { display:flex; flex-direction:column; gap:4px; padding:14px 16px; border:1px solid var(--line); border-radius:12px; background:var(--card); font-size:14px; line-height:1.4; } .tlB p { margin:0; }
  .tn { color:var(--mute); font-size:13px; } .tw { color:var(--mute); font-size:13px; } .tw a { color:var(--body); } .off { margin-top:auto; padding-top:6px; font-size:13.5px; font-weight:600; text-decoration:none; } .off:hover { text-decoration:underline; }
  .tlB li { padding:0 0 14px; overflow:hidden; } .tlB li > :not(.tpic) { margin-left:14px; margin-right:14px; } .tpic img, .tpic .noimg { display:grid; place-items:center; width:100%; aspect-ratio:16/9; object-fit:cover; background:var(--line); color:var(--mute); font-weight:600; font-size:20px; margin-bottom:6px; }
  .tlmore { margin-top:30px; } .opn { display:inline-block; vertical-align:2px; margin-left:4px; padding:1px 7px; border-radius:999px; background:#e3f4e8; color:#1d6b35; font-size:11.5px; font-weight:700; }
  :root[data-theme="dark"] .opn { background:#16301f; color:#8fd6a5; }
  .subtools { margin:4px 0 6px; padding:10px 12px; border:1px solid var(--line); border-radius:10px; background:var(--bg); } .subtools summary { cursor:pointer; font-weight:600; color:var(--text); } .subtools summary span { font-weight:400; color:var(--mute); } .subtools .tip { margin:8px 0 4px; color:var(--mute); font-size:13.5px; }
  .subtools fieldset { border:0; margin:8px 0 0; padding:0; display:flex; flex-wrap:wrap; gap:6px; } .subtools legend { font-weight:600; font-size:13.5px; color:var(--text); padding:0; margin-bottom:4px; }
  .sub .subtools label { display:inline-flex; align-items:center; gap:6px; padding:4px 10px; border:1px solid var(--line); border-radius:999px; background:var(--card); font-size:13.5px; font-weight:400; cursor:pointer; } .sub .subtools input { width:auto; margin:0; padding:0; accent-color:var(--link); } .sub .subtools label:has(input:checked) { border-color:var(--link); color:var(--text); } .sub .subtools label:has(input:disabled) { opacity:.45; cursor:default; }
  @media (max-width:600px) { .tlB { grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; } .tlB li { font-size:13px; padding-bottom:12px; } .tlB li > :not(.tpic) { margin-left:10px; margin-right:10px; } .tlg h3 { font-size:15.5px; } .tpic .noimg { font-size:15px; } }
  .fame { margin:26px 0 8px; padding:18px 20px 20px; border-radius:18px; background:color-mix(in srgb, #f2c23a 12%, var(--card)); border:1.5px solid #e6be55; } .fame h2 { margin:0 0 4px; font-size:22px; } .fame p { margin:0 0 14px; color:var(--body); }
  .faml { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:16px; } .faml a { display:grid; gap:3px; color:var(--text); text-decoration:none; font-size:13.5px; line-height:1.3; } .faml img, .faml .noimg { width:100%; aspect-ratio:16/9; object-fit:cover; border-radius:10px; background:var(--raise); } .faml small { color:#8a6200; font-weight:700; } .faml b { font-size:16px; } .faml span { color:var(--body); } .faml a:hover b { text-decoration:underline; }
  :root[data-theme="dark"] .faml small { color:#f2c23a; }
  .mkhead { max-width:760px; } .join { display:inline-block; font-weight:600; padding:9px 16px; border-radius:999px; background:var(--text); color:var(--bg); text-decoration:none; }
  .mk { list-style:none; margin:22px 0 0; padding:0; display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:18px 14px; }
  .mk a { display:grid; gap:2px; text-decoration:none; color:var(--mute); font-size:13.5px; line-height:1.35; } .mk b { color:var(--text); font-size:15.5px; margin-top:6px; overflow-wrap:anywhere; }
  .mk img, .mk .noimg { width:100%; aspect-ratio:16/9; object-fit:cover; border-radius:12px; background:var(--line); display:block; } .mk a:hover b { text-decoration:underline; }
  @media (min-width:700px) { .mk { grid-template-columns:repeat(3, minmax(0, 1fr)); } } @media (min-width:1000px) { .mk { grid-template-columns:repeat(5, minmax(0, 1fr)); gap:26px 18px; } .mkhead h1 { font-size:40px; } }
  .subDone, .subDone * { box-sizing:border-box; } .subDone { border:0; border-radius:26px; padding:44px 30px 30px; width:calc(100% - 32px); max-width:430px; margin:auto; text-align:center; background:var(--card, #fff); color:inherit; box-shadow:0 30px 90px rgba(20,20,30,.28); }
  .subDone::backdrop { background:rgba(20,20,30,.32); -webkit-backdrop-filter:blur(10px); backdrop-filter:blur(10px); }
  .subDone[open] { animation:subPop .45s cubic-bezier(.2,1.35,.4,1); } @keyframes subPop { from { transform:scale(.8) translateY(20px); opacity:0; } }
  .subDone .ck { width:92px; height:92px; margin:0 auto 20px; border-radius:50%; background:#e96b22; display:grid; place-items:center; box-shadow:0 12px 30px rgba(233,107,34,.35); }
  .subDone .ck svg { width:48px; height:48px; } .subDone .ck path { fill:none; stroke:#fff; stroke-width:3.2; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:30; stroke-dashoffset:30; animation:subTick .5s .3s ease-out forwards; } @keyframes subTick { to { stroke-dashoffset:0; } }
  .subDone h2 { margin:0 0 10px; font-size:32px; letter-spacing:-.02em; } .subDone p { margin:0 auto 26px; max-width:30em; font-size:17px; line-height:1.5; color:var(--mute, #5b6170); }
  .subDone .pg { margin:0 0 22px; padding:14px; border-radius:16px; background:var(--raise, #e8eaee); text-align:left; } .subDone .pl { display:block; font-size:13px; font-weight:600; color:var(--text); margin-bottom:8px; }
.subDone .pr { display:flex; flex-wrap:wrap; align-items:center; gap:10px; background:var(--card, #fff); border:1px solid var(--line); border-radius:12px; padding:12px; } .subDone .pu { flex:1 1 100%; min-width:0; text-align:center; overflow-wrap:anywhere; font-weight:600; color:var(--text); font-size:15px; line-height:1.35; user-select:all; }
.subDone .pr .pc { width:100%; flex:1 1 100%; padding:11px 14px; font-size:14px; border-radius:999px; background:var(--text); color:var(--bg); } .subDone .pr .pc:hover { background:var(--text); opacity:.85; }
.subDone.no .ck { width:72px; height:72px; margin-bottom:16px; } .subDone.no .ck svg { width:38px; height:38px; } .subDone.no .ck path { stroke-width:1.9; stroke-dasharray:none; stroke-dashoffset:0; animation:none; } .subDone.no h2 { font-size:26px; line-height:1.2; } .subDone.no p { margin-bottom:14px; } .subDone.no .ml { display:block; margin:0 0 22px; padding:12px; border-radius:14px; background:#fff4ec; color:#1b1b1b; font-size:17px; font-weight:700; overflow-wrap:anywhere; } [data-theme="dark"] .subDone.no .ml { background:rgba(233,107,34,.16); color:var(--text); }
  .subDone.back { max-width:460px; padding:30px 24px 24px; } .subDone.back .ck { width:64px; height:64px; margin-bottom:14px; } .subDone.back .ck svg { width:34px; height:34px; } .subDone.back h2 { font-size:26px; line-height:1.15; overflow-wrap:anywhere; } .subDone.back > p { margin-bottom:18px; font-size:16px; } .subDone.back .pg { margin-bottom:16px; } .subDone.back h2:focus { outline:none; } .subDone.back .pr { padding:10px; gap:8px; } .subDone.back .pr .pu { flex:1 1 auto; } .subDone.back .pr .pc { width:auto; flex:1 0 auto; padding:10px 16px; }
.subDone[dir="rtl"] .pg, .subDone[dir="rtl"] .nums { text-align:right; }
.subDone .pl2 { margin-top:14px; } .subDone p.pm { margin:14px auto 0; font-size:14px; } .subDone p.pm a { margin:0; font-size:14px; }
.subDone .nums { margin:0 0 16px; text-align:left; } .subDone .ng { display:grid; grid-template-columns:repeat(auto-fit, minmax(80px, 1fr)); gap:8px; } .subDone .ng > div { min-width:0; padding:10px; border-radius:14px; background:#fff4ec; color:#1b1b1b; } [data-theme="dark"] .subDone .ng > div { background:rgba(233,107,34,.16); color:var(--text); } .subDone .ng b { display:block; font-size:19px; white-space:nowrap; } .subDone .ng span { display:block; margin-top:2px; font-size:12px; line-height:1.3; overflow-wrap:anywhere; hyphens:auto; }
.subDone .pn { display:block; margin-top:8px; font-size:13.5px; line-height:1.45; color:var(--mute); }
.subDone button { width:100%; border:0; border-radius:999px; padding:15px 20px; background:#e96b22; color:#fff; font:inherit; font-size:17px; font-weight:600; cursor:pointer; } .subDone button:hover { background:#d75c16; }
  .subDone a { display:inline-block; margin-top:14px; font-size:15px; color:inherit; }
  .subHelp { margin:4px 0 0; font-size:14px; color:var(--muted, #5b6170); } .subHelp a { color:inherit; }
  .sw { max-width:none; margin:0; } @media (min-width:1000px) { .swtop { display:grid; grid-template-columns:minmax(0, 1.2fr) minmax(0, 1fr); gap:clamp(24px, 3vw, 48px); align-items:start; } .swside { padding-top:42px; } .swside .swaddr { margin-top:0; } }   /* as wide as the rest of the site: the letter on the left, the address on the right (16 December 2026) */ .sw h1 { font-size:clamp(30px, 4.4vw, 52px); line-height:1.08; letter-spacing:-.02em; margin:8px 0 14px; overflow-wrap:anywhere; } .sw .lead { font-size:18px; max-width:40em; }
  .swst { display:inline-flex; align-items:center; gap:8px; margin:0; padding:6px 14px; border-radius:999px; background:#fff4ec; border:1px solid #ffd8bf; color:#c4520f; font-weight:700; font-size:14px; }
  :root[data-theme="dark"] .swst { background:rgba(233,107,34,.14); border-color:rgba(233,107,34,.35); color:#ff9a4d; } .swst .dot { width:9px; height:9px; border-radius:50%; background:#e96b22; animation:swp 1.6s ease-in-out infinite; } @keyframes swp { 50% { opacity:.3; } }
  .swlet { margin:20px 0 6px; padding:22px 24px; border-radius:20px; background:var(--card); border:1px solid var(--line); border-left:5px solid #e96b22; font-size:17px; line-height:1.6; } .swlet p { margin:0 0 10px; } #swHey { font-weight:700; color:var(--text); } .swsig { display:flex; align-items:center; gap:14px; margin:16px 0 0; } .swsig img { width:64px; height:64px; border-radius:50%; object-fit:cover; flex:none; border:2px solid #e96b22; } .swsig b { display:block; color:var(--text); } .swsig span { font-size:15px; } .swsig a { color:var(--link); overflow-wrap:anywhere; }
  .swaddr { margin:22px 0 8px; padding:20px; border-radius:20px; background:var(--card); border:1px solid var(--line); } .swl { display:block; font-size:13.5px; font-weight:600; color:var(--mute); } #swU { display:block; font-size:clamp(20px, 3vw, 28px); color:var(--text); margin:2px 0 14px; overflow-wrap:anywhere; }
  .swb { display:flex; flex-wrap:wrap; gap:8px; } .swb button, .swgo { font:inherit; font-weight:600; font-size:15px; padding:11px 18px; border-radius:999px; border:1px solid var(--line); background:var(--raise); color:var(--text); cursor:pointer; text-decoration:none; display:inline-block; }
  .swb button.pri, .swgo { background:#e96b22; border-color:#e96b22; color:#fff; } .swb button.pri:hover, .swgo:hover { background:#d75c16; } .swmy { margin:14px 0 0; } .swmy a { color:#c4520f; font-weight:700; text-decoration:none; } .swmy a:hover { text-decoration:underline; } .swmy button { font:inherit; font-size:15px; font-weight:600; padding:9px 16px; border-radius:999px; border:1px solid #e96b22; background:transparent; color:#c4520f; cursor:pointer; }
  [data-theme="dark"] .swmy a, [data-theme="dark"] .swmy button { color:#ff9a4d; } .swsafe { margin:14px 0 0; padding-top:12px; border-top:1px solid var(--line); font-size:14px; line-height:1.55; color:var(--mute); }
 .swtip { margin:12px 0 0; font-size:14.5px; color:var(--text); }
  .swlk { margin:14px 0 18px; padding:20px; border-radius:18px; background:#fff4ec; border:1px solid #ffd8bf; } :root[data-theme="dark"] .swlk { background:rgba(233,107,34,.1); border-color:rgba(233,107,34,.3); } .swlk h2 { margin:0 0 10px; font-size:19px; }
  .swexh { margin:26px 0 10px !important; } .swex { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:12px; margin:0 0 20px; } .swex a { display:grid; align-content:start; gap:4px; padding:16px; border-radius:16px; background:var(--card); border:1px solid var(--line); text-decoration:none; color:var(--body); font-size:14.5px; line-height:1.45; }
  .swex a b { font-size:17px; color:var(--text); } .swex a b::after { content:" →"; color:#e96b22; } .swex a:hover { border-color:#e96b22; } @media (max-width:800px) { .swex { grid-template-columns:repeat(2, minmax(0, 1fr)); } } @media (max-width:430px) { .swex { grid-template-columns:1fr; } }
  .swvid { margin:14px 0 0; border-radius:20px; overflow:hidden; background:#000; aspect-ratio:16/9; } .swvid iframe { width:100%; height:100%; border:0; display:block; }
  .swgrid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:14px; margin:14px 0 18px; } .swgrid section { padding:18px; border-radius:18px; background:var(--card); border:1px solid var(--line); } .swgrid h2 { margin:0 0 8px; font-size:18px; } .swgrid p { margin:0; font-size:15px; }
  .swsteps { list-style:none; margin:0; padding:0; display:grid; gap:9px; font-size:15px; } .swsteps li { position:relative; padding-left:28px; line-height:1.4; } .swsteps li::before { content:""; position:absolute; left:0; top:2px; width:16px; height:16px; border-radius:50%; border:2px solid var(--line); box-sizing:border-box; }
  .swsteps li.done::before { background:#e96b22; border-color:#e96b22; } .swsteps li.done { color:var(--mute); } .swsteps li.now { color:var(--text); font-weight:600; } .swsteps li.now::before { border-color:#e96b22; }
  [dir=rtl] .swsteps li { padding:0 28px 0 0; } [dir=rtl] .swsteps li::before { left:auto; right:0; }
  @media (max-width:800px) { .swgrid { grid-template-columns:1fr; } .swb button { flex:1 1 auto; } } .swmore { color:var(--mute); }
  .fy { margin:0 0 18px; max-width:420px; } .fy summary { padding:6px 0; font-size:15px; cursor:pointer; color:var(--mute); } .fy summary span { text-decoration:underline; text-underline-offset:3px; } .fyb { position:relative; margin-top:6px; }
  .fy input { width:100%; box-sizing:border-box; font:inherit; font-size:16px; padding:10px 16px; border-radius:8px; border:1px solid #d8d8dc; background:#fff; color:#111; } .fy input:focus { outline:2px solid #e96b22; outline-offset:1px; }
  #fyR { position:absolute; z-index:40; left:0; right:0; top:100%; margin-top:6px; padding:4px; background:var(--card, #fff); border:1px solid var(--line, #e4e4e8); border-radius:14px; box-shadow:0 14px 34px rgba(16,18,22,.18); max-height:330px; overflow:auto; } #fyR:empty { display:none; }
  #fyR a { display:block; padding:9px 12px; border-radius:10px; color:inherit; font-weight:600; text-decoration:none; } #fyR a + a { margin-top:2px; } #fyR a:hover, #fyR a:focus-visible { background:var(--raise, #f1f2f4); color:#e96b22; } #fyR a span { color:#e96b22; }
  #fyR small { display:block; font-weight:400; opacity:.7; font-size:13px; } #fyR p { font-size:14px; opacity:.75; margin:8px 4px; }
  @media (min-width:1000px) { .subtop { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:clamp(40px, 5vw, 96px); align-items:start; } .subp h1 { font-size:clamp(40px, 3.6vw, 64px); line-height:1.05; letter-spacing:-.02em; margin:0 0 18px; } .lead { font-size:20px; line-height:1.5; max-width:34em; margin-bottom:22px; } .ticks { font-size:17px; gap:12px; max-width:38em; }
    .subp .sub { margin:0; gap:16px; } .subp .st { padding:24px 26px; } .sent { margin-top:44px; } .sent ul { grid-template-columns:repeat(6, minmax(0, 1fr)); gap:18px; } .cards { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:18px; margin-top:40px; } .subp .cards section, .info { padding:22px 26px; } .cards h2:first-child { margin-top:0; } .cards ul { margin:8px 0 0; } .cards li + li { margin-top:6px; } }
  .subprev { margin:6px 0 8px; padding:12px; border-radius:10px; background:var(--bg); border:1px solid var(--line); font-size:14px; } .subprev p { margin:0 0 8px; } .subprev .tip { margin:10px 0 0; color:var(--mute); font-size:13.5px; }
  .subprev ul { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; } .subprev li { display:grid; gap:4px; font-size:12.5px; line-height:1.3; color:var(--body); overflow-wrap:anywhere; }
  .subprev img { width:100%; aspect-ratio:16/9; object-fit:cover; border-radius:6px; background:var(--line); display:block; } .subprev .warn { color:var(--text); font-weight:600; }
  .subprev fieldset { border:0; margin:0 0 10px; padding:0; display:grid; gap:6px; } .subprev legend { font-weight:600; color:var(--text); padding:0; margin-bottom:6px; } .subprev fieldset label { display:flex; gap:8px; align-items:flex-start; font-weight:400; cursor:pointer; } .sub .subprev fieldset input { width:auto; flex:none; margin:4px 0 0; padding:0; accent-color:var(--link); }
  :root[data-theme="dark"] .tagbox { background:rgba(233,107,34,.1); border-color:rgba(233,107,34,.3); }
  .tagbox { margin:10px 0 2px; padding:16px; border-radius:14px; background:#fff4ec; border:2px solid #e96b22; display:grid; gap:8px; } .tagbox .tgh { font-size:18px; } .tagbox p { margin:0; } .tagbox .ticks { gap:6px; } .tgs { display:flex; flex-wrap:wrap; gap:8px; } .tagbox .tgc { width:auto; margin:0; font-weight:500; min-height:38px; padding:6px 13px; border-radius:999px; background:var(--card); border:1px solid #ffd8bf; color:var(--text); font-family:inherit; font-size:14.5px; cursor:pointer; } .tagbox .tgc:hover, .tagbox .tgc.on { border-color:#e96b22; } .tagbox .tgc.all { background:#e96b22; border-color:#e96b22; color:#101216; font-weight:700; } .tgn { font-size:13.5px; } .tagbox .own { margin-top:4px; font-weight:600; } .swtag { margin:14px 0 18px; } .swtag .tagbox { margin:0; }
  .sub { display:grid; gap:14px; margin:20px 0; } .two { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap:6px 16px; } .two > div { display:grid; gap:6px; align-content:start; } .sub label { color:var(--text); font-weight:600; margin-top:6px; } .st4 > div:not([hidden]) { display:grid; gap:5px; } .st4 p, .st4 label { margin:0; } .st4 p { font-size:15px; } .st4 fieldset { border:0; margin:0; padding:0; min-width:0; } .st4 legend { padding:0; font-weight:600; color:var(--text); } .st .rq, .st .op, .info .op { display:inline-block; margin-inline-start:2px; padding:2px 10px; border-radius:999px; background:#c2500f; color:#fff; font-size:13px; font-weight:600; line-height:1.4; vertical-align:2px; } .gns { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px; }
  /* the form as five numbered blocks from top to bottom, each with its own colour (28 December 2026, Rodney's wish: "als een soort van wizard"); submit.js turns the number into a tick when a block is filled in */
  .st { --c:#2459b3; --b:#eef4ff; --l:#b7d0f7; display:grid; gap:10px; min-width:0; padding:20px; border-radius:16px; background:var(--b); border:2px solid var(--l); } .st3 { --c:#1a7040; --b:#edf9f1; --l:#b4e0c4; } .st2, .st4 { --c:#b84a0c; --b:#fff4ec; --l:#e96b22; } .st4 { gap:16px; } .st5 { --c:#5b3fb0; --b:#f4f1fd; --l:#cfc4f2; }
  :root[data-theme="dark"] .st { --c:#3a70cc; --b:rgba(77,134,230,.12); --l:rgba(77,134,230,.5); } :root[data-theme="dark"] .st3 { --c:#22804a; --b:rgba(47,158,96,.12); --l:rgba(47,158,96,.5); } :root[data-theme="dark"] .st2, :root[data-theme="dark"] .st4 { --c:#c2500f; --b:rgba(233,107,34,.12); --l:rgba(233,107,34,.65); } :root[data-theme="dark"] .st5 { --c:#7c5fd6; --b:rgba(124,95,214,.14); --l:rgba(124,95,214,.55); }
  .st h2 { display:flex; align-items:flex-start; gap:10px; margin:0; font-size:20px; line-height:1.25; } .st h2 > span { flex:1; min-width:0; padding-top:3px; } .st h2 i { flex:none; display:grid; place-items:center; width:32px; height:32px; border-radius:50%; background:var(--c); color:#fff; font-style:normal; font-size:16px; font-weight:700; } .st.dn h2 i { font-size:0; } .st.dn h2 i::before { content:"✓"; font-size:18px; } .st .op { background:var(--c); } .info .op { background:#2459b3; } .st2 label { margin:0; font-size:15px; font-weight:500; } .st2 #subLink { border:2px solid #c2500f; font-size:17px; padding:14px; }
  .st p { margin:0; } .st .pick2 p { margin:0 0 10px; } .st .pick2 .ex { margin:8px 0 0; } .st .g3 { font-size:15px; } .st .pick2 { margin:0; } :root .st.st3 .tagbox { margin:0; padding:14px 0 0; border:0; border-top:1px solid var(--l); border-radius:0; background:none; } .st .tagbox .tgc:not(.all) { border-color:var(--l); } .st .fnd { margin:0; } .st .subtools { margin:0; background:var(--card); border-color:var(--l); } .st .subprev { background:var(--card); margin:0; } .st3 .fnd { padding-top:14px; border-top:1px solid var(--l); }
  .oks { border:0; margin:0; padding:0; min-width:0; } .sub .oks .own { margin:8px 0 0; padding:12px 14px; border-radius:12px; background:var(--card); border:1px solid #ffd8bf; cursor:pointer; } :root[data-theme="dark"] .sub .oks .own { border-color:rgba(233,107,34,.4); } .oks .own input { flex:none; width:20px; height:20px; margin-top:2px; accent-color:#c2500f; }
  .sub #subGo { justify-self:stretch; margin:0; padding:15px 20px; border-radius:12px; font-size:18px; background:#e96b22; color:#101216; } .st5 .subHelp { margin:0; } .sub input, .sub select { scroll-margin-top:170px; }
  .info, .subp .cards section, .subp .faq { padding:20px; border-radius:16px; border:1px solid var(--line); background:var(--card); } .info { border-color:#b7d0f7; background:#f3f7ff; } .info h2 { margin:0 0 12px; font-size:20px; } .subp .cards { display:grid; gap:14px; margin-top:28px; } .subp .cards h2:first-child, .subp .faq h2 { margin-top:0; } .subp .cards section:nth-child(1) { background:#edf9f1; border-color:#b4e0c4; } .subp .cards section:nth-child(2) { background:#eef4ff; border-color:#b7d0f7; } .subp .cards section:nth-child(3) { background:#fff4ec; border-color:#ffd8bf; } .subp .faq { margin-top:14px; }
  :root[data-theme="dark"] .info { background:rgba(77,134,230,.1); border-color:rgba(77,134,230,.4); } :root[data-theme="dark"] .subp .cards section:nth-child(1) { background:rgba(47,158,96,.1); border-color:rgba(47,158,96,.4); } :root[data-theme="dark"] .subp .cards section:nth-child(2) { background:rgba(77,134,230,.1); border-color:rgba(77,134,230,.4); } :root[data-theme="dark"] .subp .cards section:nth-child(3) { background:rgba(233,107,34,.1); border-color:rgba(233,107,34,.4); }
  /* phone and tablet: step 1 right under the title, "Good to know" (the rules) just before the send button */
  @media (max-width:999px) { .subtop { display:flex; flex-direction:column; } .subtop > div, .subtop .sub { display:contents; } .subtop .st, .subtop .info { order:1; margin:0 0 14px; } .subtop .info { order:2; } .subtop .st5 { order:3; } }
  .sub .gns label { position:relative; font-weight:500; cursor:pointer; } .sub .gns input { position:absolute; inset:0; width:100%; height:100%; margin:0; padding:0; opacity:0; cursor:pointer; } .gns span { display:block; padding:9px 14px; border:1px solid #ffd8bf; border-radius:999px; background:var(--card); font-size:15px; line-height:1.2; } :root[data-theme="dark"] .gns span { border-color:rgba(233,107,34,.4); } .gns input:checked + span { background:#c2500f; border-color:#c2500f; color:#fff; } .gns input:focus-visible + span { outline:2px solid var(--link); outline-offset:2px; } .gns label:has(input:disabled) { opacity:.45; } .fnd { display:grid; gap:6px; margin:10px 0 4px; } .fnd p { margin:0; font-size:15px; } .sub .own { font-weight:400; display:flex; gap:10px; align-items:flex-start; } .own input { margin-top:5px; }
  .sub input:not([type=checkbox]), .sub select { font:inherit; width:100%; box-sizing:border-box; padding:10px 12px; border:1px solid var(--mute); border-radius:8px; background:var(--bg); color:var(--text); } .sub button { font:inherit; font-weight:600; justify-self:start; margin-top:8px; padding:10px 20px; border:0; border-radius:8px; background:var(--text); color:var(--bg); cursor:pointer; } .sub button:disabled { opacity:.5; } #subMsg { margin:6px 0 0; color:var(--text); } #subMsg:empty { display:none; }
  .browse { display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:4px 28px; padding:14px 0; border-top:1px solid var(--line); font-size:13.5px; } .browse h2 { font-size:13px; margin:0 0 4px; }
  .browse ul { list-style:none; margin:0 0 10px; padding:0; display:flex; flex-wrap:wrap; gap:0 16px; } .browse a { display:inline-block; padding:4px 0; color:var(--mute); text-decoration:none; } .browse a:hover { text-decoration:underline; }
  @media (max-width:700px) { .wrap { padding:0 12px; } }
  footer { color:var(--mute); font-size:13.5px; line-height:1.6; padding:8px 0 40px; } footer p { margin:0 0 8px; } footer .fabout { max-width:80ch; padding-top:14px; border-top:1px solid var(--line); }
  footer .fabout a, footer .made a, footer .small a { color:var(--link); text-decoration:none; font-weight:600; } footer .made { margin-top:14px; padding-top:12px; border-top:1px solid var(--line); color:var(--body); }
${menuCss}
</style>
<script src="/page.js"></script>
</head>
<body>${menu}<div class="wrap"><main class="${p.cls || "txt"}">${body}</main><footer>${foot}</footer></div>${p.js ? `<script src="${p.js}" defer></script>` : ""}</body>
</html>
`;
}

const between = (html, a, b, fn) => {
  const i = html.indexOf(a), j = html.indexOf(b, i + a.length);
  if (i < 0 || j < 0) throw new Error("seo: marker missing: " + a);
  return html.slice(0, i + a.length) + fn() + html.slice(j);
};
const scripts = (h) => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\u0000");

// html: the finished home page (page() in server.mjs); news: { items, ... }; tools: public/tools.json; general: chatbot names
// returns { pages: [{ path, html }], sitemap } with path "" for the home page
// hl: { "ja": { [hlKey]: [title, intro] }, "ko": ..., "zh-CN": ... } (server.mjs, hlTrans)
// a page in another language (/ko/, /ja/ ...): the menus, buttons and words already in that language in the HTML itself,
// so search engines (Naver, Baidu, Google) see a page in that language, not only its headlines. The same words the page puts in
// when it runs (public/ui-<language>.json); a word with a number or a value that is not there stays English, the script fills it in
const unq = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
function inLang(h, ui) {
  if (!ui || typeof ui !== "object") return h;
  const vars = (tag) => {
    const v = {}, a = (n) => tag.match(new RegExp(` data-${n}="([^"]*)"`))?.[1];
    try { Object.assign(v, JSON.parse(unq(a("iv") || "{}"))); const k = JSON.parse(unq(a("ik") || "{}")); for (const x of Object.keys(k)) { if (typeof ui[k[x]] !== "string") return null; v[x] = ui[k[x]]; } } catch { return null; }
    return v;
  };
  const word = (k, v) => {
    let w = ui[unq(k)]; if (w && typeof w === "object") { if ("n" in v) return null; w = w.other; }
    if (typeof w !== "string" || !w) return null;
    w = w.replace(/\{(\w+)\}/g, (m, x) => (Object.prototype.hasOwnProperty.call(v, x) ? String(v[x]) : m));
    return /\{\w+\}/.test(w) ? null : w;
  };
  // text: only an element that holds plain text (data-i) or text with bold (data-ih)
  h = h.replace(/(<(\w+)\b[^>]*? data-i(h?)="([^"]+)"[^>]*>)((?:[^<]|<\/?b>)*)(<\/\2>)/g, (all, open, tag, ih, k, inner, close) => {
    if (!ih && inner.includes("<")) return all;
    const v = vars(open); if (!v) return all;
    const w = word(k, v); if (w === null) return all;
    return open + (ih ? esc(w).replace(/&lt;(\/?)b&gt;/g, "<$1b>") : esc(w)) + close;
  });
  // attributes: aria-label (data-ia), title (data-it), placeholder (data-ip)
  for (const [d, attr] of [["ia", "aria-label"], ["it", "title"], ["ip", "placeholder"]])
    h = h.replace(new RegExp(`<[a-z][^>]* data-${d}="([^"]+)"[^>]*>`, "g"), (tag, k) => {
      const w = word(k, {}); if (w === null || !tag.includes(` ${attr}="`)) return tag;
      return tag.replace(new RegExp(` ${attr}="[^"]*"`), () => ` ${attr}="${esc(w)}"`);
    });
  return h;
}

export function buildSeo(html, news, tools, general, guides = [], hl = {}, ui = {}, archive = [], first = null) {
  const items = [...(news.items || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  // a maker's older work from the archive (archive.json: kept a year), so their page shows everything, not only what is in the news now
  const seenLink = new Set(items.map((i) => i.link));
  const rawOld = new Map();   // link -> the record of the archive, for the data on the maker's page (pd)
  const older = (Array.isArray(archive) ? archive : []).filter((a) => a && a.m && typeof a.title === "string" && /^([\w-]{11}|vm:\d{5,12})$/.test(a.id || "")).map((a) => { const i = archItemSeo(a); rawOld.set(i.link, a); return i; }).filter((i) => !seenLink.has(i.link));
  const nSrc = new Set(items.map((i) => i.source)).size;
  // news in Chinese, Japanese or Korean (ol) is only on the AI Asia page
  const withOld = [...items, ...older].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const made = [...candidates(tools, general), ...makerPages(withOld)].map((c) => ({ ...c, items: (c.group === "maker" ? withOld : items).filter((i) => c.match(i) && (!i.ol || c.name === "Asia")) }));
  for (const p of made) if (p.group === "maker") makerFacts(p, made);
  // a maker page counts with one video already: nobody else has their work in one place, and people search for the name (17 December 2026, Rodney's yes)
  const thinOf = (p) => p.items.length < (p.group === "maker" ? 1 : MIN_ITEMS);
  for (const p of made) p.thin = thinOf(p);
  linkMakers(made);
  for (const p of made) {
    p.thin = thinOf(p);
    p.title = p.t ? `${p.t} · ${BRAND}` : fit(TITLE_MAX, `${p.h}: latest releases, tutorials and tips · ${BRAND}`, `${p.h}: releases, tutorials and tips · ${BRAND}`, `${p.h}: releases and tutorials · ${BRAND}`, `${p.h} · ${BRAND}`);
    if (p.f) { p.title = `${p.f.t} · ${BRAND}`; p.desc = p.f.desc; continue; }
    p.desc = fit(DESC_MAX, `${cap(p.about)} Updated every 15 minutes, free, no account needed.`, `${cap(p.about)} Updated every 15 minutes, free.`, `${cap(p.about)} Updated all day.`, cap(p.about));
  }
  const browse = browseBlock(made.filter((p) => !p.thin));
  const home = { path: "", title: HOME_TITLE, desc: HOME_DESC, items: items.filter((i) => i.cr && !i.ol) };
  // the home page in Japanese, Korean and Chinese: only the headlines that are translated (newest first)
  const langs = Object.entries(HL).map(([path, c]) => {
    const tr = hl[c.l] || {}, mine = home.items.filter((i) => Array.isArray(tr[hlKey(i)]));
    return { path, hl: c, title: c.title, desc: c.desc, h: c.h, tr, items: mine.map((i) => ({ ...i, title: tr[hlKey(i)][0] })), thin: mine.length < HL_MIN };
  });
  // hreflang: the same list on the English home page and on each page in another language (only the ones with enough translated news)
  const live = langs.filter((p) => !p.thin);
  const alt = live.length ? [["en", SITE + "/"], ...live.map((p) => [p.hl.hreflang, SITE + "/" + p.path + "/"]), ["x-default", SITE + "/"]] : [];
  home.alt = alt; for (const p of live) p.alt = alt;
  home.faq = FAQ_PAGES[""]; for (const p of made) if (FAQ_PAGES[p.path] && !p.thin) p.faq = FAQ_PAGES[p.path];
  const out = [];
  for (const p of [home, ...langs, ...made]) {
    let h = between(html, "<!--SEO-->", "<!--/SEO-->", () => "\n" + headBlock(p) + "\n");
    if (p.hl) h = h.replace('<html lang="en">', () => `<html lang="${p.hl.hreflang}">`);
    h = between(h, "<!--INTRO-->", "<!--/INTRO-->", () => p.hl ? `<h1 class="vh">${esc(p.h)}</h1>` : p.path
      ? `<div id="seoIntro" class="intro">${p.group === "maker" ? `<div class="mkinfo">${introText(p, nSrc)}${factsBlock(p, made) + madeWith(p, made) + likeBlock(p)}</div>` : introText(p, nSrc)}${p.group === "maker" ? shareCard(p) : p.path === "community" ? makerBlock(made) : p.group === "learn" ? guideBlock(guides) : p.group === "topic" && p.name === "Open source" ? openBlock(made, tools) : ""}${["maker", "community", "learn", "beginners"].includes(p.group) ? "" : alsoBlock(p, made)}</div>`
      : html.slice(html.indexOf("<!--INTRO-->") + 12, html.indexOf("<!--/INTRO-->")));   // the home page keeps its welcome (What's new · Make it · Show it, index.html)
    h = between(h, "<!--LIST-->", "<!--/LIST-->", () => listBlock(p.items, p.hl?.l, p.group === "maker" ? 120 : LIST_N));
    h = between(h, "<!--BROWSE-->", "<!--/BROWSE-->", () => (p.faq ? faqHtml(p.faq, p.path || "home") : "") + browse);
    // the page's own stories as data (type application/json is never run, so the CSP and the script check do not change)
    h = between(h, "<!--PD-->", "<!--/PD-->", () => {
      // the home page opens on the Community: all makers' work as data too, so it is complete at once and does not wait for news.json
      // (18 December 2026, Rodney: "binnen 0.5 sec laden zonder de pagina kapot te maken"; index.html MK0). The same fields as news.json, so cards and translations match,
      // except the intro: only its length (tl), the text comes with news.json (28 December 2026: 523 to 291 KB packed; index.html "bare")
      const mk0 = !p.path ? `<script type="application/json" id="mk0">${JSON.stringify((first?.items || (news.items || []).filter((i) => i.m)).map(({ text, ...i }) => (text ? { ...i, tl: text.length } : i))).replace(/</g, "\\u003c")}</script>` : "";
      // per maker one older work and how many there are (server.mjs aps, index.html pickWork): the pages that open on the Community choose fairly at once
      const ap0 = !p.path || p.path === "community" ? `<script type="application/json" id="ap0">${JSON.stringify(!p.path && first ? first.old : Array.isArray(news.aps) ? news.aps : []).replace(/</g, "\\u003c")}</script>` : "";
      // a fixed amount instead of all makers' work (home.mjs, 29 December 2026): hs0 has the numbers and the makers it drew. Without first (it did not work out): everything, as before
      if (!p.path) return mk0 + ap0 + (first ? `<script type="application/json" id="hs0">${JSON.stringify(first.sum).replace(/</g, "\\u003c")}</script>` : "");
      // a page in another language: its translations as data, so the cards are in that language at once (index.html, loadTr)
      if (p.hl) return `<script type="application/json" id="hl" data-l="${p.hl.l}">${JSON.stringify(Object.entries(p.tr)).replace(/</g, "\\u003c")}</script>`;
      const now = Date.parse(news.updated) || Date.now(), last = (days) => p.items.filter((i) => !days || Date.parse(i.date) >= now - days * 864e5);
      const view = p.group === "maker" || p.group === "community" || p.group === "beginners" ? 0 : p.group === "learn" ? 30 : [7, 30].find((d) => last(d).length >= VIEW_MIN) || 0;   // the time filter this page opens with (0 = any time; work of makers never disappears by age)
      const pd = last(view === 7 ? PD_DAYS : view).slice(0, p.group === "maker" ? undefined : PD_MAX);   // a maker's page: all of it, nothing else fills it in (index.html mkWait)
      // a tool page also shows its latest launch, however old
      const launch = p.group === "tool" && items.find((i) => i.kind === "New models" && (i.tools || []).includes(p.name));
      if (launch && !pd.includes(launch)) pd.push(launch);
      // a maker's page: the older work complete (with its text and type), as in archive.json, so the page needs nothing else (index.html mkWait, 29 December 2026)
      return `<script type="application/json" id="pd" data-w="${view}">${JSON.stringify(p.group === "maker" ? pd.map((i) => rawOld.get(i.arch ? i.link : "") || i) : pd).replace(/</g, "\\u003c")}</script>` + ap0;
    });
    if (p.hl) h = inLang(h, ui[p.hl.l]);
    // safety net: the scripts must stay exactly those of the home page (the CSP knows only their fingerprints)
    if (scripts(h) !== scripts(html)) throw new Error("seo: script blocks changed on /" + p.path);
    out.push({ path: p.path, dir: p.dir, group: p.group, html: h, thin: p.thin, newest: p.items[0]?.date });
  }
  // the text pages; file: the 404 page is one file (Cloudflare shows it for every unknown address, see wrangler.jsonc)
  const text = [{ path: "about", h: "About Ainevia", title: "About Ainevia: free AI news without ads", desc: "What Ainevia is, who makes it, how the AI news is collected and sorted, and how to get in touch or have a source removed.", body: ABOUT, faq: FAQ_ABOUT },
    { path: "submit", js: "/submit.js", h: "Submit your AI work", title: "Submit your AI video, song or animation · Ainevia", desc: "Show your AI music video, song, short film or animation on Ainevia. Free, no account: paste a YouTube or Vimeo link. Also for contact and removal requests.", cls: "subp", body: SUBMIT(items, tools), faq: FAQ_SUBMIT },
    { path: "makers", h: "Makers on Ainevia", title: "AI makers: music, films and animations made with AI", desc: "Meet the makers of the Ainevia Community: music, music videos, short films, animations and tutorials made with AI. Every maker has a page of their own.", cls: "mkp", body: MAKERS_PAGE(items, made, news.fame) },
    { path: "tools", h: "AI tools for creators", title: "AI tools for video, images, music and 3D · Ainevia", desc: "Every AI tool for creators in one place: video, images, music, voice, avatars and 3D. Per tool the latest news, free tutorials and work by real makers.", cls: "tlp", body: TOOLS_PAGE(items, made, tools, general, Date.parse(news.updated) || Date.now()) + faqHtml(FAQ_PAGES.tools, "tools"), faq: FAQ_PAGES.tools },
    { path: "privacy", h: "Privacy", title: "Privacy · Ainevia", desc: "Ainevia uses no tracking and no analytics, and no cookies unless you ask for one. What is stored, where and for how long.", body: PRIVACY },
    { path: "maker-soon", js: "/soon.js", cls: "swm", h: "Maker page", title: "Maker page coming soon · Ainevia", desc: "This maker page is not live yet. Every channel is checked by hand first.", thin: true, body: SOON },
    { path: "404", file: "404.html", h: "Page not found", title: "Page not found · Ainevia", desc: "This page does not exist.", thin: true, body: LOST }];
  for (const p of text) out.push({ path: p.path, file: p.file, thin: p.thin, text: true, html: textPage(html, p, p.body, browse) });
  // lastmod: the newest story on that page, not the time of the build (search engines ignore the date when it is always "now")
  const up = Date.parse(news.updated) || Date.now(), mod = (p) => { const d = Math.min(Date.parse(p.newest), up); return d ? `<lastmod>${new Date(d).toISOString()}</lastmod>` : ""; };
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
    + out.filter((p) => !p.thin).map((p) => `  <url><loc>${SITE}${href(p)}</loc>${mod(p)}</url>\n`).join("")
    + `</urlset>\n`;
  // /feed.xml: the newest 50 creative stories as RSS, for feed readers and other sites (title, short excerpt and the link to the original)
  const rssDate = (d) => new Date(Date.parse(d) || Date.now()).toUTCString();
  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Ainevia: the creative side of AI</title><link>${SITE}/</link><description>${esc(HOME_DESC)}</description><language>en</language>
<atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/><lastBuildDate>${rssDate(news.updated)}</lastBuildDate>
${home.items.filter((i) => i.title && okLink(i.link)).slice(0, 50).map((i) => `<item><title>${esc(i.title)}</title><link>${esc(i.link)}</link><guid isPermaLink="true">${esc(i.link)}</guid><pubDate>${rssDate(i.date)}</pubDate><source url="${SITE}/feed.xml">${esc(i.source || BRAND)}</source>${i.text ? `<description>${esc(i.text.slice(0, 300))}</description>` : ""}</item>`).join("\n")}
</channel></rss>`;
  // /sitemap-video.xml: the videos on every maker's page, so search engines can show them in video results (the makers' own work, from YouTube)
  const vEntry = (p) => (p.items || []).filter((i) => ytOf(i.link) && okLink(i.img) && i.title && Date.parse(i.date)).slice(0, 20).map((i) => `<video:video><video:thumbnail_loc>${esc(i.img)}</video:thumbnail_loc><video:title>${esc(i.title.slice(0, 100))}</video:title><video:description>${esc((i.text || i.title).slice(0, 2000))}</video:description><video:player_loc>https://www.youtube-nocookie.com/embed/${ytOf(i.link)}</video:player_loc><video:publication_date>${new Date(Date.parse(i.date)).toISOString()}</video:publication_date><video:uploader>${esc(i.m || i.source || BRAND)}</video:uploader></video:video>`).join("");
  const vPages = made.filter((p) => p.group === "maker" && !p.thin).map((p) => [SITE + href(p), vEntry(p)]).filter(([, v]) => v);
  const videoSitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${vPages.map(([u, v]) => `<url><loc>${esc(u)}</loc>${v}</url>`).join("\n")}
</urlset>`;
  return { pages: out, sitemap, feed, videoSitemap: vPages.length ? videoSitemap : "" };
}
