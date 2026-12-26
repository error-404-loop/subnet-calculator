(function () {
  "use strict";

  var core = window.SubnetCalculator;
  var PRESETS = [
    "10.0.0.0/24",
    "172.16.10.0/23",
    "192.168.1.50/26",
    "10.255.0.0/30",
    "10.255.0.0/31",
  ];

  var state = {
    mode: "cidr",
    calc: null,
    split: null,
    notes: {},
  };

  var els = {
    form: document.getElementById("calc-form"),
    modeCidr: document.getElementById("mode-cidr"),
    modeMask: document.getElementById("mode-mask"),
    cidrFields: document.getElementById("cidr-fields"),
    maskFields: document.getElementById("mask-fields"),
    cidrInput: document.getElementById("cidr-input"),
    ipInput: document.getElementById("ip-input"),
    maskInput: document.getElementById("mask-input"),
    prefixSlider: document.getElementById("prefix-slider"),
    prefixValue: document.getElementById("prefix-value"),
    chips: document.getElementById("preset-chips"),
    formError: document.getElementById("form-error"),
    results: document.getElementById("results"),
    summaryCidr: document.getElementById("summary-cidr"),
    summaryDetail: document.getElementById("summary-detail"),
    cards: document.getElementById("result-cards"),
    specialNote: document.getElementById("special-note"),
    binaryView: document.getElementById("binary-view"),
    copyMd: document.getElementById("copy-md-btn"),
    copyCsv: document.getElementById("copy-csv-btn"),
    live: document.getElementById("live-status"),
    splitPrefix: document.getElementById("split-prefix"),
    splitCount: document.getElementById("split-count"),
    splitBtn: document.getElementById("split-btn"),
    splitClear: document.getElementById("split-clear-btn"),
    splitError: document.getElementById("split-error"),
    splitNote: document.getElementById("split-note"),
    splitWrap: document.getElementById("split-wrap"),
    splitBody: document.getElementById("split-body"),
    splitIntro: document.getElementById("split-intro"),
  };

  function showError(el, message) {
    if (!message) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.hidden = false;
    el.textContent = message;
  }

  function setMode(mode) {
    state.mode = mode;
    var cidr = mode === "cidr";
    els.modeCidr.classList.toggle("is-active", cidr);
    els.modeMask.classList.toggle("is-active", !cidr);
    els.modeCidr.setAttribute("aria-selected", cidr ? "true" : "false");
    els.modeMask.setAttribute("aria-selected", cidr ? "false" : "true");
    els.cidrFields.hidden = !cidr;
    els.maskFields.hidden = cidr;
  }

  function currentPrefix() {
    return Number(els.prefixSlider.value);
  }

  function setPrefix(prefix) {
    els.prefixSlider.value = String(prefix);
    els.prefixValue.textContent = "/" + prefix;
  }

  function syncPrefixFromInputs() {
    if (state.mode === "cidr") {
      var parsed = core.parseCidr(els.cidrInput.value);
      if (parsed.ok) setPrefix(parsed.prefix);
      return;
    }
    if (els.maskInput.value.trim()) {
      var mask = core.parseMask(els.maskInput.value);
      if (mask.ok) setPrefix(mask.prefix);
    }
  }

  function applyPrefixToInputs(prefix) {
    setPrefix(prefix);
    if (state.mode === "cidr") {
      var raw = els.cidrInput.value.trim();
      var ip = raw.indexOf("/") === -1 ? raw : raw.slice(0, raw.indexOf("/")).trim();
      if (!ip) ip = "10.20.30.15";
      els.cidrInput.value = ip + "/" + prefix;
    } else {
      els.maskInput.value = core.intToIpv4(core.prefixToMaskInt(prefix));
    }
  }

  function readSpec() {
    if (state.mode === "cidr") {
      return { input: els.cidrInput.value, prefix: currentPrefix() };
    }
    return {
      input: els.ipInput.value,
      mask: els.maskInput.value,
      prefix: currentPrefix(),
    };
  }

  function card(title, value, sub) {
    var article = document.createElement("article");
    article.className = "card";
    var head = document.createElement("div");
    head.className = "card-head";
    var h3 = document.createElement("h3");
    h3.textContent = title;
    head.appendChild(h3);
    article.appendChild(head);
    var p = document.createElement("p");
    p.className = "value";
    p.textContent = value;
    article.appendChild(p);
    if (sub) {
      var s = document.createElement("p");
      s.className = "sub";
      s.textContent = sub;
      article.appendChild(s);
    }
    return article;
  }

  function renderBinaryRow(label, binary) {
    var row = document.createElement("div");
    row.className = "binary-row";
    var lab = document.createElement("div");
    lab.className = "binary-label";
    lab.textContent = label;
    var bits = document.createElement("p");
    bits.className = "binary-bits";
    binary.bits.forEach(function (item) {
      var span = document.createElement("span");
      if (item.role === "sep") span.className = "bit-sep";
      else if (item.role === "network") span.className = "bit-net";
      else span.className = "bit-host";
      span.textContent = item.bit;
      bits.appendChild(span);
    });
    row.appendChild(lab);
    row.appendChild(bits);
    return row;
  }

  function fillSplitControls(prefix) {
    var previousPrefix = els.splitPrefix.value;
    var previousCount = els.splitCount.value;
    els.splitPrefix.innerHTML = "";
    els.splitCount.innerHTML = "";

    var prefixPlaceholder = document.createElement("option");
    prefixPlaceholder.value = "";
    prefixPlaceholder.textContent = prefix >= 32 ? "Cannot split /32" : "Choose prefix";
    els.splitPrefix.appendChild(prefixPlaceholder);

    var countPlaceholder = document.createElement("option");
    countPlaceholder.value = "";
    countPlaceholder.textContent = prefix >= 32 ? "Cannot split /32" : "Choose count";
    els.splitCount.appendChild(countPlaceholder);

    for (var p = prefix + 1; p <= 32; p++) {
      var opt = document.createElement("option");
      opt.value = String(p);
      opt.textContent = "/" + p;
      els.splitPrefix.appendChild(opt);
    }

    var maxBits = 32 - prefix;
    for (var bits = 1; bits <= maxBits && bits <= 8; bits++) {
      var count = Math.pow(2, bits);
      var copt = document.createElement("option");
      copt.value = String(count);
      copt.textContent = String(count) + " subnets (/" + (prefix + bits) + ")";
      els.splitCount.appendChild(copt);
    }

    if (previousPrefix && Number(previousPrefix) > prefix && Number(previousPrefix) <= 32) {
      els.splitPrefix.value = previousPrefix;
    } else if (prefix < 32) {
      els.splitPrefix.value = String(Math.min(prefix + 2, 32));
    }

    if (previousCount) els.splitCount.value = previousCount;
    syncSplitCountFromPrefix();

    var canSplit = prefix < 32;
    els.splitPrefix.disabled = !canSplit;
    els.splitCount.disabled = !canSplit;
    els.splitBtn.disabled = !canSplit;
    els.splitIntro.textContent = canSplit
      ? "Split " + (state.calc ? state.calc.cidr : "the current network") + " into equal child subnets for VLAN or block planning."
      : "A /32 is a single host and cannot be split further.";
  }

  function renderResults(calc) {
    els.results.hidden = false;
    els.summaryCidr.textContent = calc.cidr;
    els.summaryDetail.textContent =
      calc.scope.label + " · " + calc.usableHostsDisplay + " usable hosts · mask " + calc.subnetMask;

    if (calc.note) {
      els.specialNote.hidden = false;
      els.specialNote.textContent = calc.note;
    } else {
      els.specialNote.hidden = true;
      els.specialNote.textContent = "";
    }

    els.cards.innerHTML = "";
    els.cards.appendChild(card("CIDR notation", calc.cidr, "Normalized network/prefix"));
    els.cards.appendChild(card("Network address", calc.network));
    els.cards.appendChild(
      card(
        "Broadcast address",
        calc.broadcastDisplay,
        calc.broadcast == null ? calc.note : "Last address in the block"
      )
    );
    els.cards.appendChild(card("First usable host", calc.firstUsable));
    els.cards.appendChild(card("Last usable host", calc.lastUsable));
    els.cards.appendChild(
      card(
        "Usable hosts",
        calc.usableHostsDisplay,
        calc.totalIpsDisplay + " total IPs"
      )
    );
    els.cards.appendChild(card("Subnet mask", calc.subnetMask, "Wildcard " + calc.wildcardMask));
    els.cards.appendChild(card("IP scope / type", calc.scope.label, calc.scope.detail));

    els.binaryView.innerHTML = "";
    els.binaryView.appendChild(renderBinaryRow("IP", calc.binary.ip));
    els.binaryView.appendChild(renderBinaryRow("Mask", calc.binary.mask));
    els.binaryView.appendChild(renderBinaryRow("Network", calc.binary.network));

    fillSplitControls(calc.prefix);
    els.live.textContent = "Calculated " + calc.cidr;
  }

  function renderSplit(split) {
    if (!split || !split.ok) {
      els.splitWrap.hidden = true;
      els.splitBody.innerHTML = "";
      els.splitNote.hidden = true;
      return;
    }
    els.splitWrap.hidden = false;
    if (split.note) {
      els.splitNote.hidden = false;
      els.splitNote.textContent = split.note;
    } else {
      els.splitNote.hidden = true;
      els.splitNote.textContent = "";
    }
    els.splitBody.innerHTML = "";
    split.rows.forEach(function (row) {
      var tr = document.createElement("tr");
      function td(text, mono) {
        var cell = document.createElement("td");
        if (mono) cell.className = "mono";
        cell.textContent = text;
        return cell;
      }
      tr.appendChild(td(String(row.index), true));
      tr.appendChild(td(row.cidr, true));
      tr.appendChild(td(row.network, true));
      tr.appendChild(td(row.usableRange, true));
      tr.appendChild(td(row.broadcastDisplay, true));
      tr.appendChild(td(row.usableHostsDisplay, true));

      var noteCell = document.createElement("td");
      var noteInput = document.createElement("input");
      noteInput.type = "text";
      noteInput.placeholder = "VLAN / notes";
      noteInput.value = state.notes[row.cidr] || "";
      noteInput.setAttribute("aria-label", "VLAN or notes for " + row.cidr);
      noteInput.addEventListener("input", function () {
        state.notes[row.cidr] = noteInput.value;
      });
      noteCell.appendChild(noteInput);
      tr.appendChild(noteCell);

      var action = document.createElement("td");
      var useBtn = document.createElement("button");
      useBtn.type = "button";
      useBtn.className = "btn use-btn";
      useBtn.textContent = "Use in calculator";
      useBtn.addEventListener("click", function () {
        loadCidr(row.cidr);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      action.appendChild(useBtn);
      tr.appendChild(action);
      els.splitBody.appendChild(tr);
    });
  }

  function syncSplitCountFromPrefix() {
    if (!state.calc || !els.splitPrefix.value) return;
    var bits = Number(els.splitPrefix.value) - state.calc.prefix;
    var count = Math.pow(2, bits);
    var option = els.splitCount.querySelector('option[value="' + count + '"]');
    els.splitCount.value = option ? String(count) : "";
  }

  function syncSplitPrefixFromCount() {
    if (!state.calc || !els.splitCount.value) return;
    var bits = Math.round(Math.log(Number(els.splitCount.value)) / Math.LN2);
    els.splitPrefix.value = String(state.calc.prefix + bits);
  }

  function calculateNow() {
    var result = core.calculate(readSpec());
    if (!result.ok) {
      state.calc = null;
      state.split = null;
      els.results.hidden = true;
      renderSplit(null);
      showError(els.formError, result.error);
      return false;
    }
    showError(els.formError, "");
    state.calc = result;
    state.split = null;
    renderResults(result);
    renderSplit(null);
    showError(els.splitError, "");
    els.splitNote.hidden = true;
    return true;
  }

  function loadCidr(cidr) {
    setMode("cidr");
    els.cidrInput.value = cidr;
    var parsed = core.parseCidr(cidr);
    if (parsed.ok) {
      setPrefix(parsed.prefix);
      els.ipInput.value = parsed.ip;
      els.maskInput.value = core.intToIpv4(core.prefixToMaskInt(parsed.prefix));
    }
    calculateNow();
  }

  function copyText(text, button, original) {
    function done() {
      button.classList.add("is-copied");
      button.textContent = "Copied!";
      setTimeout(function () {
        button.classList.remove("is-copied");
        button.textContent = original;
      }, 1400);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text);
        done();
      });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
    } catch (err) {
      /* ignore */
    }
    document.body.removeChild(area);
  }

  PRESETS.forEach(function (preset) {
    var chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = preset;
    chip.addEventListener("click", function () {
      loadCidr(preset);
    });
    els.chips.appendChild(chip);
  });

  els.modeCidr.addEventListener("click", function () {
    setMode("cidr");
    if (state.calc) {
      els.cidrInput.value = state.calc.inputIp + "/" + state.calc.prefix;
    }
  });

  els.modeMask.addEventListener("click", function () {
    setMode("mask");
    if (state.calc) {
      els.ipInput.value = state.calc.inputIp;
      els.maskInput.value = state.calc.subnetMask;
    }
  });

  els.prefixSlider.addEventListener("input", function () {
    applyPrefixToInputs(currentPrefix());
    calculateNow();
  });

  els.cidrInput.addEventListener("input", function () {
    syncPrefixFromInputs();
  });

  els.maskInput.addEventListener("input", function () {
    syncPrefixFromInputs();
  });

  els.form.addEventListener("submit", function (event) {
    event.preventDefault();
    calculateNow();
  });

  els.splitPrefix.addEventListener("change", function () {
    if (els.splitPrefix.value) syncSplitCountFromPrefix();
  });

  els.splitCount.addEventListener("change", function () {
    if (els.splitCount.value) syncSplitPrefixFromCount();
  });

  els.splitBtn.addEventListener("click", function () {
    if (!state.calc) {
      showError(els.splitError, "Calculate a valid network before splitting.");
      return;
    }
    var options = {};
    if (els.splitCount.value) options.subnetCount = Number(els.splitCount.value);
    else if (els.splitPrefix.value) options.targetPrefix = Number(els.splitPrefix.value);
    var split = core.splitNetwork(state.calc, options);
    if (!split.ok) {
      state.split = null;
      renderSplit(null);
      showError(els.splitError, split.error);
      return;
    }
    showError(els.splitError, "");
    state.split = split;
    renderSplit(split);
    els.live.textContent = "Split " + split.sourceCidr + " into " + split.subnetCount + " subnets";
  });

  els.splitClear.addEventListener("click", function () {
    state.split = null;
    renderSplit(null);
    showError(els.splitError, "");
  });

  els.copyMd.addEventListener("click", function () {
    if (!state.calc) return;
    copyText(
      core.markdownSummary(state.calc, state.split, { notes: state.notes }),
      els.copyMd,
      "Copy Markdown"
    );
  });

  els.copyCsv.addEventListener("click", function () {
    if (!state.calc) return;
    copyText(
      core.csvSummary(state.calc, state.split, { notes: state.notes }),
      els.copyCsv,
      "Copy CSV"
    );
  });

  loadCidr("10.20.30.15/24");
})();
