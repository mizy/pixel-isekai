# Cold title, actual control and warm offline: 28 → 33 native rigs
**Comparison:** archive-only production builds of ba083e504fe8612a9939de527924b7fcac2ba191 (28 registered native rigs in the previous main) versus 41edc5f3ebdba2a158c14b5a6e02a598816330b6 (33 plus three material improvements). Each assembled with its exact source, same local installed dependencies, BASE_PATH=/pixel-isekai/ and full production Vite build. Three interleaved fresh browser contexts per version, 568×320 responsive Chrome, local preview with compression, actual title/slot/prologue controls, actual touch move, then wait for SW to take control and reload with browser offline before actual continue and move. No debug game mutations. Local Mac only; small sample, scheduling/build conditions not controlled as a phone benchmark. Title and first control are different measures; intentional prologue delays and app timing variation dominate title-to-first-control. Resource timing counts initial navigation up to ready; later service-worker precache is not part of this cold measurement.

| Measurement | ba083 | 41ed |
| --- | ---: | ---: |
| Initial transfer, bytes | 18,579,216 | 19,221,884 |
| Monster JS transfer including headers | 212,083 | 309,162 |
| Monster JS decoded | 1,784,992 | 2,888,139 |
| All JS transfer | 866,279 | 963,576 |
| Median title-ready ms | 947 | 846 |
| Median warm offline title-ready ms | 473 | 485 |
| Median actual cold touch feedback ms | 107 | 106 |
| Median actual warm touch feedback ms | 105 | 106 |
| Warm offline network transfer | 0, 0, 0 | 0, 0, 0 |
| Errors | 0 | 0 |

Actual title-ready samples old 1032,854,947 ms new 842,846,859 ms. Offline title old 457,1005,473 new 468,485,919 ms; wide variation means no reliable timing advantage or regression. Cold title to controllable game (includes deliberate player steps/prologue delay) medians 9092/9063ms. Initial transfer grew 642,668 bytes (+3.46%); compressed monster JS grew 97,079 bytes, decoded grows ~1.10 MB. This is not evidence of worse local startup or real-device frame rate; potential startup cost on bandwidth-constrained Android should be measured before system-level optimization. Initial transfer mostly art, so investigate deferring uncached chapter assets, not speculative rig ID deletion or a renderer rewrite.

Raw six runs: `results.json`. Reproduce with `tests/e2e/dot-startup-paired.mjs`: build both isolated Git archives using the same node_modules and explicit base path, then invoke with both roots and an output JSON. Use only local own builds. The actual user save and main directory are untouched.
