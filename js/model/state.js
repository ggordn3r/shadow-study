// App state: defaults, ranges, options, assumptions, normalization, and change rules. Pure.
import { maxFootprint } from './site.js';
import { PRESETS, presetMatching } from './rules.js';
import { CITIES } from './cities.js';

export const DEFAULT_STATE = {
  city: 'honolulu', lotArea: 10000, footprint: 6400, height: 120, landPrice: 200,
  preset: 'honolulu-apartment', startsAt: 40, stepsPer: 10, appliesTo: 'sides-rear', stepping: 'every-floor',
  day: 'winter', time: 840, lotShape: 'square', streetSide: 'S', yard: 10, houseDistance: 15,
  floorHeight: 10, minPlate: 1500, efficiency: 0.8, avgHome: 800,
};

export const RANGES = {
  height: { min: 20, max: 400, step: 5 },
  landPrice: { min: 25, max: 1000, step: 5 },
  startsAt: { min: 10, max: 120, step: 5 },
  stepsPer: { min: 1, max: 20, step: 0.5 },
  yard: { min: 0, max: 20, step: 1 },
  houseDistance: { min: 0, max: 150, step: 5 },
  floorHeight: { min: 8, max: 15, step: 0.5 },
  minPlate: { min: 500, max: 4000, step: 100 },
  efficiency: { min: 0.6, max: 0.95, step: 0.01 },
  avgHome: { min: 400, max: 2000, step: 50 },
  footprint: { step: 1 },
  time: { step: 15 },
};

export const OPTIONS = {
  lotArea: [5000, 10000, 20000, 40000],
  lotShape: ['square', 'wide', 'long'],
  streetSide: ['N', 'E', 'S', 'W'],
  appliesTo: ['sides-rear', 'all'],
  stepping: ['single', 'every-10', 'every-5', 'every-3', 'every-floor'],
  day: ['winter', 'equinox', 'summer'],
  preset: ['honolulu-apartment', 'waikiki', 'none', 'custom'],
  city: CITIES.map(c => c.id),
};

const num = (n) => n.toLocaleString('en-US');
const kebab = (k) => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
const SHAPE_NAMES = { square: 'Square', wide: 'Wide 3:2', long: 'Long 3:2' };
const SIDE_NAMES = { N: 'North', E: 'East', S: 'South', W: 'West' };

const assumption = (key, label, display) => ({ key, label, anchor: 'assumption-' + kebab(key), display });
export const ASSUMPTIONS = [
  assumption('lotShape', 'Lot shape', v => SHAPE_NAMES[v] ?? String(v)),
  assumption('streetSide', 'Street side', v => SIDE_NAMES[v] ?? String(v)),
  assumption('yard', 'Required yard', v => `${num(v)} ft`),
  assumption('houseDistance', 'House distance from rear lot line', v => `${num(v)} ft`),
  assumption('floorHeight', 'Floor-to-floor height', v => `${num(v)} ft`),
  assumption('minPlate', 'Minimum floor plate', v => `${num(v)} sq ft`),
  assumption('efficiency', 'Efficiency (net ÷ gross floor area)', v => `${Math.round(v * 100)}%`),
  assumption('avgHome', 'Average home size', v => `${num(v)} sq ft`),
  assumption('landPrice', 'Land price', v => `$${num(v)} / sq ft of lot`),
];

const pickOption = (key, v) => {
  const list = OPTIONS[key];
  const hit = key === 'lotArea' ? list.find(o => o === Number(v)) : list.find(o => o === v);
  return hit === undefined ? DEFAULT_STATE[key] : hit;
};

function pickNumber(key, v) {
  const n = (v === null || v === '' || typeof v === 'boolean') ? NaN : Number(v);
  if (!Number.isFinite(n)) return DEFAULT_STATE[key];
  const { min, max, step } = RANGES[key];
  const c = Math.min(max, Math.max(min, n));
  return Number(Math.min(max, min + Math.round((c - min) / step) * step).toFixed(6));
}

function pickTime(v) {
  const n = (v === null || v === '' || typeof v === 'boolean') ? NaN : Number(v);
  if (!Number.isFinite(n)) return DEFAULT_STATE.time;
  return Math.min(1439, Math.max(0, Math.round(n)));
}

export function normalizeState(partial = {}) {
  const p = partial ?? {};
  const s = { ...DEFAULT_STATE };
  for (const k of ['city', 'lotArea', 'lotShape', 'streetSide', 'appliesTo', 'stepping', 'day']) {
    if (k in p) s[k] = pickOption(k, p[k]);
  }
  for (const k of ['height', 'landPrice', 'startsAt', 'stepsPer', 'yard', 'houseDistance',
                   'floorHeight', 'minPlate', 'efficiency', 'avgHome']) {
    if (k in p) s[k] = pickNumber(k, p[k]);
  }
  if ('time' in p) s.time = pickTime(p.time);

  const max = maxFootprint(s.lotArea, s.lotShape, s.yard);
  const lo = Math.min(2000, max);
  const fp = (p.footprint === undefined || p.footprint === null || p.footprint === '') ? NaN : Number(p.footprint);
  s.footprint = Number.isFinite(fp) ? Math.min(max, Math.max(lo, fp)) : max;

  const preset = 'preset' in p ? pickOption('preset', p.preset) : DEFAULT_STATE.preset;
  s.preset = preset === 'none' ? 'none' : (presetMatching(s) ?? 'custom');
  return s;
}

export function applyChange(state, key, value) {
  const next = { ...state, [key]: value };
  if (key === 'lotArea' || key === 'lotShape' || key === 'yard') {
    delete next.footprint; // normalizeState resets it to the new lot's max
  } else if (key === 'preset') {
    const rule = PRESETS[value]?.rule;
    if (rule) Object.assign(next, { startsAt: rule.startsAt, stepsPer: rule.stepsPer, appliesTo: rule.appliesTo });
  } else if (key === 'startsAt' || key === 'stepsPer' || key === 'appliesTo') {
    // A hand edit of the rule leaves the 'none' preset; normalize finds a match or 'custom'.
    next.preset = 'custom';
  }
  return normalizeState(next);
}
