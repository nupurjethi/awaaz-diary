/*
 * Awaaz Diary: on-device visit extractor.
 * Turns a spoken ASHA visit note (Hindi in Devanagari or Roman script,
 * English, light Odia, or any mix) into a structured visit record.
 * No network, no API keys. Works in the browser and in Node (for tests).
 */
(function (root) {
  "use strict";

  // ---------- helpers ----------
  const DEV_DIGITS = { "०": "0", "१": "1", "२": "2", "३": "3", "४": "4", "५": "5", "६": "6", "७": "7", "८": "8", "९": "9" };
  const ODIA_DIGITS = { "୦": "0", "୧": "1", "୨": "2", "୩": "3", "୪": "4", "୫": "5", "୬": "6", "୭": "7", "୮": "8", "୯": "9" };
  const NUM_WORDS = {
    ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chah: 6, saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10,
    "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "छः": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10,
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10
  };

  function normalise(text) {
    let t = String(text || "");
    t = t.replace(/[०-९]/g, (d) => DEV_DIGITS[d]).replace(/[୦-୯]/g, (d) => ODIA_DIGITS[d]);
    t = t.replace(/[।|]/g, ". ");
    return t.replace(/\s+/g, " ").trim();
  }

  function has(text, words) {
    const low = text.toLowerCase();
    return words.some((w) => low.includes(w.toLowerCase()));
  }

  function numFrom(token) {
    if (token == null) return null;
    if (/^\d+$/.test(token)) return parseInt(token, 10);
    const v = NUM_WORDS[token.toLowerCase()];
    return v == null ? null : v;
  }

  function addDays(base, n) {
    const d = new Date(base.getTime());
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + n);
    return d;
  }

  function iso(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function titleCase(s) {
    return /^[a-z]/i.test(s) ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;
  }

  // ---------- vocabulary ----------
  const STOP_NAMES = new Set([
    "aaj", "unke", "inke", "uske", "iske", "mere", "hamare", "apne", "sab", "har", "ek", "kisi", "ghar", "gaon",
    "आज", "उनके", "इनके", "उसके", "इसके", "मेरे", "हमारे", "अपने", "सब", "हर", "एक", "किसी", "घर", "गांव", "गाँव",
    "today", "the", "a", "her", "his", "their", "baby", "bachche", "बच्चे",
    "mein", "me", "main", "ke", "ki", "ka", "se", "ko", "में", "के", "की", "का", "से", "को", "in", "of"
  ]);

  const VISIT_WORDS = {
    newborn: ["navjat", "naya baccha", "naya bachcha", "newborn", "new born", "नवजात", "शिशु", "din ka baccha", "din ka bachcha", "दिन का बच्चा", "दिन की बच्ची", "din ki bachchi", "ନବଜାତ"],
    postnatal: ["delivery ho gayi", "delivery hui", "prasav ke baad", "prasav hua", "डिलीवरी हो गई", "डिलीवरी हुई", "प्रसव के बाद", "प्रसव हुआ", "after delivery", "postnatal", "pnc", "ପ୍ରସବ ପରେ"],
    immunisation: ["teeka", "tika", "tikakaran", "vaccine", "vaccination", "टीका", "टीकाकरण", "वैक्सीन", "polio", "पोलियो", "bcg", "pentavalent", "measles", "khasra", "खसरा", "ଟିକା"],
    antenatal: ["garbhwati", "garbhvati", "pregnant", "pregnancy", "गर्भवती", "गर्भ", "anc", "ପେଟରେ ପିଲା", "ଗର୍ଭବତୀ"]
  };

  const MEDICINES = [
    { key: "iron", words: ["iron", "आयरन", "आइरन", "ifa", "ayaran", "lauh", "लौह", "ଆଇରନ"] },
    { key: "calcium", words: ["calcium", "कैल्शियम", "कैलशियम", "ଦସ୍ତା", "କ୍ୟାଲସିୟମ"] },
    { key: "folic acid", words: ["folic", "फोलिक", "फॉलिक"] },
    { key: "ORS", words: ["ors", "ओआरएस", "ओ आर एस"] },
    { key: "zinc", words: ["zinc", "जिंक", "ज़िंक"] },
    { key: "TT / Td injection", words: ["tt injection", "td injection", "टीटी", "tt ka", "tt lag", "td lag", "टिटनेस", "tetanus"] },
    { key: "paracetamol", words: ["paracetamol", "पैरासिटामोल", "crocin", "बुखार की गोली", "bukhar ki goli"] },
    { key: "vitamin A", words: ["vitamin a", "विटामिन ए", "vitamin-a"] },
    { key: "deworming (albendazole)", words: ["albendazole", "अल्बेंडाजोल", "pet ke keede", "पेट के कीड़े", "deworm"] }
  ];

  const DANGER = [
    { key: "heavy_bleeding", words: ["khoon beh", "khoon bah", "bahut khoon", "bleeding", "खून बह", "बहुत खून", "रक्तस्राव", "khoon aa raha", "खून आ रहा", "ରକ୍ତସ୍ରାବ"] },
    { key: "severe_headache", words: ["tez sar dard", "tez sir dard", "bahut sar dard", "bahut sir dard", "severe headache", "तेज सिर दर्द", "तेज़ सिर दर्द", "बहुत सिर दर्द", "तेज सर दर्द", "बहुत सर दर्द", "ଭୀଷଣ ମୁଣ୍ଡବିନ୍ଧା"] },
    { key: "no_foetal_movement", words: ["hil nahi raha", "hilta nahi", "halchal nahi", "movement nahi", "हिल नहीं रहा", "हिलता नहीं", "हलचल नहीं", "no movement", "not moving"] },
    { key: "newborn_not_feeding", words: ["doodh nahi pee", "doodh nahi pi", "दूध नहीं पी", "दूध नहीं पीता", "dudh nahi", "not feeding", "feed nahi"] },
    { key: "fever", words: ["bukhar", "बुखार", "fever", "taap", "ताप", "ଜ୍ୱର"] },
    { key: "swelling", words: ["soojan", "sujan", "सूजन", "swelling", "ଫୁଲା"] },
    { key: "fits", words: ["daure", "daura", "दौरे", "दौरा", "jhatke", "झटके", "fits", "convulsion"] },
    { key: "breathing_difficulty", words: ["saans lene mein", "saans phool", "सांस लेने में", "साँस लेने में", "सांस फूल", "breathing problem", "breathless"] }
  ];

  const WEEKDAYS = [
    ["ravivar", "itvaar", "इतवार", "रविवार", "sunday"],
    ["somvar", "सोमवार", "monday"],
    ["mangalvar", "मंगलवार", "tuesday"],
    ["budhvar", "बुधवार", "wednesday"],
    ["guruvar", "veervar", "गुरुवार", "वीरवार", "thursday"],
    ["shukravar", "शुक्रवार", "friday"],
    ["shanivar", "शनिवार", "saturday"]
  ];

  // ---------- field extractors ----------
  function extractName(t) {
    const pats = [
      /(?:naam|नाम|name is|name)\s*(?:hai|है|:)?\s*([A-Za-zऀ-ॿ଀-୿]{2,})/i,
      /([A-Za-zऀ-ॿ଀-୿]{2,})\s+(?:ji\s+|जी\s+)?(?:ke|ki|के|की)\s+(?:ghar|yahan|yahaan|घर|यहां|यहाँ)/i,
      /(?:visited|met|saw)\s+([A-Za-z]{2,})/i,
      /([A-Za-z]{2,})'s\s+(?:house|home)/i,
      /([଀-୿]{2,})\s*(?:ଙ୍କ|ର)\s*ଘର/
    ];
    for (const p of pats) {
      const m = t.match(p);
      if (m && !STOP_NAMES.has(m[1].toLowerCase())) return titleCase(m[1]);
    }
    return null;
  }

  function extractVillage(t) {
    const pats = [
      /(?:gaon|gaanv|village|गांव|गाँव|ग्राम|ଗାଁ)\s+([A-Za-zऀ-ॿ଀-୿]{2,})/i,
      /([A-Za-zऀ-ॿ]{2,})\s+(?:gaon|gaanv|village|गांव|गाँव)/i,
      /(?:ward|वार्ड|mohalla|मोहल्ला)\s*(?:no\.?|number|नंबर)?\s*([A-Za-z0-9ऀ-ॿ]+)/i
    ];
    for (const p of pats) {
      const m = t.match(p);
      if (m && !STOP_NAMES.has(m[1].toLowerCase())) {
        const isWard = /ward|वार्ड|mohalla|मोहल्ला/i.test(m[0]);
        return isWard ? `Ward ${m[1]}` : titleCase(m[1]);
      }
    }
    return null;
  }

  function extractMonths(t) {
    const m = t.match(/(\d{1,2}|[a-zऀ-ॿ]+)\s*(?:va\s+|वां\s+|वें\s+)?(?:mahine|mahina|month|months|महीने|महीना|माह|ମାସ)/i);
    if (!m) return null;
    const n = numFrom(m[1]);
    return n && n >= 1 && n <= 10 ? n : null;
  }

  function extractNewbornDays(t) {
    const m = t.match(/(\d{1,2}|[a-zऀ-ॿ]+)\s*(?:din|दिन|days?|ଦିନ)\s*(?:ka|ki|का|की|old)\s*(?:baccha|bachcha|bachchi|बच्चा|बच्ची|शिशु|baby)/i);
    if (!m) return null;
    const n = numFrom(m[1]);
    return n == null ? null : n;
  }

  function extractBP(t) {
    const m = t.match(/(\d{2,3})\s*(?:\/|by|बटा|बाई|upar|ऊपर|over|पर)\s*(\d{2,3})/i);
    if (!m) return null;
    const sys = parseInt(m[1], 10), dia = parseInt(m[2], 10);
    if (sys < 70 || sys > 250 || dia < 40 || dia > 150) return null;
    return `${sys}/${dia}`;
  }

  function extractWeight(t) {
    const m = t.match(/(\d{1,3}(?:\.\d)?)\s*(?:kilo|kg|किलो|केजी|କିଲୋ)/i);
    return m ? `${m[1]} kg` : null;
  }

  function extractHb(t) {
    const m = t.match(/(?:hb|hemoglobin|haemoglobin|एचबी|हीमोग्लोबिन|khoon ki kami|खून की कमी)\s*(\d{1,2}(?:\.\d)?)/i);
    return m ? m[1] : null;
  }

  function extractMeds(t) {
    return MEDICINES.filter((m) => has(t, m.words)).map((m) => m.key);
  }

  function extractDanger(t) {
    return DANGER.filter((d) => has(t, d.words)).map((d) => d.key);
  }

  function extractVisitType(t, months, days) {
    if (days != null || has(t, VISIT_WORDS.newborn)) return "newborn";
    if (has(t, VISIT_WORDS.postnatal)) return "postnatal";
    if (months != null || has(t, VISIT_WORDS.antenatal)) return "antenatal";
    if (has(t, VISIT_WORDS.immunisation)) return "immunisation";
    return null;
  }

  function extractFollowUp(t, today) {
    const low = t.toLowerCase();
    let m = low.match(/(\d{1,2}|[a-zऀ-ॿ]+)\s*(?:din|दिन|days?|ଦିନ)\s*(?:baad|बाद|later|after|ପରେ)/i);
    if (m && numFrom(m[1])) return iso(addDays(today, numFrom(m[1])));
    m = low.match(/(\d{1,2}|[a-zऀ-ॿ]+)\s*(?:hafte|हफ्ते|हफ़्ते|weeks?|saptah|सप्ताह)\s*(?:baad|बाद|later|after)/i);
    if (m && numFrom(m[1])) return iso(addDays(today, 7 * numFrom(m[1])));
    if (has(low, ["agle hafte", "agle hafta", "अगले हफ्ते", "अगले हफ़्ते", "अगले सप्ताह", "next week", "ଆସନ୍ତା ସପ୍ତାହ"])) return iso(addDays(today, 7));
    if (has(low, ["agle mahine", "अगले महीने", "next month"])) return iso(addDays(today, 30));
    if (has(low, ["parson", "परसों"])) return iso(addDays(today, 2));
    if (/(?:^|\s)(?:kal|कल|tomorrow|ଆସନ୍ତାକାଲି)(?:\s|$|,|\.)/i.test(low) && has(low, ["phir", "fir", "dobara", "फिर", "दोबारा", "jaana", "जाना", "aana", "आना", "tomorrow", "visit"])) return iso(addDays(today, 1));
    for (let i = 0; i < WEEKDAYS.length; i++) {
      if (has(low, WEEKDAYS[i])) {
        let diff = (i - today.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        return iso(addDays(today, diff));
      }
    }
    return null;
  }

  // ---------- public API ----------
  /**
   * parse(text, options)
   * options.today: Date (defaults to now)
   * options.alternatives: other transcripts from the recogniser, used to spot uncertain names
   * options.confidence: recogniser confidence 0..1
   */
  function parse(text, options) {
    const opts = options || {};
    const today = opts.today || new Date();
    const t = normalise(text);
    const months = extractMonths(t);
    const days = extractNewbornDays(t);
    const name = extractName(t);
    const rec = {
      transcript: String(text || "").trim(),
      name: name,
      village: extractVillage(t),
      visitType: extractVisitType(t, months, days),
      monthsPregnant: months,
      newbornDays: days,
      bp: extractBP(t),
      weight: extractWeight(t),
      hb: extractHb(t),
      medicines: extractMeds(t),
      dangerSigns: extractDanger(t),
      followUp: extractFollowUp(t, today),
      lowConfidence: [],
      nameOptions: []
    };

    // If the recogniser heard the name differently in other alternatives, ask instead of guessing.
    const alts = (opts.alternatives || []).map((a) => extractName(normalise(a))).filter(Boolean);
    const distinct = Array.from(new Set([name].concat(alts).filter(Boolean)));
    if (distinct.length > 1) {
      rec.lowConfidence.push("name");
      rec.nameOptions = distinct.slice(0, 2);
    } else if (typeof opts.confidence === "number" && opts.confidence < 0.6 && name) {
      rec.lowConfidence.push("name");
    }
    if (typeof opts.confidence === "number" && opts.confidence < 0.6 && rec.bp) rec.lowConfidence.push("bp");
    if (!rec.visitType) rec.visitType = "general";
    return rec;
  }

  /** Which questions still need asking (max two, most important first). */
  function questionsFor(rec) {
    const q = [];
    if (!rec.name || rec.lowConfidence.includes("name")) q.push("name");
    if (!rec.followUp) q.push("followUp");
    return q.slice(0, 2);
  }

  /** Merge a short correction ("BP 120/80 hai", "naam Sumita") into an existing record. */
  function applyCorrection(rec, text, asking, options) {
    const fix = parse(text, options);
    const out = Object.assign({}, rec, { lowConfidence: rec.lowConfidence.slice() });
    const changed = [];
    const set = (k, v) => { if (v != null && (!Array.isArray(v) || v.length)) { out[k] = v; changed.push(k); } };

    let name = fix.name;
    if (!name && asking === "name") {
      const words = normalise(text).split(" ").filter((w) => !STOP_NAMES.has(w.toLowerCase()) && !/^(hai|है|tha|था|thi|थी|naam|नाम)$/i.test(w));
      if (words.length) name = titleCase(words[0]);
    }
    set("name", name);
    set("village", fix.village);
    if (fix.visitType !== "general") set("visitType", fix.visitType);
    set("monthsPregnant", fix.monthsPregnant);
    set("newbornDays", fix.newbornDays);
    set("bp", fix.bp);
    set("weight", fix.weight);
    set("hb", fix.hb);
    if (fix.medicines.length) set("medicines", Array.from(new Set(rec.medicines.concat(fix.medicines))));
    if (fix.dangerSigns.length) set("dangerSigns", Array.from(new Set(rec.dangerSigns.concat(fix.dangerSigns))));
    set("followUp", fix.followUp);
    out.lowConfidence = out.lowConfidence.filter((k) => !changed.includes(k));
    if (changed.includes("name")) out.nameOptions = [];
    return { record: out, changed: changed };
  }

  const YES = new Set(["haan", "han", "ha", "haa", "yes", "sahi", "theek", "thik", "ok", "okay", "हाँ", "हां", "हा", "जी", "सही", "ठीक", "ହଁ", "ଠିକ"]);
  const NO = new Set(["nahi", "nahin", "na", "no", "galat", "badlo", "नहीं", "नही", "ना", "गलत", "बदलो", "ନା", "ଭୁଲ"]);
  function yesNo(text) {
    const words = normalise(text).toLowerCase().replace(/[.,!?]/g, " ").split(" ").filter(Boolean);
    if (words.some((w) => NO.has(w))) return "no";
    if (words.some((w) => YES.has(w))) return "yes";
    return null;
  }

  const api = { parse, questionsFor, applyCorrection, yesNo, normalise, iso, addDays };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AwaazParser = api;
})(typeof window !== "undefined" ? window : globalThis);
