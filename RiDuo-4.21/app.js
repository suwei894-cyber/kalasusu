;(function(){
'use strict'
const $=id=>document.getElementById(id)
const labels={all:'全部',photo:'照片',video:'视频',text:'文字',audio:'音频',reference:'视频链接'}
const FAMILY_QUOTA=1000000000, QUOTA_WARNING=.85
const iconPaths={all:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',text:'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6',photo:'M3 4h18v16H3z M3 17l5-5 4 4 3-3 6 6 M15 9h.01',video:'M3 5h18v14H3z M10 9l5 3-5 3z',audio:'M3 10v4 M7.5 7v10 M12 3v18 M16.5 7v10 M21 10v4',plus:'M12 5v14 M5 12h14',mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M6 10v1a6 6 0 0 0 12 0v-1 M12 17v4 M9 21h6',stop:'M7 7h10v10H7z',reference:'M10 13l4-4 M8 16l-2 2a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0 M16 8l2-2a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0'}
function icon(name){
 const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path')
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','ui-icon')
 path.setAttribute('d',iconPaths[name]);svg.append(path);return svg
}
const labelsRole={owner:'主号',member:'副号'}
const kindLimits={photo:[9,15],video:[3,100],audio:[1,50]}
const {capsuleSealed,capsuleView,validDate,localMemberFor,memoTimeLeft,MEMBER_NAME_MAX,currentBylines,TEXT_LIMITS,COLORS,familyTags,tagsFor,countChars,memoryNoteCount,MAX_MEMORY_NOTES}=window.riduoLogic
const mainFamily='a591e93b54644705bc4b026d7e006404'
const newId=()=>crypto.randomUUID().replace(/-/g,'')
const now=()=>new Date().toISOString()
const day=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')}
const seed=()=>{
 const people={
  owner:{_id:'owner',role:'owner',status:'active',family:mainFamily,name:'妈妈',requestedAt:'2026-01-01/owner'},
  member:{_id:'member',role:'member',status:'active',family:mainFamily,name:'哥哥',requestedAt:'2026-01-02/member'},

 }
 const rows=[
  ['photo','周末的光','傍晚去公园散步，停下来看看水面。','周末','owner','park.webp','2026-12-10'],
  ['text','晚饭时的一个小约定','今天商量好了，周末每人挑一道菜，轮流做给大家吃。','日常','member','','2026-12-09'],
  ['video','日落的一小段','天色慢慢暗下来的实拍示例。','周末','owner','sunset.mp4','2026-12-08'],
  ['audio','睡前的小旋律','一段轻柔的示例旋律，也可以录下家人的晚安。','声音','member','chime.mp3','2026-12-07']
 ]
 const records=Object.fromEntries(rows.map(([type,title,body,category,author,media,date],i)=>{
  const id='sample-'+i
  const summary=type==='text'?'饭桌上的周末计划。':body
  return [id,{summary,tags:[],_id:id,version:'example-'+i,type,title,body:type==='text'?body:'',category:'',date,createdAt:date,sort:date+'/'+id,author,name:people[author].name,family:mainFamily,media:media?[media]:[]}]
 }))
 return {people,families:{[mainFamily]:{_id:mainFamily,name:'我们的小家族',status:'active',owner:'owner',count:1}},records,blobs:{}}
}
let data=seed(), db=null, current='all', actor='owner', category='', search='', pendingRequest='', photoSet=[], photoIndex=0, cursor=null, items=[], selected=[], editing=null, account=null, state={}, mediaURLs=new Map(), staged=new Map(), feedRequest=0, saving=false, backfill=false, editorGeneration=0
const copy=obj=>obj===undefined?null:structuredClone(obj)
const put=(table,id,value)=>Object.defineProperty(data[table],id,{value:{...copy(value),_id:id},writable:true,configurable:true,enumerable:true})
const repo={
 get:async(table,id)=>Object.hasOwn(data[table],id)?copy(data[table][id]):null,
 set:async(table,id,row)=>{put(table,id,row)},
 update:async(table,id,patch)=>{put(table,id,{...data[table][id],...patch})},
 remove:async(table,id)=>{delete data[table][id]},
 list:async(table,filters,key,limit,after)=>Object.values(data[table]).filter(row=>Object.entries(filters).every(([k,v])=>k==='_tag'?tagsFor(row).includes(v):row[k]===v)&&(!after||row[key]<after)).sort((a,b)=>b[key].localeCompare(a[key])).slice(0,limit).map(copy),
 async transaction(fn){const previous=copy(data);try{return await fn(repo)}catch(e){data=previous;throw e}}
}
function node(tag,text,cls){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el}
function reflectCount(input,out,max,measure=value=>countChars(value.trim())){
 const n=measure(input.value),over=n>max
 out.textContent=n+' / '+max;out.classList.toggle('limit',over)
 input.toggleAttribute('data-over-limit',over)
 return over
}
function bindCount(input,out,max,measure){
 if(!out.id)out.id='length-'+newId()
 const described=input.getAttribute('aria-describedby')
 input.setAttribute('aria-describedby',described?described+' '+out.id:out.id)
 const sync=()=>reflectCount(input,out,max,measure)
 input.addEventListener('input',sync);sync();return sync
}
function btn(text,fn,cls='quiet'){const b=node('button',text,cls);b.type='button';b.addEventListener('click',fn);return b}
let toastTimer
function notice(text='',action){
 if(!text)return
 const box=$('notice');clearTimeout(toastTimer);box.hidden=false
 box.replaceChildren(node('span',text));if(action)box.append(btn('撤销',action,'quiet'))
 toastTimer=setTimeout(()=>{box.hidden=true;box.replaceChildren()},action?8000:4000)
}
let listingComplete=false, revision=null, kindBefore='text'
function requestToPromise(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
let connecting=null, storageReady=false, writes=Promise.resolve(), diskMedia={}
const BLOCK_BYTES=4*1024*1024
const blockKey=(key,i)=>"media:"+key+":"+i
function connect(){
 if(db)return Promise.resolve(db)
 if(connecting)return connecting
 const r=indexedDB.open('riduo-web-preview',1)
 r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('state'))r.result.createObjectStore('state')}
 let expired=false
 const opening=requestToPromise(r).then(conn=>{if(expired){conn.close();throw Error(storageError)}return conn})
 let timeout
 connecting=Promise.race([opening,new Promise((_,reject)=>{r.onblocked=()=>{expired=true;reject(Error(storageError))};timeout=setTimeout(()=>{expired=true;reject(Error(storageError))},3000)})]).then(conn=>{
  db=conn
  const drop=()=>{if(db===conn)db=null;conn.close()}
  conn.onversionchange=drop;conn.onclose=drop;return conn
 }).finally(()=>{clearTimeout(timeout);connecting=null})
 return connecting
}
async function readDB(){
 const conn=await connect()
 const store=conn.transaction('state').objectStore('state')
 const saved=await requestToPromise(store.get('one'))
 diskMedia=saved?.diskMedia||{}
 if(Object.keys(diskMedia).length){
  const blocks=conn.transaction('state').objectStore('state')
  const pending=Object.entries(diskMedia).map(([key,info])=>[key,info,Array.from({length:info.count},(_,i)=>requestToPromise(blocks.get(blockKey(key,i))))])
  for(const [key,info,parts] of pending){
   const bytes=await Promise.all(parts)
   if(bytes.some(x=>!(x instanceof ArrayBuffer)))throw Error('部分本地附件读取失败，请重试或恢复备份。')
   saved.blobs[key]=new Blob(bytes,{type:info.type})
  }
 }
 if(saved)delete saved.diskMedia
 revision=saved?.revision||null;storageReady=true
 if(saved?.people&&saved?.families&&saved?.records&&saved?.blobs){
   data=saved
   const defaults=seed().records
   for(const id of ['sample-0','sample-1','sample-2','sample-3'])if(data.records[id]?.version===defaults[id].version){const prior=data.records[id];data.records[id]={...defaults[id],name:prior.name||defaults[id].name,comments:prior.comments||[]}}
 }
   for(const r of Object.values(data.records)){
     if(!r.summary&&r.body&&r.version?.startsWith('example-'))r.summary=Array.from(r.body).slice(0,TEXT_LIMITS.summary).join('')
     if(r.version?.startsWith('example-')&&r.type!=='text'&&r.summary===r.body)r.body=''
   }

}
const storageError='暂时无法保存到浏览器。内容仍在表单里，请点「重试保存」。'
const conflictError='另一个标签页刚更新了记录。草稿仍在，请重试；若正在编辑的记录也已更改，请打开最新记录。'
async function writeKey(key,value,expected,extra=[]){
 for(let i=0;i<2;i++){
  try{
   const conn=await connect()
   await new Promise((resolve,reject)=>{
    const tx=conn.transaction('state','readwrite')
    let stale=false
    tx.oncomplete=resolve;tx.onabort=()=>reject(stale?new Error(conflictError):tx.error)
    const store=tx.objectStore('state')
    const write=()=>{for(const [k,v] of extra){if(v===undefined)store.delete(k);else store.put(v,k)}if(value===undefined)store.delete(key);else store.put(value,key)}
    if(key==='one'&&expected!==undefined){
     const req=store.get(key);req.onsuccess=()=>{if((req.result?.revision||null)!==expected){stale=true;tx.abort()}else write()}
    }else write()
   });return
  }catch(error){
   if(error?.message===conflictError)throw error
   if(error?.name==='QuotaExceededError')throw new Error('浏览器可用存储空间不足。内容仍在表单里，请腾出空间后重试。')
   const transient=['InvalidStateError','AbortError','UnknownError','TransactionInactiveError','NotReadableError'].includes(error?.name)
   if(!transient||i){throw new Error(storageError)}
   if(db){db.close();db=null}
  }
 }
}
async function persist(){
 const next=newId(), blobs={...data.blobs}, manifest={}, chunks=[]
 for(const [key,file] of Object.entries(blobs)){
  if(file.size<BLOCK_BYTES*3)continue
  const count=Math.ceil(file.size/BLOCK_BYTES)
  if(Object.hasOwn(diskMedia,key))manifest[key]=diskMedia[key]
  else{
   manifest[key]={type:file.type,count}
   for(let i=0;i<count;i++)chunks.push([blockKey(key,i),await file.slice(i*BLOCK_BYTES,(i+1)*BLOCK_BYTES).arrayBuffer()])
  }
  delete blobs[key]
 }
 for(const [key,info] of Object.entries(diskMedia)){
  if(!Object.hasOwn(manifest,key))for(let i=0;i<info.count;i++)chunks.push([blockKey(key,i),undefined])
 }
 await writeKey('one',{...data,blobs,diskMedia:manifest,revision:next},revision,chunks)
 diskMedia=manifest;revision=next
}
async function recoverFromConflict(error){
 if(error?.message===conflictError){try{await readDB()}catch{}}
}
function queue(task){const result=writes.then(task);writes=result.catch(()=>{});return result}
function urlFor(key){
 if(['hills.svg','sample.mp4','chime.mp3','park.webp','sunset.mp4'].includes(key))return key
 if(!mediaURLs.has(key)&&data.blobs[key])mediaURLs.set(key,URL.createObjectURL(data.blobs[key]))
 return mediaURLs.get(key)||''
}
const mutations=new Set(['apply','review','save','remove','withdraw','leave','comment','manageNote','createMember','memberSettings','tagChange','deactivateMember','coverSettings'])
function api(action,args={}){const identity=actor;return queue(()=>runApi(action,args,identity))}
async function runApi(action,args,identity){
 if(mutations.has(action)&&!storageReady){try{await readDB()}catch{throw new Error(storageError)}}
 const backup=mutations.has(action)?copy(data):null
 try{
  if(action==='save'){
   const person=data.people[identity], old=data.records[args.record.id];
   const used=usedBytes(person.family), newFiles=args.record.media.filter(k=>!(old?.media||[]).includes(k));
   const incoming=newFiles.reduce((n,k)=>n+(staged.get(k)?.size||0),0);
   const released=(old?.media||[]).filter(k=>!args.record.media.includes(k)&&!Object.values(data.records).some(r=>r._id!==old._id&&r.media.includes(k))).reduce((n,k)=>n+(data.blobs[k]?.size||0),0);
   if(used-released+incoming>FAMILY_QUOTA)throw Error('媒体超过 1 GB 免费额度，请先备份和腾出空间。');
  }
  const r=await window.riduoLogic.dispatch({
   repo,uid:identity,admin:identity==='reviewer',id:newId,now,
   prepareMedia:async (key,type)=>{const f=staged.get(key);if(!f)throw new window.riduoLogic.UserError('附件已失效，请重新选择');if(!window.RiduoBackup.canUpload(type,f))throw new window.riduoLogic.UserError('附件超过大小限制或格式不受支持。');data.blobs[key]=f;return key},
   links:async keys=>Object.fromEntries(keys.map(k=>[k,urlFor(k)])),
   discard:async keys=>keys.forEach(k=>{delete data.blobs[k];if(mediaURLs.has(k)){URL.revokeObjectURL(mediaURLs.get(k));mediaURLs.delete(k)}})
  },{action,...args})
  if(!r.ok)throw Error(r.message)
  if(backup)await persist()
  if(action==='list'){
   for(const item of r.data.records){
    if(item.id==='sample-0') item.media=item.media.map(m=>m.key==='hills.svg'?{...m,url:'park.webp'}:m)
    if(item.id==='sample-2') item.media=item.media.map(m=>m.key==='sample.mp4'?{...m,url:'sunset.mp4'}:m)
   }
  }
  return r.data
 }catch(e){if(backup){data=backup;await recoverFromConflict(e)}throw e}
}
function stopPlayers(){document.querySelectorAll('audio,video').forEach(m=>m.pause())}
function drawTabs(){
 $('tabs').replaceChildren(...Object.entries(labels).filter(([key])=>key!=='reference').map(([key,label])=>{
  const b=btn(label,()=>{const prev=category;current=key;category='';refreshFeed(true);if(prev)notice('切换类型后已清除原标签筛选。')},'tab');b.prepend(icon(key));b.setAttribute('aria-pressed',String(current===key));return b
 }))
}
function members(){const f=account&&data.people[actor]?.family;return Object.values(data.people).filter(p=>p.family===f&&p.status==='active')}
function tags(){
 const id=data.people[actor]?.family
 return familyTags(data.families[id]||{},members(),Object.values(data.records).filter(r=>r.family===id))
}
function canWrite(){return account?.status==='active'&&account.canPost!==false}
function drawCategories(){
 const family=data.people[actor]?.family
 const options=tags().sort((a,b)=>a.localeCompare(b,'zh'))
 if(category&&!options.includes(category)){category='';notice('这个类型中没有刚才的标签，已显示所有标签。')}
 $('category').replaceChildren(new Option('所有标签',''),...options.map(s=>new Option(s,s)))
 $('category').value=category
}
function ask(title, body, label='确认', dangerous=false){
 return new Promise(resolve=>{
  const dlg=$('askDialog'), yes=$('askYes')
  $('askTitle').textContent=title;$('askText').textContent=body
  yes.textContent=label;yes.className=dangerous?'danger loud':'primary'
  dlg.returnValue='cancel'
  $('askCancel').onclick=()=>dlg.close('cancel')
  yes.onclick=()=>dlg.close('ok')
  dlg.addEventListener('close',()=>resolve(dlg.returnValue==='ok'),{once:true})
  dlg.showModal()
 })
}
function photoShow(){
 const current=photoSet[photoIndex]
 $('photoLarge').src=current.url;$('photoLarge').alt=current.title
 $('photoCaption').textContent=current.title
 $('photoDescription').textContent=[current.date,current.description].filter(Boolean).join(' · ')
 $('photoNavigation').hidden=photoSet.length<2
 $('photoCount').textContent=(photoIndex+1)+' / '+photoSet.length
 $('photoPrev').disabled=photoIndex===0;$('photoNext').disabled=photoIndex===photoSet.length-1
}
function movePhoto(d){
 const i=photoIndex+d;if(i<0||i>=photoSet.length)return
 photoIndex=i;photoShow()
}
function mediaFor(record,wrap){
 const group=node('div',null,'media')
 const files=(record.media||[]).filter(m=>m.url)
 if(record.type==='audio')group.classList.add('audio-list')
 if(record.type==='photo'&&files.length===1)group.classList.add('single-photo')
 if(record.type==='video'&&files.length===2)group.classList.add('video-pair')
 if(record.type==='photo'||record.type==='video'){
  group.classList.add('rid-grid',record.type+'-grid');group.style.setProperty('--media-cols',record.type==='photo'?3:files.length===4?2:Math.max(1,files.length))
 }
 for(const [i,m] of files.entries()){
  if(record.type==='photo'){
   const h=btn('',()=>{photoSet=files.map(f=>({url:f.url,title:record.title||'家庭照片',date:record.date,description:record.summary}));photoIndex=i;photoShow();$('photoDialog').showModal()},'photoButton')
   h.setAttribute('aria-label','查看照片 '+(i+1))
   const img=node('img');img.alt=record.title||'家庭照片';img.loading='lazy'
   if(files.length===1)img.onload=()=>{if(img.naturalWidth&&img.naturalHeight){h.style.setProperty('--photo-width',Math.round(Math.min(img.naturalWidth,540,img.naturalWidth/img.naturalHeight*480))+'px');h.classList.add('photo-ready')}}
   img.src=m.url;h.append(img);group.append(h)
  }else if(record.type==='video'||record.type==='audio'){
   const attachment=node('section',null,'playable-attachment')
   const player=makePlayer(record.type,m.url)
   attachment.append(player)
   if(m.name&&record.type==='audio')attachment.append(node('p',m.name,'playable-name'))
   group.append(attachment)
  }
 }
 if(group.children.length)wrap.append(group)
}
function makePlayer(kind,url){
 if(kind==='video')return window.RiduoVideo.make(url)
 const box=node('div',null,'custom-player audio'), media=node('audio')
 media.controls=false;media.src=url;media.preload='metadata'
 const strip=node('div',null,'play-strip'), timer=node('output','加载中…','play-time'), seek=node('input')
 seek.type='range';seek.min=0;seek.max=1;seek.step=.1;seek.value=0;seek.disabled=true;seek.setAttribute('aria-label','播放进度')
 const err=node('span','','muted');err.setAttribute('role','status')
 let intent=0
 const play=btn('播放',()=>{
  const current=++intent;err.textContent=''
  if(!media.paused){media.pause();update();return}
  try{
   const playing=media.play();update()
   playing?.catch(e=>{if(current!==intent||e?.name==='AbortError')return;err.textContent='无法播放，请重试或检查文件。';update()})
  }catch{err.textContent='无法播放，请重试或检查文件。';update()}
 },'play-main')
 const speed=node('details',null,'rid-video-speed'), label=node('summary','1×','rid-video-speed-label'), options=node('div',null,'rid-video-speed-options')
 label.setAttribute('aria-label','音频倍速，当前 1 倍')
 for(const n of [1,1.5,3]){
  const choice=btn(n+'×',()=>{
   try{
    const prior=media.playbackRate;media.playbackRate=n
    if(Math.abs(media.playbackRate-n)>.001){media.playbackRate=prior;throw Error()}
    err.textContent='';label.textContent=n+'×';label.setAttribute('aria-label','音频倍速，当前 '+n+' 倍')
    for(const b of options.children)b.setAttribute('aria-pressed',String(b===choice))
   }catch{err.textContent='当前浏览器不支持 '+n+' 倍速。'}
   speed.open=false;label.focus()
  },'rid-video-rate')
  choice.setAttribute('aria-pressed',String(n===1));options.append(choice)
 }
 speed.append(label,options)
 seek.oninput=()=>{media.currentTime=Number(seek.value)}
 const fmt=v=>Number.isFinite(v)?Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0'):'—'
 const update=()=>{
  const ready=Number.isFinite(media.duration)&&media.duration>0
  seek.disabled=!ready;seek.max=ready?media.duration:1;seek.value=media.currentTime||0
  timer.textContent=ready?fmt(media.currentTime)+' / '+fmt(media.duration):media.error?'不可播放':'加载中…'
  seek.setAttribute('aria-valuetext',fmt(media.currentTime))
  const action=media.paused||media.ended?'播放':'暂停'
  if(play.textContent!==action)play.textContent=action
 }
 for(const event of ['loadedmetadata','loadeddata','durationchange','timeupdate','play','playing','pause','ended','seeked'])media.addEventListener(event,update)
 media.addEventListener('play',()=>document.querySelectorAll('audio,video').forEach(x=>{if(x!==media)x.pause()}))
 media.addEventListener('error',()=>{err.textContent='此附件无法播放。';update()})
 strip.append(play,seek,timer,speed)
 box.append(media,strip,err);return box
}
function relativeTime(value){
 const ms=Date.parse(value);if(!Number.isFinite(ms))return ''
 const n=Math.max(0,Math.floor((Date.now()-ms)/60000))
 if(n<1)return '刚刚'
 if(n<60)return n+' 分钟前'
 if(n<1440)return Math.floor(n/60)+' 小时前'
 if(n<10080)return Math.floor(n/1440)+' 天前'
 return new Date(ms).toLocaleDateString('zh-CN')
}
async function shareRecord(r){
 const share=[r.title,r.date,r.summary?'摘要：'+r.summary:'',r.type==='text'?r.body:'',r.referenceUrl,(r.tags||[]).map(t=>'#'+t).join(' ')].filter(Boolean).join('\n')
 if(navigator.share){
  try{await navigator.share({title:r.title,text:share});return}catch(error){if(error.name==='AbortError')return}
 }
 try{await navigator.clipboard.writeText(share);notice('已复制文字。需要带上附件时，可下载整条记录的备份。')}
 catch{const box=$('infoBody'),text=node('textarea');text.value=share;text.readOnly=true;text.rows=6;text.setAttribute('aria-label','可复制的记录文字');$('infoTitle').textContent='分享记录文字';box.replaceChildren(node('p','请手动复制文字。需要带上附件时，可从记录菜单下载整条记录的备份。','muted'),text);$('infoDialog').showModal();text.select()}
}
async function downloadBackup(id){
 const person=data.people[actor]
 if(person?.status!=='active')return
 const button=$('exportBackup');button.disabled=true
 const status=$('backupStatus');status.textContent='正在整理备份…'
 try{
  const snapshot=await queue(async()=>{
   const people=new Map(Object.entries(data.people))
   return {list:Object.values(data.records).filter(r=>r.family===person.family&&!capsuleSealed(r)&&(!id||r._id===id)).map(r=>copy(currentBylines(r,people))),blobs:{...data.blobs}}
  })
  if(!snapshot.list.length){status.textContent='没有可导出的记录。';return}
  const packed=await window.RiduoBackup.build(person.family,snapshot.list,snapshot.blobs,true)
  const url=URL.createObjectURL(packed), a=node('a')
  a.href=url;a.download='日多-'+(id?'单条记录-':'家庭备份-')+day()+'.riduo';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
  status.textContent='已导出 '+snapshot.list.length+' 条记录，含原始附件和回忆录。';notice(status.textContent)
 }catch(e){status.textContent=e.message||'导出未完成，请重试。';notice(status.textContent)}
 finally{button.disabled=false}
}
async function restoreBackup(file){
 const status=$('backupStatus'), identity=actor
 $('importBackup').disabled=true;status.textContent='正在检查备份文件…'
 try{
  const packed=await window.RiduoBackup.parse(file)
  if(!packed.records.length){status.textContent='备份里没有记录。';return}
  if(!(await ask('导入 '+packed.records.length+' 条备份记录？','将恢复到当前家族。已有记录保留，不会导入账号。','导入备份'))){status.textContent='已取消导入。';return}
  const count=await queue(async()=>{
   if(!storageReady)await readDB()
   const person=data.people[identity]
   if(actor!==identity||person?.status!=='active'||person.role!=='owner')throw Error('只有主号可以导入到当前家庭。')
   const previous=copy(data), family=person.family
   const existing=Object.values(data.records).filter(r=>r.family===family)
   const keys=new Set(existing.flatMap(r=>[r.importedFrom,family+':'+r._id].filter(Boolean)))
   let restored=0
   try{
    for(const row of packed.records){
     const source=packed.source+':'+row.id
     if(keys.has(source))continue
     const id=packed.source===family&&!Object.hasOwn(data.records,row.id)?row.id:newId()
     const media=row.files.map(blob=>{if(typeof blob==='string')return blob;const key=newId();data.blobs[key]=blob;return key})
     const author=packed.source===family&&data.people[row.author]?.family===family?row.author:''
     const {files,id:old,...fields}=row
     if(fields.capsule&&!data.people[fields.capsule.recipient])fields.capsule.recipient=''
     fields.comments=fields.comments.map(c=>({...c,author:packed.source===family&&data.people[c.author]?.family===family?c.author:''}))
     put('records',id,{...fields,author,media,family,version:newId(),category:row.tags[0]||'',sort:row.date+'/'+row.createdAt+'/'+id,importedFrom:source})
     keys.add(source);restored++
    }
    if(usedBytes(family)>FAMILY_QUOTA)throw Error('导入会超过 1 GB 免费额度，未修改现有记录。');
    if(restored)await persist()
    return restored
   }catch(e){data=previous;await recoverFromConflict(e);throw e}
  })
  await refreshFeed(true);status.textContent=count?'已恢复 '+count+' 条记录，未覆盖已有内容。':'这些记录已存在，没有重复导入。';notice(status.textContent)
 }catch(e){status.textContent=e.message||'导入未完成，原有记录未改动。'}
 finally{$('importBackup').disabled=false}
}
function tagRow(r){
 const wrap=node('div',null,'tag-strip');wrap.hidden=!r.tags?.length
 for(const name of r.tags||[])wrap.append(tags().includes(name)?btn('# '+name,()=>{category=name;refreshFeed(true)},'tag-chip'):node('span','# '+name,'tag-chip legacy-tag'))
 return wrap
}
function showSummary(r,wrap){
 const p=node('p',null,'entry-summary');
 p.append(node('strong','摘要','summary-label'), document.createTextNode(r.summary||'未填写摘要'));wrap.append(p)
}
let memoTimer
function refreshMemoColors(){
 clearTimeout(memoTimer);let next=Infinity
 for(const text of document.querySelectorAll('[data-memo-at]')){
  const left=memoTimeLeft(text.dataset.memoAt)
  text.classList.toggle('memo-fresh',left>0)
  if(left)next=Math.min(next,left)
 }
 if(next<Infinity)memoTimer=setTimeout(refreshMemoColors,next+25)
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshMemoColors()})
function commentsFor(record){
 const wrap=node('section',null,'comments'), list=node('div')
 wrap.setAttribute('aria-label','回忆录')
 const redraw=notes=>{
  list.replaceChildren(...[...notes].sort((a,b)=>String(b.at).localeCompare(String(a.at))).map(c=>{
   const row=node('div',null,'comment-item')
   const text=node('p',c.text,'memo-body');text.dataset.memoAt=c.at||'';text.classList.toggle('memo-fresh',memoTimeLeft(c.at)>0)
   row.append(node('span',c.name+' · '+relativeTime(c.at),'muted memo-meta'),text)
   if((account?.role==='owner'||c.author===actor)&&c.id){
    const menu=node('details',null,'memo-menu'), trigger=node('summary','··'), actions=node('div',null,'memo-actions'), tools=node('div',null,'note-tools'), edit=btn('编辑',()=>{
     const editor=node('textarea'),error=node('p','','form-error'),counter=node('span','','counter')
     editor.value=c.text;editor.rows=3;editor.setAttribute('aria-label','编辑回忆录文字')
     error.id='memo-edit-error-'+newId();error.setAttribute('role','status');editor.setAttribute('aria-describedby',error.id)
     const tally=bindCount(editor,counter,TEXT_LIMITS.comment)
     editor.addEventListener('input',()=>{const over=tally();editor.setAttribute('aria-invalid',String(over));error.textContent=over?'每条回忆录最多 140 字。':''})
     const save=btn('保存',async()=>{
      const over=tally()
      if(over||!editor.value.trim()){editor.setAttribute('aria-invalid','true');error.textContent=over?'每条回忆录最多 140 字。':'请先写一句回忆录。';editor.focus();return}
      save.disabled=true;editor.readOnly=true
      try{await api('manageNote',{id:record.id,note:c.id,text:editor.value});await refreshFeed(true);notice('回忆录已更新。')}catch(e){error.textContent=e.message;save.disabled=false;editor.readOnly=false}
     })
     const actions=node('div',null,'note-edit-actions');actions.append(save,btn('取消',()=>{tools.replaceChildren();trigger.focus()}),counter)
     menu.open=false;tools.replaceChildren(editor,actions,error);editor.focus()
    },'textbtn')
    const remove=btn('删除',async()=>{
     if(!(await ask('删除这条回忆录？','不会删除原来的家庭记录。','删除回忆录',true)))return
     try{await api('manageNote',{id:record.id,note:c.id,remove:true});await refreshFeed(true);notice('回忆录已删除。')}catch(e){notice(e.message)}
    },'textbtn')
    trigger.setAttribute('aria-label','回忆录操作');actions.append(edit,remove);menu.append(trigger,actions);row.append(menu,tools)
   }
   return row
  }))
 }
 wrap.append(list);redraw(record.comments||[])
 if(account?.status==='active'){
  let count=memoryNoteCount(record,actor)
  const limit=node('p','你已写满 3 条。','muted note-limit')
  const f=node('form',null,'comment-form'),input=node('textarea'),save=node('button','保存','quiet'),error=node('p','','form-error'),counter=node('span','0 / '+TEXT_LIMITS.comment,'counter')
  input.rows=2;input.placeholder='写一段回忆录';input.setAttribute('aria-label','回忆录文字')
  counter.id='note-count-'+record.id;error.id='note-error-'+record.id
  input.setAttribute('aria-describedby',counter.id+' '+error.id);save.type='submit';error.setAttribute('role','status')
  const sync=()=>{
   return reflectCount(input,counter,TEXT_LIMITS.comment)
  }
  input.addEventListener('input',()=>{const over=sync();error.textContent=over?'每条回忆录最多 '+TEXT_LIMITS.comment+' 字。':'';input.setAttribute('aria-invalid',String(over))})
  f.hidden=true
  const close=()=>{if(!save.disabled){f.hidden=true;add.hidden=count>=MAX_MEMORY_NOTES;add.setAttribute('aria-expanded','false')}}
  const add=btn('回忆录＋',()=>{add.hidden=true;add.setAttribute('aria-expanded','true');f.hidden=false;input.focus()},'textbtn')
  f.id='memo-form-'+record.id;add.setAttribute('aria-controls',f.id);add.setAttribute('aria-expanded','false')
  wrap.closeMemo=close
  f.addEventListener('keydown',e=>{if(e.key==='Escape'&&!save.disabled){e.preventDefault();close();add.focus()}})
  add.hidden=count>=MAX_MEMORY_NOTES;limit.hidden=count<MAX_MEMORY_NOTES
  const updateAllowance=()=>{if(count>=MAX_MEMORY_NOTES){f.hidden=true;add.hidden=true;limit.hidden=false}}
  f.append(input,save,counter,error)
  f.onsubmit=async e=>{
   e.preventDefault();if(save.disabled)return
   const value=input.value.trim(),over=sync()
   if(!value||over){error.textContent=over?'每条回忆录最多 '+TEXT_LIMITS.comment+' 字。':'请先写一句回忆录。';input.setAttribute('aria-invalid','true');input.focus();return}
   save.disabled=true;input.readOnly=true;error.textContent=''
   try{
    await api('comment',{id:record.id,text:value});const next=data.records[record.id].comments
    record.comments=next;items=items.map(item=>item.id===record.id?{...item,comments:next}:item);redraw(next);refreshMemoColors()
    count=memoryNoteCount(record,actor);f.hidden=true;add.setAttribute('aria-expanded','false');add.hidden=count>=MAX_MEMORY_NOTES;updateAllowance();if(!add.hidden)add.focus();input.value='';input.removeAttribute('aria-invalid');sync();notice('回忆录已保存。')
   }catch(e){error.textContent=e.message}finally{save.disabled=false;input.readOnly=false}
  }
  wrap.append(add,f,limit)
 }
 return wrap
}
function displayBirthday(value){
 const b=window.RiduoBirthdays.parts(value);return b?b.m+'月'+b.d+'日':''
}
function avatarFor(p){
 const box=node('span',null,'family-avatar')
 if(p.avatar){const img=node('img');img.src=p.avatar;img.alt='';box.append(img)}
 else {box.setAttribute('aria-hidden','true');box.classList.add('avatar-'+(p._id||p.id||'member').replace(/[^a-z0-9-]/gi,''));const art=node('i');art.textContent=Array.from(p.name||'家')[0];box.append(art)}
 return box
}
function familyOverview(people){
 const area=$('familyPeople')
 area.replaceChildren(...people.map(p=>{
  const card=node('div',null,'family-person'), dates=node('div',null,'family-dates')
  const calendar=p.birthdayMode||(p.lunarBirthday&&!p.birthday?'lunar':'solar')
  if(p.birthday&&calendar==='solar')dates.append(node('span','阳历 '+displayBirthday(p.birthday),window.RiduoBirthdays.inBirthdayMonth(p.birthday)?'birthday-now':''))
  if(p.lunarBirthday&&calendar==='lunar')dates.append(node('span','阴历 '+(p.lunarLeap?'闰':'')+displayBirthday(p.lunarBirthday),window.RiduoBirthdays.inBirthdayMonth(p.lunarBirthday,{lunar:true,leap:!!p.lunarLeap})?'birthday-now':''))
  if(!dates.children.length)dates.append(node('span','生日未填写'))
  card.append(avatarFor(p),node('strong',p.name),dates);return card
 }))
}
const seenCapsules=new Set()
let clockTimer
function clockCapsules(){
 clearTimeout(clockTimer)
 const list=[...document.querySelectorAll('#timeline [data-open-at]')]
 const family=data.people[actor]?.family
 let next=Infinity, refreshed=false
 if(family&&account?.status==='active') for(const r of Object.values(data.records)){
  if(r.family!==family||!r.capsule)continue
  const left=Date.parse(r.capsule.opensAt)-Date.now()
  if(left>0)next=Math.min(next,left)
 }
 for(const output of list){
  const left=Date.parse(output.dataset.openAt)-Date.now()
  if(left<=0){refreshed=true;break}
  output.textContent=window.RiduoMoments.countdown(left)
  next=Math.min(next,left,Math.max(250,left%1000||1000))
 }
 if(refreshed){refreshFeed(true);return}
 if(Number.isFinite(next))clockTimer=setTimeout(list.length?clockCapsules:()=>refreshFeed(true),Math.min(next+5,2147483000))
}
function renderContent(record,entry){
 entry.append(node('h2',record.title||'未命名记录'))
 showSummary(record,entry)
 if(record.type==='text'&&record.body)entry.append(node('p',record.body,'entry-text'))
 if(record.type==='reference'){const card=window.RiduoReferences.card(record.referenceUrl);if(card)entry.append(card)}
 else mediaFor(record,entry)
}
function sealedCard(record){
 const cap=record.capsule, mine=cap.view==='sender', article=node('article',null,'entry capsule-card')
 article.dataset.recordId=record.id
 const art=node('img');art.src='riduo-capsule.svg';art.alt=''
 const content=node('div',null,'capsule-copy'), output=node('strong',window.RiduoMoments.countdown(Date.parse(cap.opensAt)-Date.now()),'capsule-clock')
 output.dataset.openAt=cap.opensAt
 const opens=new Intl.DateTimeFormat('zh-CN',{dateStyle:'long',timeStyle:'short'}).format(new Date(cap.opensAt))
 content.append(node('span','封存中','capsule-kicker'),node('h2',mine?'送给'+(cap.recipientName||'家人')+'的时间胶囊':record.name+'送你的时间胶囊'),output,node('p',opens+' 自动开封','capsule-date'))
 const cover=node('div',null,'capsule-front');cover.append(art,content);article.append(cover)
 if(mine){
  const tools=node('div',null,'capsule-toolbar'), inner=node('div',null,'capsule-preview')
  inner.id='capsule-content-'+record.id;inner.hidden=true
  const label=btn('查看封存好的胶囊',()=>{
   inner.hidden=!inner.hidden
   label.setAttribute('aria-expanded',String(!inner.hidden))
   label.textContent=inner.hidden?'查看封存好的胶囊':'收起胶囊内容'
   if(inner.hidden)inner.replaceChildren();else renderContent(record,inner)
  },'quiet capsule-peek')
  label.setAttribute('aria-expanded','false');label.setAttribute('aria-controls',inner.id)
  const actions=node('div',null,'capsule-actions')
  if(record.canEdit&&canWrite()){
   actions.append(btn('编辑',()=>{if(!capsuleSealed(record)){refreshFeed(true);notice('时间胶囊已开封，不能再编辑。');return}openEditor({record})},'quiet'))
   actions.append(btn('删除',async()=>{
    if(!(await ask('删除这枚时间胶囊？','删除后，家人将不会再收到这枚胶囊。','删除胶囊',true)))return
    try{await api('remove',{id:record.id,version:record.version,recall:true});await clearDraft('riduo-draft:'+actor+':edit-'+record.id);await refreshFeed(true);notice('胶囊已删除。')}catch(e){notice(e.message)}
   },'textbtn'))
  }
  tools.append(label,actions);article.append(tools,inner)
 }
 return article
}
function drawFeed(){
 const frag=document.createDocumentFragment()
 let last=''
 const needle=search.trim().toLocaleLowerCase()
 const filtered=needle?items.filter(r=>[r.title,r.summary,r.body,r.name,...r.tags||[],...(r.comments||[]).map(c=>c.text)].some(field=>String(field||'').toLocaleLowerCase().includes(needle))):items
 $('count').textContent='共 '+filtered.length+' 条'
 $('clear').hidden=!search&&!category&&current==='all'
 for(const r of filtered){
  if(r.date!==last){
   const d=new Date(r.date+'T12:00:00'), week='日一二三四五六'[d.getDay()]
   frag.append(node('h2',r.date.replace(/-/g,' / ')+(week?' · 星期'+week:''),'date'));last=r.date
  }
  if(r.capsule&&r.capsule.view!=='opened'){frag.append(sealedCard(r));continue}
  const entry=node('article',null,'entry'), head=node('div',null,'entry-top');entry.dataset.recordId=r.id
  if(r.capsule){
   const key='riduo-opened:'+actor+':'+r.id
   let seen=seenCapsules.has(key)
   try{seen=seen||localStorage.getItem(key)==='1';localStorage.setItem(key,'1')}catch{}
   if(!seen)entry.classList.add('capsule-reveal')
   seenCapsules.add(key)
   const band=node('div',null,'capsule-opened'),mark=node('img');mark.src='riduo-capsule.svg';mark.alt=''
   band.append(mark,node('span','时间胶囊已开封 · 原文留存'));entry.append(band)
  }
  head.append(node('span',labels[r.type],'entry-chip '+r.type),node('span',r.name,'author'))
  if(r.isBackdated)head.append(node('span','补记','entry-chip'));if(r.birthday)head.append(node('span','生日记录','entry-chip'))
  const menu=node('details',null,'entry-menu'), dots=node('summary','⋯'), actions=node('div',null,'entry-actions')
  dots.setAttribute('aria-label','记录操作')
  if(r.canEdit)actions.append(btn('编辑',()=>{menu.open=false;openEditor({record:r})},'quiet'))
  actions.append(btn('分享',()=>{menu.open=false;shareRecord(r)},'quiet'),btn('下载',()=>{menu.open=false;downloadBackup(r.id)},'quiet'))
  if(r.canEdit)actions.append(btn('删除',()=>{menu.open=false;removeRecord(r)},'danger'))
  menu.append(dots,actions);head.append(menu)
  entry.append(head)
  renderContent(r,entry);entry.append(tagRow(r),commentsFor(r))

  frag.append(entry)
 }
 if(!filtered.length&&listingComplete){
  const empty=node('div',null,'panel');empty.append(node('p',search||category||current!=='all'?'没有符合条件的记录。':'这里还没有记录。','muted'))
  if(search||category||current!=='all')empty.append(btn('清除筛选',clearFilters))
  frag.append(empty)
 }
 $('timeline').replaceChildren(frag);clockCapsules();refreshMemoColors();$('more').hidden=!cursor
}
function drawIdentities(){
 const chooser=$('actor')
 for(const opt of [...chooser.options])if(opt.dataset.dynamic)opt.remove()
 if(account?.status==='active'){
  const fixed=new Set([...chooser.options].map(o=>o.value))
  for(const p of members())if(!fixed.has(p._id)&&(!p.localCode||p._id===actor)){
   const option=new Option(p.name,p._id);option.dataset.dynamic='yes';chooser.add(option)
  }
 }
 chooser.value=actor
 for(const option of chooser.options){
  const p=data.people[option.value]
  if(!p)continue
  const role=p.status==='active'?labelsRole[p.role]:({pending:'待审核',removed:'已退出',rejected:'可重新申请'})[p.status]
  option.textContent=(role||'体验身份')+' · '+p.name
 }
}
function drawStats(){
 const f=data.people[actor]?.family
 $('statRecords').textContent=Object.values(data.records).filter(r=>r.family===f&&capsuleView(r,actor)!=='hidden').length
 const family=members()
 $('statMembers').textContent=family.length

 drawIdentities();familyOverview(family);drawStorage();$('backups').hidden=account?.role!=='owner';$('profileJump').hidden=account?.role!=='owner'
}
function clearFilters(){
 current='all';category='';search='';$('search').value='';notice();refreshFeed(true)
}
async function refreshFeed(reset){
 const seq=++feedRequest
 if(reset){stopPlayers();cursor=null;items=[];listingComplete=false;drawTabs();drawCategories()}
 try{
  const next=[]
  let position=cursor
  do{
   const r=await api('list',{type:current,category,cursor:position})
   if(seq!==feedRequest)return
   next.push(...r.records);position=r.cursor
  }while(position)
  cursor=position;items=reset?next:items.concat(next);listingComplete=true;drawFeed();drawStats()
 }catch(e){if(seq===feedRequest){items=[];cursor=null;drawFeed();const retry=node('div',null,'panel');retry.append(node('p','暂时无法读取记录。'),btn('重试读取',()=>refreshFeed(true)));$('timeline').replaceChildren(retry);notice(e.message)}}
}
let identityRefresh=0
async function refresh(){
 const seq=++identityRefresh;stopPlayers();++feedRequest
 account=null;items=[];cursor=null
 $('feed').hidden=true;$('hero').hidden=true;$('access').hidden=true;$('familyBtn').hidden=true
 $('timeline').replaceChildren()
 const next=await api('state')
 if(seq!==identityRefresh)return
 state=next;account=state.account;drawIdentities()
 drawCover()
 $('familyBtn').hidden=account?.role!=='owner'
 $('familyBtn').textContent='家族管理'
 $('heroNew').hidden=!canWrite();$('writeCapsule').hidden=!canWrite();$('editCover').hidden=account?.role!=='owner'
 const active=account?.status==='active'
 $('hero').hidden=!active;$('feed').hidden=!active;$('access').hidden=active
 if(active){await refreshFeed(true);return}
 const section=$('access'), box=node('form',null,'preview-login'), name=node('input'), code=familyCodeInput(), error=node('p','','form-error'), submit=node('button','进入家族','primary')
 name.required=true;name.autocomplete='off';name.placeholder='填写家族成员昵称'
 function label(title,input){const l=node('label',title);l.append(input);return l}
 section.replaceChildren(node('h2','副号登录'),node('p','副号输入自己的昵称和四位家族号。这里只在当前浏览器体验；主号正式登录需短信或微信验证。','muted'),box)
 box.append(label('成员昵称',name),label('家族号',code),submit,error)
 box.onsubmit=async e=>{
  e.preventDefault();submit.disabled=true;error.textContent=''
  try{
   const p=localMemberFor(data.families[mainFamily],Object.values(data.people).filter(p=>p.role==='member'),name.value,code.value)
   if(!p)throw Error('昵称或家族号不正确。请核对后重试。')
   actor=p._id;await refresh();notice('已进入家族。')
  }catch(e){error.textContent=e.message}finally{submit.disabled=false}
 }
}
function familyCodeInput(value=''){
 const el=node('input');el.value=value;el.required=true;el.placeholder='填写四个数字';el.inputMode='numeric';el.autocomplete='off';el.pattern='[0-9]{4}'
 el.addEventListener('input',()=>{el.value=el.value.normalize('NFKC').replace(/[^0-9]/g,'').slice(0,4)})
 return el
}
function usedBytes(fid){
 const ids=new Set(Object.values(data.records).filter(x=>x.family===fid).flatMap(x=>x.media||[]))
 return [...ids].reduce((n,k)=>n+(data.blobs[k]?.size||0),0)
}
const fileSize=n=>n===0?'0 MB':n<1e6?Math.max(1,Math.round(n/1000))+' KB':(n/1e6).toFixed(1)+' MB';
function storageContent(){
 const used=usedBytes(data.people[actor]?.family), box=node('div',null,'quota-detail'), bar=node('progress')
 bar.max=FAMILY_QUOTA;bar.value=Math.min(bar.max,used);bar.setAttribute('aria-label','已用媒体空间')
 const remaining=Math.max(0,FAMILY_QUOTA-used)
 box.append(node('div','已用 '+fileSize(used)+' · 剩余 '+fileSize(remaining),'quota-number'),bar,node('p','独立预览：媒体保存在此浏览器。家族媒体总额度为 1 GB。','muted'))
 if(used>=FAMILY_QUOTA*QUOTA_WARNING)box.append(node('p',used>=FAMILY_QUOTA?'免费空间已用完，请先备份腾出空间。':'媒体空间已使用超过 85%，可先导出备份，再整理不需要的附件。','quota-warning'))
 return box
}
function drawStorage(){
 const box=$('storageBox');box.hidden=account?.role!=='owner';if(box.hidden)return;
 box.replaceChildren(node('strong','家族空间'),storageContent())
}
async function adjustAvatar(file){
 if(!file||!/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(file.type)||file.size>10000000)throw Error('请选择 10 MB 以内、浏览器可打开的照片。')
 const url=URL.createObjectURL(file), img=new Image();img.src=url
 try {await img.decode()}catch {URL.revokeObjectURL(url);throw Error('无法读取这张照片，请试试 JPG 或 PNG。')}
 const dlg=$('avatarCrop'),body=$('cropBody'),canvas=node('canvas'),stage=node('div',null,'crop-stage'), tools=node('div',null,'profile-fields')
 canvas.width=canvas.height=240;canvas.tabIndex=0;canvas.setAttribute('aria-label','头像裁切预览，可拖动或用方向键调整')
 stage.append(canvas)
 const ctx=canvas.getContext('2d');let x=50,y=50,z=1,drag=null
 function slider(title,min,max,step,value,fn){const l=node('label',title),v=node('input');v.type='range';Object.assign(v,{min,max,step,value});v.oninput=()=>{fn(+v.value);render()};l.append(v);tools.append(l);return v}
 const sx=slider('左右位置',0,100,1,50,v=>x=v),sy=slider('上下位置',0,100,1,50,v=>y=v);
 slider('缩放',1,3,.01,1,v=>z=v)
 function pan(dx,dy){x=Math.max(0,Math.min(100,x+dx));y=Math.max(0,Math.min(100,y+dy));sx.value=x;sy.value=y;render()}
 function draw(target,side){const size=Math.min(img.naturalWidth,img.naturalHeight)/z;target.imageSmoothingQuality='high';target.drawImage(img,(img.naturalWidth-size)*x/100,(img.naturalHeight-size)*y/100,size,size,0,0,side,side)}
 function render(){draw(ctx,240)}
 function avatarOutput(){const full=node('canvas'),side=Math.min(640,Math.max(240,Math.floor(Math.min(img.naturalWidth,img.naturalHeight)/z)));full.width=full.height=side;draw(full.getContext('2d'),side);return full.toDataURL('image/jpeg',.93)}
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}
 canvas.onpointermove=e=>{if(drag){pan((drag[0]-e.clientX)*.6,(drag[1]-e.clientY)*.6);drag=[e.clientX,e.clientY]}}
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=null}
 canvas.onkeydown=e=>{const d={ArrowLeft:[-3,0],ArrowRight:[3,0],ArrowUp:[0,-3],ArrowDown:[0,3]}[e.key];if(d){e.preventDefault();pan(...d)}}
 render()
 return new Promise(resolve=>{let output='';const save=btn('使用这个头像',()=>{output=avatarOutput();dlg.close()},'primary');body.replaceChildren(stage,node('p','拖动照片选取显示范围，也可以用滑杆微调。','muted'),tools,save);dlg.addEventListener('close',()=>{URL.revokeObjectURL(url);body.replaceChildren();resolve(output)},{once:true});dlg.showModal()})
}
function birthdayPicker(title,initial,isLunar,wasLeap,group){
 const B=window.RiduoBirthdays,p=B.parts(initial), wrap=node('fieldset',null,'birthday-picker'), row=node('div',null,'birthday-selects')
 const legend=node('legend'), choice=node('input');choice.type='radio';choice.name=group;choice.value=isLunar?'lunar':'solar'
 const label=node('label',null,'birthday-choice');label.append(choice,node('span',title));legend.append(label);wrap.append(legend,row)
 const enable=on=>{wrap.classList.toggle('is-inactive',!on);for(const el of row.children)el.disabled=!on}
 const dropdown=(name,placeholder)=>{
  const select=node('select');select.setAttribute('aria-label',title+' '+name)
  row.append(select);select.append(new Option(placeholder,''));return select
 }
 const year=dropdown('年','选择年'),month=dropdown('月','选择月'),day=dropdown('日','选择日')
 const latest=new Date().getFullYear(), start=Math.min(2000,latest)
 const placeholder=year.options[0];year.replaceChildren()
 for(let n=latest;n>=1930;n--){
  if(n===start)year.append(placeholder)
  year.append(new Option(n+'年',n))
 }
 if(p?.y&&(p.y<1930||p.y>latest)){const prior=new Option(p.y+'年（旧资料）',p.y);prior.hidden=true;year.append(prior)}
 if(p&&!p.y)year.append(new Option('旧资料未填年','legacy'))
 year.value=p?(p.y||'legacy'):''
 const fillMonths=(selection='')=>{
  month.replaceChildren(new Option('选择月',''))
  for(let n=1;n<=12;n++){
   month.append(new Option(n+'月',n))
   if(isLunar&&year.value!=='legacy'&&B.lunarDays(+year.value,n,true))month.append(new Option('闰'+n+'月',n+'l'))
   else if(isLunar&&year.value==='legacy'&&p?.m===n&&wasLeap)month.append(new Option('闰'+n+'月',n+'l'))
  }
  month.value=selection;if(!month.value)month.value=''
 }
 const fillDays=(selection='')=>{
  const m=parseInt(month.value), y=Number(year.value), old=year.value==='legacy'||!year.value
  const max=!m?0:isLunar?(old?30:B.lunarDays(y,m,month.value.endsWith('l'))):B.solarDays(m,old?2000:y)
  day.replaceChildren(new Option('选择日',''))
  for(let n=1;n<=max;n++)day.append(new Option(n+'日',n))
  day.value=selection;if(!day.value)day.value=''
 }
 fillMonths(p?p.m+(isLunar&&wasLeap?'l':''):'');fillDays(p?String(p.d):'')
 year.onchange=()=>{const previous=month.value,d=day.value;fillMonths(previous);fillDays(d)}
 month.onchange=()=>fillDays(day.value)
 function read(){
  if(!year.value&&!month.value&&!day.value)return {value:'',leap:false}
  if(!year.value||!month.value||!day.value)throw Error('请选择完整的'+title+'年月日；不填写时请将三项留空。')
  const mm=String(parseInt(month.value)).padStart(2,'0')+'-'+String(day.value).padStart(2,'0')
  return {value:(year.value==='legacy'?'':year.value+'-')+mm,leap:isLunar&&month.value.endsWith('l')}
 }
 return {box:wrap,read,choice,enable}
}
function profileForm(person=null){
 const editing=!!person, box=node('form',null,'member-settings editor-profile'), row=node('div',null,'profile-fields'), error=node('p','','form-error'), card=node('div',null,'profile-avatar'), choose=node('input')
 let avatar=person?.avatar||'', original=null
 const avatarAction=btn('',async()=>{
  if(avatar){try{
   error.textContent=''
   const raw=original||(await (await fetch(avatar)).blob())
   const cropped=await adjustAvatar(raw);if(cropped){avatar=cropped;show()}
  }catch(e){error.textContent=e.message}}
  else choose.click()
 },'quiet')
 const show=()=>{avatarAction.textContent=avatar?'编辑头像':'上传头像';card.replaceChildren(avatarFor({name:person?.name||'家',avatar}));const links=node('div',null,'avatar-actions');links.append(avatarAction);if(avatar)links.append(btn('换一张',()=>choose.click(),'textbtn'));card.append(links)};show()
 choose.type='file';choose.accept='image/*';choose.hidden=true
 choose.onchange=async()=>{const f=choose.files[0];choose.value='';if(!f)return;try{error.textContent='';const cropped=await adjustAvatar(f);if(cropped){avatar=cropped;original=f;show()}}catch(e){error.textContent=e.message}}
 function input(title,placeholder='',value='',type='text',required=false){
  const l=node('label',title),el=node('input');Object.assign(el,{type,value,placeholder,required});l.append(el);row.append(l);return el
 }
 const name=input('成员昵称','例如：林阿姨',person?.name||'','text',true)
 name.addEventListener('input',e=>{if(!e.isComposing)name.value=Array.from(name.value).slice(0,MEMBER_NAME_MAX).join('')})
 name.addEventListener('compositionend',()=>{name.value=Array.from(name.value).slice(0,MEMBER_NAME_MAX).join('')})
 const code=familyCodeInput(person?.localCode||'')
 const codeField=node('label','个人家族号');codeField.append(code);row.append(codeField)
 const group='birthday-calendar-'+(person?._id||'new')
 const greg=birthdayPicker('阳历生日',person?.birthday||'',false,false,group)
 const lunar=birthdayPicker('阴历生日',person?.lunarBirthday||'',true,!!person?.lunarLeap,group)
 const initial=person?.birthdayMode||(person?.lunarBirthday&&!person?.birthday?'lunar':'solar')
 ;(initial==='lunar'?lunar:greg).choice.checked=true
 const reflow=()=>{greg.enable(greg.choice.checked);lunar.enable(lunar.choice.checked)}
 greg.choice.onchange=lunar.choice.onchange=reflow;reflow()
 const calendars=node('div',null,'birthday-calendars');calendars.setAttribute('role','group');calendars.setAttribute('aria-label','生日历法，二选一');calendars.append(greg.box,lunar.box)
 row.append(calendars)
 const save=node('button',editing?'保存资料':'创建测试副号','primary');save.type='submit'
 const actions=node('div',null,'profile-actions');actions.append(save)
 if(editing&&person.role==='member')actions.append(btn('停用副号',async()=>{if(!(await ask('停用这位副号？','保留以前的家族记录和回忆录；该副号不能再登录。','停用',true)))return;try{await api('deactivateMember',{target:person._id});await familyOpen('members');await refreshFeed(true);notice('副号已停用。')}catch(e){error.textContent=e.message}},'danger'))
 box.append(card,choose,row,error,actions)
 box.onsubmit=async e=>{
  e.preventDefault();save.disabled=true;error.textContent='';
  try{
   if(name.value.trim()!==person?.name&&countChars(name.value.trim())>MEMBER_NAME_MAX)throw Error('成员昵称最多 7 字。')
   const birthdayMode=lunar.choice.checked?'lunar':'solar'
   const date=(birthdayMode==='lunar'?lunar:greg).read()
   const payload={name:name.value,familyCode:code.value,avatar,birthdayMode,...(birthdayMode==='lunar'?{lunarBirthday:date.value,lunarLeap:date.leap}:{birthday:date.value})}
   if(editing){
    const changed=await api('memberSettings',{...payload,target:person._id})
    if(changed?.renamed){
     box.closest('.member-fold')?.querySelector('.member-name')?.replaceChildren(data.people[person._id].name)
     await refreshFeed(true)
    }
    error.textContent='资料已保存。'
   }
   else{await api('createMember',payload);await familyOpen('members');notice('副号已创建。')}
   drawStats()
  }catch(e){error.textContent=e.message}finally{save.disabled=false}
 }
 return box
}
const coverDefaults=['我们的小家族','家族印记馆','记忆会褪色，但记录的每一笔，都是未来的宝藏。']
function activeCover(){const hero=data.families[data.people[actor]?.family]?.hero;return hero?{...hero,lines:hero.lines.map((line,i)=>i===2&&['每一次记录，都留下一个回望窗口。','记录一次，就多一个回忆窗口。','趁记得清楚，把今天的小事记一笔。'].includes(line)?coverDefaults[2]:i===1&&line==='家族时光馆'?coverDefaults[1]:line)}:{lines:coverDefaults,cover:''}}
function drawCover(){
 const {lines,cover}=activeCover()
 for(const [i,id] of ['familyName','headline','heroLead'].entries())$(id).textContent=lines[i]
 $('heroImage').style.setProperty('--family-cover',cover?'url("'+cover+'")':'')
 $('heroImage').setAttribute('aria-label',cover?'家族自定义封面':'全家福')
}
async function makeCover(file){
 if(!file||!/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(file.type)||file.size>20*1048576)throw Error('请选择 20 MB 以内、浏览器能打开的照片。')
 const url=URL.createObjectURL(file), image=new Image()
 try{
  image.src=url;await image.decode()
  if(!image.naturalWidth||!image.naturalHeight)throw Error('无法读取这张照片')
  const r=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight)), canvas=node('canvas')
  canvas.width=Math.max(1,Math.round(image.naturalWidth*r));canvas.height=Math.max(1,Math.round(image.naturalHeight*r))
  const ctx=canvas.getContext('2d');ctx.fillStyle='#faf8ef';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,canvas.width,canvas.height)
  return canvas.toDataURL('image/jpeg',.90)
 }catch{throw Error('这张照片无法读取，请试试 JPG 或 PNG。')}finally{URL.revokeObjectURL(url)}
}
function coverSettings(){
 const hero=activeCover(), box=node('form',null,'cover-form'), row=node('div',null,'cover-fields'), image=node('div',null,'cover-swatch'), status=node('p','','form-error'), choose=node('input')
 let cover=hero.cover
 const paint=()=>image.style.setProperty('--family-cover',cover?'url("'+cover+'")':'')
 paint()
 choose.type='file';choose.accept='image/*';choose.hidden=true
 const save=node('button','保存封面','primary');save.type='submit'
 choose.onchange=async()=>{const f=choose.files[0];choose.value='';if(!f)return;save.disabled=true;try{cover=await makeCover(f);paint();status.textContent='照片已选好，保存后生效。'}catch(e){status.textContent=e.message}finally{save.disabled=false}}
 const input=[10,7,30].map((max,i)=>{
  const lab=node('label','第 '+(i+1)+' 行'), field=node('input'), count=node('small','','cover-count')
  field.value=hero.lines[i];field.required=true;field.setAttribute('aria-label','第 '+(i+1)+' 行封面文字')
  const tally=bindCount(field,count,max);const check=()=>field.setCustomValidity(tally()?'最多 '+max+' 字':'');field.addEventListener('input',check);check();lab.append(field,count);row.append(lab);return field
 })
 const actions=node('div',null,'inline-actions')
 actions.append(btn('更换封面照片',()=>choose.click()),btn('恢复默认图片',()=>{cover='';paint();status.textContent='保存后恢复默认图片。'},'textbtn'))
 box.append(node('h3','主图和文字'),node('p','只有主号能修改。三行文字沿用网站的字体、大小和位置。','muted'),image,actions,choose,row,status,save)
 box.onsubmit=async e=>{e.preventDefault();save.disabled=true;status.textContent='';try{await api('coverSettings',{lines:input.map(x=>x.value),cover});drawCover();notice('家族封面已更新。');$('familyDialog').close()}catch(e){status.textContent=e.message}finally{save.disabled=false}}
 return box
}
function tagSettings(){
 const family=data.families[data.people[actor].family], box=node('section',null,'tag-admin'), current=family.tags||[], status=node('p','','form-error'), input=node('input'), row=node('form',null,'tag-edit-row'), list=node('div',null,'tag-strip saved-tags'), hint=node('p','','muted')
 let chosen=''
 input.setAttribute('aria-label','标签名称');input.placeholder='输入标签名称';input.required=true
 const count=node('span','','counter tag-count'),tally=bindCount(input,count,24)
 const save=node('button','保存','primary');save.type='submit'
 const remove=btn('删除',async()=>{
  if(!chosen)return;
  if(!(await ask('删除「'+chosen+'」？','原标签会从所有相关记录中移除，但记录不会删除。','删除',true)))return
  try{await api('tagChange',{before:chosen,remove:true});if(category===chosen)category='';await familyOpen('tags');await refreshFeed(true);notice('标签已删除。')}catch(e){status.textContent=e.message}
 },'danger')
 const reset=btn('取消选择',()=>select(''),'textbtn')
 function select(tag){
  chosen=tag;input.value=tag;tally();input.focus();remove.disabled=!tag;reset.hidden=!tag
  hint.textContent=tag?'保存后，新名称会替代原标签；删除会让原标签失效，不会删除记录。':'点击已有标签可以修改或删除。示例：全家福、生日、纪念日。'
  for(const b of list.children)b.setAttribute('aria-pressed',String(b.dataset.tag===tag))
  status.textContent=''
 }
 for(const t of [...current].reverse()){const b=btn(t,()=>select(t),'tag-chip');b.dataset.tag=t;b.setAttribute('aria-pressed','false');list.append(b)}
 if(!current.length)list.append(node('span','还没有标签','muted'))
 hint.textContent='示例：全家福、生日、纪念日。没有预设标签。';remove.disabled=true;reset.hidden=true
 row.append(input,save,remove,count);box.append(node('h3','标签管理'),row,list,hint,reset,status)
 row.onsubmit=async e=>{e.preventDefault();if(save.disabled)return;save.disabled=true;try{await api('tagChange',{before:chosen,after:input.value});if(category===chosen)category='';await familyOpen('tags');await refreshFeed(true);notice('标签已保存。')}catch(e){status.textContent=e.message}finally{save.disabled=false}}
 return box
}

