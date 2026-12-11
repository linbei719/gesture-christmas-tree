const fs = require('node:fs');
const path = require('node:path');
const here = __dirname;
const root = path.join(here, 'build');
fs.mkdirSync(root, {recursive:true});
require('./research/prepare-upstream-tree.cjs');
let html = fs.readFileSync(path.join(here, 'template.html'), 'utf8');
const sceneControls=fs.readFileSync(path.join(here,'scene-controls.html'),'utf8');
html=html.replace('<!-- INLINE_SCENE_CONTROLS -->',()=>sceneControls);
const css = fs.readFileSync(path.join(here, 'style.css'), 'utf8');
const core = fs.readFileSync(path.join(here, 'core.js'), 'utf8');
const app = fs.readFileSync(path.join(here, 'app.js'), 'utf8');
const scene = fs.readFileSync(path.join(here, 'scene.js'), 'utf8');
const gpu = require('esbuild').buildSync({entryPoints:[path.join(here,'renderers.js')],bundle:true,format:'iife',globalName:'WinterGL',alias:{'three':path.join(here,'third_party/card-engine/vendor/three.module.min.js'),'@/lib':path.join(here,'third_party/christmas-cards/upstream/src/lib')},minify:true,legalComments:'none',write:false,target:'es2022'}).outputFiles[0].text;
const font = 'data:font/ttf;base64,'+fs.readFileSync(path.join(here,'third_party/fonts/PinyonScript-Regular.ttf')).toString('base64');
const letterFonts=fs.readFileSync(path.join(here,'third_party/fonts/LongCang-Regular.ttf')).toString('base64'),caveatFont=fs.readFileSync(path.join(here,'third_party/fonts/Caveat-Variable.ttf')).toString('base64');
const notices = fs.readFileSync(path.join(here, 'LICENSE'), 'utf8')+'\n'+fs.readFileSync(path.join(here, 'THIRD_PARTY_NOTICES.txt'), 'utf8')+'\n'+fs.readFileSync(path.join(here,'third_party/fonts/LongCang-OFL.txt'),'utf8')+'\n'+fs.readFileSync(path.join(here,'third_party/fonts/Caveat-OFL.txt'),'utf8')+'\n\nMediaPipe Tasks Vision 0.10.3（Hand Landmarker）\nhttps://github.com/google-ai-edge/mediapipe\nApache License 2.0。完整文本见 vendor/mediapipe/LICENSE。模型与 wasm 随本站发布，页面运行时不再请求 Google。\n';
const gestures = fs.readFileSync(path.join(here,'gestures.js'),'utf8').replace(/<\/script/gi,'<\\/script');
const arts = {}, artFiles = {};
const artRoot = path.join(here, 'third_party/christmas-cards');
for (const id of ['winter-moonlight','forest-letter','gift-atelier','snow-town']) {
  const layout = JSON.parse(fs.readFileSync(path.join(artRoot,'layouts',id+'.layers.json'),'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(artRoot,'art',id,'baked/manifest.json'),'utf8'));
  layout.materials=manifest.entries.filter(e=>e.name==='base'||e.name.startsWith('layer-')||e.name==='snow-mask');
  const areas={'winter-moonlight':[218,140,504,655],'forest-letter':[215,130,510,720],'gift-atelier':[135,185,670,585],'snow-town':[150,180,640,560]};
  const lights={'winter-moonlight':[418,640],'forest-letter':[427,612],'gift-atelier':[470,252],'snow-town':[710,700]};
  layout.backLine='';layout.live=null;layout.winterEffects=true;
  layout.maskShape=id==='gift-atelier'?'rectangle':'arch';
  layout.particles={kind:'snow',area:areas[id],count:78,size:.065};
  layout.glow={at:lights[id],color:'#ffd27a',size:id==='gift-atelier'?.24:.22,intensity:.40,flicker:['gift-atelier','snow-town'].includes(id)};
  arts[id] = layout;
  for (const file of new Set([layout.base,layout.cover,...layout.items.map(x=>x.src)])) {
    const rel=file.replace('/assets/cards/','');
    artFiles[file] = 'data:image/webp;base64,'+fs.readFileSync(path.join(artRoot,'art',rel)).toString('base64');
  }
  for(const entry of layout.materials)for(const file of [entry.normal,entry.surface,entry.src].filter(Boolean)){
    const key='/assets/cards/'+id+'/baked/'+file;
    artFiles[key]='data:image/webp;base64,'+fs.readFileSync(path.join(artRoot,'art',id,'baked',file)).toString('base64');
  }
}
const safe = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const authored = value => value.replace(/<(script|style)\b([^>]*)>/gi, '<$1$2 data-winter-source>');
html = html.replace('/* INLINE_STYLE */', () => css.replace('INLINE_FONT',font).replace('INLINE_LETTER_FONT','data:font/ttf;base64,'+letterFonts).replace('INLINE_CAVEAT_FONT','data:font/ttf;base64,'+caveatFont)).replace('/* INLINE_CORE */', () => core).replace('/* INLINE_SCENE */',() => scene).replace('/* INLINE_GPU */',() => gpu.replace(/<\/script/gi,'<\\/script')).replace('/* INLINE_GESTURES */', () => gestures).replace('/* INLINE_APP */', () => app).replace('"INLINE_NOTICES"', () => safe(notices)).replace('"INLINE_ART"', () => safe({layouts:arts,files:artFiles}));
const releaseFile=path.join(root,'冬日来信.html');
const dataPattern=/(<script\b[^>]*\bid="card-data"[^>]*>)([\s\S]*?)(<\/script>)/;
const seed={version:2,mode:'editor',draftId:'dear-you',state:{}};
seed.state={...seed.state,...require('./presets/display.json'),music:true};
seed.musicPreference=true;
const releaseHTML=html.replace(dataPattern,(_,start,data,end)=>start+safe(seed)+end);
fs.writeFileSync(releaseFile, authored(releaseHTML));
fs.writeFileSync(path.join(here, 'index.html'), authored(releaseHTML));
console.log(`Built 冬日来信.html: ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB`);
const native = require('esbuild').buildSync({entryPoints:[path.join(here,'tree-only.js')],bundle:true,format:'iife',globalName:'WinterTreeNative',minify:true,legalComments:'none',write:false,target:'es2022'}).outputFiles[0].text;
const studio=fs.readFileSync(path.join(here,'studio-app.js'),'utf8');
const treeCSS=css.replace(/@font-face\{font-family:LetterHand;[^}]*\}/g,'').replace(/@font-face\{font-family:LetterEnglish;[^}]*\}/g,'');
const treeHTML=fs.readFileSync(path.join(here,'tree-reference.html'),'utf8').replace('/* INLINE_STYLE */',()=>css.replace('INLINE_FONT',font).replace('INLINE_LETTER_FONT','data:font/ttf;base64,'+letterFonts).replace('INLINE_CAVEAT_FONT','data:font/ttf;base64,'+caveatFont)).replace('<!-- INLINE_SCENE_CONTROLS -->',()=>sceneControls).replace('/* INLINE_CORE */',()=>core).replace('/* INLINE_NATIVE */',()=>native.replace(/<\/script/gi,'<\\/script')).replace('/* INLINE_GESTURES */',()=>gestures).replace('/* INLINE_STUDIO */',()=>studio).replace('"INLINE_NOTICES"',()=>safe(notices));
fs.writeFileSync(path.join(root,'圣诞树-独立版.html'),authored(treeHTML));
console.log(`Built 圣诞树-独立版.html: ${(Buffer.byteLength(treeHTML)/1024).toFixed(1)} KB`);

