"""Small, dependency-free readers for protein backbone coordinates and confidence.

Only the first coordinate model and one C-alpha per residue are displayed. The
original all-atom file remains the downloadable scientific artifact. Experimental
B factors are never interpreted as pLDDT unless the caller identifies a supported
prediction source explicitly. Pickle outputs are deliberately not deserialized.
"""
from __future__ import annotations

import ast
import io
import json
import math
import struct
import zipfile
from pathlib import Path

AA3 = dict(zip(
    'ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL'.split(),
    'ARNDCQEGHILKMFPSTWYV',
))
AA3.update({'MSE': 'M', 'SEC': 'U', 'PYL': 'O', 'UNK': 'X'})
PREDICTION_SOURCES = {'alphafold', 'alphafold2', 'alphafold3', 'colabfold', 'afdb'}
MAX_FILE_BYTES = 64 * 1024 * 1024


class FileTooLargeError(ValueError):
    """A file exceeds the in-memory parser limit."""


def _number(value, default=None):
    try:
        number = float(value)
        return number if math.isfinite(number) else default
    except (TypeError, ValueError):
        return default


def _read(path: Path) -> str:
    path = Path(path)
    if path.stat().st_size > MAX_FILE_BYTES:
        raise FileTooLargeError('Structure or confidence file exceeds the 64 MiB parser limit.')
    return path.read_text(encoding='utf-8', errors='strict')


def _pdb_atoms(text):
    annotations = []
    first_model = None
    for line in text.splitlines():
        record = line[:6].strip()
        if record == 'MODEL':
            model = line[10:14].strip() or '1'
            if first_model is None:
                first_model = model
            elif model != first_model:
                break
        elif record == 'ENDMDL':
            break
        elif record == 'HELIX':
            try:
                annotations.append((line[19], int(line[21:25]), int(line[33:37]), 'helix'))
            except ValueError:
                pass
        elif record == 'SHEET':
            try:
                annotations.append((line[21], int(line[22:26]), int(line[33:37]), 'sheet'))
            except ValueError:
                pass
        elif record in ('ATOM', 'HETATM') and line[12:16].strip() == 'CA':
            aa = AA3.get(line[17:20].strip())
            if aa is None:
                continue
            try:
                residue = int(line[22:26])
            except ValueError:
                continue
            chain = line[21:22].strip() or 'A'
            secondary = next((kind for c, start, end, kind in annotations
                              if c == chain and start <= residue <= end), None)
            yield dict(chain=chain, residueNumber=residue,
                       insertionCode=line[26:27].strip(), aa=aa,
                       alt=line[16:17].strip(), occupancy=_number(line[54:60], 0),
                       bFactor=_number(line[60:66]), x=_number(line[30:38]),
                       y=_number(line[38:46]), z=_number(line[46:54]), secondary=secondary)


def _cif_tokens(text):
    """CIF 1.1 tokens, including quotes, comments and semicolon text fields."""
    i, size = 0, len(text)
    while i < size:
        if text[i].isspace():
            i += 1
            continue
        if text[i] == '#':
            end = text.find('\n', i)
            i = size if end < 0 else end + 1
            continue
        if text[i] == ';' and (i == 0 or text[i - 1] == '\n'):
            end = text.find('\n;', i + 1)
            if end < 0:
                raise ValueError('Unterminated mmCIF multiline value.')
            yield text[i + 1:end]
            i = end + 2
            continue
        if text[i] in "\"'":
            quote, start = text[i], i + 1
            i += 1
            while i < size:
                if text[i] == quote and (i + 1 == size or text[i + 1].isspace()):
                    break
                i += 1
            if i == size:
                raise ValueError('Unterminated mmCIF quoted value.')
            yield text[start:i]
            i += 1
            continue
        start = i
        while i < size and not text[i].isspace():
            i += 1
        yield text[start:i]


