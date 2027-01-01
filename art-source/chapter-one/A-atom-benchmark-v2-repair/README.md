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
