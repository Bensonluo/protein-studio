/* Analysis cards: one action for every card that has not been run.
   The structure workbench lists thirteen analyses and each card has its
   own button, so reading a new structure meant clicking down the list.
   Entry pages such as PDBsum and PDBe present all of their analyses at
   once; here the same is reached with one button, 运行全部分析, which
   presses each idle card's button in turn and waits for it to settle
   before the next. A card that has failed keeps its own 重试 button and
   is not pressed again for the same structure. Cards that are already
   running or have been run are left alone. */
(function () {
  'use strict';
  const SETTLE_MS = 400, POLL_MS = 50, CARD_TIMEOUT_MS = 60000;
  let structureUrl = null, started = new Set(), running = false;
  const idleButton = card => card ? card.querySelector('button[id$="-run"]:not([disabled])') : null;
  const cards = () => Array.from(document.querySelectorAll('#analysis-grid > .panel'));
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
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
      if (block) block.dataset.runAll = 'done';
      running = false;
    }
  }
  function bind() {
    if (bind.done) return;
    bind.done = true;
    document.addEventListener('click', event => {
      if (event.target.closest && event.target.closest('#analysis-run-all')) runAll();
    });
  }
  window.AnalysisGrid = {runAll, bind};
})();
