/**
 * EPI Gear Tracker — main.js
 * Composition root: reads config, builds adapters, injects into use cases & UI.
 */

import { config } from './config.js';
import { state } from './adapters/driving/ui/state.js';
import { makeAddProduct } from './application/use-cases/add-product.js';
import { makeAddEpiCheck } from './application/use-cases/add-epi-check.js';
import { makeListProducts } from './application/use-cases/list-products.js';
import { makeGetProduct } from './application/use-cases/get-product.js';
import { makeImportProducts } from './application/use-cases/import-products.js';
import { makeExportProducts, exportFilename } from './application/use-cases/export-products.js';
import { makeInMemoryProductRepository } from './adapters/driven/storage/in-memory-product-repository.js';
import { makeIndexedDbProductRepository } from './adapters/driven/storage/indexeddb-product-repository.js';
import { makeHttpProductRepository } from './adapters/driven/storage/http-product-repository.js';
import { makeSystemClock } from './adapters/driven/system-clock.js';
import { makeCryptoIdGenerator } from './adapters/driven/crypto-id-generator.js';
import { formatLifetime } from './domain/lifetime.js';
import { yearOf, formatDate } from './domain/dates.js';
import { computeEpiStatus } from './domain/epi-status.js';

// ─── Adapter selection from config ─────────────────────────────────────────────
let repo;
if (config.storage === 'indexeddb') {
  repo = makeIndexedDbProductRepository();
} else if (config.storage === 'http') {
  if (config.apiBaseUrl === undefined || config.apiBaseUrl === null) {
    const err = new Error("storage 'http' requiert 'apiBaseUrl' dans config.js ('https://mon-serveur' ou '' pour la même origine).");
    err.name = 'ConfigError';
    throw err;
  }
  repo = makeHttpProductRepository({ baseUrl: config.apiBaseUrl });
} else if (config.storage === 'memory') {
  repo = makeInMemoryProductRepository();
} else {
  const err = new Error('Valeur de stockage inconnue : ' + config.storage);
  err.name = 'ConfigError';
  throw err;
}

const clock = makeSystemClock();
const idGenerator = makeCryptoIdGenerator();

const addProductUseCase   = makeAddProduct({ repo, clock, idGenerator });
const addEpiCheckUseCase  = makeAddEpiCheck({ repo, clock });
const listProductsUseCase = makeListProducts({ repo });
const getProductUseCase   = makeGetProduct({ repo });
const importProductsUseCase = makeImportProducts({ repo, clock, idGenerator });
const exportProductsUseCase = makeExportProducts({ repo });

// ─── DOM refs ────────────────────────────────────────────────────────────────
// Header
const saveStatusEl     = document.getElementById('saveStatus');

// List view
const viewList         = document.getElementById('view-list');
const importFileInput  = document.getElementById('importFileInput');
const btnImportJSON    = document.getElementById('btnImportJSON');
const btnExportJSON    = document.getElementById('btnExportJSON');
const searchInput      = document.getElementById('searchInput');
const table            = document.getElementById('productTable');
const tbody            = document.getElementById('tableBody');
const placeholder      = document.getElementById('placeholder');
const emptyState       = document.getElementById('emptyState');
const errorBox         = document.getElementById('errorBox');
const statsEl          = document.getElementById('stats');
const statsText        = document.getElementById('statsText');
const headers          = table.querySelectorAll('th[data-col]');

// New product modal
const btnNewProduct          = document.getElementById('btnNewProduct');
const modalNewProduct        = document.getElementById('modalNewProduct');
const formNewProduct         = document.getElementById('formNewProduct');
const btnCloseNewProduct     = document.getElementById('btnCloseNewProduct');
const btnCancelNewProduct    = document.getElementById('btnCancelNewProduct');
const newProductName         = document.getElementById('newProductName');
const newProductManufacturer = document.getElementById('newProductManufacturer');
const newProductType         = document.getElementById('newProductType');
const newProductDescription  = document.getElementById('newProductDescription');
const newProductBuyingDate   = document.getElementById('newProductBuyingDate');
const newProductLifetime     = document.getElementById('newProductLifetime');
const newProductNameError    = document.getElementById('newProductNameError');
const newProductManufacturerError = document.getElementById('newProductManufacturerError');
const newProductTypeError    = document.getElementById('newProductTypeError');
const newProductBuyingDateError = document.getElementById('newProductBuyingDateError');
const newProductLifetimeError   = document.getElementById('newProductLifetimeError');

