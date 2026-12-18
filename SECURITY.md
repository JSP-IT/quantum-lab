# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Report them privately through GitHub's
[private vulnerability reporting](https://github.com/JSP-IT/quantum-lab/security/advisories/new) for this
repository. Include the affected version, a description and, if possible, steps to reproduce.

We aim to acknowledge reports within 5 business days and will agree on a fix and disclosure timeline with you.

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |

## Scope

Of particular interest: cross-site scripting through circuit names or imported files; imported files that make the
application hang, use excessive memory or crash the browser tab; anything that makes the WebAssembly module or the
worker do something other than compute; and anything that sends data off the device.

## How the application handles your data

- **No server, no accounts, no external services.** The application is a static web page. Circuits, preferences and
  the circuit being edited are stored only in the browser (IndexedDB and localStorage) on the user's device. The
  application makes no network requests apart from loading its own files; there is no telemetry and no analytics.
- **Simulation:** the simulator is a WebAssembly module with **no imports**: it cannot reach the page, the network or
  any browser API, only compute. It runs in a dedicated Web Worker with its memory capped at 128 MiB, and the number
  of qubits, steps, operations and shots is limited (see [docs/numerical-limitations.md](docs/numerical-limitations.md)).
  Cancelling ends the worker.
- **Offline copy:** a service worker stores the application's own files (not your data) in the browser's cache, so
  that the application opens without a network connection. It only handles requests to the site itself.
- **Output:** all text is rendered through React, which escapes it; the circuit, bars and phase dials are SVG drawn by
  the application. ESLint refuses raw HTML, `eval` and `new Function` in the source. A strict Content-Security-Policy
  (in [nginx.conf](nginx.conf), the Docker image and the preview server) allows scripts, styles, workers and the
  manifest only from the site itself, no inline scripts or styles, no plugins, no framing and no form submissions.
  Its only relaxation is `'wasm-unsafe-eval'`, which lets the worker compile the simulator's WebAssembly module and
  does not allow `eval` of JavaScript.
- **Import:** files are limited to 1 MiB and 200 circuits, parsed with `JSON.parse` only and validated completely
  before anything is stored: the format and its version, types, lengths, ranges, the gate whitelist, the qubit limit,
  the number of operations and the rules of a valid circuit. Control characters are removed from names, unknown
  fields are dropped, and nothing in a file is ever executed. Import is all or nothing, in one IndexedDB transaction,
  and never overwrites a saved circuit. See [docs/circuit-format.md](docs/circuit-format.md).

## Deployment recommendations

- Serve the application over HTTPS with the headers from [nginx.conf](nginx.conf), in particular the
  Content-Security-Policy.
- Do not add analytics or other third-party scripts: they would be able to read the circuits in the browser.
- Browser data is not encrypted by the application. On shared computers, use a separate browser profile.

## Known limitations

- Data lives in one browser on one device. Clearing site data deletes it; export circuits to keep a copy.
- Exported files are plain JSON and are not encrypted.
- The pseudo-random number generator used for sampling (xoshiro256**) is not cryptographic. It is meant for
  reproducible simulations, never for secrets.
