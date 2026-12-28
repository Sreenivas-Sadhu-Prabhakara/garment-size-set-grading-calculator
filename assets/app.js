/* Garment size-set grading calculator — page wiring. The arithmetic lives in grading.js. */
(function () {
  "use strict";
  var G = window.Grading;
  var KEY = "omsme-size-grading-v1";
  var $ = function (id) { return document.getElementById(id); };

  function blankRow() { return { name: "", base: "", mode: "uniform", inc: "", steps: {} }; }
  function fresh() { return { v: 1, title: "", unit: "cm", sizesText: "", base: "", rows: [blankRow()] }; }

  var state = fresh(), canSave = true;

  function load() {
    var text = null;
    try { text = localStorage.getItem(KEY); } catch (e) { text = null; }
    var r = G.readSaved(text);
    if (!r.ok) {
      canSave = false; // leave the damaged copy alone until the user chooses to discard it
      $("storage-msg").textContent = "Your saved chart could not be opened: " + r.msg + ".";
      $("storage-problem").hidden = false;
      return;
    }
    if (r.state) state = r.state;
  }

  function save() {
    if (!canSave) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { setStatus("bad", "This browser refused to save the chart (" + e.message + "). Print it before closing the page."); }
  }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "class") n.className = attrs[k]; else n.setAttribute(k, attrs[k]);
    });
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function unitName() { return G.UNITS[state.unit].name; }

  function field(id, labelText, value, f, suffix, placeholder) {
    var wrap = el("div", { class: "field" });
    wrap.appendChild(el("label", { for: id }, labelText));
    var box = el("div", { class: suffix ? "inp has-suf" : "inp" });
    var inp = el("input", { type: "text", id: id, "data-f": f, autocomplete: "off", inputmode: state.unit === "cm" ? "decimal" : "text" });
    if (placeholder) inp.setAttribute("placeholder", placeholder);
    inp.value = value || "";
    box.appendChild(inp);
    if (suffix) box.appendChild(el("span", { class: "suf", "aria-hidden": "true" }, suffix));
    wrap.appendChild(box);
    return wrap;
  }

  function renderSizes() {
    var sz = G.parseSizes(state.sizesText), sel = $("base");
    sel.textContent = "";
    sel.appendChild(el("option", { value: "" }, sz.sizes.length ? "— choose the base size —" : "— enter the sizes first —"));
    sz.sizes.forEach(function (z) { sel.appendChild(el("option", { value: z.key }, z.label)); });
    sel.value = sz.sizes.some(function (z) { return z.key === state.base; }) ? state.base : "";
    document.querySelectorAll("[data-unit]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-unit") === state.unit)); });
    return sz;
  }

  function renderRows() {
    var sz = renderSizes(), host = $("rows"), u = unitName();
    var baseLabel = (sz.sizes.filter(function (z) { return z.key === state.base; })[0] || {}).label;
    host.textContent = "";
    state.rows.forEach(function (r, i) {
      var box = el("div", { class: "mrow", "data-i": String(i) });
      box.appendChild(el("h3", { class: "mrow-h" }, "Measurement " + (i + 1)));
      var grid = el("div", { class: "mgrid" });
      grid.appendChild(field("r" + i + "-name", "Name (point of measure)", r.name, "name", "", "e.g. Chest, Waist, Sleeve length"));
      grid.appendChild(field("r" + i + "-base", "Value at base size" + (baseLabel ? " " + baseLabel : ""), r.base, "base", u, state.unit === "cm" ? "e.g. 52.5" : "e.g. 20 1/2"));
      var mf = el("div", { class: "field" });
      mf.appendChild(el("label", { for: "r" + i + "-mode" }, "Grade increment"));
      var sel = el("select", { id: "r" + i + "-mode", "data-f": "mode" });
      sel.appendChild(el("option", { value: "uniform" }, "Same every step"));
      sel.appendChild(el("option", { value: "steps" }, "Different per step"));
      sel.value = r.mode;
      mf.appendChild(sel);
      grid.appendChild(mf);
      if (r.mode !== "steps") grid.appendChild(field("r" + i + "-inc", "Increment per size", r.inc, "inc", u, state.unit === "cm" ? "e.g. 2 or 0" : "e.g. 1/2 or 0"));
      box.appendChild(grid);
      if (r.mode === "steps") {
        var steps = el("div", { class: "steps" });
        if (sz.sizes.length < 2) steps.appendChild(el("p", { class: "fine" }, "Enter the size set first: one increment box appears for each step."));
        for (var s = 0; s + 1 < sz.sizes.length; s++) {
          var k = G.stepKey(sz.sizes[s], sz.sizes[s + 1]);
          var f = field("r" + i + "-s" + s, sz.sizes[s].label + " → " + sz.sizes[s + 1].label, r.steps[k], "step", u, "");
          f.querySelector("input").setAttribute("data-k", k);
          steps.appendChild(f);
        }
        box.appendChild(steps);
      }
      var rm = el("button", { type: "button", class: "rm", "data-rm": String(i) }, "Remove");
      rm.setAttribute("aria-label", "Remove measurement " + (i + 1) + (r.name ? " (" + r.name + ")" : ""));
      box.appendChild(rm);
      host.appendChild(box);
    });
  }

  function setStatus(kind, text) {
    var s = $("status");
    s.className = "status " + kind;
    s.textContent = text;
  }

  function list(id, items) {
    var ul = $(id);
    ul.textContent = "";
    items.forEach(function (t) { ul.appendChild(el("li", null, t)); });
  }

  function renderResult() {
    var res = G.grade(state), sizes = res.sizes, u = unitName();
    var sizeOnly = G.parseSizes(state.sizesText);
    list("size-msgs", sizeOnly.errors.concat(sizeOnly.warnings));
    list("errors", res.errors);
    list("warnings", res.warnings);
    if (res.empty) setStatus("none", "No measurements yet: fill in section 2. Nothing below is a chart to cut from.");
    else if (!res.complete) setStatus("bad", "INCOMPLETE: " + res.errors.length + " problem" + (res.errors.length === 1 ? "" : "s") + " below. Do not cut from this chart until they are fixed.");
    else setStatus("ok", "Complete: " + res.rows.length + " measurement" + (res.rows.length === 1 ? "" : "s") + " across " + sizes.length + " sizes, in " + u + "." + (res.warnings.length ? " Read the " + res.warnings.length + " warning" + (res.warnings.length === 1 ? "" : "s") + " below." : ""));

    var t = $("chart");
    t.textContent = "";
    if (!sizes.length || res.empty) return;
    var cap = el("caption", { class: "vh" }, "Graded measurements in " + u + "; the base size is marked");
    t.appendChild(cap);
    var thead = el("thead"), hr = el("tr");
    hr.appendChild(el("th", { scope: "col" }, "Measurement (" + u + ")"));
    sizes.forEach(function (z, i) {
      hr.appendChild(el("th", { scope: "col", class: "num" + (i === res.baseIdx ? " base" : "") }, z.label + (i === res.baseIdx ? " (base)" : "")));
    });
    hr.appendChild(el("th", { scope: "col" }, "Grade rule"));
    thead.appendChild(hr);
    t.appendChild(thead);
    var tb = el("tbody");
    res.rows.forEach(function (r) {
      var tr = el("tr");
      tr.appendChild(el("th", { scope: "row", "data-unit": u }, r.name));
      sizes.forEach(function (z, i) {
        var v = r.values[i], bad = r.bad.indexOf(i) >= 0;
        var td = el("td", { class: "num" + (i === res.baseIdx ? " base" : "") + (bad || v === null ? " badcell" : ""), "data-label": z.label + (i === res.baseIdx ? " (base)" : "") });
        td.textContent = v === null ? "—" : G.format(v, res.unit, r.style) + (bad ? " ✕" : "");
        if (v === null) td.appendChild(el("span", { class: "vh" }, " missing"));
        if (bad) td.appendChild(el("span", { class: "vh" }, " cannot be cut"));
        tr.appendChild(td);
      });
      tr.appendChild(el("td", { class: "rule", "data-label": "Grade rule" }, r.rule));
      tb.appendChild(tr);
    });
    t.appendChild(tb);
  }

  function printHead() {
    var sz = G.parseSizes(state.sizesText);
    var base = (sz.sizes.filter(function (z) { return z.key === state.base; })[0] || {}).label || "not chosen";
    $("p-title").textContent = state.title.trim() || "Graded measurement chart";
    $("p-meta").textContent = "Unit: " + unitName() + " · Base size: " + base + " · Sizes: " + sz.sizes.map(function (z) { return z.label; }).join(", ") +
      " · Printed " + new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " · Open MSME size-set grading calculator";
  }

  function changed(structure) { save(); if (structure) renderRows(); renderResult(); }

  $("title").addEventListener("input", function () { state.title = this.value; changed(false); });
  $("sizes").addEventListener("input", function () { state.sizesText = this.value; changed(true); });
  $("base").addEventListener("change", function () {
    var to = this.value, label = this.options[this.selectedIndex].text;
    if (G.rebaseNeedsConfirm(state, to) && !window.confirm("Make " + label + " the base size? The base values you typed will now be read as " + label +
      " measurements and every other size moves with them. Cancel if they were measured on another size.")) { renderSizes(); return; }
    state.base = to; changed(true);
  });
  document.querySelectorAll("[data-preset]").forEach(function (b) {
    b.addEventListener("click", function () { state.sizesText = b.getAttribute("data-preset"); $("sizes").value = state.sizesText; changed(true); });
  });
  document.querySelectorAll("[data-unit]").forEach(function (b) {
    b.addEventListener("click", function () {
      var to = b.getAttribute("data-unit");
      if (to === state.unit) return;
      if (G.hasValues(state)) {
        if (!window.confirm("Switch to " + G.UNITS[to].name + "? Every number you typed is in " + unitName() + " and will be emptied. Names and grade types stay. Nothing is converted.")) return;
        state = G.clearValues(state);
      }
      state.unit = to;
      changed(true);
    });
  });

  var rows = $("rows");
  rows.addEventListener("input", function (e) {
    var f = e.target.getAttribute("data-f"), box = e.target.closest(".mrow");
    if (!f || !box || f === "mode") return;
    var r = state.rows[Number(box.getAttribute("data-i"))];
    if (f === "step") r.steps[e.target.getAttribute("data-k")] = e.target.value; else r[f] = e.target.value;
    changed(false);
  });
  rows.addEventListener("change", function (e) {
    if (e.target.getAttribute("data-f") !== "mode") return;
    var r = state.rows[Number(e.target.closest(".mrow").getAttribute("data-i"))];
    r.mode = e.target.value === "steps" ? "steps" : "uniform";
    changed(true);
    var first = document.querySelector('.mrow[data-i="' + state.rows.indexOf(r) + '"] .steps input, .mrow[data-i="' + state.rows.indexOf(r) + '"] [data-f=inc]');
    if (first) first.focus();
  });
  rows.addEventListener("click", function (e) {
    var i = e.target.getAttribute("data-rm");
    if (i === null) return;
    var r = state.rows[Number(i)];
    if (G.hasValues({ rows: [r] }) || r.name.trim()) {
      if (!window.confirm("Remove the measurement " + (r.name.trim() ? "“" + r.name.trim() + "”" : (Number(i) + 1)) + " and its figures?")) return;
    }
    state.rows.splice(Number(i), 1);
    if (!state.rows.length) state.rows.push(blankRow());
    changed(true);
  });
  $("add-row").addEventListener("click", function () {
    state.rows.push(blankRow());
    changed(true);
    var last = rows.querySelector(".mrow:last-child input");
    if (last) last.focus();
  });
  $("clear-all").addEventListener("click", function () {
    if (!window.confirm("Clear the whole chart, including the size set? This cannot be undone.")) return;
    state = fresh();
    fill();
    changed(true);
  });
  $("start-fresh").addEventListener("click", function () {
    if (!window.confirm("Discard the saved chart that could not be opened, and save from now on?")) return;
    canSave = true;
    $("storage-problem").hidden = true;
    changed(false);
  });
  $("print").addEventListener("click", function () { printHead(); window.print(); });
  window.addEventListener("beforeprint", printHead);

  function fill() { $("title").value = state.title; $("sizes").value = state.sizesText; }

  load();
  fill();
  renderRows();
  renderResult();
})();
