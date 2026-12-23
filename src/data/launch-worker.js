// Hosted launch: decode the real global pack off the rendering thread while
// the main engine downloads and parses. The standalone loader stays intact.
import {inflate,readPack} from './pack.js';
import {decodeLaunchWorld} from './world-launch.js';
self.onmessage=async ({data:url})=>{
 try{
  const response=await fetch(url,{priority:'high'});
  if(!response.ok)throw Error('World download '+response.status);
  const world=decodeLaunchWorld(readPack(await inflate(new Uint8Array(await response.arrayBuffer()))));
  const transfer=[...new Set(Object.values(world.arrays).map(a=>a.buffer))];
  self.postMessage({world},transfer);
 }catch(error){self.postMessage({error:String(error.message??error)});}
};
