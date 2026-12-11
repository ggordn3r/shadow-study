import { applyChange } from './model/state.js';
import { computeDay, computeMoment, dayKey } from './model/scenario.js';
import { queryToState, stateToQuery } from './ui/urlstate.js';
import { createControls } from './ui/controls.js';
import { createOutputs } from './ui/outputs.js';
import { createScene } from './view/scene.js';

let state = queryToState(location.search);
let scene = null;
let dayCache = { key: null, day: null };
let playTimer = null;
let urlTimer = null;
let result = null;

function getDay() {
  const key = dayKey(state);
  if (dayCache.key !== key) dayCache = { key, day: computeDay(state) };
  return dayCache.day;
}

function syncUrl() {
  clearTimeout(urlTimer);
  const q = stateToQuery(state);
  history.replaceState(null, '', q ? '?' + q : location.pathname);
}

function update() {
  result = computeMoment(state, getDay());
  state = result.state;
  controls.render(state, result, playTimer !== null);
  outputs.render(result);
  scene?.update(result);
  clearTimeout(urlTimer);
  urlTimer = setTimeout(syncUrl, 300);
}

function stopPlay() {
  if (playTimer !== null) { clearInterval(playTimer); playTimer = null; }
}

function startPlay() {
  const w = getDay().window;
  if (state.time >= w.endMinutes || result.sun.timeMinutes >= w.endMinutes) state = applyChange(state, 'time', w.startMinutes);
  const samples = Math.max(1, Math.floor((w.endMinutes - w.startMinutes) / 15) + 1);
  playTimer = setInterval(() => {
    const end = getDay().window.endMinutes;
    const next = Math.min(end, state.time + 15);
    state = applyChange(state, 'time', next);
    if (next >= end) stopPlay();
    update();
  }, Math.max(30, 10000 / samples));
  update();
}

const controls = createControls(document.getElementById('sidebar'), {
  onChange(key, value) {
    if (key !== 'time') stopPlay();
    state = applyChange(state, key, value);
    update();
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

update();
