// Compatibility cleanup for versions that previously stored sync controls and logs.
for(const key of ['phd-sync-activity-log-v1','phd-sync-device-id-v1','phd-sync-device-name-v1','phd-sync-manual-pause-v1'])localStorage.removeItem(key);
for(let index=localStorage.length-1;index>=0;index--){const key=localStorage.key(index);if(key?.startsWith('phd-sync-log-cloud-state:'))localStorage.removeItem(key)}
document.addEventListener('DOMContentLoaded',()=>document.querySelector('#syncActivity')?.remove());
