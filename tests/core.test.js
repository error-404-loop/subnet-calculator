"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const core = require("../js/core.js");

describe("unsigned 32-bit conversion", () => {
  it("round-trips high addresses without signed wrap", () => {
    assert.equal(core.parseIpv4("192.168.1.1").int, 3232235777);
    assert.equal(core.intToIpv4(3232235777), "192.168.1.1");
    assert.equal(core.parseIpv4("255.255.255.255").int, 4294967295);
    assert.equal(core.intToIpv4(4294967295), "255.255.255.255");
    assert.equal(core.intToIpv4(0xffffffff), "255.255.255.255");
  });
});

describe("IPv4 and prefix parsing", () => {
  it("accepts dotted-decimal IPv4 addresses", () => {
    const parsed = core.parseIpv4("10.20.30.15");
    assert.equal(parsed.ok, true);
    assert.equal(parsed.ip, "10.20.30.15");
  });

  it("rejects invalid IPv4 addresses", () => {
    assert.equal(core.parseIpv4("").ok, false);
    assert.equal(core.parseIpv4("10.20.30").ok, false);
    assert.equal(core.parseIpv4("10.20.30.256").ok, false);
    assert.equal(core.parseIpv4("10.20.30.01").ok, false);
    assert.equal(core.parseIpv4("abc").ok, false);
  });

  it("accepts prefixes /0 through /32 and rejects out-of-range values", () => {
    assert.equal(core.parsePrefix("/0").prefix, 0);
    assert.equal(core.parsePrefix("24").prefix, 24);
    assert.equal(core.parsePrefix("/32").prefix, 32);
    assert.equal(core.parsePrefix("/33").ok, false);
    assert.equal(core.parsePrefix("-1").ok, false);
    assert.equal(core.parsePrefix("1.5").ok, false);
  });
});

describe("standard subnet calculations", () => {
  it("calculates a /8", () => {
    const result = core.calculate({ input: "10.20.30.15/8" });
    assert.equal(result.ok, true);
    assert.equal(result.cidr, "10.0.0.0/8");
    assert.equal(result.network, "10.0.0.0");
    assert.equal(result.broadcast, "10.255.255.255");
    assert.equal(result.firstUsable, "10.0.0.1");
    assert.equal(result.lastUsable, "10.255.255.254");
    assert.equal(result.subnetMask, "255.0.0.0");
    assert.equal(result.wildcardMask, "0.255.255.255");
    assert.equal(result.totalIps, 16777216);
    assert.equal(result.usableHosts, 16777214);
  });

  it("calculates a /16", () => {
    const result = core.calculate({ input: "172.16.10.20/16" });
    assert.equal(result.cidr, "172.16.0.0/16");
    assert.equal(result.network, "172.16.0.0");
    assert.equal(result.broadcast, "172.16.255.255");
    assert.equal(result.firstUsable, "172.16.0.1");
    assert.equal(result.lastUsable, "172.16.255.254");
    assert.equal(result.subnetMask, "255.255.0.0");
    assert.equal(result.usableHosts, 65534);
    assert.equal(result.totalIps, 65536);
  });

  it("calculates a /24 and normalizes a host IP to the network", () => {
    const result = core.calculate({ input: "192.168.1.50/24" });
    assert.equal(result.ok, true);
    assert.equal(result.inputIp, "192.168.1.50");
    assert.equal(result.cidr, "192.168.1.0/24");
    assert.equal(result.network, "192.168.1.0");
    assert.equal(result.broadcast, "192.168.1.255");
    assert.equal(result.firstUsable, "192.168.1.1");
    assert.equal(result.lastUsable, "192.168.1.254");
    assert.equal(result.subnetMask, "255.255.255.0");
    assert.equal(result.wildcardMask, "0.0.0.255");
    assert.equal(result.usableHosts, 254);
    assert.equal(result.totalIps, 256);
  });

  it("calculates a /26", () => {
    const result = core.calculate({ input: "192.168.1.50/26" });
    assert.equal(result.cidr, "192.168.1.0/26");
    assert.equal(result.network, "192.168.1.0");
    assert.equal(result.broadcast, "192.168.1.63");
    assert.equal(result.firstUsable, "192.168.1.1");
    assert.equal(result.lastUsable, "192.168.1.62");
    assert.equal(result.subnetMask, "255.255.255.192");
    assert.equal(result.usableHosts, 62);
    assert.equal(result.totalIps, 64);
  });

  it("calculates a /30", () => {
    const result = core.calculate({ input: "10.255.0.1/30" });
    assert.equal(result.cidr, "10.255.0.0/30");
    assert.equal(result.network, "10.255.0.0");
    assert.equal(result.broadcast, "10.255.0.3");
    assert.equal(result.firstUsable, "10.255.0.1");
    assert.equal(result.lastUsable, "10.255.0.2");
    assert.equal(result.subnetMask, "255.255.255.252");
    assert.equal(result.usableHosts, 2);
    assert.equal(result.totalIps, 4);
  });
});

