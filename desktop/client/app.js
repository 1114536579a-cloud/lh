'use strict';
// Per-parcel request picker. Keep selections keyed to the number, not a row position.
(()=>{
 'use strict';
 const zn=()=>document.documentElement.lang.toLowerCase().startsWith('zh');
 const t=(ru,zh)=>zn()?zh:ru;
 // The two free photos are shared. No allowance or payment is calculated per tracking number.
 const photoPrice=()=>t(
  'На все посылки вместе — 2 бесплатных фото. Начиная с третьего, каждое фото стоит 1 юань.',
  '所有快递单号合计免费 2 张验货照片，从第 3 张起每张 1 元人民币。'
 );
 const stores=new WeakMap();
 const normalize=s=>[...new Set(s.toUpperCase().split(/[\s,;，；、]+/).filter(x=>x.length>=5&&x.length<=80&&!/[<>]/.test(x)))].slice(0,100);
 const formSel='#packageForm,#addForm,[data-fw-form=childAdd],[data-fw-form=register]';
 function paint(f,restore){
  if(!f?.matches(formSel))return;
  const input=f.elements.tracking;if(!input)return;
  const nums=normalize(input.value),old=restore||stores.get(f)||new Set(),selected=new Set(nums.filter(n=>old.has(n)));
  stores.set(f,selected);
  let box=f.querySelector('.qc-pick');
  if(!box){
   box=document.createElement('section');box.className='qc-pick';
   (f.querySelector('#bulkCount,#addCounter')||input.closest('label')||input).after(box);
   box.addEventListener('change',e=>{
    const el=e.target,store=stores.get(f);
    if(el.classList.contains('qc-all')){
     for(const c of box.querySelectorAll('[data-qc-number]')){c.checked=el.checked;el.checked?store.add(c.value):store.delete(c.value)}
    }else if(el.hasAttribute('data-qc-number'))el.checked?store.add(el.value):store.delete(el.value);
    recalc(f);
   });
   f.addEventListener('reset',()=>{stores.delete(f);box.hidden=true;box.replaceChildren()});
  }
  box.hidden=!nums.length;
  if(!nums.length){box.replaceChildren();return}
  box.innerHTML='<div class="qc-head"><strong>'+t('Проверка и фото','验货拍照')+' <em></em></strong><label><input class="qc-all" type="checkbox">'+t('Все','全选')+'</label></div><p>'+t('Отметьте только те посылки, которые нужно проверить и сфотографировать.','仅勾选需要仓库检查并拍照的包裹。')+'</p><p class="qc-price"><b>'+photoPrice()+'</b></p><div class="qc-grid"></div>';
  const price=box.querySelector('.qc-price');
  price.id='qc-price-'+(f.id||f.dataset.fwForm);
  box.querySelector('.qc-all').setAttribute('aria-describedby',price.id);
  const list=box.lastElementChild;
  list.setAttribute('role','group');list.setAttribute('aria-describedby',price.id);
  for(const num of nums){
   const label=document.createElement('label'),el=document.createElement('input'),span=document.createElement('span');
   el.type='checkbox';el.dataset.qcNumber='';el.value=num;el.checked=selected.has(num);span.textContent=num;
   label.append(el,span);list.appendChild(label);
  }
  recalc(f);
 }
 function recalc(f){
  const box=f.querySelector('.qc-pick'),n=stores.get(f)?.size||0,m=box.querySelectorAll('[data-qc-number]').length;
  const all=box.querySelector('.qc-all');all.checked=n===m&&n>0;all.indeterminate=n>0&&n<m;
  box.querySelector('em').textContent=n+' / '+m;
 }
 function payload(f){
  const numbers=normalize(f.elements.tracking.value).filter(n=>stores.get(f)?.has(n));
  return numbers.length?{inspectionNumbers:numbers}:{};
 }
 const camera='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3Z" stroke-linejoin="round"/><circle cx="12" cy="13" r="4"/></svg>';
 function badge(p,open=true){
  if(!Number(p?.inspection_requested))return '';
  const id=Number(p.id),photo=Number(p.inspection_photo_id)||0;
  const stage=photo?'photo':Number(p.inspection_retired)?'retired':
   Number(p.inspection_waiting)?'pending':(p.dispatched_at||p.scanned_at||['dispatched','completed'].includes(p.status))?'absent':
   (p.received_at||['received','inspection','waiting_consolidation','packed'].includes(p.status))?'pending':'arrive';
  const canView=open&&photo>0&&Number.isSafeInteger(id)&&id>0;
  const labels={
   arrive:t('Фото запрошено · ждём посылку','已申请拍照 · 待到仓'),
   pending:t('Фото запрошено · ждём фото','已申请拍照 · 待拍'),
   absent:t('Фото запрошено · фото нет','已申请拍照 · 暂无照片'),
   retired:t('Срок хранения фото истёк','已拍照 · 照片已到期'),
   photo:t('Фото готовы','已拍照')+(canView?t(' · Открыть ›',' · 查看 ›'):'')
  };
  const tag=canView?'button':'span';
  return '<'+tag+(canView?' type="button" data-qc-view="'+id+'"':'')+' class="qc-badge'+(photo?' qc-done':'')+
   '" data-qc-stage="'+stage+'" data-qc-status="'+String(p.status||'').replace(/[^a-z_]/g,'')+'" data-qc-id="'+id+'" data-qc-photo="'+photo+'" data-qc-open="'+Number(!!open)+'">'+camera+labels[stage]+'</'+tag+'>';
 }
 document.addEventListener('input',e=>{if(e.target.name==='tracking')paint(e.target.form)});
 const jobs=new Set();
 function actions(p,allowDelete=true,offline=false){
  const id=Number(p?.id);
  if(!Number.isSafeInteger(id)||id<1||!p.tracking_number||p.dispatched_at||p.scanned_at||
    !['submitted','in_transit','arrived','received','inspection','waiting_consolidation','packed','exception'].includes(p.status))return '';
  const canDelete=allowDelete&&!p.arrived_at&&!p.received_at&&!Number(p.photo_count)&&['submitted','in_transit'].includes(p.status);
  const ask=!Number(p.inspection_requested)&&!Number(p.inspection_photo_id)&&!Number(p.inspection_retired);
  if(!canDelete&&!ask)return '';
  const attrs=' type="button" data-write'+(offline?' disabled':'')+' data-qc-number-ref="'+encodeURIComponent(String(p.tracking_number))+'"';
  return '<span class="qc-ops">'+(ask?'<button'+attrs+' data-qc-ask="'+id+'">'+camera+t('Проверка и фото','申请验货拍照')+'</button>':'')+
    (canDelete?'<button'+attrs+' data-qc-del="'+id+'">'+t('Удалить номер','删除单号')+'</button>':'')+'</span>';
 }
 function confirmInspection(number){
  return new Promise(resolve=>{
   const dlg=document.createElement('dialog');
   dlg.className='qc-confirm qc-photo-request';
   dlg.setAttribute('aria-labelledby','qc-price-title');
   dlg.setAttribute('aria-describedby','qc-price-number qc-price-text');
   dlg.innerHTML='<form method="dialog"><h3 id="qc-price-title">'+t('Заказать проверку и фото?','申请验货拍照？')+'</h3>'+
    '<strong id="qc-price-number"></strong><p id="qc-price-text"></p><footer>'+
    '<button class="btn btn--ghost subtle" value="cancel" autofocus>'+t('Отмена','取消')+'</button>'+
    '<button class="btn btn--primary primary" value="request">'+t('Заказать','确认申请')+'</button></footer></form>';
   dlg.querySelector('strong').textContent=number;
   dlg.querySelector('p').textContent=photoPrice();
   dlg.addEventListener('close',()=>{dlg.remove();resolve(dlg.returnValue==='request')},{once:true});
   document.body.append(dlg);dlg.showModal();
  });
 }
 function confirmDelete(number){
  return new Promise(resolve=>{
   const dlg=document.createElement('dialog');dlg.className='qc-confirm';dlg.setAttribute('aria-labelledby','qc-confirm-title');
   dlg.innerHTML='<form method="dialog"><h3 id="qc-confirm-title">'+t('Удалить трек-номер?','确认删除单号？')+'</h3><strong></strong><p>'+
    t('Номер и заявка на проверку будут удалены. После приёмки удалить номер нельзя.','删除后会同时取消这件货的验货申请。仓库收货后就不能删除。')+'</p><footer><button value="cancel" autofocus>'+
    t('Отмена','取消')+'</button><button value="delete">'+t('Удалить номер','确认删除')+'</button></footer></form>';
   dlg.querySelector('strong').textContent=number;
   dlg.addEventListener('close',()=>{dlg.remove();resolve(dlg.returnValue==='delete')},{once:true});
   document.body.append(dlg);dlg.showModal();
  });
 }
 function notice(message,failed){
  const node=document.createElement('div');node.className='qc-feedback'+(failed?' qc-failed':'');
  node.setAttribute('role',failed?'alert':'status');node.textContent=message;
  document.querySelector('.qc-feedback')?.remove();
  (document.querySelector('dialog[open]')||document.body).append(node);
  setTimeout(()=>node.remove(),failed?6500:3100);
 }
 // Always use the server-scoped gallery. An agent may view shared photos without opening a downstream customer's private details.
 async function gallery(id,number){
  if(!Number.isSafeInteger(id)||id<1)return;
  const dlg=document.createElement('dialog');
  dlg.className='qc-gallery';dlg.setAttribute('aria-label',t('Фото посылки','货件照片'));
  dlg.innerHTML='<header><strong></strong><button type="button">'+t('Закрыть','关闭')+'</button></header><div role="status"></div>';
  dlg.querySelector('strong').textContent=number||t('Фото посылки','货件照片');
  dlg.querySelector('button').onclick=()=>dlg.close();
  const panel=dlg.querySelector('div');
  panel.textContent=t('Загружаем фото…','正在加载照片…');
  dlg.addEventListener('close',()=>dlg.remove(),{once:true});
  document.body.append(dlg);dlg.showModal();
  try{
   const data=await window.client.gallery(id);
   if(!dlg.open)return;
   panel.innerHTML=packageGallery(id,data.photos||[])||t('Пока нет фотографий.','暂无照片。');
  }catch{
   if(dlg.open)panel.textContent=t('Не удалось открыть фото. Обновите список и попробуйте снова.','无法打开照片，请刷新列表后重试。');
  }
 }
 function bind(ops){
  document.addEventListener('click',async event=>{
   const view=event.target.closest?.('button[data-qc-view]');
   if(view){
    event.preventDefault();event.stopImmediatePropagation();
    if(ops.account()&&!view.disabled){
     const row=view.closest('tr,.fw-row,.fw-item,.manifest-line,.ticket-item,.activity-row,.client-recent,.parcel-trail article');
     return gallery(Number(view.dataset.qcView),row?.querySelector('.tracking,[data-package],.fw-row>div>strong,.fw-item label b,article>b')?.textContent);
    }
    return;
   }
   const btn=event.target.closest?.('button[data-qc-ask],button[data-qc-del]');
   if(!btn)return;
   event.preventDefault();event.stopImmediatePropagation();
   const del=btn.hasAttribute('data-qc-del'),id=Number(del?btn.dataset.qcDel:btn.dataset.qcAsk);
   const number=decodeURIComponent(btn.dataset.qcNumberRef),account=ops.account();
   if(!account||btn.disabled||jobs.has(id)||!Number.isSafeInteger(id))return;
   jobs.add(id);
   const buttons=()=>document.querySelectorAll('[data-qc-ask="'+id+'"],[data-qc-del="'+id+'"]');
   let sent=false;
   try{
    if(!await (del?confirmDelete(number):confirmInspection(number)))return;
    if(ops.account()!==account)return;
    if(ops.readOnly?.()){notice(t('Дождитесь синхронизации.','请等同步完成后再试。'),true);return}
    for(const b of buttons()){b.disabled=true;b.dataset.busy='true'}
    const result=await (del?ops.remove(id):ops.ask(id));sent=true;
    if(ops.account()!==account)return;
    for(const b of buttons()){
     if(del)b.remove();
     else if(b.hasAttribute('data-qc-ask'))b.outerHTML=badge(result?.item||{id,inspection_requested:1});
    }
    await ops.refresh(id,del);
    if(ops.account()===account)notice(number+' · '+(del?t('Номер удалён','已删除单号'):t('Заявка на проверку принята','已申请验货拍照')));
   }catch(err){
    if(ops.account()!==account)return;
    const code=Number(err?.status||String(err).match(/LHHTTP:(\d+)/)?.[1]);
    if([403,404,409].includes(code))try{await ops.refresh(id,true)}catch{}
    const error=code===409?(del?t('Удаление недоступно. Проверьте статус посылки.','货物已入库或已关联业务，无法删除。'):t('Статус посылки изменился. Проверка недоступна.','货件状态已变化，当前无法申请验货。')):
     [403,404].includes(code)?t('Номер недоступен. Обновите список.','无法操作该单号，请刷新列表。'):
     sent?t('Сохранено. Обновите список.','已保存，请刷新列表。'):t('Проверьте соединение и обновите список.','请检查网络并刷新列表，确认操作结果。');
    notice(number+' · '+error,true);
   }finally{
    jobs.delete(id);
    for(const b of buttons())if(b.dataset.busy==='true'){delete b.dataset.busy;b.disabled=!!ops.readOnly?.()}
   }
  },true);
 }
 window.parcelCheck={paint,payload,badge,actions,bind,gallery};

// Poll one visible batch only. Login, explicit refresh, uploads and local camera
// events do not use this timer. Never let a slow response outlive its account.
function watch(root,fetchState,update,refreshRows){
 let timer=0,busy=false,away=false,lastActive=Date.now(),lastTry=0;
 let level=0,quiet=0,errors=0,owner=null,lastKey='',next=0;
 const missing=new Set();
 const floor=()=>level===90?180000:level===70?60000:12000;
 const paused=()=>away||document.hidden||navigator.onLine===false||Date.now()-lastActive>=300000;
 function schedule(){
  clearTimeout(timer);
  if(busy||paused())return;
  timer=setTimeout(check,Math.max(500,next-Date.now()));
 }
 function wake(){
  const idle=Date.now()-lastActive>=300000;
  lastActive=Date.now();
  if(away||document.hidden)return;
  if(idle&&!errors){quiet=0;next=lastTry+floor()}
  if(idle||!timer)schedule();
 }
 function suspend(){away=true;clearTimeout(timer);timer=0}
 function resume(){
  away=false;lastActive=Date.now();
  if(!errors){quiet=0;next=lastTry+floor()}
  schedule();
 }
 const visible=el=>{
  if(!el.getClientRects().length)return false;
  const b=el.getBoundingClientRect();
  return b.bottom>0&&b.top<innerHeight&&b.right>0&&b.left<innerWidth;
 };
 async function check(){
  timer=0;
  if(busy||paused())return;
  const user=root();
  const badges=user?Array.from(document.querySelectorAll('[data-qc-id]')).filter(visible):[];
  const asks=user?Array.from(document.querySelectorAll('#forwarder [data-qc-ask]:not(:disabled)')).filter(visible):[];
  if(!badges.length&&!asks.length){next=Date.now()+12000;schedule();return}
  if(owner!==user){owner=user;lastKey='';errors=quiet=0;missing.clear()}
  const ids=[...new Set([...badges.map(el=>+el.dataset.qcId),...asks.map(el=>+el.dataset.qcAsk)])].filter(id=>Number.isSafeInteger(id)&&id>0).slice(0,300);
  if(!ids.length){next=Date.now()+12000;schedule();return}
  const key=ids.join(',');
  if(key!==lastKey){quiet=0;lastKey=key}
  let changed=false;
  busy=true;lastTry=Date.now();
  try{
   const data=await fetchState(ids);
   if(root()!==user||paused())return;
   if(!Array.isArray(data?.items))throw Error('Invalid inspection list');
   if([0,70,90].includes(data.level))level=data.level;
   const byId=new Map(data.items.map(p=>[+p.id,p]));
   const selected=new Set(ids);
   let opened=null,parcels=false,forwarder=false;
   const reconcile=el=>{
    if(el.closest('#forwarder'))forwarder=true;
    if(el.closest('#packageRows,#overviewRecent,#recent'))parcels=true;
   };
   for(const [id,p] of byId){
    if(!selected.has(id))continue;
    missing.delete(id);
    if(p.received_at||!['submitted','in_transit'].includes(p.status))
     document.querySelectorAll('[data-qc-del="'+id+'"]').forEach(b=>b.remove());
   }
   for(const ask of asks){
    const p=byId.get(+ask.dataset.qcAsk);
    if(p&&ask.isConnected&&!jobs.has(+p.id)&&Number(p.inspection_requested)){
     ask.outerHTML=badge(p);changed=forwarder=true;
    }
   }
   const absent=new Set();
   for(const el of badges){
    const id=+el.dataset.qcId,p=byId.get(id);
    if(!el.isConnected||!selected.has(id)||jobs.has(id))continue;
    const detail=el.closest('#detailBody,#detailContent')&&!el.closest('.ticket-item');
    // A withdrawn request is absent. Fetch the authoritative row once, never
    // infer a permission to reapply or delete from an omitted result alone.
    if(!p){
     if(missing.has(id))continue;
     absent.add(id);
     if(detail)opened=id;else reconcile(el);
     continue;
    }
    const photoChange=+el.dataset.qcPhoto!==Number(p.inspection_photo_id||0);
    const statusChange=el.dataset.qcStatus!==String(p.status||'');
    const html=badge(p,el.dataset.qcOpen!=='0');
    const stage=html.match(/data-qc-stage="([^"]+)"/)?.[1];
    if(!photoChange&&!statusChange&&el.dataset.qcStage===stage)continue;
    changed=true;
    if(detail){opened=id;continue}
    if(photoChange||statusChange)reconcile(el);
    el.outerHTML=html;
   }
   if(opened||parcels||forwarder){
    await Promise.all([opened&&update(opened),parcels&&refreshRows(),forwarder&&window.cargoForwarder?.refreshInspections?.()]);
    for(const id of absent)missing.add(id);
    changed=true;
   }
   errors=0;
   quiet=changed?0:Math.min(4,quiet+1);
  }catch{
   errors=Math.min(6,errors+1);
  }finally{
   busy=false;
   const wait=errors?Math.max(floor(),Math.min(600000,30000*2**(errors-1))):
    Math.min(level===90?600000:level===70?300000:180000,floor()*2**quiet);
   next=Date.now()+wait;
   schedule();
  }
 }
 document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume());
 for(const event of ['offline','pagehide','blur'])window.addEventListener(event,suspend);
 for(const event of ['online','pageshow','focus'])window.addEventListener(event,resume);
 for(const event of ['pointerdown','keydown','scroll','input'])document.addEventListener(event,wake,{passive:true,capture:true});
 next=Date.now()+floor();schedule();
}
window.parcelCheck.watch=watch;



})();

