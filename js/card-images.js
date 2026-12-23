/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 集中式圖片路徑對應表與卡牌／地點／身分資料定義
 *
 * 【替換或調整圖片指引】
 * 只需修改下方 LOCATION_IMAGES 與 CARD_IMAGES 對應路徑，即可全局替換卡面或牌背。
 */

const SCENE_IMAGES = {
  titleVillage: './assets/title_village_bg.jpeg',               // 動態開場封面：荒廢的 1951 法國村落廣場
  setupInvestigators: './assets/setup_five_investigators.jpg',  // 設定頁五位調查員主視覺插畫
};

/**
 * 多語系卡圖資料夾路徑預留常數（保留既有 39 張繁體原圖為預設；
 * 日後若補齊簡體或英文卡圖資料夾，例如 './assets/cards-zh-hans/' 或 './assets/cards-en/'，
 * 填入路徑即可依語言自動切換，缺圖時自動 fallback 回原始 './assets/cards/' 原圖）
 */
const CARD_IMAGE_LOCALE_PATHS = {
  'zh-Hant': './assets/cards/',
  'zh-Hans': null,
  en: null,
};

/**
 * 介面裝飾／頭像／棋子／骰盅集中式替換表（未上載前維持 null，自動以深色石紋 CSS/SVG 與 1951 單色調查員剪影呈現；
 * 日後只要放入圖片路徑例如 './assets/avatar_captain.png' 即可自動無縫替換）
 */
const UI_ASSET_IMAGES = {
  tabletopBg: null,    // 外圍木質／深石桌面背景（預設以深暗木石漸層與暗角呈現）
  stoneSlabBg: null,   // 中央雕刻石板版圖材質（預設以高質感石板紋理與邊緣斜切呈現）
  cornerLantern: null, // 右上角油燈提燈圖檔（預設以 CSS/SVG 暖金提燈與微光光暈呈現）
  diceTrayBg: null,    // 右側皮革絨布骰盅底圖（預設以深酒紅暗絨與暗銅金邊框呈現）
  avatars: {
    captain: null,     // 隊長頭像（若未設定則自動呈現 1951 單色調查員剪影與皇冠徽記）
    seat0: null,       // 1 號調查員頭像
    seat1: null,       // 2 號調查員頭像
    seat2: null,       // 3 號調查員頭像
    seat3: null,       // 4 號調查員頭像
  },
  pawnIcon: null,      // 自訂棋子圖示（預設以立體寶石色棋子徽章呈現）
};

const LOCATION_IMAGES = {
  hospital:  './assets/cards/912ADB19-F673-4839-867D-F72706A1DD96.jpeg', // 1. 聖心市立醫院
  attic:     './assets/cards/A577933E-CA04-440B-AC48-73EC539805BA.jpeg', // 2. 聖堂樓閣
  bakery:    './assets/cards/6490E61B-AD1D-4DD1-83BB-FDDD48F2487B.jpeg', // 3. 聖母廣場與老麵包坊
  mill:      './assets/cards/6105BC4F-666B-4A86-8A01-3A96A9DFBAB0.jpeg', // 4. 隆河河畔水車磨坊
  inn:       './assets/cards/32BC5B28-B817-41E0-9A81-4964479E73FF.jpeg', // 5. 河畔旅店與秘密閣樓
  townhall:  './assets/cards/16C9F89C-67BD-48C3-A046-C5D029FFBAB5.jpeg', // 6. 鎮公所與電報室
  belltower: './assets/cards/36126180-6D2A-432E-9C44-7EB505AF0AC3.jpeg', // 7. 鐘樓與地下聖堂
  altar:     './assets/cards/A4D31A40-AF00-4D61-821E-71893E6745D4.jpeg', // 8. 村郊祭壇
};

