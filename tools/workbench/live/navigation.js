export function navigation(id, offline, catalog) {
  const nav = document.querySelector('nav');
  const factories = offline
    ? catalog.filter((f) => window.studioFiles['/history'].some((r) => r.id === f.id))
    : catalog;
  function link(parent, href, text) {
    const a = document.createElement('a');
    a.href = offline ? '#' + href.slice(1) : href;
    a.textContent = text;
    parent.append(a);
    return a;
  }
  for (const f of factories) link(nav, '/' + f.id, f.label).setAttribute('aria-current', String(id === f.id));
  const soundPage = ['audio', 'bgm', 'sfx'].includes(id);
  if (!offline) link(nav, '/life', '智能 AI').setAttribute('aria-current', String(id === 'life'));
  if (!offline) link(nav, '/quality', '质量检测').setAttribute('aria-current', String(id === 'quality'));
  if (!offline) link(nav, '/audio', '声音').setAttribute('aria-current', String(soundPage));
  if (!offline) link(nav, '/cinema', '演出').setAttribute('aria-current', String(id === 'cinema'));
  if (!offline)
    link(nav, '/review#opening', '剧情验收').setAttribute('aria-current', String(id === 'review'));
  nav.querySelector('[aria-current=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  return { factories, link, soundPage };
}
