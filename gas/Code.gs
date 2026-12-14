/**
 * @OnlyCurrentDoc
 *
 * 明星チャレンジ（府中市 共創トライアル・学生チャレンジ事業）Apps Script
 * 1つのスプレッドシートで、3班の中身・アンケート・記録・アイデアをまとめて扱う
 *
 * ── 先生へ ──────────────────────────────
 * 1. このコードを全部 Apps Script に貼り付けて保存
 * 2. 関数「setup」を選んで ▶実行（初回だけ。全シートと試作用データ、先生用パスコードが作られます）
 * 3. デプロイ → 新しいデプロイ → ウェブアプリ（次のユーザーとして実行：自分／アクセス：全員）
 * 更新するときは「デプロイを管理 → ✏️ 編集 → 新バージョン」。「新しいデプロイ」だとURLが変わります。
 * パスコードやAPIキーはこのコードに書かず「スクリプト プロパティ」に置きます（GitHubに公開されるため）。
 * ────────────────────────────────────
 */

const APP_IDS = ['bosai', 'unplug', 'sugoroku'];
const SCORE = ['1', '2', '3', '4', '5'];

// ===== 書きこみを受け付けるシート =====
// moderation: always=いつも先生確認待ち / setting=設定シートの「承認制」に従う / never=すぐ公開
// alwaysOpen: 設定「受付中」が FALSE でも受け付ける
const APP = {
  title: '明星チャレンジ',
  tables: {
    ideas: {
      sheet: 'アイデア', moderation: 'always', alwaysOpen: true,
      fields: {
        group: { label: '班', max: 20, required: true, choices: ['防災', 'アンプラグ', '府中すごろく', 'ポータル・共通'] },
        kind: { label: '種類', max: 20, required: true, choices: ['アイデア', 'プロンプト', '直してほしい所', 'データ案'] },
        nickname: { label: 'ニックネーム・役割', max: 20 },
        body: { label: '内容', max: 1500, required: true },
      },
    },
    survey: {
      sheet: 'アンケート', moderation: 'setting',
      fields: {
        app: { label: 'アプリ', max: 20, required: true, choices: APP_IDS },
        who: { label: '回答者', max: 20, required: true, choices: ['小学生', '中学生', '高校生', '先生', '大人・市民', 'その他'] },
        fun: { label: '楽しさ', max: 1, required: true, choices: SCORE },
        clear: { label: 'わかりやすさ', max: 1, required: true, choices: SCORE },
        local: { label: '地域への関心', max: 1, required: true, choices: SCORE },
        again: { label: 'また使いたい', max: 1, required: true, choices: SCORE },
        comment: { label: 'コメント', max: 200 },
      },
    },
    tests: {
      sheet: '相互テスト', moderation: 'setting', requireAny: ['hard', 'good'],
      fields: {
        app: { label: 'アプリ', max: 20, required: true, choices: APP_IDS },
        team: { label: '班', max: 20, required: true, choices: ['防災班', 'アンプラグ班', 'すごろく班', '先生・その他'] },
        hard: { label: '使いにくい点', max: 200 },
        good: { label: '面白い工夫', max: 200 },
      },
    },
    records: {
      sheet: 'アンプラグ記録', moderation: 'never',
      check: function (c) {
        const names = (readContent_('アンプラグ_チーム')).map(function (r) { return r['チーム名']; });
        if (names.indexOf(c.team) < 0) throw userErr_('チームの選び方が正しくありません');
      },
      fields: {
        team: { label: 'チーム', max: 20, required: true },
        minutes: { label: '分', type: 'int', min: 1, max: 180, required: true },
        mission: { label: 'ミッション', max: 40 },
      },
    },
    plays: {
      sheet: '体験ログ', moderation: 'never', alwaysOpen: true,
      fields: { app: { label: 'アプリ', max: 20, required: true, choices: APP_IDS } },
    },
  },

  // 「設定」シートの初期値（先生がシートで書き換えられる）
  settings: {
    'タイトル': '明星チャレンジ',
    'お知らせ': '',
    '受付中': true,
    '承認制': true,
    'NGワード': 'しね,死ね,殺す,きもい,キモい,うざい,ウザい,ブス,消えろ',
  },
  publicSettingKeys: ['タイトル', 'お知らせ', '受付中'],
  blockPersonalInfo: true,
  rate: { perClientPerMinute: 10, globalPerMinute: 300 },
};

