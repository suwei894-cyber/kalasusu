const TYPES = ['photo', 'video', 'text', 'audio', 'reference']
const LIMITS = { text: 0, photo: 9, video: 3, audio: 1, reference: 0 }

const MAX_MEMORY_NOTES=3, MEMBER_NAME_MAX=7, MEMO_FRESH_MS=3600000
const validFamilyCode=value=>typeof value==='string'&&/^[0-9]{4}$/.test(value)
const nicknameKey=value=>asText(value).normalize('NFC').toLocaleLowerCase()
function localMemberFor(family,people,nickname,code){
 if(!family||!validFamilyCode(code))return null
 const name=nicknameKey(nickname)
 if(!name)return null
 const found=people.filter(p=>p.family===family._id&&['owner','member'].includes(p.role)&&p.status==='active'&&p.localCode===code&&nicknameKey(p.name)===name)
 return found.length===1?found[0]:null
}
const memoTimeLeft=(at,now=Date.now())=>{const created=Date.parse(at);return Number.isFinite(created)&&created<=now?Math.max(0,created+MEMO_FRESH_MS-now):0}
const memoryNoteCount=(record,uid)=>uid?(record.comments||[]).filter(note=>note.author===uid).length:0
const TEXT_LIMITS={title:20,summary:120,body:720,comment:140}
const COLORS={black:'#000000',sea:'#07667A',cherry:'#A52344',moss:'#456138',slate:'#596369',berry:'#444F92',sunset:'#AC4729',scarlet:'#C2162C',violet:'#55246B',chili:'#9E291B'}
const OLD_COLORS={ink:'moss',rust:'sunset',blue:'sea',plum:'violet',sky:'berry'}
const summaryTone=value=>Object.hasOwn(COLORS,value)?value:Object.hasOwn(OLD_COLORS,value)?OLD_COLORS[value]:'black'
const countChars=v=>Array.from(v).length
const asText=v=>typeof v==='string'?v.trim():''
const mediaName=v=>Array.from(asText(v).replace(/[\u0000-\u001f\u007f]/g,'')).slice(0,120).join('')
const attachmentNames=(row,media,existing)=>['video','audio'].includes(row.type)&&existing?.type===row.type?media.map(key=>mediaName(existing.mediaNames?.[existing.media.indexOf(key)])):[]
function currentBylines(record,people){
 const nameOf=(id,fallback)=>id&&people.get(id)?.family===record.family&&people.get(id)?.name||fallback||'家人'
 const linked=!record.importedFrom||record.importedFrom.startsWith(record.family+':')
 return {...record,name:nameOf(linked?record.author:null,record.name),comments:(record.comments||[]).map(note=>({...note,name:nameOf(note.author,note.name)}))}
}
function tagsFor(record){return Array.isArray(record.tags)&&record.tags.length?record.tags:(record.category?[record.category]:[])}
function familyTags(family,people,records){
 return [...new Set((family.tags||[]).map(asText).filter(Boolean))]
}
function lunarMMDD(value,leap){return window.RiduoBirthdays.validBirthday(value,true,leap)}
function birthdayMMDD(value){return window.RiduoBirthdays.validBirthday(value)}
class UserError extends Error {}
function requireValue(ok, message) {
  if (!ok) throw new UserError(message)
}
function field(value, limit) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : ''
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}
const capsuleSealed=(r,at=Date.now())=>!!r.capsule&&Date.parse(r.capsule.opensAt)>at
function capsuleView(record,uid,at=Date.now()){
 if(!record.capsule)return 'ordinary'
 if(!capsuleSealed(record,at))return 'opened'
 if(record.author===uid)return 'sender'
 return record.capsule.recipient===uid?'sealed':'hidden'
}
function recordEditable(r,a,uid,at=Date.now()){
 if(!r||!a||r.family!==a.family||a.status!=='active')return false
 if(r.capsule)return r.author===uid&&capsuleSealed(r,at)
 return a.role==='owner'||(a.canPost!==false&&r.author===uid)
}
function memberView(account, id) {
  return { id, name: account.name, role: account.role, status: account.status, canPost: account.role==='owner'||account.canPost!==false, birthday: account.birthday||'', lunarBirthday:account.lunarBirthday||'', lunarLeap:account.lunarLeap===true, avatar:account.avatar||'' }
}

