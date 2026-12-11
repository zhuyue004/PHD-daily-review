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
    const result=await page.evaluate(()=>({
      version:document.querySelector('#aboutApp strong')?.textContent||'',
      quota:document.querySelector('#cloudQuotaSummary')?.textContent||'',
      backup:document.querySelector('#fullBackupSize')?.textContent||'',
      manual:document.querySelector('#cloudExportBackup')?.textContent||'',
      fullBackupDisabled:document.querySelector('#fullBackup')?.disabled,
      cloudBackupDisabled:document.querySelector('#cloudExportBackup')?.disabled,
      restoreDisabled:document.querySelector('#restoreExcel')?.disabled,
      activityPanel:!!document.querySelector('#syncActivity'),
      pauseButton:!!document.querySelector('#cloudPauseToggle')
    }));
    assert.match(result.version,new RegExp(`^${version}\\b`));
    assert.match(result.quota,/4 GB\/月/);
    assert.match(result.backup,/当前完整备份包：\d/);
    assert.strictEqual(result.manual,'导出完整备份包手动传输');
    assert.strictEqual(result.fullBackupDisabled,false);
    assert.strictEqual(result.cloudBackupDisabled,false);
    assert.strictEqual(result.restoreDisabled,false);
    assert.strictEqual(result.activityPanel,false);
    assert.strictEqual(result.pauseButton,false);
    console.log('PACKAGED_SYNC_BACKUP_SMOKE_OK',result);
  }finally{
    await app.close();
    fs.rmSync(isolatedProfile,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1});
