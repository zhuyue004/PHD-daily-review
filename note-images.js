let imageDbConnection;
const imageDb=()=>{
  if(!imageDbConnection)imageDbConnection=new Promise((resolve,reject)=>{
    let request=indexedDB.open('phd-daily-images',3);
    request.onupgradeneeded=()=>{
      let db=request.result,store=db.objectStoreNames.contains('images')?request.transaction.objectStore('images'):db.createObjectStore('images',{keyPath:'id'});
      if(!store.indexNames.contains('byNoteId'))store.createIndex('byNoteId','noteId',{unique:false});
      if(!db.objectStoreNames.contains('restore-staging'))db.createObjectStore('restore-staging',{keyPath:'id'});
    };
    request.onsuccess=()=>{let db=request.result;db.onversionchange=()=>{db.close();imageDbConnection=null};resolve(db)};
    request.onerror=()=>{imageDbConnection=null;reject(request.error)};
    request.onblocked=()=>{imageDbConnection=null;reject(new Error('图片库正在被旧版窗口占用，请关闭其他日迹窗口后重试。'))};
  });
  return imageDbConnection;
};
const imageRequest=request=>new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});
const imageTransaction=transaction=>new Promise((resolve,reject)=>{transaction.oncomplete=resolve;transaction.onabort=()=>reject(transaction.error||new Error('图片数据库事务已取消'));transaction.onerror=()=>reject(transaction.error||new Error('图片数据库写入失败'))});
const imageExtension=file=>file.name?.split('.').pop()?.toLowerCase()||file.type?.split('/').pop()?.replace('jpeg','jpg')||'jpg';
const imageStamp=date=>{let d=new Date(date),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`};
async function compressImageForStorage(file){
  const target=300*1024,maxSide=1600;
  if(!file?.type?.startsWith('image/')||file.size<=target||file.type==='image/gif'||!globalThis.createImageBitmap)return {file,keptOriginal:true};
  try{
    let bitmap=await createImageBitmap(file),scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height)),width=Math.max(1,Math.round(bitmap.width*scale)),height=Math.max(1,Math.round(bitmap.height*scale)),canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;let context=canvas.getContext('2d');context.drawImage(bitmap,0,0,width,height);bitmap.close?.();
    let quality=.88,best;while(quality>=.5){let blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(!blob)break;best=blob;if(blob.size<=target)break;quality-=.08}
    return best&&best.size<file.size?{file:new File([best],`${file.name?.replace(/\.[^.]+$/,'')||'image'}.jpg`,{type:'image/jpeg'}),keptOriginal:false}:{file,keptOriginal:true};
  }catch{return {file,keptOriginal:true}}
}
function notifyOriginalImages(count){if(count)alert(`为保证图片清晰，${count} 张图片未压缩，已保留原图。`)}
async function saveNoteImages(noteId,files,createdAt=new Date()){let db=await imageDb(),ids=[],originals=0,stamp=imageStamp(createdAt);for(let [index,entry] of [...files].entries()){let source=entry?.file||entry,result=await compressImageForStorage(source),file=result.file;if(result.keptOriginal)originals++;let id=entry?.id||crypto.randomUUID(),suffix=files.length>1?`_${index+1}`:'',name=`随手记${stamp}${suffix}.${imageExtension(file)}`,blob=file?.slice?file.slice(0,file.size,file.type):file;await imageRequest(db.transaction('images','readwrite').objectStore('images').put({id,noteId,name,type:file.type||'image/jpeg',blob}));ids.push(id)}notifyOriginalImages(originals);return ids}
async function getNoteImages(noteId){let db=await imageDb();return imageRequest(db.transaction('images').objectStore('images').index('byNoteId').getAll(noteId))}
async function allNoteImages(){let db=await imageDb();return imageRequest(db.transaction('images').objectStore('images').getAll())}
async function allNoteImageIds(){let db=await imageDb();return imageRequest(db.transaction('images').objectStore('images').getAllKeys())}
async function noteImagesByIds(ids){if(!ids?.length)return [];let db=await imageDb(),store=db.transaction('images').objectStore('images'),items=await Promise.all(ids.map(id=>imageRequest(store.get(id))));return items.filter(Boolean)}
async function deleteNoteImages(noteIds){if(!noteIds?.length)return;let db=await imageDb(),all=await imageRequest(db.transaction('images').objectStore('images').getAll());for(let image of all.filter(image=>noteIds.includes(image.noteId)))await imageRequest(db.transaction('images','readwrite').objectStore('images').delete(image.id))}
async function deleteNoteImage(imageId){if(!imageId)return;let db=await imageDb();await imageRequest(db.transaction('images','readwrite').objectStore('images').delete(imageId))}
async function clearNoteImages(){let db=await imageDb();await imageRequest(db.transaction('images','readwrite').objectStore('images').clear())}
async function restoreNoteImages(images){let db=await imageDb();for(let image of images)await imageRequest(db.transaction('images','readwrite').objectStore('images').put(image))}
async function clearRestoreImageStaging(){let db=await imageDb(),transaction=db.transaction('restore-staging','readwrite');transaction.objectStore('restore-staging').clear();await imageTransaction(transaction)}
async function stageBackupImages(zip,manifest,onProgress){
  let db=await imageDb(),compressed=0,totalBytes=0;await clearRestoreImageStaging();
  try{
    for(let [index,meta] of (manifest||[]).entries()){
      let entry=zip.file(meta.path);if(!entry)throw new Error(`备份包缺少图片：${meta.name||meta.id}`);
      let source=await entry.async('blob');if(!source.size)throw new Error(`备份包中的图片为空：${meta.name||meta.id}`);
      let type=meta.type||source.type||'image/jpeg',file=new File([source],meta.name||`${meta.id}.jpg`,{type}),result=await compressImageForStorage(file),blob=result.file?.slice?result.file.slice(0,result.file.size,result.file.type):result.file;
      if(!result.keptOriginal)compressed++;totalBytes+=blob.size;
      let transaction=db.transaction('restore-staging','readwrite');transaction.objectStore('restore-staging').put({...meta,type:blob.type||type,blob});await imageTransaction(transaction);
      onProgress?.(index+1,manifest.length,blob.size);
      source=null;file=null;blob=null;
    }
    return {count:(manifest||[]).length,compressed,totalBytes};
  }catch(error){await clearRestoreImageStaging().catch(()=>{});throw error}
}
async function commitStagedBackupImages(mode){
  let db=await imageDb(),transaction=db.transaction(['images','restore-staging'],'readwrite'),images=transaction.objectStore('images'),staging=transaction.objectStore('restore-staging');
  if(mode==='replace')images.clear();
  staging.openCursor().onsuccess=event=>{let cursor=event.target.result;if(!cursor)return;images.put(cursor.value);cursor.continue()};
  await imageTransaction(transaction);
  await clearRestoreImageStaging();
}
async function saveDiaryImages(diaryId,files,createdAt=new Date()){let db=await imageDb(),ids=[],originals=0,stamp=imageStamp(createdAt);for(let [index,source] of [...files].entries()){let result=await compressImageForStorage(source),file=result.file;if(result.keptOriginal)originals++;let id=crypto.randomUUID(),suffix=files.length>1?`_${index+1}`:'',name=`日记${stamp}${suffix}.${imageExtension(file)}`,blob=file?.slice?file.slice(0,file.size,file.type):file;await imageRequest(db.transaction('images','readwrite').objectStore('images').put({id,noteId:diaryId,name,type:file.type||'image/jpeg',blob}));ids.push(id)}notifyOriginalImages(originals);return ids}
async function getDiaryImages(diaryId){return getNoteImages(diaryId)}
async function deleteDiaryImages(diaryIds){return deleteNoteImages(diaryIds)}
