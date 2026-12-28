'use strict';
// Keep this block identical in the client and portal. Private images are loaded on demand.
(() => {
  'use strict';
  const desktop = !!window.client?.center;
  const tr = (ru, zh) => document.documentElement.lang.startsWith('zh') ? zh : ru;
  const h = value => String(value ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const valid = n => Number.isSafeInteger(+n) && +n > 0;
  const child = () => !!window.cargoForwarder?.child;
  const date = raw => {
    if (!raw) return '';
    const s = String(raw).replace(' ', 'T');
    const d = new Date(/(?:Z|[+-]\d\d:?\d\d)$/i.test(s) ? s : s + 'Z');
    return Number.isFinite(+d) ? d.toLocaleString(tr('ru-RU','zh-CN'), {dateStyle:'medium',timeStyle:'short'}) : '';
  };
  const kindName = k => ({
    cargo:tr('Фото груза','货物照片'), weight:tr('Взвешивание','称重照片'), sheet:tr('Расчёт по партии','整票报价单'),
    bank:tr('Карта российского банка','俄罗斯银行卡'), wechat:tr('WeChat Pay','微信支付'),
    alipay:tr('Alipay','支付宝'), usdt:'USDT'
  })[k] || '';
  // Use server phases and bill amounts only. Uploading an image never creates a payment obligation.
  const stages=['scanning','consolidating','completed','in_transit'];
  function hasSheet(s){return !!(s?.quote_sheet_id||s?.quote_sheet_at)}
  function balance(s){
    if(child()||!s||s.status==='cancelled'||s.bill_status==='cancelled'||!s.currency||s.amount_cents==null)return null;
    const amount=Number(s.amount_cents),paid=Number(s.paid_cents??0);
    if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(paid)||amount<0||paid<0)return null;
    return Math.max(0,amount-paid);
  }
  const due=s=>balance(s)>0;
  const sheetNotice=()=>tr('Расчёт отправлен · Ждём подтверждения оплаты','报价单已发送 · 收款待确认');
  function balanceText(s){
    const cents=balance(s);
    if(cents===null)return hasSheet(s)?sheetNotice():tr('Счёт ещё не выставлен','暂未出账');
    if(!cents)return tr('Оплачено','已付清');
    return tr('К оплате ','剩余待付 ')+(cents/100).toLocaleString(tr('ru-RU','zh-CN'),{minimumFractionDigits:2,maximumFractionDigits:2})+' '+s.currency;
  }
  function steps(s){
    const at=stages.indexOf(s?.dispatch_phase);
    if(child()||at<0||s.status==='cancelled'||s.status==='exception')return '';
    const labels=[tr('Сверка','仓库核对'),tr('Сборка','正在合箱'),tr('Отправлено','发货完成'),tr('В пути','运输中')];
    return '<div class="lh-phases" aria-label="'+tr('Этап отправки','发货进度')+'">'+labels.map((text,i)=>
      '<span'+(i===at?' aria-current="step"':i<at?' class="passed"':'')+'>'+text+'</span>').join('')+'</div>';
  }
  function summary(s,showBalance=true){
    if(child()||!s||s.status==='cancelled')return '';
    const photos=[['weight',tr('Фото весов','称重照片')],['cargo',tr('Фото груза','货物照片')]]
      .map(([key,label])=>valid(s[key+'_photo_count'])?'<span>'+label+' · '+Number(s[key+'_photo_count'])+'</span>':'').join('');
    const at=date(s.dispatched_at||s.updated_at);
    const stamp=at?'<time>'+tr(s.dispatched_at?'Отправлено ':'Обновлено ',s.dispatched_at?'发货 ':'更新 ')+at+'</time>':'';
    const sheet=hasSheet(s)&&(!showBalance||balance(s)!=null)?'<span>'+tr('Расчёт отправлен','报价单已发送')+'</span>':'';
    const pay=showBalance?'<strong class="'+(due(s)?'lh-due':'')+'">'+h(balanceText(s))+'</strong>':'';
    return '<div class="lh-ticket">'+steps(s)+'<div class="lh-meta">'+photos+sheet+pay+stamp+'</div></div>';
  }
  function todo(rows,attr){
    if(child())return '';
    const r=(rows||[]).find(s=>valid(s.id)&&due(s));
    if(!r)return '';
    return '<button type="button" class="lh-action" '+attr+'="'+Number(r.id)+'"><b>'+h(r.ticket_number||r.customer_code)+'</b><span>'+h(balanceText(r))+'</span><b>'+tr('К счёту','查看账单')+' ›</b></button>';
  }
  window.cargoTicket={summary,steps,todo,due,hasSheet,sheetNotice};
  const categories = ['weight','cargo'];
  const btn = (role, name, attrs='') => '<button type="button" class="tc-btn" data-tc="' + role + '" ' + attrs + '>' + h(name) + '</button>';
  const warn = text => text ? '<div class="tc-warn">' + h(text) + '</div>' : '';
  const sheetWarning = q => q?.needsRefresh ? tr('Архивный расчёт для прежнего номера ', '这张报价单使用原货号 ')
    + (q.originalTicket || '—') + tr('. Перед оплатой уточните сумму у менеджера.', '，付款前请向客服确认金额。') : '';
  function files(d) {
    if (child() || !valid(d?.shipment?.id)) return '';
    const id = Number(d.shipment.id);
    const changes = (d.ticketHistory || []).filter(x => x.from && x.to && x.from !== x.to);
    const history = changes.length ? '<details class="tc-history"><summary>' + tr('Номер партии изменён','货号已变更') + ' · '
      + h(d.shipment.ticket_number) + '</summary>' + changes.map(x => '<div>' + h(x.from) + ' → ' + h(x.to)
        + ' <small>' + date(x.createdAt) + '</small></div>').join('') + '</details>' : '';
    const photos = categories.map(k => {
      const rows = (d.ticketPhotos || []).filter(x => x.kind === k && valid(x.id));
      if (!rows.length) return '';
      const weight = k === 'weight' && rows.length === 1 && +rows[0].weightKg > 0 ? ' · ' + rows[0].weightKg + tr(' кг',' 公斤') : '';
      return btn(k, kindName(k) + ' (' + rows.length + ')' + weight, 'data-ticket-id="' + id + '"');
    }).join('');
    const tools = (d.quoteSheet ? (desktop ? '<button class="tc-btn" type="button" data-sheet="' + id + '">' + kindName('sheet') + '</button>'
      : btn('sheet', kindName('sheet'), 'data-ticket-id="' + id + '"')) : '') + photos;
    const issue = d.quoteUnavailable ? tr('Расчёт временно недоступен','报价单暂时无法查看') : sheetWarning(d.quoteSheet);
    const ticket = d.shipment.ticket_number;
    const paymentSlot = ticket && d.shipment.status !== 'cancelled' && !d.quoteSheet?.needsRefresh && !d.quoteUnavailable ?
      '<div class="tc-inline" data-qr-ticket="' + id + '" data-number="' + h(ticket) + '" data-quote="' + (valid(d.quoteSheet?.id) ? +d.quoteSheet.id : '') + '" hidden></div>' : '';
    return (history || tools || issue ? '<div class="tc-panel tc-files">' + history + (tools ? '<div class="tc-tools">' + tools + '</div>' : '') + warn(issue) + '</div>' : '') + paymentSlot;
  }
  function methods(data) {
    const b = data?.bill, p = data?.paymentMethods;
    if (!due(b)
        || !valid(p?.version) || !Array.isArray(p.methods)) return [];
    return p.methods.filter(m => m && m.enabled !== false && ['wechat','alipay','bank','usdt'].includes(m.kind) && /^[0-9a-f]{32}$/.test(m.id)
      && (m.account || m.qr) && (m.kind !== 'usdt' || (m.network && m.account)));
  }
  function payment(id, data, cancelled) {
    const list = methods(data);
    if (cancelled || !valid(id) || !list.length) return '';
    const names = Array.from(new Set(list.map(m => kindName(m.kind)))).join(' · ');
    return '<div class="tc-panel tc-pay">' + btn('pay',tr('Способы оплаты','查看付款方式'),'data-ticket-id="' + (+id) + '"')
      + '<small>' + names + '</small></div>';
  }
  // Only a visible, signed-in ticket can display a payment code. No persistent cache.
  const inline = new Map();
  function clearInline(node) {
    const old = inline.get(node);
    if (old) {
      clearTimeout(old.timeout);
      old.watch.disconnect();
      inline.delete(node);
    }
    node.replaceChildren();
    node.hidden = true;
  }
  const visible = node => node?.isConnected && !child() && !document.hidden &&
    !node.closest('dialog:not([open]),.modal:not(.is-open),[hidden]:not(.tc-inline)');
  function dropAll() { for (const node of inline.keys()) clearInline(node); }
  const qrTitle = m => kindName(m.kind) + (m.label ? ' · ' + m.label : '');
  function fallback(node) {
    const item = inline.get(node);
    if (!item) return;
    clearTimeout(item.timeout);
    node.innerHTML = '<button class="tc-btn" type="button" data-qr-refresh>' +
      tr('Обновить способы оплаты','刷新付款方式') + '</button>';
    node.hidden = false;
    node.querySelector('button').onclick = () => showInline(node);
  }
  async function showInline(node, initial, wanted) {
    clearInline(node);
    if (!visible(node)) return;
    const id = Number(node.dataset.qrTicket), ticket = node.dataset.number;
    if (!valid(id) || !ticket) return;
    const item = {watch:new MutationObserver(() => {
      if (!visible(node)) clearInline(node);
    })};
    inline.set(node, item);
    const active = () => inline.get(node) === item && visible(node);
    let confirmedDue=false;
    const fail = () => { if (active()) confirmedDue ? fallback(node) : clearInline(node); };
    const parent = node.closest('dialog,.modal,.view') || node.parentElement;
    item.watch.observe(parent, {attributes:true,attributeFilter:['hidden','open','class'],childList:true,subtree:true});
    try {
      const data = initial || await fetchData(id,false);
      if (!active()) return;
      const list = methods(data);
      if (ticket !== data?.ticket || !list.length) {
        clearInline(node);
        return;
      }
      confirmedDue=true;
      const version = Number(data.paymentMethods.version);
      const codes = list.filter(m => m.qr === true);
      const chosen = wanted ? codes.find(m => m.id === wanted) : codes[0];
      if (wanted && !chosen) return fallback(node);
      if (!chosen) {
        node.innerHTML = payment(id, data, false);
      } else {
        const tabs = codes.length < 2 ? '' : '<div class="tc-tools tc-switch">' +
          codes.map(m => '<button class="tc-btn" type="button" data-qr-choice="' + m.id + '" aria-pressed="' +
            (m === chosen) + '">' + h(qrTitle(m)) + '</button>').join('') + '</div>';
        const crypto = chosen.kind === 'usdt', b = data.bill;
        const equivalent = data.equivalents?.[chosen.currency];
        const due = !b ? '' : +equivalent > 0 && Number.isFinite(+equivalent) ? equivalent + ' ' + chosen.currency :
          ((+b.amount_cents - +(b.paid_cents || 0)) / 100).toFixed(2) + ' ' + b.currency;
        const hint = crypto ? tr('Сверьте сеть и адрес. Уточните сумму USDT у менеджера.','核对网络和收款地址，USDT 金额请联系客服确认。')
          : b ? tr('Остаток ','待付 ') + due : tr('Сверьте сумму и валюту в расчёте.','请按报价单核对金额和币种。');
        const label = tr('QR-код для оплаты','收款二维码') + ' · ' + qrTitle(chosen);
        node.innerHTML = '<section class="tc-checkout">' + tabs + '<div class="tc-scan">' +
          '<button type="button" class="tc-scan-image" aria-label="' + h(label) + '" disabled>' +
          '<span>' + loading() + '</span><img alt="' + h(label) + '" hidden></button>' +
          '<div class="tc-scan-info"><strong>' + h(qrTitle(chosen)) + '</strong>' +
          (chosen.holder ? '<span>' + h(chosen.holder) + '</span>' : '') +
          (crypto ? '<bdi>' + h(chosen.network) + ' · ' + h(chosen.account) + '</bdi>' : '') +
          '<small>' + h(hint) + '</small>' +
          (chosen.note ? '<small>' + h(chosen.note) + '</small>' : '') +
          '<button type="button" class="tc-btn" data-qr-expand>' + tr('Открыть QR-код','放大收款码') + '</button>' +
          '</div></div></section>';
        node.querySelectorAll('[data-qr-choice]').forEach(b => b.onclick = () => showInline(node,null,b.dataset.qrChoice));
        const img = node.querySelector('img'), thumb = node.querySelector('.tc-scan-image');
        const expand = () => {
          if (!active()) return;
          fallback(node);
          void open(id,'pay',chosen.id,version,{ticket, quote:node.dataset.quote});
        };
        thumb.onclick = node.querySelector('[data-qr-expand]').onclick = expand;
        if (list.length > codes.length) {
          node.querySelector('.tc-scan-info').insertAdjacentHTML('beforeend',btn('pay',tr('Все способы оплаты','全部付款方式'),'data-ticket-id="'+id+'"'));
        }
        img.onerror = () => { if (img.isConnected) fail(); };
        img.onload = () => {
          if (!active() || !img.isConnected) return;
          img.hidden = false;
          thumb.querySelector('span').remove();
          thumb.disabled = false;
        };
        if (desktop) {
          const result = await window.client.ticketImage({kind:'qr',id,methodId:chosen.id,version});
          if (active() && img.isConnected) img.src = result.data;
        } else img.src = '/api/shipments/' + id + '/payment-methods/' + chosen.id + '/qr?v=' + version;
      }
      if (!active()) return;
      node.hidden = false;
      item.timeout = setTimeout(fail,120000);
    } catch { fail(); }
  }
  function mount(container, initial) {
    const node = container?.querySelector('.tc-inline');
    if (node) void showInline(node,initial);
  }
  function resumeInline() {
    for (const node of document.querySelectorAll('.tc-inline')) if (visible(node)) void showInline(node);
  }
  document.addEventListener('visibilitychange', () => document.hidden ? dropAll() : resumeInline());
  window.addEventListener('pagehide',dropAll);
  window.addEventListener('cargo-resume',resumeInline);
  document.addEventListener('click', e => {
    if (e.target.closest('[data-logout],#logout')) dropAll();
  },true);


  const view = document.createElement('dialog');
  view.id = 'ticket-view';
  view.setAttribute('aria-labelledby','tc-heading');
  document.body.append(view);
  let state = null, revision = 0, expires;
  function reset() {
    state = null;
    ++revision;
    clearTimeout(expires);
    view.replaceChildren();
  }
  function close() {
    if (view.open) view.close();
    dropAll();
    reset();
  }
  view.addEventListener('close', () => { if (!view.open) { reset(); resumeInline(); } });
  const loading = () => tr('Загрузка…','加载中…');
  const retry = () => btn('retry',tr('Обновить','刷新'));
  function render(content) {
    if (!state || child()) return close();
    const title = state.kind === 'pay' ? tr('Способы оплаты','付款方式') : kindName(state.kind);
    view.innerHTML = '<div class="tc-bar"><strong id="tc-heading">' + title + '</strong>'
      + btn('close',tr('Закрыть','关闭')) + '</div><div class="tc-body">' + content + '</div>';
    if (!view.open) view.showModal();
    view.scrollTop = 0;
  }
  async function fetchData(id, detail) {
    if (child() || !valid(id)) throw Error();
    if (desktop) return window.client.center({id, detail});
    const response = await fetch('/api/' + (detail ? 'shipments/' : 'center/') + id, {
      cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(18000)
    });
    if (!response.ok) throw Error();
    return response.json();
  }
  function errorNotice() {
    return warn(tr('Данные недоступны или изменились. Обновите и проверьте ещё раз.','数据已变更或暂时无法读取，请刷新后再次核对。')) + retry();
  }
  function preview(url, alt, ipc, stamp) {
    const image = view.querySelector('img');
    image.alt = alt;
    const onError = () => {
      if (!image.isConnected || revision !== stamp) return;
      if (state.kind === 'pay') return suspend();
      image.closest('.tc-frame').innerHTML = errorNotice();
      view.querySelector('[data-tc="save"], .tc-download')?.remove();
    };
    image.onerror = onError;
    image.onload = () => image.closest('.tc-frame')?.querySelector('.tc-loading')?.remove();
    if (desktop) {
      window.client.ticketImage(ipc).then(result => {
        if (image.isConnected && stamp === revision) image.src = result.data;
      }).catch(onError);
    } else image.src = url;
  }
  function gallery(index) {
    const stamp = ++revision;
    const {id,kind,rows,ticket} = state;
    state.index = index;
    const p = rows[index], count = rows.length, sheet = kind === 'sheet';
    const url = '/api/shipments/' + id + (sheet ? '/quote-sheet/' + (+p.id) + '/image' : '/ticket-photos/' + (+p.id));
    const name = String(sheet && p.originalTicket || ticket || id).replace(/[^A-Za-z0-9А-Яа-яЁё_-]/g,'_').slice(0,55)
      + '-' + kind + '-' + p.id + (sheet && p.mimeType === 'image/png' ? '.png' : '.jpg');
    const save = desktop ? btn('save',tr('Сохранить','保存照片')) : '<a class="tc-btn tc-download" href="' + url + '?download=1" download="'
      + h(name) + '">' + tr('Скачать','下载') + '</a>';
    const expiry = p.expiresAt && !p.locked ? tr('Скачайте до ','请在 ') + date(p.expiresAt) + tr('',' 前下载') : '';
    const weight = !sheet && +p.weightKg > 0 ? ' · ' + h(p.weightKg) + tr(' кг',' 公斤') : '';
    render('<div class="tc-meta"><b>' + h(ticket) + weight + '</b><small>' + date(p.createdAt) + '</small></div>'
      + warn(sheet ? sheetWarning(p) : expiry) + (p.note ? '<p>' + h(p.note) + '</p>' : '')
      + '<div class="tc-frame"><span class="tc-loading">' + loading() + '</span><img></div>'
      + '<div class="tc-tools">' + (count > 1 ? btn('prev',tr('Назад','上一张')) + '<b>' + (index + 1) + ' / ' + count + '</b>'
        + btn('next',tr('Далее','下一张')) : '') + btn('zoom',tr('Увеличить','放大')) + save + '</div><div role="status"></div>');
    preview(url, kindName(kind) + ' ' + (index + 1), {kind:'photo',id,photoId:+p.id}, stamp);
  }
  // Re-authorize each selection,
  // expire an open view and discard payment information when the app is backgrounded.
  function suspend() {
    if (state?.kind !== 'pay') return;
    ++revision;
    clearTimeout(expires);
    state = {kind:'pay',id:state.id,version:state.version,method:state.method,target:state.target,paused:true};
    render(errorNotice());
  }
  function showPayment(data, wanted, oldVersion, stamp) {
    const list = methods(data), version = Number(data.paymentMethods?.version);
    const b = data.bill, id = state.id;
    const changed = oldVersion && (oldVersion !== version || (wanted && !list.some(m => m.id === wanted)));
    const chosen = wanted ? list.findIndex(m => m.id === wanted) : 0;
    const method = list[chosen];
    const contact = desktop ? btn('contact',tr('Написать менеджеру','联系客服')) :
      '<a class="tc-btn" target="_blank" rel="noopener" href="https://t.me/cargo1226">' + tr('Написать менеджеру','联系客服') + '</a>';
    const due = b ? (+b.amount_cents - +(b.paid_cents || 0)) / 100 : 0;
    const head = '<div class="tc-meta"><b>' + h(data.ticket) + '</b>'
      + (due > 0 ? '<strong>' + tr('Остаток ','待付 ') + due.toFixed(2) + ' ' + h(b.currency) + '</strong>' : '') + '</div>';
    const lead = head + (changed ? warn(tr('Реквизиты изменились. Проверьте новые данные.','收款方式有变化，请核对最新信息。')) : '');
    if (!method && list.length) return render(lead + '<div class="tc-tools">' + list.map(m => btn('select',
      kindName(m.kind) + (m.label ? ' · ' + m.label : ''), 'data-key="' + m.id + '"')).join('') + '</div>');
    if (!method) return render(lead + warn(tr('Оплата недоступна. Проверьте счёт или напишите менеджеру.',
      '当前没有可用付款方式，请核对账单或联系客服。')) + '<div class="tc-tools">' + retry() + contact + '</div><div role="status"></div>');
    state.version = version;
    state.method = method.id;
    state.validUntil = Date.now() + 120000;
    expires = setTimeout(suspend, 120000);
    const title = m => kindName(m.kind) + (m.label ? ' · ' + m.label : '');
    const tabs = list.map(m => btn('select', title(m), 'data-key="' + m.id + '" aria-pressed="' + (m === method) + '"')).join('');
    const crypto = method.kind === 'usdt';
    const qr = method.qr && '<div class="tc-frame tc-qr"><span class="tc-loading">' + loading() + '</span><img></div>';
    const value = (label, text) => text ? '<div class="tc-field"><small>' + label + '</small><bdi>' + h(text) + '</bdi></div>' : '';
    const amount = !crypto && method.currency && data.equivalents?.[method.currency];
    const methodMoney = !crypto && method.currency ? value(tr('Валюта оплаты','付款币种'),
      (amount && +amount > 0 ? amount + ' ' : '') + method.currency) : '';
    render(lead + '<div class="tc-tools">' + tabs + '</div><div class="tc-method">'
      + (crypto ? '<strong class="tc-network">' + tr('Сеть USDT','USDT 网络') + ' · ' + h(method.network) + '</strong>'
        + warn(tr('Уточните сумму USDT у менеджера. Сумма в USD не является суммой в USDT. Проверьте сеть и адрес.',
          'USDT 金额请联系客服确认。请勿直接用美元金额转账，转账前核对网络和地址。')) : methodMoney)
      + value(tr('Получатель','收款人'),method.holder)
      + (method.account ? '<div class="tc-meta">' + value(crypto ? tr('Адрес','收款地址') : tr('Реквизиты','收款账号'),method.account)
        + btn('copy',crypto ? tr('Скопировать адрес','复制地址') : tr('Копировать','复制账号')) + '</div>' : '')
      + (qr || '') + (method.note ? '<p>' + h(method.note) + '</p>' : '') + '</div>'
      + '<p>' + tr('Сверьте реквизиты перед оплатой. Не используйте старые снимки экрана.','请在付款前核对最新收款信息，不要使用旧截图。') + '</p>'
      + '<div class="tc-tools">' + contact + retry() + '</div><div role="status" aria-live="polite"></div>');
    if (qr) preview('/api/shipments/' + id + '/payment-methods/' + method.id + '/qr?v=' + version,
      tr('QR-код для оплаты','收款码') + ' · ' + title(method), {kind:'qr',id,methodId:method.id,version}, stamp);
  }
  async function open(id, kind, selected, oldVersion, target) {
    if (child() || !valid(id) || !['cargo','weight','sheet','pay'].includes(kind)) return;
    const stamp = ++revision;
    clearTimeout(expires);
    state = {id,kind,version:oldVersion,loading:true,target};
    render('<div role="status">' + loading() + '</div>');
    try {
      const data = await fetchData(id,kind !== 'pay');
      if (stamp !== revision || !view.open) return;
      if (child()) return close();
      state.loading = false;
      if (kind === 'pay') {
        if (document.hidden) return suspend();
        if (target && (target.ticket !== data.ticket || (!data.bill && data.quoteSheetId!=null && String(data.quoteSheetId)!==target.quote))) throw Error();
        return showPayment(data,selected,oldVersion,stamp);
      }
      if (Number(data.shipment?.id) !== id) throw Error();
      state.ticket = data.shipment.ticket_number || data.shipment.customer_code;
      state.rows = kind === 'sheet' ? [data.quoteSheet].filter(x => valid(x?.id))
        : (data.ticketPhotos || []).filter(x => x.kind === kind && valid(x.id));
      if (!state.rows.length) throw Error();
      gallery(0);
    } catch {
      if (revision === stamp) { state.loading = false; render(errorNotice()); }
    }
  }
  async function action(button) {
    if (!state || !view.open || child()) return close();
    const role = button.dataset.tc;
    const {kind,id,version,rows,index} = state;
    if (role === 'close') { view.close(); reset(); return; }
    if (role === 'retry' || role === 'select') return open(id,kind,button.dataset.key || state.method,version,state.target);
    if (role === 'prev' || role === 'next') return gallery((index + (role === 'next' ? 1 : -1) + rows.length) % rows.length);
    if (role === 'zoom') {
      button.textContent = view.querySelector('.tc-frame').classList.toggle('tc-large') ?
        tr('По размеру окна','适应窗口') : tr('Увеличить','放大');
      return;
    }
    const notice = view.querySelector('[role="status"]');
    button.disabled = true;
    try {
      if (role === 'contact') await window.client.paymentContact();
      if (role === 'copy') {
        if (Date.now() >= state.validUntil || document.hidden) return suspend();
        const account = button.parentNode.querySelector('bdi').textContent;
        await navigator.clipboard.writeText(account);
        notice.textContent = tr('Скопировано','已复制');
      }
      if (role === 'save' && desktop && kind !== 'pay') {
        const result = await window.client.ticketImage({kind:'photo',id,photoId:+rows[index].id,save:true});
        notice.textContent = result.saved ? tr('Сохранено','已保存') : '';
      }
    } catch {
      notice.textContent = role === 'contact' ? 'Telegram · @cargo1226' : role === 'copy'
        ? tr('Выделите и скопируйте вручную.','请选中后手动复制。') : tr('Не удалось сохранить файл.','文件保存失败。');
    } finally { button.disabled = false; }
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-logout],#logout')) return close();
    const b = e.target.closest('[data-tc]');
    if (!b || b.disabled) return;
    e.preventDefault();
    e.stopPropagation();
    if (view.contains(b)) void action(b);
    else void open(Number(b.dataset.ticketId),b.dataset.tc);
  },true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
    else resume();
  });
  let resumedAt = 0;
  function resume() {
    if (state?.kind !== 'pay' || document.hidden || state.loading) return;
    if (!state.paused && Date.now() - resumedAt < 1000) return;
    resumedAt = Date.now();
    void open(state.id,'pay',state.method,state.version,state.target);
  }
  window.addEventListener('cargo-resume',resume);
  window.addEventListener('pagehide',close);
  new MutationObserver(() => { close(); resumeInline(); }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  window.ticketKit = {files,payment,sheetWarning,close,mount};
})();
'use strict';

