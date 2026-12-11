const CLOUD_CONFIG_KEY='phd-cloud-config',CLOUD_IMAGE_BUCKET='phd-note-images',CLOUD_PARTS_TABLE='phd_sync_parts',CLOUD_SYNC_PARTS=['records','notes','diaries','observations','references','manuscripts','plans','summaries','deleted','images'],CLOUD_IMAGE_MODE_KEY='phd-cloud-image-mode',CLOUD_EMAIL_KEY='phd-cloud-email',CLOUD_IMAGE_LIMIT=500*1024,CLOUD_DELETIONS_KEY='phd-cloud-deletions',CLOUD_RESTORE_PENDING_KEY='phd-cloud-restore-pending',CLOUD_CLEANUP_LAST_KEY='phd-cloud-cleanup-last',CLOUD_SKIPPED_IMAGES_KEY='phd-cloud-skipped-images',CLOUD_REMOTE_STATE_PREFIX='phd-cloud-remote-state:',CLOUD_CLEANUP_INTERVAL=7*24*60*60*1000,CLOUD_AUTO_SYNC_INTERVAL=15*60*1000,CLOUD_IMAGE_CONCURRENCY=2,CLOUD_REQUEST_TIMEOUT=30000,CLOUD_PAYLOAD_REQUEST_TIMEOUT=120000,CLOUD_IMAGE_REQUEST_TIMEOUT=45000,CLOUD_IMAGE_PROCESS_TIMEOUT=15000,CLOUD_AUTO_MONTHLY_BUDGET=4*1000*1000*1000,CLOUD_AUTO_DEVICE_COUNT=2,CLOUD_BILLING_DAY=10,CLOUD_USAGE_KEY='phd-cloud-egress-usage-v1',CLOUD_LAST_PAYLOAD_BYTES_KEY='phd-cloud-last-payload-bytes';
// Publishable key: this is intentionally public client configuration, not a secret.
const CLOUD_DEFAULT_CONFIG=Object.freeze({url:'https://vyabmqgisuoiqvyzbpwf.supabase.co',key:'sb_publishable_mQFR2_NI6wrON63ccrysEQ_lYSUqWy7'});
let cloudClient=null,cloudUser=null,cloudTimer=null,cloudSyncing=false,cloudSyncQueued=false,cloudQueuedPullFirst=false,cloudQueuedManual=false,cloudPasswordRecovery=false,cloudRestoreImporting=false,cloudRemoteImageIds=new Set(),cloudRemoteImageTypes=new Map(),cloudRemoteImageManifest=[],cloudRemotePayload=null,cloudRemoteUpdatedAt=null,cloudRemoteFingerprint='',cloudRemoteParts=new Map(),cloudPartsAvailable=null,cloudProblemImage=null,cloudAutoSyncPaused=false,cloudTransferDownloaded=0;

