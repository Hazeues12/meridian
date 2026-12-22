// Preserve Natural Earth's quantized topology exactly while keeping the
// single-file build small. Delta coordinates stay integers; no simplification.
export const compactRegionTopology={
 name:'compact-region-topology',
 setup(build){
  build.onLoad({filter:/world-atlas\/countries-50m\.json$/},async ({path})=>{
   const {readFile}=await import('node:fs/promises');
   const source=JSON.parse(await readFile(path,'utf8'));
   const bytes=[];
   const put=n=>{while(n>=128){bytes.push((n&127)|128);n>>>=7;}bytes.push(n);};
   const signed=n=>put(n<0?-2*n-1:2*n);
   for(const arc of source.arcs){
    put(arc.length);
    for(const [x,y] of arc){signed(x);signed(y);}
   }
   const countries=source.objects.countries.geometries.map(({type,id,arcs,properties:{name}})=>({type,id,arcs,properties:{name}}));
   const packed=Buffer.from(bytes).toString('base64');
   return {loader:'js',contents:`
    const packed=atob(${JSON.stringify(packed)});
    let i=0;
    function get(){let a=0,v,s=0;do{v=packed.charCodeAt(i++);a|=(v&127)<<s;s+=7;}while(v&128);return a;}
    const signed=()=>{const a=get();return a&1?-(a+1)/2:a/2;};
    const arcs=Array.from({length:${source.arcs.length}},()=>Array.from({length:get()},()=>[signed(),signed()]));
    export default {type:'Topology',transform:${JSON.stringify(source.transform)},arcs,
    objects:{countries:{type:'GeometryCollection',geometries:${JSON.stringify(countries)}}}};
   `};
  });
 }
};
