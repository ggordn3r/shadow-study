// Headline and output tiles. Builds the DOM once; render() only updates text.
import { fmt, pctChange } from '../model/metrics.js';

const DASH = '—';

// Pure: result -> [{ id, label, value, delta }] (exported so it can be checked without a DOM).
export function tileData(result) {
  const m = result.metrics;
  const none = m.builtFloors === 0;
  const pct = (v, b) => fmt.pct(pctChange(v, b));
  const sh = result.shadow, house = result.house;
  const tiles = [
    { id: 'gfa', label: 'Buildable floor area', value: fmt.sqft(m.gfa), delta: pct(m.gfa, m.baselineGfa) },
    { id: 'homes', label: 'Estimated homes', value: String(m.homes), delta: `${fmt.count(m.homes - m.baselineHomes)} (${pct(m.homes, m.baselineHomes)})` },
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
    { id: 'step-backs', label: 'Step-backs', value: String(m.stepBacks), delta: 'baseline: 0' },
  ];
  if (none) for (const t of tiles) { t.value = DASH; t.delta = ''; }
  return tiles;
}

export function createOutputs(root) {
  root.textContent = '';
  const main = document.createElement('p'); main.className = 'headline';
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
    const r = { v, d }; refs.set(t.id, r); return r;
  };

  return {
    render(result) {
      main.innerHTML = result.headline.main;       // headline strings contain only <strong>
      trade.innerHTML = result.headline.tradeoff ?? '';
      trade.hidden = !result.headline.tradeoff;
      for (const t of tileData(result)) {
        const r = ensure(t);
        r.v.textContent = t.value;
        r.d.textContent = t.delta;
      }
    },
  };
}
