// Independent CSS projection for Playwright devices without a notch.
export async function tapPanel(page, box, x, y, mouse = false) {
  const scale = Math.min(box.width / 480, box.height / 270);
  const px = box.x + box.width / 2 + (x - 240) * scale;
  const py = box.y + box.height / 2 + (y - 135) * scale;
  if (mouse) await page.mouse.click(px, py);
  else await page.touchscreen.tap(px, py);
}
