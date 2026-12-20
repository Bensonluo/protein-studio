/* Shared CSV cell escaping for downloadable per-residue tables.
   - Strings that start with a spreadsheet formula trigger (after any leading
     whitespace/control characters) get a leading apostrophe so crafted
     structure identifiers cannot run as formulas (CSV injection, CWE-1236).
   - Cells containing a comma, double quote, CR or LF are RFC 4180 quoted.
   - Finite numbers are written exact; ordinary text stays unquoted so the
     existing export format is unchanged. */
(function () {
  function isTrigger(s) {
    const t = s.replace(/^[\s\u0000-\u001f]+/, '');
    if (!t) return false;
    if ('=+@＝＋－＠'.includes(t[0])) return true;
    // A bare '-' is a plain placeholder (e.g. DSSP loop letters), not a formula.
    return t[0] === '-' && /[^\s]/.test(t.slice(1));
  }
  const quote = text => '"' + text.replace(/"/g, '""') + '"';
  function text(value) {
    const s = String(value ?? '');
    if (isTrigger(s)) return quote("'" + s);
    return /[",\r\n]/.test(s) ? quote(s) : s;
  }
  function cell(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
    return text(value);
  }
  function join(rows) { return rows.map(row => row.map(cell).join(',')).join('\r\n'); }
  window.FoldspaceCSV = { cell, text, join };
})();