const CARD_IMAGES = {
  // 牌背（因原 39 張未含牌背，此為同風格補製卡背；若日後上載自訂牌背可直接替換此路徑）
  cardBack: './assets/card_back.jpeg',

  // 角色／身分辨認卡（5 張）
  role_captain:      './assets/cards/D2C509B1-24F5-4C09-A9BB-B941C2E570C9.jpeg', // 隊長
  role_investigator: './assets/cards/C822CA77-2C51-4F77-9698-C03EB92C54BB.jpeg', // 清醒的調查員
  role_chronicler:   './assets/cards/420D6CA6-D76E-426F-8DBB-84B4060F4A0C.jpeg', // 偏執的記錄者
  role_cultist:      './assets/cards/57C04526-2DA2-4368-9BAA-FAAAB3830B49.jpeg', // 古神的狂信徒
  role_realist:      './assets/cards/DABB486E-553E-4BFE-B343-1B4D1BC4323C.jpeg', // 冷酷的現實主義者

  // 階段任務卡（3 張）
  stage_1: './assets/cards/B2BE9C4D-44F3-4C82-835B-F0E44790F09E.jpeg', // 階段一・故事起始：8 月 16 日的異兆
  stage_2: './assets/cards/0BB8B53F-DBB6-4670-919A-A8258175ACE0.jpeg', // 階段二・閣樓低語與分歧
  stage_3: './assets/cards/CD547C2D-71CC-4AF8-B1DC-45CC36CBEE8B.jpeg', // 階段三・瘋癲的奉獻典禮

  // 結局卡（2 張）
  ending_1: './assets/cards/1C9BE1E4-3998-4B81-BC4A-1F2900804610.jpeg', // 結局 1：深淵邊緣的倖存
  ending_2: './assets/cards/1988EF38-BCDC-42AF-9FFD-360BC76793FE.jpeg', // 結局 2：失控的狂宴與沉沒

  // 骰子調整卡（4 款，共 12 張）
  dice_intuition: './assets/cards/79B2270C-1E17-43E8-9D49-987EBF3EA0DB.jpeg', // 微調直覺
  dice_double:    './assets/cards/C8F71BD8-1C1E-4412-9E8C-8919A542864D.jpeg', // 雙重校準
  dice_flip:      './assets/cards/FEA66241-2B3F-4D58-A404-4BBE1D74F3AE.jpeg', // 命運翻轉
  dice_allin:     './assets/cards/3C59AA6D-1368-4200-9E66-586B648B69F6.jpeg', // 孤注一擲

  // 自身行動與生存卡（5 款，共 15 張）
  self_deep_heal:   './assets/cards/B3B894DD-252C-4DD4-803B-217CF2437DC0.jpeg', // 深度治療劑
  self_sedative:    './assets/cards/F76855BD-906E-4845-B0BA-493EA8FE7767.jpeg', // 鎮靜藥劑
  self_adrenaline:  './assets/cards/39335101-0ADC-4B08-9BA5-AE41B25773A9.jpeg', // 腎上腺素爆發
  self_calm_search: './assets/cards/EBE0D722-A444-4694-9FCE-38F41CA205D6.jpeg', // 冷靜搜查
  self_shortcut:    './assets/cards/8F4ED45C-BC32-4636-962A-3C406BF1CF17.jpeg', // 暗巷捷徑

  // 幫助卡牌（6 款，共 12 張；1 人局不加入）
  help_firstaid: './assets/cards/EB80C96D-1EBF-4ADB-9763-FF4966F249DD.jpeg', // 幫助卡牌・急救包
  help_support:  './assets/cards/90B3BA14-A209-4C9B-A88D-B6FECF380342.jpeg', // 幫助卡牌・臨場支援
  help_burden:   './assets/cards/DD5A3995-B0EC-4F7A-B3E0-8487D5688ECE.jpeg', // 幫助卡牌・分擔重擔
  help_guide:    './assets/cards/9CFE4C38-F6A1-4324-BD90-938125F3EB27.jpeg', // 幫助卡牌・引路同行
  help_awaken:   './assets/cards/41AD753D-0158-4E6F-B184-28075F880459.jpeg', // 幫助卡牌・清醒喚醒
  help_dispel:   './assets/cards/19E3D694-E604-4A2D-84C1-0E635F2847C9.jpeg', // 幫助卡牌・破除幻覺

  // 弱點卡（6 款，共 10 張）
  weak_burn:     './assets/cards/21FC23D7-4EEC-46B7-891E-87206AD359C9.jpeg', // 體內灼燒幻覺
  weak_vision:   './assets/cards/6711FCB6-78DC-4239-A9FE-54743519E946.jpeg', // 視線扭曲
  weak_lockdown: './assets/cards/7C8ABF17-D809-4081-85D9-451C59BB0467.jpeg', // 封鎖與戒嚴
  weak_hysteria: './assets/cards/32D6A4A3-8E1D-43E2-9AB7-23EBCBAB2D48.jpeg', // 弱點・集體歇斯底里
  weak_ergot:    './assets/cards/1AFA15BB-508A-4A05-8BC0-5D65EF0EF366.jpeg', // 弱點・麥角與夢魔
  weak_abyss:    './assets/cards/7995E27E-1B2A-4EAE-8CBE-649FA218BBB3.jpeg', // 弱點・深淵回響
};

