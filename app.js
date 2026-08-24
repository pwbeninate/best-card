/* Best Card — credit card rewards optimizer. All state lives in localStorage. */

const STORAGE_KEY = 'bestcard.v1';

/* ---------------------------------------------------------------- defaults */

const DEFAULT_DATA = () => ({
  version: 1,
  selectedCategoryId: null,
  categories: [
    { id: 'dining',    name: 'Dining' },
    { id: 'groceries', name: 'Groceries' },
    { id: 'gas',       name: 'Gas' },
    { id: 'travel',    name: 'Travel' },
    { id: 'online',    name: 'Online shopping' },
    { id: 'drugstore', name: 'Drugstores' },
    { id: 'transit',   name: 'Transit' },
    { id: 'streaming', name: 'Streaming' }
  ],
  cards: [
    {
      id: 'c-flat', name: 'Flat-rate cash back', issuer: '', notes: '',
      baseRate: 2, pointValue: 1, rates: {}
    },
    {
      id: 'c-dining', name: 'Dining & travel card', issuer: '', notes: '',
      baseRate: 1, pointValue: 1,
      rates: { dining: 4, travel: 3, streaming: 3 }
    },
    {
      id: 'c-grocery', name: 'Everyday card', issuer: '', notes: '',
      baseRate: 1, pointValue: 1,
      rates: { groceries: 6, gas: 3, transit: 3, drugstore: 3 }
    }
  ]
});

/* ----------------------------------------------------------------- storage */

let data;   /* assigned during init, once the helpers below are defined */

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DATA();
    return normalize(JSON.parse(raw));
  } catch (err) {
    console.warn('Could not read saved data, starting fresh.', err);
    return DEFAULT_DATA();
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    toast('Could not save — browser storage is unavailable.');
    console.error(err);
  }
}

/* Coerce arbitrary parsed JSON into a shape the app can render. */
function normalize(input) {
  const out = DEFAULT_DATA();
  if (!input || typeof input !== 'object') return out;

  out.categories = Array.isArray(input.categories)
    ? input.categories
        .filter(c => c && typeof c === 'object' && c.id)
        .map(c => ({ id: String(c.id), name: String(c.name ?? c.id) }))
    : out.categories;

  const validIds = new Set(out.categories.map(c => c.id));

  out.cards = Array.isArray(input.cards)
    ? input.cards
        .filter(c => c && typeof c === 'object')
        .map(c => {
          const rates = {};
          if (c.rates && typeof c.rates === 'object') {
            for (const [k, v] of Object.entries(c.rates)) {
              if (validIds.has(k) && isFiniteNumber(v)) rates[k] = Number(v);
            }
          }
          return {
            id: c.id ? String(c.id) : uid('c'),
            name: String(c.name ?? 'Untitled card'),
            issuer: String(c.issuer ?? ''),
            notes: String(c.notes ?? ''),
            baseRate: isFiniteNumber(c.baseRate) ? Number(c.baseRate) : 1,
            pointValue: isFiniteNumber(c.pointValue) && Number(c.pointValue) > 0 ? Number(c.pointValue) : 1,
            rates
          };
        })
    : out.cards;

  out.selectedCategoryId = validIds.has(input.selectedCategoryId) ? input.selectedCategoryId : null;
  return out;
}

const isFiniteNumber = v => v !== '' && v !== null && Number.isFinite(Number(v));
const uid = prefix => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/* ------------------------------------------------------------------- logic */

/* Rate a card earns in a category, in points/miles/percent before valuation. */
function rawRate(card, categoryId) {
  const r = card.rates?.[categoryId];
  return isFiniteNumber(r) ? Number(r) : Number(card.baseRate) || 0;
}

/* Cents back per dollar spent — this is what cards are actually ranked on. */
function effectiveRate(card, categoryId) {
  return rawRate(card, categoryId) * (Number(card.pointValue) || 1);
}

