// ainevia.com/@Name before the page exists (the Worker shows /maker-soon/ for it; 15 December 2026, Rodney's wish):
// the maker who just sent in work lands here. Thank you, the status, how it goes, keep the address, share it already.
// Everything comes from the address itself and from what this browser remembered when it sent in (localStorage "myPage"); nothing from the server.
(() => {
  const t = (k, en, p) => (window.aiT ? window.aiT(k, en, p) : en);
  const OK = /^[\w][\w.-]{1,59}$/;
  let name = ""; try { name = decodeURIComponent(location.pathname.replace(/^\/(?:@|%40)/, "").replace(/\/$/, "")); } catch {}
  if (!OK.test(name)) return;
  let mine = null; try { const m = JSON.parse(localStorage.getItem("myPage") || "null"); if (m && typeof m.p === "string" && m.p.toLowerCase() === name.toLowerCase()) { mine = m; name = m.p; } } catch {}
  const url = "https://ainevia.com/@" + name, $ = (s) => document.querySelector(s);
  const phone = matchMedia("(pointer:coarse)").matches, mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  function paint() {
    // everyone who lands here is almost always the maker (also on another device): a warm welcome for all; the date only for the browser that sent in
    $("#swStT").textContent = mine ? t("swStat", "Under review") + (+mine.at ? " · " + t("swSince", "sent in {date}", { date: new Date(+mine.at).toLocaleDateString(document.documentElement.lang || undefined, { day: "numeric", month: "long" }) }) : "") : t("swSoon", "Coming soon");
    $("#swH").textContent = mine ? t("swHi", "Thank you! This is your page, @{name}", { name }) : t("swWel", "Welcome, @{name}! This will be your page", { name });
    $("#swP").textContent = t("swP", "Your work is being checked by hand, usually within a day or two. As soon as it is approved, your videos appear right here, at this same address.");
    $("#swHey").textContent = t("swHey", "Hi @{name},", { name });
    $("#swNew").hidden = !!mine; $("#swNewT").textContent = t("swNotYet", "Is this your channel and did you not send in your work yet?");
    $("#swU").textContent = "ainevia.com/@" + name;
  }
  document.addEventListener("DOMContentLoaded", () => {
    if (!$("#swH")) return;
    paint(); document.addEventListener("ainevia:words", paint);
    // the contact address, put together here (not whole in the page, against spam robots)
    const ml = $("#swMail"); if (ml) { const a = ["info", "bassfactor.com"].join("@"); ml.href = "mailto:" + a; ml.textContent = a; }
    document.title = "@" + name + " · Ainevia";
    const tip = $("#swTip"), say = (s) => { tip.textContent = s; tip.hidden = false; };
    // a page cannot set a bookmark itself: say how, for this device
    $("#swBm").addEventListener("click", () => say(phone ? t("swBmM", "Tap the share button of your browser, then \"Add bookmark\" or \"Add to Home Screen\".") : t("swBmK", "Press {key} to bookmark this page.", { key: mac ? "⌘ + D" : "Ctrl + D" })));
    const cp = $("#swCp");
    cp.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(url); cp.textContent = t("shCopied", "Copied ✓"); } catch { say(url); }
      setTimeout(() => { cp.textContent = t("sjCopyL", "Copy link"); }, 2500);
    });
    // My page: the browser that sent it in follows it there; on another device (or after Safari forgot it) one tap brings it back (16 December 2026, Rodney's wish)
    const my = $("#swMy"), claim = $("#swClaim");
    if (my && claim) {
      const show = () => { my.hidden = !mine; claim.hidden = !!mine; };
      claim.addEventListener("click", () => { try { mine = { p: name, at: Date.now() }; localStorage.setItem("myPage", JSON.stringify(mine)); localStorage.removeItem("myPageX"); localStorage.removeItem("myPageOff"); } catch {} show(); paint(); });
      show();
    }
    const u = navigator.userAgent, apple = /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) || (/AppleWebKit/.test(u) && /Safari\//.test(u) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/.test(u));
    const alone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
    if ($("#swSafe") && apple && !alone) $("#swSafe").hidden = false;
    const sh = $("#swSh");
    if (navigator.share) { sh.hidden = false; sh.addEventListener("click", () => navigator.share({ title: "@" + name + " · Ainevia", url }).catch(() => {})); }
  });
})();
