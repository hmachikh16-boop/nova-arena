const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const main = fs.readFileSync('main.cjs','utf8');
const game = fs.readFileSync('game.js','utf8');
const lock = main.match(/let runtimeUpdateCheck = null;[\s\S]*?async function performRuntimeUpdateCheck\(force = false\)/);
assert.ok(lock, 'single-flight runtime updater missing');
let calls = 0, release;
const context = { performRuntimeUpdateCheck: () => { calls++; return new Promise(r => { release = r; }); } };
vm.createContext(context);
vm.runInContext(lock[0].replace('async function performRuntimeUpdateCheck(force = false)', ''), context);
(async () => {
  const first = context.checkRuntimeUpdates(), second = context.checkRuntimeUpdates();
  assert.equal(first, second, 'concurrent checks must share one promise');
  assert.equal(calls, 1);
  release({ok:true});
  await first;
  assert.match(game,/if\(manualChecking\)return/, 'manual click lock missing');
  assert.match(game,/runtimePending=true;applyRuntimeButton\.hidden=false/, 'downloaded update must remain applicable');
  assert.match(game,/finally\{manualChecking=false;checkButton\.disabled=false;\}/, 'button must recover after errors');
  console.log('Updater regression checks passed');
})().catch(error => { console.error(error); process.exitCode=1; });

