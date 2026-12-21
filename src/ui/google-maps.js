// Official Google Maps URLs and opt-in, display-only Maps Embed API.
// Nothing here downloads map tiles, resolves Google data, or modifies the game world.
const google='https://www.google.com';
const modes=new Set(['map','satellite','street','directions']);

export function coordinateText(point){
  const lat=point?.lat,lon=point?.lon;
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null;
  const round=n=>Number(n.toFixed(6));
  return round(lat)+','+round(lon);
}

export function mapsURL(mode,target,origin){
  if(!modes.has(mode))return null;
  const p=coordinateText(target);
  if(!p)return null;
  let path,data;
  if(mode==='directions'){
    const start=coordinateText(origin);
    if(!start||start===p)return null;
    path='/maps/dir/';data={origin:start,destination:p,travelmode:'driving'};
  }else if(mode==='satellite'){
    path='/maps/@';data={map_action:'map',center:p,zoom:'16',basemap:'satellite'};
  }else if(mode==='street'){
    path='/maps/@';data={map_action:'pano',viewpoint:p};
  }else{
    path='/maps/search/';data={query:p};
  }
  const url=new URL(path,google);
  url.search=new URLSearchParams({api:'1',...data});
  return url.href;
}

export function validEmbedKey(key){
  return typeof key==='string'&&/^[a-zA-Z0-9_-]{25,100}$/.test(key.trim());
}
export function embedMapsURL(mode,target,key){
  const p=coordinateText(target);
  if(!p||!validEmbedKey(key)||!modes.has(mode)||mode==='directions')return null;
  const street=mode==='street';
  const url=new URL('/maps/embed/v1/'+(street?'streetview':'view'),google);
  const data=street?{location:p}:{center:p,zoom:'16',maptype:mode==='satellite'?'satellite':'roadmap'};
  url.search=new URLSearchParams({key:key.trim(),...data});
  return url.href;
}