function rankCards(categoryId) {
  return data.cards
    .map(card => ({
      card,
      raw: rawRate(card, categoryId),
      effective: effectiveRate(card, categoryId),
      isBase: !isFiniteNumber(card.rates?.[categoryId])
    }))
    .sort((a, b) => b.effective - a.effective);
}

const fmtRate = n => `${(Math.round(n * 100) / 100)}%`;

/* --------------------------------------------------------------- optimizer */

function renderOptimizer() {
  const grid = document.getElementById('category-grid');
  const result = document.getElementById('result');
  grid.innerHTML = '';

  if (!data.categories.length) {
    grid.innerHTML = '<div class="empty">No categories yet. Add some in Settings.</div>';
    result.innerHTML = '';
    return;
  }

  for (const cat of data.categories) {
    const btn = document.createElement('button');
    btn.className = 'cat-btn';
    btn.type = 'button';
    btn.textContent = cat.name;
    btn.setAttribute('aria-pressed', String(cat.id === data.selectedCategoryId));
    btn.addEventListener('click', () => {
      data.selectedCategoryId = cat.id === data.selectedCategoryId ? null : cat.id;
      save();
      renderOptimizer();
    });
    grid.appendChild(btn);
  }

  renderResult();
}

function renderResult() {
  const result = document.getElementById('result');
  const catId = data.selectedCategoryId;

  if (!catId) { result.innerHTML = ''; return; }
  if (!data.cards.length) {
    result.innerHTML = '<div class="empty">No cards yet. Add your cards in Settings.</div>';
    return;
  }

  const ranked = rankCards(catId);
  const best = ranked[0];
  const tied = ranked.filter(r => r.effective === best.effective);
  const usesPoints = data.cards.some(c => (Number(c.pointValue) || 1) !== 1);

  const rateLine = usesPoints
    ? `${fmtRate(best.effective)} <small>&nbsp;(${best.raw}x at ${best.card.pointValue}¢)</small>`
    : `${fmtRate(best.effective)} <small>&nbsp;back</small>`;

  const html = [];
  html.push(`
    <div class="winner">
      <div class="winner-label">Use this card</div>
      <div class="winner-name">${esc(best.card.name || 'Untitled card')}${
        tied.length > 1 ? `<span class="tie-badge">tied with ${tied.length - 1} other${tied.length > 2 ? 's' : ''}</span>` : ''
      }</div>
      ${best.card.issuer ? `<div class="winner-issuer">${esc(best.card.issuer)}</div>` : ''}
      <div class="winner-rate">${rateLine}</div>
      ${best.isBase ? '<div class="winner-note">Earning its base rate — no bonus category matches.</div>' : ''}
      ${best.card.notes ? `<div class="winner-note">${esc(best.card.notes)}</div>` : ''}
    </div>
  `);

  const rest = ranked.slice(1);
  if (rest.length) {
    html.push('<div class="runners"><h3>Everything else</h3>');
    for (const r of rest) {
      html.push(`
        <div class="runner">
          <div>
            <div class="r-name">${esc(r.card.name || 'Untitled card')}</div>
            ${r.card.issuer ? `<div class="r-sub">${esc(r.card.issuer)}</div>` : ''}
          </div>
          <div class="r-rate">${fmtRate(r.effective)}${r.isBase ? ' · base' : ''}</div>
        </div>
      `);
    }
    html.push('</div>');
  }

  result.innerHTML = html.join('');
}

const esc = s => String(s).replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* ---------------------------------------------------------------- settings */

function renderSettings() {
  renderCategoryList();
  renderCardList();
}