// Customer invoices and notifications share the main navigation and native detail dialogs.
(() => {
  const api = window.client;
  const host = key => document.getElementById(key);
  const chinese = () => document.documentElement.lang.startsWith('zh');
  const tr = (ru, zh) => chinese() ? zh : ru;
  const html = value => String(value ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const count = value => Math.max(0, Number(value) || 0);
  const labels = {
    ticket_renamed:['Номер партии изменён','货号已变更'], ticket_photo:['Фото партии','整票照片'], ticket_photo_expiring:['Срок хранения фото партии','整票照片到期提醒'],
    received:['На складе','已入库'], dispatched:['Отправлено','已出库'],
    photo_expiring:['Срок хранения фото','照片即将到期'],
    exception:['Требует внимания','异常'], case:['Обращение по посылке','异常处理'],
    quote:['Оценка посылки','包裹报价'], sheet:['Расчёт по партии','整票报价图'],
    bill:['Счёт обновлён','账单更新'], inspection:['Проверка','验货'], packed:['Упаковано','已打包'],
    requested:['Заявка принята','已申请'], processing:['В работе','处理中'], cancelled:['Отменено','已取消'],
    missed_intake:['Без сканирования приёмки','无入库扫码记录'], pool:['Из пула склада','单号池补入'],
    warehouse:['Добавлено складом','仓库补录'], customer:['Заявлено клиентом','客户申报'],
    arrived:['Прибыло','已到仓'], submitted:['Зарегистрировано','已登记'], completed:['Завершено','已完成'],
    in_transit:['В пути','运输中'], waiting_consolidation:['Ожидает объединения','等待合箱']
  };
  const label = key => tr(...(Object.hasOwn(labels, key) ? labels[key] : ['Обновлено','已更新']));
  const time = value => {
    if (!value) return '—';
    const parsed = new Date(/^\d{4}-\d{2}-\d{2} /.test(value) ? value.replace(' ', 'T') + 'Z' : value);
    return isNaN(+parsed) ? '—' : parsed.toLocaleString(chinese() ? 'zh-CN' : 'ru-RU',
      {year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit'});
  };
  const action = (name, text, id = 0, style = 'btn subtle') => '<button type="button" data-cc="' + name
    + '" data-id="' + Number(id) + '" class="' + style + '">' + html(text) + '</button>';
  const money = (n, currency) => Number(n).toLocaleString(chinese() ? 'zh-CN' : 'ru-RU',
    { minimumFractionDigits:2, maximumFractionDigits:2 }) + ' ' + html(currency);
  const back = () => action('back', tr('← К списку','← 返回列表'), 0, 'text-button');
  const paymentLink = () => action('pay', tr('Связаться для оплаты','联系付款'), 0, 'btn primary payment-link');
  function invoice(bill, equivalents, cancelled, sheet=false) {
    if (cancelled || bill?.status==='cancelled' || bill?.bill_status==='cancelled') return '<p class="muted">' + label('cancelled') + '</p>';
    if (bill?.amount_cents == null || !Number.isSafeInteger(Number(bill.amount_cents)) || !bill.currency) {
      return '<p class="muted">' + (sheet ? window.cargoTicket.sheetNotice() : tr('Счёт ещё не выставлен','暂未出账')) + '</p>';
    }
    const paid = count(bill.paid_cents), due = Math.max(0, Number(bill.amount_cents) - paid);
    const title = due ? (paid ? tr('Оплачено частично','部分付款') : tr('К оплате','待付款')) : tr('Оплачено','已付清');
    let result = '<div class="bill-meta"><b class="badge" data-tone="' + (due ? 'warning' : 'positive') + '">' + title
      + '</b><span>' + tr('Сумма ','应付 ') + money(bill.amount_cents / 100, bill.currency)
      + '</span><span>' + tr('Оплачено ','已付 ') + money(paid / 100, bill.currency) + '</span></div>';
    if (!due) return result;
    const alternatives = ['USD','CNY','RUB'].filter(code => code !== bill.currency
      && /^\d+(?:\.\d+)?$/.test(String(equivalents?.[code])) && Number.isFinite(+equivalents[code]) && +equivalents[code] > 0);
    result += '<div class="due-row"><div><small>' + tr('Остаток к оплате','剩余待付') + '</small><div class="amounts"><strong>'
      + money(due / 100, bill.currency) + '</strong>' + alternatives.map(code => '<span>' + tr('или ','或 ')
        + '<b>' + money(equivalents[code], code) + '</b></span>').join('') + '</div></div>' + paymentLink() + '</div>';
    return result;
  }

  let mode = '', offset = 0, query = '', active = 0, revision = 0;
  function reset() {
    ++revision;
    window.ticketKit.close();
    mode = query = '';
    offset = active = 0;
    host('messages').replaceChildren();
    host('tickets').replaceChildren();
  }
  const navigate = (view, id = 0) => {
    reset();
    if (!['tickets', 'messages'].includes(view)) return;
    mode = view;
    active = id;
    refresh();
  };
  function searchForm() {
    const placeholder = tr('Номер груза или трек-номер', '货号或快递单号');
    return '<form class="bill-search"><input type="search" name="q" value="' + html(query)
      + '" maxlength="80" placeholder="' + placeholder + '" aria-label="' + placeholder + '">'
      + '<button class="btn primary">' + tr('Найти','查询') + '</button>'
      + (query ? action('clear', tr('Сбросить','重置')) : '') + '</form>';
  }
  function renderRow(row) {
    if (mode === 'messages') {
      if (row.kind === 'photo_expiring' && Number(row.parcel) > 0) {
        const expiry = time(row.expires_at);
        const available = !row.expires_at || Date.parse(row.expires_at) > Date.now();
        const body = available ? tr(row.message_ru,row.message_zh) : tr('Срок хранения истёк.','照片保留期已到。');
        return '<article class="message-line photo-reminder"><span class="badge" data-tone="warning">' + (available ? label(row.kind) : tr('Фотографии','货件照片'))
          + '</span><div><button type="button" class="text-button" data-package="' + Number(row.parcel) + '">' + html(row.label)
          + ' · ' + tr('К фотографиям','查看照片') + ' ›</button><p>' + html(body || (tr('Скачайте фотографии до ','请在以下时间前下载照片 ') + expiry))
          + '</p></div><time>' + time(row.at) + '</time></article>';
      }
      const link = row.ticket ? action('ticket',row.label,row.ticket,'text-button') : row.parcel
        ? '<button type="button" class="text-button" data-package="' + Number(row.parcel) + '">' + html(row.label) + '</button>'
        : html(row.label);
      return '<article class="message-line"><span class="badge">' + (row.kind==='dispatched' ? tr('Скан на отправку','已扫出库') : label(row.kind)) + '</span><div>' + link
        + (row.ticket && tr(row.message_ru,row.message_zh) ? '<p>' + html(tr(row.message_ru,row.message_zh)) + '</p>' : '')
        + '</div><time>' + time(row.at) + '</time></article>';
    }
    return '<article class="surface bill-row"><header><div>' + action('ticket', row.ticket_number || row.customer_code, row.id, 'text-button')
      + '<time>' + time(row.created_at) + '</time></div>' + action('ticket',tr('Подробнее','货号详情'),row.id) + '</header>'
      + '<p class="muted">' + (window.cargoDispatchLabel?.(row) || label(row.status)) + ' · ' + tr('Заявлено ','申请 ') + count(row.requested)
      + ' · ' + tr('Добавлено складом ','仓库补入 ') + count(row.total - row.requested)
      + ' · ' + tr('Отсканировано ','已扫出库 ') + count(row.sent) + ' / ' + count(row.total)
      + '</p>' + window.cargoTicket.summary(row,false) + '<div class="bill-body">' + invoice(row, row.equivalents, row.status === 'cancelled', window.cargoTicket.hasSheet(row)) + '</div></article>';
  }
  function renderList(data) {
    const tickets = mode === 'tickets';
    const rows = data.rows.slice(0,30).map(renderRow).join('');
    const more = data.rows.length > 30 || data.hasMore || offset + 30 < data.total;
    const empty = query ? tr('Ничего не найдено. Проверьте номер.', '未找到相关记录，请核对单号。')
      : tickets ? tr('После оформления отправки здесь появятся счета.', '申请发货后，可以在这里查看货号和账单。')
        : tr('Уведомлений пока нет', '暂无消息');
    return (tickets ? searchForm() : '') + '<div class="' + (tickets ? 'bill-list' : 'surface message-list') + '">'
      + (rows || '<div class="surface empty">' + empty + '</div>') + '</div><footer class="pager">'
      + (offset ? action('prev',tr('Назад','上一页')) : '') + (more ? action('next',tr('Далее','下一页')) : '') + '</footer>';
  }
  function manifest(detail, balance, statement) {
    const s = detail.shipment, items = detail.items || [];
    const quotes = new Map((statement?.items || []).map(i => [i.tracking_number, i]));
    const supplements = items.filter(i => i.source === 'warehouse').length;
    const sent = items.filter(i => i.scanned_at || i.dispatched_at).length;
    const summary = [[tr('Заявлено','客户申报'), items.length - supplements], [tr('Добавлено складом','仓库补入'), supplements],
      [tr('Отсканировано','已扫出库'),sent], [tr('Не отсканировано','未扫描'),items.length - sent]];
    const tools = action('csv', tr('Скачать CSV','下载清单'), active);
    const rows = items.map(i => {
      const q = quotes.get(i.tracking_number) || {};
      const source = label(i.source_reason || i.source || 'customer');
      const scanned = i.scanned_at || i.dispatched_at;
      return '<article class="manifest-line"><div><button class="text-button" data-package="' + Number(i.id) + '">'
        + html(i.tracking_number) + '</button>'+window.parcelCheck.badge(i)+'<br><small>' + source + '</small></div><div><small>' + tr('Приёмка ','入库 ')
        + time(i.received_at) + '</small><br><small>' + (scanned ? tr('Скан на отправку ','出库扫码 ') + time(scanned)
          : s.status === 'cancelled' ? label('cancelled') : tr('Не отсканировано','未扫描')) + '</small></div><div>'
        + html(q.weight_kg ?? i.weight_kg ?? '—') + tr(' кг',' 公斤') + '<br><b>'
        + (q.amount == null ? tr('Нет оценки','暂未报价') : html(q.amount) + ' ' + html(q.currency)) + '</b></div></article>';
    }).join('');
    const bill = balance ? invoice(balance.bill, balance.equivalents, s.status === 'cancelled', !!detail.quoteSheet && !detail.quoteSheet.needsRefresh)
      : '<div class="bill-meta">' + tr('Счёт недоступен.', '暂时无法读取账单。') + action('retry', tr('Повторить','重试')) + '</div>';
    return back() + '<article class="surface bill-row"><header><div><h2>' + html(s.ticket_number || s.customer_code)
      + '</h2><time>' + time(s.created_at) + '</time></div><span class="badge">' + (window.cargoDispatchLabel?.(s) || label(s.status)) + '</span></header>'
      + window.cargoTicket.steps(s) + '<div class="bill-body">' + bill + '</div>' 
      + window.ticketKit.files(detail) + '</article>'
      + '<section class="surface manifest"><div class="manifest-title"><h2>' + tr('Состав отправки','货件清单') + '</h2>' + tools
      + '</div><p class="muted">' + tr('Оценки по посылкам предварительные. К оплате — сумма по счёту.', '单件报价仅供参考，费用以整票账单为准。')
      + '</p><div class="ticket-summary">' + summary.map(([name,n]) => '<div>' + name + '<b>' + n + '</b></div>').join('')
      + '</div>' + (rows || '<p class="empty">' + tr('Нет посылок','暂无货件') + '</p>') + '</section>';
  }

  async function refresh() {
    if (!mode || window.cargoForwarder?.child && mode !== 'messages') return;
    const target = host(mode), token = ++revision;
    target.innerHTML = '<p class="surface empty" role="status">' + tr('Загрузка…','加载中…') + '</p>';
    try {
      let content, paymentData;
      if (active) {
        const id = active;
        const [detail, balance, statement] = await Promise.all([
          api.center({id, detail:true}), api.center({id}).catch(() => null), api.shipmentStatement(id).catch(() => null)
        ]);
        if (token !== revision) return;
        paymentData = balance;
        content = manifest(detail, balance, statement);
      } else {
        const data = await api.center({mode, offset, query});
        if (token !== revision) return;
        content = renderList(data);
      }
      target.innerHTML = content;
      if (active) window.ticketKit.mount(target,paymentData);
    } catch {
      if (token !== revision) return;
      target.innerHTML = (active ? back() : '') + '<div class="surface empty" role="alert">'
        + tr('Не удалось загрузить данные. Проверьте соединение.', '加载失败，请检查网络连接。') + ' '
        + action('retry', tr('Повторить','重试')) + '</div>';
    }
  }
  function changePage() {
    window.scrollTo({ top:0 });
    refresh();
  }
  async function execute(button) {
    const {cc:task, id} = button.dataset;
    if (task === 'csv' || task === 'pay') {
      button.disabled = true;
      button.parentElement.querySelector('.action-error')?.remove();
      try {
        if (task === 'csv') await api.exportShipment({id:Number(id), type:'statement', language:chinese() ? 'zh' : 'ru'});
        else await api.paymentContact();
      } catch {
        if (button.isConnected) {
          const error = document.createElement('small');
          error.className = 'action-error';
          error.role = 'alert';
          error.textContent = task === 'pay'
            ? tr('Напишите в Telegram: @cargo1226','请通过 Telegram 联系 @cargo1226')
            : tr('Не удалось сохранить файл.', '文件保存失败。');
          button.after(error);
        }
      } finally { button.disabled = false; }
      return;
    }
    if (task === 'ticket') active = Number(id);
    if (task === 'back') active = 0;
    if (task === 'prev') offset = Math.max(0, offset - 30);
    if (task === 'next') offset += 30;
    if (task === 'clear') { offset = 0; query = ''; }
    changePage();
  }
  host('tickets').addEventListener('submit', event => {
    event.preventDefault();
    query = event.target.elements.q.value.trim();
    offset = 0;
    changePage();
  });
  for (const target of [host('tickets'),host('messages')]) {
    target.addEventListener('click', event => {
      const button = event.target.closest('[data-cc]');
      if (button && !button.disabled) void execute(button);
    });
  }
  window.customerCenter = {navigate, reset, refresh};
})();
