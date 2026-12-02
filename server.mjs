// Creative AI News: haalt AI-nieuws op (YouTube-makers, changelogs, vakbladen, nieuwsbrieven, nieuwszoekopdrachten),
// geeft elk bericht een soort, een vak, onderwerpen en de tools die erin staan, en zegt of het creatief is.
// De site toont "Creative" (alleen creatieve berichten) en "All AI news" (alles). Lokaal op http://localhost:3333
// Starten: node server.mjs   (of dubbelklik start.bat). Geen installatie nodig, alleen Node.js.
import http from "node:http";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";

const PORT = 3333, ROOT = import.meta.dirname, CACHE_MIN = 15;
const bn = (q) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setmkt=en-US&setlang=en&qft=sortbydate%3d%221%22`;
const bnl = (q) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setmkt=nl-NL`;
const yt = (id) => `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`;
// filter: AI = alleen berichten die AI noemen (algemene vakbladen)
//         CR = algemene bron: een bericht telt alleen als creatief als het zelf over creatie gaat (de rest staat onder All AI news)
//         GEN = nooit creatief (wetenschappelijke papers)
//         T = alleen de titel telt (algemene YouTube-kanalen: hun beschrijvingen staan vol sponsors en links)
// Bronnen zonder CR of GEN zijn creatieve bronnen: al hun berichten staan onder Creative.
const AI = 1, CR = 2, GEN = 4, T = 8;

