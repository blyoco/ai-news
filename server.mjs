// Ainevia: haalt AI-nieuws op (YouTube-makers, changelogs, vakbladen, nieuwsbrieven, nieuwszoekopdrachten),
// geeft elk bericht een soort, een vak, onderwerpen en de tools die erin staan, en zegt of het creatief is.
// De site toont "Creative" (alleen creatieve berichten) en "All AI news" (alles). Lokaal op http://localhost:3333
// Starten: node server.mjs   (of dubbelklik start.bat). Geen installatie nodig, alleen Node.js.
import http from "node:http";
import fs from "node:fs";
import crypto from "node:crypto";
import zlib from "node:zlib";
import path from "node:path";
import { buildSeo, slug } from "./seo.mjs";
import { homeFirst, spotId } from "./home.mjs";
import { AI, CR, GEN, T, loadFeeds } from "./feeds.mjs";
import { guessLangs } from "./langs.mjs";
import { ARCH_CHECK, CH_ASK, mergeArchive, toCheck, applyChecks, chToAsk, chDue, applySteps, tooSmall, slim } from "./archive.mjs";

const PORT = 3333, ROOT = import.meta.dirname, CACHE_MIN = 15;
// de bronnen: versleuteld in feeds.enc, uitleg in feeds.mjs
const FEEDS = loadFeeds();

// soort bericht (op de titel): de eerste regel die past wint. Showcases is alleen voor video's: het werk zelf, geen artikelen erover
const KINDS = [
  ["Tutorials", /\b(how to|how i|tutorial|guide|workflow|pipeline|step[- ]by[- ]step|beginners?|full course|course|lessons?|explained|masterclass|walkthrough|crash course|setup|install(ing|ation)?|in comfyui|learn|in (minutes|seconds)|master (your|a)|add \w+ \w* ?to (any|your)|(make|create|build|turn|fix|animate|edit|train|generate|get) (a|an|your|any|consistent|cinematic|realistic|long|viral|perfect|ai)\b)/i],
  ["Reviews", /\b(vs\.?|versus|same prompt|reviews?|reviewed|tests?|tested|testing|i tried|we tried|comparisons?|compared|compare|benchmarks?|hands[- ]on|first look|worth it|ranked|shootout|face[- ]off|(the |new )?best (ai|new|free|cheap)|cheap(est)?|switching to|should you|is (it )?(nuts|insane|incredible|crazy|actually|worth))\b/i],
  ["Industry", /\b(financial results|earnings|revenue|ipo|valuation|funding round|raises \$|raised \$|acquires|acquired|acquisition|lawsuits?|sued|sues)\b/i],
  ["New models", /\b(launch(es|ed|ing)?|releas(e|es|ed|ing)|introduc(es|ing|ed)|unveil(s|ed|ing)?|announc(es|ed|ing)|debut(s|ed)?|rolls? out|rolled out|now (available|live|open|in)|(is|are) (here|live|out)|just dropped|drops|arrives?|new model|open[- ]sourc(e|es|ed)|available now|coming soon|preview|beta)\b/i],
  ["Tips & prompts", /\b(tips?|tricks?|hacks?|prompts?|prompting|settings|secrets?|mistakes|things you (didn'?t|don'?t) know|best practices|cheat ?sheet|style guide|styles)\b/i],
  ["Showcases", /\b(short film|music video|trailer|ai film|animated (short|series|film)|episode|ep\.? ?\d+|chapter|ch\.? ?\d+|made (with|using|entirely|this|a|an|my)|behind the scenes|showcase|(creator )?highlights|originals|fan ?made|season \d|official video)\b/i],
  ["Industry", /\b(hollywood|(film|movie|animation|hollywood) studios?|(record|music) labels?|lawsuits?|sues?|sued|copyright|unions?|sag-aftra|wga|royalt\w*|streaming|spotify|tidal|festivals?|awards?|oscars?|netflix|disney|bans?|banned|regulat\w*|funding|raises|raised|acqui\w+|valuation|jobs?)\b/i],
];
// vak (op titel + tekst)
const CRAFTS = [
  ["Video", /\b(text[- ]to[- ]video|image[- ]to[- ]video|video (generat\w*|models?|ai|edit\w*|clips?|ads?)|ai videos?|videos? (with|using) ai|filmmak\w*|films?|movies?|cinema\w*|cinematic|footage|trailers?|lip ?sync|talking (avatars?|heads?)|avatars?|music videos?|youtube shorts)\b/i],
  ["Animation", /\b(animat\w*|anime|cartoons?|motion (graphics|design|control)|mocap|motion capture|character (animation|consistency)|consistent characters?|stop[- ]motion|rigg?ing|keyframes?)\b/i],
  ["Image", /\b((ai|ai-generated|generated|generate|generating|creat\w*|edit\w*) (images?|photos?|pictures?|portraits?|thumbnails?|art)|image (generat\w*|models?|edit\w*)|text[- ]to[- ]image|image[- ]to[- ]image|photography|photographers?|photo ?shoots?|photo edit\w*|photoshop|lightroom|illustrat(ion|ions|or|ors)|loras?|upscal\w*|ai art|art styles?|artwork|youtube thumbnails?)\b/i],
  ["Audio & Music", /\b(music\w*|songs?|singers?|vocals?|audio|voice (clon\w*|actors?|over|models?|generat\w*|design)|voiceovers?|speech (models?|synthesis|generat\w*)|text[- ]to[- ]speech|tts|(ai|ai-generated) podcasts?|podcast generat\w*|notebooklm|sound (design|effects?|engineers?)|(audio|music|ai) mastering|mastering (engineers?|plugins?)|mixing (and|&) mastering|mix engineers?|stem (separation|splitt\w*)|daw|ableton|fl studio|logic pro|audio plugins?|vst|synths?|synthesi[sz]ers?|music producers?|djs|dj (sets?|software|mix\w*|controllers?|tools?)|ai dj|beat ?makers?|sample packs?|record labels?)\b/i],
  ["3D & VFX", /\b(3d (models?|modeling|generat\w*|animat\w*|assets?|artists?|art|worlds?|scenes?|characters?|renders?|rendering|printing|software|tools?|mesh(es)?|creation|reconstruction|environments?|objects?)|text[- ]to[- ]3d|image[- ]to[- ]3d|gaussian splat\w*|splats?|splatting|neural radiance fields?|vfx|cgi|visual effects|blender|unreal engine|houdini|cinema 4d|zbrush|compositing|rotoscop\w*|relight\w*|virtual production|game assets?|photogrammetry)\b/i],
  ["Design", /\b(graphic design\w*|designers|(ui|ux|web|motion|product|fashion) design(ers?)?|figma|canva|typograph\w*|fonts?|logos?|brand (design|identit\w*)|posters?|flyers?|vector (art|graphics?|illustrations?|design)|packaging|ad creatives?|ai ads|video ads|ad campaigns?|advertising campaigns?|creative agenc\w*|product (photos?|photography|shots?|images?)|mockups?)\b/i],
];
// muziekkanalen (music: true): een videoclip of korte film, geen liedje met een stilstaande hoes
const CLIP = /\b(music video|short film|ai[- ]generated short|cinematic|animated|film)\b|뮤직비디오|ミュージックビデオ|音樂錄影帶|音乐视频/i;
const isShort = (i) => /\/shorts\//.test(i.link);
// tools: de knoppen op de site (volgorde = belangrijkheid bij gelijk aantal)
const TOOLS = [
  ["Kling", /\bkling\b/i], ["Seedance", /\bseedance\b/i], ["Veo", /\b(google veo|veo[- ]?\d(\.\d)?)\b/i], ["Sora", /(?<![@\w.])sora\b(?![._])(?!:? (de|da|and riku|kingdom))/i],
  ["Runway", /\brunway(ml)?\b(?! (to|for|of|through|into|until|show|model|walk)\b)/i], ["MAGI", /\bmagi[- ]?\d\b/i], ["Luma", /\b(luma|dream machine)\b/i],
  ["Hailuo", /\b(hailuo|minimax)\b/i], ["Wan", /\b(happy ?wan|wan ?2(\.\d)?|wan2gp|wan video|alibaba wan)\b/i], ["Higgsfield", /\bhiggsfield\b/i],
  ["Pika", /\bpika\b/i], ["LTX", /\bltx/i], ["Vidu", /\bvidu\b/i], ["PixVerse", /\bpixverse\b/i], ["Hunyuan", /\bhunyuan/i],
  ["Meta Muse", /\bmuse[- ]?(video|image)[- ]?\d?(\.\d)?\b|\bmuse 2\b(?!\.\d|:? (headband|eeg))|#metamuse\b/i], ["Gemini Omni", /\b(gemini|google)[- ]?omni\b/i], ["Moonvalley", /\b(moonvalley|marey)\b/i], ["Dreamina", /\bdreamina\b/i],
  ["Midjourney", /\b(midjourney|niji ?\d?)\b/i], ["Nano Banana", /\bnano banana\b/i], ["Flux", /\b(?<!in |of )flux\b/i],
  ["Seedream", /\bseedream\b/i], ["GPT Image", /\b(gpt[- ]image|chatgpt images?|dall-?e)\b/i], ["Ideogram", /\bideogram\b/i],
  ["Krea", /\bkrea\b/i], ["Recraft", /\brecraft\b/i], ["Firefly", /\bfirefly\b/i], ["Magnific", /\b(magnific|freepik)\b/i],
  ["Leonardo", /\bleonardo(\.ai| ai)\b/i], ["Stable Diffusion", /\b(stable diffusion|sdxl)\b/i], ["Qwen Image", /\bqwen[- ]?image\b/i],
  ["ComfyUI", /\bcomfy(ui)?\b/i], ["Topaz", /\btopaz\b/i],
  ["Suno", /\bsuno\b/i], ["Udio", /\budio\b/i], ["ElevenLabs", /\beleven ?labs\b/i], ["Lyria", /\b(lyria|musicfx)\b/i], ["Moises", /\bmoises\b/i],
  ["Meshy", /\bmeshy\b/i], ["Tripo", /\btripo\b/i], ["World Labs", /\bworld labs\b/i],
  ["Viggle", /\bviggle\b/i], ["Kaiber", /\bkaiber\b/i], ["Genmo", /\b(genmo|mochi[- ]?1)\b/i], ["Google Flow", /\bgoogle flow\b(?! music)/i], ["Reve", /\b(reve (ai|image|art)|reve\.(art|com))\b/i],
  ["HiDream", /\bhidream\b/i], ["Civitai", /\bcivit ?ai\b/i], ["OpenArt", /\bopenart\b/i], ["Flora", /\b(flora ai|flora\.ai|florafauna|flora fauna)\b/i], ["Figma Weave", /\b(weavy|figma weave)\b/i],
  ["Lovart", /\blovart\b/i], ["Magic Hour", /\b(magichour|magic hour ai)\b/i], ["HeyGen", /\bheygen\b/i], ["Synthesia", /\bsynthesia\b/i], ["Hedra", /\bhedra(\.com| ai| omnia| character| studio| labs)\b/i],
  ["D-ID", /\bd-id\b/i], ["Sync Labs", /\b(sync\.so|sync labs|synclabs)\b/i], ["CapCut", /\bcapcut\b/i], ["Descript", /\bdescript\b/i], ["OpusClip", /\bopus ?clip\b/i],
  ["Canva", /\bcanva\b/i], ["Mureka", /\bmureka\b/i], ["Stable Audio", /\bstable audio\b/i], ["Flow Music", /\b(flow music|producer\.ai|producerai|riffusion)\b/i], ["AIVA", /\baiva\b/i],
  ["Rask", /\brask(\.ai| ai)\b/i], ["Rodin", /\b(hyper3d|rodin (ai|gen-?\d))\b/i],
  ["Soundraw", /\bsoundraw\b/i], ["Beatoven", /\bbeatoven\b/i], ["Mubert", /\bmubert\b/i], ["Loudly", /\bloudly(\.com| ai| music)\b/i], ["Soundful", /\bsoundful\b/i],
  ["Boomy", /\bboomy\b/i], ["ACE-Step", /\bace[- ]?step\b/i], ["YuE", /\b(yue2|yue (music|model|ai))\b/i], ["BandLab", /\bbandlab\b/i], ["LALAL.AI", /\blalal(\.ai)?\b/i],
  ["Fadr", /\bfadr\b/i], ["LANDR", /\blandr\b/i], ["iZotope", /\bizotope\b/i], ["Kits AI", /\bkits(\.ai| ai)\b/i], ["Murf", /\bmurf(\.ai| ai)?\b/i],
  ["Cartesia", /\bcartesia\b/i], ["Hume", /\bhume(\.ai| ai| evi)\b/i], ["Fish Audio", /\bfish ?audio\b/i], ["Resemble AI", /\bresemble(\.ai| ai)\b/i], ["Speechify", /\bspeechify\b/i],
  ["WellSaid", /\b(wellsaid|well said (labs|ai))\b/i], ["Voicemod", /\bvoicemod\b/i], ["Adobe Podcast", /\badobe podcast\b/i],
  ["Ollama", /\bollama\b/i], ["LM Studio", /\blm ?studio\b/i], ["llama.cpp", /\bllama\.cpp\b/i], ["Jan", /\b(jan\.ai|jan ai app|jan app)\b/i], ["Open WebUI", /\bopen ?web ?ui\b/i],
  ["GPT4All", /\bgpt4all\b/i], ["AnythingLLM", /\banything ?llm\b/i], ["Msty", /\bmsty\b/i], ["KoboldCpp", /\bkobold ?(cpp|ai)\b/i], ["llamafile", /\bllamafile\b/i],
  ["vLLM", /\bvllm\b/i], ["MLX", /\bmlx(-lm)?\b/i], ["Unsloth", /\bunsloth\b/i], ["Hugging Face", /\b(hugging ?face|hf\.co)\b/i], ["Pinokio", /\bpinokio\b/i],
  ["WanGP", /\bwan ?2?gp\b/i], ["SwarmUI", /\bswarm ?ui\b/i], ["Forge", /\b(forge (neo|ui|webui)|sd forge|webui forge|stable diffusion forge)\b/i], ["Automatic1111", /\b(automatic ?1111|a1111)\b/i], ["InvokeAI", /\binvoke ?ai\b/i],
  ["Fooocus", /\bfooocus\b/i], ["Gemma", /\bgemma\b/i], ["gpt-oss", /\bgpt[- ]?oss\b/i], ["Phi", /\b(microsoft phi|phi[- ][345](\.\d)?)\b/i], ["Kimi", /\b(kimi|moonshot ai)\b/i],
  ["GLM", /\b(glm[- ]?\d(\.\d)?|zhipu|z\.ai)\b/i], ["OLMo", /\bolmo\b/i], ["Nemotron", /\bnemotron\b/i],
  ["Gemini", /\bgemini\b/i], ["ChatGPT", /\b(chatgpt|openai)\b/i],
  ["Claude", /\b(anthropic|(?<!jean[- ])claude(?! (monet|debussy|shannon|lelouch|makelele|chabrol|rains|van damme)))\b/i],
  ["Copilot", /\bcopilot\b/i], ["Cursor", /\b(cursor (ai|ide|editor|agents?|composer|cli|\d(\.\d+)?)|anysphere)\b/i], ["DeepSeek", /\bdeepseek\b/i],
  ["Llama", /\b(llama[- ]?\d(\.\d)?|meta llama|meta ai)\b/i], ["Grok", /\b(grok[- ]?\d?(\.\d)?|xai)\b/i], ["Mistral", /\bmistral\b/i],
  ["Perplexity", /\bperplexity\b/i], ["Qwen", /\bqwen(?![- ]?image)/i],
];
// chatbots en algemene AI: zo'n tool noemen maakt een bericht nog niet creatief
const GENERAL = new Set(["Gemini", "ChatGPT", "Claude", "Copilot", "Cursor", "DeepSeek", "Llama", "Grok", "Mistral", "Perplexity", "Qwen", "Ollama", "LM Studio", "llama.cpp", "Jan", "Open WebUI", "GPT4All", "AnythingLLM", "Msty", "KoboldCpp", "llamafile", "vLLM", "MLX", "Unsloth", "Hugging Face", "Gemma", "gpt-oss", "Phi", "Kimi", "GLM", "OLMo", "Nemotron"]);
// open models and the apps to run them yourself (the 4th field in public/tools.json): a story about one of them is also under "Open source"
const OPEN = new Set(Object.entries(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "public", "tools.json"), "utf8"))).filter(([, v]) => v[3]).map(([n]) => n));
const openTopic = (i) => { if (!i.topics?.includes("Open source") && [...(i.tools || []), ...(i.mt || [])].some((t) => OPEN.has(t))) i.topics = [...(i.topics || []), "Open source"]; return i; };
// onderwerpen voor All AI news (zoals op de vorige versie van de site)
const TOPICS = [
  // open source and local: open models, open weights, and running AI on your own computer (also: any story about an open tool, see OPEN)
  ["Open source", /\b(open[- ]source|open[- ]weights?|open models?|run(ning)? (it |them |ai |llms? |models? )?locally|local (llms?|ai|models?)|self[- ]host\w*|on[- ]device|offline ai|gguf|quantiz\w*)\b/i],
  ["Code", /\b(cod(e|ing|er)s?|developers?|programm\w*|cursor|copilot|github|claude code|codex|windsurf|replit|lovable|bolt|vibe coding|ide|sdk|api|open[- ]source|python|javascript)\b/i],
  ["Models & Chatbots", /\b(gpt[- ]?\d\w*|chatgpt|claude|gemini|llama|mistral|deepseek|qwen|grok|llms?|language models?|chatbots?|reasoning model|frontier model|opus|sonnet)\b/i],
  ["Agents & Automation", /\b(agents?|agentic|automat\w*|workflows?|mcp|computer use|assistants?)\b/i],
  ["Business & Funding", /\b(funding|raises?|raised|acqui\w+|ipo|valuation|billion|million|invest\w*|startup|revenue|layoffs?|deal|partnership)\b/i],
  ["Research", /\b(paper|research\w*|arxiv|benchmark|study|scientists?|breakthrough|dataset)\b/i],
  ["Hardware & Chips", /\b(nvidia|gpus?|chips?|tpu|data ?cent(er|re)s?|semiconductor|amd|intel|blackwell)\b/i],
  ["Policy & Safety", /\b(regulat\w*|laws?|ai act|safety|copyright|lawsuit|sued|court|policy|ethic\w*|privacy|deepfakes?|government|ban)\b/i],
  ["Robotics", /\b(robot\w*|humanoid|self-driving|autonomous vehicles?|waymo|tesla)\b/i],
  ["Prompts", /\b(prompts?|prompting|prompt engineering)\b/i],
  // AI from Asia and around it: the countries, and the makers of tools like Kling, Seedance, Hailuo, Wan, Qwen and DeepSeek
  ["Asia", /\b(asia\w*|china|chinese|beijing|shanghai|shenzhen|hangzhou|hong kong|taiwan\w*|taipei|tsmc|japan\w*|tokyo|korea\w*|seoul|singapore\w*|india|indian|bengaluru|bangalore|indonesia\w*|vietnam\w*|thailand|thai|malaysia\w*|philippines|filipino|kling|kuaishou|seedance|seedream|dreamina|bytedance|hailuo|minimax|alibaba|qwen|tencent|hunyuan|baidu|ernie|deepseek|moonshot ai|kimi|zhipu|vidu|shengshu|pixverse|sensetime|iflytek|huawei|xiaomi|samsung|naver|kakao|sakana|softbank|rakuten|sarvam)\b/i],
];
const TOOL_CRAFT = {
  Kling: "Video", Seedance: "Video", Veo: "Video", Sora: "Video", Runway: "Video", MAGI: "Video", Luma: "Video", Hailuo: "Video", Wan: "Video",
  Higgsfield: "Video", Pika: "Video", LTX: "Video", Vidu: "Video", PixVerse: "Video", Moonvalley: "Video", Dreamina: "Video", "Meta Muse": "Video", "Gemini Omni": "Video",
  Midjourney: "Image", "Nano Banana": "Image", Flux: "Image", Seedream: "Image", "GPT Image": "Image", Ideogram: "Image", Krea: "Image",
  Recraft: "Image", Firefly: "Image", Magnific: "Image", Leonardo: "Image", "Stable Diffusion": "Image", "Qwen Image": "Image",
  Suno: "Audio & Music", Udio: "Audio & Music", ElevenLabs: "Audio & Music", Lyria: "Audio & Music", Moises: "Audio & Music",
  Meshy: "3D & VFX", Tripo: "3D & VFX", "World Labs": "3D & VFX", Hunyuan: "3D & VFX",
};
// creatief zonder vak of tool: makers, de film- en muziekwereld, rechten
const CREATIVE_HINT = /\b(artists?|musicians?|songwriters?|actors?|voice actors?|animators?|illustrators?|photographers?|filmmakers?|(content|video|youtube|tiktok|music|digital|ugc) creators?|creator economy|hollywood|record labels?|music industry|film industry|creative (industr\w*|work|professionals?|tools?|agenc\w*)|copyright)\b/i;
// news from China, Japan and Korea in its own language (lang in the source list): AI words and crafts in those scripts (no \b there)
const CJK_AI = /(人工智能|大模型|生成式|智能体|多模态|AIGC|具身智能|机器学习|人工知能|生成AI|機械学習|大規模言語モデル|エージェント|인공지능|생성형|에이전트|머신러닝|딥러닝|LLM|ปัญญาประดิษฐ์|เอไอ|แชตบอต|kecerdasan buatan|trí tuệ nhân tạo|mô hình ngôn ngữ|एआई|कृत्रिम बुद्धिमत्ता|人工智慧|生成式AI)/i;
const CJK_CRAFTS = [["Video", /(视频生成|文生视频|图生视频|AI视频|视频模型|動画生成|動画AI|映像生成|영상 생성|동영상 생성|AI 영상|비디오 생성|影片生成|สร้างวิดีโอ|video AI|tạo video)/i],
  ["Image", /(图像生成|文生图|AI绘画|AI画图|生图|画像生成|画像AI|이미지 생성|AI 이미지|그림 생성|圖像生成|生圖|สร้างภาพ|gambar AI|tạo ảnh)/i],
  ["Audio & Music", /(音乐生成|AI音乐|语音合成|音楽生成|AI音楽|音声合成|음악 생성|AI 음악|음성 합성)/i],
  ["3D & VFX", /(3D生成|3D模型|3Dモデル|3D 생성|3D 모델)/i]];
