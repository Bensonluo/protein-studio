"""Scientific values, bounded PAE memory, paths, and top-model extraction."""
import copy
import hashlib
import json
from pathlib import Path
import tempfile
import tracemalloc
import unittest
from unittest.mock import patch

from backend import engine, parsers, result_artifacts as artifacts


class ResultArtifactsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve()
        self.addCleanup(self.tmp.cleanup)

    def source(self, data, name='confidence.json'):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data), encoding='utf-8')
        return path

    def af3_sample(self, index, summary, full=None):
        name = f'seed-1_sample-{index}'
        directory = self.root / name
        directory.mkdir()
        path = directory / 'protein_model.pdb'
        path.write_text(
            'ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00 90.00           C  \n'
            'ATOM      2  CA  GLY A   2       1.000   0.000   0.000  1.00 80.00           C  \n')
        if summary is not None:
            self.source(summary, name + '/protein_summary_confidences.json')
        self.source(full or {'pae': [[0, index + 1], [3, 0]]}, name + '/protein_confidences.json')
        return path

    def test_float64_roundtrip_preserves_direction_precision_and_source_bytes(self):
        matrix = [[0, 0.12345678901234567], [31.749999999999996, 0]]
        source = self.source({'pae': matrix, 'token_chain_ids': ['A', 'B'], 'token_res_ids': [1, 1], 'ptm': .7})
        original = source.read_bytes()
        result = artifacts.stream_confidence(source, self.root, build_pae=True)
        desc = result['paeArtifact']
        self.assertEqual(result['pae'], matrix)
        self.assertEqual(artifacts.read_pae(desc, self.root)['values'], matrix)
        self.assertEqual(desc['axisKind'], 'token')
        self.assertEqual(desc['bytes'], 32)
        self.assertEqual(desc['sourceSha256'], hashlib.sha256(original).hexdigest())
        self.assertEqual(source.read_bytes(), original)
        binary = self.root / desc['storageRelativePath']
        self.assertEqual(desc['sha256'], hashlib.sha256(binary.read_bytes()).hexdigest())

    def test_afdb_single_object_list_and_scalar_only_mode(self):
        source = self.source([{'predicted_aligned_error': [[0, 2], [5, 0]], 'plddt': [91, 87], 'ptm': .9}])
        scalar = artifacts.stream_confidence(source, self.root)
        self.assertEqual(scalar, {'plddt': [91., 87.], 'ptm': .9})
        self.assertFalse((self.root / '.result-artifacts').exists())
        result = artifacts.stream_confidence(source, self.root, build_pae=True, axis_kind='residue')
        self.assertEqual(result['pae'], [[0, 2], [5, 0]])

    def test_chain_confidence_vectors_follow_af3_semantics(self):
        source = self.source({'ptm': .8, 'chain_ptm': [.82, .55], 'chain_iptm': [.71, .48]})
        result = artifacts.stream_confidence(source, self.root)
        self.assertEqual(result['chainPtm'], [.82, .55])
        self.assertEqual(result['chainIptm'], [.71, .48])
        trimmed = artifacts.stream_confidence(self.source({'chain_ptm': [.5] * 100}), self.root)
        self.assertEqual(len(trimmed['chainPtm']), 64)
        self.assertTrue(any('64-chain' in warning for warning in trimmed['warnings']))
        duplicate = self.root / 'duplicate-chains.json'
        duplicate.write_text('{"chain_ptm": [.5], "ptm": 0.9, "chain_ptm": [.6]}', encoding='utf-8')
        for bad in (self.source({'chain_ptm': [.5, 1.5]}),
                    self.source({'chain_iptm': [.5, 'x']}), duplicate):
            with self.assertRaises(ValueError):
                artifacts.stream_confidence(bad, self.root)
        parsed = parsers.parse_confidence(self.source({'chain_ptm': [.9, .4], 'chain_iptm': [.7, .3]}))
        self.assertEqual(parsed['chainPtm'], [.9, .4])
        self.assertEqual(parsed['chainIptm'], [.7, .3])
        self.assertNotIn('chainPtm', parsers.parse_confidence(self.source({'chain_ptm': [.9, 1.4]})))

    def test_interface_pae_means_follow_zhu_2023_convention(self):
        source = self.source({'pae': [[0, 2], [5, 0]], 'token_chain_ids': ['A', 'B']})
        result = artifacts.stream_confidence(source, self.root, build_pae=True)
        self.assertEqual(result['interfacePae'], [{'a': 'A', 'b': 'B', 'mean': 3.5}])
        single = artifacts.stream_confidence(
            self.source({'pae': [[0, 1], [2, 0]], 'token_chain_ids': ['A', 'A']}), self.root, build_pae=True)
        self.assertNotIn('interfacePae', single)
        self.assertNotIn('warnings', single)
        many = [f'c{index}' for index in range(65)]
        oversized = artifacts.stream_confidence(
            self.source({'pae': [[0.0] * 65] * 65, 'token_chain_ids': many}), self.root, build_pae=True)
        self.assertNotIn('interfacePae', oversized)
        self.assertTrue(any('Interface PAE summary skipped' in warning for warning in oversized['warnings']))
        parsed = parsers.parse_confidence(self.source({'pae': [[0, 2], [5, 0]], 'token_chain_ids': ['A', 'B']}))
        self.assertEqual(parsed['interfacePae'], [{'a': 'A', 'b': 'B', 'mean': 3.5}])
        self.assertNotIn('interfacePae', parsers.parse_confidence(
            self.source({'pae': [[0, 2], [5, 0]], 'token_chain_ids': ['A', 'B', 'C']})))
        self.assertNotIn('interfacePae', parsers.parse_confidence(
            self.source({'pae': [[0, 2], [5, 0]], 'token_chain_ids': [1, 2]})))

    def test_interface_ipsae_follows_dunbrack_2025_convention(self):
        result = artifacts.stream_confidence(
            self.source({'pae': [[0, 3], [3, 0]], 'token_chain_ids': ['A', 'B']}), self.root, build_pae=True)
        # 3 A < cutoff with one qualifying partner: d0 = 1.0, term 1/(1+3^2) = 0.1.
        self.assertEqual(result['ipSae'], [{'a': 'A', 'b': 'B', 'value': 0.1}])
        high = artifacts.stream_confidence(
            self.source({'pae': [[0, 30], [30, 0]], 'token_chain_ids': ['A', 'B']}), self.root, build_pae=True)
        self.assertEqual(high['ipSae'], [{'a': 'A', 'b': 'B', 'value': 0.0}])
        directed = artifacts.stream_confidence(
            self.source({'pae': [[0, 1], [9, 0]], 'token_chain_ids': ['A', 'B']}), self.root, build_pae=True)
        # A->B sees 1 A (score 0.5) while B->A sees 9 A (score 1/82): the pair keeps the max direction.
        self.assertEqual(directed['ipSae'], [{'a': 'A', 'b': 'B', 'value': 0.5}])
        sized = [[0.0] * 31 for _ in range(31)]
        for index in range(1, 31):
            sized[0][index] = sized[index][0] = 3.0
        grown = artifacts.stream_confidence(
            self.source({'pae': sized, 'token_chain_ids': ['A'] + ['B'] * 30}), self.root, build_pae=True)
        # 30 qualifying partners cross into the d0 formula: 1.24*cbrt(15)-1.8.
        self.assertAlmostEqual(grown['ipSae'][0]['value'], 0.1496, places=3)
        self.assertNotIn('ipSae', artifacts.stream_confidence(
            self.source({'pae': [[0, 1], [2, 0]], 'token_chain_ids': ['A', 'A']}), self.root, build_pae=True))
        parsed = parsers.parse_confidence(
            self.source({'pae': [[0, 3], [3, 0]], 'token_chain_ids': ['A', 'B']}))
        self.assertEqual(parsed['ipSae'], [{'a': 'A', 'b': 'B', 'value': 0.1}])
        self.assertNotIn('ipSae', parsers.parse_confidence(
            self.source({'pae': [[0, 2], [5, 0]], 'token_chain_ids': ['A', 'B', 'C']})))

    def test_interface_contacts_follow_afdb_pair_convention(self):
        residues = [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0},
                    {'chain': 'A', 'x': 1.0, 'y': 0.0, 'z': 0.0},
                    {'chain': 'B', 'x': 10.0, 'y': 0.0, 'z': 0.0},
                    {'chain': 'B', 'x': 40.0, 'y': 0.0, 'z': 0.0}]
        close = parsers.interface_contacts([[0, 0, 5, 0], [0, 0, 5, 0], [5, 5, 0, 0], [0, 0, 0, 0]], residues)
        # The 9/10 A geometry carries no 8 A contact pair, so the AFM-LIS
        # scores list LIS over every confident cell but zero cLIS/iLIS.
        self.assertEqual(close, {'contacts': [{'a': 'A', 'b': 'B', 'pairs': 2,
                                               'resA': [[0, 1]], 'resB': [[2, 2]]}],
                                 'scores': [{'a': 'A', 'b': 'B', 'lis': 0.7917, 'clis': 0.0,
                                             'ilis': 0.0, 'lia': 8, 'clia': 0,
                                             'ilia': 0.0, 'ilisa': 0.0,
                                             'lir': [2, 2], 'clir': [0, 0],
                                             'lirRanges': [[[0, 1]], [[2, 3]]],
                                             'clirRanges': [[], []]}], 'truncated': False})
        # The pair qualifies on the lower directed PAE only: 3 vs 12.
        directed = parsers.interface_contacts([[0, 0, 3, 0], [0, 0, 12, 0], [12, 12, 0, 0], [0, 0, 0, 0]], residues)
        self.assertEqual(directed['contacts'], [{'a': 'A', 'b': 'B', 'pairs': 1,
                                                 'resA': [[0, 0]], 'resB': [[2, 2]]}])
        distant = parsers.interface_contacts([[0, 0, 5, 0], [0, 0, 5, 0], [5, 5, 0, 0], [0, 0, 0, 0]],
                                              [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0},
                                               {'chain': 'A', 'x': 1.0, 'y': 0.0, 'z': 0.0},
                                               {'chain': 'B', 'x': 40.0, 'y': 0.0, 'z': 0.0},
                                               {'chain': 'B', 'x': 41.0, 'y': 0.0, 'z': 0.0}])
        self.assertEqual(distant['contacts'], [])
        alternating = []
        for step in range(600):
            alternating.extend(({'chain': 'A', 'x': 0.0, 'y': step * 100.0, 'z': 0.0},
                                {'chain': 'B', 'x': 10.0, 'y': step * 100.0, 'z': 0.0}))
        rows = []
        for index in range(1200):
            rows.append([5.0 if abs(column - index) == 1 and min(column, index) % 2 == 0 else 0.0
                         for column in range(1200)])
        crowded = parsers.interface_contacts(rows, alternating)
        self.assertTrue(crowded['truncated'])
        self.assertEqual(len(crowded['contacts'][0]['resA']), 512)

    def test_interface_lines_follow_chimerax_contacts_convention(self):
        # ChimeraX alphafold contacts: cross-chain pairs within 8 A get lines
        # colored by the pair's lower directed PAE - no PAE cutoff on distance.
        residues = [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0},
                    {'chain': 'A', 'x': 1.0, 'y': 0.0, 'z': 0.0},
                    {'chain': 'B', 'x': 7.5, 'y': 0.0, 'z': 0.0},
                    {'chain': 'B', 'x': 40.0, 'y': 0.0, 'z': 0.0}]
        matrix = [[0, 0, 3, 0], [0, 0, 12, 0], [12, 12, 0, 0], [0, 0, 0, 0]]
        close = parsers.interface_contacts(matrix, residues, lines=True)
        # Distance-only selection: the 12 A-PAE pair still draws; its color
        # carries the confidence (ChimeraX has no PAE cutoff on lines).
        self.assertEqual(close['lines'], [{'i': 0, 'j': 2, 'pae': 3.0}, {'i': 1, 'j': 2, 'pae': 12.0}])
        self.assertFalse(close['linesTruncated'])
        # 9 A still counts as an ipSAE-style contact (15 A) but draws no line.
        beyond = parsers.interface_contacts(matrix,
                                            [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0},
                                             {'chain': 'A', 'x': 1.0, 'y': 0.0, 'z': 0.0},
                                             {'chain': 'B', 'x': 9.5, 'y': 0.0, 'z': 0.0},
                                             {'chain': 'B', 'x': 40.0, 'y': 0.0, 'z': 0.0}], lines=True)
        self.assertEqual(beyond['contacts'][0]['pairs'], 1)
        self.assertEqual(beyond['lines'], [])
        # Pairs whose PAE cells are missing cannot be colored and are skipped.
        missing = parsers.interface_contacts([[None, None], [None, 0.0]],
                                              [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0},
                                               {'chain': 'B', 'x': 1.0, 'y': 0.0, 'z': 0.0}], lines=True)
        self.assertEqual(missing['lines'], [])
        self.assertEqual(missing['contacts'], [])
        # A crowded 8 A lattice caps the exported lines honestly.
        crowded = []
        for step in range(600):
            crowded.extend(({'chain': 'A', 'x': 0.0, 'y': step * 1.0, 'z': 0.0},
                            {'chain': 'B', 'x': 7.0, 'y': step * 1.0, 'z': 0.0}))
        rows = [[5.0] * 1200 for _ in range(1200)]
        packed = parsers.interface_contacts(rows, crowded, lines=True)
        self.assertEqual(len(packed['lines']), 2048)
        self.assertTrue(packed['linesTruncated'])
        # The default call keeps the pre-lines contract shape; the AFM-LIS
        # scores are additive and always present.
        legacy = parsers.interface_contacts(matrix, residues)
        self.assertNotIn('lines', legacy)
        self.assertNotIn('linesTruncated', legacy)
        self.assertIn('scores', legacy)

    def test_interface_scores_follow_afm_lis_convention(self):
        # AFM-LIS / LIVIA (Kim et al. 2024; Kim & Perrimon 2026): confidence
        # 1 - PAE/12 over cells below the ROC-optimized cutoff, directional
        # means averaged, contact-filtered cLIS and iLIS = sqrt(LIS * cLIS).
        residues = [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0},
                    {'chain': 'A', 'x': 0.0, 'y': 30.0, 'z': 0.0},
                    {'chain': 'A', 'x': 0.0, 'y': 60.0, 'z': 0.0},
                    {'chain': 'B', 'x': 5.0, 'y': 0.0, 'z': 0.0},
                    {'chain': 'B', 'x': 40.0, 'y': 0.0, 'z': 0.0}]
        matrix = [[1, 1, 1, 4, 16], [1, 1, 1, 8, 20], [1, 1, 1, 12, 0],
                  [2, 30, 6, 1, 1], [13, 3, 36, 1, 1]]
        close = parsers.interface_contacts(matrix, residues, lines=True)
        # Direction A->B confidences 1-4/12, 1-8/12, 1-0/12 (the PAE=12 cell
        # carries zero confidence and drops out) mean 2/3; B->A 0.8333, 0.5,
        # 0.75 mean 0.6944; LIS 0.6806 over LIA=6 cells. Only A0-B0 (5 A)
        # contacts: both directions keep 0.6667 / 0.8333, cLIS 0.75, cLIA 2.
        self.assertEqual(close['scores'], [{'a': 'A', 'b': 'B', 'lis': 0.6806,
                                            'clis': 0.75, 'ilis': 0.7144, 'lia': 6,
                                            'clia': 2, 'ilia': 3.5, 'ilisa': 2.47,
                                            'lir': [3, 2], 'clir': [1, 1],
                                            'lirRanges': [[[0, 2]], [[3, 4]]],
                                            'clirRanges': [[[0, 0]], [[3, 3]]],
                                            'lipdockqn': 1, 'actifptm': 0.007}])
        # Same confident PAE block with no pair within 8 A: LIS stays but the
        # geometric mean forces iLIS to 0 - the false-positive class LIVIA
        # zeroes out (confident but physically distant).
        far = [dict(residue) for residue in residues]
        far[3]['x'], far[4]['x'] = 50.0, 90.0
        distant = parsers.interface_contacts(matrix, far)
        self.assertEqual(distant['scores'], [{'a': 'A', 'b': 'B', 'lis': 0.6806,
                                              'clis': 0.0, 'ilis': 0.0, 'lia': 6,
                                              'clia': 0, 'ilia': 0.0, 'ilisa': 0.0,
                                              'lir': [3, 2], 'clir': [0, 0],
                                              'lirRanges': [[[0, 2]], [[3, 4]]],
                                              'clirRanges': [[], []]}])
        # No cell below the cutoff leaves the pair unlisted rather than 0.
        self.assertEqual(parsers.interface_contacts([[30.0] * 5 for _ in range(5)],
                                                    residues)['scores'], [])
        # Missing PAE cells are skipped, never guessed.
        sparse = [[None, None, None, 4, None], [None] * 5, [None] * 5,
                  [2, None, None, 1, 1], [None, 3, None, 1, 1]]
        skipped = parsers.interface_contacts(sparse, residues)
        self.assertEqual(skipped['scores'][0]['lia'], 3)

    def test_interface_scores_carry_pdockq_family(self):
        # pDockQ / pDockQ2 (Bryant et al. 2022 Nat Commun; Zhu et al. 2023
        # Bioinformatics): fitted-DockQ sigmoid scores over the same C-alpha
        # <= 8 A contact set the lines use. pDockQ averages pLDDT over the
        # pair's interface residues times log10 of the contact count; pDockQ2
        # is per direction (contact-cell mean pLDDT times mean 1/(1+(PAE/10)^2))
        # aggregated as the max of the two directions.
        residues = [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0, 'plddt': 90.0},
                    {'chain': 'A', 'x': 0.0, 'y': 30.0, 'z': 0.0, 'plddt': 80.0},
                    {'chain': 'A', 'x': 0.0, 'y': 60.0, 'z': 0.0, 'plddt': 75.0},
                    {'chain': 'B', 'x': 5.0, 'y': 0.0, 'z': 0.0, 'plddt': 85.0},
                    {'chain': 'B', 'x': 40.0, 'y': 0.0, 'z': 0.0, 'plddt': 60.0},
                    {'chain': 'B', 'x': 5.0, 'y': 30.0, 'z': 0.0, 'plddt': 70.0}]
        matrix = [[0.0 if residues[i]['chain'] == residues[j]['chain'] else 4.0
                   for j in range(6)] for i in range(6)]
        scores = parsers.interface_contacts(matrix, residues)['scores']
        # Two 5 A contacts (A0-B0, A1-B2): pDockQ x = 81.25 * log10(2);
        # pDockQ2 side A x = 85.0 * 1/(1+(4/10)^2) = 73.28 is the max.
        self.assertEqual(scores[0]['pdockq'], 0.019)
        self.assertEqual(scores[0]['pdockq2'], 0.395)
        # Without pLDDT neither key is guessed.
        for residue in residues:
            residue.pop('plddt')
        scores = parsers.interface_contacts(matrix, residues)['scores']
        self.assertNotIn('pdockq', scores[0])
        self.assertNotIn('pdockq2', scores[0])
        # Contact cells with missing PAE keep pDockQ but drop pDockQ2.
        partial = [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0, 'plddt': 90.0},
                   {'chain': 'A', 'x': 0.0, 'y': 10.0, 'z': 0.0, 'plddt': 80.0},
                   {'chain': 'B', 'x': 5.0, 'y': 0.0, 'z': 0.0, 'plddt': 85.0}]
        sparse = [[0.0, 0.0, None], [0.0, 0.0, 4.0], [None, 4.0, 0.0]]
        scores = parsers.interface_contacts(sparse, partial)['scores']
        self.assertEqual(scores[0]['pdockq'], 0.018)
        self.assertNotIn('pdockq2', scores[0])

    def test_attach_interface_contacts_requires_aligned_residue_axes(self):
        result = artifacts.stream_confidence(
            self.source({'pae': [[0, 3], [3, 0]]}), self.root, build_pae=True, axis_kind='residue')
        payload = {'residues': [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0},
                                {'chain': 'B', 'x': 7.0, 'y': 0.0, 'z': 0.0}]}
        artifacts.attach_interface_contacts(payload, result['paeArtifact'], self.root)
        self.assertEqual(payload['interfaceContacts'], [{'a': 'A', 'b': 'B', 'pairs': 1,
                                                         'resA': [[0, 0]], 'resB': [[1, 1]]}])
        self.assertEqual(payload['interfaceLines'], [{'i': 0, 'j': 1, 'pae': 3.0}])
        # The 7 A geometry is also a contact pair, so cLIS equals LIS and the
        # AFM-LIS scores ride along the same aligned-join path.
        self.assertEqual(payload['interfaceScores'], [{'a': 'A', 'b': 'B', 'lis': 0.75,
                                                       'clis': 0.75, 'ilis': 0.75, 'lia': 2,
                                                       'clia': 2, 'ilia': 2.0, 'ilisa': 1.5,
                                                       'lir': [1, 1], 'clir': [1, 1],
                                                       'lirRanges': [[[0, 0]], [[1, 1]]],
                                                       'clirRanges': [[[0, 0]], [[1, 1]]],
                                                       'lipdockqn': 1, 'actifptm': 0.0031}])
        # Row count differing from residues, or a token-kind axis where a
        # residue can span tokens, never guesses a join.
        for bad in ({'residues': payload['residues'][:1]}, {'residues': payload['residues'] + [None]}):
            artifacts.attach_interface_contacts(dict(bad), result['paeArtifact'], self.root)
            self.assertNotIn('interfaceContacts', bad)
            self.assertNotIn('interfaceLines', bad)
            self.assertNotIn('interfaceScores', bad)
        token = artifacts.stream_confidence(
            self.source({'pae': [[0, 3], [3, 0]], 'token_chain_ids': ['A', 'B']}), self.root, build_pae=True)
        skipped = {'residues': payload['residues']}
        artifacts.attach_interface_contacts(skipped, token['paeArtifact'], self.root)
        self.assertNotIn('interfaceContacts', skipped)
        self.assertNotIn('interfaceLines', skipped)
        self.assertNotIn('interfaceScores', skipped)

    def test_interface_scores_carry_lir_clir_sets(self):
        # LIR / cLIR (AFM-LIS / LIVIA, Kim et al. 2026): local interaction
        # residues are residues with at least one PAE < 12 A cell to the
        # partner chain; cLIR keeps only those also in a C-alpha <= 8 A
        # contact (the C-beta <= 8 A convention, C-alpha variant as stored).
        # Residue-level evidence for the confident-but-distant class: A2/A3
        # are LIR only through far-away B5 (78 A) and never reach cLIR.
        # LIpLDDT / cLIpLDDT average pLDDT over those sets per chain
        # (LIVIA CSV columns); all-or-nothing on missing pLDDT like pDockQ.
        residues = [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0, 'plddt': 90.0},
                    {'chain': 'A', 'x': 0.0, 'y': 10.0, 'z': 0.0, 'plddt': 80.0},
                    {'chain': 'A', 'x': 0.0, 'y': 20.0, 'z': 0.0, 'plddt': 70.0},
                    {'chain': 'A', 'x': 0.0, 'y': 60.0, 'z': 0.0, 'plddt': 60.0},
                    {'chain': 'B', 'x': 5.0, 'y': 5.0, 'z': 0.0, 'plddt': 85.0},
                    {'chain': 'B', 'x': 50.0, 'y': 0.0, 'z': 0.0, 'plddt': 55.0}]
        matrix = [[0, 0, 0, 0, 2, 30],
                  [0, 0, 0, 0, 10, 20],
                  [0, 0, 0, 0, 13, 11],
                  [0, 0, 0, 0, 30, 1],
                  [2, 10, 13, 30, 0, 0],
                  [30, 20, 11, 1, 0, 0]]
        scores = parsers.interface_contacts(matrix, residues)['scores']
        self.assertEqual(scores[0]['lir'], [4, 2])
        self.assertEqual(scores[0]['clir'], [2, 1])
        self.assertEqual(scores[0]['lirRanges'], [[[0, 3]], [[4, 5]]])
        self.assertEqual(scores[0]['clirRanges'], [[[0, 1]], [[4, 4]]])
        # LIR means: A (90+80+70+60)/4=75.0, B (85+55)/2=70.0; cLIR means:
        # A (90+80)/2=85.0, B 85.0 (B5 with its 55 never reaches cLIR).
        self.assertEqual(scores[0]['lipLddt'], [75.0, 70.0])
        self.assertEqual(scores[0]['clipLddt'], [85.0, 85.0])
        # No pair within 8 A keeps every LIR residue but empties cLIR
        # (same geometry-only honesty as the iLIS zeroing); cLIpLDDT
        # drops with the empty set while LIpLDDT survives.
        far = [dict(residue) for residue in residues]
        far[4]['x'], far[4]['y'] = 80.0, 80.0
        scores = parsers.interface_contacts(matrix, far)['scores']
        self.assertEqual(scores[0]['lir'], [4, 2])
        self.assertEqual(scores[0]['clir'], [0, 0])
        self.assertEqual(scores[0]['clirRanges'], [[], []])
        self.assertEqual(scores[0]['lipLddt'], [75.0, 70.0])
        self.assertNotIn('clipLddt', scores[0])
        self.assertNotIn('lirTruncated', scores[0])
        # Missing or partial pLDDT never guesses a mean (pDockQ precedent).
        bare = [{key: value for key, value in residue.items() if key != 'plddt'}
                for residue in residues]
        scores = parsers.interface_contacts(matrix, bare)['scores']
        self.assertNotIn('lipLddt', scores[0])
        self.assertNotIn('clipLddt', scores[0])
        partial = [dict(residue) for residue in residues]
        partial[2].pop('plddt')
        scores = parsers.interface_contacts(matrix, partial)['scores']
        self.assertNotIn('lipLddt', scores[0])
        # A2 sits in LIR but never in cLIR, so cLIpLDDT stays computable
        # over its own set (per-set gating, not a shared union).
        self.assertEqual(scores[0]['clipLddt'], [85.0, 85.0])
        partial[0].pop('plddt')
        scores = parsers.interface_contacts(matrix, partial)['scores']
        self.assertNotIn('lipLddt', scores[0])
        self.assertNotIn('clipLddt', scores[0])

    def test_interface_scores_carry_lipdockq_family(self):
        # LIpDockQ / LIpDockQ2 (LIVIA, Kim & Perrimon 2026): the pDockQ /
        # pDockQ2 formulas restricted to cLIR-qualifying pair cells -- a
        # contacted cell (C-alpha <= 8 A) with PAE <= 12 A in EITHER
        # direction (either_contact in flyark's lis.py), so contacts the
        # PAE does not support no longer count. N counts cells once, not
        # per direction; LIpDockQ averages cLIpLDDT weighted by per-side
        # cLIR counts; LIpDockQ2 keeps pDockQ2's per-direction
        # decay-x-pLDDT cell means and reports their two-value mean.
        residues = [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0, 'plddt': 90.0},
                    {'chain': 'A', 'x': 0.0, 'y': 10.0, 'z': 0.0, 'plddt': 80.0},
                    {'chain': 'A', 'x': 0.0, 'y': 20.0, 'z': 0.0, 'plddt': 70.0},
                    {'chain': 'A', 'x': 0.0, 'y': 60.0, 'z': 0.0, 'plddt': 60.0},
                    {'chain': 'B', 'x': 5.0, 'y': 5.0, 'z': 0.0, 'plddt': 85.0},
                    {'chain': 'B', 'x': 50.0, 'y': 0.0, 'z': 0.0, 'plddt': 55.0}]
        matrix = [[0, 0, 0, 0, 2, 30],
                  [0, 0, 0, 0, 10, 20],
                  [0, 0, 0, 0, 13, 11],
                  [0, 0, 0, 0, 30, 1],
                  [2, 10, 13, 30, 0, 0],
                  [30, 20, 11, 1, 0, 0]]
        # Close cells (A0,B4) PAE 2/2 and (A1,B4) PAE 10/10 both qualify:
        # N=2; cLIpLDDT (85,85) weighted by cLIR counts (2,1) stays 85.0.
        scores = parsers.interface_contacts(matrix, residues)['scores']
        self.assertEqual(scores[0]['lipdockqn'], 2)
        self.assertEqual(scores[0]['lipdockq'], 0.019)
        self.assertEqual(scores[0]['lipdockq2'], 0.208)
        # One-directional confidence still qualifies the cell (either
        # direction, not both): B-side decay now reads the 30 A value.
        asymmetric = [[0, 0, 0, 0, 2, 30],
                      [0, 0, 0, 0, 10, 20],
                      [0, 0, 0, 0, 13, 11],
                      [0, 0, 0, 0, 30, 1],
                      [30, 10, 13, 30, 0, 0],
                      [30, 20, 11, 1, 0, 0]]
        scores = parsers.interface_contacts(asymmetric, residues)['scores']
        self.assertEqual(scores[0]['lipdockqn'], 2)
        self.assertEqual(scores[0]['lipdockq'], 0.019)
        self.assertEqual(scores[0]['lipdockq2'], 0.114)
        # A cLIR residue without pLDDT voids LIpDockQ (no guessed mean)
        # but LIpDockQ2 keeps the per-direction valid-cell masking: the
        # A direction falls back to its one usable cell (A1, PAE 10).
        miss = [dict(residue) for residue in residues]
        miss[0].pop('plddt')
        scores = parsers.interface_contacts(matrix, miss)['scores']
        self.assertNotIn('lipdockq', scores[0])
        self.assertEqual(scores[0]['lipdockq2'], 0.129)
        # Contacted but PAE-unsupported cells (14/20 > 12 both ways) give
        # the reference implementation's literal zero, not an absent key.
        unsupported = [[0, 0, 0, 0, 14, 30],
                       [0, 0, 0, 0, 20, 20],
                       [0, 0, 0, 0, 13, 11],
                       [0, 0, 0, 0, 30, 1],
                       [14, 20, 13, 30, 0, 0],
                       [30, 20, 11, 1, 0, 0]]
        scores = parsers.interface_contacts(unsupported, residues)['scores']
        self.assertEqual(scores[0]['lipdockqn'], 0)
        self.assertEqual(scores[0]['lipdockq'], 0.0)
        self.assertEqual(scores[0]['lipdockq2'], 0.0)
        # No structural contacts at all -> no cLIR basis, keys absent.
        far = [dict(residue) for residue in residues]
        far[4]['x'], far[4]['y'] = 80.0, 80.0
        scores = parsers.interface_contacts(matrix, far)['scores']
        self.assertNotIn('lipdockqn', scores[0])
        self.assertNotIn('lipdockq', scores[0])
        self.assertNotIn('lipdockq2', scores[0])
        # No pLDDT anywhere: neither formula guesses.
        bare = [{key: value for key, value in residue.items() if key != 'plddt'}
                for residue in residues]
        scores = parsers.interface_contacts(matrix, bare)['scores']
        self.assertNotIn('lipdockq', scores[0])
        self.assertNotIn('lipdockq2', scores[0])

    def test_interface_scores_carry_actifptm(self):
        # actifpTM (actual interface pTM, Varga et al. 2025, Bioinformatics
        # 41(3):btaf107) as approximated by LIVIA's lis.py: TM-score
        # transform of PAE over contacted cells only, d0 from the full
        # complex length (clamped at 19 like TM-score), per interface
        # residue row the mean over its contact cells, the pair score the
        # max over rows and then over the two chain directions.
        residues = [{'chain': 'A', 'x': 0.0, 'y': 0.0, 'z': 0.0, 'plddt': 90.0},
                    {'chain': 'A', 'x': 0.0, 'y': 10.0, 'z': 0.0, 'plddt': 80.0},
                    {'chain': 'A', 'x': 0.0, 'y': 20.0, 'z': 0.0, 'plddt': 70.0},
                    {'chain': 'A', 'x': 0.0, 'y': 60.0, 'z': 0.0, 'plddt': 60.0},
                    {'chain': 'B', 'x': 5.0, 'y': 5.0, 'z': 0.0, 'plddt': 85.0},
                    {'chain': 'B', 'x': 50.0, 'y': 0.0, 'z': 0.0, 'plddt': 55.0}]
        matrix = [[0, 0, 0, 0, 2, 30],
                  [0, 0, 0, 0, 10, 20],
                  [0, 0, 0, 0, 13, 11],
                  [0, 0, 0, 0, 30, 1],
                  [2, 10, 13, 30, 0, 0],
                  [30, 20, 11, 1, 0, 0]]
        # n=6 exercises the length clamp (d0 from L=19, not (-9)^(1/3));
        # dir0 rows A0 tm(2)=0.00704 > A1 tm(10); dir1 row B4 means over
        # both cells, so the pair takes A0's row -> 0.007.
        scores = parsers.interface_contacts(matrix, residues)['scores']
        self.assertEqual(scores[0]['actifptm'], 0.007)
        # The A-side direction is unaffected by the mirrored PAE; B's row
        # mean worsens but the direction max still rules.
        asymmetric = [[0, 0, 0, 0, 2, 30],
                      [0, 0, 0, 0, 10, 20],
                      [0, 0, 0, 0, 13, 11],
                      [0, 0, 0, 0, 30, 1],
                      [30, 10, 13, 30, 0, 0],
                      [30, 20, 11, 1, 0, 0]]
        scores = parsers.interface_contacts(asymmetric, residues)['scores']
        self.assertEqual(scores[0]['actifptm'], 0.007)
        # No structural contacts at all -> no interface, key absent.
        far = [dict(residue) for residue in residues]
        far[4]['x'], far[4]['y'] = 80.0, 80.0
        scores = parsers.interface_contacts(matrix, far)['scores']
        self.assertNotIn('actifptm', scores[0])

    def test_invalid_matrices_never_publish_or_invent_values(self):
        bad = [[], [[0, 1]], [[0], [2, 0]], [[0, None], [1, 0]], [[0, True], [1, 0]],
               [[0, -1], [1, 0]], [[0, '1'], [1, 0]], [[[0], 1], [1, 0]]]
        for matrix in bad:
            with self.subTest(matrix=matrix):
                source = self.source({'pae': matrix})
                with self.assertRaises(ValueError):
                    artifacts.stream_confidence(source, self.root, build_pae=True)
                self.assertFalse(list((self.root / '.result-artifacts').glob('*.f64')))
                self.assertFalse(list((self.root / '.result-artifacts').glob('.pae-*')))
        for raw in ('{"pae":[[0,NaN],[1,0]]}', '{"pae":[[0,1e1000],[1,0]]}',
                    '{"pae":[[0]],"pae":[[1]]}', '[{"pae":[[0]]},{"pae":[[1]]}]'):
            source.write_text(raw)
            with self.assertRaises((ValueError, OverflowError)):
                artifacts.stream_confidence(source, self.root, build_pae=True)

    def test_shape_byte_limits_and_cancellation_cleanup(self):
        source = self.source({'pae': [[0, 1, 2]] * 3})
        with patch.object(artifacts, 'MAX_DIMENSION', 2):
            with self.assertRaisesRegex(ValueError, 'limit|dimension|Dimension'):
                artifacts.stream_confidence(source, self.root, build_pae=True)
        with patch.object(artifacts, 'MAX_SOURCE_BYTES', 2):
            with self.assertRaisesRegex(ValueError, 'source limit'):
                artifacts.stream_confidence(source, self.root, build_pae=True)
        with self.assertRaises(engine.PredictionCancelled):
            artifacts.stream_confidence(source, self.root, build_pae=True, cancelled=lambda: True)
        self.assertFalse(list((self.root / '.result-artifacts').glob('.pae-*')))

    def test_optional_limits_keep_structure_metrics_and_original_download(self):
        directory = self.root / 'seed-1_sample-0'
        directory.mkdir()
        directory.joinpath('protein_model.pdb').write_text(
            'ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00 90.00           C  \n')
        self.source({'ranking_score': .9, 'ptm': .8}, 'seed-1_sample-0/protein_summary_confidences.json')
        source = self.source({'pae': [[0, 1, 2]] * 3}, 'seed-1_sample-0/protein_confidences.json')
        with patch.object(artifacts, 'MAX_DIMENSION', 2):
            result = engine._collect_outputs(self.root, 'alphafold3', self.root, [{'id': 'A', 'sequence': 'A'}])
        self.assertTrue(Path(result['structurePath']).is_file())
        self.assertEqual(result['ptm'], .8)
        self.assertEqual(result['rankingScore'], .9)
        self.assertIsNone(result['pae'])
        self.assertEqual(result['paeArtifact']['status'], 'unavailable')
        self.assertIn(str(source), [item['path'] for item in result['artifacts']])
        with patch.object(artifacts, 'MAX_DIMENSION', 2):
            scalar = artifacts.stream_confidence(self.source({'plddt': [90, 80, 70], 'ptm': .7}), self.root)
        self.assertEqual(scalar['ptm'], .7)
        self.assertNotIn('plddt', scalar)
        self.assertTrue(scalar['warnings'])

    def test_preview_indices_exact_tiles_and_strict_bounds(self):
        matrix = [[float(row * 10 + col) for col in range(9)] for row in range(9)]
        descriptor = artifacts.stream_confidence(self.source({'pae': matrix}), self.root, build_pae=True)['paeArtifact']
        preview = artifacts.read_pae(descriptor, self.root, max_size=3)
        self.assertEqual(preview['rowIndices'], [1, 4, 7])
        self.assertEqual(preview['colIndices'], [1, 4, 7])
        self.assertEqual(preview['values'], [[matrix[r][c] for c in [1, 4, 7]] for r in [1, 4, 7]])
        tile = artifacts.read_pae(descriptor, self.root, row_start=2, col_start=3, rows=2, cols=3)
        self.assertEqual(tile['method'], 'exact')
        self.assertEqual(tile['values'], [row[3:6] for row in matrix[2:4]])
        for args in ({'max_size': 257}, {'max_size': True}, {'row_start': -1, 'col_start': 0, 'rows': 1, 'cols': 1},
                     {'row_start': 0}, {'row_start': 8, 'col_start': 0, 'rows': 2, 'cols': 1}):
            with self.assertRaises(ValueError):
                artifacts.read_pae(descriptor, self.root, **args)

    def test_path_rebasing_registration_and_mutated_source_rejection(self):
        source = self.source({'pae': [[0, 1], [2, 0]]}, 'attempt/confidence.json')
        result = artifacts.stream_confidence(source, source.parent, build_pae=True)
        artifacts.compact_pae(result, self.root)
        desc = result['paeArtifact']
        self.assertTrue(desc['storageRelativePath'].startswith('attempt/'))
        with self.assertRaisesRegex(ValueError, 'registered'):
            artifacts.publish_pae_urls(result, self.root, '/api/jobs/one')
        result['artifacts'] = [dict(name=Path(a['path']).relative_to(self.root).as_posix()) for a in result['artifacts']]
        artifacts.publish_pae_urls(result, self.root, '/api/jobs/one')
        self.assertNotIn('storagePath', desc)
        self.assertNotIn('sourcePath', desc)
        self.assertEqual(desc['previewUrl'], '/api/jobs/one/pae?maxSize=256')
        self.assertEqual(artifacts.read_pae(desc, self.root)['values'], [[0, 1], [2, 0]])
        source.write_text('{}')
        with self.assertRaisesRegex(ValueError, 'source changed'):
            artifacts.read_pae(desc, self.root)

    def test_symlinks_and_parent_escape_are_rejected(self):
        source = self.source({'pae': [[0]]})
        link = self.root / 'link.json'
        link.symlink_to(source)
        with self.assertRaisesRegex(ValueError, 'symbolic'):
            artifacts.stream_confidence(link, self.root, build_pae=True)
        result = artifacts.stream_confidence(source, self.root, build_pae=True)
        desc = copy.deepcopy(result['paeArtifact'])
        desc.pop('storagePath')
        desc['storageRelativePath'] = '../outside.f64'
        with self.assertRaises(ValueError):
            artifacts.read_pae(desc, self.root)

    def test_large_inline_compacts_before_copy_and_repeated_call_is_idempotent(self):
        n = 129
        matrix = [[float(row + col) for col in range(n)] for row in range(n)]
        result = {'pae': matrix}
        self.assertIs(artifacts.compact_pae(result, self.root), result)
        self.assertIsNone(result['pae'])
        descriptor = copy.deepcopy(result['paeArtifact'])
        count = len(result['artifacts'])
        artifacts.compact_pae(result, self.root)
        self.assertEqual(result['paeArtifact'], descriptor)
        self.assertEqual(len(result['artifacts']), count)
        self.assertEqual(artifacts.read_pae(descriptor, self.root, row_start=128, col_start=127, rows=1, cols=2)['values'], [[255., 256.]])

    def test_million_cell_source_and_preview_have_bounded_python_memory(self):
        n = 1024
        source = self.root / 'large.json'
        row = '[' + ','.join('0.12345678901234567' if col % 2 else '31.75' for col in range(n)) + ']'
        with source.open('w') as stream:
            stream.write('{"pae":[')
            for index in range(n):
                stream.write((',' if index else '') + row)
            stream.write(']}')
        tracemalloc.start()
        try:
            result = artifacts.stream_confidence(source, self.root, build_pae=True)
            preview = artifacts.read_pae(result['paeArtifact'], self.root)
            _, peak = tracemalloc.get_traced_memory()
        finally:
            tracemalloc.stop()
        self.assertIsNone(result['pae'])
        self.assertEqual(result['paeArtifact']['bytes'], n * n * 8)
        self.assertEqual(preview['shape'], [256, 256])
        self.assertLess(peak, 16 * 1024 * 1024, f'Unexpected N² Python object retention: {peak}')

    def test_engine_indexes_only_ranked_top_model_and_keeps_small_rank_records(self):
        scores = [.6, .9, -.1, .1, .7]
        for index, rank in enumerate(scores):
            self.af3_sample(index, {'ranking_score': rank, 'ptm': .7})
        actual = engine.stream_confidence
        calls = []
        def track(path, *args, **kwargs):
            calls.append((Path(path), kwargs.get('build_pae')))
            return actual(path, *args, **kwargs)
        with patch.object(engine, 'stream_confidence', side_effect=track):
            result = engine._collect_outputs(self.root, 'alphafold3', self.root, [{'id': 'A', 'sequence': 'AG'}])
        self.assertEqual(result['pae'], [[0, 2], [3, 0]])
        full_reads = [path for path, build in calls if path.name == 'protein_confidences.json']
        self.assertEqual(len(full_reads), 1)
        self.assertIn('sample-1', str(full_reads[0]))
        self.assertEqual(result['rankingMetric'], 'reported ranking score')
        self.assertEqual([m['rankingScore'] for m in result['rankedModels']], sorted(scores, reverse=True))
        self.assertTrue(all(not build for path, build in calls if path.name.endswith('_summary_confidences.json')))
        self.assertTrue(all('pae' not in model and 'residues' not in model for model in result['rankedModels']))

    def test_worker_scalar_collection_has_no_full_reads_or_derived_artifacts(self):
        for index, rank in enumerate([.4, .8, .6]):
            self.af3_sample(index, {'ranking_score': rank, 'ptm': .7})
        actual = engine.stream_confidence
        calls = []
        def track(path, *args, **kwargs):
            self.assertTrue(Path(path).name.endswith('_summary_confidences.json'))
            self.assertFalse(kwargs['build_pae'])
            calls.append(Path(path))
            return actual(path, *args, **kwargs)
        with patch.object(engine, 'stream_confidence', side_effect=track), \
                patch.object(engine, 'compact_pae', side_effect=AssertionError('Worker must not compact PAE')):
            result = engine._collect_outputs(self.root, 'alphafold3', self.root,
                [{'id': 'A', 'sequence': 'AG'}], build_pae=False)
        self.assertEqual(result['rankingScore'], .8)
        self.assertEqual(result['plddt'], [90., 80.])
        self.assertEqual(len(result['rankedModels']), 3)
        self.assertIsNone(result['pae'])
        self.assertNotIn('paeArtifact', result)
        self.assertTrue(calls)
        self.assertFalse((self.root / '.result-artifacts').exists())

    def test_incomplete_or_invalid_summaries_fall_back_without_matrix_indexing(self):
        cases = [None, {}, {'ptm': .7}, {'ranking_score': 'not-a-number'},
                 {'ranking_score': .1, 'padding': 'x' * (1024 * 1024)}]
        for index, summary in enumerate(cases):
            path = self.af3_sample(index, summary,
                {'ranking_score': .95, 'ptm': .9, 'iptm': .8, 'plddt': [92, 88], 'pae': [[0, 1], [2, 0]]})
            with self.subTest(summary=index), patch.object(engine, 'stream_confidence', wraps=engine.stream_confidence) as read:
                metrics = engine._metrics_for(path, 'alphafold3', artifact_root=self.root)
            full_calls = [c for c in read.call_args_list if Path(c.args[0]).name == 'protein_confidences.json']
            self.assertEqual(len(full_calls), 1)
            self.assertFalse(full_calls[0].kwargs['build_pae'])
            self.assertEqual(metrics['rankingScore'], .95)
            self.assertEqual(metrics['ptm'], .7 if index == 2 else .9)
            self.assertEqual(metrics['plddt'], [92., 88.])
        self.assertFalse((self.root / '.result-artifacts').exists())

    def test_valid_summary_iptm_ptm_preserves_common_metric_without_full_reads(self):
        for index, iptm in enumerate([.3, .8]):
            self.af3_sample(index, {'iptm': iptm, 'ptm': .5})
        actual = engine.stream_confidence
        def summary_only(path, *args, **kwargs):
            self.assertTrue(Path(path).name.endswith('_summary_confidences.json'))
            return actual(path, *args, **kwargs)
        with patch.object(engine, 'stream_confidence', side_effect=summary_only):
            result = engine._collect_outputs(self.root, 'alphafold3', self.root, build_pae=False)
        self.assertEqual(result['rankingMetric'], '0.8 ipTM + 0.2 pTM')
        self.assertIn('sample-1', result['structurePath'])
        self.assertEqual(result['iptm'], .8)


if __name__ == '__main__':
    unittest.main()