async function familyOpen(section='members'){
 if(account?.role!=='owner')return
 if(typeof section!=='string'||!['members','tags','cover','storage','identity'].includes(section))section='members'
 const el=$('familyDialog'),wrap=$('familyPanel'),nav=node('nav',null,'management-nav'),body=node('div',null,'management-body')
 for(const [key,label] of [['members','家族成员'],['tags','标签管理'],['cover','封面'],['storage','家族空间'],['identity','主号传承']]){
  const b=btn(label,()=>familyOpen(key),key===section?'primary':'quiet');b.setAttribute('aria-pressed',String(key===section));nav.append(b)
 }
 nav.setAttribute('aria-label','家族管理分类')
 $('familyTabs').replaceChildren(nav);wrap.replaceChildren(body);el.scrollTop=0
 if(section==='members'){
  const list=members(), count=list.filter(p=>p.role==='member').length
  body.append(node('h3','家族成员'),node('p','副号 '+count+' / 10。副号可发布记录、查看家族内容，也可编辑或删除自己写的回忆录。','muted'))
  body.append(node('p','每位成员各设一个不同的四位家族号，用自己的昵称和家族号进入。旧的共享号码不再用于登录。','preview-disclaimer'))
  if(count<10){const item=node('details',null,'member-fold');item.append(node('summary','＋ 添加副号'),node('p','副号使用成员昵称和四位家族号进入，只在这个浏览器体验。','preview-disclaimer'),profileForm());body.append(item)}
  for(const p of [...list].sort((a,b)=>Number(b.role==='owner')-Number(a.role==='owner'))){
   const owner=p.role==='owner',item=node('details',null,'member-fold'), head=node('summary',null,'member-summary'+(owner?' is-owner':''))
   head.append(avatarFor(p),node('strong',p.name,'member-name'));if(owner)head.append(node('span','主号','member-role'))
   item.append(head,profileForm(p));body.append(item)
  }
 }else if(section==='tags')body.append(tagSettings())
 else if(section==='cover')body.append(coverSettings())
 else if(section==='identity')window.RiduoIdentity.mount(body,{members:members(),actor})
 else{
  body.append(node('h3','家族空间'),storageContent(),node('p','用满后仍可查看和导出。新增附件前，请先腾出空间。','muted'))
 }
 if(!el.open)el.showModal()
}