describe("edge-case prefixes", () => {
  it("treats /32 as a single host with no broadcast", () => {
    const result = core.calculate({ input: "10.255.0.8/32" });
    assert.equal(result.cidr, "10.255.0.8/32");
    assert.equal(result.network, "10.255.0.8");
    assert.equal(result.broadcast, null);
    assert.equal(result.broadcastDisplay, "N/A");
    assert.equal(result.firstUsable, "10.255.0.8");
    assert.equal(result.lastUsable, "10.255.0.8");
    assert.equal(result.usableHosts, 1);
    assert.equal(result.totalIps, 1);
    assert.match(result.note, /single host/i);
  });

  it("treats /31 as an RFC 3021 point-to-point link with two usable hosts", () => {
    const result = core.calculate({ input: "10.255.0.0/31" });
    assert.equal(result.cidr, "10.255.0.0/31");
    assert.equal(result.network, "10.255.0.0");
    assert.equal(result.broadcast, null);
    assert.equal(result.broadcastDisplay, "N/A");
    assert.equal(result.firstUsable, "10.255.0.0");
    assert.equal(result.lastUsable, "10.255.0.1");
    assert.equal(result.usableHosts, 2);
    assert.equal(result.totalIps, 2);
    assert.match(result.note, /RFC 3021/);
  });

  it("covers all IPv4 space for /0", () => {
    const result = core.calculate({ input: "8.8.8.8/0" });
    assert.equal(result.cidr, "0.0.0.0/0");
    assert.equal(result.network, "0.0.0.0");
    assert.equal(result.broadcast, "255.255.255.255");
    assert.equal(result.firstUsable, "0.0.0.1");
    assert.equal(result.lastUsable, "255.255.255.254");
    assert.equal(result.subnetMask, "0.0.0.0");
    assert.equal(result.wildcardMask, "255.255.255.255");
    assert.equal(result.totalIps, 4294967296);
    assert.equal(result.totalIpsDisplay, "4,294,967,296");
    assert.equal(result.usableHosts, 4294967294);
  });
});

describe("dotted-decimal subnet masks", () => {
  it("parses a contiguous mask and calculates from IP + mask", () => {
    const mask = core.parseMask("255.255.255.0");
    assert.equal(mask.ok, true);
    assert.equal(mask.prefix, 24);
    assert.equal(mask.wildcard, "0.0.0.255");

    const result = core.calculate({ input: "10.20.30.15", mask: "255.255.255.0" });
    assert.equal(result.ok, true);
    assert.equal(result.cidr, "10.20.30.0/24");
    assert.equal(result.network, "10.20.30.0");
    assert.equal(result.broadcast, "10.20.30.255");
  });

  it("rejects non-contiguous masks such as 255.0.255.0", () => {
    const mask = core.parseMask("255.0.255.0");
    assert.equal(mask.ok, false);
    assert.match(mask.error, /not contiguous/i);

    const result = core.calculate({ input: "10.20.30.15", mask: "255.0.255.0" });
    assert.equal(result.ok, false);
    assert.match(result.error, /not contiguous/i);
  });

  it("accepts /32 and /0 masks", () => {
    assert.equal(core.parseMask("255.255.255.255").prefix, 32);
    assert.equal(core.parseMask("0.0.0.0").prefix, 0);
  });
});

