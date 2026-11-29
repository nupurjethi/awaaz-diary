/* Awaaz Diary: app logic. No build step, no server, no API keys. */
(function () {
  "use strict";
  const P = window.AwaazParser;
  const I18N = window.AWAAZ_I18N;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const STORE = "awaaz-diary-v1";

  // ---------------- state ----------------
  const state = {
    lang: "hi",
    consent: false,
    settings: { ashaName: "Rekha", anmName: "Sushila", anmPhone: "", offline: false },
    visits: [],
    draft: null,
    questions: [],
    asking: null,
    voiceMode: false, // true when the current visit came from the microphone (enables hands-free follow-ups)
    filter: "all"
  };

  function load() {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) Object.assign(state, JSON.parse(raw));
    } catch (e) { /* storage blocked: run in memory */ }
    if (!state.visits || !state.visits.length) state.visits = seedVisits();
  }
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ lang: state.lang, consent: state.consent, settings: state.settings, visits: state.visits }));
    } catch (e) { /* ignore */ }
  }
  const t = () => I18N[state.lang] || I18N.hi;
  const fmt = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);

  // ---------------- seed data (fake) ----------------
  function seedVisits() {
    const now = new Date();
    const d = (n) => P.iso(P.addDays(now, n));
    const at = (n, h) => { const x = P.addDays(now, n); x.setHours(h, 15); return x.toISOString(); };
    const v = (o) => Object.assign({ village: null, monthsPregnant: null, newbornDays: null, bp: null, weight: null, hb: null, medicines: [], dangerSigns: [], lowConfidence: [], nameOptions: [], synced: true }, o);
    return [
      v({ id: "s1", createdAt: at(0, 9), name: "Pooja", village: "Rampur", visitType: "antenatal", monthsPregnant: 6, bp: "118/76", medicines: ["iron", "calcium"], followUp: d(3), transcript: "Pooja ke ghar gayi, 6 mahine, BP 118/76, iron aur calcium di, 3 din baad jaana hai" }),
      v({ id: "s2", createdAt: at(0, 11), name: "Rani", village: "Sonpur", visitType: "antenatal", monthsPregnant: 9, bp: "150/100", dangerSigns: ["severe_headache", "swelling"], followUp: d(1), transcript: "Rani ke ghar, 9 mahine, BP 150 by 100, bahut sar dard aur soojan, kal phir jaana" }),
      v({ id: "s3", createdAt: at(-1, 10), name: "Kavita", village: "Rampur", visitType: "newborn", newbornDays: 3, weight: "2.8 kg", followUp: d(2), transcript: "Kavita ke ghar 3 din ka baccha, weight 2.8 kg, parson phir jaana" }),
      v({ id: "s4", createdAt: at(-2, 12), name: "Meera", village: "Ward 4", visitType: "postnatal", medicines: ["iron"], followUp: d(5), transcript: "Meera ki delivery ho gayi, iron di, 5 din baad" }),
      v({ id: "s5", createdAt: at(-3, 9), name: "Anjali", village: "Bhawanipur", visitType: "immunisation", followUp: d(28), transcript: "Anjali ke bachche ka teeka lagwaya, agle mahine" }),
      v({ id: "s6", createdAt: at(-4, 15), name: "Shabnam", village: "Sonpur", visitType: "antenatal", monthsPregnant: 4, medicines: ["TT / Td injection", "folic acid"], followUp: d(-1), transcript: "Shabnam ke ghar, 4 mahine, Td injection aur folic acid" }),
      v({ id: "s7", createdAt: at(-5, 11), name: "Lakshmi", village: "Ward 4", visitType: "general", medicines: ["ORS", "zinc"], followUp: d(6), transcript: "Lakshmi ke bachche ko dast, ORS aur zinc diya" }),
      v({ id: "s8", createdAt: at(-6, 10), name: "Geeta", village: "Bhawanipur", visitType: "antenatal", monthsPregnant: 7, bp: "112/72", hb: "10.5", medicines: ["iron"], followUp: d(10), transcript: "Geeta ke ghar, 7 mahine, BP 112/72, Hb 10.5, iron di" })
    ];
  }

  // ---------------- i18n ----------------
  function applyLang() {
    const L = t();
    document.documentElement.lang = state.lang;
    $$("[data-t]").forEach((el) => { const k = el.getAttribute("data-t"); if (L[k]) el.textContent = L[k]; });
    $("#langSelect").value = state.lang;
    $("#langSelect2").value = state.lang;
    $$(".consent-langs .chip").forEach((c) => c.classList.toggle("active", c.dataset.lang === state.lang));
    renderAll();
  }
  function setLang(l) { state.lang = l; save(); applyLang(); }

  // ---------------- dates ----------------
  function parseISO(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }
  function today0() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function daysFromToday(s) { return Math.round((parseISO(s) - today0()) / 86400000); }
  function fmtDate(s) {
    if (!s) return "";
    const L = t(), d = parseISO(s);
    return `${L.weekdays[d.getDay()]}, ${d.getDate()} ${L.monthsShort[d.getMonth()]}`;
  }

  // ---------------- speech output ----------------
  let voices = [];
  function loadVoices() { voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; }
  if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  function speak(text) {
    return new Promise((resolve) => {
      if (!window.speechSynthesis || !text) return resolve();
      const lang = t().speechLang;
      const voice = voices.find((v) => v.lang === lang) || voices.find((v) => v.lang && v.lang.startsWith(lang.slice(0, 2)));
      if (!voice && state.lang === "or") return resolve(); // no Odia voice on this device: show text only
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = voice ? voice.lang : lang;
      if (voice) u.voice = voice;
      u.rate = 0.95;
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      u.onend = finish; u.onerror = finish;
      setTimeout(finish, Math.max(2500, text.length * 90));
      speechSynthesis.speak(u);
    });
  }
  function chime() {
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      const ctx = new C();
      [660, 880].forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
        const s = ctx.currentTime + i * 0.16;
        g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.25, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.3);
        o.start(s); o.stop(s + 0.32);
      });
    } catch (e) { /* no audio */ }
  }

  // ---------------- speech input ----------------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let activeRec = null;

  function showOverlay(mode) {
    const o = $("#listenOverlay");
    o.hidden = false;
    o.classList.toggle("processing", mode === "processing");
    $("#listenStatus").textContent = mode === "processing" ? t().processing : t().listening;
    $("#stopBtn").hidden = mode === "processing";
  }
  function hideOverlay() { $("#listenOverlay").hidden = true; $("#noiseBadge").hidden = true; }

  /** Listen once. Resolves {text, alternatives, confidence} or null. */
  function listen() {
    return new Promise((resolve) => {
      if (!SR) { showNoMic(); return resolve(null); }
      if (isOffline()) { toast(t().offlineSaved); openTypeBox(); return resolve(null); }
      const rec = new SR();
      activeRec = rec;
      rec.lang = t().speechLang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      let finalText = "", alts = [], confs = [], heardAnything = false, nudged = false, ended = false;
      let silenceTimer = null, noSpeechTimer = null, hardStop = null;

      $("#liveTranscript").textContent = "";
      showOverlay("listening");

      const stopSoon = () => { clearTimeout(silenceTimer); silenceTimer = setTimeout(() => rec.stop(), 2000); };
      noSpeechTimer = setTimeout(() => { if (!heardAnything && !nudged) { nudged = true; speak(t().speakNow); } }, 5000);
      hardStop = setTimeout(() => rec.stop(), 70000);

      rec.onresult = (e) => {
        heardAnything = true;
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) {
            finalText += (finalText ? " " : "") + r[0].transcript.trim();
            confs.push(r[0].confidence || 0.8);
            for (let a = 1; a < r.length; a++) alts.push(finalText.replace(r[0].transcript.trim(), r[a].transcript.trim()));
            if ((r[0].confidence || 1) < 0.6) $("#noiseBadge").hidden = false;
          } else interim += r[0].transcript;
        }
        $("#liveTranscript").textContent = (finalText + " " + interim).trim();
        stopSoon();
      };
      rec.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") showNoMic();
        else if (e.error === "language-not-supported" && state.lang === "or") toast("ଓଡ଼ିଆ ଭଏସ ଏହି ଫୋନରେ ନାହିଁ। ହିନ୍ଦୀରେ କୁହନ୍ତୁ।");
        else if (e.error === "network") toast(t().offlineSaved);
      };
      rec.onend = () => {
        if (ended) return; ended = true;
        clearTimeout(silenceTimer); clearTimeout(noSpeechTimer); clearTimeout(hardStop);
        activeRec = null;
        const conf = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : 0;
        if (!finalText.trim()) { hideOverlay(); return resolve(null); }
        resolve({ text: finalText.trim(), alternatives: alts, confidence: conf });
      };
      try { rec.start(); } catch (e) { hideOverlay(); resolve(null); }
    });
  }
  function stopListening() { if (activeRec) activeRec.stop(); }

  function showNoMic() {
    const n = $("#noMicNote"); n.textContent = t().noMic; n.hidden = false;
    hideOverlay(); openTypeBox();
  }
  function openTypeBox() { const b = $(".type-box"); if (b) b.open = true; }

  // ---------------- demo playback (no microphone needed) ----------------
  const DEMOS = {
    clean: { text: "आज सुनीता के घर गई, रामपुर गाँव, आठ महीने की गर्भवती है, बीपी 110 बटा 70, आयरन की गोली दी, अगले हफ्ते फिर जाना है।", confidence: 0.92, alternatives: [] },
    mix: { text: "Meena ke ghar newborn visit kiya, 5 din ka baccha hai, weight 2.4 kg, baby doodh nahi pee raha aur halka bukhar hai, kal phir aana hai", confidence: 0.86, alternatives: [] },
    noisy: { text: "Sunita ke ghar gayi BP 120/80 iron di", confidence: 0.42, alternatives: ["Sumita ke ghar gayi BP 120/80 iron di"], noisy: true }
  };
  function playDemo(key) {
    const demo = DEMOS[key];
    state.voiceMode = false;
    $("#liveTranscript").textContent = "";
    showOverlay("listening");
    $("#noiseBadge").hidden = !demo.noisy;
    const words = demo.text.split(" ");
    let i = 0;
    const timer = setInterval(() => {
      $("#liveTranscript").textContent = words.slice(0, ++i).join(" ");
      if (i >= words.length) { clearInterval(timer); setTimeout(() => handleVisit(demo), 700); }
    }, 170);
  }

  // ---------------- visit flow ----------------
  async function startVoiceVisit() {
    if (!SR) return showNoMic();
    state.voiceMode = true;
    await speak(t().greetSpeak);
    const heard = await listen();
    if (!heard) { hideOverlay(); return; }
    handleVisit(heard);
  }

  async function handleVisit(heard) {
    showOverlay("processing");
    speak(t().processing);
    await wait(900);
    // Very low confidence and very little text: ask her to repeat, keep what we heard so nothing is lost.
    if (heard.confidence < 0.3 && heard.text.split(" ").length < 4) {
      hideOverlay();
      $("#typeInput").value = heard.text; openTypeBox();
      toast(t().noisy); await speak(t().noisy);
      return;
    }
    state.draft = P.parse(heard.text, { alternatives: heard.alternatives, confidence: heard.confidence });
    state.questions = P.questionsFor(state.draft);
    hideOverlay();
    go("confirm");
    $("#fixBox").hidden = true;
    renderConfirm([]);
    if (state.draft.dangerSigns.length) await speak(t().dangerSpeak);
    nextStep();
  }

  async function nextStep() {
    if (state.questions.length) return ask(state.questions.shift());
    state.asking = null;
    $("#question").hidden = true;
    await speak(readBack(state.draft) + " " + t().isCorrect);
    if (state.voiceMode) listenYesNo();
  }

  async function ask(q) {
    state.asking = q;
    const L = t(), box = $("#question"), opts = $("#questionOptions");
    box.hidden = false; opts.innerHTML = "";
    let text;
    if (q === "name") {
      const o = state.draft.nameOptions;
      text = o.length === 2 ? fmt(L.askNameOptions, { a: o[0], b: o[1] }) : L.askName;
      o.forEach((n) => opts.appendChild(optionBtn(n, () => answer(n))));
    } else {
      text = L.askFollow;
      [1, 7, 14].forEach((n) => {
        const iso = P.iso(P.addDays(new Date(), n));
        opts.appendChild(optionBtn(fmtDate(iso), () => answerFollow(iso)));
      });
    }
    $("#questionText").textContent = text;
    box.scrollIntoView({ behavior: "smooth", block: "center" });
    await speak(text);
    if (state.voiceMode) { const h = await listen(); hideOverlay(); if (h) answer(h.text); }
  }
  function optionBtn(label, fn) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn"; b.textContent = label; b.onclick = fn;
    return b;
  }
  async function answer(text) {
    const { record, changed } = P.applyCorrection(state.draft, text, state.asking);
    state.draft = record;
    renderConfirm(changed);
    if (changed.length) await speak(changed.map(fieldSpeech).join(", "));
    nextStep();
  }
  async function answerFollow(iso) {
    state.draft.followUp = iso;
    renderConfirm(["followUp"]);
    await speak(fieldSpeech("followUp"));
    nextStep();
  }

  async function listenYesNo() {
    const h = await listen(); hideOverlay();
    if (!h) return;
    const yn = P.yesNo(h.text);
    if (yn === "yes") return confirmYes();
    if (yn === "no") return confirmNo();
    // Not a yes/no: treat it as a correction ("BP 120/80 hai").
    applyFix(h.text);
  }

  async function confirmNo() {
    await speak(t().whatChange);
    if (!state.voiceMode && !SR) { openTypeBoxForFix(); return; }
    const h = await listen(); hideOverlay();
    if (h) applyFix(h.text);
  }
  function openTypeBoxForFix() {
    const box = $("#fixBox");
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "center" });
    $("#fixInput").focus();
    speak(t().whatChange);
  }
  async function applyFix(text) {
    $("#fixBox").hidden = true;
    const { record, changed } = P.applyCorrection(state.draft, text, null);
    state.draft = record;
    renderConfirm(changed);
    if (changed.length) await speak(changed.map(fieldSpeech).join(", ") + ". " + t().isCorrect);
    else await speak(t().noisy);
    if (state.voiceMode) listenYesNo();
  }

  async function confirmYes() {
    const d = state.draft;
    if (!d) return;
    const visit = Object.assign({}, d, { id: "v" + Date.now(), createdAt: new Date().toISOString(), synced: !isOffline() });
    state.visits.unshift(visit);
    state.draft = null;
    save();
    chime();
    toast(isOffline() ? t().saved + " " + t().offlineSaved : t().saved);
    await speak(isOffline() ? t().saved + " " + t().offlineSaved : t().saved);
    go("home");
  }

  // ---------------- speech text for read-back ----------------
  function detailParts(r) {
    const L = t(), parts = [];
    if (r.monthsPregnant) parts.push(`${r.monthsPregnant} ${L.months}`);
    if (r.newbornDays != null) parts.push(`${r.newbornDays} ${L.daysOld}`);
    if (r.bp) parts.push(`BP ${r.bp}`);
    if (r.weight) parts.push(r.weight);
    if (r.hb) parts.push(`Hb ${r.hb}`);
    return parts;
  }
  function fieldSpeech(k) {
    const r = state.draft, L = t();
    switch (k) {
      case "name": return `${L.fName}: ${r.name}`;
      case "bp": return `BP ${r.bp.replace("/", state.lang === "en" ? " by " : " बटा ")}`;
      case "followUp": return `${L.fFollow}: ${fmtDate(r.followUp)}`;
      case "monthsPregnant": return `${r.monthsPregnant} ${L.months}`;
      case "weight": return r.weight;
      case "village": return `${L.fVillage}: ${r.village}`;
      case "medicines": return r.medicines.map((m) => L.meds[m] || m).join(", ");
      default: return "";
    }
  }
  function readBack(r) {
    const L = t();
    const bits = [r.name || "", L.types[r.visitType]];
    detailParts(r).forEach((p) => bits.push(p.replace(/(\d+)\/(\d+)/, state.lang === "en" ? "$1 by $2" : "$1 बटा $2")));
    if (r.medicines.length) bits.push(r.medicines.map((m) => L.meds[m] || m).join(", "));
    if (r.followUp) bits.push(`${L.fFollow} ${fmtDate(r.followUp)}`);
    return bits.filter(Boolean).join(", ") + ".";
  }

  // ---------------- rendering ----------------
  function renderConfirm(changed) {
    const r = state.draft, L = t();
    if (!r) return;
    const row = (key, label, value, cls) => {
      const missing = value == null || value === "";
      const low = r.lowConfidence.includes(key);
      return `<div class="field ${missing ? "missing low" : ""} ${low ? "low" : ""} ${changed.includes(key) ? "changed" : ""} ${cls || ""}"><dt>${label}</dt><dd>${missing ? L.missing : esc(value)}</dd></div>`;
    };
    const details = detailParts(r).join(" · ");
    const meds = r.medicines.map((m) => L.meds[m] || m).join(", ");
    const danger = r.dangerSigns.map((k) => L.danger[k] || k).join(", ");
    $("#recordFields").innerHTML =
      row("name", L.fName, r.name) +
      (r.village ? row("village", L.fVillage, r.village) : "") +
      row("visitType", L.fType, L.types[r.visitType]) +
      (details ? row("bp", L.fDetail, details) : "") +
      row("medicines", L.fMeds, meds || L.none) +
      row("dangerSigns", L.fDanger, danger || L.none, danger ? "dangerrow" : "") +
      row("followUp", L.fFollow, r.followUp ? fmtDate(r.followUp) : null);
    $("#transcriptText").textContent = r.transcript;
    const alert = $("#dangerAlert");
    alert.hidden = !r.dangerSigns.length;
    $("#dangerList").textContent = danger;
    setCallLink($("#callAnmBtn"));
  }

  function setCallLink(a) {
    const phone = (state.settings.anmPhone || "").replace(/[^\d+]/g, "");
    a.href = phone ? `tel:${phone}` : "#";
    a.onclick = phone ? null : (e) => { e.preventDefault(); toast(t().anmPhone + " → " + t().navSettings); go("settings"); $("#anmPhone").focus(); };
  }

  function isDue(v) { return v.followUp && daysFromToday(v.followUp) <= 7; }
  function renderHome() {
    const L = t();
    const suffix = { hi: " दीदी", or: " ଦିଦି", en: "" }[state.lang] || "";
    $("#greetLine").textContent = `${L.greeting}, ${state.settings.ashaName || ""}${suffix}`.trim();
    const todayStr = P.iso(new Date());
    $("#statToday").textContent = state.visits.filter((v) => v.createdAt && P.iso(new Date(v.createdAt)) === todayStr).length;
    $("#statDue").textContent = state.visits.filter(isDue).length;
    $("#statDanger").textContent = state.visits.filter((v) => v.dangerSigns.length).length;
  }

  function renderVisits() {
    const L = t();
    let list = state.visits.slice();
    if (state.filter === "due") list = list.filter(isDue).sort((a, b) => a.followUp.localeCompare(b.followUp));
    if (state.filter === "danger") list = list.filter((v) => v.dangerSigns.length);
    $$(".filters .chip").forEach((c) => c.classList.toggle("active", c.dataset.filter === state.filter));
    $("#visitList").innerHTML = list.length ? list.map((v) => {
      const due = v.followUp ? daysFromToday(v.followUp) : null;
      const badges = [`<span class="badge">${L.types[v.visitType]}</span>`];
      if (v.followUp) badges.push(`<span class="badge ${due < 0 ? "red" : due <= 7 ? "amber" : "green"}">${due < 0 ? L.overdue + " · " : ""}${L.fFollow}: ${fmtDate(v.followUp)}</span>`);
      v.dangerSigns.forEach((k) => badges.push(`<span class="badge red">⚠ ${L.danger[k]}</span>`));
      if (!v.synced) badges.push(`<span class="badge amber">⏳ ${L.syncPending}</span>`);
      const meta = [v.village, detailParts(v).join(" · "), v.medicines.map((m) => L.meds[m] || m).join(", ")].filter(Boolean).join(" · ");
      const when = v.createdAt ? new Date(v.createdAt) : null;
      return `<li class="visit ${v.dangerSigns.length ? "flag" : ""}"><div class="top"><span class="name">${esc(v.name || "?")}</span><span class="date">${when ? fmtDate(P.iso(when)) : ""}</span></div><div class="meta">${esc(meta)}</div><div class="badges">${badges.join("")}</div></li>`;
    }).join("") : `<li class="empty">${L.none}</li>`;
  }

  function weekStats() {
    const since = P.addDays(new Date(), -6);
    const week = state.visits.filter((v) => !v.createdAt || new Date(v.createdAt) >= since);
    const byType = {};
    week.forEach((v) => { byType[v.visitType] = (byType[v.visitType] || 0) + 1; });
    const danger = state.visits.filter((v) => v.dangerSigns.length);
    const due = state.visits.filter(isDue).sort((a, b) => a.followUp.localeCompare(b.followUp));
    return { week, byType, danger, due, unsynced: state.visits.filter((v) => !v.synced).length };
  }
  function renderSummary() {
    const L = t(), s = weekStats();
    const blocks = Object.keys(L.types).filter((k) => s.byType[k]).map((k) => `<div class="sum-block"><h4>${L.types[k]}</h4><div class="n">${s.byType[k]}</div></div>`).join("");
    $("#summaryBody").innerHTML =
      `<div class="sum-grid"><div class="sum-block"><h4>${L.navVisits}</h4><div class="n">${s.week.length}</div></div><div class="sum-block"><h4>${L.dangerCases}</h4><div class="n" style="color:var(--red)">${s.danger.length}</div></div>${blocks}</div>` +
      `<div class="sum-list"><h4>⚠ ${L.dangerTitle}</h4><ul>${s.danger.map((v) => `<li>${esc(v.name)}: ${v.dangerSigns.map((k) => L.danger[k]).join(", ")}</li>`).join("") || `<li>${L.none}</li>`}</ul></div>` +
      `<div class="sum-list"><h4>📅 ${L.followupsDue}</h4><ul>${s.due.map((v) => `<li>${esc(v.name)}: ${fmtDate(v.followUp)}${daysFromToday(v.followUp) < 0 ? " (" + L.overdue + ")" : ""}</li>`).join("") || `<li>${L.none}</li>`}</ul></div>` +
      (s.unsynced ? `<p class="note warn">⏳ ${L.syncPending}: ${s.unsynced}</p>` : "");
    const text = summaryText(s);
    $("#shareWa").href = "https://wa.me/?text=" + encodeURIComponent(text);
    $("#copySummary").onclick = () => { navigator.clipboard && navigator.clipboard.writeText(text).then(() => toast(L.copied)); };
  }
  function summaryText(s) {
    const L = t();
    const lines = [`${L.appName}: ${L.summaryTitle}`, `${L.ashaName}: ${state.settings.ashaName}`, `${L.navVisits}: ${s.week.length}`];
    Object.keys(s.byType).forEach((k) => lines.push(`- ${L.types[k]}: ${s.byType[k]}`));
    lines.push("", `⚠ ${L.dangerTitle}:`);
    s.danger.forEach((v) => lines.push(`- ${v.name}: ${v.dangerSigns.map((k) => L.danger[k]).join(", ")}`));
    if (!s.danger.length) lines.push(`- ${L.none}`);
    lines.push("", `📅 ${L.followupsDue}:`);
    s.due.forEach((v) => lines.push(`- ${v.name}: ${fmtDate(v.followUp)}`));
    if (!s.due.length) lines.push(`- ${L.none}`);
    return lines.join("\n");
  }

  function renderSettings() {
    $("#ashaName").value = state.settings.ashaName || "";
    $("#anmName").value = state.settings.anmName || "";
    $("#anmPhone").value = state.settings.anmPhone || "";
    $("#offlineToggle").checked = !!state.settings.offline;
  }

  function renderOffline() {
    const b = $("#offlineBanner");
    b.hidden = !isOffline();
    b.textContent = "📴 " + t().offlineSaved;
  }

  function renderAll() { renderHome(); renderVisits(); renderSummary(); renderSettings(); renderOffline(); if (state.draft) renderConfirm([]); }

  // ---------------- navigation ----------------
  function go(name) {
    $$(".screen").forEach((s) => s.classList.toggle("active", s.id === "screen-" + name));
    $$(".bottom-nav button").forEach((b) => b.classList.toggle("active", b.dataset.nav === name));
    if (name === "home") renderHome();
    if (name === "visits") renderVisits();
    if (name === "summary") renderSummary();
    window.scrollTo(0, 0);
  }

  // ---------------- offline / sync ----------------
  function isOffline() { return !!state.settings.offline || !navigator.onLine; }
  function syncNow() {
    if (isOffline()) return;
    const pending = state.visits.filter((v) => !v.synced);
    if (!pending.length) return;
    pending.forEach((v) => { v.synced = true; });
    save(); renderAll();
    toast(`✅ ${pending.length}`);
  }

  // ---------------- share the app ----------------
  const APP_URL = "https://nupurjethi.github.io/awaaz-diary/";
  async function shareApp() {
    const L = t(), data = { title: L.appName, text: L.shareText, url: APP_URL };
    if (navigator.share) {
      try { await navigator.share(data); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    window.open("https://wa.me/?text=" + encodeURIComponent(L.shareText + "\n" + APP_URL), "_blank", "noopener");
  }

  // ---------------- utils ----------------
  function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  let toastTimer;
  function toast(msg) {
    const el = $("#toast"); el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
  }

  // ---------------- wiring ----------------
  function wire() {
    $("#langSelect").onchange = (e) => setLang(e.target.value);
    $("#langSelect2").onchange = (e) => setLang(e.target.value);
    $$(".consent-langs .chip").forEach((c) => (c.onclick = () => setLang(c.dataset.lang)));
    $("#consentOk").onclick = () => { state.consent = true; save(); $("#consent").hidden = true; };

    $("#micBtn").onclick = startVoiceVisit;
    $("#stopBtn").onclick = stopListening;
    $$("[data-demo]").forEach((b) => (b.onclick = () => playDemo(b.dataset.demo)));
    $("#typeSubmit").onclick = () => {
      const v = $("#typeInput").value.trim();
      if (!v) return;
      state.voiceMode = false;
      $("#typeInput").value = "";
      handleVisit({ text: v, alternatives: [], confidence: 0.9 });
    };

    $("#yesBtn").onclick = () => { state.voiceMode = false; confirmYes(); };
    $("#noBtn").onclick = () => {
      // Visits recorded by voice are corrected by voice; demo or typed visits get the on-screen box.
      if (state.voiceMode && SR && !isOffline()) confirmNo();
      else openTypeBoxForFix();
    };
    $("#fixSubmit").onclick = () => {
      const v = $("#fixInput").value.trim();
      if (!v) return;
      $("#fixInput").value = "";
      state.voiceMode = false;
      applyFix(v);
    };
    $("#voiceYesNo").onclick = () => { state.voiceMode = true; speak(t().isCorrect).then(listenYesNo); };
    $("#answerByVoice").onclick = async () => { const h = await listen(); hideOverlay(); if (h) answer(h.text); };

    $$(".bottom-nav button").forEach((b) => (b.onclick = () => go(b.dataset.nav)));
    $$(".filters .chip").forEach((c) => (c.onclick = () => { state.filter = c.dataset.filter; renderVisits(); }));

    $("#ashaName").oninput = (e) => { state.settings.ashaName = e.target.value; save(); renderHome(); };
    $("#anmName").oninput = (e) => { state.settings.anmName = e.target.value; save(); };
    $("#anmPhone").oninput = (e) => { state.settings.anmPhone = e.target.value; save(); };
    $("#offlineToggle").onchange = (e) => { state.settings.offline = e.target.checked; save(); renderOffline(); syncNow(); };
    $("#shareApp").onclick = shareApp;
    $("#shareApp2").onclick = shareApp;
    $("#resetDemo").onclick = () => { state.visits = seedVisits(); save(); renderAll(); toast("✅"); };

    window.addEventListener("online", () => { renderOffline(); syncNow(); });
    window.addEventListener("offline", renderOffline);
  }

  // ---------------- start ----------------
  load();
  wire();
  applyLang();
  if (!state.consent) $("#consent").hidden = false;
  if (!SR) { $("#noMicNote").textContent = I18N[state.lang].noMic; $("#noMicNote").hidden = false; }
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  // Expose for automated checks
  window.__awaaz = { state, playDemo, confirmYes, go };
})();
