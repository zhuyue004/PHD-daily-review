const {test,expect}=require('playwright/test');
const path=require('path');

test('iPhone reference library can create, search and reopen an entry',async({page})=>{
  await page.addInitScript(()=>localStorage.clear());
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  await expect(page.getByRole('button',{name:'添加',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'添加',exact:true}).click();
  await page.locator('#referenceForm [name="title"]').fill('A taxonomy of site response complexity');
  await page.locator('#referenceForm [name="authors"]').fill('Thompson et al.');
  await page.locator('#referenceForm [name="institutions"]').fill('University of Example');
  await page.locator('#referenceForm [name="year"]').fill('2012');
  await page.locator('#referenceForm [name="journal"]').fill('Soil Dynamics and Earthquake Engineering');
  await page.locator('#referenceForm [name="summary"]').fill('判断传统一维模型在什么场地条件下足够，什么时候需要更复杂的模型。');
  await page.locator('#referenceForm [name="indexing"]').selectOption('SCI');
  await page.locator('#referenceForm [name="jcr"]').selectOption('Q1');
  await page.locator('#referenceForm').getByRole('button',{name:'保存'}).click();
  await expect(page.getByText('A taxonomy of site response complexity')).toBeVisible();
  await expect(page.getByText('判断传统一维模型在什么场地条件下足够')).toBeVisible();
  await page.locator('#search').fill('Thompson');
  await expect(page.locator('.reference-card')).toHaveCount(1);
  await page.locator('.reference-card').click();
  await expect(page.locator('.reference-detail')).toContainText('JCR Q1');
  await expect(page.locator('.reference-detail')).toContainText('REF-0001');
  await expect(page.locator('.reference-detail')).toContainText('University of Example');
  await expect(page.locator('.reference-detail')).toContainText('GB/T 7714—2015');
  await expect(page.locator('.reference-detail')).toContainText('APA 7th');
  await expect(page.locator('.copy-citation')).toHaveCount(2);
  await expect(page.locator('.reference-core-section')).toHaveCount(1);
  expect(await page.locator('.reference-core-section h3').evaluate(node=>({color:getComputedStyle(node).color,fontWeight:Number(getComputedStyle(node).fontWeight),fontSize:parseFloat(getComputedStyle(node).fontSize)}))).toEqual(expect.objectContaining({color:'rgb(197, 59, 59)',fontSize:16}));
  expect(await page.locator('.reference-core-section p').evaluate(node=>({paddingLeft:getComputedStyle(node).paddingLeft,textAlign:getComputedStyle(node).textAlign}))).toEqual(expect.objectContaining({textAlign:'justify'}));
  await expect(page.locator('#editReference')).toHaveCount(0);
  await expect(page.locator('#deleteReference')).toHaveCount(0);
  await expect(page.evaluate(()=>window.phdDataStore.get('phd-reference-library',[]).length)).resolves.toBe(1);
  await expect(page.evaluate(()=>window.phdDataStore.get('phd-reference-library',[])[0].referenceNumber)).resolves.toBe('REF-0001');
});

test('reference library sorts permanent reference numbers in both directions',async({page})=>{
  await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('phd-reference-library',JSON.stringify([
    {id:'ref-2',referenceNumber:'REF-0002',title:'Second',summary:'B',createdAt:'2026-01-02T00:00:00Z',updatedAt:'2026-01-02T00:00:00Z'},
    {id:'ref-1',referenceNumber:'REF-0001',title:'First',summary:'A',createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'}
  ]))});
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  await page.locator('#referenceSort').selectOption('numberAsc');
  await expect(page.locator('.reference-number').evaluateAll(nodes=>nodes.map(node=>node.textContent))).resolves.toEqual(['REF-0001','REF-0002']);
  await page.locator('#referenceSort').selectOption('numberDesc');
  await expect(page.locator('.reference-number').evaluateAll(nodes=>nodes.map(node=>node.textContent))).resolves.toEqual(['REF-0002','REF-0001']);
});

