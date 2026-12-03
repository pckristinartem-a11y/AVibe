const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = fs.existsSync('/data') ? '/data/avibe.db' : path.join(__dirname, 'avibe.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    login TEXT PRIMARY KEY,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    bio TEXT DEFAULT 'Привет! Я использую AVibe.',
    avatar TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL,
    sender TEXT NOT NULL,
    text TEXT DEFAULT '',
    media_url TEXT DEFAULT '',
    media_type TEXT DEFAULT '',
    edited INTEGER DEFAULT 0,
    reactions TEXT DEFAULT '{}',
    created_at INTEGER NOT NULL
  );
`);

module.exports = db;