// ===== 各班が編集する「中身」のシート（読むだけ。1列目「公開」にチェックがある行だけアプリに出る） =====
// setup で、下の試作用データ入りで作られる
const SAMPLE = {
 "portal": {
  "news": {
   "sheet": "ポータル_お知らせ",
   "headers": [
    "公開",
    "日付",
    "お知らせ"
   ],
   "rows": [
    [
     true,
     "12/14",
     "作戦・アプリ開発会議。各班の役割と、最初に入れるデータの量を決めよう"
    ],
    [
     true,
     "12月中",
     "試作版（v1）を完成させる。いまの中身は試作用のサンプルです"
    ],
    [
     true,
     "12月下旬",
     "相互テスト会。ほかの2班のアプリも必ず遊んで、ダッシュボードに書きこもう"
    ]
   ]
  }
 },
 "bosai": {
  "quiz": {
   "sheet": "防災_クイズ",
   "headers": [
    "公開",
    "番号",
    "問題",
    "選択肢1",
    "選択肢2",
    "選択肢3",
    "選択肢4",
    "正解",
    "解説",
    "出典",
    "確認者"
   ],
   "rows": [
    [
     true,
     1,
     "地震《じしん》でゆれを感じたら、まず何をする？",
     "すぐに外へ走って出る",
     "姿勢《しせい》を低くし、頭を守り、動かない",
     "窓を開けに行く",
     "エレベーターで1階へ",
     2,
     "「まず低く・頭を守り・動かない」がゆれから身を守る基本。あわてて外へ出ると、落ちてくる物でけがをすることがある。",
     "（班で公式資料を確認して記入）",
     ""
    ],
    [
     true,
     2,
     "災害用伝言《でんごん》ダイヤルの番号は？",
     "110",
     "117",
     "171",
     "177",
     3,
     "171（いない）で、家族の無事を録音・再生できる。毎月1日・15日などに体験利用できる。",
     "（班で公式資料を確認して記入）",
     ""
    ],
    [
     true,
     3,
     "飲み水の備えの目安は、1人1日どのくらい？",
     "500ミリリットル",
     "1リットル",
     "3リットル",
     "10リットル",
     3,
     "1人1日3リットルが目安。最低3日分、できれば1週間分の備えがすすめられている。",
     "（班で公式資料を確認して記入）",
     ""
    ],
    [
     true,
     4,
     "道を歩いているときに地震。近づかないほうがよいのは？",
     "広い公園",
     "ブロック塀《べい》や自動販売機《はんばいき》",
     "何もない広場",
     "校庭のまんなか",
     2,
     "ブロック塀や自動販売機は、ゆれでたおれてくることがある。すぐにはなれよう。",
     "（班で公式資料を確認して記入）",
     ""
    ],
    [
     true,
     5,
     "エレベーターに乗っているときに地震。どうする？",
     "すべての階のボタンを押し、止まった階でおりる",
     "そのまま最上階へ行く",
     "ドアを手でこじ開ける",
     "何もしないで待つ",
     1,
     "止まった階でおりる。閉じこめられたら、非常ボタンやインターホンで連絡する。",
     "（班で公式資料を確認して記入）",
     ""
    ],
    [
     true,
     6,
     "「避難所《ひなんじょ》」はどんな場所？",
     "「指定緊急避難場所」と同じ意味",
     "家にもどれない人が、しばらく生活する場所",
     "ペットだけが行く場所",
     "買い物をする場所",
     2,
     "指定緊急避難場所は命を守るためにまず逃げる場所、避難所はしばらく生活する場所。災害の種類によって使える場所がちがう。",
     "（班で公式資料を確認して記入）",
     ""
    ],
    [
     true,
     7,
     "火事を見つけたら、まず何をする？",
     "「火事だー」と大声で知らせる",
     "スマホで動画をとる",
     "一人で消しに行く",
     "見なかったことにする",
     1,
     "まわりに知らせて、119番に通報。火が天井まで届いたら、消すのをやめて逃げる。",
     "（班で公式資料を確認して記入）",
     ""
    ],
    [
     true,
     8,
     "大雨のとき、近づいてはいけないのは？",
     "家の2階",
     "川や用水路、アンダーパス",
     "学校の体育館",
     "自分の部屋",
     2,
     "川は急に水がふえる。アンダーパス（道路が低くなっている所）は水がたまりやすく、車も人も危ない。",
     "（班で公式資料を確認して記入）",
     ""
    ],
    [
     true,
     9,
     "非常用持ち出し袋に入れておくとよいものは？",
     "懐中電灯《かいちゅうでんとう》と携帯ラジオ",
     "重い辞書",
     "ゲーム機の箱",
     "大きな置き時計",
     1,
     "停電でも明かりと情報が手に入るように。水・食べ物・常備薬なども入れておこう。",
     "（班で公式資料を確認して記入）",
     ""
    ],
    [
     true,
     10,
     "府中市のハザードマップで、確かめておくとよいことは？",
     "自分の家や学校の近くで、浸水《しんすい》などが予想されるか",
     "人気のお店",
     "電車の時刻表",
     "天気予報",
     1,
     "住んでいる場所の危険と、逃げる場所を前もって家族と確かめておこう。",
     "府中市ハザードマップ（班で最新版を確認）",
     ""
    ]
   ]
  },
  "danger": {
   "sheet": "防災_危険カード",
   "headers": [
    "公開",
    "エリア",
    "絵文字",
    "危険",
    "なぜ危ない",
    "正しい行動"
   ],
   "rows": [
    [
     true,
     "通学路",
     "🧱",
     "ブロック塀《べい》",
     "地震のゆれでたおれることがある。",
     "塀からはなれて、広い場所へ。かばんで頭を守る。"
    ],
    [
     true,
     "通学路",
     "🥤",
     "自動販売機《はんばいき》",
     "ゆれでたおれてくることがある。",
     "すぐにはなれる。"
    ],
    [
     true,
     "通学路",
     "🌊",
     "川・用水路",
     "大雨で急に水があふれる。",
     "大雨のときは近づかない。高い所へ。"
    ],
    [
     true,
     "家の中",
     "📚",
     "背の高い家具",
     "たおれて、下じきになることがある。",
     "家具を固定する。寝る場所の近くに置かない。"
    ],
    [
     true,
     "家の中",
     "🪟",
     "窓ガラス",
     "割れて飛びちる。",
     "カーテンをしめておく。スリッパや靴を近くに置く。"
    ],
    [
     true,
     "学校",
     "💡",
     "教室の照明・窓",
     "落ちてきたり、ガラスが割れたりする。",
     "机の下にもぐり、机の脚を持つ。"
    ],
    [
     true,
     "学校",
     "🏃",
     "階段・ろうか",
     "あわてて走ると、転んだりぶつかったりする。",
     "「おさない・はしらない・しゃべらない・もどらない」で移動する。"
    ],
    [
     true,
     "駅・まち",
     "🏢",
     "ビルの看板・ガラス",
     "上から落ちてくることがある。",
     "かばんで頭を守り、建物からはなれる。"
    ],
    [
     true,
     "駅・まち",
     "🚉",
     "駅のホーム",
     "人がおしよせ、線路に落ちる危険がある。",
     "駅員の案内に従う。低い姿勢でゆれがおさまるのを待つ。"
    ],
    [
     true,
     "駅・まち",
     "⚡",
     "切れた電線",
     "さわると感電する。",
     "近づかないで、まわりの大人に知らせる。"
    ]
   ]
  },
  "lesson": {
   "sheet": "防災_ミニ講座",
   "headers": [
    "公開",
    "講座名",
    "順番",
    "場面",
    "選択肢1",
    "選択肢2",
    "選択肢3",
    "正解",
    "解説"
   ],
   "rows": [
    [
     true,
     "登校中に大きな地震",
     1,
     "朝、府中駅から学校へ歩いていると、大きなゆれ！",
     "すぐ走って学校へ向かう",
     "ブロック塀からはなれ、かばんで頭を守ってしゃがむ",
     "スマホで動画をとる",
     2,
     "まず自分の命を守る。たおれてくる物・落ちてくる物から、はなれよう。"
    ],
    [
     true,
     "登校中に大きな地震",
     2,
     "ゆれがおさまった。家族に無事を知らせたいけど、電話がつながらない……",
     "何度も電話をかけ続ける",
     "171（災害用伝言ダイヤル）や伝言板サービスを使う",
     "あきらめる",
     2,
     "災害のときは電話がつながりにくい。連絡方法を前もって家族と決めておこう。"
    ],
    [
     true,
     "登校中に大きな地震",
     3,
     "学校に着いたら、先生が「校庭に集まって」と言っている。",
     "「おさない・はしらない・しゃべらない・もどらない」で移動",
     "友だちと走って一番乗りをめざす",
     "忘れ物を取りに教室へもどる",
     1,
     "落ち着いて、先生の指示に従って動こう。"
    ],
    [
     true,
     "夜、家で大雨",
     1,
     "夜、大雨。テレビで「警戒レベル4（避難指示）」と言っている。",
     "ようすを見に川へ行く",
     "家族とハザードマップを見て、避難するか決める",
     "気にせず寝る",
     2,
     "警戒レベル4は、危険な場所にいる人は全員避難。家が安全な場所・高さなら、家にとどまる「在宅避難」もある。"
    ],
    [
     true,
     "夜、家で大雨",
     2,
     "避難所へ向かうことにした。持っていくものは？",
     "非常用持ち出し袋",
     "大きなぬいぐるみ全部",
     "何も持たない",
     1,
     "水・食べ物・明かり・常備薬などをまとめた袋を、すぐ持ち出せる場所に置いておこう。"
    ]
   ]
  }
 },
 "unplug": {
  "missions": {
   "sheet": "アンプラグ_ミッション",
   "headers": [
    "公開",
    "絵文字",
    "ミッション",
    "めやす分",
    "説明",
    "つながる府中スポット"
   ],
   "rows": [
    [
     true,
     "📖",
     "紙の本を読む",
     15,
     "スマホをはなれて、好きな本を15分。",
     ""
    ],
    [
     true,
     "🌳",
     "府中の森公園をさんぽ",
     30,
     "歩いて、季節の植物を3つ見つけよう。",
     "府中の森公園"
    ],
    [
     true,
     "⛰",
     "浅間山公園を歩く",
     60,
     "小さな山をのんびり一周。",
     "浅間山公園"
    ],
    [
     true,
     "🗣",
     "家族と今日の話をする",
     15,
     "今日あった「よかったこと」を1つ話そう。",
     ""
    ],
    [
     true,
     "🍳",
     "料理・お手伝い",
     30,
     "スマホを置いて、家の手伝いをしよう。",
     ""
    ],
    [
     true,
     "🎨",
     "絵や工作",
     20,
     "手を動かして、何か1つ作ってみよう。",
     ""
    ],
    [
     true,
     "✏️",
     "勉強に集中",
     25,
     "25分集中して、5分休けい。",
     ""
    ],
    [
     true,
     "😴",
     "早めに寝る準備",
     30,
     "寝る前30分は、スマホを別の部屋へ。",
     ""
    ]
   ]
  },
  "tips": {
   "sheet": "アンプラグ_豆知識",
   "headers": [
    "公開",
    "豆知識",
    "出典"
   ],
   "rows": [
    [
     true,
     "寝る前に明るい画面を見ると、眠りにくくなることがあると言われています。",
     "（班で確認して記入）"
    ],
    [
     true,
     "通知をオフにすると、作業がとぎれにくくなります。勉強中だけでも試してみよう。",
     "（班で確認して記入）"
    ],
    [
     true,
     "20分画面を見たら、20秒くらい遠くを見ると目が休まると言われています。",
     "（班で確認して記入）"
    ],
    [
     true,
     "スマホを別の部屋に置くだけでも、気になる回数がへることがあります。",
     "（班で確認して記入）"
    ],
    [
     true,
     "府中には、歩いて楽しめる公園や並木道がたくさん。スマホを置いて出かけてみよう。",
     "（班で確認して記入）"
    ]
   ]
  },
  "teams": {
   "sheet": "アンプラグ_チーム",
   "headers": [
    "公開",
    "チーム名",
    "絵文字"
   ],
   "rows": [
    [
     true,
     "キツネ組",
     "🦊"
    ],
    [
     true,
     "パンダ組",
     "🐼"
    ],
    [
     true,
     "フクロウ組",
     "🦉"
    ],
    [
     true,
     "イルカ組",
     "🐬"
    ],
    [
     true,
     "先生チーム",
     "🍎"
    ]
   ]
  },
  "rewards": {
   "sheet": "アンプラグ_ポイント交換",
   "headers": [
    "公開",
    "ポイント",
    "ごほうび",
    "説明"
   ],
   "rows": [
    [
     true,
     30,
     "シール1枚",
     "1分＝1ポイント。（予算と相談して班で決める）"
    ],
    [
     true,
     60,
     "オリジナル缶バッジ",
     "（予算と相談して班で決める）"
    ],
    [
     true,
     120,
     "フェアトレードのお菓子",
     "3月のフェアトレードフェスとつなげる案（班で決める）"
    ]
   ]
  }
 },
 "sugoroku": {
  "cells": {
   "sheet": "すごろく_マス",
   "headers": [
    "公開",
    "番号",
    "種類",
    "名前",
    "絵文字",
    "説明",
    "効果",
    "画像URL",
    "クレジット"
   ],
   "rows": [
    [
     true,
     1,
     "スタート",
     "府中駅",
     "🚉",
     "京王線の府中駅からスタート！",
     "",
     "",
     "仮イラスト（絵文字）"
    ],
    [
     true,
     2,
     "観光",
     "馬場大門のケヤキ並木",
     "🌳",
     "府中駅の近くから大國魂神社へ続く並木道。国の天然記念物。",
     "",
     "",
     "仮イラスト（絵文字）"
    ],
    [
     true,
     3,
     "クイズ",
     "府中クイズ",
     "❓",
     "クイズに答えよう。",
     "",
     "",
     ""
    ],
    [
     true,
     4,
     "観光",
     "大國魂神社",
     "⛩",
     "武蔵国の総社と伝わる神社。5月の「くらやみ祭」が有名。",
     "",
     "",
     "仮イラスト（絵文字）"
    ],
    [
     true,
     5,
     "通常",
     "忘れ物！",
     "🎒",
     "忘れ物に気づいた。1マスもどる。",
     "もどる:1",
     "",
     ""
    ],
    [
     true,
     6,
     "穴場",
     "武蔵国府跡",
     "🏯",
     "奈良時代、武蔵国の役所（国府）があった場所。国の史跡。",
     "",
     "",
     "仮イラスト（絵文字）"
    ],
    [
     true,
     7,
     "クイズ",
     "府中クイズ",
     "❓",
     "クイズに答えよう。",
     "",
     "",
     ""
    ],
    [
     true,
     8,
     "観光",
     "府中市郷土の森博物館",
     "🌸",
     "プラネタリウムや昔の建物が見られる。梅の名所。",
     "",
     "",
     "仮イラスト（絵文字）"
    ],
    [
     true,
     9,
     "通常",
     "追い風",
     "🍃",
     "けやきの風に乗って、2マスすすむ。",
     "すすむ:2",
     "",
     ""
    ],
    [
     true,
     10,
     "穴場",
     "浅間山公園",
     "⛰",
     "初夏にムサシノキスゲが咲く、小さな山。",
     "",
     "",
     "仮イラスト（絵文字）"
    ],
    [
     true,
     11,
     "クイズ",
     "府中クイズ",
     "❓",
     "クイズに答えよう。",
     "",
     "",
     ""
    ],
    [
     true,
     12,
     "観光",
     "府中の森公園",
     "🌳",
     "広い芝生のある大きな公園。府中市美術館や府中の森芸術劇場もある。",
     "",
     "",
     "仮イラスト（絵文字）"
    ],
    [
     true,
     13,
     "通常",
     "雨やどり",
     "☔",
     "急な雨。2マスもどる。",
     "もどる:2",
     "",
     ""
    ],
    [
     true,
     14,
     "穴場",
     "分倍河原の新田義貞像",
     "🗡",
     "分倍河原駅前に、鎌倉時代の終わりに戦った新田義貞の像がある。",
     "",
     "",
     "仮イラスト（絵文字）"
    ],
    [
     true,
     15,
     "ゴール",
     "明星中学校・高等学校",
     "🏫",
     "ゴール！府中の魅力、いくつ見つけた？",
     "",
     "",
     ""
    ]
   ]
  },
  "quiz": {
   "sheet": "すごろく_クイズ",
   "headers": [
    "公開",
    "問題",
    "選択肢1",
    "選択肢2",
    "選択肢3",
    "正解",
    "解説",
    "出典"
   ],
   "rows": [
    [
     true,
     "大國魂神社の有名なお祭りは？",
     "くらやみ祭",
     "ねぶた祭",
     "祇園祭",
     1,
     "毎年5月に行われる、大國魂神社の例大祭。",
     "（班で確認して記入）"
    ],
    [
     true,
     "「府中」という地名は、何があったことに由来すると言われている？",
     "武蔵国の国府（役所）",
     "大きな港",
     "大きなお城",
     1,
     "国府が置かれた中心の地、という意味から。",
     "（班で確認して記入）"
    ],
    [
     true,
     "馬場大門のケヤキ並木は、国の何に指定されている？",
     "天然記念物",
     "世界遺産",
     "国宝",
     1,
     "並木道として国の天然記念物に指定されている。",
     "（班で確認して記入）"
    ],
    [
     true,
     "府中駅を通る鉄道は？",
     "京王線",
     "東海道新幹線",
     "東京メトロ銀座線",
     1,
     "府中駅は京王線の駅。",
     "（班で確認して記入）"
    ],
    [
     true,
     "浅間山公園で初夏に見られる花は？",
     "ムサシノキスゲ",
     "ひまわり",
     "チューリップ",
     1,
     "浅間山公園はムサシノキスゲの花で知られている。",
     "（班で確認して記入）"
    ]
   ]
  }
 }
};