function cloudConfig(){return CLOUD_DEFAULT_CONFIG}
function cloudImageMode(){return localStorage.getItem(CLOUD_IMAGE_MODE_KEY)||'compressed'}
function saveDesktopSyncSettings(){return window.phdDesktop?.saveSyncSettings?.({config:cloudConfig(),email:localStorage.getItem(CLOUD_EMAIL_KEY)||'',imageMode:cloudImageMode()})?.catch?.(()=>{})}
function cloudStatus(text){let target=$('#cloudStatus');if(target)target.textContent=text}
function cloudImageContext(image){let note=notes.find(item=>item.id===image?.noteId),diary=diaries.find(item=>item.id===image?.noteId),owner=note||diary,kind=note?'随手记':diary?'日记':'未知记录',preview=String(owner?.text||'').replace(/\s+/g,' ').trim().slice(0,28);return {imageId:image?.id||'',noteId:image?.noteId||'',name:image?.name||'未命名图片',kind,date:owner?.date||'',createdAt:owner?.createdAt||owner?.updatedAt||'',preview:preview||'无文字内容'}}
function cloudImageContextText(problem){let time=problem.createdAt?new Date(problem.createdAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}):'';return [problem.kind,problem.date,time,problem.preview].filter(Boolean).join(' · ')}
function attachCloudImageContext(error,image){let problem=cloudImageContext(image),result=error instanceof Error?error:new Error(String(error||'图片同步失败'));result.cloudImage=problem;if(!result.message.includes('位置：'))result.message+=`；位置：${cloudImageContextText(problem)}`;return result}
function setCloudProblem(problem){cloudProblemImage=problem||null;let locate=$('#cloudLocateProblem'),skip=$('#cloudSkipProblem');if(locate){locate.hidden=!cloudProblemImage;locate.textContent=cloudProblemImage?`查看问题图片位置（${cloudProblemImage.kind}）`:'查看问题图片位置'}if(skip)skip.hidden=!cloudProblemImage}
function locateCloudProblem(){if(!cloudProblemImage)return;let note=notes.find(item=>item.id===cloudProblemImage.noteId),diary=diaries.find(item=>item.id===cloudProblemImage.noteId);if(note){page('archive');let input=$('#archiveDate'),button=$('#archiveDateButton');if(input)input.value=note.date;if(button)button.textContent=fmt(note.date);if(typeof calendarMonth!=='undefined')calendarMonth=new Date(`${note.date}T12:00`);archive();setTimeout(()=>typeof openArchiveNoteEditor==='function'&&openArchiveNoteEditor(note),50);return}if(diary){page('diary');setTimeout(()=>typeof editDiary==='function'&&editDiary(diary),50);return}alert(`未找到对应记录。图片文件：${cloudProblemImage.name}\n记录 ID：${cloudProblemImage.noteId}`)}
function skipCloudProblem(){if(!cloudProblemImage?.imageId)return;if(!confirm(`跳过“${cloudProblemImage.name}”的云端同步吗？\n\n本机图片不会删除，但其他设备不会收到这张图片；文字和其他图片会继续同步。`))return;let skipped=cloudSkippedImages();skipped.add(cloudProblemImage.imageId);saveCloudSkippedImages(skipped);let name=cloudProblemImage.name;setCloudProblem(null);cloudStatus(`已跳过“${name}”，正在继续同步…`);syncCloud(true,true)}
function cloudSizeText(bytes){return `${(bytes/1024/1024).toFixed(bytes<1024*1024?2:1)} MB`}
function cloudTransferSize(bytes=null){let target=$('#cloudTransferSize');if(target)target.textContent=bytes===null?'（本次同步待开始）':`（本次同步 ${cloudSizeText(bytes)}）`}
function cloudDateKey(date=new Date()){let y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,'0'),d=String(date.getDate()).padStart(2,'0');return `${y}-${m}-${d}`}
function cloudBillingPeriod(now=new Date()){let start=new Date(now.getFullYear(),now.getMonth()-(now.getDate()<CLOUD_BILLING_DAY?1:0),CLOUD_BILLING_DAY),end=new Date(start.getFullYear(),start.getMonth()+1,CLOUD_BILLING_DAY),days=Math.round((end-start)/86400000);return {start,end,days,key:cloudDateKey(start)}}
function cloudUsageState(){let period=cloudBillingPeriod(),value;try{value=JSON.parse(localStorage.getItem(CLOUD_USAGE_KEY)||'{}')}catch{value={}}if(value.period!==period.key)value={period:period.key,days:{}};if(!value.days||typeof value.days!=='object')value.days={};return value}
function saveCloudUsage(value){localStorage.setItem(CLOUD_USAGE_KEY,JSON.stringify(value));return value}
function cloudUsageInfo(){let period=cloudBillingPeriod(),state=cloudUsageState(),today=cloudDateKey(),used=Math.max(0,Number(state.days[today])||0),daily=CLOUD_AUTO_MONTHLY_BUDGET/CLOUD_AUTO_DEVICE_COUNT/period.days,cycleUsed=Object.values(state.days).reduce((sum,value)=>sum+(Number(value)||0),0),deviceMonthly=CLOUD_AUTO_MONTHLY_BUDGET/CLOUD_AUTO_DEVICE_COUNT;return {period,state,today,used,daily,remaining:Math.max(0,daily-used),cycleUsed,deviceMonthly}}
function cloudRecordDownload(bytes){bytes=Math.max(0,Number(bytes)||0);if(!bytes)return cloudUsageInfo();cloudTransferDownloaded+=bytes;let info=cloudUsageInfo();info.state.days[info.today]=(Number(info.state.days[info.today])||0)+bytes;saveCloudUsage(info.state);renderCloudQuota();return cloudUsageInfo()}
function cloudQuotaError(required=0){let info=cloudUsageInfo(),error=new Error(`今日自动同步额度不足（剩余 ${cloudSizeText(info.remaining)}，待下载约 ${cloudSizeText(required)}）。请导出完整备份包，在另一端合并导入`);error.cloudQuota=true;return error}
function cloudRequireQuota(bytes){let info=cloudUsageInfo();if(bytes>info.remaining)throw cloudQuotaError(bytes);return info}
function renderCloudQuota(){let target=$('#cloudQuotaSummary');if(!target)return;let info=cloudUsageInfo(),cycleEnd=cloudDateKey(info.period.end),totalDaily=info.daily*CLOUD_AUTO_DEVICE_COUNT;target.textContent=`自动同步安全额度：4 GB/月（桌面与 iPhone 各分一半）；今日两端合计 ${cloudSizeText(totalDaily)}，本设备已用 ${cloudSizeText(info.used)} / ${cloudSizeText(info.daily)}；本周期至 ${cycleEnd}。达到额度后请使用完整备份包手动传输。`}
function cloudStorageInfo(){let recordBytes=cloudRemoteParts.size?[...cloudRemoteParts.values()].reduce((sum,item)=>sum+(Number(item?.size)||0),0):(cloudRemotePayload?new Blob([JSON.stringify(cloudRemotePayload)]).size:0),imageBytes=cloudRemoteImageManifest.reduce((sum,item)=>sum+(Number(item?.size)||0),0);return {known:cloudRemoteParts.size>0||!!cloudRemotePayload||cloudRemoteImageManifest.length>0,recordBytes,imageBytes,totalBytes:recordBytes+imageBytes}}
function renderCloudStorageSummary(){let target=$('#cloudStorageSummary');if(!target)return;if(!cloudUser){target.textContent='当前云端同步数据：登录并完成校验后显示。';return}let info=cloudStorageInfo();target.textContent=info.known?`当前云端同步数据（最近校验）：约 ${cloudSizeText(info.totalBytes)}（记录与清单 ${cloudSizeText(info.recordBytes)}，图片 ${cloudSizeText(info.imageBytes)}）。此数值不含 Supabase 索引和系统开销。`:'当前云端同步数据：等待首次同步校验后显示。'}
function cloudWait(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
async function beginCloudRestoreImport(){clearTimeout(cloudTimer);cloudRestoreImporting=true;while(cloudSyncing)await cloudWait(50)}
function endCloudRestoreImport(){cloudRestoreImporting=false;setTimeout(()=>window.scheduleCloudSync?.(),0)}
window.beginCloudRestoreImport=beginCloudRestoreImport;
window.endCloudRestoreImport=endCloudRestoreImport;
async function cloudTimed(task,timeout,label){let timer,timedOut=false,controller=new AbortController(),message=`${label}超时，请检查网络后重试`;try{return await Promise.race([Promise.resolve().then(()=>task(controller.signal)).catch(error=>{if(timedOut)throw new Error(message);throw error}),new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;controller.abort();reject(new Error(message))},timeout)})])}finally{clearTimeout(timer)}}
function cloudAbortable(query,signal){return signal&&typeof query?.abortSignal==='function'?query.abortSignal(signal):query}
function cloudQuotaFailure(error){let message=String(error?.message||error||'');return error?.name==='QuotaExceededError'||/quota|resource.*exhausted|usage.*limit|bandwidth.*limit|egress.*limit/i.test(message)}
function cloudFriendlyError(error){if(!cloudQuotaFailure(error))return error instanceof Error?error:new Error(String(error||'未知错误'));let result=new Error('同步服务流量或本机存储额度已满，已暂停后台自动同步。请等待额度恢复或升级后，再点击“立即同步”。');result.cloudQuota=true;return result}
async function cloudOperation(task,label,{timeout=CLOUD_REQUEST_TIMEOUT,retries=1}={}){let lastError;for(let attempt=0;attempt<=retries;attempt++){try{let result=await cloudTimed(task,timeout,label);if(result?.error)throw result.error;return result}catch(error){lastError=error;if(cloudQuotaFailure(error))throw cloudFriendlyError(error);if(attempt<retries){cloudStatus(`${label}未完成，正在重试…`);await cloudWait(500*(attempt+1))}}}let message=lastError?.message||String(lastError||'未知错误'),result=new Error(message.startsWith(label)?message:`${label}失败：${message}`);if(lastError?.cloudImage)result.cloudImage=lastError.cloudImage;throw result}
function cloudHasContent(){let plans=window.getInsightPlansForSync?.(),summaries=window.getInsightSummariesForSync?.();return records.length||notes.length||diaries.length||observations.length||cloudReferences().length||cloudManuscripts().length||Object.keys(plans?.week||{}).length||Object.keys(plans?.month||{}).length||Object.keys(summaries||{}).length}
function cloudRestorePending(){return !!localStorage.getItem(CLOUD_RESTORE_PENDING_KEY)}
function markCloudRestorePending(){localStorage.setItem(CLOUD_RESTORE_PENDING_KEY,new Date().toISOString());refreshCloudDeleteWatch()}
window.markCloudRestorePending=markCloudRestorePending;
function cloudStamp(item){return new Date(item?.updatedAt||item?.createdAt||0).getTime()||0}
function cloudItemSignature(item){return JSON.stringify(stableCloudValue(item||{}))}
function mergeCloudList(local,remote,key){let output=new Map(local.map(item=>[item[key],item]));for(let item of remote||[]){let existing=output.get(item[key]);if(!existing){output.set(item[key],item);continue}let remoteStamp=cloudStamp(item),localStamp=cloudStamp(existing);if(remoteStamp>localStamp){output.set(item[key],item);continue}if(remoteStamp===localStamp){let remoteValue=cloudItemSignature(item),localValue=cloudItemSignature(existing);if(remoteValue!==localValue&&(remoteValue.length>localValue.length||(remoteValue.length===localValue.length&&remoteValue>localValue)))output.set(item[key],item)}}return [...output.values()]}
function mergeCloudObservations(local,remote){let merged=mergeCloudList(local,remote,'id'),originals=new Map();for(let item of [...(local||[]),...(remote||[])]){if(typeof item.originalText!=='string')continue;let current=originals.get(item.id);if(!current||item.originalSource==='first-save'&&current.originalSource!=='first-save')originals.set(item.id,item)}return merged.map(item=>{let original=originals.get(item.id);return original?{...item,originalText:original.originalText,originalSource:original.originalSource}:item})}
function cloudStoredList(key){let value=window.phdDataStore.get(key,[]);return Array.isArray(value)?value:[]}
function cloudReferences(){return window.getReferencesForSync?.()||cloudStoredList('phd-reference-library')}
function cloudManuscripts(){return window.getManuscriptsForSync?.()||cloudStoredList('phd-manuscripts')}
function applyCloudReferences(items){if(window.applyReferencesFromCloud)window.applyReferencesFromCloud(items);else window.phdDataStore.set('phd-reference-library',items).catch(window.reportDataSaveError)}
function applyCloudManuscripts(items){if(window.applyManuscriptsFromCloud)window.applyManuscriptsFromCloud(items);else window.phdDataStore.set('phd-manuscripts',items).catch(window.reportDataSaveError)}
async function persistCloudCoreData(){let values={'phd-review-records':records,'phd-quick-notes':notes,'phd-diary-records':diaries,'phd-observation-records':observations};if(!window.phdDataStore)throw new Error('IndexedDB 数据存储尚未就绪');return window.phdDataStore.setMany(values)}
function cloudDeletions(){try{return JSON.parse(localStorage.getItem(CLOUD_DELETIONS_KEY)||'[]').filter(item=>item?.kind&&item?.id)}catch{return []}}
function cloudSkippedImages(){try{return new Set(JSON.parse(localStorage.getItem(CLOUD_SKIPPED_IMAGES_KEY)||'[]').filter(Boolean))}catch{return new Set()}}
function saveCloudSkippedImages(ids){let values=[...new Set(ids||[])];if(values.length)localStorage.setItem(CLOUD_SKIPPED_IMAGES_KEY,JSON.stringify(values));else localStorage.removeItem(CLOUD_SKIPPED_IMAGES_KEY);return new Set(values)}
function saveCloudDeletions(items){let latest=new Map();for(let item of items||[]){let key=`${item.kind}:${item.id}`,existing=latest.get(key),newer=!existing||new Date(item.deletedAt||0)>=new Date(existing.deletedAt||0),imageIds=[...new Set([...(existing?.imageIds||[]),...(item.imageIds||[])])],imagesRemovedAt=existing?.imagesRemovedAt||item.imagesRemovedAt||'';latest.set(key,{kind:item.kind,id:item.id,deletedAt:newer?(item.deletedAt||new Date().toISOString()):(existing.deletedAt||new Date().toISOString()),imageIds,imagesRemovedAt})}localStorage.setItem(CLOUD_DELETIONS_KEY,JSON.stringify([...latest.values()]));return [...latest.values()]}
function rememberCloudDeletion(kind,id,imageIds=[]){if(!id)return;saveCloudDeletions([...cloudDeletions(),{kind,id,deletedAt:new Date().toISOString(),imageIds}])}
window.rememberCloudDeletion=rememberCloudDeletion;
function deletionSet(items=cloudDeletions()){return new Set(items.map(item=>`${item.kind}:${item.id}`))}
function keepRestoredItems(items){
  if(!cloudRestorePending())return items;
  let recordIds=new Set(records.map(item=>item.id||item.date)),noteIds=new Set(notes.map(item=>item.id)),diaryIds=new Set(diaries.map(item=>item.id)),observationIds=new Set(observations.map(item=>item.id)),referenceIds=new Set(cloudReferences().map(item=>item.id)),manuscriptIds=new Set(cloudManuscripts().map(item=>item.id));
  return (items||[]).filter(item=>!((item.kind==='record'&&recordIds.has(item.id))||(item.kind==='note'&&noteIds.has(item.id))||(item.kind==='diary'&&diaryIds.has(item.id))||(item.kind==='observation'&&observationIds.has(item.id))||(item.kind==='reference'&&referenceIds.has(item.id))||(item.kind==='manuscript'&&manuscriptIds.has(item.id))));
}
let applyingCloudDeletions=false;
const originalDeleteStoredImages=deleteNoteImages;
deleteNoteImages=async function(noteIds){
  let ids=[...(noteIds||[])];
  if(!applyingCloudDeletions&&ids.length){let images=await allNoteImages();for(let id of ids){let kind=notes.some(item=>item.id===id)?'note':diaries.some(item=>item.id===id)?'diary':'note';rememberCloudDeletion(kind,id,images.filter(image=>image.noteId===id).map(image=>image.id))}}
  return originalDeleteStoredImages(ids);
};
async function applyCloudDeletions(items=cloudDeletions()){
  let removed=deletionSet(items),recordKey=item=>item.id||item.date,noteIds=notes.filter(item=>removed.has(`note:${item.id}`)).map(item=>item.id),diaryIds=diaries.filter(item=>removed.has(`diary:${item.id}`)).map(item=>item.id);
  applyingCloudDeletions=true;
  try{if(noteIds.length)await deleteNoteImages(noteIds);if(diaryIds.length)await deleteDiaryImages(diaryIds);records=records.filter(item=>!removed.has(`record:${recordKey(item)}`));notes=notes.filter(item=>!removed.has(`note:${item.id}`));diaries=diaries.filter(item=>!removed.has(`diary:${item.id}`));observations=observations.filter(item=>!removed.has(`observation:${item.id}`));applyCloudReferences(cloudReferences().filter(item=>!removed.has(`reference:${item.id}`)));applyCloudManuscripts(cloudManuscripts().filter(item=>!removed.has(`manuscript:${item.id}`)))}finally{applyingCloudDeletions=false}
}
let knownCloudRecordKeys=new Set(records.map(item=>item.id||item.date)),knownCloudNoteIds=new Set(notes.map(item=>item.id)),knownCloudDiaryIds=new Set(diaries.map(item=>item.id)),knownCloudObservationIds=new Set(observations.map(item=>item.id));
function watchCloudDeletes(){
  // A restore replaces local lists in one operation. It is not a user deletion
  // and must never create cloud deletion tombstones.
  if(cloudRestorePending()){refreshCloudDeleteWatch();return}
  let currentRecords=new Set(records.map(item=>item.id||item.date)),currentNotes=new Set(notes.map(item=>item.id)),currentDiaries=new Set(diaries.map(item=>item.id)),currentObservations=new Set(observations.map(item=>item.id));
  for(let id of knownCloudRecordKeys)if(!currentRecords.has(id))rememberCloudDeletion('record',id);
  for(let id of knownCloudNoteIds)if(!currentNotes.has(id))rememberCloudDeletion('note',id);
  for(let id of knownCloudDiaryIds)if(!currentDiaries.has(id))rememberCloudDeletion('diary',id);
  for(let id of knownCloudObservationIds)if(!currentObservations.has(id))rememberCloudDeletion('observation',id);
  knownCloudRecordKeys=currentRecords;knownCloudNoteIds=currentNotes;knownCloudDiaryIds=currentDiaries;knownCloudObservationIds=currentObservations;
}
function refreshCloudDeleteWatch(){knownCloudRecordKeys=new Set(records.map(item=>item.id||item.date));knownCloudNoteIds=new Set(notes.map(item=>item.id));knownCloudDiaryIds=new Set(diaries.map(item=>item.id));knownCloudObservationIds=new Set(observations.map(item=>item.id))}

