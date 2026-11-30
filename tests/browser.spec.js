const { test, expect } = require('@playwright/test');

async function startWorld(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#bNew')).toBeVisible();
  await page.locator('#bNew').click();
  await expect(page.locator('#hud')).not.toHaveClass(/hidden/, { timeout: 60000 });
  await expect(page.locator('#gl')).toBeVisible();
  return errors;
}

test('Desktop: world starts, HUD renders and pause/resume works', async ({ page }) => {
  const errors = await startWorld(page);
  await expect(page.locator('#hot')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).not.toHaveClass(/hidden/);
  await page.locator('#bRes').click();
  await expect(page.locator('#pause')).toHaveClass(/hidden/);
  expect(errors).toEqual([]);
});

test('Mobile: touch HUD is visible and touch buttons respond', async ({ page }) => {
  const errors = await startWorld(page);
  await expect(page.locator('#touchControls')).toBeVisible();
  await expect(page.locator('#movePad')).toBeVisible();
  await expect(page.locator('#lookPad')).toBeVisible();
  await expect(page.locator('#touchJump')).toBeVisible();
  await expect(page.locator('#touchAttack')).toBeVisible();
  const display = await page.locator('#touchControls').evaluate(el => getComputedStyle(el).display);
  expect(display).toBe('block');
  await page.locator('#touchPause').click();
  await expect(page.locator('#pause')).not.toHaveClass(/hidden/);
  await page.locator('#bRes').click();
  await expect(page.locator('#pause')).toHaveClass(/hidden/);
  expect(errors).toEqual([]);
});

test('Double click does not trigger browser zoom', async ({ page }) => {
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.DEV);
  const result = await page.evaluate(() => {
    const event = new MouseEvent('dblclick', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    return {
      prevented: event.defaultPrevented,
      touchAction: getComputedStyle(document.documentElement).touchAction
    };
  });
  expect(result.prevented).toBe(true);
  expect(result.touchAction).toBe('manipulation');
});

test('Multiplayer save stores and restores the local player profile', async ({ page }) => {
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window.DEV && window.DEV.DB && window.DEV.DB.db && window.VoxelCraftSave));
  const result = await page.evaluate(async () => {
    window.VoxelCraftMultiplayer = { role: 'guest' };
    DEV.inv[0] = { id: 104, n: 1, d: 60, e: 0 };
    DEV.P.x = 37.5; DEV.P.y = 28; DEV.P.z = -12.5;
    DEV.G.xp = 42; DEV.G.sp = 3;
    const saved = await DEV.saveGame(true);
    const record = await DEV.DB.get('mp-player-profile');
    const profile = record ? await DEV.unpack(record) : null;
    DEV.inv[0] = null; DEV.P.x = 0; DEV.P.y = 40; DEV.P.z = 0; DEV.G.xp = 0; DEV.G.sp = 0;
    const restored = profile ? VoxelCraftSave.restoreMultiplayerProfile(profile) : false;
    return {
      saved, stored: !!record, restored,
      item: DEV.inv[0] && DEV.inv[0].id,
      x: DEV.P.x, z: DEV.P.z, xp: DEV.G.xp, sp: DEV.G.sp
    };
  });
  expect(result.saved).toBe(true);
  expect(result.stored).toBe(true);
  expect(result.restored).toBe(true);
  expect(result.item).toBe(104);
  expect(result.x).toBe(37.5);
  expect(result.z).toBe(-12.5);
  expect(result.xp).toBe(42);
  expect(result.sp).toBe(3);
});