'use strict';

const copy = {
  forwarder: ['Клиенты и отправки','客户与发货'],
  forwarderHelp: ['Заявки, посылки и расчёты','开户审核、包裹与账单'],
  waitingAgent: ['Заявка передана экспедитору. Отслеживайте решение в разделе отправок.','已提交给货代审核，可在发货申请中查看进度。'],
  rememberCode:['Запомнить код','记住账号'],rememberPass:['Запомнить пароль','记住密码'],autoEnter:['Входить автоматически','自动登录'],
  fullMark:['Полный код клиента','完整客户唛头'],
  privateDevice:['Сохраняйте пароль и включайте автовход только на личном компьютере. При выходе из аккаунта сохранённый пароль удаляется.','只在自己的电脑上记住密码或开启自动登录。关闭程序会保留选择，退出登录会清除密码。'],
  forgetLogin:['Забыть данные входа','清除登录信息'],
  deviceLogin:['Вход на этом устройстве','本机登录'],
  loginSaved:['Пароль защищён системой. Для входа нажмите «Войти».','密码已由系统加密保存，点击「登录」即可。'],
  loginAuto:['При запуске вход выполняется автоматически. Чтобы сменить аккаунт, выйдите из него.','下次打开程序会自动登录。切换账户请先退出登录。'],
  loginManual:['Код сохранён. Пароль нужно вводить при каждом входе.','已保存唛头，下次需要输入密码。'],
  loginNone:['Данные для входа не сохранены.','本机未保存登录信息。'],
  loginStored:['Пароль сохранён системой. Автовход выключен.','已加密保存密码，自动登录已关闭。'],
  loginCleared:['Данные входа удалены с этого устройства.','已清除本机登录信息。'],
  loginUnavailable:['Защищённое хранилище системы недоступно. Пароль не сохранён. Введите его вручную.','系统加密存储暂不可用，无法保存密码。请手动输入。'],
  loginRestore:['Не удалось открыть сохранённый пароль. Введите его заново и выберите, сохранять ли его.','无法解锁原先保存的密码。请重新输入并选择是否记住密码。'],
  loginRead:['Не удалось прочитать настройки входа. Введите полный код и пароль.','无法读取登录配置。请手动输入完整唛头和密码。'],
  loginWrite:['Не удалось сохранить настройки входа. Проверьте права записи и свободное место.','登录设置未保存，请检查磁盘空间和写入权限。'],
  loginClear:['Не удалось полностью удалить данные входа. Повторите очистку на этом устройстве.','未能完全清除登录信息，请在本机再次点击「清除登录信息」。'],
  loginExpired:['Сохранённый пароль не подошёл. Введите актуальный пароль.','已保存的密码无法登录，请手动输入当前密码。'],
  loginRequired:['Введите пароль для этого кода.','请输入该唛头的密码。'],
  loginOffline:['Нет связи с сервером. Пароль сохранён. После подключения нажмите «Войти».','连接失败，已保存的密码仍保留。网络恢复后点击「登录」重试。'],
  loginBusy:['Вход уже выполняется.','正在登录，请稍候。'],
  loginSwitch:['Вы вышли из аккаунта. Введите другой код или войдите снова.','已退出，可输入另一个完整唛头切换客户。'],
  authTitle: ['Доставка из Китая под контролем', '中国发货，全程可查'],
  authIntro: ['Добавьте трек-номера, выберите посылки на складе и оформите отправку.', '添加快递单号，跟踪到仓状态，选择货件合并发货。'],
  authArrival: ['Приёмка и фотографии', '签收记录与照片'],
  authRequests: ['Заявки на отправку', '在线提交发货申请'],
  authTracking: ['Счета по отправкам', '按货号核对账单'],
  login: ['Вход в кабинет', '登录客户中心'],
  loginHelp: ['Войдите по номеру клиента и паролю.', '使用客户编号和密码登录。'],
  customerCode: ['Номер клиента', '客户编号'],
  password: ['Пароль', '密码'],
  showPassword: ['Показать пароль', '显示密码'],
  signIn: ['Войти', '登录'],
  register: ['Зарегистрироваться', '注册账户'],
  forgot: ['Забыли пароль?', '找回密码'],
  clientPortal: ['Кабинет клиента', '客户中心'],
  home: ['Обзор', '概览'],
  packages: ['Посылки', '我的货件'],
  shipments: ['Отправки', '发货记录'],
  caseCenter: ['Проблемы', '异常处理'],
  caseCenterHelp: ['Посмотрите замечания склада и передайте, что делать с отправкой.', '查看仓库反馈，选择这票货接下来怎么处理。'],
  account: ['Настройки', '账户设置'],
  logout: ['Выйти', '退出登录'],
  refresh: ['Обновить', '刷新'],
  add: ['Добавить номера', '添加单号'],
  mark: ['Маркировка клиента', '客户唛头'],
  copyMark: ['Скопировать', '复制唛头'],
  copyMarkInstructions: ['Для поставщика', '复制给卖家'],
  markInstructions: ['Укажите на каждой посылке маркировку клиента: {code}.', '请在每件包裹面单上填写客户唛头：{code}。'],
  copied: ['Скопировано', '已复制'],
  copyError: ['Не удалось скопировать.', '复制失败，请手动复制。'],
  recent: ['Последние изменения', '最近货件动态'],
  viewAll: ['Все посылки', '查看全部货件'],
  activeShipments: ['Отправки в работе', '处理中发货申请'],
  viewShipments: ['Все отправки', '查看发货记录'],
  packageSearch: ['Трек-номер, товар или ваш заказ', '搜索单号、货物或订单号'],
  shipmentSearch: ['Маркировка, номер груза или трек-номер', '搜索唛头、货号或快递单号'],
  filterStatus: ['Статус', '按状态筛选'],
  dateFrom: ['С даты', '起始日期'],
  dateTo: ['По дату', '结束日期'],
  searchHistory: ['Найти во всей истории', '查询全部历史'],
  resetHistory: ['Сбросить', '重置条件'],
  badDateRange: ['Дата начала должна быть не позже даты окончания.', '起始日期不能晚于结束日期。'],
  pagePrevious: ['Предыдущая', '上一页'],
  pageNext: ['Следующая', '下一页'],
  historyRange: ['{first}–{last} из {total}', '第 {first}–{last} 项，共 {total} 项'],
  historyOffline: ['Для поиска по всей истории нужна связь с сервером.', '联网后可查询全部历史。'],
  clearSelection: ['Сбросить', '清除选择'],
  requestShipment: ['Оформить отправку', '申请发货'],
  selectVisible: ['Выбрать доступные номера в списке', '勾选当前列表可发货单号'],
  number: ['Трек-номер', '快递单号'],
  status: ['Статус', '状态'],
  weight: ['Вес', '重量'],
  arrived: ['Приёмка', '入库'],
  sentAt: ['Скан на отправку', '出库扫码'],
  actions: ['Действия', '操作'],
  telegramHelp: ['Получайте сообщения о поступлении и отправке посылок.', '接收到仓和发货提醒。'],
  telegramLinked: ['Подключён', '已绑定'],
  telegramUnlinked: ['Не подключён', '未绑定'],
  connectTelegram: ['Подключить Telegram', '绑定 Telegram'],
  disconnectTelegram: ['Отключить Telegram', '解绑 Telegram'],
  telegramOpened: ['Откройте диалог с ботом, нажмите «Старт» и обновите кабинет.', '请在机器人对话里点「开始」，然后刷新客户中心。'],
  confirmTelegram: ['Автоматические уведомления в Telegram прекратятся.', '解绑后将停止 Telegram 自动通知。'],
  security: ['Безопасность', '账户安全'],
  changePassword: ['Изменить пароль', '修改密码'],
  setRecovery: ['Настроить восстановление', '设置找回密码'],
  recoveryOn: ['Секретная фраза для восстановления настроена.', '已设置找回密码的验证短语。'],
  recoveryOff: ['Секретная фраза для восстановления не задана.', '尚未设置找回密码的验证短语。'],
  temporaryPassword: ['Установите новый пароль взамен временного.', '请修改开户时使用的临时密码。'],
  close: ['Закрыть', '关闭'],
  registerTitle: ['Заявка на регистрацию', '申请客户账号'],
  registerHelp: ['Укажите код с маркировки и задайте пароль. После одобрения склада войдите с этим кодом и паролем.', '填写唛头上的客户代码并设置密码。仓库审核通过后，用这个代码和密码登录。'],
  requestedCustomerCode: ['Код клиента (маркировка)', '客户代码（唛头）'],
  requestedCodeExample: ['Например, LH110.', '填写示例：LH110。'],
  requestedCodeInvalid: ['Укажите код в формате LH110 или LH-110.', '请输入类似 LH110 或 LH-110 的客户代码。'],
  passwordHelp: ['Не менее 8 символов, включая буквы и цифры.', '至少 8 个字符，包含字母和数字。'],
  contact: ['Телефон с кодом страны', '手机号码（含国家区号）'],
  phoneHelp: ['Укажите номер, по которому склад сможет связаться с вами.', '请填写仓库可以联系到您的号码。'],
  phoneInvalid: ['Введите + и номер с кодом страны, например +7 999 123-45-67.', '请以 + 和国家区号开头，例如 +86 138 0000 0000。'],
  phonePlaceholder: ['+7 999 123-45-67', '+86 138 0000 0000'],
  phoneRecover: ['Забыли фразу? Свяжитесь со складом', '忘了预留短语？联系仓库'],
  phoneRecoverHelp: ['Введите полный код, например LH999-SA0001, и секретную фразу, указанную при регистрации.', '请填写完整唛头（如 LH999-SA0001）和注册时设置的预留短语。'],
  phoneOpened: ['Сообщите сотруднику свой код клиента. Не отправляйте пароль или секретную фразу.', '请向仓库提供唛头，不要发送原密码或短语。'],
  openError: ['Не удалось открыть ссылку. Попробуйте ещё раз.', '链接打开失败，请重试。'],
  tickets: ['Счета', '货号账单'],
  messages: ['Уведомления', '消息中心'],
  ticketsHelp: ['Суммы, оплаты и состав каждой отправки.', '按货号查看各币种待付金额、付款进度和货件清单。'],
  messagesHelp: ['Статусы посылок, новые расчёты и счета.', '查看货件状态、报价和账单更新。'],
  billLink: ['Счёт и оплата', '账单与付款'],
  shipReady: ['Выбрать для отправки', '选货发货'],
  language: ['Язык интерфейса', '界面语言'],
  overviewGroup: ['Рабочий стол', '业务中心'],
  serviceGroup: ['Сервис', '个人服务'],
  markHelp: ['Попросите продавца указать этот код на каждой посылке.', '请让卖家在每件包裹上标注此唛头。'],
  goods: ['Описание товара', '货物说明'],
  repeatPassword: ['Повторите пароль', '确认密码'],
  recovery: ['Секретная фраза для восстановления', '找回密码的验证短语'],
  recoveryHint: ['Не менее 6 символов. Сохраните фразу отдельно от пароля. Не используйте телефон, код клиента или пароль.', '至少 6 个字符，请和密码分开保管。不能使用手机号、唛头或密码。'],
  invalidPhrase: ['Не используйте пароль, телефон, код клиента или простые повторы в качестве фразы.', '请更换预留短语，不能使用密码、手机号、唛头或简单重复的字符。'],
  differentPw: ['Новый пароль должен отличаться от текущего.', '新密码不能与原密码相同。'],
  retryRecovery: ['Слишком много попыток восстановления. Попробуйте позже.', '找回密码尝试次数过多，请稍后再试或联系仓库。'],
  submitApplication: ['Подать заявку', '提交开户申请'],
  applyDone: ['Заявка принята. После одобрения войдите со своим кодом и паролем.', '申请已提交。审核通过后，用客户代码和刚设置的密码登录。'],
  codeInUse: ['Код уже зарегистрирован или ожидает проверки.', '此客户代码已注册或正在等待审核。'],
  recoverTitle: ['Восстановление пароля', '找回密码'],
  currentPassword: ['Текущий пароль', '当前密码'],
  newPassword: ['Новый пароль', '新密码'],
  passwordMismatch: ['Пароли не совпадают.', '两次输入的密码不一致。'],
  passwordChanged: ['Пароль изменён. Войдите с новым паролем.','密码已修改，请使用新密码重新登录。'],
  recoverySaved: ['Секретная фраза сохранена.', '已保存验证短语。'],
  save: ['Сохранить', '保存'],
  addHelp: ['До 100 номеров за раз. Разделяйте их переносом строки, пробелом или запятой.', '每次最多 100 个单号，可用换行、空格或逗号分隔。'],
  carrier: ['Перевозчик', '承运商'],
  orderRef: ['Ваш номер заказа', '您的订单编号'],
  added: ['Добавлено номеров', '已添加单号'],
  duplicates: ['Повторных номеров', '已跳过重复单号'],
  invalidNumbers: ['Укажите от 1 до 100 номеров, каждый длиной от 5 до 80 символов.', '请输入 1 至 100 个单号，每个单号为 5 至 80 个字符。'],
  uniqueNumbers: ['Уникальных номеров', '不同单号'],
  matchedPool: ['Из них уже приняты складом', '其中已匹配仓库现货'],
  unconfirmed: ['Осталось проверить', '尚待确认'],
  retryUnconfirmed: ['Номера без подтверждения оставлены в поле. Повторите отправку после восстановления связи.', '未确认的单号仍保留在输入框，可恢复后重试。'],
  reviewMode: ['Демо · тестовые данные', '验收模式 · 测试数据'],
  note: ['Комментарий к отправке', '发货备注'],
  noteHelp: ['Направление, адрес или пожелания к отправке', '可填写线路、地址或发货要求'],
  submitShipment: ['Отправить заявку', '提交发货申请'],
  requestSent: ['Заявка на отправку подана.', '发货申请已提交。'],
  selected: ['Выбрано посылок', '已选货件'],
  selectLimit: ['В одну заявку можно включить до 100 посылок.', '每张申请最多可选择 100 个货件。'],
  selectionChanged: ['Часть посылок недоступна. Проверьте выбор и повторите.', '部分货件状态已变更，请重新核对选择。'],
  nothing: ['Пока нет записей.', '暂无记录。'],
  noCurrent: ['Нет текущих посылок. Отправленные номера — в разделе «Отправки».', '暂无待处理包裹。已发货单号请到「发货记录」查看明细。'],
  noMatch: ['Нет записей по выбранным условиям.', '没有符合筛选条件的记录。'],
  noActive: ['Нет активных заявок на отправку.', '暂无处理中的发货申请。'],
  all: ['Все статусы', '全部状态'],
  total: ['Все посылки', '全部货件'],
  pending: ['Ещё не на складе', '尚未到仓'],
  warehouse: ['На складе', '仓库库存'],
  dispatched: ['Отправлено', '已发货'],
  outboundCheck: ['Сверка на складе', '仓库核对'],
  consolidating: ['Консолидация', '正在合箱'],
  shipmentComplete: ['Отправлено', '发货完成'],
  stageHint: ['Идёт сверка трек-номеров перед упаковкой.', '仓库正在核对单号，确认后开始合箱。'],
  packingHint: ['Склад объединяет посылки. Расчёт появится здесь.', '仓库正在合箱，正式报价单会显示在这里。'],
  completeHint: ['Через 24 часа после отправки статус автоматически изменится на «В пути».', '发货完成 24 小时后将自动显示运输中。'],
  transitHint: ['Статус изменился автоматически через 24 часа после отправки.', '此状态在发货完成 24 小时后自动更新。'],
  exceptions: ['Требует внимания', '需要处理'],
  ready: ['Можно отправить', '可申请发货'],
  requested: ['Заявка подана', '待仓库处理'],
  processing: ['Склад обрабатывает', '仓库处理中'],
  picking: ['Сбор посылок', '拣货中'],
  packing: ['Упаковка', '装箱中'],
  readyHandover: ['Упаковка завершена', '已装箱'],
  reviewed: ['Выдача подтверждена', '已确认出库'],
  handed_over: ['Передано перевозчику', '已交承运商'],
  cancelled: ['Отменено', '已取消'],
  submitted: ['Номер добавлен', '客户已添加'],
  in_transit: ['В пути', '运输中'],
  arrivedStatus: ['Прибыло на склад', '已到仓'],
  received: ['Склад принял', '仓库已签收'],
  inspection: ['На проверке', '检查中'],
  waiting_consolidation: ['Ожидает упаковки', '等待合箱'],
  packed: ['Упаковано', '已打包'],
  completed: ['Завершено', '已完成'],
  exception: ['Требует внимания', '异常待处理'],
  unassigned: ['Без клиента', '未匹配客户'],
  details: ['Открыть', '查看'],
  remove: ['Удалить номер', '删除单号'],
  removed: ['Номер удалён.', '单号已删除。'],
  cancelShipment: ['Отменить отправку', '取消申请'],
  shipmentCancelled: ['Заявка отменена.', '发货申请已取消。'],
  cancelHelp: ['Заявку можно отменить, пока склад не начал её обрабатывать.', '仓库开始处理前可以取消发货申请。'],
  back: ['Назад', '返回'],
  shipmentCode: ['Номер груза', '货号'],
  waitingCargo: ['Склад назначит номер', '待仓库添加货号'],
  dateRequested: ['Заявка', '申请时间'],
  dateComplete: ['Завершено', '完成时间'],
  items: ['Посылок', '全部件数'],
  scanned: ['Отсканировано', '已扫出库'],
  boxScanned: ['Отсканировано в коробку', '已扫码装箱'],
  boxNotScanned: ['Ещё не в коробке', '尚未扫码装箱'],
  boxScanAt: ['Сканирование в коробку', '装箱扫码时间'],
  onlyWithoutBox: ['Только без коробки', '仅看未装箱'],
  picked: ['Собрано', '已拣货'],
  boxCount: ['Коробок', '箱数'],
  boxCode: ['Коробка', '箱号'],
  boxes: ['Состав коробок', '分箱明细'],
  unboxed: ['Ожидает упаковки', '待装箱'],
  packedAt: ['Упаковано', '已装箱'],
  reviewedAt: ['Проверено складом', '复核时间'],
  handedOverAt: ['Передано перевозчику', '交运时间'],
  carrierReference: ['Номер перевозчика', '承运单号'],
  linkedCases: ['Замечания по этой отправке', '这票货的异常'],
  caseOpen: ['В работе', '处理中'],
  caseResolved: ['Решено', '已处理'],
  caseAll: ['Все записи', '全部异常'],
  damage: ['Повреждение', '破损'],
  missing: ['Не хватает мест', '少件'],
  ownership: ['Неясна принадлежность', '归属待确认'],
  no_label: ['Нет маркировки', '缺少面单'],
  other: ['Другое', '其他'],
  send_rest: ['Отправить остальные посылки', '先发其余货件'],
  wait_all: ['Дождаться всех посылок', '等齐再发'],
  contactCase: ['Связаться с менеджером', '请客服联系'],
  caseSend: ['Отправить решение', '提交处理意见'],
  caseDecisionNeeded: ['Ждём вашего решения', '等待您选择'],
  caseDecisionSent: ['Решение передано складу.', '处理意见已发给仓库。'],
  caseDecision: ['Ваше решение', '您的处理意见'],
  caseResolution: ['Ответ склада', '仓库处理结果'],
  exportParcels: ['Скачать состав отправки', '下载单票货件明细'],
  statement: ['Ведомость стоимости', '费用清单'],
  downloadStatement: ['Скачать ведомость', '下载费用清单'],
  exportSaved: ['Файл сохранён.', '文件已保存。'],
  lineAmount: ['Сумма', '费用'],
  totalByCurrency: ['Итого по валюте', '按币种合计'],
  noCharges: ['Склад ещё не добавил стоимость.', '仓库尚未录入费用。'],
  unscanned: ['Не отсканировано', '尚未扫描'],
  onlyUnscanned: ['Только неотсканированные', '仅看未扫描'],
  sourceWarehouse: ['Добавил склад', '仓库补录'],
  sourceCustomer: ['Добавил клиент', '客户申请'],
  sourcePool: ['Из нераспознанных посылок склада', '仓库从单号池补入'],
  sourceMissedIntake: ['Добавлено при отправке', '出库补录'],
  noIntakeScan: ['Приёмка не отсканирована', '无入库扫码记录'],
  copyNumbers: ['Копировать номера', '复制单号'],
  photos: ['Фотографии', '货件照片'],
  noPhotos: ['Фотографий пока нет.', '暂无照片。'],
  photoArrival: ['Фото приёмки', '到仓照片'],
  photoPacking: ['Фото упаковки', '打包照片'],
  photoUnavailable: ['Не удалось открыть часть фотографий.', '部分照片暂时无法查看。'],
  photoDownload: ['Скачать фото','下载照片'],
  photoDownloadError: ['Не удалось сохранить фото. Обновите список и повторите попытку.','照片保存失败，请刷新后重试。'],
  photoProtected: ['Фото защищено от удаления','照片受保护，暂不清理'],
  photoWaiting: ['Хранение до отправки','未出库，照片保留中'],
  photoExpires: ['Скачайте до','请在此时间前下载'],
  photoExpiring: ['Срок хранения фото заканчивается','货件照片即将到期'],
  photoOpen: ['К фотографиям','查看照片'],
  quote: ['Расчёт за посылку', '单件报价'],
  shipmentQuote: ['Расчёт за весь груз', '整票报价单'],
  quoteLink: ['Расчёт', '整票报价'],
  hasQuote: ['С расчётом стоимости', '有整票报价'],
  viewSheet: ['Посмотреть расчёт', '查看报价单'],
  saveSheet: ['Сохранить', '保存图片'],
  enlargeSheet: ['Увеличить', '放大'],
  fitSheet: ['По ширине', '适应宽度'],
  sheetUnavailable: ['Расчёт временно недоступен. Откройте отправку ещё раз.', '报价单暂时无法查看，请重新打开发货记录。'],
  sheetUpdated: ['Расчёт изменился. Откройте его заново и сохраните последнюю версию.', '报价单已更新，请重新打开后保存最新版。'],
  size: ['Размеры', '尺寸'],
  dimensionsUnit: ['см', '厘米'],
  weightUnit: ['кг', '公斤'],
  timeline: ['История статусов', '状态记录'],
  homeHelp: ['Приёмка, изменения статусов и активные отправки.', '查看仓库签收、货件动态和处理中发货申请。'],
  packagesHelp: ['Добавляйте номера и выбирайте принятые складом посылки для отправки.', '添加快递单号，并勾选符合条件的到仓货件申请发货。'],
  shipmentsHelp: ['Состав каждого груза и ход складского сканирования.', '按客户唛头查看货号、全部单号和出库进度。'],
  accountHelp: ['Пароль, восстановление и уведомления.', '管理密码、找回验证和通知。'],
  fetching: ['Обновление…', '正在同步…'],
  loading: ['Загрузка…', '正在读取…'],
  synced: ['Обновлено', '已同步'],
  offline: ['Сохранённые данные · только просмотр', '离线缓存 · 仅可查看'],
  syncFailed: ['Синхронизация не удалась.', '同步失败。'],
  loginError: ['Неверный номер клиента или пароль.', '客户编号或密码错误。'],
  loginCodeHint: ['Введите полный код с маркировки, например LH999 или LH999-SA0001. Сохраните дефисы и нули.','请使用完整唛头登录，例如 LH999 或 LH999-SA0001。保留横线和数字前面的零。'],
  loginCodeInvalid: ['Введите полный код, например LH999-SA0001. Допустимы латинские буквы, цифры и дефис (-).', '请输入完整唛头，如 LH999-SA0001，仅限英文字母、数字和半角横线。'],
  liveLogin: ['Кабинет Cargo-1226', 'Cargo-1226 客户中心'],
  reviewLogin: ['Войдите с тестовым аккаунтом.', '请使用本地验收账号登录。'],
  loginLimited: ['Слишком много попыток входа. Проверьте номер клиента и пароль, затем повторите попытку.', '登录尝试过多。请先核对客户编号和密码，再重试。'],
  loginRetryIn: ['Повторите попытку через {seconds} сек.', '请在 {seconds} 秒后重试。'],
  accountError: ['Используйте аккаунт клиента.', '请使用客户账号登录。'],
  reconnect: ['Сеанс завершён. Войдите снова.', '登录已过期，请重新登录。'],
  autoLogin: ['Проверка сохранённого входа…', '正在检查已登录账户…'],
  dataLimit: ['В списке до 300 последних посылок.', '列表显示最近最多 300 个货件。'],
  dispatchNotice: ['Скан на отправку', '已扫出库'],
  genericError: ['Не удалось выполнить операцию. Повторите попытку.', '操作未完成，请重试。'],
  networkError: ['Нет связи с сервером. Проверьте подключение.', '无法连接服务器，请检查网络。'],
  attempt15: ['Слишком много попыток. Повторите через 15 минут.', '尝试次数过多，请 15 分钟后重试。'],
  attempt30: ['Слишком много попыток. Повторите через 30 минут.', '尝试次数过多，请 30 分钟后重试。'],
  allDuplicates: ['Все указанные номера уже есть в системе.', '输入的单号都已存在。'],
  oldPassword: ['Текущий пароль неверен.', '当前密码错误。'],
  weakPassword: ['Используйте не менее 8 символов.', '密码至少需要 8 个字符。'],
  passwordLetters: ['Добавьте в пароль буквы и цифры.', '密码需包含字母和数字。'],
  recoveryIncorrect: ['Номер клиента или секретная фраза неверны.', '客户编号或验证短语错误。'],
  recoveryShort: ['Используйте не менее 6 символов.', '验证短语至少需要 6 个字符。'],
  shipmentConflict: ['Часть посылок недоступна или уже в другой заявке. Обновите список.', '部分货件暂不可发或已加入其他申请，请刷新清单。'],
  cancelConflict: ['Склад уже начал обработку. Заявку отменить нельзя.', '仓库已开始处理，这张申请无法取消。'],
  removeConflict: ['После приёмки номер удалить нельзя.', '仓库签收后无法删除单号。'],
  registrationDuplicate: ['Заявка уже получена. Дождитесь ответа менеджера.', '已收到开户申请，请等待工作人员回复。'],
  telegramUnavailable: ['Telegram временно недоступен.', 'Telegram 机器人暂不可用。'],
  notFound: ['Запись не найдена. Обновите список.', '未找到记录，请刷新列表。'],
  noPermission: ['Недостаточно прав.', '无权执行此操作。']
};

