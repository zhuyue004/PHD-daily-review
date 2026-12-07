const assert=require('assert');
const path=require('path');
const {pathToFileURL}=require('url');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try{
    const page=await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href);
    await page.waitForFunction(()=>!!window.JSZip&&window.__styledXlsxReady===true&&window.syncActivity);
    const result=await page.evaluate(async()=>{
      records=[];notes=[{id:'note-1',date:'2026-09-20',createdAt:'2026-09-20T10:00:00Z',text:'测试备份',images:['image-1']}];diaries=[];observations=[];
      window.syncActivity.setPauseLocal(true,{deviceName:'测试端'});
      const good={id:'image-1',noteId:'note-1',name:'good.jpg',type:'image/jpeg',blob:new Blob(['image-data'],{type:'image/jpeg'})};
      const orphan={id:'orphan',noteId:'deleted-note',name:'empty.jpg',type:'image/jpeg',blob:new Blob([])};
      let alerts=[],downloaded;
      allNoteImages=async()=>[good,orphan];
      window.alert=message=>alerts.push(message);
      download=blob=>{downloaded=blob};
      await exportFullBackup();
      const zip=await JSZip.loadAsync(downloaded);
      const backup=JSON.parse(await zip.file('backup.json').async('string'));
      const skipped=backup.images.length===1&&backup.images[0].id==='image-1'&&alerts.some(message=>message.includes('跳过 1 张'));
      downloaded=null;alerts=[];allNoteImages=async()=>[{...good,blob:new Blob([])},orphan];
      await exportFullBackup();
      const blocked=!downloaded&&alerts.some(message=>message.includes('随手记 · 2026-09-20')&&message.includes('内容为空'));
      return {skipped,blocked};
    });
    assert(result.skipped&&result.blocked,JSON.stringify(result));
    console.log('FULL_BACKUP_ORPHAN_CHECK_OK');
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