def _cif_atoms(text):
    tokens = iter(_cif_tokens(text))
    pending = None
    first_model = None
    while True:
        token = pending if pending is not None else next(tokens, None)
        pending = None
        if token is None:
            break
        if token.lower() != 'loop_':
            continue
        headers = []
        token = next(tokens, None)
        while token is not None and token.startswith('_'):
            headers.append(token)
            token = next(tokens, None)
        if not headers:
            raise ValueError('mmCIF loop has no column names.')
        atom_loop = headers[0].startswith('_atom_site.')
        row = []
        while token is not None:
            if not row and (token.startswith('_') or token.lower() in ('loop_', 'stop_')
                            or token.lower().startswith(('data_', 'save_'))):
                pending = token
                break
            row.append(token)
            if len(row) == len(headers):
                if atom_loop:
                    fields = {key.split('.', 1)[1]: value for key, value in zip(headers, row)}
                    def get(*keys, default=None):
                        return next((fields[k] for k in keys if fields.get(k) not in (None, '.', '?')), default)
                    model = get('pdbx_PDB_model_num', default='1')
                    if first_model is None:
                        first_model = model
                    atom = get('label_atom_id', 'auth_atom_id')
                    aa = AA3.get(get('label_comp_id', 'auth_comp_id'))
                    seq = get('auth_seq_id', 'label_seq_id')
                    if atom == 'CA' and aa and model == first_model:
                        try:
                            residue = int(seq)
                        except (ValueError, TypeError):
                            residue = None
                        if residue is not None:
                            yield dict(chain=get('auth_asym_id', 'label_asym_id', default='A'),
                                       residueNumber=residue, insertionCode=get('pdbx_PDB_ins_code', default=''),
                                       aa=aa, alt=get('label_alt_id', default=''),
                                       occupancy=_number(get('occupancy'), 0), bFactor=_number(get('B_iso_or_equiv')),
                                       x=_number(get('Cartn_x')), y=_number(get('Cartn_y')),
                                       z=_number(get('Cartn_z')), secondary=None)
                row = []
            token = next(tokens, None)
        if row:
            raise ValueError('Incomplete mmCIF loop row.')


def parse_structure(path: Path, source: str = 'unknown') -> dict:
    path = Path(path)
    text = _read(path)
    is_cif = path.suffix.lower() in {'.cif', '.mmcif'} or text.lstrip().startswith('data_')
    atoms = _cif_atoms(text) if is_cif else _pdb_atoms(text)
    chosen = {}
    for atom in atoms:
        if any(atom[k] is None for k in ('x', 'y', 'z')):
            continue
        key = (atom['chain'], atom['residueNumber'], atom['insertionCode'])
        preference = (atom['alt'] in ('', 'A'), atom['occupancy'])
        old = chosen.get(key)
        if old is None or preference > old[0]:
            chosen[key] = (preference, atom)
    if not chosen:
        raise ValueError('No finite protein C-alpha coordinates found in the structure.')
    residues, sequences = [], {}
    predicted = source.lower() in PREDICTION_SOURCES
    for index, (_, atom) in enumerate(chosen.values(), 1):
        atom.pop('alt')
        atom.pop('occupancy')
        atom['index'] = index
        if predicted and atom['bFactor'] is not None and 0 <= atom['bFactor'] <= 100:
            atom['plddt'] = atom['bFactor']
        residues.append(atom)
        sequences.setdefault(atom['chain'], []).append(atom['aa'])
    plddt = [r.get('plddt') for r in residues] if predicted else None
    if plddt is not None and any(v is None for v in plddt):
        plddt = None
    return dict(structureFormat='mmcif' if is_cif else 'pdb', residues=residues,
                sequenceLength=len(residues), chains=[dict(id=k, sequence=''.join(v)) for k, v in sequences.items()],
                plddt=plddt, pae=None, meanPlddt=sum(plddt) / len(plddt) if plddt else None,
                ptm=None, iptm=None, confidenceDefinition='C-alpha pLDDT' if plddt else None)


IPSAE_PAE_CUTOFF = 10.0


def ipsae_row_score(values):
    """One aligned residue's ipSAE contribution (Dunbrack 2025, Eq. 14-15;
    the interface metric AlphaFold DB displays): the mean TM-like term over
    partner residues whose PAE falls below the cutoff, with d0 scaled by the
    count of qualifying residues (d0 = 1.0 under 27). None when nothing
    qualifies, which leaves the pair score at the floor 0."""
    qualifying = [value for value in values if value < IPSAE_PAE_CUTOFF]
    if not qualifying:
        return None
    length = len(qualifying)
    d0 = 1.24 * (length - 15) ** (1 / 3) - 1.8 if length >= 27 else 1.0
    return sum(1.0 / (1.0 + (value / d0) ** 2) for value in qualifying) / length


CONTACT_PAE_CUTOFF = 10.0
CONTACT_CA_DISTANCE = 15.0
CONTACT_MAX_RANGES = 512
CONTACT_LINE_DISTANCE = 8.0
CONTACT_MAX_LINES = 2048
LIS_PAE_CUTOFF = 12.0

# pDockQ sigmoid (Bryant et al. 2022, Nat Commun) and pDockQ2 sigmoid
# (Zhu et al. 2023, Bioinformatics): interface-quality scores fitted to
# DockQ from AlphaFold confidence features.
PDOCKQ_L = 0.724
PDOCKQ_X0 = 152.611
PDOCKQ_K = 0.052
PDOCKQ_B = 0.018
PDOCKQ2_L = 1.31
PDOCKQ2_X0 = 84.733
PDOCKQ2_K = 0.075
PDOCKQ2_B = 0.005
PDOCKQ2_PAE_SCALE = 10.0


