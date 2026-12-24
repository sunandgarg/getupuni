/* GetUpUni frontend and first-party enquiry service. */
(() => {
  'use strict';
  const config = window.SITE_CONFIG;
  const route = document.body.dataset.route || '/';
  const $ = (selector, node = document) => node.querySelector(selector);
  const $$ = (selector, node = document) => Array.from(node.querySelectorAll(selector));
  const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const arrow = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fetchJSON = url => fetch(url).then(response => { if (!response.ok) throw new Error(`Could not load ${url}`); return response.json(); });
  const dataPromise = Promise.all([fetchJSON('/data/colleges.json'), fetchJSON('/data/pages.json'), fetchJSON('/data/places.json')]);
  dataPromise.catch(() => {}); // handled by each dependent widget
  const requestEnquiry = (detail = {}) => document.dispatchEvent(new CustomEvent('getupuni:enquire', { detail }));

  if (config.logoCrop) {
    Object.entries(config.logoCrop).forEach(([key, value]) => document.documentElement.style.setProperty(`--logo-${key}`, value));
  }

  // Progressive reveal: content remains visible if JavaScript is unavailable.
  const revealTargets = $$('[data-reveal],[data-reveal-line]');
  if ('IntersectionObserver' in window && !reduceMotion) {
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
    header.firstElementChild.lastElementChild.prepend(button);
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

  // Department tabs: the same course lists as the reference, fully available offline.
  const tabs = $$('[role="tab"]');
  const panel = $('[role="tabpanel"]');
  if (tabs.length && panel) {
    dataPromise.then(([, pages]) => {
      const departments = pages[route]?.departments || [];
      const selectedClass = tabs[0].className;
      const unselectedClass = tabs[1]?.className || tabs[0].className;
      const headingTemplate = panel.firstElementChild.cloneNode(true);
      const listTemplate = $('ul', panel).cloneNode(false);
      const itemTemplate = $('li', panel).cloneNode(true);
      const linkTemplate = $('a', panel).cloneNode(true);
      const chosen = new Map();
      const tabLayout = panel.parentElement;
      const explorer = document.createElement('div');
      explorer.className = 'course-tools';
      explorer.innerHTML = '<div class="course-search"><label for="programme-search">Find your programme</label><div><input id="programme-search" type="search" placeholder="Search a course or department…" maxlength="120" aria-controls="course-results"><button type="button" class="search-clear" hidden>Clear search</button></div><p>Find your course, then request personalised admission guidance.</p></div><div class="shortlist-box" hidden><div class="shortlist-heading"><strong>Your course shortlist</strong><button type="button" class="shortlist-clear">Clear shortlist</button></div><ul></ul><p>Your submitted course interest is saved with your enquiry. Confirm current availability before applying.</p></div><p class="course-result-count" role="status" aria-live="polite"></p><div id="course-results" hidden></div>';
      tabLayout.before(explorer);
      const search = $('#programme-search', explorer);
      const results = $('#course-results', explorer);
      const resultCount = $('.course-result-count', explorer);
      const shortlist = $('.shortlist-box', explorer);
      const allCourses = departments.flatMap((department, d) => department.courses.map((name, c) => ({key:`${d}:${c}`, name, department:department.name})));
      function updateShortlist() {
        shortlist.hidden = !chosen.size;
        const list = $('ul', shortlist); list.replaceChildren();
        chosen.forEach(course => {
          const item = document.createElement('li');
          const label = document.createElement('span');label.textContent=course.name;
          const remove = document.createElement('button');remove.type='button';remove.textContent='Remove';remove.setAttribute('aria-label',`Remove ${course.name} from shortlist`);
          remove.addEventListener('click',()=>{chosen.delete(course.key);updateShortlist();resultCount.textContent=`${chosen.size} ${chosen.size === 1 ? 'course' : 'courses'} in your shortlist.`;search.focus({preventScroll:true});});
          item.append(label,remove);list.append(item);
        });
        $$('[data-course-key]', $('#programs')).forEach(button=>{
          const saved=chosen.has(button.dataset.courseKey);
          button.setAttribute('aria-pressed',String(saved));button.textContent=saved?'Shortlisted ✓':'Shortlist +';
        });
      }
      function shortlistButton(course) {
        const button=document.createElement('button');button.type='button';button.className='course-save';button.dataset.courseKey=course.key;
        button.textContent=chosen.has(course.key)?'Shortlisted ✓':'Shortlist +';button.setAttribute('aria-pressed',String(chosen.has(course.key)));
        button.setAttribute('aria-label',`Shortlist ${course.name}`);
        button.addEventListener('click',()=>{
          const campus = route.includes('amity-university-all-campuses') ? departments.find(d=>d.name===course.department)?.campusId : '';
          requestEnquiry({course:course.name,campusId:campus,action:'shortlist',onSaved:savedCourse=>{
            if(savedCourse!==course.name)return false;
            chosen.set(course.key,course);updateShortlist();resultCount.textContent='Shortlisted. Your course interest and contact enquiry are saved.';return true;
          }});
        });return button;
      }
      function runSearch() {
        const words=search.value.normalize('NFKC').toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
        results.hidden=!words.length;tabLayout.hidden=!!words.length;$('.search-clear',explorer).hidden=!words.length;
        results.replaceChildren();
        if(!words.length){resultCount.textContent='';return;}
        const matches=allCourses.filter(course=>{const tokens=`${course.name} ${course.department}`.normalize('NFKC').toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)||[];return words.every(word=>tokens.some(token=>token.startsWith(word)));});
        resultCount.textContent=matches.length?`${matches.length} matching ${matches.length === 1 ? 'programme' : 'programmes'}`:'No courses found. Try a broader subject or clear your search.';
        const list=document.createElement('ul');list.className='course-search-results';
        matches.forEach(course=>{
          const item=document.createElement('li');
          const text=document.createElement('div');const name=document.createElement('strong');name.textContent=course.name;
          const department=document.createElement('span');department.textContent=course.department;text.append(name,department);
          item.append(text,shortlistButton(course));list.append(item);
        });results.append(list);
      }
      search.addEventListener('input',runSearch);
      $('.search-clear',explorer).addEventListener('click',()=>{search.value='';runSearch();search.focus();});
      $('.shortlist-clear',explorer).addEventListener('click',()=>{chosen.clear();updateShortlist();resultCount.textContent='Shortlist cleared.';search.focus({preventScroll:true});});
      function selectTab(index, focus = false) {
        const department = departments[index];
        if (!department) return;
        tabs.forEach((tab, n) => {
          tab.className = n === index ? selectedClass : unselectedClass;
          tab.setAttribute('aria-selected', String(n === index));
          tab.tabIndex = n === index ? 0 : -1;
        });
        panel.replaceChildren();
        const heading = headingTemplate.cloneNode(true);
        $('h3', heading).textContent = department.name;
        $('span', heading).textContent = `${department.courses.length} programmes`;
        const list = listTemplate.cloneNode(true);
        department.courses.forEach((course, courseIndex) => {
          const item = itemTemplate.cloneNode(true);
          const icon = $('svg', item)?.cloneNode(true);
          item.replaceChildren();
          if (icon) item.append(icon);
          const name=document.createElement('button');name.type='button';name.textContent=course;name.className='course-name course-name-action';
          name.addEventListener('click',()=>requestEnquiry({course,campusId:department.campusId||''}));
          item.classList.add('course-with-action');
          item.append(name,shortlistButton({key:`${index}:${courseIndex}`,name:course,department:department.name})); list.append(item);
        });
        const link = linkTemplate.cloneNode(true);
        const icon = $('svg', link)?.cloneNode(true);
        link.replaceChildren(document.createTextNode(`Get fees and eligibility for ${department.name}`));
        if (icon) link.append(icon);
        link.addEventListener('click', event => { event.preventDefault();event.stopPropagation();requestEnquiry({course:department.name,campusId:department.campusId||''}); });
        panel.append(heading, list, link);
        panel.setAttribute('aria-labelledby', tabs[index].id);
        if (focus) tabs[index].focus();
      }
      tabs.forEach((tab, i) => {
        tab.id = `department-${i}`; tab.setAttribute('aria-controls', panel.id); tab.tabIndex = i ? -1 : 0;
        tab.addEventListener('click', () => {selectTab(i);if(departments[i]?.campusId)requestEnquiry({campusId:departments[i].campusId});});
        tab.addEventListener('keydown', event => {
          let next;
          if (['ArrowRight', 'ArrowDown'].includes(event.key)) next = (i + 1) % tabs.length;
          if (['ArrowLeft', 'ArrowUp'].includes(event.key)) next = (i - 1 + tabs.length) % tabs.length;
          if (event.key === 'Home') next = 0;
          if (event.key === 'End') next = tabs.length - 1;
          if (next !== undefined) { event.preventDefault(); selectTab(next, true); }
        });
      });
      panel.setAttribute('aria-labelledby', tabs[0].id);
      selectTab(0);
    }).catch(() => { /* Server-rendered first department remains available. */ });
  }

  const courses = ['Engineering', 'Management', 'Commerce', 'Computer Application', 'Law', 'Pharmacy', 'Humanities and Social Sciences', 'Design', 'Biosciences', 'Hospitality Management', 'Allied Sciences', 'Nursing', 'Paramedical Sciences', 'Other'];
  const states = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
  function normalizePhone(value) {
    let number = value.replace(/\D/g, '');
    if (number.length === 12 && number.startsWith('91')) number = number.slice(2);
    if (number.length === 11 && number.startsWith('0')) number = number.slice(1);
    return number;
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

  $$('form[data-enquiry]').forEach((form, formIndex) => {
    const container = form.closest('#apply') || form.parentElement;
    const contactPanel = $('.step-panel', form);
    const heading = $('h2', container);
    const originalHeading = heading?.textContent.trim();
    let stage = 'contact', leadId = null, requestKey = crypto.randomUUID();
    let selection = form.dataset.college || '';
    let collegeList = [], pageData = {}, places = {}, preferencePanel, success;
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
    modal.addEventListener('close',()=>{placeholder.after(container);document.body.classList.remove('enquiry-modal-open');returnFocus?.focus({preventScroll:true});});
    function openForm(detail={}){
      if(stage==='preferences')remember();
      const next=detail.collegeId||selection;
      if(next!==selection){selection=next;leadId=null;requestKey=crypto.randomUUID();details={state:details.state,city:details.city,course:'',campus:''};success?.remove();success=null;showContact();}
      if(detail.campusId&&detail.campusId!==details.campus){details.campus=detail.campusId;if(!detail.course)details.course='';}
      if(detail.course)details.course=detail.course.slice(0,240);
      if(detail.onSaved||detail.course||detail.campusId||detail.collegeId)pendingSaved=detail.onSaved;
      const label=collegeList.find(c=>c.id===(details.campus||selection))?.name||originalHeading;
      context.textContent=[label,details.course,detail.action==='shortlist'?'Submit your enquiry to shortlist this course.':''].filter(Boolean).join(' - ');context.hidden=false;
      if(stage==='complete'&&(detail.course||detail.campusId)){success?.remove();success=null;showPreferences();}
      else if(stage==='preferences')renderPreferences();
      if(!modal.open){returnFocus=document.activeElement;$('.lead-dialog-content',modal).append(container);modal.showModal();document.body.classList.add('enquiry-modal-open');}
      (stage==='contact'?form.elements.name:stage==='preferences'?form.elements.state:success)?.focus({preventScroll:true});
    }
    document.addEventListener('getupuni:enquire',event=>openForm(event.detail));
    dataPromise.then(([colleges,pages,cities])=>{collegeList=colleges;pageData=pages;places=cities;}).catch(()=>{});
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
      const errors={};const name=form.elements.name.value.trim();const phone=normalizePhone(form.elements.phone.value);const email=form.elements.email.value.trim();
      if(name.length<2||name.length>80||!/^[\p{L} .'-]+$/u.test(name))errors.name='Please enter your full name using letters.';
      if(!/^[6-9]\d{9}$/.test(phone))errors.phone='Enter a valid Indian mobile number.';
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))errors.email='Enter a valid email address.';
      if(!form.elements.contactConsent.checked)errors.contactConsent='Please agree to contact about your enquiry.';
      ['name','phone','email','contactConsent'].forEach(key=>error(key,errors[key]));return errors;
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
      const campus=selection==='amity-all'?field('campus','Preferred Amity campus',`<select class="local-input" name="campus" id="${id('campus')}"><option value="">Help me choose</option>${collegeList.filter(c=>c.id.startsWith('amity-')&&c.id!=='amity-all').map(c=>`<option value="${escape(c.id)}">${escape(c.name)}</option>`).join('')}</select>`):'';
      preferencePanel.innerHTML='<p class="enquiry-saved-note">Your contact enquiry is saved. Add your preferences for more relevant guidance.</p>'+university+campus+`<div class="local-two-col">${field('state','State',`<select name="state" id="${id('state')}" class="local-input" autocomplete="address-level1" required><option value="">Select state</option>${options(states)}</select>`)}${field('city','City',`<input name="city" id="${id('city')}" list="${id('cities')}" autocomplete="address-level2" class="local-input" placeholder="Your city" maxlength="100" required><datalist id="${id('cities')}"></datalist>`)}</div>`+
        field('course','Course',`<input name="course" id="${id('course')}" class="local-input" list="${id('courses')}" placeholder="Choose or type your preferred course" maxlength="240" required><datalist id="${id('courses')}"></datalist>`)+
        `<div class="local-form-actions"><button type="button" class="local-back" aria-label="Edit contact details">←</button><button type="submit" class="local-primary press">Save my preferences ${arrow}</button></div>`;
      contactPanel.after(preferencePanel);
      if(form.elements.university)form.elements.university.value=selection;
      ['state','city','course','campus'].forEach(key=>{if(form.elements[key])form.elements[key].value=details[key];});
      const updateCities=()=>{const list=document.getElementById(id('cities'));list.replaceChildren();(places[form.elements.state.value]||[]).forEach(city=>{const option=document.createElement('option');option.value=city;list.append(option);});};
      const updateCourses=()=>{const list=document.getElementById(id('courses'));list.replaceChildren();const selected=form.elements.campus?.value||form.elements.university?.value||selection;const page=Object.values(pageData).find(page=>page.id===selected);const courseNames=page?.departments?.flatMap(d=>d.courses)||courses;Array.from(new Set(courseNames)).forEach(course=>{const option=document.createElement('option');option.value=course;list.append(option);});};
      form.elements.state.addEventListener('change',()=>{form.elements.city.value='';updateCities();});
      form.elements.university?.addEventListener('change',()=>{remember();details.campus='';details.course='';renderPreferences();});
      form.elements.campus?.addEventListener('change',()=>{details.campus=form.elements.campus.value;details.course='';form.elements.course.value='';updateCourses();});
      $('.local-back',preferencePanel).addEventListener('click',()=>{remember();showContact();});
      updateCities();updateCourses();
    }
    function showContact(){stage='contact';contactPanel.hidden=false;if(preferencePanel)preferencePanel.hidden=true;if(heading)heading.textContent=originalHeading;feedback('');form.elements.name.focus({preventScroll:true});}
    function showPreferences(){stage='preferences';renderPreferences();contactPanel.hidden=true;if(heading)heading.textContent='Your study preferences';(form.elements.university||form.elements.state).focus({preventScroll:true});if(!modal.open)container.scrollIntoView({behavior:reduceMotion?'instant':'smooth',block:'start'});else modal.scrollTop=0;}
    form.addEventListener('input',event=>{if(event.target.name)error(event.target.name,'');});
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(form.elements.website?.value)return;feedback('');
      const active=stage==='contact'?contactPanel:preferencePanel;
      const button=$('button[type="submit"]',active);if(button.disabled)return;
      if(stage==='contact'){
        const errors=validateContact();if(Object.keys(errors).length){report(errors);return;}
        const payload={name:form.elements.name.value.trim(),email:form.elements.email.value.trim(),phone:normalizePhone(form.elements.phone.value),consent:form.elements.contactConsent.checked,collegeId:selection,campusId:details.campus,course:details.course,landingPath:route,requestKey,website:'',attribution:{}};
        const query=new URLSearchParams(location.search);['utm_source','utm_medium','utm_campaign','utm_content','utm_term'].forEach(key=>{if(query.has(key))payload.attribution[key]=query.get(key).slice(0,150);});
        button.disabled=true;button.setAttribute('aria-busy','true');const label=button.innerHTML;button.textContent='Saving your enquiry…';
        try{
          const saved=await apiCall(leadId?`/api/enquiries/${encodeURIComponent(leadId)}/contact`:'/api/enquiries',leadId?'PATCH':'POST',payload);leadId=saved.id;
          if(pendingSaved){const shortlisted=pendingSaved(details.course);context.textContent=[collegeList.find(c=>c.id===(details.campus||selection))?.name,details.course,shortlisted?'Shortlisted. Your course interest is saved.':'Your course interest is saved.'].filter(Boolean).join(' - ');}pendingSaved=null;
          const [colleges,pages,cities]=await dataPromise;collegeList=colleges;pageData=pages;places=cities;showPreferences();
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
          success.innerHTML=`<div class="local-success-icon" aria-hidden="true">✓</div><h3>Your preferences are saved.</h3><p>${escape(config.brand)} has received your contact details and study preferences. An enquiry does not reserve a university seat.</p><button class="local-primary press" type="button">Make another enquiry ${arrow}</button>`;
          preferencePanel.after(success);success.focus();
          $('button',success).addEventListener('click',()=>{form.reset();details={state:'',city:'',course:'',campus:''};selection=form.dataset.college||'';leadId=null;requestKey=crypto.randomUUID();success.remove();success=null;context.hidden=true;showContact();});
        }catch(err){if(err.fields)report(err.fields);feedback('Your contact details are already saved. '+(err.message||'Please retry saving your preferences.'),true);}
        finally{button.disabled=false;button.innerHTML=label;}
      }
    });
    const sticky=document.createElement('div');sticky.className='mobile-enquiry';sticky.dataset.show='false';sticky.innerHTML=`<a href="#apply">Get admission guidance ${arrow}</a>`;container.parentElement.append(sticky);
    if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{sticky.dataset.show=String(!entry.isIntersecting&&entry.boundingClientRect.bottom<0);},{threshold:0}).observe(container);
  });

  // Promotional actions stay on this page and open the same accessible enquiry form.
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('a[href="#apply"],[data-college-select],[data-campus-select],[data-campus-preview]');
    if(!trigger||!$('form[data-enquiry]'))return;
    event.preventDefault();
    requestEnquiry({collegeId:trigger.dataset.collegeSelect,campusId:trigger.dataset.campusSelect});
  });
  $$('#campus img, #placements img').forEach(img=>{
    if(img.closest('button,a'))return;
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
  const collegeCards=$$('[data-college-card]');
  if(collegeCards.length){
    const searchBox=document.createElement('div');searchBox.className='college-search course-search';
    searchBox.innerHTML='<label for="college-search">Find a college</label><input type="search" id="college-search" placeholder="Search by college name or city…" maxlength="100"><p role="status" aria-live="polite"></p>';
    collegeCards[0].parentElement.before(searchBox);
    const input=$('input',searchBox);const status=$('p',searchBox);
    const update=()=>{const value=input.value.trim().toLocaleLowerCase();let count=0;collegeCards.forEach(card=>{const match=card.textContent.toLocaleLowerCase().includes(value);card.hidden=!match;if(match)count++;});status.textContent=count?`${count} ${count === 1 ? 'college' : 'colleges'} to explore`:'No colleges found. Try a different name or city.';};
    input.addEventListener('input',update);update();
  }
})();
