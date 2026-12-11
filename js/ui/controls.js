// Controls, built once: the top bar (site and sun) and the sidebar (building, rule, assumptions).
// render(state, result, playing) updates values, readouts and disabled states.
// Range inputs report each step of a drag as onChange(key, value, { live: true }) and the release
// (or a keyboard step) as onChange(key, value), so the page can hold slow work until the drag pauses.
import { RANGES, OPTIONS, ASSUMPTIONS } from '../model/state.js';
import { PRESETS } from '../model/rules.js';
import { CITIES } from '../model/cities.js';
import { DAYS, formatClock } from '../model/sun.js';

const nf = (n) => n.toLocaleString('en-US');
const STEPPING = [
  ['single', 'Single step'], ['every-10', 'Every 10 floors'], ['every-5', 'Every 5 floors'],
  ['every-3', 'Every 3 floors'], ['every-floor', 'Every floor'],
];
const APPLIES = [['sides-rear', 'Sides & rear'], ['all', 'All sides']];
const READOUT = {
  height: (v, s, r) => `${nf(v)} ft (${r.metrics.requestedFloors} floors)`,
  landPrice: (v) => `$${nf(v)} / sq ft of lot`,
  startsAt: (v) => `${nf(v)} ft`,
  stepsPer: (v) => `1 ft for every ${nf(v)} ft of height`,
};

function onSlide(input, key, onChange) {
  input.addEventListener('input', () => onChange(key, input.value, { live: true }));
  input.addEventListener('change', () => onChange(key, input.value));
}

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v; else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

