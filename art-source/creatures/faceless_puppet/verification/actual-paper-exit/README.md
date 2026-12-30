# 276 · Actual paper exit (original game, not a pose preview)

Original b742b8d4 (PR #5) isolated touch hit: two original title-import lamp/memory saves and 568 low detail. All 3 traces recorded live paper echo 1 HP to dead 0 HP; its actor was absent from the very next fixed tick, true boss 156 and player 124 unchanged. No dedicated paper character exit frame, although general hit feedback remained.

Codex a32c3838 introduced the independent 17-frame false_dissolve presentation. Repeated the same actual control flow on 844×390, 568×320 and 568 low detail. Each 56-sample trace contains 37 active exit samples over about 600 ms, frame 0 to 16, alpha .48 to .000198 then no exit; source monster dead/actor absent on that same tick. Hero 124 and true boss 156 throughout. Start/middle/late screenshots bracket real snapshot frames. Both ending routes and reload returns passed with zero errors. No gameplay state or timing modified by these read-only probes. Same gallery background and original direction; evidence demonstrates real exit and separation, not every possible lighting/overlap or human first-play. Remaining thin live silhouette at close overlap is not declared fully solved.

See trace JSON and scene-proof receipts, lossless WebP pixel hashes in images.json. Optional DOT_PUPPET_ECHO_PROOF and DOT_PUPPET_ECHO_FIXED flags on the original thread-knight e2e route.
