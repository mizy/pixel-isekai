// Front-only study. Timing and silhouettes from dawn-hero row 0 and resident 2 row 0.
// No runtime animation dependencies.

import { command, frontPerson, checkFrontWalk } from "mz-animate";
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
mkdirSync(".verify", { recursive: true });
const dest = mkdtempSync(resolve(".verify/front-step-"));
console.log(dest);
for (const actor of ["hero", "mira"]) {
  const m = actor === "mira",
    root = resolve("art-source/hd-pair/front-walk-v5", actor);
  const layout = JSON.parse(readFileSync(root + "/layout.json"));
  const out = dest + "/" + actor,
    project = out + "/edit";
  mkdirSync(out);
  const input = frontPerson({
    layout,
    license: "Pixel Isekai approved front-01",
    center: m ? 1078 : 459,
    details: m
      ? [
          {
            at: [0.13, 0.84],
            radius: [0.23, 0.29],
            travel: [14, 11],
            lag: 0.76,
          },
          {
            at: [0.88, 0.84],
            radius: [0.22, 0.3],
            travel: [13, 12],
            lag: 0.92,
          },
          {
            at: [0.24, 0.07],
            radius: [0.15, 0.34],
            travel: [13, 6],
            lag: 0.63,
          },
          {
            at: [0.045, 0.26],
            radius: [0.14, 0.19],
            travel: [6, 9],
            lag: 0.73,
          },
        ]
      : [
          {
            at: [0.065, 0.45],
            radius: [0.26, 0.34],
            travel: [10, 11],
            lag: 0.65,
          },
          {
            at: [0.93, 0.51],
            radius: [0.22, 0.36],
            travel: [9, 10],
            lag: 0.79,
          },
          { at: [0.27, 0.14], radius: [0.29, 0.2], travel: [9, 8], lag: 0.54 },
          { at: [0.61, 0.05], radius: [0.23, 0.26], travel: [7, 7], lag: 0.47 },
          {
            at: [0.51, 0.74],
            radius: [0.083, 0.21],
            travel: [4, 3],
            lag: 0.48,
          },
        ],
    gait: m
      ? { sway: 10, bounce: 4.7, depth: 13, lift: 27, inset: 5, reach: 20 }
      : { sway: 11, bounce: 5.5 },
  });

  writeFileSync(out + "/input.json", JSON.stringify(input));
  for (const [op, args] of [
    ["new", { input, root }],
    ["bind", { base: 1 }],
    ["inspect", {}],
    ["validate", {revision:2}],
    ["export", { revision: 2, format: "atlas", out: out + "/atlas" }],
  ]) {
    const result = await command(op, { project, ...args });
    if (!result.ok) throw Error(JSON.stringify(result).slice(0, 600));
    if(op==="inspect"){
      const report=checkFrontWalk(result.data)
      writeFileSync(out+"/walk-check.json",JSON.stringify(report))
      assert(report.ok,JSON.stringify(report.issues.slice(0,3)))
    }
  }
}