// Detail view
const viewDetail       = document.getElementById('view-detail');
const btnBack          = document.getElementById('btnBack');
const detailProductName = document.getElementById('detailProductName');
const detailProductMeta = document.getElementById('detailProductMeta');
const detailManufacturer = document.getElementById('detailManufacturer');
const detailEpiStatus  = document.getElementById('detailEpiStatus');
const detailDescription = document.getElementById('detailDescription');
const detailBuyingDate = document.getElementById('detailBuyingDate');
const detailLifetime   = document.getElementById('detailLifetime');
const detailExpiryDate = document.getElementById('detailExpiryDate');
const checksBody       = document.getElementById('checksBody');
const checksTable      = document.getElementById('checksTable');
const checksEmpty      = document.getElementById('checksEmpty');
const btnAddCheck      = document.getElementById('btnAddCheck');

// Modal
const modal            = document.getElementById('modalAddCheck');
const formAddCheck     = document.getElementById('formAddCheck');
const btnCloseModal    = document.getElementById('btnCloseModal');
const btnCancelCheck   = document.getElementById('btnCancelCheck');
const checkDate        = document.getElementById('checkDate');
const checkInspector   = document.getElementById('checkInspector');
const checkResult      = document.getElementById('checkResult');
const checkNotes       = document.getElementById('checkNotes');
const checkDateError   = document.getElementById('checkDateError');
const checkInspectorError = document.getElementById('checkInspectorError');

// ─── Startup: load data from repository ──────────────────────────────────────
async function init() {
  try {
    await renderTable();
    searchInput.disabled = false;
    btnNewProduct.disabled = false;
  } catch (err) {
    showError('Impossible de charger les données : ' + err.message);
  }
}

init();

// ─── Import / Export ─────────────────────────────────────────────────────────
btnImportJSON.addEventListener('click', function () {
  importFileInput.value = '';
  importFileInput.click();
});

importFileInput.addEventListener('change', async function (e) {
  const file = e.target.files[0];
  if (!file) return;
  const text = await file.text();
  try {
    const raw = JSON.parse(text);
    const { products, stats } = await importProductsUseCase(raw);
    const msg = stats.idsGenerated > 0 || stats.lifetimesNormalized > 0
      ? stats.idsGenerated + ' id(s) généré(s), ' + stats.lifetimesNormalized + ' durée(s) de vie normalisée(s). '
      : '';
    const confirmMsg = 'Importer ' + products.length + ' produit' + (products.length !== 1 ? 's' : '') + ' ?\n' + msg + 'Les données existantes seront remplacées.';
    if (!confirm(confirmMsg)) return;
    await repo.replaceAll(products);
    await renderTable();
    setSaveStatus('saved');
    showError('Importé : ' + products.length + ' produit' + (products.length !== 1 ? 's' : '') + ' chargé.');
  } catch (err) {
    setSaveStatus('unsaved');
    showError('Impossible d\'importer : ' + err.message);
  }
  importFileInput.value = '';
});

btnExportJSON.addEventListener('click', async function () {
  try {
    const products = await exportProductsUseCase();
    const json = JSON.stringify(products, null, 2);
    triggerDownload(json, exportFilename());
    setSaveStatus('saved');
  } catch (err) {
    setSaveStatus('unsaved');
    showError('Impossible d\'exporter : ' + err.message);
  }
});

