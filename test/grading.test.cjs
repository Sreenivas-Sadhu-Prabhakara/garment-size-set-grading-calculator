"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../assets/grading.js");

const row = (o) => Object.assign({ name: "Chest", base: "", mode: "uniform", inc: "", steps: {} }, o);
const chart = (o) => G.grade(Object.assign({ v: 1, unit: "cm", sizesText: "S, M, L, XL, XXL", base: "m", rows: [] }, o));
const shown = (r, unit) => r.values.map((v) => (v === null ? null : G.format(v, unit || "cm", r.style)));

// Mislead 1: wrong direction or base offset.
test("base column is exactly what was typed; up adds, down subtracts", () => {
  const r = chart({ rows: [row({ base: "100", inc: "4" })] });
  assert.equal(r.complete, true);
  assert.deepEqual(shown(r.rows[0]), ["96", "100", "104", "108", "112"]);
  assert.equal(r.baseIdx, 1);
});

test("base at the end of the set grades every size downward", () => {
  const r = chart({ base: "xxl", rows: [row({ base: "72", inc: "1.5" })] });
  assert.deepEqual(shown(r.rows[0]), ["66.0", "67.5", "69.0", "70.5", "72.0"]);
});

test("per-step increments apply to their own step on both sides of the base", () => {
  const steps = { "s→m": "2", "m→l": "2", "l→xl": "2.5", "xl→xxl": "3" };
  const r = chart({ base: "l", rows: [row({ base: "50", mode: "steps", steps })] });
  assert.deepEqual(shown(r.rows[0]), ["46.0", "48.0", "50.0", "52.5", "55.5"]);
  assert.equal(r.rows[0].rule, "S→M +2, M→L +2, L→XL +2.5, XL→XXL +3");
  // every adjacent difference equals the increment the user typed for that step
  const v = r.rows[0].values;
  assert.deepEqual([v[1] - v[0], v[2] - v[1], v[3] - v[2], v[4] - v[3]], [200, 200, 250, 300]);
});

// Mislead 2: float drift and fractions.
test("a row prints with one decimal count so a column reads one way", () => {
  const r = chart({ rows: [row({ base: "50", inc: "0.25" })] });
  assert.deepEqual(shown(r.rows[0]), ["49.75", "50.00", "50.25", "50.50", "50.75"]);
});

test("no float drift over many small steps", () => {
  const sizes = Array.from({ length: 11 }, (_, i) => String(28 + 2 * i)).join(", ");
  const r = chart({ sizesText: sizes, base: "28", rows: [row({ name: "Waist", base: "0.7", inc: "0.1" })] });
  assert.equal(G.format(r.rows[0].values[10], "cm", r.rows[0].style), "1.7"); // 0.7 + 10 x 0.1, a float sum gives 1.7000000000000002
  assert.equal(r.rows[0].values[10], 170);
});

test("inch fractions grade exactly and print as fractions", () => {
  const r = chart({ unit: "in", rows: [row({ name: "Chest", base: "40 1/2", inc: "3/8" })] });
  assert.deepEqual(shown(r.rows[0], "in"), ["40 1/8", "40 1/2", "40 7/8", "41 1/4", "41 5/8"]);
  const r2 = chart({ unit: "in", rows: [row({ base: "22½", inc: "¼" })] });
  assert.deepEqual(shown(r2.rows[0], "in"), ["22 1/4", "22 1/2", "22 3/4", "23", "23 1/4"]);
});

test("inch decimals that are not 32nds print as exact decimals for the whole row", () => {
  const r = chart({ unit: "in", rows: [row({ base: "20", inc: "0.1" })] });
  assert.deepEqual(shown(r.rows[0], "in"), ["19.9", "20.0", "20.1", "20.2", "20.3"]);
});

// Mislead 3: typed numbers misread.
test("parser accepts both thousands groupings and refuses a decimal comma or a bad group", () => {
  assert.equal(G.parseMeasure("1,000", "cm").v, 100000);
  assert.equal(G.parseMeasure("1,00,000", "cm").v, 10000000);
  assert.equal(G.parseMeasure("12,345.5", "cm").v, 1234550);
  for (const bad of ["1,5", "80,50", "1,00,00", "10,00", "1,0000"]) {
    const p = G.parseMeasure(bad, "cm");
    assert.equal(p.ok, false, bad);
    assert.match(p.msg, /comma/);
    assert.ok(p.msg.includes(bad), "message names what was typed");
  }
});

