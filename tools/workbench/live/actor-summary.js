export function identityCard(byId) {
  const card = document.createElement('div');
  card.className = 'actorIdentity';
  const avatar = document.createElement('canvas');
  avatar.width = avatar.height = 96;
  avatar.setAttribute('aria-hidden', 'true');
  const copy = document.createElement('div');
  const name = document.createElement('strong');
  const meta = document.createElement('small');
  copy.append(name, meta);
  card.append(avatar, copy);
  function paint() {
    const source = byId('portrait');
    if (!source || source.hidden) return;
    const g = avatar.getContext('2d');
    g.clearRect(0, 0, 96, 96);
    g.imageSmoothingEnabled = false;
    g.drawImage(source, 0, 0, 96, 96);
  }
  function sync(lib) {
    name.textContent = byId('name')?.textContent || '未选择角色';
    const mode = byId('mode')?.textContent ?? '';
    const body = byId('wardrobeBody')?.selectedOptions?.[0]?.textContent;
    meta.textContent = [body && body + '体型', mode].filter(Boolean).join(' · ');
    card.title = meta.textContent;
    paint();
    requestAnimationFrame(() => requestAnimationFrame(paint));
  }
  return { node: card, sync };
}

export function outfitSummary() {
  const node = document.createElement('div');
  node.className = 'rackSummary';
  const chips = document.createElement('div');
  chips.className = 'summaryChips';
  const restore = document.createElement('button');
  restore.type = 'button';
  restore.className = 'summaryRestore';
  restore.textContent = '整套原装';
  restore.title = '恢复整套原装搭配';
  let fit;
  restore.onclick = () => fit?.restoreOriginal();
  node.append(chips, restore);
  return {
    node,
    update(value) {
      fit = value;
      node.hidden = !fit;
      restore.disabled = !fit;
      if (!fit) return;
      chips.replaceChildren();
      const list = fit.slotList();
      const chip = (slot, text, title) => {
        const item = document.createElement('span');
        item.className = 'summaryChip';
        if (slot) item.dataset.slot = slot;
        item.textContent = text;
        item.title = title;
        chips.append(item);
      };
      if (list.every((part) => part.name === '体型默认')) chip('', fit.name + ' · 体型默认', fit.name);
      else for (const part of list) chip(part.slot, part.label + ' ' + part.name, part.label + '：' + part.name);
    },
  };
}
