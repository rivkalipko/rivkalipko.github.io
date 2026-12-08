const WIKI='https://en.wikipedia.org/w/api.php';
const imageURL=value=>{try{const u=new URL(value);return u.protocol==='https:'&&['upload.wikimedia.org','thumb.wikimedia.org'].includes(u.hostname)?u.href:null;}catch{return null;}};
const httpsURL=value=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:null;}catch{return null;}};
const plain=value=>new DOMParser().parseFromString(value||'','text/html').body.textContent.trim();
async function wiki(params,signal){
 const query=new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',...params});
 const request=new AbortController(),abort=()=>request.abort();let timedOut=false;
 const timer=setTimeout(()=>{timedOut=true;request.abort();},12000);
 signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)request.abort();
 try{
  const response=await fetch(`${WIKI}?${query}`,{signal:request.signal,credentials:'omit'});
  if(!response.ok)throw new Error('City photos are unavailable right now. Please try again.');
  const data=await response.json();if(data.error)throw new Error('City search is unavailable right now. Please try again.');return data.query?.pages||[];
 }catch(error){if(timedOut)throw new Error('City search took too long. Check your connection and retry.');throw error;}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
export async function searchCities(query,signal){
 const name=query.trim();if(name.length<2)throw new Error('Enter at least two letters of a city name.');
 const pages=await wiki({generator:'search',gsrsearch:name,gsrnamespace:'0',gsrlimit:'10',prop:'pageimages|coordinates|description',piprop:'thumbnail|name',pithumbsize:'1600',pilicense:'free'},signal);
 return pages.filter(p=>p.coordinates?.length&&p.pageimage&&imageURL(p.thumbnail?.source)&&/city|capital|town|municipality|commune|village|metropolis|settlement|borough/i.test(p.description||''))
  .sort((a,b)=>(a.index??99)-(b.index??99)).slice(0,5)
  .map(p=>({title:p.title,description:p.description,image:imageURL(p.thumbnail.source),filename:p.pageimage,coordinates:p.coordinates[0]}));
}
export async function cityPhotoDetails(city,signal){
 const pages=await wiki({titles:`File:${city.filename}`,prop:'imageinfo',iiprop:'url|extmetadata',iiextmetadatafilter:'Artist|LicenseShortName|LicenseUrl|UsageTerms'},signal);
 const info=pages[0]?.imageinfo?.[0],metadata=info?.extmetadata;
 const source=httpsURL(info?.descriptionurl),license=plain(metadata?.LicenseShortName?.value||metadata?.UsageTerms?.value);
 if(!source||!license)throw new Error('This photo has no available reuse details. Please choose another city result.');
 const licenseURL=(metadata?.LicenseUrl?.value||'').replace(/^http:\/\/creativecommons\.org\//,'https://creativecommons.org/');
 return {...city,source,artist:plain(metadata?.Artist?.value)||'Wikimedia Commons contributor',license,licenseURL:httpsURL(licenseURL)};
}
function preload(url,signal){
 return new Promise((resolve,reject)=>{
  const image=new Image(),abort=()=>{image.src='';done(new DOMException('Cancelled','AbortError'));};
  const timer=setTimeout(()=>done(new Error('The city photo took too long to load. Please retry.')),15000);
  const done=error=>{clearTimeout(timer);signal.removeEventListener('abort',abort);image.onload=image.onerror=null;error?reject(error):resolve(image);};
  image.onload=()=>done();image.onerror=()=>done(new Error('The city photo could not load. Please choose another result.'));
  signal.addEventListener('abort',abort,{once:true});if(signal.aborted){abort();return;}image.src=url;
 });
}
export function initCityPicker({apply,beforeChange}){
 const $=id=>document.getElementById(id);let request=0,controller;
 const message=text=>{$('city-status').textContent=text;};
 const begin=()=>{controller?.abort();controller=new AbortController();return {id:++request,signal:controller.signal};};
 const showCredit=photo=>{
  const root=$('city-credit');root.replaceChildren();
  const source=document.createElement('a');source.href=photo.source;source.target='_blank';source.rel='noopener noreferrer';source.textContent='Photo source';root.append(source);
  root.append(document.createTextNode(` · ${photo.artist} · `));
  if(photo.licenseURL){const license=document.createElement('a');license.href=photo.licenseURL;license.target='_blank';license.rel='noopener noreferrer';license.textContent=photo.license;root.append(license);}else root.append(document.createTextNode(photo.license));
  root.hidden=false;
 };
 const choose=async city=>{
  const {id,signal}=begin();beforeChange();const theme=apply(city);$('world-city').textContent=city.title.toUpperCase();$('city-reset').hidden=false;message(`${city.title}-inspired scenery ready. Loading a reference photo…`);
  try{
   const photo=await cityPhotoDetails(city,signal);await preload(photo.image,signal);if(id!==request)return;
   const backdrop=$('city-backdrop');backdrop.src=photo.image;backdrop.alt=`${photo.title} city photograph`;backdrop.hidden=false;
   $('world-city').textContent=photo.title.toUpperCase();showCredit(photo);$('city-reset').hidden=false;
   message(`${photo.title}-inspired ${theme?.style||'city'} streets ready. Procedural scenery, not a street map.`);
  }catch(error){if(id===request&&error.name!=='AbortError')message(`${city.title}-inspired scenery is ready. Reference photo unavailable.`);}
 };
 $('city-form').addEventListener('submit',async event=>{
  event.preventDefault();const name=$('city-input').value.trim();if(name.length<2){message('Enter at least two letters of a city name.');return;}
  const {id,signal}=begin();beforeChange();apply({title:name});$('world-city').textContent=name.toUpperCase();$('city-reset').hidden=false;$('city-backdrop').hidden=true;$('city-credit').hidden=true;message('Scenery ready. Finding your city’s regional details…');$('city-results').replaceChildren();
  try{
   const cities=await searchCities(name,signal);if(id!==request)return;
   if(!cities.length){message('Using an inspired regional scene. Add a country to find a more specific city match.');return;}
   for(const city of cities){const button=document.createElement('button');button.type='button';button.className='city-result';button.textContent=city.title;const detail=document.createElement('small');detail.textContent=city.description;button.append(detail);button.onclick=()=>choose(city);$('city-results').append(button);}
   if(cities.length===1)await choose(cities[0]);else message('Choose your city below.');
  }catch(error){if(id===request&&error.name!=='AbortError')message(error.message);}
 });
 $('city-reset').onclick=()=>{begin();beforeChange();apply(false);$('city-backdrop').hidden=true;$('city-backdrop').removeAttribute('src');$('city-backdrop').alt='';$('world-city').textContent='METRO CITY';$('city-credit').hidden=true;$('city-reset').hidden=true;$('city-results').replaceChildren();message('Metro City streets restored.');};
 for(const name of ['Tokyo','Paris','New York','Rio de Janeiro']){const button=document.createElement('button');button.type='button';button.className='small-button';button.textContent=name;button.onclick=()=>{begin();beforeChange();$('city-input').value=name;apply({title:name});$('world-city').textContent=name.toUpperCase();$('city-reset').hidden=false;$('city-backdrop').hidden=true;$('city-credit').hidden=true;message(`${name}-inspired streets ready. Search for a city photo and regional details.`);};$('city-presets').append(button);}
 window.addEventListener('pagehide',()=>controller?.abort(),{once:true});
}
