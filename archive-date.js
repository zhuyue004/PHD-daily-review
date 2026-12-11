let calendarMonth;
const dateKey=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
async function quickNotePlace(){if(window.phdDesktop||typeof diaryPosition!=='function')return '';let position=await diaryPosition();if(!position)return '';let {latitude,longitude}=position.coords,place=typeof placeFromCoordinates==='function'?await placeFromCoordinates(latitude,longitude):'';return place||`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`}
notesForDate=date=>notes.filter(note=>note.date===date).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).map(note=>`【${new Date(note.createdAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}】\n${note.text||''}`).join('\n\n');
// Keep the shared renderer from note-format.js intact.  It handles Markdown
// and KaTeX for every note display, including archive cards on iPhone.
function archiveDates(){return new Set([...records.map(record=>record.date),...notes.map(note=>note.date)])}
function inlineNoteImageIds(note){return [...String(note?.text||'').matchAll(/\[\[图片::([^\]]+)\]\]/g)].map(match=>match[1])}
const archiveNoteMarkupCache=new WeakMap();
function archiveNoteMarkup(note){let cached=archiveNoteMarkupCache.get(note),text=String(note?.text||'');if(cached?.text===text)return cached.html;let html=noteContent(text);archiveNoteMarkupCache.set(note,{text,html});return html}
function renderArchiveCalendar(){let selected=$('#archiveDate').value||day(),current=calendarMonth||new Date(`${selected}T12:00`),year=current.getFullYear(),month=current.getMonth(),first=(new Date(year,month,1).getDay()+6)%7,total=new Date(year,month+1,0).getDate(),dates=archiveDates(),cells=[];for(let i=0;i<first;i++)cells.push('<button class="blank" disabled></button>');for(let date=1;date<=total;date++){let key=dateKey(new Date(year,month,date));cells.push(`<button class="${key===selected?'selected ':''}${dates.has(key)?'has-entry':''}" data-date="${key}" type="button">${date}</button>`)}$('#archiveCalendar').innerHTML=`<div class="calendar-head"><button id="calendarPrev" type="button" aria-label="上个月">‹</button><b>${year} 年 ${month+1} 月</b><button id="calendarNext" type="button" aria-label="下个月">›</button></div><div class="calendar-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div><div class="calendar-grid">${cells.join('')}</div><p class="calendar-legend"><i></i>有复盘或随手记</p>`;$('#calendarPrev').onclick=()=>{calendarMonth=new Date(year,month-1,1);renderArchiveCalendar()};$('#calendarNext').onclick=()=>{calendarMonth=new Date(year,month+1,1);renderArchiveCalendar()};$$('.calendar-grid [data-date]').forEach(button=>button.onclick=()=>{let value=button.dataset.date;$('#archiveDate').value=value;$('#archiveDateButton').textContent=fmt(value);$('#archiveCalendar').classList.add('hidden');calendarMonth=new Date(`${value}T12:00`);archive()})}
archive=function(){let term=$('#search').value.toLowerCase(),selected=$('#archiveDate').value,a=records.slice().sort((a,b)=>b.date.localeCompare(a.date)).filter(item=>(!selected||item.date===selected)&&JSON.stringify(item).toLowerCase().includes(term)),b=notes.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).filter(item=>(!selected||item.date===selected)&&JSON.stringify(item).toLowerCase().includes(term)),title=selected?fmt(selected):'全部日期';$('#records').innerHTML=`<h2 class="archive-heading">${title} · 复盘记录</h2>${a.length?a.map(card).join(''):'<p class="empty">这一天没有复盘记录。</p>'}<h2 class="archive-heading">${title} · 随手记</h2>${b.length?b.map(note=>`<button class="archive-note" data-note-id="${note.id}"><time>${fmt(note.date)}　${new Date(note.createdAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}</time>${noteContent(note.text)}${note.place?`<small class="note-place">⌖ ${esc(note.place)}</small>`:''}${note.images?.length?'<small>含图片</small>':''}</button>`).join(''):'<p class="empty">这一天没有随手记。</p>'}`;bindCards();$$('.archive-note').forEach(button=>button.onclick=()=>openArchiveNoteEditor(notes.find(note=>note.id===button.dataset.noteId)))};
$('#archiveDate').value=day();
$('#archiveDateButton').textContent=fmt(day());
$('#archiveDateButton').onclick=()=>{let calendar=$('#archiveCalendar');calendar.classList.toggle('hidden');if(!calendar.classList.contains('hidden')){calendarMonth=new Date(`${$('#archiveDate').value}T12:00`);renderArchiveCalendar()}};
$('#search').oninput=archive;
let archiveEditingNote=null;
let archiveEditingRemovedImageIds=new Set();
function noteLocalDateTime(iso){let date=new Date(iso),pad=value=>String(value).padStart(2,'0');return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`}
function noteHasInlineImageMarkers(note){return inlineNoteImageIds(note).length>0}
function ensureArchiveNoteTimeInput(){let field=$('#editNoteCreatedAt');if(field)return field;field=document.createElement('label');field.id='editNoteCreatedAt';field.className='edit-note-time';field.hidden=true;field.innerHTML='<span>记录时间</span><input type="datetime-local" step="1" aria-label="随手记记录时间">';noteInput.before(field);field.querySelector('input').addEventListener('input',()=>queueNoteDraft());return field}
const archiveNoteTimeStyle=document.createElement('style');archiveNoteTimeStyle.textContent='.edit-note-time{display:block;margin:8px 0 12px;color:#636366;font-size:13px}.edit-note-time[hidden]{display:none}.edit-note-time span{display:block;margin-bottom:5px}.edit-note-time input{width:100%;box-sizing:border-box;border:0;border-radius:11px;padding:11px 12px;background:#f2f2f7;color:#1c1c1e;font:inherit;color-scheme:light}@media (prefers-color-scheme:dark){.edit-note-time{color:#aeaeb2}.edit-note-time input{background:#2c2c2e;color:#f2f2f7;color-scheme:dark}}';document.head.append(archiveNoteTimeStyle);
function openNoteImage(blob){let viewer=$('#noteImageViewer');if(!viewer){viewer=document.createElement('div');viewer.id='noteImageViewer';viewer.className='note-image-viewer hidden';viewer.innerHTML='<button type="button" aria-label="关闭图片预览">×</button><img alt="随手记原图">';document.body.append(viewer);viewer.onclick=event=>{if(event.target===viewer)viewer.classList.add('hidden')};viewer.querySelector('button').onclick=()=>viewer.classList.add('hidden')}viewer.querySelector('img').src=URL.createObjectURL(blob);viewer.classList.remove('hidden')}
function removeInlineNoteImageMarker(text,imageId){let marker=`[[图片::${imageId}]]`,escaped=marker.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return String(text||'').replace(new RegExp(`(^|\\n)[　 \\t]*${escaped}[　 \\t]*(?=\\n|$)`,'g'),'$1').replace(/\n{3,}/g,'\n\n').trim()}
function openArchiveNoteEditor(note){
  if(!note)return;
  archiveEditingNote=note;archiveEditingRemovedImageIds=new Set();
  let timeField=ensureArchiveNoteTimeInput();timeField.hidden=false;timeField.querySelector('input').value=noteLocalDateTime(note.createdAt);
  noteInput.value=note.text||'';selectedNoteTemplate='';restoreNoteDraft(noteDraftKey(note.id));pendingNoteImages=[];
  let existing=$('#existingNoteImages');if(!existing){existing=document.createElement('div');existing.id='existingNoteImages';existing.className='existing-note-images';notePreview.before(existing)}
  window.noteEditorImages=[];existing.innerHTML=(!Array.isArray(note.images)||note.images.length||noteHasInlineImageMarkers(note))?'<p>正在加载已有图片…</p>':'';
  $('.note-editor h2').textContent='编辑随手记';$('.note-editor p').textContent='可修改文字、记录时间，也可以继续添加或删除图片。';$('#saveNote').textContent='保存修改';noteModal.classList.remove('hidden');
  requestAnimationFrame(()=>{if(archiveEditingNote?.id!==note.id)return;renderNoteTemplates();renderPendingNoteImages();noteInput.focus();loadArchiveEditorImages(note,existing)})
}
async function loadArchiveEditorImages(note,existing){
  let images=(!Array.isArray(note.images)||note.images.length||noteHasInlineImageMarkers(note))?await getNoteImages(note.id):[];
  if(archiveEditingNote?.id!==note.id)return;
  function renderExistingImages(){let visible=images.filter(image=>!archiveEditingRemovedImageIds.has(image.id));window.noteEditorImages=visible;existing.innerHTML=visible.length?`<p>已有图片（点击查看，× 删除）</p>${visible.map(image=>`<div class="existing-note-image" data-image-id="${esc(image.id)}"><button class="view-existing-note-image" type="button" aria-label="查看图片"><img src="${URL.createObjectURL(image.blob)}" alt="随手记图片"></button><button class="remove-existing-note-image" type="button" aria-label="删除图片">×</button></div>`).join('')}`:'';existing.querySelectorAll('.existing-note-image').forEach(item=>{let image=visible.find(entry=>entry.id===item.dataset.imageId);item.querySelector('.view-existing-note-image').onclick=()=>openNoteImage(image.blob);item.querySelector('.remove-existing-note-image').onclick=()=>{archiveEditingRemovedImageIds.add(image.id);noteInput.value=removeInlineNoteImageMarker(noteInput.value,image.id);noteInput.dispatchEvent(new Event('input',{bubbles:true}));renderExistingImages()}})}
  renderExistingImages()
}
if(window.phdDesktop){let prepare=()=>ensureArchiveNoteTimeInput();if('requestIdleCallback'in window)requestIdleCallback(prepare,{timeout:1200});else setTimeout(prepare,0)}
function refreshNotesTimelineIfVisible(){if($('#notesTimeline')?.classList.contains('active'))window.renderNotesTimeline?.()}
$('#saveNote').onclick=async()=>{let text=noteInput.value.trim();if(archiveEditingNote&&!text){let draftKey=noteDraftKey(archiveEditingNote.id);await deleteNoteImages([archiveEditingNote.id]);notes=notes.filter(note=>note.id!==archiveEditingNote.id);saveNotes();clearNoteDraft(draftKey);noteModal.classList.add('hidden');resetArchiveNoteEditor();archive();refreshNotesTimelineIfVisible();return}if(!text&&!pendingNoteImages.length)return noteInput.focus();if(!archiveEditingNote){let now=new Date(),id=crypto.randomUUID(),stamp=now.toISOString(),imageIds=await saveNoteImages(id,pendingNoteImages,now),place=await quickNotePlace();notes.push({id,date:day(),createdAt:stamp,updatedAt:stamp,text,place,images:imageIds});saveNotes();clearNoteDraft('new');noteModal.classList.add('hidden');renderNotes();return}let timeValue=$('#editNoteCreatedAt input')?.value,recordTime=new Date(timeValue);if(!timeValue||!Number.isFinite(recordTime.getTime())){alert('请选择有效的记录时间。');return}let draftKey=noteDraftKey(archiveEditingNote.id),removed=[...archiveEditingRemovedImageIds],storedImages=await getNoteImages(archiveEditingNote.id);await Promise.all(removed.map(deleteNoteImage));let added=await saveNoteImages(archiveEditingNote.id,pendingNoteImages,recordTime),kept=storedImages.filter(image=>!archiveEditingRemovedImageIds.has(image.id)).map(image=>image.id),index=notes.findIndex(note=>note.id===archiveEditingNote.id);if(index>=0)notes[index]={...notes[index],date:dateKey(recordTime),createdAt:recordTime.toISOString(),text,images:[...new Set([...kept,...added])],updatedAt:new Date().toISOString()};saveNotes();clearNoteDraft(draftKey);noteModal.classList.add('hidden');resetArchiveNoteEditor();archive();refreshNotesTimelineIfVisible()};
function resetArchiveNoteEditor(){archiveEditingNote=null;archiveEditingRemovedImageIds=new Set();window.noteEditorImages=[];let existing=$('#existingNoteImages');if(existing)existing.innerHTML='';let timeField=$('#editNoteCreatedAt');if(timeField)timeField.hidden=true;$('.note-editor h2').textContent='随手记';$('.note-editor p').textContent='会自动记录当前日期与时间，并在 Excel 中按天汇总。';$('#saveNote').textContent='保存随手记'}
$('#quickNote').addEventListener('click',resetArchiveNoteEditor);
$('#closeNote').addEventListener('click',resetArchiveNoteEditor);
noteModal.addEventListener('click',event=>{if(event.target===noteModal)resetArchiveNoteEditor()});

const originalInsights=insights;
const insightGroups=[['completed','本周推进','暂未记录完成的工作。'],['solved','已打通的问题','暂未记录已解决问题。'],['unsolved','仍待推进','暂未记录未解决问题。'],['blockers','反复出现的卡点','暂未记录难点或卡点。'],['tomorrow','下周行动重点','暂未记录后续计划。']];
const insightState=()=>window.phdDataStore.get('phd-insight-summary-edits',{});
const summaryStamp=value=>Number.isFinite(Date.parse(value||''))?Date.parse(value):0;
const summaryGroupKeys=insightGroups.map(group=>group[0]);
function mergeInsightSummaryGroup(local={},remote={}){
  let localNewer=summaryStamp(local.updatedAt)>=summaryStamp(remote.updatedAt),first=localNewer?remote:local,last=localNewer?local:remote;
  let additions=new Map();for(let list of [local.added||[],remote.added||[]])list.forEach((item,index)=>{if(!item?.id)return;let candidate={...item,order:Number.isFinite(item.order)?item.order:index},previous=additions.get(item.id);if(!previous||summaryStamp(item.updatedAt)>summaryStamp(previous.updatedAt))additions.set(item.id,candidate)});
  let deleted=new Map();for(let item of [...(local.deletedAdded||[]),...(remote.deletedAdded||[])])if(item?.id&&summaryStamp(item.deletedAt)>summaryStamp(deleted.get(item.id)?.deletedAt))deleted.set(item.id,item);
  return {removed:[...new Set([...(local.removed||[]),...(remote.removed||[])])].sort(),changes:{...(first.changes||{}),...(last.changes||{})},added:[...additions.values()].filter(item=>!deleted.has(item.id)||summaryStamp(item.updatedAt)>summaryStamp(deleted.get(item.id).deletedAt)).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id)),deletedAdded:[...deleted.values()].sort((a,b)=>a.id.localeCompare(b.id)),updatedAt:last.updatedAt||first.updatedAt||''};
}
function mergeInsightSummaryState(local={},remote={}){
  let merged={};for(let period of new Set([...Object.keys(local||{}),...Object.keys(remote||{})])){
    let left=local?.[period],right=remote?.[period];if(!left||!right){merged[period]=left||right;continue}
    let newer=summaryStamp(left.updatedAt)>=summaryStamp(right.updatedAt)?left:right,entry={updatedAt:newer.updatedAt||left.updatedAt||right.updatedAt||'',carryoverApplied:newer.carryoverApplied||left.carryoverApplied||right.carryoverApplied||''};
    for(let key of summaryGroupKeys)if(left[key]||right[key])entry[key]=mergeInsightSummaryGroup(left[key],right[key]);merged[period]=entry;
  }return merged;
}
function setInsightSummaryState(value,{sync=false}={}){window.phdDataStore.set('phd-insight-summary-edits',value||{}).catch(window.reportDataSaveError);if(sync)window.scheduleCloudSync?.()}
function saveInsightState(value){
  let previous=insightState(),next=value||{},now=new Date().toISOString(),changed=false;
  for(let [period,entry] of Object.entries(next)){let before=previous[period]||{},touched=entry.carryoverApplied!==before.carryoverApplied;
    for(let key of summaryGroupKeys){let group=entry[key];if(!group)continue;let old=before[key]||{},oldItems=new Map((old.added||[]).map(item=>[item.id,item])),groupTouched=false;
      group.added=(group.added||[]).map((item,index)=>{let prior=oldItems.get(item.id),modified=!prior||prior.text!==item.text;if(modified)groupTouched=true;return {...item,order:item.order??prior?.order??index,updatedAt:modified?now:(item.updatedAt||prior.updatedAt||'')}});
      let tombstones=new Map([...(old.deletedAdded||[]),...(group.deletedAdded||[])].filter(item=>item?.id).map(item=>[item.id,item]));
      for(let item of old.added||[])if(!group.added.some(current=>current.id===item.id)){tombstones.set(item.id,{id:item.id,deletedAt:now});groupTouched=true}
      group.deletedAdded=[...tombstones.values()];
      if(JSON.stringify(old.removed||[])!==JSON.stringify(group.removed||[])||JSON.stringify(old.changes||{})!==JSON.stringify(group.changes||{}))groupTouched=true;
      if(groupTouched){group.updatedAt=now;touched=true}else group.updatedAt=group.updatedAt||old.updatedAt||'';
    }
    if(touched){entry.updatedAt=now;changed=true}else entry.updatedAt=entry.updatedAt||before.updatedAt||'';
  }
  setInsightSummaryState(next,{sync:changed});
}
window.getInsightSummariesForSync=()=>insightState();
window.mergeInsightSummariesFromCloud=remote=>setInsightSummaryState(mergeInsightSummaryState(insightState(),remote));
window.restoreInsightSummaries=(restored,mode,restoredAt)=>{let stamped=JSON.parse(JSON.stringify(restored||{}));for(let entry of Object.values(stamped)){entry.updatedAt=entry.updatedAt||restoredAt;for(let key of summaryGroupKeys){let group=entry[key];if(!group)continue;group.updatedAt=group.updatedAt||entry.updatedAt;group.added=(group.added||[]).map(item=>({...item,updatedAt:item.updatedAt||group.updatedAt}));group.deletedAdded=(group.deletedAdded||[]).map(item=>({...item,deletedAt:item.deletedAt||group.updatedAt}))}}let next=mode==='replace'?stamped:mergeInsightSummaryState(insightState(),stamped);setInsightSummaryState(next,{sync:true});return Object.keys(stamped).length};
function insightPeriod(){let cutoff=new Date();cutoff.setHours(0,0,0,0);cutoff.setDate(cutoff.getDate()-chartDays+1);return `${chartDays}:${localDay(cutoff)}`}
function insightWeekday(date){return new Date(`${date}T12:00`).toLocaleDateString('zh-CN',{weekday:'short'})}
function renderEditableInsights(){let cutoff=new Date();cutoff.setHours(0,0,0,0);cutoff.setDate(cutoff.getDate()-chartDays+1);let rows=records.filter(record=>new Date(`${record.date}T12:00`)>=cutoff),all=insightState(),period=insightPeriod(),state=all[period]||{};$('#summary').innerHTML=`<p class="summary-intro">自动汇总每日复盘；点击条目即可修改，来源日期会保留在自动条目后。</p>${insightGroups.map(([key,title,empty])=>{let group=state[key]||{removed:[],changes:{},added:[]},auto=summaryItems(rows,key).slice(0,10).filter(item=>!group.removed.includes(`${item.date}:${item.index}`)).map(item=>({id:`${item.date}:${item.index}`,text:group.changes[`${item.date}:${item.index}`]??item.text,date:item.date,automatic:true})),added=group.added||[],items=[...auto,...added];return `<section class="summary-group" data-group="${key}"><h3>${title}</h3>${items.length?`<ul>${items.map(item=>`<li class="summary-item" data-id="${item.id}" data-auto="${item.automatic?'1':'0'}"><span>${esc(item.text)}</span>${item.date?`<time>${fmt(item.date)} · ${insightWeekday(item.date)}</time>`:''}<button class="plain edit-summary" type="button">编辑</button></li>`).join('')}</ul>`:`<p>${empty}</p>`}<button class="plain add-summary" type="button">＋ 添加条目</button></section>`}).join('')}`;$$('.edit-summary').forEach(button=>button.onclick=event=>{event.stopPropagation();editInsightItem(button.closest('.summary-item'),period)});$$('.summary-item').forEach(item=>item.onclick=event=>{if(!event.target.closest('button'))editInsightItem(item,period)});$$('.add-summary').forEach(button=>{button.onclick=()=>{let key=button.closest('.summary-group').dataset.group,all=insightState(),periodState=all[period]||{},group=periodState[key]||{removed:[],changes:{},added:[]},id=`new:${crypto.randomUUID()}`;group.added=[...(group.added||[]),{id,text:'新建条目'}];periodState[key]=group;all[period]=periodState;saveInsightState(all);renderEditableInsights();setTimeout(()=>$('#summary').querySelector(`[data-id="${id}"]`)?.click(),0)}})}
function editInsightItem(item,period){if(!item||item.classList.contains('editing'))return;let text=item.querySelector('span').textContent,id=item.dataset.id,automatic=item.dataset.auto==='1',key=item.closest('.summary-group').dataset.group,date=item.querySelector('time')?.textContent||'';item.classList.add('editing');item.innerHTML=`${date?`<time>${date}</time>`:''}<textarea class="summary-edit">${esc(text)}</textarea><div><button class="save-summary" type="button">保存</button><button class="plain delete-summary" type="button">删除</button></div>`;let input=item.querySelector('textarea');input.focus();input.setSelectionRange(input.value.length,input.value.length);item.querySelector('.save-summary').onclick=()=>{let value=input.value.trim(),all=insightState(),periodState=all[period]||{},group=periodState[key]||{removed:[],changes:{},added:[]};if(!value)return item.querySelector('.delete-summary').click();if(automatic)group.changes[id]=value;else group.added=(group.added||[]).map(entry=>entry.id===id?{...entry,text:value}:entry);periodState[key]=group;all[period]=periodState;saveInsightState(all);renderEditableInsights()};item.querySelector('.delete-summary').onclick=()=>{let all=insightState(),periodState=all[period]||{},group=periodState[key]||{removed:[],changes:{},added:[]};if(automatic){group.removed=[...new Set([...(group.removed||[]),id])];delete group.changes[id]}else group.added=(group.added||[]).filter(entry=>entry.id!==id);periodState[key]=group;all[period]=periodState;saveInsightState(all);renderEditableInsights()}}
insights=function(){originalInsights();renderEditableInsights()};

let insightMode='week',insightAnchor=new Date(),insightPickerMonth=new Date();
const insightDate=value=>new Date(`${typeof value==='string'?value:dateKey(value)}T12:00`);
function insightBounds(){let anchor=insightDate(insightAnchor);if(insightMode==='week'){let start=new Date(anchor);start.setDate(start.getDate()-(start.getDay()+6)%7);let end=new Date(start);end.setDate(end.getDate()+6);return {start,end,key:`week:${dateKey(start)}`,label:`${fmt(dateKey(start))} – ${fmt(dateKey(end))}`}}let start=new Date(anchor.getFullYear(),anchor.getMonth(),1),end=new Date(anchor.getFullYear(),anchor.getMonth()+1,0);return {start,end,key:`month:${dateKey(start)}`,label:`${start.getFullYear()} 年 ${start.getMonth()+1} 月`}}
function insightRows(bounds){return records.filter(record=>{let value=insightDate(record.date);return value>=bounds.start&&value<=bounds.end})}
function renderPeriodSummary(rows,period,label){let all=insightState(),state=all[period]||{};$('#summary').innerHTML=`<p class="summary-intro">${label} · 自动汇总每日复盘；点击条目即可修改，来源日期会保留在自动条目后。</p>${insightGroups.map(([key,title,empty])=>{let group=state[key]||{removed:[],changes:{},added:[]},auto=summaryItems(rows,key).slice(0,10).filter(item=>!group.removed.includes(`${item.date}:${item.index}`)).map(item=>({id:`${item.date}:${item.index}`,text:group.changes[`${item.date}:${item.index}`]??item.text,date:item.date,automatic:true})),added=group.added||[],items=[...auto,...added];return `<section class="summary-group" data-group="${key}"><h3>${title}</h3>${items.length?`<ul>${items.map(item=>`<li class="summary-item" data-id="${item.id}" data-auto="${item.automatic?'1':'0'}"><span>${esc(item.text)}</span>${item.date?`<time>${fmt(item.date)} · ${insightWeekday(item.date)}</time>`:''}<button class="plain edit-summary" type="button">编辑</button></li>`).join('')}</ul>`:`<p>${empty}</p>`}<button class="plain add-summary" type="button">＋ 添加条目</button></section>`}).join('')}`;$$('.edit-summary').forEach(button=>button.onclick=event=>{event.stopPropagation();editInsightItem(button.closest('.summary-item'),period)});$$('.summary-item').forEach(item=>item.onclick=event=>{if(!event.target.closest('button'))editInsightItem(item,period)});$$('.add-summary').forEach(button=>{button.onclick=()=>{let key=button.closest('.summary-group').dataset.group,all=insightState(),periodState=all[period]||{},group=periodState[key]||{removed:[],changes:{},added:[]},id=`new:${crypto.randomUUID()}`;group.added=[...(group.added||[]),{id,text:'新建条目'}];periodState[key]=group;all[period]=periodState;saveInsightState(all);renderPeriodSummary(rows,period,label);setTimeout(()=>$('#summary').querySelector(`[data-id="${id}"]`)?.click(),0)}})}
function renderInsightPicker(){let panel=$('#insightPicker'),bounds=insightBounds(),year=insightPickerMonth.getFullYear(),month=insightPickerMonth.getMonth();if(insightMode==='month'){let cells=Array.from({length:12},(_,index)=>{let selected=bounds.start.getFullYear()===year&&bounds.start.getMonth()===index;return `<button class="${selected?'selected':''}" data-month="${index}" type="button">${index+1} 月</button>`}).join('');panel.innerHTML=`<div class="calendar-head"><button id="insightPrevYear" type="button">‹</button><b>${year} 年</b><button id="insightNextYear" type="button">›</button></div><div class="month-grid">${cells}</div>`;$('#insightPrevYear').onclick=()=>{insightPickerMonth=new Date(year-1,0,1);renderInsightPicker()};$('#insightNextYear').onclick=()=>{insightPickerMonth=new Date(year+1,0,1);renderInsightPicker()};$$('.month-grid [data-month]').forEach(button=>button.onclick=()=>{insightAnchor=new Date(year,+button.dataset.month,1);panel.classList.add('hidden');insights()});return}let first=(new Date(year,month,1).getDay()+6)%7,total=new Date(year,month+1,0).getDate(),marked=archiveDates(),cells=[];for(let index=0;index<first;index++)cells.push('<button class="blank" disabled></button>');for(let date=1;date<=total;date++){let value=dateKey(new Date(year,month,date)),current=insightDate(value),selected=current>=bounds.start&&current<=bounds.end;cells.push(`<button class="${selected?'selected ':''}${marked.has(value)?'has-entry':''}" data-day="${value}" type="button">${date}</button>`)}panel.innerHTML=`<div class="calendar-head"><button id="insightPrevMonth" type="button">‹</button><b>${year} 年 ${month+1} 月</b><button id="insightNextMonth" type="button">›</button></div><div class="calendar-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div><div class="calendar-grid">${cells.join('')}</div><p class="calendar-legend"><i></i>有复盘或随手记</p>`;$('#insightPrevMonth').onclick=()=>{insightPickerMonth=new Date(year,month-1,1);renderInsightPicker()};$('#insightNextMonth').onclick=()=>{insightPickerMonth=new Date(year,month+1,1);renderInsightPicker()};$$('.calendar-grid [data-day]').forEach(button=>button.onclick=()=>{insightAnchor=insightDate(button.dataset.day);panel.classList.add('hidden');insights()})}
function renderInsightDashboard(){let bounds=insightBounds(),rows=insightRows(bounds),days=Math.round((bounds.end-bounds.start)/86400000)+1,count=key=>rows.filter(record=>record[key]?.trim()).length;$('#insights').innerHTML=`<div class="insight-toolbar"><div class="segmented"><button class="${insightMode==='week'?'selected':''}" data-insight-mode="week">周复盘</button><button class="${insightMode==='month'?'selected':''}" data-insight-mode="month">月复盘</button></div><button id="insightPeriodButton" class="archive-date-control" type="button">${bounds.label}<span>›</span></button><div id="insightPicker" class="archive-calendar hidden"></div></div><div id="stats" class="stats"></div><article><h2>每日完成度</h2><div id="chart" class="chart"></div></article><article><h2>${insightMode==='week'?'本周复盘':'本月复盘'}</h2><div id="summary" class="weekly-summary"></div></article>`;$('#stats').innerHTML=`<div><span>记录天数</span><b>${rows.length}</b><small>/ ${days} 天</small></div><div><span>已解决问题</span><b>${count('solved')}</b><small>天有沉淀</small></div><div><span>待推进</span><b>${count('unsolved')}</b><small>天有记录</small></div>`;let bars=[];for(let index=0;index<days;index++){let current=new Date(bounds.start);current.setDate(current.getDate()+index),record=records.find(item=>item.date===dateKey(current)),completed=record?Q.filter(question=>record[question[0]]?.trim()).length:0;bars.push(`<div><i style="height:${completed/Q.length*100}%"></i><span>${current.getMonth()+1}/${current.getDate()}</span></div>`)}$('#chart').innerHTML=bars.join('');$$('[data-insight-mode]').forEach(button=>button.onclick=()=>{insightMode=button.dataset.insightMode;insightPickerMonth=new Date(insightAnchor);insights()});$('#insightPeriodButton').onclick=()=>{let picker=$('#insightPicker');picker.classList.toggle('hidden');if(!picker.classList.contains('hidden')){insightPickerMonth=new Date(insightAnchor);renderInsightPicker()}};renderPeriodSummary(rows,bounds.key,bounds.label)}
insights=renderInsightDashboard;
renderEditableInsights=function(){let bounds=insightBounds();renderPeriodSummary(insightRows(bounds),bounds.key,bounds.label)};
function renderCompletionCalendar(bounds){let chart=$('#chart'),days=Math.round((bounds.end-bounds.start)/86400000)+1,offset=(bounds.start.getDay()+6)%7,cells=[];chart.className='completion-calendar';for(let index=0;index<offset;index++)cells.push('<div class="completion-empty"></div>');for(let index=0;index<days;index++){let current=new Date(bounds.start);current.setDate(current.getDate()+index);let record=records.find(item=>item.date===dateKey(current)),count=record?Q.filter(question=>record[question[0]]?.trim()).length:0,level=`level-${count}`,weekday=current.toLocaleDateString('zh-CN',{weekday:'short'}).replace('周','');cells.push(`<div class="completion-day ${level}"><b>${current.getDate()}</b><span>${weekday}</span><small>${count}/${Q.length}</small></div>`)}chart.innerHTML=cells.join('')}
const insightDashboardBase=insights;
insights=function(){insightDashboardBase();renderCompletionCalendar(insightBounds())};
archive=function(){let term=$('#search').value.trim().toLowerCase(),selected=$('#archiveDate').value,filterDate=term?'':selected,match=item=>(!filterDate||item.date===filterDate)&&(!term||JSON.stringify(item).toLowerCase().includes(term)),reviews=records.slice().sort((a,b)=>b.date.localeCompare(a.date)).filter(match),quickNotes=notes.slice().sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).filter(note=>(!filterDate||note.date===filterDate)&&noteMatchesSearch(note,term)),diaryEntries=diaries.slice().sort((a,b)=>b.date.localeCompare(a.date)).filter(match),title=term?`“${esc($('#search').value.trim())}”的搜索结果`:(selected?fmt(selected):'全部日期');$('#records').innerHTML=`<h2 class="archive-heading">${title} · 复盘记录</h2>${reviews.length?reviews.map(card).join(''):'<p class="empty">没有匹配的复盘记录。</p>'}<h2 class="archive-heading">${title} · 随手记</h2>${quickNotes.length?quickNotes.map(note=>`<div class="archive-note-swipe" data-note-id="${note.id}"><article class="archive-note" tabindex="0"><time>#${noteSerial(note)}　${fmt(note.date)}　${new Date(note.createdAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}</time>${archiveNoteMarkup(note)}${note.images?.length?'<small>含图片</small>':''}</article></div>`).join(''):'<p class="empty">没有匹配的随手记。</p>'}<h2 class="archive-heading">${title} · 日记</h2>${diaryEntries.length?diaryEntries.map(entry=>`<button class="archive-note" data-diary-id="${entry.id}"><time>${fmt(entry.date)}</time>${noteContent(entry.text)}${entry.place?`<small>${esc(entry.place)}</small>`:''}</button>`).join(''):'<p class="empty">没有匹配的日记。</p>'}`;bindCards();window.bindNoteReferenceLinks?.($('#records'));$$('.archive-note[data-diary-id]').forEach(button=>button.onclick=()=>viewDiary(diaries.find(entry=>entry.id===button.dataset.diaryId)))};
$('#search').oninput=archive;
const archiveWithSearch=archive;
async function renderArchiveNoteThumbnails(){let rows=$$('.archive-note-swipe[data-note-id]');await Promise.all(rows.map(async row=>{let noteCard=row.querySelector('.archive-note'),note=notes.find(item=>item.id===row.dataset.noteId);if(!noteCard||!note)return;if(Array.isArray(note.images)&&!note.images.length&&!noteHasInlineImageMarkers(note)){noteCard.querySelector('small')?.remove();return}try{let images=await getNoteImages(note.id);noteCard.querySelector('small')?.remove();noteCard.querySelector('.archive-note-images')?.remove();let body=noteCard.querySelector('.note-markdown'),hydrate=window.hydrateNoteInlineImages,used=typeof hydrate==='function'?hydrate(noteCard,images):new Set();if(body){delete body.dataset.collapsedHeight;delete body.dataset.collapseShort}if(typeof hydrate!=='function')noteCard.querySelectorAll('.note-inline-image-slot').forEach(slot=>slot.innerHTML='<span class="note-inline-image-missing">图片组件未就绪</span>');let remaining=images.filter(image=>!used.has(image.id)&&image.blob instanceof Blob);if(!remaining.length)return;let holder=document.createElement('div');holder.className='archive-note-images';holder.innerHTML=remaining.map((image,index)=>`<button data-index="${index}" type="button"><img src="${URL.createObjectURL(image.blob)}" alt="随手记图片"></button>`).join('');holder.querySelectorAll('button').forEach(button=>button.onclick=event=>{event.stopPropagation();openNoteImage(remaining[+button.dataset.index].blob)});let footer=noteCard.querySelector('.archive-note-footer');if(footer)noteCard.insertBefore(holder,footer);else noteCard.append(holder)}catch(error){console.warn('随手记图片加载失败',row.dataset.noteId,error);noteCard.querySelectorAll('.note-inline-image-slot').forEach(slot=>slot.innerHTML='<span class="note-inline-image-missing">图片无法读取</span>')}}))}
function measureMobileArchiveNoteLines(body){let bounds=body.getBoundingClientRect(),lines=[],walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);while(walker.nextNode()){let node=walker.currentNode;if(!node.textContent.trim())continue;let range=document.createRange();range.selectNodeContents(node);for(let box of range.getClientRects()){if(box.width<1||box.height<1)continue;let line=lines.find(item=>Math.abs(item.top-box.top)<2);if(line)line.bottom=Math.max(line.bottom,box.bottom);else lines.push({top:box.top,bottom:box.bottom})}}lines.sort((a,b)=>a.top-b.top);return lines.length>10?Math.ceil(lines[9].bottom-bounds.top+1):null}
function prepareMobileArchiveNotes(){if(window.phdDesktop)return;$$('.archive-note-swipe').forEach(row=>{let card=row.querySelector('.archive-note'),body=card?.querySelector('.note-markdown,.note-lines'),note=notes.find(item=>item.id===row.dataset.noteId);if(!card||!body||!note)return;row.classList.remove('armed','swiped');let footer=card.querySelector('.archive-note-footer');if(!footer){footer=document.createElement('div');footer.className='archive-note-footer';footer.innerHTML='<span class="archive-note-footer-actions"><button type="button" class="archive-note-footer-edit">编辑</button><button type="button" class="archive-note-footer-delete">删除</button></span>';card.append(footer)}let edit=footer.querySelector('.archive-note-footer-edit'),remove=footer.querySelector('.archive-note-footer-delete');edit.onclick=event=>{event.preventDefault();event.stopPropagation();openArchiveNoteEditor(note)};remove.onclick=async event=>{event.preventDefault();event.stopPropagation();let confirmed=window.confirmFourDigitDelete?await confirmFourDigitDelete('随手记'):confirm('删除这条随手记吗？');if(!confirmed)return;await deleteNoteImages([note.id]);notes=notes.filter(item=>item.id!==note.id);saveNotes();archive()};let toggle=footer.querySelector('.archive-note-expand');if(!toggle){toggle=document.createElement('button');toggle.type='button';toggle.className='archive-note-expand';toggle.textContent='全文';toggle.onclick=event=>{event.preventDefault();event.stopPropagation();let open=!card.classList.contains('mobile-archive-expanded');card.classList.toggle('mobile-archive-expanded',open);card.classList.toggle('mobile-archive-collapsed',!open);body.style.maxHeight=open?'none':`${body.dataset.collapsedHeight}px`;toggle.textContent=open?'收起':'全文';requestAnimationFrame(()=>window.settlePageTail?.())};footer.append(toggle)};card.classList.remove('mobile-archive-collapsed','mobile-archive-expanded');body.style.maxHeight='none';toggle.hidden=true;let collapsedHeight=measureMobileArchiveNoteLines(body);if(collapsedHeight!==null){body.dataset.collapsedHeight=String(collapsedHeight);body.style.maxHeight=`${collapsedHeight}px`;card.classList.add('mobile-archive-collapsed');toggle.hidden=false;toggle.textContent='全文'}});window.settlePageTail?.()}
// iPhone 档案随手记使用明确的底部操作按钮，不再拦截卡片的横向/纵向滑动。
let archiveNoteSerialOrder=localStorage.getItem('phd-archive-note-serial-order')==='asc'?'asc':'desc';
archive=function(){archiveWithSearch();let heading=$$('.archive-heading').find(item=>item.textContent.includes('· 随手记')),noteRows=$$('.archive-note-swipe[data-note-id]'),selected=$('#archiveDate')?.value,term=$('#search')?.value.trim();if(heading){heading.textContent=heading.textContent.replace('· 随手记',`· 随手记（${noteRows.length}）`);if(selected&&!term){let header=document.createElement('div');header.className='archive-notes-heading';let button=document.createElement('button');button.type='button';button.className='archive-note-sort';button.setAttribute('aria-label','按随手记序号排序');button.textContent=archiveNoteSerialOrder==='asc'?'# ↑':'# ↓';heading.replaceWith(header);header.append(heading,button);let serials=new Map(notes.map(note=>[note.id,noteSerial(note)||0]));noteRows.sort((left,right)=>{let a=serials.get(left.dataset.noteId)||0,b=serials.get(right.dataset.noteId)||0;return archiveNoteSerialOrder==='asc'?a-b:b-a});let anchor=header;for(let row of noteRows){anchor.after(row);anchor=row}button.onclick=()=>{archiveNoteSerialOrder=archiveNoteSerialOrder==='asc'?'desc':'asc';localStorage.setItem('phd-archive-note-serial-order',archiveNoteSerialOrder);archive()}}}requestAnimationFrame(prepareMobileArchiveNotes);return renderArchiveNoteThumbnails().then(()=>requestAnimationFrame(prepareMobileArchiveNotes))};
$('#search').oninput=archive;
$('#saveProgress').onclick=()=>{persist();draft=touchRecord({...draft,location:coords});let index=records.findIndex(record=>record.date===draft.date);if(index<0)records.push({...draft});else records[index]={...records[index],...draft};save();let button=$('#saveProgress'),label=button.textContent;button.textContent='已保存';setTimeout(()=>button.textContent=label,1000)};
const systemTheme=window.matchMedia('(prefers-color-scheme: dark)');
function syncThemeColor(){document.querySelector('meta[name="theme-color"]')?.setAttribute('content',systemTheme.matches?'#000000':'#f2f2f7')}
syncThemeColor();systemTheme.addEventListener?.('change',syncThemeColor);
$('#records').addEventListener('click',event=>{let button=event.target.closest('.record');if(!button)return;let row=button.closest('.swipe-row');if(row?.classList.contains('swiped')){row.classList.remove('swiped');return}let record=records.find(item=>item.id===button.dataset.id)||records.find(item=>item.date===button.dataset.date);if(!record)return;event.preventDefault();event.stopImmediatePropagation();detail(record)},true);
locate=async()=>{let location=$('#location');if(!location)return;location.textContent='正在获取记录地点…';let place=await diaryPlace();if(place){coords=place;location.textContent=`已记录地点：${place}`}else{location.textContent='未能识别地点；仍可正常复盘。'}};
$('#refreshLocation').onclick=locate;
$('#locate').onclick=locate;

