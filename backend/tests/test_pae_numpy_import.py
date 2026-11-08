"""Boltz .npz / Chai-1 .npy PAE import (iteration #46).

The .npy container is parsed from the official NumPy binary format
specification (numpy.lib.format: magic ``\\x93NUMPY``, version bytes,
little-endian header length, ASCII ``{descr, fortran_order, shape}``
dict padded to 64-byte alignment, then raw array bytes).  ``.npz`` is a
zip of ``.npy`` members.  Parsing is stdlib-only; object dtypes (pickles)
are rejected outright because uploaded files are untrusted.
"""
import base64
import io
import struct
import zipfile

from backend.parsers import parse_pae_npy, parse_pae_npz
from backend.tests.test_api import APITests, PDB

DIMER = ("ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00 90.00           C  \n"
         "ATOM      2  CA  ALA A   2       1.000   0.000   0.000  1.00 90.00           C  \n"
         "ATOM      3  CA  ALA B   1      10.000   0.000   0.000  1.00 90.00           C  \n"
         "ATOM      4  CA  ALA B   2      40.000   0.000   0.000  1.00 90.00           C  \n"
         "END\n")

_TYPE_CHARS = {"f2": "e", "f4": "f", "f8": "d", "i1": "b", "i2": "h", "i4": "i",
               "i8": "q", "u1": "B", "u2": "H", "u4": "I", "u8": "Q"}


def make_npy(rows, descr="<f4", fortran_order=False, version=1):
    """Build .npy bytes per the official NumPy format specification."""
    n, m = len(rows), len(rows[0])
    char = _TYPE_CHARS[descr[1:]]
    order = ">" if descr[0] == ">" else "<"
    stored = [list(column) for column in zip(*rows)] if fortran_order else rows
    flat = [int(v) if char in "bhilqBHILQ" else float(v) for row in stored for v in row]
    body = struct.pack(order + char * len(flat), *flat)
    header = "{'descr': '%s', 'fortran_order': %s, 'shape': (%d, %d), }" % (
        descr, "True" if fortran_order else "False", n, m)
    blob = header.encode() + b"\n"
    while ((10 if version == 1 else 12) + len(blob)) % 64:
        blob += b" "
    length = struct.pack("<H" if version == 1 else "<I", len(blob))
    return b"\x93NUMPY" + bytes([version, 0]) + length + blob + body


def make_npz(members):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name, blob in members:
            archive.writestr(name, blob)
    return buffer.getvalue()


def b64(blob):
    return base64.b64encode(blob).decode()