// ===== ここから下は通常は変更しない =====

const STATUS = { PENDING: '承認待ち', OK: '公開', HIDDEN: '非表示', DONE: '対応済み' };
const SYS_COLS = ['id', '日時', '状態'];
const SETTINGS_SHEET = '設定';
const GUIDE_SHEET = '使い方';

/** 初回に一度だけ実行：全シート・試作用データ・パスコードを作る（あるシートは上書きしない） */
function setup() {
  const ss = SpreadsheetApp.getActive();

  if (!ss.getSheetByName(GUIDE_SHEET)) {
    const g = ss.insertSheet(GUIDE_SHEET, 0);
    const lines = [
      ['明星チャレンジ スプレッドシートの使い方'],
      [''],
      ['■ 各班が編集するシート'],
      ['防災班：防災_クイズ／防災_危険カード／防災_ミニ講座'],
      ['アンプラグ班：アンプラグ_ミッション／アンプラグ_豆知識／アンプラグ_チーム／アンプラグ_ポイント交換'],
      ['すごろく班：すごろく_マス／すごろく_クイズ'],
      ['共通：ポータル_お知らせ'],
      [''],
      ['■ 書き方のルール'],
      ['1. 1行目（見出し）は変えない。列の順番は入れかえてもよい'],
      ['2. 「公開」にチェックがある行だけがアプリに出る。作りかけの行はチェックを外しておく'],
      ['3. ふりがなは「漢字《かんじ》」と書く（例：地震《じしん》）。アプリの「ふりがな」ボタンで表示される'],
      ['4. クイズの「正解」は選択肢の番号（1〜4）で書く'],
      ['5. クイズ・解説は公式の資料で確かめ、「出典」に資料名を書く。確かめた人は「確認者」にニックネームを書く'],
      ['6. 本名・連絡先・写真は書かない。画像URLは、許可をもらった画像だけ（クレジットも書く）'],
      ['7. 変更は約30秒でアプリに反映される'],
      [''],
      ['■ 先生だけが見るシート：アイデア／アンケート／相互テスト／アンプラグ記録／体験ログ／設定'],
    ];
    g.getRange(1, 1, lines.length, 1).setValues(lines);
    g.getRange(1, 1).setFontWeight('bold').setFontSize(14);
    g.setColumnWidth(1, 760);
  }

  let st = ss.getSheetByName(SETTINGS_SHEET);
  if (!st) {
    st = ss.insertSheet(SETTINGS_SHEET);
    st.getRange(1, 1, 1, 3).setValues([['項目', '値', '説明']]).setFontWeight('bold');
    const notes = {
      'タイトル': 'サイトの名前',
      'お知らせ': '（使っていない）お知らせは「ポータル_お知らせ」シートへ',
      '受付中': 'FALSE にすると、アンケート・相互テスト・記録の受付を止める',
      '承認制': 'TRUE のあいだ、コメントと相互テストは先生が「公開」にしたものだけ表示',
      'NGワード': '読点かカンマ区切り。含む書きこみは送れない',
    };
    const rows = Object.keys(APP.settings).map(function (k) { return [k, APP.settings[k], notes[k] || '']; });
    st.getRange(2, 1, rows.length, 3).setValues(rows);
    st.setFrozenRows(1);
  }

  // 中身のシート（試作用データ入り）
  Object.keys(SAMPLE).forEach(function (app) {
    Object.keys(SAMPLE[app]).forEach(function (key) {
      const def = SAMPLE[app][key];
      if (ss.getSheetByName(def.sheet)) return;
      const sh = ss.insertSheet(def.sheet);
      sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight('bold').setBackground('#FFF4C2');
      sh.setFrozenRows(1);
      if (def.rows.length) sh.getRange(2, 1, def.rows.length, def.headers.length).setValues(def.rows);
      sh.getRange(2, 1, 300, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
    });
  });

  // 書きこみ用のシート
  Object.keys(APP.tables).forEach(function (key) {
    const t = APP.tables[key];
    let sh = ss.getSheetByName(t.sheet);
    if (!sh) sh = ss.insertSheet(t.sheet);
    if (sh.getLastRow() === 0) {
      const headers = SYS_COLS.concat(Object.keys(t.fields).map(function (f) { return t.fields[f].label || f; }));
      sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sh.setFrozenRows(1);
      const choices = t.moderation === 'always'
        ? [STATUS.PENDING, STATUS.DONE, STATUS.HIDDEN]
        : [STATUS.PENDING, STATUS.OK, STATUS.HIDDEN];
      sh.getRange(2, 3, 2000, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(choices, true).build());
      sh.getRange(2, SYS_COLS.length + 1, 2000, Object.keys(t.fields).length).setNumberFormat('@');
    }
  });

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_PASSCODE')) {
    const code = newPasscode_();
    props.setProperty('ADMIN_PASSCODE', code);
    Logger.log('先生用パスコード：' + code + '　← メモして安全に保管してください（コードやGitHubには書かないこと）');
  } else {
    Logger.log('パスコードは設定済みです。忘れたときは関数 resetPasscode を実行してください。');
  }
  Logger.log('準備ができました。次は「デプロイ」→「新しいデプロイ」→「ウェブアプリ」です。');
}

