const canvas=document.querySelector('#farm'),ctx=canvas.getContext('2d'),msg=document.querySelector('#msg');
const W=1000,H=650,COLS=10,ROWS=8,CW=100,CH=81.25;
let visualTime=0,hoverPlot=-1,nightFade=0,pointerIsDown=false,lastDraggedPlot=-1;
const particles=[],floatingTexts=[],weatherDrops=Array.from({length:115},()=>({x:Math.random()*W,y:Math.random()*H,speed:.7+Math.random()*.8}));
let mode='hoe';
const CROPS={wheat:{name:'القمح',emoji:'🌾',value:8,days:2,color:'#e7c45d'},carrot:{name:'الجزر',emoji:'🥕',value:14,days:3,color:'#e68b45'},pumpkin:{name:'القرع',emoji:'🎃',value:24,days:4,color:'#e98d3d'}};
function isRipe(plot){const crop=CROPS[plot.kind]||CROPS.wheat;return !!plot.crop&&plot.age>=crop.days}
function updateCropButtons(){document.querySelectorAll('[data-crop]').forEach(button=>{const crop=CROPS[button.dataset.crop];if(!crop)return;const name=button.querySelector('b'),details=button.querySelector('small');if(name)name.textContent=crop.name;if(details)details.textContent=crop.value+' ذهب · '+(crop.days===2?'يومان':crop.days+' أيام')})}
function spawnPlotEffect(index,color,count=14){const r=plotGeometry(index),x=r.x+r.w/2,y=r.y+r.h/2;for(let i=0;i<count;i++){const life=.65+Math.random()*.45;particles.push({x,y,vx:(Math.random()-.5)*145,vy:-45-Math.random()*125,life,max:life,color,r:1.5+Math.random()*2.5})}}
function spawnFloatingText(index,text){const r=plotGeometry(index);floatingTexts.push({x:r.x+r.w/2,y:r.y+12,text,life:1.1})}
let liveContentVersion='محلي';
async function applyLiveContent(){try{if(!window.terraDesktop)return;const data=await window.terraDesktop.getLiveContent();if(!data)return;if(data.crops&&typeof data.crops==='object'){for(const [key,value] of Object.entries(data.crops)){if(CROPS[key]&&value&&typeof value==='object'){Object.assign(CROPS[key],value);if(!Number.isInteger(CROPS[key].days)||CROPS[key].days<1)CROPS[key].days=({wheat:2,carrot:3,pumpkin:4})[key]}}}if(data.farmTitle)document.querySelector('.panel-heading h2').textContent=data.farmTitle;if(data.welcomeMessage)say(data.welcomeMessage);liveContentVersion=data.version||'محدث';const footer= document.querySelector('footer span:last-child');if(footer)footer.textContent='محتوى '+liveContentVersion;updateCropButtons();draw()}catch(error){console.warn('Live content could not be applied:',error)}}
const fresh=()=>({money:100,seeds:10,stock:0,stockValue:0,activeCrop:'wheat',day:1,seasonIndex:0,weather:'sunny',animals:[],feed:0,animalGoods:{eggs:0,milk:0,wool:0},plots:Array.from({length:80},()=>({tilled:false,crop:false,water:0,age:0,kind:'wheat'}))});
let game=fresh();
try{const saved=JSON.parse(localStorage.getItem('terra-verde-save'));if(saved&&Array.isArray(saved.plots)&&saved.plots.length===80)game={...fresh(),...saved,stockValue:Number.isFinite(saved.stockValue)?saved.stockValue:(saved.stock||0)*8,plots:saved.plots.map(p=>({...{tilled:false,crop:false,water:0,age:0,kind:'wheat'},...p,water:p.water?1:0,age:Number.isFinite(p.age)?(p.kind==='pumpkin'&&p.crop&&p.age>=3?4:p.age):0,kind:CROPS[p.kind]?p.kind:'wheat'}))}}catch{}
const rand=(n)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)};
function plotGeometry(index){const col=index%COLS,row=Math.floor(index/COLS);return{x:145+col*64+(col>=5?28:0),y:78+row*58+(row>=4?26:0),w:61,h:55}};
function rounded(x,y,w,h,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
function drawBackground(){
 const grass=ctx.createLinearGradient(0,0,0,H);grass.addColorStop(0,'#78965d');grass.addColorStop(.58,'#6e8d53');grass.addColorStop(1,'#58784a');ctx.fillStyle=grass;ctx.fillRect(0,0,W,H);
 for(let i=0;i<430;i++){const x=rand(i+1)*W,y=rand(i+511)*H;ctx.strokeStyle=i%4?'#d0d89a28':'#304d342b';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+2+rand(i+71)*4,y-1-rand(i+91)*3);ctx.stroke();if(i%7===0){ctx.fillStyle='#e0d29a55';ctx.beginPath();ctx.arc(x,y,1.2,0,Math.PI*2);ctx.fill()}}
 ctx.lineCap='round';ctx.lineJoin='round';
 ctx.strokeStyle='#94764f';ctx.lineWidth=36;ctx.beginPath();ctx.moveTo(-20,602);ctx.bezierCurveTo(100,600,118,574,145,574);ctx.stroke();
 ctx.strokeStyle='#c4a777';ctx.lineWidth=25;ctx.beginPath();ctx.moveTo(-20,598);ctx.bezierCurveTo(100,596,118,570,145,570);ctx.stroke();
 ctx.fillStyle='#8f7551';ctx.fillRect(466,62,34,520);ctx.fillRect(130,306,690,30);
 ctx.fillStyle='#c4a777';ctx.fillRect(471,62,24,520);ctx.fillRect(130,311,690,20);
 for(let i=0;i<52;i++){const x=rand(i+1200)*W,y=rand(i+1300)*H;if((x>460&&x<505)||(y>304&&y<339)){ctx.fillStyle=i%2?'#e0c99b88':'#6e5a4088';ctx.beginPath();ctx.ellipse(x,y,2+rand(i+1400)*2,1.2,rand(i)*2,0,Math.PI*2);ctx.fill()}}
 ctx.strokeStyle='#4b3828';ctx.lineWidth=10;ctx.strokeRect(128,62,694,518);
 ctx.strokeStyle='#b58b59';ctx.lineWidth=5;ctx.strokeRect(128,62,694,518);
 for(let x=140;x<818;x+=42){ctx.fillStyle='#765536';ctx.fillRect(x-3,55,6,17);ctx.fillRect(x-3,572,6,17)}
 for(let y=78;y<575;y+=43){ctx.fillStyle='#765536';ctx.fillRect(121,y-3,17,6);ctx.fillRect(814,y-3,17,6)}
 ctx.fillStyle='#4c6945';ctx.beginPath();ctx.ellipse(905,105,91,59,-.2,0,Math.PI*2);ctx.fill();
 const pond=ctx.createRadialGradient(890,86,4,905,105,92);pond.addColorStop(0,'#a4d2bd');pond.addColorStop(.55,'#6fa5a0');pond.addColorStop(1,'#3f7777');ctx.fillStyle=pond;ctx.beginPath();ctx.ellipse(905,101,77,44,-.2,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#c4d9b0';ctx.lineWidth=2.5;ctx.beginPath();ctx.ellipse(905,101,77,44,-.2,0,Math.PI*2);ctx.stroke();
 for(let i=0;i<9;i++){const x=830+i*18,y=95+Math.sin(i*1.7)*37;ctx.strokeStyle='#52734a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y+8);ctx.lineTo(x-3,y-5);ctx.stroke();ctx.fillStyle='#a4b978';ctx.beginPath();ctx.ellipse(x-5,y-4,5,2,-.5,0,Math.PI*2);ctx.fill()}
 for(let i=0;i<14;i++){const x=rand(i+900)*W,y=rand(i+990)*H;if((x>790&&y<175)||(x>125&&x<830&&y>55&&y<585)||(x<5)||(x>W-5))continue;drawFlower(x,y,i)}
 drawTree(66,96,1.1);drawTree(945,500,.9);drawTree(70,420,.7);drawTree(835,580,.8);
 for(let i=0;i<18;i++){const x=rand(i+1700)*W,y=rand(i+1800)*H;if(x>125&&x<830&&y>55&&y<590)continue;ctx.fillStyle=i%2?'#416641':'#527b49';ctx.beginPath();ctx.arc(x,y,8+rand(i+1900)*7,0,Math.PI*2);ctx.fill()}
 for(let i=0;i<7;i++){const x=35+i*17,y=360+Math.sin(i*.7)*5;ctx.fillStyle='#b9a17a';ctx.beginPath();ctx.ellipse(x,y,6,3,0,0,Math.PI*2);ctx.fill()}
}
function drawFlower(x,y,i){ctx.fillStyle=i%2?'#e9d28a':'#e7a7a0';for(let k=0;k<5;k++){ctx.beginPath();ctx.arc(x+Math.cos(k*1.256)*4,y+Math.sin(k*1.256)*4,2.5,0,7);ctx.fill()}ctx.fillStyle='#f4df91';ctx.beginPath();ctx.arc(x,y,2.2,0,7);ctx.fill()}
function drawTree(x,y,scale){ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.fillStyle='#6d5036';ctx.fillRect(-6,0,12,36);const sway=Math.sin(visualTime*1.35+x*.018)*2.1;for(let i=0;i<3;i++){ctx.fillStyle=['#355b3b','#426d42','#527b49'][i];ctx.beginPath();ctx.arc((i-1)*14+sway,-8-i*8,25-i*3,0,7);ctx.fill()}ctx.restore()}
function drawPlot(p,i){
 const r=plotGeometry(i),x=r.x,y=r.y,w=r.w,h=r.h;
 rounded(x-1,y+3,w+2,h+2,5,'#31472e88');
 const soil=ctx.createLinearGradient(x,y,x,y+h);
 if(p.water){soil.addColorStop(0,'#59452f');soil.addColorStop(1,'#493a2b')}
 else if(p.tilled){soil.addColorStop(0,'#936c45');soil.addColorStop(1,'#765337')}
 else{soil.addColorStop(0,'#866342');soil.addColorStop(1,'#6e5038')}
 rounded(x,y,w,h,4,soil);
 for(let k=0;k<9;k++){const sx=x+5+rand(i*31+k)*(w-10),sy=y+5+rand(i*47+k)*(h-10);ctx.fillStyle=p.water?'#b7a17a55':k%3?'#d1a16b55':'#4c382b55';ctx.beginPath();ctx.ellipse(sx,sy,1.2+rand(k+i)*1.3,.8,rand(k)*2,0,Math.PI*2);ctx.fill()}
 ctx.lineCap='round';
 for(let line=0;line<4;line++){const yy=y+8+line*12;ctx.strokeStyle=p.tilled?(p.water?'#a68a65':'#c0925f'):'#a77e55';ctx.globalAlpha=p.tilled?.78:.34;ctx.lineWidth=p.tilled?2.2:1.1;ctx.beginPath();ctx.moveTo(x+5,yy+1);ctx.quadraticCurveTo(x+w*.48,yy-2,x+w-5,yy+1);ctx.stroke();if(p.tilled){ctx.strokeStyle='#4d392a';ctx.globalAlpha=.28;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+6,yy+4);ctx.quadraticCurveTo(x+w*.5,yy+1,x+w-6,yy+4);ctx.stroke()}}
 ctx.globalAlpha=1;
 if(!p.tilled&&!p.crop){for(let k=0;k<3;k++){const wx=x+10+rand(i*13+k)*(w-20),wy=y+9+rand(i*19+k)*(h-18);ctx.strokeStyle='#a8c078';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(wx,wy+3);ctx.lineTo(wx-2,wy-2);ctx.moveTo(wx,wy+3);ctx.lineTo(wx+3,wy-1);ctx.stroke()}}
 if(p.water){ctx.fillStyle='#91c7c477';ctx.beginPath();ctx.ellipse(x+13,y+h-10,7,2.2,-.2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d8eee477';ctx.beginPath();ctx.ellipse(x+13,y+h-10,3,1,0,0,Math.PI*2);ctx.fill()}
 if(p.crop){ctx.fillStyle='#4f3a2b66';ctx.beginPath();ctx.ellipse(x+w/2,y+h*.62,13,4,0,0,Math.PI*2);ctx.fill();drawCrop(x+w/2,y+h/2,p.age,p.water,p.kind)}
 ctx.strokeStyle='#d0a57499';ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-1,h-1);
 if(i===hoverPlot){ctx.strokeStyle='#fff0b0';ctx.lineWidth=3;ctx.strokeRect(x+1.5,y+1.5,w-3,h-3);ctx.fillStyle='#fff0b0';ctx.beginPath();ctx.arc(x+w-5,y+5,2.2,0,Math.PI*2);ctx.fill()}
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
function plotIndexFromPointer(e){const rect=canvas.getBoundingClientRect(),px=(e.clientX-rect.left)*W/rect.width,py=(e.clientY-rect.top)*H/rect.height;for(let i=0;i<80;i++){const r=plotGeometry(i);if(px>=r.x&&px<=r.x+r.w&&py>=r.y&&py<=r.y+r.h)return i}return -1}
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

function drawAnimalPen(){
 const animals=Array.isArray(game.animals)?game.animals:[];
 rounded(844,337,143,116,10,'#6e573b');rounded(850,343,131,104,7,'#b18a58');
 ctx.strokeStyle='#765331';ctx.lineWidth=6;ctx.strokeRect(844,337,143,116);
 ctx.strokeStyle='#d2b17a';ctx.lineWidth=3;
 for(let x=856;x<985;x+=24){ctx.beginPath();ctx.moveTo(x,337);ctx.lineTo(x,453);ctx.stroke()}
 ctx.beginPath();ctx.moveTo(844,372);ctx.lineTo(987,372);ctx.moveTo(844,419);ctx.lineTo(987,419);ctx.stroke();
 ctx.fillStyle='#fff0c7';ctx.font='bold 12px Tahoma';ctx.textAlign='center';ctx.fillText('الحظيرة',915,330);
 animals.slice(0,8).forEach((animal,index)=>{
  const motion=animalMotion[index]||{x:866+(index%3)*47,y:393+Math.floor(index/3)*39};
  ctx.font='27px "Segoe UI Emoji",sans-serif';ctx.textAlign='center';
  ctx.fillStyle='#0004';ctx.beginPath();ctx.ellipse(motion.x,motion.y+7,12,3,0,0,Math.PI*2);ctx.fill();
  ctx.save();ctx.translate(motion.x,motion.y+Math.sin(visualTime*7+index)*1.8);ctx.scale(motion.dir||1,1);ctx.fillText(ANIMAL_TYPES[animal.type].icon,0,0);ctx.restore();
 });
 if(!animals.length){ctx.font='22px "Segoe UI Emoji",sans-serif';ctx.fillText('🐔',914,405)}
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
function syncAnimalMotion(){while(animalMotion.length<game.animals.length){const x=865+Math.random()*105,y=360+Math.random()*78;animalMotion.push({x,y,tx:x,ty:y,wait:Math.random()*2,dir:1})}animalMotion.length=game.animals.length}
function updateAnimalMotion(dt){syncAnimalMotion();animalMotion.forEach(a=>{a.wait-=dt;if(a.wait<=0){a.tx=858+Math.random()*118;a.ty=359+Math.random()*82;a.wait=2+Math.random()*3}const dx=a.tx-a.x,dy=a.ty-a.y,d=Math.hypot(dx,dy),speed=d>3?17:0;a.x+=(d?dx/d*speed:0)*dt;a.y+=(d?dy/d*speed:0)*dt;if(Math.abs(dx)>1)a.dir=dx>=0?1:-1})}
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
const toast=document.querySelector('#updateToast'),updateText=document.querySelector('#updateText'),installButton=document.querySelector('#installUpdate'),applyRuntimeButton=document.querySelector('#applyRuntimeUpdate');
function updateNotice(data){if(!data)return;updateText.textContent=data.message||'حالة التحديث';toast.classList.add('show');installButton.hidden=data.status!=='downloaded';if(data.status==='latest')setTimeout(()=>toast.classList.remove('show'),5000)}
if(window.terraDesktop){
 window.terraDesktop.onUpdateStatus(updateNotice);
 window.terraDesktop.onRuntimeUpdateStatus(data=>{
  if(!data)return;
  updateText.textContent=data.message||'تحديث ميزات اللعبة';
  toast.classList.add('show');
  applyRuntimeButton.hidden=data.status!=='downloaded';
 });
 applyRuntimeButton?.addEventListener('click',()=>{
  persistGame();
  updateText.textContent='جارٍ تطبيق التحسينات وإعادة تحميل اللعبة...';
  applyRuntimeButton.disabled=true;
  setTimeout(()=>window.location.reload(),350);
 });
 window.terraDesktop.onContentUpdateStatus(data=>{if(!data)return;updateText.textContent=data.message||'تحديث المحتوى';toast.classList.add('show');installButton.hidden=true;if(data.status==='latest')setTimeout(()=>toast.classList.remove('show'),5000)});
 applyLiveContent();
 document.querySelector('#checkUpdates').addEventListener('click',()=>window.terraDesktop.checkUpdates());
 installButton.addEventListener('click',()=>window.terraDesktop.installUpdate());
}else{
 document.querySelector('#checkUpdates').addEventListener('click',()=>{say('التحديث التلقائي يعمل في نسخة سطح المكتب المثبتة فقط.');});
}

/* Terra Verde 1.0.2 — premium farm-life layer */
(function installTerraFarmUpgrade(){
 'use strict';
 if(window.__terraFarmUpgrade102)return;
 window.__terraFarmUpgrade102=true;
 const chickenNames=['لوزة','قمرة','فستقة','ريشة','سمسمة','بياض'];
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 game.animals.forEach((a,i)=>{if(a.type==='chicken'){a.name=a.name||chickenNames[i%chickenNames.length];a.bond=Number.isFinite(a.bond)?a.bond:0;a.mood=Number.isFinite(a.mood)?a.mood:78;a.hunger=Number.isFinite(a.hunger)?a.hunger:25;}});
 const originalCrop=drawCrop;
 drawCrop=function(x,y,age,water,kind='wheat'){
  const crop=CROPS[kind]||CROPS.wheat,progress=clamp((age+1)/(crop.days+1),.12,1),ripe=age>=crop.days;
  const sway=Math.sin(visualTime*1.65+x*.037)*1.6*progress;
  ctx.save();
  ctx.translate(x,y);
  ctx.fillStyle='#263b2580';ctx.beginPath();ctx.ellipse(0,12,13,3.5,0,0,Math.PI*2);ctx.fill();
  if(kind==='wheat'){
   const h=9+progress*25;
   ctx.strokeStyle='#3f713d';ctx.lineWidth=2.5;ctx.lineCap='round';
   for(let s=-1;s<=1;s++){ctx.beginPath();ctx.moveTo(s*2,10);ctx.quadraticCurveTo(s*3+sway,1,s*3+sway,-h);ctx.stroke();
    for(let k=1;k<=Math.max(1,Math.ceil(progress*3));k++){const yy=8-k*(h/4);ctx.fillStyle=ripe?'#d7bd63':'#76b65a';ctx.beginPath();ctx.ellipse(s*3+sway+(k%2?5:-5),yy,6,2.7,s*.5,0,Math.PI*2);ctx.fill()}
   }
   if(ripe){for(let k=-1;k<=1;k++){ctx.strokeStyle='#d6b65b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(k*3+sway,-h+3);ctx.lineTo(k*3+sway+2,-h-7);ctx.stroke();ctx.fillStyle='#e8d17b';ctx.beginPath();ctx.ellipse(k*3+sway+2,-h-6,2.5,5,.2,0,Math.PI*2);ctx.fill()}}
  }else if(kind==='carrot'){
   const h=8+progress*20;
   ctx.strokeStyle='#397343';ctx.lineWidth=2.5;ctx.lineCap='round';
   for(let k=0;k<5;k++){const a=-1.35+k*.67,len=(7+progress*9)*(k===2?1:.8);ctx.beginPath();ctx.moveTo(0,5);ctx.quadraticCurveTo(Math.cos(a)*len*.5+sway,-h*.55,Math.cos(a)*len+sway,-h);ctx.stroke();ctx.fillStyle=ripe?'#73a94b':'#83c05c';ctx.beginPath();ctx.ellipse(Math.cos(a)*len*.72+sway,-h*.75,4,2.1,a,0,Math.PI*2);ctx.fill()}
   if(ripe){ctx.fillStyle='#ed8a3c';ctx.beginPath();ctx.moveTo(-6,0);ctx.quadraticCurveTo(-7,8,0,13);ctx.quadraticCurveTo(7,8,6,0);ctx.closePath();ctx.fill();ctx.fillStyle='#ffbf75';ctx.fillRect(-3,3,2,5)}
  }else{
   const vine=9+progress*15;
   ctx.strokeStyle='#477c3e';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(0,10);ctx.quadraticCurveTo(-8,2,-vine,-5);ctx.moveTo(0,10);ctx.quadraticCurveTo(8,1,vine,-6);ctx.stroke();
   for(let k=0;k<4;k++){const side=k%2?-1:1,xx=side*(8+k*2),yy=-3-Math.floor(k/2)*8;ctx.fillStyle='#68a34c';ctx.beginPath();ctx.ellipse(xx,yy,7,4,side*.55,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#9ac76a';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(xx-side*4,yy);ctx.lineTo(xx+side*4,yy);ctx.stroke()}
   if(ripe){ctx.fillStyle='#e88738';ctx.beginPath();ctx.ellipse(0,3,10,9,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#f8b15a';ctx.lineWidth=1.4;for(let k=-1;k<=1;k++){ctx.beginPath();ctx.ellipse(k*4,3,3,8,0,0,Math.PI*2);ctx.stroke()}ctx.fillStyle='#537d3b';ctx.beginPath();ctx.moveTo(0,-5);ctx.lineTo(-3,-11);ctx.lineTo(1,-9);ctx.lineTo(4,-13);ctx.lineTo(4,-5);ctx.fill()}
  }
  if(water){ctx.fillStyle='#b8edf0';ctx.beginPath();ctx.arc(12,-12,2.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffffff99';ctx.beginPath();ctx.arc(11.3,-12.8,.8,0,Math.PI*2);ctx.fill()}
  if(ripe){ctx.strokeStyle='#ffe7a0';ctx.lineWidth=1.2;ctx.globalAlpha=.7+.2*Math.sin(visualTime*3+x);ctx.beginPath();ctx.arc(0,-13,15+Math.sin(visualTime*2+x)*1.5,Math.PI*1.08,Math.PI*1.92);ctx.stroke()}
  // tiny growth pips
  for(let i=0;i<crop.days;i++){ctx.fillStyle=i<age?'#e5d17d':'#e8e8cf66';ctx.beginPath();ctx.arc(-5+i*5,18,1.25,0,Math.PI*2);ctx.fill()}
  ctx.restore();
 };
 const originalMotion=updateAnimalMotion;
 updateAnimalMotion=function(dt){
  originalMotion(dt);
  animalMotion.forEach((m,i)=>{
   const animal=game.animals[i];if(!animal||animal.type!=='chicken')return;
   const dx=m.x-(m.lastX??m.x),dy=m.y-(m.lastY??m.y);
   m.walkSpeed=Math.hypot(dx,dy)/Math.max(dt,.001);
   m.lastX=m.x;m.lastY=m.y;
   m.bob=(m.bob||0)+dt*(m.walkSpeed>2?11:2.2);
   m.peckWait=(m.peckWait??(1.5+i*.31))-dt;
   if(m.peckWait<=0){m.peckUntil=visualTime+.34;m.peckWait=2.3+Math.random()*3.5}
   m.flapUntil=m.flapUntil||0;
   if(Math.random()<dt*.035)m.flapUntil=visualTime+.28;
  });
 };
 function drawChicken(x,y,m,index){
  const bob=Math.sin(m.bob||visualTime*2)*((m.walkSpeed||0)>2?1.8:.55);
  const peck=Math.max(0,Math.min(1,((m.peckUntil||0)-visualTime)/.34));
  const flap=Math.max(0,Math.min(1,((m.flapUntil||0)-visualTime)/.28));
  ctx.save();ctx.translate(x,y+bob);ctx.scale(m.dir||1,1);
  ctx.fillStyle='#182b1b55';ctx.beginPath();ctx.ellipse(0,9,13,3.5,0,0,Math.PI*2);ctx.fill();
  // legs and toes
  ctx.strokeStyle='#d18b43';ctx.lineWidth=1.8;ctx.lineCap='round';
  for(const lx of [-4,4]){ctx.beginPath();ctx.moveTo(lx,3);ctx.lineTo(lx+(m.walkSpeed>2?Math.sin(m.bob)*2:0),9);ctx.lineTo(lx-3,10);ctx.moveTo(lx,9);ctx.lineTo(lx+3,10);ctx.stroke()}
  // tail feathers
  ctx.fillStyle='#f4e5c7';for(let k=0;k<3;k++){ctx.beginPath();ctx.ellipse(-10-k*2,-4-k*2,5,2.7,-.45,0,Math.PI*2);ctx.fill()}
  // body
  ctx.fillStyle='#fff0d2';ctx.beginPath();ctx.ellipse(0,-1,12,8.8,-.12,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#e5cfae';ctx.beginPath();ctx.ellipse(-2,2,7,4.5,-.2,0,Math.PI*2);ctx.fill();
  // wing
  ctx.save();ctx.translate(-2,-2);ctx.rotate(Math.sin(visualTime*24+index)*.12+flap*.55);ctx.fillStyle='#f7e6c8';ctx.beginPath();ctx.ellipse(0,0,7,4.6,-.3,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#d7c4a3';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(-4,1);ctx.quadraticCurveTo(0,-2,4,-2);ctx.stroke();ctx.restore();
  // head dips smoothly while pecking
  ctx.save();ctx.translate(7,-9);ctx.rotate(peck*.48);ctx.translate(-7,9);
  ctx.fillStyle='#fff0d2';ctx.beginPath();ctx.ellipse(7,-9,6.2,6.7,-.2,0,Math.PI*2);ctx.fill();
  // comb
  ctx.fillStyle=(game.animals[index]?.mood||70)<40?'#a94b48':'#c94f45';ctx.beginPath();ctx.arc(5,-15,2.7,0,Math.PI*2);ctx.arc(9,-16,2.5,0,Math.PI*2);ctx.arc(12,-14,2,0,Math.PI*2);ctx.fill();
  // beak and wattle
  ctx.fillStyle='#e9a13f';ctx.beginPath();ctx.moveTo(12,-9);ctx.lineTo(19,-7);ctx.lineTo(12,-5);ctx.closePath();ctx.fill();
  ctx.fillStyle='#c9574d';ctx.beginPath();ctx.ellipse(9,-2,2,3,0,0,Math.PI*2);ctx.fill();
  // eye
  ctx.fillStyle='#382c24';ctx.beginPath();ctx.arc(9,-11,1.35,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(9.4,-11.5,.45,0,Math.PI*2);ctx.fill();
  ctx.restore();
  ctx.restore();
 }
 const originalPen=drawAnimalPen;
 drawAnimalPen=function(){
  // warm timber coop and enclosed run
  rounded(839,337,151,119,12,'#5b432d');rounded(845,343,139,107,9,'#b98e58');
  ctx.save();ctx.beginPath();ctx.roundRect(845,343,139,107,8);ctx.clip();
  ctx.fillStyle='#d9b77b';ctx.fillRect(845,343,139,107);
  ctx.fillStyle='#c49b62';for(let y=350;y<450;y+=17){ctx.fillRect(845,y,139,2)}
  ctx.fillStyle='#e5c58b';ctx.fillRect(849,344,4,105);ctx.fillRect(978,344,4,105);
  ctx.fillStyle='#8d6740';ctx.beginPath();ctx.ellipse(916,435,28,8,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#e7c68e';ctx.lineWidth=2;for(let i=0;i<8;i++){ctx.beginPath();ctx.moveTo(894+i*6,435);ctx.lineTo(900+i*6,431);ctx.stroke()}
  ctx.restore();
  ctx.strokeStyle='#6c4b2d';ctx.lineWidth=5;ctx.strokeRect(839,337,151,119);
  ctx.strokeStyle='#e3c18a';ctx.lineWidth=2;for(let x=851;x<985;x+=22){ctx.beginPath();ctx.moveTo(x,337);ctx.lineTo(x,456);ctx.stroke()}
  ctx.beginPath();ctx.moveTo(839,374);ctx.lineTo(990,374);ctx.moveTo(839,417);ctx.lineTo(990,417);ctx.stroke();
  // little coop roof
  ctx.fillStyle='#8b5839';ctx.beginPath();ctx.moveTo(850,347);ctx.lineTo(916,309);ctx.lineTo(982,347);ctx.closePath();ctx.fill();
  ctx.fillStyle='#b87b4b';ctx.beginPath();ctx.moveTo(858,345);ctx.lineTo(916,315);ctx.lineTo(974,345);ctx.closePath();ctx.fill();
  ctx.fillStyle='#fff1ce';ctx.font='bold 11px Tahoma';ctx.textAlign='center';ctx.fillText('بيت الدجاج',916,305);
  const chickens=game.animals.map((a,i)=>({a,i})).filter(v=>v.a.type==='chicken').slice(0,5);
  const others=game.animals.map((a,i)=>({a,i})).filter(v=>v.a.type!=='chicken').slice(0,3);
  chickens.forEach((v,j)=>{const m=animalMotion[v.i]||{x:864+j*22,y:389+j%2*25,dir:1};drawChicken(m.x,m.y,m,v.i)});
  others.forEach((v,j)=>{const m=animalMotion[v.i]||{x:864+j*35,y:404,dir:1};ctx.font='25px "Segoe UI Emoji",sans-serif';ctx.textAlign='center';ctx.fillText(ANIMAL_TYPES[v.a.type].icon,m.x,m.y)});
  const eggs=game.animalGoods?.eggs||0;
  if(eggs>0){ctx.fillStyle='#fff4d8';for(let i=0;i<Math.min(eggs,5);i++){ctx.beginPath();ctx.ellipse(895+i*9,433-(i%2)*2,3.2,4.5,-.12,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#d7c49e';ctx.lineWidth=.6;ctx.stroke()}}
  if(!game.animals.length){ctx.font='24px "Segoe UI Emoji",sans-serif';ctx.fillText('🐔',916,405)}
 };
 const originalRender=renderFarmLife;
 function refreshFarmDashboard(){
  const root=document.querySelector('#farmInsights');if(!root)return;
  const planted=game.plots.filter(p=>p.crop).length,ready=game.plots.filter(p=>p.crop&&isRipe(p)).length;
  const chickens=game.animals.filter(a=>a.type==='chicken'),fed=chickens.filter(a=>a.fedToday).length;
  root.querySelector('[data-insight="planted"]').textContent=planted;
  root.querySelector('[data-insight="ready"]').textContent=ready;
  root.querySelector('[data-insight="chickens"]').textContent=chickens.length;
  root.querySelector('[data-insight="care"]').textContent=chickens.length?(fed+'/'+chickens.length+' أُطعمت اليوم'):'لا توجد دجاجات بعد';
  const hint=root.querySelector('.farm-tip');
  hint.textContent=ready?'🌟 لديك محاصيل ناضجة! اختر أداة الحصاد واجمعها.':chickens.length&&fed<chickens.length?'🐔 دجاجاتك تنتظر العلف؛ أطعمها لتحصل على البيض غداً.':'💧 اسقِ النباتات قبل إنهاء اليوم حتى تستمر في النمو.';
 }
 function decorateAnimalCards(){
  const cards=document.querySelectorAll('#animalList .animal-card');
  game.animals.forEach((animal,i)=>{
   if(animal.type!=='chicken')return;
   const card=cards[i];if(!card)return;
   card.classList.add('chicken-card');
   const info=card.querySelector('.animal-info');
   if(info&&!info.querySelector('.chicken-bond')){const small=document.createElement('small');small.className='chicken-bond';small.textContent='الألفة '+(animal.bond||0)+'% · '+(animal.mood>=70?'سعيدة':animal.mood>=40?'هادئة':'تحتاج رعاية');info.appendChild(small)}
   if(!card.querySelector('.pet-chicken')){const pet=document.createElement('button');pet.type='button';pet.className='pet-chicken';pet.textContent='🤍 ملاطفة';pet.dataset.petChicken=String(i);card.appendChild(pet)}
  });
 }
 renderFarmLife=function(){originalRender();decorateAnimalCards();refreshFarmDashboard()};
 const buyBase=buyAnimal;
 buyAnimal=function(type){
  const before=game.animals.length;buyBase(type);
  if(game.animals.length>before){const a=game.animals[game.animals.length-1];if(a.type==='chicken'){a.name=chickenNames[(game.animals.length-1)%chickenNames.length];a.bond=0;a.mood=78;a.hunger=25}persistGame();renderFarmLife()}
 };
 const animalList=document.querySelector('#animalList');
 animalList?.addEventListener('click',e=>{
  const button=e.target.closest('[data-pet-chicken]');if(!button)return;
  e.preventDefault();e.stopPropagation();const a=game.animals[Number(button.dataset.petChicken)];if(!a||a.type!=='chicken')return;
  a.bond=clamp((a.bond||0)+8,0,100);a.mood=clamp((a.mood||70)+5,0,100);
  const m=animalMotion[Number(button.dataset.petChicken)];if(m)m.flapUntil=visualTime+.6;
  say('فرحت '+(a.name||'دجاجتك')+' بالملاطفة! الألفة '+a.bond+'%.');
  persistGame();renderFarmLife();draw();
 });
 const nextDay=document.querySelector('#nextDay');
 nextDay?.addEventListener('click',()=>{window.__tvDayBefore=game.day;window.__tvFedBefore=game.animals.map(a=>!!a.fedToday)},true);
 nextDay?.addEventListener('click',()=>{
  if(game.day===(window.__tvDayBefore||game.day))return;
  game.animals.forEach((a,i)=>{if(a.type!=='chicken')return;if(window.__tvFedBefore?.[i]){a.mood=clamp((a.mood||70)+5,0,100);a.hunger=clamp((a.hunger||20)-25,0,100)}else{a.mood=clamp((a.mood||70)-12,0,100);a.hunger=clamp((a.hunger||20)+22,0,100)}});
  persistGame();renderFarmLife();draw();
 });
 const dashboard=document.createElement('section');dashboard.id='farmInsights';dashboard.className='farm-insights';
 dashboard.innerHTML='<article class="insight-card"><span>🌱</span><div><small>نباتات في الحقل</small><b data-insight="planted">0</b></div></article><article class="insight-card harvest-card"><span>🌾</span><div><small>جاهزة للحصاد</small><b data-insight="ready">0</b></div></article><article class="insight-card chicken-insight"><span>🐔</span><div><small>الدجاجات</small><b data-insight="chickens">0</b><em data-insight="care">لا توجد دجاجات بعد</em></div></article><p class="farm-tip">💧 اسقِ النباتات قبل إنهاء اليوم حتى تستمر في النمو.</p>';
  document.querySelector('.crop-picker')?.insertAdjacentElement('afterend',dashboard);
  // Keep all visible resource values fresh after every action.
  const originalDraw=draw;
  draw=function(){originalDraw();if(visualTime-(window.__tvLastInsight||-1)>.35){window.__tvLastInsight=visualTime;refreshFarmDashboard()}};
  document.querySelectorAll('[data-mode],[data-crop],#buySeeds,#sell,#buyFeed,#feedAnimals,#sellAnimalGoods').forEach(el=>el.addEventListener('click',()=>setTimeout(()=>{refreshFarmDashboard();renderFarmLife()},0)));
  const style=document.createElement('style');style.id='terra-farm-polish';style.textContent='.farm-insights{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0 16px}.insight-card{display:flex;align-items:center;gap:11px;padding:11px 14px;border:1px solid #ffffff18;border-radius:13px;background:linear-gradient(135deg,#314a35,#223629);box-shadow:0 7px 18px #0002}.insight-card>span{display:grid;place-items:center;width:39px;height:39px;border-radius:12px;background:#ffffff10;font-size:23px}.insight-card small,.insight-card b,.insight-card em{display:block}.insight-card small{font-size:10px;color:#b6c7ad}.insight-card b{font:800 21px Manrope,Tahoma;color:#fff0cc}.insight-card em{font-size:9px;color:#d5dcae;font-style:normal}.farm-tip{grid-column:1/-1;margin:0;padding:10px 13px;border-radius:10px;background:#182a20;color:#d8e5c9;font-size:11px;border:1px solid #ffffff12}.chicken-card{position:relative;min-width:190px;padding-left:8px}.chicken-bond{color:#e9d39b!important}.pet-chicken{margin-right:auto;border:1px solid #e5d6aa44;border-radius:8px;background:#4b6040;color:#fff1d5;padding:6px 8px;font:600 10px Tahoma;cursor:pointer;white-space:nowrap}.pet-chicken:hover{background:#627b4d;transform:translateY(-1px)}.animal-card{transition:transform .2s,border-color .2s}.animal-card:hover{transform:translateY(-2px);border-color:#c3d69b66}.animal-buy,.crop-option,.tool,.action{transition:transform .16s,filter .16s,box-shadow .16s}.animal-buy:hover,.crop-option:hover,.tool:hover,.action:hover{filter:brightness(1.09);transform:translateY(-1px)}.farm-panel{background:radial-gradient(ellipse at 5% 0%,#3c573b 0,#2b4031 42%,#203127 100%)}.world-frame{border-color:#8a704d;box-shadow:0 12px 30px #0005,0 0 0 1px #f5dfaa22}.world-label{letter-spacing:.2px}.stat-card{transition:transform .2s,border-color .2s}.stat-card:hover{transform:translateY(-2px);border-color:#c2d89a44}.message{min-height:43px;display:flex;align-items:center}@media(max-width:650px){.farm-insights{grid-template-columns:1fr 1fr}.insight-card{padding:9px}.insight-card:nth-child(3){grid-column:1/-1}.farm-tip{font-size:10px}.pet-chicken{padding:5px}.chicken-card{min-width:100%}}';
  document.head.appendChild(style);
  refreshFarmDashboard();decorateAnimalCards();
  console.info('Terra Verde farm-life visual upgrade 1.0.2 active');
})();


/* Terra Verde 1.0.5 — soil fertility, compost and weeds */
(function installSoilSystems105(){
 'use strict';
 if(window.__terraSoilSystems105)return;
 window.__terraSoilSystems105=true;
 const clampSoil=(v,min,max)=>Math.max(min,Math.min(max,v));
 game.compost=Number.isFinite(game.compost)?Math.max(0,game.compost):2;
 game.plots.forEach(p=>{
  p.fertility=Number.isFinite(p.fertility)?clampSoil(p.fertility,0,100):100;
  p.weed=!!p.weed;
 });
 const basePlotAction=performPlotAction;
 performPlotAction=function(index){
  if(index<0){basePlotAction(index);return}
  const p=game.plots[index];
  if(mode==='compost'){
   if(!p.tilled||p.crop){say('ضع السماد على حوض محروث وفارغ.');return}
   if(game.compost<1){say('لا يوجد سماد كافٍ. أطعم الحيوانات لتحصل على سماد طبيعي.');return}
   if(p.fertility>=100){say('هذه التربة غنية بالفعل ولا تحتاج إلى المزيد من السماد.');return}
   game.compost--;p.fertility=clampSoil(p.fertility+35,0,100);
   spawnPlotEffect(index,'#9bc66c',18);spawnFloatingText(index,'+35 خصوبة');
   say('أضفت السماد الطبيعي. خصوبة التربة الآن '+p.fertility+'%.');
   draw();persistGame();refreshSoilPanel();return;
  }
  if(mode==='weed'){
   if(!p.weed){say('لا توجد أعشاب ضارة في هذا الحوض.');return}
   p.weed=false;spawnPlotEffect(index,'#a6c96b',12);
   say('أزلت الأعشاب الضارة وحميت المحصول.');draw();persistGame();refreshSoilPanel();return;
  }
  if(mode==='plant'&&p.weed){say('أزل الأعشاب الضارة قبل زراعة هذا الحوض.');return}
  const wasCrop=p.crop;
  basePlotAction(index);
  if(wasCrop&&!p.crop&&mode==='harvest'){
   p.fertility=clampSoil(p.fertility-15,0,100);
   if(Math.random()<.22)p.weed=true;
   persistGame();refreshSoilPanel();
  }
 };
 const dayButton=document.querySelector('#nextDay');
 dayButton?.addEventListener('click',()=>{
  if(!game.__soilDaySnapshot)game.__soilDaySnapshot={day:game.day,ages:game.plots.map(p=>p.age),fed:Array.isArray(window.__tvFedBefore)?window.__tvFedBefore.slice():game.animals.map(a=>!!a.fedToday)};
 },true);
 dayButton?.addEventListener('click',()=>{
  const snap=game.__soilDaySnapshot;game.__soilDaySnapshot=null;
  if(!snap||game.day===snap.day)return;
  let weakened=0,newWeeds=0,manure=(snap.fed||[]).filter(Boolean).length;
  game.plots.forEach((p,i)=>{
   if(p.crop){
    const grew=p.age>(snap.ages[i]??p.age);
    if(p.fertility<30&&grew){p.age=snap.ages[i];weakened++}
    else if(grew)p.fertility=clampSoil(p.fertility-2,0,100);
   }else if(p.tilled&&!p.weed&&Math.random()<.075){p.weed=true;newWeeds++}
  });
  if(manure)game.compost=Math.min(30,game.compost+Math.max(1,Math.ceil(manure/2)));
  if(weakened)say('التربة فقيرة! '+weakened+' نبتة لم تنمُ. أضف السماد لتحسين الخصوبة.');
  else if(newWeeds)say('ظهرت '+newWeeds+' بقعة من الأعشاب الضارة. أزلها قبل أن تنتشر.');
  persistGame();refreshSoilPanel();draw();
 });
 function refreshSoilPanel(){
  const root=document.querySelector('#soilManagement');if(!root)return;
  const beds=game.plots.filter(p=>p.tilled);
  const avg=beds.length?Math.round(beds.reduce((n,p)=>n+p.fertility,0)/beds.length):100;
  const weeds=game.plots.filter(p=>p.weed).length;
  root.querySelector('[data-soil="fertility"]').textContent=avg+'%';
  root.querySelector('[data-soil="weeds"]').textContent=weeds;
  root.querySelector('[data-soil="compost"]').textContent=game.compost;
  const level=root.querySelector('.soil-quality');
  level.dataset.level=avg<30?'low':avg<65?'medium':'high';
  level.textContent=avg<30?'التربة مرهقة وتحتاج إلى سماد':avg<65?'خصوبة متوسطة':'تربة صحية وغنية';
 }
 const panel=document.createElement('section');
 panel.id='soilManagement';panel.className='soil-management';
 panel.innerHTML='<div class="soil-head"><div><small>إدارة الأرض</small><h3>صحة التربة</h3><p>حافظ على خصوبة أحواضك وأزل الأعشاب لتحصل على محصول أفضل.</p></div><span class="soil-quality" data-level="high">تربة صحية وغنية</span></div><div class="soil-metrics"><article><small>متوسط الخصوبة</small><b data-soil="fertility">100%</b></article><article><small>الأعشاب الضارة</small><b data-soil="weeds">0</b></article><article><small>السماد الطبيعي</small><b data-soil="compost">2</b></article></div><p class="soil-note">ينتج السماد من رعاية الحيوانات. الحصاد يستهلك جزءاً من خصوبة الأرض، والسماد يعيدها.</p>';
 const insights=document.querySelector('#farmInsights');
 if(insights)insights.insertAdjacentElement('afterend',panel);
 const toolGroup=document.querySelector('.tool-group');
 function addSoilTool(id,label,icon,description){
  if(!toolGroup||toolGroup.querySelector('[data-mode="'+id+'"]'))return;
  const b=document.createElement('button');b.type='button';b.className='tool soil-tool';b.dataset.mode=id;
  b.innerHTML='<span>'+icon+'</span><b>'+label+'</b><small>'+description+'</small>';
  b.addEventListener('click',()=>{
   mode=id;document.querySelectorAll('[data-mode]').forEach(v=>v.classList.toggle('active',v===b));
   say(id==='compost'?'اختر حوضاً محروثاً وفارغاً لإضافة السماد.':'اختر حوضاً لإزالة الأعشاب الضارة.');
  });
  toolGroup.appendChild(b);
 }
 addSoilTool('compost','تسميد','♻️','تحسين التربة');
 addSoilTool('weed','إزالة الأعشاب','🌿','تنظيف الأحواض');
 const oldDraw=draw;
 draw=function(){oldDraw();if(visualTime-(window.__tvSoilRefresh||-1)>.5){window.__tvSoilRefresh=visualTime;refreshSoilPanel()}};
 refreshSoilPanel();
 persistGame();
 console.info('Terra Verde soil systems 1.0.5 active');
})();
