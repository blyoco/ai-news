// the form on /submit/ (worker.js, "Submit your AI work"). Messages are put in as plain text.
(() => {
  const $ = (id) => document.getElementById(id), say = (t) => { $("subMsg").textContent = t; };
  // the contact address is put together here, so it is not written out in the page for spam bots to collect
  for (const el of document.querySelectorAll(".mail")) { const a = document.createElement("a"), m = ["info", "bassfactor.com"].join("@"); a.href = "mailto:" + m; a.textContent = m; el.replaceChildren(a); }
  const MSG = {
    ok: "Thank you! Your channel is in. It will be checked by hand first.", known: "This video or channel was already submitted. Thank you!",
    listed: "Your channel is already on Ainevia. Your new videos appear by themselves, so there is no need to send them.",
    banned: "This channel was removed from Ainevia because it showed other work than AI. It cannot be sent in again.",
    waiting: "Your channel is already waiting to be checked. Once it is approved, all your videos come along.",
    full: "There are too many submissions waiting right now. Please try again in a few days.",
    link: "This is not a link to a YouTube channel, playlist or video. Example: https://www.youtube.com/@YourName",
    playlist: "YouTube cannot find this playlist. Is it public? Check the link, for example https://www.youtube.com/playlist?list=...",
    channel: "YouTube cannot find this channel. Check the link, for example https://www.youtube.com/@YourName",
    empty: "This channel has no public videos yet.",
    video: "YouTube cannot find this video, or it is private or may not play on other sites.",
    429: "That was your maximum for now. Please try again tomorrow.", fail: "That did not work. Please try again later.",
  };
  $("sub").addEventListener("submit", async (e) => {
    e.preventDefault();
    const go = $("subGo"); go.disabled = true; say("One moment…");
    try {
      const r = await fetch("/api/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link: $("subLink").value.trim(), craft: $("subCraft").value, via: $("subVia").value, own: $("subOwn").checked }) });
      const j = await r.json().catch(() => ({}));
      say(MSG[j.result] || MSG[r.status] || MSG[j.error] || MSG.fail);
      if (["ok", "known", "listed", "waiting", "banned"].includes(j.result)) $("sub").reset();
    } catch { say(MSG.fail); }
    go.disabled = false;
  });
})();