function resetPasscode() {
  const code = newPasscode_();
  PropertiesService.getScriptProperties().setProperty('ADMIN_PASSCODE', code);
  CacheService.getScriptCache().remove('passfail');
  Logger.log('新しい先生用パスコード：' + code);
}
function newPasscode_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 10); }

// ===== 入口 =====

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action) {
    if (['config', 'content', 'stats'].indexOf(p.action) < 0) return json_(err_('この操作はできません'));
    return json_(handle_(p));
  }
  return ContentService.createTextOutput(APP.title + ' のデータ窓口は動いています。');
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return json_(err_('送信データの形式が正しくありません')); }
  return json_(handle_(req));
}

function apiRun(req) { return handle_(req); }

function handle_(req) {
  try {
    req = req || {};
    switch (String(req.action || '')) {
      case 'config': return ok_(publicConfig_());
      case 'content': return ok_(content_(req.app));
      case 'stats': return ok_(stats_());
      case 'add': return ok_(add_(req.table, req.data, req.client));
      case 'admin': return ok_(admin_(req));
      default: return err_('この操作はできません');
    }
  } catch (x) {
    if (x && x.userMessage) return err_(x.userMessage);
    console.error(x);
    return err_('エラーが起きました。少し待ってからもう一度試してください。');
  }
}