const serverErrors = new Map([
  ['LOGIN_CODE','loginCodeInvalid'],['LOGIN_RESTORE','loginRestore'],['LOGIN_EXPIRED','loginExpired'],
  ['LOGIN_REQUIRED','loginRequired'],['LOGIN_READ','loginRead'],['LOGIN_WRITE','loginWrite'],
  ['LOGIN_CLEAR','loginClear'],['LOGIN_UNAVAILABLE','loginUnavailable'],['LOGIN_BUSY','loginBusy'],
  ['Слишком много попыток восстановления. Попробуйте позже.', 'retryRecovery'],
  ['Выберите другую секретную фразу.', 'invalidPhrase'],
  ['Укажите секретную фразу для восстановления.', 'recoveryShort'],
  ['Задайте новый пароль, отличный от текущего.', 'differentPw'],
  ['PHONE_INVALID', 'phoneInvalid'],
  ['Неверный номер клиента или пароль', 'loginError'],
  ['Слишком много попыток. Повторите через 15 минут.', 'attempt15'],
  ['Слишком много попыток. Повторите через 30 минут.', 'attempt30'],
  ['Все указанные номера уже есть в системе', 'allDuplicates'],
  ['Текущий пароль неверен', 'oldPassword'],
  ['Добавьте в пароль буквы и цифры', 'passwordLetters'],
  ['Номер клиента или контрольная информация неверны', 'recoveryIncorrect'],
  ['Контрольная информация должна содержать не менее 6 символов', 'recoveryShort'],
  ['Часть посылок недоступна для отправки', 'shipmentConflict'],
  ['Часть посылок уже включена в заявку', 'shipmentConflict'],
  ['Заявку нельзя отменить: склад уже начал обработку', 'cancelConflict'],
  ['Заявку нельзя отменить после начала сканирования', 'cancelConflict'],
  ['После приёмки на склад номер удалить нельзя', 'removeConflict'],
  ['Заявка уже получена. Пожалуйста, дождитесь ответа менеджера.', 'registrationDuplicate'],
  ['Этот код уже зарегистрирован или ожидает проверки.', 'codeInUse'],
  ['Укажите код в формате LH110', 'requestedCodeInvalid'],
  ['Telegram-бот ещё не подключён', 'telegramUnavailable'],
  ['Отправление не найдено', 'notFound'],
  ['Заявка на отправку не найдена', 'notFound'],
  ['Проверьте номера отправлений', 'invalidNumbers']
]);

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const language = () => localStorage.getItem('lang') === 'zh' ? 'zh' : 'ru';
let lang = language();
const t = key => copy[key]?.[lang === 'zh' ? 1 : 0] || '—';
const e = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);
const date = (value, short = false) => {
  if (!value) return '—';
  const parsed = new Date(/^\d{4}-\d{2}-\d{2} /.test(value) ? value.replace(' ', 'T') + 'Z' : value);
  if (Number.isNaN(+parsed)) return '—';
  return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'ru-RU', {
    ...(short ? { month: 'short', day: 'numeric' } : { year: 'numeric', month: '2-digit', day: '2-digit' }),
    hour: '2-digit', minute: '2-digit'
  }).format(parsed);
};

const state = {
  view: 'home', user: null, data: null, syncing: false, selection: new Set(),
  packageFilter: '', shipmentFilter: '', detail: null, confirm: null, revision: 0,
  syncError: false, selectedPackages: new Map(), history: {}, caseRows: null, caseLoading: false, caseToken: null
};
const bucket = {
  pending: ['submitted', 'in_transit'],
  warehouse: ['arrived', 'received', 'inspection', 'waiting_consolidation', 'packed'],
  dispatched: ['dispatched', 'completed'],
  exceptions: ['exception'],
  ready: ['received', 'inspection']
};
const viewHelp = { tickets: 'ticketsHelp', messages: 'messagesHelp', home: 'homeHelp', packages: 'packagesHelp', shipments: 'shipmentsHelp', caseCenter: 'caseCenterHelp', account: 'accountHelp' };

viewHelp.forwarder='forwarderHelp';
const items = () => state.data?.packages.packages || [];
const shipments = () => state.data?.shipments.shipments || [];
const readOnly = () => !state.user || state.syncing || state.syncError || !state.data || !!state.data.offline;
const findPackage = id => items().find(item => Number(item.id) === id) ||
  state.history.packages?.rows?.find(item => Number(item.id) === id) || state.selectedPackages.get(id);
const findShipment = id => state.history.shipments?.rows?.find(item => Number(item.id) === id) ||
  shipments().find(item => Number(item.id) === id);
// A parcel scan is recorded before its shipment is closed. The server owns the
// outbound phase and the 24h transition. Inbound in_transit is a separate state.
const outboundKeys = new Map([['scanning','outboundCheck'], ['consolidating','consolidating'],
  ['completed','shipmentComplete'], ['in_transit','in_transit']]);
