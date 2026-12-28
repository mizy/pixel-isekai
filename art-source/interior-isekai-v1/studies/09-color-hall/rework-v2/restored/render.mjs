import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderStudy } from '../../../rework-layout-render.mjs';
await renderStudy(path.dirname(fileURLToPath(import.meta.url)));