// ===== 読む =====

function publicConfig_() {
  const s = getSettings_();
  const out = {};
  APP.publicSettingKeys.forEach(function (k) { out[k] = s[k]; });
  return out;
}

/** アプリの中身：そのアプリの各シートの「公開」行を返す */
function content_(app) {
  const defs = SAMPLE[String(app || '')];
  if (!defs) throw userErr_('この操作はできません');
  const cache = CacheService.getScriptCache();
  const ck = 'content_' + app;
  const hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  const out = {};
  Object.keys(defs).forEach(function (key) { out[key] = readContent_(defs[key].sheet); });
  try { cache.put(ck, JSON.stringify(out), 30); } catch (x) { /* 大きいときはキャッシュしない */ }
  return out;
}

function readContent_(sheetName) {
  const sh = SpreadsheetApp.getActive().getSheetByName(sheetName);
  if (!sh || sh.getLastRow() < 2) return [];
  const values = sh.getRange(1, 1, Math.min(sh.getLastRow(), 501), sh.getLastColumn()).getValues();
  const head = values[0].map(function (v) { return String(v).trim(); });
  const pub = head.indexOf('公開');
  return values.slice(1).filter(function (r) {
    const flag = pub < 0 ? true : r[pub];
    const on = flag === true || /^(true|1|はい|○|◯)$/i.test(String(flag).trim());
    return on && r.some(function (v, i) { return i !== pub && String(v).trim() !== ''; });
  }).map(function (r) {
    const o = {};
    head.forEach(function (hd, i) {
      if (!hd || i === pub) return;
      const v = r[i];
      o[hd] = v instanceof Date ? Utilities.formatDate(v, 'Asia/Tokyo', 'M/d') : String(v);
    });
    return o;
  });
}

