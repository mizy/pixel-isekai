// Follow the actual Rollup graph, including lazy imports and Vite's CSS/assets.
// Workers can be emitted as standalone assets. Keep them unless studio-only.
function reachable(bundle, root) {
  const files = new Set();
  function visit(file) {
    if (files.has(file)) return;
    files.add(file);
    const chunk = bundle[file];
    if (chunk?.type !== 'chunk') return;
    for (const dep of [...chunk.imports, ...chunk.dynamicImports, ...chunk.referencedFiles]) visit(dep);
    for (const dep of chunk.viteMetadata?.importedCss ?? []) visit(dep);
    for (const dep of chunk.viteMetadata?.importedAssets ?? []) visit(dep);
  }
  visit(root.fileName);
  return files;
}

/** @param {import('vite').Rollup.OutputBundle} bundle */
export function gameFiles(bundle) {
  const entries = Object.values(bundle).filter((chunk) => chunk.type === 'chunk' && chunk.isEntry);
  const studio = entries.find((entry) => entry.name === 'studio');
  if (!studio) return Object.keys(bundle);
  const game = entries.find((entry) => entry.name === 'game');
  if (!game) throw Error('Missing game entry in the release bundle');
  const player = reachable(bundle, game);
  const editor = reachable(bundle, studio);
  return Object.keys(bundle).filter(
    (file) => !file.startsWith('tools/skeleton/studio/') && (!editor.has(file) || player.has(file)),
  );
}
