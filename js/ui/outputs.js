// Headline and output tiles. Builds the DOM once; render() only updates text.
import { fmt, pctChange } from '../model/metrics.js';

const DASH = '—';
// Tiles that show the day statistics, which can lag behind a slider drag (see main.js).
const DAY_TILES = new Set(['shadow-day', 'house']);

// Pure: result -> [{ id, label, value, delta, updating }] (exported so it can be checked without a DOM).
// With pending, the day statistics in the result are the last finished ones, so their tiles are
// marked as updating.
export function tileData(result, { pending = false } = {}) {
  const m = result.metrics;
  const none = m.builtFloors === 0;
  const pct = (v, b) => fmt.pct(pctChange(v, b));
  const sh = result.shadow, house = result.house;
  const tiles = [
    { id: 'gfa', label: 'Buildable floor area', value: fmt.sqft(m.gfa), delta: pct(m.gfa, m.baselineGfa) },
    { id: 'homes', label: 'Estimated homes', value: fmt.int(m.homes), delta: `${fmt.count(m.homes - m.baselineHomes)} (${pct(m.homes, m.baselineHomes)})` },
    {
      id: 'floors', label: 'Floors (built / requested)', value: `${m.builtFloors} / ${m.requestedFloors}`,
      delta: m.builtFloors >= m.requestedFloors ? 'all built' : `${fmt.count(m.builtFloors - m.requestedFloors)} too small to build`,
    },
    { id: 'far', label: 'Actual FAR', value: fmt.far(m.far), delta: pct(m.far, m.baselineFar) },
    { id: 'land', label: 'Land cost per home', value: fmt.money(m.landPerHome), delta: pct(m.landPerHome, m.baselineLandPerHome) },
    { id: 'shadow-now', label: 'Off-site shadow, now', value: fmt.sqft(sh.offsiteNow), delta: pct(sh.offsiteNow, sh.baselineOffsiteNow) },
    { id: 'shadow-day', label: 'Off-site shadow, day average', value: fmt.sqft(sh.dayAverage), delta: pct(sh.dayAverage, sh.baselineDayAverage) },
    {
      id: 'house', label: 'House in shadow', value: fmt.minutes(house.minutes),
      delta: `${fmt.count(house.minutes - house.baselineMinutes)} min`,
    },
    { id: 'step-backs', label: 'Step-backs', value: fmt.int(m.stepBacks), delta: 'baseline: 0' },
  ];
  for (const t of tiles) t.updating = pending && !none && DAY_TILES.has(t.id);
  if (none) for (const t of tiles) { t.value = DASH; t.delta = ''; }
  return tiles;
}

// Marks an element as showing values that are about to change (styled by [aria-busy="true"]).
function setBusy(el, busy) {
  if (busy) el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy');
}

export function createOutputs(root) {
  // Keep the section's heading (visually hidden, in index.html); build the rest here.
  for (const n of [...root.children]) if (n.tagName !== 'H2') n.remove();
  // Only the headline is a live region: the tiles change on every slider step and Play tick.
  const main = document.createElement('p'); main.className = 'headline';
  main.setAttribute('aria-live', 'polite'); main.setAttribute('aria-atomic', 'true');
  const trade = document.createElement('p'); trade.className = 'tradeoff';
  const grid = document.createElement('div'); grid.className = 'tiles';
  root.append(main, trade, grid);

  const refs = new Map();
  const ensure = (t) => {
    if (refs.has(t.id)) return refs.get(t.id);
    const el = document.createElement('div'); el.className = 'tile'; el.dataset.tile = t.id;
    const h = document.createElement('h3'); h.textContent = t.label;
    const v = document.createElement('div'); v.className = 'value';
    const d = document.createElement('div'); d.className = 'delta';
    el.append(h, v, d); grid.append(el);
    const r = { el, v, d }; refs.set(t.id, r); return r;
  };

  let lastMain = null, lastTrade = null;
  return {
    render(result, { pending = false } = {}) {
      const { headline } = result;
      // Rewrite only on change, so the live region is not re-announced on every Play tick.
      if (headline.main !== lastMain) { main.innerHTML = headline.main; lastMain = headline.main; } // contains only <strong>
      const tradeHtml = headline.tradeoff ?? '';
      if (tradeHtml !== lastTrade) { trade.innerHTML = tradeHtml; lastTrade = tradeHtml; }
      trade.hidden = !headline.tradeoff;
      const busy = pending && headline.usesDayStats;
      setBusy(main, busy); setBusy(trade, busy);
      for (const t of tileData(result, { pending })) {
        const r = ensure(t);
        r.v.textContent = t.value;
        r.d.textContent = t.delta;
        setBusy(r.el, t.updating);
      }
    },
  };
}