function renderCloudSettings(){
  let connected=!!cloudUser,recovering=connected&&cloudPasswordRecovery;
  $('#cloudImageMode').value=cloudImageMode();
  $('#cloudEmail').value=cloudUser?.email||localStorage.getItem(CLOUD_EMAIL_KEY)||'';
  $('#cloudEmail').disabled=connected;
  $('#cloudPassword').disabled=connected;
  $('#cloudPasswordLogin').hidden=connected;
  $('#cloudRegister').hidden=connected;
  $('#cloudLogin').hidden=connected;
  $('#cloudResetPassword').hidden=connected;
  $('#cloudRecovery').hidden=!recovering;
  $('#cloudSyncNow').hidden=!connected||recovering;
  $('#cloudSignOut').hidden=!connected;
  $('#cloudStatus').textContent=recovering?'请设置新密码；完成后即可继续自动同步。':connected?`已登录 ${cloudUser.email}，记录会自动同步。`:'请输入邮箱和密码登录。';
  cloudTransferSize();
  renderCloudQuota();
  renderCloudStorageSummary();
}

function ensureCloudSettings(){
  if($('#cloudSettings'))return;
  let section=document.createElement('article');
  section.id='cloudSettings';
  section.innerHTML='<h2>多端自动同步</h2><label class="cloud-image-mode" style="display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;margin:8px 0 12px"><span>图片同步方式</span><select id="cloudImageMode" style="width:auto;max-width:62vw;margin:0"><option value="compressed">自动压缩至 500 KB（推荐）</option><option value="original">保留原图</option></select></label><p>使用同一账号登录后，iPhone 网页版与 Windows 桌面版会自动同步复盘、随手记、日记、写作、参考文献、文稿和图片。</p><p id="cloudQuotaSummary" class="status"></p><p id="cloudStorageSummary" class="status">当前云端同步数据：正在读取…</p><div class="cloud-credentials" style="display:grid;gap:10px;margin:12px 0 4px"><input id="cloudEmail" class="cloud-field" style="width:100%;box-sizing:border-box;border:0;border-radius:11px;padding:12px;background:#e5e5ea;color:#1c1c1e;font:inherit;margin:0" type="email" placeholder="登录邮箱"><div style="display:flex;gap:8px"><input id="cloudPassword" class="cloud-field" style="flex:1;width:100%;box-sizing:border-box;border:0;border-radius:11px;padding:12px;background:#e5e5ea;color:#1c1c1e;font:inherit;margin:0" type="password" placeholder="密码（Windows 与 iPhone 使用同一密码）"><button id="cloudTogglePassword" class="plain" type="button" aria-label="显示密码">显示</button></div></div><button id="cloudPasswordLogin" type="button">邮箱密码登录</button><button id="cloudResetPassword" class="plain" type="button">忘记密码</button><button id="cloudRegister" class="plain" type="button">首次注册账号</button><button id="cloudLogin" class="plain" type="button">或发送登录链接</button><div id="cloudRecovery" hidden><p>请设置至少 6 位的新密码：</p><input id="cloudNewPassword" class="cloud-field" type="password" placeholder="新密码（至少 6 位）"><input id="cloudNewPasswordConfirm" class="cloud-field" type="password" placeholder="再次输入新密码"><button id="cloudUpdatePassword" type="button">保存新密码</button></div><button id="cloudSyncNow" type="button">检查自动同步</button><button id="cloudExportBackup" class="plain" type="button">导出完整备份包手动传输</button><button id="cloudSignOut" class="plain" type="button">退出登录</button><p id="cloudStatus" class="status"></p><button id="cloudLocateProblem" class="plain" type="button" hidden>查看问题图片位置</button><button id="cloudSkipProblem" class="plain" type="button" hidden>跳过此图片并继续同步</button>';
  let transferSize=document.createElement('small');transferSize.id='cloudTransferSize';transferSize.style.cssText='font-size:13px;font-weight:400;color:#8e8e93';section.querySelector('h2').append(' ',transferSize);
  $('#preferences').prepend(section);
  $('#cloudImageMode').onchange=event=>{localStorage.setItem(CLOUD_IMAGE_MODE_KEY,event.target.value);saveDesktopSyncSettings();cloudStatus(event.target.value==='original'?'下次同步将上传原图。':'下次同步将把图片压缩至 500 KB。');window.scheduleCloudSync?.()};
  $('#cloudPasswordLogin').onclick=()=>passwordCloudLogin(false);
  $('#cloudTogglePassword').onclick=()=>{let input=$('#cloudPassword'),show=input.type==='password';input.type=show?'text':'password';$('#cloudTogglePassword').textContent=show?'隐藏':'显示';$('#cloudTogglePassword').setAttribute('aria-label',show?'隐藏密码':'显示密码')};
  $('#cloudResetPassword').onclick=requestCloudPasswordReset;
  $('#cloudRegister').onclick=()=>passwordCloudLogin(true);
  $('#cloudLogin').onclick=sendCloudLogin;
  $('#cloudUpdatePassword').onclick=updateCloudPassword;
  $('#cloudSyncNow').onclick=()=>syncCloud(true,true,true);
  $('#cloudExportBackup').onclick=()=>exportFullBackup();
  $('#cloudSignOut').onclick=signOutCloud;
  $('#cloudLocateProblem').onclick=locateCloudProblem;
  $('#cloudSkipProblem').onclick=skipCloudProblem;
}

