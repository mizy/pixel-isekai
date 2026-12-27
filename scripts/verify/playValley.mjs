export async function playValley({ page, warps, state, press, check, shot, sleep, advanceDialogue }) {
  // Regression fixture positions the player by the portal; ordinary keyboard
  // interaction still has to open/cancel the actual confirmation UI.
  await warps(184, 141);
  const preGate = await state();
  await press('e', 350);
  let s = await state();
  check('post-epilogue portal opens the real second-page confirmation', s.mode === 'valley_gate', s.mode);
  await shot('portal-next');
  await press('Escape', 200);
  s = await state();
  check('cancel portal preserves first-page state', s.mode === 'play' && s.player.x === preGate.player.x &&
    s.player.y === preGate.player.y && s.quest.portalUsed === preGate.quest.portalUsed, s);
  await press('e', 150);
  await press('Enter', 450);
  const valley = await page.evaluate(() => {
    const g=window.__pixelIsekai.game;
    return {area:g.activeSceneId(),clock:[g.day,g.hours,g.tide.timeLeft],
      saved:g.slots.readSlot(g.activeSlot), point:{x:g.player.x,y:g.player.y}};
  });
  check('real portal commit updates scene and v8 persisted local coordinates',
    valley.area==='faded-valley' && valley.saved.region?.id==='faded-valley' &&
    valley.saved.region.x===valley.point.x && valley.saved.region.y===valley.point.y &&
    Math.round(valley.saved.player.x)===preGate.player.x && Math.round(valley.saved.player.y)===preGate.player.y,
    {area:valley.area,region:valley.saved.region,point:valley.point});
  await shot('valley-entry');
  await sleep(300);
  const still = await page.evaluate(() => {
    const g=window.__pixelIsekai.game;return [g.day,g.hours,g.tide.timeLeft];
  });
  check('first-page clock and night tide freeze in second-page exploration', JSON.stringify(still)===JSON.stringify(valley.clock),still);
  // Fixture positions at the north bridge head, then ordinary E changes the
  // actual map. Independent ordinary walk-through verifies the crossing.
  await warps(42,49);
  const bridgeBefore=await page.evaluate(()=>{
    const g=window.__pixelIsekai.game;
    return {solid:g.activeCollision().isSolidAt(47*16+8,49*16+8),point:[g.player.x,g.player.y],
      ink:g.items.ink,generation:g.sceneGeneration()};
  });
  check('unpainted north bridge actually blocks water crossing',bridgeBefore.solid,bridgeBefore);
  await shot('valley-bridge-before');
  await press('e',350);
  const repaired=await page.evaluate(()=>{
    const g=window.__pixelIsekai.game;
    return {solid:g.activeCollision().isSolidAt(47*16+8,49*16+8),point:[g.player.x,g.player.y],
      ink:g.items.ink,generation:g.sceneGeneration(),saved:g.slots.readSlot(g.activeSlot)};
  });
  check('painting the bridge commits geometry and v8 mark without a new scene or ink cost',
    !repaired.solid && repaired.saved.pages.includes('valley_bridge') && repaired.ink===bridgeBefore.ink &&
    repaired.generation===bridgeBefore.generation && JSON.stringify(repaired.point)===JSON.stringify(bridgeBefore.point),
    {solid:repaired.solid,ink:repaired.ink,point:repaired.point});
  await shot('valley-bridge-after');
  // Production regression uses fixture positioning to isolate choice UI;
  // independent ordinary gameplay supplies the long southern-route evidence.
  await warps(78,33);
  await press('e',250);
  let choice=await state();
  check('ferryman actual choice modal is reachable in second region',choice.mode==='valley_choice',choice.mode);
  await shot('valley-choice');
  await press('Escape',200);
  choice=await state();
  check('cancel ferryman does not commit a valley outcome',choice.mode==='play' && !choice.quest.valleyChoice,choice.quest);
  await press('e',250);
  await press('1',400);
  choice=await state();
  const result=await page.evaluate(()=>{
    const g=window.__pixelIsekai.game;return g.slots.readSlot(g.activeSlot);
  });
  check('ferryman lamp decision persists before result dialogue',
    choice.mode==='dialogue' && choice.quest.valleyChoice==='lamp' && result.quest.valleyChoice==='lamp' &&
    result.items.ink===valley.saved.items.ink && result.region?.id==='faded-valley',
    {mode:choice.mode,outcome:result.quest.valleyChoice,ink:result.items.ink});
  await advanceDialogue(10,130);
  await shot('valley-lamp-restored');
  // Exact-build settlement regression isolates the combat command at the
  // optional guard. Separate real-keyboard play supplies combat/retreat proof.
  const encounter=await page.evaluate(()=>{
    const g=window.__pixelIsekai.game;
    const m=g.activeMonsters()[0];
    return {count:g.activeMonsters().length,elite:!!m?.elite,hp:m?.hp,items:{...g.items},quest:{...g.quest}};
  });
  check('optional north guard is enrolled in the valley rather than the main world',
    encounter.count===1 && encounter.elite && encounter.hp===42,encounter);
  await warps(37,49);
  const killed=await page.evaluate(()=>{
    const g=window.__pixelIsekai.game,m=g.activeMonsters()[0];
    const damage=g.damageMonster(m,100,'sword');
    return {damage,dead:m.dead};
  });
  await sleep(250);
  const guardsave=await page.evaluate(()=>{
    const g=window.__pixelIsekai.game;return g.slots.readSlot(g.activeSlot);
  });
  check('optional guard pays and persists one local reward without first-page quest changes',
    killed.dead&&guardsave.pages.includes('valley_guard_defeated')&&
    guardsave.items.ink===encounter.items.ink+2&&guardsave.items.coin===encounter.items.coin+5&&
    JSON.stringify(guardsave.quest)===JSON.stringify(encounter.quest),
    {killed,ink:guardsave.items.ink,coin:guardsave.items.coin,quest:guardsave.quest});
  await warps(15,63);
  await page.keyboard.down('Shift');await page.keyboard.down('a');
  await sleep(850);
  await page.keyboard.up('a');await page.keyboard.up('Shift');
  await press('e', 400);
  const returned = await page.evaluate(() => {
    const g=window.__pixelIsekai.game;
    return {area:g.activeSceneId(),saved:g.slots.readSlot(g.activeSlot),point:{x:g.player.x,y:g.player.y}};
  });
  check('walking to return gate restores first-page coordinates and clears persisted region',
    returned.area==='world' && !returned.saved.region && returned.saved.quest.valleyChoice==='lamp' && returned.saved.pages.includes('valley_bridge') && returned.saved.pages.includes('valley_guard_defeated') &&
    returned.point.x===valley.saved.player.x && returned.point.y===valley.saved.player.y,
    {area:returned.area,point:returned.point,region:returned.saved.region});
  await shot('valley-return');
}
