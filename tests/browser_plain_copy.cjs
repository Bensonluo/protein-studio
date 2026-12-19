/* Interface copy stays plain. Slogan-style headlines were removed from the
   workbench and the other views on 2026-12-19 at the user's request: a
   heading names the thing, a subtitle says what the page does. This guard
   fails when one of the removed lines comes back in web/. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const web=path.join(__dirname,'..','web');
const files=fs.readdirSync(web).filter(f=>/\.(js|html)$/.test(f));
const sources=files.map(f=>[f,fs.readFileSync(path.join(web,f),'utf8')]);
const banned=['每一次探索','有迹可循','让科学计算','让每一次','有源可查','站在开放科学','为真实计算，做好准备','接力计算','让复用持续','让十万次探索','持续交付。','各有用途。','并行推进。','都可追踪。','模型持续工作。','清楚地回收空间。','联动探索',
  'Built for scientific exploration','结果有据',
  'DURABLE CAMPAIGN PIPELINE','SEQUENCE → MSA → STRUCTURE','HYBRID EXECUTION · RESIDENT WORKERS','PREPARATION CACHE LIFECYCLE','LIVE EXECUTION MAP','GLOBAL PIPELINE'];
const checks=[];
// The engine descriptions shown on 运行环境 come from the server; the interface is Chinese.
const engineFile=fs.readFileSync(path.join(__dirname,'..','backend','engine.py'),'utf8');
const engineBlock=engineFile.slice(engineFile.indexOf('descriptions = {'),engineFile.indexOf('names = {'));
const engineDescriptions=Object.values(Object.fromEntries([...engineBlock.matchAll(/'(reference|alphafold2|alphafold3|colabfold)': '([^']+)'/g)].map(m=>[m[1],m[2]])));
let hits=[];
for(const phrase of banned)for(const [f,s] of sources)if(s.includes(phrase))hits.push(f+': '+phrase);
assert.deepEqual(hits,[]);
checks.push('no slogan headline or banner eyebrow in '+files.length+' files');
// Page headings are the view names.
const app=sources.find(([f])=>f==='app.js')[1];
const views=app.split('\n').filter(l=>/^(const views ?=|views\.[a-z]+=)/.test(l)).join('\n');
const pairs=[...views.matchAll(/\['([^']+)','([^']+)。',/g)].map(m=>[m[1],m[2]]);
assert.ok(pairs.length>=9,'views parsed: '+pairs.length);
assert.deepEqual(pairs.filter(([name,heading])=>name!==heading),[]);
checks.push('each page heading equals its view name ('+pairs.length+' views)');
const html=sources.find(([f])=>f==='index.html')[1];
// The new-task dialog is named after the action, like the button that opens it.
assert.ok(html.includes('id="job-dialog-title">新建预测任务</h2>'),'job dialog title');
checks.push('the new-task dialog is titled after the action, 新建预测任务');
assert.ok(!html.includes('lab-note'));
assert.match(html,/id="page-title"[^>]*>结构工作台/);
checks.push('the sidebar note block is gone and the first heading is 结构工作台');
assert.equal(engineDescriptions.length,4,'engine descriptions found: '+engineDescriptions.length);
assert.deepEqual(engineDescriptions.filter(text=>!/[\u4e00-\u9fff]/.test(text)),[]);
checks.push('the four engine descriptions are in Chinese');
console.log(JSON.stringify({checks:checks.length,passed:checks.length,pageErrors:[],pureAnchors:banned.length+pairs.length+engineDescriptions.length,detail:checks}));
