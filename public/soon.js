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
    $("#swSt").hidden = !mine;
    if (mine) $("#swStT").textContent = t("swStat", "Under review") + (+mine.at ? " · " + t("swSince", "sent in {date}", { date: new Date(+mine.at).toLocaleDateString(document.documentElement.lang || undefined, { day: "numeric", month: "long" }) }) : "");
    $("#swH").textContent = mine ? t("swHi", "Thank you! This is your page, @{name}", { name }) : t("swNo", "@{name} is not on Ainevia yet", { name });
    $("#swP").textContent = mine ? t("swP", "Your work is being checked by hand, usually within a day or two. As soon as it is approved, your videos appear right here, at this same address.")
      : t("swPNo", "Is this your channel? Send in your work and this address becomes your page.");
    $("#swNew").hidden = !!mine; $("#swMine").hidden = !mine;
    $("#swU").textContent = "ainevia.com/@" + name;
  }
  document.addEventListener("DOMContentLoaded", () => {
    if (!$("#swH")) return;
    paint(); document.addEventListener("ainevia:words", paint);
    document.title = "@" + name + " · Ainevia";
    const tip = $("#swTip"), say = (s) => { tip.textContent = s; tip.hidden = false; };
    // a page cannot set a bookmark itself: say how, for this device
    $("#swBm").addEventListener("click", () => say(phone ? t("swBmM", "Tap the share button of your browser, then \"Add bookmark\" or \"Add to Home Screen\".") : t("swBmK", "Press {key} to bookmark this page.", { key: mac ? "⌘ + D" : "Ctrl + D" })));
    const cp = $("#swCp");
    cp.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(url); cp.textContent = t("shCopied", "Copied ✓"); } catch { say(url); }
      setTimeout(() => { cp.textContent = t("sjCopyL", "Copy link"); }, 2500);
    });
    const sh = $("#swSh");
    if (navigator.share) { sh.hidden = false; sh.addEventListener("click", () => navigator.share({ title: "@" + name + " · Ainevia", url }).catch(() => {})); }
  });
})();
