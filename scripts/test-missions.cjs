'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('3d/farm3d.js', 'utf8');
const helper = source.match(/function advanceTerraStoryMission\(state, action\) \{[\s\S]*?\n\}/);
assert.ok(helper, 'pure story-mission transition helper must exist');

const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(helper[0] + '\nthis.advance = advanceTerraStoryMission;', sandbox);
const advance = sandbox.advance;
let state = { version: 1, step: 0 };

for (const [action, expectedStep, expectedReward] of [
  ['plow', 1, 25],
  ['plant', 2, 35],
  ['water', 3, 40],
  ['harvest', 4, 55],
  ['sell', 5, 75]
]) {
  const wrong = advance(state, { type: 'not-' + action });
  assert.equal(wrong.advanced, false, 'wrong action must not advance ' + action);
  assert.equal(wrong.state.step, state.step, 'wrong action must preserve progress');
  const result = advance(state, { type: action });
  assert.equal(result.advanced, true, action + ' must advance exactly once');
  assert.equal(result.state.step, expectedStep);
  assert.equal(result.reward, expectedReward);
  state = result.state;
  const duplicate = advance(state, { type: action });
  assert.equal(duplicate.advanced, false, 'duplicate action must not pay twice');
  assert.equal(duplicate.reward, 0);
}
assert.equal(advance(state, { type: 'sell' }).advanced, false, 'completed chapter must stay complete');

const finish = source.slice(source.indexOf('function finishFarmJob('), source.indexOf('function updateFarmJob(', source.indexOf('function finishFarmJob(')));
assert.match(finish, /farmJob=null;window\.dispatchEvent\(new CustomEvent\('terra-farm-job-finished'/, 'completed farm jobs must emit mission progress only after releasing the job lock');
assert.match(source, /game\.storyMissionState = storyState/, 'mission progress must be stored in the existing game save object');
assert.match(source, /if \(storyState\.step === 4 && game\.stock === 0\)/, 'sale objective must only complete after stock is actually sold');
assert.match(source, /window\.addEventListener\('terra-farm-job-finished'/, 'mission progress must listen to confirmed job completion');
console.log('Story mission regression checks passed.');
