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
async function restoreBackupDrafts(drafts,mode){
  if(!drafts||typeof drafts!=='object')return;
  let values={};
  for(let [key,current] of [[NOTE_DRAFTS_KEY,noteDrafts()],[DIARY_DRAFTS_KEY,diaryDrafts()],[observationDraftKey,observationDrafts()]]){
    let incoming=drafts[key===NOTE_DRAFTS_KEY?'notes':key===DIARY_DRAFTS_KEY?'diaries':'observations'];
    if(!incoming||typeof incoming!=='object'||Array.isArray(incoming))continue;
    let merged=mode==='replace'?incoming:{...current};
    if(mode!=='replace')for(let [id,item] of Object.entries(incoming))if(!merged[id]||Date.parse(item?.updatedAt||0)>Date.parse(merged[id]?.updatedAt||0))merged[id]=item;
    values[key]=merged;
  }
  if(Object.keys(values).length){await window.phdDataStore.setMany(values);if(typeof noteDraftCache!=='undefined')noteDraftCache=undefined}
}
function backupItemStamp(item){return Date.parse(item?.updatedAt||item?.createdAt||0)||0}
function mergeBackupList(local,incoming,key){let map=new Map((local||[]).map(item=>[key(item),item]));for(let item of incoming||[]){let id=key(item),old=map.get(id);if(!old||backupItemStamp(item)>backupItemStamp(old)||(backupItemStamp(item)===backupItemStamp(old)&&JSON.stringify(item).length>JSON.stringify(old).length))map.set(id,old&&id===item.date?{...item,id:old.id||item.id}:item)}return [...map.values()]}
async function buildFullBackup(){
  if(!window.JSZip)throw new Error('备份组件未加载，请联网后重试。');
  let zip=new JSZip(),allImages=await allNoteImages(),images=backupOwnedImages(allImages,notes,diaries),manifest=[],imageIds=new Set(images.map(image=>image.id));
    let missing=backupImageReferences(notes,diaries).find(ref=>!imageIds.has(ref.id));
    if(missing)throw new Error(`${backupImageLocation({id:missing.id,noteId:missing.owner.id},notes,diaries)} 引用的图片 ${missing.id} 在本机不存在；备份未生成`);
    let empty=images.find(image=>!image.blob||!Number.isFinite(image.blob.size)||image.blob.size<=0);
    if(empty)throw new Error(`${backupImageLocation(empty,notes,diaries)} 的图片“${empty.name||empty.id}”内容为空；请重新添加图片，备份未生成`);
    let usedNames=new Set();for(let image of images){let note=notes.find(item=>item.id===image.noteId),diary=diaries.find(item=>item.id===image.noteId),extension=(image.name||'').split('.').pop()||'jpg',base=note?`随手记${imageStamp(note.createdAt)}`:diary?`日记${diary.date.replaceAll('-','')}`:`图片${image.id}`,name=`${base}.${extension}`,number=2;while(usedNames.has(name)){name=`${base}_${number++}.${extension}`}usedNames.add(name);let path=`images/${name}`;zip.file(path,image.blob);manifest.push({id:image.id,noteId:image.noteId,name,type:image.type,path})}
    zip.file('backup.json',JSON.stringify({version:1,exportedAt:new Date().toISOString(),records,notes,diaries,observations,references:window.getReferencesForBackup?.()||[],manuscripts:window.getManuscriptsForBackup?.()||[],plans:window.getInsightPlansForSync?.()||{},summaries:window.getInsightSummariesForSync?.()||{},drafts:backupDrafts(),images:manifest},null,2));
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
  try{
    let {blob,orphanCount}=await buildFullBackup();
    download(blob,`日迹完整备份_${backupStamp()}.zip`,'application/zip');
    let size=$('#fullBackupSize');if(size)size.textContent=`当前完整备份包：${backupSizeText(blob.size)}`;
    if(orphanCount)alert(`备份包已生成。已跳过 ${orphanCount} 张不属于任何现存记录的残留图片；记录和关联图片均已备份。`);
  }catch(error){alert(`生成完整备份失败：${error.message}`)}
}
async function restoreFullBackup(file){
  if(!window.JSZip)throw new Error('备份组件未加载，请联网后重试。');
  let zip=await JSZip.loadAsync(file),source=zip.file('backup.json');
  if(!source)throw new Error('未找到 backup.json，请选择“日迹”导出的完整备份包（旧版“博士日课”备份也可导入）。');
  let sourceText=await source.async('string'),data=JSON.parse(sourceText);
  if(data.version!==1||!Array.isArray(data.notes)||!Array.isArray(data.records)||data.observations!==undefined&&!Array.isArray(data.observations))throw new Error('备份包格式不正确。');
  let manifest=data.images||[],restoredAt=new Date().toISOString(),imageIds=new Set(manifest.map(image=>image.id));
  for(let meta of manifest)if(!zip.file(meta.path))throw new Error(`备份包缺少图片：${meta.name||meta.id}`);
  let missing=backupImageReferences(data.notes,data.diaries||[]).find(ref=>!imageIds.has(ref.id));
  if(missing)throw new Error(`备份包缺少记录引用的图片：${missing.id}`);
  let textBytes=new TextEncoder().encode(sourceText).byteLength,estimatedImageBytes=manifest.reduce((sum,meta)=>{let entry=zip.file(meta.path),bytes=Number(entry?._data?.uncompressedSize)||0,isGif=/gif/i.test(meta.type||meta.name||'');return sum+(isGif?bytes:Math.min(bytes||300*1024,320*1024))},0),required=Math.ceil((textBytes+estimatedImageBytes)*1.2+5*1024*1024),space=await window.phdDataStore.estimate(required);
  if(!space.ok)throw new Error(`iPhone 本地可用空间不足。预计至少还需要 ${backupSizeText(required)}，当前约剩余 ${backupSizeText(space.available)}。现有数据未改动，请先释放手机空间后重试。`);
  let mode=$('#restoreMode').value,word=mode==='replace'?'完全恢复会清空本机现有记录和图片，确定继续吗？':'合并恢复会用备份中相同日期的内容及图片覆盖本机内容，确定继续吗？';
  if(!confirm(word))return;
  await window.beginCloudRestoreImport?.();
  await window.phdDataStore.flush();
  let previous=window.phdDataStore.snapshot(),staged=false;
  try{
    restoreStatus(`正在逐张处理图片 0/${manifest.length}…`);
    let stagedResult=await stageBackupImages(zip,manifest,(done,total)=>restoreStatus(`正在逐张处理图片 ${done}/${total}…`));staged=true;
    let withStamp=item=>({...item,updatedAt:item.updatedAt||item.createdAt||restoredAt}),restoredRecords=data.records.map(withStamp),restoredNotes=data.notes.map(withStamp),restoredDiaries=(data.diaries||[]).map(withStamp),restoredObservations=(data.observations||[]).map(withStamp);
    if(mode==='replace'){records=restoredRecords;notes=restoredNotes;diaries=restoredDiaries;if(Array.isArray(data.observations))observations=restoredObservations}
    else{
      records=mergeBackupList(records,restoredRecords,item=>item.date);
      notes=mergeBackupList(notes,restoredNotes,item=>item.id);
      diaries=mergeBackupList(diaries,restoredDiaries,item=>item.date);
      let originalObservations=new Map(observations.filter(item=>item.originalText!==undefined).map(item=>[item.id,item]));observations=mergeBackupList(observations,restoredObservations,item=>item.id).map(item=>{let old=originalObservations.get(item.id);return old&&item.originalText===undefined?{...item,originalText:old.originalText,originalSource:old.originalSource}:item});
    }
    let planCount=window.restoreInsightPlans?.(data.plans,mode,restoredAt)||0,summaryCount=window.restoreInsightSummaries?.(data.summaries,mode,restoredAt)||0,referenceCount=window.restoreReferences?.(data.references,mode,restoredAt)||0,manuscriptCount=window.restoreManuscripts?.(data.manuscripts,mode,restoredAt)||0;
    await restoreBackupDrafts(data.drafts,mode);save();saveNotes();saveDiaries();saveObservations();await window.phdDataStore.flush();
    restoreStatus('正在安全提交恢复结果…');await commitStagedBackupImages(mode);staged=false;
    window.markCloudRestorePending?.();localStorage.setItem('phd-cloud-restore-pending',restoredAt);page('home');restoreStatus(`恢复完成：${data.records.length} 天复盘，${data.notes.length} 条随手记，${manifest.length} 张图片，${(data.diaries||[]).length} 篇日记，${restoredObservations.length} 篇写作记录${referenceCount?`，${referenceCount} 篇参考文献`:''}${manuscriptCount?`，${manuscriptCount} 篇文稿`:''}${planCount?`，${planCount} 条计划`:''}${summaryCount?`，${summaryCount} 个洞见周期`:''}。${stagedResult.compressed?`已为 iPhone 安全压缩 ${stagedResult.compressed} 张大图。`:''}${!Array.isArray(data.observations)?'旧版备份不含写作记录，已保留本机写作记录。':''}${!Array.isArray(data.references)?'旧版备份不含参考文献，已保留本机参考文献。':''}${!Array.isArray(data.manuscripts)?'旧版备份不含文稿，已保留本机文稿。':''}`);
  }catch(error){
    if(staged)await clearRestoreImageStaging().catch(()=>{});
    records=previous['phd-review-records']||[];notes=previous['phd-quick-notes']||[];diaries=previous['phd-diary-records']||[];observations=previous['phd-observation-records']||[];
    window.restoreReferences?.(previous['phd-reference-library']||[],'replace',restoredAt);window.restoreManuscripts?.(previous['phd-manuscripts']||[],'replace',restoredAt);window.restoreInsightPlans?.(previous['phd-insight-plans']||{},'replace',restoredAt);window.restoreInsightSummaries?.(previous['phd-insight-summary-edits']||{},'replace',restoredAt);
    await window.phdDataStore.setMany(previous);await window.phdDataStore.flush();throw new Error(`${error.message||error}（已自动恢复导入前的数据）`);
  }finally{window.endCloudRestoreImport?.()}
}
$('#fullBackup').onclick=exportFullBackup;
