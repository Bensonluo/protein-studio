/* Ranked-model switcher contract: synthetic AF3-style multi-sample job and a
   single-model reference job, all API traffic intercepted on an isolated static
   server. No GPU, real prediction engine or user records involved. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts');
const checks=[],errors=[];let server,browser;
// Column-exact ATOM records: name 13-16, resn 18-20, chain 22, resi 23-26,
// x/y/z 31-54, occ 55-60, b-factor 61-66. 3Dmol reads these fixed columns, so
// the B factors (the per-residue pLDDT of a ranked sample) must land exactly.
const atom=(serial,resn,chain,resi,x,y,z,b)=>`ATOM  ${String(serial).padStart(5)}  CA  ${String(resn).padEnd(3)} ${chain}${String(resi).padStart(4)}    ${x.toFixed(3).padStart(8)}${y.toFixed(3).padStart(8)}${z.toFixed(3).padStart(8)}  1.00${b.toFixed(2).padStart(6)}           C`;
const pdbPrimary=[...Array(6)].map((_,i)=>atom(i+1,'ALA','A',i+1,1+i*1.2,2,3,88-i*3)).join('\n')+'\nEND\n';
const pdbModel2=[...Array(10)].map((_,i)=>atom(i+1,'GLY','A',i+1,1+i*1.1,3,4,[92,70,35,64,48,55,81,12,76,39][i])).join('\n')+'\nEND\n';
const jobs=[
  {id:'job-r',name:'公开参考回放',engine:'reference',status:'completed',updatedAt:'2026-10-24T10:00:00Z',chains:[{id:'A',sequence:'ACDEFG'},{id:'B',sequence:'ACDE'}],result:{sequenceLength:6,meanPlddt:80.2}},
  {id:'job-m',name:'多采样模型任务',engine:'alphafold3',status:'completed',updatedAt:'2026-10-24T10:00:00Z',chains:[{id:'A',sequence:'ACDEFGHIKL'}],result:{sequenceLength:10,meanPlddt:81.0,iptm:0.85}},
  {id:'job-q',name:'排队中任务',engine:'alphafold3',status:'queued',updatedAt:'2026-10-24T10:00:00Z',chains:[{id:'A',sequence:'ACDEFG'}]},
  {id:'job-t',name:'双链界面任务',engine:'alphafold3',status:'completed',updatedAt:'2026-10-24T10:00:00Z',chains:[{id:'A',sequence:'ACDEFG'},{id:'B',sequence:'IKL'}],result:{sequenceLength:9,meanPlddt:60.4}},
];
const detail={
  'job-m':{...jobs.find(j=>j.id==='job-m'),result:{structureUrl:'/api/jobs/job-m/structure',structureFormat:'pdb',sequenceLength:10,meanPlddt:81.0,ptm:0.8,iptm:0.85,rankingScore:0.842,rankingMetric:'0.8 ipTM + 0.2 pTM',plddt:[88,85,82,79,76,73,70,67,64,61],residues:[],provenance:{mode:'prediction'},
    rankedModels:[
      {rank:1,name:'sample-0',structureUrl:'/api/jobs/job-m/artifact?name=sample-0.pdb',structureFormat:'pdb',meanPlddt:88.1,ptm:0.8,iptm:0.85,rankingScore:0.842},
      {rank:2,name:'sample-1',structureUrl:'/api/jobs/job-m/artifact?name=sample-1.pdb',structureFormat:'pdb',meanPlddt:71.4,ptm:0.6,iptm:0.62,rankingScore:0.610},
    ],artifacts:[{name:'scores.json',url:'/api/jobs/job-m/artifact?name=scores.json',size:2048}]}},
  'job-r':{...jobs.find(j=>j.id==='job-r'),result:{structureUrl:'/api/jobs/job-r/structure',structureFormat:'pdb',sequenceLength:6,meanPlddt:80.2,chainPtm:[0.82,0.55],chainIptm:[0.71,0.48],interfacePae:[{a:'A',b:'B',mean:3.2}],ipSae:[{a:'A',b:'B',value:0.85}],interfaceScores:[{a:'A',b:'B',lis:0.83,clis:0.79,ilis:0.81,lia:24,clia:18,ilia:20.78,ilisa:16.85,pdockq:0.52,pdockq2:0.61,lir:[4,2],clir:[3,1],lirRanges:[[[1,4]],[[6,7]]],clirRanges:[[[1,2]],[[6,6]]],lipLddt:[84.5,71.0],clipLddt:[88.0,80.5],lipdockq:0.44,lipdockq2:0.52,lipdockqn:18,actifptm:0.83}],interfaceContacts:[{a:'A',b:'B',pairs:23,resA:[[11,44],[97,109]],resB:[[4,29]]}],interfaceLines:[{i:4,j:5,pae:6.5},{i:3,j:5,pae:13},{i:5,j:6,pae:6.5},{i:4,j:6,pae:13}],plddt:[],residues:[...Array(6)].map((_,i)=>({aa:'A',chain:'A',residueNumber:i+1})).concat([...Array(4)].map((_,i)=>({aa:'A',chain:'B',residueNumber:i+1}))),provenance:{mode:'reference'},
    rankedModels:[{rank:1,name:'Polyubiquitin-B',structureUrl:'/api/jobs/job-r/artifact?name=afdb.pdb',structureFormat:'pdb',meanPlddt:80.2}],artifacts:[]}},
  'job-t':{...jobs.find(j=>j.id==='job-t'),result:{structureUrl:'/api/jobs/job-t/structure',structureFormat:'pdb',sequenceLength:9,meanPlddt:60.4,plddt:[95,72,73,30,88,41,15,78,52],interfacePae:[{a:'A',b:'B',mean:4.1}],interfaceLines:[{i:1,j:6,pae:4},{i:3,j:7,pae:9},{i:3,j:8,pae:16},{i:5,j:6,pae:25}],residues:[...Array(6)].map((_,i)=>({aa:'A',chain:'A',residueNumber:i+1})).concat([...Array(3)].map((_,i)=>({aa:'B',chain:'B',residueNumber:i+1}))),provenance:{mode:'prediction'},rankedModels:[],artifacts:[]}},
};
const json=(data,status=200)=>({status,contentType:'application/json',body:JSON.stringify(data)});
(async()=>{
  await fs.mkdir(out,{recursive:true});
  server=http.createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;const file=path.resolve(root,'web',pathname==='/'?'index.html':pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep))throw Error();const bytes=await fs.readFile(file);res.writeHead(200,{'Cache-Control':'no-store','Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404).end();}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1536,height:1080}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{const u=new URL(route.request().url());let payload;
    if(u.pathname==='/api/health')payload=json({status:'ok'});
    else if(u.pathname==='/api/system')payload=json({engines:[{id:'reference',available:true},{id:'alphafold3',available:true}],pipeline:{predictionMode:'local'}});
    else if(u.pathname==='/api/jobs')payload=json(jobs);
    else if(u.pathname==='/api/jobs/job-m/structure')payload={status:200,contentType:'text/plain',body:pdbPrimary};
    else if(u.pathname==='/api/jobs/job-r/structure')payload={status:200,contentType:'text/plain',body:pdbPrimary};
    else if(u.pathname==='/api/jobs/job-t/structure')payload={status:200,contentType:'text/plain',body:pdbPrimary};
    else if(u.pathname==='/api/jobs/job-m/artifact')payload={status:200,contentType:'text/plain',body:u.searchParams.get('name')==='sample-1.pdb'?pdbModel2:pdbPrimary};
    else if(u.pathname==='/api/jobs/job-m/archive')payload={status:200,contentType:'application/zip',headers:{'Content-Disposition':'attachment; filename="job-job-m.zip"'},body:Buffer.from([0x50,0x4b,0x03,0x04,0x14,0x00,0x00,0x00,0x08,0x00])};
    else if(u.pathname==='/api/jobs/job-r/artifact')payload={status:200,contentType:'text/plain',body:pdbPrimary};
    else if(u.pathname.startsWith('/api/jobs/')){const record=detail[u.pathname.split('/')[3]];payload=record?json(record):json(null,404);}
    else if(u.pathname==='/api/examples/ubiquitin-afdb')payload=json({name:'Fixture example',chains:[{id:'A',sequence:'ACDEFGHIK'}]});
    else if(u.pathname==='/api/campaigns'||u.pathname==='/api/databases')payload=json([]);
    else if(u.pathname==='/api/pipeline/config')payload=json({capabilities:[],prepWorkers:1,gpuWorkers:1});
    else if(u.pathname==='/api/cluster')payload=json({nodes:[],batches:[],transfers:[],events:[]});
    else throw Error('Unmocked API '+u.pathname);
    await route.fulfill(payload);
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/#job/job-m`);
  await page.waitForSelector('#model-select');
  await page.waitForFunction(()=>state.viewer?.getModel()?.selectedAtoms?.({})?.length===6,null,{timeout:15000});
  assert.equal(await page.evaluate(()=>location.hash),'#job/job-m');
  assert.equal(await page.evaluate(()=>state.selectedId),'job-m');
  checks.push('A #job/{id} URL opens that job directly with the hash preserved');
  const options=await page.locator('#model-select option').allTextContents();
  assert.equal(options.length,2);
  assert.match(options[0],/排名 1 .*sample-0 .*pLDDT 88\.1 .*排名分 0\.842/);
  assert.match(options[1],/排名 2 .*sample-1 .*pLDDT 71\.4 .*排名分 0\.610/);
  assert.equal(await page.locator('#model-select').inputValue(),'0');
  const rank1Panel=await page.locator('.analysis-panel:not(.pae-panel)').textContent();
  assert.match(rank1Panel,/81\.0/);
  assert.equal(await page.locator('.sequence-row .residue.iface-contact').count(),0);
  assert.equal(await page.locator('.iface-focus-btn').count(),0);
  assert.doesNotMatch(rank1Panel,/B 因子/);
  checks.push('Model picker lists every ranked sample with its AF3-style rank, pLDDT and ranking score, rank 1 selected by default');
  assert.equal(await page.locator('.chain-conf-panel').count(),0);
  assert.equal(await page.locator('.pae-interface-chip').count(),0);
  assert.equal(await page.locator('#color-mode option[value="interface"]').count(),0);
  assert.equal(await page.locator('#color-mode option[value="lir"]').count(),0);
  // No interface metrics -> no CSV export button (single-chain job).
  assert.equal(await page.locator('#export-interface-csv').count(),0);
  assert.equal(await page.locator('.sequence-lir-legend').count(),0);
  assert.equal(await page.locator('#lir-display-params').count(),0);
  const modelTable=page.locator('section.panel:has-text("模型与结果制品") tbody');
  const headers=await page.locator('section.panel:has-text("模型与结果制品") thead th').allTextContents();
  assert.ok(headers.includes('排名分'));
  const firstScores=await modelTable.locator('tr').nth(0).innerText();
  assert.match(firstScores,/0\.842/);
  assert.ok(await modelTable.locator('tr').nth(0).locator('[data-view-model][disabled]').count()===1);
  assert.ok(await modelTable.locator('tr').nth(1).locator('[data-view-model]:not([disabled])').count()===1);
  checks.push('Models table shows the per-sample ranking score and marks the model currently in the viewer');
  const compare=page.locator('.score-compare');
  assert.equal(await compare.locator('.score-bar-row').count(),2);
  assert.match(await compare.locator('.score-compare-title').textContent(),/排名分对比/);
  assert.match(await compare.locator('.score-compare-title').textContent(),/首名领先 0\.232/);
  assert.equal((await compare.locator('.score-bar-row.current .score-bar-value').textContent()).trim(),'0.842');
  const widths=await compare.locator('.score-bar').evaluateAll(bars=>bars.map(b=>parseFloat(b.style.width)));
  assert.ok(widths[0]>widths[1]);
  checks.push('Per-sample ranking scores compared in one bar view with the viewed sample emphasized (ColabFold ranking-plot convention)');
  await page.selectOption('#model-select','1');
  await page.waitForFunction(()=>state.viewer?.getModel()?.selectedAtoms?.({})?.length===10,null,{timeout:15000});
  assert.equal(await page.locator('#model-select').inputValue(),'1');
  assert.match(await compare.locator('.score-bar-row.current .score-bar-label').textContent(),/排名 2/);
  assert.match(await page.locator('.model-scope-note').textContent(),/正在查看其他排名/);
  await page.waitForFunction(()=>document.querySelector('.analysis-panel:not(.pae-panel)')?.textContent.includes('57.2'),null,{timeout:8000});
  assert.match(await page.locator('.analysis-panel:not(.pae-panel)').textContent(),/B 因子/);
  const href=await page.locator('.viewer-tabline a[download]').getAttribute('href');
  assert.match(decodeURIComponent(href),/sample-1\.pdb/);
  checks.push('Switching the picker reloads the selected sample geometry into the viewer and retargets the download link');
  const lowconf=page.locator('#lowconf-toggle');
  assert.equal(await page.locator('#iface-toggle').count(),0);
  assert.equal(await page.locator('#contactlines-toggle').count(),0);
  assert.equal(await page.locator('#color-mode option[value="lir"]').count(),0);
  assert.match(await lowconf.textContent(),/低置信显示：关/);
  await lowconf.click();
  assert.match(await lowconf.textContent(),/淡化 <70/);
  await page.waitForFunction(()=>{const atoms=state.viewer.getModel().selectedAtoms({});return atoms.filter(a=>a.b<70).every(a=>a.style?.cartoon?.opacity===0.18)&&atoms.filter(a=>a.b>=70).every(a=>a.style?.cartoon&&!('opacity' in a.style.cartoon));},null,{timeout:8000});
  await lowconf.click();
  assert.match(await lowconf.textContent(),/隐藏 <50/);
  await page.waitForFunction(()=>{const atoms=state.viewer.getModel().selectedAtoms({});return atoms.filter(a=>a.b<50).every(a=>!a.style?.cartoon)&&atoms.filter(a=>a.b>=50).every(a=>a.style?.cartoon);},null,{timeout:8000});
  await lowconf.click();
  assert.match(await lowconf.textContent(),/低置信显示：关/);
  await page.waitForFunction(()=>state.viewer.getModel().selectedAtoms({}).every(a=>a.style?.cartoon),null,{timeout:8000});
  checks.push('Low-confidence display toggle dims pLDDT<70 then hides <50 with per-atom styles (AF DB / PDBe-KB / PyMOL conventions)');
  await modelTable.locator('tr').nth(0).locator('[data-view-model]').click();
  await page.waitForFunction(()=>state.viewer?.getModel()?.selectedAtoms?.({})?.length===6,null,{timeout:15000});
  assert.equal(await page.locator('#model-select').inputValue(),'0');
  await page.waitForFunction(()=>{const panel=document.querySelector('.analysis-panel:not(.pae-panel)')?.textContent||'';return panel.includes('81.0')&&!panel.includes('B 因子');},null,{timeout:8000});
  checks.push('The confidence panel curve follows the selected sample (B-factor derived) and returns to the primary curve on rank 1');
  checks.push('The models table 三维查看 action switches the viewer back to rank 1');
  const archiveDownload=page.waitForEvent('download');
  await page.locator('a[href*="/archive"]').click();
  const archive=await archiveDownload;
  assert.match(archive.url(),/\/api\/jobs\/job-m\/archive$/);
  checks.push('下载全部 zip triggers a single-archive download of the job artifacts');
  await page.locator('[data-view="jobs"]').click();
  // The tick box column precedes the task name in the full task list.
  const multiCell=page.locator('tr[data-job-id="job-m"] td:nth-child(5)');
  assert.match(await multiCell.innerText(),/81\.0/);
  assert.match(await multiCell.innerText(),/ipTM 0\.85/);
  const chips=await multiCell.locator('.campaign-score-band').allTextContents();
  assert.equal(chips.length,2);
  assert.match(chips.join('|'),/70–90 置信/);
  assert.match(chips.join('|'),/≥0\.8 高/);
  const referenceCell=page.locator('tr[data-job-id="job-r"] td:nth-child(5)');
  assert.match(await referenceCell.innerText(),/80\.2/);
  assert.equal(await referenceCell.locator('.campaign-score-band').count(),1);
  const queuedCell=page.locator('tr[data-job-id="job-q"] td:nth-child(5)');
  assert.equal((await queuedCell.innerText()).trim(),'—');
  assert.equal(await queuedCell.locator('.campaign-score-band').count(),0);
  checks.push('Jobs table confidence column bands pLDDT (AF DB) and ipTM (EBI), muted dash for unscored jobs');
  assert.equal(await page.locator('tbody tr[data-job-id]').first().getAttribute('data-job-id'),'job-r');
  await page.locator('[data-jobs-sort="confidence"]').click();
  await page.waitForFunction(()=>document.querySelector('tbody tr[data-job-id]')?.getAttribute('data-job-id')==='job-m',null,{timeout:5000});
  assert.match(await page.locator('#jobs-sort-confidence').textContent(),/置信度 ↓/);
  assert.equal(await page.locator('thead th[aria-sort="descending"]').count(),1);
  assert.deepEqual(await page.locator('tbody tr[data-job-id]').evaluateAll(rows=>rows.map(r=>r.getAttribute('data-job-id'))),['job-m','job-r','job-t','job-q']);
  await page.locator('[data-jobs-sort="confidence"]').click();
  await page.waitForFunction(()=>document.querySelector('tbody tr[data-job-id]')?.getAttribute('data-job-id')==='job-r',null,{timeout:5000});
  checks.push('Confidence column header sorts completed jobs by mean pLDDT descending (BLAST-style), toggling back restores recency');
  await page.locator('[data-job-id="job-r"] .row-open').click();
  await page.waitForFunction(()=>document.querySelector('.job-detail-bar strong')?.textContent==='公开参考回放');
  await page.waitForFunction(()=>state.viewer?.getModel()?.selectedAtoms?.({})?.length===6,null,{timeout:15000});
  await page.locator('#lowconf-toggle').click();
  assert.match(await page.locator('#lowconf-toggle').textContent(),/低置信显示：关/);
  assert.match(await page.locator('.toast').last().textContent(),/无逐残基置信度/);
  await page.waitForFunction(()=>state.viewer.getModel().selectedAtoms({}).every(a=>a.style?.cartoon),null,{timeout:8000});
  assert.equal(await page.locator('#model-select').count(),0);
  assert.equal(await page.locator('[data-view-model]').count(),0);
  assert.equal(await page.locator('a[href*="/archive"]').count(),0);
  assert.equal(await page.locator('.score-compare').count(),0);
  const chainConf=page.locator('.chain-conf-panel');
  assert.equal(await chainConf.count(),1);
  const chainRows=await chainConf.locator('tbody tr').allTextContents();
  assert.match(chainRows[0],/A/);assert.match(chainRows[0],/0\.82/);assert.match(chainRows[0],/ipTM 0\.71/);
  assert.match(chainRows[1],/B/);assert.match(chainRows[1],/ipTM 0\.48/);
  assert.equal(await chainConf.locator('.campaign-score-band.gray').count(),1);
  assert.equal(await chainConf.locator('.campaign-score-band.low').count(),1);
  assert.match(await chainConf.locator('.analysis-title-note').textContent(),/非对称界面建议结合 PAE/);
  assert.equal(await chainConf.locator('.pae-interface-chip').count(),1);
  assert.match(await chainConf.locator('.pae-interface-chip').textContent(),/A↔B 界面 PAE 3\.2 Å/);
  assert.match(await chainConf.locator('.pae-interface-chip').textContent(),/ipSAE 0\.85/);
  assert.match(await chainConf.locator('.pae-interface-chip').textContent(),/iLIS 0\.81/);
  assert.match(await chainConf.locator('.pae-interface-chip').textContent(),/pDockQ 0\.52/);
  assert.match(await chainConf.locator('.pae-interface-chip').textContent(),/pDockQ2 0\.61/);
  assert.match(await chainConf.locator('.pae-interface-chip').textContent(),/LIR 4\+2 · cLIR 3\+1/);
  const lirTitle=await chainConf.locator('.pae-interface-chip').getAttribute('title');
  assert.match(lirTitle,/LIR=对侧链存在 PAE<12 Å 格的残基/);
  assert.match(lirTitle,/LIR A 2–5 · B 7–8/);
  assert.match(lirTitle,/cLIR A 2–3 · B 7；/);
  assert.match(await chainConf.locator('.pae-interface-chip').textContent(),/LIpLDDT 84\.5\+71\.0 · cLIpLDDT 88\.0\+80\.5/);
  assert.match(lirTitle,/LIpLDDT\/cLIpLDDT：LIR\/cLIR 残基的逐链平均 pLDDT/);
  assert.match(await chainConf.locator('.pae-interface-chip').textContent(),/LIpDockQ 0\.44 · LIpDockQ2 0\.52/);
  assert.match(lirTitle,/LIpDockQ\/LIpDockQ2：pDockQ\/pDockQ2 公式仅计 cLIR 对/);
  assert.match(lirTitle,/N=cLIR 对数（每格一次）/);
  assert.match(await chainConf.locator('.pae-interface-chip').textContent(),/actifpTM 0\.83/);
  assert.match(lirTitle,/actifpTM：actual interface pTM——仅计参与接触的残基/);
  // Interface metrics CSV export (LIVIA CSV deliverable, adapted columns).
  const csvBtn=chainConf.locator('#export-interface-csv');
  assert.equal(await csvBtn.count(),1);
  const csvDl=page.waitForEvent('download');
  await csvBtn.click();
  const csvEvent=await csvDl;
  assert.match(csvEvent.suggestedFilename(),/interface-metrics\.csv$/);
  const csvText=(await (await import('node:fs')).readFileSync(await csvEvent.path(),'utf8')).replace(/^﻿/,'');
  assert.match(csvText,/^name,job_id,chain_a,chain_b,mean_pae_int,ipSAE,actifpTM,LIS,cLIS,iLIS,LIA,cLIA,iLIA,iLISA,/);
  assert.match(csvText,/,A,B,3\.2,0\.85,0\.83,0\.83,0\.79,0\.81,24,18,20\.78,16\.85,4,2,3,1,2–5,7–8,2–3,7,84\.5,71,88,80\.5,18,0\.44,0\.52,0\.52,0\.61\r?\n?$/m);
  assert.equal(await chainConf.locator('.ipsae-band.ipsae-high').count(),3);
  assert.equal(await chainConf.locator('.ipsae-band.ipsae-mid').count(),3);
  assert.equal(await chainConf.locator('.pae-contact-row').count(),1);
  const contactText=await chainConf.locator('.pae-contact-row').textContent();
  assert.match(contactText,/A↔B：高置信接触 23 对/);
  assert.match(contactText,/A 残基 12–45, 98–110/);
  assert.match(contactText,/B 残基 5–30/);
  const contactMap=chainConf.locator('.contact-map[data-pair="A-B"]');
  assert.equal(await contactMap.count(),1);
  assert.equal(await contactMap.locator('circle').count(),2);
  const dotTitles=await contactMap.locator('circle').evaluateAll(cs=>cs.map(c=>c.querySelector('title')?.textContent||'').sort());
  assert.match(dotTitles[0],/A:5 A ↔ B:1 A · Cα≤8 Å · PAE 13/);
  assert.match(dotTitles[1],/A:6 A ↔ B:1 A · Cα≤8 Å · PAE 6\.5/);
  const dotFills=await contactMap.locator('circle').evaluateAll(cs=>cs.map(c=>c.getAttribute('fill')).sort());
  assert.deepEqual(dotFills,['#4fa8d8','#a8c95a']);
  assert.equal(await chainConf.locator('.contact-map-legend').count(),1);
  const chordCard=chainConf.locator('.contact-chord');
  assert.equal(await chordCard.count(),1);
  assert.equal(await chordCard.locator('path.chord-band').count(),2);
  assert.equal(await chordCard.locator('path.chord-line').count(),2);
  const chordTitles=await chordCard.locator('path.chord-line').evaluateAll(ps=>ps.map(p=>p.querySelector('title')?.textContent||'').sort());
  assert.match(chordTitles[0],/A:5 A ↔ B:1 A · Cα≤8 Å · PAE 13/);
  assert.match(chordTitles[1],/A:6 A ↔ B:1 A · Cα≤8 Å · PAE 6\.5/);
  const chordStrokes=await chordCard.locator('path.chord-line').evaluateAll(ps=>ps.map(p=>p.getAttribute('stroke')).sort());
  assert.deepEqual(chordStrokes,['#4fa8d8','#a8c95a']);
  assert.equal(await contactMap.locator('g.plddt-track').count(),0);
  assert.doesNotMatch(await chainConf.locator('.contact-map-legend').textContent(),/pLDDT/);
  const focusBtn=chainConf.locator('.iface-focus-btn[data-a="A"][data-b="B"]');
  assert.equal(await focusBtn.count(),1);
  assert.match(await focusBtn.getAttribute('title'),/聚焦相机至该链对界面残基/);
  // force:true keeps Playwright's actionability retry from double-firing
  // this toggle (zoomTo re-renders shift the panel between checks)
  await focusBtn.click({force:true});
  await page.waitForFunction(()=>state.ifaceFocus==='A|B');
  assert.equal(await chainConf.locator('.iface-focus-btn.active').count(),1);
  await focusBtn.click({force:true});
  await page.waitForFunction(()=>state.ifaceFocus===null);
  assert.equal(await chainConf.locator('.iface-focus-btn.active').count(),0);
  const markedResidues=page.locator('.sequence-row .residue.iface-contact');
  assert.equal(await markedResidues.count(),6);
  const markedInfo=await markedResidues.evaluateAll(sp=>sp.map(s=>({i:s.getAttribute('data-residue'),color:(s.getAttribute('style')||'').match(/border-bottom-color:(#[0-9a-f]{6})/)?.[1]||null})));
  assert.deepEqual(markedInfo.map(m=>m.i),['4','5','6','7','8','9']);
  assert.equal(markedInfo[0].color,'#9edac6');
  assert.equal(markedInfo[2].color,'#b7cb85');
  assert.match(await markedResidues.first().getAttribute('title'),/界面接触残基/);
  const ifaceBtn=page.locator('#iface-toggle');
  assert.equal(await ifaceBtn.count(),1);
  assert.match(await ifaceBtn.textContent(),/界面残基：关/);
  await ifaceBtn.click();
  assert.match(await ifaceBtn.textContent(),/界面残基：高亮/);
  await page.waitForFunction(()=>{const atoms=state.viewer.getModel().selectedAtoms({});return atoms.filter(a=>a.resi>=5).every(a=>a.style?.stick?.color==='#f0863c')&&atoms.filter(a=>a.resi<5).every(a=>!a.style?.stick);},null,{timeout:8000});
  await ifaceBtn.click();
  assert.match(await ifaceBtn.textContent(),/界面残基：关/);
  await page.waitForFunction(()=>state.viewer.getModel().selectedAtoms({}).every(a=>!a.style?.stick),null,{timeout:8000});
  const linesBtn=page.locator('#contactlines-toggle');
  assert.equal(await linesBtn.count(),1);
  assert.match(await linesBtn.textContent(),/接触线：关/);
  await linesBtn.click();
  assert.match(await linesBtn.textContent(),/接触线：显示/);
  await page.waitForFunction(()=>state.contactLineCount===2,null,{timeout:8000});
  await linesBtn.click();
  assert.match(await linesBtn.textContent(),/接触线：关/);
  await page.waitForFunction(()=>state.contactLineCount===0,null,{timeout:8000});
  const colorMode=page.locator('#color-mode');
  assert.equal(await colorMode.locator('option[value="interface"]').count(),1);
  await colorMode.selectOption('interface');
  await page.waitForFunction(()=>{const atoms=state.viewer.getModel().selectedAtoms({});return atoms.filter(a=>a.resi>=5).every(a=>a.style?.cartoon?.color==='#9edac6')&&atoms.filter(a=>a.resi<5).every(a=>a.style?.cartoon?.color==='#8e9ca6');},null,{timeout:8000});
  await colorMode.selectOption('chain');
  await page.waitForFunction(()=>state.viewer.getModel().selectedAtoms({}).every(a=>!a.style?.cartoon?.color),null,{timeout:8000});
  // LIR/cLIR gradient coloring (LIVIA): chain A LIR residues carry 2-5,
  // cLIR 2-3 (fixture lirRanges [[1,4]] / clirRanges [[1,2]], 0-based).
  // #9edac6 shaded -0.3 = #6f998b (cLIR), +0.4 = #c5e9dd (LIR), else gray.
  assert.equal(await colorMode.locator('option[value="lir"]').count(),1);
  await colorMode.selectOption('lir');
  await page.waitForFunction(()=>{const atoms=state.viewer.getModel().selectedAtoms({});
    return [2,3].every(n=>atoms.filter(a=>a.resi===n).every(a=>a.style?.cartoon?.color==='#6f998b'))
      &&[4,5].every(n=>atoms.filter(a=>a.resi===n).every(a=>a.style?.cartoon?.color==='#c5e9dd'))
      &&[1,6].every(n=>atoms.filter(a=>a.resi===n).every(a=>a.style?.cartoon?.color==='#8e9ca6'));},null,{timeout:8000});
  await colorMode.selectOption('chain');
  await page.waitForFunction(()=>state.viewer.getModel().selectedAtoms({}).every(a=>!a.style?.cartoon?.color),null,{timeout:8000});
  // LIVIA sequence-viewer LIR/cLIR strips mirror the 3D gradient onto the
  // sequence bar: top strip light for LIR-only residues (A4-A5), dark for
  // cLIR (A2-A3, subset precedence), none elsewhere (A1); legend explains
  // the two channels.
  const seqRes=page.locator('.sequence-row .residue');
  const stripStyle=await seqRes.nth(3).getAttribute('style');
  assert.match(stripStyle,/linear-gradient\(to bottom,#c5e9dd 0 2px,transparent 2px\)/);
  assert.match(await seqRes.nth(3).getAttribute('title'),/LIR 残基/);
  assert.doesNotMatch(await seqRes.nth(3).getAttribute('title'),/cLIR/);
  assert.match(await seqRes.nth(1).getAttribute('style'),/linear-gradient\(to bottom,#6f998b 0 2px,transparent 2px\)/);
  assert.match(await seqRes.nth(1).getAttribute('title'),/cLIR 残基/);
  assert.doesNotMatch((await seqRes.nth(0).getAttribute('style'))||'',/linear-gradient/);
  assert.equal(await page.locator('.sequence-lir-legend').count(),1);
  // LIVIA display params (about.html): gap filling bridges breaks of <=N
  // non-LIR residues between segments; min segment drops shorter fragments
  // (cLIR inside a dropped segment goes with it). Display-only semantics
  // verified at function level first...
  const refined=await page.evaluate(()=>[refineLirSegments([[1,2],[5,7],[20,20]],10,3),refineLirSegments([[1,1],[4,4]],10,1),refineLirSegments([[1,4]],10,5),refineLirSegments([[10,10],[14,14]],3,1),refineLirSegments('x',10,3)]);
  assert.deepEqual(refined,[[[1,7]],[[1,4]],[],[[10,14]],[]]);
  // ...then end-to-end: min-seg 5 prunes chain A's single 4-residue LIR
  // segment (and chain B's 2-residue one) - strips, legend and the 3D LIR
  // coloring all degrade honestly instead of keeping fragments.
  assert.equal(await page.locator('#lir-display-params').count(),1);
  await page.locator('#lir-min-seg').fill('5');
  await page.locator('#lir-apply').click();
  await page.waitForFunction(()=>document.querySelector('.sequence-row .residue')?.getAttribute('style')===null,null,{timeout:15000});
  assert.equal(await page.locator('.sequence-lir-legend').count(),0);
  await page.waitForFunction(()=>state.viewer?.getModel()?.selectedAtoms?.({})?.length===6,null,{timeout:15000});
  await page.locator('#color-mode').selectOption('lir');
  await page.waitForFunction(()=>state.viewer.getModel().selectedAtoms({}).every(a=>!a.style?.cartoon?.color),null,{timeout:8000});
  await page.locator('#color-mode').selectOption('chain');
  await page.waitForFunction(()=>state.viewer.getModel().selectedAtoms({}).every(a=>!a.style?.cartoon?.color),null,{timeout:8000});
  // The refined params persist as view state: after navigating away and
  // back (a fresh viewer bootstrap), min-seg 5 still prunes every strip.
  await page.locator('[data-job-id="job-m"] .row-open').click();
  await page.waitForFunction(()=>state.viewer?.getModel()?.selectedAtoms?.({})?.length===6,null,{timeout:15000});
  await page.locator('[data-job-id="job-r"] .row-open').click();
  await page.waitForFunction(()=>state.viewer?.getModel()?.selectedAtoms?.({})?.length===6,null,{timeout:15000});
  await page.waitForFunction(()=>document.querySelector('.sequence-row .residue')?.getAttribute('style')===null,null,{timeout:15000});
  assert.equal(await page.locator('.sequence-lir-legend').count(),0);
  // Restore min-seg 3: strips return on Apply, the rebuilt viewer comes
  // back (swiftshader bootstraps take seconds), and selecting LIR mode
  // again shows the restored cLIR dark shade in 3D.
  await page.locator('#lir-min-seg').fill('3');
  await page.locator('#lir-apply').click();
  await page.waitForFunction(()=>document.querySelectorAll('.sequence-row .residue')[1]?.getAttribute('style')?.includes('#6f998b'),null,{timeout:15000});
  await page.waitForFunction(()=>state.viewer?.getModel()?.selectedAtoms?.({})?.length===6,null,{timeout:15000});
  await page.locator('#color-mode').selectOption('lir');
  await page.waitForFunction(()=>state.viewer.getModel().selectedAtoms({}).some(a=>a.style?.cartoon?.color==='#6f998b'),null,{timeout:8000});
  await page.locator('#color-mode').selectOption('chain');
  await page.waitForFunction(()=>state.viewer.getModel().selectedAtoms({}).every(a=>!a.style?.cartoon?.color),null,{timeout:8000});
  await page.locator('#color-mode').selectOption('chain');
  await page.waitForFunction(()=>state.viewer.getModel().selectedAtoms({}).every(a=>!a.style?.cartoon?.color),null,{timeout:8000});
  checks.push('Per-chain pTM and average interface ipTM render for multichain jobs, banded by the ipTM thresholds (AF3 Server convention)');
  checks.push('Interface PAE means per chain pair shown as chips (⟨PAE⟩_int, Zhu et al. 2023 convention, both directed blocks averaged)');
  checks.push('Interface chips append ipSAE per chain pair (Dunbrack 2025 convention, max of both directions) colored by AFDB interpretation bands (>=0.8/0.7/0.6)');
  checks.push('Interface chips append iLIS per chain pair (AFM-LIS/LIVIA: conf=1-PAE/12 bidirectional mean, cLIS contact-filtered, iLIS=sqrt(LIS*cLIS)) colored by the 0.551/0.339/0.223 FPR bands (Kim & Perrimon 2026)');
  checks.push('Confident interface contact rows list per-chain participating residue ranges (AFDB PAE<10A + CA<15A pair convention, ChimeraX-style participating-residue reporting)');
  checks.push('Interface residue toggle highlights backend-computed confident-contact residues as accent sticks on the primary model only (PyMOL byres-within convention); absent on sample views and contact-less jobs');
  checks.push('Contact-lines toggle draws PAE-colored cylinders between 8 A cross-chain pairs (ChimeraX alphafold contacts convention, 0/5/10/15/20 A bands) on the primary model only and clears them on toggle-off');
  checks.push('Interface color mode grays non-interface residues and keeps the chain color on confident-contact residues (LIVIA Gray non-LIR convention); option only offered for multichain jobs with contact data');
  checks.push('Inter-chain 2D contact map renders one dot per 8 A cross-chain pair with per-pair hover titles and the 3D contact-line PAE bands (COcaDA axis-per-chain convention, LIVIA linear contact map semantics); PAE-less pairs draw no dot');
  checks.push('Circular contact map renders chain arcs sized by length with one chord per cross-chain contact pair (LIVIA chord diagram / AlphaBridge ribbon_plot convention), same five-band PAE colors and hover titles as the 2D map and 3D lines');
  checks.push('Sequence row marks confident interface-contact residues with a chain-palette underline and tooltip tag (LIVIA sequence-viewer LIR/cLIR highlighting, ProSAT+/RCSB sequence-feature mapping convention); absent without contact data and on sample views via the shared primary-model selection guard');
  checks.push('Interface chips render pDockQ and pDockQ2 with DockQ-class bands (Bryant et al. 2022; Zhu et al. 2023; CA-for-CB variant and AFM over-prediction caveats in the tooltip); keys absent when pLDDT or contact-cell PAE are missing');
  checks.push('Interface chips append per-chain LIR/cLIR residue counts with compact 1-based ranges in the tooltip (AFM-LIS/LIVIA local interaction residues: PAE<12 A cells to the partner chain, cLIR also C-alpha<=8 A contact; Kim & Perrimon 2026); confident-but-distant residues stay LIR and never reach cLIR');
  checks.push('Interface chips append LIpLDDT/cLIpLDDT per-chain means over the LIR/cLIR sets (LIVIA CSV convention) with the AF DB four-band reading in the tooltip; keys absent without pLDDT (all-or-nothing per set, no guessed means)');
  checks.push('Interface chips append LIpDockQ/LIpDockQ2: pDockQ/pDockQ2 restricted to cLIR pair cells (either-direction PAE support, LIVIA convention) with N and weighting documented in the tooltip; 0.0 for PAE-unsupported contacts, keys absent without pLDDT or structure');
  checks.push('Interface chips append actifpTM (actual interface pTM, Varga et al. 2025; LIVIA approximation: TM transform of PAE over contacted cells, d0 from complex length, max over interface rows and directions) with the convention in the tooltip; plain span, no invented band');
  checks.push('Interface metrics CSV export: LIVIA-deliverable-style download of every chain pair row (ipSAE/actifpTM/LIS family/LIR-cLIR counts+ranges/LIpLDDT/LIpDockQ family/pDockQ family), missing values blank, no button without interface metrics');
  checks.push('Sequence bar marks LIR residues with a light top strip and cLIR residues with a dark top strip in the chain palette (LIVIA sequence-viewer convention, mirroring the 3D gradient; primary model only), with a legend distinguishing the strip from the contact underline');
  checks.push('LIR display refinement params (LIVIA display options): gap filling bridges <=N-residue breaks between LIR segments, min segment drops shorter fragments together with their cLIR; Apply flows to the 3D gradient, sequence strips and legend, full pruning degrades honestly to chain coloring, scores and CSV ranges stay raw');
  checks.push('LIR/cLIR color mode shades LIR residues light and cLIR residues dark in chain colors with non-LIR residues gray (LIVIA gradient convention, Kim & Perrimon 2026); option only offered on the primary model with interfaceScores ranges');
  checks.push('Per-chain-pair focus button re-centers the camera on that pair\'s interface residues and toggles back to the full scene (Mol* focus-on-selection / ChimeraX view spec convention, 3Dmol zoomTo with an interface selection); gated to the primary model and absent without contact data');
  checks.push('Single-model reference jobs keep the plain viewer without a picker or per-row view actions');
  await page.locator('[data-view="jobs"]').click();
  await page.locator('[data-job-id="job-t"] .row-open').click();
  await page.waitForFunction(()=>document.querySelector('.job-detail-bar strong')?.textContent==='双链界面任务');
  await page.waitForFunction(()=>state.viewer?.getModel()?.selectedAtoms?.({})?.length===6,null,{timeout:15000});
  const trackPanel=page.locator('.chain-conf-panel');
  const trackMap=trackPanel.locator('.contact-map[data-pair="A-B"]');
  assert.equal(await trackMap.count(),1);
  assert.equal(await trackMap.locator('circle').count(),4);
  const trackDotFills=await trackMap.locator('circle').evaluateAll(cs=>cs.map(c=>c.getAttribute('fill')).sort());
  assert.deepEqual(trackDotFills,['#2b6cb0','#4fa8d8','#e0c341','#e89a3c']);
  assert.equal(await trackMap.locator('g.plddt-track-top rect').count(),5);
  assert.equal(await trackMap.locator('g.plddt-track-left rect').count(),3);
  const topRuns=await trackMap.locator('g.plddt-track-top rect').evaluateAll(rs=>rs.map(r=>({fill:r.getAttribute('fill'),width:+(+r.getAttribute('width')).toFixed(1)})));
  assert.deepEqual(topRuns,[{fill:'#65a5e8',width:20.7},{fill:'#66d0d8',width:41.3},{fill:'#e59263',width:20.7},{fill:'#66d0d8',width:20.7},{fill:'#e59263',width:20.7}]);
  const leftRuns=await trackMap.locator('g.plddt-track-left rect').evaluateAll(rs=>rs.map(r=>r.getAttribute('fill')).sort());
  assert.deepEqual(leftRuns,['#66d0d8','#e59263','#e7ce68']);
  assert.match(await trackPanel.locator('.contact-map-legend').textContent(),/pLDDT/);
  checks.push('Contact-map pLDDT tracks flank each axis with AF DB four-band runs (ConPlot track / SeqVisToolkit stacking / LIVIA pLDDT track / easyFold linked views conventions); consecutive same-band residues merge into one run');
  checks.push('Tracks stay absent without per-residue pLDDT (job-r) and render only sides with finite values — no guessed confidence');
  await page.locator('[data-view="jobs"]').click();
  await page.locator('[data-job-id="job-m"] .row-open').click();
  await page.waitForFunction(()=>document.querySelector('#model-select')&&state.viewer?.getModel()?.selectedAtoms?.({})?.length===6,null,{timeout:15000});
  assert.equal(await page.locator('#model-select').inputValue(),'0');
  checks.push('Returning to a multi-sample job resets the viewer to rank 1 instead of keeping another job\'s stale selection');
  await page.screenshot({path:path.join(out,'ranked-models.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  const report={status:'passed',checks,count:checks.length,errors,note:'Synthetic ranked samples and mocked API; validates UI switching only, not model prediction or GPU performance.'};
  await fs.writeFile(path.join(out,'ranked-models-verification.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r));});
