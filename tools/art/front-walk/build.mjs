// Front-only study. Timing and silhouettes from dawn-hero row 0.
// No runtime animation dependencies.

import { command, frontPerson, checkFrontWalk } from "mz-animate";
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
mkdirSync(".verify", { recursive: true });
const dest = mkdtempSync(resolve(".verify/front-step-"));
console.log(dest);
for (const actor of ["hero"]) {
  const root = resolve("art-source/characters/front-walk-v5", actor);
  const layout = JSON.parse(readFileSync(root + "/layout.json"));
  const out = dest + "/" + actor,
    project = out + "/edit";
  mkdirSync(out);
  const input = frontPerson({
    layout,
    license: "Pixel Isekai approved front-01",
    center: 459,
    details: [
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
    gait: { sway: 11, bounce: 5.5 },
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
