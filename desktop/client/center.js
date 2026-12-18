(()=>{
 const desktop=!!window.client?.center;
 const zh=()=>document.documentElement.lang.startsWith('zh'),t=(ru,cn)=>zh()?cn:ru;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const get=async path=>{const r=await fetch('/api/'+path,{cache:'no-store'});if(!r.ok)throw Error();return r.json()};
 const root=document.createElement('div');root.className='cc-bar';
 const modal=document.createElement('dialog');modal.id='cc-dialog';document.body.append(modal);
 const btn=(action,label,id='')=>'<button type="button" data-cc="'+action+'" data-id="'+Number(id)+'">'+esc(label)+'</button>';
 const tabs=()=>btn('tickets',t('Отправки и счета','货号与费用'))+btn('messages',t('Сообщения','消息中心'));
 function localize(){root.innerHTML=tabs();if(modal.open)modal.close()}
 const mount=desktop?document.querySelector('#nav'):document.querySelector('main.app');
 if(!mount)return;
 desktop?mount.append(root):mount.prepend(root);localize();
 new MutationObserver(localize).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 let mode='tickets',offset=0,query='',revision=0,manifest;
 const time=x=>x?new Date(x.replace(' ','T')+'Z').toLocaleString(zh()?'zh-CN':'ru-RU'):'—';
 const labels={received:['На складе','已入库'],dispatched:['Отправлено','已出库'],exception:['Требует внимания','异常'],case:['Обращение по посылке','异常处理'],quote:['Новая оценка','包裹报价'],sheet:['Расчёт по партии','整票报价图'],bill:['Счёт обновлён','账单更新'],inspection:['Проверка','验货'],packed:['Упаковано','已打包'],requested:['Заявка принята','已申请'],processing:['В работе','处理中'],cancelled:['Отменено','已取消'],missed_intake:['Без приёмки','漏入库补发'],pool:['Из пула склада','单号池补入'],warehouse:['Добавлено складом','仓库补录'],customer:['Заявлено клиентом','客户申报']};
 const label=k=>t(...(labels[k]||['Обновлено','已更新']));
 const money=(n,c)=>(n/100).toFixed(2)+' '+c;
 function bill(b){
 if(!b||b.amount_cents==null)return t('Счёт ещё не выставлен','暂未出账');
 const due=b.amount_cents-b.paid_cents;
 return (due?(b.paid_cents?t('Частичная оплата','部分付款'):t('Не оплачено','未付款')):t('Оплачено','已付清'))+' · '+t('Сумма ','应付 ')+money(b.amount_cents,b.currency)+' · '+t('Оплачено ','已付 ')+money(b.paid_cents,b.currency)+' · '+t('Остаток ','待付 ')+money(due,b.currency)
 }
 function show(html){
 modal.innerHTML='<header><b>Cargo-1226 · 1.2.8</b>'+btn('close',t('Закрыть','关闭'))+'</header><section>'+html+'</section>';
 if(!modal.open)modal.showModal();modal.scrollTop=0
 }
 const back=()=>btn('list',t('← Назад','← 返回列表'));
 async function run(a,id){
 if(a==='close'){revision++;modal.close();return}
 if(a==='csv'){
 if(desktop)return window.client.exportShipment({id,type:'statement',language:zh()?'zh':'ru'});
 const csv=manifest.map(row=>row.map(v=>{let s=String(v??'');return '"'+(/^[\s=+@-]|^\d{12,}/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n');
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));link.download='Cargo-1226-'+id+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);return
 }
 if(a==='tickets'||a==='messages'){mode=a;offset=0;query=''}
 if(a==='prev')offset=Math.max(0,offset-30);
 if(a==='next')offset+=30;
 const token=++revision;show(t('Загрузка…','加载中…'));
 if(a==='ticket'){
 const [d,b,statement]=await Promise.all(desktop?[window.client.center({id,detail:true}),window.client.center({id}),window.client.shipmentStatement(id)]:[get('shipments/'+id),get('center/'+id),get('shipments/'+id+'/statement')]);
 if(token!==revision)return;
 const s=d.shipment,items=d.items,quotes=new Map(statement.items.map(i=>[i.tracking_number,i]));
 const pending=items.filter(i=>!i.scanned_at),supp=items.filter(i=>i.source==='warehouse');
 const title=s.ticket_number||s.customer_code;
 manifest=[[t('Партия','货号'),t('Номер','快递单号'),t('Источник','来源'),t('Приёмка','入库时间'),t('Отправка','出库时间'),t('Вес, кг','公斤'),t('Цена','报价'),t('Валюта','币种')]];
 const rows=items.map(i=>{
 const q=quotes.get(i.tracking_number)||{},source=label(i.source_reason||i.source);
 manifest.push([title,i.tracking_number,source,time(i.received_at),time(i.scanned_at),q.weight_kg,q.amount,q.currency]);
 return '<article>'+btn('parcel',i.tracking_number,i.id)+' <b>'+esc(source)+'</b><p>'+t('Приёмка ','入库 ')+time(i.received_at)+' · '+(i.scanned_at?t('Отправка ','出库 ')+time(i.scanned_at):s.status==='cancelled'?label('cancelled'):t('Ожидает отправки','未出库'))+'</p>'+esc(q.weight_kg??'—')+' kg · '+esc(q.amount==null?t('Нет оценки','尚未报价'):q.amount+' '+q.currency)+'</article>'
 }).join('');
 show(back()+'<h2>'+esc(title)+'</h2>'+esc(label(s.status))+' · '+t('Заявлено ','申请 ')+(items.length-supp.length)+' · '+t('Добавлено складом ','仓库补入 ')+supp.length+' · '+t('Отправлено ','已出库 ')+(items.length-pending.length)+' · '+t('Не отправлено ','未出库 ')+pending.length+'<h3>'+esc(bill(b.bill))+'</h3><p>'+t('Оценки по посылкам не заменяют итоговый счёт.','单件报价仅供参考，费用以整票账单为准。')+'</p>'+btn('csv',t('Скачать CSV','下载清单'),id)+(d.quoteSheet?btn('sheet',t('Расчёт по партии','查看报价图'),id):'')+rows);return
 }
 if(a==='sheet'){
 const src=desktop?(await window.client.previewQuoteSheet(id)).data:(await get('shipments/'+id+'/quote-sheet')).sheet.url;
 if(token===revision)show(btn('ticket',t('Назад','返回货号'),id)+'<img alt="Cargo-1226" src="'+esc(src)+'">');return
 }
 if(a==='parcel'){
 const {gallery,quote,detail}=desktop?await window.client.detail(id):{gallery:await get('packages/'+id+'/photos'),quote:await get('packages/'+id+'/quote'),detail:await get('packages/'+id)};
 if(token!==revision)return;
 const p=detail.package,q=quote.quote;
 show(back()+(detail.shipment?btn('ticket',t('К партии','查看货号'),detail.shipment.id):'')+'<h2>'+esc(p.tracking_number)+'</h2>'+esc(q?.weight_kg??p.weight_kg??'—')+' kg · '+esc(q?q.amount+' '+q.currency:t('Нет оценки','尚未报价'))+'<p>'+esc(q?.note)+'</p>'+(gallery.photos.map(x=>'<img loading="lazy" alt="'+t('Фото','货物照片')+'" src="'+esc(desktop?x.data:x.url)+'">').join('')||t('Пока нет фотографий','暂无照片')));return
 }
 const data=desktop?await window.client.center({mode,offset,query}):await get('center?'+new URLSearchParams({mode,offset,q:query}));
 if(token!==revision)return;
 const rows=data.rows.slice(0,30).map(r=>mode==='messages'?'<article>'+btn(r.ticket?'ticket':'parcel',r.label,r.ticket||r.parcel)+' '+label(r.kind)+'<p>'+time(r.at)+'</p></article>':'<article>'+btn('ticket',r.ticket_number||r.customer_code,r.id)+' '+label(r.status)+' · '+time(r.created_at)+'<p>'+t('Заявлено ','申请 ')+r.requested+' · '+t('Добавлено ','补入 ')+(r.total-r.requested)+' · '+t('Отправлено ','已出库 ')+r.sent+' / '+r.total+'</p><b>'+esc(r.status==='cancelled'?label('cancelled'):bill(r))+'</b></article>').join('');
 show(tabs()+'<h2>'+(mode==='messages'?t('Сообщения','消息中心'):t('Отправки и счета','货号与费用'))+'</h2>'+(mode==='tickets'?'<form><input maxlength="80" value="'+esc(query)+'" placeholder="'+t('Номер партии или посылки','货号或快递单号')+'"><button>'+t('Найти','搜索')+'</button></form>':'')+(rows||t('Записей пока нет','暂无记录'))+(offset?btn('prev','←'):'')+(data.rows.length>30?btn('next','→'):''));
 }
 function open(a,id){run(a,id).catch(()=>show(back()+' '+t('Не удалось загрузить данные. Повторите попытку.','读取失败，请重试。')))}
 modal.oncancel=()=>revision++;
 modal.onsubmit=e=>{e.preventDefault();query=e.target.querySelector('input').value.trim();offset=0;open('list')};
 for(const node of [root,modal])node.onclick=e=>{const b=e.target.closest('[data-cc]');if(b){e.stopPropagation();open(b.dataset.cc,Number(b.dataset.id))}};
})();
