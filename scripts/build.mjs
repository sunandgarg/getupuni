import { readFile, writeFile, mkdir, readdir, cp, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import postcss from 'postcss';
import sharp from 'sharp';
import { iconLinks, iconRoot, pageIdentity, pageManifest } from './page-icons.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const output = path.join(root, 'dist');
export const punjabGuide = '/lp/lovely-professional-university-phagwara';
export const punjabAlias = '/colleges/2027';
const read = name => readFile(path.join(root, name), 'utf8');
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const asJSON = value => JSON.stringify(value).replaceAll('<', '\\u003c');
const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 12);

function institutionWordmark(college, placement='header') {
  const names = {
    upes: ['UPES', 'DEHRADUN'],
    geu: ['GRAPHIC ERA', 'UNIVERSITY'],
    gniot: ['GREATER NOIDA', 'INSTITUTE OF TECHNOLOGY'],
    rit: ['ROORKEE', 'INSTITUTE OF TECHNOLOGY'],
    uid: ['UNITEDWORLD', 'INSTITUTE OF DESIGN'],
  };
  let [major, minor] = names[college.id] || [];
  if (!major && college.id.startsWith('amity-')) {
    major = 'AMITY UNIVERSITY';
    minor = college.id === 'amity-all' ? '' : college.name.replace(/^Amity University\s*/, '').toUpperCase();
  }
  if (!major) {
    const name = college.name.toUpperCase();
    if (name.endsWith(' UNIVERSITY')) [major, minor] = [name.slice(0, -11), 'UNIVERSITY'];
    else if (name.includes(' UNIVERSITY ')) [major, minor] = name.split(' UNIVERSITY ', 2);
    else [major, minor] = [name, ''];
  }
  const base=placement==='body'?'lp-institution-label':'institution-type-logo';
  const lengthClass=major.length>19?' '+base+'-long':'';
  return '<span class="'+base+lengthClass+'" aria-label="'+escape(college.name)+'"><strong>'+escape(major)+'</strong>'+(minor?'<small>'+escape(minor)+'</small>':'')+'</span>';
}

const institutionMark = url => /^\/assets\/(?:[^/?]+\/)*[^/?]*(?:-official|-wordmark|-logo|-emblem)\.(?:svg|png|jpe?g|webp)$/i.test(url);

function placeCampaignDisclosureBeforeFooter(html, route) {
  const disclosure=html.match(/<aside class="(?:identity-strip|u27-identity)">[\s\S]*?<\/aside>/);
  if(!disclosure)throw new Error('Missing independent guidance notice for '+route);
  html=html.replace(disclosure[0],'');
  const mainEnd=html.indexOf('</main>');
  const footer=html.indexOf('<footer',mainEnd);
  if(mainEnd<0||footer<0)throw new Error('Missing campaign footer for '+route);
  return html.slice(0,footer)+disclosure[0]+'\n'+html.slice(footer);
}