test("parser is strict about decimals, signs and fractions", () => {
  assert.equal(G.parseMeasure(".5", "cm").v, 50);
  assert.equal(G.parseMeasure("52.25", "cm").v, 5225);
  assert.equal(G.parseMeasure("52.255", "cm").ok, false);
  assert.equal(G.parseMeasure("-2", "cm", false).ok, false);
  assert.equal(G.parseMeasure("-2", "cm", true).v, -200);
  assert.equal(G.parseMeasure("−0.5", "cm", true).v, -50); // typographic minus
  assert.equal(G.parseMeasure("+1", "cm", true).v, 100);
  assert.equal(G.parseMeasure("1/2", "cm").ok, false); // fractions only in inches
  assert.equal(G.parseMeasure("22 1/2", "in").v, 90000);
  assert.equal(G.parseMeasure("22-1/2", "in").ok, false);
  assert.match(G.parseMeasure("22-1/2", "in").msg, /space/);
  assert.equal(G.parseMeasure("1/3", "in").ok, false);
  assert.equal(G.parseMeasure("22 5/4", "in").ok, false);
  assert.equal(G.parseMeasure("0.125", "in").v, 500);
  assert.equal(G.parseMeasure("abc", "cm").ok, false);
  assert.equal(G.parseMeasure("", "cm").blank, true);
});

// Mislead 4: blanks treated as zero, impossible values, unfinished chart passing as finished.
test("a blank increment is an error, not zero", () => {
  const r = chart({ rows: [row({ base: "100", inc: "" })] });
  assert.equal(r.complete, false);
  assert.match(r.errors.join(" "), /enter the increment/);
  assert.deepEqual(shown(r.rows[0]), [null, "100", null, null, null]);
});

test("one blank step blanks only the sizes that depend on it", () => {
  const steps = { "s→m": "2", "m→l": "2", "l→xl": "", "xl→xxl": "3" };
  const r = chart({ rows: [row({ base: "50", mode: "steps", steps })] });
  assert.deepEqual(shown(r.rows[0]), ["48", "50", "52", null, null]);
  assert.equal(r.complete, false);
  assert.match(r.errors.join(" "), /L→XL/);
});

test("a size that works out at or below zero is flagged, not printed as fine", () => {
  const r = chart({ base: "xxl", rows: [row({ name: "Pocket drop", base: "3", inc: "1" })] });
  assert.equal(r.complete, false);
  assert.deepEqual(r.rows[0].bad, [0, 1]); // S = -1, M = 0
  assert.match(r.errors.join(" "), /size S works out at −1 cm/);
});

test("missing base size, zero base, empty chart and unnamed rows never read as complete", () => {
  assert.equal(chart({ base: "", rows: [row({ base: "100", inc: "4" })] }).complete, false);
  assert.equal(chart({ rows: [row({ base: "0", inc: "4" })] }).complete, false);
  const empty = chart({ rows: [row({ name: "" })] });
  assert.equal(empty.empty, true);
  assert.equal(empty.complete, false);
  const unnamed = chart({ rows: [row({ name: " ", base: "10", inc: "1" })] });
  assert.match(unnamed.errors.join(" "), /give the measurement a name/);
});

test("negative and suspiciously large increments are warned about", () => {
  const r = chart({ rows: [row({ name: "Neck drop", base: "8", inc: "-0.5" }), row({ name: "Chest", base: "52", inc: "20" })] });
  assert.equal(r.complete, true);
  assert.match(r.warnings.join(" "), /negative/);
  assert.match(r.warnings.join(" "), /misplaced decimal/);
});

// Mislead 5: stale context after a unit or size-set change.
test("changing the size set never re-maps per-step increments onto other steps", () => {
  const steps = { "s→m": "2", "m→l": "3", "l→xl": "4", "xl→xxl": "5" };
  const before = chart({ rows: [row({ base: "50", mode: "steps", steps })] });
  assert.equal(before.complete, true);
  // A size inserted between M and L: M→L no longer exists, the two new steps are blank errors.
  const after = chart({ sizesText: "S, M, ML, L, XL, XXL", rows: [row({ base: "50", mode: "steps", steps })] });
  assert.equal(after.complete, false);
  assert.match(after.errors.join(" "), /M→ML: enter the increment/);
  assert.match(after.warnings.join(" "), /M→L \(3\) is not used/);
  assert.deepEqual(shown(after.rows[0]), ["48", "50", null, null, null, null]);
});

test("removing the base size from the set makes the chart refuse to grade", () => {
  const r = chart({ sizesText: "S, L, XL", base: "m", rows: [row({ base: "100", inc: "4" })] });
  assert.equal(r.complete, false);
  assert.match(r.errors.join(" "), /Choose the base size/);
  assert.deepEqual(r.rows[0].values, [null, null, null]);
});

test("switching unit empties every number but keeps names and grade types", () => {
  const s = { v: 1, unit: "cm", sizesText: "S, M", base: "s", rows: [row({ base: "52", inc: "2", mode: "steps", steps: { "s→m": "2" } })] };
  assert.equal(G.hasValues(s), true);
  const c = G.clearValues(s);
  assert.equal(G.hasValues(c), false);
  assert.equal(c.rows[0].name, "Chest");
  assert.equal(c.rows[0].mode, "steps");
  assert.equal(s.rows[0].base, "52", "the original state is not mutated");
});

