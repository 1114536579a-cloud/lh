/* Shared forwarding workspace. Both web and desktop use the authenticated, server-scoped API. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s), root=$('#forwarder'), entry=$('#fwEntry'), nav=$('#fwNav');
  if(!root || !entry || !nav)return;
  const desktop=!!window.client;
  const zh=()=>document.documentElement.lang.startsWith('zh');
  const t=(ru,cn)=>zh()?cn:ru;
  const e=value=>String(value??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const fmtDate=value=>{
    if(!value)return '—';
    const s=String(value),d=new Date(s.includes('T')?s:s.replace(' ','T')+'Z');
    return isNaN(+d)?'—':d.toLocaleString(zh()?'zh-CN':'ru-RU',{dateStyle:'short',timeStyle:'short'});
  };
  const money=(n,code)=>Number(n||0).toLocaleString(zh()?'zh-CN':'ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+e(code);
  const weight=v=>v==null?'—':Number(v)+t(' кг',' 公斤');
  const currency=['USD','CNY','RUB'];
  const validLogo=url=>/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]{1,140000}$/.test(url||'');
  const caption=(value)=>'<small>'+e(value)+'</small>';
  const button=(action,label,id='',cls='')=>'<button type="button" class="fw-btn '+cls+'" data-fw-act="'+action+'" data-fw-id="'+e(id)+'">'+e(label)+'</button>';
  const action=(action,label,id='')=>button(action,label,id,'fw-primary');
  const count=n=>'<b class="fw-count">'+Number(n)+'</b>';
  const opt=(value,label,selected)=>'<option value="'+e(value)+'"'+(String(selected)===String(value)?' selected':'')+'>'+e(label)+'</option>';
  const field=(label,name,value='',extra='')=>'<label>'+e(label)+'<input name="'+name+'" value="'+e(value)+'" '+extra+'></label>';
  const select=(label,name,options,extra='')=>'<label>'+e(label)+'<select name="'+name+'" '+extra+'>'+options+'</select></label>';
  const empty=message=>'<p class="fw-empty">'+e(message||t('Записей пока нет.','暂无记录。'))+'</p>';
  const block=(title,body,tools='')=>'<section class="fw-card"><div class="fw-head"><h3>'+e(title)+'</h3>'+tools+'</div>'+body+'</section>';
  const txt=(ru,cn)=>'<p>'+e(t(ru,cn))+'</p>';
  const form=(name,body,cta,id='')=>'<form data-fw-form="'+name+'" data-fw-id="'+e(id)+'">'+body+'<button class="fw-btn fw-primary" type="submit">'+e(cta)+'</button></form>';
  const fmt=(v,def='—')=> e(v||def);
  const titles=()=>({
    claims:t('Без клиента','待认领'),home:t('Обзор','工作台'),clients:t('Клиенты','我的客户'),review:t('Регистрации','开户审核'),
    parcels:t('Склад','管理仓'),requests:t('Заявки','发货申请'),tickets:t('Партии','货号记录'),
    finance:t('Учёт','内部账本'),settings:t('Компания','公司设置'),logs:t('Журнал','操作日志'),
    create:t('Открыть аккаунт','直接开户'),invite:t('Пригласить клиента','邀请注册'),edit:t('Карточка клиента','客户资料'),
    file:t('Импорт клиентов','导入客户'),label:t('Этикетка','唛头标签'),register:t('Добавить трек-номера','代客添加单号'),
    bill:t('Сохранить счёт','内部记账'),photos:t('Фотографии','照片'),access:t('Активация','激活账号'),
  });
  const status=s=>{
    const labels={
      active:t('Активен','已启用'),inactive:t('Отключён','已停用'),draft:t('Не активирован','待激活'),
      pending:t('На проверке','待货代审核'),withdrawn:t('Отозвана','已撤回'),declined:t('Отклонена','已拒绝'),approved:t('Принята','已通过'),
      submitted:t('Зарегистрировано','已登记'),in_transit:t('В пути','运输中'),arrived:t('Доставлено','已到仓'),
      received:t('На складе','已入库'),inspection:t('Проверка','验货中'),waiting_consolidation:t('Ждёт упаковки','待合箱'),
      packed:t('Упаковано','已打包'),dispatched:t('Отправлено','已发货'),completed:t('Завершено','已完成'),
      requested:t('Заявка на складе','仓库待处理'),processing:t('В обработке','处理中'),cancelled:t('Отменено','已取消'),
      exception:t('Требует проверки','需核对'),unassigned:t('Не распределено','待分配')
    };
    return '<span class="fw-status '+(['active','received','approved','completed','dispatched'].includes(s)?'fw-good':
      ['exception','declined','inactive','cancelled'].includes(s)?'fw-bad':'')+'">'+e(labels[s]||t('Уточняется','待确认'))+'</span>';
  };
  const freightStatus=(p,ticket)=>{const phase=window.cargoDispatchLabel?.(p)||(p.scanned_at&&p.status==='dispatched'&&window.cargoDispatchLabel?.(ticket));return phase?'<span class="fw-status">'+e(phase)+'</span>':status(p.status)};
  function errorText(x) {
    const k=x.code||String(x.message||x).replace(/^LHHTTP:\d+:/,'');
    const messages={
      AGENT_EXISTS:t('Карточка с таким телефоном уже есть. После проверки личности укажите её код или отправьте ссылку для активации.','已有同电话档案，核实身份后请填入原唛头绑定，或发送专属激活链接。'),
      BILL_CHANGED:t('Счёт изменился. Обновите данные перед правкой.','账单已被更新，请刷新后再编辑。'),
      REQUEST_CHANGED:t('Заявка изменилась. Обновите список.','申请已变更，请刷新核对。'),
      INACTIVE:t('Аккаунт отключён.','此客户已停用。'),
      PARCEL_UNAVAILABLE:t('Посылка недоступна. Проверьте статус и принадлежность.','货件不可用，请检查状态和所属客户。'),
      BAD_INPUT:t('Проверьте введённые данные.','请核对填写的内容。'),
      AGENT_INVALID:t('Проверьте введённые данные.','请核对填写的内容。'),
      AGENT_FORBIDDEN:t('Нет доступа к этой операции.','没有该操作的权限。'),
      AGENT_BAD_CODE:t('Используйте латинские буквы и цифры после префикса ','后缀可用英文字母和数字，固定前缀为 ')+(ctx?.agentCode?ctx.agentCode+'-':''),
      AGENT_CONFLICT:t('Код или псевдоним уже занят. Проверьте карточку клиента.','唛头或别名已使用，请检查已有客户。'),
      AGENT_STATE:t('Статус изменился. Обновите список.','状态已变更，请刷新。'),
      AGENT_RATE:t('Укажите корректные курсы валют.','请核对换算汇率。'),
      AGENT_LOGO:t('Выберите PNG, JPEG или WebP до 96 КБ.','请使用 96 KB 以内的 PNG、JPEG 或 WebP 图片。'),
      AGENT_CONTACT:t('Укажите номер телефона с кодом страны.','请填写带国家区号的联系电话。'),
      AGENT_NOT_FOUND:t('Клиент не найден.','没有找到客户。'),
      AGENT_TOO_MANY:t('Допускается до 100 строк за раз.','每次最多 100 条。'),
      FORMAT:t('Проверьте формат. Нужны значения без формул на первом листе XLSX или текст в UTF-8.','请检查格式。使用首个工作表、不含公式的 XLSX，或 UTF-8 文本。'),
      SELECT:t('Выберите записи в списке.','请先在列表中勾选记录。'),
      SAME:t('Выберите посылки, принятые на складе, без действующих заявок.','请选择已到仓且尚未申请发货的货件。'),
      LOCKED:t('Номер уже принят или связан с отправкой. Удаление недоступно. Обновите список.','包裹已入库或已关联发货记录，无法删除，请刷新。'),
      WAIT:t('Эти посылки уже ожидают решения.','已在待审核申请中，不能重复申请。'),
      ACCOUNT:t('Выберите клиента.','请先选择客户。'),
      PAYMENT:t('Проверьте сумму. Платёж не должен превышать сумму счёта.','请核对账单，实收不可超过应收。'),
      EXPIRED:t('Войдите повторно.','登录状态已过期，请重新登录。')
    };
    if(messages[k])return messages[k];
    if(/^(LHHTTP:401:|401)/.test(k))return messages.EXPIRED;
    if(/DUPLICATE|ALREADY|CONFLICT/.test(k))return t('Дубликат или посылка уже в заявке. Проверьте номера.','单号重复或已申请，请核对。');
    if(/INVALID|UNAVAILABLE|STATE|FORBIDDEN|OWNER|NOT_READY/.test(k))return t('Проверьте выбранные записи и их статус, затем обновите список.','请检查选择的记录及状态后刷新。');
    return t('Нет подтверждения. Обновите данные перед повторной попыткой.','未收到确认，请先刷新核对，再决定是否重试。');
  }
  let host=null,ctx=null,work=null,view='home',arg='',session=0,revision=0,writing=false;
  let contactLink='',filter='',clientFilter='',month='',importRows=[],dialog=null,brandLogo='';
  const selected=new Set(),chosenRequests=new Set();
  const child=()=>ctx?.kind==='child', agent=()=>ctx?.kind==='agent', enabled=()=>child()||agent();
  const clients=()=>ctx?.clients||[], applications=()=>ctx?.applications||[];
  const packages=()=>work?.packages||[], requests=()=>work?.requests||[], shipments=()=>work?.shipments||[];
  const bills=()=>work?.bills||[], pending=()=>requests().filter(r=>r.status==='pending');
  const client=id=>clients().find(c=>+c.id===+id);
  const customerName=id=>{
    const c=client(id);return c?[c.code,c.alias||c.name].filter((v,i,a)=>v&&a.indexOf(v)===i).join(' · '):ctx.agentCode;
  };
  const findTicket=id=>shipments().find(s=>+s.id===+id);
  const ticket=s=>s?.ticket_number||t('Номер ещё не присвоен','待仓库分配货号');
  const responsible=p=>p.customer_code || customerName(p.customer_id);
  const own=p=>agent() && (String(p.customer_code||'')===String(ctx.agentCode)||+p.customer_id===+host.user.id);
  const queued=id=>pending().some(r=>r.items.some(p=>+p.id===+id));
  const canAssign=p=>own(p)&&ready(p);
  const waiting=()=>packages().filter(canAssign);
  let offset=0,stateFilter='',pageSeq=0,searchDelay=0;
  const selectedRows=new Map(),requestRows=new Map(),draftFields=new Map();
  const selectedParcels=()=>[...selected].map(id=>selectedRows.get(id)).filter(Boolean);
  const pendingCount=()=>work?.summary?.pending??pending().length;
  const markedRequests=()=>[...chosenRequests].map(id=>requestRows.get(id)).filter(Boolean);
  const sectionFor=()=>child()?(view==='archive'?'archive':'parcels'):['claims','parcels','tickets','requests','finance','bill'].includes(view)?view:'overview';
  const remoteList=()=>!work?.offline&&['archive','claims','parcels','tickets','requests'].includes(sectionFor());
  const bodyFor=(summary=false)=>{
    const section=sectionFor(),args={section,offset,summary:summary&&!child()};
    if(section==='claims'||section==='archive')args.q=filter.trim();
    if(section==='parcels'){
      args.q=filter.trim();
      args.status=child()?clientFilter:stateFilter;
      if(!child()&&clientFilter)args.scope=clientFilter;
    }
    if(section==='tickets'){
      args.q=filter.trim();
      if(arg&&!args.q)args.id=Number(arg);
    }
    if(section==='bill')args.id=Number(arg.split('-')[0]);
    return args;
  };
  function invalidateRead(){
    pageSeq++;clearTimeout(searchDelay);
    root.removeAttribute('data-fw-loading');
  }
  function clearSelection(){
    selected.clear();selectedRows.clear();
    draftFields.delete('direct:');draftFields.delete('assign:');
  }
  function captureRow(row,checked){
    if(!row)return;
    if(checked){selected.add(+row.id);selectedRows.set(+row.id,row)}
    else{selected.delete(+row.id);selectedRows.delete(+row.id)}
  }
  function mergeWork(data){
    for(const p of data.packages||[])if(selected.has(+p.id)){
      const previous=selectedRows.get(+p.id);
      selectedRows.set(+p.id,previous&&previous.customer_id!==p.customer_id?{...previous,ready:0}:p);
    }
    for(const r of data.requests||[])if(chosenRequests.has(+r.id))requestRows.set(+r.id,r);
    work={...data,summary:data.summary||work?.summary};
    offset=data.paging?.offset||0;
  }
  // Each view keeps its own drafts in memory, never on disk. Clear only when saved.
  const draftKey=f=>f.dataset.fwForm+':'+(f.dataset.fwId||'');
  function editDraft(el){
    const f=el.form;if(!el.name||!f?.dataset.fwForm||el.type==='file'||el.type==='hidden')return;
    const key=draftKey(f),fields=draftFields.get(key)||{};
    if(f.dataset.fwForm==='bill'&&!('previousId' in fields))fields.previousId=f.elements.previousId.value;
    fields[el.name]=el.value;draftFields.set(key,fields);
  }
  const qcDraft=new Map();
  root.addEventListener('change',ev=>{
    const f=ev.target.form;
    if(f&&ev.target.closest('.qc-pick'))qcDraft.set(draftKey(f),new Set(window.parcelCheck?.payload(f)?.inspectionNumbers||[]));
  });
  function restoreChecks(){
    for(const f of root.querySelectorAll('form[data-fw-form=childAdd],form[data-fw-form=register]')){
      window.parcelCheck?.paint(f,qcDraft.get(draftKey(f)));
    }
  }


  function restoreDrafts(){
    for(const f of root.querySelectorAll('form[data-fw-form]')){
      for(const [key,value] of Object.entries(draftFields.get(draftKey(f))||{})){
        const box=f.elements.namedItem(key);
        if(box){
          box.value=value;
          if(key==='code')previewMark(box);
          const more=box.closest('details.fw-options');
          if(more&&value)more.open=true;
        }
      }
    }
  }
  function pageControls(){
    const page=work?.paging;
    if(!page||page.total<=page.limit)return '';
    const n=Math.floor(page.offset/page.limit)+1,total=Math.ceil(page.total/page.limit);
    const jump=(a,title,index,disable)=>'<button type="button" data-fw-act="jump" data-fw-id="'+index+'" aria-label="'+e(title)+'" '+(disable?'disabled':'')+'>'+e(a)+'</button>';
    return '<div class="fw-pager" role="navigation" aria-label="'+t('Страницы','翻页')+'">'+
      jump('«',t('В начало','首页'),0,n===1)+jump(t('Назад','上页'),t('Предыдущая страница','上一页'),page.offset-page.limit,n===1)+
      '<span>'+n+' / '+total+'</span>'+jump(t('Далее','下页'),t('Следующая страница','下一页'),page.offset+page.limit,n===total)+
      jump('»',t('В конец','末页'),(total-1)*page.limit,n===total)+'</div>';
  }
  function statusOptions(current,attr){
    const states=['submitted','in_transit','arrived','received','inspection','waiting_consolidation','packed','dispatched','completed','exception'];
    return '<select '+attr+' aria-label="'+t('Статус','状态')+'">'+opt('',t('Все статусы','全部状态'),current)+
      (child()?'':opt('awaiting',t('До приёмки','待入库'),current)+opt('ready',t('Можно отправить','可发货'),current))+states.map(s=>opt(s,s==='dispatched'?t('Скан на отправку','已扫出库'):status(s).replace(/<[^>]*>/g,''),current)).join('')+'</select>';
  }
  function redraw(){
    const node=document.activeElement;
    const focus=node?.matches('[data-fw-filter]')?'[data-fw-filter]':node?.form?.dataset.fwForm&&node.name?
      'form[data-fw-form="'+node.form.dataset.fwForm+'"][data-fw-id="'+node.form.dataset.fwId+'"] [name="'+node.name+'"]':null;
    const pos=focus?node.selectionStart:null;
    render();
    if(focus){
      const box=root.querySelector(focus);
      box?.focus({preventScroll:true});
      if(pos!=null)box?.setSelectionRange(pos,pos);
    }
  }
  async function fetchWork(summary=false,scroll=false){
    const seq=++pageSeq,params=bodyFor(summary);
    root.setAttribute('data-fw-loading','true');
    try{
      let data=await call('work',params);
      if(seq!==pageSeq)return false;
      const page=data.paging;
      if(page&&page.offset>0&&page.offset>=page.total){
        params.offset=Math.max(0,(Math.ceil(page.total/page.limit)-1)*page.limit);
        data=await call('work',params);
      }
      if(seq!==pageSeq)return false;
      mergeWork(data);
      redraw();
      if(scroll)root.querySelector('.fw-card')?.scrollIntoView?.({block:'start'});
      return true;
    }catch(err){
      if(seq!==pageSeq)return false;
      work={summary:work?.summary};
      redraw();notice(errorText(err),true);
      return false;
    }finally{if(seq===pageSeq)root.removeAttribute('data-fw-loading')}
  }
  function query(delay=0){
    offset=0;
    if(view==='tickets')arg='';
    if(!remoteList())return updateList();
    invalidateRead();
    root.setAttribute('data-fw-loading','true');
    if(delay)searchDelay=setTimeout(()=>fetchWork(),delay);
    else void fetchWork();
  }
  const codeLabel=()=>t('Код клиента','客户唛头'), phoneLabel=()=>t('Телефон с кодом страны','联系电话（带区号）');
  const listOpt=(id,allowDraft=true)=>opt('',t('Выберите клиента','请选择客户'),id)+clients().filter(c=>c.status==='active'||(allowDraft&&c.status==='draft')).map(c=>opt(c.id,customerName(c.id),id)).join('');
  async function call(key,data){
    if(key==='childAdd')return host.add(data);
    if(key==='childDelete'){
      try{return await host.remove(data.id)}
      catch(error){if(+error.status===409||/409|После приёмки/.test(error.message))throw Error('LOCKED');throw error}
    }
    if(desktop)return window.client.forwarder(key,data);
    const response=await fetch('/api/forwarder/'+key,{
      method:data==null?'GET':'POST',credentials:'same-origin',cache:'no-store',
      headers:{'content-type':'application/json'},body:data==null?undefined:JSON.stringify(data)
    });
    const json=await response.json();
    if(!response.ok||!json||json.ok===false)throw Error(json?.code||response.status);
    return json;
  }
  function reset(){
    session++;revision++;ctx=host=work=null;writing=false;view='home';arg='';contactLink=brandLogo=filter=clientFilter=month='';
    draft='';importRows=[];clearSelection();chosenRequests.clear();requestRows.clear();draftFields.clear();qcDraft.clear();
    offset=0;stateFilter='';invalidateRead();
    root.inert=false;root.removeAttribute('aria-busy');
    for(const node of [root,entry]){node.hidden=true;node.replaceChildren()}
    nav.hidden=true;
    delete document.body.dataset.fw;
    if(dialog){dialog.remove();dialog=null}
    for(const node of document.querySelectorAll('[data-fw-brand]')){
      if(node.tagName==='IMG')node.src=node.dataset.fwBrand;
      else node.textContent=node.dataset.fwBrand;
      delete node.dataset.fwBrand;
    }
  }
  function start(options){
    reset();host=options;
    if(options.user?.isChild)childHome(options.user);
  }
  function childHome(user,offline){
    if(!host||user?.id!==host.user.id)return;
    invalidateRead();
    ctx=child()?ctx:{kind:'child',brand:'',agentCode:''};
    view='simple';work=offline?{packages:offline,offline:true}:null;
    localize();host.show();
  }
  function title(){
    const text=child()?t('Мои посылки','我的包裹'):t('Кабинет экспедитора','货代管理中心');
    const help=child()?t('Ваш экспедитор','我的货代'):t('Управление клиентами','客户管理');
    const el=$(desktop?'#viewTitle':'#clientSectionTitle'),sub=$(desktop?'#viewHelp':'#clientSectionLabel');
    if(el)el.textContent=text;
    if(sub)sub.textContent=[help,ctx?.brand||ctx?.agentCode].filter(Boolean).join(' · ');
  }
  function branding(){
    document.body.dataset.fw=ctx.kind;
    const brand=$(desktop?'#workspace .brand b':'.client-sidebar .brand span');
    const image=$(desktop?'#workspace .brand img':'.client-sidebar .brand img');
    if(brand&&ctx.brand){
      if(!brand.hasAttribute('data-fw-brand'))brand.dataset.fwBrand='Cargo-1226';
      brand.textContent=ctx.brand;
    }
    if(image&&validLogo(ctx.logo)){
      if(!image.hasAttribute('data-fw-brand'))image.dataset.fwBrand=image.getAttribute('src');
      image.src=ctx.logo;
    }else if(image?.dataset.fwBrand)image.src=image.dataset.fwBrand;
  }
  function localize(){
    if(!enabled())return;
    if(child()){
      nav.querySelector('span').textContent=t('Мои посылки','我的包裹');
      nav.hidden=false;entry.hidden=true;entry.replaceChildren();
      branding();render();if(!root.hidden)title();return;
    }
    const alerts=agent()?applications().length+pendingCount()+(work?.summary?.unclaimed||0):0;
    nav.querySelector('span').textContent=t('Мои клиенты','货代管理')+(alerts?' · '+alerts:'');
    nav.hidden=false;
    entry.hidden=false;
    const brand=validLogo(ctx.logo)?'<img src="'+e(ctx.logo)+'" alt="">':'';
    entry.innerHTML='<div class="fw-entry"><div>'+brand+'<div><strong>'+e(ctx.brand||ctx.agentCode)+'</strong>'+
      caption(t('Проверка заявок','待处理申请')+' · '+alerts)+'</div></div><div class="fw-actions">'+
      action('home',t('Управление клиентами','货代管理'))+button('create',t('Открыть аккаунт','直接开户'))+button('review',t('Регистрации','开户审核')+' · '+applications().length)+'</div></div>';
    branding();
    if(!root.hidden)title();
    render();
  }
  async function sync(user,force=false){
    if(!host || writing || user?.id!==host.user.id || (desktop&&!window.client?.forwarder))return;
    const id=++revision;
    const first=!ctx;
    try{
      const info=await call('context');
      if(id!==revision)return;
      if(!['agent','child'].includes(info.kind)){
        if(enabled()){
          const old=host;reset();host=old;old.home?.();
        }
        ctx={kind:'regular'};
        return;
      }
      if(ctx && info.kind!==ctx.kind){view='home';work=null;clearSelection();chosenRequests.clear();requestRows.clear();draftFields.clear();}
      ctx=info;
      if(child()&&view!=='archive')view='simple';
      if(!work&&child()){localize();host.show()}
      const ok=await fetchWork(true);
      if(id!==revision)return;
      if(!ok){
        if(first&&agent()){localize();host.show();notice(errorText('RETRY'),true)}
        return;
      }
      localize();
      if(first&&agent()&&!host.user.mustChangePassword)host.show();
    }catch(err){
      if(id!==revision)return;
      if(enabled()){work=null;localize();if(first)host.show();notice(errorText(err),true)}
      else if(!ctx){
        entry.hidden=false;
        entry.innerHTML='<div class="fw-entry">'+e(t('Не удалось проверить тип аккаунта.','暂时无法核对账户类型。'))+button('reload',t('Повторить','重试'))+'</div>';
      }
    }
  }
  function open(name,id='',state=''){
    if(writing||!enabled())return;
    if(child()&&!['simple','archive'].includes(name))return;
    invalidateRead();
    filter='';clientFilter='';month='';stateFilter='';offset=0;
    if(name!=='access')contactLink='';
    if(name!=='file')importRows=[];
    arg=String(id||'');view=name;if(name==='claims')filter=arg;
    if(name==='parcels'){
      clientFilter=id==='ready'?'':String(id||'');
      stateFilter=id==='ready'?'ready':state;
    }
    const paged=sectionFor()!=='overview';
    if(paged)work={summary:work?.summary};
    host.show();render();title();
    if(paged)void fetchWork(name==='parcels'||name==='claims');
    else if(['home','clients','review'].includes(name))void sync(host.user,true);
    window.scrollTo(0,0);
  }
  function notice(text,bad=false){
    const area=$('#fwNotice');
    if(!area)return;
    area.hidden=false;area.textContent=text;area.classList.toggle('fw-error',bad);
    area.scrollIntoView?.({block:'nearest'});
  }
  function tabs(){
    const group={edit:'clients',access:'clients',create:'clients',file:'clients',invite:'review',label:'clients',register:'parcels',bill:'finance'};
    const list=['home','clients','review','parcels',...(work?.summary?.requests||requests().length?['requests']:[]),'claims','tickets','finance','settings','logs'];
    return '<div class="fw-tabs" role="navigation">'+list.map(key=>{
      const n=key==='claims'?work?.summary?.unclaimed||0:key==='review'?applications().length:key==='requests'?pendingCount():0;
      return '<button type="button" data-fw-act="'+key+'" '+(key===(group[view]||view)?'aria-current="page"':'')+'>'+e(titles()[key])+(n?count(n):'')+'</button>';
    }).join('')+'</div>';
  }
  function home(){
    const sum=work?.summary;
    const kpis=[['parcels',sum?.total,t('Все трек-номера','全部单号')],['awaiting',sum?.awaiting,t('До приёмки','待入库')],['ready',sum?.ready,t('Можно отправить','可发货')],['tickets',sum?.tickets,t('Партии','发货票数')]];
    return '<div class="fw-intro fw-start"><div class="fw-head"><h2>'+e(t('Склад экспедитора','我的管理仓'))+'</h2>'+
      button('reload',t('Обновить','刷新'))+'</div>'+
      txt('Здесь видны ваши посылки и все номера, внесённые клиентами. После приёмки выберите посылки и передайте заявку на склад.','这里汇总你和客户登记的单号。仓库签收后，点「可发货」勾选单号，提交给仓库。')+
      '<div class="fw-actions">'+action('create',titles().create)+button('clients',titles().clients+' · '+clients().length)+button('register',titles().register)+'</div></div>'+
      '<div class="fw-tiles">'+kpis.map(([key,n,label])=>'<button type="button" data-fw-act="'+key+'"><b>'+e(n??'—')+'</b><span>'+e(label)+'</span></button>').join('')+'</div>'+
      (sum?.unclaimed?'<div class="fw-extra-alert">'+line(t('После сканирования','已扫码待认领')+' · '+sum.unclaimed,t('Склад отсканировал посылки. Укажите, кому они принадлежат.','仓库已扫描这些货件，请核对单号并指定所属客户。'),action('claims',titles().claims))+'</div>':'')+
      (sum?.own?line(t('Посылки на ваш код','主唛头可分配')+' · '+sum.own,ctx.agentCode,button('parcels',t('Распределить','分配给客户'),'own')):'')+
      (applications().length?block(t('Новые заявки','待审核的开户申请'),applications().slice(0,3).map(a=>line(a.name||a.contact,a.contact+' · '+fmtDate(a.created_at),button('review',t('Проверить','审核'),a.id))).join(''),button('review',t('Все заявки','全部申请'))):'')+
      block(t('Как добавить клиента','如何给客户开户'),txt('Откройте аккаунт и отправьте клиенту личную ссылку. Он сам задаст пароль и сможет добавлять трек-номера. Одобрять его повторно не нужно.','点「直接开户」生成唛头，把专属链接发给客户。客户自行设置密码后即可登录、添加单号，无需再次审核。')+
        '<div class="fw-actions">'+button('invite',titles().invite)+caption(t('По общей ссылке заявки требуют вашего одобрения.','通过通用邀请链接注册的客户，需你审核。'))+'</div>');
  }

  function line(title,sub,tools='',body='',parcel=null){
    return '<article class="fw-row"><div><strong>'+e(title)+'</strong>'+(parcel?window.parcelCheck?.badge(parcel)||'':'')+caption(sub)+'</div><div class="fw-actions">'+tools+'</div>'+body+'</article>';
  }
  function shareUrl(value,lang=zh()?'zh':'ru'){
    const u=new URL(value);
    if(u.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(u.hostname))throw Error('FORMAT');
    u.searchParams.set('lang',lang);return u.href;
  }
  function inviteMessage(lang){
    const link=shareUrl(view==='invite'?ctx.inviteUrl:contactLink,lang);
    const code=client(arg)?.code||arg;
    const text=view==='invite'?
      (lang==='zh'?'请通过下方链接填写电话、密码和预留短语，提交后保留进度查询链接。审核通过后，用完整客户唛头和自设密码登录。':
      'Укажите в заявке телефон, пароль и секретную фразу. Сохраните ссылку для проверки статуса. После одобрения войдите с полным кодом клиента и своим паролем.'):
      (lang==='zh'?'你的客户唛头是 '+code+'。请在 7 天内打开专属链接，填写电话、设置密码和预留短语。激活后用完整唛头和密码登录，把唛头交给卖家贴箱，并在「我的包裹」添加快递单号。到仓后由我们安排发货。请勿转发此链接。':
      'Ваш код клиента — '+code+'. В течение 7 дней укажите телефон, пароль и секретную фразу по личной ссылке. Войдите с полным кодом и паролем. Попросите продавца указать код на коробке. В разделе «Мои посылки» добавьте трек-номера. После приёмки мы оформим отправку. Не пересылайте эту ссылку.');
    return [ctx.brand||ctx.agentCode,text,link,ctx.contact].filter(Boolean).join('\n');
  }
  function invitation(){
    const general=view==='invite';
    const url=shareUrl(general?ctx.inviteUrl:contactLink);
    const msg=general?
      txt('1. Скопируйте приглашение или покажите QR-код клиенту.','1. 复制邀请文案发给客户，也可以让客户扫二维码。')+
      txt('2. Клиент задаёт пароль и сохраняет ссылку на статус.','2. 客户提交电话、自设密码和预留短语，保存查询进度链接。')+
      txt('3. Откройте «Регистрации», проверьте телефон и назначьте код. Клиент увидит его на странице статуса.','3. 进入「开户审核」核对电话并分配唛头。客户在进度页查看唛头后即可登录。'):
      txt('Скопируйте инструкцию на языке клиента. Она уже содержит код и ссылку.','复制下方开通说明，单独发给这位客户。说明里已包含唛头和激活链接。')+
      txt('Срок действия ссылки — 7 дней. Если в карточке есть телефон, он должен совпадать. После активации повторная проверка не нужна.',
      '请仅发送给该客户。链接 7 天内有效，已预留电话时，客户必须填写同一号码。激活后无需再次审核。');
    return block(general?titles().invite:t('Код клиента · ','客户唛头 · ')+(client(arg)?.code||arg),
      '<div class="fw-invite"><div class="fw-qr">'+window.CargoCodes.invite(url)+'</div><div>'+msg+'<label>'+e(t('Ссылка','链接'))+'<input readonly value="'+e(url)+'" data-fw-url></label><div class="fw-actions">'+
      action('copy-ru',t('Инструкция на русском','复制俄语说明'))+button('copy-zh',t('Инструкция на китайском','复制中文说明'))+button('copy',t('Только ссылка','仅复制链接'))+'</div></div></div>'+
      (general?'<div class="fw-actions">'+button('review',t('Проверить заявки','去审核申请'))+button('rotate',t('Заменить ссылку','重置注册链接'))+'</div>':
      '<div class="fw-actions">'+button('register',titles().register,arg)+button('parcels',t('Открыть склад','查看客户单号'),arg)+button('label',titles().label,arg)+button('clients',titles().clients)+'</div>'));
  }
  const markPrefix=()=>ctx.agentCode+'-';
  const suffixLimit=()=>24-markPrefix().length;
  function scopedMark(value){
    const prefix=markPrefix();
    const normalized=String(value??'').normalize('NFKC').trim();
    if(!/^[A-Za-z0-9-]*$/.test(normalized))throw Error('AGENT_BAD_CODE');
    const raw=normalized.toUpperCase();
    if(!raw)return '';
    const suffix=raw.startsWith(prefix.toUpperCase())?raw.slice(prefix.length):raw;
    if(!/^[A-Z0-9]+$/.test(suffix)||/^0+$/.test(suffix)||suffix.length>suffixLimit())throw Error('AGENT_BAD_CODE');
    return prefix+(/^[0-9]+$/.test(suffix)?suffix.padStart(3,'0'):suffix);
  }
  const autoHint=()=>t('Пусто — номер назначится автоматически','留空自动分配编号');
  function markField(){
    const prefix=markPrefix();
    return '<label class="fw-mark"><span>'+e(t('Код клиента','客户唛头'))+'</span>'+
      '<span class="fw-composite"><span class="fw-prefix" title="'+e(t('Префикс экспедитора','货代固定前缀'))+'">'+
      '<svg aria-hidden="true" width="14" height="16" viewBox="0 0 14 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1.5" y="6.5" width="11" height="8" rx="2"/><path d="M4 6.5V4a3 3 0 0 1 6 0v2.5M7 9v3"/></svg>'+
      '<b dir="ltr" data-fw-prefix>'+e(prefix)+'</b></span>'+
      '<input type="text" name="code" inputmode="text" autocapitalize="characters" dir="ltr" autocomplete="off" spellcheck="false" aria-label="'+e(t('Код после ','客户后缀，前缀为 ')+prefix)+'" placeholder="'+e(t('Например, SA0001','例如 SA0001'))+'"></span>'+
      '<small data-fw-mark aria-live="polite">'+e(autoHint())+'</small></label>';
  }
  function previewMark(input){
    const hint=input.closest('.fw-mark').querySelector('[data-fw-mark]');
    let mark;
    try{
      mark=scopedMark(input.value);
      const raw=input.value.normalize('NFKC').trim().toUpperCase();
      if(mark&&raw.startsWith(markPrefix().toUpperCase()))input.value=raw.slice(markPrefix().length);
      else if(mark&&input.value!==raw){const pos=input.selectionStart;input.value=raw;if(pos!=null)input.setSelectionRange(pos,pos)}
      hint.textContent=mark?t('Полный код · ','完整唛头 · ')+mark:autoHint();
      input.setCustomValidity('');
      input.removeAttribute('aria-invalid');
      hint.className=mark?'fw-mark-ok':'';
    }catch{
      const issue=t('Только латинские буквы и цифры, до ','前缀已固定。后缀限 ')+suffixLimit()+t(' знаков. Пример: SA0001.',' 位英文字母或数字，例如 SA0001。');
      hint.textContent=issue;
      hint.className='fw-mark-error';
      input.setCustomValidity(issue);
      input.setAttribute('aria-invalid','true');
    }
    return mark;
  }
  function clientFields(c=null,approval=false){
    const mode=!!c&&!approval;
    return (!mode?markField():'')+
      (!approval?field(t('Имя или компания','客户名称'),'name',c?.name,'maxlength="80"'):'')+
      field(t('Псевдоним (не для входа)','客户别名（仅作备注）'),'alias',c?.alias,'maxlength="32" placeholder="'+e(t('Необязательно','选填'))+'"')+
      (!approval&&(!mode||c.status==='draft')?field(phoneLabel(),'contact',c?.contact,'type="tel" maxlength="24" placeholder="+7…"'):'');
  }
  function editClient(){
    if(view==='create'){
      const example=markPrefix()+'001';
      return block(titles().create,
        txt('Можно сразу создать код, например '+example+'. Отправьте клиенту личную ссылку. Он сам задаст пароль, повторное одобрение не нужно.','直接点下方按钮即可自动分配唛头，例如 '+example+'。把专属链接发给客户，由客户设置密码，无需你再次审核。')+
        form('create',field(t('Имя клиента (необязательно)','客户名称（选填）'),'name','','maxlength="80" autocomplete="off"')+
          '<details class="fw-fold fw-options"><summary>'+e(t('Свой код, телефон и псевдоним (необязательно)','自定义唛头、电话和别名（选填）'))+'</summary>'+
          markField()+field(phoneLabel(),'contact','','type="tel" maxlength="24" autocomplete="off" placeholder="+7…"')+
          caption(t('Если указать телефон, клиенту понадобится тот же номер при активации.','填写后，客户激活时必须使用同一号码。'))+
          field(t('Псевдоним','客户别名'),'alias','','maxlength="32"')+'</details>',
          t('Создать код и ссылку','生成唛头和专属链接'))+
        caption(t('Если у клиента уже есть код, найдите его в разделе «Клиенты».','客户已有唛头时，请先到「我的客户」搜索，避免重复开户。')),button('clients',titles().clients));
    }
    const c=client(arg);
    if(!c)return empty();
    return block(customerName(c.id),
      txt('Для входа и приёмки нужен полный код с префиксом. Псевдоним видите только вы и ваш клиент.','登录和入库请使用完整唛头。自定义别名用于识别客户，不替代正式唛头。')+
      (c.status==='draft'?txt('Если изменить телефон, прежняя ссылка перестанет действовать.','修改预留电话后，原激活链接失效，请重新生成。'):caption(c.contact||'—'))+
      form('edit','<div class="fw-grid">'+clientFields(c)+'</div>',t('Сохранить','保存修改'),c.id)+
      '<div class="fw-actions">'+button('label',titles().label,c.id)+
        (c.status==='draft'?button('activate',t('Новая ссылка активации','重新生成激活链接'),c.id):'')+
        button(c.status==='inactive'?'enable':'disable',c.status==='inactive'?t('Включить','启用'):t('Отключить','停用'),c.id,c.status==='inactive'?'':'fw-danger')+'</div>',button('clients',titles().clients));
  }
  function search(placeholder,extra=''){
    return '<div class="fw-search"><input type="search" data-fw-filter maxlength="120" aria-label="'+e(placeholder)+'" placeholder="'+e(placeholder)+'" value="'+e(filter)+'">'+extra+'</div>';
  }
  function match(...values){return !filter||values.join(' ').toLowerCase().includes(filter.trim().toLowerCase())}
  function clientList(){
    const list=clients().filter(c=>match(c.name,c.alias,c.code,c.contact));
    return block(titles().clients+' · '+list.length,search(t('Код, псевдоним, телефон или имя','搜索唛头、别名、电话或名称'))+
      (list.map(c=>{
        const m=work?.summary?.byClient?.[c.id]||{};
        const info=work?.summary?.byClient?[t('Всего ','全部 ')+(m.total||0),t('До приёмки ','待入库 ')+(m.awaiting||0),t('Можно отправить ','可发货 ')+(m.ready||0)]:[];
        const counts=info.length?info:[t('На складе ','在库 ')+(work?.summary?.stored?.[c.id]??0)];
        return line(customerName(c.id),[c.contact,...counts].filter(Boolean).join(' · '),status(c.status)+
          button('parcels',t('Все номера','查看单号'),c.id)+
          (m.ready?action('ready',t('Выбрать для отправки','选货发货')+' · '+m.ready,c.id):'')+
          (c.status==='draft'?button('activate',t('Новая ссылка','重新生成激活链接'),c.id):'')+
          button('edit',t('Изменить','编辑'),c.id)+button('label',t('Этикетка','标签'),c.id));
      }).join('')||empty(t('Клиенты не найдены.','没有找到客户。'))),
      '<div class="fw-actions">'+action('create',titles().create)+button('invite',titles().invite)+button('file',t('Импорт','导入'))+button('reload',t('Обновить','刷新'))+'</div>');
  }
  function review(){
    return block(titles().review+' · '+applications().length,
      txt(t('Префикс закреплён за вами: ','固定使用你的货代前缀 ')+markPrefix()+t(' Введите свой код, например SA0001. Для привязки существующего профиля сверьте личность и телефон клиента.','，填写客户代码即可，例如 SA0001。绑定已有档案前，请核实客户身份和预留电话。'))+
      (applications().map(a=>{
        const same=clients().find(c=>c.status==='draft'&&c.contact&&c.contact===a.contact);
        return '<details class="fw-fold" '+(String(a.id)===arg||applications().length===1?'open':'')+'><summary>'+e([a.name,a.contact,fmtDate(a.created_at)].filter(Boolean).join(' · '))+'</summary>'+
          (same?'<p>'+e(t('Найдена карточка с этим телефоном: ','该电话已有待激活档案 ')+same.code+t(' · Введите номер ','，核实后填写后缀 ')+same.code.slice(markPrefix().length))+'</p>':'')+
          form('approve','<div class="fw-grid">'+clientFields(null,true)+'</div>',t('Одобрить и назначить код','审核通过并分配唛头'),a.id)+button('reject',t('Отклонить','拒绝申请'),a.id,'fw-danger')+'</details>';
      }).join('')||empty(t('Новых заявок пока нет.','暂无待审核申请。'))),action('invite',t('Пригласить клиента','邀请客户')));
  }
  function printLabel(){
    const c=client(arg);if(!c)return empty();
    return block(titles().label,'<div class="fw-label fw-print"><strong>'+e(ctx.brand||ctx.agentCode)+'</strong>'+window.CargoCodes.barcode(c.code)+'<div class="fw-markqr">'+window.CargoCodes.invite('LHFX1-'+c.code)+'</div><h2>'+e(c.code)+'</h2>'+
      (c.alias?caption(c.alias):'')+caption(t('Сканируйте код перед дополнительными посылками. Для сброса отсканируйте основной код ','先扫此唛头，再扫该客户的额外包裹。扫主唛头恢复待认领模式 ')+ctx.agentCode)+'</div><div class="fw-actions">'+action('print',t('Печать','打印标签'))+button('clients',titles().clients)+'</div>');
  }
  function parseCsv(s){
    const sep=s.split(/\r?\n/,1)[0].includes('\t')?'\t':s.split(/\r?\n/,1)[0].includes(';')?';':',';
    let rows=[],row=[],v='',quoted=false;
    for(let i=0;i<=s.length;i++){
      const c=s[i]??'\n';
      if(c==='"'){if(quoted&&s[i+1]==='"'){v+='"';i++}else quoted=!quoted}
      else if(!quoted&&(c===sep||c==='\n')){
        row.push(v.trim());v='';
        if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[];}
      }else v+=c;
      if(rows.length>101)throw Error('AGENT_TOO_MANY');
    }
    if(quoted)throw Error('FORMAT');
    return rows;
  }
  function filePane(){
    return block(titles().file,txt('Первый лист XLSX или CSV UTF-8, до 100 строк. Столбцы: код, имя, псевдоним, телефон. Для номера используйте текстовый формат.','支持首个工作表 XLSX 或 UTF-8 CSV，每次最多 100 条。列顺序为唛头、名称、别名、电话。电话请设为文本格式。')+
      txt(t('Префикс: ','固定前缀 ')+markPrefix()+t(' В первой колонке укажите номер или полный код с этим префиксом. Оставьте пустой для автоматического назначения.','。首列可填数字后缀或包含此前缀的完整唛头，留空自动分配。'))+
      txt('Сначала проверьте список. После импорта откройте «Клиенты» и выдайте каждому клиенту его личную ссылку.','先核对预览，再导入。导入后可在「我的客户」逐个生成激活链接。')+
      button('sample',t('Скачать шаблон','下载模板'))+'<label>'+e(t('Выбрать файл','选择文件'))+'<input type="file" data-fw-file accept=".xlsx,.csv,.tsv"></label>'+
      (importRows.length?form('import','<div class="fw-preview">'+importRows.map(r=>line(r.code||markPrefix()+t('… (авто)','…（自动分配）'),[r.name,r.alias,r.contact].filter(Boolean).join(' · '))).join('')+'</div>',
        t('Импортировать: ','确认导入 ')+importRows.length):''));
  }
  async function parseFile(file){
    if(!file||file.size>2500000)throw Error('FORMAT');
    const rows=/\.xlsx$/i.test(file.name)?window.CargoCodes.xlsx(await file.arrayBuffer()):parseCsv((await file.text()).replace(/^\uFEFF/,''));
    if(/^(код|код клиента|客户唛头|唛头|code)$/i.test(rows[0]?.[0]))rows.shift();
    if(!rows.length)throw Error('FORMAT');
    if(rows.length>100)throw Error('AGENT_TOO_MANY');
    const seen=new Set();
    return rows.map(([code='',name='',alias='',contact='',...extra])=>{
      if(extra.some(Boolean)||name.length>80||alias.length>32||contact.length>24)throw Error('FORMAT');
      if(code){
        code=scopedMark(code);
        const raw=code.slice(markPrefix().length);
        if(seen.has(raw))throw Error('AGENT_CONFLICT');
        seen.add(raw);
      }
      return {code,name,alias,contact:contact.replace(/^'(?=\+)/,'')};
    });
  }
  function parcels(){
    const list=packages();
    const menu='<select data-fw-client aria-label="'+e(t('Клиент','客户'))+'">'+opt('',t('Все клиенты','全部客户'),clientFilter)+opt('own',t('Мои посылки для привязки','可分配的本户货物'),clientFilter)+clients().map(c=>opt(c.id,customerName(c.id),clientFilter)).join('')+'</select>';
    const assignTo='<div class="fw-grid">'+select(t('Получатель','分配给客户'),'customerId',listOpt(''),'required')+'</div>';
    const tools='<div class="fw-select-tools"><b>'+e(t('Выбрано ','已选 '))+selected.size+'/100</b>'+(list.some(ready)?button('select',t('Выбрать доступные на странице','选择本页可发货件')):'')+(selected.size?button('clear',t('Сбросить','清空')):'')+'</div>';
    const ps=selectedParcels();
    const groups=[...new Set(ps.map(responsible))].map(code=>code+' × '+ps.filter(p=>responsible(p)===code).length);
    return block(titles().parcels+' · '+(work?.paging?.total??list.length),search(t('Трек-номер, товар, код','搜索单号、货物或唛头'),menu+statusOptions(stateFilter,'data-fw-status'))+
      txt('Номера появляются после регистрации. Отправить посылку можно после приёмки. Выбор сохраняется на других страницах и при смене клиента.','客户添加单号后会显示在这里。仓库签收后即可勾选。翻页或切换客户会保留已选单号，可合为一票。')+pageControls()+
      tools+(selected.size?'<div class="fw-pick fw-send"><strong>'+e(groups.join(' · '))+'</strong>'+
        '<details class="fw-fold"><summary>'+e(t('Проверить выбранные номера','核对全部已选单号'))+'</summary><div class="fw-lines">'+ps.map(p=>line(p.tracking_number,responsible(p)+(ready(p)?'':t(' · Проверьте статус или владельца',' · 请核对状态或归属')),button('unpick',t('Убрать','移除'),p.id),'',p)).join('')+'</div></details>'+
        form('direct',field(t('Комментарий (необязательно)','发货备注（选填）'),'note','','maxlength="500"'),t('Подать заявку','提交发货申请')+' · '+selected.size)+
        (ps.every(canAssign)?'<details class="fw-fold"><summary>'+e(t('Привязать к клиенту вместо отправки','将主唛头货物分配给客户'))+'</summary>'+form('assign',assignTo,t('Передать выбранные посылки','分配所选包裹'))+'</details>':'')+'</div>':'')+
      (list.map(p=>'<article class="fw-item"><div class="qc-fw-id"><label><input type="checkbox" data-fw-pick="'+Number(p.id)+'" '+(selected.has(+p.id)?'checked':'')+(ready(p)||selected.has(+p.id)?'':' disabled')+'><span><b>'+e(p.tracking_number)+'</b>'+
        caption([responsible(p),p.description,p.weight_kg!=null?weight(p.weight_kg):'',p.received_at?fmtDate(p.received_at):''].filter(Boolean).join(' · '))+'</span></label>'+(window.parcelCheck?.badge(p)||'')+'</div>'+
        '<div class="fw-actions">'+freightStatus(p)+(ready(p)?'<span class="fw-status fw-good">'+e(t('Можно отправить','可发货'))+'</span>':(!p.received_at&&['submitted','in_transit','arrived'].includes(p.status)?caption(t('До приёмки','待入库')):''))+(window.parcelCheck?.actions?.(p,child()||own(p),!!work?.offline)||'')+(p.photo_count?caption(t('Фото · ','照片 · ')+p.photo_count):'')+
        (own(p)?button('detail',t('Детали','详情'),p.id):Number(p.photo_count)>0&&!p.inspection_photo_id?button('detail',t('Фото посылки','货件照片'),p.id):'')+'</div></article>').join('')||empty())+
      pageControls()+(selected.size?'<div class="fw-review-pick">'+action('reviewPick',t('Перейти к заявке','核对并申请发货')+' · '+selected.size)+'</div>':''),
      '<div class="fw-actions">'+button('reload',t('Обновить','刷新'))+action('register',titles().register,Number(clientFilter)||'')+'</div>');
  }
  function register(){
    return block(titles().register,form('register',select(t('Клиент','客户'),'customerId',listOpt(arg),'required')+
      '<label>'+e(t('По одному трек-номеру на строку, до 100','每行一个单号，最多 100 条'))+'<textarea name="tracking" required rows="8" maxlength="8100"></textarea></label>',t('Добавить номера','确认添加'),arg));
  }

function claims(){
    const rows=work?.extras||[],total=work?.paging?.section==='claims'?work.paging.total:0;
    const lead=txt('Сверьте трек-номера и укажите владельца. Номер партии и время сканирования не изменятся.','请核对单号并分配给客户，原货号和扫码时间保持不变。');
    let last=0;
    const choices=rows.map(p=>{
      const header=last===p.shipment_id?'':'<h4>'+e(p.ticket_number)+'</h4>';last=p.shipment_id;
      return header+'<label class="fw-extra-row"><input data-extra-pick type="checkbox" value="'+Number(p.id)+'"><span><strong>'+e(p.tracking_number)+'</strong>'+(window.parcelCheck?.badge(p,false)||'')+caption(fmtDate(p.scanned_at)+(p.weight_kg!=null?' · '+weight(p.weight_kg):''))+'</span></label>';
    }).join('');
    const controls='<div class="fw-head">'+button('extraAll',t('Вся страница','全选本页'))+'<strong data-extra-total aria-live="polite">'+e(t('Выбрано ','已选 '))+'0 / '+rows.length+'</strong></div>';
    const dest=select(t('Получатель','分配给'),'customerId',listOpt('')+opt(host.user.id,ctx.agentCode+t(' · Оставить себе',' · 留在主唛头'),''),'required');
    return block(titles().claims+' · '+total,lead+search(t('Номер партии или трек-номер','搜索货号或快递单号'),filter?button('claims',t('Все партии','全部货号')):'')+pageControls()+
      (rows.length?form('extras',controls+'<div class="fw-extra-rows">'+choices+'</div>'+dest,t('Распределить','确认分配')):empty(filter?t('Ничего не найдено.','没有找到匹配的单号。'):t('Все отсканированные посылки распределены.','所有已扫码快件均已分配。')))+pageControls());
  }
  function extraTotal(){
    const all=root.querySelectorAll('[data-extra-pick]'),p=root.querySelector('[data-extra-total]');
    if(p)p.textContent=t('Выбрано ','已选 ')+Array.from(all).filter(el=>el.checked).length+' / '+all.length;
  }
  function contents(items,ticket){
    return '<div class="fw-lines">'+items.map(p=>line(p.tracking_number,[p.extra_decision==="pending"?titles().claims:p.customer_code,weight(p.weight_kg),p.scanned_at?fmtDate(p.scanned_at):''].filter(Boolean).join(' · '),freightStatus(p,ticket),'',p)).join('')+'</div>';
  }
  function requestList(){
    const chosen=markedRequests();
    const note=field(t('Комментарий для склада','给仓库的备注'),'note','','maxlength="500"');
    const decision=chosen.length?'<section class="fw-pick"><strong>'+e(t('Заявок: ','已选申请 '))+chosen.length+' · '+e(t('Посылок: ','货件 '))+chosen.reduce((n,r)=>n+r.items.length,0)+'</strong>'+
      txt('Все выбранные заявки поступят на склад одной партией.','所选申请将合并成一票提交给仓库。')+form('dispatch',note,chosen.length>1?t('Объединить и отправить на склад','合并审批并提交仓库'):t('Одобрить и отправить на склад','通过并提交仓库'))+
      button('clearRequests',t('Сбросить выбор','清空选择'))+button('decline',t('Отклонить выбранные','拒绝所选申请'),'','fw-danger')+'</section>':'';
    const list=[...requests()].sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending'));
    return block(titles().requests+' · '+(work?.paging?.total??list.length),agent()?txt('Отметьте одну или несколько заявок для проверки. Нажмите на заявку, чтобы сверить номера.','勾选一份或多份申请后统一审核。点开申请可核对单号。')+decision+pageControls():
      txt('Экспедитор проверяет заявку перед передачей на склад. До одобрения её можно отозвать.','货代审核通过后转交仓库。审核前可撤回申请。')+
      (list.map(r=>'<div class="fw-request">'+(agent()&&r.status==='pending'?'<input type="checkbox" data-fw-req="'+Number(r.id)+'" aria-label="'+e(t('Выбрать заявку ','选择申请 ')+r.id)+'" '+(chosenRequests.has(+r.id)?'checked':'')+'>':'')+
        '<details class="fw-fold"><summary>'+status(r.status)+' '+e(r.customer_code)+' · '+fmtDate(r.created_at)+' · '+e(t('Посылок: ','件数 '))+Number(r.items.length)+'</summary>'+
        (r.note?'<p>'+e(r.note)+'</p>':'')+contents(r.items)+
        (r.shipment_id?button('tickets',ticket(r),r.shipment_id):'')+
        (child()&&r.status==='pending'?button('withdraw',t('Отозвать заявку','撤回申请'),r.id,'fw-danger'):'')+'</details></div>').join('')||empty())+pageControls());
  }
  const billFor=(s,c)=>bills().find(b=>+b.shipment_id===+s&&+b.customer_id===+c);
  function ticketList(){
    const list=shipments();
    return block(titles().tickets+' · '+(work?.paging?.total??list.length),search(t('Номер партии, код или трек-номер','搜索货号、唛头或快递单号'))+
      (arg?button('tickets',t('Все партии','全部货号')):'')+pageControls()+
      (list.map(s=>{
        const ids=[...new Set(s.items.map(p=>+p.customer_id))].filter(id=>client(id));
        const left=s.items.filter(p=>p.extra_decision==='pending').length;
        const manage=agent()&&left?action('claims',titles().claims+' · '+left,s.ticket_number):'';
        const actions=agent()&&s.ticket_number&&s.status!=='cancelled'?ids.map(id=>button('bill',(billFor(s.id,id)?t('Изменить счёт ','编辑账单 '):t('Учёт · ','内部记账  '))+client(id).code,s.id+'-'+id)).join(''):'';
        return '<details class="fw-fold" '+(String(s.id)===arg?'open':'')+'><summary>'+freightStatus(s)+' '+e(ticket(s))+' · '+fmtDate(s.created_at)+' · '+e(t('Отсканировано ','已扫出库 '))+s.items.filter(p=>p.scanned_at).length+'/'+s.items.length+'</summary>'+
          contents(s.items,s)+'<div class="fw-actions">'+manage+actions+button('exportTicket',t('Скачать список','下载清单'),s.id)+'</div></details>';
      }).join('')||empty())+pageControls());
  }
  function billForm(){
    const [s,c]=arg.split('-').map(Number), customer=client(c), sh=findTicket(s);
    if(!customer||!sh)return empty();
    const old=billFor(s,c);
    const pieces=sh.items.filter(p=>+p.customer_id===c);
    const totalWeight=pieces.every(p=>p.weight_kg!=null)?+pieces.reduce((n,p)=>n+Number(p.weight_kg),0).toFixed(3):null;
    const usd=t('USD → CNY','美元 → 人民币')+' '+(ctx.usd_cny||'—'),rub=t('CNY → RUB','人民币 → 卢布')+' '+(ctx.cny_rub||'—');
    const number='type="number" step="0.01" min="0" max="999999999.99" required';
    return block(titles().bill+' · '+customer.code,
      '<h4>'+e(ticket(sh))+' · '+e(t('Посылок: ','件数 '))+pieces.length+' · '+weight(totalWeight)+'</h4>'+
      txt('Это внутренний учёт. Клиенту ничего не отправляется.','此账单仅供内部记账，不会发给下游客户。')+
      form('bill','<input type="hidden" name="previousId" value="'+Number(old?.id||0)+'">'+
      '<div class="fw-grid">'+select(t('Валюта счёта','账单币种'),'currency',currency.map(k=>opt(k,k,old?.currency||'USD')).join(''))+
      field(t('Себестоимость этой части','该客户分摊成本'),'cost',old?.cost??'',number)+'</div>'+
      '<details class="fw-fold"><summary>'+e(t('Рассчитать сумму по наценке','根据加价和附加费计算应收'))+'</summary><div class="fw-grid">'+
      field(t('Наценка, %','加价比例（%）'),'rate','0','type="number" min="0" step="0.01"')+
      field(t('Упаковка','包装费'),'packing','0','type="number" min="0" step="0.01"')+
      field(t('Страховка','保险费'),'insurance','0','type="number" min="0" step="0.01"')+
      field(t('Другие услуги','其他附加费'),'other','0','type="number" min="0" step="0.01"')+
      '</div>'+button('calculate',t('Подставить сумму','填入应收金额'))+'</details><div class="fw-grid">'+
      field(t('Итого клиенту','应收总额'),'amount',old?.amount??'',number)+field(t('Оплачено','已收金额'),'paid',old?.paid??0,number)+
      '</div>'+field(t('Комментарий для печати','打印备注'),'note',old?.note||'','maxlength="500"')+
      '<output class="fw-totals"></output>'+caption(usd+' · '+rub)+
      txt('При сохранении применятся текущие курсы компании. Проверьте оплату, особенно при смене валюты.','保存时使用当前公司汇率。变更币种后，请重新核对成本、应收和已收。'),
      old?t('Обновить счёт клиента','更新客户账单'):t('Сохранить счёт','保存内部账单'),arg),button('tickets',titles().tickets,s));
  }
  function updatePrice(f){
    const b=f.elements;
    const gross=Number(b.amount.value), cur=b.currency.value, paid=Number(b.paid.value);
    const cents=n=>Math.round(Number(n)*100);
    f.querySelector('output').textContent=t('К оплате ','待收 ')+money((cents(gross)-cents(paid))/100,cur)+' · '+t('Валовая прибыль ','毛利 ')+money((cents(gross)-cents(b.cost.value))/100,cur);
  }
  const due=b=>(Math.round(b.amount*100)-Math.round(b.paid*100))/100;
  function equivalents(b){
    const u=Number(b.usd_cny),r=Number(b.cny_rub);
    const cny=b.currency==='USD'?u?due(b)*u:null:b.currency==='RUB'?r?due(b)/r:null:due(b);
    if(cny==null||due(b)<=0)return '';
    const other={CNY:cny,USD:u?cny/u:null,RUB:r?cny*r:null};
    const lines=currency.filter(c=>c!==b.currency&&other[c]!=null).map(c=>money(other[c],c));
    return lines.length?caption(t('Эквивалент остатка: ','待付折算 ')+lines.join(' · ')):'';
  }
  const monthOf=b=>String(b.created_at||'').slice(0,7);
  const visibleBills=()=>bills().filter(b=>(!month||monthOf(b)===month)&&(!clientFilter||clientFilter===String(b.customer_id)));
  function finance(){
    const list=visibleBills();
    const filters='<div class="fw-grid">'+select(t('Месяц счёта (UTC)','出账月份（UTC）'),'period',opt('',t('Все месяцы','全部月份'),month)+[...new Set(bills().map(monthOf))].map(k=>opt(k,k,month)).join(''),'data-fw-period')+
      (agent()?select(t('Клиент','客户'),'billClient',opt('',t('Все клиенты','全部客户'),clientFilter)+clients().map(c=>opt(c.id,customerName(c.id),clientFilter)).join(''),'data-fw-client'):'')+'</div>';
    const summary=currency.map(c=>{
      const rows=list.filter(b=>b.currency===c);if(!rows.length)return '';
      const total=key=>rows.reduce((n,b)=>n+Math.round(Number(b[key]||0)*100),0)/100;
      return '<div class="fw-totals">'+e(t('Всего ','合计 '))+money(total('amount'),c)+' · '+e(t('Оплачено ','已付 '))+money(total('paid'),c)+' · '+
        e(t('Остаток ','待付 '))+money(total('amount')-total('paid'),c)+(agent()?' · '+e(t('Прибыль ','毛利 '))+money(total('amount')-total('cost'),c):'')+'</div>';
    }).join('');
    const listHtml=list.map(b=>{
      const sh={id:b.shipment_id,ticket_number:b.ticket_number};
      return '<article class="fw-invoice"><div class="fw-head"><strong>'+e(ticket(sh))+' · '+e(b.customer_code)+'</strong><small>'+fmtDate(b.created_at)+'</small></div>'+
        '<p>'+e(t('Итого ','应付 '))+money(b.amount,b.currency)+' · '+e(t('Оплачено ','已付 '))+money(b.paid,b.currency)+'</p><strong>'+e(t('К оплате ','待付 '))+money(due(b),b.currency)+'</strong>'+equivalents(b)+
        (agent()?caption(t('Себестоимость ','成本 ')+money(b.cost,b.currency)+' · '+t('Прибыль ','毛利 ')+money(b.amount-b.cost,b.currency)):'')+
        (b.note?'<p>'+e(b.note)+'</p>':'')+'<div class="fw-actions">'+(sh?button('tickets',titles().tickets,sh.id):'')+
        (agent()&&sh?button('bill',t('Изменить счёт','更新账单'),b.shipment_id+'-'+b.customer_id):'')+button('printBill',t('Печать счёта','打印账单'),b.id)+'</div></article>';
    }).join('');
    return block(titles().finance,filters+(agent()?txt('Чтобы выставить счёт, откройте партию с присвоенным номером и выберите клиента.','开新账单时，请在「货号记录」中打开已分配货号的批次，再选择对应客户。'):
      '<p>'+e(t('Для оплаты свяжитесь с экспедитором. ','付款请联系货代。 ')+(ctx.contact||ctx.brand||ctx.agentCode))+'</p>')+summary+
      (listHtml||empty()),'<div class="fw-actions">'+(agent()?button('tickets',titles().tickets):'')+(list.length?button('exportBills',t('Скачать сверку','导出对账单')):'')+'</div>');
  }
  function settings(){
    return block(titles().settings,form('settings',
      field(t('Название для клиентов','客户可见公司名'),'brand',ctx.brand,'maxlength="80"')+field(t('Контакт для клиентов и оплаты','客服与收款联系方式'),'contact',ctx.contact,'maxlength="120"')+
      '<label>'+e(t('Логотип (PNG, JPEG, WebP)','公司标志（PNG、JPEG、WebP）'))+'<input type="file" data-fw-logo accept="image/png,image/jpeg,image/webp"></label>'+
      '<div class="fw-actions"><img id="fwLogo" width="56" alt="" '+(validLogo(brandLogo)?'src="'+e(brandLogo)+'"':'hidden')+'>'+button('clearLogo',t('Убрать логотип','移除标志'))+'</div>'+
      '<div class="fw-grid">'+field('1 USD → CNY','usd_cny',ctx.usd_cny,'type="number" min="0.000001" max="1000000" step="any"')+
      field('1 CNY → RUB','cny_rub',ctx.cny_rub,'type="number" min="0.000001" max="1000000" step="any"')+'</div>'+
      txt('Укажите свои курсы для пересчёта счетов. Если оставить поле пустым, пересчёта по этому курсу не будет.','请输入自己的账单换算汇率。留空时不进行对应换算。'),t('Сохранить настройки','保存设置')));
  }
  function logs(){
    const labels={
      'extra.label':t('Сканирование маркировки','扫码指定客户'),'extra.pending':t('К распределению','出库待认领'),'extra.match':t('Совпадение трек-номера','补填自动匹配'),'extra.agent':t('Назначен клиент','出库后分配'),'extra.self':t('Оставлено себе','保留主唛头'),
      'agent.enable':t('Доступ открыт','启用货代'),'agent.disable':t('Доступ закрыт','停用货代'),'agent.settings':t('Настройки обновлены','更新设置'),
      'agent.invite':t('Ссылка заменена','更新注册链接'),'client.create':t('Создан клиент','建档'),'client.activateLink':t('Новая ссылка активации','更新激活链接'),
      'client.activate':t('Клиент активирован','激活账号'),'client.edit':t('Изменена карточка','修改客户资料'),'client.disable':t('Клиент отключён','停用客户'),
      'client.enable':t('Клиент включён','启用客户'),'client.import':t('Импорт клиентов','导入客户'),'join.apply':t('Заявка клиента','提交开户申请'),
      'join.reject':t('Регистрация отклонена','拒绝注册'),'join.approve':t('Регистрация одобрена','注册审核通过'),
      request:t('Создана заявка на отправку','提交发货申请'),approve:t('Отправка одобрена','批准发货'),decline:t('Заявка отклонена','拒绝发货'),
      withdraw:t('Заявка отозвана','撤回申请'),photos:t('Доступ к фото','设置照片可见性'),assign:t('Передача посылок','分配包裹'),
      submit:t('Добавлены трек-номера','代客录入单号'),bill:t('Счёт обновлён','更新账单')
    };
    return block(titles().logs,(ctx.logs||[]).map(r=>{
      let desc=String(r.detail||'');
      if(desc.startsWith('{'))try{
        const x=JSON.parse(desc);
        desc=[client(x.child)?.code,x.ticket,x.shipment?ticket(findTicket(x.shipment)):'',x.count,
          Array.isArray(x.ids)?x.ids.map(id=>['assign','photos','request'].includes(r.action)?packages().find(p=>+p.id===+id)?.tracking_number||'#'+id:'#'+id).join(', '):'',
          typeof x.visible==='boolean'?(x.visible?t('Открыто','公开'):t('Скрыто','隐藏')):''].filter(Boolean).join(' · ');
      }catch{desc=''}
      return line(labels[r.action]||t('Изменение','已修改'),[fmtDate(r.created_at),client(r.actor_id)?.code||t('Компания','公司'),desc].filter(Boolean).join(' · '));
    }).join('')||empty());
  }


function childArchive(){
    const body=shipments().map(s=>'<details class="fw-fold"><summary>'+freightStatus(s.status?s:{...s,status:'dispatched'})+' '+e(s.ticket_number||'#'+s.id)+' · '+fmtDate(s.dispatched_at)+' · '+
      e(t('Состав отправки','发货明细'))+' ('+s.items.length+')</summary>'+s.items.map(p=>
      line(p.tracking_number,fmtDate(p.scanned_at),Number(p.photo_count)>0?button('qcDetail',t('Фото посылки','货件照片'),p.id):'')).join('')+'</details>').join('');
    return '<div id="fwNotice" role="status"></div>'+block(t('История отправок','发货记录'),
      search(t('Номер партии или трек-номер','搜索货号或单号'))+pageControls()+(body||empty(work?.paging?t('Нет отправок.','暂无发货记录。'):t('Загрузка…','正在加载…')))+pageControls(),
      button('simple',t('Мои посылки','我的包裹')));
  }
function simple(){
    const list=work?.offline?packages().filter(p=>match(p.tracking_number)&&(!clientFilter||clientFilter===p.status)):packages();
    const selectBox=statusOptions(clientFilter,'data-fw-client');
    const priv=(work?.offline?'':button('archive',t('История отправок','发货记录')))+button('security',t('Безопасность','账户安全'))+button('exit',t('Выйти','退出登录'));
    const banner='<div class="fw-intro fw-simple"><div class="fw-head"><div><strong>'+e(host.user.customerCode)+'</strong>'+
      (ctx.contact?'<p>'+e(ctx.contact)+'</p>':'')+'</div><div class="fw-actions">'+priv+'</div></div>'+
      (work?.offline?txt('Без сети. Показаны сохранённые посылки.','当前离线，只显示本机已同步的包裹。'):
        txt('Экспедитор увидит добавленные номера и оформит отправку после приёмки на складе.','添加后，货代可以在管理仓看到你的单号。仓库签收后，由货代选择单号申请发货。')+
        form('childAdd','<label>'+e(t('Трек-номера','快递单号'))+'<textarea rows="3" name="tracking" required maxlength="9000" placeholder="'+e(t('По одному номеру в строке, до 100 за раз','每行一个快递单号，最多 100 个'))+'">'+e(draft)+'</textarea></label>',
          t('Добавить номера','添加单号')))+'</div>';
    const body=work?search(t('Поиск по номеру','搜索快递单号'),selectBox)+pageControls()+
      (list.map(p=>line(p.tracking_number,[
          p.received_at?t('Принято ','入库 ')+fmtDate(p.received_at):'',
          p.ticket_number?t('Партия ','货号 ')+p.ticket_number:'',p.dispatched_at?t('Скан на отправку ','出库扫码 ')+fmtDate(p.dispatched_at):''
        ].filter(Boolean).join(' · ')||t('Ожидает приёмки','等待仓库签收'),freightStatus(p)+(window.parcelCheck?.actions?.(p,child()||own(p),!!work?.offline)||'')+(Number(p.photo_count)>0&&!p.inspection_photo_id&&!work.offline?button('qcDetail',t('Фото посылки','货件照片'),p.id):''),'',p)).join('')||
          empty(filter||clientFilter?t('Совпадений нет.','没有匹配的单号。'):t('Добавьте трек-номер выше, чтобы следить за посылкой.','在上方填写单号，随后可在此查看状态。')))+
      pageControls():
        empty(t('Загрузка статусов…','正在读取包裹状态…'));
    return '<div id="fwNotice" role="status" hidden></div>'+banner+
      block(t('Статус посылок','货物状态')+' · '+(work?.paging?.total??list.length),body,button('reload',t('Обновить','刷新')));
  }
  let draft='';
  const ready=p=>p.ready==null?p.received_at&&['received','inspection'].includes(p.status)&&!queued(p.id):!!p.ready;

const pages={home,claims,clients:clientList,review,edit:editClient,create:editClient,invite:invitation,access:invitation,file:filePane,label:printLabel,
    parcels,register,requests:requestList,tickets:ticketList,finance,bill:billForm,settings,logs};
  function render(){
    if(!enabled())return;
    root.dataset.guideView=child()?'child':view;
    if(child()){root.innerHTML=view==='archive'?childArchive():simple();restoreChecks();return}
    if(view==='settings'&&!draftFields.has('settings:'))brandLogo=ctx.logo||'';
    const needsWork=['claims','parcels','requests','tickets','finance','bill'].includes(view);
    const body=!work&&needsWork?empty(t('Обновите данные, чтобы открыть список.','请刷新以获取完整清单。'))+button('reload',t('Обновить','刷新')):pages[view]();
    root.innerHTML=tabs()+'<div id="fwNotice" role="status" hidden></div>'+body;
    restoreDrafts();restoreChecks();
    if(view==='bill'&&root.querySelector('form'))updatePrice(root.querySelector('form'));
  }
  function confirmAction(message,yes){
    if(dialog)dialog.remove();
    const d=dialog=document.createElement('dialog');
    d.className='fw fw-confirm';
    d.innerHTML='<h3>'+e(t('Подтверждение','请确认'))+'</h3><p>'+e(message)+'</p><div class="fw-actions">'+
      button('cancel',t('Отмена','取消'))+action('yes',t('Подтвердить','确认'))+'</div>';
    d.addEventListener('click',event=>{
      const b=event.target.closest('button');if(!b)return;
      d.close();
      if(b.dataset.fwAct==='yes')yes();
    });
    d.addEventListener('close',()=>{d.remove();if(dialog===d)dialog=null});
    document.body.append(d);d.showModal();
  }
  async function post(path,body,to,success){
    if(writing||!host)return;
    writing=true;invalidateRead();
    const seq=++revision;
    root.inert=true;
    root.setAttribute('aria-busy','true');
    notice(t('Сохранение…','正在保存…'));
    let result;
    try{
      result=await call(path,body);
      if(seq!==revision)return;
      if(path==='childAdd'||path==='submit'){
        // Only drop acknowledged rows. A partial desktop upload can resolve with unconfirmed numbers.
        const isChild=path==='childAdd', formName=isChild?'childAdd':'register';
        const f=root.querySelector('form[data-fw-form="'+formName+'"]');
        const key=f?draftKey(f):formName+':'+(isChild?'':arg);
        const added=new Set((result.added||[]).map(p=>p.trackingNumber));
        const duplicates=new Set(result.duplicates||[]),pending=new Set(result.unconfirmed||[]);
        const left=body.trackingNumbers.filter(n=>pending.has(n)||(!added.has(n)&&!duplicates.has(n)));
        if(left.length){
          const tracking=left.join('\n'),keep=new Set((body.inspectionNumbers||[]).filter(n=>left.includes(n)));
          if(isChild)draft=tracking;
          draftFields.set(key,{...draftFields.get(key),...(!isChild?{customerId:body.customerId}:{}),tracking});
          qcDraft.set(key,keep);
          if(f){f.elements.tracking.value=tracking;window.parcelCheck?.paint(f,keep)}
          notice(t('Добавлено: ','新增 ')+added.size+' · '+t('Дубликатов: ','重复 ')+duplicates.size+' · '+
            t('Не подтверждено: ','未确认 ')+left.length+t('. Номера и отметки для фото оставлены в форме. Повторите отправку. Дубликаты будут пропущены.',' 条。已保留单号和拍照选项，请重试，重复单号会自动跳过。'),true);
          window.scrollTo(0,0);return;
        }
        if(isChild)draft='';
        draftFields.delete(key);qcDraft.delete(key);
      }
      if(path==='dispatch'&&body.requestIds){chosenRequests.clear();requestRows.clear();draftFields.delete('dispatch:')}
      if(path==='assign'&&body.outbound)draftFields.delete('extras:');
      if(path==='assign'||path==='dispatch'&&body.packageIds)clearSelection();
      if(path==='submit')draftFields.delete('register:'+arg);
      if(path==='clients'&&['edit','create'].includes(body.action))draftFields.delete(body.action+':'+(body.id||''));
      if(path==='decide')draftFields.delete('approve:'+body.id);
      if(path==='settings')draftFields.delete('settings:');
      if(path==='bill')draftFields.delete('bill:'+arg);
      const target=result.activationUrl?'access':to;
      const previous=view;
      view=target;arg=String(result.shipmentId||result.client?.id||'');
      if(previous!==target||path!=='childDelete'){filter=clientFilter=stateFilter=month='';offset=0}
      const params=bodyFor(true);
      const [info,data]=await Promise.all([call('context'),call('work',params)]);
      if(seq!==revision)return;
      ctx=info;mergeWork(data);
      if(data.paging&&offset>0&&offset>=data.paging.total)await fetchWork();
      if(!enabled())return reset();
    }catch(err){
      if(seq!==revision)return;
      if(!result){notice(errorText(err),true);return}
      if(result.activationUrl&&result.client){
        ctx.clients=[result.client,...clients().filter(c=>c.id!==result.client.id)];
      }else{
        root.innerHTML=(child()?'':tabs())+'<div id="fwNotice" role="status"></div>'+button('reload',t('Обновить','刷新'));
        notice(t('Изменения сохранены. Обновите список, прежде чем повторять операцию.','操作已保存，请刷新查看，不要重复提交。'),true);
        return;
      }
    }finally{
      if(seq===revision){writing=false;root.inert=false;root.removeAttribute('aria-busy')}
    }
    if(result.activationUrl){contactLink=result.activationUrl;view='access';arg=String(result.client.id)}
    host.show();title();window.scrollTo(0,0);
    localize();
    const text=typeof success==='function'?success(result):success;
    notice(text||t('Сохранено.','已保存。'));
    if(['assign','dispatch','submit'].includes(path))void host.refresh();
  }
  async function csv(rows,name){
    const lines=rows.map(r=>r.map(v=>v??''));
    if(desktop){
      const result=await window.client.forwarderCsv(lines);
      if(!result.saved)return;
    }else{
      const safe=v=>'"'+(typeof v==='string'&&/^\s*[=+\-@＝＋－＠]/.test(v)?"'":'')+String(v).replace(/"/g,'""')+'"';
      const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(r=>r.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
      const a=document.createElement('a');a.href=url;a.download='Cargo-1226-'+name+'.csv';document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    }
    notice(t('Файл CSV подготовлен.','CSV 文件已生成。'));
  }
  function exportBills(){
    const headers=[t('Партия','货号'),codeLabel(),t('Дата','时间'),t('Валюта','币种'),t('Сумма','应收'),t('Оплачено','已付'),t('Остаток','待付')];
    if(agent())headers.push(t('Себестоимость','成本'),t('Прибыль','毛利'));
    headers.push(t('Комментарий','备注'));
    return csv([headers,...visibleBills().map(b=>[ticket(b),b.customer_code,fmtDate(b.created_at),b.currency,
      b.amount,b.paid,due(b),...(agent()?[b.cost,+(b.amount-b.cost).toFixed(2)]:[]),b.note])],'bills');
  }
  function printBill(id){
    const b=bills().find(b=>+b.id===+id);if(!b)return;
    $('#fwStatement')?.remove();
    const node=document.createElement('article');
    node.id='fwStatement';node.className='fw-print';
    node.innerHTML=(validLogo(ctx.logo)?'<img alt="" width="60" src="'+e(ctx.logo)+'">':'')+'<h2>'+e(ctx.brand)+'</h2><h3>'+e(ticket(b))+' · '+e(b.customer_code)+'</h3>'+
      caption(fmtDate(b.created_at))+'<p>'+e(t('Сумма ','应付 '))+money(b.amount,b.currency)+'</p><p>'+e(t('Оплачено ','已付 '))+money(b.paid,b.currency)+'</p>'+
      '<strong>'+e(t('Остаток ','待付 '))+money(due(b),b.currency)+'</strong>'+equivalents(b)+'<p>'+e(b.note)+'</p><p>'+e(ctx.contact)+'</p>';
    root.append(node);print();
  }
  function print(){
    if(window.CargoPrint?.print)window.CargoPrint.print();
    else window.print();
  }
  async function copyInvite(which){
    const value=which==='copy'?shareUrl(view==='invite'?ctx.inviteUrl:contactLink):inviteMessage(which.endsWith('zh')?'zh':'ru');
    try{await navigator.clipboard.writeText(value)}
    catch{
      const box=document.createElement('textarea');box.value=value;box.readOnly=true;
      root.querySelector('.fw-invite').after(box);box.select();
      if(!document.execCommand?.('copy'))return notice(t('Выделите текст и скопируйте вручную.','请选中文本手动复制。'));
      box.remove();
    }
    notice(t('Скопировано.','已复制。'));
  }
  function updateList(){
    const top=window.scrollY;
    render();window.scrollTo(0,top);
  }
  function picked(){
    const packageIds=[...selected];
    if(!packageIds.length)throw Error('SELECT');
    if(packageIds.length>100)throw Error('AGENT_TOO_MANY');
    return packageIds;
  }
  async function act(key,id){
    if(writing)return;
    if(key==='exit')return host.logout();
    if(key==='security')return host.security();
    if(key==='reload')return sync(host.user,true);
    if(!enabled())return;
    if(child()&&['archive','simple'].includes(key))return open(key);
    if(key==='jump'){
      if(root.dataset.fwLoading||!remoteList())return;
      offset=Math.max(+id||0,0);
      return fetchWork(false,true);
    }
    if(child()){
      const p=(view==='archive'?shipments().flatMap(s=>s.items):packages()).find(x=>+x.id===+id);
      if(key==='qcDetail'&&(p?.inspection_requested||Number(p?.photo_count)>0)&&!work.offline)return host.detail(+id);
      if(key==='deleteNumber'&&p&&!p.received_at&&!work.offline)return confirmAction(t('Удалить номер ','确定删除单号 ')+p.tracking_number+'?',
        ()=>post('childDelete',{id:+id},'simple',t('Номер удалён.','单号已删除。')));
      return;
    }
    if(key==='reviewPick')return root.querySelector('.fw-send')?.scrollIntoView({block:'center'});
    if(key==='ready'||key==='awaiting')return open('parcels',id,key);
    if(key in pages)return open(key,id);
    if(key.startsWith('copy'))return copyInvite(key);
    const code=client(id)?.code;
    switch(key){
      case 'rotate':return confirmAction(t('Старая ссылка перестанет работать. Заменить её?','旧注册链接将立即失效，确认重置？'),()=>post('invite',{},'invite'));
      case 'disable':case 'enable':case 'activate':
        return confirmAction(code+' · '+(key==='activate'?t('Прежняя ссылка перестанет действовать. Создать новую?','旧激活链接将失效，确认生成新链接？'):
          key==='disable'?t('Отключить доступ этого клиента?','确认停用该客户？将无法登录。'):t('Включить доступ?','确认重新启用？')),
          ()=>post('clients',{action:key,id:+id},'clients'));
      case 'reject':return confirmAction(t('Отклонить заявку на регистрацию?','确认拒绝此开户申请？'),()=>post('decide',{id:+id,action:'reject'},'review'));
      case 'decline':{
        const requestIds=[...chosenRequests];if(!requestIds.length)throw Error('SELECT');
        return confirmAction(t('Отклонить заявки: ','确认拒绝申请数 ')+requestIds.length+'?',()=>post('dispatch',{requestIds,action:'decline'},'requests'));
      }
      case 'detail':{
        const p=packages().find(x=>+x.id===+id);
        if(!p||work.offline)return;
        return own(p)?host.detail(+id):window.parcelCheck.gallery(+id,p.tracking_number);
      }
      case 'extraAll':{
        const all=Array.from(root.querySelectorAll('[data-extra-pick]')),check=all.some(p=>!p.checked);
        all.forEach(p=>p.checked=check);return extraTotal();
      }
      case 'clear':clearSelection();return updateList();
      case 'unpick':selected.delete(+id);selectedRows.delete(+id);return updateList();
      case 'clearRequests':chosenRequests.clear();requestRows.clear();return updateList();
      case 'select':{
        if(selected.size>=100)throw Error('AGENT_TOO_MANY');
        for(const box of root.querySelectorAll('[data-fw-pick]')){
          const p=packages().find(row=>+row.id===+box.dataset.fwPick);
          if(!p||!ready(p))continue;
          captureRow(p,true);if(selected.size>=100)break;
        }
        updateList();if(!selected.size)throw Error('SELECT');return;
      }
      case 'sample':return csv([[codeLabel(),t('Имя','名称'),t('Псевдоним','别名'),t('Телефон','电话')]],'import');
      case 'exportBills':return exportBills();
      case 'exportTicket':{
        const s=findTicket(id);
        return csv([[t('Партия','货号'),codeLabel(),t('Трек-номер','快递单号'),t('Статус','状态'),t('Вес, кг','重量（公斤）'),t('Скан на отправку','出库扫码时间')],
          ...s.items.map(p=>[ticket(s),p.customer_code,p.tracking_number,freightStatus(p,s).replace(/<[^>]*>/g,''),p.weight_kg,fmtDate(p.scanned_at)])],'items');
      }
      case 'print':return print();
      case 'printBill':return printBill(id);
      case 'calculate':{
        const f=root.querySelector('form'),b=f.elements;
        const cost=+b.cost.value,rate=+b.rate.value;
        b.amount.value=(cost*(1+rate/100)+Number(b.packing.value)+Number(b.insurance.value)+Number(b.other.value)).toFixed(2);
        updatePrice(f);return;
      }
      case 'clearLogo':brandLogo='';draftFields.set('settings:',draftFields.get('settings:')||{});$('#fwLogo').hidden=true;$('#fwLogo').removeAttribute('src');root.querySelector('[data-fw-logo]').value='';return;
    }
  }
  function submit(f){
    if(writing)return;
    const key=f.dataset.fwForm,id=Number(f.dataset.fwId);
    const values=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,String(v).trim()]));
    if(key==='create'||key==='approve'){
      const input=f.querySelector('input[name="code"]');
      if(!input)throw Error('AGENT_BAD_CODE');
      values.code=previewMark(input);
      if(values.code===undefined){const more=input.closest('details');if(more)more.open=true;input.focus();return}
    }
    switch(key){
      case 'create':case 'edit':return post('clients',{...values,action:key,...(id?{id}:{})},'clients');
      case 'approve':
        return confirmAction(t('Подтвердить регистрацию и предоставить доступ клиенту?','确认已核对电话并允许该客户登录？')+' '+(values.code||markPrefix()+t('… (авто)','…（自动分配）')),
          ()=>post('decide',{...values,id,action:'approve'},'review',r=>t('Подтверждено. Код для входа: ','审核通过，客户登录唛头为 ')+r.client.code));
      case 'import':return post('clients',{action:'import',rows:importRows},'clients',r=>t('Создано карточек: ','已建档 ')+r.clients.length);
      case 'settings':return post('settings',{...values,logo:brandLogo},'settings');
      case 'assign':{
        const packageIds=picked(),customerId=+values.customerId;
        if(!customerId)throw Error('ACCOUNT');
        return confirmAction(t('Передать посылки клиенту ','确认分配给 ')+customerName(customerId)+' · '+packageIds.length+'?',()=>post('assign',{customerId,packageIds},'parcels'));
      }
      case 'extras':{
        const packageIds=Array.from(f.querySelectorAll('[data-extra-pick]:checked'),p=>Number(p.value)),customerId=Number(values.customerId);
        if(!packageIds.length)return notice(t('Отметьте посылки.','请先勾选快件。'),true);
        if(root.dataset.fwLoading||!customerId)return;
        const to=customerId===+host.user.id?ctx.agentCode:customerName(customerId);
        return confirmAction(packageIds.length+t(' шт. → ',' 件 → ')+to+t('. Получатель увидит эти посылки. Изменить выбор после подтверждения нельзя.','。确认后对方可查看这些快件，无法再次分配。'),
          ()=>post('assign',{outbound:true,packageIds,customerId},'claims',r=>t('Распределено: ','已分配 ')+r.count));
      }
      case 'childAdd':case 'register':{
        const trackingNumbers=[...new Set(values.tracking.toUpperCase().split(/[\s,;，；、]+/).filter(Boolean))];
        if(key==='register'&&!+values.customerId)throw Error('ACCOUNT');
        if(trackingNumbers.length>100)throw Error('AGENT_TOO_MANY');
        if(!trackingNumbers.length||trackingNumbers.some(n=>n.length<5||n.length>80))throw Error('AGENT_INVALID');
        return post(key==='childAdd'?'childAdd':'submit',{trackingNumbers,...window.parcelCheck?.payload(f),...(key==='register'?{customerId:+values.customerId}:{})},key==='childAdd'?'simple':'parcels',r=>t('Добавлено: ','新增 ')+(r.added?.length||0)+' · '+
          t('Дубликатов: ','重复 ')+(r.duplicates?.length||0)+' · '+t('Со склада: ','已到仓 ')+(r.matchedCount||0)+(r.added?.some(p=>p.matchedOutbound)?' · '+t('Уже отсканировано: ','已匹配出库扫码 ')+r.added.filter(p=>p.matchedOutbound).length:''));
      }
      case 'direct':{
        const packageIds=picked(),ps=selectedParcels();
        if(!ps.every(ready)||packageIds.length!==ps.length)throw Error('SAME');
        const codes=[...new Set(ps.map(responsible))].join(', ');
        return confirmAction(t('Передать на склад одной партией? Посылок: ','确认将所选货物合为一票提交仓库？共 ')+ps.length+' · '+codes,
          ()=>post('dispatch',{packageIds,owners:ps.map(p=>+p.customer_id),note:values.note},'tickets',t('Отправлено на склад.','已提交仓库，等待出库。')));
      }
      case 'dispatch':{
        const requestIds=[...chosenRequests];if(!requestIds.length)throw Error('SELECT');
        return confirmAction(t('Создать одну отправку из заявок: ','确认提交到仓库，合并为一票的申请数 ')+requestIds.length+'?',
          ()=>post('dispatch',{requestIds,note:values.note,action:'approve'},'tickets'));
      }
      case 'bill':{
        const [shipmentId,customerId]=arg.split('-').map(Number);
        const body={shipmentId,customerId,previousId:+values.previousId,cost:+values.cost,amount:+values.amount,paid:+values.paid,currency:values.currency,note:values.note};
        if(body.paid>body.amount||!body.amount)throw Error('PAYMENT');
        return confirmAction(t('Сохранить запись для ','确认保存内部账单 ')+client(customerId).code+' · '+money(body.amount,body.currency)+'?',()=>post('bill',body,'finance'));
      }
    }
  }
  async function image(file){
    if(!file||!/image\/(png|jpeg|webp)$/.test(file.type)||file.size>8000000)throw Error('AGENT_LOGO');
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,384/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const gc=canvas.getContext('2d');
    gc.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    let logo=canvas.toDataURL('image/png');
    if(logo.length>130000)logo=canvas.toDataURL('image/webp',.83);
    if(!validLogo(logo)||logo.length>131000)throw Error('AGENT_LOGO');
    return logo;
  }
  async function change(el){
    if(writing)return;
    const token=session;
    if(el.hasAttribute('data-fw-file')||el.hasAttribute('data-fw-logo')){
      if(!el.files?.[0])return;
      const file=el.files[0];const pane=view;
      const isLogo=el.hasAttribute('data-fw-logo');
      const submitButton=root.querySelector('form button[type=submit]');
      if(submitButton)submitButton.disabled=true;
      try{
        const v=await (isLogo?image(file):parseFile(file));
        if(token!==session||pane!==view||!el.isConnected)return;
        if(isLogo){brandLogo=v;draftFields.set('settings:',draftFields.get('settings:')||{});$('#fwLogo').src=v;$('#fwLogo').hidden=false}
        else{importRows=v;render()}
      }catch(err){
        if(!isLogo){importRows=[];render()}
        if(token===session)notice(errorText(isLogo?Error('AGENT_LOGO'):err),true);
      }finally{if(submitButton)submitButton.disabled=false}
      return;
    }
    if(el.hasAttribute('data-extra-pick'))return extraTotal();
    editDraft(el);
    if(el.hasAttribute('data-fw-client')){clientFilter=el.value;if(view==='parcels'&&clientFilter==='own')stateFilter='';return remoteList()?query():updateList()}
    if(el.hasAttribute('data-fw-status')){stateFilter=el.value;if(clientFilter==='own'&&stateFilter&&!['received','inspection','ready'].includes(stateFilter))clientFilter='';return query()}
    if(el.hasAttribute('data-fw-period')){month=el.value;return updateList()}
    const pick=el.dataset.fwPick||el.dataset.fwReq;
    if(pick){
      const set=el.dataset.fwPick?selected:chosenRequests;
      if(el.checked&&set.size>=100){el.checked=false;throw Error('AGENT_TOO_MANY')}
      if(el.dataset.fwPick){
        const top=el.getBoundingClientRect().top;
        captureRow(packages().find(p=>+p.id===+pick),el.checked);
        updateList();
        const box=root.querySelector('[data-fw-pick="'+Number(pick)+'"]');
        if(box){
          box.focus({preventScroll:true});
          if(window.scrollY>10||box.getBoundingClientRect().bottom>innerHeight-90)window.scrollBy(0,box.getBoundingClientRect().top-top);
        }
        return;
      }
      else if(el.checked){set.add(+pick);requestRows.set(+pick,requests().find(r=>+r.id===+pick))}
      else{set.delete(+pick);requestRows.delete(+pick)}
      updateList();
    }
  }
  for(const el of [root,entry])el.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-fw-act]');if(!b)return;
    ev.preventDefault();ev.stopPropagation();act(b.dataset.fwAct,b.dataset.fwId).catch(err=>notice(errorText(err),true));
  });
  root.addEventListener('input',ev=>{
    const el=ev.target;
    if(el.name==='code'&&el.closest('.fw-mark')&&!ev.isComposing)previewMark(el);
    if(child()&&el.name==='tracking')draft=el.value;
    else editDraft(el);
    if(el.hasAttribute('data-fw-filter')){
      filter=el.value;
      if(ev.isComposing)return;
      if(remoteList())return query(250);
      const pos=el.selectionStart;updateList();
      const box=root.querySelector('[data-fw-filter]');box?.focus({preventScroll:true});box?.setSelectionRange(pos,pos);
    }
    if(el.form?.dataset.fwForm==='bill')updatePrice(el.form);
  });
  root.addEventListener('compositionend',ev=>{
    if(ev.target.name==='code'&&ev.target.closest('.fw-mark'))previewMark(ev.target);
    if(ev.target.hasAttribute('data-fw-filter')&&remoteList()){filter=ev.target.value;query(250)}
  });
  root.addEventListener('change',ev=>change(ev.target).catch(err=>notice(errorText(err),true)));
  root.addEventListener('invalid',ev=>{
    const more=ev.target.closest('details.fw-options');
    if(more)more.open=true;
  },true);
  root.addEventListener('submit',ev=>{
    ev.preventDefault();ev.stopPropagation();
    try{submit(ev.target)}catch(error){notice(errorText(error),true)}
  });
  // Reuse current filters, page and selections without resetting an active form.
  async function refreshInspections(){
    if(!enabled()||writing||root.hidden||root.hasAttribute('data-fw-loading')||
       sectionFor()!=='parcels'||!remoteList())return;
    const seq=pageSeq,request=bodyFor();
    const data=await call('work',request);
    if(seq!==pageSeq||writing||root.hidden||sectionFor()!=='parcels')return;
    mergeWork(data);
    redraw();
  }
  window.cargoForwarder={refreshInspections,start,sync,reset,open,localize,title,childHome,get enabled(){return enabled()},get child(){return child()}};
})();