describe("IP scope classification", () => {
  it("classifies RFC 1918 private ranges", () => {
    assert.equal(core.classifyScope(core.parseIpv4("10.1.2.3").int).id, "rfc1918");
    assert.equal(core.classifyScope(core.parseIpv4("172.16.9.1").int).label, "RFC 1918 Private");
    assert.equal(core.classifyScope(core.parseIpv4("192.168.1.50").int).id, "rfc1918");
    assert.equal(core.classifyScope(core.parseIpv4("172.15.0.1").int).id, "public");
    assert.equal(core.classifyScope(core.parseIpv4("172.32.0.1").int).id, "public");
  });

  it("classifies CGNAT, loopback, link-local, and public", () => {
    assert.equal(core.classifyScope(core.parseIpv4("100.64.0.1").int).id, "cgnat");
    assert.equal(core.classifyScope(core.parseIpv4("100.127.255.254").int).label, "CGNAT 100.64.0.0/10");
    assert.equal(core.classifyScope(core.parseIpv4("127.0.0.1").int).id, "loopback");
    assert.equal(core.classifyScope(core.parseIpv4("169.254.10.20").int).id, "linklocal");
    assert.equal(core.classifyScope(core.parseIpv4("8.8.8.8").int).id, "public");
    assert.equal(core.classifyScope(core.parseIpv4("1.1.1.1").int).label, "Public");
  });

  it("classifies multicast and documentation TEST-NET ranges", () => {
    assert.equal(core.classifyScope(core.parseIpv4("224.0.0.1").int).id, "multicast");
    assert.equal(core.classifyScope(core.parseIpv4("192.0.2.10").int).id, "documentation");
    assert.equal(core.classifyScope(core.parseIpv4("198.51.100.20").int).id, "documentation");
    assert.equal(core.classifyScope(core.parseIpv4("203.0.113.30").int).id, "documentation");
  });

  it("uses the input IP for the calculation scope", () => {
    const result = core.calculate({ input: "192.168.1.50/24" });
    assert.equal(result.scope.id, "rfc1918");
  });
});

describe("subnet splitting", () => {
  it("splits a /24 into four /26 subnets", () => {
    const calc = core.calculate({ input: "10.20.30.0/24" });
    const split = core.splitNetwork(calc, { targetPrefix: 26 });
    assert.equal(split.ok, true);
    assert.equal(split.subnetCount, 4);
    assert.equal(split.truncated, false);
    assert.equal(split.rows.length, 4);
    assert.deepEqual(
      split.rows.map((row) => row.cidr),
      ["10.20.30.0/26", "10.20.30.64/26", "10.20.30.128/26", "10.20.30.192/26"]
    );
    assert.equal(split.rows[0].usableRange, "10.20.30.1 – 10.20.30.62");
    assert.equal(split.rows[0].broadcast, "10.20.30.63");
    assert.equal(split.rows[0].usableHosts, 62);
    assert.equal(split.rows[3].network, "10.20.30.192");
  });

  it("splits by equal subnet count", () => {
    const calc = core.calculate({ input: "172.16.10.0/23" });
    const split = core.splitNetwork(calc, { subnetCount: 2 });
    assert.equal(split.ok, true);
    assert.equal(split.targetPrefix, 24);
    assert.equal(split.rows[0].cidr, "172.16.10.0/24");
    assert.equal(split.rows[1].cidr, "172.16.11.0/24");
  });

  it("caps rendered rows and reports the full subnet count", () => {
    const calc = core.calculate({ input: "10.0.0.0/16" });
    const split = core.splitNetwork(calc, { targetPrefix: 25 });
    assert.equal(split.ok, true);
    assert.equal(split.subnetCount, 512);
    assert.equal(split.renderedCount, 256);
    assert.equal(split.rows.length, 256);
    assert.equal(split.truncated, true);
    assert.match(split.note, /512/);
    assert.equal(split.rows[0].cidr, "10.0.0.0/25");
    assert.equal(split.rows[255].cidr, "10.0.127.128/25");
  });

  it("rejects splits that are not longer than the current prefix", () => {
    const calc = core.calculate({ input: "10.0.0.0/24" });
    assert.equal(core.splitNetwork(calc, { targetPrefix: 24 }).ok, false);
    assert.equal(core.splitNetwork(calc, { targetPrefix: 16 }).ok, false);
    assert.equal(core.splitNetwork(calc, { subnetCount: 3 }).ok, false);
  });
});

