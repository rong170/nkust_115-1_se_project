# nkust_115-1_se_project

流浪動物認養查詢網站（軟體工程期末專案）

## 技術
- Node.js + Express
- SQLite（使用 Node.js 內建的 `node:sqlite`）
- 資料來源：[農業部「動物認領養」開放資料](https://data.gov.tw/dataset/85903)

## 執行方式

```bash
npm install      # 安裝套件
npm run fetch    # 從開放資料抓動物資料，存進 data/animals.db
npm start        # 啟動網站：http://localhost:3000
```

## 資料庫設計

```mermaid
erDiagram
    shelters ||--o{ animals : "收容"
    shelters {
        INTEGER shelter_id PK
        TEXT name UK "收容所名稱"
        TEXT county "縣市"
        TEXT address "地址"
        TEXT tel "電話"
    }
    animals {
        INTEGER animal_id PK
        INTEGER shelter_id FK
        TEXT subid "收容編號"
        TEXT kind "種類"
        TEXT variety "品種"
        TEXT sex "性別"
        TEXT bodytype "體型"
        TEXT colour "毛色"
        TEXT age "年紀"
        TEXT sterilization "是否絕育"
        TEXT foundplace "發現地點"
        TEXT album_file "照片網址"
        TEXT opendate "開放認養日期"
        TEXT remark "備註"
        TEXT updated_at "資料更新日期"
    }
```

- 開放資料的每隻動物都重複存了收容所的名稱、地址、電話，所以拆成 `shelters` 和 `animals` 兩張表（資料庫正規化）。
- 同一間收容所在不同動物身上的地址或電話可能不一致，以最新登錄的動物資料為準。

## 資料夾結構
```
scripts/fetch-animals.js   抓開放資料並寫入資料庫
src/db.js                  資料庫連線、建立資料表
src/server.js              Express 伺服器與 API
public/                    前端網頁
```
