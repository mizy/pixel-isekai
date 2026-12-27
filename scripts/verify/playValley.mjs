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
    returned.area==='world' && !returned.saved.region && returned.saved.quest.valleyChoice==='lamp' &&
    returned.point.x===valley.saved.player.x && returned.point.y===valley.saved.player.y,
    {area:returned.area,point:returned.point,region:returned.saved.region});
  await shot('valley-return');
}
