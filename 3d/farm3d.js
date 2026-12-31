import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $=s=>document.querySelector(s);
const host=$('#stage');
let pomegranateWindBatches=[];
let pomegranateWindLastUpdate=0;
const pomegranateWindDummy=new THREE.Object3D();
const pomegranateWindQuaternion=new THREE.Quaternion();
const pomegranateWindEuler=new THREE.Euler();
const crops={
 wheat:{name:'القمح',emoji:'🌾',value:8,days:2,color:'#e7c45d'},
 carrot:{name:'الجزر',emoji:'🥕',value:14,days:3,color:'#e68b45'},
 pumpkin:{name:'القرع',emoji:'🎃',value:24,days:4,color:'#e98d3d'}
};
function normalizeTerraCropInventory(raw, stock) {
 const keys=['wheat','carrot','pumpkin'];
 const available=Math.max(0,Number.isSafeInteger(stock)?stock:0);
 const items={};
 let tracked=0;
 for(const key of keys){
  const count=raw&&Number.isSafeInteger(raw[key])?Math.max(0,raw[key]):0;
  items[key]=Math.min(count,Math.max(0,available-tracked));
  tracked+=items[key];
 }
 return {items,legacy:Math.max(0,available-tracked)};
}
function consumeTerraCropInventory(raw, legacy, quantity) {
 const remaining=Math.max(0,Number.isSafeInteger(quantity)?quantity:0);
 const items={wheat:0,carrot:0,pumpkin:0};
 let left=remaining, old=Math.min(Math.max(0,Number.isSafeInteger(legacy)?legacy:0),left);
 left-=old;
 for(const key of ['wheat','carrot','pumpkin']){
  const count=Math.max(0,Number.isSafeInteger(raw&&raw[key])?raw[key]:0);
  const used=Math.min(count,left);
  items[key]=count-used;left-=used;
 }
 return {items,legacy:Math.max(0,(Number.isSafeInteger(legacy)?legacy:0)-old),consumed:remaining-left};
}
const animalTypes={
 chicken:{name:'دجاجة',icon:'🐔',cost:60,product:'eggs',productName:'بيض',price:12,feed:1},
 cow:{name:'بقرة',icon:'🐄',cost:180,product:'milk',productName:'حليب',price:28,feed:2},
 sheep:{name:'خروف',icon:'🐑',cost:130,product:'wool',productName:'صوف',price:20,feed:1}
};
const seasons=[{name:'الربيع',icon:'🌷'},{name:'الصيف',icon:'☀️'},{name:'الخريف',icon:'🍂'},{name:'الشتاء',icon:'❄️'}];
const weatherTypes=[{key:'sunny',name:'مشمس',icon:'☀️',temp:24},{key:'cloudy',name:'غائم',icon:'⛅',temp:19},{key:'rainy',name:'ممطر',icon:'🌧️',temp:16},{key:'windy',name:'عاصف',icon:'🌬️',temp:21}];
function normalizeTerraProductionState(raw){
 const source=raw&&typeof raw==='object'?raw:{},products=source.products&&typeof source.products==='object'?source.products:{};
 const count=value=>Number.isSafeInteger(value)?Math.max(0,value):0;
 return {pomegranates:count(source.pomegranates),products:{cheese:count(products.cheese),pumpkinOil:count(products.pumpkinOil),jam:count(products.jam)}};
}
function normalizeTerraFruitOrchard(raw){
 const source=raw&&typeof raw==='object'?raw:{};
 const count=value=>Number.isSafeInteger(value)?Math.max(0,Math.min(9999,value)):0;
 const trees=Array.isArray(source.trees)?source.trees.filter(t=>t&&['apple','olive'].includes(t.kind)).slice(0,6).map(t=>({kind:t.kind,age:count(t.age),fruit:count(t.fruit)})):[];
 const fruit=source.fruit&&typeof source.fruit==='object'?source.fruit:{};
 return {trees,fruit:{apple:count(fruit.apple),olive:count(fruit.olive)},honey:count(source.honey),apiaryOwned:source.apiaryOwned===true,apiaryLevel:Number.isInteger(source.apiaryLevel)?Math.max(1,Math.min(3,source.apiaryLevel)):1};
}
function advanceTerraFruitOrchard(raw){
 const state=normalizeTerraFruitOrchard(raw);let produced={apple:0,olive:0};
 for(const tree of state.trees){tree.age=Math.min(9999,tree.age+1);const maturity=tree.kind==='apple'?3:4;if(tree.age>=maturity){tree.fruit=Math.min(9999,tree.fruit+2);produced[tree.kind]+=2}}
 const mature=state.trees.filter(tree=>tree.age>=(tree.kind==='apple'?3:4)).length;
 const honeyProduced=state.apiaryOwned&&mature>=2?state.apiaryLevel:0;
 state.honey=Math.min(9999,state.honey+honeyProduced);
 return {state,produced,honeyProduced};
}
function harvestTerraFruitOrchard(raw){
 const state=normalizeTerraFruitOrchard(raw),harvested={...state.fruit};
 for(const tree of state.trees){harvested[tree.kind]+=tree.fruit;tree.fruit=0}
 state.fruit={apple:0,olive:0};
 return {state,harvested,total:harvested.apple+harvested.olive};
}
const fresh=()=>({money:100,seeds:10,stock:0,stockValue:0,activeCrop:'wheat',fieldCrop:null,day:1,seasonIndex:0,weather:'sunny',animals:[],feed:0,compost:2,animalGoods:{eggs:0,milk:0,wool:0},cropInventory:{wheat:0,carrot:0,pumpkin:0},legacyStock:0,pomegranateOrchardOwned:false,cattleFarmOwned:false,millOwned:false,bakeryOwned:false,dairyOwned:false,oilPressOwned:false,jamKitchenOwned:false,pomegranates:0,products:{cheese:0,pumpkinOil:0,jam:0},flour:0,bread:0,buildingLevels:{farmhouse:1,barn:1,coop:1,orchard:0,cattle:0,mill:0,bakery:0,dairy:0,oilPress:0,jamKitchen:0},cattleStatus:[],landExpansion:{level:0},achievementState:{version:1,stats:{},claimed:[]},plots:Array.from({length:120},()=>({tilled:false,crop:false,water:0,age:0,kind:'wheat',fertility:100,weed:false}))});
let game=fresh();
try{
 const saved=JSON.parse(localStorage.getItem('terra-verde-save')||'null');
 if(saved&&Array.isArray(saved.plots)&&saved.plots.length>=80&&saved.plots.length<=240){
  game={...fresh(),...saved,animalGoods:{eggs:0,milk:0,wool:0,...(saved.animalGoods||{})},
   plots:saved.plots.map(p=>({...{tilled:false,crop:false,water:0,age:0,kind:'wheat',fertility:100,weed:false},...p,
    crop:!!p.crop,water:p.water?1:0,age:Number.isFinite(p.age)?p.age:0,kind:crops[p.kind]?p.kind:'wheat',
    fertility:Number.isFinite(p.fertility)?Math.max(0,Math.min(100,p.fertility)):100,weed:!!p.weed}))};
 }
}catch(error){console.warn('Could not migrate farm save:',error)}
game.irrigationLevel=Number.isInteger(game.irrigationLevel)?Math.max(0,Math.min(2,game.irrigationLevel)):0;
game.toolUpgrades={fertilizer:0,...(game.toolUpgrades&&typeof game.toolUpgrades==='object'?game.toolUpgrades:{})};
game.toolUpgrades.fertilizer=Number.isInteger(game.toolUpgrades.fertilizer)?Math.max(0,Math.min(2,game.toolUpgrades.fertilizer)):0;
function applyTerraIrrigation(plots,level,isReady){
 const limit=level>=2?120:level===1?12:0;let watered=0;
 for(const plot of plots||[]){if(watered>=limit)break;if(plot&&plot.crop&&!(isReady&&isReady(plot))){plot.water=1;watered++}}
 return watered;
}
function terraCompostAmount(level){
 return 35+Math.max(0,Math.min(2,Number.isInteger(level)?level:0))*15;
}
while(game.plots.length<120)game.plots.push({tilled:false,crop:false,water:0,age:0,kind:'wheat',fertility:100,weed:false});
const cropCounts=game.plots.filter(p=>p.crop).reduce((a,p)=>(a[p.kind]=(a[p.kind]||0)+1,a),{});const dominantCrop=Object.keys(cropCounts).sort((a,b)=>cropCounts[b]-cropCounts[a])[0]||null;game.fieldCrop=crops[game.fieldCrop]?game.fieldCrop:dominantCrop;if(game.fieldCrop)game.plots.forEach(p=>{if(p.crop)p.kind=game.fieldCrop});
const normalizedCropInventory=normalizeTerraCropInventory(game.cropInventory,game.stock);game.cropInventory=normalizedCropInventory.items;game.legacyStock=normalizedCropInventory.legacy;
game.animals=Array.isArray(game.animals)?game.animals.filter(a=>animalTypes[a.type]).map(a=>({...a,fedToday:!!a.fedToday})):[];
game.pomegranateOrchardOwned=!!game.pomegranateOrchardOwned;
game.cattleFarmOwned=!!game.cattleFarmOwned;
game.millOwned=!!game.millOwned;
game.bakeryOwned=!!game.bakeryOwned;game.dairyOwned=!!game.dairyOwned;game.oilPressOwned=!!game.oilPressOwned;game.jamKitchenOwned=!!game.jamKitchenOwned;const normalizedProduction=normalizeTerraProductionState(game);game.pomegranates=normalizedProduction.pomegranates;game.products=normalizedProduction.products;
game.flour=Number.isSafeInteger(game.flour)?Math.max(0,game.flour):0;
game.bread=Number.isSafeInteger(game.bread)?Math.max(0,game.bread):0;
const savedBuildingLevels=game.buildingLevels&&typeof game.buildingLevels==='object'?game.buildingLevels:{};
game.buildingLevels={farmhouse:1,barn:1,coop:1,orchard:game.pomegranateOrchardOwned?1:0,cattle:game.cattleFarmOwned?1:0,mill:game.millOwned?1:0,bakery:game.bakeryOwned?1:0,dairy:game.dairyOwned?1:0,oilPress:game.oilPressOwned?1:0,jamKitchen:game.jamKitchenOwned?1:0};
for(const key of Object.keys(game.buildingLevels)){const level=Number(savedBuildingLevels[key]);if(Number.isInteger(level)){const minimum=(key==='orchard'&&!game.pomegranateOrchardOwned)||(key==='cattle'&&!game.cattleFarmOwned)||(key==='mill'&&!game.millOwned)||(key==='bakery'&&!game.bakeryOwned)||(key==='dairy'&&!game.dairyOwned)||(key==='oilPress'&&!game.oilPressOwned)||(key==='jamKitchen'&&!game.jamKitchenOwned)?0:1;game.buildingLevels[key]=Math.max(minimum,Math.min(5,level));}}
game.day=Number.isInteger(game.day)&&game.day>0?game.day:1;
game.seasonIndex=Number.isInteger(game.seasonIndex)?((game.seasonIndex%4)+4)%4:0;
game.compost=Number.isFinite(game.compost)?Math.max(0,game.compost):2;
game.feed=Number.isFinite(game.feed)?Math.max(0,game.feed):0;
const normalizedFruitOrchard=normalizeTerraFruitOrchard(game.fruitOrchard);game.fruitOrchard=normalizedFruitOrchard;
game.landExpansion=normalizeTerraLandExpansion(game.landExpansion);
game.achievementState=normalizeTerraAchievementState(game.achievementState);
const expectedFarmPlots=120+game.landExpansion.level*60;
while(game.plots.length<expectedFarmPlots)game.plots.push({tilled:false,crop:false,water:0,age:0,kind:'wheat',fertility:100,weed:false});
game.plots=game.plots.slice(0,expectedFarmPlots);
let mode='hoe',toastTimer=0,selectedCrop=crops[game.fieldCrop||game.activeCrop]?game.fieldCrop||game.activeCrop:'wheat';
const farmBuildings=[];
const FARM_BUILDING_DEFS={farmhouse:{label:'منزل المزارع',effect:'دخل يومي إضافي',baseCost:120},barn:{label:'الحظيرة',effect:'زيادة قيمة المحاصيل المباعة',baseCost:140},coop:{label:'بيت الدجاج',effect:'زيادة إنتاج البيض',baseCost:130},orchard:{label:'بستان الرمان',effect:'إنتاج رمان يومي لمطبخ المربى',baseCost:180},cattle:{label:'حضيرة الأبقار',effect:'زيادة كمية الحليب المجموعة',baseCost:190},mill:{label:'مطحنة الحبوب',effect:'تحويل 3 وحدات قمح إلى دقيق',baseCost:420},bakery:{label:'المخبز الريفي',effect:'تحويل الدقيق والبيض إلى خبز قابل للبيع',baseCost:560},dairy:{label:'معمل الألبان',effect:'تحويل الحليب إلى جبن قابل للبيع',baseCost:480},oilPress:{label:'معصرة الزيوت',effect:'استخراج زيت بذور القرع من المحصول',baseCost:460},jamKitchen:{label:'مطبخ المربى',effect:'تحويل الرمان إلى مربى قابل للبيع',baseCost:440}};
function farmBuildingKey(name){if(name.includes('مطحنة'))return 'mill';if(name.includes('مخبز'))return 'bakery';if(name.includes('ألبان'))return 'dairy';if(name.includes('معصرة'))return 'oilPress';if(name.includes('مربى'))return 'jamKitchen';if(name.includes('بستان'))return 'orchard';if(name.includes('أبقار'))return 'cattle';if(name.includes('الدجاج'))return 'coop';if(name.includes('الحظيرة'))return 'barn';return 'farmhouse'}
function registerFarmBuilding(group,name,subtitle,icon){const key=farmBuildingKey(name);group.userData.farmBuilding={key,name,subtitle,icon};farmBuildings.push(group)}
function farmBuildingLevel(key){return Math.max(0,Math.min(5,Number(game.buildingLevels?.[key])||0))}
function farmBuildingOwned(key){return key==='orchard'?game.pomegranateOrchardOwned:key==='cattle'?game.cattleFarmOwned:key==='mill'?game.millOwned:key==='bakery'?game.bakeryOwned:key==='dairy'?game.dairyOwned:key==='oilPress'?game.oilPressOwned:key==='jamKitchen'?game.jamKitchenOwned:true}
function farmBuildingUpgradeCost(key){const level=farmBuildingLevel(key);return (FARM_BUILDING_DEFS[key]?.baseCost||150)+Math.max(0,level-1)*110}
function buyFarmBuilding(key){const def=FARM_BUILDING_DEFS[key];if(!def||farmBuildingOwned(key))return;const cost=def.baseCost;if(game.money<cost){say('تحتاج إلى '+(cost-game.money)+' ذهب لشراء '+def.label+'.');return}game.money-=cost;if(key==='mill')game.millOwned=true;if(key==='bakery')game.bakeryOwned=true;if(key==='dairy')game.dairyOwned=true;if(key==='oilPress')game.oilPressOwned=true;if(key==='jamKitchen')game.jamKitchenOwned=true;game.buildingLevels[key]=1;updateHud();save();if(currentBuildingRoot)showBuilding(currentBuildingRoot);say('تم شراء '+def.label+'! أصبح جاهزاً للعمل.');}
function useProductionBuilding(key){if(!farmBuildingOwned(key))return;if(key==='mill'){if(game.cropInventory.wheat<3){say('تحتاج إلى 3 وحدات قمح في المخزن لتشغيل المطحنة.');return}game.cropInventory.wheat-=3;game.stock=Math.max(0,game.stock-3);game.stockValue=Math.max(0,game.stockValue-24);game.flour+=1;say('تم طحن 3 وحدات قمح وإنتاج كيس دقيق واحد.')}else if(key==='bakery'){if(game.flour<2||game.animalGoods.eggs<1){say('لخبز دفعة تحتاج إلى كيسي دقيق وبيضة واحدة.');return}game.flour-=2;game.animalGoods.eggs-=1;game.bread+=2;say('تم خبز رغيفين طازجين.')}else if(key==='dairy'){if(game.animalGoods.milk<2){say('تحتاج إلى لترين من الحليب لإنتاج قطعة جبن.');return}game.animalGoods.milk-=2;game.products.cheese+=1;say('حوّلت لترين من الحليب إلى قطعة جبن.')}else if(key==='oilPress'){if(game.cropInventory.pumpkin<2){say('تحتاج إلى حبتين من القرع لاستخراج زيت البذور.');return}game.cropInventory.pumpkin-=2;game.stock=Math.max(0,game.stock-2);game.stockValue=Math.max(0,game.stockValue-48);game.products.pumpkinOil+=1;say('استخرجت زجاجة زيت بذور القرع.')}else if(key==='jamKitchen'){if(game.pomegranates<2){say('تحتاج إلى حبتين من الرمان من البستان لإعداد المربى.');return}game.pomegranates-=2;game.products.jam+=1;say('أعددت مرطبان مربى الرمان.')}updateHud();save();if(currentBuildingRoot)showBuilding(currentBuildingRoot)}
function sellProductionGoods(key){const outputs={bakery:{count:game.bread,price:35,label:'رغيف خبز',clear:()=>game.bread=0},dairy:{count:game.products.cheese,price:65,label:'قطعة جبن',clear:()=>game.products.cheese=0},oilPress:{count:game.products.pumpkinOil,price:58,label:'زجاجة زيت',clear:()=>game.products.pumpkinOil=0},jamKitchen:{count:game.products.jam,price:48,label:'مرطبان مربى',clear:()=>game.products.jam=0}};const output=outputs[key];if(!output||!output.count){say('لا يوجد إنتاج جاهز للبيع في هذا المبنى.');return}const quantity=output.count,value=quantity*output.price;output.clear();game.money+=value;updateHud();save();if(currentBuildingRoot)showBuilding(currentBuildingRoot);say('بعت '+quantity+' '+output.label+' مقابل '+value+' ذهباً.')}
function sellBakeryBread(){sellProductionGoods(currentBuildingRoot?.userData?.farmBuilding?.key||'bakery')}
function upgradeFarmBuilding(key){const def=FARM_BUILDING_DEFS[key],level=farmBuildingLevel(key);if(!def||!farmBuildingOwned(key)){say('يجب امتلاك المبنى أولاً قبل تطويره.');return}if(level>=5){say('وصل المبنى إلى أعلى مستوى تطوير.');return}const cost=farmBuildingUpgradeCost(key);if(game.money<cost){say('تحتاج إلى '+(cost-game.money)+' ذهب إضافي لتطوير '+def.label+'.');return}game.money-=cost;game.buildingLevels[key]=level+1;window.dispatchEvent(new CustomEvent('terra-farm-progression-action',{detail:{type:'building_upgrade',building:key,level:level+1}}));updateHud();save();if(currentBuildingRoot)showBuilding(currentBuildingRoot);say('تم تطوير '+def.label+' إلى المستوى '+(level+1)+'!');}
const save=()=>{if(farmJob)return;if(typeof cattleActors!=='undefined')game.cattleStatus=cattleActors.map(c=>({fedDay:c.fedDay,milkReady:c.milkReady}));try{localStorage.setItem('terra-verde-save',JSON.stringify(game))}catch(e){console.warn('Save failed',e)}};
const say=message=>{const el=$('#toast');if(!el)return;el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3400)};
const currentWeather=()=>weatherTypes[(game.day*7+game.seasonIndex*3)%weatherTypes.length];
const isRipe=p=>!!p.crop&&p.age>=(crops[p.kind]||crops.wheat).days;
const mat=(color,roughness=.92)=>new THREE.MeshStandardMaterial({color,roughness});
const ISLAND_WIDTH=180,ISLAND_DEPTH=150;
const ISLAND_HALF_WIDTH=ISLAND_WIDTH/2,ISLAND_HALF_DEPTH=ISLAND_DEPTH/2;
const scene=new THREE.Scene();scene.background=new THREE.Color('#c5d8b4');scene.fog=new THREE.Fog('#c5d8b4',2850,5600);
const camera=new THREE.OrthographicCamera(-16,16,12,-12,.1,420);camera.position.set(18,22,20);camera.lookAt(0,0,0);
let renderer;
const terraQualityPresets={balanced:{scale:1,shadow:1536},high:{scale:1.25,shadow:2048},ultra:{scale:1.5,shadow:3072}};
let terraQuality=localStorage.getItem('terra-graphics-quality')||'high';if(!terraQualityPresets[terraQuality])terraQuality='high';
let adaptiveRenderScale=terraQualityPresets[terraQuality].scale;
try{
 renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
 // Render at native CSS-pixel resolution: never downscale the image below 1:1.
 renderer.setPixelRatio(adaptiveRenderScale);renderer.setSize(host.clientWidth,host.clientHeight);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
 host.appendChild(renderer.domElement);
}catch(error){host.innerHTML='<div class="webgl-error"><b>تعذر تشغيل الرسوم ثلاثية الأبعاد</b><p>تأكد من تفعيل تسريع الرسوميات في Windows وتحديث تعريف بطاقة العرض.</p><small>'+String(error.message||error)+'</small></div>';throw error}
const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,0,0);controls.enableDamping=true;controls.dampingFactor=.085;controls.panSpeed=.9;controls.screenSpacePanning=true;controls.enablePan=true;controls.mouseButtons={LEFT:THREE.MOUSE.PAN,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.ROTATE};controls.minPolarAngle=.35;controls.maxPolarAngle=1.48;controls.minZoom=.04;controls.maxZoom=2.4;controls.rotateSpeed=.8;controls.zoomSpeed=1;controls.enableRotate=true;camera.far=10000;camera.updateProjectionMatrix();controls.update();
const CAMERA_STORAGE_KEY='terra-verde-camera-v6';
let savedCamera=null;
try{
 const rawCamera=JSON.parse(localStorage.getItem(CAMERA_STORAGE_KEY)||'null');
 if(rawCamera&&Array.isArray(rawCamera.position)&&rawCamera.position.length===3&&rawCamera.position.every(Number.isFinite)&&
    Array.isArray(rawCamera.target)&&rawCamera.target.length===3&&rawCamera.target.every(Number.isFinite)&&
    Number.isFinite(rawCamera.zoom)&&rawCamera.zoom>=.04&&rawCamera.zoom<=2.4&&
    Math.hypot(...rawCamera.position)<500&&Math.hypot(...rawCamera.target)<180)savedCamera=rawCamera;
 // Versioned storage prevents legacy farm-only framing from hiding the expanded island.
 if(!savedCamera&&rawCamera){
  try{localStorage.removeItem(CAMERA_STORAGE_KEY)}catch(error){console.warn('Could not clear stale farm camera:',error)}
 }
}catch(error){console.warn('Could not restore farm camera:',error)}
// Keep the saved camera completely still unless the player deliberately moves it.
let cameraFollowEnabled=false,cameraFitOnResize=false;
let initialIslandFitPending=!savedCamera;
if(savedCamera){
 controls.target.fromArray(savedCamera.target);
 camera.position.fromArray(savedCamera.position);
 camera.zoom=THREE.MathUtils.clamp(savedCamera.zoom,controls.minZoom,controls.maxZoom);
 camera.lookAt(controls.target);camera.updateProjectionMatrix();controls.update();
}
let cameraSaveTimer=0;
function persistFarmCamera(){
 try{
  localStorage.setItem(CAMERA_STORAGE_KEY,JSON.stringify({
   position:camera.position.toArray(),target:controls.target.toArray(),zoom:camera.zoom
  }));
 }catch(error){console.warn('Farm camera save failed:',error)}
}
function queueFarmCameraSave(){
 clearTimeout(cameraSaveTimer);
 cameraSaveTimer=setTimeout(persistFarmCamera,180);
}
controls.addEventListener('change',queueFarmCameraSave);
controls.addEventListener('start',()=>{cameraFollowEnabled=false;cameraFitOnResize=false});
// Only disable automatic camera framing after a real pointer drag, not a simple field click.
let farmPointerGesture=null;
renderer.domElement.addEventListener('pointerdown',e=>{farmPointerGesture={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,button:e.button}});
renderer.domElement.addEventListener('pointermove',e=>{
 if(!farmPointerGesture||farmPointerGesture.id!==e.pointerId||farmPointerGesture.moved)return;
 if(Math.hypot(e.clientX-farmPointerGesture.x,e.clientY-farmPointerGesture.y)>5){farmPointerGesture.moved=true;cameraFollowEnabled=false;cameraFitOnResize=false}
});
renderer.domElement.addEventListener('pointercancel',e=>{if(farmPointerGesture?.id===e.pointerId)farmPointerGesture=null});
scene.add(new THREE.HemisphereLight(0xf2f6df,0x596b45,1.55));
scene.add(new THREE.AmbientLight(0xffffff,.22));
const sun=new THREE.DirectionalLight(0xffe8c7,2.55);sun.position.set(-12,22,10);sun.castShadow=true;sun.shadow.mapSize.set(terraQualityPresets[terraQuality].shadow,terraQualityPresets[terraQuality].shadow);sun.shadow.camera.left=-150;sun.shadow.camera.right=150;sun.shadow.camera.top=132;sun.shadow.camera.bottom=-132;sun.shadow.bias=-.00025;scene.add(sun);
function makeFarmTexture(base,tones,seed,style='speckle'){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
 const ctx=canvas.getContext('2d');ctx.fillStyle=base;ctx.fillRect(0,0,256,256);
 let state=seed>>>0;const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
 for(let i=0;i<1800;i++){
  const tone=tones[Math.floor(rand()*tones.length)];ctx.fillStyle=tone;
  const x=rand()*256,y=rand()*256;
  if(style==='soil'){ctx.globalAlpha=.18+rand()*.24;ctx.fillRect(x,y,2+rand()*8,.7+rand()*1.6)}
  else{ctx.globalAlpha=.12+rand()*.22;const size=1+rand()*2.8;ctx.fillRect(x,y,size,size)}
 }
 ctx.globalAlpha=1;
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;
 texture.anisotropy= Math.min(4,renderer.capabilities.getMaxAnisotropy());
 return texture;
}
function makeIslandMeadowTexture(){
 const maxTextureSize=renderer.capabilities.maxTextureSize||4096;
 const size=maxTextureSize>=4096?4096:2048;
 const canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;
 const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#79b943';ctx.fillRect(0,0,size,size);
 let state=20261231;const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
 /* Large, softly blended color fields retain natural meadow scale at true 4K texture density. */
 const patchColors=['#9bd45a','#5f9d39','#8bc34a','#b0d96b','#579536','#a2cf62','#c1dc7a','#6fae3d','#8fc04b','#acd36a'];
 for(let i=0;i<176;i++){
  const x=rand()*size,y=rand()*size,rx=(28+rand()*112)*(size/1024),ry=(18+rand()*82)*(size/1024);
  const color=patchColors[Math.floor(rand()*patchColors.length)];
  ctx.save();ctx.translate(x,y);ctx.rotate(rand()*Math.PI);ctx.scale(1,ry/rx);
  const gradient=ctx.createRadialGradient(0,0,rx*.04,0,0,rx);
  gradient.addColorStop(0,color);gradient.addColorStop(.52,color);
  gradient.addColorStop(1,'rgba(121,185,67,0)');
  ctx.globalAlpha=.12+rand()*.13;ctx.fillStyle=gradient;
  ctx.beginPath();ctx.ellipse(0,0,rx,rx,0,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 /* Second natural scale: irregular shade pockets and sun-warmed meadow islands. */
 const meadowShades=['#4f8c32','#57983a','#b5d96c','#c5df83','#76ad43'];
 for(let i=0;i<340;i++){
  const x=rand()*size,y=rand()*size,rx=(10+rand()*58)*(size/1024),ry=(5+rand()*34)*(size/1024);
  const color=meadowShades[Math.floor(rand()*meadowShades.length)];
  ctx.save();ctx.translate(x,y);ctx.rotate(rand()*Math.PI);ctx.scale(1,ry/rx);
  const g=ctx.createRadialGradient(0,0,rx*.08,0,0,rx);
  g.addColorStop(0,color);g.addColorStop(.62,color);g.addColorStop(1,'rgba(121,185,67,0)');
  ctx.globalAlpha=.08+rand()*.11;ctx.fillStyle=g;
  ctx.beginPath();ctx.ellipse(0,0,rx,rx,0,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 /* Fine directional grass flow creates subtle visual grain without animated shimmer. */
 const flowCount=size===4096?52000:26000;
 for(let i=0;i<flowCount;i++){
  const x=rand()*size,y=rand()*size,len=3+rand()*15,lean=(rand()-.5)*len*.65;
  const tone=rand();
  ctx.globalAlpha=.045+rand()*.10;
  ctx.strokeStyle=tone>.7?'#d8ed9c':tone>.35?'#a9d66e':'#4b8734';
  ctx.lineWidth=.35+rand()*.7;
  ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+lean*.45,y-len*.45,x+lean,y-len);ctx.stroke();
 }
 /* Fine mineral, dry grass and fresh grass grains. */
 const grainTones=['#d5e99a','#b8dc79','#4b8734','#5d9b3c','#a5d16a','#8b9f4d','#c8df85','#e0e99e','#6da844'];
 const grainCount=size===4096?220000:110000;
 for(let i=0;i<grainCount;i++){
  ctx.globalAlpha=.07+rand()*.2;ctx.fillStyle=grainTones[Math.floor(rand()*grainTones.length)];
  const x=rand()*size,y=rand()*size,w=.55+rand()*2.1,h=.4+rand()*1.2;
  ctx.fillRect(x,y,w,h);
 }
 /* Thousands of fine curved blades give the ground a soft, individually detailed grass finish. */
 const bladeCount=size===4096?48000:24000;
 for(let i=0;i<bladeCount;i++){
  const tone=rand();
  ctx.globalAlpha=.11+rand()*.22;ctx.strokeStyle=tone>.72?'#d9eea0':tone>.38?'#b5db7d':'#4a8835';
  ctx.lineWidth=.45+rand()*.85;
  const x=rand()*size,y=rand()*size,len=2+rand()*9,lean=(rand()-.5)*len*.85;
  ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+lean*.35,y-len*.5,x+lean,y-len);ctx.stroke();
 }
 /* Micro-variation: tiny natural stone/mineral flecks, sparse enough to avoid a noisy tiled look. */
 const pebbleCount=size===4096?3400:1700;
 const pebbleTones=['#b6aa82','#8b8268','#d0c59a','#6c6b53','#a08b68'];
 for(let i=0;i<pebbleCount;i++){
  const x=rand()*size,y=rand()*size,r=.45+rand()*1.8;
  ctx.globalAlpha=.09+rand()*.13;ctx.fillStyle=pebbleTones[Math.floor(rand()*pebbleTones.length)];
  ctx.beginPath();ctx.ellipse(x,y,r,r*(.45+rand()*.5),rand()*Math.PI,0,Math.PI*2);ctx.fill();
 }
 /* Subtle soil flecks, tiny pebbly color notes and dry leaf fragments. */
 const earthCount=size===4096?7600:3800;
 for(let i=0;i<earthCount;i++){
  ctx.globalAlpha=.07+rand()*.13;ctx.fillStyle=rand()>.5?'#9b895b':'#806b49';
  const x=rand()*size,y=rand()*size,rx=.8+rand()*4.2,ry=.45+rand()*2.1;
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,rand()*Math.PI,0,Math.PI*2);ctx.fill();
 }
 ctx.globalAlpha=1;
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;
 texture.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
 texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
 return texture;
}
const grassTexture=makeIslandMeadowTexture();
const soilTexture=makeFarmTexture('#805237',['#b17c4e','#573a29','#d09a62','#70452d','#936344'],31,'soil');
const pathTexture=makeFarmTexture('#c6ad7c',['#e1ce9e','#9b8862','#f0dcb0','#887553','#b9a178'],53);
const grass=mat('#ffffff');grass.map=grassTexture;
const grassLight=mat('#91aa69'),soil=mat('#ffffff');soil.map=soilTexture;
soil.map.repeat.set(1.2,1.2);
const soilDark=mat('#4d3024'),wood=mat('#895633'),woodLight=mat('#c18b4e'),leaf=mat('#477a3d'),leafLight=mat('#8eb85b'),stone=mat('#969b88'),water=mat('#58b7cf',.22),weedMat=mat('#9caf4d');
const pathMaterial=mat('#ffffff');pathMaterial.map=pathTexture;pathMaterial.map.repeat.set(3,1);
const wheelRutMaterial=new THREE.MeshStandardMaterial({color:'#665039',roughness:1,transparent:true,opacity:.34,depthWrite:false});
const wheelTreadMaterial=new THREE.MeshStandardMaterial({color:'#4f3d2b',roughness:1,transparent:true,opacity:.27,depthWrite:false});
function addFarmWheelTracks(parent,x,z,length,spacing=.68){
 const rutGeometry=new THREE.BoxGeometry(.23,.012,length);
 for(const side of [-1,1]){
  const rut=new THREE.Mesh(rutGeometry,wheelRutMaterial);
  rut.position.set(x+side*spacing,.076,z);rut.receiveShadow=false;rut.castShadow=false;parent.add(rut);
 }
 const treadGeometry=new THREE.BoxGeometry(.19,.009,.052);
 const treads=new THREE.InstancedMesh(treadGeometry,wheelTreadMaterial,34);
 const dummy=new THREE.Object3D();
 for(let side=0;side<2;side++)for(let i=0;i<17;i++){
  const direction=side===0?-1:1;
  dummy.position.set(x+direction*spacing,.084,z-length*.46+i*(length*.92/16));
  dummy.rotation.set(0,(i%2?-.035:.035)*direction,0);
  dummy.scale.set(.88+(i%3)*.08,1,.85+(i%4)*.06);
  dummy.updateMatrix();treads.setMatrixAt(side*17+i,dummy.matrix);
 }
 treads.instanceMatrix.needsUpdate=true;treads.castShadow=false;treads.receiveShadow=false;parent.add(treads);
}
grassTexture.repeat.set(160,140);
const ground=new THREE.Mesh(new THREE.BoxGeometry(ISLAND_WIDTH*1.5,.65,ISLAND_DEPTH*1.5),grass);ground.position.y=-.36;ground.receiveShadow=true;scene.add(ground);



const grid=new THREE.Group();scene.add(grid);
const plotViews=[],cropViews=[],waterViews=[],fieldRows=[];
let fieldHit=null;
// Separate shared textures preserve the field's existing ground texture.
const tilledTexture=makeFarmTexture('#68452f',['#875c3d','#4d3326','#a27550','#5b3928'],83,'soil');
const wetTilledTexture=makeFarmTexture('#4b3428',['#674832','#39271e','#78543b','#54382a'],83,'soil');
const tilledSoil=mat('#ffffff');tilledSoil.map=tilledTexture;
const wetTilledSoil=mat('#ffffff');wetTilledSoil.map=wetTilledTexture;
const ridgeMat=new THREE.MeshStandardMaterial({color:'#a27650',roughness:1,metalness:0});
const ridgeShadeMat=new THREE.MeshStandardMaterial({color:'#39271e',roughness:1,metalness:0});
const ridgeHighlightMat=new THREE.MeshStandardMaterial({color:'#c09264',roughness:1,metalness:0});
const ridgeGeometry=new THREE.CylinderGeometry(.092,.092,FIELD_HALF_SIZE*2-.12,10,1,false);
ridgeGeometry.rotateZ(Math.PI/2);
const furrowGrooveGeometry=new THREE.CylinderGeometry(.018,.018,FIELD_HALF_SIZE*2-.16,6,1,false);
furrowGrooveGeometry.rotateZ(Math.PI/2);
const furrowHighlightGeometry=new THREE.CylinderGeometry(.012,.012,FIELD_HALF_SIZE*2-.2,6,1,false);
furrowHighlightGeometry.rotateZ(Math.PI/2);
function box(parent,w,h,d,material,x,y,z){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
function sphere(parent,r,material,x,y,z,sx=1,sy=1,sz=1){const m=new THREE.Mesh(new THREE.SphereGeometry(r,10,8),material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
function addTree(x,z,size=1,kind='oak'){
 const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
 const bark=mat(kind==='golden'?'#806044':'#765036'),barkLight=mat('#a27a50'),barkDark=mat('#553a2b');
 const addLimb=(a,b,r1,r2,material=bark,radial=7)=>{
  const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b),direction=to.clone().sub(from);
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r1*size,r2*size,direction.length(),radial),material);
  mesh.position.copy(from).add(to).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
  mesh.castShadow=true;mesh.receiveShadow=true;g.add(mesh);return mesh;
 };
 // Trunk with a broad root flare and a gently irregular upper silhouette.
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.105*size,.31*size,1.78*size,9,3),bark);
 trunk.position.y=.89*size;trunk.castShadow=true;trunk.receiveShadow=true;g.add(trunk);
 for(let i=0;i<7;i++){
  const a=i*Math.PI*2/7+.18,r=.17+(i%3)*.045;
  addLimb([Math.cos(a)*r*size,.08*size,Math.sin(a)*r*size],
          [Math.cos(a)*.58*size,.035*size,Math.sin(a)*.58*size],.035,.095,barkDark,6);
 }
 // Raised bark ridges follow the trunk rather than looking like a smooth plastic tube.
 for(let i=0;i<6;i++){
  const a=i*Math.PI*2/6+.28,lean=(i%2?-.055:.055)*size;
  addLimb([Math.cos(a)*.19*size,.16*size,Math.sin(a)*.19*size],
          [Math.cos(a)*.105*size+lean,1.55*size,Math.sin(a)*.105*size],.012,.022,i%2?barkLight:barkDark,5);
 }
 for(let i=0;i<3;i++){
  const y=(.48+i*.39)*size,a=i*2.13+.7;
  const knot=sphere(g,.055*size,barkDark,Math.cos(a)*(.19-i*.025)*size,y,Math.sin(a)*(.19-i*.025)*size,.72,1.12,.42);
  knot.rotation.y=-a;
  const scar=sphere(g,.022*size,barkLight,Math.cos(a)*(.205-i*.025)*size,y+.012*size,Math.sin(a)*(.205-i*.025)*size,.65,1,.38);
  scar.rotation.y=-a;
 }
 if(kind==='pine'){
  const pineDark=mat('#315b3b'),pineMid=mat('#416f45'),pineLight=mat('#638b50');
  // A visible central leader and staggered, individually shaped branch whorls.
  addLimb([0,1.28*size,0],[0,3.5*size,0],.025,.075,pineDark,6);
  for(let tier=0;tier<6;tier++){
   const y=(1.35+tier*.34)*size,spread=(.91-tier*.115)*size;
   for(let j=0;j<6;j++){
    const a=j*Math.PI/3+tier*.39;
    const tip=[Math.cos(a)*spread,y-.13*size,Math.sin(a)*spread];
    addLimb([Math.cos(a)*.035*size,y+.12*size,Math.sin(a)*.035*size],
            tip,.018,.052,tier%2?pineMid:pineDark,5);
    const bough=new THREE.Mesh(new THREE.ConeGeometry(.19*size,.55*size,6),tier%2?pineLight:pineMid);
    bough.position.set(tip[0]*.79,y-.02*size,tip[2]*.79);
    bough.rotation.set(Math.cos(a)*-.48,a,Math.sin(a)*.48);
    bough.castShadow=true;bough.receiveShadow=true;g.add(bough);
   }
   const skirt=new THREE.Mesh(new THREE.ConeGeometry(spread*.96,.82*size,9,1),tier%2?pineMid:pineDark);
   skirt.position.y=(1.42+tier*.34)*size;skirt.castShadow=true;skirt.receiveShadow=true;g.add(skirt);
  }
  const tip=new THREE.Mesh(new THREE.ConeGeometry(.12*size,.5*size,7),pineLight);tip.position.y=3.62*size;g.add(tip);
 }else{
  const palette=kind==='golden'?['#9a793c','#b18c42','#c2a653','#7f8c43']:kind==='dark'?['#315f38','#416f3e','#557e45','#668b4b']:['#416f3d','#527f43','#6b9149','#83a957'];
  const leafMaterials=palette.map(c=>mat(c));
  // Four primary limbs with finer offshoots create a believable branching structure.
  const limbTips=[];
  for(let i=0;i<5;i++){
   const a=i*Math.PI*2/5+.38,y=(1.35+(i%2)*.18)*size;
   const end=[Math.cos(a)*(.66+(i%3)*.08)*size,(2.05+(i%3)*.16)*size,Math.sin(a)*(.66+(i%3)*.08)*size];
   addLimb([0,y,0],end,.035,.105,barkLight,6);limbTips.push(end);
   for(let k=0;k<2;k++){
    const side=a+(k?-.72:.72),branchEnd=[end[0]+Math.cos(side)*.38*size,end[1]+(.17+(k*.08))*size,end[2]+Math.sin(side)*.38*size];
    addLimb(end,branchEnd,.018,.045,barkLight,5);limbTips.push(branchEnd);
   }
  }
  // Dense but inexpensive leaf clusters: one instanced batch per tree, with natural color variation.
  const crownGeometry=new THREE.IcosahedronGeometry(.36*size,1);
  const crown=new THREE.InstancedMesh(crownGeometry,leafMaterials[0],25);
  const dummy=new THREE.Object3D();
  for(let i=0;i<25;i++){
   const a=i*2.399,ring=.28+(i%5)*.105;
   const y=(1.86+(i%4)*.19+(i%3)*.055)*size;
   dummy.position.set(Math.cos(a)*ring*size,y,Math.sin(a)*ring*.82*size);
   dummy.rotation.set((i%3)*.16,a,(i%4-1.5)*.11);
   const scale=.78+(i%5)*.105;
   dummy.scale.set(scale, .82+(i%3)*.12, scale*(.9+(i%2)*.1));
   dummy.updateMatrix();crown.setMatrixAt(i,dummy.matrix);
   crown.setColorAt(i,new THREE.Color(palette[(i*7+i%3)%palette.length]));
  }
  crown.instanceMatrix.needsUpdate=true;if(crown.instanceColor)crown.instanceColor.needsUpdate=true;
  crown.castShadow=true;crown.receiveShadow=true;g.add(crown);
  // Smaller outer leaf tufts break the silhouette and hide the geometric crown seams.
  const tuft=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.16*size,1),leafMaterials[0],18);
  for(let i=0;i<18;i++){
   const a=i*2.4+.2,ring=.67+(i%3)*.08;
   dummy.position.set(Math.cos(a)*ring*size,(1.88+(i%4)*.18)*size,Math.sin(a)*ring*.78*size);
   dummy.rotation.set(i*.12,a,i*.08);dummy.scale.set(1,.82+(i%3)*.13,.9);
   dummy.updateMatrix();tuft.setMatrixAt(i,dummy.matrix);
   tuft.setColorAt(i,new THREE.Color(palette[(i+1)%palette.length]));
  }
  tuft.instanceMatrix.needsUpdate=true;if(tuft.instanceColor)tuft.instanceColor.needsUpdate=true;
  tuft.castShadow=true;g.add(tuft);
  // A few tiny branch-end highlights give depth without dozens of separate draw calls.
  const buds=new THREE.InstancedMesh(new THREE.SphereGeometry(.045*size,6,5),leafMaterials[2],10);
  for(let i=0;i<10;i++){
   const a=i*2.4;dummy.position.set(Math.cos(a)*.78*size,(2.12+(i%3)*.16)*size,Math.sin(a)*.66*size);
   dummy.scale.set(1,1.15,1);dummy.rotation.set(0,a,0);dummy.updateMatrix();buds.setMatrixAt(i,dummy.matrix);
  }
  buds.instanceMatrix.needsUpdate=true;g.add(buds);
 }
 // Fine finishing pass: twig tips, small leaf blades, moss and species-specific ground details.
 const detailDummy=new THREE.Object3D();
 if(kind!=='pine'){
  const bladeGeo=new THREE.SphereGeometry(.105*size,6,4);
  const blades=new THREE.InstancedMesh(bladeGeo,mat(kind==='golden'?'#c2a653':'#739b4d'),34);
  const leafPalette=kind==='golden'?['#b18c42','#c2a653','#d0b765','#87964a']:['#527f43','#6b9149','#83a957','#9bb866'];
  for(let i=0;i<34;i++){
   const a=i*2.399+.4,ring=.62+(i%4)*.075;
   detailDummy.position.set(Math.cos(a)*ring*size,(1.78+(i%6)*.105)*size,Math.sin(a)*ring*.76*size);
   detailDummy.rotation.set(.25+Math.sin(a)*.45,a,Math.cos(a)*.5);
   detailDummy.scale.set(.55,1.65+(i%3)*.22,.42);
   detailDummy.updateMatrix();blades.setMatrixAt(i,detailDummy.matrix);
   blades.setColorAt(i,new THREE.Color(leafPalette[i%leafPalette.length]));
  }
  blades.instanceMatrix.needsUpdate=true;if(blades.instanceColor)blades.instanceColor.needsUpdate=true;
  g.add(blades);
  // A few slender twig extensions peek through the crown edge.
  for(let i=0;i<5;i++){
   const a=i*1.257+.3;
   addLimb([Math.cos(a)*.38*size,1.78*size,Math.sin(a)*.32*size],
           [Math.cos(a)*.94*size,2.12*size,Math.sin(a)*.78*size],.009,.022,barkLight,5);
  }
  // Fallen leaves form a subtle natural transition at the foot of broadleaf trees.
  const fallen=new THREE.InstancedMesh(new THREE.SphereGeometry(.075*size,6,4),mat(kind==='golden'?'#b99a4c':'#71894a'),9);
  for(let i=0;i<9;i++){
   const a=i*2.4,rad=.38+(i%3)*.12;
   detailDummy.position.set(Math.cos(a)*rad*size,.025*size,Math.sin(a)*rad*.78*size);
   detailDummy.rotation.set(.05,a,.15);detailDummy.scale.set(1.35,.18,.62);
   detailDummy.updateMatrix();fallen.setMatrixAt(i,detailDummy.matrix);
  }
  fallen.instanceMatrix.needsUpdate=true;g.add(fallen);
 }else{
  // Small woody cones sit beneath selected pine whorls.
  const cones=new THREE.InstancedMesh(new THREE.ConeGeometry(.065*size,.19*size,6),mat('#76543a'),8);
  for(let i=0;i<8;i++){
   const a=i*2.4+.2,rad=.48+(i%3)*.13;
   detailDummy.position.set(Math.cos(a)*rad*size,(1.65+(i%4)*.31)*size,Math.sin(a)*rad*.8*size);
   detailDummy.rotation.set(.22,a,.35);detailDummy.scale.set(1,1,1);
   detailDummy.updateMatrix();cones.setMatrixAt(i,detailDummy.matrix);
  }
  cones.instanceMatrix.needsUpdate=true;g.add(cones);
 }
 // Soft moss cushions around the exposed roots add a grounded, aged finish.
 const mossPalette=['#526f3d','#66834a','#7b9251'];
 const moss=new THREE.InstancedMesh(new THREE.SphereGeometry(.14*size,7,5),mat(mossPalette[0]),10);
 for(let i=0;i<10;i++){
  const a=i*2.399,rad=.25+(i%3)*.12;
  detailDummy.position.set(Math.cos(a)*rad*size,.075*size,Math.sin(a)*rad*.78*size);
  detailDummy.rotation.set(0,a,0);detailDummy.scale.set(1.35,.34,.9);
  detailDummy.updateMatrix();moss.setMatrixAt(i,detailDummy.matrix);
  moss.setColorAt(i,new THREE.Color(mossPalette[i%3]));
 }
 moss.instanceMatrix.needsUpdate=true;if(moss.instanceColor)moss.instanceColor.needsUpdate=true;
 g.add(moss);
 g.userData.treeKind=kind;g.userData.treeScale=size;
 return g;
}
/* Flowering garden borders:/* Flowering garden borders: compact instanced shrubs and blossoms around farm buildings. */
function addGardenPatch(x,z,seed=1){
 const group=new THREE.Group();group.position.set(x,0,z);scene.add(group);
 const bushMaterials=[mat('#527b43'),mat('#638b4b'),mat('#789b55')];
 const bushGeometry=new THREE.IcosahedronGeometry(.34,1);
 const bushes=new THREE.InstancedMesh(bushGeometry,bushMaterials[0],7);
 const bushDummy=new THREE.Object3D();
 for(let i=0;i<7;i++){
  const angle=i*2.399+seed,rad=.38+(i%3)*.16;
  bushDummy.position.set(Math.cos(angle)*rad,.25+(i%2)*.035,Math.sin(angle)*rad*.72);
  bushDummy.rotation.set(i*.17,angle,i*.11);
  const scale=.72+(i%4)*.12;bushDummy.scale.set(scale,.72+scale*.16,scale);
  bushDummy.updateMatrix();bushes.setMatrixAt(i,bushDummy.matrix);
  bushes.setColorAt(i,new THREE.Color(i%3===0?'#789b55':i%3===1?'#527b43':'#638b4b'));
 }
 bushes.instanceMatrix.needsUpdate=true;if(bushes.instanceColor)bushes.instanceColor.needsUpdate=true;
 bushes.castShadow=true;group.add(bushes);
 const flowerColors=['#f1d89b','#e7a9a1','#e8d9ed'];
 const flowerMat=flowerColors.map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.78}));
 const flowers=new THREE.InstancedMesh(new THREE.SphereGeometry(.075,7,5),flowerMat[0],12);
 for(let i=0;i<12;i++){
  const angle=i*2.399+seed*.7,rad=.5+(i%4)*.2;
  bushDummy.position.set(Math.cos(angle)*rad,.34+(i%3)*.025,Math.sin(angle)*rad*.72);
  bushDummy.rotation.set(0,angle,0);
  bushDummy.scale.set(.75,1.05,.75);bushDummy.updateMatrix();flowers.setMatrixAt(i,bushDummy.matrix);
  flowers.setColorAt(i,new THREE.Color(flowerColors[i%flowerColors.length]));
 }
 flowers.instanceMatrix.needsUpdate=true;if(flowers.instanceColor)flowers.instanceColor.needsUpdate=true;
 group.add(flowers);
 const stoneBorder=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.13,0),stone,5);
 for(let i=0;i<5;i++){
  const side=i-2;bushDummy.position.set(side*.48,.07,(i%2?-.72:.72));
  bushDummy.rotation.set(i*.2,i*.6,.15);bushDummy.scale.set(1.1,.55,.8);
  bushDummy.updateMatrix();stoneBorder.setMatrixAt(i,bushDummy.matrix);
 }
 stoneBorder.instanceMatrix.needsUpdate=true;group.add(stoneBorder);
}
function addBarn(x,z){
 const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);registerFarmBuilding(g,'الحظيرة','مخزن المزرعة والأدوات','🏚️');
 const wall=mat('#c58a4f'),darkWood=mat('#70452b'),roofMat=mat('#b94f3f'),roofEdge=mat('#74382f');
 /* Stone footing lifts the timber walls visually off the grass. */
 box(g,3.95,.28,3.02,stone,0,.14,0);
 box(g,3.7,2.5,2.8,wall,0,1.42,0);
 /* Rebuilt gable roof: two clean pitched planes instead of the old faceted cone. */
 for(const side of [-1,1]){
  const roofPlane=box(g,4.05,.16,2.28,roofMat,0,3.29,side*.76);
  roofPlane.rotation.x=side*.77;roofPlane.castShadow=true;roofPlane.receiveShadow=true;
  const underEave=box(g,4.12,.12,.16,roofEdge,0,2.57,side*1.49);
  underEave.rotation.x=side*.77;
 }
 /* Timber gable silhouette at both ends, with a dark recessed triangular infill. */
 const gableShape=new THREE.Shape();gableShape.moveTo(-1.9,2.62);gableShape.lineTo(1.9,2.62);gableShape.lineTo(0,4.03);gableShape.closePath();
 const gableGeo=new THREE.ShapeGeometry(gableShape);
 for(const zSide of [-1,1]){
  const gable=new THREE.Mesh(gableGeo,wall);gable.position.set(0,0,zSide*1.405);gable.material=wall;gable.castShadow=true;gable.receiveShadow=true;
  if(zSide<0)gable.rotation.y=Math.PI;
  g.add(gable);
  for(const side of [-1,1]){
   const rake=box(g,.14,1.62,.16,woodLight,side*1.05,3.31,zSide*1.47);rake.rotation.z=side*.93;
  }
  box(g,3.92,.13,.14,darkWood,0,2.59,zSide*1.48);
 }
 /* Front timber cladding and corner framing. */
 for(let y=.35;y<2.45;y+=.34)box(g,3.66,.055,.045,y%0.68<.34?woodLight:darkWood,0,y,1.425);
 for(const side of [-1,1]){
  box(g,.15,2.55,.15,woodLight,side*1.78,1.28,1.43);
  box(g,.15,2.55,.15,woodLight,side*1.78,1.28,-1.43);
  box(g,.11,2.35,.09,darkWood,side*1.82,1.2,0);
 }
 /* Large sliding barn doors with cross braces and iron handles. */
 box(g,1.05,1.65,.09,soilDark,0,.83,1.48);
 for(const side of [-1,1]){
  box(g,.09,1.58,.08,woodLight,side*.48,.84,1.55);
  const brace=box(g,.075,1.35,.07,woodLight,side*.23,.84,1.59);brace.rotation.z=side*.55;
 }
 box(g,1.08,.1,.08,woodLight,0,1.7,1.55);
 box(g,.055,.32,.05,stone,.09,.85,1.64);
 /* Shutters, deep window frames and cross muntins. */
 for(const side of [-1,1]){
  box(g,.62,.62,.09,darkWood,side*1.18,1.62,1.48);
  box(g,.46,.46,.055,mat('#b7c7a0'),side*1.18,1.62,1.54);
  box(g,.055,.48,.04,woodLight,side*1.18,1.62,1.58);
  box(g,.5,.055,.04,woodLight,side*1.18,1.62,1.58);
  for(const shutter of [-1,1])box(g,.13,.57,.07,wood,side*1.18+shutter*.39,1.62,1.55);
  box(g,.1,.7,.08,woodLight,side*1.52,1.62,1.58);
 }
 /* Loft vent and decorative gable beam. */
 const loft=new THREE.Mesh(new THREE.CircleGeometry(.25,8),mat('#d5c69b'));loft.position.set(0,2.85,1.12);loft.castShadow=true;g.add(loft);
 box(g,.08,1.25,.08,woodLight,0,2.7,1.34);
 box(g,3.2,.12,.1,darkWood,0,2.48,1.48);
 /* Chimney, cap and a warm lantern at the entrance. */
 box(g,.48,1.35,.48,mat('#8b6652'),1.2,3.45,-.55);
 box(g,.62,.12,.62,stone,1.2,4.16,-.55);
 box(g,.68,.1,.68,darkWood,1.2,4.25,-.55);
 const lampMat=new THREE.MeshStandardMaterial({color:'#ffe0a0',emissive:'#d18c39',emissiveIntensity:.75});
 for(const side of [-1,1]){
  box(g,.2,.22,.16,darkWood,side*1.5,1.18,1.62);
  sphere(g,.105,lampMat,side*1.5,1.18,1.72,.85,1.15,.85);
  const hood=box(g,.28,.07,.23,wood,side*1.5,1.34,1.68);hood.rotation.z=.08;
 }
 /* The roof is now dressed by one consistent instanced tile system below. */
 /* Gable hay-loft doors and a small round vent make the upper facade readable. */
 box(g,.86,.62,.08,darkWood,0,2.76,1.48);
 box(g,.7,.46,.045,woodLight,0,2.76,1.54);
 for(const side of [-1,1]){
  box(g,.055,.5,.04,wood,side*.34,2.76,1.58);
  const brace=box(g,.045,.48,.04,woodLight,side*.17,2.76,1.61);brace.rotation.z=side*.72;
 }
 const ventRing=new THREE.Mesh(new THREE.TorusGeometry(.19,.045,5,12),woodLight);
 ventRing.position.set(0,2.88,1.62);g.add(ventRing);
 /* Stone corner piers, foundation joints and a sturdy door threshold. */
 for(const side of [-1,1]){
  for(let row=0;row<4;row++)box(g,.2,.26,.12,stone,side*1.88,.28+row*.52,1.43);
  box(g,.12,.12,.22,woodLight,side*1.82,.12,1.62);
 }
 box(g,1.3,.12,.22,stone,0,.08,1.62);
 /* Barn rain gutters, drain pipes and heavy sliding-door hardware. */
 const gutter=mat('#4d493f'),ironDark=mat('#393a36');
 for(const side of [-1,1]){
  box(g,3.82,.075,.12,gutter,0,2.57,side*1.49);
  for(const end of [-1,1]){
   box(g,.075,1.65,.075,gutter,end*1.84,1.35,side*1.48);
   box(g,.14,.07,.13,gutter,end*1.84,.5,side*1.48);
  }
 }
 for(const side of [-1,1]){
  for(let hinge=0;hinge<2;hinge++){
   box(g,.34,.065,.055,ironDark,side*.34,.48+hinge*.76,1.66);
   box(g,.075,.075,.07,mat('#b79a61'),side*.48,.48+hinge*.76,1.69);
  }
 }
 /* Reinforced threshold stones and corner timber caps. */
 for(let i=0;i<5;i++)box(g,.72,.07,.12,stone,-1.44+i*.72,.18,1.54);
 /* Sliding-door overhead track, roller housings and visible guide stops. */
 box(g,1.38,.095,.09,ironDark,0,1.78,1.69);
 for(const side of [-1,1]){
  const roller=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.075,10),mat('#8d8068'));
  roller.rotation.z=Math.PI/2;roller.position.set(side*.31,1.79,1.72);g.add(roller);
  box(g,.08,.18,.09,woodLight,side*.72,1.78,1.67);
 }
 /* Repeated vertical board seams and lower kick plates enrich the barn side walls. */
 for(const side of [-1,1]){
  for(let board=0;board<7;board++){
   box(g,.025,1.72,.035,woodLight,side*1.865,.98,-1.12+board*.37);
  }
  box(g,.055,.18,2.72,darkWood,side*1.875,.25,0);
 }
 /* Roof eaves receive a timber fascia and small rafter-tail blocks. */
 for(const side of [-1,1]){
  box(g,3.72,.13,.12,woodLight,0,2.58,side*1.49);
  for(let rafter=0;rafter<5;rafter++)box(g,.14,.12,.18,woodLight,-1.55+rafter*.78,2.5,side*1.47);
 }
 /* Small hay loft awning on the barn side. */
 box(g,1.1,.12,.72,woodLight,1.93,1.9,-.15);
 /* Deep framed double sliding doors with individual boards and iron strapwork. */
 const doorFrame=mat('#51382a'),doorBoard=mat('#85583a'),doorEdge=mat('#b07a4e');
 for(const side of [-1,1]){
  box(g,.48,1.48,.045,doorFrame,side*.25,.84,1.645);
  for(let plank=0;plank<3;plank++){
   box(g,.125,1.34,.035,plank%2?doorBoard:wood,side*.25+(plank-1)*.14,.84,1.675);
  }
  for(const y of [.28,1.38]){
   box(g,.52,.075,.055,doorEdge,side*.25,y,1.705);
   box(g,.055,.12,.055,ironDark,side*.25-.2,y,1.735);
   box(g,.055,.12,.055,ironDark,side*.25+.2,y,1.735);
  }
  const handle=new THREE.Mesh(new THREE.TorusGeometry(.075,.018,5,10),mat('#c4a66a'));
  handle.position.set(side*.09,.82,1.73);handle.rotation.x=Math.PI/2;g.add(handle);
 }
 /* Loft awning receives visible knee braces and a pair of carved brackets. */
 for(const side of [-1,1]){
  const bracket=box(g,.09,.55,.09,woodLight,1.93+side*.43,1.72,-.15);
  bracket.rotation.z=side*.58;
  box(g,.16,.1,.16,doorEdge,1.93+side*.43,1.48,-.15);
 }
 /* Gable trim, exposed rafter ends and a layered ridge finial. */
 for(const side of [-1,1]){
  const rake=box(g,.13,1.48,.13,woodLight,side*1.15,3.25,1.15);
  rake.rotation.z=side*.64;
  for(let i=0;i<4;i++)box(g,.14,.11,.16,doorEdge,side*(1.72-i*.18),2.62+i*.27,1.35-i*.2);
 }
 /* Lightweight roof craftsmanship: instanced tile courses and visible timber framing. */
 const barnTiles=new THREE.InstancedMesh(new THREE.BoxGeometry(.35,.055,.37),mat('#a65d47'),90);
 const tileDummy=new THREE.Object3D();let tileIndex=0;
 for(const side of [-1,1])for(let row=0;row<5;row++)for(let col=0;col<9;col++){
  tileDummy.position.set(-1.48+col*.37,3.9-row*.31,side*(.2+row*.39));
  tileDummy.rotation.set(side*.77,0,(col%2?-.018:.018));tileDummy.updateMatrix();
  barnTiles.setMatrixAt(tileIndex++,tileDummy.matrix);
  barnTiles.setColorAt(tileIndex-1,new THREE.Color((row+col)%4===0?'#85483a':(row+col)%3===0?'#b16a50':'#a65d47'));
 }
 barnTiles.instanceMatrix.needsUpdate=true;if(barnTiles.instanceColor)barnTiles.instanceColor.needsUpdate=true;
 barnTiles.castShadow=true;barnTiles.receiveShadow=true;g.add(barnTiles);
 /* Premium roof finish: layered eaves, weathered accents and a raised ridge crown. */
 const barnRoofTrim=mat('#6d4034'),barnRoofHighlight=mat('#c17a5b');
 for(const side of [-1,1]){
  const eave=box(g,3.92,.13,.16,barnRoofTrim,0,2.55,side*1.48);eave.rotation.x=side*.77;
  for(let i=0;i<7;i++){const cap=box(g,.22,.075,.18,i%3===0?barnRoofHighlight:roofEdge,-1.68+i*.56,2.59,side*1.52);cap.rotation.x=side*.77;}
 }
 const barnRidgeCaps=new THREE.InstancedMesh(new THREE.CylinderGeometry(.095,.095,.3,8),barnRoofHighlight,11),barnRidgeDummy=new THREE.Object3D();
 for(let i=0;i<11;i++){barnRidgeDummy.position.set(-1.5+i*.3,4.02,0);barnRidgeDummy.rotation.z=Math.PI/2;barnRidgeDummy.updateMatrix();barnRidgeCaps.setMatrixAt(i,barnRidgeDummy.matrix)}
 barnRidgeCaps.instanceMatrix.needsUpdate=true;barnRidgeCaps.castShadow=true;g.add(barnRidgeCaps);
 const stoneJoint=mat('#c0b49a'),woodGrain=mat('#d0a06a'),barnIron=mat('#49443d');
 for(const side of [-1,1]){
  for(let i=0;i<8;i++)box(g,.018,.19,.014,stoneJoint,-1.72+i*.49,.16,side*1.515);
  for(let i=0;i<6;i++)box(g,.045,1.78,.055,woodGrain,side*1.89,.98,-1.18+i*.46);
  const brace=box(g,.095,2.05,.075,woodLight,side*1.91,1.35,-.05);brace.rotation.z=.34;
 }
 /* Loft pulley and hanging hook complete the barn's working character. */
 const pulley=new THREE.Mesh(new THREE.TorusGeometry(.17,.035,6,12),mat('#625b4d'));
 pulley.position.set(0,3.03,1.68);g.add(pulley);
 const pulleyAxle=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.18,8),barnIron);
 pulleyAxle.rotation.z=Math.PI/2;pulleyAxle.position.set(0,3.03,1.69);g.add(pulleyAxle);
 box(g,.035,.42,.035,barnIron,0,2.78,1.7);
 const hook=new THREE.Mesh(new THREE.TorusGeometry(.07,.018,5,9,Math.PI*1.45),mat('#b69b68'));
 hook.position.set(0,2.56,1.7);hook.rotation.x=Math.PI/2;g.add(hook);

 /* Professional barn finish: irregular masonry courses, loft glazing and door ironwork. */
 const barnStone=new THREE.InstancedMesh(new THREE.BoxGeometry(.42,.2,.13),stone,20);
 const stoneDummy=new THREE.Object3D();let stoneIndex=0;
 for(let row=0;row<2;row++)for(let col=0;col<10;col++){
  stoneDummy.position.set(-1.78+col*.395,.16+row*.21,1.535);
  stoneDummy.rotation.y=(col%2?-.025:.025);stoneDummy.updateMatrix();
  barnStone.setMatrixAt(stoneIndex++,stoneDummy.matrix);
  barnStone.setColorAt(stoneIndex-1,new THREE.Color(['#9b927e','#b0a48d','#887f70'][(col+row*2)%3]));
 }
 barnStone.instanceMatrix.needsUpdate=true;if(barnStone.instanceColor)barnStone.instanceColor.needsUpdate=true;
 barnStone.castShadow=true;g.add(barnStone);
 const loftGlass=new THREE.MeshStandardMaterial({color:'#9bb5ad',roughness:.25,metalness:.08});
 box(g,.57,.34,.025,loftGlass,0,2.76,1.565);
 for(const y of [2.57,2.95])box(g,.76,.065,.075,woodLight,0,y,1.62);
 for(const side of [-1,1])box(g,.065,.48,.075,woodLight,side*.35,2.76,1.62);
 box(g,.055,.34,.08,darkWood,0,2.76,1.635);
 for(const side of [-1,1])for(const y of [.38,1.3]){
  box(g,.32,.055,.035,ironDark,side*.25,y,1.76);
  for(let rivet=0;rivet<3;rivet++)sphere(g,.025,mat('#b7a17b'),side*.25-.12+rivet*.12,y,1.785,.8,.8,.8);
 }
 for(const side of [-1,1])for(const end of [-1,1]){
  const diagonal=box(g,.075,1.08,.07,woodLight,side*1.91,1.24,end*.92);
  diagonal.rotation.y=side*.08;diagonal.rotation.z=end*.42;
 }

}
function addCoop(x,z){
 const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);registerFarmBuilding(g,'بيت الدجاج','مسكن الدجاج ومكان جمع البيض','🐔');
 box(g,2.58,.2,2.18,stone,0,.1,0);
 box(g,2.4,1.65,2,woodLight,0,.92,0);
 /* Horizontal siding and dark corner posts. */
 for(let y=.35;y<1.65;y+=.27)box(g,2.38,.045,2.02,y%0.54<.27?wood:woodLight,0,y,0);
 for(const xSide of [-1,1])for(const zSide of [-1,1])box(g,.12,1.7,.12,wood,xSide*1.13,.88,zSide*.94);
 const roof=new THREE.Mesh(new THREE.ConeGeometry(1.8,.9,4),mat('#a35b42'));
 roof.rotation.y=Math.PI/4;roof.position.y=2.18;roof.castShadow=true;g.add(roof);
 /* Roof ridge caps and front fascia. */
 box(g,2.05,.13,.16,woodLight,0,2.42,0);
 box(g,2.35,.1,.1,wood,0,1.72,1.02);
 box(g,.72,.92,.09,soilDark,0,.48,1.04);
 box(g,.09,.92,.07,woodLight,-.39,.48,1.1);box(g,.09,.92,.07,woodLight,.39,.48,1.1);
 /* Three nest boxes with lips and straw-colored bedding. */
 for(let i=0;i<3;i++){
  const nx=-.66+i*.66;
  box(g,.54,.43,.42,wood,nx,.55,1.18);
  box(g,.48,.055,.34,woodLight,nx,.79,1.2);
  box(g,.38,.08,.22,mat('#c9aa69'),nx,.79,1.2);
  box(g,.06,.2,.05,woodLight,nx-.2,.55,1.4);
  box(g,.06,.2,.05,woodLight,nx+.2,.55,1.4);
 }
 /* Chicken-house roof shingles and contrasting ridge caps. */
 const coopTile=mat('#b96c4e'),coopRidge=mat('#704338');
 for(const side of [-1,1]){
  for(let row=0;row<3;row++){
   for(let col=0;col<5;col++){
    const tile=box(g,.42,.04,.3,coopTile,col*.43-.86,2.42-row*.2,side*(.12+row*.27));
    tile.rotation.x=side*.48;
   }
  }
 }
 box(g,.16,.14,2.35,coopRidge,0,2.55,0);
 /* Raised timber doorway, small name plaque and weather-protected vent. */
 box(g,.92,.12,.12,wood,0,1.05,1.09);
 box(g,.72,.3,.055,woodLight,0,1.34,1.1);
 box(g,.08,.08,.045,mat('#d6b45d'),.27,.48,1.16);
 box(g,.7,.22,.07,wood,0,1.86,1.08);
 box(g,.52,.1,.04,woodLight,0,1.86,1.13);
 for(let i=0;i<3;i++)box(g,.055,.28,.045,woodLight,-.17+i*.17,1.86,1.16);
 /* Stone corner feet and a clear, reinforced ramp landing. */
 for(const side of [-1,1]){
  box(g,.2,.3,.18,stone,side*1.17,.18,.98);
  box(g,.16,.16,.16,woodLight,side*1.13,1.72,.98);
 }
 box(g,.96,.09,.82,stone,0,.055,1.62);
 /* Rain chain and compact water butt beside the coop. */
 const rainMetal=mat('#5b574a'),barrelWood=mat('#876044');
 box(g,.07,.78,.07,rainMetal,1.18,1.22,-.78);
 for(let link=0;link<5;link++)sphere(g,.045,rainMetal,1.18,1.0-link*.13,-.78,.8,1.1,.8);
 const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.28,.32,.68,9),barrelWood);
 barrel.position.set(1.55,.38,-.65);barrel.castShadow=true;g.add(barrel);
 for(const y of [.16,.58]) {
  const hoop=new THREE.Mesh(new THREE.TorusGeometry(.29,.025,5,12),rainMetal);
  hoop.rotation.x=Math.PI/2;hoop.position.set(1.55,y,-.65);g.add(hoop);
 }
 const barrelTop=new THREE.Mesh(new THREE.CircleGeometry(.25,9),woodLight);
 barrelTop.rotation.x=-Math.PI/2;barrelTop.position.set(1.55,.73,-.65);g.add(barrelTop);
 /* Side ventilation slats and a small entrance ramp. */
 for(let i=0;i<4;i++)box(g,.48,.045,.06,woodLight,-1.24,.95+i*.15,-.15);
 const ramp=box(g,.78,.09,.72,woodLight,0,.12,1.52);ramp.rotation.x=-.18;
 const vent=box(g,.62,.32,.07,wood,0,1.57,1.03);box(g,.08,.34,.04,woodLight,0,1.57,1.08);
 /* Compact framed side windows with warm glass and timber shutters. */
 const coopGlass=new THREE.MeshStandardMaterial({color:'#e7d6a0',emissive:'#8c7040',emissiveIntensity:.16,roughness:.32});
 for(const side of [-1,1]){
  box(g,.07,.48,.62,wood,side*1.215,1.15,-.12);
  box(g,.045,.31,.43,coopGlass,side*1.26,1.15,-.12);
  box(g,.035,.34,.045,woodLight,side*1.29,1.15,-.12);
  box(g,.035,.045,.46,woodLight,side*1.29,1.15,-.12);
  for(let slat=0;slat<3;slat++)box(g,.07,.065,.5,woodLight,side*1.3,.96+slat*.19,-.12);
 }
 /* Door hinges, latch and a small timber canopy over the chicken entrance. */
 const coopIron=mat('#4c4940'),coopBrass=mat('#c3a15b');
 for(const side of [-1,1]){
  for(const y of [.25,.72])box(g,.045,.18,.035,coopIron,side*.39,y,1.17);
 }
 box(g,.055,.24,.045,coopIron,.27,.49,1.19);
 sphere(g,.035,coopBrass,.3,.49,1.225,.8,1,1);
 const doorCanopy=box(g,1.02,.09,.55,wood,0,1.58,1.34);doorCanopy.rotation.x=-.12;
 for(const side of [-1,1]){
  const support=box(g,.065,.36,.065,woodLight,side*.43,1.39,1.43);
  support.rotation.x=-.35;
 }
 /* Neat eaves fascia and exposed rafter ends define the small roof profile. */
 for(const side of [-1,1]){
  box(g,2.42,.1,.1,wood,0,1.76,side*1.04);
  for(let rafter=0;rafter<4;rafter++){
   box(g,.1,.12,.16,woodLight,-.92+rafter*.61,1.72,side*1.02);
  }
 }
 /* Individual siding battens and corner caps add scale to the coop timberwork. */
 for(const side of [-1,1]){
  for(let batten=0;batten<5;batten++){
   box(g,.045,1.28,.045,wood,side*1.225,.96,-.72+batten*.34);
  }
 }
 /* A tiny nameplate frame with a warm inset panel above the entrance. */
 box(g,.54,.22,.045,wood,0,2.02,1.12);
 box(g,.43,.13,.025,coopGlass,0,2.02,1.15);
 /* Small ridge finials and carved end caps soften the roof outline. */
 for(const side of [-1,1]){
  sphere(g,.095,coopRidge,side*1.08,2.38,0,1.3,.8,1.3);
  box(g,.12,.1,.18,woodLight,side*1.12,1.74,1.02);
 }
 /* Fine roof shingle courses and a crafted, readable front gable. */
 const coopRoofTiles=new THREE.InstancedMesh(new THREE.BoxGeometry(.29,.04,.22),coopTile,42);
 const coopDummy=new THREE.Object3D();let coopTileIndex=0;
 for(const side of [-1,1])for(let row=0;row<3;row++)for(let col=0;col<7;col++){
  coopDummy.position.set(-.9+col*.3,2.48-row*.19,side*(.12+row*.27));
  coopDummy.rotation.set(side*.48,0,(col%2?-.025:.025));coopDummy.updateMatrix();
  coopRoofTiles.setMatrixAt(coopTileIndex++,coopDummy.matrix);
  coopRoofTiles.setColorAt(coopTileIndex-1,new THREE.Color((row+col)%4===0?'#874638':'#b96c4e'));
 }
 coopRoofTiles.instanceMatrix.needsUpdate=true;if(coopRoofTiles.instanceColor)coopRoofTiles.instanceColor.needsUpdate=true;
 coopRoofTiles.castShadow=true;g.add(coopRoofTiles);
 /* Premium coop roof: crisp eaves, contrasting tile caps and a rounded ridge. */
 const coopEave=mat('#754438'),coopCap=mat('#d08a65');
 for(const side of [-1,1]){
  const fascia=box(g,2.42,.105,.13,coopEave,0,1.91,side*.99);fascia.rotation.x=side*.48;
  for(let i=0;i<5;i++){const cap=box(g,.3,.07,.19,i%2?coopTile:coopCap,-.88+i*.44,1.96,side*1.02);cap.rotation.x=side*.48}
 }
 const coopRidgeCaps=new THREE.InstancedMesh(new THREE.CylinderGeometry(.085,.085,.28,8),coopCap,7),coopRidgeDummy=new THREE.Object3D();
 for(let i=0;i<7;i++){coopRidgeDummy.position.set(-.84+i*.28,2.58,0);coopRidgeDummy.rotation.z=Math.PI/2;coopRidgeDummy.updateMatrix();coopRidgeCaps.setMatrixAt(i,coopRidgeDummy.matrix)}
 coopRidgeCaps.instanceMatrix.needsUpdate=true;coopRidgeCaps.castShadow=true;g.add(coopRidgeCaps);
 const coopStoneLight=mat('#b2a991'),coopWoodEdge=mat('#d0a06a');
 for(const side of [-1,1]){
  for(let i=0;i<5;i++){
   box(g,.035,.16,.035,coopStoneLight,side*1.22,.18,-.78+i*.38);
   box(g,.045,.055,.045,coopWoodEdge,side*1.24,1.68,-.78+i*.38);
  }
  for(let row=0;row<3;row++)box(g,.035,.035,1.9,coopWoodEdge,side*1.235,.48+row*.48,0);
  const gableBrace=box(g,.07,.55,.07,coopWoodEdge,side*.83,2.05,1.08);gableBrace.rotation.z=side*.62;
 }
 box(g,.78,.055,.045,coopWoodEdge,0,2.13,1.18);
 const signFrame=mat('#65442f'),signFace=mat('#d6bd83');
 box(g,.68,.24,.055,signFrame,0,2.23,1.19);box(g,.54,.13,.025,signFace,0,2.23,1.225);
 for(let i=0;i<3;i++)box(g,.035,.075,.018,coopIron,(-1+i)*.12,2.23,1.245);
 for(let i=0;i<3;i++){const paver=box(g,.28,.07,.22,stone,-.34+i*.34,.045,2.0);paver.rotation.y=(i-1)*.08;}

 /* Coop upgrade: stone-by-stone plinth, framed vents and durable door construction. */
 const coopMasonry=new THREE.InstancedMesh(new THREE.BoxGeometry(.38,.16,.09),stone,12);
 const coopStoneDummy=new THREE.Object3D();
 for(let i=0;i<12;i++){
  const side=i<6?-1:1,col=i%6;
  coopStoneDummy.position.set(-.96+col*.38,.19,side*1.105);
  coopStoneDummy.updateMatrix();coopMasonry.setMatrixAt(i,coopStoneDummy.matrix);
  coopMasonry.setColorAt(i,new THREE.Color(['#a69b85','#8e8878','#b9ad94'][i%3]));
 }
 coopMasonry.instanceMatrix.needsUpdate=true;if(coopMasonry.instanceColor)coopMasonry.instanceColor.needsUpdate=true;
 coopMasonry.castShadow=true;g.add(coopMasonry);
 const ventDark=mat('#514537');
 box(g,.56,.27,.035,ventDark,0,1.58,1.105);
 for(let slat=0;slat<4;slat++)box(g,.48,.035,.045,woodLight,0,1.48+slat*.065,1.135);
 box(g,.72,.075,.18,wood,0,1.76,1.14);
 for(let plank=0;plank<4;plank++)box(g,.17,.78,.025,plank%2?wood:woodLight,-.255+plank*.17,.48,1.155);
 for(const side of [-1,1])for(const y of [.24,.7]){
  box(g,.19,.045,.035,coopIron,side*.34,y,1.19);
  sphere(g,.027,coopBrass,side*.34,y,1.215,.8,.8,.8);
 }
 for(const side of [-1,1]){
  box(g,2.38,.07,.12,coopIron,0,1.69,side*1.08);
  for(let end=0;end<2;end++)box(g,.16,.12,.16,woodLight,(end?1:-1)*1.13,1.72,side*1.06);
 }

}
/* Lightweight timber chicken run:/* Lightweight timber chicken run: an open-front enclosure behind the coop. */
function addFenceLine(x1,z1,x2,z2,height=.88){
 const dx=x2-x1,dz=z2-z1,length=Math.hypot(dx,dz),segments=Math.max(1,Math.ceil(length/1.15)),step=length/segments;
 const group=new THREE.Group();scene.add(group);
 const posts=new THREE.InstancedMesh(new THREE.BoxGeometry(.14,height,.14),wood,segments+1);
 const rails=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.105,.105),woodLight,segments*2);
 const dummy=new THREE.Object3D(),angle=Math.atan2(-dz,dx),railHeights=[.34,height-.22];
 for(let i=0;i<=segments;i++){
  dummy.position.set(x1+dx*i/segments,height/2,z1+dz*i/segments);
  dummy.rotation.set(0,angle,0);dummy.scale.set(1,1,1);dummy.updateMatrix();posts.setMatrixAt(i,dummy.matrix);
 }
 let index=0;
 for(let i=0;i<segments;i++)for(const y of railHeights){
  dummy.position.set(x1+dx*(i+.5)/segments,y,z1+dz*(i+.5)/segments);
  dummy.rotation.set(0,angle,0);dummy.scale.set(step,1,1);dummy.updateMatrix();rails.setMatrixAt(index++,dummy.matrix);
 }
 posts.instanceMatrix.needsUpdate=true;rails.instanceMatrix.needsUpdate=true;
 posts.castShadow=true;rails.castShadow=true;group.add(posts,rails);
}
function addChickenRun(centerX=22,centerZ=-10.2){
 /* A fully enclosed, roomy chicken yard with a closed timber gate. */
 const left=centerX-2.2,right=centerX+2.2,front=centerZ+2.2,back=centerZ-2.2,fenceHeight=1.18;
 addFenceLine(left,back,right,back,fenceHeight);
 addFenceLine(left,back,left,front,fenceHeight);
 addFenceLine(right,back,right,front,fenceHeight);
 addFenceLine(left,front,centerX-.72,front,fenceHeight);
 addFenceLine(centerX+.72,front,right,front,fenceHeight);
 const closedGate=new THREE.Group();closedGate.position.set(centerX,0,front);scene.add(closedGate);
 box(closedGate,1.36,.09,.1,woodLight,0,.42,0);
 box(closedGate,1.36,.09,.1,woodLight,0,.92,0);
 for(const side of [-1,1])box(closedGate,.1,1.18,.12,wood,side*.68,.59,0);
 const gateBrace=box(closedGate,.075,.98,.08,woodLight,0,.65,0);gateBrace.rotation.z=-.72;
 const pen=new THREE.Group();pen.position.set(centerX,0,centerZ);scene.add(pen);
 const canopyWood=mat('#765238'),canopyCloth=new THREE.MeshStandardMaterial({color:'#c5b58d',roughness:1,side:THREE.DoubleSide});
 const strawMat=mat('#c5a35f'),strawLight=mat('#dfc47e'),dustMat=mat('#9a8060');
 /* Four slim supports and a pitched shade canopy keep the enclosure readable. */
 for(const x of [-1.82,1.82])for(const z of [-.48,.48]){
  box(pen,.105,2.05,.105,canopyWood,x,1.02,z);
  box(pen,.18,.1,.18,woodLight,x,2.06,z);
 }
 for(const z of [-.48,.48])box(pen,3.82,.12,.12,canopyWood,0,2.04,z);
 for(const x of [-1.82,1.82])box(pen,.12,.12,1.08,canopyWood,x,2.04,0);
 const shade=new THREE.Mesh(new THREE.PlaneGeometry(3.72,1.02),canopyCloth);
 shade.rotation.x=-Math.PI/2;shade.position.set(0,2.12,0);pen.add(shade);
 /* Fine roof battens suggest a ventilated farm shade without costly geometry. */
 const battens=new THREE.InstancedMesh(new THREE.BoxGeometry(3.72,.025,.025),wood,5);
 const dummy=new THREE.Object3D();
 for(let i=0;i<5;i++){dummy.position.set(0,2.145,-.42+i*.21);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();battens.setMatrixAt(i,dummy.matrix)}
 battens.instanceMatrix.needsUpdate=true;pen.add(battens);
 /* Straw bedding, a shallow dust-bath and a raised roosting rail. */
 const bedding=new THREE.Mesh(new THREE.BoxGeometry(3.35,.035,.72),strawMat);
 bedding.position.set(0,.035,0);pen.add(bedding);
 const strawTufts=new THREE.InstancedMesh(new THREE.ConeGeometry(.045,.16,4),strawLight,28);
 for(let i=0;i<28;i++){
  const x=-1.55+(i%7)*.5,z=-.28+Math.floor(i/7)*.18;
  dummy.position.set(x,.12,z);dummy.rotation.set(0,(i%5)*.6,0);dummy.scale.set(1,.7+(i%3)*.2,1);dummy.updateMatrix();strawTufts.setMatrixAt(i,dummy.matrix);
 }
 strawTufts.instanceMatrix.needsUpdate=true;pen.add(strawTufts);
 const dustBath=new THREE.Mesh(new THREE.CylinderGeometry(.34,.38,.09,12),dustMat);
 dustBath.position.set(-1.15,.09,.12);pen.add(dustBath);
 const dustCenter=new THREE.Mesh(new THREE.CircleGeometry(.27,12),mat('#b8a080'));
 dustCenter.rotation.x=-Math.PI/2;dustCenter.position.set(-1.15,.14,.12);pen.add(dustCenter);
 box(pen,1.65,.09,.09,woodLight,.55,.88,-.28);
 for(const x of [-.2,.0,.2])box(pen,.06,.24,.06,wood,x,.76,-.28);
 /* Long timber feeder with a visible feed surface and short support legs. */
 const trough=new THREE.Group();trough.position.set(.55,0,.24);pen.add(trough);
 box(trough,1.05,.15,.32,wood,0,.2,0);
 box(trough,.9,.055,.22,mat('#b7a27b'),0,.3,0);
 for(const x of [-.43,.43])box(trough,.075,.28,.075,woodLight,x,.12,0);
 for(let i=0;i<9;i++)sphere(trough,.035,strawLight,-.36+i*.09,.34,0,1,.45,1);
 /* A small drinker sits near the entrance, away from the roost. */
 const drinker=new THREE.Group();drinker.position.set(-1.25,0,-.22);pen.add(drinker);
 const bowl=new THREE.Mesh(new THREE.CylinderGeometry(.22,.25,.12,12),woodLight);bowl.position.y=.12;drinker.add(bowl);
 const waterTop=new THREE.Mesh(new THREE.CircleGeometry(.19,12),water);waterTop.rotation.x=-Math.PI/2;waterTop.position.y=.19;drinker.add(waterTop);
 const reservoir=new THREE.Mesh(new THREE.CylinderGeometry(.12,.15,.34,10),mat('#d8d6c4'));reservoir.position.set(0,.4,0);drinker.add(reservoir);
 const cap=new THREE.Mesh(new THREE.CylinderGeometry(.17,.17,.045,10),wood);cap.position.y=.59;drinker.add(cap);
}
/* Small farm supply props: hay bales, a rain-water trough, and a feed barrel. */
function addFarmSupplies(){
 const hayMat=mat('#c9a65d'),hayLight=mat('#dfc17b'),ropeMat=mat('#8d7148');
 const balePositions=[[-27.45,-8.25],[-26.55,-8.25],[-27.0,-7.48]];
 const baleGeometry=new THREE.CylinderGeometry(.39,.39,.78,9,1);
 const bales=new THREE.InstancedMesh(baleGeometry,hayMat,balePositions.length);
 const dummy=new THREE.Object3D();
 balePositions.forEach(([x,z],i)=>{
  dummy.position.set(x,.42,z);dummy.rotation.set(0,0,Math.PI/2);
  dummy.scale.set(1,1,1);dummy.updateMatrix();bales.setMatrixAt(i,dummy.matrix);
 });
 bales.instanceMatrix.needsUpdate=true;bales.castShadow=true;scene.add(bales);
 const ropeGeometry=new THREE.TorusGeometry(.395,.018,5,12);
 const ropes=new THREE.InstancedMesh(ropeGeometry,ropeMat,balePositions.length*2);
 let ri=0;
 balePositions.forEach(([x,z])=>[-.22,.22].forEach(offset=>{
  dummy.position.set(x+offset,.42,z);dummy.rotation.set(0,Math.PI/2,Math.PI/2);
  dummy.scale.set(1,1,1);dummy.updateMatrix();ropes.setMatrixAt(ri++,dummy.matrix);
 }));
 ropes.instanceMatrix.needsUpdate=true;scene.add(ropes);
 /* A small barrel beside the barn for feed storage. */
 const barrel=new THREE.Group();barrel.position.set(-25.65,0,-8.05);scene.add(barrel);
 const barrelBody=new THREE.Mesh(new THREE.CylinderGeometry(.34,.3,.82,10),wood);
 barrelBody.position.y=.41;barrelBody.castShadow=true;barrel.add(barrelBody);
 for(const y of [.2,.62]){
  const hoop=new THREE.Mesh(new THREE.TorusGeometry(.32,.025,5,12),stone);
  hoop.rotation.x=Math.PI/2;hoop.position.y=y;barrel.add(hoop);
 }
 const lid=new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.055,10),woodLight);
 lid.position.y=.84;barrel.add(lid);
 /* A separate clean-water basin inside the chicken run. */
 const basin=new THREE.Group();basin.position.set(23.25,0,-9.65);scene.add(basin);
 box(basin,.72,.17,.48,wood,0,.24,0);
 box(basin,.62,.07,.37,water,0,.34,0);
 for(const x of [-.29,.29])for(const z of [-.17,.17])box(basin,.07,.28,.07,woodLight,x,.14,z);
}
/* A compact apple orchard expands the eastern meadow without touching the crop beds. */
function addFruitOrchard(){
 const trees=[[15.5,-1.25],[18.1,-1.25],[15.5,3.05],[18.1,3.05],[15.5,7.25],[18.1,7.25]];
 const trunkMat=mat('#765039'),crownMat=mat('#6f984d'),fruitMat=mat('#c84e3f');
 const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.13,.19,1.45,8),trunkMat,6);
 const crowns=new THREE.InstancedMesh(new THREE.SphereGeometry(.78,10,8),crownMat,24);
 const fruits=new THREE.InstancedMesh(new THREE.SphereGeometry(.105,8,6),fruitMat,30);
 const roots=new THREE.InstancedMesh(new THREE.CylinderGeometry(.78,.88,.035,12),soil,6);
 const blossoms=new THREE.InstancedMesh(new THREE.SphereGeometry(.052,6,5),mat('#e8d5a5'),42);
 const dummy=new THREE.Object3D(),crownOffsets=[[-.34,1.55,0],[.34,1.72,.05],[0,2.12,-.08],[0,1.82,.4]];
 const fruitOffsets=[[-.58,1.72,.18],[.5,1.92,.12],[-.18,2.35,-.3],[.28,1.55,-.48],[.05,2.05,.62]];
 let ci=0,fi=0,bi=0;
 trees.forEach(([x,z],index)=>{
  dummy.position.set(x,.74,z);dummy.rotation.set(0,index*.37,0);dummy.scale.set(1,1,1);dummy.updateMatrix();trunks.setMatrixAt(index,dummy.matrix);
  dummy.position.set(x,.025,z);dummy.rotation.set(0,0,0);dummy.updateMatrix();roots.setMatrixAt(index,dummy.matrix);
  crownOffsets.forEach((p,j)=>{dummy.position.set(x+p[0],p[1],z+p[2]);dummy.rotation.set(j*.13,index*.7+j*.8,0);dummy.scale.set(1.08,j===2?1.12:.92,1);dummy.updateMatrix();crowns.setMatrixAt(ci,dummy.matrix);crowns.setColorAt(ci,new THREE.Color(j%2?'#6b9149':'#83a957'));ci++});
  fruitOffsets.forEach((p,j)=>{dummy.position.set(x+p[0],p[1],z+p[2]);dummy.rotation.set(0,j*.8,0);dummy.scale.set(1,1,1);dummy.updateMatrix();fruits.setMatrixAt(fi,dummy.matrix);fruits.setColorAt(fi,new THREE.Color((index+j)%4===0?'#e2b64f':(index+j)%3===0?'#b94338':'#d85b43'));fi++});
  for(let j=0;j<7;j++){const a=j*2.399+index*.6,r=.58+(j%3)*.18;dummy.position.set(x+Math.cos(a)*r,.12,z+Math.sin(a)*r*.72);dummy.rotation.set(0,a,0);dummy.scale.set(.8,1,.8);dummy.updateMatrix();blossoms.setMatrixAt(bi++,dummy.matrix)}
 });
 [trunks,crowns,fruits,roots,blossoms].forEach(mesh=>{mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.castShadow=true;scene.add(mesh)});
 /* Low timber fence with a clear gate facing the main southern road. */
 addFenceLine(14.45,-3.15,20.1,-3.15);addFenceLine(14.45,-3.15,14.45,8.45);addFenceLine(20.1,-3.15,20.1,8.45);
 addFenceLine(14.45,8.45,16.65,8.45);addFenceLine(18.05,8.45,20.1,8.45);
 const gate=new THREE.Group();gate.position.set(17.35,.02,8.45);scene.add(gate);
 box(gate,1.25,.12,.12,woodLight,0,.65,0);
 for(const x of [-.52,.52])box(gate,.1,.85,.1,wood,x,.43,0);
 box(gate,.08,.48,.08,stone,.48,.44,.075);
 const entryStones=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.22,0),stone,5);
 for(let i=0;i<5;i++){dummy.position.set(17.35+Math.sin(i*.8)*.12,.055,9+i*.29);dummy.rotation.set(0,i*.4,0);dummy.scale.set(1.35,.28,1);dummy.updateMatrix();entryStones.setMatrixAt(i,dummy.matrix)}
 entryStones.instanceMatrix.needsUpdate=true;scene.add(entryStones);
}

/* Premium pomegranate orchard estate: sold as a complete, fenced working property. */
const POMEGRANATE_ORCHARD_COST=450;
const pomegranatePurchasePoint=new THREE.Vector3(25.9,0,0);
function registerPomegranateWind(mesh,amplitude,phaseOffset=0){
 const positions=[],quaternions=[],scales=[],phases=[];
 const position=new THREE.Vector3(),quaternion=new THREE.Quaternion(),scale=new THREE.Vector3(),matrix=new THREE.Matrix4();
 for(let i=0;i<mesh.count;i++){
  mesh.getMatrixAt(i,matrix);matrix.decompose(position,quaternion,scale);
  positions.push(position.clone());quaternions.push(quaternion.clone());scales.push(scale.clone());
  phases.push((i%37)*.31+phaseOffset);
 }
 pomegranateWindBatches.push({mesh,amplitude,positions,quaternions,scales,phases});
}
function updatePomegranateWind(t,strength=1){
 if(t-pomegranateWindLastUpdate<.08)return;
 pomegranateWindLastUpdate=t;
 const axisX=.22,axisZ=.98;
 pomegranateWindBatches.forEach(batch=>{
  const {mesh,amplitude,positions,quaternions,scales,phases}=batch;
  for(let i=0;i<mesh.count;i++){
   const sway=Math.sin(t*1.05+phases[i]) * amplitude * strength;
   pomegranateWindEuler.set(sway*.28,0,sway);
   pomegranateWindQuaternion.setFromEuler(pomegranateWindEuler);
   pomegranateWindDummy.position.copy(positions[i]);
   pomegranateWindDummy.quaternion.copy(quaternions[i]).multiply(pomegranateWindQuaternion);
   pomegranateWindDummy.scale.copy(scales[i]);
   pomegranateWindDummy.updateMatrix();
   mesh.setMatrixAt(i,pomegranateWindDummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate=true;
 });
}
function addPomegranateOrchard(){
 const estate=new THREE.Group();scene.add(estate);
 const land= new THREE.Mesh(new THREE.BoxGeometry(24.5,.07,30.5),makeFarmTexture('#8c9c68',['#a8b87e','#718654','#b7b985'],207));
 land.position.set(38,-.005,2.25);land.receiveShadow=true;estate.add(land);
 const path=new THREE.Mesh(new THREE.BoxGeometry(2.1,.045,25.2),pathMaterial);
 path.position.set(28.8,.045,2.25);path.receiveShadow=true;estate.add(path);
 addFarmWheelTracks(estate,28.8,2.25,24.5,.68);
 const pathStones=new THREE.InstancedMesh(new THREE.BoxGeometry(.62,.06,.42),stone,30);
 const d=new THREE.Object3D();
 for(let i=0;i<30;i++){d.position.set(28.8,.085,-9.8+i*.82);d.rotation.set(0,(i%3-1)*.08,0);d.scale.set(.9+(i%4)*.07,1,.85+(i%3)*.08);d.updateMatrix();pathStones.setMatrixAt(i,d.matrix)}
 pathStones.instanceMatrix.needsUpdate=true;estate.add(pathStones);
 /* A proper timber perimeter with a wide double-leaf entrance. */
 const fenceMat=wood,fenceRail=woodLight;
 const fence=(x1,z1,x2,z2)=>{
  const dx=x2-x1,dz=z2-z1,len=Math.hypot(dx,dz),n=Math.ceil(len/1.25),step=len/n,angle=Math.atan2(-dz,dx);
  const posts=new THREE.InstancedMesh(new THREE.BoxGeometry(.16,1.02,.16),fenceMat,n+1);
  const rails=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.11,.11),fenceRail,n*2);
  for(let i=0;i<=n;i++){d.position.set(x1+dx*i/n,.51,z1+dz*i/n);d.rotation.set(0,angle,0);d.scale.set(1,1,1);d.updateMatrix();posts.setMatrixAt(i,d.matrix)}
  let k=0;for(let i=0;i<n;i++)for(const y of [.34,.72]){d.position.set(x1+dx*(i+.5)/n,y,z1+dz*(i+.5)/n);d.rotation.set(0,angle,0);d.scale.set(step,1,1);d.updateMatrix();rails.setMatrixAt(k++,d.matrix)}
  posts.instanceMatrix.needsUpdate=true;rails.instanceMatrix.needsUpdate=true;posts.castShadow=true;rails.castShadow=true;estate.add(posts,rails);
 };
 fence(26,-12,50,-12);fence(26,16.5,50,16.5);fence(50,-12,50,16.5);
 fence(26,-12,26,-1.5);fence(26,1.5,26,16.5);
 const gate=new THREE.Group();gate.position.set(26,0,0);estate.add(gate);
 for(const side of [-1,1]){
  box(gate,.12,1.18,.12,wood,0,.58,side*.72);
  box(gate,.1,.12,1.48,woodLight,0,1.02,side*.72);
  box(gate,.1,.12,1.48,woodLight,0,.28,side*.72);
  const brace=box(gate,.075,.86,.075,woodLight,0,.62,side*.72);brace.rotation.x=side*.72;
 }
 const gateSign=box(gate,1.15,.42,.09,wood,0,1.42,0);
 const signText=document.createElement('canvas');signText.width=512;signText.height=180;
 const signCtx=signText.getContext('2d');signCtx.fillStyle='#75462d';signCtx.fillRect(0,0,512,180);
 signCtx.strokeStyle='#d7b779';signCtx.lineWidth=10;signCtx.strokeRect(9,9,494,162);
 signCtx.fillStyle='#fff0c9';signCtx.font='bold 62px sans-serif';signCtx.textAlign='center';signCtx.textBaseline='middle';signCtx.fillText('بستان الرمان',256,88);
 const signTexture=new THREE.CanvasTexture(signText);signTexture.colorSpace=THREE.SRGBColorSpace;
 const signFace=new THREE.Mesh(new THREE.PlaneGeometry(1.08,.36),new THREE.MeshBasicMaterial({map:signTexture,transparent:false}));
 signFace.position.set(0,1.42,.052);gate.add(signFace);
 /* Thirty premium pomegranate trees: varied organic crowns, visible branch structure and naturally ripening fruit. */
 const trunkMat=mat('#765039'),trunkLight=mat('#a27a50'),crownMat=mat('#477d45'),crownLight=mat('#66994f');
 const fruitMats=['#a92535','#c8323e','#df4c43','#ee7954'].map(c=>mat(c,.72));
 const TREE_COUNT=30;
 const trunkMesh=new THREE.InstancedMesh(new THREE.CylinderGeometry(.14,.22,1.75,9),trunkMat,TREE_COUNT);
 const branches=new THREE.InstancedMesh(new THREE.CylinderGeometry(.038,.078,1,7),trunkLight,TREE_COUNT*8);
 const canopy=new THREE.InstancedMesh(new THREE.SphereGeometry(.9,12,9),crownMat,TREE_COUNT*6);
 const leafClusters=new THREE.InstancedMesh(new THREE.SphereGeometry(.3,9,7),crownLight,TREE_COUNT*10);
 const fruit=new THREE.InstancedMesh(new THREE.SphereGeometry(.13,12,10),fruitMats[0],TREE_COUNT*10);
 const fruitShines=new THREE.InstancedMesh(new THREE.SphereGeometry(.022,7,6),mat('#ffd7a8'),TREE_COUNT*10);
 const fruitCrowns=new THREE.InstancedMesh(new THREE.TorusGeometry(.043,.011,5,8),mat('#704536'),TREE_COUNT*10);
 const blossomPetals=new THREE.InstancedMesh(new THREE.SphereGeometry(.043,8,6),mat('#f2a18a'),TREE_COUNT*20);
 const blossomCenters=new THREE.InstancedMesh(new THREE.SphereGeometry(.026,7,6),mat('#f4c65e'),TREE_COUNT*4);
 const rootRings=new THREE.InstancedMesh(new THREE.CylinderGeometry(.72,.84,.055,14),soil,TREE_COUNT);
 let ti=0,ci=0,fi=0,li=0,bi=0,hi=0,fl=0,fc=0;
 const branchUp=new THREE.Vector3(0,1,0),branchDir=new THREE.Vector3();
 const rows=[-2,1.2,4.4,7.6,10.8,14],cols=[31,34.2,37.4,40.6,43.8];
 rows.forEach((z,ri)=>cols.forEach((x,ciRow)=>{
  const variation=(ri*7+ciRow*11)%9;
  const crownHeight=2.12+(variation%3)*.09;
  d.position.set(x,.88,z);d.rotation.set(0,(ri+ciRow)*.37,0);d.scale.set(1,1,1);d.updateMatrix();trunkMesh.setMatrixAt(ti,d.matrix);
  d.position.set(x,.045,z);d.rotation.set(0,0,0);d.scale.set(1,1,1);d.updateMatrix();rootRings.setMatrixAt(ti,d.matrix);
  /* Four main limbs plus four shorter forks make the crown read as a real woody tree. */
  for(let b=0;b<8;b++){
   const a=b*Math.PI/2+(ri+ciRow)*.37+(b>=4?.38:0);
   const secondary=b>=4;
   const start=new THREE.Vector3(x+(secondary?Math.cos(a)*.35:0),secondary?1.42:.95,z+(secondary?Math.sin(a)*.28:0));
   const reach=secondary?.48:.78;
   const end=new THREE.Vector3(x+Math.cos(a)*reach,secondary?1.95+(b%2)*.12:1.72+(b%2)*.2,z+Math.sin(a)*reach*.78);
   branchDir.subVectors(end,start);d.position.copy(start).add(end).multiplyScalar(.5);
   d.quaternion.setFromUnitVectors(branchUp,branchDir.clone().normalize());d.scale.set(1,branchDir.length(),1);d.updateMatrix();branches.setMatrixAt(bi++,d.matrix);
  }
  /* Overlapping, differently shaped foliage masses avoid the artificial single-ball silhouette. */
  const crownOffsets=[[-.42,1.78,-.05],[.38,1.86,.08],[0,crownHeight,-.12],[-.08,2.05,.42],[.5,2.12,-.32],[-.48,2.18,.28]];
  crownOffsets.forEach((p,j)=>{
   d.position.set(x+p[0]*(1+(variation%2)*.08),p[1]+(variation%3)*.025,z+p[2]);
   d.rotation.set(.08*(j%3),ri+ciRow+j*.71,.06*(j%2));
   d.scale.set(.72+(j%3)*.13,.78+(j%2)*.12,.7+(j%4)*.09);d.updateMatrix();
   canopy.setMatrixAt(ci,d.matrix);canopy.setColorAt(ci,new THREE.Color(['#477d45','#568b48','#66994f','#739f52'][((j+ri+ciRow)%4)]));ci++;
  });
  /* Leaf sprays around the outer edge give the tree a fine, layered outline. */
  for(let l=0;l<10;l++){
   const a=l*2.399+(ri+ciRow)*.43,r=.56+(l%3)*.13;
   d.position.set(x+Math.cos(a)*r,1.83+(l%4)*.105,z+Math.sin(a)*r*.72);
   d.rotation.set(.12*(l%2),a,.08*(l%3));
   d.scale.set(.72+(l%3)*.12,.66+(l%2)*.13,.7+(l%4)*.07);d.updateMatrix();
   leafClusters.setMatrixAt(li,d.matrix);leafClusters.setColorAt(li,new THREE.Color(['#376f3d','#4c8444','#63964b','#83a957'][l%4]));li++;
  }
  /* Ten fruits per tree: varied size and ripeness, placed on visible outer branches. */
  for(let f=0;f<10;f++){
   const a=f*2.399+(ri+ciRow)*.6,r=.55+(f%3)*.16;
   const fx=x+Math.cos(a)*r,fy=1.66+(f%4)*.16+(variation%2)*.025,fz=z+Math.sin(a)*r*.78;
   const size=[.82,1,.92,1.08][(f+ri)%4];
   d.position.set(fx,fy,fz);d.rotation.set(.04,a,.03);d.scale.set(size*.9,size*1.08,size*.9);d.updateMatrix();
   fruit.setMatrixAt(fi,d.matrix);
   const ripeness=(f+ri+ciRow)%4;
   fruit.setColorAt(fi,new THREE.Color(['#a9a94d','#cf743e','#bd2938','#e14a43'][ripeness]));
   d.position.set(fx-.035,fy+.025,fz+.105);d.rotation.set(0,a,0);d.scale.set(.8,1,.8);d.updateMatrix();fruitShines.setMatrixAt(hi++,d.matrix);
   d.position.set(fx,fy+.132*size,fz);d.rotation.set(Math.PI/2,a,0);d.scale.set(size,1,size);d.updateMatrix();fruitCrowns.setMatrixAt(fi,d.matrix);
   fi++;
  }
  /* Open five-petal pomegranate flowers with warm golden centers. */
  for(let b=0;b<4;b++){
   const a=b*2.1+ri*.4, bx=x+Math.cos(a)*.76, by=2.18+(b%2)*.12, bz=z+Math.sin(a)*.64;
   for(let p=0;p<5;p++){
    const pa=p*Math.PI*2/5, pr=.047;
    d.position.set(bx+Math.cos(pa)*pr,by,bz+Math.sin(pa)*pr);
    d.rotation.set(.18,pa,.12);d.scale.set(1.12,.72,.82);d.updateMatrix();blossomPetals.setMatrixAt(fc++,d.matrix);
   }
   d.position.set(bx,by+.012,bz);d.rotation.set(0,0,0);d.scale.set(1,1,1);d.updateMatrix();blossomCenters.setMatrixAt(fl++,d.matrix);
  }
  ti++;
 }));
 [trunkMesh,branches,canopy,leafClusters,fruit,fruitShines,fruitCrowns,blossomPetals,blossomCenters,rootRings].forEach(m=>{m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.castShadow=true;estate.add(m)});
 /* Subtle, irregular soil tones around the tree roots add depth without changing the orchard layout. */
 const orchardSoilPatches=new THREE.InstancedMesh(
  new THREE.CircleGeometry(1,18),
  new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,transparent:true,opacity:.19,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),
  TREE_COUNT*4
 );
 let soilPatchIndex=0;
 rows.forEach((z,ri)=>cols.forEach((x,ciRow)=>{
  const seed=ri*5+ciRow;
  for(let patch=0;patch<4;patch++){
   const angle=patch*1.71+seed*.83,radius=.58+(patch%3)*.19;
   d.position.set(x+Math.cos(angle)*radius,.037,z+Math.sin(angle)*radius*.78);
   d.rotation.set(-Math.PI/2,0,angle*.13);
   d.scale.set(.42+(patch%2)*.19,.34+((seed+patch)%3)*.11,1);
   d.updateMatrix();orchardSoilPatches.setMatrixAt(soilPatchIndex,d.matrix);
   orchardSoilPatches.setColorAt(soilPatchIndex,new THREE.Color(['#806b4a','#9a845a','#6f6948','#b09a6c'][(seed+patch)%4]));
   soilPatchIndex++;
  }
 }));
 orchardSoilPatches.count=soilPatchIndex;
 orchardSoilPatches.instanceMatrix.needsUpdate=true;
 if(orchardSoilPatches.instanceColor)orchardSoilPatches.instanceColor.needsUpdate=true;
 orchardSoilPatches.castShadow=false;orchardSoilPatches.receiveShadow=false;
 estate.add(orchardSoilPatches);
 /* A few naturally fallen ripe pomegranates add a quiet harvest-season detail beneath selected trees. */
 const orchardFallenFruit=new THREE.InstancedMesh(new THREE.SphereGeometry(.105,10,8),fruitMats[0],TREE_COUNT*2);
 const orchardFallenCrowns=new THREE.InstancedMesh(new THREE.TorusGeometry(.032,.009,5,8),mat('#704536'),TREE_COUNT*2);
 const orchardFallenShines=new THREE.InstancedMesh(new THREE.SphereGeometry(.014,6,5),mat('#ffd7a8'),TREE_COUNT*2);
 let fallenFruitIndex=0;
 rows.forEach((z,ri)=>cols.forEach((x,ciRow)=>{
  const seed=ri*5+ciRow;
  if((seed*7+3)%5!==0)return;
  for(let n=0;n<2;n++){
   const angle=(seed*2.17+n*2.8),radius=.9+((seed+n)%3)*.13;
   const fx=x+Math.cos(angle)*radius,fz=z+Math.sin(angle)*radius*.76;
   const size=.78+((seed+n)%4)*.09;
   d.position.set(fx,.105,fz);d.rotation.set(.12,angle,.18);d.scale.set(size*1.08,size*.82,size);d.updateMatrix();
   orchardFallenFruit.setMatrixAt(fallenFruitIndex,d.matrix);
   orchardFallenFruit.setColorAt(fallenFruitIndex,new THREE.Color(['#a92535','#c8323e','#df4c43'][(seed+n)%3]));
   d.position.set(fx,.19,fz);d.rotation.set(Math.PI/2,angle,0);d.scale.set(size,1,size);d.updateMatrix();
   orchardFallenCrowns.setMatrixAt(fallenFruitIndex,d.matrix);
   d.position.set(fx-.027,.16,fz+.052);d.rotation.set(.2,angle,.1);d.scale.set(.8,.8,.8);d.updateMatrix();
   orchardFallenShines.setMatrixAt(fallenFruitIndex,d.matrix);
   fallenFruitIndex++;
  }
 }));
 orchardFallenFruit.count=fallenFruitIndex;orchardFallenCrowns.count=fallenFruitIndex;orchardFallenShines.count=fallenFruitIndex;
 [orchardFallenFruit,orchardFallenCrowns,orchardFallenShines].forEach(m=>{m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.castShadow=false;estate.add(m)});
 /* Natural ground cover: small grass tufts and scattered fallen leaves beneath the pomegranate trees. */
 const orchardGrassBlades=new THREE.InstancedMesh(new THREE.ConeGeometry(.034,.27,5),mat('#5f8547'),TREE_COUNT*5*3);
 const orchardLeafLitter=new THREE.InstancedMesh(new THREE.SphereGeometry(1,7,5),mat('#b47745'),TREE_COUNT*5);
 let grassIndex=0,litterIndex=0;
 rows.forEach((z,ri)=>cols.forEach((x,ciRow)=>{
  const seed=ri*5+ciRow;
  for(let tuft=0;tuft<5;tuft++){
   const angle=tuft*2.399+seed*.71,radius=.72+(tuft%3)*.105;
   const gx=x+Math.cos(angle)*radius,gz=z+Math.sin(angle)*radius*.76;
   for(let blade=0;blade<3;blade++){
    const a=angle+(blade-1)*.62;
    d.position.set(gx+Math.cos(a)*.045,.17+(blade%2)*.012,gz+Math.sin(a)*.045);
    d.rotation.set(Math.cos(a)*.18,.0,Math.sin(a)*-.18);
    d.scale.set(.78+(blade%2)*.22,.78+(tuft%3)*.12,.78+(blade%2)*.22);
    d.updateMatrix();orchardGrassBlades.setMatrixAt(grassIndex,d.matrix);
    orchardGrassBlades.setColorAt(grassIndex,new THREE.Color(['#52783e','#72934c','#8ca75b'][(seed+tuft+blade)%3]));
    grassIndex++;
   }
   d.position.set(gx+Math.cos(angle+1.1)*.13,.075,gz+Math.sin(angle+1.1)*.13);
   d.rotation.set(.05,angle+tuft*.4,.12);
   d.scale.set(.13,.018,.065);d.updateMatrix();orchardLeafLitter.setMatrixAt(litterIndex,d.matrix);
   orchardLeafLitter.setColorAt(litterIndex,new THREE.Color(['#a96d3f','#c28b4e','#8e7043'][(seed+tuft)%3]));
   litterIndex++;
  }
 }));
 orchardGrassBlades.count=grassIndex;orchardLeafLitter.count=litterIndex;
 orchardGrassBlades.instanceMatrix.needsUpdate=true;orchardLeafLitter.instanceMatrix.needsUpdate=true;
 if(orchardGrassBlades.instanceColor)orchardGrassBlades.instanceColor.needsUpdate=true;
 if(orchardLeafLitter.instanceColor)orchardLeafLitter.instanceColor.needsUpdate=true;
 orchardGrassBlades.castShadow=false;orchardLeafLitter.castShadow=false;
 estate.add(orchardGrassBlades,orchardLeafLitter);
 /* Low, irregular earthen watering basins make each tree feel planted and cared for. */
 const orchardBasinRims=new THREE.InstancedMesh(new THREE.TorusGeometry(.79,.035,5,18),mat('#806044'),TREE_COUNT);
 const orchardBasinStones=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.075,0),stone,TREE_COUNT*3);
 let basinStoneIndex=0;
 rows.forEach((z,ri)=>cols.forEach((x,ciRow)=>{
  const seed=ri*5+ciRow;
  d.position.set(x,.095,z);
  d.rotation.set(Math.PI/2,0,(seed%5)*.19);
  d.scale.set(.91+(seed%3)*.035,.82+((seed+1)%3)*.045,1);
  d.updateMatrix();orchardBasinRims.setMatrixAt(seed,d.matrix);
  for(let k=0;k<3;k++){
   const a=seed*.73+k*2.094,radius=.83+((seed+k)%3)*.035;
   d.position.set(x+Math.cos(a)*radius,.105,z+Math.sin(a)*radius*.78);
   d.rotation.set(a*.3,a,a*.2);
   d.scale.set(.72+((seed+k)%3)*.16,.48+((seed+k)%2)*.18,.62+((seed+k)%3)*.12);
   d.updateMatrix();orchardBasinStones.setMatrixAt(basinStoneIndex++,d.matrix);
  }
 }));
 orchardBasinRims.instanceMatrix.needsUpdate=true;
 orchardBasinStones.count=basinStoneIndex;orchardBasinStones.instanceMatrix.needsUpdate=true;
 orchardBasinRims.castShadow=false;orchardBasinStones.castShadow=false;
 estate.add(orchardBasinRims,orchardBasinStones);

 /* Fine individual leaflets break up the broad foliage clusters with a more natural pomegranate silhouette. */
 const pomegranateLeafShape=new THREE.Shape();
 pomegranateLeafShape.moveTo(0,-.14);
 pomegranateLeafShape.quadraticCurveTo(.135,-.075,.095,.035);
 pomegranateLeafShape.quadraticCurveTo(.055,.135,0,.17);
 pomegranateLeafShape.quadraticCurveTo(-.055,.135,-.095,.035);
 pomegranateLeafShape.quadraticCurveTo(-.135,-.075,0,-.14);
 const pomegranateLeafGeometry=new THREE.ShapeGeometry(pomegranateLeafShape,5);
 const pomegranateLeafMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.88,side:THREE.DoubleSide});
 const orchardFineLeaves=new THREE.InstancedMesh(pomegranateLeafGeometry,pomegranateLeafMaterial,TREE_COUNT*24);
 const orchardFruitStems=new THREE.InstancedMesh(new THREE.CylinderGeometry(.012,.018,.105,5),trunkLight,TREE_COUNT*10);
 let fineLeafIndex=0,fruitStemIndex=0;
 rows.forEach((z,ri)=>cols.forEach((x,ciRow)=>{
  const seed=ri*5+ciRow;
  for(let leaf=0;leaf<24;leaf++){
   const a=leaf*2.399+seed*.47;
   const ring=.48+(leaf%4)*.115;
   const lx=x+Math.cos(a)*ring;
   const ly=1.86+(leaf%6)*.105+Math.sin(a*1.7)*.055;
   const lz=z+Math.sin(a)*ring*.72;
   d.position.set(lx,ly,lz);
   d.rotation.set(.18+Math.sin(a)*.24,a+.7,.22*Math.cos(a));
   d.scale.set(.58+(leaf%3)*.12,1.22+(leaf%4)*.12,.48+(leaf%2)*.12);
   d.updateMatrix();orchardFineLeaves.setMatrixAt(fineLeafIndex,d.matrix);
   orchardFineLeaves.setColorAt(fineLeafIndex,new THREE.Color(['#376f3d','#4c8444','#63964b','#83a957','#72964a'][(leaf+seed)%5]));
   fineLeafIndex++;
  }
  /* Short brown stems visibly connect the hanging fruit to the inner canopy. */
  for(let f=0;f<10;f++){
   const a=f*2.399+seed*.6,ring=.55+(f%3)*.16;
   const fx=x+Math.cos(a)*ring,fy=1.66+(f%4)*.16+(seed%2)*.025,fz=z+Math.sin(a)*ring*.78;
   d.position.set(fx,fy+.19,fz);
   d.rotation.set(.12,0,Math.cos(a)*.2);
   d.scale.set(1,1,1);d.updateMatrix();orchardFruitStems.setMatrixAt(fruitStemIndex++,d.matrix);
  }
 }));
 orchardFineLeaves.count=fineLeafIndex;orchardFruitStems.count=fruitStemIndex;
 orchardFineLeaves.instanceMatrix.needsUpdate=true;orchardFruitStems.instanceMatrix.needsUpdate=true;
 if(orchardFineLeaves.instanceColor)orchardFineLeaves.instanceColor.needsUpdate=true;
 orchardFineLeaves.castShadow=false;orchardFruitStems.castShadow=false;
 estate.add(orchardFineLeaves,orchardFruitStems);
 registerPomegranateWind(canopy,.012,0);registerPomegranateWind(leafClusters,.052,1.7);registerPomegranateWind(orchardFineLeaves,.046,2.8);registerPomegranateWind(fruit,.022,3.1);registerPomegranateWind(blossomPetals,.038,2.4);
 /* Refined rural pomegranate packing shed: stone base, timber frame and tiled gable roof. */
 const shed=new THREE.Group();shed.position.set(39.6,0,-6.65);estate.add(shed);
 const shedStone=mat('#a99b7e'),shedStoneLight=mat('#c4b394'),shedPlaster=mat('#d7c6a3'),roofTile=mat('#9e5039'),roofTileLight=mat('#bd6849'),iron=mat('#454b45');
 box(shed,4.25,.24,3.22,shedStone,0,.12,0);
 box(shed,3.88,2.28,2.86,shedPlaster,0,1.34,0);
 /* Rough-cut stone courses wrap the lower walls and corners. */
 for(let x=-1.82;x<=1.83;x+=.46){
  const h=.34+(Math.abs(Math.round(x*10))%3)*.025;
  box(shed,.43,h,.09,(Math.round(x*10)%2?shedStone:shedStoneLight),x,.29,1.47);
  box(shed,.43,h,.09,shedStone,x,.29,-1.47);
 }
 for(const side of [-1,1]){
  for(let z=-1.15;z<=1.16;z+=.55)box(shed,.09,.42,.5,shedStoneLight,side*1.96,.29,z);
  const post=box(shed,.13,2.28,.13,wood,side*1.83,1.38,1.49);
  box(shed,.15,.13,.14,woodLight,side*1.83,2.53,1.49);
 }
 /* Exposed timber lintel and neat vertical boards give the facade a crafted finish. */
 box(shed,3.92,.13,.14,wood,0,2.42,1.49);
 for(let x=-1.55;x<=1.56;x+=.52)box(shed,.055,1.72,.055,woodLight,x,1.35,1.49);
 /* Two pitched roof planes with individually laid terracotta tile courses. */
 for(const side of [-1,1]){
  const roof=box(shed,2.28,.17,3.38,roofTile,side*1.02,2.76,0);roof.rotation.z=-side*.58;
  box(shed,.13,.2,3.5,woodLight,side*2.08,2.12,0);
 }
 const roofTiles=new THREE.InstancedMesh(new THREE.BoxGeometry(.34,.055,.39),roofTileLight,84);
 const tileDummy=new THREE.Object3D();let tileIndex=0;
 for(const side of [-1,1])for(let col=0;col<6;col++)for(let row=0;row<7;row++){
  const x=side*(.22+col*.34),z=-1.23+row*.4+(col%2)*.18;
  tileDummy.position.set(x,3.31-col*.18,z);
  tileDummy.rotation.set(0,0,-side*.58);tileDummy.updateMatrix();
  roofTiles.setMatrixAt(tileIndex++,tileDummy.matrix);
 }
 roofTiles.instanceMatrix.needsUpdate=true;roofTiles.castShadow=true;shed.add(roofTiles);
 const ridgeCap=box(shed,.2,.16,3.55,roofTileLight,0,3.34,0);
 /* Gable end, small chimney and rainwater gutter details. */
 const gableShape=new THREE.Shape();gableShape.moveTo(-1.92,0);gableShape.lineTo(1.92,0);gableShape.lineTo(0,.98);gableShape.closePath();
 const gable=new THREE.Mesh(new THREE.ShapeGeometry(gableShape),shedPlaster);gable.position.set(0,2.48,-1.445);gable.castShadow=true;shed.add(gable);
 const frontGable=new THREE.Mesh(gable.geometry,shedPlaster);frontGable.position.set(0,2.48,1.445);frontGable.rotation.y=Math.PI;frontGable.castShadow=true;frontGable.receiveShadow=true;shed.add(frontGable);
 for(const side of [-1,1]){
  const fascia=box(shed,2.35,.12,.12,wood,side*1.02,2.76,1.72);fascia.rotation.z=-side*.58;
  const gutter=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,3.42,8),iron);gutter.rotation.x=Math.PI/2;gutter.position.set(side*2.03,2.08,0);shed.add(gutter);
  box(shed,.055,.72,.055,iron,side*2.03,1.72,1.65);
 }
 const chimney=new THREE.Group();chimney.position.set(-1.12,3.02,-.72);shed.add(chimney);
 box(chimney,.42,.92,.48,shedStone,0,.28,0);box(chimney,.53,.12,.57,wood,0,.8,0);
 for(const y of [.18,.43,.66])box(chimney,.46,.035,.5,shedStoneLight,0,y,0);
 /* Door, framed window, lantern and a small sign make the entrance readable. */
 box(shed,1.08,1.78,.1,wood,0,1.02,1.51);
 box(shed,.86,1.56,.045,soilDark,0,1.0,1.57);
 for(const side of [-1,1])box(shed,.09,1.72,.08,woodLight,side*.57,1.0,1.62);
 box(shed,.12,.12,.06,iron,.36,1.0,1.65);
 box(shed,.62,.72,.1,wood,1.22,1.63,1.5);
 box(shed,.49,.56,.035,mat('#9fb8a0'),1.22,1.63,1.56);
 for(const y of [1.38,1.62,1.86])box(shed,.58,.035,.045,woodLight,1.22,y,1.59);
 box(shed,.78,.12,.12,woodLight,1.22,2.08,1.52);
 const lantern=new THREE.Group();lantern.position.set(-1.42,1.9,1.62);shed.add(lantern);
 box(lantern,.22,.3,.2,iron,0,0,0);sphere(lantern,.09,mat('#f5cf79'),0,-.01,.105,.85,1,.45);
 const lanternRoof=box(lantern,.3,.07,.27,wood,0,.19,0);
 box(shed,1.05,.28,.07,wood,0,2.18,1.54);
 const shedLabel=document.createElement('canvas');shedLabel.width=384;shedLabel.height=96;
 const shedLabelCtx=shedLabel.getContext('2d');shedLabelCtx.fillStyle='#70442f';shedLabelCtx.fillRect(0,0,384,96);
 shedLabelCtx.strokeStyle='#e0c18b';shedLabelCtx.lineWidth=5;shedLabelCtx.strokeRect(4,4,376,88);
 shedLabelCtx.fillStyle='#fff0cf';shedLabelCtx.font='bold 38px sans-serif';shedLabelCtx.textAlign='center';shedLabelCtx.textBaseline='middle';shedLabelCtx.fillText('مخزن الرمان',192,49);
 const shedLabelTexture=new THREE.CanvasTexture(shedLabel);shedLabelTexture.colorSpace=THREE.SRGBColorSpace;
 const shedLabelFace=new THREE.Mesh(new THREE.PlaneGeometry(.98,.24),new THREE.MeshBasicMaterial({map:shedLabelTexture}));shedLabelFace.position.set(0,2.18,1.585);shed.add(shedLabelFace);
 /* Interior-facing tool rack and visible orchard implements. */
 const rack=new THREE.Group();rack.position.set(-1.12,.1,-.75);shed.add(rack);
 box(rack,1.15,.09,.1,woodLight,0,1.55,0);
 for(const x of [-.5,0,.5])box(rack,.07,1.65,.07,wood, x,.82,0);
 for(let i=0;i<3;i++){const handle=box(rack,.055,1.18,.055,woodLight,-.36+i*.36,.92,.12);handle.rotation.z=(i-1)*-.09;box(rack,.42,.09,.09,stone,-.36+i*.36,1.48,.12)}
 const shelf=box(shed,1.35,.09,.62,woodLight,-1.22,1.12,1.62);
 for(let i=0;i<3;i++){const pot=new THREE.Mesh(new THREE.CylinderGeometry(.14,.11,.25,8),mat('#b47a4e'));pot.position.set(-1.62+i*.4,1.29,1.65);shed.add(pot)}
 /* Outdoor wash station, water barrel, ladder and wheelbarrow. */
 const barrel=new THREE.Group();barrel.position.set(42.3,0,-5.2);estate.add(barrel);
 const barrelBody=new THREE.Mesh(new THREE.CylinderGeometry(.42,.48,.9,10),wood);barrelBody.position.y=.45;barrel.add(barrelBody);
 for(const y of [.18,.68]){const hoop=new THREE.Mesh(new THREE.TorusGeometry(.45,.025,5,12),stone);hoop.rotation.x=Math.PI/2;hoop.position.y=y;barrel.add(hoop)}
 const barrelTop=new THREE.Mesh(new THREE.CylinderGeometry(.4,.4,.06,10),woodLight);barrelTop.position.y=.92;barrel.add(barrelTop);
 const wheelbarrow=new THREE.Group();wheelbarrow.position.set(33.2,0,7.4);estate.add(wheelbarrow);
 const tray=box(wheelbarrow,.92,.22,1.22,woodLight,0,.58,0);tray.rotation.x=-.08;
 const wheel=new THREE.Mesh(new THREE.TorusGeometry(.24,.075,7,14),soilDark);wheel.rotation.y=Math.PI/2;wheel.position.set(0,.28,.78);wheelbarrow.add(wheel);
 for(const side of [-1,1]){box(wheelbarrow,.07,.07,1.25,wood,side*.38,.42,.35);box(wheelbarrow,.07,.07,.9,wood,side*.48,.28,-.65)}
 /* Harvest crates stacked neatly beside the shed, with pomegranates ready for packing. */
 const crates=new THREE.Group();crates.position.set(35.5,0,-7.1);estate.add(crates);
 for(let i=0;i<4;i++){
  const x=(i%2)*.9,z=Math.floor(i/2)*.82;
  box(crates,.78,.48,.68,wood,x,.25,z);
  for(let sl=0;sl<3;sl++)box(crates,.72,.055,.045,woodLight,x,.1+sl*.14,z+.35);
  for(let f=0;f<3;f++)sphere(crates,.105,fruitMats[f],x-.2+f*.2,.55,z);
 }
 /* Organized irrigation line and small taps between the rows. */
 const pipeMat=mat('#526b63');
 for(const z of [-2.5,2.5]){const pipe=box(estate,13.1,.075,.075,pipeMat,35.2,.12,z);for(let x=30;x<=41;x+=2.5){const tap=box(estate,.055,.34,.055,stone,x,.25,z);}}
 /* Sign and sale information remain outside the fence until the farmer purchases it. */
 const sale= new THREE.Group();sale.position.set(25.8,0,0);scene.add(sale);
 const post=box(sale,.13,1.75,.13,wood,0,.87,0);
 const board=box(sale,1.55,.9,.12,woodLight,0,1.5,0);
 const saleCanvas=document.createElement('canvas');saleCanvas.width=512;saleCanvas.height=280;
 const ctx=saleCanvas.getContext('2d');ctx.fillStyle='#75462d';ctx.fillRect(0,0,512,280);ctx.strokeStyle='#e4c58c';ctx.lineWidth=12;ctx.strokeRect(12,12,488,256);
 ctx.fillStyle='#fff2d3';ctx.textAlign='center';ctx.font='bold 64px sans-serif';ctx.fillText('بستان للبيع',256,105);ctx.font='bold 46px sans-serif';ctx.fillText('450 ذهب',256,190);
 const saleTexture=new THREE.CanvasTexture(saleCanvas);saleTexture.colorSpace=THREE.SRGBColorSpace;
 const saleFace=new THREE.Mesh(new THREE.PlaneGeometry(1.42,.78),new THREE.MeshBasicMaterial({map:saleTexture}));saleFace.position.set(0,1.5,.075);sale.add(saleFace);
 sale.userData.farmBuilding={name:'بستان الرمان للبيع',subtitle:'30 شجرة رمان مثمرة ومنظمة، أرض واسعة، سياج كامل، كوخ أدوات وتجهيزات ري. اضغط E قرب اللوحة للشراء مقابل 450 ذهباً.','icon':'🍎'};farmBuildings.push(sale);
 registerFarmBuilding(estate,'بستان الرمان','بستان خاص مسوّر مع كوخ تعبئة ومعدات ري وأدوات حصاد','🍎');
 estate.visible=true;
 sale.visible=!game.pomegranateOrchardOwned;
 return {estate,sale};
}
/* Spacious cattle ranch estate beside the pomegranate orchard, sold as a complete property. */
const CATTLE_FARM_COST=650;
const cattleFarmPurchasePoint=new THREE.Vector3(51.35,0,0);
function addCattleFarm(){
 const ranch=new THREE.Group();scene.add(ranch);
 const ground=new THREE.Mesh(new THREE.BoxGeometry(24.5,.075,30.5),makeFarmTexture('#91b85d',['#b2ce72','#789b4b','#d0d887'],319));
 ground.position.set(64.75,-.005,2.25);ground.receiveShadow=true;ranch.add(ground);
 /* Broad central lane from the entrance to the cattle barn. */
 const lane=new THREE.Mesh(new THREE.BoxGeometry(2.2,.05,25.2),pathMaterial);
 lane.position.set(53.55,.045,2.25);lane.receiveShadow=true;ranch.add(lane);
 addFarmWheelTracks(ranch,53.55,2.25,24.5,.68);
 const laneStones=new THREE.InstancedMesh(new THREE.BoxGeometry(.66,.065,.44),stone,30),dummy=new THREE.Object3D();
 for(let i=0;i<30;i++){dummy.position.set(53.55,.085,-9.8+i*.82);dummy.rotation.y=(i%3-1)*.07;dummy.scale.set(.92,1,.9);dummy.updateMatrix();laneStones.setMatrixAt(i,dummy.matrix)}
 laneStones.instanceMatrix.needsUpdate=true;ranch.add(laneStones);
 /* Timber fence around the full-size ranch, with a wide front gate. */
 const fence=(x1,z1,x2,z2)=>{
  const dx=x2-x1,dz=z2-z1,len=Math.hypot(dx,dz),n=Math.ceil(len/1.25),step=len/n,angle=Math.atan2(-dz,dx);
  const posts=new THREE.InstancedMesh(new THREE.BoxGeometry(.17,1.08,.17),wood,n+1);
  const rails=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.12,.12),woodLight,n*2);
  for(let i=0;i<=n;i++){dummy.position.set(x1+dx*i/n,.54,z1+dz*i/n);dummy.rotation.set(0,angle,0);dummy.scale.set(1,1,1);dummy.updateMatrix();posts.setMatrixAt(i,dummy.matrix)}
  let k=0;for(let i=0;i<n;i++)for(const y of [.36,.76]){dummy.position.set(x1+dx*(i+.5)/n,y,z1+dz*(i+.5)/n);dummy.rotation.set(0,angle,0);dummy.scale.set(step,1,1);dummy.updateMatrix();rails.setMatrixAt(k++,dummy.matrix)}
  posts.instanceMatrix.needsUpdate=true;rails.instanceMatrix.needsUpdate=true;posts.castShadow=true;rails.castShadow=true;ranch.add(posts,rails);
 };
 fence(52.5,-13,77,-13);fence(52.5,17.5,77,17.5);fence(77,-13,77,17.5);
 fence(52.5,-13,52.5,-1.5);fence(52.5,1.5,52.5,17.5);
 const gate=new THREE.Group();gate.position.set(52.5,0,0);ranch.add(gate);
 for(const side of [-1,1]){
  box(gate,.13,1.2,.13,wood,0,.6,side*.78);
  box(gate,.11,.13,1.58,woodLight,0,1.02,side*.78);
  box(gate,.11,.13,1.58,woodLight,0,.3,side*.78);
  const brace=box(gate,.08,.88,.08,woodLight,0,.62,side*.78);brace.rotation.x=side*.7;
 }
 const gateLabel=box(gate,1.28,.44,.1,wood,0,1.48,0);
 const labelCanvas=document.createElement('canvas');labelCanvas.width=512;labelCanvas.height=180;
 const labelCtx=labelCanvas.getContext('2d');labelCtx.fillStyle='#65442e';labelCtx.fillRect(0,0,512,180);labelCtx.strokeStyle='#dfc18b';labelCtx.lineWidth=10;labelCtx.strokeRect(9,9,494,162);
 labelCtx.fillStyle='#fff0cb';labelCtx.font='bold 58px sans-serif';labelCtx.textAlign='center';labelCtx.textBaseline='middle';labelCtx.fillText('مزرعة الأبقار',256,88);
 const labelTex=new THREE.CanvasTexture(labelCanvas);labelTex.colorSpace=THREE.SRGBColorSpace;
 const labelFace=new THREE.Mesh(new THREE.PlaneGeometry(1.2,.38),new THREE.MeshBasicMaterial({map:labelTex}));labelFace.position.set(0,1.48,.06);gate.add(labelFace);
 /* Large traditional cattle barn with stone foundation, timber siding and pitched roof. */
 const barn=new THREE.Group();barn.position.set(69.3,0,-7.1);ranch.add(barn);
 box(barn,9.2,.35,6.5,stone,0,.2,0);
 box(barn,8.8,3.55,6.05,mat('#bd8750'),0,2.05,0);
 // Stone plinth trim and corner masonry make the barn feel grounded.
 for(const z of [-3.08,3.08]){
  box(barn,9.05,.22,.16,mat('#887967'),0,.43,z);
  for(const x of [-4.35,4.35])box(barn,.42,.42,.22,mat('#9a8873'),x,.43,z);
 }
 // Heavy timber corner posts and continuous wall plates.
 for(const x of [-4.34,4.34])for(const z of [-3.02,3.02])box(barn,.2,3.35,.2,woodLight,x,2.08,z);
 for(const y of [.78,3.28]){
  box(barn,8.72,.13,.13,woodLight,0,y,3.13);
  box(barn,8.72,.13,.13,woodLight,0,y,-3.13);
  for(const side of [-1,1])box(barn,.13,.13,5.95,woodLight,side*4.43,y,0);
 }
 // Individual horizontal timber boards on the front, clear of the sliding doors.
 for(const y of [.72,1.12,2.92])for(const side of [-1,1])box(barn,2.45,.075,.075,woodLight,side*3.08,y,3.13);
 // Ventilated hayloft opening below the front gable.
 box(barn,1.12,.52,.09,soilDark,0,4.02,3.12);
 for(let x=-.42;x<=.43;x+=.28)box(barn,.075,.48,.11,woodLight,x,4.02,3.19);
 box(barn,1.28,.09,.12,woodLight,0,4.31,3.18);
 for(let x=-4.1;x<=4.11;x+=.52)box(barn,.045,3.25,.055,woodLight,x,2.05,3.06);
 // Rebuilt symmetrical roof: both planes meet cleanly at one ridge.
 for(const side of [-1,1]){
  const roof=box(barn,4.75,.2,7.1,mat('#bd5945'),side*2.3,4.55,0);
  roof.rotation.z=-side*.32;
  // Matching eaves and full-length exposed rafters.
  box(barn,.14,.18,7.2,woodLight,side*4.62,3.8,0);
  box(barn,.16,3.5,.18,woodLight,side*4.32,2.05,3.08);
  for(const z of [-3.35,3.35]){
   const rafter=box(barn,4.75,.13,.14,woodLight,side*2.3,4.55,z);
   rafter.rotation.z=-side*.32;
  }
 }
 // Ridge cap sits exactly at the meeting point of the two roof planes.
 box(barn,.3,.2,7.28,woodLight,0,5.3,0);
 box(barn,.4,.08,7.34,mat('#a86a4a'),0,5.41,0);
 // Roof detailing: raised tile battens follow each roof slope without changing its geometry.
 for(const side of [-1,1]){
  const tileDetail=new THREE.Group();tileDetail.position.set(side*2.3,4.55,0);tileDetail.rotation.z=-side*.32;barn.add(tileDetail);
  const tileEdgeMat=mat('#a96a54'),tileRibMat=mat('#713d34');
  for(let z=-3.18;z<=3.19;z+=.7){
   const row=new THREE.Mesh(new THREE.BoxGeometry(4.62,.035,.045),tileEdgeMat);
   row.position.set(0,.125,z);row.castShadow=true;tileDetail.add(row);
  }
  for(let x=-1.82;x<=1.83;x+=.91){
   const seam=new THREE.Mesh(new THREE.BoxGeometry(.035,.04,6.92),tileRibMat);
   seam.position.set(x,.13,0);seam.castShadow=true;tileDetail.add(seam);
  }
 }
 // Continuous rain gutters and downpipes at the barn eaves.
 const gutterMat=mat('#55534b'),pipeMat=mat('#484943');
 for(const side of [-1,1]){
  const gutter=box(barn,.16,.13,7.34,gutterMat,side*4.61,3.72,0);gutter.castShadow=true;
  for(const z of [-3.48,3.48]){
   const pipe= new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,3.22,8),pipeMat);
   pipe.position.set(side*4.66,2.08,z);pipe.castShadow=true;pipe.receiveShadow=true;barn.add(pipe);
   const elbow=new THREE.Mesh(new THREE.TorusGeometry(.105,.045,6,10,Math.PI/2),pipeMat);
   elbow.rotation.x=Math.PI/2;elbow.position.set(side*4.66,.48,z);barn.add(elbow);
  }
 }
 // Proper triangular gable panels replace the oversized diamond-shaped cone.
 const gableShape=new THREE.Shape();
 gableShape.moveTo(-4.42,0);
 gableShape.lineTo(4.42,0);
 gableShape.lineTo(0,1.52);
 gableShape.closePath();
 const gableGeo=new THREE.ShapeGeometry(gableShape);
 const frontGable=new THREE.Mesh(gableGeo,wood);
 frontGable.position.set(0,3.78,3.075);
 frontGable.castShadow=true;frontGable.receiveShadow=true;barn.add(frontGable);
 const rearGable=new THREE.Mesh(gableGeo,wood);
 rearGable.position.set(0,3.78,-3.075);
 rearGable.rotation.y=Math.PI;
 rearGable.castShadow=true;rearGable.receiveShadow=true;barn.add(rearGable);
 /* Wide sliding stable doors, cross-bracing, hinges and ventilation window. */
 box(barn,3.15,2.55,.12,soilDark,0,1.62,3.13);
 for(const side of [-1,1]){
  box(barn,1.48,2.45,.14,woodLight,side*.78,1.62,3.22);
  for(let x=-.5;x<=.51;x+=.5)box(barn,.045,2.25,.045,wood,side*.78+x,1.62,3.31);
  const cross=box(barn,.09,2.1,.07,wood,side*.78,1.62,3.34);cross.rotation.z=side*.72;
  for(const y of [.58,2.55])box(barn,.1,.16,.09,stone,side*1.38,y,3.38);
 }
 box(barn,1.35,.62,.1,mat('#8fb5a0'),0,3.25,3.1);
 for(let x=-.55;x<=.56;x+=.55)box(barn,.07,.66,.09,woodLight,x,3.25,3.17);

 /* Interior cattle stalls, straw bedding, feed rack and warm barn lighting. */
 const barnFloor=mat('#8b7655'),strawMat=mat('#c6a35e'),strawLight=mat('#dfc17a'),stallWood=mat('#745039');
 box(barn,8.45,.09,5.72,barnFloor,0,.43,0);
 for(const x of [-2.85,0,2.85]){
  const bedding=box(barn,2.55,.055,4.55,strawMat,x,.51,-.05);
  bedding.rotation.y=(x===0?.012:-.018);
  for(let k=0;k<7;k++){
   const straw=box(barn,.48,.025,.07,strawLight,x-1.02+(k%4)*.56,.56,-1.7+Math.floor(k/4)*.42);
   straw.rotation.y=(k%2?-.28:.22);
  }
 }
 /* Sturdy timber stall dividers with repeated posts and rails. */
 const stallPosts=new THREE.InstancedMesh(new THREE.BoxGeometry(.13,1.45,.13),stallWood,12);
 const stallRails=new THREE.InstancedMesh(new THREE.BoxGeometry(2.55,.105,.11),woodLight,12);
 let postIndex=0,railIndex=0;
 for(const x of [-1.42,1.42]){
  for(const z of [-1.9,-.15,1.6]){
   dummy.position.set(x,1.16,z);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();stallPosts.setMatrixAt(postIndex++,dummy.matrix);
  }
  for(const z of [-1.1,.72]){
   for(const y of [.82,1.3]){
    dummy.position.set(x,y,z);dummy.rotation.set(0,Math.PI/2,0);dummy.scale.set(1,1,1);dummy.updateMatrix();stallRails.setMatrixAt(railIndex++,dummy.matrix);
   }
  }
 }
 stallPosts.instanceMatrix.needsUpdate=true;stallRails.instanceMatrix.needsUpdate=true;
 stallPosts.castShadow=true;stallRails.castShadow=true;barn.add(stallPosts,stallRails);
 /* Long hay manger at the rear of the barn. */
 box(barn,5.65,.2,.72,woodLight,0,.92,-2.42);
 box(barn,5.4,.18,.48,strawMat,0,1.1,-2.42);
 for(let x=-2.55;x<=2.56;x+=.42){
  const slat=box(barn,.055,.75,.07,woodLight,x,1.38,-2.08);
  slat.rotation.x=-.28;
 }
 /* Stage 3: clean drinking station, washable drain channels and practical stable details. */
 const drinkerGroup=new THREE.Group();drinkerGroup.position.set(3.35,0,1.55);barn.add(drinkerGroup);
 const drinkerStone=mat('#817b6b'),drinkMetal=mat('#777e78'),drinkWater=mat('#6faeb5');
 box(drinkerGroup,1.12,.16,.72,drinkerStone,0,.58,0);
 box(drinkerGroup,.98,.12,.59,drinkMetal,0,.72,0);
 box(drinkerGroup,.86,.035,.47,drinkWater,0,.80,0);
 for(const x of [-.49,.49])for(const z of [-.27,.27])box(drinkerGroup,.09,.42,.09,wood,x,.31,z);
 for(const x of [-.43,.43])box(drinkerGroup,.045,.2,.62,woodLight,x,.91,0);
 const tap=new THREE.Group();tap.position.set(0,.91,-.34);drinkerGroup.add(tap);
 box(tap,.07,.32,.07,drinkMetal,0,.13,0);
 box(tap,.25,.07,.07,drinkMetal,.09,.28,0);
 const valve=new THREE.Mesh(new THREE.SphereGeometry(.075,8,7),woodLight);valve.position.set(.2,.28,0);tap.add(valve);
 /* Narrow recessed drainage runs along both long walls; grates stay flush with the floor. */
 const drainMat=mat('#514b40'),grateMat=mat('#777365');
 for(const side of [-1,1]){
  box(barn,.18,.035,5.25,drainMat,side*3.96,.50,0);
  for(let z=-2.48;z<=2.49;z+=.32)box(barn,.2,.045,.045,grateMat,side*3.96,.535,z);
  box(barn,.12,.12,5.28,stone,side*3.78,.56,0);
 }
 /* Stable hardware and a compact wall-mounted care-tool rack. */
 const careRack=new THREE.Group();careRack.position.set(-3.82,0,-2.15);barn.add(careRack);
 box(careRack,.12,1.05,1.02,wood,0,1.28,0);
 for(const y of [.92,1.62])box(careRack,.16,.08,1.08,woodLight,0,y,0);
 for(let i=0;i<3;i++){
  const tool=box(careRack,.055,.62,.055,woodLight,-.03,.98,-.34+i*.32);
  tool.rotation.z=(i-1)*.08;
  box(careRack,.2,.06,.07,stone,-.03,1.3,-.34+i*.32);
 }
 /* Small straw bundles beside stall edges, clear of the central walking lane. */
 for(const [x,z] of [[-3.55,-1.8],[-3.55,.2],[-.72,1.75],[2.05,-1.8]]){
  for(let i=0;i<5;i++){
   const strand=box(barn,.34,.025,.035,strawLight,x+(i%2)*.08,.57,z+(i-2)*.055);
   strand.rotation.y=(i%2?-.22:.18);
  }
 }
 /* Side windows bring daylight into the stable. */
 for(const side of [-1,1]){
  for(const z of [-1.55,1.45]){
   box(barn,.09,.88,1.12,woodLight,side*4.43,2.55,z);
   box(barn,.045,.66,.9,mat('#91b4b2'),side*4.49,2.55,z);
   box(barn,.07,.08,1.18,wood,side*4.52,2.55,z);
   box(barn,.07,.9,.08,wood,side*4.52,2.55,z);
   box(barn,.07,.08,1.18,wood,side*4.52,2.55,z);
   box(barn,.07,.9,.08,wood,side*4.52,2.55,z);
  }
 }
 /* Warm hanging lanterns and roof support beams. */
 const lanternGlow=new THREE.MeshBasicMaterial({color:'#ffd58a'});
 for(const x of [-2.65,0,2.65]){
  box(barn,.08,.08,.08,woodLight,x,3.68,-.1);
  const cord=box(barn,.035,.48,.035,wood,x,3.43,-.1);
  const lamp=box(barn,.24,.32,.24,lanternGlow,x,3.13,-.1);
  box(barn,.32,.055,.32,wood,x,3.31,-.1);
 }
 for(const x of [-3.65,3.65]){
  const beam=box(barn,.16,.16,5.55,woodLight,x,3.42,0);
 }
 /* Attached feed-and-tool shed and visible equipment rack. */
 const toolShed=new THREE.Group();toolShed.position.set(4.9,0,-1.15);barn.add(toolShed);
 box(toolShed,2.55,.2,2.75,stone,0,.12,0);
 box(toolShed,2.35,2.2,2.5,wood,0,1.28,0);
 const toolRoof=box(toolShed,2.9,.16,2.95,mat('#9a6040'),0,2.48,0);toolRoof.rotation.x=.02;
 box(toolShed,.9,1.65,.1,soilDark,0,.95,1.28);
 for(const x of [-.48,.48])box(toolShed,.08,1.7,.1,woodLight,x,.95,1.34);
 for(let y=.6;y<2;y+=.48)box(toolShed,1.75,.07,.48,woodLight,-.12,y,-.15);
 for(let i=0;i<3;i++){const shaft=box(toolShed,.06,1.18,.06,woodLight,-.75+i*.52,.82,.18);shaft.rotation.z=(i-1)*.1;box(toolShed,.34,.09,.08,stone,-.75+i*.52,1.42,.18)}
 /* Four detailed stylized cows in the fenced pasture. */
 const muzzle=mat('#d99587'),horn=mat('#e0cfaa'),hoof=mat('#493b32'),pink=mat('#c98278');
 // Each cow receives a small, deterministic coat texture so its markings follow the body surface.
 const makeCowCoatTexture=(baseColor,spotColor,seed)=>{
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d');ctx.fillStyle=baseColor;ctx.fillRect(0,0,512,256);
  let state=seed>>>0;const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
  const drawOrganicPatch=(cx,cy,rx,ry,rotation)=>{
   ctx.save();ctx.translate(cx,cy);ctx.rotate(rotation);
   const points=[];
   for(let k=0;k<10;k++){
    const angle=k/10*Math.PI*2,rad=.72+rand()*.5;
    points.push({x:Math.cos(angle)*rx*rad,y:Math.sin(angle)*ry*rad});
   }
   ctx.beginPath();
   const first=points[0],last=points[points.length-1];
   ctx.moveTo((first.x+last.x)/2,(first.y+last.y)/2);
   for(let k=0;k<points.length;k++){
    const p=points[k],next=points[(k+1)%points.length];
    ctx.quadraticCurveTo(p.x,p.y,(p.x+next.x)/2,(p.y+next.y)/2);
   }
   ctx.closePath();ctx.fill();ctx.restore();
  };
  ctx.fillStyle=spotColor;
  const patchCount=6+(seed%3);
  for(let k=0;k<patchCount;k++){
   const cx=48+rand()*416,cy=24+rand()*208;
   const rx=18+rand()*43,ry=12+rand()*27;
   drawOrganicPatch(cx,cy,rx,ry,(rand()-.5)*.85);
  }
  // A restrained coat grain adds softness without turning into visual noise.
  for(let k=0;k<1050;k++){
   const x=rand()*512,y=rand()*256,len=1.2+rand()*3.8;
   ctx.globalAlpha=.035+rand()*.055;
   ctx.strokeStyle=rand()>.5?'#ffffff':'#756451';
   ctx.lineWidth=.45+rand()*.45;
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+len*.55,y-len*.35);ctx.stroke();
  }
  ctx.globalAlpha=1;
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.ClampToEdgeWrapping;
  return texture;
 };
 const cowBaseColors=['#f5f0e3','#e8dcc5','#efe9dc','#f7f2e8'];
 const cowPatchColors=['#49382f','#8b5a38','#4c4037','#a58a70'];
 const makeCow=(x,z,scale,turn,index)=>{
  const cow=new THREE.Group();
  const coatTexture=makeCowCoatTexture(cowBaseColors[index%4],cowPatchColors[index%4],202600+index*7919);
  const coatMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',map:coatTexture,roughness:.96});
  const muzzleMaterial=[muzzle,mat('#b97970'),mat('#c58d80'),mat('#d09a8d')][index%4];cow.position.set(x,0,z);cow.rotation.y=turn;cow.scale.setScalar(scale);ranch.add(cow);
  const part=(geo,material,px,py,pz,parent=cow)=>{const m=new THREE.Mesh(geo,material);m.position.set(px,py,pz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m};
  const body=part(new THREE.SphereGeometry(.78,24,18),coatMaterial,0,1.08,0);body.scale.set(1.16,.66,.82);
  // Compact shoulder and rump blend into the torso without creating oversized bulges.
  const shoulder=part(new THREE.SphereGeometry(.43,18,14),coatMaterial,0,1.15,.43);shoulder.scale.set(.76,.7,.72);
  const rump=part(new THREE.SphereGeometry(.43,18,14),coatMaterial,0,1.14,-.43);rump.scale.set(.8,.7,.74);
  // Organic UV coat markings are painted into the material and wrap smoothly around the torso.
  // This avoids raised round patches and keeps the silhouette clean.
  const neck=part(new THREE.SphereGeometry(.34,12,10),coatMaterial,0,1.34,.61);neck.scale.set(.72,.98,.72);
  const headPivot=new THREE.Group();headPivot.position.set(0,1.52,.82);cow.add(headPivot);
  const skull=part(new THREE.SphereGeometry(.35,16,12),coatMaterial,0,.02,.12,headPivot);skull.scale.set(.8,.88,.9);
  const muzzleMesh=part(new THREE.SphereGeometry(.27,20,14),muzzleMaterial,0,-.17,.43,headPivot);muzzleMesh.scale.set(1.12,.76,.8);
  // A soft bridge and rounded muzzle give the face a friendly, readable silhouette.
  const noseBridge=part(new THREE.SphereGeometry(.14,14,10),coatMaterial,0,-.035,.39,headPivot);noseBridge.scale.set(.72,1.05,.78);
  const detailDark=mat('#40352e'),bellMetal=mat('#b99755'),eyeWhite=mat('#fff8e9'),eyeIris=mat('#704b36');
  const nostrils=[];
  for(const side of [-1,1]){
   const nostril=part(new THREE.SphereGeometry(.039,10,8),detailDark,side*.112,-.16,.638,headPivot);
   nostril.scale.set(1,.72,.48);nostrils.push(nostril);
   // Tiny warm highlights make the nostrils and nose look softly sculpted.
   part(new THREE.SphereGeometry(.012,7,6),mat('#f4c0ad'),side*.112,-.135,.646,headPivot);
  }
  // A curved smile replaces the dark flat-looking muzzle mark.
  const smileCurve=new THREE.CatmullRomCurve3([
   new THREE.Vector3(-.105,-.265,.595),new THREE.Vector3(-.055,-.292,.612),
   new THREE.Vector3(0,-.3,.616),new THREE.Vector3(.055,-.292,.612),
   new THREE.Vector3(.105,-.265,.595)
  ]);
  const mouthLine=new THREE.Mesh(new THREE.TubeGeometry(smileCurve,12,.009,5,false),detailDark);
  mouthLine.castShadow=true;headPivot.add(mouthLine);
  const ears=[],eyes=[];
  for(const side of [-1,1]){
   const earPivot=new THREE.Group();earPivot.position.set(side*.3,.12,.02);headPivot.add(earPivot);
   const ear=part(new THREE.SphereGeometry(.19,12,9),coatMaterial,side*.06,0,0,earPivot);ear.scale.set(1.55,.48,.72);ear.rotation.z=side*.2;
   const innerEar=part(new THREE.SphereGeometry(.115,10,8),muzzleMaterial,side*.065,-.012,.045,earPivot);innerEar.scale.set(1.28,.4,.68);
   ears.push({pivot:earPivot,side});
   const hornMesh=part(new THREE.ConeGeometry(.078,.3,8),horn,side*.22,.43,.05,headPivot);hornMesh.rotation.z=side*-.24;
   // Layered eyes: warm ivory sclera, brown iris, dark pupil and a bright catchlight.
   const eyeGroup=new THREE.Group();eyeGroup.position.set(side*.19,.13,.36);headPivot.add(eyeGroup);
   const sclera=part(new THREE.SphereGeometry(.075,12,10),eyeWhite,0,0,0,eyeGroup);sclera.scale.set(1,.9,.58);
   const iris=part(new THREE.SphereGeometry(.048,10,8),eyeIris,0,-.003,.038,eyeGroup);iris.scale.set(1,.98,.55);
   const pupil=part(new THREE.SphereGeometry(.027,9,7),detailDark,0,-.003,.061,eyeGroup);pupil.scale.set(1,1,.55);
   part(new THREE.SphereGeometry(.014,8,6),mat('#ffffff'),-.012,.021,.076,eyeGroup);
   eyes.push(eyeGroup);
   // A soft coat-colored brow frames the eye without hiding it.
   const brow=part(new THREE.SphereGeometry(.088,10,7),coatMaterial,side*.19,.205,.345,headPivot);brow.scale.set(1,.2,.52);
  }
  const jaw=part(new THREE.SphereGeometry(.19,12,8),muzzleMaterial,0,-.29,.35,headPivot);jaw.scale.set(1,.36,.8);
  // Four articulated legs with separate lower joints and hooves.
  const legs=[];
  for(const [lx,lz] of [[-.48,.42],[.48,.42],[-.48,-.42],[.48,-.42]]){
   const hip=new THREE.Group();hip.position.set(lx*.9,.79,lz*.94);cow.add(hip);
   // Soft shoulder-to-cannon taper: fuller muscle high on the leg, narrower toward the fetlock.
   const upper=part(new THREE.CylinderGeometry(.078,.105,.39,10),coatMaterial,0,-.19,0,hip);
   const upperMuscle=part(new THREE.SphereGeometry(.105,10,8),coatMaterial,0,-.105,.004,hip);
   upperMuscle.scale.set(.86,1.48,.9);
   const knee=new THREE.Group();knee.position.set(0,-.37,0);hip.add(knee);
   const lower=part(new THREE.CylinderGeometry(.052,.068,.3,9),coatMaterial,0,-.145,0,knee);
   // Small rounded knee and fetlock transitions remove the rigid pipe-like silhouette.
   const kneeCap=part(new THREE.SphereGeometry(.067,10,8),coatMaterial,0,-.035,.012,knee);
   kneeCap.scale.set(.92,1.08,.82);
   const fetlock=part(new THREE.SphereGeometry(.066,10,8),coatMaterial,0,-.292,.012,knee);
   fetlock.scale.set(.9,.82,.9);
   const hoofMesh=part(new THREE.SphereGeometry(.105,12,9),hoof,0,-.365,.035,knee);
   hoofMesh.scale.set(1.02,.61,1.32);
   hoofMesh.rotation.y=.08;
   // Two rounded, slightly splayed toes and a fine central cleft form a compact cloven hoof.
   for(const toeSide of [-1,1]){
    const toe=part(new THREE.SphereGeometry(.056,10,8),hoof,toeSide*.043,-.382,.085,knee);
    toe.scale.set(.82,.68,1.08);
   }
   const cleft=part(new THREE.BoxGeometry(.012,.038,.075),detailDark,0,-.397,.145,knee);
   const sole=part(new THREE.SphereGeometry(.083,10,7),mat('#302a25'),0,-.416,.025,knee);
   sole.scale.set(1,.16,1.12);
   legs.push({hip,knee,hoof:hoofMesh,upper,lower,front:lz>0,side:lx,phase:(lx>0?Math.PI:0)+(lz>0?0:Math.PI/2)});
  }
  // Udder, teats, and a flexible tail make the silhouette read as a dairy cow.
  const udder=part(new THREE.SphereGeometry(.2,14,10),muzzleMaterial,0,.77,.02);udder.scale.set(1.04,.74,1.22);
  // A soft upper crease and four naturally tapered teats improve the dairy anatomy.
  const udderCrease=part(new THREE.TorusGeometry(.115,.012,5,14),mat('#a96f68'),0,.835,.018);udderCrease.rotation.x=Math.PI/2;udderCrease.scale.set(1.08,.9,1);
  const teats=[];
  for(const [ux,uz] of [[-.1,.1],[.1,.1],[-.1,-.1],[.1,-.1]]){
   const teat=part(new THREE.CylinderGeometry(.022,.03,.13,8),pink,ux,.625,uz);
   teat.rotation.x=uz*.12;teats.push(teat);
  }
  const tailPivot=new THREE.Group();tailPivot.position.set(0,1.28,-.92);cow.add(tailPivot);
  const tailTipPivot=new THREE.Group();tailTipPivot.position.set(0,-.48,-.09);tailPivot.add(tailTipPivot);
  const tailMaterial=mat(index%2?'#49382f':'#5c4638');
  const tailStem=part(new THREE.CylinderGeometry(.035,.05,.62,7),tailMaterial,0,-.3,-.06,tailPivot);tailStem.rotation.x=-.24;
  const tailTuft=part(new THREE.SphereGeometry(.105,8,7),tailMaterial,0,-.14,-.02,tailTipPivot);tailTuft.scale.set(.72,1.45,.72);
  // Collar and bell are separate from the head so they follow the body naturally.
  const collarMat=mat(index%2?'#80503b':'#9b6542');
  const collar=new THREE.Mesh(new THREE.TorusGeometry(.39,.045,8,20),collarMat);collar.rotation.x=Math.PI/2;collar.position.set(0,1.23,.57);collar.scale.set(1,1,.82);cow.add(collar);
  const bellPivot=new THREE.Group();bellPivot.position.set(0,1.12,.67);cow.add(bellPivot);
  const bell=part(new THREE.SphereGeometry(.11,10,8),bellMetal,0,-.08,0,bellPivot);bell.scale.set(.8,1.15,.65);
  part(new THREE.SphereGeometry(.035,8,6),detailDark,0,-.17,0,bellPivot);
  return {group:cow,body,shoulder,rump,neck,head:headPivot,jaw,ears,eyes,nostrils,udder,teats,tail:tailPivot,tailTip:tailTipPivot,bell:bellPivot,legs,phase:index*2.17,homeX:x,homeZ:z,targetX:x,targetZ:z,state:'travel',activity:index%3===0?'graze':index%3===1?'drink':'rest',stateTimer:0,restBlend:0,fedDay:0,milkReady:false,roamX:1.15+(index%2)*.35,roamZ:1.35,speed:.52+(index%3)*.07,turn,blinkAt:3+index*1.7,blink:0,weightShift:0};
 };
 const cows=[makeCow(58.8,5.5,.9,.3,0),makeCow(64.2,7.4,1.02,-.35,1),makeCow(70.1,5.6,.88,.65,2),makeCow(60.5,12.2,.92,-.2,3)];
 cattleActors=cows;
 cows.forEach((cow,i)=>{const saved=game.cattleStatus?.[i];if(saved){cow.fedDay=saved.fedDay||0;cow.milkReady=!!saved.milkReady;if(cow.milkReady)cow.udder.scale.y=1.1}});
 /* Feeding and watering stations in the front half of the paddock. */
 const trough=new THREE.Group();trough.position.set(72,0,7.6);ranch.add(trough);
 box(trough,2.35,.3,.72,woodLight,0,.72,0);
 box(trough,2.15,.12,.55,water,0,.91,0);
 for(const x of [-.9,.9])for(const z of [-.22,.22])box(trough,.1,.7,.1,wood,x,.35,z);
 const hay=mat('#c7a45e');
 for(let i=0;i<3;i++){const bale=box(ranch,.85,.58,.72,hay,56.7+i*.92,.32,12.7);bale.rotation.y=i*.18;for(let y=0;y<3;y++)box(ranch,.9,.025,.74,woodLight,56.7+i*.92,.12+y*.19,12.7)}
 const waterBarrel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.46,.95,10),wood);waterBarrel.position.set(74.2,.48,-3.8);ranch.add(waterBarrel);
 for(const y of [.18,.72]){const hoop=new THREE.Mesh(new THREE.TorusGeometry(.45,.025,5,12),stone);hoop.rotation.x=Math.PI/2;hoop.position.set(74.2,y,-3.8);ranch.add(hoop)}
 /* Outdoor pasture: grazing lawns, shade shelter, wallow and natural enrichment. */
 const pastureGrass=mat('#789653'),pastureGrassLight=mat('#9caf67'),mudMat=mat('#70513a'),mudEdge=mat('#9a8059'),shadeCloth=mat('#b7a477'),shadeDark=mat('#76543a');
 const grazingPatch=(x,z,sx,sz,rotation=0)=>{
  const patch=new THREE.Mesh(new THREE.CircleGeometry(1,18),pastureGrass);
  patch.rotation.x=-Math.PI/2;patch.rotation.z=rotation;patch.position.set(x,.045,z);patch.scale.set(sx,sz,1);ranch.add(patch);
 };
 grazingPatch(59.1,-7.4,3.5,2.1,.18);grazingPatch(62.1,14.1,4.1,1.55,-.12);grazingPatch(73.5,11.4,2.1,3.1,.24);
 /* One instanced batch of meadow tufts adds visible pasture texture at low cost. */
 const tuftGeo=new THREE.ConeGeometry(.055,.32,5),tufts=new THREE.InstancedMesh(tuftGeo,pastureGrassLight,180),pastureDummy=new THREE.Object3D();
 for(let i=0;i<180;i++){
  const zone=i%3,x=zone===0?55.5+(i*17%43)/10:zone===1?58+(i*13%39)/10:70.5+(i*7%45)/10;
  const z=zone===0?-10.5+(i*11%24)/10:zone===1?11.1+(i*5%45)/10:-1+(i*19%105)/10;
  pastureDummy.position.set(x,.16,z);pastureDummy.rotation.set(0,(i*2.399)%6.28,(i%5-2)*.12);
  const scale=.65+(i%6)*.09;pastureDummy.scale.set(scale,scale,scale);pastureDummy.updateMatrix();tufts.setMatrixAt(i,pastureDummy.matrix);
  if(tufts.setColorAt)tufts.setColorAt(i,new THREE.Color(i%4===0?'#b0b96b':i%3===0?'#879f57':'#9caf67'));
 }
 tufts.instanceMatrix.needsUpdate=true;if(tufts.instanceColor)tufts.instanceColor.needsUpdate=true;ranch.add(tufts);
 /* Shaded resting shelter along the back-right fence, clear of the barn and animal route. */
 const shade=new THREE.Group();shade.position.set(74.1,0,-8.8);ranch.add(shade);
 for(const x of [-1.55,1.55])for(const z of [-1.35,1.35]){
  box(shade,.16,2.45,.16,shadeDark,x,1.22,z);
  box(shade,.25,.12,.25,stone,x,.12,z);
 }
 const canopy=box(shade,3.55,.16,3.25,shadeCloth,0,2.52,0);canopy.rotation.z=.025;
 for(const x of [-1.35,0,1.35])box(shade,.055,.08,3.1,woodLight,x,2.43,0);
 box(shade,3.35,.08,.1,woodLight,0,2.42,1.45);
 /* Cool muddy wallow with a raised earthen rim and flat water sheen. */
 const wallow=new THREE.Group();wallow.position.set(57.2,0,-8.1);ranch.add(wallow);
 const rim=new THREE.Mesh(new THREE.CylinderGeometry(2.0,2.05,.13,20),mudEdge);rim.position.y=.08;wallow.add(rim);
 const mud=new THREE.Mesh(new THREE.CircleGeometry(1.78,20),mudMat);mud.rotation.x=-Math.PI/2;mud.position.y=.155;wallow.add(mud);
 const puddle=new THREE.Mesh(new THREE.CircleGeometry(.72,18),water);puddle.rotation.x=-Math.PI/2;puddle.position.set(.35,.17,-.18);puddle.scale.set(1.2,.72,1);wallow.add(puddle);
 for(let i=0;i<9;i++){
  const pebble=new THREE.Mesh(new THREE.DodecahedronGeometry(.12+(i%3)*.035,0),stone);
  const a=i*2.399;pebble.position.set(Math.cos(a)*1.93,.12,Math.sin(a)*1.93);pebble.scale.set(1,.55,.8);wallow.add(pebble);
 }
 /* Mineral lick and a small salt block on a timber stand. */
 const mineral=new THREE.Group();mineral.position.set(75.1,0,5.2);ranch.add(mineral);
 box(mineral,.82,.22,.72,wood,0,.48,0);box(mineral,.52,.42,.48,mat('#d9d2b5'),0,.79,0);
 box(mineral,.9,.08,.78,woodLight,0,.35,0);
 /* Low shrubs and field stones soften the perimeter without obstructing movement. */
 const shrubGeo=new THREE.IcosahedronGeometry(.34,1),shrubMat=mat('#547c43');
 const shrubs=new THREE.InstancedMesh(shrubGeo,shrubMat,12);
 for(let i=0;i<12;i++){
  const side=i%4,x=side===0?54.1:side===1?75.4:57.1+(i%3)*6.2,z=side===2?-11.4:side===3?15.1:-10.8+(i%3)*10.4;
  pastureDummy.position.set(x,.29,z);pastureDummy.rotation.set(0,i*1.7,0);pastureDummy.scale.set(.8+(i%3)*.16,.7+(i%2)*.18,.8);pastureDummy.updateMatrix();shrubs.setMatrixAt(i,pastureDummy.matrix);
  shrubs.setColorAt(i,new THREE.Color(i%2?'#668b4b':'#547c43'));
 }
 shrubs.instanceMatrix.needsUpdate=true;if(shrubs.instanceColor)shrubs.instanceColor.needsUpdate=true;shrubs.castShadow=true;ranch.add(shrubs);
 const pastureRocks=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.22,0),stone,18);
 for(let i=0;i<18;i++){
  const a=i*2.399;pastureDummy.position.set(55.2+Math.cos(a)*10.2,.13,-.5+Math.sin(a)*13.2);pastureDummy.rotation.set(i*.12,a,.08);pastureDummy.scale.set(1.2,.55,.85);pastureDummy.updateMatrix();pastureRocks.setMatrixAt(i,pastureDummy.matrix);
 }
 pastureRocks.instanceMatrix.needsUpdate=true;ranch.add(pastureRocks);
 /* Sale board stays outside the entrance until the property is purchased. */
 const sale=new THREE.Group();sale.position.set(51.35,0,0);scene.add(sale);
 box(sale,.14,1.8,.14,wood,0,.9,0);box(sale,1.7,.95,.14,woodLight,0,1.55,0);
 const saleCanvas=document.createElement('canvas');saleCanvas.width=512;saleCanvas.height=280;
 const ctx=saleCanvas.getContext('2d');ctx.fillStyle='#65442e';ctx.fillRect(0,0,512,280);ctx.strokeStyle='#e4c58c';ctx.lineWidth=12;ctx.strokeRect(12,12,488,256);
 ctx.fillStyle='#fff2d3';ctx.textAlign='center';ctx.font='bold 60px sans-serif';ctx.fillText('حضيرة أبقار',256,100);ctx.font='bold 48px sans-serif';ctx.fillText('650 ذهب',256,190);
 const saleTex=new THREE.CanvasTexture(saleCanvas);saleTex.colorSpace=THREE.SRGBColorSpace;
 const saleFace=new THREE.Mesh(new THREE.PlaneGeometry(1.55,.82),new THREE.MeshBasicMaterial({map:saleTex}));saleFace.position.set(0,1.55,.085);sale.add(saleFace);
 sale.userData.farmBuilding={name:'حضيرة الأبقار للبيع',subtitle:'أرض واسعة بنفس مساحة بستان الرمان، حظيرة كبيرة، كوخ معدات، أربع بقرات، معلف ومشربية ماء وسياج كامل. اضغط E قرب اللوحة للشراء مقابل 650 ذهباً.','icon':'🐄'};farmBuildings.push(sale);
 registerFarmBuilding(ranch,'حضيرة الأبقار','مزرعة أبقار مسوّرة مع حظيرة رئيسية وكوخ معدات ومعلف ومشربية وأربع بقرات','🐄');
 ranch.visible=true;sale.visible=!game.cattleFarmOwned;
 return {ranch,sale};
}

/* Two additional production buildings: complete 3D structures with real saved production loops. */
function addGrainMill(x,z){
 const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);registerFarmBuilding(g,'مطحنة الحبوب','تشتريها لتحويل القمح المخزّن إلى دقيق يُستخدم في المخبز','🌾');
 const plaster=mat('#d9c18c'),trim=mat('#75513a'),roof=mat('#9c5140'),metal=mat('#555b55');
 box(g,4.35,.22,3.7,stone,0,.11,0);box(g,4.05,2.65,3.35,plaster,0,1.48,0);
 for(const side of [-1,1]){const panel=box(g,4.35,.16,2.35,roof,0,3.15,side*.7);panel.rotation.x=side*.52;box(g,4.42,.12,.13,trim,0,2.48,side*1.58)}
 box(g,.95,1.75,.09,trim,0,.98,1.7);box(g,.72,1.52,.05,woodLight,0,.93,1.76);
 for(const side of [-1,1]){box(g,.82,.78,.08,trim,side*1.28,1.58,1.72);box(g,.64,.6,.035,mat('#a9c4b8'),side*1.28,1.58,1.77);box(g,.06,.68,.045,woodLight,side*1.28,1.58,1.8)}
 /* Large mill wheel and eight spokes are unmistakable from the farm camera. */
 const wheel=new THREE.Group();wheel.position.set(2.12,2.45,.25);wheel.rotation.y=Math.PI/2;g.add(wheel);
 const rim=new THREE.Mesh(new THREE.TorusGeometry(.92,.105,8,32),trim);wheel.add(rim);
 const hub=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,.28,12),metal);hub.rotation.x=Math.PI/2;wheel.add(hub);
 for(let i=0;i<8;i++){const a=i*Math.PI/4;const spoke=box(wheel,.1,1.78,.12,woodLight,Math.cos(a)*.0,0,0);spoke.position.set(Math.cos(a)*.43,Math.sin(a)*.43,0);spoke.rotation.z=-a}
 const chimney=box(g,.52,1.55,.52,mat('#8b715d'),-1.42,3.15,-.9);box(g,.72,.13,.72,stone,-1.42,3.96,-.9);
 box(g,1.15,.12,.8,woodLight,0,.18,2.02);
 return g;
}
function addCountryBakery(x,z){
 const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);registerFarmBuilding(g,'المخبز الريفي','تستخدم الدقيق والبيض لصناعة الخبز وبيعه مقابل الذهب','🍞');
 const wall=mat('#e9c995'),trim=mat('#744a32'),roof=mat('#a94f3c'),brick=mat('#a85c45');
 box(g,4.55,.22,3.75,stone,0,.11,0);box(g,4.25,2.55,3.4,wall,0,1.42,0);
 for(const side of [-1,1]){const slope=box(g,4.5,.17,2.3,roof,0,3.08,side*.72);slope.rotation.x=side*.5}
 box(g,4.48,.12,.14,trim,0,2.43,1.62);box(g,.95,1.72,.09,trim,0,.98,1.73);box(g,.72,1.5,.05,woodLight,0,.95,1.79);
 /* Working oven façade, stone counter, display shelf and baked loaves. */
 box(g,1.48,1.12,.28,brick,1.28,.82,1.78);box(g,1.05,.72,.12,mat('#3e3028'),1.28,.82,1.96);
 const ovenArch=new THREE.Mesh(new THREE.TorusGeometry(.48,.09,8,20,Math.PI),trim);ovenArch.position.set(1.28,1.22,2.02);g.add(ovenArch);
 box(g,1.45,.16,.55,stone,-1.18,.92,1.88);box(g,1.42,.12,.5,woodLight,-1.18,1.08,1.88);
 for(let i=0;i<3;i++){const loaf=sphere(g,.18,mat('#bd7b3f'),-.65+i*.48,1.28,1.88,1.35,.58,.72);loaf.rotation.z=(i-1)*.08}
 const chimney=box(g,.62,1.9,.62,brick,1.38,3.18,-.88);box(g,.78,.14,.78,stone,1.38,4.16,-.88);
 for(const side of [-1,1]){box(g,.12,1.8,.12,trim,side*1.9,.98,1.58);box(g,.15,.12,.22,woodLight,side*1.9,.12,1.58)}
 const awning=box(g,2.15,.16,.95,roof,-.1,2.22,2.08);awning.rotation.x=-.12;
 for(let i=0;i<5;i++)box(g,.06,.18,.08,i%2?mat('#f1dfb7'):trim,-1+i*.45,2.08,2.5);
 return g;
}
/* Compact production workshops share one readable architectural style, but each has a distinct production prop. */
function addProductionWorkshop(x,z,key){
 const def=FARM_BUILDING_DEFS[key],g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
 const palettes={dairy:{wall:'#e6ddc2',roof:'#638f9b',trim:'#526d73',accent:'#f3e9d1'},oilPress:{wall:'#d8bd82',roof:'#6d8b45',trim:'#66502f',accent:'#c28b32'},jamKitchen:{wall:'#e8c1a6',roof:'#a84e5a',trim:'#75424a',accent:'#b82e48'}};
 const p=palettes[key],wall=mat(p.wall),roof=mat(p.roof),trim=mat(p.trim),accent=mat(p.accent);
 registerFarmBuilding(g,def.label,def.effect,key==='dairy'?'🧀':key==='oilPress'?'🫒':'🍯');
 box(g,4.1,.2,3.55,stone,0,.1,0);box(g,3.82,2.35,3.25,wall,0,1.37,0);
 for(const side of [-1,1]){const plane=box(g,4.18,.16,2.1,roof,0,2.82,side*.69);plane.rotation.x=side*.48;box(g,4.22,.1,.13,trim,0,2.25,side*1.48)}
 box(g,.88,1.65,.09,trim,0,.94,1.66);box(g,.68,1.42,.05,accent,0,.9,1.72);
 for(const side of [-1,1]){box(g,.68,.62,.07,trim,side*1.25,1.55,1.66);box(g,.5,.46,.035,mat('#b7d0c8'),side*1.25,1.55,1.71)}
 box(g,.62,1.45,.62,trim,-1.45,2.75,-.82);box(g,.76,.12,.76,stone,-1.45,3.5,-.82);
 box(g,1.45,.12,.7,woodLight,0,.18,2.02);
 if(key==='dairy'){const wheel=new THREE.Mesh(new THREE.TorusGeometry(.43,.085,8,24),accent);wheel.position.set(1.28,1.02,1.92);g.add(wheel);for(let i=0;i<4;i++){const spoke=box(g,.07,.78,.08,trim,1.28,1.02,1.92);spoke.rotation.z=i*Math.PI/4}}
 else if(key==='oilPress'){box(g,.82,.72,.7,trim,1.12,.58,1.72);const press=new THREE.Mesh(new THREE.CylinderGeometry(.28,.34,.62,12),accent);press.position.set(1.12,1.18,1.72);g.add(press);box(g,.92,.1,.62,woodLight,1.12,1.58,1.72)}
 else{for(let i=0;i<3;i++){const jar=new THREE.Mesh(new THREE.CylinderGeometry(.16,.19,.42,10),accent);jar.position.set(.62+i*.43,1.05,1.92);g.add(jar);box(g,.24,.08,.24,trim,.62+i*.43,1.31,1.92)}}
 return g;
}
/* A lived-in farmhouse with a porch, pitched roof, chimney and garden details. */
/* Farmhouse yard: a stone well, stacked firewood, wheelbarrow and kitchen garden. */
function addFarmhouseYard(){
 const yard=new THREE.Group();yard.position.set(-16,0,2.8);scene.add(yard);
 const darkWood=mat('#65452f'),logMat=mat('#9a7049'),metal=mat('#59605a'),yardRoof=mat('#70443a'),yardTrim=mat('#75523b');
 const dummy=new THREE.Object3D();
 /* Small stone well with a timber roof and visible water. */
 const wellStone=new THREE.InstancedMesh(new THREE.BoxGeometry(.42,.34,.42),stone,12);
 for(let i=0;i<12;i++){const a=i*Math.PI*2/12;dummy.position.set(-2.8+Math.cos(a)*.62,.45,4.35+Math.sin(a)*.62);dummy.rotation.set(0,-a,0);dummy.scale.set(1,1,1);dummy.updateMatrix();wellStone.setMatrixAt(i,dummy.matrix)}
 wellStone.instanceMatrix.needsUpdate=true;wellStone.castShadow=true;yard.add(wellStone);
 const waterDisk=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.045,16),water);waterDisk.position.set(-2.8,.58,4.35);yard.add(waterDisk);
 for(const side of [-1,1])box(yard,.13,1.65,.13,wood,-2.8+side*.78,1.25,4.35);
 const wellRoof=box(yard,1.95,.14,1.25,yardRoof,-2.8,2.12,4.35);wellRoof.rotation.x=-.12;
 for(const side of [-1,1])box(yard,.08,.18,1.3,yardTrim,-2.8+side*.94,2.0,4.35);
 const axle=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,1.75,8),darkWood);axle.rotation.z=Math.PI/2;axle.position.set(-2.8,1.58,4.35);yard.add(axle);
 /* Firewood stacked neatly beside the wall. */
 const logs=new THREE.InstancedMesh(new THREE.CylinderGeometry(.105,.105,.82,7),logMat,10);
 for(let i=0;i<10;i++){const row=Math.floor(i/5),col=i%5;dummy.position.set(2.25+(col-2)*.2,.22+row*.22,3.9+(row%2)*.12);dummy.rotation.set(0,0,Math.PI/2);dummy.scale.set(1,1,1);dummy.updateMatrix();logs.setMatrixAt(i,dummy.matrix)}
 logs.instanceMatrix.needsUpdate=true;logs.castShadow=true;yard.add(logs);
 for(const side of [-1,1])box(yard,.12,.48,.13,darkWood,2.25+side*.48,.25,3.85);
 /* Wheelbarrow with metal wheel, tub and timber handles. */
 const barrow=new THREE.Group();barrow.position.set(2.65,0,5.65);barrow.rotation.y=-.28;yard.add(barrow);
 const tub=new THREE.Mesh(new THREE.BoxGeometry(.72,.22,.9),mat('#9a6843'));tub.position.y=.48;tub.rotation.x=-.08;tub.castShadow=true;barrow.add(tub);
 for(const side of [-1,1]){const handle=box(barrow,.075,.075,.95,woodLight,side*.28,.37,-.72);handle.rotation.x=-.08;const leg=box(barrow,.07,.34,.07,metal,side*.23,.18,.28);leg.rotation.x=-.18}
 const wheel=new THREE.Mesh(new THREE.TorusGeometry(.22,.055,7,14),metal);wheel.position.set(0,.24,-.82);wheel.rotation.y=Math.PI/2;barrow.add(wheel);
 const hub=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.16,8),stone);hub.rotation.z=Math.PI/2;hub.position.copy(wheel.position);barrow.add(hub);
 /* Three raised herb beds with small varied crops. */
 const soilMat=mat('#594b34'),bedWood=mat('#806044'),cropMats=[mat('#668e43'),mat('#86a94e'),mat('#4e783b')];
 for(let bed=0;bed<3;bed++){
  const bx=-1.85+bed*1.25,bz=7.25;
  box(yard,1.02,.16,1.35,bedWood,bx,.2,bz);box(yard,.88,.055,1.2,soilMat,bx,.3,bz);
  for(let row=0;row<3;row++)for(let col=0;col<3;col++){
   const px=bx-.28+col*.28,pz=bz-.42+row*.42;
   const stem=new THREE.Mesh(new THREE.ConeGeometry(.075,.32,5),cropMats[(bed+row+col)%3]);
   stem.position.set(px,.49,pz);stem.scale.set(.8,1,.8);stem.castShadow=false;yard.add(stem);
  }
 }
 /* Warm entrance lanterns use emissive materials instead of extra light sources. */
 const glow=new THREE.MeshStandardMaterial({color:'#ffe3a5',emissive:'#d99a42',emissiveIntensity:.9});
 for(const lx of [-2.35,2.35]){
  box(yard,.1,1.45,.1,yardTrim,lx,.73,2.55);box(yard,.36,.08,.36,woodLight,lx,1.5,2.55);
  sphere(yard,.13,glow,lx,1.34,2.55,1,1.15,1);box(yard,.42,.07,.42,yardTrim,lx,1.62,2.55);
 }
}
/* A friendly, stylized farmer character standing by the farmhouse path. */
function addFarmer(){
 const farmer=new THREE.Group();farmer.position.set(-12.75,0,6.25);farmer.rotation.y=-.18;scene.add(farmer);
 const shirt=mat('#6f9990'),shirtLight=mat('#9bb9a9'),overalls=mat('#345b70'),denimLight=mat('#66899a'),denimDark=mat('#294858'),skin=mat('#dca77e'),skinShade=mat('#b87958'),boots=mat('#49372b'),bootLight=mat('#70513a'),hair=mat('#493326'),hairLight=mat('#765039'),hat=mat('#c89b52'),hatLight=mat('#e0b96e'),hatBand=mat('#795039'),dark=mat('#302923'),eye=mat('#29231f'),scarf=mat('#b65342'),brass=mat('#d4ad5c'),stitch=mat('#9bb2a8'),canvas=mat('#b99564');
 const makePart=(parent,geometry,material,x,y,z)=>{const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh};
 const root=new THREE.Group();farmer.add(root);
 // Boots, articulated trouser legs and reinforced knees.
 const legs=[];
 for(const side of [-1,1]){
  const pivot=new THREE.Group();pivot.position.set(side*.19,.68,0);root.add(pivot);
  const trouser=makePart(pivot,new THREE.CapsuleGeometry(.115,.31,3,7),overalls,0,-.25,0);trouser.scale.set(1,1,.92);
  makePart(pivot,new THREE.BoxGeometry(.29,.14,.43),boots,0,-.52,.075);
  makePart(pivot,new THREE.BoxGeometry(.3,.055,.44),bootLight,0,-.58,.075);
  makePart(pivot,new THREE.BoxGeometry(.24,.045,.018),dark,0,-.43,.292);
  makePart(pivot,new THREE.BoxGeometry(.19,.12,.035),denimLight,0,-.08,.105);
  legs.push({pivot,side});
 }
 // Body, work shirt and shaped denim overalls.
 makePart(root,new THREE.CylinderGeometry(.255,.32,.61,12),shirt,0,.99,0);
 makePart(root,new THREE.SphereGeometry(.255,12,9),shirt,0,.78,0).scale.set(1,.45,.95);
 makePart(root,new THREE.BoxGeometry(.48,.38,.13),overalls,0,.94,.205);
 makePart(root,new THREE.BoxGeometry(.36,.34,.13),overalls,0,1.19,.205);
 makePart(root,new THREE.BoxGeometry(.39,.045,.025),denimDark,0,.76,.276);
 // Bib pocket with seam and brass buttons.
 makePart(root,new THREE.BoxGeometry(.2,.16,.025),denimLight,0,1.17,.285);
 makePart(root,new THREE.BoxGeometry(.15,.018,.012),stitch,0,1.23,.302);
 for(const side of [-1,1]){
  const strap=makePart(root,new THREE.BoxGeometry(.082,.43,.07),denimLight,side*.145,1.22,.265);strap.rotation.z=side*-.1;
  makePart(root,new THREE.SphereGeometry(.035,8,6),brass,side*.145,1.38,.307);
  makePart(root,new THREE.SphereGeometry(.012,6,5),dark,side*.145,1.38,.327);
 }
 // Neck and a shaped, expressive head.
 makePart(root,new THREE.CylinderGeometry(.09,.105,.16,10),skin,0,1.36,0);
 const head=new THREE.Group();head.position.set(0,1.62,.015);root.add(head);
 makePart(head,new THREE.SphereGeometry(.25,16,12),skin,0,0,0);
 // Hair cap and side locks.
 makePart(head,new THREE.SphereGeometry(.205,12,9),hair,0,.115,-.055).scale.set(1.05,.72,1);
 for(const side of [-1,1]){
  makePart(head,new THREE.SphereGeometry(.09,9,7),hair,side*.19,-.015,-.005);
  makePart(head,new THREE.CapsuleGeometry(.045,.12,3,6),hairLight,side*.19,-.09,.035).rotation.z=side*.18;
  // Ears, eyes, eyebrows and cheek tint.
  makePart(head,new THREE.SphereGeometry(.052,8,7),skinShade,side*.245,-.015,.005);
  makePart(head,new THREE.SphereGeometry(.026,8,6),skin,side*.252,-.015,.035);
  makePart(head,new THREE.SphereGeometry(.027,8,7),eye,side*.087,.015,.22);
  makePart(head,new THREE.SphereGeometry(.009,6,5),mat('#fff0d7'),side*.079,.027,.242);
  const brow=makePart(head,new THREE.BoxGeometry(.075,.018,.025),hair,side*.087,.066,.218);brow.rotation.z=side*-.12;
  makePart(head,new THREE.SphereGeometry(.038,8,6),skinShade,side*.16,-.07,.19).scale.set(1,.5,.35);
 }
 makePart(head,new THREE.SphereGeometry(.045,8,7),skin,0,-.055,.235);
 const smile=makePart(head,new THREE.TorusGeometry(.052,.009,5,12,Math.PI),skinShade,0,-.112,.218);smile.rotation.z=Math.PI;
 // Straw hat with a broad brim, crown, band and woven rib details.
 const brim=makePart(head,new THREE.CylinderGeometry(.37,.37,.055,20),hat,0,.205,0);brim.scale.set(1,.8,.9);
 makePart(head,new THREE.CylinderGeometry(.205,.235,.26,14),hatLight,0,.345,-.015);
 makePart(head,new THREE.CylinderGeometry(.212,.212,.045,16),hatBand,0,.285,-.015);
 for(let n=0;n<12;n++){
  const a=n*Math.PI/6;
  const rib=makePart(head,new THREE.BoxGeometry(.012,.012,.31),hat,Math.cos(a)*.12,.36,Math.sin(a)*.12);
  rib.rotation.y=-a;
 }
 makePart(head,new THREE.SphereGeometry(.035,8,6),brass,.14,.29,.15);
 // Neck scarf with folded ends.
 makePart(root,new THREE.ConeGeometry(.16,.2,5),scarf,0,1.34,.17);
 makePart(root,new THREE.BoxGeometry(.09,.2,.055),scarf,.105,1.23,.17).rotation.z=-.25;
 // Jointed sleeves, forearms, cuffs and hands.
 const arms=[];
 for(const side of [-1,1]){
  const pivot=new THREE.Group();pivot.position.set(side*.31,1.19,0);root.add(pivot);
  const sleeve=makePart(pivot,new THREE.CapsuleGeometry(.105,.22,3,7),shirt,side*.035,-.19,0);sleeve.rotation.z=side*-.16;
  const cuff=makePart(pivot,new THREE.CylinderGeometry(.095,.1,.07,8),shirtLight,side*.06,-.34,.015);cuff.rotation.z=side*-.16;
  makePart(pivot,new THREE.SphereGeometry(.095,9,7),skin,side*.07,-.43,.025);
  for(let finger=0;finger<3;finger++)makePart(pivot,new THREE.CapsuleGeometry(.018,.055,2,5),skin,side*(.035+finger*.035),-.49,.075);
  arms.push({pivot,side});
 }
 // Leather belt, buckle, side pouch and rolled-up handkerchief.
 makePart(root,new THREE.BoxGeometry(.56,.075,.32),boots,0,.73,.015);
 makePart(root,new THREE.BoxGeometry(.11,.09,.035),brass,0,.73,.19);
 makePart(root,new THREE.BoxGeometry(.2,.22,.12),canvas,-.29,.82,.13);
 makePart(root,new THREE.BoxGeometry(.22,.035,.13),hatBand,-.29,.94,.13);
 makePart(root,new THREE.BoxGeometry(.12,.06,.02),brass,-.29,.82,.2);
 // Small rolled tool and seed pouch on the back, kept inside the silhouette.
 const bedroll=makePart(root,new THREE.CylinderGeometry(.07,.07,.42,8),canvas,-.29,1.02,-.19);bedroll.rotation.z=Math.PI/2;
 makePart(root,new THREE.BoxGeometry(.055,.27,.055),hatBand,.29,1.0,-.18).rotation.z=-.22;
 const shadow=new THREE.Mesh(new THREE.CircleGeometry(.48,20),new THREE.MeshBasicMaterial({color:'#263727',transparent:true,opacity:.24,depthWrite:false}));
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.018;farmer.add(shadow);
 return {group:farmer,root,head,arms,legs};
}
function addFarmhouse(x,z){
 const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);registerFarmBuilding(g,'منزل المزارع','البيت الرئيسي للمزرعة','🏡');
 const plaster=mat('#f0d69b'),trim=mat('#80502f'),roofMat=mat('#a94c3d'),roofTile=mat('#d8794c');
 box(g,4.15,.28,3.55,stone,0,.14,0);
 box(g,3.85,2.45,3.25,plaster,0,1.48,0);
 /* Two sloped roof panels meet at a raised ridge. */
 for(const side of [-1,1]){
  const panel=box(g,4.25,.2,2.15,roofMat,0,3.05,side*.82);panel.rotation.x=side*.48;
  const fascia=box(g,4.3,.16,.13,trim,0,2.42,side*1.62);fascia.rotation.x=side*.48;
  for(let row=0;row<4;row++){
   const tile=box(g,4.12,.045,.055,roofTile,0,3.38-row*.28,side*(.18+row*.42));tile.rotation.x=side*.48;
  }
 }
 box(g,4.35,.18,.2,trim,0,3.95,0);
 /* Front gable silhouette and decorative timber braces. */
 const gableShape=new THREE.Shape();gableShape.moveTo(-1.92,0);gableShape.lineTo(1.92,0);gableShape.lineTo(0,1.35);gableShape.closePath();
 const gable=new THREE.Mesh(new THREE.ShapeGeometry(gableShape),plaster);gable.position.set(0,2.7,1.64);gable.castShadow=true;g.add(gable);
 box(g,.09,1.2,.1,trim,0,3.25,1.69);
 for(const side of [-1,1]){const brace=box(g,.09,.9,.09,trim,side*.78,3.12,1.69);brace.rotation.z=side*.72}
 /* Front door, stone steps, framed windows and flower boxes. */
 box(g,.92,1.78,.1,trim,0,.99,1.68);box(g,.72,1.56,.055,woodLight,0,.96,1.75);
 box(g,.09,.1,.06,mat('#d6b45d'),.27,.96,1.8);
 for(const side of [-1,1]){
  box(g,.82,.82,.1,trim,side*1.22,1.62,1.68);box(g,.64,.64,.055,mat('#a9c2b2'),side*1.22,1.62,1.75);
  box(g,.06,.7,.045,woodLight,side*1.22,1.62,1.79);box(g,.68,.06,.045,woodLight,side*1.22,1.62,1.79);
  box(g,.96,.12,.32,wood,side*1.22,1.12,1.86);
  for(let j=0;j<3;j++)sphere(g,.09,j%2?leafLight:leaf,side*1.22-.28+j*.28,1.27,1.86,.8,.65,.8);
 }
 box(g,1.25,.12,.58,stone,0,.08,2.05);box(g,1.05,.1,.42,stone,0,.17,1.86);
 /* Covered porch supported by timber posts. */
 const porchRoof=box(g,2.45,.16,1.18,roofMat,0,2.48,2.08);porchRoof.rotation.x=-.08;
 for(const side of [-1,1]){box(g,.13,2.35,.13,trim,side*1.08,1.2,2.52);box(g,.2,.12,.2,woodLight,side*1.08,.12,2.52)}
 /* Stone chimney, cap and tiny attic round window. */
 box(g,.52,1.5,.52,mat('#92705a'),1.3,3.45,-.72);box(g,.68,.13,.68,stone,1.3,4.22,-.72);
 sphere(g,.24,mat('#a7b9a0'),0,3.18,1.72,1,1,.25);
 /* Architectural polish: stone corner quoins, layered shutters, porch rails and warm entry lighting. */
 const cornerStone=mat('#a49b82'),iron=mat('#514b40'),glassGlow=new THREE.MeshStandardMaterial({color:'#d9d9ae',emissive:'#8c8b54',emissiveIntensity:.22,roughness:.28});
 for(const side of [-1,1])for(const front of [-1,1]){
  for(let level=0;level<4;level++){
   const block=box(g,.22,.24,.2,cornerStone,side*1.91,.32+level*.57,front*1.58);
   block.rotation.y=(level%2)*.12;
  }
 }
 for(const side of [-1,1]){
  /* Deep timber shutters with visible hinge straps and sill brackets. */
  for(const wing of [-1,1]){
   box(g,.16,.76,.075,trim,side*1.22+wing*.43,1.62,1.79);
   for(let slat=0;slat<4;slat++)box(g,.14,.045,.09,woodLight,side*1.22+wing*.43,1.36+slat*.17,1.84);
   box(g,.045,.13,.035,iron,side*1.22+wing*.43-wing*.055,1.35,1.9);
  }
  box(g,1.02,.1,.42,trim,side*1.22,1.04,1.96);
  /* Window flower boxes gain individual blooms and trailing leaves. */
  for(let j=0;j<5;j++){
   const flowerColor=['#e9b6a2','#f0dca5','#d9c5e8'][j%3];
   sphere(g,.065,mat(flowerColor),side*1.22-.38+j*.19,1.34+(j%2)*.035,2.02,.9,.8,.9);
  }
 }
 /* Porch balustrade, step edging and a timber door transom. */
 for(const side of [-1,1]){
  box(g,.08,.58,.08,woodLight,side*1.08,.42,2.82);
  box(g,.08,.58,.08,woodLight,side*.36,.42,2.82);
  box(g,.82,.075,.09,trim,side*.72,.68,2.82);
  for(let post=0;post<3;post++)box(g,.045,.42,.045,woodLight,side*(.43+post*.28),.43,2.82);
 }
 box(g,.78,.12,.055,woodLight,0,1.92,1.79);
 for(const side of [-1,1]){
  const lantern=new THREE.Group();lantern.position.set(side*1.02,2.12,2.12);g.add(lantern);
  box(lantern,.055,.2,.055,iron,0,.18,0);
  box(lantern,.24,.055,.2,trim,0,.29,0);
  const glow=new THREE.Mesh(new THREE.BoxGeometry(.13,.18,.13),glassGlow);glow.position.y=.15;lantern.add(glow);
  box(lantern,.2,.045,.18,trim,0,.045,0);
 }
 /* Chimney receives a cap, masonry seams and a small rain hood. */
 for(let row=0;row<4;row++){
  box(g,.54,.035,.018,cornerStone,1.3,3.02+row*.27,-.445);
 }
 box(g,.72,.1,.72,trim,1.3,4.3,-.72);
 /* Second detailing pass: roof drainage, masonry courses, door craftsmanship and attic glazing. */
 const gutterMat=mat('#514d43'),brickMat=mat('#ad9475'),doorInset=mat('#68452f');
 /* Continuous stone/plinth band visually anchors the farmhouse walls. */
 for(const zSide of [-1,1]){
  box(g,3.82,.16,.075,cornerStone,0,.36,zSide*1.655);
  for(let i=0;i<9;i++){
   const seam=box(g,.018,.12,.012,trim,-1.82+i*.455,.36,zSide*1.704);
  }
 }
 for(const side of [-1,1]){
  box(g,.075,.16,3.22,cornerStone,side*1.94,.36,0);
  /* Metal gutter, end caps and downpipe follow the roof eaves. */
  box(g,4.32,.075,.11,gutterMat,0,2.48,side*1.67);
  for(const end of [-1,1]){
   sphere(g,.065,gutterMat,end*2.16,2.48,side*1.67,1,.7,1);
   box(g,.075,1.82,.075,gutterMat,end*2.08,1.55,side*1.69);
   box(g,.16,.08,.12,gutterMat,end*2.08,.64,side*1.69);
   /* Downpipe collars and rainwater outlet. */
   for(let band=0;band<3;band++)box(g,.105,.045,.105,iron,end*2.08,.95+band*.52,side*1.69);
  }
 }
 /* Recessed door panels, upper glazing and a proper brass handle. */
 box(g,.58,.78,.025,doorInset,0,.96,1.79);
 for(const y of [.62,1.28])box(g,.62,.045,.035,woodLight,0,y,1.82);
 box(g,.58,.045,.035,woodLight,0,.96,1.82);
 box(g,.035,.55,.035,woodLight,-.29,.96,1.82);
 box(g,.035,.55,.035,woodLight,.29,.96,1.82);
 const doorGlass=new THREE.MeshStandardMaterial({color:'#9eb8b0',roughness:.25,metalness:.05});
 box(g,.32,.25,.025,doorGlass,0,1.58,1.8);
 sphere(g,.045,mat('#d7b66d'),.27,.95,1.86,.8,1,1);
 /* A small attic vent with timber louvers and a stone sill. */
 const atticFrame=mat('#674b39');
 box(g,.72,.52,.08,atticFrame,0,3.22,1.76);
 box(g,.54,.34,.045,doorGlass,0,3.22,1.81);
 for(let l=0;l<4;l++)box(g,.48,.035,.035,woodLight,0,3.1+l*.08,1.84);
 box(g,.82,.075,.13,cornerStone,0,2.94,1.82);
 /* Decorative brick headers and sills make both front windows feel built-in. */
 for(const side of [-1,1]){
  for(let brick=0;brick<4;brick++){
   box(g,.18,.075,.09,brickMat,side*1.22-.27+brick*.18,2.08,1.82);
   box(g,.18,.075,.09,brickMat,side*1.22-.27+brick*.18,1.12,1.82);
  }
 }
 /* Porch ceiling beams, end grain and layered step nosings. */
 for(let beam=0;beam<4;beam++)box(g,.07,.08,1.08,woodLight,-.82+beam*.55,2.38,2.12);
 for(let step=0;step<2;step++)box(g,1.34,.045,.08,woodLight,0,.13+step*.1,2.12+step*.2);
 /* Porch column craftsmanship: stone plinths, carved capitals and subtle timber grain. */
 const porchStone=mat('#918875'),porchIron=mat('#554b3f');
 for(const side of [-1,1]){
  box(g,.25,.2,.25,porchStone,side*1.08,.12,2.52);
  box(g,.2,.12,.2,woodLight,side*1.08,2.34,2.52);
  box(g,.18,.07,.18,trim,side*1.08,2.43,2.52);
  for(let groove=0;groove<3;groove++)box(g,.012,1.55,.014,wood,side*1.08-.055+groove*.055,1.25,2.591);
 }
 /* Window sills gain paired carved brackets and a recessed lower apron. */
 for(const side of [-1,1]){
  box(g,.72,.1,.12,trim,side*1.22,1.02,1.91);
  for(const bracket of [-1,1]){
   const support=box(g,.075,.2,.11,woodLight,side*1.22+bracket*.25,.91,1.91);
   support.rotation.z=bracket*.22;
  }
 }
 /* A continuous timber fascia and corner end-grain caps tie the front elevation together. */
 box(g,3.78,.12,.09,trim,0,2.55,1.68);
 for(const side of [-1,1]){
  box(g,.16,.16,.12,woodLight,side*1.83,2.55,1.7);
  box(g,.1,.08,.12,porchIron,side*1.08,2.51,2.52);
 }
 /* Garden path and a small picket fence to frame the home. */
 const walk=new THREE.InstancedMesh(new THREE.BoxGeometry(.62,.07,.42),stone,8),dummy=new THREE.Object3D();
 for(let i=0;i<8;i++){dummy.position.set(-.15-i*.13,.045,2.85+i*.62);dummy.rotation.y=(i%2?-.08:.06);dummy.scale.set(1,1,1);dummy.updateMatrix();walk.setMatrixAt(i,dummy.matrix)}
 walk.instanceMatrix.needsUpdate=true;scene.add(walk);
 addFenceLine(x-2.7,z-1.65,x+2.7,z-1.65);addFenceLine(x-2.7,z-1.65,x-2.7,z+.5);addFenceLine(x+2.7,z-1.65,x+2.7,z+.5);
 /* Fine individual roof shingles: one instanced batch follows both roof pitches. */
 const shingleMat=mat('#a85f49'),shingleEdge=mat('#874b3d');
 const shingleGeometry=new THREE.BoxGeometry(.39,.055,.31);
 const shingles=new THREE.InstancedMesh(shingleGeometry,shingleMat,2*5*10);
 const shingleDummy=new THREE.Object3D();let shingleIndex=0;
 for(const side of [-1,1])for(let row=0;row<5;row++)for(let col=0;col<10;col++){
  shingleDummy.position.set(-1.92+col*.425,3.62-row*.285,side*(.17+row*.39));
  shingleDummy.rotation.set(side*.48,0,(col%2?-.018:.018));
  shingleDummy.scale.set(1,1,1);shingleDummy.updateMatrix();shingles.setMatrixAt(shingleIndex++,shingleDummy.matrix);
 }
 shingles.instanceMatrix.needsUpdate=true;
  for(let i=0;i<shingleIndex;i++)shingles.setColorAt(i,new THREE.Color(i%7===0?'#874b3d':i%5===0?'#b87358':'#a85f49'));
  if(shingles.instanceColor)shingles.instanceColor.needsUpdate=true;
  shingles.castShadow=true;shingles.receiveShadow=true;g.add(shingles);
 /* A layered ridge roll and shaped verge caps finish the roof silhouette. */
 for(const side of [-1,1]){
  const verge=box(g,.12,.16,2.22,shingleEdge,side*2.08,3.03,side*.82);verge.rotation.x=side*.48;
  for(let i=0;i<5;i++){
   const cap=box(g,.16,.09,.19,shingleEdge,side*(2.08-i*.01),2.5+i*.285,side*(1.55-i*.34));
   cap.rotation.x=side*.48;
  }
 }
 /* Premium farmhouse facade pass: subtle plaster relief and crafted roof details. */
 const plasterLight=mat('#e3d5b3'),plasterShade=mat('#bca982'),houseIron=mat('#4b4941');
 for(const side of [-1,1]){
  box(g,.075,1.88,.055,trim,side*1.88,1.48,1.69);
  for(let panel=0;panel<3;panel++)box(g,.018,.92,.012,plasterLight,side*(.48+panel*.34),1.45,1.656);
  box(g,.88,.09,.13,plasterShade,side*1.22,2.08,1.78);
  box(g,.9,.1,.15,plasterLight,side*1.22,1.12,1.78);
  for(const end of [-1,1])box(g,.07,.12,.11,cornerStone,side*1.22+end*.43,1.1,1.79);
  const corbel=box(g,.22,.32,.18,woodLight,side*.92,2.22,2.48);corbel.rotation.z=side*.38;
  box(g,.16,.08,.16,houseIron,side*1.08,.075,2.52);
 }
 /* Instanced ceramic ridge caps avoid a heavy increase in draw calls. */
 const ridgeCaps=new THREE.InstancedMesh(new THREE.CylinderGeometry(.11,.11,.34,8),mat('#bd7657'),13);
 const ridgeDummy=new THREE.Object3D();
 for(let i=0;i<13;i++){ridgeDummy.position.set(-2.02+i*.337,3.98,0);ridgeDummy.rotation.z=Math.PI/2;ridgeDummy.updateMatrix();ridgeCaps.setMatrixAt(i,ridgeDummy.matrix);}
 ridgeCaps.instanceMatrix.needsUpdate=true;ridgeCaps.castShadow=true;g.add(ridgeCaps);
 const chimneyCap=mat('#5b5145');
 box(g,.62,.09,.62,chimneyCap,1.3,4.37,-.72);box(g,.44,.055,.44,brickMat,1.3,4.43,-.72);
 for(let row=0;row<4;row++)for(let col=0;col<2;col++)box(g,.16,.045,.018,brickMat,1.18+col*.2,3.12+row*.23,-.442);
 const bell=new THREE.Mesh(new THREE.SphereGeometry(.055,8,6),mat('#c6a15c'));
 bell.position.set(.43,1.82,2.13);g.add(bell);box(g,.025,.12,.025,houseIron,.43,1.9,2.13);
 for(const y of [.72,1.2])box(g,.42,.035,.025,plasterLight,0,y,1.84);

 /* High-end farmhouse pass: varied masonry plinth and deeper window joinery. */
 const houseStoneBatch=new THREE.InstancedMesh(new THREE.BoxGeometry(.43,.22,.12),stone,36);
 const houseStoneDummy=new THREE.Object3D();let houseStoneIndex=0;
 for(const side of [-1,1])for(let row=0;row<2;row++)for(let col=0;col<9;col++){
  houseStoneDummy.position.set(-1.82+col*.455,.2+row*.22,side*1.68);
  houseStoneDummy.rotation.y=(col%2?-.018:.018);houseStoneDummy.updateMatrix();
  houseStoneBatch.setMatrixAt(houseStoneIndex++,houseStoneDummy.matrix);
  houseStoneBatch.setColorAt(houseStoneIndex-1,new THREE.Color(['#a89d88','#928977','#b8ad98','#9b927f'][(col+row*3)%4]));
 }
 houseStoneBatch.instanceMatrix.needsUpdate=true;if(houseStoneBatch.instanceColor)houseStoneBatch.instanceColor.needsUpdate=true;
 houseStoneBatch.castShadow=true;houseStoneBatch.receiveShadow=true;g.add(houseStoneBatch);
 const gableTimber=mat('#684a36');
 for(const side of [-1,1]){
  box(g,.105,2.1,.085,gableTimber,side*1.82,1.52,1.73);
  const gableRake=box(g,.09,1.28,.08,gableTimber,side*.92,3.28,1.76);gableRake.rotation.z=side*.62;
  const knee=box(g,.075,.68,.075,trim,side*1.5,2.75,1.77);knee.rotation.z=side*.72;
 }
 box(g,3.55,.085,.07,gableTimber,0,2.58,1.76);
 const windowGlass=new THREE.MeshStandardMaterial({color:'#a8c1b8',roughness:.22,metalness:.06});
 for(const side of [-1,1]){
  box(g,.72,.7,.035,windowGlass,side*1.22,1.62,1.805);
  for(const xSide of [-1,1])box(g,.07,.82,.075,trim,side*1.22+xSide*.39,1.62,1.84);
  for(const ySide of [-1,1])box(g,.86,.07,.075,woodLight,side*1.22,1.62+ySide*.39,1.84);
  box(g,.045,.7,.07,trim,side*1.22,1.62,1.855);
  box(g,.72,.045,.07,trim,side*1.22,1.62,1.855);
  for(const end of [-1,1]){
   const bracket=box(g,.075,.2,.09,woodLight,side*1.22+end*.28,1.0,1.91);
   bracket.rotation.z=end*.2;
  }
 }
 box(g,.72,.25,.045,windowGlass,0,1.67,1.865);
 for(const side of [-1,1])box(g,.045,.24,.05,trim,side*.36,1.67,1.89);
 box(g,1.02,.065,.16,woodLight,0,.19,2.12);
 const doorPlate=new THREE.Mesh(new THREE.CircleGeometry(.055,10),mat('#c9a35e'));
 doorPlate.position.set(.27,.96,1.89);g.add(doorPlate);
 for(const side of [-1,1])for(const level of [.48,1.18,1.88])box(g,.13,.065,.12,gutterMat,side*2.08,level,1.7);
 /* Small roof dormer vent adds a stronger roofline silhouette. */
 const dormer=mat('#76513b');
 box(g,.82,.46,.13,dormer,0,3.34,1.62);
 box(g,.68,.24,.055,windowGlass,0,3.34,1.7);
 const dormerRoof=box(g,1.02,.12,.62,roofMat,0,3.62,1.69);dormerRoof.rotation.x=-.12;
 for(let slat=0;slat<3;slat++)box(g,.58,.035,.035,woodLight,0,3.25+slat*.09,1.735);

}
/* Keep the crop field clear: move the farmhouse and chicken facilities to the outer edge. */
addChickenRun(22,-9.0);addFarmSupplies();addCoop(22,-12.8);
addFarmhouse(-27,2.8);
addGrainMill(-27,-8.8);addCountryBakery(-19.2,-8.8);
addProductionWorkshop(-10.4,-8.8,'dairy');addProductionWorkshop(-1.6,-8.8,'oilPress');addProductionWorkshop(7.2,-8.8,'jamKitchen');
const farmerActor=addFarmer();
for(const [x,z,s,k] of [[-12,6,1.2,'oak'],[-11,2,.9,'golden'],[11,5,1.1,'pine'],[12,-1,.8,'oak'],[-8,8,.7,'pine'],[8,8,.8,'golden'],[-13,-4,.8,'oak'],[13,-6,.7,'pine'],[-15,11,1.15,'golden'],[15,11,1.05,'oak'],[-15,-9,.9,'pine'],[15,-9,1.1,'oak']])addTree(x,z,s,k);
addFruitOrchard();
const pomegranateOrchard=addPomegranateOrchard();
let cattleActors=[];
const cattleFarm=addCattleFarm();
const pathMesh=new THREE.Mesh(new THREE.BoxGeometry(23,.055,1.65),pathMaterial);pathMesh.position.set(0,.015,10.35);pathMesh.receiveShadow=true;scene.add(pathMesh);
const pathPavers=new THREE.InstancedMesh(new THREE.BoxGeometry(.62,.075,.42),stone,25);
const paverDummy=new THREE.Object3D();
for(let i=0;i<25;i++){
 const x=-10.8+i*.9,z=10.35+Math.sin(i*.72)*.23;
 paverDummy.position.set(x,.075,z);paverDummy.rotation.y=(i%3-1)*.09;
 paverDummy.scale.set(.82+(i%4)*.08,1,.82+(i%3)*.09);paverDummy.updateMatrix();
 pathPavers.setMatrixAt(i,paverDummy.matrix);
}
pathPavers.instanceMatrix.needsUpdate=true;scene.add(pathPavers);
const pathEdgeMat=mat('#8e8061');
for(const side of [-1,1]){
 const edge=new THREE.Mesh(new THREE.BoxGeometry(22.8,.045,.11),pathEdgeMat);
 edge.position.set(0,.025,10.35+side*.85);edge.receiveShadow=true;scene.add(edge);
}
/* A side lane links the barn approach to the relocated southern road without crossing crop beds. */
const spurGeometry=new THREE.BoxGeometry(1.25,.04,14.2);
const spurStoneGeometry=new THREE.BoxGeometry(.34,.055,.27);
const spur=new THREE.Mesh(spurGeometry,pathMaterial);
spur.position.set(-8.8,.012,3.3);spur.receiveShadow=true;scene.add(spur);
const spurStones=new THREE.InstancedMesh(spurStoneGeometry,stone,12);
const spurDummy=new THREE.Object3D();
for(let i=0;i<12;i++){
 spurDummy.position.set(-8.8+Math.sin(i*2.1)*.17,.055,-2.8+i*1.05);
 spurDummy.rotation.set(0,(i%3-1)*.18,0);
 spurDummy.scale.set(.85+(i%2)*.2,1,.85+(i%3)*.08);
 spurDummy.updateMatrix();spurStones.setMatrixAt(i,spurDummy.matrix);
}
spurStones.instanceMatrix.needsUpdate=true;scene.add(spurStones);
/* Repeated edge pebbles give the road a worn rural outline. */
const roadEdgeStones=new THREE.InstancedMesh(spurStoneGeometry,stone,36);
const edgeDummy=new THREE.Object3D();
let edgeIndex=0;
for(const side of [-1,1]){
 for(let i=0;i<18;i++){
  edgeDummy.position.set(-11.15+i*1.3,.052,10.35+side*(.72+(i%3)*.07));
  edgeDummy.rotation.set(0,(i*1.7)%3,0);
  edgeDummy.scale.set(.65+(i%4)*.12,.55,.55+(i%3)*.1);
  edgeDummy.updateMatrix();roadEdgeStones.setMatrixAt(edgeIndex++,edgeDummy.matrix);
 }
}
roadEdgeStones.instanceMatrix.needsUpdate=true;
scene.add(roadEdgeStones);
const pond=new THREE.Mesh(new THREE.CylinderGeometry(2.3,2.6,.18,32),water);pond.scale.z=.75;pond.position.set(10,.04,1.7);pond.receiveShadow=true;scene.add(pond);
for(let i=0;i<13;i++){const a=i/13*Math.PI*2;const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.24+(i%3)*.045,0),stone);rock.position.set(10+Math.cos(a)*2.15,.13,1.7+Math.sin(a)*1.7);rock.scale.y=.55;rock.castShadow=true;scene.add(rock)}

/* Phase 10: a visible timber fishing pier attached to the pond shoreline. */
const fishingDock3D=new THREE.Group();
const dockWood=mat('#876344'),dockTop=mat('#b48a5b'),dockRope=mat('#d1bd8c');
const dockDeck=new THREE.Mesh(new THREE.BoxGeometry(2.55,.13,1.12),dockWood);
dockDeck.position.set(12.15,.17,1.7);dockDeck.castShadow=true;dockDeck.receiveShadow=true;fishingDock3D.add(dockDeck);
for(let plank=0;plank<5;plank++){
 const board=new THREE.Mesh(new THREE.BoxGeometry(2.48,.025,.19),dockTop);
 board.position.set(12.15,.245,1.27+plank*.215);board.castShadow=true;fishingDock3D.add(board);
}
for(const x of [11.05,13.25])for(const z of [1.22,2.18]){
 const post=new THREE.Mesh(new THREE.CylinderGeometry(.075,.09,.78,7),dockWood);
 post.position.set(x,-.02,z);post.castShadow=true;fishingDock3D.add(post);
 const cap=new THREE.Mesh(new THREE.SphereGeometry(.105,7,5),dockTop);
 cap.position.set(x,.39,z);fishingDock3D.add(cap);
}
const dockSignPost=new THREE.Mesh(new THREE.CylinderGeometry(.045,.055,1.15,7),dockWood);
dockSignPost.position.set(13.25,.68,1.7);fishingDock3D.add(dockSignPost);
const dockSign=new THREE.Mesh(new THREE.BoxGeometry(.82,.42,.09),dockTop);
dockSign.position.set(13.25,1.15,1.7);fishingDock3D.add(dockSign);
const dockRopeMesh=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,1.02,6),dockRope);
dockRopeMesh.rotation.z=Math.PI/2;dockRopeMesh.position.set(12.15,.48,1.22);fishingDock3D.add(dockRopeMesh);
scene.add(fishingDock3D);

/* Pond vegetation: floating lily pads and a few swaying reeds. */
const pondPlants=[];
const lilyMat=mat('#527f4d',.72),lilyLight=mat('#79a45e',.78),reedMat=mat('#66834a'),reedTipMat=mat('#9b8050');
const lilyGeometry=new THREE.CylinderGeometry(.34,.34,.035,10);
for(let i=0;i<6;i++){
 const a=i*2.399,r=.62+(i%3)*.31;
 const pad=new THREE.Mesh(lilyGeometry,i%2?lilyMat:lilyLight);
 pad.position.set(10+Math.cos(a)*r,.145,1.7+Math.sin(a)*r*.7);
 pad.rotation.y=a;pad.castShadow=true;scene.add(pad);
 const notch=new THREE.Mesh(new THREE.BoxGeometry(.19,.055,.2),water);
 notch.position.set(pad.position.x+.12,.166,pad.position.z-.12);notch.rotation.y=a;scene.add(notch);
 if(i===1||i===4){
  const bloom=new THREE.Mesh(new THREE.SphereGeometry(.105,8,6),new THREE.MeshStandardMaterial({color:'#f0d7c9',roughness:.7}));
  bloom.position.set(pad.position.x,.25,pad.position.z);bloom.scale.set(1,.72,1);scene.add(bloom);
 }
}
for(let i=0;i<7;i++){
 const a=(i/7)*Math.PI*2+.2,g=new THREE.Group();
 const x=10+Math.cos(a)*2.35,z=1.7+Math.sin(a)*1.72;g.position.set(x,.12,z);
 for(let j=0;j<3;j++){
  const blade=new THREE.Mesh(new THREE.ConeGeometry(.055,.82+(j%2)*.2,5),reedMat);
  blade.position.set((j-1)*.11,.4,0);blade.rotation.z=(j-1)*-.13;blade.castShadow=true;g.add(blade);
 }
 const tip=new THREE.Mesh(new THREE.ConeGeometry(.075,.25,5),reedTipMat);tip.position.set(.11,.91,0);tip.rotation.z=-.12;g.add(tip);
 scene.add(g);pondPlants.push({group:g,phase:i*.91});
}

/* Lightweight procedural meadow details: instanced meshes keep draw calls low. */
const meadow=new THREE.Group();scene.add(meadow);
const bladeGeometry=new THREE.ConeGeometry(.045,.34,5);
const bladeMesh=new THREE.InstancedMesh(bladeGeometry,grassLight,108);
const bladeDummy=new THREE.Object3D();
let bladeIndex=0;
for(let row=0;row<12;row++)for(let col=0;col<18;col++){
 const x=-13.2+col*1.55+Math.sin(row*2.1+col)*.22;
 const z=-10.7+row*1.9+Math.cos(col*1.7+row)*.24;
 if(Math.abs(x)<7.8&&z>-6.6&&z<9.2)continue;
 if(Math.abs(x+8.8)<1.0&&z>-4&&z<10.9)continue;
 if(Math.abs(z-10.35)<1.2&&Math.abs(x)<11.8)continue;
 if(Math.hypot(x-10,z-1.7)<3.2)continue;
 if(bladeIndex>=108)break;
 bladeDummy.position.set(x,.16,z);bladeDummy.rotation.set(0,(row+col)*.71,Math.sin(row*col+1)*.2);
 const scale=.65+((row*7+col*3)%6)*.09;bladeDummy.scale.set(scale,scale,scale);
 bladeDummy.updateMatrix();bladeMesh.setMatrixAt(bladeIndex++,bladeDummy.matrix);
}
bladeMesh.count=bladeIndex;bladeMesh.instanceMatrix.needsUpdate=true;meadow.add(bladeMesh);
const flowerGeometry=new THREE.SphereGeometry(.075,7,5);
const flowerMesh=new THREE.InstancedMesh(flowerGeometry,new THREE.MeshStandardMaterial({color:'#f2dca2',roughness:.8}),30);
const flowerDummy=new THREE.Object3D();
for(let i=0;i<30;i++){
 const a=i*2.399,rad=8.4+(i%5)*.72;
 flowerDummy.position.set(Math.cos(a)*rad,.12,Math.sin(a)*rad*.72);
 flowerDummy.scale.set(.8,1.25,.8);flowerDummy.rotation.y=a;
 flowerDummy.updateMatrix();flowerMesh.setMatrixAt(i,flowerDummy.matrix);
}
flowerMesh.instanceMatrix.needsUpdate=true;meadow.add(flowerMesh);
const flowerCenters=[];
for(let i=0;i<18;i++){
 const a=i*2.399,rad=8.2+(i%4)*.8;
 const x=Math.cos(a)*rad,z=Math.sin(a)*rad*.72;
 const center=sphere(meadow,.055,i%3===0?mat('#d98c82'):mat('#e8c96e'),x,.24,z,1,1,1);
 flowerCenters.push(center);
}
/* Tiny meadow butterflies: a few low-poly meshes add life without particle-heavy effects. */
const butterflyMat=[new THREE.MeshBasicMaterial({color:'#f3d28b',side:THREE.DoubleSide}),new THREE.MeshBasicMaterial({color:'#d8c4ec',side:THREE.DoubleSide}),new THREE.MeshBasicMaterial({color:'#e8a9a0',side:THREE.DoubleSide})];
const butterflyBodyMat=new THREE.MeshBasicMaterial({color:'#514b3b'});
const butterflyGeometry=new THREE.SphereGeometry(.095,8,6);
const butterflyBodyGeometry=new THREE.SphereGeometry(.035,7,5);
const butterflies=[];
for(let i=0;i<5;i++){
 const group=new THREE.Group(),wings=[];
 for(const side of [-1,1]){
  const wing=new THREE.Mesh(butterflyGeometry,butterflyMat[i%butterflyMat.length]);
  wing.scale.set(.9,.13,1);wing.position.set(side*.075,0,0);group.add(wing);wings.push({mesh:wing,side});
 }
 const body=new THREE.Mesh(butterflyBodyGeometry,butterflyBodyMat);body.scale.set(.7,1.5,.7);group.add(body);
 scene.add(group);butterflies.push({group,wings,phase:i*1.71,centerX:Math.cos(i*2.4)*8.8,centerZ:Math.sin(i*2.4)*6.8});
}
/* Phase nine: lightweight animated bird flock adds depth and life above the island. */
const birdBodyGeometry=new THREE.SphereGeometry(.12,7,5);
const birdWingGeometry=new THREE.SphereGeometry(.105,7,5);
const birdMaterial=new THREE.MeshStandardMaterial({color:'#554b3d',roughness:.92});
const birds=[];
for(let i=0;i<7;i++){
 const group=new THREE.Group(),wings=[];
 const body=new THREE.Mesh(birdBodyGeometry,birdMaterial);body.scale.set(1.55,.58,.72);group.add(body);
 for(const side of [-1,1]){
  const wing=new THREE.Mesh(birdWingGeometry,birdMaterial);wing.scale.set(1.45,.16,.62);wing.position.set(side*.12,.025,0);group.add(wing);wings.push({mesh:wing,side});
 }
 scene.add(group);birds.push({group,wings,phase:i*1.37,centerX:(i-3)*2.6,centerZ:Math.sin(i*1.9)*5.5});
}

/* Small natural stones around the outer meadow; instancing keeps the scene light. */
const pebbleMesh=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.13,0),stone,76);
const pebbleDummy=new THREE.Object3D();let pebbleCount=0;
for(let i=0;i<240&&pebbleCount<76;i++){
 const x=-14+((i*37)%281)/10,z=-11+((i*61)%221)/10;
 if(Math.abs(x)<7.9&&Math.abs(z)<6.8)continue;
 if(Math.abs(z+3.9)<1.45&&Math.abs(x)<11.7)continue;
 if(Math.hypot(x-10,z-1.7)<3.1)continue;
 if(Math.abs(x+9)<2.6&&Math.abs(z+6.3)<2.2)continue;
 if(Math.abs(x-8)<2&&Math.abs(z+6.2)<1.8)continue;
 pebbleDummy.position.set(x,.035,z);
 pebbleDummy.rotation.set(i*.17,i*.63,i*.29);
 const scale=.55+(i%5)*.16;pebbleDummy.scale.set(scale,.45+scale*.25,scale);
 pebbleDummy.updateMatrix();pebbleMesh.setMatrixAt(pebbleCount++,pebbleDummy.matrix);
}
pebbleMesh.count=pebbleCount;pebbleMesh.instanceMatrix.needsUpdate=true;scene.add(pebbleMesh);
/* Expanded island meadow: the walkable land is ten times the former surface area.
   Instanced decoration keeps the much larger terrain lightweight. */
const outerMeadow=new THREE.Group();scene.add(outerMeadow);
let outerSeed=20261230;
const outerRand=()=>{outerSeed=(outerSeed*1664525+1013904223)>>>0;return outerSeed/4294967296};
const outerGrass=new THREE.InstancedMesh(new THREE.ConeGeometry(.055,.42,5),grassLight,4800);
const outerGrassDummy=new THREE.Object3D();let outerGrassCount=0;
for(let i=0;i<4800;i++){
 const x=-1460+outerRand()*2920,z=-1250+outerRand()*2500;
 if(Math.abs(x)<22&&Math.abs(z)<18)continue;
 outerGrassDummy.position.set(x,.2,z);
 outerGrassDummy.rotation.set(0,outerRand()*Math.PI*2,(outerRand()-.5)*.28);
 const scale=.55+outerRand()*.9;outerGrassDummy.scale.set(scale,scale,scale);
 outerGrassDummy.updateMatrix();outerGrass.setMatrixAt(outerGrassCount++,outerGrassDummy.matrix);

}
outerGrass.count=outerGrassCount;outerGrass.instanceMatrix.needsUpdate=true;outerMeadow.add(outerGrass);
const outerFlowerMaterials=[mat('#e8d6a0'),mat('#d99a91'),mat('#d7c5e8')];
const outerFlowers=new THREE.InstancedMesh(new THREE.SphereGeometry(.085,6,5),outerFlowerMaterials[0],520);
let outerFlowerCount=0;
for(let i=0;i<520;i++){
 const x=-1450+outerRand()*2900,z=-1240+outerRand()*2480;
 if(Math.abs(x)<23&&Math.abs(z)<19)continue;
 outerGrassDummy.position.set(x,.16,z);outerGrassDummy.rotation.set(0,outerRand()*Math.PI*2,0);
 const scale=.65+outerRand()*.7;outerGrassDummy.scale.set(scale,scale*1.2,scale);
 outerGrassDummy.updateMatrix();outerFlowers.setMatrixAt(outerFlowerCount,outerGrassDummy.matrix);
 outerFlowers.setColorAt(outerFlowerCount, new THREE.Color(['#e8d6a0','#d99a91','#d7c5e8'][i%3]));
 outerFlowerCount++;
}
outerFlowers.count=outerFlowerCount;outerFlowers.instanceMatrix.needsUpdate=true;if(outerFlowers.instanceColor)outerFlowers.instanceColor.needsUpdate=true;
outerMeadow.add(outerFlowers);
/* A broken natural stone rim makes the enlarged island edge readable from afar. */
const islandHalfWidth=ISLAND_HALF_WIDTH,islandHalfDepth=ISLAND_HALF_DEPTH;
const islandRim=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.72,0),stone,240);
let rimCount=0;
for(let i=0;i<240;i++){
 const perimeter=i/240*4,edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west';
 const t=perimeter%1;
 const x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 const z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 outerGrassDummy.position.set(x,.08+(i%4)*.025,z);
 outerGrassDummy.rotation.set(outerRand()*.2,outerRand()*Math.PI*2,outerRand()*.2);
 const scale=.75+outerRand()*.85;outerGrassDummy.scale.set(scale,.5+outerRand()*.45,scale);
 outerGrassDummy.updateMatrix();islandRim.setMatrixAt(rimCount++,outerGrassDummy.matrix);
}
islandRim.instanceMatrix.needsUpdate=true;outerMeadow.add(islandRim);
/* Layered low-poly cliff stones add a readable rocky underside to the island edge.
   One instanced batch keeps the added geometry inexpensive on older CPUs/GPUs. */
const islandCliffMaterial=mat('#687363',1);
const islandCliffGeometry=new THREE.DodecahedronGeometry(1.35,0);
const islandCliff=new THREE.InstancedMesh(islandCliffGeometry,islandCliffMaterial,520);
const cliffDummy=new THREE.Object3D();
for(let i=0;i<520;i++){
 const perimeter=i/520*4;
 const edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west';
 const t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=1.05+outerRand()*1.25;
 if(edge==='north')z-=outward;
 else if(edge==='south')z+=outward;
 else if(edge==='east')x+=outward;
 else x-=outward;
 cliffDummy.position.set(x,-.24-(i%4)*.075,z);
 cliffDummy.rotation.set((outerRand()-.5)*.32,outerRand()*Math.PI*2,(outerRand()-.5)*.32);
 const sx=1.05+outerRand()*1.45,sz=1.0+outerRand()*1.5;
 cliffDummy.scale.set(sx,.72+outerRand()*.9,sz);
 cliffDummy.updateMatrix();islandCliff.setMatrixAt(i,cliffDummy.matrix);
}
islandCliff.instanceMatrix.needsUpdate=true;
islandCliff.castShadow=false;islandCliff.receiveShadow=true;
outerMeadow.add(islandCliff);
/* A staggered lower cliff course creates visible geological depth beneath the rim.
   Per-instance mineral tones avoid a repeated single-color stone band. */
const lowerCliffMaterial=mat('#777d70',1);
const lowerCliff=new THREE.InstancedMesh(islandCliffGeometry,lowerCliffMaterial,640);
const cliffPalette=['#59645c','#70786d','#858477','#625f54','#8a8978'];
for(let i=0;i<640;i++){
 const perimeter=((i+.48)/640)*4;
 const edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west';
 const t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=.65+outerRand()*2.0;
 if(edge==='north')z-=outward;
 else if(edge==='south')z+=outward;
 else if(edge==='east')x+=outward;
 else x-=outward;
 cliffDummy.position.set(x,-1.05-outerRand()*.72,z);
 cliffDummy.rotation.set((outerRand()-.5)*.42,outerRand()*Math.PI*2,(outerRand()-.5)*.42);
 const sx=1.0+outerRand()*1.55,sz=1.0+outerRand()*1.65;
 cliffDummy.scale.set(sx,.68+outerRand()*.8,sz);
 cliffDummy.updateMatrix();lowerCliff.setMatrixAt(i,cliffDummy.matrix);
 lowerCliff.setColorAt(i,new THREE.Color(cliffPalette[i%cliffPalette.length]).multiplyScalar(.88+outerRand()*.25));
}
lowerCliff.instanceMatrix.needsUpdate=true;
if(lowerCliff.instanceColor)lowerCliff.instanceColor.needsUpdate=true;
lowerCliff.castShadow=false;lowerCliff.receiveShadow=true;
outerMeadow.add(lowerCliff);
/* Sparse moss cushions soften selected rock seams without covering the farm surface. */
const cliffMossMaterial=mat('#526b43',1);
const cliffMoss=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.48,0),cliffMossMaterial,260);
for(let i=0;i<260;i++){
 const perimeter=((i*37)%260)/260*4;
 const edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west';
 const t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=.35+outerRand()*1.65;
 if(edge==='north')z-=outward;
 else if(edge==='south')z+=outward;
 else if(edge==='east')x+=outward;
 else x-=outward;
 cliffDummy.position.set(x,.015+outerRand()*.055,z);
 cliffDummy.rotation.set((outerRand()-.5)*.18,outerRand()*Math.PI*2,(outerRand()-.5)*.18);
 const scale=.42+outerRand()*.78;
 cliffDummy.scale.set(scale,.16+outerRand()*.16,scale*(.7+outerRand()*.55));
 cliffDummy.updateMatrix();cliffMoss.setMatrixAt(i,cliffDummy.matrix);
 cliffMoss.setColorAt(i,new THREE.Color(i%3===0?'#71834b':'#526b43').multiplyScalar(.86+outerRand()*.28));
}
cliffMoss.instanceMatrix.needsUpdate=true;
if(cliffMoss.instanceColor)cliffMoss.instanceColor.needsUpdate=true;
cliffMoss.castShadow=false;cliffMoss.receiveShadow=true;
outerMeadow.add(cliffMoss);
/* Broken horizontal rock shelves create depth, ledges and shadow gaps on the cliff face. */
const cliffShelfMaterial=mat('#77766a',.96),cliffShelfGeometry=new THREE.BoxGeometry(1,1,1);
const cliffShelves=new THREE.InstancedMesh(cliffShelfGeometry,cliffShelfMaterial,420);
const shelfPalette=['#77766a','#625f55','#898777','#6c7569','#8b8170'];
for(let i=0;i<420;i++){
 const perimeter=((i+.5)/420)*4,edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west',t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=.45+outerRand()*1.35;
 if(edge==='north')z-=outward;else if(edge==='south')z+=outward;else if(edge==='east')x+=outward;else x-=outward;
 cliffDummy.position.set(x,-.58-outerRand()*.82,z);
 cliffDummy.rotation.set((outerRand()-.5)*.1,edge==='north'||edge==='south'?0:Math.PI/2,(outerRand()-.5)*.12);
 cliffDummy.scale.set(7+outerRand()*15,.18+outerRand()*.28,1.2+outerRand()*2.2);
 cliffDummy.updateMatrix();cliffShelves.setMatrixAt(i,cliffDummy.matrix);
 cliffShelves.setColorAt(i,new THREE.Color(shelfPalette[i%shelfPalette.length]).multiplyScalar(.86+outerRand()*.28));
}
cliffShelves.instanceMatrix.needsUpdate=true;if(cliffShelves.instanceColor)cliffShelves.instanceColor.needsUpdate=true;
cliffShelves.castShadow=false;cliffShelves.receiveShadow=true;outerMeadow.add(cliffShelves);
/* Fine dark fractures sit in the gaps between selected rock shelves. */
const cliffSeams=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),mat('#454b45',1),260);
for(let i=0;i<260;i++){
 const perimeter=((i*73)%260)/260*4,edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west',t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=.9+outerRand()*1.4;
 if(edge==='north')z-=outward;else if(edge==='south')z+=outward;else if(edge==='east')x+=outward;else x-=outward;
 cliffDummy.position.set(x,-.9-outerRand()*.85,z);
 cliffDummy.rotation.set(0,edge==='north'||edge==='south'?0:Math.PI/2,0);
 cliffDummy.scale.set(1.5+outerRand()*4,.035+outerRand()*.045,.12+outerRand()*.28);
 cliffDummy.updateMatrix();cliffSeams.setMatrixAt(i,cliffDummy.matrix);
}
cliffSeams.instanceMatrix.needsUpdate=true;cliffSeams.castShadow=false;cliffSeams.receiveShadow=false;outerMeadow.add(cliffSeams);
/* Hanging cliff roots and moss curtains break the straight rock silhouette.
   Instanced batches keep the extra detail inexpensive on lower-end hardware. */
const cliffRootGeometry=new THREE.CylinderGeometry(.034,.008,1,5,1,false);
const cliffRootMaterial=mat('#514c37',1);
const cliffRoots=new THREE.InstancedMesh(cliffRootGeometry,cliffRootMaterial,240);
const cliffRootDummy=new THREE.Object3D();
const rootPalette=['#514c37','#665b3f','#45533b','#756347'];
for(let i=0;i<240;i++){
 const perimeter=((i*97)%240)/240*4;
 const edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west';
 const t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=.25+outerRand()*1.15,length=.55+outerRand()*1.55;
 if(edge==='north')z-=outward;else if(edge==='south')z+=outward;else if(edge==='east')x+=outward;else x-=outward;
 cliffRootDummy.position.set(x,-.72-length*.5,z);
 cliffRootDummy.rotation.set((outerRand()-.5)*.22,outerRand()*Math.PI*2,(outerRand()-.5)*.24);
 cliffRootDummy.scale.set(.7+outerRand()*.8,length,.7+outerRand()*.8);
 cliffRootDummy.updateMatrix();cliffRoots.setMatrixAt(i,cliffRootDummy.matrix);
 cliffRoots.setColorAt(i,new THREE.Color(rootPalette[i%rootPalette.length]).multiplyScalar(.82+outerRand()*.3));
}
cliffRoots.instanceMatrix.needsUpdate=true;if(cliffRoots.instanceColor)cliffRoots.instanceColor.needsUpdate=true;
cliffRoots.castShadow=false;cliffRoots.receiveShadow=false;outerMeadow.add(cliffRoots);
const cliffMossCurtainGeometry=new THREE.DodecahedronGeometry(.42,0);
const cliffMossCurtains=new THREE.InstancedMesh(cliffMossCurtainGeometry,mat('#526b43',1),150);
for(let i=0;i<150;i++){
 const perimeter=((i*43)%150)/150*4;
 const edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west';
 const t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=.35+outerRand()*1.25;
 if(edge==='north')z-=outward;else if(edge==='south')z+=outward;else if(edge==='east')x+=outward;else x-=outward;
 cliffDummy.position.set(x,-.82-outerRand()*.75,z);
 cliffDummy.rotation.set((outerRand()-.5)*.45,outerRand()*Math.PI*2,(outerRand()-.5)*.45);
 cliffDummy.scale.set(.45+outerRand()*.85,.5+outerRand()*.9,.38+outerRand()*.7);
 cliffDummy.updateMatrix();cliffMossCurtains.setMatrixAt(i,cliffDummy.matrix);
 cliffMossCurtains.setColorAt(i,new THREE.Color(i%3===0?'#71834b':'#526b43').multiplyScalar(.84+outerRand()*.24));
}
cliffMossCurtains.instanceMatrix.needsUpdate=true;if(cliffMossCurtains.instanceColor)cliffMossCurtains.instanceColor.needsUpdate=true;
cliffMossCurtains.castShadow=false;cliffMossCurtains.receiveShadow=true;outerMeadow.add(cliffMossCurtains);
/* Vertical cliff erosion grooves add fine-scale weathering to the exposed rock faces.
   Thin instanced strips add silhouette texture without creating individual meshes. */
const cliffGrooveGeometry=new THREE.BoxGeometry(1,1,1);
const cliffGrooveMaterial=mat('#555b53',1);
const cliffGrooves=new THREE.InstancedMesh(cliffGrooveGeometry,cliffGrooveMaterial,320);
const groovePalette=['#555b53','#77776a','#4d554e','#8a8372','#62675e'];
for(let i=0;i<320;i++){
 const perimeter=((i*61)%320)/320*4;
 const edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west';
 const t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=.45+outerRand()*1.05;
 if(edge==='north')z-=outward;else if(edge==='south')z+=outward;else if(edge==='east')x+=outward;else x-=outward;
 const length=.28+outerRand()*.92,width=.035+outerRand()*.085;
 cliffDummy.position.set(x,-.55-length*.5,z);
 cliffDummy.rotation.set((outerRand()-.5)*.12,edge==='east'||edge==='west'?Math.PI/2:0,(outerRand()-.5)*.1);
 cliffDummy.scale.set(edge==='east'||edge==='west'?.045:width,length,edge==='east'||edge==='west'?width:.045);
 cliffDummy.updateMatrix();cliffGrooves.setMatrixAt(i,cliffDummy.matrix);
 cliffGrooves.setColorAt(i,new THREE.Color(groovePalette[i%groovePalette.length]).multiplyScalar(.82+outerRand()*.3));
}
cliffGrooves.instanceMatrix.needsUpdate=true;if(cliffGrooves.instanceColor)cliffGrooves.instanceColor.needsUpdate=true;
cliffGrooves.castShadow=false;cliffGrooves.receiveShadow=false;outerMeadow.add(cliffGrooves);
/* Occasional pale mineral traces break up the darker weathering marks. */
const cliffMineralVeins=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),mat('#aaa28a',1),96);
for(let i=0;i<96;i++){
 const perimeter=((i*47)%96)/96*4;
 const edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west';
 const t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=.55+outerRand()*.9;
 if(edge==='north')z-=outward;else if(edge==='south')z+=outward;else if(edge==='east')x+=outward;else x-=outward;
 const length=.35+outerRand()*.85;
 cliffDummy.position.set(x,-.68-length*.5,z);
 cliffDummy.rotation.set(0,edge==='east'||edge==='west'?Math.PI/2:0,(outerRand()-.5)*.06);
 cliffDummy.scale.set(edge==='east'||edge==='west'?.035:.045,length,edge==='east'||edge==='west'?.045:.035);
 cliffDummy.updateMatrix();cliffMineralVeins.setMatrixAt(i,cliffDummy.matrix);
 cliffMineralVeins.setColorAt(i,new THREE.Color(i%2===0?'#aaa28a':'#8e9682').multiplyScalar(.86+outerRand()*.22));
}
cliffMineralVeins.instanceMatrix.needsUpdate=true;if(cliffMineralVeins.instanceColor)cliffMineralVeins.instanceColor.needsUpdate=true;
cliffMineralVeins.castShadow=false;cliffMineralVeins.receiveShadow=false;outerMeadow.add(cliffMineralVeins);


/* Broken horizontal sediment seams give the exposed cliff face layered geology.
   Short, irregular instanced bands follow all four island edges without touching
   the walkable meadow, buildings, paths, or farm plots. */
const cliffStrataGeometry=new THREE.BoxGeometry(1,1,1);
const cliffStrataMaterial=mat('#777568',1);
const cliffStrataBands=new THREE.InstancedMesh(cliffStrataGeometry,cliffStrataMaterial,220);
const strataPalette=['#777568','#8a806e','#5f685f','#938a78','#6b7068','#a0957e'];
for(let i=0;i<220;i++){
 const perimeter=((i*73)%220)/220*4;
 const edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west';
 const t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=1.05+outerRand()*1.7;
 if(edge==='north')z-=outward;else if(edge==='south')z+=outward;else if(edge==='east')x+=outward;else x-=outward;
 const bandLength=.48+outerRand()*1.75;
 const bandHeight=.018+outerRand()*.045;
 cliffDummy.position.set(x,-.38-outerRand()*1.05,z);
 cliffDummy.rotation.set((outerRand()-.5)*.035,0,(outerRand()-.5)*.025);
 cliffDummy.scale.set(edge==='east'||edge==='west'?.055:bandLength,bandHeight,edge==='east'||edge==='west'?bandLength:.055);
 cliffDummy.updateMatrix();cliffStrataBands.setMatrixAt(i,cliffDummy.matrix);
 cliffStrataBands.setColorAt(i,new THREE.Color(strataPalette[i%strataPalette.length]).multiplyScalar(.82+outerRand()*.28));
}
cliffStrataBands.instanceMatrix.needsUpdate=true;
if(cliffStrataBands.instanceColor)cliffStrataBands.instanceColor.needsUpdate=true;
cliffStrataBands.castShadow=false;cliffStrataBands.receiveShadow=false;outerMeadow.add(cliffStrataBands);


/* A natural talus apron gathers loose fragments beneath the cliff.
   The scattered stones sit outside the island footprint and use one instanced
   draw batch, adding a convincing transition from large rock layers to debris. */
const cliffTalusGeometry=new THREE.DodecahedronGeometry(.24,0);
const cliffTalusMaterial=mat('#77786b',1);
const cliffTalusField=new THREE.InstancedMesh(cliffTalusGeometry,cliffTalusMaterial,460);
const talusPalette=['#666b61','#858274','#9a907b','#555e58','#777064','#a39a84'];
for(let i=0;i<460;i++){
 const perimeter=((i*131)%460)/460*4;
 const edge=perimeter<1?'north':perimeter<2?'east':perimeter<3?'south':'west';
 const t=perimeter%1;
 let x=edge==='north'?-islandHalfWidth+t*islandHalfWidth*2:edge==='south'?islandHalfWidth-t*islandHalfWidth*2:edge==='east'?islandHalfWidth:-islandHalfWidth;
 let z=edge==='east'?-islandHalfDepth+t*islandHalfDepth*2:edge==='west'?islandHalfDepth-t*islandHalfDepth*2:edge==='north'?-islandHalfDepth:islandHalfDepth;
 const outward=1.05+outerRand()*2.25;
 if(edge==='north')z-=outward;else if(edge==='south')z+=outward;else if(edge==='east')x+=outward;else x-=outward;
 cliffDummy.position.set(x,-1.35-outerRand()*1.05,z);
 cliffDummy.rotation.set(outerRand()*Math.PI,(outerRand()-.5)*Math.PI,outerRand()*Math.PI);
 const size=.48+outerRand()*1.15;
 cliffDummy.scale.set(size,.28+outerRand()*.48,size*(.55+outerRand()*.7));
 cliffDummy.updateMatrix();cliffTalusField.setMatrixAt(i,cliffDummy.matrix);
 cliffTalusField.setColorAt(i,new THREE.Color(talusPalette[i%talusPalette.length]).multiplyScalar(.78+outerRand()*.34));
}
cliffTalusField.instanceMatrix.needsUpdate=true;
if(cliffTalusField.instanceColor)cliffTalusField.instanceColor.needsUpdate=true;
cliffTalusField.castShadow=false;cliffTalusField.receiveShadow=true;
outerMeadow.add(cliffTalusField);

const pondRipples=[];
for(let i=0;i<3;i++){
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.34+i*.28,.018,5,32),new THREE.MeshBasicMaterial({color:'#d1edf0',transparent:true,opacity:.36,depthWrite:false}));
 ring.rotation.x=-Math.PI/2;ring.position.set(10,.145+i*.002,1.7);scene.add(ring);pondRipples.push(ring);
}
const moteCount=34,motePositions=new Float32Array(moteCount*3),moteBase=[];
for(let i=0;i<moteCount;i++){
 const x=Math.sin(i*12.989)*10.5,z=Math.cos(i*7.17)*8.8,y=.8+(i%7)*.48;
 motePositions[i*3]=x;motePositions[i*3+1]=y;motePositions[i*3+2]=z;moteBase.push({x,y,z,phase:i*.83});
}
const moteGeometry=new THREE.BufferGeometry();moteGeometry.setAttribute('position',new THREE.BufferAttribute(motePositions,3));
const motes=new THREE.Points(moteGeometry,new THREE.PointsMaterial({color:'#fff0c4',size:.075,transparent:true,opacity:.48,depthWrite:false,sizeAttenuation:true}));scene.add(motes);

const FIELD_SURFACE_Y=.138,FIELD_HALF_SIZE=7.81,FIELD_CENTER_Z=1.28;
function buildBeds(){
 const fieldSoil=mat('#ffffff');fieldSoil.map=soilTexture;fieldSoil.map.repeat.set(4,4);
 const fieldBase=new THREE.Mesh(new THREE.BoxGeometry(FIELD_HALF_SIZE*2,.09,FIELD_HALF_SIZE*2),fieldSoil);fieldBase.position.set(0,.005,FIELD_CENTER_Z);fieldBase.receiveShadow=true;grid.add(fieldBase);
 const cellWidth=(FIELD_HALF_SIZE*2)/12,cellDepth=(FIELD_HALF_SIZE*2)/10;
 for(let row=0;row<10;row++){
  const rowGroup=new THREE.Group();rowGroup.position.set(0,0,FIELD_CENTER_Z+(row-4.5)*cellDepth);grid.add(rowGroup);
  const surface=new THREE.Mesh(new THREE.BoxGeometry(FIELD_HALF_SIZE*2,.025,cellDepth+.006),soil);surface.position.y=.065;surface.receiveShadow=true;rowGroup.add(surface);
  // Permanent, rounded soil ridges with dark recessed furrows and a narrow sunlit shoulder.
  // All geometry is static: no per-frame movement, texture scrolling, or animated offsets.
  const furrows=new THREE.Group();
  const ridgeBatch=new THREE.InstancedMesh(ridgeGeometry,ridgeMat,6);
  const grooveBatch=new THREE.InstancedMesh(furrowGrooveGeometry,ridgeShadeMat,5);
  const highlightBatch=new THREE.InstancedMesh(furrowHighlightGeometry,ridgeHighlightMat,6);
  const dummy=new THREE.Object3D();
  let index=0;
  for(let k=-2.5;k<=2.5;k++){
   dummy.position.set(0,.112,k*.26);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();ridgeBatch.setMatrixAt(index,dummy.matrix);
   dummy.position.set(0,.086,k*.26-.105);dummy.updateMatrix();highlightBatch.setMatrixAt(index,dummy.matrix);
   index++;
  }
  index=0;
  for(let k=-2;k<=2;k++){
   dummy.position.set(0,.082,k*.26+.13);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();grooveBatch.setMatrixAt(index++,dummy.matrix);
  }
  ridgeBatch.instanceMatrix.needsUpdate=true;grooveBatch.instanceMatrix.needsUpdate=true;highlightBatch.instanceMatrix.needsUpdate=true;
  for(const batch of [ridgeBatch,grooveBatch,highlightBatch]){batch.castShadow=true;batch.receiveShadow=true;batch.frustumCulled=true}
  furrows.add(ridgeBatch);furrows.add(grooveBatch);furrows.add(highlightBatch);
  rowGroup.add(furrows);furrows.visible=false;fieldRows.push({surface,furrows});
 }
 for(let i=0;i<120;i++){const col=i%12,row=Math.floor(i/12),x=(col-5.5)*cellWidth,z=(row-4.5)*cellDepth+FIELD_CENTER_Z;const group=new THREE.Group();group.position.set(x,0,z);grid.add(group);plotViews.push({group,row})}
 fieldHit=new THREE.Mesh(new THREE.BoxGeometry(FIELD_HALF_SIZE*2,.62,FIELD_HALF_SIZE*2),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));fieldHit.position.set(0,.25,FIELD_CENTER_Z);grid.add(fieldHit);
}
buildBeds();
/* Detailed agricultural tractor: sculpted hood, enclosed glass cab, working lights and rear disc harrow. */
const tractorActor=new THREE.Group();scene.add(tractorActor);tractorActor.visible=false;
const tractorPaint=new THREE.MeshStandardMaterial({color:'#2f7138',roughness:.52,metalness:.16});
const tractorPaintLight=mat('#4d914b',.5),tractorDark=mat('#202b25',.72),tractorYellow=mat('#e7bd4c',.5);
const tractorGlass=new THREE.MeshStandardMaterial({color:'#83b9c3',roughness:.16,metalness:.08,transparent:true,opacity:.58});
const tractorMetal=new THREE.MeshStandardMaterial({color:'#a4aaa1',roughness:.38,metalness:.62});
const tractorRubber=new THREE.MeshStandardMaterial({color:'#171d1b',roughness:.98});
const tractorRim=new THREE.MeshStandardMaterial({color:'#b8b9a8',roughness:.36,metalness:.72});
const tractorLamp=new THREE.MeshStandardMaterial({color:'#fff0b9',emissive:'#d9b96b',emissiveIntensity:.45,roughness:.24});
const tractorRed=mat('#a83e32',.42),tractorBolt=mat('#d7d4c4',.38);
box(tractorActor,.76,.24,.92,tractorDark,0,.54,.02);
box(tractorActor,.66,.37,.83,tractorPaint,0,.76,.49);
box(tractorActor,.58,.055,.68,tractorPaintLight,0,.975,.48);
box(tractorActor,.69,.27,.09,tractorPaint,0,.72,.91);
box(tractorActor,.48,.235,.025,tractorDark,0,.72,.963);
for(let i=0;i<9;i++)box(tractorActor,.018,.19,.012,tractorMetal,-.19+i*.047,.72,.982);
box(tractorActor,.72,.045,.08,tractorMetal,0,.56,.97);
box(tractorActor,.78,.09,.13,tractorDark,0,.48,.94);
for(const x of [-.255,.255]){
 box(tractorActor,.16,.13,.045,tractorDark,x,.91,.91);
 sphere(tractorActor,.066,tractorLamp,x,.92,.944,.95,.82,.38);
 sphere(tractorActor,.035,tractorYellow,x*1.08,.79,.955,.9,.8,.4);
}
const cab=new THREE.Group();cab.position.set(0,0,-.23);tractorActor.add(cab);
box(cab,.58,.055,.48,tractorPaint,0,1.43,-.02);
box(cab,.52,.035,.42,tractorDark,0,1.395,-.02);
for(const x of [-.255,.255])for(const z of [-.235,.205])box(cab,.045,.53,.045,tractorPaint,x,1.14,z);
const windshield=new THREE.Mesh(new THREE.PlaneGeometry(.46,.43),tractorGlass);
windshield.position.set(0,1.14,.218);cab.add(windshield);
const rearGlass=new THREE.Mesh(new THREE.PlaneGeometry(.46,.42),tractorGlass);
rearGlass.position.set(0,1.14,-.258);rearGlass.rotation.y=Math.PI;cab.add(rearGlass);
for(const side of [-1,1]){
 const sideGlass=new THREE.Mesh(new THREE.PlaneGeometry(.43,.42),tractorGlass);
 sideGlass.rotation.y=side*Math.PI/2;sideGlass.position.set(side*.258,1.14,-.02);cab.add(sideGlass);
 box(cab,.035,.045,.44,tractorPaint,side*.27,1.39,-.02);
}
box(cab,.5,.055,.5,tractorPaintLight,0,1.43,-.02);
box(cab,.22,.045,.2,tractorDark,0,1.465,-.02);
box(cab,.32,.09,.28,mat('#453b2c'),0,.99,-.17);
box(cab,.25,.2,.22,mat('#5a4936'),0,1.07,-.16);
const seatBack=box(cab,.24,.24,.08,mat('#342f29'),0,1.22,-.25);seatBack.rotation.x=-.12;
const steering=new THREE.Mesh(new THREE.TorusGeometry(.105,.014,7,18),tractorDark);
steering.position.set(0,1.15,.13);steering.rotation.x=.58;cab.add(steering);
const steeringColumn=box(cab,.035,.23,.035,tractorMetal,0,1.04,.13);steeringColumn.rotation.x=-.28;
const exhaust=new THREE.Group();exhaust.position.set(.29,.95,.54);tractorActor.add(exhaust);
box(exhaust,.045,.36,.045,tractorDark,0,.17,0);
box(exhaust,.07,.035,.07,tractorMetal,0,.36,0);
box(exhaust,.09,.025,.08,tractorDark,0,.39,0);
for(let i=0;i<5;i++)box(tractorActor,.012,.018,.22,tractorMetal,.34,.65+i*.045,.34);
const tractorWheels=[];
for(const sideX of [-.43,.43]){
 for(const [front,radius,width] of [[-.39,.29,.19],[.43,.205,.16]]){
  const wheelGroup=new THREE.Group();wheelGroup.position.set(sideX,radius,front);tractorActor.add(wheelGroup);
  const tire=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,width,20,1),tractorRubber);tire.rotation.z=Math.PI/2;wheelGroup.add(tire);
  const rim=new THREE.Mesh(new THREE.CylinderGeometry(radius*.58,radius*.58,width+.012,16),tractorRim);rim.rotation.z=Math.PI/2;wheelGroup.add(rim);
  const inner=new THREE.Mesh(new THREE.CylinderGeometry(radius*.39,radius*.39,width+.02,12),tractorDark);inner.rotation.z=Math.PI/2;wheelGroup.add(inner);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(radius*.2,radius*.2,width+.03,12),tractorMetal);hub.rotation.z=Math.PI/2;wheelGroup.add(hub);
  for(let bolt=0;bolt<8;bolt++){
   const a=bolt*Math.PI/4;
   sphere(wheelGroup,.018,tractorBolt,sideX>0?width*.54:-width*.54,Math.cos(a)*radius*.34,Math.sin(a)*radius*.34,.8,.8,.8);
  }
  for(let tread=0;tread<18;tread++){
   const angle=tread*Math.PI/9;
   const lug=box(wheelGroup,width*.9,.075,.09,tractorDark,0,Math.cos(angle)*radius,Math.sin(angle)*radius);
   lug.rotation.x=angle+(tread%2?.16:-.16);
  }
  tractorWheels.push(wheelGroup);
 }
}
for(const sideX of [-1,1]){
 const rearArch=new THREE.Mesh(new THREE.TorusGeometry(.34,.055,6,22,Math.PI),tractorPaint);
 rearArch.rotation.y=Math.PI/2;rearArch.position.set(sideX*.43,.29,-.39);tractorActor.add(rearArch);
 box(tractorActor,.12,.055,.56,tractorPaint,sideX*.43,.43,-.39);
 box(tractorActor,.28,.055,.34,tractorMetal,sideX*.49,.31,-.05);
 box(tractorActor,.045,.22,.04,tractorDark,sideX*.38,1.31,.02);
 const mirror=new THREE.Mesh(new THREE.BoxGeometry(.16,.1,.035),tractorGlass);
 mirror.position.set(sideX*.39,1.43,.02);tractorActor.add(mirror);
 const mirrorArm=box(tractorActor,.025,.18,.025,tractorMetal,sideX*.37,1.34,.06);mirrorArm.rotation.z=sideX*.18;
 box(tractorActor,.09,.075,.035,tractorRed,sideX*.27,.84,-.72);
}
box(tractorActor,.82,.09,.12,tractorDark,0,.38,.94);
box(tractorActor,.76,.09,.12,tractorMetal,0,.35,-.69);
const ploughHitch=new THREE.Group();ploughHitch.position.set(0,.34,-.56);tractorActor.add(ploughHitch);
box(ploughHitch,.09,.09,.48,tractorMetal,0,0,-.2);
box(ploughHitch,.7,.075,.09,tractorDark,0,-.07,-.43);
box(ploughHitch,.62,.045,.055,tractorMetal,0,-.13,-.48);
const ploughDiscs=[];
for(let i=0;i<5;i++){
 const x=-.32+i*.16;
 const disc=new THREE.Mesh(new THREE.CylinderGeometry(.18,.18,.045,18),tractorMetal);
 disc.rotation.x=Math.PI/2;disc.rotation.z=.25;disc.position.set(x,-.2,-.5);ploughHitch.add(disc);ploughDiscs.push(disc);
 const hub=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.06,10),tractorDark);
 hub.rotation.x=Math.PI/2;hub.position.set(x,-.2,-.5);ploughHitch.add(hub);
 const share=new THREE.Mesh(new THREE.ConeGeometry(.11,.22,8),tractorDark);
 share.rotation.x=Math.PI;share.position.set(x,-.27,-.47);ploughHitch.add(share);
}
box(ploughHitch,.08,.08,.36,tractorYellow,0,-.13,-.68);
const workerActors=[];
function makeFieldWorker(index){
 const g=new THREE.Group(),shirt=mat(index?'#b86e45':'#527d9b'),pants=mat('#3c5261'),skin=mat('#d5a47c');
 const torso=box(g,.34,.48,.24,shirt,0,.77,0),head=sphere(g,.17,skin,0,1.13,0);
 const hat=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.055,10),mat('#d2ad61'));hat.position.y=1.29;g.add(hat);
 const arms=[];for(const side of [-1,1]){const arm=box(g,.11,.4,.12,shirt,side*.24,.79,0);arm.rotation.z=side*.18;arms.push(arm)}
 const legs=[];for(const side of [-1,1]){const leg=box(g,.13,.4,.14,pants,side*.1,.28,0);legs.push(leg)}
 // A visible rubber hose coil and metal spray nozzle for traditional field irrigation.
 const hoseMat=mat('#315f70'),nozzleMat=mat('#aeb8ad');
 const hoseCoil=new THREE.Mesh(new THREE.TorusGeometry(.145,.024,6,18),hoseMat);hoseCoil.position.set(-.19,.58,-.13);hoseCoil.rotation.x=Math.PI/2;g.add(hoseCoil);
 const hoseLead=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-.19,.58,-.13),new THREE.Vector3(-.3,.66,-.04),new THREE.Vector3(-.34,.7,.12)]),8,.022,5,false),hoseMat);g.add(hoseLead);
 const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.025,.045,.16,7),nozzleMat);nozzle.position.set(-.35,.69,.18);nozzle.rotation.x=Math.PI/2;g.add(nozzle);
 scene.add(g);g.visible=false;workerActors.push({group:g,arms,legs,phase:index*1.7,nozzle});
}
makeFieldWorker(0);makeFieldWorker(1);
let farmJob=null;
// Lightweight animated water droplets emitted from the workers' hose nozzles.
const sprayCount=64,sprayPositions=new Float32Array(sprayCount*3),sprayGeometry=new THREE.BufferGeometry();
sprayGeometry.setAttribute('position',new THREE.BufferAttribute(sprayPositions,3));
const sprayMaterial=new THREE.PointsMaterial({color:'#bcecff',size:.095,transparent:true,opacity:.88,depthWrite:false,sizeAttenuation:true});
const sprayPoints=new THREE.Points(sprayGeometry,sprayMaterial);sprayPoints.visible=false;scene.add(sprayPoints);
function updateWaterSpray(t){
 if(!farmJob||farmJob.type!=='water'){sprayPoints.visible=false;return}
 sprayPoints.visible=true;
 workerActors.forEach(w=>w.group.updateMatrixWorld(true));
 for(let i=0;i<sprayCount;i++){
  const worker=workerActors[i%workerActors.length],phase=(t*2.35+i*.173)%1,spread=Math.sin(i*2.41)*.24;
  const origin=new THREE.Vector3(-.35,.69,.25).applyMatrix4(worker.group.matrixWorld);
  const forwardX=Math.sin(worker.group.rotation.y),forwardZ=Math.cos(worker.group.rotation.y);
  sprayPositions[i*3]=origin.x+forwardX*(.28+phase*.9)+spread;
  sprayPositions[i*3+1]=Math.max(.075,origin.y+Math.sin(phase*Math.PI)*.34-phase*.72+Math.cos(i*1.7)*.045);
  sprayPositions[i*3+2]=origin.z+forwardZ*(.28+phase*.9)+Math.cos(i*2.41)*.2;
 }
 sprayGeometry.attributes.position.needsUpdate=true;
}
function startFarmJob(type){
 if(farmJob){say('الجرار أو العمال مشغولون حالياً. انتظر انتهاء المهمة.');return}
 const rowPath=Array.from({length:120},(_,i)=>i).sort((a,b)=>{const ra=Math.floor(a/12),rb=Math.floor(b/12);if(ra!==rb)return ra-rb;return ra%2===0?a-b:b-a});
 const hasCrop=game.plots.some(p=>p.crop),allTilled=game.plots.every(p=>p.tilled),allRipe=game.plots.every(isRipe);
 if(type==='plow'&&(hasCrop||game.plots.every(p=>p.tilled))){say(hasCrop?'احصد المحصول قبل بدء دورة جديدة.':'الحقل محروث بالكامل بالفعل.');return}
 if(type==='plant'&&(!allTilled||hasCrop)){say('احرث الحقل كله وأزل الأعشاب قبل الزراعة.');return}
 if(type==='plant'&&game.seeds<10){say('تحتاج إلى 10 أكياس بذور لزراعة الحقل كاملاً.');return}
 if(type==='harvest'&&!allRipe){say('انتظر حتى ينضج المحصول في كامل الحقل قبل الحصاد.');return}
 if(type==='water'&&!game.plots.some(p=>p.crop&&!isRipe(p)&&!p.water)){say('لا توجد نباتات تحتاج إلى السقي الآن.');return}
 if(type==='plant'){game.fieldCrop=selectedCrop;game.activeCrop=selectedCrop}
 const jobPlots=type==='water'?rowPath.filter(i=>game.plots[i].crop&&!isRipe(game.plots[i])&&!game.plots[i].water):rowPath;
 const route=jobPlots.map(i=>plotViews[i].group.position.clone()),first=route[0],tractorStart=new THREE.Vector3(first.x,FIELD_SURFACE_Y,first.z);
 farmJob={type,plots:jobPlots,index:0,progress:0,elapsed:0,crop:game.fieldCrop||selectedCrop,workerStarts:[],tractorStart,route,completedCells:0};
 tractorActor.visible=type==='plow';tractorActor.position.copy(tractorStart);tractorActor.rotation.set(0,Math.PI/2,0);
 workerActors.forEach((w,i)=>{w.group.visible=type!=='plow';w.group.position.set(first.x+i*.75,.02,first.z)});
 farmJob.workerStarts=workerActors.map(w=>w.group.position.clone());farmJobStatus.classList.add('visible');
 farmJobStatus.querySelector('span').textContent=type==='plow'?'الجرار يستعد لحرث الحقل · 90 ثانية':type==='plant'?'العمال يستعدون لزراعة الحقل · دقيقتان':type==='water'?'العاملان يجهزان خرطوم الماء لسقي النباتات · دقيقتان':'العمال يستعدون لحصاد الحقل · دقيقتان';farmJobStatus.querySelector('em').style.width='0%';
 say(type==='plow'?'بدأ الجرار حرث الحقل المتصل بخطوط مستقيمة لمدة دقيقة ونصف.':type==='plant'?'بدأ العاملان زراعة '+crops[farmJob.crop].name+' في كامل الحقل لمدة دقيقتين.':type==='water'?'بدأ العاملان سقي '+jobPlots.length+' موضعاً بخرطوم الماء، صفاً بعد صف.':'بدأ العاملان حصاد كامل الحقل لمدة دقيقتين.');
}
function finishFarmJob(job){
 const completed=job.completedCells||job.plots.length;farmJob=null;window.dispatchEvent(new CustomEvent('terra-farm-job-finished',{detail:{type:job.type,crop:job.crop,completed}}));sprayPoints.visible=false;tractorActor.visible=false;workerActors.forEach(w=>w.group.visible=false);farmJobStatus.classList.remove('visible');
 if(job.type==='harvest')game.fieldCrop=null;refreshPlots();selectedPlots.clear();for(let i=0;i<120;i++)selectedPlots.add(i);showFarmSelection();
 say(job.type==='plow'?'أكمل الجرار حرث الحقل كاملاً خلال 90 ثانية.':job.type==='plant'?'أنهى العاملان زراعة الحقل كله بمحصول '+crops[job.crop].name+' خلال دقيقتين.':job.type==='water'?'انتهى السقي! أصبحت التربة رطبة ووصل الماء إلى النباتات.':'أنهى العاملان حصاد الحقل كله خلال دقيقتين وأضيف المحصول إلى المخزن.');
}
function updateFarmJob(delta,t){
 if(!farmJob)return;const job=farmJob;
 if(job.type==='plow'){
  const duration=90;job.elapsed=Math.min(duration,job.elapsed+delta);const travel=job.elapsed/duration*(job.route.length-1),segment=Math.min(job.route.length-1,Math.floor(travel)),blend=segment>=job.route.length-1?0:travel-segment,from=job.route[segment],to=job.route[Math.min(segment+1,job.route.length-1)],dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz)||1;
  tractorActor.position.set(THREE.MathUtils.lerp(from.x,to.x,blend),FIELD_SURFACE_Y,THREE.MathUtils.lerp(from.z,to.z,blend));tractorActor.rotation.set(0,Math.atan2(dx/length,dz/length),0);tractorWheels.forEach(w=>w.rotation.x+=delta*6.4);ploughDiscs.forEach((disc,i)=>{disc.rotation.z+=delta*1.7;disc.rotation.y=Math.sin(t*2.4+i*.7)*.08});ploughHitch.rotation.x=Math.sin(t*3.2)*.025;
  let changed=false;while(job.completedCells<=segment&&job.completedCells<job.route.length){const plotIndex=job.plots[job.completedCells],p=game.plots[plotIndex];if(!p.crop&&!p.tilled){p.tilled=true;p.weed=false;p.water=0;changed=true}job.completedCells++}
  if(changed){const row=Math.floor(job.plots[Math.max(0,job.completedCells-1)]/12);if(game.plots.slice(row*12,row*12+12).every(p=>p.tilled)){fieldRows[row].surface.material=tilledSoil;fieldRows[row].furrows.visible=true}}
  const percent=job.elapsed/duration*100;farmJobStatus.querySelector('span').textContent='الجرار يحرث بخطوط مستقيمة متوازية · '+Math.floor(percent)+'%';farmJobStatus.querySelector('em').style.width=percent+'%';if(job.elapsed>=duration)finishFarmJob(job);return;
 }
 if(job.type==='water'){
  const duration=120;job.elapsed=Math.min(duration,job.elapsed+delta);
  const travel=job.elapsed/duration*job.plots.length,completed=Math.min(job.plots.length,Math.floor(travel));
  while(job.index<completed){
   const plotIndex=job.plots[job.index],p=game.plots[plotIndex];p.water=1;
   const row=Math.floor(plotIndex/12);fieldRows[row].surface.material=wetTilledSoil;
   job.index++;job.completedCells++;
  }
  const nextIndex=Math.min(job.plots.length-1,job.index),target=plotViews[job.plots[nextIndex]].group.position,from=plotViews[job.plots[Math.max(0,job.index-1)]].group.position;
  const blend=travel-Math.floor(travel),ease=blend*blend*(3-2*blend);
  workerActors.forEach((w,i)=>{
   const offset=i===0?-.38:.38;
   w.group.position.set(THREE.MathUtils.lerp(from.x,target.x+offset,ease),.02,THREE.MathUtils.lerp(from.z,target.z+(i===0?-.32:.32),ease));
   w.group.rotation.y=Math.atan2(target.x-from.x,target.z-from.z)+Math.sin(t*1.5+w.phase)*.08;
   w.arms.forEach((a,j)=>{a.rotation.x=-.22+Math.sin(t*7+w.phase+j)*.12;a.rotation.z=(j===0?-.48:.48)+Math.sin(t*4+w.phase)*.06});
   w.legs.forEach((l,j)=>{l.rotation.x=Math.sin(t*5+w.phase+j*Math.PI)*.12});
  });
  updateWaterSpray(t);
  const percent=job.elapsed/duration*100;
  farmJobStatus.querySelector('span').textContent='العاملان يرشّان الماء بالخرطوم على خطوط الزرع · '+Math.floor(percent)+'%';
  farmJobStatus.querySelector('em').style.width=percent+'%';
  if(job.index>=job.plots.length)finishFarmJob(job);
  return;
 }
 const duration=120;job.elapsed=Math.min(duration,job.elapsed+delta);const travel=job.elapsed/duration*job.plots.length,completed=Math.min(job.plots.length,Math.floor(travel));
 while(job.index<completed){const plotIndex=job.plots[job.index],p=game.plots[plotIndex];if(job.type==='plant'){p.crop=true;p.kind=job.crop;p.age=0;p.water=0;if(job.index%12===0)game.seeds--}else{const crop=crops[p.kind]||crops.wheat;p.crop=false;p.age=0;p.water=0;p.fertility=Math.max(0,p.fertility-15);game.stock++;const harvestValue=Math.round(crop.value*(1+Math.max(0,farmBuildingLevel('barn')-1)*.06));game.stockValue+=harvestValue;game.cropInventory[p.kind in crops?p.kind:'wheat']=(game.cropInventory[p.kind in crops?p.kind:'wheat']||0)+1}job.index++;job.completedCells++}
 const nextIndex=Math.min(job.plots.length-1,job.index),target=plotViews[job.plots[nextIndex]].group.position,from=plotViews[job.plots[Math.max(0,job.index-1)]].group.position,blend=travel-Math.floor(travel),ease=blend*blend*(3-2*blend);
 workerActors.forEach((w,i)=>{const offset=i===0?-.28:.28;w.group.position.set(THREE.MathUtils.lerp(from.x,target.x+offset,ease),.02,THREE.MathUtils.lerp(from.z,target.z+(i===0?-.2:.2),ease));w.group.rotation.y=Math.atan2(target.x-from.x,target.z-from.z)+Math.sin(t*1.5+w.phase)*.12;w.arms.forEach((a,j)=>{a.rotation.x=Math.sin(t*5+w.phase+j)*.5;a.rotation.z=(j===0?-.3:.3)+Math.sin(t*4+w.phase)*.12});w.legs.forEach((l,j)=>{l.rotation.x=Math.sin(t*5+w.phase+j*Math.PI)*.16})});
 const percent=job.elapsed/duration*100;farmJobStatus.querySelector('span').textContent=(job.type==='plant'?'العاملان يزرعان '+crops[job.crop].name:'العاملان يحصدان المحصول')+' · '+Math.floor(percent)+'%';farmJobStatus.querySelector('em').style.width=percent+'%';if(job.index>=job.plots.length)finishFarmJob(job);
}
function makeCrop(kind,age){
 const g=new THREE.Group(),def=crops[kind]||crops.wheat;
 const progress=Math.min(1,(age+1)/(def.days+1));
 const stem=mat('#477d3d'),leafMat=mat('#70a64e'),leafDark=mat('#527d3d');
 const leafBlade=(x,y,z,angle,scale=1)=>{const l=sphere(g,.105,leafMat,x,y,z,.48*scale,1.9*scale,.62*scale);l.rotation.z=angle;return l};
 if(kind==='wheat'){
  for(let n=0;n<5;n++){
   const x=(n-2)*.145,lean=(n-2)*-.105;
   const stalk=box(g,.052,.68*progress,.052,stem,x,.28*progress,0);stalk.rotation.z=lean;
   leafBlade(x-.11,.23*progress,0,-.72,.82);leafBlade(x+.1,.36*progress,0,.72,.78);
   if(progress>.58){const head=sphere(g,.073,mat('#d9b85d'),x+lean,.62*progress,.015,.62,1.9,.62);head.rotation.z=lean}
  }
 }else if(kind==='carrot'){
  for(let n=0;n<7;n++){const a=n*Math.PI*2/7;const l=leafBlade(Math.cos(a)*.13,.28*progress,Math.sin(a)*.13,Math.cos(a)*.48,.9+progress*.2);l.rotation.x=Math.sin(a)*.28}
  if(progress>.45){const root=new THREE.Mesh(new THREE.ConeGeometry(.15,.5*progress,8),mat('#e98239'));root.position.set(0,.015,0);root.rotation.x=Math.PI;root.castShadow=true;g.add(root);const crown=sphere(g,.09,mat('#f3a14e'),0,.22*progress,0,1,.45,1);crown.castShadow=true}
 }else{
  const vine=sphere(g,.28,leafDark,0,.08,0,1.55,.35,1.35);
  for(let n=0;n<6;n++){const a=n*Math.PI/3;const l=sphere(g,.15,leafMat,Math.cos(a)*.3,.17,Math.sin(a)*.28,.8,.35,1.45);l.rotation.y=a;l.rotation.z=Math.cos(a)*.22}
  if(progress>.68){const pumpkin=sphere(g,.27,mat('#df8135'),.08,.2,0,1.05,.9,1.05);for(let n=0;n<5;n++){const rib=sphere(g,.035,mat('#f3a24c'),.08+Math.cos(n*Math.PI*2/5)*.2,.2,Math.sin(n*Math.PI*2/5)*.2,.8,1.1,.8);rib.rotation.y=n*Math.PI*2/5}const stalk=box(g,.055,.16,.055,stem,.08,.48,0);stalk.rotation.z=-.2}
 }
 g.position.y=.28;
 g.userData.growth=progress;
 return g;
}
function clearGroup(group){group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&!Array.isArray(o.material))o.material.dispose()})}
function refreshPlots(){for(let row=0;row<10;row++){const rowPlots=game.plots.slice(row*12,row*12+12),tilled=rowPlots.every(p=>p.tilled);fieldRows[row].surface.material=tilled?(rowPlots.some(p=>p.water)?wetTilledSoil:tilledSoil):soil;fieldRows[row].furrows.visible=tilled}game.plots.forEach((p,i)=>{const v=plotViews[i];if(cropViews[i]){v.group.remove(cropViews[i]);clearGroup(cropViews[i]);cropViews[i]=null}if(waterViews[i]){v.group.remove(waterViews[i]);clearGroup(waterViews[i]);waterViews[i]=null}if(p.crop){const cg=makeCrop(p.kind,p.age);v.group.add(cg);cropViews[i]=cg}if(p.water){const wet=new THREE.Mesh(new THREE.CircleGeometry(.24,16),new THREE.MeshBasicMaterial({color:'#72bac6',transparent:true,opacity:.48,depthWrite:false}));wet.rotation.x=-Math.PI/2;wet.position.set(.35,.27,.3);v.group.add(wet);waterViews[i]=wet}});updateHud()}
function averageFertility(){const beds=game.plots.filter(p=>p.tilled);return beds.length?Math.round(beds.reduce((a,p)=>a+p.fertility,0)/beds.length):100}
function updateHud(){const weather=currentWeather(),season=seasons[game.seasonIndex];const dayElement=$('#day');if(dayElement)dayElement.textContent=game.day;$('#gold').textContent=game.money;$('#seeds').textContent=game.seeds;$('#stock').textContent=game.stock;$('#planted').textContent=game.plots.filter(p=>p.crop).length;$('#ready').textContent=game.plots.filter(isRipe).length;$('#fertility').textContent=averageFertility()+'%';$('#fertilityBar').style.width=averageFertility()+'%';$('#compost').textContent=game.compost;$('#weeds').textContent=game.plots.filter(p=>p.weed).length;$('#season').textContent=season.icon+' '+season.name;$('#weather').textContent=weather.icon+' '+weather.name+' '+weather.temp+'°';$('#animalCount').textContent=game.animals.length;$('#feedCount').textContent=game.feed;$('#eggs').textContent=game.animalGoods.eggs;$('#milk').textContent=game.animalGoods.milk;$('#wool').textContent=game.animalGoods.wool;$('#dayLabel').textContent='اليوم '+game.day+' · '+season.name;$('#sellCrops').disabled=!game.stock;const sellButton=$('#sellCrops');if(sellButton)sellButton.textContent='🧺 بيع المخزون مباشرة';$('#sellGoods').disabled=!(game.animalGoods.eggs+game.animalGoods.milk+game.animalGoods.wool);$('#saveStatus').textContent='حفظ تلقائي';renderAnimalList();save()}
function renderAnimalList(){const root=$('#animalList');root.replaceChildren();if(!game.animals.length){const p=document.createElement('p');p.className='empty';p.textContent='لا توجد حيوانات بعد. ابدأ بشراء دجاجة.';root.append(p);return}game.animals.forEach((a,i)=>{const row=document.createElement('div');row.className='animal-row';const icon=document.createElement('span');icon.textContent=animalTypes[a.type].icon;const info=document.createElement('div');const name=document.createElement('b');name.textContent=animalTypes[a.type].name+' #'+(i+1);const status=document.createElement('small');status.textContent=a.fedToday?'تم إطعامها اليوم ✓':'تحتاج إلى الطعام';info.append(name,status);row.append(icon,info);root.append(row)})}
const actors=[];
function makeLivestock(type,index){
 const g=new THREE.Group(),white=mat('#fff7e8'),black=mat('#292522'),cream=mat('#f4dfb7'),brown=mat('#a66b3e'),pink=mat('#e58b83'),orange=mat('#f0a52e');
 const legs=[],wings=[];
 const addLeg=(x,z,color)=>{const leg=box(g,.075,.34,.075,color,x,.17,z);legs.push(leg);return leg};
 let head=null,tail=null;
 if(type==='chicken'){
  sphere(g,.3,white,0,.34,0,1.2,.82,.92);
  head=new THREE.Group();head.position.set(.25,.57,0);g.add(head);
  sphere(head,.17,white,0,0,0);sphere(head,.065,mat('#e34b3e'),.02,.19,0,1,.75,.7);sphere(head,.04,mat('#f47b62'),.025,.235,0,1,.55,.65);
  const beak=new THREE.Mesh(new THREE.ConeGeometry(.065,.16,5),orange);beak.rotation.z=-Math.PI/2;beak.position.set(.19,-.015,0);head.add(beak);
  sphere(head,.035,black,.09,.025,.12);sphere(head,.035,black,.09,.025,-.12);
  for(const z of [-.14,.14]){addLeg(-.04,z,orange);sphere(g,.055,mat('#d98222'),-.04,.035,z,1,.5,1.25)}
  for(const side of [-1,1]){const wing=new THREE.Group();wing.position.set(-.02,.42,side*.2);g.add(wing);sphere(wing,.15,white,0,0,0,.82,1.05,.34);for(let feather=0;feather<3;feather++)sphere(wing,.065,cream,-.12-feather*.025,-.045,side*.015,.72,1,.35);wings.push(wing)}
  sphere(g,.055,pink,.34,.29,0,.75,1.25,.8);
  tail=new THREE.Group();tail.position.set(-.31,.47,0);g.add(tail);
  for(let n=0;n<4;n++){const feather=sphere(tail,.105,white,-.05-n*.04,.08+n*.04,(n-1.5)*.1,.55,1.35,.55);feather.rotation.z=-.5}
 }else{
  const isCow=type==='cow',bodyMat=isCow?mat('#fffaf0'):mat('#f7e8c8');
  sphere(g,isCow?.42:.34,bodyMat,0,.42,0,isCow?1.45:1.25,.9,1);
  if(isCow){for(const [x,z] of [[-.2,.27],[.22,-.25],[-.3,-.23],[.18,.2]])sphere(g,.12,black,x,.55,z,1.2,.8,.35)}
  else{for(let n=0;n<9;n++){const fleece=mat(n%3===0?'#fff8e8':n%3===1?'#f1dfbd':'#e6d2ae');sphere(g,.13,fleece,-.4+n*.1,.68,Math.sin(n*1.2)*.19,1.08,1.04,1.02)}}
  head=new THREE.Group();head.position.set(.4,.62,0);g.add(head);
  sphere(head,.23,bodyMat,0,0,0,1,.95,.9);
  sphere(head,.045,black,.16,.06,.15);sphere(head,.045,black,.16,.06,-.15);
  if(isCow){for(const z of [-.13,.13]){const horn=new THREE.Mesh(new THREE.ConeGeometry(.055,.22,5),cream);horn.position.set(-.06,.28,z);horn.rotation.z=-.22;head.add(horn)}sphere(head,.13,pink,.2,-.14,0,1,.55,.8)}
  else{for(const z of [-.2,.2])sphere(head,.1,pink,-.05,.16,z,.6,.5,1.4)}
  for(const x of [-.3,.28])for(const z of [-.22,.22])addLeg(x,z,bodyMat);
  tail=new THREE.Group();tail.position.set(-.48,.55,0);g.add(tail);box(tail,.06,.32,.06,brown,0,-.12,0);sphere(tail,.1,brown,0,-.29,0,1,.65,1);
 }
 const chicken=type==='chicken';
 const baseX=chicken?21.25+(index%4)*.62:7.0+(index%3)*.78;
 const baseZ=chicken?-10.8+Math.floor(index/4)*.58:-3.8+Math.floor(index/3)*.7;
 return {group:g,type,phase:index*1.83,baseX,baseZ,legs,wings,head,tail,walkSpeed:chicken?.78:type==='cow'?.42:.62,roamX:chicken?1.5:.68,roamZ:chicken?1.35:.34,state:chicken?'idle':'walk',stateTimer:1+index*.3,targetX:baseX,targetZ:baseZ};
}
function syncAnimals(){while(actors.length<game.animals.length){const i=actors.length,a=game.animals[i],actor=makeLivestock(a.type,i);actor.group.position.set(actor.baseX,.12,actor.baseZ);scene.add(actor.group);actors.push(actor)}while(actors.length>game.animals.length){const a=actors.pop();scene.remove(a.group);clearGroup(a.group)}}
function action(index){const p=game.plots[index];if(!p)return;
 if(mode==='hoe'){if(p.weed){p.weed=false;say('أزلت الأعشاب الضارة.')}else if(p.crop){say('احصد المحصول قبل حرث الحوض.');return}else{p.tilled=true;say('تم حرث الحوض وتجهيز التربة.')}}
 else if(mode==='weed'){if(!p.weed){say('لا توجد أعشاب ضارة في هذا الحوض.');return}p.weed=false;say('أزلت الأعشاب الضارة وحميت المحصول.')}
 else if(mode==='plant'){if(p.weed){say('أزل الأعشاب الضارة قبل الزراعة.');return}if(!p.tilled||p.crop){say('احرث حوضاً فارغاً أولاً.');return}if(game.seeds<=0){say('لا توجد بذور كافية.');return}p.crop=true;p.kind=selectedCrop;p.age=0;p.water=currentWeather().key==='rainy'?1:0;game.seeds--;say('زرعت '+crops[selectedCrop].name+'. اسقها لتنمو.')}
 else if(mode==='water'){if(!p.crop){say('لا يوجد محصول لسقيه.');return}if(isRipe(p)){say('هذا المحصول ناضج وجاهز للحصاد.');return}if(p.water){say('هذا الحوض مسقي بالفعل اليوم.');return}p.water=1;say('تم سقي '+crops[p.kind].name+'.')}
 else if(mode==='harvest'){if(!isRipe(p)){say('المحصول لم ينضج بعد.');return}const crop=crops[p.kind]||crops.wheat;p.crop=false;p.age=0;p.water=0;game.stock++;const harvestValue=Math.round(crop.value*(1+Math.max(0,farmBuildingLevel('barn')-1)*.06));game.stockValue+=harvestValue;game.cropInventory[p.kind]=(game.cropInventory[p.kind]||0)+1;p.fertility=Math.max(0,p.fertility-15);if(Math.random()<.22)p.weed=true;say('حصدت '+crop.name+' وأضفت '+crop.value+' ذهب إلى المخزن.')}
 else if(mode==='compost'){if(!p.tilled||p.crop){say('ضع السماد على حوض محروث وفارغ.');return}if(game.compost<1){say('لا يوجد سماد. أطعم الحيوانات لتحصل على سماد طبيعي.');return}if(p.fertility>=100){say('هذه التربة غنية بالفعل.');return}game.compost--;p.fertility=Math.min(100,p.fertility+terraCompostAmount(game.toolUpgrades.fertilizer));say('أضفت السماد. خصوبة الحوض '+p.fertility+'%.')}
 refreshPlots()
}
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let pointerDown=false,lastPlot=-1;
const buildingCard=document.createElement('div');
buildingCard.className='farm-building-card';buildingCard.setAttribute('role','dialog');buildingCard.setAttribute('aria-label','إدارة مبنى المزرعة');
buildingCard.innerHTML='<span class="farm-building-icon">🏡</span><span class="farm-building-copy"><small>إدارة المبنى</small><strong></strong><em></em><span class="farm-building-level"></span><span class="farm-building-effect"></span><button type="button" class="farm-building-buy">شراء المبنى</button><button type="button" class="farm-building-action">تشغيل</button><button type="button" class="farm-building-sell">بيع الإنتاج</button><button type="button" class="farm-building-upgrade">ترقية المبنى</button></span><button type="button" class="farm-building-close" aria-label="إغلاق">×</button>';
host.appendChild(buildingCard);
const buildingStyle=document.createElement('style');buildingStyle.textContent='.farm-building-card{display:flex;align-items:flex-start;gap:12px;max-width:min(390px,calc(100vw - 24px));padding:15px 16px;border:2px solid #dfc27e;border-radius:17px;background:linear-gradient(145deg,#fff4d8,#ead3a1);box-shadow:0 12px 32px #0007;color:#5b472d;direction:rtl}.farm-building-copy{display:grid;gap:7px;min-width:0}.farm-building-copy strong{font-size:15px}.farm-building-copy em,.farm-building-effect{font-size:11px;line-height:1.6;font-style:normal;color:#80633d}.farm-building-level{font-weight:900;color:#477638}.farm-building-upgrade,.farm-building-buy,.farm-building-action,.farm-building-sell{padding:9px 12px;border:1px solid #638f43;border-radius:10px;background:linear-gradient(#a9d86f,#6ca84b);color:#fffced;font-weight:800;cursor:pointer}.farm-building-buy{background:linear-gradient(#e9bd69,#b77b32);border-color:#9a672e}.farm-building-sell{background:linear-gradient(#8bb9d1,#4c839f);border-color:#3e708a}.farm-building-upgrade:disabled{opacity:.55;cursor:default}.farm-building-close{width:28px;height:28px;border:1px solid #c79a4e;border-radius:8px;background:#f7e5bd;color:#704d2b;cursor:pointer}';document.head.appendChild(buildingStyle);
let currentBuildingRoot=null;
buildingCard.querySelector('.farm-building-close').addEventListener('click',()=>buildingCard.classList.remove('visible'));
buildingCard.querySelector('.farm-building-upgrade').addEventListener('click',()=>{if(currentBuildingRoot?.userData?.farmBuilding)upgradeFarmBuilding(currentBuildingRoot.userData.farmBuilding.key)});
buildingCard.querySelector('.farm-building-buy').addEventListener('click',()=>{if(currentBuildingRoot?.userData?.farmBuilding)buyFarmBuilding(currentBuildingRoot.userData.farmBuilding.key)});
buildingCard.querySelector('.farm-building-action').addEventListener('click',()=>{if(currentBuildingRoot?.userData?.farmBuilding)useProductionBuilding(currentBuildingRoot.userData.farmBuilding.key)});
buildingCard.querySelector('.farm-building-sell').addEventListener('click',sellBakeryBread);
function showBuilding(building){const data=building.userData.farmBuilding;if(!data)return;currentBuildingRoot=building;const key=data.key||farmBuildingKey(data.name),def=FARM_BUILDING_DEFS[key],level=farmBuildingLevel(key),owned=farmBuildingOwned(key);buildingCard.querySelector('.farm-building-icon').textContent=data.icon;buildingCard.querySelector('strong').textContent=data.name;buildingCard.querySelector('em').textContent=data.subtitle;buildingCard.querySelector('.farm-building-level').textContent=owned?'المستوى '+level+' / 5':'غير مملوك · السعر '+def.baseCost+' ذهب';let details=owned?'ميزة المبنى: '+def.effect:'اشترِ المبنى لفتح وظيفته الفعلية.';if(key==='mill'&&owned)details+=' · القمح: '+game.cropInventory.wheat+' · الدقيق: '+game.flour;if(key==='bakery'&&owned)details+=' · الدقيق: '+game.flour+' · البيض: '+game.animalGoods.eggs+' · الخبز: '+game.bread;if(key==='dairy'&&owned)details+=' · الحليب: '+game.animalGoods.milk+' · الجبن: '+game.products.cheese;if(key==='oilPress'&&owned)details+=' · القرع: '+game.cropInventory.pumpkin+' · الزيت: '+game.products.pumpkinOil;if(key==='jamKitchen'&&owned)details+=' · الرمان: '+game.pomegranates+' · المربى: '+game.products.jam;buildingCard.querySelector('.farm-building-effect').textContent=details;const buy=buildingCard.querySelector('.farm-building-buy'),action=buildingCard.querySelector('.farm-building-action'),sell=buildingCard.querySelector('.farm-building-sell'),upgrade=buildingCard.querySelector('.farm-building-upgrade');buy.hidden=owned;buy.textContent='شراء مقابل '+def.baseCost+' ذهب';const productionKeys=['mill','bakery','dairy','oilPress','jamKitchen'];action.hidden=!owned||!productionKeys.includes(key);action.textContent=key==='mill'?'طحن 3 قمح ← كيس دقيق':key==='bakery'?'خبز دفعة (2 دقيق + بيضة)':key==='dairy'?'صناعة جبن (2 حليب)':key==='oilPress'?'استخراج زيت (2 قرع)':'إعداد مربى (2 رمان)';const sellData={bakery:{count:game.bread,price:35,label:'رغيف'},dairy:{count:game.products.cheese,price:65,label:'قطعة جبن'},oilPress:{count:game.products.pumpkinOil,price:58,label:'زجاجة زيت'},jamKitchen:{count:game.products.jam,price:48,label:'مرطبان مربى'}}[key];sell.hidden=!owned||!sellData||sellData.count===0;sell.textContent=sellData?'بيع '+sellData.count+' '+sellData.label+' · '+(sellData.count*sellData.price)+' ذهب':'بيع الإنتاج';upgrade.hidden=!owned||productionKeys.includes(key);upgrade.disabled=level>=5;upgrade.textContent=level>=5?'اكتمل التطوير':'ترقية إلى المستوى '+(level+1)+' · '+farmBuildingUpgradeCost(key)+' ذهب';buildingCard.classList.add('visible')}
/* One-click whole-field interaction: the entire square farm is one work area. */
const selectedPlots=new Set(),selectionVisuals=[];
const farmActionPanel=document.createElement('div');
farmActionPanel.className='farm-selection-actions';
farmActionPanel.innerHTML='<div class="farm-selection-heading"><b>الحقل الزراعي الكامل</b><span id="farmSelectionCount">مساحة واحدة</span><button type="button" data-job="cancel" aria-label="إغلاق">×</button></div><div class="farm-selection-crops"><button type="button" data-field-crop="wheat">🌾 قمح</button><button type="button" data-field-crop="carrot">🥕 جزر</button><button type="button" data-field-crop="pumpkin">🎃 قرع</button></div><div class="farm-selection-buttons"><button type="button" data-job="plow">🚜 حرث الحقل</button><button type="button" data-job="plant">🌱 زراعة المحصول</button><button type="button" data-job="water" hidden>💧 سقي الحقل</button><button type="button" data-job="harvest">🌾 حصاد الحقل</button></div><small id="farmSelectionHint">اختر محصولاً واحداً للحقل كله.</small>';
host.appendChild(farmActionPanel);
const farmJobStatus=document.createElement('div');farmJobStatus.className='farm-job-status';farmJobStatus.innerHTML='<b>عمل المزرعة</b><span></span><i><em></em></i>';host.appendChild(farmJobStatus);
controls.mouseButtons.LEFT=THREE.MOUSE.PAN;
const selectionRaycaster=new THREE.Raycaster();
function clearSelectionVisuals(){selectionVisuals.length=0}
function showFarmSelection(){
 farmActionPanel.classList.toggle('visible',selectedPlots.size>0);
 const hasCrop=game.plots.some(p=>p.crop),allTilled=game.plots.every(p=>p.tilled),allRipe=game.plots.every(isRipe);
 const needsWater=game.plots.some(p=>p.crop&&!isRipe(p)&&!p.water);
 farmActionPanel.querySelector('#farmSelectionCount').textContent='قطعة واحدة متصلة · محصول واحد';
 farmActionPanel.querySelector('[data-job="plow"]').hidden=hasCrop||game.plots.every(p=>p.tilled);
 farmActionPanel.querySelector('[data-job="plant"]').hidden=!allTilled||hasCrop;
 farmActionPanel.querySelector('[data-job="water"]').hidden=!needsWater;
 farmActionPanel.querySelector('[data-job="harvest"]').hidden=!allRipe;
 farmActionPanel.querySelectorAll('[data-field-crop]').forEach(b=>{b.classList.toggle('active',b.dataset.fieldCrop===selectedCrop);b.disabled=hasCrop});
 farmActionPanel.querySelector('#farmSelectionHint').textContent=hasCrop?'المحصول الحالي: '+crops[game.fieldCrop||selectedCrop].name+' · اختر السقي لترطيب النباتات قبل الحصاد.':'اختر محصولاً واحداً للحقل كله · الزراعة والحصاد دقيقتان لكل مهمة.';
}
renderer.domElement.addEventListener('pointerup',e=>{
 const gesture=farmPointerGesture?.id===e.pointerId?farmPointerGesture:null;
 if(gesture)farmPointerGesture=null;
 if(e.button!==0||gesture?.moved)return;
 const rect=renderer.domElement.getBoundingClientRect();
 pointer.x=((e.clientX-rect.left)/rect.width)*2-1;
 pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;
 selectionRaycaster.setFromCamera(pointer,camera);
 const buildingHits=selectionRaycaster.intersectObjects(farmBuildings,true);
 if(buildingHits.length){
  let root=buildingHits[0].object;
  while(root.parent&&!root.userData.farmBuilding)root=root.parent;
  if(root.userData.farmBuilding){showBuilding(root);return}
 }
 if(game.cattleFarmOwned){
  const ranchHits=selectionRaycaster.intersectObject(cattleFarm.ranch,true);
  if(ranchHits.length){
   if(cattleActors.some(c=>c.milkReady)){
    const baseCount=cattleActors.filter(c=>c.milkReady).length;
    const count=Math.round(baseCount*(1+Math.max(0,farmBuildingLevel('cattle')-1)*.1));
    cattleActors.forEach(c=>{if(c.milkReady){c.milkReady=false;c.udder.scale.y=.45}});
    game.animalGoods.milk+=count;updateHud();say('جمعت '+count+' وحدات حليب من الحظيرة.');
   }else{
    const hungry=cattleActors.filter(c=>c.fedDay!==game.day);
    let fed=0;
    for(const cow of hungry){if(game.feed>=2){game.feed-=2;cow.fedDay=game.day;fed++}}
    if(fed){updateHud();say('أطعمت '+fed+' أبقار. ستنتج الحليب في اليوم التالي.')}
    else say(hungry.length?'تحتاج إلى وحدتين من العلف لكل بقرة.':'لا يوجد حليب جاهز. أطعم الأبقار وانتظر اليوم التالي.');
   }
   return;
  }
 }
 const hits=selectionRaycaster.intersectObject(fieldHit,false);
 if(hits.length){
  selectedPlots.clear();
  for(let i=0;i<120;i++)selectedPlots.add(i);
  buildingCard.classList.remove('visible');
  showFarmSelection();
 }else if(!e.target.closest?.('.farm-selection-actions')){
  selectedPlots.clear();showFarmSelection();
 }
});
farmActionPanel.addEventListener('click',e=>{
 const cropButton=e.target.closest('[data-field-crop]');
 if(cropButton){if(game.plots.some(p=>p.crop)){say('لا يمكن تغيير المحصول قبل حصاد المحصول الحالي.');return}selectedCrop=cropButton.dataset.fieldCrop;game.activeCrop=selectedCrop;showFarmSelection();save();say('تم اختيار '+crops[selectedCrop].name+' للحقل كله.');return}
 const type=e.target.closest('[data-job]')?.dataset.job;if(type==='cancel'){selectedPlots.clear();showFarmSelection()}else if(type)startFarmJob(type);
});

function setMode(next){mode=next;document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));const labels={hoe:'الحرث: انقر على حوض فارغ أو أزل الأعشاب.',plant:'الزراعة: اختر نوع البذور ثم انقر على حوض محروث.',water:'السقي: اسقِ المحاصيل مرة كل يوم.',harvest:'الحصاد: اجمع المحاصيل الناضجة.',compost:'السماد: حسّن خصوبة التربة.',weed:'الأعشاب: انقر على الحوض لإزالة الأعشاب.'};say(labels[mode]||'اختر حوضاً زراعياً.')}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
document.querySelectorAll('[data-crop]').forEach(b=>b.addEventListener('click',()=>{if(game.plots.some(p=>p.crop)){say('لا يمكن تغيير المحصول قبل حصاد المحصول الحالي.');return}selectedCrop=b.dataset.crop;game.activeCrop=selectedCrop;document.querySelectorAll('[data-crop]').forEach(x=>x.classList.toggle('active',x===b));say('المحصول المختار: '+crops[selectedCrop].name);save()}));
$('#buySeeds').addEventListener('click',()=>{if(game.money<15){say('تحتاج إلى 15 ذهباً لشراء البذور.');return}game.money-=15;game.seeds+=5;updateHud();say('اشتريت 5 بذور جديدة.')});
$('#sellCrops').addEventListener('click',()=>{if(!game.stock){say('المخزن فارغ.');return}const value=game.stockValue||game.stock*8;game.money+=value;game.stock=0;game.stockValue=0;game.cropInventory={wheat:0,carrot:0,pumpkin:0};game.legacyStock=0;updateHud();say('بعت المحصول مقابل '+value+' قطعة ذهبية.')});
document.querySelectorAll('[data-buy-animal]').forEach(b=>b.addEventListener('click',()=>{const type=b.dataset.buyAnimal,def=animalTypes[type];if(game.money<def.cost){say('تحتاج إلى '+def.cost+' قطعة ذهبية لشراء '+def.name+'.');return}game.money-=def.cost;game.animals.push({type,fedToday:false});syncAnimals();updateHud();say('أصبحت '+def.name+' جزءاً من مزرعتك.')}));
$('#buyFeed').addEventListener('click',()=>{if(game.money<20){say('تحتاج إلى 20 ذهباً لشراء العلف.');return}game.money-=20;game.feed+=5;updateHud();say('اشتريت 5 وحدات من العلف.')});
$('#feedAnimals').addEventListener('click',()=>{const hungry=game.animals.filter(a=>!a.fedToday);if(!hungry.length){say(game.animals.length?'حيواناتك أكلت بالفعل اليوم.':'اشترِ حيواناً أولاً.');return}let fed=0;for(const a of hungry){const need=animalTypes[a.type].feed;if(game.feed>=need){game.feed-=need;a.fedToday=true;fed++}}updateHud();say(fed?'أطعمت '+fed+' حيواناً. ستحصل على منتجاتها غداً.':'العلف غير كافٍ لإطعام حيواناتك.')});
$('#sellGoods').addEventListener('click',()=>{const prices={eggs:12,milk:28,wool:20};let total=0,units=0;for(const key of Object.keys(prices)){total+=game.animalGoods[key]*prices[key];units+=game.animalGoods[key];game.animalGoods[key]=0}if(!units){say('لا توجد منتجات حيوانية للبيع.');return}game.money+=total;updateHud();say('بعت '+units+' من المنتجات الحيوانية مقابل '+total+' ذهباً.')});
$('#nextDay').addEventListener('click',()=>{if(!game.cattleFarmOwned&&!game.animals.length&&!game.plots.some(p=>p.crop)){say('ازرع أو اشترِ حيواناً قبل الانتقال إلى يوم جديد.');return}const irrigationWatered=applyTerraIrrigation(game.plots,game.irrigationLevel,isRipe);let grown=0,produced=0,weakened=0,newWeeds=0,fed=game.animals.filter(a=>a.fedToday).length;game.plots.forEach(p=>{if(p.crop&&p.water&&!isRipe(p)){if(p.fertility<30)weakened++;else{p.age=Math.min(crops[p.kind].days,p.age+1);p.fertility=Math.max(0,p.fertility-2);grown++}}p.water=0;if(!p.crop&&p.tilled&&!p.weed&&Math.random()<.075){p.weed=true;newWeeds++}});for(const a of game.animals){if(a.fedToday){const product=animalTypes[a.type].product;const productUnits=1+(a.type==='chicken'?Math.floor(Math.max(0,farmBuildingLevel('coop')-1)/2):0);game.animalGoods[product]=(game.animalGoods[product]||0)+productUnits;a.fedToday=false;produced+=productUnits}}if(fed)game.compost=Math.min(30,game.compost+Math.max(1,Math.ceil(fed/2)));if(game.cattleFarmOwned){
 cattleActors.forEach(cow=>{
  if(cow.fedDay===game.day){cow.milkReady=true;cow.udder.scale.y=1.1}
 });
}game.money+=Math.max(0,farmBuildingLevel('farmhouse')-1)*8;game.day++;if(game.pomegranateOrchardOwned)game.pomegranates+=2+Math.max(0,farmBuildingLevel('orchard')-1);if(game.cattleFarmOwned){cattleActors.forEach(cow=>{if(cow.fedDay!==game.day&&game.feed>=2){game.feed-=2;cow.fedDay=game.day}})}if((game.day-1)%7===0)game.seasonIndex=(game.seasonIndex+1)%4;if(currentWeather().key==='rainy')game.plots.forEach(p=>{if(p.tilled)p.water=1});syncAnimals();refreshPlots();let message='بدأ اليوم '+game.day+'. نمت '+grown+' نبتة وحصلت على '+produced+' منتج حيواني.';if(irrigationWatered)message+=' عمل نظام الري الآلي على سقي '+irrigationWatered+' محصولاً.';if(weakened)message+=' '+weakened+' نبتة توقّف نموها بسبب ضعف التربة.';if(newWeeds)message+=' ظهرت '+newWeeds+' بقعة أعشاب.';say(message)});
$('#saveButton').addEventListener('click',()=>{save();$('#saveStatus').textContent='تم الحفظ الآن ✓';say('تم حفظ تقدم مزرعتك بنجاح.')});
function showUpdateNotice(data){if(!data)return;const status=$('#updateStatus');if(status){status.textContent=data.message||'حالة التحديث';status.hidden=false}}
function applyRuntimeNotice(data){if(!data)return;showUpdateNotice(data);$('#installUpdate').hidden=data.status!=='downloaded'}
function applyFarm3dRuntimeNotice(data){if(!data)return;showUpdateNotice(data)}
if(window.terraDesktop){window.terraDesktop.onUpdateStatus(applyRuntimeNotice);if(window.terraDesktop.onRuntimeUpdateStatus)window.terraDesktop.onRuntimeUpdateStatus(applyFarm3dRuntimeNotice);window.terraDesktop.onContentUpdateStatus(showUpdateNotice);$('#checkUpdates').addEventListener('click',()=>{const button=$('#checkUpdates');button.disabled=true;window.terraDesktop.checkUpdates().finally(()=>{button.disabled=false})});$('#installUpdate').addEventListener('click',()=>window.terraDesktop.installUpdate());window.terraDesktop.getLiveContent().then(data=>{if(data?.crops)for(const [key,value] of Object.entries(data.crops)){if(crops[key]&&Number.isInteger(value.days)&&value.days>0)crops[key].days=value.days;if(crops[key]&&Number.isFinite(value.value))crops[key].value=value.value}refreshPlots()}).catch(()=>{})}else{$('#checkUpdates').addEventListener('click',()=>say('التحديث التلقائي متاح في نسخة سطح المكتب.'))}
/* Compact seasonal weather particles: a single point batch, hidden unless needed. */
const weatherCount=150,weatherPositions=new Float32Array(weatherCount*3),weatherSeeds=[];
for(let i=0;i<weatherCount;i++){const x=Math.sin(i*17.13)*13,z=Math.cos(i*9.71)*11,y=(i%15)*.62;weatherPositions[i*3]=x;weatherPositions[i*3+1]=y;weatherPositions[i*3+2]=z;weatherSeeds.push({x,y,z,phase:i*.71})}
const weatherGeometry=new THREE.BufferGeometry();weatherGeometry.setAttribute('position',new THREE.BufferAttribute(weatherPositions,3));
const weatherPoints=new THREE.Points(weatherGeometry,new THREE.PointsMaterial({color:'#dcecf0',size:.085,transparent:true,opacity:.62,depthWrite:false,sizeAttenuation:true}));
weatherPoints.visible=false;scene.add(weatherPoints);
const seasonalSky=['#b9c9b0','#c8d0b0','#c4b99f','#aebdca'];

syncAnimals();refreshPlots();renderAnimalList();updateHud();
const clock=new THREE.Clock();
const farmerRoute=[
 {x:-12.75,z:6.25,pause:1.1},
 {x:-13.65,z:7.15,pause:.7},
 {x:-15.05,z:7.85,pause:1.8},
 {x:-16.9,z:8.05,pause:.8},
 {x:-18.15,z:7.35,pause:2.2},
 {x:-18.35,z:5.85,pause:.7},
 {x:-17.25,z:4.65,pause:1.4},
 {x:-15.55,z:4.75,pause:.8},
 {x:-14.05,z:5.25,pause:1.6}
];
let farmerRouteIndex=0,farmerPause=0,farmerWalkPhase=0;
const farmerKeys={w:false,a:false,s:false,d:false,shift:false};
let farmerManualControl=false,farmerJumpVelocity=0,farmerJumpHeight=0;
const farmerVelocity=new THREE.Vector3(),cameraTarget=new THREE.Vector3();
const farmerBlocked=[
 {minX:37.2,maxX:42.1,minZ:-8.5,maxZ:-4.75},
 {minX:64.35,maxX:74.25,minZ:-10.55,maxZ:-3.45},
 {minX:-7.85,maxX:7.85,minZ:-6.55,maxZ:8.05},
 {minX:-29.2,maxX:-24.8,minZ:.55,maxZ:5.05},
 {minX:20.65,maxX:23.35,minZ:-14.5,maxZ:-11.15},
 {minX:19.8,maxX:24.2,minZ:-11.4,maxZ:-6.65}
];
const farmerCanStand=(x,z)=>{
 if(x< -ISLAND_HALF_WIDTH||x>ISLAND_HALF_WIDTH||z< -ISLAND_HALF_DEPTH||z>ISLAND_HALF_DEPTH)return false;
 return !farmerBlocked.some(r=>x>r.minX&&x<r.maxX&&z>r.minZ&&z<r.maxZ);
};
const farmerHint=document.createElement('div');
farmerHint.style.cssText='position:absolute;left:14px;bottom:14px;z-index:8;padding:9px 12px;border:1px solid rgba(255,255,255,.22);border-radius:12px;background:rgba(24,34,25,.78);color:#fff;font:12px/1.7 system-ui,sans-serif;direction:rtl;pointer-events:none;backdrop-filter:blur(6px);box-shadow:0 4px 18px #0003';
farmerHint.innerHTML='<b style="color:#f2d99b">التحكم بالمزارع والكاميرا</b><br>W A S D · حركة &nbsp; | &nbsp; Shift · جري<br>Space · قفز &nbsp; | &nbsp; E · تفاعل<br>اضغط على الحقل لاختياره كاملاً · C لإعادة التمركز';
if(getComputedStyle(host).position==='static')host.style.position='relative';
host.appendChild(farmerHint);
/* Camera tools: fit the complete enlarged island and orbit around its center. */
const cameraTools=document.createElement('div');
cameraTools.style.cssText='position:absolute;right:14px;top:14px;z-index:9;display:flex;flex-wrap:wrap;gap:7px;max-width:min(94%,420px);direction:rtl;pointer-events:auto';
cameraTools.innerHTML='<button type="button" data-cam="fit" title="إظهار كامل الجزيرة">عرض الجزيرة كاملة</button><button type="button" data-cam="left" title="تدوير المنظور لليسار">↶ تدوير</button><button type="button" data-cam="right" title="تدوير المنظور لليمين">تدوير ↷</button>';
cameraTools.querySelectorAll('button').forEach(button=>{button.style.cssText='border:1px solid rgba(255,255,255,.32);border-radius:10px;padding:8px 11px;background:rgba(28,43,29,.88);color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer;box-shadow:0 3px 12px #0003';button.addEventListener('mouseenter',()=>button.style.background='rgba(74,100,58,.96)');button.addEventListener('mouseleave',()=>button.style.background='rgba(28,43,29,.88)')});
host.appendChild(cameraTools);
function fitWholeIsland(){
 const target=new THREE.Vector3(0,0,0);
 const direction=camera.position.clone().sub(controls.target).normalize();
 controls.target.copy(target);
 camera.position.copy(target).addScaledVector(direction,300);
 camera.lookAt(target);camera.updateMatrixWorld(true);
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const x of [-ISLAND_HALF_WIDTH-12,ISLAND_HALF_WIDTH+12])for(const z of [-ISLAND_HALF_DEPTH-12,ISLAND_HALF_DEPTH+12])for(const y of [-4,24]){
  const point=new THREE.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse);
  minX=Math.min(minX,point.x);maxX=Math.max(maxX,point.x);
  minY=Math.min(minY,point.y);maxY=Math.max(maxY,point.y);
 }
 const projectedWidth=maxX-minX,projectedHeight=maxY-minY;
 const availableWidth=camera.right-camera.left,availableHeight=camera.top-camera.bottom;
 const safeZoom=Math.min(availableWidth/projectedWidth,availableHeight/projectedHeight)*.90;
 camera.zoom=THREE.MathUtils.clamp(safeZoom,.0001,2.4);
 camera.updateProjectionMatrix();
 cameraFollowEnabled=false;cameraFitOnResize=false;controls.update();persistFarmCamera();
}
function rotateFarmView(direction){controls.rotateLeft(direction*Math.PI/10);controls.update();cameraFollowEnabled=false;cameraFitOnResize=false}
cameraTools.addEventListener('click',event=>{
 const action=event.target.closest('button')?.dataset.cam;
 if(action==='fit'){fitWholeIsland();say('تم إظهار الجزيرة كاملة.')}
 else if(action==='left'){rotateFarmView(1);say('تم تدوير المنظور لليسار.')}
 else if(action==='right'){rotateFarmView(-1);say('تم تدوير المنظور لليمين.')}
});
// First-launch framing runs after ResizeObserver has measured the actual viewport.
const farmerKeyName=e=>({ArrowUp:'w',ArrowLeft:'a',ArrowDown:'s',ArrowRight:'d',' ':'space'}[e.key]||e.key.toLowerCase());
function recenterFarmCamera(){const next=new THREE.Vector3(farmerActor.group.position.x,.45,farmerActor.group.position.z),shift=next.clone().sub(controls.target);camera.position.add(shift);controls.target.copy(next);cameraFollowEnabled=false;cameraFitOnResize=false;controls.update()}
window.addEventListener('keydown',e=>{
 const tag=e.target?.tagName?.toLowerCase();
 if(tag==='input'||tag==='textarea'||e.target?.isContentEditable)return;
 const key=farmerKeyName(e);
 if(key==='c'){e.preventDefault();recenterFarmCamera();say('تمت إعادة توسيط الكاميرا على المزارع.');return}
 if(key==='f'){e.preventDefault();fitWholeIsland();say('تم إظهار الجزيرة كاملة.');return}
 if(key==='q'||key==='r'){e.preventDefault();rotateFarmView(key==='q'?1:-1);return}
 if(['w','a','s','d','shift','space','e'].includes(key)){
  if(key!=='e')e.preventDefault();
  if(!e.repeat&&key==='e')farmerInteract();
  if(!e.repeat&&key==='space'&&farmerJumpHeight<=.01)farmerJumpVelocity=4.4;
  if(key in farmerKeys){farmerKeys[key]=true;farmerManualControl=true;farmerPause=0}
 }
});
window.addEventListener('keyup',e=>{
 const key=farmerKeyName(e);
 if(key in farmerKeys)farmerKeys[key]=false;
});
window.addEventListener('blur',()=>Object.keys(farmerKeys).forEach(k=>farmerKeys[k]=false));
function farmerInteract(){
 const pos=farmerActor.group.position;
 if(!game.cattleFarmOwned&&Math.hypot(pos.x-cattleFarmPurchasePoint.x,pos.z-cattleFarmPurchasePoint.z)<3.8){
  if(game.money<CATTLE_FARM_COST){say('حضيرة الأبقار للبيع مقابل 650 ذهباً. تحتاج إلى '+(CATTLE_FARM_COST-game.money)+' ذهب إضافي.');return}
  game.money-=CATTLE_FARM_COST;game.cattleFarmOwned=true;game.buildingLevels.cattle=Math.max(1,farmBuildingLevel('cattle'));
  cattleFarm.ranch.visible=true;cattleFarm.sale.visible=false;
  save();updateHud();say('مبروك! أصبحت حضيرة الأبقار ملكك. الحظيرة والمعدات والأبقار أصبحت جاهزة.');return;
 }
 if(!game.pomegranateOrchardOwned&&Math.hypot(pos.x-pomegranatePurchasePoint.x,pos.z-pomegranatePurchasePoint.z)<3.8){
  if(game.money<POMEGRANATE_ORCHARD_COST){say('بستان الرمان للبيع مقابل 450 ذهباً. تحتاج إلى '+(POMEGRANATE_ORCHARD_COST-game.money)+' ذهب إضافي.');return}
  game.money-=POMEGRANATE_ORCHARD_COST;game.pomegranateOrchardOwned=true;game.buildingLevels.orchard=Math.max(1,farmBuildingLevel('orchard'));
  pomegranateOrchard.estate.visible=true;pomegranateOrchard.sale.visible=false;
  save();updateHud();say('مبروك! أصبح بستان الرمان ملكك. فُتح السياج والكوخ والمعدات جاهزة للعمل.');return;
 }
 let nearestPlot=-1,plotDistance=2.05;
 const worldPos=new THREE.Vector3();
 for(let i=0;i<plotViews.length;i++){
  plotViews[i].group.getWorldPosition(worldPos);
  const d=Math.hypot(worldPos.x-pos.x,worldPos.z-pos.z);
  if(d<plotDistance){plotDistance=d;nearestPlot=i}
 }
 let nearestAnimal=null,animalDistance=2.05;
 for(const animal of actors){
  const d=Math.hypot(animal.group.position.x-pos.x,animal.group.position.z-pos.z);
  if(d<animalDistance){animalDistance=d;nearestAnimal=animal}
 }
 if(nearestAnimal&&animalDistance<plotDistance){
  const record=game.animals[actors.indexOf(nearestAnimal)];
  if(record&&!record.fedToday&&game.feed>=animalTypes[record.type].feed){
   game.feed-=animalTypes[record.type].feed;record.fedToday=true;updateHud();
   say('أطعمت '+animalTypes[record.type].name+' بنجاح.');
  }else if(record?.fedToday)say('هذا الحيوان تناول طعامه اليوم.');
  else say('لا يوجد علف كافٍ. اشترِ العلف من لوحة المزرعة.');
  return;
 }
 if(nearestPlot>=0){selectedPlots.clear();selectedPlots.add(nearestPlot);showFarmSelection();return}
 say('اقترب من حوض زراعي أو حيوان للتفاعل معه.');
}
let lastRenderTime=0;const FRAME_INTERVAL=1000/60;
function animate(now=0){requestAnimationFrame(animate);if(now-lastRenderTime<FRAME_INTERVAL)return;lastRenderTime=now;const delta=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;
 const inputX=(farmerKeys.d?1:0)-(farmerKeys.a?1:0),inputZ=(farmerKeys.s?1:0)-(farmerKeys.w?1:0);
 let moving=Math.hypot(inputX,inputZ)>0;
 if(moving)farmerManualControl=true;
 if(!farmerManualControl){
  const target=farmerRoute[farmerRouteIndex],fx=target.x-farmerActor.group.position.x,fz=target.z-farmerActor.group.position.z,distance=Math.hypot(fx,fz);
  if(farmerPause>0)farmerPause=Math.max(0,farmerPause-delta);
  else if(distance<=.12){farmerRouteIndex=(farmerRouteIndex+1)%farmerRoute.length;farmerPause=target.pause||.8}
  else{
   const step=Math.min(distance,.92*delta);
   farmerActor.group.position.x+=fx/distance*step;farmerActor.group.position.z+=fz/distance*step;
   farmerActor.group.rotation.y=Math.atan2(fx,fz);farmerWalkPhase+=delta*7.2;
  }
  moving=farmerPause<=0&&distance>.12;
 }else{
  const length=Math.hypot(inputX,inputZ)||1,run=farmerKeys.shift?6.2:3.65;
  const desiredX=inputX/length*run,desiredZ=inputZ/length*run;
  farmerVelocity.x+=(desiredX-farmerVelocity.x)*Math.min(1,delta*12);
  farmerVelocity.z+=(desiredZ-farmerVelocity.z)*Math.min(1,delta*12);
  if(!moving){farmerVelocity.multiplyScalar(Math.max(0,1-delta*10))}
  const nextX=farmerActor.group.position.x+farmerVelocity.x*delta;
  const nextZ=farmerActor.group.position.z+farmerVelocity.z*delta;
  if(farmerCanStand(nextX,farmerActor.group.position.z))farmerActor.group.position.x=nextX;else farmerVelocity.x=0;
  if(farmerCanStand(farmerActor.group.position.x,nextZ))farmerActor.group.position.z=nextZ;else farmerVelocity.z=0;
  const actualSpeed=Math.hypot(farmerVelocity.x,farmerVelocity.z);
  moving=actualSpeed>.22;
  if(moving){farmerActor.group.rotation.y=Math.atan2(farmerVelocity.x,farmerVelocity.z);farmerWalkPhase+=delta*(farmerKeys.shift?12:8.4)}
 }
 if(farmerJumpHeight>0||farmerJumpVelocity>0){
  farmerJumpVelocity-=12*delta;farmerJumpHeight=Math.max(0,farmerJumpHeight+farmerJumpVelocity*delta);
  if(farmerJumpHeight===0)farmerJumpVelocity=0;
 }
 const bob=moving?Math.abs(Math.sin(farmerWalkPhase*2))*.025:Math.sin(t*1.8)*.012;
 farmerActor.root.position.y=.018+bob+farmerJumpHeight;
 farmerActor.head.rotation.z=moving?Math.sin(farmerWalkPhase)*.035:Math.sin(t*.8)*.025;
 farmerActor.head.rotation.x=farmerPause>0?Math.sin(t*1.7)*.045:0;
 farmerActor.legs.forEach(l=>{l.pivot.rotation.x=moving?Math.sin(farmerWalkPhase+(l.side>0?Math.PI:0))*(farmerKeys.shift? .62:.48):0});
 farmerActor.arms.forEach(a=>{
  a.pivot.rotation.x=moving?Math.sin(farmerWalkPhase+(a.side<0?Math.PI:0))*(farmerKeys.shift?.42:.34):Math.sin(t*1.15+a.side)*.035;
  a.pivot.rotation.z=moving?a.side*(.08+Math.sin(farmerWalkPhase+(a.side>0?Math.PI:0))*.12):a.side*(.045+Math.sin(t*.9+a.side)*.018);
  if(farmerPause>0&&a.side<0&&!farmerManualControl)a.pivot.rotation.z=-.24+Math.sin(t*2)*.035;
 });
 const oldTarget=controls.target.clone();cameraTarget.set(farmerActor.group.position.x,.45,farmerActor.group.position.z);
 updateFarmJob(delta,t);
 if(cameraFollowEnabled){controls.target.lerp(cameraTarget,Math.min(1,delta*3.8));camera.position.add(controls.target.clone().sub(oldTarget));}bladeMesh.rotation.z=Math.sin(t*.55)*.018;flowerMesh.rotation.y=Math.sin(t*.22)*.025;butterflies.forEach((b,i)=>{const p=t*.42+b.phase;b.group.position.set(b.centerX+Math.sin(p)*1.15,.72+Math.sin(t*2.4+b.phase)*.18,b.centerZ+Math.cos(p*.83)*.78);b.group.rotation.y=-p*.65;b.group.rotation.z=Math.sin(p*1.6)*.12;const flap=Math.sin(t*13+b.phase)*.72;b.wings.forEach(w=>{w.mesh.rotation.z=w.side*flap})});birds.forEach((b)=>{const p=t*.16+b.phase;b.group.position.set(b.centerX+Math.sin(p)*15,5.2+Math.sin(p*2.1)*.48,b.centerZ+Math.cos(p*.82)*10);b.group.rotation.y=Math.atan2(Math.cos(p)*15,-Math.sin(p*.82)*8.2);const flap=Math.sin(t*9+b.phase)*.58;b.wings.forEach(w=>{w.mesh.rotation.z=w.side*flap})});cropViews.forEach((crop,i)=>{if(crop)crop.rotation.z=Math.sin(t*1.45+i*.63)*.025});pondPlants.forEach(p=>{p.group.rotation.z=Math.sin(t*1.15+p.phase)*.055});pondRipples.forEach((ring,i)=>{const pulse=(t*.22+i/3)%1;ring.scale.setScalar(.65+pulse*1.5);ring.material.opacity=.32*(1-pulse)});moteBase.forEach((m,i)=>{motePositions[i*3]=m.x+Math.sin(t*.32+m.phase)*.16;motePositions[i*3+1]=.8+((m.y-.8+t*.12+i*.037)%3.1);motePositions[i*3+2]=m.z+Math.cos(t*.27+m.phase)*.13});moteGeometry.attributes.position.needsUpdate=true;sun.position.x=-12+Math.sin(t*.035)*2.5;sun.intensity=(game.seasonIndex===3?1.72:2.05)+Math.sin(t*.09)*.16;
 const weather=currentWeather(),isRain=weather.key==='rainy',isWind=weather.key==='windy',isSnow=game.seasonIndex===3;
 weatherPoints.visible=isRain||isSnow;
 weatherPoints.material.color.set(isSnow?'#f4f7ff':'#c7e4ef');
 weatherPoints.material.size=isSnow?.105:.065;
 weatherPoints.material.opacity=isSnow?.78:.52;
 weatherSeeds.forEach((p,i)=>{const fall=isSnow?.28:.95;weatherPositions[i*3]=p.x+Math.sin(t*.55+p.phase)*(isWind?.65:.16);weatherPositions[i*3+1]=.15+(((p.y-t*fall-i*.037+120)%12+12)%12);weatherPositions[i*3+2]=p.z+Math.cos(t*.4+p.phase)*(isWind?.55:.12)});
 weatherGeometry.attributes.position.needsUpdate=true;
 scene.background.set(isRain?'#9eafb0':seasonalSky[game.seasonIndex]);scene.fog.color.copy(scene.background);
 cattleActors.forEach((cow,i)=>{
  // Each activity has a physical destination; timers start only after arrival.
  const grazingSites=[[59.1,-7.4],[62.1,13.8],[73.5,11.4]];
  const restingSites=[[60,10.7],[63.5,11.2],[69.5,10.4],[66.5,12.8]];
  const p=cow.group.position;
  const chooseDestination=()=>{
   const sites=cow.activity==='graze'?grazingSites:cow.activity==='drink'?[[71.9,8.65]]:restingSites;
   const site=sites[(i+Math.floor(t/45))%sites.length];
   cow.targetX=site[0]+(cow.activity==='drink'?(i-1.5)*.32:0);
   cow.targetZ=site[1]+(cow.activity==='drink'?(i%2)*.65:0);
   cow.state='travel';
  };
  if(!Number.isFinite(cow.targetX)||cow.stateTimer===0&&cow.state==='travel'&&cow.targetX===cow.homeX&&cow.targetZ===cow.homeZ)chooseDestination();
  const farmer=farmerActor.group.position;
  const farmerDistance=Math.hypot(farmer.x-p.x,farmer.z-p.z);
  if(cow.state==='travel'){
   // Route around the barn rather than cutting through its walls.
   const crossing=(p.z<0&&cow.targetZ>2)||(p.z>2&&cow.targetZ<0);
   const wx=crossing&&p.x>61?60:cow.targetX;
   const wz=crossing&&p.x>61?6:cow.targetZ;
   const dx=wx-p.x,dz=wz-p.z,dist=Math.hypot(dx,dz);
   if(dist<.18&&wx===cow.targetX&&wz===cow.targetZ){
    cow.state=cow.activity;cow.stateTimer=cow.activity==='rest'?12+i*2:cow.activity==='drink'?7:9;
   }
  }
  let stride=0,walking=cow.state==='travel',grazing=cow.state==='graze',drinking=cow.state==='drink',resting=cow.state==='rest';
  if(walking){
   const crossing=(p.z<0&&cow.targetZ>2)||(p.z>2&&cow.targetZ<0);
   const wx=crossing&&p.x>61?60:cow.targetX,wz=crossing&&p.x>61?6:cow.targetZ;
   const dx=wx-p.x,dz=wz-p.z,dist=Math.hypot(dx,dz);
   if(dist>.001){
    const step=Math.min(dist,cow.speed*1.55*delta);
    p.x+=dx/dist*step;p.z+=dz/dist*step;
    const desired=Math.atan2(dx,dz);
    cow.group.rotation.y+=Math.atan2(Math.sin(desired-cow.group.rotation.y),Math.cos(desired-cow.group.rotation.y))*Math.min(1,delta*3.5);
    stride=Math.sin(t*4.6+cow.phase);
   }
  }else{
   cow.stateTimer-=delta;
   if(cow.stateTimer<=0){
    cow.activity=cow.activity==='graze'?'drink':cow.activity==='drink'?'rest':'graze';
    chooseDestination();
   }
   if(drinking){
    const desired=Math.atan2(72-p.x,7.6-p.z);
    cow.group.rotation.y+=Math.atan2(Math.sin(desired-cow.group.rotation.y),Math.cos(desired-cow.group.rotation.y))*Math.min(1,delta*2);
   }
  }
  for(const other of cattleActors){
   if(other===cow)continue;
   const sx=p.x-other.group.position.x,sz=p.z-other.group.position.z,dist=Math.hypot(sx,sz);
   if(dist>0&&dist<1.12&&walking){
    const push=Math.min(.025,(1.12-dist)*delta);
    p.x=THREE.MathUtils.clamp(p.x+sx/dist*push,56.3,74.5);
    p.z=THREE.MathUtils.clamp(p.z+sz/dist*push,-10.1,14.7);
   }
  }
  cow.restBlend+=((resting?1:0)-cow.restBlend)*Math.min(1,delta*2.2);
  const gait=Math.sin(t*4.6+cow.phase),idleShift=Math.sin(t*.72+cow.phase)*.012;
  cow.weightShift+=((walking?0:Math.sin(t*.58+cow.phase)*.035)-cow.weightShift)*Math.min(1,delta*1.8);
  p.y=.012+(walking?Math.abs(gait)*.014:Math.abs(idleShift)*.25)-cow.restBlend*.28;
  cow.group.rotation.z=walking?Math.sin(t*2.3+cow.phase)*.014:idleShift*.45;
  cow.group.rotation.x=walking?Math.sin(t*4.6+cow.phase+Math.PI/2)*.009:Math.sin(t*.66+cow.phase)*.006;
  cow.group.rotation.y+=Math.sin(t*.45+cow.phase)*.0007;
  const look=farmerDistance<3.5&&!walking&&!drinking&&!grazing;
  const headTarget=grazing?.62:drinking?.72:resting?.2:0;
  const grazingNod=grazing?Math.sin(t*2.8+cow.phase)*.055:0;
  cow.head.rotation.x+=(headTarget+grazingNod+Math.sin(t*1.35+cow.phase)*.018-cow.head.rotation.x)*Math.min(1,delta*(walking?5:3.2));
  const lookYaw=look?Math.atan2(farmer.x-p.x,farmer.z-p.z)-cow.group.rotation.y:0;
  cow.head.rotation.y=Math.atan2(Math.sin(lookYaw),Math.cos(lookYaw))*.35;
  cow.head.rotation.z=Math.sin(t*.72+cow.phase)*.04;
  cow.jaw.rotation.x=grazing?(.035+Math.max(0,Math.sin(t*5.1+cow.phase))*.19):drinking?Math.sin(t*2.8+cow.phase)*.045:Math.sin(t*.85+cow.phase)*.014;
  cow.neck.rotation.x=grazing?Math.sin(t*2.8+cow.phase)*.025:drinking?.035:Math.sin(t*.8+cow.phase)*.008;
  cow.ears.forEach(ear=>{ear.pivot.rotation.z=ear.side*(.05+Math.sin(t*1.7+cow.phase+ear.side)*.08+(Math.sin(t*5.3+cow.phase*2)>.94?.12:0))});
  // Blink is a short timed pulse; the old timer left the eyelids closed indefinitely.
  cow.blink=Math.max(0,cow.blink-delta);
  cow.blinkAt-=delta;
  if(cow.blinkAt<=0&&cow.blink<=0){cow.blink=.16;cow.blinkAt=3.4+(i%3)*1.35}
  const eyeScale=cow.blink>0?.12:1;
  cow.eyes.forEach(eye=>{eye.scale.y=eyeScale});
  cow.udder.rotation.z=walking?Math.sin(t*4.6+cow.phase)*.035:Math.sin(t*.9+cow.phase)*.012;
  cow.udder.scale.y=(cow.milkReady?1.1:.74)+Math.sin(t*1.35+cow.phase)*.009;
  cow.teats.forEach((teat,j)=>{teat.rotation.x=Math.sin(t*1.7+cow.phase+j*1.4)*.025+(walking?Math.sin(t*4.6+cow.phase)*.022:0);teat.rotation.z=Math.sin(t*1.25+cow.phase+j)*.018});
  cow.nostrils.forEach((nostril,j)=>{const breath=1+Math.sin(t*1.8+cow.phase+j*.45)*.045;nostril.scale.x=breath;nostril.scale.y=.72*breath});
  cow.tail.rotation.x=-.12+Math.sin(t*2.1+cow.phase)*.38;
  cow.tail.rotation.z=Math.sin(t*1.55+cow.phase)*.18;
  cow.tailTip.rotation.x=Math.sin(t*2.1+cow.phase-.65)*.22;
  cow.tailTip.rotation.z=Math.sin(t*1.55+cow.phase-.7)*.24;
  const breath=Math.sin(t*1.25+cow.phase);
  cow.body.scale.y=.66+breath*.012;
  cow.body.scale.x=1.16+breath*.006;
  cow.shoulder.scale.y=.7+breath*.008;
  cow.rump.scale.y=.7+breath*.007;
  cow.bell.rotation.z=walking?Math.sin(t*4.6+cow.phase)*.075:Math.sin(t*1.2+cow.phase)*.025;
  cow.legs.forEach((leg,j)=>{
   const oldHip=leg.hip.rotation.x,oldKnee=leg.knee.rotation.x,oldHoof=leg.hoof.rotation.x;
   const offset=leg.phase;
   if(resting){
    leg.hip.rotation.x=leg.front?-.75:.85;
    leg.knee.rotation.x=leg.front?1.35:-1.3;
   }else if(walking){
    const legSwing=Math.sin(t*4.6+cow.phase+offset);
    leg.hip.rotation.x=legSwing*.24;
    leg.knee.rotation.x=Math.max(0,-legSwing)*.34;
    leg.hoof.rotation.x=Math.max(0,-legSwing)*-.11;
   }else{
    leg.hip.rotation.x=Math.sin(t*.8+cow.phase+j)*.025;
    leg.knee.rotation.x=.015+Math.max(0,Math.sin(t*.9+cow.phase+j*1.7))*.035;
    leg.hoof.rotation.x=0;
   }
   leg.hip.rotation.x=oldHip+(leg.hip.rotation.x-oldHip)*Math.min(1,delta*5);
   leg.knee.rotation.x=oldKnee+(leg.knee.rotation.x-oldKnee)*Math.min(1,delta*5);
   leg.hoof.rotation.x=oldHoof+(leg.hoof.rotation.x-oldHoof)*Math.min(1,delta*6);
  });
 });
 actors.forEach((a,i)=>{
   if(a.type==='chicken'){
    const p=a.group.position,farmer=farmerActor.group.position,dxFarmer=p.x-farmer.x,dzFarmer=p.z-farmer.z,farmerDistance=Math.hypot(dxFarmer,dzFarmer);
    a.stateTimer-=delta;
    if(game.feed>0&&farmerDistance<6.5){
     if(farmerDistance>1.15){a.state='follow';a.targetX=THREE.MathUtils.clamp(farmer.x+Math.sin(a.phase)*.72,20.35,23.65);a.targetZ=THREE.MathUtils.clamp(farmer.z+Math.cos(a.phase)*.72,-10.8,-7.0)}
     else a.state='peck';
    }else if(farmerDistance<3.6){
     a.state='flee';a.targetX=THREE.MathUtils.clamp(p.x+(dxFarmer/(farmerDistance||1))*2.7,20.35,23.65);a.targetZ=THREE.MathUtils.clamp(p.z+(dzFarmer/(farmerDistance||1))*2.7,-10.8,-7.0);a.stateTimer=.65;
    }else if(a.stateTimer<=0){
     const choice=Math.random();
     if(choice<.53){a.state='walk';a.targetX=THREE.MathUtils.clamp(20.45+Math.random()*3.1,20.35,23.65);a.targetZ=THREE.MathUtils.clamp(-10.8+Math.random()*3.5,-10.8,-7.0);a.stateTimer=2.2+Math.random()*2.8}
     else if(choice<.9){a.state='peck';a.stateTimer=1.1+Math.random()*2.2}
     else{a.state='idle';a.stateTimer=.8+Math.random()*1.8}
    }
    let stride=0;
    if(['walk','flee','follow'].includes(a.state)){
     const dx=a.targetX-p.x,dz=a.targetZ-p.z,distance=Math.hypot(dx,dz);
     if(distance>.12){const speed=a.state==='flee'?2.25:a.state==='follow'?1.25:.62,step=Math.min(distance,speed*delta);p.x=THREE.MathUtils.clamp(p.x+dx/distance*step,20.35,23.65);p.z=THREE.MathUtils.clamp(p.z+dz/distance*step,-10.8,-7.0);const desired=Math.atan2(dx,dz);a.group.rotation.y+=Math.atan2(Math.sin(desired-a.group.rotation.y),Math.cos(desired-a.group.rotation.y))*Math.min(1,delta*7);stride=Math.sin(t*speed*7+a.phase)}
     else{a.state='peck';a.stateTimer=.8+Math.random()*1.2}
    }
    a.group.position.y=.12+Math.abs(stride)*.018;
    for(const other of actors){if(other===a||other.type!=='chicken')continue;const sx=p.x-other.group.position.x,sz=p.z-other.group.position.z,sd=Math.hypot(sx,sz);if(sd>0&&sd<.58){const push=(.58-sd)*delta*1.8;p.x=THREE.MathUtils.clamp(p.x+sx/sd*push,20.35,23.65);p.z=THREE.MathUtils.clamp(p.z+sz/sd*push,-10.8,-7.0)}}
    if(a.head){const peck=a.state==='peck'?Math.max(0,Math.sin(t*8+a.phase))*.48:0;a.head.rotation.x=peck;a.head.rotation.z=Math.sin(t*1.6+a.phase)*.035}
    if(a.tail)a.tail.rotation.z=Math.sin(t*2.2+a.phase)*.12;
    a.legs.forEach((leg,j)=>{leg.rotation.x=stride*Math.sin(t*7+a.phase+j*Math.PI)*.32+Math.sin(t*1.8+a.phase+j)*.018});
    a.wings?.forEach((wing,j)=>{wing.rotation.x=Math.sin(t*2.1+a.phase+j)*.035+(a.state==='flee'?Math.sin(t*12+a.phase)*.08:0)});
    return;
   }
   const phase=t*a.walkSpeed+a.phase,px=Math.sin(phase)*a.roamX,pz=Math.cos(phase*.72)*a.roamZ,dx=Math.cos(phase)*a.roamX*a.walkSpeed,dz=-Math.sin(phase*.72)*.72*a.roamZ*a.walkSpeed;a.group.position.x=a.baseX+px;a.group.position.z=a.baseZ+pz;a.group.position.y=.12+Math.abs(Math.sin(phase*2.1))*.025;a.group.rotation.y=Math.atan2(dx,dz);if(a.head)a.head.rotation.z=Math.sin(t*1.15+a.phase)*.055;if(a.tail)a.tail.rotation.z=Math.sin(t*1.8+a.phase)*.16;a.legs?.forEach((leg,j)=>{leg.rotation.x=Math.sin(phase*2.3+a.phase+(j%2)*Math.PI)*.22});
  });
 controls.update();
 renderer.render(scene,camera);
}
animate();
window.__terraFarm3dReady=true;
const resize=new ResizeObserver(()=>{const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight),aspect=w/h,frustum=17;renderer.setPixelRatio(adaptiveRenderScale);renderer.setSize(w,h,false);camera.left=-frustum*aspect/1.35;camera.right=frustum*aspect/1.35;camera.top=frustum/1.35;camera.bottom=-frustum/1.35;camera.updateProjectionMatrix();if(initialIslandFitPending){fitWholeIsland();initialIslandFitPending=false}else if(cameraFitOnResize)fitWholeIsland()});resize.observe(host);
window.addEventListener('beforeunload',()=>{save();persistFarmCamera()});window.addEventListener('pagehide',persistFarmCamera);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')persistFarmCamera()});setInterval(save,15000);


/* Terra Verde story missions — isolated, save-compatible phase-one system. */
function advanceTerraStoryMission(state, action) {
  const tasks = ['plow', 'plant', 'water', 'harvest', 'sell'];
  const rewards = [25, 35, 40, 55, 75];
  const step = Number.isInteger(state && state.step) ? Math.max(0, Math.min(5, state.step)) : 0;
  if (step >= 5 || !action || action.type !== tasks[step]) return { state: { version: 1, step: step }, reward: 0, advanced: false };
  return { state: { version: 1, step: step + 1 }, reward: rewards[step], advanced: true };
}
(function installTerraStoryMissions() {
  if (window.__terraStoryMissionsInstalled || !host || !game) return;
  window.__terraStoryMissionsInstalled = true;
  const taskData = [
    { title: 'تهيئة الأرض', description: 'ابدأ أول عقد زراعي مع العم يونس. أرسل الجرار لحرث الحقل كاملاً.', dialogue: 'يا بطل، الأرض الطيبة تبدأ بحراثة متقنة. جهّز الحقل وسأرشدك للخطوة التالية.', reward: 25 },
    { title: 'أول بذرة', description: 'اختر محصولك وازرعه في الحقل بعد انتهاء الحراثة.', dialogue: 'ممتاز! الآن اختر ما تريد زراعته. كل موسم ناجح يبدأ ببذرة.', reward: 35 },
    { title: 'سقيا الحياة', description: 'اسقِ المحصول حتى يحصل على الماء اللازم للنمو.', dialogue: 'النبات يحتاج إلى عنايتك. لا تنسَ الماء، فهو سر الحصاد الجيد.', reward: 40 },
    { title: 'موعد الحصاد', description: 'انتظر حتى ينضج المحصول بالكامل، ثم أرسل العمال للحصاد.', dialogue: 'اقتربنا! راقب نمو النباتات، وعندما تنضج اجمع المحصول بعناية.', reward: 55 },
    { title: 'أول صفقة', description: 'افتح المخزن وبع المحصول الذي جمعته لتحصل على مكافأتك.', dialogue: 'هذا هو العمل التجاري الحقيقي! بع إنتاجك وسنبدأ مغامرة أكبر.', reward: 75 }
  ];
  function inferInitialStep() {
    let step = game.plots.length && game.plots.every(function (p) { return p.tilled; }) ? 1 : 0;
    const planted = game.plots.filter(function (p) { return p.crop; });
    if (planted.length) {
      const ready = planted.every(isRipe);
      const watered = planted.every(function (p) { return p.water || isRipe(p); });
      step = ready || watered ? 3 : 2;
    }
    if (game.stock > 0) step = 4;
    return step;
  }
  const previous = game.storyMissionState;
  let storyState = previous && previous.version === 1 && Number.isInteger(previous.step) && previous.step >= 0 && previous.step <= 5
    ? { version: 1, step: previous.step }
    : { version: 1, step: inferInitialStep() };
  game.storyMissionState = storyState;
  const style = document.createElement('style');
  style.id = 'terra-story-missions-style';
  style.textContent = '.terra-mission-button{position:absolute;z-index:24;top:14px;left:14px;border:2px solid #e9ca7c;border-radius:13px;padding:10px 14px;background:linear-gradient(#fff1bd,#e5bd63);color:#62451f;font:800 12px Tahoma,sans-serif;box-shadow:0 3px 0 #76552f;cursor:pointer;pointer-events:auto}.terra-mission-button:focus-visible,.terra-mission-panel button:focus-visible{outline:3px solid #fff;outline-offset:3px}.terra-mission-panel{position:absolute;z-index:25;top:60px;left:14px;width:min(330px,calc(100% - 28px));padding:15px;border:2px solid #e6c579;border-radius:18px;background:linear-gradient(155deg,#fff6d9,#f0dfb5);color:#59452b;box-shadow:0 12px 38px #17241488;direction:rtl;text-align:right;pointer-events:auto;font-family:Tahoma,Arial,sans-serif}.terra-mission-panel[hidden]{display:none}.terra-mission-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}.terra-mission-head strong{font-size:14px;color:#4d7838}.terra-mission-close{width:30px;height:30px;border:1px solid #c8a66a;border-radius:9px;background:#fff1cf;color:#70512c;font-size:19px;cursor:pointer}.terra-mission-guide{display:flex;gap:10px;align-items:center;padding:10px;border-radius:12px;background:#e7d5a8}.terra-mission-avatar{display:grid;place-items:center;flex:0 0 43px;width:43px;height:43px;border-radius:50%;background:#fff2c8;font-size:25px}.terra-mission-guide b{display:block;font-size:12px;color:#587b3a}.terra-mission-guide p{margin:4px 0 0;font-size:10px;line-height:1.7;color:#725b38}.terra-mission-kicker{margin:13px 0 5px;color:#9a7540;font-size:10px;font-weight:800}.terra-mission-panel h3{margin:0 0 5px;color:#4d7938;font-size:16px}.terra-mission-description{margin:0;color:#6c5637;font-size:11px;line-height:1.8}.terra-mission-progress{height:9px;margin:12px 0 7px;border-radius:99px;background:#d9c79b;overflow:hidden}.terra-mission-progress i{display:block;height:100%;width:0;background:linear-gradient(90deg,#73a94b,#b3d875);transition:width .2s}.terra-mission-meta{display:flex;justify-content:space-between;gap:8px;color:#80633d;font-size:10px}.terra-mission-done{margin-top:12px;padding:9px;border-radius:10px;background:#dce9bd;color:#426b32;font-size:11px;font-weight:800;text-align:center}@media(max-width:600px){.terra-mission-button{top:8px;left:8px;padding:8px 10px;font-size:10px}.terra-mission-panel{top:50px;left:8px;width:min(300px,calc(100% - 16px));padding:12px}}';
  document.head.appendChild(style);
  const missionButton = document.createElement('button');
  missionButton.type = 'button'; missionButton.className = 'terra-mission-button';
  missionButton.textContent = '📜 دفتر المهام'; missionButton.setAttribute('aria-expanded', 'false');
  missionButton.setAttribute('aria-controls', 'terra-story-mission-panel');
  const panel = document.createElement('section');
  panel.id = 'terra-story-mission-panel'; panel.className = 'terra-mission-panel'; panel.hidden = true;
  panel.setAttribute('aria-label', 'مهام العم يونس');
  panel.innerHTML = '<div class="terra-mission-head"><strong>📜 حكاية وادي الخضرة</strong><button type="button" class="terra-mission-close" aria-label="إغلاق">×</button></div><div class="terra-mission-guide"><span class="terra-mission-avatar" aria-hidden="true">🧔🏻‍♂️</span><div><b>العم يونس · تاجر الوادي</b><p id="terraMissionDialogue"></p></div></div><div class="terra-mission-kicker">العقد الحالي</div><h3 id="terraMissionTitle"></h3><p class="terra-mission-description" id="terraMissionDescription"></p><div class="terra-mission-progress" role="progressbar" aria-label="تقدم الفصل" aria-valuemin="0" aria-valuemax="5"><i id="terraMissionProgress"></i></div><div class="terra-mission-meta"><span id="terraMissionStep"></span><b id="terraMissionReward"></b></div><div class="terra-mission-done" id="terraMissionDone" hidden>اكتمل الفصل الأول! شكراً لمساعدتك، يا بطل.</div>';
  host.append(missionButton, panel);
  const dialogue = panel.querySelector('#terraMissionDialogue'), title = panel.querySelector('#terraMissionTitle');
  const description = panel.querySelector('#terraMissionDescription'), progress = panel.querySelector('#terraMissionProgress');
  const stepLabel = panel.querySelector('#terraMissionStep'), rewardLabel = panel.querySelector('#terraMissionReward');
  const doneLabel = panel.querySelector('#terraMissionDone'), progressBar = panel.querySelector('[role="progressbar"]');
  function renderMission() {
    const step = storyState.step, complete = step >= taskData.length;
    missionButton.textContent = complete ? '📜 المهام · مكتمل' : '📜 دفتر المهام · ' + (step + 1) + '/5';
    dialogue.textContent = complete ? 'أثبتّ أنك مزارع وتاجر ناجح. هذه بداية حكاية طويلة في وادي الخضرة.' : taskData[step].dialogue;
    title.textContent = complete ? 'الفصل الأول: بداية الحكاية' : taskData[step].title;
    description.textContent = complete ? 'أنهيت عقدك الأول مع العم يونس. احتفظ بمزرعتك وواصل تطويرها.' : taskData[step].description;
    progress.style.width = (step / taskData.length * 100) + '%'; progressBar.setAttribute('aria-valuenow', String(step));
    stepLabel.textContent = complete ? '5 من 5 مهام' : 'المهمة ' + (step + 1) + ' من 5';
    rewardLabel.textContent = complete ? '✓ اكتمل العقد' : '🎁 المكافأة: ' + taskData[step].reward + ' ذهب';
    doneLabel.hidden = !complete;
  }
  function completeMissionAction(action) {
    const result = advanceTerraStoryMission(storyState, action);
    if (!result.advanced) return false;
    storyState = result.state; game.storyMissionState = storyState; game.money += result.reward;
    renderMission(); updateHud();
    say(storyState.step >= 5 ? 'أحسنت! أكملت الفصل الأول وحصلت على مكافأتك الأخيرة: ' + result.reward + ' ذهب.' : 'أحسنت! أنجزت المهمة وحصلت على ' + result.reward + ' ذهب. المهمة التالية جاهزة في دفتر العم يونس.');
    save(); return true;
  }
  missionButton.addEventListener('click', function (event) {
    event.stopPropagation(); panel.hidden = !panel.hidden;
    missionButton.setAttribute('aria-expanded', String(!panel.hidden));
  });
  panel.querySelector('.terra-mission-close').addEventListener('click', function (event) {
    event.stopPropagation(); panel.hidden = true; missionButton.setAttribute('aria-expanded', 'false');
  });
  panel.addEventListener('pointerdown', function (event) { event.stopPropagation(); });
  panel.addEventListener('click', function (event) { event.stopPropagation(); });
  window.addEventListener('terra-farm-job-finished', function (event) {
    const detail = event.detail || {}; completeMissionAction({ type: detail.type });
  });
  $('#sellCrops').addEventListener('click', function () {
    if (storyState.step === 4 && game.stock === 0) completeMissionAction({ type: 'sell' });
  });
  renderMission();
})();

/* Terra Verde phase two: persistent customer market orders. */
(function installTerraMarketOrders() {
  if (window.__terraMarketOrdersInstalled || !host || !game) return;
  window.__terraMarketOrdersInstalled = true;
  const customers = [
    { name: 'مخبز القرية', icon: '🥖', note: 'يحتاج إلى محصول طازج لمخبوزه.' },
    { name: 'مطعم الوادي', icon: '🍲', note: 'يبحث عن دفعة جديدة من محاصيل المزرعة.' },
    { name: 'متجر السوق', icon: '🏪', note: 'يريد شراء صندوق من إنتاجك.' },
    { name: 'أمينة الطاهية', icon: '👩‍🍳', note: 'تجهز وليمة وتحتاج إلى محصولك.' }
  ];
  let orderState = game.marketOrders && game.marketOrders.version === 1 ? game.marketOrders : { version: 1, completed: 0 };
  orderState.completed = Number.isInteger(orderState.completed) ? Math.max(0, orderState.completed) : 0;
  function currentOrder() {
    const index = orderState.completed % customers.length;
    return { ...customers[index], quantity: 3 + (orderState.completed % 3), reward: 45 + Math.min(orderState.completed, 20) * 12 };
  }
  // Build the settings drawer at runtime so existing desktop installations can receive it
  // through the live 3D runtime without requiring an HTML installer rebuild.
  const header = document.querySelector('.topbar');
  let settingsOpen = document.getElementById('openSettings');
  let settingsPanel = document.getElementById('settingsPanel');
  let settingsClose = document.getElementById('closeSettings');
  if (header) {
    if (!settingsOpen) {
      settingsOpen = document.createElement('button');
      settingsOpen.type = 'button';
      settingsOpen.id = 'openSettings';
      settingsOpen.className = 'terra-settings-toggle';
      settingsOpen.textContent = '⚙ الإعدادات';
      settingsOpen.setAttribute('aria-controls', 'settingsPanel');
      settingsOpen.setAttribute('aria-expanded', 'false');
      document.body.insertBefore(settingsOpen, document.body.firstChild);
    }
    if (!settingsPanel) {
      settingsPanel = document.createElement('section');
      settingsPanel.id = 'settingsPanel';
      settingsPanel.className = 'terra-settings-panel';
      settingsPanel.hidden = true;
      settingsPanel.setAttribute('aria-label', 'إعدادات اللعبة');
      const panelHead = document.createElement('div');
      panelHead.className = 'terra-settings-panel-head';
      const heading = document.createElement('strong');
      heading.textContent = 'إعدادات اللعبة';
      settingsClose = document.createElement('button');
      settingsClose.type = 'button';
      settingsClose.id = 'closeSettings';
      settingsClose.textContent = '×';
      settingsClose.setAttribute('aria-label', 'إغلاق الإعدادات');
      panelHead.append(heading, settingsClose);
      settingsPanel.appendChild(panelHead);
      document.body.appendChild(settingsPanel);
    } else if (!settingsClose) {
      settingsClose = document.createElement('button');
      settingsClose.type = 'button';
      settingsClose.id = 'closeSettings';
      settingsClose.textContent = '×';
      settingsClose.setAttribute('aria-label', 'إغلاق الإعدادات');
      settingsPanel.querySelector('.terra-settings-panel-head')?.appendChild(settingsClose);
    }
    if (header.parentElement !== settingsPanel) settingsPanel.appendChild(header);
    if(!document.getElementById('terraGraphicsQuality')){const label=document.createElement('label');label.textContent='جودة الرسوم: ';const select=document.createElement('select');select.id='terraGraphicsQuality';[['balanced','متوازنة'],['high','عالية'],['ultra','فائقة']].forEach(([value,name])=>{const option=document.createElement('option');option.value=value;option.textContent=name;select.appendChild(option)});select.value=terraQuality;select.addEventListener('change',()=>{terraQuality=select.value;localStorage.setItem('terra-graphics-quality',terraQuality);adaptiveRenderScale=terraQualityPresets[terraQuality].scale;renderer.setPixelRatio(adaptiveRenderScale);renderer.setSize(host.clientWidth,host.clientHeight,false);const size=terraQualityPresets[terraQuality].shadow;sun.shadow.mapSize.set(size,size);sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.needsUpdate=true;});label.appendChild(select);settingsPanel.appendChild(label);}
  }
  function syncHeaderSafeArea() {
    const settingsButton = document.querySelector('.terra-settings-toggle');
    const bottom = settingsButton ? Math.ceil(settingsButton.getBoundingClientRect().bottom + 12) : 72;
    document.documentElement.style.setProperty('--terra-overlay-top', Math.max(72, bottom) + 'px');
  }
  syncHeaderSafeArea();
  const settingsButton = document.querySelector('.terra-settings-toggle');
  if (settingsButton && typeof ResizeObserver !== 'undefined') {
    const headerObserver = new ResizeObserver(syncHeaderSafeArea);
    headerObserver.observe(settingsButton);
  }
  function setSettingsOpen(open) {
    settingsPanel.hidden = !open;
    settingsOpen.setAttribute('aria-expanded', String(open));
    if (open) settingsClose.focus(); else settingsOpen.focus();
  }
  settingsOpen.addEventListener('click', function () { setSettingsOpen(settingsPanel.hidden); });
  settingsClose.addEventListener('click', function () { setSettingsOpen(false); });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !settingsPanel.hidden) setSettingsOpen(false);
  });
  document.addEventListener('pointerdown', function (event) {
    if (!settingsPanel.hidden && !settingsPanel.contains(event.target) && !settingsOpen.contains(event.target)) setSettingsOpen(false);
  });
  window.addEventListener('resize', syncHeaderSafeArea, { passive: true });
  const style = document.createElement('style');
  style.id = 'terra-market-orders-style';
  style.textContent = '.terra-market-button{position:absolute;z-index:26;top:var(--terra-overlay-top,88px);right:14px;border:2px solid #d7e7a5;border-radius:13px;padding:10px 14px;background:linear-gradient(#e7f5c6,#a8d477);color:#35552b;font:800 12px Tahoma,sans-serif;box-shadow:0 3px 0 #56783d,0 8px 20px #17241455;cursor:pointer;pointer-events:auto}.terra-market-panel{position:absolute;z-index:27;top:calc(var(--terra-overlay-top,88px) + 48px);right:14px;width:min(330px,calc(100% - 28px));padding:15px;border:2px solid #c6db91;border-radius:18px;background:linear-gradient(155deg,#fbffe9,#e2efc5);color:#4d5f37;box-shadow:0 12px 38px #17241488;direction:rtl;text-align:right;pointer-events:auto;font-family:Tahoma,Arial,sans-serif}.terra-market-panel[hidden]{display:none}.terra-market-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}.terra-market-head strong{font-size:14px;color:#426d31}.terra-market-close{width:30px;height:30px;border:1px solid #a8c47b;border-radius:9px;background:#f5ffdf;color:#526c39;font-size:19px;cursor:pointer}.terra-market-customer{display:flex;align-items:center;gap:10px;padding:10px;border-radius:12px;background:#d9e9b8}.terra-market-avatar{display:grid;place-items:center;flex:0 0 43px;width:43px;height:43px;border-radius:50%;background:#f8ffdf;font-size:25px}.terra-market-customer b{display:block;font-size:12px;color:#426d31}.terra-market-customer p{margin:4px 0 0;font-size:10px;line-height:1.7;color:#63764a}.terra-market-kicker{margin:13px 0 5px;color:#839b5d;font-size:10px;font-weight:800}.terra-market-order{margin:0;color:#4f6838;font-size:13px;font-weight:800;line-height:1.8}.terra-market-reward{display:flex;justify-content:space-between;gap:8px;margin:11px 0;padding:10px;border-radius:10px;background:#edf6d9;color:#58743c;font-size:11px;font-weight:800}.terra-market-inventory{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0;padding:9px;border-radius:10px;background:#f1f7e3;color:#536c3d;font-size:10px;font-weight:700}.terra-market-inventory span{white-space:nowrap}.terra-market-deliver{width:100%;border:1px solid #6e9b4e;border-radius:11px;padding:11px;background:linear-gradient(#9fd16d,#69a94b);color:#fffdf0;font:800 12px Tahoma,sans-serif;box-shadow:0 3px 0 #477638;cursor:pointer}.terra-market-deliver:disabled{opacity:.48;cursor:not-allowed;box-shadow:none}.terra-market-foot{margin:9px 0 0;color:#75865b;font-size:9px;line-height:1.7}@media(max-width:600px){.terra-market-button{top:var(--terra-overlay-top,112px);right:8px;padding:8px 10px;font-size:10px}.terra-market-panel{top:calc(var(--terra-overlay-top,112px) + 44px);right:8px;width:min(300px,calc(100% - 16px));padding:12px}}';
  document.head.appendChild(style);
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'terra-market-button'; button.textContent = '📦 طلبات السوق';
  button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-controls', 'terra-market-order-panel');
  const panel = document.createElement('section');
  panel.id = 'terra-market-order-panel'; panel.className = 'terra-market-panel'; panel.hidden = true;
  panel.setAttribute('aria-label', 'طلبات زبائن السوق');
  panel.innerHTML = '<div class="terra-market-head"><strong>📦 سوق وادي الخضرة</strong><button type="button" class="terra-market-close" aria-label="إغلاق">×</button></div><div class="terra-market-customer"><span class="terra-market-avatar" id="terraMarketAvatar"></span><div><b id="terraMarketCustomer"></b><p id="terraMarketNote"></p></div></div><div class="terra-market-inventory" id="terraMarketInventory"></div><div class="terra-market-kicker">طلب الزبون الحالي</div><p class="terra-market-order" id="terraMarketOrder"></p><div class="terra-market-reward"><span id="terraMarketStock"></span><b id="terraMarketReward"></b></div><button type="button" class="terra-market-deliver" id="terraMarketDeliver"></button><p class="terra-market-foot">تُخصم الكمية المطلوبة فقط من المخزن، وتُضاف المكافأة إلى رصيدك بعد تأكيد التسليم. الطلب يبقى محفوظاً حتى تنجزه.</p>';
  host.append(button, panel);
  const avatar = panel.querySelector('#terraMarketAvatar'), customer = panel.querySelector('#terraMarketCustomer');
  const note = panel.querySelector('#terraMarketNote'), orderText = panel.querySelector('#terraMarketOrder');
  const stockText = panel.querySelector('#terraMarketStock'), rewardText = panel.querySelector('#terraMarketReward'), inventoryText = panel.querySelector('#terraMarketInventory');
  const deliver = panel.querySelector('#terraMarketDeliver');
  function renderOrder() {
    const order = currentOrder(), enough = game.stock >= order.quantity;
    avatar.textContent = order.icon; customer.textContent = order.name; note.textContent = order.note;
     inventoryText.textContent=['wheat','carrot','pumpkin'].map(function(key){return crops[key].emoji+' '+crops[key].name+': '+game.cropInventory[key];}).join('  ·  ')+(game.legacyStock?'  ·  📦 مخزون قديم: '+game.legacyStock:'');
    orderText.textContent = 'نحتاج إلى ' + order.quantity + ' وحدات من محاصيل مزرعتك.';
    stockText.textContent = 'المخزن: ' + game.stock + ' / ' + order.quantity;
    rewardText.textContent = '🎁 ' + order.reward + ' ذهب';
    deliver.disabled = !enough;
    deliver.textContent = enough ? 'تسليم الطلب واستلام المكافأة' : 'المخزون غير كافٍ — واصل الحصاد';
    button.textContent = '📦 طلبات السوق · ' + orderState.completed;
  }
  function deliverOrder() {
    const order = currentOrder();
    if (game.stock < order.quantity) { renderOrder(); return; }
    const unitValue = game.stock > 0 && game.stockValue > 0 ? game.stockValue / game.stock : 8;
    const inventoryAfter=consumeTerraCropInventory(game.cropInventory,game.legacyStock,order.quantity);
    if(inventoryAfter.consumed!==order.quantity){renderOrder();return;}
    game.cropInventory=inventoryAfter.items;game.legacyStock=inventoryAfter.legacy;
    game.stock -= order.quantity;
    game.stockValue = Math.max(0, Math.round(game.stockValue - unitValue * order.quantity));
    const marketReward=Math.round(order.reward*(1+Math.max(0,farmBuildingLevel('orchard')-1)*.05));
    game.money += marketReward;
    orderState.completed += 1; game.marketOrders = orderState;
    window.dispatchEvent(new CustomEvent('terra-farm-progression-action', { detail: { type: 'market', completed: 1, quantity: order.quantity } }));
    updateHud(); renderOrder(); save();
    say('تم تسليم طلب ' + order.name + ' بنجاح! حصلت على ' + marketReward + ' ذهب.');
  }
  button.addEventListener('click', function (event) {
    event.stopPropagation(); panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) {
      const missionPanel = document.getElementById('terra-story-mission-panel');
      const missionButton = document.querySelector('.terra-mission-button');
      if (missionPanel && !missionPanel.hidden) missionPanel.hidden = true;
      if (missionButton) missionButton.setAttribute('aria-expanded', 'false');
      renderOrder();
    }
  });
  const missionButton = document.querySelector('.terra-mission-button');
  if (missionButton) missionButton.addEventListener('click', function () {
    if (!panel.hidden) { panel.hidden = true; button.setAttribute('aria-expanded', 'false'); }
  });
  panel.querySelector('.terra-market-close').addEventListener('click', function (event) {
    event.stopPropagation(); panel.hidden = true; button.setAttribute('aria-expanded', 'false');
  });
  deliver.addEventListener('click', function (event) { event.stopPropagation(); deliverOrder(); });
  panel.addEventListener('pointerdown', function (event) { event.stopPropagation(); });
  panel.addEventListener('click', function (event) { event.stopPropagation(); });
  const originalHud = updateHud;
  updateHud = function () { originalHud(); if (!panel.hidden) renderOrder(); };
  renderOrder();
})();
/* Terra Verde Phase 1 economy interface: live crop stock and clear market actions. */
(function installTerraEconomyDock(){
 if(window.__terraEconomyDockInstalled||!host||!game)return;
 const aside=document.querySelector('aside');
 if(!aside)return;
 window.__terraEconomyDockInstalled=true;
 const panel=document.createElement('section');
 panel.className='panel terra-economy-panel';
 panel.setAttribute('aria-label','مخزون المحاصيل والسوق');
 panel.innerHTML='<small class="eyebrow">اقتصاد المزرعة</small><h3>المخزون والسوق</h3><div class="terra-crop-stock-grid"><div><span>🌾</span><b id="terraStockWheat">0</b><small>قمح</small></div><div><span>🥕</span><b id="terraStockCarrot">0</b><small>جزر</small></div><div><span>🎃</span><b id="terraStockPumpkin">0</b><small>قرع</small></div></div><div class="terra-stock-total"><span>إجمالي المخزون</span><b id="terraStockTotal">0</b></div><button type="button" class="terra-open-market" id="terraOpenMarket">📦 فتح طلبات السوق</button><div id="terraDirectSell"></div><p class="terra-economy-hint">احصد المحاصيل، راقب الكميات، ثم سلّم طلبات الزبائن لتحصل على المكافآت.</p>';
 const legacy=aside.querySelector('#sellCrops')?.closest('.panel');
 const directSell=legacy&&legacy.querySelector('#sellCrops');
 if(directSell){directSell.textContent='🧺 بيع المخزون مباشرة';panel.querySelector('#terraDirectSell').appendChild(directSell);legacy.replaceWith(panel)}else aside.appendChild(panel);
 const open=panel.querySelector('#terraOpenMarket');
 open.addEventListener('click',function(){
  const marketButton=host.querySelector('.terra-market-button');
  if(marketButton){marketButton.click();return}
  say('السوق قيد التجهيز، حاول بعد لحظة.');
 });
 const originalHud=updateHud;
 updateHud=function(){
  originalHud();
  const inventory=game.cropInventory||{};
  panel.querySelector('#terraStockWheat').textContent=inventory.wheat||0;
  panel.querySelector('#terraStockCarrot').textContent=inventory.carrot||0;
  panel.querySelector('#terraStockPumpkin').textContent=inventory.pumpkin||0;
  panel.querySelector('#terraStockTotal').textContent=game.stock||0;
  const enough=Number(game.stock)>0;
  open.disabled=!host.querySelector('.terra-market-button');
  open.setAttribute('aria-disabled',String(!enough));
 };
 updateHud();
})();
/* Terra Verde phase three: persistent farm progression and claimable achievements. */
(function installTerraFarmProgression() {
  if (window.__terraFarmProgressionInstalled || !host || !game) return;
  const panel = document.getElementById('terra-story-mission-panel');
  if (!panel) return;
  window.__terraFarmProgressionInstalled = true;
  const marker = 'terra-farm-progression-v1';
  const kinds = ['plow', 'plant', 'water', 'harvest', 'market'];
  const raw = game.farmProgress && game.farmProgress.version === 1 ? game.farmProgress : {};
  const counts = {};
  for (const key of kinds) counts[key] = Number.isSafeInteger(raw.counts && raw.counts[key]) ? Math.max(0, raw.counts[key]) : 0;
  const claimed = Object.create(null);
  if (raw.claimed && typeof raw.claimed === 'object') for (const key of Object.keys(raw.claimed)) if (raw.claimed[key] === true) claimed[key] = true;
  const state = { version: 1, xp: Number.isSafeInteger(raw.xp) ? Math.max(0, raw.xp) : 0, counts: counts, claimed: claimed };
  game.farmProgress = state;
  const achievements = [
    { id: 'first-plow', type: 'plow', target: 120, title: 'أرض جاهزة', text: 'احرث 120 موضعاً في الحقل.', reward: 50 },
    { id: 'first-plant', type: 'plant', target: 120, title: 'مزارع البذور', text: 'ازرع 120 موضعاً بالمحاصيل.', reward: 70 },
    { id: 'first-water', type: 'water', target: 120, title: 'ساقي الوادي', text: 'اسقِ 120 موضعاً مزروعاً.', reward: 80 },
    { id: 'first-harvest', type: 'harvest', target: 120, title: 'حصاد وفير', text: 'احصد 120 موضعاً ناضجاً.', reward: 120 },
    { id: 'market-three', type: 'market', target: 3, title: 'تاجر الوادي', text: 'سلّم ثلاثة طلبات لزبائن السوق.', reward: 150 },
    { id: 'xp-five-hundred', type: 'xp', target: 500, title: 'خبير المزرعة', text: 'اجمع 500 نقطة خبرة من أعمال المزرعة والسوق.', reward: 250 }
  ];
  function levelFor(xp) { return Math.min(100, 1 + Math.floor(Math.sqrt(xp / 100))); }
  function nextLevelXp(level) { return level * level * 100; }
  function achievementValue(item) { return item.type === 'xp' ? state.xp : state.counts[item.type]; }
  function safeText(value) { return String(value).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  const style = document.createElement('style');
  style.id = marker + '-style';
  style.textContent = '.terra-farm-progression{margin-top:14px;padding-top:13px;border-top:1px solid #c9b47c;color:#59452b;direction:rtl}.terra-farm-progression-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.terra-farm-progression-head h3{margin:0;font-size:15px;color:#4d7938}.terra-farm-level{padding:5px 9px;border-radius:9px;background:#dce9bd;color:#426b32;font-size:11px;font-weight:800;white-space:nowrap}.terra-farm-xp{margin:8px 0 4px;font-size:11px;color:#725b38}.terra-farm-xp-track{height:8px;overflow:hidden;border-radius:99px;background:#d9c79b}.terra-farm-xp-track i{display:block;height:100%;background:linear-gradient(90deg,#6da449,#b7d978);width:0}.terra-farm-achievements{display:grid;gap:7px;margin-top:10px}.terra-farm-achievement{padding:9px;border:1px solid #d6c18d;border-radius:10px;background:#fff8df}.terra-farm-achievement b{display:block;color:#4d7938;font-size:11px}.terra-farm-achievement p{margin:4px 0;color:#725b38;font-size:10px;line-height:1.6}.terra-farm-achievement footer{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10px;color:#80633d}.terra-farm-achievement button{border:1px solid #6e9b4e;border-radius:7px;padding:5px 8px;background:#76a951;color:white;font:800 10px Tahoma,Arial,sans-serif;cursor:pointer}.terra-farm-achievement button:disabled{background:#d6d6c4;color:#74765f;border-color:#c7c9b3;cursor:default}.terra-farm-achievement button:focus-visible{outline:2px solid #365d28;outline-offset:2px}#terra-story-mission-panel{box-sizing:border-box;max-height:calc(100% - var(--terra-overlay-top,88px) - 54px);overflow-y:auto}';
  document.head.appendChild(style);
  const section = document.createElement('section');
  section.className = 'terra-farm-progression';
  section.setAttribute('aria-label', 'مستوى المزرعة والإنجازات');
  section.innerHTML = '<div class="terra-farm-progression-head"><h3>🏆 مستوى المزرعة والإنجازات</h3><span class="terra-farm-level" id="terraFarmLevel"></span></div><div class="terra-farm-xp" id="terraFarmXp"></div><div class="terra-farm-xp-track" role="progressbar" aria-label="نقاط الخبرة للمستوى التالي"><i></i></div><div class="terra-farm-achievements" id="terraFarmAchievements"></div>';
  panel.appendChild(section);
  const levelLabel = section.querySelector('#terraFarmLevel'), xpLabel = section.querySelector('#terraFarmXp'), xpTrack = section.querySelector('.terra-farm-xp-track'), xpFill = xpTrack.querySelector('i'), list = section.querySelector('#terraFarmAchievements');
  function render() {
    const level = levelFor(state.xp), lower = (level - 1) * (level - 1) * 100, upper = nextLevelXp(level), maxed = level >= 100;
    levelLabel.textContent = 'المستوى ' + level;
    xpLabel.textContent = maxed ? 'الحد الأقصى · ' + state.xp + ' XP' : state.xp + ' / ' + upper + ' XP';
    xpFill.style.width = (maxed ? 100 : Math.max(0, Math.min(100, (state.xp - lower) / (upper - lower) * 100))) + '%';
    xpTrack.setAttribute('aria-valuemin', String(lower)); xpTrack.setAttribute('aria-valuemax', String(maxed ? state.xp : upper)); xpTrack.setAttribute('aria-valuenow', String(state.xp));
    list.innerHTML = achievements.map(function (item) {
      const value = achievementValue(item), done = value >= item.target, isClaimed = !!state.claimed[item.id];
      const label = isClaimed ? 'تم الاستلام ✓' : done ? 'استلام ' + item.reward + ' ذهب' : 'قيد التقدم';
      return '<article class="terra-farm-achievement"><b>' + safeText(item.title) + '</b><p>' + safeText(item.text) + '</p><footer><span>' + Math.min(value, item.target) + ' / ' + item.target + '</span><button type="button" data-terra-achievement="' + safeText(item.id) + '"' + (isClaimed || !done ? ' disabled' : '') + '>' + safeText(label) + '</button></footer></article>';
    }).join('');
  }
  function record(detail) {
    if (!detail || !kinds.includes(detail.type)) return;
    const amount = Number.isSafeInteger(detail.completed) ? Math.max(0, Math.min(120, detail.completed)) : 0;
    if (!amount) return;
    const type = detail.type;
    const xp = type === 'market' ? 15 : type === 'harvest' ? amount * 2 : amount;
    state.counts[type] = Math.min(Number.MAX_SAFE_INTEGER, state.counts[type] + amount);
    state.xp = Math.min(Number.MAX_SAFE_INTEGER, state.xp + xp);
    render(); save();
  }
  window.addEventListener('terra-farm-job-finished', function (event) { record(event.detail); });
  window.addEventListener('terra-farm-progression-action', function (event) { record(event.detail); });
  section.addEventListener('pointerdown', function (event) { event.stopPropagation(); });
  section.addEventListener('click', function (event) {
    event.stopPropagation();
    const button = event.target.closest('[data-terra-achievement]');
    if (!button || button.disabled) return;
    const item = achievements.find(function (entry) { return entry.id === button.dataset.terraAchievement; });
    if (!item || state.claimed[item.id] || achievementValue(item) < item.target) return;
    state.claimed[item.id] = true;
    game.money += item.reward;
    updateHud(); save(); render();
    say('مبروك! أنجزت «' + item.title + '» وحصلت على ' + item.reward + ' ذهب.');
  });
  const previousHud = updateHud;
  updateHud = function () { previousHud(); if (!panel.hidden) render(); };
  render(); save();
})();


/* Terra Verde phase four: purchasable tool upgrades and persistent automatic irrigation. */
(function installTerraToolsAndIrrigation(){
 if(window.__terraToolsAndIrrigationInstalled||!host||!game)return;
 const aside=document.querySelector('aside');if(!aside)return;
 window.__terraToolsAndIrrigationInstalled=true;
 const section=document.createElement('section');
 section.className='panel terra-tools-panel';
 section.setAttribute('aria-label','تطوير الأدوات والري الآلي');
 section.innerHTML='<small class="eyebrow">المرحلة الرابعة · تطوير المزرعة</small><h3>🛠️ الأدوات والري الآلي</h3><p class="terra-tools-intro">استثمر أرباحك لتقليل العمل اليدوي وتسريع تجهيز التربة.</p><article class="terra-upgrade-card"><div><b>💧 نظام الري الآلي</b><small id="terraIrrigationInfo"></small></div><button type="button" data-terra-upgrade="irrigation"></button></article><article class="terra-upgrade-card"><div><b>♻️ السماد المحسّن</b><small id="terraFertilizerInfo"></small></div><button type="button" data-terra-upgrade="fertilizer"></button></article>';
 const style=document.createElement('style');
 style.textContent='.terra-tools-panel{margin-top:12px}.terra-tools-intro{margin:6px 0 10px;color:#b7c6ad;font-size:10px;line-height:1.7}.terra-upgrade-card{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding:10px;border:1px solid #ffffff1c;border-radius:11px;background:#101b14}.terra-upgrade-card>div{display:grid;gap:4px;min-width:0}.terra-upgrade-card b{font-size:11px;color:#f0e4c6}.terra-upgrade-card small{font-size:9px;color:#b4c3aa;line-height:1.6}.terra-upgrade-card button{flex:0 0 auto;border:1px solid #a9c77b;border-radius:8px;padding:7px 9px;background:linear-gradient(#dcebb5,#a8c77c);color:#253a24;font:800 10px Tahoma,sans-serif;cursor:pointer}.terra-upgrade-card button:disabled{opacity:.65;cursor:default}';
 document.head.appendChild(style);aside.appendChild(section);
 const costs={irrigation:[250,650],fertilizer:[180,450]};
 const limits={irrigation:2,fertilizer:2};
 function level(key){return key==='irrigation'?game.irrigationLevel:game.toolUpgrades.fertilizer}
 function render(){
  const irrigation=level('irrigation'),fertilizer=level('fertilizer');
  section.querySelector('#terraIrrigationInfo').textContent=irrigation===0?'المستوى 0: ري يدوي فقط.':irrigation===1?'المستوى 1: يسقي حتى 12 محصولاً تلقائياً كل يوم.':'المستوى 2: يسقي جميع المحاصيل تلقائياً كل يوم.';
  section.querySelector('#terraFertilizerInfo').textContent='المستوى '+fertilizer+': السماد يزيد الخصوبة بمقدار '+terraCompostAmount(fertilizer)+' نقطة لكل استخدام.';
  for(const key of Object.keys(costs)){const button=section.querySelector('[data-terra-upgrade="'+key+'"]'),current=level(key),max=current>=limits[key];button.disabled=max;button.textContent=max?'مكتمل':'تطوير · '+costs[key][current]+' ذهب'}
 }
 section.addEventListener('click',function(event){
  const button=event.target.closest('[data-terra-upgrade]');if(!button)return;
  const key=button.dataset.terraUpgrade,current=level(key);
  if(!costs[key]||current>=limits[key])return;
  const cost=costs[key][current];
  if(game.money<cost){say('تحتاج إلى '+(cost-game.money)+' ذهب إضافي لهذا التطوير.');return}
  game.money-=cost;
  if(key==='irrigation')game.irrigationLevel=current+1;else game.toolUpgrades.fertilizer=current+1;
  window.dispatchEvent(new CustomEvent('terra-farm-progression-action',{detail:{type:'tool_upgrade',upgrade:key,level:current+1}}));
  save();updateHud();render();
  say(key==='irrigation'?'تم تطوير نظام الري الآلي. سيعمل عند إنهاء كل يوم.':'تم تحسين السماد. كل استخدام سيعيد خصوبة أكبر للتربة.');
 });
 render();
})();



/* Terra Verde phase five: productive fruit orchard and apiary loop. */
(function installTerraFruitOrchard(){
 if(window.__terraFruitOrchardInstalled||!host||!game)return;
 const aside=document.querySelector('aside');if(!aside)return;
 window.__terraFruitOrchardInstalled=true;
 const panel=document.createElement('section');panel.className='panel terra-fruit-orchard-panel';
 panel.setAttribute('aria-label','البساتين والنحل والإنتاج');
 panel.innerHTML='<small class="eyebrow">المرحلة الخامسة · البساتين والإنتاج</small><h3>🍎 بستان الفاكهة والمنحل</h3><p class="terra-fruit-intro">ازرع أشجار التفاح والزيتون، انتظر نضجها، اجمع الثمار، ثم افتح المنحل لإنتاج العسل.</p><div class="terra-fruit-stats"><span>🍎 التفاح <b id="terraFruitApple">0</b></span><span>🫒 الزيتون <b id="terraFruitOlive">0</b></span><span>🍯 العسل <b id="terraFruitHoney">0</b></span></div><div class="terra-fruit-actions"><button type="button" data-terra-tree="apple">غرس شجرة تفاح · 140 ذهب</button><button type="button" data-terra-tree="olive">غرس شجرة زيتون · 190 ذهب</button><button type="button" data-terra-fruit="harvest">جمع الثمار الناضجة</button><button type="button" data-terra-fruit="sell">بيع الفاكهة والعسل</button><button type="button" data-terra-fruit="apiary">بناء المنحل · 500 ذهب</button><button type="button" data-terra-fruit="upgrade">ترقية المنحل</button></div><div id="terraFruitTrees" class="terra-fruit-tree-list"></div><p id="terraApiaryInfo" class="terra-fruit-hint"></p>';
 const style=document.createElement('style');style.textContent='.terra-fruit-orchard-panel{margin-top:12px}.terra-fruit-intro,.terra-fruit-hint{font-size:10px;line-height:1.8;color:#b8c5ac}.terra-fruit-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:9px 0}.terra-fruit-stats span{display:grid;gap:3px;padding:8px 4px;text-align:center;border:1px solid #ffffff20;border-radius:9px;background:#142219;color:#e9e1c9;font-size:10px}.terra-fruit-stats b{font-size:15px;color:#c6df9d}.terra-fruit-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}.terra-fruit-actions button{min-height:34px;padding:6px;border:1px solid #a8bd80;border-radius:8px;background:#dce9c2;color:#30452a;font:700 10px Tahoma,Arial,sans-serif;cursor:pointer}.terra-fruit-actions button:disabled{opacity:.45;cursor:default}.terra-fruit-tree-list{display:grid;gap:5px;margin-top:9px}.terra-fruit-tree{display:flex;justify-content:space-between;gap:8px;padding:7px;border-radius:8px;background:#17251b;color:#eee4c9;font-size:10px}.terra-fruit-tree small{color:#b6c6a8}.terra-fruit-hint{margin-bottom:0}';
 document.head.appendChild(style);aside.appendChild(panel);
 const orchard=()=>game.fruitOrchard;
 function render(){
  const state=orchard();panel.querySelector('#terraFruitApple').textContent=state.fruit.apple;panel.querySelector('#terraFruitOlive').textContent=state.fruit.olive;panel.querySelector('#terraFruitHoney').textContent=state.honey;
  const mature=state.trees.filter(t=>t.age>=(t.kind==='apple'?3:4)).length;
  panel.querySelector('#terraFruitTrees').innerHTML=state.trees.length?state.trees.map((t,i)=>'<div class="terra-fruit-tree"><b>'+(t.kind==='apple'?'🍎 شجرة تفاح #':'🫒 شجرة زيتون #')+(i+1)+'</b><small>'+(t.age>=(t.kind==='apple'?3:4)?'ناضجة · ثمار جاهزة: '+t.fruit:'تنمو · '+t.age+'/'+(t.kind==='apple'?3:4)+' أيام')+'</small></div>').join(''):'<p class="terra-fruit-hint">لم تغرس أي شجرة بعد. ابدأ بشجرة تفاح أو زيتون.</p>';
  panel.querySelector('#terraApiaryInfo').textContent=state.apiaryOwned?'المنحل مستوى '+state.apiaryLevel+' · '+(mature>=2?'ينتج '+state.apiaryLevel+' عسل يومياً.':'يحتاج إلى شجرتين ناضجتين على الأقل.'):'المنحل يحتاج إلى شجرتين ناضجتين على الأقل قبل البناء.';
  panel.querySelector('[data-terra-fruit="apiary"]').disabled=state.apiaryOwned||mature<2;
  panel.querySelector('[data-terra-fruit="upgrade"]').disabled=!state.apiaryOwned||state.apiaryLevel>=3;
  panel.querySelector('[data-terra-fruit="harvest"]').disabled=!state.trees.some(t=>t.fruit>0);
  panel.querySelector('[data-terra-fruit="sell"]').disabled=!(state.fruit.apple+state.fruit.olive+state.honey>0);
  panel.querySelectorAll('[data-terra-tree]').forEach(b=>b.disabled=state.trees.length>=6);
 }
 function plant(kind){const cost=kind==='apple'?140:190;if(orchard().trees.length>=6){say('وصل البستان إلى سعته القصوى: 6 أشجار.');return}if(game.money<cost){say('تحتاج إلى '+cost+' ذهب لغرس الشجرة.');return}game.money-=cost;orchard().trees.push({kind,age:0,fruit:0});window.dispatchEvent(new CustomEvent('terra-farm-progression-action',{detail:{type:'orchard_plant',completed:1,kind}}));updateHud();save();render();say('غُرست شجرة '+(kind==='apple'?'التفاح':'الزيتون')+'. ستبدأ بالإثمار بعد اكتمال نموها.')}
 panel.addEventListener('click',function(event){
  const tree=event.target.closest('[data-terra-tree]');if(tree){plant(tree.dataset.terraTree);return}
  const button=event.target.closest('[data-terra-fruit]');if(!button)return;
  const action=button.dataset.terraFruit,state=orchard();
  if(action==='harvest'){const result=harvestTerraFruitOrchard(state);game.fruitOrchard=result.state;game.fruitOrchard.fruit.apple+=result.harvested.apple;game.fruitOrchard.fruit.olive+=result.harvested.olive;if(!result.total){say('لا توجد ثمار ناضجة للجمع.');return}window.dispatchEvent(new CustomEvent('terra-farm-progression-action',{detail:{type:'orchard_harvest',completed:result.total}}));say('جمعت '+result.harvested.apple+' تفاحة و'+result.harvested.olive+' زيتونة.');}
  else if(action==='sell'){const total=state.fruit.apple*22+state.fruit.olive*30+state.honey*45;if(!total){say('لا توجد منتجات للبيع.');return}const sold={...state.fruit},honey=state.honey;state.fruit={apple:0,olive:0};state.honey=0;game.money+=total;window.dispatchEvent(new CustomEvent('terra-farm-progression-action',{detail:{type:'orchard_sale',completed:sold.apple+sold.olive+honey}}));say('بعت '+sold.apple+' تفاحة و'+sold.olive+' زيتونة و'+honey+' عسلاً مقابل '+total+' ذهب.');}
  else if(action==='apiary'){const mature=state.trees.filter(t=>t.age>=(t.kind==='apple'?3:4)).length;if(state.apiaryOwned||mature<2){say('تحتاج إلى شجرتين ناضجتين لبناء المنحل.');return}if(game.money<500){say('تحتاج إلى 500 ذهب لبناء المنحل.');return}game.money-=500;state.apiaryOwned=true;state.apiaryLevel=1;say('بُني المنحل! سيبدأ إنتاج العسل مع الأيام القادمة.');}
  else if(action==='upgrade'){if(!state.apiaryOwned||state.apiaryLevel>=3)return;const cost=state.apiaryLevel===1?700:1200;if(game.money<cost){say('تحتاج إلى '+cost+' ذهب لترقية المنحل.');return}game.money-=cost;state.apiaryLevel++;say('تمت ترقية المنحل إلى المستوى '+state.apiaryLevel+'.')}
  updateHud();save();render();
 });
 let lastOrchardDay=game.day;const nextDay=document.querySelector('#nextDay');if(nextDay)nextDay.addEventListener('click',function(){if(game.day<=lastOrchardDay)return;lastOrchardDay=game.day;const result=advanceTerraFruitOrchard(game.fruitOrchard);game.fruitOrchard=result.state;save();render();if(result.honeyProduced)say('أنتج المنحل '+result.honeyProduced+' وحدة عسل جديدة.');});
 const oldHud=updateHud;updateHud=function(){oldHud();render()};
 render();
})();



/* Terra Verde phase six: timed packing workshop, persistent trade contracts and shipment delivery. */
function normalizeTerraLogistics(raw){
 const source=raw&&typeof raw==='object'?raw:{};
 const count=value=>Number.isSafeInteger(value)?Math.max(0,Math.min(9999,value)):0;
 const job=source.job&&typeof source.job==='object'&&['premiumCrate','honeyCrate'].includes(source.job.recipe)
  ?{recipe:source.job.recipe,daysLeft:Math.max(0,Math.min(2,count(source.job.daysLeft)))}:null;
 return {version:1,completed:count(source.completed),premiumCrates:count(source.premiumCrates),honeyCrates:count(source.honeyCrates),job};
}
function startTerraPackingJob(raw,recipe,inventory){
 const state=normalizeTerraLogistics(raw),goods=inventory&&typeof inventory==='object'?inventory:{};
 if(state.job)return {ok:false,reason:'busy',state};
 const recipes={
  premiumCrate:{inputs:{bread:2,cheese:1},days:2,output:'premiumCrates'},
  honeyCrate:{inputs:{jam:1,honey:2},days:1,output:'honeyCrates'}
 };
 const selected=recipes[recipe];if(!selected)return {ok:false,reason:'recipe',state};
 for(const key of Object.keys(selected.inputs))if(!Number.isSafeInteger(goods[key])||goods[key]<selected.inputs[key])return {ok:false,reason:'ingredients',state};
 for(const key of Object.keys(selected.inputs))goods[key]-=selected.inputs[key];
 state.job={recipe,daysLeft:selected.days};
 return {ok:true,state,consumed:selected.inputs};
}
function advanceTerraPackingJob(raw){
 const state=normalizeTerraLogistics(raw);if(!state.job)return {state,finished:null};
 state.job.daysLeft=Math.max(0,state.job.daysLeft-1);
 if(state.job.daysLeft>0)return {state,finished:null};
 const recipe=state.job.recipe,output=recipe==='premiumCrate'?'premiumCrates':'honeyCrates';
 state[output]=Math.min(9999,state[output]+1);state.job=null;
 return {state,finished:recipe};
}
function deliverTerraTradeContract(raw,contract,inventory){
 const state=normalizeTerraLogistics(raw),goods=inventory&&typeof inventory==='object'?inventory:{};
 if(!contract||!['premiumCrates','honeyCrates'].includes(contract.item)||!Number.isSafeInteger(contract.quantity)||contract.quantity<1)return {ok:false,reason:'contract',state};
 if(!Number.isSafeInteger(goods[contract.item])||goods[contract.item]<contract.quantity)return {ok:false,reason:'shortage',state};
 if(!Number.isSafeInteger(contract.reward)||contract.reward<0)return {ok:false,reason:'reward',state};
 goods[contract.item]-=contract.quantity;state.completed=Math.min(9999,state.completed+1);
 return {ok:true,state,reward:contract.reward,delivered:contract.quantity};
}


(function installTerraTradeLogistics(){
 if(window.__terraTradeLogisticsInstalled||!host||!game)return;
 const aside=document.querySelector('aside');if(!aside)return;
 window.__terraTradeLogisticsInstalled=true;
 game.tradeLogistics=normalizeTerraLogistics(game.tradeLogistics);
 const state=()=>game.tradeLogistics;
 const panel=document.createElement('section');panel.className='panel terra-logistics-panel';
 panel.setAttribute('aria-label','المصنع والعقود والشحن');
 panel.innerHTML='<small class="eyebrow">المرحلة السادسة · التصنيع والتجارة</small><h3>🏭 ورشة التعبئة والشحن</h3><p class="terra-logistics-intro">حوّل المنتجات الجاهزة إلى صناديق تجارية، انتظر اكتمال التصنيع، ثم سلّم العقود لتحصل على مكافآت أكبر.</p><div class="terra-logistics-stats"><span>📦 صناديق فاخرة <b id="terraPremiumCrates">0</b></span><span>🍯 صناديق العسل <b id="terraHoneyCrates">0</b></span><span>🚚 عقود مكتملة <b id="terraContractsDone">0</b></span></div><div class="terra-logistics-job" id="terraPackingStatus"></div><div class="terra-logistics-actions"><button type="button" data-terra-pack="premiumCrate">تصنيع صندوق فاخر · 2 خبز + جبن</button><button type="button" data-terra-pack="honeyCrate">تصنيع صندوق عسل · مربى + 2 عسل</button></div><div class="terra-contract-card"><b id="terraContractName"></b><p id="terraContractDetails"></p><button type="button" id="terraContractDeliver">🚚 تسليم الشحنة</button></div><p class="terra-logistics-foot">التصنيع يستهلك المواد عند بدء العمل، ويحتاج إلى أيام داخل اللعبة. لا يمكن تسليم عقد قبل توفر كامل الكمية.</p>';
 const style=document.createElement('style');style.textContent='.terra-logistics-panel{margin-top:12px}.terra-logistics-intro,.terra-logistics-foot{font-size:10px;line-height:1.8;color:#b8c5ac}.terra-logistics-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:9px 0}.terra-logistics-stats span{display:grid;gap:4px;padding:8px 3px;text-align:center;border:1px solid #ffffff20;border-radius:9px;background:#142219;color:#e9e1c9;font-size:9px}.terra-logistics-stats b{font-size:15px;color:#c6df9d}.terra-logistics-job{padding:9px;margin:8px 0;border-radius:9px;background:#18271c;color:#e7dfc8;font-size:10px;line-height:1.7}.terra-logistics-actions{display:grid;gap:6px}.terra-logistics-actions button,.terra-contract-card button{min-height:34px;padding:7px;border:1px solid #a8bd80;border-radius:8px;background:#dce9c2;color:#30452a;font:700 10px Tahoma,Arial,sans-serif;cursor:pointer}.terra-logistics-actions button:disabled,.terra-contract-card button:disabled{opacity:.45;cursor:default}.terra-contract-card{margin-top:10px;padding:10px;border:1px solid #b8a77a;border-radius:10px;background:#263326;color:#f2e8cf}.terra-contract-card b{font-size:11px}.terra-contract-card p{font-size:10px;line-height:1.7;color:#c9d1bd}.terra-contract-card button{width:100%}';
 document.head.appendChild(style);aside.appendChild(panel);
 const contracts=[
  {id:'premium',name:'عقد متجر المدينة',item:'premiumCrates',quantity:2,reward:420,description:'نحتاج صندوقين فاخرين من الخبز والجبن. المكافأة: 420 ذهب.'},
  {id:'honey',name:'عقد بيت الضيافة',item:'honeyCrates',quantity:2,reward:360,description:'نحتاج صندوقين من منتجات العسل والمربى. المكافأة: 360 ذهب.'}
 ];
 function currentContract(){return contracts[state().completed%contracts.length]}
 function render(){
  const s=state(),contract=currentContract(),job=s.job;
  panel.querySelector('#terraPremiumCrates').textContent=s.premiumCrates;
  panel.querySelector('#terraHoneyCrates').textContent=s.honeyCrates;
  panel.querySelector('#terraContractsDone').textContent=s.completed;
  panel.querySelector('#terraPackingStatus').textContent=job?'⏳ التصنيع جارٍ: '+(job.recipe==='premiumCrate'?'صندوق فاخر':'صندوق عسل')+' · الأيام المتبقية: '+job.daysLeft:'لا يوجد تصنيع جارٍ. اختر وصفة لبدء دورة إنتاج جديدة.';
  panel.querySelectorAll('[data-terra-pack]').forEach(button=>button.disabled=!!job);
  panel.querySelector('#terraContractName').textContent=contract.name;
  panel.querySelector('#terraContractDetails').textContent=contract.description+' المخزون الحالي: '+(s[contract.item]||0)+' / '+contract.quantity;
  panel.querySelector('#terraContractDeliver').disabled=s[contract.item]<contract.quantity;
 }
 function start(recipe){
  if(state().job){say('هناك دورة تصنيع جارية بالفعل.');return}
  const inventory={bread:game.bread,cheese:game.products.cheese,jam:game.products.jam,honey:game.fruitOrchard.honey};
  const result=startTerraPackingJob(state(),recipe,inventory);
  if(!result.ok){say(result.reason==='busy'?'انتظر انتهاء التصنيع الحالي.':'المواد الخام غير كافية لهذه الوصفة.');return}
  game.bread=inventory.bread;game.products.cheese=inventory.cheese;game.products.jam=inventory.jam;game.fruitOrchard.honey=inventory.honey;
  game.tradeLogistics=result.state;save();updateHud();render();
  say('بدأ التصنيع. ستصبح الشحنة جاهزة بعد '+result.state.job.daysLeft+' يوم داخل اللعبة.');
 }
 panel.addEventListener('click',function(event){
  const pack=event.target.closest('[data-terra-pack]');
  if(pack){start(pack.dataset.terraPack);return}
  if(event.target.closest('#terraContractDeliver')){
   const contract=currentContract(),inventory={premiumCrates:state().premiumCrates,honeyCrates:state().honeyCrates};
   const result=deliverTerraTradeContract(state(),contract,inventory);
   if(!result.ok){say('لا يمكن تسليم العقد: كمية الصناديق غير كافية.');render();return}
   game.tradeLogistics=result.state;game.money+=result.reward;
   window.dispatchEvent(new CustomEvent('terra-farm-progression-action',{detail:{type:'market',completed:1,quantity:result.delivered}}));
   save();updateHud();render();say('تم تسليم العقد واستلام '+result.reward+' ذهب.');
  }
 });
 let lastDay=game.day;
 const nextDay=document.querySelector('#nextDay');
 if(nextDay)nextDay.addEventListener('click',function(){
  if(game.day<=lastDay)return;lastDay=game.day;
  const result=advanceTerraPackingJob(state());game.tradeLogistics=result.state;
  if(result.finished)say('اكتمل تصنيع الشحنة وأصبحت جاهزة للتسليم.');
  save();render();
 });
 const previousHud=updateHud;updateHud=function(){previousHud();render()};
 render();
})();


/* Terra Verde phase seven: unlockable land parcels with persistent new farm plots. */
function normalizeTerraLandExpansion(raw){
 const level=raw&&Number.isInteger(raw.level)?Math.max(0,Math.min(2,raw.level)):0;
 return {level};
}
function createTerraLandPlots(existing,count){
 const base=Array.isArray(existing)?existing.length:0,total=Math.max(0,Math.min(120,Number.isInteger(count)?count:0));
 return Array.from({length:total},(_,i)=>({id:base+i,tilled:false,crop:false,water:0,age:0,kind:'wheat',fertility:100,weed:false}));
}
(function installTerraLandExpansion(){
 if(window.__terraLandExpansionInstalled||!host||!game)return;
 const aside=document.querySelector('aside');if(!aside)return;
 window.__terraLandExpansionInstalled=true;
 const parcelGroup=new THREE.Group();parcelGroup.name='terra-unlocked-farmland';grid.add(parcelGroup);
 const cellWidth=(FIELD_HALF_SIZE*2)/12,cellDepth=(FIELD_HALF_SIZE*2)/10;
 const startIndex=120;
 function addParcelVisuals(level){
  const first=startIndex+(level-1)*60,last=startIndex+level*60;
  const x0=-25.5,z0=14.2+(level-1)*10.6;
  const groundPatch=new THREE.Mesh(new THREE.BoxGeometry(13.4,.12,9.7),soil);
  groundPatch.position.set(x0+6.05,.018,z0+3.85);groundPatch.receiveShadow=true;parcelGroup.add(groundPatch);
  const fenceMat=mat('#795638'),postMat=mat('#a67b4c');
  for(let i=0;i<11;i++){
   const x=x0+i*1.22;
   for(const z of [z0-.45,z0+9.25]){box(parcelGroup,.12,.78,.12,postMat,x,.39,z);if(i<10)box(parcelGroup,1.22,.09,.08,fenceMat,x+.61,.52,z)}
  }
  for(let i=0;i<8;i++){
   const z=z0+i*1.22;
   for(const x of [x0-.45,x0+12.25]){box(parcelGroup,.12,.78,.12,postMat,x,.39,z);if(i<7)box(parcelGroup,.08,.09,1.22,fenceMat,x,.52,z)}
  }
  // A walkable stepping-stone lane physically connects the new fields to the original farm.
  if(level===1){const stone=mat('#b5ad91');
   for(let i=0;i<12;i++){const t=i/11,x=-8.4-t*16.1,z=7.2+t*7.2;const slab=box(parcelGroup,.78,.11,.62,stone,x,.075,z);slab.rotation.y=-.38}
  }
  for(let index=first;index<last;index++){
   const local=index-first,col=(local%10),row=Math.floor(local/10);
   const group=new THREE.Group();group.position.set(x0+.72+col*1.18,0,z0+.68+row*1.35);parcelGroup.add(group);
   const tile=new THREE.Mesh(new THREE.BoxGeometry(1.12,.045,1.28),soil);tile.position.y=.075;tile.receiveShadow=true;group.add(tile);
   const edge=new THREE.Mesh(new THREE.BoxGeometry(1.14,.025,1.30),mat('#806044'));edge.position.y=.045;group.add(edge);
   plotViews[index]={group,row:-1};cropViews[index]=null;waterViews[index]=null;
  }
 }
 function render(){
  const level=game.landExpansion.level,button=panel.querySelector('#terraLandUnlock');
  panel.querySelector('#terraLandLevel').textContent=level+'/2';
  panel.querySelector('#terraLandPlots').textContent=game.plots.length;
  panel.querySelector('#terraLandDescription').textContent=level===0?'افتح قطعة الأرض الأولى لتحصل على 60 حوضاً زراعياً جديداً ومساراً حجرياً يصل إليها.':level===1?'القطعة الأولى مفتوحة. افتح القطعة الثانية لتحصل على 60 حوضاً إضافياً.':'تم فتح كامل الأراضي الإضافية: 120 حوضاً جديداً.';
  button.disabled=level>=2;
  button.textContent=level>=2?'كل الأراضي مفتوحة':'فتح قطعة أرض · '+(level===0?'1,500':'4,000')+' ذهب';
 }
 const panel=document.createElement('section');panel.className='panel terra-land-expansion-panel';
 panel.setAttribute('aria-label','توسيع الأراضي الزراعية');
 panel.innerHTML='<small class="eyebrow">المرحلة السابعة · توسيع الجزيرة</small><h3>🗺️ الأراضي الجديدة</h3><div class="terra-land-stats"><span>مستوى التوسع <b id="terraLandLevel">0/2</b></span><span>الأحواض المتاحة <b id="terraLandPlots">120</b></span></div><p id="terraLandDescription"></p><button id="terraLandUnlock" type="button">فتح قطعة أرض · 1,500 ذهب</button><small>كل قطعة تضيف 60 حوضاً زراعياً فعلياً إلى الحقل، وتحفظ حالة كل حوض مع تقدمك.</small>';
 const style=document.createElement('style');style.textContent='.terra-land-expansion-panel{margin-top:12px}.terra-land-expansion-panel p,.terra-land-expansion-panel small{font-size:10px;line-height:1.8;color:#b8c5ac}.terra-land-stats{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}.terra-land-stats span{padding:9px;border-radius:8px;background:#142219;color:#eee4c9;font-size:10px}.terra-land-stats b{display:block;color:#c6df9d;font-size:15px}.terra-land-expansion-panel button{width:100%;min-height:36px;margin:6px 0;padding:7px;border:1px solid #a8bd80;border-radius:8px;background:#dce9c2;color:#30452a;font:700 11px Tahoma,Arial,sans-serif;cursor:pointer}.terra-land-expansion-panel button:disabled{opacity:.5;cursor:default}';
 document.head.appendChild(style);aside.appendChild(panel);
 for(let parcel=1;parcel<=game.landExpansion.level;parcel++)addParcelVisuals(parcel);
 panel.addEventListener('click',event=>{
  if(!event.target.closest('#terraLandUnlock'))return;
  const level=game.landExpansion.level;if(level>=2)return;
  const cost=level===0?1500:4000;
  if(game.money<cost){say('تحتاج إلى '+(cost-game.money)+' ذهب لفتح قطعة الأرض.');return}
  game.money-=cost;game.landExpansion.level=level+1;
  const newPlots=createTerraLandPlots(game.plots,60);game.plots.push(...newPlots);
  addParcelVisuals(game.landExpansion.level);
  window.dispatchEvent(new CustomEvent('terra-farm-progression-action',{detail:{type:'land_expansion',level:game.landExpansion.level,plots:60}}));
  refreshPlots();updateHud();save();render();
  say('تم فتح قطعة أرض جديدة! أضيف 60 حوضاً زراعياً إلى مزرعتك.');
 });
 render();
})();

/* Terra Verde phase eight: persistent achievements, lifetime farm statistics and one-time rewards. */
function normalizeTerraAchievementState(raw){
 const source=raw&&typeof raw==='object'?raw:{},stats=source.stats&&typeof source.stats==='object'?source.stats:{};
 const count=value=>Number.isSafeInteger(value)?Math.max(0,Math.min(1000000,value)):0;
 const keys=['days','fruitHarvested','treesPlanted','sales','unitsSold','deliveries','upgrades','parcels'];
 const normalized={};for(const key of keys)normalized[key]=count(stats[key]);
 const allowed=['first_tree','first_harvest','first_sale','first_delivery','five_deliveries','first_expansion','first_upgrade','twentyfive_fruit','seven_days'];
 const claimed=Array.isArray(source.claimed)?[...new Set(source.claimed.filter(key=>allowed.includes(key)))]:[];
 return {version:1,stats:normalized,claimed};
}
function applyTerraAchievementAction(raw,action){
 const state=normalizeTerraAchievementState(raw),detail=action&&typeof action==='object'?action:{};
 const amount=Number.isSafeInteger(detail.completed)?Math.max(0,Math.min(100000,detail.completed)):1;
 const quantity=Number.isSafeInteger(detail.quantity)?Math.max(0,Math.min(100000,detail.quantity)):0;
 switch(detail.type){
  case 'orchard_plant':state.stats.treesPlanted+=amount;break;
  case 'orchard_harvest':state.stats.fruitHarvested+=amount;break;
  case 'orchard_sale':state.stats.sales+=1;state.stats.unitsSold+=amount;break;
  case 'market':state.stats.deliveries+=1;state.stats.unitsSold+=quantity;break;
  case 'building_upgrade':case 'tool_upgrade':state.stats.upgrades+=1;break;
  case 'land_expansion':state.stats.parcels+=1;break;
  case 'day_advanced':state.stats.days+=amount;break;
  default:return {state,unlocked:[]};
 }
 const goals=[
  ['first_tree',state.stats.treesPlanted>=1,50,'أول غرسة'],
  ['first_harvest',state.stats.fruitHarvested>=1,75,'أول حصاد'],
  ['first_sale',state.stats.sales>=1,100,'أول عملية بيع'],
  ['first_delivery',state.stats.deliveries>=1,120,'أول شحنة تجارية'],
  ['five_deliveries',state.stats.deliveries>=5,250,'تاجر الوادي'],
  ['first_expansion',state.stats.parcels>=1,300,'مستكشف الأراضي'],
  ['first_upgrade',state.stats.upgrades>=1,100,'مطور المزرعة'],
  ['twentyfive_fruit',state.stats.fruitHarvested>=25,180,'سلة الفاكهة'],
  ['seven_days',state.stats.days>=7,200,'أسبوع من العمل']
 ];
 const unlocked=[];
 for(const [id,condition,reward,name] of goals)if(condition&&!state.claimed.includes(id)){state.claimed.push(id);unlocked.push({id,reward,name})}
 return {state,unlocked};
}
(function installTerraAchievements(){
 if(window.__terraAchievementsInstalled||!host||!game)return;
 const aside=document.querySelector('aside');if(!aside)return;
 window.__terraAchievementsInstalled=true;
 game.achievementState=normalizeTerraAchievementState(game.achievementState);
 const goals=[
  {id:'first_tree',name:'أول غرسة',desc:'اغرس شجرة فاكهة واحدة.',reward:50},
  {id:'first_harvest',name:'أول حصاد',desc:'اجمع أول ثمرة من البستان.',reward:75},
  {id:'first_sale',name:'تاجر صغير',desc:'بع الفاكهة أو العسل لأول مرة.',reward:100},
  {id:'first_delivery',name:'أول شحنة',desc:'سلّم أول عقد تجاري.',reward:120},
  {id:'five_deliveries',name:'تاجر الوادي',desc:'أكمل خمسة عقود تجارية.',reward:250},
  {id:'first_expansion',name:'مستكشف الأراضي',desc:'افتح أول قطعة أرض إضافية.',reward:300},
  {id:'first_upgrade',name:'مطور المزرعة',desc:'اشترِ أول ترقية لمبنى أو أداة.',reward:100},
  {id:'twentyfive_fruit',name:'سلة الفاكهة',desc:'اجمع 25 ثمرة من البستان.',reward:180},
  {id:'seven_days',name:'أسبوع من العمل',desc:'تقدم سبعة أيام داخل اللعبة.',reward:200}
 ];
 const panel=document.createElement('section');panel.className='panel terra-achievements-panel';
 panel.setAttribute('aria-label','إنجازات وإحصائيات المزرعة');
 panel.innerHTML='<small class="eyebrow">المرحلة الثامنة · الإنجازات والإحصائيات</small><h3>🏆 سجل المزارع</h3><div class="terra-achievement-stats"><span>📅 الأيام <b id="terraStatDays">0</b></span><span>🌳 الأشجار <b id="terraStatTrees">0</b></span><span>🧺 الثمار <b id="terraStatFruit">0</b></span><span>🚚 العقود <b id="terraStatDeliveries">0</b></span><span>🗺️ الأراضي <b id="terraStatParcels">0</b></span><span>⚙️ الترقيات <b id="terraStatUpgrades">0</b></span></div><div id="terraAchievementList" class="terra-achievement-list"></div>';
 const style=document.createElement('style');style.textContent='.terra-achievements-panel{margin-top:12px}.terra-achievement-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:9px 0}.terra-achievement-stats span{padding:8px 4px;border-radius:8px;background:#142219;color:#e9e1c9;font-size:9px;text-align:center}.terra-achievement-stats b{display:block;margin-top:3px;color:#c6df9d;font-size:15px}.terra-achievement-list{display:grid;gap:6px}.terra-achievement-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;border:1px solid #ffffff20;border-radius:9px;background:#17251b;color:#e9e1c9}.terra-achievement-item b{display:block;font-size:10px}.terra-achievement-item small{display:block;margin-top:3px;color:#b8c5ac;font-size:9px;line-height:1.5}.terra-achievement-item em{flex:0 0 auto;color:#c6df9d;font-size:9px;font-style:normal;font-weight:800}.terra-achievement-item.done{border-color:#b3d875;background:#263b27}';
 document.head.appendChild(style);aside.appendChild(panel);
 function render(){
  const stats=game.achievementState.stats,claimed=game.achievementState.claimed;
  const ids={terraStatDays:'days',terraStatTrees:'treesPlanted',terraStatFruit:'fruitHarvested',terraStatDeliveries:'deliveries',terraStatParcels:'parcels',terraStatUpgrades:'upgrades'};
  for(const [id,key] of Object.entries(ids))panel.querySelector('#'+id).textContent=stats[key];
  panel.querySelector('#terraAchievementList').innerHTML=goals.map(goal=>{const done=claimed.includes(goal.id);return '<div class="terra-achievement-item '+(done?'done':'')+'"><div><b>'+(done?'🏅 ':'🔒 ')+goal.name+'</b><small>'+goal.desc+'</small></div><em>'+(done?'مكتمل':'+'+goal.reward+' ذهب')+'</em></div>'}).join('');
 }
 function apply(action){
  const result=applyTerraAchievementAction(game.achievementState,action);
  game.achievementState=result.state;
  if(result.unlocked.length){const reward=result.unlocked.reduce((sum,item)=>sum+item.reward,0);game.money+=reward;say('إنجاز جديد: '+result.unlocked.map(item=>item.name).join('، ')+' · مكافأة '+reward+' ذهب.')}
  save();updateHud();render();
 }
 window.addEventListener('terra-farm-progression-action',event=>apply(event.detail));
 let lastDay=game.day;const nextDay=document.querySelector('#nextDay');
 if(nextDay)nextDay.addEventListener('click',()=>{if(game.day<=lastDay)return;const elapsed=game.day-lastDay;lastDay=game.day;apply({type:'day_advanced',completed:elapsed})});
 const previousHud=updateHud;updateHud=function(){previousHud();render()};
 render();
})();


const TERRA_FISH_TYPES={sardine:{name:'سردين',price:22},carp:{name:'شبوط',price:34},trout:{name:'تروتة',price:52},golden:{name:'سمكة ذهبية',price:90}};
function normalizeTerraFishing(raw,day){
 const s=raw&&typeof raw==='object'?raw:{},fish=s.fish&&typeof s.fish==='object'?s.fish:{};
 const count=v=>Number.isSafeInteger(v)?Math.max(0,Math.min(9999,v)):0;
 const currentDay=Number.isSafeInteger(day)&&day>0?day:1;
 const sameDay=s.day===currentDay;
 return {bait:Math.min(99,count(s.bait)),fish:{sardine:count(fish.sardine),carp:count(fish.carp),trout:count(fish.trout),golden:count(fish.golden)},day:currentDay,caughtToday:sameDay?Math.min(6,count(s.caughtToday)):0,totalCaught:count(s.totalCaught)};
}
function buyTerraFishingBait(raw,money,quantity,day){
 const state=normalizeTerraFishing(raw,day),amount=Number.isSafeInteger(quantity)?Math.max(1,Math.min(20,quantity)):5,cost=amount*6;
 if(!Number.isFinite(money)||money<cost)return {ok:false,reason:'money',state,cost};
 if(state.bait+amount>99)return {ok:false,reason:'capacity',state,cost};
 state.bait+=amount;return {ok:true,state,cost,money:money-cost};
}
function catchTerraFish(raw,fishKey,day){
 const state=normalizeTerraFishing(raw,day);
 if(!Object.prototype.hasOwnProperty.call(TERRA_FISH_TYPES,fishKey))return {ok:false,reason:'fish',state};
 if(state.caughtToday>=6)return {ok:false,reason:'daily_limit',state};
 state.fish[fishKey]=Math.min(9999,state.fish[fishKey]+1);
 state.caughtToday++;state.totalCaught++;
 return {ok:true,state,fish:fishKey};
}
function sellTerraFish(raw,day){
 const state=normalizeTerraFishing(raw,day);let quantity=0,reward=0;
 for(const [key,fish] of Object.entries(TERRA_FISH_TYPES)){const amount=state.fish[key];quantity+=amount;reward+=amount*fish.price;state.fish[key]=0}
 return {state,quantity,reward};
}

game.fishing=normalizeTerraFishing(game.fishing,game.day);
(function installTerraFishing(){
 const panel=$('#fishingPanel');if(!panel)return;
 const baitLabel=$('#fishingBait'),fishLabel=$('#fishingStock'),dailyLabel=$('#fishingDaily'),status=$('#fishingStatus');
 const cast=$('#castFishing'),hook=$('#hookFishing'),buy=$('#buyFishingBait'),sell=$('#sellFishing');
 let biteTimer=null,escapeTimer=null,biteReady=false,casting=false;
 const fishNames=Object.fromEntries(Object.entries(TERRA_FISH_TYPES).map(([k,v])=>[k,v.name]));
 function refresh(){
  game.fishing=normalizeTerraFishing(game.fishing,game.day);
  baitLabel.textContent=game.fishing.bait;
  fishLabel.textContent=Object.entries(game.fishing.fish).reduce((sum,[k,n])=>sum+n,0);
  dailyLabel.textContent=game.fishing.caughtToday+'/6';
  cast.disabled=casting||game.fishing.bait<1||game.fishing.caughtToday>=6;
  hook.hidden=!biteReady;
  sell.disabled=Number(fishLabel.textContent)===0;
 }
 function stopTimers(){if(biteTimer)clearTimeout(biteTimer);if(escapeTimer)clearTimeout(escapeTimer);biteTimer=null;escapeTimer=null}
 function reset(message){stopTimers();casting=false;biteReady=false;status.textContent=message;refresh()}
 buy.addEventListener('click',()=>{
  const result=buyTerraFishingBait(game.fishing,game.money,5,game.day);
  if(!result.ok){say(result.reason==='money'?'تحتاج إلى 30 ذهباً لشراء الطُعم.':'لا توجد مساحة كافية للطُعم.');return}
  game.money=result.money;game.fishing=result.state;save();updateHud();refresh();say('اشتريت 5 قطع طُعم للصيد.');
 });
 cast.addEventListener('click',()=>{
  game.fishing=normalizeTerraFishing(game.fishing,game.day);
  if(casting||game.fishing.bait<1||game.fishing.caughtToday>=6)return;
  game.fishing.bait--;casting=true;biteReady=false;status.textContent='ألقيت السنارة... راقب العوّامة!';
  save();refresh();
  biteTimer=setTimeout(()=>{
   biteReady=true;status.textContent='🐟 هناك سمكة! اضغط «اسحب السنارة» بسرعة!';
   hook.hidden=false;
   escapeTimer=setTimeout(()=>reset('هربت السمكة! حاول مرة أخرى.'),2600);
  },2800+Math.floor(Math.random()*2600));
  cast.disabled=true;
 });
 hook.addEventListener('click',()=>{
  if(!biteReady)return;
  stopTimers();
  const roll=Math.random(),key=roll>.96?'golden':roll>.78?'trout':roll>.48?'carp':'sardine';
  const result=catchTerraFish(game.fishing,key,game.day);
  if(!result.ok){reset('انتهى عدد محاولات الصيد لهذا اليوم.');return}
  game.fishing=result.state;casting=false;biteReady=false;
  status.textContent='اصطدت '+fishNames[key]+'! قيمتها '+TERRA_FISH_TYPES[key].price+' ذهباً.';
  save();updateHud();refresh();
 });
 sell.addEventListener('click',()=>{
  const result=sellTerraFish(game.fishing,game.day);
  if(!result.quantity){say('لا توجد أسماك للبيع.');return}
  game.fishing=result.state;game.money+=result.reward;
  save();updateHud();refresh();say('بعت '+result.quantity+' سمكة مقابل '+result.reward+' ذهباً.');
  status.textContent='تم بيع الأسماك. يمكنك العودة للصيد.';
 });
 $('#nextDay')?.addEventListener('click',()=>{
  setTimeout(()=>{
   if(game.fishing.day!==game.day){reset('يوم جديد! عاد رصيد الصيد اليومي إلى 0 من 6.');game.fishing=normalizeTerraFishing(game.fishing,game.day);save();refresh()}
  },0);
 });
 refresh();
})();
