// 啟動網站伺服器
import app from './app.js';
import { startAutoUpdate } from './update.js';

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`伺服器啟動：http://localhost:${PORT}`);
  startAutoUpdate();
});
