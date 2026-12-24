import {createScene} from './third_party/card-engine/scene.js';

// Own the single card context across theme changes, so rapid selection cannot
// leave two animation loops rendering into the same canvas.
export class CardHost {
  constructor(canvas,readState,artData,onFlip,onFailure){
    this.canvas=canvas;this.stage=canvas.parentElement;this.readState=readState;
    this.artData=artData;this.onFlip=onFlip;this.onFailure=onFailure;
    this.active=false;this.open=false;this.pending=false;this.failed=new Set();
    canvas.addEventListener('pointermove',e=>{
      if(!this.engine)return;
      const now=performance.now(),last=this.pointer||{x:e.clientX,y:e.clientY,t:now-16};
      const dt=Math.max(.008,(now-last.t)/1000),vx=(e.clientX-last.x)/dt,vy=(e.clientY-last.y)/dt;
      this.pointer={x:e.clientX,y:e.clientY,t:now,vx,vy};
      const over=this.engine.hitCard(e.clientX,e.clientY);
      this.engine.setPointer(e.clientX,e.clientY,over,vx,vy);
      if(this.drag){const dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y;if(Math.hypot(dx,dy)>5)this.drag.moved=true;this.engine.setOrbit(this.drag.orbit.x+dy*.0025,this.drag.orbit.y+dx*.0035,true);}
    });
    canvas.addEventListener('pointerleave',()=>{if(!this.drag){this.engine?.setPointer(0,0,false);this.pointer=null;}});
    canvas.addEventListener('pointerdown',e=>{if(!this.engine?.hitCard(e.clientX,e.clientY))return;this.drag={x:e.clientX,y:e.clientY,orbit:this.engine.getOrbit(),moved:false};canvas.setPointerCapture(e.pointerId);});
    const release=e=>{const d=this.drag;this.drag=null;if(!d)return;if(d.moved)this.engine?.releaseOrbit(this.pointer?.vx||0,this.pointer?.vy||0);else if(e.type==='pointerup')this.onFlip(false);};
    canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
    canvas.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();this.onFlip(true);}if(['ArrowLeft','ArrowRight'].includes(e.key)&&this.engine){e.preventDefault();const orbit=this.engine.getOrbit();this.engine.setOrbit(orbit.x,orbit.y+(e.key==='ArrowLeft'?-.08:.08),false);}});
  }
  update(){
    const state=this.readState();this.wanted=state.cover;
    if(!this.artData.layouts[this.wanted]){this.stage.classList.remove('gl-ready');this.engine?.setActive(false);return;}
    if(this.key===this.wanted&&this.engine){
      const textKey=JSON.stringify([state.recipient,state.title,state.message,state.sender,state.date,state.hideGreeting,state.letterSticker]);
      if(this.textKey!==textKey){this.textKey=textKey;clearTimeout(this.textTimer);this.textTimer=setTimeout(()=>this.engine?.updateCard(this.readState()),40);}
      this.engine.setPaperDepth(state.paperDepth);
      this.stage.classList.add('gl-ready');this.engine.setActive(this.active);
    }else if(this.active&&!this.pending&&!this.failed.has(this.wanted))this.initialize();
  }
  async initialize(){
    this.pending=true;this.stage.classList.remove('gl-ready');
    try{
      while(this.active&&this.wanted!==this.key&&this.artData.layouts[this.wanted]){
        const key=this.wanted,layout=this.artData.layouts[key];
        this.engine?.dispose();this.engine=null;this.key=null;
        const engine=await createScene(this.canvas,{...this.readState()},{layout,files:this.artData.files,manifest:{entries:layout.materials},bakedPrefix:'/assets/cards/'+key+'/baked/',titleColor:key==='gift-atelier'?'#f5e3c1':'#355347'});
        this.engine=engine;this.key=key;this.textKey='';
        engine.setOpen(this.open,true);engine.setPaperDepth(this.readState().paperDepth);engine.setActive(this.active);
        if(key===this.wanted)this.stage.classList.add('gl-ready');
      }
      this.update();
    }catch(error){this.failed.add(this.wanted);this.stage.classList.remove('gl-ready');this.error=String(error.message);this.onFailure?.(error);}
    finally{this.pending=false;}
  }
  setActive(value){this.active=value;this.engine?.setActive(value);if(value)this.update();}
  setOpen(value,instant=false){this.open=value;this.engine?.setOpen(value,instant);}
  resize(){this.engine?.resize();}
  get ready(){return Boolean(this.engine&&this.key===this.wanted&&this.stage.classList.contains('gl-ready'));}
  capture(w,h){return this.ready?this.engine.capture(w,h):null;}
  getStats(){return {ready:this.ready,pending:this.pending,key:this.key,error:this.error||null,...this.engine?.getStats(),presentation:this.engine?.getPresentation()};}
}
