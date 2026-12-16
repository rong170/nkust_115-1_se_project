let page = 1;
let totalPages = 1;
let loadCount = 0;
// 目前的篩選條件和排序，例如 { kind: '貓', age: 'CHILD', sort: 'longest' }
const filters = { kind: '', age: '', sex: '', bodytype: '', county: '', shelter: '', sort: '' };

// 篩選條件和頁數記在網址裡，從詳細頁回來時才不會不見
const saved = new URLSearchParams(location.search);
page = Math.max(1, parseInt(saved.get('page'), 10) || 1);
for (const field of Object.keys(filters)) {
  filters[field] = saved.get(field) || '';
}

// 縣市選單的順序：西部由北到南，再來是東部、離島
const COUNTY_ORDER = [
  '基隆市', '臺北市', '新北市', '桃園市', '新竹市', '新竹縣', '苗栗縣',
  '臺中市', '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市',
  '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣',
];

// 沒列在上面的縣市排到最後
function countyRank(county) {
  const index = COUNTY_ORDER.indexOf(county);
  return index === -1 ? COUNTY_ORDER.length : index;
}

// 所有收容所，例如 [{ county: '臺北市', shelter: '臺北市動物之家', count: 956 }]
let shelterList = [];

async function load() {
  const params = new URLSearchParams({ page });
  for (const [field, value] of Object.entries(filters)) {
    if (value) params.set(field, value);
  }
  history.replaceState(null, '', `?${params}`);

  // 等待期間如果又換了條件，就只顯示最後一次的結果
  const current = ++loadCount;
  const totalText = document.getElementById('total');
  let result;
  try {
    const res = await fetchApi(`/api/animals?${params}`, () => {
      if (current === loadCount) totalText.textContent = '資料準備中，請稍等一下…';
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    result = await res.json();
  } catch (err) {
    console.error(err);
    if (current === loadCount) totalText.textContent = '資料載入失敗，請重新整理再試一次。';
    return;
  }
  if (current !== loadCount) return;

  const { total, pageSize, data } = result;
  totalPages = Math.max(1, Math.ceil(total / pageSize));

  totalText.textContent = `目前共有 ${total} 隻動物等待認養`;
  document.getElementById('page').textContent = `${page} / ${totalPages}`;

  const list = document.getElementById('list');
  list.innerHTML = '';
  for (const a of data) {
    const card = document.createElement('div');
    card.className = 'card';

    const img = document.createElement('img');
    img.src = a.album_file || 'no-image.svg';
    img.alt = a.variety || a.kind;
    img.loading = 'lazy';
    img.onerror = () => { img.src = 'no-image.svg'; };

    // 照片外框，點下去進入詳細頁，左上角標出年紀
    const detailUrl = `animal.html?id=${a.animal_id}`;
    const photo = document.createElement('a');
    photo.className = 'photo';
    photo.href = detailUrl;
    photo.append(img);
    if (AGE[a.age_group]) {
      const tag = document.createElement('span');
      tag.className = `age-tag ${a.age_group.toLowerCase()}`;
      tag.textContent = AGE[a.age_group];
      photo.append(tag);
    }

    const info = document.createElement('div');
    info.className = 'info';
    info.innerHTML = `
      <h3><a></a></h3>
      <p class="meta"></p>
      <p class="waiting"></p>
      <p class="shelter"></p>
    `;
    info.querySelector('.waiting').textContent = waitingText(a.opendate);
    const title = info.querySelector('h3 a');
    title.href = detailUrl;
    title.textContent = `${a.kind}｜${a.variety || ''}`;
    info.querySelector('.meta').textContent =
      [SEX[a.sex], BODYTYPE[a.bodytype], a.colour].filter(Boolean).join(' · ');
    const shelter = info.querySelector('.shelter');
    shelter.textContent = a.shelter_name || '';
    if (a.shelter_address) {
      const link = document.createElement('a');
      link.className = 'map-link';
      link.href = mapUrl(a.shelter_address);
      link.target = '_blank';
      link.rel = 'noopener';
      link.title = a.shelter_address;
      link.textContent = '📍 地圖';
      shelter.append(' ', link);
    }

    card.append(photo, info);
    list.append(card);
  }

  document.getElementById('prev').disabled = page <= 1;
  document.getElementById('next').disabled = page >= totalPages;
}

document.getElementById('prev').onclick = () => { page--; load(); };
document.getElementById('next').onclick = () => { page++; load(); };

// 篩選下拉選單：換條件時回到第 1 頁
document.querySelectorAll('.filters select').forEach((select) => {
  select.onchange = () => {
    filters[select.dataset.field] = select.value;
    // 換縣市時，收容所選單只列出該縣市的收容所
    if (select.id === 'county') {
      filters.shelter = '';
      fillShelterOptions();
    }
    page = 1;
    load();
  };
});

// 在下拉選單加入選項，文字後面附上動物數量
function setOptions(select, items) {
  select.length = 1; // 只留第一個「全部」
  for (const { value, count } of items) {
    select.add(new Option(`${value}（${count}）`, value));
  }
}

function fillCountyOptions() {
  const counts = {};
  for (const s of shelterList) {
    counts[s.county] = (counts[s.county] || 0) + s.count;
  }
  const items = Object.entries(counts).map(([value, count]) => ({ value, count }));
  setOptions(document.getElementById('county'), items);
}

function fillShelterOptions() {
  const items = shelterList
    .filter((s) => !filters.county || s.county === filters.county)
    .map((s) => ({ value: s.shelter, count: s.count }));
  setOptions(document.getElementById('shelter'), items);
}

// 讓下拉選單顯示的內容和目前的條件一致
function syncSelects() {
  document.querySelectorAll('.filters select').forEach((select) => {
    select.value = filters[select.dataset.field];
  });
}

// 清除篩選：所有條件回到「全部」，排序方式不變
document.getElementById('clear').onclick = () => {
  for (const field of Object.keys(filters)) {
    if (field !== 'sort') filters[field] = '';
  }
  fillShelterOptions();
  syncSelects();
  page = 1;
  load();
};

async function loadOptions() {
  const res = await fetchApi('/api/options');
  const { shelters, updatedAt } = await res.json();
  // 顯示資料是哪一天的，格式為 2026-01-01
  const date = new Date(updatedAt).toLocaleDateString('sv');
  document.getElementById('updated').textContent = `，資料日期：${date}`;

  shelterList = shelters;
  shelterList.sort((a, b) => countyRank(a.county) - countyRank(b.county));
  fillCountyOptions();
  fillShelterOptions();
  syncSelects(); // 顯示網址裡記住的條件
}

loadOptions();
load();
