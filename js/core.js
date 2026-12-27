/**
 * Subnet & CIDR Calculator — pure IPv4 math, classification, splitting, and export.
 * Works in the browser (window.SubnetCalculator) and in Node (module.exports).
 * All 32-bit values are kept unsigned with >>> 0 so addresses such as
 * 192.168.1.1 and 255.255.255.255 never wrap as signed integers.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.SubnetCalculator = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var SPLIT_ROW_CAP = 256;
  var IPV4_MAX = 0xffffffff;

  function u32(n) {
    return n >>> 0;
  }

  function fail(error, field) {
    return { ok: false, error: error, field: field || null };
  }

  function parseOctet(part) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.charAt(0) === "0") return null;
    var n = Number(part);
    if (n < 0 || n > 255) return null;
    return n;
  }

  function parseIpv4(input) {
    var raw = String(input == null ? "" : input).trim();
    if (!raw) return fail("Enter an IPv4 address.", "ip");
    var parts = raw.split(".");
    if (parts.length !== 4) {
      return fail("IPv4 addresses must have four octets, for example 10.20.30.15.", "ip");
    }
    var octets = [];
    for (var i = 0; i < 4; i++) {
      var octet = parseOctet(parts[i]);
      if (octet == null) {
        return fail(
          "Invalid IPv4 address \"" + raw + "\". Each octet must be 0–255 with no leading zeros.",
          "ip"
        );
      }
      octets.push(octet);
    }
    var value = u32((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]);
    return { ok: true, ip: octets.join("."), int: value, octets: octets };
  }

  function intToIpv4(value) {
    var n = u32(value);
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
  }

  function parsePrefix(input) {
    var raw = String(input == null ? "" : input).trim();
    if (raw.charAt(0) === "/") raw = raw.slice(1).trim();
    if (!raw) return fail("Enter a prefix length from /0 to /32.", "prefix");
    if (!/^\d{1,2}$/.test(raw)) {
      return fail("Prefix length must be an integer from 0 to 32.", "prefix");
    }
    var prefix = Number(raw);
    if (prefix < 0 || prefix > 32) {
      return fail("Prefix /" + prefix + " is out of range. Use /0 through /32.", "prefix");
    }
    return { ok: true, prefix: prefix };
  }

  function prefixToMaskInt(prefix) {
    var p = Number(prefix);
    if (p <= 0) return 0;
    if (p >= 32) return IPV4_MAX;
    return u32(IPV4_MAX << (32 - p));
  }

  function maskIntToPrefix(maskInt) {
    var mask = u32(maskInt);
    var inverted = u32(~mask);
    if (u32(inverted & u32(inverted + 1)) !== 0) return null;
    var prefix = 0;
    var bit = 0x80000000;
    while (prefix < 32 && u32(mask & bit) !== 0) {
      prefix += 1;
      bit = u32(bit >>> 1);
    }
    return prefix;
  }

  function parseMask(input) {
    var parsed = parseIpv4(input);
    if (!parsed.ok) {
      return fail(
        parsed.error.replace("IPv4 address", "subnet mask").replace("an IPv4", "a subnet"),
        "mask"
      );
    }
    var prefix = maskIntToPrefix(parsed.int);
    if (prefix == null) {
      return fail(
        "Subnet mask " + parsed.ip + " is not contiguous. Mask bits must be consecutive 1s followed by 0s.",
        "mask"
      );
    }
    return {
      ok: true,
      mask: parsed.ip,
      int: parsed.int,
      prefix: prefix,
      wildcard: intToIpv4(u32(~parsed.int)),
    };
  }

  function parseCidr(input) {
    var raw = String(input == null ? "" : input).trim();
    if (!raw) return fail("Enter CIDR notation, for example 10.20.30.15/24.", "cidr");
    var slash = raw.indexOf("/");
    if (slash === -1) {
      return fail("CIDR notation needs a prefix, for example 10.20.30.15/24.", "cidr");
    }
    var ipPart = raw.slice(0, slash).trim();
    var prefixPart = raw.slice(slash + 1).trim();
    var ip = parseIpv4(ipPart);
    if (!ip.ok) return ip;
    var prefix = parsePrefix(prefixPart);
    if (!prefix.ok) return prefix;
    return {
      ok: true,
      ip: ip.ip,
      ipInt: ip.int,
      prefix: prefix.prefix,
      cidr: ip.ip + "/" + prefix.prefix,
    };
  }

  function networkInt(ipInt, prefix) {
    return u32(u32(ipInt) & prefixToMaskInt(prefix));
  }

  function broadcastInt(ipInt, prefix) {
    var mask = prefixToMaskInt(prefix);
    return u32(networkInt(ipInt, prefix) | u32(~mask));
  }

  function totalAddresses(prefix) {
    return Math.pow(2, 32 - prefix);
  }

  function usableHostCount(prefix) {
    if (prefix === 32) return 1;
    if (prefix === 31) return 2;
    return totalAddresses(prefix) - 2;
  }

  function formatCount(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function toBinaryOctets(value) {
    var n = u32(value);
    var parts = [];
    for (var shift = 24; shift >= 0; shift -= 8) {
      var octet = (n >>> shift) & 255;
      var bits = octet.toString(2);
      while (bits.length < 8) bits = "0" + bits;
      parts.push(bits);
    }
    return parts.join(".");
  }

  function binaryBits(value, prefix) {
    var dotted = toBinaryOctets(value);
    var bits = [];
    var index = 0;
    for (var i = 0; i < dotted.length; i++) {
      var ch = dotted.charAt(i);
      if (ch === ".") {
        bits.push({ bit: ".", role: "sep", index: -1 });
      } else {
        bits.push({
          bit: ch,
          role: index < prefix ? "network" : "host",
          index: index,
        });
        index += 1;
      }
    }
    return { dotted: dotted, bits: bits };
  }

  function inCidr(ipInt, network, prefix) {
    return networkInt(ipInt, prefix) === networkInt(network, prefix);
  }

  function classifyScope(ipInt) {
    var n = u32(ipInt);
    if (inCidr(n, parseIpv4("0.0.0.0").int, 8)) {
      return {
        id: "unspecified",
        label: "Unspecified / This network",
        detail: "0.0.0.0/8 is reserved for \"this\" network.",
      };
    }
    if (inCidr(n, parseIpv4("10.0.0.0").int, 8)) {
      return {
        id: "rfc1918",
        label: "RFC 1918 Private",
        detail: "10.0.0.0/8 private address space.",
      };
    }
    if (inCidr(n, parseIpv4("172.16.0.0").int, 12)) {
      return {
        id: "rfc1918",
        label: "RFC 1918 Private",
        detail: "172.16.0.0/12 private address space.",
      };
    }
    if (inCidr(n, parseIpv4("192.168.0.0").int, 16)) {
      return {
        id: "rfc1918",
        label: "RFC 1918 Private",
        detail: "192.168.0.0/16 private address space.",
      };
    }
    if (inCidr(n, parseIpv4("100.64.0.0").int, 10)) {
      return {
        id: "cgnat",
        label: "CGNAT 100.64.0.0/10",
        detail: "Shared address space (RFC 6598) used by carrier-grade NAT.",
      };
    }
    if (inCidr(n, parseIpv4("127.0.0.0").int, 8)) {
      return {
        id: "loopback",
        label: "Loopback 127.0.0.0/8",
        detail: "Host loopback addresses.",
      };
    }
    if (inCidr(n, parseIpv4("169.254.0.0").int, 16)) {
      return {
        id: "linklocal",
        label: "Link-Local 169.254.0.0/16",
        detail: "IPv4 link-local addresses (RFC 3927).",
      };
    }
    if (inCidr(n, parseIpv4("192.0.2.0").int, 24)) {
      return {
        id: "documentation",
        label: "Documentation / TEST-NET",
        detail: "TEST-NET-1 192.0.2.0/24 (RFC 5737).",
      };
    }
    if (inCidr(n, parseIpv4("198.51.100.0").int, 24)) {
      return {
        id: "documentation",
        label: "Documentation / TEST-NET",
        detail: "TEST-NET-2 198.51.100.0/24 (RFC 5737).",
      };
    }
    if (inCidr(n, parseIpv4("203.0.113.0").int, 24)) {
      return {
        id: "documentation",
        label: "Documentation / TEST-NET",
        detail: "TEST-NET-3 203.0.113.0/24 (RFC 5737).",
      };
    }
    if (inCidr(n, parseIpv4("224.0.0.0").int, 4)) {
      return {
        id: "multicast",
        label: "Multicast",
        detail: "224.0.0.0/4 multicast address space.",
      };
    }
    if (inCidr(n, parseIpv4("240.0.0.0").int, 4)) {
      return {
        id: "reserved",
        label: "Reserved",
        detail: "240.0.0.0/4 is reserved, including the limited broadcast 255.255.255.255.",
      };
    }
    return {
      id: "public",
      label: "Public",
      detail: "Globally routable unicast address.",
    };
  }

  function hostRange(network, prefix) {
    var first;
    var last;
    var broadcast;
    var note = "";
    if (prefix === 32) {
      first = network;
      last = network;
      broadcast = null;
      note = "/32 is a single host. There is no broadcast address.";
    } else if (prefix === 31) {
      first = network;
      last = u32(network + 1);
      broadcast = null;
      note = "/31 is an RFC 3021 point-to-point link. Both addresses are usable; there is no broadcast.";
    } else {
      first = u32(network + 1);
      last = u32(broadcastInt(network, prefix) - 1);
      broadcast = broadcastInt(network, prefix);
    }
    return {
      firstUsable: intToIpv4(first),
      lastUsable: intToIpv4(last),
      firstUsableInt: first,
      lastUsableInt: last,
      broadcast: broadcast == null ? null : intToIpv4(broadcast),
      broadcastInt: broadcast,
      note: note,
    };
  }

  function buildCalculation(ipInt, prefix, inputIp) {
    var mask = prefixToMaskInt(prefix);
    var network = networkInt(ipInt, prefix);
    var range = hostRange(network, prefix);
    var wildcard = u32(~mask);
    var total = totalAddresses(prefix);
    var usable = usableHostCount(prefix);
    var scope = classifyScope(ipInt);
    var cidr = intToIpv4(network) + "/" + prefix;
    return {
      ok: true,
      inputIp: inputIp,
      inputIpInt: u32(ipInt),
      prefix: prefix,
      cidr: cidr,
      network: intToIpv4(network),
      networkInt: network,
      broadcast: range.broadcast,
      broadcastDisplay: range.broadcast == null ? "N/A" : range.broadcast,
      firstUsable: range.firstUsable,
      lastUsable: range.lastUsable,
      usableRange:
        range.firstUsable === range.lastUsable
          ? range.firstUsable
          : range.firstUsable + " – " + range.lastUsable,
      usableHosts: usable,
      totalIps: total,
      usableHostsDisplay: formatCount(usable),
      totalIpsDisplay: formatCount(total),
      subnetMask: intToIpv4(mask),
      wildcardMask: intToIpv4(wildcard),
      maskInt: mask,
      wildcardInt: wildcard,
      scope: scope,
      note: range.note,
      binary: {
        ip: binaryBits(ipInt, prefix),
        mask: binaryBits(mask, prefix),
        network: binaryBits(network, prefix),
      },
    };
  }

  function calculate(spec) {
    spec = spec || {};
    var input = String(spec.input != null ? spec.input : spec.cidr != null ? spec.cidr : "").trim();
    var maskStr = spec.mask != null ? String(spec.mask).trim() : "";
    var prefixSpec = spec.prefix;

    if (!input) return fail("Enter an IPv4 address or CIDR notation.", "ip");

    if (input.indexOf("/") !== -1) {
      var cidr = parseCidr(input);
      if (!cidr.ok) return cidr;
      return buildCalculation(cidr.ipInt, cidr.prefix, cidr.ip);
    }

    var ip = parseIpv4(input);
    if (!ip.ok) return ip;

    if (maskStr) {
      var mask = parseMask(maskStr);
      if (!mask.ok) return mask;
      return buildCalculation(ip.int, mask.prefix, ip.ip);
    }

    if (prefixSpec != null && String(prefixSpec).trim() !== "") {
      var prefix = parsePrefix(prefixSpec);
      if (!prefix.ok) return prefix;
      return buildCalculation(ip.int, prefix.prefix, ip.ip);
    }

    return fail("Enter a CIDR prefix, a dotted-decimal subnet mask, or choose a prefix length.", "prefix");
  }

  function prefixFromSubnetCount(currentPrefix, count) {
    var n = Number(count);
    if (!isFinite(n) || n < 2 || Math.floor(n) !== n) {
      return fail("Number of subnets must be a power of two (2, 4, 8, …).", "split");
    }
    var bits = Math.log(n) / Math.LN2;
    if (Math.abs(bits - Math.round(bits)) > 1e-9) {
      return fail("Number of subnets must be a power of two (2, 4, 8, …).", "split");
    }
    var target = currentPrefix + Math.round(bits);
    if (target > 32) {
      return fail("That split would need a prefix longer than /32.", "split");
    }
    return { ok: true, prefix: target, count: n };
  }

  function splitRow(network, prefix, index) {
    var range = hostRange(network, prefix);
    return {
      index: index,
      cidr: intToIpv4(network) + "/" + prefix,
      network: intToIpv4(network),
      networkInt: network,
      prefix: prefix,
      firstUsable: range.firstUsable,
      lastUsable: range.lastUsable,
      usableRange:
        range.firstUsable === range.lastUsable
          ? range.firstUsable
          : range.firstUsable + " – " + range.lastUsable,
      broadcast: range.broadcast,
      broadcastDisplay: range.broadcast == null ? "N/A" : range.broadcast,
      usableHosts: usableHostCount(prefix),
      usableHostsDisplay: formatCount(usableHostCount(prefix)),
    };
  }

  function splitNetwork(calc, options) {
    options = options || {};
    if (!calc || !calc.ok) return fail("Calculate a valid network before splitting.", "split");
    if (calc.prefix >= 32) {
      return fail("A /32 is a single host and cannot be split further.", "split");
    }

    var targetPrefix;
    if (options.targetPrefix != null && String(options.targetPrefix).trim() !== "") {
      var parsedPrefix = parsePrefix(options.targetPrefix);
      if (!parsedPrefix.ok) return parsedPrefix;
      targetPrefix = parsedPrefix.prefix;
    } else if (options.subnetCount != null && String(options.subnetCount).trim() !== "") {
      var fromCount = prefixFromSubnetCount(calc.prefix, options.subnetCount);
      if (!fromCount.ok) return fromCount;
      targetPrefix = fromCount.prefix;
    } else {
      return fail("Choose a target prefix or a number of equal subnets.", "split");
    }

    if (targetPrefix <= calc.prefix) {
      return fail(
        "Target prefix /" + targetPrefix + " must be longer than the current /" + calc.prefix + ".",
        "split"
      );
    }

    var subnetBits = targetPrefix - calc.prefix;
    var subnetCount = Math.pow(2, subnetBits);
    var blockSize = Math.pow(2, 32 - targetPrefix);
    var cap = options.cap == null ? SPLIT_ROW_CAP : Number(options.cap);
    if (!isFinite(cap) || cap < 1) cap = SPLIT_ROW_CAP;
    var renderCount = Math.min(subnetCount, cap);
    var rows = [];
    for (var i = 0; i < renderCount; i++) {
      var net = u32(calc.networkInt + i * blockSize);
      rows.push(splitRow(net, targetPrefix, i + 1));
    }

    return {
      ok: true,
      sourceCidr: calc.cidr,
      sourcePrefix: calc.prefix,
      targetPrefix: targetPrefix,
      subnetCount: subnetCount,
      renderedCount: renderCount,
      truncated: subnetCount > renderCount,
      cap: cap,
      rows: rows,
      note:
        subnetCount > renderCount
          ? "This split produces " +
            formatCount(subnetCount) +
            " subnets. Showing the first " +
            formatCount(renderCount) +
            " so the page stays responsive."
          : "",
    };
  }

  function csvEscape(value) {
    var s = String(value == null ? "" : value);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function markdownSummary(calc, split, extras) {
    extras = extras || {};
    if (!calc || !calc.ok) return "";
    var lines = [
      "## Subnet calculation — " + calc.cidr,
      "",
      "- **CIDR:** `" + calc.cidr + "`",
      "- **Input IP:** `" + calc.inputIp + "`",
      "- **Network:** `" + calc.network + "`",
      "- **Broadcast:** `" + calc.broadcastDisplay + "`",
      "- **First usable:** `" + calc.firstUsable + "`",
      "- **Last usable:** `" + calc.lastUsable + "`",
      "- **Usable hosts:** " + calc.usableHostsDisplay + " (" + calc.totalIpsDisplay + " total IPs)",
      "- **Subnet mask:** `" + calc.subnetMask + "`",
      "- **Wildcard mask:** `" + calc.wildcardMask + "`",
      "- **Scope:** " + calc.scope.label + " — " + calc.scope.detail,
    ];
    if (calc.note) lines.push("- **Note:** " + calc.note);
    lines.push("");
    lines.push("### Binary");
    lines.push("");
    lines.push("- IP: `" + calc.binary.ip.dotted + "`");
    lines.push("- Mask: `" + calc.binary.mask.dotted + "`");
    lines.push("- Network: `" + calc.binary.network.dotted + "`");

    if (split && split.ok) {
      lines.push("");
      lines.push("### Split " + split.sourceCidr + " into /" + split.targetPrefix);
      lines.push("");
      if (split.note) {
        lines.push(split.note);
        lines.push("");
      }
      var notes = extras.notes || {};
      var includeNotes = extras.includeNotes !== false;
      var header = "| # | Subnet (CIDR) | Network | Usable Range | Broadcast | Usable Hosts |";
      var sep = "| --- | --- | --- | --- | --- | --- |";
      if (includeNotes) {
        header += " VLAN / Notes |";
        sep += " --- |";
      }
      lines.push(header);
      lines.push(sep);
      split.rows.forEach(function (row) {
        var line =
          "| " +
          row.index +
          " | `" +
          row.cidr +
          "` | `" +
          row.network +
          "` | `" +
          row.usableRange +
          "` | `" +
          row.broadcastDisplay +
          "` | " +
          row.usableHostsDisplay +
          " |";
        if (includeNotes) {
          var note = notes[row.cidr] || "";
          line += " " + String(note).replace(/\|/g, "\\|") + " |";
        }
        lines.push(line);
      });
    }

    return lines.join("\n") + "\n";
  }

  function csvSummary(calc, split, extras) {
    extras = extras || {};
    if (split && split.ok) {
      var notes = extras.notes || {};
      var includeNotes = extras.includeNotes !== false;
      var header = ["#", "Subnet (CIDR)", "Network", "Usable Range", "Broadcast", "Usable Hosts"];
      if (includeNotes) header.push("VLAN / Notes");
      var rows = [header.map(csvEscape).join(",")];
      split.rows.forEach(function (row) {
        var cols = [
          row.index,
          row.cidr,
          row.network,
          row.usableRange,
          row.broadcastDisplay,
          row.usableHosts,
        ];
        if (includeNotes) cols.push(notes[row.cidr] || "");
        rows.push(cols.map(csvEscape).join(","));
      });
      return rows.join("\n") + "\n";
    }
    if (!calc || !calc.ok) return "";
    var fields = [
      ["Field", "Value"],
      ["CIDR", calc.cidr],
      ["Input IP", calc.inputIp],
      ["Network", calc.network],
      ["Broadcast", calc.broadcastDisplay],
      ["First Usable", calc.firstUsable],
      ["Last Usable", calc.lastUsable],
      ["Usable Hosts", calc.usableHosts],
      ["Total IPs", calc.totalIps],
      ["Subnet Mask", calc.subnetMask],
      ["Wildcard Mask", calc.wildcardMask],
      ["Scope", calc.scope.label],
    ];
    return (
      fields
        .map(function (pair) {
          return pair.map(csvEscape).join(",");
        })
        .join("\n") + "\n"
    );
  }

  return {
    SPLIT_ROW_CAP: SPLIT_ROW_CAP,
    parseIpv4: parseIpv4,
    parsePrefix: parsePrefix,
    parseMask: parseMask,
    parseCidr: parseCidr,
    intToIpv4: intToIpv4,
    prefixToMaskInt: prefixToMaskInt,
    maskIntToPrefix: maskIntToPrefix,
    networkInt: networkInt,
    broadcastInt: broadcastInt,
    totalAddresses: totalAddresses,
    usableHostCount: usableHostCount,
    formatCount: formatCount,
    toBinaryOctets: toBinaryOctets,
    classifyScope: classifyScope,
    calculate: calculate,
    splitNetwork: splitNetwork,
    prefixFromSubnetCount: prefixFromSubnetCount,
    markdownSummary: markdownSummary,
    csvSummary: csvSummary,
    csvEscape: csvEscape,
  };
});