// [naam, adres, filter, max. aantal berichten, { kind, craft, tool }]
// kind/craft = wat het bericht krijgt als de tekst zelf niets zegt; tool = deze tool hoort altijd bij de bron.
// Een naam die eindigt op " releases" is een changelog: die berichten zijn altijd "New models" en krijgen de naam voor de titel.
const FEEDS = [
  // nieuwe modellen als eerste: changelogs en releases
  ["ComfyUI releases", "https://docs.comfy.org/changelog/rss.xml", 0, 10, { tool: "ComfyUI" }],
  ["Krea releases", "https://docs.krea.ai/changelog/rss.xml", 0, 10, { tool: "Krea" }],
  ["FLUX releases", "https://docs.bfl.ai/release-notes/rss.xml", 0, 10, { tool: "Flux", craft: "Image" }],
  ["LTX releases", "https://docs.ltx.video/changelog.rss", 0, 10, { tool: "LTX", craft: "Video" }],
  ["LTX-2 releases", "https://github.com/Lightricks/LTX-2/releases.atom", 0, 5, { tool: "LTX", craft: "Video" }],
  ["ElevenLabs releases", "https://elevenlabs.io/docs/changelog.rss", 0, 10, { tool: "ElevenLabs", craft: "Audio & Music" }],
  ["diffusers releases", "https://github.com/huggingface/diffusers/releases.atom", 0, 5],
  ["Wan2GP releases", "https://github.com/deepbeepmeep/Wan2GP/commits/main.atom", 0, 8, { craft: "Video" }],
  ["InvokeAI releases", "https://github.com/invoke-ai/InvokeAI/releases.atom", 0, 5, { craft: "Image" }],
  ["Kombitz Model Roundup", "https://www.kombitz.com/feed/", 0, 10, { kind: "New models" }],

  // blogs van de tools zelf
  ["ElevenLabs Blog", "https://elevenlabs.io/blog/rss.xml", 0, 15, { tool: "ElevenLabs", craft: "Audio & Music" }],
  ["Comfy Blog", "https://blog.comfy.org/feed", 0, 10, { tool: "ComfyUI" }],
  ["Suno Blog", "https://suno.com/blog/rss.xml", 0, 10, { tool: "Suno", craft: "Audio & Music" }],
  ["Pika Blog", "https://pika.art/blog/feed.xml", 0, 10, { tool: "Pika", craft: "Video" }],
  ["Hedra Blog", "https://www.hedra.com/blog/feed.xml", 0, 10, { craft: "Video" }],
  ["Runware Blog", "https://runware.ai/blog/rss.xml", 0, 10],
  ["Replicate Blog", "https://replicate.com/blog/rss", CR, 10],
  ["Google Labs", "https://blog.google/technology/google-labs/rss/", CR, 10],

  // tutorials, tips en nieuwsbrieven
  ["Curious Refuge", "https://curiousrefuge.com/blog?format=rss", 0, 15, { kind: "Tutorials", craft: "Video" }],
  ["Stable Diffusion Art", "https://stable-diffusion-art.com/feed/", 0, 10, { kind: "Tutorials", craft: "Image" }],
  ["NL VP Land", "https://www.vp-land.com/feed.xml", 0, 20, { craft: "Video" }],
  ["NL AI Music Newsletter", "https://aimusicnewsletter.substack.com/feed", 0, 20, { craft: "Audio & Music" }],
  ["NL Zinstrel", "https://zinstrel.substack.com/feed", 0, 20, { kind: "Industry", craft: "Audio & Music" }],
  ["NL The Mediator", "https://dougshapiro.substack.com/feed", 0, 10, { kind: "Industry", craft: "Video" }],
  ["Medium AI Art", "https://medium.com/feed/tag/ai-art", 0, 60, { craft: "Image" }],
  ["Medium Midjourney", "https://medium.com/feed/tag/midjourney", 0, 60, { tool: "Midjourney", craft: "Image" }],
  ["Medium Stable Diffusion", "https://medium.com/feed/tag/stable-diffusion", 0, 60, { craft: "Image" }],
  ["Medium AI Video", "https://medium.com/feed/tag/ai-video", 0, 60, { craft: "Video" }],
  ["Medium Text-to-Video", "https://medium.com/feed/tag/text-to-video", 0, 60, { craft: "Video" }],
  ["Medium AI Filmmaking", "https://medium.com/feed/tag/ai-filmmaking", 0, 60, { craft: "Video" }],
  ["Medium ComfyUI", "https://medium.com/feed/tag/comfyui", 0, 60, { tool: "ComfyUI" }],
  ["Medium Suno", "https://medium.com/feed/tag/suno-ai", 0, 60, { tool: "Suno", craft: "Audio & Music" }],
  ["DEV ComfyUI", "https://dev.to/feed/tag/comfyui", 0, 60, { tool: "ComfyUI" }],

  // YouTube: AI-video en AI-film (reviews, vergelijkingen, tutorials)
  ["YT Artturi Jalli", yt("UCHypZnXHuljzvLY8lCPJREw"), 0, 60, { craft: "Video" }],
  ["YT Youri van Hofwegen", yt("UCdR7eGozLjafYMTd2BFnJaQ"), 0, 60, { craft: "Video" }],
  ["YT Dan Kieft", yt("UCdNj_PP__5kKtjZabuEjbqA"), 0, 60, { craft: "Video" }],
  ["YT Theoretically Media", yt("UC9Ryt3XOGYBoAJVsBHNGDzA"), 0, 60, { craft: "Video" }],
  ["YT Curious Refuge", yt("UClnFtyUEaxQOCd1s5NKYGFA"), 0, 60, { craft: "Video" }],
  ["YT Mickmumpitz", yt("UCKBURc62w9crMI1BhzHRnvw"), 0, 60, { craft: "Video" }],
  ["YT Tao Prompts", yt("UCc1qMq2UBJD9cSKbeBwGoZQ"), 0, 60, { craft: "Video" }],
  ["YT Marin Method", yt("UCDXFXrwrRDBv9VkQbZavmUQ"), 0, 60, { craft: "Video" }],
  ["YT CyberJungle", yt("UCsilEv_20FmmBr5CDzmTMgg"), 0, 60, { craft: "Video" }],
  ["YT AI Video School", yt("UCUb7KwmlVSSCnPu5KEhym8A"), 0, 60, { craft: "Video" }],
  ["YT Joseph Martin", yt("UC4yFUEcq0SGs3_BHxF9q5Ww"), 0, 60, { craft: "Video" }],
  ["YT JSFILMZ", yt("UCoJun_nF0I90wzXq5t4SdqA"), 0, 60, { craft: "Video" }],
  ["YT Corvo Labs", yt("UCiacz7M767uLmuECBctPi0A"), 0, 60, { craft: "Video" }],
  ["YT Creative AI Show", yt("UCICnxPFcVpogxFPSIkF3DoA"), 0, 60, { craft: "Video" }],
  ["YT Code And Create", yt("UCtOmmC3Z8WSn45VgTAKBHhA"), 0, 60, { craft: "Video" }],
  ["YT Oprelia", yt("UCYAehCQAAHoOu7y_sh2hTLg"), 0, 60, { craft: "Video" }],
  ["YT AI Samson", yt("UCED3hlYdD0SlCff7jJ8tF3Q"), CR, 60, { craft: "Video" }],
  ["YT Atomic Gains", yt("UCit1DYz8CX_yLaTTdU7lubA"), 0, 60, { craft: "Video" }],
  ["YT GeekatPlay", yt("UCXClq3pt-M2_uiEvicCs7mQ"), 0, 60, { craft: "Video" }],
  ["YT FILM CRUX", yt("UC7Q94lm-leWvjgsWJ89qPdQ"), 0, 60, { craft: "Video" }],
  ["YT Albert Bozesan", yt("UCEIMmQErvGDLXpmlzp7L-yg"), 0, 60, { craft: "Video" }],
  ["YT Lines To Designs", yt("UC5fO6kQt1KvjmueTE_ILdWQ"), 0, 60, { craft: "Video" }],
  ["YT MattVidPro", yt("UC5Wz4fFacYuON6IKbhSa7Zw"), CR, 60],
  ["YT Futurepedia", yt("UC_RovKmk0OCbuZjA8f08opw"), CR, 60],
  // YouTube: animatie, personages en showcases
  ["YT Isa does AI", yt("UC7w-h_xk9cYZefKk-_JcKNg"), 0, 60, { craft: "Animation" }],
  ["YT Noble Goose", yt("UCfhWpTHR4xd9FexEJMMfBuQ"), 0, 60, { craft: "Animation" }],
  ["YT enigmatic_e", yt("UClSBolYONOzQjOzE4cMHfpw"), 0, 60, { craft: "Animation" }],
  ["YT Case Studio", yt("UCPi63xvTKx0S9WwOXXH5PXQ"), 0, 60, { craft: "Animation" }],
  ["YT Henry Daubrez", yt("UCvxoBwjLNByhIvPDSOCHNnw"), 0, 60, { kind: "Showcases", craft: "Animation" }],
  ["YT Wonder Studios", yt("UCkKTn6gTGiJNrIu9nONq2lg"), 0, 60, { kind: "Showcases", craft: "Video" }],
  ["YT Kavan the Kid", yt("UCMOiV-agwdaNxJENLQ_Sudg"), 0, 60, { kind: "Showcases", craft: "Video" }],
  ["YT The Dor Brothers", yt("UCNMK68M-Al4hRUcew07TnUA"), 0, 60, { kind: "Showcases", craft: "Video" }],
  ["YT Abandoned Films", yt("UC1R2q_TrFkCJvDBucYdRMPg"), 0, 60, { kind: "Showcases", craft: "Video" }],
  // YouTube: ComfyUI en open modellen
  ["YT pixaroma", yt("UCmMbwA-s3GZDKVzGZ-kPwaQ"), 0, 60, { craft: "Image" }],
  ["YT Olivio Sarikas", yt("UCCKx8mAHiFus-XYQLy_WnaA"), 0, 60, { craft: "Image" }],
  ["YT Nerdy Rodent", yt("UC4-5v-f-xKnbi1yaAuRSi_w"), 0, 60],
  ["YT Aitrepreneur", yt("UCEAbqW0HFB_UxZoUDO0kJBw"), 0, 60],
  ["YT Benji's AI Playground", yt("UCybCsobEq5NzKKIRkpVZjYQ"), 0, 60],
  ["YT The Local Lab", yt("UCakoySAD-vTqG9EjXhH5r7w"), 0, 60],
  ["YT Eye For AI", yt("UCmRg6NJrBxl8GWHv0DzYSiw"), 0, 60],
  ["YT Vantage with AI", yt("UC18hamBV4a3ibIVsr3WkwWg"), 0, 60, { craft: "Image" }],
  ["YT MDMZ", yt("UC8vOqCiMelDzID3_9lcUYXg"), 0, 60, { craft: "3D & VFX" }],
  ["YT SECourses", yt("UCKzrgTDEZjOolJAshjgvSKw"), CR, 60],
  ["YT Sebastian Kamph", yt("UCvKqTb-65iAmXK59sFNKINQ"), CR, 60],
  // YouTube: beeld (Midjourney, Nano Banana, Firefly)
  ["YT Glibatree", yt("UClDsKY7bVLdm0f65rd3oVmQ"), 0, 60, { craft: "Image" }],
  ["YT Thaeyne", yt("UCG_Zzg8o1RGl2oGFsBj-wSA"), 0, 60, { craft: "Image" }],
  ["YT Wade McMaster", yt("UCcCzzSbdw5-qmdF_NuTtb2w"), 0, 60, { craft: "Image" }],
  ["YT Jason Gandy", yt("UCXyUDRQ7UYrZQAe_TC-i4Xg"), 0, 60, { tool: "Firefly", craft: "Image" }],
  // YouTube: muziek, stem en geluid
  ["YT AI Tune Craft", yt("UC-hxTcyMK6e8aKwZxMQ6rGA"), 0, 60, { craft: "Audio & Music" }],
  ["YT AI With TechZnap", yt("UCNFrPN8weVeh4vUM3vCuS5Q"), 0, 60, { craft: "Audio & Music" }],
  ["YT Jeremiah The Stranger", yt("UCRDZKr0mytwBmMv88EmbYHA"), 0, 60, { craft: "Audio & Music" }],
  ["YT The Mix University", yt("UC6OHy6vSEMnA5h-iZrRkoww"), 0, 60, { craft: "Audio & Music" }],
  ["YT Adam Vincent", yt("UCcoieJ1GNmyW_dbDSs4syrw"), 0, 60, { craft: "Audio & Music" }],
  ["YT Andrew Huang", yt("UCdcemy56JtVTrsFIOoqvV8g"), AI, 60, { craft: "Audio & Music" }],
  ["YT LANDR", yt("UCoYkWZ08y9HVu0KDpdxF8MA"), AI, 60, { craft: "Audio & Music" }],
  ["YT iZotope", yt("UCFYLFu6j4hxl5vEnpl7hw3w"), AI, 60, { craft: "Audio & Music" }],
  ["YT Native Instruments", yt("UCwjiBFz7LuxYvmIRw5kChFA"), AI, 60, { craft: "Audio & Music" }],
  ["YT Splice", yt("UCb8xLPa5RP8TnCsU7E5ASKQ"), AI, 60, { craft: "Audio & Music" }],
  // YouTube: 3D, Gaussian splatting en VFX
  ["YT Olli Huttunen", yt("UCYIL1m3Tfa04IgwteS9EnYA"), 0, 60, { craft: "3D & VFX" }],
  ["YT Radiance Fields", yt("UCvxZ0tCKgCrrgfGu_175NIA"), 0, 60, { craft: "3D & VFX" }],
  ["YT PixelArtistry", yt("UCRGb8yCnI5-upL3hT4oiOZw"), 0, 60, { craft: "3D & VFX" }],
  ["YT Opusgeo", yt("UCYtfePpFbkOiTQHTl9TAeNw"), 0, 60, { craft: "3D & VFX" }],
  ["YT Corridor Crew", yt("UCSpFnDQr88xCZ80N-X7t0nQ"), AI, 60, { craft: "3D & VFX" }],
  ["YT Bilawal Sidhu", yt("UC7bGK0A1weWfNaRfO0hGVdg"), CR, 60, { craft: "3D & VFX" }],
  ["YT Two Minute Papers", yt("UCbfYPyITQ-7l4upoX8nvctg"), CR, 60],
  // YouTube: de tools zelf
  ["YT Kling AI", yt("UC1i21joJVJVVRUGUOGFEdVQ"), 0, 60, { tool: "Kling", craft: "Video" }],
  ["YT Dreamina", yt("UCUhRoJPTM-DscxsjxeYCnrw"), 0, 60, { tool: "Dreamina", craft: "Video" }],
  ["YT MAGI", yt("UCsg8eIUmiH2cfsRZQoWSWAA"), 0, 60, { tool: "MAGI", craft: "Video" }],
  ["YT Runway", yt("UCUBqu_z5uP0AZhYtuyFZB3g"), 0, 60, { tool: "Runway", craft: "Video" }],
  ["YT Luma AI", yt("UC45T0I4p7A3dI0XvhivafZQ"), 0, 60, { tool: "Luma", craft: "Video" }],
  ["YT Higgsfield AI", yt("UCh13OyDSm-Kb8ij3yZArtFg"), 0, 60, { tool: "Higgsfield", craft: "Video" }],
  ["YT MiniMax Hailuo", yt("UCyeTK0ROz21TZMouGfIlbRg"), 0, 60, { tool: "Hailuo", craft: "Video" }],
  ["YT Pika", yt("UC0SclYU4iiQRihtmDnak-gQ"), 0, 60, { tool: "Pika", craft: "Video" }],
  ["YT LTX", yt("UCJdJmUKPlfeCQdn3xshfdeA"), 0, 60, { tool: "LTX", craft: "Video" }],
  ["YT Vidu", yt("UChF9964qVeqdSL9MkzBwCig"), 0, 60, { tool: "Vidu", craft: "Video" }],
  ["YT PixVerse", yt("UCJoeb3B-z9P-co-XVpFmMaQ"), 0, 60, { tool: "PixVerse", craft: "Video" }],
  ["YT Midjourney", yt("UCldFPBqAVrok5DPUQeSMEqQ"), 0, 60, { tool: "Midjourney", craft: "Image" }],
  ["YT Ideogram", yt("UCCzxB2tPKnO3eb6Nk4Wiy5w"), 0, 60, { tool: "Ideogram", craft: "Image" }],
  ["YT Krea", yt("UC7Vnwia5cnhlbaA5bmZW-lA"), 0, 60, { tool: "Krea" }],
  ["YT Recraft", yt("UCzA1s-xikIANwlEXrOwk19w"), 0, 60, { tool: "Recraft", craft: "Design" }],
  ["YT Adobe Firefly", yt("UCPoZs42STdjL0-HMjw-PIqA"), 0, 60, { tool: "Firefly" }],
  ["YT Magnific", yt("UC9wPXN2TIWoUamqONb7v8Pw"), 0, 60, { tool: "Magnific" }],
  ["YT Topaz Labs", yt("UCRe2W-32N-_uStDULAEdyKA"), 0, 60, { tool: "Topaz" }],
  ["YT Stability AI", yt("UCrhOqMww3ItTHOKxtYM56cg"), 0, 60, { craft: "Image" }],
  ["YT ComfyUI", yt("UCsOXR1n2MR15vuK2htE5EkQ"), 0, 60, { tool: "ComfyUI" }],
  ["YT Suno", yt("UCB80OYIR33HGCc-_cT0AsUA"), 0, 60, { tool: "Suno", craft: "Audio & Music" }],
  ["YT ElevenLabs", yt("UC-ew9TfeD887qUSiWWAAj1w"), 0, 60, { tool: "ElevenLabs", craft: "Audio & Music" }],
  ["YT Moises", yt("UCJXRDLVjmrMe4GrRp0X7p5A"), 0, 60, { tool: "Moises", craft: "Audio & Music" }],
  ["YT Meshy", yt("UCz9e8s9x8QbyyYTGftoXn2g"), 0, 60, { tool: "Meshy", craft: "3D & VFX" }],
  ["YT Tripo", yt("UCUxEy0OUAdRja1OOdTNL6oQ"), 0, 60, { tool: "Tripo", craft: "3D & VFX" }],
  ["YT World Labs", yt("UChrAtfl7o4zpvkQMY6StcJg"), 0, 60, { tool: "World Labs", craft: "3D & VFX" }],
  ["YT OpenAI", yt("UCXZCJLdBC09xxGZ6gcdrc6A"), CR, 60],
  ["YT Google DeepMind", yt("UCP7jMXSY2xbc3KCAE0MHQ-A"), CR, 60],

  // vakbladen: film, VFX, animatie, design (alleen hun AI-berichten)
  ["CG Channel", "https://www.cgchannel.com/feed/", AI, 60, { craft: "3D & VFX" }],
  ["CGPress", "https://cgpress.org/feed", AI, 60, { craft: "3D & VFX" }],
  ["Digital Production", "https://digitalproduction.com/feed/", AI, 60, { craft: "3D & VFX" }],
  ["fxguide", "https://www.fxguide.com/feed/", AI, 60, { craft: "3D & VFX" }],
  ["befores & afters", "https://beforesandafters.com/feed/", AI, 60, { craft: "3D & VFX" }],
  ["80 Level", "https://80.lv/feed/", AI, 60, { craft: "3D & VFX" }],
  ["BlenderNation", "https://www.blendernation.com/feed/", AI, 60, { craft: "3D & VFX" }],
  ["Cartoon Brew", "https://www.cartoonbrew.com/feed", AI, 60, { craft: "Animation" }],
  ["AWN", "https://www.awn.com/rss.xml", AI, 60, { craft: "Animation" }],
  ["Motionographer", "https://motionographer.com/feed/", AI, 60, { craft: "Animation" }],
  ["No Film School", "https://nofilmschool.com/rss.xml", AI, 60, { craft: "Video" }],
  ["ProVideo Coalition", "https://www.provideocoalition.com/feed/", AI, 60, { craft: "Video" }],
  ["CineD", "https://www.cined.com/feed/", AI, 60, { craft: "Video" }],
  ["PetaPixel", "https://petapixel.com/feed/", AI, 60, { craft: "Image" }],
  ["Creative Bloq", "https://www.creativebloq.com/feeds/all", AI, 60, { craft: "Design" }],
  ["Creative Boom", "https://www.creativeboom.com/feed/", AI, 60, { craft: "Design" }],
  ["designboom", "https://www.designboom.com/feed/", AI, 60, { craft: "Design" }],
  ["Dezeen", "https://www.dezeen.com/feed/", AI, 60, { craft: "Design" }],
  ["Digital Arts", "https://www.digitalartsonline.co.uk/rss", AI, 60, { craft: "Design" }],
  ["Adweek AI", "https://www.adweek.com/category/artificial-intelligence/feed/", AI, 60, { kind: "Industry", craft: "Design" }],
  // Hollywood en AI
  ["Deadline AI", "https://deadline.com/tag/artificial-intelligence/feed/", 0, 60, { kind: "Industry", craft: "Video" }],
  ["Hollywood Reporter AI", "https://www.hollywoodreporter.com/t/artificial-intelligence/feed/", 0, 60, { kind: "Industry", craft: "Video" }],
  ["Variety AI", "https://variety.com/t/artificial-intelligence/feed/", 0, 60, { kind: "Industry", craft: "Video" }],
  ["TheWrap AI", "https://www.thewrap.com/category/ai/feed/", AI, 60, { kind: "Industry", craft: "Video" }],
  // muziek en audio (alleen hun AI-berichten)
  ["Production Expert", "https://www.production-expert.com/production-expert-1?format=rss", AI, 60, { craft: "Audio & Music" }],
  ["Music Business Worldwide", "https://www.musicbusinessworldwide.com/feed/", AI, 60, { kind: "Industry", craft: "Audio & Music" }],
  ["Digital Music News", "https://www.digitalmusicnews.com/feed/", AI, 60, { kind: "Industry", craft: "Audio & Music" }],
  ["Music Ally", "https://musically.com/feed/", AI, 60, { kind: "Industry", craft: "Audio & Music" }],
  ["Billboard", "https://www.billboard.com/feed/", AI, 60, { kind: "Industry", craft: "Audio & Music" }],
  ["MusicRadar", "https://www.musicradar.com/rss", AI, 60, { craft: "Audio & Music" }],
  ["CDM", "https://cdm.link/feed/", AI, 60, { craft: "Audio & Music" }],
  ["Attack Magazine", "https://www.attackmagazine.com/feed/", AI, 60, { craft: "Audio & Music" }],
  ["MusicTech", "https://musictech.com/feed/", AI, 60, { craft: "Audio & Music" }],
  ["Rekkerd", "https://rekkerd.org/feed/", AI, 60, { craft: "Audio & Music" }],
  ["Synthtopia", "https://www.synthtopia.com/feed/", AI, 60, { craft: "Audio & Music" }],
  ["Mixmag", "https://mixmag.net/rss.xml", AI, 60, { craft: "Audio & Music" }],
  ["DJ Mag", "https://djmag.com/feed", AI, 60, { craft: "Audio & Music" }],
  ["DJ TechTools", "https://djtechtools.com/feed/", AI, 60, { craft: "Audio & Music" }],
  ["Sound On Sound", "https://www.soundonsound.com/rss.xml", AI, 60, { craft: "Audio & Music" }],
  ["Gearnews", "https://www.gearnews.com/feed/", AI, 60, { craft: "Audio & Music" }],

  // algemeen AI-nieuws: creatieve berichten (lanceringen van Veo, Sora, Kling enz.) ook onder Creative, de rest onder All AI news
  ["TechCrunch AI", "https://techcrunch.com/category/artificial-intelligence/feed/", CR],
  ["The Verge AI", "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", CR],
  ["Wired AI", "https://www.wired.com/feed/tag/ai/latest/rss", CR],
  ["MIT Technology Review", "https://www.technologyreview.com/topic/artificial-intelligence/feed", CR],
  ["Ars Technica AI", "https://arstechnica.com/ai/feed/", CR],
  ["The Decoder", "https://the-decoder.com/feed/", CR],
  ["Unite.AI", "https://www.unite.ai/feed/", CR],
  ["OpenAI", "https://openai.com/news/rss.xml", CR, 60, { tool: "ChatGPT" }],
  ["Google AI", "https://blog.google/technology/ai/rss/", CR],
  ["Google DeepMind", "https://deepmind.google/blog/rss.xml", CR],
  ["Hugging Face", "https://huggingface.co/blog/feed.xml", CR],
  ["NVIDIA", "https://blogs.nvidia.com/feed/", AI | CR],
  ["Product Hunt", "https://www.producthunt.com/feed?category=artificial-intelligence", CR],

  // nieuwszoekopdrachten (alleen creatieve berichten): video en film
  ...[
    "Kling AI", "Kling video model", "Seedance ByteDance", "Seedance OR Hailuo AI video", "Seedream ByteDance", "Google Veo", "Veo 3 video",
    "Sora OpenAI video", "Sora 2", "Runway AI video", "Runway Gen-4 OR Runway Aleph", "Luma AI Dream Machine", "Luma Ray video",
    "Pika AI video", "Minimax Hailuo video", "Higgsfield AI", "Wan video model", "LTX Studio", "Hedra AI", "Moonvalley AI", "Vidu AI video",
    "PixVerse AI", "Sand AI MAGI video", "Gemini Omni video", "Tencent Hunyuan video OR Hunyuan3D", "Midjourney video", "Adobe Firefly video",
    "Krea video", "AI video generator", "text to video AI", "text to video model", "AI video editing", "CapCut AI", "Topaz video AI",
    "AI lip sync", "AI avatar", "AI avatar video HeyGen OR Synthesia",
    // film, animatie, reclame
    "AI animation", "AI animation studio", "AI animated film", "AI cartoon", "AI short film", "AI filmmaker", "AI VFX", "AI VFX film",
    "AI film festival", "Hollywood AI", "AI generated commercial", "AI ad campaign", "AI music video", "AI motion graphics", "AI storyboard",
    "AI 3D animation",
    // beeld en design
    "Midjourney", "Flux AI image", "Stable Diffusion", "Adobe Firefly AI", "AI image generator", "Nano Banana Google image", "ChatGPT Images",
    "Krea AI OR Ideogram", "Ideogram AI", "Recraft AI", "Leonardo AI", "Qwen Image Alibaba", "Freepik AI", "ComfyUI", "Civitai", "AI art",
    "AI photography", "AI design tool", "Canva AI OR Figma AI", "Claude Design",
    // 3D
    "AI 3D model generator", "Gaussian splatting", "Meshy OR Tripo OR World Labs 3D",
    // modellen en ranglijsten
    "Artificial Analysis video arena OR LMArena image", "AI creative tools", "AI lawsuit copyright",
    // muziek, stem en geluid
    "Suno AI", "Suno AI music", "Udio AI", "Udio AI music", "ElevenLabs", "ElevenLabs music", "ElevenLabs voice", "AI music",
    "AI music generator", "AI music video generator", "Stable Audio", "Google Lyria", "AI song", "AI music copyright", "AI music lawsuit",
    "AI music label deal", "Spotify AI", "AI artist streaming", "AI mastering", "AI mixing plugin", "AI stem separation", "AI DJ",
    "AI beat maker", "AI vocals", "AI singing voice", "AI voice clone", "AI voice cloning", "text to speech model", "AI sound effects",
    "AI audio plugin", "Ableton AI", "FL Studio AI", "Splice AI", "LANDR AI", "iZotope AI", "Mureka AI", "Riffusion", "AI music producer",
    "AI podcast",
  ].map((q) => ["Bing", bn(q), AI | CR]),

  // ---- All AI news: het gewone AI-nieuws (creatieve berichten hieruit staan ook onder Creative) ----
  ["AI News", "https://www.artificialintelligence-news.com/feed/", CR],
  ["MarkTechPost", "https://www.marktechpost.com/feed/", CR],
  ["KDnuggets", "https://www.kdnuggets.com/feed", CR],
  ["AWS Machine Learning", "https://aws.amazon.com/blogs/machine-learning/feed/", CR],
  ["GitHub Blog", "https://github.blog/feed/", AI | CR],
  ["Simon Willison", "https://simonwillison.net/atom/everything/", AI | CR],
  ["Hacker News", "https://hnrss.org/newest?q=AI+OR+LLM+OR+GPT+OR+Claude&points=40", CR],
  ["Digital Trends", "https://www.digitaltrends.com/feed/", AI | CR],
  ["arXiv cs.AI", "https://rss.arxiv.org/rss/cs.AI", GEN, 25],
  ["Variety Digital", "https://variety.com/v/digital/feed/", AI],
  ["Hollywood Reporter Digital", "https://www.hollywoodreporter.com/c/business/digital/feed/", AI],

  // Claude en Anthropic
  ["Anthropic", "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_news.xml", CR, 20, { tool: "Claude" }],
  ["Anthropic Engineering", "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_engineering.xml", CR, 10, { tool: "Claude" }],
  ["Anthropic Research", "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_research.xml", CR, 10, { tool: "Claude" }],
  ["Claude Code releases", "https://github.com/anthropics/claude-code/releases.atom", CR, 10, { tool: "Claude" }],
  ["YT Anthropic", yt("UCrDwWp7EBBv4NwvScIpBDOA"), CR | T, 60, { tool: "Claude" }],
  ["DEV Claude", "https://dev.to/feed/tag/claude", CR],
  ["DEV Claude Code", "https://dev.to/feed/tag/claudecode", CR, 60, { tool: "Claude" }],
  ["DEV Anthropic", "https://dev.to/feed/tag/anthropic", CR],
  ["Medium Claude", "https://medium.com/feed/tag/claude-ai", CR],
  ["Medium Claude Code", "https://medium.com/feed/tag/claude-code", CR, 60, { tool: "Claude" }],
  // ChatGPT en OpenAI
  ["OpenAI Community", "https://community.openai.com/c/announcements/6.rss", CR, 15, { tool: "ChatGPT" }],
  ["DEV ChatGPT", "https://dev.to/feed/tag/chatgpt", CR],
  ["DEV OpenAI", "https://dev.to/feed/tag/openai", CR],
  ["Medium ChatGPT", "https://medium.com/feed/tag/chatgpt", CR],
  ["Medium ChatGPT Prompts", "https://medium.com/feed/tag/chatgpt-prompts", CR],
  ["Medium OpenAI", "https://medium.com/feed/tag/openai", CR],
  // prompts
  ["DEV Prompt Engineering", "https://dev.to/feed/tag/promptengineering", CR],
  ["Medium Prompt Engineering", "https://medium.com/feed/tag/prompt-engineering", CR],

  // YouTube: algemene AI-kanalen
  ["YT Matt Wolfe", yt("UChpleBmo18P08aKCIgti38g"), CR | T],
  ["YT AI Explained", yt("UCNJ1Ymd5yFuUPtn21xtRbbw"), CR | T],
  ["YT Wes Roth", yt("UCqcbQf6yw5KzRoDDcZ_wBSw"), CR | T],
  ["YT Matthew Berman", yt("UCawZsQWqfGSbCI5yjkdVkTA"), CR | T],
  ["YT bycloud", yt("UCgfe2ooZD3VJPB6aJAnuQng"), CR | T],
  ["YT All About AI", yt("UCR9j1jqqB5Rse69wjUnbYwA"), CR | T],
  ["YT The AI Advantage", yt("UCHhYXsLBEVVnbvsq57n1MTQ"), CR | T],
  ["YT AICodeKing", yt("UC0m81bQuthaQZmFbXEY9QSw"), CR | T],
  ["YT Cole Medin", yt("UCMwVTLZIRRUyyVrkjDpn4pA"), CR | T],
  ["YT IndyDevDan", yt("UC_x36zCEGilGpB1m-V4gmjg"), CR | T],
  ["YT Fireship", yt("UCsBjURrPoezykLs9EqgamOA"), AI | CR | T],
  ["YT WorldofAI", yt("UC2WmuBuFq6gL08QYG-JjXKw"), CR | T],
  ["YT TheAIGRID", yt("UCbY9xX3_jW5c2fjlZVBI4cg"), CR | T],
  ["YT AI Search", yt("UCIgnGlGkVRhd4qNFcEwLL4A"), CR | T],
  // YouTube: makers en muziek van de vorige versie
  ["YT Prompt Muse", yt("UCP2RXiW0zYz7N2CnR9ANRCQ"), 0, 60],
  ["YT Purz", yt("UCzkUNNsV1TYuf6U_wGnMlnw"), AI, 60, { craft: "Animation" }],
  ["YT Udio", yt("UC4GZf6ElzDsCWiDN7ql9CZw"), 0, 60, { tool: "Udio", craft: "Audio & Music" }],
  ["YT Venus Theory", yt("UCzsd4-oyHhNbAXfceOQ5HTw"), AI, 60, { craft: "Audio & Music" }],
  ["YT MusicTech", yt("UCJuecBTF7-qEKzvNoe-9jDw"), AI, 60, { craft: "Audio & Music" }],
  ["YT DJ TechTools", yt("UCkZQQVgNUToyz5bocyA-cog"), AI, 60, { craft: "Audio & Music" }],
  ["YT MusicRadar", yt("UCxV9Giax10UB9CoMbRU0ZSw"), AI, 60, { craft: "Audio & Music" }],

  // nieuwsbrieven
  ["NL The Rundown AI", "https://www.therundown.ai/feed", CR],
  ["NL Ben's Bites", "https://www.bensbites.com/feed", CR],
  ["NL Latent Space", "https://latent.space/feed", CR],
  ["NL Import AI", "https://importai.substack.com/feed", CR],
  ["NL One Useful Thing", "https://www.oneusefulthing.org/feed", CR],
  ["NL Last Week in AI", "https://lastweekin.ai/feed", CR],
  ["NL Interconnects", "https://www.interconnects.ai/feed", CR],
  ["NL Understanding AI", "https://www.understandingai.org/feed", CR],
  ["NL TLDR AI", "https://tldr.tech/api/rss/ai", CR],
  ["NL The Neuron", "https://www.theneurondaily.com/feed", CR],
  // Bluesky
  ["BS Simon Willison", "https://bsky.app/profile/simonwillison.net/rss", AI | CR],
  ["BS Ethan Mollick", "https://bsky.app/profile/emollick.bsky.social/rss", AI | CR],
  ["BS Nathan Lambert", "https://bsky.app/profile/natolambert.bsky.social/rss", AI | CR],
  ["BS Gary Marcus", "https://bsky.app/profile/garymarcus.bsky.social/rss", AI | CR],
  ["BS Hugging Face", "https://bsky.app/profile/huggingface.bsky.social/rss", AI | CR],
  ["BS Jeremy Howard", "https://bsky.app/profile/howard.fm/rss", AI | CR],
  // Nederlands
  ["Tweakers", "https://tweakers.net/feeds/nieuws.xml", AI | CR],
  ["Bing NL", bnl("kunstmatige intelligentie"), CR],
  ["Bing NL", bnl("AI"), CR],

  // nieuwszoekopdrachten: het gewone AI-nieuws
  ...[
    // Claude en ChatGPT
    "Claude AI", "Claude Code", "Claude Code tips", "Claude prompts", "Claude skills Anthropic", "Claude Opus OR Claude Sonnet", "Anthropic Claude",
    "Claude Anthropic new model", "OpenAI ChatGPT", "ChatGPT update", "ChatGPT tips", "ChatGPT prompts", "ChatGPT new feature", "ChatGPT agent",
    "OpenAI new model", "OpenAI GPT", "OpenAI Codex", "prompt engineering",
    // modellen en bedrijven
    "Google Gemini", "Gemini update", "Meta Llama AI", "DeepSeek", "Mistral AI", "xAI Grok", "Hugging Face", "AI model release",
    "open source AI model", "generative AI", "artificial intelligence",
    // programmeren
    "Cursor AI", "GitHub Copilot", "AI coding", "vibe coding", "Lovable OR Replit AI", "Windsurf AI coding", "AI developer tools",
    // agents, zaken, chips, regels, onderzoek
    "AI agents", "AI agents enterprise", "AI browser", "AI startup funding", "Nvidia AI", "AI chips", "AI data center", "AI regulation",
    "EU AI Act", "AI safety", "AI robots humanoid", "AI research breakthrough",
  ].map((q) => ["Bing", bn(q), CR]),
];

