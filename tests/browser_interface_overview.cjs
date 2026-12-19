/* UI contract fixtures only: synthetic heavy-atom coordinates test the
   interface overview card; no protein prediction, real scientific results
   or production API mutation. ChimeraX `interfaces` conventions: a chain
   pair is an interface from 300 A^2 buried, a residue is an interface
   residue from 15 A^2 buried. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'..'),FoldspaceArea=require(path.join(root,'web/interface-area-core.js')),FoldspaceBonds=require(path.join(root,'web/interface-bonds-core.js')),FoldspacePairs=require(path.join(root,'web/base-pair-core.js')),artifacts=path.join(root,'artifacts'),checks=[],errors=[];
let server,browser;
const pad=(v,w)=>String(v).padStart(w),fix=(v)=>v.toFixed(3).padStart(8);
// PDB fixed columns; the blank alternate location is a space.
const atom=(i,name,resn,ch,rn,c)=>`ATOM  ${pad(i,5)} ${(name.length<4?' '+name:name).padEnd(4)} ${resn} ${ch}${pad(rn,4)}    ${fix(c[0])}${fix(c[1])}${fix(c[2])}  1.00 90.00           ${name[0]}  `;
// Only the atoms the rules read, placed by hand.
// A1 CB / A2 CB: one clash inside chain A (not counted for any chain pair).
// B1 ND2 2.0 A from the CA of A1: one cross-chain clash A-B.
// B1 OD1 2.73 A from OG of A3: one polar contact A-B; OD1 also sits 2.2 A
// from the C and CA of A3: two more cross-chain clashes.
// C1 NH1 3.0 A from OE1 of D1: one salt bridge C-D. E is far from everything.
const residues=[
 ['ALA','A',1,{N:[0,0,0],CA:[1.46,0,0],C:[2.5,1,0],CB:[2.5,-1,0]}],
 ['ALA','A',2,{N:[6,0,0],CA:[7.46,0,0],C:[8.5,1,0],CB:[4.7,-1.5,0]}],
 ['SER','A',3,{N:[11.5,0,0],CA:[12.96,0,0],C:[14,1,0],OG:[13,0,2.4]}],
 ['ASN','B',1,{N:[30,0,0],CA:[31.46,0,0],ND2:[1.46,0,2],OD1:[14.3,0,0]}],
 ['ARG','C',1,{N:[50,0,0],CA:[51.46,0,0],NH1:[20.5,0,0]}],
 ['GLU','D',1,{N:[60,0,0],CA:[61.46,0,0],OE1:[17.5,0,0]}],
 ['GLY','E',1,{CA:[200,0,0]}]
];
let serial=0;
const pdbOf=list=>list.map(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>atom(++serial,name,resn,ch,rn,c)).join('\n')).join('\n')+'\nEND\n';
const fullPdb=pdbOf(residues);
const cifOf=list=>'data_io\nloop_\n_atom_site.label_atom_id\n_atom_site.label_alt_id\n_atom_site.label_comp_id\n_atom_site.auth_asym_id\n_atom_site.auth_seq_id\n_atom_site.Cartn_x\n_atom_site.Cartn_y\n_atom_site.Cartn_z\n_atom_site.pdbx_PDB_model_num\n'+list.flatMap(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>`${name} . ${resn} ${ch} ${rn} ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} 1`)).join('\n')+'\n';
const mkJob=(id,chains,models)=>({id,name:id,engine:'reference',status:'completed',updatedAt:1,chains:chains.map(c=>({id:c,sequence:'AAAA'})),result:{structureUrl:`/api/jobs/${id}/structure`,structureFormat:'pdb',provenance:{mode:'reference'},residues:[],...(models?{rankedModels:models}:{})}});
const allJobs=[mkJob('io-a',['A','B','C','D','E']),mkJob('io-cif',['A','B']),mkJob('io-empty',['A','B']),mkJob('io-single',['A']),mkJob('io-dna',['A','B','C']),mkJob('io-zaa',['A','B','C']),mkJob('io-rna',['X','Y']),mkJob('io-ehz',['A','B']),mkJob('io-models',['A','B'],[{rank:1},{rank:2,structureUrl:'/api/jobs/io-models/samples/1',structureFormat:'pdb'}])];
const byId=Object.fromEntries(allJobs.map(j=>[j.id,j]));
// A protein chain (A) on a nucleic-acid chain (B: DG 4, DG 5, DA 7) with two phosphate salt bridges, one phosphate hydrogen bond and one base contact.
let dnaSerial=900;
const dnaResidues=[[['LYS','A',1,{N:[0,3,0],CA:[0,4,0],C:[0,5,0],O:[0,6,0],NZ:[0,0,0]}],['ARG','A',2,{N:[12,-3,0],CA:[12,-4,0],C:[12,-5,0],O:[12,-6,0],NH1:[12,0,0]}],['ASN','A',3,{N:[24,-1.3,0],CA:[24,-2.3,1,0],C:[24,-3.3,0,0],O:[24,-3.3,-1.2,0],ND2:[24,0,0]}],['SER','A',8,{N:[60,3,0],CA:[60,4,0],C:[60,5,0],O:[60,6,0],OG:[60,0,0]}]],
 [['DG ','B',4,{P:[63.4,-1.5,0],O1P:[63.4,0,0]}],['DG ','B',5,{P:[3.8,-1.5,0],O1P:[3.8,0,0]}],['DC ','B',6,{P:[9,1.2,9],O1P:[9,0,9]}],['DA ','B',7,{P:[12,-1.5,4.5],O2P:[12,3.9,0],N7:[24,3.4,0]}]]];
const dnaPdb=dnaResidues.map(group=>group.map(([resn,ch,rn,atoms])=>Object.entries(atoms).map(([name,c])=>atom(++dnaSerial,name,resn,ch,rn,c)).join('\n')).join('\n')).join('\n')+'\nEND\n';
// 1ZAA (three zinc fingers of one protein chain C on DNA strands A and B, PDB archive): the area now sees both DNA strands.
{ const text=fs.readFileSync(path.join(root,'fixtures/1ZAA.pdb'),'utf8'), area=FoldspaceArea.compute(FoldspaceBonds.parseHeavyAtoms(text,'pdb',FoldspaceBonds.NUCLEIC),{nucleic:true});
  const areas=Object.fromEntries(area.pairs.map(pair=>[[pair.first,pair.second].sort().join(''),Math.round(pair.area)]));
  assert.deepEqual(area.chains.join(''),'ABC'); assert.ok(areas.AC>=300&&areas.BC>=300&&areas.AB>=300,JSON.stringify(areas));
  checks.push('1ZAA: the protein-DNA chain pairs (A-C, B-C) and the DNA-DNA pair have buried areas in the overview'); }
// A G-U pair on two chains: the ring atoms of the G78 / C18 pair of 1Y26 (2.1 A), the cytosine read as uracil (N4 -> O4); one wobble hydrogen bond (N1-O2, 3.4 A) survives, which is enough for a pair.
const wobble={ 'G  ':[78,'C5',[11.24,-7.95,7.99],'C6',[12.13,-7.16,7.19],'O6',[12.25,-7.12,5.96],'N1',[12.96,-6.35,7.97],'C2',[12.93,-6.29,9.35],'N2',[13.79,-5.45,9.92],'N3',[12.11,-7.01,10.10],'C4',[11.29,-7.81,9.37]],
 'U  ':[18,'N1',[16.72,-3.23,7.16],'C2',[15.76,-4.14,7.64],'O2',[15.39,-4.10,8.82],'N3',[15.24,-5.07,6.79],'C4',[15.65,-5.12,5.52],'O4',[15.11,-6.06,4.73],'C5',[16.63,-4.21,5.01],'C6',[17.12,-3.29,5.86]] };
const wobblePdb=['G  ','U  '].flatMap((resn,i)=>{const [rn,...rest]=wobble[resn];return rest.filter((_,k)=>k%2===0).map((name,k)=>atom(950+i*10+k,name,resn,i?'Y':'X',rn,rest[2*k+1])).join('\n');}).join('\n')+'\nEND\n'; // name, coordinate, name, coordinate …
// Base pairs follow DSSR (Lu, Bussemaker & Olson 2015): at least one hydrogen bond between the Watson-Crick edge atoms, base rings coplanar (normals within 65 degrees) and within 2.5 A vertically.
{ const read=id=>FoldspaceBonds.parseHeavyAtoms(fs.readFileSync(path.join(root,'fixtures',id+'.pdb'),'utf8'),'pdb',FoldspaceBonds.NUCLEIC);
  const readAll=id=>FoldspaceBonds.parseHeavyAtoms(fs.readFileSync(path.join(root,'fixtures',id+'.pdb'),'utf8'),'pdb',FoldspaceBonds.NUCLEOTIDES);
  const zaa=FoldspacePairs.compute(read('1ZAA'));
  assert.equal(zaa.total,10); assert.equal(zaa.wobble,0); assert.ok(zaa.rows.every(r=>r.type==='wc'&&r.bonds.length>=2),JSON.stringify(zaa.rows.map(r=>r.bonds.length)));
  assert.deepEqual(zaa.rows.map(r=>[r.first.chain,r.first.resi,r.second.chain,r.second.resi].join('')),['A2B11','A3B10','A4B9','A5B8','A6B7','A7B6','A8B5','A9B4','A10B3','A11B2']); // each nucleotide with its partner on the other strand, in file order
  assert.deepEqual(zaa.byPair.map(p=>[p.first,p.second,p.wc,p.wobble]),[['A','B',10,0]]);
  const y26=FoldspacePairs.compute(read('1Y26'));
  assert.deepEqual(y26.rows.filter(r=>r.type!=='other').map(r=>[r.first.resi,r.second.resi].sort((a,b)=>a-b).join('-')).sort(),['13-83','14-82','15-81','16-80','17-79','18-78','19-77','20-76','21-75','22-52','25-45','26-44','27-43','28-42','29-41','30-40','37-61','38-60','46-53','54-72','55-71','56-70','57-69','58-68','59-67'],JSON.stringify(y26.rows.map(r=>[r.first.resi,r.second.resi,r.type,r.bonds.map(b=>b.distance.toFixed(2)),r.separation.toFixed(2),r.angle.toFixed(0)])));
  assert.equal(y26.total,36); assert.equal(y26.wc,23); assert.equal(y26.wobble,2); assert.ok(y26.rows.every(r=>r.separation<2.5));
  // Non-canonical pairs (DSSR: any two coplanar bases with a hydrogen bond between a base donor and a base acceptor) and modified nucleotides (1EHZ, yeast tRNA Phe; DSSR v2.9.4 manual, section 3.3).
  assert.equal(y26.rows.find(r=>r.first.resi===14&&r.second.resi===82).type,'wobble'); assert.equal(y26.rows.find(r=>r.first.resi===28&&r.second.resi===42).type,'wobble'); assert.deepEqual(y26.rows.filter(r=>r.type==='other').map(r=>[r.first.resi,r.second.resi].sort((a,b)=>a-b).join('-')).sort(),['23-46','31-39','33-66','34-37','34-65','35-64','38-66','47-51','49-76','50-75','61-65']); assert.equal(y26.other,11);
  assert.equal(zaa.other,0); assert.deepEqual(zaa.byPair.map(p=>[p.wc,p.wobble,p.other]),[[10,0,0]]); assert.ok(y26.rows.every(r=>r.bonds.length>=1&&r.bonds.every(b=>b.distance<=3.5&&b.donorAtom&&b.acceptorAtom)));
  const ehzAtoms=readAll('1EHZ'), ehz=FoldspacePairs.compute(ehzAtoms);
  assert.deepEqual(ehz.rows.filter(r=>r.type!=='other').map(r=>[r.first.resi,r.second.resi].sort((a,b)=>a-b).join('-')).sort(),['1-72','2-71','3-70','4-69','5-68','6-67','7-66','10-25','11-24','12-23','13-22','19-56','27-43','28-42','29-41','30-40','49-65','50-64','51-63','52-62','53-61'].sort(),'DSSR: 20 Watson-Crick pairs in four stems of 7, 4, 4 and 5');
  assert.deepEqual(ehz.rows.filter(r=>r.type==='other').map(r=>[r.first.resi,r.second.resi].sort((a,b)=>a-b).join('-')).sort(),['10-45','15-48','18-55','22-46','26-44','32-38','54-58','8-14','9-23']);
  assert.equal(ehz.total,30); assert.equal(ehz.wc,20); assert.equal(ehz.wobble,1); assert.equal(ehz.other,9); assert.deepEqual(ehz.byPair.map(p=>[p.first,p.second,p.wc,p.wobble,p.other,p.total]),[['A','A',20,1,9,30]]); assert.equal(ehz.rows.find(r=>r.first.resi===4&&r.second.resi===69).type,'wobble');
  assert.deepEqual(ehz.rows.filter(r=>r.type==='other').map(r=>[r.first.letter,r.second.letter]),[['U','A'],['A','A'],['g','G'],['G','C'],['G','P'],['G','g'],['g','A'],['c','A'],['t','a']],'modified nucleotides carry the lower-case letter of their parent base and pseudouridine P, as in DSSR');
  assert.deepEqual([18,55,54,58].map(n=>ehzAtoms.filter(a=>a.resi===n).length),[23,20,21,23],'the modified nucleotides are read in full');
  assert.deepEqual(Object.keys(FoldspaceBonds.MODIFIED).sort(),['1MA','2MG','5MC','5MU','7MG','H2U','M2G','OMC','OMG','PSU','YYG'],'the eleven modifications of 1EHZ');
  assert.ok(FoldspacePairs.compute(read('1EHZ')).total<ehz.total,'the modified nucleotides take part in pairs');
  assert.ok(FoldspacePairs.hydrogenBonds(ehz.rows).length>FoldspacePairs.hydrogenBonds(ehz.rows.filter(r=>r.type!=='other')).length&&FoldspacePairs.hydrogenBonds(ehz.rows).every(r=>r.pair==='other'||r.pair==='wc'||r.pair==='wobble'),'every non-canonical pair lists its bonds too');
  checks.push('base pairs on real structures: 1ZAA ten Watson-Crick pairs between its DNA strands, 1Y26 25 pairs inside one RNA chain (23 Watson-Crick, 2 G-U wobble); the stacked neighbours 3 A apart are not pairs');
  // Base stacks (3DNA and DSSR): the ring atoms of two nucleobases within 4.5 A, normals within 65 degrees, not a pair, polygons overlapping on the mean plane.
  const zaaAtoms=read('1ZAA'), stacks=FoldspacePairs.computeStacks(zaaAtoms,zaa.rows);
  assert.equal(stacks.total,22); assert.equal(stacks.sameChain,20); assert.equal(stacks.truncated,0);
  const same=(a,b)=>(a.first.chain===b.first.chain&&+a.first.resi===+b.first.resi&&a.second.chain===b.second.chain&&+a.second.resi===+b.second.resi)||(a.first.chain===b.second.chain&&+a.first.resi===+b.second.resi&&a.second.chain===b.first.chain&&+a.second.resi===+b.first.resi);
  assert.ok(stacks.rows.every(r=>!zaa.rows.some(p=>same(p,r))),'no base pair is a stack');
  assert.ok(stacks.rows.every(r=>r.area>0&&r.distance<=4.5&&r.angle<=65&&Number.isFinite(r.rise)),JSON.stringify(stacks.rows.filter(r=>!(r.area>0&&r.distance<=4.5&&r.angle<=65))));
  // every step of each strand stacks: nucleotide i with i+1 on A and on B
  const steps=['A','B'].flatMap(c=>Array.from({length:10},(_,k)=>c+(k+1)+'-'+c+(k+2)));
  assert.deepEqual(stacks.rows.filter(r=>r.sameChain).map(r=>r.first.chain+r.first.resi+'-'+r.second.chain+r.second.resi).sort(),steps.sort());
  assert.deepEqual(stacks.byPair.map(g=>[g.first,g.second,g.sameChain,g.total,g.more]),[['A','A',10,10,2],['A','B',0,2,0],['B','B',10,10,2]]);
  assert.ok(stacks.rows.every(r=>r.area>=0.1)&&FoldspacePairs.computeStacks(zaaAtoms,zaa.rows,{minArea:0.01}).total===23,'a stack overlaps by at least 0.1 A^2 (the 0.025 A^2 contact G A10 - G B4 stays out)');
  assert.equal(FoldspacePairs.computeStacks(read('1Y26'),y26.rows).sameChain,FoldspacePairs.computeStacks(read('1Y26'),y26.rows).total,'1Y26 is one RNA chain');
  assert.equal(FoldspacePairs.computeStacks(zaaAtoms,zaa.rows,{distance:3}).total,0,'a tighter distance cutoff removes every stack');
  assert.equal(FoldspacePairs.computeStacks([],[]).total,0); assert.equal(FoldspacePairs.computeStacks(null,null).total,0); assert.equal(FoldspacePairs.STACK_DISTANCE,4.5);
  checks.push('base stacks on real structures: 1ZAA all 20 neighbouring steps of its two DNA strands stack, plus 2 across the strands; no pair is a stack; overlap area, ring distance and tilt reported');
  // Helices and stems (DSSR): base pairs that stack on the next on both strands; a stem is Watson-Crick or wobble pairs with consecutive nucleotides on both strands.
  const helicesOf=(list,pairs)=>FoldspacePairs.computeHelices(list,pairs,FoldspacePairs.computeStacks(list,pairs).near), shape=r=>[r.first.chain,r.first.start,r.first.end,r.second.chain,r.second.start,r.second.end,r.pairs,r.type,r.residues.length];
  const stem=helicesOf(zaaAtoms,zaa.rows);
  assert.deepEqual(stem.rows.map(shape),[['A',2,11,'B',2,11,10,'stem',20]]); assert.equal(FoldspacePairs.MIN_PAIRS,2);
  assert.deepEqual(stem.rows[0].list,zaa.rows.map((_,k)=>k)); assert.ok(stem.rows[0].residues.every(r=>r.resn&&r.chain!=='C'),'the highlighted nucleotides carry their residue names and no amino acid');
  const y26Atoms=read('1Y26'), ribs=helicesOf(y26Atoms,y26.rows);
  assert.deepEqual(ribs.rows.filter(r=>r.type==='stem').map(shape),[['X',13,21,'X',75,83,9,'stem',18],['X',25,30,'X',40,45,6,'stem',12],['X',54,59,'X',67,72,6,'stem',12],['X',37,38,'X',60,61,2,'stem',4]],JSON.stringify(ribs.rows.map(shape)));
  const paired=r=>ribs.rows.some(h=>h.list.some(k=>y26.rows[k]===r));
  assert.deepEqual(ribs.rows.map(r=>r.list.map(k=>y26.rows[k].first.resi+'-'+y26.rows[k].second.resi).join(' ')),['13-83 14-82 15-81 16-80 17-79 18-78 19-77 20-76 21-75 49-76 50-75','13-83 14-82 15-81 16-80 17-79 18-78 19-77 20-76 21-75','22-52 23-46 25-45 26-44 27-43 28-42 29-41 30-40 31-39','25-45 26-44 27-43 28-42 29-41 30-40','54-72 55-71 56-70 57-69 58-68 59-67','33-66 34-65','37-61 38-60','38-66 61-65'],'a helix contains its stems and the non-canonical pairs stacked on them, as in DSSR');
  assert.ok(y26.rows.filter(r=>!paired(r)).map(r=>r.first.resi+'-'+r.second.resi).join()==='34-37,35-64,46-53,47-51','the pairs that stack on no other lie outside every helix');
  assert.equal(ribs.rows[0].spans.join(),'13–21, 49–50,75–83','a helix that jumps names the stretch of each strand');
  assert.equal(FoldspacePairs.computeHelices(y26Atoms,y26.rows,FoldspacePairs.computeStacks(y26Atoms,y26.rows).near,{minPairs:5}).rows.length,5);
  const ehzRibs=helicesOf(ehzAtoms,ehz.rows);
  assert.deepEqual(ehzRibs.rows.filter(r=>r.type==='stem').map(shape),[['A',1,7,'A',66,72,7,'stem',14],['A',49,53,'A',61,65,5,'stem',10],['A',10,13,'A',22,25,4,'stem',8],['A',27,30,'A',40,43,4,'stem',8]],JSON.stringify(ehzRibs.rows.map(shape)));
  assert.deepEqual(ehzRibs.rows.filter(r=>r.type==='helix').map(r=>[r.pairs,r.list.map(k=>ehz.rows[k].first.resi+'-'+ehz.rows[k].second.resi).join(' '),r.spans.join('|'),r.residues.length]),[[13,'1-72 2-71 3-70 4-69 5-68 6-67 7-66 49-65 50-64 51-63 52-62 53-61 54-58','1–7, 49–54|58–72',28],[6,'10-45 26-44 27-43 28-42 29-41 30-40','10–10, 26–30|40–45',12]],JSON.stringify(ehzRibs.rows));
  assert.equal(ehzRibs.rows.filter(r=>r.type==='helix').length,2); assert.ok(ehzRibs.rows.filter(r=>r.type==='helix').every(h=>h.list.some(k=>ehz.rows[k].type==='other')),'the non-canonical pairs of 1EHZ stack on the acceptor and the anticodon stems');
  assert.equal(FoldspacePairs.computeHelices(zaaAtoms,zaa.rows,[]).rows.length,0); assert.equal(FoldspacePairs.computeHelices([],[],[]).rows.length,0);
  // Base triplets (DSSR multiplets) and coaxial stacking: a nucleotide paired with two others whose bases are coplanar with each other; a helix of two or more stems is a coaxial stack.
  assert.deepEqual(ehzRibs.rows.filter(r=>r.stems>=2).map(r=>[r.pairs,r.stems]),[[13,2]],JSON.stringify(ehzRibs.rows.map(r=>[r.pairs,r.type,r.stems]))); assert.ok(ehzRibs.rows.filter(r=>r.type==='stem').every(r=>r.stems===1));
  const tripletsOf=(list,pairs)=>FoldspacePairs.computeTriplets(list,pairs);
  const ehzTri=tripletsOf(ehzAtoms,ehz.rows);
  assert.deepEqual(ehzTri.rows.map(r=>r.bases.map(b=>b.resi).sort((a,b)=>a-b)).sort((a,b)=>a[0]-b[0]),[[9,12,23],[13,22,46]],JSON.stringify(ehzTri.rows));
  assert.deepEqual(ehzTri.rows.map(r=>r.pairs),[2,2]); assert.deepEqual(ehzTri.rows[1].bases.map(b=>b.letter+':'+b.resn),['C:C','G:G','g:7MG'].sort(),JSON.stringify(ehzTri.rows[1].bases)); assert.deepEqual(ehzTri.rows[0].list,ehz.rows.flatMap((row,k)=>[[9,23],[12,23]].some(p=>row.first.resi===p[0]&&row.second.resi===p[1])?[k]:[]));
  assert.ok(!ehzTri.rows.some(r=>r.bases.some(b=>b.resi===8)||r.bases.some(b=>b.resi===45)),'U8-A14-A21 needs the 2 prime hydroxyl bond of U8 to A21 and C25 is 3.7 A above G45: neither is held here');
  assert.deepEqual(tripletsOf(zaaAtoms,zaa.rows).rows,[]); assert.deepEqual(tripletsOf([],[]).rows,[]); assert.deepEqual(tripletsOf(ehzAtoms,[]).rows,[]);
  const y26Tri=tripletsOf(y26Atoms,y26.rows);
  assert.deepEqual(y26Tri.rows.map(r=>[r.bases.map(b=>b.letter+b.resi).join('-'),r.pairs]),[['A21-C50-U75',2],['A23-G46-C53',2],['U34-G37-C61',2],['U34-C61-A65',2],['G38-C60-A66',2]]);
  checks.push('base triplets and coaxial stacking: 1EHZ two of the four triplets of DSSR (A9-U12-A23, C13-G22-7MG46), its acceptor and T stems stacked coaxially in one helix');
  // Secondary structure in dot-bracket notation, after the .dbn file of DSSR (manual v2.9.4, section 3.2.12): Watson-Crick and G-U pairs only, nested pairs in (), crossed pairs (pseudoknots) in [], {} and <>, chains and chain breaks separated by &.
  const nested=(structure,pairs='()')=>{ const stack=[]; for(const mark of structure){ const open=mark===pairs[0], close=mark===pairs[1]; if(open)stack.push(mark); else if(close&&!stack.pop())return false; } return !stack.length; }, balanced=structure=>['()','[]','{}','<>'].every(pairs=>nested(structure,pairs));
  { const dbn=(atoms,rows)=>FoldspacePairs.dotBracket(atoms,rows), ehzDbn=dbn(ehzAtoms,ehz.rows);
  assert.equal(ehzDbn.sequence,'GCGGAUUUAgCUCAGuuGGGAGAGCgCCAGAcUgAAgAPcUGGAGgUCcUGUGtPCGaUCCACAGAAUUCGCACCA','DSSR: the modified nucleotides in lower case');
  assert.equal(ehzDbn.structure,'(((((((..((((.....[..)))).((((.........)))).....(((((..]....))))))))))))....','DSSR: the G19-C56 pair is a pseudoknot');
  assert.deepEqual([ehzDbn.pairs,ehzDbn.pseudoknots,ehzDbn.dropped],[21,1,0]);
  const y26Dbn=dbn(readAll('1Y26'),y26.rows);
  assert.deepEqual([y26Dbn.sequence.replace(/[^&]/g,'').length,y26Dbn.pairs,y26Dbn.pseudoknots,y26Dbn.dropped],[0,25,3,0]); assert.equal((y26Dbn.structure.match(/[^.&]/g)||[]).length,50);
  assert.ok(balanced(y26Dbn.structure)&&balanced(ehzDbn.structure),'every bracket closes the opener of its own class of its class, nested within it');
  const zaaDbn=dbn(zaaAtoms,zaa.rows);
  assert.deepEqual([zaaDbn.sequence,zaaDbn.structure],['AGCGTGGGCGT&TACGCCCACGC','.((((((((((&.))))))))))'],'a DNA duplex: chain A opens every bracket, chain B closes them');
  assert.deepEqual(dbn([],[]),{sequence:'',structure:'',pairs:0,pseudoknots:0,dropped:0});
  const mixed=(length,rows)=>dbn(Array.from({length:length*6},(_,k)=>({name:['N1','C2','N3','C4','C5','C6'][k%6],resn:'C',chain:'A',resi:Math.floor(k/6)+1,xyz:[0,0,0]})),rows);
  assert.equal(mixed(18,[[1,9],[2,8],[3,7],[4,12],[5,11],[6,10],[13,14]].map(([i,j])=>({type:'wc',first:{chain:'A',resi:i},second:{chain:'A',resi:j}}))).structure,'((([[[)))]]]()....','a nucleotide in two pairs keeps the pair that encloses the others');
  assert.equal(mixed(12,[[1,4],[2,10],[5,7],[6,12]].map(([i,j])=>({type:'wc',first:{chain:'A',resi:i},second:{chain:'A',resi:j}}))).structure,'([.)({)..].}','three orders of crossing pairs: (), [] and {}');
  assert.equal(mixed(12,[[1,4],[2,10],[5,7],[8,12]].map(([i,j])=>({type:'other',first:{chain:'A',resi:i},second:{chain:'A',resi:j}}))).pairs,0,'a non-canonical pair is left out');
  checks.push('secondary structure in dot-bracket: 1EHZ equals the dbn of DSSR (21 pairs, G19-C56 a pseudoknot), a DNA duplex and three orders of pseudoknots');
}
  checks.push('stems and helices on real structures: 1ZAA one stem of ten pairs (A 2-11 with B 2-11); 1Y26 four stems of 9, 6, 6 and 2 pairs, its two isolated pairs outside every stem; 1EHZ the four tRNA stems of 7, 5, 4 and 4 pairs of DSSR, and two helices that stack non-canonical pairs onto stems');
  checks.push('non-canonical pairs and modified nucleotides: 1EHZ (yeast tRNA) the 20 Watson-Crick pairs of its four stems and 9 non-canonical pairs (U8-A14, G15-C48, G18-P55, T54-m1A58 ...), its modified bases read in full; 1Y26 11 non-canonical pairs; 1ZAA none'); }
const files={'io-zaa/structure':fs.readFileSync(path.join(root,'fixtures/1ZAA.pdb'),'utf8'),'io-dna/structure':dnaPdb,'io-a/structure':fullPdb,'io-cif/structure':cifOf(residues),'io-empty/structure':'END\n','io-rna/structure':fs.readFileSync(path.join(root,'fixtures/1Y26.pdb'),'utf8'),'io-ehz/structure':fs.readFileSync(path.join(root,'fixtures/1EHZ.pdb'),'utf8'),'io-models/structure':fullPdb,'io-models/samples/1':cifOf(residues)};
const fetched={};
function payload(url){
 if(url.pathname==='/api/health')return {status:'ok'};if(url.pathname==='/api/system')return {engines:[]};
 if(url.pathname==='/api/jobs')return allJobs;
 if(byId[url.pathname.split('/')[3]])return byId[url.pathname.split('/')[3]];
 if(url.pathname==='/api/campaigns')return [];
 if(url.pathname==='/api/databases')return [];
 if(url.pathname==='/api/pipeline/config')return {capabilities:[],predictionMode:'workers'};
 if(url.pathname==='/api/cluster')return {nodes:[],batches:[],transfers:[],events:[]};
 throw new Error('Unexpected fixture endpoint '+url.pathname);
}
const text=async(locator)=>locator.textContent();
async function mount(page,id){await page.evaluate(j=>{state.selectedId=j.id;state.modelIndex=0;state.job=j;state.view='studio';renderMain();},byId[id]);}
async function run(page){await page.click('#interface-overview-run');await page.waitForSelector('#interface-overview-matrix',{timeout:20000});}
async function runExpectingError(page){await page.click('#interface-overview-run');await page.waitForSelector('#interface-overview-error',{timeout:20000});return text(page.locator('#interface-overview-error'));}
const rows=page=>page.locator('#interface-overview-matrix tbody tr[data-edge]');
const highlighted=page=>page.evaluate(()=>({sticks:state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).map(a=>`${a.chain}:${a.resi}`).filter((v,i,l)=>l.indexOf(v)===i),count:state.interfaceOverviewResidues}));
(async()=>{
 try{
 fs.mkdirSync(artifacts,{recursive:true});server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'web',u.pathname==='/'?'index.html':u.pathname.slice(1));if(!file.startsWith(path.join(root,'web')+path.sep)){res.writeHead(403).end();return;}const data=await fsp.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1450,height:1100}});page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url());
  const key=url.pathname.replace('/api/jobs/','');
  if(files[key]!==undefined){fetched[key]=(fetched[key]||0)+1;return route.fulfill({contentType:'text/plain',body:files[key]});}
  return route.fulfill({contentType:'application/json',body:JSON.stringify(payload(url))});
 });
 await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>Array.isArray(state.jobs)&&state.jobs.length===9);

 // 1. Card needs a completed multi-chain structure, starts idle and sits before the three detail cards.
 await mount(page,'io-a');
 assert.equal(await page.locator('#interface-overview-card').count(),1);
 assert.equal(await page.locator('#interface-overview-matrix').count(),0);
 assert.match(await text(page.locator('#interface-overview-card')),/界面总览/);
 const order=await page.evaluate(()=>['interface-overview-card','interface-bonds-card','interface-area-card','clash-card'].map(id=>document.getElementById(id)?.getBoundingClientRect().top));
 assert.ok(order.every(Number.isFinite)&&order.every((top,i)=>i===0||top>=order[i-1]),`card order ${order}`);
 await mount(page,'io-single');
 assert.equal(await page.locator('#interface-overview-card').count(),0);
 checks.push('card shown only for multi-chain structures, idle until requested, placed before the detail cards');

 // 2. One record per chain pair, sorted by area, with the hand-placed counts.
 await mount(page,'io-a');await run(page);
 assert.equal(await rows(page).count(),4);
 const texts=await rows(page).allTextContents();
 const pairs=texts.map(t=>t.replace(/↔/,'').replace(/\s+/g,''));
 assert.deepEqual(pairs.map(p=>p.slice(0,2)),['AB','CD','BD','AD']);
 assert.match(texts[0],/3/);assert.match(texts[0],/0/);assert.match(texts[1],/1/);
 const cells=t=>t.split('\t').map(s=>s.trim());
 const rowCells=await rows(page).first().evaluate(tr=>[...tr.children].map(td=>td.textContent.trim()));
 assert.deepEqual(rowCells.slice(2),['3','0','1','5','否'],'A-B: 3 interface residues, 0 salt, 1 polar, 5 cross-chain clashes, not an interface');
 const cd=await rows(page).nth(1).evaluate(tr=>[...tr.children].map(td=>td.textContent.trim()));
 assert.deepEqual(cd.slice(2),['2','1','0','0','否'],'C-D: one salt bridge');
 assert.equal(await text(page.locator('[data-stat="interfaces"] b')),'0');
 assert.match(await text(page.locator('[data-stat="largest"] b').first()),/^95 Å²$/);
 checks.push('per-pair records: area order, interface residues, salt bridges, polar contacts and cross-chain clashes match the fixtures');

 // 3. Network diagram: one node per chain, one line per pair, dotted below half the largest interface.
 const network=await page.evaluate(()=>({nodes:document.querySelectorAll('#interface-overview-card .io-node').length,labels:[...document.querySelectorAll('#interface-overview-card .io-node-label')].map(t=>t.textContent),edges:document.querySelectorAll('#interface-overview-card .io-edge').length,dotted:document.querySelectorAll('#interface-overview-card .io-edge[stroke-dasharray]').length,edgeLabels:[...document.querySelectorAll('#interface-overview-card .io-edge-label')].map(t=>t.textContent)}));
 assert.deepEqual(network,{nodes:5,labels:['A','B','C','D','E'],edges:4,dotted:3,edgeLabels:['95']});
 checks.push('chain network: 5 nodes, 4 edges, 3 dotted, only the largest interface labelled');

 // 4. Row click / keyboard highlights interface residues; second click and clear button remove them.
 assert.deepEqual(await highlighted(page),{sticks:[],count:0});
 await rows(page).first().click();
 await page.waitForFunction(()=>state.interfaceOverviewResidues===3,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks.sort(),['A:1','A:3','B:1']);
 assert.ok(await page.evaluate(()=>state.viewer.getModelList()[0].selectedAtoms({}).filter(a=>a.style?.stick).every(a=>a.style.cartoon)),'highlight keeps the cartoon');
 assert.equal(await rows(page).first().getAttribute('aria-current'),'true');
 await rows(page).first().focus();await page.keyboard.press('Space');
 await page.waitForFunction(()=>state.interfaceOverviewResidues===0,null,{timeout:8000});
 assert.equal(await rows(page).first().getAttribute('aria-current'),null);
 await rows(page).nth(1).click();
 await page.waitForFunction(()=>state.interfaceOverviewResidues===2,null,{timeout:8000});
 await page.click('#interface-overview-clear');
 await page.waitForFunction(()=>state.interfaceOverviewResidues===0,null,{timeout:8000});
 assert.deepEqual((await highlighted(page)).sticks,[]);
 checks.push('row, keyboard and clear button highlight interface residues in the 3D viewer and clear again');

 // 5. The three detail cards are filled by the same run, without their own fetch.
 assert.equal(await page.locator('#interface-bonds-matrix tbody tr[data-bond]').count(),2);
 assert.equal(await page.locator('#interface-area-matrix tbody tr[data-pair]').count(),4);
 assert.match(await text(page.locator('#clash-card')),/没有发现重原子空间冲突|显示全部/);
 assert.equal(await text(page.locator('[data-stat="total"] b').last()),'6');
 checks.push('one run fills the bonds, area and clash cards');

 // 6. Accessibility and layout: scopes, table and diagram labels, no page overflow.
 const a11y=await page.evaluate(()=>({scoped:[...document.querySelectorAll('#interface-overview-matrix th')].every(th=>th.getAttribute('scope')),label:document.querySelector('#interface-overview-matrix').getAttribute('aria-label'),diagram:document.querySelector('#interface-overview-card .io-network').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>window.innerWidth}));
 assert.ok(a11y.scoped&&a11y.label&&a11y.diagram&&!a11y.overflow);
 checks.push('accessibility: th scopes, table and diagram labels, no overflow');
 await page.locator('#interface-overview-card').scrollIntoViewIfNeeded();
 await page.locator('#interface-overview-card').screenshot({path:path.join(artifacts,'interface-overview-card.png')});

 // 6b. Nucleotides of a nucleic-acid chain count in the area table (ChimeraX interfaces does not exclude them); the protein-nucleic acid contacts are listed per chain pair under it.
 assert.equal(await page.locator('#interface-overview-nucleic').count(),0);
 assert.equal(await page.locator('#interface-overview-pairs').count(),0);
  assert.equal(await page.locator('#interface-overview-stacks').count(),0,'no nucleotides, no stack table');
  assert.equal(await page.locator('#interface-overview-helices').count(),0,'no nucleotides, no stem table');
 await mount(page,'io-dna');
 await page.click('#interface-overview-run');
 await page.waitForSelector('#interface-overview-nucleic',{timeout:20000});
 assert.deepEqual(await page.locator('#interface-overview-nucleic tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent).join(' '))),['A ↔ B 2 1 1 4']);
 { const cells = await page.locator('#interface-overview-matrix tbody tr').evaluateAll(trs => trs.map(tr => [tr.children[0].textContent, ...[...tr.children].slice(1).map(td => td.textContent)]));
   assert.equal(cells.length, 1); assert.equal(cells[0][0], 'A↔B'); assert.ok(cells[0][1].endsWith(' Å²') && Number(cells[0][1].split(' ')[0]) > 0, cells[0].join(' | ')); assert.equal(cells[0].slice(2).join(' | '), `${cells[0][2]} | 2 | 2 | 0 | 否`); }
 assert.equal(await page.locator('#interface-bonds-matrix tbody tr[data-bond]').count(),4,'the detail card receives the same rows');
 assert.match(await text(page.locator('#interface-overview-card')),/核酸链上的核苷酸也计入/);
 await page.locator('#interface-overview-card').screenshot({path:path.join(artifacts,'interface-overview-nucleic.png')});
 checks.push('protein-nucleic acid contacts are listed per chain pair in the overview; a protein-only structure shows no such table','the area table of the overview includes nucleic-acid chains and excludes isolated nucleotides');
 // 6c. A real protein-DNA structure end to end (1ZAA): three interfaces, two of them protein-DNA; clicking a row highlights residues of both chains in the 3D viewer.
 { await mount(page,'io-zaa');await run(page);
  const found=await rows(page).evaluateAll(trs=>trs.map(tr=>[tr.children[0].textContent.replace(/\s+/g,''),...[...tr.children].slice(1,3).map(td=>td.textContent.trim())]));
  assert.deepEqual(found,[['C↔A','944 Å²','30'],['C↔B','491 Å²','22'],['A↔B','488 Å²','20']],'largest first; interface residues bury 15 A^2 or more, so fewer than the area card counts');
  assert.equal(await text(page.locator('[data-stat="interfaces"] b')),'3');
  { const boxes=await page.evaluate(()=>{const r=id=>{const b=document.querySelector(id).getBoundingClientRect();return [Math.round(b.left),Math.round(b.width),Math.round(b.bottom)];};return {table:r('#interface-overview-matrix'),notes:r('#interface-overview-nucleic'),net:r('.io-network')};});
    assert.ok(boxes.table[1]>400&&boxes.notes[1]>400,'tables use the wide column next to the network diagram: '+JSON.stringify(boxes));
    assert.ok(boxes.notes[2]>boxes.table[2]&&boxes.table[0]>=boxes.net[0]+boxes.net[1],'the nucleic-acid table sits below the area table, to the right of the diagram'); }
  assert.deepEqual(await page.locator('#interface-overview-nucleic tbody tr').evaluateAll(trs=>trs.map(tr=>tr.children[0].textContent.replace(/\s+/g,' '))),['A ↔ C','B ↔ C']);
  { const cells=await page.locator('#interface-overview-pairs tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim())));
    assert.deepEqual(cells.map(c=>c.slice(0,5)),[['A ↔ B','10','0','0','10']],JSON.stringify(cells)); assert.ok(cells[0][5].includes('G A2 – C B11')&&cells[0][5].includes('还有 2 个'),cells[0].join());
    const box=await page.locator('#interface-overview-pairs').evaluate(t=>{const b=t.getBoundingClientRect();return [Math.round(b.left),Math.round(b.width)];});
    assert.ok(box[1]>400,'the base-pair table uses the wide column: '+box);
    assert.deepEqual(await page.locator('#interface-overview-pairs li').evaluateAll(items=>items.map(li=>li.textContent)),['G A2 – C B11 · cWW','C A3 – G B10 · cWW','G A4 – C B9 · cWW','T A5 – A B8 · cWW','G A6 – C B7 · cWW','G A7 – C B6 · cWW','G A8 – C B5 · cWW','C A9 – G B4 · cWW','还有 2 个'],'eight pairs listed with their Leontis–Westhof class, the rest summarised');
  // The detail card lists every hydrogen bond of every base pair (DSSR lists them bond by bond), after the protein-nucleic acid contacts.
  { const bondRows=await page.locator('#interface-bonds-matrix tbody tr[data-bond]').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim()).join(' | ')));
    assert.equal(bondRows.length,55,'19 protein-DNA contacts + 36 bonds of 10 base pairs (the amino group of each G gives two)'); assert.equal(bondRows.filter(r=>r.startsWith('配对氢键')).length,36);
    assert.ok(['配对氢键 | DG A2 ↔ DC B11 | O6–N4 | 2.87 | —','配对氢键 | DG A2 ↔ DC B11 | N1–N3 | 2.79 | —','配对氢键 | DG A2 ↔ DC B11 | N2–O2 | 2.59 | —'].every(row=>bondRows.includes(row)),'the three hydrogen bonds of a G-C pair: '+bondRows.slice(19,23).join(' / '));
    assert.ok(bondRows.includes('配对氢键 | DT A11 ↔ DA B2 | O4–N6 | 2.81 | —')&&bondRows.filter(r=>r.includes('DT A11 ↔ DA B2')).length===2,'the atoms follow the residue pair: O4 of A11, N6 of B2');

    assert.equal(await text(page.locator('[data-stat="base-pair"] b')),'36');
    await page.locator('#interface-bonds-matrix tbody tr[data-bond="19"]').click();
    assert.equal(await page.evaluate(()=>state.interfaceBondLines),1,'a pair bond draws its highlight line');
    await page.click('#interface-bonds-clear'); assert.equal(await page.evaluate(()=>state.interfaceBondLines),0,'the bond highlight is cleared before the overview highlights below'); }
  // Each base pair counts as one polar contact of its chain pair; a listed pair highlights its two nucleotides in 3D, like a row of the summary table.
  assert.deepEqual(await rows(page).evaluateAll(trs=>trs.map(tr=>tr.children[4].textContent)),['11','4','10'],'the ten base pairs are the polar contacts of the DNA-DNA pair');
  const firstPair=page.locator('#interface-overview-pairs li[data-pair="0"]');
  await firstPair.click(); await page.waitForFunction(()=>state.interfaceOverviewResidues===2,null,{timeout:8000});
  assert.deepEqual(await highlighted(page),{sticks:['A:2','B:11'],count:2}); assert.equal(await firstPair.getAttribute('aria-current'),'true');
  await page.locator('#interface-overview-pairs').screenshot({path:path.join(artifacts,'interface-overview-pairs.png')});
  await firstPair.focus(); await page.keyboard.press('Space'); await page.waitForFunction(()=>state.interfaceOverviewResidues===0,null,{timeout:8000}); assert.equal(await firstPair.getAttribute('aria-current'),null);
  await rows(page).first().click(); await page.waitForFunction(()=>state.interfaceOverviewResidues===30,null,{timeout:8000});
  await firstPair.click(); await page.waitForFunction(()=>state.interfaceOverviewResidues===2,null,{timeout:8000}); assert.equal(await rows(page).first().getAttribute('aria-current'),null,'a pair and a chain pair are not highlighted together');
  await page.click('#interface-overview-clear'); await page.waitForFunction(()=>state.interfaceOverviewResidues===0,null,{timeout:8000});
  assert.match(await page.locator('#interface-overview-pairs').evaluate(t=>t.parentElement.previousElementSibling.textContent),/非经典.*计入上表的极性接触.*点击一个配对/); }
  // Base stacks: one row per chain (its neighbouring nucleotides) and per chain pair, at most eight stacks listed; a listed stack highlights its two nucleotides.
  { const cells=await page.locator('#interface-overview-stacks tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim())));
    assert.deepEqual(cells.map(c=>c.slice(0,4)),[['A ↔ A','10','0','10'],['A ↔ B','0','2','2'],['B ↔ B','10','0','10']],JSON.stringify(cells));
    assert.match(cells[0][4],/^A A1 – G A2 \(2\.1 Å²\)/,cells[0][4]); assert.ok(cells[0][4].includes('还有 2 个')&&!cells[1][4].includes('还有'),cells.map(c=>c[4]).join(' / '));
    const box=await page.locator('#interface-overview-stacks').evaluate(t=>{const b=t.getBoundingClientRect();return [Math.round(b.left),Math.round(b.width)];});
    assert.ok(box[1]>400&&box[0]>=await page.locator('#interface-overview-pairs').evaluate(t=>Math.round(t.getBoundingClientRect().left)),'the stack table sits in the wide column under the pair table: '+box);
    assert.equal(await page.locator('#interface-overview-stacks li[data-stack]').count(),18,'8 + 2 + 8 stacks listed');
    const firstStack=page.locator('#interface-overview-stacks li[data-stack="0"]');
    await firstStack.click(); await page.waitForFunction(()=>state.interfaceOverviewResidues===2,null,{timeout:8000});
    assert.deepEqual(await highlighted(page),{sticks:['A:1','A:2'],count:2}); assert.equal(await firstStack.getAttribute('aria-current'),'true');
    assert.equal(await page.locator('#interface-overview-pairs li[data-pair="0"]').getAttribute('aria-current'),null,'a stack and a pair are not highlighted together');
    await page.locator('#interface-overview-stacks').screenshot({path:path.join(artifacts,'interface-overview-stacks.png')});
    await firstStack.focus(); await page.keyboard.press('Enter'); await page.waitForFunction(()=>state.interfaceOverviewResidues===0,null,{timeout:8000}); assert.equal(await firstStack.getAttribute('aria-current'),null,'Enter toggles the highlight off');
    assert.match(await page.locator('#interface-overview-stacks').evaluate(t=>t.parentElement.previousElementSibling.textContent),/碱基堆积.*3DNA.*点击一个堆积/); }
  // Stems and helices: one row per array of stacked base pairs; a row highlights every nucleotide of the two strands' regions.
  { const cells=await page.locator('#interface-overview-helices tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim())));
    assert.deepEqual(cells,[['A 2–11 ↔ B 2–11','10','茎']],JSON.stringify(cells));
    const stem=page.locator('#interface-overview-helices li[data-helix="0"]');
    await stem.click(); await page.waitForFunction(()=>state.interfaceOverviewResidues===20,null,{timeout:8000});
    { const lit=await highlighted(page); assert.equal(lit.count,20); assert.deepEqual([...lit.sticks].sort(),['A','B'].flatMap(c=>Array.from({length:10},(_,k)=>c+':'+(k+2))).sort(),JSON.stringify(lit.sticks)); }
    assert.equal(await stem.getAttribute('aria-current'),'true'); assert.equal(await page.locator('#interface-overview-stacks li[data-stack="0"]').getAttribute('aria-current'),null,'a stem and a stack are not highlighted together');
    await page.locator('#interface-overview-helices').screenshot({path:path.join(artifacts,'interface-overview-helices.png')});
    await stem.focus(); await page.keyboard.press('Space'); await page.waitForFunction(()=>state.interfaceOverviewResidues===0,null,{timeout:8000}); assert.equal(await stem.getAttribute('aria-current'),null);
    assert.match(await page.locator('#interface-overview-helices').evaluate(t=>t.parentElement.previousElementSibling.textContent),/螺旋区与茎.*DSSR.*点击一段/); }
  await rows(page).first().click();
  const shown=await page.evaluate(()=>state.interfaceOverviewResidues);
  assert.equal(shown,30,'30 interface residues styled in the viewer, protein and DNA');
  await page.screenshot({path:path.join(artifacts,'interface-overview-1zaa.png')}); }
 checks.push('1ZAA end to end: three chain pairs with areas, two protein-DNA contact rows, the ten base pairs of the DNA as its polar contacts and their 36 hydrogen bonds in the detail card, the base stacks per chain, a pair, a stack and the stem highlighted in 3D by mouse and keyboard, the largest interface highlighted in 3D');
  assert.equal(await page.locator('#interface-overview-triplets').count(),0,'DNA without triplets shows no triplet table');
  // Base triplets (DSSR multiplets) on a real RNA (1Y26; the card asks for two chains, the file has one): one row each, a click highlights its three nucleotides. The RNA files are read through jobs that name two chains for that reason.
  { await mount(page,'io-rna');await page.click('#interface-overview-run');await page.waitForSelector('#interface-overview-triplets',{timeout:20000});
    assert.equal(await page.locator('#interface-overview-matrix').count(),0); assert.match(await page.locator('#interface-overview-card .io-detail > p').first().textContent(),/只有一条链，没有链间界面/); assert.equal(await page.locator('#interface-overview-pairs').count(),1,'the base-pair tables follow');
    const cells=await page.locator('#interface-overview-triplets tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim())));
    assert.deepEqual(cells,[['A X21 – C X50 – U X75','2'],['A X23 – G X46 – C X53','2'],['U X34 – G X37 – C X61','2'],['U X34 – C X61 – A X65','2'],['G X38 – C X60 – A X66','2']],JSON.stringify(cells));
    assert.equal(await page.locator('#interface-overview-helices li[data-helix="0"]').textContent(),'X 13–21, 49–50 ↔ X 75–83');
    assert.ok(!(await page.locator('#interface-overview-helices').textContent()).includes('同轴堆积'),'a helix of one stem is not a coaxial stack');
    const triplet=page.locator('#interface-overview-triplets li[data-triplet="1"]');
    await triplet.click(); await page.waitForFunction(()=>state.interfaceOverviewResidues===3,null,{timeout:8000});
    assert.deepEqual((await highlighted(page)).sticks.sort(),['X:23','X:46','X:53']); assert.equal(await triplet.getAttribute('aria-current'),'true');
    await page.locator('#interface-overview-triplets').screenshot({path:path.join(artifacts,'interface-overview-triplets.png')});
    await triplet.focus(); await page.keyboard.press('Enter'); await page.waitForFunction(()=>state.interfaceOverviewResidues===0,null,{timeout:8000}); assert.equal(await triplet.getAttribute('aria-current'),null,'Enter toggles the highlight off');
    assert.match(await page.locator('#interface-overview-triplets').evaluate(t=>t.parentElement.previousElementSibling.textContent),/碱基三联体.*DSSR.*点击一个三联体/); }
  // A helix that holds two stems is a coaxial stack (1EHZ: the acceptor stem stacks on the T stem).
  { await mount(page,'io-ehz');await page.click('#interface-overview-run');await page.waitForSelector('#interface-overview-triplets',{timeout:20000});
    const cells=await page.locator('#interface-overview-helices tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(td=>td.textContent.replace(/\s+/g,' ').trim())));
    assert.deepEqual(cells.map(c=>c.slice(1)),[['13','螺旋（同轴堆积）'],['7','茎'],['6','螺旋'],['5','茎'],['4','茎'],['4','茎']],JSON.stringify(cells));
    assert.equal(cells[0][0],'A 1–7, 49–54 ↔ A 58–72');
    assert.deepEqual((await page.locator('#interface-overview-triplets tbody tr').evaluateAll(trs=>trs.map(tr=>tr.children[0].textContent.replace(/\s+/g,' ').trim()))),['A A9 – U A12 – A A23','C A13 – G A22 – g A46']);
    await page.locator('#interface-overview-helices li[data-helix="0"]').click(); await page.waitForFunction(()=>state.interfaceOverviewResidues===28,null,{timeout:8000});
    await page.locator('#interface-overview-triplets li[data-triplet="1"]').click(); await page.waitForFunction(()=>state.interfaceOverviewResidues===3,null,{timeout:8000});
    // Secondary structure in dot-bracket notation: the dbn of DSSR, a click downloads the .dbn file.
    { const lines=await page.locator('#interface-overview-structure code').evaluateAll(nodes=>nodes.map(node=>node.textContent));
    assert.deepEqual(lines,['GCGGAUUUAgCUCAGuuGGGAGAGCgCCAGAcUgAAgAPcUGGAGgUCcUGUGtPCGaUCCACAGAAUUCGCACCA','(((((((..((((.....[..)))).((((.........)))).....(((((..]....))))))))))))....']);
    assert.match(await page.locator('#interface-overview-structure').evaluate(node=>node.previousElementSibling.previousElementSibling.textContent),/点括号记法.*共 21 对；.*& 分隔。 有 1 对与另一对交叉，是假结，记作 \[\]、\{\}、<>（按交叉的阶数）。$/);
    assert.equal(await page.locator('#interface-overview-structure').getAttribute('data-name'),'io-ehz.dbn');
    assert.doesNotMatch(await page.locator('#interface-overview-card').textContent(),/\/\//,'no code comment is rendered as text');
    await page.locator('#interface-overview-structure').evaluate(node=>node.scrollIntoView({block:'center'})); await page.locator('#interface-overview-card').screenshot({path:path.join(artifacts,'interface-overview-structure.png')});
    assert.equal(await page.locator('#interface-overview-structure-download').getAttribute('download'),'io-ehz.dbn');
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#interface-overview-structure-download')]);
    const stream=await download.createReadStream(); let text=''; for await (const chunk of stream) text+=chunk;
    assert.equal(text,'>io-ehz nts=76 [whole]\n'+lines[0]+'\n'+lines[1]+'\n'); }
    { const lit=await highlighted(page); assert.deepEqual(lit.sticks.sort(),['A:13','A:22','A:46']); assert.equal(await page.locator('#interface-overview-helices li[data-helix="0"]').getAttribute('aria-current'),null,'a triplet and a helix are not highlighted together'); }
    assert.equal(await page.locator('#interface-overview-pairs tbody tr').evaluateAll(trs=>trs[0].children[1].textContent),'20');
    // Leontis–Westhof classes (DSSR on 1EHZ): the canonical pairs and the imino G26–A44 are cWW, U8–A14 and 5MU54–1MA58 reverse Hoogsteen tWH, A9–A23 tHH, G15–C48 tWW, G22–7MG46 trans; 2MG10–G45 and OMC32–A38 are DSSR's cHS and c.W, here one open edge each (the corner atoms).
    assert.deepEqual(await page.locator('#interface-overview-pairs li[data-pair]').evaluateAll(items=>items.map(li=>li.textContent)),['G A1 – C A72 · cWW','C A2 – G A71 · cWW','G A3 – C A70 · cWW','G A4 – U A69 · cWW','A A5 – U A68 · cWW','U A6 – A A67 · cWW','U A7 – A A66 · cWW','U A8 – A A14 · tWH'],'the eight listed pairs carry their class, the reverse Hoogsteen U8–A14 among them');
    assert.equal(await page.locator('#interface-overview-pairs .io-lw-counts').textContent(),'cWW 22 · tWH 3 · cS. 2 · tHH 1 · tW. 1 · tWW 1','every pair of the chain pair is counted by class, most first');
    assert.equal(await page.locator('#interface-overview-pairs .io-lw-counts').evaluate(el=>el.closest('table').id),'interface-overview-pairs');
    assert.match(await page.locator('#interface-overview-pairs li[data-pair="7"]').getAttribute('title'),/；tWH：Leontis–Westhof 分类.*（反向 Hoogsteen）/);
    // every pair of the file, the ones past the eight listed too: the pure module on the 1EHZ fixture
    { const atoms=files['io-ehz/structure'].split('\n').filter(line=>/^(ATOM|HETATM)/.test(line)).map(line=>({name:line.slice(12,16).trim(),resn:line.slice(17,20).trim(),chain:line.slice(21,22),resi:+line.slice(22,26),xyz:[+line.slice(30,38),+line.slice(38,46),+line.slice(46,54)]}));
      const pairs=require(path.join(root,'web/base-pair-core.js')).compute(atoms).rows, key=row=>row.first.resn+row.first.resi+'-'+row.second.resn+row.second.resi;
      assert.equal(pairs.filter(pair=>pair.lw==='cWW').length,22,'DSSR: 21 canonical pairs and the imino M2G26-A44 are cWW');
      assert.deepEqual(Object.fromEntries(pairs.filter(pair=>pair.lw!=='cWW').map(pair=>[key(pair),pair.lw])),{'U8-A14':'tWH','A9-A23':'tHH','2MG10-G45':'cS.','G15-C48':'tWW','G18-PSU55':'tW.','G22-7MG46':'tWH','OMC32-A38':'cS.','5MU54-1MA58':'tWH'});
      assert.equal(pairs.some(pair=>!pair.lw),false,'every pair with C1\' atoms has a class'); }
    checks.push('Leontis–Westhoff class beside every listed base pair (1ZAA eight cWW; 1EHZ tWH, tHH, tWW and the open-edge cases)'); }
 // 7. Empty file refuses; mmCIF input and a ranked sample's own file work; result cached per structure.
 await mount(page,'io-empty');
 assert.match(await runExpectingError(page),/没有可分析的重原子/);
 await mount(page,'io-cif');await run(page);
 assert.equal(await rows(page).count(),4);
 await mount(page,'io-models');
 await page.evaluate(()=>{switchViewerModel(1);});
 await page.waitForFunction(()=>state.modelIndex===1,null,{timeout:8000});
 await run(page);
 assert.equal(await rows(page).count(),4);
 assert.ok(fetched['io-models/samples/1']>=1);
 await mount(page,'io-a');
 assert.equal(await rows(page).count(),4,'cached summary is restored without recomputing');
 assert.equal(await page.locator('#interface-bonds-matrix tbody tr[data-bond]').count(),2);
 checks.push('empty file refuses; mmCIF parses; ranked samples use their own file; results cached per structure');

 // 8. Pure anchors for the join.
 const pure=await page.evaluate(({dnaPdb,wobblePdb})=>{
  const api=window.FoldspaceInterfaceOverview,ok=[],fail=[];
  const chk=(name,cond,...info)=>{(cond?ok:fail).push(info.length?name+' '+JSON.stringify(info):name);};
  const area={pairs:[{first:'A',second:'B',area:950,polar:.4,residues:[{resn:'ALA',chain:'A',resi:1,buried:40},{resn:'LEU',chain:'B',resi:2,buried:15},{resn:'GLY',chain:'A',resi:3,buried:14.9}]},{first:'B',second:'C',area:299.9,polar:0,residues:[]},{first:'A',second:'C',area:1,polar:0,residues:[{resn:'ALA',chain:'C',resi:9,buried:16}]}],chains:['A','B','C'],truncated:false};
  const bonds={rows:[{type:'salt',first:{chain:'B',resi:2},second:{chain:'C',resi:5}},{type:'salt',first:{chain:'C',resi:5},second:{chain:'B',resi:2}},{type:'polar',first:{chain:'A',resi:1},second:{chain:'B',resi:2}}]};
  const basePairs=[{type:'wc',first:{chain:'B',resi:2},second:{chain:'A',resi:1}},{type:'wobble',first:{chain:'A',resi:1},second:{chain:'B',resi:3}}];
  const clash={rows:[{first:{chain:'A',resi:1},second:{chain:'A',resi:4}},{first:{chain:'C',resi:5},second:{chain:'B',resi:2}},{first:{chain:'A',resi:1},second:{chain:'B',resi:2}}]};
  const s=api.summarize({area,bonds,clash,chainSasa:{A:900,B:400,C:100}});
  chk('300 A^2 is an interface, 299.9 is not',s.edges[0].isInterface===true&&s.edges[1].isInterface===false&&s.interfaces===1,s.edges.map(e=>e.isInterface));
  chk('15 A^2 is an interface residue, 14.9 is not',s.edges[0].residues===2&&s.edges[0].residueList.length===2,s.edges[0].residues);
  chk('salt / polar / clash counts join on the unordered chain pair',s.edges[0].salt===0&&s.edges[0].polar===1&&s.edges[0].clashes===1&&s.edges[1].salt===2&&s.edges[1].clashes===1&&s.edges[2].clashes===0,[s.edges[0].salt,s.edges[0].polar,s.edges[0].clashes,s.edges[1].salt]);
  const withPairs=api.summarize({area,bonds,clash,chainSasa:{},basePairs});
  chk('each base pair counts as one polar contact of its chain pair, both row directions',withPairs.edges[0].polar===3&&withPairs.edges[1].polar===0&&withPairs.edges[2].polar===0,[withPairs.edges.map(e=>e.polar)]);
  chk('base pairs of one chain stay out of every pair',api.summarize({area,bonds,clash,chainSasa:{},basePairs:[{type:'wc',first:{chain:'A',resi:1},second:{chain:'A',resi:9}}]}).edges.map(e=>e.polar).join()==='1,0,0'&&api.summarize({area,bonds,clash,chainSasa:{},basePairs:[{type:'wc',first:{chain:'A',resi:1},second:{chain:'A',resi:9}}]}).edges.map(e=>e.polar).join()==='1,0,0'&&api.summarize({area,bonds,clash,chainSasa:{}}).edges.map(e=>e.polar).join()==='1,0,0');
  chk('same-chain clashes stay out of every pair',s.edges.every(e=>e.clashes<2));
  chk('nodes carry chain SASA and interface count',JSON.stringify(s.nodes.map(n=>[n.chain,n.sasa,n.interfaces]))===JSON.stringify([['A',900,1],['B',400,1],['C',100,0]]),s.nodes);
  chk('edge order and maximum follow the area result',s.maxArea===950&&s.edges[2].area===1);
  chk('defaults are the ChimeraX ones',s.areaCutoff===300&&s.residueCutoff===15);
  const contact=(fc,fr,sc,src,type)=>({type,first:{chain:fc,resi:fr},second:{chain:sc,resi:src},atoms:'',distance:3});
  const byPair=api.nucleicByPair({rows:[contact('A',1,'B',4,'phosphate'),contact('B',7,'A',2,'base'),contact('A',2,'B',7,'phosphate-h'),contact('C',3,'B',5,'base'),contact('A',2,'B',7,'phosphate')]});
  chk('nucleicByPair: one record per unordered chain pair, both row directions, most contacts first',JSON.stringify(byPair)==='[{"first":"A","second":"B","phosphate":2,"phosphateH":1,"base":1,"total":4},{"first":"B","second":"C","phosphate":0,"phosphateH":0,"base":1,"total":1}]',byPair);
  chk('nucleicByPair: nothing in, nothing out',api.nucleicByPair(null).length===0&&api.nucleicByPair({rows:[]}).length===0);
  { const list = window.FoldspaceInterfaceBonds.parseHeavyAtoms(dnaPdb, 'pdb', window.FoldspaceInterfaceBonds.NUCLEIC), area = window.FoldspaceInterfaceArea;
    const sasa = chains => area.sasaPerAtom(list.filter(a => [].concat(chains).includes(a.chain))).reduce((t, v) => t + v, 0);
    const withNucleic = area.compute(list, {nucleic:true}), aminoOnly = list.filter(a => !/^D?[ACGUTI]$/.test(a.resn));
    chk('buried area with nucleic chains: A and B, not the isolated nucleotide C; one pair', JSON.stringify(withNucleic.chains) === '["A","B"]' && withNucleic.pairs.length === 1, withNucleic.chains);
    chk('buried area of the protein-nucleic pair equals half the area the two chains bury together', Math.round(withNucleic.pairs[0].area) === Math.round((sasa('A') + sasa('B') - sasa(['A','B'])) / 2) && sasa('A') + sasa('B') > sasa(['A','B']), withNucleic.pairs[0].area);
    chk('a nucleic-acid chain alone is analysable with the option and refused without it', area.compute(list.filter(a => a.chain === 'B'), {nucleic:true}).chains[0] === 'B' && (() => { try { area.compute(list.filter(a => a.chain === 'B')); return false; } catch { return true; } })());
    chk('the amino-acid atoms give the same result with and without the option', JSON.stringify(area.compute(aminoOnly, {nucleic:true})) === JSON.stringify(area.compute(aminoOnly))); }
  { const bp=window.FoldspaceBasePairs, parse=text=>window.FoldspaceInterfaceBonds.parseHeavyAtoms(text,'pdb',window.FoldspaceInterfaceBonds.NUCLEIC);
    const at=(name,resn,chain,resi)=>({name,resn,chain,resi,xyz:[0,0,0]}), flat=bp.hydrogenBonds([{type:'wc',first:at('N4','DC','B',11),second:at('N6','DG','A',2),bonds:[{donor:'N6',acceptor:'O4',distance:2.8,onSecond:true,donorAtom:at('N6','DG','A',2),acceptorAtom:at('O4','DC','B',11)},{donor:'N1',acceptor:'N3',distance:2.9,onSecond:false,donorAtom:at('N3','DC','B',11),acceptorAtom:at('N1','DG','A',2)}]}]);
    chk('hydrogenBonds: one row per bond, atoms in the order of the residue pair',flat.length===2&&flat.every((r,k)=>r.type==='base-pair'&&r.pair==='wc'&&r.first.resn==='DC'&&r.first.chain==='B'&&r.second.resn==='DG'&&r.distance===[2.8,2.9][k]&&r.first.xyz.length===3)&&flat[0].atoms==='O4–N6'&&flat[1].atoms==='N3–N1',flat);
    chk('hydrogenBonds: nothing in, nothing out',bp.hydrogenBonds([]).length===0&&bp.hydrogenBonds(null||[]).length===0);
    chk('a bond names the atom of the first-listed nucleotide first, the amino group of the G gives a second bond',bp.hydrogenBonds(bp.compute(parse(wobblePdb)).rows).map(r=>r.atoms).join()==='N1–O2,N2–O2'&&bp.hydrogenBonds(bp.compute(parse(wobblePdb)).rows).every(r=>r.first.chain==='X'&&r.second.chain==='Y'&&r.second.name==='O2')); }
  { const bp=window.FoldspaceBasePairs, parse=text=>window.FoldspaceInterfaceBonds.parseHeavyAtoms(text,'pdb',window.FoldspaceInterfaceBonds.NUCLEIC);
    const gu=bp.compute(parse(wobblePdb));
    chk('a G-U pair with a wobble hydrogen bond is a wobble pair, on two chains',gu.total===1&&gu.wobble===1&&gu.rows[0].type==='wobble'&&gu.rows[0].first.chain==='X'&&gu.rows[0].second.chain==='Y'&&gu.rows[0].bonds.length===2&&gu.rows[0].bonds[0].donor==='N1'&&gu.rows[0].bonds[0].acceptor==='O2'&&gu.rows[0].bonds[1].donor==='N2'&&gu.rows[0].bonds[1].acceptor==='O2'&&gu.rows[0].bonds.every(b=>b.distance<3.5),gu.rows);
    chk('byPair: one record per chain pair',JSON.stringify(gu.byPair.map(p=>[p.first,p.second,p.wc,p.wobble,p.total]))==='[["X","Y",0,1,1]]',gu.byPair);
    chk('no nucleotides, no pairs',bp.compute([]).total===0&&bp.compute(null).total===0);
    chk('a nucleotide is never paired with itself',bp.compute(parse(wobblePdb).map(a=>({...a,chain:'X'}))).rows.every(r=>r.first.resi!==r.second.resi)&&bp.compute(parse(wobblePdb).map(a=>({...a,chain:'X'}))).total===1);
    chk('the criteria are exported',bp.HB_CUTOFF===3.5&&bp.SEPARATION===2.5&&bp.ANGLE===65); }
  const custom=api.summarize({area,bonds,clash,chainSasa:{}},{areaCutoff:100,residueCutoff:1});
  chk('cutoffs are adjustable',custom.interfaces===2&&custom.edges[2].residues===1);
  const bare=api.summarize({area});
  chk('missing bonds and clash results count as zero',bare.edges.every(e=>e.salt===0&&e.polar===0&&e.clashes===0));
  let thrown='';try{api.summarize({});}catch(error){thrown=error.message;}
  chk('missing area result is refused',thrown==='缺少界面面积结果',thrown);
  return {ok,fail};
 },{dnaPdb,wobblePdb});
 assert.deepEqual(pure.fail,[],'pure join anchors');
 checks.push(`pure join: ${pure.ok.length} anchors`);

 assert.deepEqual(errors,[],'page errors');
 const report={checks,passed:checks.length,pageErrors:errors,pureAnchors:pure.ok.length};
 await fsp.writeFile(path.join(artifacts,'interface-overview-browser-verification.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
