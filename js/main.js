import { applyChange } from './model/state.js';
import { createScenarioCache } from './model/scenario.js';
import { queryToState, stateToQuery } from './ui/urlstate.js';
import { createControls } from './ui/controls.js';
import { createOutputs } from './ui/outputs.js';
import { createScene } from './view/scene.js';

// While a slider is dragged, the day statistics (day-average shadow, house minutes) wait for a
// pause this long; everything else updates on every step.
const STATS_DEBOUNCE_MS = 150;

const engine = createScenarioCache();
let state = queryToState(location.search);
let scene = null;
let playTimer = null;
let urlTimer = null;
let statsTimer = null, statsFrame = null;
let result = null;

function syncUrl() {
  clearTimeout(urlTimer);
  const q = stateToQuery(state);
  history.replaceState(null, '', q ? '?' + q : location.pathname);
}

function cancelStats() {
  clearTimeout(statsTimer); cancelAnimationFrame(statsFrame);
  statsTimer = statsFrame = null;
}

// Finish the day statistics: after a pause in a drag, or otherwise right after the next paint,
// so the geometry and the moment show before the longer computation starts.
function scheduleStats(live) {
  cancelStats();
  if (live) statsTimer = setTimeout(finishStats, STATS_DEBOUNCE_MS);
  else statsFrame = requestAnimationFrame(() => { statsFrame = null; statsTimer = setTimeout(finishStats, 0); });
}

function finishStats() {
  statsTimer = null;
  update({ final: true });
}

// live: a slider is being dragged. final: compute the day statistics now if they are missing.
function update({ live = false, final = false } = {}) {
  const out = engine.compute(state, { deferStats: !final });
  result = out.result;
  state = result.state;
  controls.render(state, result, playTimer !== null);
  outputs.render(result, { pending: out.pending });
  scene?.update(result);
  if (out.pending) scheduleStats(live); else cancelStats();
  clearTimeout(urlTimer);
  urlTimer = setTimeout(syncUrl, 300);
}

function stopPlay() {
  if (playTimer !== null) { clearInterval(playTimer); playTimer = null; }
}

function startPlay() {
  const w = result.window;
  if (state.time >= w.endMinutes) state = applyChange(state, 'time', w.startMinutes);
  const samples = Math.max(1, Math.floor((w.endMinutes - w.startMinutes) / 15) + 1);
  playTimer = setInterval(() => {
    const end = result.window.endMinutes;
    const next = Math.min(end, state.time + 15);
    state = applyChange(state, 'time', next);
    if (next >= end) stopPlay();
    update();
  }, Math.max(30, 10000 / samples));
  update();
}

const controls = createControls({
  sidebar: document.getElementById('sidebar'),
  topbar: document.getElementById('topbar'),
}, {
  onChange(key, value, { live = false } = {}) {
    if (key !== 'time') stopPlay();
    state = applyChange(state, key, value);
    update({ live });
  },
  onPlayToggle() {
    if (playTimer !== null) { stopPlay(); update(); } else startPlay();
  },
  async onCopyLink() {
    syncUrl(); // make sure the address bar is current
    await navigator.clipboard.writeText(location.href);
  },
});
const outputs = createOutputs(document.getElementById('outputs'));
scene = createScene(document.getElementById('view'));

update({ final: true });
