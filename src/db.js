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
    updated_at       TEXT,
    subid            TEXT,
    remark           TEXT
  )
`);

// 舊的資料庫檔沒有後來新增的欄位，缺少的話自動補上
const columns = db.prepare('PRAGMA table_info(animals)').all().map((c) => c.name);
for (const column of ['subid', 'remark']) {
  if (!columns.includes(column)) {
    db.exec(`ALTER TABLE animals ADD COLUMN ${column} TEXT`);
  }
}

export default db;
