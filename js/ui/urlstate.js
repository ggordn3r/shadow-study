// State <-> query string. Pure: strings in, strings out (no DOM, no location).
import { DEFAULT_STATE, normalizeState } from '../model/state.js';
import { maxFootprint } from '../model/site.js';

const QUERY_KEYS = [
  ['city', 'city'], ['lotArea', 'lot'], ['lotShape', 'shape'], ['footprint', 'fp'], ['height', 'h'],
  ['landPrice', 'land'], ['preset', 'rule'], ['startsAt', 'h0'], ['stepsPer', 'n'], ['appliesTo', 'applies'],
  ['stepping', 'step'], ['day', 'day'], ['time', 't'], ['streetSide', 'street'], ['yard', 'yard'],
  ['houseDistance', 'house'], ['floorHeight', 'ff'], ['minPlate', 'plate'], ['efficiency', 'eff'],
  ['avgHome', 'home'],
];

export function stateToQuery(state) {
  const params = new URLSearchParams();
  for (const [key, q] of QUERY_KEYS) {
    const v = state[key];
    if (key === 'footprint') {
      const max = maxFootprint(state.lotArea, state.lotShape, state.yard);
      if (Math.abs(v - max) > 0.5) params.set(q, String(Math.round(v)));
    } else if (v !== DEFAULT_STATE[key]) {
      params.set(q, String(v));
    }
  }
  return params.toString();
}

export function queryToState(search) {
  const params = new URLSearchParams(String(search ?? '').replace(/^\?/, ''));
  const partial = {};
  for (const [key, q] of QUERY_KEYS) if (params.has(q)) partial[key] = params.get(q);
  return normalizeState(partial);
}
