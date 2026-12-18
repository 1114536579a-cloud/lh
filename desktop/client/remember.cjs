const fs=require('node:fs'),path=require('node:path');
module.exports=function makeVault(dir,secure){
 const file=path.join(dir,'login-choice.json');
 function read(){
  try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch{return {}}
 }
 function state(){
  const a=read();return {code:a.code||'',saved:!!a.secret,auto:!!a.auto,available:!!secure?.isEncryptionAvailable()};
 }
 function password(code){
  const a=read();
  if(!a.secret||a.code!==code||!secure?.isEncryptionAvailable())return '';
  try{return secure.decryptString(Buffer.from(a.secret,'base64'))}catch{return ''}
 }
 function save(code,pw,prefs={}){
  if(!secure)return;
  fs.mkdirSync(dir,{recursive:true});
  const secret=prefs.save&&pw&&secure.isEncryptionAvailable()?secure.encryptString(pw).toString('base64'):'';
  const temp=file+'.tmp';
  fs.writeFileSync(temp,JSON.stringify({code:prefs.code||secret?code:'',secret,auto:!!(secret&&prefs.auto)}),{mode:0o600});
  fs.renameSync(temp,file);
 }
 function clear(){const a=state();save(a.code,'',{code:!!a.code})}
 return {state,password,save,clear};
}