// a date without a time zone ("2026-12-10 11:12:17" or "12/10/2026 10:53:00 PM"): read in the source's own zone (tz in hours)
function zonelessAt(raw, tz) {
  const s = raw.replace(/\s+/g, " ").trim();
  let m = s.match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?$/), p;
  if (m) p = [+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] || 0)];
  else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d\d)(?::(\d\d))? ?(AM|PM)?$/i))) {
    const h = m[7] ? (+m[4] % 12) + (m[7].toUpperCase() === "PM" ? 12 : 0) : +m[4];
    p = [+m[3], +m[1], +m[2], h, +m[5], +(m[6] || 0)];
  }
  return p ? new Date(Date.UTC(p[0], p[1] - 1, p[2], p[3], p[4], p[5]) - tz * 3600e3) : null;
}
const OLANGS = new Set(["zh", "ja", "ko", "th", "id", "vi", "hi"]);
const AI_RE = /\b(ai|a\.i\.|artificial intelligence|kunstmatige intelligentie|machine learning|neural|llms?|gpt\w*|chatgpt|claude|gemini|openai|anthropic|deepmind|generative|genai|copilot|midjourney|runway|stable diffusion|diffusion model|agents?|agentic)\b/i;

const ent = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const decode = (s = "") => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&(\w+);/g, (m, n) => ent[n] ?? m);
const strip = (s = "") => decode(decode(s)).replace(/<(style|script)\b[\s\S]*?<\/\1\s*>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (x, n) => x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i"))?.[1];
const attr = (x, n, a) => x.match(new RegExp(`<${n}\\b[^>]*\\b${a}=["']([^"']+)["']`, "i"))?.[1];
// links in a description are not clickable on the site, so they go: a line that is only a link or a call to one ("join here: …") goes as a whole
const URLS = /(?:https?:\/\/|www\.)\S+/gi;
const noUrl = (s = "") => s.replace(URLS, " ").replace(/\s+/g, " ").trim();
// e-mail addresses of others never go on the site (18 December 2026, Fable's report: YouTube descriptions carry business addresses)
const MAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const noMail = (s = "") => (s.includes("@") ? s.replace(MAIL, " ").replace(/\s+/g, " ").trim() : s);
const ytText = (d = "") => decode(decode(d)).split(/\r?\n/).map((l) => {
  const s = noMail(strip(l)), r = noUrl(s);
  if (r === s) return s;
  return r.replace(/[^\p{L}\p{N}]/gu, "").length < 25 || /[:：→👉⬇]\s*\S{0,2}$/u.test(r) ? "" : r;
}).filter(Boolean).join(" ").slice(0, 280);
const shorten = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s);
const DATE_TITLE = /^((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2},? \d{4}|\d{4}-\d\d-\d\d|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2})$/i;
const VERSION_TITLE = /^(version )?v?\d+(\.\d+)+[\w.\-]*$/i;
// andere schriften (Cyrillisch, Japans, Chinees, Koreaans, Arabisch/Perzisch, Hebreeuws, Hindi, Thai) en veelvoorkomende Franse/Spaanse/Duitse/Italiaanse woordjes
const OTHER_SCRIPT = /[Ѐ-ӿ֐-׿؀-ۿऀ-ॿ฀-๿぀-ヿ一-鿿가-힯]/;
const OTHER_WORDS = /\b(de|le|les|des|pour|une|est|avec|dans|sur|el|los|las|para|una|con|del|da|dos|das|em|não|der|die|und|mit|ist|il|di|che|per|nel)\b/gi;

// makers die zelf om een plek vroegen (music: true, of ingestuurd via /submit/) krijgen een eigen pagina met dezelfde naam als op YouTube: ainevia.com/@<m> (seo.mjs, worker.js)
const makerKey = (handle, name) => (/^\w[\w.-]{2,59}$/.test(handle || "") ? handle : "m-" + crypto.createHash("sha1").update(name).digest("hex").slice(0, 8));   // geen @naam bekend: een vaste code
// "Learn AI video" (/learn-ai-video/): tutorials en tips over AI-video en animatie, alleen van videokanalen en echte tutorialsites (niet uit de nieuwszoekopdrachten)
const isLearn = (kind, crafts) => /^(Tutorials|Tips & prompts)$/.test(kind) && crafts.some((c) => c === "Video" || c === "Animation");
// videokanalen van makers: titels die iets leren zonder het woord tutorial
const TEACH = /\b(getting started|get started|master(ing)?|the new way to|new method|stop (wasting|waiting|using|doing)|why your|cheat code|behind the scenes|bts|breakdown|only needs?|if you don'?t understand|try [\w ]+ in (luma|runway|kling|higgsfield|krea|pika))\b/i

// Chapters that a maker put in the description of a video ("0:00 Intro", "2:15 Upscaling"): the steps under a tutorial in the player.
// Only real chapters (YouTube's own rule: the first at 0:00, at least 3, in order); a step is plain text, never a link. Kept in a small
// file per video (dist/steps/<video>.json), which the page only fetches when someone watches that video.
const CHAPTER = /^\s*[([]?((?:\d{1,2}:)?\d{1,2}:\d{2})[)\]]?\s*[-–—:|.)]?\s*(.+)$/;
function chaptersOf(desc) {
  const out = [];
  for (const line of desc.split(/\r?\n/)) {
    const m = line.match(CHAPTER); if (!m) continue;
    const sec = m[1].split(":").reduce((a, x) => a * 60 + +x, 0), label = strip(m[2].replace(/https?:\/\/\S+/g, "")).replace(/^[-–—:|•·\s]+/, "").slice(0, 100);
    if (!/\p{L}/u.test(label) || (out.length && sec <= out.at(-1)[0])) continue;
    out.push([sec, label]); if (out.length === 40) break;
  }
  return out.length >= 3 && out[0][0] === 0 ? out : null;
}
// tools named in the steps but not in the title (shown with "What you need")
const ctOf = (ch, tools) => TOOLS.filter(([n, re]) => !tools.includes(n) && ch.some(([, l]) => re.test(l))).map(([n]) => n);