// Desktop uses the familiar right-click delete action. Touch swipe remains iPhone-only.
if(window.phdDesktop){
  // Existing mobile handlers are attached by the shared UI. Stop their drag gesture
  // before it reaches the rows, while keeping ordinary left-clicks available.
  document.addEventListener('pointerdown',event=>{
    if(event.target.closest('.note-swipe,.diary-swipe,.swipe-row:has(.record)'))event.stopPropagation();
  },true);
  document.addEventListener('click',event=>{
    let row=event.target.closest('.diary-swipe');
    if(!row||event.target.closest('.diary-read-more,.diary-feed-images button,.diary-row-actions'))return;
    event.preventDefault();
    event.stopImmediatePropagation();
    viewDiary(diaries.find(entry=>entry.id===row.dataset.id));
  },true);
  document.addEventListener('contextmenu',async event=>{
    let target=event.target.closest('.note-swipe,.diary-swipe,.swipe-row:has(.record),.archive-note-swipe[data-note-id],.archive-note[data-diary-id]');
    if(!target)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(target.classList.contains('note-swipe')){
      showDesktopNoteMenu(target.dataset.id,event.clientX,event.clientY,renderNotes);
      return;
      let id=target.dataset.id;
      if(!confirm('删除这条随手记吗？此操作无法撤销。'))return;
      await deleteNoteImages([id]);
      notes=notes.filter(note=>note.id!==id);
      saveNotes();
      renderNotes();
      return;
    }
    if(target.classList.contains('diary-swipe')){
      showDesktopDiaryMenu(target.dataset.id,event.clientX,event.clientY,renderDiary);
      return;
      let id=target.dataset.id;
      if(!confirm('删除这篇日记吗？此操作无法撤销。'))return;
      diaries=diaries.filter(entry=>entry.id!==id);
      saveDiaries();
      renderDiary();
      return;
    }
    if(target.matches('.archive-note-swipe[data-note-id]')){
      showDesktopNoteMenu(target.dataset.noteId,event.clientX,event.clientY);
      return;
      let id=target.dataset.noteId;
      if(!confirm('删除这条随手记吗？此操作无法撤销。'))return;
      await deleteNoteImages([id]);
      notes=notes.filter(note=>note.id!==id);
      saveNotes();
      archive();
      return;
    }
    if(target.matches('.archive-note[data-diary-id]')){
      showDesktopDiaryMenu(target.dataset.diaryId,event.clientX,event.clientY,archive);
      return;
      let id=target.dataset.diaryId;
      if(!confirm('删除这篇日记吗？此操作无法撤销。'))return;
      diaries=diaries.filter(entry=>entry.id!==id);
      saveDiaries();
      archive();
      return;
    }
    let id=target.dataset.id,date=target.dataset.date;
    if(!confirm(`删除 ${fmt(date)} 的复盘记录吗？此操作无法撤销。`))return;
    records=records.filter(record=>id?record.id!==id:record.date!==date);
    save();
    archive();
  },true);
}
if(window.phdDesktop){
  document.documentElement.classList.add('desktop-app');
  $('#amapSettings')?.remove();
  [...$('#preferences').querySelectorAll('article')].find(article=>article.querySelector('h2')?.textContent.includes('隐私'))?.remove();
  locate=async()=>{coords='';let location=$('#location');if(location)location.textContent='桌面版不记录地点';};

  // Replace the remaining touch-swipe binders after the first desktop render.
  // New renders use only ordinary left click and right click.
  bindNotes=function(){
    $$('.note-swipe').forEach(row=>row.oncontextmenu=async event=>{
      event.preventDefault();
      let id=row.dataset.id;
      if(!confirm('删除这条随手记吗？此操作无法撤销。'))return;
      await deleteNoteImages([id]);notes=notes.filter(note=>note.id!==id);saveNotes();renderNotes();
    });
  };
  bindDiaryRows=function(){
    $$('.diary-swipe').forEach(row=>{
      row.onclick=()=>viewDiary(diaries.find(entry=>entry.id===row.dataset.id));
      row.oncontextmenu=event=>{event.preventDefault();let id=row.dataset.id;if(confirm('删除这篇日记吗？此操作无法撤销。')){diaries=diaries.filter(entry=>entry.id!==id);saveDiaries();renderDiary()}};
    });
  };

  // Goals use native desktop drag-and-drop after the page is rendered again.
  enableGoalSorting=function(button){
    button.draggable=true;
    button.title='拖动可调整目标顺序';
    button.addEventListener('dragstart',event=>{window.__draggingGoal=button;button.classList.add('sorting');event.dataTransfer.effectAllowed='move'});
    button.addEventListener('dragover',event=>{event.preventDefault();let dragging=window.__draggingGoal;if(!dragging||dragging===button)return;let rect=button.getBoundingClientRect();if(event.clientY<rect.top+rect.height/2)goalList.insertBefore(dragging,button);else goalList.insertBefore(dragging,button.nextElementSibling)});
    button.addEventListener('dragend',()=>{button.classList.remove('sorting');window.__draggingGoal=null;saveGoalOrder()});
  };
  renderGoalList();
}
function showDesktopNoteMenu(noteId,x,y,onDelete=archive){
  document.querySelector('#desktopNoteMenu')?.remove();
  let note=notes.find(item=>item.id===noteId);if(!note)return;
  let menu=document.createElement('div');
  menu.id='desktopNoteMenu';menu.className='desktop-note-menu';
  menu.innerHTML='<button type="button" data-action="edit">编辑</button><button type="button" data-action="delete">删除</button>';
  document.body.append(menu);
  let left=Math.min(x,window.innerWidth-menu.offsetWidth-12),top=Math.min(y,window.innerHeight-menu.offsetHeight-12);
  menu.style.left=`${Math.max(12,left)}px`;menu.style.top=`${Math.max(12,top)}px`;
  menu.querySelector('[data-action="edit"]').onclick=()=>{menu.remove();openArchiveNoteEditor(note)};
  menu.querySelector('[data-action="delete"]').onclick=async()=>{menu.remove();if(!confirm('删除这条随手记吗？此操作无法撤销。'))return;await deleteNoteImages([noteId]);notes=notes.filter(item=>item.id!==noteId);saveNotes();onDelete()};
  setTimeout(()=>document.addEventListener('pointerdown',event=>{if(!event.target.closest('#desktopNoteMenu'))menu.remove()},{once:true,capture:true}),0);
}
function showDesktopDiaryMenu(diaryId,x,y,onDelete=archive){
  document.querySelector('#desktopNoteMenu')?.remove();
  let diary=diaries.find(item=>item.id===diaryId);if(!diary)return;
  let menu=document.createElement('div');
  menu.id='desktopNoteMenu';menu.className='desktop-note-menu';
  menu.innerHTML='<button type="button" data-action="view">查看</button><button type="button" data-action="delete">删除</button>';
  document.body.append(menu);
  let left=Math.min(x,window.innerWidth-menu.offsetWidth-12),top=Math.min(y,window.innerHeight-menu.offsetHeight-12);
  menu.style.left=`${Math.max(12,left)}px`;menu.style.top=`${Math.max(12,top)}px`;
  menu.querySelector('[data-action="view"]').onclick=()=>{menu.remove();viewDiary(diary)};
  menu.querySelector('[data-action="delete"]').onclick=()=>{menu.remove();if(!confirm('删除这篇日记吗？此操作无法撤销。'))return;diaries=diaries.filter(item=>item.id!==diaryId);saveDiaries();onDelete()};
  setTimeout(()=>document.addEventListener('pointerdown',event=>{if(!event.target.closest('#desktopNoteMenu'))menu.remove()},{once:true,capture:true}),0);
}
if(window.phdDesktop){
  // Desktop diary cards use the same right-click action menu as archive notes.
  showDesktopDiaryMenu=function(diaryId,x,y,onDone=renderDiary){
    document.querySelector('#desktopNoteMenu')?.remove();
    let diary=diaries.find(item=>item.id===diaryId);if(!diary)return;
    let menu=document.createElement('div');menu.id='desktopNoteMenu';menu.className='desktop-note-menu';
    menu.innerHTML='<button type="button" data-action="edit">编辑</button><button type="button" data-action="delete">删除</button>';document.body.append(menu);
    menu.style.left=`${Math.max(12,Math.min(x,window.innerWidth-menu.offsetWidth-12))}px`;menu.style.top=`${Math.max(12,Math.min(y,window.innerHeight-menu.offsetHeight-12))}px`;
    menu.querySelector('[data-action="edit"]').onclick=()=>{menu.remove();editDiary(diary)};
    menu.querySelector('[data-action="delete"]').onclick=async()=>{menu.remove();if(!confirm('删除这篇日记吗？此操作无法撤销。'))return;await deleteDiaryImages([diaryId]);diaries=diaries.filter(item=>item.id!==diaryId);saveDiaries();onDone()};
    setTimeout(()=>document.addEventListener('pointerdown',event=>{if(!event.target.closest('#desktopNoteMenu'))menu.remove()},{once:true,capture:true}),0);
  };
  // A text selection should be copyable and must not open the editor on mouse-up.
  document.addEventListener('click',event=>{
    if(!event.target.closest('.archive-note-swipe[data-note-id]')||event.target.closest('.archive-note-images button,.archive-note-toggle'))return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
  // Insight items already have an explicit Edit button. On desktop, preserve
  // normal click-and-drag text selection everywhere else in the item.
  document.addEventListener('click',event=>{
    let item=event.target.closest('.summary-item');
    if(!item||event.target.closest('.edit-summary,.save-summary,.delete-summary'))return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
}
(()=>{
  // The Supabase browser SDK is bundled with the app so syncing never needs
  // to fetch executable code from a third-party CDN at runtime.
  let planScript=document.createElement('script');planScript.src='insight-plans.js';planScript.async=false;document.body.append(planScript);
let sync=document.createElement('script');sync.src='sync-ui.js?v=202612111727';sync.async=false;document.body.append(sync);
  let loading=null;
  window.loadSupabaseSdk=()=>{
    if(window.supabase)return Promise.resolve(window.supabase);
    if(loading)return loading;
    loading=new Promise((resolve,reject)=>{
      let sdk=document.createElement('script');sdk.src='supabase-js.min.js';sdk.async=true;
      sdk.onload=()=>{if(window.supabase){window.dispatchEvent(new Event('phd-supabase-ready'));resolve(window.supabase)}else reject(new Error('SDK unavailable'))};
      sdk.onerror=()=>reject(new Error('SDK unavailable'));document.head.append(sdk);
    }).finally(()=>loading=null);
    return loading;
  };
  window.loadSupabaseSdk().catch(()=>{});
})();
(()=>{let styledXlsx=document.createElement('script');styledXlsx.src='xlsx.bundle.js';styledXlsx.onload=()=>window.__styledXlsxReady=true;document.head.append(styledXlsx)})();
detail=function(record){if(!record)return;let isCoordinate=/^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(record.location||''),location=record.location?`<div class="detail-item"><h3>记录地点</h3>${isCoordinate?`<a target="_blank" href="https://maps.apple.com/?ll=${encodeURIComponent(record.location)}">${esc(record.location)}</a>`:`<span>${esc(record.location)}</span>`}</div>`:'';$('#detail').innerHTML=`<h2>${fmt(record.date)} · 每日复盘</h2>${location}${Q.map(question=>`<div class="detail-item"><h3>${question[1]}</h3>${list(record[question[0]])}</div>`).join('')}`;$('#modal').classList.remove('hidden')};
if(window.phdDesktop){
  const desktopArchiveBase=archive;
  // Keep this UI state outside the rendered cards.  The archive is redrawn
  // after formula/image hydration, so storing it only as a CSS class made an
  // opened card silently collapse on the next redraw.
  const desktopExpandedArchiveNoteIds=new Set();
  let desktopArchiveBindFrame=0,desktopArchiveResizeObserver=null;
  function measureArchiveNoteLines(body){
    const style=getComputedStyle(body),fontSize=parseFloat(style.fontSize)||15,lineHeight=parseFloat(style.lineHeight)||fontSize*1.7,collapsedHeight=Math.ceil(lineHeight*10);
    return body.scrollHeight>collapsedHeight+lineHeight*.5?collapsedHeight:null;
  }
  function scheduleDesktopArchiveBind(){
    cancelAnimationFrame(desktopArchiveBindFrame);
    desktopArchiveBindFrame=requestAnimationFrame(()=>{
      desktopArchiveBindFrame=requestAnimationFrame(bindDesktopArchiveNoteExpand);
    });
  }
  function clampArchiveScroll(){
    // Chromium already clamps the desktop document when its height shrinks.
    // Writing scrollTop during image/formula reflow was able to move the user
    // to a temporary bottom and leave them at the wrong card afterwards.
    if(window.phdDesktop)return;
    // Re-rendering, folding, KaTeX and late images can shorten a card after the
    // browser has calculated the old scroll range. Keep the document at its
    // actual final position instead of leaving a stale blank tail.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const root=document.scrollingElement;
      const limit=Math.max(0,root.scrollHeight-root.clientHeight);
      if(root.scrollTop>limit)root.scrollTop=limit;
    }));
  }
  function bindDesktopArchiveNoteExpand(){
    const panel=$('#archive'),records=$('#records');
    if(!panel?.classList.contains('active'))return;
    // Let the normal document flow own the scroll height. Fixed pixel heights
    // become stale when thumbnails or KaTeX finish rendering after this pass.
    panel.style.height='';
    panel.style.overflow='';
    $$('.archive-note-swipe[data-note-id]').forEach(card=>{
      const body=card.querySelector('.note-markdown');
      if(!body)return;
      const id=card.dataset.noteId,expanded=desktopExpandedArchiveNoteIds.has(id);
      card.classList.toggle('archive-note-expanded',expanded);
      body.style.maxHeight='none';
      let collapsedHeight=body.dataset.collapseShort==='1'?null:Number(body.dataset.collapsedHeight)||measureArchiveNoteLines(body);
      let toggle=card.querySelector('.archive-note-toggle');
      if(collapsedHeight===null){body.dataset.collapseShort='1';toggle?.remove();body.style.maxHeight='none';return}
      delete body.dataset.collapseShort;
      body.dataset.collapsedHeight=String(collapsedHeight);
      if(!expanded)body.style.maxHeight=`${collapsedHeight}px`;
      if(!toggle){
        toggle=document.createElement('span');
        toggle.className='archive-note-toggle';toggle.tabIndex=0;toggle.setAttribute('role','button');
        body.after(toggle);
        const change=()=>{
          const open=!desktopExpandedArchiveNoteIds.has(id);
          if(open)desktopExpandedArchiveNoteIds.add(id);else desktopExpandedArchiveNoteIds.delete(id);
          card.classList.toggle('archive-note-expanded',open);
          body.style.maxHeight=open?'none':`${body.dataset.collapsedHeight}px`;
          toggle.textContent=open?'收起':'全文';toggle.setAttribute('aria-expanded',String(open));
          window.settlePageTail?.();
        };
        toggle.onclick=event=>{event.preventDefault();event.stopPropagation();change()};
        toggle.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();change()}};
      }
      toggle.textContent=expanded?'收起':'全文';
      toggle.setAttribute('aria-expanded',String(expanded));
    });
    clampArchiveScroll();
  }
  archive=function(){
    const panel=$('#archive');
    panel.style.height='';panel.style.overflow='';
    const rendered=desktopArchiveBase();
    scheduleDesktopArchiveBind();
    clampArchiveScroll();
    // 不在异步图片、公式或筛选渲染后写回旧滚动位置；浏览器主滚动区会自然保持当前位置。
    Promise.resolve(rendered).then(()=>{scheduleDesktopArchiveBind();clampArchiveScroll()});
  };
  window.addEventListener('resize',()=>{if($('#archive').classList.contains('active'))scheduleDesktopArchiveBind()});
  new MutationObserver(()=>{if($('#archive').classList.contains('active'))scheduleDesktopArchiveBind()}).observe($('#archive'),{attributes:true,attributeFilter:['class']});
  if(window.ResizeObserver){
    desktopArchiveResizeObserver=new ResizeObserver(()=>{if($('#archive').classList.contains('active')){scheduleDesktopArchiveBind();clampArchiveScroll()}});
    desktopArchiveResizeObserver.observe($('#records'));
  }
}

// The document is the only scroll owner. Never write measured heights to a
// page or list: a late formula/image render or a folded card otherwise leaves
// a stale, scrollable blank tail. We only clamp an obsolete scroll position.
(()=>{
  let frame=0;
  window.settlePageTail=()=>{
    if(window.phdDesktop)return;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      const root=document.scrollingElement,limit=Math.max(0,root.scrollHeight-root.clientHeight);
      if(root.scrollTop>limit)root.scrollTop=limit;
    });
  };
  const renderPage=window.page;
  window.page=function(...args){const result=renderPage.apply(this,args);window.settlePageTail();return result};
  // iOS Safari 在自然滚动时会连续产生布局与视口变化。移动端不监听整棵
  // 页面树：各个展开、收起与异步渲染点会主动调用 settlePageTail，避免拖慢滑动。
  // Desktop Chromium owns its document scroll range. Observing every card
  // mutation here caused scroll corrections in the middle of a wheel gesture.
  window.settlePageTail();
})();
