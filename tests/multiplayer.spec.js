const { test, expect } = require('@playwright/test');

// PeerJS room controls live in the desktop main-menu flow. Mobile's dedicated
// Playwright project covers touch input and survival controls separately.
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-chromium', 'PeerJS UI regression suite runs in desktop Chromium.');
});

const fakePeer = `
(() => {
  class FakeConnection {
    constructor(remoteId) { this.peer = remoteId; this.open = false; this.handlers = {}; this.sent = []; }
    on(event, fn) { (this.handlers[event] ||= []).push(fn); return this; }
    emit(event, value) { for (const fn of this.handlers[event] || []) fn(value); }
    send(packet) { if (!this.open) throw Object.assign(new Error('not open'), { type: 'not-open-yet' }); this.sent.push(packet); (window.__mpPackets ||= []).push(packet); }
    close() { this.open = false; this.emit('close'); }
  }
  class FakePeer {
    constructor(idOrOptions) {
      this.id = typeof idOrOptions === 'string' ? idOrOptions : 'fake-guest-1234';
      this.handlers = {}; this.destroyed = false; this.open = false;
      window.__mpPeers ||= [];
      window.__mpPeers.push(this);
      setTimeout(() => { if (!this.destroyed) { this.open = true; this.emit('open', this.id); } }, 20);
    }
    on(event, fn) { (this.handlers[event] ||= []).push(fn); return this; }
    emit(event, value) { for (const fn of this.handlers[event] || []) fn(value); }
    connect(id, options) {
      window.__mpConnectTarget = id;
      window.__mpConnectOptions = options;
      const conn = new FakeConnection(id);
      window.__mpLastConnection = conn;
      setTimeout(() => { if (!this.destroyed) { conn.open = true; conn.emit('open'); } }, 20);
      return conn;
    }
    reconnect() { this.emit('open', this.id); }
    destroy() { this.destroyed = true; this.emit('close'); }
  }
  window.Peer = FakePeer;
})();`;

test('PeerJS host: create a room and expose an eight-character code', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/');
  await expect(page.locator('#mpHost')).toBeVisible();
  await page.locator('#mpHost').click();
  await expect(page.locator('#mpStatus')).toContainText('Raum bereit');
  const code = await page.locator('#mpRoom').inputValue();
  expect(code).toMatch(/^[A-Z0-9]{8}$/);
  await expect(page.locator('#mpCodeDisplay')).toBeVisible();
  await expect(page.locator('#mpCodeValue')).toHaveText(code);
  const peerId = await page.evaluate(() => window.__mpPeers[0].id);
  expect(peerId).toBe('voxelcraft-' + code);
});

test('PeerJS guest: resolve room code, open data channel and send hello', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/');
  await page.locator('#mpRoom').fill('ABCD2345');
  await page.locator('#mpJoin').click();
  await expect(page.locator('#mpStatus')).toContainText('Datenkanal offen');
  const result = await page.evaluate(() => ({
    target: window.__mpConnectTarget,
    reliable: window.__mpConnectOptions && window.__mpConnectOptions.reliable,
    hello: (window.__mpPackets || []).some(packet => packet.type === 'hello'),
    guestPeer: window.VoxelCraftMultiplayer.peerId
  }));
  expect(result.target).toBe('voxelcraft-ABCD2345');
  expect(result.reliable).toBe(true);
  expect(result.hello).toBe(true);
  expect(result.guestPeer).toBe('fake-guest-1234');
});