/** 競い合い用の集計 */
function stats_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('stats');
  if (hit) return JSON.parse(hit);
  const keys = ['fun', 'clear', 'local', 'again'];
  const apps = {}, sums = {};
  APP_IDS.forEach(function (id) {
    apps[id] = { plays: 0, surveys: 0, avg: {}, comments: [] };
    sums[id] = { fun: 0, clear: 0, local: 0, again: 0 };
  });
  readRows_(APP.tables.plays).forEach(function (r) {
    if (r.status !== STATUS.HIDDEN && apps[r.app]) apps[r.app].plays++;
  });
  readRows_(APP.tables.survey).forEach(function (r) {
    if (r.status === STATUS.HIDDEN || !apps[r.app]) return;
    apps[r.app].surveys++;
    keys.forEach(function (k) { sums[r.app][k] += Number(r[k]) || 0; });
    if (r.status === STATUS.OK && r.comment) apps[r.app].comments.push({ comment: r.comment, who: r.who, at: r.at });
  });
  APP_IDS.forEach(function (id) {
    const n = apps[id].surveys;
    keys.forEach(function (k) { apps[id].avg[k] = n ? Math.round(sums[id][k] / n * 10) / 10 : 0; });
    apps[id].comments = apps[id].comments.slice(-20).reverse();
  });
  const tests = readRows_(APP.tables.tests)
    .filter(function (r) { return r.status === STATUS.OK; })
    .slice(-60).reverse()
    .map(function (r) { return { app: r.app, team: r.team, hard: r.hard, good: r.good, at: r.at }; });
  const byTeam = {}, order = [];
  readContent_('アンプラグ_チーム').forEach(function (t) {
    byTeam[t['チーム名']] = { team: t['チーム名'], emoji: t['絵文字'] || '', minutes: 0, count: 0 };
    order.push(t['チーム名']);
  });
  readRows_(APP.tables.records).forEach(function (r) {
    if (r.status === STATUS.HIDDEN || !byTeam[r.team]) return;
    byTeam[r.team].minutes += Number(r.minutes) || 0;
    byTeam[r.team].count++;
  });
  const teams = order.map(function (k) { return byTeam[k]; }).sort(function (a, b) { return b.minutes - a.minutes; });
  const out = { apps: apps, tests: tests, teams: teams, updated: new Date().toISOString() };
  try { cache.put('stats', JSON.stringify(out), 30); } catch (x) { /* 無視 */ }
  return out;
}