// ─── Saving (IndexedDB persists automatically; status only) ──────────────────
function setSaveStatus(stateName) {
  if (!saveStatusEl) return;
  saveStatusEl.hidden = false;
  saveStatusEl.className = 'save-status ' + stateName;
  if (stateName === 'saved')   { saveStatusEl.textContent = '✓ Enregistré'; }
  if (stateName === 'saving')  { saveStatusEl.textContent = '⏳ Enregistrement…'; }
  if (stateName === 'unsaved') { saveStatusEl.textContent = '⚠ Modifications non enregistrées'; }
}

function triggerDownload(content, filename) {
  const blob = new Blob([content], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ─── Search ───────────────────────────────────────────────────────────────────
searchInput.addEventListener('input', function () {
  state.searchTerm = this.value.trim().toLowerCase();
  renderTable();
});

// ─── Column sorting ───────────────────────────────────────────────────────────
headers.forEach(function (th) {
  th.addEventListener('click', function () {
    const col = th.dataset.col;
    if (state.sortCol === col) {
      state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      state.sortCol = col;
      state.sortDir = 'asc';
    }
    updateSortHeaders();
    renderTable();
  });
});

// ─── View navigation ──────────────────────────────────────────────────────────
function showListView() {
  state.selectedId = null;
  viewList.hidden   = false;
  viewDetail.hidden = true;
}

async function showDetailView(id) {
  state.selectedId = id;
  viewList.hidden   = true;
  viewDetail.hidden = false;
  const p = await getProductUseCase(id);
  if (p) renderDetailView(enrichForDisplay(p));
}

btnBack.addEventListener('click', showListView);

// ─── Product row click ────────────────────────────────────────────────────────
tbody.addEventListener('click', async function (e) {
  const tr = e.target.closest('tr');
  if (!tr) return;
  const id = tr.dataset.id;
  if (id) await showDetailView(id);
});

// ─── Render helpers (display formatting from domain) ──────────────────────────
function enrichForDisplay(product) {
  const lifetimeDays = typeof product.lifetimeYears === 'number'
    ? (product.lifetimeYears === 0 ? null : Math.round(product.lifetimeYears * 365))
    : null;
  const expiryDate = product.expiryDate ? new Date(product.expiryDate + 'T00:00:00Z') : null;
  const expiryStr = formatDate(expiryDate);
  let expiryStat = 'na';
  if (expiryDate) {
    const diff = expiryDate.getTime() - Date.now();
    expiryStat = diff < 0 ? 'expired' : diff <= 30 * 86400000 ? 'soon' : 'ok';
  }
  const epiStatus = computeEpiStatus(product.epiChecks || [], clock);
  return {
    id: product.id,
    productName: product.productName || '',
    manufacturer: product.manufacturer || '',
    productType: product.productType || '',
    description: product.description || '',
    buyingDate: product.buyingDate || '',
    lifetime: formatLifetime(product.lifetimeYears),
    lifetimeDays: lifetimeDays,
    expiryDate: expiryStr,
    expiryStatus: expiryStat,
    epiChecks: product.epiChecks || [],
    epiStatus: epiStatus,
  };
}

function epiStatusLabel(status) {
  const year = clock.now().getFullYear();
  if (status === 'done')    return '✓ Contrôlé en ' + year;
  if (status === 'missing') return '⚠ Contrôle requis';
  return '— Aucun contrôle';
}

// ─── Render list table ────────────────────────────────────────────────────────
async function renderTable() {
  let products;
  try {
    products = await repo.list();
  } catch (err) {
    setSaveStatus('unsaved');
    showError('Impossible de charger les données : ' + err.message);
    return;
  }
  const enriched = products.map(enrichForDisplay);

  const filtered = filterProducts(enriched);
  const sorted   = sortProducts(filtered);

  statsEl.hidden = false;
  const total = enriched.length;
  const shown = sorted.length;
  statsText.textContent = state.searchTerm
    ? shown + ' sur ' + total + ' produit' + (total !== 1 ? 's' : '') + ' affiché' + (shown !== 1 ? 's' : '')
    : total + ' produit' + (total !== 1 ? 's' : '');

  if (sorted.length === 0 && total > 0) {
    table.hidden     = true;
    placeholder.hidden = true;
    emptyState.hidden  = false;
    return;
  }

  emptyState.hidden  = true;
  placeholder.hidden = true;
  table.hidden       = false;

  tbody.textContent = '';
  const fragment = document.createDocumentFragment();

  sorted.forEach(function (p) {
    const tr = document.createElement('tr');
    tr.className    = 'row-clickable';
    tr.dataset.id   = p.id;
    tr.title        = 'Cliquer pour voir les contrôles EPI';

    appendTd(tr, p.manufacturer);
    appendTd(tr, p.productName);
    appendTd(tr, p.productType);
    const descTd = appendTd(tr, p.description);
    descTd.className = 'col-description';
    appendTd(tr, p.buyingDate || '—');
    appendTd(tr, p.lifetime   || '—');

    const expiryTd = document.createElement('td');
    if (p.expiryDate) {
      const badge = document.createElement('span');
      badge.className   = 'expiry-badge expiry-' + p.expiryStatus;
      badge.textContent = yearOf(p.expiryDate);
      expiryTd.appendChild(badge);
    } else {
      const na = document.createElement('span');
      na.className   = 'expiry-na';
      na.textContent = 'N/A';
      expiryTd.appendChild(na);
    }
    tr.appendChild(expiryTd);

    const epiTd  = document.createElement('td');
    const epiBadge = document.createElement('span');
    epiBadge.className   = 'epi-status-badge epi-status-' + p.epiStatus;
    epiBadge.textContent = epiStatusLabel(p.epiStatus);
    epiTd.appendChild(epiBadge);
    tr.appendChild(epiTd);

    fragment.appendChild(tr);
  });

  tbody.appendChild(fragment);
}

function filterProducts(products) {
  if (!state.searchTerm) return products;
  return products.filter(function (p) {
    return (
      p.productName.toLowerCase().includes(state.searchTerm) ||
      p.manufacturer.toLowerCase().includes(state.searchTerm) ||
      p.productType.toLowerCase().includes(state.searchTerm) ||
      p.description.toLowerCase().includes(state.searchTerm) ||
      p.buyingDate.toLowerCase().includes(state.searchTerm) ||
      p.lifetime.toLowerCase().includes(state.searchTerm) ||
      (p.expiryDate && p.expiryDate.toLowerCase().includes(state.searchTerm))
    );
  });
}

function sortProducts(products) {
  if (!state.sortCol) return products;
  return products.slice().sort(function (a, b) {
    if (state.sortCol === 'buyingDate' || state.sortCol === 'expiryDate') {
      const va = a[state.sortCol] ? new Date(a[state.sortCol]).getTime() : 0;
      const vb = b[state.sortCol] ? new Date(b[state.sortCol]).getTime() : 0;
      return state.sortDir === 'asc' ? va - vb : vb - va;
    }
    if (state.sortCol === 'lifetime') {
      const va = a.lifetimeDays !== null ? a.lifetimeDays : -Infinity;
      const vb = b.lifetimeDays !== null ? b.lifetimeDays : -Infinity;
      return state.sortDir === 'asc' ? va - vb : vb - va;
    }
    const va = (a[state.sortCol] || '').toLowerCase();
    const vb = (b[state.sortCol] || '').toLowerCase();
    if (va < vb) return state.sortDir === 'asc' ? -1 : 1;
    if (va > vb) return state.sortDir === 'asc' ?  1 : -1;
    return 0;
  });
}

function appendTd(tr, text) {
  const td = document.createElement('td');
  td.textContent = text;
  tr.appendChild(td);
  return td;
}

// ─── Render detail view ───────────────────────────────────────────────────────
function renderDetailView(p) {
  if (!p) return;

  detailProductName.textContent = p.productName || '(sans nom)';
  detailProductMeta.textContent = p.productType || '';
  detailManufacturer.textContent = p.manufacturer || '';
  detailDescription.textContent = p.description || '';
  detailBuyingDate.textContent  = p.buyingDate  || '—';
  detailLifetime.textContent    = p.lifetime    || '—';

  if (p.expiryDate) {
    const badge = document.createElement('span');
    badge.className   = 'expiry-badge expiry-' + p.expiryStatus;
    badge.textContent = yearOf(p.expiryDate);
    detailExpiryDate.textContent = '';
    detailExpiryDate.appendChild(badge);
  } else {
    detailExpiryDate.textContent = '—';
  }

  detailEpiStatus.className   = 'epi-year-badge ' + p.epiStatus;
  detailEpiStatus.textContent = epiStatusLabel(p.epiStatus);

  renderChecksTable(p);
}

function renderChecksTable(p) {
  checksBody.textContent = '';

  const checks = p.epiChecks || [];

  if (checks.length === 0) {
    checksTable.hidden = true;
    checksEmpty.hidden = false;
    return;
  }

  checksTable.hidden = false;
  checksEmpty.hidden = true;

  const sorted = checks.slice().sort(function (a, b) {
    return (b.date || '').localeCompare(a.date || '');
  });

  const fragment = document.createDocumentFragment();
  sorted.forEach(function (c) {
    const tr = document.createElement('tr');

    appendTd(tr, c.date       || '—');
    appendTd(tr, c.inspector  || '—');

    const resultTd = document.createElement('td');
    const badge    = document.createElement('span');
    badge.className   = 'check-result-badge check-' + (c.result === 'fail' ? 'fail' : 'pass');
    badge.textContent = c.result === 'fail' ? '✗ Non conforme' : '✓ Conforme';
    resultTd.appendChild(badge);
    tr.appendChild(resultTd);

    const notesTd = appendTd(tr, c.notes || '—');
    notesTd.className = 'col-notes';

    fragment.appendChild(tr);
  });

  checksBody.appendChild(fragment);
}

// ─── New product modal ────────────────────────────────────────────────────────
btnNewProduct.addEventListener('click', function () {
  formNewProduct.reset();
  clearNewProductErrors();
  newProductBuyingDate.value = formatDate(new Date(Date.now()));
  modalNewProduct.showModal();
});

btnCloseNewProduct.addEventListener('click',  closeNewProductModal);
btnCancelNewProduct.addEventListener('click', closeNewProductModal);

modalNewProduct.addEventListener('click', function (e) {
  if (e.target === modalNewProduct) closeNewProductModal();
});

modalNewProduct.addEventListener('cancel', clearNewProductErrors);

function closeNewProductModal() {
  clearNewProductErrors();
  modalNewProduct.close();
}

formNewProduct.addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!validateNewProductForm()) return;

  const input = {
    productName:  newProductName.value.trim(),
    manufacturer: newProductManufacturer.value.trim(),
    productType:  newProductType.value.trim(),
    description:  newProductDescription.value.trim(),
    buyingDate:   newProductBuyingDate.value,
    lifetimeYears: parseInt(newProductLifetime.value, 10),
  };

  let result;
  try {
    result = await addProductUseCase(input);
  } catch (err) {
    setSaveStatus('unsaved');
    showError('Impossible d\'enregistrer le produit : ' + err.message);
    return;
  }
  if (result.error) {
    showError(result.error);
    return;
  }

  closeNewProductModal();
  await renderTable();
  setSaveStatus('saved');
});