// ================================
// 地點定義（8 個地點，含平面地圖座標與相連路線）
// ================================
const LOCATION_DEFS = {
  hospital: {
    id: 'hospital',
    number: 1,
    name: '聖心市立醫院',
    shortName: '市立醫院',
    image: LOCATION_IMAGES.hospital,
    connections: ['bakery'],
    initialClues: (n) => n * 3,
    checkLabel: '3D6 總和 ≥ 11',
    diceCount: 3,
    col: 1,
    row: 2,
    captainForbidden: false,
  },
  attic: {
    id: 'attic',
    number: 2,
    name: '聖堂樓閣',
    shortName: '聖堂樓閣',
    image: LOCATION_IMAGES.attic,
    connections: ['bakery', 'belltower'],
    initialClues: (n) => n + 2,
    checkLabel: '3D6 擲出一對且總和 ≤ 15',
    diceCount: 3,
    col: 3,
    row: 1,
    captainForbidden: true,
  },
  bakery: {
    id: 'bakery',
    number: 3,
    name: '聖母廣場與老麵包坊',
    shortName: '老麵包坊',
    image: LOCATION_IMAGES.bakery,
    connections: ['hospital', 'attic', 'mill', 'townhall'],
    initialClues: (n) => n * 2,
    checkLabel: '3D6 總和 ≥ 12（或順子）',
    diceCount: 3,
    col: 2,
    row: 2,
    captainForbidden: false,
  },
  mill: {
    id: 'mill',
    number: 4,
    name: '隆河河畔水車磨坊',
    shortName: '水車磨坊',
    image: LOCATION_IMAGES.mill,
    connections: ['bakery', 'inn'],
    initialClues: (n) => n * 2,
    checkLabel: '3D6 總和 ≥ 14',
    diceCount: 3,
    col: 3,
    row: 3,
    captainForbidden: false,
  },
  inn: {
    id: 'inn',
    number: 5,
    name: '河畔旅店與秘密閣樓',
    shortName: '河畔旅店',
    image: LOCATION_IMAGES.inn,
    connections: ['mill', 'townhall', 'altar'],
    initialClues: (n) => n + 2,
    checkLabel: '3D6 擲出一對且總和 > 10',
    diceCount: 3,
    col: 4,
    row: 3,
    captainForbidden: false,
  },
  townhall: {
    id: 'townhall',
    number: 6,
    name: '鎮公所與電報室',
    shortName: '鎮公所',
    image: LOCATION_IMAGES.townhall,
    connections: ['bakery', 'inn', 'belltower'],
    initialClues: (n) => n + 2,
    checkLabel: '3D6 三粒相同，或總和 > 15',
    diceCount: 3,
    col: 3,
    row: 2,
    captainForbidden: false,
  },
  belltower: {
    id: 'belltower',
    number: 7,
    name: '鐘樓與地下聖堂',
    shortName: '鐘樓聖堂',
    image: LOCATION_IMAGES.belltower,
    connections: ['attic', 'townhall', 'altar'],
    initialClues: (n) => n + 2,
    checkLabel: '3D6 總和 > 9 且擲出順子',
    diceCount: 3,
    col: 4,
    row: 1,
    captainForbidden: false,
  },
  altar: {
    id: 'altar',
    number: 8,
    name: '村郊祭壇',
    shortName: '村郊祭壇',
    image: LOCATION_IMAGES.altar,
    connections: ['inn', 'belltower'],
    initialClues: () => 0,
    checkLabel: '4D6 至少 3 粒數字相同（耗 2 線索）',
    diceCount: 4,
    col: 5,
    row: 2,
    captainForbidden: false,
  },
};

