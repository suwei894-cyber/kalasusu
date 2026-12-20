'use strict';
(function(root){
 const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el};
 const addButton=(text,fn,cls='quiet')=>{const b=make('button',text,cls);b.type='button';b.onclick=fn;return b};
 const p=(text)=>make('p',text,'muted');
 const demo='体验演示：不会发送短信、绑定微信、创建正式帐号或修改实际权限。请勿填写真实手机号或上传私人照片。';
 function dialog(title){
  const modal=make('dialog',null,'identity-dialog');
  const bar=make('div',null,'dialog-head'), area=make('section',null,'identity-inner');
  bar.append(make('h2',title),addButton('关闭',()=>modal.close()));
  modal.append(bar,area);document.body.append(modal);modal.addEventListener('close',()=>modal.remove(),{once:true});modal.showModal();
  return {modal,area};
 }
 function actions(...buttons){const row=make('div',null,'identity-actions');row.append(...buttons);return row}
 function field(label,opts={}){
  const box=make('label',label),el=make('input');
  Object.assign(el,opts);box.append(el);return {box,el};
 }
 function openRegistration(){
  const {modal,area}=dialog('主号注册 · 流程演示');let photoUrl='';
  modal.addEventListener('close',()=>{if(photoUrl)URL.revokeObjectURL(photoUrl)},{once:true});
  const form=make('form',null,'identity-form');
  const photo=field('头像照片（请用测试图片）',{type:'file',accept:'image/*',required:true});
  const avatar=make('img');avatar.className='identity-avatar';avatar.alt='测试头像预览';avatar.hidden=true;
  photo.el.onchange=()=>{if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=photo.el.files[0]?URL.createObjectURL(photo.el.files[0]):'';avatar.hidden=!photoUrl;avatar.src=photoUrl};
  const name=field('用户昵称',{placeholder:'示例：小树',required:true,maxLength:14});
  const checkName=()=>{if(!name.el.matches(':placeholder-shown')){name.el.value=Array.from(name.el.value).slice(0,7).join('')}};
  name.el.oninput=e=>{if(!e.isComposing)checkName()};name.el.oncompositionend=checkName;
  const code=field('个人家族号',{pattern:'[0-9]{4}',inputMode:'numeric',required:true,placeholder:'填写四个数字'});
  code.el.oninput=()=>code.el.value=code.el.value.normalize('NFKC').replace(/\D/g,'').slice(0,4);
  const date=field('生日',{type:'date',required:true,min:'1930-01-01',max:new Date().toISOString().slice(0,10)});
  const phone=field('手机号（演示号码）',{type:'tel',placeholder:'填写 00000000',pattern:'0{8}',required:true});
  const go=make('button','下一步：验证码','primary');go.type='submit';
  form.append(photo.box,avatar,name.box,code.box,date.box,phone.box,actions(go));
  const introduction=p(demo);area.append(introduction,form);
  form.onsubmit=e=>{
   e.preventDefault();
   const otp=field('演示验证码',{pattern:'246810',required:true,inputMode:'numeric',autocomplete:'off',placeholder:'246810'});
   const verify=make('form',null,'identity-form'), submit=make('button','验证演示号码','primary');submit.type='submit';
   verify.append(p('正式版在这里发送一次性短信验证码。本次不会发短信，演示码是 246810。'),otp.box,actions(submit,addButton('返回资料',()=>area.replaceChildren(introduction,form))));
   area.replaceChildren(introduction,verify);otp.el.focus();
   verify.onsubmit=e=>{e.preventDefault();area.replaceChildren(introduction,make('h3','已完成注册步骤演示'),p('正式启用后，主号可继续用手机号验证码登录。也可在安全设置里选择绑定微信，下次通过微信授权登录。'),actions(addButton('完成',()=>modal.close(),'primary')));};
  };
 }
 function openTransfer(members,actor){
  const {modal,area}=dialog('主号交接 · 流程演示');const intro=p(demo);
  const select=make('select');select.required=true;
  select.append(new Option('选择接任成员',''));
  for(const m of members.filter(x=>x._id!==actor&&x.role==='member'&&x.status!=='removed'))select.append(new Option(m.name,m._id||m.id));
  const label=make('label','接任成员');label.append(select);
  const start=make('form',null,'identity-form');const next=make('button','下一步：验证主号','primary');next.type='submit';
  start.append(label,actions(next));
  area.append(intro,p('交接完成后，新主号负责成员、权限和存储空间。原主号转为副号，家族资料和记录署名不变。'),start);
  start.onsubmit=e=>{
   e.preventDefault();const person=select.selectedOptions[0]?.textContent;if(!select.value||!person)return;
   const cancel=()=>area.replaceChildren(intro,p('演示交接已取消，原主号权限未变。'),actions(addButton('关闭',()=>modal.close(),'primary')));
   const accept=()=>{
    area.replaceChildren(intro,make('h3',person+' 已接受（演示）'),p('正式版会同步完成主副号切换，并记录交接时间。这里未修改帐号、记录或权限。'),actions(addButton('完成',()=>modal.close(),'primary')));
   };
   const receive=()=>area.replaceChildren(intro,make('h3',person+' 确认接任'),p('正式版会验证接任者绑定的手机号或微信。接任前仍由原主号管理；请求 48 小时内可撤回或拒绝。'),actions(addButton('模拟验证并接受',accept,'primary'),addButton('拒绝接任',cancel),addButton('撤回请求',cancel)));
   const verified=()=>area.replaceChildren(intro,make('h3','等待 '+person+' 确认'),p('正式版将通知接任者在自己的设备上处理。演示可切换到接任成员视角。'),actions(addButton('模拟接任人收到请求',receive,'primary'),addButton('撤回请求',cancel)));
   area.replaceChildren(intro,make('h3','确认将主号交给 '+person),p('正式版需重新通过手机验证码或已绑定微信验证身份，再发出交接请求。'),actions(addButton('模拟验证并发起交接',verified,'primary'),addButton('取消',cancel)));
  };
 }
 function mount(target,{members=[],actor}={}){
  const panel=make('section',null,'identity-panel');
  const candidates=members.filter(m=>m.role==='member'&&m._id!==actor);
  const transfer=addButton('体验主号交接',()=>openTransfer(members,actor),'primary');transfer.disabled=!candidates.length;
  panel.append(make('h3','主号传承'),p('主号用手机号验证码登录，也可绑定微信。副号仍用昵称与自己的四位家族号。'),p('正式上线前，主号交接需要双方验证并确认；当前只演示流程。'),actions(addButton('体验主号注册',openRegistration),transfer));
  target.append(panel);
  return panel;
 }
 root.RiduoIdentity={mount,openRegistration};
})(window);
