;(function(root){
'use strict'
function beginHold({getStream,Recorder,makeFile,limit=50000000,onState=()=>{},onFile=()=>{},onError=()=>{}}){
 let session=null
 const closeTracks=stream=>stream?.getTracks().forEach(t=>t.stop())
 function clear(s){
  clearTimeout(s.maxTime);closeTracks(s.stream)
  if(session===s){session=null;onState('idle')}
 }
 function stop(cancel=false){
  const s=session;if(!s)return
  s.ended=true;s.cancelled||=cancel
  if(!s.rec){clear(s);return}
  try{if(s.rec.state!=='inactive')s.rec.stop()}catch{clear(s);if(!cancel)onError('录音停止失败，请重试。')}
 }
 async function start(){
  if(session)return
  const s={ended:false,cancelled:false,chunks:[],size:0};session=s;onState('asking')
  try{
   s.stream=await getStream()
   if(s.ended||session!==s){closeTracks(s.stream);return}
   const formats=['audio/mp4','audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus']
   const format=formats.find(t=>Recorder.isTypeSupported?.(t))
   const r=new Recorder(s.stream,format?{mimeType:format}:undefined);s.rec=r
   r.ondataavailable=e=>{
    if(!e.data?.size||s.cancelled)return
    s.size+=e.data.size
    if(s.size>limit){s.cancelled=true;onError('录音不能超过 50 MB。请缩短后重录。');stop(true);return}
    s.chunks.push(e.data)
   }
   r.onerror=()=>{s.cancelled=true;clear(s);onError('录音中断了，请重试或上传音频。')}
   r.onstop=()=>{
    if(session!==s){closeTracks(s.stream);return}
    const mime=r.mimeType||s.chunks[0]?.type||format
    clear(s)
    if(s.cancelled)return
    if(!mime||!s.chunks.length){onError('录音太短，请按住稍久一点。');return}
    const ext=/mp4/i.test(mime)?'m4a':/ogg/i.test(mime)?'ogg':'webm'
    onFile(makeFile(s.chunks,'日多录音.'+ext,mime))
   }
   r.start(200);onState('recording')
   s.maxTime=setTimeout(()=>stop(),10*60*1000)
  }catch(e){clear(s);if(!s.ended)onError(e?.name==='NotAllowedError'?'没有麦克风权限。允许后，再按住录音。':'当前无法录音，请检查麦克风，或选择上传音频。')}
 }
 return {start,stop,busy:()=>!!session}
}
root.RiduoRecorder={beginHold}
if(typeof module==='object'&&module.exports)module.exports={beginHold}
})(typeof window==='object'?window:globalThis)
