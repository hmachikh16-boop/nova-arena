const canvas=document.querySelector('#farm'),ctx=canvas.getContext('2d'),msg=document.querySelector('#msg');
const W=1000,H=650,COLS=10,ROWS=8,CW=100,CH=81.25;
let visualTime=0,hoverPlot=-1,nightFade=0,pointerIsDown=false,lastDraggedPlot=-1;
const particles=[],floatingTexts=[],weatherDrops=Array.from({length:115},()=>({x:Math.random()*W,y:Math.random()*H,speed:.7+Math.random()*.8}));
let mode='hoe';
const CROPS={wheat:{name:'القمح',emoji:'🌾',value:8,days:2,color:'#e7c45d'},carrot:{name:'الجزر',emoji:'🥕',value:14,days:3,color:'#e68b45'},pumpkin:{name:'القرع',emoji:'🎃',value:24,days:4,color:'#e98d3d'}};
function isRipe(plot){const crop=CROPS[plot.kind]||CROPS.wheat;return !!plot.crop&&plot.age>=crop.days}
function updateCropButtons(){document.querySelectorAll('[data-crop]').forEach(button=>{const crop=CROPS[button.dataset.crop];if(!crop)return;const name=button.querySelector('b'),details=button.querySelector('small');if(name)name.textContent=crop.name;if(details)details.textContent=crop.value+' ذهب · '+(crop.days===2?'يومان':crop.days+' أيام')})}
function spawnPlotEffect(index,color,count=14){const x=165+(index%10)*67+29,y=91+Math.floor(index/10)*67+29;for(let i=0;i<count;i++){const life=.65+Math.random()*.45;particles.push({x,y,vx:(Math.random()-.5)*145,vy:-45-Math.random()*125,life,max:life,color,r:1.5+Math.random()*2.5})}}
function spawnFloatingText(index,text){floatingTexts.push({x:165+(index%10)*67+29,y:91+Math.floor(index/10)*67+10,text,life:1.1})}
let liveContentVersion='محلي';
async function applyLiveContent(){try{if(!window.terraDesktop)return;const data=await window.terraDesktop.getLiveContent();if(!data)return;if(data.crops&&typeof data.crops==='object'){for(const [key,value] of Object.entries(data.crops)){if(CROPS[key]&&value&&typeof value==='object'){Object.assign(CROPS[key],value);if(!Number.isInteger(CROPS[key].days)||CROPS[key].days<1)CROPS[key].days=({wheat:2,carrot:3,pumpkin:4})[key]}}}if(data.farmTitle)document.querySelector('.panel-heading h2').textContent=data.farmTitle;if(data.welcomeMessage)say(data.welcomeMessage);liveContentVersion=data.version||'محدث';const footer= document.querySelector('footer span:last-child');if(footer)footer.textContent='محتوى '+liveContentVersion;updateCropButtons();draw()}catch(error){console.warn('Live content could not be applied:',error)}}
const fresh=()=>({money:100,seeds:10,stock:0,stockValue:0,activeCrop:'wheat',day:1,seasonIndex:0,weather:'sunny',animals:[],feed:0,animalGoods:{eggs:0,milk:0,wool:0},plots:Array.from({length:80},()=>({tilled:false,crop:false,water:0,age:0,kind:'wheat'}))});
let game=fresh();
try{const saved=JSON.parse(localStorage.getItem('terra-verde-save'));if(saved&&Array.isArray(saved.plots)&&saved.plots.length===80)game={...fresh(),...saved,stockValue:Number.isFinite(saved.stockValue)?saved.stockValue:(saved.stock||0)*8,plots:saved.plots.map(p=>({...{tilled:false,crop:false,water:0,age:0,kind:'wheat'},...p,water:p.water?1:0,age:Number.isFinite(p.age)?(p.kind==='pumpkin'&&p.crop&&p.age>=3?4:p.age):0,kind:CROPS[p.kind]?p.kind:'wheat'}))}}catch{}
const rand=(n)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)};
function rounded(x,y,w,h,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
function drawBackground(){
 ctx.fillStyle='#78975b';ctx.fillRect(0,0,W,H);
 for(let i=0;i<260;i++){let x=rand(i+1)*W,y=rand(i+511)*H;ctx.fillStyle=i%3?'#a4b97822':'#344f3425';ctx.beginPath();ctx.ellipse(x,y,2+rand(i+77)*5,1.5+rand(i+99)*3,0,0,Math.PI*2);ctx.fill()}
 // soft forest edge
 for(let i=0;i<25;i++){let x=i*44-10,y=rand(i+80)*24;ctx.fillStyle=i%2?'#456c43':'#537d49';ctx.beginPath();ctx.arc(x,y+8,18+rand(i)*13,0,Math.PI*2);ctx.fill()}
 // winding footpath
 ctx.strokeStyle='#b99b69';ctx.lineWidth=78;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-20,540);ctx.bezierCurveTo(130,520,130,590,265,570);ctx.bezierCurveTo(410,550,420,610,540,650);ctx.stroke();
 ctx.strokeStyle='#d0b987';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-20,501);ctx.bezierCurveTo(130,481,130,551,265,531);ctx.stroke();
 // pond
 ctx.fillStyle='#4c7452';ctx.beginPath();ctx.ellipse(905,105,90,57,-.2,0,Math.PI*2);ctx.fill();
 const g=ctx.createRadialGradient(895,90,5,905,105,90);g.addColorStop(0,'#8dc4b0');g.addColorStop(1,'#477f82');ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(905,101,77,44,-.2,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#c1d5a0';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(905,101,77,44,-.2,0,Math.PI*2);ctx.stroke();
 for(let i=0;i<8;i++){let x=rand(i+900)*W,y=rand(i+990)*H;if((x>790&&y<175)||(x<5)||(x>W-5))continue;drawFlower(x,y,i)}
 drawTree(66,96,1.1);drawTree(945,500,.9);drawTree(70,420,.7);drawTree(835,580,.8);
 // fence
 ctx.strokeStyle='#72563a';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(135,40);ctx.lineTo(850,40);ctx.moveTo(135,40);ctx.lineTo(135,650);ctx.moveTo(850,40);ctx.lineTo(850,650);ctx.stroke();
 ctx.strokeStyle='#c09a66';ctx.lineWidth=3;for(let x=140;x<850;x+=48){ctx.beginPath();ctx.moveTo(x,31);ctx.lineTo(x,50);ctx.stroke()}
}
function drawFlower(x,y,i){ctx.fillStyle=i%2?'#e9d28a':'#e7a7a0';for(let k=0;k<5;k++){ctx.beginPath();ctx.arc(x+Math.cos(k*1.256)*4,y+Math.sin(k*1.256)*4,2.5,0,7);ctx.fill()}ctx.fillStyle='#f4df91';ctx.beginPath();ctx.arc(x,y,2.2,0,7);ctx.fill()}
function drawTree(x,y,scale){ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.fillStyle='#6d5036';ctx.fillRect(-6,0,12,36);const sway=Math.sin(visualTime*1.35+x*.018)*2.1;for(let i=0;i<3;i++){ctx.fillStyle=['#355b3b','#426d42','#527b49'][i];ctx.beginPath();ctx.arc((i-1)*14+sway,-8-i*8,25-i*3,0,7);ctx.fill()}ctx.restore()}
function drawPlot(p,i){
 const col=i%COLS,row=Math.floor(i/COLS),x=165+col*67,y=91+row*67;
 // ground shadow and raised border
 rounded(x-2,y+3,63,61,9,'#304c35aa');rounded(x,y,59,58,8,'#a0b878');
 rounded(x+3,y+3,53,52,6,p.tilled?'#8a6340':'#6f9857');
 if(p.tilled){
  rounded(x+5,y+5,49,48,5,p.water?'#70583e':'#79583a');
  ctx.strokeStyle='#b78a59';ctx.lineWidth=2;
  for(let r=0;r<4;r++){ctx.beginPath();ctx.moveTo(x+9,y+10+r*11);ctx.quadraticCurveTo(x+28,y+7+r*11,x+50,y+10+r*11);ctx.stroke()}
  if(p.water){ctx.fillStyle='#78b4c0aa';for(let k=0;k<4;k++){ctx.beginPath();ctx.ellipse(x+13+k*11,y+15+(k%2)*19,5,2,0,0,7);ctx.fill()}}
 }
 if(p.crop)drawCrop(x+29,y+29,p.age,p.water,p.kind);
 if(i===hoverPlot){ctx.strokeStyle='#fff3b0';ctx.lineWidth=2.5;ctx.strokeRect(x+1,y+1,57,56)}
 else if(!p.tilled){for(let k=0;k<3;k++){ctx.fillStyle='#c4d58a77';ctx.beginPath();ctx.arc(x+12+k*16,y+12+(k%2)*29,2,0,7);ctx.fill()}}
}
function drawCrop(x,y,age,water,kind='wheat'){
 const crop=CROPS[kind]||CROPS.wheat,mature=age>=crop.days;
 const growth=Math.min(1,(age+1)/(crop.days+1)),height=10+growth*22,sway=Math.sin(visualTime*2.15+x*.045)*2.1*growth;
 ctx.strokeStyle='#315e37';ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y+13);ctx.quadraticCurveTo(x-2+sway,y-height/2,x+sway,y-height);ctx.stroke();
 for(let side of [-1,1]){ctx.fillStyle=mature?'#d4b84f':'#83bd59';ctx.beginPath();ctx.ellipse(x+side*7+sway*.55,y-height*.55,8*growth,4*growth,side*.5+sway*.015,0,Math.PI*2);ctx.fill()}
 if(mature){ctx.fillStyle=crop.color;ctx.beginPath();if(kind==='pumpkin'){ctx.ellipse(x,y-height-2,9,7,0,0,Math.PI*2)}else if(kind==='carrot'){ctx.moveTo(x,y-height-10);ctx.lineTo(x+7,y-height+3);ctx.lineTo(x-7,y-height+3);ctx.closePath()}else{ctx.ellipse(x,y-height-2,8,5,-.3,0,Math.PI*2)}ctx.fill();ctx.fillStyle='#fff0ad';ctx.beginPath();ctx.arc(x-2,y-height-4,2,0,7);ctx.fill()}
 if(water){ctx.fillStyle='#c2e8e7';ctx.beginPath();ctx.arc(x+14,y-13,3,0,7);ctx.fill()}
}
function draw(){
 ctx.clearRect(0,0,W,H);drawBackground();
 for(let i=0;i<80;i++)drawPlot(game.plots[i],i);
 drawAnimalPen();
 // small shed
 rounded(25,245,91,78,8,'#674b35');rounded(18,234,105,29,5,'#8d593b');ctx.fillStyle='#d6b77a';ctx.beginPath();ctx.moveTo(12,245);ctx.lineTo(70,205);ctx.lineTo(128,245);ctx.closePath();ctx.fill();rounded(55,278,27,45,4,'#392f25');ctx.fillStyle='#e9d4a0';ctx.fillRect(87,273,13,13);
 // scarecrow
 ctx.strokeStyle='#5b4530';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(930,270);ctx.lineTo(930,330);ctx.moveTo(903,288);ctx.lineTo(957,288);ctx.stroke();ctx.fillStyle='#c6a56d';ctx.beginPath();ctx.arc(930,262,13,0,7);ctx.fill();ctx.fillStyle='#4b6240';ctx.fillRect(918,248,24,5);
 drawWeatherEffects();drawEffects();
 if(nightFade>0){ctx.fillStyle='rgba(12,18,48,'+(nightFade*.24)+')';ctx.fillRect(0,0,W,H)}
 updateStats();
}
function updateStats(){document.querySelector('#money').textContent=game.money;document.querySelector('#seeds').textContent=game.seeds;document.querySelector('#stock').textContent=game.stock;document.querySelector('#planted').textContent=game.plots.filter(p=>p.crop).length+'/80'}
function say(t){msg.innerHTML='<span>✦</span> '+t}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(v=>v.classList.toggle('active',v===b));say(({hoe:'اختر أرضاً لتهيئة التربة وحرثها.',plant:'ازرع البذور في التربة المحروثة.',water:'اسقِ نباتاتك حتى تنضج.',harvest:'اجمع المحاصيل الذهبية الناضجة.'})[mode])}));
function plotIndexFromPointer(e){const rect=canvas.getBoundingClientRect(),px=(e.clientX-rect.left)*W/rect.width,py=(e.clientY-rect.top)*H/rect.height,col=Math.floor((px-165)/67),row=Math.floor((py-91)/67);return col>=0&&col<10&&row>=0&&row<8?row*10+col:-1}
function performPlotAction(index){
 if(index<0){say('اختر إحدى قطع الأرض داخل الحقل.');return}
 lastDraggedPlot=index;
 const p=game.plots[index],before={tilled:p.tilled,crop:p.crop,water:p.water,age:p.age};
 let t='لا يمكن تنفيذ هذه العملية الآن.';
 if(mode==='hoe'&&!p.crop){p.tilled=true;p.water=currentWeather().key==='rainy'?1:0;t='تم حرث الأرض وتجهيزها للزراعة.'}
 if(mode==='plant'&&p.tilled&&!p.crop&&game.seeds>0){p.crop=true;p.age=0;p.water=currentWeather().key==='rainy'||p.water?1:0;p.kind=game.activeCrop;game.seeds--;t='زرعت '+CROPS[p.kind].name+'. اسقها مرة كل يوم لتنمو.'}
 if(mode==='water'){if(!p.crop)t='لا توجد نبتة في هذه القطعة.';else if(isRipe(p))t='هذا المحصول ناضج وجاهز للحصاد.';else if(p.water)t='هذه النبتة مسقية بالفعل لهذا اليوم.';else{p.water=1;t='تم سقي النبتة. ستنمو عند الانتقال إلى اليوم التالي.'}}
 if(mode==='harvest'&&isRipe(p)){const harvested=CROPS[p.kind]||CROPS.wheat;p.crop=false;p.age=0;p.water=0;game.stock++;game.stockValue+=harvested.value;t='حصاد '+harvested.name+' بنجاح! قيمته '+harvested.value+' ذهب.';spawnFloatingText(index,'+'+harvested.value+' ذهب')}
 if(p.tilled!==before.tilled||p.crop!==before.crop||p.water!==before.water||p.age!==before.age){const color=mode==='water'?'#8fd0e0':mode==='plant'?'#d9c48a':mode==='harvest'?'#e9c46a':'#b78a59';spawnPlotEffect(index,color,mode==='harvest'?22:14)}
 say(t);draw();renderFarmLife();persistGame();
}
canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;pointerIsDown=true;lastDraggedPlot=-1;canvas.setPointerCapture?.(e.pointerId);hoverPlot=plotIndexFromPointer(e);performPlotAction(hoverPlot)});
canvas.addEventListener('pointermove',e=>{hoverPlot=plotIndexFromPointer(e);if(pointerIsDown&&hoverPlot!==lastDraggedPlot)performPlotAction(hoverPlot)});
window.addEventListener('pointerup',()=>{pointerIsDown=false;lastDraggedPlot=-1});
window.addEventListener('pointercancel',()=>{pointerIsDown=false;lastDraggedPlot=-1});
canvas.addEventListener('pointerleave',()=>{if(!pointerIsDown)hoverPlot=-1});
document.querySelector('#sell').onclick=()=>{if(game.stock){const earned=game.stockValue||game.stock*8;game.money+=earned;say('تم بيع '+game.stock+' من المحاصيل مقابل '+earned+' قطعة ذهبية.');game.stock=0;game.stockValue=0}else say('مخزنك فارغ. ازرع واحصد أولاً.');draw()};
document.querySelectorAll('[data-crop]').forEach(button=>button.addEventListener('click',()=>{game.activeCrop=button.dataset.crop;document.querySelectorAll('[data-crop]').forEach(b=>b.classList.toggle('active',b===button));say('المحصول المختار: '+CROPS[game.activeCrop].name+'. ازرعه في أرض محروثة.');}));
document.querySelector('#buySeeds').onclick=()=>{if(game.money<15){say('تحتاج إلى 15 قطعة ذهبية لشراء حزمة البذور.');return}game.money-=15;game.seeds+=5;say('اشتريت 5 بذور جديدة. اختر المحصول وابدأ الزراعة.');draw()};
document.querySelector('#save').onclick=()=>{try{localStorage.setItem('terra-verde-save',JSON.stringify(game));say('تم حفظ تقدم مزرعتك على هذا الحاسوب بنجاح.')}catch{say('تعذر الحفظ على هذا الجهاز.')}};
// Initial rendering starts after weather and livestock systems are initialized.