async function connectCloud(){
  let {url,key}=cloudConfig();
  if(!window.supabase){
    cloudStatus('正在加载同步组件…');
    try{await window.loadSupabaseSdk?.();}catch{return cloudStatus('同步组件未加载。请检查网络后重试。')}
    if(!window.supabase)return cloudStatus('同步组件未加载。请检查网络后重试。');
  }
  localStorage.setItem(CLOUD_CONFIG_KEY,JSON.stringify({url,key}));
  saveDesktopSyncSettings();
  cloudClient=window.supabase.createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  cloudClient.auth.onAuthStateChange((event,session)=>{let previousUserId=cloudUser?.id;cloudUser=session?.user||null;if(cloudUser?.id&&cloudUser.id!==previousUserId)restoreCloudRemoteState();if(!cloudUser)clearCloudRemoteState();if(event==='PASSWORD_RECOVERY'&&cloudUser)cloudPasswordRecovery=true;if(event==='SIGNED_OUT'){cloudPasswordRecovery=false;cloudAutoSyncPaused=false}renderCloudSettings();if(cloudUser&&!cloudPasswordRecovery&&['INITIAL_SESSION','SIGNED_IN','USER_UPDATED'].includes(event))syncCloud(true)});
  let {data:{session}}=await cloudClient.auth.getSession();cloudUser=session?.user||null;if(cloudUser)restoreCloudRemoteState();
  renderCloudSettings();
}

async function sendCloudLogin(){
  if(!cloudClient)return cloudStatus('请先保存云端配置。');
  let email=$('#cloudEmail').value.trim();if(!email)return cloudStatus('请输入登录邮箱。');localStorage.setItem(CLOUD_EMAIL_KEY,email);saveDesktopSyncSettings();
  cloudStatus('正在发送登录链接…');
  let {error}=await cloudClient.auth.signInWithOtp({email,options:{emailRedirectTo:location.href.split('#')[0]}});
  cloudStatus(error?`发送失败：${error.message}`:'登录链接已发送，请在此设备的邮箱中打开链接。');
}

function cloudRecoveryRedirect(){
  // Electron 的 file:// 地址不能作为 Supabase 邮件重定向地址；此时由
  // Supabase 项目中配置的 Site URL 接收重设链接，避免写死错误的 Pages 地址。
  return location.protocol==='file:'?null:location.href.split('#')[0];
}

async function requestCloudPasswordReset(){
  if(!cloudClient)return cloudStatus('请先保存云端配置。');
  let email=$('#cloudEmail').value.trim();
  if(!email)return cloudStatus('请输入需要找回的登录邮箱。');
  localStorage.setItem(CLOUD_EMAIL_KEY,email);saveDesktopSyncSettings();
  cloudStatus('正在发送重设密码链接…');
  try{
    const redirectTo=cloudRecoveryRedirect();
    let {error}=await cloudClient.auth.resetPasswordForEmail(email,redirectTo?{redirectTo}:undefined);
    cloudStatus(error?`发送失败：${error.message}`:'重设链接已发送。请在邮件中打开链接，并在返回的页面设置新密码。');
  }catch(error){cloudStatus(`发送失败：${error.message||'无法连接同步服务。'}`)}
}

async function updateCloudPassword(){
  if(!cloudClient||!cloudUser||!cloudPasswordRecovery)return cloudStatus('请从重设密码邮件中的链接返回后，再设置新密码。');
  let password=$('#cloudNewPassword').value,confirmPassword=$('#cloudNewPasswordConfirm').value;
  if(password.length<6)return cloudStatus('新密码至少需要 6 位。');
  if(password!==confirmPassword)return cloudStatus('两次输入的新密码不一致。');
  cloudStatus('正在保存新密码…');
  try{
    let {error}=await cloudClient.auth.updateUser({password});
    if(error)return cloudStatus(`保存失败：${error.message}`);
    cloudPasswordRecovery=false;
    $('#cloudPassword').value='';
    renderCloudSettings();
    cloudStatus('新密码已保存。现在可在 iPhone、Windows 和 Android 使用该密码登录。');
    syncCloud(true);
  }catch(error){cloudStatus(`保存失败：${error.message||'请重新打开重设链接后再试。'}`)}
}

function cloudNetworkFailure(error){return /load failed|failed to fetch|fetch failed|network(?:error| request failed)?|network connection|timeout|aborted/i.test(String(error?.message||error||''))}
function cloudLoginFailureText(error){let message=String(error?.message||error||'未知错误');return cloudNetworkFailure(error)?'无法连接同步服务。已自动重试，请检查 Wi‑Fi/蜂窝网络后再试。':message}
async function passwordCloudLogin(register){
  if(!cloudClient)return cloudStatus('请先保存云端配置。');
  let email=$('#cloudEmail').value.trim(),password=$('#cloudPassword').value;
  if(!email||password.length<6)return cloudStatus('请输入邮箱和至少 6 位的密码。');
  localStorage.setItem(CLOUD_EMAIL_KEY,email);saveDesktopSyncSettings();
  let action=register?'注册':'登录',result,error;
  for(let attempt=0;attempt<3;attempt++){
    cloudStatus(attempt?`${action}连接未完成，正在重试…`:`正在${action}…`);
    try{
      result=await cloudTimed(()=>register?cloudClient.auth.signUp({email,password,options:{emailRedirectTo:location.href.split('#')[0]}}):cloudClient.auth.signInWithPassword({email,password}),20000,action);
      error=result?.error;
      if(!error)break;
      if(!cloudNetworkFailure(error))return cloudStatus(`${action}失败：${error.message}`);
    }catch(caught){error=caught;if(!cloudNetworkFailure(caught))break}
    if(attempt<2)await cloudWait(700*(attempt+1));
  }
  if(error)return cloudStatus(`${action}失败：${cloudLoginFailureText(error)}`);
  if(register&&!result?.data?.session)cloudStatus('注册成功，请在邮箱中完成验证后，再回来点击“邮箱密码登录”。');
}

async function signOutCloud(){
  if(cloudClient)await cloudClient.auth.signOut();
  clearCloudRemoteState();cloudUser=null;cloudAutoSyncPaused=false;renderCloudSettings();cloudStatus('已退出登录。本机记录仍会保留。');
}

function cloudSnapshot(images=[],skipped=new Set()){
  let withoutSkipped=item=>({...item,images:(item.images||[]).filter(id=>!skipped.has(id))});
  return {version:2,records,notes:notes.map(withoutSkipped),diaries:diaries.map(withoutSkipped),observations,references:cloudReferences(),manuscripts:cloudManuscripts(),plans:window.getInsightPlansForSync?.()||{},summaries:window.getInsightSummariesForSync?.()||{},deleted:cloudDeletions(),images};
}

