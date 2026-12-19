/* Ligands and their binding residues — pure functions, no DOM.
   A ligand is every residue that is neither a standard amino acid, nor
   water, nor a nucleotide that forms a nucleic-acid chain (small molecules,
   ions, single nucleotides such as AMP, glycans). Its binding residues
   are the polymer residues (amino acids, chain-forming nucleotides) with any heavy atom within `cutoff` of any
   ligand heavy atom — the ChimeraX `select zone <ligand> <cutoff>
   residues true` rule: a residue counts as soon as one of its atoms is in
   the zone. The default 4.0 A is a common pocket definition and is a
   setting, not a physical constant. Only heavy atoms are considered.
   Ligand burial follows the measure used to judge docking poses and
   fragment hits: the share of the ligand's own solvent-accessible surface
   that the rest of the structure covers (1 minus its area in the complex
   over its area in isolation), by Shrake-Rupley with a 1.4 A probe.
   Polar contacts follow the distance criterion PLIP uses for hydrogen
   bonds (Protein-Ligand Interaction Profiler, Salentin et al. 2015):
   a ligand N, O or S within 3.5 A of a protein N or O (or a cysteine S).
   Hydrogens are not placed and ligand chemistry is not perceived, so
   each pair is a hydrogen-bond candidate, not an assigned bond.
   Hydrophobic contacts and pi-stacking follow PLIP as well: carbons
   bonded only to carbon or hydrogen within 4.0 A, and an aromatic protein
   ring (Phe, Tyr, His, Trp) against a planar ligand ring with ring centres
   0.5-5.5 A apart, either parallel (normals within 30 deg) or T-shaped
   (60-120 deg), offset in the ring plane by at most 2.0 A. Ligand
   aromaticity is approximated by planarity and the absence of an
   exocyclic double bond. A cation-pi entry is the side-chain nitrogen
   centroid of an Arg, Lys or His within 6.0 A of a ligand ring centre.
   Salt bridges follow PLIP as well: the centre of a charged ligand
   group (carboxylate, guanidine, amine, quaternary ammonium, phosphate,
   sulfonate) against the centre of the charge of an oppositely charged
   Arg, Lys, His, Asp or Glu side chain, 0.5-5.5 A apart. A halogen bond
   is a ligand Cl, Br, I or F on a single carbon within 4.0 A of a protein
   N, O or S that has one heavy neighbour, with C-X...A within 30 deg of
   165 deg and Y-A...X within 30 deg of 120 deg. A metal ion counts as a
   ligand; its complex is every side-chain O of Asp, Glu, Ser, Thr, Tyr,
   side-chain N of His, side-chain S of Cys, backbone O and water O within
   3.0 A, with the best-fitting coordination geometry. Bonds in the ligand are
   inferred from distances and hydrogens are absent, so an amine is a
   nitrogen with three or four heavy neighbours out of a ring and away
   from multiple bonds, which does not tell whether it is protonated.
   In the browser the module exposes window.FoldspaceLigand. */
