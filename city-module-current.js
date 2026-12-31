/* ---------- Exploitations, énergie et fabrication ---------- */
const INDUSTRY_COST = 10000;
const INDUSTRY_DAILY_CASH = 1000;
const INDUSTRY_WORKER_COUNT = 50;
const INDUSTRY_WORKER_UNITS_PER_DAY = 1;
const INDUSTRY_ENERGY_KW = 500;
const INDUSTRY_DAY = 86400000;
const INDUSTRY_HOUR = 3600000;
const INDUSTRY_ENERGY_TTL = 72 * INDUSTRY_HOUR;
let industryTickRunning = false;
let industryQuery = '';
let industryTier = 0;
let industryLimit = 60;
let INDUSTRY_GROUPS = null;

function industryFresh() {
  return { version: 1, lastTick: Date.now(), exploits: [], energy: [], products: {} };
}
function industryLoad() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(INDUSTRY_KEY) || 'null'); } catch (_) {}
  const fresh = industryFresh();
  s = s && typeof s === 'object' ? s : fresh;
  s.version = 1;
  s.lastTick = +s.lastTick || Date.now();
  if (!Array.isArray(s.exploits)) s.exploits = [];
  if (!Array.isArray(s.energy)) s.energy = [];
  if (!s.products || typeof s.products !== 'object') s.products = {};
  return s;
}
function industrySave(s) {
  try { localStorage.setItem(INDUSTRY_KEY, JSON.stringify(s)); } catch (_) {}
}
function industryGroups() {
  if (INDUSTRY_GROUPS) return INDUSTRY_GROUPS;
  const minerals = MINE.filter(m => {
    try { return KIND_OK.min(m) && m.cat !== 'Plante'; } catch (_) { return m.cat !== 'Plante'; }
  });
  const plants = MINE.filter(m => m.cat === 'Plante');
  INDUSTRY_GROUPS = { min: minerals, plant: plants };
  return INDUSTRY_GROUPS;
}
function industryDe(name) {
  return /^[aeiouyàâäéèêëîïôöùûüœh]/i.test(name) ? `d’${name}` : `de ${name}`;
}
function industryBuildRecipes() {
  const groups = industryGroups();
  const minerals = groups.min.slice().sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  const plants = groups.plant.slice().sort((a, b) => a.n.localeCompare(b.n, 'fr'));
  const raw = [];
  for (let i = 0; i < 30; i++) {
    if (minerals[i]) raw.push({ m: minerals[i], kind: 'min', index: raw.length });
    if (plants[i]) raw.push({ m: plants[i], kind: 'plant', index: raw.length });
  }
  const used = new Set(raw.map(x => x.m.n));
  const rest = [
    ...minerals.map(m => ({ m, kind: 'min' })),
    ...plants.map(m => ({ m, kind: 'plant' }))
  ];
  for (const entry of rest) {
    if (raw.length >= 60) break;
    if (!used.has(entry.m.n)) {
      entry.index = raw.length;
      raw.push(entry);
      used.add(entry.m.n);
    }
  }
  const forms = {
    min: ['Poudre ', 'Alliage ', 'Engrenage ', 'Mécanisme ', 'Machine '],
    plant: ['Fibre ', 'Étoffe ', 'Corde ', 'Tissu ', 'Vêtement ']
  };
  const emojis = {
    min: ['🪨', '🔗', '⚙️', '🔧', '🏭'],
    plant: ['🌿', '🧵', '🪢', '🧶', '👕']
  };
  const energy = [0, 10, 25, 60, 150, 400];
  const prices = [0, 30, 90, 240, 650, 1600];
  const recipes = [];
  raw.forEach((entry, i) => {
    const otherIndex = (i + 7) % raw.length;
    const other = raw[otherIndex];
    for (let tier = 1; tier <= 5; tier++) {
      const id = `ind-${i + 1}-${tier}`;
      const ingredients = [];
      if (tier === 1) {
        ingredients.push({ type: 'raw', name: entry.m.n, qty: 2 });
      } else if (tier === 2) {
        ingredients.push({ type: 'product', id: `ind-${i + 1}-1`, qty: 1 });
        ingredients.push({ type: 'raw', name: other.m.n, qty: 1 });
      } else {
        ingredients.push({ type: 'product', id: `ind-${i + 1}-${tier - 1}`, qty: 1 });
        ingredients.push({ type: 'product', id: `ind-${otherIndex + 1}-${tier - 2}`, qty: 1 });
      }
      recipes.push({
        id,
        name: forms[entry.kind][tier - 1] + industryDe(entry.m.n),
        tier,
        kind: entry.kind,
        category: entry.m.cat || (entry.kind === 'min' ? 'Minéral' : 'Plante'),
        raw: entry.m.n,
        emoji: emojis[entry.kind][tier - 1],
        energy: energy[tier],
        price: prices[tier] + (entry.m.r || 1) * 10 * tier,
        ingredients
      });
    }
  });
  const names = new Set();
  for (const recipe of recipes) {
    if (names.has(recipe.name)) recipe.name += ` (${recipe.category})`;
    names.add(recipe.name);
  }
  return recipes.sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name, 'fr'));
}
function industryValidate(recipes) {
  const errors = [];
  const ids = new Set(), names = new Set(), byId = new Map();
  if (recipes.length !== 300) errors.push(`Nombre de recettes : ${recipes.length} au lieu de 300`);
  for (const recipe of recipes) {
    if (ids.has(recipe.id)) errors.push(`Identifiant dupliqué : ${recipe.id}`);
    if (names.has(recipe.name)) errors.push(`Nom dupliqué : ${recipe.name}`);
    ids.add(recipe.id); names.add(recipe.name); byId.set(recipe.id, recipe);
    if (recipe.tier < 1 || recipe.tier > 5) errors.push(`Niveau invalide : ${recipe.id}`);
    if (!(recipe.energy > 0)) errors.push(`Énergie invalide : ${recipe.id}`);
  }
  for (const recipe of recipes) {
    for (const ingredient of recipe.ingredients) {
      if (ingredient.type === 'product') {
        const parent = byId.get(ingredient.id);
        if (!parent) errors.push(`Ingrédient absent : ${recipe.id} -> ${ingredient.id}`);
        else if (parent.tier >= recipe.tier) errors.push(`Cycle de niveau : ${recipe.id} -> ${ingredient.id}`);
      } else if (ingredient.type === 'raw') {
        if (!MINE.some(m => m.n === ingredient.name)) errors.push(`Ressource absente : ${ingredient.name}`);
      } else errors.push(`Type d’ingrédient invalide : ${recipe.id}`);
    }
  }
  return { ok: errors.length === 0, count: recipes.length, errors };
}
const INDUSTRY_RECIPES = industryBuildRecipes();
const INDUSTRY_BY_ID = new Map(INDUSTRY_RECIPES.map(r => [r.id, r]));
const INDUSTRY_VALIDATION = industryValidate(INDUSTRY_RECIPES);
if (!INDUSTRY_VALIDATION.ok) console.warn('Industrie', INDUSTRY_VALIDATION.errors);

