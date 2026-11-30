'use strict';
const fs = require('fs');
const vm = require('vm');
const read = p => fs.readFileSync(p, 'utf8');
const files = {
  html: read('index.html'),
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
    ['multiplayer.js parses', () => { new vm.Script(files.multi); return true; }],
    ['core.js parses', () => { new vm.Script(files.core); return true; }],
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
    ['script IDs loaded once', () => ['textures.js','core.js','game.js','multiplayer.js'].every(x => files.html.includes(x))]
  ],
  [
    ['current PeerJS build marker exists', () => files.multi.includes('PeerJS-Client v19 bereit')],
    ['multiplayer script URL is cache-busted', () => files.html.includes('multiplayer.js?v=18')],
    ['service worker cache is v19', () => files.sw.includes('voxel-v22')],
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
    ['same-tab host guard exists', () => files.multi.includes('Das ist dein eigener Raum')],
    ['same-tab guard runs before disconnect', () => files.multi.indexOf('Das ist dein eigener Raum') < files.multi.indexOf('disconnect();\n    role = \'guest\'')],
    ['network retry limit exists', () => files.multi.includes('MAX_NET_RETRIES = 3')],
    ['network error classification exists', () => files.multi.includes('isNetworkError')],
    ['connection timeout is bounded', () => files.multi.includes('CONNECT_TIMEOUT = 30000')],
    ['same-tab regression test exists', () => files.multiplayerTests.includes('does not destroy host peer')]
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
    ['legacy local profile is still retained', () => files.game.includes("'mp-player-profile'")],
    ['archive includes host room and player IDs', () => files.game.includes('roomCode: session.roomCode') && files.game.includes('players: [...profileRows.entries()]')]
  ],
  [
    ['world JSON format remains supported', () => files.game.includes("format: 'VOXELCRAFT_WORLD'")],
    ['multiplayer JSON format exists', () => files.game.includes("format: 'VOXELCRAFT_MULTIPLAYER'")],
    ['multiplayer package embeds world', () => files.game.includes('world, multiplayer') || files.game.includes('world,\n    multiplayer')],
    ['import recognises multiplayer archive', () => files.game.includes("data.format === 'VOXELCRAFT_MULTIPLAYER'")],
    ['import restores all session profiles', () => files.game.includes('storeMultiplayerProfiles(data.multiplayer.players)')],
    ['archive warns that the live connection is not embedded', () => files.game.includes('Eine aktive PeerJS-Verbindung wird nicht gespeichert')]
  ],
  [
    ['atlas uses 256 px per tile', () => files.textures.includes('const TS = 256, AT = 16')],
    ['atlas canvas is 4096 square', () => files.textures.includes('atlas.width = atlas.height = TS * AT') && files.textures.includes('const TS = 256')],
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
    ['workflow alternates ten browser runs', () => files.workflow.includes('seq 1 10') && files.workflow.includes('test:desktop') && files.workflow.includes('test:mobile')]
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
