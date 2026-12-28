/* Garment size-set grading — pure arithmetic. No DOM, no network.
   Loaded as a browser global (window.Grading) and as a CommonJS module for node --test.

   Model: sizes s0..s(n-1) listed small to large, one of them the base size. For every measurement
   (point of measure) the user gives the base-size value and the increment for each step between
   neighbouring sizes: d[i] = value(s[i+1]) - value(s[i]). Sizes right of the base add increments,
   sizes left of it subtract them. Everything is held as an exact integer count of sub-units
   (1/100 cm, or 1/4000 inch so both 1/32 inch and 0.001 inch are exact): there is no rounding. */
(function (root) {
  "use strict";

  var UNITS = {
    cm: { scale: 100, maxDec: 2, name: "cm" },
    in: { scale: 4000, maxDec: 3, name: "inch" }
  };
  var DENOMS = [2, 4, 8, 16, 32];
  var FRAC_CHARS = { "½": "1/2", "¼": "1/4", "¾": "3/4", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8" };
  var MAX_INT_DIGITS = 6;
  var LARGE_STEP_PCT = 20; // this tool's own typo check, not an industry rule
  // Usual small-to-large letter sizes; aliases share a rank so "XXL" and "2XL" read as one size.
  var LETTER_RANK = {
    xxxs: 0, "3xs": 0, xxs: 1, "2xs": 1, xs: 2, s: 3, m: 4, l: 5, xl: 6,
    xxl: 7, "2xl": 7, xxxl: 8, "3xl": 8, xxxxl: 9, "4xl": 9, "5xl": 10, "6xl": 11
  };

  function fail(msg) { return { ok: false, msg: msg }; }

  /* Strict reader for one typed measurement. Returns {ok, v} with v in sub-units, or {ok:false, msg}
     ({blank:true} when nothing was typed). A comma is accepted only as a well-formed thousands
     separator (1,000 or 1,00,000); a decimal comma is refused rather than guessed. */
  function parseMeasure(text, unit, signed) {
    var u = UNITS[unit];
    if (!u) return fail("unknown unit " + unit);
    var shown = String(text == null ? "" : text).trim();
    if (shown === "") return { ok: false, blank: true, msg: "blank" };
    var q = "“" + shown + "”";
    var s = shown, sign = 1;
    if (/^[+\-−]/.test(s)) {
      if (!signed) return fail(q + ": a measurement cannot be negative");
      if (s[0] !== "+") sign = -1;
      s = s.slice(1).trim();
    }
    s = s.replace(/[½¼¾⅛⅜⅝⅞]/g, function (c) { return " " + FRAC_CHARS[c]; }).trim();
    var v, m = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(s);
    if (m) {
      if (unit !== "in") return fail(q + ": fractions are for inches; in cm type a decimal such as 0.5");
      var whole = m[1] === undefined ? 0 : parseInt(m[1], 10), num = parseInt(m[2], 10), den = parseInt(m[3], 10);
      if (DENOMS.indexOf(den) < 0) return fail(q + ": use a fraction in halves, quarters, 8ths, 16ths or 32nds");
      if (m[1] !== undefined && num >= den) return fail(q + ": the fraction after the whole number must be less than 1");
      if (String(whole).length > MAX_INT_DIGITS || m[2].length > MAX_INT_DIGITS) return fail(q + ": too large");
      v = whole * u.scale + num * (u.scale / den);
    } else {
      m = /^(\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})?(?:\.(\d+))?$/.exec(s);
      if (!m || (m[1] === undefined && m[2] === undefined)) {
        if (/,/.test(s)) return fail(q + ": a comma is only read as a thousands separator (1,000 or 1,00,000). For a decimal use a point, e.g. 1.5");
        if (/\d-\d/.test(s)) return fail(q + ": for a whole number and a fraction leave a space, e.g. 22 1/2");
        return fail(q + ": not a number");
      }
      var ip = (m[1] || "0").replace(/,/g, ""), dec = m[2] || "";
      if (ip.replace(/^0+(?=\d)/, "").length > MAX_INT_DIGITS) return fail(q + ": too large");
      if (dec.length > u.maxDec) return fail(q + ": use at most " + u.maxDec + " decimal places in " + u.name);
      while (dec.length < u.maxDec) dec += "0";
      v = parseInt(ip, 10) * u.scale + parseInt(dec, 10) * (u.scale / Math.pow(10, u.maxDec));
    }
    return { ok: true, v: sign * v || 0 };
  }

  function sizeKey(label) { return String(label).toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function nameKey(label) { return String(label).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""); }
  function stepKey(a, b) { return a.key + "→" + b.key; }

  /* Sizes from comma-separated text. Errors stop the chart; warnings are shown beside it. */
  function parseSizes(text) {
    var out = { sizes: [], errors: [], warnings: [], numericGaps: [] };
    var parts = String(text == null ? "" : text).split(/[,;]/), seen = {}, rankSeen = {};
    for (var i = 0; i < parts.length; i++) {
      var label = parts[i].trim();
      if (label === "") continue;
      var key = sizeKey(label);
      if (key === "") { out.errors.push("Size “" + label + "” has no letters or digits."); continue; }
      if (seen[key] !== undefined) { out.errors.push("Size “" + seen[key] + "” and “" + label + "” are the same size typed twice."); continue; }
      var rank = LETTER_RANK[key];
      if (rank !== undefined && rankSeen[rank] !== undefined) {
        out.errors.push("Size “" + rankSeen[rank] + "” and “" + label + "” are the same size typed two ways.");
        continue;
      }
      seen[key] = label;
      if (rank !== undefined) rankSeen[rank] = label;
      out.sizes.push({ label: label, key: key });
    }
    var n = out.sizes.length;
    if (n < 2) {
      out.errors.push(n === 1 && /\s/.test(out.sizes[0].label)
        ? "Separate the sizes with commas, e.g. S, M, L."
        : "Enter at least two sizes, separated by commas.");
      return out;
    }
    var ranks = out.sizes.map(function (z) { return LETTER_RANK[z.key]; });
    var nums = out.sizes.map(function (z) { return /^\d+(\.\d+)?$/.test(z.label) ? Number(z.label) : undefined; });
    var order = ranks.every(function (r) { return r !== undefined; }) ? ranks
      : nums.every(function (x) { return x !== undefined; }) ? nums : null;
    if (order) {
      for (i = 1; i < n; i++) {
        if (order[i] <= order[i - 1]) {
          out.warnings.push("Sizes are not in small-to-large order: " + out.sizes[i - 1].label + " comes before " +
            out.sizes[i].label + ". Increments are applied left to right exactly as the sizes are listed.");
          break;
        }
      }
    }
    if (order === nums) {
      var gaps = [];
      for (i = 1; i < n; i++) gaps.push(nums[i] - nums[i - 1]);
      var common = mode(gaps);
      for (i = 0; i < gaps.length; i++) {
        if (gaps[i] !== common) out.numericGaps.push(out.sizes[i].label + " → " + out.sizes[i + 1].label);
      }
    }
    return out;
  }

  function mode(xs) {
    var count = {}, best = xs[0], bestN = 0;
    for (var i = 0; i < xs.length; i++) {
      count[xs[i]] = (count[xs[i]] || 0) + 1;
      if (count[xs[i]] > bestN) { best = xs[i]; bestN = count[xs[i]]; }
    }
    return best;
  }

  /* Decimal places a value needs (0..maxPlaces) when written as v / 10^maxPlaces. */
  function placesNeeded(v, maxPlaces) {
    var p = maxPlaces;
    while (p > 0 && v % Math.pow(10, maxPlaces - p + 1) === 0) p--;
    return p;
  }

  function fixed(abs, maxPlaces, places) {
    var div = Math.pow(10, maxPlaces), w = Math.floor(abs / div), r = String(abs % div);
    while (r.length < maxPlaces) r = "0" + r;
    return places ? w + "." + r.slice(0, places) : String(w);
  }

  /* One display style per row so a column reads the same way: cm with as many decimals as the row
     needs; inches as fractions when every value is a whole number of 32nds, else exact decimals. */
  function rowStyle(values, unit) {
    var known = values.filter(function (v) { return v !== null; });
    if (unit === "in" && known.every(function (v) { return v % 125 === 0; })) return { frac: true };
    var maxP = unit === "in" ? 5 : 2, mul = unit === "in" ? 25 : 1, p = 0;
    known.forEach(function (v) { p = Math.max(p, placesNeeded(Math.abs(v) * mul, maxP)); });
    return { places: p };
  }

  function format(v, unit, style, signed) {
    var sign = v < 0 ? "−" : (signed && v > 0 ? "+" : ""), abs = Math.abs(v);
    style = style || rowStyle([v], unit);
    if (unit === "in" && style.frac) {
      var w = Math.floor(abs / 4000), n = (abs % 4000) / 125, d = 32;
      while (n && n % 2 === 0) { n /= 2; d /= 2; }
      if (!n) return sign + w;
      return sign + (w ? w + " " : "") + n + "/" + d;
    }
    return unit === "in" ? sign + fixed(abs * 25, 5, style.places) : sign + fixed(abs, 2, style.places);
  }

  function isBlankRow(row) {
    if (String(row.name || "").trim() || String(row.base || "").trim() || String(row.inc || "").trim()) return false;
    var st = row.steps || {};
    return Object.keys(st).every(function (k) { return !String(st[k] || "").trim(); });
  }

  /* The whole chart. state: {unit, sizesText, base (size key), rows:[{name, base, mode, inc, steps}]}. */
  function grade(state) {
    var unit = UNITS[state.unit] ? state.unit : "cm";
    var sz = parseSizes(state.sizesText);
    var res = { unit: unit, sizes: sz.sizes, baseIdx: -1, rows: [], errors: sz.errors.slice(), warnings: sz.warnings.slice(), empty: false, complete: false };
    var sizes = sz.sizes, n = sizes.length;
    if (!sz.errors.length) {
      for (var i = 0; i < n; i++) if (sizes[i].key === state.base) res.baseIdx = i;
      if (res.baseIdx < 0) res.errors.push("Choose the base size: the size your base measurements were taken from.");
    }
    var rows = (state.rows || []).filter(function (r) { return !isBlankRow(r); });
    res.empty = rows.length === 0;
    var names = {}, uniformUsed = false;
    rows.forEach(function (row, ri) {
      var label = String(row.name || "").trim();
      var who = label ? "“" + label + "”" : "Row " + (ri + 1);
      var out = { name: label || "(unnamed)", values: [], bad: [], steps: [], rule: "", errors: [], warnings: [] };
      if (!label) out.errors.push(who + ": give the measurement a name.");
      else {
        var nk = nameKey(label);
        if (names[nk] !== undefined) res.warnings.push("“" + names[nk] + "” and “" + label + "” look like the same measurement entered twice.");
        else names[nk] = label;
      }
      var b = parseMeasure(row.base, unit, false);
      if (!b.ok) out.errors.push(who + ", base size: " + (b.blank ? "enter the base measurement." : b.msg));
      else if (b.v === 0) out.errors.push(who + ", base size: a measurement of 0 cannot be graded.");
      if (row.mode === "steps") {
        var st = row.steps || {}, live = {};
        for (i = 0; i + 1 < n; i++) {
          var k = stepKey(sizes[i], sizes[i + 1]), lab = sizes[i].label + "→" + sizes[i + 1].label;
          live[k] = true;
          out.steps.push(stepOf(parseMeasure(st[k], unit, true), who + ", " + lab, out));
        }
        Object.keys(st).forEach(function (k2) {
          if (!live[k2] && String(st[k2] || "").trim()) {
            out.warnings.push(who + ": the increment typed for " + k2.toUpperCase() + " (" + String(st[k2]).trim() + ") is not used, because those two sizes are no longer next to each other in the size set.");
          }
        });
      } else {
        uniformUsed = true;
        var one = stepOf(parseMeasure(row.inc, unit, true), who + ", increment", out);
        for (i = 0; i + 1 < n; i++) out.steps.push(one);
      }
      var known = out.steps.filter(function (d) { return d !== null; });
      if (known.some(function (d) { return d < 0; })) out.warnings.push(who + ": an increment is negative, so this measurement gets smaller as sizes go up. Check the sign.");
      if (b.ok && b.v > 0 && known.some(function (d) { return Math.abs(d) * 100 > b.v * LARGE_STEP_PCT; })) {
        out.warnings.push(who + ": one step changes it by more than " + LARGE_STEP_PCT + "% of the base value. Check for a misplaced decimal point.");
      }
      // Walk out from the base: a value is known only if the base and every step to it are known.
      var bi = res.baseIdx;
      for (i = 0; i < n; i++) out.values.push(null);
      if (bi >= 0 && b.ok && b.v > 0) {
        out.values[bi] = b.v;
        for (i = bi + 1; i < n; i++) out.values[i] = out.values[i - 1] === null || out.steps[i - 1] === null ? null : out.values[i - 1] + out.steps[i - 1];
        for (i = bi - 1; i >= 0; i--) out.values[i] = out.values[i + 1] === null || out.steps[i] === null ? null : out.values[i + 1] - out.steps[i];
        for (i = 0; i < n; i++) {
          if (out.values[i] !== null && out.values[i] <= 0) {
            out.bad.push(i);
            out.errors.push(who + ": size " + sizes[i].label + " works out at " + format(out.values[i], unit) + " " + UNITS[unit].name + ", which cannot be cut.");
          }
        }
      }
      out.style = rowStyle(out.values, unit);
      out.rule = ruleText(out, sizes, unit, row.mode === "steps");
      res.rows.push(out);
      res.errors = res.errors.concat(out.errors);
      res.warnings = res.warnings.concat(out.warnings);
    });
    if (uniformUsed && sz.numericGaps.length) {
      res.warnings.push("The numeric sizes do not step evenly (" + sz.numericGaps.join(", ") + "). A uniform increment adds the same amount at every listed step, so a bigger jump in size gets no bigger grade. Use per-step increments where it should.");
    }
    res.complete = !res.empty && res.errors.length === 0;
    return res;
  }

  function stepOf(p, where, out) {
    if (p.ok) return p.v;
    out.errors.push(where + ": " + (p.blank ? "enter the increment (type 0 if it does not change)." : p.msg));
    return null;
  }

  function ruleText(out, sizes, unit, perStep) {
    if (!out.steps.length) return "";
    var f = function (d) { return d === null ? "?" : format(d, unit, null, true); };
    if (!perStep) return f(out.steps[0]) + " per size";
    return out.steps.map(function (d, i) { return sizes[i].label + "→" + sizes[i + 1].label + " " + f(d); }).join(", ");
  }

  /* The values typed under one unit mean nothing in another: switching unit keeps the names and
     grade types but empties every number. */
  function clearValues(state) {
    var next = JSON.parse(JSON.stringify(state));
    (next.rows || []).forEach(function (r) { r.base = ""; r.inc = ""; r.steps = {}; });
    return next;
  }

  function hasValues(state) {
    return (state.rows || []).some(function (r) {
      return String(r.base || "").trim() || String(r.inc || "").trim() ||
        Object.keys(r.steps || {}).some(function (k) { return String(r.steps[k] || "").trim(); });
    });
  }

  /* Base values are measurements taken on the base size: choosing another base re-reads them as that
     size's measurements, so the page asks first. */
  function rebaseNeedsConfirm(state, to) {
    return !!state.base && !!to && to !== state.base &&
      (state.rows || []).some(function (r) { return String(r.base || "").trim() !== ""; });
  }

  /* A saved chart read back from storage: refuse anything that is not the shape this tool wrote. */
  function readSaved(text) {
    if (text === null || text === undefined) return { ok: true, state: null };
    var d;
    try { d = JSON.parse(text); } catch (e) { return { ok: false, msg: "the saved chart is not readable (" + e.message + ")" }; }
    if (!d || typeof d !== "object" || d.v !== 1 || !Array.isArray(d.rows) || typeof d.sizesText !== "string" ||
        typeof d.title !== "string" || typeof d.base !== "string" || !UNITS[d.unit]) {
      return { ok: false, msg: "the saved chart is not in the form this tool writes" };
    }
    var okRow = function (r) {
      return r && typeof r === "object" && ["name", "base", "inc"].every(function (k) { return typeof r[k] === "string"; }) &&
        (r.mode === "uniform" || r.mode === "steps") && r.steps && typeof r.steps === "object";
    };
    if (!d.rows.every(okRow)) return { ok: false, msg: "a saved measurement row is damaged" };
    return { ok: true, state: d };
  }

  var api = {
    UNITS: UNITS, LARGE_STEP_PCT: LARGE_STEP_PCT,
    parseMeasure: parseMeasure, parseSizes: parseSizes, sizeKey: sizeKey, stepKey: stepKey,
    format: format, rowStyle: rowStyle, grade: grade, clearValues: clearValues, hasValues: hasValues, rebaseNeedsConfirm: rebaseNeedsConfirm, readSaved: readSaved
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Grading = api;
})(typeof self !== "undefined" ? self : this);