export async function build() {
  const [config, colleges, catalogues, images, marks, mobileHeroes, iconArtwork, lpContact] = await Promise.all(
    ['site.config.json','public/data/colleges.json','public/data/pages.json','src/responsive-images.json','src/header-images.json','src/mobile-heroes.json','src/icon-artwork.json','src/lp-contact.json'].map(async file => JSON.parse(await read(file)))
  );
  const lpPhone=String(lpContact.phone||'').trim();
  if(!/^\+[1-9]\d{7,14}$/.test(lpPhone))throw new Error('Set a valid international LP contact number.');
  const simpleColleges=JSON.parse(await read('src/simple-colleges.json'));
  const homeExtra=JSON.parse(await read('src/home-extra-colleges.json'));
  const regionColleges=JSON.parse(await read('src/region-colleges.json'));
  const simpleTemplate=await read('src/templates/simple-college.html');
  const originalById=new Map(colleges.map(college=>[college.id,college]));
  const homeIds=[...simpleColleges,...homeExtra,...regionColleges].map(entry=>entry.collegeId);
  if(new Set(homeIds).size!==homeIds.length || colleges.some(college=>!homeIds.includes(college.id)))
    throw new Error('Homepage directory must include every college once.');
  for(const entry of homeExtra) {
    if(!originalById.has(entry.collegeId) || !['featured','amity','more'].includes(entry.placement))
      throw new Error('Invalid homepage college '+entry.collegeId);
  }
  const publicExtra=homeExtra.map(entry=>{
    const campaignRoute=originalById.get(entry.collegeId).route;
    if(!campaignRoute.startsWith('/lp/'))throw new Error('Expected a campaign route for '+entry.collegeId);
    return {...entry,route:campaignRoute.slice(3)};
  });
  const publicGuides=[...simpleColleges,...publicExtra,...regionColleges];
  if(new Set(publicGuides.map(entry=>entry.route)).size!==publicGuides.length)
    throw new Error('Public college guide routes must be unique.');
  for(const entry of publicGuides) {
    if(!originalById.has(entry.collegeId))throw new Error('Unknown public college '+entry.collegeId);
    if(!/^\/[a-z0-9-]+$/.test(entry.route) || colleges.some(college=>college.route===entry.route && college.id!==entry.collegeId))
      throw new Error('Invalid public college route '+entry.route);
  }
  const simpleByRoute=new Map(publicGuides.map(entry=>[entry.route,entry]));
  if (!config.brand || !/^[a-z0-9.-]+$/i.test(config.domain)) throw new Error('Check the site brand and domain.');
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  await cp(path.join(root, 'public'), output, { recursive: true });
  // Campaign variants have separate URLs and metadata, while sharing their
  // institution artwork and lead routing.
  for (const [collegeId, alias] of [
    ['upes', 'upes-dehradun'], ['upes', 'upes-2027'], ['geu', 'graphic-era-2027']
  ])
    await cp(path.join(output, 'icons', collegeId), path.join(output, 'icons', alias), { recursive: true });
  for(const entry of publicGuides)
    await cp(path.join(output,'icons',entry.collegeId),path.join(output,'icons','simple-'+entry.collegeId),{recursive:true});
  await mkdir(path.join(output,'data/programmes'),{recursive:true});
  for (const college of colleges) {
    await writeFile(path.join(output,'data/programmes',college.id+'.json'), asJSON(catalogues[college.route].departments));
  }
  const [consent, dock, lpDock, styles, app] = await Promise.all([
    read('src/partials/consent.html'),read('src/partials/mobile-contact.html'),read('src/partials/lp-mobile-contact.html'),read('public/styles.css'),read('public/app.js')
  ]);
  const appURL='/assets/app.'+hash(app)+'.js';
  await writeFile(path.join(output,appURL),app);
  const smallLogo=images[config.logo]?.[0]?.src || config.logo;
  const inlineImage = async (file,mime) => 'data:'+mime+';base64,'+(await readFile(path.join(root,'public',file))).toString('base64');
  const logoMime = {'.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'}[path.extname(smallLogo).toLowerCase()];
  if(!logoMime)throw new Error('Use an SVG, PNG, JPEG or WebP site logo.');
  const logoData = await inlineImage(smallLogo,logoMime);
  async function inlineWordmark(file, width) {
    const bytes = await sharp(path.join(root, 'public', file))
      .resize({width, withoutEnlargement:true}).png({palette:true, colours:64, dither:0}).toBuffer();
    return 'data:image/png;base64,' + bytes.toString('base64');
  }
  async function inlineNoidaHero(file) {
    // The mobile photo sits beneath a dark gradient. Keep the original for desktop and the campus gallery.
    const bytes = await sharp(path.join(root, 'public', file))
      .resize({width:300, withoutEnlargement:true}).grayscale().webp({quality:34, effort:6}).toBuffer();
    return 'data:image/webp;base64,' + bytes.toString('base64');
  }
  const pageByRoute=new Map(colleges.map(college=>[college.route,college]));
  const cssCache=new Map();
  const sourceDir=path.join(root,'src/pages');
  const routes=[];
  async function render(file, htmlOverride) {
    const target=path.relative(sourceDir,file);
    const route='/'+target.replace(/index\.html$/,'').replace(/\/$/,'');
    const campaign=route.startsWith('/lp/');
    const variantCollegeId = route === '/lp/upes-dehradun' || route === '/lp/upes-2027'
      ? 'upes' : route === '/lp/graphic-era-2027' ? 'geu' : '';
    const simple=simpleByRoute.get(route);
    const college=pageByRoute.get(route) || (simple ? originalById.get(simple.collegeId) : undefined) || (variantCollegeId ? originalById.get(variantCollegeId) : undefined);
    if(campaign&&!college)throw new Error('Missing college for campaign route '+route);
    let html=htmlOverride ?? await readFile(file,'utf8');
    if(campaign)html=placeCampaignDisclosureBeforeFooter(html,route);
    if(route==='/') {
      const photo=entry=>{
        const variants=images[entry.image]||[];
        return {
          src:variants[0]?.src||entry.image,
          srcset:variants.map(variant=>`${variant.src} ${variant.w}w`).join(', ')
        };
      };
      const featured=[...simpleColleges,...publicExtra.filter(entry=>entry.placement==='featured')];
      const card=entry=>{
        const item=originalById.get(entry.collegeId);
        const logo=entry.presentation==='logo';
        const textOnly=entry.presentation==='text';
        const asset=textOnly?null:logo?{src:entry.image,srcset:''}:photo(entry);
        const photoClass='simple-home-card-photo'+(logo?' photo-logo photo-logo-'+escape(item.id):'')+(textOnly?' photo-text':'');
        const image=textOnly?'<strong class="university-name-mark">'+escape(item.name)+'</strong>'
          :'<img src="'+escape(asset.src)+'"'+(asset.srcset?' srcset="'+escape(asset.srcset)+'" sizes="(max-width: 365px) 90vw, (max-width: 860px) 46vw, 400px"':'')+' alt="" width="'+(logo?(item.id==='amity-all'?263:700):700)+'" height="'+(logo?(item.id==='amity-all'?73:280):450)+'" loading="lazy" decoding="async">';
        const badge=entry.presentation==='photo'&&entry.logo?'<i class="university-logo-badge"><img src="'+escape(entry.logo)+'" alt="" loading="lazy" decoding="async"></i>':'';
        return '<article class="simple-home-card" data-college-card data-search="'+escape([item.name,item.id,entry.route,entry.city,entry.kind||''].join(' '))+'"><a class="'+photoClass+'" href="'+escape(entry.route)+'" aria-label="Explore '+escape(item.name)+'">'+image+badge+'<span>'+escape(entry.city)+'</span></a><div class="simple-home-card-body">'+(entry.kind?'<p>'+escape(entry.kind)+'</p>':'')+'<h3><a href="'+escape(entry.route)+'">'+escape(item.name)+'</a></h3><div class="simple-home-card-actions"><a href="'+escape(entry.route)+'">View guide <span aria-hidden="true">↗</span></a><button type="button" data-college-select="'+escape(item.id)+'">Enquire <span aria-hidden="true">→</span></button></div></div></article>';
      };
      const cards=featured.map(card).join('');
      const carousel=(group,title,description)=>{
        const entries=group==='amity'||group==='more'
          ? publicExtra.filter(entry=>entry.placement===group)
          : regionColleges.filter(entry=>entry.region===group);
        return '<section class="home-carousel-section" data-home-carousel="'+group+'" aria-labelledby="carousel-'+group+'-title"><div class="home-carousel-heading"><div><p class="eyebrow">MORE TO EXPLORE</p><h3 id="carousel-'+group+'-title">'+title+'</h3><p>'+description+'</p></div><div class="home-carousel-controls"><button type="button" data-home-prev aria-label="Previous '+title+'">←</button><button type="button" data-home-next aria-label="Next '+title+'">→</button></div></div><div class="home-carousel-rail" tabindex="0" role="region" aria-label="'+title+'">'+entries.map(card).join('')+'</div></section>';
      };
      const carousels=[
        carousel('amity','More Amity University campuses','Browse individual campus guides.'),
        carousel('chandigarh','Chandigarh and nearby','Public and private universities around Chandigarh.'),
        carousel('dehradun','More around Dehradun','Explore other universities in and around Dehradun.'),
        carousel('delhi-ncr','Delhi NCR','Universities across Delhi, Noida, Gurugram and nearby cities.'),
        carousel('gujarat','Gujarat','Universities across Ahmedabad, Gandhinagar, Vadodara, Surat and beyond.'),
        carousel('more','More university guides','Explore Dayananda Sagar University in Bengaluru and Apex University in Jaipur.')
      ].join('');
      const hero=simpleColleges.slice(0,3).map((entry,index)=>{
        const item=originalById.get(entry.collegeId);
        const label={geu:'Graphic Era',upes:'UPES',uttaranchal:'Uttaranchal',dbs:'DBS Global'}[item.id] || item.name;
        const asset=photo(entry);
        return '<a class="spotlight-tile" href="'+escape(entry.route)+'" aria-label="Explore '+escape(item.name)+'"><img alt="" decoding="async" '+(index===0?'fetchpriority="high"':'loading="lazy"')+' src="'+escape(asset.src)+'" srcset="'+escape(asset.srcset)+'" sizes="(max-width: 860px) 60vw, 500px" width="700" height="450"><span><small>'+escape(entry.city)+'</small>'+escape(label)+'</span></a>';
      }).join('');
      const footer=featured.map(entry=>{
        const item=originalById.get(entry.collegeId);
        return '<a href="'+escape(entry.route)+'">'+escape(item.name)+'</a>';
      }).join('');
      html=html.replace('{{SIMPLE_COLLEGE_CARDS}}',cards).replace('{{HOME_CAROUSELS}}',carousels).replace('{{SIMPLE_HERO_LINKS}}',hero).replace('{{SIMPLE_FOOTER_LINKS}}',footer);
    }
    if (college && route !== punjabGuide) {
      const headerMark=/(<header\b[\s\S]*?<div class="flex min-w-0 items-center gap-3">\s*)<img\b[^>]*>/;
      if (!headerMark.test(html)) throw new Error('Missing college header mark for '+route);
      html=html.replace(headerMark, (_, before) => before+institutionWordmark(college));
    }
    const entity=college?.id==='geu'?'Graphic Era (Deemed to be University) or Graphic Era Hill University':college?.name;
    const footer='<strong>Disclaimer.</strong> '+escape(config.legalName)+' manages this page as an independent, third-party education information and marketing service for admission guidance and enquiry registration. '+(entity?'This is not the official website of '+escape(entity)+'.':'Each college operates its own official admissions website.');
    const campaignName=campaign?({upes:'UPES',geu:'Graphic Era University',uid:'Unitedworld Institute of Design (UID)'}[college.id]||college.name):'';
    const whatsappText=campaign?`Hi, I would like information about ${campaignName} admissions. Please share course options, fees and scholarships.`:'';
    const mobileDock=campaign?lpDock.replaceAll('{{LP_PHONE_DIGITS}}',lpPhone.slice(1)).replaceAll('{{LP_WHATSAPP_TEXT}}',encodeURIComponent(whatsappText)).replaceAll('{{LP_COLLEGE_NAME}}',escape(campaignName)):dock;
    const contactActions=route===punjabGuide ? mobileDock.replace('Enquire now','Ask about LPU') : mobileDock;
    html=html.replaceAll('{{CONSENT_FIELDS}}',consent).replaceAll('{{MOBILE_CONTACT}}',contactActions).replaceAll('{{FOOTER_DISCLAIMER}}',footer);
    const tokens={BRAND:config.brand,LEGAL_NAME:config.legalName,DOMAIN:config.domain,LOGO:smallLogo,CONTACT_EMAIL:config.contactEmail,ENQUIRY_HREF:college||route==='/'?'#apply':'/#apply'};
    for (const [key,value] of Object.entries(tokens)) html=html.replaceAll('{{'+key+'}}',escape(value));
    const id=variantCollegeId ? route.slice('/lp/'.length) : simple ? 'simple-'+college.id : college?.id || route.slice(1) || 'site';
    const title=route===punjabGuide ? 'Punjab college guide 2027 | '+config.brand
      : college?.name || iconArtwork.support[id] || config.brand+' | College and course guidance';
    const descriptionTag=html.match(/<meta\b(?=[^>]*\bname="description")[^>]*>/i)?.[0];
    const description=(descriptionTag?.match(/\bcontent="([^"]*)"/i)?.[1] || title)
      .replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&#39;',"'");
    const identity={id,title,route,description,config};
    html=html.replace('{{PAGE_IDENTITY}}',()=>pageIdentity(identity));
    await writeFile(path.join(output,iconRoot(id),'site.webmanifest'),JSON.stringify(pageManifest(identity)));
    const page=catalogues[route] || (simple ? catalogues[college.route] : undefined) || (variantCollegeId ? catalogues[college.route] : undefined);
    const publicRoutes=new Map(publicGuides.map(entry=>[entry.collegeId,entry.route]));
    const visibleColleges=route==='/'?colleges.map(item=>({...item,route:publicRoutes.get(item.id)})):colleges;
    const info={config,colleges:visibleColleges,departments:page?.departments||[]};
    html=html.replace(/<script\b[^>]*src="\/config\.js"[^>]*>\s*<\/script>/,'<script id="site-info" type="application/json">'+asJSON(info)+'</script>')
      .replace('src="/app.js"','src="'+appURL+'"');
    const cssLink=html.match(/<link\b[^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/);
    if (college && cssLink) {
      const compactNoida = college.id === 'amity-noida' || college.id === 'upes' || route === '/lp/graphic-era-university-dehradun';
      let css=cssCache.get(cssLink[1]);
      if (!css) {
        css=(await read('public'+cssLink[1])).replace(/@font-face\s*\{[^}]*\}/g,'')+'\n'+styles;
        cssCache.set(cssLink[1],css);
      }
      if (compactNoida) {
        const sheet = postcss.parse(css);
        const markupAndControls = html + app;
        sheet.walkAtRules('layer', layer => {
          if (layer.params !== 'utilities') return;
          layer.walkRules(rule => {
            // Include responsive and interactive variants nested inside media/supports rules.
            const selectors = rule.selectors.filter(selector => {
              const requiredClass = selector.match(/^\.((?:[\w-]|\\[^\da-fA-F])+)(?=[:\s>+~.#\[]|$)/u);
              return !requiredClass || markupAndControls.includes(requiredClass[1].replace(/\\(.)/g, '$1'));
            });
            if (selectors.length) rule.selectors = selectors;
            else rule.remove();
          });
          layer.walkAtRules(group => { if (!group.nodes?.length) group.remove(); });
        });
        css = sheet.toString();
      }
      html=html.replace(cssLink[0],()=>'<style>'+css+'</style>')
        .replace(/<link\b[^>]*href="\/styles\.css"[^>]*>/,'')
        .replace(/<link\b(?=[^>]*\bas="font")[^>]*>/g,'');
      // Render the first screen in one response, including the brand and mobile hero.
      const headerLogo = compactNoida ? await inlineWordmark(config.logo, 240) : logoData;
      html=html.replace('src="'+smallLogo+'"','src="'+headerLogo+'"');
    }
    const tags=[...html.matchAll(/<img\b[^>]*>/gi)];
    for (const [tag] of tags) {
      const url=tag.match(/\bsrc="([^"]+)"/)?.[1];
      if(campaign && college && url!==config.logo && url!==smallLogo && institutionMark(url)) {
        html=html.replace(tag,()=>institutionWordmark(college,'body'));
        continue;
      }
      if (college && marks[url]) {
        const mark=marks[url];
        const data=(college.id==='amity-noida' || college.id==='upes') ? await inlineWordmark(url, 263) : await inlineImage(mark.src,'image/webp');
        let embedded=tag.replace('src="'+url+'"','src="'+data+'"').replace(/\s(?:width|height)="[^"]*"/g,'')
          .replace(/\s*\/?>$/, ' width="'+mark.w+'" height="'+mark.h+'">');
        if(mark.reversed)embedded=embedded.replace('class="','class="masthead-reversed ');
        html=html.replace(tag,()=>embedded);
        continue;
      }
      const variants=images[url];
      if (!variants || url===config.logo) continue;
      const hero=Boolean(college && tag.includes('object-cover') && tag.includes('-z-10'));
      const small=variants[0], large=variants.at(-1);
      const srcset=variants.map(v=>v.src+' '+v.w+'w').join(', ');
      const clean=tag.replace(/\s(?:src|srcset|sizes|width|height|loading|decoding|fetchpriority)="[^"]*"/g,'').replace(/\s*\/?>$/,'');
      let img=clean+' width="'+large.w+'" height="'+large.h+'"';
      if(hero) {
        const mobileFile = mobileHeroes[url] || small.src;
        const mobile=(college.id==='amity-noida' || college.id==='upes') ? await inlineNoidaHero(url) : await inlineImage(mobileFile,'image/webp');
        img='<picture><source media="(min-width: 701px)" srcset="'+srcset+'" sizes="100vw">'+img+' src="'+mobile+'" fetchpriority="high" decoding="sync" alt="" aria-hidden="true"></picture>';
        img=img.replace(/alt="[^"]*"(?=[^>]*alt="")/,'');
      } else {
        img+=' src="'+large.src+'" srcset="'+srcset+'" sizes="(max-width: 700px) 92vw, 640px" loading="lazy" decoding="async">';
      }
      html=html.replace(tag,()=>img);
    }
    if(college) {
      const metadata=html.match(/<script id="site-info" type="application\/json">[\s\S]*?<\/script>/);
      if(metadata)html=html.replace(metadata[0],'').replace('</body>',()=>metadata[0]+'</body>');
    }
    const dest=path.join(output,target);
    await mkdir(path.dirname(dest),{recursive:true});
    await writeFile(dest,html);
    routes.push(route);
  }
  async function walk(dir) {
    for(const entry of await readdir(dir,{withFileTypes:true})) {
      const file=path.join(dir,entry.name);
      if(entry.isDirectory()) await walk(file);
      else if(entry.name.endsWith('.html')) await render(file);
    }
  }
  await walk(sourceDir);
  // Serve one canonical guide at both the campaign URL and the advertised short path.
  await cp(path.join(output,punjabGuide,'index.html'),path.join(output,punjabAlias,'index.html'));
  for(const entry of publicGuides) {
    const college=originalById.get(entry.collegeId);
    const areas=catalogues[college.route].departments.slice(0,6)
      .map(department=>'<article>'+escape(department.name)+'</article>').join('');
    const photo=images[entry.image]?.find(variant=>variant.w>=700)?.src || entry.image;
    const regional=Boolean(entry.region);
    const logo=entry.logo;
    const media=entry.presentation==='text'
      ?''
      :'<figure class="simple-hero-photo'+(entry.presentation==='logo'?' simple-hero-photo-logo':'')+'"><img src="'+escape(photo)+'" alt="'+escape(entry.presentation==='logo'?college.name+' logo':'Image published by '+college.name)+'" width="700" height="450" decoding="async" loading="lazy">'+(entry.presentation==='photo'&&logo?'<img class="simple-photo-logo" src="'+escape(logo)+'" alt="'+escape(college.name)+' logo" decoding="async" loading="lazy">':'')+'<figcaption>'+(regional?entry.presentation==='logo'?'University logo':'University-published image':escape(college.name))+' <span>'+escape(entry.city)+'</span></figcaption></figure>';
    const values={COLLEGE_NAME:college.name,COLLEGE_ID:college.id,CITY:entry.city,SIMPLE_ROUTE:entry.route,CAMPUS_IMAGE:photo||'',HERO_MEDIA:media,GUIDE_TYPE:regional?entry.kind+' guide':'Independent college guide',AREA_NAV:regional?'Admissions topics':'Study areas',AREA_ACTION:regional?'Explore admissions topics':'Explore study areas',AREA_HEADING:regional?'Admissions topics to explore':'Study areas to explore',AREA_DESCRIPTION:regional?'Ask the institution to confirm current programmes, eligibility, fees and deadlines before applying.':'These areas are a starting point. Programme names and availability can change by intake.',AREA_CARDS:areas};
    let html=simpleTemplate;
    for(const [key,value] of Object.entries(values))html=html.replaceAll('{{'+key+'}}',['AREA_CARDS','HERO_MEDIA'].includes(key)?value:escape(value));
    await render(path.join(sourceDir,entry.route.slice(1),'index.html'),html);
  }
  await writeFile(path.join(output,'robots.txt'),'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: https://'+config.domain+'/sitemap.xml\n');
  await writeFile(path.join(output,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+routes.map(route=>'<url><loc>https://'+escape(config.domain)+escape(route)+'</loc></url>').join('')+'</urlset>');
  await writeFile(path.join(output,'config.js'),'window.SITE_CONFIG = Object.freeze('+asJSON(config)+');\n');
  await writeFile(path.join(output,'404.html'),'<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width">'+iconLinks('site')+'<title>Page not found · '+escape(config.brand)+'</title><style>body{background:#f3ece2;color:#17130e;font:18px system-ui;padding:12vh 8vw}h1{font-size:3rem}</style></head><body><h1>Page not found</h1><a href="/">Browse colleges at '+escape(config.brand)+'</a></body></html>');
  return {count:routes.length,config};
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const {count}=await build();
  console.log('Built '+count+' pages into dist/.');
}
