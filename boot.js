(()=>{
const scripts=[
  'app.js?v=202612111727','pwa-recovery.js?v=2026102602','notes-export.js','note-images.js','notes-ui.js',
  'notes-timeline.js?v=2026102606','goals-ui.js?v=202612111727','quotes-data.js','delete-confirm.js','diary-ui.js',
  'observation-format.js','observation-ui.js','diary-export.js','sync-activity.js','full-backup.js','restore-ui.js',
  'note-diagrams.js','note-format.js','archive-date.js?v=202612111727','reference-library.js',
  'archive-visibility.js','diary-lock.js','desktop-performance.js','manuscript-library.js'
];
function load(src){return new Promise((resolve,reject)=>{let script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=()=>reject(new Error(`组件加载失败：${src}`));document.body.append(script)})}
async function start(){
  try{await window.phdDataStore.ready;for(let src of scripts)await load(src);window.phdAppReady=true;window.dispatchEvent(new Event('phd-app-ready'))}
  catch(error){console.error(error);document.body.innerHTML=`<main style="padding:24px;font:16px/1.6 system-ui"><h1>日迹无法启动</h1><p>${String(error?.message||error)}</p><p>请关闭其他日迹窗口后重新打开；现有数据不会被删除。</p></main>`}
}
start();
})();
