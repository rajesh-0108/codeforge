/**
 * store.js
 * Lightweight JSON-file data store — same pattern used in TriageIT.
 * Avoids native DB compilation issues, zero setup required.
 * Swap this out for MongoDB by replacing these four functions if you
 * want to satisfy the "database" requirement with Mongo instead.
 */

const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, '..', 'data', 'submissions.json');

function ensureDbFile() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify([], null, 2));
  }
}

function getAll() {
  ensureDbFile();
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  return JSON.parse(raw);
}

function getById(id) {
  return getAll().find((s) => s.id === id) || null;
}

function save(submission) {
  const all = getAll();
  all.unshift(submission); // newest first
  fs.writeFileSync(DB_FILE, JSON.stringify(all, null, 2));
  return submission;
}

function update(id, updates) {
  const all = getAll();
  const idx = all.findIndex((s) => s.id === id);
  if (idx === -1) return null;
  all[idx] = { ...all[idx], ...updates };
  fs.writeFileSync(DB_FILE, JSON.stringify(all, null, 2));
  return all[idx];
}

module.exports = { getAll, getById, save, update };