function validateNewProductForm() {
  let valid = true;

  if (!newProductName.value.trim()) {
    newProductNameError.hidden = false;
    newProductName.classList.add('invalid');
    valid = false;
  } else {
    newProductNameError.hidden = true;
    newProductName.classList.remove('invalid');
  }

  if (!newProductManufacturer.value.trim()) {
    newProductManufacturerError.hidden = false;
    newProductManufacturer.classList.add('invalid');
    valid = false;
  } else {
    newProductManufacturerError.hidden = true;
    newProductManufacturer.classList.remove('invalid');
  }

  if (!newProductType.value.trim()) {
    newProductTypeError.hidden = false;
    newProductType.classList.add('invalid');
    valid = false;
  } else {
    newProductTypeError.hidden = true;
    newProductType.classList.remove('invalid');
  }

  if (!newProductBuyingDate.value) {
    newProductBuyingDateError.hidden = false;
    newProductBuyingDate.classList.add('invalid');
    valid = false;
  } else {
    newProductBuyingDateError.hidden = true;
    newProductBuyingDate.classList.remove('invalid');
  }

  if (newProductLifetime.value === '' || parseInt(newProductLifetime.value, 10) < 0) {
    newProductLifetimeError.hidden = false;
    newProductLifetime.classList.add('invalid');
    valid = false;
  } else {
    newProductLifetimeError.hidden = true;
    newProductLifetime.classList.remove('invalid');
  }

  return valid;
}

