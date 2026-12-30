import {readFileSync} from 'node:fs';
import {rulesDigest} from '../../../../scripts/simulation/evidence.mjs';
import {dashboard} from './dashboard.mjs';
const base=JSON.parse(readFileSync('benchmarks/baselines/accepted.json'));
await dashboard(base.rows,['accept',...process.argv.slice(2)],rulesDigest());
