/* VoxelCraft PeerJS multiplayer — resilient room setup and diagnostics */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PREFIX = 'voxelcraft-';
  const CONNECT_TIMEOUT = 30000;
  const MAX_NET_RETRIES = 3;
  const MAX_PLAYERS = 8;
  const MAX_PING_MISSES = 3;
  const PING_TIMEOUT_MS = 9000;
  const links = new Map();
  const remotes = new Map();
  const remoteMobs = new Map();
  let nextMobNetId = 1, mobStateSeq = 0, lastMobStateAt = 0;
  const MOB_STATE_INTERVAL = 250, WORLD_STATE_INTERVAL = 250;
  const lastPvpHit = new Map();
  const pingSentAt = new Map();
  const peerLatency = new Map();
  const missedPings = new Map();
  let lastPingSweep = 0;
  const worldAcks = new Set();
  const lastWorldSend = new Map();
  const WORLD_RESEND_MS = 1800;
  let lastWorldStateAt = 0;
  let peer = null, role = null, room = '', sentWorld = false, remoteEdit = false;
  let pendingTimer = null, hostAttempts = 0, worldReceived = false, worldApplied = false, netRetries = 0, reconnectScheduled = false;
  const initialJoinCode = (() => { try { return new URLSearchParams(window.location.search).get('join') || ''; } catch (_) { return ''; } })();
  const clientId = (() => { try {
    // window.open kann sessionStorage des Hosts kopieren. Ein Auto-Join-Tab
    // bekommt deshalb einmalig eine eigene Spieler-ID.
    if (initialJoinCode && !sessionStorage.getItem('voxelcraft-autojoin-tab')) {
      sessionStorage.setItem('voxelcraft-autojoin-tab', '1');
      sessionStorage.removeItem('voxelcraft-client-id');
    }
    let id = sessionStorage.getItem('voxelcraft-client-id');
    if (!id) { id = crypto.randomUUID ? crypto.randomUUID() : 'vc-' + Date.now().toString(36) + Math.random().toString(36).slice(2); sessionStorage.setItem('voxelcraft-client-id', id); }
    return id;
  } catch (_) { return 'vc-' + Math.random().toString(36).slice(2); } })();
  const playerProfiles = new Map();
  async function hydrateProfiles() {
    if (!window.VoxelCraftSave || !window.VoxelCraftSave.loadMultiplayerProfiles) return;
    try { for (const [id, profile] of await window.VoxelCraftSave.loadMultiplayerProfiles()) if (typeof id === 'string' && profile) playerProfiles.set(id, profile); }
    catch (error) { console.warn('[VoxelCraft Multiplayer] Profile-Archiv konnte nicht geladen werden', error); }
  }
  function persistProfiles() {
    if (window.VoxelCraftSave && window.VoxelCraftSave.storeMultiplayerProfiles)
      window.VoxelCraftSave.storeMultiplayerProfiles([...playerProfiles.entries()]).catch(error => console.warn('[VoxelCraft Multiplayer] Profile konnten nicht gespeichert werden', error));
  }
  function localProfile() {
    try { return window.VoxelCraftSave && window.VoxelCraftSave.captureMultiplayerProfile ? window.VoxelCraftSave.captureMultiplayerProfile() : null; }
    catch (_) { return null; }
  }
  function rememberProfile(id, profile) {
    if (typeof id !== 'string' || !profile || typeof profile !== 'object') return;
    playerProfiles.set(id, profile);
    persistProfiles();
  }
  function publishProfile(profile) {
    if (!profile) return;
    playerProfiles.set(clientId, profile);
    if (role === 'host') persistProfiles();
    else if (role === 'guest') for (const conn of links.values()) send(conn, { type: 'profile', clientId, profile });
  }

  // STUN + TURN: hilft bei Routern, Mobilnetzen und restriktiven WLANs.
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turns:openrelay.metered.ca:443?transport=tcp'],
      username: 'openrelayproject', credential: 'openrelayproject' }
  ];
  // Optional eigener Signalserver / eigene ICE-Server:
  // localStorage.vcPeerServer = '{"host":"mein-server.de","port":443,"path":"/","secure":true}'
  // localStorage.vcIceServers = '[{"urls":"turn:...","username":"..","credential":".."}]'
  const readJson = (key) => {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
    catch (_) { return null; }
  };
  const peerOptions = () => {
    const custom = readJson('vcPeerServer') || {};
    const ice = readJson('vcIceServers');
    return Object.assign({ debug: 1, config: { iceServers: Array.isArray(ice) ? ice : ICE_SERVERS, iceCandidatePoolSize: 4 } }, custom);
  };
  const isNetworkError = (error) => !!error && ['network', 'socket-error', 'socket-closed', 'server-error'].includes(error.type);

  const say = (message) => {
    const status = $('mpStatus');
    if (status) status.textContent = message;
    console.info('[VoxelCraft Multiplayer]', message);
  };
  function updateRoomDisplay() {
    const box = $('mpCodeDisplay'), value = $('mpCodeValue');
    if (!box || !value) return;
    const visible = !!room && (role === 'host' || role === 'guest');
    value.textContent = room || '--------';
    box.classList.toggle('active', visible);
    box.setAttribute('aria-hidden', visible ? 'false' : 'true');
  }
  const makeRoomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(8);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return Array.from(bytes, b => chars[b % chars.length]).join('');
  };
  const errorMessage = (error, stage) => {
    const type = error && error.type ? error.type : 'unknown';
    const details = {
      'peer-unavailable': 'Raum nicht gefunden. Prüfe den Code und ob der Host noch verbunden ist.',
      'unavailable-id': 'Diese Raum-ID ist bereits belegt. Es wird ein neuer Code erstellt.',
      network: 'PeerJS-Signalserver nicht erreichbar. Prüfe Internetverbindung oder Firewall.',
      'socket-error': 'WebSocket zum PeerJS-Signalserver fehlgeschlagen.',
      'socket-closed': 'Verbindung zum PeerJS-Signalserver wurde unerwartet geschlossen.',
      'server-error': 'PeerJS-Signalserver meldet einen Fehler.',
      'invalid-id': 'Ungültige Raum-ID.',
      'browser-incompatible': 'Dieser Browser unterstützt die benötigte WebRTC-Funktion nicht.',
      'ssl-unavailable': 'Sichere PeerJS-Verbindung nicht verfügbar.',
      webrtc: 'WebRTC konnte keine direkte Verbindung aufbauen. Netzwerk/NAT kann dies verhindern.',
      'not-open-yet': 'Datenverbindung war beim Senden noch nicht geöffnet.'
    };
    const message = details[type] || (error && error.message) || 'Unbekannter PeerJS-Fehler';
    return stage + ' · ' + message + ' [' + type + ']';
  };
  const send = (conn, packet) => {
    if (!conn || !conn.open) return false;
    try { conn.send(packet); return true; }
    catch (error) { console.warn('[VoxelCraft Multiplayer] Sendefehler', error); say(errorMessage(error, 'Senden')); return false; }
  };
  const broadcast = (packet, except) => {
    for (const [id, conn] of links) if (id !== except) send(conn, packet);
  };
  const localId = () => peer && peer.id ? peer.id : 'player';
  const snapshot = () => {
    const self = localProfile();
    if (self) playerProfiles.set(clientId, self);
    return {
      type: 'world', seed: SEED, seedStr: G.seedStr,
      spawn: G.worldSpawn || { x: P.x, z: P.z },
      time: G.t, rain: !!W.rain, weatherTimer: W.timer,
      player: { x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch },
      edits: [...allEdits.entries()], playerProfiles: [...playerProfiles.entries()]
    };
  };
  function sendWorldSnapshot(conn) {
    if (!conn || !conn.open || role !== 'host' || state === 'menu' || !G.worldSpawn) return false;
    const sent = send(conn, snapshot());
    if (sent) lastWorldSend.set(conn.peer, Date.now());
    return sent;
  }
  function showPlayers() {
    if (!role) { $('mpPlayers').textContent = ''; return; }
    const names = [...remotes.keys()].map(x => x.replace(PREFIX, '').slice(0, 12));
    const total = Math.min(MAX_PLAYERS, names.length + 1);
    const latency = [...peerLatency.values()];
    const ping = latency.length ? Math.round(latency.reduce((a, b) => a + b, 0) / latency.length) + ' ms' : '–';
    $('mpPlayers').textContent = 'Spieler: ' + total + '/' + MAX_PLAYERS + ' · Ping: ' + ping + (names.length ? ' · ' + names.join(', ') : '');
  }
  async function applyWorld(packet, conn) {
    if (role !== 'guest' || !packet || !packet.player) return;
    if (worldApplied) { send(conn, { type: 'world-ack', seed: packet.seed | 0 }); return; }
    if (worldReceived) return;
    worldReceived = true;
    if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; }
    try {
      const savedRows = Array.isArray(packet.playerProfiles) ? packet.playerProfiles : [];
      for (const [id, savedProfile] of savedRows) if (typeof id === 'string' && savedProfile) playerProfiles.set(id, savedProfile);
      if (savedRows.length) persistProfiles();
      const sharedProfile = savedRows.find(row => Array.isArray(row) && row[0] === clientId && row[1] && (row[1].seed | 0) === (packet.seed | 0));
      const profile = (sharedProfile && sharedProfile[1]) || (window.VoxelCraftSave
        ? await window.VoxelCraftSave.loadMultiplayerProfile(packet.seed, clientId)
        : null);
      if (role !== 'guest') return;
      chunks.forEach(freeMesh); resetChunkJobs(); chunks.clear(); allEdits.clear(); dirtyEditKeys.clear();
      resetState();
      SEED = packet.seed | 0;
      G.seedStr = String(packet.seedStr || packet.seed);
      for (const [key, edits] of packet.edits || []) allEdits.set(key, edits);
      begin(true);
      G.t = Number.isFinite(packet.time) ? ((packet.time % 1) + 1) % 1 : G.t;
      W.rain = typeof packet.rain === 'boolean' ? packet.rain : false;
      W.timer = Number.isFinite(packet.weatherTimer) ? Math.max(0, Math.min(600, packet.weatherTimer)) : W.timer;
      G.worldSpawn = packet.spawn || { x: packet.player.x, z: packet.player.z };
      ensureAround(packet.player.x, packet.player.z);
      Object.assign(P, packet.player);
      P.px = P.x; P.py = P.y; P.pz = P.z;
      const restored = profile && window.VoxelCraftSave.restoreMultiplayerProfile(profile);
      if (restored) {
        ensureAround(P.x, P.z);
        say('Welt verbunden · dein persönlicher Spielerstand wurde geladen');
      } else {
        let spawnHash = 2166136261;
        for (let i = 0; i < clientId.length; i++) spawnHash = Math.imul(spawnHash ^ clientId.charCodeAt(i), 16777619) >>> 0;
        const startAngle = (spawnHash % 628319) / 100000;
        let placed = false;
        for (let i = 0; i < 18; i++) {
          const angle = startAngle + i * 2.399963, radius = 2.8 + Math.floor(i / 6) * 1.25;
          const x = packet.player.x + Math.cos(angle) * radius;
          const z = packet.player.z + Math.sin(angle) * radius;
          ensureAround(x, z);
          const y = surfaceY(x, z) + 0.05;
          if (getB(Math.floor(x), Math.floor(y - 0.05), Math.floor(z), 0) === 5 || collides(x, y, z, 0.6, 1.8)) continue;
          P.x = x; P.y = y; P.z = z;
          P.yaw = Math.atan2(-(packet.player.x - x), -(packet.player.z - z));
          placed = true; break;
        }
        if (!placed) {
          P.x = packet.player.x + 3.5; P.z = packet.player.z + 3.5;
          ensureAround(P.x, P.z); P.y = surfaceY(P.x, P.z) + 0.05;
        }
        P.vx = P.vy = P.vz = 0; P.og = false; P.fallMax = P.y;
        P.px = P.x; P.py = P.y; P.pz = P.z;
        addItem(104, 1); addItem(102, 3);
        say('Welt synchronisiert · eigener Spawn und eigenes Inventar bereit');
      }
      if (window.VoxelCraftSave) publishProfile(window.VoxelCraftSave.captureMultiplayerProfile());
      worldApplied = true;
      sentWorld = true;
      send(conn, { type: 'world-ack', seed: packet.seed | 0 });
    } catch (error) {
      worldReceived = false;
      console.error('[VoxelCraft Multiplayer] Welt konnte nicht geladen werden', error);
      say('Welt-Synchronisierung fehlgeschlagen: ' + (error.message || 'unbekannter Fehler'));
    }
  }
  function updateRemote(packet) {
    if (!packet.id || packet.id === localId() || !packet.p) return;
    const p = packet.p;
    if (![p.x, p.y, p.z].every(Number.isFinite) || Math.abs(p.x) > 1000000 || Math.abs(p.y) > 1000000 || Math.abs(p.z) > 1000000) return;
    let mob = remotes.get(packet.id);
    if (!mob) {
      mob = { type: 'zombie', remotePeer: packet.id, remotePlayer: true, x: packet.p.x, y: packet.p.y, z: packet.p.z,
        vx: 0, vy: 0, vz: 0, hp: 20, cd: 0, wt: 0, dx: 0, dz: 0, og: false, hurt: 0, flee: 0,
        fleeX: 0, fleeZ: 0, hitH: false, yaw: 0, walk: 0, swing: 0, action: '', actionTimer: 0,
        fuse: 0, shoot: 1, side: 1, angry: false, moveAmount: 0, heldItem: 0 };
      remotes.set(packet.id, mob);
      mobs.push(mob);
    }
    // Sanftes Interpolieren verhindert Teleportieren bei kleinen Netzwerklatenzen.
    const blend = 0.38;
    mob.x += (p.x - mob.x) * blend;
    mob.y += (p.y - mob.y) * blend;
    mob.z += (p.z - mob.z) * blend;
    mob.yaw += Math.atan2(Math.sin((Number.isFinite(p.yaw) ? p.yaw : 0) - mob.yaw), Math.cos((Number.isFinite(p.yaw) ? p.yaw : 0) - mob.yaw)) * blend;
    const speed = Number.isFinite(p.walk) ? Math.max(0, Math.min(1, p.walk / 6.6)) : 0;
    mob.moveAmount += (speed - (mob.moveAmount || 0)) * 0.48;
    mob.walk += speed * 0.35;
    mob.heldItem = Number.isInteger(p.held) ? p.held : mob.heldItem || 0;
    if (!mobs.includes(mob)) mobs.push(mob); // resetState() kann die sichtbare Liste beim Weltbeitritt geleert haben.
    mob.clientId = packet.clientId || mob.clientId || packet.id;
    mob.sprinting = !!p.sprinting;
    mob.sneaking = !!p.sneaking;
    mob.actionTimer = Math.max(0, (mob.actionTimer || 0) - 0.1);
    mob.swing = Math.max(0, (mob.swing || 0) - 0.12);
    showPlayers();
  }
  function localPlayerPacket() {
    return { type: 'player', id: localId(), clientId, p: {
      x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch,
      walk: Math.hypot(P.vx, P.vz), sprinting: !!P.sprint,
      sneaking: !!(keys.ShiftLeft || keys.ShiftRight), held: inv[hot] ? inv[hot].id : 0
    } };
  }
  function sendPlayerRoster(conn) {
    if (role !== 'host' || state !== 'play' || !conn || !conn.open) return;
    send(conn, localPlayerPacket());
    for (const mob of remotes.values()) {
      if (!mob || !mob.remotePlayer || !mob.remotePeer || mob.remotePeer === conn.peer) continue;
      send(conn, { type: 'player', id: mob.remotePeer, clientId: mob.clientId || mob.remotePeer, p: {
        x: mob.x, y: mob.y, z: mob.z, yaw: mob.yaw || 0, pitch: 0,
        walk: Math.max(0, Math.min(6.6, (mob.moveAmount || 0) * 6.6)),
        sprinting: !!mob.sprinting, sneaking: !!mob.sneaking, held: mob.heldItem || 0
      } });
    }
  }
  function makeMobSnapshot() {
    const rows = [];
    for (const mob of mobs) {
      if (!mob || mob.remotePeer || mob.remotePlayer || !MOBS[mob.type]) continue;
      if (!Number.isSafeInteger(mob.netId)) mob.netId = nextMobNetId++;
      rows.push({ id: mob.netId, type: mob.type, x: mob.x, y: mob.y, z: mob.z,
        yaw: mob.yaw || 0, walk: mob.walk || 0, hp: mob.hp, hurt: mob.hurt || 0,
        fuse: mob.fuse || 0, angry: !!mob.angry, side: mob.side || 1, shoot: mob.shoot || 0 });
    }
    return { type: 'mob-state', seq: ++mobStateSeq, mobs: rows };
  }
  function applyMobSnapshot(packet) {
    if (role !== 'guest' || !Array.isArray(packet.mobs)) return;
    const seen = new Set();
    for (const row of packet.mobs.slice(0, 64)) {
      if (!row || !Number.isSafeInteger(row.id) || row.id < 1 || !MOBS[row.type] ||
          ![row.x, row.y, row.z].every(Number.isFinite) ||
          Math.abs(row.x) > 1000000 || Math.abs(row.y) > 1000000 || Math.abs(row.z) > 1000000) continue;
      const key = String(row.id); seen.add(key);
      let mob = remoteMobs.get(key);
      if (!mob) {
        mob = { type: row.type, x: row.x, y: row.y, z: row.z, vx: 0, vy: 0, vz: 0,
          hp: MOBS[row.type].hp, cd: 0, wt: 0, dx: 0, dz: 0, og: false, hurt: 0,
          flee: 0, fleeX: 0, fleeZ: 0, hitH: false, yaw: row.yaw || 0, walk: row.walk || 0,
          fuse: 0, shoot: 0, side: 1, angry: false, remotePeer: 'mob:' + key,
          remoteNetworkMob: true, netId: row.id };
        remoteMobs.set(key, mob);
        mobs.push(mob);
      } else {
        const blend = mobs.includes(mob) ? 0.48 : 1;
        if (!mobs.includes(mob)) mobs.push(mob);
        mob.x += (row.x - mob.x) * blend;
        mob.y += (row.y - mob.y) * blend;
        mob.z += (row.z - mob.z) * blend;
        mob.yaw += Math.atan2(Math.sin((row.yaw || 0) - mob.yaw), Math.cos((row.yaw || 0) - mob.yaw)) * blend;
        mob.walk = row.walk || 0;
      }
      mob.hp = Number.isFinite(row.hp) ? row.hp : mob.hp;
      mob.hurt = Number.isFinite(row.hurt) ? row.hurt : 0;
      mob.fuse = Number.isFinite(row.fuse) ? row.fuse : 0;
      mob.angry = !!row.angry; mob.side = row.side || 1; mob.shoot = row.shoot || 0;
    }
    for (const [key, mob] of remoteMobs) {
      if (seen.has(key)) continue;
      const index = mobs.indexOf(mob);
      if (index >= 0) mobs.splice(index, 1);
      remoteMobs.delete(key);
    }
  }
  function removeRemote(id) {
    const mob = remotes.get(id);
    if (mob) {
      const n = mobs.indexOf(mob);
      if (n >= 0) mobs.splice(n, 1);
      remotes.delete(id);
    }
    showPlayers();
  }
  function handle(conn, packet) {
    if (!packet || typeof packet !== 'object') return;
    if (packet.type === 'ping') { send(conn, { type: 'pong', nonce: packet.nonce, sentAt: packet.sentAt }); return; }
    if (packet.type === 'pong') {
      const sentAt = pingSentAt.get(conn.peer);
      if (Number.isFinite(sentAt) && packet.nonce === sentAt) {
        peerLatency.set(conn.peer, Math.max(0, Date.now() - sentAt));
        missedPings.set(conn.peer, 0);
        pingSentAt.delete(conn.peer);
      }
      return;
    }
    if (packet.type === 'hello' && role === 'host') {
      rememberProfile(packet.clientId || conn.peer, packet.profile);
      worldAcks.delete(conn.peer);
      lastWorldSend.delete(conn.peer);
      if (state !== 'menu' && G.worldSpawn) {
        sendWorldSnapshot(conn);
        say('Welt wird an einen Spieler übertragen …');
      } else {
        send(conn, { type: 'waiting', message: 'Mit dem Host verbunden. Bitte auf dem Host-Gerät „Neue Welt“ oder „Spielstand fortsetzen“ starten.' });
        say('Ein Spieler wartet · starte „Neue Welt“ oder setze deinen Spielstand fort.');
      }
      return;
    }
    if (packet.type === 'world-ack' && role === 'host') {
      worldAcks.add(conn.peer);
      lastWorldSend.delete(conn.peer);
      sendPlayerRoster(conn);
      say('Welt erfolgreich übertragen · Spieler hat den Empfang bestätigt.');
      return;
    }
    if (packet.type === 'profile' && role === 'host') { rememberProfile(packet.clientId || conn.peer, packet.profile); return; }
    if (packet.type === 'waiting' && role === 'guest') {
      say(packet.message || 'Verbunden · Warte auf die Welt des Hosts …');
      return;
    }
    if (packet.type === 'world' && role === 'guest') { applyWorld(packet, conn); return; }
    if (packet.type === 'world-state' && role === 'guest') {
      if (Number.isFinite(packet.time)) G.t = ((packet.time % 1) + 1) % 1;
      if (typeof packet.rain === 'boolean') W.rain = packet.rain;
      if (Number.isFinite(packet.weatherTimer)) W.timer = Math.max(0, Math.min(600, packet.weatherTimer));
      return;
    }
    if (packet.type === 'mob-state' && role === 'guest') { applyMobSnapshot(packet); return; }
    if (packet.type === 'player') {
      updateRemote(packet);
      if (role === 'host') broadcast(packet, conn.peer);
      return;
    }
    if (packet.type === 'action') {
      const mob = remotes.get(packet.id);
      if (mob && ['break', 'place', 'hit', 'eat', 'drink'].includes(packet.action)) {
        mob.action = packet.action;
        mob.actionTimer = packet.action === 'eat' || packet.action === 'drink' ? 0.9 : 0.62;
        mob.swing = 1;
      }
      if (role === 'host') broadcast(packet, conn.peer);
      return;
    }
    if (packet.type === 'pvp-hit') {
      const attacker = remotes.get(packet.id);
      const addressedToMe = packet.target === clientId || packet.target === localId();
      const senderMatches = packet.id === conn.peer;
      const fresh = Number.isFinite(packet.at) && Math.abs(Date.now() - packet.at) <= 5000;
      if (senderMatches && fresh && attacker && addressedToMe && state === 'play') {
        const dx = P.x - attacker.x, dz = P.z - attacker.z, dist = Math.hypot(dx, dz);
        const facingX = -Math.sin(attacker.yaw), facingZ = -Math.cos(attacker.yaw);
        const facing = dist > 0.001 ? (facingX * dx + facingZ * dz) / dist : 1;
        if (dist <= 4.2 && Math.abs(P.y - attacker.y) <= 2.5 && facing > 0.02 && (Date.now() - (lastPvpHit.get(packet.id) || 0)) > 350) {
          lastPvpHit.set(packet.id, Date.now());
          const damage = Number.isFinite(packet.damage) ? Math.max(1, Math.min(6, packet.damage)) : 3;
          damagePlayer(damage, 'Spielerangriff');
          attacker.action = 'hit'; attacker.actionTimer = 0.62; attacker.swing = 1;
        }
      }
      if (role === 'host') broadcast(packet, conn.peer);
      return;
    }
    if (packet.type === 'block' && (role === 'host' || role === 'guest')) {
      if (![packet.x, packet.y, packet.z, packet.id].every(Number.isFinite) ||
          ![packet.x, packet.y, packet.z, packet.id].every(Number.isInteger) ||
          packet.id < 0 || packet.id >= BLOCKS.length ||
          Math.abs(packet.x) > 1000000 || Math.abs(packet.y) > 1000000 || Math.abs(packet.z) > 1000000) return;
      // Setze auch weit entfernte Edits: setBlock() ignoriert sonst unbekannte Chunks.
      const targetCx = packet.x >> 4, targetCz = packet.z >> 4;
      if (!getChunk(targetCx, targetCz)) genChunk(targetCx, targetCz);
      if (!getChunk(targetCx, targetCz)) return;
      remoteEdit = true;
      try { originalSetBlock(packet.x, packet.y, packet.z, packet.id, true); }
      finally { remoteEdit = false; }
      if (role === 'host') broadcast(packet, conn.peer);
      return;
    }
  }
  function scheduleGuestReconnect(reason) {
    if (role !== 'guest' || !room || reconnectScheduled || netRetries >= MAX_NET_RETRIES) return;
    reconnectScheduled = true;
    netRetries++;
    const delay = Math.min(8000, 1200 * netRetries);
    say((reason || 'Verbindung unterbrochen') + ' · neuer Verbindungsversuch ' + netRetries + '/' + MAX_NET_RETRIES + ' in ' + Math.ceil(delay / 1000) + ' s …');
    if (peer) { const old = peer; peer = null; try { old.destroy(); } catch (_) {} }
    pendingTimer = setTimeout(() => {
      pendingTimer = null; reconnectScheduled = false;
      if (role === 'guest' && room) startJoin(room);
    }, delay);
  }
  function attach(conn) {
    if (!conn || !conn.peer) {
      say('PeerJS hat keine gültige Datenverbindung zurückgegeben.');
      return;
    }
    const id = conn.peer;
    if (links.has(id)) { try { conn.close(); } catch (_) {} return; }
    if (role === 'host' && links.size >= MAX_PLAYERS - 1) {
      try { conn.on('open', () => { send(conn, { type: 'waiting', message: 'Der Raum ist voll (maximal 8 Spieler). Bitte später erneut versuchen.' }); conn.close(); }); } catch (_) {}
      return;
    }
    let opened = false, closed = false;
    const timeout = setTimeout(() => {
      if (opened || closed || conn.open) return;
      closed = true;
      links.delete(id); peerLatency.delete(id); pingSentAt.delete(id);
      say('Zeitüberschreitung: Raum antwortet nicht. Host-Code und Netzwerk prüfen.');
      try { conn.close(); } catch (_) {}
    }, CONNECT_TIMEOUT);

    conn.on('open', () => {
      if (closed) return;
      opened = true;
      clearTimeout(timeout);
      links.set(id, conn);
      missedPings.set(id, 0);
      netRetries = 0; reconnectScheduled = false;
      say(role === 'guest' ? 'Datenkanal offen · fordere Welt an …' : 'Spieler verbunden · ' + id.replace(PREFIX, ''));
      if (role === 'guest') send(conn, { type: 'hello', clientId, profile: localProfile() });
      showPlayers();
    });
    conn.on('data', packet => handle(conn, packet));
    conn.on('close', () => {
      closed = true;
      clearTimeout(timeout);
      links.delete(id); worldAcks.delete(id); lastWorldSend.delete(id); peerLatency.delete(id); pingSentAt.delete(id); missedPings.delete(id);
      removeRemote(id);
      if (role === 'guest') scheduleGuestReconnect('Verbindung zum Host getrennt');
      else say('Spieler hat Verbindung getrennt.');
    });
    conn.on('error', error => {
      closed = true;
      clearTimeout(timeout);
      links.delete(id); worldAcks.delete(id); lastWorldSend.delete(id); peerLatency.delete(id); pingSentAt.delete(id);
      removeRemote(id);
      console.warn('[VoxelCraft Multiplayer] Datenkanalfehler', error);
      say(errorMessage(error, 'Datenverbindung'));
      if (role === 'guest') scheduleGuestReconnect('Datenverbindung fehlgeschlagen');
    });
  }
  function disconnect() {
    role = null; room = ''; reconnectScheduled = false; netRetries = 0;
    if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = null; }
    for (const conn of links.values()) try { conn.close(); } catch (_) {}
    links.clear(); worldAcks.clear(); lastWorldSend.clear(); pingSentAt.clear(); peerLatency.clear(); missedPings.clear(); lastWorldStateAt = 0; lastMobStateAt = 0; mobStateSeq = 0;
    for (const mob of remoteMobs.values()) { const index = mobs.indexOf(mob); if (index >= 0) mobs.splice(index, 1); }
    remoteMobs.clear();
    for (const id of [...remotes.keys()]) removeRemote(id);
    if (peer) {
      const old = peer;
      peer = null;
      try { old.destroy(); } catch (_) {}
    }
    role = null; room = ''; sentWorld = false; worldReceived = false; worldApplied = false; hostAttempts = 0; netRetries = 0; updateRoomDisplay();
  }
  function listenPeer(candidate, stage, retry) {
    candidate.on('disconnected', () => {
      if (peer !== candidate || candidate.destroyed) return;
      say('Signalserver getrennt · versuche erneut zu verbinden …');
      try { candidate.reconnect(); } catch (error) { say(errorMessage(error, 'Reconnect')); }
    });
    candidate.on('error', error => {
      console.error('[VoxelCraft Multiplayer] PeerJS-Fehler', stage, error);
      if (peer !== candidate) return;
      if (stage === 'Raum erstellen' && error && error.type === 'unavailable-id' && hostAttempts < 4) {
        try { candidate.destroy(); } catch (_) {}
        room = makeRoomCode();
        $('mpRoom').value = room;
        updateRoomDisplay();
        say('Raumcode war belegt · neuer Code wird erstellt …');
        pendingTimer = setTimeout(createHostPeer, 400);
        return;
      }
      if (retry && !candidate.open && isNetworkError(error) && netRetries < MAX_NET_RETRIES) {
        netRetries++;
        try { candidate.destroy(); } catch (_) {}
        say('Signalserver nicht erreichbar · neuer Versuch ' + netRetries + '/' + MAX_NET_RETRIES + ' …');
        pendingTimer = setTimeout(retry, 1500 * netRetries);
        return;
      }
      say(errorMessage(error, stage));
    });
    candidate.on('close', () => {
      if (peer === candidate) say('PeerJS-Verbindung geschlossen.');
    });
  }
  async function createHostPeer() {
    await hydrateProfiles();
    hostAttempts++;
    const candidate = new Peer(PREFIX + room, peerOptions());
    peer = candidate;
    say('Raum wird beim PeerJS-Signalserver registriert …');
    let ready = false;
    const timer = setTimeout(() => {
      if (peer === candidate && !ready) say('Keine Antwort vom Signalserver. Prüfe Internet/Firewall (PeerJS nutzt Port 443).');
    }, 15000);
    candidate.on('open', id => {
      ready = true; clearTimeout(timer);
      if (peer !== candidate) return;
      $('mpRoom').value = room;
      updateRoomDisplay();
      say('Raum bereit · Code ' + room + ' · jetzt Neue Welt starten');
      console.info('[VoxelCraft Multiplayer] Host peer id:', id);
    });
    candidate.on('connection', attach);
    listenPeer(candidate, 'Raum erstellen', createHostPeer);
  }
  $('mpHost').addEventListener('click', () => {
    if (typeof Peer === 'undefined') return say('PeerJS wurde nicht geladen. CDN-Verbindung fehlgeschlagen.');
    disconnect();
    role = 'host';
    room = makeRoomCode();
    $('mpRoom').value = room;
    updateRoomDisplay();
    createHostPeer();
  });
  function startJoin(code) {
    const candidate = new Peer(peerOptions());
    peer = candidate;
    say('Verbinde mit PeerJS-Signalserver …');
    let connecting = false;
    const timer = setTimeout(() => {
      if (peer === candidate && !candidate.open) say('PeerJS-Signalserver antwortet nicht. Internetverbindung/Port 443 prüfen.');
    }, 15000);
    candidate.on('open', () => {
      clearTimeout(timer);
      if (peer !== candidate || connecting) return;
      connecting = true;
      say('Signalserver verbunden · suche Raum ' + code + ' …');
      const conn = candidate.connect(PREFIX + code, { reliable: true });
      attach(conn);
    });
    listenPeer(candidate, 'Beitreten', () => { if (role === 'guest') startJoin(code); });
  }
  $('mpJoin').addEventListener('click', () => {
    if (typeof Peer === 'undefined') return say('PeerJS wurde nicht geladen. CDN-Verbindung fehlgeschlagen.');
    const code = $('mpRoom').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 6 || code.length > 8) return say('Bitte einen gültigen Raum-Code mit 6 bis 8 Zeichen eingeben.');
    // Den eigenen Host nicht ersetzen: automatisch einen getrennten Gast-Tab öffnen.
    if (role === 'host' && code === room) {
      const target = new URL(window.location.href);
      target.searchParams.set('join', code);
      target.hash = '';
      const tab = window.open(target.toString(), '_blank');
      if (!tab) return say('Pop-up blockiert · erlaube ein neues Tab für voxelcraft.github.io und versuche es erneut.');
      try { tab.opener = null; } catch (_) {}
      return say('Dein Raum bleibt hier offen · ein zweiter Tab tritt mit Code ' + code + ' bei.');
    }
    disconnect();
    role = 'guest';
    room = code;
    updateRoomDisplay();
    startJoin(code);
  });

  function sendPlayerAction(action, target) {
    if (!peer || !links.size) return;
    if (action === 'pvp-hit') {
      const packet = { type: 'pvp-hit', id: localId(), clientId, target, damage: 3, at: Date.now() };
      if (role === 'host') broadcast(packet);
      else if (role === 'guest') for (const conn of links.values()) send(conn, packet);
      return;
    }
    if (!['break', 'place', 'hit', 'eat', 'drink'].includes(action)) return;
    const packet = { type: 'action', id: localId(), clientId, action, at: Date.now() };
    if (role === 'host') broadcast(packet);
    else if (role === 'guest') for (const conn of links.values()) send(conn, packet);
  }
  const originalBreakBlock = breakBlock;
  breakBlock = function (hit) { const result = originalBreakBlock(hit); sendPlayerAction('break'); return result; };
  const originalPlaceBlock = placeBlock;
  placeBlock = function () { const result = originalPlaceBlock(); if (result) sendPlayerAction('place'); return result; };
  const originalEat = eat;
  eat = function () { const result = originalEat(); if (result) sendPlayerAction('eat'); return result; };
  const originalAttack = attack;
  attack = function () { const before = P.atk; const result = originalAttack(); if (before <= 0 && P.atk > 0) sendPlayerAction('hit'); return result; };

  const originalSetBlock = setBlock;
  setBlock = function (x, y, z, id, record = true) {
    originalSetBlock(x, y, z, id, record);
    if (remoteEdit || !peer || !links.size) return;
    const packet = { type: 'block', x, y, z, id };
    if (role === 'host') broadcast(packet);
    else if (role === 'guest') for (const conn of links.values()) send(conn, packet);
  };

  setInterval(() => {
    if (!peer || !links.size) return;
    const now = Date.now();
    // Regelmäßige RTT-Messung erkennt eingefrorene oder stark verzögerte Verbindungen.
    if (now - lastPingSweep >= 3000) {
      lastPingSweep = now;
      for (const [id, conn] of links) {
        const previousPing = pingSentAt.get(id);
        if (Number.isFinite(previousPing) && now - previousPing > PING_TIMEOUT_MS) {
          const misses = (missedPings.get(id) || 0) + 1;
          missedPings.set(id, misses);
          pingSentAt.delete(id);
          if (misses >= MAX_PING_MISSES) {
            say('Spieler ' + id.replace(PREFIX, '') + ' antwortet nicht · Verbindung wird geschlossen.');
            try { conn.close(); } catch (_) {}
            continue;
          }
        }
        const nonce = now;
        pingSentAt.set(id, nonce);
        send(conn, { type: 'ping', nonce, sentAt: now });
      }
    }
    if (role === 'host') {
      // Gäste dürfen vor dem Weltstart verbinden. Sobald der Host startet,
      // wird das Weltpaket wiederholt, bis der Gast den Empfang bestätigt.
      if (state !== 'menu' && G.worldSpawn) {
        for (const conn of links.values()) {
          if (worldAcks.has(conn.peer)) continue;
          const last = lastWorldSend.get(conn.peer) || 0;
          if (now - last >= WORLD_RESEND_MS) {
            if (sendWorldSnapshot(conn) && !last) say('Welt wird an einen Spieler übertragen …');
          }
        }
        if (state === 'play') {
          broadcast(localPlayerPacket());
          if (now - lastWorldStateAt >= WORLD_STATE_INTERVAL) {
            lastWorldStateAt = now;
            broadcast({ type: 'world-state', time: G.t, rain: W.rain, weatherTimer: W.timer });
          }
          if (now - lastMobStateAt >= MOB_STATE_INTERVAL) {
            lastMobStateAt = now;
            broadcast(makeMobSnapshot());
          }
        }
      }
    } else if (role === 'guest' && state === 'play') {
      const packet = localPlayerPacket();
      for (const conn of links.values()) send(conn, packet);
    }
  }, 100);

  $('mpCopyCode').addEventListener('click', async () => {
    if (!room) return say('Noch kein aktiver Raumcode vorhanden.');
    try {
      await navigator.clipboard.writeText(room);
      say('Raumcode ' + room + ' wurde kopiert.');
    } catch (_) {
      const input = $('mpRoom');
      input.focus(); input.select();
      say('Raumcode ist markiert · kopiere ihn mit Strg+C.');
    }
  });

  window.VoxelCraftMultiplayer = {
    disconnect,
    publishProfile,
    exportArchive: async () => {
      await hydrateProfiles();
      const self = localProfile();
      if (self) playerProfiles.set(clientId, self);
      if (role === 'host') persistProfiles();
      return { roomCode: room || null, role: role || null, clientId, players: [...playerProfiles.entries()] };
    },
    get clientId() { return clientId; },
    get role() { return role; },
    get room() { return room; },
    get connectedPlayers() { return links.size; },
    get maxPlayers() { return MAX_PLAYERS; },
    get averageLatency() { const values = [...peerLatency.values()]; return values.length ? Math.round(values.reduce((a,b) => a+b, 0) / values.length) : null; },
    get connectionDetails() { return [...links.keys()].map(id => ({ peer: id, latency: peerLatency.get(id) ?? null, open: !!links.get(id)?.open })); },
    get peerId() { return peer && peer.id; }
  };
  say('PeerJS-Client v22 bereit · Raumcodes 6–8 Zeichen');
  updateRoomDisplay();
  if (initialJoinCode) {
    const code = initialJoinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('join');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch (_) {}
    if (code.length < 6 || code.length > 8) say('Ungültiger Beitrittslink · Raumcodes müssen 6 bis 8 Zeichen haben.');
    else if (typeof Peer === 'undefined') say('PeerJS wurde nicht geladen. CDN-Verbindung fehlgeschlagen.');
    else {
      role = 'guest'; room = code; $('mpRoom').value = code; updateRoomDisplay();
      say('Trete Raum ' + code + ' bei …');
      startJoin(code);
    }
  }
})();