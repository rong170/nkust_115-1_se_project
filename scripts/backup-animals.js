// 更新資料備份：npm run backup，之後要 commit 並推上 GitHub，部署的網站才會更新
import { backupAnimals } from '../src/update.js';

console.log('正在下載資料...');
try {
  console.log(`已更新資料備份，共 ${await backupAnimals()} 筆`);
} catch (err) {
  console.error('備份失敗，保留原本的備份。', err.message, err.cause ?? '');
  process.exitCode = 1;
}