// "What is it?" on /submit/: "Music video" is a video with music (21 December 2026, was one choice with short films)
const subCrafts = (c) => c === "Music video" ? ["Video", "Audio & Music"] : [c];
const SUB_OK = (c) => c === "Tutorial" || c === "Music video" || CRAFTS.some(([n]) => n === c);
// hashtags in the title or the whole description say best what a video is (makers are asked for them on /submit/); the first that fits wins
const TAG_CRAFTS = [[/#(?:ai)?(?:official)?music ?videos?\b|#mv\b|#videoclip\b/i, ["Video", "Audio & Music"]], [/#(?:ai)?(?:short ?films?|films?|movies?|shortmovie|webdrama|aidrama)\b/i, ["Video"]], [/#(?:ai)?(?:animation|animated|anime|cartoon)\b/i, ["Animation"]], [/#(?:ai)?(?:3d|vfx)\b/i, ["3D & VFX"]], [/#(?:ai)?(?:music|songs?)\b|#(?:suno|udio)\b/i, ["Audio & Music"]]];
const tagCrafts = (h) => (h && TAG_CRAFTS.find(([re]) => re.test(h))?.[1]) || null;
function parse(xml, source, filter = 0, max = 60, meta = {}) {
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>|<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  const out = [];
  for (const b of blocks.slice(0, max)) {
    let title = strip(tag(b, "title"));
    let link = decode(tag(b, "link") ?? "").trim();
    if (!link || link.startsWith("<")) link = decode(attr(b, "link", "href") ?? "");
    const sub = source.startsWith("NL ") ? tag(b, "description") : null;   // nieuwsbrieven: de ondertitel zegt meer dan het begin van de tekst (vaak reclame)
    const raw = (strip(sub ?? "").length > 20 ? sub : null) ?? tag(b, "content:encoded") ?? tag(b, "description") ?? tag(b, "summary") ?? tag(b, "content") ?? "";
    let text = noUrl(strip(raw)).slice(0, 280);
    const rawDate = strip(tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated") ?? tag(b, "dc:date") ?? "");
    // a date without a time zone (some Korean feeds): the source's own zone (tz in the source list, in hours)
    const date = (Number.isFinite(meta.tz) && zonelessAt(rawDate, meta.tz)) || new Date(rawDate);
    // een datum in de toekomst (ingepland bericht of verkeerde tijdzone) bleef uren bovenaan staan als "1 min ago": pas tonen als het zover is
    if (date - Date.now() > 15 * 60e3) continue;
    let img = decode(attr(b, "media:content", "url") ?? attr(b, "media:thumbnail", "url") ?? (/<enclosure[^>]+image/i.test(b) ? attr(b, "enclosure", "url") : null)
      ?? decode(raw).match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ?? "");
    let src = source, ch = null, ht = "";
    if (source.startsWith("Bing")) {
      src = strip(tag(b, "News:Source")) || src;
      try { link = new URL(link).searchParams.get("url") || link; } catch {}
      const bi = decode(tag(b, "News:Image") ?? ""); if (bi) img = bi.replace(/^http:/, "https:") + "&w=640&h=360&c=14";
    }
    if (source.startsWith("YT ")) { src = source.slice(3) + " · YouTube"; const vid = tag(b, "yt:videoId"); img = vid ? `https://i.ytimg.com/vi/${vid.trim()}/hqdefault.jpg` : img; text = ytText(tag(b, "media:description") ?? ""); ch = chaptersOf(decode(decode(tag(b, "media:description") ?? ""))); ht = (title + " " + decode(decode(tag(b, "media:description") ?? ""))).match(/#[\p{L}\p{N}_]+/gu)?.join(" ") || ""; }
    if (source.startsWith("VM ")) { src = source.slice(3) + " · Vimeo"; ht = (title + " " + strip(decode(raw))).match(/#[\p{L}\p{N}_]+/gu)?.join(" ") || ""; text = ""; if (!/^https:\/\/i\.vimeocdn\.com\/video\//.test(img)) img = ""; link = link.replace(/^https?:\/\/(www\.)?vimeo\.com\//, "https://vimeo.com/"); if (!/^https:\/\/vimeo\.com\/\d{5,12}$/.test(link)) continue; }   // a maker on Vimeo (14 December 2026): its own RSS ("This is ... on Vimeo" is no text)
    if (source.startsWith("BS ")) { src = source.slice(3) + " · Bluesky"; if (!title) { title = shorten(text, 110); text = text.length > 110 ? text : ""; } }
    if (source.startsWith("NL ")) src = source.slice(3);
    if (source.startsWith("DEV ")) src = "DEV Community";
    if (source.startsWith("Medium ")) src = "Medium";
    if (source.endsWith(" releases")) {
      // changelogs hebben vaak alleen een datum of versienummer als titel: dan komt de eerste zin van de tekst erbij
      const name = source.replace(/ releases$/, "");
      title = DATE_TITLE.test(title) && text ? `${name}: ${shorten(text, 90)}` : VERSION_TITLE.test(title) && text ? `${name} ${title}: ${shorten(text, 70)}` : `${name} ${title}`;
    }
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;   // alleen echte webadressen (een javascript:-link zou uitvoerbare code zijn)
    // Bing geeft ook blogposts van note.com en berichten in andere talen: die overslaan (Bing NL is bewust Nederlands)
    if (source.startsWith("Bing") && (/^(note|vc\.ru)$/i.test(src) || OTHER_SCRIPT.test(title + src) || (source === "Bing" && (title.match(OTHER_WORDS) ?? []).length >= 2))) continue;
    // horoscopen ("Gemini Horoscope") komen via de zoekopdracht naar Google Gemini binnen: overslaan
    if (source.startsWith("Bing") && /\b(horoscopes?|zodiac|astrolog\w*|tarot)\b/i.test(title)) continue;
    const hay = meta.music ? text : filter & T ? title : title + " " + text;   // de titel van een liedje zegt niets over het onderwerp
    const tools = TOOLS.filter(([, re]) => re.test(hay)).map(([n]) => n);
    if (meta.tool && !tools.includes(meta.tool)) tools.unshift(meta.tool);
    // moet over AI gaan: het woord AI (of iets vergelijkbaars), of een creatieve AI-tool zoals Kling of Suno
    const ol = OLANGS.has(meta.lang) ? meta.lang : "";
    if ((filter & AI) && !AI_RE.test(hay) && !(ol && CJK_AI.test(hay)) && !tools.some((t) => !GENERAL.has(t))) continue;
    const set = new Set(CRAFTS.filter(([, re]) => re.test(hay)).map(([n]) => n));
    for (const t of tools) if (TOOL_CRAFT[t]) set.add(TOOL_CRAFT[t]);
    if (ol) for (const [n, re] of CJK_CRAFTS) if (re.test(hay)) set.add(n);
    if (!set.size && meta.craft) set.add(meta.craft);
    if (meta.music) { set.clear(); set.add("Audio & Music"); if (CLIP.test(text)) set.add("Video"); }
    const tc = tagCrafts(ht); if (tc) { set.clear(); for (const c of tc) set.add(c); }   // tg: the maker said it with a hashtag, that wins from the type per maker (ty)
    const crafts = CRAFTS.map(([n]) => n).filter((n) => set.has(n));
    // creatief? creatieve bronnen altijd; bij algemene bronnen moet het bericht zelf over creatie gaan (een vak, een creatieve tool, makers)
    const cr = !(filter & GEN) && (!(filter & CR) || crafts.length > 0 || tools.some((t) => !GENERAL.has(t)) || CREATIVE_HINT.test(hay));
    const topics = meta.music ? [] : TOPICS.filter(([, re]) => re.test(hay)).map(([n]) => n);
    if (meta.asia && !topics.includes("Asia")) topics.push("Asia");   // a source from Asia (asia: true in the source list): always under Asia
    if (!meta.music && !topics.includes("Open source") && tools.some((t) => OPEN.has(t))) topics.push("Open source");   // a story about an open model or a local app
    if (source.startsWith("YT ")) topics.push("YouTube");
    else if (source.startsWith("BS ") || source === "Product Hunt" || source === "Hacker News") topics.push("Social");
    else if (source.startsWith("NL ")) topics.push("Newsletters");
    if (source === "Bing NL" || source === "Tweakers" || meta.nl) topics.push("Dutch");
    const kind = source.endsWith(" releases") ? "New models" : meta.music ? "Showcases" : (KINDS.find(([n, re]) => (n !== "Showcases" || source.startsWith("YT ")) && re.test(title)) ?? [source.startsWith("YT ") && !(filter & CR) && TEACH.test(title) ? "Tutorials" : meta.kind ?? "News"])[0];
    if (meta.teach && kind !== "Tutorials") continue;   // the own blog of a tool (teach: true): only its how-to articles; its lists and comparisons are advertising
    out.push({ title, link, text, img: img.startsWith("http") ? img : "", source: src, feed: source, date: isNaN(date) ? null : date.toISOString(), kind, crafts, tools, topics, cr, yt: source.startsWith("YT "), ...(source.startsWith("VM ") && { vm: true }), ...(meta.music && { orig: true, m: makerKey(meta.handle, source) }), ...(cr && (source.startsWith("YT ") || meta.kind === "Tutorials") && isLearn(kind, crafts) && { learn: true }) , ...(ch && { ch, ct: ctOf(ch, tools) }) , ...(ol && { ol }), ...(tc && { tg: true }) });
  }
  // een voorproefje (Short) met dezelfde titel als het hele nummer overslaan
  return meta.music ? out.filter((i) => !isShort(i) || !out.some((o) => !isShort(o) && o.title === i.title)) : out;
}

// Hetzelfde verhaal bij meerdere bronnen ("covered by 9 sources"): titels die binnen 3 dagen vooral dezelfde zeldzame woorden delen
// komen in één groepje. Alleen nieuws, lanceringen en industrie (tutorials over hetzelfde onderwerp zijn geen zelfde verhaal).
// Elk bericht in een groepje krijgt c (groepje) en n (aantal verschillende bronnen).
const STOP = new Set(("the and for with from into onto over about after before this that these those your you our their its are was were been has have had will can new now just how why what when who more most than then here there out off via per not all any one two three its it's get gets got make makes made use uses using say says said could would should may might also into amid after first latest today week year "
  + "ai artificial intelligence model models tool tools launch launches launched release releases released introduces introducing unveils announces update updates "
  + "black friday cyber monday sale sales deal deals save off discount discounts").split(" "));
function cluster(items) {
  for (const it of items) { delete it.c; delete it.n; }
  // YouTube-video's blijven los: dat zijn eigen video's, geen berichtgeving over hetzelfde nieuws
  const pool = items.filter((i) => i.date && !i.yt && ["New models", "News", "Industry"].includes(i.kind));
  const toks = pool.map((i) => new Set((i.title.toLowerCase().replace(/['’]s\b/g, "").match(/[a-z0-9][a-z0-9.+-]*[a-z0-9]/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w))));
  const df = new Map(); for (const t of toks) for (const w of t) df.set(w, (df.get(w) || 0) + 1);
  const idf = (w) => Math.log(pool.length / (df.get(w) || 1));
  const wsum = toks.map((t) => [...t].reduce((s, w) => s + idf(w), 0));
  const time = pool.map((i) => Date.parse(i.date));
  // elk bericht wordt vergeleken met het eerste bericht van elk groepje (niet met de rest), zodat groepjes niet via één gedeeld woord aan elkaar haken
  const seeds = [];   // [index van het eerste bericht, leden]
  for (let a = 0; a < pool.length; a++) {
    let best = null, bestSim = 0;
    for (let s = seeds.length - 1; s >= 0 && time[seeds[s][0]] - time[a] < 72 * 3600e3; s--) {
      const k = seeds[s][0]; if (!wsum[a] || !wsum[k]) continue;
      let shared = 0, n = 0; for (const w of toks[a]) if (toks[k].has(w)) { shared += idf(w); n++; }
      const sim = n >= 2 && shared >= 6 ? shared / Math.min(wsum[a], wsum[k]) : 0;
      if (sim > bestSim) { best = seeds[s]; bestSim = sim; }
    }
    if (best && bestSim >= 0.45) best[1].push(pool[a]); else seeds.push([a, [pool[a]]]);
  }
  let id = 0;
  for (const [, g] of seeds) {
    const n = new Set(g.map((it) => it.source)).size;
    if (n < 2) continue;
    const c = "s" + id++;
    for (const it of g) { it.c = c; it.n = n; }
  }
}

// de grootste verhalen van vandaag: meeste bronnen eerst, lanceringen tellen extra, nieuwer gaat voor; één bericht per groepje
function topStories(items, creative) {
  const now = Date.now();
  const score = (i) => (i.n || 1) * 2 + (i.kind === "New models" ? 3 : 0) + (i.img ? 1 : 0) - (now - Date.parse(i.date)) / 3600e3 / 12;
  for (const hours of [24, 36, 72]) {
    const pool = items.filter((i) => i.date && now - Date.parse(i.date) < hours * 3600e3 && (!creative || i.cr) && ["New models", "News", "Industry"].includes(i.kind));
    const seen = new Set(), out = [];
    for (const i of pool.sort((a, b) => score(b) - score(a))) { const k = i.c || i.link; if (seen.has(k)) continue; seen.add(k); out.push(i); if (out.length === 10) break; }
    if (out.length >= 6 || hours === 72) return out;
  }
}
const compact = ({ title, link, source, date, kind, crafts, tools, topics, cr, img, n, c, text }) => ({ title, link, source, date, kind, crafts, tools, topics, cr, img, n, c, text: shorten(text || "", 200) });
// klein bestand voor de dagelijkse briefing (de Worker mag niet het hele nieuwsbestand lezen: te veel rekenwerk op het gratis plan)
const todayFile = () => ({ updated: cache.updated, creative: topStories(cache.items, true).map(compact), all: topStories(cache.items, false).map(compact) });
// klein bestand voor de meldingen: lanceringen van de laatste 3 dagen
const launchesFile = () => ({ updated: cache.updated, items: cache.items.filter((i) => i.kind === "New models" && i.date && Date.now() - Date.parse(i.date) < 72 * 3600e3).map(compact) });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const UA ="Mozilla/5.0 (ai-news-reader/1.0)";   // eerlijke naam, geen browser nadoen
async function get(url, extra = {}) {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml, */*", ...extra }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.text();
}

// Hugging Face: new open models that are trending (their public list, no key; robots.txt allows it). Only originals of the last 60 days:
// no quantized copies, adapters, merges or "uncensored" versions, no finetunes of someone else's model (unless a creative one with 300+ likes).
// Creative kinds (image, video, audio, 3D) go under Creative in their craft; the rest (language, vision, speech-to-text ...) only under AI News.
const HF_KIND = { "text-to-image": ["image", "Image"], "image-to-image": ["image", "Image"], "image-text-to-image": ["image", "Image"],
  "text-to-video": ["video", "Video"], "image-to-video": ["video", "Video"], "image-text-to-video": ["video", "Video"], "video-to-video": ["video", "Video"],
  "text-to-speech": ["voice", "Audio & Music"], "text-to-audio": ["audio", "Audio & Music"], "audio-to-audio": ["audio", "Audio & Music"],
  "text-to-3d": ["3D", "3D & VFX"], "image-to-3d": ["3D", "3D & VFX"],
  "text-generation": ["language"], "image-text-to-text": ["vision-language"], "any-to-any": ["multimodal"], "automatic-speech-recognition": ["speech recognition"] };
const HF_COPY = /gguf|gptq|awq|exl\d|mlx|fp8|int[48]|nf4|bnb|quant|uncensored|abliterat|obliterat|heretic|unbound|lora|merge|-oq\d|dflash/i;
async function hfTrending() {
  const list = JSON.parse(await get("https://huggingface.co/api/models?sort=trendingScore&limit=100")), out = [], names = new Set();
  const x = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  for (const m of Array.isArray(list) ? list : []) {
    const id = String(m.id || ""), [org, name] = id.split("/"), tags = Array.isArray(m.tags) ? m.tags : [], made = Date.parse(m.createdAt);
    if (!org || !name || !/^[\w.-]+$/.test(org + name) || HF_COPY.test(id) || !(Date.now() - made < 60 * 864e5)) continue;
    if (tags.some((t) => /^base_model:(quantized|adapter|merge):/.test(t))) continue;
    const [what, craft] = HF_KIND[m.pipeline_tag] || ["AI"], likes = Number(m.likes) || 0;
    const other = tags.filter((t) => t.startsWith("base_model:finetune:")).some((t) => t.split(":")[2].split("/")[0] !== org);
    if (other && !(craft && likes >= 300)) continue;
    const key = name.toLowerCase().replace(/-(comfy|diffusers|base)$/, "");   // the same model packed for ComfyUI or as a base: once
    if (names.has(key)) continue; names.add(key);
    const xml = `<item><title>${x(`${name}: new open ${what} model by ${org}`)}</title><link>https://huggingface.co/${x(id)}</link><description>${x(`Trending on Hugging Face with ${likes} likes. Open weights: you can download it and run it yourself.`)}</description><pubDate>${new Date(made).toUTCString()}</pubDate></item>`;
    for (const it of parse(xml, "Hugging Face trending", craft ? 0 : GEN, 1, { craft })) {
      it.source = "Hugging Face"; it.kind = "New models";
      if (craft && !it.crafts.includes(craft)) it.crafts.unshift(craft);
      if (!it.topics.includes("Open source")) it.topics.push("Open source");
      out.push(it);
    }
  }
  return out;
}

// een goedgekeurde maker: zijn hele kanaal komt erbij (de nieuwste video's uit de feed van YouTube), niet alleen de ingestuurde video.
// De kanaalcode (UC...) komt van de Worker (/api/chan, met APPROVED_KEY), die hem via de officiële YouTube API opzoekt; onthouden in cache.json, dus één keer per maker (28 december 2026).
const CHAN_MAX = 2000, CHAN_PAR = 4, CHAN_ID = /^UC[\w-]{22}$/, PL_ID = /^PL[\w-]{10,64}$/, VM_HANDLE = /^vimeo\.([a-z0-9_]{2,50})$/, VM_SC = /^sc:\d{3,12}$/, VM_VID = /^vm:\d{5,12}$/;
const CHANCODE = process.env.CHANCODE || "https://ainevia.com/api/chan";
// chAt (cache.json): when a code was last confirmed. After 27 days it is asked again (YouTube: refresh or delete API data within 30 days); codes from before get a random age, so they are not all asked in one build
const DAY27 = 27 * 864e5, DAY30 = 30 * 864e5;
let CH_AT = null;
async function channelOf(handle, chans, vid = "") {
  CH_AT ??= { ...(cache?.chAt || {}) };
  const now = Date.now(), old = CHAN_ID.test(chans[handle] || "") ? chans[handle] : "";
  if (old && !(CH_AT[handle] > 0)) CH_AT[handle] = now - Math.floor(Math.random() * DAY27);
  if (old && now - CH_AT[handle] < DAY27) return old;
  try {
    const id = await askChan(handle, vid, old);
    if (CHAN_ID.test(id)) { CH_AT[handle] = now; return (chans[handle] = id); }
  } catch (e) { if (old && now - CH_AT[handle] < DAY30) return old; delete chans[handle]; throw e; }   // YouTube does not answer: the code stays until day 30
  delete chans[handle]; delete CH_AT[handle];
  throw new Error("no channel id");
}
async function askChan(handle, vid, old) {
  if (!process.env.APPROVED_KEY) throw new Error("no APPROVED_KEY");
  const r = await fetch(CHANCODE + "?h=" + encodeURIComponent(handle) + "&v=" + encodeURIComponent(vid) + (old ? "&c=" + old : ""), { headers: { "User-Agent": UA, "x-approved-key": process.env.APPROVED_KEY }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return String((await r.json())?.id || "");
}
// "Made with": the AI tools a maker ticked on /submit/ (worker.js), per maker (handle); only names the site knows
function makerTools(list) {
  const m = new Map();
  for (const i of list) { const k = String(i.handle || "").toLowerCase(), t = String(i.tools || "").split(",").filter((n) => TOOLS.some(([x]) => x === n)); if (k && t.length) m.set(k, [...new Set([...(m.get(k) || []), ...t])].slice(0, 8)); }
  return m;
}
// links that a whole channel feed (or Vimeo profile) gave this build: those videos are public right now, so buildArchive does not have to ask YouTube about them.
// Not for playlists (a list can hold private videos) and not for what was kept from the last build
const FEED_NOW = new Set();
async function channels(list, chans) {
  const mts = makerTools(list);
  // per maker: the whole channel (an approved row without a playlist), or every playlist Rodney approved (one maker, several playlists: 14 December 2026)
  const by = new Map(), isPl = (i) => PL_ID.test(i.pl || "") || VM_SC.test(i.pl || "");
  for (const i of list) if (/^\w[\w.-]{2,59}$/.test(i.handle || "")) (by.get(i.handle) || by.set(i.handle, []).get(i.handle)).push(i);
  for (const h of Object.keys(chans)) if (by.size && !(by.get(h) || []).some((i) => !isPl(i))) { delete chans[h]; if (CH_AT) delete CH_AT[h]; }   // a maker who left the site, or only has playlists: no code to keep
  const out = [], have = new Set(), todo = [...by].slice(0, CHAN_MAX);
  // CHAN_PAR makers at a time (18 December 2026, from Fable's report: one by one, a few hundred makers no longer fit in the 10 minutes a build may take)
  const one = async ([handle, rows]) => {
    const whole = rows.find((i) => !isPl(i));
    for (const i of whole ? [whole] : rows.filter((r, n) => rows.findIndex((x) => x.pl === r.pl) === n).slice(0, 20)) try {   // at most 20 playlists of one maker (was 8 until 23 December 2026)
      // a playlist: only that list (the maker's AI work), otherwise the whole channel. On Vimeo: a showcase, otherwise the whole profile (its own RSS)
      const vmu = handle.match(VM_HANDLE)?.[1];
      const xml = await get(vmu ? (VM_SC.test(i.pl || "") ? "https://vimeo.com/album/" + i.pl.slice(3) + "/rss" : "https://vimeo.com/" + vmu + "/videos/rss")
        : "https://www.youtube.com/feeds/videos.xml?" + (PL_ID.test(i.pl || "") ? "playlist_id=" + i.pl : "channel_id=" + (await channelOf(handle, chans, i.vid))));
      const tut = i.craft === "Tutorial", src = (vmu ? "VM " : "YT ") + String(i.author).slice(0, 100);
      out.push(...parse(xml, src, 0, 15, {}).map((x) => {
        const crafts = x.crafts.length ? x.crafts : tut ? [] : subCrafts(i.craft), kind = tut || /^(Tutorials|Tips & prompts)$/.test(x.kind) ? (tut && x.kind !== "Tips & prompts" ? "Tutorials" : x.kind) : "Showcases";
        const mt = mts.get(handle.toLowerCase());
        return { ...x, feed: "Submitted", kind, crafts, cr: true, orig: true, m: makerKey(handle, String(i.author)), learn: undefined, ...(isLearn(kind, crafts) && { learn: true }), ...(mt && { mt }) };
      }).map(openTopic).filter((x) => { if (whole) FEED_NOW.add(x.link); return !have.has(x.link) && have.add(x.link); }));
      await wait(400);
    } catch {
      // the feed did not answer (YouTube or Vimeo down): this maker keeps the work of the last build, so the Community never empties (21 December 2026)
      const mk = makerKey(handle, String(i.author));
      out.push(...(cache?.items || []).filter((x) => x.feed === "Submitted" && x.m === mk && x.link && !have.has(x.link) && have.add(x.link)).map((x) => ({ ...x, tools: [...(x.tools || [])], crafts: [...(x.crafts || [])], topics: [...(x.topics || [])] })));
    }
  };
  let next = 0; await Promise.all(Array.from({ length: CHAN_PAR }, async () => { while (next < todo.length) await one(todo[next++]); }));
  return out;
}
// werk dat makers zelf insturen (/submit/) en dat Rodney heeft goedgekeurd (worker.js, "Submit your AI work"): Showcases of Tutorials, en altijd Community; titels worden vertaald (sinds 14 december 2026)
const SUBMITTED = process.env.SUBMITTED || "https://ainevia.com/api/approved";
// read once per build (the build and the archive use the same list). A list that suddenly shrinks a lot (more than 20% and more than 3 makers fewer) counts as unreadable
// for at most 4 rounds (an hour): a fault in the worker must never wipe makers from the site, while a real clean-up by Rodney goes through after that hour (18 December 2026, Fable's report)
let APPROVED = null, APPROVED_ERR = null, MK_N = null, MK_LOW = null;
async function approved() {
  if (APPROVED) return APPROVED; if (APPROVED_ERR) throw APPROVED_ERR;
  try {
    // the list is only for the build: the secret APPROVED_KEY (GitHub secret, the same as the Worker secret) goes along; never in a log
    const text = await get(SUBMITTED, process.env.APPROVED_KEY ? { "x-approved-key": process.env.APPROVED_KEY } : {}), j = JSON.parse(text);
    if (!Array.isArray(j?.items)) throw new Error("makerslijst zonder items");
    const n = new Set(j.items.map((i) => makerKey(i.handle, String(i.author)))).size, was = +cache?.mkN || 0, low = +cache?.mkLow || 0;
    if (was >= 10 && n < was * 0.8 && was - n > 3 && low < 4) { MK_LOW = low + 1; throw new Error(`makerslijst ineens van ${was} naar ${n} makers; deze ronde blijft de vorige lijst staan (${low + 1} van 4)`); }
    MK_N = n; MK_LOW = 0; return (APPROVED = { text, j });
  } catch (e) { APPROVED_ERR = e; throw e; }
}
function submitted(text) {
  const list = JSON.parse(text).items, mts = makerTools(list);
  const vm = (i) => VM_VID.test(i.vid);   // a Vimeo video (vm:<number>), with the picture kept when it was sent in
  return list.filter((i) => (/^[\w-]{11}$/.test(i.vid) || vm(i)) && i.title && i.author && SUB_OK(i.craft) && i.done > 0).map((i) => ({ ...i, kind: i.craft === "Tutorial" ? "Tutorials" : "Showcases", crafts: i.craft === "Tutorial" ? CRAFTS.filter(([, re]) => re.test(i.title)).map(([n]) => n) : subCrafts(i.craft) })).map((i) => ({
    title: String(i.title).slice(0, 200), link: vm(i) ? "https://vimeo.com/" + i.vid.slice(3) : "https://www.youtube.com/watch?v=" + i.vid, text: "", img: vm(i) ? (/^https:\/\/i\.vimeocdn\.com\/video\/[\w.?=&%-]{5,300}$/.test(i.img || "") ? i.img : "") : `https://i.ytimg.com/vi/${i.vid}/hqdefault.jpg`, source: String(i.author).slice(0, 100) + (vm(i) ? " · Vimeo" : " · YouTube"), feed: "Submitted",
    date: new Date(i.done).toISOString(), kind: i.kind, crafts: i.crafts, tools: TOOLS.filter(([, re]) => re.test(i.title)).map(([n]) => n), topics: vm(i) ? [] : ["YouTube"], cr: true, ...(vm(i) ? { vm: true } : { yt: true }), orig: true, m: makerKey(i.handle, String(i.author)), ...(isLearn(i.kind, i.crafts) && { learn: true }), ...(mts.get(String(i.handle || "").toLowerCase()) && { mt: mts.get(String(i.handle || "").toLowerCase()) }) })).map(openTopic);
}

const CACHE_FILE = path.join(ROOT, "cache.json");
let cache = null, cacheAt = 0, busy = null, chanIds = null;
try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")); cacheAt = Date.parse(cache.updated); } catch {}
// makers die de wachter tijdelijk opzij zette (worker.js, watch:hold): hun werk staat niet op de site tot Rodney ze terugzet. Is /api/approved niet te lezen, dan blijft de vorige lijst gelden
let HOLD = new Set(Array.isArray(cache?.hold) ? cache.hold : []);
const held = (i) => !!i?.m && HOLD.has(String(i.m).toLowerCase());
// the type Rodney chose per maker on the review page (22 December 2026, worker.js mtype): ty on their videos for "Browse by type"; a hashtag in the video itself (tg) wins.
// When /api/approved cannot be read, the previous choices stay (cache.json mty)
const TY_OK = new Set(["sf", "an", "mv", "mu"]);
let MTY = cache?.mty && typeof cache.mty === "object" ? cache.mty : {};
// per video (24 December 2026): visitors said "Not right?" and Rodney chose the type of that one video (vtypes); it goes before the type of the maker. Kept in cache.json (vty), not in news.json
const vtOk = (o) => (o && typeof o === "object" && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([k, v]) => /^(?:[\w-]{11}|vm:\d{5,12})$/.test(k) && TY_OK.has(v))) : {});
let VTY = vtOk(cache?.vty);
const setTy = (i) => { const t = i?.m && !i.tg ? VTY[i.id || slim(i)?.id] || MTY[String(i.m).toLowerCase()] : ""; if (TY_OK.has(t)) i.ty = t; else delete i.ty; return i; };
// music genres (24 December 2026, Rodney: he looks at every submission anyway, so he can choose the genre there). gn on music work, at most 2: what the title says wins,
// otherwise what Rodney chose for the maker (genres in /api/approved, kept in cache.json mgn, not in news.json). Strict words only: "house", "rock" or "soul" alone say little in a song title
const GENRES = [
  ["pop", /\b(?:synth|electro|dark|indie|dream|k|j|city|dance|art|hyper|euro|power|bedroom|latin)[ -]?pop\b|\bpop[ -](?:song|music|ballad|anthem|rock|punk|hit)s?\b|#\w*pop\b/i],
  ["rock", /\b(?:hard|indie|alt(?:ernative)?|punk|folk|blues|classic|pop|soft|prog(?:ressive)?|gothic|southern|post|psychedelic|garage|arena|glam|dark)[ -]?rock\b|\brock(?: ?(?:&|n|and|'n'?) ?roll|[ -](?:song|music|ballad|anthem|opera|band)s?)\b|#\w*rock\b|\b(?:heavy|death|symphonic|power|nu|folk|black|gothic|doom|melodic|industrial|epic)[ -]metal\b|\bmetal[ -](?:song|music|cover|ballad)\b|\bmetalcore\b|#\w*metal\b|\bpunk\b|\bgrunge\b/i],
  ["hip", /\bhip[ -]?hop\b|\brap\b|\brapper\b|\btrap[ -](?:beat|music|soul)s?\b|#(?:trap|drill|rap)\w*|\bboom[ -]?bap\b|\br ?(?:&|n|and) ?b\b|\brnb\b|\bneo[ -]?soul\b|\bsoul music\b/i],
  ["ele", /\bedm\b|\btechno\b|\btrance\b|\belectronic(?:a)?\b|\b(?:deep|acid|tech|afro|melodic|progressive|slap|bass|tropical|future|organic|funky) ?house\b|\bhouse music\b|\bsynth ?wave\b|\bretro ?wave\b|\bdark ?wave\b|\bd(?:n|rum ?(?:&|n|and) ?)b(?:ass)?\b|\bdubstep\b|\bphonk\b|\bdisco\b|\beurodance\b|\bhardstyle\b|\buk garage\b|\bfuture bass\b|\belectro\b|\brave\b|#(?:house|techno|trance|electronic)\w*/i],
  ["jaz", /\bjazz\w*\b|\bblues\b|\bbossa ?nova\b|\bswing music\b|\belectro ?swing\b|\bbig band\b|\bgospel\b|\bfunk\b|#\w*(?:jazz|blues)\b/i],
  ["lof", /\blo-?fi\b|\bchill(?:out|hop|wave)\b|\bchill (?:music|beats?|vibes?|mix)\b|\bambient\b|\b(?:sleep|relax(?:ing|ation)?|meditation|study|calm(?:ing)?|focus|healing|spa) (?:music|sounds?|beats?|mix)\b|#(?:lofi|ambient|chill|relaxing)\w*/i],
  ["cla", /\bclassical\b|\borchestra\w*\b|\bsymphon(?:y|ic)\b|\b(?:cinematic|epic|film|trailer) (?:music|score|soundtrack|orchestra\w*)\b|\bneo-?classical\b|\b(?:solo |peaceful |sad )?piano (?:music|solo|instrumental|piece|version)\b|\bopera\b|#(?:classical|orchestral|epicmusic|cinematicmusic|piano)\w*/i],
  ["fol", /\bfolk\b(?![ -]?metal)|\b(?:dark|outlaw|modern|classic|alt|texas|gothic) country\b|\bcountry (?:song|music|ballad|rock|pop|blues|love)s?\b|\bamericana\b|\bbluegrass\b|\bsinger[ -]songwriter\b|\bacoustic (?:song|ballad|music|folk)\b|#(?:country|folk|americana)\w*/i],
  ["wor", /\breggae(?:ton)?\b|\bdancehall\b|\bdub reggae\b|\bska\b|\bafro ?(?:beats?|pop|fusion)\b|\bamapiano\b|\bsalsa\b|\bbachata\b|\bcumbia\b|\bmerengue\b|\bsamba\b|\bflamenco\b|\bfado\b|\blatin (?:music|pop|jazz|trap)\b|\bsufi\b|\bqawwali\b|\bbollywood\b|\bbhangra\b|\bceltic\b|\bworld music\b|\bethnic\b|\b(?:arabic|oriental|turkish|persian|indian|african|balkan|hawaiian) (?:music|song|folk|melod\w+)\b|\btürkü\b|\bilahi\b|\bcorridos?\b|\bmariachi\b|#(?:reggae|afrobeat|sufi|latin)\w*/i]];
const GN_OK = new Set(GENRES.map(([k]) => k)), gnOk = (o) => (o && typeof o === "object" && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[\w.-]{1,100}$/.test(k) && Array.isArray(v)).map(([k, v]) => [k.toLowerCase(), v.filter((x) => GN_OK.has(x)).slice(0, 2)])) : {});
let MGN = gnOk(cache?.mgn);
const isMusic = (i) => (i.crafts || []).includes("Audio & Music") || i.ty === "mu" || i.ty === "mv" || /\bmusic ?video\b/i.test(i.title || "");
const genresIn = (t) => GENRES.filter(([, re]) => re.test(t)).map(([k]) => k);
// makers with a link to their own channel on their page (29 December 2026: only who asked for it, Rodney switches it on; links in /api/approved, kept in cache.json chl, not in news.json): yl on their work
const chlOk = (l) => (Array.isArray(l) ? l.filter((m) => typeof m === "string" && /^[\w.-]{1,100}$/.test(m)).map((m) => m.toLowerCase()) : []);
let CHL = new Set(chlOk(cache?.chl));
const setYl = (i) => { if (i?.m && CHL.has(String(i.m).toLowerCase())) i.yl = 1; else delete i.yl; return i; };
const setGn = (i) => { delete i.gn; if (!i?.m || !isMusic(i)) return i; const t = genresIn(i.title || "").slice(0, 2), l = t.length ? t : MGN[String(i.m).toLowerCase()] || []; if (l.length) i.gn = l; return i; };
// for the review page (dist/genres.json): every maker with music, how many works, and a proposal from their own titles and texts (the genre they name most, and a second one when it is named at least 40% as often)
function genreGuess(items) {
  const by = new Map(), had = new Set();
  for (const i of items) {
    if (!i.m || !isMusic(i)) continue; const id = i.id || slim(i)?.id || i.link; if (had.has(id)) continue; had.add(id);
    const k = String(i.m).toLowerCase(), r = by.get(k) || by.set(k, { n: 0, c: {} }).get(k); r.n++;
    for (const x of genresIn((i.title || "") + " " + (i.text || ""))) r.c[x] = (r.c[x] || 0) + 1;
  }
  return Object.fromEntries([...by].map(([k, r]) => { const s = Object.entries(r.c).sort((a, b) => b[1] - a[1]); return [k, { n: r.n, g: s.slice(0, 2).filter(([, n]) => n >= s[0][1] * 0.4).map(([x]) => x) }]; }));
}
// the video archive of the previous build (archive.mjs) rides along in cache.json; it never goes into news.json
const OLD_ARCH = Array.isArray(cache?.arch) ? { at: cache.archAt || "", items: cache.arch } : null;
if (cache) { delete cache.arch; delete cache.archAt; }
const OLD_PLS = cache?.pls && typeof cache.pls === "object" && !Array.isArray(cache.pls) ? cache.pls : {};   // the video codes of makers' playlists (plVideos), asked every 6 hours
const lastOf = (name) => {
  const src = name.startsWith("YT ") ? name.slice(3) + " · YouTube" : name.startsWith("VM ") ? name.slice(3) + " · Vimeo" : "";
  return src ? (cache?.items || []).filter((i) => i.source === src && !i.m && i.feed !== "Submitted").map((i) => ({ ...i, tools: [...(i.tools || [])], crafts: [...(i.crafts || [])], topics: [...(i.topics || [])] })) : [];
};
async function load() {
  const t0 = Date.now(), status = []; APPROVED = APPROVED_ERR = MK_N = MK_LOW = null;
  // per site na elkaar (anders krijg je "te veel verzoeken"), verschillende sites tegelijk
  const one = async ([name, url, filter, max, meta]) => {
    for (let tries = 0; ; tries++) {
      try { const items = parse(await get(url), name, filter, max, meta); status.push({ name, ok: true, n: items.length }); return items; }
      catch (e) {
        if (tries < 2 && /429|abort|timeout/i.test(String(e.message))) { await wait(3000 * (tries + 1)); continue; }
        // YouTube or Vimeo down for a while (21 December 2026: YouTube's feeds gave 503 to everyone and 130 sources fell away, half the site went empty):
        // the items of the last build stay for that source, until the feed answers again. Health still counts it as failed
        status.push({ name, ok: false, error: String(e.message || e) }); return lastOf(name);
      }
    }
  };
  const hosts = Map.groupBy(FEEDS, (f) => new URL(f[1]).host);
  const res = (await Promise.all([...hosts.values()].map(async (list) => {
    const out = []; for (const f of list) { out.push(await one(f)); if (list.length > 1) await wait(700); } return out.flat();
  })));
  // lukt het ophalen niet, dan blijft de vorige lijst staan; een video die al via zijn kanaal binnenkomt, komt er niet nog een keer bij
  const news = res.flat(), vid = (i) => i.link.slice(-11), have = new Set(news.filter((i) => i.yt).map(vid));
  try { const hf = await hfTrending(); news.push(...hf); status.push({ name: "Hugging Face trending", ok: true, n: hf.length }); }
  catch (e) { status.push({ name: "Hugging Face trending", ok: false, error: String(e.message || e) }); }   // een gewone video en een Short eindigen allebei op de videocode
  try {
    const { text } = await approved(), own = submitted(text), chans = { ...(cache?.chans || {}) }, hj = JSON.parse(text);
    if (Array.isArray(hj.hold)) HOLD = new Set(hj.hold.map((h) => String(h).toLowerCase()));
    if (hj.types && typeof hj.types === "object" && !Array.isArray(hj.types)) MTY = Object.fromEntries(Object.entries(hj.types).filter(([k, v]) => /^[\w.-]{1,100}$/.test(k) && TY_OK.has(v)).map(([k, v]) => [k.toLowerCase(), v]));
    if (hj.vtypes) VTY = vtOk(hj.vtypes);
    if (hj.genres) MGN = gnOk(hj.genres);
    if (Array.isArray(hj.links)) CHL = new Set(chlOk(hj.links));
    const fromCh = (await channels(JSON.parse(text).items, chans)).filter((i) => !have.has(vid(i)));
    for (const i of fromCh) have.add(vid(i));
    news.push(...fromCh, ...own.filter((i) => !have.has(vid(i))));
    // wanneer een maker voor het EERST is goedgekeurd (mj; een extra afspeellijst maakt niemand opnieuw nieuw, 26 december 2026): de eerste 3 dagen een vaste plek in de hoofdblokken van de Community, ook als hun video's ouder zijn (paintComHero)
    const joined = new Map();
    for (const i of JSON.parse(text).items) if (i.done > 0 && i.author) { const k = makerKey(i.handle, String(i.author)).toLowerCase(); joined.set(k, Math.min(joined.get(k) || Infinity, i.done)); }
    for (const i of news) if (i.m && joined.has(i.m.toLowerCase())) i.mj = new Date(joined.get(i.m.toLowerCase())).toISOString();
    for (const i of news) if (i.m) setYl(setGn(setTy(i)));
    status.push({ name: "Submitted by makers", ok: true, n: own.length + fromCh.length }); chanIds = chans;
  }
  catch (e) { status.push({ name: "Submitted by makers", ok: false, error: String(e.message || e) }); news.push(...(cache?.items || []).filter((i) => i.feed === "Submitted" && !have.has(vid(i)))); }
  const seen = new Map();
  for (const it of news) {
    // letters uit elk schrift tellen mee (anders zijn alle Koreaanse titels "hetzelfde bericht")
    const k = it.feed === "Submitted" ? it.link : it.title.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 70) || it.link, old = seen.get(k);
    if (!old) seen.set(k, it);
    else {
      if (!old.img && it.img) old.img = it.img; if (!old.text && it.text) old.text = it.text; if (!old.ch && it.ch) { old.ch = it.ch; old.ct = it.ct; }
      for (const t of it.tools) if (!old.tools.includes(t)) old.tools.push(t);
      for (const c of it.crafts) if (!old.crafts.includes(c)) old.crafts.push(c);
      for (const t of it.topics) if (!old.topics.includes(t)) old.topics.push(t);
      old.cr ||= it.cr;
    }
  }
  const items = [...seen.values()];
  for (const it of items) if (it.text) it.text = noMail(it.text);
  for (const it of items) if (!it.img && imgs[it.link]) it.img = imgs[it.link];
  items.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  cluster(items);
  if (items.length < 50 && cache) return cache;   // mislukte ronde: oude houden
  cache = { updated: new Date().toISOString(), ms: Date.now() - t0, count: items.length, items, status, chans: chanIds || cache?.chans || {}, chAt: CH_AT || cache?.chAt || {}, mty: MTY, vty: VTY, mgn: MGN, chl: [...CHL], mkN: MK_N ?? cache?.mkN ?? 0, mkLow: MK_LOW ?? cache?.mkLow ?? 0, vl: cache?.vl || {} }; cacheAt = Date.now();
  console.log(`${items.length} berichten uit ${status.filter((s) => s.ok).length}/${FEEDS.length} bronnen (${cache.ms} ms)`);
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
  return cache;
}
const IMG_FILE = path.join(ROOT, "images.json");
let imgs = {}; try { imgs = JSON.parse(fs.readFileSync(IMG_FILE, "utf8")); } catch {}
async function fillImages() {
  const todo = cache.items.filter((i) => !i.img && !(i.link in imgs)).slice(0, 400);
  let k = 0;
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (k < todo.length) {
      const it = todo[k++];
      try {
        const r = await fetch(it.link, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(6000) });
        const html = (await r.text()).slice(0, 300000);
        const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)(?::src)?["'][^>]*content=["']([^"']+)/i) ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)/i);
        imgs[it.link] = m ? new URL(decode(m[1]), it.link).href : "";
      } catch { imgs[it.link] = ""; }
      if (imgs[it.link]) it.img = imgs[it.link];
    }
  }));
  fs.writeFileSync(IMG_FILE, JSON.stringify(imgs)); fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
  console.log(`plaatjes gezocht voor ${todo.length} berichten`);
}
const refresh = () => (busy ??= load().then(fillImages).catch((e) => console.error(e)).finally(() => (busy = null)));
// direct antwoorden met wat er al is; is het ouder dan 15 min, dan op de achtergrond verversen
const news = (force) => { if (force || Date.now() - cacheAt > CACHE_MIN * 60e3) refresh(); return cache ?? busy; };

// versie van de pagina-code: staat in de pagina en in news.json. Laat een browser nog een oude kopie van de pagina zien,
// dan ziet de pagina het verschil en laadt zichzelf één keer opnieuw.
// (de vertalingen van de menu's, public/ui-*.json, en de tool-uitleg, public/tools.json, tellen mee: verandert er een woord, dan haalt de browser het nieuwe op)
const pageVersion = () => { const h = crypto.createHash("sha1").update(fs.readFileSync(path.join(ROOT, "index.html")));
  for (const f of fs.readdirSync(path.join(ROOT, "public")).filter((f) => /^(ui-[\w-]+|tools|updates)\.json$/.test(f)).sort()) h.update(fs.readFileSync(path.join(ROOT, "public", f)));
  return h.digest("hex").slice(0, 10); };
// de eerste 16 creatieve berichten en de eerste 16 van alles zitten al in de pagina, zodat die meteen iets laat zien;
// de tool-uitleg (public/tools.json) gaat er ook in, die gebruikt de server ook voor de eenvoudige samenvatting
// every word of the site must be in every language: each public/ui-<language>.json needs every English text (EN in index.html)
// and every text a page asks for (data-i, data-ih, data-ia, data-it, data-ip, and the words that data-ik points to).
// Is one missing, the build stops, so nothing goes live half in English.
// Favorites may never get lost through an update (Rodney's wish, 14 December 2026). The build stops when index.html no longer keeps them under "favs",
// or when its merge rule (mergeFavs) drops or changes a saved favorite: old ones, ones with few fields, ones saved long ago.
const favCheck = (html) => {
  for (const need of ['localStorage.getItem("favs")', 'localStorage.setItem("favs", JSON.stringify(favAll))', 'localStorage.setItem("favsBak"'])
    if (!html.includes(need)) throw new Error("favorites check: index.html no longer has " + need);
  const grab = (start, end) => { const a = html.indexOf(start); if (a < 0) throw new Error("favorites check: " + start + " not found"); return html.slice(a, html.indexOf(end, a) + end.length); };
  const merge = new Function(grab("const stamp =", ";\n") + grab("function mergeFavs(", "\n}\n") + "return mergeFavs;")();
  const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
  const saved = [
    { link: "https://www.youtube.com/watch?v=aaaaaaaaaaa", title: "New one", text: "t", img: "https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg", source: "Maker · YouTube", feed: "x", date: day(1), kind: "Showcases", crafts: ["Video"], tools: ["Kling"], topics: [], cr: 1, yt: 1, saved: day(1) },
    { link: "https://example.com/an-old-story", title: "Old format, few fields", source: "Blog", saved: day(200) },
    { link: "http://example.org/saved-long-ago", title: "Saved more than a year ago", saved: day(800) },
  ];
  const out = merge([], [...saved, { link: "https://example.com/taken-out", title: "Removed", saved: day(9), removed: day(3) }]);
  for (const x of saved) { const y = out.find((o) => o.link === x.link); if (!y || JSON.stringify(y) !== JSON.stringify(x)) throw new Error("favorites check: mergeFavs lost or changed " + x.link); }
  const many = Array.from({ length: 1000 }, (_, n) => ({ link: "https://example.com/" + n, title: "n" + n, saved: day(n / 10) }));
  if (merge([], many).length !== 1000) throw new Error("favorites check: a list of 1000 favorites is no longer kept whole");
};
const uiCheck = (pages) => {
  const src = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const en = JSON.parse((src.match(/^const EN = (\{.*\});$/m) || [])[1] || "null");
  if (!en) throw new Error("ui check: EN not found in index.html");
  const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const need = new Set(Object.keys(en));
  for (const h of pages) {
    for (const m of h.matchAll(/ data-i[haitpx]?="([^"]+)"/g)) need.add(unesc(m[1]));
    for (const m of h.matchAll(/ data-ik="([^"]+)"/g)) for (const k of Object.values(JSON.parse(unesc(m[1])))) need.add(k);
  }
  // the words the scripts of the text pages ask for: aiT("key" in page.js, t("key" and the messages ("sj:" + MSG) in submit.js
  for (const f of ["page.js", "submit.js", "soon.js"]) {
    const js = fs.readFileSync(path.join(ROOT, "public", f), "utf8");
    for (const m of js.matchAll(/\b(?:aiT|t)\("([^"]+)",/g)) need.add(m[1]);
    const msg = js.match(/const MSG = \{([\s\S]*?)\n {2}\};/)?.[1];
    if (msg) for (const m of msg.matchAll(/(?:^\s*|,\s*)(\w+):\s*"/gm)) need.add("sj:" + m[1]);
  }
  const bad = [];
  for (const f of fs.readdirSync(path.join(ROOT, "public")).filter((f) => /^ui-[\w-]+\.json$/.test(f)).sort()) {
    const ui = JSON.parse(fs.readFileSync(path.join(ROOT, "public", f), "utf8"));
    const miss = [...need].filter((k) => !Object.prototype.hasOwnProperty.call(ui, k));
    if (miss.length) bad.push(f + ": " + miss.length + " missing (" + miss.slice(0, 5).join(", ") + ")");
  }
  if (bad.length) throw new Error("ui check: untranslated words\n" + bad.join("\n"));
  console.log("ui check:", need.size, "words, in every language");
};
const page = () => {
  let c = 0;
  const firstItems = cache ? cache.items.filter((i, n) => (i.cr && c++ < 16) || n < 16) : [];
  const { status: _st, hold: _ho, mkN: _mn, mkLow: _ml, pls: _pl, vty: _vt, mgn: _mg, chl: _cl, vl: _vl, chAt: _ca, chans: _cs, mty: _mt, ...pubC } = cache || {};   // the same as news.json leaves out
  const first = cache ? JSON.stringify({ ...pubC, items: firstItems, partial: true }).replace(/</g, "\\u003c") : "null";
  const tools = JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, "public", "tools.json"), "utf8"))).replace(/</g, "\\u003c");
  // always replace with a function: with a plain string, JavaScript would treat $` $' $& in a headline as "paste a piece of the page here"
  const src = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), v = JSON.stringify(pageVersion());
  // what changed on the site (public/updates.json): the newest first, in the page for the strip and the What's new panel
  const updates = JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, "public", "updates.json"), "utf8"))).replace(/</g, "\\u003c");
  const html = src.replace("/*TOOLS*/{}", () => tools).replace("/*UPDATES*/[]", () => updates).replace("/*NEWEST*/", () => (/^upd_\w{7}$/.test(JSON.parse(updates)[0]?.[0] || "") ? JSON.parse(updates)[0][0] : "")).replace("/*FIRST*/null", () => first).replace('/*V*/""', () => v);
  // safety net: the news may never add or split a script block (then its fingerprint would be allowed too); stop the build instead
  const blocks = (h) => (h.match(/<script\b/gi) || []).length + ":" + (h.match(/<\/script/gi) || []).length;
  if (blocks(html) !== blocks(src)) throw new Error("page check failed: the script blocks changed while filling in the news");
  return html;
};

