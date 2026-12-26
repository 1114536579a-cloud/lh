'use strict';

const { app, BrowserWindow, ipcMain, session, shell, Notification, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const poolReview = process.env.LH_POOL_REVIEW === '1';
const baseUrl = poolReview ? (process.env.LH_SHEET_DEMO === '1' ? 'http://127.0.0.1:18746' : 'http://127.0.0.1:18742') : 'https://www.lihui-cargo.ru';
const partition = poolReview ? 'persist:lh-client-pool-review' : 'persist:lh-client';
const page = path.join(__dirname, 'app.html');
const dataDir = () => {
  if (poolReview) return path.join(app.getPath('temp'), 'lh-package-pool-review', 'client');
  return process.platform === 'win32'
    ? path.join(path.dirname(process.execPath), 'data')
    : path.join(app.getPath('appData'), 'LiHui Cargo');
};
const cacheFile = () => path.join(dataDir(), 'client-cache.json');
// Credentials are per OS user and survive an installer replacing its own files.
// Keep the parcel cache and the independent warehouse application untouched.
const loginDir = !poolReview && process.platform==='win32'
  ? path.join(app.getPath('appData'),'Cargo-1226','customer')
  : dataDir();

let win, verifiedUser;
let clientLanguage = 'ru';
let sessionRevision = 0;
let loadPromise;
const unavailable = { operations: false, cases: false, search: false, statements: false };

function trusted(event) {
  return win && event.sender === win.webContents && event.senderFrame === event.sender.mainFrame
    && event.senderFrame.url === pathToFileURL(page).href;
}

class ApiError extends Error {
  constructor(status, message = '', payload) {
    super('LHHTTP:' + status + ':' + message);
    this.status = status;
    this.payload = payload;
  }
}

// Coalesce duplicate reads only while in flight. Never retain a response after
// completion or share it across a write or a login revision.
const currentReads=new Map();
function api(route, options={}) {
  const method=options.method||'GET';
  if(method!=='GET'){
    currentReads.clear();
    return requestOnce(route,options).finally(()=>currentReads.clear());
  }
  if(!/^(dashboard|packages|shipments|notifications|workflow-capabilities|shipment-cases|center)(\?|$)/.test(route))return requestOnce(route,options);
  const key=sessionRevision+'|'+route;
  if(currentReads.has(key))return currentReads.get(key).then(row=>structuredClone(row));
  const job=requestOnce(route,options).finally(()=>{if(currentReads.get(key)===job)currentReads.delete(key)});
  currentReads.set(key,job);
  return job;
}
async function requestOnce(route, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await session.fromPartition(partition).fetch(baseUrl + '/api/' + route, {
      method, headers: { 'content-type': 'application/json' }, credentials: 'include', cache:'no-store', redirect:'error',
      signal: AbortSignal.timeout(18_000),
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
  } catch {
    throw new ApiError(0, 'NetworkError');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, payload?.error || '', payload);
  if (!payload || typeof payload !== 'object') throw new ApiError(502);
  return payload;
}

function readCache() {
  try { return JSON.parse(fs.readFileSync(cacheFile(), 'utf8')); }
  catch { return null; }
}

function saveCache(value) {
  try {
    fs.mkdirSync(dataDir(), { recursive: true });
    const staging = cacheFile() + '.tmp';
    fs.writeFileSync(staging, JSON.stringify(value, null, 2), { mode: 0o600 });
    fs.renameSync(staging, cacheFile());
  } catch {
    // A cache write failure must not turn a successful sync into stale data.
  }
}

function verifyCustomer(response) {
  if (response.user?.role !== 'customer' || !response.user.id) throw new Error('CUSTOMER_REQUIRED');
  verifiedUser = response.user;
  return response;
}

function requireCustomer() {
  if (!verifiedUser) throw new ApiError(401);
  return verifiedUser;
}

function sessionChanged() {
  sessionRevision++;
  verifiedUser = null;
  loadPromise = undefined;
}

async function secureLoad() {
  const owner = requireCustomer(), revision = sessionRevision;
  const cached = readCache();
  const previous = cached?.account?.user?.id === owner.id ? cached : null;
  try {
    // Check the account first so old snapshots cannot be displayed for another session.
    const account = await api('me');
    if (sessionRevision !== revision || account.user?.id !== owner.id || account.user.role !== 'customer') {
      throw new ApiError(401);
    }
    const [results, notices] = await Promise.all([
      Promise.allSettled(account.user.isChild
        ? [api('dashboard'), api('packages'), {shipments:[],total:0}, unavailable]
        : [api('dashboard'), api('packages'), api('shipments'), workflowCapabilities()]),
      api('notifications').catch(() => null)
    ]);
    const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
    const identityError = failures.find(error => error?.status === 401 || error?.status === 403);
    if (identityError) throw identityError;
    if (failures.length) throw failures[0];
    if (sessionRevision !== revision) throw new ApiError(401);
    const [dashboard, packages, shipments, workflow] = results.map(result => result.value);
    const oldStatus = new Map((previous?.packages?.packages || []).map(item => [item.id, item.status]));
    const changes = (packages.packages || []).filter(item => oldStatus.has(item.id) && oldStatus.get(item.id) !== item.status)
      .map(item => ({ id: item.id, tracking: item.tracking_number, from: oldStatus.get(item.id), to: item.status }));
    const value = { dashboard, packages, shipments, workflow, account, changes, offline: false, syncedAt: new Date().toISOString() };
    verifiedUser = account.user;
    saveCache(value);
    // Do not persist photo reminders or image bytes in the offline snapshot.
    const photoAlerts = Array.isArray(notices?.notifications) ? notices.notifications.filter(row =>
      row?.event_type === 'photo_expiring' && Number.isSafeInteger(+row.package_id) && +row.package_id > 0
    ) : [];
    return { ...value, photoAlerts };
  } catch (error) {
    if (sessionRevision !== revision) throw new ApiError(401);
    if (error?.status === 401 || error?.status === 403) {
      sessionChanged();
      throw error;
    }
    if (previous && (error?.status === 0 || error?.status >= 500)) {
      return { ...previous, changes: [], offline: true, error: error.message };
    }
    throw error;
  }
}

function getSnapshot() {
  if (!loadPromise) {
    const pending = secureLoad().finally(() => { if (loadPromise === pending) loadPromise = undefined; });
    loadPromise = pending;
  }
  return loadPromise;
}

function recordId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400);
  return id;
}

