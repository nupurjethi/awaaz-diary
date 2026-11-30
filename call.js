/* Awaaz Diary call version: simulates the toll-free voice line for keypad phones. */
(function () {
  "use strict";
  const P = window.AwaazParser;
  const $ = (s) => document.querySelector(s);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const SAMPLE = "Pooja ke ghar gayi, Sonpur gaon, saat mahine ki garbhwati hai, BP 150 by 100, bahut sar dard hai aur pairon mein soojan hai, kal phir jaana hai";
  const MEDS = { iron: "aayran ki goli", calcium: "calcium", "folic acid": "folic acid", ORS: "O R S", zinc: "zinc", "TT / Td injection": "T D injection", paracetamol: "bukhar ki dawa", "vitamin A": "vitamin A", "deworming (albendazole)": "pet ke keede ki dawa" };
  const DANGER = { heavy_bleeding: "bahut khoon behna", severe_headache: "tez sar dard", no_foetal_movement: "bachche ki halchal nahi", newborn_not_feeding: "shishu doodh nahi pee raha", fever: "bukhar", swelling: "soojan", fits: "daure", breathing_difficulty: "saans mein takleef" };
  const DAYS = ["Ravivar", "Somvar", "Mangalvar", "Budhvar", "Guruvar", "Shukravar", "Shanivar"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  let state = "idle", rec = null, keyWaiter = null, timer = null, seconds = 0;

  // ---------- screen + captions ----------
  function screen(main, hint) { $("#screenMain").textContent = main; $("#screenHint").textContent = hint || ""; }
  function caption(who, text) { $("#caption").innerHTML = `<span class="who">${who}</span><br>${text}`; }
  function step(n) {
    document.querySelectorAll("#steps li").forEach((li) => {
      const s = +li.dataset.s;
      li.classList.toggle("on", s === n);
      li.classList.toggle("done", s < n);
    });
  }
  function tick() {
    const d = new Date(); $("#clock").textContent = d.toTimeString().slice(0, 5);
  }
  setInterval(tick, 10000); tick();
  function callTimer(on) {
    clearInterval(timer);
    if (!on) return;
    seconds = 0;
    timer = setInterval(() => { seconds++; const m = String(Math.floor(seconds / 60)).padStart(2, "0"), s = String(seconds % 60).padStart(2, "0"); $("#sig").textContent = `▂▄▆ 2G  ${m}:${s}`; }, 1000);
  }

  // ---------- voice ----------
  let voices = [];
  if (window.speechSynthesis) { voices = speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => (voices = speechSynthesis.getVoices()); }
  function say(text) {
    return new Promise((resolve) => {
      if (!window.speechSynthesis) return setTimeout(resolve, Math.max(1500, text.length * 55));
      const v = voices.find((x) => x.lang === "hi-IN") || voices.find((x) => x.lang && x.lang.startsWith("hi"));
      // No Hindi voice on this device: show the words long enough to read them.
      if (!v) return setTimeout(resolve, Math.max(1800, text.length * 55));
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "hi-IN"; if (v) u.voice = v; u.rate = 0.95;
      let done = false; const fin = () => { if (!done) { done = true; resolve(); } };
      u.onend = fin; u.onerror = fin; setTimeout(fin, Math.max(2200, text.length * 75));
      speechSynthesis.speak(u);
    });
  }
  function beep() {
    try { const C = window.AudioContext || window.webkitAudioContext, c = new C(), o = c.createOscillator(), g = c.createGain();
      o.frequency.value = 1000; o.connect(g); g.connect(c.destination); g.gain.value = 0.15; o.start(); o.stop(c.currentTime + 0.25); } catch (e) {}
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function system(text, screenText, hint) {
    caption("Awaaz Diary says · आवाज़ डायरी", text);
    screen(screenText || "🔊 " + text, hint);
    await say(text);
  }

  // ---------- keypad ----------
  function pressKey(k) {
    const b = document.querySelector(`#keys [data-k="${k}"]`);
    if (b) { b.classList.add("pressed"); setTimeout(() => b.classList.remove("pressed"), 220); }
    if (k === "call" && state === "idle") return startCall();
    if (k === "end") return endCall(true);
    if (keyWaiter && /[0-9]/.test(k)) { const w = keyWaiter; keyWaiter = null; w(k); }
  }
  function waitKey(allowed) {
    return new Promise((resolve) => {
      keyWaiter = function handler(k) { if (allowed.includes(k)) resolve(k); else keyWaiter = handler; };
    });
  }
  document.querySelectorAll("#keys button").forEach((b) => b.addEventListener("click", () => pressKey(b.dataset.k)));
  document.addEventListener("keydown", (e) => { if (/^[0-9*#]$/.test(e.key)) pressKey(e.key); if (e.key === "Enter") pressKey("call"); if (e.key === "Escape") pressKey("end"); });

  // ---------- hearing her ----------
  function hear() {
    return new Promise((resolve) => {
      $("#demoBtn").hidden = false;
      $("#micBtn").hidden = !SR;
      screen("🎙 Boliye…\n(speak after the beep)", "Speak now");
      caption("Her turn · आशा दीदी", "She speaks the visit in her own words. <i>Press the sample button, or use your mic.</i>");
      const done = (text) => { $("#demoBtn").hidden = true; $("#micBtn").hidden = true; if (rec) { try { rec.abort(); } catch (e) {} rec = null; } resolve(text); };
      $("#demoBtn").onclick = () => typeOut(SAMPLE).then(() => done(SAMPLE));
      $("#micBtn").onclick = () => {
        rec = new SR(); rec.lang = "hi-IN"; rec.interimResults = true; rec.continuous = false;
        let final = "";
        rec.onresult = (e) => { let t = ""; for (const r of e.results) { t += r[0].transcript; if (r.isFinal) final = t; } screen("🎙 " + t, "Listening…"); caption("She says", t); };
        rec.onend = () => { if (final) done(final); };
        rec.onerror = () => {};
        rec.start();
      };
    });
  }
  async function typeOut(text) {
    const words = text.split(" ");
    for (let i = 1; i <= words.length; i++) {
      const t = words.slice(0, i).join(" ");
      caption("She says · वह बोलती है", "“" + t + "”");
      screen("🎙 " + t, "Listening…");
      await wait(160);
    }
    await wait(500);
  }

  // ---------- read-back text ----------
  function fmtDate(iso) { if (!iso) return null; const [y, m, d] = iso.split("-").map(Number); const dt = new Date(y, m - 1, d); return `${DAYS[dt.getDay()]}, ${d} ${MONTHS[m - 1]}`; }
  function readBack(r) {
    const parts = [];
    if (r.name) parts.push(r.name);
    if (r.monthsPregnant) parts.push(`${r.monthsPregnant} mahine`);
    if (r.newbornDays != null) parts.push(`${r.newbornDays} din ka shishu`);
    if (r.bp) parts.push(`BP ${r.bp.replace("/", " batta ")}`);
    if (r.weight) parts.push(`vazan ${r.weight}`);
    r.medicines.forEach((m) => parts.push(MEDS[m] || m));
    r.dangerSigns.forEach((d) => parts.push(DANGER[d] || d));
    if (r.followUp) parts.push(`agli visit ${fmtDate(r.followUp)}`);
    return parts.join(", ");
  }
  function screenRecord(r) {
    return [
      `${r.name || "?"}${r.village ? " (" + r.village + ")" : ""}`,
      r.monthsPregnant ? `${r.monthsPregnant} mahine` : r.newbornDays != null ? `${r.newbornDays} din shishu` : "",
      r.bp ? `BP ${r.bp}` : "",
      r.dangerSigns.length ? "⚠ " + r.dangerSigns.map((d) => DANGER[d]).join(", ") : "",
      r.followUp ? "Agli: " + fmtDate(r.followUp) : ""
    ].filter(Boolean).join("\n");
  }

  // ---------- the call ----------
  async function startCall() {
    state = "call"; $("#anmCard").classList.remove("show");
    step(1);
    screen("Calling…\nAwaaz Diary\n1800-XXX-XXXX (demo)", "");
    caption("Step 1", "Rekha didi dials the free Awaaz Diary number from her keypad phone. No internet needed, just a normal call.");
    await wait(2200); if (state !== "call") return;
    callTimer(true);
    step(2);
    await system("Namaste Rekha didi. Aaj ki visit ke baare mein, beep ke baad boliye.", "🔊 Namaste Rekha didi!\nVisit ke baare mein\nbeep ke baad boliye.");
    if (state !== "call") return;
    beep();
    step(3);
    let text = await hear(); if (state !== "call") return;
    let r = P.parse(text);

    // ask for anything missing (max two), by voice or keypad
    if (!r.followUp) {
      await system("Agli visit kab hai? Kal ke liye 1, agle hafte ke liye 2 dabaiye.", "Agli visit?\n1 = Kal\n2 = Agle hafte", "Press 1 or 2");
      const k = await waitKey(["1", "2"]);
      r.followUp = P.iso(P.addDays(new Date(), k === "1" ? 1 : 7));
    }

    step(4);
    for (;;) {
      screen(screenRecord(r), "1 = Haan   2 = Badlo");
      await system(readBack(r) + ". Sahi hai? Haan ke liye 1 dabaiye, badalne ke liye 2.", screenRecord(r), "1 = Haan   2 = Badlo");
      if (state !== "call") return;
      caption("Her turn", "She presses <b>1</b> to confirm, or <b>2</b> to change something.");
      const k = await waitKey(["1", "2"]);
      if (k === "1") break;
      await system("Kya badalna hai? Beep ke baad boliye.", "🔊 Kya badalna hai?");
      beep();
      const fix = await hear(); if (state !== "call") return;
      r = P.applyCorrection(r, fix, null).record;
    }

    step(5);
    if (r.dangerSigns.length) {
      await system("Yeh khatre ka sanket hai. Aapki ANM ko SMS bhej diya gaya hai. Unhe call bhi kijiye.", "⚠ Khatre ka sanket!\nANM ko SMS bheja\ngaya.");
      $("#anmSms").innerHTML = `<b>AWAAZ DIARY ⚠ DANGER</b><br>${esc(r.name || "?")}${r.village ? " (" + esc(r.village) + ")" : ""}: ${r.dangerSigns.map((d) => DANGER[d]).join(", ")}${r.bp ? ", BP " + r.bp : ""}.<br>Reported by Rekha (ASHA) just now. Please call her.`;
      $("#anmCard").classList.add("show");
    }
    await system("Visit save ho gayi. Dhanyavaad Rekha didi.", "✅ Visit save ho gayi.\nDhanyavaad!");
    endCall(false);
    await wait(900);
    screen(`✉ 1 New SMS\nAWAAZ DIARY:\nVisit saved: ${r.name || "?"}.\nAgli visit: ${fmtDate(r.followUp)}`, "Press 📞 to call again");
    caption("Done", "Rekha gets an SMS confirmation. The visit is saved in the same records as the app" + (r.dangerSigns.length ? ", and her supervisor already has the danger alert." : "."));
  }

  function endCall(byUser) {
    callTimer(false); $("#sig").textContent = "▂▄▆ 2G";
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (rec) { try { rec.abort(); } catch (e) {} rec = null; }
    keyWaiter = null; $("#demoBtn").hidden = true; $("#micBtn").hidden = true;
    if (byUser && state === "call") { screen("Call ended", "Press 📞 to call"); caption("Call ended", "Press the green 📞 button to try again."); step(0); }
    state = "idle";
  }
  function esc(s) { return String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])); }

  screen("Awaaz Diary\n1800-XXX-XXXX (demo)\n\nPress 📞 to call", "");
  window.__call = { pressKey, startCall };
})();
