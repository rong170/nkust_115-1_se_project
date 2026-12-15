// 手動更新動物資料：npm run fetch
import { updateAnimals } from '../src/update.js';

console.log('正在下載資料...');
try {
  const count = await updateAnimals();
  console.log(`已存入資料庫，共 ${count} 筆`);
} catch (err) {
  console.error('更新失敗，保留原本的資料。', err.message);
  process.exitCode = 1;
}
