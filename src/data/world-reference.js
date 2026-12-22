// Static sampled audit, not live surveillance or a promise of exact scenery.
// Candidate reference metadata is from Wikipedia article/Commons records;
// the game loads no third-party photo until the player explicitly asks.
import audit from './world-reference-index.json' with {type:'json'};
const norm=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
export const worldReferenceAudit=audit;
export const worldReferenceSummary=Object.freeze({
 total:audit.rows.length, renders:audit.rows.filter(x=>x.rendered).length,
 photos:audit.rows.filter(x=>x.photo).length, reviewed:audit.rows.filter(x=>x.photo?.reviewed).length,
 roads:audit.rows.filter(x=>x.roads>0).length, buildings:audit.rows.filter(x=>x.buildings>0).length,
 corrected:audit.rows.filter(x=>x.corrected).length,
});
export function worldReferenceFor(id){return audit.rows.find(x=>x.id===id)??null;}
export function worldReferenceSearch(raw,limit=30){
 const q=norm(raw).trim();return audit.rows.filter(x=>!q||norm(x.country+' '+x.sample).includes(q)).slice(0,Math.max(1,Math.min(241,limit)));
}
export function referenceURL(raw,kind){
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const h=u.hostname;
  if(kind==='thumb'&&['thumb.wikimedia.org','upload.wikimedia.org'].includes(h))return u.href;
  if(kind==='file'&&h==='commons.wikimedia.org'&&u.pathname.startsWith('/wiki/'))return u.href;
  if(kind==='article'&&h==='en.wikipedia.org'&&u.pathname.startsWith('/wiki/'))return u.href;
  if(kind==='license'&&['creativecommons.org','www.creativecommons.org','commons.wikimedia.org','artlibre.org'].includes(h))return u.href;
 }catch{}
 return null;
}
