'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('3d/farm3d.js', 'utf8');
const htmlSource = fs.readFileSync('3d/farm3d.html', 'utf8');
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

const economyHelpers = source.match(/function normalizeTerraCropInventory\(raw, stock\) \{[\s\S]*?\n\}/);
const consumeHelper = source.match(/function consumeTerraCropInventory\(raw, legacy, quantity\) \{[\s\S]*?\n\}/);
assert.ok(economyHelpers && consumeHelper, 'crop inventory migration and consumption helpers must exist');
const economySandbox = {};
vm.createContext(economySandbox);
vm.runInContext(economyHelpers[0] + '\n' + consumeHelper[0] + '\nthis.normalize=normalizeTerraCropInventory;this.consume=consumeTerraCropInventory;', economySandbox);
const migrated = economySandbox.normalize({ wheat: 2, carrot: 1, pumpkin: 9 }, 7);
assert.deepEqual(JSON.parse(JSON.stringify(migrated)), { items: { wheat: 2, carrot: 1, pumpkin: 4 }, legacy: 0 }, 'legacy saves must preserve total stock without exceeding it');
const oldSave = economySandbox.normalize(undefined, 6);
assert.deepEqual(JSON.parse(JSON.stringify(oldSave)), { items: { wheat: 0, carrot: 0, pumpkin: 0 }, legacy: 6 }, 'pre-inventory stock must remain sellable');
const consumed = economySandbox.consume({ wheat: 2, carrot: 3, pumpkin: 1 }, 1, 4);
assert.deepEqual(JSON.parse(JSON.stringify(consumed)), { items: { wheat: 0, carrot: 2, pumpkin: 1 }, legacy: 0, consumed: 4 }, 'market orders must consume exact quantities without losing inventory');
const oversell = economySandbox.consume({ wheat: 1, carrot: 0, pumpkin: 0 }, 0, 4);
assert.equal(oversell.consumed, 1, 'inventory consumption must report shortage instead of creating stock');
assert.match(source, /game\.cropInventory\[p\.kind\]=\(game\.cropInventory\[p\.kind\]\|\|0\)\+1/, 'single-plot harvest must record the actual crop type');
assert.match(source, /inventoryText\.textContent=\['wheat','carrot','pumpkin'\]/, 'market must display per-crop stock');
console.log('Crop inventory and legacy-save regression checks passed.');

assert.match(source, /id="terraMarketInventory"/, 'market panel must contain the inventory display element');
assert.match(source, /inventoryText\.textContent=\['wheat','carrot','pumpkin'\]/, 'market panel must render separate crop quantities');
assert.match(source, /inventoryAfter\.consumed!==order\.quantity/, 'market delivery must reject a quantity shortfall');
assert.match(source, /game\.cropInventory=\{wheat:0,carrot:0,pumpkin:0\};game\.legacyStock=0/, 'selling all crops must clear the tracked inventory only after a successful sale');
assert.match(source, /game\.cropInventory\[p\.kind\]=\(game\.cropInventory\[p\.kind\]\|\|0\)\+1/, 'manual harvest must count the actual crop kind');
assert.match(source, /game\.cropInventory\[p\.kind in crops\?p\.kind:'wheat'\]=\(game\.cropInventory\[p\.kind in crops\?p\.kind:'wheat'\]\|\|0\)\+1/, 'bulk harvest must count each plot crop kind');
console.log('Market inventory UI and harvest integration regression checks passed.');

assert.match(source, /installTerraEconomyDock/, 'economy interface must be installed in the live runtime');
assert.match(source, /id="terraStockWheat"/, 'economy panel must show wheat inventory');
assert.match(source, /id="terraStockCarrot"/, 'economy panel must show carrot inventory');
assert.match(source, /id="terraStockPumpkin"/, 'economy panel must show pumpkin inventory');
assert.match(source, /id="terraOpenMarket"/, 'economy panel must provide a market action');
assert.match(source, /directSell=legacy&&legacy\.querySelector\('#sellCrops'\)/, 'redesign must preserve the original direct-sell button and its click handler');
assert.match(source, /panel\.querySelector\('#terraDirectSell'\)\.appendChild\(directSell\)/, 'original sell control must be moved, not recreated');
assert.match(source, /panel\.querySelector\('#terraStockTotal'\)\.textContent=game\.stock\|\|0/, 'total stock must update with the live HUD');
console.log('Economy interface integration regression checks passed.');


