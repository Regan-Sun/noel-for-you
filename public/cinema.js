'use strict';
const full = document.getElementById('expand');
full.hidden=!document.fullscreenEnabled;
full.onclick=async ()=>{
  try{
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch(error){
    console.error(error);
    notice.textContent='当前窗口无法进入全屏';
    notice.hidden=false;
  }
};
document.addEventListener('fullscreenchange',()=>{
  full.title=document.fullscreenElement?'退出全屏':'进入全屏';
  full.setAttribute('aria-label',full.title);
});
const get=id=>document.getElementById(id);
const viewer=get('viewer'), photo=get('photo'), filePicker=get('photos'), notice=get('notice'),loading=get('loading');
const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<650;
const isGift=new URLSearchParams(location.search).has('tree');
let pictures=[],current=0,group=0,requestId=0,groupRequest=0,local=false;
const PAGE=8;
const control=get('album'), music=get('music'),bgm=get('bgm');


get('clean').onclick=()=>{
 const clean=document.body.classList.toggle('clean');
 get('clean').ariaPressed=String(clean);
 get('clean').title=get('clean').ariaLabel=clean?'恢复相框和文字':'只看风景';
 wake();
};
// All personal albums are loaded from the gift API or a local file picker.
async function ensureGroup(n){
 if(!pictures[n*PAGE])throw Error('照片分组不可用');
}
function populate(){picks.clear();fav.clear();milestones.clear();get("permission").checked=false;program=null;
 get("premiere").hidden=false;
 current=0;
 get('choose').hidden=isGift;
 get('openLabel').textContent='看照片 · '+pictures.length;get('feedback').hidden=true;
 get('total').textContent=pictures.length;
 get('pager').hidden=pictures.length<=PAGE;
 changeGroup(0);
}
async function changeGroup(n,keep=false){
 const seq=++groupRequest,count=Math.ceil(pictures.length/PAGE);
 n=(n+count)%count;
 try{
  await ensureGroup(n);
  if(seq!==groupRequest)return;
  group=n;
  if(!keep)current=group*PAGE;
  get('from').textContent=String(group*PAGE+1).padStart(2,'0');
  get('to').textContent=String(Math.min(pictures.length,(group+1)*PAGE)).padStart(2,'0');
  drawPhotos();
 }catch{if(seq===groupRequest)message('这组照片暂时打不开，请重试')}
}
get('prevGroup').onclick=()=>changeGroup(group-1);
get('nextGroup').onclick=()=>changeGroup(group+1);
get('range').onclick=()=>{
 const box=get('choices');box.replaceChildren();
 for(let i=0;i<pictures.length;i+=PAGE){
  const b=document.createElement('button');
  b.textContent=(i+1)+' – '+Math.min(i+PAGE,pictures.length);
  b.ariaPressed=String(i===group*PAGE);
  b.onclick=()=>{get('groups').close();changeGroup(i/PAGE)};
  box.append(b);
 }
 get('groups').showModal();
};
let pictureURL;
function release(){
 photo.removeAttribute('src');photo.hidden=true;
 if(pictureURL)URL.revokeObjectURL(pictureURL);
 pictureURL=null;
}

async function show(index,dir=0){
 if(!pictures.length)return;
 const seq=++requestId;
 prepareSlide(dir);
 current=(index+pictures.length)%pictures.length;
 syncStar();const at=current,pending=get('badPhoto');
 release();
 pending.hidden=false;pending.textContent='正在打开照片…';
 get('page').textContent=(at+1)+' / '+pictures.length;
 get('photoGuide').textContent='';
 if(!viewer.open){groupRequest++;viewer.showModal();placeMonitor();suspendFlight()}
 try{
  await ensureGroup(Math.floor(at/PAGE));
  if(seq!==requestId||!viewer.open)return;
  const item=pictures[at];
  const desc=[item.date,item.issue?'第 '+item.issue+' 期':'',item.title].filter(Boolean).join('  ·  ');
  photo.alt=desc||'照片 '+(at+1);get('photoGuide').textContent=desc;
  if(item.fileObject)pictureURL=URL.createObjectURL(item.fileObject);
  photo.src=pictureURL||item.full||item.thumb;
  await photo.decode();
  if(seq!==requestId||!viewer.open)return;
  photo.hidden=false;
  pending.hidden=true;
 }catch{if(seq===requestId)pending.textContent='大图未能加载，轻点切换下一张'}
 finally{if(seq===requestId&&viewer.open)slideReady()}
}
control.onclick=()=>{
 if(pictures.length){show(current);return}
 if(!isGift)filePicker.click();
};
get('choose').onclick=()=>{viewer.close();filePicker.click()};
get('dismiss').onclick=()=>viewer.close();
viewer.onclose=()=>{
 if(viewer.open)return;
 endScreening();placeMonitor();if(realm.open)resumeFlight();
 requestId++;release();
 if(Math.floor(current/PAGE)!==group)changeGroup(Math.floor(current/PAGE),true);
 wake();
};
filePicker.onchange=()=>{
 if(isGift)return;
 const selected=[...filePicker.files].sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true}));
 filePicker.value='';
 if(!selected.length)return;
 local=true;
 for(const el of ['forName','wishText','fromText']) get(el).textContent='';
 pictures=selected.map(f=>({fileObject:f,date:f.name.match(/\d{4}-\d\d-\d\d/)?.[0]||'本机相册',title:f.name.slice(0,52)}));
 populate();
};

