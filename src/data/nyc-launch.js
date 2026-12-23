// One exact tile from the existing NYC bake, plus its original elevation
// field. No alternate buildings, invented heights or changed save IDs.
import {lon2tx,lat2ty} from '../core/tiles.js';
export const NYC_LAUNCH={x:4824,y:6157,z:14};
export const inNycLaunch=(lat,lon)=>lon2tx(lon,14)===NYC_LAUNCH.x&&lat2ty(lat,14)===NYC_LAUNCH.y;

export function makeNycLaunch(pack,baked){
 const {x,y}=NYC_LAUNCH;
 if(!baked.full(x,y))throw Error('NYC launch tile not fully baked');
 const {arrays,...tile}=baked.get(x,y,pack.header.origin);
 const {bbox,origin,elev}=pack.header;
 return {header:{tile,bbox,origin,elev},arrays:{...arrays,nycElev:pack.arrays.elev}};
}
export function decodeNycLaunch(pack){
 const {tile,bbox,origin,elev}=pack.header,{nycElev,...arrays}=pack.arrays;
 if(!tile?.baked||!nycElev||nycElev.length!==elev.w*elev.h)throw Error('Invalid NYC launch pack');
 return {tile:{...tile,arrays},header:{bbox,origin,elev},elev:nycElev};
}