(function (root, factory) {
  const lib = factory(root.FoldspaceInterfaceBonds);
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.FoldspaceLigand = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (bonds) {
  'use strict';
  const CUTOFF = 4, POLAR_CUTOFF = 3.5, MAX_LIGANDS = 200, MAX_ATOMS = 3000;
  const AMINO = new Set(['ALA','ARG','ASN','ASP','CYS','GLN','GLU','GLY','HIS','ILE','LEU','LYS','MET','PHE','PRO','SER','THR','TRP','TYR','VAL']);
  const WATER = new Set(['HOH','WAT','DOD','H2O']);
  const NUCLEOTIDE = new Set(['A','C','G','U','I','DA','DC','DG','DT','DI']); // standard RNA and DNA residues; a modified one (MSE-like) stays a ligand
  const PROBE = 1.4, POINTS = 92, MAX_BURIAL_ATOMS = 6000, POLAR_PAIRS = 25e6;
  const POLAR = new Set(['N', 'O', 'S']), BACKBONE = new Set(['N', 'O', 'OXT']);
  const CATION_DISTANCE = 6.0, CATION = {LYS: ['NZ'], ARG: ['NE', 'NH1', 'NH2'], HIS: ['ND1', 'NE2']}; // PLIP pication
  const COVALENT_MAX = 1.8, HYDROPHOBIC_CUTOFF = 4.0, HYDROPHOBIC_MIN = 0.5, BOND_SLOP = 0.4, MAX_GROUP_ATOMS = 3000; // PLIP hydrophobic_contacts
  const COVALENT = {H: .31, C: .76, N: .71, O: .66, F: .57, P: 1.07, S: 1.05, CL: 1.02, SE: 1.20, BR: 1.20, I: 1.39}; // Cordero 2008
  const RADII = {H: 1.20, C: 1.70, N: 1.55, O: 1.52, F: 1.47, P: 1.80, S: 1.80, CL: 1.75, BR: 1.85, I: 1.98, OTHER: 1.80}; // Bondi; other elements 1.80
  const TWO_LETTER = new Set(['CA', 'CL', 'BR', 'FE', 'ZN', 'MN', 'MG', 'CU', 'NI', 'CO', 'SE', 'HG', 'SN', 'PT', 'AU', 'AG', 'CD', 'SB', 'BA', 'CS', 'SR', 'CR', 'PD', 'IR', 'AS']);
  const distance = (a, b) => Math.hypot(a.xyz[0]-b.xyz[0], a.xyz[1]-b.xyz[1], a.xyz[2]-b.xyz[2]);
  const heavy = (name, element) => element ? element.toUpperCase() !== 'H' : !/^\d*H\d*[ABGDEZ]?\d*$/i.test(name);

  // Every heavy atom of the first model, alternate location A / blank only,
  // amino acids and everything else alike. PDB fixed columns or mmCIF.
  function parseAtoms(text, format) {
    const out = [], rows = String(text || '').split('\n');
    const put = (name, resn, chain, resi, xyz, element) => {
      if (Number.isInteger(resi) && xyz.every(Number.isFinite) && heavy(name, element)) out.push({name, resn, chain: chain || 'A', resi, xyz, element: element.toUpperCase()});
    };
    if (format === 'cif' || format === 'mmcif') {
      for (let i = 0; i < rows.length; i++) {
        if (rows[i].trim() !== 'loop_') continue;
        const tags = [];
        let j = i + 1;
        while (j < rows.length && rows[j].trim().startsWith('_')) tags.push(rows[j++].trim());
        if (!tags.includes('_atom_site.label_atom_id')) { i = j; continue; }
        const col = name => tags.indexOf(name), model = col('_atom_site.pdbx_PDB_model_num'), alt = col('_atom_site.label_alt_id'), symbol = col('_atom_site.type_symbol');
        const atom = col('_atom_site.label_atom_id'), comp = col('_atom_site.label_comp_id'), asym = Math.max(col('_atom_site.auth_asym_id'), col('_atom_site.label_asym_id')), seq = Math.max(col('_atom_site.auth_seq_id'), col('_atom_site.label_seq_id'));
        while (j < rows.length && rows[j].trim() && !rows[j].trim().startsWith('#')) {
          const tk = rows[j].trim().split(/\s+/); j++;
          if (model >= 0 && tk[model] !== '1') continue;
          if (alt >= 0 && tk[alt] !== '.' && tk[alt] !== 'A' && tk[alt] !== '?') continue;
          put(tk[atom], tk[comp], (tk[asym]||'').replace(/"/g, ''), parseInt(tk[seq], 10), [Number(tk[tags.indexOf('_atom_site.Cartn_x')]), Number(tk[tags.indexOf('_atom_site.Cartn_y')]), Number(tk[tags.indexOf('_atom_site.Cartn_z')])], symbol >= 0 ? tk[symbol] : '');
        }
        i = j;
      }
      return out;
    }
    for (const line of rows) {
      if (line.startsWith('ENDMDL')) break; // an ensemble files every model after the first; only the first is analysed
      if (!(line.startsWith('ATOM') || line.startsWith('HETATM'))) continue;
      if (line[16] !== ' ' && line[16] !== 'A') continue;
      put(line.substr(12, 4).trim(), line.substr(17, 3).trim(), (line[21] || 'A').trim(), parseInt(line.substr(22, 4), 10),
          [Number(line.substr(30, 8)), Number(line.substr(38, 8)), Number(line.substr(46, 8))], line.substr(76, 2).trim() || elementFromName(line.substr(12, 4), line.substr(17, 3).trim()));
    }
    return out;
  }

  // Element of an atom when the file gives none. Inside an amino acid a
  // name is read letter by letter (CA is the alpha carbon, not calcium).
  // Element from the four-character PDB atom name when the file gives none.
  // By the format's own convention a two-letter element starts in the first
  // column (ZN, FE, CD), a one-letter element in the second ( CA, CD1), and
  // a digit may shift either by one column (1HB, 1CL).
  function elementFromName(field, resn) {
    if (!/[A-Z]/.test(field[0])) {
      return /[0-9]/.test(field[0]) && TWO_LETTER.has(field.slice(1, 3)) ? field.slice(1, 3) : (field[1] || field[2] || 'C'); // 1CL is chlorine,  CA is carbon
    }
    const pair = field.slice(0, 2);
    const ion = (resn || '').trim().length > 0 && resn.trim().length <= 2; // a one- or two-letter residue is named after its element
    // CD1, CA2, CE3: atoms of an organic residue that share a prefix with an element.
    const organic = !ion && 'CNOSH'.includes(field[0]) && 'ABDEGHZ'.includes(field[1]) && !/[A-Z]/.test(field[2] || '');
    return /[A-Z]/.test(field[1] || '') && TWO_LETTER.has(pair) && !organic ? pair : field[0];
  }
  function elementOf(atom) {
    if (atom.element) return atom.element.toUpperCase();
    const letters = atom.name.replace(/[^A-Za-z]/g, '');
    // An organic atom such as CD2 or CA1 is not an element that shares its first two letters.
    if ((atom.resn || '').length > 2 && /^[CNOSH][ABDEGHZ](\d|$)/i.test(atom.name)) return letters[0].toUpperCase();
    const guess = (/^[0-9]/.test(atom.name) ? letters[0] : letters.slice(0, 2)).toUpperCase();
    return !AMINO.has(atom.resn) && TWO_LETTER.has(guess) ? guess : (guess[0] || 'C');
  }
  const radiusOf = atom => RADII[elementOf(atom)] ?? RADII.OTHER;

  // `n` points spread evenly over the unit sphere by a Fibonacci spiral.
  function spherePoints(n) {
    const golden = Math.PI * (3 - Math.sqrt(5)), points = [];
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + 0.5) / n, ring = Math.sqrt(Math.max(0, 1 - y * y)), phi = i * golden;
      points.push([Math.cos(phi) * ring, y, Math.sin(phi) * ring]);
    }
    return points;
  }

  // Shrake-Rupley area of every atom, any element, same mesh as the
  // solvent-accessibility card.
  function areas(atoms) {
    const mesh = spherePoints(POINTS), reach = atoms.map(atom => radiusOf(atom) + PROBE), out = new Array(atoms.length).fill(0);
    atoms.forEach((atom, i) => {
      const neighbours = [];
      for (let j = 0; j < atoms.length; j++) {
        const r = radiusOf(atoms[j]) + PROBE;
        if (j !== i && distance(atom, atoms[j]) < reach[i] + r) neighbours.push([atoms[j].xyz, r]);
      }
      let free = 0;
      for (const p of mesh) {
        const point = atom.xyz.map((value, k) => value + reach[i] * p[k]);
        if (neighbours.every(([xyz, r]) => Math.hypot(point[0] - xyz[0], point[1] - xyz[1], point[2] - xyz[2]) >= r)) free += 1;
      }
      out[i] = 4 * Math.PI * reach[i] * reach[i] * free / POINTS;
    });
    return out;
  }

  // Free area (`area`) and buried share (`buried`) of every non-amino,
  // non-water residue; null for both above the atom cap.
  const burials = new WeakMap(); // atom list -> Map(key -> entry)
  function burial(all) {
    const atoms = (all || []).filter(atom => !WATER.has(atom.resn));
    if (burials.has(atoms)) return burials.get(atoms);
    const result = new Map();
    const keyOf = atom => `${atom.chain}\u0000${atom.resi}\u0000${atom.resn}`;
    atoms.forEach(atom => {
      if (!AMINO.has(atom.resn) && !result.has(keyOf(atom))) result.set(keyOf(atom), {atoms: [], inComplex: 0, area: null, buried: null});
    });
    if (atoms.length <= MAX_BURIAL_ATOMS && result.size) {
      const complex = areas(atoms);
      atoms.forEach((atom, i) => {
        if (!AMINO.has(atom.resn)) { result.get(keyOf(atom)).atoms.push(atom); result.get(keyOf(atom)).inComplex += complex[i]; }
      });
      result.forEach(entry => {
        entry.area = areas(entry.atoms).reduce((sum, value) => sum + value, 0);
        entry.buried = entry.area ? Math.min(1, Math.max(0, 1 - entry.inComplex / entry.area)) : 0;
      });
    }
    burials.set(atoms, result);
    return result;
  }

  // Carbon atoms whose bonded neighbours are all carbon, PLIP's definition
  // of a hydrophobic atom, for one residue or one ligand. Bonds are not in
  // the file for most structures, so they are read from the coordinates:
  // two atoms of the group are bonded within the sum of their covalent
  // radii plus a slack. Hydrogens are not in the input and count as carbon
  // would, so a CH3 carbon stays hydrophobic.
  function hydrophobicCarbons(group) {
    const out = new Set();
    if (group.length > MAX_GROUP_ATOMS) return out;
    return new Set(group.filter(atom => {
      if (elementOf(atom) !== 'C') return false;
      // The backbone C and Cα of an amino acid always carry O or N, also when a neighbour is missing.
      if (AMINO.has(atom.resn) && (atom.name === 'C' || atom.name === 'CA')) return false;
      return !group.some(other => other !== atom && elementOf(other) !== 'C' && distance(atom, other) <= (COVALENT.C + (COVALENT[elementOf(other)] ?? 1.5) + BOND_SLOP));
    }));
  }
  // Hydrophobic contacts: a hydrophobic protein carbon and a hydrophobic
  // ligand carbon 0.5-4.0 A apart.
  function hydrophobicContacts(protein, own) {
    const out = [], ligand = [...own];
    for (const p of protein) {
      for (const l of ligand) {
        const d = distance(p, l);
        if (d > HYDROPHOBIC_MIN && d < HYDROPHOBIC_CUTOFF) out.push({resn: p.resn, chain: p.chain, resi: p.resi, name: p.name, ligAtom: l.name, distance: d});
      }
    }
    out.sort((x, y) => x.distance - y.distance || (x.chain < y.chain || (x.chain === y.chain && x.resi < y.resi) ? -1 : 1));
    return out;
  }

  // Pi-stacking follows PLIP (McGaughey 1998 for the limits): two
  // aromatic rings whose centres are 0.5-5.5 A apart, parallel within 30
  // degrees (offset at most 2.0 A) or T-shaped within 30 degrees of
  // perpendicular (offset at most 2.0 A). Protein rings come from the
  // residue templates. Ligand rings are not in the file and PLIP reads
  // them from RDKit's aromaticity; here they are the 5- and 6-membered
  // cycles of the distance-inferred bonds that lie in one plane, which
  // admits any flat ring and rejects chair forms. Fused rings are taken
  // one at a time, not as a ring system.
  const AROMATIC = {PHE: [['CG','CD1','CE1','CZ','CE2','CD2']], TYR: [['CG','CD1','CE1','CZ','CE2','CD2']],
    HIS: [['CG','ND1','CE1','NE2','CD2']], TRP: [['CG','CD1','NE1','CE2','CD2'], ['CD2','CE2','CZ2','CH2','CZ3','CE3']],
    // Nucleobases of a nucleic-acid chain: the six-membered ring of each base, the same PDB atom names in DNA (DA ...) and RNA (A ...).
    A: [['C5','C6','N1','C2','N3','C4']], G: [['C5','C6','N1','C2','N3','C4']], I: [['C5','C6','N1','C2','N3','C4']],
    C: [['N1','C2','N3','C4','C5','C6']], U: [['N1','C2','N3','C4','C5','C6']]};
  const BASE_RING = {DA: 'A', DG: 'G', DI: 'I', DC: 'C', DT: 'U', A: 'A', G: 'G', I: 'I', C: 'C', U: 'U'}; // residue name -> base

  const RING_PLANARITY = 0.25, PISTACK_DISTANCE = 5.5, PISTACK_ANGLE = 30, PISTACK_OFFSET = 2.0, MAX_RING = 6;
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const norm = v => Math.hypot(...v);
  const unit = v => v.map(x => x / (norm(v) || 1));
  // Centre, unit normal (Newell's method) and largest distance from the plane.
  function describeRing(atoms) {
    const n = atoms.length, centre = [0, 1, 2].map(i => atoms.reduce((s, a) => s + a.xyz[i], 0) / n);
    const normal = unit([0, 1, 2].map(i => atoms.reduce((s, a, k) => { const c = cross(sub(a.xyz, centre), sub(atoms[(k + 1) % n].xyz, centre)); return s + c[i]; }, 0)));
    const deviation = Math.max(...atoms.map(a => Math.abs(dot(sub(a.xyz, centre), normal))));
    return {atoms, names: atoms.map(a => a.name), centre, normal, deviation};
  }
  function residueRing(list, names) {
    const ring = names.map(name => list.find(a => a.name === name));
    return ring.every(Boolean) ? describeRing(ring) : null;
  }
  // A ring atom that shows the ring is not aromatic: a carbonyl-type
  // double bond out of the ring (C=O, C=N at double-bond length), or an
  // extra neighbour off the ring plane as in a tetrahedral carbon.
  function saturatedRing(ring, own) {
    const others = own.filter(a => !ring.atoms.includes(a));
    const doubleBond = {C: 1.26, N: 1.26, O: 1.22, S: 1.5};
    return ring.atoms.some(a => others.some(b => bonded(a, b) && (
      distance(a, b) <= doubleBond[b.name[0]] ||
      (Math.abs(dot(sub(b.xyz, a.xyz), ring.normal)) > 0.35))));
  }
  // Every 5- and 6-membered cycle of the ligand graph, each listed once,
  // that lies in one plane and shows no sign of being saturated.
  function ligandRings(own) {
    if (own.length > MAX_GROUP_ATOMS) return [];
    const neighbours = own.map(a => own.map((b, j) => bonded(a, b) ? j : -1).filter(j => j >= 0));
    const found = new Map(); // sorted atom set -> the same atoms in ring order
    const walk = (start, at, path) => {
      if (path.length > MAX_RING) return;
      for (const next of neighbours[at]) {
        if (next === start && path.length >= 5 && path[1] < path[path.length - 1]) {
          const key = [...path].sort((x, y) => x - y).join(',');
          if (!found.has(key)) found.set(key, path);
        } else if (next > start && !path.includes(next)) walk(start, next, [...path, next]);
      }
    };
    own.forEach((_, start) => neighbours[start].forEach(first => { if (first > start) walk(start, first, [start, first]); }));
    // The ring is described along its own atom order; sorted by index, a zigzag
    // would cancel the plane normal.
    return [...found.values()].map(path => path.map(i => own[i])).map(describeRing).filter(ring => ring.deviation <= RING_PLANARITY && !saturatedRing(ring, own));
  }
  function stackOf(protein, ligand) {
    const distance = norm(sub(protein.centre, ligand.centre));
    const cosine = Math.min(1, Math.max(-1, Math.abs(dot(protein.normal, ligand.normal))));
    const angle = Math.acos(cosine) * 180 / Math.PI; // 0 = parallel, 90 = perpendicular
    // Each centre projected into the other ring's plane: how far the rings sit side by side.
    const gap = (from, to) => { const v = sub(from.centre, to.centre); return norm(v.map((x, i) => x - dot(v, to.normal) * to.normal[i])); };
    const offset = Math.min(gap(protein, ligand), gap(ligand, protein));
    const type = angle < PISTACK_ANGLE ? 'P' : Math.abs(angle - 90) < PISTACK_ANGLE ? 'T' : null;
    return {type, distance, angle, offset, pass: distance > HYDROPHOBIC_MIN && distance < PISTACK_DISTANCE && Boolean(type) && offset < PISTACK_OFFSET};
  }
  function piStacking(proteinRings, ligandRings) {
    const out = [];
    for (const residue of proteinRings) for (const ligand of ligandRings) {
      const {pass, ...geometry} = stackOf(residue.ring, ligand);
      if (pass) out.push({resn: residue.resn, chain: residue.chain, resi: residue.resi, proteinRing: residue.ring.names, ligandRing: ligand.names, ...geometry});
    }
    return out;
  }

  // Aromatic contacts between protein chains: the two ring interactions of
  // Arpeggio (Jubb et al. 2017) with the limits of PLIP, pi stacking of two
  // rings (parallel or T-shaped) and a cation (the Lys, Arg or His side
  // chain) over a ring. One row per residue pair, cross-chain only, a His
  // that stacks with a ring counted as stacking only. Each side of a row is
  // its residue with xyz at the ring centre or the centre of the charged
  // nitrogens, the point the highlight line is drawn to.
  const MAX_AROMATIC_RESIDUES = 20000;
  function proteinAromatic(atoms) {
    const residues = new Map();
    for (const atom of atoms || []) {
      if (!AMINO.has(atom.resn)) continue;
      const key = `${atom.chain}|${atom.resi}`;
      if (!residues.has(key)) residues.set(key, []);
      residues.get(key).push(atom);
    }
    if (residues.size > MAX_AROMATIC_RESIDUES) return {rows: [], stacking: 0, cationPi: 0};
    const rings = [], cations = [];
    for (const list of residues.values()) {
      const owner = {resn: list[0].resn, chain: list[0].chain, resi: list[0].resi};
      (AROMATIC[owner.resn] || []).forEach(names => { const ring = residueRing(list, names); if (ring) rings.push({...owner, ring}); });
      const own = list.filter(atom => (POSITIVE[owner.resn] || []).includes(atom.name));
      if (own.length) cations.push({...owner, name: own[0].name, centre: describeRing(own).centre});
    }
    const geometryOf = (a, b) => stackOf(a.ring, b.ring), stacksOn = (a, b) => a !== b && geometryOf(a, b).pass;
    const seen = new Set(), stacks = [];
    for (const a of rings) for (const b of rings) { // the second ring later in the file than the first
      if (a.chain === b.chain || !stacksOn(a, b)) continue;
      const id = [a, b].map(side => `${side.chain}|${side.resi}`).sort().join('|');
      if (!seen.has(id)) { seen.add(id); stacks.push({a, b, ...geometryOf(a, b)}); }
    }
    const point = (side, name, xyz) => ({resn: side.resn, chain: side.chain, resi: side.resi, name, xyz});
    const stacked = stacks.sort((x, y) => (x.type === 'P' ? 0 : 1) - (y.type === 'P' ? 0 : 1)) // parallel first
      .map(item => ({type: 'pi-stack', stack: item.type, first: point(item.a, 'ring', item.a.ring.centre), second: point(item.b, 'ring', item.b.ring.centre), atoms: '环–环', distance: item.distance, angle: item.angle, offset: item.offset}));
    // PLIP: a His over a ring its own ring stacks with is stacking only.
    const hisStacksOn = (cation, ring) => rings.some(other => other.resn === 'HIS' && other.chain === cation.chain && other.resi === cation.resi && stacksOn(other, ring));
    const offsetFrom = (xyz, ring) => { const v = sub(xyz, ring.ring.centre); return norm(v.map((x, i) => x - dot(v, ring.ring.normal) * ring.ring.normal[i])); };
    const cation = cations.flatMap(cation => rings.filter(ring => {
      const distance = norm(sub(cation.centre, ring.ring.centre));
      return ring.chain !== cation.chain && !hisStacksOn(cation, ring) && distance > HYDROPHOBIC_MIN && distance < CATION_DISTANCE && offsetFrom(cation.centre, ring) < PISTACK_OFFSET;
    }).map(ring => ({type: 'cation-pi', first: point(cation, cation.name, cation.centre), second: point(ring, 'ring', ring.ring.centre), atoms: `${cation.name}–环`, distance: norm(sub(cation.centre, ring.ring.centre)), offset: offsetFrom(cation.centre, ring)})));
    return {rows: stacked.concat(cation), stacking: stacked.length, cationPi: cation.length};
  }

  // Two atoms close enough to be bonded: covalent radii plus the slack.
  const bonded = (a, b) => a !== b && distance(a, b) <= (COVALENT[elementOf(a)] ?? 1.5) + (COVALENT[elementOf(b)] ?? 1.5) + BOND_SLOP;

  // PLIP's refinement: for one ligand atom and one residue only the
  // nearest protein atom is kept, and for one protein atom only the
  // shortest contact to each connected patch of ligand atoms. A protein
  // atom contacting several ligand atoms that are not bonded to each other
  // keeps each of them as a patch of its own; PLIP drops such a cluster
  // when no two of its atoms are bonded.
  function refineHydrophobic(allContacts, own, stacks = []) {
    // 1. A bonded atom (a covalent link) makes no hydrophobic contact; rings that stack lose the contacts between them.
    const contacts = allContacts.filter(item => item.distance > COVALENT_MAX && !stacks.some(stack => stack.chain === item.chain && stack.resi === item.resi && stack.proteinRing.includes(item.name) && stack.ligandRing.includes(item.ligAtom)));
    const byResidue = new Map();
    for (const item of contacts) {
      const key = `${item.ligAtom}\u0000${item.chain}\u0000${item.resi}`;
      if (!byResidue.has(key) || byResidue.get(key).distance > item.distance) byResidue.set(key, item);
    }
    const byProtein = new Map();
    for (const item of byResidue.values()) {
      const key = `${item.chain}\u0000${item.resi}\u0000${item.name}`;
      if (!byProtein.has(key)) byProtein.set(key, []);
      byProtein.get(key).push(item);
    }
    const out = [];
    for (const items of byProtein.values()) {
      if (items.length === 1) { out.push(items[0]); continue; }
      const atoms = items.map(item => own.find(atom => atom.name === item.ligAtom));
      const parent = atoms.map((_, i) => i); // union-find over the ligand atoms of one patch
      const root = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
      atoms.forEach((a, i) => atoms.forEach((b, j) => { if (bonded(a, b)) parent[root(i)] = root(j); }));
      const best = new Map();
      items.forEach((item, i) => { const r = root(i); if (!best.has(r) || best.get(r).distance > item.distance) best.set(r, item); });
      out.push(...best.values());
    }
    return out;
  }

  // One polar contact: the protein atom (donor, acceptor or cysteine sulfur)
  // and the ligand atom facing it.
  function polarContacts(protein, own) {
    const donors = new Set(['N']), acceptors = new Set(['O']), out = [];
    for (const p of protein) {
      const symbol = p.name[0].toUpperCase();
      const role = donors.has(symbol) ? 'donor' : acceptors.has(symbol) ? 'acceptor' : p.resn === 'CYS' && p.name === 'SG' ? 'cysteine' : null;
      if (!role) continue;
      for (const l of own) {
        if (!POLAR.has(elementOf(l))) continue;
        const d = distance(p, l);
        if (d <= POLAR_CUTOFF) out.push({resn: p.resn, chain: p.chain, resi: p.resi, name: p.name, role, backbone: BACKBONE.has(p.name), ligAtom: l.name, distance: d});
      }
    }
    out.sort((x, y) => x.distance - y.distance || (x.chain < y.chain || (x.chain === y.chain && x.resi < y.resi) ? -1 : 1));
    return out;
  }

  // PLIP pication: the side-chain nitrogens of Arg, Lys and His (taken as
  // one positive charge at their centroid) above a ligand ring. A histidine
  // that stacks with that ring is reported as stacking only.
  function cationPi(cations, ligRings, stacks = []) {
    const out = [];
    for (const cation of cations) {
        for (const ligand of ligRings) {
        const centre = sub(cation.centre, ligand.centre);
        const distance_ = norm(centre);
        const offset = norm(centre.map((x, i) => x - dot(centre, ligand.normal) * ligand.normal[i]));
        if (!(distance_ > HYDROPHOBIC_MIN && distance_ < CATION_DISTANCE) || !(offset < PISTACK_OFFSET)) continue;
        const stacked = stacks.some(stack => stack.resn === 'HIS' && stack.chain === cation.chain && stack.resi === cation.resi && stack.ligandRing.join(',') === ligand.names.join(','));
        if (!stacked) out.push({resn: cation.resn, chain: cation.chain, resi: cation.resi, ligandRing: ligand.names, distance: distance_, offset});
      }
    }
    out.sort((x, y) => x.distance - y.distance || (x.chain < y.chain || (x.chain === y.chain && x.resi < y.resi) ? -1 : 1));
    return out;
  }

  // Charged groups, PLIP's list for salt bridges. On the protein the charge
  // of Arg, Lys and His sits at the centroid of their side-chain nitrogens,
  // that of Asp and Glu at the centroid of their side-chain oxygens. In a
  // ligand the group is read from the distance-inferred bonds: a carbon with
  // two oxygens and one carbon is a carboxylate (centre of the oxygens), a
  // carbon with three nitrogens a guanidine, a nitrogen with four heavy
  // neighbours a quaternary ammonium, a nitrogen with three that is neither
  // in a ring nor next to a multiple bond or a sulfonyl/phosphoryl atom a
  // protonatable amine, a phosphorus with only oxygens a phosphate, and a
  // sulfur with three or four oxygens a sulfonate or sulfate. A sulfonate is
  // negative here; PLIP lists it as a sulfonium, and it also takes an amide
  // nitrogen for an amine, which is excluded here. An ester group matches
  // the carboxylate rule as it does in PLIP.
  const POSITIVE = {LYS: ['NZ'], ARG: ['NE', 'NH1', 'NH2'], HIS: ['ND1', 'NE2']}, NEGATIVE = {ASP: ['OD1', 'OD2'], GLU: ['OE1', 'OE2']};
  const SALT_DISTANCE = 5.5; // Barlow and Thornton 1983 plus PLIP's 1.5 A
  const DOUBLE = {C: 1.30, N: 1.28, O: 1.28, S: 1.55, P: 1.55}; // any multiple bond is shorter; a C-C aromatic bond is 1.39 A
  function ligandCharges(own) {
    if (own.length > MAX_GROUP_ATOMS) return [];
    const el = own.map(elementOf);
    const neighbours = own.map(a => own.map((b, j) => bonded(a, b) ? j : -1).filter(j => j >= 0));
    const multiple = (i, j) => distance(own[i], own[j]) <= Math.min(DOUBLE[el[i]] || 1.3, DOUBLE[el[j]] || 1.3);
    // A neighbour that shares a multiple bond or carries one (an amide or
    // acyl carbon) or is a sulfonyl or phosphoryl atom leaves its nitrogen uncharged.
    const unsaturated = (i, j) => multiple(i, j) || 'PS'.includes(el[j]) || neighbours[j].some(k => k !== i && multiple(j, k));
    const rings = ligandRings(own).flatMap(ring => ring.atoms);
    const out = [];
    own.forEach((atom, i) => {
      const nb = neighbours[i], count = e => nb.filter(j => el[j] === e).length;
      const add = (group, sign, centre = atom.xyz) => out.push({group, sign, centre, atom: atom.name});
      if (el[i] === 'N' && nb.length === 4) add('quartamine', 'positive');
      else if (el[i] === 'N' && nb.length >= 3 && !rings.includes(atom) && !nb.some(j => unsaturated(i, j))) add('tertamine', 'positive');
      else if (el[i] === 'S' && count('O') === 4) add('sulfate', 'negative');
      else if (el[i] === 'S' && count('O') === 3) add('sulfonicacid', 'negative');
      else if (el[i] === 'S' && nb.length === 3) add('sulfonium', 'positive');
      else if (el[i] === 'P' && nb.length && count('O') === nb.length) add('phosphate', 'negative');
      else if (el[i] === 'C' && count('O') === 2 && count('C') === 1) add('carboxylate', 'negative', centroid(nb.filter(j => el[j] === 'O').map(j => own[j])));
      else if (el[i] === 'C' && count('N') === 3 && nb.length === 3 && nb.some(j => neighbours[j].length === 1)) add('guanidine', 'positive');
    });
    return out;
  }
  function centroid(atoms) { return [0, 1, 2].map(k => atoms.reduce((sum, a) => sum + a.xyz[k], 0) / atoms.length); }
  // PLIP saltbridge: the centre of a positive group against that of a
  // negative one, 0.5-5.5 A apart, between the ligand and the protein.
  function saltBridges(protein, ligand) {
    const out = [];
    for (const charge of ligand) for (const other of protein) {
      if (charge.sign === other.sign) continue;
      const distance_ = norm(sub(charge.centre, other.centre));
      if (!(distance_ > HYDROPHOBIC_MIN && distance_ < SALT_DISTANCE)) continue;
      out.push({resn: other.resn, chain: other.chain, resi: other.resi, group: charge.group, ligand: charge.sign, atom: charge.atom, distance: distance_});
    }
    out.sort((x, y) => x.distance - y.distance || (x.chain < y.chain || (x.chain === y.chain && x.resi < y.resi) ? -1 : 1));
    return out;
  }
  // PLIP halogen bond: a chlorine, bromine, iodine or fluorine on one carbon
  // against a protein N, O or S that has one heavy neighbour Y, X...O within
  // 4.0 A, C-X...O within 30 deg of 165 deg and Y-O...X within 30 deg of
  // 120 deg. Only ligand donors are looked for.
  const HALOGEN = new Set(['F', 'CL', 'BR', 'I']), HALOGEN_DISTANCE = 4.0, HALOGEN_DONOR_ANGLE = 165, HALOGEN_ACCEPTOR_ANGLE = 120, HALOGEN_DEVIATION = 30;
  function halogenBonds(acceptors, own) {
    if (own.length > MAX_GROUP_ATOMS) return [];
    const out = [];
    const angle = (a, b, c) => { const u = unit(sub(a, b)), v = unit(sub(c, b)); return Math.acos(Math.min(1, Math.max(-1, dot(u, v)))) * 180 / Math.PI; };
    const within = (value, target) => Math.abs(value - target) < HALOGEN_DEVIATION;
    own.forEach((x, i) => {
      if (!HALOGEN.has(elementOf(x))) return;
      const carbons = own.filter(c => c !== x && elementOf(c) === 'C' && bonded(x, c));
      if (carbons.length !== 1) return;
      for (const acceptor of acceptors) {
        const distance_ = distance(x, acceptor);
        if (!(distance_ > HYDROPHOBIC_MIN && distance_ < HALOGEN_DISTANCE)) continue;
        const donor = angle(carbons[0].xyz, x.xyz, acceptor.xyz), acceptorAngle = angle(acceptor.y, acceptor.xyz, x.xyz);
        if (!within(donor, HALOGEN_DONOR_ANGLE) || !within(acceptorAngle, HALOGEN_ACCEPTOR_ANGLE)) continue;
        out.push({resn: acceptor.resn, chain: acceptor.chain, resi: acceptor.resi, name: acceptor.name, halogen: elementOf(x), atom: x.name, distance: distance_, angle: donor});
      }
    });
    out.sort((a, b) => a.distance - b.distance || (a.chain < b.chain || (a.chain === b.chain && a.resi < b.resi) ? -1 : 1));
    return out;
  }

  // PLIP metal_complexation for a metal ion of the structure, taken as a
  // ligand: every binding atom within 3.0 A of the ion. Binding atoms are
  // the side-chain oxygen of Asp, Glu, Ser, Thr and Tyr, the side-chain
  // nitrogen of His, the side-chain sulfur of Cys, any backbone oxygen and
  // the oxygen of water. The geometry whose ideal angle pattern fits the
  // observed metal-ligand angles best is reported with its coordination
  // number and root-mean-square deviation in degrees; atoms beyond that
  // number are left out of the complex. An ion that touches water only
  // forms no complex.
  const METALS = new Set('CA CO MG MN FE CU ZN LI NA K RB SR CS BA CR NI RU RH PD AG CD LA W OS IR PT AU HG CE PR SM EU GD TB YB LU AL GA IN SB TL PB'.split(' '));
  const METAL_DISTANCE = 3.0, BACKBONE_OXYGEN = new Set(['N', 'O', 'OXT']);
  const METAL_SIDECHAIN = {ASP: 'O', GLU: 'O', SER: 'O', THR: 'O', TYR: 'O', HIS: 'N', CYS: 'S'}; // first letter of the atom name
  const GEOMETRIES = {2: ['linear'], 3: ['trigonal.planar', 'trigonal.pyramidal'], 4: ['tetrahedral', 'square.planar'], 5: ['trigonal.bipyramidal', 'square.pyramidal'], 6: ['octahedral']};
  const IDEAL = {linear: [180], 'trigonal.planar': [120, 120], 'trigonal.pyramidal': [109.5, 109.5], tetrahedral: [109.5, 109.5, 109.5], 'square.planar': [90, 90, 90], octahedral: [90, 90, 90, 90, 180],
    'trigonal.bipyramidal': [3, 2], 'square.pyramidal': [4, 1]}; // ideal angles seen from each kind of position, and how many positions of that kind
  const IDEAL_POSITIONS = {'trigonal.bipyramidal': [[120, 120, 90, 90], [90, 90, 90, 180]], 'square.pyramidal': [[90, 90, 90, 180], [90, 90, 90, 90]]};
  // A covalent link, as the archive's LINK record and mmCIF struct_conn ("covale") record it: a
  // ligand heavy atom bonded to a protein atom. Deposited links lie under 1.5 A; the closest
  // non-bonded pairs in the fixtures are metal coordination (1.8 A and more).
  // The PDB files a nucleic acid as a polymer entity, like a protein, and only
  // what is neither as a non-polymer (ligand). The file format does not carry
  // that entity in a PDB file, so a nucleotide is polymer when the same chain
  // holds the residue numbered one less or one more: a chain, not an isolated
  // AMP or ATP. Returns the atoms, the chain|resi keys and the chain letters.
  function nucleicPolymer(atoms) {
    const keys = new Set(), chains = new Set(), out = [];
    const numbered = new Map(); // chain|resi -> resn
    for (const atom of atoms) {
      if (!NUCLEOTIDE.has(atom.resn)) continue;
      const key = `${atom.chain}\u0000${atom.resi}`;
      if (!numbered.has(key)) numbered.set(key, {chain: atom.chain, resi: atom.resi});
    }
    const at = (chain, resi) => numbered.has(`${chain}\u0000${resi}`);
    numbered.forEach((residue, key) => { if (at(residue.chain, residue.resi - 1) || at(residue.chain, residue.resi + 1)) keys.add(key); });
    for (const atom of atoms) if (keys.has(`${atom.chain}\u0000${atom.resi}`)) { out.push(atom); chains.add(atom.chain); }
    return {atoms: out, keys, chains: [...chains].sort()};
  }
  function covalentLinks(protein, own) {
    const out = [];
    for (const p of protein) for (const l of own) { const d = distance(p, l); if (d < COVALENT_MAX) out.push({resn: p.resn, chain: p.chain, resi: p.resi, name: p.name, ligAtom: l.name, distance: d}); }
    out.sort((x, y) => x.distance - y.distance || (x.chain < y.chain || (x.chain === y.chain && x.resi < y.resi) ? -1 : 1));
    return out;
  }
  function isMetal(group) { return group.length === 1 && METALS.has(elementOf(group[0])); }
  // One fit per geometry: each ideal perspective is given the partner that matches it best.
  function geometryFit(metal, targets) {
    const n = targets.length;
    if (n === 1) return {coordination: 1, geometry: null, rms: 0, excluded: []};
    const vectors = targets.map(t => sub(t.xyz, metal)); // metal is the ion's position
    const observed = vectors.map((u, i) => vectors.flatMap((v, j) => j === i ? [] : [angleBetween(u, v)]));
    const fits = [];
    Object.keys(GEOMETRIES).map(Number).sort((a, b) => b - a).forEach(coordination => GEOMETRIES[coordination].forEach(geometry => {
      // The ideal angles from each position: the same for every position of one kind, several kinds for the five-coordinate shapes.
      const perspectives = IDEAL_POSITIONS[geometry] ? IDEAL[geometry].flatMap((count, kind) => Array(count).fill(IDEAL_POSITIONS[geometry][kind])) : Array(coordination).fill(IDEAL[geometry]);
      const used = new Set(), scores = [];
      perspectives.forEach(ideal => {
        let best = -1, bestScore = Infinity;
        observed.forEach((angles, k) => {
          if (used.has(k)) return;
          const taken = new Set();
          const diffs = ideal.map(value => {
            let least = Infinity, at = -1;
            angles.forEach((other, j) => { if (!taken.has(j) && Math.abs(value - other) < least) { least = Math.abs(value - other); at = j; } });
            taken.add(at);
            return least;
          });
          const total = Math.hypot(...diffs);
          if (total < bestScore) { bestScore = total; best = k; }
        });
        used.add(best); scores.push(bestScore);
      });
      fits.push({coordination, geometry, rms: scores.reduce((a, b) => a + b, 0) / scores.length, excluded: observed.map((_, k) => k).filter(k => !used.has(k))});
    }));
    // Closest coordination number first; a geometry wins when the next one is clearly worse or already good enough.
    const ordered = fits.map((fit, i) => ({fit, i})).sort((a, b) => Math.abs(n - a.fit.coordination) - Math.abs(n - b.fit.coordination) || a.i - b.i).map(x => x.fit);
    const undecided = {coordination: null, geometry: null, rms: NaN, excluded: []};
    for (let i = 0; i < ordered.length - 1; i++) {
      if (ordered[i + 1].rms - ordered[i].rms > 0.5) return ordered[i];
      if (ordered[i + 1].rms < 3.5) return ordered[i + 1];
      if (i === ordered.length - 2) return undecided;
    }
    return undecided;
  }
  function angleBetween(u, v) { return Math.acos(Math.min(1, Math.max(-1, dot(u, v) / (norm(u) * norm(v))))) * 180 / Math.PI; }
  // Water oxygen, the side-chain atom of the seven residue types, and the backbone O / OXT of any residue.
  function bindsMetal(atom) {
    if (WATER.has(atom.resn)) return true;
    const side = METAL_SIDECHAIN[atom.resn];
    if (side && !BACKBONE_OXYGEN.has(atom.name)) return atom.name[0] === side;
    return atom.name === 'O' || atom.name === 'OXT';
  }
  function metalComplex(metal, protein, waters) {
    const targets = [];
    for (const atom of [...protein, ...waters]) {
      if (bindsMetal(atom)) {
        const distance_ = distance(metal, atom);
        if (distance_ < METAL_DISTANCE) targets.push({resn: atom.resn, chain: atom.chain, resi: atom.resi, name: atom.name, water: WATER.has(atom.resn), xyz: atom.xyz, distance: distance_});
      }
    }
    if (!targets.length || targets.every(t => t.water)) return null;
    const fit = geometryFit(metal.xyz, targets);
    const kept = targets.filter((_, k) => !fit.excluded.includes(k));
    return {coordination: fit.coordination, geometry: fit.geometry, rms: fit.rms, partners: targets.length, targets: kept};
  }

  // Bonds of a ligand by distance: pairs of heavy-atom indices.
  function ligandBonds(own) {
    const out = [];
    for (let i = 0; i < own.length; i++) for (let j = i + 1; j < own.length; j++) if (bonded(own[i], own[j])) out.push([i, j]);
    return out;
  }
  function compute(all, options = {}) {
    const cutoff = Number.isFinite(options.cutoff) && options.cutoff > 0 ? options.cutoff : CUTOFF;
    const kept = (all || []).filter(atom => AMINO.has(atom.resn) || !WATER.has(atom.resn));
    if (!kept.length) throw new Error('结构中没有可分析的重原子（空文件或非蛋白链）');
    const buried = burial(kept), atoms = kept, waters = (all || []).filter(atom => WATER.has(atom.resn)); // water is no ligand but binds metal ions
    const nucleic = nucleicPolymer(atoms); // receptor: amino acids and the nucleotides of nucleic-acid chains
    const protein = [...atoms.filter(atom => AMINO.has(atom.resn)), ...nucleic.atoms];
    const groups = new Map(); // chain|resi|resn -> ligand atoms
    for (const atom of atoms) {
      if (AMINO.has(atom.resn) || nucleic.keys.has(`${atom.chain}\u0000${atom.resi}`)) continue;
      const key = `${atom.chain}\u0000${atom.resi}\u0000${atom.resn}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(atom);
    }
    const residues = new Map(); // chain|resi -> protein atoms of one residue
    for (const atom of protein) {
      const key = `${atom.chain}\u0000${atom.resi}`;
      if (!residues.has(key)) residues.set(key, []);
      residues.get(key).push(atom);
    }
    const ligands = [...groups.keys()].sort();
    const hydrophobic = new Set(), rings = []; // hydrophobic carbons and aromatic rings of the protein, one residue at a time
    for (const list of residues.values()) (AROMATIC[list[0].resn] || AROMATIC[BASE_RING[list[0].resn]] || []).forEach(names => { const ring = residueRing(list, names); if (ring) rings.push({resn: list[0].resn, chain: list[0].chain, resi: list[0].resi, ring}); });
    for (const list of residues.values()) hydrophobicCarbons(list).forEach(atom => hydrophobic.add(atom));
    const charges = [], acceptors = []; // charge centres of charged side chains; N, O, S with one heavy neighbour (halogen-bond acceptors)
    for (const list of residues.values()) {
      const first = list[0], sign = POSITIVE[first.resn] ? 'positive' : NEGATIVE[first.resn] ? 'negative' : null;
      if (sign) { const atoms = list.filter(atom => (POSITIVE[first.resn] || NEGATIVE[first.resn]).includes(atom.name)); if (atoms.length) charges.push({resn: first.resn, chain: first.chain, resi: first.resi, sign, centre: describeRing(atoms).centre}); }
      for (const atom of list) if ('NOS'.includes(elementOf(atom))) { const bondedTo = list.filter(other => bonded(atom, other) && 'CNPS'.includes(elementOf(other))); if (bondedTo.length === 1) acceptors.push({...atom, y: bondedTo[0].xyz}); }
    }
    const cations = charges.filter(charge => charge.sign === 'positive'); // one per Arg, Lys, His side chain
    const rows = ligands.slice(0, MAX_LIGANDS).map(key => {
      const own = groups.get(key), first = own[0];
      const contacts = [];
      for (const [residueKey, list] of residues) {
        let nearest = Infinity, anchor = 0, point = list[0].xyz; // the closest pair: a ligand atom and a residue atom
        own.forEach((a, i) => list.forEach(b => { const d = distance(a, b); if (d < nearest) { nearest = d; anchor = i; point = b.xyz; } }));
        if (nearest <= cutoff) contacts.push({resn: list[0].resn, chain: list[0].chain, resi: list[0].resi, nearest, anchor, point});
      }
      contacts.sort((x, y) => x.chain < y.chain || (x.chain === y.chain && x.resi < y.resi) ? -1 : 1);
      const bound = contacts.length ? Math.min(...contacts.map(c => c.nearest)) : null;
      const capped = protein.length * own.length > POLAR_PAIRS;
      const polar = capped ? [] : polarContacts(protein, own).filter(item => item.distance > COVALENT_MAX); // a bonded atom is no hydrogen-bond candidate
      const ligRings = capped ? [] : ligandRings(own);
      const stacking = capped ? [] : piStacking(rings, ligRings);
      const cation = capped ? [] : cationPi(cations, ligRings, stacking);
      const contactsHyd = capped ? [] : refineHydrophobic(hydrophobicContacts(protein.filter(hydrophobic.has, hydrophobic), [...hydrophobicCarbons(own)]), own, stacking);
      return {resn: first.resn, chain: first.chain, resi: first.resi, atoms: own.length, own, contacts, residues: contacts.length, nearest: bound, area: buried.get(key)?.area ?? null, buried: buried.get(key)?.buried ?? null, polar, polarCapped: capped, hydrophobic: contactsHyd, stacking, cation, salt: capped ? [] : saltBridges(charges, ligandCharges(own)), covalent: isMetal(own) ? [] : covalentLinks(protein, own), halogen: halogenBonds(acceptors, own), ion: isMetal(own), metal: isMetal(own) ? metalComplex(own[0], protein, waters) : null};
    });
    // Ligands with the most binding residues first; ties keep residue number order.
    rows.sort((x, y) => y.residues - x.residues || (x.chain < y.chain || (x.chain === y.chain && x.resi < y.resi) ? -1 : 1));
    return {rows, total: ligands.length, truncated: ligands.length > MAX_LIGANDS, cutoff, proteinAtoms: protein.length, nucleic: {residues: nucleic.keys.size, chains: nucleic.chains, atoms: nucleic.atoms.length}, capped: atoms.length > MAX_ATOMS};
  }
  return {parseAtoms, compute, elementOf, elementFromName, burial, polarContacts, hydrophobicCarbons, hydrophobicContacts, refineHydrophobic, ligandRings, piStacking, cationPi, ligandCharges, saltBridges, halogenBonds, covalentLinks, nucleicPolymer, proteinAromatic, COVALENT_MAX, metalComplex, ligandBonds, POSITIVE, NEGATIVE, CATION, CUTOFF, POLAR_CUTOFF, HYDROPHOBIC_CUTOFF, MAX_LIGANDS, PROBE, MAX_BURIAL_ATOMS};
});
