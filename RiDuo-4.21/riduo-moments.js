;(function(root){
'use strict'
const byDate=(a,b)=>b.date.localeCompare(a.date)||String(b.createdAt||'').localeCompare(String(a.createdAt||''))
const el=(tag,value,cls)=>{const n=document.createElement(tag);if(value)n.textContent=value;if(cls)n.className=cls;return n}
function countdown(milliseconds){
 let s=Math.max(0,Math.ceil(milliseconds/1000))
 const d=Math.floor(s/86400), h=Math.floor(s%86400/3600), m=Math.floor(s%3600/60)
 return (d?d+' 天 ':'')+String(h).padStart(2,'0')+' : '+String(m).padStart(2,'0')+' : '+String(s%60).padStart(2,'0')
}
const B=typeof module==='object'?require('./riduo-birthdays.js'):root.RiduoBirthdays
function historyRows(rows,today,anchor,member,mode='solar'){
 const lunar=member?(member.birthdayMode==='lunar'||!member.birthday&&member.lunarBirthday):mode==='lunar'
 const birthday=member&&(lunar?member.lunarBirthday:member.birthday)
 const target=lunar?(member?B.parts(birthday):B.lunarFromSolar(anchor)):B.parts(birthday||anchor)
 if(!target)return []
 return rows.filter(row=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||row.date>today)return false
  if(member&&!birthday)return false
  const p=lunar?B.lunarFromSolar(row.date):B.parts(row.date)
  if(!p||p.m!==target.m||p.d!==target.d)return false
  if(member){if(target.y&&p.y<target.y)return false}
  else if(p.y>=target.y)return false
  return !lunar||p.leap===(member?!!member.lunarLeap:!!target.leap)
 }).sort(byDate)
}
function groupByYear(rows){
 const years=new Map()
 for(const row of rows){
  const year=row.date.slice(0,4)
  if(!years.has(year))years.set(year,[])
  years.get(year).push(row)
 }
 return [...years.entries()].sort(([a],[b])=>b.localeCompare(a))
}
const cleanKeyword=s=>String(s??'').normalize('NFKC').trim().toLowerCase()
function searchHistory(rows,today,{month,day,keyword}={}){
 const m=Number(month),n=Number(day),hasDate=m>=1&&m<=12&&n>=1&&n<=B.solarDays(m,2000)
 const words=cleanKeyword(keyword).split(/\s+/).filter(Boolean)
 if((month||day)&&!hasDate||!hasDate&&!words.length)return []
 const pad=v=>String(v).padStart(2,'0')
 const datePart=hasDate?pad(m)+'-'+pad(n):''
 return rows.filter(r=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||r.date>today)return false
  if(hasDate&&(r.date.slice(5)!==datePart))return false
  if(!words.length)return true
  const haystack=cleanKeyword([r.title,r.summary,r.body,r.name,...(r.tags||[]),...(r.comments||[]).flatMap(n=>[n.name,n.text])].join(' '))
  return words.every(word=>haystack.includes(word))
 }).sort(byDate)
}
function openHistory({rows,today,render}){
 const d=el('dialog',null,'moments-history'),head=el('header',null,'dialog-head')
 const close=el('button','关闭','quiet');close.type='button';close.onclick=()=>d.close()
 const title=el('h2','那年今日');title.id='historyTitle';d.setAttribute('aria-labelledby',title.id)
 head.append(title,close)
 const picker=el('form',null,'history-picker'),results=el('section',null,'history-results')
 const dateLabel=el('fieldset',null,'birthday-picker history-date-picker')
 const month=el('select'),date=el('select')
 month.setAttribute('aria-label','回看月份');date.setAttribute('aria-label','回看日期')
 const options=(count,suffix,empty)=>[new Option(empty,''),...Array.from({length:count},(_,i)=>new Option((i+1)+suffix,String(i+1)))]
 month.replaceChildren(...options(12,'月','不选月份'))
 function setDays(){
  const prior=date.value
  date.disabled=!month.value
  date.replaceChildren(...options(month.value?B.solarDays(Number(month.value),2000):0,'日','请选择日'))
  if([...date.options].some(o=>o.value===prior))date.value=prior
 }
 month.onchange=setDays;setDays()
 const selectors=el('div',null,'history-date-selects');selectors.append(month,date)
 dateLabel.append(el('legend','日期（可选）'),selectors)
 const keyLabel=el('label','关键词（可选）','history-keywords'),key=el('input')
 key.type='search';key.maxLength=100;key.placeholder='例如：奶奶生日';keyLabel.append(key)
 const search=el('button','查找','primary');search.type='submit'
 const clear=el('button','清空','quiet');clear.type='reset'
 const actions=el('div',null,'history-find-actions');actions.append(search,clear)
 const summary=el('div',null,'history-summary');summary.setAttribute('role','status')
 const stop=()=>results.querySelectorAll('video,audio').forEach(x=>x.pause())
 function empty(primary,secondary){
  const block=el('div',null,'history-empty')
  block.append(el('p',primary),el('p',secondary,'muted'));results.append(block)
 }
 function draw(focusDay=false){
  stop();summary.replaceChildren();results.replaceChildren()
  const m=month.value,n=date.value,keyword=key.value.trim()
  if(m&&!n){summary.textContent='请再选具体是哪一天。';if(focusDay)date.focus();return}
  if(!m&&!keyword){empty('想找哪段回忆？','可只选日期、只写关键词，也可以两个条件一起用。');return}
  const matched=searchHistory(rows,today,{month:m,day:n,keyword})
  const label=[m?m+'月'+n+'日的记录':'',keyword?'「'+keyword+'」':''].filter(Boolean).join(' · ')
  summary.replaceChildren(el('strong',label),el('span','共 '+matched.length+' 条'))
  if(!matched.length){empty('没有找到相符的记录。','试试换个日期，或用更短的关键词。');return}
  for(const [year,entries] of groupByYear(matched)){
   const group=el('section',null,'history-year')
   group.append(el('h3',year+'年'))
   for(const r of entries){
    const item=el('article',null,'entry history-item'),p=B.parts(r.date)
    item.append(el('p',(p?p.m+'月'+p.d+'日 · ':'')+(r.name||'家人'),'history-date'))
    render(r,item)
    for(const n of r.comments||[])if(n.text)item.append(el('p',(n.name||'家人')+'：'+n.text,'history-note'))
    group.append(item)
   }
   results.append(group)
  }
 }
 month.onchange=()=>{setDays();draw()}
 date.onchange=()=>draw()
 picker.onsubmit=e=>{e.preventDefault();draw(true)}
 picker.onreset=e=>{e.preventDefault();month.value='';key.value='';setDays();draw()}
 d.addEventListener('close',()=>{stop();d.remove()})
 picker.append(dateLabel,keyLabel,actions)
 d.append(head,picker,summary,results);document.body.append(d);draw();d.showModal()
}
root.RiduoMoments={countdown,historyRows,openHistory}
if(typeof module==='object')module.exports={countdown,historyRows,groupByYear,searchHistory}
})(typeof window==='object'?window:globalThis)