test('PeerJS cloud: two local peers establish a real WebRTC data channel', async ({ page }, testInfo) => {
  test.skip(process.env.RUN_LIVE_PEER_TESTS !== '1' || testInfo.project.name !== 'desktop-chromium', 'Live PeerJS integration runs once on desktop Chromium.');
  await page.goto('/');
  const result = await page.evaluate(async () => {
    if (typeof Peer === 'undefined') return { ok: false, error: 'PeerJS library missing from page' };
    return await new Promise(resolve => {
      const host = new Peer({ debug: 1 });
      let guest = null, finished = false, timer = null;
      const finish = (error) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        try { if (guest) guest.destroy(); } catch (_) {}
        try { host.destroy(); } catch (_) {}
        resolve(error ? { ok: false, error } : { ok: true });
      };
      timer = setTimeout(() => finish('timeout: no real PeerJS data channel within 25 seconds'), 25000);
      host.on('error', error => finish('host: ' + (error.type || error.message || 'unknown')));
      host.on('connection', conn => {
        conn.on('data', packet => {
          if (packet && packet.kind === 'voxelcraft-peer-smoke' && packet.nonce === 'roundtrip') finish(null);
        });
        conn.on('error', error => finish('host data channel: ' + (error.type || error.message || 'unknown')));
      });
      host.on('open', id => {
        guest = new Peer({ debug: 1 });
        guest.on('error', error => finish('guest: ' + (error.type || error.message || 'unknown')));
        guest.on('open', () => {
          const conn = guest.connect(id, { reliable: true });
          conn.on('open', () => conn.send({ kind: 'voxelcraft-peer-smoke', nonce: 'roundtrip' }));
          conn.on('error', error => finish('guest data channel: ' + (error.type || error.message || 'unknown')));
        });
      });
    });
  });
  expect(result.ok, result.error || 'PeerJS real data channel should connect').toBe(true);
});

test('Legacy six-character room code remains joinable', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/');
  await expect(page.locator('#mpStatus')).toContainText('PeerJS-Client v22');
  await page.locator('#mpRoom').fill('YA6EGC');
  await page.locator('#mpJoin').click();
  await expect(page.locator('#mpStatus')).toContainText('Datenkanal offen');
  const target = await page.evaluate(() => window.__mpConnectTarget);
  expect(target).toBe('voxelcraft-YA6EGC');
});

test('Joining own room opens a guest tab without destroying the host', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.addInitScript(() => {
    window.open = url => { window.__openedRoomUrl = String(url); return { opener: window }; };
  });
  await page.goto('/');
  await page.locator('#mpHost').click();
  await expect(page.locator('#mpStatus')).toContainText('Raum bereit');
  const code = await page.locator('#mpRoom').inputValue();
  await page.locator('#mpJoin').click();
  await expect(page.locator('#mpStatus')).toContainText('zweiter Tab tritt');
  const result = await page.evaluate(() => ({
    stillAlive: window.__mpPeers[0].destroyed === false,
    url: window.__openedRoomUrl
  }));
  expect(result.stillAlive).toBe(true);
  expect(result.url).toContain('?join=' + code);
  expect(code).toMatch(/^[A-Z0-9]{8}$/);
});

test('Auto-join tab connects from the room-code URL', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/?join=ABCD2345');
  await expect(page.locator('#mpStatus')).toContainText('Datenkanal offen');
  await expect(page.locator('#mpRoom')).toHaveValue('ABCD2345');
  await expect(page.locator('#mpCodeDisplay')).toBeVisible();
  await expect(page.locator('#mpCodeValue')).toHaveText('ABCD2345');
  const target = await page.evaluate(() => window.__mpConnectTarget);
  expect(target).toBe('voxelcraft-ABCD2345');
});

test('Host collects guest profile for multiplayer archive', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/');
  await page.locator('#mpHost').click();
  await expect(page.locator('#mpStatus')).toContainText('Raum bereit');
  const archive = await page.evaluate(async () => {
    const peer = window.__mpPeers[0];
    const handlers = {};
    const conn = {
      peer: 'voxelcraft-guest', open: true,
      on(event, fn) { (handlers[event] ||= []).push(fn); return this; },
      emit(event, value) { for (const fn of handlers[event] || []) fn(value); },
      send(packet) { (window.__hostSent ||= []).push(packet); },
      close() { this.open = false; this.emit('close'); }
    };
    peer.emit('connection', conn);
    conn.emit('open');
    conn.emit('data', { type: 'hello', clientId: 'guest-device', profile: { seed: 123, inv: [], p: { x: 1, y: 2, z: 3 } } });
    const data = await window.VoxelCraftMultiplayer.exportArchive();
    return { playerIds: data.players.map(row => row[0]), room: data.roomCode, role: data.role };
  });
  expect(archive.playerIds).toContain('guest-device');
  expect(archive.room).toMatch(/^[A-Z0-9]{8}$/);
  expect(archive.role).toBe('host');
});

