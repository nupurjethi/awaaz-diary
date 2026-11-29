// Run with: node tests/parser.test.js
const assert = require("assert");
const P = require("../parser.js");

const today = new Date(2026, 10, 29); // Sun 29 Nov 2026
let pass = 0;
function test(name, fn) {
  try { fn(); pass++; console.log("  ok  " + name); }
  catch (e) { console.error("  FAIL " + name + "\n       " + e.message); process.exitCode = 1; }
}

test("Roman Hindi antenatal visit", () => {
  const r = P.parse("Aaj Sunita ke ghar gayi, 8 mahine ki garbhwati hain, BP 110/70, iron ki goli di, agle hafte phir jaana hai.", { today });
  assert.strictEqual(r.name, "Sunita");
  assert.strictEqual(r.visitType, "antenatal");
  assert.strictEqual(r.monthsPregnant, 8);
  assert.strictEqual(r.bp, "110/70");
  assert.deepStrictEqual(r.medicines, ["iron"]);
  assert.strictEqual(r.followUp, "2026-12-06");
  assert.deepStrictEqual(r.dangerSigns, []);
});

test("Devanagari antenatal with danger sign", () => {
  const r = P.parse("आज पूजा के घर गई, सात महीने की गर्भवती है, बीपी 150 बटा 100, बहुत सिर दर्द और पैरों में सूजन है, दो दिन बाद फिर जाना है", { today });
  assert.strictEqual(r.name, "पूजा");
  assert.strictEqual(r.monthsPregnant, 7);
  assert.strictEqual(r.bp, "150/100");
  assert.ok(r.dangerSigns.includes("severe_headache"));
  assert.ok(r.dangerSigns.includes("swelling"));
  assert.strictEqual(r.followUp, "2026-12-01");
});

test("Hindi-English mix newborn not feeding", () => {
  const r = P.parse("Meena ke ghar newborn check kiya, 5 din ka baccha hai, weight 2.4 kg, baby doodh nahi pee raha, bukhar bhi hai, kal phir aana hai", { today });
  assert.strictEqual(r.name, "Meena");
  assert.strictEqual(r.visitType, "newborn");
  assert.strictEqual(r.newbornDays, 5);
  assert.strictEqual(r.weight, "2.4 kg");
  assert.ok(r.dangerSigns.includes("newborn_not_feeding"));
  assert.ok(r.dangerSigns.includes("fever"));
  assert.strictEqual(r.followUp, "2026-11-30");
});

test("Village, weekday follow-up and immunisation", () => {
  const r = P.parse("Rampur gaon mein Kavita ke ghar teeka lagwaya, somvar ko dobara jaana", { today });
  assert.strictEqual(r.name, "Kavita");
  assert.strictEqual(r.village, "Rampur");
  assert.strictEqual(r.visitType, "immunisation");
  assert.strictEqual(r.followUp, "2026-11-30");
});

test("Devanagari digits are understood", () => {
  const r = P.parse("रेखा के घर गई, बीपी १२० / ८०", { today });
  assert.strictEqual(r.bp, "120/80");
});

test("Noisy recognition: two name options, ask instead of guessing", () => {
  const r = P.parse("Sunita ke ghar gayi BP 110/70", { today, alternatives: ["Sumita ke ghar gayi BP 110/70"], confidence: 0.42 });
  assert.deepStrictEqual(r.nameOptions, ["Sunita", "Sumita"]);
  assert.ok(r.lowConfidence.includes("name"));
  assert.deepStrictEqual(P.questionsFor(r), ["name", "followUp"]);
});

test("Missing name and follow-up produce at most two questions", () => {
  const r = P.parse("BP 120/80 tha, iron di", { today });
  assert.deepStrictEqual(P.questionsFor(r), ["name", "followUp"]);
});

test("Voice correction updates only the changed field", () => {
  const r = P.parse("Sunita ke ghar gayi, BP 110/70, agle hafte", { today });
  const { record, changed } = P.applyCorrection(r, "BP 120/80 hai", null, { today });
  assert.deepStrictEqual(changed, ["bp"]);
  assert.strictEqual(record.bp, "120/80");
  assert.strictEqual(record.name, "Sunita");
});

test("Answering a name question with one word", () => {
  const r = P.parse("BP 120/80 tha", { today });
  const { record } = P.applyCorrection(r, "Lakshmi", "name", { today });
  assert.strictEqual(record.name, "Lakshmi");
});

test("Yes / no in Hindi, Roman and English", () => {
  assert.strictEqual(P.yesNo("haan sahi hai"), "yes");
  assert.strictEqual(P.yesNo("हाँ"), "yes");
  assert.strictEqual(P.yesNo("nahi, galat hai"), "no");
  assert.strictEqual(P.yesNo("नहीं"), "no");
  assert.strictEqual(P.yesNo("hamare ghar"), null);
});

test("Implausible BP numbers are rejected", () => {
  const r = P.parse("Sunita ke ghar gayi 5/2 tarikh ko", { today });
  assert.strictEqual(r.bp, null);
});

console.log(`\n${pass} tests passed`);
