import { constants } from 'node:fs';
import { lstat, mkdir, open, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, extname, join, relative, sep } from 'node:path';
import { applyCommands, createProject, describeCommands, validateProject } from './project.mjs';

const usage = {
  new: ['project.json'],
  inspect: ['project.json'],
  validate: ['project.json'],
  schema: [],
  apply: ['project.json', 'ops.json', 'result.json'],
  kit: ['project.json', 'newDir'],
  pack: ['project.json', 'newDir'],
  bind: ['project.json', 'parts.png', 'result.json'],
  export: ['project.json', 'clipId', 'newDir'],
};

function check(condition, message, code = 'INVALID_INPUT') {
  if (!condition) throw Object.assign(new Error(message), { code });
}

async function readJson(path) {
  check((await lstat(path)).isFile(), `Expected regular JSON file: ${path}`);
  const text = await readFile(path, 'utf8');
  try {
    return JSON.parse(text);
  } catch (error) {
    check(false, `${path}: ${error.message}`, 'INVALID_JSON');
  }
}

async function save(path, project) {
  validateProject(project);
  await writeFile(path, JSON.stringify(project, null, 2) + '\n', { flag: 'wx' });
  return { path, name: project.name };
}

async function localImage(root, path) {
  const parts = path.split('/');
  const safe = !/[\\:\x00-\x1f]/.test(path) && parts.every((p) => p && p !== '..');
  const ext = extname(path).toLowerCase();
  check(safe && ['.png', '.webp'].includes(ext), 'Expected project-relative PNG/WebP path');
  let file = root;
  for (const part of parts) {
    file = join(file, part);
    check(!(await lstat(file)).isSymbolicLink(), 'Symbolic links are forbidden');
  }
  const target = await realpath(file);
  check(relative(root, target).split(sep)[0] !== '..', 'Image outside project');
  const handle = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    check(stat.isFile() && stat.size <= 1024 * 1024, 'Expected regular image up to 1 MiB');
    const bytes = await handle.readFile();
    const valid =
      ext === '.png'
        ? bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        : bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP';
    check(valid, 'Image signature does not match extension');
    return `data:image/${ext.slice(1)};base64,${bytes.toString('base64')}`;
  } finally {
    await handle.close();
  }
}

async function loadOps(projectPath, opsPath) {
  const ops = await readJson(opsPath);
  check(Array.isArray(ops), 'Expected a JSON array of operations');
  const root = await realpath(dirname(projectPath));
  for (const [index, op] of ops.entries()) {
    if (typeof op?.image !== 'string' || op.image.startsWith('data:')) continue;
    try {
      op.image = await localImage(root, op.image);
    } catch (error) {
      throw new Error(`ops[${index}].image: ${error.message}`, { cause: error });
    }
  }
  return ops;
}

async function exportFiles(project, clipId, directory, mode) {
  check(
    mode === 'kit' || mode === 'pack' || project.clips.some((clip) => clip.id === clipId),
    `Unknown clip: ${clipId}`,
  );
  const existing = await lstat(directory).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  check(!existing, `Output already exists: ${directory}`, 'EEXIST');
  const { renderFiles } = await import('./headless.mjs');
  const { files } = await renderFiles(project, clipId, mode);
  check(Array.isArray(files) && files.length, 'Empty export');
  const names = new Set();
  for (const { name, base64 } of files) {
    check(
      typeof name === 'string' && /^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*\.(png|json|txt)$/u.test(name),
      `Invalid export filename: ${name}`,
    );
    const key = name.normalize().toLowerCase();
    check(!names.has(key), `Duplicate export filename: ${name}`);
    names.add(key);
    check(
      typeof base64 === 'string' && base64 && Buffer.from(base64, 'base64').toString('base64') === base64,
      `Invalid export data: ${name}`,
    );
  }
  await mkdir(directory);
  for (const { name, base64 } of files) {
    await writeFile(join(directory, name), base64, { encoding: 'base64', flag: 'wx' });
  }
  return { directory, clipId, files: files.map((file) => file.name) };
}

async function run(command, args) {
  check(
    Object.hasOwn(usage, command) && args.length === usage[command].length && args.every(Boolean),
    'Expected one of the listed commands with exact arguments',
    'USAGE',
  );
  const [path, second, output] = args;
  if (command === 'schema') {
    return {
      ...describeCommands(),
      usage,
      localImage: 'image accepts a PNG/WebP path relative to project.json (<= 1 MiB, no .. or symlinks).',
      outputs: 'Use new files and a new export directory. Existing outputs are never overwritten.',
    };
  }
  if (command === 'new') return save(path, createProject());
  const project = validateProject(await readJson(path));
  if (command === 'validate') return { valid: true, path };
  if (command === 'inspect') {
    const bones = project.bones.map(({ image, ...bone }) => ({ ...bone, hasImage: Boolean(image) }));
    return { ...project, bones };
  }
  if (command === 'apply') return save(output, applyCommands(project, await loadOps(path, second)));
  if (command === 'kit' || command === 'pack') return exportFiles(project, null, second, command);
  if (command === 'bind') {
    const { renderFiles } = await import('./headless.mjs');
    const image = await localImage(await realpath(dirname(path)), second);
    return save(output, await renderFiles(project, null, command, image));
  }
  return exportFiles(project, second, output);
}

const [command = '', ...args] = process.argv.slice(2);
try {
  const result = await run(command, args);
  console.log(JSON.stringify({ ok: true, command, ...result }));
} catch (error) {
  const code = error.code ?? error.cause?.code ?? 'INVALID_INPUT';
  console.error(
    JSON.stringify({
      ok: false,
      command,
      error: { code, message: error.message },
      ...(code === 'USAGE' && { usage }),
    }),
  );
  process.exitCode = 1;
}