function stableCloudValue(value){if(Array.isArray(value))return value.map(stableCloudValue);if(value&&typeof value==='object')return Object.keys(value).sort().reduce((output,key)=>(output[key]=stableCloudValue(value[key]),output),{});return value}
function cloudComparablePayload(payload){if(!payload)return null;let sorted=(items,key)=>[...(items||[])].sort((a,b)=>String(key(a)).localeCompare(String(key(b))));return {version:payload.version||2,records:sorted(payload.records,item=>item.id||item.date),notes:sorted(payload.notes,item=>item.id),diaries:sorted(payload.diaries,item=>item.id||item.date),observations:sorted(payload.observations,item=>item.id),references:sorted(payload.references,item=>item.id),manuscripts:sorted(payload.manuscripts,item=>item.id),plans:payload.plans||{},summaries:payload.summaries||{},deleted:sorted(payload.deleted,item=>`${item.kind}:${item.id}`),images:sorted(payload.images,item=>item.id)}}
function cloudPayloadSignature(payload){return payload?JSON.stringify(stableCloudValue(cloudComparablePayload(payload))):''}
function cloudPayloadEqual(left,right){return !!left&&!!right&&cloudPayloadSignature(left)===cloudPayloadSignature(right)}
function cloudPayloadFingerprint(payload){let value=cloudPayloadSignature(payload),first=2166136261,second=5381;for(let index=0;index<value.length;index++){let code=value.charCodeAt(index);first=Math.imul(first^code,16777619);second=Math.imul(second,33)^code}return `${value.length}:${(first>>>0).toString(36)}:${(second>>>0).toString(36)}`}
function cloudValueFingerprint(value){let text=JSON.stringify(stableCloudValue(value)),first=2166136261,second=5381;for(let index=0;index<text.length;index++){let code=text.charCodeAt(index);first=Math.imul(first^code,16777619);second=Math.imul(second,33)^code}return `${text.length}:${(first>>>0).toString(36)}:${(second>>>0).toString(36)}`}
function cloudPayloadParts(payload){return Object.fromEntries(CLOUD_SYNC_PARTS.map(part=>[part,payload?.[part]??(['plans','summaries'].includes(part)?{}:[])]))}
function cloudPartsMatch(parts){return CLOUD_SYNC_PARTS.every(part=>cloudRemoteParts.get(part)?.hash===cloudValueFingerprint(parts[part]))}
function cloudPartsMissing(error){let message=String(error?.message||error||'');return error?.code==='42P01'||error?.code==='PGRST205'||/phd_sync_parts.*(not found|does not exist|schema cache)|relation.*phd_sync_parts/i.test(message)}
function cloudRemoteStateKey(){return cloudUser?.id?`${CLOUD_REMOTE_STATE_PREFIX}${cloudUser.id}`:''}
function persistCloudRemoteState(){let key=cloudRemoteStateKey();if(!key)return;let state={updatedAt:cloudRemoteUpdatedAt||'',fingerprint:cloudRemoteFingerprint||'',images:cloudRemoteImageManifest||[],parts:[...cloudRemoteParts.entries()]};try{localStorage.setItem(key,JSON.stringify(state))}catch{}}
function restoreCloudRemoteState(){let key=cloudRemoteStateKey(),state=null;try{state=key?JSON.parse(localStorage.getItem(key)||'null'):null}catch{}cloudRemoteUpdatedAt=state?.updatedAt||null;cloudRemoteFingerprint=state?.fingerprint||'';cloudRemoteImageManifest=Array.isArray(state?.images)?state.images:[];cloudRemoteImageIds=new Set(cloudRemoteImageManifest.map(image=>image.id));cloudRemoteImageTypes=new Map(cloudRemoteImageManifest.map(image=>[image.id,image.type]));cloudRemoteParts=new Map(Array.isArray(state?.parts)?state.parts:[]);cloudRemotePayload=null;renderCloudStorageSummary()}
function clearCloudRemoteState({forget=false}={}){let key=cloudRemoteStateKey();if(forget&&key)localStorage.removeItem(key);cloudRemoteUpdatedAt=null;cloudRemoteFingerprint='';cloudRemoteImageManifest=[];cloudRemoteImageIds.clear();cloudRemoteImageTypes.clear();cloudRemoteParts.clear();cloudRemotePayload=null;renderCloudStorageSummary()}
function rememberCloudRemotePayload(payload,updatedAt){cloudRemotePayload=payload||null;cloudRemoteUpdatedAt=updatedAt||null;cloudRemoteFingerprint=payload?cloudPayloadFingerprint(payload):'';cloudRemoteImageManifest=[...(payload?.images||[])];cloudRemoteImageIds=new Set(cloudRemoteImageManifest.map(image=>image.id));cloudRemoteImageTypes=new Map(cloudRemoteImageManifest.map(image=>[image.id,image.type]));persistCloudRemoteState();renderCloudStorageSummary()}
function cloudPayloadMatchesRemote(payload){return cloudRemotePayload?cloudPayloadEqual(payload,cloudRemotePayload):!!cloudRemoteFingerprint&&cloudPayloadFingerprint(payload)===cloudRemoteFingerprint}
function cloudLocalSignature(){return cloudPayloadSignature({version:2,records,notes,diaries,observations,references:cloudReferences(),manuscripts:cloudManuscripts(),plans:window.getInsightPlansForSync?.()||{},summaries:window.getInsightSummariesForSync?.()||{},deleted:cloudDeletions(),images:[]})}
function cloudCleanupDue(){let last=Number(localStorage.getItem(CLOUD_CLEANUP_LAST_KEY)||0);if(!last){localStorage.setItem(CLOUD_CLEANUP_LAST_KEY,String(Date.now()));return false}return Date.now()-last>=CLOUD_CLEANUP_INTERVAL}
function cloudConflictError(){let error=new Error('检测到另一台设备刚刚更新了数据');error.cloudConflict=true;return error}
async function saveCloudPayload(payload){
  let updatedAt=new Date().toISOString();
  if(cloudRemoteUpdatedAt){
    let result=await cloudOperation(()=>cloudClient.from('phd_sync_data').update({payload,updated_at:updatedAt}).eq('user_id',cloudUser.id).eq('updated_at',cloudRemoteUpdatedAt).select('updated_at').maybeSingle(),'保存同步记录');
    if(!result.data)throw cloudConflictError();
    rememberCloudRemotePayload(payload,result.data.updated_at||updatedAt);
    return payload;
  }
  try{
    let result=await cloudOperation(()=>cloudClient.from('phd_sync_data').insert({user_id:cloudUser.id,payload,updated_at:updatedAt}).select('updated_at').maybeSingle(),'创建同步记录',{retries:0});
    if(!result.data)throw cloudConflictError();
    rememberCloudRemotePayload(payload,result.data.updated_at||updatedAt);
    return payload;
  }catch(error){if(error.cloudConflict||/duplicate|unique|23505/i.test(error.message))throw cloudConflictError();throw error}
}