function dispatchKey(row) {
  if (!row || row.status === 'cancelled' || row.status === 'exception') return '';
  return outboundKeys.get(row.dispatch_phase) || '';
}
window.cargoDispatchLabel = row => dispatchKey(row) ? t(dispatchKey(row)) : '';
const stageOf = shipment => dispatchKey(shipment) || shipment.stage || shipment.status;
function parcelStage(item, shipment) {
  return dispatchKey(item) || (item.status==='dispatched' && (item.scanned_at || item.dispatched_at) && dispatchKey(shipment)) || item.status;
}
function shipmentHint(shipment) {
  const key = ({outboundCheck:'stageHint',consolidating:'packingHint',shipmentComplete:'completeHint',in_transit:'transitHint'})[dispatchKey(shipment)];
  return key ? '<p class="muted">' + t(key) + '</p>' : '';
}
function hasBoxWorkflow(s) {
  return !dispatchKey(s) && s.operations_enabled !== false && s.operations_enabled !== 0 &&
    ['picking', 'packing', 'ready', 'reviewed', 'handed_over'].includes(s.stage);
}
const stageLabel = stage => stage === 'ready' ? 'readyHandover' : stage;
const mark = shipment => shipment?.customer_code || state.user?.customerCode || '—';
const supportsShipment = item => !!item && bucket.ready.includes(item.status);
const formatWeight = weight => weight == null ? '—' : e(weight) + ' ' + t('weightUnit');

function badge(key, packageStatus = false) {
  const positive = ['received', 'dispatched', 'completed', 'shipmentComplete', 'handed_over', 'reviewed', 'readyHandover'];
  const warning = ['inspection', 'waiting_consolidation', 'requested', 'processing', 'picking', 'packing', 'outboundCheck', 'consolidating'];
  const tone = positive.includes(key) ? 'positive' : warning.includes(key) ? 'warning' : key === 'exception' ? 'critical' : 'neutral';
  const label = packageStatus && key === 'arrived' ? 'arrivedStatus' : key;
  return '<span class="badge" data-tone="' + tone + '">' + t(label) + '</span>';
}

function text(selector, value) {
  $(selector).textContent = value;
}

function feedback(selector, message, kind = 'error') {
  const element = $(selector);
  element.textContent = message;
  element.dataset.kind = kind;
  element.hidden = !message;
}

function translateStatic() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'ru';
  window.client.setLanguage?.(lang);
  for (const node of $$('[data-t]')) node.textContent = t(node.dataset.t);
  for (const node of $$('[data-ph]')) node.placeholder = t(node.dataset.ph);
  for (const node of $$('[data-label]')) node.setAttribute('aria-label', t(node.dataset.label));
  for (const node of $$('[data-lang]')) node.setAttribute('aria-pressed', String(node.dataset.lang === lang));
  const caseStatus = $('#caseStatus');
  const caseFilter = caseStatus.value || 'open';
  caseStatus.replaceChildren(...[['open', 'caseOpen'], ['resolved', 'caseResolved'], ['all', 'caseAll']].map(
    ([value, key]) => new Option(t(key), value, false, value === caseFilter)));
  const packageFilters = [['', 'all'], ['ready', 'ready'], ['pending', 'pending'], ['warehouse', 'warehouse'], ['dispatched', 'dispatchNotice'], ['exceptions', 'exceptions']];
  const shipmentFilters = [['', 'all'], ...['requested', 'processing', 'dispatched', 'cancelled'].map(key => [key, key])];
  $('#packageFilter').innerHTML = packageFilters.map(([key, label]) => '<option value="' + key + '">' + t(label) + '</option>').join('');
  $('#shipmentFilter').innerHTML = shipmentFilters.map(([key, label]) => '<option value="' + key + '">' + t(label) + '</option>').join('');
  $('#packageFilter').value = state.packageFilter;
  $('#shipmentFilter').value = state.shipmentFilter;
}

function empty(key = 'nothing') {
  return '<p class="empty">' + t(key) + '</p>';
}