// All distances in the scene use the height of the fir as one unit.
let orbitUniform;
const canvas=get('sky'),TAU=Math.PI*2,{cos,sin,sqrt,pow}=Math,tree={rotation:{y:0}};
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let seed=52206;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const atlas=document.createElement('canvas'),ctx=atlas.getContext('2d');
atlas.width=atlas.height=512;
function cell(n,paint){
 ctx.save();ctx.translate(64+128*(n%4),64+128*Math.floor(n/4));paint(ctx);ctx.restore();
}
function haze(c,colors,r=62,x=0,y=0){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 for(const [t,f] of colors)g.addColorStop(t,f);
 c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function stroke(c,x,y,a,b,width,color){
 c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
// Hand-built needle clusters, with cool light on the upper needles.
for(let k=0;k<4;k++)cell(k,c=>{
 c.rotate([-.91,-.44,.44,.91][k]);
 haze(c,[[0,'#041415'],[.5,'#072724ea'],[1,'#08222800']],51);
 c.lineCap='round';
 function twig(x,y,angle,length,depth){
  const dx=sin(angle),dy=cos(angle),n=depth?12:22;
  stroke(c,x,y,x+length*dx,y+length*dy,depth?3:1.4,'#112f2b');
  for(let j=0;j<n;j++){
   const u=j/n,L=(1-u*.63)*(.8+.46*rand())*(depth?32:12);
   const sx=x+dx*length*u,sy=y+dy*length*u;
   const a=angle+(j%2?1:-1)*(.28+rand()*.82);
   if(depth)twig(sx,sy,a,L,0);
   else{
    const color=rand()<.07?'#b6e2ebad':['#629398','#184b4b','#44827b','#0d3830','#357063','#122d35'][Math.floor(rand()*6)];
    stroke(c,sx,sy,sx+L*sin(a),sy+L*cos(a),1.1+rand()*1.6,color);
   }
  }
 }
 twig(0,-43,0,96,1);
});
for(let k=4;k<6;k++)cell(k,c=>{
 const g=c.createLinearGradient(0,-56,0,56);
 const colors=k===4?['#fffdce','#ffb841','#a94a0c','#56220b','#f39316','#fff7b2']:['#ff8557','#e93412','#960810','#350008','#790704','#ff7944'];
 colors.forEach((v,i)=>g.addColorStop(i/5,v));
 c.beginPath();c.arc(0,2,53,0,TAU);c.fillStyle=g;c.fill();c.clip();
 haze(c,[[0,'#fff'],[.28,'#fffdef'],[.5,'#fff7ad82'],[1,'#fff8c500']],21,-20,-27);
 haze(c,[[0,'#fff'],[1,'#ffeb9a00']],12,25,-19);
 c.strokeStyle='#ffe3a79c';c.lineWidth=4;c.beginPath();c.arc(0,0,49,0,TAU);c.stroke();
});
cell(6,c=>haze(c,[[0,'#fff'],[.085,'#fffde9'],[.17,'#ffdf76'],[.29,'#ffad35ac'],[.52,'#ff731538'],[1,'#ff701000']]));
cell(7,c=>haze(c,[[0,'#ffdd79bf'],[.19,'#ffae3673'],[.55,'#ff84132a'],[1,'#ff660000']]));
cell(8,c=>{
 haze(c,[[0,'#fff'],[.09,'#fffebd'],[.25,'#ffb83c73'],[1,'#ffd26400']]);
 for(let i=0;i<8;i++){
  c.rotate(Math.PI/4);c.fillStyle=i%2?'#fffac9':'#ffdb85a6';c.beginPath();
  c.moveTo(-3,0);c.lineTo(0,i%2?62:33);c.lineTo(3,0);c.fill();
 }
});
cell(9,c=>{
 const v=i=>{const a=i*TAU/10,r=i%2?26:61;return [sin(a)*r,-cos(a)*r]};
 for(let i=0;i<10;i++){
  c.beginPath();c.moveTo(0,0);c.lineTo(...v(i));c.lineTo(...v(i+1));c.closePath();
  c.fillStyle=i%2?'#ffffe7':'#ffc243';c.fill();c.lineWidth=1.4;c.strokeStyle='#ffefa3';c.stroke();
 }
});
cell(10,c=>haze(c,[[0,'#ffffff'],[.36,'#eeffffdf'],[1,'#daeeff00']]));
cell(11,c=>haze(c,[[0,'#ffeda888'],[.72,'#ffd99557'],[1,'#ffc46f00']]));
cell(12,c=>haze(c,[[0,'#021014'],[.75,'#041719'],[1,'#051d1b00']]));
cell(13,c=>{for(let i=0;i<100;i++){const a=rand()*TAU,r=rand()*46;haze(c,[[0,'#effeffb0'],[1,'#9cceec00']],2+rand()*9,r*cos(a),.38*r*sin(a)+Math.abs(r*cos(a))*.28)}});
const parts=[],snow=[];
const radius=y=>.35*pow(Math.max(0,1-y),.85);
function add(x,y,z,size,id,lum=1){
 const a=rand()*TAU,h=rand()*2-1,r=(.31+rand()*.23)*sqrt(1-h*h);
 parts.push({x,y,z,size,id,lum,phase:rand()*TAU,ax:r*cos(a),ay:.5+h*.49,az:r*sin(a)});
}
for(let i=0;i<11;i++){
 const y=.07+i*.082,R=radius(y);
 for(let j=-2;j<=2;j++)add(j*.32*R,y,0,R*.88,12);
}
// Whorls of boughs radiate from the trunk and droop at the tips.
for(let i=0;i<23;i++){
 const y=.018+i*.043,R=radius(y),n=Math.ceil(9+R*47);
 for(let j=0;j<n;j++){
  const a=(j+rand()*.54)*TAU/n+i*1.79,len=R*(.91+rand()*.22);
  for(let k=0;k<6;k++){
   const u=.35+.125*k,b=a+(rand()-.5)*.12,r=u*len;
   add(cos(b)*r,y+(.5-u)*(.04+R*.14)+rand()*.025,sin(b)*r,(.045+R*.24)*(1.22-.31*u),0,.58+rand()*.42);
  }
 }
}
const point=(a,y,r,size,id,lum)=>add(cos(a)*r,y,sin(a)*r,size,id,lum);
for(let i=0;i<260;i++){
 const y=1-sqrt(rand())*.97;
 point(i*2.4,y,radius(y)*1.01,.009+rand()**2*.03*(1-.36*y),rand()<.69?4:5);
}
// Strings of light wrap around the tree, with a fine trail of loose sparks.
for(let i=0;i<1470;i++){
 const t=i/1470,a=t*TAU*6.1,y=.013+.974*t+.024*sin(a*3)*(1-t);
 const r=radius(y)*1.09+.008;
 point(a,y+(rand()-.5)*.012,r,.009+rand()**3*.025,6);
 if(i%12===0)point(a,y,r,.082,7,.7);
 if(i%32===0)point(a,y,r,.047+rand()*.036,8);
}
for(let i=0;i<3900;i++){
 const y=.01+.98*(1-sqrt(rand())),a=rand()*TAU,r=radius(y)*(.76+.38*rand());
 point(a,y,r,.005+rand()**3*.036,6,.68+rand()*.32);
 if(i%15===0)point(a,y,r,.036+rand()*.089,7,.66);
 if(i%24===0)point(a,y,r,.027+rand()*.055,8);
}
for(let i=0;i<880;i++){
 const a=rand()*TAU,r=.23+rand()*.22;
 point(a,-.065+.028*rand(),r,.003+rand()**5*.026,6,.3+.7*rand());
}
for(let i=0;i<470;i++){
 const depth=rand()**4;
 snow.push({x:rand(),y:rand(),phase:rand()*TAU,size:.0015+depth*.009,speed:.014+depth*.039,id:i%13?10:11});
}
const shimmer=document.createElement('canvas');
shimmer.width=840;shimmer.height=170;
get('reflection').append(shimmer);
const reflectionContext=shimmer.getContext('2d');
const glints=Array.from({length:165},()=>{
 const a=rand()*TAU,r=rand()*.38;
 return {x:r*cos(a),y:.055+.063*rand()**2+r*.054*sin(a),l:rand()*.026,b:rand()};
});
const stream=new Float32Array((parts.length*2+snow.length+8)*5);
let used=0,width,height,dpr,H,cx,base,stacked;
let gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,premultipliedAlpha:true}),fallback;
function prepare(){
 if(!gl){fallback=canvas.getContext('2d');return}
 function shader(type,code){
  const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));
  return s;
 }
 const program=gl.createProgram();
 gl.attachShader(program,shader(gl.VERTEX_SHADER,`
 attribute vec3 pos;attribute vec2 tile;varying vec2 uv;varying float alpha;
 void main(){gl_Position=vec4(pos.xy,0.,1.);gl_PointSize=pos.z;uv=vec2(mod(tile.x,4.),floor(tile.x/4.));alpha=tile.y;}`));
 gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
 precision mediump float;uniform sampler2D sprites;uniform float orbit;varying vec2 uv;varying float alpha;
 void main(){
  vec4 ink=texture2D(sprites,(uv+gl_PointCoord*.984+.008)*.25);
  if(uv.y==1. && uv.x<1.5 && ink.a>.1){
   vec2 local=(gl_PointCoord-.5)*2.35;
   float r=dot(local,local);
   if(r<1.){
    vec3 normal=vec3(local.x,-local.y,sqrt(1.-r));
    vec3 ray=reflect(vec3(0.,0.,-1.),normal);
    float cloud=smoothstep(-.12,.12,ray.y-.1*sin(11.*ray.x+orbit));
    vec3 world=mix(vec3(.035,.13,.19),vec3(.42,.74,.89),cloud);
    float fresnel=pow(1.-normal.z,2.);
    float shine=pow(max(0.,dot(ray,normalize(vec3(cos(orbit)*.6,.63,.72)))),36.);
    ink.rgb=mix(ink.rgb,world*ink.a,.13+.55*fresnel)+vec3(.97,.86,.5)*shine*ink.a;
   }
  }
  gl_FragColor=ink*alpha;
 }`));
 gl.linkProgram(program);gl.useProgram(program);orbitUniform=gl.getUniformLocation(program,'orbit');
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,stream.byteLength,gl.DYNAMIC_DRAW);
 for(const [name,n,offset] of [['pos',3,0],['tile',2,12]]){
  const a=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,n,gl.FLOAT,false,20,offset);
 }
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
}
prepare();
function sprite(x,y,size,tile,alpha){
 if(alpha<.025)return;
 if(fallback){
  fallback.globalAlpha=Math.min(1,alpha);
  fallback.drawImage(atlas,128*(tile%4),128*Math.floor(tile/4),128,128,x-size/2,y-size/2,size,size);
 }else{
  stream[used++]=x*2/width-1;stream[used++]=1-y*2/height;
  stream[used++]=Math.max(1.3,dpr*size);stream[used++]=tile;stream[used++]=Math.min(1,alpha);
 }
}
function paint(t,mix){
 used=0;
 if(gl){gl.uniform1f(orbitUniform,tree.rotation.y);gl.clear(gl.COLOR_BUFFER_BIT)}else fallback.clearRect(0,0,width,height);
 const angle=tree.rotation.y+mix*3.5*(opening?1:0),co=cos(angle),si=sin(angle);
 const spread=Math.min(H*1.12,width*(stacked?.86:.49));
 const scale=(H+(spread-H)*mix)*camZoom;const cp=cos(pitch),sp=sin(pitch);
 const cy=base-H*.5-.025*H*mix;
 for(let i=0;i<parts.length;i++){
  const p=parts[i];
  if(quality===0&&i%3===0&&p.id!==12)continue;
  const bend=.006*sin(t*1.1+p.y*4)*p.y;
  const x=p.x+(p.ax-p.x)*mix+bend,z=p.z+(p.az-p.z)*mix;
  const y=p.y+(p.ay-p.y)*mix+(p.id===0?.005*cos(p.x*6+t)*p.z:0)-(opening?mix*.61:0);
  const rx=x*co+z*si,rz=z*co-x*si;
  let id=p.id,alpha=p.lum,size=p.size;
  if(opening)alpha*=lit;
  if(finalAt&&p.id>=4&&p.id<12)alpha*=clamp((lit-y)*13,0,1);
  if(id===12){if(mix>.92)continue;alpha*=1-mix}
  else if(id===0){
   if(rz<-.03||mix>=.95)continue;
   id=rx<0?(rx<-.1?0:1):(rx>.1?3:2);alpha*=1-mix;
  }else{
   const front=Math.min(1,Math.max(.025,.5+rz*8));
   alpha*=front+(1-front)*mix;
   if(id>=6)alpha*=.8+.2*sin(t*2+p.phase);
   if(id===7)alpha*=1-.7*mix;
   if(id===6)size*=1-.36*mix;
  }
  if(id===0&&mix>.38)size*=1-mix;
  const perspective=1/(1-.21*(rz*cp+(y-.5)*sp));
  const lift=mix*(1-mix)*.41*sin(p.phase);
  const px=cx+viewShift+rx*scale*perspective,py=cy+scale*(((.5-y)*cp+rz*sp)*perspective+rz*.048+lift);
  sprite(px,py,size*scale*perspective,id,alpha);
  if(p.id===0&&i%4===0&&rz>0&&quality>0)sprite(px,py-size*scale*.195,size*scale*.5,13,alpha*.74);
  if((id===4||id===5)&&rz>0&&quality>0)sprite(px+size*scale*.17*si,py-size*scale*.18,size*scale*.46,8,alpha*.74);
 }
 if(mix<1){
  const c=reflectionContext;
  c.clearRect(0,0,840,170);
  for(const p of glints){
   c.fillStyle='rgba(255,183,70,'+(.12+p.b*.45+.1*sin(p.x*13+t))+')';
   c.fillRect(420+840*p.x,840*p.y,840*p.l,1.4);
  }
 }
 const top=base-.5*H-.54*H*camZoom*cp;
 sprite(cx+viewShift,top,.35*H,7,(1-mix)*starOn);sprite(cx+viewShift,top,H*.121,9,(1-mix)*starOn);
 for(let j=0;j<(quality===0?112:quality===1?270:snow.length);j++){const p=snow[j];
  const x=((p.x+.01*sin(t*.55+p.phase)+.009*t)%1)*width,y=((p.y+p.speed*t)%1)*height;
  sprite(x,y,p.size*H*(p.id===11?3:1),p.id,.24+.2*sin(p.phase+t));
 }
 if(gl){gl.bufferSubData(gl.ARRAY_BUFFER,0,stream.subarray(0,used));gl.drawArrays(gl.POINTS,0,used/5)}
}

const feedback = get('feedback');
let feedbackTimer;
function message(text,ms=4100){
  clearTimeout(feedbackTimer);
  feedback.textContent=text;
  feedback.hidden=false;
  feedbackTimer=setTimeout(()=>{ feedback.hidden=true; },ms);
}
// The camera canvas is mirrored before inference. Positive X means screen right.
const handView=get('handView'), handPanel=get('handPanel'), poseText=get('poseText');
const W=handView.width,handHeight=handView.height,samplePeriod=100;
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
function describeHand(points){
 if(points?.length!==21||points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
 const p=points.map(v=>({x:v.x*W,y:v.y*handHeight}));
 const dist=(a,b)=>Math.hypot(p[a].x-p[b].x,p[a].y-p[b].y);
 const size=dist(0,9);
 if(size<22||size>165||dist(5,17)<.35*size)return null;
 const x=(p[0].x+p[5].x+p[9].x+p[13].x+p[17].x)/5;
 const y=(p[0].y+p[5].y+p[9].y+p[13].y+p[17].y)/5;
 if(x<.04*W||x>.96*W||y<.04*handHeight||y>.96*handHeight)return null;
 const up=[8,12,16,20].map(i=>dist(i,0)>dist(i-2,0)*1.12&&dist(i,i-3)>size*.55);
 const n=up.filter(Boolean).length,gap=dist(4,8)/size;
 const kind=gap<.29&&dist(0,8)>size*.98?'pinch':
   n===2&&up[0]&&up[1]&&dist(8,12)>size*.39&&p[8].y<p[5].y&&p[12].y<p[9].y?'v':
   n>=3?'palm':n===1&&up[0]?'index':n===0?'fist':'other';
 return {x,y,size,kind,gap,index:p[8],thumb:p[4],up};
}
function makeRecognizer(){
 let pose='',since=0,framesHeld=0,lock='',unlockSince=null,until=0,last=null,pairedUntil=0;
 let arm=null,tracking=null,startX=null,swipe=null,steady=null,origin=null,mode='';
 function clearMotion(){arm=tracking=swipe=steady=origin=startX=null;pose='';framesHeld=0}
 function inhibit(now,ms=500){
  clearMotion();until=Math.max(until,now+ms);
 }
 function read(points,now,screen){
  const hint=(text,amount=0,action='',value=0)=>({text,amount,action,value});
  const fire=(type,text,ms=850)=>{
   lock=pose;unlockSince=null;inhibit(now,ms);return hint(text,1,type);
  };
  const zooming=tracking&&['photo','zoom'].includes(mode)&&['photo','zoom'].includes(screen);
  if((mode!==screen&&!zooming)||(last!==null&&(now-last>320||now<last)))clearMotion();
  mode=screen;last=now;
  const list=points.map(describeHand);
  const invalid=list.some(h=>!h);
  const pair=list.length===2;
  if(pair)pairedUntil=now+460;
  let h=list[0],k=invalid||!h?'absent':pair?'pair':h.kind;
  if(lock){
   if((k===lock&&lock!=='index')||lock==='heart'&&pair){unlockSince=null;return hint('请先放下手',1)}
   if(unlockSince===null)unlockSince=now;
   if(now-unlockSince<360)return hint('请先放下手');
   lock='';unlockSince=null;
  }
  if(screen==='blocked'||k==='absent'||now<until||(!pair&&now<pairedUntil)){
   clearMotion();
   return hint(k==='absent'?'请将手放入画面':'等待手势就绪');
  }
  const scene=screen==='tunnel'||screen==='heart';
  const photoMode=screen==='photo'||screen==='zoom';
  if(tracking&&photoMode&&!pair){
   const jump=Math.hypot(h.x-tracking.x,h.y-tracking.y)>h.size*.95;
   if(jump||(h.kind==='palm'&&h.up[0]&&h.gap>.8)||h.kind==='v'||h.gap>1.9||now-tracking.start>7000){
    inhibit(now,460);return hint('缩放已锁定');
   }
   tracking.x=h.x;tracking.y=h.y;
   const delta=h.gap-tracking.gap;
   if(Math.abs(delta)>.035){
    tracking.gap=h.gap;
    return hint('捏合缩放 · 张掌结束',1,'zoom',delta*2.65);
   }
   return hint('慢慢拉开手指',1);
  }
  if(pair){
   const [a,b]=list.sort((i,j)=>i.x-j.x);
   const s=(a.size+b.size)/2;
   const close=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)<s*.53;
   const aligned=Math.abs(a.y-b.y)<s*.9&&Math.max(a.size,b.size)<1.8*Math.min(a.size,b.size);
   const heart=aligned&&b.x-a.x>s*.94&&close(a.index,b.index)&&close(a.thumb,b.thumb)&&
     a.thumb.y-a.index.y>s*.39&&b.thumb.y-b.index.y>s*.39&&
     a.index.x>a.x+.15*s&&b.index.x<b.x-.15*s&&a.kind!=='palm'&&b.kind!=='palm';
   if(heart)k='heart';
   else if(screen==='tree'&&aligned&&a.kind==='palm'&&b.kind==='palm')k='spread';
   else{clearMotion();return hint('双手比心，或双掌靠近')}
  }
  if(k!==pose){
   clearMotion();pose=k;since=now;origin=pair?null:{x:h.x,y:h.y};
  }
  framesHeld++;
  const elapsed=now-since;
  function hold(ms,caption,type,done){
   if(origin&&Math.hypot(origin.x-h.x,origin.y-h.y)>h.size*.5){
    since=now;origin={x:h.x,y:h.y};framesHeld=1;return hint('请保持手势稳定');
   }
   return elapsed>=ms&&framesHeld>=4?fire(type,done):hint(caption,Math.min(1,elapsed/ms));
  }
  if(k==='heart')return screen==='heart'?hint('握拳返回'):hold(850,'保持爱心','heart','心意已送达');
  if(k==='spread'){
   const [a,b]=list,span=b.x-a.x;
   if(arm){
    if(now-arm.ts>1700||Math.abs(a.y-arm.ly)>52||Math.abs(b.y-arm.ry)>52){
     inhibit(now,450);return hint('请重新靠近双掌');
    }
    if(arm.l-a.x>W*.105&&b.x-arm.r>W*.105&&span>W*.55&&now-arm.ts>=180)
     return fire('tunnel','进入时光隧道',1100);
    return hint('双掌同时向外拉开',clamp((span-arm.span)/(W*.25),0,1));
   }
   if(span>W*.42||span<W*.14){since=now;framesHeld=0;return hint('两手靠近，掌心朝前')}
   if(elapsed>=370&&framesHeld>=4)arm={l:a.x,r:b.x,ly:a.y,ry:b.y,span,ts:now};
   return hint(arm?'向两侧拉开':'双掌停稳',Math.min(1,elapsed/370));
  }
  if(k==='v')return hold(800,'保持剪刀手','movie','切换放映');
  if(k==='fist')return hold(530,screen==='tree'?'握拳聚回':'握拳返回','back','已返回');
  if(k==='pinch'){
   if(screen==='tree')return hold(520,'捏合聚回','gather','星光聚拢');
   if(photoMode){
    if(elapsed>=300&&framesHeld>=4){
     tracking={gap:h.gap,x:h.x,y:h.y,start:now};
     return hint('拉开拇指和食指',1,'grab');
    }
    return hint('捏住片刻',Math.min(1,elapsed/300));
   }
  }
  if(k==='palm'){
   if(screen==='tree'){
    const dx=startX===null?0:h.x-startX;
    startX=h.x;
    if(elapsed>=260&&Math.abs(dx)>2&&Math.abs(dx)<68){
     since=now-270;
     return hint('手掌旋转',0,'rotate',dx*TAU/W);
    }
    if(elapsed>=580&&framesHeld>=5)return hint('横移旋转 · 握拳聚回',1,'scatter');
    return hint('张掌散开',elapsed/580);
   }
   if(photoMode&&playing)return hold(620,'张掌暂停','pause','已暂停');
  }
  if(k==='index'){
   if(screen==='tree')return hold(470,'食指停稳看照片','photo','打开照片');
   if(screen==='zoom')return hint('还原至 1× 后翻页');
   if(screen==='heart')return hint('握拳返回');
   const p=h.index;
   if(!swipe){
    if(!steady||Math.hypot(p.x-steady.x,p.y-steady.y)>15)steady={...p,t:now};
    if(now-steady.t>=175&&framesHeld>=3)swipe={...p,t:now,peak:0,sign:0,samples:0};
    return hint(swipe?'左右划动翻页':'食指停稳',Math.min(1,(now-steady.t)/175));
   }
   const dx=p.x-swipe.x,dy=p.y-swipe.y,ax=Math.abs(dx),ay=Math.abs(dy);
   if(ax<12&&ay<12){swipe.t=now;swipe.peak=swipe.sign=swipe.samples=swipe.vertical=swipe.down=0;return hint('左右划动翻页',1)}
   // Keep the original downward index swipe, with an independent vertical corridor.
   if(screen==='photo'&&dy>=15&&ax<19&&swipe.peak<18){
    if(now-swipe.t>580||dy>handHeight*.66||dy<(swipe.down||0)-11){
     steady=swipe=null;return hint('请重新停稳');
    }
    swipe.down=dy;swipe.vertical=(swipe.vertical||0)+1;
    if(dy>=handHeight*.23&&swipe.vertical>=2&&now-swipe.t>=145){
     inhibit(now,680);return hint('下一张',1,'step',1);
    }
    return hint('食指下划',Math.min(1,dy/(handHeight*.23)));
   }
   if(swipe.down||!swipe.sign&&ax>W*.45){steady=swipe=null;return hint('请重新停稳')}
   if(!swipe.sign&&ax>12)swipe.sign=Math.sign(dx);
   if(now-swipe.t>580||ay>38||ax<swipe.peak-13||ax>W*.60){
    steady=swipe=null;return hint('请重新停稳');
   }
   swipe.peak=Math.max(ax,swipe.peak);swipe.samples++;
   if(ax>=W*.19&&ax>ay*2.3&&Math.sign(dx)===swipe.sign&&now-swipe.t>=145&&swipe.samples>=2){
    inhibit(now,680);
    return hint(dx<0?'下一张':'上一张',1,'step',dx<0?1:-1);
   }
   return hint('水平划动',Math.min(1,ax/(W*.19)));
  }
  return hint(scene?'握拳返回':photoMode?'食指停稳再划动':'比 1 看照片');
 }
 return {read,inhibit};
}
let detectorState=makeRecognizer(),lastSeen=0,pendingYaw=0;
function resetGesture(){detectorState=makeRecognizer();pendingYaw=lastSeen=0;label('')}
function label(text,amount=0){
 handPanel.style.setProperty('--held',clamp(amount,0,1)*100+'%');if(poseText.textContent!==text)poseText.textContent=text;
 get('holdMeter').firstElementChild.style.transform='scaleX('+clamp(amount,0,1)+')';
}
function readHands(points,now){
 const protectedView=document.body.classList.contains('diving')||opening||finalAt||desk.open||curtain.open||document.body.classList.contains('clean');
 if(protectedView){resetAdvanced();detectorState.inhibit(now,500);label('手势已暂停');return}
 const filtered=pilotFilter(points,now);
 if(!filtered){detectorState.inhibit(now,250);resetAdvanced();return}
 points=filtered;
 const blocked=pointer||touches.size||get('guide').open||get('groups').open||get('maker').open||document.hidden;
 const screen=blocked?'blocked':viewer.open?(zoom>1.01?'zoom':'photo'):realm.open?realm.dataset.mode:'tree';
 if(points.length)lastSeen=now;
 if(blocked||!points.length)resetAdvanced();
 if(extraInput(points,now,screen)){detectorState.inhibit(now,340);return}
 const result=detectorState.read(points,now,screen);
 if(lockShow&&result.action&&!['movie','pause'].includes(result.action)){label('演出锁定');return}
 label(result.text,result.amount);
 if(!result.action)return;
 switch(result.action){
 case 'movie':toggleFilm();break;
 case 'photo':if(pictures.length)show(current);else label('请先选择照片');break;
 case 'pause':setPlaying(false);break;
 case 'step':if(viewer.open)turnPage(result.value);else moveFlight(result.value);break;
 case 'grab':setPlaying(false);break;
 case 'zoom':setZoom(zoom+result.value);break;
 case 'heart':case 'tunnel':openRealm(result.action);break;
 case 'rotate':pendingYaw+=result.value;wake();break;
 case 'scatter':if(!destination)setTree(1);break;
 case 'gather':setTree(0);break;
 case 'back':if(viewer.open)viewer.close();else if(realm.open)realm.close();else setTree(0);break;
 }
}
function rotateWithHand(dt,now){
 if(!lastSeen||now-lastSeen>300){
  pendingYaw=0;
  if(!pointer&&!reducedMotion.matches)tree.rotation.y+=dt*(.095+.033*progress);
 }else{
  const step=pendingYaw*(1-Math.exp(-18*dt));tree.rotation.y+=step;pendingYaw-=step;
 }
}
// Camera is opt-in. A cancelled request must never reopen a camera track.
const hands=get('hands'), video=get('handVideo');
const image=handView.getContext('2d',{alpha:false});
let cameraRun=null, handTimer=null;
async function createModel(){
  const {FilesetResolver,HandLandmarker}=await import('./mediapipe/vision_bundle.mjs');
  const vision=await FilesetResolver.forVisionTasks('./mediapipe/wasm');
  const detector=await HandLandmarker.createFromOptions(vision,{
    baseOptions:{modelAssetPath:'./mediapipe/hand_landmarker.task',delegate:'CPU'},
    runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.62,minHandPresenceConfidence:.62,minTrackingConfidence:.6
  });
  return {detector,connections:HandLandmarker.HAND_CONNECTIONS};
}
function stopHands(){clearPilot();dim=0;
  const run=cameraRun;
  cameraRun=null;
  clearInterval(handTimer);
  handTimer=null;
  run?.cancelWorker?.();run?.worker?.terminate();run?.stream?.getTracks().forEach(track=>track.stop());
  video.pause();
  video.srcObject=null;
  image.setTransform(1,0,0,1,0,0);
  image.clearRect(0,0,W,handHeight);
  resetGesture();
  hands.setAttribute('aria-pressed','false');
  hands.title='开启手势控制，仅在本机识别';
  hands.setAttribute('aria-label',hands.title);
  handPanel.hidden=true;
  feedback.hidden=true;
  run?.model?.detector.close();
}
function capture(run){
  if(run!==cameraRun || run.busy || document.hidden || video.readyState<2 ||
      !video.videoWidth || !video.videoHeight || video.currentTime===run.lastFrame) return;
  run.lastFrame=video.currentTime;
  const now=performance.now();
  const vw=video.videoWidth, vh=video.videoHeight;
  const scale=Math.max(W/vw,handHeight/vh);
  const sw=W/scale, sh=handHeight/scale;
  // Crop a centered 4:3 region, mirror it once and submit that exact image.
  image.setTransform(-1,0,0,1,W,0);
  image.drawImage(video,(vw-sw)/2,(vh-sh)/2,sw,sh,0,0,W,handHeight);
  image.setTransform(1,0,0,1,0,0);
  submitFrame(run,now);
}
async function modelWithWorker(run){
 if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap)return createModel();
 try{
  const worker=run.worker=new Worker('./hand-worker.js');
  const init=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('timeout')),30000);
   run.cancelWorker=()=>{clearTimeout(timeout);reject(Error('cancel'))};
   worker.onerror=run.cancelWorker;
   worker.onmessage=e=>{if(e.data.ready){clearTimeout(timeout);resolve(e.data)}else run.cancelWorker()};
   worker.postMessage({start:true});
  });
  if(run!==cameraRun)throw Error('cancel');
  run.cancelWorker=null;
  worker.onmessage=e=>{
   if(run!==cameraRun)return;
   run.busy=false;
   if(e.data.failed){fallbackModel(run);return}
   if(performance.now()-e.data.at<480)presentHands(run,e.data.landmarks,e.data.at);
  };
  worker.onerror=()=>fallbackModel(run);
  return {connections:init.edges,detector:{close:()=>worker.terminate()}};
 }catch{
  run.worker?.terminate();run.worker=run.cancelWorker=null;
  if(run===cameraRun)return createModel();
  throw Error('cancel');
 }
}
async function fallbackModel(run){
 if(cameraRun!==run||run.restarting)return;
 run.restarting=run.busy=true;run.worker?.terminate();run.worker=null;
 try{
  const model=await createModel();if(cameraRun!==run){model.detector.close();return}
  run.model=model;run.busy=false;
 }catch{if(cameraRun===run){stopHands();message('手势未就绪，请使用屏幕按钮。')}}
}
function presentHands(run,list,now){
 if(cameraRun!==run||document.hidden)return;
 readHands(list,now);
 for(const points of list){
  if(points.length!==21)continue;
  image.strokeStyle='#ffdd92';image.lineWidth=2;image.beginPath();
  for(const {start,end} of run.model.connections){
   image.moveTo(points[start].x*W,points[start].y*handHeight);
   image.lineTo(points[end].x*W,points[end].y*handHeight);
  }
  image.stroke();image.fillStyle='#ffde97';
  for(const p of points){image.beginPath();image.arc(p.x*W,p.y*handHeight,3,0,TAU);image.fill()}
 }
 if(dim>=3)label('光线偏暗，请补光');
}
function submitFrame(run,now){
 if(!run.sampleAt||now-run.sampleAt>750){
  run.sampleAt=now;let l=0;
  const pixels=image.getImageData(0,0,W,handHeight).data;
  for(let i=0;i<pixels.length;i+=128)l+=pixels[i+1];
  dim=l*128/pixels.length<34?dim+1:0;
 }
 if(run.worker){
  run.busy=true;
  createImageBitmap(handView).then(frame=>{
   if(run!==cameraRun||!run.worker){frame.close();return}
   run.worker.postMessage({frame,at:now},[frame]);
  }).catch(()=>fallbackModel(run));
 }else presentHands(run,run.model.detector.detectForVideo(handView,now).landmarks,now);
}

async function startHands(){
  if(location.protocol==='file:'){
    message('请从线上链接打开手势功能，仍可点击或拖动');
    return;
  }
  if(!isSecureContext || !navigator.mediaDevices?.getUserMedia){
    message('请在支持摄像头的浏览器中通过本机地址或 HTTPS 打开');
    return;
  }
  const run={};
  feedback.hidden=true;
  cameraRun=run;
  hands.setAttribute('aria-pressed','true');
  hands.title='关闭手势并停止摄像头';
  hands.setAttribute('aria-label',hands.title);
  placeMonitor();handPanel.hidden=false;
  label('等待授权');
  let phase='camera';
  try{
    const stream=await navigator.mediaDevices.getUserMedia({
      video:{facingMode:{ideal:'user'},width:{ideal:640},height:{ideal:480},
        aspectRatio:{ideal:W/handHeight},frameRate:{ideal:10}},audio:false
    });
    if(run!==cameraRun){ stream.getTracks().forEach(track=>track.stop()); return; }
    run.stream=stream;
    stream.getVideoTracks()[0].addEventListener('ended',()=>{
      if(cameraRun===run){ stopHands(); message('摄像头已断开，点击手势可重试'); }
    },{once:true});
    video.srcObject=stream;
    await video.play();
    if(run!==cameraRun) return;
    phase='model';
    label('载入本地模型…');
    const model=await modelWithWorker(run);
    if(run!==cameraRun){ model.detector.close(); return; }
    run.model=model;
    label('请将手放入画面');
    message('比 1 打开照片 · 剪刀手放映\n双手比心，或双掌靠近后向两侧拉开',3800);
    handTimer=setInterval(()=>{
      try{ capture(run); }
      catch(error){
        console.error('Hand detection failed',error);
        if(run===cameraRun){ stopHands(); message('手势识别已停止，仍可点击或拖动'); }
      }
    },samplePeriod);
  }catch(error){
    console.error('Camera or local model error',error);
    if(run!==cameraRun) return;
    stopHands();
    const reason=phase==='model' ? '手势模型加载失败，请检查网络后重试' :
      error.name==='NotAllowedError' ? '未获摄像头权限，仍可点击或拖动' :
      '摄像头不可用，请检查设备或关闭其他占用摄像头的应用';
    message(reason);
  }
}
hands.onclick=()=>cameraRun ? stopHands() : startHands();
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && cameraRun) stopHands();
});
window.addEventListener('pagehide',()=>{ if(cameraRun) stopHands(); });
const picture=get('picture'),realm=get('realm'),meter=get('filmTrack').firstElementChild;
let zoom=1,panX=0,panY=0,playing=false,filmTimer=0,ready=false,drift=null,flightIn=null;
const touches=new Map();
let filmMs=5300;
function placeMonitor(){
 const parent=viewer.open?viewer:realm.open?realm:document.body;
 parent.append(handPanel,feedback);
}
function help(){
 detectorState.inhibit(performance.now(),700);
 if(playing)setPlaying(false);
 if(realm.open)playFlight(false);
 get('guide').showModal();
}
get('instructions').onclick=get('helpCam').onclick=help;
get('endCam').onclick=stopHands;
get('guide').onclose=()=>detectorState.inhibit(performance.now(),600);
document.addEventListener('pointerdown',()=>detectorState.inhibit(performance.now(),480),true);
function setZoom(value,x=panX,y=panY){
 zoom=clamp(value,1,4);
 if(zoom<1.045)zoom=1;
 const mx=Math.max(0,(photo.offsetWidth*zoom-picture.clientWidth)/2);
 const my=Math.max(0,(photo.offsetHeight*zoom-picture.clientHeight)/2);
 panX=clamp(x,-mx,mx);panY=clamp(y,-my,my);
 photo.style.transform='translate('+panX+'px,'+panY+'px) scale('+zoom+')';
 get('resetZoom').textContent=Number(zoom.toFixed(1))+'×';
 picture.classList.toggle('zoomed',zoom!==1);
 picture.ariaLabel=zoom===1?'下一张照片':'拖动查看细节，轻点还原';
}
function manualZoom(v){
 if(photo.hidden)return;
 setPlaying(false);flightIn?.cancel();setZoom(v);
}
get('smaller').onclick=()=>manualZoom(zoom-.5);
get('bigger').onclick=()=>manualZoom(zoom+.5);
get('resetZoom').onclick=()=>manualZoom(1);
photo.onload=()=>{if(zoom>1)setZoom(zoom)};
window.addEventListener('resize',()=>{if(viewer.open)setZoom(zoom)});
picture.addEventListener('wheel',e=>{
 e.preventDefault();manualZoom(zoom*Math.exp(-e.deltaY*.002));
},{passive:false});
let motion=null,skipTap=false;
const distTouches=()=>{const [a,b]=[...touches.values()];return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
picture.onpointerdown=e=>{
 if(e.button!==0)return;
 picture.setPointerCapture(e.pointerId);
 touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(touches.size===1){
  skipTap=false;motion={x:e.clientX,y:e.clientY,px:panX,py:panY,at:performance.now(),multi:false};
 }else{
  skipTap=true;motion.multi=true;motion.dist=distTouches();motion.z=zoom;manualZoom(zoom);
 }
};
picture.onpointermove=e=>{
 if(!touches.has(e.pointerId))return;
 touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(touches.size===2){setZoom(motion.z*distTouches()/motion.dist);return}
 if(motion.multi)return;
 const dx=e.clientX-motion.x,dy=e.clientY-motion.y;
 if(Math.hypot(dx,dy)>8)skipTap=true;
 if(zoom>1)setZoom(zoom,motion.px+dx,motion.py+dy);
};
function releaseTouch(e){
 if(!touches.delete(e.pointerId))return;
 if(e.type!=='pointerup')skipTap=true;
 if(touches.size||!motion)return;
 const dx=e.clientX-motion.x,dy=e.clientY-motion.y;
 if(e.type==='pointerup'&&!motion.multi&&zoom===1&&Math.abs(dx)>Math.max(44,picture.clientWidth*.075)&&
    Math.abs(dx)>1.8*Math.abs(dy)&&performance.now()-motion.at<850){
  skipTap=true;turnPage(dx<0?1:-1);
 }
 motion=null;
}
picture.onpointerup=picture.onpointercancel=picture.onlostpointercapture=releaseTouch;
picture.onclick=e=>{
 if(e.detail&&skipTap){skipTap=false;return}
 if(zoom>1)manualZoom(1);else turnPage(1);
};
function clearTimer(){
 clearTimeout(filmTimer);filmTimer=0;
 meter.getAnimations().forEach(a=>a.cancel());
}
function runClock(){
 clearTimer();
 if(!playing||!ready||!viewer.open||document.hidden)return;filmMs=segment();
 if(!reducedMotion.matches){
  meter.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:filmMs,fill:'forwards'});
  drift?.cancel();
  drift=photo.animate(cameraMotion(),{duration:filmMs+450,fill:'forwards',easing:'ease-in-out'});
 }
 const id=requestId;
 filmTimer=setTimeout(()=>{
  if(!viewer.open||id!==requestId||!playing)return;
  nextScene();
},filmMs);

}
function setPlaying(on){if(!on){act.hidden=duo.hidden=true;for(const e of [act,duo])e.getAnimations().forEach(a=>a.cancel())}
 playing=on;
 viewer.classList.toggle('playing',on);
 get('project').textContent=on?'暂停':'放映';
 get('project').ariaPressed=String(on);
 get('project').ariaLabel=on?'暂停放映':'自动放映';
 drift?.cancel();drift=null;
 if(on)setZoom(1);
 runClock();
}
function toggleFilm(){
 if(!pictures.length){message('请先打开相册');return}
 if(!viewer.open){
  if(realm.open&&realm.dataset.mode==='tunnel')current=Math.round(cursor);
  show(current===pictures.length-1?0:current);
  setPlaying(true);
 }else{
  if(!playing&&!program&&current===pictures.length-1)show(0,1);
  setPlaying(!playing);
 }
}
function prepareSlide(dir){act.hidden=duo.hidden=true;for(const el of [act,duo])el.getAnimations().forEach(a=>a.cancel());if(dir)cue('fly');
 clearTimer();ready=false;get('ambient').hidden=true;get('ambient').removeAttribute('src');
 flightIn?.cancel();drift?.cancel();
 picture.querySelectorAll('.outgoing,.dustTrail').forEach(n=>n.remove());
 if(dir&&viewer.open&&!photo.hidden&&photo.naturalWidth&&!reducedMotion.matches){
  const old=document.createElement('canvas'),w=photo.offsetWidth,h=photo.offsetHeight;
  old.width=Math.min(1200,photo.naturalWidth);old.height=Math.round(old.width*photo.naturalHeight/photo.naturalWidth);
  old.className='outgoing';old.style.width=w+'px';old.style.height=h+'px';
  old.getContext('2d').drawImage(photo,0,0,old.width,old.height);
  picture.append(old);
  const move=old.animate([{opacity:1,transform:'none'},{opacity:0,transform:'perspective(900px) translateX('+(-dir*64)+'%) translateZ(-460px) rotateY('+(dir*33)+'deg)'}],{duration:680,easing:'ease-in-out',fill:'forwards'});
  move.onfinish=()=>old.remove();
  const sparks=document.createElement('div');sparks.className='dustTrail';
  for(let i=0;i<34;i++){
   const spark=document.createElement('i');
   spark.style.top=(20+rand()*60)+'%';spark.style.left=(30+rand()*40)+'%';
   sparks.append(spark);
   spark.animate([{opacity:0},{opacity:1,offset:.22},{opacity:0,transform:'translate('+(-dir*(30+rand()*300))+'px,'+(rand()*160-80)+'px) scale(.1)'}],{delay:rand()*130,duration:450+rand()*350});
  }
  picture.append(sparks);setTimeout(()=>sparks.remove(),1000);
 }
 setZoom(1);
 if(dir&&!reducedMotion.matches)flightIn=picture.animate([{filter:'brightness(.6)'},{filter:'brightness(1)'}],{duration:760});
}
function slideReady(){
 ready=true;
 if(photo.src){
  const blur=get('ambient');
  blur.src=photo.src;blur.hidden=false;
 }
 if(photo.src&&!reducedMotion.matches){
  photo.animate([{opacity:.55,filter:'brightness(1.4)'},{opacity:1,filter:'brightness(1)'}],{duration:420});
 }
 runClock();
}
function endScreening(){program=null;
 ready=false;get('ambient').removeAttribute('src');setPlaying(false);setZoom(1);touches.clear();motion=null;skipTap=false;
 picture.querySelectorAll('.outgoing,.dustTrail').forEach(n=>n.remove());
}
function turnPage(dir){setPlaying(false);if(program){program.pos=(program.pos+dir+program.list.length)%program.list.length;show(program.list[program.pos],dir)}else show(current+dir,dir)}
get('film').onclick=get('project').onclick=get('toFilm').onclick=toggleFilm;
get('back').onclick=()=>turnPage(-1);
get('next').onclick=()=>turnPage(1);
viewer.onkeydown=e=>{
 if(get('guide').open||e.repeat)return;
 const cmd={ArrowLeft:()=>turnPage(-1),ArrowRight:()=>turnPage(1),'+':()=>manualZoom(zoom+.5),'-':()=>manualZoom(zoom-.5),'0':()=>manualZoom(1), ' ':toggleFilm}[e.key];
 if(cmd){e.preventDefault();cmd()}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)setPlaying(false)});
window.addEventListener('pagehide',()=>{if(playing)setPlaying(false)});
// Both scenes share a single projected star field and a small pool of photo planes.
const space=get('stardust'),sky2=space.getContext('2d'),deck=get('memories'),seek=get('seek');
let cursor=0,travelling=false,sceneTime=0,sceneFrame=0,sceneLast=0,sw=0,sh=0,cardStamp=-1;
const planes=new Map();
let stars;
function openRealm(kind){cue(kind==='heart'?'bell':'portal');
 if(!pictures.length&&kind==='tunnel'){message('请先打开相册');return}
 if(viewer.open){setPlaying(false);viewer.close()}
 if(!realm.open)realm.showModal();
 ++groupRequest;
 placeMonitor();disposeCards();
 realm.dataset.mode=kind;
 realm.ariaLabel=get('sceneTitle').textContent=kind==='heart'?'星光寄语':'时光隧道';
 cursor=current;seek.max=String(Math.max(1,pictures.length));seek.value=String(cursor+1);
 sceneTime=0;cardStamp=-1;
 get('toFilm').hidden=!pictures.length;
 stars??=Array.from({length:mobile?1100:1950},(_,i)=>{
  const a=rand()*TAU,b=rand()*TAU,d=(rand()-.5)*(i%5?.047:.20);
  const x=sin(a)**3,y=-(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))/16;
  return {x:x*(1+d)+d*cos(b),y:y*(1+d)+d*sin(b),z:sin(b)*.16,a,b,r:.34+rand()*1.05,p:rand(),h:rand()**4};
 });
 fitSpace();playFlight(kind==='tunnel'&&!reducedMotion.matches);resumeFlight();
}
function fitSpace(){
 sw=innerWidth;sh=innerHeight;
 const ratio=Math.min(1.65,devicePixelRatio,Math.sqrt(2100000/(sw*sh)));
 space.width=Math.round(sw*ratio);space.height=Math.round(sh*ratio);
 sky2.setTransform(ratio,0,0,ratio,0,0);
}
function requestSpace(){
 if(!sceneFrame&&realm.open&&!viewer.open&&!document.hidden)sceneFrame=requestAnimationFrame(drawSpace);
}
function suspendFlight(){
 cancelAnimationFrame(sceneFrame);sceneFrame=0;sceneLast=0;
}
function resumeFlight(){sceneLast=0;requestSpace()}
function playFlight(on){
 travelling=on&&pictures.length>1;
 get('flightPlay').textContent=travelling?'Ⅱ':'▶';
 get('flightPlay').ariaLabel=travelling?'暂停穿行':'继续穿行';
 requestSpace();
}
function seekFlight(index){
 cursor=clamp(index,0,pictures.length-1);cardStamp=-1;
 playFlight(false);requestSpace();
}
function moveFlight(n){seekFlight(Math.round(cursor)+n)}
function removeCard(id){
 const card=planes.get(id);
 if(card.url)URL.revokeObjectURL(card.url);
 card.el.remove();planes.delete(id);
}
function disposeCards(){for(const i of planes.keys())removeCard(i)}
function getCard(id){
 if(planes.has(id))return planes.get(id).el;
 const el=document.createElement('button'),im=new Image(),card={el,im};
 el.className='memory';el.ariaLabel='查看第 '+(id+1)+' 张照片';el.disabled=true;
 im.alt='';el.append(im);deck.append(el);
 planes.set(id,card);
 el.onclick=()=>{playFlight(false);show(id)};
 ensureGroup(Math.floor(id/PAGE)).then(()=>{
  if(planes.get(id)!==card)return;
  const item=pictures[id];
  if(item.fileObject)card.url=URL.createObjectURL(item.fileObject);
  im.src=card.url||item.thumb;el.disabled=false;
  el.title=[item.date,item.title].filter(Boolean).join(' · ');
  im.onload=()=>{el.classList.toggle('vertical',im.naturalHeight>im.naturalWidth)};
  if(id===Math.round(cursor))updateStamp();
 }).catch(()=>{if(planes.get(id)===card){el.textContent='重试';el.disabled=false;el.onclick=()=>{removeCard(id);requestSpace()}}});
 return el;
}
function updateStamp(){
 const id=Math.round(cursor),item=pictures[id];
 
 cardStamp=id;seek.value=String(id+1);
 get('enterPhoto').textContent=(id+1)+' / '+pictures.length;
 get('enterPhoto').ariaLabel='打开第 '+(id+1)+' 张照片';
 get('stamp').textContent=item?[item.date,item.issue?'第 '+item.issue+' 期':'',item.title].filter(Boolean).join('  ·  '):'正在穿行…';
}
function projectCards(heart,t,arrival){
 const visible=new Set(),n=pictures.length,portrait=sw<sh;
 const low=heart?0:Math.max(0,Math.floor(cursor)-1),end=heart?Math.min(8,n):Math.min(n,Math.floor(cursor)+13);
 for(let j=low;j<end;j++){
  const id=heart?(current+j)%n:j,el=getCard(id);
  visible.add(id);
  let x,y,rot,tilt,size,alpha,z;
  if(heart){
   const a=TAU*j/end+t*.095+.16;
   const rx=Math.min(sw*.402,sh*.67),ry=Math.min(sh*.353,sw*.59);
   z=.5+.5*cos(a);
   x=sw*.5+rx*sin(a)*arrival;
   y=sh*.483+ry*cos(a)*arrival;
   size=Math.min(sw*.147,sh*.161)*(.71+.32*z);
   rot=sin(a*2+t*.23)*8;tilt=-11*sin(a);alpha=arrival*(.64+.35*z);
  }else{
   const rel=j-cursor,side=j%2===0?-1:1;
   // Perspective projection through a corridor, vanishing point on the horizon.
   const depth=1+rel*.35;
   z=1/depth;
   const lean=sin(j*1.76)*.022;
   x=sw*.5+side*sw*.303*z;
   y=sh*.468+((Math.floor(j/2)%2?-.193:.159)+lean)*sh*z;
   size=Math.min(sw*(portrait?.37:.311),sh*.53)*z;
   rot=side*(1+sin(j)*1.5);tilt=-side*28;
   alpha=clamp((1+rel)*1.28,0,1)*clamp((12-rel)/5,.1,1)*arrival;
   el.classList.toggle('nearest',id===Math.round(cursor));
  }
  el.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) perspective(850px) rotateY('+tilt+'deg) rotateZ('+rot+'deg) scale('+size/320+')';
  el.style.opacity=alpha;el.style.zIndex=String(Math.round(z*80));el.style.pointerEvents=alpha>.35?'auto':'none';
 }
 for(const i of planes.keys())if(!visible.has(i))removeCard(i);
 if(!heart&&cardStamp!==Math.round(cursor))updateStamp();
}
function magicDust(heart,t,arrival){
 const c=sky2,unit=Math.min(sw,sh),cx2=sw/2,cy2=sh*(heart?.465:.468);
 c.clearRect(0,0,sw,sh);c.globalCompositeOperation='lighter';
 const heartSize=Math.min(sw*.355,sh*.313)*(1+.018*sin(t*2.2));
 const scale=Math.max(sw,sh)*.48;
 if(heart&&arrival>.38){
  c.save();
  c.globalAlpha=clamp((arrival-.38)*1.75,0,1);
  for(let j=0;j<4;j++){
   c.beginPath();
   for(let k=0;k<=240;k++){
    const a=TAU*k/240,d=heartSize*(1+.008*j*sin(a*7+t+j));
    const x=cx2+d*sin(a)**3;
    const y=cy2-d*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))/16;
    if(k)c.lineTo(x,y);else c.moveTo(x,y);
   }
   c.shadowColor='#ff801a';c.shadowBlur=j===0?20:8;
   c.strokeStyle=['#f4942538','#ffd0649a','#ffe7a6a1','#ffb83567'][j];
   c.lineWidth=Math.max(j===0?4:.68,unit*(j===0?.013:.0017));c.stroke();
  }
  c.restore();
 }
 if(!heart){
  const g=c.createRadialGradient(cx2,cy2,0,cx2,cy2,unit*.27);
  g.addColorStop(0,'#fffddf');g.addColorStop(.018,'#ffe7a9');g.addColorStop(.085,'#e48e3b8c');
  g.addColorStop(.36,'#6c75ab2c');g.addColorStop(1,'#19748b00');
  c.fillStyle=g;c.fillRect(0,0,sw,sh);
  for(let j=0;j<16;j++){
   const a=TAU*j/16+.045*sin(t*.2);
   stroke(c,cx2,cy2,cx2+sw*cos(a),cy2+sh*sin(a),j%2?.58:1.2,j%2?'#fdb05d32':'#dbe9ff16');
  }
  stroke(c,cx2-sw*.4,cy2,cx2+sw*.4,cy2,.9,'#fff2b953');
 }
 for(let i=0;i<stars.length;i++){
  const s=stars[i],f=.65+.33*sin(s.b+t*2.2);
  let x,y,size;
  if(heart){
   const k=i%6===0?0:arrival;
   const depth=1+s.z*.30*sin(t*.53+s.a);
   const r=scale*s.r*(1-k);
   x=cx2+heartSize*s.x*k*depth+r*cos(s.b+t*.13);
   y=cy2+heartSize*s.y*k*depth+r*sin(s.b+t*.13);
   size=(.0048+s.h*.019)*unit*(.58+f);
   c.globalAlpha=(i%6?.93:.36)*f;
  }else{
   const phase=(s.p+cursor*.032+t*.012)%1;
   const r=s.r*unit*.045/(1.035-phase);
   x=cx2+r*cos(s.a)*sw/unit;y=cy2+r*sin(s.a)*sh/unit;
   size=1.65+r*.045*s.h;
   c.globalAlpha=clamp(r/unit*4,.14,.8)*f;
   if(r>unit*.065&&i%2===0)stroke(c,x,y,x+(x-cx2)*.165,y+(y-cy2)*.165,.4+r/unit,i%2?'#f8cb86bf':'#c2eeffab');
  }
  if(x<0||y<0||x>sw||y>sh)continue;
  const tile=i%15===0?8:i%7===0?10:6;
  if(tile===8)size*=3.6;
  c.drawImage(atlas,tile%4*128,Math.floor(tile/4)*128,128,128,x-size*.5,y-size*.5,size,size);
 }
 c.globalAlpha=1;c.globalCompositeOperation='source-over';
}
function drawSpace(now){
 sceneFrame=0;
 if(!realm.open||viewer.open||document.hidden)return;
 if(sceneLast&&now-sceneLast<31&&!reducedMotion.matches){requestSpace();return}
 const dt=sceneLast?Math.min(.4,(now-sceneLast)/1000):0;sceneLast=now;
 if(!reducedMotion.matches)sceneTime+=dt;
 const heart=realm.dataset.mode==='heart';
 if(!heart&&travelling){
  cursor=Math.min(pictures.length-1,cursor+dt*.53);
  if(cursor>=pictures.length-1)playFlight(false);
 }
 const arrival=reducedMotion.matches?1:1-(1-clamp(sceneTime/(heart?1.7:.8),0,1))**3;
 magicDust(heart,sceneTime,arrival);projectCards(heart,sceneTime,arrival);
 if(!reducedMotion.matches||travelling)requestSpace();
}
get('passage').onclick=()=>openRealm('tunnel');
get('secretWish').onclick=()=>openRealm('heart');
get('exitScene').onclick=()=>realm.close();
get('earlier').onclick=()=>moveFlight(-1);
get('later').onclick=()=>moveFlight(1);
get('flightPlay').onclick=()=>{
 if(!travelling&&cursor>=pictures.length-1)cursor=0;
 playFlight(!travelling);
};
get('enterPhoto').onclick=()=>{playFlight(false);show(Math.round(cursor))};
seek.oninput=()=>seekFlight(Number(seek.value)-1);
realm.onkeydown=e=>{
 if(e.target===seek||realm.dataset.mode!=='tunnel')return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();moveFlight(e.key==='ArrowLeft'?-1:1)}
};
realm.onclose=()=>{
 if(realm.open)return;
 suspendFlight();travelling=false;disposeCards();placeMonitor();wake();
};
window.addEventListener('resize',()=>{if(realm.open){fitSpace();requestSpace()}});
document.addEventListener('visibilitychange',()=>document.hidden?suspendFlight():resumeFlight());
reducedMotion.addEventListener?.('change',()=>{if(reducedMotion.matches)playFlight(false);requestSpace()});
const desk=get('desk'),curtain=get('curtain'),act=get('act'),duo=get('pairShot');
const milestones=new Map();
const fav=new Set(),picks=new Set(),sheetUrls=[];
const activeDialogs=()=>document.querySelector('dialog[open]');
let lockShow=false,advanced=false,program=null,booking=0,chosenMark='',userMark=false;
const chapters=[['相遇','还记得我们第一次见面吗？'],['同行','有些路，一起走过就记住了。'],['笑容','喜欢照片里笑着的你。'],['陪伴','谢谢你在我身边。'],['我们','愿每一次相遇，都值得被记住。']];
function deskStatus(t){get('deskNote').textContent=t}
function tabTo(id){
 for(const b of desk.querySelectorAll('[data-tab]')){
  b.ariaPressed=String(b.dataset.tab===id);get(b.dataset.tab).hidden=b.dataset.tab!==id;
 }
 deskStatus('');desk.scrollTop=0;
 if(id==='people')loadSheet(false);
 if(id==='stage')statusOnly();
}
for(const b of desk.querySelectorAll('[data-tab]'))b.onclick=()=>tabTo(b.dataset.tab);
function openDesk(tab='cuts'){
 finishIntro();desk.showModal();tabTo(tab);detectorState.inhibit(performance.now(),700);
}
get('deskButton').onclick=()=>openDesk();
desk.onclose=()=>{++booking;clearSheet();detectorState.inhibit(performance.now(),600);wake()};
get('locked').onchange=e=>{lockShow=e.target.checked;deskStatus(lockShow?'已开启演出锁定':'已解除锁定')};
get('extended').onchange=e=>{advanced=e.target.checked;resetAdvanced()};
get('lens').onchange=e=>{lens=e.target.value;desk.close();wake()};
get('grade').onchange=e=>{choice=Number(e.target.value);applyGrade(choice<0?(mobile?1:2):choice);statusOnly()};
function resetHome(){document.body.classList.remove('diving');
 finishIntro();stopFinale();setPlaying(false);program=null;
 if(cameraRun)stopHands();
 for(const d of document.querySelectorAll('dialog[open]'))d.close();
 document.body.classList.remove('clean');get('clean').ariaPressed='false';
 get('clean').title=get('clean').ariaLabel='只看风景';
 current=Math.min(current,Math.max(0,pictures.length-1));tree.rotation.y=0;
 lens='normal';get('lens').value=lens;tiltAdjust=0;setTree(0);wake();
}
get('homeBtn').onclick=resetHome;
window.addEventListener('keydown',e=>{
 if(get('maker').open||e.target.matches('input,textarea,select')||e.repeat)return;
 if(e.code==='KeyH')resetHome();
 if(e.code==='KeyL'&&!activeDialogs())lightAll();
 if(e.code==='KeyD'&&!activeDialogs())openDesk();
 if(e.key==='Escape'&&opening)finishIntro();
});
async function getAll(){
 if(!pictures.length)throw Error('请先打开相册或选择照片');
 if(pictures.some(item=>!item))throw Error('照片没有完全加载');
}
function clearSheet(){
 get('contactSheet').replaceChildren();sheetUrls.splice(0).forEach(u=>URL.revokeObjectURL(u));
}
function starToggle(){
 if(!pictures[current])return;
 if(fav.has(current))fav.delete(current);else{fav.add(current);cue('ice');burst(innerWidth*.5,innerHeight*.45,1)}
 syncStar();message(fav.has(current)?'已加入本次收藏':'已取消收藏',1000);
}
function syncStar(){
 const on=fav.has(current);get('starPick').textContent=on?'★':'☆';get('starPick').ariaPressed=String(on);
 get('starPick').ariaLabel=on?'移出收藏':'收藏照片';
}
get('starPick').onclick=starToggle;
function syncSheet(){
 const notes=get('moments');notes.replaceChildren();
 for(const id of picks){
  const row=document.createElement('label'),field=document.createElement('input');
  row.textContent='照片 '+(id+1);field.value=milestones.get(id)||'';field.maxLength=36;
  field.placeholder='如首次登台、担任角色、获奖（选填）';
  field.oninput=()=>{milestones.set(id,field.value.trim());get('permission').checked=false};
  row.append(field);notes.append(row);
 }
 for(const el of get('contactSheet').children){
  const id=Number(el.dataset.i);el.ariaPressed=String(picks.has(id));el.lastChild.textContent=picks.has(id)?'✓ '+([...picks].indexOf(id)+1):id+1;
 }
 get('playHero').textContent='放映我的章节 · '+picks.size+' 张';
}
async function loadSheet(only){
 const ticket=++booking;clearSheet();
 try{
  await getAll();if(ticket!==booking||!desk.open)return;
  for(let id=0;id<pictures.length;id++){
   if(only&&!fav.has(id))continue;
   const item=pictures[id],el=document.createElement('button'),im=new Image();
   el.dataset.i=id;im.loading='lazy';im.alt='照片 '+(id+1);el.title=item.title;
   if(item.fileObject){const u=URL.createObjectURL(item.fileObject);sheetUrls.push(u);im.src=u}else im.src=item.thumb;
   el.append(im,document.createElement('b'));el.onclick=()=>{
    if(picks.has(id))picks.delete(id);else picks.add(id);
    get('permission').checked=false;syncSheet();
   };
   get('contactSheet').append(el);
  }
  syncSheet();deskStatus(only&&!fav.size?'先在大图里点 ☆ 收藏。':'');
 }catch(e){deskStatus(pictures.length?'照片暂时未能载入，请重试。':'请先打开相册。')}
}
get('pickAll').onclick=()=>loadSheet(false);get('pickFav').onclick=()=>loadSheet(true);
get('resetPicks').onclick=()=>{picks.clear();get('permission').checked=false;syncSheet()};
for(const id of ['heroName','heroWish'])get(id).oninput=()=>get('permission').checked=false;
function planCut(kind){
 const all=pictures.map((_,i)=>i);
 if(kind==='personal')return [...picks];
 if(kind==='all')return all;
 const days=new Map();
 for(const i of all){
  const p=pictures[i],tag=p.date||'unsorted';
  if(!days.has(tag))days.set(tag,[]);
  days.get(tag).push(i);
 }
 const ordered=[...days].filter(([d])=>d!=='unsorted').sort(([a],[b])=>a.localeCompare(b)).map(x=>x[1]);
 if(ordered.length<5&&all.length>ordered.length) return all.filter((i)=>i%Math.ceil(all.length/(kind==='short'?10:30))===0);
 const count=Math.min(ordered.length,kind==='short'?10:30),out=[];
 for(let i=0;i<count;i++){
  const day=ordered[Math.round(i*(ordered.length-1)/Math.max(1,count-1))];
  const preferred=i===0||i>=count*.8?'大合照':i%4===0?'合影':'现场';
  out.push(day.find(k=>pictures[k].kind===preferred)??day[Math.floor(day.length/2)]);
 }
 return out;
}
async function runCut(kind){
 if(kind==='personal'&&(!picks.size||!get('permission').checked)){deskStatus('请选片并确认照片和寄语。');return}
 const ticket=++booking;deskStatus('正在整理片单…');
 try{
  await getAll();if(ticket!==booking||!desk.open)return;
  const list=planCut(kind);if(!list.length)return;
  desk.close();program={kind,list,pos:0,name:get('heroName').value.trim(),wish:get('heroWish').value.trim()};
  show(list[0]);setPlaying(true);cue('portal');
 }catch{deskStatus('请先打开相册，检查网络后再放映。')}
}
for(const b of desk.querySelectorAll('[data-cut]'))b.onclick=()=>runCut(b.dataset.cut);
get('playHero').onclick=()=>runCut('personal');
function nextFilm(){return program?program.list[program.pos+1]:current+1<pictures.length?current+1:undefined}
function nextScene(){
 const next=nextFilm();
 if(next===undefined){
  const done=program?.kind;
  setPlaying(false);
  if(done&&done!=='personal'){viewer.close();showMark()}
  else message('放映结束');
  return;
 }
 if(program)program.pos++;show(next,1);
}
function segment(){
 const item=pictures[current];
 if(!program||!item)return 5300;
 const {kind,list,pos,name,wish}=program;
 const chapter=Math.min(4,Math.floor(5*pos/list.length));
 const newAct=!pos||Math.floor(5*(pos-1)/list.length)!==chapter;
 const ms=kind==='short'?3900:kind==='best'?4900:kind==='personal'?5700:5300;
 const title=kind==='personal'?[name||'我的章节',[milestones.get(current),wish].filter(Boolean).join(' · ')]:chapters[chapter];
 act.replaceChildren();
 if(newAct||kind==='personal'){
  act.append(document.createTextNode(title[0]));
  const text=document.createElement('span');text.textContent=title[1];act.append(text);act.hidden=false;
  if(!reducedMotion.matches)act.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none',offset:.18},{opacity:1,offset:.81},{opacity:0}],{duration:ms*.87,fill:'forwards'});
 }
 const sib=kind==='best'&&item.date&&pictures.find((p,i)=>p.date===item.date&&i!==current&&p.thumb&&p.kind!==item.kind);
 if(sib&&!reducedMotion.matches){
  duo.src=sib.thumb;duo.hidden=false;duo.animate([{opacity:0,transform:'translateX(50px)'},{opacity:1,transform:'rotate(-4deg)',offset:.28},{opacity:1,offset:.77},{opacity:0}],{duration:ms*.94,fill:'forwards'});
 }
 get('page').textContent=(pos+1)+' / '+list.length;
 return ms;
}
function cameraMotion(){
 const i=pictures[current],title=i?.title||'';
 const group=i?.kind==='大合照',pair=i?.kind==='合影';
 if(group)return [{transform:'scale(1)'},{transform:'scale(.93)'}];
 if(pair)return [{transform:'translateX(-2%) scale(.95)'},{transform:'translateX(2%) scale(.95)'}];
 const award=/获奖|颁奖|嘉许|表彰/.test(title);
 return [{transform:'scale(.90)'},{transform:'scale(.98) translateY('+(award?'-.7%':'0')+')'}];
}

function dive(p,index){
 if(reducedMotion.matches||!p||activeDialogs()||quality===0){show(index);return}
 if(document.body.classList.contains('diving'))return;
 const bounds=p.getBoundingClientRect(),cx=innerWidth/2,cy=innerHeight/2;
 const image=p.querySelector('img').cloneNode();
 image.className='launchPhoto';image.style.cssText='left:'+bounds.left+'px;top:'+bounds.top+'px;width:'+bounds.width+'px;height:'+bounds.height+'px';
 document.body.append(image);document.body.classList.add('diving');cue('fly');
 const flight=image.animate([{transform:'perspective(800px) rotateY(0)'},{transform:'perspective(800px) translate3d('+((cx-bounds.x)*.38)+'px,'+((cy-bounds.y)*.45)+'px,200px) rotateY(-21deg) scale(1.5)',offset:.44},{transform:'translate('+(cx-bounds.left-bounds.width/2)+'px,'+(cy-bounds.top-bounds.height/2)+'px) scale('+Math.min(innerWidth*.75/bounds.width,innerHeight*.7/bounds.height)+')'}],{duration:470,easing:'cubic-bezier(.3,.05,.3,1)',fill:'forwards'});
 flight.onfinish=()=>{image.remove();const go=document.body.classList.contains('diving');document.body.classList.remove('diving');if(go&&!activeDialogs())show(index)};
}

let soundOn=false,ac,liveNodes=new Set(),ambience=null;
const sounds=new Map();
bgm.src='./score.mp3';
function gainSettings(){
 bgm.volume=+get('musicLevel').value/100;
 for(const v of liveNodes)v.gain.gain.value=v.volume*(+get('fxLevel').value/100);
}
function soundtrack(){
 music.ariaPressed=String(soundOn);
 music.title=music.ariaLabel=get('audioSwitch').textContent=soundOn?'暂停声音':'开启声音';
 get('introSound').textContent=soundOn?'静音':'开启声音';
}
function hush(){
 for(const v of liveNodes){try{v.node.stop()}catch{}}
 liveNodes.clear();ambience=null;bgm.pause();
}
async function cue(type){
 if(!soundOn||document.hidden||!ac)return;
 const [file,start,duration,vol]=({wind:['winter',0,9.95,.19],portal:['fx',6.7,3,.65],bell:['fx',9.75,4,.49],fly:['fx',7.18,1.54,.22],ice:['ice',0,2.95,.42],fire:['fire',0,3.97,.48]})[type];
 try{
  if(!sounds.has(file))sounds.set(file,fetch(file+'.mp3').then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b)).catch(e=>{sounds.delete(file);throw e}));
  const buffer=await sounds.get(file);
  if(!soundOn||document.hidden||liveNodes.size>6||type==='wind'&&ambience)return;
  const node=ac.createBufferSource(),gain=ac.createGain();node.buffer=buffer;
  const item={node,gain,volume:vol};liveNodes.add(item);gainSettings();
  node.connect(gain);gain.connect(ac.destination);node.onended=()=>{liveNodes.delete(item);if(ambience===item)ambience=null};
  if(type==='wind'){node.loop=true;ambience=item;node.start()}
  else{gain.gain.setTargetAtTime(0,ac.currentTime+duration-.12,.04);node.start(0,start,duration)}
 }catch{if(soundOn)message('音效未就绪，可继续观看',1400)}
}
function enableAudio(on){
 soundOn=on;soundtrack();if(!on){hush();return}
 try{ac??=new (window.AudioContext||window.webkitAudioContext)();ac.resume();cue('wind');cue('bell')}catch{}
 gainSettings();bgm.play().catch(()=>{if(soundOn)message('请点音符重试播放')});
}
music.onclick=get('introSound').onclick=get('audioSwitch').onclick=()=>enableAudio(!soundOn);
get('quiet').onclick=()=>enableAudio(false);
get('musicLevel').oninput=get('fxLevel').oninput=gainSettings;
document.addEventListener('visibilitychange',()=>{if(document.hidden)hush();else if(soundOn)enableAudio(true)});
soundtrack();
const fx=get('effects'),brush=fx.getContext('2d'),mirror=get('iceMirror'),lake=mirror.getContext('2d');
let choice=-1,quality=mobile?1:2,lens='normal',tiltAdjust=0,opening=false,startAt=0,finalAt=0,lit=1,camZoom=1,pitch=0,viewShift=0,starOn=1;
let sampleAt=0,frameCount=0,measured=0,slow=0,fast=0,lastMirror=0,explosions=[],meteor=[],flareTime=0;
const profiles=[{fps:24,max:720000,d:1.05},{fps:30,max:1450000,d:1.5},{fps:60,max:2700000,d:2},{fps:60,max:5000000,d:2.5}];
function statusOnly(){
 get('stats').textContent=['节能','标准','高清','影院'][quality]+' · 目标 '+profiles[quality].fps+' 帧/秒 · '+(measured?'近期约 '+measured+' 帧/秒':'等待采样')+' · '+canvas.width+' × '+canvas.height;
}
function applyGrade(n){quality=n;fast=slow=frameCount=sampleAt=0;resize()}
function monitorFrame(now){
 if(!sampleAt)sampleAt=now;
 frameCount++;
 if(now-sampleAt<2050)return;
 measured=Math.round(1000*frameCount/(now-sampleAt));sampleAt=now;frameCount=0;
 if(choice>=0||reducedMotion.matches||opening||finalAt||activeDialogs()||document.hidden)return;
 const target=profiles[quality].fps;
 slow=measured<target*.70?slow+1:0;fast=measured>=target*.94?fast+1:0;
 if(slow>=2&&quality>0)applyGrade(quality-1);
 else if(fast>=7&&quality<(mobile?1:2))applyGrade(quality+1);
}
function setupAtmosphere(){
 const factor=Math.min(1.5,dpr);
 fx.width=Math.round(width*factor);fx.height=Math.round(height*factor);
 brush.setTransform(factor,0,0,factor,0,0);
 mirror.width=Math.round(width*.48);mirror.height=Math.round(height*.48);lake.setTransform(.48,0,0,.48,0,0);
}
function finishIntro(){
 if(!opening)return;
 opening=false;document.body.classList.remove('opening');document.body.style.removeProperty('--bloom');
 get('overture').hidden=true;get('frames').style.opacity='';
 document.querySelector('.night').style.opacity='';lit=starOn=camZoom=1;pitch=viewShift=0;
 brush.clearRect(0,0,width,height);wake();
}
function intro(){
 desk.close();stopFinale();if(viewer.open)viewer.close();if(realm.open)realm.close();
 startAt=performance.now();opening=true;get('overture').hidden=false;document.body.classList.add('opening');get('overture').firstElementChild.style.opacity=0;get('frames').style.opacity=0;document.querySelector('.night').style.opacity=0;
 setTree(0);progress=0;wake();
 try{localStorage.setItem('noel:premiere:1','seen')}catch{}
}
get('reprise').onclick=intro;get('skipIntro').onclick=finishIntro;
function burst(x,y,count=1){
 if(reducedMotion.matches)return;
 if(viewer.open){
  for(let j=0;j<22;j++){
   const el=document.createElement('i'),a=j*TAU/22;
   el.style.cssText='position:fixed;pointer-events:none;z-index:300;left:'+x+'px;top:'+y+'px;background:#ffde77;width:4px;height:4px;box-shadow:0 0 12px gold;border-radius:50%';
   viewer.append(el);el.animate([{opacity:1},{opacity:0,transform:'translate('+cos(a)*145+'px,'+sin(a)*145+'px)'}],620).onfinish=()=>el.remove();
  }
  return;
 }
 for(let j=0;j<count;j++)explosions.push({x,y,t:performance.now()+j*180,hue:rand()});
 explosions=explosions.slice(-8);wake();
}
function stopFinale(){finalAt=0;get('toastLight').hidden=true;document.body.classList.remove('celebrate');explosions=[];lit=1}
function lightAll(){
 finishIntro();desk.close();
 if(activeDialogs())return;
 progress=destination=0;document.body.classList.remove('open');get('action').textContent='散开星光';
 finalAt=performance.now();document.body.classList.add('celebrate');cue('bell');wake();
}
get('ignite').onclick=lightAll;
function advanceShot(now,t){
 const sec=(now-startAt)/1000;
 const r=(a,b)=>{let k=clamp((sec-a)/(b-a),0,1);return k*k*(3-2*k)};
 let shot=0;
 if(opening){
  if(sec>=12){finishIntro();return}
  const gather=r(5.1,8.6);
  lit=r(4.9,6.8);starOn=r(9.45,10.2);camZoom=.52+gather*.48;
  pitch=.53*(1-gather);viewShift=(.5*width-cx)*(1-r(8.1,11.2));
  document.querySelector('.night').style.opacity=r(1.4,4.1);
  get('frames').style.opacity=r(8,9.45);
  get('overture').firstElementChild.style.opacity=r(8.75,9.85)*(1-r(11.28,12));
  document.body.style.setProperty('--bloom',r(1.4,4.1));
  shot=1-gather;
  if(sec>=5&&flareTime<startAt){cue('portal');flareTime=now}
  if(sec>=9.5&&flareTime<startAt+9400){cue('bell');flareTime=now}
 }else{
  const tour=lens==='tour'&&!reducedMotion.matches;
  pitch=tiltAdjust+(tour?.33*sin(t*.35):lens==='high'?.65:lens==='low'?-.36:0);
  camZoom=lens==='close'?1.34:tour?1+.22*sin(t*.44):1;
  viewShift=tour?H*.032*sin(t*.72):0;
  starOn=lit=1;
 }
 if(finalAt){
  const dt=(now-finalAt)/1000;
  lit=.08+.92*clamp(dt/3.2,0,1);starOn=clamp((dt-2.9)*2,0,1);
  if(dt>3.1&&get('toastLight').hidden){get('toastLight').hidden=false;cue('fire');for(const k of [.24,.48,.82])burst(width*k,height*(.22+rand()*.22),2)}
  if(dt>9)stopFinale();
 }
 return shot;
}
function atmosphere(now,t,mix){
 const c=brush;c.clearRect(0,0,width,height);
 const seconds=(now-startAt)/1000;
 const center=base-H*.5;
 if(opening&&seconds<6.3){
  const u=clamp((seconds-3.55)/2.15,0,1);
  for(let j=0;j<42;j++){
   const a=Math.max(0,u-j*.006),x=width*(.13+.37*a),y=height*(.13+.66*a*a),s=(1-j/42)*Math.min(height,width)*.105;
   c.globalAlpha=(1-j/42)*clamp((6.3-seconds)*2,0,1);
   c.drawImage(atlas,0,256,128,128,x-s/2,y-s/2,s,s);
   if(u===0)break;
  }
 }
 c.globalAlpha=1;
 const floor=base+H*.062;
 if(quality&&now-lastMirror>90){
  lastMirror=now;lake.clearRect(0,0,width,height);
  // Reproject the lower lights in rippled ice, without reading pixels back from WebGL.
  const a=tree.rotation.y,co=cos(a),si=sin(a);
  for(let k=0;k<parts.length;k+=3){
   const p=parts[k];if(p.id<4||p.y>.46)continue;
   const rx=p.x*co+p.z*si,rz=p.z*co-p.x*si;
   if(rz<0)continue;
   const y=floor+(p.y+.06)*H*.6;
   if(y>height)continue;
   lake.globalAlpha=clamp(.31-p.y*.65,0,.27)*lit*(1-mix);
   const x=cx+rx*H+5*sin(y*1.13+t*1.7);
   lake.drawImage(atlas,256,128,128,128,x-14,y,29,7);
  }
 }
 if(!quality&&lastMirror){lake.clearRect(0,0,width,height);lastMirror=0}
 if(!opening&&mix<.7&&quality>0&&height>580){
  c.globalAlpha=1-mix;
  for(let i=0;i<3;i++){
   const side=i===0?-1:1,s=H*(i===2?.047:.066),x=cx+side*H*(i===2?.315:.37),y=floor-s*.22;
   c.save();c.translate(x,y);c.rotate(i===0?-.09:.05);
   c.fillStyle=i===1?'#175152':'#8f1730';c.fillRect(-s/2,-s,s,s);
   c.fillStyle='#fff2b4';c.fillRect(-s*.07,-s,s*.14,s);c.fillRect(-s*.5,-s*.76,s,s*.08);
   c.fillStyle='#d3953f';c.fillRect(-s*.55,-s*1.07,s*1.1,s*.16);
   for(let a of [-1,1]){c.beginPath();c.ellipse(a*s*.14,-s*1.13,s*.14,s*.073,a*-.5,0,TAU);c.strokeStyle='#ffdf82';c.lineWidth=2;c.stroke()}
   c.restore();
  }
 }
 c.globalAlpha=1;
 for(const b of explosions){
  let a=(now-b.t)/1400;if(a<0||a>=1)continue;
  for(let j=0;j<99;j++){
   const p=j*2.4,r=(.25+(j%12)/15)*Math.min(width,height)*.26*(1-(1-a)**3);
   const xx=b.x+r*cos(p),yy=b.y+r*sin(p)+a*a*98;
   c.globalAlpha=1-a;stroke(c,xx,yy,xx-9*cos(p),yy-9*sin(p),1.6,j%5?'#ffdd80':'#bffaff');
   c.drawImage(atlas,256,128,128,128,xx-9,yy-9,18,18);
  }
 }
 explosions=explosions.filter(b=>now-b.t<1400);c.globalAlpha=1;
 if(meteor.length){
  meteor=meteor.filter(p=>now-p.t<1200);
  for(const p of meteor){const a=(now-p.t)/1200;c.globalAlpha=1-a;c.drawImage(atlas,0,256,128,128,p.x-15,p.y-15,30,30)}
  c.globalAlpha=1;
 }
}

let markRun=0,markFrame=0;
const markPanel=get('matrix'),mc=markPanel.getContext('2d');
function decodePicture(src){
 const i=new Image();i.src=src;return i.decode().then(()=>i);
}
// Render the greeting locally. Never include names, notes or photos in asset URLs.
function closingCard() {
 const card=document.createElement('canvas');
 card.width=1280;card.height=760;
 const c=card.getContext('2d');
 const bg=c.createLinearGradient(0,0,1200,760);
 bg.addColorStop(0,'#071729');bg.addColorStop(.5,'#0f3447');bg.addColorStop(1,'#071426');
 c.fillStyle=bg;c.fillRect(0,0,1280,760);
 c.strokeStyle='#efd6a481';c.lineWidth=2;c.strokeRect(22,22,1236,716);
 for(let i=0;i<100;i++){
  const x=(i*197)%1190+45,y=(i*i*31)%670+45;
  if(x>120&&x<1160&&y>132&&y<650)continue;
  c.fillStyle=i%6?'#f9d18680':'#fff7cf';
  c.beginPath();c.arc(x,y,i%3+1,0,TAU);c.fill();
 }
 c.textAlign='center';
 c.font='86px Vibes, cursive';c.fillStyle='#ffd98c';
 c.fillText('Merry Christmas',640,152);
 c.fillStyle='#fff0c6';c.font='600 72px "Songti SC",serif';
 c.fillText(get('forName').textContent||'圣诞快乐',640,288,1100);
 c.fillStyle='#ffd687';c.fillText('✦',640,376);
 c.font='46px "Songti SC",serif';c.fillStyle='#fff4df';
 const letters=Array.from((get('wishText').textContent||get('defaultWish').textContent).replace(/\s+/g,' '));
 const rows=Math.max(1,Math.ceil(letters.length/20)),span=Math.ceil(letters.length/rows);
 for(let i=0;i<rows;i++)c.fillText(letters.slice(i*span,(i+1)*span).join(''),640,502+(i-(rows-1)/2)*73,1100);
 c.font='39px "Songti SC",serif';c.fillStyle='#ffda9d';c.fillText(get('fromText').textContent,640,655,1050);
 return card;
}
get('chooseMark').onclick=()=>get('localMark').click();
get('localMark').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 const u=URL.createObjectURL(file);
 try{await decodePicture(u);if(chosenMark)URL.revokeObjectURL(chosenMark);chosenMark=u;userMark=true;deskStatus('将在本机使用你选的会徽。')}
 catch{URL.revokeObjectURL(u);deskStatus('无法读取，请使用 PNG、JPEG 或 WebP。')}
};
async function showMark(){
 if(!pictures.length){deskStatus('请先打开相册。');return}
 const n=++markRun;
 desk.close();if(realm.open)realm.close();if(viewer.open)viewer.close();
 curtain.showModal();get('markWords').textContent='正在集齐照片…';
 try{
  const [,img]=await Promise.all([getAll(),chosenMark?decodePicture(chosenMark):closingCard()]);
  if(!curtain.open||n!==markRun)return;
  const tiles=[];
  for(let i=0;i<pictures.length;i+=8){
   if(!curtain.open||n!==markRun)return;
   await Promise.all(pictures.slice(i,i+8).map(async(item,j)=>{
    const source=item.thumb||URL.createObjectURL(item.fileObject);
    try{
     const im=await decodePicture(source);
     const s=document.createElement('canvas');s.width=96;s.height=72;
     s.getContext('2d').drawImage(im,0,0,96,72);tiles[i+j]=s;
    }finally{if(!item.thumb)URL.revokeObjectURL(source)}
   }));
  }
  if(!curtain.open||n!==markRun)return;
  const ox=0,oy=0,ow=img.width,oh=img.height;
  const sample=document.createElement('canvas');sample.width=320;sample.height=200;
  const sc=sample.getContext('2d',{willReadFrequently:true});
  sc.drawImage(img,ox,oy,ow,oh,0,0,320,200);
  const mask=sc.getImageData(0,0,320,200).data,points=[];
  for(let y=0;y<200;y+=2)for(let x=0;x<320;x+=2){
   const i=(y*320+x)*4;
   if(mask[i+3]>90&&(userMark?Math.min(mask[i],mask[i+1],mask[i+2])<190:mask[i]>175))points.push([x/320,y/200]);
  }
  const scatter=tiles.map((im,i)=>{
   const a=i*2.39996,r=.12+.53*Math.sqrt((i+.5)/tiles.length),dest=points[Math.floor(i*points.length/tiles.length)]||[rand(),rand()];
   return {im,dx:dest[0]-.5,dy:dest[1]-.5,a,r};
  });
  get('markWords').textContent='这棵树上的每一道光，都来自你。';
  const start=performance.now();let sound=false,previousFrame=0;
  cue('portal');
  function scene(now){
   if(!curtain.open||markRun!==n)return;
   if(now-previousFrame<31){markFrame=requestAnimationFrame(scene);return}previousFrame=now;
   const t=reducedMotion.matches?7:(now-start)/1000;
   const u=clamp((t-1.3)/3.3,0,1),g=u*u*(3-2*u),reveal=clamp((t-4.6)/1.3,0,1);
   const w=innerWidth,h=innerHeight,d=Math.min(1.6,devicePixelRatio);
   if(markPanel.width!==Math.round(w*d)||markPanel.height!==Math.round(h*d)){markPanel.width=Math.round(w*d);markPanel.height=Math.round(h*d)}
   mc.setTransform(d,0,0,d,0,0);mc.clearRect(0,0,w,h);mc.translate(w*.5,h*.46);
   const mw=Math.min(w*.84,h*.98*ow/oh*.7),mh=mw*oh/ow;
   if(reveal){
    mc.save();mc.globalAlpha=reveal;mc.fillStyle=userMark?'#fff':'#08192b';mc.shadowColor='#ffcd6d';mc.shadowBlur=36;
    mc.beginPath();mc.roundRect(-mw*.529,-mh*.54,mw*1.058,mh*1.08,10);mc.fill();mc.shadowBlur=0;
    mc.drawImage(img,ox,oy,ow,oh,-mw/2,-mh/2,mw,mh);mc.restore();
    if(!sound){cue('bell');sound=true}
   }
   for(const [i,b] of scatter.entries()){
    const a=b.a+(1-g)*t*.55,x=w*b.r*cos(a)*(1-g)+mw*b.dx*g,y=h*b.r*sin(a)*(1-g)+mh*b.dy*g;
    const size=Math.min(w,h)*(.086+.055*sin(i)**2)*(1-g)+mw*.039*g;
    mc.globalAlpha=(1-reveal)*(.78+.22*g);
    mc.drawImage(b.im,x-size/2,y-.375*size,size,size*.75);
    mc.strokeStyle='#ffe3a5';mc.lineWidth=.95;mc.strokeRect(x-size/2,y-.375*size,size,.75*size);
    if(reveal>0){
     mc.globalAlpha=Math.min(1,reveal*2);const rr=1.12+.14*sin(t+b.a);
     const v=.5+.5*sin(t*1.8+i*2.6),dissolve=clamp((t-8.5)/2.8,0,1),sx=cos(b.a)*mw*(.62+dissolve*.55)*rr,sy=sin(b.a)*mh*(.72+dissolve*.7)*rr;
     mc.drawImage(atlas,0,256,128,128,sx-12*v,sy-12*v,v*24,v*24);
    }
   }
   mc.globalAlpha=1;
   if(t>12.3&&!reducedMotion.matches){curtain.close();lightAll();return}
   if(t>9.2&&!reducedMotion.matches){
    mc.globalAlpha=clamp((t-9.2)/2,0,1);
    mc.fillStyle='#07152cf0';mc.fillRect(-w,-h,w*2,h*2);
    for(const p of scatter){
     const k=(t-9.2)*.32;
     const x=p.dx*mw*(1+k)+sin(p.a)*k*.21*w,y=p.dy*mh*(1+k);
     mc.drawImage(atlas,0,256,128,128,x-11,y-11,22,22);
    }
    mc.globalAlpha=1;
   }
   if(!reducedMotion.matches)markFrame=requestAnimationFrame(scene);
  }
  scene(start);
 }catch{if(n===markRun)get('markWords').textContent='未能集齐照片，请检查网络后重试。'}
}
get('markShow').onclick=()=>showMark();get('endMark').onclick=()=>curtain.close();
curtain.onclose=()=>{markRun++;cancelAnimationFrame(markFrame);wake()};
async function saveCard(){
 try{
  const out=document.createElement('canvas');out.width=1600;out.height=1000;
  const c=out.getContext('2d'),bg=await decodePicture('valley.webp');
  c.drawImage(bg,0,0,1600,1000);c.fillStyle='#02102873';c.fillRect(0,0,1600,1000);
  const x=800-cx*714/H,y=802-base*714/H;
  paint(time,0);c.drawImage(canvas,x,y,width*714/H,height*714/H);
  for(const p of prints){
   const b=p.b.getBoundingClientRect();
   c.fillStyle='#ffdb95';c.fillRect(x+b.x*714/H-4,y+b.y*714/H-4,b.width*714/H+8,b.height*714/H+8);
   c.drawImage(p.im,x+b.x*714/H,y+b.y*714/H,b.width*714/H,b.height*714/H);
  }
  c.fillStyle='#021020ab';c.fillRect(0,896,1600,104);c.fillStyle='#ffe7b0';c.textAlign='center';c.font='40px Songti SC,serif';c.fillText('Noël  ·  圣诞时光',800,958);
  const a=document.createElement('a');a.download='圣诞时光-纪念照.png';a.href=out.toDataURL('image/png');a.click();
  deskStatus('已请求浏览器保存本机纪念照。')
 }catch{deskStatus('暂时无法保存，请等照片加载后重试。')}
}
get('postcard').onclick=saveCard;

let pilot=null,calibration=null,needPilot=false,dim=0,extras={},guardUntil=0;
const wand=get('wand'),grabbed=get('grabbed');
function resetAdvanced(){
 extras={};wand.hidden=grabbed.hidden=true;
 for(const p of document.querySelectorAll('.print.aim'))p.classList.remove('aim');
}
function clearPilot(){
 pilot=calibration=null;needPilot=false;resetAdvanced();get('lockInfo').textContent='主控已解除。可再次校准。';
}
get('releaseControl').onclick=clearPilot;
get('calibrate').onclick=()=>{
 desk.close();calibration={since:0};pilot=null;needPilot=false;resetAdvanced();
 if(!cameraRun)startHands();else label('请在中央张开一只手');
};
function pilotFilter(hands,now){
 const data=hands.map(describeHand);
 if(calibration){
  const h=data[0];
  if(data.length!==1||!h||h.kind!=='palm'||Math.abs(h.x-W/2)>W*.27){
   calibration.since=0;label('中央张开一只手');return null;
  }
  if(!calibration.since||Math.hypot(calibration.x-h.x,calibration.y-h.y)>h.size*.37)calibration={since:now,x:h.x,y:h.y};
  const t=(now-calibration.since)/950;label('主控校准中',t);
  if(t>=1){
   pilot={...h,base:h.size,at:now};calibration=null;
   detectorState.inhibit(now,850);get('lockInfo').textContent='主控已校准。跟踪丢失后手势会暂停。';message('主控已锁定，请放下手后操作。',2000);
  }
  return null;
 }
 if(needPilot){label('重新校准主控');return null}
 if(!pilot)return hands;
 const candidates=data.map((h,i)=>h&&{i,h,d:Math.hypot(h.x-pilot.x,h.y-pilot.y)}).filter(e=>e&&e.h.size>pilot.base*.54&&e.h.size<pilot.base*1.8).sort((a,b)=>a.d-b.d);
 if(now-pilot.at>2300){
  pilot=null;needPilot=true;label('主控丢失 · 请校准');get('lockInfo').textContent='跟踪丢失，请重新校准。';return null;
 }
 if(!candidates.length||candidates[0].d>pilot.base*1.25||candidates.length>1&&candidates[1].d-candidates[0].d<pilot.base*.35){
  label('主控手回到原处');return null;
 }
 const near=candidates[0];Object.assign(pilot,near.h,{at:now});
 if(candidates.length===2&&Math.abs(candidates[1].h.y-pilot.y)<pilot.base*1.05&&Math.abs(candidates[1].h.size-pilot.size)<pilot.base*.35)return hands;
 return [hands[near.i]];
}
function pathShape(path){
 if(path.length<11)return '';
 const first=path[0],last=path.at(-1),xs=path.map(p=>p.x),ys=path.map(p=>p.y);
 const w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys);
 if(Math.min(w,h)<64||w/h>1.9||h/w>1.9||Math.hypot(last.x-first.x,last.y-first.y)>.26*Math.min(w,h))return '';
 let turn=0,angle=null,distance=0;
 for(let i=1;i<path.length;i++){
  const dx=path[i].x-path[i-1].x,dy=path[i].y-path[i-1].y;
  const step=Math.hypot(dx,dy);
  if(step<4)continue;
  if(step>Math.max(w,h)*1.2)return '';
  distance+=step;
  const a=Math.atan2(dy,dx);
  if(angle!==null)turn+=Math.atan2(sin(a-angle),cos(a-angle));
  angle=a;
 }
 const loops=Math.abs(turn)/TAU,stretch=distance/Math.max(w,h);
 if(loops>1.38&&loops<2.4&&stretch>3.9)return 'star';
 if(loops>.73&&loops<1.28&&stretch>2.55&&stretch<3.85)return 'circle';
 return '';
}
function extraInput(points,now,screen){
 if(!advanced||lockShow||screen==='blocked'||now<guardUntil)return false;
 const hs=points.map(describeHand);
 if(hs.some(h=>!h)||!hs.length){resetAdvanced();return false}
 const h=hs[0],s=h.size;
 if(extras.seen&&now-extras.seen>320)resetAdvanced();extras.seen=now;
 const done=(msg,fn)=>{
  resetAdvanced();guardUntil=now+1350;detectorState.inhibit(now,1350);label(msg,1);fn();return true;
 };
 function held(kind,text,ms,action){
  if(extras.kind!==kind){extras.kind=kind;extras.at=now}
  const fraction=(now-extras.at)/ms;label(text,fraction);
  if(fraction>=1)return done(text,action);
  return true;
 }
 if(hs.length===2){
  wand.hidden=true;grabbed.hidden=true;extras.pick=null;extras.path=[];
  const [a,b]=hs.sort((a,b)=>a.x-b.x);
  if(screen!=='tree')return false;
  const span=b.x-a.x,ym=(a.y+b.y)/2;
  if(Math.abs(a.y-b.y)>s*.8){extras={};return false}
  const together=Math.abs(a.index.x-b.index.x)<s*.53&&Math.abs(a.thumb.x-b.thumb.x)<s*.53;
  if(together&&span>s*.94&&a.thumb.y-a.index.y>s*.39&&b.thumb.y-b.index.y>s*.39)return false;
  if(span<s*1.04&&a.index.y<a.y-s*.5&&b.index.y<b.y-s*.5)return held('pray','合十祝福',950,()=>openRealm('heart'));
  const framed=[a,b].every((v,i)=>v.kind==='index'&&v.gap>1.05&&v.index.y<v.y-s*.55&&(v.thumb.x-v.x)*(i?-1:1)>.34*s);
  if(framed&&span>W*.34)return held('snap','保持取景框',1100,()=>{saveCard();message('请查看本机下载');cue('ice')});
  if(hs.every(v=>v.kind==='fist')){
   tiltAdjust=clamp((.54-ym/handHeight)*2.4,-.44,.64);label('双拳升降镜头');wake();return true;
  }
  if(hs.every(v=>v.kind==='palm')){
   if(!extras.lift||now-extras.lift.at>1450)extras.lift={at:now,y:ym,span};
   const p=extras.lift;
   if(p.y-ym>54&&Math.abs(span-p.span)<30&&now-p.at>=250)return done('全场点亮',lightAll);
  }else extras.lift=null;
  extras.kind='';return false;
 }
 extras.lift=null;
 const thumb=points[0][4],knuckle=points[0][5];
 if(screen==='photo'||screen==='zoom'){
  if(h.kind==='fist'&&thumb.y<knuckle.y-.12&&Math.abs(thumb.x-points[0][0].x)<.2)
   return held('like','点赞收藏',750,()=>{if(!fav.has(current))starToggle();else message('已收藏')});
  if(h.kind==='palm'){
   if(!extras.push||now-extras.push.at>1150)extras.push={s,at:now,x:h.x};
   const p=extras.push;
   if(s>p.s*1.38&&Math.abs(p.x-h.x)<50&&now-p.at>180)return done('返回',()=>viewer.close());
  }else extras.push=null;
  extras.kind='';return false;
 }
 if(screen!=='tree')return false;
 const tip={x:clamp((h.index.x/W-.08)/.84,0,1)*width,y:clamp((h.index.y/handHeight-.045)/.63,0,1)*height};
 if(extras.pick){
  if(now-extras.pick.at>3200){resetAdvanced();return true}
  if(h.kind==='pinch'){
   const g=extras.pick;g.pulled||=s>g.size*1.14||Math.hypot(tip.x-g.x,tip.y-g.y)>Math.min(width,height)*.12;
   grabbed.firstChild.style.transform='scale('+clamp(s/g.size,.8,1.65)+')';label(g.pulled?'松手打开':'向镜头拉近');return true;
  }
  const p=extras.pick;
  if(p.pulled)return done('打开照片',()=>show(p.i));
  resetAdvanced();return true;
 }
 if(h.kind==='pinch'&&extras.target&&now-extras.since>300&&now-extras.last<420){
  const target=extras.target;
  extras.pick={i:target.index,at:now,size:s,x:tip.x,y:tip.y};grabbed.replaceChildren(target.im.cloneNode());grabbed.hidden=false;cue('ice');return true;
 }
 if(h.kind!=='index'){resetAdvanced();return false}
 if(!extras.path||now-extras.last>330)extras.path=[];
 extras.last=now;
 wand.hidden=false;wand.style.left=tip.x+'px';wand.style.top=tip.y+'px';
 meteor.push({...tip,t:performance.now()});wake();
 extras.path.push({...h.index,at:now});extras.path=extras.path.filter(p=>now-p.at<3300);
 const shape=pathShape(extras.path);
 if(shape==='circle')return done('时光之门',()=>openRealm('tunnel'));
 if(shape==='star')return done('点亮星星',()=>{burst(tip.x,tip.y,3);cue('ice')});
 let target=null,closest=Math.max(30,H*.095);
 for(const p of prints){
  const r=p.b.getBoundingClientRect(),d=Math.hypot(r.x+r.width/2-tip.x,r.y+r.height/2-tip.y);
  if(d<closest){closest=d;target=p}
 }
 if(target!==extras.target){extras.target?.b.classList.remove('aim');extras.target=target;extras.since=now}
 if(target){
  target.b.classList.add('aim');label(now-extras.since>300?'捏住相框':'对准照片',(now-extras.since)/300);extras.origin=null;
 }else{
  if(!extras.origin||Math.hypot(extras.origin.x-h.index.x,extras.origin.y-h.index.y)>13)extras.origin={...h.index,t:now};
  if(now-extras.origin.t>1060&&pictures.length)return done('打开照片',()=>show(current));
  label('指向一个相框');
 }
 return true;
}

const constellation=[[-.02,.78],[-.114,.59],[.105,.56],[-.177,.36],[.151,.325],[-.252,.115],[-.026,.165],[.23,.095]];
let pointer=null,progress=0,destination=0,prints=[],pendingFrame=0,previous=0,time=0;
const flare=get('flare'), reflection=get('reflection'),frames=get('frames');
function drawPhotos(){
 for(const p of prints)if(p.url)URL.revokeObjectURL(p.url);
 frames.replaceChildren();prints=[];
 for(let j=0;j<PAGE;j++){
  const index=group*PAGE+j,item=pictures[index];if(!item)break;
  const b=document.createElement('button'),im=new Image();
  b.className='print';b.type='button';b.title=[item.date,item.title].filter(Boolean).join(' · ')||'照片 '+(index+1);
  b.ariaLabel='查看 '+b.title;im.alt='';
  const url=item.fileObject?URL.createObjectURL(item.fileObject):null;
  im.onload=()=>{im.style.objectFit=im.naturalWidth/im.naturalHeight<1?'contain':'cover';wake()};
  im.onerror=()=>{im.alt='照片 '+(index+1)};
  im.src=url||item.thumb;b.append(im);frames.append(b);
  b.onclick=()=>dive(b,index);
  prints.push({b,im,url,index});
 }
 placePhotos(progress**2*(3-2*progress));
 wake();
}
function placePhotos(mix){
 const area=Math.min(H*1.03,width*(stacked?.84:.48));
 const angle=tree.rotation.y,phase=angle*1.65;
 const n=prints.length;
 for(let i=0;i<n;i++){
  const {b,im}=prints[i],pos=constellation[n<4?[3,4,6][i]:i];
  const a=i*TAU/n-Math.PI/2,dx=.39*cos(a),dy=.37*sin(a);
  const x=(pos[0]+sin(phase+i*2.7)*.021)*H;
  const y=(.5-pos[1]+cos(phase+i)*.013)*H;
  const lag=opening?clamp((9.56+i*.055-(performance.now()-startAt)/1000)*.82,0,1):0;
  const px=cx+viewShift+(x+(dx*area-x)*mix)*camZoom+lag*width*(i%2?.42:-.42);
  const py=base-.5*H+(y+(dy*area-y)*mix)*camZoom*cos(pitch)+sin(pitch)*.16*H+lag*height*.26;
  const ratio=im.naturalWidth?Math.max(.62,Math.min(im.naturalWidth/im.naturalHeight,1.85)):1.5;
  const size=camZoom*(H*(.145+.009*(i%3))*(1-mix)+area*.238*mix);
  const w=Math.round(size*Math.min(1,ratio)),h=Math.round(size/Math.max(1,ratio));
  const signature=w+'x'+h;
  if(b.dataset.size!==signature){b.style.width=w+'px';b.style.height=h+'px';b.dataset.size=signature}
  const tilt=sin(phase*.45+2*i+.8)*(6-3*mix)+sin(time*1.1+i)*1.4;
  b.style.transform='translate3d('+Math.round(px-w/2)+'px,'+Math.round(py-h/2)+'px,0) rotate('+tilt.toFixed(1)+'deg)';
 }
}
function resize(){
 width=innerWidth;height=innerHeight;stacked=width/height<=1.1;
 dpr=Math.min(devicePixelRatio,profiles[quality].d,Math.sqrt(profiles[quality].max/(width*height)));setupAtmosphere();
 canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
 if(gl)gl.viewport(0,0,canvas.width,canvas.height);else fallback.setTransform(dpr,0,0,dpr,0,0);
 H=stacked?Math.min(height*.425,width*1.04):Math.min(height*(height<=560?.60:.675),width*.57);
 cx=width*(stacked?.5:.696);
 base=stacked?height*.524+H*.5:height*(height<=560?.506:.474)+H*.5;
 document.body.style.setProperty('--h',H+'px');
 document.body.style.setProperty('--cx',cx+'px');
 flare.style.left=reflection.style.left=cx+'px';flare.style.top=base-H*1.04+'px';reflection.style.top=base+.066*H+'px';
 wake();
}
function toggleTree(){setTree(1-destination)}
function setTree(value){if(value!==destination)cue(value?'ice':'bell');
 destination=value;get('action').textContent=value?'聚成圣诞树':'散开星光';
 document.body.classList.toggle('open',!!value);wake();
}
canvas.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||opening||finalAt)return;
 canvas.setPointerCapture(e.pointerId);
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,rot:tree.rotation.y,moved:false};
};
canvas.onpointermove=e=>{
 if(!pointer||pointer.id!==e.pointerId)return;
 const dx=e.clientX-pointer.x;
 if(Math.hypot(dx,e.clientY-pointer.y)>6)pointer.moved=true;
 if(pointer.moved){tree.rotation.y=pointer.rot+dx*5/H;wake()}
};
canvas.onpointerup=e=>{
 if(!pointer||pointer.id!==e.pointerId)return;
 if(!pointer.moved)toggleTree();
 pointer=null;
};
canvas.onlostpointercapture=()=>pointer=null;
canvas.onpointercancel=()=>pointer=null;
get('change').onclick=toggleTree;
window.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||opening||finalAt)return;
 if(e.code==='Space'&&e.target===document.body&&!e.repeat){e.preventDefault();toggleTree()}
 if(e.key==='Escape'&&document.body.classList.contains('clean'))get('clean').click();
 if(pictures.length>PAGE&&e.key==='ArrowLeft')changeGroup(group-1);
 if(pictures.length>PAGE&&e.key==='ArrowRight')changeGroup(group+1);
});
function wake(){
 if(!get('maker').open&&!pendingFrame&&!document.hidden&&!viewer.open&&!realm.open&&!curtain.open&&!desk.open)pendingFrame=requestAnimationFrame(render);
}
function render(now){
 pendingFrame=0;
 if(document.hidden||viewer.open||realm.open||curtain.open||desk.open||get('maker').open)return;
 const moving=pointer||progress!==destination;
 if(previous&&!moving&&!reducedMotion.matches&&now-previous<(fallback?50:1000/profiles[quality].fps-1.6)){wake();return}
 const dt=Math.min(.08,Math.max(0,(now-previous)/1000));previous=now;
 if(!reducedMotion.matches)time+=dt;
 if(reducedMotion.matches)progress=destination;
 else progress=destination?Math.min(1,progress+dt/1.45):Math.max(0,progress-dt/1.85);
 monitorFrame(now);const openingMix=advanceShot(now,time);const mix=opening?openingMix:progress**2*(3-2*progress);
 rotateWithHand(dt,now);
 const topY=base-.5*H-.54*H*camZoom*cos(pitch);
 flare.style.top=topY+'px';flare.style.left=cx+viewShift+'px';
 flare.style.opacity=(1-mix)*starOn;reflection.style.opacity=(1-mix)*lit;
 paint(time,mix);atmosphere(now,time,mix);
 if(!document.body.classList.contains('clean'))placePhotos(mix);
 loading.hidden=true;
 if(!reducedMotion.matches||cameraRun||opening||finalAt||explosions.length)wake();
}
window.addEventListener('resize',resize);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(pendingFrame);pendingFrame=0});
canvas.addEventListener('webglcontextrestored',()=>{prepare();resize()});
document.addEventListener('visibilitychange',wake);
if(reducedMotion.addEventListener)reducedMotion.addEventListener('change',wake);else reducedMotion.addListener(wake);
get('hands').addEventListener('click',wake);
resize();
// Keep local viewing separate from the photos explicitly submitted in maker.mjs.
const retryGift=document.createElement('button');
retryGift.id='retryGift';retryGift.hidden=true;retryGift.textContent='重新加载';
get('inscription').append(retryGift);
if(isGift){
 document.body.classList.add('gift');
 control.hidden=true;
 get('makeTree').lastElementChild.textContent='我也做一棵';
 get('change').hidden=false;
 try{if(!reducedMotion.matches&&!localStorage.getItem('noel:premiere:1'))intro()}catch{}
}
window.addEventListener('noel-making',()=>{
 finishIntro();
 if(cameraRun)stopHands();
 resetAdvanced();
});
get('maker').addEventListener('close',wake);
function displaySubmitted(photos){
 if(!photos.length)return;
 local=false;
 pictures=photos.map((item,i)=>({...item,title:'圣诞回忆 '+(i+1)}));
 control.hidden=false;
 populate();
}
window.addEventListener('noel-received',event=>displaySubmitted(event.detail));
window.addEventListener('noel-created',event=>{
 if(isGift||!event.detail.photos.length)return;
 const {name,message,signature,photos}=event.detail;
 get('forName').textContent='致 '+name;
 get('wishText').textContent=message||get('defaultWish').textContent;
 get('fromText').textContent=signature?'— '+signature:'';
 displaySubmitted(photos);
});

document.addEventListener('visibilitychange',()=>{sampleAt=0;frameCount=0});