async function workflowCapabilities() {
  try {
    const response = await api('workflow-capabilities');
    return Object.fromEntries(Object.keys(unavailable).map(key => [key, response[key] === true]));
  } catch (error) {
    if (error.status === 404) return unavailable;
    throw error;
  }
}

function searchQuery(input, stages) {
  const params = new URLSearchParams({ page: '1' });
  const query = String(input?.q || '').trim().slice(0, 80);
  if (query) params.set('q', query);
  if (input?.status === 'quoted' && stages.includes('requested')) params.set('quoted', '1');
  if (stages.includes(input?.status)) params.set('status', input.status);
  for (const key of ['from', 'to']) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(input?.[key] || '')) params.set(key, input[key]);
  }
  const offset = Number(input?.offset);
  if (Number.isSafeInteger(offset) && offset >= 0) params.set('offset', String(offset));
  return params.toString();
}

async function shipmentDetail(id) {
  const idText = recordId(id);
  try { return await api('operations/shipments/' + idText); }
  catch (error) {
    if (error.status !== 404) throw error;
    return api('shipments/' + idText);
  }
}

async function quoteMetadata(id) {
  if (requireCustomer().isChild) throw new ApiError(403);
  const { sheet } = await api('shipments/' + id + '/quote-sheet');
  if (!sheet) return null;
  const url = '/api/shipments/' + id + '/quote-sheet/' + recordId(sheet.id) + '/image';
  if (sheet.url !== url || !sheet.ticketNumber || sheet.customerCode !== requireCustomer().customerCode) {
    throw new ApiError(403);
  }
  return sheet;
}

async function customerShipmentDetail(value) {
  const id = recordId(value);
  const revision = sessionRevision;
  if (requireCustomer().isChild) throw new ApiError(403);
  const result = await shipmentDetail(id);
  if (result.shipment.ticket_number && result.quoteSheet === undefined) {
    try {
      result.quoteSheet = await quoteMetadata(id);
    } catch (error) {
      if ([401, 403].includes(error.status)) throw error;
      // Older installations have no sheet endpoint. Other errors should still leave parcel details accessible.
      if (error.status !== 404) result.quoteUnavailable = true;
    }
  }
  if (sessionRevision !== revision) throw new ApiError(401);
  return result;
}

