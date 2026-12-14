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

## 資料夾結構
```
scripts/fetch-animals.js   抓開放資料並寫入資料庫
src/db.js                  資料庫連線、建立資料表
src/server.js              Express 伺服器與 API
public/                    前端網頁
```
