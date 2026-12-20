;(function(root){
'use strict'
function parse(input){
 if(typeof input!=='string'||input.length>2400)return null
 const match=input.trim().match(/https:\/\/[^\s<>"'，。！？、；）】]+/i)
 if(!match)return null
 let u;try{u=new URL(match[0])}catch{return null}
 if(u.protocol!=='https:'||u.username||u.password||u.port)return null
 const h=u.hostname,p=u.pathname
 if(['youtu.be','youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(h)){
  const id=h==='youtu.be'?p.split('/')[1]:p==='/watch'?u.searchParams.get('v'):p.match(/^\/(?:shorts|embed|live)\/([^/]+)\/?$/)?.[1]
  if(/^[\w-]{11}$/.test(id||''))return {label:'YouTube',url:'https://www.youtube.com/watch?v='+id,embed:'https://www.youtube-nocookie.com/embed/'+id}
 }
 if(['www.douyin.com','douyin.com','v.douyin.com','open.douyin.com'].includes(h)){
  const id=h==='open.douyin.com'&&p==='/player/video'?u.searchParams.get('vid'):p.match(/^\/(?:share\/)?video\/(\d{10,24})\/?$/)?.[1]
  if(/^\d{10,24}$/.test(id||''))return {label:'抖音',url:'https://www.douyin.com/video/'+id,embed:'https://open.douyin.com/player/video?vid='+id+'&autoplay=0',portrait:true}
  if(h==='v.douyin.com'&&/^\/[\w-]{2,64}\/?$/.test(p))return {label:'抖音短链接',url:u.origin+p,note:'短链接暂不能直接内嵌。可改用抖音电脑版的视频页面链接。'}
 }
 if(['channels.weixin.qq.com','weixin.qq.com'].includes(h)&&/^\/(?:web\/pages\/finder|finder|platform\/video|sph|s)\//.test(p)&&p.length>4)
  return {label:'微信视频号',url:u.origin+p+u.search,note:'当前没有可验证的微信视频号网页内嵌播放器。可保留引用，或如有原文件，使用「视频」上传。'}
 return null
}
function card(input){
 const ref=parse(input);if(!ref)return null
 const el=(t,text,cls)=>{const e=document.createElement(t);if(text)e.textContent=text;if(cls)e.className=cls;return e}
 const box=el('section',null,'rid-reference'),head=el('div',null,'ref-head')
 head.append(el('strong',ref.label));box.append(head)
 if(!ref.embed){box.append(el('p','平台不支持站内播放此视频。','muted'));return box}
 const area=el('div',null,'ref-player'+(ref.portrait?' ref-portrait':''))
 const frame=el('iframe');frame.title=ref.label+' 视频播放器';frame.src=ref.embed
 frame.loading='lazy';frame.allowFullscreen=true
 frame.referrerPolicy='strict-origin-when-cross-origin'
 frame.allow='encrypted-media; picture-in-picture; fullscreen'
 area.append(frame);box.append(area);return box
}
root.RiduoReferences={parse,card}
if(typeof module==='object'&&module.exports)module.exports={parse}
})(typeof window==='object'?window:globalThis)