test('Guest connected in host menu receives world after host starts it', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/');
  await page.locator('#mpHost').click();
  await expect(page.locator('#mpStatus')).toContainText('Raum bereit');
  await page.evaluate(() => {
    const peer = window.__mpPeers[0];
    const handlers = {};
    const conn = {
      peer: 'voxelcraft-test-guest', open: true, sent: [],
      on(event, fn) { (handlers[event] ||= []).push(fn); return this; },
      emit(event, value) { for (const fn of handlers[event] || []) fn(value); },
      send(packet) { this.sent.push(packet); },
      close() { this.open = false; this.emit('close'); }
    };
    peer.emit('connection', conn);
    conn.emit('open');
    conn.emit('data', { type: 'hello', clientId: 'test-guest', profile: null });
    window.__worldTestConnection = conn;
  });
  await expect.poll(() => page.evaluate(() =>
    window.__worldTestConnection.sent.some(packet => packet.type === 'waiting')
  )).toBe(true);
  await page.evaluate(() => {
    DEV.G.worldSpawn = { x: 0, z: 0 };
    DEV.set('play');
  });
  await expect.poll(() => page.evaluate(() =>
    window.__worldTestConnection.sent.some(packet => packet.type === 'world')
  ), { timeout: 6000 }).toBe(true);
  const world = await page.evaluate(() => window.__worldTestConnection.sent.find(packet => packet.type === 'world'));
  expect(world.player).toBeTruthy();
  expect(typeof world.seed).toBe('number');
  const sentBeforeAck = await page.evaluate(() => window.__worldTestConnection.sent.filter(packet => packet.type === 'world').length);
  await page.evaluate(() => window.__worldTestConnection.emit('data', { type: 'world-ack', seed: DEV.G.worldSpawn ? 0 : 0 }));
  await page.waitForTimeout(2100);
  const sentAfterAck = await page.evaluate(() => window.__worldTestConnection.sent.filter(packet => packet.type === 'world').length);
  expect(sentAfterAck).toBe(sentBeforeAck);
});

test('Player actions are relayed and animate the remote player', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/');
  await page.locator('#mpHost').click();
  await expect(page.locator('#mpStatus')).toContainText('Raum bereit');
  await page.evaluate(() => {
    const peer = window.__mpPeers[0];
    const conn = { peer: 'voxelcraft-remote', open: true, handlers: {}, sent: [],
      on(name, fn) { this.handlers[name] = fn; },
      send(packet) { this.sent.push(packet); } };
    peer.emit('connection', conn);
    conn.handlers.open();
    conn.handlers.data({ type: 'player', id: 'voxelcraft-remote', clientId: 'remote-client', p: { x: 2, y: 30, z: 3, yaw: 0.5, walk: 4.3, sprinting: true } });
    conn.handlers.data({ type: 'action', id: 'voxelcraft-remote', action: 'eat' });
  });
  const result = await page.evaluate(() => {
    const remote = window.DEV.mobs().find(m => m.remotePeer === 'voxelcraft-remote');
    return { remote: !!remote, player: !!remote?.remotePlayer, action: remote?.action, timer: remote?.actionTimer,
      sprinting: remote?.sprinting, moveAmount: remote?.moveAmount, clientId: remote?.clientId };
  });
  expect(result.remote).toBe(true);
  expect(result.player).toBe(true);
  expect(result.action).toBe('eat');
  expect(result.timer).toBeGreaterThan(0);
  expect(result.sprinting).toBe(true);
  expect(result.moveAmount).toBeGreaterThan(0);
  expect(result.clientId).toBe('remote-client');
});


