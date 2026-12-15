// 網站伺服器
import express from 'express';
import db from './db.js';

const app = express();
const PORT = process.env.PORT || 3000;

// 前端網頁放在 public 資料夾
app.use(express.static('public'));

// 縣市：資料沒有縣市名稱欄位，收容所地址的前 3 個字就是縣市（例如「臺北市」）
const COUNTY = 'substr(shelter_address, 1, 3)';

// 可以篩選的欄位：網址參數名稱 → 資料表欄位
// 只接受這裡列出的欄位，避免使用者亂傳參數
const FILTERS = {
  kind: 'kind',
  age: 'age',
  sex: 'sex',
  bodytype: 'bodytype',
  county: COUNTY,
  shelter: 'shelter_name',
};

// 取得篩選選項：每個縣市有哪些收容所、各有幾隻動物
app.get('/api/options', (req, res) => {
  const shelters = db
    .prepare(
      `SELECT ${COUNTY} AS county, shelter_name AS shelter, COUNT(*) AS count
       FROM animals
       GROUP BY county, shelter
       ORDER BY county, shelter`
    )
    .all();
  res.json({ shelters });
});

// 取得動物列表：/api/animals?page=1&kind=狗&age=CHILD&sex=F&bodytype=SMALL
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

  const rows = db
    .prepare(`SELECT * FROM animals ${where} ORDER BY animal_id DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, (page - 1) * pageSize);
  const { total } = db
    .prepare(`SELECT COUNT(*) AS total FROM animals ${where}`)
    .get(...params);

  res.json({ page, pageSize, total, data: rows });
});

// 取得單一動物的完整資料：/api/animals/467842
app.get('/api/animals/:id', (req, res) => {
  const animal = db
    .prepare('SELECT * FROM animals WHERE animal_id = ?')
    .get(req.params.id);
  if (!animal) {
    // 被領養的動物會從開放資料下架，所以可能找不到
    return res.status(404).json({ error: '找不到這隻動物' });
  }
  res.json(animal);
});

app.listen(PORT, () => {
  console.log(`伺服器啟動：http://localhost:${PORT}`);
});