def _index_ranges(indices):
    """Compress sorted residue indices into inclusive [start, end] runs."""
    runs = []
    for index in indices:
        if runs and index == runs[-1][1] + 1:
            runs[-1][1] = index
        else:
            runs.append([index, index])
    return runs


def interface_contacts(rows, residues, lines=False):
    """Confident interface contacts per unordered chain pair, using the AFDB
    ipSAE pair convention (AlphaFold DB FAQ: PAE < 10 A and predicted-structure
    distance < 15 A between residues of different chains) with the ChimeraX
    alphafold-interfaces habit of reporting, per pair, the confident-pair count
    and the participating residues on each side. PAE is the lower of the two
    directed values; distance is C-alpha to C-alpha (the parser keeps exactly
    one CA per residue). rows yields the matrix rows in axis order; residues
    pair with rows by index. Returns {'contacts': [{a, b, pairs, resA, resB}]
    with inclusive zero-based index runs, 'truncated': bool} and only lists
    chain pairs with at least one confident contact.

    With lines=True also returns 'lines': [{i, j, pae}] for cross-chain residue
    pairs within 8 A (the ChimeraX alphafold contacts default and the CASP RR
    contact criterion), PAE-colored per pair like that tool's display and not
    filtered by any PAE cutoff. Pairs whose PAE cells are missing or
    non-finite cannot be colored and are skipped rather than guessed; the list
    is capped at CONTACT_MAX_LINES with 'linesTruncated': True.

    Also returns 'scores': the AFM-LIS / LIVIA local interface metrics per
    unordered chain pair (Kim et al. 2024; Kim & Perrimon 2026). Each cell's
    confidence is 1 - PAE/12 (the ROC-optimized cutoff), zero or above the
    cutoff cells are excluded; LIS is the mean confidence per direction
    averaged over the two directions (PAE is not symmetrized), cLIS restricts
    to the cells of pairs also within CONTACT_LINE_DISTANCE, and iLIS =
    sqrt(LIS * cLIS), so a confidently predicted but physically distant pair
    scores 0 - the geometric mean eliminates that false-positive class. LIA /
    cLIA count contributing cells (both directions, a pair confident both ways
    counts twice), iLIA = sqrt(LIA * cLIA) and iLISA = iLIS * iLIA. The
    contact distance is C-alpha here (one CA per residue) where LIVIA uses
    C-beta <= 8 A. Only chain pairs with at least one confident cell are
    listed.

    Rows additionally carry pDockQ and pDockQ2 when their inputs exist
    (Bryant et al. 2022 Nat Commun; Zhu et al. 2023 Bioinformatics). Both
    measure contacts as C-alpha <= 8 A - the same set the lines use - where
    the papers use C-beta (the Zhu reference implementation pdockq2.py also
    computes CA contacts, so this is a documented variant, not a guess).
    pDockQ is the mean pLDDT over the pair's interface residues (both
    chains, each residue once) times log10 of the contact count through a
    fitted sigmoid; Zhu et al. note it over-predicts on AlphaFold-Multimer
    output. pDockQ2 is per direction: the contact-cell mean of the row
    residue's pLDDT times the mean of 1/(1+(PAE/10)^2) over the same
    cells, through its sigmoid, aggregated as the maximum of the two
    directions (the paper defines no interface-level aggregate; foldmetrics
    uses max). pDockQ needs pLDDT on every interface residue, pDockQ2
    skips contact cells with missing or non-finite PAE; when a score cannot
    be computed its key is omitted rather than guessed."""
    size = len(residues)
    limit = CONTACT_CA_DISTANCE * CONTACT_CA_DISTANCE
    line_limit = CONTACT_LINE_DISTANCE * CONTACT_LINE_DISTANCE
    cells = {}
    for position, residue in enumerate(residues):
        cells.setdefault((int(residue['x'] // CONTACT_CA_DISTANCE), int(residue['y'] // CONTACT_CA_DISTANCE),
                          int(residue['z'] // CONTACT_CA_DISTANCE)), []).append(position)
    partners = {index: [] for index in range(size)}
    close_pairs = set()
    for position, residue in enumerate(residues):
        gx, gy, gz = int(residue['x'] // CONTACT_CA_DISTANCE), int(residue['y'] // CONTACT_CA_DISTANCE), \
            int(residue['z'] // CONTACT_CA_DISTANCE)
        for ox in (gx - 1, gx, gx + 1):
            for oy in (gy - 1, gy, gy + 1):
                for oz in (gz - 1, gz, gz + 1):
                    for other in cells.get((ox, oy, oz), ()):
                        if other <= position or residues[other]['chain'] == residue['chain']:
                            continue
                        dx = residues[other]['x'] - residue['x']
                        dy = residues[other]['y'] - residue['y']
                        dz = residues[other]['z'] - residue['z']
                        squared = dx * dx + dy * dy + dz * dz
                        if squared <= line_limit:
                            close_pairs.add((position, other))
                        if squared <= limit:
                            partners[position].append(other)
                            partners[other].append(position)
    directed = {}
    lis = {}
    for row_index, row in enumerate(rows):
        row_chain = residues[row_index]['chain']
        for column in partners[row_index]:
            value = row[column]
            if isinstance(value, (int, float)) and math.isfinite(value):
                directed[(row_index, column)] = value
        for column, residue in enumerate(residues):
            other_chain = residue['chain']
            if other_chain == row_chain:
                continue
            value = row[column]
            if not isinstance(value, (int, float)) or not math.isfinite(value) \
                    or value >= LIS_PAE_CUTOFF:
                continue
            confidence = 1.0 - value / LIS_PAE_CUTOFF
            key = (row_chain, other_chain) if row_chain < other_chain else (other_chain, row_chain)
            entry = lis.setdefault(key, {'sum': [0.0, 0.0], 'count': [0, 0],
                                         'contact_sum': [0.0, 0.0], 'contact_count': [0, 0],
                                         'lir': [set(), set()], 'clir': [set(), set()]})
            forward = 0 if row_chain == key[0] else 1
            entry['sum'][forward] += confidence
            entry['count'][forward] += 1
            # LIR / cLIR (AFM-LIS / LIVIA, Kim et al. 2026): a confident cell
            # makes both of its residues local interaction residues for the
            # pair (row side and column side); a confident contact cell also
            # feeds cLIR (C-alpha <= 8 A variant of the C-beta convention).
            entry['lir'][forward].add(row_index)
            entry['lir'][1 - forward].add(column)
            if (row_index, column) in close_pairs or (column, row_index) in close_pairs:
                entry['contact_sum'][forward] += confidence
                entry['contact_count'][forward] += 1
                entry['clir'][forward].add(row_index)
                entry['clir'][1 - forward].add(column)
    plddt_values = [residue.get('plddt') for residue in residues]
    # actifpTM d0 from the full complex length, clamped at 19 like
    # TM-score (short complexes must not go negative under the cube root).
    actif_d0 = 1.24 * (max(len(residues), 19) - 15) ** (1.0 / 3.0) - 1.8
    actif_d0sq = actif_d0 * actif_d0
    pdockq_stats = {}
    for first_index, second_index in close_pairs:
        first_chain = residues[first_index]['chain']
        second_chain = residues[second_index]['chain']
        key = (first_chain, second_chain) if first_chain < second_chain else (second_chain, first_chain)
        entry = pdockq_stats.setdefault(key, {'n': 0, 'interface': set(),
                                              'side_plddt': [0.0, 0.0], 'side_n': [0, 0],
                                              'side_t': [0.0, 0.0],
                                              'lipdockq_n': 0,
                                              'lipdockq2_plddt': [0.0, 0.0],
                                              'lipdockq2_decay': [0.0, 0.0],
                                              'lipdockq2_n': [0, 0],
                                              'actif_rows': {}})
        entry['n'] += 1
        entry['interface'].add(first_index)
        entry['interface'].add(second_index)
        # LIpDockQ / LIpDockQ2 (LIVIA lis.py, Kim & Perrimon 2026): a cell
        # qualifies when the contact (C-alpha <= 8 A) is supported by PAE
        # < cutoff in EITHER direction (either_contact) -- counted once per
        # cell, not once per direction.
        a_index, b_index = ((first_index, second_index)
                            if first_chain == key[0] else (second_index, first_index))
        pae_ab = directed.get((a_index, b_index))
        pae_ba = directed.get((b_index, a_index))
        if (isinstance(pae_ab, (int, float)) and pae_ab < LIS_PAE_CUTOFF) \
                or (isinstance(pae_ba, (int, float)) and pae_ba < LIS_PAE_CUTOFF):
            entry['lipdockq_n'] += 1
            # LIpDockQ2 keeps pDockQ2's per-direction cell means; a side's
            # cell only feeds that side when its own residue pLDDT and the
            # direction's PAE are both present (the reference valid-mask).
            for side, pae_value, row_index in ((0, pae_ab, a_index), (1, pae_ba, b_index)):
                plddt = plddt_values[row_index]
                if not isinstance(pae_value, (int, float)) \
                        or not isinstance(plddt, (int, float)) or not math.isfinite(plddt):
                    continue
                entry['lipdockq2_plddt'][side] += plddt
                entry['lipdockq2_decay'][side] += 1.0 / (1.0 + (pae_value / PDOCKQ2_PAE_SCALE) ** 2)
                entry['lipdockq2_n'][side] += 1
        # actifpTM (Varga et al. 2025, Bioinformatics 41(3):btaf107, as
        # approximated in LIVIA's lis.py): TM-score transform of the PAE
        # over contacted cells only, one row mean per interface residue.
        if isinstance(pae_ab, (int, float)):
            row = entry['actif_rows'].setdefault((0, a_index), [0.0, 0])
            row[0] += 1.0 / (1.0 + pae_ab ** 2 / actif_d0sq)
            row[1] += 1
        if isinstance(pae_ba, (int, float)):
            row = entry['actif_rows'].setdefault((1, b_index), [0.0, 0])
            row[0] += 1.0 / (1.0 + pae_ba ** 2 / actif_d0sq)
            row[1] += 1
        for row_index, column_index in ((first_index, second_index), (second_index, first_index)):
            side = 0 if residues[row_index]['chain'] == key[0] else 1
            plddt = plddt_values[row_index]
            if not isinstance(plddt, (int, float)) or not math.isfinite(plddt):
                continue
            pae = directed.get((row_index, column_index))
            if isinstance(pae, (int, float)) and math.isfinite(pae):
                entry['side_plddt'][side] += plddt
                entry['side_n'][side] += 1
                entry['side_t'][side] += 1.0 / (1.0 + (pae / PDOCKQ2_PAE_SCALE) ** 2)
    grouped = {}
    for (row_index, column), value in directed.items():
        if row_index > column:
            continue
        if min(value, directed.get((column, row_index), float('inf'))) < CONTACT_PAE_CUTOFF:
            key = (residues[row_index]['chain'], residues[column]['chain'])
            first, second = key if key[0] < key[1] else (key[1], key[0])
            entry = grouped.setdefault((first, second), {'pairs': 0, 'a': set(), 'b': set()})
            entry['pairs'] += 1
            side_a, side_b = (row_index, column) if residues[row_index]['chain'] == first else (column, row_index)
            entry['a'].add(side_a)
            entry['b'].add(side_b)
    truncated = False
    summary = []
    for (first, second), entry in sorted(grouped.items()):
        runs_a, runs_b = _index_ranges(sorted(entry['a'])), _index_ranges(sorted(entry['b']))
        if len(runs_a) > CONTACT_MAX_RANGES or len(runs_b) > CONTACT_MAX_RANGES:
            truncated = True
            runs_a, runs_b = runs_a[:CONTACT_MAX_RANGES], runs_b[:CONTACT_MAX_RANGES]
        summary.append({'a': first, 'b': second, 'pairs': entry['pairs'],
                        'resA': runs_a, 'resB': runs_b})
    score_rows = []
    for (first, second), entry in sorted(lis.items()):
        directions = [entry['sum'][side] / entry['count'][side] if entry['count'][side] else 0.0
                      for side in (0, 1)]
        contact_directions = [entry['contact_sum'][side] / entry['contact_count'][side]
                              if entry['contact_count'][side] else 0.0 for side in (0, 1)]
        lis_value = (directions[0] + directions[1]) / 2.0
        clis_value = (contact_directions[0] + contact_directions[1]) / 2.0
        ilis_value = math.sqrt(lis_value * clis_value)
        lia = entry['count'][0] + entry['count'][1]
        clia = entry['contact_count'][0] + entry['contact_count'][1]
        ilia_value = math.sqrt(lia * clia)
        score_rows.append({'a': first, 'b': second, 'lis': round(lis_value, 4),
                           'clis': round(clis_value, 4), 'ilis': round(ilis_value, 4),
                           'lia': lia, 'clia': clia, 'ilia': round(ilia_value, 1),
                           'ilisa': round(ilis_value * ilia_value, 2)})
        lir_ranges = [_index_ranges(sorted(entry['lir'][side])) for side in (0, 1)]
        clir_ranges = [_index_ranges(sorted(entry['clir'][side])) for side in (0, 1)]
        if any(len(runs) > CONTACT_MAX_RANGES for runs in lir_ranges + clir_ranges):
            lir_ranges = [runs[:CONTACT_MAX_RANGES] for runs in lir_ranges]
            clir_ranges = [runs[:CONTACT_MAX_RANGES] for runs in clir_ranges]
            score_rows[-1]['lirTruncated'] = True
        score_rows[-1]['lir'] = [len(entry['lir'][0]), len(entry['lir'][1])]
        score_rows[-1]['clir'] = [len(entry['clir'][0]), len(entry['clir'][1])]
        score_rows[-1]['lirRanges'] = lir_ranges
        score_rows[-1]['clirRanges'] = clir_ranges
        # LIpLDDT / cLIpLDDT (LIVIA): per-chain mean pLDDT over the LIR /
        # cLIR sets, all-or-nothing on missing pLDDT like pDockQ (a mean
        # over part of the set would silently overstate confidence).
        lir_plddt = [plddt_values[index] for index in entry['lir'][0] | entry['lir'][1]]
        if lir_plddt and all(isinstance(value, (int, float)) and math.isfinite(value)
                             for value in lir_plddt):
            score_rows[-1]['lipLddt'] = [
                round(sum(plddt_values[index] for index in entry['lir'][side])
                      / len(entry['lir'][side]), 1) for side in (0, 1)]
        clir_plddt = [plddt_values[index] for index in entry['clir'][0] | entry['clir'][1]]
        if clir_plddt and all(isinstance(value, (int, float)) and math.isfinite(value)
                              for value in clir_plddt):
            score_rows[-1]['clipLddt'] = [
                round(sum(plddt_values[index] for index in entry['clir'][side])
                      / len(entry['clir'][side]), 1) for side in (0, 1)]
        stats = pdockq_stats.get((first, second))
        if stats:
            interface_plddt = [plddt_values[index] for index in stats['interface']]
            if interface_plddt and all(isinstance(value, (int, float)) and math.isfinite(value)
                                       for value in interface_plddt):
                x = sum(interface_plddt) / len(interface_plddt) * math.log10(stats['n'])
                score_rows[-1]['pdockq'] = round(
                    PDOCKQ_L / (1.0 + math.exp(-PDOCKQ_K * (x - PDOCKQ_X0))) + PDOCKQ_B, 3)
            sides = []
            for side in (0, 1):
                if stats['side_n'][side]:
                    x = (stats['side_plddt'][side] / stats['side_n'][side]) \
                        * (stats['side_t'][side] / stats['side_n'][side])
                    sides.append(PDOCKQ2_L / (1.0 + math.exp(-PDOCKQ2_K * (x - PDOCKQ2_X0)))
                                 + PDOCKQ2_B)
            if sides:
                score_rows[-1]['pdockq2'] = round(max(sides), 3)
            # LIpDockQ / LIpDockQ2 (LIVIA): the same formulas over the
            # cLIR pair cells -- zero PAE-supported contacts is a real
            # "no interface" finding worth a literal 0.0 (reference
            # special case), while missing pLDDT stays an absent key.
            lipdockq_n = stats['lipdockq_n']
            score_rows[-1]['lipdockqn'] = lipdockq_n
            if lipdockq_n == 0:
                score_rows[-1]['lipdockq'] = 0.0
                score_rows[-1]['lipdockq2'] = 0.0
            else:
                clip = score_rows[-1].get('clipLddt')
                if clip:
                    weight_a, weight_b = len(entry['clir'][0]), len(entry['clir'][1])
                    x = (clip[0] * weight_a + clip[1] * weight_b) / (weight_a + weight_b) \
                        * math.log10(lipdockq_n)
                    score_rows[-1]['lipdockq'] = round(
                        PDOCKQ_L / (1.0 + math.exp(-PDOCKQ_K * (x - PDOCKQ_X0))) + PDOCKQ_B, 3)
                sides2 = []
                for side in (0, 1):
                    if stats['lipdockq2_n'][side]:
                        x = (stats['lipdockq2_plddt'][side] / stats['lipdockq2_n'][side]) \
                            * (stats['lipdockq2_decay'][side] / stats['lipdockq2_n'][side])
                        sides2.append(PDOCKQ2_L / (1.0 + math.exp(-PDOCKQ2_K * (x - PDOCKQ2_X0)))
                                      + PDOCKQ2_B)
                if sides2:
                    score_rows[-1]['lipdockq2'] = round(sum(sides2) / len(sides2), 3)
            # actifpTM: max over interface rows, then over the two chain
            # directions (ipTM convention); no PAE-backed contact cell on
            # either side leaves the key absent rather than guessing 0.
            actif_directions = []
            for side in (0, 1):
                rows = [values for (row_side, _), values in stats['actif_rows'].items()
                        if row_side == side and values[1]]
                if rows:
                    actif_directions.append(max(total / count for total, count in rows))
            if actif_directions:
                score_rows[-1]['actifptm'] = round(max(actif_directions), 4)
    result = {'contacts': summary, 'scores': score_rows, 'truncated': truncated}
    if lines:
        line_records = []
        lines_truncated = False
        for first, second in sorted(close_pairs):
            if len(line_records) >= CONTACT_MAX_LINES:
                lines_truncated = True
                break
            pae = min(directed.get((first, second), float('inf')),
                      directed.get((second, first), float('inf')))
            if not math.isfinite(pae):
                continue
            line_records.append({'i': first, 'j': second, 'pae': round(pae, 2)})
        result['lines'] = line_records
        result['linesTruncated'] = lines_truncated
    return result


def parse_confidence(path: Path) -> dict:
    """Read AF3/ColabFold/AFDB-style JSON without executing Python objects."""
    data = json.loads(_read(Path(path)), parse_constant=lambda value: None)
    if isinstance(data, list):
        data = data[0] if data and isinstance(data[0], dict) else {}
    if not isinstance(data, dict):
        raise ValueError('Confidence JSON must be an object or a one-object list.')
    result = {}
    for field in ('ptm', 'iptm', 'ranking_score'):
        value = _number(data.get(field))
        if value is not None:
            if field != 'ranking_score' and not 0 <= value <= 1:
                continue
            result['rankingScore' if field == 'ranking_score' else field] = value
    vector = data.get('plddt')
    if isinstance(vector, list) and vector and all(_number(x) is not None and 0 <= float(x) <= 100 for x in vector):
        result['plddt'] = [float(x) for x in vector]
    # AF3 multichain convention (output.md / EBI): chain_ptm / chain_iptm are
    # [num_chains] vectors; chain_iptm[i] is chain i's average interface
    # confidence against all other chains. Bounded to keep records small.
    for field, key in (('chain_ptm', 'chainPtm'), ('chain_iptm', 'chainIptm')):
        vector = data.get(field)
        if isinstance(vector, list) and 0 < len(vector) <= 64 and all(
                _number(x) is not None and 0 <= float(x) <= 1 for x in vector):
            result[key] = [float(x) for x in vector]
    matrix = data.get('pae', data.get('predicted_aligned_error'))
    if isinstance(matrix, list) and matrix:
        n = len(matrix)
        if n * n > 4_000_000:
            result['warnings'] = ['PAE exceeds the 2,000-token visualization limit; original JSON remains downloadable.']
        elif all(isinstance(row, list) and len(row) == n for row in matrix):
            if all(_number(x) is not None and float(x) >= 0 for row in matrix for x in row):
                result['pae'] = [[float(x) for x in row] for row in matrix]
    # ⟨PAE⟩_int per unordered chain pair (Zhu et al. 2023): mean of both
    # directed inter-chain blocks. Only with token_chain_ids aligned to the
    # matrix axes; never guessed from structure order.
    chain_ids = data.get('token_chain_ids')
    if 'pae' in result and isinstance(chain_ids, list) and len(chain_ids) == len(result['pae']) \
            and all(isinstance(x, str) and x and len(x) <= 128 for x in chain_ids):
        if 2 <= len(set(chain_ids)) <= 64:
            sums, counts = {}, {}
            for i, first in enumerate(chain_ids):
                row = result['pae'][i]
                for j, second in enumerate(chain_ids):
                    if first == second:
                        continue
                    key = (first, second) if first < second else (second, first)
                    sums[key] = sums.get(key, 0.0) + row[j]
                    counts[key] = counts.get(key, 0) + 1
            result['interfacePae'] = [{'a': a, 'b': b, 'mean': sums[(a, b)] / counts[(a, b)]}
                                      for (a, b) in sorted(sums)]
            # ipSAE per chain pair (Dunbrack 2025, Eq. 14-16; the metric the
            # AlphaFold DB displays): per aligned residue the mean TM-like
            # term over partner residues with PAE < cutoff, d0 scaled by the
            # qualifying count, then max over each direction. Pairs without
            # confident contacts score 0.
            best = {}
            for i, first in enumerate(chain_ids):
                row = result['pae'][i]
                for second in set(chain_ids):
                    if second == first:
                        continue
                    score = ipsae_row_score([row[j] for j, other in enumerate(chain_ids) if other == second])
                    if score is not None:
                        key = (first, second)
                        if score > best.get(key, 0.0):
                            best[key] = score
            result['ipSae'] = [{'a': a, 'b': b,
                                'value': round(max(best.get((a, b), 0.0), best.get((b, a), 0.0)), 4)}
                               for a, b in sorted({(x, y) for x in set(chain_ids) for y in set(chain_ids) if x < y})]
    return result


# --- NumPy .npy / .npz PAE import (Boltz pae_*.npz, Chai-1 / generic .npy) --
# Container layout follows the official numpy.lib.format specification: the
# first 6 bytes are the magic \x93NUMPY, then 1-byte major and minor format
# versions, then a little-endian header length (2 bytes for format 1.x,
# 4 bytes for 2.x/3.x), then an ASCII/UTF-8 Python literal
# {descr, fortran_order, shape} padded with spaces to 64-byte alignment and
# terminated by a newline, then the raw array bytes. An .npz file is a zip
# archive containing one .npy member per array. Object dtypes are pickles and
# are rejected without deserialization (uploaded files are untrusted).
_NPY_MAGIC = b'\x93NUMPY'
_NPY_MAX_CELLS = 4_000_000  # matches the JSON PAE visualization limit
_NPY_SCALARS = {'f2': 'e', 'f4': 'f', 'f8': 'd', 'i1': 'b', 'i2': 'h',
                'i4': 'i', 'i8': 'q', 'u1': 'B', 'u2': 'H', 'u4': 'I', 'u8': 'Q'}


def _parse_npy_bytes(data: bytes, source_name: str = 'NumPy array') -> list:
    if len(data) < 10 or data[:6] != _NPY_MAGIC:
        raise ValueError(f'{source_name} is not a NumPy .npy array (magic \\x93NUMPY missing).')
    major, minor = data[6], data[7]
    if major > 3:
        raise ValueError(f'{source_name} uses unsupported .npy format version {major}.{minor}.')
    offset = 8
    if major == 1:
        (header_len,) = struct.unpack_from('<H', data, offset)
        offset += 2
    else:
        (header_len,) = struct.unpack_from('<I', data, offset)
        offset += 4
    header_end = offset + header_len
    if header_end > len(data):
        raise ValueError(f'{source_name} has a truncated .npy header.')
    try:
        header = ast.literal_eval(data[offset:header_end].decode('utf-8', 'replace').strip())
    except (SyntaxError, ValueError) as exc:
        raise ValueError(f'{source_name} has an unreadable .npy header: {exc}') from exc
    if not isinstance(header, dict):
        raise ValueError(f'{source_name} has an invalid .npy header dictionary.')
    descr, fortran_order, shape = header.get('descr'), header.get('fortran_order'), header.get('shape')
    if not isinstance(descr, str):
        raise ValueError(f'{source_name} uses a structured dtype; only scalar numeric arrays are supported.')
    descr = '<' + descr[1:] if descr[:1] == '=' else descr
    byte_order = descr[:1]
    if byte_order not in ('<', '>', '|'):
        byte_order = '<'
    char = _NPY_SCALARS.get(descr[1:].lower())
    if char is None:
        if descr[1:].lower() == 'o' or 'O' in descr:
            raise ValueError(f'{source_name} stores Python objects (pickles); object arrays are not accepted.')
        raise ValueError(f"{source_name} uses unsupported dtype {descr!r}.")
    if byte_order == '|' and char.lower() not in 'bB?':
        byte_order = '<'
    item = struct.calcsize(char)
    if not (isinstance(shape, tuple) and len(shape) == 2
            and all(isinstance(v, int) and v > 0 for v in shape)):
        raise ValueError(f'{source_name} is not a 2-D array; a PAE matrix is required.')
    n, m = shape
    if n != m:
        raise ValueError(f'{source_name} is {n}x{m}; a PAE matrix must be square.')
    if n * m > _NPY_MAX_CELLS:
        raise ValueError(f'{source_name} has {n}x{m} cells, above the 2,000-token visualization limit.')
    flat_end = header_end + n * m * item
    if flat_end > len(data):
        raise ValueError(f'{source_name} array data is truncated ({len(data) - header_end} of '
                         f'{n * m * item} expected bytes present).')
    values = struct.unpack_from(f'{byte_order}{n * m}{char}', data, header_end)
    cells = [[0.0] * m for _ in range(n)]
    for index, value in enumerate(values):
        # Column-major storage: flat[k] is cell[k % n][k // n].
        row, column = (index % n, index // n) if fortran_order is True else divmod(index, m)
        cells[row][column] = float(value)
    return cells


def parse_pae_npy(data: bytes, *, source_name: str = 'npy file') -> list:
    """Parse a square 2-D float/integer .npy array into a PAE matrix."""
    return _parse_npy_bytes(data, source_name)


def parse_pae_npz(data: bytes, *, source_name: str = 'npz file') -> list:
    """Pick the PAE array out of a .npz zip of .npy members.

    Boltz writes one PAE array per pae_*_model_*.npz artifact; other tools may
    bundle several arrays. Selection never guesses: a member whose stem
    contains "pae" wins when unique, a single member is used directly, and
    anything else fails with the available array names spelled out.
    """
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise ValueError(f'{source_name} is not a readable zip/.npz archive.') from exc
    with archive:
        infos = archive.infolist()
        members = [info for info in infos if info.filename.lower().endswith('.npy')]
        names = ', '.join(info.filename for info in infos) or 'no entries'
        if not members:
            raise ValueError(f'{source_name} contains no .npy arrays (found: {names}).')
        if len(members) == 1:
            chosen = members[0]
        else:
            preferred = [info for info in members if 'pae' in Path(info.filename).stem.lower()]
            if len(preferred) == 1:
                chosen = preferred[0]
            elif len(preferred) > 1:
                raise ValueError(f'{source_name} contains multiple PAE arrays '
                                 f"({', '.join(i.filename for i in preferred)}); remove the extras.")
            else:
                raise ValueError(f'{source_name} contains multiple arrays and none is named '
                                 f"pae ({', '.join(i.filename for i in members)}).")
        if chosen.file_size > 128 * 1024 * 1024:
            raise ValueError(f'{source_name} member {chosen.filename} exceeds the 128 MiB limit.')
        return _parse_npy_bytes(archive.read(chosen), f'{source_name}:{chosen.filename}')

