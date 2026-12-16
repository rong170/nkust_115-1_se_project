// 網頁與 API
import express from 'express';
import db from './db.js';
import { hasAnimals, lastUpdated } from './update.js';

const app = express();

// 前端網頁放在 public 資料夾
app.use(express.static('public'));

// 第一次啟動、資料還沒抓完時，回傳 503 讓網頁知道要稍後再試
app.use('/api', (req, res, next) => {
  if (hasAnimals()) return next();
  res.status(503).json({ error: '資料準備中，請稍後再試' });
});

// 年紀分組：來源只有幼年、成年，老年是推算的。
// 建檔已經滿 7 年，代表至少 7 歲，就算老年；剛入所的老年動物推算不出來
const SENIOR_YEARS = 7;
const AGE_GROUP = `CASE
  WHEN created_at > '1901' -- 排除空白和預設值 1900-01-01
    AND created_at <= date('now', 'localtime', '-${SENIOR_YEARS} years')
  THEN 'SENIOR' ELSE age END`;

// 動物資料要加上收容所資料時，用 shelter_id 把兩張表接起來
const ANIMALS_WITH_SHELTER = 'animals JOIN shelters USING (shelter_id)';
const ANIMAL_COLUMNS = `animals.*, shelters.name AS shelter_name,
  shelters.address AS shelter_address, shelters.tel AS shelter_tel,
  ${AGE_GROUP} AS age_group`;

// 可以篩選的欄位：網址參數名稱 → 資料表欄位
// 只接受這裡列出的欄位，避免使用者亂傳參數
const FILTERS = {
  kind: 'kind',
  age: AGE_GROUP,
  sex: 'sex',
  bodytype: 'bodytype',
  county: 'shelters.county',
  shelter: 'shelters.name',
};

// 排序方式：網址參數 sort 的值 → ORDER BY 內容
// 沒填日期的（空白或 1900-01-01）、沒填年紀的，都排在最後面
const NO_DATE = "(opendate = '' OR opendate LIKE '1900%')";
const SORTS = {
  longest: `${NO_DATE}, opendate ASC`,
  youngest: `CASE ${AGE_GROUP} WHEN 'CHILD' THEN 0 WHEN 'ADULT' THEN 1 WHEN 'SENIOR' THEN 2 ELSE 3 END`,
  oldest: `CASE ${AGE_GROUP} WHEN 'SENIOR' THEN 0 WHEN 'ADULT' THEN 1 WHEN 'CHILD' THEN 2 ELSE 3 END`,
};

// 取得篩選選項：每個縣市有哪些收容所、各有幾隻動物，以及資料的更新時間
app.get('/api/options', (req, res) => {
  const shelters = db
    .prepare(
      `SELECT shelters.county, shelters.name AS shelter, COUNT(*) AS count
       FROM ${ANIMALS_WITH_SHELTER}
       GROUP BY shelter_id
       ORDER BY shelters.county, shelters.name`
    )
    .all();
  res.json({ shelters, updatedAt: lastUpdated() });
});

// 取得動物列表：/api/animals?page=1&kind=狗&age=CHILD&sex=F&bodytype=SMALL&sort=longest
app.get('/api/animals', (req, res) => {
  // 頁數只接受正整數，其他一律當成第 1 頁
  const page = /^[1-9]\d{0,5}$/.test(req.query.page) ? Number(req.query.page) : 1;
  const pageSize = 20;

  // 有指定的條件才加進 WHERE，用 ? 參數避免 SQL injection
  const conditions = [];
  const params = [];
  for (const [param, column] of Object.entries(FILTERS)) {
    const value = req.query[param];
    // 同一個參數重複出現時會變成陣列，直接忽略
    if (value && typeof value === 'string') {
      conditions.push(`${column} = ?`);
      params.push(value);
    }
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  // 只接受 SORTS 裡有的排序方式；最後用編號排，換頁時順序才會固定
  const { sort } = req.query;
  const orderBy = Object.hasOwn(SORTS, sort ?? '')
    ? `${SORTS[sort]}, animal_id DESC`
    : 'animal_id DESC';

  const rows = db
    .prepare(
      `SELECT ${ANIMAL_COLUMNS} FROM ${ANIMALS_WITH_SHELTER}
       ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, (page - 1) * pageSize);
  const { total } = db
    .prepare(`SELECT COUNT(*) AS total FROM ${ANIMALS_WITH_SHELTER} ${where}`)
    .get(...params);

  res.json({ page, pageSize, total, data: rows });
});

// 取得單一動物的完整資料：/api/animals/467842
app.get('/api/animals/:id', (req, res) => {
  const animal = db
    .prepare(`SELECT ${ANIMAL_COLUMNS} FROM ${ANIMALS_WITH_SHELTER} WHERE animal_id = ?`)
    .get(req.params.id);
  if (!animal) {
    // 被領養的動物會從開放資料下架，所以可能找不到
    return res.status(404).json({ error: '找不到這隻動物' });
  }
  res.json(animal);
});

export default app;