class NumpyImportTests(APITests):
    def test_npy_import_attaches_aligned_pae(self):
        blob = make_npy([[1.25]], "<f4")
        status, job = self.request("/api/import", "POST", {
            "format": "pdb", "structureText": PDB,
            "confidenceBinary": [{"name": "pae_model_0.npy", "data": b64(blob)}]})
        self.assertEqual(status, 201, job)
        self.assertEqual(job["status"], "completed", job.get("error"))
        self.assertEqual(job["result"]["pae"], [[1.25]])
        self.assertTrue(any(a["name"].endswith(".npy")
                            for a in job["result"]["artifacts"]))

    def test_npz_prefers_member_named_pae_then_single_member(self):
        blob = make_npz([("plddt.npy", make_npy([[90.0]])),
                         ("pae.npy", make_npy([[2.5]]))])
        status, job = self.request("/api/import", "POST", {
            "format": "pdb", "structureText": PDB,
            "confidenceBinary": [{"name": "pae_model_0.npz", "data": b64(blob)}]})
        self.assertEqual(status, 201, job)
        self.assertEqual(job["result"]["pae"], [[2.5]])
        single = make_npz([("arr_0.npy", make_npy([[3.5]]))])
        status, fallback = self.request("/api/import", "POST", {
            "format": "pdb", "structureText": PDB,
            "confidenceBinary": [{"name": "chai.npz", "data": b64(single)}]})
        self.assertEqual(status, 201, fallback)
        self.assertEqual(fallback["result"]["pae"], [[3.5]])

    def test_npz_ambiguous_arrays_are_rejected_with_key_list(self):
        blob = make_npz([("foo.npy", make_npy([[1.0]])),
                         ("bar.npy", make_npy([[2.0]]))])
        status, response = self.request("/api/import", "POST", {
            "format": "pdb", "structureText": PDB,
            "confidenceBinary": [{"name": "x.npz", "data": b64(blob)}]})
        self.assertEqual(status, 400, response)
        self.assertIn("foo", response["error"])
        self.assertIn("bar", response["error"])

    def test_npy_must_be_square(self):
        blob = make_npy([[1.0, 2.0, 3.0], [4.0, 5.0, 6.0]])
        status, response = self.request("/api/import", "POST", {
            "format": "pdb", "structureText": PDB,
            "confidenceBinary": [{"name": "x.npy", "data": b64(blob)}]})
        self.assertEqual(status, 400, response)
        self.assertIn("square", response["error"])

    def test_npy_rejects_bad_magic_and_object_dtype(self):
        status, garbage = self.request("/api/import", "POST", {
            "format": "pdb", "structureText": PDB,
            "confidenceBinary": [{"name": "x.npy", "data": b64(b"PYXX0000" + b"\0" * 40)}]})
        self.assertEqual(status, 400, garbage)
        self.assertIn("NumPy", garbage["error"])
        header = ("{'descr': '|O', 'fortran_order': False, 'shape': (1, 1), }"
                  ).encode() + b"\n"
        while (10 + len(header)) % 64:
            header += b" "
        blob = b"\x93NUMPY\x01\x00" + struct.pack("<H", len(header)) + header + b"\0\0\0\0"
        status, objects = self.request("/api/import", "POST", {
            "format": "pdb", "structureText": PDB,
            "confidenceBinary": [{"name": "x.npy", "data": b64(blob)}]})
        self.assertEqual(status, 400, objects)
        self.assertIn("object", objects["error"])

    def test_npy_big_endian_and_fortran_order_round_trip(self):
        blob = make_npy([[1.0, 2.0], [3.0, 4.0]], ">f8", fortran_order=True)
        matrix = parse_pae_npy(blob)
        self.assertEqual(matrix, [[1.0, 2.0], [3.0, 4.0]])

    def test_npy_version2_header_and_integer_dtype(self):
        blob = make_npy([[7]], "<i4", version=2)
        self.assertEqual(parse_pae_npy(blob), [[7.0]])

    def test_binary_mismatch_keeps_matrix_downloadable(self):
        blob = make_npy([[0, 0, 5, 0], [0, 0, 5, 0], [5, 5, 0, 0], [0, 0, 0, 0]], "<f4")
        status, job = self.request("/api/import", "POST", {
            "format": "pdb", "structureText": PDB,
            "confidenceBinary": [{"name": "pae_model_0.npy", "data": b64(blob)}]})
        self.assertEqual(status, 201, job)
        self.assertIsNone(job["result"]["pae"])
        self.assertTrue(any("axes would not align" in w for w in job["result"]["warnings"]))
        raw = [a for a in job["result"]["artifacts"] if a["name"].endswith(".npy")]
        self.assertEqual(self.request(raw[0]["url"])[0], 200)

    def test_dimer_npz_feeds_interface_pipeline(self):
        matrix = [[0, 0, 5, 0], [0, 0, 5, 0], [5, 5, 0, 0], [0, 0, 0, 0]]
        blob = make_npz([("pae.npy", make_npy(matrix, "<f4"))])
        status, job = self.request("/api/import", "POST", {
            "format": "pdb", "structureText": DIMER,
            "confidenceBinary": [{"name": "pae_model_0.npz", "data": b64(blob)}]})
        self.assertEqual(status, 201, job)
        self.assertEqual(job["result"]["pae"], matrix)
        self.assertEqual(job["result"]["interfaceContacts"],
                         [{"a": "A", "b": "B", "pairs": 2, "resA": [[0, 1]], "resB": [[2, 2]]}])

    def test_confidence_binary_payload_validation(self):
        base = {"format": "pdb", "structureText": PDB}
        cases = [
            {"confidenceBinary": "x.npy"},
            {"confidenceBinary": []},
            {"confidenceBinary": [{"name": "a.npy", "data": b64(make_npy([[1.0]]))},
                                  {"name": "b.npy", "data": b64(make_npy([[2.0]]))}]},
            {"confidenceBinary": [{"name": "a.npy"}]},
            {"confidenceBinary": [{"name": "a.npy", "data": "!!!not-base64!!!"}]},
            {"confidenceBinary": [{"name": "a.txt", "data": b64(b"hello")}]},
        ]
        for payload in cases:
            status, response = self.request("/api/import", "POST", {**base, **payload})
            self.assertEqual(status, 400, (payload, response))

    def test_parser_direct_errors(self):
        with self.assertRaisesRegex(ValueError, "truncated"):
            parse_pae_npy(make_npy([[1.0, 2.0], [3.0, 4.0]])[:-8])
        with self.assertRaisesRegex(ValueError, "no .npy"):
            parse_pae_npz(make_npz([("readme.txt", b"hi")]))


if __name__ == "__main__":
    unittest.main()
