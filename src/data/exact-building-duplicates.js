function closedRingKey(ring){
 const vertices=ring.map(p=>`${p[0]},${p[1]}`);
 if(vertices.length>1&&vertices.at(-1)===vertices[0])vertices.pop();
 let low=vertices[0],best=null;
 for(const p of vertices)if(p<low)low=p;
 for(let at=0;at<vertices.length;at++)if(vertices[at]===low){
   const n=vertices.length;
   for(const dir of [1,-1]){
     let a=[];for(let k=0;k<n;k++)a.push(vertices[(at+dir*k+n)%n]);
     const s=a.join(';');if(best===null||s<best)best=s;
   }
 }
 return best??'';
}
export function exactPolygonKey(poly){
 if(!Array.isArray(poly)||!poly.length||poly[0].length<4)return null;
 const outer=closedRingKey(poly[0]),holes=poly.slice(1).map(closedRingKey).sort();
 return outer+'|'+holes.join('|');
}
export function uniqueSourcePolygons(polys,onDuplicate=()=>{}){
 if(polys.length<=1)return polys;
 const seen=new Set(),out=[];
 for(const p of polys){const key=exactPolygonKey(p);if(key!==null&&seen.has(key)){onDuplicate();continue;}if(key!==null)seen.add(key);out.push(p);}
 return out;
}
export function destroyedTileSlots(tile,destroyed){
 if(!destroyed?.size)return [];
 const matched=new Set();for(const [key,old]of tile.keyAliases??[])if(destroyed.has(old))matched.add(key);
 const out=[];for(let k=0;k<tile.keys.length;k++)if(destroyed.has(tile.keys[k])||matched.has(tile.keys[k]))out.push(k);
 return out;
}
