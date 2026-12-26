const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const iconRoot = id => id==='site' ? '' : '/icons/'+encodeURIComponent(id);
export function iconLinks(id) {
  const prefix=id.startsWith('amity-')?iconRoot('amity-all'):iconRoot(id);
  return [
    '<link rel="icon" type="image/png" sizes="512x512" href="'+prefix+'/favicon.png">',
    '<link rel="shortcut icon" type="image/x-icon" sizes="16x16 32x32 48x48 64x64 256x256" href="'+prefix+'/favicon.ico">',
    '<link rel="apple-touch-icon" sizes="180x180" href="'+prefix+'/apple-touch-icon.png">'
  ].join('\n');
}
export function pageIdentity({id,title,route,description,config}) {
  const prefix=iconRoot(id);
  const campaign=route.startsWith('/lp/');
  const artworkPrefix=campaign?iconRoot('site'):prefix;
  const fullTitle=id==='site'?title:title+' | '+config.brand;
  const url='https://'+config.domain+route, image='https://'+config.domain+artworkPrefix+'/share.png';
  const alt=id==='site'?config.brand+' admission guidance':title+' via '+config.brand;
  const meta=(attr,key,content)=>'<meta '+attr+'="'+key+'" content="'+escape(content)+'">';
  return [
    iconLinks(campaign?'site':id),
    '<link rel="manifest" href="'+prefix+'/site.webmanifest">',
    meta('name','apple-mobile-web-app-title',id==='site'?config.brand:title),
    meta('property','og:type','website'),meta('property','og:site_name',config.brand),
    meta('property','og:url',url),meta('property','og:title',fullTitle),
    meta('property','og:description',description),meta('property','og:image',image),
    meta('property','og:image:type','image/png'),meta('property','og:image:width',1200),
    meta('property','og:image:height',630),meta('property','og:image:alt',alt),
    meta('name','twitter:card','summary_large_image'),meta('name','twitter:title',fullTitle),
    meta('name','twitter:description',description),meta('name','twitter:image',image),
    meta('name','twitter:image:alt',alt)
  ].join('\n');
}
export function pageManifest({id,title,route,config}) {
  const prefix=iconRoot(route.startsWith('/lp/')?'site':id);
  return {
    id:route, start_url:route, scope:'/', display:'browser', lang:'en-IN',
    name:id==='site'?config.brand:title+' via '+config.brand,
    short_name:id==='site'?config.brand:title,
    icons:[
      {src:prefix+'/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
      {src:prefix+'/favicon.png',sizes:'512x512',type:'image/png',purpose:'any'}
    ]
  };
}