function service({ repo, uid, admin, id, now, prepareMedia, links, discard }) {
  const me = () => repo.get('people', uid)
  const requireMember = account => {
    requireValue(account && account.status === 'active', '请先通过家庭加入审核')
    return account
  }
  const requireOwner = account => {
    requireValue(account && account.status === 'active' && account.role === 'owner', '仅主号可以操作')
    return account
  }
  function requireWriter(account){
    requireMember(account)
    requireValue(account.role==='owner'||account.canPost!==false,'你的账号仅可查看家庭记录')
    return account
  }
  function editable(record, account) {
    requireValue(record && record.family === account.family, '找不到这条记录')
    requireValue(recordEditable(record,account,uid,Date.parse(now())),'只能编辑有权限的记录；时间胶囊仅作者可在开封前修改')
  }

  return {
    async identity() { return { openid: uid } },

    async state() {
      const account = await me()
      const family = account?.status === 'active' ? await repo.get('families', account.family) : null
      return { account: account ? memberView(account, uid) : null, family: family?.name || '', admin }
    },

    async apply(event) {
      const name = field(event.name, 24)
      const familyName = field(event.familyName, 30)
      const code = field(event.code, 32).toLowerCase()
      requireValue(name && (familyName || code), '请填写称呼和家庭名称或邀请码')
      return repo.transaction(async tx => {
        const existing = await tx.get('people', uid)
        requireValue(!existing || ['rejected', 'removed'].includes(existing.status), '已有账号或申请')
        if (code) requireValue(/^[0-9a-f]{32}$/.test(code) || /^[0-9a-z]{16,32}$/.test(code), '邀请码无效')
        const family = code ? await tx.get('families', code) : null
        if (code) requireValue(family && family.status === 'active', '邀请码无效')
        const familyId = code || id()
        if (!code) await tx.set('families', familyId, { name: familyName, owner: uid, status: 'pending', count: 0 })
        await tx.set('people', uid, {
          name, family: familyId, requestedFamily: family?.name || familyName,
          role: code ? 'member' : 'owner', status: 'pending', requestedAt: now() + "/" + uid
        })
      })
    },

    async withdraw() {
      return repo.transaction(async tx => {
        const account = await tx.get('people', uid)
        requireValue(account?.status === 'pending', '没有可撤回的申请')
        if(account.role === 'owner') await tx.update('families', account.family, {status:'rejected'})
        await tx.update('people',uid,{status:'rejected',reviewedAt:null})
      })
    },

    async leave() {
      return repo.transaction(async tx => {
        const account = requireMember(await tx.get('people',uid))
        requireValue(account.role === 'member','主号不能直接退出家庭')
        const family=await tx.get('families',account.family)
        requireValue(family&&family.count>0,'成员数异常，请刷新')
        await tx.update('families',account.family,{count:family.count-1})
        await tx.update('people',uid,{status:'removed'})
      })
    },

    async family(event) {
      if (event.reviewOwners) {
        requireValue(admin, '仅平台审核员可以操作')
        const people = await repo.list('people', { role: 'owner', status: 'pending' }, 'requestedAt', 30, event.cursor)
        return { people: people.map(p => ({ ...memberView(p, p._id), family: p.requestedFamily })), cursor: people.length === 30 ? people[29].requestedAt : null }
      }
      const account = requireOwner(await me())
      const family = await repo.get('families', account.family)
      const people = await repo.list('people', { family: account.family, status: event.pending ? 'pending' : 'active' }, 'requestedAt', 30, event.cursor)
      return { code: account.family, count: family.count, people: people.map(p => memberView(p, p._id)), cursor: people.length === 30 ? people[29].requestedAt : null }
    },

    async review(event) {
      return repo.transaction(async tx => {
        const actor = await tx.get('people', uid)
        const target = await tx.get('people', field(event.target, 128))
        requireValue(target, '申请已不存在')
        const family = await tx.get('families', target.family)
        if (target.role === 'owner') {
          requireValue(admin && target.status === 'pending' && ['approve', 'reject'].includes(event.decision), '无法处理该申请')
          await tx.update('families', target.family, { status: event.decision === 'approve' ? 'active' : 'rejected' })
        } else {
          requireOwner(actor)
          requireValue(actor.family === target.family, '无法管理其他家庭成员')
          if (event.decision === 'remove') {
            requireValue(target.status === 'active', '成员状态已变更')
            await tx.update('families', target.family, { count: family.count - 1 })
          } else {
            requireValue(target.status === 'pending' && ['approve', 'reject'].includes(event.decision), '申请已处理')
            if (event.decision === 'approve') {
              requireValue(family.count < 10, '一个家族最多添加 10 位副号')
              await tx.update('families', target.family, { count: family.count + 1 })
            }
          }
        }
        const status = { approve: 'active', reject: 'rejected', remove: 'removed' }[event.decision]
        await tx.update('people', target._id, { status, reviewedAt:now() })
      })
    },

    async list(event) {
      const account = requireMember(await me())
      const filters = { family: account.family }
      if (TYPES.includes(event.type) && event.type!=='video') filters.type = event.type
      if (event.category) filters._tag = asText(event.category)
      const batch = await repo.list('records', filters, 'sort', 8, event.cursor)
      const at=Date.parse(now())
      const records=batch.filter(r=>{
        if(event.type==='video'&&r.type!=='video'&&r.type!=='reference')return false
        const view=capsuleView(r,uid,at)
        if(view==='hidden')return false
        return !capsuleSealed(r,at)||(!TYPES.includes(event.type)&&!event.category)
      })
      const ids=[...new Set(records.flatMap(r=>[r.author,r.capsule?.recipient,...(capsuleView(r,uid,at)==='sealed'?[]:(r.comments||[]).map(c=>c.author))]).filter(Boolean))]
      const people=new Map(await Promise.all(ids.map(async id=>[id,await repo.get('people',id)])))
      const urls = await links(records.filter(record=>capsuleView(record,uid,at)!=='sealed').flatMap(record => record.media))
      return {
        records: records.map(row=>currentBylines(row,people)).map(record => {
          const view=capsuleView(record,uid,at)
          const capsule=record.capsule?{...record.capsule,view,recipientName:people.get(record.capsule.recipient)?.name||''}:null
          if(view==='sealed')return {id:record._id,date:record.date,name:record.name,capsule}
          return {capsule,
          id: record._id, type: record.type, referenceUrl:record.referenceUrl||'', date: record.date, calendar:record.calendar==='lunar'?'lunar':'solar', title: record.title,
          body: record.type==='text'?record.body:'', summary: record.summary||'', summaryColor: summaryTone(record.summaryColor),
          category: record.category, tags: tagsFor(record), comments: record.comments||[],
          birthday:record.birthday||null, isBackdated:record.isBackdated===true, name: record.name, version: record.version,
          canEdit: recordEditable(record,account,uid,at),
          media: record.media.map((key,i) => ({ key, url: urls[key] || '',name:mediaName(record.mediaNames?.[i]) }))
        }}),
        cursor: batch.length === 8 ? batch[7].sort : null
      }
    },

    async save(event) {
      const account = requireWriter(await me())
      const item = event.record || {}
      const recordId = field(item.id, 64) || id()
      const existing = item.id ? await repo.get('records', recordId) : null
      if (item.id) {
        editable(existing, account)
        requireValue(existing.version === item.version, '记录已更新，请刷新后再编辑')
      }
      const type = item.type
      const title=asText(item.title), summary=asText(item.summary), body=type==='text'?asText(item.body):''
      const recordTags=Array.isArray(item.tags)?[...new Set(item.tags.map(asText).filter(Boolean))]:[]
      const category=recordTags[0]||''
      const summaryColor='sea'
      const birthday=item.birthday&&typeof item.birthday==='object'?item.birthday:null
      requireValue(title&&countChars(title)<=TEXT_LIMITS.title,'请填写标题，最多 20 字')
      requireValue(summary&&countChars(summary)<=TEXT_LIMITS.summary,'请填写摘要，最多 120 字')
      requireValue(countChars(body)<=TEXT_LIMITS.body,'文字正文最多 720 字')
      requireValue(recordTags.length<=20&&recordTags.every(s=>countChars(s)<=24),'最多选择 20 个标签')
      const list=await repo.list('records',{family:account.family},'sort',Number.MAX_SAFE_INTEGER)
      const people=await repo.list('people',{family:account.family,status:'active'},'requestedAt',30)
      const f=await repo.get('families',account.family)
      const allowed=familyTags(f,people,list)
      requireValue(recordTags.every(x=>allowed.includes(x)||existing&&tagsFor(existing).includes(x)),'请选择家庭已有标签')
      if(birthday&&(!existing?.birthday||existing.birthday.memberId!==birthday.memberId||existing.birthday.date!==birthday.date)){
       const target=await repo.get('people',asText(birthday.memberId))
       requireValue(target&&target.family===account.family&&target.status==='active'&&validDate(birthday.date),'生日对象或日期不正确')
       requireValue(window.RiduoBirthdays.occurrence(target.birthday,Number(birthday.date.slice(0,4)))===birthday.date,'生日日期不匹配')
      }
      const date = item.date
      let capsule=null
      if(existing?.capsule) requireValue(item.capsule,'时间胶囊不能改为普通记录')
      if(item.capsule){
       requireValue(!existing||existing.capsule,'不能把已有记录改成时间胶囊')
       const target=await repo.get('people',field(item.capsule.recipient,128))
       const opens=Date.parse(item.capsule.opensAt)
       requireValue(target?.status==='active'&&target.family===account.family,'请选择当前家族的接收成员')
       requireValue(Number.isFinite(opens)&&opens>Date.parse(now()),'开封时间必须晚于现在')
       capsule={recipient:target._id,opensAt:new Date(opens).toISOString()}
      }
      const createdAt = existing?.createdAt || now()
      const media = Array.isArray(item.media) ? item.media : []
      requireValue(TYPES.includes(type) && validDate(date), '请选择记录类型和日期')
      requireValue(!existing || type === existing.type || item.typeChangeConfirmed===true, '请确认已更改记录类型')
      const legacyCount={video:4,audio:2}[type]
      const keepLegacy=!!legacyCount&&existing?.type===type&&media.length===legacyCount&&media.every(k=>existing.media.includes(k))
      requireValue((media.length <= LIMITS[type]||keepLegacy) && new Set(media).size === media.length && media.every(x => typeof x === 'string'), '附件数量或格式不正确')
      const ref=type==='reference'?window.RiduoReferences?.parse(item.referenceUrl):null
      requireValue(type==='reference'?!!ref:type==='text'?!!body:media.length>0, '请填写内容、选择附件或粘贴支持的视频链接')

      const previous = existing?.media || []
      const created = []
      try {
        const stored = []
        for (const key of media) {
          if (existing?.type===type&&previous.includes(key)) stored.push(key)
          else {
            const file = await prepareMedia(key, type)
            stored.push(file)
            created.push(file)
          }
        }
        await repo.transaction(async tx => {
          const current = requireWriter(await tx.get('people', uid))
          requireValue(current.family === account.family, '家庭已变更，请刷新')
          const latest=existing?await tx.get('records',recordId):null
          if(capsule){const rec=await tx.get('people',capsule.recipient);requireValue(rec?.status==='active'&&rec.family===current.family&&Date.parse(capsule.opensAt)>Date.parse(now()),'接收人已变更或开封时间已过，请再确认')}
          if (existing) {
            editable(latest, current)
            requireValue(latest.version === item.version, '记录已更新，请刷新后再编辑')
          }
          await tx.set('records', recordId, {
            capsule,type,title,summary,body,category,tags:recordTags,summaryColor,date,calendar:!capsule&&item.calendar==='lunar'?'lunar':'solar',referenceUrl:ref?.url||'',
            birthday:birthday?{memberId:birthday.memberId,date:birthday.date}:null,
            comments:latest?.comments||[],isBackdated:item.isBackdated===true,sort: date + '/' + createdAt + '/' + recordId,
            createdAt, family: account.family,
            author: latest ? latest.author : uid, name: latest ? latest.name : current.name,importedFrom:latest?.importedFrom, media: stored,mediaNames:attachmentNames(item,stored,latest),
            version: id()
          })
        })
        await discard(previous.filter(key => !stored.includes(key)))
      } catch (error) {
        // Rollback only for a known rejection. Keep files if commit outcome is uncertain.
        if (error instanceof UserError) await discard(created)
        throw error
      }
    },

    async comment(event){
      return repo.transaction(async tx=>{
       const account=requireMember(await tx.get('people',uid)), record=await tx.get('records',asText(event.id))
       requireValue(record&&record.family===account.family,'找不到这条记录')
       requireValue(!capsuleSealed(record,Date.parse(now())),'时间胶囊开封后才能写回忆录')
       requireValue(memoryNoteCount(record,uid)<MAX_MEMORY_NOTES,'你在这条记录下最多写 3 条回忆录')
       const value=asText(event.text)
       requireValue(value&&countChars(value)<=TEXT_LIMITS.comment,'回忆录限 1 到 140 字')
       await tx.update('records',record._id,{comments:[...(record.comments||[]),{id:id(),author:uid,name:account.name,text:value,at:now()}]})
      })
    },

    async createMember(event){
      const name=asText(event.name), code=asText(event.familyCode)
      requireValue(name&&countChars(name)<=MEMBER_NAME_MAX,'成员昵称限 1 到 7 字')
      requireValue(!event.birthday||birthdayMMDD(event.birthday),'请选择有效的阳历年月日')
      requireValue(!event.lunarBirthday||lunarMMDD(event.lunarBirthday,!!event.lunarLeap),'阴历生日不正确')
      requireValue(!event.avatar||(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(event.avatar)&&event.avatar.length<=1000000),'头像格式或大小不正确')
      return repo.transaction(async tx=>{
       const account=requireOwner(await tx.get('people',uid))
       const f=await tx.get('families',account.family)
       requireValue(f?.owner===uid&&f.status==='active','找不到当前家庭')
       requireValue(f.count<10,'一个家族最多添加 10 位副号')
       const members=await tx.list('people',{family:account.family,status:'active'},'requestedAt',30)
       requireValue(!members.some(p=>nicknameKey(p.name)===nicknameKey(name)),'此昵称已经有家人在使用，请换一个')
       requireValue(validFamilyCode(code),'请为这位成员填写四位家族号')
       requireValue(!members.some(p=>p.localCode===code),'这四位数字已由另一位成员使用，请换一个')
       const key=id()
       await tx.set('people',key,{name,localCode:code,birthday:event.birthday||'',lunarBirthday:event.lunarBirthday||'',lunarLeap:!!event.lunarLeap,avatar:event.avatar||'',role:'member',family:account.family,status:'active',canPost:true,requestedAt:now()+'/'+key,birthdayMode:event.birthdayMode==='lunar'?'lunar':'solar'})
       await tx.update('families',account.family,{count:f.count+1})
       return {id:key}
      })
    },

    async manageNote(event){
      return repo.transaction(async tx=>{
       const account=requireMember(await tx.get('people',uid)),record=await tx.get('records',asText(event.id))
       requireValue(record&&record.family===account.family,'找不到这条记录')
       requireValue(!capsuleSealed(record,Date.parse(now())),'时间胶囊开封后才能修改回忆录')
       const notes=record.comments||[], index=notes.findIndex(c=>c.id===event.note)
       requireValue(index>=0,'这条回忆录已不存在')
       requireValue(account.role==='owner'||notes[index].author===uid,'只能修改自己的回忆录')
       const value=asText(event.text)
       requireValue(event.remove===true||(value&&countChars(value)<=TEXT_LIMITS.comment),'回忆录限 1 到 140 字')
       const comments=event.remove===true?notes.filter((_,i)=>i!==index):notes.map((c,i)=>i===index?{...c,text:value}:c)
       await tx.update('records',record._id,{comments})
       return comments
      })
    },

    async deactivateMember(event){
      return repo.transaction(async tx=>{
       const owner=requireOwner(await tx.get('people',uid)), person=await tx.get('people',asText(event.target));
       requireValue(person&&person.family===owner.family&&person.status==='active'&&person.role==='member','找不到这位副号')
       const f=await tx.get('families',owner.family);
       await tx.update('people',person._id,{status:'removed',credential:null,localCode:null});
       await tx.update('families',f._id,{count:Math.max(0,(f.count||0)-1)})
      })
    },

    async memberSettings(event){
      return repo.transaction(async tx=>{
       const account=requireMember(await tx.get('people',uid)), target=await tx.get('people',asText(event.target))
       requireValue(target&&target.family===account.family&&target.status==='active','找不到这位家庭成员')
       requireOwner(account)
       const patch={}
       if(Object.hasOwn(event,'name')){
        const name=asText(event.name)
        requireValue(name&&(name===target.name||countChars(name)<=MEMBER_NAME_MAX),'成员昵称限 1 到 7 字')
        if(nicknameKey(name)!==nicknameKey(target.name)){
         const people=await tx.list('people',{family:target.family,status:'active'},'requestedAt',30)
         requireValue(!people.some(p=>p._id!==target._id&&nicknameKey(p.name)===nicknameKey(name)),'此昵称已经有家人在使用，请换一个')
        }
        patch.name=name
       }
       if(Object.hasOwn(event,'familyCode')){
        const code=asText(event.familyCode)
        requireValue(validFamilyCode(code),'家族号必须是四个数字')
        const people=await tx.list('people',{family:target.family,status:'active'},'requestedAt',30)
        requireValue(!people.some(p=>p._id!==target._id&&p.localCode===code),'这四位数字已由另一位成员使用，请换一个')
        patch.localCode=code
       }
       if(Object.hasOwn(event,'phone')){const phone=asText(event.phone);requireValue(!phone||/^\+?[0-9]{7,15}$/.test(phone),'手机号格式不正确');patch.phone=phone}
       if(Object.hasOwn(event,'birthday')){
        const birth=asText(event.birthday)
        requireValue(!birth||birthdayMMDD(birth),'请选择有效的阳历年月日')
        patch.birthday=birth
       }
       if(Object.hasOwn(event,'lunarBirthday')){
        const birth=asText(event.lunarBirthday)
        requireValue(!birth||lunarMMDD(birth,!!event.lunarLeap),'请选择有效的阴历年月日')
        patch.lunarBirthday=birth;patch.lunarLeap=!!birth&&event.lunarLeap===true
       }
       if(Object.hasOwn(event,'birthdayMode')){
        requireValue(['solar','lunar'].includes(event.birthdayMode),'请选择阳历或阴历生日')
        patch.birthdayMode=event.birthdayMode
       }
       if(Object.hasOwn(event,'avatar')){
        const avatar=asText(event.avatar)
        requireValue(!avatar||(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(avatar)&&avatar.length<=1000000),'成员照片格式或大小不正确')
        patch.avatar=avatar
       }
       if(Object.hasOwn(event,'canPost')){
        requireValue(account.role==='owner'&&target.role==='member','仅主号可以调整副号的权限')
        patch.canPost=event.canPost===true
       }
       await tx.update('people',target._id,patch)
       const renamed=!!patch.name&&patch.name!==target.name
       if(renamed){
        const history=await tx.list('records',{family:target.family},'sort',Number.MAX_SAFE_INTEGER)
        for(const record of history){
         const fix={}
         if(record.author===target._id&&(!record.importedFrom||record.importedFrom.startsWith(target.family+':')))fix.name=patch.name
         if((record.comments||[]).some(note=>note.author===target._id))fix.comments=record.comments.map(note=>note.author===target._id?{...note,name:patch.name}:note)
         if(Object.keys(fix).length)await tx.update('records',record._id,fix)
        }
       }
       return {renamed}
      })
    },

    async coverSettings(event){
      return repo.transaction(async tx=>{
       const account=requireOwner(await tx.get('people',uid)), f=await tx.get('families',account.family)
       requireValue(f&&f.owner===uid,'找不到当前家族')
       const lines=Array.isArray(event.lines)?event.lines.map(asText):[]
       const caps=[10,7,30]
       requireValue(lines.length===3&&lines.every((text,i)=>text&&countChars(text)<=caps[i]&&!/[\u0000-\u001f]/.test(text)),'封面三行必填，最多 10、7、25 字')
       const cover=typeof event.cover==='string'?event.cover:''
       requireValue(!cover||(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(cover)&&cover.length<=1600000),'封面图片格式或大小不正确')
       await tx.update('families',f._id,{hero:{lines,cover}})
      })
    },

    async tagChange(event){
      return repo.transaction(async tx=>{
       const account=requireOwner(await tx.get('people',uid)), f=await tx.get('families',account.family)
       const rows=await tx.list('records',{family:account.family},'sort',Number.MAX_SAFE_INTEGER)
       const people=await tx.list('people',{family:account.family,status:'active'},'requestedAt',30)
       const allowed=familyTags(f,people,rows)
       const before=asText(event.before), after=asText(event.after)
       if(event.remove===true){
        requireValue(before&&(f.tags||[]).includes(before),'只能删除手动添加的标签')

        for(const r of rows.filter(row=>tagsFor(row).includes(before))){
         const tags=tagsFor(r).filter(t=>t!==before)
         await tx.update('records',r._id,{tags,category:tags[0]||'',version:id()})
        }
        await tx.update('families',account.family,{tags:f.tags.filter(t=>t!==before)})
        return
       }
       requireValue(after&&countChars(after)<=24,'标签最多 24 字，不能留空')
       requireValue(!allowed.includes(after),'这个标签已经存在')
       if(before)requireValue((f.tags||[]).includes(before),'只能重命名手动添加的标签')
       await tx.update('families',account.family,{tags:before?(f.tags||[]).map(t=>t===before?after:t):[...(f.tags||[]),after]})
       if(before)for(const r of rows.filter(r=>tagsFor(r).includes(before))){
        const tags=tagsFor(r).map(t=>t===before?after:t)
        await tx.update('records',r._id,{tags,category:tags[0]||'',version:id()})
       }
      })
    },

    async remove(event) {
      const media = await repo.transaction(async tx => {
        const account = requireWriter(await tx.get('people', uid))
        const record = await tx.get('records', field(event.id, 64))
        if(event.recall===true){
         requireValue(record?.family===account.family&&record.author===uid&&capsuleSealed(record,Date.parse(now())),'只能撤回自己尚未开封的时间胶囊')
        }else editable(record, account)
        requireValue(record.version === event.version, '记录已更新，请刷新后再删除')
        await tx.remove('records', record._id)
        return record.media
      })
      await discard(media)
    }
  }
}

async function dispatch(deps, event) {
  try {
    const actions = service(deps)
    requireValue(Object.prototype.hasOwnProperty.call(actions, event.action), '操作无效')
    return { ok: true, data: (await actions[event.action](event)) ?? null }
  } catch (error) {
    if (error instanceof UserError) return { ok: false, message: error.message }
    throw error
  }
}
window.riduoLogic = { capsuleSealed, capsuleView, recordEditable, validFamilyCode, localMemberFor, memoTimeLeft, MEMBER_NAME_MAX, currentBylines, dispatch, UserError, TEXT_LIMITS, COLORS, familyTags, tagsFor, countChars, summaryTone, validDate, memoryNoteCount, MAX_MEMORY_NOTES }