function industryAddEnergy(state, count, from, to) {
  if (!count || to <= from) return 0;
  let cursor = Math.max(from, to - INDUSTRY_ENERGY_TTL);
  let produced = 0;
  while (cursor < to) {
    const next = Math.min(cursor + INDUSTRY_HOUR, to);
    const hours = (next - cursor) / INDUSTRY_HOUR;
    const amount = count * INDUSTRY_ENERGY_KW * hours;
    if (amount > 0) {
      state.energy.push({ id: uid(), amount, created: next, expires: next + INDUSTRY_ENERGY_TTL });
      produced += amount;
    }
    cursor = next;
  }
  return produced;
}
function industryAccrue(state, game, from, to) {
  const elapsed = Math.max(0, to - from);
  const result = { cash: 0, raw: 0, energy: 0 };
  if (!elapsed) return result;
  const counts = { min: 0, plant: 0, energy: 0 };
  for (const exploit of state.exploits) {
    if (counts[exploit.type] !== undefined) counts[exploit.type]++;
  }
  const exploitCount = counts.min + counts.plant + counts.energy;
  if (exploitCount) {
    result.cash = exploitCount * INDUSTRY_DAILY_CASH * elapsed / INDUSTRY_DAY;
    game.cash = +((+game.cash || 0) + result.cash).toFixed(2);
  }
  game.inv = game.inv || {};
  game.first = game.first || {};
  for (const kind of ['min', 'plant']) {
    if (!counts[kind]) continue;
    const discovered = industryGroups()[kind].filter(m => game.first[m.n]);
    const total = counts[kind] * INDUSTRY_WORKER_COUNT * INDUSTRY_WORKER_UNITS_PER_DAY * elapsed / INDUSTRY_DAY;
    if (!discovered.length || total <= 0) continue;
    const share = total / discovered.length;
    for (const m of discovered) game.inv[m.n] = (+game.inv[m.n] || 0) + share;
    result.raw += total;
  }
  if (counts.energy) result.energy = industryAddEnergy(state, counts.energy, from, to);
  state.energy = state.energy.filter(batch => batch && batch.expires > to && +batch.amount > 0.000001);
  state.lastTick = to;
  return result;
}
function industryTick() {
  if (industryTickRunning) return;
  industryTickRunning = true;
  try {
    const state = industryLoad();
    const now = Date.now();
    if (!state.exploits.length && !state.energy.length) {
      state.lastTick = now;
      industrySave(state);
      return;
    }
    const game = mload();
    industryAccrue(state, game, Math.min(state.lastTick, now), now);
    industrySave(state);
    msave(game);
  } catch (error) {
    console.warn('industrie', error);
  } finally {
    industryTickRunning = false;
  }
}
function industryEnergy(state) {
  const batches = state.energy.filter(b => b && b.expires > Date.now() && +b.amount > 0);
  return {
    total: batches.reduce((sum, b) => sum + +b.amount, 0),
    nextExpiry: batches.length ? Math.min(...batches.map(b => +b.expires)) : 0,
    batches: batches.length
  };
}
function industryConsumeEnergy(state, amount) {
  const batches = state.energy.filter(b => b && b.expires > Date.now() && +b.amount > 0).sort((a, b) => a.expires - b.expires);
  const available = batches.reduce((sum, batch) => sum + +batch.amount, 0);
  if (available + 0.000001 < amount) {
    state.energy = batches;
    return false;
  }
  let remaining = amount;
  for (const batch of batches) {
    const used = Math.min(+batch.amount, remaining);
    batch.amount = +batch.amount - used;
    remaining -= used;
    if (remaining <= 0.000001) break;
  }
  state.energy = batches.filter(b => +b.amount > 0.000001);
  return remaining <= 0.000001;
}
function industryCanCraft(recipe, state, game) {
  const missing = [];
  const energy = industryEnergy(state);
  if (energy.total + 0.000001 < recipe.energy) missing.push(`${Math.ceil(recipe.energy - energy.total)} kWh`);
  for (const ingredient of recipe.ingredients) {
    if (ingredient.type === 'raw') {
      const available = game.first && game.first[ingredient.name] ? (+game.inv[ingredient.name] || 0) : 0;
      if (available + 0.000001 < ingredient.qty) missing.push(ingredient.name);
    } else {
      const available = +state.products[ingredient.id] || 0;
      if (available + 0.000001 < ingredient.qty) {
        const parent = INDUSTRY_BY_ID.get(ingredient.id);
        missing.push(parent ? parent.name : ingredient.id);
      }
    }
  }
  return { ok: missing.length === 0, missing };
}
function industryFmtQty(value) {
  return (+value || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}
function industryType(type) {
  return {
    min: { label: 'Exploitation minière', emoji: '⛏️', detail: '50 unités de minéraux/jour + 1 000 €/jour' },
    plant: { label: 'Exploitation forestière', emoji: '🌲', detail: '50 unités de végétaux/jour + 1 000 €/jour' },
    energy: { label: 'Exploitation énergétique', emoji: '⚡', detail: '500 kW + 1 000 €/jour' }
  }[type];
}
async function buildIndustry(type) {
  industryTick();
  const game = mload();
  const info = industryType(type);
  if (!info) return;
  if ((+game.cash || 0) < INDUSTRY_COST) return toast(`Il faut ${fmtEur(INDUSTRY_COST)} pour construire`);
  if (!confirm(`Construire une ${info.label.toLowerCase()} pour ${fmtEur(INDUSTRY_COST)} ?`)) return;
  const state = industryLoad();
  game.cash = +((+game.cash || 0) - INDUSTRY_COST).toFixed(2);
  state.exploits.push({ id: uid(), type, created: Date.now() });
  state.lastTick = Date.now();
  industrySave(state); msave(game);
  toast(`${info.emoji} ${info.label} construite`);
  await vIndustry();
}
async function craftIndustry(id) {
  industryTick();
  const recipe = INDUSTRY_BY_ID.get(id);
  if (!recipe) return;
  const state = industryLoad(), game = mload();
  const check = industryCanCraft(recipe, state, game);
  if (!check.ok) return toast('Manque : ' + check.missing.slice(0, 3).join(', '));
  if (!industryConsumeEnergy(state, recipe.energy)) return toast('Cette énergie vient d’expirer. Réessaie.');
  for (const ingredient of recipe.ingredients) {
    if (ingredient.type === 'raw') game.inv[ingredient.name] = (+game.inv[ingredient.name] || 0) - ingredient.qty;
    else state.products[ingredient.id] = (+state.products[ingredient.id] || 0) - ingredient.qty;
  }
  state.products[id] = (+state.products[id] || 0) + 1;
  industrySave(state); msave(game);
  toast(`${recipe.emoji} ${recipe.name} fabriqué`);
  await vIndustry();
}
async function sellIndustryProduct(id, all) {
  industryTick();
  const recipe = INDUSTRY_BY_ID.get(id);
  const state = industryLoad();
  const available = recipe ? (+state.products[id] || 0) : 0;
  if (!recipe || available <= 0) return;
  const qty = all ? available : 1;
  const gain = recipe.price * qty;
  const game = mload();
  game.cash = +((+game.cash || 0) + gain).toFixed(2);
  state.products[id] = available - qty;
  industrySave(state); msave(game);
  toast(`vente : +${fmtEur(gain)}`);
  await vIndustry();
}
async function vIndustry() {
  industryTick();
  const state = industryLoad(), game = mload();
  const energy = industryEnergy(state);
  const energyCount = state.exploits.filter(e => e.type === 'energy').length;
  const power = energyCount * INDUSTRY_ENERGY_KW;
  const counts = { min: 0, plant: 0, energy: 0 };
  state.exploits.forEach(e => { if (counts[e.type] !== undefined) counts[e.type]++; });
  const filtered = INDUSTRY_RECIPES.filter(recipe => {
    if (industryTier && recipe.tier !== industryTier) return false;
    if (!industryQuery) return true;
    const haystack = (recipe.name + ' ' + recipe.category + ' ' + recipe.raw).toLowerCase();
    return haystack.includes(industryQuery.toLowerCase());
  });
  const visible = filtered.slice(0, industryLimit);
  const owned = INDUSTRY_RECIPES.filter(recipe => (+state.products[recipe.id] || 0) > 0);
  const recipeCard = recipe => {
    const check = industryCanCraft(recipe, state, game);
    const ingredients = recipe.ingredients.map(ingredient => {
      if (ingredient.type === 'raw') {
        const stock = game.first && game.first[ingredient.name] ? (+game.inv[ingredient.name] || 0) : 0;
        return `${ingredient.qty} × ${esc(ingredient.name)} <small>(stock ${industryFmtQty(stock)})</small>`;
      }
      const parent = INDUSTRY_BY_ID.get(ingredient.id);
      const stock = +state.products[ingredient.id] || 0;
      return `${ingredient.qty} × ${esc(parent ? parent.name : ingredient.id)} <small>(stock ${industryFmtQty(stock)})</small>`;
    }).join('<br>');
    return `<div class="wtxt" style="margin-bottom:10px"><b>${recipe.emoji} ${esc(recipe.name)}</b> <span class="hint">· niveau ${recipe.tier}</span><br><small>${esc(recipe.category)} · ${recipe.energy} kWh · vente ${fmtEur(recipe.price)}</small><div style="margin:7px 0">${ingredients}</div><small>En stock : <b>${industryFmtQty(state.products[recipe.id])}</b></small><button class="btn sec block" data-craft="${recipe.id}" style="margin-top:8px" ${check.ok ? '' : 'disabled'}>${check.ok ? 'Fabriquer' : 'Manque : ' + esc(check.missing.slice(0, 2).join(', '))}</button></div>`;
  };
  app.innerHTML = header('🏭 Industrie', '#/') + `<main>
    <div class="wtxt"><b>${fmtEur(game.cash)}</b> disponible<br><small>${state.exploits.length} exploitation(s) · ${industryFmtQty(energy.total)} kWh stockés · ${power} kW installés</small></div>
    <h2>Construire</h2><p class="hint">Chaque exploitation coûte ${fmtEur(INDUSTRY_COST)} et rapporte ${fmtEur(INDUSTRY_DAILY_CASH)} par jour. La production continue quand l’app est fermée.</p><p class="hint">Les exploitations minière et forestière produisent 50 unités par jour, réparties entre les ressources déjà découvertes. L’énergie produit 500 kWh par heure et par exploitation ; chaque lot expire après 72 h, avec un maximum de 36 000 kWh stockés par exploitation.</p>
    <div class="row">${['min', 'plant', 'energy'].map(type => { const info = industryType(type); return `<button class="btn sec" data-build="${type}" style="flex:1;min-width:150px;flex-direction:column"><span>${info.emoji} ${esc(info.label)}</span><small>${fmtEur(INDUSTRY_COST)} · ${esc(info.detail)}</small></button>`; }).join('')}</div>
    <div class="wtxt" style="margin-top:12px">${['min', 'plant', 'energy'].map(type => counts[type] ? `<div>${industryType(type).emoji} <b>${counts[type]}</b> × ${esc(industryType(type).label)}<br><small>${esc(industryType(type).detail)}</small></div>` : '').join('') || '<small>Aucune exploitation pour le moment.</small>'}</div>
    ${power || energy.total ? `<div class="wtxt"><b>⚡ ${industryFmtQty(energy.total)} kWh disponibles</b><br><small>${power} kW · ${energy.batches} lot(s) · expiration après 72 h${energy.nextExpiry ? ' · prochaine le ' + new Date(energy.nextExpiry).toLocaleString('fr-FR') : ''}</small></div>` : ''}
    <div class="row" style="margin:12px 0"><a class="btn sec" style="flex:1" href="#/mine/box">📦 Stock</a><a class="btn sec" style="flex:1" href="#/mine/market">💰 Marché</a><a class="btn sec" style="flex:1" href="#/mine/refinery">⚗️ Raffinerie</a></div>
    <h2>Fabrication · 300 objets</h2><p class="hint">5 niveaux. Les niveaux supérieurs utilisent des produits des niveaux précédents.${INDUSTRY_VALIDATION.ok ? ' Recettes validées.' : ' Erreur de validation des recettes.'}</p>
    <input id="ind-search" type="search" placeholder="Chercher un objet ou une ressource" value="${esc(industryQuery)}" style="width:100%;padding:12px;border-radius:12px;border:1px solid #cdbb98;font-size:16px;margin-bottom:9px">
    <select id="ind-tier" style="width:100%;padding:12px;border-radius:12px;border:1px solid #cdbb98;font-size:16px;background:#fff;margin-bottom:12px"><option value="0">Tous les niveaux</option>${[1, 2, 3, 4, 5].map(t => `<option value="${t}" ${industryTier === t ? 'selected' : ''}>Niveau ${t}</option>`).join('')}</select>
    <p class="hint">${filtered.length} recette(s) affichée(s)</p>
    ${visible.map(recipeCard).join('')}
    ${filtered.length > industryLimit ? `<button class="btn sec block" id="ind-more" style="margin-bottom:14px">Afficher plus (${Math.min(60, filtered.length - industryLimit)})</button>` : ''}
    <h2>Objets manufacturés en stock</h2>
    ${owned.length ? owned.map(recipe => `<div class="wtxt"><b>${recipe.emoji} ${esc(recipe.name)}</b><br><small>${industryFmtQty(state.products[recipe.id])} en stock · ${fmtEur(recipe.price)} pièce</small><div class="row" style="margin-top:8px"><button class="btn sec" style="flex:1" data-sell="${recipe.id}">Vendre 1</button><button class="btn" style="flex:1" data-sell-all="${recipe.id}">Tout vendre</button></div></div>`).join('') : '<p class="hint">Aucun objet manufacturé en stock.</p>'}
  </main>`;
  app.querySelectorAll('[data-build]').forEach(button => button.onclick = () => buildIndustry(button.dataset.build));
  app.querySelectorAll('[data-craft]').forEach(button => button.onclick = () => craftIndustry(button.dataset.craft));
  app.querySelectorAll('[data-sell]').forEach(button => button.onclick = () => sellIndustryProduct(button.dataset.sell, false));
  app.querySelectorAll('[data-sell-all]').forEach(button => button.onclick = () => sellIndustryProduct(button.dataset.sellAll, true));
  const search = $('#ind-search');
  if (search) search.oninput = () => {
    industryQuery = search.value;
    industryLimit = 60;
    vIndustry().then(() => {
      const next = $('#ind-search');
      if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
    });
  };
  const tier = $('#ind-tier');
  if (tier) tier.onchange = () => { industryTier = +tier.value || 0; industryLimit = 60; vIndustry(); };
  const more = $('#ind-more');
  if (more) more.onclick = () => { industryLimit += 60; vIndustry(); };
}
function industryAddHomeTile() {
  if (location.hash && location.hash !== '#/' || $('#industry-tile')) return;
  const html = `<a id="industry-tile" class="tile" href="#/mine/industry" style="background:linear-gradient(145deg,#52677a,#263746)"><span class="te">🏭</span><b>Industrie</b><small>Exploitations et 300 recettes</small></a>`;
  const tiles = document.querySelector('.tiles');
  if (tiles) tiles.insertAdjacentHTML('beforeend', html);
  else {
    const main = $('main');
    if (main) main.insertAdjacentHTML('afterbegin', `<a id="industry-tile" class="btn block" href="#/mine/industry" style="margin-bottom:12px">🏭 Industrie · exploitations et fabrication</a>`);
  }
}
if (typeof MutationObserver !== 'undefined') {
  const industryRoot = $('#app');
  if (industryRoot) {
    const industryObserver = new MutationObserver(industryAddHomeTile);
    industryObserver.observe(industryRoot, { childList: true, subtree: true });
  }
}
window.addEventListener('hashchange', () => setTimeout(industryAddHomeTile, 0));
document.addEventListener('visibilitychange', () => industryTick());
window.addEventListener('pagehide', () => industryTick());
setInterval(industryTick, 60000);
window.INDUSTRY_READY = true;
industryTick();
