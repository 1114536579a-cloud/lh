'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const call = (name, ...args) => ipcRenderer.invoke(name, ...args).catch(error => {
  throw new Error(String(error?.message || error).replace(/^Error invoking remote method '[^']+': (?:Error: )?\s*/, '').replace(/^ApiError: /, ''));
});

contextBridge.exposeInMainWorld('client', {
  forwarder: (action, body) => call('forwarder:request', action, body),
  forwarderCsv: rows => call('forwarder:csv', rows),
  recoverByPhone: language => call('phone:recover', language),
  paymentContact: () => call('payment:contact'),
  center: input=>call('center',input),
  ticketImage: input=>call('shipment:ticket-image',input),
  reviewMode: () => call('app:review'),
  setLanguage: language => call('app:language', language),
  choice:()=>call('login:choice'),
  forget:()=>call('login:forget'),
  login: input => call('login', input),
  logout: () => call('logout'),
  me: () => call('me'),
  load: () => call('load'),
  apply: input => call('apply', input),
  recover: input => call('recover', input),
  changePassword: input => call('password:change', input),
  setRecovery: input => call('recovery:save', input),
  requestInspection:id=>call('packages:request-inspection',id),
  inspectionState:ids=>call('packages:inspections',ids),
  add: input => call('packages:add', input),
  remove: id => call('packages:delete', id),
  detail: id => call('package:detail', id),
  gallery: id => call('package:gallery', id),
  saveGallery: data => call('photo:archive', data),
  savePhoto: id => call('photo:save', id),
  searchPackages: input => call('packages:search', input),
  ship: input => call('shipment:create', input),
  searchShipments: input => call('shipment:search', input),
  shipmentDetail: id => call('shipment:detail', id),
  previewQuoteSheet: id => call('shipment:quote-preview', id),
  saveQuoteSheet: (id, sheetId) => call('shipment:quote-save', id, sheetId),
  shipmentStatement: id => call('shipment:statement', id),
  exportShipment: input => call('shipment:export', input),
  shipmentCases: input => call('cases:list', input),
  decideCase: (id, input) => call('cases:decision', id, input),
  cancelShipment: id => call('shipment:cancel', id),
  telegram: () => call('telegram'),
  unlinkTelegram: () => call('telegram:unlink'),
  notify: input => call('notify', input)
});
