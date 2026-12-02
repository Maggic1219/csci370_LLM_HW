'use strict';

const $ = (id) => document.getElementById(id);
const { parse, money, decimal, dateKeys, totals, select, newest, monthLabel } = Ledger;
const dateFormat = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const entry = $('entry');
const period = $('period');
const filterType = $('type');
const search = $('search');
const editDialog = $('edit-dialog');
const importDialog = $('import-dialog');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
let transactions = [];
let repository;
let undoAction;
let editingId;
let importEntries;
let calendarDay;

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function setError(input, output, message = '') {
  $(output).textContent = message;
  $(output).hidden = !message;
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

function notify(message, action) {
  undoAction = action;
  $('notice').hidden = false;
  $('message').textContent = message;
  $('undo').hidden = !action;
}

function dismiss() {
  undoAction = undefined;
  $('notice').hidden = true;
}

function persist(update, message, undo, replacement) {
  try {
    transactions = replacement ? repository.replace(replacement) : repository.write(update);
  } catch (error) {
    if (error instanceof DOMException || !repository) throw new Error('Could not save to browser storage. Check storage permissions or available space.');
    throw error;
  }
  render();
  notify(message, undo);
}

function renderPeriods(now) {
  const previous = period.value;
  const keys = transactions.map(({ timestamp }) => dateKeys(timestamp));
  keys.push(now);
  if (previous) keys.push({ year: previous.slice(0, 4), month: previous.includes('-') ? previous : null });
  const values = (field) => [...new Set(keys.map((key) => key[field]).filter(Boolean))].sort().reverse();
  const years = element('optgroup');
  years.label = 'By year';
  const months = element('optgroup');
  months.label = 'By month';
  for (const year of values('year')) years.append(new Option(year, year));
  for (const month of values('month')) months.append(new Option(monthLabel(month), month));
  period.replaceChildren(new Option('All dates', ''), months, years);
  if ([...period.options].some((option) => option.value === previous)) period.value = previous;
}

function renderStats(target, entries) {
  const { income, expenses, net } = totals(entries);
  const stats = [['Total Income', income, 'positive'], ['Total Expenses', expenses, 'negative'],
    ['Net Balance', net, net < 0n ? 'negative' : net > 0n ? 'positive' : '']];
  $(target).replaceChildren(...stats.map(([label, amount, className]) => {
    const item = $('stat-template').content.firstElementChild.cloneNode(true);
    item.querySelector('dt').textContent = label;
    const value = item.querySelector('dd');
    value.textContent = money(amount);
    value.className = className;
    return item;
  }));
}

function row(transaction) {
  const { id, cents, description, timestamp } = transaction;
  const label = description || (cents > 0 ? 'Income' : 'Expense');
  const item = element('li', undefined, 'transaction');
  const details = element('div');
  const time = element('time', timeFormat.format(new Date(timestamp)));
  time.dateTime = timestamp;
  details.append(element('strong', label), time);
  const amount = element('span', money(cents, true), 'amount ' + (cents > 0 ? 'positive' : 'negative'));
  const actions = element('div', undefined, 'row-actions');
  for (const action of ['Edit', 'Delete']) {
    const button = element('button', action);
    button.type = 'button';
    button.dataset.action = action;
    button.dataset.id = id;
    button.setAttribute('aria-label', action + ' transaction: ' + label);
    actions.append(button);
  }
  item.append(details, amount, actions);
  return item;
}

function renderHistory() {
  const visible = newest(select(transactions, { period: period.value, type: filterType.value, query: search.value }));
  const filtered = Boolean(period.value || filterType.value !== 'all' || search.value.trim());
  $('count').textContent = visible.length + (visible.length === 1 ? ' entry' : ' entries');
  const range = $('filtered');
  range.hidden = !filtered;
  if (filtered) {
    const { income, expenses, net } = totals(visible);
    range.replaceChildren(element('strong', 'Filtered totals'), element('span', 'Income ' + money(income)),
      element('span', 'Expenses ' + money(expenses)), element('span', 'Net ' + money(net)));
  }

  const history = $('history');
  if (!visible.length) {
    const empty = element('div', undefined, 'empty');
    const icon = element('span', '▤', 'empty-symbol');
    icon.setAttribute('aria-hidden', 'true');
    empty.append(icon, element('strong', filtered ? 'No matching transactions' : 'No transactions yet'),
      element('p', filtered ? 'Try another search or filter.' : 'Add your first transaction to start your ledger.'));
    history.replaceChildren(empty);
    return;
  }
  const groups = document.createDocumentFragment();
  const today = dateKeys(new Date()).day;
  let lastDay;
  let list;
  for (const transaction of visible) {
    const { day } = dateKeys(transaction.timestamp);
    if (day !== lastDay) {
      const group = element('section', undefined, 'group');
      const label = dateFormat.format(new Date(transaction.timestamp));
      list = element('ul');
      group.append(element('h3', day === today ? 'Today · ' + label : label), list);
      groups.append(group);
      lastDay = day;
    }
    list.append(row(transaction));
  }
  history.replaceChildren(groups);
}

function render() {
  const now = dateKeys(new Date());
  calendarDay = now.day;
  renderPeriods(now);
  renderHistory();
  $('month-label').textContent = monthLabel(now.month);
  $('year-label').textContent = now.year;
  renderStats('month-stats', select(transactions, { period: now.month }));
  renderStats('year-stats', select(transactions, { period: now.year }));
}

$('add-form').addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), (value) => value.toString(16).padStart(8, '0')).join('');
    const transaction = { ...parse(entry.value), id, timestamp: new Date().toISOString() };
    persist((items) => Ledger.change(items, 'add', transaction), 'Transaction added.',
      { update: (items) => Ledger.change(items, 'delete', transaction), message: 'Addition undone.' });
    entry.value = '';
    setError(entry, 'entry-error');
  } catch (error) {
    setError(entry, 'entry-error', error.message);
  }
  entry.focus({ preventScroll: true });
});
entry.addEventListener('input', () => setError(entry, 'entry-error'));
search.addEventListener('input', renderHistory);
period.addEventListener('change', renderHistory);
filterType.addEventListener('change', renderHistory);

