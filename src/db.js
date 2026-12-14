// 資料庫連線與資料表建立
// 使用 Node.js 內建的 SQLite（node:sqlite），不用另外安裝套件
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';

mkdirSync('data', { recursive: true });

const db = new DatabaseSync('data/animals.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS animals (
    animal_id        INTEGER PRIMARY KEY,
    kind             TEXT,
    variety          TEXT,
    sex              TEXT,
    bodytype         TEXT,
    colour           TEXT,
    age              TEXT,
    sterilization    TEXT,
    foundplace       TEXT,
    album_file       TEXT,
    shelter_name     TEXT,
    shelter_address  TEXT,
    shelter_tel      TEXT,
    opendate         TEXT,
    updated_at       TEXT
  )
`);

export default db;