async function decodeCloudImage(blob){
  if(window.createImageBitmap)return cloudTimed(()=>createImageBitmap(blob),CLOUD_IMAGE_PROCESS_TIMEOUT,'读取图片');
  return cloudTimed(()=>new Promise((resolve,reject)=>{let url=URL.createObjectURL(blob),image=new Image();image.onload=()=>{URL.revokeObjectURL(url);resolve(image)};image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('图片无法读取'))};image.src=url}),CLOUD_IMAGE_PROCESS_TIMEOUT,'读取图片');
}
function cloudCanvasBlob(canvas,quality){return cloudTimed(()=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('图片压缩失败')),'image/jpeg',quality)),CLOUD_IMAGE_PROCESS_TIMEOUT,'压缩图片')}
async function compressCloudImage(image){
  let original={blob:image.blob,type:image.type||image.blob.type||'image/jpeg'};
  if(cloudImageMode()==='original'||image.blob.size<=CLOUD_IMAGE_LIMIT||original.type==='image/gif')return original;
  let source;
  try{
    source=await decodeCloudImage(image.blob);
    let originalWidth=source.width,originalHeight=source.height,scale=Math.min(1,2048/Math.max(originalWidth,originalHeight)),best;
    for(let round=0;round<3;round++){
      let canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(originalWidth*scale));canvas.height=Math.max(1,Math.round(originalHeight*scale));let context=canvas.getContext('2d');if(!context)throw new Error('无法创建图片画布');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(source,0,0,canvas.width,canvas.height);
      for(let quality of [.82,.62,.44]){let result=await cloudCanvasBlob(canvas,quality);if(!best||result.size<best.size)best=result;if(result.size<=CLOUD_IMAGE_LIMIT)return {blob:result,type:'image/jpeg'}}
      let ratio=Math.sqrt(CLOUD_IMAGE_LIMIT/Math.max(best?.size||CLOUD_IMAGE_LIMIT,1));scale*=Math.max(.42,Math.min(.78,ratio*.9));
    }
    return best&&best.size<image.blob.size?{blob:best,type:'image/jpeg'}:original;
  }catch{return original}finally{source?.close?.()}
}
async function uploadCloudImages(images){
  let cloudImageTypes=new Map(),cloudImageSizes=new Map(),uploadedBytes=0,cursor=0,completed=0,firstError=null,stopped=false;
  async function worker(){while(!stopped&&cursor<images.length){let index=cursor++,image=images[index],path=`${cloudUser.id}/${image.id}`,label=`图片“${image.name||index+1}”`;try{if(!image.blob||typeof image.blob.arrayBuffer!=='function'||!Number.isFinite(image.blob.size)||image.blob.size<=0)throw new Error(`${label}内容为空，请删除后重新添加`);cloudStatus(`正在处理图片 ${index+1}/${images.length}…`);let upload=await compressCloudImage(image),content=await cloudTimed(()=>upload.blob.arrayBuffer(),CLOUD_IMAGE_PROCESS_TIMEOUT,`${label}读取`);if(!content?.byteLength)throw new Error(`${label}内容为空，请删除后重新添加`);cloudStatus(`正在上传图片 ${completed+1}/${images.length}…`);await cloudOperation(()=>cloudClient.storage.from(CLOUD_IMAGE_BUCKET).upload(path,content,{upsert:true,contentType:upload.type}),`${label}上传`,{timeout:CLOUD_IMAGE_REQUEST_TIMEOUT,retries:1});cloudImageTypes.set(image.id,upload.type);cloudImageSizes.set(image.id,content.byteLength);uploadedBytes+=content.byteLength;completed++;cloudStatus(`已上传图片 ${completed}/${images.length}`)}catch(error){firstError=firstError||attachCloudImageContext(error,image);stopped=true}}}
  await Promise.all(Array.from({length:Math.min(CLOUD_IMAGE_CONCURRENCY,images.length)},()=>worker()));
  if(firstError)throw firstError;
  return {cloudImageTypes,cloudImageSizes,uploadedBytes};
}
async function removeDeletedCloudImages(){
  let pending=cloudDeletions().filter(item=>item.imageIds?.length&&!item.imagesRemovedAt),paths=[...new Set(pending.flatMap(item=>item.imageIds.map(id=>`${cloudUser.id}/${id}`)))];
  for(let index=0;index<paths.length;index+=100)await cloudOperation(()=>cloudClient.storage.from(CLOUD_IMAGE_BUCKET).remove(paths.slice(index,index+100)),'清理已删除图片');
  if(pending.length)saveCloudDeletions(cloudDeletions().map(item=>pending.some(candidate=>candidate.kind===item.kind&&candidate.id===item.id)?{...item,imagesRemovedAt:new Date().toISOString()}:item));
  return paths.length;
}
async function removeOrphanCloudImages(activeImages){
  let activeIds=new Set(activeImages.map(image=>image.id)),objects=[],offset=0;
  while(true){let {data}=await cloudOperation(()=>cloudClient.storage.from(CLOUD_IMAGE_BUCKET).list(cloudUser.id,{limit:1000,offset,sortBy:{column:'name',order:'asc'}}),'读取云端图片清单');objects.push(...(data||[]));if(!data||data.length<1000)break;offset+=data.length}
  let stale=objects.filter(item=>item.name&&!item.name.includes('/')&&!activeIds.has(item.name)).map(item=>`${cloudUser.id}/${item.name}`);
  for(let index=0;index<stale.length;index+=100)await cloudOperation(()=>cloudClient.storage.from(CLOUD_IMAGE_BUCKET).remove(stale.slice(index,index+100)),'清理无主图片');
  return stale.length;
}

async function downloadCloudImages(images){
  let existing=new Set(await allNoteImageIds()),pending=(images||[]).filter(meta=>!existing.has(meta.id)),completed=0;
  let estimated=pending.reduce((sum,meta)=>sum+(Number(meta.size)||CLOUD_IMAGE_LIMIT),0);if(estimated)cloudRequireQuota(estimated);
  for(let meta of pending){
    let {data}=await cloudOperation(()=>cloudClient.storage.from(CLOUD_IMAGE_BUCKET).download(`${cloudUser.id}/${meta.id}`),`图片 ${meta.name||meta.id} 下载`,{timeout:CLOUD_IMAGE_REQUEST_TIMEOUT,retries:1});
    if(!data)throw new Error(`图片 ${meta.name||meta.id} 下载失败`);
    try{await restoreNoteImages([{...meta,blob:data}])}catch(error){let friendly=cloudFriendlyError(error);friendly.cloudImage=cloudImageContext(meta);throw friendly}
    cloudRecordDownload(data.size||Number(meta.size)||CLOUD_IMAGE_LIMIT);
    completed++;cloudStatus(`正在下载图片 ${completed}/${pending.length}…`);
  }
  return completed;
}

function rememberCloudParts(rows){
  cloudRemoteParts=new Map((rows||[]).map(row=>[row.part,{hash:row.content_hash,updatedAt:row.updated_at,size:Number(row.size_bytes)||0}]));
  let newest=[...cloudRemoteParts.values()].map(item=>item.updatedAt).filter(Boolean).sort().at(-1);if(newest)cloudRemoteUpdatedAt=newest;
  persistCloudRemoteState();renderCloudStorageSummary();
}

async function listCloudParts(){
  let {data}=await cloudOperation(()=>cloudClient.from(CLOUD_PARTS_TABLE).select('part,content_hash,updated_at,size_bytes').eq('user_id',cloudUser.id),'检查增量同步清单');
  cloudPartsAvailable=true;return data||[];
}

async function saveCloudPart(part,payload){
  let contentHash=cloudValueFingerprint(payload),updatedAt=new Date().toISOString(),text=JSON.stringify(payload),sizeBytes=new Blob([text]).size,row={payload,content_hash:contentHash,updated_at:updatedAt,size_bytes:sizeBytes},known=cloudRemoteParts.get(part),result;
  if(known?.updatedAt){
    result=await cloudOperation(()=>cloudClient.from(CLOUD_PARTS_TABLE).update(row).eq('user_id',cloudUser.id).eq('part',part).eq('updated_at',known.updatedAt).select('content_hash,updated_at,size_bytes').maybeSingle(),`保存${cloudPartLabel(part)}`);
    if(!result.data)throw cloudConflictError();
  }else{
    try{result=await cloudOperation(()=>cloudClient.from(CLOUD_PARTS_TABLE).insert({user_id:cloudUser.id,part,...row}).select('content_hash,updated_at,size_bytes').maybeSingle(),`创建${cloudPartLabel(part)}`,{retries:0})}catch(error){if(error.cloudConflict||/duplicate|unique|23505/i.test(error.message))throw cloudConflictError();throw error}
    if(!result.data)throw cloudConflictError();
  }
  cloudRemoteParts.set(part,{hash:result.data.content_hash||contentHash,updatedAt:result.data.updated_at||updatedAt,size:Number(result.data.size_bytes)||sizeBytes});cloudRemoteUpdatedAt=result.data.updated_at||updatedAt;persistCloudRemoteState();return sizeBytes;
}

function cloudPartLabel(part){return ({records:'复盘',notes:'随手记',diaries:'日记',observations:'洞见',references:'参考文献',manuscripts:'文稿',plans:'计划',summaries:'总结',deleted:'删除记录',images:'图片清单'})[part]||part}

async function applyCloudParts(rows){
  let values=new Map((rows||[]).map(row=>[row.part,row.payload]));
  if(values.has('records'))records=mergeCloudList(records,values.get('records')||[],'date');
  if(values.has('notes'))notes=mergeCloudList(notes,values.get('notes')||[],'id');
  if(values.has('diaries'))diaries=mergeCloudList(diaries,values.get('diaries')||[],'date');
  if(values.has('observations'))observations=mergeCloudObservations(observations,values.get('observations')||[]);
  if(values.has('references'))applyCloudReferences(mergeCloudList(cloudReferences(),values.get('references')||[],'id'));
  if(values.has('manuscripts'))applyCloudManuscripts(mergeCloudList(cloudManuscripts(),values.get('manuscripts')||[],'id'));
  if(values.has('plans'))window.mergeInsightPlansFromCloud?.(values.get('plans')||{});
  if(values.has('summaries'))window.mergeInsightSummariesFromCloud?.(values.get('summaries')||{});
  let deleted=cloudDeletions();if(values.has('deleted'))deleted=saveCloudDeletions(keepRestoredItems([...deleted,...(values.get('deleted')||[])]));
  if(values.has('images')){cloudRemoteImageManifest=[...(values.get('images')||[])];cloudRemoteImageIds=new Set(cloudRemoteImageManifest.map(image=>image.id));cloudRemoteImageTypes=new Map(cloudRemoteImageManifest.map(image=>[image.id,image.type]))}
  await applyCloudDeletions(deleted);if(typeof ensureNoteSerials==='function')ensureNoteSerials();
  await persistCloudCoreData();refreshCloudDeleteWatch();return deleted;
}

