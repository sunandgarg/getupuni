// Convert downloaded, university-published originals into local web assets.
// Usage: node scripts/import-region-media.mjs /path/to/downloads
// Input files are named <college-id>-logo and <college-id>-image.
import sharp from 'sharp';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const inputDir=process.argv[2];
if(!inputDir)throw new Error('Pass the directory of downloaded university originals.');
const read=async file=>JSON.parse(await readFile(path.join(root,file),'utf8'));
const save=async (file,data)=>writeFile(path.join(root,file),JSON.stringify(data,null,2)+'\n');
const [sources,entries,responsive,art]=await Promise.all([
  read('src/region-media-sources.json'),read('src/region-colleges.json'),
  read('src/responsive-images.json'),read('src/icon-artwork.json')
]);
const sourceById=new Map(sources.map(item=>[item.id,item]));
const assetDir=path.join(root,'public/assets/universities');
const variantDir=path.join(root,'public/assets/responsive');
await Promise.all([mkdir(assetDir,{recursive:true}),mkdir(variantDir,{recursive:true})]);
for(const key of Object.keys(responsive))if(key.startsWith('/assets/region-'))delete responsive[key];

let photos=0,logos=0;
for(const entry of entries){
  const source=sourceById.get(entry.collegeId);
  if(!source)throw new Error('Missing media provenance for '+entry.collegeId);
  const logoInput=path.join(inputDir,entry.collegeId+'-logo');
  const imageInput=path.join(inputDir,entry.collegeId+'-image');
  entry.logo=null;
  entry.image=null;
  entry.presentation='text';
  delete entry.photoPlace;
  if(source.logoSource){
    await access(logoInput);
    const logo='/assets/universities/'+entry.collegeId+'-logo.png';
    const native=await sharp(logoInput,{density:72}).metadata();
    const density=native.format==='svg'&&native.width<700?360:72;
    const logoSharp=sharp(logoInput,{density});
    const metadata=await logoSharp.metadata();
    await logoSharp.resize({width:700,height:280,fit:'inside',withoutEnlargement:metadata.format!=='svg'})
      .png({compressionLevel:9}).toFile(path.join(root,'public'+logo));
    entry.logo=logo;
    entry.image=logo;
    entry.presentation='logo';
    art.institutions[entry.collegeId]={asset:logo};
    logos++;
  }else{
    delete art.institutions[entry.collegeId];
  }
  if(source.imageSource){
    await access(imageInput);
    const metadata=await sharp(imageInput).metadata();
    if(metadata.width<700)throw new Error('Photo is too small for '+entry.collegeId);
    const image='/assets/universities/'+entry.collegeId+'-image.webp';
    const variants=[];
    for(const requested of [384,700,1200]){
      const width=Math.min(requested,metadata.width);
      if(variants.some(variant=>variant.w===width))continue;
      const src=requested===1200?image:'/assets/responsive/'+entry.collegeId+'-image-'+width+'.webp';
      const dest=path.join(root,'public'+src);
      await sharp(imageInput).resize({width,withoutEnlargement:true})
        .webp({quality:77,effort:5}).toFile(dest);
      const output=await sharp(dest).metadata();
      variants.push({src,w:output.width,h:output.height});
    }
    entry.image=image;
    entry.presentation='photo';
    responsive[image]=variants;
    photos++;
  }
}
await Promise.all([
  save('src/region-colleges.json',entries),
  save('src/responsive-images.json',responsive),
  save('src/icon-artwork.json',art)
]);
console.log(`Imported ${logos} university logos and ${photos} university photos.`);