async function quoteSheetImage(value, saveId) {
  const revision = sessionRevision;
  const id = recordId(value);
  const sheet = await quoteMetadata(id);
  if (!sheet || (saveId !== undefined && recordId(saveId) !== Number(sheet.id))) throw new ApiError(404);
  const response = await session.fromPartition(partition).fetch(baseUrl + sheet.url, {
    credentials: 'include', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(18_000)
  });
  if (!response.ok) throw new ApiError(response.status);
  const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const limit = 8 * 1024 * 1024;
  if (!['image/png', 'image/jpeg'].includes(mime) || Number(response.headers.get('content-length')) > limit) {
    throw new ApiError(502);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > limit) throw new ApiError(502);
  if (sessionRevision !== revision) throw new ApiError(401);
  if (saveId === undefined) return { sheet, data: 'data:' + mime + ';base64,' + bytes.toString('base64') };

  const extension = mime === 'image/png' ? 'png' : 'jpg';
  const ticket = (sheet.originalTicket || sheet.ticketNumber).replace(/[^A-Za-z0-9А-Яа-яЁё_-]/g, '_').slice(0, 50);
  const chosen = await dialog.showSaveDialog(win, {
    defaultPath: 'Cargo-1226-' + ticket + '-' + sheet.id + '.' + extension,
    filters: [{ name: extension.toUpperCase(), extensions: [extension] }]
  });
  if (chosen.canceled || !chosen.filePath) return { saved: false };
  if (sessionRevision !== revision) throw new ApiError(401);
  const suffix = '.' + extension;
  const filePath = chosen.filePath.toLowerCase().endsWith(suffix) ? chosen.filePath : chosen.filePath + suffix;
  await fs.promises.writeFile(filePath, bytes);
  return { saved: true };
}

const csvLabel = {
  mark: ['Номер клиента', '客户唛头'],
  ticket: ['Номер груза', '货号'],
  number: ['Трек-номер', '快递单号'],
  box: ['Коробка', '箱号'],
  goods: ['Описание', '货物'],
  status: ['Статус посылки', '货件状态'],
  weight: ['Вес, кг', '重量（公斤）'],
  arrived: ['Приёмка', '入库时间'],
  scanned: ['Выходное сканирование', '出库扫码时间'],
  boxScanned: ['Сканирование в коробку', '装箱扫码时间'],
  amount: ['Сумма', '费用'],
  currency: ['Валюта', '币种'],
  total: ['Итого по валюте', '按币种合计'],
  source: ['Источник', '来源'],
};
const csvPackageStatus = {
  submitted: ['Номер добавлен', '客户已添加'],
  in_transit: ['В пути', '运输中'],
  arrived: ['На складе', '已到仓'],
  received: ['Принято', '仓库已签收'],
  inspection: ['На проверке', '检查中'],
  waiting_consolidation: ['Ожидает упаковки', '等待合箱'],
  packed: ['Упаковано', '已打包'],
  dispatched: ['Покинуло склад', '已出库'],
  completed: ['Завершено', '已完成'],
  exception: ['Требует внимания', '异常待处理'],
};
const csvDispatchPhase = new Map([
  ['scanning', ['Сверка на складе','待仓库确认']], ['consolidating',['Консолидация','正在合箱']],
  ['completed',['Отправлено','发货完成']], ['in_transit',['В пути','运输中']]
]);
const csvSources = {
  customer: ['Клиент', '客户申请'],
  warehouse: ['Склад', '仓库补录'],
  pool: ['Пул склада', '仓库从单号池补入'],
  missed_intake: ['Без отдельной приёмки', '无入库扫码记录'],
};

