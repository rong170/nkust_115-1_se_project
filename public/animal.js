// 動物詳細頁：animal.html?id=467842
const STERILIZATION = { T: '已絕育', F: '未絕育' };

const message = document.getElementById('message');

// 加一列資料，content 可以是文字或連結；沒有資料就顯示「未提供」
function addField(label, content) {
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  dd.append(content || '未提供');
  document.getElementById('fields').append(dt, dd);
}

function makeLink(text, href) {
  const link = document.createElement('a');
  link.className = 'map-link';
  link.textContent = text;
  link.href = href;
  return link;
}

function show(a) {
  const title = `${a.kind}｜${a.variety || ''}`;
  document.title = `${title}｜流浪動物認養`;
  document.getElementById('title').textContent = title;
  document.getElementById('waiting').textContent = waitingText(a.opendate);

  const photo = document.getElementById('photo');
  photo.onerror = () => {
    photo.onerror = null;
    photo.src = 'no-image.svg';
  };
  photo.alt = a.variety || a.kind;
  photo.src = a.album_file || 'no-image.svg';

  addField('收容編號', a.subid);
  addField('性別', SEX[a.sex]);
  // 老年是用建檔日期推算的，要讓使用者知道
  const senior = a.age_group === 'SENIOR';
  addField('年紀', senior ? '老年（推算，至少 7 歲）' : AGE[a.age_group]);
  addField('體型', BODYTYPE[a.bodytype]);
  addField('毛色', a.colour);
  addField('絕育', STERILIZATION[a.sterilization]);
  addField('發現地點', a.foundplace);
  addField('收容所', a.shelter_name);

  const address = document.createElement('span');
  address.textContent = a.shelter_address || '未提供';
  if (a.shelter_address) {
    const map = makeLink('📍 地圖', mapUrl(a.shelter_address));
    map.target = '_blank';
    map.rel = 'noopener';
    address.append(' ', map);
  }
  addField('地址', address);

  // 手機點電話可以直接撥號；欄位可能夾雜分機或文字，只取開頭的號碼
  const tel = (a.shelter_tel || '').match(/^[\d-]{7,}/)?.[0].replaceAll('-', '');
  addField('電話', tel ? makeLink(a.shelter_tel, `tel:${tel}`) : a.shelter_tel);
  addField('備註', a.remark);

  message.hidden = true;
  document.getElementById('detail').hidden = false;
}

async function loadAnimal() {
  const id = new URLSearchParams(location.search).get('id');
  try {
    const res = await fetchApi(`/api/animals/${encodeURIComponent(id)}`, () => {
      message.textContent = '資料準備中，請稍等一下…';
    });
    if (res.status === 404) {
      message.textContent = '找不到這隻動物，可能已經被領養了。';
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    show(await res.json());
  } catch (err) {
    console.error(err);
    message.textContent = '資料載入失敗，請重新整理再試一次。';
  }
}

// 從列表頁點進來的，就回到上一頁，保留原本的篩選和頁數
document.getElementById('back').onclick = (event) => {
  if (document.referrer.startsWith(location.origin) && history.length > 1) {
    event.preventDefault();
    history.back();
  }
};

loadAnimal();
