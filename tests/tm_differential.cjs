/* Differential test: the TM-score search ported in web/sample-agreement-core.js
   against the official Zhang-lab TMscore program. tests/fixtures/tm_reference.json
   holds synthetic C-alpha chains (helix / strand segments, random rigid motion,
   noise, hinge, shear, partial corruption, unrelated chains) together with the
   TM-score the official binary printed for the same 3-decimal coordinates.
   Tolerance: 1e-3. A port score above the reference also passes, because the
   official program is a heuristic search and the score is a maximum over
   superpositions; a lower score means the port missed a better one. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const appLines=fs.readFileSync(path.join(root,'web/app.js'),'utf8').split('\n');
const startIdx=appLines.findIndex(l=>l.startsWith('function jacobiMaxEigen4('));
const endIdx=appLines.findIndex((l,i)=>i>startIdx&&l==='}');
const jacobiMaxEigen4=new Function(appLines.slice(startIdx,endIdx+1).join('\n')+'\nreturn jacobiMaxEigen4;')();
const core=require(path.join(root,'web/sample-agreement-core.js')).create({jacobiMaxEigen4});
const cases=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/tm_reference.json'),'utf8'));
const TOLERANCE=1e-3,flat=pts=>{const f=new Float64Array(pts.length*3);pts.forEach((p,i)=>{f[3*i]=p[0];f[3*i+1]=p[1];f[3*i+2]=p[2];});return f;};
const report={reference:'official TMscore, -outfmt 1, second structure line',tolerance:TOLERANCE,cases:cases.length,byFamily:{},failures:[],maxShortfall:0,aboveReference:0};
for(const item of cases){
 const got=core.tmSearch(flat(item.X),flat(item.Y)).tm,delta=got-item.ref;
 const family=report.byFamily[item.family]||(report.byFamily[item.family]={cases:0,exact:0});
 family.cases++;if(Math.abs(delta)<=1.5e-5)family.exact++;
 if(delta>1.5e-5)report.aboveReference++;
 if(delta<0)report.maxShortfall=Math.max(report.maxShortfall,-delta);
 if(delta<-TOLERANCE)report.failures.push({n:item.n,family:item.family,case:item.case,port:got,reference:item.ref});
}
console.log(JSON.stringify(report,null,2));
assert.deepEqual(report.failures,[],'port below the official TMscore by more than the tolerance');
assert.ok(report.cases>=30,'fixture set is non-trivial');
console.log('"status": "passed"');
