import {createUpstreamRenderer} from './third_party/pink-gold-tree/renderer.js';
import {createReferenceTreeDecor} from './third_party/reference-tree/tree.js';

// Host the repository's renderer, without replacing its scene geometry or
// shading. This class connects our editor, saved state, photos and PNG export.
export class Tree {
  constructor(canvas,readState,onProgress,onPhoto){
    Object.assign(this,{canvas,readState,onProgress,onPhoto,elapsed:0,clock:0,particleClock:0,galaxyClock:0,windOffset:0,pointerWind:0,angle:0,started:false,active:true,dirty:true,last:0,frames:0,images:[],hits:[],gestureMode:null,focusIndex:null,lastStage:0,lastFocus:null,scatter:0});
    this.paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.engine=createUpstreamRenderer(canvas,readState());
    this.overlay=document.createElement('canvas');this.overlay.setAttribute('aria-hidden','true');
    Object.assign(this.overlay.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none'});
    canvas.parentElement.append(this.overlay);this.ctx=this.overlay.getContext('2d');
    this.treeDecor=createReferenceTreeDecor((x,y,z)=>this.engine.project(x,y,z),()=>this.engine.dimensions(),()=>this.engine.view(),readState);
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas.parentElement);
    canvas.addEventListener('pointerdown',e=>{if(!this.started)return;this.drag={x:e.clientX,y:e.clientY,angle:this.angle,moved:false};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{const now=performance.now();if(!this.drag&&this.pointer){const vx=(e.clientX-this.pointer.x)/Math.max(.016,(now-this.pointer.t)/1000);this.pointerWind=WinterCore.clamp(this.pointerWind+vx*.0008,-2,2,0);}this.pointer={x:e.clientX,t:now};if(!this.drag)return;const dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y;if(Math.hypot(dx,dy)>5)this.drag.moved=true;this.angle=this.drag.angle-dx*.006;this.dirty=true;});
    canvas.addEventListener('pointerleave',()=>this.pointer=null);
    canvas.addEventListener('pointerup',e=>{const d=this.drag;this.drag=null;if(!d||d.moved)return;const rect=canvas.getBoundingClientRect(),sx=this.overlay.width/rect.width,sy=this.overlay.height/rect.height,x=(e.clientX-rect.left)*sx,y=(e.clientY-rect.top)*sy;const hit=this.hits.find(h=>Math.abs(h.x-x)<h.w*.6&&Math.abs(h.y-y)<h.h*.6);if(hit)this.onPhoto(hit.index);});
    canvas.addEventListener('pointercancel',()=>this.drag=null);
    canvas.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();this.angle+=e.key==='ArrowLeft'?-.15:.15;this.dirty=true;}if(e.key==='Enter'&&this.images.length)this.onPhoto(0);});
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.contextLost=true;});
    canvas.addEventListener('webglcontextrestored',()=>{this.engine=createUpstreamRenderer(canvas,this.readState());this.contextLost=false;this.dirty=true;});
    this.update();this.resize();requestAnimationFrame(t=>this.frame(t));
  }
  ease(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);}
  update(){const state=this.readState(),key=JSON.stringify(WinterCore.treeStyle(state));if(key!==this.styleKey){this.styleKey=key;this.engine.update(state);}this.points={length:this.engine.stats().bodyPoints};this.dirty=true;}
  resize(){if(!this.canvas.clientWidth||!this.canvas.clientHeight)return;this.engine.resize();this.resizeOverlay();this.dirty=true;}
  resizeOverlay(){const {width,height}=this.engine.dimensions();if(this.overlay.width!==width||this.overlay.height!==height){this.overlay.width=width;this.overlay.height=height;}}
  setImages(images){this.images=images;this.dirty=true;}
  start(instant=false){this.gestureMode=null;this.focusIndex=null;this.lastFocus=null;this.scatter=0;this.started=true;this.elapsed=instant?12:0;this.clock=this.particleClock=this.galaxyClock=this.windOffset=this.pointerWind=0;this.angle=0;this.dirty=true;this.onProgress(this.elapsed);}
  prepareIntro(){this.start(false);this.started=false;this.active=true;this.resize();this.render();}
  introPoint(u){const scale=this.readState().treeScale/100,r=3.72*(1-u)**.90,a=u*Math.PI*2*2.3+.35;return this.engine.project(Math.cos(a)*r*scale,Math.sin(a)*r*scale,.88+8.62*u*scale);}
  getIntroGuide(u=0){const p=this.introPoint(u),next=this.introPoint(Math.min(1,u+.0001)),box=this.canvas.getBoundingClientRect(),size=this.engine.dimensions(),sx=box.width/size.width,sy=box.height/size.height,dx=(next.x-p.x)*sx,dy=(next.y-p.y)*sy,length=Math.hypot(dx,dy)||1;return {point:{x:box.left+p.x*sx,y:box.top+p.y*sy},tangent:{x:dx/length,y:dy/length}};}
  getIntroTip(){return this.getIntroGuide(this.ease((this.elapsed-.5)/2.5)).point;}
  seek(t,clock){this.started=true;this.elapsed=Math.max(0,Math.min(12,t));if(Number.isFinite(clock)){const s=this.readState();this.clock=clock;this.particleClock=clock*s.particleSpeed/100;this.galaxyClock=clock*s.galaxySpeed/100;this.windOffset=clock*s.particleWind/100;this.pointerWind=0;}this.dirty=true;this.onProgress(this.elapsed);}
  drawOverlay(){
    this.resizeOverlay();const x=this.ctx,w=this.overlay.width,h=this.overlay.height,s=this.readState();x.clearRect(0,0,w,h);this.hits=[];this.photoOnTree=0;
    if(this.started&&this.elapsed>=.5&&this.elapsed<4.0){const head=this.ease((this.elapsed-.5)/2.5),fade=1-this.ease((this.elapsed-3.1)/.8);x.strokeStyle=s.ribbonColor;x.lineWidth=Math.max(.7,h*.001);x.globalAlpha=fade;x.beginPath();for(let i=0;i<=Math.floor(head*350);i++){const p=this.introPoint(i/350);i?x.lineTo(p.x,p.y):x.moveTo(p.x,p.y);}const last=this.introPoint(head);x.lineTo(last.x,last.y);x.stroke();x.fillStyle='#fff2dc';x.shadowColor=s.ribbonColor;x.shadowBlur=h*.025;x.beginPath();x.arc(last.x,last.y,Math.max(1,h*.002),0,Math.PI*2);x.fill();x.shadowBlur=0;x.globalAlpha=1;}
    this.treeDecor(x,this.clock,this.elapsed,this.scatter||0);
    if(this.elapsed<7.6){this.lastFocus=null;return;}
    const alpha=this.ease((this.elapsed-7.6)/1.1),rot=this.clock*.065,cos=Math.cos(rot),sin=Math.sin(rot);
    const positions=WinterCore.photoPositions(this.images.length);
    this.photoOnTree=0;
    this.images.forEach((img,i)=>{if(!img)return;const scale=s.treeScale/100,p=positions[i],px=p.x*2.7*scale,py=p.z*2.7*scale,z=.88+(p.y*2.4-.88)*scale,q=this.engine.project(px*cos+py*sin,-px*sin+py*cos,z),pw=q.scale*.85*scale,ph=pw*1.2;x.save();x.globalAlpha=alpha;x.translate(q.x,q.y);x.rotate(Math.sin(i+1)*.07);x.fillStyle='#eeebe5';x.fillRect(-pw/2,-ph/2,pw,ph);const side=Math.min(img.naturalWidth,img.naturalHeight);x.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,-pw*.44,-ph*.44,pw*.88,pw*.88);x.restore();this.hits.push({x:q.x,y:q.y,w:pw,h:ph,index:i,onTree:true});this.photoOnTree++;});
    if(this.gestureMode!=='FOCUS'){this.lastFocus=null;return;}
    const index=this.focusedPhoto(),img=Number.isInteger(index)?this.images[index]:null;
    if(!img){this.lastFocus=null;return;}
    // Screen center of the overlay, not a world coordinate, so orbit and zoom cannot push the focused photo off screen.
    const pw=Math.min(w,h)*.42,ph=pw*1.18,cx=w*.5,cy=h*.46;
    x.save();x.translate(cx,cy);x.fillStyle='#f7f1ea';x.shadowColor='#00000066';x.shadowBlur=Math.max(8,h*.02);x.fillRect(-pw/2,-ph/2,pw,ph);x.shadowBlur=0;const side=Math.min(img.naturalWidth,img.naturalHeight);x.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,-pw*.46,-ph*.46,pw*.92,pw*.92);x.restore();
    this.hits.push({x:cx,y:cy,w:pw,h:ph,index});this.lastFocus={x:cx/w,y:cy/h,index};
  }
  focusedPhoto(){if(Number.isInteger(this.focusIndex)&&this.images[this.focusIndex])return this.focusIndex;const ids=this.images.map((img,i)=>img?i:-1).filter(i=>i>=0);this.focusIndex=ids.length?ids[0]:null;return this.focusIndex;}
  stageValue(){if(!this.started)return 0;if(this.gestureMode==='TREE'||this.gestureMode==='FOCUS'||this.gestureMode==='SCATTER')return 12;return this.elapsed;}
  render(options={}){const stage='stage' in options?options.stage:this.stageValue();const scatter='scatter' in options?options.scatter:(this.scatter||0);this.lastStage=stage;const rest={...options};delete rest.stage;delete rest.scatter;this.engine.render(this.clock,{stage,scatter,angle:this.angle,particleTime:this.particleClock,galaxyTime:this.galaxyClock,windOffset:this.windOffset,...rest});this.drawOverlay();this.frames++;}
  draw(ctx,w,h,{elapsed=this.elapsed,clock=this.clock}={}){const before={elapsed:this.elapsed,clock:this.clock,gestureMode:this.gestureMode};try{this.elapsed=elapsed;this.clock=clock;this.gestureMode=null;this.render({width:w,height:h,stage:elapsed});ctx.drawImage(this.canvas,0,0,w,h);ctx.drawImage(this.overlay,0,0,w,h);}finally{Object.assign(this,before);this.resize();this.render();}}
  getStats(){return {...this.engine.stats(),frames:this.frames,contextLost:!!this.contextLost,gesture:this.gestureMode||null,lastStage:this.lastStage,lastFocus:this.lastFocus,scatter:this.scatter||0,photoOnTree:this.photoOnTree||0};}
  frame(now){const dt=Math.min((now-(this.last||now))/1000,.08);this.last=now;if(!document.hidden&&this.active&&!this.contextLost){const goal=this.gestureMode==='SCATTER'?1:0,prev=this.scatter||0;this.scatter=prev+(goal-prev)*(1-Math.exp(-dt*7));if(Math.abs(this.scatter-goal)>.008)this.dirty=true;if(this.started&&!this.paused){const s=this.readState();this.clock+=dt;this.particleClock+=dt*s.particleSpeed/100;this.galaxyClock+=dt*s.galaxySpeed/100;this.windOffset+=dt*(s.particleWind/100+this.pointerWind*.6);this.pointerWind*=Math.exp(-dt*3);if(this.elapsed<12){this.elapsed=Math.min(12,this.elapsed+dt*s.speed/100);this.onProgress(this.elapsed);}this.dirty=true;}if(this.dirty&&(!this.drawTime||now-this.drawTime>15)){this.render();this.drawTime=now;this.dirty=false;}}requestAnimationFrame(t=>this.frame(t));}
}
