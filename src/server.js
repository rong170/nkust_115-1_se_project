// 網站伺服器
import express from 'express';
import db from './db.js';
import { startAutoUpdate } from './update.js';

const app = express();
const PORT = process.env.PORT || 3000;

// 前端網頁放在 public 資料夾
app.use(express.static('public'));

// 動物資料要加上收容所資料時，用 shelter_id 把兩張表接起來
const ANIMALS_WITH_SHELTER = 'animals JOIN shelters USING (shelter_id)';
const ANIMAL_COLUMNS = `animals.*, shelters.name AS shelter_name,
  shelters.address AS shelter_address, shelters.tel AS shelter_tel`;

// 可以篩選的欄位：網址參數名稱 → 資料表欄位
// 只接受這裡列出的欄位，避免使用者亂傳參數
const FILTERS = {
  kind: 'kind',
  age: 'age',
  sex: 'sex',
  bodytype: 'bodytype',
  county: 'shelters.county',
  shelter: 'shelters.name',
};

// 排序方式：網址參數 sort 的值 → ORDER BY 內容
// 沒填日期的（空白或 1900-01-01）、沒填年紀的，都排在最後面
const NO_DATE = "(opendate = '' OR opendate LIKE '1900%')";
const SORTS = {
  newest: `${NO_DATE}, opendate DESC`,
  longest: `${NO_DATE}, opendate ASC`,
  youngest: "CASE age WHEN 'CHILD' THEN 0 WHEN 'ADULT' THEN 1 ELSE 2 END",
  oldest: "CASE age WHEN 'ADULT' THEN 0 WHEN 'CHILD' THEN 1 ELSE 2 END",
};

// 取得篩選選項：每個縣市有哪些收容所、各有幾隻動物
app.get('/api/options', (req, res) => {
  const shelters = db
    .prepare(
      `SELECT shelters.county, shelters.name AS shelter, COUNT(*) AS count
       FROM ${ANIMALS_WITH_SHELTER}
       GROUP BY shelter_id
       ORDER BY shelters.county, shelters.name`
    )
    .all();
  res.json({ shelters });
});

// 取得動物列表：/api/animals?page=1&kind=狗&age=CHILD&sex=F&bodytype=SMALL&sort=longest
app.get('/api/animals', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = 20;

  // 有指定的條件才加進 WHERE，用 ? 參數避免 SQL injection
  const conditions = [];
  const params = [];
  for (const [param, column] of Object.entries(FILTERS)) {
    const value = req.query[param];
    if (value) {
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

app.listen(PORT, () => {
  console.log(`伺服器啟動：http://localhost:${PORT}`);
  startAutoUpdate();
});
