// Only Studio labels and stable references. Textures, transforms and routes belong to the game.
export function publishedCatalog(rows) {
  const items = [];
  const categories = { actor: '角色动作', skill: '技能演出', scene: '第一章场景', quest: '第一章支线' };
  for (const { preview, ...row } of rows) {
    const { kind } = preview;
    if (['weapon', 'garment', 'creature'].includes(kind)) continue;
    const ref = { kind };
    if (kind === 'project') ref.key = row.run.split('/')[1] + '-' + row.value;
    else if (kind === 'portrait') ref.key = row.run.includes('expressions') ? row.version : row.value;
    else if (kind !== 'quest') throw Error('缺正式预览适配 ' + row.run);
    items.push({ ...row, category: categories[row.id] ?? row.category, preview: ref, registered: true });
  }
  return { sources: rows.map(r => r.run), items };
}

// Rebuilding the game must never register an unreviewed Studio candidate.
export function releaseRows(items,sources){
  const rows=new Map(items.map(row=>[row.run,row]));
  if(new Set(sources).size!==sources.length||!sources.length)throw Error('正式清单为空或包含重复项');
  return sources.map(key=>{
    if(!rows.has(key))throw Error('缺少正式源工程 '+key);
    return rows.get(key);
  });
}
