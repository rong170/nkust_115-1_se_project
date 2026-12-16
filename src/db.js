// 資料庫連線與資料表建立
// 使用 Node.js 內建的 SQLite（node:sqlite），不用另外安裝套件
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';

mkdirSync('data', { recursive: true });

// 測試時用 DB_PATH 換成暫時的資料庫，才不會動到真正的資料
const db = new DatabaseSync(process.env.DB_PATH || 'data/animals.db');

// 舊版的 animals 表沒有 created_at 欄位，和現在的結構不同。
// 動物資料都能重新抓，所以刪掉舊表重建，並清掉更新紀錄，讓伺服器啟動時自動重抓
const oldColumns = db.prepare('PRAGMA table_info(animals)').all().map((c) => c.name);
if (oldColumns.length > 0 && !oldColumns.includes('created_at')) {
  db.exec('DROP TABLE animals; DROP TABLE IF EXISTS update_logs');
  console.log('資料表結構已更新，會重新抓一次資料');
}

// 收容所：每間只存一筆，動物用 shelter_id 對應過來
db.exec(`
  CREATE TABLE IF NOT EXISTS shelters (
    shelter_id  INTEGER PRIMARY KEY,
    name        TEXT NOT NULL UNIQUE,
    county      TEXT,
    address     TEXT,
    tel         TEXT
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS animals (
    animal_id      INTEGER PRIMARY KEY,
    shelter_id     INTEGER NOT NULL REFERENCES shelters (shelter_id),
    subid          TEXT,
    kind           TEXT,
    variety        TEXT,
    sex            TEXT,
    bodytype       TEXT,
    colour         TEXT,
    age            TEXT,
    sterilization  TEXT,
    foundplace     TEXT,
    album_file     TEXT,
    opendate       TEXT,
    remark         TEXT,
    updated_at     TEXT,
    created_at     TEXT
  )
`);

// 加快「找出某間收容所的動物」的查詢
db.exec('CREATE INDEX IF NOT EXISTS idx_animals_shelter ON animals (shelter_id)');

// 更新紀錄：每次成功更新資料就記一筆，用來判斷今天更新過了沒
db.exec(`
  CREATE TABLE IF NOT EXISTS update_logs (
    log_id        INTEGER PRIMARY KEY,
    finished_at   INTEGER NOT NULL,
    animal_count  INTEGER NOT NULL
  )
`);

export default db;
