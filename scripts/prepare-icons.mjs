// Create distribution renditions from the site's existing artwork.
import sharp from 'sharp';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const json = async name => JSON.parse(await readFile(path.join(root, name),'utf8'));
const [config, colleges, official, art] = await Promise.all([
  'site.config.json','public/data/colleges.json','src/official-marks.json','src/icon-artwork.json'
].map(json));
const navy='#10294a', orange='#f45a12', white='#ffffff';
const xml = value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));
const svg = (w,h,content)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+content+'</svg>');
const blank = (w,h,color)=>sharp({create:{width:w,height:h,channels:4,background:color}});
const png = image=>image.png({compressionLevel:9,palette:true,quality:94}).toBuffer();
const rect=(x,y,w,h,fill,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>';
const label=(x,y,value,size,color,weight=600,anchor='start')=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-family="Arial, Helvetica, sans-serif" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+xml(value)+'</text>';
async function source(asset) {
  const input=path.join(publicDir,asset);
  return sharp(input,asset.endsWith('.svg')?{density:360}:{}).ensureAlpha().png().toBuffer();
}
async function crop(bytes, fraction) {
  if(!fraction)return bytes;
  const {width,height}=await sharp(bytes).metadata();
  const left=Math.round(fraction[0]*width),top=Math.round(fraction[1]*height);
  return sharp(bytes).extract({left,top,width:Math.min(width-left,Math.round(fraction[2]*width)),height:Math.min(height-top,Math.round(fraction[3]*height))}).png().toBuffer();
}
async function fit(bytes,w,h) {
  const {data,info}=await sharp(bytes).resize({width:w,height:h,fit:'inside'}).png().toBuffer({resolveWithObject:true});
  return {input:data,w:info.width,h:info.height};
}
function center(image,x,y) {
  return {input:image.input,left:Math.round(x-image.w/2),top:Math.round(y-image.h/2)};
}
const rawBrand=await source(config.logo);
let brandWordmark=rawBrand,brandEmblem=rawBrand;
if(config.logo==='/assets/getupuni-logo.png') {
  // Use the original arrow-U. The mask excludes the adjacent lowercase p.
  brandWordmark=await sharp(rawBrand).extract({left:175,top:329,width:1250,height:335}).png().toBuffer();
  const arrow=await sharp(rawBrand).extract({left:655,top:329,width:213,height:289}).png().toBuffer();
  const mask=svg(213,289,'<path fill="white" d="M0 0H213V80H190V289H0Z"/>');
  brandEmblem=await sharp(arrow).composite([{input:mask,blend:'dest-in'}]).png().toBuffer();
}
const supportSymbols={
  about:'<circle cx="24" cy="12" r="3.2" fill="white" stroke="none"/><path d="M24 22v15"/>',
  contact:'<rect x="6" y="11" width="36" height="27" rx="4"/><path d="m8 14 16 13 16-13"/>',
  'privacy-policy':'<path d="m24 5 16 6v11c0 10-7 16-16 21C15 38 8 32 8 22V11Z"/><path d="m17 23 5 5 10-11"/>',
  terms:'<path d="M12 6h17l8 8v28H12Z"/><path d="M28 7v10h9M18 24h12m-12 8h12"/>',
  disclaimer:'<path d="M22 7a2.5 2.5 0 0 1 4 0l16 29a2.5 2.5 0 0 1-2 4H8a2.5 2.5 0 0 1-2-4Z"/><path d="M24 18v9"/><circle cx="24" cy="33" r="2" fill="white" stroke="none"/>',
  'refund-policy':'<path d="m16 9-9 9 9 9M8 18h18a11 11 0 0 1 0 22h-9"/>'
};
function iconFile(frames) {
  // PNG-compressed ICO entries are supported by current desktop browsers.
  const header=Buffer.alloc(6+16*frames.length);
  header.writeUInt16LE(1,2);header.writeUInt16LE(frames.length,4);
  let offset=header.length;
  frames.forEach(({size,bytes},i)=>{
    const pos=6+i*16;
    header[pos]=header[pos+1]=size===256?0:size;
    header.writeUInt16LE(1,pos+4);header.writeUInt16LE(32,pos+6);
    header.writeUInt32LE(bytes.length,pos+8);header.writeUInt32LE(offset,pos+12);
    offset+=bytes.length;
  });
  return Buffer.concat([header,...frames.map(frame=>frame.bytes)]);
}
function wrap(value,limit=32) {
  const lines=[''];
  for(const word of value.split(/\s+/)) {
    const i=lines.length-1;
    if(lines[i] && lines[i].length+word.length+1>limit)lines.push(word);
    else lines[i]+=(lines[i]?' ':'')+word;
  }
  return lines;
}
async function shareCard(title,masthead,reversed) {
  const layers=[];
  if(masthead){
    const mark=await fit(masthead,278,89),brand=await fit(brandWordmark,226,68);
    let left=72;
    if(reversed)layers.push({input:svg(mark.w+24,107,rect(0,0,mark.w+24,107,'#30234a',9)),left,top:52});
    if(reversed)left+=12;
    layers.push({input:mark.input,left,top:Math.round(106-mark.h/2)});
    left+=mark.w+(reversed?40:30);
    layers.push({input:svg(78,76,rect(0,10,2,56,'#d7c9b8')+label(18,48,'via',26,'#695e54',400)),left,top:68});
    layers.push({input:brand.input,left:left+73,top:Math.round(106-brand.h/2)});
  }else{
    const brand=await fit(brandWordmark,322,90);layers.push({input:brand.input,left:72,top:62});
  }
  const lines=wrap(title);
  const typeSize=lines.length>=3?54:62;
  const text=lines.map((line,i)=>label(72,308+i*(typeSize+12),line,typeSize,navy,700)).join('');
  const base=rect(0,0,1200,630,'#fffcf8')+rect(72,203,75,6,orange,3)+text+rect(72,488,1056,2,'#ded8d0')+label(72,548,'Independent admission guidance',29,navy,500)+label(1128,548,config.domain,28,navy,600,'end');
  return png(sharp(svg(1200,630,base)).composite(layers));
}
const cache=new Map();
function guideArtwork(college) {
  // A neutral directory monogram, never an invented institutional seal.
  const initials=college.name.split(/\s+/).filter(word=>!['of','and','the','for'].includes(word.toLowerCase())).slice(0,2).map(word=>word[0]).join('').toUpperCase();
  const digest=createHash('sha256').update(college.id).digest();
  const colour='#'+[0,1,2].map(index=>(32+digest[index]%96).toString(16).padStart(2,'0')).join('');
  const emblem=svg(512,512,rect(0,0,512,512,colour,76)+'<rect x="31" y="31" width="450" height="450" rx="58" fill="none" stroke="#ffffff" stroke-opacity=".36" stroke-width="4"/>'+label(256,322,initials,188,white,800,'middle'));
  const lines=wrap(college.name.toUpperCase(),24).slice(0,3);
  const full=svg(620,180,rect(0,0,620,180,white)+rect(0,8,12,164,colour,6)+lines.map((line,i)=>label(35,62+i*45,line,36,colour,750)).join(''));
  return {full,emblem,bg:white,reversed:false};
}
async function institution(id){
  const family=id.startsWith('amity-')?'amity':id;
  if(!cache.has(family)){
    const spec=art.institutions[family];
    if(!spec){
      const college=colleges.find(item=>item.id===id);
      if(!college)throw new Error('Unknown college for guide icon '+id);
      if(id==='delhi-technological-university'){
        // The official DTU asset could not be retrieved. Use our own brand mark
        // and the university's name, never a fabricated university emblem.
        const full=svg(620,180,rect(0,0,620,180,white)+label(22,75,'DELHI TECHNOLOGICAL',43,navy,750)+label(22,137,'UNIVERSITY',43,navy,750));
        cache.set(family,{full,emblem:brandEmblem,bg:navy,reversed:false});
        return cache.get(family);
      }
      cache.set(family,guideArtwork(college));
      return cache.get(family);
    }
    const full=await source(spec.asset||official[family].asset);
    cache.set(family,{full,emblem:await crop(spec.emblem ? await source(spec.emblem) : full,spec.crop),bg:spec.background||white,reversed:!!spec.background&&spec.background!=='#fff000'});
  }
  return cache.get(family);
}
async function prepare({id,title,isCollege}){
  const fileRoot=id==='site'?publicDir:path.join(publicDir,'icons',id);
  await mkdir(fileRoot,{recursive:true});
  const mark=isCollege?await institution(id):{emblem:brandEmblem,bg:navy};
  const symbol=supportSymbols[id];
  const emblem=await fit(mark.emblem,symbol?300:452,symbol?335:448);
  const main=center(emblem,symbol?215:256,symbol?226:256);
  const layers=[main];
  if(symbol){
    const badge=svg(512,512,rect(302,302,184,184,'#17446c',48)+'<g transform="translate(324 324) scale(2.9)" fill="none" stroke="white" stroke-width="4.1" stroke-linecap="round" stroke-linejoin="round">'+symbol+'</g>');
    layers.push({input:badge,left:0,top:0});
  }
  const master=await blank(512,512,mark.bg).composite(layers).png().toBuffer();
  const resized=async size=>png(sharp(master).resize(size,size));
  await writeFile(path.join(fileRoot,'favicon.png'),await resized(512));
  await writeFile(path.join(fileRoot,'apple-touch-icon.png'),await resized(180));
  await writeFile(path.join(fileRoot,'icon-192.png'),await resized(192));
  const frames=await Promise.all([16,32,48,64,256].map(async size=>({size,bytes:await resized(size)})));
  await writeFile(path.join(fileRoot,'favicon.ico'),iconFile(frames));
  await writeFile(path.join(fileRoot,'share.png'),await shareCard(title,mark.full,mark.reversed));
  if(id==='site'){
    const fallback=svg(64,64,'<image width="64" height="64" href="data:image/png;base64,'+frames[3].bytes.toString('base64')+'"/>');
    await writeFile(path.join(publicDir,'favicon.svg'),fallback);
  }
}
await prepare({id:'site',title:'Find your college and course'});
for(const [id,title] of Object.entries(art.support))await prepare({id,title});
for(const college of colleges)await prepare({id:college.id,title:college.name,isCollege:true});
console.log('Prepared site, college and support icons and social images for '+(colleges.length+Object.keys(art.support).length+1)+' public pages.');
