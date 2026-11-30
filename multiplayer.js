/* VoxelCraft PeerJS multiplayer */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PREFIX = 'voxelcraft-';
  const links = new Map();
  const remotes = new Map();
  let peer = null, role = null, room = '', sentWorld = false, remoteEdit = false;
  const say = (message) => { $('mpStatus').textContent = message; };
  const send = (conn, packet) => { if (conn && conn.open) conn.send(packet); };
  const broadcast = (packet, except) => { for (const [id, conn] of links) if (id !== except) send(conn, packet); };
  const localId = () => peer ? peer.id : 'player';
  const snapshot = () => ({
    type: 'world', seed: SEED, seedStr: G.seedStr,
    spawn: G.worldSpawn || { x: P.x, z: P.z },
    player: { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch },
    edits: [...allEdits.entries()]
  });
  function showPlayers() {
    $('mpPlayers').textContent = remotes.size ? 'Spieler: ' + [...remotes.keys()].map(x => x.replace(PREFIX, '')).join(', ') : '';
  }
  function applyWorld(packet) {
    if (role !== 'guest') return;
    chunks.forEach(freeMesh); chunks.clear(); allEdits.clear(); dirtyEditKeys.clear();
    resetState();
    SEED = packet.seed | 0; G.seedStr = String(packet.seedStr || packet.seed);
    for (const [key, edits] of packet.edits || []) allEdits.set(key, edits);
    begin(true);
    G.worldSpawn = packet.spawn;
    ensureAround(packet.player.x, packet.player.z);
    Object.assign(P, packet.player);
    P.px = P.x; P.py = P.y; P.pz = P.z;
    say('Welt synchronisiert · verbunden');
  }
  function updateRemote(packet) {
    if (!packet.id || packet.id === localId() || !packet.p) return;
    let mob = remotes.get(packet.id);
    if (!mob) {
      mob = { type:'zombie', remotePeer:packet.id, x:packet.p.x, y:packet.p.y, z:packet.p.z,
        vx:0,vy:0,vz:0,hp:20,cd:0,wt:0,dx:0,dz:0,og:false,hurt:0,flee:0,
        fleeX:0,fleeZ:0,hitH:false,yaw:0,walk:0,fuse:0,shoot:1,side:1,angry:false };
      remotes.set(packet.id, mob); mobs.push(mob);
    }
    const p = packet.p;
    mob.x += (p.x - mob.x) * 0.5; mob.y += (p.y - mob.y) * 0.5; mob.z += (p.z - mob.z) * 0.5;
    mob.yaw = Number.isFinite(p.yaw) ? p.yaw : 0;
    mob.walk += Math.min(1, p.walk || 0) * 0.12;
    showPlayers();
  }
  function removeRemote(id) {
    const mob = remotes.get(id);
    if (mob) { const n = mobs.indexOf(mob); if (n >= 0) mobs.splice(n, 1); remotes.delete(id); }
    showPlayers();
  }
  function handle(conn, packet) {
    if (!packet || typeof packet !== 'object') return;
    if (packet.type === 'hello' && role === 'host') { send(conn, snapshot()); return; }
    if (packet.type === 'world' && role === 'guest') { applyWorld(packet); return; }
    if (packet.type === 'player') {
      updateRemote(packet);
      if (role === 'host') broadcast(packet, conn.peer);
      return;
    }
    if (packet.type === 'block' && role === 'host') {
      remoteEdit = true;
      try { originalSetBlock(packet.x, packet.y, packet.z, packet.id, true); }
      finally { remoteEdit = false; }
      broadcast(packet, conn.peer);
      return;
    }
    if (packet.type === 'block' && role === 'guest') {
      remoteEdit = true;
      try { originalSetBlock(packet.x, packet.y, packet.z, packet.id, true); }
      finally { remoteEdit = false; }
    }
  }
  function attach(conn) {
    links.set(conn.peer, conn);
    conn.on('open', () => {
      say('Verbunden · ' + conn.peer.replace(PREFIX, ''));
      if (role === 'guest') send(conn, { type:'hello' });
      else if (state === 'play') send(conn, snapshot());
    });
    conn.on('data', packet => handle(conn, packet));
    conn.on('close', () => { links.delete(conn.peer); removeRemote(conn.peer); say('Spieler hat Verbindung getrennt'); });
    conn.on('error', error => { console.warn(error); say('Verbindungsfehler'); });
  }
  function disconnect() {
    for (const conn of links.values()) try { conn.close(); } catch (_) {}
    links.clear();
    for (const id of [...remotes.keys()]) removeRemote(id);
    if (peer) try { peer.destroy(); } catch (_) {}
    peer = null; role = null; sentWorld = false;
  }
  $('mpHost').addEventListener('click', () => {
    if (typeof Peer === 'undefined') return say('PeerJS konnte nicht geladen werden');
    disconnect(); role = 'host';
    room = Math.random().toString(36).slice(2, 8).toUpperCase();
    $('mpRoom').value = room;
    peer = new Peer(PREFIX + room);
    say('Erstelle Raum …');
    peer.on('open', () => say('Raum ' + room + ' bereit · starte jetzt Neue Welt'));
    peer.on('connection', attach);
    peer.on('error', error => { console.error(error); say('Raumfehler: ' + (error.type || 'PeerJS')); });
  });
  $('mpJoin').addEventListener('click', () => {
    if (typeof Peer === 'undefined') return say('PeerJS konnte nicht geladen werden');
    const code = $('mpRoom').value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (code.length < 4) return say('Bitte einen gültigen Raum-Code eingeben');
    disconnect(); role = 'guest'; peer = new Peer();
    say('Verbinde mit Raum ' + code + ' …');
    peer.on('open', () => attach(peer.connect(PREFIX + code, { reliable:true })));
    peer.on('error', error => { console.error(error); say('Verbindung fehlgeschlagen: ' + (error.type || 'PeerJS')); });
  });

  const originalSetBlock = setBlock;
  setBlock = function (x, y, z, id, record = true) {
    originalSetBlock(x, y, z, id, record);
    if (remoteEdit || !peer || !links.size) return;
    const packet = { type:'block', x, y, z, id };
    if (role === 'host') broadcast(packet);
    else if (role === 'guest') for (const conn of links.values()) send(conn, packet);
  };

  setInterval(() => {
    if (!peer || !links.size || state !== 'play') return;
    const packet = { type:'player', id:localId(), p:{ x:P.x,y:P.y,z:P.z,yaw:P.yaw,pitch:P.pitch,walk:Math.hypot(P.vx,P.vz) } };
    if (role === 'host') broadcast(packet);
    else for (const conn of links.values()) send(conn, packet);
    if (role === 'host' && !sentWorld) {
      for (const conn of links.values()) send(conn, snapshot());
      sentWorld = true;
    }
  }, 100);

  window.VoxelCraftMultiplayer = { disconnect, get role(){return role;}, get room(){return room;} };
})();