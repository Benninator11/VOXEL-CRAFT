const { test, expect } = require('@playwright/test');

async function startWorld(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window.DEV && DEV.DB && DEV.DB.db));
  await expect(page.locator('#bCont')).toBeDisabled();
  await expect(page.locator('#bNew')).toBeVisible();
  await expect(page.locator('#bNew')).toBeEnabled();
  await page.locator('#bNew').click();
  await expect(page.locator('#hud')).not.toHaveClass(/hidden/, { timeout: 60000 });
  await expect(page.locator('#gl')).toBeVisible();
  await page.waitForFunction(() => [...DEV.chunks.values()].some(chunk => chunk.mesh), { timeout: 60000 });
  return errors;
}

test('Desktop: world starts, WebGL renders and pause/resume works', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop run only.');
  const errors = await startWorld(page);
  await expect(page.locator('#hot')).toBeVisible();
  const graphics = await page.evaluate(() => {
    const canvas = document.getElementById('gl');
    const gl = canvas.getContext('webgl');
    const touch = (navigator.maxTouchPoints || 0) > 0 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const expectedTileSize = touch ? 128 : 256;
    const meshedChunks = typeof DEV !== 'undefined' ? [...DEV.chunks.values()].filter(chunk => chunk.mesh).length : 0;
    return {
      webgl: !!gl, version: gl && gl.getParameter(gl.VERSION),
      atlas: typeof atlas !== 'undefined' ? [atlas.width, atlas.height] : null,
      tileSize: typeof TS !== 'undefined' ? TS : null,
      expectedTileSize, meshedChunks,
      shaderLinked: !!(gl && gl.getParameter(gl.CURRENT_PROGRAM) && gl.getProgramParameter(gl.getParameter(gl.CURRENT_PROGRAM), gl.LINK_STATUS)),
      error: gl && gl.getError()
    };
  });
  expect(graphics.webgl).toBe(true);
  expect(graphics.atlas).toEqual([graphics.expectedTileSize * 16, graphics.expectedTileSize * 16]);
  expect(graphics.tileSize).toBe(graphics.expectedTileSize);
  expect(graphics.shaderLinked).toBe(true);
  expect(graphics.error).toBe(0);
  expect(graphics.meshedChunks).toBeGreaterThan(0);
  await page.evaluate(() => { DEV.set('paused'); document.getElementById('pause').classList.remove('hidden'); });
  await expect(page.locator('#pause')).not.toHaveClass(/hidden/);
  await page.locator('#bRes').evaluate(el => el.click());
  await expect(page.locator('#pause')).toHaveClass(/hidden/);
  expect(errors).toEqual([]);
});

test('Mobile: touch HUD is visible and touch buttons respond', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile run only.');
  const errors = await startWorld(page);
  await expect(page.locator('#touchControls')).toBeVisible();
  await expect(page.locator('#movePad')).toBeVisible();
  await expect(page.locator('#lookPad')).toBeVisible();
  await expect(page.locator('#touchJump')).toBeVisible();
  await expect(page.locator('#touchDive')).toBeVisible();
  await expect(page.locator('#touchAttack')).toBeVisible();
  await page.locator('#touchDive').dispatchEvent('pointerdown', { pointerId: 7, bubbles: true });
  await expect.poll(() => page.evaluate(() => DEV.keys.sneak)).toBe(true);
  await page.locator('#touchDive').dispatchEvent('pointerup', { pointerId: 7, bubbles: true });
  await expect.poll(() => page.evaluate(() => DEV.keys.sneak)).toBe(false);
  // Recheck the tablet-landscape geometry that previously stretched the HUD to the bottom.
  await page.setViewportSize({ width: 1194, height: 834 });
  const bars = await page.locator('#bars').boundingBox();
  expect(bars.height).toBeLessThanOrEqual(15);
  expect(bars.y).toBeLessThan(40);
  const barCSS = await page.locator('#bars').evaluate(el => ({bottom:getComputedStyle(el).bottom,height:getComputedStyle(el).height}));
  expect(barCSS.bottom).toBe('auto');
  expect(barCSS.height).toBe('13px');
  expect(await page.locator('#dimensionBtn').count()).toBe(0);
  const display = await page.locator('#touchControls').evaluate(el => getComputedStyle(el).display);
  expect(display).toBe('block');
  await page.locator('#touchPause').click();
  await expect(page.locator('#pause')).not.toHaveClass(/hidden/);
  await page.locator('#bRes').evaluate(el => el.click());
  await expect(page.locator('#pause')).toHaveClass(/hidden/);
  expect(errors).toEqual([]);
});


