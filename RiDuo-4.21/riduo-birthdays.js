(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RiduoBirthdays=api;})(globalThis,function(){
'use strict';
const pad=n=>String(n).padStart(2,'0');
const leap=y=>y%4===0&&(y%100!==0||y%400===0);
const maxDays=(m,y)=>[0,31,leap(y)?29:28,31,30,31,30,31,31,30,31,30,31][m]||0;
const iso=(y,m,d)=>String(y).padStart(4,'0')+'-'+pad(m)+'-'+pad(d);
const localToday=(now=new Date())=>iso(now.getFullYear(),now.getMonth()+1,now.getDate());
const fields=value=>{const hit=/^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(String(value||''));if(!hit)return null;const y=hit[1]?+hit[1]:null,m=+hit[2],d=+hit[3];if(y===0||d<1||d>maxDays(m,y??2000))return null;return {y,m,d};};
const ordinal=(y,m,d)=>{const dt=new Date(0);dt.setUTCFullYear(y,m-1,d);return dt.getTime()/86400000;};
function occurrence(birthday,year){const b=fields(birthday);if(!b||!Number.isInteger(year)||year<1||year>9999||(b.y!==null&&year<b.y))return null;return iso(year,b.m,Math.min(b.d,maxDays(b.m,year)));}
function reminders(members=[],posts=[],today=localToday()){
if(today instanceof Date)today=localToday(today);
const now=fields(today);if(!now||now.y===null)return [];
const key=(id,date)=>JSON.stringify([String(id),date]);
const recorded=new Set(posts.filter(p=>p&&p.birthdayMemberId!=null&&p.birthdayDate).map(p=>key(p.birthdayMemberId,p.birthdayDate)));
const result=[],emitted=new Set(),todayDay=ordinal(now.y,now.m,now.d);
for(const member of members){
if(!member||member.id==null||!member.birthday)continue;
for(const year of [now.y,now.y+1]){
const date=occurrence(member.birthday,year);if(!date)continue;
const entryKey=key(member.id,date);if(recorded.has(entryKey)||emitted.has(entryKey))continue;
const b=fields(date),daysUntil=ordinal(b.y,b.m,b.d)-todayDay;
if(daysUntil>7||(daysUntil<0&&year!==now.y))continue;
emitted.add(entryKey);result.push({memberId:member.id,name:member.name||'',date,daysUntil,status:daysUntil<0?'overdue':daysUntil===0?'today':'upcoming'});
}}
return result.sort((a,b)=>Number(a.daysUntil<0)-Number(b.daysUntil<0)||(a.daysUntil<0?b.daysUntil-a.daysUntil:a.daysUntil-b.daysUntil));
}
function parts(value){
 const hit=/^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(String(value||''))
 if(!hit)return null
 const y=hit[1]?+hit[1]:null,m=+hit[2],d=+hit[3]
 return y!==0&&m>=1&&m<=12&&d>=1&&d<=31?{y,m,d}:null
}
const lunarYears=new Map()
let chinese
function lunarFromSolar(date){
 const p=fields(date);if(!p?.y)return null
 try{
  chinese??=new Intl.DateTimeFormat('en-u-ca-chinese',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'})
  const values=Object.fromEntries(chinese.formatToParts(new Date(ordinal(p.y,p.m,p.d)*86400000)).map(q=>[q.type,q.value]))
  return {y:Number(values.relatedYear),m:parseInt(values.month,10),d:Number(values.day),leap:/bis/i.test(values.month)}
 }catch{return null}
}
function lunarDays(y,m,leapMonth=false){
 if(y<1||y>9998)return 0
 if(!lunarYears.has(y)){
  const months=new Map(),start=ordinal(y,1,1),end=ordinal(y+1,3,1)
  for(let day=start;day<end;day++){
   const date=new Date(day*86400000).toISOString().slice(0,10),p=lunarFromSolar(date)
   if(!p?.y)return 0
   if(p.y!==y)continue
   const key=p.m+(p.leap?'l':'')
   if(!months.has(key))months.set(key,[])
   months.get(key)[p.d-1]=date
  }
  lunarYears.set(y,months)
 }
 return lunarYears.get(y).get(m+(leapMonth?'l':''))?.length||0
}
function solarFromLunar(y,m,d,isLeap=false){
 if(!Number.isInteger(d)||d<1||d>lunarDays(y,m,isLeap))return ''
 return lunarYears.get(y).get(m+(isLeap?'l':''))[d-1]||''
}
function calendarChoices(maximum,mode,values){
 const lunar=mode==='lunar',max=lunar?lunarFromSolar(maximum):fields(maximum)
 if(!max?.y)return null
 const rawYear=Number(values[0])||max.y, first=Math.max(1,Math.min(1900,rawYear,max.y)),y=Math.min(max.y,Math.max(first,rawYear))
 const parseMonth=t=>[parseInt(t,10),String(t).endsWith('l')]
 const months=[]
 for(let n=1;n<=(y===max.y?max.m:12);n++){
  if(!lunar||lunarDays(y,n))months.push(String(n))
  if(lunar&&(y<max.y||n<max.m||max.leap)&&lunarDays(y,n,true))months.push(n+'l')
 }
 if(!months.length)return null
 const attempted=String(values[1]),[tryMonth]=parseMonth(attempted),m=months.includes(attempted)?attempted:months.includes(String(tryMonth))?String(tryMonth):months.at(-1)
 const [month,isLeap]=parseMonth(m), maxD=y===max.y&&month===max.m&&isLeap===!!max.leap?max.d:lunar?lunarDays(y,month,isLeap):maxDays(month,y)
 const d=Math.max(1,Math.min(maxD,Number(values[2])||maxD))
 return {first,last:max.y,months,maxD,y,m,d,solar:lunar?solarFromLunar(y,month,d,isLeap):iso(y,month,d)}
}
function calendarPicker({selects,calendar,value,maximum,onChange}){
 const [year,month,date]=selects
 function update(requested){
  const mode=calendar?.value||'solar'
  const next=calendarChoices(maximum(),mode,requested)
  if(!next)return
  const fill=(el,opts,value)=>{
   el.replaceChildren(...opts.map(([id,label])=>new Option(label,id)));el.value=value
  }
  if(year.firstElementChild?.value!==String(next.last)||year.lastElementChild?.value!==String(next.first)){
   fill(year,Array.from({length:next.last-next.first+1},(_,i)=>[next.last-i,(next.last-i)+'年']),next.y)
  }else year.value=next.y
  fill(month,next.months.map(m=>[m,(m.endsWith('l')?'闰':'')+parseInt(m,10)+'月']),next.m)
  fill(date,Array.from({length:next.maxD},(_,i)=>[i+1,(i+1)+'日']),next.d)
  value.value=next.solar
 }
 function sync(){
  const p=(calendar?.value==='lunar'?lunarFromSolar:fields)(value.value)||fields(maximum())
  if(p)update([p.y,p.m+(p.leap?'l':''),p.d])
 }
 calendar?.addEventListener('change',()=>{sync();onChange()})
 for(const select of selects)select.addEventListener('change',()=>{update(selects.map(el=>el.value));onChange()})
 return sync
}
function validBirthday(value,isLunar=false,isLeap=false){
 const p=parts(value);if(!p)return false
 return p.d<=(isLunar?(p.y?lunarDays(p.y,p.m,isLeap):30):maxDays(p.m,p.y??2000))
}
function inBirthdayMonth(birthday,options={},date=new Date()){
 const match=parts(birthday);
 if(!match)return false;
 if(!options.lunar)return date.getMonth()+1===match.m;
 try{
  const field=new Intl.DateTimeFormat('en-u-ca-chinese',{month:'numeric'}).formatToParts(date).find(x=>x.type==='month')?.value||'';
  return +field.match(/^\d+/)?.[0]===match.m&&/bis/i.test(field)===!!options.leap;
 }catch{return false}
}
return {localToday,occurrence,reminders,inBirthdayMonth,parts,lunarDays,lunarFromSolar,solarFromLunar,calendarChoices,calendarPicker,solarDays:maxDays,validBirthday};
});
