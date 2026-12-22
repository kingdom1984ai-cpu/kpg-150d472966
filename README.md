# KINGDOM PHOTO CONTEST

静的Webアプリ(HTML+JS、サーバー不要)。写真は Google Drive の「リンクを知っている全員」フォルダから表示。
URLを知っている人だけが閲覧(Googleアカウント・パスワード不要)。検索エンジンには登録されないよう設定(noindex・robots.txt)。

## ファイル
- `index.html` … アプリ本体(通常は触らない)
- `photos.js` … 年度・部門・写真IDの定義(毎年ここを更新)
- `robots.txt` … 検索エンジン除外

## 毎年の更新(年度別管理)
1. Driveの部門フォルダに写真を入れる(共有は「リンクを知っている全員・閲覧者」)。
2. `photos.js` の `editions` に新年度ブロックをコピーして追加し、`year`・`folderId`・写真IDを差し替え、`current` を新年度に変更。
   過去年度のブロックは残すだけで、画面上部の年度切り替えから閲覧できます。
   - 任意: `driveApiKey`(Google CloudのAPIキー・無料)を入れると、フォルダ内の画像を番号順に自動取得。

## 審査中と審査後の表示
- 審査中: `showCredits: false`。作品番号のみ表示(制作者名・受賞結果は出ない)。
- 審査後: `showCredits: true` にし、写真を `{ id: "ファイルID", creator: "制作者名", award: "受賞結果" }` の形式で書く(個別に省略可)。

## 仕組みと制約
- 画像は `lh3.googleusercontent.com/d/<ID>=w<幅>`(失敗時 `drive.google.com/thumbnail`)で取得。ログイン・Cookie不要。
- 元写真・フォルダは読み取りのみ。変更・削除しない。
- 費用: GitHub Pages無料、Drive既存、APIキー無料枠内 → 0円。