const LOCATION_ORDER = [
  'hospital', 'bakery', 'attic', 'townhall', 'mill', 'belltower', 'inn', 'altar'
];

// ================================
// 角色／身分辨認卡定義
// ================================
const ROLE_DEFS = {
  role_captain: {
    id: 'role_captain',
    name: '隊長',
    image: CARD_IMAGES.role_captain,
    goalSummary: '存活、推進結局 1，並於結算時猜測隊友身分。同地傷害由隊長承受且僅隊長可獲治療；禁入【聖堂樓閣】。',
  },
  role_investigator: {
    id: 'role_investigator',
    name: '清醒的調查員',
    image: CARD_IMAGES.role_investigator,
    goalSummary: '協助阻止大災難並推進故事結局 1。',
  },
  role_realist: {
    id: 'role_realist',
    name: '冷酷的現實主義者',
    image: CARD_IMAGES.role_realist,
    goalSummary: '遊戲結束時所有玩家存活（無人死亡），且總血量 ≥（人頭數 × 3）。',
  },
  role_cultist: {
    id: 'role_cultist',
    name: '古神的狂信徒',
    image: CARD_IMAGES.role_cultist,
    goalSummary: '遊戲結束前只要場上有任意一名調查員死亡（不論死因或最後傷害來源），即直接達成勝利要求。',
  },
  role_chronicler: {
    id: 'role_chronicler',
    name: '偏執的記錄者',
    image: CARD_IMAGES.role_chronicler,
    goalSummary: '第 3 階段自持至少 5 - ⌊人頭數/2⌋ 個線索，於【村郊祭壇】花費 1 AP 免擲骰帶著線索獨自逃離。',
  },
};

// 階段二身分辨認卡池（共 6 張）
const IDENTITY_POOL = [
  'role_investigator',
  'role_investigator',
  'role_investigator',
  'role_realist',
  'role_cultist',
  'role_chronicler',
];

// ================================
// 階段任務卡與結局卡定義
// ================================
const STAGE_DEFS = {
  1: {
    stage: 1,
    name: '階段一・故事起始：8 月 16 日的異兆',
    image: CARD_IMAGES.stage_1,
    shortObjective: (n) => `累積並上繳 ${n * 2} 線索以離開醫院，再讓非隊長全員（1人局為自己）前往【聖堂樓閣】推進階段二。`,
  },
  2: {
    stage: 2,
    name: '階段二・閣樓低語與分歧',
    image: CARD_IMAGES.stage_2,
    shortObjective: (n) => `非隊長玩家秘密抽取身分辨認卡；全隊累積 ${n * 2} 線索並於【聖心市立醫院】獻上線索推進階段三。`,
  },
  3: {
    stage: 3,
    name: '階段三・瘋癲的奉獻典禮',
    image: CARD_IMAGES.stage_3,
    shortObjective: () => '前往【村郊祭壇】，花費 1 AP 並消耗 2 線索擲 4D6（至少 3 粒相同）阻止典禮以達成結局 1。',
  },
};

const ENDING_DEFS = {
  1: {
    ending: 1,
    name: '結局 1：深淵邊緣的倖存',
    image: CARD_IMAGES.ending_1,
  },
  2: {
    ending: 2,
    name: '結局 2：失控的狂宴與沉沒',
    image: CARD_IMAGES.ending_2,
  },
};