// ===== 書きこむ =====

function add_(tableKey, data, clientId) {
  const t = table_(tableKey);
  const s = getSettings_();
  if (!t.alwaysOpen && s['受付中'] !== undefined && !toBool_(s['受付中'])) throw userErr_('いまは受付をしていません');
  rateLimit_(clientId);

  const clean = {};
  Object.keys(t.fields).forEach(function (f) {
    const spec = t.fields[f];
    const name = spec.label || f;
    let v = data && data[f] != null ? String(data[f]) : '';
    v = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
    if (spec.required && !v) throw userErr_(name + 'を入力してください');
    if (spec.type === 'int') {
      if (v && !/^\d{1,4}$/.test(v)) throw userErr_(name + 'は数字で入れてください');
      if (v && (Number(v) < spec.min || Number(v) > spec.max)) throw userErr_(name + 'は' + spec.min + '〜' + spec.max + 'にしてください');
    } else if (v.length > spec.max) {
      throw userErr_(name + 'は' + spec.max + '文字以内にしてください');
    }
    if (spec.choices && v && spec.choices.indexOf(v) < 0) throw userErr_(name + 'の選び方が正しくありません');
    clean[f] = v;
  });
  if (t.requireAny && !t.requireAny.some(function (f) { return clean[f]; })) throw userErr_('どちらか1つは書いてください');
  if (t.check) t.check(clean);
  checkContent_(clean, s);

  const status = t.moderation === 'always' ? STATUS.PENDING
    : t.moderation === 'setting' ? (toBool_(s['承認制']) ? STATUS.PENDING : STATUS.OK)
      : STATUS.OK;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const row = [Utilities.getUuid().slice(0, 8), new Date(), status]
      .concat(Object.keys(t.fields).map(function (f) { return safeCell_(clean[f]); }));
    sheet_(t).appendRow(row);
  } finally {
    lock.releaseLock();
  }
  if (tableKey !== 'ideas') CacheService.getScriptCache().remove('stats');
  return { status: status === STATUS.OK ? 'published' : 'pending' };
}

// ===== 先生用（パスコード必須） =====