function escapeCsv(value) {
  // Keep numeric cells numeric. Prevent customer-supplied text from becoming a spreadsheet formula.
  let text = String(value ?? '');
  if (typeof value !== 'number' && (/^\s*[=+\-@＝＋－＠]/u.test(text) || /^[\t\r\n]/.test(text))) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

async function exportShipment(input) {
  const id = recordId(input?.id);
  const isStatement = input?.type === 'statement';
  const pair = input?.language === 'zh' ? 1 : 0;
  const result = isStatement ? await api('shipments/' + id + '/statement') : await shipmentDetail(id);
  const { shipment, items = [] } = result;
  const scanLabel = shipment.operations_enabled ? 'boxScanned' : 'scanned';
  const fields = isStatement
    ? ['mark', 'ticket', 'number', 'goods', 'weight', 'source', 'arrived', scanLabel, 'amount', 'currency']
    : ['mark', 'ticket', 'number', 'box', 'goods', 'status', 'weight', 'source', 'arrived', scanLabel];
  const rows = items.map(item => {
    const source = csvSources[item.source_reason || item.source]?.[pair] || '';
    const arrival = item.received_at || item.arrived_at || '';
    const result = [shipment.customer_code, shipment.ticket_number, item.tracking_number];
    if (isStatement) {
      result.push(item.description, item.weight_kg, source, arrival, item.scanned_at, item.amount, item.currency);
    } else {
      const phase = item.status === 'dispatched' && item.scanned_at && shipment.status !== 'cancelled'
        ? csvDispatchPhase.get(item.dispatch_phase || shipment.dispatch_phase) : null;
      result.push(item.box_code, item.description, (phase || csvPackageStatus[item.status])?.[pair] || '',
        item.weight_kg, source, arrival, item.scanned_at);
    }
    return result;
  });
  if (isStatement) {
    for (const entry of result.totals || []) {
      rows.push(['', '', '', csvLabel.total[pair], '', '', '', '', entry.amount, entry.currency]);
    }
  }
  const csv = '\uFEFF' + [fields.map(key => csvLabel[key][pair]), ...rows].map(row => row.map(escapeCsv).join(',')).join('\r\n');
  const code = String(shipment.ticket_number || 'shipment-' + id).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60);
  const chosen = await dialog.showSaveDialog(win, {
    defaultPath: 'LiHui-' + code + (isStatement ? '-fees' : '-parcels') + '.csv',
    filters: [{ name: 'CSV', extensions: ['csv'] }]
  });
  if (chosen.canceled || !chosen.filePath) return { saved: false };
  const filePath = /\.csv$/i.test(chosen.filePath) ? chosen.filePath : chosen.filePath + '.csv';
  await fs.promises.writeFile(filePath, csv, 'utf8');
  return { saved: true };
}

function handle(name, callback, authenticated = true) {
  ipcMain.handle(name, async (event, ...args) => {
    if (!trusted(event)) throw new ApiError(403);
    if (authenticated) requireCustomer();
    return callback(...args);
  });
}

async function clearSessionCookie() {
  const jar=session.fromPartition(partition).cookies;
  await jar.remove(baseUrl, 'lh_session');
  await jar.flushStore?.();
}

const parcelPhotoExtensions = { 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp', 'image/avif':'avif', 'image/gif':'gif', 'image/bmp':'bmp' };
async function parcelPhoto(id, revision) {
  if (revision !== sessionRevision) throw new ApiError(401);
  const url = baseUrl + '/api/photos/' + recordId(id);
  const response = await session.fromPartition(partition).fetch(url, {
    credentials:'include', cache:'no-store', redirect:'error', signal:AbortSignal.timeout(30_000)
  });
  if (!response.ok) throw new ApiError(response.status);
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const limit = 15 * 1024 * 1024;
  if (!Object.hasOwn(parcelPhotoExtensions,type) || Number(response.headers.get('content-length')) > limit) throw new ApiError(502);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > limit) throw new ApiError(502);
  if (revision !== sessionRevision) throw new ApiError(401);
  return {type, bytes};
}

// ZIP store: photos are already compressed. Keep original bytes and extension.
function parcelZip(){
 const table=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?(i>>>1)^0xedb88320:i>>>1;return i});
 const files=[],directory=[];let size=0,ds=0;
 function head(n,values){
  const buf=new Uint8Array(n),v=new DataView(buf.buffer);let o=0;
  for(const val of values){if(Array.isArray(val)){v.setUint32(o,val[0],true);o+=4}else{v.setUint16(o,val,true);o+=2}}
  return buf;
 }
 return {
  add(id,mime,bytes){
   const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif','image/bmp':'bmp'})[mime];
   if(!ext||!Number.isSafeInteger(id)||id<=0||!bytes.length||size+bytes.length>268435456||files.length>=3*65534)throw Error('archive');
   const name=new TextEncoder().encode('photo-'+String(files.length/3+1).padStart(3,'0')+'-'+id+'.'+ext);
   let crc=0xffffffff;for(let i=0;i<bytes.length;i++)crc=table[(crc^bytes[i])&255]^(crc>>>8);
   const dt=new Date(),fields=[20,0,0,(dt.getHours()<<11)|(dt.getMinutes()<<5)|(dt.getSeconds()>>1),((dt.getFullYear()-1980)<<9)|((dt.getMonth()+1)<<5)|dt.getDate(),[(~crc)>>>0],[bytes.length],[bytes.length],name.length,0];
   files.push(head(30,[[0x04034b50],...fields]),name,bytes);
   directory.push(head(46,[[0x02014b50],20,...fields,0,0,0,[0],[size]]),name);
   size+=30+name.length+bytes.length;ds+=46+name.length;
  },
  finish(){
   const n=files.length/3;if(!n)throw Error('empty');
   return [...files,...directory,head(22,[[0x06054b50],0,0,n,n,[ds],[size],0])];
  }
 };
}


