/* KINGDOM PHOTO CONTEST — データ定義(毎年ここを更新します)
 * 写真は Google Drive の「リンクを知っている全員」共有フォルダから読み込みます。
 * 写真を差し替えるだけで済ませたい場合は README の「自動同期(任意)」を参照。 */
/* 採点システム(Apps Script)の公開URL。認証情報ではなく、トークンがないと何も操作できない。 */
window.SCORING_CONFIG = { endpoint: "https://script.google.com/macros/s/AKfycbyfM0EEr85kgdaR4TnDt1Ope6Aikz3Z9QVgAOlumw2X818AMYyo5qbGjw8bjfyUrNKP/exec" };
window.GALLERY_CONFIG = {
  // 任意: Google Drive API キー(無料)。設定するとDriveフォルダの内容を自動取得し、
  // 写真の追加・入替が再公開なしで反映されます。空のままなら下の photos 一覧を使用。
  driveApiKey: ""
};
/* 年度ごとに editions へ1ブロック追加します(過去年度もそのまま閲覧可能)。
 * showCredits: false = 審査中(作品番号のみ) / true = 制作者名・受賞結果を表示
 * 写真は "ファイルID" のほか、審査後は { id:"…", creator:"制作者名", award:"受賞結果" } でも書けます。 */
window.GALLERY_DATA = {
  title: "KINGDOM PHOTO CONTEST",
  current: "2026",
  editions: [{
  year: "2026",
  showCredits: false,
  departments: [
    { id: "cut", color: "#a3182a", en: "Cut Creation", name: "カットクリエイション", folderId: "1oSEVRNcd8IjzgDgfW_IVFIG3Pr91Teby",
      photos: [
        "1hsr0aQQYFLNwluhnq4-BeaE20EsP1rOX","1_Mfd29ZYy2quB9bRKrkL9cukt9ld73-m","1SpVlVoFwnaWkeOMijNaAqFvkzciYuPrt",
        "14_T--lBtb3OPcA0LnzIOyNmPEdh32Iyw","1CbP-R4RRph1cE7QTK3_FlEVQbPR-gIuu","11z7JHAIHzKcE7Vy_v46Ck731A4giU98W",
        "11faLGAoAebbBwqkZMqJ1XLuIHxG8CmMM","1kgT-8_S6-XIYl5IhoqD6gL1ZRX3xxSAn","1OWOGhZNoELP-HT-Cr79klqtaBrLFFv4y",
        "1OewktgfLqvKre5ycSjZHWdF_IEIRcA7h","1odeqxUHzOvEVWc09jDA_72mMB8Bsk_Un","1uIgDkmZWO8wB_ImPt0QxLbipk63w2pEc",
        "1BvUb2Ek4zBQL9bULK3NXP-b1NRFjw8YG","1SVMKsn8FgGyp786cw_99MyBxtis_lOBo"
      ] },
    { id: "art", color: "#a3182a", en: "Artistic", name: "アーティスティック", folderId: "1qf4gi3zURjUy_pNOthdnL8tmjmqAWgfo",
      photos: [
        "1Vbv_hXoRXCZJFI-eucFliJzHTY4ElrhP","1ez7XOQICP2KpNaaDWndrPUZKO1E9MHAP","1CFyRJ8Mns-7Jjbm8gVfGwLMgSgCr_VlD",
        "16ZCRvTmLnBrlDSAGXFbjl6gOahYA1DH8","1lvuN7n2AEfwXeg84vVTmTzQ8FZUruLTg","1RUmM6bz0rju015A7Q-DRVss_q0ZJfEnA",
        "198gP5SbnpMWIKbwfi-5N0QBEU3_gQ6hB","1YyRZieT8OoBz62iQKqSl392xvBWWuIyh","13boGFEUIi8wjJ-CAi9tAEagoLHPAFU4H",
        "1CotpTzUqXY73t_rCHTPWElJuxjG-elw1","1R9nHkjaLro4nMHL7_TKVXS8NnKnFJ8dP","135wwYej9ZjTVSmkLNurHqI8bQU3ItvbJ",
        "1BA4cnHMFFGZblQTZwQjIn0GOOtIIJYll","13iWBqt2HpT5qPlc-e5IJa7NcPtTLawSc","1Ehl4MgPommhbdyYDAeFPHL40sqdP5qY2",
        "1GNZ5dC23YwgF-SQk9jT1-tyJwT5Us4NE","1_9YN311lEZyP8BF4B7cDhRRfpvyoTkXJ","1ajBZWy2gofmMjAbRhc_8kJ5bgfQSriLX",
        "1SNAMYfgvVff5x_tWFfiCJSJ5-k-XDo7f","1NBGI5L8AlxtXw6tPbr0DziwM2a9hT6Xc","1NbvyoZUJMjzlSC3sdM7542AjA6AhvKae",
        "1k7-Ka1_M9uftzJb40JGrWm0D3lFIb0tV","1cP7YgTz_bVISzvjjfLSpwZVu_qTF6KHS","1ExoCYAFUJVHPWGvOkqeO9trU6gIZU53W",
        "1sjA3GVVkIDwXUB-RDNXRuDsQNqLAmr1v","1K6DgF2zVMqCM-Gm3a0xgWtmF_JzGNf20","1j4mNLrpyDoWREO6U2XK5rrVK3dLBJBdA"
      ] }
  ]
}]
};
