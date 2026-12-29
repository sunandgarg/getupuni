import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { build, output, punjabGuide, punjabAlias } from './build.mjs';

const { count, config } = await build();
const guideHTML = await readFile(path.join(output, punjabGuide, 'index.html'), 'utf8');
assert.equal(await readFile(path.join(output, punjabAlias, 'index.html'), 'utf8'), guideHTML);
assert.ok(guideHTML.includes('href="https://'+config.domain+punjabGuide+'"'));
const guideOrigin = 'https://'+config.domain;
const lpPhone=JSON.parse(await readFile('src/lp-contact.json','utf8')).phone;
const chatURL = guideHTML.match(/<a class="dock-chat" href="([^"]+)" target="_blank" rel="noopener noreferrer"/)?.[1];
assert.ok(chatURL?.startsWith(`https://wa.me/${lpPhone.slice(1)}?text=`), 'Missing GetUpUni WhatsApp shortcut');
for (const [,attribute,,url] of guideHTML.matchAll(/\s(href|action|formaction|src)=(["'])(.*?)\2/gi)) {
  if (attribute === 'src' && url.startsWith('data:image/webp;base64,')) continue;
  if (attribute === 'href' && url === chatURL) continue;
  assert.equal(new URL(url,guideOrigin).origin, guideOrigin, 'External destination in Punjab guide: '+url.slice(0,120));
}
assert.equal([...guideHTML.matchAll(/<a\b[^>]*\btarget=/gi)].length, 1);
assert.doesNotMatch(guideHTML, /official links above/i);
assert.ok(guideHTML.includes('class="dock-enquire" href="#apply"'));
for (const college of ['lpu','dav','chitkara','thapar']) {
  const link = guideHTML.indexOf('href="#'+college+'-checklist"');
  const checklist = guideHTML.indexOf('<details id="'+college+'-checklist"');
  assert.ok(link > 0 && link < checklist && checklist < guideHTML.indexOf('<form '), 'Missing public checklist for '+college);
}
assert.ok(guideHTML.includes('data-college="lpu"') && guideHTML.includes('Ask GetUpUni about LPU'));
assert.ok(guideHTML.includes('DekhoCampus LMS') && guideHTML.includes('Independent guide for 2027'));
const campaignColleges=JSON.parse(await readFile('public/data/colleges.json','utf8'));
const campaignByRoute=new Map(campaignColleges.map(college=>[college.route,college]));
const regionalGuides=JSON.parse(await readFile('src/region-colleges.json','utf8'));
const regionalSources=JSON.parse(await readFile('src/region-media-sources.json','utf8'));
const sourceById=new Map(regionalSources.map(source=>[source.id,source]));
assert.equal(count, 68+regionalGuides.length, 'Keep the original pages, new campaign variants, and regional guides.');
const files = [];
async function walk(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const target=path.join(dir,item.name);
    if(item.isDirectory())await walk(target);else files.push(target);
  }
}
await walk(output);
let references=0;
async function checkReference(url, origin) {
  if(!url.startsWith('/')||url.startsWith('//'))return;
  url=url.replaceAll('&amp;','&');
  const [pathname,fragment]=url.split('#');
  let file=path.join(output,decodeURIComponent(pathname.split('?')[0]));
  try { if((await stat(file)).isDirectory())file=path.join(file,'index.html'); }
  catch { assert.fail(`${origin}: missing local resource ${url}`); }
  const body=await readFile(file);
  assert.ok(body.length>0,`${file} is empty`);
  if(fragment&&file.endsWith('.html'))assert.ok(body.toString().includes(`id="${fragment}"`),`${origin}: missing anchor ${url}`);
  references++;
}
const distinctIcons=new Set();
const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);
async function readPNG(url,width,height) {
  const bytes=await readFile(path.join(output,url));
  assert.ok(bytes.subarray(0,8).equals(pngSignature),url+' must be a PNG');
  assert.equal(bytes.readUInt32BE(16),width,url+' width');
  assert.equal(bytes.readUInt32BE(20),height,url+' height');
  return bytes;
}
async function verifyIdentity(html,file) {
  const link=(rel)=>html.match(new RegExp('<link\\b(?=[^>]*\\brel="'+rel+'")[^>]*\\bhref="([^"]+)"','i'))?.[1];
  const favicon=link('icon'), shortcut=link('shortcut icon'), touch=link('apple-touch-icon'), manifestURL=link('manifest');
  assert.ok(favicon&&shortcut&&touch&&manifestURL,file+' incomplete page identity');
  const route=html.match(/<body\b[^>]*data-route="([^"]*)"/)?.[1]||'/';
  const campaign=route.startsWith('/lp/');
  const prefix=path.posix.dirname(favicon).replace(/^\/$/,'');
  if(route==='/'||campaign)assert.equal(favicon,'/favicon.png',route+' must use GetUpUni favicon');
  assert.equal(shortcut,prefix+'/favicon.ico');
  if(campaign)assert.equal(touch,'/apple-touch-icon.png',route+' must use GetUpUni touch icon');
  const master=await readPNG(favicon,512,512);
  distinctIcons.add(master.toString('base64'));
  const ico=await readFile(path.join(output,shortcut));
  assert.equal(ico.readUInt32LE(0),65536,shortcut+' ICO signature');
  const sizes=new Set();
  for(let i=0;i<ico.readUInt16LE(4);i++) {
    const entry=6+16*i,width=ico[entry]||256,height=ico[entry+1]||256;
    const bytes=ico.readUInt32LE(entry+8),offset=ico.readUInt32LE(entry+12);
    assert.ok(offset+bytes<=ico.length && width===height,shortcut+' malformed ICO entry');
    sizes.add(width);
  }
  for(const size of [16,32,48,64,256])assert.ok(sizes.has(size),shortcut+' missing frame '+size);
  await readPNG(touch,180,180);
  const manifest=JSON.parse(await readFile(path.join(output,manifestURL),'utf8'));
  assert.equal(manifest.id,route);assert.equal(manifest.start_url,route);
  if(campaign)assert.deepEqual(manifest.icons.map(icon=>icon.src),['/icon-192.png','/favicon.png'],route+' manifest must use GetUpUni icons');
  for(const entry of manifest.icons) {
    const [width,height]=entry.sizes.split('x').map(Number);
    await readPNG(entry.src,width,height);
  }
  const social=html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  const card=new URL(social);assert.equal(card.origin,'https://'+config.domain);
  assert.equal(card.pathname,campaign?'/share.png':path.posix.join(path.posix.dirname(manifestURL),'share.png'));
  await readPNG(card.pathname,1200,630);
  assert.ok(html.includes('<meta name="twitter:image" content="'+social+'"'));
  if(campaign)assert.doesNotMatch(html,/<img\b(?=[^>]*\bsrc="\/assets\/[^\"]*(?:-official|-wordmark|-logo|-emblem)\.(?:svg|png|jpe?g|webp)\")[^>]*>/i,route+' has a university logo image');
  if(route.startsWith('/lp/') || html.includes('class="simple-page"')){
    const header=html.match(/<header\b[\s\S]*?<\/header>/i)?.[0] || '';
    assert.doesNotMatch(header,/<img[^>]*class="(?:university-masthead|campus-wordmark|institution-emblem)/);
    if (route === punjabGuide) {
      assert.match(header,/<a class="brand-logo" href="\/" aria-label="GetUpUni home">/);
      assert.doesNotMatch(header,/institution-type-logo/);
    } else {
      assert.match(header,/<span class="institution-type-logo(?: institution-type-logo-long)?"/);
      assert.match(header,/<a[^>]*class="brand-via"[^>]*>\s*<span>\s*via\s*<\/span>/i);
    }
  }
}
for(const file of files.filter(f=>f.endsWith('.html')&&!f.endsWith('404.html'))) {
  const html=await readFile(file,'utf8');
  const route=html.match(/<body\b[^>]*data-route="([^"]*)"/)?.[1]||'/';
  const campaign=route.startsWith('/lp/');
  await verifyIdentity(html,file);
  if(campaign){
    const disclosure=html.match(/<aside class="(?:identity-strip|u27-identity)">/g)||[];
    assert.equal(disclosure.length,1,`${file}: expected one independent guidance notice`);
    const position=html.indexOf(disclosure[0]);
    const footer=html.indexOf('<footer',html.indexOf('</main>'));
    assert.ok(position>html.indexOf('</main>')&&position<footer,`${file}: notice should sit above the footer`);
    assert.equal(html.slice(html.indexOf('</aside>',position)+8,footer).trim(),'',`${file}: notice should be directly above the footer`);
  }
  assert.ok(!/[—]|&mdash;|&#8212;/.test(html),`${file}: em dash remains`);
  const contacts = [...html.matchAll(/<a\b[^>]*href="((?:https?:|\/\/|mailto:|tel:)[^"]+)"/gi)].map(match=>match[1]);
  const allowedContacts=campaign?[`https://wa.me/${lpPhone.slice(1)}`]:[];
  assert.deepEqual(contacts.map(url=>url.startsWith('https://wa.me/')?url.split('?')[0]:url).sort(), allowedContacts.sort(), file+' unexpected contact destinations');
  if(campaign){
    assert.match(html,/<nav class="contact-dock lp-contact-dock"[^>]*aria-hidden="true"[^>]*inert>/);
    assert.doesNotMatch(html,/<a class="dock-call"/);
    assert.match(html,/<a class="dock-enquire" href="[^"]+"/);
    const whatsapp=new URL(contacts.find(url=>url.startsWith('https://wa.me/')));
    assert.deepEqual([...whatsapp.searchParams.keys()],['text'],`${route}: WhatsApp needs one prefilled message`);
    const college=campaignByRoute.get(route)||campaignByRoute.get(route.startsWith('/lp/upes-')?'/lp/upes':route==='/lp/graphic-era-2027'?'/lp/graphic-era-university-dehradun':'');
    assert.ok(college,`${route}: WhatsApp has no college`);
    const collegeName=college.id==='upes'?'UPES':college.id==='geu'?'Graphic Era University':college.id==='uid'?'Unitedworld Institute of Design (UID)':college.name;
    assert.equal(whatsapp.searchParams.get('text'),`Hi, I would like information about ${collegeName} admissions. Please share course options, fees and scholarships.`,`${route}: wrong WhatsApp enquiry`);
    assert.ok(html.includes(`aria-label="WhatsApp GetUpUni about ${collegeName}"`),`${route}: WhatsApp label has wrong college`);
  }
  assert.ok(html.includes('third-party education'),file+' missing independent-service notice');
  if(html.includes('data-enquiry')){
    if (route === punjabGuide) {
      assert.match(html,/<input type="checkbox" name="contactConsent" required>/);
      assert.doesNotMatch(html,/<input(?=[^>]*name="contactConsent")(?=[^>]*checked)[^>]*>/);
    } else {
      assert.match(html,/<input(?=[^>]*name="contactConsent")(?=[^>]*checked)[^>]*>/);
    }
    assert.doesNotMatch(html,/name="partnerConsent"|Submitting saves your contact enquiry/);
    assert.match(html,/18 or older and agree to the <a href="\/privacy-policy">Privacy Policy<\/a> and <a href="\/terms">Terms of Use/);
  }
  if(html.includes('class="simple-page"')){
    assert.ok((html.match(/<article>/g)||[]).length>=1,`${file}: study areas must render as cards`);
    assert.doesNotMatch(html,/&lt;article&gt;/,`${file}: encoded study area markup`);
  }
  assert.doesNotMatch(html, /\bRML\b|api\.whatsapp\.com/i, `${file}: old company name or unsupported contact link`);
  const visibleText = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
  assert.doesNotMatch(visibleText, /(?:\+91[\s.-]*)?[6-9]\d{9}\b/, `${file}: public phone number`);
  assert.ok(html.includes(config.brand),`${file}: brand missing`);
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(html),`${file}: unresolved template token`);
  assert.ok(!/CollegeApply|collegeapply\.org|Kampudekho|\{\{BRAND\}\}/i.test(html),`${file}: reference brand leaked`);
  assert.ok(!/<(?:iframe|video|audio)\b/i.test(html),`${file}: third-party media embedded`);
  assert.ok(!/googletagmanager|google-analytics|self\.__next_f|api\/leads/.test(html),`${file}: source-site runtime leaked`);
  for(const match of html.matchAll(/\b(?:src|href)="([^"]+)"/g))await checkReference(match[1],file);
  assert.ok(!/Step 1 of 2|Email \(optional\)|Nothing is sent or saved/i.test(html), `${file}: outdated enquiry copy`);
  assert.equal((html.match(/<h1\b/g)||[]).length,1,`${file}: expected exactly one page heading`);
}
const amityCount = JSON.parse(await readFile(path.join(output,'data/colleges.json'),'utf8')).filter(c=>c.id.startsWith('amity-')).length;
const simpleGuides=JSON.parse(await readFile('src/simple-colleges.json','utf8'));
const homeExtra=JSON.parse(await readFile('src/home-extra-colleges.json','utf8'));
assert.equal(distinctIcons.size,count-amityCount-simpleGuides.length-homeExtra.length-2,'Public college guides retain their distinct icons.');
const missingPage=await readFile(path.join(output,'404.html'),'utf8');
assert.ok(missingPage.includes('href="/favicon.png"')&&missingPage.includes('href="/favicon.ico"'));
for(const file of files.filter(f=>f.endsWith('.css'))) {
  const css=await readFile(file,'utf8');
  assert.ok(!/url\(["']?https?:/i.test(css),`${file}: remotely loaded stylesheet resource`);
  for(const match of css.matchAll(/url\(["']?(\/[^)"']+)/g))await checkReference(match[1],file);
}
const pages=JSON.parse(await readFile(path.join(output,'data/pages.json'),'utf8'));
const colleges=JSON.parse(await readFile(path.join(output,'data/colleges.json'),'utf8'));
assert.equal(colleges.length,29+regionalGuides.length);
const amityCampaign=await readFile(path.join(output,'lp/amity-university/index.html'),'utf8');
const campusSelect=amityCampaign.match(/<select\b(?=[^>]*name="campus")(?=[^>]*required)[^>]*>[\s\S]*?<\/select>/)?.[0];
assert.ok(campusSelect,'Combined Amity contact form must request a campus before saving the lead.');
const expectedCampusOrder=['amity-noida','amity-gurugram','amity-jaipur','amity-lucknow','amity-mohali','amity-mumbai','amity-bengaluru','amity-gwalior','amity-raipur','amity-patna','amity-kolkata','amity-ranchi','amity-greater-noida'];
const campusOptions=[...campusSelect.matchAll(/<option value="(amity-[^"]+)"/g)].map(match=>match[1]);
assert.deepEqual(campusOptions,expectedCampusOrder,'Amity form campus order changed.');
assert.deepEqual([...amityCampaign.matchAll(/data-campus-browse="([^"]+)"/g)].map(match=>match[1]),expectedCampusOrder,'Amity campus cards must browse in the requested order.');
assert.doesNotMatch(amityCampaign,/data-campus-select=/,'Campus cards must not open the lead form.');
const campusTabs=amityCampaign.match(/<div aria-label="Campuses, scroll for more"[^>]*role="tablist">[\s\S]*?<\/div>/)?.[0];
assert.ok(campusTabs,'Amity campus programme tabs are missing.');
assert.deepEqual([...campusTabs.matchAll(/<span>([^<]+) campus<\/span>/g)].map(match=>match[1]),['Noida','Gurugram','Jaipur','Lucknow','Mohali','Mumbai','Bengaluru','Gwalior','Raipur','Patna','Kolkata','Ranchi','Greater Noida']);
assert.deepEqual(pages['/lp/amity-university'].departments.map(group=>group.campusId),expectedCampusOrder);
const home=await readFile(path.join(output,'index.html'),'utf8');
assert.equal((home.match(/data-college-card/g)||[]).length,colleges.length,'Homepage lists every college once.');
assert.equal((home.match(/class="home-carousel-section"/g)||[]).length,6,'Homepage has the existing and four regional carousels.');
assert.doesNotMatch(home,/href="\/lp\/|"route":"\/lp\//,'Homepage must not expose campaign URLs.');
for(const guide of simpleGuides){
  assert.ok(home.includes('href="'+guide.route+'"'),'Missing homepage guide '+guide.route);
  assert.ok(!home.includes('href="/lp'+guide.route+'"'),'Moved guide URL remains on homepage: '+guide.route);
  const old=colleges.find(college=>college.id===guide.collegeId).route;
  if(old!==guide.route)assert.ok(!home.includes('href="'+old+'"'),'Old campaign URL remains on homepage: '+old);
}
for(const entry of homeExtra){
  const college=colleges.find(item=>item.id===entry.collegeId);
  const publicRoute=college?.route.replace(/^\/lp/,'');
  assert.ok(publicRoute&&home.includes('href="'+publicRoute+'"'),'Missing public homepage guide '+entry.collegeId);
  assert.ok(!home.includes('href="'+college.route+'"'),'Campaign page linked from homepage: '+college.route);
  const guide=await readFile(path.join(output,publicRoute.slice(1),'index.html'),'utf8');
  assert.ok(guide.includes('data-college="'+college.id+'"'),'Public guide selects wrong college: '+publicRoute);
}
for(const entry of regionalGuides){
  const college=colleges.find(item=>item.id===entry.collegeId);
  const source=sourceById.get(entry.collegeId);
  assert.ok(source,'Missing university media source: '+entry.collegeId);
  assert.ok(!entry.image?.startsWith('/assets/region-'),'Regional stock photo remains: '+entry.collegeId);
  assert.equal(Boolean(entry.logo),Boolean(source.logoSource),'Institution logo mismatch: '+entry.collegeId);
  assert.equal(entry.presentation==='photo',Boolean(source.imageSource),'Institution photo mismatch: '+entry.collegeId);
  assert.ok(college && college.route===entry.route,'Regional college must have a normal guide route: '+entry.collegeId);
  assert.ok(home.includes('href="'+entry.route+'"'),'Missing regional homepage guide '+entry.route);
  const guide=await readFile(path.join(output,entry.route.slice(1),'index.html'),'utf8');
  assert.ok(guide.includes('data-college="'+college.id+'"'),'Regional guide selects wrong college: '+entry.route);
  if(entry.logo)assert.ok(home.includes(entry.logo)&&guide.includes(entry.logo),'University logo missing: '+entry.route);
  if(entry.presentation==='photo')assert.ok(guide.includes('University-published image'),'University photo caption missing: '+entry.route);
}
let departments=0,courses=0;
for(const college of colleges) {
  assert.equal(pages[college.route].id,college.id);
  for(const department of pages[college.route].departments) {
    assert.ok(department.name&&department.courses.length>0);
    departments++; courses+=department.courses.length;
  }
}
assert.ok(departments >= 120);
console.log(`PASS: ${count} pages; ${references} local resource/link references; ${colleges.length} colleges; ${departments} departments; ${courses} courses.`);
console.log('PASS: authorized mobile contacts only; no reference branding, third-party tracking, video/audio embeds, or broken local assets.');

console.log('PASS: '+distinctIcons.size+' unique favicon sets, ICO frames, Apple touch icons, manifests, social cards and college header identities.');