async function saveGallery(input) {
  const revision=sessionRevision,id=recordId(input?.id);
  if(!Array.isArray(input.ids)||!input.ids.length)throw new ApiError(400);
  const photos=(await api('packages/'+id+'/photos')).photos;
  if(!photos?.length||input.ids.length!==photos.length||!photos.every((photo,i)=>photo.id===input.ids[i]))throw new ApiError(409);
  if(revision!==sessionRevision)throw new ApiError(401);
  const {canceled,filePath}=await dialog.showSaveDialog(win,{defaultPath:'Cargo-1226-'+id+'.zip',filters:[{name:'ZIP',extensions:['zip']}]});
  if(canceled||!filePath)return {saved:false};
  const zip=parcelZip();
  for(const ph of photos){
    const {bytes,type}=await parcelPhoto(ph.id,revision);
    zip.add(recordId(ph.id),type,bytes);
  }
  if(revision!==sessionRevision)throw new ApiError(401);
  const name=/\.zip$/i.test(filePath)?filePath:filePath+'.zip';
  await fs.promises.writeFile(name,zip.finish(),{flag:name===filePath?'w':'wx'});
  return {saved:true};
}
async function saveParcelPhoto(input) {
  const id = recordId(input), revision = sessionRevision;
  const {type, bytes} = await parcelPhoto(id, revision);
  const ext = parcelPhotoExtensions[type];
  const chosen = await dialog.showSaveDialog(win, {
    defaultPath:'Cargo-1226-photo-' + id + '.' + ext,
    filters:[{name:ext.toUpperCase(), extensions:[ext]}]
  });
  if (chosen.canceled || !chosen.filePath) return { saved:false };
  if (revision !== sessionRevision) throw new ApiError(401);
  const suffix = '.' + ext;
  const filePath = chosen.filePath.toLowerCase().endsWith(suffix) ? chosen.filePath : chosen.filePath + suffix;
  // Ask before replacement via the system dialog. Never silently replace an appended path.
  await fs.promises.writeFile(filePath, bytes, { flag: filePath === chosen.filePath ? 'w' : 'wx' });
  return { saved:true };
}

async function packageDetail(id) {
  const revision = sessionRevision;
  const root = 'packages/' + recordId(id);
  const [detail, gallery, quote] = await Promise.all([api(root), api(root + '/photos'), api(root + '/quote')]);
  await loadPhotoBytes(gallery, revision);
  return { detail, gallery, quote };
}

async function loadPhotoBytes(gallery, revision) {
  if (revision !== sessionRevision) throw new ApiError(401);
  const photos = gallery.photos || [];
  for (let i=0; i<photos.length; i+=3) {
    await Promise.allSettled(photos.slice(i,i+3).map(async photo => {
      if (photo.url !== '/api/photos/' + recordId(photo.id)) return;
      const {type,bytes} = await parcelPhoto(photo.id, revision);
      photo.data = 'data:' + type + ';base64,' + bytes.toString('base64');
    }));
    if (revision !== sessionRevision) throw new ApiError(401);
  }
  return gallery;
}