test('A nearby player hit damages the receiving player', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/');
  await page.locator('#mpHost').click();
  await expect(page.locator('#mpStatus')).toContainText('Raum bereit');
  const result = await page.evaluate(() => {
    const peer = window.__mpPeers[0];
    const handlers = {};
    const conn = { peer: 'voxelcraft-attacker', open: true,
      on(event, fn) { (handlers[event] ||= []).push(fn); return this; },
      emit(event, value) { for (const fn of handlers[event] || []) fn(value); },
      send() {}, close() {} };
    peer.emit('connection', conn);
    conn.emit('open');
    window.DEV.P.x = 0; window.DEV.P.y = 30; window.DEV.P.z = 0;
    window.DEV.P.hp = 20; window.DEV.set('play');
    conn.emit('data', { type: 'player', id: 'voxelcraft-attacker', clientId: 'attacker-client',
      p: { x: 0, y: 30, z: 2, yaw: 0, pitch: 0, walk: 0 } });
    conn.emit('data', { type: 'pvp-hit', id: 'voxelcraft-attacker', clientId: 'attacker-client',
      target: window.VoxelCraftMultiplayer.clientId, damage: 3, at: Date.now() });
    return { hp: window.DEV.P.hp, remoteClientId: window.DEV.mobs().find(m => m.remotePeer === 'voxelcraft-attacker')?.clientId };
  });
  expect(result.remoteClientId).toBe('attacker-client');
  expect(result.hp).toBe(17);
});

test('Guest sees the host avatar and receives a separate starter inventory', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/?join=ABCD2345');
  await expect(page.locator('#mpStatus')).toContainText('Datenkanal offen');
  await page.evaluate(() => {
    window.__mpLastConnection.emit('data', {
      type: 'world', seed: 2468, seedStr: 'inventory-isolation-test',
      spawn: { x: 0.5, z: 0.5 },
      player: { x: 0.5, y: 30, z: 0.5, yaw: 0, pitch: 0 },
      edits: [],
      playerProfiles: [['host-client-id', { seed: 2468, inv: [{ id: 128, n: 1, d: 320, e: 0 }], xp: 99,
        p: { x: 0.5, y: 30, z: 0.5 } }]]
    });
  });
  await page.waitForFunction(() => window.DEV && window.DEV.state === 'play');
  const result = await page.evaluate(() => {
    const hostPeer = window.__mpLastConnection.peer;
    window.__mpLastConnection.emit('data', { type: 'player', id: hostPeer, clientId: 'host-client-id',
      p: { x: 0.5, y: 30, z: 0.5, yaw: 0, pitch: 0, walk: 0 } });
    const remoteHost = window.DEV.mobs().find(m => m.remotePeer === hostPeer && m.remotePlayer);
    return {
      distance: Math.hypot(window.DEV.P.x - 0.5, window.DEV.P.z - 0.5),
      inventory: window.DEV.inv.filter(Boolean).map(s => s.id),
      hostVisible: !!remoteHost
    };
  });
  expect(result.distance).toBeGreaterThan(1.5);
  expect(result.inventory).toContain(104);
  expect(result.inventory).not.toContain(128);
  expect(result.hostVisible).toBe(true);
});

test('Multiplayer profiles are isolated by player ID', async ({ page }) => {
  await page.goto('/?test=1');
  await page.waitForFunction(() => !!window.VoxelCraftSave);
  const result = await page.evaluate(async () => {
    const base = { seed: 7654, p: { x: 0, y: 30, z: 0 } };
    await VoxelCraftSave.storeMultiplayerProfile({ ...base, inv: [{ id: 104, n: 1 }] }, 'host-tab');
    await VoxelCraftSave.storeMultiplayerProfile({ ...base, inv: [{ id: 108, n: 1 }] }, 'guest-tab');
    const host = await VoxelCraftSave.loadMultiplayerProfile(7654, 'host-tab');
    const guest = await VoxelCraftSave.loadMultiplayerProfile(7654, 'guest-tab');
    return { host: host.inv[0].id, guest: guest.inv[0].id };
  });
  expect(result.host).toBe(104);
  expect(result.guest).toBe(108);
});


test('Multiplayer rejects invalid remote positions and exposes player limit', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/');
  await page.locator('#mpHost').click();
  await expect(page.locator('#mpStatus')).toContainText('Raum bereit');
  await page.waitForFunction(() => window.VoxelCraftMultiplayer && window.DEV);
  const result = await page.evaluate(() => {
    const peer = window.__mpPeers[0], handlers = {};
    const conn = { peer: 'voxelcraft-bad-position', open: true,
      on(event, fn) { (handlers[event] ||= []).push(fn); return this; },
      emit(event, value) { for (const fn of handlers[event] || []) fn(value); },
      send() {}, close() {} };
    peer.emit('connection', conn); conn.emit('open');
    conn.emit('data', { type: 'player', id: 'bad-peer', p: { x: NaN, y: 1, z: 2 } });
    return { remote: window.DEV.mobs().some(m => m.remotePeer === 'bad-peer'), max: window.VoxelCraftMultiplayer.maxPlayers };
  });
  expect(result.remote).toBe(false);
  expect(result.max).toBe(8);
});