const form=$('recordForm')
function lastRecordKind(){
 try{const kind=localStorage.getItem('riduo-last-kind:'+actor);if(Object.hasOwn(labels,kind)&&kind!=='all')return kind==='reference'?'video':kind}catch{}
 return 'photo'
}
function rememberRecordKind(kind){try{localStorage.setItem('riduo-last-kind:'+actor,kind)}catch{}}
const largeText=$('largeText')
function applyReadingMode(on){document.documentElement.classList.toggle('large-reading',on);largeText.setAttribute('aria-pressed',String(on));largeText.textContent=on?'恢复标准字':'大字模式'}
try{applyReadingMode(localStorage.getItem('riduo-large-text')==='1')}catch{applyReadingMode(false)}
largeText.onclick=()=>{const on=largeText.getAttribute('aria-pressed')!=='true';applyReadingMode(on);try{localStorage.setItem('riduo-large-text',on?'1':'0')}catch{}}
const field=name=>form.elements.namedItem(name)
const editorMediaURLs=[]
function mediaTimeline(kind,f,i){
 const media=node(kind);media.preload='metadata';media.playsInline=true
 const url=f.file?URL.createObjectURL(f.file):urlFor(f.key)
 if(f.file)editorMediaURLs.push(url)
 const group=node('div',null,'attachment-timeline'), seek=node('input'), time=node('span','读取时长…','muted'), play=btn('试听',()=>{if(media.paused){stopPlayers();media.play().catch(()=>{time.textContent='无法播放'})}else media.pause()},'textbtn')
 play.textContent=kind==='video'?'预览':'试听';play.setAttribute('aria-label','播放附件 '+(i+1))
 seek.type='range';seek.min=0;seek.max=1;seek.step=.1;seek.value=0;seek.disabled=true;seek.setAttribute('aria-label','附件 '+(i+1)+' 播放进度')
 media.className=kind==='video'?'attachment-preview-video':'attachment-preview-audio';media.hidden=true
 const fmt=x=>Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0')
 const sync=()=>{
  const ok=Number.isFinite(media.duration)&&media.duration>0
  seek.disabled=!ok;seek.max=ok?media.duration:1;seek.value=media.currentTime||0
  time.textContent=ok?fmt(media.currentTime)+' / '+fmt(media.duration):media.error?'读不到时长':'读取时长…'
  play.textContent=media.paused?(kind==='video'?'预览':'试听'):'暂停'
  if(kind==='video'&&!media.paused)media.hidden=false
 }
 for(const ev of ['timeupdate','loadedmetadata','durationchange','pause','play','error','ended'])media.addEventListener(ev,sync)
 seek.oninput=()=>{media.currentTime=+seek.value}
 media.src=url
 group.append(play,seek,time,media);return group
}
function clearEditorMedia(){
 $('filesList').querySelectorAll('video,audio').forEach(x=>{x.pause();x.removeAttribute('src');x.load()})
 for(const url of editorMediaURLs.splice(0))URL.revokeObjectURL(url)
}
function updateReferenceHint(){
 const r=window.RiduoReferences.parse(field('referenceUrl').value)
 $('referenceHint').textContent=r?(r.note||r.label+' · 支持内嵌；实际播放取决于平台和视频权限。'):'支持 YouTube、抖音公开视频长链接和可识别的视频号分享链接。'
}
const photoDraftURLs=new Map()
let movingPhoto=-1
function clearPhotoDraftURLs(){
 for(const url of photoDraftURLs.values())URL.revokeObjectURL(url)
 photoDraftURLs.clear()
}
function movePhotoFile(from,to,swap=false){
 if(from<0||to<0||from>=selected.length||to>=selected.length||from===to)return
 const ordered=selected.slice()
 if(swap)[ordered[from],ordered[to]]=[ordered[to],ordered[from]]
 else ordered.splice(to,0,ordered.splice(from,1)[0])
 movingPhoto=-1;selected=ordered;fileUI();stashDraft()
 $('filesList').querySelector('[data-position="'+to+'"] .photo-tile')?.focus()
}
const keepsLegacyAudio=()=>editing?.type==='audio'&&selected.length===2&&selected.every(f=>!f.file&&editing.media.some(m=>m.key===f.key))
function fileUI(){
 const kind=$('kind').value,cfg=kindLimits[kind],list=$('filesList')
 const videoAttachment=kind==='video'||kind==='reference'
 $('referenceRow').hidden=kind!=='reference';$('addVideoLink').hidden=!videoAttachment;$('addVideoLink').setAttribute('aria-expanded',String(kind==='reference'));$('audioUploadHelp').hidden=kind!=='audio'
 $('fileRow').classList.toggle('video-choices',videoAttachment);$('limits').hidden=!cfg
 if(videoAttachment)$('mediaInput').accept='video/*'
 if(kind==='reference')updateReferenceHint()
 $('fileRow').hidden=!cfg&&!videoAttachment;$('bodyRow').hidden=kind!=='text';if(kind!=='text')errorAt('body','')
 clearEditorMedia()
 if(cfg){
  $('mediaInput').accept={photo:'image/*',video:'video/*',audio:'audio/*'}[kind]
  $('mediaInput').multiple=cfg[0]>1
  $('limits').textContent=kind==='photo'?'最多 9 张，每张 15 MB':kind==='video'?'最多 3 段，每段 100 MB':(selected.length>1?(keepsLegacyAudio()?'旧记录的两段音频可原样保留。':'此草稿有两段音频，请先移除一段。'):'每条一段，最大 50 MB')
 }
 clearPhotoDraftURLs()
 list.classList.toggle('photo-edit',kind==='photo')
 $('chooseFile').hidden=kind==='photo'||kind==='audio'&&selected.length>1
 $('chooseFile').lastChild.textContent=kind==='audio'?'上传音频':videoAttachment?'上传视频':'选择附件'
 const remove=(i)=>{movingPhoto=-1;selected=selected.filter((_,j)=>i!==j);fileUI();stashDraft()}
 if(kind!=='photo'){
  if(kind==='audio'||kind==='video'){
   const isAudio=kind==='audio', label=isAudio?'音频':'视频';
   list.replaceChildren(...selected.map((f,i)=>{
    const row=node('div',null,'attachment-row media-attachment'), title=node('span',null,'attachment-symbol')
    title.setAttribute('role','img');title.setAttribute('aria-label','已添加'+label+' '+(i+1));title.title='已添加'+label+' '+(i+1);title.append(icon(kind))
    const removeFile=btn('移除',()=>remove(i));removeFile.setAttribute('aria-label','移除'+label+' '+(i+1))
    row.append(title,mediaTimeline(kind,f,i),removeFile);return row
   }));return
  }
  list.replaceChildren()
  return
 }
 const tiles=selected.map((f,i)=>{
  const cell=node('div',null,'photo-cell');cell.dataset.position=i
  const tile=btn('',()=>{
   if(movingPhoto>=0&&movingPhoto!==i)movePhotoFile(movingPhoto,i,true)
   else{movingPhoto=movingPhoto===i?-1:i;fileUI();list.querySelector('[data-position="'+i+'"] .photo-tile')?.focus()}
  },'photo-tile')
  tile.setAttribute('aria-label','第 '+(i+1)+' 张照片：选择交换位置');tile.setAttribute('aria-pressed',String(i===movingPhoto))
  const img=node('img');img.alt='';img.src=f.file?URL.createObjectURL(f.file):urlFor(f.key)
  if(f.file)photoDraftURLs.set(f.key,img.src)
  const num=node('span',String(i+1),'photo-order');num.setAttribute('aria-hidden','true')
  tile.append(img,num);tile.draggable=true
  tile.ondragstart=e=>{e.dataTransfer.setData('application/x-riduo-index',String(i));e.dataTransfer.effectAllowed='move'}
  cell.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-riduo-index')){e.preventDefault();e.dataTransfer.dropEffect='move'}}
  cell.ondrop=e=>{const from=e.dataTransfer.getData('application/x-riduo-index');if(from!==''){e.preventDefault();movePhotoFile(Number(from),i)}}
  const x=btn('×',()=>remove(i),'photo-remove');x.setAttribute('aria-label','移除第 '+(i+1)+' 张照片')
  cell.append(tile,x);return cell
 })
 const hint=node('p',movingPhoto<0?'拖动照片调整顺序，或先点一张、再点另一张交换。':'已选第 '+(movingPhoto+1)+' 张，点另一张即可交换。','photo-edit-hint muted');hint.setAttribute('aria-live','polite')
 if(tiles.length<9){
  const add=btn('＋',()=>$('mediaInput').click(),'photo-tile photo-add');add.setAttribute('aria-label','添加照片');tiles.push(add)
 }
 list.replaceChildren(hint,...tiles)
}
function editorTags(checked){
 const choices=[...new Set([...tags(),...(editing?.tags||[])])];$('editorTags').replaceChildren(...choices.map(t=>{
  const label=node('label'),input=node('input');input.type='checkbox';input.value=t;input.checked=checked.includes(t);label.append(input,node('span',t));return label
 }));if(!choices.length)$('editorTags').append(node('p','还没有标签，可以直接发布。主号可在家族管理中添加。','muted'))
}
function previewSummaryColor(){
}