const site = path.join(here, 'dist');
fs.mkdirSync(site,{recursive:true});
fs.copyFileSync(releaseFile,path.join(site,'index.html'));
fs.copyFileSync(path.join(root,'圣诞树-独立版.html'),path.join(site,'tree.html'));
const shareDir=path.join(site,'share');
fs.mkdirSync(path.join(shareDir,'cards'),{recursive:true});
const shareSeed={version:2,mode:'gift',draftId:'share',musicPreference:true,state:{...require('./presets/display.json'),music:true,photos:[],recipient:'彭彭宝贝',title:'圣诞快乐',letterUsesMessageOnly:true,message:'非常感谢你这么久的陪伴，\n非常幸运能够遇到你，\n圣诞快乐，\n想和你一起，\n度过这个冬天。'}};
let shareHTML=releaseHTML
  .replace('<head><meta charset="utf-8">','<head><meta charset="utf-8"><meta name="winter-asset-root" content="../">')
  .replace('<body data-scene="tree">','<body data-scene="card" data-share="1" class="gift-mode gift-running share-page">')
  .replace('id="tree-scene" class="tree-scene"','id="tree-scene" class="tree-scene" hidden')
  .replace('id="card-scene" class="card-scene" aria-label="纸雕贺卡" hidden','id="card-scene" class="card-scene" aria-label="纸雕贺卡"')
  .replace('id="envelope-scene" class="envelope-scene" aria-label="火漆信封" hidden','id="envelope-scene" class="envelope-scene" aria-label="火漆信封"');
shareHTML=shareHTML.replace(dataPattern,(_,start,_data,end)=>start+safe(shareSeed)+end);
fs.writeFileSync(path.join(shareDir,'index.html'),shareHTML);
fs.writeFileSync(path.join(shareDir,'cards','README.txt'),'以后每位收件人放一个 JSON，例如 cards/friend.json，链接用 share/?card=friend。文件可包含 title、message、recipient、sender、date，以后也可以包含 photos。不要把密钥写进仓库。\n');
for(const file of ['LICENSE','THIRD_PARTY_NOTICES.txt'])fs.copyFileSync(path.join(here,file),path.join(site,file));
fs.cpSync(path.join(here,'vendor'),path.join(site,'vendor'),{recursive:true});
console.log('Built standalone website: dist/index.html, dist/tree.html and dist/vendor');
