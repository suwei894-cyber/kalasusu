/* Local-only video player and representative poster. No media is uploaded. */
;(function(g){
'use strict'
const svgNS='http://www.w3.org/2000/svg'
const fullscreenPath='M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5'
const posterCache=new Map()
const jobs=[]
let workers=0
function el(tag, cls, value){
 const node=document.createElement(tag)
 if(cls)node.className=cls
 if(value!=null)node.textContent=value
 return node
}
function clock(s){
 if(!Number.isFinite(s)||s<0)return '—:—'
 const t=Math.floor(s), min=Math.floor(t/60), ss=String(t%60).padStart(2,'0')
 return min<60?min+':'+ss:Math.floor(min/60)+':'+String(min%60).padStart(2,'0')+':'+ss
}
function frameTimes(duration){
 if(!Number.isFinite(duration)||duration<=0)return []
 return [.03,.12,.24,.39,.54,.68,.81,.92,.98].map(f=>Math.min(duration-.001,Math.max(0,duration*f))).filter((v,i,a)=>v>=0&&(i===0||v-a[i-1]>.025))
}
function scorePixels(data, width, height){
 let sum=0,squares=0,dark=0,bright=0,detail=0,color=0,last=0
 for(let y=0;y<height;y++){
  for(let x=0;x<width;x++){
   const i=(y*width+x)*4,r=data[i],g=data[i+1],b=data[i+2], l=.2126*r+.7152*g+.0722*b
   sum+=l;squares+=l*l
   if(l<19)dark++
   if(l>239)bright++
   if(x)detail+=Math.abs(l-last)
   color+=Math.max(r,g,b)-Math.min(r,g,b);last=l
  }
 }
 const n=Math.max(1,width*height), avg=sum/n
 const deviation=Math.sqrt(Math.max(0,squares/n-avg*avg))
 return deviation*.45+detail/n*.8+color/n*.12-Math.abs(avg-132)*.13-(dark/n*75+bright/n*48)
}
function usableFrame(data){
 let visible=0
 for(let i=0;i<data.length;i+=4)if(Math.max(data[i],data[i+1],data[i+2])>=30)visible++
 return visible>=data.length/4*.07
}
function waitFor(media, name, fn, ms){
 return new Promise((resolve,reject)=>{
  let timer
  function clear(){clearTimeout(timer);media.removeEventListener(name,done);media.removeEventListener('error',fail)}
  function done(){clear();resolve()}
  function fail(){clear();reject(new Error('video frame unavailable'))}
  media.addEventListener(name,done,{once:true})
  media.addEventListener('error',fail,{once:true})
  timer=setTimeout(fail,ms)
  try{fn()}catch{fail()}
 })
}
async function choosePoster(url){
 const source=el('video')
 source.muted=true;source.playsInline=true;source.preload='auto'
 const sample=el('canvas'), output=el('canvas')
 sample.width=48;sample.height=36
 const sampleCtx=sample.getContext('2d',{willReadFrequently:true}), outputCtx=output.getContext('2d')
 if(!sampleCtx||!outputCtx)return ''
 try{
  await waitFor(source,'loadedmetadata',()=>{source.src=url},4000)
  if(!source.videoWidth||!source.videoHeight)return ''
  const scale=Math.min(1,640/Math.max(source.videoWidth,source.videoHeight))
  output.width=Math.max(1,Math.round(source.videoWidth*scale));output.height=Math.max(1,Math.round(source.videoHeight*scale))
  let best=-Infinity,poster=''
  for(const t of frameTimes(source.duration)){
   try{
    await waitFor(source,'seeked',()=>{source.currentTime=t},1100)
    if(source.readyState<2)continue
    sampleCtx.drawImage(source,0,0,sample.width,sample.height)
    const pixels=sampleCtx.getImageData(0,0,sample.width,sample.height).data
    if(!usableFrame(pixels))continue
    const score=scorePixels(pixels,sample.width,sample.height)
    if(score>best){
     outputCtx.drawImage(source,0,0,output.width,output.height)
     poster=output.toDataURL('image/jpeg',.78)
     best=score
    }
   }catch{}
  }
  return poster
 }catch{return ''}
 finally{source.removeAttribute('src');source.load()}
}
function pump(){
 while(workers<2&&jobs.length){
  const {url,resolve}=jobs.shift();workers++
  choosePoster(url).then(resolve,()=>resolve('')).finally(()=>{workers--;pump()})
 }
}
function posterFor(url){
 if(!posterCache.has(url)){
  if(posterCache.size>=36)posterCache.delete(posterCache.keys().next().value)
  posterCache.set(url,new Promise(resolve=>{jobs.push({url,resolve});pump()}))
 }
 return posterCache.get(url)
}
const observers=new WeakMap()
const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const entry of entries){
  if(!entry.isIntersecting)continue
  observer.unobserve(entry.target);const load=observers.get(entry.target);observers.delete(entry.target)
  if(entry.target.isConnected)load?.()
 }
},{rootMargin:'180px'}):null
function icon(path){
 const svg=document.createElementNS(svgNS,'svg'), line=document.createElementNS(svgNS,'path')
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
 line.setAttribute('d',path);line.setAttribute('fill','none');line.setAttribute('stroke','currentColor')
 line.setAttribute('stroke-width','1.8');line.setAttribute('stroke-linecap','round');line.setAttribute('stroke-linejoin','round')
 svg.append(line);return svg
}
function make(url){
 const box=el('div','custom-player video rid-video'), frame=el('div','rid-video-frame')
 const media=el('video');media.preload='metadata';media.playsInline=true;media.src=url
 const poster=el('img','rid-video-poster');poster.alt='';poster.hidden=true
 const preview=el('div','rid-video-cover')
 preview.append(poster)
 const toggle=el('button','rid-video-toggle');toggle.type='button';toggle.setAttribute('aria-label','播放视频')
 const glyph=el('span','rid-video-icon','▶');glyph.setAttribute('aria-hidden','true');toggle.append(glyph)
 const full=el('button','rid-video-full');full.type='button';full.setAttribute('aria-label','全屏播放');full.title='全屏播放';full.append(icon(fullscreenPath))
 full.hidden=!((document.fullscreenEnabled&&box.requestFullscreen)||media.webkitEnterFullscreen)
 const strip=el('div','rid-video-info'), timer=el('span','rid-video-time','—:—')
 const speed=el('details','rid-video-speed'), speedLabel=el('summary','rid-video-speed-label','倍速')
 const levels=el('div','rid-video-speed-options')
 for(const n of [1,1.5,3,10]){
  const choice=el('button','rid-video-rate',n+'×');choice.type='button';choice.setAttribute('aria-pressed',String(n===1))
  choice.onclick=()=>{
   try{
    const old=media.playbackRate
    media.playbackRate=n
    if(Math.abs(media.playbackRate-n)>.001){media.playbackRate=old;throw new Error('unsupported rate')}
    err.textContent=''
    speedLabel.textContent=n===1?'倍速':n+'×'
    for(const item of levels.children)item.setAttribute('aria-pressed',String(item===choice))
   }catch{err.textContent='此浏览器不支持 '+n+' 倍速，原速度保持不变。'}
   speed.open=false;speedLabel.focus()
  }
  levels.append(choice)
 }
 const err=el('span','rid-video-error');err.setAttribute('role','status')
 speed.append(speedLabel,levels);strip.append(timer,speed)
 function update(){
  const started=!media.paused&&!media.ended
  box.classList.toggle('is-playing',started)
  toggle.setAttribute('aria-label',started?'暂停视频':'播放视频')
  glyph.textContent=started?'Ⅱ':'▶'
  timer.textContent=started?clock(media.currentTime)+' / '+clock(media.duration):clock(media.duration)
  speed.hidden=!Number.isFinite(media.duration)
 }
 function aspect(){
  if(!media.videoWidth||!media.videoHeight)return
  const r=media.videoWidth/media.videoHeight
  box.classList.toggle('portrait',r<1)
  box.style.setProperty('--frame-ratio',String(r))
  box.style.setProperty('--frame-width',Math.min(680,Math.round(r*480))+'px')
 }
 toggle.onclick=()=>{
  err.textContent=''
  if(media.paused||media.ended)media.play().catch(()=>{err.textContent='无法播放，请重试或检查视频格式。'})
  else media.pause()
 }
 full.onclick=async()=>{
  try{
   if(document.fullscreenElement){await document.exitFullscreen();return}
   if(typeof box.requestFullscreen==='function'&&document.fullscreenEnabled){await box.requestFullscreen();return}
   if(media.webkitEnterFullscreen){if(media.paused)media.play().catch(()=>{});media.webkitEnterFullscreen();return}
   err.textContent='此浏览器不支持全屏播放。'
  }catch{err.textContent='此浏览器暂时无法切换全屏。'}
 }
 media.addEventListener('play',()=>{
  box.classList.add('has-played')
  document.querySelectorAll('audio,video').forEach(other=>{if(other!==media)other.pause()})
  update()
 })
 media.addEventListener('error',()=>{err.textContent='当前浏览器无法播放这个视频。';update()})
 for(const e of ['loadedmetadata','resize'])media.addEventListener(e,aspect)
 for(const e of ['loadedmetadata','durationchange','play','playing','pause','ended','timeupdate'])media.addEventListener(e,update)
 frame.append(media,preview,toggle,full);box.append(frame,strip,err)
 const setPoster=src=>{if(!src)return;poster.onload=()=>{poster.hidden=false;preview.classList.add('has-poster')};poster.src=src;media.poster=src}
 if(url==='sunset.mp4')setPoster('sunset.jpg')
 else{const load=()=>posterFor(url).then(setPoster);if(observer){observers.set(box,load);observer.observe(box)}else load()}
 update();return box
}
const api={make,frameTimes,scorePixels,usableFrame,clock}
g.RiduoVideo=api
if(typeof module==='object'&&module.exports)module.exports=api
})(typeof window==='object'?window:globalThis)