// soort bericht (op de titel): de eerste regel die past wint
const KINDS = [
  ["Tutorials", /\b(how to|how i|tutorial|guide|workflow|pipeline|step[- ]by[- ]step|beginners?|full course|course|lessons?|explained|masterclass|walkthrough|crash course|setup|install(ing|ation)?|in comfyui|learn|in (minutes|seconds)|master (your|a)|add \w+ \w* ?to (any|your)|(make|create|build|turn|fix|animate|edit|train|generate|get) (a|an|your|any|consistent|cinematic|realistic|long|viral|perfect|ai)\b)/i],
  ["Reviews", /\b(vs\.?|versus|reviews?|reviewed|tests?|tested|testing|i tried|we tried|comparisons?|compared|compare|benchmarks?|hands[- ]on|first look|worth it|ranked|shootout|face[- ]off|(the |new )?best (ai|new|free|cheap)|cheap(est)?|switching to|should you|is (it )?(nuts|insane|incredible|crazy|actually|worth))\b/i],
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
// tools: de knoppen op de site (volgorde = belangrijkheid bij gelijk aantal)
const TOOLS = [
  ["Kling", /\bkling\b/i], ["Seedance", /\bseedance\b/i], ["Veo", /\b(google veo|veo[- ]?\d(\.\d)?)\b/i], ["Sora", /(?<![@\w.])sora\b(?![._])(?!:? (de|da|and riku|kingdom))/i],
  ["Runway", /\brunway(ml)?\b(?! (to|for|of|through|into|until|show|model|walk)\b)/i], ["MAGI", /\bmagi[- ]?\d\b/i], ["Luma", /\b(luma|dream machine)\b/i],
  ["Hailuo", /\b(hailuo|minimax)\b/i], ["Wan", /\b(wan ?2(\.\d)?|wan2gp|wan video|alibaba wan)\b/i], ["Higgsfield", /\bhiggsfield\b/i],
  ["Pika", /\bpika\b/i], ["LTX", /\bltx/i], ["Vidu", /\bvidu\b/i], ["PixVerse", /\bpixverse\b/i], ["Hunyuan", /\bhunyuan/i],
  ["Moonvalley", /\b(moonvalley|marey)\b/i], ["Dreamina", /\bdreamina\b/i],
  ["Midjourney", /\b(midjourney|niji ?\d?)\b/i], ["Nano Banana", /\bnano banana\b/i], ["Flux", /\b(?<!in |of )flux\b/i],
  ["Seedream", /\bseedream\b/i], ["GPT Image", /\b(gpt[- ]image|chatgpt images?|dall-?e)\b/i], ["Ideogram", /\bideogram\b/i],
  ["Krea", /\bkrea\b/i], ["Recraft", /\brecraft\b/i], ["Firefly", /\bfirefly\b/i], ["Magnific", /\b(magnific|freepik)\b/i],
  ["Leonardo", /\bleonardo(\.ai| ai)\b/i], ["Stable Diffusion", /\b(stable diffusion|sdxl)\b/i], ["Qwen Image", /\bqwen[- ]?image\b/i],
  ["ComfyUI", /\bcomfy(ui)?\b/i], ["Topaz", /\btopaz\b/i],
  ["Suno", /\bsuno\b/i], ["Udio", /\budio\b/i], ["ElevenLabs", /\beleven ?labs\b/i], ["Lyria", /\blyria\b/i], ["Moises", /\bmoises\b/i],
  ["Meshy", /\bmeshy\b/i], ["Tripo", /\btripo\b/i], ["World Labs", /\bworld labs\b/i],
  ["Gemini", /\bgemini\b/i], ["ChatGPT", /\b(chatgpt|openai)\b/i],
  ["Claude", /\b(anthropic|(?<!jean[- ])claude(?! (monet|debussy|shannon|lelouch|makelele|chabrol|rains|van damme)))\b/i],
  ["Copilot", /\bcopilot\b/i], ["Cursor", /\b(cursor (ai|ide|editor|agents?|composer|cli|\d(\.\d+)?)|anysphere)\b/i], ["DeepSeek", /\bdeepseek\b/i],
  ["Llama", /\b(llama[- ]?\d(\.\d)?|meta llama|meta ai)\b/i], ["Grok", /\b(grok[- ]?\d?(\.\d)?|xai)\b/i], ["Mistral", /\bmistral\b/i],
  ["Perplexity", /\bperplexity\b/i], ["Qwen", /\bqwen(?![- ]?image)/i],
];
// chatbots en algemene AI: zo'n tool noemen maakt een bericht nog niet creatief
const GENERAL = new Set(["Gemini", "ChatGPT", "Claude", "Copilot", "Cursor", "DeepSeek", "Llama", "Grok", "Mistral", "Perplexity", "Qwen"]);
// onderwerpen voor All AI news (zoals op de vorige versie van de site)
const TOPICS = [
  ["Code", /\b(cod(e|ing|er)s?|developers?|programm\w*|cursor|copilot|github|claude code|codex|windsurf|replit|lovable|bolt|vibe coding|ide|sdk|api|open[- ]source|python|javascript)\b/i],
  ["Models & Chatbots", /\b(gpt[- ]?\d\w*|chatgpt|claude|gemini|llama|mistral|deepseek|qwen|grok|llms?|language models?|chatbots?|reasoning model|frontier model|opus|sonnet)\b/i],
  ["Agents & Automation", /\b(agents?|agentic|automat\w*|workflows?|mcp|computer use|assistants?)\b/i],
  ["Business & Funding", /\b(funding|raises?|raised|acqui\w+|ipo|valuation|billion|million|invest\w*|startup|revenue|layoffs?|deal|partnership)\b/i],
  ["Research", /\b(paper|research\w*|arxiv|benchmark|study|scientists?|breakthrough|dataset)\b/i],
  ["Hardware & Chips", /\b(nvidia|gpus?|chips?|tpu|data ?cent(er|re)s?|semiconductor|amd|intel|blackwell)\b/i],
  ["Policy & Safety", /\b(regulat\w*|laws?|ai act|safety|copyright|lawsuit|sued|court|policy|ethic\w*|privacy|deepfakes?|government|ban)\b/i],
  ["Robotics", /\b(robot\w*|humanoid|self-driving|autonomous vehicles?|waymo|tesla)\b/i],
  ["Prompts", /\b(prompts?|prompting|prompt engineering)\b/i],
];
const TOOL_CRAFT = {
  Kling: "Video", Seedance: "Video", Veo: "Video", Sora: "Video", Runway: "Video", MAGI: "Video", Luma: "Video", Hailuo: "Video", Wan: "Video",
  Higgsfield: "Video", Pika: "Video", LTX: "Video", Vidu: "Video", PixVerse: "Video", Moonvalley: "Video", Dreamina: "Video",
  Midjourney: "Image", "Nano Banana": "Image", Flux: "Image", Seedream: "Image", "GPT Image": "Image", Ideogram: "Image", Krea: "Image",
  Recraft: "Image", Firefly: "Image", Magnific: "Image", Leonardo: "Image", "Stable Diffusion": "Image", "Qwen Image": "Image",
  Suno: "Audio & Music", Udio: "Audio & Music", ElevenLabs: "Audio & Music", Lyria: "Audio & Music", Moises: "Audio & Music",
  Meshy: "3D & VFX", Tripo: "3D & VFX", "World Labs": "3D & VFX", Hunyuan: "3D & VFX",
};
// creatief zonder vak of tool: makers, de film- en muziekwereld, rechten
const CREATIVE_HINT = /\b(artists?|musicians?|songwriters?|actors?|voice actors?|animators?|illustrators?|photographers?|filmmakers?|(content|video|youtube|tiktok|music|digital|ugc) creators?|creator economy|hollywood|record labels?|music industry|film industry|creative (industr\w*|work|professionals?|tools?|agenc\w*)|copyright)\b/i;
const AI_RE = /\b(ai|a\.i\.|artificial intelligence|kunstmatige intelligentie|machine learning|neural|llms?|gpt\w*|chatgpt|claude|gemini|openai|anthropic|deepmind|generative|genai|copilot|midjourney|runway|stable diffusion|diffusion model|agents?|agentic)\b/i;

const ent = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const decode = (s = "") => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&(\w+);/g, (m, n) => ent[n] ?? m);
const strip = (s = "") => decode(decode(s)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (x, n) => x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i"))?.[1];
const attr = (x, n, a) => x.match(new RegExp(`<${n}\\b[^>]*\\b${a}=["']([^"']+)["']`, "i"))?.[1];
const shorten = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s);
const DATE_TITLE = /^((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2},? \d{4}|\d{4}-\d\d-\d\d|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2})$/i;
const VERSION_TITLE = /^(version )?v?\d+(\.\d+)+[\w.\-]*$/i;
// andere schriften (Cyrillisch, Japans, Chinees, Koreaans, Arabisch/Perzisch, Hebreeuws, Hindi, Thai) en veelvoorkomende Franse/Spaanse/Duitse/Italiaanse woordjes
const OTHER_SCRIPT = /[Ѐ-ӿ֐-׿؀-ۿऀ-ॿ฀-๿぀-ヿ一-鿿가-힯]/;
const OTHER_WORDS = /\b(de|le|les|des|pour|une|est|avec|dans|sur|el|los|las|para|una|con|del|da|dos|das|em|não|der|die|und|mit|ist|il|di|che|per|nel)\b/gi;