function counts(){
 for(const f of ['title','summary','body'])reflectCount(field(f),$(f+'Count'),TEXT_LIMITS[f])
}
let writingCapsule=false
const recordDateParts=['recordYear','recordMonth','recordDay'].map($)
const syncRecordDate=window.RiduoBirthdays.calendarPicker({
 selects:recordDateParts,value:field('date'),maximum:()=>field('date').max,
 onChange:()=>{updateDateHint();if(!$('dateError').hidden)validateEditor(false,'date');stashDraft()}
})
function updateDateHint(){
 if(writingCapsule){$('editorTitle').textContent=editing?'编辑时间胶囊':'写时间胶囊';$('save').textContent=editing?'保存修改':'封存胶囊';return}
 const el=$('dateHint'),d=field('date').value,past=d&&d<day();el.textContent=past?'补记会插回 '+d+'，不会排到今天。':'默认今天。选择过去的日期，会自动变成补记。';el.classList.toggle('backfill-hint',!!past);if(!editing){$('editorTitle').textContent=past?'补记':'记一笔';$('save').textContent=past?'保存补记':'保存记录'}
}
const draftTimers=new Map()
let draftContext='',draftIntent=''
function chosenTags(){return [...$('editorTags').querySelectorAll('input:checked')].map(el=>el.value)}
const draftFields=['date','title','summary','body','referenceUrl','capsuleRecipient','capsuleOpens']
function localDraft(key){try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}}
function setLocalDraft(key,value){try{if(value)localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key)}catch{}}
function stashDraft(){
 if(!$('editor').open||!draftContext||saving)return
 const key=draftContext, revision=editing?.version||null
 const meta={revision,savedAt:Date.now(),type:$('kind').value,tags:chosenTags(),values:Object.fromEntries(draftFields.map(x=>[x,field(x).value]))}
 setLocalDraft(key,meta)
 clearTimeout(draftTimers.get(key))
 const payload={...meta,selected:[...selected]}
 draftTimers.set(key,setTimeout(()=>{draftTimers.delete(key);queue(()=>writeKey(key,payload)).catch(()=>{})},200))
}
async function clearDraft(key){
 clearTimeout(draftTimers.get(key));draftTimers.delete(key);setLocalDraft(key,null)
 await queue(()=>writeKey(key,undefined)).catch(()=>{})
}
function errorAt(key,text){
 const box=$(key+'Error');if(!box)return
 box.textContent=text;box.hidden=!text
 const control=key==='tag'?$('editorTags').querySelector('input'):key==='attachment'?($('kind').value==='reference'?field('referenceUrl'):$('chooseFile')):key==='date'?recordDateParts[0]:field(key)
 if(control){control.setAttribute('aria-describedby',box.id);if(text)control.setAttribute('aria-invalid','true');else control.removeAttribute('aria-invalid')}
 return control
}
function validateEditor(focus=false,only=null){
 const rules={
  date:writingCapsule?'':!field('date').value?'请选择事情发生的日期。':!validDate(field('date').value)||field('date').value>field('date').max?'请选择范围内的日期。':'',
  capsuleRecipient:writingCapsule&&!field('capsuleRecipient').value?'请选择家人。':'',
  capsuleOpens:writingCapsule&&!(new Date(field('capsuleOpens').value).getTime()>Date.now())?'开封时间必须晚于现在。':'',
  tag:chosenTags().length>20?'最多选择 20 个标签。':'',
  title:!field('title').value.trim()?'请填写标题。':countChars(field('title').value.trim())>TEXT_LIMITS.title?'标题最多 '+TEXT_LIMITS.title+' 字。':'',
  summary:!field('summary').value.trim()?'请填写摘要。':countChars(field('summary').value.trim())>TEXT_LIMITS.summary?'摘要最多 '+TEXT_LIMITS.summary+' 字。':'',
  body:$('kind').value==='text'&&countChars(field('body').value.trim())>TEXT_LIMITS.body?'文字正文最多 '+TEXT_LIMITS.body+' 字。':$('kind').value==='text'&&!field('body').value.trim()?'请填写文字正文。':'',
  attachment:$('kind').value==='reference'&&!window.RiduoReferences.parse(field('referenceUrl').value)?'请粘贴支持的视频链接。':kindLimits[$('kind').value]&&!selected.length?'请添加附件。':$('kind').value==='audio'&&selected.length>1&&!keepsLegacyAudio()?'每条记录只能添加一段音频，请先移除多余的音频。':''
 }
 let first=null
 for(const [key,msg] of Object.entries(rules)){if(only&&key!==only)continue;const control=errorAt(key,msg);if(msg&&!first)first=control}
 if(first&&focus)first.focus()
 return !Object.values(rules).some(Boolean)
}
function yesterday(){
 const d=new Date();d.setDate(d.getDate()-1);return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
}
async function openEditor(opts={}){
 if(!canWrite()||$('editor').open)return
 stopPlayers();editorGeneration++;editing=opts.record||null;backfill=false;writingCapsule=!!(opts.capsule||editing?.capsule)
 draftIntent=editing?'edit-'+editing.id:writingCapsule?'capsule':backfill?'past':'today'
 draftContext='riduo-draft:'+actor+':'+draftIntent
 const key=draftContext,generation=editorGeneration
 movingPhoto=-1;form.reset();for(const n of ['date','tag','title','summary','body','attachment','capsuleRecipient','capsuleOpens'])errorAt(n,'')
 $('recordDateFields').hidden=writingCapsule;$('capsuleFields').hidden=!writingCapsule
 field('capsuleRecipient').replaceChildren(new Option('选择家人',''),...members().map(p=>new Option(p.name+(p._id===actor?'（自己）':''),p._id)))
 if(editing?.capsule){
  field('capsuleRecipient').value=editing.capsule.recipient
  const opens=new Date(editing.capsule.opensAt)
  const pad=v=>String(v).padStart(2,'0')
  field('capsuleOpens').value=opens.getFullYear()+'-'+pad(opens.getMonth()+1)+'-'+pad(opens.getDate())+'T'+pad(opens.getHours())+':'+pad(opens.getMinutes())+':'+pad(opens.getSeconds())
 }
 $('save').textContent='保存记录';$('formError').textContent=''
 $('editorTitle').textContent=editing?'编辑记录':backfill?'补记过去':'记一笔'
 $('recordAuthor').textContent=editing?.name||data.people[actor]?.name||'家人'
 setEditorKind(editing?.type||lastRecordKind())
 field('date').max=editing?.date>day()?editing.date:day()
 field('date').value=editing?.date||field('date').max
 field('title').value=editing?.title||'';field('summary').value=editing?.summary||''
 field('body').value=editing?.body||'';field('referenceUrl').value=editing?.referenceUrl||''
 editorTags(editing?.tags||(category?[category]:[]));counts();updateDateHint()
 selected=editing?.media.map(m=>({key:m.key,name:m.name||''}))||[]
 const meta=localDraft(key)
 let stored
 try{const conn=await connect();stored=await requestToPromise(conn.transaction('state').objectStore('state').get(key))}catch{}
 if(generation!==editorGeneration)return
 const restored=meta||stored
 if(restored&&restored.revision===(editing?.version||null)){
  for(const x of draftFields){if(x!=='date'||editing||restored.values.title||restored.values.summary||restored.values.body||stored?.selected?.length) field(x).value=restored.values[x]??field(x).value}
  if(Object.hasOwn(labels,restored.type)&&restored.type!=='all')setEditorKind(restored.type)
  editorTags(restored.tags||[])
  if(stored?.revision===(editing?.version||null)&&stored?.type===restored.type&&(!meta||stored.savedAt===meta.savedAt))selected=stored.selected||selected
  else if(editing?.type!==restored.type)selected=[]
 }
 kindBefore=$('kind').value;if(!validDate(field('date').value))field('date').value=field('date').max;syncRecordDate();previewSummaryColor();counts();updateDateHint();fileUI();$('editor').showModal()
}
function addFiles(files){
 const kind=$('kind').value, cfg=kindLimits[kind]
 if(!cfg||!files.length||kind==='audio'&&selected.length>1)return
 for(const f of files){
  if(f.size>window.RiduoBackup.uploadBytes(kind)){$('formError').textContent='附件太大，单个最多 '+cfg[1]+' MB。';return}
  if(!f.size||!window.RiduoBackup.supports(kind,f.type)){
   $('formError').textContent=kind==='photo'?'请选非空图片，例如 JPEG、PNG 或 WebP。':kind==='video'?'请选非空视频，例如 MP4 或 MOV。':'请选非空音频，例如 MP3、M4A 或 WAV。';return
  }
 }
 if((cfg[0]>1?selected.length:0)+files.length>cfg[0]){$('formError').textContent='这条记录最多 '+cfg[0]+' 个附件，请移除或少选一些。';return}
 $('formError').textContent=''
 movingPhoto=-1;const list=files.map(f=>({key:newId(),file:f,name:f.name||''}))
 selected=cfg[0]>1?selected.concat(list):list;fileUI();errorAt('attachment','');stashDraft()
}
document.addEventListener('click',e=>{for(const menu of document.querySelectorAll('.entry-menu[open]'))if(!menu.contains(e.target))menu.open=false})
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=document.activeElement?.closest('.entry-menu[open]');if(menu){menu.open=false;menu.querySelector('summary').focus()}}})
$('actor').onchange=async()=>{
 editorGeneration++
 for(const name of ['photoDialog','familyDialog'])if($(name).open)$(name).close()
 actor=$('actor').value;current='all';category='';search='';$('search').value='';await refresh()
}
$('familyBtn').onclick=familyOpen
$('profileJump').onclick=()=>familyOpen('members')
$('exportBackup').onclick=()=>downloadBackup()
$('importBackup').onclick=()=>$('backupFile').click()
$('backupFile').onchange=()=>{const file=$('backupFile').files[0];$('backupFile').value='';if(file)restoreBackup(file)}
$('category').onchange=()=>{category=$('category').value;refreshFeed(true)}
$('more').onclick=()=>refreshFeed(false)
$('heroNew').prepend(icon('plus'));$('chooseFile').prepend(icon('plus'))
$('heroNew').onclick=()=>openEditor()
$('writeCapsule').onclick=()=>openEditor({capsule:true})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)clockCapsules()})
$('pastToday').onclick=()=>{
 const family=data.people[actor]?.family
 if(!family)return
 stopPlayers()
 const people=new Map(Object.entries(data.people))
 const rows=Object.values(data.records).filter(r=>r.family===family&&!capsuleSealed(r)).map(r=>currentBylines(r,people))
 window.RiduoMoments.openHistory({rows,today:day(),render:(r,card)=>{
  renderContent({...r,media:r.media.map(key=>({key,url:urlFor(key)}))},card)
 }})
}
$('openYearbook').onclick=()=>{
 const family=data.people[actor]?.family;if(!family)return
 stopPlayers();const people=new Map(Object.entries(data.people))
 window.RiduoYearbook.open({records:Object.values(data.records).filter(r=>r.family===family&&!capsuleSealed(r)).map(r=>currentBylines(r,people)),resolveMedia:urlFor,subject:'家族印记馆'})
}
field('referenceUrl').addEventListener('input',()=>{updateReferenceHint();if(!$('attachmentError').hidden)validateEditor(false,'attachment')})
$('editCover').onclick=()=>familyOpen('cover')
function dismissMemo(e){
 for(const f of document.querySelectorAll('.comment-form:not([hidden])'))if(!f.contains(e.target))f.closest('.comments')?.closeMemo?.()
}
document.addEventListener('pointerdown',dismissMemo,true)
document.addEventListener('click',dismissMemo,true)
const popovers='.entry-menu[open],.memo-menu[open],.rid-video-speed[open]'
document.addEventListener('pointerdown',e=>{for(const m of document.querySelectorAll(popovers))if(!m.contains(e.target))m.open=false},true)
document.addEventListener('click',e=>{for(const m of document.querySelectorAll(popovers))if(!m.contains(e.target))m.open=false},true)
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented){const q=[...document.querySelectorAll(popovers)];if(q.length){for(const m of q)m.open=false;q.find(m=>m.contains(e.target))?.querySelector('summary')?.focus()}}})

