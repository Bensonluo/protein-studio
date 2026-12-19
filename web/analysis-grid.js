/* Analysis cards: one action for every card that has not been run.
   The structure workbench lists thirteen analyses and each card has its
   own button, so reading a new structure meant clicking down the list.
   Entry pages such as PDBsum and PDBe present all of their analyses at
   once; here the same is reached with one button, 运行全部分析, which
   presses each idle card's button in turn and waits for it to settle
   before the next. A card that has failed keeps its own 重试 button and
   is not pressed again for the same structure. Cards that are already
   running or have been run are left alone.
   A card's closing paragraph states how the numbers were derived, and a
   few run to several hundred pixels. Validation reports put that text
   behind a disclosure; here each long closing note is folded the same
   way under 方法说明, and opens on click. */
(function () {
  'use strict';
  const SETTLE_MS = 400, POLL_MS = 50, CARD_TIMEOUT_MS = 60000;
  let structureUrl = null, started = new Set(), running = false;
  const idleButton = card => card ? card.querySelector('button[id$="-run"]:not([disabled])') : null;
  const cards = () => Array.from(document.querySelectorAll('#analysis-grid > .panel'));
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const NOTE_FOLD_CHARS = 100, NOTE_FOLD_PX = 44; // about three lines in a half-width card
  // Folds the long closing notes of every card; safe to call repeatedly.
  function foldNotes() {
    let folded = 0;
    cards().forEach(card => {
      card.querySelectorAll(':scope p.ib-note:not([role="status"]):not(details .ib-note):not(.ib-wrap .ib-note):not(.ss-wrap .ib-note):not(.cav-wrap .ib-note):not(.rm-outliers .ib-note):not(.ib-tools .ib-note)').forEach(note => {
        if (note.textContent.trim().length < NOTE_FOLD_CHARS && note.getBoundingClientRect().height < NOTE_FOLD_PX) return;
        const details = document.createElement('details');
        details.className = 'ib-method';
        const summary = document.createElement('summary');
        summary.textContent = '方法说明';
        details.appendChild(summary);
        note.parentElement.insertBefore(details, note);
        details.appendChild(note);
        folded += 1;
      });
    });
    return folded;
  }
  function watchNotes() {
    if (watchNotes.observer) return;
    let timer = null;
    const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => { timer = null; foldNotes(); }, 150); };
    watchNotes.observer = new MutationObserver(schedule);
    watchNotes.observer.observe(document.getElementById('analysis-grid'), {childList: true, subtree: true});
  }
  const currentUrl = () => (window.state && state.job && state.job.result && state.job.result.structureUrl) || null;
  // A card is settled when its markup has stopped changing and no button inside is disabled.
  async function settle(id) {
    const deadline = Date.now() + CARD_TIMEOUT_MS;
    let last = '', stableSince = Date.now();
    while (Date.now() < deadline) {
      const card = document.getElementById(id);
      const markup = card ? card.innerHTML : '';
      if (card && card.querySelector('button[disabled]')) { last = ''; stableSince = Date.now(); }
      else if (markup !== last) { last = markup; stableSince = Date.now(); }
      else if (Date.now() - stableSince >= SETTLE_MS) return true;
      await sleep(POLL_MS);
    }
    return false;
  }
  async function runAll() {
    if (running) return;
    running = true;
    const url = currentUrl();
    if (url !== structureUrl) { structureUrl = url; started = new Set(); }
    try {
      for (;;) {
        const card = cards().find(item => item.id && !started.has(item.id) && idleButton(item));
        if (!card) break;
        started.add(card.id);
        idleButton(card).click();
        await settle(card.id);
      }
    } finally {
      const block = document.querySelector('.analysis-block');
      foldNotes();
      if (block) block.dataset.runAll = 'done';
      running = false;
    }
  }
  function bind() {
    if (bind.done) return;
    bind.done = true;
    if (document.getElementById('analysis-grid')) watchNotes();
    document.addEventListener('click', event => {
      if (event.target.closest && event.target.closest('#analysis-run-all')) runAll();
    });
  }
  window.AnalysisGrid = {runAll, bind, foldNotes};
})();