function clearNewProductErrors() {
  [newProductName, newProductManufacturer, newProductType, newProductBuyingDate, newProductLifetime].forEach(function (el) {
    el.classList.remove('invalid');
  });
  [newProductNameError, newProductManufacturerError, newProductTypeError, newProductBuyingDateError, newProductLifetimeError].forEach(function (el) {
    el.hidden = true;
  });
}

// ─── Add EPI check modal ──────────────────────────────────────────────────────
btnAddCheck.addEventListener('click', function () {
  const today = formatDate(new Date(Date.now()));
  checkDate.value      = today;
  checkInspector.value = '';
  checkResult.value    = 'pass';
  checkNotes.value     = '';
  clearFormErrors();
  modal.showModal();
});

btnCloseModal.addEventListener('click',  closeModal);
btnCancelCheck.addEventListener('click', closeModal);

modal.addEventListener('click', function (e) {
  if (e.target === modal) closeModal();
});

modal.addEventListener('cancel', clearFormErrors);

function closeModal() {
  clearFormErrors();
  modal.close();
}

// ─── Form submit ──────────────────────────────────────────────────────────────
formAddCheck.addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!validateCheckForm()) return;

  const newCheck = {
    date:      checkDate.value,
    inspector: checkInspector.value.trim(),
    result:    checkResult.value,
    notes:     checkNotes.value.trim(),
  };

  let result;
  try {
    result = await addEpiCheckUseCase(state.selectedId, newCheck);
  } catch (err) {
    setSaveStatus('unsaved');
    showError('Impossible d\'enregistrer le contrôle : ' + err.message);
    return;
  }
  if (result.error) {
    showError(result.error);
    return;
  }

  closeModal();
  const p = await getProductUseCase(state.selectedId);
  if (p) renderDetailView(enrichForDisplay(p));
  setSaveStatus('saved');
});

