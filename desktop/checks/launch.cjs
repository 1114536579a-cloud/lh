const fs = require('node:fs'),path = require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const { _electron:electron }=require('playwright-core');
(async()=>{
  const mac=process.platform==='darwin';
  const exe=path.resolve('dist',mac?'mac-arm64/Cargo-1226.app/Contents/MacOS/Cargo-1226':'win-unpacked/Cargo-1226.exe');
  console.log('Starting packaged app on',process.platform,process.arch);
  assert.equal(fs.existsSync(exe),true);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cargo-test-'));
  const app=await electron.launch({executablePath:exe,timeout:45000,env:{...process.env,LH_POOL_REVIEW:'1',LH_LOCAL_REVIEW:'1',TMPDIR:tmp,TEMP:tmp,TMP:tmp}});
  try {
    const page=await app.firstWindow({timeout:30000});
    page.setDefaultTimeout(15000);
    await page.locator('#loginForm [name=code]').waitFor();
    assert.equal(await page.evaluate(()=>window.client.reviewMode()),true);
    assert.equal(await app.evaluate(({app})=>app.getVersion()),require('../client/package.json').version);
    await page.locator('button[data-dialog=applyDialog]').click();
    await page.locator('#applyForm input[type=tel]').waitFor();
    assert.equal(await page.locator('#applyForm input[type=tel]').isEnabled(),true);
    await page.locator('#applyForm [name=recovery][required]').waitFor();
    await page.evaluate(()=>document.getElementById('applyDialog').close());
    await page.locator('button[data-dialog=recoverDialog]').click();
    await page.locator('#recoverForm [name=recovery][required]').waitFor();
    await page.locator('#phoneRecover').waitFor();
    console.log('PASS packaged launch, login, phone + mandatory secret phrase, recovery, support');
  } finally {await app.close();}
})().catch(err=>{console.error(err.message.slice(0,750));process.exitCode=1});
