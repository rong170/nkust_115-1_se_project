// 網站伺服器
import express from 'express';
import db from './db.js';

const app = express();
const PORT = process.env.PORT || 3000;

// 前端網頁放在 public 資料夾
app.use(express.static('public'));

// 取得動物列表：/api/animals?page=1
app.get('/api/animals', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = 20;

  const rows = db
    .prepare('SELECT * FROM animals ORDER BY animal_id DESC LIMIT ? OFFSET ?')
    .all(pageSize, (page - 1) * pageSize);
  const { total } = db.prepare('SELECT COUNT(*) AS total FROM animals').get();

  res.json({ page, pageSize, total, data: rows });
});

app.listen(PORT, () => {
  console.log(`伺服器啟動：http://localhost:${PORT}`);
});
