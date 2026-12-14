// 網站伺服器
import express from 'express';
import db from './db.js';

const app = express();
const PORT = process.env.PORT || 3000;

// 前端網頁放在 public 資料夾
app.use(express.static('public'));

// 取得動物列表：/api/animals?page=1&kind=狗&age=CHILD
app.get('/api/animals', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = 20;
  const { kind, age } = req.query;

  // 有指定的條件才加進 WHERE，用 ? 參數避免 SQL injection
  const conditions = [];
  const params = [];
  if (kind) {
    conditions.push('kind = ?');
    params.push(kind);
  }
  if (age) {
    conditions.push('age = ?');
    params.push(age);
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

app.listen(PORT, () => {
  console.log(`伺服器啟動：http://localhost:${PORT}`);
});