function renderCategoryList() {
  const list = document.getElementById('category-list');
  list.innerHTML = '';

  if (!data.categories.length) {
    list.innerHTML = '<li class="hint">No categories yet.</li>';
    return;
  }

  for (const cat of data.categories) {
    const li = document.createElement('li');
    li.className = 'chip';

    const input = document.createElement('input');
    input.type = 'text';
    input.value = cat.name;
    input.size = Math.max(cat.name.length, 6);
    input.style.width = 'auto';
    input.style.background = 'transparent';
    input.style.border = '0';
    input.style.padding = '0';
    input.addEventListener('input', () => {
      cat.name = input.value;
      input.size = Math.max(input.value.length, 6);
      // Keep the per-card rate labels in sync without rebuilding the form.
      document.querySelectorAll(`[data-cat-label="${cssEscape(cat.id)}"]`)
        .forEach(el => { el.textContent = input.value; });
      save();
    });

    const del = document.createElement('button');
    del.type = 'button';
    del.title = `Delete ${cat.name}`;
    del.textContent = '×';
    del.addEventListener('click', () => {
      if (!confirm(`Delete the "${cat.name}" category? Rates for it will be removed from every card.`)) return;
      data.categories = data.categories.filter(c => c.id !== cat.id);
      data.cards.forEach(card => { delete card.rates[cat.id]; });
      if (data.selectedCategoryId === cat.id) data.selectedCategoryId = null;
      save();
      renderSettings();
    });

    li.append(input, del);
    list.appendChild(li);
  }
}

function renderCardList() {
  const list = document.getElementById('card-list');
  list.innerHTML = '';

  if (!data.cards.length) {
    list.innerHTML = '<div class="empty">No cards yet. Add your first card above.</div>';
    return;
  }

  for (const card of data.cards) {
    list.appendChild(buildCardEditor(card));
  }
}

function buildCardEditor(card) {
  const wrap = document.createElement('div');
  wrap.className = 'card-item';

  /* header: name, issuer, delete */
  const head = document.createElement('div');
  head.className = 'card-head';
  head.append(
    textInput(card.name, 'Card name', v => { card.name = v; }),
    textInput(card.issuer, 'Issuer (optional)', v => { card.issuer = v; })
  );
  const del = document.createElement('button');
  del.className = 'btn btn-sm btn-danger btn-icon';
  del.type = 'button';
  del.textContent = '×';
  del.title = 'Delete card';
  del.addEventListener('click', () => {
    if (!confirm(`Delete "${card.name || 'this card'}"?`)) return;
    data.cards = data.cards.filter(c => c.id !== card.id);
    save();
    renderCardList();
  });
  head.appendChild(del);
  wrap.appendChild(head);

  /* per-category rates */
  const grid = document.createElement('div');
  grid.className = 'rate-grid';
  for (const cat of data.categories) {
    grid.appendChild(rateField(cat.name, card.rates[cat.id], `base (${card.baseRate})`, v => {
      if (v === '') delete card.rates[cat.id];
      else card.rates[cat.id] = v;
    }, cat.id));
  }
  wrap.appendChild(grid);

  /* base rate + point value */
  const meta = document.createElement('div');
  meta.className = 'card-meta';

  meta.appendChild(rateField('Base rate (everything else)', card.baseRate, '1', v => {
    card.baseRate = v === '' ? 0 : v;
    // Placeholders on the category inputs show the base rate, so refresh them.
    grid.querySelectorAll('input').forEach(i => { i.placeholder = `base (${card.baseRate})`; });
  }));

  const pvField = document.createElement('div');
  pvField.className = 'rate-field';
  const pvLabel = document.createElement('label');
  pvLabel.textContent = 'Point value (¢ each)';
  const pvRow = document.createElement('div');
  pvRow.className = 'rate-input';
  const pv = document.createElement('input');
  pv.type = 'number';
  pv.step = '0.1';
  pv.min = '0';
  pv.value = card.pointValue;
  pv.placeholder = '1';
  pv.addEventListener('input', () => {
    const n = Number(pv.value);
    card.pointValue = pv.value === '' || !Number.isFinite(n) || n <= 0 ? 1 : n;
    save();
  });
  pvRow.append(pv, unit('¢'));
  pvField.append(pvLabel, pvRow);
  meta.appendChild(pvField);

  wrap.appendChild(meta);

  /* notes */
  const notes = document.createElement('div');
  notes.className = 'rate-field';
  notes.style.marginTop = '10px';
  const nLabel = document.createElement('label');
  nLabel.textContent = 'Notes (shown when this card wins)';
  const nInput = document.createElement('textarea');
  nInput.rows = 1;
  nInput.value = card.notes;
  nInput.placeholder = 'e.g. 6% capped at $6,000/yr';
  nInput.addEventListener('input', () => { card.notes = nInput.value; save(); });
  notes.append(nLabel, nInput);
  wrap.appendChild(notes);

  return wrap;
}