async function addTrackingNumbers(input) {
  const revision = sessionRevision;
  const numbers = Array.isArray(input?.trackingNumbers)
    ? [...new Set(input.trackingNumbers.map(number => typeof number === 'string' ? number.trim().toUpperCase() : ''))]
    : [];
  if (!numbers.length || numbers.length > 100 || numbers.some(number => number.length < 5 || number.length > 80 || /\s/.test(number))) {
    throw new ApiError(400, 'Проверьте номера отправлений');
  }
  const added = [];
  const duplicates = [];
  let matchedCount = 0;
  // Older servers accept only 50 and silently truncate larger requests.
  for (let start = 0; start < numbers.length; start += 50) {
    const chunk = numbers.slice(start, start + 50);
    if (revision !== sessionRevision) throw new ApiError(401);
    let response;
    try {
      response = await api('packages', { method: 'POST', body: { ...input, trackingNumbers: chunk,...(Array.isArray(input.inspectionNumbers)?{inspectionNumbers:input.inspectionNumbers.filter(n=>chunk.includes(n))}:{}) } });
    } catch (error) {
      if (revision !== sessionRevision) throw new ApiError(401);
      if (error.status === 409 && Array.isArray(error.payload?.duplicates)) {
        response = error.payload;
      } else {
        return { added, duplicates, matchedCount, unconfirmed: numbers.slice(start), error: error.message };
      }
    }
    if (revision !== sessionRevision) throw new ApiError(401);
    const chunkNumbers = new Set(chunk);
    const chunkAdded = Array.isArray(response.added)
      ? response.added.filter(item => chunkNumbers.has(item?.trackingNumber))
      : [];
    const acknowledged = new Set(chunkAdded.map(item => item.trackingNumber));
    const chunkDuplicates = Array.isArray(response.duplicates)
      ? [...new Set(response.duplicates)].filter(number => chunkNumbers.has(number) && !acknowledged.has(number))
      : [];
    added.push(...chunkAdded);
    duplicates.push(...chunkDuplicates);
    matchedCount += Number.isSafeInteger(response.matchedCount)
      ? Math.min(chunkAdded.length, Math.max(0, response.matchedCount))
      : chunkAdded.filter(item => item.matchedPool).length;
    const unconfirmed = chunk.filter(number => !acknowledged.has(number) && !chunkDuplicates.includes(number));
    if (unconfirmed.length) {
      return { added, duplicates, matchedCount, unconfirmed: unconfirmed.concat(numbers.slice(start + 50)), error: 'LHHTTP:502:' };
    }
  }
  return { added, duplicates, matchedCount, unconfirmed: [] };
}

// Construct image paths from typed IDs only. No arbitrary URL, renderer-selected
// filename or offline copy of a QR is accepted.
async function ticketImage(input) {
  if (requireCustomer().isChild) throw new ApiError(403);
  const revision = sessionRevision;
  const id = recordId(input?.id), qr = input.kind === 'qr';
  if (qr ? typeof input.methodId !== 'string' || !/^[a-f0-9]{32}$/.test(input.methodId) || input.save : input.kind !== 'photo') {
    throw new ApiError(400);
  }
  const suffix = qr ? 'payment-methods/' + input.methodId + '/qr?v=' + recordId(input.version)
    : 'ticket-photos/' + recordId(input.photoId);
  const response = await session.fromPartition(partition).fetch(baseUrl + '/api/shipments/' + id + '/' + suffix, {
    credentials:'include',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)
  });
  if (!response.ok) throw new ApiError(response.status);
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const limit = 8 * 1024 * 1024;
  if (!Object.hasOwn(parcelPhotoExtensions,type) || Number(response.headers.get('content-length')) > limit) throw new ApiError(502);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > limit) throw new ApiError(502);
  if (revision !== sessionRevision || requireCustomer().isChild) throw new ApiError(401);
  if (qr || input.save !== true) return { data:'data:' + type + ';base64,' + bytes.toString('base64') };
  const ext = parcelPhotoExtensions[type];
  const chosen = await dialog.showSaveDialog(win,{
    defaultPath:'Cargo-1226-ticket-' + id + '-' + input.photoId + '.' + ext,
    filters:[{name:ext.toUpperCase(),extensions:[ext]}]
  });
  if (chosen.canceled || !chosen.filePath) return { saved:false };
  if (revision !== sessionRevision || requireCustomer().isChild) throw new ApiError(401);
  const target = chosen.filePath.toLowerCase().endsWith('.' + ext) ? chosen.filePath : chosen.filePath + '.' + ext;
  await fs.promises.writeFile(target,bytes,{flag:target === chosen.filePath ? 'w' : 'wx'});
  return {saved:true};
}

async function centerData({id,detail,mode,query,offset}) {
  const revision = sessionRevision;
  if (id && requireCustomer().isChild) throw new ApiError(403);
  const value = await api(id ? (detail ? 'shipments/' : 'center/') + recordId(id) :
    'center?' + new URLSearchParams({mode,offset,q:query}));
  if (revision !== sessionRevision || (id && requireCustomer().isChild)) throw new ApiError(401);
  return value;
}

