import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { build, output } from './build.mjs';

const { count, config } = await build();
assert.equal(count, 35, 'Expected homepage, 28 college pages, and six supporting pages.');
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
for(const file of files.filter(f=>f.endsWith('.html')&&!f.endsWith('404.html'))) {
  const html=await readFile(file,'utf8');
  assert.ok(!/[—]|&mdash;|&#8212;/.test(html),`${file}: em dash remains`);
  const contacts = [...html.matchAll(/<a\b[^>]*href="((?:https?:|\/\/|mailto:|tel:)[^"]+)"/gi)].map(match=>match[1]);
  assert.deepEqual(contacts.sort(), ['https://wa.me/'+config.contactPhone.slice(1),'tel:'+config.contactPhone].sort(), file+' unexpected contact destinations');
  assert.ok(html.includes('third-party education'),file+' missing independent-service notice');
  if(html.includes('data-enquiry')){
    assert.match(html,/<input(?=[^>]*name="contactConsent")(?=[^>]*checked)[^>]*>/);
    assert.doesNotMatch(html,/<input(?=[^>]*name="partnerConsent")(?=[^>]*checked)[^>]*>/);
  }
  assert.ok(html.includes(config.brand),`${file}: brand missing`);
  assert.ok(!/\{\{[A-Z_]+\}\}/.test(html),`${file}: unresolved template token`);
  assert.ok(!/CollegeApply|collegeapply\.org|Kampudekho|\{\{BRAND\}\}/i.test(html),`${file}: reference brand leaked`);
  assert.ok(!/<(?:iframe|video|audio)\b/i.test(html),`${file}: third-party media embedded`);
  assert.ok(!/googletagmanager|google-analytics|self\.__next_f|api\/leads/.test(html),`${file}: source-site runtime leaked`);
  for(const match of html.matchAll(/\b(?:src|href)="([^"]+)"/g))await checkReference(match[1],file);
  assert.ok(!/Step 1 of 2|Email \(optional\)|Nothing is sent or saved/i.test(html), `${file}: outdated enquiry copy`);
  assert.equal((html.match(/<h1\b/g)||[]).length,1,`${file}: expected exactly one page heading`);
}
for(const file of files.filter(f=>f.endsWith('.css'))) {
  const css=await readFile(file,'utf8');
  assert.ok(!/url\(["']?https?:/i.test(css),`${file}: remotely loaded stylesheet resource`);
  for(const match of css.matchAll(/url\(["']?(\/[^)"']+)/g))await checkReference(match[1],file);
}
const pages=JSON.parse(await readFile(path.join(output,'data/pages.json'),'utf8'));
const colleges=JSON.parse(await readFile(path.join(output,'data/colleges.json'),'utf8'));
assert.equal(colleges.length,28);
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
