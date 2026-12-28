// Modeled lifestyle variation: synthetic people, not tracked real individuals.
// Country weekend defaults are game approximations, not legal labor calendars.
const CITY_WEEKEND=new Set([682,634,512,400,48,414,818,368,376]);
const CONTINUOUS=new Set(['hospital','police','fire','hotel','convenience','fuel']);
const SERVICE=new Set(['restaurant','cafe','fastfood','bakery','bar','grocery','clothes','shop','cinema','gym','theatre']);
const H=n=>{n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return((n^(n>>>16))>>>0)/4294967296;};
export function localCivilDay(utcMs,offset){return Math.floor((utcMs+offset*3600e3)/864e5);}
export function dutyDay(p,day,country){
 if(!Number.isInteger(day))return true;
 const weekday=((day+4)%7+7)%7; // epoch Thursday
 const weekend=CITY_WEEKEND.has(Number(country))?(weekday===5||weekday===6):(weekday===0||weekday===6);
 if(!p.job)return false;
 if(p.type==='child')return !weekend;
 const cat=p.job.cat;
 if(CONTINUOUS.has(cat)||SERVICE.has(cat)){
   const off=Math.floor(H(p.s+201)*7),second=(off+1)%7;
   return weekday!==off&&weekday!==second;
 }
 return !weekend;
}