function bindHandlers() {
  handle('login:choice',()=>vault.state(),false);
  handle('login:forget',async()=>{
    if(loginPending)throw Error('LOGIN_BUSY');
    vault.clear(false);
    if(!verifiedUser)await clearSessionCookie();
    return vault.state();
  },false);
  handle('app:review', () => poolReview, false);
  handle('app:language', value => { clientLanguage = value === 'zh' ? 'zh' : 'ru'; }, false);
  handle('login', async input => {
    if(loginPending)throw Error('LOGIN_BUSY');
    loginPending=true;
    sessionChanged();
    try{return await rememberedLogin(input)}
    catch(e){if(e.message==='CUSTOMER_REQUIRED')await clearSessionCookie();throw e}
    finally{loginPending=false}
  }, false);
  handle('logout', async () => {
    sessionChanged();
    let issue='';
    try{vault.clear()}catch{issue='LOGIN_CLEAR'}
    try{await clearSessionCookie()}catch{issue='LOGIN_CLEAR'}
    return {ok:true,loginIssue:issue};
  }, false);
  handle('me', async () => verifyCustomer(await api('me')), false);
  handle('load', getSnapshot);
  handle('forwarder:request', async (action, body) => {
    const reads = ['context','work'];
    const writes = ['clients','decide','settings','invite','assign','dispatch','bill','submit','work'];
    if (!reads.includes(action) && !writes.includes(action)) throw new ApiError(400);
    if (writes.includes(action) && !(action==='work' && body==null) && (!body || typeof body !== 'object' || JSON.stringify(body).length > 220000)) throw new ApiError(400);
    const revision = sessionRevision;
    try {
      const result = await api('forwarder/' + action, reads.includes(action) && !(action==='work' && body!=null) ? {} : {method:'POST',body});
      if(revision!==sessionRevision)throw new ApiError(401);
      return result;
    } catch(error) {
      const code=error.payload?.code;
      if (/^[A-Z0-9_]{2,80}$/.test(code||'')) throw new ApiError(error.status,code);
      throw error;
    }
  });
  handle('forwarder:csv', async rows => {
    if(!Array.isArray(rows)||rows.length>50000||rows.some(row=>!Array.isArray(row)||row.length>20||
       row.some(cell=>!['number','string'].includes(typeof cell)||String(cell).length>2000)))throw new ApiError(400);
    const revision=sessionRevision;
    const csv='\uFEFF'+rows.map(row=>row.map(escapeCsv).join(',')).join('\r\n');
    const target=await dialog.showSaveDialog(win,{defaultPath:'Cargo-1226.csv',filters:[{name:'CSV',extensions:['csv']}]});
    if(target.canceled||!target.filePath||revision!==sessionRevision)return {saved:false};
    await fs.promises.writeFile(/\.csv$/i.test(target.filePath)?target.filePath:target.filePath+'.csv',csv,'utf8');
    return {saved:true};
  });
  handle('apply', input => {
    const phone = String(input.phone || input.contact || '').replace(/[\s()-]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new ApiError(400, 'PHONE_INVALID');
    return api('apply', { method: 'POST', body: { ...input, phone, contact: phone } });
  }, false);
  handle('phone:recover', language => {
    if (poolReview) throw new ApiError(403);
    return shell.openExternal('https://t.me/cargo1226');
  }, false);
  handle('payment:contact', () => {
    if (poolReview) throw new ApiError(403);
    return shell.openExternal('https://t.me/cargo1226');
  });
  handle('recover', async input => {
    const r=await api('recover-password',{method:'POST',body:input});
    try { if(vault.state().code===input.customerCode.trim().toUpperCase())vault.clear(); }
    catch { return {...r,loginIssue:'LOGIN_CLEAR'}; }
    return r;
  }, false);
  handle('password:change', async input => {
    const r=await api('change-password',{method:'POST',body:input});
    sessionChanged();
    try { vault.clear(); await clearSessionCookie(); }
    catch { return {...r,loginIssue:'LOGIN_CLEAR'}; }
    return r;
  });
  handle('recovery:save', input => api('recovery', { method: 'POST', body: input }));
  handle('packages:add', addTrackingNumbers);
  handle('packages:request-inspection',id=>api('packages/'+recordId(id)+'/inspection',{method:'POST',body:{}}));
  handle('packages:inspections',ids=>api('inspections?ids='+ids.join(',')));
  handle('packages:delete', id => api('packages/' + recordId(id), { method: 'DELETE' }));
  handle('package:detail', packageDetail);
  handle('package:gallery', async id => {
    const revision = sessionRevision;
    return loadPhotoBytes(await api('packages/' + recordId(id) + '/photos'), revision);
  });
  handle('photo:archive', saveGallery);
  handle('photo:save', saveParcelPhoto);
  handle('packages:search', input => api('packages?' + searchQuery(input, ['', 'ready', 'pending', 'warehouse', 'dispatched', 'exceptions'])));
  handle('shipment:create', input => api('shipments', { method: 'POST', body: input }));
  handle('shipment:search', input => api('shipments?' + searchQuery(input, ['', 'requested', 'processing', 'dispatched', 'cancelled', 'picking', 'packing', 'ready', 'reviewed', 'handed_over'])));
  handle('center', centerData);
  handle('shipment:ticket-image',ticketImage);
  handle('shipment:detail', customerShipmentDetail);
  handle('shipment:quote-preview', id => quoteSheetImage(id));
  handle('shipment:quote-save', (id, sheetId) => quoteSheetImage(id, recordId(sheetId)));
  handle('shipment:statement', id => api('shipments/' + recordId(id) + '/statement'));
  handle('shipment:export', exportShipment);
  handle('cases:list', input => {
    const status = ['open', 'resolved', 'all'].includes(input?.status) ? input.status : 'open';
    return api('shipment-cases?status=' + status);
  });
  handle('cases:decision', (id, input) => {
    const decision = input?.decision;
    if (!['send_rest', 'wait_all', 'contact'].includes(decision)) throw new ApiError(400);
    return api('shipment-cases/' + recordId(id) + '/decision', { method: 'POST', body: { decision } });
  });
  handle('shipment:cancel', id => api('shipments/' + recordId(id), { method: 'DELETE' }));
  handle('telegram:unlink', () => api('telegram/link', { method: 'DELETE' }));
  handle('telegram', async () => {
    const data = await api('telegram/link', { method: 'POST', body: {} });
    const url = new URL(data.url);
    if (url.origin !== 'https://t.me' || url.pathname !== '/LiHuiCargoRuBot') throw new ApiError(502);
    await shell.openExternal(url.href);
    return { ok: true };
  });
  handle('notify', input => {
    if (Notification.isSupported()) new Notification({
      title: String(input?.title || 'Cargo-1226'),
      body: String(input?.message || '').slice(0, 500),
      icon: path.join(__dirname, 'icon.png')
    }).show();
    return true;
  });
}

function configureUpdates() {
  if (!app.isPackaged || poolReview || process.env.LH_LOCAL_REVIEW === '1') return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-downloaded', async () => {
    const chinese = clientLanguage === 'zh';
    const result = await dialog.showMessageBox(win, {
      type: 'info', title: 'Cargo-1226', message: chinese ? '发现新版本' : 'Доступна новая версия',
      detail: chinese ? '更新已下载。现在重新启动并安装吗？' : 'Обновление загружено. Перезапустить и установить сейчас?',
      buttons: chinese ? ['立即更新', '稍后'] : ['Обновить', 'Позже'], defaultId: 0, cancelId: 1
    });
    if (result.response === 0) autoUpdater.quitAndInstall();
  });
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 5000);
}

