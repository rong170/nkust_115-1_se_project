let page = 1;
let totalPages = 1;
let kind = '';

const SEX = { M: '公', F: '母', N: '未知' };

async function load() {
  const params = new URLSearchParams({ page });
  if (kind) params.set('kind', kind);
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

    const info = document.createElement('div');
    info.className = 'info';
    info.innerHTML = `
      <h3></h3>
      <p class="meta"></p>
      <p class="shelter"></p>
    `;
    info.querySelector('h3').textContent = `${a.kind}｜${a.variety || ''}`;
    info.querySelector('.meta').textContent =
      `${SEX[a.sex] || ''} · ${a.colour || ''}`;
    info.querySelector('.shelter').textContent = a.shelter_name || '';

    card.append(img, info);
    list.append(card);
  }

  document.getElementById('prev').disabled = page <= 1;
  document.getElementById('next').disabled = page >= totalPages;
}

document.getElementById('prev').onclick = () => { page--; load(); };
document.getElementById('next').onclick = () => { page++; load(); };

// 種類篩選：換種類時回到第 1 頁
document.querySelectorAll('.filter button').forEach((btn) => {
  btn.onclick = () => {
    document.querySelector('.filter .active').classList.remove('active');
    btn.classList.add('active');
    kind = btn.dataset.kind;
    page = 1;
    load();
  };
});

load();
