# nkust_115-1_se_project

流浪動物認養查詢網站（軟體工程期末專案）

把農業部公開的收容動物資料，整理成容易查詢的網站，幫助想認養的人找到適合的動物。

- **線上網站**：https://stray-animal-adoption.onrender.com （閒置後第一次打開約等 1 分鐘）
- **[專案指南](docs/guide.md)**：網站簡介、圖文使用說明、技術說明，第一次看建議從這裡開始

![網站首頁](docs/images/home.png)

## 功能
- 依種類、年紀、性別、體型、縣市、收容所篩選，並可排序
- 顯示每隻動物已經等待認養幾天
- 動物詳細頁，附收容所電話和 Google 地圖
- 每日自動更新資料（線上網站除外，見[部署](#部署)）

## 技術
- Node.js 26 + Express
- SQLite（使用 Node.js 內建的 `node:sqlite`）
- 資料來源：[農業部「動物認領養」開放資料](https://data.gov.tw/dataset/85903)

## 執行方式

```bash
npm install      # 安裝套件
npm start        # 啟動網站：http://localhost:3000
```

第一次啟動時會先載入專案附的資料備份，存進 `data/animals.db`，之後每 24 小時從開放資料更新一次。
想要馬上更新，可以執行 `npm run fetch`。

## 部署

網站部署在 Render（設定檔 `render.yaml`）：https://stray-animal-adoption.onrender.com

Render 的主機連不到農業部的網站，所以專案裡附了一份資料備份 `data/backup.json.gz`，資料庫是空的時候會先使用它。
要更新線上的資料，在自己的電腦執行 `npm run backup`，再 commit、推上 GitHub 並重新部署。

## 測試

```bash
npm test
```

測試使用記憶體裡的暫時資料庫，不會連網路，也不會影響真正的資料。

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
        TEXT created_at "建檔日期"
    }
    update_logs {
        INTEGER log_id PK
        INTEGER finished_at "更新完成時間（毫秒）"
        INTEGER animal_count "動物數量"
    }
```

- 開放資料的每隻動物都重複存了收容所的名稱、地址、電話，所以拆成 `shelters` 和 `animals` 兩張表（資料庫正規化）。
- 來源只有幼年、成年，老年是推算的：建檔滿 7 年的動物至少 7 歲，就算老年。
- 來源有少數開放認養日期打錯年份（例如民國 112 年打成 2012 年），寫入時會對照建檔日期修正，只修能確定的。
- `update_logs` 記錄每次更新的時間，用來判斷是否需要自動更新。
- 同一間收容所在不同動物身上的地址或電話可能不一致，以最新登錄的動物資料為準。

## 資料夾結構
```
scripts/fetch-animals.js   手動更新資料（npm run fetch）
scripts/backup-animals.js  更新資料備份（npm run backup）
data/backup.json.gz        資料備份，給連不到農業部的主機使用
src/db.js                  資料庫連線、建立資料表
src/update.js              抓開放資料、寫入資料庫、每日自動更新
src/app.js                 網頁與 API
src/server.js              啟動伺服器
public/                    前端網頁
test/                      自動化測試
docs/                      專案指南與截圖
```