$('clear').onclick=clearFilters
$('search').oninput=()=>{search=$('search').value;stopPlayers();drawFeed()}
$('photoPrev').onclick=()=>movePhoto(-1)
$('photoNext').onclick=()=>movePhoto(1)
$('photoDialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();movePhoto(-1)}else if(e.key==='ArrowRight'){e.preventDefault();movePhoto(1)}})
document.querySelectorAll('[data-info]').forEach(b=>b.onclick=()=>{
 const label=b.dataset.info
 const entries={
  关于:'日多把一家人散落的照片、文字、视频和声音按发生日期放回同一条时间轴。好友版是可操作的样板，不是正式存档空间。',
  帮助:'点「记一笔」默认今天，选以前的日期自动补记。填写标题和摘要，标签可选。切换类型或点标签能缩小查找范围。',
  隐私:'这是独立的设计预览，示例家庭为虚构内容。试用记录、草稿和附件留在当前浏览器，不会因转发链接而共享。请用测试素材，不要用它保存唯一一份的重要资料。',
  反馈:'请把问题发给邀请你试用的人，写上设备、浏览器、体验身份和操作步骤。截图有帮助，但请先遮住真实姓名、联系方式或家庭照片。',
  素材鸣谢:'站内示例音频为原创铃音。以下是实拍摄影和视频的来源。'
 }
 $('infoTitle').textContent=label
 const content=$('infoBody');content.replaceChildren(node('p',entries[label]))
 const more={
  关于:['体验时可在页头切换主号和副号。真实跨设备家族共享尚未上线。'],
  帮助:['一条最多 9 张照片、3 段视频或 1 段音频。完整记录直接显示在卡片上，下方直接展示回忆录，每人在每条记录下最多写 3 条，每条最多 140 字。','误删后可在 8 秒内撤销。已填写的草稿优先在本浏览器恢复。'],
  隐私:['清理本站浏览数据会清除试用记录；不要在没有备份的情况下这样做。可在「家族概览 → 记录备份」导出记录和附件；备份文件不加密，请妥善保管。应用尚不提供跨设备同步。'],
  反馈:['保存遇到问题时，可先试「重试保存」。如仍不行，请先保留原标签页，再反馈提示内容。']
 }
 for(const paragraph of more[label]||[])content.append(node('p',paragraph))
 if(label==='素材鸣谢')for(const [title,url,lic,lurl] of [
  ['公园照片：Alex Wong（已缩放）','https://commons.wikimedia.org/wiki/File:Bishan-Ang_Mo_Kio_Park,_Singapore_(Unsplash).jpg','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/'],
  ['实拍日落：Johann Mynhardt（节选、转码）','https://commons.wikimedia.org/wiki/File:Free_HD_Stock_Video_-_Time_lapse_sunset_(see_description_for_HQ_download).webm','CC BY 3.0','https://creativecommons.org/licenses/by/3.0/']
 ]){
  const line=node('p'), a=node('a',title), l=node('a',lic);a.href=url;l.href=lurl
  a.target=l.target='_blank';a.rel=l.rel='noopener';line.append(a,' · ',l);content.append(line)
 }
 $('infoDialog').showModal()
})
function setEditorKind(kind){
 $('kind').value=kind
 $('editorKind').value=kind==='reference'?'video':kind
}
async function changeEditorKind(next){
 if(next===kindBefore)return true
 if(selected.length){
  setEditorKind(kindBefore)
  if(!(await ask('更换附件方式？','当前附件会从编辑表单中移除，保存后才会更新原记录。','继续更换')))return false
 }
 setEditorKind(next);kindBefore=next;selected=[];fileUI();errorAt('attachment','');errorAt('body','');stashDraft()
 return true
}
$('editorKind').onchange=()=>changeEditorKind($('editorKind').value)
$('addVideoLink').onclick=async()=>{if(await changeEditorKind('reference'))field('referenceUrl').focus()}
$('chooseFile').onclick=async()=>{if($('kind').value==='reference'&&!(await changeEditorKind('video')))return;$('mediaInput').click()}
$('editorTags').addEventListener('change',()=>{if(!$('tagError').hidden)validateEditor(false,'tag')})
for(const n of ['title','summary','body','date'])field(n).addEventListener('input',()=>{if(!$(n+'Error').hidden)validateEditor(false,n)})
form.addEventListener('input',event=>{if(!['mediaInput','editorKind'].includes(event.target.id))stashDraft()})
form.addEventListener('change',event=>{if(!['mediaInput','editorKind'].includes(event.target.id))stashDraft()})

$('mediaInput').onchange=()=>{addFiles([...$('mediaInput').files]);$('mediaInput').value=''}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(!saving)$(b.dataset.close).close()})
$('editor').addEventListener('cancel',e=>{if(saving)e.preventDefault()})
$('editor').addEventListener('close',()=>{if(!$('editor').open){clearEditorMedia();clearPhotoDraftURLs()}})
for(const f of ['title','summary','body'])field(f).addEventListener('input',counts)
form.onsubmit=async e=>{
 e.preventDefault()
 if(saving)return
 if(!validateEditor(true))return
 const chosen=chosenTags()
 stashDraft();saving=true;$('save').disabled=true;$('formError').textContent=''
 try{
  // A large draft and its final record can briefly double browser storage.
  // Keep the editor and text draft intact, but release the duplicate draft bytes first.
  if(selected.some(f=>f.file?.size>=24000000)&&draftContext){
   clearTimeout(draftTimers.get(draftContext));draftTimers.delete(draftContext)
   await queue(()=>writeKey(draftContext,undefined))
  }
  staged=new Map(selected.filter(f=>f.file).map(f=>[f.key,f.file]))
  const opening=writingCapsule?new Date(field('capsuleOpens').value):null
  const opensDate=opening?field('capsuleOpens').value.slice(0,10):null
  await api('save',{record:{capsule:opening?{recipient:field('capsuleRecipient').value,opensAt:opening.toISOString()}:null,id:editing?.id,version:editing?.version,typeChangeConfirmed:!!editing&&editing.type!==$('kind').value,birthday:editing?.birthday||null,type:$('kind').value,referenceUrl:field('referenceUrl').value,date:opensDate||field('date').value,calendar:!opening&&editing?.date===field('date').value&&editing?.calendar==='lunar'?'lunar':'solar',title:field('title').value,summary:field('summary').value,summaryColor:'sea',body:$('kind').value==='text'?field('body').value:'',tags:chosen,isBackdated:!opening&&field('date').value<day(),media:selected.map(f=>f.key),mediaNames:[]}})
  if(!editing&&!opening)rememberRecordKind($('kind').value);await clearDraft(draftContext);$('editor').close();category='';if(opening)current='all';await refreshFeed(true);notice(opening?(editing?'时间胶囊已更新。':'时间胶囊已封存，到点自动开封。'):editing?'记录已更新。':field('date').value<day()?'已按事情发生的日期补入时间轴。':'已保存到这个浏览器。')
 }catch(error){
  $('formError').textContent=error.message==storageError?storageError:/^[㐀-鿿]/.test(error.message||'')?error.message:'保存没有完成。内容还在，请重试。'
  $('save').textContent='重试保存'
 }
 finally{saving=false;staged.clear();$('save').disabled=false}
}
async function removeRecord(record){
 if(saving||!record.canEdit)return
 if(!(await ask('删除「'+(record.title||'无标题记录')+'」？','删除后会从时间轴移除，8 秒内可以撤销。','删除记录',true)))return
 saving=true
 try{
  const id=record.id, identity=actor, row=copy(data.records[id])
  const files=Object.fromEntries((row?.media||[]).filter(k=>data.blobs[k]).map(k=>[k,data.blobs[k]]))
  await api('remove',{id,version:record.version});await refreshFeed(true)
  const expires=Date.now()+8000
  notice('已移除这条记录。',async()=>{
   try{
    await queue(async()=>{
     const person=data.people[identity]
     if(actor!==identity||Date.now()>=expires||person?.status!=='active'||person.canPost===false||person.family!==row?.family||data.records[id]||(person.role!=='owner'&&row.author!==identity))throw Error('撤销已过期或当前身份无权恢复。')
     const before=copy(data)
     try{put('records',id,row);Object.assign(data.blobs,files);await persist()}catch(e){data=before;await recoverFromConflict(e);throw e}
    })
    await refreshFeed(true);notice('已恢复这条记录。')
   }catch(e){notice(e.message)}
  })
 }
 catch(e){notice(e.message)}finally{saving=false}
}
;(async()=>{
 let blocked=false
 try{await readDB()}catch(_){blocked=true}
 try{await refresh();if(new URLSearchParams(location.search).get('register')==='1')window.RiduoIdentity.openRegistration();if(blocked)notice('暂时未能读取本机记录，先显示示例。保存时会重新连接。')}
 catch(e){notice(e.message)}
})()

})()
