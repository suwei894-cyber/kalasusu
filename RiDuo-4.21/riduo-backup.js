;(function(root){
'use strict'
const MB=1048576, MAX_LEGACY=160*MB, MAX_BYTES=1024*MB, MAX_HEAD=8*MB
const definitions={
 photo:{max:9,bytes:15000000,mime:/^image\/(jpeg|png|webp|gif|avif|bmp|heic|heif)$/i},
 video:{max:4,bytes:100*MB,mime:/^video\/(mp4|webm|quicktime|ogg|x-m4v|mpeg)$/i},
 audio:{max:2,bytes:50000000,mime:/^audio\/(mpeg|mp3|mp4|x-m4a|aac|wav|x-wav|wave|webm|ogg|flac|x-flac|3gpp|opus)$/i}
}
const samples={photo:['park.webp','hills.svg'],video:['sunset.mp4','sample.mp4'],audio:['chime.mp3']}
const clean=(v,max)=>typeof v==='string'?Array.from(v.trim()).slice(0,max).join(''):''
const keyOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v)
const timesafe=t=>Number.isFinite(Date.parse(t))?new Date(t).toISOString():''
function ensure(ok,message){if(!ok)throw Error(message)}
function encode(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('无法读取附件。'));reader.readAsDataURL(blob)})}
async function build(source,records,blobs,compact=false){
 const assets=Object.create(null), out=[], parts=[]
 let total=0
 for(const r of records){
  if(r.capsule&&Date.parse(r.capsule.opensAt)>Date.now())continue
  const d=definitions[r.type]
  if(d)for(const key of r.media||[]){
   if(Object.hasOwn(assets,key))continue
   if(samples[r.type].includes(key)){assets[key]={sample:key};continue}
   const file=blobs[key]
   ensure(file instanceof Blob,'有附件缺失，未生成不完整的备份。')
   ensure(d.mime.test(file.type.split(';')[0]),'备份里有不支持的附件类型，未生成不完整的备份。')
   const size=file.size, format=file.type.split(';')[0].toLowerCase(), offset=total
   ensure(size>0&&size<=d.bytes,'有附件超过单个文件限制。')
   total+=size;ensure(total<=(compact?MAX_BYTES:110*MB),'本次备份附件太大，请从记录菜单分批下载。')
   assets[key]=compact?{format,offset,size}:{format,data:await encode(file)}
   if(compact)parts.push(file)
  }
  out.push({id:r._id,capsule:r.capsule?{opensAt:r.capsule.opensAt,recipient:r.capsule.recipient}:null,type:r.type,referenceUrl:r.type==='reference'?(root.RiduoReferences?.parse(r.referenceUrl)?.url||''):'',date:r.date,calendar:r.calendar==='lunar'?'lunar':'solar',title:r.title,summary:r.summary||'',summaryColor:r.summaryColor||'black',body:r.type==='text'?r.body||'':'',media:r.media||[],mediaNames:(r.media||[]).map((_,i)=>clean(r.mediaNames?.[i],120)),tags:root.riduoLogic.tagsFor(r),comments:r.comments||[],name:r.name,author:r.author,createdAt:r.createdAt,isBackdated:r.isBackdated===true})
 }
 const index={format:'riduo-family-records',version:compact?2:1,source,createdAt:new Date().toISOString(),records:out,assets}
 if(!compact)return index
 const bytes=new TextEncoder().encode(JSON.stringify(index))
 ensure(bytes.length<=MAX_HEAD,'记录数量太多，请分批备份。')
 const prefix=new Uint8Array(12)
 prefix.set(new TextEncoder().encode('RIDUO002'));new DataView(prefix.buffer).setUint32(8,bytes.length)
 return new Blob([prefix,bytes,...parts],{type:'application/octet-stream'})
}
async function parse(file){
 ensure(file&&file.size<=MAX_BYTES+MAX_HEAD+12,'请选择有效的日多备份。')
 let raw, start=0
 const prefix=await file.slice(0,12).arrayBuffer()
 if(new TextDecoder().decode(prefix.slice(0,8))==='RIDUO002'){
  ensure(prefix.byteLength===12,'备份文件不完整。')
  const head=new DataView(prefix).getUint32(8)
  start=12+head;ensure(head>0&&head<=MAX_HEAD&&start<=file.size,'备份文件不完整。')
  try{raw=JSON.parse(await file.slice(12,start).text())}catch{throw Error('备份目录无法读取。')}
 }else{
  ensure(file.size<=MAX_LEGACY,'旧版 JSON 备份最多支持 160 MB。')
  try{raw=JSON.parse(await file.text())}catch{throw Error('这个文件不是可读取的日多备份。')}
 }
 ensure(raw?.format==='riduo-family-records'&&raw.version===(start?2:1)&&keyOk(raw.source)&&Array.isArray(raw.records)&&raw.records.length<=10000&&raw.assets&&typeof raw.assets==='object','这是不受支持的日多备份格式。')
 const viaKey=new Map(), seen=new Set(), records=[]
 let total=0
 for(const row of raw.records){
  const type=row?.type,d=definitions[type]
  ensure(keyOk(row?.id)&&!seen.has(row.id)&&(type==='text'||type==='reference'&&root.RiduoReferences?.parse(row.referenceUrl)||Object.hasOwn(definitions,type))&&root.riduoLogic.validDate(row.date),'备份中有无法读取的记录。')
  seen.add(row.id)
  const list=Array.isArray(row.media)?row.media:[]
  ensure(new Set(list).size===list.length&&(d?list.length>0&&list.length<=d.max:list.length===0),'备份中的附件数量不正确。')
  const files=list.map(key=>{
   ensure(typeof key==='string'&&(keyOk(key)||samples[type]?.includes(key))&&Object.hasOwn(raw.assets,key),'备份中有附件缺失。')
   const asset=raw.assets[key]
   if(asset?.sample){ensure(samples[type].includes(asset.sample)&&asset.sample===key,'备份包含未知示例附件。');return asset.sample}
   if(viaKey.has(key)){const found=viaKey.get(key);ensure(found.type===type,'备份附件类型不匹配。');return found.blob}
   ensure(d.mime.test(asset?.format||''),'备份中有无法读取的附件。')
   let blob
   if(start){
    const {offset,size}=asset
    ensure(Number.isSafeInteger(offset)&&offset>=0&&Number.isSafeInteger(size)&&size>0&&size<=d.bytes&&offset+size<=file.size-start,'备份附件不完整或超过大小限制。')
    blob=file.slice(start+offset,start+offset+size,asset.format)
   }else{
    ensure(typeof asset.data==='string'&&asset.data.length<=Math.ceil(d.bytes/3)*4,'备份中有无法读取的附件。')
    let binary
    try{binary=atob(asset.data)}catch{throw Error('备份附件无法解码。')}
    ensure(binary.length>0&&binary.length<=d.bytes,'备份附件太大，无法恢复。')
    blob=new Blob([Uint8Array.from(binary,c=>c.charCodeAt(0))],{type:asset.format})
   }
   total+=blob.size;ensure(total<=MAX_BYTES,'备份附件太大，无法恢复。')
   viaKey.set(key,{blob,type});return blob
  })
  const tags=[...new Set((Array.isArray(row.tags)?row.tags:[]).slice(0,20).map(t=>clean(t,24)).filter(Boolean))]
  const comments=(Array.isArray(row.comments)?row.comments:[]).slice(0,10000).map(c=>({id:keyOk(c?.id)?c.id:crypto.randomUUID(),author:keyOk(c?.author)?c.author:'',name:clean(c?.name,24)||'家人',text:clean(c?.text,300),at:timesafe(c?.at)})).filter(c=>c.text&&c.at)
  const opensAt=timesafe(row.capsule?.opensAt)
  ensure(!row.capsule||(opensAt&&Date.parse(opensAt)<=Date.now()),'未开封的时间胶囊不能通过备份导入。')
  records.push({id:row.id,capsule:row.capsule?{opensAt,recipient:keyOk(row.capsule.recipient)?row.capsule.recipient:''}:null,type,referenceUrl:type==='reference'?(root.RiduoReferences.parse(row.referenceUrl).url):'',date:row.date,calendar:row.calendar==='lunar'?'lunar':'solar',title:clean(row.title,20),summary:clean(row.summary,120),summaryColor:root.riduoLogic.summaryTone(row.summaryColor),body:type==='text'?clean(row.body,720):'',tags,comments,name:clean(row.name,24)||'家人',author:keyOk(row.author)?row.author:'',createdAt:timesafe(row.createdAt)||row.date,isBackdated:row.isBackdated===true,mediaNames:list.map((_,i)=>clean(row.mediaNames?.[i],120)),files})
 }
 return {source:raw.source,records}
}
const supports=(kind,mime)=>Object.hasOwn(definitions,kind)&&definitions[kind].mime.test(String(mime||'').split(';')[0])
const caps={photo:15000000,video:100*MB,audio:50000000}
const uploadBytes=kind=>caps[kind]||0
const canUpload=(kind,file)=>!!(file&&file.size>0&&file.size<=uploadBytes(kind)&&supports(kind,file.type))
root.RiduoBackup={build,parse,supports,uploadBytes,canUpload}
})(typeof window==='undefined'?globalThis:window)