function renderPhotoAlerts() {
  const panel = $('#photoAlerts');
  const rows = (state.data?.photoAlerts || []).filter(row => row.event_type === 'photo_expiring' &&
    Number.isSafeInteger(+row.package_id) && +row.package_id > 0 && (!row.expires_at || Date.parse(row.expires_at) > Date.now()));
  panel.hidden = !rows.length || !['home','forwarder'].includes(state.view);
  if (panel.hidden) { panel.replaceChildren(); return; }
  const opened = panel.querySelector('details')?.open;
  const list = rows.map(row => '<div><span>' + e(lang === 'zh' ? row.message_zh : row.message_ru)
    + '</span><button type="button" class="text-button" data-package="' + Number(row.package_id) + '">' + t('photoOpen') + ' ›</button></div>');
  const extra = list.length > 1 ? '<details' + (opened?' open':'') + '><summary>' + (lang === 'zh' ? '更多提醒' : 'Другие напоминания')
    + ' (' + (list.length-1) + ')</summary>' + list.slice(1).join('') + '</details>' : '';
  panel.innerHTML = '<strong>' + t('photoExpiring') + '</strong>' + list[0] + extra;
}
function titleAndToolbar() {
  renderPhotoAlerts();
  text('#viewTitle', t(state.view));
  text('#viewHelp', t(viewHelp[state.view]));
  if(state.view==='forwarder')window.cargoForwarder?.title();
  $('#pageAdd').hidden = !['home', 'packages'].includes(state.view);
  for (const view of $$('.view')) view.hidden = view.id !== state.view;
  for (const button of $$('#nav [data-view]')) {
    if (button.dataset.view === state.view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

function go(view) {
  if(window.cargoForwarder?.child&&view!=='account')view='forwarder';
  if(view==='forwarder' && !window.cargoForwarder?.enabled)return;
  if (!viewHelp[view]) return;
  state.view = view;
  titleAndToolbar();
  window.customerCenter?.navigate(view);
  window.scrollTo({ top: 0 });
  if (view === 'caseCenter' && state.data?.workflow?.cases && state.caseRows === null) void loadCases();
}

function renderSync() {
  const sync = $('#sync');
  sync.dataset.kind = readOnly() ? 'offline' : 'fresh';
  if (state.syncing) sync.textContent = t('fetching');
  else if (state.data?.offline) sync.textContent = t('offline') + ' · ' + date(state.data.syncedAt, true);
  else if (!state.data || state.syncError) sync.textContent = t('syncFailed');
  else sync.textContent = t('synced') + ' · ' + date(state.data.syncedAt, true);
  $('#refresh').disabled = state.syncing;
}

function disableWrites() {
  for (const node of $$('[data-write]')) node.disabled = readOnly() || node.dataset.busy === 'true';
  for (const checkbox of $$('[data-pick]')) checkbox.disabled = readOnly();
  renderSelection();
}

function renderOverview() {
  const counts = state.data?.dashboard.counts ?? {};
  $('#stats').innerHTML = ['total', 'pending', 'warehouse', 'dispatched', 'exceptions'].map(key =>
    '<button type="button" data-bucket="' + (key === 'total' ? '' : key) + '"><svg aria-hidden="true"><use href="#stat-' + key + '"></use></svg><strong>' + (Number(counts[key]) || 0)
    + '</strong><span>' + t(key === 'dispatched' ? 'dispatchNotice' : key) + '</span></button>').join('');
  $('#customerTodo').innerHTML = window.cargoTicket?.todo(shipments(),'data-invoice') || '';
  const recent = items().slice(0, 5);
  $('#recent').innerHTML = recent.map(item => '<div class="activity-row"><div><button type="button" class="text-button tracking" data-package="'
    + Number(item.id) + '">' + e(item.tracking_number) + '</button><br>' + badge(parcelStage(item), true)
    + window.parcelCheck.badge(item) + window.parcelCheck.actions(item) + '</div><time>' + date(item.latest_event_at || item.updated_at, true) + '</time></div>').join('') || empty();
  $('#recentShipments').innerHTML = shipments().filter(s => ['requested', 'processing'].includes(s.status)).slice(0, 4).map(s =>
    '<div class="activity-row"><div><button type="button" class="text-button" data-shipment="' + Number(s.id) + '">'
    + e(s.ticket_number || mark(s)) + '</button><br>' + badge(stageLabel(stageOf(s))) + '</div><time>'
    + date(s.created_at, true) + '</time></div>').join('') || empty('noActive');
}

function visiblePackages() {
  if (state.history.packages?.rows) return state.history.packages.rows;
  const query = $('#packageSearch').value.trim().toLowerCase();
  const statuses = bucket[state.packageFilter];
  return items().filter(item => (!statuses || statuses.includes(item.status))
    && (!query || [item.tracking_number, item.description, item.courier, item.order_reference]
      .some(value => String(value || '').toLowerCase().includes(query))));
}

function renderSelection() {
  text('#selectionCount', t('selected') + ' · ' + state.selection.size);
  $('#clearSelection').disabled = !state.selection.size;
  $('#requestShipment').disabled = readOnly() || !state.selection.size;
  const eligible = visiblePackages().filter(supportsShipment);
  const selectedCount = eligible.filter(item => state.selection.has(Number(item.id))).length;
  const all = $('#selectVisible');
  all.disabled = readOnly() || !eligible.length;
  all.checked = selectedCount > 0 && selectedCount === eligible.length;
  all.indeterminate = selectedCount > 0 && selectedCount < eligible.length;
}

function renderPackages() {
  const rows = visiblePackages();
  $('#packageRows').innerHTML = rows.map(item => {
    const id = Number(item.id);
    const checked = state.selection.has(id);
    const check = supportsShipment(item)
      ? '<input type="checkbox" data-pick="' + id + '" aria-label="' + e(t('selectVisible') + ' ' + item.tracking_number) + '"'
        + (checked ? ' checked' : '') + (readOnly() ? ' disabled' : '') + '>'
      : '—';
    return '<tr' + (checked ? ' class="is-selected"' : '') + '><td>' + check + '</td><td>'
      + '<button type="button" class="text-button tracking" data-package="' + id + '">' + e(item.tracking_number) + '</button>'
      + window.parcelCheck.badge(item) + window.parcelCheck.actions(item) + (Number(item.photo_count)>0?'<small>' +t('photos')+' · '+Number(item.photo_count)+'</small>':'') + '<small>' + e([item.courier, item.description, item.order_reference].filter(Boolean).join(' · ')) + '</small>'
      + '</td><td>' + badge(parcelStage(item), true) + '</td><td data-caption="' + e(t('weight')) + '">' + formatWeight(item.weight_kg)
      + '</td><td data-caption="' + e(t('arrived')) + '"><time>' + date(item.received_at || item.arrived_at) + '</time></td><td data-caption="' + e(t('sentAt')) + '"><time>' + date(item.dispatched_at)
      + '</time></td><td class="actions"><button type="button" class="text-button" data-package="' + id + '">'
      + t('details') + '</button>' + '</td></tr>';
  }).join('') || '<tr><td colspan="7">' + empty(items().length ? 'noMatch' : 'noCurrent') + '</td></tr>';
  text('#packageLimit', !state.history.packages?.rows && items().length >= 300 ? t('dataLimit') : '');
  renderPageControls('packages');
  renderSelection();
  disableWrites();
}

function invoiceButton(s) {
  return s.status === 'cancelled' ? '' : '<button class="text-button" type="button" data-invoice="' + Number(s.id) + '">' + (window.cargoTicket?.due(s) ? t('billLink') : lang==='zh' ? '货号账单' : 'Счёт по партии') + '</button>';
}

function renderShipments() {
  const query = $('#shipmentSearch').value.trim().toLowerCase();
  const filter = $('#shipmentFilter');
  const hasSheetSupport = shipments().some(row => 'quote_sheet_at' in row);
  if (hasSheetSupport && !filter.querySelector('[value=quoted]')) filter.add(new Option(t('hasQuote'), 'quoted'));
  if (!hasSheetSupport) filter.querySelector('[value=quoted]')?.remove();
  filter.value = state.shipmentFilter;
  const matchesStatus = s => state.shipmentFilter === 'quoted' ? !!s.quote_sheet_at : (!state.shipmentFilter || s.status === state.shipmentFilter);
  const filtered = state.history.shipments?.rows || shipments().filter(s => matchesStatus(s)
    && (!query || [s.ticket_number, s.tracking_numbers, mark(s)].some(value => String(value || '').toLowerCase().includes(query))));
  $('#shipmentList').innerHTML = filtered.map(s => {
    const total = Number(s.item_count) || 0, scanned = Number(s.scanned_count) || 0;
    const active = ['requested', 'processing'].includes(s.status);
    const cancel = stageOf(s) === 'requested' && scanned === 0
      ? '<button class="text-button danger" type="button" data-cancel="' + Number(s.id) + '" data-write>' + t('cancelShipment') + '</button>'
      : '';
    return '<article class="shipment-card"><div><small>' + t('mark') + '</small><button type="button" class="text-button shipment-key" data-shipment="'
      + Number(s.id) + '">' + e(mark(s)) + '</button><small>' + t('dateRequested') + ' · ' + date(s.created_at, true) + '</small></div>'
      + '<div><small>' + t('shipmentCode') + '</small><b class="cargo">' + e(s.ticket_number || t('waitingCargo')) + '</b>'
      + (s.dispatched_at ? '<small>' + t('dateComplete') + ' · ' + date(s.dispatched_at, true) + '</small>' : '')
      + (s.quote_sheet_at ? '<button type="button" class="text-button" data-sheet="' + Number(s.id) + '">' + t('quoteLink') + ' · ' + date(s.quote_sheet_at, true) + '</button>' : '') + '</div>'
      + '<div>' + badge(stageLabel(stageOf(s))) + '<div class="progress"><progress value="' + scanned + '" max="' + Math.max(total, 1)
      + '" aria-label="' + t(hasBoxWorkflow(s) ? 'boxScanned' : 'scanned') + '"></progress><b>' + scanned + '/' + total + '</b></div>'
      + (active ? '<small>' + t(hasBoxWorkflow(s) ? 'boxNotScanned' : 'unscanned') + ' · ' + Math.max(0, total - scanned) + '</small>' : '') + '</div>'
      + '<div><button class="text-button" type="button" data-shipment="' + Number(s.id) + '">' + t('details') + '</button>' + invoiceButton(s) + cancel + '</div>' + (window.cargoTicket?.summary(s)||'') + '</article>';
  }).join('') || empty(shipments().length ? 'noMatch' : 'nothing');
  renderPageControls('shipments');
  disableWrites();
}

function renderPageControls(type) {
  const element = $('#' + type + 'Pagination');
  const page = state.history[type];
  element.hidden = !page?.rows;
  if (!page?.rows) {
    element.replaceChildren();
    return;
  }
  const { total, offset, limit } = page;
  const range = t('historyRange').replace('{first}', total ? offset + 1 : 0)
    .replace('{last}', Math.min(offset + page.rows.length, total)).replace('{total}', total);
  element.innerHTML = '<button type="button" class="btn subtle" data-history="' + type + '" data-offset="'
    + Math.max(0, offset - limit) + '"' + (page.loading || offset <= 0 ? ' disabled' : '') + '>' + t('pagePrevious')
    + '</button><span class="muted">' + range + '</span><button type="button" class="btn subtle" data-history="'
    + type + '" data-offset="' + (offset + limit) + '"' + (page.loading || offset + limit >= total ? ' disabled' : '') + '>'
    + t('pageNext') + '</button>';
}

function setHistory(type, oldPage) {
  if (type === 'packages') {
    for (const row of oldPage?.rows || []) {
      const id = Number(row.id);
      if (state.selection.has(id)) state.selectedPackages.set(id, row);
    }
  }
  delete state.history[type];
  feedback('#' + type + 'HistoryNotice', '');
  (type === 'packages' ? renderPackages : renderShipments)();
}

async function searchHistory(type, offset = 0, previous = null) {
  if (!state.data?.workflow?.search || !state.user) return;
  const notice = '#' + type + 'HistoryNotice';
  if (readOnly()) return feedback(notice, t('historyOffline'));
  const isPackages = type === 'packages';
  const form = $(isPackages ? '#packageHistory' : '#shipmentHistory');
  const input = previous || {
    ...Object.fromEntries(new FormData(form)),
    q: $(isPackages ? '#packageSearch' : '#shipmentSearch').value.trim(),
    status: isPackages ? state.packageFilter : state.shipmentFilter
  };
  if (input.from && input.to && input.from > input.to) return feedback(notice, t('badDateRange'));
  const page = { ...state.history[type], input, loading: true };
  state.history[type] = page;
  renderPageControls(type);
  feedback(notice, t('loading'), 'info');
  try {
    const result = await (isPackages ? window.client.searchPackages : window.client.searchShipments)({ ...input, offset });
    if (state.history[type] !== page) return;
    const rows = result[type];
    const total = Math.max(0, Number(result.total) || 0);
    const limit = Math.max(1, Number(result.limit) || 50);
    const start = Math.max(0, Number(result.offset) || 0);
    if (offset && rows.length === 0 && total > 0 && offset >= total) {
      return void searchHistory(type, Math.floor((total - 1) / limit) * limit, input);
    }
    state.history[type] = { rows, total, offset: start, limit, input };
    if (isPackages) {
      for (const row of rows) {
        const id = Number(row.id);
        if (!state.selection.has(id)) continue;
        if (supportsShipment(row)) state.selectedPackages.set(id, row);
        else {
          state.selectedPackages.delete(id);
          state.selection.delete(id);
        }
      }
    }
    feedback(notice, '');
    (isPackages ? renderPackages : renderShipments)();
  } catch (error) {
    if (state.history[type] !== page) return;
    page.loading = false;
    renderPageControls(type);
    feedback(notice, t(errorKey(error)));
  }
}

const caseOptionKeys = [['send_rest', 'send_rest'], ['wait_all', 'wait_all'], ['contact', 'contactCase']];
const caseKinds = ['damage', 'missing', 'ownership', 'no_label', 'other'];
const caseLabel = decision => caseOptionKeys.find(([value]) => value === decision)?.[1] || '';
function renderCases() {
  const list = $('#caseList');
  const count = $('#caseCount');
  const rows = state.caseRows || [];
  const awaiting = $('#caseStatus').value !== 'resolved' && rows.filter(item => item.status === 'open' && !item.decision).length;
  count.hidden = !awaiting;
  count.textContent = awaiting || '';
  list.innerHTML = rows.map(item => {
    const id = Number(item.id);
    const heading = t(caseKinds.includes(item.kind) ? item.kind : 'other');
    const resolved = item.status === 'resolved';
    const target = [item.ticket_number, item.tracking_number].filter(Boolean).map(e).join(' · ');
    const comment = item.note ? '<p>' + e(item.note) + '</p>' : '';
    const resolution = item.resolution ? '<p class="case-resolution"><b>' + t('caseResolution') + '</b> ' + e(item.resolution) + '</p>' : '';
    const decision = item.decision
      ? '<p class="muted"><b>' + t('caseDecision') + '</b> ' + t(caseLabel(item.decision)) + '</p>' : '';
    const chooser = !resolved && !item.decision
      ? '<form class="case-decision" data-case-decision="' + id + '"><label><span>' + t('caseDecisionNeeded') + '</span>'
        + '<select name="decision" required><option value=""></option>' + caseOptionKeys.map(([v, k]) => '<option value="' + v + '">' + t(k) + '</option>').join('')
        + '</select></label><button type="submit" class="btn primary" data-write>' + t('caseSend') + '</button></form>'
      : '';
    const related = Number(item.shipment_id) ? '<button type="button" class="text-button" data-shipment="' + Number(item.shipment_id) + '">' + t('details') + '</button>' : '';
    const photos = Number(item.photo_id) && Number(item.package_id) ? '<button type="button" class="text-button" data-package="' + Number(item.package_id) + '">' + t('photos') + '</button>' : '';
    return '<article class="case-row"><header><div><h3>' + heading + '</h3><span class="tracking">' + target
      + '</span></div><span class="badge" data-tone="' + (resolved ? 'positive' : 'warning') + '">' + t(resolved ? 'caseResolved' : 'caseOpen')
      + '</span></header><small class="muted">' + date(item.updated_at || item.created_at) + '</small>' + comment + decision + resolution
      + (related || photos ? '<div class="ticket-tools">' + related + photos + '</div>' : '') + chooser + '</article>';
  }).join('') || empty(state.caseLoading ? 'loading' : 'nothing');
}

async function loadCases() {
  if (!state.data?.workflow?.cases || !state.user) return;
  if (readOnly()) return feedback('#caseNotice', t('historyOffline'));
  const token = {};
  state.caseToken = token;
  state.caseLoading = true;
  const status = $('#caseStatus').value;
  if (state.caseFilter !== status) state.caseRows = null;
  renderCases();
  feedback('#caseNotice', t('loading'), 'info');
  try {
    const { cases } = await window.client.shipmentCases({ status });
    if (state.caseToken !== token) return;
    state.caseRows = cases;
    state.caseFilter = status;
    feedback('#caseNotice', '');
  } catch (error) {
    if (state.caseToken === token) feedback('#caseNotice', t(errorKey(error)));
  } finally {
    if (state.caseToken === token) {
      state.caseLoading = false;
      renderCases();
      disableWrites();
    }
  }
}

function renderAccount() {
  if (!state.user) return;
  const features = state.data?.workflow;
  $('#caseNav').hidden = !features?.cases;
  for (const id of ['#packageHistory', '#shipmentHistory']) $(id).hidden = !features?.search;
  text('#userName', state.user.name || mark());
  text('#userCode', mark());
  text('#avatar', String(state.user.name || mark()).trim().slice(0, 2).toUpperCase());
  text('#heroMark', mark());
  text('#telegramState', t(state.user.telegramLinked ? 'telegramLinked' : 'telegramUnlinked'));
  text('#telegram', t(state.user.telegramLinked ? 'disconnectTelegram' : 'connectTelegram'));
  text('#recoveryState', t(state.user.recoveryConfigured ? 'recoveryOn' : 'recoveryOff'));
}

function render() {
  renderSync();
  if (!state.user) return;
  titleAndToolbar();
  renderAccount();
  renderOverview();
  renderPackages();
  renderShipments();
  renderCases();
  disableWrites();
}

function showAuth() {
  $('#photoAlerts').hidden = true;
  $('#photoAlerts').replaceChildren();
  window.cargoForwarder?.reset();
  window.customerCenter?.reset();
  state.revision++;
  state.detail = null;
  clearSheet();
  state.user = null;
  state.data = null;
  state.syncing = false;
  state.syncError = false;
  state.selection.clear();
  state.selectedPackages.clear();
  state.history = {};
  state.caseRows = null;
  state.caseLoading = false;
  state.caseToken = null;
  for (const id of ['#packageHistory', '#shipmentHistory']) $(id).reset();
  state.packageFilter = '';
  state.shipmentFilter = '';
  $('#packageSearch').value = '';
  $('#shipmentSearch').value = '';
  $('#workspace').hidden = true;
  $('#auth').hidden = false;
  for (const dialog of $$('dialog[open]')) dialog.close();
  $('#loginForm').reset();
  $('#loginForm').elements.password.type = 'password';
  forgetField();
  $('#deviceLogin').hidden=true;
  $('#deviceLoginInfo').textContent='';
  devicePrefs=null;
  for(const field of $$('dialog input[type=password]'))field.value='';
}

function enter(user) {
  if (!user || user.role !== 'customer') throw new Error('CUSTOMER_REQUIRED');
  state.user = user;
  state.data = null;
  state.syncError = false;
  state.selection.clear();
  $('#temporaryNote').hidden=!user.resetRequired;
  const ask=!!user.resetRequired&&!user.recoveryConfigured;
  $('#replacePhrase').hidden=!ask;
  const phrase=$('#changeForm').elements.recovery;phrase.disabled=!ask;phrase.required=ask;
  const submit=$('#changeForm button.primary');
  submit.toggleAttribute('data-write',!user.resetRequired);
  if(user.resetRequired){
    submit.disabled=false;$('#changeForm').reset();feedback('#changeMsg','');
    $('#workspace').hidden=true;$('#changeDialog').showModal();return;
  }
  $('#auth').hidden = true;
  $('#workspace').hidden = false;
  window.cargoForwarder?.start({user,show:()=>go('forwarder'),home:()=>go('home'),refresh:()=>refresh({skipForwarder:true}),detail:id=>detail('package',id),
    security:()=>go('account'),logout:()=>$('#logout').click(),add:data=>window.client.add(data),remove:id=>window.client.remove(id)});
  feedback('#globalMsg', user.mustChangePassword ? t('temporaryPassword') : '', 'info');
  go(user.mustChangePassword ? 'account' : 'home');
  render();
}

function errorKey(error) {
  const message = String(error?.message || error);
  const [prefix, detail] = message.startsWith('LHHTTP:') ? message.slice(7).split(/:(.*)/s) : ['', message];
  if (message === 'CUSTOMER_REQUIRED') return 'accountError';
  if (serverErrors.has(detail)) return serverErrors.get(detail);
  if (/Пароль должен|Password.*characters/.test(detail)) return 'weakPassword';
  if (prefix === '401') return 'reconnect';
  if (prefix === '403') return 'noPermission';
  if (prefix === '404') return 'notFound';
  if (prefix === '0' || /NetworkError|Failed to fetch|net::/.test(detail)) return 'networkError';
  return 'genericError';
}

async function refresh({ announce = false, skipForwarder=false } = {}) {
  if (state.syncing || !state.user || state.user.resetRequired) return;
  const revision = state.revision;
  state.syncing = true;
  renderSync();
  disableWrites();
  try {
    const data = await window.client.load();
    if (revision !== state.revision) return;
    state.data = data;
    state.user = data.account.user;
    state.syncError = false;
    for (const id of state.selection) {
      const current = items().find(item => Number(item.id) === id);
      if (current && !supportsShipment(current)) {
        state.selection.delete(id);
        state.selectedPackages.delete(id);
      }
    }
    const scans = (data.changes || []).filter(change => change.to === 'dispatched');
    if (scans.length) {
      const sample = scans.slice(0, 3).map(change => change.tracking).join(', ');
      const message = t('dispatchNotice') + ' · ' + scans.length + ' · ' + sample + (scans.length > 3 ? '…' : '');
      feedback('#globalMsg', message, 'success');
      window.client.notify({ title: t('dispatchNotice'), message }).catch(() => {});
    } else if (announce && !data.offline) {
      feedback('#globalMsg', '', 'info');
    }
  } catch (error) {
    if (revision !== state.revision) return;
    const key = errorKey(error);
    if (key === 'reconnect' || key === 'accountError' || key === 'noPermission') {
      showAuth();
      if(window.client.choice)await readLoginChoice(window.client).catch(()=>{});
      feedback('#loginMsg', t(key));
      return;
    }
    state.syncError = true;
    feedback('#globalMsg', t(key));
  } finally {
    if (revision === state.revision) {
      state.syncing = false;
      render();
      if(state.user?.isChild&&state.data?.offline)window.cargoForwarder?.childHome(state.user,items());
      else if(!skipForwarder&&!readOnly())void window.cargoForwarder?.sync(state.user,announce);
      if (state.view === 'caseCenter' && !readOnly()) void loadCases();
      if (announce) window.customerCenter?.refresh();
      if (announce && !readOnly()) {
        const page = state.history[state.view];
        if (page?.input) void searchHistory(state.view, page.offset, page.input);
      }
    }
  }
}

function openDialog(id) {
  const dialog = $('#' + id);
  if (!dialog || dialog.open) return;
  if (['changeDialog', 'setRecoveryDialog', 'addDialog', 'requestDialog'].includes(id) && readOnly()) return;
  if (id !== 'requestDialog') dialog.querySelector('form')?.reset();
  if (id === 'applyDialog') {
    $('#applyForm').elements.password.type = 'password';
  }
  if (id === 'recoverDialog') $('#recoverForm').elements.code.value=loginBox.elements.code.value.trim().toUpperCase();
  if (id === 'addDialog') renderAddCounter();
  for (const message of $$('.feedback', dialog)) message.textContent = '';
  dialog.showModal();
}

async function handleForm(id, messageId, handler) {
  const form = $('#' + id);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('button[type=submit], button:not([type])', form);
    if (button.disabled || (button.hasAttribute('data-write') && readOnly())) return;
    button.dataset.busy = 'true';
    button.disabled = true;
    feedback('#' + messageId, t('loading'), 'info');
    try {
      await handler(Object.fromEntries(new FormData(form)), form);
    } catch (error) {
      feedback('#' + messageId, t(errorKey(error)));
    } finally {
      delete button.dataset.busy;
      button.disabled = button.hasAttribute('data-write') && readOnly();
    }
  });
}

const passwordsMatch = values => values.password === values.confirmPassword;

function showSelectionDialog() {
  if (readOnly()) return;
  const selected = [...state.selection].map(findPackage).filter(supportsShipment);
  if (!selected.length) return;
  text('#requestSummary', t('mark') + ' ' + mark() + ' · ' + t('selected') + ' ' + selected.length);
  $('#requestPreview').innerHTML = selected.map(item => '<div class="tracking">' + e(item.tracking_number) + window.parcelCheck.badge(item,false) + '</div>').join('');
  $('#requestForm').reset();
  openDialog('requestDialog');
}

function confirmAction({ title, description, run, success }) {
  if (readOnly()) return;
  state.confirm = { run, success };
  text('#confirmTitle', title);
  text('#confirmText', description);
  text('#confirmAction', title);
  openDialog('confirmDialog');
}

function eventLabel(event) {
  if (event.status !== 'dispatched') return event.status === 'arrived' ? 'arrivedStatus' : event.status;
  return event.note === 'Груз передан перевозчику' ? 'handed_over' : 'dispatchNotice';
}
const missedIntakeNote = 'Посылка отправлена без отдельной записи о приёмке';

function logDescription(note) {
  if (!note) return '';
  const fixed = {
    'Номер добавлен клиентом': ['Номер добавлен клиентом', '客户添加单号'],
    'Посылка принята складом': ['Склад принял посылку', '仓库签收货件'],
    'Экспедитор запросил отправку': ['Экспедитор запросил отправку', '货代提交发货申请'],
    'Склад сопоставил посылку с клиентом': ['Склад указал владельца посылки', '仓库已匹配客户'],
    'Посылка добавлена складом при подборе': ['Посылка добавлена складом при подборе', '仓库拣货时补入本票'],
    'Посылка добавлена при подборе без отдельной записи о приёмке': ['При подборе добавили посылку без отметки о приёмке', '拣货时补入本票，无入库扫码记录'],
    'Посылка отсканирована при упаковке': ['Посылка отсканирована при упаковке', '已扫码装箱'],
    'Посылка вынута из коробки': ['Посылка вынута из коробки', '已从箱内移出'],
    'Груз передан перевозчику': ['Груз передан перевозчику', '已交承运商'],
    'Склад завершил проверку принадлежности посылки': ['Склад подтвердил владельца', '仓库已核对归属'],
    'Клиент запросил отправку': ['Клиент запросил отправку', '客户提交发货申请'],
    'Клиент отменил заявку на отправку': ['Клиент отменил заявку', '客户取消发货申请'],
    'Склад добавил посылку в заявку на отправку': ['Склад добавил посылку в заявку', '仓库将货件补入申请'],
    'Номер сопоставлен с посылкой, принятой на складе': ['Номер сопоставлен с посылкой, принятой на складе', '客户登记的单号已匹配仓库现货'],
    'Склад добавил посылку из пула в заявку на отправку': ['Склад добавил нераспознанную посылку в отправку', '仓库从单号池补入本票'],
    [missedIntakeNote]: ['Посылку добавили при отправке без отдельного сканирования приёмки', '出库时补录，此前无入库扫码记录'],
    '称重、照片和报价已发送 / Вес, фото и стоимость отправлены': ['Вес, фото и стоимость отправлены', '称重、照片和报价已发送']
  };
  const dispatched = /^(?:Посылка отсканирована и отправлена) · 票号 (.*)$/.exec(note);
  if (dispatched) return t('shipmentCode') + ' ' + dispatched[1];
  if (note === 'Отправлено в страну назначения') return t('dispatchNotice');
  if (fixed[note]) return fixed[note][lang === 'zh' ? 1 : 0];
  return note;
}

// Only render counts on the authorized image they describe. Do not add figures
// across photos: a second angle of the same item is not a second delivery.
function photoCounts(counts, zh, escapeText) {
  if (!counts || counts.visible === false || !Array.isArray(counts.items)) return '';
  const text = (ru,cn) => zh ? cn : ru;
  const units = new Map([
    ['件','шт.'], ['个','шт.'], ['双','пар'], ['套','компл.'],
    ['箱','кор.'], ['包','упак.'], ['条','шт.']
  ]);
  const field = x => typeof x === 'string' ? x.trim() : '';
  const totals = new Map();
  const amount = (qty,unit) => {
    const n=qty % 100, d=qty % 10;
    const pair=n>=11 && n<=14?'пар':d===1?'пара':d>=2 && d<=4?'пары':'пар';
    return String(qty) + (zh ? ' ' + unit : ' ' + (unit==='双'?pair:units.get(unit)));
  };
  const rows = counts.items.filter(x => x && units.has(x.unit) && Number.isSafeInteger(x.qty) && x.qty>0 && x.qty<=999999)
    .map(row => {
      const {qty,unit}=row;
      totals.set(unit,(totals.get(unit)||0)+qty);
      const name=field(row.name), color=field(row.color), size=field(row.size);
      const title=[name,color].filter(Boolean).map(escapeText).join(' · ');
      const badge=size?'<span class="pc-size">'+text('Размер ','尺码 ')+escapeText(size)+'</span>':'';
      return '<div class="pc-item"><div>'+(title||(!size?text('Количество','数量'):''))+badge+'</div><b>'+amount(qty,unit)+'</b></div>';
    });
  const note=field(counts.note);
  if (!rows.length && !note) return '';
  const sum=Array.from(totals,([unit,n])=>'<b>'+amount(n,unit)+'</b>').join('');
  const more=rows.length>4?'<details><summary>'+text('Ещё позиций','更多明细')+' ('+(rows.length-4)+')</summary>'+rows.slice(4).join('')+'</details>':'';
  return '<div class="pc-card"><div class="pc-title">'+text('Проверка на складе','验货明细')+'</div>'
    + rows.slice(0,4).join('') + more
    + (rows.length>1?'<div class="pc-total"><span>'+text('Итого','合计')+'</span>'+sum+'</div>':'')
    + (note?'<div class="pc-note"><b>'+text('Примечание','备注')+'</b> '+escapeText(note)+'</div>':'')+'</div>';
}

function retentionText(photo) {
  if (photo.protection === 'not_dispatched') return t('photoWaiting');
  if (photo.locked || photo.protected || ['exception','case','locked','incomplete'].includes(photo.protection)) return t('photoProtected');
  if (photo.expires_at && Date.parse(photo.expires_at) > Date.now()) return t('photoExpires') + ' · ' + date(photo.expires_at);
  return '';
}


// Shared parcel gallery. All controls are scoped to one rendered parcel.
const parcelGallery=(()=>{
 const zh=()=>document.documentElement.lang.toLowerCase().startsWith('zh');
 const say=(ru,cn)=>zh()?cn:ru;
 const html=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const desktop=!!window.client?.savePhoto;
 const native=/ Cargo1226\/([0-9.]+)/.exec(navigator.userAgent);
 const nativeZip=native&&native[1].split('.').reduce((a,b)=>100*a+Number(b),0)>=10313;
 const saveText=()=>say('Скачать фото','下载照片');
 function grid(id,photos,describe){
  const rows=photos.filter(p=>Number.isSafeInteger(+p.id)&&+p.id>0);
  if(!rows.length)return '';
  return '<section class="pg" data-pg="'+Number(id)+'"><header><strong>'+say('Фото','照片')+' · '+rows.length+'</strong>'+
   '<button type="button" class="pg-all" data-pg-act="zip">'+say('Скачать все','下载全部')+' ↓</button></header>'+
   '<div class="pg-notice" role="status"></div><div class="pg-grid">'+rows.map((p,i)=>{
    const info=describe(p),url=desktop?p.data:'/api/photos/'+Number(p.id);
    const src=desktop&&!/^data:image\/(jpeg|png|gif|webp|avif|bmp);base64,/.test(url||'')?'':url;
    return '<div class="pg-item" data-pic="'+Number(p.id)+'"><button class="pg-thumb" data-pg-act="view" type="button" aria-label="'+html(info.label)+' '+(i+1)+'">'+
      (src?'<img loading="lazy" alt="'+html(info.label)+'" src="'+html(src)+'">':'<span>'+say('Повторить','重新打开')+'</span>')+
      '<b>'+(i+1)+'</b></button><div class="pg-caption">'+html(info.label)+'</div><template><b>'+html(info.label)+'</b><time>'+html(info.time)+'</time>'+info.counts+'<small>'+html(info.note)+'</small></template></div>';
   }).join('')+'</div><small class="pg-help">'+say('Нажмите на фото, чтобы открыть, пролистать или скачать.','点照片看大图和明细，左右滑动切换。')+'</small></section>';
 }
 let viewer;
 function view(grid,index){
  const rows=[...grid.querySelectorAll('.pg-item')];if(!rows.length)return;
  viewer?.close();
  const d=document.createElement('dialog');viewer=d;
  d.className='pg-view';d.setAttribute('aria-label',say('Просмотр фото','查看照片'));
  d.innerHTML='<div class="pg-top"><button type="button" class="pg-close" aria-label="'+say('Закрыть','关闭')+'">×</button><strong aria-live="polite"></strong><button type="button" class="pg-save">'+saveText()+'</button></div>'+
   '<div class="pg-stage"><img draggable="false" alt=""><span hidden></span><button type="button" class="pg-prev" aria-label="'+say('Назад','上一张')+'">‹</button><button type="button" class="pg-next" aria-label="'+say('Далее','下一张')+'">›</button></div><div class="pg-meta"></div><div role="status" class="pg-status"></div>';
  const get=s=>d.querySelector(s),img=get('img'),msg=get('.pg-stage span'),save=get('.pg-save'),status=get('.pg-status');
  const unavailable=()=>say('Фото недоступно. Обновите страницу.','照片未加载，请刷新后重试。');
  img.onerror=()=>{msg.hidden=false;msg.textContent=unavailable()};
  img.onload=()=>{msg.hidden=true};
  function change(step){
   index=(index+step+rows.length)%rows.length;
   const item=rows[index],source=item.querySelector('img');
   get('.pg-top strong').textContent=(index+1)+' / '+rows.length;
   get('.pg-meta').replaceChildren(item.querySelector('template').content.cloneNode(true));
   get('.pg-meta').scrollTop=0;status.textContent='';
   img.alt=item.querySelector('.pg-caption').textContent;
   msg.hidden=!!source;if(source)img.src=source.src;else{img.removeAttribute('src');msg.textContent=unavailable()}
   for(const b of d.querySelectorAll('.pg-prev,.pg-next'))b.hidden=rows.length<2;
  }
  get('.pg-close').onclick=()=>d.close();
  get('.pg-next').onclick=()=>change(1);get('.pg-prev').onclick=()=>change(-1);
  d.addEventListener('keydown',ev=>{
   ev.stopPropagation();if(ev.key==='ArrowLeft')change(-1);
   if(ev.key==='ArrowRight')change(1);
   if(ev.key==='Escape'){ev.preventDefault();d.close()}
  });
  let start;
  const stage=get('.pg-stage');
  stage.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true});
  stage.addEventListener('touchcancel',()=>{start=null});
  stage.addEventListener('touchend',e=>{
   const a=start,b=e.changedTouches[0];start=null;
   if(!a||!b||e.touches.length||window.visualViewport?.scale>1.02)return;
   const dx=b.clientX-a.clientX,dy=b.clientY-a.clientY;
   if(Math.abs(dx)>40&&Math.abs(dx)>1.4*Math.abs(dy))change(dx<0?1:-1);
  },{passive:true});
  save.onclick=async()=>{
   const id=Number(rows[index].dataset.pic);
   if(desktop){
    save.disabled=true;
    try{const r=await window.client.savePhoto(id);status.textContent=r.saved?say('Сохранено','已保存'):''}
    catch{status.textContent=unavailable()}finally{save.disabled=false}
   }else download('/api/photos/'+id+'?download=1','');
  };
  const watch=new MutationObserver(()=>{if(!grid.isConnected||grid.closest('dialog:not([open]),.modal:not(.is-open),[hidden]'))d.close()});
  d.onclose=()=>{watch.disconnect();d.remove();if(viewer===d)viewer=null};
  document.body.append(d);change(0);d.showModal();
  watch.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','open']});
 }
 function download(url,name){
  const a=document.createElement('a');a.href=url;if(!native)a.download=name;
  (viewer?.open?viewer:document.body).append(a);a.click();a.remove();
 }
 async function pack(box,b){
  if(b.disabled)return;
  const items=[...box.querySelectorAll('.pg-item')],ids=items.map(p=>Number(p.dataset.pic)),id=Number(box.dataset.pg),note=box.querySelector('.pg-notice');
  if(!Number.isSafeInteger(id)||id<=0||!items.length)return;
  if(native){
   if(!nativeZip){note.textContent=say('Обновите приложение для скачивания ZIP.','请更新安卓客户端后下载压缩包。');return}
   download('/_cargo/parcel-zip?id='+id,'');return;
  }
  b.disabled=true;note.textContent=say('Подготовка ZIP…','正在打包…');
  try{
   if(desktop){
    const result=await window.client.saveGallery({id,ids});
    note.textContent=result.saved?say('Архив сохранён','压缩包已保存'):'';return;
   }
   const zip=parcelZip();
   for(let i=0;i<ids.length;i++){
    if(!box.isConnected)return;
    note.textContent=say('Подготовка ZIP','正在打包')+' '+(i+1)+' / '+ids.length;
    const c=new AbortController(),t=setTimeout(()=>c.abort(),45000);
    try{
     const res=await fetch('/api/photos/'+ids[i],{signal:c.signal,credentials:'same-origin',redirect:'error',cache:'no-store'});
     if(!res.ok)throw Error('photo');
     zip.add(ids[i],(res.headers.get('Content-Type')||'').split(';')[0].toLowerCase(),new Uint8Array(await res.arrayBuffer()));
    }finally{clearTimeout(t)}
   }
   if(!box.isConnected)return;
   const link=URL.createObjectURL(new Blob(zip.finish(),{type:'application/zip'})),name='Cargo-1226-'+id+'.zip';
   const a=document.createElement('a');a.download=name;a.href=link;a.textContent=say('Сохранить ZIP','保存压缩包');
   note.replaceChildren(a);a.click();setTimeout(()=>{URL.revokeObjectURL(link);a.remove()},120000);
  }catch{note.textContent=say('Не удалось собрать все фото. Повторите попытку или скачайте по одному.','未能打包全部照片，请重试或逐张下载。')}
  finally{b.disabled=false}
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-pg-act]'),box=b?.closest('.pg');if(!box)return;
  if(b.dataset.pgAct==='zip')void pack(box,b);
  else view(box,[...box.querySelectorAll('.pg-item')].indexOf(b.closest('.pg-item')));
 });
 return grid;
})();