async function pullCloudParts(){
  let localBefore=cloudLocalSignature(),knownParts=new Map(cloudRemoteParts),metadata=await listCloudParts();
  if(!metadata.length)return {found:false,changed:false,empty:true};
  let changed=metadata.filter(row=>knownParts.get(row.part)?.hash!==row.content_hash),estimated=changed.reduce((sum,row)=>sum+(Number(row.size_bytes)||0),0);if(estimated)cloudRequireQuota(estimated);
  let rows=[];if(changed.length){let names=changed.map(row=>row.part),result=await cloudOperation(signal=>cloudAbortable(cloudClient.from(CLOUD_PARTS_TABLE).select('part,payload,content_hash,updated_at,size_bytes').eq('user_id',cloudUser.id).in('part',names),signal),'读取变化的同步内容',{timeout:CLOUD_PAYLOAD_REQUEST_TIMEOUT,retries:0});rows=result.data||[];if(rows.length!==changed.length)throw cloudConflictError();let bytes=new Blob([JSON.stringify(rows)]).size;cloudRecordDownload(bytes);localStorage.setItem(CLOUD_LAST_PAYLOAD_BYTES_KEY,String(bytes))}
  let deleted=await applyCloudParts(rows);rememberCloudParts(metadata);
  let deletedIds=deletionSet(deleted),downloadedImages=await downloadCloudImages(cloudRemoteImageManifest.filter(image=>!deletedIds.has(`note:${image.noteId}`)&&!deletedIds.has(`diary:${image.noteId}`))),didChange=localBefore!==cloudLocalSignature()||downloadedImages>0;
  if(didChange)window.desktopDataChanged?.('all');let active=$('.page.active')?.id;if(active&&!window.goalSortingActive)page(active);
  return {found:true,changed:didChange,downloadedImages,downloadedParts:rows.map(row=>row.part)};
}

async function pullCloudData(){
  if(cloudPartsAvailable===false)return pullLegacyCloudData();
  try{let result=await pullCloudParts();if(!result.empty)return result;let legacy=await pullLegacyCloudData();cloudPartsAvailable=true;return {...legacy,migrateToParts:true}}catch(error){if(!cloudPartsMissing(error))throw error;cloudPartsAvailable=false;return pullLegacyCloudData()}
}

async function pullLegacyCloudData(){
  let localBefore=cloudLocalSignature();
  let {data:revision}=await cloudOperation(()=>cloudClient.from('phd_sync_data').select('updated_at').eq('user_id',cloudUser.id).maybeSingle(),'检查云端更新');
  if(!revision){clearCloudRemoteState({forget:true});return {found:false,changed:false}}
  if(revision.updated_at&&revision.updated_at===cloudRemoteUpdatedAt&&cloudRemoteFingerprint){
    let localProbe=cloudSnapshot(cloudRemoteImageManifest,cloudSkippedImages());
    if(cloudPayloadFingerprint(localProbe)===cloudRemoteFingerprint){
      let deletedIds=deletionSet(cloudDeletions()),downloadedImages=await downloadCloudImages(cloudRemoteImageManifest.filter(image=>!deletedIds.has(`note:${image.noteId}`)&&!deletedIds.has(`diary:${image.noteId}`)));
      if(downloadedImages)window.desktopDataChanged?.('all');
      return {found:true,changed:downloadedImages>0,downloadedImages,skippedPayload:true};
    }
  }
  let estimatedPayload=Number(localStorage.getItem(CLOUD_LAST_PAYLOAD_BYTES_KEY)||0);if(estimatedPayload)cloudRequireQuota(estimatedPayload);
  let {data}=await cloudOperation(signal=>cloudAbortable(cloudClient.from('phd_sync_data').select('payload,updated_at').eq('user_id',cloudUser.id),signal).maybeSingle(),'读取云端更新',{timeout:CLOUD_PAYLOAD_REQUEST_TIMEOUT,retries:0});
  if(!data?.payload){clearCloudRemoteState({forget:true});return {found:false,changed:false}}
  let payloadBytes=new Blob([JSON.stringify(data.payload)]).size;cloudRecordDownload(payloadBytes);localStorage.setItem(CLOUD_LAST_PAYLOAD_BYTES_KEY,String(payloadBytes));
  let remote=data.payload,deleted=saveCloudDeletions(keepRestoredItems([...cloudDeletions(),...(remote.deleted||[])]));
  rememberCloudRemotePayload(remote,data.updated_at||null);
  records=mergeCloudList(records,remote.records||[],'date');
  notes=mergeCloudList(notes,remote.notes||[],'id');
  diaries=mergeCloudList(diaries,remote.diaries||[],'date');
  observations=mergeCloudObservations(observations,remote.observations||[]);
  applyCloudReferences(mergeCloudList(cloudReferences(),remote.references||[],'id'));
  applyCloudManuscripts(mergeCloudList(cloudManuscripts(),remote.manuscripts||[],'id'));
  if(remote.plans)window.mergeInsightPlansFromCloud?.(remote.plans);
  if(remote.summaries)window.mergeInsightSummariesFromCloud?.(remote.summaries);
  await applyCloudDeletions(deleted);
  if(typeof ensureNoteSerials==='function')ensureNoteSerials();
  await persistCloudCoreData();
  refreshCloudDeleteWatch();
  let deletedIds=deletionSet(deleted);
  let downloadedImages=await downloadCloudImages((remote.images||[]).filter(image=>!deletedIds.has(`note:${image.noteId}`)&&!deletedIds.has(`diary:${image.noteId}`)));
  let changed=localBefore!==cloudLocalSignature()||downloadedImages>0;
  if(changed)window.desktopDataChanged?.('all');
  let active=$('.page.active')?.id;if(active&&!window.goalSortingActive)page(active);
  return {found:true,changed,downloadedImages};
}

async function pushLegacyCloudData(cleanOrphans=false){
  let allLocalImageIds=await allNoteImageIds(),skipped=cloudSkippedImages();
  skipped=saveCloudSkippedImages([...skipped].filter(id=>allLocalImageIds.includes(id)));
  let localImageIds=allLocalImageIds.filter(id=>!skipped.has(id)),pendingIds=localImageIds.filter(id=>!cloudRemoteImageIds.has(id)),images=await noteImagesByIds(pendingIds);
  if(images.length!==pendingIds.length)throw new Error('本机图片索引不完整，请重新打开应用后再同步');
  let removedImages=await removeDeletedCloudImages();
  let {cloudImageTypes,cloudImageSizes,uploadedBytes}=await uploadCloudImages(images);
  let remoteImages=new Map((cloudRemotePayload?.images||cloudRemoteImageManifest||[]).map(image=>[image.id,image])),newImages=new Map(images.map(image=>[image.id,image]));
  let imageManifest=localImageIds.map(id=>{let source=newImages.get(id)||remoteImages.get(id);if(!source)throw new Error(`图片 ${id} 的同步信息缺失`);return {id,noteId:source.noteId,name:source.name,type:cloudImageTypes.get(id)||cloudRemoteImageTypes.get(id)||source.type||source.blob?.type||'image/jpeg',size:cloudImageSizes.get(id)||Number(source.size)||Number(source.blob?.size)||0}});
  let payload=cloudSnapshot(imageManifest,skipped);
  let payloadChanged=!cloudPayloadMatchesRemote(payload),payloadBytes=0,removedOrphans=0;
  if(payloadChanged){cloudStatus(uploadedBytes?'正在保存记录…':'正在同步文字记录…');await saveCloudPayload(payload);payloadBytes=new Blob([JSON.stringify(payload)]).size}
  if(cleanOrphans){cloudStatus('正在整理云端图片…');removedOrphans=await removeOrphanCloudImages(localImageIds.map(id=>({id})));localStorage.setItem(CLOUD_CLEANUP_LAST_KEY,String(Date.now()))}
  if(!cloudPayloadMatchesRemote(payload))throw cloudConflictError();
  return {bytes:uploadedBytes+payloadBytes,changed:payloadChanged||uploadedBytes>0||removedImages>0||removedOrphans>0,verified:true};
}

