// 更新動物資料：從農業部「動物認領養」開放資料下載，存進自己的資料庫
// 資料來源：https://data.gov.tw/dataset/85903（政府資料開放授權條款第 1 版）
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

export function saveAnimals(animals) {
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
        trim(a.animal_opendate),
        trim(a.animal_remark),
        trim(a.animal_update),
        // 日期格式統一成 2026-01-01，才能比較先後
        trim(a.animal_createtime)?.replaceAll('/', '-')
      );
    }
    addLog.run(Date.now(), sorted.length);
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

const HOUR = 60 * 60 * 1000;

// 距離上次成功更新超過 24 小時（或從來沒更新過）就需要更新
export function needsUpdate(now = Date.now()) {
  const { last } = db.prepare('SELECT MAX(finished_at) AS last FROM update_logs').get();
  return last === null || now - last >= 24 * HOUR;
}

async function updateIfNeeded() {
  if (!needsUpdate()) return;
  console.log('自動更新：正在下載資料...');
  try {
    console.log(`自動更新：完成，共 ${await updateAnimals()} 筆`);
  } catch (err) {
    console.error('自動更新：失敗，保留原本的資料，1 小時後再試。', err.message);
  }
}

// 啟動時檢查一次，之後每小時檢查一次，所以電腦沒開機錯過的也會補上
export function startAutoUpdate() {
  updateIfNeeded();
  setInterval(updateIfNeeded, HOUR);
}