function drawChicken(x,y,motion,index){
 const walk=motion.walk||0,peck=motion.peck||0,blink=motion.blink||0;
 const moving=motion.moving?1:0,step=Math.sin(walk),bob=moving?Math.abs(step)*1.7:Math.sin(visualTime*2.1+index)*.45;
 const headDip=peck>0?Math.sin((1-peck)*Math.PI)*7:0;
 ctx.save();ctx.translate(x,y+bob);ctx.scale(motion.dir||1,1);
 // Shadow and two animated feet.
 ctx.fillStyle='#392b1d55';ctx.beginPath();ctx.ellipse(0,8,15,3.2,0,0,Math.PI*2);ctx.fill();
 for(let leg=0;leg<2;leg++){
  const phase=walk+leg*Math.PI, lift=moving?Math.max(0,Math.sin(phase))*3.2:0, swing=moving?Math.cos(phase)*3.5:0;
  ctx.strokeStyle='#c87936';ctx.lineWidth=2.2;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo((leg?5:-5),-1);ctx.lineTo((leg?5:-5)+swing,4-lift);ctx.stroke();
  ctx.beginPath();ctx.moveTo((leg?5:-5)+swing,4-lift);ctx.lineTo((leg?5:-5)+swing+4,5-lift);ctx.moveTo((leg?5:-5)+swing,4-lift);ctx.lineTo((leg?5:-5)+swing-2,6-lift);ctx.stroke();
 }
 // Tail feathers, body and layered wing.
 ctx.fillStyle='#f0e5c9';ctx.beginPath();ctx.moveTo(-12,-7);ctx.quadraticCurveTo(-23,-18,-24,-12);ctx.quadraticCurveTo(-22,-5,-14,-2);ctx.closePath();ctx.fill();
 ctx.fillStyle='#d9c7a5';ctx.beginPath();ctx.ellipse(-15,-7,5,3,-.45,0,Math.PI*2);ctx.fill();
 const body=ctx.createLinearGradient(-13,-20,13,5);body.addColorStop(0,'#fff8e8');body.addColorStop(1,'#d9c8a7');
 ctx.fillStyle=body;ctx.beginPath();ctx.ellipse(-1,-8,17,11,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#e9dcc2';ctx.beginPath();ctx.ellipse(1,-8,10,7,-.25,0,Math.PI*2);ctx.fill();
 const flap=moving?Math.sin(walk*2.1)*.16:Math.sin(visualTime*1.5+index)*.025;
 ctx.save();ctx.translate(-3,-9);ctx.rotate(flap);ctx.fillStyle='#e6d6b9';ctx.beginPath();ctx.ellipse(0,0,10,6,.15,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#c8b795';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(-5,1);ctx.quadraticCurveTo(0,3,6,-1);ctx.stroke();ctx.restore();
 // Neck, head, comb, beak and expressive eye.
 ctx.fillStyle='#f5ecd9';ctx.beginPath();ctx.ellipse(10,-16+headDip*.25,6.5,8,0,0,Math.PI*2);ctx.fill();
 ctx.save();ctx.translate(13,-21+headDip);ctx.rotate(peck>0?.2:Math.sin(visualTime*1.7+index)*.025);
 ctx.fillStyle='#fff4df';ctx.beginPath();ctx.arc(0,0,7.1,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#d94e43';ctx.beginPath();ctx.moveTo(-4,-6);ctx.quadraticCurveTo(-8,-13,-3,-12);ctx.quadraticCurveTo(0,-14,1,-8);ctx.quadraticCurveTo(6,-12,6,-6);ctx.closePath();ctx.fill();
 ctx.fillStyle='#e9a13f';ctx.beginPath();ctx.moveTo(6,-1);ctx.lineTo(14,2);ctx.lineTo(6,4);ctx.closePath();ctx.fill();
 ctx.fillStyle='#3b3028';ctx.beginPath();ctx.arc(2,-1,1.25,0,Math.PI*2);ctx.fill();
 if(blink>0){ctx.strokeStyle='#4a382d';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(.5,-1);ctx.lineTo(3.5,-1);ctx.stroke()}
 ctx.fillStyle='#e88b78';ctx.beginPath();ctx.arc(3,4,1.7,0,Math.PI*2);ctx.fill();
 ctx.restore();ctx.restore();
}
function drawAnimalPen(){
 const animals=Array.isArray(game.animals)?game.animals:[];
 rounded(844,337,143,116,10,'#6e573b');rounded(850,343,131,104,7,'#b18a58');
 ctx.strokeStyle='#765331';ctx.lineWidth=6;ctx.strokeRect(844,337,143,116);
 ctx.strokeStyle='#d2b17a';ctx.lineWidth=3;
 for(let x=856;x<985;x+=24){ctx.beginPath();ctx.moveTo(x,337);ctx.lineTo(x,453);ctx.stroke()}
 ctx.beginPath();ctx.moveTo(844,372);ctx.lineTo(987,372);ctx.moveTo(844,419);ctx.lineTo(987,419);ctx.stroke();
 ctx.fillStyle='#fff0c7';ctx.font='bold 12px Tahoma';ctx.textAlign='center';ctx.fillText('الحظيرة',915,330);
 animals.slice(0,8).forEach((animal,index)=>{
  const motion=animalMotion[index]||{x:866+(index%3)*47,y:393+Math.floor(index/3)*39,dir:1};
  if(animal.type==='chicken'){drawChicken(motion.x,motion.y,motion,index);return}
  ctx.font='27px "Segoe UI Emoji",sans-serif';ctx.textAlign='center';
  ctx.fillStyle='#0004';ctx.beginPath();ctx.ellipse(motion.x,motion.y+7,12,3,0,0,Math.PI*2);ctx.fill();
  ctx.save();ctx.translate(motion.x,motion.y+Math.sin(visualTime*7+index)*1.8);ctx.scale(motion.dir||1,1);ctx.fillText(ANIMAL_TYPES[animal.type].icon,0,0);ctx.restore();
 });
 if(!animals.length)drawChicken(914,405,{dir:1,walk:0,peck:0,blink:0,moving:false},0);
}
// Livestock, calendar and weather systems (backward-compatible with older saves).
const SEASONS=[{name:'الربيع',icon:'🌷'},{name:'الصيف',icon:'☀️'},{name:'الخريف',icon:'🍂'},{name:'الشتاء',icon:'❄️'}];
const WEATHER=[{key:'sunny',name:'مشمس',icon:'☀️',temp:24},{key:'cloudy',name:'غائم',icon:'⛅',temp:19},{key:'rainy',name:'ممطر',icon:'🌧️',temp:16},{key:'windy',name:'عاصف',icon:'🌬️',temp:21}];
const ANIMAL_TYPES={
 chicken:{name:'دجاجة',icon:'🐔',cost:60,product:'eggs',productName:'بيض',price:12,feed:1},
 cow:{name:'بقرة',icon:'🐄',cost:180,product:'milk',productName:'حليب',price:28,feed:2},
 sheep:{name:'خروف',icon:'🐑',cost:130,product:'wool',productName:'صوف',price:20,feed:1}
};
game.day=Number.isInteger(game.day)&&game.day>0?game.day:1;
game.seasonIndex=Number.isInteger(game.seasonIndex)?((game.seasonIndex%4)+4)%4:0;
game.animals=Array.isArray(game.animals)?game.animals:[];
game.feed=Number.isFinite(game.feed)?game.feed:0;
game.animalGoods=game.animalGoods&&typeof game.animalGoods==='object'?{eggs:0,milk:0,wool:0,...game.animalGoods}:{eggs:0,milk:0,wool:0};
game.animals=game.animals.filter(a=>ANIMAL_TYPES[a.type]).map(a=>({...a,fedToday:!!a.fedToday}));
function persistGame(){try{localStorage.setItem('terra-verde-save',JSON.stringify(game))}catch(error){console.warn('Save failed',error)}}
function currentWeather(){return WEATHER[(game.day*7+game.seasonIndex*3)%WEATHER.length]}
const animalMotion=[];
function syncAnimalMotion(){while(animalMotion.length<game.animals.length){const x=865+Math.random()*105,y=360+Math.random()*78;animalMotion.push({x,y,tx:x,ty:y,vx:0,vy:0,wait:Math.random()*1.5,dir:1,walk:Math.random()*6,peck:0,peckWait:1+Math.random()*3,blink:0,blinkWait:2+Math.random()*4})}animalMotion.length=game.animals.length}
function updateAnimalMotion(dt){
 syncAnimalMotion();
 animalMotion.forEach((a,index)=>{
  a.wait-=dt;a.peckWait-=dt;a.blinkWait-=dt;
  if(a.wait<=0){a.tx=858+Math.random()*118;a.ty=359+Math.random()*82;a.wait=2.2+Math.random()*3.2}
  if(a.peckWait<=0&&a.peck<=0){a.peck=1;a.peckWait=2.8+Math.random()*4}
  if(a.peck>0)a.peck=Math.max(0,a.peck-dt*2.4);
  if(a.blinkWait<=0){a.blink=.16;a.blinkWait=2.4+Math.random()*4}
  if(a.blink>0)a.blink=Math.max(0,a.blink-dt);
  const dx=a.tx-a.x,dy=a.ty-a.y,d=Math.hypot(dx,dy),moving=d>2.2&&!a.peck;
  const desiredX=moving?dx/d*19:0,desiredY=moving?dy/d*19:0;
  a.vx+=(desiredX-a.vx)*Math.min(1,dt*4.8);a.vy+=(desiredY-a.vy)*Math.min(1,dt*4.8);
  a.x+=a.vx*dt;a.y+=a.vy*dt;
  a.moving=Math.hypot(a.vx,a.vy)>3;
  if(a.moving)a.walk+=dt*10.5;
  if(Math.abs(a.vx)>.5)a.dir=a.vx>=0?1:-1;
  if(d<3){a.vx*=.85;a.vy*=.85}
 });
}
function drawWeatherEffects(){const weather=currentWeather(),winter=game.seasonIndex===3;if(weather.key==='rainy'){ctx.fillStyle='#1c2c4a18';ctx.fillRect(0,0,W,H);if(!winter){ctx.strokeStyle='#d9eff0aa';ctx.lineWidth=1.2;for(const d of weatherDrops){ctx.beginPath();ctx.moveTo(d.x,d.y);ctx.lineTo(d.x+2,d.y-11*d.speed);ctx.stroke()}}else{ctx.fillStyle='#fff9';for(const d of weatherDrops){ctx.beginPath();ctx.arc(d.x,d.y,1.8*d.speed,0,Math.PI*2);ctx.fill()}}}if(weather.key==='cloudy'||weather.key==='rainy'){ctx.fillStyle='#253b3020';for(let i=0;i<3;i++){const x=(visualTime*13+i*430)%1400-180;ctx.beginPath();ctx.ellipse(x,105+i*175,130,42,0,0,Math.PI*2);ctx.fill()}}}
function drawEffects(){for(const p of particles){ctx.globalAlpha=Math.max(0,Math.min(1,p.life/p.max));ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;ctx.textAlign='center';ctx.font='bold 16px Tahoma';for(const f of floatingTexts){ctx.globalAlpha=Math.min(1,f.life);ctx.fillStyle='#fff2b0';ctx.shadowColor='#46351d';ctx.shadowBlur=5;ctx.fillText(f.text,f.x,f.y)}ctx.shadowBlur=0;ctx.globalAlpha=1}
function animateFarm(now){const dt=Math.min((now-(animateFarm.last||now))/1000,.05);animateFarm.last=now;visualTime+=dt;updateAnimalMotion(dt);for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.vy+=380*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.life<=0)particles.splice(i,1)}for(let i=floatingTexts.length-1;i>=0;i--){const f=floatingTexts[i];f.life-=dt;f.y-=28*dt;if(f.life<=0)floatingTexts.splice(i,1)}const rainy=currentWeather().key==='rainy';for(const d of weatherDrops){d.y+=(rainy?560:70)*d.speed*dt;d.x+=(rainy?-55:Math.sin(visualTime+d.speed*10)*7)*dt;if(d.y>H){d.y=-8;d.x=Math.random()*W}if(d.x<0)d.x=W}if(nightFade>0)nightFade=Math.max(0,nightFade-dt*.8);draw();requestAnimationFrame(animateFarm)}
function renderFarmLife(){
 const season=SEASONS[game.seasonIndex],weather=currentWeather();
 const seasonBox=document.querySelector('.season');
 if(seasonBox){seasonBox.querySelector('span').textContent=season.icon;seasonBox.querySelector('b').textContent=season.name;seasonBox.querySelector('small').textContent='اليوم '+game.day+' · السنة '+(Math.floor((game.day-1)/28)+1)}
 const weatherBox=document.querySelector('.weather');
 if(weatherBox){weatherBox.querySelector('span').textContent=weather.icon;weatherBox.querySelector('b').textContent=weather.temp+'°';weatherBox.querySelector('small').textContent=weather.name}
 const dayLabel=document.querySelector('#farmDay');if(dayLabel)dayLabel.textContent='اليوم '+game.day+' · '+season.name;
 const animalList=document.querySelector('#animalList');
 if(animalList){
  animalList.innerHTML='';
  if(!game.animals.length)animalList.innerHTML='<p class="empty-animals">لم تشترِ حيوانات بعد. ابدأ بدجاجة صغيرة!</p>';
  game.animals.forEach((animal,index)=>{
   const type=ANIMAL_TYPES[animal.type],card=document.createElement('div');card.className='animal-card';
   const status=animal.fedToday?'تم إطعامها اليوم ✓':'تنتظر الطعام';
   card.innerHTML='<span class="animal-icon">'+type.icon+'</span><div class="animal-info"><b>'+type.name+' #'+(index+1)+'</b><small>'+status+'</small></div>';
   animalList.appendChild(card);
  });
 }
 const animalCount=document.querySelector('#animalCount');if(animalCount)animalCount.textContent=game.animals.length;
 const feedCount=document.querySelector('#feedCount');if(feedCount)feedCount.textContent=game.feed;
 const goods=document.querySelector('#animalGoods');if(goods)goods.textContent='🥚 '+game.animalGoods.eggs+'　🥛 '+game.animalGoods.milk+'　🧶 '+game.animalGoods.wool;
 const dayButton=document.querySelector('#nextDay');if(dayButton)dayButton.textContent='🌅 إنهاء اليوم والانتقال لليوم التالي';
}
function buyAnimal(type){
 const animal=ANIMAL_TYPES[type];if(!animal)return;
 if(game.money<animal.cost){say('تحتاج إلى '+animal.cost+' قطعة ذهبية لشراء '+animal.name+'.');return}
 game.money-=animal.cost;game.animals.push({type,fedToday:false});say('أصبحت '+animal.name+' جزءاً من مزرعتك! اشترِ العلف واعتنِ بها.');draw();renderFarmLife();persistGame();
}
document.querySelectorAll('[data-buy-animal]').forEach(button=>button.addEventListener('click',()=>buyAnimal(button.dataset.buyAnimal)));
document.querySelector('#buyFeed')?.addEventListener('click',()=>{
 if(game.money<20){say('تحتاج إلى 20 قطعة ذهبية لشراء العلف.');return}
 game.money-=20;game.feed+=5;say('اشتريت 5 وحدات من العلف.');draw();renderFarmLife();persistGame();
});
document.querySelector('#feedAnimals')?.addEventListener('click',()=>{
 const hungry=game.animals.filter(a=>!a.fedToday);
 if(!hungry.length){say(game.animals.length?'حيواناتك أكلت بالفعل اليوم.':'اشترِ حيواناً أولاً.');return}
 let fed=0;
 for(const animal of hungry){const cost=ANIMAL_TYPES[animal.type].feed;if(game.feed>=cost){game.feed-=cost;animal.fedToday=true;fed++}}
 if(fed){say('أطعمت '+fed+' من الحيوانات. ستنتج مواردها عند الانتقال إلى اليوم التالي.');}
 else say('العلف غير كافٍ. البقرة تحتاج وحدتين وبقية الحيوانات وحدة واحدة.');
 renderFarmLife();persistGame();
});
document.querySelector('#nextDay')?.addEventListener('click',()=>{
 if(!game.animals.length&&!game.plots.some(p=>p.crop)){say('ازرع أو اشترِ حيواناً قبل الانتقال إلى يوم جديد.');return}
 let produced=0,grown=0;
 // تنمو النبتة يوماً واحداً فقط إذا كانت مسقية خلال اليوم المنتهي.
 for(const plot of game.plots){
  if(plot.crop&&plot.water&&!isRipe(plot)){const crop=CROPS[plot.kind]||CROPS.wheat;plot.age=Math.min(crop.days,plot.age+1);grown++}
  plot.water=0;
 }
 for(const animal of game.animals){if(animal.fedToday){const type=ANIMAL_TYPES[animal.type];game.animalGoods[type.product]=(game.animalGoods[type.product]||0)+1;animal.fedToday=false;produced++}}
 game.day++;nightFade=1;
 if((game.day-1)%7===0)game.seasonIndex=(game.seasonIndex+1)%4;
 const weather=currentWeather();
 // المطر يسقي الأرض المحروثة تلقائياً لليوم الجديد.
 if(weather.key==='rainy')game.plots.forEach(plot=>{if(plot.tilled)plot.water=1});
 const cropNote=grown?' نمت '+grown+' من النباتات.':'';
 const animalNote=produced?' حصلت على '+produced+' منتج حيواني.':'';
 say('بدأ اليوم '+game.day+'! الطقس '+weather.name+'.'+cropNote+animalNote);
 draw();renderFarmLife();persistGame();
});
document.querySelector('#sellAnimalGoods')?.addEventListener('click',()=>{
 const prices={eggs:12,milk:28,wool:20},labels={eggs:'البيض',milk:'الحليب',wool:'الصوف'};
 let total=0,units=0;
 for(const key of Object.keys(prices)){total+=game.animalGoods[key]*prices[key];units+=game.animalGoods[key];game.animalGoods[key]=0}
 if(!units){say('لا توجد منتجات حيوانية للبيع حالياً.');return}
 game.money+=total;say('بعت '+units+' من المنتجات الحيوانية مقابل '+total+' قطعة ذهبية.');draw();renderFarmLife();persistGame();
});
renderFarmLife();
updateCropButtons();
draw();
requestAnimationFrame(animateFarm);
const lifeSaveButton=document.querySelector('#save');lifeSaveButton?.addEventListener('click',()=>{persistGame();renderFarmLife()});
setInterval(persistGame,15000);
window.addEventListener('beforeunload',persistGame);

// Desktop updater: only available in the installed Electron application.
const toast=document.querySelector('#updateToast'),updateText=document.querySelector('#updateText'),installButton=document.querySelector('#installUpdate');
function updateNotice(data){if(!data)return;updateText.textContent=data.message||'حالة التحديث';toast.classList.add('show');installButton.hidden=data.status!=='downloaded';if(data.status==='latest')setTimeout(()=>toast.classList.remove('show'),5000)}
if(window.terraDesktop){
 window.terraDesktop.onUpdateStatus(updateNotice);
 window.terraDesktop.onContentUpdateStatus(data=>{if(!data)return;updateText.textContent=data.message||'تحديث المحتوى';toast.classList.add('show');installButton.hidden=true;if(data.status==='latest')setTimeout(()=>toast.classList.remove('show'),5000)});
 applyLiveContent();
 document.querySelector('#checkUpdates').addEventListener('click',()=>window.terraDesktop.checkUpdates());
 installButton.addEventListener('click',()=>window.terraDesktop.installUpdate());
}else{
 document.querySelector('#checkUpdates').addEventListener('click',()=>{say('التحديث التلقائي يعمل في نسخة سطح المكتب المثبتة فقط.');});
}