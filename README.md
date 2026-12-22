# KINGDOM PHOTO GALLERY

静的Webアプリ(HTML+JS、サーバー不要)。写真は Google Drive の「リンクを知っている全員」フォルダから表示。

## ファイル
- `index.html` … アプリ本体(通常は触らない)
- `photos.js` … 年度・部門・写真ID(毎年ここを更新)

## 毎年の更新
1. Driveの部門フォルダに写真を入れる(共有は「リンクを知っている全員・閲覧者」)。
2. `photos.js` の `edition` と各部門の `folderId`、`photos`(ファイルID一覧)を差し替えてGitHubにコミット。
   - 任意: `driveApiKey` に Google Cloud の APIキー(無料・Drive API有効・HTTPリファラ制限)を入れると、
     フォルダ内の画像を番号順に自動取得。以後は写真の入替だけで反映され、photos.jsの更新は不要。
3. 前年分を残す場合は `index.html` ごと `/2026/` のようにフォルダ分けして公開。

## 仕組みと制約
- 画像は `lh3.googleusercontent.com/d/<ID>=w<幅>`(失敗時 `drive.google.com/thumbnail`)で取得。ログイン・Cookie不要。
- 元写真・フォルダは読み取りのみ。変更・削除しない。
- 費用: GitHub Pages(公開リポジトリ)無料、Drive既存、APIキー無料枠内 → 0円。
