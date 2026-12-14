/**
 * Starts the public config request from the document head, before the app code
 * has downloaded, and warms the first Swap banner picture as soon as the config
 * arrives. Presentation only: the app still validates the config through
 * mergeAppConfig before using it, and falls back to its own request.
 */
export const EARLY_CONFIG_KEY = "__fbEarlyConfig";

/** Only artwork served by the app's own banner route is ever preloaded. */
const SAFE_IMAGE = "^/api/banner-image/[A-Za-z0-9_./-]+$";

export const EARLY_CONFIG_BOOTSTRAP = `(function(){try{
var p=fetch('/api/config').then(function(r){return r.ok?r.json():null}).catch(function(){return null});
window.${EARLY_CONFIG_KEY}=p;
var path=location.pathname;
if((path!=='/'&&path!=='/trade')||location.search)return;
p.then(function(c){try{
if(!c||(c.flags&&c.flags.showBanners===false))return;
var s=c.banners&&c.banners.swap&&c.banners.swap.slides;
if(!Array.isArray(s))return;
var now=new Date(),t=now.getTime();
var v=s.filter(function(x){
if(!x||x.isActive===false||(x.promotion&&x.promotion.status==='draft'))return false;
var k=x.schedule;if(!k)return true;
if(k.startAt){var a=Date.parse(k.startAt);if(isFinite(a)&&t<a)return false}
if(k.endAt){var b=Date.parse(k.endAt);if(isFinite(b)&&t>b)return false}
if(k.days&&k.days.length&&k.days.indexOf(now.getDay())<0)return false;
return true});
var pr=function(x){return (x.promotion&&x.promotion.priority)||0};
var f=v.map(function(x,i){return [x,i]}).sort(function(a,b){return pr(b[0])-pr(a[0])||a[1]-b[1]}).map(function(e){return e[0]})[0];
if(!f)return;
var ok=new RegExp(${JSON.stringify(SAFE_IMAGE)});
var m=f.promotion&&f.promotion.mobileImageUrl;
var u=(window.matchMedia&&window.matchMedia('(max-width: 640px)').matches&&typeof m==='string'&&ok.test(m))?m:f.imageUrl;
if(typeof u!=='string'||!ok.test(u))return;
var l=document.createElement('link');l.rel='preload';l.as='image';l.href=u;l.setAttribute('fetchpriority','high');
document.head.appendChild(l);
}catch(e){}});
}catch(e){}})();`;

/** Hands the head-started request to the app once; later loads fetch normally. */
export function takeEarlyConfig(): Promise<unknown> | null {
  if (typeof window === "undefined") return null;
  const holder = window as unknown as Record<string, unknown>;
  const pending = holder[EARLY_CONFIG_KEY];
  delete holder[EARLY_CONFIG_KEY];
  return pending instanceof Promise ? pending : null;
}