test('reference library exports every record to its own Excel workbook regardless of filters',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.clear();
    localStorage.setItem('phd-reference-library',JSON.stringify([
      {id:'ref-2',referenceNumber:'REF-0002',title:'Filtered paper',translatedTitle:'筛选论文',authors:'Author B',institutions:'Institute B',year:'2025',journal:'Journal B',summary:'Second summary',methods:'Method B',findings:'Finding B',relevance:'Value B',limitations:'Limit B',status:'已读',indexing:'SCI',jcr:'Q1',cas:'1区',tags:['basin']},
      {id:'ref-1',referenceNumber:'REF-0001',title:'Hidden paper',translatedTitle:'隐藏论文',authors:'Author A',institutions:'Institute A',year:'2024',journal:'Journal A',summary:'First summary',status:'待读',tags:['site response']}
    ]));
  });
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  await expect(page.locator('.reference-primary-actions > button')).toHaveCount(2);
  const actionWidths=await page.locator('.reference-primary-actions > button').evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().width));
  expect(Math.abs(actionWidths[0]-actionWidths[1])).toBeLessThanOrEqual(1);
  await page.locator('#search').fill('Filtered paper');
  await expect(page.locator('.reference-card')).toHaveCount(1);
  await page.evaluate(()=>{
    window.__referenceExportCapture=null;
    XLSX.writeFile=(workbook,filename)=>{
      window.__referenceExportCapture={filename,rows:XLSX.utils.sheet_to_json(workbook.Sheets['参考文献'],{defval:''})};
    };
  });
  await page.getByRole('button',{name:'导出',exact:true}).click();
  const exported=await page.evaluate(()=>window.__referenceExportCapture);
  expect(exported.filename).toMatch(/^日迹参考文献_\d{8}_\d{6}\.xlsx$/);
  expect(exported.rows).toHaveLength(2);
  expect(exported.rows.map(row=>row['文献编号'])).toEqual(['REF-0001','REF-0002']);
  expect(exported.rows[1]).toEqual(expect.objectContaining({'论文题目':'Filtered paper','中文译名':'筛选论文','作者单位':'Institute B','主要方法':'Method B','主要结论':'Finding B','对我的课题有什么用':'Value B','适用范围或局限':'Limit B','JCR分区':'Q1','中科院分区':'1区'}));
});

test('reference library removes evidence UI while preserving original paper fields',async({page})=>{
  await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('phd-reference-library',JSON.stringify([{
    id:'ref-original',referenceNumber:'REF-0008',title:'Original reference',authors:'Author',institutions:'Original University',year:'2026',journal:'Original Journal',summary:'这篇论文讲了什么',methods:'主要方法',findings:'主要结论',relevance:'对我的课题有什么用',limitations:'适用范围或局限',indexing:'SCI',jcr:'Q1',primaryTheme:'B',progressLevel:'L3',evidenceStatus:'已确认'
  }]))});
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  await expect(page.locator('#openReferenceMatrix')).toHaveCount(0);
  await page.locator('.reference-card').click();
  await expect(page.locator('.reference-evidence-card')).toHaveCount(0);
  await expect(page.locator('.reference-detail')).toContainText('Original University');
  await expect(page.locator('.reference-detail')).toContainText('JCR Q1');
  await expect(page.locator('.reference-detail')).toContainText('这篇论文讲了什么');
  await expect(page.locator('.reference-detail')).toContainText('主要方法');
  await expect(page.locator('.reference-detail')).toContainText('主要结论');
  await expect(page.locator('.reference-detail')).toContainText('对我的课题有什么用');
  await expect(page.locator('.reference-detail')).toContainText('适用范围或局限');
  await page.waitForFunction(()=>window.getReferencesForBackup);const saved=await page.evaluate(()=>window.getReferencesForBackup()[0]);
  expect(saved).toEqual(expect.objectContaining({institutions:'Original University',journal:'Original Journal',methods:'主要方法',findings:'主要结论',relevance:'对我的课题有什么用',limitations:'适用范围或局限'}));
  expect(saved.primaryTheme).toBeUndefined();
  expect(saved.progressLevel).toBeUndefined();
});

