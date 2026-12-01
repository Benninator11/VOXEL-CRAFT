const { test, expect } = require('@playwright/test');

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
  await page.goto('/?test=1');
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
  await page.goto('/?test=1');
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
  await page.goto('/?test=1');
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