app.setName('Cargo-1226');
const runtime=path.join(loginDir,'runtime');
fs.mkdirSync(runtime,{recursive:true,mode:0o700});
app.setPath('userData',runtime);
let loginPending=false;
async function rememberedLogin(input){
  const code=String(input?.customerCode||'').trim().toUpperCase();
  if(!/^[A-Z0-9-]{1,32}$/.test(code))throw Error('LOGIN_CODE');
  const revision=sessionRevision;
  const password=input.useSaved?vault.password(code,!!input.automatic):input.password;
  if(!password||typeof password!=='string')throw Error('LOGIN_REQUIRED');
  try{
    const response=await api('login',{method:'POST',body:{customerCode:code,password}});
    if(sessionRevision!==revision){await clearSessionCookie();throw Error('LOGIN_REQUIRED')}
    if(String(response.user?.customerCode||'').toUpperCase()!==code)throw Error('CUSTOMER_REQUIRED');
    verifyCustomer(response);
    let loginIssue='';
    try {
      if(response.user.resetRequired||response.user.mustChangePassword)vault.clear(false);
      else loginIssue=vault.save(code,password,input.choice)||'';
    } catch { loginIssue='LOGIN_WRITE'; }
    return {...response,loginIssue};
  }catch(error){
    if(input.useSaved&&error.status===401){
      try{vault.clear()}catch{throw Error('LOGIN_CLEAR')}
      throw Error('LOGIN_EXPIRED');
    }
    throw error;
  }
}
const vault=require('./remember.cjs')(loginDir,require('electron').safeStorage,dataDir());
app.whenReady().then(() => {
  bindHandlers();
  win = new BrowserWindow({
    width: 1320, height: 880, minWidth: 700, minHeight: 540,
    title: 'Cargo-1226',
    icon: path.join(__dirname, 'icon.png'), backgroundColor: '#f0f4fa', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false
    }
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.loadFile(page);
  configureUpdates();
});
app.on('window-all-closed', () => app.quit());