async function pushCloudPartsData(cleanOrphans=false){
  let allLocalImageIds=await allNoteImageIds(),skipped=cloudSkippedImages();
  skipped=saveCloudSkippedImages([...skipped].filter(id=>allLocalImageIds.includes(id)));
  let localImageIds=allLocalImageIds.filter(id=>!skipped.has(id)),pendingIds=localImageIds.filter(id=>!cloudRemoteImageIds.has(id)),images=await noteImagesByIds(pendingIds);
  if(images.length!==pendingIds.length)throw new Error('本机图片索引不完整，请重新打开应用后再同步');
  let removedImages=await removeDeletedCloudImages(),{cloudImageTypes,cloudImageSizes,uploadedBytes}=await uploadCloudImages(images),remoteImages=new Map((cloudRemoteImageManifest||[]).map(image=>[image.id,image])),newImages=new Map(images.map(image=>[image.id,image]));
  let imageManifest=localImageIds.map(id=>{let source=newImages.get(id)||remoteImages.get(id);if(!source)throw new Error(`图片 ${id} 的同步信息缺失`);return {id,noteId:source.noteId,name:source.name,type:cloudImageTypes.get(id)||cloudRemoteImageTypes.get(id)||source.type||source.blob?.type||'image/jpeg',size:cloudImageSizes.get(id)||Number(source.size)||Number(source.blob?.size)||0}}),parts=cloudPayloadParts(cloudSnapshot(imageManifest,skipped)),changedParts=CLOUD_SYNC_PARTS.filter(part=>cloudRemoteParts.get(part)?.hash!==cloudValueFingerprint(parts[part])),payloadBytes=0;
  for(let index=0;index<changedParts.length;index++){let part=changedParts[index];cloudStatus(`正在保存${cloudPartLabel(part)} ${index+1}/${changedParts.length}…`);payloadBytes+=await saveCloudPart(part,parts[part])}
  let removedOrphans=0;if(cleanOrphans){cloudStatus('正在整理云端图片…');removedOrphans=await removeOrphanCloudImages(localImageIds.map(id=>({id})));localStorage.setItem(CLOUD_CLEANUP_LAST_KEY,String(Date.now()))}
  if(!cloudPartsMatch(parts))throw cloudConflictError();
  cloudRemoteImageManifest=imageManifest;cloudRemoteImageIds=new Set(imageManifest.map(image=>image.id));cloudRemoteImageTypes=new Map(imageManifest.map(image=>[image.id,image.type]));persistCloudRemoteState();renderCloudStorageSummary();
  return {bytes:uploadedBytes+payloadBytes,changed:changedParts.length>0||uploadedBytes>0||removedImages>0||removedOrphans>0,changedParts,verified:true};
}

async function pushCloudData(cleanOrphans=false){
  if(cloudPartsAvailable===false)return pushLegacyCloudData(cleanOrphans);
  try{if(cloudPartsAvailable===null)await listCloudParts();return await pushCloudPartsData(cleanOrphans)}catch(error){if(!cloudPartsMissing(error))throw error;cloudPartsAvailable=false;return pushLegacyCloudData(cleanOrphans)}
}

async function syncCloud(pullFirst=false,queueIfBusy=false,manual=false){
  if(cloudRestoreImporting||!cloudClient||!cloudUser)return;
  if(cloudAutoSyncPaused&&!manual)return;
  if(manual)cloudAutoSyncPaused=false;
  if(cloudSyncing){if(queueIfBusy){cloudSyncQueued=true;cloudQueuedPullFirst=cloudQueuedPullFirst||pullFirst;cloudQueuedManual=cloudQueuedManual||manual;cloudStatus('当前同步结束后将继续保存新修改…')}return}
  cloudTransferDownloaded=0;cloudSyncing=true;setCloudProblem(null);cloudStatus('正在同步…');cloudTransferSize(null);
  try{
    let restored=cloudRestorePending(),pulled={changed:false},pushed=null;
    for(let attempt=0;attempt<3;attempt++){if(pullFirst||attempt){cloudStatus(attempt?'检测到其他设备更新，正在重新合并…':'正在检查云端更新…');let nextPull=await pullCloudData();pulled.changed=pulled.changed||nextPull.changed}try{pushed=await pushCloudData(cloudCleanupDue());break}catch(error){if(!error.cloudConflict||attempt===2)throw error;await cloudWait(300*(attempt+1))}}
    if(!pushed?.verified)throw new Error('同步完整性校验未通过，请重试');
    if(restored){localStorage.removeItem(CLOUD_RESTORE_PENDING_KEY);refreshCloudDeleteWatch()}
    cloudTransferSize(pushed.bytes);cloudStatus(pulled.changed||pushed.changed?`已同步并校验：${new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}`:'数据已是最新（已校验）');
  }catch(error){
    let friendly=cloudFriendlyError(error);if(friendly.cloudQuota)cloudAutoSyncPaused=true;
    setCloudProblem(friendly.cloudImage||error.cloudImage);cloudStatus(`同步失败：${friendly.message}`);
  }finally{
    cloudSyncing=false;
    if(cloudSyncQueued){let nextPull=cloudQueuedPullFirst,nextManual=cloudQueuedManual;cloudSyncQueued=false;cloudQueuedPullFirst=false;cloudQueuedManual=false;setTimeout(()=>syncCloud(nextPull,false,nextManual),0)}
  }
}

window.scheduleCloudSync=()=>{
  watchCloudDeletes();
  if(cloudRestoreImporting||!cloudClient||!cloudUser||cloudAutoSyncPaused)return;
  if(cloudUsageInfo().remaining<=0){renderCloudQuota();cloudStatus('今日自动同步额度已用完，请导出完整备份包，在另一端合并导入。');return}
  clearTimeout(cloudTimer);cloudTimer=setTimeout(()=>syncCloud(true,true),1200);
};

ensureCloudSettings();
renderCloudSettings();
function startCloudClient(){let savedCloud=cloudConfig();if(savedCloud.url&&savedCloud.key&&window.supabase&&!cloudClient)connectCloud();}
if(window.supabase)startCloudClient();
window.addEventListener('phd-supabase-ready',startCloudClient);
async function restoreDesktopSyncSettings(){try{let saved=await window.phdDesktop?.loadSyncSettings?.();if(!saved)return;if(saved.email)localStorage.setItem(CLOUD_EMAIL_KEY,saved.email);if(saved.imageMode)localStorage.setItem(CLOUD_IMAGE_MODE_KEY,saved.imageMode);renderCloudSettings();if(!cloudClient)connectCloud()}catch{}}
restoreDesktopSyncSettings();
window.addEventListener('online',()=>syncCloud(true));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncCloud(true)});
setInterval(()=>syncCloud(true),CLOUD_AUTO_SYNC_INTERVAL);

// iOS Safari can occasionally discard Local Storage while keeping IndexedDB.
// Keep a second, local-only copy of the non-sensitive sync settings so that
// reopening the web app does not require entering the project settings again.
const CLOUD_WEB_SETTINGS_DB='phd-daily-review-settings',CLOUD_WEB_SETTINGS_STORE='settings',CLOUD_WEB_SETTINGS_ID='cloud-sync';
function openCloudWebSettings(){return new Promise((resolve,reject)=>{if(!window.indexedDB)return resolve(null);let request=indexedDB.open(CLOUD_WEB_SETTINGS_DB,1);request.onupgradeneeded=()=>request.result.createObjectStore(CLOUD_WEB_SETTINGS_STORE,{keyPath:'id'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
async function saveCloudWebSettings(){try{let db=await openCloudWebSettings();if(!db)return;let value={id:CLOUD_WEB_SETTINGS_ID,config:cloudConfig(),email:$('#cloudEmail')?.value.trim()||localStorage.getItem(CLOUD_EMAIL_KEY)||'',imageMode:$('#cloudImageMode')?.value||cloudImageMode()};await new Promise((resolve,reject)=>{let request=db.transaction(CLOUD_WEB_SETTINGS_STORE,'readwrite').objectStore(CLOUD_WEB_SETTINGS_STORE).put(value);request.onsuccess=resolve;request.onerror=()=>reject(request.error)});db.close()}catch{}}
async function restoreCloudWebSettings(){try{let db=await openCloudWebSettings();if(!db)return;let saved=await new Promise((resolve,reject)=>{let request=db.transaction(CLOUD_WEB_SETTINGS_STORE,'readonly').objectStore(CLOUD_WEB_SETTINGS_STORE).get(CLOUD_WEB_SETTINGS_ID);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});db.close();if(!saved)return;if(!localStorage.getItem(CLOUD_EMAIL_KEY)&&saved.email)localStorage.setItem(CLOUD_EMAIL_KEY,saved.email);if(!localStorage.getItem(CLOUD_IMAGE_MODE_KEY)&&saved.imageMode)localStorage.setItem(CLOUD_IMAGE_MODE_KEY,saved.imageMode);renderCloudSettings();if(!cloudClient)connectCloud()}catch{}}
let cloudSettingsSaveTimer=null;
document.addEventListener('input',event=>{if(!event.target.matches('#cloudEmail'))return;clearTimeout(cloudSettingsSaveTimer);cloudSettingsSaveTimer=setTimeout(saveCloudWebSettings,300)});
document.addEventListener('change',event=>{if(event.target.matches('#cloudImageMode'))saveCloudWebSettings()});
window.addEventListener('pagehide',saveCloudWebSettings);
saveCloudWebSettings();
restoreCloudWebSettings();
// Let iPhone's system password manager offer the saved credential securely.
$('#cloudEmail').autocomplete='email';
$('#cloudEmail').name='cloud-email';
$('#cloudPassword').autocomplete='current-password';
$('#cloudPassword').name='cloud-password';
