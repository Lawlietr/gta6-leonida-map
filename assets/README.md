# assets/img — 照片目錄慣例

兩套目錄、分開存放、可單獨移除：

- `gtadb/`：gtadb.org in-game 照片（CC BY 4.0）。**不 commit 進 repo**——
  部署時由 `scripts/build_pages.sh` 從 `.cache/gtadb-up/` 複製進包（檔名逗號改連字號），
  並附 `CREDITS.txt` 署名檔。
- `gtabase/`：社群提交截圖（風險接受、非商業）。v1 空殼；只有 `README.txt` 聲明。

repo 裡只放這份 README 與說明；照片本體一律 build 時進包。