export function createControls({ sidebar: root, topbar }, { onChange, onPlayToggle, onCopyLink }) {
  const updaters = [];
  let uid = 0;
  const id = (name) => `ctl-${name}-${uid++}`;

  const addSelect = (parent, key, label, options, labelOf) => {
    const i = id(key);
    const sel = el('select', { id: i });
    for (const o of options) sel.append(el('option', { value: String(o), text: labelOf(o) }));
    sel.addEventListener('change', () => onChange(key, sel.value));
    const field = el('div', { class: 'field' }, el('label', { for: i, text: label }), sel);
    parent.append(field);
    updaters.push((s) => { sel.value = String(s[key]); });
    return { field, sel };
  };

  const addRange = (parent, key, label, { min, max, step }, readoutOf, extra) => {
    const i = id(key);
    const input = el('input', { type: 'range', id: i, min, max, step });
    const out = el('output', { class: 'readout', for: i });
    onSlide(input, key, onChange);
    const field = el('div', { class: 'field range' }, el('label', { for: i, text: label }), input, out);
    if (extra) extra(field);
    parent.append(field);
    updaters.push((s, r) => { input.value = String(s[key]); out.textContent = readoutOf(s[key], s, r); });
    return { field, input };
  };

  const addSegmented = (parent, key, label, items) => {
    const lab = el('span', { class: 'label', id: id(key + '-lbl'), text: label });
    const seg = el('div', { class: 'seg', role: 'group', 'aria-labelledby': lab.id });
    const buttons = items.map(([val, text]) => {
      const b = el('button', { type: 'button', text });
      b.addEventListener('click', () => onChange(key, val));
      seg.append(b);
      return [val, b];
    });
    const field = el('div', { class: 'field' }, lab, seg);
    parent.append(field);
    updaters.push((s) => { for (const [val, b] of buttons) b.setAttribute('aria-pressed', String(s[key] === val)); });
    return { field, lab };
  };

  const section = (title) => { const h = el('h2', { text: title }); root.append(h); return root; };
  // A titled group of fields laid out in a row across the top bar.
  const group = (title) => {
    const fields = el('div', { class: 'fields' });
    topbar.append(el('div', { class: 'group' }, el('h2', { text: title }), fields));
    return fields;
  };

  root.textContent = '';
  topbar.textContent = '';

  // Top bar: where and when.
  const site = group('Site');
  addSelect(site, 'city', 'Location', CITIES.map(c => c.id), v => CITIES.find(c => c.id === v).name);
  addSelect(site, 'lotArea', 'Lot size', OPTIONS.lotArea, v => `${nf(v)} sq ft`);

  const sun = group('Sun');
  addSelect(sun, 'day', 'Day', OPTIONS.day, v => DAYS[v].label);
  {
    const i = id('time');
    const input = el('input', { type: 'range', id: i, step: RANGES.time.step, min: 0, max: 1 });
    const out = el('output', { class: 'readout', for: i });
    const play = el('button', { type: 'button', class: 'btn play', 'aria-label': 'Play the day', text: '▶' });
    onSlide(input, 'time', onChange);
    play.addEventListener('click', () => onPlayToggle());
    sun.append(el('div', { class: 'field time' }, el('label', { for: i, text: 'Time' }), el('div', { class: 'row' }, input, out, play)));
    updaters.push((s, r, playing) => {
      input.min = String(r.window.startMinutes); input.max = String(r.window.endMinutes);
      input.value = String(r.sun.timeMinutes);
      out.textContent = formatClock(r.sun.timeMinutes);
      play.textContent = playing ? '❚❚' : '▶';
      play.setAttribute('aria-label', playing ? 'Pause' : 'Play the day');
    });
  }

  // Sidebar: the building and the rule.
  const side = section('Building and land');

  // Footprint: its min/max follow the lot, so update attributes before the value.
  {
    const i = id('footprint');
    const input = el('input', { type: 'range', id: i, step: RANGES.footprint.step, min: 0, max: 1 });
    const out = el('output', { class: 'readout', for: i });
    onSlide(input, 'footprint', onChange);
    root.append(el('div', { class: 'field range' }, el('label', { for: i, text: 'Footprint' }), input, out));
    updaters.push((s, r) => {
      const max = r.geometry.site.maxFootprint;
      input.min = String(Math.min(2000, max)); input.max = String(max);
      input.value = String(s.footprint);
      const rounded = Math.round(s.footprint / 10) * 10;
      out.textContent = `${nf(rounded)} sq ft` + (max - s.footprint <= 1 ? ' (max for this lot)' : '');
    });
  }
  addRange(side, 'height', 'Height', RANGES.height, READOUT.height);
  addRange(side, 'landPrice', 'Land price', RANGES.landPrice, READOUT.landPrice);

  root.append(el('h2', { text: 'Height setback' }));
  const presetIds = Object.keys(PRESETS);
  const presetSeg = addSegmented(root, 'preset', 'Preset', presetIds.map(p => [p, PRESETS[p].label]));
  const tag = el('span', { class: 'tag', text: 'Custom', hidden: '' });
  presetSeg.lab.append(tag);
  updaters.push((s) => { tag.hidden = s.preset !== 'custom'; });

  const ruleInputs = [];
  const sa = addRange(root, 'startsAt', 'Starts at', RANGES.startsAt, READOUT.startsAt);
  const sp = addRange(root, 'stepsPer', 'Steps back', RANGES.stepsPer, READOUT.stepsPer);
  ruleInputs.push(sa.input, sp.input);
  {
    const legend = el('legend', { text: 'Applies to' });
    const wrap = el('div', { class: 'radios' });
    const radios = APPLIES.map(([val, text]) => {
      const r = el('input', { type: 'radio', name: 'appliesTo', value: val });
      r.addEventListener('change', () => { if (r.checked) onChange('appliesTo', val); });
      wrap.append(el('label', {}, r, ' ' + text));
      return r;
    });
    root.append(el('fieldset', { class: 'field' }, legend, wrap));
    ruleInputs.push(...radios);
    updaters.push((s) => { for (const r of radios) r.checked = r.value === s.appliesTo; });
  }
  addSegmented(root, 'stepping', 'How it steps back', STEPPING);
  updaters.push((s) => { for (const e of ruleInputs) e.disabled = s.preset === 'none'; });

  // Assumptions (collapsed)
  const details = el('details', { class: 'assumptions' });
  details.append(el('summary', { text: 'Assumptions' }));
  details.append(el('p', {}, el('a', { href: 'methodology.html#assumptions', text: 'What are these? →' })));
  for (const a of ASSUMPTIONS) {
    if (a.key === 'landPrice') continue;
    const help = () => el('a', { class: 'help', href: `methodology.html#${a.anchor}`, 'aria-label': `About: ${a.label}`, text: '?' });
    if (OPTIONS[a.key]) {
      const { field } = addSelect(details, a.key, a.label, OPTIONS[a.key], v => a.display(v));
      field.append(help());
    } else {
      addRange(details, a.key, a.label, RANGES[a.key], (v) => a.display(v), (f) => f.querySelector('label').append(help()));
    }
  }
  root.append(details);

  // Copy link
  const copyBtn = el('button', { type: 'button', class: 'btn', text: 'Copy link' });
  const fallback = el('input', { type: 'text', readonly: '', hidden: '', 'aria-label': 'Link to this scenario' });
  let timer = null;
  copyBtn.addEventListener('click', async () => {
    clearTimeout(timer);
    let ok = false;
    try { await onCopyLink(); ok = true; } catch { ok = false; }
    if (ok) {
      fallback.hidden = true;
      copyBtn.textContent = 'Copied';
      timer = setTimeout(() => { copyBtn.textContent = 'Copy link'; }, 2000);
    } else {
      fallback.value = location.href; fallback.hidden = false; fallback.focus(); fallback.select();
    }
  });
  root.append(el('div', { class: 'copy-row' }, copyBtn, fallback));

  return {
    render(state, result, playing = false) {
      for (const u of updaters) u(state, result, playing);
    },
  };
}