const index = fs.readFileSync('index.html','utf8');
const engine = fs.readFileSync('3d/farm3d.js','utf8');
assert.match(index,/runInline\(runtime\.js\)/,'live runtime must be executed with readiness verification');
assert.match(index,/runEmbedded\(\)/,'failed live runtime must fall back to embedded engine');
assert.match(index,/script\.onerror/,'embedded engine load failures must be detected');
assert.match(index,/window\.__terraFarm3dReady===true/,'loader must accept the engine only after its readiness flag is set');
assert.match(engine,/animate\(\);\s*window\.__terraFarm3dReady=true;/,'engine must signal readiness only after animation starts');
console.log('3D engine fallback regression checks passed');
assert.match(index,/window\.addEventListener\('error'/,'3D startup errors must be captured');
assert.match(index,/window\.addEventListener\('unhandledrejection'/,'3D startup promise failures must be captured');
assert.match(index,/تعذر تحميل الملف 3d\/farm3d\.bundle\.js/,'embedded bundle load failures must be recorded');
assert.match(index,/نسخ تفاصيل العطل/,'the player must be able to copy exact startup diagnostics');
assert.match(index,/diagnostics\.errors\.map/,'both live and embedded startup failures must be retained');
console.log('3D startup diagnostics regression checks passed');

const loader = index.slice(index.indexOf('async function loadFarm3dRuntime'), index.indexOf('</script>', index.indexOf('async function loadFarm3dRuntime')));
assert.match(loader,/script\.textContent=js/,'live runtime must be inserted as raw JavaScript without escaped newline wrappers');
assert.doesNotMatch(loader,/script\.text='try \{\\\\n/,'loader must not inject literal backslash-n sequences into JavaScript');
console.log('Live runtime script injection regression checks passed');

assert.doesNotMatch(engine,/\bspotMaterial\b/,'cow creation must not reference the removed undefined spotMaterial');
assert.match(engine,/const tailMaterial=mat\(index%2\?/,'cow tail must use a material defined inside makeCow');
assert.match(engine,/tailStem=part\(new THREE\.CylinderGeometry\([^\n]+tailMaterial/,'cow tail stem must use the locally defined tail material');
assert.match(engine,/tailTuft=part\(new THREE\.SphereGeometry\([^\n]+tailMaterial/,'cow tail tuft must use the locally defined tail material');
console.log('Cow material scope regression checks passed');

// The top HUD must be moved into a real settings drawer, not merely styled for one.
assert.match(engine,/settingsOpen\.className = 'terra-settings-toggle'/,'the settings toggle must be created for existing installations');
assert.match(engine,/settingsPanel\.className = 'terra-settings-panel'/,'the settings drawer must be created when absent');
assert.match(engine,/settingsPanel\.appendChild\(header\)/,'the full top HUD, including the update button, must move inside settings');
assert.match(engine,/settingsOpen\.textContent = '⚙ الإعدادات'/,'the visible replacement control must be the settings button');
assert.match(engine,/settingsPanel\.hidden = true/,'the settings drawer must start hidden');
console.log('Settings drawer migration regression checks passed');

const workflow = fs.readFileSync('.github/workflows/windows-build.yml','utf8');
assert.match(workflow,/for \(\$attempt = 1; \$attempt -le 3; \$attempt\+\+\)/,'release upload must retry transient failures');
assert.match(workflow,/gh release view \$tag --json assets/,'release assets must be checked on GitHub after upload');
assert.match(workflow,/latest\.yml/,'update metadata must be published');
assert.match(workflow,/Release assets were not verified/,'an incomplete release must fail the workflow');
console.log('Release publication regression checks passed');

assert.match(main,/checkRuntimeUpdates\(true\)/,'manual checks must force a verified download');
assert.match(main,/if \(!repair && !force\)/,'same-version updates must only skip verified files on automatic checks');
assert.match(main,/if \(!force && previousManifest/,'manual repair must not reuse cached bytes');
assert.match(main,/check=' \+ Date\.now\(\)/,'manifest requests must bypass stale cache');
assert.match(main,/crypto\.createHash\('sha256'\)\.update\(bytes\)/,'downloaded bytes must be verified');
assert.match(main,/repaired: repair/,'repair result must be reported');
console.log('Manual runtime repair regression checks passed');


// Farm 3D runtime updates are staged and applied on the next normal launch.
assert.doesNotMatch(index, /applyRuntimeUpdate|إعادة تحميل تحسينات المزرعة/, 'the confusing manual farm reload button must not exist');
assert.doesNotMatch(engine, /applyRuntimeUpdate|window\.location\.reload/, 'farm runtime notices must not force a page reload');
assert.match(main, /ستُفعّل تلقائيًا عند فتح اللعبة القادم/, 'the updater must explain automatic next-launch activation');
assert.match(main, /current-runtime\.json/, 'the verified runtime pointer must remain the activation source');
console.log('Farm runtime automatic activation regression checks passed');


// 3D gameplay-only changes must publish the live runtime, not rebuild the Windows installer.
const runtimeWorkflow = fs.readFileSync('.github/workflows/publish-runtime.yml','utf8');
assert.match(runtimeWorkflow,/paths:[\s\S]*- '3d\/farm3d\.js'[\s\S]*- '3d\/farm3d\.css'/,'3D gameplay changes must trigger live runtime publishing');
assert.doesNotMatch(workflow,/      - '3d\/farm3d\.js'/,'3D gameplay changes must not trigger a Windows installer rebuild');
assert.doesNotMatch(workflow,/      - '3d\/farm3d\.css'/,'3D style changes must not trigger a Windows installer rebuild');
assert.match(packageJsonVersion(), /^\d+\.\d+\.\d+$/, 'desktop installer version must be a valid numeric release version');
assert.notEqual(packageJsonVersion(), '0.4.11', 'desktop installer version must be incremented for auto-updater clients');
function packageJsonVersion(){return JSON.parse(fs.readFileSync('package.json','utf8')).version;}
console.log('Runtime-only deployment and installer version regression checks passed');


// The update action must be hidden in expandable settings, never in the game HUD.
const topbar = index.slice(index.indexOf('<header class="topbar"'), index.indexOf('</header>'));
assert.doesNotMatch(topbar, /checkUpdates|تحديث اللعبة/, 'the main HUD must not contain an update button');
assert.match(index, /<details class="settings-details">[\s\S]*?id="checkUpdates"/, 'manual update check must be inside expandable game settings');
assert.match(index, /id="installUpdate"[\s\S]*?hidden/, 'program installation action must remain hidden until downloaded');
assert.match(index, /id="updateStatus"/, 'update status must be shown inside settings');
assert.doesNotMatch(index, /id="updateToast"/, 'the fixed update banner must be removed from the game screen');
assert.match(engine, /\$\('#updateStatus'\)/, 'update messages must target the settings status area');
assert.doesNotMatch(engine, /\$\('#updateToast'\)/, 'update messages must not recreate the floating banner');
console.log('Update controls settings-only regression checks passed');
