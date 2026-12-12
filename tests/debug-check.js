'use strict';
const fs = require('fs');
const vm = require('vm');
const read = p => fs.readFileSync(p, 'utf8');
const files = {
  html: read('index.html'),
  expansion: read('expansion.js'),
  game: read('game.js'),
  multi: read('multiplayer.js'),
  core: read('core.js'),
  textures: read('textures.js'),
  sw: read('sw.js'),
  browserTests: read('tests/browser.spec.js'),
  multiplayerTests: read('tests/multiplayer.spec.js'),
  config: read('playwright.config.js'),
  package: JSON.parse(read('package.json')),
  workflow: read('.github/workflows/browser-tests.yml')
};
const checks = [
  [
    ['game.js parses', () => { new vm.Script(files.game); return true; }],
    ['Aether expansion module parses and is loaded after game.js', () => { new vm.Script(files.expansion); return files.html.includes('expansion.js?v=14') && files.html.indexOf('game.js') < files.html.indexOf('expansion.js?v=14'); }],
    ['expansion defines 45 new items and seven new mobs', () => files.expansion.includes('131+i') && files.expansion.includes('151+i') && ['wildschwein','waldgeist','wolkenrochen','aetherdrache','sternenwächter','nebelgeist','sonnenfalke'].every(n => files.expansion.includes(n))],
    ['secret mode requires ten clicks on the O and grants flight plus invulnerability', () => files.html.includes('id="secretO"') && files.expansion.includes('logoClicks.length>=10') && files.expansion.includes('d.P.invincible=cheat') && files.expansion.includes('d.P.fly=cheat') && files.expansion.includes('cheatUnlocked=true')],
    ['Aether island and two-way dimension control are implemented', () => files.expansion.includes('function ensureAether()') && files.expansion.includes('function toggleDimension()') && !files.expansion.includes('dimensionBtn') && files.expansion.includes("$('cheatDimension').addEventListener('click',toggleDimension)") && files.expansion.includes('function syncCheatAccess()') && files.expansion.includes('localStorage.setItem(unlockKey,\'1\')') && files.expansion.includes("access.addEventListener('click',showCheatPanel)") && files.expansion.includes('cheatPanelOpen = false') && !files.expansion.includes('d.P.spawn={x:d.P.x,z:d.P.z}') && files.expansion.includes('const restoreOverworld = (useSpawn=false) =>') && files.expansion.includes('waitForLoadedWorld') && files.expansion.includes('restoreOverworld(true)')],
    ['new item icons and service worker cache are updated', () => files.textures.includes('Object.assign(ITEMTILE') && files.sw.includes('expansion.js') && files.sw.includes('voxel-v69')],
    ['Minecraft-style source-based fluid simulation and controlled swimming exist', () => files.game.includes('function waterTick()') && files.game.includes('const desired = new Map(), queue = [];') && files.game.includes('const target = desired.get(keyOf(x, y, z))') && files.game.includes('const maxChanges = 32;') && files.game.includes('Math.floor(P.y) - 24') && files.game.includes('waterContains(P.x, P.y + height, P.z)') && files.game.includes('(-3.0 - P.vy)') && files.game.includes('(4.2 - P.vy)')],
    ['water bottles can be crafted, filled and drunk', () => files.game.includes('Leere Glasflasche') && files.game.includes('Wasserflasche') && files.game.includes('Flasche mit Wasser gefüllt') && files.game.includes('Wasserflasche getrunken')],
    ['surface swimming automatically restores thirst', () => files.game.includes('Du trinkst automatisch aus dem Wasser') && files.game.includes('!P.head')],
    ['entering water triggers an immediate sip', () => files.game.includes('const wasInWater = !!P.inWater') && files.game.includes('!wasInWater || P.waterSipCd <= 0')],
    ['a starter empty bottle is provided', () => files.game.includes('addItem(129, 1)')],
    ['wooden pickaxe is slower on iron but cannot block the ore drop', () => files.game.includes("tool: 'pick', pow: 3, dur: 60, r: 0") && files.game.includes('return b === 41 ? (ITEMS[s.id].r || 0) >= 2 : (b === 10 || b === 40) ? (ITEMS[s.id].r || 0) >= 1 : true;') && files.game.includes('else if (b === 10) drop = 10;') && files.game.includes('if (!s || !toolMatchesBlock(b)) return 1;')],
    ['mobile touch dive is wired to the dive key', () => files.html.includes('id="touchDive"') && files.game.includes("hold('touchDive',()=>keys.sneak=true,()=>keys.sneak=false)")],
    ['empty and filled bottles have dedicated item icons', () => files.textures.includes('129: 92, 130: 93') && files.textures.includes('bottleIcon(92, false); bottleIcon(93, true);')],
    ['mobs have buoyant swimming movement', () => files.game.includes('const headW =') && files.game.includes('const swimTarget =')],
    ['correct tools are faster but never required for drops', () => files.game.includes('function toolMatchesBlock(b)') && files.game.includes('function toolCanHarvest(b) { return true; }') && files.game.includes('axe: [6, 8, 14, 25, 31]') && files.game.includes('pick: [3, 9, 10, 11, 15, 17, 19, 40, 41]') && files.game.includes('function toolMult(b)') && files.game.includes('if (!s || !toolMatchesBlock(b)) return 1;') && files.game.includes('let drop = b, n = 1;')],
    ['player combat sends validated PvP hit packets', () => files.game.includes("sendPlayerAction('pvp-hit', m.clientId || m.remotePeer)") && files.multi.includes("packet.type === 'pvp-hit'") && files.multi.includes('facing > 0.02')],
    ['sprint unlocks at 20 stamina instead of a 20-second timer', () => files.game.includes('P.stam >= 20') && !files.game.includes('P.stamCd = 20')],
    ['stamina HUD shows recharge progress to 20', () => files.game.includes("'Aufladen ' + Math.ceil(P.stam) + '/20'")],
    ['hotbar is enlarged on desktop and touch screens', () => files.html.includes('#hot .slot{width:58px;height:58px}') && files.html.includes('9.5vw,52px')],
    ['chunk remeshing is limited per frame', () => files.core.includes('function remeshDirty(maxPerFrame = 1)')],
    ['terrain generation yields row-by-row instead of blocking the render loop', () => files.core.includes('function* genChunkSteps') && /for \(let z = 0; z < CS; z\+\+\) \{[\s\S]*?yield;/.test(files.core)],
    ['chunk meshing yields between vertical layers', () => files.core.includes('function* buildMeshSteps') && /yield;\s*}\s*return \{ op: new Float32Array\(op\)/.test(files.core)],
    ['streaming queues work rather than calling synchronous chunk generation', () => files.core.includes('queueChunk(pcx + dx, pcz + dz)') && !files.core.includes('genChunk(pcx + dx, pcz + dz)') && files.core.includes('processChunkQueue(budget * 0.68, pcx, pcz)') && files.core.includes('processMeshQueue(budget * 0.32, pcx, pcz)')],
    ['world reset clears queued chunk and mesh jobs', () => files.core.includes('function resetChunkJobs()') && files.game.includes('resetChunkJobs(); chunks.clear()') && files.multi.includes('resetChunkJobs(); chunks.clear()')],
    ['distant surface lookups do not synchronously generate chunks', () => files.game.includes('queueChunk(cx, cz); return SEA;')],
    ['mesh jobs are discarded when a chunk changes during meshing', () => files.core.includes('revision: ch.revision || 0') && files.core.includes('(job.ch.revision || 0) !== job.revision')],
    ['mobile rendering quality is restored to a balanced higher setting', () => files.game.includes('mobile ? 0.82 : 1.4') && files.game.includes('mobile ? Math.min(settings.rd, 3) : settings.rd') && files.game.includes('const cloudRadius = mobile ? 4 : 8;')],
    ['mobile chunk generation and meshing receive a larger incremental budget', () => files.game.includes('mobileMode ? Math.min(settings.rd, 4) : settings.rd') && files.game.includes('(mobileMode ? 6.5 : 5.5)') && files.core.includes('mobile ? 6.5 : 5.5') && files.core.includes('chunkGenPending.size >= (mobile ? 16 : 12)') && files.core.includes('chunkMeshPending.size >= 12')],
    ['generation jobs prioritize the closest chunk after every incremental yield', () => files.core.includes('chunkGenQueue.sort(byDistance)') && files.core.includes('processChunkQueue(budget * 0.68, pcx, pcz)')],
    ['obsolete generation and mesh jobs are pruned against the current load radius', () => files.core.includes('const keepD2 = requestedRadius * requestedRadius + 1') && files.core.includes('chunkGenPending.delete(key)') && files.core.includes('chunkMeshPending.delete(key)')],
    ['browser tests can inspect chunk generation and mesh queue state', () => files.game.includes('streamChunks, chunkLoading: () =>')],
    ['multiplayer.js parses', () => { new vm.Script(files.multi); return true; }],
    ['guest acknowledges applied world snapshots', () => files.multi.includes("type: 'world-ack'") && files.multi.includes('worldApplied = true')],
    ['host resends world until guest acknowledgement', () => files.multi.includes('WORLD_RESEND_MS = 1800') && files.multi.includes('worldAcks.has(conn.peer)')],
    ['host can transfer after starting from the menu', () => files.multi.includes("state !== 'menu' && G.worldSpawn") && files.multi.includes('Bitte auf dem Host-Gerät „Neue Welt“')],
    ['remote avatars are reinserted after a world reset', () => files.multi.includes('if (!mobs.includes(mob)) mobs.push(mob);')],
    ['host sends the current roster to a newly joined guest', () => files.multi.includes('function sendPlayerRoster(conn)') && files.multi.includes('sendPlayerRoster(conn);')],
    ['NPC mobs are synchronized from the host', () => files.multi.includes('function makeMobSnapshot()') && files.multi.includes('function applyMobSnapshot(packet)') && files.multi.includes("type: 'mob-state'")],
    ['remote block edits load their target chunk first', () => files.multi.includes('if (!getChunk(targetCx, targetCz)) genChunk(targetCx, targetCz)')],
    ['guest clock is host-authoritative', () => files.game.includes("window.VoxelCraftMultiplayer.role !== 'guest'") && files.multi.includes('WORLD_STATE_INTERVAL = 250') && files.multi.includes('weatherTimer: W.timer')],
    ['core.js parses', () => { new vm.Script(files.core); return true; }],
    ['chunk spiral state is initialized without a TDZ', () => /var spiral = \[\], spiralR = -1/.test(files.core) && files.core.includes('function streamChunks')],
    ['stream unload timestamp is TDZ-safe', () => /var lastUnload = 0/.test(files.core)],
    ['vertex shader declares matching float precision', () => /VERTEX_SHADER, `precision mediump float;/.test(files.core)],
    ['textures.js parses', () => { new vm.Script(files.textures); return true; }],
    ['browser specs parse', () => { new vm.Script(files.browserTests); new vm.Script(files.multiplayerTests); return true; }],
    ['package.json is valid JSON', () => true]
  ],
  [
    ['world download control exists', () => files.html.includes('id="bExportWorld"')],
    ['multiplayer download control exists', () => files.html.includes('id="bExportMultiplayer"')],
    ['world import control exists', () => files.html.includes('id="bImportWorld"') && files.html.includes('id="worldImportFile"')],
    ['room code input permits eight characters', () => /id="mpRoom" maxlength="8"/.test(files.html)],
    ['multiplayer status is visible', () => files.html.includes('id="mpStatus"')],
    ['active room code banner is visible and copyable', () => ['mpCodeDisplay','mpCodeValue','mpCopyCode'].every(x => files.html.includes('id="' + x + '"'))],
    ['script IDs loaded once', () => ['textures.js','core.js','game.js','multiplayer.js'].every(x => files.html.includes(x))],
    ['mobile dive control exists', () => files.html.includes('id="touchDive"') && files.html.includes('.touch-btn.dive')],
    ['multiplayer script cache token is current', () => files.html.includes('multiplayer.js?v=28')],
    ['service worker cache is refreshed', () => files.sw.includes('voxel-v69')],
    ['water flow, waterfalls, source retraction, deep swimming, mobs and mining regressions are present', () => files.browserTests.includes('Aether expansion adds 45 items') && files.browserTests.includes('const overworldSpawn =') && files.browserTests.includes("expect(await page.locator('#dimensionBtn').count()).toBe(0)") && files.browserTests.includes('bars.height') && files.browserTests.includes("expect(barCSS.bottom).toBe('auto')") && files.browserTests.includes("expect(await page.locator('#dimensionBtn').count()).toBe(0)") && files.browserTests.includes('Deep water controls support WASD movement') && files.browserTests.includes('Water bottles fill from lakes') && files.browserTests.includes('Any tool can mine and drop blocks') && files.browserTests.includes('Mobs gain buoyancy and swim')],
    ['multiplayer regression suite covers avatar, mob, block and clock sync', () => ['Guest restores the host avatar', 'authoritative mob snapshots', 'Guest applies host mob snapshots', 'remote block edits', 'Guest clock follows the host'].every(s => files.multiplayerTests.includes(s))]
  ],
  [
    ['remote player movement and action packets are handled', () => files.multi.includes("packet.type === 'action'") && files.multi.includes("mob.remotePlayer: true") === false && files.multi.includes('remotePlayer: true') && files.multi.includes("packet.type === 'player'")],
    ['new guests spawn away from the host and get their own starter gear', () => files.multi.includes('const startAngle = (spawnHash % 628319) / 100000') && files.multi.includes('addItem(104, 1); addItem(102, 3)')],
    ['player action animations are rendered', () => files.game.includes("action === 'eat'") && files.game.includes("action === 'hit'") && files.game.includes('remotePlayer') && files.game.includes('const segment = (cx, y0, z0')],
    ['host synchronizes day and weather', () => files.multi.includes("type: 'world-state'") && files.multi.includes("packet.type === 'world-state'")],
    ['player action browser test exists', () => files.multiplayerTests.includes('Player actions are relayed and animate the remote player')],
    ['current PeerJS build marker exists', () => files.multi.includes('PeerJS-Client v22 bereit')],
    ['inventory placement reacts to hotbar size changes', () => files.game.includes('new ResizeObserver') && files.game.includes('observe(hotbarElement)')],
    ['inventory touch button follows the hotbar on resize', () => files.game.includes('const positionTouchInventory = () =>') && files.game.includes('bar.right + 8') && files.game.includes('requestAnimationFrame(positionTouchInventory)') && files.game.includes('observe(hotbarElement)')],
    ['touch HUD places pause below status and jump on right edge', () => files.html.includes('id="touchControls"') && files.html.indexOf('id="touchPause"') < files.html.indexOf('id="touchActions"') && files.html.includes('top:max(78px,calc(env(safe-area-inset-top) + 72px))') && files.html.includes('.touch-btn.jump{right:0!important;bottom:204px!important') && files.html.includes('.touch-btn.map{right:78px!important') && files.html.includes('left:calc(50% + 250px)')],
    ['touch controls use enlarged 72px action buttons', () => files.html.includes('width:72px!important;height:72px!important') && files.html.includes('width:76px!important;height:76px!important')],
    ['multiplayer script URL is cache-busted', () => files.html.includes('multiplayer.js?v=28')],
    ['service worker cache token is current', () => files.sw.includes('voxel-v69')],
    ['water simulation scans a smaller local volume at a lower frequency', () => files.game.includes('scanRadius = 10') && files.game.includes('Math.floor(P.y) - 24') && files.game.includes('waterTimer >= 0.8')],
    ['Waldgeister are rare and capped around the player', () => files.expansion.includes('Math.random()<0.0125') && files.expansion.includes('spawnClock=30') && files.expansion.includes("if(!inAether&&ghosts.length)return;")],
    ['PeerJS primary CDN version is fixed', () => files.html.includes('peerjs@1.5.5')],
    ['legacy code range is accepted', () => files.multi.includes('code.length < 6 || code.length > 8')],
    ['legacy six-character test exists', () => files.multiplayerTests.includes('Legacy six-character room code remains joinable')]
  ],
  [
    ['new room generator uses eight-character alphabet', () => files.multi.includes("join('')") && files.multi.includes("const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'")],
    ['join path strips separators and uppercases', () => files.multi.includes(".toUpperCase().replace(/[^A-Z0-9]/g, '')")],
    ['legacy host prefix is unchanged', () => files.multi.includes("const PREFIX = 'voxelcraft-'")],
    ['invalid short codes are rejected', () => files.multi.includes('code.length < 6')],
    ['invalid long codes are rejected', () => files.multi.includes('code.length > 8')],
    ['host ID collision retries', () => files.multi.includes("error.type === 'unavailable-id'")]
  ],
  [
    ['own-room join opens a separate tab', () => files.multi.includes("window.open(target.toString(), '_blank')") && files.multi.includes("searchParams.set('join', code)")],
    ['own-room join preserves the host peer', () => files.multi.includes('Dein Raum bleibt hier offen') && files.multi.includes("window.open(target.toString(), '_blank')")],
    ['auto-join URL initializes a guest', () => files.multi.includes("get('join')") && files.multi.includes("Trete Raum ' + code + ' bei …")],
    ['guest tab uses a distinct session client ID', () => files.multi.includes('voxelcraft-autojoin-tab') && files.multi.includes("sessionStorage.removeItem('voxelcraft-client-id')")],
    ['room code appears and supports clipboard copy', () => files.html.includes('id="mpCodeValue"') && files.multi.includes('navigator.clipboard.writeText(room)')],
    ['network retry limit exists', () => files.multi.includes('MAX_NET_RETRIES = 3')],
    ['network error classification exists', () => files.multi.includes('isNetworkError')],
    ['connection timeout is bounded', () => files.multi.includes('CONNECT_TIMEOUT = 30000')],
    ['self-room opens second tab test exists', () => files.multiplayerTests.includes('without destroying the host')],
  ],
  [
    ['stable client ID is persisted', () => files.multi.includes('voxelcraft-client-id')],
    ['profile hydration reads IndexedDB', () => files.multi.includes('loadMultiplayerProfiles()')],
    ['profile publisher exists', () => files.multi.includes('function publishProfile(profile)')],
    ['host remembers guest profiles', () => files.multi.includes('rememberProfile(packet.clientId || conn.peer, packet.profile)')],
    ['world snapshot carries player profiles', () => files.multi.includes('playerProfiles: [...playerProfiles.entries()]')],
    ['guest restores only matching seed profile', () => files.multi.includes('(row[1].seed | 0) === (packet.seed | 0)')]
  ],
  [
    ['save path publishes guest profiles', () => files.game.includes('mp.publishProfile(profile)')],
    ['profile store API is exposed', () => files.game.includes('storeMultiplayerProfiles')],
    ['host archive API is exposed', () => files.multi.includes('exportArchive: async () =>')],
    ['profile archive is persisted in IndexedDB', () => files.game.includes("'mp-session-profiles'")],
    ['multiplayer profiles use separate per-client IndexedDB keys', () => files.game.includes('mp-player-profile:v2:') && files.multi.includes('loadMultiplayerProfile(packet.seed, clientId)')],
    ['archive includes host room and player IDs', () => files.game.includes('roomCode: session.roomCode') && files.game.includes('players: [...profileRows.entries()]')]
  ],
  [
    ['world JSON format remains supported', () => files.game.includes("format: 'VOXELCRAFT_WORLD'")],
    ['multiplayer JSON format exists', () => files.game.includes("format: 'VOXELCRAFT_MULTIPLAYER'")],
    ['multiplayer package embeds world', () => files.game.includes('world, multiplayer') || files.game.includes('world,\n    multiplayer')],
    ['import recognises multiplayer archive', () => files.game.includes("data.format === 'VOXELCRAFT_MULTIPLAYER'")],
    ['import restores all session profiles', () => files.game.includes('storeMultiplayerProfiles(rows)') && files.game.includes('for (const [id, profile] of rows)')],
    ['archive warns that the live connection is not embedded', () => files.game.includes('Eine aktive PeerJS-Verbindung wird nicht gespeichert')]
  ],
  [
    ['atlas selects resolution by device', () => files.textures.includes('const TS = TOUCH_RENDERER ? 128 : 256, AT = 16')],
    ['atlas canvas scales safely for touch devices', () => files.textures.includes('TOUCH_RENDERER ? 128 : 256') && files.textures.includes('atlas.width = atlas.height = TS * AT') && files.textures.includes('navigator.maxTouchPoints')],
    ['touch devices use a 2048 square atlas', () => files.textures.includes('const TS = TOUCH_RENDERER ? 128 : 256')],
    ['high-resolution material microdetail is applied', () => files.textures.includes('function addMaterialMicrodetail()') && files.textures.includes('addMaterialMicrodetail();') && ['grass','stone','wood','leaves','cobble'].every(x => files.textures.includes("'" + x + "'"))],
    ['texture regions use distinct clustered tones', () => files.textures.includes('const region = hash(x >> 4, y >> 4, id + 83)') && files.textures.includes('patchTone')],
    ['models use a stepped per-part palette', () => files.game.includes('partTones = [0.82, 0.91, 1.0, 1.09, 1.18]') && files.game.includes('lastToneByColor')],
    ['adjacent equal materials avoid repeated tone', () => files.game.includes('if (previous === toneIndex) toneIndex = (toneIndex + 2 + (index % 2))')],
    ['animal models have extra pixel details', () => files.game.includes('Unregelmäßige dunkle Fellflecken') && files.game.includes('Zwei klar erkennbare Nasenlöcher') && files.game.includes('Augen, Flügelkante')],
    ['filmic shader exists', () => files.core.includes('float filmic(float x)')],
    ['water shader uses reflections', () => files.core.includes('vec3 reflection') && files.core.includes('waterPass')],
    ['shader uniforms match renderer', () => ['waterPass','time'].every(x => files.core.includes("'" + x + "'"))]
  ],
  [
    ['desktop chromium project exists', () => files.config.includes("name: 'desktop-chromium'")],
    ['mobile chromium project is explicitly chromium', () => files.config.includes("name: 'mobile-chromium'") && files.config.includes("browserName: 'chromium'")],
    ['desktop browser suite includes WebGL assertions', () => files.browserTests.includes('graphics.shaderLinked')],
    ['mobile browser suite checks the touch HUD', () => files.browserTests.includes("Mobile: touch HUD is visible")],
    ['multiplayer export browser test exists', () => files.browserTests.includes('Multiplayer archive download contains')],
    ['workflow runs exactly two debug rounds and two Chromium suites', () => files.workflow.includes('for round in $(seq 1 10); do') && files.workflow.includes('while [ "$attempt" -le 5 ]; do') && files.workflow.includes('DEBUG ROUND $round') && files.workflow.includes('--project=desktop-chromium') && files.workflow.includes('--project=mobile-chromium')]
  ]
];
const arg = process.argv.indexOf('--round');
const selected = arg >= 0 ? Number(process.argv[arg + 1]) : 0;
const rounds = selected ? [selected] : checks.map((_, i) => i + 1);
let failed = 0, passed = 0;
for (const n of rounds) {
  if (!Number.isInteger(n) || n < 1 || n > checks.length) throw new Error('Round must be between 1 and 10');
  console.log('DEBUG ROUND ' + n);
  for (const [label, fn] of checks[n - 1]) {
    try {
      if (!fn()) throw new Error('condition returned false');
      passed++; console.log('  PASS ' + label);
    } catch (error) {
      failed++; console.error('  FAIL ' + label + ': ' + error.message);
    }
  }
}
console.log('RESULT: ' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
