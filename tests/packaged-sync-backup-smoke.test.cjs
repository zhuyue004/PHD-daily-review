const assert=require('assert');
const fs=require('fs');
const os=require('os');
const path=require('path');
const {_electron:electron}=require('playwright');
const version=require('../package.json').version;
const executable=path.resolve(__dirname,`../release-${version}/win-unpacked/日迹.exe`);
const isolatedProfile=fs.mkdtempSync(path.join(os.tmpdir(),'riji-sync-backup-smoke-'));
(async()=>{
  const app=await electron.launch({executablePath:executable,args:['--no-sandbox',`--user-data-dir=${isolatedProfile}`],env:{...process.env,APPDATA:isolatedProfile}});
  try{
    const page=await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('#settings').click();
    await page.locator('#cloudQuotaSummary').waitFor({state:'visible'});
    await page.waitForFunction(()=>/当前完整备份包：\d/.test(document.querySelector('#fullBackupSize')?.textContent||''));
    assert.strictEqual(await page.locator('#fullBackup').isDisabled(),true);
    await page.locator('#cloudPauseToggle').click();
    await page.waitForFunction(()=>window.syncActivity?.pauseState().paused&&!document.querySelector('#fullBackup').disabled);
    const result=await page.evaluate(()=>({
      version:document.querySelector('#aboutApp strong')?.textContent||'',
      quota:document.querySelector('#cloudQuotaSummary')?.textContent||'',
      backup:document.querySelector('#fullBackupSize')?.textContent||'',
      manual:document.querySelector('#cloudExportBackup')?.textContent||'',
      pause:document.querySelector('#cloudPauseToggle')?.textContent||'',
      logModes:window.syncActivity?.logs().map(item=>item.mode)||[]
    }));
    assert.match(result.version,new RegExp(`^${version}\\b`));
    assert.match(result.quota,/4 GB\/月/);
    assert.match(result.backup,/当前完整备份包：\d/);
    assert.strictEqual(result.manual,'导出完整备份包手动传输');
    assert.strictEqual(result.pause,'恢复自动同步');
    assert.ok(result.logModes.includes('pause'));
    console.log('PACKAGED_SYNC_BACKUP_SMOKE_OK',result);
  }finally{
    await app.close();
    fs.rmSync(isolatedProfile,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1});
