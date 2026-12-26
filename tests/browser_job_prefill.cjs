/* "New from these settings": a task's detail bar copies its sequence and
   sampling parameters into the new-prediction form without submitting.
   Fixture server only; no backend. */
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const projectRoot=path.resolve(__dirname,'..');
let server,browser;const checks=[],errors=[];
const read=name=>fs.readFileSync(path.join(projectRoot,'fixtures',name),'utf8');
const residues=[{aa:'A',chain:'A',index:0,residueNumber:1,plddt:91}];
const base={status:'failed',result:null,updatedAt:1};
const jobs=[
 Object.assign({id:'pf-1',name:'Alpha 夹具',engine:'reference',status:'completed',updatedAt:4,chains:[{id:'A',sequence:'ACD'}],seeds:[1],numSamples:1,numRecycles:3,priority:'normal',preset:'monomer',result:{structureUrl:'/api/jobs/pf-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues}}),
 Object.assign({id:'pf-2',name:'Alpha 夹具 副本',engine:'reference',status:'completed',updatedAt:3,chains:[{id:'A',sequence:'ACD'}],seeds:[1],numSamples:1,numRecycles:3,priority:'normal',preset:'monomer',result:{structureUrl:'/api/jobs/pf-1/structure',structureFormat:'pdb',provenance:{mode:'reference'},residues}}),
 Object.assign({},base,{id:'pf-3',name:'二聚体 复制前',engine:'alphafold3',updatedAt:2,chains:[{id:'A',sequence:'MKV'},{id:'B',sequence:'WY'}],seeds:[7,8],numSamples:4,numRecycles:12,priority:'high',preset:'multimer'}),
 Object.assign({},base,{id:'pf-4',name:'导入 夹具',engine:'import',updatedAt:1,chains:[{id:'A',sequence:'MKV'}],seeds:[1],numSamples:1,numRecycles:1})
];
const files={'pf-1/structure':read('1CRN.pdb')};
const submitted=[];
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};
 if(url.pathname==='/api/system')return {engines:[{id:'reference',available:true},{id:'alphafold3',available:true,defaultNumSamples:5,maxNumSamples:10},{id:'alphafold2',available:true},{id:'colabfold',available:false}]};
 if(url.pathname==='/api/jobs')return jobs;
 const member=jobs.find(job=>url.pathname==='/api/jobs/'+job.id);if(member)return member;
 if(url.pathname==='/api/campaigns')return {campaigns:[]};if(url.pathname==='/api/databases')return {databases:[]};
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'legacy'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 if(url.pathname==='/api/storage')return {state:{}};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
(async()=>{
try{
 await new Promise(r=>server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const target=path.resolve(projectRoot,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!target.startsWith(path.join(projectRoot,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(target);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(target)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}}).listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  if(route.request().method()==='POST'&&url.pathname==='/api/jobs'){submitted.push(route.request().postDataJSON());return route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'not expected'})});}
  const key=url.pathname.replace('/api/jobs/','');if(files[key]!==undefined)return route.fulfill({contentType:'text/plain',body:files[key]});
  const body=payload(url);return route.fulfill({status:body?.__status||200,contentType:'application/json',body:JSON.stringify(body)});});
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('#job-name',{state:'attached'});await page.waitForFunction(()=>state.jobs.length>=4&&!!document.querySelector('.job-detail-bar'));
 const open=async id=>{await page.evaluate(id=>selectJob(id),id);await page.waitForSelector(`[data-prefill="${id}"]`);await page.locator(`[data-prefill="${id}"]`).click();await page.waitForSelector('#job-dialog[open]');};
 const form=()=>page.evaluate(()=>({open:$('#job-dialog').open,title:$('#job-dialog-title').textContent,name:$('#job-name').value,sequence:$('#sequence-input').value,engine:document.querySelector('#engine-options [aria-pressed="true"]')?.dataset.engine,seeds:$('#job-seeds').value,samples:$('#job-samples').value,recycles:$('#job-recycles').value,priority:$('#job-priority').value,mode:$('#input-mode').value}));
 // 1. A task with its input on record offers the action; an imported structure does not.
 assert.equal(await page.locator('[data-prefill="pf-1"]').count(),1);
 await page.evaluate(()=>selectJob('pf-4'));await page.waitForFunction(()=>state.job?.id==='pf-4'&&!!document.querySelector('.job-detail-bar'));
 assert.equal(await page.locator('[data-prefill]').count(),0);
 checks.push('the detail bar offers "new from these settings" for a prediction and hides it for an imported structure');
 // 2. Name, sequence, seeds, sampling and priority are copied; nothing is submitted.
 await open('pf-1');
 let copied=await form();
 assert.deepEqual(copied,{open:true,title:'新建预测任务',name:'Alpha 夹具 副本',sequence:'>Chain_A\nACD',engine:'reference',seeds:'1',samples:'1',recycles:'3',priority:'normal',mode:'complex'});
 assert.equal(submitted.length,0);
 checks.push('opening the form from a task copies name, chains, seeds, sampling and priority without submitting');
 // 3. A multi-chain task on another engine carries its engine and full parameter set.
 await page.keyboard.press('Escape');
 await open('pf-3');
 copied=await form();
 assert.deepEqual(copied,{open:true,title:'新建预测任务',name:'二聚体 复制前 副本',sequence:'>Chain_A\nMKV\n>Chain_B\nWY',engine:'alphafold3',seeds:'7,8',samples:'4',recycles:'12',priority:'high',mode:'complex'});
 assert.equal(submitted.length,0);
 checks.push('a two-chain task copies both chains and keeps its engine, seed list, samples, recycles and priority');
 // 4. The copied values are a starting point: the residue count follows an edit and the task itself is untouched.
 await page.fill('#sequence-input','>Chain_A\nMKVA');
 assert.equal(await page.evaluate(()=>state.jobs.find(job=>job.id==='pf-3').chains[0].sequence),'MKV');
 assert.ok((await page.textContent('#input-residue-count')).includes('4'));
 await page.keyboard.press('Escape');
 assert.equal(submitted.length,0);
 checks.push('editing the copied sequence updates the residue count and leaves the source task unchanged');
 // 5. A long name is cut to the length the form accepts.
 jobs.push(Object.assign({},base,{id:'pf-5',name:'长'.repeat(130),engine:'reference',updatedAt:0,chains:[{id:'A',sequence:'AC'}],seeds:[1],numSamples:1,numRecycles:3}));
 await open('pf-5');
 assert.equal((await form()).name.length,120);
 checks.push('a copied name longer than 120 characters is shortened to the accepted length');
 assert.deepEqual(errors,[]);
 console.log(checks.map((check,index)=>`ok ${index+1} - ${check}`).join('\n'));
}catch(error){console.error(checks.map((check,index)=>`ok ${index+1} - ${check}`).join('\n'));console.error(error);process.exitCode=1;}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})();
