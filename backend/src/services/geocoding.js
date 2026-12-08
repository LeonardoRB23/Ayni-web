// Explicit user searches only. Cache repeated queries and serialize external calls.
const cache=new Map();let pending=Promise.resolve(),lastRequest=0;
async function searchAddress(q,coordinates=null){
 if(q.length<3){const e=new Error('Escribe al menos tres caracteres.');e.status=400;throw e;}
 const key=coordinates?JSON.stringify(coordinates):q.toLocaleLowerCase();
 const task=async()=>{
  const cached=cache.get(key);if(cached&&cached.expires>Date.now())return cached.data;
  await new Promise(r=>setTimeout(r,Math.max(0,1100-(Date.now()-lastRequest))));lastRequest=Date.now();
  const url=new URL(coordinates ? (process.env.GEOCODER_REVERSE_URL || 'https://photon.komoot.io/reverse') : (process.env.GEOCODER_URL || 'https://photon.komoot.io/api/'));
  if(coordinates){url.searchParams.set('lat',coordinates.lat);url.searchParams.set('lon',coordinates.lon);}else{url.searchParams.set('q',q);url.searchParams.set('bbox','-81.4,-18.5,-68.6,0');}url.searchParams.set('limit','5');
  const response=await fetch(url,{signal:AbortSignal.timeout(10000),headers:{'User-Agent':'Ayni-web/1.0 (humanitarian site address search)'}});
  if(!response.ok)throw new Error('El buscador de direcciones no está disponible. Puedes ubicar el punto en el mapa.');
  const body=await response.json();
  const data=(body.features||[]).map(f=>({nombre:[...new Set([f.properties.name,[f.properties.street,f.properties.housenumber].filter(Boolean).join(' '),f.properties.city,f.properties.district,f.properties.state,f.properties.country].filter(Boolean))].join(', '),longitud:f.geometry.coordinates[0],latitud:f.geometry.coordinates[1]})).filter(r=>Number.isFinite(r.latitud)&&Number.isFinite(r.longitud));
  if(cache.size>=200)cache.delete(cache.keys().next().value);cache.set(key,{data,expires:Date.now()+86400000});return data;
 };
 const result=pending.then(task);pending=result.catch(()=>{});return result;
}
module.exports={searchAddress};
