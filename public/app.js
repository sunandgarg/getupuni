/* GetUpUni frontend and first-party enquiry service. */
(() => {
  'use strict';
  const site = JSON.parse(document.getElementById('site-info').textContent);
  const config = site.config;
  const route = document.body.dataset.route || '/';
  if (new URLSearchParams(location.search).get('course-theme') === 'purple' &&
      ['/lp/upes-dehradun', '/lp/graphic-era-university-dehradun'].includes(route)) {
    document.body.classList.add('course-theme-purple');
  }
  const $ = (selector, node = document) => node.querySelector(selector);
  const $$ = (selector, node = document) => Array.from(node.querySelectorAll(selector));
  const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const arrow = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fetchJSON = url => fetch(url).then(response => { if (!response.ok) throw new Error(`Could not load ${url}`); return response.json(); });
  const resources = new Map();
  function loadOnce(url) {
    if (!resources.has(url)) resources.set(url, fetchJSON(url).catch(error => { resources.delete(url); throw error; }));
    return resources.get(url);
  }
  const getDepartments = id => {
    if(!id)return Promise.resolve([]);
    if(site.colleges.find(c=>c.id===id)?.route===route)return Promise.resolve(site.departments);
    return loadOnce('/data/programmes/'+encodeURIComponent(id)+'.json');
  };
  const requestEnquiry = (detail = {}) => document.dispatchEvent(new CustomEvent('getupuni:enquire', { detail }));

  if (config.logoCrop) {
    Object.entries(config.logoCrop).forEach(([key, value]) => document.documentElement.style.setProperty(`--logo-${key}`, value));
  }

  // Progressive reveal: content remains visible if JavaScript is unavailable.
  const revealTargets = $$('[data-reveal],[data-reveal-line]');
  if (!route.startsWith('/lp/') && 'IntersectionObserver' in window && !reduceMotion) {
    document.documentElement.classList.add('js');
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-in'); observer.unobserve(entry.target); }
    }), { threshold: 0.06, rootMargin: '0px 0px 20px 0px' });
    revealTargets.forEach(el => observer.observe(el));
  } else revealTargets.forEach(el => el.classList.add('is-in'));

  const header = $('header');
  function updateHeader() { header?.classList.toggle('is-scrolled', scrollY > 8); }
  addEventListener('scroll', updateHeader, { passive: true });
  updateHeader();

  // The hero already contains an enquiry form. Reveal the mobile actions only
  // when that section has completely passed beneath the page header.
  const campaignDock = route.startsWith('/lp/') ? $('.lp-contact-dock') : null;
  const campaignHero = campaignDock && $('main > section');
  if (campaignHero) {
    let queued = false;
    const updateCampaignDock = () => {
      queued = false;
      const headerBottom = Math.max(0, header?.getBoundingClientRect().bottom || 0);
      const visible = campaignHero.getBoundingClientRect().bottom <= headerBottom;
      document.body.classList.toggle('lp-dock-visible', visible);
      campaignDock.inert = !visible;
      campaignDock.setAttribute('aria-hidden', String(!visible));
    };
    const queueCampaignDock = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(updateCampaignDock);
    };
    addEventListener('scroll', queueCampaignDock, { passive: true });
    addEventListener('resize', queueCampaignDock);
    addEventListener('pageshow', queueCampaignDock);
    if ('ResizeObserver' in window) new ResizeObserver(queueCampaignDock).observe(campaignHero);
    queueCampaignDock();
  }

  // Mobile menu copies the existing page's navigation, preserving local URLs.
  const nav = $('header nav');
  if (nav && header) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'local-menu-button';
    button.setAttribute('aria-label', 'Open navigation');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'local-mobile-menu');
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
    if (document.body.classList.contains('simple-page')) header.firstElementChild.insertBefore(button, header.firstElementChild.lastElementChild);
    else header.firstElementChild.lastElementChild.prepend(button);
    const menu = document.createElement('nav');
    menu.id = 'local-mobile-menu'; menu.className = 'local-menu'; menu.hidden = true;
    menu.setAttribute('aria-label', 'Mobile navigation');
    $$('a', nav).forEach(a => { const item = a.cloneNode(true); item.removeAttribute('class'); menu.append(item); });
    header.append(menu);
    const closeMenu = () => { menu.hidden = true; button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-label', 'Open navigation'); };
    button.addEventListener('click', () => {
      menu.hidden = !menu.hidden;
      button.setAttribute('aria-expanded', String(!menu.hidden));
      button.setAttribute('aria-label', menu.hidden ? 'Open navigation' : 'Close navigation');
    });
    menu.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) { closeMenu(); button.focus(); } });
    document.addEventListener('click', event => { if (!header.contains(event.target)) closeMenu(); });
  }

  $$('.u27-guide a').forEach(link => link.addEventListener('click', () => {
    const section = document.getElementById(link.hash.slice(1));
    if (section instanceof HTMLDetailsElement) section.open = true;
  }));

  const slides = $('.u27-slides');
  if (slides) {
    const controls = $('.u27-slide-controls');
    const [previous, next] = $$('button', controls);
    const counter = $('span', controls);
    const count = slides.children.length;
    const slideIndex = () => Math.round(slides.scrollLeft / slides.clientWidth);
    function moveSlide(step) {
      const index = (slideIndex() + step + count) % count;
      slides.scrollTo({left:index * slides.clientWidth, behavior:reduceMotion ? 'instant' : 'smooth'});
    }
    function showPosition() {
      const position = (slideIndex() + 1) + ' / ' + count;
      if (counter.textContent !== position) counter.textContent = position;
    }
    previous.addEventListener('click', () => moveSlide(-1));
    next.addEventListener('click', () => moveSlide(1));
    slides.addEventListener('scroll', showPosition, {passive:true});
    showPosition();
    controls.hidden = count < 2;
  }

  const tabs = $$('[role="tab"]');
  const panel = $('[role="tabpanel"]');
  if (panel && tabs.length && site.departments.length) {
    const departments = site.departments;
    const combinedAmity = route === '/lp/amity-university';
    const feeInfoPage = combinedAmity || new Set([
      '/lp/graphic-era-university-dehradun', '/lp/graphic-era-2027',
      '/lp/upes', '/lp/upes-dehradun', '/lp/upes-2027'
    ]).has(route);
    const courseLevel = name => {
      const value=name.toLowerCase();
      if (/\bph\.?d\b|doctor of philosophy/.test(value)) return 'phd';
      if (/certificate|diploma|^d\.?pharm/.test(value)) return 'certificate';
      if (/^(?:m\.?[a-z]|mba\b|mca\b|ll\.?m\b|master\b|pg\b)/.test(value)) return 'pg';
      if (/^(?:b\.?[a-z]|ba\b|bba\b|bca\b|bpt\b|ll\.?b\b|bachelor\b|integrated\b)/.test(value)) return 'ug';
      return 'other';
    };
    const entries = departments.map((department, index) => department.courses.map((name, position) => ({
      name, key: index + ':' + position, department: department.name, campusId: department.campusId || '', level:courseLevel(name)
    })));
    const all = entries.flat();
    const explorerLayout = panel.closest('.u27-program-layout');
    if (explorerLayout) explorerLayout.classList.add('course-explorer');
    const tools = document.createElement('div');
    tools.className = 'course-tools';
    tools.innerHTML = explorerLayout
      ? '<div class="course-levels" role="group" aria-label="Filter courses by level"></div><div class="course-filter-row"><div class="course-search"><label for="programme-search">Search courses</label><input type="search" id="programme-search" placeholder="Search by course or subject" maxlength="120" aria-controls="programme-cards"></div><label class="course-area-picker"><span>Study area</span><select aria-label="Filter by study area"></select></label></div>'
      : '<div class="course-search"><label for="programme-search">Find your programme</label><input type="search" id="programme-search" placeholder="Search by course or subject" maxlength="120" aria-controls="programme-cards"></div><div class="shortlist-box" hidden><strong>Your course shortlist</strong><ul></ul></div>';
    if (explorerLayout) explorerLayout.prepend(tools);
    else panel.parentElement.before(tools);
    const search = $('#programme-search', tools);
    const shortlistBox = $('.shortlist-box', tools);
    const saved = new Map();
    panel.className = 'programme-panel';
    panel.innerHTML = '<div class="programme-heading"><h3></h3><span role="status" aria-live="polite" aria-atomic="true"></span></div><ul class="programme-cards" id="programme-cards"></ul><div class="programme-pager"><button type="button" data-prev aria-label="Previous courses">←</button><button type="button" data-next aria-label="Next courses">→</button><button type="button" data-expand aria-controls="programme-cards" aria-expanded="false">Show all</button></div><a class="programme-enquiry" href="#apply">'+(explorerLayout?'Cannot find your course? Ask us →':'Ask about fees and eligibility →')+'</a>';
    const cards = $('ul', panel);
    const status = $('[role=status]', panel);
    const prev = $('[data-prev]',panel), next = $('[data-next]',panel), expand = $('[data-expand]',panel);
    const tabList = tabs[0].parentElement;
    let areaPicker, level=explorerLayout&&all.some(entry=>entry.level==='ug')?'ug':'all', levelButtons=[];
    if (explorerLayout) {
      areaPicker=$('.course-area-picker select',tools);
      areaPicker.add(new Option('All study areas','-1'));
      departments.forEach((department,index)=>areaPicker.add(new Option(department.name,String(index))));
      const levelGroup=$('.course-levels',tools);
      const available=new Set(all.map(entry=>entry.level));
      for (const [key,label] of [['all','All courses'],['ug','UG'],['pg','PG'],['certificate','Certificate'],['phd','PhD'],['other','Other']]) {
        if(key!=='all'&&!available.has(key))continue;
        const button=document.createElement('button');button.type='button';button.textContent=label;
        button.dataset.level=key;button.setAttribute('aria-pressed',String(key===level));
        button.addEventListener('click',()=>{level=key;page=0;draw();levelButtons.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));});
        levelGroup.append(button);levelButtons.push(button);
      }
    }
    const mobile = matchMedia(explorerLayout?'(max-width: 820px)':'(max-width: 700px)');
    let departmentIndex = explorerLayout?-1:0, page = 0, expanded = false;
    const selectedClass = tabs[0].className, otherClass = tabs[1]?.className || selectedClass;
    const courseLinks = $$('[data-course-query]');
    const tokens = value => {
      // Match degree names such as B.Tech and BTech as a single search term.
      let text = value.toLocaleLowerCase().normalize('NFKC');
      if (courseLinks.length) text = text.replace(/\b([bm])[.\s]+(tech|des|sc|com|pharm)\b/g, '$1$2');
      return text.match(/[\p{L}\p{N}]+/gu) || [];
    };

    function showShortlist() {
      if (!shortlistBox) return;
      const list=$('ul',shortlistBox);
      list.replaceChildren();
      for (const entry of saved.values()) {
        const item=document.createElement('li'), remove=document.createElement('button');
        remove.type='button'; remove.textContent='Remove';
        remove.setAttribute('aria-label','Remove '+entry.name+' from shortlist');
        remove.addEventListener('click',()=>{saved.delete(entry.key);showShortlist();draw();search.focus({preventScroll:true});});
        item.append(document.createTextNode(entry.name+' '),remove); list.append(item);
      }
      shortlistBox.hidden = saved.size===0;
    }

    function card(entry) {
      const item = document.createElement('li');
      const title = document.createElement('button');
      title.className='programme-name';title.type='button';
      const campusName = (site.colleges.find(c=>c.id===entry.campusId)?.name || '').replace(/^Amity University\s*/,'');
      const localName = campusName || (route.includes('/amity-university-') ? (site.colleges.find(c=>c.route===route)?.name || '').replace(/^Amity University\s*/,'') : '');
      const suffix = localName ? ' - '+localName : '';
      title.textContent = suffix && entry.name.endsWith(suffix) ? entry.name.slice(0,-suffix.length) : entry.name;
      title.addEventListener('click',()=>requestEnquiry({course:entry.name,campusId:entry.campusId,action:feeInfoPage?'fees':undefined}));
      const save = document.createElement('button');
      save.type='button';save.className='programme-shortlist';save.dataset.courseKey=entry.key;
      if (feeInfoPage) {
        save.textContent='View fees and info';
        save.setAttribute('aria-label','Request fees and information for '+entry.name);
        save.addEventListener('click',()=>requestEnquiry({course:entry.name,campusId:entry.campusId,action:'fees'}));
      } else {
        save.textContent=saved.has(entry.key)?'Shortlisted ✓':'Shortlist +';
        save.setAttribute('aria-pressed',String(saved.has(entry.key)));
        save.setAttribute('aria-label','Shortlist '+entry.name);
        save.addEventListener('click',()=>requestEnquiry({
          course:entry.name,campusId:entry.campusId,action:'shortlist',onSaved:course=>{
            if(course!==entry.name)return false;
            saved.set(entry.key,entry);showShortlist();draw();return true;
          }
        }));
      }
      if (explorerLayout) {
        const meta=document.createElement('div');meta.className='course-card-meta';
        const levelLabel=document.createElement('span');levelLabel.textContent={ug:'UG',pg:'PG',certificate:'Certificate',phd:'PhD',other:'Course'}[entry.level];
        const areaLabel=document.createElement('span');areaLabel.textContent=entry.department.replace(/^(?:School|Department) of /,'');
        meta.append(levelLabel,areaLabel);item.append(meta);
      }
      item.append(title,save);return item;
    }

    function draw() {
      const words=tokens(search.value);
      const group=departments[departmentIndex];
      const base=explorerLayout?(group?entries[departmentIndex]:all):(words.length?all:entries[departmentIndex]);
      const matches=base.filter(entry=>{
        if(explorerLayout&&level!=='all'&&entry.level!==level)return false;
        if(!words.length)return true;
        const available=tokens(entry.name+' '+entry.department);
        return words.every(word=>available.some(token=>token.startsWith(word)));
      });
      if (explorerLayout) {
        const size=mobile.matches?4:9;
        const end=Math.min(matches.length,(page+1)*size);
        $('h3',panel).textContent=group?.name || (words.length?'Search results':'Courses to explore');
        status.textContent=matches.length?'Showing '+end+' of '+matches.length+' courses':'No matching courses. Try another search or filter.';
        cards.replaceChildren(...matches.slice(0,end).map(card));
        prev.hidden=next.hidden=true;
        expand.hidden=matches.length<=size;
        expand.dataset.mode=end<matches.length?'more':'less';
        expand.setAttribute('aria-expanded',String(end>size));
        expand.textContent=end<matches.length?'Show more courses':'Show fewer courses';
        return;
      }
      const mobileSize = document.body.dataset.route === '/lp/amity-university' ? 2 : 4;
      const size = mobile.matches ? mobileSize : 6;
      const last=Math.max(0,Math.ceil(matches.length/size)-1);
      page=Math.min(page,last);
      const start=expanded?0:page*size, end=expanded?matches.length:Math.min(matches.length,start+size);
      $('h3',panel).textContent=words.length?'Search results':group.name;
      status.textContent=matches.length?(start+1)+' to '+end+' of '+matches.length:'No matching courses. Try a different subject.';
      cards.replaceChildren(...matches.slice(start,end).map(card));
      prev.disabled=page===0;next.disabled=page>=last;
      prev.hidden=next.hidden=expanded||last===0;
      expand.hidden=last===0;expand.setAttribute('aria-expanded',String(expanded));
      expand.textContent=expanded?'Show fewer':'Show all '+matches.length;
    }

    function changePage(move) { page=Math.max(0,page+move);draw(); }
    function selectDepartment(index, focus=false) {
      departmentIndex=index;page=0;expanded=false;
      if(!explorerLayout)search.value='';
      if(areaPicker)areaPicker.value=String(index);
      tabs.forEach((tab,i)=>{
        tab.className=i===index?selectedClass:otherClass;
        tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;
      });
      if(explorerLayout){panel.removeAttribute('aria-labelledby');panel.setAttribute('aria-label',index<0?'Courses across all study areas':'Courses in '+departments[index].name);}
      else panel.setAttribute('aria-labelledby',tabs[index].id);
      if(focus&&index>=0)tabs[index].focus();
      draw();
    }
    areaPicker?.addEventListener('change',()=>selectDepartment(Number(areaPicker.value)));
    courseLinks.forEach(link => link.addEventListener('click', () => {
      search.value = link.dataset.courseQuery;
      level = link.dataset.level;
      levelButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.level === level)));
      selectDepartment(-1);
    }));
    function rememberCampusChoice(index) {
      if(!combinedAmity)return;
      const field=$('#amity-contact-campus');
      const campus=departments[index]?.campusId;
      if(field&&campus){field.value=campus;field.dispatchEvent(new Event('change',{bubbles:true}));}
    }
    tabs.forEach((tab,index)=>{
      tab.id='department-'+index;tab.setAttribute('aria-controls',panel.id);
      tab.addEventListener('click',()=>{
        selectDepartment(index);
        if(combinedAmity)rememberCampusChoice(index);
        else if(departments[index].campusId)requestEnquiry({campusId:departments[index].campusId});
      });
      tab.addEventListener('keydown',event=>{
        const target={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowUp:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,ArrowDown:(index+1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
        if(target!==undefined){event.preventDefault();selectDepartment(target,true);rememberCampusChoice(target);}
      });
    });
    if(combinedAmity)$$('[data-campus-browse]').forEach(link=>link.addEventListener('click',event=>{
      event.preventDefault();
      const index=departments.findIndex(department=>department.campusId===link.dataset.campusBrowse);
      if(index<0)return;
      selectDepartment(index);rememberCampusChoice(index);
      $('#programs').scrollIntoView({behavior:reduceMotion?'instant':'smooth',block:'start'});
    }));
    tabList.classList.add('programme-tabs');
    search.addEventListener('input',()=>{page=0;expanded=false;draw();});
    prev.addEventListener('click',()=>changePage(-1));next.addEventListener('click',()=>changePage(1));
    expand.addEventListener('click',()=>{
      if(explorerLayout){page=expand.dataset.mode==='more'?page+1:0;draw();if(page===0)panel.scrollIntoView({block:'start'});return;}
      expanded=!expanded;page=0;draw();if(!expanded)panel.scrollIntoView({block:'start'});
    });
    $('.programme-enquiry',panel).addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();
      requestEnquiry({course:search.value.trim()||departments[departmentIndex]?.name||'',campusId:departments[departmentIndex]?.campusId||''});
    });
    let startTouch;
    cards.addEventListener('touchstart',event=>{const t=event.touches[0];startTouch=[t.clientX,t.clientY];},{passive:true});
    cards.addEventListener('touchcancel',()=>{startTouch=null;},{passive:true});
    cards.addEventListener('touchend',event=>{
      if(!startTouch||expanded||explorerLayout)return;
      const t=event.changedTouches[0],dx=t.clientX-startTouch[0],dy=t.clientY-startTouch[1];startTouch=null;
      if(Math.abs(dx)>55 && Math.abs(dx)>1.5*Math.abs(dy))changePage(dx<0?1:-1);
    },{passive:true});
    mobile.addEventListener('change',()=>{page=0;draw();});
    selectDepartment(explorerLayout?-1:0);
  }

  const courses = ['Engineering', 'Management', 'Commerce', 'Computer Application', 'Law', 'Pharmacy', 'Humanities and Social Sciences', 'Design', 'Biosciences', 'Hospitality Management', 'Allied Sciences', 'Nursing', 'Paramedical Sciences', 'Other'];
  const states = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
  function normalizePhone(value) {
    const digits = value.replace(/\D/g, '').replace(/^0+/, '');
    const hasCountryCode = digits.startsWith('91') &&
      (digits.length >= 12 || /^\s*\+/.test(value));
    return (hasCountryCode ? digits.slice(2) : digits).replace(/^0+/, '').slice(0, 10);
  }

  // Contact details are committed before study preferences are requested.
  let csrfPromise;
  async function apiCall(url, method, payload, retry = true) {
    if (!csrfPromise) csrfPromise = fetchJSON('/api/session').catch(error => { csrfPromise = null; throw error; });
    const { csrfToken } = await csrfPromise;
    const response = await fetch(url, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken }, body: JSON.stringify(payload), signal: AbortSignal.timeout(20000) });
    const body = await response.json().catch(() => ({ error: 'Unable to save right now. Please try again.' }));
    if (response.status === 403 && retry) { csrfPromise = null; return apiCall(url, method, payload, false); }
    if (!response.ok) { const error = new Error(body.error || 'Unable to save right now. Please try again.'); error.fields = body.fields; throw error; }
    return body;
  }

  $$('[data-withdraw]').forEach(button=>button.addEventListener('click',async()=>{
    const container=button.closest('.privacy-choices'),feedback=$('.choice-feedback',container);
    const buttons=$$('button',container);
    buttons.forEach(item=>item.disabled=true);
    try{
      await apiCall('/api/contact-preferences/withdraw','POST',{scope:button.dataset.withdraw});
      feedback.textContent=button.dataset.withdraw==='all'?'All enquiry contact is switched off for enquiries in this session.':'Partner contact is switched off for enquiries in this session.';
    }catch(error){feedback.textContent='We could not save this change. Please retry or email '+config.contactEmail+'.';}
    finally{buttons.forEach(item=>item.disabled=false);}
  }));

  $$('form[data-enquiry]').forEach((form, formIndex) => {
    const container = form.closest('#apply') || form.parentElement;
    const contactPanel = $('.step-panel', form);
    const contactCampus = $('select[name="campus"]', contactPanel);
    const phoneField = form.elements.phone;
    // Read the whole autofill or paste before limiting the national number.
    phoneField.removeAttribute('maxlength');
    function formatPhone(event) {
      if (event?.type === 'input' && ['+', '+9'].includes(phoneField.value)) return;
      const national = normalizePhone(phoneField.value);
      if (phoneField.value !== national) phoneField.value = national;
    }
    for (const event of ['input', 'change', 'blur']) phoneField.addEventListener(event, formatPhone);
    formatPhone();
    const heading = $('h2', container);
    const originalHeading = heading?.textContent.trim();
    let stage = 'contact', leadId = null, requestKey = crypto.randomUUID();
    let selection = form.dataset.college || '';
    const collegeList = site.colleges;
    let preferencePanel, success;
    let details = { state: '', city: '', course: '', campus: '' };
    let pendingSaved;
    const context=document.createElement('p');context.className='enquiry-context';context.hidden=true;contactPanel.before(context);
    const placeholder=document.createComment('Enquiry form home');container.before(placeholder);
    const modal=document.createElement('dialog');modal.className='lead-dialog';modal.setAttribute('aria-label','GetUpUni admission enquiry');
    modal.innerHTML='<div class="lead-dialog-bar"><span>GetUpUni · Admission guidance</span><button type="button" aria-label="Close enquiry form">×</button></div><div class="lead-dialog-content"></div>';
    (container.closest('.min-h-dvh')||document.body).append(modal);
    let returnFocus;
    $('button',modal).addEventListener('click',()=>modal.close());
    modal.addEventListener('click',event=>{if(event.target===modal)modal.close();});
    modal.addEventListener('close',()=>{if(modal.open)return;placeholder.after(container);document.body.classList.remove('enquiry-modal-open');returnFocus?.focus({preventScroll:true});});
    function openForm(detail={}){
      if(stage==='preferences')remember();
      const next=detail.clearCollege?'':detail.collegeId||selection;
      if(next!==selection){selection=next;leadId=null;requestKey=crypto.randomUUID();details={state:details.state,city:details.city,course:'',campus:''};success?.remove();success=null;showContact();}
      if(detail.clearCollege&&!detail.course){details.course='';details.campus='';}
      if(detail.campusId&&detail.campusId!==details.campus){details.campus=detail.campusId;if(!detail.course)details.course='';}
      if(contactCampus)contactCampus.value=details.campus;
      if(detail.course)details.course=detail.course.slice(0,240);
      if(detail.onSaved||detail.course||detail.campusId||detail.collegeId)pendingSaved=detail.onSaved;
      const label=collegeList.find(c=>c.id===(details.campus||selection))?.name||form.dataset.contextDefault||originalHeading;
      context.textContent=[label,details.course,detail.action==='shortlist'?'Submit your enquiry to shortlist this course.':detail.action==='fees'?'Request course fees and information.':''].filter(Boolean).join(' - ');
      context.hidden=Boolean(form.dataset.contextDefault && !details.course && !selection && !details.campus);
      if(stage==='complete'&&(detail.course||detail.campusId)){success?.remove();success=null;showPreferences();}
      else if(stage==='preferences')renderPreferences();
      if(!modal.open){returnFocus=document.activeElement;$('.lead-dialog-content',modal).append(container);modal.showModal();document.body.classList.add('enquiry-modal-open');}
      (stage==='contact'?form.elements.name:stage==='preferences'?form.elements.state:success)?.focus({preventScroll:true});
    }
    document.addEventListener('getupuni:enquire',event=>openForm(event.detail));
    const id = name => `enquiry-${formIndex}-${name}`;
    const message = document.createElement('p'); message.className='enquiry-feedback';message.setAttribute('role','status');message.hidden=true;
    form.append(message);
    function feedback(value, failure=false) { message.textContent=value;message.hidden=!value;message.classList.toggle('is-error',failure); }
    function error(name, value) {
      const input=form.elements.namedItem(name);if(!input)return;
      input.setAttribute('aria-invalid',String(!!value));
      let output=document.getElementById(id(name+'-error'));
      if(!output){output=document.createElement('p');output.id=id(name+'-error');output.className='local-error';output.setAttribute('aria-live','polite');(input.closest('.local-form-field,.local-consent')||input.parentElement).after(output);}
      output.textContent=value||'';output.hidden=!value;input.setAttribute('aria-describedby',output.id);
    }
    function report(errors) { Object.entries(errors).forEach(([key,value])=>error(key,value));form.elements.namedItem(Object.keys(errors)[0])?.focus(); }
    function validateContact() {
      formatPhone();
      const errors={};const name=form.elements.name.value.trim();const phone=normalizePhone(form.elements.phone.value);const email=form.elements.email.value.trim();
      if(name.length<2||name.length>80||!/^[\p{L} .'-]+$/u.test(name))errors.name='Please enter your full name using letters.';
      if(!/^[6-9]\d{9}$/.test(phone))errors.phone='Enter a valid Indian mobile number.';
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))errors.email='Enter a valid email address.';
      if(!form.elements.contactConsent.checked)errors.contactConsent='Please agree to contact about your enquiry.';
      if(contactCampus){
        details.campus=contactCampus.value;
        if(!details.campus)errors.campus='Select your preferred campus.';
      }
      ['name','phone','email','contactConsent','campus'].forEach(key=>error(key,errors[key]));return errors;
    }
    function remember() {
      if(!preferencePanel)return;
      ['state','city','course','campus'].forEach(key=>{if(form.elements[key])details[key]=form.elements[key].value;});
      if(form.elements.university)selection=form.elements.university.value;
    }
    const options=items=>items.map(value=>`<option value="${escape(value)}">${escape(value)}</option>`).join('');
    const field=(name,label,control)=>`<div class="local-form-field"><label for="${id(name)}">${label}</label>${control}</div>`;
    function renderPreferences(){
      preferencePanel?.remove();preferencePanel=document.createElement('div');preferencePanel.className='step-panel';
      const university=form.dataset.college?'':field('university','College',`<select class="local-input" name="university" id="${id('university')}"><option value="">Help me choose</option>${collegeList.map(c=>`<option value="${escape(c.id)}">${escape(c.name)}</option>`).join('')}</select>`);
      const campus=selection==='amity-all'&&!contactCampus?field('campus','Preferred Amity campus',`<select class="local-input" name="campus" id="${id('campus')}"><option value="">Help me choose</option>${collegeList.filter(c=>c.id.startsWith('amity-')&&c.id!=='amity-all').map(c=>`<option value="${escape(c.id)}">${escape(c.name)}</option>`).join('')}</select>`):'';
      const savedNote = route==='/lp/amity-university'
        ? 'Your enquiry is saved. Our team will share available course and fee details using your registered mobile number and email. Add your study preferences below for more relevant guidance.'
        : 'Your contact enquiry is saved. Add your preferences for more relevant guidance.';
      preferencePanel.innerHTML=`<p class="enquiry-saved-note">${savedNote}</p>`+university+campus+`<div class="local-two-col">${field('state','State',`<select name="state" id="${id('state')}" class="local-input" autocomplete="address-level1" required><option value="">Select state</option>${options(states)}</select>`)}${field('city','City',`<input name="city" id="${id('city')}" list="${id('cities')}" autocomplete="address-level2" class="local-input" placeholder="Your city" maxlength="100" required><datalist id="${id('cities')}"></datalist>`)}</div>`+
        field('course','Course',`<input name="course" id="${id('course')}" class="local-input" list="${id('courses')}" placeholder="Choose or type your preferred course" maxlength="240" required><datalist id="${id('courses')}"></datalist>`)+
        `<div class="local-form-actions"><button type="button" class="local-back" aria-label="Edit contact details">←</button><button type="submit" class="local-primary press">Save my preferences ${arrow}</button></div>`;
      contactPanel.after(preferencePanel);
      if(form.elements.university)form.elements.university.value=selection;
      ['state','city','course','campus'].forEach(key=>{if(form.elements[key])form.elements[key].value=details[key];});
      const addOptions=(list,values)=>{
        list.replaceChildren();
        for(const value of new Set(values)){const option=document.createElement('option');option.value=value;list.append(option);}
      };
      const updateCities=async()=>{
        const list=document.getElementById(id('cities')),state=form.elements.state.value;
        if(!state){list.replaceChildren();return;}
        const places=await loadOnce('/data/places.json').catch(()=>({}));
        if(list.isConnected && form.elements.state.value===state)addOptions(list,places[state]||[]);
      };
      const activeCollege=()=>form.elements.campus?.value||form.elements.university?.value||selection;
      const updateCourses=async()=>{
        const list=document.getElementById(id('courses')),selected=activeCollege();
        const groups=await getDepartments(selected).catch(()=>[]);
        if(list.isConnected && selected===activeCollege())addOptions(list,groups.length?groups.flatMap(group=>group.courses):courses);
      };
      form.elements.state.addEventListener('change',()=>{form.elements.city.value='';updateCities();});
      form.elements.university?.addEventListener('change',()=>{remember();details.campus='';details.course='';renderPreferences();});
      form.elements.campus?.addEventListener('change',()=>{details.campus=form.elements.campus.value;details.course='';form.elements.course.value='';updateCourses();});
      $('.local-back',preferencePanel).addEventListener('click',()=>{remember();showContact();});
      updateCities();updateCourses();
    }
    function showContact(){stage='contact';contactPanel.hidden=false;if(preferencePanel)preferencePanel.hidden=true;if(heading)heading.textContent=originalHeading;feedback('');form.elements.name.focus({preventScroll:true});}
    function showPreferences(){stage='preferences';renderPreferences();contactPanel.hidden=true;if(heading)heading.textContent='Your study preferences';(form.elements.university||form.elements.state).focus({preventScroll:true});if(!modal.open)container.scrollIntoView({behavior:reduceMotion?'instant':'smooth',block:'start'});else modal.scrollTop=0;}
    form.addEventListener('input',event=>{if(event.target.name)error(event.target.name,'');});
    contactCampus?.addEventListener('change',()=>{
      details.campus=contactCampus.value;
      const label=collegeList.find(college=>college.id===(details.campus||selection))?.name||originalHeading;
      context.textContent=[label,details.course].filter(Boolean).join(' - ');
      error('campus','');
    });
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(form.elements.website?.value)return;feedback('');
      const active=stage==='contact'?contactPanel:preferencePanel;
      const button=$('button[type="submit"]',active);if(button.disabled)return;
      if(stage==='contact'){
        const errors=validateContact();if(Object.keys(errors).length){report(errors);return;}
        const payload={name:form.elements.name.value.trim(),email:form.elements.email.value.trim(),phone:normalizePhone(form.elements.phone.value),consent:form.elements.contactConsent.checked,consentVersion:'2026-12-direct-v3',collegeId:selection,campusId:details.campus,course:details.course,landingPath:route,requestKey,website:'',attribution:{}};
        const query=new URLSearchParams(location.search);['utm_source','utm_medium','utm_campaign','utm_content','utm_term'].forEach(key=>{if(query.has(key))payload.attribution[key]=query.get(key).slice(0,150);});
        button.disabled=true;button.setAttribute('aria-busy','true');const label=button.innerHTML;button.textContent='Saving your enquiry…';
        try{
          const saved=await apiCall(leadId?`/api/enquiries/${encodeURIComponent(leadId)}/contact`:'/api/enquiries',leadId?'PATCH':'POST',payload);leadId=saved.id;
          if(pendingSaved){const shortlisted=pendingSaved(details.course);context.textContent=[collegeList.find(c=>c.id===(details.campus||selection))?.name,details.course,shortlisted?'Shortlisted. Your course interest is saved.':'Your course interest is saved.'].filter(Boolean).join(' - ');}pendingSaved=null;
          showPreferences();
        }catch(err){if(err.fields)report(err.fields);feedback(leadId?'Your contact enquiry is saved, but we could not load your preferences. Please refresh to continue.':(['Failed to fetch','The operation was aborted due to timeout'].includes(err.message)?'We could not save your enquiry. Check your connection and try again.':err.message),true);}
        finally{button.disabled=false;button.removeAttribute('aria-busy');button.innerHTML=label;}
      }else{
        const errors={};if(!form.elements.state.value)errors.state='Select your state.';if(form.elements.city.value.trim().length<2)errors.city='Enter your city.';if(form.elements.course.value.trim().length<2)errors.course='Choose or type your preferred course.';
        ['state','city','course'].forEach(key=>error(key,errors[key]));if(Object.keys(errors).length){report(errors);return;}
        remember();button.disabled=true;const label=button.innerHTML;button.textContent='Saving…';
        try{
          await apiCall(`/api/enquiries/${encodeURIComponent(leadId)}/preferences`,'PATCH',{state:details.state,city:details.city.trim(),course:details.course.trim(),collegeId:selection,campusId:details.campus});
          if(pendingSaved){const shortlisted=pendingSaved(details.course);context.textContent=[collegeList.find(c=>c.id===(details.campus||selection))?.name,details.course,shortlisted?'Shortlisted. Your course interest is saved.':'Your course interest is saved.'].filter(Boolean).join(' - ');}pendingSaved=null;
          preferencePanel.hidden=true;stage='complete';if(heading)heading.textContent='Thank you for your enquiry';
          success=document.createElement('div');success.className='local-success';success.setAttribute('role','status');success.tabIndex=-1;
          success.innerHTML=`<div class="local-success-icon" aria-hidden="true">✓</div><h3>Your preferences are saved.</h3><p>${route==='/lp/amity-university'?'Our team will share available course and fee details using your registered mobile number and email.':escape(config.brand)+' has received your contact details and study preferences.'} An enquiry does not reserve a university seat.</p><button class="local-primary press" type="button">Make another enquiry ${arrow}</button>`;
          preferencePanel.after(success);success.focus();
          $('button',success).addEventListener('click',()=>{form.reset();details={state:'',city:'',course:'',campus:''};selection=form.dataset.college||'';leadId=null;requestKey=crypto.randomUUID();success.remove();success=null;context.hidden=true;showContact();});
        }catch(err){if(err.fields)report(err.fields);feedback('Your contact details are already saved. '+(err.message||'Please retry saving your preferences.'),true);}
        finally{button.disabled=false;button.innerHTML=label;}
      }
    });
  });

  // Promotional actions stay on this page and open the same accessible enquiry form.
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('a[href="#apply"],[data-college-select],[data-campus-select],[data-campus-preview],[data-course-select]');
    if(!trigger||!$('form[data-enquiry]'))return;
    event.preventDefault();
    requestEnquiry({collegeId:trigger.dataset.collegeSelect,campusId:trigger.dataset.campusSelect,course:trigger.dataset.courseSelect,clearCollege:route==='/'&&!trigger.dataset.collegeSelect});
  });
  $$('#campus img, #placements img').forEach(img=>{
    if(img.closest('button,a,.u27-campus-scenes'))return;
    img.classList.add('campus-zoom');img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label','Enquire about campus facilities');
    img.addEventListener('click',()=>requestEnquiry());
    img.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();requestEnquiry();}});
  });

  $$('.planning-section').forEach(section=>{
    const boxes=$$('input[type="checkbox"]',section);
    boxes.forEach(box=>box.addEventListener('change',()=>{
      const count=boxes.filter(item=>item.checked).length;
      $('.planning-status',section).textContent=count===boxes.length?'Your checklist is complete. Confirm current details with the university before applying.':`${count} of ${boxes.length} planning steps checked. Your choices stay on this page only.`;
    }));
  });
  if (document.body.dataset.route === '/lp/amity-university') {
    const compactLayout = matchMedia('(max-width: 900px)');
    const sections = $$('.campus-section.campus-dark, #campus, .planning-section');
    const descriptions = ['Eligibility, fees and outcomes','Campus facilities and student life','Your application checklist'];
    const rail = document.createElement('div');
    rail.className = 'amity-info-rail';
    rail.setAttribute('role','region');
    rail.setAttribute('aria-label','Explore more about Amity University');
    rail.tabIndex = 0;
    sections[0]?.before(rail);
    const buttons = sections.map((section,index) => {
      section.id ||= 'amity-info-' + index;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'amity-info-card';
      button.setAttribute('aria-controls',section.id);
      button.setAttribute('aria-expanded','false');
      button.innerHTML = `<span class="amity-info-card-kicker">${$('.section-eyebrow',section)?.textContent.trim()||'EXPLORE'}</span><strong>${$('h2',section)?.textContent.trim()||'Explore Amity'}</strong><span class="amity-info-card-summary">${descriptions[index]}</span><span class="amity-info-card-arrow" aria-hidden="true">↗</span>`;
      rail.append(button);
      button.addEventListener('click',() => {
        if (!compactLayout.matches) return;
        const open = section.hidden;
        sections.forEach((item,other) => {
          item.hidden = true;
          buttons[other].setAttribute('aria-expanded','false');
        });
        if (open) {
          section.hidden = false;
          button.setAttribute('aria-expanded','true');
          section.scrollIntoView({behavior:reduceMotion?'instant':'smooth',block:'start'});
        }
      });
      return button;
    });
    function layout() {
      rail.hidden = !compactLayout.matches;
      sections.forEach((section,index) => {
        section.hidden = compactLayout.matches;
        buttons[index].setAttribute('aria-expanded','false');
      });
      if (compactLayout.matches && location.hash) {
        const index = sections.findIndex(section => '#'+section.id===location.hash);
        if (index>=0) {
          sections[index].hidden=false;
          buttons[index].setAttribute('aria-expanded','true');
        }
      }
    }
    compactLayout.addEventListener('change',layout);
    window.addEventListener('hashchange',layout);
    layout();
  }
  $$('[data-college-carousel]').forEach((rail, index) => {
    const cards = [...rail.children];
    rail.classList.add('college-carousel');
    rail.setAttribute('role', 'region');
    rail.setAttribute('aria-label', rail.dataset.collegeCarousel);
    rail.tabIndex = 0;
    rail.id = 'college-carousel-' + index;
    const nav = document.createElement('div');
    nav.className = 'college-carousel-nav';
    const count = document.createElement('span');
    const buttons = [-1, 1].map(direction => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = direction < 0 ? '←' : '→';
      button.setAttribute('aria-label', (direction < 0 ? 'Previous: ' : 'Next: ') + rail.dataset.collegeCarousel);
      button.setAttribute('aria-controls', rail.id);
      return button;
    });
    nav.append(count, ...buttons);
    rail.after(nav);
    function position() {
      const start = cards[0].getBoundingClientRect().left;
      return cards.map(card => card.getBoundingClientRect().left - start);
    }
    function sync() {
      if (!rail.clientWidth) return;
      const atEnd = rail.scrollLeft >= rail.scrollWidth - rail.clientWidth - 2;
      const offsets = position();
      const current = atEnd ? cards.length - 1 : offsets.reduce((best, x, i) =>
        Math.abs(x - rail.scrollLeft) < Math.abs(offsets[best] - rail.scrollLeft) ? i : best, 0);
      count.textContent = (current + 1) + ' / ' + cards.length;
      buttons[0].disabled = rail.scrollLeft <= 2;
      buttons[1].disabled = atEnd;
      return current;
    }
    buttons.forEach((button, i) => button.addEventListener('click', () => {
      const offsets = position();
      const next = i ? offsets.find(x => x > rail.scrollLeft + 2)
                     : offsets.reverse().find(x => x < rail.scrollLeft - 2);
      if (next !== undefined) rail.scrollTo({left:next,behavior:reduceMotion ? 'instant' : 'smooth'});
    }));
    rail.addEventListener('scroll', sync, {passive:true});
    new ResizeObserver(sync).observe(rail);
    sync();
  });

  $$('[data-home-carousel]').forEach(section => {
    const rail=$('.home-carousel-rail',section);
    const controls=$('.home-carousel-controls',section);
    const previous=$('[data-home-prev]',controls);
    const next=$('[data-home-next]',controls);
    const sync=()=>{
      const end=rail.scrollWidth-rail.clientWidth;
      controls.hidden=end<=2;
      previous.disabled=rail.scrollLeft<=2;
      next.disabled=rail.scrollLeft>=end-2;
    };
    previous.addEventListener('click',()=>rail.scrollBy({left:-rail.clientWidth*.9,behavior:reduceMotion?'instant':'smooth'}));
    next.addEventListener('click',()=>rail.scrollBy({left:rail.clientWidth*.9,behavior:reduceMotion?'instant':'smooth'}));
    rail.addEventListener('scroll',sync,{passive:true});
    new ResizeObserver(sync).observe(rail);
    sync();
  });

  const collegeCards=$$('[data-college-card]');
  if(collegeCards.length){
    const featuredGrid=collegeCards[0].parentElement;
    const groups=$$('[data-home-carousel]');
    const searchBox=document.createElement('div');searchBox.className='college-search course-search';
    searchBox.innerHTML='<label for="college-search">Find a college</label><input type="search" id="college-search" placeholder="Search by college name or city…" maxlength="100"><p role="status" aria-live="polite"></p>';
    featuredGrid.before(searchBox);
    const results=document.createElement('div');results.className='simple-home-grid home-search-results';results.hidden=true;searchBox.after(results);
    const input=$('input',searchBox);const status=$('p',searchBox);
    const update=()=>{
      const value=input.value.trim().toLocaleLowerCase();
      const matches=value?collegeCards.filter(card=>(card.textContent+' '+(card.dataset.search||'')).toLocaleLowerCase().includes(value)):collegeCards;
      featuredGrid.hidden=Boolean(value);
      groups.forEach(group=>group.hidden=Boolean(value));
      results.hidden=!value;
      results.replaceChildren(...(value?matches.map(card=>card.cloneNode(true)):[]));
      const count=matches.length;
      status.textContent=count?`${count} ${count === 1 ? 'college' : 'colleges'} to explore`:'No colleges found. Try a different name or city.';
    };
    input.addEventListener('input',update);update();
  }
})();
