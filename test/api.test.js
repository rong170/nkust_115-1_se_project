// API 自動化測試：npm test
import { test, before, beforeEach, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// 用記憶體裡的資料庫測試，要在載入程式之前設定
process.env.DB_PATH = ':memory:';
const { default: app } = await import('../src/app.js');
const { saveAnimals, updateAnimals, needsUpdate, fixOpenDate, backupAnimals, loadBackup } =
  await import('../src/update.js');

const realFetch = globalThis.fetch;
let server;
let baseUrl;

// 產生一筆和開放資料格式相同的動物，只需要寫出和預設不同的欄位
function animal(id, fields = {}) {
  return {
    animal_id: id,
    animal_subid: `A${id}`,
    animal_kind: '狗',
    animal_Variety: '混種犬 ',
    animal_sex: 'M',
    animal_bodytype: 'MEDIUM',
    animal_colour: '黑色',
    animal_age: 'ADULT',
    animal_sterilization: 'T',
    animal_foundplace: '',
    animal_opendate: '2026-01-01',
    animal_remark: '',
    animal_createtime: new Date().toLocaleDateString('sv').replaceAll('-', '/'),
    animal_update: '2026/01/01',
    album_file: '',
    shelter_name: '臺北市動物之家',
    shelter_address: '臺北市內湖區安美街191號',
    shelter_tel: '02-87913254',
    ...fields,
  };
}

const TAINAN = {
  shelter_name: '臺南市動物之家灣裡站',
  shelter_address: '臺南市南區省躬里14鄰萬年路580巷92號',
  shelter_tel: '06-2964439',
};

async function get(path) {
  const res = await realFetch(baseUrl + path);
  return { status: res.status, body: await res.json() };
}

// 取得列表裡的動物編號，方便比對
async function ids(query) {
  const { status, body } = await get(`/api/animals?${new URLSearchParams(query)}`);
  assert.equal(status, 200);
  return body.data.map((a) => a.animal_id);
}

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${server.address().port}`;
});

after(() => server.close());

// 每個測試開始前都重設成同樣的 4 隻動物
beforeEach(() => {
  mock.restoreAll();
  saveAnimals([
    animal(1, { animal_opendate: '2026-03-01' }),
    animal(2, { animal_kind: '貓', animal_age: 'CHILD', animal_opendate: '2025-01-01' }),
    animal(3, { animal_kind: '貓', animal_sex: 'F', animal_opendate: '1900-01-01', ...TAINAN }),
    animal(4, { animal_bodytype: 'BIG', animal_age: '', animal_opendate: '', ...TAINAN }),
  ]);
});

test('列表：預設由新到舊，並附上收容所資料', async () => {
  const { body } = await get('/api/animals');
  assert.equal(body.total, 4);
  assert.deepEqual(body.data.map((a) => a.animal_id), [4, 3, 2, 1]);
  assert.equal(body.data[3].shelter_name, '臺北市動物之家');
  assert.equal(body.data[3].shelter_tel, '02-87913254');
  assert.equal(body.data[3].variety, '混種犬'); // 前後空白有去掉
});

test('分頁：每頁 20 筆，不重複也不漏掉', async () => {
  saveAnimals(Array.from({ length: 45 }, (_, i) => animal(i + 1)));
  const pages = [await ids({ page: 1 }), await ids({ page: 2 }), await ids({ page: 3 })];
  assert.deepEqual(pages.map((p) => p.length), [20, 20, 5]);
  assert.equal(new Set(pages.flat()).size, 45);
  assert.deepEqual(await ids({ page: 4 }), []);
});

test('篩選：每個條件都有作用', async () => {
  assert.deepEqual(await ids({ kind: '貓' }), [3, 2]);
  assert.deepEqual(await ids({ age: 'CHILD' }), [2]);
  assert.deepEqual(await ids({ sex: 'F' }), [3]);
  assert.deepEqual(await ids({ bodytype: 'BIG' }), [4]);
  assert.deepEqual(await ids({ county: '臺南市' }), [4, 3]);
  assert.deepEqual(await ids({ shelter: '臺北市動物之家' }), [2, 1]);
});

test('篩選：多個條件要同時符合', async () => {
  assert.deepEqual(await ids({ kind: '貓', county: '臺南市' }), [3]);
  assert.deepEqual(await ids({ kind: '狗', age: 'CHILD' }), []);
});

test('篩選：特殊字元只當成文字，不會變成 SQL 指令', async () => {
  assert.deepEqual(await ids({ kind: "' OR '1'='1" }), []);
});

test('排序：等待最久，沒有日期的排最後', async () => {
  assert.deepEqual((await ids({ sort: 'longest' })).slice(0, 2), [2, 1]);
});

test('排序：年紀，沒有年紀的排最後', async () => {
  assert.deepEqual(await ids({ sort: 'youngest' }), [2, 3, 1, 4]);
  assert.deepEqual(await ids({ sort: 'oldest' }), [3, 1, 2, 4]);
});

test('年紀：建檔滿 7 年算老年，不管來源填什麼', async () => {
  // 產生距離今天 7 年、再往後推幾天的日期（本地時間）
  const sevenYearsAgo = (days) => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 7, d.getMonth(), d.getDate() + days);
    return d.toLocaleDateString('sv').replaceAll('-', '/'); // 來源的格式是 2026/01/01
  };
  saveAnimals([
    animal(1, { animal_createtime: sevenYearsAgo(-2) }),
    animal(2, { animal_createtime: sevenYearsAgo(-2), animal_age: '' }),
    animal(3, { animal_createtime: sevenYearsAgo(-2), animal_age: 'CHILD' }),
    animal(4, { animal_createtime: sevenYearsAgo(2) }),
    animal(5, { animal_createtime: '', animal_opendate: '2012-01-01' }), // 沒有建檔日期，不能算老年
    animal(6, { animal_age: 'CHILD' }),
    animal(7, { animal_age: '' }),
  ]);
  assert.deepEqual(await ids({ age: 'SENIOR' }), [3, 2, 1]);
  assert.deepEqual(await ids({ age: 'ADULT' }), [5, 4]);
  assert.deepEqual(await ids({ age: 'CHILD' }), [6]);
  assert.deepEqual(await ids({ sort: 'oldest' }), [3, 2, 1, 5, 4, 6, 7]);
  assert.deepEqual(await ids({ sort: 'youngest' }), [6, 5, 4, 3, 2, 1, 7]);
  assert.equal((await get('/api/animals/3')).body.age_group, 'SENIOR');
});

test('開放日期：只修正能確定打錯年份的', async () => {
  // 會修正
  assert.equal(fixOpenDate('2012-04-26', '2023-04-26'), '2023-04-26'); // 民國 112 年打成 2012
  assert.equal(fixOpenDate('2011-03-11', '2022-03-09'), '2022-03-11'); // 民國 111 年打成 2011
  assert.equal(fixOpenDate('2017-04-10', '2020-04-10'), '2020-04-10'); // 只有年份不同
  // 不修正
  assert.equal(fixOpenDate('2018-02-27', '2018-05-10'), '2018-02-27'); // 可能是補登
  assert.equal(fixOpenDate('2026-01-13', '2026-01-01'), '2026-01-13'); // 建檔後才開放，正常
  assert.equal(fixOpenDate('1900-01-01', '2023-01-01'), '1900-01-01'); // 沒填日期的預設值
  assert.equal(fixOpenDate('', '2023-01-01'), '');
  assert.equal(fixOpenDate('2012-04-26', ''), '2012-04-26');

  // 存進資料庫時有套用
  saveAnimals([animal(1, { animal_opendate: '2012-04-26', animal_createtime: '2023/04/26' })]);
  assert.equal((await get('/api/animals/1')).body.opendate, '2023-04-26');
});

test('參數亂填時不會出錯', async () => {
  for (const page of ['abc', '-1', '0', '1.3', 'Infinity', '9'.repeat(30)]) {
    assert.deepEqual(await ids({ page }), [4, 3, 2, 1], `page=${page}`);
  }
  assert.deepEqual(await ids({ sort: 'constructor' }), [4, 3, 2, 1]);
  assert.equal((await get('/api/animals?kind=a&kind=b')).status, 200);
});

test('單一動物：找得到回傳資料，找不到回傳 404', async () => {
  const found = await get('/api/animals/3');
  assert.equal(found.status, 200);
  assert.equal(found.body.shelter_name, TAINAN.shelter_name);
  assert.equal((await get('/api/animals/999')).status, 404);
  assert.equal((await get('/api/animals/abc')).status, 404);
});

test('篩選選項：列出收容所、縣市和動物數量', async () => {
  const { body } = await get('/api/options');
  assert.deepEqual(body.shelters, [
    { county: '臺北市', shelter: '臺北市動物之家', count: 2 },
    { county: '臺南市', shelter: '臺南市動物之家灣裡站', count: 2 },
  ]);
});

test('收容所資料不一致時，用最新那隻動物的資料', async () => {
  saveAnimals([
    animal(20, { shelter_tel: '新電話' }),
    animal(10, { shelter_tel: '舊電話' }),
  ]);
  const { body } = await get('/api/animals/10');
  assert.equal(body.shelter_tel, '新電話');
});

test('更新資料：被領養的動物會下架，收容所編號不變', async () => {
  const before = (await get('/api/animals/3')).body.shelter_id;
  mock.method(globalThis, 'fetch', async () => Response.json([animal(3, TAINAN), animal(5)]));
  assert.equal(await updateAnimals(), 2);
  assert.deepEqual(await ids({}), [5, 3]);
  assert.equal((await get('/api/animals/3')).body.shelter_id, before);
});

test('更新失敗時，保留原本的資料', async () => {
  const failures = [
    async () => new Response('', { status: 500 }),
    async () => Response.json([]),
    async () => { throw new Error('沒有網路'); },
    // 第 2 筆編號重複，寫到一半才出錯
    async () => Response.json([animal(7), animal(7)]),
  ];
  for (const fail of failures) {
    mock.method(globalThis, 'fetch', fail);
    await assert.rejects(updateAnimals());
    assert.deepEqual(await ids({}), [4, 3, 2, 1]);
  }
});

test('還沒有資料時，回傳 503 而不是空的列表', async () => {
  saveAnimals([]);
  for (const path of ['/api/animals', '/api/animals/1', '/api/options']) {
    assert.equal((await get(path)).status, 503, path);
  }
  // 網頁本身要打得開
  assert.equal((await realFetch(baseUrl)).status, 200);
});

test('資料備份：可以還原資料，更新時間是備份當時的時間', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'backup-'));
  const path = join(dir, 'backup.json.gz');
  try {
    mock.method(globalThis, 'fetch', async () => Response.json([animal(8), animal(9)]));
    assert.equal(await backupAnimals(path), 2);
    const savedAt = (await get('/api/options')).body.updatedAt;

    // 過了一段時間，資料庫變成空的
    saveAnimals([], savedAt + 5000);
    assert.equal(loadBackup(path), 2);
    assert.deepEqual(await ids({}), [9, 8]);
    assert.equal((await get('/api/options')).body.updatedAt, savedAt);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('自動更新：距離上次更新滿 24 小時才需要更新', () => {
  const hour = 60 * 60 * 1000;
  assert.equal(needsUpdate(Date.now() + 23 * hour), false);
  assert.equal(needsUpdate(Date.now() + 25 * hour), true);
});
