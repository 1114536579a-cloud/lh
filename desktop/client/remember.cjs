'use strict';
const fs = require('node:fs'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const validCode = value => typeof value === 'string' && /^[A-Z0-9-]{1,32}$/.test(value);

// The renderer receives only the visible account code and flags. The secret
// stays in Electron's main process, bound to the code and the auto-login choice.
module.exports = function makeVault(dir, secure, previousDir) {
  const file = path.join(dir, 'login-choice.json');
  const old = previousDir && previousDir !== dir ? path.join(previousDir, 'login-choice.json') : null;
  function available() {
    try {
      return !!secure?.isEncryptionAvailable() &&
        !(process.platform === 'linux' && secure.getSelectedStorageBackend?.() === 'basic_text');
    } catch { return false; }
  }
  function write(record) {
    const stage = file + '.' + randomUUID() + '.tmp';
    try {
      fs.mkdirSync(dir, {recursive:true,mode:0o700});
      fs.writeFileSync(stage, JSON.stringify(record), {mode:0o600,flag:'wx',flush:true});
      fs.renameSync(stage,file);
    } catch {
      try { fs.unlinkSync(stage); } catch {}
      throw Error('LOGIN_WRITE');
    }
  }
  function read() {
    let raw, legacy=false;
    try { raw=fs.readFileSync(file,'utf8'); }
    catch (error) {
      if(error.code!=='ENOENT')return {issue:'LOGIN_READ'};
      if(!old)return {};
      try { raw=fs.readFileSync(old,'utf8'); legacy=true; }
      catch (e) { return e.code==='ENOENT'?{}:{issue:'LOGIN_READ'}; }
    }
    try {
      const a=JSON.parse(raw);
      if(!a||typeof a!=='object'||(a.code && !validCode(a.code)))throw Error();
      if(a.secret && (!a.code || typeof a.secret!=='string' || a.secret.length>24000))throw Error();
      const record={version:a.version===2?2:1,code:a.code||'',secret:a.secret||'',auto:!!a.secret&&a.auto===true};
      // Copy only the prior app's encrypted choice, never runtime or browser files.
      if(legacy) {
        try { write(record); }
        catch { return {code:record.code,issue:'LOGIN_WRITE'}; }
      }
      return record;
    } catch { return {issue:'LOGIN_READ'}; }
  }
  function state() {
    const a=read(),ready=available(),saved=!!a.secret&&ready;
    return {code:a.code||'',available:ready,saved,auto:saved&&a.auto===true,
      hasRecord:!!(a.code||a.issue),issue:a.issue||(!ready?'LOGIN_UNAVAILABLE':'')};
  }
  function password(code,automatic=false) {
    const a=read();
    if(!a.secret||a.code!==code||!available()||(automatic&&!a.auto))throw Error('LOGIN_RESTORE');
    try {
      const value=secure.decryptString(Buffer.from(a.secret,'base64'));
      if(!value)throw Error();
      if(a.version===1)return value;
      const inner=JSON.parse(value);
      if(inner.code!==code||inner.auto!==a.auto||typeof inner.password!=='string'||!inner.password)throw Error();
      return inner.password;
    } catch { throw Error('LOGIN_RESTORE'); }
  }
  function save(code,pw,prefs={}) {
    const auto=prefs.auto===true,savePassword=prefs.save===true||auto;
    const keep=(prefs.code===true||savePassword)&&validCode(code);
    const record={version:2,code:keep?code:'',secret:'',auto:false};
    let issue='';
    if(savePassword&&keep&&pw) {
      try {
        if(!available())throw Error();
        record.secret=secure.encryptString(JSON.stringify({code,password:pw,auto})).toString('base64');
        if(!record.secret)throw Error();
        record.auto=auto;
      } catch { issue='LOGIN_UNAVAILABLE'; }
    }
    // Even "forget everything" writes an empty marker so a legacy install
    // cannot silently reactivate a forgotten account.
    write(record);
    return issue;
  }
  function clear(keepCode=true) {
    const a=read();
    return save(keepCode?a.code:'','',{code:keepCode});
  }
  return {state,password,save,clear};
};
