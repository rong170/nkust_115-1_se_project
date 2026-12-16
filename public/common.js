// 列表頁和詳細頁共用的文字對照與小工具
const SEX = { M: '公', F: '母', N: '未知' };
const AGE = { CHILD: '幼年', ADULT: '成年', SENIOR: '老年' };
const BODYTYPE = { SMALL: '小型', MEDIUM: '中型', BIG: '大型' };

// 產生 Google 地圖搜尋連結（Google Maps URLs，不需要 API 金鑰）
// 地址裡的括號說明（例如「(欣欣安樂園旁)」）會讓搜尋不準，所以先去掉
function mapUrl(address) {
  const query = address.replace(/[（(].*?[)）]/g, '').trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

// 收容天數：從開放認養日期算到今天
// 資料沒有入所日期，所以用「開放認養日期」來算
function waitingText(opendate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(opendate || '');
  // 1900-01-01 是來源系統的預設值，代表沒有填日期
  if (!match || match[1] === '1900') return '';
  const open = new Date(match[1], match[2] - 1, match[3]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((today - open) / 86400000);
  if (days < 0) return '即將開放認養';
  if (days === 0) return '今天開放認養';
  return `已等待認養 ${days} 天`;
}

// 呼叫 API。伺服器剛啟動、資料還在準備時會回傳 503，
// 這時執行 onWaiting 顯示提示，每 3 秒重試一次，最多等 2 分鐘
async function fetchApi(url, onWaiting) {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(url);
    if (res.status !== 503) return res;
    onWaiting?.();
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error('等待資料準備逾時');
}
