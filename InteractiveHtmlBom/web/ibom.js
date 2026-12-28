/* DOM manipulation and misc code */

var bomsplit;
var canvassplit;
var initDone = false;
var bomSortFunction = null;
var currentSortColumn = null;
var currentSortOrder = null;
var currentHighlightedRowId;
var highlightHandlers = [];
var footprintIndexToHandler = {};
var netsToHandler = {};
var markedFootprints = new Set();
var highlightedFootprints = [];
var highlightedNet = null;
var lastClicked;
var qtyMultiplier = 1;
var footprintHoverState = null;
var bomPositionByFootprint = new Map();

const ACCENT_PALETTES = {
  green: { button: "#00aa00", darkButton: "#44cc44", soft: "#ccffcc", darkSoft: "#226022",
    border: "#29733f", darkBorder: "#84d69a", text: "#12331c", darkText: "#ffffff",
    checked: "#1cb53d", darkChecked: "#2cce54" },
  blue: { button: "#2563eb", darkButton: "#60a5fa", soft: "#dbeafe", darkSoft: "#1e3a5f",
    border: "#2563eb", darkBorder: "#93c5fd", text: "#1e3a8a", darkText: "#eff6ff",
    checked: "#1d4ed8", darkChecked: "#93c5fd" },
  orange: { button: "#c2410c", darkButton: "#fb923c", soft: "#ffedd5", darkSoft: "#63351a",
    border: "#c2410c", darkBorder: "#fdba74", text: "#7c2d12", darkText: "#fff7ed",
    checked: "#9a3412", darkChecked: "#fdba74" },
  purple: { button: "#7c3aed", darkButton: "#c084fc", soft: "#ede9fe", darkSoft: "#493064",
    border: "#7c3aed", darkBorder: "#d8b4fe", text: "#4c1d95", darkText: "#faf5ff",
    checked: "#6d28d9", darkChecked: "#d8b4fe" },
  cyan: { button: "#0e7490", darkButton: "#22d3ee", soft: "#cffafe", darkSoft: "#164e63",
    border: "#0e7490", darkBorder: "#67e8f9", text: "#164e63", darkText: "#ecfeff",
    checked: "#155e75", darkChecked: "#67e8f9" },
  gray: { button: "#475569", darkButton: "#cbd5e1", soft: "#e2e8f0", darkSoft: "#475569",
    border: "#475569", darkBorder: "#cbd5e1", text: "#1e293b", darkText: "#f8fafc",
    checked: "#334155", darkChecked: "#e2e8f0" }
};

function setAccentColor(name) {
  if (!Object.prototype.hasOwnProperty.call(ACCENT_PALETTES, name)) name = "green";
  var palette = ACCENT_PALETTES[name];
  var root = document.getElementById("topmostdiv");
  // Toolbar icon groups invert their children in dark mode.
  var inverted = "#" + (0xffffff ^ parseInt(palette.darkButton.slice(1), 16)).toString(16).padStart(6, "0");
  var variables = {
    "button-light": palette.button, "button-dark-inverted": inverted,
    "solid-light": palette.button, "solid-dark": palette.darkButton,
    "soft-light": palette.soft, "soft-dark": palette.darkSoft,
    "border-light": palette.border, "border-dark": palette.darkBorder,
    "text-light": palette.text, "text-dark": palette.darkText,
    "checked-light": palette.checked, "checked-dark": palette.darkChecked,
    "slider-light": palette.button, "slider-dark": name === "green" ? "#33dd33" : palette.darkButton,
    "focus-light": name === "green" ? "#0278a4" : palette.button,
    "focus-dark": name === "green" ? "#0278a4" : palette.darkButton,
    "input-light": name === "green" ? "auto" : palette.button,
    "input-dark": name === "green" ? "auto" : palette.darkButton,
    "bar-light": name === "green" ? "#1cfb0099" : palette.button + "55",
    "bar-dark": name === "green" ? "#1cfb0099" : palette.darkButton + "55",
    "idle-bg-light": name === "green" ? "#f0f3f1" : "#f1f3f5",
    "idle-bg-dark": name === "green" ? "#354139" : "#323b43",
    "idle-border-light": name === "green" ? "#aeb8b2" : "#aab2bb",
    "idle-border-dark": name === "green" ? "#67736b" : "#687681",
    "idle-text-light": name === "green" ? "#23322a" : "#26313d",
    "idle-text-dark": name === "green" ? "#e4eee7" : "#e2e8f0"
  };
  for (var key of Object.keys(variables)) root.style.setProperty("--accent-" + key, variables[key]);
  root.dataset.accent = name;
  settings.accentColor = name;
  document.getElementById("accentColor").value = name;
  writeStorage("accentColor", name);
}

function getVisibleBomCheckboxes() {
  if (settings.hiddenColumns.includes("checkboxes")) return [];
  return settings.checkboxes.filter(name => !settings.hiddenCheckboxes.includes(name));
}

function setShowBomCheckbox(name, value) {
  if (settings.hiddenColumns.includes("checkboxes")) {
    settings.hiddenColumns = settings.hiddenColumns.filter(c => c !== "checkboxes");
    settings.hiddenCheckboxes = settings.checkboxes.slice();
  }
  settings.hiddenCheckboxes = settings.hiddenCheckboxes.filter(c => c !== name);
  if (!value) settings.hiddenCheckboxes.push(name);
  writeStorage("hiddenColumns", JSON.stringify(settings.hiddenColumns));
  writeStorage("hiddenCheckboxes", JSON.stringify(settings.hiddenCheckboxes));
  populateBomTable();
}

function getBomCheckboxInput(row, name) {
  return Array.from(row.querySelectorAll("input[data-bom-checkbox]"))
    .find(input => input.dataset.bomCheckbox === name);
}

function bomPositionLabel(index) {
  if (index === undefined) return "";
  var letters = "";
  for (var n = Math.floor(index / 7) + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + (n - 1) % 26) + letters;
  }
  return letters + (index % 7 + 1);
}

function positionGridFootprints(index) {
  return (pcbdata.bom.both[index] || []).map(ref => ref[1])
    .filter(i => i in footprintIndexToHandler);
}

function trayGroupKey(index) {
  var group = pcbdata.bom.both[index] || [];
  if (!group.length) return null;
  var valueIndex = config.fields.indexOf("Value");
  var footprintIndex = config.fields.indexOf("Footprint");
  var parts = group.map(ref => {
    var fields = pcbdata.bom.fields[ref[1]] || [];
    return [ref[0], valueIndex < 0 ? "" : fields[valueIndex],
      footprintIndex < 0 ? "" : fields[footprintIndex]];
  });
  parts.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  return JSON.stringify(parts);
}

function setSortedTrayGroups(groups) {
  var valid = new Set(pcbdata.bom.both.map((group, i) => trayGroupKey(i)));
  settings.sortedTrayGroups = Array.isArray(groups) ?
    [...new Set(groups.filter(key => typeof key === "string" && valid.has(key)))] : [];
  writeStorage("sortedTrayGroups", JSON.stringify(settings.sortedTrayGroups));
}

function toggleTraySorted(index) {
  var key = trayGroupKey(index);
  if (key === null) return;
  var groups = new Set(settings.sortedTrayGroups);
  if (groups.has(key)) groups.delete(key);
  else groups.add(key);
  setSortedTrayGroups([...groups]);
  updatePositionGrid();
}