assert.match(fs.readFileSync('3d/farm3d.html', 'utf8'), /id="settingsPanel"[\s\S]*<header class="topbar">/, 'former top HUD must live inside the settings panel');
assert.match(fs.readFileSync('3d/farm3d.html', 'utf8'), /id="openSettings"/, 'main interface must expose a settings toggle instead of the top HUD');
assert.match(source, /function setSettingsOpen\(open\)/, 'settings drawer must have an explicit open/close controller');
assert.match(source, /settingsClose\.addEventListener\('click'/, 'settings drawer must be closable');
assert.match(source, /event\.key === 'Escape'[\s\S]*setSettingsOpen\(false\)/, 'Escape must close the settings drawer');
assert.match(source, /querySelector\('\.terra-settings-toggle'\)/, 'market overlays must position relative to the compact settings control, not the removed header');
console.log('Settings relocation regression checks passed.');


// Unified farm-building progression regression checks.
assert.match(source, /FARM_BUILDING_DEFS=/, 'all farm buildings must share one progression definition');
assert.match(source, /function farmBuildingKey\(name\)/, 'every building must resolve to a stable progression key');
assert.match(source, /function farmBuildingUpgradeCost\(key\)/, 'building upgrades must use a predictable cost curve');
assert.match(source, /function upgradeFarmBuilding\(key\)/, 'building upgrades must have one validated transaction path');
assert.match(source, /game\.buildingLevels=\{farmhouse:1,barn:1,coop:1,orchard:game\.pomegranateOrchardOwned\?1:0,cattle:game\.cattleFarmOwned\?1:0,mill:game\.millOwned\?1:0,bakery:game\.bakeryOwned\?1:0,dairy:game\.dairyOwned\?1:0,oilPress:game\.oilPressOwned\?1:0,jamKitchen:game\.jamKitchenOwned\?1:0\}/, 'old saves must receive safe defaults for every real building');
assert.match(source, /harvestValue=Math\.round\(crop\.value\*\(1\+Math\.max\(0,farmBuildingLevel\('barn'\)-1\)\*\.06\)\)/, 'barn upgrades must affect crop value');
assert.match(source, /productUnits=1\+\(a\.type==='chicken'\?Math\.floor\(Math\.max\(0,farmBuildingLevel\('coop'\)-1\)\/2\):0\)/, 'coop upgrades must affect egg production');
assert.match(source, /farmBuildingLevel\('farmhouse'\)-1\)\*8/, 'farmhouse upgrades must provide daily income');
assert.match(source, /farmBuildingLevel\('orchard'\)-1\)\*\.05/, 'orchard upgrades must improve market rewards');
assert.match(source, /farmBuildingLevel\('cattle'\)-1\)\*\.1/, 'cattle-farm upgrades must improve collected milk');
console.log('Unified farm-building progression regression checks passed.');


