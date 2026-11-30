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