function textInput(value, placeholder, onChange) {
  const el = document.createElement('input');
  el.type = 'text';
  el.value = value;
  el.placeholder = placeholder;
  el.addEventListener('input', () => { onChange(el.value); save(); });
  return el;
}

/* A labelled numeric rate input. Empty means "inherit the base rate". */
function rateField(labelText, value, placeholder, onChange, catId) {
  const field = document.createElement('div');
  field.className = 'rate-field';

  const label = document.createElement('label');
  label.textContent = labelText;
  if (catId) label.dataset.catLabel = catId;

  const row = document.createElement('div');
  row.className = 'rate-input';

  const input = document.createElement('input');
  input.type = 'number';
  input.step = '0.5';
  input.min = '0';
  input.value = value ?? '';
  input.placeholder = placeholder;
  input.addEventListener('input', () => {
    const n = Number(input.value);
    onChange(input.value === '' || !Number.isFinite(n) ? '' : n);
    save();
  });

  row.append(input, unit('x'));
  field.append(label, row);
  return field;
}

function unit(text) {
  const s = document.createElement('span');
  s.className = 'unit';
  s.textContent = text;
  return s;
}

/* CSS.escape isn't in every browser we might land in. */
const cssEscape = s => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));

/* ------------------------------------------------------------ import/export */

function exportData() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `best-card-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Exported');
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      data = normalize(JSON.parse(String(reader.result)));
      save();
      renderAll();
      toast('Imported');
    } catch (err) {
      toast('That file is not valid Best Card JSON.');
      console.error(err);
    }
  };
  reader.readAsText(file);
}

/* ------------------------------------------------------------------ chrome */

function showView(name) {
  document.querySelectorAll('.tab').forEach(t =>
    t.setAttribute('aria-selected', String(t.dataset.view === name)));
  document.getElementById('view-optimizer').hidden = name !== 'optimizer';
  document.getElementById('view-settings').hidden = name !== 'settings';
  if (name === 'optimizer') renderOptimizer();
  else renderSettings();
}

let toastTimer;
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

function renderAll() {
  renderOptimizer();
  renderSettings();
}

/* -------------------------------------------------------------------- init */

document.querySelectorAll('.tab').forEach(tab =>
  tab.addEventListener('click', () => showView(tab.dataset.view)));

document.getElementById('add-category-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = document.getElementById('new-category');
  const name = input.value.trim();
  if (!name) return;
  data.categories.push({ id: uid('cat'), name });
  input.value = '';
  save();
  renderSettings();
  input.focus();
});

document.getElementById('add-card').addEventListener('click', () => {
  data.cards.push({
    id: uid('c'), name: '', issuer: '', notes: '',
    baseRate: 1, pointValue: 1, rates: {}
  });
  save();
  renderCardList();
  const first = document.querySelector('#card-list .card-item:last-child .card-head input');
  if (first) first.focus();
});

document.getElementById('export-data').addEventListener('click', exportData);
document.getElementById('import-data').addEventListener('click', () =>
  document.getElementById('import-file').click());
document.getElementById('import-file').addEventListener('change', e => {
  const file = e.target.files && e.target.files[0];
  if (file) importData(file);
  e.target.value = '';
});
document.getElementById('reset-data').addEventListener('click', () => {
  if (!confirm('Delete all your cards and categories and restore the defaults?')) return;
  data = DEFAULT_DATA();
  save();
  renderAll();
  toast('Reset to defaults');
});

data = load();
renderAll();
showView('optimizer');