function validateCheckForm() {
  let valid = true;

  if (!checkDate.value) {
    checkDateError.hidden = false;
    checkDate.classList.add('invalid');
    valid = false;
  } else {
    checkDateError.hidden = true;
    checkDate.classList.remove('invalid');
  }

  if (!checkInspector.value.trim()) {
    checkInspectorError.hidden = false;
    checkInspector.classList.add('invalid');
    valid = false;
  } else {
    checkInspectorError.hidden = true;
    checkInspector.classList.remove('invalid');
  }

  return valid;
}

function clearFormErrors() {
  checkDateError.hidden      = true;
  checkInspectorError.hidden = true;
  checkDate.classList.remove('invalid');
  checkInspector.classList.remove('invalid');
}

// ─── Sort header utilities ────────────────────────────────────────────────────
function resetSortHeaders() {
  headers.forEach(function (th) { th.classList.remove('sort-asc', 'sort-desc'); });
}

function updateSortHeaders() {
  headers.forEach(function (th) {
    th.classList.remove('sort-asc', 'sort-desc');
    if (th.dataset.col === state.sortCol) {
      th.classList.add(state.sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
    }
  });
}

// ─── Error / visibility helpers ──────────────────────────────────────────────
function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

function hideError() {
  errorBox.hidden = true;
  errorBox.textContent = '';
}

function hideTable() {
  table.hidden       = true;
  statsEl.hidden     = true;
  emptyState.hidden  = true;
  placeholder.hidden = false;
  tbody.textContent  = '';
}
