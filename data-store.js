(()=>{
const DB_NAME='phd-daily-data',DB_VERSION=1,STORE='datasets';
const LARGE_KEYS=[
  'phd-review-records','phd-quick-notes','phd-diary-records','phd-observation-records',
  'phd-reference-library','phd-manuscripts','phd-insight-plans','phd-insight-summary-edits',
  'phd-quick-note-drafts','phd-diary-drafts','phd-observation-drafts'
];
const cache=new Map();
let connection,pending=Promise.resolve();
const requestResult=request=>new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});
const transactionDone=transaction=>new Promise((resolve,reject)=>{transaction.oncomplete=resolve;transaction.onabort=()=>reject(transaction.error||new Error('本地数据库事务已取消'));transaction.onerror=()=>reject(transaction.error||new Error('本地数据库写入失败'))});
function open(){
  if(connection)return connection;
  connection=new Promise((resolve,reject)=>{
    let request=indexedDB.open(DB_NAME,DB_VERSION);
    request.onupgradeneeded=()=>{let db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'key'})};
    request.onsuccess=()=>{let db=request.result;db.onversionchange=()=>{db.close();connection=null};resolve(db)};
    request.onerror=()=>{connection=null;reject(request.error)};
    request.onblocked=()=>{connection=null;reject(new Error('本地数据库正在被旧窗口占用，请关闭其他日迹窗口后重试。'))};
  });
  return connection;
}
async function initialize(){
  let db=await open(),rows=await requestResult(db.transaction(STORE).objectStore(STORE).getAll());
  rows.forEach(row=>cache.set(row.key,row.value));
  let migrated=[];
  for(let key of LARGE_KEYS){
    if(cache.has(key))continue;
    let raw=localStorage.getItem(key);if(raw===null)continue;
    try{let value=JSON.parse(raw);cache.set(key,value);migrated.push({key,value})}catch{}
  }
  if(migrated.length){
    let transaction=db.transaction(STORE,'readwrite'),store=transaction.objectStore(STORE);
    migrated.forEach(row=>store.put({...row,updatedAt:new Date().toISOString()}));
    await transactionDone(transaction);
    migrated.forEach(row=>localStorage.removeItem(row.key));
  }
  try{await navigator.storage?.persist?.()}catch{}
  return true;
}
function clone(value){if(value===undefined)return value;try{return structuredClone(value)}catch{return JSON.parse(JSON.stringify(value))}}
function get(key,fallback){return cache.has(key)?clone(cache.get(key)):clone(fallback)}
function queueWrite(work){pending=pending.then(work,work);return pending}
function set(key,value){
  let saved=clone(value);cache.set(key,saved);
  return queueWrite(async()=>{let db=await open(),transaction=db.transaction(STORE,'readwrite');transaction.objectStore(STORE).put({key,value:saved,updatedAt:new Date().toISOString()});await transactionDone(transaction);localStorage.removeItem(key)});
}
function setMany(values){
  let entries=Object.entries(values).map(([key,value])=>[key,clone(value)]);entries.forEach(([key,value])=>cache.set(key,value));
  return queueWrite(async()=>{let db=await open(),transaction=db.transaction(STORE,'readwrite'),store=transaction.objectStore(STORE),updatedAt=new Date().toISOString();entries.forEach(([key,value])=>store.put({key,value,updatedAt}));await transactionDone(transaction);entries.forEach(([key])=>localStorage.removeItem(key))});
}
function snapshot(keys=LARGE_KEYS){return Object.fromEntries(keys.map(key=>[key,get(key,null)]))}
async function estimate(requiredBytes=0){
  let result={usage:0,quota:0,available:Infinity,required:Math.max(0,requiredBytes),supported:false};
  try{let value=await navigator.storage?.estimate?.();if(Number.isFinite(value?.quota)){result={...result,usage:Number(value.usage)||0,quota:Number(value.quota)||0,supported:true};result.available=Math.max(0,result.quota-result.usage)}}catch{}
  result.ok=!result.supported||result.available>=result.required;
  return result;
}
let saveErrorShown=false;
window.reportDataSaveError=error=>{console.error('本地数据保存失败',error);if(saveErrorShown)return;saveErrorShown=true;alert(`本地数据保存失败：${error?.message||error}\n\n请立即导出完整备份包，并保留当前页面。`)};
window.phdDataStore={ready:initialize(),keys:LARGE_KEYS,get,set,setMany,snapshot,estimate,flush:()=>pending};
})();