test('existing references receive permanent unique numbers and deleted numbers are not reused',async({page})=>{
  await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('phd-reference-library',JSON.stringify([{id:'old-a',title:'Older',summary:'A',createdAt:'2026-01-01T00:00:00Z'},{id:'old-b',title:'Newer',summary:'B',createdAt:'2026-01-02T00:00:00Z'}]))});
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.waitForFunction(()=>window.getReferencesForBackup);expect(await page.evaluate(()=>window.getReferencesForBackup().map(item=>item.referenceNumber))).toEqual(['REF-0001','REF-0002']);
  await page.evaluate(()=>window.applyReferencesFromCloud([{id:'old-a',referenceNumber:'REF-0001',title:'Older',summary:'A',createdAt:'2026-01-01T00:00:00Z'}]));
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  await page.getByRole('button',{name:'添加',exact:true}).click();
  await page.locator('#referenceForm [name="title"]').fill('Third');
  await page.locator('#referenceForm [name="summary"]').fill('C');
  await page.locator('#referenceForm').getByRole('button',{name:'保存'}).click();
  expect(await page.evaluate(()=>window.getReferencesForBackup().find(item=>item.title==='Third').referenceNumber)).toBe('REF-0003');
});

test('iPhone reference row swipes to edit and four-digit delete',async({page})=>{
  await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('phd-reference-library',JSON.stringify([{id:'ref-swipe',title:'Swipe reference',authors:'Author',year:'2026',summary:'Summary'}]))});
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  const card=page.locator('.reference-card');
  const box=await card.boundingBox();
  await page.mouse.move(box.x+box.width-20,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width-210,box.y+box.height/2,{steps:6});
  await page.mouse.up();
  await expect(page.locator('.reference-swipe')).toHaveClass(/swiped/);
  await page.locator('.reference-delete').click();
  await expect(page.locator('.delete-code-dialog')).toBeVisible();
  const code=await page.locator('.delete-code-value').textContent();
  await page.locator('.delete-code-input').fill(code);
  await page.getByRole('button',{name:'确认删除'}).click();
  await expect(page.locator('.reference-card')).toHaveCount(0);
  await expect(page.evaluate(()=>JSON.parse(localStorage.getItem('phd-cloud-deletions')||'[]').some(item=>item.kind==='reference'&&item.id==='ref-swipe'))).resolves.toBe(true);
});

test('desktop reference row uses a right-click menu',async({page})=>{
  await page.addInitScript(()=>{localStorage.clear();localStorage.setItem('phd-reference-library',JSON.stringify([{id:'ref-menu',title:'Desktop reference',authors:'Author',year:'2026',summary:'Summary'}]))});
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.evaluate(()=>{window.phdDesktop={}});
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  await page.locator('.reference-card').click({button:'right'});
  await expect(page.locator('#desktopNoteMenu')).toBeVisible();
  await expect(page.locator('#desktopNoteMenu')).toContainText('编辑');
  await expect(page.locator('#desktopNoteMenu')).toContainText('删除');
});

test('existing reference edits autosave after a pause and flush when closed',async({page})=>{
  await page.addInitScript(()=>{
    window.phdDesktop={};
    localStorage.clear();
    localStorage.setItem('phd-reference-library',JSON.stringify([{
      id:'ref-autosave',referenceNumber:'REF-0001',title:'Autosave reference',authors:'Old author',summary:'Original summary',methods:'Old method',createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'
    }]));
  });
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  await page.locator('.reference-card').click({button:'right'});
  await page.locator('#desktopNoteMenu [data-action="edit"]').click();
  await expect(page.locator('.reference-autosave-status')).toContainText('自动保存');
  await expect(page.locator('#cancelReference')).toHaveText('关闭');

  await page.locator('#referenceForm [name="authors"]').fill('New author');
  await expect(page.locator('.reference-autosave-status')).toContainText('已自动保存',{timeout:2500});
  expect(await page.evaluate(()=>window.phdDataStore.get('phd-reference-library',[])[0].authors)).toBe('New author');

  await page.locator('#referenceForm [name="methods"]').fill('Saved immediately on close');
  await page.locator('#closeReferenceEditor').click();
  await expect(page.locator('#referenceEditorModal')).toHaveClass(/hidden/);
  expect(await page.evaluate(()=>window.phdDataStore.get('phd-reference-library',[])[0].methods)).toBe('Saved immediately on close');

  await page.locator('.reference-card').click({button:'right'});
  await page.locator('#desktopNoteMenu [data-action="edit"]').click();
  await expect(page.locator('#referenceForm [name="authors"]')).toHaveValue('New author');
  await expect(page.locator('#referenceForm [name="methods"]')).toHaveValue('Saved immediately on close');
});