// Beveiliging voor elke pagina en elk bestand: niet in te bedden op andere sites, geen camera/microfoon/locatie, bestandstypes niet raden,
// en vooral: de browser voert alleen scripts uit die van de site zelf zijn. De scripts in de pagina worden herkend aan hun vingerafdruk (sha256),
// dus als er ooit door een fout toch code in de pagina belandt, voert de browser die niet uit. Van buiten alleen YouTube, voor de video's.
const scriptHashes = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${crypto.createHash("sha256").update(m[1], "utf8").digest("base64")}'`);
const securityHeaders = (html) => {
  const csp = ["default-src 'self'", `script-src 'self' ${scriptHashes(html).join(" ")} https://www.youtube.com https://s.ytimg.com`, "style-src 'self' 'unsafe-inline'", "img-src * data: blob:",
    "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com", "connect-src 'self'", "manifest-src 'self'", "worker-src 'self'", "media-src 'self'",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"].join("; ");
  // na één bezoek gaat de browser een half jaar lang alleen nog via https naar de site
  return "/*\n  Strict-Transport-Security: max-age=15552000\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n"
    + "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\n  Cross-Origin-Opener-Policy: same-origin-allow-popups\n  Content-Security-Policy: " + csp + "\n";
};

// De pagina's in het Japans, Koreaans en Chinees (/ja/, /ko/, /zh/, seo.mjs): de koppen worden vertaald door de eigen vertaling
// van de site (/api/translate, live), die elke vertaling 60 dagen bewaart. Eerst wat er al is (only: kost niets), dan per taal
// hooguit HL_NEW nieuwe (de nieuwste eerst), zodat bezoekers genoeg overhouden van het dagelijkse maximum.
// Een kop die de live site nog niet kent (nieuw in deze build) komt bij de volgende build.
// Sinds 13 december 2026 ook es, pt, de, fr en hi: per build vragen maar 2 talen om een nieuwe vertaling (om de beurt, HL_TURN),
// zodat de builds samen hooguit ~200 van de 1500 vertalingen per dag gebruiken.
const HL_LANGS = ["ja", "ko", "zh-CN", "es", "pt", "de", "fr", "hi"], HL_NEW = 1, HL_POOL = 120, HL_TURN = 4;
const hlKey = (i) => i.link + "#" + i.title.length + "#" + (i.text || "").length;   // as tk() in index.html
async function hlAsk(lang, list, only) {
  try {
    const r = await fetch(SITE_URL + "/api/translate", { method: "POST", headers: { "User-Agent": UA, "content-type": "application/json" }, body: JSON.stringify({ lang, only, items: list.map((i) => [i.title, i.text || ""]) }), signal: AbortSignal.timeout(20000) });
    const d = r.ok ? await r.json() : {};
    return list.map((i, n) => { const x = d.tr?.[n]; return Array.isArray(x) && typeof x[0] === "string" && x[0] ? [x[0].slice(0, 600), String(x[1] || "").slice(0, 900)] : null; });
  } catch { return list.map(() => null); }
}
async function hlTrans(items) {
  const pool = items.filter((i) => i.cr && !i.ol && i.title && i.link).slice(0, HL_POOL), out = {};
  for (const l of HL_LANGS) {
    const now = {};
    for (let n = 0; n < pool.length; n += 40) { const part = pool.slice(n, n + 40); (await hlAsk(l, part, true)).forEach((x, k) => { if (x) now[hlKey(part[k])] = x; }); }
    const turn = (HL_LANGS.indexOf(l) - Math.floor(Date.now() / 9e5)) % HL_TURN === 0;   // this build's turn for this language
    const ask = turn ? pool.filter((i) => !now[hlKey(i)]).slice(0, HL_NEW) : [];
    if (ask.length) (await hlAsk(l, ask, false)).forEach((x, k) => { if (x) now[hlKey(ask[k])] = x; });
    out[l] = now;
  }
  console.log("vertaalde koppen:", HL_LANGS.map((l) => l + " " + Object.keys(out[l]).length).join(", "));
  return out;
}
const SITE_URL = "https://ainevia.com";

// ---- Het archief van video's (archive.mjs): elke video blijft een jaar op de site, ook als YouTube hem niet meer meestuurt ----
// Het vorige archief: het nieuwste van de live site (archive.json) en de kopie in cache.json (GitHub bewaart die tussen de bouwrondes).
// Lukt geen van beide, dan is dat "onbekend", niet "leeg": alleen de allereerste keer (de live news.json kent nog geen archief) mag het leeg beginnen.
async function prevArchive() {
  let live = null;
  try {
    const r = await fetch(SITE_URL + "/archive.json", { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60000) });
    if (r.ok) { const d = await r.json(); if (Array.isArray(d.items)) live = { at: String(d.at || ""), items: d.items.map(({ st, ...i }) => i) }; }
  } catch (e) { console.error("archief: live niet opgehaald:", e.message); }
  const best = [OLD_ARCH, live].filter(Boolean).sort((a, b) => b.at.localeCompare(a.at))[0];
  // tijdelijk opzij: de live archive.json mist die makers; haal hun video's dan uit cache.json, zodat er niets verloren gaat
  // the live archive.json only says that a video has steps (st): the steps themselves (and when they were looked up, cq) come from cache.json
  if (best && best === live && OLD_ARCH) { const by = new Map(OLD_ARCH.items.map((i) => [i.id, i])); for (const i of live.items) { const o = by.get(i.id); if (o?.ch && !i.ch) { i.ch = o.ch; if (o.ct) i.ct = o.ct; } if (o?.cq && !i.cq) i.cq = o.cq; } }
  if (best && best === live && OLD_ARCH && HOLD.size) { const have = new Set(live.items.map((i) => i.id)); best.items = [...live.items, ...OLD_ARCH.items.filter((i) => held(i) && !have.has(i.id))]; }
  if (best) return best;
  try {
    const r = await fetch(SITE_URL + "/news.json", { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30000) });
    if (r.ok && !(await r.json()).ar) return { at: "", items: [], first: true };
  } catch {}
  return null;
}
// what YouTube says about one video: its public oEmbed answer (404 = deleted, 401/403 = private or not playable elsewhere)
async function ytState(id) {
  try {
    const r = await fetch(id.startsWith("vm:") ? "https://vimeo.com/api/oembed.json?url=" + encodeURIComponent("https://vimeo.com/" + id.slice(3)) : "https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id), { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    return r.ok ? "ok" : [401, 403, 404].includes(r.status) ? "gone" : "?";
  } catch { return "?"; }
}
// The steps of archive videos whose description the build never saw (18 December 2026, Rodney: "waarom doet het bij deze dan niet?"):
// asked at the Worker (/api/chapters, with the build secret APPROVED_KEY; the YouTube key stays in the Worker), 50 videos per question.
// No answer: nothing changes and the build goes on; next time again. Never the description itself in a log or a file, only the steps.
const CHAPTERS = process.env.CHAPTERS || SITE_URL + "/api/chapters";
let STEPS_RUN = [0, 0, 0, 0];   // for health.json: [asked, found, still to ask, answer of the Worker: 0 = good, an HTTP code, -1 no answer, -2 no key]
async function archSteps(items, now) {
  const ask = chToAsk(items, CH_ASK, now), left = items.filter((r) => chDue(r, now)).length;
  if (!ask.length) return;
  if (!process.env.APPROVED_KEY) { STEPS_RUN = [0, 0, left, -2]; return console.log(`hoofdstukken: ${ask.length} archiefvideo's nog niet nagekeken (geen sleutel voor de Worker)`); }
  let asked = 0, found = 0, err = "", code = 0;
  for (let n = 0; n < ask.length && !err; n += 50) {
    const part = ask.slice(n, n + 50);
    try {
      const r = await fetch(CHAPTERS + "?ids=" + part.map((x) => x.id).join(","), { headers: { "User-Agent": UA, "x-approved-key": process.env.APPROVED_KEY }, signal: AbortSignal.timeout(30000) });
      const d = r.ok ? await r.json() : null;
      if (!d?.items || typeof d.items !== "object" || Array.isArray(d.items)) { err = "HTTP " + r.status; code = r.status || -1; break; }
      found += applySteps(part, d.items, (desc, x) => { const ch = chaptersOf(desc); return ch && { ch, ct: ctOf(ch, x.tools || []) }; }, now); asked += part.length;
    } catch (e) { err = String(e.message || e).slice(0, 80); code = -1; }
  }
  STEPS_RUN = [asked, found, left - asked, code];
  console.log(`hoofdstukken: ${asked} van ${ask.length} archiefvideo's nagekeken, ${found} met stappen${err ? " (gestopt: " + err + ")" : ""}`);
}
// The language of a maker's work (28 December 2026): a proposal per maker for the admin page (dist/langs.json, langs.mjs), from their titles and texts and from the spoken language
// YouTube gives (the same question to the Worker as archSteps). Only the 10 newest videos per maker; remembered in cache.json (vl: video -> [language, when]), asked again after 27 days
// (rules of YouTube). No answer: the proposal rests on titles and texts, and the next build tries again.
async function makerLangs(items, now) {
  const by = new Map(), had = new Set();
  for (const i of items) { const id = i.m && (i.id || slim(i)?.id || i.link); if (!id || had.has(id)) continue; had.add(id); const k = String(i.m).toLowerCase(); (by.get(k) || by.set(k, []).get(k)).push({ id, title: i.title, text: i.text, date: String(i.date || "") }); }
  for (const [k, l] of by) by.set(k, l.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10));
  const old = cache.vl && typeof cache.vl === "object" && !Array.isArray(cache.vl) ? cache.vl : {}, vl = {}, all = [...by.values()].flat().filter((v) => /^[\w-]{11}$/.test(v.id)).map((v) => v.id);
  for (const id of all) if (Object.hasOwn(old, id) && Array.isArray(old[id]) && now - +old[id][1] < 27 * 864e5) vl[id] = old[id];
  const ask = all.filter((id) => !vl[id]).slice(0, 500); let asked = 0, err = process.env.APPROVED_KEY ? "" : "geen sleutel voor de Worker";
  for (let n = 0; n < ask.length && !err; n += 50) {
    const part = ask.slice(n, n + 50);
    try {
      const r = await fetch(CHAPTERS + "?ids=" + part.join(","), { headers: { "User-Agent": UA, "x-approved-key": process.env.APPROVED_KEY }, signal: AbortSignal.timeout(30000) }), d = r.ok ? await r.json() : null;
      if (!d?.lang || typeof d.lang !== "object") { err = "HTTP " + r.status; break; }
      for (const id of part) vl[id] = [String(d.lang[id] || "").slice(0, 20), now];
      asked += part.length;
    } catch (e) { err = String(e.message || e).slice(0, 80); }
  }
  cache.vl = vl;
  console.log(`talen: ${by.size} makers, ${asked} van ${ask.length} video's nagevraagd${err ? " (gestopt: " + err + ")" : ""}`);
  return Object.fromEntries([...by].map(([k, l]) => [k, guessLangs(l.map((v) => ({ ...v, a: vl[v.id]?.[0] || "" })))]));
}
// Makers who are on the site with playlists only (21 December 2026, Rodney: a video taken out of the playlist must leave Ainevia too, also from the archive).
// The feed of a list gives only its top 15, so the build asks the Worker for all codes of those lists (/api/plist, with APPROVED_KEY), at most every 6 hours per list.
// Gives per maker (makerKey) the set of codes in all their lists; a maker with a list that did not answer completely, or an empty list, is left out: nothing changes for them.
const PLIST = process.env.PLIST || SITE_URL + "/api/plist";
async function plVideos() {
  let list; try { list = (await approved()).j.items; } catch { return new Map(); }
  const by = new Map();
  for (const i of list) if (/^\w[\w.-]{2,59}$/.test(i.handle || "")) { const k = makerKey(i.handle, String(i.author)); (by.get(k) || by.set(k, []).get(k)).push(i); }
  const mk = [...by].filter(([, rows]) => rows.every((i) => PL_ID.test(i.pl || ""))), pls = { ...OLD_PLS }, now = Date.now();
  const live = new Set(mk.flatMap(([, rows]) => rows.map((i) => i.pl)));
  for (const k of Object.keys(pls)) if (!live.has(k) || !Array.isArray(pls[k]?.ids)) delete pls[k];
  const need = [...live].filter((pl) => !(pls[pl] && now - pls[pl].at < 6 * 36e5));
  if (need.length && process.env.APPROVED_KEY) for (let n = 0; n < need.length && n < 200; n += 10) {
    try {
      const r = await fetch(PLIST + "?pl=" + need.slice(n, n + 10).join(","), { headers: { "User-Agent": UA, "x-approved-key": process.env.APPROVED_KEY }, signal: AbortSignal.timeout(60000) });
      const d = r.ok ? await r.json() : null;
      if (!d?.items || typeof d.items !== "object") break;
      for (const [pl, ids] of Object.entries(d.items)) if (live.has(pl) && Array.isArray(ids)) pls[pl] = { at: now, ids: ids.filter((v) => /^[\w-]{11}$/.test(v)) };
    } catch { break; }
  }
  cache.pls = pls;
  const out = new Map();
  for (const [k, rows] of mk) { const l = rows.map((i) => pls[i.pl]); if (l.every((x) => x?.ids?.length)) out.set(k, new Set(l.flatMap((x) => x.ids))); }
  return out;
}
async function buildArchive(items) {
  const prev = await prevArchive();
  if (!prev) throw new Error("archief: het vorige archief is niet te lezen; deze ronde gaat niet live, zodat er niets verloren gaat");
  // which channels are still on the site: a YouTube line in the source list, or a maker Rodney approved (if that list can't be read, all makers stay)
  const ytSrc = new Set(FEEDS.filter((f) => f[0].startsWith("YT ")).map((f) => f[0].slice(3) + " · YouTube"));
  let makers = null;
  try { makers = new Set((await approved()).j.items.map((i) => makerKey(i.handle, String(i.author)))); } catch (e) { console.error("archief: makerslijst niet gelezen, makers blijven staan:", e.message); }
  const keep = (r) => ytSrc.has(r.source) || (!!r.m && (!makers || makers.has(r.m)));
  const now = Date.now(), merged = mergeArchive(prev.items, items, keep, now);
  // in a feed now = public on YouTube; work sent in by makers is not, it comes from the list of approved work (17 December 2026, a maker who went private)
  const cur = new Set(items.filter((i) => (i.yt || i.vm) && (i.feed !== "Submitted" || FEED_NOW.has(i.link))).map((i) => slim(i)?.id).filter(Boolean)), res = {}, ask = toCheck(merged, cur, ARCH_CHECK, now);
  for (let n = 0, dumb = 0; n < ask.length && dumb < 3; n += 6) {   // three groups in a row without any clear answer: YouTube wants a pause, the rest comes next build
    const part = ask.slice(n, n + 6); await Promise.all(part.map(async (r) => { res[r.id] = await ytState(r.id); }));
    dumb = part.every((r) => res[r.id] === "?") ? dumb + 1 : 0;
  }
  const checked = applyChecks(merged, res, now);
  await archSteps(checked.items, now);
  if (tooSmall(prev.items.length, checked.items.length)) {
    console.error(`archief: van ${prev.items.length} naar ${checked.items.length} video's is te veel ineens; het vorige archief blijft staan`);
    return { at: prev.at, items: prev.items };
  }
  console.log(`archief: ${checked.items.length} video's (was ${prev.items.length}${prev.first ? ", eerste keer" : ""}); ${ask.length} nagekeken bij YouTube, ${checked.gone} weg of privé${checked.skipped ? " (genegeerd: te veel ineens)" : ""}`);
  return { at: new Date(now).toISOString(), items: checked.items };
}