function admin_(req) {
  checkPass_(req.pass);
  const op = String(req.op || '');
  if (op === 'ping') return { ok: true };
  if (op === 'listAll') return readRows_(table_(req.table)).reverse().slice(0, 1000);
  if (op === 'setStatus') {
    const t = table_(req.table);
    if ([STATUS.PENDING, STATUS.OK, STATUS.HIDDEN, STATUS.DONE].indexOf(req.status) < 0) throw userErr_('状態の指定が正しくありません');
    const sh = sheet_(t);
    const last = sh.getLastRow();
    if (last < 2) throw userErr_('見つかりません');
    const ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(req.id)) {
        sh.getRange(i + 2, 3).setValue(req.status);
        CacheService.getScriptCache().remove('stats');
        return { id: req.id, status: req.status };
      }
    }
    throw userErr_('見つかりません');
  }
  if (op === 'getSettings') return getSettings_();
  throw userErr_('この操作はできません');
}

function checkPass_(pass) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('passfail') || 0);
  if (fails >= 10) throw userErr_('パスコードの間違いが続いたため、10分間停止しています');
  const real = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE');
  if (!real || String(pass || '') !== real) {
    cache.put('passfail', String(fails + 1), 600);
    throw userErr_('パスコードが違います');
  }
}

// ===== 安全のための部品 =====

/** 数式インジェクション対策：先頭が = + - @ などなら文字列として保存 */
function safeCell_(v) {
  const s = String(v == null ? '' : v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

/** NGワードと、個人情報らしき文字列のチェック */
function checkContent_(clean, settings) {
  const text = Object.keys(clean).map(function (k) { return clean[k]; }).join('\n');
  const norm = text.normalize('NFKC').toLowerCase();
  const ng = String(settings['NGワード'] || '')
    .split(/[,、，\n]/)
    .map(function (w) { return w.trim().normalize('NFKC').toLowerCase(); })
    .filter(function (w) { return w; });
  for (let i = 0; i < ng.length; i++) {
    if (norm.indexOf(ng[i]) >= 0) throw userErr_('使えない言葉が含まれています。書き直してください');
  }
  if (APP.blockPersonalInfo) {
    if (/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/i.test(norm)) throw userErr_('メールアドレスは書かないでください');
    if (/(?<!\d)(0\d{9,10}|0\d{1,4}[\-ー−‐ ]\d{1,4}[\-ー−‐ ]\d{3,4})(?!\d)/.test(norm)) throw userErr_('電話番号は書かないでください');
    if (/https?:\/\/|www\./i.test(norm)) throw userErr_('URLは書かないでください');
  }
}

function rateLimit_(clientId) {
  const cache = CacheService.getScriptCache();
  const minute = Math.floor(Date.now() / 60000);
  const gk = 'rl_g_' + minute;
  const g = Number(cache.get(gk) || 0) + 1;
  if (g > APP.rate.globalPerMinute) throw userErr_('混み合っています。1分ほど待ってから送ってください');
  cache.put(gk, String(g), 120);
  const cid = String(clientId || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40);
  if (cid) {
    const ck = 'rl_c_' + cid + '_' + minute;
    const c = Number(cache.get(ck) || 0) + 1;
    if (c > APP.rate.perClientPerMinute) throw userErr_('送信が続いています。少し待ってから送ってください');
    cache.put(ck, String(c), 120);
  }
}

// ===== 共通の部品 =====

function table_(key) {
  const t = APP.tables[key];
  if (!t) throw userErr_('この操作はできません');
  return t;
}

function sheet_(t) {
  const sh = SpreadsheetApp.getActive().getSheetByName(t.sheet);
  if (!sh) throw new Error('シート「' + t.sheet + '」がありません。setup を実行してください');
  return sh;
}

function readRows_(t) {
  const sh = sheet_(t);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const values = sh.getRange(1, 1, last, sh.getLastColumn()).getValues();
  const col = {};
  values[0].map(String).forEach(function (hd, i) { col[hd] = i; });
  const fieldKeys = Object.keys(t.fields);
  return values.slice(1).filter(function (r) { return r[0] !== ''; }).map(function (r) {
    const at = r[col['日時']];
    const o = { id: String(r[col['id']]), at: at instanceof Date ? at.toISOString() : String(at), status: String(r[col['状態']]) };
    fieldKeys.forEach(function (f) {
      const idx = col[t.fields[f].label || f];
      o[f] = idx === undefined ? '' : String(r[idx]);
    });
    return o;
  });
}

function getSettings_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('settings');
  if (hit) return JSON.parse(hit);
  const out = {};
  Object.keys(APP.settings).forEach(function (k) { out[k] = APP.settings[k]; });
  const st = SpreadsheetApp.getActive().getSheetByName(SETTINGS_SHEET);
  if (st && st.getLastRow() >= 2) {
    st.getRange(2, 1, st.getLastRow() - 1, 2).getValues().forEach(function (r) { if (r[0] !== '') out[String(r[0])] = r[1]; });
  }
  try { cache.put('settings', JSON.stringify(out), 20); } catch (x) { /* 無視 */ }
  return out;
}

function toBool_(v) {
  if (typeof v === 'boolean') return v;
  return /^(true|1|はい|on|yes)$/i.test(String(v).trim());
}
function userErr_(msg) { const e = new Error(msg); e.userMessage = msg; return e; }
function ok_(data) { return { ok: true, data: data }; }
function err_(msg) { return { ok: false, error: msg }; }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