test('Chunk streaming fills and meshes the nearby spawn area', async ({ page }) => {
  await startWorld(page);
  const result = await page.evaluate(async () => {
    const p = DEV.P, cx = Math.floor(p.x / 16), cz = Math.floor(p.z / 16);
    for (let i = 0; i < 180; i++) {
      DEV.streamChunks(p.x, p.z, 3, 6.5);
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    const loaded = [...DEV.chunks.values()];
    const hasChunk = (x, z) => loaded.some(c => c.cx === x && c.cz === z);
    const cardinal = [[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dz]) => hasChunk(cx + dx, cz + dz)).length;
    const centre = loaded.find(c => c.cx === cx && c.cz === cz);
    const nearbyMeshed = loaded.filter(c => {
      const dx = c.cx - cx, dz = c.cz - cz;
      return dx * dx + dz * dz <= 4 && !!c.mesh;
    }).length;
    return { cardinal, centreMeshed: !!(centre && centre.mesh), nearbyMeshed, loading: DEV.chunkLoading() };
  });
  expect(result.cardinal).toBe(4);
  expect(result.centreMeshed).toBe(true);
  expect(result.nearbyMeshed).toBeGreaterThanOrEqual(5);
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

test('Multiplayer save stores and restores the local player profile', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-chromium', 'Profile storage is covered in the desktop suite; mobile coverage focuses on touch controls and survival mechanics.');
  await page.goto('/?test', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window.DEV && window.DEV.DB && window.DEV.DB.db && window.VoxelCraftSave));
  const result = await page.evaluate(async () => {
    window.VoxelCraftMultiplayer = { role: 'guest', clientId: 'profile-test-client', publishProfile() {} };
    DEV.inv[0] = { id: 104, n: 1, d: 60, e: 0 };
    DEV.P.x = 37.5; DEV.P.y = 28; DEV.P.z = -12.5;
    DEV.G.xp = 42; DEV.G.sp = 3;
    const saved = await DEV.saveGame(true);
    const profile = await VoxelCraftSave.loadMultiplayerProfile(1234, 'profile-test-client');
    DEV.inv[0] = null; DEV.P.x = 0; DEV.P.y = 40; DEV.P.z = 0; DEV.G.xp = 0; DEV.G.sp = 0;
    const restored = profile ? VoxelCraftSave.restoreMultiplayerProfile(profile) : false;
    return {
      saved, stored: !!profile, restored,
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

test('Desktop does not show mobile touch controls', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium');
  await page.goto('/?test');
  await expect(page.locator('#touchControls')).toBeHidden();
});

test('Hotbar slots can be selected by clicking directly', async ({ page }) => {
  await startWorld(page);
  const slots = page.locator('#hot .slot');
  await slots.nth(4).evaluate(el => el.click());
  await expect(slots.nth(4)).toHaveClass(/sel/);
});

test('Sprint becomes available again at 20 stamina points', async ({ page }) => {
  await startWorld(page);
  const result = await page.evaluate(() => {
    DEV.P.stam = 19.9;
    DEV.P.stamCd = 0;
    DEV.P.sprintKey = true;
    DEV.keys.KeyW = true;
    DEV.step(0.1);
    const recharged = DEV.P.stam;
    DEV.step(0.1);
    const sprinting = DEV.P.sprint;
    DEV.P.sprintKey = false;
    DEV.keys.KeyW = false;
    return { staminaAfterRecharge: recharged, sprinting, cooldown: DEV.P.stamCd };
  });
  expect(result.staminaAfterRecharge).toBeGreaterThanOrEqual(20);
  expect(result.sprinting).toBe(true);
  expect(result.cooldown).toBe(0);
});

test('World can be exported and imported as JSON', async ({ page }) => {
  await startWorld(page);
  await page.evaluate(() => { DEV.set('paused'); document.getElementById('pause').classList.remove('hidden'); });
  await page.locator('#bQuit').evaluate(el => el.click());
  await expect(page.locator('#menu')).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#bExportWorld').evaluate(el => el.click());
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^voxelcraft-.*\.json$/);
  const path = await download.path();
  await page.evaluate(() => {
    window.__worldImportToastSeen = false;
    const toast = document.getElementById('toast');
    const observer = new MutationObserver(() => {
      if (toast.textContent.includes('Welt erfolgreich importiert')) {
        window.__worldImportToastSeen = true;
        observer.disconnect();
      }
    });
    observer.observe(toast, { childList: true, characterData: true, subtree: true });
  });
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#worldImportFile').setInputFiles(path);
  await expect(page.locator('#hud')).not.toHaveClass(/hidden/, { timeout: 60000 });
  await expect.poll(() => page.evaluate(() => window.__worldImportToastSeen)).toBe(true);
});

test('Multiplayer archive download contains the host room and player profiles', async ({ page }) => {
  await startWorld(page);
  // The export control lives in the main menu, so return there before testing it.
  await page.evaluate(() => { DEV.set('paused'); document.getElementById('pause').classList.remove('hidden'); });
  await page.locator('#bQuit').evaluate(el => el.click());
  await expect(page.locator('#menu')).toBeVisible();
  await page.evaluate(() => {
    window.VoxelCraftMultiplayer = {
      role: 'host', room: 'ABCD2345', clientId: 'host-device',
      publishProfile() {},
      exportArchive: async () => ({ roomCode: 'ABCD2345', role: 'host', clientId: 'host-device',
        players: [['host-device', { seed: 17, inv: [], p: { x: 0, y: 20, z: 0 } }],
                  ['guest-device', { seed: 17, inv: [{ id: 102, n: 2 }], p: { x: 8, y: 20, z: 4 } }]] })
    };
  });
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#bExportMultiplayer').evaluate(el => el.click());
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^voxelcraft-multiplayer-.*\.json$/);
  const fs = require('fs');
  const payload = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  expect(payload.format).toBe('VOXELCRAFT_MULTIPLAYER');
  expect(payload.world.format).toBe('VOXELCRAFT_WORLD');
  expect(payload.multiplayer.roomCode).toBe('ABCD2345');
  expect(payload.multiplayer.players.map(row => row[0])).toContain('guest-device');
});


test('Water bottles fill from lakes, restore thirst and water entry triggers a sip', async ({ page }) => {
  await page.goto('/?test=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.DEV && !!window.DEV.DB?.db);
  const result = await page.evaluate(() => {
    const emptyIndex = window.DEV.inv.findIndex(s => s && s.id === 129);
    if (emptyIndex < 0) throw new Error('Starter inventory has no empty bottle');
    const p = window.DEV.P;
    p.yaw = 0; p.pitch = 0;
    window.DEV.setBlock(Math.floor(p.x), Math.floor(p.y + 1.62), Math.floor(p.z - 1), 5);
    window.DEV.setHot(emptyIndex);
    window.DEV.interact();
    const filledIndex = window.DEV.inv.findIndex(s => s && s.id === 130);
    const filled = filledIndex >= 0;
    p.thirst = 6; p.inWater = false; p.waterSipCd = 0;
    window.DEV.setBlock(Math.floor(p.x), Math.floor(p.y + 0.4), Math.floor(p.z), 5);
    window.DEV.step(1 / 60);
    const hydrationAfterEntry = p.thirst;
    window.DEV.setHot(filledIndex);
    p.thirst = 2;
    const drank = window.DEV.eat();
    return { filled, hydrationAfterEntry, drank, thirstAfterBottle: p.thirst,
      emptyBottlesAfterDrink: window.DEV.countItem(129) };
  });
  expect(result.filled).toBe(true);
  expect(result.hydrationAfterEntry).toBeGreaterThan(6);
  expect(result.drank).toBe(true);
  expect(result.thirstAfterBottle).toBeGreaterThan(2);
  expect(result.emptyBottlesAfterDrink).toBeGreaterThan(0);
});

test('Any tool can mine and drop blocks, while the right tool is faster', async ({ page }) => {
  await page.goto('/?test=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.DEV);
  const result = await page.evaluate(() => {
    const d = window.DEV;
    d.inv.fill(null);
    const noToolHarvest = d.toolCanHarvest(10);
    const noToolSpeed = d.toolMult(10);
    const p = d.P, x = Math.floor(p.x), y = Math.max(2, Math.floor(p.y + 3)), z = Math.floor(p.z);
    d.setBlock(x, y, z, 9);
    d.breakBlock({ x, y, z, b: 9 });
    const coalDroppedWithoutTool = d.drops().some(e => e.id === 100);
    d.inv[0] = { id: 103, n: 1, d: 60, e: 0 };
    d.setHot(0);
    const woodenPickMatchesIron = d.toolMatchesBlock(10);
    const woodenPickSpeed = d.toolMult(10);
    d.inv[0] = { id: 113, n: 1, d: 130, e: 0 };
    const stonePickMatchesIron = d.toolMatchesBlock(10);
    const stonePickSpeed = d.toolMult(10);
    return { noToolHarvest, noToolSpeed, coalDroppedWithoutTool, woodenPickMatchesIron,
      woodenPickSpeed, stonePickMatchesIron, stonePickSpeed,
      stoneHardness: d.BLOCKS[3].h, ironHardness: d.BLOCKS[10].h,
      requiredForLogs: d.requiredTool(6), requiredForDirt: d.requiredTool(2) };
  });
  expect(result.noToolHarvest).toBe(true);
  expect(result.coalDroppedWithoutTool).toBe(true);
  expect(result.woodenPickMatchesIron).toBe(false);
  expect(result.stonePickMatchesIron).toBe(true);
  expect(result.stonePickSpeed).toBeGreaterThan(result.woodenPickSpeed);
  expect(result.stonePickSpeed).toBeGreaterThan(result.noToolSpeed);
  expect(result.ironHardness).toBeGreaterThan(result.stoneHardness);
  expect(result.requiredForLogs).toBe('axe');
  expect(result.requiredForDirt).toBe('shovel');
});


test('Mobs gain buoyancy and swim when they enter water', async ({ page }) => {
  await page.goto('/?test=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.DEV);
  const result = await page.evaluate(() => {
    const d = window.DEV;
    const p = d.P;
    d.spawnMob('pig', p.x + 3, p.y, p.z);
    const mob = d.mobs()[d.mobs().length - 1];
    const x = Math.floor(mob.x), y = Math.floor(mob.y + 0.3), z = Math.floor(mob.z);
    d.setBlock(x, y, z, 5);
    d.step(1 / 60);
    return { water: d.getB(x, y, z, 0), vy: mob.vy };
  });
  expect(result.water).toBe(5);
  expect(result.vy).toBeGreaterThan(0);
});


test('Deep water controls support WASD movement, diving and swimming out', async ({ page }) => {
  await startWorld(page);
  const result = await page.evaluate(() => {
    const d = window.DEV, p = d.P;
    const cx = Math.floor(p.x), cz = Math.floor(p.z), waterFloor = 46, waterTop = 62;
    // Create a broad, deep pool around the player in the already-loaded chunk.
    for (let x = cx - 4; x <= cx + 4; x++) {
      for (let z = cz - 4; z <= cz + 4; z++) {
        for (let y = waterFloor; y <= waterTop; y++) d.setBlock(x, y, z, 5);
      }
    }
    p.x = cx + 0.5; p.y = 52; p.z = cz + 0.5;
    p.yaw = 0; p.pitch = 0; p.vx = p.vy = p.vz = 0; p.og = false; p.stam = 100;
    d.keys.KeyW = d.keys.KeyA = d.keys.KeyS = d.keys.KeyD = false;
    d.keys.Space = d.keys.ShiftLeft = d.keys.ShiftRight = d.keys.ControlLeft = false;
    d.set('play');

    const startZ = p.z;
    d.keys.KeyW = true;
    for (let i = 0; i < 18; i++) d.step(1 / 60);
    d.keys.KeyW = false;
    const movedWithW = p.z < startZ - 0.15;

    const beforeDive = p.y;
    p.vy = 0;
    d.keys.ShiftLeft = true;
    for (let i = 0; i < 18; i++) d.step(1 / 60);
    d.keys.ShiftLeft = false;
    const divedWithShift = p.y < beforeDive - 0.15;

    const beforeRise = p.y;
    p.vy = 0;
    d.keys.Space = true;
    for (let i = 0; i < 180; i++) d.step(1 / 60);
    d.keys.Space = false;
    d.step(1 / 60);
    return {
      movedWithW, divedWithShift, beforeRise, afterRise: p.y,
      escapedWater: !p.inWater && !p.head && p.y > waterTop + 0.5,
      oxygen: p.o2, hp: p.hp
    };
  });
  expect(result.movedWithW).toBe(true);
  expect(result.divedWithShift).toBe(true);
  expect(result.afterRise).toBeGreaterThan(result.beforeRise + 5);
  expect(result.escapedWater).toBe(true);
  expect(result.hp).toBeGreaterThan(0);
});


test('Water spreads seven levels, falls down and retracts when its source is removed', async ({ page }) => {
  await page.goto('/?test=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.DEV && !!window.DEV.DB?.db);
  const result = await page.evaluate(() => {
    const d = window.DEV, p = d.P;
    const cx = Math.floor(p.x), cz = Math.floor(p.z), y = 26;
    // Create an isolated, level basin with a roof and walls so generated
    // terrain water cannot feed the test from outside.
    for (let x = cx - 9; x <= cx + 9; x++) {
      for (let z = cz - 9; z <= cz + 9; z++) {
        const wall = Math.abs(x - cx) === 9 || Math.abs(z - cz) === 9;
        d.setBlock(x, y - 1, z, 3);
        for (let yy = y; yy <= y + 14; yy++) d.setBlock(x, yy, z, wall ? 3 : 0);
      }
    }
    d.setBlock(cx, y, cz, 5);
    for (let i = 0; i < 32; i++) d.waterTick();
    const flow = Array.from({ length: 8 }, (_, i) => d.getB(cx + i + 1, y, cz, 0));
    const heights = flow.map(id => d.WATER_HEIGHT(id));
    const eighthCell = d.getB(cx + 8, y, cz, 0);

    // A separate source above an open shaft must form a full-height falling column.
    const fx = cx - 6, fz = cz + 6;
    d.setBlock(fx, y - 1, fz, 0);
    d.setBlock(fx, y - 2, fz, 0);
    d.setBlock(fx, y, fz, 5);
    for (let i = 0; i < 5; i++) d.waterTick();
    const waterfallTop = d.getB(fx, y - 1, fz, 0);
    const waterfallBelow = d.getB(fx, y - 2, fz, 0);

    // Remove the source and let the unsupported horizontal stream recede.
    d.setBlock(cx, y, cz, 0);
    d.setBlock(fx, y, fz, 0);
    for (let i = 0; i < 32; i++) d.waterTick();
    const receded = Array.from({ length: 7 }, (_, i) => d.getB(cx + i + 1, y, cz, 0)).every(id => id === 0);
    return { flow, heights, eighthCell, waterfallTop, waterfallBelow, receded };
  });
  expect(result.flow).toEqual([32, 33, 34, 35, 36, 37, 38, 0]);
  expect(result.heights[0]).toBeGreaterThan(result.heights[6]);
  expect(result.heights[6]).toBeGreaterThan(0);
  expect(result.eighthCell).toBe(0);
  expect(result.waterfallTop).toBe(39);
  expect(result.waterfallBelow).toBe(39);
  expect(result.receded).toBe(true);
});


test('Aether expansion adds 45 items, seven mobs, seventeen landmarks and secret creative mode', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-chromium', 'The full dimension construction test runs on desktop; mobile Chromium covers touch and survival controls.');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.DEV && !!window.VoxelCraftExpansion);
  for (let i = 0; i < 10; i++) await page.locator('#secretO').click();
  await expect(page.locator('#cheatPanel')).not.toHaveClass(/hidden/);
  const menuData = await page.evaluate(() => ({
    items: Object.keys(DEV.ITEMS).filter(id => +id >= 131 && +id <= 175).length,
    mobs: ['wildschwein','waldgeist','wolkenrochen','aetherdrache','sternenwächter','nebelgeist','sonnenfalke'].filter(id => !!DEV.MOBS[id]).length,
    dimensionButton: !!document.getElementById('dimensionBtn'),
    expansion: VoxelCraftExpansion.version, cheatButton: !!document.getElementById('cheatAccessButton')
  }));
  expect(menuData.items).toBe(45);
  expect(menuData.mobs).toBe(7);
  expect(menuData.expansion).toBe(2);
  expect(menuData.cheatButton).toBe(true);
  expect(menuData.dimensionButton).toBe(false);
  const cheat = await page.evaluate(() => ({ fly: DEV.P.fly, invincible: DEV.P.invincible }));
  expect(cheat.fly).toBe(true);
  expect(cheat.invincible).toBe(true);
  await page.locator('#cheatClose').click();
  await expect(page.locator('#cheatAccessButton')).toBeHidden();
  await page.locator('#bNew').click();
  await expect(page.locator('#cheatAccessButton')).toBeVisible({ timeout: 60000 });
  await page.locator('#cheatAccessButton').click();
  await expect(page.locator('#cheatPanel')).not.toHaveClass(/hidden/);
  await page.locator('[data-filter="item"]').click();
  await page.locator('#cheatSearch').fill('Ätherstaub');
  await expect(page.locator('#cheatItems button:visible')).toHaveCount(1);
  await page.locator('#cheatSearch').fill('');
  await page.locator('#cheatDone').click();
  await expect(page.locator('#cheatPanel')).toHaveClass(/hidden/);
  await expect(page.locator('#hud')).not.toHaveClass(/hidden/, { timeout: 60000 });
  await page.waitForFunction(() => [...DEV.chunks.values()].some(chunk => chunk.mesh), { timeout: 60000 });
  const webgl = await page.evaluate(() => { const gl = document.getElementById('gl').getContext('webgl'); return !!(gl && gl.getParameter(gl.CURRENT_PROGRAM) && gl.getProgramParameter(gl.getParameter(gl.CURRENT_PROGRAM), gl.LINK_STATUS) && gl.getError() === 0); });
  expect(webgl).toBe(true);
  await page.evaluate(() => VoxelCraftExpansion.toggleDimension());
  await expect.poll(() => page.evaluate(() => VoxelCraftExpansion.dimension)).toBe('aether');
  const island = await page.evaluate(() => ({
    y: DEV.P.y,
    centre: DEV.getB(2048,72,2048,0),
    portal: DEV.getB(2048,75,2048,0),
    chunks: DEV.chunks.size
  }));
  expect(island.y).toBeGreaterThan(72);
  expect(island.centre).not.toBe(0);
  expect(island.portal).toBe(17);
  expect(island.chunks).toBeGreaterThan(0);
  const overworldSpawn = await page.evaluate(() => ({ ...DEV.P.spawn }));
  await page.evaluate(() => { DEV.set('dead'); document.getElementById('dead').classList.remove('hidden'); });
  await page.locator('#bResp').click();
  await expect.poll(() => page.evaluate(() => VoxelCraftExpansion.dimension)).toBe('overworld');
  const respawn = await page.evaluate(() => ({x:DEV.P.x,z:DEV.P.z,isAether:!!DEV.P.isAether}));
  expect(respawn.isAether).toBe(false);
  expect(respawn.x).toBeCloseTo(overworldSpawn.x, 1);
  expect(respawn.z).toBeCloseTo(overworldSpawn.z, 1);
  expect(await page.locator('#dimensionBtn').count()).toBe(0);
});


test('Hidden RAM recipe crafts from the exact four ingredients at a workbench', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Crafting verification runs on desktop Chromium.');
  const errors = await startWorld(page);
  const result = await page.evaluate(() => {
    const p = DEV.P, x = Math.floor(p.x) + 2, y = Math.floor(p.y), z = Math.floor(p.z);
    DEV.setBlock(x, y, z, 14, false);
    const recipe = DEV.RECIPES.find(r => r.hidden && r.out && r.out[0] === 178);
    if (!recipe) return { error: 'hidden recipe missing' };
    for (const id of [132, 106, 177, 11]) DEV.addItem(id, 1);
    const filled = DEV.fillCraftGrid(recipe);
    const matched = DEV.gridRecipe() === recipe;
    const visibleInRecipeBook = [...document.querySelectorAll('#recipes button')].some(b => b.textContent.includes('RAM'));
    DEV.craftFromGrid();
    return {
      filled, matched, visibleInRecipeBook,
      ramCount: DEV.countItem(178),
      ingredientsLeft: [132, 106, 177, 11].map(id => DEV.countItem(id)),
      workbenchNearby: DEV.getB(x, y, z, 0) === 14
    };
  });
  expect(result.error).toBeUndefined();
  expect(result.workbenchNearby).toBe(true);
  expect(result.filled).toBe(true);
  expect(result.matched).toBe(true);
  expect(result.visibleInRecipeBook).toBe(false);
  expect(result.ramCount).toBe(1);
  expect(result.ingredientsLeft).toEqual([0, 0, 0, 0]);
  expect(errors).toEqual([]);
});
