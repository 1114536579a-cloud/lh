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
    received:['На складе','已入库'], dispatched:['Отправлено','已出库'],
    photo_expiring:['Срок хранения фото','照片即将到期'],
    exception:['Требует внимания','异常'], case:['Обращение по посылке','异常处理'],
    quote:['Оценка посылки','包裹报价'], sheet:['Расчёт по партии','整票报价图'],
    bill:['Счёт обновлён','账单更新'], inspection:['Проверка','验货'], packed:['Упаковано','已打包'],
    requested:['Заявка принята','已申请'], processing:['В работе','处理中'], cancelled:['Отменено','已取消'],
    missed_intake:['Без приёмки','漏入库补发'], pool:['Из пула склада','单号池补入'],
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
  function invoice(bill, equivalents, cancelled) {
    if (cancelled) return '<p class="muted">' + label('cancelled') + '</p>';
    if (bill?.amount_cents == null || !Number.isSafeInteger(Number(bill.amount_cents)) || !bill.currency) {
      return '<p class="muted">' + tr('Счёт ещё не выставлен','暂未出账') + '</p>';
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
      return '<article class="message-line"><span class="badge">' + label(row.kind) + '</span><div>' + link
        + '</div><time>' + time(row.at) + '</time></article>';
    }
    return '<article class="surface bill-row"><header><div>' + action('ticket', row.ticket_number || row.customer_code, row.id, 'text-button')
      + '<time>' + time(row.created_at) + '</time></div>' + action('ticket',tr('Подробнее','货号详情'),row.id) + '</header>'
      + '<p class="muted">' + label(row.status) + ' · ' + tr('Заявлено ','申请 ') + count(row.requested)
      + ' · ' + tr('Добавлено складом ','仓库补入 ') + count(row.total - row.requested)
      + ' · ' + tr('Отправлено ','已出库 ') + count(row.sent) + ' / ' + count(row.total)
      + '</p><div class="bill-body">' + invoice(row, row.equivalents, row.status === 'cancelled') + '</div></article>';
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
      [tr('Отправлено','已出库'),sent], [tr('Не отправлено','未出库'),items.length - sent]];
    const tools = action('csv', tr('Скачать CSV','下载清单'), active) + (detail.quoteSheet
      ? '<button type="button" class="btn subtle" data-sheet="' + active + '">' + tr('Расчёт по партии','查看报价图') + '</button>' : '');
    const rows = items.map(i => {
      const q = quotes.get(i.tracking_number) || {};
      const source = label(i.source_reason || i.source || 'customer');
      const scanned = i.scanned_at || i.dispatched_at;
      return '<article class="manifest-line"><div><button class="text-button" data-package="' + Number(i.id) + '">'
        + html(i.tracking_number) + '</button><br><small>' + source + '</small></div><div><small>' + tr('Приёмка ','入库 ')
        + time(i.received_at) + '</small><br><small>' + (scanned ? tr('Отправка ','出库 ') + time(scanned)
          : s.status === 'cancelled' ? label('cancelled') : tr('Не отправлено','未出库')) + '</small></div><div>'
        + html(q.weight_kg ?? i.weight_kg ?? '—') + tr(' кг',' 公斤') + '<br><b>'
        + (q.amount == null ? tr('Нет оценки','暂未报价') : html(q.amount) + ' ' + html(q.currency)) + '</b></div></article>';
    }).join('');
    const bill = balance ? invoice(balance.bill, balance.equivalents, s.status === 'cancelled')
      : '<div class="bill-meta">' + tr('Счёт недоступен.', '暂时无法读取账单。') + action('retry', tr('Повторить','重试')) + '</div>';
    return back() + '<article class="surface bill-row"><header><div><h2>' + html(s.ticket_number || s.customer_code)
      + '</h2><time>' + time(s.created_at) + '</time></div><span class="badge">' + label(s.status) + '</span></header>'
      + '<div class="bill-body">' + bill + '</div></article>'
      + '<section class="surface manifest"><div class="manifest-title"><h2>' + tr('Состав отправки','货件清单') + '</h2>' + tools
      + '</div><p class="muted">' + tr('Оценки по посылкам предварительные. К оплате — сумма по счёту.', '单件报价仅供参考，费用以整票账单为准。')
      + '</p><div class="ticket-summary">' + summary.map(([name,n]) => '<div>' + name + '<b>' + n + '</b></div>').join('')
      + '</div>' + (rows || '<p class="empty">' + tr('Нет посылок','暂无货件') + '</p>') + '</section>';
  }

  async function refresh() {
    if (!mode) return;
    const target = host(mode), token = ++revision;
    target.innerHTML = '<p class="surface empty" role="status">' + tr('Загрузка…','加载中…') + '</p>';
    try {
      let content;
      if (active) {
        const id = active;
        const [detail, balance, statement] = await Promise.all([
          api.center({id, detail:true}), api.center({id}).catch(() => null), api.shipmentStatement(id).catch(() => null)
        ]);
        if (token !== revision) return;
        content = manifest(detail, balance, statement);
      } else {
        const data = await api.center({mode, offset, query});
        if (token !== revision) return;
        content = renderList(data);
      }
      target.innerHTML = content;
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