// Real production-building regression checks: models, purchase state, recipes and sales.
assert.match(source, /function addGrainMill\(x,z\)/, 'grain mill must be a real 3D scene object');
assert.match(source, /function addCountryBakery\(x,z\)/, 'bakery must be a real 3D scene object');
assert.match(source, /addGrainMill\(-27,-8\.8\);addCountryBakery\(-19\.2,-8\.8\)/, 'both new buildings must be placed in the farm world');
assert.match(source, /millOwned:false,bakeryOwned:false,dairyOwned:false,oilPressOwned:false,jamKitchenOwned:false,pomegranates:0,products:\{cheese:0,pumpkinOil:0,jam:0\},flour:0,bread:0/, 'new building and processed-goods state must start safely');
assert.match(source, /function buyFarmBuilding\(key\)/, 'new buildings must have an actual purchase transaction');
assert.match(source, /game\.cropInventory\.wheat<3/, 'mill must reject production without three wheat');
assert.match(source, /game\.flour\+=1/, 'mill must create stored flour');
assert.match(source, /game\.flour<2\|\|game\.animalGoods\.eggs<1/, 'bakery must require two flour and one egg');
assert.match(source, /game\.bread\+=2/, 'bakery must create stored bread');
assert.match(source, /function sellBakeryBread\(\)/, 'bakery bread must have a real sale transaction');
assert.match(source, /game\.money\+=value/, 'bread sales must pay the player');
assert.match(source, /farm-building-buy/, 'building panel must expose purchase action');
assert.match(source, /farm-building-action/, 'building panel must expose production action');
assert.match(source, /farm-building-sell/, 'building panel must expose product sale action');
console.log('Real production-building gameplay regression checks passed.');