function setPositionGridMode(mode) {
  if (!["hidden", "small", "large"].includes(mode)) mode = "small";
  var previous = settings.positionGridMode;
  if (mode !== previous) clearFootprintHover();
  settings.positionGridMode = mode;
  writeStorage("positionGridMode", mode);
  updatePositionGrid();
  if (initDone && mode !== previous) {
    if (!document.getElementById("position-grid-overlay").hidden) {
      document.getElementById("position-grid-close").focus();
    } else if (previous === "large") {
      document.getElementById("position-grid-toggle").focus();
    }
  }
}

function cyclePositionGridMode() {
  var modes = ["hidden", "small", "large"];
  setPositionGridMode(modes[(modes.indexOf(settings.positionGridMode) + 1) % modes.length]);
}

function updatePositionGridClearance() {
  var pane = document.getElementById("bomdiv");
  var grid = document.getElementById("position-grid");
  var small = settings.positionGridMode === "small" && !grid.hidden && grid.parentElement === pane;
  var clearance = small ? Math.ceil(grid.getBoundingClientRect().height) + 16 : 0;
  var value = clearance + "px";
  if (pane.style.getPropertyValue("--position-grid-clearance") !== value) {
    pane.style.setProperty("--position-grid-clearance", value);
  }
}

function updatePositionGridView() {
  var grid = document.getElementById("position-grid");
  var overlay = document.getElementById("position-grid-overlay");
  var mode = settings.positionGridMode;
  var available = settings.bommode !== "netlist" && settings.bomlayout !== "bom-only";
  var large = available && mode === "large";
  var parent = document.getElementById(large ? "position-grid-overlay-body" : "bomdiv");
  if (grid.parentElement !== parent) parent.appendChild(grid);
  grid.classList.toggle("large", large);
  grid.hidden = !available || mode === "hidden";
  overlay.hidden = !large;
  updatePositionGridClearance();
  var next = { hidden: "small", small: "large", large: "hidden" }[mode];
  document.querySelectorAll("[data-position-grid-toggle]").forEach(button => {
    button.classList.toggle("depressed", mode !== "hidden");
    button.dataset.gridMode = mode;
    button.setAttribute("aria-pressed", String(mode !== "hidden"));
    button.title = "Position grid: " + mode + ". Switch to " + next;
  });
}

