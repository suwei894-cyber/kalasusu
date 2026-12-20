;(function(){
'use strict'
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
function open({records=[],resolveMedia=()=>'',subject='家族印记馆'}={}){
 if(document.querySelector('.rid-yearbook[open]'))return
 const all=records.filter(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date)).sort((a,b)=>a.date.localeCompare(b.date))
 const d=el('dialog',null,'rid-yearbook'),wrap=el('div',null,'yb-panel'),h=el('header',null,'yb-header'),tools=el('div',null,'yb-controls'),book=el('article',null,'yb-book')
 const y=el('select'),m=el('select'),print=el('button','打印或存为 PDF','quiet'),close=el('button','关闭','quiet')
 d.setAttribute('aria-label','家族年册');const field=(s,input)=>{const l=el('label',s);l.append(input);return l}
 h.append(el('h2','家族年册'),close);close.onclick=()=>d.close()
 for(const v of [...new Set([String(new Date().getFullYear()),...all.map(r=>r.date.slice(0,4))])].sort().reverse())y.append(new Option(v+' 年',v))
 if(all.length)y.value=all.at(-1).date.slice(0,4)
 m.append(new Option('全年',''));for(let i=1;i<=12;i++)m.append(new Option(i+' 月',String(i).padStart(2,'0')))
 print.onclick=()=>window.print();tools.append(field('年份',y),field('月份',m),print)
 const stop=()=>book.querySelectorAll('audio,video').forEach(v=>v.pause())
 function draw(){
  const rows=all.filter(r=>r.date.startsWith(y.value+(m.value?'-'+m.value:'')))
  stop();book.replaceChildren(el('p',subject,'yb-brand'),el('h3',y.value+' 年'+(m.value?' '+Number(m.value)+' 月':'')+'家族年册'));print.disabled=!rows.length
  if(!rows.length){book.append(el('p','这段时间还没有家族记录。'));return}
  book.append(el('p','共收录 '+rows.length+' 条记录，按发生日期排列。'));let month=''
  for(const r of rows){
   const cur=r.date.slice(0,7);if(cur!==month){book.append(el('h4',Number(cur.slice(5))+' 月','yb-month'));month=cur}
   const c=el('section',null,'yb-entry'),t=el('time',r.date),media=el('div',null,'yb-media')
   t.dateTime=r.date;c.append(t,el('h5',r.title||'未命名记录'))
   if(r.summary)c.append(el('p',r.summary,'yb-summary'))
   if(r.type==='text'&&r.body)c.append(el('p',r.body,'yb-body'))
   for(const z of r.comments||[])if(z.text)c.append(el('p',(z.name||'家人')+'：'+z.text,'yb-memory'))
   if(['video','photo','audio'].includes(r.type))for(const ref of r.media||[]){
    const src=ref?.url||resolveMedia(ref?.key||ref);if(!src)continue
    const v=el(r.type==='photo'?'img':r.type);v.src=src
    if(r.type==='photo')v.alt=r.title||'家族照片'
    else {v.controls=true;v.playsInline=true;v.preload='none';v.onplay=()=>book.querySelectorAll('audio,video').forEach(u=>{if(u!==v)u.pause()})}
    media.append(v)
   }
   if(r.type==='reference'){const ref=window.RiduoReferences.card(r.referenceUrl);if(ref){ref.classList.add('yb-reference');media.append(ref)}}
   if(media.childNodes.length)c.append(media)
   if(['video','audio','reference'].includes(r.type))c.append(el('p','音视频可在电子版查看。','yb-print-media'))
   book.append(c)
  }
 }
 y.onchange=m.onchange=draw;d.addEventListener('close',()=>{stop();d.remove()})
 const bar=el('div',null,'yb-chrome');bar.append(h,tools)
 wrap.append(bar,el('p','电子版可播放音视频。印刷版保留文字和照片。本地整理，尚未接入 AI，不上传家族内容。','yb-note'),book)
 d.append(wrap);document.body.append(d);draw();d.showModal()
}
window.RiduoYearbook={open}
})();
