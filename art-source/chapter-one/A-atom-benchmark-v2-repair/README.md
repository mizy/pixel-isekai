# Atom Benchmark V2 – real defect repair
## Aila front hair registration
The newly measured left/right eye obstruction was a true assembly defect, not a subjective color issue. The source-authored expression landmarks define the paired control; the already-existing hair image is unchanged. Corrected the front binding from [-187.5, -343, 375, 366] to [-225, -327, 450, 366]; seven other runtime directions remain pixel-identical. No cast or runtime solver modifications.

- [Native eight-direction before/after sheet](preview/aila-native-eight-direction.png)
- [Native multi-action verification](preview/aila-native-eight-direction.json)
- [Benchmark before/after, negative and remaining library diagnostics](preview/aila-benchmark-comparison.json)
- Candidate score 91.51 → 95.01 (three adult bodies; batch/full), assembly 76.04 → 90.02, paired left/right obstruction 32.62% / 25.14% → 3.02% / 0%; deliberately wrong binding still 69.53% / 64.12% and hard fails.
- 336 independent native before/after frames, 147 identical non-front comparisons; every non-hair layer remained byte-equivalent by sampled transform and binding hashes.
- Whole catalogue: 163/174 candidate-eligible, up from 162. Eleven still need inspection. Formal status remains PENDING until independent standard approval; no threshold was changed.

Reproduce with `node art-source/chapter-one/A-atom-benchmark-v2-repair/check-aila.mjs`, then `pnpm benchmark atoms aila-repair full --asset=hair/dot-aila-hair --bodies=male,female,sturdy`.

## Footwear: separate the shoe, sock and pair defects
The [initial 20 exact worst native poses](preview/remaining-worst-native.png) and [four-way diagnostic](preview/footwear-four-way.png) reproduce real detached layers and distinguish individual atom defects from compatibility. Independent controls use existing candidate matched pairs, not newly approved standards.

- Shoes alone swapped into candidate standard ranger pair: **0 detached** in the tested worst pose; swapping old Dawn trousers caused 12.88%, both shoes/socks 13.45–16.51%. Matched Dawn pair remained connected. Do not incorrectly blame the footwear texture alone or silently exempt these incompatible combinations. Dawn's original special fitted binding needs its mixed-gear interface examined separately.
- Imported market perfumer socks separately caused 5.39% detached; with hunter shoes 5.53%. Tower scribe socks + Pip shoes caused 4.03% when neither isolated swap failed. Both were repaired with a 75% interpolation toward measured native shared garment binding boxes; original PNG/UV unchanged, explicit old/new boxes stored in the source importer.
- After: [same four-way actual poses](preview/footwear-four-way-after.png), both problematic mixed pairs 0% detached across eight directions. [Actual two original full female recipes](preview/zip-sock-native-female.png) preserve every non-leg transform across 256 actual before/after samples, same art. The worst tiny detached alpha in intended recipes did not increase.
- Initial library 167/178 → **171/178** with both socks and the implicated dot-forest_hunter-shoes and dot-pip-shoes now candidate-eligible. 7 remain; formal still PENDING. The native three-adult full scores for the repaired socks are 97.60 and 98.41. [Detailed reading](preview/sock-repair-benchmark.json).

## Fitted-asset mixed gear: preserve the hero and repair actual joint seam
The independent [eight-direction native before/after](preview/mixed-footwear-native-control.png) and [full native report](preview/mixed-footwear-native-control.json) prove the original fitted protagonist matched outfit remained exactly pixel-identical over 1,120 actual frames across all six supported action types and eight directions. Preserved all texture, UV and Dawn binding identifiers. Only real anchor boxes on Dawn socks/shoes and Roland socks were adjusted to the measured generic skeleton: 75% front/back, 50% side for Dawn socks; 70% Dawn shoes; 75% Roland socks.

- Three previously broken mixed-gear pair tests, 1,296 measured side seams, 274 gaps >1 normalized px → zero; worst 7/3/6px → 0; no worse observed. Additional original Roland/Bain matched outfit and two opposite Dawn shoe swaps had zero seam gaps and unchanged non-leg transforms. Actual Roland/Bain leg appearance was visually reviewed; it is not claimed pixel-identical.
- Targeted full, male/female/sturdy: all five affected assets have complete candidate grade, 91.61–99.37, no hard errors. Whole library quick (two bodies): 174/178 candidate eligible, four still need correction/calibration; generic female diagonal Dawn shoe still misses enough of the fixed ROI to require follow-up despite three-body full aggregate passing. No hidden exclusions or weakened floors. [Actual grade report](preview/mixed-footwear-benchmark.json).
- New reusable independent four-way attribution utility classifies single left/right, interaction, both, pair rescues single or contaminated/missing baseline, with actual native fixtures from this batch. Diagnostic only. [Attribution results](preview/footwear-attribution.json).

## Coat fit: shoulder, sleeve and torso physical contact
On real male, female and sturdy bodies, mage garment sleeves had actual shoulder/hand contact faults; Mira's fitted tailor geometry exposed repeated gaps on common male/sturdy bodies. The candidate fit used anchored native three-body controls, all eight directions, and then held-out walk, run, attack, cast and jump frames. Mage sleeve boxes and one diagonal torso width corrected; Mira sleeve boxes, torso width (+25% balanced variant) and existing shoulder offsets (half) calibrated. Original texture, UV, outfit slots and every unrelated layer unchanged. Original Mira outfit reviewed visually, no new physical seam gaps.

- 3,024 actual before/after frames; 6,048 paired shoulder/hand contact observations. 226 gaps greater than one normalized pixel → 0; no new gap over one pixel, all non-clothing/arm layers remain stable.
- Three adult body full candidate 97.49 Mage / 97.60 Mira; 100% required coverage and no hard errors. Whole-library quick candidate eligibility 174 → 176/178. Formal reference approval still pending.
- [Native eight-direction review](preview/coat-native-before-after.png), [detailed native seam samples](preview/coat-native-before-after.json), [before/after quantitative grades](preview/coat-fit-benchmark.json).

## Dawn sole, intentional helmet offset and final short shoe repairs
- Dawn sole fit: 48 native bone-local samples, mean uncovered sole area 15.234% → 0.443%; female diagonal far-foot 43.427% → 0. All 1,120 original fitted hero frames pixel-identical, additional nine native mixed sets preserve non-leg layers and have zero seam gaps. Native source PNG/UV unchanged. [Actual measurements](preview/dawn-sole-repair-benchmark.json).
- Roland helmet native declared hair-hiding offset is not a geometry defect. Across 3 adult bodies × 1,120 actual animation frames, raw 3.032920px intentionally registered displacement has residual < 5e-15px; injected 4px error detected 3,360/3,360. Candidate reference digest changed because intentional offset semantics changed, not approval or threshold weakening. [Native controls](preview/helmet-intent-native.json).
- Pip short shoe fixed on its real native sole, retaining source art and bottom edge. Nine actual mixed/role groups × 216 frames per state = 3,888 before/after rendered frames; 3,888 paired side seam observations, 4 gaps >1px → 0 and no post-fit seam gaps. Three body native source→pack→full targeted rerun succeeded after reconnect, all affected shoes/socks 100% covered, scores 97.83 / 92.24 / 92.55, no hard errors. [Full targeted grades](preview/pip-shoe-repair-benchmark.json), [actual control](preview/pip-shoe-native-control.json), [four-way result](preview/footwear-four-way-full-catalogue-after.json).
- These are targeted candidate proofs, not full-library acceptance or formal independent reference approval.
