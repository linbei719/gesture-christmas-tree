// Original author's slots, fonts, alignment and wrapping. Hi-res canvas retained.
import {renderSlotImage} from './third_party/christmas-cards/upstream/src/lib/card/textCanvas.ts';
import {SLOTS} from './third_party/christmas-cards/upstream/src/lib/card/slots.ts';
export async function drawCardSlotsOnSheet(canvas, card) {
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const values={greeting:card.recipient||'你',body:card.letterUsesMessageOnly?card.message:[card.title,card.message].filter(Boolean).join('\n\n'),signature:card.sender||''};
  for(const slot of ['greeting','body','signature']){
    if(slot==='greeting'&&card.hideGreeting)continue;
    if(!values[slot])continue;
    const {canvas:ink}=await renderSlotImage(values[slot],slot,'hand-zh','#2b2623',w/h);
    const b=SLOTS[slot].box;ctx.drawImage(ink,b.x0*w,b.y0*h,(b.x1-b.x0)*w,(b.y1-b.y0)*h);
  }
  if(card.letterSticker){
    const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=card.letterSticker;});
    const maxW=w*.52, maxH=h*.40;
    const scale=Math.min(maxW/img.width, maxH/img.height);
    const dw=img.width*scale, dh=img.height*scale;
    ctx.drawImage(img, (w-dw)/2, h*.52, dw, dh);
  }
  if(card.date){ctx.textAlign='right';ctx.textBaseline='middle';ctx.font=`${h*.021}px Georgia,serif`;ctx.fillStyle='#6d6661';ctx.fillText(card.date.replaceAll('-','.'),w*.9,h*.96);}
}
