'use strict';

// The ledger model is shared by the browser and the dependency-free Node tests.
const Ledger = (() => {
  const key = 'quick-ledger:v1:' + (typeof location === 'undefined' ? '/' : location.pathname.replace(/index\.html$/, ''));
  const numericFormat = new Intl.NumberFormat('en-US');
  const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });

  function parse(input) {
    const entry = input.trim().match(/^([+-]?)(\d+)(?:\.(\d{1,2}))?(?:\s+([\s\S]+))?$/u);
    if (!entry) throw new Error('Enter a dollar amount with up to two decimal places, such as -5.99 Coffee.');
    const [, sign, dollars, fraction = '', description = ''] = entry;
    const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, '0'));
    if (!Number.isSafeInteger(cents) || cents === 0) throw new Error('Enter a nonzero amount within the supported range.');
    return { cents: sign === '+' ? cents : -cents, description: description.trim() };
  }

  function decimal(cents, grouping = false) {
    const amount = BigInt(cents);
    const absolute = amount < 0n ? -amount : amount;
    const dollars = absolute / 100n;
    return (grouping ? numericFormat.format(dollars) : String(dollars)) + '.' +
      String(absolute % 100n).padStart(2, '0');
  }

  function money(cents, showPlus = false) {
    return (cents < 0 ? '−' : cents > 0 && showPlus ? '+' : '') + '$' + decimal(cents, true);
  }

  function dateKeys(timestamp) {
    const date = new Date(timestamp);
    const year = String(date.getFullYear()).padStart(4, '0');
    const month = year + '-' + String(date.getMonth() + 1).padStart(2, '0');
    return { year, month, day: month + '-' + String(date.getDate()).padStart(2, '0') };
  }

  function totals(entries) {
    let income = 0n;
    let expenses = 0n;
    for (const { cents } of entries) {
      if (cents > 0) income += BigInt(cents);
      else expenses -= BigInt(cents);
    }
    return { income, expenses, net: income - expenses };
  }

  function select(entries, { period = '', type = 'all', query = '' } = {}) {
    const search = query.trim().normalize('NFC').toLowerCase();
    return entries.filter(({ timestamp, cents, description }) => {
      const { year, month } = dateKeys(timestamp);
      return (!period || period === year || period === month) &&
        (type === 'all' || (type === 'income' ? cents > 0 : cents < 0)) &&
        description.normalize('NFC').toLowerCase().includes(search);
    });
  }

  function newest(entries) {
    return entries.slice().sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  }

  function decode(json) {
    const data = JSON.parse(json);
    if (data?.version !== 1 || !Array.isArray(data.transactions)) throw new Error('Choose a valid Quick Ledger JSON backup.');
    const ids = new Set();
    return data.transactions.map((entry) => {
      if (!entry || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id) ||
          !Number.isSafeInteger(entry.cents) || entry.cents === 0 || typeof entry.description !== 'string' ||
          typeof entry.timestamp !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(entry.timestamp) ||
          !Number.isFinite(Date.parse(entry.timestamp)) || new Date(entry.timestamp).toISOString() !== entry.timestamp) {
        throw new Error('The backup contains an invalid or duplicate transaction.');
      }
      ids.add(entry.id);
      const { id, cents, description, timestamp } = entry;
      return { id, cents, description, timestamp };
    });
  }

  function encode(transactions) {
    return JSON.stringify({ version: 1, transactions }, null, 2);
  }

  function store(storage) {
    function read() {
      const saved = storage.getItem(key);
      return saved === null ? [] : decode(saved);
    }
    function replace(entries) {
      storage.setItem(key, encode(entries));
      return entries;
    }
    return { read, write: (change) => replace(change(read())), replace };
  }

  function change(entries, action, entry) {
    const existing = entries.find(({ id }) => id === entry.id);
    if (action === 'add') {
      if (existing) throw new Error('This transaction already exists.');
      return [entry, ...entries];
    }
    if (!existing) throw new Error('This transaction is no longer in the ledger.');
    if (action === 'delete') return entries.filter(({ id }) => id !== entry.id);
    if (action === 'edit') return entries.map((item) => item.id === entry.id ?
      { ...item, cents: entry.cents, description: entry.description } : item);
    throw new Error('Unknown ledger action.');
  }

  function csv(entries) {
    const quote = (value) => '"' + value.replaceAll('"', '""') + '"';
    const rows = newest(entries).map(({ timestamp, cents, description }) => {
      // Keep descriptions as text when the CSV is opened in a spreadsheet.
      const safe = /^(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/u.test(description) ? "'" + description : description;
      return [timestamp, cents < 0 ? 'expense' : 'income', (cents < 0 ? '-' : '') + decimal(cents), quote(safe)].join(',');
    });
    return ['timestamp,type,amount_usd,description', ...rows].join('\r\n') + '\r\n';
  }

  function monthLabel(key) {
    const [year, month] = key.split('-').map(Number);
    const date = new Date(0);
    date.setFullYear(year, month - 1, 15);
    return monthFormat.format(date);
  }

  return { parse, money, decimal, dateKeys, totals, select, newest, decode, encode, store, change, csv, monthLabel, key };
})();
if (typeof module !== 'undefined') module.exports = Ledger;
