const assert=require('assert');
const fs=require('fs');
const http=require('http');
const path=require('path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2'};
const server=http.createServer((request,response)=>{const relative=decodeURIComponent(new URL(request.url,'http://127.0.0.1').pathname).replace(/^\/+/, '')||'index.html',file=path.resolve(root,relative);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return response.writeHead(404).end();response.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(response)});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const edge=['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(fs.existsSync);
  const browser=await chromium.launch({headless:true,...(fs.existsSync(chromium.executablePath())?{}:{executablePath:edge})});
  try{
    const page=await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`,{waitUntil:'networkidle'});
    await page.waitForFunction(()=>window.refreshFullBackupSize&&document.querySelector('#cloudQuotaSummary'));
    await page.click('#settings');
    await page.waitForFunction(()=>/当前完整备份包：\d/.test(document.querySelector('#fullBackupSize')?.textContent||''));
    const result=await page.evaluate(()=>({
      size:document.querySelector('#fullBackupSize').textContent,
      quota:document.querySelector('#cloudQuotaSummary').textContent,
      cloudStorage:document.querySelector('#cloudStorageSummary').textContent,
      manual:document.querySelector('#cloudExportBackup').textContent,
      fullBackupDisabled:document.querySelector('#fullBackup').disabled,
      cloudBackupDisabled:document.querySelector('#cloudExportBackup').disabled,
      restoreDisabled:document.querySelector('#restoreExcel').disabled,
      activityPanel:!!document.querySelector('#syncActivity'),
      pauseButton:!!document.querySelector('#cloudPauseToggle')
    }));
    assert.match(result.size,/当前完整备份包：\d/);
    assert.match(result.quota,/今日两端合计/);
    assert.match(result.cloudStorage,/当前云端同步数据/);
    assert.equal(result.manual,'导出完整备份包手动传输');
    assert.equal(result.fullBackupDisabled,false);
    assert.equal(result.cloudBackupDisabled,false);
    assert.equal(result.restoreDisabled,false);
    assert.equal(result.activityPanel,false);
    assert.equal(result.pauseButton,false);
    console.log('SETTINGS_BACKUP_SYNC_UI_OK',result);
  }finally{await browser.close();server.close()}
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
