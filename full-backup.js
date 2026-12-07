const backupStamp=()=>{let d=new Date(),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`};
function backupImageReferences(noteItems,diaryItems){return [...noteItems,...diaryItems].flatMap(item=>(item.images||[]).map(id=>({id,owner:item})))}
function backupOwnedImages(images,noteItems,diaryItems){
  let owners=new Set([...noteItems,...diaryItems].map(item=>item.id));
  let referenced=new Set(backupImageReferences(noteItems,diaryItems).map(ref=>ref.id));
  return images.filter(image=>owners.has(image.noteId)||referenced.has(image.id));
}
function backupImageLocation(image,noteItems,diaryItems){
  let note=noteItems.find(item=>item.id===image.noteId||(item.images||[]).includes(image.id));
  if(note)return `随手记 · ${note.date||'日期未知'} · ${(note.text||'').slice(0,20)||'无文字'}`;
  let diary=diaryItems.find(item=>item.id===image.noteId||(item.images||[]).includes(image.id));
  return diary?`日记 · ${diary.date||'日期未知'}`:'无关联记录';
}
function backupDrafts(){return {notes:noteDrafts(),diaries:diaryDrafts(),observations:observationDrafts()}}
function restoreBackupDrafts(drafts,mode){
  if(!drafts||typeof drafts!=='object')return;
  for(let [key,current] of [[NOTE_DRAFTS_KEY,noteDrafts()],[DIARY_DRAFTS_KEY,diaryDrafts()],[observationDraftKey,observationDrafts()]]){
    let incoming=drafts[key===NOTE_DRAFTS_KEY?'notes':key===DIARY_DRAFTS_KEY?'diaries':'observations'];
    if(!incoming||typeof incoming!=='object'||Array.isArray(incoming))continue;
    let merged=mode==='replace'?incoming:{...current};
    if(mode!=='replace')for(let [id,item] of Object.entries(incoming))if(!merged[id]||Date.parse(item?.updatedAt||0)>Date.parse(merged[id]?.updatedAt||0))merged[id]=item;
    localStorage.setItem(key,JSON.stringify(merged));
  }
}
function backupItemStamp(item){return Date.parse(item?.updatedAt||item?.createdAt||0)||0}
function mergeBackupList(local,incoming,key){let map=new Map((local||[]).map(item=>[key(item),item]));for(let item of incoming||[]){let id=key(item),old=map.get(id);if(!old||backupItemStamp(item)>backupItemStamp(old)||(backupItemStamp(item)===backupItemStamp(old)&&JSON.stringify(item).length>JSON.stringify(old).length))map.set(id,old&&id===item.date?{...item,id:old.id||item.id}:item)}return [...map.values()]}
async function buildFullBackup(options={}){
  if(!window.JSZip)throw new Error('备份组件未加载，请联网后重试。');
  let zip=new JSZip(),allImages=await allNoteImages(),images=backupOwnedImages(allImages,notes,diaries),manifest=[],imageIds=new Set(images.map(image=>image.id));
    let missing=backupImageReferences(notes,diaries).find(ref=>!imageIds.has(ref.id));
    if(missing)throw new Error(`${backupImageLocation({id:missing.id,noteId:missing.owner.id},notes,diaries)} 引用的图片 ${missing.id} 在本机不存在；备份未生成`);
    let empty=images.find(image=>!image.blob||!Number.isFinite(image.blob.size)||image.blob.size<=0);
    if(empty)throw new Error(`${backupImageLocation(empty,notes,diaries)} 的图片“${empty.name||empty.id}”内容为空；请重新添加图片，备份未生成`);
    let usedNames=new Set();for(let image of images){let note=notes.find(item=>item.id===image.noteId),diary=diaries.find(item=>item.id===image.noteId),extension=(image.name||'').split('.').pop()||'jpg',base=note?`随手记${imageStamp(note.createdAt)}`:diary?`日记${diary.date.replaceAll('-','')}`:`图片${image.id}`,name=`${base}.${extension}`,number=2;while(usedNames.has(name)){name=`${base}_${number++}.${extension}`}usedNames.add(name);let path=`images/${name}`;zip.file(path,image.blob);manifest.push({id:image.id,noteId:image.noteId,name,type:image.type,path})}
    zip.file('backup.json',JSON.stringify({version:1,backupId:options.backupId||'',exportedAt:new Date().toISOString(),records,notes,diaries,observations,references:window.getReferencesForBackup?.()||[],manuscripts:window.getManuscriptsForBackup?.()||[],plans:window.getInsightPlansForSync?.()||{},summaries:window.getInsightSummariesForSync?.()||{},drafts:backupDrafts(),syncLogs:window.syncActivity?.getBackupLogs?.()||[],images:manifest},null,2));
    zip.file('日迹复盘.xlsx',excelBlob());
  return {blob:await zip.generateAsync({type:'blob'}),orphanCount:allImages.length-images.length};
}
function backupSizeText(bytes){if(!Number.isFinite(bytes))return '无法计算';if(bytes<1024)return `${bytes} B`;if(bytes<1024*1024)return `${(bytes/1024).toFixed(1)} KB`;return `${(bytes/1024/1024).toFixed(bytes<10*1024*1024?2:1)} MB`}
let backupSizeRequest=0;
async function refreshFullBackupSize(){
  let target=$('#fullBackupSize');if(!target)return;
  let request=++backupSizeRequest;target.textContent='当前完整备份包：正在计算…';
  try{let {blob}=await buildFullBackup();if(request===backupSizeRequest)target.textContent=`当前完整备份包：${backupSizeText(blob.size)}`}
  catch(error){if(request===backupSizeRequest)target.textContent=`当前完整备份包：暂时无法计算（${error.message}）`}
}
window.refreshFullBackupSize=refreshFullBackupSize;
async function exportFullBackup(){
  if(!window.syncActivity?.pauseState?.().paused)return alert('请先停止自动同步，再导出完整备份包。');
  let backupId=crypto.randomUUID(),startedAt=new Date().toISOString(),log=window.syncActivity?.record?.({mode:'manual_export',status:'running',backupId,bytes:0,startedAt,completedAt:startedAt,message:'正在生成备份包'});
  try{
    let first=await buildFullBackup({backupId});if(log)window.syncActivity.update(log.id,{status:'success',bytes:first.blob.size,completedAt:new Date().toISOString(),message:''});
    let {blob,orphanCount}=await buildFullBackup({backupId});if(log)window.syncActivity.update(log.id,{status:'success',bytes:blob.size,completedAt:new Date().toISOString(),message:''});
    download(blob,`日迹完整备份_${backupStamp()}.zip`,'application/zip');
    let size=$('#fullBackupSize');if(size)size.textContent=`当前完整备份包：${backupSizeText(blob.size)}`;
    if(orphanCount)alert(`备份包已生成。已跳过 ${orphanCount} 张不属于任何现存记录的残留图片；记录和关联图片均已备份。`);
  }catch(error){if(log)window.syncActivity.update(log.id,{status:'failed',completedAt:new Date().toISOString(),message:error.message});alert(`生成完整备份失败：${error.message}`)}
}
async function restoreFullBackup(file){
  if(!window.syncActivity?.pauseState?.().paused)throw new Error('请先停止自动同步，再导入完整备份包。');
  if(!window.JSZip)throw new Error('备份组件未加载，请联网后重试。');
  let zip=await JSZip.loadAsync(file),source=zip.file('backup.json');
  if(!source)throw new Error('未找到 backup.json，请选择“日迹”导出的完整备份包（旧版“博士日课”备份也可导入）。');
  let data=JSON.parse(await source.async('string'));
  if(data.version!==1||!Array.isArray(data.notes)||!Array.isArray(data.records)||data.observations!==undefined&&!Array.isArray(data.observations))throw new Error('备份包格式不正确。');
  let images=[],restoredAt=new Date().toISOString();
  for(let meta of data.images||[]){let item=zip.file(meta.path);if(!item)throw new Error(`备份包缺少图片：${meta.name||meta.id}`);let blob=await item.async('blob');if(!blob.size)throw new Error(`备份包中的图片为空：${meta.name||meta.id}`);images.push({...meta,blob})}
  let missing=backupImageReferences(data.notes,data.diaries||[]).find(ref=>!images.some(image=>image.id===ref.id));
  if(missing)throw new Error(`备份包缺少记录引用的图片：${missing.id}`);
  let mode=$('#restoreMode').value,word=mode==='replace'?'完全恢复会清空本机现有记录和图片，确定继续吗？':'合并恢复会用备份中相同日期的内容及图片覆盖本机内容，确定继续吗？';
  if(!confirm(word))return;
  let importStartedAt=new Date().toISOString();await window.beginCloudRestoreImport?.();
  try{
    let withStamp=item=>({...item,updatedAt:item.updatedAt||item.createdAt||restoredAt}),restoredRecords=data.records.map(withStamp),restoredNotes=data.notes.map(withStamp),restoredDiaries=(data.diaries||[]).map(withStamp),restoredObservations=(data.observations||[]).map(withStamp);
    if(mode==='replace'){records=restoredRecords;notes=restoredNotes;diaries=restoredDiaries;if(Array.isArray(data.observations))observations=restoredObservations;await clearNoteImages()}
    else{
      records=mergeBackupList(records,restoredRecords,item=>item.date);
      notes=mergeBackupList(notes,restoredNotes,item=>item.id);
      diaries=mergeBackupList(diaries,restoredDiaries,item=>item.date);
      let originalObservations=new Map(observations.filter(item=>item.originalText!==undefined).map(item=>[item.id,item]));observations=mergeBackupList(observations,restoredObservations,item=>item.id).map(item=>{let old=originalObservations.get(item.id);return old&&item.originalText===undefined?{...item,originalText:old.originalText,originalSource:old.originalSource}:item});
    }
    let planCount=window.restoreInsightPlans?.(data.plans,mode,restoredAt)||0,summaryCount=window.restoreInsightSummaries?.(data.summaries,mode,restoredAt)||0,referenceCount=window.restoreReferences?.(data.references,mode,restoredAt)||0,manuscriptCount=window.restoreManuscripts?.(data.manuscripts,mode,restoredAt)||0;await restoreNoteImages(images);restoreBackupDrafts(data.drafts,mode);window.markCloudRestorePending?.();localStorage.setItem('phd-cloud-restore-pending',restoredAt);save();saveNotes();saveDiaries();saveObservations();let importedLogCount=window.syncActivity?.restoreBackupLogs?.(data.syncLogs)||0,recordCount=data.records.length+data.notes.length+(data.diaries||[]).length+(data.observations||[]).length+(data.references||[]).length+(data.manuscripts||[]).length;window.syncActivity?.record?.({mode:'manual_import',status:'success',backupId:data.backupId||'',bytes:file.size||0,recordCount,imageCount:images.length,startedAt:importStartedAt,completedAt:new Date().toISOString(),message:`${mode==='replace'?'完全恢复':'合并恢复'}；合并 ${importedLogCount} 条备份日志`});page('home');restoreStatus(`恢复完成：${data.records.length} 天复盘，${data.notes.length} 条随手记，${images.length} 张图片，${(data.diaries||[]).length} 篇日记，${restoredObservations.length} 篇写作记录${referenceCount?`，${referenceCount} 篇参考文献`:''}${manuscriptCount?`，${manuscriptCount} 篇文稿`:''}${planCount?`，${planCount} 条计划`:''}${summaryCount?`，${summaryCount} 个洞见周期`:''}，并更新操作日志。${!Array.isArray(data.observations)?'旧版备份不含写作记录，已保留本机写作记录。':''}${!Array.isArray(data.references)?'旧版备份不含参考文献，已保留本机参考文献。':''}${!Array.isArray(data.manuscripts)?'旧版备份不含文稿，已保留本机文稿。':''}自动同步仍保持停止，请确认后手动恢复。`);
  }finally{window.endCloudRestoreImport?.()}
}
$('#fullBackup').onclick=exportFullBackup;
