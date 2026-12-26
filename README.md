# Subnet & CIDR Calculator

Browser-only IPv4 subnet calculator. Enter CIDR notation or an address plus a dotted-decimal mask, inspect network details and binary bits, then split a block into equal child subnets for VLAN planning.

Live site: [https://error404loop.com/subnet-calculator/](https://error404loop.com/subnet-calculator/)

## Features

- CIDR input (`10.20.30.15/24`) or IPv4 address + subnet mask (`10.20.30.15` + `255.255.255.0`)
- Prefix slider from `/0` to `/32` and sample preset chips
- Network, broadcast, usable host range, mask, wildcard, host counts, and IP scope
- RFC 1918, CGNAT, loopback, link-local, multicast, TEST-NET, reserved, and public classification
- `/31` RFC 3021 point-to-point and `/32` single-host handling
- Binary view with network vs host bits
- Subnet splitter with a 256-row render cap
- Copy Markdown and Copy CSV for tickets and docs
- Inline validation for invalid IPs, non-contiguous masks, and out-of-range prefixes

All math runs locally in the browser. There is no backend and no external JavaScript dependency.

## Run locally

No build step. Serve the folder with any static file server:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

## Tests

Core IPv4 math, mask parsing, scope classification, splitting, and export formatting live in `js/core.js` and run in Node:

```bash
node --test
```

## GitHub Pages

This repository is plain HTML, CSS, and JavaScript. GitHub Pages can serve it from `main` / root. `.nojekyll` is included so Pages serves the files as-is.

If the user site is `error404loop.com`, the project site is published at `https://error404loop.com/subnet-calculator/`.

## License

MIT. See [LICENSE](LICENSE). Copyright (c) 2026 Ryan Becker.