// ================================
// 共同牌庫卡牌定義（完整 49 張；1 人局排除幫助卡為 37 張）
// ================================
const CARD_DEFS = {
  // --- 骰子調整卡（12 張）---
  dice_intuition: {
    id: 'dice_intuition',
    name: '微調直覺',
    category: 'dice',
    categoryLabel: '骰子調整卡',
    count: 4,
    timing: 'roll',
    image: CARD_IMAGES.dice_intuition,
    summary: '擲骰結算時，將任意 1 粒骰子點數 +1 或 -1（1～6 封頂或循環）。',
  },
  dice_double: {
    id: 'dice_double',
    name: '雙重校準',
    category: 'dice',
    categoryLabel: '骰子調整卡',
    count: 3,
    timing: 'roll',
    image: CARD_IMAGES.dice_double,
    summary: '擲骰結算時，選擇 2 粒骰子各 +1 點（上限 6）。',
  },
  dice_flip: {
    id: 'dice_flip',
    name: '命運翻轉',
    category: 'dice',
    categoryLabel: '骰子調整卡',
    count: 3,
    timing: 'roll',
    image: CARD_IMAGES.dice_flip,
    summary: '重擲 1 粒骰子，或將任意 1 粒骰子翻面至相對面（1↔6、2↔5、3↔4）。',
  },
  dice_allin: {
    id: 'dice_allin',
    name: '孤注一擲',
    category: 'dice',
    categoryLabel: '骰子調整卡',
    count: 2,
    timing: 'roll',
    image: CARD_IMAGES.dice_allin,
    summary: '承受 1 點傷害（同地由隊長承受），所有骰子點數各 +1（上限 6）。',
  },

  // --- 自身行動與生存卡（15 張）---
  self_deep_heal: {
    id: 'self_deep_heal',
    name: '深度治療劑',
    category: 'self',
    categoryLabel: '行動與生存卡',
    count: 2,
    timing: 'action',
    image: CARD_IMAGES.self_deep_heal,
    summary: '回復自己 2 點生命（與隊長同地時改由隊長接受治療）。',
  },
  self_sedative: {
    id: 'self_sedative',
    name: '鎮靜藥劑',
    category: 'self',
    categoryLabel: '行動與生存卡',
    count: 3,
    timing: 'action',
    image: CARD_IMAGES.self_sedative,
    summary: '回復自己 1 點生命（與隊長同地時改由隊長接受治療）。',
  },
  self_adrenaline: {
    id: 'self_adrenaline',
    name: '腎上腺素爆發',
    category: 'self',
    categoryLabel: '行動與生存卡',
    count: 4,
    timing: 'action',
    image: CARD_IMAGES.self_adrenaline,
    summary: '本回合額外獲得 +1 AP。',
  },
  self_calm_search: {
    id: 'self_calm_search',
    name: '冷靜搜查',
    category: 'self',
    categoryLabel: '行動與生存卡',
    count: 3,
    timing: 'action',
    image: CARD_IMAGES.self_calm_search,
    summary: '從共同牌庫額外抽 1 張牌（受手牌上限限制）。',
  },
  self_shortcut: {
    id: 'self_shortcut',
    name: '暗巷捷徑',
    category: 'self',
    categoryLabel: '行動與生存卡',
    count: 3,
    timing: 'action',
    image: CARD_IMAGES.self_shortcut,
    summary: '本回合移動不消耗 AP，且無視 1 次地點移動限制（隊長禁入【聖堂樓閣】除外）。',
  },

  // --- 幫助卡牌（12 張，1 人局不加入）---
  help_firstaid: {
    id: 'help_firstaid',
    name: '幫助卡牌・急救包',
    category: 'help',
    categoryLabel: '幫助卡',
    count: 3,
    timing: 'action',
    requiresTarget: true,
    image: CARD_IMAGES.help_firstaid,
    summary: '指定任意 1 名玩家回復 2 點生命（若與隊長同地，改由隊長承受治療）。',
  },
  help_support: {
    id: 'help_support',
    name: '幫助卡牌・臨場支援',
    category: 'help',
    categoryLabel: '幫助卡',
    count: 3,
    timing: 'roll',
    image: CARD_IMAGES.help_support,
    summary: '指定正在擲骰的 1 名玩家，使其本次總和 +2 或 -2，或重擲 1 粒骰子。',
  },
  help_burden: {
    id: 'help_burden',
    name: '幫助卡牌・分擔重擔',
    category: 'help',
    categoryLabel: '幫助卡',
    count: 2,
    timing: 'action',
    requiresTarget: true,
    image: CARD_IMAGES.help_burden,
    summary: '指定任意 1 名玩家，使其本回合（或下回合）獲得 +1 AP。',
  },
  help_guide: {
    id: 'help_guide',
    name: '幫助卡牌・引路同行',
    category: 'help',
    categoryLabel: '幫助卡',
    count: 2,
    timing: 'action',
    requiresTarget: true,
    image: CARD_IMAGES.help_guide,
    summary: '指定任意 1 名玩家，使其本回合（或下回合）移動至相鄰地點不消耗 AP。',
  },
  help_awaken: {
    id: 'help_awaken',
    name: '幫助卡牌・清醒喚醒',
    category: 'help',
    categoryLabel: '幫助卡',
    count: 1,
    timing: 'action',
    requiresTarget: true,
    image: CARD_IMAGES.help_awaken,
    summary: '指定任意 1 名玩家，使其從共同牌庫額外抽 1 張牌。',
  },
  help_dispel: {
    id: 'help_dispel',
    name: '幫助卡牌・破除幻覺',
    category: 'help',
    categoryLabel: '幫助卡',
    count: 1,
    timing: 'action',
    requiresTarget: true,
    image: CARD_IMAGES.help_dispel,
    summary: '指定任意 1 名玩家，使其下一項弱點卡效果無效，或立刻解除 1 項負面行動限制。',
  },

  // --- 弱點卡（10 張，抽到立即亮出並生效）---
  weak_burn: {
    id: 'weak_burn',
    name: '體內灼燒幻覺',
    category: 'weakness',
    categoryLabel: '弱點卡',
    count: 2,
    timing: 'immediate',
    image: CARD_IMAGES.weak_burn,
    summary: '立即受到 1 點傷害（同地由隊長承受），並棄掉 1 張隨機手牌。',
  },
  weak_vision: {
    id: 'weak_vision',
    name: '視線扭曲',
    category: 'weakness',
    categoryLabel: '弱點卡',
    count: 1,
    timing: 'immediate',
    image: CARD_IMAGES.weak_vision,
    summary: '本回合內進行搜證擲骰時，檢定條件增加 2 點難度。',
  },
  weak_lockdown: {
    id: 'weak_lockdown',
    name: '封鎖與戒嚴',
    category: 'weakness',
    categoryLabel: '弱點卡',
    count: 2,
    timing: 'immediate',
    image: CARD_IMAGES.weak_lockdown,
    summary: '本輪所有玩家移動至【村郊祭壇】需額外消耗 1 AP。',
  },
  weak_hysteria: {
    id: 'weak_hysteria',
    name: '弱點・集體歇斯底里',
    category: 'weakness',
    categoryLabel: '弱點卡',
    count: 1,
    timing: 'immediate',
    image: CARD_IMAGES.weak_hysteria,
    summary: '場上目前血量最高的玩家受到 1 點傷害（與隊長同地改由隊長承受）。',
  },
  weak_ergot: {
    id: 'weak_ergot',
    name: '弱點・麥角與夢魔',
    category: 'weakness',
    categoryLabel: '弱點卡',
    count: 2,
    timing: 'immediate',
    image: CARD_IMAGES.weak_ergot,
    summary: '所有存活玩家須棄掉 1 張手牌（無手牌者改受 1 點傷害，同地由隊長承受）。',
  },
  weak_abyss: {
    id: 'weak_abyss',
    name: '弱點・深淵回響',
    category: 'weakness',
    categoryLabel: '弱點卡',
    count: 2,
    timing: 'immediate',
    image: CARD_IMAGES.weak_abyss,
    summary: '若已有玩家抽取身分辨認卡，則已抽身分卡者本回合減少 1 AP；尚未抽卡前改為抽牌者受 1 點傷害。',
  },
};

const PLAYER_COLORS = ['#c59b5f', '#7fa1b5', '#b56c65', '#7e9f7c'];

if (typeof module !== 'undefined' && module.exports) {
  const exportedDefs = {
    SCENE_IMAGES,
    CARD_IMAGE_LOCALE_PATHS,
    UI_ASSET_IMAGES,
    LOCATION_IMAGES,
    CARD_IMAGES,
    LOCATION_DEFS,
    LOCATION_ORDER,
    ROLE_DEFS,
    IDENTITY_POOL,
    STAGE_DEFS,
    ENDING_DEFS,
    CARD_DEFS,
    PLAYER_COLORS,
  };
  if (typeof globalThis !== 'undefined') {
    Object.assign(globalThis, exportedDefs);
  }
  module.exports = exportedDefs;
}
