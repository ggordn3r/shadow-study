// Metrics, display formatting and the live headline. Pure: no DOM.

const MINUS = '−';
const nf = new Intl.NumberFormat('en-US');

export function computeMetrics({ massing, baselineMassing, lotArea, landPrice, efficiency, avgHome }) {
  const homesOf = (gfa) => Math.floor((gfa * efficiency) / avgHome);
  const gfa = massing.gfa, baselineGfa = baselineMassing.gfa;
  const homes = homesOf(gfa), baselineHomes = homesOf(baselineGfa);
  const landPer = (h) => (h > 0 ? (landPrice * lotArea) / h : null);
  return {
    gfa, baselineGfa, net: gfa * efficiency,
    homes, baselineHomes,
    far: gfa > 0 ? gfa / lotArea : 0,
    baselineFar: baselineGfa > 0 ? baselineGfa / lotArea : 0,
    landPerHome: landPer(homes), baselineLandPerHome: landPer(baselineHomes),
    builtFloors: massing.builtFloors, requestedFloors: massing.requestedFloors,
    baselineBuiltFloors: baselineMassing.builtFloors,
    stepBacks: massing.stepBacks,
  };
}

export function pctChange(value, base) {
  if (value == null || base == null || base === 0) return null;
  return ((value - base) / base) * 100;
}

const roundTo = (x, step) => Math.round(x / step) * step;

export const fmt = {
  sqft: (x) => `${nf.format(roundTo(x, 100))} sq ft`,
  money: (x) => (x == null ? '—' : `$${nf.format(roundTo(x, 100))}`),
  pct: (p) => {
    if (p == null) return '—';
    const r = Math.round(p);
    if (r === 0) return '0%';
    return r < 0 ? `${MINUS}${Math.abs(r)}%` : `+${r}%`;
  },
  far: (x) => x.toFixed(1),
  minutes: (m) => {
    const t = Math.round(m);
    const h = Math.floor(t / 60), r = t % 60;
    if (h === 0) return `${r} min`;
    return r === 0 ? `${h} h` : `${h} h ${r} min`;
  },
  count: (n) => {
    const r = Math.round(n);
    if (r === 0) return '0';
    return r < 0 ? `${MINUS}${Math.abs(r)}` : `+${r}`;
  },
};

// Floor-area differences below this (sq ft) are float noise, not a change.
const SAME_AREA = 0.5;
const floorsText = (n) => (n === 1 ? '1 floor' : `${nf.format(n)} floors`);

export function buildHeadline({ metrics, massing, rule, dayAverage, baselineDayAverage, houseMinutes, baselineHouseMinutes, dayLabel }) {
  if (massing.builtFloors === 0) {
    if (rule && metrics.baselineBuiltFloors > 0) {
      return { main: `With this setback, no floor is large enough to build; without it, the building would have ${floorsText(metrics.baselineBuiltFloors)}.`, tradeoff: null };
    }
    return { main: 'No workable building fits these settings: every floor would be smaller than the minimum floor plate.', tradeoff: null };
  }
  if (!rule) {
    return { main: 'No height setback applies, so this building is the baseline.', tradeoff: null };
  }
  // Compare floor areas first: the viability cut can leave a building no taller than H0 (so its
  // plane is zero) after the setback removed most of the floors.
  if (Math.abs(metrics.gfa - metrics.baselineGfa) < SAME_AREA) {
    const main = massing.topSetback === 0
      ? `This setback doesn't change this building. It is no taller than the ${rule.startsAt} ft where the setback starts.`
      : "This setback doesn't change this building. The footprint is already far enough from the yard lines.";
    return { main, tradeoff: null };
  }

  const pct = Math.abs(Math.round(pctChange(metrics.gfa, metrics.baselineGfa)));
  const pctText = pct === 0 ? 'less than 1%' : `${pct}%`;
  const lost = metrics.baselineHomes - metrics.homes;
  const homesText = lost <= 0 ? 'less than one home' : lost === 1 ? '1 home' : `${nf.format(lost)} homes`;

  const shadowClause = baselineDayAverage >= 1
    ? `off-site shadow shrinks by <strong>${Math.round(((baselineDayAverage - dayAverage) / baselineDayAverage) * 100)}%</strong>`
    : 'it casts no off-site shadow either way';

  const A = houseMinutes, B = baselineHouseMinutes;
  let houseClause = '';
  if (A === 0 && B === 0) houseClause = '';
  else if (A === B) houseClause = `, and the house behind it still spends <strong>${fmt.minutes(A)}</strong> in shadow`;
  else houseClause = `, and the house behind it spends <strong>${fmt.minutes(B - A)} less</strong> in shadow (<strong>${fmt.minutes(A)}</strong> instead of <strong>${fmt.minutes(B)}</strong>)`;

  const main = `This setback removes <strong>${pctText} of the floor area (${homesText})</strong>. In exchange, ${shadowClause}${houseClause} on the ${dayLabel.toLowerCase()}.`;

  let tradeoff = null;
  const avoided = baselineDayAverage - dayAverage;
  if (avoided >= 1) {
    const ratio = (metrics.baselineGfa - metrics.gfa) / avoided;
    const text = Number(ratio.toFixed(1)) < 10 ? ratio.toFixed(1) : nf.format(Math.round(ratio));
    tradeoff = `About <strong>${text}</strong> sq ft of housing per sq ft of shadow avoided.`;
  }
  return { main, tradeoff };
}