function parse(xml, source, filter = 0, max = 60, meta = {}) {
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>|<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  const out = [];
  for (const b of blocks.slice(0, max)) {
    let title = strip(tag(b, "title"));
    let link = decode(tag(b, "link") ?? "").trim();
    if (!link || link.startsWith("<")) link = decode(attr(b, "link", "href") ?? "");
    const raw = tag(b, "content:encoded") ?? tag(b, "description") ?? tag(b, "summary") ?? tag(b, "content") ?? "";
    let text = strip(raw).slice(0, 280);
    const date = new Date(strip(tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated") ?? tag(b, "dc:date") ?? ""));
    let img = decode(attr(b, "media:content", "url") ?? attr(b, "media:thumbnail", "url") ?? (/<enclosure[^>]+image/i.test(b) ? attr(b, "enclosure", "url") : null)
      ?? decode(raw).match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ?? "");
    let src = source;
    if (source.startsWith("Bing")) {
      src = strip(tag(b, "News:Source")) || src;
      try { link = new URL(link).searchParams.get("url") || link; } catch {}
      const bi = decode(tag(b, "News:Image") ?? ""); if (bi) img = bi.replace(/^http:/, "https:") + "&w=640&h=360&c=14";
    }
    if (source.startsWith("YT ")) { src = source.slice(3) + " · YouTube"; const vid = tag(b, "yt:videoId"); img = vid ? `https://i.ytimg.com/vi/${vid.trim()}/hqdefault.jpg` : img; text = strip(tag(b, "media:description") ?? "").slice(0, 280); }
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
    const hay = filter & T ? title : title + " " + text;
    const tools = TOOLS.filter(([, re]) => re.test(hay)).map(([n]) => n);
    if (meta.tool && !tools.includes(meta.tool)) tools.unshift(meta.tool);
    // moet over AI gaan: het woord AI (of iets vergelijkbaars), of een creatieve AI-tool zoals Kling of Suno
    if ((filter & AI) && !AI_RE.test(hay) && !tools.some((t) => !GENERAL.has(t))) continue;
    const set = new Set(CRAFTS.filter(([, re]) => re.test(hay)).map(([n]) => n));
    for (const t of tools) if (TOOL_CRAFT[t]) set.add(TOOL_CRAFT[t]);
    if (!set.size && meta.craft) set.add(meta.craft);
    const crafts = CRAFTS.map(([n]) => n).filter((n) => set.has(n));
    // creatief? creatieve bronnen altijd; bij algemene bronnen moet het bericht zelf over creatie gaan (een vak, een creatieve tool, makers)
    const cr = !(filter & GEN) && (!(filter & CR) || crafts.length > 0 || tools.some((t) => !GENERAL.has(t)) || CREATIVE_HINT.test(hay));
    const topics = TOPICS.filter(([, re]) => re.test(hay)).map(([n]) => n);
    if (source.startsWith("YT ")) topics.push("YouTube");
    else if (source.startsWith("BS ") || source === "Product Hunt" || source === "Hacker News") topics.push("Social");
    else if (source.startsWith("NL ")) topics.push("Newsletters");
    if (source === "Bing NL" || source === "Tweakers") topics.push("Dutch");
    const kind = source.endsWith(" releases") ? "New models" : (KINDS.find(([, re]) => re.test(title)) ?? [meta.kind ?? "News"])[0];
    out.push({ title, link, text, img: img.startsWith("http") ? img : "", source: src, feed: source, date: isNaN(date) ? null : date.toISOString(), kind, crafts, tools, topics, cr, yt: source.startsWith("YT ") });
  }
  return out;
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
async function get(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml, */*" }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.text();
}

const CACHE_FILE = path.join(ROOT, "cache.json");
let cache = null, cacheAt = 0, busy = null;
try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")); cacheAt = Date.parse(cache.updated); } catch {}
async function load() {
  const t0 = Date.now(), status = [];
  // per site na elkaar (anders krijg je "te veel verzoeken"), verschillende sites tegelijk
  const one = async ([name, url, filter, max, meta]) => {
    for (let tries = 0; ; tries++) {
      try { const items = parse(await get(url), name, filter, max, meta); status.push({ name, url, ok: true, n: items.length }); return items; }
      catch (e) {
        if (tries < 2 && /429|abort|timeout/i.test(String(e.message))) { await wait(3000 * (tries + 1)); continue; }
        status.push({ name, url, ok: false, error: String(e.message || e) }); return [];
      }
    }
  };
  const hosts = Map.groupBy(FEEDS, (f) => new URL(f[1]).host);
  const res = (await Promise.all([...hosts.values()].map(async (list) => {
    const out = []; for (const f of list) { out.push(await one(f)); if (list.length > 1) await wait(700); } return out.flat();
  })));
  const seen = new Map();
  for (const it of res.flat()) {
    const k = it.title.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 70), old = seen.get(k);
    if (!old) seen.set(k, it);
    else {
      if (!old.img && it.img) old.img = it.img; if (!old.text && it.text) old.text = it.text;
      for (const t of it.tools) if (!old.tools.includes(t)) old.tools.push(t);
      for (const c of it.crafts) if (!old.crafts.includes(c)) old.crafts.push(c);
      for (const t of it.topics) if (!old.topics.includes(t)) old.topics.push(t);
      old.cr ||= it.cr;
    }
  }
  const items = [...seen.values()];
  for (const it of items) if (!it.img && imgs[it.link]) it.img = imgs[it.link];
  items.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  cluster(items);
  if (items.length < 50 && cache) return cache;   // mislukte ronde: oude houden
  cache = { updated: new Date().toISOString(), ms: Date.now() - t0, count: items.length, items, status }; cacheAt = Date.now();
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
  for (const f of fs.readdirSync(path.join(ROOT, "public")).filter((f) => /^(ui-[\w-]+|tools)\.json$/.test(f)).sort()) h.update(fs.readFileSync(path.join(ROOT, "public", f)));
  return h.digest("hex").slice(0, 10); };
// de eerste 16 creatieve berichten en de eerste 16 van alles zitten al in de pagina, zodat die meteen iets laat zien;
// de tool-uitleg (public/tools.json) gaat er ook in, die gebruikt de server ook voor de eenvoudige samenvatting
const page = () => {
  let c = 0;
  const firstItems = cache ? cache.items.filter((i, n) => (i.cr && c++ < 16) || n < 16) : [];
  const first = cache ? JSON.stringify({ ...cache, items: firstItems, status: [], partial: true }).replace(/</g, "\\u003c") : "null";
  const tools = JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, "public", "tools.json"), "utf8"))).replace(/</g, "\\u003c");
  // always replace with a function: with a plain string, JavaScript would treat $` $' $& in a headline as "paste a piece of the page here"
  const src = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), v = JSON.stringify(pageVersion());
  const html = src.replace("/*TOOLS*/{}", () => tools).replace("/*FIRST*/null", () => first).replace('/*V*/""', () => v);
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
    "frame-src https://www.youtube-nocookie.com https://www.youtube.com", "connect-src 'self'", "manifest-src 'self'", "worker-src 'self'", "media-src 'self'",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"].join("; ");
  return "/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n"
    + "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\n  Cross-Origin-Opener-Policy: same-origin-allow-popups\n  Content-Security-Policy: " + csp + "\n";
};

// node server.mjs --build  ->  statische site in dist/ (voor Cloudflare)
if (process.argv.includes("--build")) {
  await refresh();
  const out = path.join(ROOT, "dist"); fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "news.json"), JSON.stringify({ ...cache, v: pageVersion() }));
  fs.writeFileSync(path.join(out, "today.json"), JSON.stringify(todayFile()));
  fs.writeFileSync(path.join(out, "launches.json"), JSON.stringify(launchesFile()));
  // vingerafdruk van elke kop + intro (met " nl" voor Nederlandse bronnen): de Worker vertaalt alleen tekst die echt van de site komt
  const fp = (i) => crypto.createHash("sha256").update(i.title + "\n" + (i.text || ""), "utf8").digest("hex").slice(0, 24) + (i.topics?.includes("Dutch") ? " nl" : "");
  fs.writeFileSync(path.join(out, "tk.txt"), "\n" + cache.items.map(fp).join("\n") + "\n");
  const html = page();
  fs.writeFileSync(path.join(out, "index.html"), html);
  // vaste bestanden: de service worker (meldingen), het app-manifest en de pictogrammen
  for (const f of fs.readdirSync(path.join(ROOT, "public"))) fs.copyFileSync(path.join(ROOT, "public", f), path.join(out, f));
  // de pagina zelf altijd even nagaan bij de server (dan zie je na een update meteen de nieuwe versie); het nieuws mag 5 minuten bewaard worden, de letters een week
  fs.writeFileSync(path.join(out, "_headers"), securityHeaders(html) + "/news.json\n  Cache-Control: public, max-age=300\n/today.json\n  Cache-Control: public, max-age=300\n/launches.json\n  Cache-Control: no-cache\n/\n  Cache-Control: no-cache\n/sw.js\n  Cache-Control: no-cache\n/font-*\n  Cache-Control: public, max-age=604800\n");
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
    const type = { ".js": "text/javascript", ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json; charset=utf-8", ".txt": "text/plain; charset=utf-8" }[path.extname(file)] ?? "application/octet-stream";
    res.writeHead(200, { "Content-Type": type }); return res.end(fs.readFileSync(file));
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(page());
// alleen bereikbaar vanaf deze computer, niet vanaf het netwerk
}).listen(PORT, "127.0.0.1", () => { console.log(`Creative AI News draait op http://localhost:${PORT}`); news(); setInterval(refresh, CACHE_MIN * 60e3); });