test('new references still require the Save button',async({page})=>{
  await page.addInitScript(()=>localStorage.clear());
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  await page.getByRole('button',{name:'添加',exact:true}).click();
  await expect(page.locator('.reference-autosave-status')).toContainText('点击“保存”');
  await page.locator('#referenceForm [name="title"]').fill('New manual reference');
  await page.locator('#referenceForm [name="summary"]').fill('A complete summary');
  await page.waitForTimeout(900);
  expect(await page.evaluate(()=>window.phdDataStore.get('phd-reference-library',[]).length)).toBe(0);
  await page.locator('#referenceForm').getByRole('button',{name:'保存'}).click();
  expect(await page.evaluate(()=>window.phdDataStore.get('phd-reference-library',[]).length)).toBe(1);
});

test('English reference titles can show a Chinese translated title while Chinese titles do not',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.clear();
    localStorage.setItem('phd-reference-library',JSON.stringify([
      {id:'ref-english',referenceNumber:'REF-0001',title:'Site response in complex basins',translatedTitle:'复杂盆地中的场地反应',summary:'English paper'},
      {id:'ref-chinese',referenceNumber:'REF-0002',title:'复杂场地地震反应研究',translatedTitle:'不应显示的译名',summary:'Chinese paper'}
    ]));
  });
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  await expect(page.locator('.reference-card-translated-title')).toHaveCount(1);
  await expect(page.locator('.reference-card-translated-title')).toHaveText('复杂盆地中的场地反应');
  await expect(page.locator('#records')).not.toContainText('不应显示的译名');
  await page.locator('.reference-swipe[data-reference-id="ref-english"] .reference-card').click();
  await expect(page.locator('.reference-detail-translated-title')).toHaveText('复杂盆地中的场地反应');
  await page.locator('#close').click();
  await page.getByRole('button',{name:'添加',exact:true}).click();
  await expect(page.locator('.reference-translated-title-field')).toHaveClass(/hidden/);
  await page.locator('#referenceForm [name="title"]').fill('An English paper title');
  await expect(page.locator('.reference-translated-title-field')).not.toHaveClass(/hidden/);
  await page.locator('#referenceForm [name="title"]').fill('一篇中文论文题目');
  await expect(page.locator('.reference-translated-title-field')).toHaveClass(/hidden/);
  const rows=await page.evaluate(()=>window.referenceExportRows());
  expect(rows.find(item=>item['论文题目']==='Site response in complex basins')['中文译名']).toBe('复杂盆地中的场地反应');
  expect(rows.find(item=>item['论文题目']==='复杂场地地震反应研究')['中文译名']).toBe('');
});

test('desktop reference library can scroll the final entry above the fixed navigation',async({page})=>{
  await page.setViewportSize({width:430,height:720});
  await page.addInitScript(()=>{
    window.phdDesktop={};
    localStorage.clear();
    localStorage.setItem('phd-reference-library',JSON.stringify(Array.from({length:36},(_,index)=>({
      id:`ref-${index+1}`,
      title:`Reference ${String(index+1).padStart(2,'0')}`,
      authors:'Author',
      year:'2026',
      summary:'A long enough summary to make every reference card occupy several lines in the desktop list.',
      createdAt:new Date(Date.UTC(2026,0,index+1)).toISOString(),
      updatedAt:new Date(Date.UTC(2026,0,index+1)).toISOString()
    }))));
  });
  await page.goto(`file:///${path.resolve(__dirname,'..','index.html').replaceAll('\\','/')}`);
  await page.evaluate(()=>document.documentElement.classList.add('desktop-app'));
  await page.getByRole('button',{name:'档案'}).click();
  await page.getByRole('button',{name:'参考文献'}).click();
  await expect(page.locator('.reference-card')).toHaveCount(36);
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  await page.waitForTimeout(50);
  const result=await page.evaluate(()=>{
    const last=document.querySelector('.reference-swipe:last-child'),nav=document.querySelector('nav'),root=document.documentElement;
    return {
      reachedBottom:Math.abs(scrollY-(root.scrollHeight-innerHeight))<=1,
      lastBottom:last.getBoundingClientRect().bottom,
      navTop:nav.getBoundingClientRect().top
    };
  });
  expect(result.reachedBottom).toBe(true);
  expect(result.lastBottom).toBeLessThanOrEqual(result.navTop);
});
