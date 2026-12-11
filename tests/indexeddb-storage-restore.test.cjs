const {test,expect}=require('playwright/test');
const path=require('path');
const url=`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`;

test('large legacy collections migrate from localStorage to IndexedDB and survive reload',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.clear();
    localStorage.setItem('phd-quick-notes',JSON.stringify([{id:'legacy-note',date:'2026-12-11',text:'旧版大文本',createdAt:'2026-12-11T01:00:00.000Z'}]));
    localStorage.setItem('phd-reference-library',JSON.stringify([{id:'legacy-ref',title:'Legacy paper',summary:'summary',createdAt:'2026-12-11T01:00:00.000Z'}]));
  });
  await page.goto(url);await page.waitForFunction(()=>window.phdAppReady===true);
  expect(await page.evaluate(()=>window.phdDataStore.get('phd-quick-notes',[])[0].text)).toBe('旧版大文本');
  expect(await page.evaluate(()=>window.phdDataStore.get('phd-reference-library',[])[0].title)).toBe('Legacy paper');
  expect(await page.evaluate(()=>localStorage.getItem('phd-quick-notes'))).toBeNull();
  await page.reload();await page.waitForFunction(()=>window.phdAppReady===true);
  expect(await page.evaluate(()=>notes[0].id)).toBe('legacy-note');
});

test('restore capacity preflight leaves current data untouched',async({page})=>{
  await page.addInitScript(()=>localStorage.clear());await page.goto(url);await page.waitForFunction(()=>window.phdAppReady===true&&window.JSZip);
  const result=await page.evaluate(async()=>{
    notes=[{id:'current',date:'2026-12-11',text:'当前内容',createdAt:new Date().toISOString()}];saveNotes();await window.phdDataStore.flush();
    let zip=new JSZip(),data={version:1,records:[],notes:[{id:'incoming',date:'2026-12-11',text:'导入内容',createdAt:new Date().toISOString()}],diaries:[],observations:[],references:[],manuscripts:[],plans:{},summaries:{},drafts:{},images:[]};zip.file('backup.json',JSON.stringify(data));let file=new File([await zip.generateAsync({type:'blob'})],'backup.zip',{type:'application/zip'}),originalEstimate=window.phdDataStore.estimate;window.phdDataStore.estimate=async required=>({ok:false,required,available:1,supported:true});let error='';try{await restoreFullBackup(file)}catch(problem){error=problem.message}window.phdDataStore.estimate=originalEstimate;return {error,note:notes[0],stored:window.phdDataStore.get('phd-quick-notes',[])[0]};
  });
  expect(result.error).toContain('本地可用空间不足');expect(result.note.id).toBe('current');expect(result.stored.id).toBe('current');
});

test('failed staged image commit rolls text back and keeps existing images',async({page})=>{
  await page.addInitScript(()=>localStorage.clear());await page.goto(url);await page.waitForFunction(()=>window.phdAppReady===true&&window.JSZip);
  const result=await page.evaluate(async()=>{
    let pixel=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/cS8AAAAASUVORK5CYII='),c=>c.charCodeAt(0)),blob=new Blob([pixel],{type:'image/png'}),now=new Date().toISOString();
    notes=[{id:'current',date:'2026-12-11',text:'当前内容',images:['old-image'],createdAt:now}];saveNotes();await restoreNoteImages([{id:'old-image',noteId:'current',name:'old.png',type:'image/png',blob}]);await window.phdDataStore.flush();
    let zip=new JSZip(),data={version:1,records:[],notes:[{id:'incoming',date:'2026-12-11',text:'导入内容',images:['new-image'],createdAt:now}],diaries:[],observations:[],references:[],manuscripts:[],plans:{},summaries:{},drafts:{},images:[{id:'new-image',noteId:'incoming',name:'new.png',type:'image/png',path:'images/new.png'}]};zip.file('backup.json',JSON.stringify(data));zip.file('images/new.png',blob);let file=new File([await zip.generateAsync({type:'blob'})],'backup.zip',{type:'application/zip'}),originalCommit=window.commitStagedBackupImages;window.commitStagedBackupImages=async()=>{throw new Error('模拟提交失败')};window.confirm=()=>true;document.querySelector('#restoreMode').value='replace';let error='';try{await restoreFullBackup(file)}catch(problem){error=problem.message}window.commitStagedBackupImages=originalCommit;return {error,note:notes[0],stored:window.phdDataStore.get('phd-quick-notes',[])[0],imageIds:await allNoteImageIds()};
  });
  expect(result.error).toContain('已自动恢复导入前的数据');expect(result.note.id).toBe('current');expect(result.stored.id).toBe('current');expect(result.imageIds).toEqual(['old-image']);
});

test('desktop backup images are compressed one at a time before iPhone restore',async({page})=>{
  await page.addInitScript(()=>localStorage.clear());await page.goto(url);await page.waitForFunction(()=>window.phdAppReady===true&&window.JSZip);
  const result=await page.evaluate(async()=>{
    let canvas=document.createElement('canvas');canvas.width=900;canvas.height=900;let context=canvas.getContext('2d'),image=context.createImageData(900,900),seed=17;for(let index=0;index<image.data.length;index+=4){seed=(seed*1664525+1013904223)>>>0;image.data[index]=seed&255;image.data[index+1]=(seed>>>8)&255;image.data[index+2]=(seed>>>16)&255;image.data[index+3]=255}context.putImageData(image,0,0);let source=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.98)),zip=new JSZip(),meta={id:'large',noteId:'note',name:'large.jpg',type:'image/jpeg',path:'images/large.jpg'};zip.file(meta.path,source);let staging=await stageBackupImages(zip,[meta]),db=await imageDb(),saved=await imageRequest(db.transaction('restore-staging').objectStore('restore-staging').get('large'));await clearRestoreImageStaging();return {source:source.size,saved:saved.blob.size,compressed:staging.compressed};
  });
  expect(result.source).toBeGreaterThan(300*1024);expect(result.saved).toBeLessThan(result.source);expect(result.compressed).toBe(1);
});

test('a backup with text larger than the old localStorage limit restores into IndexedDB',async({page})=>{
  await page.addInitScript(()=>localStorage.clear());await page.goto(url);await page.waitForFunction(()=>window.phdAppReady===true&&window.JSZip);
  const result=await page.evaluate(async()=>{
    let now=new Date().toISOString(),large='大'.repeat(3*1024*1024),data={version:1,records:[],notes:[{id:'large-note',date:'2026-12-11',text:large,createdAt:now}],diaries:[],observations:[],references:[],manuscripts:[],plans:{},summaries:{},drafts:{},images:[]},zip=new JSZip();zip.file('backup.json',JSON.stringify(data));let file=new File([await zip.generateAsync({type:'blob'})],'large.zip',{type:'application/zip'});window.confirm=()=>true;document.querySelector('#restoreMode').value='replace';await restoreFullBackup(file);await window.phdDataStore.flush();return {length:window.phdDataStore.get('phd-quick-notes',[])[0].text.length,legacy:localStorage.getItem('phd-quick-notes')};
  });
  expect(result.length).toBe(3*1024*1024);expect(result.legacy).toBeNull();
});
