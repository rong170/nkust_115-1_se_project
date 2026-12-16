// 更新動物資料：從農業部「動物認領養」開放資料下載，存進自己的資料庫
// 資料來源：https://data.gov.tw/dataset/85903（政府資料開放授權條款第 1 版）
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import db from './db.js';

const API_URL =
  'https://data.moa.gov.tw/Service/OpenData/TransService.aspx?UnitId=QcbUEzN6E6DL';

// 收容所：沒有就新增，已經有就更新，shelter_id 不會變
// 縣市：資料沒有縣市名稱欄位，地址的前 3 個字就是縣市（例如「臺北市」）
const saveShelter = db.prepare(`
  INSERT INTO shelters (name, county, address, tel)
  VALUES (:name, substr(:address, 1, 3), :address, :tel)
  ON CONFLICT (name) DO UPDATE SET
    county = excluded.county, address = excluded.address, tel = excluded.tel
  RETURNING shelter_id
`);

const insertAnimal = db.prepare(`
  INSERT INTO animals (
    animal_id, shelter_id, subid, kind, variety, sex, bodytype, colour, age,
    sterilization, foundplace, album_file, opendate, remark, updated_at,
    created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const trim = (v) => (typeof v === 'string' ? v.trim() : v);

// 修正來源打錯年份的開放認養日期，日期格式都是 2026-01-01。
// 開放日期早於建檔日期不一定是錯的（可能是補登或轉所），所以只修能確定的兩種：
export function fixOpenDate(opendate, createdAt) {
  if (!opendate || !createdAt || opendate >= createdAt || opendate < '1901') {
    return opendate;
  }
  // 1. 月、日和建檔日期一樣，只有年份不同
  if (opendate.slice(4) === createdAt.slice(4)) return createdAt;

  // 2. 民國年打成西元年，例如 112 年（2023）打成 2012 年，剛好差 11 年
  const fixed = `${Number(opendate.slice(0, 4)) + 11}${opendate.slice(4)}`;
  const days = Math.abs(Date.parse(fixed) - Date.parse(createdAt)) / 86_400_000;
  return days <= 3 ? fixed : opendate;
}

async function downloadAnimals() {
  // 超過 2 分鐘沒下載完就放棄，避免一直卡住
  const res = await fetch(API_URL, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`下載失敗：HTTP ${res.status}`);
  const animals = await res.json();
  // 來源出問題時可能給空的資料，這時保留原本的資料，不要清空
  if (!Array.isArray(animals) || animals.length === 0) {
    throw new Error('下載的資料是空的');
  }
  return animals;
}

const addLog = db.prepare(
  'INSERT INTO update_logs (finished_at, animal_count) VALUES (?, ?)'
);

// finishedAt：這批資料是什麼時候下載的
export function saveAnimals(animals, finishedAt = Date.now()) {
  // 同一間收容所在不同動物身上的地址、電話可能不一樣（舊資料沒有更新），
  // 所以由舊到新處理，最後留下的就是最新那隻動物的資料
  const sorted = animals.toSorted((a, b) => a.animal_id - b.animal_id);

  // API 只會給「還在收容所」的動物，所以先清空再重新寫入
  // 中途出錯就 ROLLBACK，回到更新前的資料
  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM animals');
    for (const a of sorted) {
      const { shelter_id } = saveShelter.get({
        name: trim(a.shelter_name),
        address: trim(a.shelter_address),
        tel: trim(a.shelter_tel),
      });
      // 日期格式統一成 2026-01-01，才能比較先後
      const createdAt = trim(a.animal_createtime)?.replaceAll('/', '-');
      insertAnimal.run(
        a.animal_id,
        shelter_id,
        trim(a.animal_subid),
        trim(a.animal_kind),
        trim(a.animal_Variety),
        trim(a.animal_sex),
        trim(a.animal_bodytype),
        trim(a.animal_colour),
        trim(a.animal_age),
        trim(a.animal_sterilization),
        trim(a.animal_foundplace),
        trim(a.album_file),
        fixOpenDate(trim(a.animal_opendate), createdAt),
        trim(a.animal_remark),
        trim(a.animal_update),
        createdAt
      );
    }
    addLog.run(finishedAt, sorted.length);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// 下載並存進資料庫，回傳動物數量
export async function updateAnimals() {
  const animals = await downloadAnimals();
  saveAnimals(animals);
  return animals.length;
}

// 資料備份：部署的主機在國外，可能連不到農業部，所以把資料壓縮後附在專案裡
const BACKUP_PATH = new URL('../data/backup.json.gz', import.meta.url);

// 下載最新資料，存進資料庫並更新備份檔，回傳動物數量
export async function backupAnimals(path = BACKUP_PATH) {
  const animals = await downloadAnimals();
  const savedAt = Date.now();
  saveAnimals(animals, savedAt);
  writeFileSync(path, gzipSync(JSON.stringify({ savedAt, animals })));
  return animals.length;
}

// 把備份檔存進資料庫，更新時間沿用備份當時的時間，回傳動物數量
export function loadBackup(path = BACKUP_PATH) {
  const { savedAt, animals } = JSON.parse(gunzipSync(readFileSync(path)));
  saveAnimals(animals, savedAt);
  return animals.length;
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// 資料庫裡有沒有動物，第一次啟動、還沒抓完資料時是空的
export function hasAnimals() {
  return db.prepare('SELECT EXISTS (SELECT 1 FROM animals) AS found').get().found === 1;
}

// 目前的資料是什麼時候下載的（毫秒），沒有資料時是 null
export function lastUpdated() {
  const log = db.prepare('SELECT finished_at FROM update_logs ORDER BY log_id DESC LIMIT 1').get();
  return log?.finished_at ?? null;
}

// 距離上次成功更新超過 24 小時（或從來沒更新過）就需要更新
export function needsUpdate(now = Date.now()) {
  const last = lastUpdated();
  return last === null || now - last >= 24 * HOUR;
}

async function updateIfNeeded() {
  if (!needsUpdate()) return;
  console.log('自動更新：正在下載資料...');
  try {
    console.log(`自動更新：完成，共 ${await updateAnimals()} 筆`);
  } catch (err) {
    // 連線失敗時 message 只有「fetch failed」，真正的原因在 cause
    console.error('自動更新：失敗，保留原本的資料，稍後再試。', err.message, err.cause ?? '');
    // 有舊資料可以看就等下次每小時的檢查；完全沒資料時，1 分鐘後就再試
    if (!hasAnimals()) setTimeout(updateIfNeeded, MINUTE);
  }
}

// 啟動時檢查一次，之後每小時檢查一次，所以電腦沒開機錯過的也會補上
export function startAutoUpdate() {
  // 資料庫是空的就先用備份，網站馬上有資料可以看，再嘗試下載最新的
  if (!hasAnimals()) {
    try {
      console.log(`使用資料備份，共 ${loadBackup()} 筆`);
    } catch (err) {
      console.error('沒有可用的資料備份。', err.message);
    }
  }
  updateIfNeeded();
  setInterval(updateIfNeeded, HOUR);
}