async function downloadPhoto(button) {
  const status = button.nextElementSibling;
  button.disabled = true;
  status.textContent = t('loading');
  try {
    const result = await window.client.savePhoto(Number(button.dataset.downloadPhoto));
    if (button.isConnected) status.textContent = result.saved ? t('exportSaved') : '';
  } catch {
    if (button.isConnected) status.textContent = t('photoDownloadError');
  } finally {
    if (button.isConnected) button.disabled = false;
  }
}

function packageGallery(id,photos){
  const photoLabel=ph=>ph.photo_type==='inspection'?(lang==='zh'?'验货照片':'Фото проверки'):t(ph.photo_type==='packing'?'photoPacking':'photoArrival');
  return parcelGallery(id,photos,ph=>({label:photoLabel(ph),time:date(ph.created_at),counts:photoCounts(ph.counts,lang==='zh',e),note:retentionText(ph)}));
}
function renderPackageDetail(result) {
  const item = result.detail.package, quote = window.cargoForwarder?.child ? null : result.quote?.quote;
  const photos = result.gallery?.photos || [];
  const timeline = result.detail.events || [];
  const dispatchedAt = timeline.find(event => event.status === 'dispatched')?.created_at;
  const intake = item.received_at || item.arrived_at;
  const intakeTime = !intake && timeline.some(event => event.note === missedIntakeNote) ? t('noIntakeScan') : date(intake);
  const dimensions = [quote?.length_cm, quote?.width_cm, quote?.height_cm];
  const quoteBox = quote ? '<section class="quote-box"><h3>' + t('quote') + '</h3><b>' + e(quote.amount) + ' ' + e(quote.currency)
    + '</b><p>' + t('weight') + ' · ' + formatWeight(quote.weight_kg ?? item.weight_kg)
    + (dimensions.every(value => value != null) ? ' · ' + t('size') + ' ' + dimensions.map(e).join(' × ') + ' ' + t('dimensionsUnit') : '')
    + '</p><p>' + e(quote.note) + '</p><time>' + date(quote.created_at) + '</time></section>' : '';
  const photosHtml=packageGallery(item.id,photos);
  const history = timeline.map(event => '<li><b>' + t(eventLabel(event))
    + '</b> · <time>' + date(event.created_at) + '</time><p class="muted">' + e(logDescription(event.note)) + '</p></li>').join('');
  $('#detailBody').innerHTML = '<h2 class="tracking">' + e(item.tracking_number) + '</h2><p>' + badge(parcelStage(item, result.detail.shipment), true)
    + ' <span class="muted">' + e([item.courier, item.description].filter(Boolean).join(' · ')) + '</span></p>'
    + window.parcelCheck.badge(item,false) + window.parcelCheck.actions(item) + '<div class="facts"><div><span>' + t('arrived') + '</span><b>' + intakeTime + '</b></div>'
    + '<div><span>' + t('sentAt') + '</span><b>' + date(dispatchedAt) + '</b></div><div><span>' + t('weight')
    + '</span><b>' + formatWeight(item.weight_kg) + '</b></div></div>' + quoteBox
    + (!window.cargoForwarder?.child && result.detail.shipment ? '<p><button type="button" class="text-button" data-shipment="' + Number(result.detail.shipment.id) + '">' + t('shipmentCode') + ' · ' + e(result.detail.shipment.ticket_number) + ' ›</button></p>' + quoteSummary(result.detail) : '')
    + (photosHtml||'<p class="muted">'+t('noPhotos')+'</p>')
    + (photos.some(ph=>!ph.data)?'<p class="muted">'+t('photoUnavailable')+'</p>':'')
    + '<section class="timeline"><h3>' + t('timeline') + '</h3>'
    + (history ? '<ol>' + history + '</ol>' : empty()) + '</section>';
}

let currentSheet = null;
function clearSheet() {
  currentSheet = null;
  $('#sheetImage').removeAttribute('src');
  $('#sheetImage').alt = '';
  $('#sheetZoom').disabled = true;
  $('#saveSheet').disabled = true;
  $('#sheetZoom').setAttribute('aria-pressed', 'false');
  text('#sheetZoom', t('enlargeSheet'));
  text('#sheetInfo', '');
  $('.sheet-image').classList.remove('enlarged');
  $('.sheet-image').hidden = true;
}

async function openQuoteSheet(id) {
  const dialog = $('#sheetDialog');
  if (dialog.open) return;
  clearSheet();
  const token = { id };
  currentSheet = token;
  openDialog('sheetDialog');
  feedback('#sheetMsg', t('loading'), 'info');
  try {
    const { sheet, data } = await window.client.previewQuoteSheet(id);
    if (currentSheet !== token || !dialog.open) return;
    token.sheetId = sheet.id;
    const image = $('#sheetImage');
    image.alt = t('shipmentQuote') + ' · ' + sheet.ticketNumber;
    image.src = data;
    await image.decode();
    if (currentSheet !== token || !dialog.open) return;
    text('#sheetInfo', [sheet.ticketNumber,date(sheet.createdAt),window.ticketKit?.sheetWarning(sheet)].filter(Boolean).join(' · '));
    feedback('#sheetMsg', '');
    $('.sheet-image').hidden = false;
    $('.sheet-image').scrollTop = 0;
    $('.sheet-image').scrollLeft = 0;
    $('#sheetZoom').disabled = false;
    $('#saveSheet').disabled = false;
  } catch (error) {
    if (currentSheet === token && dialog.open) {
      const key = errorKey(error);
      feedback('#sheetMsg', key === 'reconnect' ? t(key) : t('sheetUnavailable'));
    }
  }
}

$('#sheetDialog').onclose = () => {
  if (!$('#sheetDialog').open) clearSheet();
};
$('#sheetImage').onclick = () => $('#sheetZoom').click();
$('#sheetZoom').onclick = () => {
  const enlarged = $('.sheet-image').classList.toggle('enlarged');
  $('#sheetZoom').setAttribute('aria-pressed', String(enlarged));
  text('#sheetZoom', t(enlarged ? 'fitSheet' : 'enlargeSheet'));
};
$('#saveSheet').onclick = async event => {
  const token = currentSheet;
  if (!token?.sheetId) return;
  const button = event.currentTarget;
  button.disabled = true;
  feedback('#sheetMsg', t('loading'), 'info');
  try {
    const { saved } = await window.client.saveQuoteSheet(token.id, token.sheetId);
    if (currentSheet === token) feedback('#sheetMsg', saved ? t('exportSaved') : '', 'success');
  } catch (error) {
    const key = errorKey(error);
    if (currentSheet === token) feedback('#sheetMsg', t(key === 'notFound' ? 'sheetUpdated' : key));
  } finally {
    if (currentSheet === token) button.disabled = false;
  }
};

