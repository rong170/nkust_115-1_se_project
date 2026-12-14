let page = 1;
let totalPages = 1;
// 目前的篩選條件，例如 { kind: '貓', age: 'CHILD' }
const filters = { kind: '', age: '', sex: '', bodytype: '' };

const SEX = { M: '公', F: '母', N: '未知' };
const AGE = { CHILD: '幼年', ADULT: '成年' };
const BODYTYPE = { SMALL: '小型', MEDIUM: '中型', BIG: '大型' };

// 產生 Google 地圖搜尋連結（Google Maps URLs，不需要 API 金鑰）
// 地址裡的括號說明（例如「(欣欣安樂園旁)」）會讓搜尋不準，所以先去掉
function mapUrl(address) {
  const query = address.replace(/[（(].*?[)）]/g, '').trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

async function load() {
  const params = new URLSearchParams({ page });
  for (const [field, value] of Object.entries(filters)) {
    if (value) params.set(field, value);
  }
  const res = await fetch(`/api/animals?${params}`);
  const { total, pageSize, data } = await res.json();
  totalPages = Math.max(1, Math.ceil(total / pageSize));

  document.getElementById('total').textContent = `目前共有 ${total} 隻動物等待認養`;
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

    // 照片外框，左上角標出年紀
    const photo = document.createElement('div');
    photo.className = 'photo';
    photo.append(img);
    if (AGE[a.age]) {
      const tag = document.createElement('span');
      tag.className = `age-tag ${a.age.toLowerCase()}`;
      tag.textContent = AGE[a.age];
      photo.append(tag);
    }

    const info = document.createElement('div');
    info.className = 'info';
    info.innerHTML = `
      <h3></h3>
      <p class="meta"></p>
      <p class="shelter"></p>
    `;
    info.querySelector('h3').textContent = `${a.kind}｜${a.variety || ''}`;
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
    page = 1;
    load();
  };
});

load();
