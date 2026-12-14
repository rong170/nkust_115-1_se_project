let page = 1;
let totalPages = 1;

const SEX = { M: '公', F: '母', N: '未知' };

async function load() {
  const res = await fetch(`/api/animals?page=${page}`);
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

load();
