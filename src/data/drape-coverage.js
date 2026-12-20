// A missing detailed tile can borrow a cached overview. Keep that overview
// clipped to the missing cell so it never overwrites adjacent detail or fills a known-empty tile.
const OVERVIEW = [12, 10, 6];
export async function drapeCoverage(zoom, want, exact, cached) {
  const parents = new Map();
  const getParent=(z,x,y)=>{
    const key=z+'/'+x+'/'+y;
    if(!parents.has(key)) parents.set(key,Promise.resolve().then(()=>cached(z,x,y)).catch(()=>null));
    return parents.get(key);
  };
  const result=await Promise.all(want.map(async ({x,y})=>{
    try {
      const vt=await exact(zoom,x,y);
      return { tile:vt ? {vt,z:zoom,x,y} : null, missing:false };
    } catch {
      for(const z of OVERVIEW) if(z<zoom){
        const scale=2**(zoom-z), a=Math.floor(x/scale), b=Math.floor(y/scale);
        const vt=await getParent(z,a,b);
        if(vt) return {tile:{vt,z,x:a,y:b,clip:{z:zoom,x,y}},missing:true};
      }
      return {tile:null,missing:true};
    }
  }));
  return {tiles:result.flatMap(r=>r.tile?[r.tile]:[]),missing:result.filter(r=>r.missing).length};
}