test('Guest restores the host avatar after the world snapshot resets entities', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/?join=ABCD2345');
  await expect(page.locator('#mpStatus')).toContainText('Datenkanal offen');
  const early = await page.evaluate(() => {
    const conn = window.__mpLastConnection, hostId = conn.peer;
    const player = { type: 'player', id: hostId, clientId: 'host-device',
      p: { x: 4, y: 30, z: 4, yaw: 0.3, pitch: 0, walk: 0 } };
    conn.emit('data', player);
    const visibleBeforeWorld = window.DEV.mobs().some(m => m.remotePeer === hostId);
    conn.emit('data', { type: 'world', seed: 2468, seedStr: 'remote-avatar-reset',
      spawn: { x: 4, z: 4 }, player: { x: 4, y: 30, z: 4, yaw: 0, pitch: 0 },
      edits: [], playerProfiles: [], time: 0.42, rain: false, weatherTimer: 120 });
    window.__mpHostPlayerPacket = player;
    return visibleBeforeWorld;
  });
  expect(early).toBe(true);
  await page.waitForFunction(() => window.DEV && window.DEV.state === 'play');
  await page.evaluate(() => window.__mpLastConnection.emit('data', window.__mpHostPlayerPacket));
  const visible = await page.evaluate(() => window.DEV.mobs().some(m =>
    m.remotePeer === window.__mpLastConnection.peer && m.remotePlayer));
  expect(visible).toBe(true);
});

test('Host sends the current player roster and authoritative mob snapshots to joining guests', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/');
  await page.locator('#mpHost').click();
  await expect(page.locator('#mpStatus')).toContainText('Raum bereit');
  await page.locator('#bNew').click();
  await expect(page.locator('#hud')).not.toHaveClass(/hidden/);
  const result = await page.evaluate(() => {
    const peer = window.__mpPeers[0];
    window.DEV.P.x = 1; window.DEV.P.y = 30; window.DEV.P.z = 1;
    window.DEV.G.worldSpawn = { x: 1, z: 1 };
    window.DEV.spawnMob('pig', 7, 30, 7);
    window.DEV.set('play');
    const makeConn = id => {
      const handlers = {};
      return { peer: id, open: true, sent: [],
        on(event, fn) { (handlers[event] ||= []).push(fn); return this; },
        emit(event, value) { for (const fn of handlers[event] || []) fn(value); },
        send(packet) { this.sent.push(packet); }, close() {} };
    };
    const first = makeConn('voxelcraft-existing-guest');
    peer.emit('connection', first); first.emit('open');
    first.emit('data', { type: 'hello', clientId: 'guest-one' });
    first.emit('data', { type: 'player', id: first.peer, clientId: 'guest-one',
      p: { x: 8, y: 30, z: 8, yaw: 1, walk: 2 } });
    const joining = makeConn('voxelcraft-new-guest');
    peer.emit('connection', joining); joining.emit('open');
    joining.emit('data', { type: 'hello', clientId: 'guest-two' });
    joining.emit('data', { type: 'world-ack', seed: 1234 });
    window.__mpRosterTestConn = joining;
    return joining.sent.filter(p => p.type === 'player').map(p => p.id);
  });
  expect(result).toContain('voxelcraft-' + await page.locator('#mpRoom').inputValue());
  expect(result).toContain('voxelcraft-existing-guest');
  await page.waitForFunction(() => window.__mpRosterTestConn &&
    window.__mpRosterTestConn.sent.some(p => p.type === 'mob-state' && p.mobs.some(m => m.type === 'pig')));
});

