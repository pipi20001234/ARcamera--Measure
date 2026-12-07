# 商品尺寸 AR 預覽

這份套件以「開啟 AR 相機」為主要入口。訪客可輸入寬、深、高，使用手機查看商品外框放入實際空間的效果。

網站網址為 https://pipi20001234.github.io/ARcamera--Measure/ 。

原始碼位於 https://github.com/pipi20001234/ARcamera--Measure 。

## 在 GitHub Pages 發布

1. 將網站檔案提交到本儲存庫的 `main` 分支根目錄，讓 `index.html` 與其餘 JavaScript 檔位於同一層。
2. 開啟本儲存庫的 Settings → Pages。
3. Source 選 Deploy from a branch。
4. Branch 選 main，資料夾選 /(root)，按 Save。
5. 等待 Pages 顯示發布網址或 Visit site。用手機瀏覽器開啟上方的 HTTPS 網址。
6. 輸入尺寸，按「開啟 AR 相機」，依手機提示允許相機權限。

每次修改後，將更新檔案提交到同一個分支，GitHub Pages 就會重新發布。實際網址以 Pages 設定顯示為準。

若網址顯示 404，請到儲存庫的 Actions 頁面確認 `pages build and deployment` 已成功完成。剛啟用 Pages 時，下一次提交可以觸發發布。部署成功後重新整理網站，讓瀏覽器取得最新頁面。電腦可使用尺寸預覽、照片比對與免相機操作練習，實際空間 AR 需要支援的手機裝置。

官方部署說明
https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## AR 操作

- 尺寸單位為 mm。輸入完成後，可先在首頁拖動模型查看角度。
- 支援 WebXR 的手機會開啟地面追蹤。慢慢移動手機，綠色網格或近期掃描的小格會標出偵測到的水平面。
- 點選想放的位置，等待黃圈出現。確認黃圈高度符合希望的位置後，按「放在這裡」。
- 放置後按住物件外框拖曳，會沿原本的水平高度移動。點選物件後，在空白處左右滑動可旋轉。
- 點選物件後，可刪除、調整寬深高或重新放置。想從地板換到桌面時，選「重新放置」，再點選另一個平面。
- 桌機開啟時會依目前頁面網址產生 QR Code，供手機掃描。
- iPhone 的 Apple AR 使用系統檢視器及其手勢，自訂掃描網格與拖曳介面屬於 WebXR 模式。
- 「開啟相機構圖」可把外框疊在相機畫面，比例是示意。「免相機操作練習」可在模擬平面試操作。

## 檔案與環境

index.html 為入口，其餘 JavaScript 與授權檔請一起上傳。使用靜態網頁即可，無須安裝套件、設定後端或資料庫。所有資源路徑使用相對路徑，適用於 GitHub Pages 的專案子目錄。

相機與 AR 需要 HTTPS 以及相容的手機瀏覽器。直接用檔案管理員開啟 HTML 可檢查版面，相機擺放測試請使用發布後的網址。裝置支援、光線、材質會影響平面偵測與比例精度，安裝前請實際量測。

本套件已在 Chromium 驗證專案子目錄資源載入、尺寸檢核與還原、模擬平面的放置／編輯／重新放置／刪除／再次試放，以及照片校準與正側面切換。JavaScript 語法檢查通過。實體手機的相機權限、WebXR 平面追蹤與 Apple AR Quick Look 仍需在支援的裝置驗證。

QR Code 程式的第三方授權見 qr-LICENSE.txt。
