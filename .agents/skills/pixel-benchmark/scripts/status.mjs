// Opening a new session must work even if gameplay is mid-edit and cannot compile.
import {existsSync,readFileSync} from 'node:fs';
import {rulesDigest} from '../../../../scripts/simulation/evidence.mjs';
import {dashboard} from './dashboard.mjs';

const file='benchmarks/snapshot.json';
const entries=existsSync(file)?JSON.parse(readFileSync(file,'utf8')).rows:[];
await dashboard(entries,['status'],rulesDigest());