test('Guest applies remote block edits in chunks that were not loaded locally', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/?join=ABCD2345');
  await expect(page.locator('#mpStatus')).toContainText('Datenkanal offen');
  await page.evaluate(() => window.__mpLastConnection.emit('data', {
    type: 'world', seed: 2468, seedStr: 'block-sync-test',
    spawn: { x: 0.5, z: 0.5 }, player: { x: 0.5, y: 30, z: 0.5, yaw: 0, pitch: 0 },
    edits: [], playerProfiles: [], time: 0.25, rain: false, weatherTimer: 120
  }));
  await page.waitForFunction(() => window.DEV && window.DEV.state === 'play');
  const result = await page.evaluate(() => {
    const before = window.DEV.chunks.size;
    window.__mpLastConnection.emit('data', { type: 'block', x: 4096, y: 95, z: 4096, id: 8 });
    return { before, after: window.DEV.chunks.size, block: window.DEV.getB(4096, 95, 4096, 0) };
  });
  expect(result.after).toBeGreaterThan(result.before);
  expect(result.block).toBe(8);
});

test('Guest clock follows the host and does not advance independently', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/?join=ABCD2345');
  await expect(page.locator('#mpStatus')).toContainText('Datenkanal offen');
  await page.evaluate(() => window.__mpLastConnection.emit('data', {
    type: 'world', seed: 2468, seedStr: 'clock-sync-test',
    spawn: { x: 0.5, z: 0.5 }, player: { x: 0.5, y: 30, z: 0.5, yaw: 0, pitch: 0 },
    edits: [], playerProfiles: [], time: 0.25, rain: false, weatherTimer: 120
  }));
  await page.waitForFunction(() => window.DEV && window.DEV.state === 'play');
  const result = await page.evaluate(() => {
    window.__mpLastConnection.emit('data', { type: 'world-state', time: 0.8, rain: true, weatherTimer: 42 });
    window.DEV.step(1 / 60);
    return { time: window.DEV.G.t, rain: window.DEV.W.rain, timer: window.DEV.W.timer };
  });
  expect(result.time).toBeCloseTo(0.8, 3);
  expect(result.rain).toBe(true);
  expect(result.timer).toBe(42);
});


test('Guest applies host mob snapshots and removes mobs that despawn', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: fakePeer }));
  await page.goto('/?join=ABCD2345');
  await expect(page.locator('#mpStatus')).toContainText('Datenkanal offen');
  await page.evaluate(() => window.__mpLastConnection.emit('data', {
    type: 'world', seed: 2468, seedStr: 'mob-snapshot-guest-test',
    spawn: { x: 0.5, z: 0.5 }, player: { x: 0.5, y: 30, z: 0.5, yaw: 0, pitch: 0 },
    edits: [], playerProfiles: [], time: 0.3, rain: false, weatherTimer: 100
  }));
  await page.waitForFunction(() => window.DEV && window.DEV.state === 'play');
  await page.evaluate(() => window.__mpLastConnection.emit('data', {
    type: 'mob-state', seq: 1, mobs: [
      { id: 501, type: 'pig', x: 5, y: 30, z: 7, yaw: 0.4, walk: 1, hp: 10 },
      { id: 502, type: 'zombie', x: 9, y: 30, z: 3, yaw: 1.2, walk: 2, hp: 20 }
    ]
  }));
  await page.waitForFunction(() => window.DEV.mobs().filter(m => m.remoteNetworkMob).length === 2);
  const updated = await page.evaluate(() => {
    window.__mpLastConnection.emit('data', {
      type: 'mob-state', seq: 2, mobs: [
        { id: 501, type: 'pig', x: 6, y: 30, z: 7, yaw: 0.6, walk: 2, hp: 9 },
        { id: 502, type: 'zombie', x: 10, y: 30, z: 3, yaw: 1.3, walk: 2, hp: 18 }
      ]
    });
    const mobs = window.DEV.mobs().filter(m => m.remoteNetworkMob);
    return { count: mobs.length, pig: mobs.find(m => m.netId === 501), ids: mobs.map(m => m.netId) };
  });
  expect(updated.count).toBe(2);
  expect(updated.ids).toContain(501);
  expect(updated.pig.hp).toBe(9);
  await page.evaluate(() => window.__mpLastConnection.emit('data', { type: 'mob-state', seq: 3, mobs: [] }));
  await expect.poll(() => page.evaluate(() => window.DEV.mobs().filter(m => m.remoteNetworkMob).length)).toBe(0);
});
