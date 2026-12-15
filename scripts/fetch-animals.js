// 從農業部「動物認領養」開放資料抓資料，存進自己的 SQLite 資料庫
// 資料來源：https://data.gov.tw/dataset/85903（政府資料開放授權條款第 1 版）
import db from '../src/db.js';

const API_URL =
  'https://data.moa.gov.tw/Service/OpenData/TransService.aspx?UnitId=QcbUEzN6E6DL';

console.log('正在下載資料...');
const res = await fetch(API_URL);
if (!res.ok) {
  console.error('下載失敗：HTTP', res.status);
  process.exit(1);
}
const animals = await res.json();
console.log(`下載完成，共 ${animals.length} 筆`);

const insert = db.prepare(`
  INSERT OR REPLACE INTO animals (
    animal_id, kind, variety, sex, bodytype, colour, age, sterilization,
    foundplace, album_file, shelter_name, shelter_address, shelter_tel,
    opendate, updated_at, subid, remark
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const trim = (v) => (typeof v === 'string' ? v.trim() : v);

// API 只會給「還在收容所」的動物，所以先清空再重新寫入
db.exec('BEGIN');
db.exec('DELETE FROM animals');
for (const a of animals) {
  insert.run(
    a.animal_id,
    trim(a.animal_kind),
    trim(a.animal_Variety),
    trim(a.animal_sex),
    trim(a.animal_bodytype),
    trim(a.animal_colour),
    trim(a.animal_age),
    trim(a.animal_sterilization),
    trim(a.animal_foundplace),
    trim(a.album_file),
    trim(a.shelter_name),
    trim(a.shelter_address),
    trim(a.shelter_tel),
    trim(a.animal_opendate),
    trim(a.animal_update),
    trim(a.animal_subid),
    trim(a.animal_remark)
  );
}
db.exec('COMMIT');

console.log('已存入資料庫 data/animals.db');