function quoteSummary(result) {
  if (result.quoteUnavailable) return '<p class="muted">' + t('sheetUnavailable') + '</p>';
  if (!result.quoteSheet) return '';
  const warning = window.ticketKit?.sheetWarning(result.quoteSheet);
  return (warning ? '<div class="tc-warn">' + e(warning) + '</div>' : '') + '<section class="sheet-summary"><div><h3>' + t('shipmentQuote') + '</h3><time>'
    + date(result.quoteSheet.createdAt) + '</time></div><button class="btn subtle" type="button" data-sheet="'
    + Number(result.shipment.id) + '">' + t('viewSheet') + '</button></section>';
}

function renderShipmentDetail(result, onlyUnscanned) {
  const shipment = result.shipment, entries = result.items || [];
  const stage = stageOf(shipment);
  const boxes = result.boxes || [];
  const hasOperationStage = hasBoxWorkflow(shipment);
  const scanned = entries.filter(item => !!item.scanned_at).length;
  const active = ['requested', 'processing'].includes(shipment.status);
  const shown = onlyUnscanned ? entries.filter(item => hasOperationStage ? !item.box_id : !item.scanned_at) : entries;
  const detailHtml = shown.map(item => {
    const label = item.scanned_at ? 'scanned' : 'unscanned';
    const reason = item.source_reason;
    const sourceKey = reason === 'pool' ? 'sourcePool' : reason === 'missed_intake' ? 'sourceMissedIntake'
      : item.source === 'warehouse' ? 'sourceWarehouse' : 'sourceCustomer';
    const intake = reason === 'missed_intake' && !item.received_at ? t('noIntakeScan') : date(item.received_at);
    return '<div class="ticket-item' + (active && !item.scanned_at && !hasOperationStage ? ' is-unscanned' : '') + '"><div><button type="button" class="text-button tracking" data-package="'
      + Number(item.id) + '">' + e(item.tracking_number) + '</button>' + window.parcelCheck.badge(item) + '<small data-source="' + e(reason || item.source || '') + '">' + t(sourceKey)
      + '</small></div><div>' + badge(parcelStage(item, shipment), true) + '<small>' + (item.box_code
        ? t('boxCode') + ' · ' + e(item.box_code) : item.picked_at ? t('picked') + ' · ' + date(item.picked_at, true) : t(label)) + '</small></div>'
      + '<div><small>' + t('arrived') + ' · ' + intake + '</small><small>'
      + t(hasOperationStage ? 'boxScanAt' : 'sentAt') + ' · ' + date(item.scanned_at || item.dispatched_at) + '</small></div></div>';
  }).join('');
  $('#detailBody').innerHTML = '<h2>' + t('mark') + ' ' + e(mark(shipment)) + '</h2><p><b>' + t('shipmentCode') + ' · '
    + e(shipment.ticket_number || t('waitingCargo')) + '</b> ' + badge(stageLabel(stage)) + '</p>' + (window.cargoTicket?.steps(shipment)||'') + shipmentHint(shipment)
    + '<p class="muted">' + t('dateRequested') + ' · ' + date(shipment.created_at)
    + (shipment.dispatched_at ? ' · ' + t('dateComplete') + ' ' + date(shipment.dispatched_at) : '') + '</p>'
    + (shipment.customer_note ? '<p class="muted">' + e(shipment.customer_note) + '</p>' : '')
    + '<div class="ticket-summary"><div>' + t('items') + '<b>' + entries.length + '</b></div><div>'
    + t(hasOperationStage ? 'picked' : 'scanned') + '<b>' + (hasOperationStage ? entries.filter(item => item.picked_at).length : scanned)
    + '</b></div><div>' + t(hasOperationStage ? 'boxCount' : 'unscanned') + '<b>' + (hasOperationStage ? boxes.length : entries.length - scanned) + '</b></div></div>'
    + invoiceButton(shipment) + (window.ticketKit?.files(result) ?? quoteSummary(result)) + operationDetails(shipment, boxes, entries)
    + '<div class="ticket-tools"><label><input id="onlyUnscanned" type="checkbox"' + (onlyUnscanned ? ' checked' : '')
    + '>' + t(hasOperationStage ? 'onlyWithoutBox' : 'onlyUnscanned') + '</label><button type="button" class="text-button" id="copyNumbers">' + t('copyNumbers')
    + '</button>' + (window.client.exportShipment ? '<button type="button" class="text-button" id="exportParcels">' + t('exportParcels') + '</button>' : '')
    + (state.data?.workflow?.statements ? '<button type="button" class="text-button" id="showStatement">' + t('statement') + '</button>' : '')
    + '</div><p class="feedback" id="detailMsg" role="status"></p><div class="ticket-items">'
    + (detailHtml || empty('noMatch')) + '</div>';
  window.ticketKit?.mount?.($('#detailBody'));
  $('#onlyUnscanned').onchange = event => {
    renderShipmentDetail(result, event.target.checked);
    $('#onlyUnscanned').focus();
  };
  $('#copyNumbers').disabled = !shown.length;
  $('#copyNumbers').onclick = () => copyText(shown.map(item => item.tracking_number).join('\n'), '#detailMsg');
  $('#exportParcels')?.addEventListener('click', event => exportDetail(event.currentTarget, shipment.id, 'parcels'));
  $('#showStatement')?.addEventListener('click', () => showStatement(shipment.id, result, onlyUnscanned));
}

function operationDetails(shipment, boxes, entries) {
  const facts = [
    ['packedAt', shipment.packed_at],
    ['reviewedAt', shipment.reviewed_at],
    ['handedOverAt', shipment.handed_over_at]
  ].filter(([, value]) => value).map(([label, value]) => '<div><span>' + t(label) + '</span><b>' + date(value) + '</b></div>');
  if (shipment.carrier) facts.push('<div><span>' + t('carrier') + '</span><b>' + e(shipment.carrier) + '</b></div>');
  if (shipment.carrier_reference) facts.push('<div><span>' + t('carrierReference') + '</span><b class="tracking">' + e(shipment.carrier_reference) + '</b></div>');
  const boxCards = boxes.map(box => {
    const contents = entries.filter(item => Number(item.box_id) === Number(box.id) || (item.box_code && item.box_code === box.box_code));
    const dimensions = [box.length_cm, box.width_cm, box.height_cm].every(value => value != null)
      ? e([box.length_cm, box.width_cm, box.height_cm].join(' × ')) + ' ' + t('dimensionsUnit') : '';
    return '<details class="box-card"><summary><span>' + t('boxCode') + ' <b>' + e(box.box_code)
      + '</b></span><span>' + t('items') + ' · ' + (Number(box.item_count) || contents.length) + '</span></summary>'
      + '<p class="muted">' + [formatWeight(box.weight_kg), dimensions].filter(Boolean).join(' · ') + '</p>'
      + '<div class="box-items">' + contents.map(item => '<button type="button" class="text-button tracking" data-package="' + Number(item.id)
        + '">' + e(item.tracking_number) + '</button>').join('') + '</div></details>';
  });
  return (facts.length ? '<div class="facts">' + facts.join('') + '</div>' : '')
    + (boxCards.length ? '<section class="box-section"><h3>' + t('boxes') + '</h3>' + boxCards.join('') + '</section>' : '');
}

async function exportDetail(button, id, type) {
  if (button.disabled) return;
  button.disabled = true;
  feedback('#detailMsg', t('loading'), 'info');
  try {
    const { saved } = await window.client.exportShipment({ id, type, language: lang });
    if (button.isConnected) feedback('#detailMsg', saved ? t('exportSaved') : '', 'success');
  } catch (error) {
    if (button.isConnected) feedback('#detailMsg', t(errorKey(error)));
  } finally {
    button.disabled = false;
  }
}

async function showStatement(id, shipmentDetail, onlyUnscanned) {
  const token = {};
  const button = $('#showStatement');
  state.detail = token;
  button.disabled = true;
  feedback('#detailMsg', t('loading'), 'info');
  try {
    const { shipment, items = [], totals = [] } = await window.client.shipmentStatement(id);
    if (state.detail !== token || !$('#detailDialog').open) return;
    const lines = items.filter(item => item.amount != null).map(item => '<tr><td class="tracking">' + e(item.tracking_number)
      + '</td><td>' + e(item.description || '—') + '</td><td>' + formatWeight(item.weight_kg)
      + '</td><td><b>' + e(item.amount) + ' ' + e(item.currency) + '</b></td></tr>').join('');
    const sums = totals.map(entry => '<div><span>' + t('totalByCurrency') + '</span><b>' + e(entry.amount) + ' ' + e(entry.currency) + '</b></div>').join('');
    $('#detailBody').innerHTML = '<h2>' + t('statement') + '</h2><p class="muted">' + e(mark(shipment)) + ' · '
      + e(shipment.ticket_number || t('waitingCargo')) + '</p>'
      + (sums ? '<div class="facts">' + sums + '</div>' : '')
      + (lines ? '<div class="table-scroll"><table><thead><tr><th>' + t('number') + '</th><th>' + t('goods')
        + '</th><th>' + t('weight') + '</th><th>' + t('lineAmount') + '</th></tr></thead><tbody>' + lines + '</tbody></table></div>'
        : '<p class="empty">' + t('noCharges') + '</p>')
      + '<div class="dialog-actions"><button type="button" class="btn subtle" id="backFromStatement">' + t('back')
      + '</button><button type="button" class="btn primary" id="downloadStatement">' + t('downloadStatement')
      + '</button></div><p class="feedback" id="detailMsg" role="status"></p>';
    $('#backFromStatement').onclick = () => renderShipmentDetail(shipmentDetail, onlyUnscanned);
    $('#downloadStatement').onclick = event => exportDetail(event.currentTarget, id, 'statement');
  } catch (error) {
    if (state.detail === token && button.isConnected) feedback('#detailMsg', t(errorKey(error)));
  } finally {
    button.disabled = false;
  }
}

async function detail(type, id) {
  if (!Number.isSafeInteger(id) || id < 1) return;
  const dialog = $('#detailDialog');
  const token = {};
  state.detail = token;
  if (!dialog.open) openDialog('detailDialog');
  text('#detailBody', t('loading'));
  try {
    const result = await (type === 'shipment' ? window.client.shipmentDetail(id) : window.client.detail(id));
    if (state.detail !== token || !dialog.open) return;
    if (type === 'shipment') renderShipmentDetail(result, false);
    else renderPackageDetail(result);
  } catch (error) {
    if (state.detail === token && dialog.open) text('#detailBody', t(errorKey(error)));
  }
}

async function copyText(value, selector) {
  try {
    await navigator.clipboard.writeText(value);
    feedback(selector, t('copied'), 'success');
  } catch {
    feedback(selector, t('copyError'));
  }
}

function normalizeNumbers(value) {
  return [...new Set(value.trim().toUpperCase().split(/[\s,，;；、]+/).filter(Boolean))];
}

function renderAddCounter() {
  const tracking = $('#addForm').elements.tracking;
  window.parcelCheck.paint($('#addForm'));
  const count = normalizeNumbers(tracking.value).length;
  text('#addCounter', t('uniqueNumbers') + ' · ' + count + ' / 100');
}

const exactLoginCode = value => /^[A-Za-z0-9-]{1,32}$/.test(value) ? value.toUpperCase() : '';
const loginBox=document.querySelector('#loginForm');
let remembered='', automatic=false, devicePrefs=null;
function displayDevice(prefs){
  devicePrefs=prefs;
  $('#deviceLogin').hidden=!prefs;
  if(!prefs)return;
  const key=prefs.issue?serverErrors.get(prefs.issue)||'loginRead':prefs.auto?'loginAuto':prefs.saved?'loginStored':prefs.code?'loginManual':'loginNone';
  $('#deviceLoginInfo').textContent=t(key);
  $('#forgetDeviceLogin').hidden=!prefs.hasRecord;
}
function summaryIssue(issue){
  return t(serverErrors.get(issue)||'loginRead');
}
function loginOptions(){
 const code=loginBox.elements.code.value.trim().toUpperCase();
 return {automatic,useSaved:!!remembered&&code===remembered&&!loginBox.elements.password.value,choice:{code:$('#rememberCode').checked,save:$('#rememberPass').checked,auto:$('#autoEnter').checked}};
}
function forgetField(){
 remembered='';
 loginBox.elements.password.placeholder='';
 loginBox.elements.password.required=true;
 $('#showPassword').disabled=false;
}
function changeLoginCode(){
  if(remembered&&loginBox.elements.code.value.trim().toUpperCase()===remembered)return;
  if(remembered){
    $('#rememberPass').checked=$('#autoEnter').checked=false;
    feedback('#loginMsg','','info');
  }
  forgetField();
}
loginBox.elements.code.addEventListener('input',changeLoginCode);
loginBox.elements.password.addEventListener('input',()=>{
  if(remembered)feedback('#loginMsg','','info');
  forgetField();
});
$('#autoEnter').onchange=()=>{if($('#autoEnter').checked)$('#rememberCode').checked=$('#rememberPass').checked=true};
$('#rememberPass').onchange=()=>{if($('#rememberPass').checked)$('#rememberCode').checked=true;else $('#autoEnter').checked=false};
$('#rememberCode').onchange=()=>{if(!$('#rememberCode').checked)$('#rememberPass').checked=$('#autoEnter').checked=false};
async function readLoginChoice(service){
 const prefs=await service.choice();
 forgetField();
 $('#rememberPass').disabled=$('#autoEnter').disabled=!prefs.available;
 $('#rememberCode').checked=!!prefs.code;
 $('#rememberPass').checked=!!(prefs.saved&&prefs.available);
 $('#autoEnter').checked=!!(prefs.auto&&prefs.saved&&prefs.available);
 $('#forgetLogin').hidden=!(prefs.hasRecord||prefs.code);
 loginBox.elements.code.value=prefs.code||'';
 loginBox.elements.password.value='';
 if(prefs.saved&&prefs.available&&prefs.code){
   remembered=prefs.code;
   loginBox.elements.password.required=false;
   loginBox.elements.password.placeholder='••••••••';
   $('#showPassword').disabled=true;
 }
 if(prefs.issue)feedback('#loginMsg',summaryIssue(prefs.issue));
 else feedback('#loginMsg',remembered?t('loginSaved'):'','info');
 return !!(remembered&&prefs.auto&&!prefs.issue);
}
async function clearRemembered(ev){
  const btn=ev.currentTarget;
  const inAccount=!!state.user;
  btn.disabled=true;
  try{
    const prefs=await window.client.forget();
    if(inAccount){displayDevice(prefs);feedback('#globalMsg',t('loginCleared'),'success')}
    else{
      loginBox.reset();
      loginBox.elements.password.type='password';
      await readLoginChoice(window.client);
      feedback('#loginMsg',t('loginCleared'),'success');
      loginBox.elements.code.focus();
    }
  }catch{feedback(inAccount?'#globalMsg':'#loginMsg',t('loginClear'))}
  finally{btn.disabled=false}
}
$('#forgetLogin').onclick=clearRemembered;
$('#forgetDeviceLogin').onclick=clearRemembered;
const loginField = $('#loginForm').elements.code;
loginField.addEventListener('paste', event => {
  const raw = event.clipboardData?.getData('text/plain');
  if (typeof raw !== 'string') return;
  event.preventDefault();
  const code = !/[\r\n]/.test(raw.trim()) && exactLoginCode(raw.trim());
  if (!code) {
    feedback('#loginMsg', t('loginCodeInvalid'));
    return;
  }
  loginField.value = code;
  changeLoginCode();
  feedback('#loginMsg', '');
});

