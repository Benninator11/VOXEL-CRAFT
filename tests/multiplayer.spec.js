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