// node server.mjs --build  ->  statische site in dist/ (voor Cloudflare)
if (process.argv.includes("--build")) {
  await refresh();
  const arch = await buildArchive(cache.items);
  // a video a maker took out of their playlist leaves the site, also from the archive (plVideos). A brake: a maker who would lose more than half of their work at once (and more than 3) is skipped this round
  try {
    // cut (30 December 2026): Rodney took a playlist of this maker away himself, so for them the brake is off for a few days
    const plOk = await plVideos(), cut = new Set(((APPROVED?.j.cut) || []).map((m) => String(m).toLowerCase())), idA = (r) => r.id, idC = (i) => slim(i)?.id, off = new Set();
    for (const [k, ids] of plOk) {
      const mine = [...arch.items.filter((r) => r.m === k).map(idA), ...cache.items.filter((i) => i.m === k).map(idC)].filter(Boolean), out = new Set(mine.filter((id) => !ids.has(id)));
      if (!cut.has(k.toLowerCase()) && out.size > 3 && out.size > new Set(mine).size / 2) { console.error(`afspeellijsten: een maker zou ${out.size} video's ineens verliezen; deze ronde niet`); continue; }
      for (const id of out) off.add(k + "|" + id);
    }
    if (off.size) {
      const a0 = arch.items.length, c0 = cache.items.length;
      arch.items = arch.items.filter((r) => !off.has(r.m + "|" + r.id)); cache.items = cache.items.filter((i) => !(i.m && off.has(i.m + "|" + idC(i))));
      console.log(`afspeellijsten: ${a0 - arch.items.length} uit het archief en ${c0 - cache.items.length} uit het nieuws (niet meer in de lijst van hun maker)`);
    } else console.log(`afspeellijsten: ${plOk.size} makers nagekeken, niets weg`);
  } catch (e) { console.error("afspeellijsten: niet nagekeken:", e.message); }
  // weg of privé volgens YouTube (één keer is genoeg om niet meer te tonen; bij "ok" komt hij terug): niet op de site, niet als ingestuurd werk in news.json
  const gone = new Set(arch.items.filter((r) => r.g).map((r) => r.id));
  if (gone.size) { const n = cache.items.length; cache.items = cache.items.filter((i) => !gone.has(slim(i)?.id)); console.log(`weg of privé: ${gone.size} video's niet op de site (${n - cache.items.length} uit het nieuws)`); }
  // voor de keurpagina: welke makers video's hebben die niet meer te zien zijn (alleen wat al openbaar op de site stond)
  const goneNow = new Set(arch.items.filter((r) => r.g && r.m).map((r) => r.m)), goneLeft = Object.fromEntries([...goneNow].map((m) => [m, arch.items.filter((r) => r.m === m && !r.g).length]));   // how many of their videos can still be seen
  const goneMk = arch.items.filter((r) => r.g && r.m).map((r) => ({ id: r.id, m: r.m, t: r.title.slice(0, 100) }));
  // tijdelijk opzij: niet op de site, wel in het archief van cache.json (zodat terugzetten niets kwijtraakt)
  for (const i of arch.items) { if (i.text) i.text = noMail(i.text); if (i.m) setYl(setGn(setTy(i))); }   // the type (and genre) per maker also for older work (and gone again after "Vanzelf")
  let pubArch = arch.items.filter((i) => !held(i) && !i.g);
  if (HOLD.size) { const n = cache.items.length; cache.items = cache.items.filter((i) => !held(i)); console.log(`opzij: ${HOLD.size} maker(s), ${n - cache.items.length} berichten en ${arch.items.length - pubArch.length} archiefvideo's niet op de site`); }
  // de bronnenlijst blijft van ons: bij elk bericht staan de naam en de link van de maker, maar de lijst met feeds gaat niet mee naar de site
  cache.items = cache.items.map(({ feed, ...i }) => (feed === "Submitted" ? { ...i, feed } : i));
  const out = path.join(ROOT, "dist"); fs.mkdirSync(path.join(out, "steps"), { recursive: true });
  // the steps of a video go in their own small file; news.json only says that there is one (st)
  // the archive has steps too (18 December 2026): a video that is no longer among the 15 newest of its channel keeps its steps in the player
  const stepText = [], stepIds = new Set(), archCh = new Map(arch.items.filter((r) => r.ch).map((r) => [r.id, r]));
  const putSteps = (v, ch, ct, orig) => {
    ch = ch.map(([t, l]) => [t, noMail(l)]).filter(([, l]) => l);   // a step that was only an e-mail address goes
    if (ch.length < 3) return false;
    fs.writeFileSync(path.join(out, "steps", v + ".json"), JSON.stringify({ ch, ...(ct?.length && { ct }) })); stepIds.add(v);
    if (!orig) stepText.push(...ch.map(([, l]) => l));
    return true;
  };
  cache.items = cache.items.map(({ ch, ct, st: _st, ...i }) => {
    const v = i.yt ? i.link.slice(-11) : "";
    if (!/^[\w-]{11}$/.test(v)) return i;
    if (!ch && archCh.has(v)) ({ ch, ct } = archCh.get(v));   // sent in by a maker (that list has no description): the steps the archive got from YouTube
    if (!ch || !putSteps(v, ch, ct, i.orig)) return i;
    return { ...i, st: 1 };
  });
  // in archive.json (and everything made from it) only st: the steps are in their own file, and cq is only for the build
  pubArch = pubArch.map(({ ch, ct, cq, st, ...r }) => {
    if (!ch || !/^[\w-]{11}$/.test(r.id)) return r;
    if (!stepIds.has(r.id) && !putSteps(r.id, ch, ct, r.orig)) return r;
    return { ...r, st: 1 };
  });
  console.log(`stappen: ${stepIds.size} video's, waarvan ${pubArch.filter((r) => r.st).length} in het archief`);
  // Makers of the week (worker.js motw, 18 December 2026): every winner with their maker, title and picture, for the hall of fame on /makers/ and the badge on their page.
  // Not readable now: the list of the previous build stays. A winner whose video is no longer on the site (gone, held, maker removed) is left out.
  let top = null, votes = null;   // the videos with a vote (apv, below)
  try {
    const r = await fetch(SITE_URL + "/api/top", { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) }), t = r.ok ? await r.json() : null;
    if (t) top = t;
    if (t) votes = new Set([t.week, t.all].flatMap((x) => Object.keys(x || {})));
    if (Array.isArray(t?.fame)) {
      const by = new Map(); for (const i of pubArch) if (i.m) by.set(i.id, { m: i.m, t: i.title, src: i.source, img: i.img });
      for (const i of cache.items) { const id = i.m && slim(i)?.id; if (id) by.set(id, { m: i.m, t: i.title, src: i.source, img: i.img }); }
      cache.fame = t.fame.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x?.wk) && by.has(x.vid)).map((x) => { const i = by.get(x.vid);
        return { wk: x.wk, id: x.vid, m: i.m, name: String(i.src || i.m).replace(/ · (?:YouTube|Vimeo)$/, ""), t: String(i.t || "").slice(0, 160), img: i.img || (/^[\w-]{11}$/.test(x.vid) ? `https://i.ytimg.com/vi/${x.vid}/hqdefault.jpg` : "") }; });
      console.log(`makers van de week: ${cache.fame.length}`);
    }
    // Newcomer of the week, fixed for the week (18 December 2026, Rodney: "de nieuwkomer vastleggen"; Fable's report: it could move to another maker during the week).
    // Chosen once per calendar week (from Monday, UTC) and kept in cache.json (news.json ncw). The same rule as before: a maker who joined at most 30 days before last week began (mj),
    // with the best-rated video of last week (at least 1 vote); no votes last week: the last 7 days. Not the maker of the week. Nobody yet, or the video is gone: tried again next build.
    const w0 = new Date(); w0.setUTCHours(0, 0, 0, 0); w0.setUTCDate(w0.getUTCDate() - ((w0.getUTCDay() + 6) % 7));
    const wk = w0.toISOString().slice(0, 10), idOf = (i) => slim(i)?.id || "", onSite = new Map(cache.items.filter((i) => i.m && idOf(i)).map((i) => [idOf(i), i]));
    if (!(cache.ncw?.wk === wk && onSite.has(cache.ncw.id))) {
      const star = onSite.get(t.motw?.vid)?.m, nl = t.last && Object.keys(t.last).length ? t.last : t.week || {};
      const nc = [...onSite.values()].filter((i) => i.m !== star && i.mj && Date.parse(i.mj) > w0.getTime() - 37 * 864e5 && (nl[idOf(i)] || 0) >= 1).sort((a, b) => nl[idOf(b)] - nl[idOf(a)])[0];
      cache.ncw = { wk, id: nc ? idOf(nc) : "" };
    }
    console.log(`nieuwkomer van de week: ${cache.ncw.id ? "gekozen" : "nog niemand"}`);
  } catch (e) { console.error("makers van de week niet gelezen, de vorige lijst blijft:", e.message); }
  // Older work as much of a chance on the Community as new work (18 December 2026, Rodney: "iedereen moet ongeacht oud of nieuw voorbij komen"):
  // per maker one of their works that is only in the archive (another one every build) and how many there are (an). index.html (pickWork) gives it that many lots,
  // so the page can choose fairly without waiting for archive.json. In news.json (aps) and as data on / and /community/ (seo.mjs ap0); not in cache.json.
  const newsIds = new Set(cache.items.map((i) => slim(i)?.id).filter(Boolean)), apBy = new Map();
  for (const r of pubArch) if (r.m && !newsIds.has(r.id) && (!r.id.startsWith("vm:") || r.img)) (apBy.get(r.m) || apBy.set(r.m, []).get(r.m)).push(r);
  const apLot = (r) => crypto.createHash("sha256").update(String(cache.updated) + r.id).digest().readUInt32BE(0);
  const spot = spotId(fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), Date.now());   // the video Rodney chose for the poster: once it is only in the archive, it is the one that goes along
  const aps = [...apBy.values()].map((l) => ({ ...(l.find((r) => r.id === spot) || l.reduce((b, r) => (apLot(r) < apLot(b) ? r : b))), an: l.length }));
  console.log(`ouder werk op de Community: ${aps.length} makers, ${aps.reduce((n, r) => n + r.an, 0)} werken alleen in het archief`);
  // older work with a vote: whose it is, so the best-rated makers are in their place on the Community at once and nobody moves up when older.json comes in (29 December 2026)
  if (votes) cache.apv = Object.fromEntries([...apBy.values()].flat().filter((r) => votes.has(r.id)).map((r) => [r.id, r.m]));
  // before news.json is made: vl stays in cache.json only
  try { fs.writeFileSync(path.join(out, "langs.json"), JSON.stringify({ items: await makerLangs([...cache.items, ...pubArch], Date.now()) })); } catch (e) { console.error("talen niet gelukt, de bouw gaat door:", e.message); }
  const { status, hold: _hold, mkN: _mkN, mkLow: _mkLow, pls: _pls, vty: _vty, mgn: _mgn, chl: _chl, vl: _vl, chAt: _chAt, chans: _chans, mty: _mty, ...pub } = cache;
  fs.writeFileSync(path.join(out, "news.json"), JSON.stringify({ ...pub, aps, ar: arch.items.length, v: pageVersion() }));
  fs.writeFileSync(path.join(out, "archive.json"), JSON.stringify({ at: arch.at, items: pubArch }));
  // what the page downloads (29 December 2026): only the videos that are not in news.json, a quarter of the size. archive.json stays complete: the next build and the Worker read it.
  // at: the same moment as news.json (updated), so the page sees when the two belong together
  fs.writeFileSync(path.join(out, "older.json"), JSON.stringify({ at: cache.updated, items: pubArch.filter((r) => !newsIds.has(r.id)) }));
  fs.writeFileSync(path.join(out, "gone.json"), JSON.stringify({ items: goneMk, left: goneLeft }));
  fs.writeFileSync(path.join(out, "genres.json"), JSON.stringify({ items: genreGuess([...cache.items, ...pubArch]) }));
  // for the admin page (Gezondheid, 18 December 2026): only counts and times. Never names, addresses or errors of sources: the source list stays private
  { const st = Array.isArray(status) ? status : [], okN = st.filter((x) => x && x.ok).length;
    fs.writeFileSync(path.join(out, "health.json"), JSON.stringify({ at: cache.updated, ms: cache.ms || 0, run: Math.round(process.uptime()), ok: okN, bad: st.length - okN, items: cache.items.length, ar: arch.items.length, mk: MK_N ?? cache.mkN ?? 0, ml: MK_N == null ? 0 : 1, cm: CHAN_MAX, sr: STEPS_RUN })); }
  fs.writeFileSync(CACHE_FILE, JSON.stringify({ ...cache, hold: [...HOLD], arch: arch.items, archAt: arch.at }));
  fs.writeFileSync(path.join(out, "today.json"), JSON.stringify(todayFile()));
  fs.writeFileSync(path.join(out, "launches.json"), JSON.stringify(launchesFile()));
  // vingerafdruk van elke kop + intro (met " nl" voor Nederlandse bronnen): de Worker vertaalt alleen tekst die echt van de site komt
  const fp = (i) => crypto.createHash("sha256").update(i.title + "\n" + (i.text || ""), "utf8").digest("hex").slice(0, 24) + (i.topics?.includes("Dutch") ? " nl" : i.ol ? " " + i.ol : "");
  // also the steps under the videos and the words explained in the player (public/glossary.json): those may be translated too
  const gloss = Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, "public", "glossary.json"), "utf8"))).map(([, e]) => e);
  const upd = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "updates.json"), "utf8")).map(([, , title, text]) => ({ title, text }));
  // the titles of makers' own work are translated too (14 December 2026, Rodney's wish: a visitor who picked Spanish reads them in Spanish)
  fs.writeFileSync(path.join(out, "tk.txt"), "\n" + [...cache.items, ...pubArch, ...[...stepText, ...gloss].map((title) => ({ title })), ...upd].map(fp).join("\n") + "\n");
  const html = page();
  let uiPages = [];
  fs.writeFileSync(path.join(out, "index.html"), html);
  // vaste bestanden: de service worker (meldingen), het app-manifest en de pictogrammen
  // (folders too, such as public/covers: the theme pictures)
  fs.cpSync(path.join(ROOT, "public"), out, { recursive: true });
  // SEO (seo.mjs): a findable page per tool, craft, kind and topic (dist/kling/index.html ...) and the sitemap.
  // If this ever fails, the site still goes live as before, only without those pages (and with the simple sitemap)
  try {
    const tools = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "tools.json"), "utf8"));
    const guides = JSON.parse(fs.readFileSync(path.join(ROOT, "guides.json"), "utf8"));   // gratis officiële uitleg per tool, voor /learn-ai-video/
    // the words of the pages in another language (/ko/, /ja/ ...), so those pages are in that language in the HTML too
    const uiOf = {}; for (const l of ["ja", "ko", "zh-CN", "es", "pt", "de", "fr", "hi"]) uiOf[l] = JSON.parse(fs.readFileSync(path.join(ROOT, "public", `ui-${l}.json`), "utf8"));
    // the makers' work the home page starts with (home.mjs). Not possible now (no votes, or a rule in index.html changed): all of it, as before 29 December 2026
    let first = null; try { first = homeFirst(html, cache, pubArch, top); console.log(`startpagina begint met ${first.items.length + first.old.length} werken van makers`); } catch (e) { console.error("startpagina: alle werken mee, de korte lijst lukte niet:", e.message); }
    const seo = buildSeo(html, { ...cache, aps }, tools, [...GENERAL], guides, await hlTrans(cache.items), uiOf, pubArch, first);
    uiPages = seo.pages.map((p) => p.html);
    for (const p of seo.pages) {
      if (!p.path || p.file) { fs.writeFileSync(path.join(out, p.file || "index.html"), p.html); continue; }
      const dir = path.join(out, p.dir || p.path); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "index.html"), p.html);
    }
    fs.writeFileSync(path.join(out, "sitemap.xml"), seo.sitemap);
    if (seo.feed) fs.writeFileSync(path.join(out, "feed.xml"), seo.feed);
    if (seo.videoSitemap) fs.writeFileSync(path.join(out, "sitemap-video.xml"), seo.videoSitemap);
    console.log("seo:", seo.pages.filter((p) => p.path && !p.thin && !p.text).length, "pagina's per onderwerp in de sitemap,", seo.pages.filter((p) => p.thin && !p.text).length, "met te weinig nieuws (noindex)");
  } catch (e) { console.error("seo overgeslagen:", e); }
  uiCheck([html, ...uiPages]);
  favCheck(html);
  // de pagina zelf altijd even nagaan bij de server (dan zie je na een update meteen de nieuwe versie); het nieuws mag 5 minuten bewaard worden, de letters een week
  fs.writeFileSync(path.join(out, "_headers"), securityHeaders(html) + "/news.json\n  Cache-Control: public, max-age=300\n  X-Robots-Tag: noindex\n/pcrdemo/*\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex, nofollow\n/health.json\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex\n/gone.json\n  X-Robots-Tag: noindex\n/genres.json\n  X-Robots-Tag: noindex\n/langs.json\n  X-Robots-Tag: noindex\n/steps/*\n  Cache-Control: public, max-age=3600\n  X-Robots-Tag: noindex\n/glossary.json\n  Cache-Control: public, max-age=3600\n  X-Robots-Tag: noindex\n/today.json\n  Cache-Control: public, max-age=300\n  X-Robots-Tag: noindex\n/archive.json\n  Cache-Control: public, max-age=600\n  X-Robots-Tag: noindex\n/older.json\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex\n/launches.json\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex\n/tk.txt\n  X-Robots-Tag: noindex\n/\n  Cache-Control: no-cache\n/sw.js\n  Cache-Control: no-cache\n/font-*\n  Cache-Control: public, max-age=604800\n/bg/*\n  Cache-Control: public, max-age=604800\n");
  // the meter on the admin page (22 December 2026, Rodney: "knelpunten ... in een grafiek ... tijdig ingrijpen"): how big the files are that visitors download
  // (packed, as they travel), the biggest file (Cloudflare puts nothing live above 25 MiB) and how many files there are (20,000 on the free plan).
  // Only sizes and one count, never a file name. Last, so every file is there; a mistake here never stops the build.
  try {
    let files = 0, big = 0;
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name !== "_headers" && e.name !== "_redirects") { files++; big = Math.max(big, fs.statSync(p).size); } } };
    walk(out);
    const raw = (f) => { try { return fs.readFileSync(path.join(out, f)); } catch { return null; } }, gz = (b) => (b ? zlib.gzipSync(b).length : 0);
    const home = raw("index.html"), nj = raw("news.json"), aj = raw("older.json"), hp = path.join(out, "health.json"), h = JSON.parse(fs.readFileSync(hp, "utf8"));
    h.sz = { home: home?.length || 0, homeGz: gz(home), news: nj?.length || 0, newsGz: gz(nj), arch: aj?.length || 0, archGz: gz(aj), big, files };
    fs.writeFileSync(hp, JSON.stringify(h));
    console.log(`ruimte: startpagina ${Math.round(h.sz.homeGz / 1024)} KB ingepakt, news.json ${Math.round(h.sz.newsGz / 1024)} KB, grootste bestand ${Math.round(big / 1024)} KB, ${files} bestanden`);
  } catch (e) { console.error("ruimte meten overgeslagen:", e.message); }
  console.log("dist/ klaar:", cache.count, "berichten"); process.exit(0);
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/news" || u.pathname === "/news.json") {
    if (u.searchParams.has("wait") && busy) await busy;
    const d = await news(u.searchParams.has("refresh"));
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return res.end(JSON.stringify({ ...d, busy: !!busy }));
  }
  if (cache && (u.pathname === "/today.json" || u.pathname === "/launches.json")) {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }); return res.end(JSON.stringify(u.pathname === "/today.json" ? todayFile() : launchesFile()));
  }
  // vaste bestanden uit public/ (service worker, manifest, pictogrammen)
  const file = path.join(ROOT, "public", path.basename(u.pathname));
  if (u.pathname !== "/" && fs.existsSync(file)) {
    const type = { ".js": "text/javascript", ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".xml": "application/xml" }[path.extname(file)] ?? "application/octet-stream";
    res.writeHead(200, { "Content-Type": type }); return res.end(fs.readFileSync(file));
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(page());
// alleen bereikbaar vanaf deze computer, niet vanaf het netwerk
}).listen(PORT, "127.0.0.1", () => { console.log(`Ainevia draait op http://localhost:${PORT}`); news(); setInterval(refresh, CACHE_MIN * 60e3); });