// Phase 1 production economy: new workshops, recipes, safe legacy migration and sales.
const productionStateHelper = source.match(/function normalizeTerraProductionState\(raw\)\{[\s\S]*?\n\}/);
assert.ok(productionStateHelper, 'production inventory migration helper must exist');
const productionSandbox = {};
vm.createContext(productionSandbox);
vm.runInContext(productionStateHelper[0] + '\nthis.normalize=normalizeTerraProductionState;', productionSandbox);
assert.deepEqual(JSON.parse(JSON.stringify(productionSandbox.normalize({pomegranates:4,products:{cheese:2,pumpkinOil:3,jam:1}}))), {
  pomegranates:4, products:{cheese:2,pumpkinOil:3,jam:1}
}, 'production inventory must survive save loading');
assert.deepEqual(JSON.parse(JSON.stringify(productionSandbox.normalize({pomegranates:-9,products:{cheese:-1,pumpkinOil:'bad',jam:2.5}}))), {
  pomegranates:0, products:{cheese:0,pumpkinOil:0,jam:0}
}, 'invalid or negative production inventory must normalize to zero');
for (const [key,label] of [['dairy','معمل الألبان'],['oilPress','معصرة الزيوت'],['jamKitchen','مطبخ المربى']]) {
  assert.match(source, new RegExp(key + ':\\{label:'), key + ' must have a real building definition');
  assert.match(source, new RegExp("addProductionWorkshop\\([^;]+,'"+key+"'\\)"), key + ' must be placed in the 3D world');
}
assert.match(source, /function addProductionWorkshop\(x,z,key\)/, 'new production buildings must have actual 3D models');
assert.match(source, /game\.animalGoods\.milk-=2;game\.products\.cheese\+=1/, 'dairy must consume milk and create cheese');
assert.match(source, /game\.cropInventory\.pumpkin-=2;game\.stock=Math\.max\(0,game\.stock-2\);game\.stockValue=Math\.max\(0,game\.stockValue-48\);game\.products\.pumpkinOil\+=1/, 'oil press must consume pumpkin stock and create oil');
assert.match(source, /game\.pomegranates-=2;game\.products\.jam\+=1/, 'jam kitchen must consume orchard fruit and create jam');
assert.match(source, /game\.pomegranates\+=2\+Math\.max\(0,farmBuildingLevel\('orchard'\)-1\)/, 'owned pomegranate orchard must replenish fruit each game day');
assert.match(source, /function sellProductionGoods\(key\)/, 'all finished goods must have a real selling transaction');
assert.match(source, /dairy:\{count:game\.products\.cheese,price:65/, 'cheese must have a defined sale value');
assert.match(source, /oilPress:\{count:game\.products\.pumpkinOil,price:58/, 'oil must have a defined sale value');
assert.match(source, /jamKitchen:\{count:game\.products\.jam,price:48/, 'jam must have a defined sale value');
assert.match(source, /const productionKeys=\['mill','bakery','dairy','oilPress','jamKitchen'\]/, 'new production workshops must expose working action controls');
console.log('Phase 1 production building and economy regression checks passed.');


// Phase four: persistent tool upgrades and working automatic irrigation.
const irrigationHelper = source.match(/function applyTerraIrrigation\(plots,level,isReady\)\{[\s\S]*?\n\}/);
const compostHelper = source.match(/function terraCompostAmount\(level\)\{[\s\S]*?\n\}/);
assert.ok(irrigationHelper && compostHelper, 'phase four gameplay helpers must exist');
const toolsSandbox = {};
vm.createContext(toolsSandbox);
vm.runInContext(irrigationHelper[0] + '\n' + compostHelper[0] + '\nthis.irrigate=applyTerraIrrigation;this.compost=terraCompostAmount;', toolsSandbox);
const plots = Array.from({length:20}, (_,i)=>({crop:true,water:0,ripe:i===2}));
assert.equal(toolsSandbox.irrigate(plots,0,p=>p.ripe),0,'level zero must not auto-water');
assert.equal(toolsSandbox.irrigate(plots,1,p=>p.ripe),12,'level one must water at most twelve unripe crops');
assert.equal(plots.filter(p=>p.water===1).length,12,'level one must actually mark watered crops');
assert.equal(plots[2].water,0,'ripe crops must not consume irrigation capacity');
const allPlots = Array.from({length:20}, (_,i)=>({crop:true,water:0,ripe:i===2}));
assert.equal(toolsSandbox.irrigate(allPlots,2,p=>p.ripe),19,'level two must water every unripe crop');
assert.equal(allPlots[2].water,0,'level two must leave ripe crops untouched');
assert.equal(toolsSandbox.compost(0),35,'base compost must restore 35 fertility');
assert.equal(toolsSandbox.compost(1),50,'first fertilizer upgrade must restore 50 fertility');
assert.equal(toolsSandbox.compost(2),65,'second fertilizer upgrade must restore 65 fertility');
assert.match(source, /game\.irrigationLevel=Number\.isInteger\(game\.irrigationLevel\)/, 'irrigation level must migrate safely into existing saves');
assert.match(source, /game\.toolUpgrades=\{fertilizer:0/, 'tool upgrade levels must have backward-compatible save defaults');
assert.match(source, /applyTerraIrrigation\(game\.plots,game\.irrigationLevel,isRipe\)/, 'automatic irrigation must run before daily crop growth');
assert.match(source, /p\.fertility=Math\.min\(100,p\.fertility\+terraCompostAmount\(game\.toolUpgrades\.fertilizer\)\)/, 'fertilizer upgrade must affect actual soil restoration');
assert.match(source, /installTerraToolsAndIrrigation/, 'phase four upgrade interface must be installed');
assert.match(source, /game\.money-=cost/, 'tool upgrades must charge the player');
assert.match(source, /save\(\);updateHud\(\);render\(\)/, 'tool purchases must save and refresh the game');
console.log('Phase four tool and irrigation regression checks passed.');


const orchardNormalize = source.match(/function normalizeTerraFruitOrchard\(raw\)\s*\{[\s\S]*?\n\}/);
const orchardAdvance = source.match(/function advanceTerraFruitOrchard\(raw\)\s*\{[\s\S]*?\n\}/);
const orchardHarvestHelper = source.match(/function harvestTerraFruitOrchard\(raw\)\s*\{[\s\S]*?\n\}/);
assert.ok(orchardNormalize && orchardAdvance && orchardHarvestHelper, 'fruit orchard gameplay helpers must exist');
const orchardSandbox = {};
vm.createContext(orchardSandbox);
vm.runInContext(orchardNormalize[0] + '\n' + orchardAdvance[0] + '\n' + orchardHarvestHelper[0] +
  '\nthis.normalize=normalizeTerraFruitOrchard;this.advance=advanceTerraFruitOrchard;this.harvest=harvestTerraFruitOrchard;', orchardSandbox);
const legacyOrchard = orchardSandbox.normalize({ trees: [{ kind: 'apple', age: 2, fruit: 1 }, { kind: 'invalid', age: 9 }], fruit: { apple: 3 }, honey: 2, apiaryOwned: true, apiaryLevel: 2 });
assert.deepEqual(JSON.parse(JSON.stringify(legacyOrchard)), { trees: [{ kind: 'apple', age: 2, fruit: 1 }], fruit: { apple: 3, olive: 0 }, honey: 2, apiaryOwned: true, apiaryLevel: 2 }, 'orchard migration must preserve valid trees, stored fruit, honey and apiary upgrades');
const orchardDay = orchardSandbox.advance({ trees: [{ kind: 'apple', age: 2, fruit: 0 }, { kind: 'olive', age: 3, fruit: 0 }], fruit: { apple: 0, olive: 0 }, honey: 0, apiaryOwned: true, apiaryLevel: 2 });
assert.equal(orchardDay.produced.apple, 2, 'mature apple tree must produce two fruits per day');
assert.equal(orchardDay.produced.olive, 2, 'mature olive tree must produce two fruits per day');
assert.equal(orchardDay.honeyProduced, 2, 'level two apiary with two mature trees must produce two honey per day');
assert.equal(orchardDay.state.honey, 2, 'honey production must persist in orchard state');
const orchardHarvest = orchardSandbox.harvest({ trees: [{ kind: 'apple', age: 3, fruit: 4 }, { kind: 'olive', age: 4, fruit: 2 }], fruit: { apple: 3, olive: 1 }, honey: 5 });
assert.deepEqual(JSON.parse(JSON.stringify(orchardHarvest.harvested)), { apple: 7, olive: 3 }, 'harvest must combine stored fruit and ripe tree fruit without losing stock');
assert.equal(orchardHarvest.total, 10);
assert.equal(orchardHarvest.state.trees.reduce((sum, tree) => sum + tree.fruit, 0), 0, 'harvested tree fruit must not be duplicated on the next harvest');
assert.match(source, /data-terra-tree="apple"/, 'orchard must expose an actual apple sapling purchase action');
assert.match(source, /data-terra-fruit="apiary"/, 'orchard must expose an actual apiary construction action');
assert.match(source, /nextDay\.addEventListener\('click',[\s\S]*advanceTerraFruitOrchard/, 'fruit trees and apiary must advance with in-game days');
console.log('Fruit orchard and apiary regression checks passed.');


// Phase six: persistent timed packing, ingredient consumption and shipment contracts.
const logisticsNormalize=source.match(/function normalizeTerraLogistics\(raw\)\{[\s\S]*?\n\}/);
const packingStart=source.match(/function startTerraPackingJob\(raw,recipe,inventory\)\{[\s\S]*?\n\}/);
const packingAdvance=source.match(/function advanceTerraPackingJob\(raw\)\{[\s\S]*?\n\}/);
const contractDeliver=source.match(/function deliverTerraTradeContract\(raw,contract,inventory\)\{[\s\S]*?\n\}/);
assert.ok(logisticsNormalize&&packingStart&&packingAdvance&&contractDeliver,'phase six logistics helpers must exist');
const logisticsSandbox={};vm.createContext(logisticsSandbox);
vm.runInContext([logisticsNormalize[0],packingStart[0],packingAdvance[0],contractDeliver[0],
 'this.normalize=normalizeTerraLogistics;this.start=startTerraPackingJob;this.advance=advanceTerraPackingJob;this.deliver=deliverTerraTradeContract;'].join('\n'),logisticsSandbox);
assert.deepEqual(JSON.parse(JSON.stringify(logisticsSandbox.normalize({completed:-2,premiumCrates:3,honeyCrates:1,job:{recipe:'premiumCrate',daysLeft:2}}))),{version:1,completed:0,premiumCrates:3,honeyCrates:1,job:{recipe:'premiumCrate',daysLeft:2}},'logistics save migration must sanitize counters and preserve a valid active job');
const ingredients={bread:4,cheese:2,jam:1,honey:2};
const started=logisticsSandbox.start({},'premiumCrate',ingredients);
assert.equal(started.ok,true,'packing must start when all inputs exist');
assert.deepEqual(JSON.parse(JSON.stringify(started.consumed)),{bread:2,cheese:1},'packing must consume exact recipe inputs');
assert.equal(ingredients.bread,2);assert.equal(ingredients.cheese,1);
assert.equal(logisticsSandbox.start(started.state,'honeyCrate',ingredients).reason,'busy','only one packing job may run at a time');
const firstDay=logisticsSandbox.advance(started.state);
assert.equal(firstDay.finished,null);assert.equal(firstDay.state.job.daysLeft,1,'premium packing must take two in-game days');
const secondDay=logisticsSandbox.advance(firstDay.state);
assert.equal(secondDay.finished,'premiumCrate');assert.equal(secondDay.state.premiumCrates,1);assert.equal(secondDay.state.job,null,'finished packing must clear the active job');
const missing=logisticsSandbox.deliver(secondDay.state,{item:'premiumCrates',quantity:2,reward:420},{premiumCrates:1});
assert.equal(missing.ok,false);assert.equal(missing.reason,'shortage','incomplete shipments must be rejected');
const shipped=logisticsSandbox.deliver(secondDay.state,{item:'premiumCrates',quantity:1,reward:420},{premiumCrates:1});
assert.equal(shipped.ok,true);assert.equal(shipped.reward,420);assert.equal(shipped.state.completed,1);
assert.equal(source.includes('installTerraTradeLogistics'),true,'phase six logistics interface must be installed');
assert.match(source,/data-terra-pack="premiumCrate"/,'premium packing must have a working UI action');
assert.match(source,/terraContractDeliver/,'shipment delivery must be exposed in the UI');
console.log('Phase six timed production and trade contract regression checks passed.');
 
// Phase seven: persistent land unlocks, safe migration and 60 real new plots per parcel.
const landNormalize=source.match(/function normalizeTerraLandExpansion\(raw\)\s*\{[\s\S]*?\n\}/);
const landPlots=source.match(/function createTerraLandPlots\(existing,count\)\s*\{[\s\S]*?\n\}/);
assert.ok(landNormalize&&landPlots,'land expansion helpers must exist');
const landSandbox={};vm.createContext(landSandbox);
vm.runInContext(landNormalize[0]+'\n'+landPlots[0]+'\nthis.normalize=normalizeTerraLandExpansion;this.create=createTerraLandPlots;',landSandbox);
assert.deepEqual(JSON.parse(JSON.stringify(landSandbox.normalize({level:1}))),{level:1},'one unlocked parcel must survive save migration');
assert.deepEqual(JSON.parse(JSON.stringify(landSandbox.normalize({level:99}))),{level:2},'expansion level must be capped at two');
assert.deepEqual(JSON.parse(JSON.stringify(landSandbox.normalize({level:-4}))),{level:0},'negative expansion levels must reset safely');
const firstParcel=landSandbox.create(Array.from({length:120},()=>({crop:false})),60);
assert.equal(firstParcel.length,60,'each purchased parcel must create sixty playable plots');
assert.equal(firstParcel[0].id,120);assert.equal(firstParcel[59].id,179);
assert.ok(firstParcel.every(p=>!p.crop&&!p.tilled&&p.fertility===100),'new plots must start as usable, clean farmland');
assert.match(source,/game\.landExpansion=normalizeTerraLandExpansion\(game\.landExpansion\)/,'land ownership must migrate safely into old saves');
assert.match(source,/saved\.plots\.length<=240/,'expanded plot saves must be accepted on reload');
assert.match(source,/installTerraLandExpansion/,'land expansion UI must be installed');
assert.match(source,/terraLandUnlock/,'player must have a real purchase action for new land');
assert.match(source,/game\.plots\.push\(\.\.\.newPlots\)/,'buying land must add persistent playable plots to the game state');
assert.match(source,/plotViews\[index\]=\{group,row:-1\}/,'new plots must have actual selectable 3D field views');
assert.match(source,/for\(let parcel=1;parcel<=game\.landExpansion\.level;parcel\+\+\)addParcelVisuals\(parcel\)/,'reloading a level-two save must rebuild both unlocked land parcels');
console.log('Phase seven land expansion regression checks passed.');
 
// Phase eight: persistent lifetime stats, one-time achievements and reward anti-duplication.
const achievementNormalize=source.match(/function normalizeTerraAchievementState\(raw\)\s*\{[\s\S]*?\n\}/);
const achievementApply=source.match(/function applyTerraAchievementAction\(raw,action\)\s*\{[\s\S]*?\n\}/);
assert.ok(achievementNormalize&&achievementApply,'achievement migration and action helpers must exist');
const achievementSandbox={};vm.createContext(achievementSandbox);
vm.runInContext(achievementNormalize[0]+'\n'+achievementApply[0]+'\nthis.normalize=normalizeTerraAchievementState;this.apply=applyTerraAchievementAction;',achievementSandbox);
assert.deepEqual(JSON.parse(JSON.stringify(achievementSandbox.normalize({stats:{days:3,fruitHarvested:12},claimed:['first_tree','unknown']}))),{version:1,stats:{days:3,fruitHarvested:12,treesPlanted:0,sales:0,unitsSold:0,deliveries:0,upgrades:0,parcels:0},claimed:['first_tree']},'achievement save migration must preserve valid lifetime stats and discard unknown ids');
let achievement=achievementSandbox.apply({}, {type:'orchard_plant',completed:1});
assert.equal(achievement.state.stats.treesPlanted,1);assert.deepEqual(JSON.parse(JSON.stringify(achievement.unlocked)),[{id:'first_tree',reward:50,name:'أول غرسة'}]);
achievement=achievementSandbox.apply(achievement.state,{type:'orchard_plant',completed:1});
assert.equal(achievement.unlocked.length,0,'claimed achievement rewards must never be paid twice');
achievement=achievementSandbox.apply(achievement.state,{type:'market',completed:1,quantity:3});
assert.equal(achievement.state.stats.deliveries,1);assert.equal(achievement.state.stats.unitsSold,3);
achievement=achievementSandbox.apply(achievement.state,{type:'land_expansion',level:1});
assert.ok(achievement.state.claimed.includes('first_expansion'));
achievement=achievementSandbox.apply(achievement.state,{type:'day_advanced',completed:7});
assert.ok(achievement.state.claimed.includes('seven_days'));
assert.match(source,/installTerraAchievements/,'achievement and statistics interface must be installed');
assert.match(source,/terra-farm-progression-action',event=>apply\(event\.detail\)/,'actual farm actions must feed lifetime statistics');
console.log('Phase eight achievement and lifetime-statistics regression checks passed.');
 
// Phase nine: lightweight 3D bird flock and continuous wing-flap animation.
assert.match(source,/const birdBodyGeometry=new THREE\.SphereGeometry/,'new ambient bird models must use real 3D geometry');
assert.match(source,/const birds=\[\]/,'ambient flock must be represented as actual scene objects');
assert.match(source,/birds\.forEach\(\(b\)=>\{const p=t\*\.16\+b\.phase/,'birds must move continuously during the render loop');
assert.match(source,/b\.wings\.forEach\(w=>\{w\.mesh\.rotation\.z=w\.side\*flap\}\)/,'bird wings must animate rather than remain static');
console.log('Phase nine ambient animation regression checks passed.');





// Camera framing: keep the real playable island bounds close to the farm scale.
assert.match(source,/const ISLAND_WIDTH=180,ISLAND_DEPTH=150;/,'island dimensions must match the playable farm and expansion area');
assert.match(source,/const CAMERA_STORAGE_KEY='terra-verde-camera-v6';/,'old saved camera framing must be invalidated after the scale correction');
assert.match(source,/controls\.minZoom=\.04/,'camera zoom-out must remain bounded so the island cannot become effectively invisible');
assert.match(source,/for\(const x of \[-ISLAND_HALF_WIDTH-12,ISLAND_HALF_WIDTH\+12\]\)for\(const z of \[-ISLAND_HALF_DEPTH-12,ISLAND_HALF_DEPTH\+12\]\)/,'initial camera fit must frame the island edge rather than the oversized ground plane');

// Phase ten: fishing bait, daily catch cap, inventory persistence and one-time sale.
const fishingNormalize=source.match(/function normalizeTerraFishing\(raw,day\)\s*\{[\s\S]*?\n\}/);
const fishingBuy=source.match(/function buyTerraFishingBait\(raw,money,quantity,day\)\s*\{[\s\S]*?\n\}/);
const fishingCatch=source.match(/function catchTerraFish\(raw,fishKey,day\)\s*\{[\s\S]*?\n\}/);
const fishingSell=source.match(/function sellTerraFish\(raw,day\)\s*\{[\s\S]*?\n\}/);
assert.ok(fishingNormalize&&fishingBuy&&fishingCatch&&fishingSell,'fishing economy helpers must exist');
const fishingTypes=source.match(/const TERRA_FISH_TYPES=\{[\s\S]*?\};/);
assert.ok(fishingTypes,'fish catalogue must exist');
const fishingSandbox={};vm.createContext(fishingSandbox);
vm.runInContext([fishingTypes[0],fishingNormalize[0],fishingBuy[0],fishingCatch[0],fishingSell[0],'this.normalize=normalizeTerraFishing;this.buy=buyTerraFishingBait;this.catchFish=catchTerraFish;this.sell=sellTerraFish;'].join('\n'),fishingSandbox);
assert.deepEqual(JSON.parse(JSON.stringify(fishingSandbox.normalize({bait:-4,fish:{sardine:2,golden:'bad'},day:2,caughtToday:5,totalCaught:9},3))),{bait:0,fish:{sardine:2,carp:0,trout:0,golden:0},day:3,caughtToday:0,totalCaught:9},'fishing migration must sanitize inventory and reset the daily counter on a new day');
const bait=fishingSandbox.buy({bait:0},100,5);assert.equal(bait.ok,true);assert.equal(bait.state.bait,5);assert.equal(bait.money,70);
assert.equal(fishingSandbox.buy({bait:0},10,5).reason,'money','bait purchase must reject insufficient gold');
assert.equal(fishingSandbox.buy({bait:98},100,5).reason,'capacity','bait inventory must be capped');
let fishing={bait:5,fish:{},day:4,caughtToday:0,totalCaught:0};
for(let i=0;i<6;i++){const caught=fishingSandbox.catchFish(fishing,'sardine',4);assert.equal(caught.ok,true);fishing=caught.state}
assert.equal(fishingSandbox.catchFish(fishing,'golden',4).reason,'daily_limit','daily catch cap must reject a seventh fish');
assert.equal(fishing.totalCaught,6);assert.equal(fishing.fish.sardine,6);
const sold=fishingSandbox.sell(fishing,4);assert.equal(sold.quantity,6);assert.equal(sold.reward,132);assert.equal(sold.state.fish.sardine,0);
assert.equal(fishingSandbox.sell(sold.state,4).quantity,0,'selling twice must not duplicate rewards');
assert.match(htmlSource,/id="fishingPanel"/,'fishing panel must be present in the playable interface');
assert.match(source,/const fishingDock3D=new THREE\.Group\(\)/,'fishing pier must be a real 3D model in the pond scene');
assert.match(source,/scene\.add\(fishingDock3D\)/,'fishing pier must be added to the live 3D world');
assert.match(htmlSource,/id="hookFishing"/,'the bite timing action must be exposed to the player');
assert.match(source,/setTimeout\(\(\)=>\{[\s\S]*biteReady=true/,'fish must have a timed bite window');
assert.match(source,/game\.fishing=normalizeTerraFishing\(game\.fishing,game\.day\)/,'fishing inventory must migrate into the existing save');
console.log('Phase ten fishing economy regression checks passed.');