describe("markdown and CSV export", () => {
  it("formats a markdown calculation summary", () => {
    const calc = core.calculate({ input: "192.168.1.50/24" });
    const md = core.markdownSummary(calc);
    assert.match(md, /## Subnet calculation — 192\.168\.1\.0\/24/);
    assert.match(md, /\*\*Network:\*\* `192\.168\.1\.0`/);
    assert.match(md, /\*\*Broadcast:\*\* `192\.168\.1\.255`/);
    assert.match(md, /254 \(256 total IPs\)/);
    assert.match(md, /RFC 1918 Private/);
    assert.match(md, /### Binary/);
  });

  it("includes the split table in markdown when a split is active", () => {
    const calc = core.calculate({ input: "10.20.30.0/24" });
    const split = core.splitNetwork(calc, { targetPrefix: 26 });
    const md = core.markdownSummary(calc, split, {
      notes: { "10.20.30.0/26": "VLAN 10 Users" },
    });
    assert.match(md, /### Split 10\.20\.30\.0\/24 into \/26/);
    assert.match(md, /\| 1 \| `10\.20\.30\.0\/26`/);
    assert.match(md, /VLAN 10 Users/);
    assert.match(md, /`10\.20\.30\.192\/26`/);
  });

  it("exports a single-subnet CSV and a split-table CSV", () => {
    const calc = core.calculate({ input: "10.0.0.0/24" });
    const single = core.csvSummary(calc);
    assert.match(single, /^Field,Value\n/);
    assert.match(single, /CIDR,10\.0\.0\.0\/24/);
    assert.match(single, /Usable Hosts,254/);

    const split = core.splitNetwork(calc, { targetPrefix: 26 });
    const csv = core.csvSummary(calc, split, {
      notes: { "10.0.0.64/26": "Voice, phones" },
    });
    const lines = csv.trim().split("\n");
    assert.equal(lines[0], "#,Subnet (CIDR),Network,Usable Range,Broadcast,Usable Hosts,VLAN / Notes");
    assert.equal(lines[1], "1,10.0.0.0/26,10.0.0.0,10.0.0.1 – 10.0.0.62,10.0.0.63,62,");
    assert.equal(lines[2], '2,10.0.0.64/26,10.0.0.64,10.0.0.65 – 10.0.0.126,10.0.0.127,62,"Voice, phones"');
  });

  it("marks /31 and /32 broadcast as N/A in exports", () => {
    const ptp = core.calculate({ input: "10.255.0.0/31" });
    assert.match(core.markdownSummary(ptp), /\*\*Broadcast:\*\* `N\/A`/);
    assert.match(core.csvSummary(ptp), /Broadcast,N\/A/);
  });
});

describe("binary view", () => {
  it("renders dotted binary and distinguishes network vs host bits", () => {
    const result = core.calculate({ input: "192.168.1.50/24" });
    assert.equal(result.binary.ip.dotted, "11000000.10101000.00000001.00110010");
    assert.equal(result.binary.mask.dotted, "11111111.11111111.11111111.00000000");
    assert.equal(result.binary.network.dotted, "11000000.10101000.00000001.00000000");
    const ipBits = result.binary.ip.bits.filter((bit) => bit.role !== "sep");
    assert.equal(ipBits.length, 32);
    assert.equal(ipBits[0].role, "network");
    assert.equal(ipBits[23].role, "network");
    assert.equal(ipBits[24].role, "host");
    assert.equal(ipBits[31].role, "host");
  });
});