handleForm('loginForm', 'loginMsg', async (values, form) => {
  const code = exactLoginCode(values.code.trim());
  if (!code) return feedback('#loginMsg', t('loginCodeInvalid'));
  const options=loginOptions();
  let response;
  if(options.automatic)feedback('#loginMsg',t('autoLogin'),'info');
  const controls=$$('#loginForm input,#forgetLogin,.auth-actions button[data-dialog]');
  const disabled=controls.map(node=>node.disabled);
  controls.forEach(node=>node.disabled=true);
  try {
    response = await window.client.login({ customerCode: code, password: values.password, ...options });
  } catch (error) {
    const message = String(error?.message || '');
    if (message.startsWith('LHHTTP:429:')) {
      const seconds = message.match(/через (\d+) сек\./)?.[1];
      return feedback('#loginMsg', seconds
        ? t('loginRetryIn').replace('{seconds}', seconds)
        : t('loginLimited'));
    }
    if(options.useSaved){
      if(/^LHHTTP:(0|5\d\d):/.test(message))return feedback('#loginMsg',t('loginOffline'));
      if(['LOGIN_EXPIRED','LOGIN_RESTORE','LOGIN_CLEAR','LOGIN_REQUIRED','CUSTOMER_REQUIRED'].includes(message)){
        forgetField();
        disabled[controls.indexOf($('#showPassword'))]=false;
        $('#rememberPass').checked=$('#autoEnter').checked=false;
      }
      if(message==='LOGIN_EXPIRED')$('#forgetLogin').hidden=false;
    }
    throw error;
  } finally{
    controls.forEach((node,i)=>node.disabled=disabled[i]);
  }
  form.reset();
  form.elements.password.type = 'password';
  forgetField();
  enter(response.user);
  if(window.client.choice&&!response.user.resetRequired){
    const prefs=await window.client.choice().catch(()=>({issue:'LOGIN_READ'}));
    if(state.user?.id!==response.user.id)return;
    displayDevice(prefs);
  }
  await refresh();
  if(response.loginIssue&&state.user?.id===response.user.id)feedback('#globalMsg',summaryIssue(response.loginIssue));
});
handleForm('applyForm', 'applyMsg', async (values, form) => {
  const code = values.customerCode.trim().toUpperCase();
  if (code.length > 24 || !/^LH-?[0-9]+$/.test(code)) {
    form.elements.customerCode.focus();
    return feedback('#applyMsg', t('requestedCodeInvalid'));
  }
  const phone = values.contact.trim().replace(/[\s()-]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    form.elements.contact.focus();
    return feedback('#applyMsg', t('phoneInvalid'));
  }
  if([...values.recovery.trim()].length<6)return feedback('#applyMsg',t('recoveryShort'));
  await window.client.apply({
    name: code, customerCode: code, contact: phone, phone,
    password: values.password, recoveryAnswer: values.recovery.trim()
  });
  form.reset();
  form.elements.password.type = 'password';
  forgetField();loginBox.reset();loginBox.elements.code.value=code;loginBox.elements.password.type='password';
  feedback('#applyMsg', t('applyDone'), 'success');
});
$('#phoneRecover').onclick = async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await window.client.recoverByPhone(lang);
    feedback('#phoneMsg', t('phoneOpened'), 'info');
  } catch {
    feedback('#phoneMsg', t('openError'));
  } finally { button.disabled = false; }
};
handleForm('recoverForm', 'recoverMsg', async (values, form) => {
  if (!passwordsMatch(values)) return feedback('#recoverMsg', t('passwordMismatch'));
  const code=exactLoginCode(values.code.trim());
  if(!code)return feedback('#recoverMsg',t('loginCodeInvalid'));
  const result=await window.client.recover({ customerCode:code, recoveryAnswer: values.recovery.trim(), newPassword: values.password });
  forgetField();loginBox.reset();loginBox.elements.code.value=code;loginBox.elements.password.type='password';
  form.reset();
  $('#recoverDialog').close();
  feedback('#loginMsg', t('passwordChanged')+(result?.loginIssue?' '+summaryIssue(result.loginIssue):''),result?.loginIssue?'error':'success');
});
handleForm('changeForm', 'changeMsg', async (values, form) => {
  if (!passwordsMatch(values)) return feedback('#changeMsg', t('passwordMismatch'));
  const result=await window.client.changePassword({ currentPassword: values.currentPassword, newPassword: values.password, recoveryAnswer: values.recovery?.trim() });
  form.reset();
  state.user=null;$('#changeDialog').close();
  showAuth();
  if(window.client.choice)await readLoginChoice(window.client).catch(()=>{});
  feedback('#loginMsg', t('passwordChanged')+(result?.loginIssue?' '+summaryIssue(result.loginIssue):''),result?.loginIssue?'error':'success');
});
handleForm('setRecoveryForm', 'setRecoveryMsg', async (values, form) => {
  await window.client.setRecovery({ currentPassword: values.currentPassword, recoveryAnswer: values.recovery.trim() });
  form.reset();
  $('#setRecoveryDialog').close();
  await refresh();
  feedback('#globalMsg', t('recoverySaved'), 'success');
});
handleForm('addForm', 'addMsg', async (values, form) => {
  const trackingNumbers = normalizeNumbers(values.tracking);
  if (!trackingNumbers.length || trackingNumbers.length > 100 || trackingNumbers.some(number => number.length < 5 || number.length > 80)) {
    return feedback('#addMsg', t('invalidNumbers'));
  }
  const revision = state.revision;
  const result = await window.client.add({
    trackingNumbers,...window.parcelCheck.payload(form), description: values.description.trim(), courier: values.courier.trim(),
    orderReference: values.orderReference.trim()
  });
  if (revision !== state.revision) return;
  const count = result.added?.length ?? 0;
  const duplicates = result.duplicates?.length ?? 0;
  const matched = result.matchedCount ?? (result.added || []).filter(entry => entry.matchedPool).length;
  const message = [t('added') + ' ' + count, matched && t('matchedPool') + ' ' + matched,
    duplicates && t('duplicates') + ' ' + duplicates].filter(Boolean).join(' · ');
  if (result.unconfirmed?.length) {
    form.elements.tracking.value = result.unconfirmed.join('\n');
    renderAddCounter();
    if (count) await refresh();
    if (revision !== state.revision) return;
    feedback('#addMsg', message + ' · ' + t('unconfirmed') + ' ' + result.unconfirmed.length + '. '
      + t(errorKey(result.error || '')) + ' ' + t('retryUnconfirmed'));
    return;
  }
  form.reset();
  $('#addDialog').close();
  state.packageFilter = '';
  $('#packageFilter').value = '';
  $('#packageSearch').value = '';
  go('packages');
  await refresh();
  feedback('#globalMsg', message, 'success');
});
handleForm('requestForm', 'requestMsg', async values => {
  const packageIds = [...state.selection];
  if (!packageIds.length || packageIds.some(id => !supportsShipment(findPackage(id)))) {
    return feedback('#requestMsg', t('selectionChanged'));
  }
  const response=await window.client.ship({ packageIds, note: values.note.trim() });
  state.selection.clear();
  state.selectedPackages.clear();
  state.shipmentFilter = '';
  $('#shipmentFilter').value = '';
  $('#shipmentSearch').value = '';
  $('#requestDialog').close();
  if(response?.pendingAgent)window.cargoForwarder?.open('requests');else go('shipments');
  await refresh();
  feedback('#globalMsg', t(response?.pendingAgent?'waitingAgent':'requestSent'), 'success');
});

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  const data = button.dataset;
  if ('lang' in data) {
    lang = data.lang === 'zh' ? 'zh' : 'ru';
    localStorage.setItem('lang', lang);
    for (const message of $$('.feedback')) feedback('#' + message.id, '');
    translateStatic();
    displayDevice(devicePrefs);
    if(remembered)feedback('#loginMsg',t('loginSaved'),'info');
    window.cargoForwarder?.localize();
    window.customerCenter?.refresh();
    renderAddCounter();
    render();
    return;
  }
  if ('invoice' in data) {
    if(window.cargoForwarder?.child)return go('forwarder');
    button.closest('dialog')?.close();
    state.view = 'tickets';
    titleAndToolbar();
    window.customerCenter?.navigate('tickets', Number(data.invoice));
    window.scrollTo({ top: 0 });
    return;
  }
  if ('view' in data || 'go' in data) return go(data.view || data.go);
  if ('close' in data) return button.closest('dialog').close();
  if ('dialog' in data) return openDialog(data.dialog);
  if (data.history === 'packages' || data.history === 'shipments') {
    const page = state.history[data.history];
    if (page?.input && !page.loading) void searchHistory(data.history, Number(data.offset), page.input);
    return;
  }
  if (data.resetHistory === 'packages' || data.resetHistory === 'shipments') {
    const packages = data.resetHistory === 'packages';
    $(packages ? '#packageSearch' : '#shipmentSearch').value = '';
    $(packages ? '#packageFilter' : '#shipmentFilter').value = '';
    $(packages ? '#packageHistory' : '#shipmentHistory').reset();
    if (packages) state.packageFilter = '';
    else state.shipmentFilter = '';
    return setHistory(data.resetHistory, state.history[data.resetHistory]);
  }
  if ('shipment' in data) return detail('shipment', Number(data.shipment));
  if ('sheet' in data) return openQuoteSheet(Number(data.sheet));
  if ('downloadPhoto' in data) return downloadPhoto(button);
  if ('package' in data) return detail('package', Number(data.package));
  if ('bucket' in data) {
    state.packageFilter = data.bucket;
    $('#packageFilter').value = state.packageFilter;
    $('#packageSearch').value = '';
    setHistory('packages', state.history.packages);
    return go('packages');
  }
  if ('cancel' in data) {
    const shipment = findShipment(Number(data.cancel));
    if (shipment && stageOf(shipment) === 'requested' && Number(shipment.scanned_count || 0) === 0) confirmAction({
      title: t('cancelShipment'), description: t('cancelHelp'),
      run: () => window.client.cancelShipment(Number(shipment.id)), success: 'shipmentCancelled'
    });
  }
});
$('#showPassword').onchange = event => {
  $('#loginForm').elements.password.type = event.target.checked ? 'text' : 'password';
};
$('#showApplyPassword').onchange = event => {
  $('#applyForm').elements.password.type = event.target.checked ? 'text' : 'password';
};
$('#packageSearch').oninput = () => setHistory('packages', state.history.packages);
$('#packageFilter').onchange = event => {
  state.packageFilter = event.target.value;
  setHistory('packages', state.history.packages);
};
$('#shipmentSearch').oninput = () => setHistory('shipments', state.history.shipments);
$('#shipmentFilter').onchange = event => {
  state.shipmentFilter = event.target.value;
  setHistory('shipments', state.history.shipments);
};
$('#packageHistory').onsubmit = event => { event.preventDefault(); void searchHistory('packages'); };
$('#shipmentHistory').onsubmit = event => { event.preventDefault(); void searchHistory('shipments'); };
$('#caseStatus').onchange = () => void loadCases();
$('#loadCases').onclick = () => void loadCases();
$('#caseList').addEventListener('submit', event => {
  const form = event.target.closest('[data-case-decision]');
  if (!form) return;
  event.preventDefault();
  const id = Number(form.dataset.caseDecision);
  const decision = String(new FormData(form).get('decision') || '');
  if (!caseLabel(decision) || !state.caseRows?.some(item => Number(item.id) === id && item.status === 'open' && !item.decision)) return;
  confirmAction({
    title: t('caseSend'),
    description: t(caseLabel(decision)),
    run: async () => { await window.client.decideCase(id, { decision }); },
    success: 'caseDecisionSent'
  });
});
$('#packageRows').onchange = event => {
  const check = event.target.closest('[data-pick]');
  if (!check || readOnly()) return;
  const id = Number(check.dataset.pick);
  if (!check.checked) {
    state.selection.delete(id);
    state.selectedPackages.delete(id);
  } else if (supportsShipment(findPackage(id)) && state.selection.size < 100) {
    state.selection.add(id);
    state.selectedPackages.set(id, findPackage(id));
  } else {
    check.checked = false;
    feedback('#globalMsg', t('selectLimit'));
  }
  check.closest('tr').classList.toggle('is-selected', check.checked);
  renderSelection();
};
$('#selectVisible').onchange = event => {
  if (readOnly()) return;
  const eligible = visiblePackages().filter(supportsShipment).map(item => Number(item.id));
  if (event.target.checked) {
    if (new Set([...state.selection, ...eligible]).size > 100) {
      feedback('#globalMsg', t('selectLimit'));
    } else {
      for (const id of eligible) {
        state.selection.add(id);
        state.selectedPackages.set(id, findPackage(id));
      }
    }
  } else {
    for (const id of eligible) {
      state.selection.delete(id);
      state.selectedPackages.delete(id);
    }
  }
  renderPackages();
};
$('#clearSelection').onclick = () => {
  state.selection.clear();
  state.selectedPackages.clear();
  renderPackages();
};
$('#requestShipment').onclick = showSelectionDialog;
$('#copyMark').onclick = () => copyText(mark(), '#globalMsg');
$('#copyMarkInstructions').onclick = () => copyText(copy.markInstructions.map(
  line => line.replace('{code}', mark())).join('\n'), '#globalMsg');
$('#refresh').onclick = () => refresh({ announce: true });
$('#confirmAction').onclick = async event => {
  const button = event.currentTarget;
  if (!state.confirm || readOnly() || button.disabled) return;
  const action = state.confirm;
  button.disabled = true;
  feedback('#confirmMsg', t('loading'), 'info');
  try {
    await action.run();
    $('#confirmDialog').close();
    await refresh();
    feedback('#globalMsg', t(action.success), 'success');
  } catch (error) {
    feedback('#confirmMsg', t(errorKey(error)));
  } finally {
    button.disabled = false;
  }
};
$('#logout').onclick = async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const result=await window.client.logout();
    showAuth();
    if(window.client.choice)await readLoginChoice(window.client);
    feedback('#loginMsg',result?.loginIssue?summaryIssue(result.loginIssue):t('loginSwitch'),result?.loginIssue?'error':'info');
  } catch (error) {
    showAuth();
    $('#forgetLogin').hidden=false;
    feedback('#loginMsg',t('loginClear'));
  } finally {
    button.disabled = false;
  }
};
$('#telegram').onclick = async event => {
  const button = event.currentTarget;
  if (readOnly() || button.disabled) return;
  if (state.user.telegramLinked) {
    confirmAction({
      title: t('disconnectTelegram'), description: t('confirmTelegram'),
      run: () => window.client.unlinkTelegram(), success: 'telegramUnlinked'
    });
    return;
  }
  button.disabled = true;
  try {
    await window.client.telegram();
    feedback('#globalMsg', t('telegramOpened'), 'info');
  } catch (error) {
    feedback('#globalMsg', t(errorKey(error)));
  } finally {
    disableWrites();
  }
};
$('#changeDialog').addEventListener('close',()=>{
  if(!state.user?.resetRequired)return;
  $('#changeForm').reset();showAuth();forgetField();void window.client.logout().catch(()=>{});
});
for (const dialog of $$('dialog')) {
  dialog.addEventListener('cancel', event => {
    if (dialog.querySelector('[data-busy=true]') || (dialog.id === 'confirmDialog' && $('#confirmAction').disabled)) event.preventDefault();
  });
}
translateStatic();
$('#addForm').elements.tracking.addEventListener('input', renderAddCounter);
window.client.reviewMode?.().then(enabled => {
  if (enabled) {
    if (!$('#loginForm').elements.code.value) {
      $('#loginForm').elements.code.value = 'LH110-DEMO';
      $('#loginForm').elements.password.value = 'PoolDemo2026!';
    }
    for (const notice of $$('[data-review]')) notice.hidden = false;
    $('#loginEnvironment').dataset.t = 'reviewLogin';
    text('#loginEnvironment', t('reviewLogin'));
  }
}).catch(() => {});
const signIn = $('#loginForm button.primary');
signIn.disabled = true;
feedback('#loginMsg', t('autoLogin'), 'info');
(async () => {
  try {
    if(window.client.choice){
      if(await readLoginChoice(window.client)){
        automatic=true;
        try{signIn.disabled=false;loginBox.requestSubmit()}finally{automatic=false}
      }
      return;
    }
    const response = await window.client.me();
    if (response.user.role !== 'customer') return feedback('#loginMsg', t('accountError'));
    feedback('#loginMsg', '', 'info');
    enter(response.user);
    await refresh();
  } catch (error) {
    const key = errorKey(error);
    feedback('#loginMsg', key === 'reconnect' ? '' : t(key));
  } finally {
    if(!signIn.dataset.busy)signIn.disabled = false;
  }
})();

if(window.client?.requestInspection)window.parcelCheck.bind({
 account:()=>state.user?.id||state.user?.customerCode||state.user?.customer_code,
 readOnly,
 ask:id=>window.client.requestInspection(id),
 remove:id=>window.client.remove(id),
 refresh:async(id,removed)=>{
  const dialog=$('#detailDialog');
  if(removed&&dialog.open){state.detail=null;dialog.close()}
  await refresh({skipForwarder:true});
  const history=state.history.packages;
  if(history?.input&&!readOnly())await searchHistory('packages',history.offset||0,history.input);
  if(window.cargoForwarder?.enabled)await window.cargoForwarder.sync(state.user,true);
  if(!removed&&dialog.open&&dialog.querySelector('[data-qc-id="'+id+'"]'))await detail('package',id);
 }
});
if(window.client?.inspectionState)window.parcelCheck.watch(()=>!readOnly()&&!state.user.resetRequired&&String(state.revision),ids=>window.client.inspectionState(ids),async id=>{const token=state.detail;const result=await window.client.detail(id);if(state.detail===token&&$('#detailDialog').open)renderPackageDetail(result)},async()=>{
  const page=state.history.packages;
  if(state.view==='packages'&&page?.input){
    if(!page.loading)await searchHistory('packages',page.offset||0,page.input);
  }else await refresh({skipForwarder:true});
});