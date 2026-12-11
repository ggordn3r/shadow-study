// Setback rules: Honolulu presets and slanted-plane math. Pure module (no DOM).

export const PRESETS = {
  'honolulu-apartment': {
    id: 'honolulu-apartment',
    label: 'Honolulu apartment',
    districts: 'A-2, A-3, AMX-2, AMX-3',
    rule: { type: 'slanted-plane', startsAt: 40, stepsPer: 10, appliesTo: 'sides-rear' },
    citation: 'LUO §21-3.80-1(c)(2), §21-3.90-1(c)(2); Fig. 21-3.3',
    url: 'https://codelibrary.amlegal.com/codes/honolulu/latest/honolulu/0-0-0-19614',
  },
  waikiki: {
    id: 'waikiki',
    label: 'Waikīkī',
    districts: 'Apartment and resort mixed-use precincts',
    rule: { type: 'slanted-plane', startsAt: 40, stepsPer: 10, appliesTo: 'all' },
    citation: 'LUO §21-9.80-5(c)(2), §21-9.80-6(c)(2); Fig. 21-9.2',
    url: 'https://codelibrary.amlegal.com/codes/honolulu/latest/honolulu/0-0-0-22132#JD_21-9.80-5',
  },
  none: { id: 'none', label: 'None', districts: '', rule: null, citation: null, url: null },
};

// Setback at the top of a building of height H: one foot per N feet (or portion) above H0.
export function topSetback(rule, H) {
  if (H <= rule.startsAt) return 0;
  return Math.ceil((H - rule.startsAt) / rule.stepsPer - 1e-9);
}

// Setback at height z: the plane runs from (0, H0) to (D, H).
export function setbackAt(rule, H, z) {
  if (z <= rule.startsAt || H <= rule.startsAt) return 0;
  return topSetback(rule, H) * (z - rule.startsAt) / (H - rule.startsAt);
}

export function affectedEdges(rule) {
  return new Set(rule.appliesTo === 'all' ? ['front', 'rear', 'left', 'right'] : ['rear', 'left', 'right']);
}

export function presetMatching({ startsAt, stepsPer, appliesTo }) {
  for (const p of Object.values(PRESETS)) {
    const r = p.rule;
    if (r && r.startsAt === startsAt && r.stepsPer === stepsPer && r.appliesTo === appliesTo) return p.id;
  }
  return null;
}

export function ruleFromState(state) {
  if (state.preset === 'none') return null;
  return { type: 'slanted-plane', startsAt: state.startsAt, stepsPer: state.stepsPer, appliesTo: state.appliesTo };
}