// Mislead 6: size sets typed two ways, out of order, or unevenly spaced.
test("duplicate sizes are refused, including XXL vs 2XL and case/space variants", () => {
  assert.match(G.parseSizes("S, M, m, L").errors.join(" "), /same size typed twice/);
  assert.match(G.parseSizes("S, M, L, XL, XXL, 2XL").errors.join(" "), /typed two ways/);
  assert.match(G.parseSizes("28, 30, 3 0").errors.join(" "), /typed twice/);
  assert.match(G.parseSizes("S M L").errors.join(" "), /commas/);
  assert.match(G.parseSizes("M").errors.join(" "), /at least two/);
  assert.deepEqual(G.parseSizes("S, , M,").sizes.map((z) => z.label), ["S", "M"]);
});

test("sizes out of order are warned about", () => {
  assert.match(G.parseSizes("L, M, S").warnings.join(" "), /M comes before|L comes before/);
  assert.match(G.parseSizes("32, 30, 34").warnings.join(" "), /30/);
  assert.deepEqual(G.parseSizes("XS, S, M, L, XL, 2XL, 3XL").warnings, []);
});

test("uneven numeric sizes warn when a uniform increment is used", () => {
  const r = chart({ sizesText: "28, 30, 32, 36", base: "30", rows: [row({ name: "Waist", base: "76", inc: "5" })] });
  assert.match(r.warnings.join(" "), /32 → 36/);
  const perStep = chart({ sizesText: "28, 30, 32, 36", base: "30",
    rows: [row({ name: "Waist", base: "76", mode: "steps", steps: { "28→30": "5", "30→32": "5", "32→36": "10" } })] });
  assert.equal(perStep.warnings.some((w) => /do not step evenly/.test(w)), false);
  assert.deepEqual(shown(perStep.rows[0]), ["71", "76", "81", "91"]);
});

test("look-alike measurement names are flagged", () => {
  const r = chart({ rows: [row({ name: "Chest", base: "100", inc: "4" }), row({ name: "chest ", base: "50", inc: "2" })] });
  assert.match(r.warnings.join(" "), /look like the same measurement/);
});

// Saved data: a damaged save must not open as an empty chart.
test("readSaved refuses damaged or foreign data and accepts its own", () => {
  assert.deepEqual(G.readSaved(null), { ok: true, state: null });
  assert.equal(G.readSaved("{\"v\":1,\"unit\":\"cm\",\"sizesText\":\"S").ok, false);
  assert.equal(G.readSaved("{}").ok, false);
  assert.equal(G.readSaved("null").ok, false);
  assert.equal(G.readSaved(JSON.stringify({ v: 1, unit: "cm", sizesText: "S,M", base: "s", rows: [{ name: 1 }] })).ok, false);
  const good = { v: 1, title: "", unit: "in", sizesText: "S, M", base: "s", rows: [row({ base: "40" })] };
  assert.deepEqual(G.readSaved(JSON.stringify(good)).state, good);
});

// Review fixes (MSME-416 review, 29 Dec 2026).
test("readSaved refuses a saved chart with no title or base (it broke Print and showed 'undefined')", () => {
  const good = { v: 1, title: "", unit: "cm", sizesText: "S, M", base: "", rows: [] };
  assert.equal(G.readSaved(JSON.stringify(good)).ok, true);
  for (const k of ["title", "base"]) {
    const bad = Object.assign({}, good); delete bad[k];
    assert.equal(G.readSaved(JSON.stringify(bad)).ok, false, k);
    assert.equal(G.readSaved(JSON.stringify(Object.assign({}, good, { [k]: 5 }))).ok, false, k);
  }
});

test("a fraction's numerator is capped like a whole number, so pasted digits cannot become a huge value", () => {
  assert.equal(G.parseMeasure("99999999999999999999/32", "in", false).ok, false);
  assert.equal(G.parseMeasure("1000000/2", "in", false).ok, false);
  assert.equal(G.parseMeasure("45/32", "in", false).v, 45 * 125);
});

test("choosing another base size with base values typed asks first; a first choice does not", () => {
  const s = { base: "m", rows: [row({ base: "54" })] };
  assert.equal(G.rebaseNeedsConfirm(s, "xl"), true);
  assert.equal(G.rebaseNeedsConfirm(s, "m"), false);
  assert.equal(G.rebaseNeedsConfirm(s, ""), false);
  assert.equal(G.rebaseNeedsConfirm({ base: "", rows: s.rows }, "xl"), false);
  assert.equal(G.rebaseNeedsConfirm({ base: "m", rows: [row({ base: " " })] }, "xl"), false);
});

test("on a phone, where the unit column header is hidden, each measurement block names its unit", () => {
  const fs = require("node:fs"), path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "../assets/tool.css"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "../assets/app.js"), "utf8");
  const phone = css.slice(css.indexOf("@media screen and (max-width:620px)"), css.indexOf("@media print"));
  assert.match(phone, /\.chart tbody th::after \{ content:" \(" attr\(data-unit\) "\)"/);
  assert.match(app, /el\("th", \{ scope: "row", "data-unit": u \}, r\.name\)/);
});