$('history').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const transaction = transactions.find(({ id }) => id === button.dataset.id);
  if (!transaction) return;
  if (button.dataset.action === 'Delete') {
    let removed;
    try {
      persist((items) => {
        removed = items.find(({ id }) => id === transaction.id);
        return Ledger.change(items, 'delete', transaction);
      }, 'Transaction deleted.', { update: (items) => Ledger.change(items, 'add', removed), message: 'Transaction restored.' });
      $('undo').focus();
    } catch (error) {
      notify(error.message);
    }
    return;
  }
  editingId = transaction.id;
  const editEntry = $('edit-entry');
  editEntry.value = (transaction.cents > 0 ? '+' : '-') + decimal(transaction.cents) +
    (transaction.description ? ' ' + transaction.description : '');
  setError(editEntry, 'edit-error');
  editDialog.showModal();
});

$('edit-entry').addEventListener('input', () => setError($('edit-entry'), 'edit-error'));
$('cancel-edit').addEventListener('click', () => editDialog.close());
$('edit-form').addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    const update = { ...parse($('edit-entry').value), id: editingId };
    persist((items) => Ledger.change(items, 'edit', update), 'Transaction updated.');
    editDialog.close();
    const editButton = [...$('history').querySelectorAll('[data-action="Edit"]')].find((button) => button.dataset.id === editingId);
    (editButton || entry).focus({ preventScroll: true });
  } catch (error) {
    setError($('edit-entry'), 'edit-error', error.message);
  }
});
$('undo').addEventListener('click', () => {
  if (!undoAction) return;
  const { update, message } = undoAction;
  try {
    persist(update, message);
  } catch (error) {
    notify(error.message);
  }
  entry.focus({ preventScroll: true });
});
$('dismiss').addEventListener('click', () => {
  dismiss();
  entry.focus({ preventScroll: true });
});

function download(name, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = element('a');
  link.href = url;
  link.download = 'quick-ledger-' + dateKeys(new Date()).day + name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('data-menu').open = false;
  $('data-menu').querySelector('summary').focus();
}

$('csv').addEventListener('click', () => download('.csv', '\uFEFF' + Ledger.csv(transactions), 'text/csv;charset=utf-8'));
$('backup').addEventListener('click', () => download('.json', Ledger.encode(transactions), 'application/json'));
$('import').addEventListener('click', () => {
  $('data-menu').open = false;
  $('data-menu').querySelector('summary').focus();
  $('file').click();
});
$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  try {
    importEntries = Ledger.decode((await file.text()).replace(/^\uFEFF/, ''));
    $('import-detail').textContent = 'Replace your current ledger with this backup of ' + importEntries.length +
      (importEntries.length === 1 ? ' transaction?' : ' transactions?');
    importDialog.showModal();
  } catch (error) {
    notify(error instanceof SyntaxError ? 'This file does not contain valid JSON.' : error.message);
  }
});
$('cancel-import').addEventListener('click', () => importDialog.close());
$('import-form').addEventListener('submit', (event) => {
  event.preventDefault();
  importDialog.close();
  try {
    persist(null, 'Backup imported.', undefined, importEntries);
  } catch (error) {
    notify(error.message);
  }
});
document.addEventListener('click', (event) => {
  const menu = $('data-menu');
  if (!menu.contains(event.target)) menu.open = false;
});

const themeKey = Ledger.key + ':theme';
let chosenTheme;
try { chosenTheme = localStorage.getItem(themeKey); } catch { /* Theme still works for this visit. */ }
function applyTheme() {
  const dark = chosenTheme ? chosenTheme === 'dark' : systemTheme.matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  $('theme').setAttribute('aria-label', label);
  $('theme').title = label;
}
$('theme').addEventListener('click', () => {
  chosenTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(themeKey, chosenTheme); } catch { /* Keep the in-memory preference. */ }
  applyTheme();
});
systemTheme.addEventListener('change', applyTheme);

function load() {
  try {
    repository = Ledger.store(localStorage);
    transactions = repository.read();
  } catch {
    notify('Could not read saved data. Check browser storage or restore a backup after fixing storage.');
  }
  render();
}
window.addEventListener('storage', (event) => {
  if (event.key === Ledger.key || event.key === null) load();
  if (event.key === themeKey || event.key === null) {
    chosenTheme = event.key === null ? null : event.newValue;
    applyTheme();
  }
});
function checkDate() {
  if (calendarDay !== dateKeys(new Date()).day) render();
}
setInterval(checkDate, 15_000);
document.addEventListener('visibilitychange', checkDate);
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--footer-height', $('summary').offsetHeight + 'px');
}).observe($('summary'));
applyTheme();
load();