function initPositionGrid() {
  var grid = document.getElementById("position-grid");
  for (let index = 0; index < 42; index++) {
    var cell = document.createElement("button");
    cell.type = "button";
    cell.className = "position-cell";
    cell.dataset.positionIndex = index;
    for (var field of ["name", "value", "footprint", "quantity"]) {
      var span = document.createElement("span");
      span.className = "position-" + field;
      if (field === "name") span.textContent = bomPositionLabel(index);
      if (field === "value") {
        var partLine = document.createElement("span");
        partLine.className = "position-part-line";
        var references = document.createElement("span");
        references.className = "position-references";
        partLine.appendChild(references);
        partLine.appendChild(span);
        cell.appendChild(partLine);
      } else {
        cell.appendChild(span);
      }
    }
    cell.onfocus = () => footprintsHovered(positionGridFootprints(index));
    cell.onblur = clearFootprintHover;
    cell.onclick = () => {
      footprintsClicked(positionGridFootprints(index));
      if (settings.positionGridMode === "large") toggleTraySorted(index);
    };
    grid.appendChild(cell);
  }
  grid.onpointermove = e => {
    if (e.pointerType !== "mouse" || e.buttons) return;
    var cell = e.target.closest(".position-cell");
    if (!cell || cell.disabled) clearFootprintHover();
    else footprintsHovered(positionGridFootprints(+cell.dataset.positionIndex));
  };
  grid.onpointerleave = clearFootprintHover;
  grid.onpointercancel = clearFootprintHover;
  var observer = new ResizeObserver(updatePositionGridClearance);
  observer.observe(grid);
  observer.observe(document.getElementById("bomdiv"));
  document.getElementById("position-grid-overlay").onkeydown = e => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      setPositionGridMode("small");
    } else if (e.key === "Tab") {
      var buttons = Array.from(e.currentTarget.querySelectorAll("button:not(:disabled)"));
      var first = buttons[0], last = buttons[buttons.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
}

function updatePositionGrid() {
  var grid = document.getElementById("position-grid");
  if (!grid) return;
  updatePositionGridView();
  var active = new Set(highlightedFootprints.map(i => bomPositionByFootprint.get(i)));
  var sortedGroups = new Set(settings.sortedTrayGroups);
  var large = settings.positionGridMode === "large";
  for (var cell of grid.children) {
    var index = +cell.dataset.positionIndex;
    var group = pcbdata.bom.both[index] || [];
    var refs = group.map(ref => ref[0]);
    var referenceText = refs.join(", ");
    cell.querySelector(".position-references").textContent = referenceText;
    cell.querySelector(".position-references").title = referenceText;
    var selected = active.has(index);
    var sorted = sortedGroups.has(trayGroupKey(index));
    cell.classList.toggle("highlighted", selected);
    cell.classList.toggle("tray-sorted", sorted);
    cell.setAttribute("aria-pressed", String(large ? sorted : selected));
    cell.disabled = !group.length || (!large && positionGridFootprints(index).length === 0);
    cell.title = bomPositionLabel(index) + (refs.length ? ": " + refs.join(", ") : ": unused");
    if (large && group.length) {
      cell.title += sorted ? "; sorted into tray, click to undo" : "; click to mark sorted into tray";
    }
    cell.setAttribute("aria-label", "Position " + cell.title);
    for (var field of ["value", "footprint"]) {
      var fieldIndex = config.fields.indexOf(field === "value" ? "Value" : "Footprint");
      var values = fieldIndex < 0 ? [] : group.map(ref => pcbdata.bom.fields[ref[1]][fieldIndex]);
      cell.querySelector(".position-" + field).textContent = [...new Set(values)].join(", ");
    }
    cell.querySelector(".position-quantity").textContent = group.length ? "Qty " + group.length * qtyMultiplier : "";
  }
}

function dbg(html) {
  dbgdiv.innerHTML = html;
}

function redrawIfInitDone() {
  if (initDone) {
    redrawCanvas(allcanvas.front);
    redrawCanvas(allcanvas.back);
  }
}

function padsVisible(value) {
  writeStorage("padsVisible", value);
  settings.renderPads = value;
  redrawIfInitDone();
}

function referencesVisible(value) {
  writeStorage("referencesVisible", value);
  settings.renderReferences = value;
  redrawIfInitDone();
}

function valuesVisible(value) {
  writeStorage("valuesVisible", value);
  settings.renderValues = value;
  redrawIfInitDone();
}

function tracksVisible(value) {
  writeStorage("tracksVisible", value);
  settings.renderTracks = value;
  redrawIfInitDone();
}

function zonesVisible(value) {
  writeStorage("zonesVisible", value);
  settings.renderZones = value;
  redrawIfInitDone();
}

function dnpOutline(value) {
  writeStorage("dnpOutline", value);
  settings.renderDnpOutline = value;
  redrawIfInitDone();
}

function setDarkMode(value) {
  if (value) {
    topmostdiv.classList.add("dark");
  } else {
    topmostdiv.classList.remove("dark");
  }
  writeStorage("darkmode", value);
  settings.darkMode = value;
  redrawIfInitDone();
  if (initDone) {
    populateBomTable();
  }
}

function setShowBOMColumn(field, value) {
  if (field === "References") {
    var rl = document.getElementById("reflookup");
    rl.disabled = !value;
    if (!value) {
      rl.value = "";
      updateRefLookup("");
    }
  }

  var n = settings.hiddenColumns.indexOf(field);
  if (value) {
    if (n != -1) {
      settings.hiddenColumns.splice(n, 1);
    }
  } else {
    if (n == -1) {
      settings.hiddenColumns.push(field);
    }
  }

  writeStorage("hiddenColumns", JSON.stringify(settings.hiddenColumns));

  if (initDone) {
    populateBomTable();
  }

  redrawIfInitDone();
}


function setFullscreen(value) {
  if (value) {
    document.documentElement.requestFullscreen();
  } else {
    document.exitFullscreen();
  }
}

function fabricationVisible(value) {
  writeStorage("fabricationVisible", value);
  settings.renderFabrication = value;
  redrawIfInitDone();
}

function silkscreenVisible(value) {
  writeStorage("silkscreenVisible", value);
  settings.renderSilkscreen = value;
  redrawIfInitDone();
}

function setHighlightPin1(value) {
  writeStorage("highlightpin1", value);
  settings.highlightpin1 = value;
  redrawIfInitDone();
}

function setHighlightRowOnClick(value) {
  settings.highlightRowOnClick = value;
  writeStorage("highlightRowOnClick", value);
  if (initDone) {
    populateBomTable();
  }
}

function getStoredCheckboxRefs(checkbox) {
  function convert(ref) {
    var intref = parseInt(ref);
    if (isNaN(intref)) {
      for (var i = 0; i < pcbdata.footprints.length; i++) {
        if (pcbdata.footprints[i].ref == ref) {
          return i;
        }
      }
      return -1;
    } else {
      return intref;
    }
  }
  if (!(checkbox in settings.checkboxStoredRefs)) {
    var val = readStorage("checkbox_" + checkbox);
    settings.checkboxStoredRefs[checkbox] = val ? val : "";
  }
  if (!settings.checkboxStoredRefs[checkbox]) {
    return new Set();
  } else {
    return new Set(settings.checkboxStoredRefs[checkbox].split(",").map(r => convert(r)).filter(a => a >= 0));
  }
}

function getCheckboxState(checkbox, references) {
  var storedRefsSet = getStoredCheckboxRefs(checkbox);
  var currentRefsSet = new Set(references.map(r => r[1]));
  // Get difference of current - stored
  var difference = new Set(currentRefsSet);
  for (ref of storedRefsSet) {
    difference.delete(ref);
  }
  if (difference.size == 0) {
    // All the current refs are stored
    return "checked";
  } else if (difference.size == currentRefsSet.size) {
    // None of the current refs are stored
    return "unchecked";
  } else {
    // Some of the refs are stored
    return "indeterminate";
  }
}

function setBomCheckboxState(checkbox, element, references) {
  var state = getCheckboxState(checkbox, references);
  element.checked = (state == "checked");
  element.indeterminate = (state == "indeterminate");
}

function createCheckboxHandlers(input, checkbox, references, row) {
  var clickHandler = () => {
    refsSet = getStoredCheckboxRefs(checkbox);
    var markWhenChecked = settings.markWhenChecked == checkbox;
    eventArgs = {
      checkbox: checkbox,
      refs: references,
    }
    if (input.checked) {
      // checkbox ticked
      for (var ref of references) {
        refsSet.add(ref[1]);
      }
      if (markWhenChecked) {
        row.classList.add("checked");
        for (var ref of references) {
          markedFootprints.add(ref[1]);
        }
        drawHighlights();
      }
      eventArgs.state = 'checked';
    } else {
      // checkbox unticked
      for (var ref of references) {
        refsSet.delete(ref[1]);
      }
      if (markWhenChecked) {
        row.classList.remove("checked");
        for (var ref of references) {
          markedFootprints.delete(ref[1]);
        }
        drawHighlights();
      }
      eventArgs.state = 'unchecked';
    }
    settings.checkboxStoredRefs[checkbox] = [...refsSet].join(",");
    writeStorage("checkbox_" + checkbox, settings.checkboxStoredRefs[checkbox]);
    updateCheckboxStats(checkbox);
    EventHandler.emitEvent(IBOM_EVENT_TYPES.CHECKBOX_CHANGE_EVENT, eventArgs);
  }

  return [
    (e) => {
      clickHandler();
    },
    (e) => {
      e.preventDefault();
      if (row.onmousemove) row.onmousemove();
    },
    (e) => {
      e.preventDefault();
      input.checked = !input.checked;
      input.indeterminate = false;
      clickHandler();
    }
  ];
}

function clearHighlightedFootprints() {
  footprintHoverState = null;
  if (currentHighlightedRowId) {
    document.getElementById(currentHighlightedRowId).classList.remove("highlighted");
    currentHighlightedRowId = null;
    highlightedFootprints = [];
    highlightedNet = null;
  }
  updatePositionGrid();
}

function createRowHighlightHandler(rowid, refs, net) {
  return function (fromBoardHover) {
    if (fromBoardHover !== true) footprintHoverState = null;
    if (currentHighlightedRowId) {
      if (currentHighlightedRowId == rowid) {
        return;
      }
      document.getElementById(currentHighlightedRowId).classList.remove("highlighted");
    }
    document.getElementById(rowid).classList.add("highlighted");
    currentHighlightedRowId = rowid;
    highlightedFootprints = refs ? refs.map(r => r[1]) : [];
    highlightedNet = net;
    drawHighlights();
    EventHandler.emitEvent(
      IBOM_EVENT_TYPES.HIGHLIGHT_EVENT, {
      rowid: rowid,
      refs: refs,
      net: net
    });
  }
}

function updateNetColors() {
  writeStorage("netColors", JSON.stringify(settings.netColors));
  redrawIfInitDone();
}

function netColorChangeHandler(net) {
  return (event) => {
    settings.netColors[net] = event.target.value;
    updateNetColors();
  }
}

function netColorRightClick(net) {
  return (event) => {
    if (event.button == 2) {
      event.preventDefault();
      event.stopPropagation();

      var style = getComputedStyle(topmostdiv);
      var defaultNetColor = style.getPropertyValue('--track-color').trim();
      event.target.value = defaultNetColor;
      delete settings.netColors[net];
      updateNetColors();
    }
  }
}

function entryMatches(entry) {
  if (settings.bommode == "netlist") {
    // entry is just a net name
    return entry.toLowerCase().indexOf(filter) >= 0;
  }
  // check refs
  if (!settings.hiddenColumns.includes("References")) {
    for (var ref of entry) {
      if (ref[0].toLowerCase().indexOf(filter) >= 0) {
        return true;
      }
    }
  }
  // check fields
  for (var i in config.fields) {
    var f = config.fields[i];
    if (!settings.hiddenColumns.includes(f)) {
      for (var ref of entry) {
        if (String(pcbdata.bom.fields[ref[1]][i]).toLowerCase().indexOf(filter) >= 0) {
          return true;
        }
      }
    }
  }
  return false;
}

function findRefInEntry(entry) {
  return entry.filter(r => r[0].toLowerCase() == reflookup);
}

function highlightFilter(s) {
  if (!filter) {
    return s;
  }
  var parts = s.toLowerCase().split(filter);
  if (parts.length == 1) {
    return s;
  }
  var r = "";
  var pos = 0;
  for (var i in parts) {
    if (i > 0) {
      r += '<mark class="highlight">' +
        s.substring(pos, pos + filter.length) +
        '</mark>';
      pos += filter.length;
    }
    r += s.substring(pos, pos + parts[i].length);
    pos += parts[i].length;
  }
  return r;
}

function getBomListByLayer(layer) {
  switch (layer) {
    case 'F': return pcbdata.bom.F.slice();
    case 'B': return pcbdata.bom.B.slice();
    case 'FB': return pcbdata.bom.both.slice();
  }
  return [];
}

function getSelectedBomList() {
  if (settings.bommode == "netlist") {
    return pcbdata.nets.slice();
  }
  var out = getBomListByLayer(settings.canvaslayout);

  if (settings.bommode == "ungrouped") {
    // expand bom table
    var expandedTable = [];
    for (var bomentry of out) {
      for (var ref of bomentry) {
        expandedTable.push([ref]);
      }
    }
    return expandedTable;
  }

  return out;
}

function checkboxSetUnsetAllHandler(checkboxname) {
  return function () {
    var inputs = Array.from(bombody.children)
      .map(row => getBomCheckboxInput(row, checkboxname)).filter(Boolean);
    var allset = inputs.every(input => input.checked && !input.indeterminate);
    for (var checkbox of inputs) {
      checkbox.checked = !allset;
      checkbox.indeterminate = false;
      checkbox.onchange();
    }
  }
}

function createColumnHeader(name, cls, comparator, is_checkbox = false) {
  var th = document.createElement("TH");
  th.innerHTML = name;
  th.classList.add(cls);
  if (is_checkbox)
    th.setAttribute("col_name", "bom-checkbox");
  else
    th.setAttribute("col_name", name);
  var span = document.createElement("SPAN");
  span.classList.add("sortmark");
  span.classList.add("none");
  th.appendChild(span);
  var spacer = document.createElement("div");
  spacer.className = "column-spacer";
  th.appendChild(spacer);
  spacer.onclick = function () {
    if (currentSortColumn && th !== currentSortColumn) {
      // Currently sorted by another column
      currentSortColumn.childNodes[1].classList.remove(currentSortOrder);
      currentSortColumn.childNodes[1].classList.add("none");
      currentSortColumn = null;
      currentSortOrder = null;
    }
    if (currentSortColumn && th === currentSortColumn) {
      // Already sorted by this column
      if (currentSortOrder == "asc") {
        // Sort by this column, descending order
        bomSortFunction = function (a, b) {
          return -comparator(a, b);
        }
        currentSortColumn.childNodes[1].classList.remove("asc");
        currentSortColumn.childNodes[1].classList.add("desc");
        currentSortOrder = "desc";
      } else {
        // Unsort
        bomSortFunction = null;
        currentSortColumn.childNodes[1].classList.remove("desc");
        currentSortColumn.childNodes[1].classList.add("none");
        currentSortColumn = null;
        currentSortOrder = null;
      }
    } else {
      // Sort by this column, ascending order
      bomSortFunction = comparator;
      currentSortColumn = th;
      currentSortColumn.childNodes[1].classList.remove("none");
      currentSortColumn.childNodes[1].classList.add("asc");
      currentSortOrder = "asc";
    }
    populateBomBody();
  }
  if (is_checkbox) {
    spacer.onclick = fancyDblClickHandler(
      spacer, spacer.onclick, checkboxSetUnsetAllHandler(name));
  }
  return th;
}

function populateBomHeader(placeHolderColumn = null, placeHolderElements = null) {
  bomPositionByFootprint.clear();
  pcbdata.bom.both.forEach((group, index) => {
    group.forEach(ref => bomPositionByFootprint.set(ref[1], index));
  });
  while (bomhead.firstChild) {
    bomhead.removeChild(bomhead.firstChild);
  }
  var tr = document.createElement("TR");
  var th = document.createElement("TH");
  th.classList.add("numCol");

  var vismenu = document.createElement("div");
  vismenu.id = "vismenu";
  vismenu.classList.add("menu");

  var visbutton = document.createElement("div");
  visbutton.classList.add("visbtn");
  visbutton.classList.add("hideonprint");

  var viscontent = document.createElement("div");
  viscontent.classList.add("menu-content");
  viscontent.id = "vismenu-content";

  settings.columnOrder.forEach(column => {
    if (typeof column !== "string")
      return;

    if (column === "checkboxes") {
      settings.checkboxes.forEach(name => {
        var label = document.createElement("label");
        label.classList.add("menu-label");
        var input = document.createElement("input");
        input.classList.add("visibility_checkbox");
        input.type = "checkbox";
        input.checked = getVisibleBomCheckboxes().includes(name);
        input.onchange = e => setShowBomCheckbox(name, e.target.checked);
        label.appendChild(input);
        label.append(name);
        viscontent.appendChild(label);
      });
      return;
    }

    // Skip empty columns
    if (column === "checkboxes" && settings.checkboxes.length == 0)
      return;
    else if (column === "Quantity" && settings.bommode == "ungrouped")
      return;

    var label = document.createElement("label");
    label.classList.add("menu-label");

    var input = document.createElement("input");
    input.classList.add("visibility_checkbox");
    input.type = "checkbox";
    input.onchange = function (e) {
      setShowBOMColumn(column, e.target.checked)
    };
    input.checked = !(settings.hiddenColumns.includes(column));

    label.appendChild(input);
    if (column.length > 0)
      label.append(column === "_position" ? "Position" : column[0].toUpperCase() + column.slice(1));

    viscontent.appendChild(label);
  });

  if (viscontent.firstChild) viscontent.firstChild.classList.add("menu-label-top");

  vismenu.appendChild(visbutton);
  if (settings.bommode != "netlist") {
    vismenu.appendChild(viscontent);
    th.appendChild(vismenu);
  }
  tr.appendChild(th);

  var checkboxCompareClosure = function (checkbox) {
    return (a, b) => {
      var stateA = getCheckboxState(checkbox, a);
      var stateB = getCheckboxState(checkbox, b);
      if (stateA > stateB) return -1;
      if (stateA < stateB) return 1;
      return 0;
    }
  }
  var stringFieldCompareClosure = function (fieldIndex) {
    return (a, b) => {
      var fa = pcbdata.bom.fields[a[0][1]][fieldIndex];
      var fb = pcbdata.bom.fields[b[0][1]][fieldIndex];
      if (fa != fb) return fa > fb ? 1 : -1;
      else return 0;
    }
  }
  var referenceRegex = /(?<prefix>[^0-9]+)(?<number>[0-9]+)/;
  var compareRefs = (a, b) => {
    var ra = referenceRegex.exec(a);
    var rb = referenceRegex.exec(b);
    if (ra === null || rb === null) {
      if (a != b) return a > b ? 1 : -1;
      return 0;
    } else {
      if (ra.groups.prefix != rb.groups.prefix) {
        return ra.groups.prefix > rb.groups.prefix ? 1 : -1;
      }
      if (ra.groups.number != rb.groups.number) {
        return parseInt(ra.groups.number) > parseInt(rb.groups.number) ? 1 : -1;
      }
      return 0;
    }
  }
  if (settings.bommode == "netlist") {
    tr.appendChild(createColumnHeader("Net name", "bom-netname", (a, b) => {
      if (a > b) return -1;
      if (a < b) return 1;
      return 0;
    }));
    tr.appendChild(createColumnHeader("Color", "bom-color", (a, b) => {
      return 0;
    }));
  } else {
    // Filter hidden columns
    var columns = settings.columnOrder.filter(e => !settings.hiddenColumns.includes(e));
    var valueIndex = config.fields.indexOf("Value");
    var footprintIndex = config.fields.indexOf("Footprint");
    columns.forEach((column) => {
      if (column === placeHolderColumn) {
        var n = 1;
        if (column === "checkboxes")
          n = getVisibleBomCheckboxes().length;
        for (i = 0; i < n; i++) {
          td = placeHolderElements.shift();
          tr.appendChild(td);
        }
        return;
      } else if (column === "checkboxes") {
        for (var checkbox of getVisibleBomCheckboxes()) {
          th = createColumnHeader(
            checkbox, "bom-checkbox", checkboxCompareClosure(checkbox), true);
          tr.appendChild(th);
        }
      } else if (column === "_position") {
        var positionHeader = createColumnHeader("Position", "position", (a, b) => {
          return bomPositionByFootprint.get(a[0][1]) - bomPositionByFootprint.get(b[0][1]);
        });
        positionHeader.setAttribute("col_name", "_position");
        tr.appendChild(positionHeader);
      } else if (column === "References") {
        tr.appendChild(createColumnHeader("References", "references", (a, b) => {
          var i = 0;
          while (i < a.length && i < b.length) {
            if (a[i][0] != b[i][0]) return compareRefs(a[i][0], b[i][0]);
            i++;
          }
          return a.length - b.length;
        }));
      } else if (column === "Value") {
        tr.appendChild(createColumnHeader("Value", "value", (a, b) => {
          var ra = a[0][1], rb = b[0][1];
          return valueCompare(
            pcbdata.bom.parsedValues[ra], pcbdata.bom.parsedValues[rb],
            pcbdata.bom.fields[ra][valueIndex], pcbdata.bom.fields[rb][valueIndex]);
        }));
        return;
      } else if (column === "Footprint") {
        tr.appendChild(createColumnHeader(
          "Footprint", "footprint", stringFieldCompareClosure(footprintIndex)));
      } else if (column === "Quantity" && settings.bommode == "grouped") {
        tr.appendChild(createColumnHeader("Quantity", "quantity", (a, b) => {
          return a.length - b.length;
        }));
      } else {
        // Other fields
        var i = config.fields.indexOf(column);
        if (i < 0)
          return;
        tr.appendChild(createColumnHeader(
          column, `field${i + 1}`, stringFieldCompareClosure(i)));
      }
    });
  }
  bomhead.appendChild(tr);
}

function populateBomBody(placeholderColumn = null, placeHolderElements = null) {
  footprintHoverState = null;
  const urlRegex = /^(https?:\/\/[^\s\/$.?#][^\s]*|file:\/\/([a-zA-Z]:|\/)[^\x00]+)$/;
  while (bom.firstChild) {
    bom.removeChild(bom.firstChild);
  }
  highlightHandlers = [];
  footprintIndexToHandler = {};
  netsToHandler = {};
  currentHighlightedRowId = null;
  var first = true;
  var style = getComputedStyle(topmostdiv);
  var defaultNetColor = style.getPropertyValue('--track-color').trim();

  bomtable = getSelectedBomList();

  if (bomSortFunction) {
    bomtable = bomtable.sort(bomSortFunction);
  }
  for (var i in bomtable) {
    var bomentry = bomtable[i];
    if (filter && !entryMatches(bomentry)) {
      continue;
    }
    var references = null;
    var netname = null;
    var tr = document.createElement("TR");
    var td = document.createElement("TD");
    var rownum = +i + 1;
    tr.id = "bomrow" + rownum;
    td.textContent = rownum;
    tr.appendChild(td);
    if (settings.bommode == "netlist") {
      netname = bomentry;
      td = document.createElement("TD");
      td.innerHTML = highlightFilter(netname ? netname : "&lt;no net&gt;");
      tr.appendChild(td);
      var color = settings.netColors[netname] || defaultNetColor;
      td = document.createElement("TD");
      var colorBox = document.createElement("INPUT");
      colorBox.type = "color";
      colorBox.value = color;
      colorBox.onchange = netColorChangeHandler(netname);
      colorBox.onmouseup = netColorRightClick(netname);
      colorBox.oncontextmenu = (e) => e.preventDefault();
      td.appendChild(colorBox);
      td.classList.add("color-column");
      tr.appendChild(td);
    } else {
      if (reflookup) {
        references = findRefInEntry(bomentry);
        if (references.length == 0) {
          continue;
        }
      } else {
        references = bomentry;
      }
      if (settings.markWhenChecked && getCheckboxState(settings.markWhenChecked, references) === "checked") {
        tr.classList.add("checked");
      }
      // Filter hidden columns
      var columns = settings.columnOrder.filter(e => !settings.hiddenColumns.includes(e));
      columns.forEach((column) => {
        if (column === placeholderColumn) {
          var n = 1;
          if (column === "checkboxes")
            n = getVisibleBomCheckboxes().length;
          for (i = 0; i < n; i++) {
            td = placeHolderElements.shift();
            tr.appendChild(td);
          }
          return;
        } else if (column === "checkboxes") {
          for (var checkbox of getVisibleBomCheckboxes()) {
            if (checkbox) {
              td = document.createElement("TD");
              var input = document.createElement("input");
              input.type = "checkbox";
              input.dataset.bomCheckbox = checkbox;
              [input.onchange, td.ontouchstart, td.ontouchend] = createCheckboxHandlers(input, checkbox, references, tr);
              setBomCheckboxState(checkbox, input, references);
              td.appendChild(input);
              tr.appendChild(td);
            }
          }
        } else if (column === "_position") {
          td = document.createElement("TD");
          td.classList.add("position");
          td.textContent = bomPositionLabel(bomPositionByFootprint.get(references[0][1]));
          tr.appendChild(td);
        } else if (column === "References") {
          td = document.createElement("TD");
          td.innerHTML = highlightFilter(references.map(r => r[0]).join(", "));
          tr.appendChild(td);
        } else if (column === "Quantity" && settings.bommode == "grouped") {
          // Quantity
          td = document.createElement("TD");
          td.textContent = references.length * qtyMultiplier;
          tr.appendChild(td);
        } else {
          // All the other fields
          var field_index = config.fields.indexOf(column)
          if (field_index < 0)
            return;
          var valueSet = new Set();
          references.map(r => r[1]).forEach((id) => valueSet.add(pcbdata.bom.fields[id][field_index]));
          td = document.createElement("TD");
          var output = new Array();
          for (let item of valueSet) {
            const visible = highlightFilter(String(item));
            if (typeof item === 'string' && item.match(urlRegex)) {
              output.push(`<a href="${item}" target="_blank">${visible}</a>`);
            } else {
              output.push(visible);
            }
          }
          td.innerHTML = output.join(", ");
          tr.appendChild(td);
        }
      });
    }
    bom.appendChild(tr);
    var handler = createRowHighlightHandler(tr.id, references, netname);
    if (settings.highlightRowOnClick) {
      tr.onmousedown = handler;
    } else {
      tr.onmousemove = handler;
    }
    highlightHandlers.push({
      id: tr.id,
      handler: handler,
    });
    if (references !== null) {
      for (var refIndex of references.map(r => r[1])) {
        footprintIndexToHandler[refIndex] = handler;
      }
    }
    if (netname !== null) {
      netsToHandler[netname] = handler;
    }
    if ((filter || reflookup) && first) {
      handler();
      first = false;
    }
  }
  updatePositionGrid();
  EventHandler.emitEvent(
    IBOM_EVENT_TYPES.BOM_BODY_CHANGE_EVENT, {
    filter: filter,
    reflookup: reflookup,
    checkboxes: settings.checkboxes,
    bommode: settings.bommode,
  });
}

function highlightPreviousRow() {
  if (!currentHighlightedRowId) {
    highlightHandlers[highlightHandlers.length - 1].handler();
  } else {
    if (highlightHandlers.length > 1 &&
      highlightHandlers[0].id == currentHighlightedRowId) {
      highlightHandlers[highlightHandlers.length - 1].handler();
    } else {
      for (var i = 0; i < highlightHandlers.length - 1; i++) {
        if (highlightHandlers[i + 1].id == currentHighlightedRowId) {
          highlightHandlers[i].handler();
          break;
        }
      }
    }
  }
  smoothScrollToRow(currentHighlightedRowId);
}

function highlightNextRow() {
  if (!currentHighlightedRowId) {
    highlightHandlers[0].handler();
  } else {
    if (highlightHandlers.length > 1 &&
      highlightHandlers[highlightHandlers.length - 1].id == currentHighlightedRowId) {
      highlightHandlers[0].handler();
    } else {
      for (var i = 1; i < highlightHandlers.length; i++) {
        if (highlightHandlers[i - 1].id == currentHighlightedRowId) {
          highlightHandlers[i].handler();
          break;
        }
      }
    }
  }
  smoothScrollToRow(currentHighlightedRowId);
}

function updateBomFilterWarning() {
  var reasons = [];
  var front = settings.canvaslayout == "F";
  // Only warn about the side when the other side has components
  if (settings.bommode != "netlist" && settings.canvaslayout != "FB" &&
    pcbdata.bom[front ? "B" : "F"].length > 0) {
    reasons.push(front ? "front side only" : "back side only");
  }
  if (filter) {
    reasons.push("filter");
  }
  if (reflookup && settings.bommode != "netlist") {
    reasons.push("ref lookup");
  }
  var warning = document.getElementById("bom-filter-warning");
  warning.textContent = "Table is filtered (" + reasons.join(", ") + "), saved file will not contain all rows";
  warning.style.display = reasons.length ? "" : "none";
}

function populateBomTable() {
  populateBomHeader();
  populateBomBody();
  updateBomFilterWarning();
  setBomHandlers();
  resizableGrid(bomhead);
}

function clearFootprintHover() {
  var hover = footprintHoverState;
  footprintHoverState = null;
  if (!hover || currentHighlightedRowId !== hover.rowid) return;
  var row = document.getElementById(currentHighlightedRowId);
  if (row) row.classList.remove("highlighted");
  currentHighlightedRowId = hover.previousRow;
  row = document.getElementById(currentHighlightedRowId);
  if (row) row.classList.add("highlighted");
  else currentHighlightedRowId = null;
  highlightedFootprints = hover.previousFootprints;
  highlightedNet = hover.previousNet;
  drawHighlights();
  EventHandler.emitEvent(IBOM_EVENT_TYPES.HIGHLIGHT_EVENT, {
    rowid: currentHighlightedRowId,
    refs: highlightedFootprints.map(i => [pcbdata.footprints[i].ref, i]),
    net: highlightedNet
  });
}

function footprintsHovered(footprintIndexes) {
  if (settings.bommode === "netlist") {
    clearFootprintHover();
    return;
  }
  // Prefer a small footprint inside a larger overlapping bounding box.
  var candidates = footprintIndexes.filter(i => i in footprintIndexToHandler);
  candidates.sort((a, b) => {
    var sa = pcbdata.footprints[a].bbox.size;
    var sb = pcbdata.footprints[b].bbox.size;
    return Math.abs(sa[0] * sa[1]) - Math.abs(sb[0] * sb[1]) || a - b;
  });
  if (!candidates.length) {
    clearFootprintHover();
    return;
  }
  var handler = footprintIndexToHandler[candidates[0]];
  if (!footprintHoverState) {
    footprintHoverState = {
      previousRow: currentHighlightedRowId,
      previousFootprints: highlightedFootprints.slice(),
      previousNet: highlightedNet,
      rowid: null
    };
  }
  var previousRow = currentHighlightedRowId;
  handler(true);
  footprintHoverState.rowid = currentHighlightedRowId;
  if (currentHighlightedRowId !== previousRow) {
    document.getElementById(currentHighlightedRowId).scrollIntoView({
      block: "nearest", inline: "nearest"
    });
  }
}

function footprintsClicked(footprintIndexes) {
  footprintHoverState = null;
  var lastClickedIndex = footprintIndexes.indexOf(lastClicked);
  for (var i = 1; i <= footprintIndexes.length; i++) {
    var refIndex = footprintIndexes[(lastClickedIndex + i) % footprintIndexes.length];
    if (refIndex in footprintIndexToHandler) {
      lastClicked = refIndex;
      footprintIndexToHandler[refIndex]();
      smoothScrollToRow(currentHighlightedRowId);
      break;
    }
  }
}

function netClicked(net) {
  if (net in netsToHandler) {
    netsToHandler[net]();
    smoothScrollToRow(currentHighlightedRowId);
  } else {
    clearHighlightedFootprints();
    highlightedNet = net;
    drawHighlights();
  }
}

function updateFilter(input) {
  filter = input.toLowerCase();
  populateBomTable();
}

function updateQtyMultiplier(input) {
  var value = parseInt(input);
  qtyMultiplier = value > 0 ? value : 1;
  populateBomTable();
}

function updateRefLookup(input) {
  reflookup = input.toLowerCase();
  populateBomTable();
}

function changeCanvasLayout(layout) {
  document.getElementById("fl-btn").classList.remove("depressed");
  document.getElementById("fb-btn").classList.remove("depressed");
  document.getElementById("bl-btn").classList.remove("depressed");
  switch (layout) {
    case 'F':
      document.getElementById("fl-btn").classList.add("depressed");
      if (settings.bomlayout != "bom-only") {
        canvassplit.collapse(1);
      }
      break;
    case 'B':
      document.getElementById("bl-btn").classList.add("depressed");
      if (settings.bomlayout != "bom-only") {
        canvassplit.collapse(0);
      }
      break;
    default:
      document.getElementById("fb-btn").classList.add("depressed");
      if (settings.bomlayout != "bom-only") {
        canvassplit.setSizes([50, 50]);
      }
  }
  settings.canvaslayout = layout;
  writeStorage("canvaslayout", layout);
  resizeAll();
  changeBomMode(settings.bommode);
}

function populateMetadata() {
  document.getElementById("title").innerHTML = pcbdata.metadata.title;
  document.getElementById("revision").innerHTML = "Rev: " + pcbdata.metadata.revision;
  document.getElementById("company").innerHTML = pcbdata.metadata.company;
  document.getElementById("filedate").innerHTML = pcbdata.metadata.date;
  ["title", "revision", "company", "date"].forEach(function(field) {
    var element = document.getElementById(field === "date" ? "filedate" : field);
    var value = pcbdata.metadata[field];
    element.hidden = typeof value !== "string" || value.trim() === "";
    element.title = element.textContent;
  });
  document.getElementById("board-info").hidden =
      document.getElementById("title").hidden && document.getElementById("company").hidden;
  document.getElementById("revision-info").hidden =
      document.getElementById("revision").hidden && document.getElementById("filedate").hidden;
  var variant = pcbdata.metadata.variant;
  var variantElement = document.getElementById("variant");
  var hasVariant = typeof variant === "string" && variant.trim() !== "";
  variantElement.textContent = hasVariant ? "Variant: " + variant : "";
  variantElement.title = variantElement.textContent;
  variantElement.hidden = !hasVariant;
  if (pcbdata.metadata.title != "") {
    document.title = pcbdata.metadata.title + " BOM";
  }
  // Calculate board stats
  var fp_f = 0,
    fp_b = 0,
    pads_f = 0,
    pads_b = 0,
    pads_th = 0;
  for (var i = 0; i < pcbdata.footprints.length; i++) {
    if (pcbdata.bom.skipped.includes(i)) continue;
    var mod = pcbdata.footprints[i];
    if (mod.layer == "F") {
      fp_f++;
    } else {
      fp_b++;
    }
    for (var pad of mod.pads) {
      if (pad.type == "th") {
        pads_th++;
      } else {
        if (pad.layers.includes("F")) {
          pads_f++;
        }
        if (pad.layers.includes("B")) {
          pads_b++;
        }
      }
    }
  }
  document.getElementById("stats-components-front").innerHTML = fp_f;
  document.getElementById("stats-components-back").innerHTML = fp_b;
  document.getElementById("stats-components-total").innerHTML = fp_f + fp_b;
  document.getElementById("stats-groups-front").innerHTML = pcbdata.bom.F.length;
  document.getElementById("stats-groups-back").innerHTML = pcbdata.bom.B.length;
  document.getElementById("stats-groups-total").innerHTML = pcbdata.bom.both.length;
  document.getElementById("stats-smd-pads-front").innerHTML = pads_f;
  document.getElementById("stats-smd-pads-back").innerHTML = pads_b;
  document.getElementById("stats-smd-pads-total").innerHTML = pads_f + pads_b;
  document.getElementById("stats-th-pads").innerHTML = pads_th;
  // Update version string
  document.getElementById("github-link").innerHTML = "InteractiveHtmlBom&nbsp;" +
    /^v\d+\.\d+/.exec(pcbdata.ibom_version)[0];
}

function changeBomLayout(layout) {
  document.getElementById("bom-btn").classList.remove("depressed");
  document.getElementById("lr-btn").classList.remove("depressed");
  document.getElementById("tb-btn").classList.remove("depressed");
  switch (layout) {
    case 'bom-only':
      document.getElementById("bom-btn").classList.add("depressed");
      if (bomsplit) {
        bomsplit.destroy();
        bomsplit = null;
        canvassplit.destroy();
        canvassplit = null;
      }
      document.getElementById("frontcanvas").style.display = "none";
      document.getElementById("backcanvas").style.display = "none";
      document.getElementById("topmostdiv").style.height = "";
      document.getElementById("topmostdiv").style.display = "block";
      break;
    case 'top-bottom':
      document.getElementById("tb-btn").classList.add("depressed");
      document.getElementById("frontcanvas").style.display = "";
      document.getElementById("backcanvas").style.display = "";
      document.getElementById("topmostdiv").style.height = "100%";
      document.getElementById("topmostdiv").style.display = "flex";
      document.getElementById("bomdiv").classList.remove("split-horizontal");
      document.getElementById("canvasdiv").classList.remove("split-horizontal");
      document.getElementById("frontcanvas").classList.add("split-horizontal");
      document.getElementById("backcanvas").classList.add("split-horizontal");
      if (bomsplit) {
        bomsplit.destroy();
        bomsplit = null;
        canvassplit.destroy();
        canvassplit = null;
      }
      bomsplit = Split(['#bomdiv', '#canvasdiv'], {
        sizes: [50, 50],
        onDragEnd: resizeAll,
        direction: "vertical",
        gutterSize: 5
      });
      canvassplit = Split(['#frontcanvas', '#backcanvas'], {
        sizes: [50, 50],
        gutterSize: 5,
        onDragEnd: resizeAll
      });
      break;
    case 'left-right':
      document.getElementById("lr-btn").classList.add("depressed");
      document.getElementById("frontcanvas").style.display = "";
      document.getElementById("backcanvas").style.display = "";
      document.getElementById("topmostdiv").style.height = "100%";
      document.getElementById("topmostdiv").style.display = "flex";
      document.getElementById("bomdiv").classList.add("split-horizontal");
      document.getElementById("canvasdiv").classList.add("split-horizontal");
      document.getElementById("frontcanvas").classList.remove("split-horizontal");
      document.getElementById("backcanvas").classList.remove("split-horizontal");
      if (bomsplit) {
        bomsplit.destroy();
        bomsplit = null;
        canvassplit.destroy();
        canvassplit = null;
      }
      bomsplit = Split(['#bomdiv', '#canvasdiv'], {
        sizes: [50, 50],
        onDragEnd: resizeAll,
        gutterSize: 5
      });
      canvassplit = Split(['#frontcanvas', '#backcanvas'], {
        sizes: [50, 50],
        gutterSize: 5,
        direction: "vertical",
        onDragEnd: resizeAll
      });
  }
  settings.bomlayout = layout;
  writeStorage("bomlayout", layout);
  changeCanvasLayout(settings.canvaslayout);
}

function changeBomMode(mode) {
  document.getElementById("bom-grouped-btn").classList.remove("depressed");
  document.getElementById("bom-ungrouped-btn").classList.remove("depressed");
  document.getElementById("bom-netlist-btn").classList.remove("depressed");
  var chkbxs = document.getElementsByClassName("visibility_checkbox");

  switch (mode) {
    case 'grouped':
      document.getElementById("bom-grouped-btn").classList.add("depressed");
      for (var i = 0; i < chkbxs.length; i++) {
        chkbxs[i].disabled = false;
      }
      break;
    case 'ungrouped':
      document.getElementById("bom-ungrouped-btn").classList.add("depressed");
      for (var i = 0; i < chkbxs.length; i++) {
        chkbxs[i].disabled = false;
      }
      break;
    case 'netlist':
      document.getElementById("bom-netlist-btn").classList.add("depressed");
      for (var i = 0; i < chkbxs.length; i++) {
        chkbxs[i].disabled = true;
      }
  }

  document.getElementById("qty-multiplier").hidden = mode != "grouped";

  writeStorage("bommode", mode);
  if (mode != settings.bommode) {
    settings.bommode = mode;
    bomSortFunction = null;
    currentSortColumn = null;
    currentSortOrder = null;
    clearHighlightedFootprints();
  }
  populateBomTable();
}

function focusFilterField() {
  focusInputField(document.getElementById("filter"));
}

function focusRefLookupField() {
  focusInputField(document.getElementById("reflookup"));
}

function toggleBomCheckbox(bomrowid, checkboxnum) {
  if (!bomrowid || checkboxnum < 1 || checkboxnum > settings.checkboxes.length) {
    return;
  }
  var bomrow = document.getElementById(bomrowid);
  var checkbox = getBomCheckboxInput(bomrow, settings.checkboxes[checkboxnum - 1]);
  if (!checkbox) return;
  checkbox.checked = !checkbox.checked;
  checkbox.indeterminate = false;
  checkbox.onchange();
}

function checkBomCheckbox(bomrowid, checkboxname) {
  var checkboxnum = 0;
  while (checkboxnum < settings.checkboxes.length &&
    settings.checkboxes[checkboxnum].toLowerCase() != checkboxname.toLowerCase()) {
    checkboxnum++;
  }
  if (!bomrowid || checkboxnum >= settings.checkboxes.length) {
    return;
  }
  var bomrow = document.getElementById(bomrowid);
  var checkbox = getBomCheckboxInput(bomrow, settings.checkboxes[checkboxnum]);
  if (!checkbox) return;
  checkbox.checked = true;
  checkbox.indeterminate = false;
  checkbox.onchange();
}

function setBomCheckboxes(value) {
  writeStorage("bomCheckboxes", value);
  settings.checkboxes = value.split(",").map((e) => e.trim()).filter((e) => e);
  prepCheckboxes();
  populateMarkWhenCheckedOptions();
  setMarkWhenChecked(settings.markWhenChecked);
}

function setMarkWhenChecked(value) {
  writeStorage("markWhenChecked", value);
  settings.markWhenChecked = value;
  markedFootprints.clear();
  for (var ref of (value ? getStoredCheckboxRefs(value) : [])) {
    markedFootprints.add(ref);
  }
  populateBomTable();
  drawHighlights();
}

function prepCheckboxes() {
  var table = document.getElementById("checkbox-stats");
  while (table.childElementCount > 1) {
    table.removeChild(table.lastChild);
  }
  if (settings.checkboxes.length) {
    table.style.display = "";
  } else {
    table.style.display = "none";
  }
  for (var checkbox of settings.checkboxes) {
    var tr = document.createElement("TR");
    var td = document.createElement("TD");
    td.innerHTML = checkbox;
    tr.appendChild(td);
    td = document.createElement("TD");
    td.id = "checkbox-stats-" + checkbox;
    var progressbar = document.createElement("div");
    progressbar.classList.add("bar");
    td.appendChild(progressbar);
    var text = document.createElement("div");
    text.classList.add("text");
    td.appendChild(text);
    tr.appendChild(td);
    table.appendChild(tr);
    updateCheckboxStats(checkbox);
  }
}

function populateMarkWhenCheckedOptions() {
  var container = document.getElementById("markWhenCheckedContainer");

  if (settings.checkboxes.length == 0) {
    container.parentElement.style.display = "none";
    return;
  }

  container.innerHTML = '';
  container.parentElement.style.display = "inline-block";

  function createOption(name, displayName) {
    var id = "markWhenChecked-" + name;

    var div = document.createElement("div");
    div.classList.add("radio-container");

    var input = document.createElement("input");
    input.type = "radio";
    input.name = "markWhenChecked";
    input.value = name;
    input.id = id;
    input.onchange = () => setMarkWhenChecked(name);
    div.appendChild(input);

    // Preserve the selected element when the checkboxes change
    if (name == settings.markWhenChecked) {
      input.checked = true;
    }

    var label = document.createElement("label");
    label.innerHTML = displayName;
    label.htmlFor = id;
    div.appendChild(label);

    container.appendChild(div);
  }
  createOption("", "None");
  for (var checkbox of settings.checkboxes) {
    createOption(checkbox, checkbox);
  }
}

function updateCheckboxStats(checkbox) {
  var checked = getStoredCheckboxRefs(checkbox).size;
  var total = pcbdata.footprints.length - pcbdata.bom.skipped.length;
  var percent = checked * 100.0 / total;
  var td = document.getElementById("checkbox-stats-" + checkbox);
  td.firstChild.style.width = percent + "%";
  td.lastChild.innerHTML = checked + "/" + total + " (" + Math.round(percent) + "%)";
}

function constrain(number, min, max) {
  return Math.min(Math.max(parseInt(number), min), max);
}

document.onkeydown = function (e) {
  switch (e.key) {
    case "n":
      if (document.activeElement.type == "text") {
        return;
      }
      if (currentHighlightedRowId !== null) {
        checkBomCheckbox(currentHighlightedRowId, "placed");
        highlightNextRow();
        e.preventDefault();
      }
      break;
    case "ArrowUp":
      highlightPreviousRow();
      e.preventDefault();
      break;
    case "ArrowDown":
      highlightNextRow();
      e.preventDefault();
      break;
    case "ArrowLeft":
    case "ArrowRight":
      if (document.activeElement.type != "text") {
        e.preventDefault();
        let boardRotationElement = document.getElementById("boardRotation")
        settings.boardRotation = parseInt(boardRotationElement.value);  // degrees / 5
        if (e.key == "ArrowLeft") {
          settings.boardRotation += 3;  // 15 degrees
        }
        else {
          settings.boardRotation -= 3;
        }
        settings.boardRotation = constrain(settings.boardRotation, boardRotationElement.min, boardRotationElement.max);
        boardRotationElement.value = settings.boardRotation
        setBoardRotation(settings.boardRotation);
      }
      break;
    default:
      break;
  }
  if (e.altKey) {
    switch (e.key) {
      case "f":
        focusFilterField();
        e.preventDefault();
        break;
      case "r":
        focusRefLookupField();
        e.preventDefault();
        break;
      case "z":
        changeBomLayout("bom-only");
        e.preventDefault();
        break;
      case "x":
        changeBomLayout("left-right");
        e.preventDefault();
        break;
      case "c":
        changeBomLayout("top-bottom");
        e.preventDefault();
        break;
      case "v":
        changeCanvasLayout("F");
        e.preventDefault();
        break;
      case "b":
        changeCanvasLayout("FB");
        e.preventDefault();
        break;
      case "n":
        changeCanvasLayout("B");
        e.preventDefault();
        break;
      default:
        break;
    }
    if (e.key >= '1' && e.key <= '9') {
      toggleBomCheckbox(currentHighlightedRowId, parseInt(e.key));
      e.preventDefault();
    }
  }
}

function hideNetlistButton() {
  document.getElementById("bom-ungrouped-btn").classList.remove("middle-button");
  document.getElementById("bom-ungrouped-btn").classList.add("right-most-button");
  document.getElementById("bom-netlist-btn").style.display = "none";
}

function topToggle() {
  var top = document.getElementById("top");
  var toptoggle = document.getElementById("toptoggle");
  if (top.style.display === "none") {
    top.style.display = "flex";
    toptoggle.classList.remove("flipped");
  } else {
    top.style.display = "none";
    toptoggle.classList.add("flipped");
  }
}

window.onload = function (e) {
  initRender();
  initStorage();
  initDefaults();
  initUtils();
  cleanGutters();
  populateMetadata();
  dbgdiv = document.getElementById("dbg");
  bom = document.getElementById("bombody");
  bomhead = document.getElementById("bomhead");
  filter = "";
  reflookup = "";
  initPositionGrid();
  if (!("nets" in pcbdata)) {
    hideNetlistButton();
  }
  initDone = true;
  setBomCheckboxes(document.getElementById("bomCheckboxes").value);
  // Triggers render
  changeBomLayout(settings.bomlayout);

  if (!document.getElementById("position-grid-overlay").hidden) {
    document.getElementById("position-grid-close").focus();
  }

  // Users may leave fullscreen without touching the checkbox. Uncheck.
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement)
      document.getElementById('fullscreenCheckbox').checked = false;
  });
}

window.onresize = resizeAll;
window.matchMedia("print").addListener(resizeAll);
