/**
 * 《1951：被詛咒的麵包》（1951: The Cursed Bread）
 * 完整三語系 i18n 字典與即時切換管理器（zh-Hant / zh-Hans / en）
 *
 * - 支援繁體中文（zh-Hant，預設）、簡體中文（zh-Hans）、英文（en）
 * - 透過 localStorage('cursed_bread_locale') 記憶玩家選擇
 * - 切換語言時即時更新 <html lang>、classList、document.title、所有資料定義、介面、說明書與 Log，不重置對局進度
 * - 保留 39 張繁體卡圖原圖不變，預留 CARD_IMAGE_LOCALE_PATHS 依語系切換卡圖資料夾（預設自動 fallback 回原圖）
 */

const I18N = (() => {
  const STORAGE_KEY = 'cursed_bread_locale';
  const SUPPORTED_LOCALES = ['zh-Hant', 'zh-Hans', 'en'];

  const DEFAULT_SEAT_NAMES = {
    'zh-Hant': ['艾倫', '克萊兒', '馬修', '蘇菲'],
    'zh-Hans': ['艾伦', '克莱儿', '马修', '苏菲'],
    en: ['Alain', 'Claire', 'Mathieu', 'Sophie'],
  };

  // =========================================================================
  // 領域資料三語字典（地點 8、身分 5、階段 3、結局 2、牌庫卡牌 21、稱號徽章 8）
  // =========================================================================
  const DOMAIN = {
    'zh-Hant': {
      locations: {
        hospital: {
          name: '聖心市立醫院',
          shortName: '市立醫院',
          checkLabel: '3D6 總和 ≥ 11',
          effectDesc: '起點地點。檢定：3D6 總和 ≥ 11。成功獲 1 線索（階段一全隊每累積 2 線索為隊長回 1 HP）；失敗受 1 傷。',
        },
        attic: {
          name: '聖堂樓閣',
          shortName: '聖堂樓閣',
          checkLabel: '3D6 擲出一對且總和 ≤ 15',
          effectDesc: '多人局隊長禁入。檢定：3D6 擲出一對且總和 ≤ 15。成功獲 1 線索並抽 1 牌；失敗棄 1 手牌。',
        },
        bakery: {
          name: '聖母廣場與老麵包坊',
          shortName: '老麵包坊',
          checkLabel: '3D6 總和 ≥ 12（或順子）',
          effectDesc: '檢定：3D6 總和 ≥ 12 或順子。成功獲 1 線索（擲出 6-6-6 或超出門檻 4 點以上額外多 1 線索）；失敗受 1 傷。',
        },
        mill: {
          name: '隆河河畔水車磨坊',
          shortName: '水車磨坊',
          checkLabel: '3D6 總和 ≥ 14',
          effectDesc: '檢定：3D6 總和 ≥ 14。成功獲 1 線索（總和 > 15 額外獲得 +1 AP）；失敗受 1 傷。',
        },
        inn: {
          name: '河畔旅店與秘密閣樓',
          shortName: '河畔旅店',
          checkLabel: '3D6 擲出一對且總和 > 10',
          effectDesc: '檢定：3D6 擲出一對且總和 > 10。成功獲 1 線索，並檢視牌庫頂 2 張牌（1 保留、1 棄掉）；失敗受 1 傷。',
        },
        townhall: {
          name: '鎮公所與電報室',
          shortName: '鎮公所',
          checkLabel: '3D6 三粒相同，或總和 > 15',
          effectDesc: '檢定：3D6 三粒相同或總和 > 15。成功獲 1 線索並分配 2 點治療給任意隊友；失敗全員受 1 傷（同地由隊長承傷）。',
        },
        belltower: {
          name: '鐘樓與地下聖堂',
          shortName: '鐘樓聖堂',
          checkLabel: '3D6 總和 > 9 且擲出順子',
          effectDesc: '檢定：3D6 總和 > 9 且擲出順子。成功獲 1 線索，二選一「本回合免費移動」或「治療 1 傷」；失敗受 1 傷。',
        },
        altar: {
          name: '村郊祭壇',
          shortName: '村郊祭壇',
          checkLabel: '4D6 至少 3 粒數字相同（耗 2 線索）',
          effectDesc: '終局地點（線索 0）。階段三花費 1 AP 與 2 線索擲 4D6，至少 3 粒數字相同即阻止典禮推進結局 1；失敗線索不退還。',
        },
      },
      roles: {
        role_captain: {
          name: '隊長',
          goalSummary: '存活、推進結局 1，並於結算時猜測隊友身分。同地傷害由隊長承受且僅隊長可獲治療；禁入【聖堂樓閣】。',
        },
        role_investigator: {
          name: '清醒的調查員',
          goalSummary: '協助阻止大災難並推進故事結局 1。',
        },
        role_realist: {
          name: '冷酷的現實主義者',
          goalSummary: '遊戲結束時所有玩家存活（無人死亡），且總血量 ≥（人頭數 × 3）。',
        },
        role_cultist: {
          name: '古神的狂信徒',
          goalSummary: '遊戲結束前只要場上有任意一名調查員死亡（不論死因或最後傷害來源），即直接達成勝利要求。',
        },
        role_chronicler: {
          name: '偏執的記錄者',
          goalSummary: '第 3 階段自持至少 5 - ⌊人頭數/2⌋ 個線索，於【村郊祭壇】花費 1 AP 免擲骰帶著線索獨自逃離。',
        },
      },
      stages: {
        1: {
          name: '階段一・故事起始：8 月 16 日的異兆',
          kicker: '✦ 第一章・故事啟程 ✦',
          shortObjective: (n) => `累積並上繳 ${n * 2} 線索以離開醫院，再讓非隊長全員（1人局為自己）前往【聖堂樓閣】推進階段二。`,
        },
        2: {
          name: '階段二・閣樓低語與分歧',
          kicker: '✦ 第二章・信仰的裂痕 ✦',
          shortObjective: (n) => `非隊長玩家秘密抽取身分辨認卡；全隊累積 ${n * 2} 線索並於【聖心市立醫院】獻上線索推進階段三。`,
        },
        3: {
          name: '階段三・瘋癲的奉獻典禮',
          kicker: '✦ 第三章・瘋癲的奉獻典禮 ✦',
          shortObjective: () => '前往【村郊祭壇】，花費 1 AP 並消耗 2 線索擲 4D6（至少 3 粒相同）阻止典禮以達成結局 1。',
        },
      },
      endings: {
        1: {
          name: '結局 1：深淵邊緣的倖存',
          kicker: '✦ 終章・黎明微光 ✦',
          codexDesc: '成功阻止奉獻典禮的倖存結局',
          defaultReason: '祭壇奉獻典禮已被成功阻止。',
        },
        2: {
          name: '結局 2：失控的狂宴與沉沒',
          kicker: '✦ 終章・深淵降臨 ✦',
          codexDesc: '災難失控或牌庫耗盡的沉沒結局',
          defaultReason: '小鎮陷入不可逆轉的麥角狂熱與深淵。',
        },
      },
      cards: {
        cardBack: { name: '共同牌庫牌背', categoryLabel: '牌背', summary: '1951 哥德風格共同牌庫與身分卡卡背。' },
        dice_intuition: { name: '微調直覺', categoryLabel: '骰子調整卡', summary: '擲骰結算時，將任意 1 粒骰子點數 +1 或 -1（1～6 循環）。' },
        dice_double: { name: '雙重校準', categoryLabel: '骰子調整卡', summary: '擲骰結算時，選擇 2 粒骰子各 +1 點（上限 6）。' },
        dice_flip: { name: '命運翻轉', categoryLabel: '骰子調整卡', summary: '重擲 1 粒骰子，或將任意 1 粒骰子翻面至相對面（1↔6、2↔5、3↔4）。' },
        dice_allin: { name: '孤注一擲', categoryLabel: '骰子調整卡', summary: '承受 1 點傷害（同地由隊長承受），所有骰子點數各 +1（上限 6）。' },
        self_deep_heal: { name: '深度治療劑', categoryLabel: '行動與生存卡', summary: '回復自己 2 點生命（與隊長同地時改由隊長接受治療）。' },
        self_sedative: { name: '鎮靜藥劑', categoryLabel: '行動與生存卡', summary: '回復自己 1 點生命（與隊長同地時改由隊長接受治療）。' },
        self_adrenaline: { name: '腎上腺素爆發', categoryLabel: '行動與生存卡', summary: '本回合額外獲得 +1 AP。' },
        self_calm_search: { name: '冷靜搜查', categoryLabel: '行動與生存卡', summary: '從共同牌庫額外抽 1 張牌（受手牌上限限制）。' },
        self_shortcut: { name: '暗巷捷徑', categoryLabel: '行動與生存卡', summary: '本回合移動不消耗 AP，且無視 1 次地點移動限制（隊長禁入【聖堂樓閣】除外）。' },
        help_firstaid: { name: '幫助卡牌・急救包', categoryLabel: '幫助卡', summary: '指定任意 1 名玩家回復 2 點生命（若與隊長同地，改由隊長承受治療）。' },
        help_support: { name: '幫助卡牌・臨場支援', categoryLabel: '幫助卡', summary: '指定正在擲骰的 1 名玩家，使其本次總和 +2 或 -2，或重擲 1 粒骰子。' },
        help_burden: { name: '幫助卡牌・分擔重擔', categoryLabel: '幫助卡', summary: '指定任意 1 名玩家，使其本回合（或下回合）獲得 +1 AP。' },
        help_guide: { name: '幫助卡牌・引路同行', categoryLabel: '幫助卡', summary: '指定任意 1 名玩家，使其本回合（或下回合）移動至相鄰地點不消耗 AP。' },
        help_awaken: { name: '幫助卡牌・清醒喚醒', categoryLabel: '幫助卡', summary: '指定任意 1 名玩家，使其從共同牌庫額外抽 1 張牌。' },
        help_dispel: { name: '幫助卡牌・破除幻覺', categoryLabel: '幫助卡', summary: '指定任意 1 名玩家，使其下一項弱點卡效果無效，或立刻解除 1 項負面行動限制。' },
        weak_burn: { name: '體內灼燒幻覺', categoryLabel: '弱點卡', summary: '立即受到 1 點傷害（同地由隊長承受），並棄掉 1 張隨機手牌。' },
        weak_vision: { name: '視線扭曲', categoryLabel: '弱點卡', summary: '本回合內進行搜證擲骰時，檢定條件增加 2 點難度。' },
        weak_lockdown: { name: '封鎖與戒嚴', categoryLabel: '弱點卡', summary: '本輪所有玩家移動至【村郊祭壇】需額外消耗 1 AP。' },
        weak_hysteria: { name: '弱點・集體歇斯底里', categoryLabel: '弱點卡', summary: '場上目前血量最高的玩家受到 1 點傷害（與隊長同地改由隊長承受）。' },
        weak_ergot: { name: '弱點・麥角與夢魔', categoryLabel: '弱點卡', summary: '所有存活玩家須棄掉 1 張手牌（無手牌者改受 1 點傷害，同地由隊長承受）。' },
        weak_abyss: { name: '弱點・深淵回響', categoryLabel: '弱點卡', summary: '若已有玩家抽取身分辨認卡，則已抽身分卡者本回合減少 1 AP；尚未抽卡前改為抽牌者受 1 點傷害。' },
      },
      badges: {
        default: { title: '無畏調查員', reason: '勇敢直面 1951 河谷迷霧與未知異變' },
        captain: { title: '鋼鐵隊長', reason: '以血肉扛起隊伍重擔，守護同伴前行' },
        miracle: { title: '奇蹟之手', reason: '在關鍵命運檢定中擲出扭轉乾坤的奇蹟' },
        cultist: { title: '深淵低語者', reason: '在暗處見證災厄降臨，達成古神的血色條件' },
        realist: { title: '冷酷精算師', reason: '理性控血、保全全員性命全身而退' },
        chronicler: { title: '孤獨的抄寫員', reason: '攜帶禁忌證據獨自逃離受詛咒的村莊' },
        clues: { title: '燈火引路人', reason: '全隊獲取最多線索，撥開小鎮重重迷霧' },
        healer: { title: '守望醫者', reason: '全隊最多次治療與支援，穩住眾人防線' },
      },
    },

    'zh-Hans': {
      locations: {
        hospital: {
          name: '圣心市立医院',
          shortName: '市立医院',
          checkLabel: '3D6 总和 ≥ 11',
          effectDesc: '起点地点。检定：3D6 总和 ≥ 11。成功获 1 线索（阶段一全队每累积 2 线索为队长回 1 HP）；失败受 1 伤。',
        },
        attic: {
          name: '圣堂楼阁',
          shortName: '圣堂楼阁',
          checkLabel: '3D6 掷出一对且总和 ≤ 15',
          effectDesc: '多人局队长禁入。检定：3D6 掷出一对且总和 ≤ 15。成功获 1 线索并抽 1 牌；失败弃 1 手牌。',
        },
        bakery: {
          name: '圣母广场与老面包坊',
          shortName: '老面包坊',
          checkLabel: '3D6 总和 ≥ 12（或顺子）',
          effectDesc: '检定：3D6 总和 ≥ 12 或顺子。成功获 1 线索（掷出 6-6-6 或超出门槛 4 点以上额外多 1 线索）；失败受 1 伤。',
        },
        mill: {
          name: '隆河河畔水车磨坊',
          shortName: '水车磨坊',
          checkLabel: '3D6 总和 ≥ 14',
          effectDesc: '检定：3D6 总和 ≥ 14。成功获 1 线索（总和 > 15 额外获得 +1 AP）；失败受 1 伤。',
        },
        inn: {
          name: '河畔旅店与秘密阁楼',
          shortName: '河畔旅店',
          checkLabel: '3D6 掷出一对且总和 > 10',
          effectDesc: '检定：3D6 掷出一对且总和 > 10。成功获 1 线索，并检视牌库顶 2 张牌（1 保留、1 弃掉）；失败受 1 伤。',
        },
        townhall: {
          name: '镇公所与电报室',
          shortName: '镇公所',
          checkLabel: '3D6 三粒相同，或总和 > 15',
          effectDesc: '检定：3D6 三粒相同或总和 > 15。成功获 1 线索并分配 2 点治疗给任意队友；失败全员受 1 伤（同地由队长承伤）。',
        },
        belltower: {
          name: '钟楼与地下圣堂',
          shortName: '钟楼圣堂',
          checkLabel: '3D6 总和 > 9 且掷出顺子',
          effectDesc: '检定：3D6 总和 > 9 且掷出顺子。成功获 1 线索，二选一「本回合免费移动」或「治疗 1 伤」；失败受 1 伤。',
        },
        altar: {
          name: '村郊祭坛',
          shortName: '村郊祭坛',
          checkLabel: '4D6 至少 3 粒数字相同（耗 2 线索）',
          effectDesc: '终局地点（线索 0）。阶段三花费 1 AP 与 2 线索掷 4D6，至少 3 粒数字相同即阻止典礼推进结局 1；失败线索不退还。',
        },
      },
      roles: {
        role_captain: {
          name: '队长',
          goalSummary: '存活、推进结局 1，并于结算时猜测队友身份。同地伤害由队长承受且仅队长可获治疗；禁入【圣堂楼阁】。',
        },
        role_investigator: {
          name: '清醒的调查员',
          goalSummary: '协助阻止大灾难并推进故事结局 1。',
        },
        role_realist: {
          name: '冷酷的现实主义者',
          goalSummary: '游戏结束时所有玩家存活（无人死亡），且总血量 ≥（人数 × 3）。',
        },
        role_cultist: {
          name: '古神的狂信徒',
          goalSummary: '游戏结束前只要场上有任意一名调查员死亡（不论死因或最后伤害来源），即直接达成胜利要求。',
        },
        role_chronicler: {
          name: '偏执的记录者',
          goalSummary: '第 3 阶段自持至少 5 - ⌊人数/2⌋ 个线索，于【村郊祭坛】花费 1 AP 免掷骰带着线索独自逃离。',
        },
      },
      stages: {
        1: {
          name: '阶段一・故事起始：8 月 16 日的异兆',
          kicker: '✦ 第一章・故事启程 ✦',
          shortObjective: (n) => `累积并上缴 ${n * 2} 线索以离开医院，再让非队长全员（1人局为自己）前往【圣堂楼阁】推进阶段二。`,
        },
        2: {
          name: '阶段二・阁楼低语与分歧',
          kicker: '✦ 第二章・信仰的裂痕 ✦',
          shortObjective: (n) => `非队长玩家秘密抽取身份辨认卡；全队累积 ${n * 2} 线索并于【圣心市立医院】献上线索推进阶段三。`,
        },
        3: {
          name: '阶段三・疯癫的奉献典礼',
          kicker: '✦ 第三章・疯癫的奉献典礼 ✦',
          shortObjective: () => '前往【村郊祭坛】，花费 1 AP 并消耗 2 线索掷 4D6（至少 3 粒相同）阻止典礼以达成结局 1。',
        },
      },
      endings: {
        1: {
          name: '结局 1：深渊边缘的幸存',
          kicker: '✦ 终章・黎明微光 ✦',
          codexDesc: '成功阻止奉献典礼的幸存结局',
          defaultReason: '祭坛奉献典礼已被成功阻止。',
        },
        2: {
          name: '结局 2：失控的狂宴与沉没',
          kicker: '✦ 终章・深渊降临 ✦',
          codexDesc: '灾难失控或牌库耗尽的沉没结局',
          defaultReason: '小镇陷入不可逆转的麦角狂热与深渊。',
        },
      },
      cards: {
        cardBack: { name: '共同牌库牌背', categoryLabel: '牌背', summary: '1951 哥特风格共同牌库与身份卡卡背。' },
        dice_intuition: { name: '微调直觉', categoryLabel: '骰子调整卡', summary: '掷骰结算时，将任意 1 粒骰子点数 +1 或 -1（1～6 循环）。' },
        dice_double: { name: '双重校准', categoryLabel: '骰子调整卡', summary: '掷骰结算时，选择 2 粒骰子各 +1 点（上限 6）。' },
        dice_flip: { name: '命运翻转', categoryLabel: '骰子调整卡', summary: '重掷 1 粒骰子，或将任意 1 粒骰子翻面至相对面（1↔6、2↔5、3↔4）。' },
        dice_allin: { name: '孤注一掷', categoryLabel: '骰子调整卡', summary: '承受 1 点伤害（同地由队长承受），所有骰子点数各 +1（上限 6）。' },
        self_deep_heal: { name: '深度治疗剂', categoryLabel: '行动与生存卡', summary: '回复自己 2 点生命（与队长同地时改由队长接受治疗）。' },
        self_sedative: { name: '镇静药剂', categoryLabel: '行动与生存卡', summary: '回复自己 1 点生命（与队长同地时改由队长接受治疗）。' },
        self_adrenaline: { name: '肾上腺素爆发', categoryLabel: '行动与生存卡', summary: '本回合额外获得 +1 AP。' },
        self_calm_search: { name: '冷静搜查', categoryLabel: '行动与生存卡', summary: '从共同牌库额外抽 1 张牌（受手牌上限限制）。' },
        self_shortcut: { name: '暗巷捷径', categoryLabel: '行动与生存卡', summary: '本回合移动不消耗 AP，且无视 1 次地点移动限制（队长禁入【圣堂楼阁】除外）。' },
        help_firstaid: { name: '帮助卡牌・急救包', categoryLabel: '帮助卡', summary: '指定任意 1 名玩家回复 2 点生命（若与队长同地，改由队长承受治疗）。' },
        help_support: { name: '帮助卡牌・临场支援', categoryLabel: '帮助卡', summary: '指定正在掷骰的 1 名玩家，使其本次总和 +2 或 -2，或重掷 1 粒骰子。' },
        help_burden: { name: '帮助卡牌・分担重担', categoryLabel: '帮助卡', summary: '指定任意 1 名玩家，使其本回合（或下回合）获得 +1 AP。' },
        help_guide: { name: '帮助卡牌・引路同行', categoryLabel: '帮助卡', summary: '指定任意 1 名玩家，使其本回合（或下回合）移动至相邻地点不消耗 AP。' },
        help_awaken: { name: '帮助卡牌・清醒唤醒', categoryLabel: '帮助卡', summary: '指定任意 1 名玩家，使其从共同牌库额外抽 1 张牌。' },
        help_dispel: { name: '帮助卡牌・破除幻觉', categoryLabel: '帮助卡', summary: '指定任意 1 名玩家，使其下一项弱点卡效果无效，或立刻解除 1 项负面行动限制。' },
        weak_burn: { name: '体内灼烧幻觉', categoryLabel: '弱点卡', summary: '立即受到 1 点伤害（同地由队长承受），并弃掉 1 张随机手牌。' },
        weak_vision: { name: '视线扭曲', categoryLabel: '弱点卡', summary: '本回合内进行搜证掷骰时，检定条件增加 2 点难度。' },
        weak_lockdown: { name: '封锁与戒严', categoryLabel: '弱点卡', summary: '本轮所有玩家移动至【村郊祭坛】需额外消耗 1 AP。' },
        weak_hysteria: { name: '弱点・集体歇斯底里', categoryLabel: '弱点卡', summary: '场上目前血量最高的玩家受到 1 点伤害（与队长同地改由队长承受）。' },
        weak_ergot: { name: '弱点・麦角与梦魇', categoryLabel: '弱点卡', summary: '所有存活玩家须弃掉 1 张手牌（无手牌者改受 1 点伤害，同地由队长承受）。' },
        weak_abyss: { name: '弱点・深渊回响', categoryLabel: '弱点卡', summary: '若已有玩家抽取身份辨认卡，则已抽身份卡者本回合减少 1 AP；尚未抽卡前改为抽牌者受 1 点伤害。' },
      },
      badges: {
        default: { title: '无畏调查员', reason: '勇敢直面 1951 河谷迷雾与未知异变' },
        captain: { title: '钢铁队长', reason: '以血肉扛起队伍重担，守护同伴前行' },
        miracle: { title: '奇迹之手', reason: '在关键命运检定中掷出扭转乾坤的奇迹' },
        cultist: { title: '深渊低语者', reason: '在暗处见证灾厄降临，达成古神的血色条件' },
        realist: { title: '冷酷精算师', reason: '理性控血、保全全员性命全身而退' },
        chronicler: { title: '孤独的抄写员', reason: '携带禁忌证据独自逃离受诅咒的村庄' },
        clues: { title: '灯火引路人', reason: '全队获取最多线索，拨开小镇重重迷雾' },
        healer: { title: '守望医者', reason: '全队最多次治疗与支援，稳住众人防线' },
      },
    },

    en: {
      locations: {
        hospital: {
          name: 'Sacré-Cœur Municipal Hospital',
          shortName: 'Hospital',
          checkLabel: '3D6 Sum ≥ 11',
          effectDesc: 'Starting location. Check: 3D6 sum ≥ 11. Pass: +1 Clue (Stage I: every 2 team Clues heals Captain +1 HP). Fail: take 1 dmg.',
        },
        attic: {
          name: 'Sanctum Loft',
          shortName: 'Sanctum Loft',
          checkLabel: '3D6 Pair & Sum ≤ 15',
          effectDesc: 'Captain forbidden (multiplayer). Check: 3D6 pair & sum ≤ 15. Pass: +1 Clue & draw 1 card. Fail: discard 1 card.',
        },
        bakery: {
          name: 'Notre-Dame Square & Old Bakery',
          shortName: 'Old Bakery',
          checkLabel: '3D6 Sum ≥ 12 (or Straight)',
          effectDesc: 'Check: 3D6 sum ≥ 12 or straight. Pass: +1 Clue (+1 bonus Clue on 6-6-6 or exceeding threshold by 4+). Fail: take 1 dmg.',
        },
        mill: {
          name: 'Rhône Riverside Watermill',
          shortName: 'Watermill',
          checkLabel: '3D6 Sum ≥ 14',
          effectDesc: 'Check: 3D6 sum ≥ 14. Pass: +1 Clue (bonus +1 AP if sum > 15). Fail: take 1 dmg.',
        },
        inn: {
          name: 'Riverside Inn & Secret Attic',
          shortName: 'Riverside Inn',
          checkLabel: '3D6 Pair & Sum > 10',
          effectDesc: 'Check: 3D6 pair & sum > 10. Pass: +1 Clue, peek top 2 deck cards (keep 1, discard 1). Fail: take 1 dmg.',
        },
        townhall: {
          name: 'Town Hall & Telegraph Office',
          shortName: 'Town Hall',
          checkLabel: '3D6 Trips or Sum > 15',
          effectDesc: 'Check: 3D6 three-of-a-kind or sum > 15. Pass: +1 Clue & distribute 2 HP healing anywhere. Fail: all take 1 dmg (Captain absorbs co-located).',
        },
        belltower: {
          name: 'Bell Tower & Crypt',
          shortName: 'Bell Tower',
          checkLabel: '3D6 Sum > 9 & Straight',
          effectDesc: 'Check: 3D6 sum > 9 & straight. Pass: +1 Clue & choose Free Move this turn OR Heal 1 HP. Fail: take 1 dmg.',
        },
        altar: {
          name: 'Village Outskirts Altar',
          shortName: 'Outskirts Altar',
          checkLabel: '4D6 At Least 3 Matching (2 Clues)',
          effectDesc: 'Finale site (0 Clues). Stage III: spend 1 AP + 2 Clues to roll 4D6 (3+ matching triggers Ending 1). Clues are not refunded on fail.',
        },
      },
      roles: {
        role_captain: {
          name: 'Captain',
          goalSummary: 'Survive, achieve Ending 1, and deduce allies’ identities at endgame. Absorbs all co-located damage & healing; barred from Sanctum Loft.',
        },
        role_investigator: {
          name: 'Lucid Investigator',
          goalSummary: 'Halt the ergot madness and achieve Ending 1.',
        },
        role_realist: {
          name: 'Cold Realist',
          goalSummary: 'End the game with every investigator alive and total team HP ≥ (Players × 3).',
        },
        role_cultist: {
          name: 'Cultist of the Old God',
          goalSummary: 'Wins immediately if any investigator dies before game end, regardless of the cause or final source of damage.',
        },
        role_chronicler: {
          name: 'Paranoid Chronicler',
          goalSummary: 'In Stage III, hold at least 5 - ⌊Players/2⌋ Clues at the Outskirts Altar and spend 1 AP to flee alone with no roll.',
        },
      },
      stages: {
        1: {
          name: 'Stage I · The Omen of August 16',
          kicker: '✦ ACT I · THE OMEN ✦',
          shortObjective: (n) => `Gather & submit ${n * 2} Clues to leave the Hospital, then gather all non-Captain investigators (or solo) at Sanctum Loft.`,
        },
        2: {
          name: 'Stage II · Whispers & Schism',
          kicker: '✦ ACT II · FRACTURED FAITH ✦',
          shortObjective: (n) => `Non-Captain players draw Secret Identity Cards. Gather ${n * 2} team Clues and deliver them at the Hospital to unlock Stage III.`,
        },
        3: {
          name: 'Stage III · The Mad Offering Ritual',
          kicker: '✦ ACT III · THE MAD RITUAL ✦',
          shortObjective: () => 'Travel to the Outskirts Altar, spend 1 AP & 2 Clues, and roll 4D6 (3+ matching) to stop the ritual for Ending 1.',
        },
      },
      endings: {
        1: {
          name: 'Ending 1: Survival on the Abyss Edge',
          kicker: '✦ FINALE · PALE DAWN ✦',
          codexDesc: 'Ritual halted — the survivors endure at dawn',
          defaultReason: 'The offering ritual at the altar was thwarted.',
        },
        2: {
          name: 'Ending 2: Runaway Feast & Submersion',
          kicker: '✦ FINALE · THE ABYSS RISES ✦',
          codexDesc: 'Catastrophe unleashed or deck exhausted',
          defaultReason: 'The village succumbed to ergot delirium and the abyss.',
        },
      },
      cards: {
        cardBack: { name: 'Shared Deck Card Back', categoryLabel: 'Card Back', summary: '1951 Gothic shared deck & secret identity card back.' },
        dice_intuition: { name: 'Subtle Intuition', categoryLabel: 'Dice Modifier', summary: 'During a roll, adjust any 1 die by +1 or -1 (wraps 1↔6).' },
        dice_double: { name: 'Dual Calibration', categoryLabel: 'Dice Modifier', summary: 'During a roll, increase any 2 dice by +1 each (max 6).' },
        dice_flip: { name: 'Twist of Fate', categoryLabel: 'Dice Modifier', summary: 'Reroll 1 die, or flip any 1 die to its opposite face (1↔6, 2↔5, 3↔4).' },
        dice_allin: { name: 'Desperate Gamble', categoryLabel: 'Dice Modifier', summary: 'Take 1 damage (Captain absorbs if co-located) to increase all dice by +1 (max 6).' },
        self_deep_heal: { name: 'Deep Restorative', categoryLabel: 'Action & Survival', summary: 'Heal yourself for 2 HP (redirects to Captain if co-located).' },
        self_sedative: { name: 'Sedative Vial', categoryLabel: 'Action & Survival', summary: 'Heal yourself for 1 HP (redirects to Captain if co-located).' },
        self_adrenaline: { name: 'Adrenaline Surge', categoryLabel: 'Action & Survival', summary: 'Gain +1 AP this turn.' },
        self_calm_search: { name: 'Composed Search', categoryLabel: 'Action & Survival', summary: 'Draw 1 extra card from the shared deck (respects hand limit).' },
        self_shortcut: { name: 'Back-Alley Shortcut', categoryLabel: 'Action & Survival', summary: 'Movement costs 0 AP this turn and ignores 1 location restriction (except Captain barred from Sanctum Loft).' },
        help_firstaid: { name: 'Support · First-Aid Kit', categoryLabel: 'Support Card', summary: 'Choose any investigator to heal 2 HP (redirects to Captain if co-located).' },
        help_support: { name: 'Support · Field Assist', categoryLabel: 'Support Card', summary: 'Target a rolling investigator: modify total by +2 / -2, or reroll 1 die.' },
        help_burden: { name: 'Support · Shared Burden', categoryLabel: 'Support Card', summary: 'Choose any investigator to gain +1 AP this turn (or next turn).' },
        help_guide: { name: 'Support · Guided Path', categoryLabel: 'Support Card', summary: 'Choose any investigator to move for 0 AP this turn (or next turn).' },
        help_awaken: { name: 'Support · Lucid Awakening', categoryLabel: 'Support Card', summary: 'Choose any investigator to draw 1 extra card from the shared deck.' },
        help_dispel: { name: 'Support · Dispel Illusion', categoryLabel: 'Support Card', summary: 'Shield any investigator from their next Weakness Card, or cleanse 1 active affliction.' },
        weak_burn: { name: 'Burning Hallucination', categoryLabel: 'Weakness Card', summary: 'Immediately take 1 damage (Captain absorbs if co-located) and discard 1 random card.' },
        weak_vision: { name: 'Distorted Vision', categoryLabel: 'Weakness Card', summary: 'Search roll difficulty increases by +2 for the rest of this turn.' },
        weak_lockdown: { name: 'Martial Lockdown', categoryLabel: 'Weakness Card', summary: 'Moving to the Outskirts Altar costs +1 extra AP for all players this round.' },
        weak_hysteria: { name: 'Weakness · Mass Hysteria', categoryLabel: 'Weakness Card', summary: 'The investigator with the highest current HP takes 1 damage (Captain absorbs if co-located).' },
        weak_ergot: { name: 'Weakness · Ergot & Nightmares', categoryLabel: 'Weakness Card', summary: 'Every living investigator discards 1 card (those with empty hands take 1 damage instead).' },
        weak_abyss: { name: 'Weakness · Echo of the Abyss', categoryLabel: 'Weakness Card', summary: 'If Identity Cards have been dealt, bearers lose 1 AP; otherwise the drawer takes 1 damage.' },
      },
      badges: {
        default: { title: 'Fearless Sleuth', reason: 'Faced the 1951 Rhône mist and eldritch horrors' },
        captain: { title: 'Iron Captain', reason: 'Shouldered the team’s wounds and led through the dark' },
        miracle: { title: 'Hand of Fate', reason: 'Rolled a decisive miracle on a fateful check' },
        cultist: { title: 'Abyss Whisperer', reason: 'Witnessed blood spilled in the shadows for the Old God' },
        realist: { title: 'Cold Actuary', reason: 'Preserved every investigator’s life with calculated poise' },
        chronicler: { title: 'Lone Chronicler', reason: 'Escaped the cursed village alone with forbidden records' },
        clues: { title: 'Lantern Bearer', reason: 'Uncovered the most Clues to pierce the village fog' },
        healer: { title: 'Watchful Medic', reason: 'Provided the most healing and support to hold the line' },
      },
    },
  };

  // =========================================================================
  // 介面、說明書、彈窗與日誌三語字典
  // =========================================================================
  const STRINGS = {
    'zh-Hant': {
      'doc.title': '1951：被詛咒的麵包 — 1951: The Cursed Bread',
      'game.title': '1951：被詛咒的麵包',
      'game.titleEnSub': '1951: The Cursed Bread',
      'game.dateline': '1951 年 8 月 16 日 • PONT-SAINT-ESPRIT',
      'game.taglineLine1': '法國河谷小鎮麥角異變 × 克蘇魯暗黑調查桌遊',
      'game.taglineLine2': '在狂亂與猜忌吞噬整座村莊之前，找出真相並阻止祭壇典禮',
      'game.ctaStart': '調查開始',
      'game.footnote': '支援 1～4 人單機輪流（Hotseat）與真人／智能 AI 混合對戰',
      'game.preloadDone': '✦ 全部 {total} 張高清卡圖已預載就緒',
      'game.preloadLoading': '正在預載卡圖至記憶體 {loaded} / {total}…',

      'audio.aria': '音訊設定',
      'audio.bgmOnTitle': '🎵 配樂開',
      'audio.bgmOffTitle': '🎵 配樂關',
      'audio.ambOnTitle': '環境開',
      'audio.ambOffTitle': '環境關',
      'audio.sfxOnTitle': '🔊 音效開',
      'audio.sfxOffTitle': '🔇 靜音中',
      'audio.bgmOnSetup': '🎵 配樂',
      'audio.bgmOffSetup': '🎵 關樂',
      'audio.ambOnSetup': '環境',
      'audio.ambOffSetup': '關景',
      'audio.sfxOnSetup': '🔊 音效',
      'audio.sfxOffSetup': '🔇 靜音',
      'audio.bgmTipOn': '開啟背景配樂（BGM）',
      'audio.bgmTipOff': '關閉背景配樂（BGM）',
      'audio.ambTipOn': '開啟場景環境底噪（Ambience）',
      'audio.ambTipOff': '關閉場景環境底噪（Ambience）',
      'audio.muteTipOn': '開啟全部音訊',
      'audio.muteTipOff': '總靜音（全部音軌）',

      'setup.subtitle': '五位身懷隱秘的調查員即將踏入河谷小鎮。',
      'setup.manualBtn': '遊戲說明書',
      'setup.backTitle': '← 返回封面',
      'setup.codexChip': '瀏覽 39 張原卡圖鑑',
      'setup.codexArtworkTip': '點擊瀏覽 5 張角色原卡與全套 39 張卡牌圖鑑',
      'setup.ribbonText': '五位調查員：隊長・清醒的調查員・偏執的記錄者・古神的狂信徒・冷酷的現實主義者',
      'setup.panelTitle': '對戰與角色設定',
      'setup.stepCount': '1. 調查員人數',
      'setup.countUnit': '{n} 人局',
      'setup.stepSeats': '2. 席次設定（真人／AI 與唯一隊長）',
      'setup.playerPlaceholder': '玩家 {n}',
      'setup.human': '真人',
      'setup.ai': 'AI',
      'setup.soloHumanTip': '1 人局固定為真人調查員',
      'setup.captainBtn': '隊長 (8HP)',
      'setup.captainTip': '隊長：8 HP、同地承傷與治療、多人局禁入聖堂樓閣（全隊固定 1 名）',
      'setup.memberBtn': '其他調查員 (6HP)',
      'setup.memberDisabledTip': '全隊至少且只能有 1 名隊長；請點選其他座位的「隊長」以轉移',
      'setup.mixSolo': '1 真人（隊長：{capName}，8 HP） ｜ 共同牌庫 37 張（無幫助卡） ｜ 第 1 次抽乾觸發結局 2',
      'setup.mixMulti': '{humanCount} 真人 + {aiCount} AI  |  隊長：{capName}（8 HP，禁入聖堂樓閣） |  共同牌庫 49 張  |  第 {exhaust} 次抽乾觸發結局 2',
      'setup.allAiTip': '提示：目前為全 AI 觀戰局，可隨時將任一座位切回【真人】。',
      'setup.ctaIgnite': '點亮提燈・正式開始遊戲',

      'codex.kicker': 'CARD ARCHIVE • 1951 實卡圖鑑',
      'codex.titleCount': '{label}（{count} 張）',
      'codex.close': '✕ 關閉',
      'codex.closeBtn': '關閉圖鑑',
      'codex.zoomHint': '（點擊任意卡面可放大並左右翻閱高清原圖與多語說明）',
      'codex.cat.roles': '人物／身分卡',
      'codex.cat.rolesDesc': '1 位公開隊長與 4 種階段二秘密抽取的身分辨認卡（各自擁有獨立勝利條件）',
      'codex.cat.locations': '地點卡牌',
      'codex.cat.locationsDesc': '1951 年河谷小鎮 8 大探索與終局地點，各具專屬 3D6 / 4D6 檢定條件與獎懲',
      'codex.cat.story': '階段與結局卡',
      'codex.cat.storyDesc': '三段主線劇情任務卡與兩大結局分支卡，達成條件時全體翻開推進',
      'codex.cat.actions': '行動／調整／幫助卡',
      'codex.cat.actionsDesc': '共同牌庫核心手牌：骰子調整卡（4 種）、生存行動卡（5 種）與多人局幫助卡（6 種）',
      'codex.cat.weakness': '弱點卡牌',
      'codex.cat.weaknessDesc': '抽到時強制立即亮出並生效，不佔手牌上限、不可棄掉規避，結算後進棄牌堆',
      'codex.badge.publicCap': '公開隊長',
      'codex.badge.secretId': '秘密身分',
      'codex.badge.start': '起點',
      'codex.badge.finale': '終局',
      'codex.badge.forbid': '隊長禁入',
      'codex.badge.explore': '探索',
      'codex.badge.stage': '階段 {n}',
      'codex.badge.ending': '結局 {n}',
      'codex.badge.dice': '調骰 ×{n}',
      'codex.badge.help': '幫助 ×{n}',
      'codex.badge.self': '生存 ×{n}',
      'codex.badge.weak': '弱點 ×{n}',

      'top.teamClues': '團隊線索：',
      'top.submitClues': '📜 上繳線索',
      'top.round': '第 {n} 輪',
      'top.lockdown': '⛓️ 封鎖戒嚴',
      'top.subtitle': 'THE CURSED BREAD · DIGITAL TABLETOP',
      'top.chapterTip': '已解鎖章節（點擊隨時回看原圖）',
      'top.stageZoomTip': '點擊放大檢視階段任務卡',
      'top.manualTip': '開啟調查員手冊・遊戲說明書',
      'top.restartTip': '設定與重開新局',
      'top.restartConfirm': '確定要放棄目前進度並回到對戰設定面板嗎？',

      'rail.captainTag': '(隊長)',
      'rail.roleCaptain': '隊長',
      'rail.roleInvestigator': '調查員',
      'rail.roleAiInvestigator': 'AI 調查員',
      'rail.hand': '手牌',
      'rail.dead': '✕ 已陣亡',
      'rail.escaped': '✦ 已逃離',
      'rail.aiActing': '🤖 行動中',
      'rail.fastForward': '⏩ 快轉',
      'rail.yourTurn': '★ 輪到你的回合',
      'rail.turnBanner': '✦ 輪到你的回合 ✦',

      'map.stageTag': '階段 {n}',
      'map.stage1Clues': '離院線索 <strong>{cur}/{need}</strong>',
      'map.stage1Attic': '樓閣集合 <strong>{cur}/{need}</strong>',
      'map.stage2Clues': '醫院獻索 <strong>{cur}/{need}</strong>',
      'map.stage3Altar': '祭壇 4D6',
      'map.finale': '終局地點',
      'map.forbid': '隊長禁入',
      'map.dropped': '掉落 +{n}',
      'map.freeMove': '免費移',
      'map.moveTip': '點擊移動至【{name}】（消耗 {cost} AP）；點 🔍 或右鍵放大',
      'map.zoomTip': '【{name}】點擊或右鍵放大檢視',

      'tray.title': '骰盅',
      'tray.altarBtn': '4D6 祭壇檢定',
      'tray.searchBtn': '3D6 搜證檢定',
      'tray.clickTip': '點擊骰盅立即擲骰檢定',
      'tray.jackpotBadge': '{player} [6,6,6] ✨王炸！3 個 6 · 直接通過檢定',
      'tray.jackpotShort': '✨王炸',
      'tray.passShort': '✅成功',
      'tray.failShort': '❌失敗',
      'tray.deckTitle': '共同牌庫',
      'tray.deckEmpty': '牌庫已空',
      'tray.deckMeta': '({count} 張・抽乾 {cur}/{max})',
      'tray.deckZoom': '共同牌庫（剩餘 {count} 張）',
      'tray.discardTitle': '棄牌堆',
      'tray.discardEmpty': '尚無棄牌',
      'tray.discardMeta': '({count} 張)',
      'tray.discardTopZoom': '棄牌堆頂：{name}',
      'tray.viewDiscards': '檢視',

      'dock.hp': '生命值:',
      'dock.ap': '行動力:',
      'dock.clues': '持有線索:',
      'dock.hand': '手牌',
      'dock.showHand': '👁️ 顯示',
      'dock.hideHand': '🙈 遮牌',
      'dock.statusShield': '🛡️ 護盾',
      'dock.statusFreeMove': '🏃 免費移',
      'dock.statusIgnore': '🗝️ 無視×{n}',
      'dock.statusVision': '👁️ 扭曲+2',
      'dock.statusApPen': '🌀 -{n}AP',
      'dock.idTitle': '身分辨認卡',
      'dock.idCapCard': '隊長角色卡',
      'dock.idBackCard': '身分辨認卡（牌背）',
      'dock.idHoldPeek': '按住秘密查看',
      'dock.idPublicCap': '公開隊長',
      'dock.idAiSecret': 'AI 秘密身分',
      'dock.idStage2': '階段二抽取',
      'dock.idModalTip': '開啟秘密身分確認視窗',

      'act.move': '【移動】',
      'act.search': '【搜證擲骰】',
      'act.altar': '【祭壇檢定】',
      'act.submit1': '【上繳線索】',
      'act.submit2': '【醫院獻索】',
      'act.pickup': '【拾取線索】',
      'act.endTurn': '【結束回合】',
      'act.free': '免費',
      'act.altarCost': '(1AP+2索)',
      'act.clueCost': '({n} 索)',
      'act.unavail': '不可用',
      'act.quota': '本回合出牌 <strong>{cur}/3</strong>（不耗 AP）',
      'act.rAi': 'AI回合',
      'act.rLeaveHosp': '需先離院',
      'act.rNoAp': 'AP不足',
      'act.rNoDest': '無可移地',
      'act.rUseAltar': '用祭壇檢定',
      'act.rEmpty': '已搜空',
      'act.rNoDrop': '無掉落',
      'act.rStage3': '限階段三',
      'act.rCond': '條件未足',
      'act.tipAi': '目前為 AI 行動回合',
      'act.tipLeaveHosp': '須先於醫院累積並上繳 {need} 個線索才能離開',
      'act.tipNoApMove': 'AP 不足（移動需 1 AP）',
      'act.tipNoDestAttic': '聖堂樓閣隊長禁入或無其他可前往地點',
      'act.tipNoDest': '目前無可前往地點',
      'act.tipUseAltar': '村郊祭壇請使用「祭壇檢定」',
      'act.tipNoClues': '此地點線索已搜空',
      'act.tipNoAp': 'AP 不足（需 1 AP）',
      'act.tipNoDrop': '目前地點無死亡隊友掉落線索',
      'act.tipStage3': '須推進至階段三才可進行祭壇檢定',
      'act.tipNeedAltar': '須先移動至【村郊祭壇】',
      'act.tipEndBlocked': '請先完成目前彈窗或等待 AI 結束回合',
      'act.tipEndReady': '結束本回合並輪到下一位調查員',
      'act.tipMoveTargets': '點擊版圖金框地點前往：{targets}',
      'act.toastPickLoc': '🚶 請直接點擊版圖上金框亮起的相鄰地點移動（可前往：{targets}）',
      'act.toastFastForward': '⏩ 已略過此 AI 動畫，快速完成本回合行動…',

      'hand.play': '打出',
      'hand.rollOnly': '擲骰用',
      'hand.aiEmpty': 'AI 目前無手牌',
      'hand.hidden': '手牌已遮蔽（防同螢幕偷看）',
      'hand.revealBtn': '顯示「{name}」手牌（{count} 張）',
      'hand.empty': '目前沒有手牌。',
      'hand.detailHint': '滑鼠移過或點擊任意手牌檢視完整效果說明（原圖支援點擊／右鍵放大）',

      'weak.obsKicker': '⚠️ 弱點牌展示通知',
      'weak.obsDrew': '<strong>{name}</strong> 抽到了【{card}】',
      'weak.obsShielded': '🛡️ 已由【破除幻覺】護盾抵銷本次弱點效果！',
      'weak.obsDefault': '立即生效並置入棄牌堆。',
      'weak.modalBanner': '⚠️ 弱點牌觸發 • CURSED WEAKNESS',
      'weak.drawer': '抽牌者：{name}',
      'weak.source': '來源：{source}',
      'weak.ruleNote': '抽到強制立即生效・不佔手牌上限與出牌額度・結算後進棄牌堆。',
      'weak.shieldNote': '🛡️ 「{name}」身上有【破除幻覺】護盾，確認後將自動抵銷此弱點效果！',
      'weak.confirm': '確認',

      'clue.gatheredBanner': '<strong>任務線索已籌集</strong>（已獻上 {count} 個線索）',
      'clue.reqTitle': '隊友線索 索取要求',
      'clue.reqQuestion': '隊友尋求 <strong>{amt}</strong> 個線索以推進任務，<br/>是否提供？',
      'clue.reqInitiator': '發起者：<strong>{name}</strong>',
      'clue.reqDonor': '請求對象：<strong>{name}</strong>（持有 {clues} 索）',
      'clue.reqStep': '第 {cur} / {total} 位隊友確認',
      'clue.reqAiWait': '「{name}」正依據自身立場評估是否交出線索…',
      'clue.accept': '接受',
      'clue.decline': '拒絕',
      'clue.cancel': '取消請求',
      'clue.declinedReason': '已婉拒提供',
      'clue.declinedToast': '✋「{name}」拒絕提供線索，可改向其他隊友求助或取消推進。',
      'clue.submitDesc': '請分配各玩家上繳的線索數（合計須剛好為 <strong>{needed}</strong> 個）。',
      'clue.submitAskNote': '✦ 若動用其他隊友線索，將逐一向該隊友送出「線索索取要求」，經對方同意才會扣除並飛入進度條。',
      'clue.held': '（持有 {clues}）',
      'clue.initiatorTag': '・發起者',
      'clue.declinedTag': '・本輪已拒絕',
      'clue.allocated': '目前已分配：<strong>{cur} / {needed}</strong>',
      'clue.btnAskTeammates': '向隊友提出索取要求',
      'clue.btnConfirmSubmit': '確認獻上線索',

      'roll.altarTitle': '祭壇 4D6 檢定',
      'roll.searchTitle': '3D6 搜證檢定',
      'roll.roller': '檢定者：',
      'roll.jackpotHeadline': '✨ 王炸！3 個 6 · 直接通過檢定',
      'roll.sumVerdict': '目前總和：{total}{bonus} — {status}',
      'roll.rawBonus': '（骰面 {raw} {sign}{bonus}）',
      'roll.passText': '✅ 達成檢定條件！',
      'roll.failText': '❌ 未達檢定條件',
      'roll.condLabel': '條件：{cond}',
      'roll.jackpotBonusLine': '✨ 王炸 6-6-6 生效！結算時額外直接獲 1 線索並抽 1 牌！',
      'roll.appliedMods': '已套用調整：{mods}',
      'roll.aiIntervenePrompt': '你有【幫助卡牌・臨場支援】可介入本次 AI 擲骰（+2 / -2 / 重擲），或不介入讓 AI 自行結算：',
      'roll.humanModPrompt': '是否打出骰子調整卡或隊友【臨場支援】？（本回合已主動出牌 {used}/3）',
      'roll.noCards': '目前沒有可用的骰子調整卡或幫助支援卡。',
      'roll.btnUse': '使用',
      'roll.btnSupport': '{name}支援',
      'roll.btnAiContinue': '不介入，讓 AI 決定並結算',
      'roll.btnResolveJackpot': '確認最終結果（王炸直接通過）',
      'roll.btnResolvePass': '確認最終結果（成功結算）',
      'roll.btnResolveFail': '確認最終結果（失敗結算）',
      'roll.draftIntuition': '<strong>【{name}】</strong>請先點選上方 <strong>1 粒骰子</strong>，再決定 +1 或 -1：',
      'roll.draftPickDie': '請選骰',
      'roll.draftDouble': '<strong>【{name}】</strong>請點選上方 <strong>1～2 粒骰子</strong> 各 +1（上限 6）：',
      'roll.draftDoubleBtn': '套用 +1（已選 {n} 粒）',
      'roll.draftFlip': '<strong>【{name}】</strong>請點選上方 <strong>1 粒骰子</strong>，選擇翻相對面或重擲：',
      'roll.draftFlipOpp': '翻相對面（{from} → {to}）',
      'roll.draftFlipReroll': '重擲此粒骰子',
      'roll.draftAllin': '<strong>【{name}】</strong>承受 1 點傷害（同地由隊長承受），所有骰子各 +1（上限 6）：',
      'roll.draftAllinBtn': '確認孤注一擲（全骰 +1）',
      'roll.draftSupport': '<strong>【{name}】</strong>（由 {owner} 打出）：選擇總和 +2、-2，或點選 1 粒骰子重擲：',
      'roll.draftSupPlus2': '本次總和 +2',
      'roll.draftSupMinus2': '本次總和 -2',
      'roll.draftSupReroll': '重擲第 #{n} 粒',
      'roll.draftSupPick': '先點上方骰子再重擲',
      'roll.cancelDraft': '取消',
      'roll.aiRibbonPass': '✅ 過關',
      'roll.aiRibbonFail': '❌ 未達',
      'roll.aiSupKicker': '⚡ 可插隊支援 AI 擲骰',
      'roll.aiSupJackpot': '✨ 王炸通過',
      'roll.aiSupPass': '✅ 達標',
      'roll.aiSupFail': '❌ 未達',
      'roll.aiSupHolder': '持牌支援者：',
      'roll.aiSupPlus2': '總和 +2',
      'roll.aiSupMinus2': '總和 -2',
      'roll.aiSupReroll': '重擲 #{n}',
      'roll.aiSupSkip': '略過不支援，讓 AI 繼續 →',

      'modal.close': '關閉',
      'modal.cancel': '取消',
      'modal.back': '返回',
      'modal.continue': '繼續調查',
      'modal.zoomArt': '🔍 放大原圖',
      'modal.discardTitle': '🃏 棄牌堆一覽（共 {n} 張，由最新排列）',
      'modal.handoffTitle': '本機輪流交接',
      'modal.handoffDesc': '目前手牌已自動遮蔽。<br/>請將裝置交給 <strong style="color:{color};font-size:16px;">{name}</strong>。',
      'modal.handoffBtn': '我是 {name}・展開手牌開始回合',
      'modal.ergotTitle': '🌾 弱點・麥角與夢魔：請選擇棄牌',
      'modal.ergotDesc': '請 <strong style="color:{color};">{name}</strong> 選擇 1 張手牌棄入棄牌堆：',
      'modal.ergotBtn': '棄掉此牌',
      'modal.innTitle': '🗝️ 河畔旅店秘密閣樓：檢視牌庫頂',
      'modal.innDesc': '「{name}」搜證成功！請選擇 <strong>1 張保留</strong>（其餘棄掉；若保留弱點卡將立即生效）：',
      'modal.innKeep': '保留【{card}】',
      'modal.thTitle': '🏛️ 鎮公所與電報室：分配治療',
      'modal.thRemain': '剩餘 <strong>{n}</strong> 點',
      'modal.thDesc': '請選擇要治療的隊友（可分配給不同地點的隊友；若目標與隊長同地，依規則改由隊長獲得治療）：',
      'modal.thSkip': '放棄剩餘治療',
      'modal.btTitle': '🔔 鐘樓與地下聖堂：搜證獎勵',
      'modal.btDesc': '「{name}」已獲得 1 個線索，請從以下兩項額外獎勵中擇一：',
      'modal.btMove': '🏃 本回合移動不消耗 AP',
      'modal.btHeal': '💚 治療 1 點傷害（與隊長同地改由隊長承受治療）',
      'modal.excessTitle': '結束階段：手牌超過上限',
      'modal.excessRemain': '尚須棄掉 <strong>{n}</strong> 張',
      'modal.excessDesc': '請「{name}」選擇要棄入棄牌堆的手牌（目前手牌 {cur} / 上限 {max}）：',
      'modal.excessBtn': '棄掉',
      'modal.targetTitle': '🤝 使用【{card}】',
      'modal.targetPrompt': '選擇目標玩家：',
      'modal.targetShield': '🛡️ {name}（施加弱點護盾）',
      'modal.targetCleanse': '✨ {name}（立刻解除負面限制）',
      'modal.peekTitle': '🎭 秘密查看身分',
      'modal.peekDesc': '請選擇要查看身分的真人玩家（AI 隊友的秘密身分將於遊戲結束時揭曉）：',
      'modal.peekCapTag': '（公開身分：隊長）',
      'modal.peekSecretTag': '（秘密身分辨認卡）',
      'modal.peekWaitTag': '（階段二才抽身分）',
      'modal.peekConfirmTitle': '確認觀看身分',
      'modal.peekConfirmDesc': '即將翻開 <strong style="color:{color};">{name}</strong> 的身分卡。<br/>請確認周圍沒有其他玩家正在看螢幕！',
      'modal.peekRevealBtn': '翻開我的身分卡',
      'modal.peekOf': '🎭 {name} 的身分',
      'modal.peekChroniclerNote': '目前你持有 <strong>{clues}</strong> 個線索（本局逃離門檻：<strong>{need}</strong> 個，需於第 3 階段抵達【村郊祭壇】並花費 1 AP）。',
      'modal.peekEscapeBtn': '🏃‍♂️ 消耗 1 AP 帶著 {clues} 個線索獨自逃離！（揭露身分並達成個人勝利）',
      'modal.peekEscapeConfirm': '確定要立刻揭露【偏執的記錄者】身分，帶走手上全部線索並獨自逃離嗎？',
      'modal.peekNotYet': '尚未進入階段二，非隊長玩家將於抵達【聖堂樓閣】觸發階段二後自動秘密抽取身分辨認卡。',
      'modal.peekHideBtn': '蓋上身分卡並返回',

      'end.flipBtn': '揭曉身分與本局數據明細',
      'end.capGuessTitle': '👑 隊長最終推理：請「{name}」猜測隊友的真實身分',
      'end.capGuessDesc': '選擇完畢後點擊鎖定，即刻揭曉全體玩家的身分辨認卡與個人勝利結果。',
      'end.escapedTag': '（已逃離）',
      'end.deadTag': '（已陣亡）',
      'end.lockGuesses': '鎖定猜測並揭曉全體身分',
      'end.outcomesHeading': '玩家身分揭曉、個人稱號與本局數據明細',
      'end.noRole': '未抽取身分',
      'end.featJackpot': '✨ 王炸 6-6-6 ×{n}',
      'end.featAltar': '🕯️ 祭壇檢定成功',
      'end.verdictWin': '★ 勝利',
      'end.verdictLose': '未達成',
      'end.highlightTag': '✦ 本局亮點',
      'end.highlightTip': '達成勝利條件且本局綜合表現最為突出',
      'end.hpClueLine': '剩餘 HP {hp}/{maxHp}・終局手持線索 {clues}',
      'end.statClues': '🔍 線索',
      'end.statDmg': '🩸 承傷',
      'end.statSup': '🩹 支援',
      'end.statCards': '🃏 出牌',
      'end.backTitle': '返回封面',
      'end.playAgain': '返回設定・再來一局',

      'lb.close': '✕ 關閉（ESC）',
      'lb.prev': '上一張（←）',
      'lb.next': '下一張（→）',

      'manual.masthead': '調查員手冊 · 遊戲說明書',
      'manual.close': '關閉',
      'manual.compactLeft': '📄 30 秒速查',
      'manual.compactRight': '📑 規則詳解',
      'manual.tab.quickstart': '快速上手',
      'manual.tab.clues': '線索與拒絕',
      'manual.tab.weakness': '弱點展示',
      'manual.tab.full': '完整條文',
      'manual.escHint': 'ESC 或點擊暗角關閉',
      'manual.leftTitle': '30 秒速查 · 核心流程',
      'manual.step1': '1. 移動探索',
      'manual.step2': '2. 擲骰檢定',
      'manual.step3': '3. 收集線索',
      'manual.step4': '4. 推進階段',
      'manual.locCardCap': '地點卡牌',
      'manual.adjCardCap': '調整卡',
      'manual.stage1Cap': '階段一：故事起始',
      'manual.tipSticky': '<strong>提示：</strong>合作搜集線索，在牌庫耗盡前完成階段目標。',
      'manual.deckTitle': '卡牌配置：{total} 張卡牌',
      'manual.deckMeta': '目前 {n} 人局：{deck} 張共同牌庫 · 第 {exhaust} 次抽乾結局 2',
      'manual.qsHead': '快速上手指南',
      'manual.qsReadySetup': '關閉本手冊後，即可點擊下方【點亮提燈 · 正式開始遊戲】踏入 1951 河谷小鎮。',
      'manual.qsReadyGame': '目前對局進行中，關閉本手冊即可無縫繼續你的行動與檢定。',
      'manual.qsLi1': '<strong>行動點與移動：</strong>每回合預設 <b>{ap} AP</b>；移動至箭頭相鄰地點、搜證檢定、拾取掉落線索各耗 1 AP；主動出牌不耗 AP（每回合上限 {plays} 張）。',
      'manual.qsLi2': '<strong>3D6 搜證與調整卡：</strong>擲出 3D6 後，僅在真人持有可用調整卡／幫助卡時開啟確認視窗，調整完畢即結算；<strong>3 個 6（王炸）最高優先級直接通過檢定</strong>。',
      'manual.qsLi3': '<strong>隊長特權與限制：</strong>隊長擁有 <b>{capHp} HP</b>（一般調查員 <b>{invHp} HP</b>），與隊長同地時由隊長承受所有傷害並負責受療，但部分地點（如【{attic}】）<strong>隊長禁入</strong>。',
      'manual.qsLi4': '<strong>階段與結局：</strong>全隊合力達成階段卡目標並於【{altar}】以 4D6 阻止典禮；牌庫第 <b>{exhaust} 次</b>抽乾觸發【結局 2】。',
      'manual.qsChip1': '滿血手牌上限 {base} 張（每失 1 HP +1）',
      'manual.qsChip2': '王炸 6-6-6 直接通過檢定＋獲 1 線索＋抽 1 牌',
      'manual.qsChip3': '階段一／二各需 {req} 線索',
      'manual.cluesHead': '線索索取與隊友拒絕權',
      'manual.cluesLead': '當團隊累積線索達標（目前 {n} 人局每階段需 <b>{req} 個線索</b>），而發起推進者身上線索不足時，可向持有線索的隊友發起「線索索取要求」。',
      'manual.cluesAcceptTitle': '✦ 接受提供',
      'manual.cluesAcceptDesc': '隊友點擊「接受」後，金色放大鏡線索標記將飛向左上角團隊線索進度條並即時更新數值，全隊完成籌集即可推進劇情。',
      'manual.cluesDeclineTitle': '✦ 拒絕不扣資源',
      'manual.cluesDeclineDesc': '隊友有完全拒絕權！點擊「拒絕」<strong>絕不扣除該隊友任何線索</strong>，視窗立即關閉並可改向其他隊友求助或取消推進。',
      'manual.cluesIsoTitle': '✦ 連線隔離與 AI 策略判斷',
      'manual.cluesIsoDesc': '索取通知僅送達被索取的隊友端，避免全場干擾。AI 隊友亦會依自身秘密身分獨立表態，絕不強行扣除。',
      'manual.weakHead': '弱點牌抽牌與展示規則',
      'manual.weakLead': '共同牌庫共含 <b>10 張弱點卡</b>（6 款）。抽到時強制立即亮出並生效，不佔手牌上限與出牌額度，結算後直接進棄牌堆。',
      'manual.weakDrawerTitle': '抽牌者本人（持有／觸發者）',
      'manual.weakDrawerDesc': '抽到弱點牌時，以置中聚焦彈窗呈現該弱點牌原圖、來源與結算效果，並提供 <b>「確認」</b> 按鈕；點擊確認結算後立即移除遮罩與 <code>pointer-events</code>。',
      'manual.weakObsTitle': '其他玩家與 AI 同步（非抽牌者）',
      'manual.weakObsDesc': '僅以側上角非阻斷式預覽通知展示「誰抽到了哪張弱點牌」與簡短效果，<strong>嚴禁顯示確認按鈕</strong>，約 4 秒後自動淡出，絕不卡回合。',
      'manual.weakNote': '弱點牌展示由獨立狀態 <code>weaknessReveal</code> 管理，與故事翻牌、線索索取及本手冊完全解耦。',
      'manual.fullHead': '完整遊戲說明書條文',
      'manual.fullSec1H': '一、遊戲背景與目標',
      'manual.fullSec1P': '1951 年 8 月 16 日，河谷小鎮（Pont-Saint-Esprit）爆發詭異病徵，五位身懷秘密的調查員踏入鎮內展開調查。玩家需透過移動、調查、籌集線索與推進階段揭開異狀源頭，同時應對弱點與牌庫耗盡帶來的危機。',
      'manual.fullSec2H': '二、遊戲元件與開局設定',
      'manual.fullSec2Li1': '<strong>角色與身分：</strong>隊長（{capHp} HP，禁入【{attic}】，同地代為承傷與唯一受療）、一般調查員（{invHp} HP）及四類秘密身分辨認卡（清醒的調查員×3、冷酷的現實主義者×1、古神的狂信徒×1、偏執的記錄者×1）。',
      'manual.fullSec2Li2': '<strong>卡牌組成：</strong>全套共 {total} 張實卡原圖；目前 {n} 人局使用 {deck} 張共同牌庫（1 人局排除 12 張幫助卡）。',
      'manual.fullSec2Li3': '<strong>人數與保密原則：</strong>支援 1–4 人自由搭配真人與 AI 並指定唯一隊長；手牌與身分辨認卡屬私人資訊，預設以牌背遮蔽。',
      'manual.fullSec3H': '三、回合流程與核心行動',
      'manual.fullSec3Li1': '<strong>回合開始：</strong>手牌未達上限（滿血 {base} 張，每損失 1 HP 上限 +1）時自動抽 1 張牌。',
      'manual.fullSec3Li2': '<strong>行動階段（預設 {ap} AP）：</strong>可移動至相鄰地點（1 AP）、3D6 搜證檢定（1 AP，擲出 3 個 6 王炸直接通過）、拾取掉落線索（1 AP）、祭壇 4D6 檢定（1 AP + 2 線索）或記錄者逃離（1 AP）；主動出牌不耗 AP，上限 {plays} 張／回合。',
      'manual.fullSec3Li3': '<strong>階段推進與 3D 翻牌：</strong>階段一上繳 {req} 線索離院並赴【{attic}】開啟階段二；階段二累積 {req} 線索回【{start}】獻上推進階段三；階段三於【{altar}】阻止典禮。',
      'manual.fullSec4H': '四、線索索取與拒絕權',
      'manual.fullSec4P': '推進任務缺少線索時可向隊友索取；接受後線索標記飛入團隊進度條，拒絕則不扣除任何資源並可改向其他隊友求助或取消推進。索取通知僅送達被索取者端，AI 亦依策略判斷而不硬扣。',
      'manual.fullSec5H': '五、弱點牌抽牌與展示規則',
      'manual.fullSec5P': '抽牌者本人於獨立層 <code>#weakness-root</code> 檢視弱點卡原圖、來源與效果並按「確認」完成結算；其他玩家與 AI 同步僅於 <code>#weakness-observer-root</code> 顯示非阻斷預覽通知（無確認鍵、約 4 秒自動清除、絕不卡回合）。',
      'manual.fullSec6H': '六、勝負與結局觸發',
      'manual.fullSec6Li1': '<strong>結局 1：</strong>階段三於【{altar}】消耗 2 線索與 1 AP 擲 4D6，至少 3 粒數字相同即阻止典禮。',
      'manual.fullSec6Li2': '<strong>結局 2：</strong>共同牌庫達抽乾上限（目前 {n} 人局為第 {exhaust} 次抽乾）、全員死亡或場上無線索可推進時立即觸發。',
      'manual.fullSec6Li3': '<strong>個人獨立勝利：</strong>現實主義者需全員存活且總血量 ≥ {realist}；狂信徒只要遊戲結束前場上有任意一名調查員死亡（不論死因或最後傷害來源）即直接達成勝利要求；記錄者需於階段三自持 ≥ {chronicler} 線索至祭壇耗 1 AP 獨自逃離。',
      'manual.constTitle': '【程式常數即時校對欄 · 目前 {n} 人局】',
      'manual.constAssets': '實卡原圖總數',
      'manual.constDeck': '共同牌庫張數',
      'manual.constHp': '初始血量（隊長／一般）',
      'manual.constAp': '回合 AP／出牌上限',
      'manual.constStageClue': '階段一／二線索門檻',
      'manual.constExhaust': '牌庫抽乾結局 2 次數',
      'manual.constChronicler': '記錄者逃離門檻',
      'manual.constRealist': '現實主義者總血量',
      'manual.unitCards': '{n} 張',
      'manual.unitClues': '{n} 線索',
      'manual.unitExhaust': '第 {n} 次抽乾',

      'roll.cond.jackpot': '王炸！3 個 6 · 直接通過檢定',
      'roll.cond.hospital': '總和 ≥ {target}{mod}',
      'roll.cond.attic': '擲出一對且總和 ≤ {maxSum}{mod}',
      'roll.cond.bakery': '總和 ≥ {target} 或順子{mod}',
      'roll.cond.mill': '總和 ≥ {target}{mod}',
      'roll.cond.inn': '擲出一對且總和 > {target}{mod}',
      'roll.cond.townhall': '三粒相同，或總和 > {target}{mod}',
      'roll.cond.belltower': '總和 > {target} 且擲出順子{mod}',
      'roll.cond.altar': '4D6 至少 3 粒數字相同',
      'roll.modPlus': '（含視線扭曲 +2）',
      'roll.modMinus': '（含視線扭曲 -2）',
      'roll.bonus.bakery': '觸發麵包坊獎勵：額外多獲 1 線索！',
      'roll.bonus.mill': '觸發磨坊獎勵：總和 > 15，額外獲得 +1 AP！',
      'roll.bonus.inn': '成功可檢視牌庫頂 2 張牌（1 保留、1 棄掉）',
      'roll.bonus.townhall': '成功可分配 2 點治療給任意地點的隊友',
      'roll.bonus.belltower': '成功可二選一：本回合免費移動 或 治療 1 傷',
      'roll.bonus.altar': '成功阻止奉獻典禮，推進結局 1！',

      'outcome.capWinGuess': '存活並成功推進結局 1！隊友身分猜測：{correct} / {total} 正確。',
      'outcome.capLoseGuess': '{reason}（隊友猜測：{correct}/{total}）。',
      'outcome.capDead': '隊長未能存活',
      'outcome.capNoEnd1': '未能達成結局 1',
      'outcome.capSoloWin': '成功存活並推進結局 1！',
      'outcome.capSoloDead': '隊長陣亡，未能達成勝利目標。',
      'outcome.capSoloEnd2': '未能阻止災難（結局 2）。',
      'outcome.invWin': '成功協助阻止災難，達成結局 1！',
      'outcome.invLose': '災難失控（結局 2），未能守住村莊。',
      'outcome.realistWin': '全員存活且總血量 {hp} ≥ {threshold}，全身而退！',
      'outcome.realistDead': '有隊員死亡，未能達成目標。',
      'outcome.realistLowHp': '總血量 {hp} 未達門檻 {threshold}，未能達成目標。',
      'outcome.cultistWin': '場上已有調查員陣亡（{names}），不論死因或最後傷害來源，【古神的狂信徒】直接達成勝利要求！',
      'outcome.cultistLose': '遊戲結束前場上無任何調查員陣亡，未能達成勝利要求。',
      'outcome.chronWin': '於第 3 階段成功在村郊祭壇帶著足夠線索獨自逃離！',
      'outcome.chronLose': '未能於第 3 階段在祭壇帶走至少 {need} 個線索逃離。',
      'outcome.noId': '尚未進入階段二抽取身分辨認卡，依團隊結局判定。',

      'net.tabLocal': '本機對戰（離線）',
      'net.tabOnline': '線上聯機',
      'net.titleOnlineCta': '線上聯機・開房／配對',
      'net.subPrivate': '私人開房',
      'net.subPublic': '公開房間',
      'net.subQuick': '快速配對',
      'net.yourName': '你的調查員暱稱',
      'net.createBtn': '建立私人房',
      'net.createPrivateBtn': '建立私人房',
      'net.createPublicBtn': '建立公開房',
      'net.joinCodeLabel': '輸入 6 碼房號加入',
      'net.joinPlaceholder': '輸入 6 碼房號（如 K7M9P2）',
      'net.joinBtn': '加入房間',
      'net.publicTitle': '公開等待房間（未滿員・未開局）',
      'net.publicRefresh': '重新整理',
      'net.publicLoading': '正在讀取公開房間…',
      'net.publicEmpty': '目前尚無公開等待房，點擊「快速配對」或「建立公開房」即可開場。',
      'net.publicJoinBtn': '加入',
      'net.publicHostBy': '房主：{host}',
      'net.roomTypePrivate': '私人房',
      'net.roomTypePublic': '公開房',
      'net.roomTypeQuick': '快速配對房',
      'net.quickBtn': '快速配對隊友',
      'net.quickDesc': '優先配入同語言（{lang}）且未滿員的公開等待房；若無合適房間，自動建立新公開房進入等待。',
      'net.quickWaiting': '正在配對 {lang} 隊友… 已等待 {sec} 秒（剩餘 {left} 秒後可由 AI 接管空位開局）',
      'net.quickWaitReady': '已等待超過 30 秒且仍未滿員 — 可隨時點擊下方由 AI 接管空位直接開局！',
      'net.quickWaitNonHost': '正在等待隊友加入或房主（{host}）開局…（已等待 {sec} 秒）',
      'net.startAiFillBtn': '直接開局（空位由 AI 接管）',
      'net.cancelMatchBtn': '取消配對',
      'net.roomCodeLabel': '6 碼房間邀請碼',
      'net.copyCode': '複製房號',
      'net.copyLink': '複製邀請連結',
      'net.copied': '已複製！',
      'net.leaveRoom': '離開房間',
      'net.hostTag': '房主',
      'net.youTag': '你',
      'net.connectedTag': '已連線',
      'net.offlineTag': '斷線中',
      'net.aiSlotTag': '空位 · AI 接管',
      'net.startMatchBtn': '點亮提燈・全員開局',
      'net.waitHostHint': '等待房主（{host}）開始對局…空位將由伺服器 AI 自動接管。',
      'net.reconnectBanner': '偵測到未結束的房間 {code}（席位 {seat}）',
      'net.reconnectBtn': '斷線重連恢復席位',
      'net.dismissSession': '清除紀錄',
      'net.wsLabel': 'WS 後端網址',
      'net.wsPlaceholder': '填入已部署的 wss:// 後端網址（如 wss://...workers.dev/ws）',
      'net.wsSave': '套用',
      'net.wsSavedToast': '✓ 後端網址已儲存，正在連線大廳…',
      'net.unconfiguredTitle': '請先填入已部署的 wss:// 後端網址',
      'net.unconfiguredDesc': '靜態網頁（如 GitHub Pages）不提供 WebSocket 後端。請在下方填入 Cloudflare Workers / PartyKit 的 wss:// 網址並點擊「套用」，或切換至本機模式遊玩。',
      'net.switchLocalBtn': '切換至本機離線模式',
      'net.statusConnected': '即時同步中',
      'net.statusConnecting': '連線中…',
      'net.statusReconnecting': '斷線重連中…',
      'net.statusUnconfigured': '未設定後端網址',
      'net.statusOffline': '未連線（可離線單機遊玩）',
      'net.langBadge.zh-Hant': '繁',
      'net.langBadge.zh-Hans': '简',
      'net.langBadge.en': 'EN',
      'net.waitingTurn': '等待【{name}】行動中…',
      'net.leaveConfirm': '確定要離開線上房間嗎？（你的席位將交由伺服器 AI 接管）',
      'net.toastJoined': '🌐「{name}」加入了房間！',
      'net.toastReconnected': '🔄「{name}」已斷線重連並恢復席位！',
      'net.toastDisconnected': '⚠️「{name}」暫時斷線，等待重連中…',
      'net.toastAiTakeover': '🤖「{name}」暫離，已由伺服器 AI 接管。',
      'net.err.INVALID_ROOM_CODE': '請輸入 6 碼英數房間碼。',
      'net.err.ROOM_NOT_FOUND': '找不到該 6 碼房間（可能已關閉或輸入錯誤）。',
      'net.err.ROOM_ALREADY_EXISTS': '房號重複，請再試一次。',
      'net.err.ROOM_FULL': '該房間已滿員。',
      'net.err.ROOM_FULL_OR_STARTED': '該房間已開局且無空位。',
      'net.err.INVALID_SEAT_TOKEN': '席位驗證已過期，請重新加入房間。',
      'net.err.WS_URL_REQUIRED': '請先填入已部署的 wss:// 後端網址，或切換至本機模式。',
      'net.err.INVALID_WS_URL': '請輸入有效的 ws:// 或 wss:// 後端網址（不可填寫 github.io 靜態網址）。',
      'net.err.WS_CONNECT_FAILED': '無法連線至 WebSocket 伺服器，請檢查 wss:// 後端網址或切換至本機模式。',
      'net.err.WS_TIMEOUT': '連線逾時，請檢查 wss:// 後端網址設定。',
      'net.err.NOT_YOUR_TURN': '尚未輪到你的回合。',
      'net.err.NOT_WEAKNESS_DRAWER': '僅抽牌者本人可確認弱點卡。',
      'net.err.NOT_CLUE_DONOR': '僅被索取的隊友可回應此線索請求。',
    },

    'zh-Hans': {
      'doc.title': '1951：被诅咒的面包 — 1951: The Cursed Bread',
      'game.title': '1951：被诅咒的面包',
      'game.titleEnSub': '1951: The Cursed Bread',
      'game.dateline': '1951 年 8 月 16 日 • PONT-SAINT-ESPRIT',
      'game.taglineLine1': '法国河谷小镇麦角异变 × 克苏鲁暗黑调查桌游',
      'game.taglineLine2': '在狂乱与猜忌吞噬整座村庄之前，找出真相并阻止祭坛典礼',
      'game.ctaStart': '调查开始',
      'game.footnote': '支持 1～4 人单机轮流（Hotseat）与真人／智能 AI 混合对战',
      'game.preloadDone': '✦ 全部 {total} 张高清卡图已预载就绪',
      'game.preloadLoading': '正在预载卡图至内存 {loaded} / {total}…',

      'audio.aria': '音频设置',
      'audio.bgmOnTitle': '🎵 配乐开',
      'audio.bgmOffTitle': '🎵 配乐关',
      'audio.ambOnTitle': '环境开',
      'audio.ambOffTitle': '环境关',
      'audio.sfxOnTitle': '🔊 音效开',
      'audio.sfxOffTitle': '🔇 静音中',
      'audio.bgmOnSetup': '🎵 配乐',
      'audio.bgmOffSetup': '🎵 关乐',
      'audio.ambOnSetup': '环境',
      'audio.ambOffSetup': '关景',
      'audio.sfxOnSetup': '🔊 音效',
      'audio.sfxOffSetup': '🔇 静音',
      'audio.bgmTipOn': '开启背景配乐（BGM）',
      'audio.bgmTipOff': '关闭背景配乐（BGM）',
      'audio.ambTipOn': '开启场景环境底噪（Ambience）',
      'audio.ambTipOff': '关闭场景环境底噪（Ambience）',
      'audio.muteTipOn': '开启全部音频',
      'audio.muteTipOff': '总静音（全部音轨）',

      'setup.subtitle': '五位身怀隐秘的调查员即将踏入河谷小镇。',
      'setup.manualBtn': '游戏说明书',
      'setup.backTitle': '← 返回封面',
      'setup.codexChip': '浏览 39 张原卡图鉴',
      'setup.codexArtworkTip': '点击浏览 5 张角色原卡与全套 39 张卡牌图鉴',
      'setup.ribbonText': '五位调查员：队长・清醒的调查员・偏执的记录者・古神的狂信徒・冷酷的现实主义者',
      'setup.panelTitle': '对战与角色设置',
      'setup.stepCount': '1. 调查员人数',
      'setup.countUnit': '{n} 人局',
      'setup.stepSeats': '2. 席位设置（真人／AI 与唯一队长）',
      'setup.playerPlaceholder': '玩家 {n}',
      'setup.human': '真人',
      'setup.ai': 'AI',
      'setup.soloHumanTip': '1 人局默认为真人调查员',
      'setup.captainBtn': '队长 (8HP)',
      'setup.captainTip': '队长：8 HP、同地承伤与治疗、多人局禁入圣堂楼阁（全队固定 1 名）',
      'setup.memberBtn': '其他调查员 (6HP)',
      'setup.memberDisabledTip': '全队至少且只能有 1 名队长；请点选其他座位的「队长」以转移',
      'setup.mixSolo': '1 真人（队长：{capName}，8 HP） ｜ 共同牌库 37 张（无帮助卡） ｜ 第 1 次抽干触发结局 2',
      'setup.mixMulti': '{humanCount} 真人 + {aiCount} AI  |  队长：{capName}（8 HP，禁入圣堂楼阁） |  共同牌库 49 张  |  第 {exhaust} 次抽干触发结局 2',
      'setup.allAiTip': '提示：当前为全 AI 观战局，可随时将任一座位切回【真人】。',
      'setup.ctaIgnite': '点亮提灯・正式开始游戏',

      'codex.kicker': 'CARD ARCHIVE • 1951 实卡图鉴',
      'codex.titleCount': '{label}（{count} 张）',
      'codex.close': '✕ 关闭',
      'codex.closeBtn': '关闭图鉴',
      'codex.zoomHint': '（点击任意卡面可放大并左右翻阅高清原图与多语说明）',
      'codex.cat.roles': '人物／身份卡',
      'codex.cat.rolesDesc': '1 位公开队长与 4 种阶段二秘密抽取的身份辨认卡（各自拥有独立胜利条件）',
      'codex.cat.locations': '地点卡牌',
      'codex.cat.locationsDesc': '1951 年河谷小镇 8 大探索与终局地点，各具专属 3D6 / 4D6 检定条件与奖惩',
      'codex.cat.story': '阶段与结局卡',
      'codex.cat.storyDesc': '三段主线剧情任务卡与两大结局分支卡，达成条件时全体翻开推进',
      'codex.cat.actions': '行动／调整／帮助卡',
      'codex.cat.actionsDesc': '共同牌库核心手牌：骰子调整卡（4 种）、生存行动卡（5 种）与多人局帮助卡（6 种）',
      'codex.cat.weakness': '弱点卡牌',
      'codex.cat.weaknessDesc': '抽到时强制立即亮出并生效，不占手牌上限、不可弃掉规避，结算后进弃牌堆',
      'codex.badge.publicCap': '公开队长',
      'codex.badge.secretId': '秘密身份',
      'codex.badge.start': '起点',
      'codex.badge.finale': '终局',
      'codex.badge.forbid': '队长禁入',
      'codex.badge.explore': '探索',
      'codex.badge.stage': '阶段 {n}',
      'codex.badge.ending': '结局 {n}',
      'codex.badge.dice': '调骰 ×{n}',
      'codex.badge.help': '帮助 ×{n}',
      'codex.badge.self': '生存 ×{n}',
      'codex.badge.weak': '弱点 ×{n}',

      'top.teamClues': '团队线索：',
      'top.submitClues': '📜 上缴线索',
      'top.round': '第 {n} 轮',
      'top.lockdown': '⛓️ 封锁戒严',
      'top.subtitle': 'THE CURSED BREAD · DIGITAL TABLETOP',
      'top.chapterTip': '已解锁章节（点击随时回看原图）',
      'top.stageZoomTip': '点击放大检视阶段任务卡',
      'top.manualTip': '打开调查员手册・游戏说明书',
      'top.restartTip': '设置与重开新局',
      'top.restartConfirm': '确定要放弃当前进度并回到对战设置面板吗？',

      'rail.captainTag': '(队长)',
      'rail.roleCaptain': '队长',
      'rail.roleInvestigator': '调查员',
      'rail.roleAiInvestigator': 'AI 调查员',
      'rail.hand': '手牌',
      'rail.dead': '✕ 已阵亡',
      'rail.escaped': '✦ 已逃离',
      'rail.aiActing': '🤖 行动中',
      'rail.fastForward': '⏩ 快进',
      'rail.yourTurn': '★ 轮到你的回合',
      'rail.turnBanner': '✦ 轮到你的回合 ✦',

      'map.stageTag': '阶段 {n}',
      'map.stage1Clues': '离院线索 <strong>{cur}/{need}</strong>',
      'map.stage1Attic': '楼阁集合 <strong>{cur}/{need}</strong>',
      'map.stage2Clues': '医院献索 <strong>{cur}/{need}</strong>',
      'map.stage3Altar': '祭坛 4D6',
      'map.finale': '终局地点',
      'map.forbid': '队长禁入',
      'map.dropped': '掉落 +{n}',
      'map.freeMove': '免费移',
      'map.moveTip': '点击移动至【{name}】（消耗 {cost} AP）；点 🔍 或右键放大',
      'map.zoomTip': '【{name}】点击或右键放大检视',

      'tray.title': '骰盅',
      'tray.altarBtn': '4D6 祭坛检定',
      'tray.searchBtn': '3D6 搜证检定',
      'tray.clickTip': '点击骰盅立即掷骰检定',
      'tray.jackpotBadge': '{player} [6,6,6] ✨王炸！3 个 6 · 直接通过检定',
      'tray.jackpotShort': '✨王炸',
      'tray.passShort': '✅成功',
      'tray.failShort': '❌失败',
      'tray.deckTitle': '共同牌库',
      'tray.deckEmpty': '牌库已空',
      'tray.deckMeta': '({count} 张・抽干 {cur}/{max})',
      'tray.deckZoom': '共同牌库（剩余 {count} 张）',
      'tray.discardTitle': '弃牌堆',
      'tray.discardEmpty': '暂无弃牌',
      'tray.discardMeta': '({count} 张)',
      'tray.discardTopZoom': '弃牌堆顶：{name}',
      'tray.viewDiscards': '查看',

      'dock.hp': '生命值:',
      'dock.ap': '行动力:',
      'dock.clues': '持有线索:',
      'dock.hand': '手牌',
      'dock.showHand': '👁️ 显示',
      'dock.hideHand': '🙈 遮牌',
      'dock.statusShield': '🛡️ 护盾',
      'dock.statusFreeMove': '🏃 免费移',
      'dock.statusIgnore': '🗝️ 无视×{n}',
      'dock.statusVision': '👁️ 扭曲+2',
      'dock.statusApPen': '🌀 -{n}AP',
      'dock.idTitle': '身份辨认卡',
      'dock.idCapCard': '队长角色卡',
      'dock.idBackCard': '身份辨认卡（牌背）',
      'dock.idHoldPeek': '按住秘密查看',
      'dock.idPublicCap': '公开队长',
      'dock.idAiSecret': 'AI 秘密身份',
      'dock.idStage2': '阶段二抽取',
      'dock.idModalTip': '打开秘密身份确认窗口',

      'act.move': '【移动】',
      'act.search': '【搜证掷骰】',
      'act.altar': '【祭坛检定】',
      'act.submit1': '【上缴线索】',
      'act.submit2': '【医院献索】',
      'act.pickup': '【拾取线索】',
      'act.endTurn': '【结束回合】',
      'act.free': '免费',
      'act.altarCost': '(1AP+2索)',
      'act.clueCost': '({n} 索)',
      'act.unavail': '不可用',
      'act.quota': '本回合出牌 <strong>{cur}/3</strong>（不耗 AP）',
      'act.rAi': 'AI回合',
      'act.rLeaveHosp': '需先离院',
      'act.rNoAp': 'AP不足',
      'act.rNoDest': '无可移地',
      'act.rUseAltar': '用祭坛检定',
      'act.rEmpty': '已搜空',
      'act.rNoDrop': '无掉落',
      'act.rStage3': '限阶段三',
      'act.rCond': '条件未足',
      'act.tipAi': '当前为 AI 行动回合',
      'act.tipLeaveHosp': '须先于医院累积并上缴 {need} 个线索才能离开',
      'act.tipNoApMove': 'AP 不足（移动需 1 AP）',
      'act.tipNoDestAttic': '圣堂楼阁队长禁入或无其他可前往地点',
      'act.tipNoDest': '当前无可前往地点',
      'act.tipUseAltar': '村郊祭坛请使用「祭坛检定」',
      'act.tipNoClues': '此地点线索已搜空',
      'act.tipNoAp': 'AP 不足（需 1 AP）',
      'act.tipNoDrop': '当前地点无死亡队友掉落线索',
      'act.tipStage3': '须推进至阶段三才可进行祭坛检定',
      'act.tipNeedAltar': '须先移动至【村郊祭坛】',
      'act.tipEndBlocked': '请先完成当前弹窗或等待 AI 结束回合',
      'act.tipEndReady': '结束本回合并轮到下一位调查员',
      'act.tipMoveTargets': '点击版图金框地点前往：{targets}',
      'act.toastPickLoc': '🚶 请直接点击版图上金框亮起的相邻地点移动（可前往：{targets}）',
      'act.toastFastForward': '⏩ 已跳过此 AI 动画，快速完成本回合行动…',

      'hand.play': '打出',
      'hand.rollOnly': '掷骰用',
      'hand.aiEmpty': 'AI 当前无手牌',
      'hand.hidden': '手牌已遮蔽（防同屏幕偷看）',
      'hand.revealBtn': '显示「{name}」手牌（{count} 张）',
      'hand.empty': '当前没有手牌。',
      'hand.detailHint': '鼠标悬停或点击任意手牌查看完整效果说明（原图支持点击／右键放大）',

      'weak.obsKicker': '⚠️ 弱点牌展示通知',
      'weak.obsDrew': '<strong>{name}</strong> 抽到了【{card}】',
      'weak.obsShielded': '🛡️ 已由【破除幻觉】护盾抵消本次弱点效果！',
      'weak.obsDefault': '立即生效并置入弃牌堆。',
      'weak.modalBanner': '⚠️ 弱点牌触发 • CURSED WEAKNESS',
      'weak.drawer': '抽牌者：{name}',
      'weak.source': '来源：{source}',
      'weak.ruleNote': '抽到强制立即生效・不占手牌上限与出牌额度・结算后进弃牌堆。',
      'weak.shieldNote': '🛡️ 「{name}」身上有【破除幻觉】护盾，确认后将自动抵消此弱点效果！',
      'weak.confirm': '确认',

      'clue.gatheredBanner': '<strong>任务线索已筹集</strong>（已献上 {count} 个线索）',
      'clue.reqTitle': '队友线索 索取要求',
      'clue.reqQuestion': '队友寻求 <strong>{amt}</strong> 个线索以推进任务，<br/>是否提供？',
      'clue.reqInitiator': '发起者：<strong>{name}</strong>',
      'clue.reqDonor': '请求对象：<strong>{name}</strong>（持有 {clues} 索）',
      'clue.reqStep': '第 {cur} / {total} 位队友确认',
      'clue.reqAiWait': '「{name}」正依据自身立场评估是否交出线索…',
      'clue.accept': '接受',
      'clue.decline': '拒绝',
      'clue.cancel': '取消请求',
      'clue.declinedReason': '已婉拒提供',
      'clue.declinedToast': '✋「{name}」拒绝提供线索，可改向其他队友求助或取消推进。',
      'clue.submitDesc': '请分配各玩家上缴的线索数（合计须刚好为 <strong>{needed}</strong> 个）。',
      'clue.submitAskNote': '✦ 若动用其他队友线索，将逐一向该队友送出「线索索取要求」，经对方同意才会扣除并飞入进度条。',
      'clue.held': '（持有 {clues}）',
      'clue.initiatorTag': '・发起者',
      'clue.declinedTag': '・本轮已拒绝',
      'clue.allocated': '当前已分配：<strong>{cur} / {needed}</strong>',
      'clue.btnAskTeammates': '向队友提出索取要求',
      'clue.btnConfirmSubmit': '确认献上线索',

      'roll.altarTitle': '祭坛 4D6 检定',
      'roll.searchTitle': '3D6 搜证检定',
      'roll.roller': '检定者：',
      'roll.jackpotHeadline': '✨ 王炸！3 个 6 · 直接通过检定',
      'roll.sumVerdict': '当前总和：{total}{bonus} — {status}',
      'roll.rawBonus': '（骰面 {raw} {sign}{bonus}）',
      'roll.passText': '✅ 达成检定条件！',
      'roll.failText': '❌ 未达检定条件',
      'roll.condLabel': '条件：{cond}',
      'roll.jackpotBonusLine': '✨ 王炸 6-6-6 生效！结算时额外直接获 1 线索并抽 1 牌！',
      'roll.appliedMods': '已应用调整：{mods}',
      'roll.aiIntervenePrompt': '你有【帮助卡牌・临场支援】可介入本次 AI 掷骰（+2 / -2 / 重掷），或不介入让 AI 自行结算：',
      'roll.humanModPrompt': '是否打出骰子调整卡或队友【临场支援】？（本回合已主动出牌 {used}/3）',
      'roll.noCards': '当前没有可用的骰子调整卡或帮助支援卡。',
      'roll.btnUse': '使用',
      'roll.btnSupport': '{name}支援',
      'roll.btnAiContinue': '不介入，让 AI 决定并结算',
      'roll.btnResolveJackpot': '确认最终结果（王炸直接通过）',
      'roll.btnResolvePass': '确认最终结果（成功结算）',
      'roll.btnResolveFail': '确认最终结果（失败结算）',
      'roll.draftIntuition': '<strong>【{name}】</strong>请先点选上方 <strong>1 粒骰子</strong>，再决定 +1 或 -1：',
      'roll.draftPickDie': '请选骰',
      'roll.draftDouble': '<strong>【{name}】</strong>请点选上方 <strong>1～2 粒骰子</strong> 各 +1（上限 6）：',
      'roll.draftDoubleBtn': '应用 +1（已选 {n} 粒）',
      'roll.draftFlip': '<strong>【{name}】</strong>请点选上方 <strong>1 粒骰子</strong>，选择翻相对面或重掷：',
      'roll.draftFlipOpp': '翻相对面（{from} → {to}）',
      'roll.draftFlipReroll': '重掷此粒骰子',
      'roll.draftAllin': '<strong>【{name}】</strong>承受 1 点伤害（同地由队长承受），所有骰子各 +1（上限 6）：',
      'roll.draftAllinBtn': '确认孤注一掷（全骰 +1）',
      'roll.draftSupport': '<strong>【{name}】</strong>（由 {owner} 打出）：选择总和 +2、-2，或点选 1 粒骰子重掷：',
      'roll.draftSupPlus2': '本次总和 +2',
      'roll.draftSupMinus2': '本次总和 -2',
      'roll.draftSupReroll': '重掷第 #{n} 粒',
      'roll.draftSupPick': '先点上方骰子再重掷',
      'roll.cancelDraft': '取消',
      'roll.aiRibbonPass': '✅ 过关',
      'roll.aiRibbonFail': '❌ 未达',
      'roll.aiSupKicker': '⚡ 可插队支援 AI 掷骰',
      'roll.aiSupJackpot': '✨ 王炸通过',
      'roll.aiSupPass': '✅ 达标',
      'roll.aiSupFail': '❌ 未达',
      'roll.aiSupHolder': '持牌支援者：',
      'roll.aiSupPlus2': '总和 +2',
      'roll.aiSupMinus2': '总和 -2',
      'roll.aiSupReroll': '重掷 #{n}',
      'roll.aiSupSkip': '跳过不支援，让 AI 继续 →',

      'modal.close': '关闭',
      'modal.cancel': '取消',
      'modal.back': '返回',
      'modal.continue': '继续调查',
      'modal.zoomArt': '🔍 放大原图',
      'modal.discardTitle': '🃏 弃牌堆一览（共 {n} 张，由最新排列）',
      'modal.handoffTitle': '本机轮流交接',
      'modal.handoffDesc': '当前手牌已自动遮蔽。<br/>请将设备交给 <strong style="color:{color};font-size:16px;">{name}</strong>。',
      'modal.handoffBtn': '我是 {name}・展开手牌开始回合',
      'modal.ergotTitle': '🌾 弱点・麦角与梦魇：请选择弃牌',
      'modal.ergotDesc': '请 <strong style="color:{color};">{name}</strong> 选择 1 张手牌弃入弃牌堆：',
      'modal.ergotBtn': '弃掉此牌',
      'modal.innTitle': '🗝️ 河畔旅店秘密阁楼：检视牌库顶',
      'modal.innDesc': '「{name}」搜证成功！请选择 <strong>1 张保留</strong>（其余弃掉；若保留弱点卡将立即生效）：',
      'modal.innKeep': '保留【{card}】',
      'modal.thTitle': '🏛️ 镇公所与电报室：分配治疗',
      'modal.thRemain': '剩余 <strong>{n}</strong> 点',
      'modal.thDesc': '请选择要治疗的队友（可分配给不同地点的队友；若目标与队长同地，依规则改由队长获得治疗）：',
      'modal.thSkip': '放弃剩余治疗',
      'modal.btTitle': '🔔 钟楼与地下圣堂：搜证奖励',
      'modal.btDesc': '「{name}」已获得 1 个线索，请从以下两项额外奖励中择一：',
      'modal.btMove': '🏃 本回合移动不消耗 AP',
      'modal.btHeal': '💚 治疗 1 点伤害（与队长同地改由队长承受治疗）',
      'modal.excessTitle': '结束阶段：手牌超过上限',
      'modal.excessRemain': '尚须弃掉 <strong>{n}</strong> 张',
      'modal.excessDesc': '请「{name}」选择要弃入弃牌堆的手牌（当前手牌 {cur} / 上限 {max}）：',
      'modal.excessBtn': '弃掉',
      'modal.targetTitle': '🤝 使用【{card}】',
      'modal.targetPrompt': '选择目标玩家：',
      'modal.targetShield': '🛡️ {name}（施加弱点护盾）',
      'modal.targetCleanse': '✨ {name}（立刻解除负面限制）',
      'modal.peekTitle': '🎭 秘密查看身份',
      'modal.peekDesc': '请选择要查看身份的真人玩家（AI 队友的秘密身份将于游戏结束时揭晓）：',
      'modal.peekCapTag': '（公开身份：队长）',
      'modal.peekSecretTag': '（秘密身份辨认卡）',
      'modal.peekWaitTag': '（阶段二才抽身份）',
      'modal.peekConfirmTitle': '确认观看身份',
      'modal.peekConfirmDesc': '即将翻开 <strong style="color:{color};">{name}</strong> 的身份卡。<br/>请确认周围没有其他玩家正在看屏幕！',
      'modal.peekRevealBtn': '翻开我的身份卡',
      'modal.peekOf': '🎭 {name} 的身份',
      'modal.peekChroniclerNote': '当前你持有 <strong>{clues}</strong> 个线索（本局逃离门槛：<strong>{need}</strong> 个，需于第 3 阶段抵达【村郊祭坛】并花费 1 AP）。',
      'modal.peekEscapeBtn': '🏃‍♂️ 消耗 1 AP 带着 {clues} 个线索独自逃离！（揭露身份并达成个人胜利）',
      'modal.peekEscapeConfirm': '确定要立刻揭露【偏执的记录者】身份，带走手上全部线索并独自逃离吗？',
      'modal.peekNotYet': '尚未进入阶段二，非队长玩家将于抵达【圣堂楼阁】触发阶段二后自动秘密抽取身份辨认卡。',
      'modal.peekHideBtn': '盖上身份卡并返回',

      'end.flipBtn': '揭晓身份与本局数据明细',
      'end.capGuessTitle': '👑 队长最终推理：请「{name}」猜测队友的真实身份',
      'end.capGuessDesc': '选择完毕后点击锁定，即刻揭晓全体玩家的身份辨认卡与个人胜利结果。',
      'end.escapedTag': '（已逃离）',
      'end.deadTag': '（已阵亡）',
      'end.lockGuesses': '锁定猜测并揭晓全体身份',
      'end.outcomesHeading': '玩家身份揭晓、个人称号与本局数据明细',
      'end.noRole': '未抽取身份',
      'end.featJackpot': '✨ 王炸 6-6-6 ×{n}',
      'end.featAltar': '🕯️ 祭坛检定成功',
      'end.verdictWin': '★ 胜利',
      'end.verdictLose': '未达成',
      'end.highlightTag': '✦ 本局亮点',
      'end.highlightTip': '达成胜利条件且本局综合表现最为突出',
      'end.hpClueLine': '剩余 HP {hp}/{maxHp}・终局手持线索 {clues}',
      'end.statClues': '🔍 线索',
      'end.statDmg': '🩸 承伤',
      'end.statSup': '🩹 支援',
      'end.statCards': '🃏 出牌',
      'end.backTitle': '返回封面',
      'end.playAgain': '返回设置・再来一局',

      'lb.close': '✕ 关闭（ESC）',
      'lb.prev': '上一张（←）',
      'lb.next': '下一张（→）',

      'manual.masthead': '调查员手册 · 游戏说明书',
      'manual.close': '关闭',
      'manual.compactLeft': '📄 30 秒速查',
      'manual.compactRight': '📑 规则详解',
      'manual.tab.quickstart': '快速上手',
      'manual.tab.clues': '线索与拒绝',
      'manual.tab.weakness': '弱点展示',
      'manual.tab.full': '完整条文',
      'manual.escHint': 'ESC 或点击暗角关闭',
      'manual.leftTitle': '30 秒速查 · 核心流程',
      'manual.step1': '1. 移动探索',
      'manual.step2': '2. 掷骰检定',
      'manual.step3': '3. 收集线索',
      'manual.step4': '4. 推进阶段',
      'manual.locCardCap': '地点卡牌',
      'manual.adjCardCap': '调整卡',
      'manual.stage1Cap': '阶段一：故事起始',
      'manual.tipSticky': '<strong>提示：</strong>合作搜集线索，在牌库耗尽前完成阶段目标。',
      'manual.deckTitle': '卡牌配置：{total} 张卡牌',
      'manual.deckMeta': '当前 {n} 人局：{deck} 张共同牌库 · 第 {exhaust} 次抽干结局 2',
      'manual.qsHead': '快速上手指南',
      'manual.qsReadySetup': '关闭本手册后，即可点击下方【点亮提灯 · 正式开始游戏】踏入 1951 河谷小镇。',
      'manual.qsReadyGame': '当前对局进行中，关闭本手册即可无缝继续你的行动与检定。',
      'manual.qsLi1': '<strong>行动点与移动：</strong>每回合默认 <b>{ap} AP</b>；移动至箭头相邻地点、搜证检定、拾取掉落线索各耗 1 AP；主动出牌不耗 AP（每回合上限 {plays} 张）。',
      'manual.qsLi2': '<strong>3D6 搜证与调整卡：</strong>掷出 3D6 后，仅在真人持有可用调整卡／帮助卡时打开确认窗口，调整完毕即结算；<strong>3 个 6（王炸）最高优先级直接通过检定</strong>。',
      'manual.qsLi3': '<strong>队长特权与限制：</strong>队长拥有 <b>{capHp} HP</b>（一般调查员 <b>{invHp} HP</b>），与队长同地时由队长承受所有伤害并负责受疗，但部分地点（如【{attic}】）<strong>队长禁入</strong>。',
      'manual.qsLi4': '<strong>阶段与结局：</strong>全队合力达成阶段卡目标并于【{altar}】以 4D6 阻止典礼；牌库第 <b>{exhaust} 次</b>抽干触发【结局 2】。',
      'manual.qsChip1': '满血手牌上限 {base} 张（每失 1 HP +1）',
      'manual.qsChip2': '王炸 6-6-6 直接通过检定＋获 1 线索＋抽 1 牌',
      'manual.qsChip3': '阶段一／二各需 {req} 线索',
      'manual.cluesHead': '线索索取与队友拒绝权',
      'manual.cluesLead': '当团队累积线索达标（当前 {n} 人局每阶段需 <b>{req} 个线索</b>），而发起推进者身上线索不足时，可向持有线索的队友发起「线索索取要求」。',
      'manual.cluesAcceptTitle': '✦ 接受提供',
      'manual.cluesAcceptDesc': '队友点击「接受」后，金色放大镜线索标记将飞向左上角团队线索进度条并实时更新数值，全队完成筹集即可推进剧情。',
      'manual.cluesDeclineTitle': '✦ 拒绝不扣资源',
      'manual.cluesDeclineDesc': '队友有完全拒绝权！点击「拒绝」<strong>绝不扣除该队友任何线索</strong>，窗口立即关闭并可改向其他队友求助或取消推进。',
      'manual.cluesIsoTitle': '✦ 联机隔离与 AI 策略判断',
      'manual.cluesIsoDesc': '索取通知仅送达被索取的队友端，避免全场干扰。AI 队友亦会依自身秘密身份独立表态，绝不强行扣除。',
      'manual.weakHead': '弱点牌抽牌与展示规则',
      'manual.weakLead': '共同牌库共含 <b>10 张弱点卡</b>（6 款）。抽到时强制立即亮出并生效，不占手牌上限与出牌额度，结算后直接进弃牌堆。',
      'manual.weakDrawerTitle': '抽牌者本人（持有／触发者）',
      'manual.weakDrawerDesc': '抽到弱点牌时，以居中聚焦弹窗呈现该弱点牌原图、来源与结算效果，并提供 <b>「确认」</b> 按钮；点击确认结算后立即移除遮罩与 <code>pointer-events</code>。',
      'manual.weakObsTitle': '其他玩家与 AI 同步（非抽牌者）',
      'manual.weakObsDesc': '仅以侧上角非阻断式预览通知展示「谁抽到了哪张弱点牌」与简短效果，<strong>严禁显示确认按钮</strong>，约 4 秒后自动淡出，绝不卡回合。',
      'manual.weakNote': '弱点牌展示由独立状态 <code>weaknessReveal</code> 管理，与故事翻牌、线索索取及本手册完全解耦。',
      'manual.fullHead': '完整游戏说明书条文',
      'manual.fullSec1H': '一、游戏背景与目标',
      'manual.fullSec1P': '1951 年 8 月 16 日，河谷小镇（Pont-Saint-Esprit）爆发诡异病征，五位身怀秘密的调查员踏入镇内展开调查。玩家需通过移动、调查、筹集线索与推进阶段揭开异状源头，同时应对弱点与牌库耗尽带来的危机。',
      'manual.fullSec2H': '二、游戏元件与开局设置',
      'manual.fullSec2Li1': '<strong>角色与身份：</strong>队长（{capHp} HP，禁入【{attic}】，同地代为承伤与唯一受疗）、一般调查员（{invHp} HP）及四类秘密身份辨认卡（清醒的调查员×3、冷酷的现实主义者×1、古神的狂信徒×1、偏执的记录者×1）。',
      'manual.fullSec2Li2': '<strong>卡牌组成：</strong>全套共 {total} 张实卡原图；当前 {n} 人局使用 {deck} 张共同牌库（1 人局排除 12 张帮助卡）。',
      'manual.fullSec2Li3': '<strong>人数与保密原则：</strong>支持 1–4 人自由搭配真人与 AI 并指定唯一队长；手牌与身份辨认卡属私人信息，默认以牌背遮蔽。',
      'manual.fullSec3H': '三、回合流程与核心行动',
      'manual.fullSec3Li1': '<strong>回合开始：</strong>手牌未达上限（满血 {base} 张，每损失 1 HP 上限 +1）时自动抽 1 张牌。',
      'manual.fullSec3Li2': '<strong>行动阶段（默认 {ap} AP）：</strong>可移动至相邻地点（1 AP）、3D6 搜证检定（1 AP，掷出 3 个 6 王炸直接通过）、拾取掉落线索（1 AP）、祭坛 4D6 检定（1 AP + 2 线索）或记录者逃离（1 AP）；主动出牌不耗 AP，上限 {plays} 张／回合。',
      'manual.fullSec3Li3': '<strong>阶段推进与 3D 翻牌：</strong>阶段一上缴 {req} 线索离院并赴【{attic}】开启阶段二；阶段二累积 {req} 线索回【{start}】献上推进阶段三；阶段三于【{altar}】阻止典礼。',
      'manual.fullSec4H': '四、线索索取与拒绝权',
      'manual.fullSec4P': '推进任务缺少线索时可向队友索取；接受后线索标记飞入团队进度条，拒绝则不扣除任何资源并可改向其他队友求助或取消推进。索取通知仅送达被索取者端，AI 亦依策略判断而不硬扣。',
      'manual.fullSec5H': '五、弱点牌抽牌与展示规则',
      'manual.fullSec5P': '抽牌者本人于独立层 <code>#weakness-root</code> 检视弱点卡原图、来源与效果并按「确认」完成结算；其他玩家与 AI 同步仅于 <code>#weakness-observer-root</code> 显示非阻断预览通知（无确认键、约 4 秒自动清除、绝不卡回合）。',
      'manual.fullSec6H': '六、胜负与结局触发',
      'manual.fullSec6Li1': '<strong>结局 1：</strong>阶段三于【{altar}】消耗 2 线索与 1 AP 掷 4D6，至少 3 粒数字相同即阻止典礼。',
      'manual.fullSec6Li2': '<strong>结局 2：</strong>共同牌库达抽干上限（当前 {n} 人局为第 {exhaust} 次抽干）、全员死亡或场上无线索可推进时立即触发。',
      'manual.fullSec6Li3': '<strong>个人独立胜利：</strong>现实主义者需全员存活且总血量 ≥ {realist}；狂信徒只要游戏结束前场上有任意一名调查员死亡（不论死因或最后伤害来源）即直接达成胜利要求；记录者需于阶段三自持 ≥ {chronicler} 线索至祭坛耗 1 AP 独自逃离。',
      'manual.constTitle': '【程序常数实时校对栏 · 当前 {n} 人局】',
      'manual.constAssets': '实卡原图总数',
      'manual.constDeck': '共同牌库张数',
      'manual.constHp': '初始血量（队长／一般）',
      'manual.constAp': '回合 AP／出牌上限',
      'manual.constStageClue': '阶段一／二线索门槛',
      'manual.constExhaust': '牌库抽干结局 2 次数',
      'manual.constChronicler': '记录者逃离门槛',
      'manual.constRealist': '现实主义者总血量',
      'manual.unitCards': '{n} 张',
      'manual.unitClues': '{n} 线索',
      'manual.unitExhaust': '第 {n} 次抽干',

      'roll.cond.jackpot': '王炸！3 个 6 · 直接通过检定',
      'roll.cond.hospital': '总和 ≥ {target}{mod}',
      'roll.cond.attic': '掷出一对且总和 ≤ {maxSum}{mod}',
      'roll.cond.bakery': '总和 ≥ {target} 或顺子{mod}',
      'roll.cond.mill': '总和 ≥ {target}{mod}',
      'roll.cond.inn': '掷出一对且总和 > {target}{mod}',
      'roll.cond.townhall': '三粒相同，或总和 > {target}{mod}',
      'roll.cond.belltower': '总和 > {target} 且掷出顺子{mod}',
      'roll.cond.altar': '4D6 至少 3 粒数字相同',
      'roll.modPlus': '（含视线扭曲 +2）',
      'roll.modMinus': '（含视线扭曲 -2）',
      'roll.bonus.bakery': '触发面包坊奖励：额外多获 1 线索！',
      'roll.bonus.mill': '触发磨坊奖励：总和 > 15，额外获得 +1 AP！',
      'roll.bonus.inn': '成功可检视牌库顶 2 张牌（1 保留、1 弃掉）',
      'roll.bonus.townhall': '成功可分配 2 点治疗给任意地点的队友',
      'roll.bonus.belltower': '成功可二选一：本回合免费移动 或 治疗 1 伤',
      'roll.bonus.altar': '成功阻止奉献典礼，推进结局 1！',

      'outcome.capWinGuess': '存活并成功推进结局 1！队友身份猜测：{correct} / {total} 正确。',
      'outcome.capLoseGuess': '{reason}（队友猜测：{correct}/{total}）。',
      'outcome.capDead': '队长未能存活',
      'outcome.capNoEnd1': '未能达成结局 1',
      'outcome.capSoloWin': '成功存活并推进结局 1！',
      'outcome.capSoloDead': '队长阵亡，未能达成胜利目标。',
      'outcome.capSoloEnd2': '未能阻止灾难（结局 2）。',
      'outcome.invWin': '成功协助阻止灾难，达成结局 1！',
      'outcome.invLose': '灾难失控（结局 2），未能守住村庄。',
      'outcome.realistWin': '全员存活且总血量 {hp} ≥ {threshold}，全身而退！',
      'outcome.realistDead': '有队员死亡，未能达成目标。',
      'outcome.realistLowHp': '总血量 {hp} 未达门槛 {threshold}，未能达成目标。',
      'outcome.cultistWin': '场上已有调查员阵亡（{names}），不论死因或最后伤害来源，【古神的狂信徒】直接达成胜利要求！',
      'outcome.cultistLose': '游戏结束前场上无任何调查员阵亡，未能达成胜利要求。',
      'outcome.chronWin': '于第 3 阶段成功在村郊祭坛带着足够线索独自逃离！',
      'outcome.chronLose': '未能于第 3 阶段在祭坛带走至少 {need} 个线索逃离。',
      'outcome.noId': '尚未进入阶段二抽取身份辨认卡，依团队结局判定。',

      'net.tabLocal': '本地对战（离线）',
      'net.tabOnline': '在线联机',
      'net.titleOnlineCta': '在线联机・开房／匹配',
      'net.subPrivate': '私人开房',
      'net.subPublic': '公开房间',
      'net.subQuick': '快速配对',
      'net.yourName': '你的调查员昵称',
      'net.createBtn': '创建私人房',
      'net.createPrivateBtn': '创建私人房',
      'net.createPublicBtn': '创建公开房',
      'net.joinCodeLabel': '输入 6 位房号加入',
      'net.joinPlaceholder': '输入 6 位房号（如 K7M9P2）',
      'net.joinBtn': '加入房间',
      'net.publicTitle': '公开等待房间（未满员・未开局）',
      'net.publicRefresh': '刷新',
      'net.publicLoading': '正在获取公开房间…',
      'net.publicEmpty': '目前暂无公开等待房，可点击「快速配对」或「创建公开房」开局。',
      'net.publicJoinBtn': '加入',
      'net.publicHostBy': '房主：{host}',
      'net.roomTypePrivate': '私人房',
      'net.roomTypePublic': '公开房',
      'net.roomTypeQuick': '快速配对房',
      'net.quickBtn': '快速配对队友',
      'net.quickDesc': '优先配入同语言（{lang}）且未满员的公开等待房；若无合适房间，自动创建新公开房进入等待。',
      'net.quickWaiting': '正在配对 {lang} 队友… 已等待 {sec} 秒（剩余 {left} 秒后可由 AI 接管空位开局）',
      'net.quickWaitReady': '已等待超过 30 秒且仍未满员 — 可随时点击下方由 AI 接管空位直接开局！',
      'net.quickWaitNonHost': '正在等待队友加入或房主（{host}）开局…（已等待 {sec} 秒）',
      'net.startAiFillBtn': '直接开局（空位由 AI 接管）',
      'net.cancelMatchBtn': '取消配对',
      'net.roomCodeLabel': '6 位房间邀请码',
      'net.copyCode': '复制房号',
      'net.copyLink': '复制邀请链接',
      'net.copied': '已复制！',
      'net.leaveRoom': '离开房间',
      'net.hostTag': '房主',
      'net.youTag': '你',
      'net.connectedTag': '已连接',
      'net.offlineTag': '断线中',
      'net.aiSlotTag': '空位 · AI 接管',
      'net.startMatchBtn': '点亮提灯・全员开局',
      'net.waitHostHint': '等待房主（{host}）开始对局…空位将由服务器 AI 自动接管。',
      'net.reconnectBanner': '检测到未结束的房间 {code}（席位 {seat}）',
      'net.reconnectBtn': '断线重连恢复席位',
      'net.dismissSession': '清除记录',
      'net.wsLabel': 'WS 后端地址',
      'net.wsPlaceholder': '填入已部署的 wss:// 后端地址（如 wss://...workers.dev/ws）',
      'net.wsSave': '应用',
      'net.wsSavedToast': '✓ 后端地址已保存，正在连接大厅…',
      'net.unconfiguredTitle': '请先填入已部署的 wss:// 后端地址',
      'net.unconfiguredDesc': '静态网页（如 GitHub Pages）不提供 WebSocket 后端。请在下方填入 Cloudflare Workers / PartyKit 的 wss:// 地址并点击「应用」，或切换至本地模式游玩。',
      'net.switchLocalBtn': '切换至本地离线模式',
      'net.statusConnected': '实时同步中',
      'net.statusConnecting': '连接中…',
      'net.statusReconnecting': '断线重连中…',
      'net.statusUnconfigured': '未配置后端地址',
      'net.statusOffline': '未连接（可离线单机游玩）',
      'net.langBadge.zh-Hant': '繁',
      'net.langBadge.zh-Hans': '简',
      'net.langBadge.en': 'EN',
      'net.waitingTurn': '等待【{name}】行动中…',
      'net.leaveConfirm': '确定要离开在线房间吗？（你的席位将交由服务器 AI 接管）',
      'net.toastJoined': '🌐「{name}」加入了房间！',
      'net.toastReconnected': '🔄「{name}」已断线重连并恢复席位！',
      'net.toastDisconnected': '⚠️「{name}」暂时断线，等待重连中…',
      'net.toastAiTakeover': '🤖「{name}」暂离，已由服务器 AI 接管。',
      'net.err.INVALID_ROOM_CODE': '请输入 6 位英数房间码。',
      'net.err.ROOM_NOT_FOUND': '找不到该 6 位房间（可能已关闭或输入错误）。',
      'net.err.ROOM_ALREADY_EXISTS': '房号重复，请重试一次。',
      'net.err.ROOM_FULL': '该房间已满员。',
      'net.err.ROOM_FULL_OR_STARTED': '该房间已开局且无空位。',
      'net.err.INVALID_SEAT_TOKEN': '席位验证已过期，请重新加入房间。',
      'net.err.WS_URL_REQUIRED': '请先填入已部署的 wss:// 后端地址，或切换至本地模式。',
      'net.err.INVALID_WS_URL': '请输入有效的 ws:// 或 wss:// 后端地址（不可填写 github.io 静态网址）。',
      'net.err.WS_CONNECT_FAILED': '无法连接至 WebSocket 服务器，请检查 wss:// 后端地址或切回本地模式。',
      'net.err.WS_TIMEOUT': '连接超时，请检查 wss:// 后端地址设置。',
      'net.err.NOT_YOUR_TURN': '尚未轮到你的回合。',
      'net.err.NOT_WEAKNESS_DRAWER': '仅抽牌者本人可确认弱点卡。',
      'net.err.NOT_CLUE_DONOR': '仅被索取的队友可回应此线索请求。',
    },

    en: {
      'doc.title': '1951: The Cursed Bread — Eldritch Tabletop',
      'game.title': '1951: The Cursed Bread',
      'game.titleEnSub': 'PONT-SAINT-ESPRIT · ELDRITCH TABLETOP',
      'game.dateline': 'AUGUST 16, 1951 • PONT-SAINT-ESPRIT',
      'game.taglineLine1': '1951 Ergot Delirium × Lovecraftian Investigation Board Game',
      'game.taglineLine2': 'Uncover the truth and halt the altar ritual before madness consumes the town',
      'game.ctaStart': 'Begin Investigation',
      'game.footnote': 'Supports 1–4 players in local Hotseat or Human + AI hybrid sessions',
      'game.preloadDone': '✦ All {total} HD card artworks cached & ready',
      'game.preloadLoading': 'Preloading card artwork {loaded} / {total}…',

      'audio.aria': 'Audio Controls',
      'audio.bgmOnTitle': '🎵 BGM On',
      'audio.bgmOffTitle': '🎵 BGM Off',
      'audio.ambOnTitle': 'Amb On',
      'audio.ambOffTitle': 'Amb Off',
      'audio.sfxOnTitle': '🔊 Audio On',
      'audio.sfxOffTitle': '🔇 Muted',
      'audio.bgmOnSetup': '🎵 BGM',
      'audio.bgmOffSetup': '🎵 Off',
      'audio.ambOnSetup': 'Amb',
      'audio.ambOffSetup': 'Off',
      'audio.sfxOnSetup': '🔊 SFX',
      'audio.sfxOffSetup': '🔇 Mute',
      'audio.bgmTipOn': 'Enable Background Music (BGM)',
      'audio.bgmTipOff': 'Mute Background Music (BGM)',
      'audio.ambTipOn': 'Enable Scene Ambience',
      'audio.ambTipOff': 'Mute Scene Ambience',
      'audio.muteTipOn': 'Unmute All Audio',
      'audio.muteTipOff': 'Mute All Audio',

      'setup.subtitle': 'Five investigators hiding dark secrets step into the cursed Rhône valley.',
      'setup.manualBtn': 'Rulebook',
      'setup.backTitle': '← Title',
      'setup.codexChip': 'Browse 39 Card Archive',
      'setup.codexArtworkTip': 'Click to inspect all 5 Investigator cards & full 39-card Archive',
      'setup.ribbonText': 'The Five: Captain · Lucid Investigator · Paranoid Chronicler · Cultist of the Old God · Cold Realist',
      'setup.panelTitle': 'Match & Investigator Setup',
      'setup.stepCount': '1. Investigator Count',
      'setup.countUnit': '{n}P',
      'setup.stepSeats': '2. Seats (Human / AI & Sole Captain)',
      'setup.playerPlaceholder': 'Player {n}',
      'setup.human': 'Human',
      'setup.ai': 'AI',
      'setup.soloHumanTip': 'Solo mode is locked to a Human investigator',
      'setup.captainBtn': 'Captain (8HP)',
      'setup.captainTip': 'Captain: 8 HP, absorbs co-located damage & healing, barred from Sanctum Loft (exactly 1 per team)',
      'setup.memberBtn': 'Investigator (6HP)',
      'setup.memberDisabledTip': 'The team must have exactly 1 Captain. Click Captain on another seat to transfer.',
      'setup.mixSolo': '1 Human (Captain: {capName}, 8 HP) | 37-Card Deck (No Support) | Deckout #1 → Ending 2',
      'setup.mixMulti': '{humanCount} Human + {aiCount} AI | Captain: {capName} (8 HP, No Loft) | 49-Card Deck | Deckout #{exhaust} → Ending 2',
      'setup.allAiTip': 'Tip: All-AI spectator session. Switch any seat back to Human anytime.',
      'setup.ctaIgnite': 'Light the Lantern · Start Game',

      'codex.kicker': 'CARD ARCHIVE • 1951 EDITION',
      'codex.titleCount': '{label} ({count})',
      'codex.close': '✕ Close',
      'codex.closeBtn': 'Close Archive',
      'codex.zoomHint': '(Click any card to inspect full HD artwork with localized rules text)',
      'codex.cat.roles': 'Roles & Identities',
      'codex.cat.rolesDesc': '1 public Captain and 4 Secret Identity Cards dealt in Stage II (each with an independent win condition)',
      'codex.cat.locations': 'Locations',
      'codex.cat.locationsDesc': '8 investigation & finale sites across 1951 Pont-Saint-Esprit, each with unique 3D6 / 4D6 checks',
      'codex.cat.story': 'Stages & Endings',
      'codex.cat.storyDesc': '3 story act cards and 2 branching ending cards revealed as conditions are met',
      'codex.cat.actions': 'Actions / Dice / Support',
      'codex.cat.actionsDesc': 'Core shared deck: 4 Dice Modifiers, 5 Survival Actions, and 6 multiplayer Support Cards',
      'codex.cat.weakness': 'Weakness Cards',
      'codex.cat.weaknessDesc': 'Immediately revealed & resolved when drawn; ignores hand/play limits and cannot be discarded',
      'codex.badge.publicCap': 'Captain',
      'codex.badge.secretId': 'Secret ID',
      'codex.badge.start': 'Start',
      'codex.badge.finale': 'Finale',
      'codex.badge.forbid': 'No Capt.',
      'codex.badge.explore': 'Site',
      'codex.badge.stage': 'Stage {n}',
      'codex.badge.ending': 'Ending {n}',
      'codex.badge.dice': 'Dice ×{n}',
      'codex.badge.help': 'Support ×{n}',
      'codex.badge.self': 'Action ×{n}',
      'codex.badge.weak': 'Weak ×{n}',

      'top.teamClues': 'Clues:',
      'top.submitClues': '📜 Submit Clues',
      'top.round': 'Round {n}',
      'top.lockdown': '⛓️ Lockdown',
      'top.subtitle': '1951 · DIGITAL TABLETOP',
      'top.chapterTip': 'Unlocked Stages (click to review)',
      'top.stageZoomTip': 'Click to inspect current Stage Card',
      'top.manualTip': 'Open Investigator’s Dossier & Rulebook',
      'top.restartTip': 'Setup & Restart Match',
      'top.restartConfirm': 'Abandon the current match and return to Setup?',

      'rail.captainTag': '(Capt.)',
      'rail.roleCaptain': 'Captain',
      'rail.roleInvestigator': 'Investigator',
      'rail.roleAiInvestigator': 'AI Sleuth',
      'rail.hand': 'Hand',
      'rail.dead': '✕ Fallen',
      'rail.escaped': '✦ Fled',
      'rail.aiActing': '🤖 Acting',
      'rail.fastForward': '⏩ Skip',
      'rail.yourTurn': '★ Your Turn',
      'rail.turnBanner': '✦ YOUR TURN ✦',

      'map.stageTag': 'Stage {n}',
      'map.stage1Clues': 'Exit Clues <strong>{cur}/{need}</strong>',
      'map.stage1Attic': 'Loft Rally <strong>{cur}/{need}</strong>',
      'map.stage2Clues': 'Deliver <strong>{cur}/{need}</strong>',
      'map.stage3Altar': 'Altar 4D6',
      'map.finale': 'Finale',
      'map.forbid': 'No Capt.',
      'map.dropped': 'Drop +{n}',
      'map.freeMove': 'Free',
      'map.moveTip': 'Click to Move to {name} ({cost} AP); click 🔍 or right-click to inspect',
      'map.zoomTip': '{name} — Click or right-click to inspect rules',

      'tray.title': 'Dice Tray',
      'tray.altarBtn': '4D6 Ritual Check',
      'tray.searchBtn': '3D6 Search Check',
      'tray.clickTip': 'Click tray to roll dice',
      'tray.jackpotBadge': '{player} [6,6,6] ✨Jackpot! Triple 6s · Auto-Pass',
      'tray.jackpotShort': '✨Jackpot',
      'tray.passShort': '✅Pass',
      'tray.failShort': '❌Fail',
      'tray.deckTitle': 'Shared Deck',
      'tray.deckEmpty': 'Deck Empty',
      'tray.deckMeta': '({count} · Out {cur}/{max})',
      'tray.deckZoom': 'Shared Deck ({count} left)',
      'tray.discardTitle': 'Discard',
      'tray.discardEmpty': 'No Discards',
      'tray.discardMeta': '({count})',
      'tray.discardTopZoom': 'Top Discard: {name}',
      'tray.viewDiscards': 'View',

      'dock.hp': 'HP:',
      'dock.ap': 'AP:',
      'dock.clues': 'Clues:',
      'dock.hand': 'Hand',
      'dock.showHand': '👁️ Show',
      'dock.hideHand': '🙈 Hide',
      'dock.statusShield': '🛡️ Shield',
      'dock.statusFreeMove': '🏃 Free Move',
      'dock.statusIgnore': '🗝️ Bypass×{n}',
      'dock.statusVision': '👁️ Diff+2',
      'dock.statusApPen': '🌀 -{n}AP',
      'dock.idTitle': 'Identity',
      'dock.idCapCard': 'Captain Card',
      'dock.idBackCard': 'Secret Identity (Hidden)',
      'dock.idHoldPeek': 'Hold to Peek',
      'dock.idPublicCap': 'Captain',
      'dock.idAiSecret': 'AI Secret ID',
      'dock.idStage2': 'Dealt Stage II',
      'dock.idModalTip': 'Open Secret Identity Viewer',

      'act.move': 'Move',
      'act.search': 'Search',
      'act.altar': 'Ritual',
      'act.submit1': 'Submit Clues',
      'act.submit2': 'Deliver Clues',
      'act.pickup': 'Collect',
      'act.endTurn': 'End Turn',
      'act.free': 'Free',
      'act.altarCost': '(1AP+2C)',
      'act.clueCost': '({n} Clues)',
      'act.unavail': 'Locked',
      'act.quota': 'Played <strong>{cur}/3</strong> (0 AP)',
      'act.rAi': 'AI Turn',
      'act.rLeaveHosp': 'Submit First',
      'act.rNoAp': 'No AP',
      'act.rNoDest': 'Blocked',
      'act.rUseAltar': 'Use Ritual',
      'act.rEmpty': '0 Clues',
      'act.rNoDrop': 'No Drops',
      'act.rStage3': 'Stage III',
      'act.rCond': 'Unmet',
      'act.tipAi': 'AI investigator is taking their turn',
      'act.tipLeaveHosp': 'Submit {need} Clues at the Hospital before leaving',
      'act.tipNoApMove': 'Insufficient AP (Move costs 1 AP)',
      'act.tipNoDestAttic': 'Captain is barred from Sanctum Loft or no valid route',
      'act.tipNoDest': 'No reachable adjacent locations',
      'act.tipUseAltar': 'Use 4D6 Ritual Check at the Outskirts Altar',
      'act.tipNoClues': 'No Clues remaining at this site',
      'act.tipNoAp': 'Insufficient AP (requires 1 AP)',
      'act.tipNoDrop': 'No dropped Clues from fallen allies here',
      'act.tipStage3': 'Ritual check unlocks in Stage III',
      'act.tipNeedAltar': 'Move to the Outskirts Altar first',
      'act.tipEndBlocked': 'Resolve active prompt or wait for AI turn',
      'act.tipEndReady': 'End your turn and pass to the next investigator',
      'act.tipMoveTargets': 'Click highlighted site on map: {targets}',
      'act.toastPickLoc': '🚶 Click a gold-highlighted adjacent site on the board ({targets})',
      'act.toastFastForward': '⏩ Skipping AI animation to finish turn…',

      'hand.play': 'Play',
      'hand.rollOnly': 'Roll Only',
      'hand.aiEmpty': 'AI holds no cards',
      'hand.hidden': 'Hand hidden (Hotseat privacy)',
      'hand.revealBtn': 'Reveal {name}’s Hand ({count})',
      'hand.empty': 'No cards in hand.',
      'hand.detailHint': 'Hover a card to read localized text · Click or right-click to zoom',

      'weak.obsKicker': '⚠️ Weakness Card Notice',
      'weak.obsDrew': '<strong>{name}</strong> drew [{card}]',
      'weak.obsShielded': '🛡️ Negated by [Dispel Illusion] shield!',
      'weak.obsDefault': 'Resolves immediately and enters Discard.',
      'weak.modalBanner': '⚠️ WEAKNESS TRIGGERED • CURSED BREAD',
      'weak.drawer': 'Drawer: {name}',
      'weak.source': 'Source: {source}',
      'weak.ruleNote': 'Triggers immediately · Does not count toward hand or play limits · Discards after resolving.',
      'weak.shieldNote': '🛡️ {name} has [Dispel Illusion] active — confirming will automatically negate this Weakness!',
      'weak.confirm': 'Confirm',

      'clue.gatheredBanner': '<strong>Mission Clues Gathered</strong> ({count} Clues submitted)',
      'clue.reqTitle': 'Teammate Clue Request',
      'clue.reqQuestion': 'An ally requests <strong>{amt}</strong> Clue(s) to advance.<br/>Will you contribute?',
      'clue.reqInitiator': 'Requester: <strong>{name}</strong>',
      'clue.reqDonor': 'Asked: <strong>{name}</strong> ({clues} held)',
      'clue.reqStep': 'Ally confirmation {cur} / {total}',
      'clue.reqAiWait': '{name} is weighing their secret agenda…',
      'clue.accept': 'Accept',
      'clue.decline': 'Decline',
      'clue.cancel': 'Cancel Request',
      'clue.declinedReason': 'Declined request',
      'clue.declinedToast': '✋ {name} declined to share Clues. Ask another ally or cancel.',
      'clue.submitDesc': 'Assign Clue contributions (total must equal exactly <strong>{needed}</strong>).',
      'clue.submitAskNote': '✦ Requesting Clues from allies sends them a confirmation prompt; Clues are only deducted if accepted.',
      'clue.held': ' ({clues} held)',
      'clue.initiatorTag': ' · Initiator',
      'clue.declinedTag': ' · Declined',
      'clue.allocated': 'Allocated: <strong>{cur} / {needed}</strong>',
      'clue.btnAskTeammates': 'Request Clues from Allies',
      'clue.btnConfirmSubmit': 'Submit Clues',

      'roll.altarTitle': '4D6 Altar Ritual Check',
      'roll.searchTitle': '3D6 Search Check',
      'roll.roller': 'Roller:',
      'roll.jackpotHeadline': '✨ Jackpot! Triple 6s · Auto-Pass',
      'roll.sumVerdict': 'Total: {total}{bonus} — {status}',
      'roll.rawBonus': ' (Dice {raw} {sign}{bonus})',
      'roll.passText': '✅ Check Passed!',
      'roll.failText': '❌ Check Failed',
      'roll.condLabel': 'Requirement: {cond}',
      'roll.jackpotBonusLine': '✨ Triple 6s Jackpot! Automatically passes & grants +1 Clue +1 Card!',
      'roll.appliedMods': 'Modifiers applied: {mods}',
      'roll.aiIntervenePrompt': 'You hold [Field Assist] to modify this AI roll (+2 / -2 / reroll), or let the AI resolve:',
      'roll.humanModPrompt': 'Play a Dice Modifier or ally [Field Assist]? (Played {used}/3 this turn)',
      'roll.noCards': 'No playable Dice Modifiers or Support Cards available.',
      'roll.btnUse': 'Play',
      'roll.btnSupport': '{name} Assist',
      'roll.btnAiContinue': 'Skip — Let AI Resolve',
      'roll.btnResolveJackpot': 'Confirm Result (Jackpot Auto-Pass)',
      'roll.btnResolvePass': 'Confirm Result (Pass)',
      'roll.btnResolveFail': 'Confirm Result (Fail)',
      'roll.draftIntuition': '<strong>[{name}]</strong> Select <strong>1 die</strong> above, then choose +1 or -1:',
      'roll.draftPickDie': 'Select die',
      'roll.draftDouble': '<strong>[{name}]</strong> Select <strong>1–2 dice</strong> above to add +1 each (max 6):',
      'roll.draftDoubleBtn': 'Apply +1 ({n} selected)',
      'roll.draftFlip': '<strong>[{name}]</strong> Select <strong>1 die</strong> above to flip opposite or reroll:',
      'roll.draftFlipOpp': 'Flip Opposite ({from} → {to})',
      'roll.draftFlipReroll': 'Reroll This Die',
      'roll.draftAllin': '<strong>[{name}]</strong> Take 1 damage (Captain absorbs if co-located) to add +1 to all dice (max 6):',
      'roll.draftAllinBtn': 'Confirm Gamble (All +1)',
      'roll.draftSupport': '<strong>[{name}]</strong> (by {owner}): choose +2, -2, or select 1 die to reroll:',
      'roll.draftSupPlus2': 'Total +2',
      'roll.draftSupMinus2': 'Total -2',
      'roll.draftSupReroll': 'Reroll Die #{n}',
      'roll.draftSupPick': 'Select a die to reroll',
      'roll.cancelDraft': 'Cancel',
      'roll.aiRibbonPass': '✅ Pass',
      'roll.aiRibbonFail': '❌ Fail',
      'roll.aiSupKicker': '⚡ Interrupt AI Roll',
      'roll.aiSupJackpot': '✨ Jackpot Pass',
      'roll.aiSupPass': '✅ Pass',
      'roll.aiSupFail': '❌ Fail',
      'roll.aiSupHolder': 'Support Holder:',
      'roll.aiSupPlus2': 'Sum +2',
      'roll.aiSupMinus2': 'Sum -2',
      'roll.aiSupReroll': 'Reroll #{n}',
      'roll.aiSupSkip': 'Skip & Let AI Continue →',

      'modal.close': 'Close',
      'modal.cancel': 'Cancel',
      'modal.back': 'Back',
      'modal.continue': 'Continue Investigation',
      'modal.zoomArt': '🔍 Inspect Art',
      'modal.discardTitle': '🃏 Discard Pile ({n} cards, newest first)',
      'modal.handoffTitle': 'Hotseat Turn Handoff',
      'modal.handoffDesc': 'Hand automatically concealed.<br/>Pass the device to <strong style="color:{color};font-size:16px;">{name}</strong>.',
      'modal.handoffBtn': 'I am {name} · Reveal Hand & Begin',
      'modal.ergotTitle': '🌾 Ergot & Nightmares: Discard 1 Card',
      'modal.ergotDesc': '<strong style="color:{color};">{name}</strong>, choose 1 card from your hand to discard:',
      'modal.ergotBtn': 'Discard',
      'modal.innTitle': '🗝️ Secret Attic: Peek Top 2 Cards',
      'modal.innDesc': '{name} succeeded! Choose <strong>1 card to keep</strong> (discard the other; keeping a Weakness triggers it immediately):',
      'modal.innKeep': 'Keep [{card}]',
      'modal.thTitle': '🏛️ Town Hall: Distribute Healing',
      'modal.thRemain': '<strong>{n}</strong> HP left',
      'modal.thDesc': 'Choose an ally to heal (any location; redirects to Captain if co-located):',
      'modal.thSkip': 'Skip Remaining Healing',
      'modal.btTitle': '🔔 Bell Tower: Search Bonus',
      'modal.btDesc': '{name} gained 1 Clue. Choose one bonus effect:',
      'modal.btMove': '🏃 Free Movement (0 AP) this turn',
      'modal.btHeal': '💚 Heal 1 HP (redirects to Captain if co-located)',
      'modal.excessTitle': 'End Phase: Exceeded Hand Limit',
      'modal.excessRemain': 'Discard <strong>{n}</strong> more',
      'modal.excessDesc': '{name}, discard down to your limit (Hand {cur} / Max {max}):',
      'modal.excessBtn': 'Discard',
      'modal.targetTitle': '🤝 Play [{card}]',
      'modal.targetPrompt': 'Choose target investigator:',
      'modal.targetShield': '🛡️ {name} (Grant Weakness Shield)',
      'modal.targetCleanse': '✨ {name} (Cleanse Affliction)',
      'modal.peekTitle': '🎭 Secret Identity Viewer',
      'modal.peekDesc': 'Select a human investigator to view their Identity Card (AI identities are revealed at endgame):',
      'modal.peekCapTag': ' (Public: Captain)',
      'modal.peekSecretTag': ' (Secret Identity)',
      'modal.peekWaitTag': ' (Dealt in Stage II)',
      'modal.peekConfirmTitle': 'Privacy Check',
      'modal.peekConfirmDesc': 'About to reveal <strong style="color:{color};">{name}</strong>’s Identity Card.<br/>Ensure no other players are looking at the screen!',
      'modal.peekRevealBtn': 'Reveal My Identity',
      'modal.peekOf': '🎭 {name}’s Identity',
      'modal.peekChroniclerNote': 'You currently hold <strong>{clues}</strong> Clues (Escape threshold: <strong>{need}</strong> Clues at Outskirts Altar in Stage III, 1 AP).',
      'modal.peekEscapeBtn': '🏃‍♂️ Spend 1 AP to Escape Alone with {clues} Clues! (Reveal & Win)',
      'modal.peekEscapeConfirm': 'Reveal [Paranoid Chronicler] and flee alone with all your Clues right now?',
      'modal.peekNotYet': 'Stage II has not begun yet. Non-Captain investigators draw Secret Identities upon reaching Sanctum Loft.',
      'modal.peekHideBtn': 'Conceal & Return',

      'end.flipBtn': 'Reveal Identities & Match Stats',
      'end.capGuessTitle': '👑 Captain’s Deduction: {name}, guess each ally’s Secret Identity',
      'end.capGuessDesc': 'Lock in your guesses to unveil all Identity Cards and personal victory verdicts.',
      'end.escapedTag': ' (Escaped)',
      'end.deadTag': ' (Fallen)',
      'end.lockGuesses': 'Lock Guesses & Reveal All',
      'end.outcomesHeading': 'Identities, Personal Titles & Match Stats',
      'end.noRole': 'No Identity Dealt',
      'end.featJackpot': '✨ Triple 6s ×{n}',
      'end.featAltar': '🕯️ Ritual Stopped',
      'end.verdictWin': '★ Victory',
      'end.verdictLose': 'Unmet',
      'end.highlightTag': '✦ Standout',
      'end.highlightTip': 'Achieved victory with the standout performance of the match',
      'end.hpClueLine': 'Final HP {hp}/{maxHp} · Clues Held {clues}',
      'end.statClues': '🔍 Clues',
      'end.statDmg': '🩸 Taken',
      'end.statSup': '🩹 Assist',
      'end.statCards': '🃏 Played',
      'end.backTitle': 'Title Screen',
      'end.playAgain': 'Setup · Play Again',

      'lb.close': '✕ Close (ESC)',
      'lb.prev': 'Previous (←)',
      'lb.next': 'Next (→)',

      'manual.masthead': 'Investigator’s Dossier · Rulebook',
      'manual.close': 'Close',
      'manual.compactLeft': '📄 30s Flow',
      'manual.compactRight': '📑 Full Rules',
      'manual.tab.quickstart': 'Quickstart',
      'manual.tab.clues': 'Clues & Refusal',
      'manual.tab.weakness': 'Weaknesses',
      'manual.tab.full': 'Full Manual',
      'manual.escHint': 'Press ESC or click outside to close',
      'manual.leftTitle': '30-Second Core Loop',
      'manual.step1': '1. Move & Explore',
      'manual.step2': '2. 3D6 Check',
      'manual.step3': '3. Gather Clues',
      'manual.step4': '4. Advance Stage',
      'manual.locCardCap': 'Location',
      'manual.adjCardCap': 'Modifier',
      'manual.stage1Cap': 'Stage I: The Omen',
      'manual.tipSticky': '<strong>Tip:</strong> Gather Clues together and complete Stage goals before the deck runs dry.',
      'manual.deckTitle': 'Card Archive: {total} Cards',
      'manual.deckMeta': 'Current {n}P: {deck}-Card Deck · Deckout #{exhaust} → Ending 2',
      'manual.qsHead': 'Quickstart Guide',
      'manual.qsReadySetup': 'Close this dossier and click [Light the Lantern · Start Game] to begin investigating.',
      'manual.qsReadyGame': 'Match in progress — close this dossier to resume your turn seamlessly.',
      'manual.qsLi1': '<strong>AP & Movement:</strong> Default <b>{ap} AP</b> per turn. Moving along arrows, Search checks, and collecting dropped Clues cost 1 AP each. Playing cards costs 0 AP (max {plays}/turn).',
      'manual.qsLi2': '<strong>3D6 Checks & Jackpot:</strong> Roll 3D6 and apply Dice Modifiers or Support Cards if held. <strong>Triple 6s (Jackpot) has highest priority and automatically passes any 3D6 check</strong>.',
      'manual.qsLi3': '<strong>Captain Rules:</strong> Captain starts with <b>{capHp} HP</b> (others <b>{invHp} HP</b>), absorbs all co-located damage & healing, and is <strong>barred from {attic}</strong>.',
      'manual.qsLi4': '<strong>Stages & Endings:</strong> Advance through 3 Stages and roll 4D6 at {altar} to stop the ritual; exhausting the deck <b>{exhaust}×</b> triggers Ending 2.',
      'manual.qsChip1': 'Base Hand Limit {base} (+1 per missing HP)',
      'manual.qsChip2': 'Jackpot 6-6-6: Auto-Pass + 1 Clue + 1 Card',
      'manual.qsChip3': 'Stages I & II need {req} Clues each',
      'manual.cluesHead': 'Clue Requests & Right of Refusal',
      'manual.cluesLead': 'When team Clues meet a Stage threshold (<b>{req} Clues</b> in {n}P) but the initiator lacks enough personally, they may request Clues from allies.',
      'manual.cluesAcceptTitle': '✦ Accept Request',
      'manual.cluesAcceptDesc': 'Clicking Accept sends a golden Clue orb to the top-left team meter and updates progress immediately.',
      'manual.cluesDeclineTitle': '✦ Decline Without Penalty',
      'manual.cluesDeclineDesc': 'Allies have an absolute right to refuse! Clicking Decline <strong>deducts zero Clues</strong> and closes the prompt so you may ask someone else or cancel.',
      'manual.cluesIsoTitle': '✦ Targeted Prompt & AI Agenda',
      'manual.cluesIsoDesc': 'Only the targeted ally sees the request. AI teammates evaluate requests based on their Secret Identity and never have Clues forcibly taken.',
      'manual.weakHead': 'Weakness Card Draw & Reveal Rules',
      'manual.weakLead': 'The shared deck holds <b>10 Weakness Cards</b> (6 types). Drawn Weaknesses reveal and resolve immediately without counting toward hand or play limits.',
      'manual.weakDrawerTitle': 'The Drawer (Active Trigger)',
      'manual.weakDrawerDesc': 'Sees a centered spotlight modal with the card artwork, source, and effect plus a <b>Confirm</b> button. Confirming immediately clears the overlay and <code>pointer-events</code>.',
      'manual.weakObsTitle': 'Other Players & AI Draws (Non-Blocking)',
      'manual.weakObsDesc': 'Only receives a non-blocking corner preview toast showing who drew which Weakness Card. <strong>No Confirm button is ever shown</strong>; auto-clears in ~4s without stalling turns.',
      'manual.weakNote': 'Managed by isolated state <code>weaknessReveal</code>, fully decoupled from story flips, clue requests, and this dossier.',
      'manual.fullHead': 'Complete Rulebook Articles',
      'manual.fullSec1H': 'I. Setting & Objective',
      'manual.fullSec1P': 'On August 16, 1951, bizarre ergot hallucinations erupt across Pont-Saint-Esprit. Five investigators carrying hidden agendas enter the town to gather Clues, advance through three Stages, and halt the profane offering ritual while surviving Weakness Cards and deck exhaustion.',
      'manual.fullSec2H': 'II. Components & Setup',
      'manual.fullSec2Li1': '<strong>Roles & Identities:</strong> Captain ({capHp} HP, barred from {attic}, absorbs co-located damage/healing), Investigators ({invHp} HP), and 4 Secret Identity types (Lucid Investigator ×3, Cold Realist ×1, Cultist of the Old God ×1, Paranoid Chronicler ×1).',
      'manual.fullSec2Li2': '<strong>Card Composition:</strong> 39 original artworks total; current {n}P match uses a {deck}-card shared deck (12 Support Cards removed in Solo).',
      'manual.fullSec2Li3': '<strong>Privacy & Seats:</strong> 1–4 players (any Human/AI mix) with exactly 1 Captain. Hands and Secret Identities remain concealed face-down.',
      'manual.fullSec3H': 'III. Turn Structure & Core Actions',
      'manual.fullSec3Li1': '<strong>Start Phase:</strong> Draw 1 card if below your current hand limit ({base} at full HP, +1 per HP lost).',
      'manual.fullSec3Li2': '<strong>Action Phase ({ap} AP):</strong> Move along arrows (1 AP), 3D6 Search Check (1 AP; Triple 6s Jackpot auto-passes), Collect dropped Clues (1 AP), 4D6 Altar Ritual (1 AP + 2 Clues), or Chronicler Escape (1 AP). Playing cards costs 0 AP (max {plays}/turn).',
      'manual.fullSec3Li3': '<strong>Stage Progression:</strong> Stage I: submit {req} Clues to exit Hospital & rally at {attic}. Stage II: gather {req} Clues & deliver at {start}. Stage III: stop the ritual at {altar}.',
      'manual.fullSec4H': 'IV. Clue Requests & Refusal',
      'manual.fullSec4P': 'Initiators short on personal Clues may ask allies. Accepted Clues fly to the team meter; Declined requests deduct nothing and allow asking another ally or canceling. AI decides by secret agenda.',
      'manual.fullSec5H': 'V. Weakness Card Reveal Isolation',
      'manual.fullSec5P': 'The drawer confirms on isolated layer <code>#weakness-root</code>; other players and AI draws appear strictly as non-blocking corner notices in <code>#weakness-observer-root</code> (zero buttons, ~4s auto-clear).',
      'manual.fullSec6H': 'VI. Victory & Endings',
      'manual.fullSec6Li1': '<strong>Ending 1:</strong> Spend 2 Clues & 1 AP at {altar} in Stage III and roll 4D6 with 3+ matching dice.',
      'manual.fullSec6Li2': '<strong>Ending 2:</strong> Triggered immediately upon reaching deck exhaustion limit (Deckout #{exhaust} in {n}P), total party wipe, or zero feasible Clues left.',
      'manual.fullSec6Li3': '<strong>Secret Win Conditions:</strong> Cold Realist needs all alive & total HP ≥ {realist}; Cultist of the Old God wins immediately if ANY investigator dies before game end (regardless of cause or final damage source); Paranoid Chronicler must escape at {altar} in Stage III with ≥ {chronicler} Clues (1 AP).',
      'manual.constTitle': '[Live Engine Constants · Current {n}P Match]',
      'manual.constAssets': 'Original Card Artworks',
      'manual.constDeck': 'Shared Deck Size',
      'manual.constHp': 'Starting HP (Capt. / Inv.)',
      'manual.constAp': 'Turn AP / Card Play Cap',
      'manual.constStageClue': 'Stage I & II Clue Goal',
      'manual.constExhaust': 'Deckout Limit (Ending 2)',
      'manual.constChronicler': 'Chronicler Escape Clues',
      'manual.constRealist': 'Realist Team HP Goal',
      'manual.unitCards': '{n} Cards',
      'manual.unitClues': '{n} Clues',
      'manual.unitExhaust': 'Deckout #{n}',

      'roll.cond.jackpot': 'Jackpot! Triple 6s · Auto-Pass',
      'roll.cond.hospital': 'Sum ≥ {target}{mod}',
      'roll.cond.attic': 'Pair & Sum ≤ {maxSum}{mod}',
      'roll.cond.bakery': 'Sum ≥ {target} or Straight{mod}',
      'roll.cond.mill': 'Sum ≥ {target}{mod}',
      'roll.cond.inn': 'Pair & Sum > {target}{mod}',
      'roll.cond.townhall': 'Three-of-a-Kind or Sum > {target}{mod}',
      'roll.cond.belltower': 'Sum > {target} & Straight{mod}',
      'roll.cond.altar': '4D6: At least 3 matching dice',
      'roll.modPlus': ' (Distorted Vision +2)',
      'roll.modMinus': ' (Distorted Vision -2)',
      'roll.bonus.bakery': 'Bakery Bonus: +1 extra Clue!',
      'roll.bonus.mill': 'Watermill Bonus: Sum > 15 grants +1 AP!',
      'roll.bonus.inn': 'Pass: Peek top 2 deck cards (keep 1, discard 1)',
      'roll.bonus.townhall': 'Pass: Distribute 2 HP healing to any allies',
      'roll.bonus.belltower': 'Pass: Choose Free Move this turn OR Heal 1 HP',
      'roll.bonus.altar': 'Ritual thwarted — triggers Ending 1!',

      'outcome.capWinGuess': 'Survived & reached Ending 1! Ally guesses: {correct} / {total} correct.',
      'outcome.capLoseGuess': '{reason} (Ally guesses: {correct}/{total}).',
      'outcome.capDead': 'Captain did not survive',
      'outcome.capNoEnd1': 'Failed to achieve Ending 1',
      'outcome.capSoloWin': 'Survived and achieved Ending 1!',
      'outcome.capSoloDead': 'Captain fell before the dawn.',
      'outcome.capSoloEnd2': 'Failed to stop the catastrophe (Ending 2).',
      'outcome.invWin': 'Helped halt the ritual and achieve Ending 1!',
      'outcome.invLose': 'Catastrophe spiraled out of control (Ending 2).',
      'outcome.realistWin': 'All survived with total HP {hp} ≥ {threshold}!',
      'outcome.realistDead': 'An investigator died — condition failed.',
      'outcome.realistLowHp': 'Total HP {hp} fell short of {threshold}.',
      'outcome.cultistWin': 'Investigator casualty recorded ({names}) — regardless of cause or damage source, Cultist of the Old God wins!',
      'outcome.cultistLose': 'No investigator died before game end — condition unmet.',
      'outcome.chronWin': 'Escaped alone from the Outskirts Altar in Stage III with forbidden records!',
      'outcome.chronLose': 'Failed to flee the Altar in Stage III with at least {need} Clues.',
      'outcome.noId': 'Stage II identities not dealt — judged by team ending.',

      'net.tabLocal': 'Local / Offline',
      'net.tabOnline': 'Online Co-op',
      'net.titleOnlineCta': 'Online Co-op · Matchmaking',
      'net.subPrivate': 'Private (6-Code)',
      'net.subPublic': 'Public Lobby',
      'net.subQuick': 'Quick Match',
      'net.yourName': 'Your Investigator Name',
      'net.createBtn': 'Create Private Room',
      'net.createPrivateBtn': 'Create Private Room',
      'net.createPublicBtn': 'Create Public Room',
      'net.joinCodeLabel': 'Join with 6-Char Code',
      'net.joinPlaceholder': 'Enter 6-char code (e.g. K7M9P2)',
      'net.joinBtn': 'Join Room',
      'net.publicTitle': 'Open Public Rooms (Waiting)',
      'net.publicRefresh': 'Refresh',
      'net.publicLoading': 'Loading open rooms…',
      'net.publicEmpty': 'No open public rooms yet. Use Quick Match or Create Public Room to host one.',
      'net.publicJoinBtn': 'Join',
      'net.publicHostBy': 'Host: {host}',
      'net.roomTypePrivate': 'Private Room',
      'net.roomTypePublic': 'Public Room',
      'net.roomTypeQuick': 'Quick Match Room',
      'net.quickBtn': 'Quick Match Teammates',
      'net.quickDesc': 'Prioritizes open {lang} public rooms first; if none are available, opens a new public waiting room.',
      'net.quickWaiting': 'Matching {lang} teammates… Waiting {sec}s ({left}s until AI-fill start unlocks)',
      'net.quickWaitReady': 'Waited 30s+ with open seats — start anytime and let server AI fill the remaining slots!',
      'net.quickWaitNonHost': 'Waiting for teammates or host ({host}) to launch… ({sec}s elapsed)',
      'net.startAiFillBtn': 'Start Now (AI Fills Empty Seats)',
      'net.cancelMatchBtn': 'Cancel Match',
      'net.roomCodeLabel': '6-Char Room Code',
      'net.copyCode': 'Copy Code',
      'net.copyLink': 'Copy Invite Link',
      'net.copied': 'Copied!',
      'net.leaveRoom': 'Leave Room',
      'net.hostTag': 'Host',
      'net.youTag': 'You',
      'net.connectedTag': 'Online',
      'net.offlineTag': 'Offline',
      'net.aiSlotTag': 'Open · AI Takeover',
      'net.startMatchBtn': 'Light the Lantern · Start Online Match',
      'net.waitHostHint': 'Waiting for host ({host}) to start… Open seats will be run by server AI.',
      'net.reconnectBanner': 'Resume active room {code} (Seat {seat})',
      'net.reconnectBtn': 'Reconnect Seat',
      'net.dismissSession': 'Clear',
      'net.wsLabel': 'WS Server URL',
      'net.wsPlaceholder': 'Paste deployed wss:// URL (e.g. wss://...workers.dev/ws)',
      'net.wsSave': 'Save',
      'net.wsSavedToast': '✓ Backend endpoint saved. Connecting to lobby…',
      'net.unconfiguredTitle': 'Multiplayer Backend URL Not Configured',
      'net.unconfiguredDesc': 'Static hosting (such as GitHub Pages) cannot run a WebSocket server. Enter a deployed wss:// backend URL (Cloudflare Workers / PartyKit) below, or switch to Local / Offline mode.',
      'net.switchLocalBtn': 'Switch to Local / Offline Mode',
      'net.statusConnected': 'Live Sync',
      'net.statusConnecting': 'Connecting…',
      'net.statusReconnecting': 'Reconnecting…',
      'net.statusUnconfigured': 'Backend URL Required',
      'net.statusOffline': 'Offline (Local mode ready)',
      'net.langBadge.zh-Hant': '繁',
      'net.langBadge.zh-Hans': '简',
      'net.langBadge.en': 'EN',
      'net.waitingTurn': 'Waiting for {name}…',
      'net.leaveConfirm': 'Leave the online room? Server AI will take over your seat.',
      'net.toastJoined': '🌐 {name} joined the room.',
      'net.toastReconnected': '🔄 {name} reconnected and reclaimed their seat.',
      'net.toastDisconnected': '⚠️ {name} disconnected. Awaiting reconnect…',
      'net.toastAiTakeover': '🤖 Server AI took over for {name}.',
      'net.err.INVALID_ROOM_CODE': 'Please enter a valid 6-character room code.',
      'net.err.ROOM_NOT_FOUND': 'Room code not found (expired or mistyped).',
      'net.err.ROOM_ALREADY_EXISTS': 'Room code collision — please try creating again.',
      'net.err.ROOM_FULL': 'This room is already full.',
      'net.err.ROOM_FULL_OR_STARTED': 'Match already started with no open AI seats.',
      'net.err.INVALID_SEAT_TOKEN': 'Seat token expired. Please rejoin the room.',
      'net.err.WS_URL_REQUIRED': 'Please enter a deployed wss:// backend URL first, or switch to Local / Offline mode.',
      'net.err.INVALID_WS_URL': 'Enter a valid ws:// or wss:// backend URL (static github.io URLs are not WebSocket servers).',
      'net.err.WS_CONNECT_FAILED': 'Unable to reach WebSocket server. Check your wss:// backend URL or play Offline.',
      'net.err.WS_TIMEOUT': 'Connection timed out. Check your wss:// backend endpoint.',
      'net.err.NOT_YOUR_TURN': 'It is not your turn yet.',
      'net.err.NOT_WEAKNESS_DRAWER': 'Only the weakness drawer can confirm.',
      'net.err.NOT_CLUE_DONOR': 'Only the requested ally can accept or decline.',
    },
  };

  // =========================================================================
  // 引擎日誌與來源詞彙動態翻譯（讓既有 Log 在中途切換語言時也能即時轉換！）
  // =========================================================================
  const LOG_TEMPLATES = {
    'zh-Hant': {
      'log.start': '調查開始！共 {n} 名玩家{mode}，共同牌庫 {deck} 張，全員位於【{loc}】。',
      'log.firstTurn': '由隊長「{name}」{ai}擔任先手。',
      'log.turnHeader': '── 第 {round} 輪：「{name}」{ai}的回合（{ap} AP，手牌上限 {limit}）──',
      'log.bonusAp': '✨「{name}」獲得隊友支援的額外 +{ap} AP！',
      'log.apPenalty': '🌀「{name}」受深淵回響影響，本回合減少 {pen} AP！',
      'log.freeMoveAid': '🏮「{name}」本回合受【引路同行】加成，移動至相鄰地點不消耗 AP！',
      'log.handLimitSkip': '「{name}」手牌已達目前上限（{limit} 張），回合開始不抽牌。',
      'log.deckReshuffle': '🔄 共同牌庫第 1 次抽乾！已將棄牌堆（{count} 張）重新洗混為新牌庫；下次抽乾將觸發【結局 2】！',
      'log.drawCard': '「{name}」抽了 1 張牌（{reason}）。',
      'log.dmgRedirect': '🛡️【隊長承傷】「{cap}」與「{target}」同處【{loc}】，代替承受 {amt} 點傷害（{source}）！',
      'log.dmgTake': '🩸「{target}」受到 {amt} 點傷害（{source}），剩餘 HP {hp}/{maxHp}。',
      'log.deathDrop': '💀「{name}」陣亡（{source}）！身上 {clues} 個線索掉落於【{loc}】。',
      'log.deathPlain': '💀「{name}」陣亡（{source}）！',
      'log.cultistAchieved': '🐙 場上已有調查員陣亡（不論死因來源）——【古神的狂信徒】已達成勝利要求！',
      'log.captainDead': '⚠️ 隊長已陣亡！同地承傷／治療轉移失效，但遊戲仍可繼續推進結局 1。',
      'log.healRedirect': '💚【隊長專屬治療】「{cap}」與「{target}」同處【{loc}】，由隊長回復 {amt} HP（{source}，HP {hp}/{maxHp}）。',
      'log.healSelf': '💚「{target}」回復 {amt} HP（{source}，HP {hp}/{maxHp}）。',
      'log.healFull': '「{target}」已滿血，治療未增加生命值。',
      'log.clueGain': '🔍「{name}」獲得 {count} 個線索（{source}，持有 {total}）。',
      'log.stage1CapHeal': '🕯️ 階段一醫院互助：全隊累積達 2 線索，為隊長回復 1 HP！',
      'log.move': '🚶「{name}」移動至【{loc}】（{cost}）。',
      'log.stage1Submitted': '📜 全隊成功上繳 {needed} 個線索！現在所有玩家均可離開【{hosp}】；請除隊長外全員前往【{attic}】開啟階段二！',
      'log.stage2Submitted': '📜 全隊於【{hosp}】獻上 {needed} 個線索！開啟【{stage3}】！',
      'log.clueReqDeclined': '✋「{donor}」拒絕提供線索（{reason}），未扣除任何線索；可改向其他隊友求助或取消推進。',
      'log.clueReqAccepted': '🤝「{donor}」同意提供 {amt} 個線索協助推進任務！',
      'log.clueReqCancel': '已取消本次線索索取要求。',
      'log.stage2Opened': '📖 開啟【{stage2}】！非隊長玩家已秘密抽取【身分辨認卡】；醫院階段一回血失效。',
      'log.pickup': '🔎「{name}」消耗 1 AP 拾取了掉落於【{loc}】的 {amt} 個線索！',
      'log.chronEscape': '🏃‍♂️【身分揭露】「{name}」亮出【偏執的記錄者】，帶著 {clues} 個線索從【{altar}】獨自逃離！其餘玩家繼續調查。',
      'log.searchRoll': '🎲「{name}」於【{loc}】進行 3D6 搜證，擲出 [{dice}]！',
      'log.altarRoll': '🕯️「{name}」於【{altar}】消耗 1 AP 與 2 線索擲出 4D6：[{dice}]！',
      'log.jackpotPass': '✨ 王炸！3 個 6 · 直接通過檢定（「{name}」於【{loc}】[{dice}]）',
      'log.jackpotBonus': '✨ 王炸（6-6-6）額外獎勵：「{name}」直接獲得 1 線索並抽 1 張牌！',
      'log.altarSuccess': '🌟 祭壇 4D6 檢定成功（[{dice}]）！成功阻止奉獻典禮，推進結局 1！',
      'log.altarFail': '❌ 祭壇 4D6 檢定失敗（[{dice}]），消耗的 2 個線索不予退還。',
      'log.searchPass': '✅「{name}」於【{loc}】搜證成功（[{dice}]{bonus} = {total}）！',
      'log.searchFail': '❌「{name}」於【{loc}】搜證失敗（[{dice}]{bonus} = {total}）。',
      'log.millBonus': '⚙️ 水車磨坊獎勵：「{name}」額外獲得 +1 AP！',
      'log.noHandDiscard': '「{name}」無手牌可棄。',
      'log.innKeep': '🗝️「{name}」於旅店閣樓保留了 1 張牌，其餘棄入棄牌堆。',
      'log.btMove': '🔔 鐘樓獎勵：「{name}」本回合移動不消耗 AP！',
      'log.playAdrenaline': '⚡「{name}」打出【腎上腺素爆發】，獲得 +1 AP（現有 {ap} AP）！',
      'log.playCalm': '🔎「{name}」打出【冷靜搜查】，從共同牌庫額外抽 1 張牌。',
      'log.playShortcut': '🗝️「{name}」打出【暗巷捷徑】：本回合移動 0 AP，且可無視 1 次地點移動限制（隊長禁入聖堂樓閣除外）！',
      'log.playFirstAid': '🩹「{name}」對「{target}」使用【幫助卡牌・急救包】！',
      'log.playBurdenSelf': '🤝「{name}」使用【分擔重擔】，本回合獲得 +1 AP！',
      'log.playBurdenOther': '🤝「{name}」對「{target}」使用【分擔重擔】，其下回合將額外獲得 +1 AP！',
      'log.playGuideSelf': '🏮「{name}」使用【引路同行】，本回合移動至相鄰地點不消耗 AP！',
      'log.playGuideOther': '🏮「{name}」對「{target}」使用【引路同行】，其下回合移動至相鄰地點不消耗 AP！',
      'log.playAwaken': '✨「{name}」對「{target}」使用【幫助卡牌・清醒喚醒】！',
      'log.playDispelVision': '🛡️「{name}」使用【破除幻覺】，解除了「{target}」的【視線扭曲】！',
      'log.playDispelAbyss': '🛡️「{name}」使用【破除幻覺】，解除了「{target}」的【深淵回響 -1 AP】！',
      'log.playDispelLockdown': '🛡️「{name}」使用【破除幻覺】，解除了【封鎖與戒嚴】移動限制！',
      'log.playDispelShield': '🛡️「{name}」對「{target}」施加【破除幻覺】護盾：下一次弱點卡效果將無效！',
      'log.weakDrawn': '⚠️「{name}」抽到弱點卡【{card}】（{source}），立即亮出並生效！',
      'log.weakShielded': '🛡️「{name}」身上的【破除幻覺】護盾發動，抵銷了【{card}】的效果！',
      'log.weakBurnDrop': '🔥「{name}」因【體內灼燒幻覺】隨機棄掉了【{card}】。',
      'log.weakVision': '👁️「{name}」受到【視線扭曲】：本回合搜證擲骰條件難度 +2！',
      'log.weakLockdown': '⛓️【封鎖與戒嚴】生效：本輪所有玩家移動至【村郊祭壇】須額外消耗 1 AP！',
      'log.weakErgotAuto': '🌾「{name}」因【麥角與夢魔】棄掉僅有的手牌【{card}】。',
      'log.weakErgotPick': '🌾「{name}」因【麥角與夢魔】棄掉了【{card}】。',
      'log.weakAbyssNow': '🌀「{name}」因【深淵回響】本回合減少 1 AP（現剩 {ap} AP）！',
      'log.weakAbyssNext': '🌀「{name}」因【深淵回響】下回合行動階段將減少 1 AP！',
      'log.discardExcess': '「{name}」棄掉了【{card}】{reason}。',
      'log.ending': '═══ 遊戲結束：達成【{ending}】（{reason}）═══',
    },
    'zh-Hans': {
      'log.start': '调查开始！共 {n} 名玩家{mode}，共同牌库 {deck} 张，全员位于【{loc}】。',
      'log.firstTurn': '由队长「{name}」{ai}担任先手。',
      'log.turnHeader': '── 第 {round} 轮：「{name}」{ai}的回合（{ap} AP，手牌上限 {limit}）──',
      'log.bonusAp': '✨「{name}」获得队友支援的额外 +{ap} AP！',
      'log.apPenalty': '🌀「{name}」受深渊回响影响，本回合减少 {pen} AP！',
      'log.freeMoveAid': '🏮「{name}」本回合受【引路同行】加成，移动至相邻地点不消耗 AP！',
      'log.handLimitSkip': '「{name}」手牌已达当前上限（{limit} 张），回合开始不抽牌。',
      'log.deckReshuffle': '🔄 共同牌库第 1 次抽干！已将弃牌堆（{count} 张）重新洗混为新牌库；下次抽干将触发【结局 2】！',
      'log.drawCard': '「{name}」抽了 1 张牌（{reason}）。',
      'log.dmgRedirect': '🛡️【队长承伤】「{cap}」与「{target}」同处【{loc}】，代替承受 {amt} 点伤害（{source}）！',
      'log.dmgTake': '🩸「{target}」受到 {amt} 点伤害（{source}），剩余 HP {hp}/{maxHp}。',
      'log.deathDrop': '💀「{name}」阵亡（{source}）！身上 {clues} 个线索掉落于【{loc}】。',
      'log.deathPlain': '💀「{name}」阵亡（{source}）！',
      'log.cultistAchieved': '🐙 场上已有调查员阵亡（不论死因来源）——【古神的狂信徒】已达成胜利要求！',
      'log.captainDead': '⚠️ 队长已阵亡！同地承伤／治疗转移失效，但游戏仍可继续推进结局 1。',
      'log.healRedirect': '💚【队长专属治疗】「{cap}」与「{target}」同处【{loc}】，由队长回复 {amt} HP（{source}，HP {hp}/{maxHp}）。',
      'log.healSelf': '💚「{target}」回复 {amt} HP（{source}，HP {hp}/{maxHp}）。',
      'log.healFull': '「{target}」已满血，治疗未增加生命值。',
      'log.clueGain': '🔍「{name}」获得 {count} 个线索（{source}，持有 {total}）。',
      'log.stage1CapHeal': '🕯️ 阶段一医院互助：全队累积达 2 线索，为队长回复 1 HP！',
      'log.move': '🚶「{name}」移动至【{loc}】（{cost}）。',
      'log.stage1Submitted': '📜 全队成功上缴 {needed} 个线索！现在所有玩家均可离开【{hosp}】；请除队长外全员前往【{attic}】开启阶段二！',
      'log.stage2Submitted': '📜 全队于【{hosp}】献上 {needed} 个线索！开启【{stage3}】！',
      'log.clueReqDeclined': '✋「{donor}」拒绝提供线索（{reason}），未扣除任何线索；可改向其他队友求助或取消推进。',
      'log.clueReqAccepted': '🤝「{donor}」同意提供 {amt} 个线索协助推进任务！',
      'log.clueReqCancel': '已取消本次线索索取要求。',
      'log.stage2Opened': '📖 开启【{stage2}】！非队长玩家已秘密抽取【身份辨认卡】；医院阶段一回血失效。',
      'log.pickup': '🔎「{name}」消耗 1 AP 拾取了掉落于【{loc}】的 {amt} 个线索！',
      'log.chronEscape': '🏃‍♂️【身份揭露】「{name}」亮出【偏执的记录者】，带着 {clues} 个线索从【{altar}】独自逃离！其余玩家继续调查。',
      'log.searchRoll': '🎲「{name}」于【{loc}】进行 3D6 搜证，掷出 [{dice}]！',
      'log.altarRoll': '🕯️「{name}」于【{altar}】消耗 1 AP 与 2 线索掷出 4D6：[{dice}]！',
      'log.jackpotPass': '✨ 王炸！3 个 6 · 直接通过检定（「{name}」于【{loc}】[{dice}]）',
      'log.jackpotBonus': '✨ 王炸（6-6-6）额外奖励：「{name}」直接获得 1 线索并抽 1 张牌！',
      'log.altarSuccess': '🌟 祭坛 4D6 检定成功（[{dice}]）！成功阻止奉献典礼，推进结局 1！',
      'log.altarFail': '❌ 祭坛 4D6 检定失败（[{dice}]），消耗的 2 个线索不予退还。',
      'log.searchPass': '✅「{name}」于【{loc}】搜证成功（[{dice}]{bonus} = {total}）！',
      'log.searchFail': '❌「{name}」于【{loc}】搜证失败（[{dice}]{bonus} = {total}）。',
      'log.millBonus': '⚙️ 水车磨坊奖励：「{name}」额外获得 +1 AP！',
      'log.noHandDiscard': '「{name}」无手牌可弃。',
      'log.innKeep': '🗝️「{name}」于旅店阁楼保留了 1 张牌，其余弃入弃牌堆。',
      'log.btMove': '🔔 钟楼奖励：「{name}」本回合移动不消耗 AP！',
      'log.playAdrenaline': '⚡「{name}」打出【肾上腺素爆发】，获得 +1 AP（现有 {ap} AP）！',
      'log.playCalm': '🔎「{name}」打出【冷静搜查】，从共同牌库额外抽 1 张牌。',
      'log.playShortcut': '🗝️「{name}」打出【暗巷捷径】：本回合移动 0 AP，且可无视 1 次地点移动限制（队长禁入圣堂楼阁除外）！',
      'log.playFirstAid': '🩹「{name}」对「{target}」使用【帮助卡牌・急救包】！',
      'log.playBurdenSelf': '🤝「{name}」使用【分担重担】，本回合获得 +1 AP！',
      'log.playBurdenOther': '🤝「{name}」对「{target}」使用【分担重担】，其下回合将额外获得 +1 AP！',
      'log.playGuideSelf': '🏮「{name}」使用【引路同行】，本回合移动至相邻地点不消耗 AP！',
      'log.playGuideOther': '🏮「{name}」对「{target}」使用【引路同行】，其下回合移动至相邻地点不消耗 AP！',
      'log.playAwaken': '✨「{name}」对「{target}」使用【帮助卡牌・清醒唤醒】！',
      'log.playDispelVision': '🛡️「{name}」使用【破除幻觉】，解除了「{target}」的【视线扭曲】！',
      'log.playDispelAbyss': '🛡️「{name}」使用【破除幻觉】，解除了「{target}」的【深渊回响 -1 AP】！',
      'log.playDispelLockdown': '🛡️「{name}」使用【破除幻觉】，解除了【封锁与戒严】移动限制！',
      'log.playDispelShield': '🛡️「{name}」对「{target}」施加【破除幻觉】护盾：下一次弱点卡效果将无效！',
      'log.weakDrawn': '⚠️「{name}」抽到弱点卡【{card}】（{source}），立即亮出并生效！',
      'log.weakShielded': '🛡️「{name}」身上的【破除幻觉】护盾发动，抵消了【{card}】的效果！',
      'log.weakBurnDrop': '🔥「{name}」因【体内灼烧幻觉】随机弃掉了【{card}】。',
      'log.weakVision': '👁️「{name}」受到【视线扭曲】：本回合搜证掷骰条件难度 +2！',
      'log.weakLockdown': '⛓️【封锁与戒严】生效：本轮所有玩家移动至【村郊祭坛】须额外消耗 1 AP！',
      'log.weakErgotAuto': '🌾「{name}」因【麦角与梦魇】弃掉仅有的手牌【{card}】。',
      'log.weakErgotPick': '🌾「{name}」因【麦角与梦魇】弃掉了【{card}】。',
      'log.weakAbyssNow': '🌀「{name}」因【深渊回响】本回合减少 1 AP（现剩 {ap} AP）！',
      'log.weakAbyssNext': '🌀「{name}」因【深渊回响】下回合行动阶段将减少 1 AP！',
      'log.discardExcess': '「{name}」弃掉了【{card}】{reason}。',
      'log.ending': '═══ 游戏结束：达成【{ending}】（{reason}）═══',
    },
    en: {
      'log.start': 'Investigation begins! {n} players{mode}, {deck}-card deck, starting at {loc}.',
      'log.firstTurn': 'Captain {name}{ai} takes the first turn.',
      'log.turnHeader': '── Round {round}: {name}{ai}’s Turn ({ap} AP, Hand Limit {limit}) ──',
      'log.bonusAp': '✨ {name} gained +{ap} bonus AP from ally support!',
      'log.apPenalty': '🌀 {name} loses {pen} AP this turn (Echo of the Abyss)!',
      'log.freeMoveAid': '🏮 {name} enjoys Guided Path — 0 AP movement this turn!',
      'log.handLimitSkip': '{name} is at hand limit ({limit}) and skips start draw.',
      'log.deckReshuffle': '🔄 Shared deck exhausted once! Reshuffled {count} discards; next deckout triggers Ending 2!',
      'log.drawCard': '{name} drew 1 card ({reason}).',
      'log.dmgRedirect': '🛡️ [Captain Shield] {cap} absorbed {amt} dmg for {target} at {loc} ({source})!',
      'log.dmgTake': '🩸 {target} took {amt} dmg ({source}) — HP {hp}/{maxHp}.',
      'log.deathDrop': '💀 {name} fell ({source})! Dropped {clues} Clue(s) at {loc}.',
      'log.deathPlain': '💀 {name} fell ({source})!',
      'log.cultistAchieved': '🐙 An investigator has died (regardless of cause) — Cultist of the Old God wins!',
      'log.captainDead': '⚠️ The Captain has fallen! Co-located damage/healing transfer is disabled, but Ending 1 remains possible.',
      'log.healRedirect': '💚 [Captain Care] {cap} received {amt} HP healing at {loc} ({source}, HP {hp}/{maxHp}).',
      'log.healSelf': '💚 {target} healed {amt} HP ({source}, HP {hp}/{maxHp}).',
      'log.healFull': '{target} is already at full HP.',
      'log.clueGain': '🔍 {name} gained {count} Clue(s) ({source}, now {total}).',
      'log.stage1CapHeal': '🕯️ Stage I Hospital Aid: 2 team Clues gathered — Captain heals +1 HP!',
      'log.move': '🚶 {name} moved to {loc} ({cost}).',
      'log.stage1Submitted': '📜 Team submitted {needed} Clues! You may now leave {hosp} and rally at {attic} for Stage II!',
      'log.stage2Submitted': '📜 Team delivered {needed} Clues at {hosp}! Unlocked [{stage3}]!',
      'log.clueReqDeclined': '✋ {donor} declined the Clue request ({reason}) — 0 Clues deducted.',
      'log.clueReqAccepted': '🤝 {donor} shared {amt} Clue(s) for the mission!',
      'log.clueReqCancel': 'Clue request canceled.',
      'log.stage2Opened': '📖 [{stage2}] opened! Non-Captain players drew Secret Identity Cards; Hospital Stage I heal ends.',
      'log.pickup': '🔎 {name} spent 1 AP to collect {amt} dropped Clue(s) at {loc}!',
      'log.chronEscape': '🏃‍♂️ [Revealed] {name} unveiled [Paranoid Chronicler] and fled {altar} with {clues} Clues!',
      'log.searchRoll': '🎲 {name} rolled 3D6 at {loc}: [{dice}]!',
      'log.altarRoll': '🕯️ {name} spent 1 AP & 2 Clues at {altar}, rolling 4D6: [{dice}]!',
      'log.jackpotPass': '✨ Jackpot! Triple 6s · Auto-Pass ({name} at {loc} [{dice}])',
      'log.jackpotBonus': '✨ Triple 6s Bonus: {name} gains +1 Clue & draws 1 card!',
      'log.altarSuccess': '🌟 Altar 4D6 Ritual Check PASSED ([{dice}])! Ending 1 achieved!',
      'log.altarFail': '❌ Altar 4D6 Ritual Check FAILED ([{dice}]). The 2 spent Clues are lost.',
      'log.searchPass': '✅ {name} passed Search at {loc} ([{dice}]{bonus} = {total})!',
      'log.searchFail': '❌ {name} failed Search at {loc} ([{dice}]{bonus} = {total}).',
      'log.millBonus': '⚙️ Watermill Bonus: {name} gained +1 AP!',
      'log.noHandDiscard': '{name} has no cards to discard.',
      'log.innKeep': '🗝️ {name} kept 1 card in the Secret Attic and discarded the rest.',
      'log.btMove': '🔔 Bell Tower Bonus: {name} gets 0 AP movement this turn!',
      'log.playAdrenaline': '⚡ {name} played [Adrenaline Surge] (+1 AP, now {ap} AP)!',
      'log.playCalm': '🔎 {name} played [Composed Search] to draw 1 card.',
      'log.playShortcut': '🗝️ {name} played [Back-Alley Shortcut]: 0 AP move & 1 restriction bypass this turn!',
      'log.playFirstAid': '🩹 {name} used [First-Aid Kit] on {target}!',
      'log.playBurdenSelf': '🤝 {name} played [Shared Burden] (+1 AP this turn)!',
      'log.playBurdenOther': '🤝 {name} used [Shared Burden] on {target} (+1 AP next turn)!',
      'log.playGuideSelf': '🏮 {name} played [Guided Path] (0 AP move this turn)!',
      'log.playGuideOther': '🏮 {name} used [Guided Path] on {target} (0 AP move next turn)!',
      'log.playAwaken': '✨ {name} used [Lucid Awakening] on {target}!',
      'log.playDispelVision': '🛡️ {name} used [Dispel Illusion] to cleanse Distorted Vision on {target}!',
      'log.playDispelAbyss': '🛡️ {name} used [Dispel Illusion] to cleanse Echo of the Abyss on {target}!',
      'log.playDispelLockdown': '🛡️ {name} used [Dispel Illusion] to lift Martial Lockdown!',
      'log.playDispelShield': '🛡️ {name} shielded {target} with [Dispel Illusion] against their next Weakness!',
      'log.weakDrawn': '⚠️ {name} drew Weakness [{card}] ({source}) — triggers immediately!',
      'log.weakShielded': '🛡️ {name}’s [Dispel Illusion] shield negated [{card}]!',
      'log.weakBurnDrop': '🔥 {name} randomly discarded [{card}] from [Burning Hallucination].',
      'log.weakVision': '👁️ {name} suffers [Distorted Vision]: +2 search difficulty this turn!',
      'log.weakLockdown': '⛓️ [Martial Lockdown]: moving to Outskirts Altar costs +1 extra AP this round!',
      'log.weakErgotAuto': '🌾 {name} discarded their last card [{card}] to [Ergot & Nightmares].',
      'log.weakErgotPick': '🌾 {name} discarded [{card}] to [Ergot & Nightmares].',
      'log.weakAbyssNow': '🌀 {name} loses 1 AP this turn from [Echo of the Abyss] ({ap} AP left)!',
      'log.weakAbyssNext': '🌀 {name} will lose 1 AP next turn from [Echo of the Abyss]!',
      'log.discardExcess': '{name} discarded [{card}]{reason}.',
      'log.ending': '═══ GAME OVER: [{ending}] ({reason}) ═══',
    },
  };

  // 簡體與英文對常見短語／原始字串的兜底對照表（涵蓋引擎傳入的動態短詞，避免任何漏網之魚）
  const PHRASE_MAP = {
    '開局初始抽牌': { 'zh-Hans': '开局初始抽牌', en: 'Opening Draw' },
    '回合開始抽牌': { 'zh-Hans': '回合开始抽牌', en: 'Turn Start Draw' },
    '抽牌': { 'zh-Hans': '抽牌', en: 'Card Draw' },
    '搜證': { 'zh-Hans': '搜证', en: 'Search' },
    '王炸 6-6-6': { 'zh-Hans': '王炸 6-6-6', en: 'Triple 6s Jackpot' },
    '王炸 6-6-6 獎勵': { 'zh-Hans': '王炸 6-6-6 奖励', en: 'Triple 6s Bonus' },
    '聖堂樓閣搜證獎勵': { 'zh-Hans': '圣堂楼阁搜证奖励', en: 'Sanctum Loft Reward' },
    '聖堂樓閣搜證失敗懲罰': { 'zh-Hans': '圣堂楼阁搜证失败惩罚', en: 'Sanctum Loft Fail Penalty' },
    '冷靜搜查': { 'zh-Hans': '冷静搜查', en: 'Composed Search' },
    '清醒喚醒': { 'zh-Hans': '清醒唤醒', en: 'Lucid Awakening' },
    '旅店秘密閣樓保留': { 'zh-Hans': '旅店秘密阁楼保留', en: 'Secret Attic Keep' },
    '體內灼燒幻覺': { 'zh-Hans': '体内灼烧幻觉', en: 'Burning Hallucination' },
    '弱點・集體歇斯底里': { 'zh-Hans': '弱点・集体歇斯底里', en: 'Mass Hysteria' },
    '弱點・麥角與夢魔（無手牌改受 1 傷）': { 'zh-Hans': '弱点・麦角与梦魇（无手牌改受 1 伤）', en: 'Ergot & Nightmares (Empty Hand)' },
    '弱點・深淵回響（尚未抽身分卡改受 1 傷）': { 'zh-Hans': '弱点・深渊回响（尚未抽身份卡改受 1 伤）', en: 'Echo of the Abyss' },
    '鎮公所與電報室搜證失敗（全體懲罰）': { 'zh-Hans': '镇公所与电报室搜证失败（全体惩罚）', en: 'Town Hall Search Fail (All)' },
    '孤注一擲': { 'zh-Hans': '孤注一掷', en: 'Desperate Gamble' },
    '深度治療劑': { 'zh-Hans': '深度治疗剂', en: 'Deep Restorative' },
    '鎮靜藥劑': { 'zh-Hans': '镇静药剂', en: 'Sedative Vial' },
    '幫助卡牌・急救包': { 'zh-Hans': '帮助卡牌・急救包', en: 'First-Aid Kit' },
    '鎮公所治療分配': { 'zh-Hans': '镇公所治疗分配', en: 'Town Hall Healing' },
    '鐘樓與地下聖堂獎勵': { 'zh-Hans': '钟楼与地下圣堂奖励', en: 'Bell Tower Bonus' },
    '階段一醫院回血': { 'zh-Hans': '阶段一医院回血', en: 'Stage I Hospital Aid' },
    '上繳線索離開聖心市立醫院': { 'zh-Hans': '上缴线索离开圣心市立医院', en: 'Submit Clues to Exit Hospital' },
    '於聖心市立醫院獻上線索推進階段三': { 'zh-Hans': '于圣心市立医院献上线索推进阶段三', en: 'Deliver Clues at Hospital (Stage III)' },
    '於【村郊祭壇】成功擲出 4D6 至少 3 粒相同，阻止奉獻典禮': {
      'zh-Hans': '于【村郊祭坛】成功掷出 4D6 至少 3 粒相同，阻止奉献典礼',
      en: 'Rolled 3+ matching on 4D6 at the Outskirts Altar to stop the ritual',
    },
    '所有調查員均已陣亡或離場': { 'zh-Hans': '所有调查员均已阵亡或离场', en: 'All investigators have fallen or fled' },
    '共同牌庫抽乾（1–2 人局第 1 次抽乾即觸發結局 2）': {
      'zh-Hans': '共同牌库抽干（1–2 人局第 1 次抽干即触发结局 2）',
      en: 'Shared deck exhausted (1–2P deckout #1 triggers Ending 2)',
    },
    '共同牌庫第 2 次抽乾，時間耗盡觸發結局 2': {
      'zh-Hans': '共同牌库第 2 次抽干，时间耗尽触发结局 2',
      en: 'Shared deck exhausted a 2nd time — time ran out (Ending 2)',
    },
    '全場與存活玩家總線索已不足以離開醫院': { 'zh-Hans': '全场与存活玩家总线索已不足以离开医院', en: 'Too few Clues left to exit the Hospital' },
    '全場與存活玩家總線索已不足以推進階段三': { 'zh-Hans': '全场与存活玩家总线索已不足以推进阶段三', en: 'Too few Clues left to advance to Stage III' },
    '全場與存活玩家總線索不足 2 個，已無法於村郊祭壇擲骰': {
      'zh-Hans': '全场与存活玩家总线索不足 2 个，已无法于村郊祭坛掷骰',
      en: 'Fewer than 2 Clues left — Altar ritual check impossible',
    },
    '已婉拒提供': { 'zh-Hans': '已婉拒提供', en: 'Declined' },
    '以沉默回絕了請求': { 'zh-Hans': '以沉默回绝了请求', en: 'Refused in silence' },
    '堅持保留線索以備不時之需': { 'zh-Hans': '坚持保留线索以备不时之需', en: 'Insisted on keeping Clues' },
    '以需要保留線索為由婉拒': { 'zh-Hans': '以需要保留线索为由婉拒', en: 'Declined to reserve Clues' },
    '偏執地護緊手上的線索不願交出': { 'zh-Hans': '偏执地护紧手上的线索不愿交出', en: 'Clutched their Clues tightly and refused' },
    '想保留自身線索以備不時之需': { 'zh-Hans': '想保留自身线索以备不时之需', en: 'Wants to reserve personal Clues' },
    '態度猶豫、婉拒交出線索': { 'zh-Hans': '态度犹豫、婉拒交出线索', en: 'Hesitated and declined to share Clues' },
    '認為應先穩住隊伍傷勢': { 'zh-Hans': '认为应先稳住队伍伤势', en: 'Prefers stabilizing team HP first' },
    '【封鎖與戒嚴】效果已於本輪結束時解除。': { 'zh-Hans': '【封锁与戒严】效果已于本轮结束时解除。', en: '[Martial Lockdown] has expired at the end of the round.' },
    '目前不在【村郊祭壇】': { 'zh-Hans': '当前不在【村郊祭坛】', en: 'Not at the Outskirts Altar' },
    '須推進至階段三才可進行祭壇檢定': { 'zh-Hans': '须推进至阶段三才可进行祭坛检定', en: 'Requires Stage III' },
    'AP 不足（需 1 AP）': { 'zh-Hans': 'AP 不足（需 1 AP）', en: 'Insufficient AP (needs 1 AP)' },
    '手持線索不足 2 個': { 'zh-Hans': '手持线索不足 2 个', en: 'Requires at least 2 Clues' },
    '已抵達此地點': { 'zh-Hans': '已抵达此地点', en: 'Already here' },
    '此地點不相連': { 'zh-Hans': '此地点不相连', en: 'Not adjacent' },
    '隊長禁止進入【聖堂樓閣】': { 'zh-Hans': '队长禁止进入【圣堂楼阁】', en: 'Captain is barred from Sanctum Loft' },
  };

  let currentLocale = 'zh-Hant';
  const listeners = new Set();

  // 初始化時從 localStorage 讀取玩家上次選擇（預設 zh-Hant）
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (saved && SUPPORTED_LOCALES.includes(saved)) {
      currentLocale = saved;
    }
  } catch (e) {
    // 忽略隱私模式或 Node 測試環境
  }

  function interpolate(template, params) {
    if (!params) return String(template);
    return String(template).replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined && params[k] !== null ? String(params[k]) : `{${k}}`));
  }

  function t(key, params) {
    const dict = STRINGS[currentLocale] || STRINGS['zh-Hant'];
    const fallback = STRINGS['zh-Hant'];
    const raw = dict[key] !== undefined ? dict[key] : fallback[key] !== undefined ? fallback[key] : key;
    return interpolate(raw, params);
  }

  function tLog(key, params) {
    const dict = LOG_TEMPLATES[currentLocale] || LOG_TEMPLATES['zh-Hant'];
    const fallback = LOG_TEMPLATES['zh-Hant'];
    const raw = dict[key] !== undefined ? dict[key] : fallback[key] !== undefined ? fallback[key] : key;
    return interpolate(raw, params);
  }

  function translatePhrase(text) {
    if (!text) return '';
    const str = String(text);
    // 處理「XXX搜證失敗 / XXX搜证失败 / XXX Search Fail」動態後綴（三語雙向皆可即時轉譯）
    const failMatch = str.match(/^(.+?)(?:搜證失敗|搜证失败|\s+Search Fail)$/);
    if (failMatch) {
      const locName = failMatch[1].trim();
      const locId = Object.keys(DOMAIN['zh-Hant'].locations).find(
        (id) =>
          DOMAIN['zh-Hant'].locations[id].name === locName ||
          DOMAIN['zh-Hans'].locations[id].name === locName ||
          DOMAIN.en.locations[id].name === locName
      );
      const localLoc = locId ? DOMAIN[currentLocale].locations[locId].name : locName;
      if (currentLocale === 'en') return `${localLoc} Search Fail`;
      if (currentLocale === 'zh-Hans') return `${localLoc}搜证失败`;
      return `${localLoc}搜證失敗`;
    }
    if (currentLocale === 'zh-Hant') return str;
    if (PHRASE_MAP[str] && PHRASE_MAP[str][currentLocale]) {
      return PHRASE_MAP[str][currentLocale];
    }
    return str;
  }

  // 解析動態結構化 Log，切換語系後既有日誌也能即時以新語言渲染
  function formatLogEntry(entry) {
    if (!entry) return '';
    if (entry.i18nKey) {
      const p = { ...(entry.i18nParams || {}) };
      if (p.locId && DOMAIN[currentLocale].locations[p.locId]) {
        p.loc = DOMAIN[currentLocale].locations[p.locId].name;
      }
      if (p.cardId && DOMAIN[currentLocale].cards[p.cardId]) {
        p.card = DOMAIN[currentLocale].cards[p.cardId].name;
      }
      if (p.endingNum && DOMAIN[currentLocale].endings[p.endingNum]) {
        p.ending = DOMAIN[currentLocale].endings[p.endingNum].name;
      }
      if (p.stageNum && DOMAIN[currentLocale].stages[p.stageNum]) {
        p[`stage${p.stageNum}`] = DOMAIN[currentLocale].stages[p.stageNum].name;
      }
      if (p.hosp === undefined && DOMAIN[currentLocale].locations.hospital) {
        p.hosp = DOMAIN[currentLocale].locations.hospital.name;
      }
      if (p.attic === undefined && DOMAIN[currentLocale].locations.attic) {
        p.attic = DOMAIN[currentLocale].locations.attic.name;
      }
      if (p.altar === undefined && DOMAIN[currentLocale].locations.altar) {
        p.altar = DOMAIN[currentLocale].locations.altar.name;
      }
      if (p.source) p.source = translatePhrase(p.source);
      if (p.reason) p.reason = translatePhrase(p.reason);
      if (p.name) p.name = localizeDefaultName(p.name, currentLocale);
      if (p.target) p.target = localizeDefaultName(p.target, currentLocale);
      if (p.cap) p.cap = localizeDefaultName(p.cap, currentLocale);
      if (p.donor) p.donor = localizeDefaultName(p.donor, currentLocale);
      if (p.costVal !== undefined) {
        p.cost =
          p.costVal === 0
            ? currentLocale === 'en'
              ? '0 AP Free Move'
              : currentLocale === 'zh-Hans'
              ? '免费移动 0 AP'
              : '免費移動 0 AP'
            : currentLocale === 'en'
            ? `-${p.costVal} AP`
            : `消耗 ${p.costVal} AP`;
      }
      if (p.modeType === 'hybrid') {
        p.mode =
          currentLocale === 'en'
            ? ` (${p.humanCount} Human + ${p.aiCount} AI)`
            : currentLocale === 'zh-Hans'
            ? `（${p.humanCount} 真人 ＋ ${p.aiCount} 智能 AI）`
            : `（${p.humanCount} 真人 ＋ ${p.aiCount} 智能 AI）`;
      } else if (p.modeType === 'hotseat') {
        p.mode =
          currentLocale === 'en'
            ? ` (${p.humanCount} Human Hotseat)`
            : currentLocale === 'zh-Hans'
            ? `（${p.humanCount} 真人本机轮流）`
            : `（${p.humanCount} 真人本機輪流）`;
      }
      if (p.isAI !== undefined) {
        p.ai = p.isAI ? (currentLocale === 'en' ? ' (AI)' : '（AI）') : '';
      }
      if (p.reasonParen) {
        const rp = translatePhrase(p.reasonParen);
        p.reason = rp ? (currentLocale === 'en' ? ` (${rp})` : `（${rp}）`) : '';
      }
      return tLog(entry.i18nKey, p);
    }
    return translatePhrase(entry.text || '');
  }

  function getDomain() {
    return DOMAIN[currentLocale] || DOMAIN['zh-Hant'];
  }

  function getBadge(key) {
    const d = getDomain().badges;
    return d[key] || DOMAIN['zh-Hant'].badges[key] || DOMAIN['zh-Hant'].badges.default;
  }

  function getDefaultNames(loc = currentLocale) {
    return [...(DEFAULT_SEAT_NAMES[loc] || DEFAULT_SEAT_NAMES['zh-Hant'])];
  }

  // 若名稱為系統預設席次名（艾倫/艾伦/Alain 等），切換語言時自動同步；自訂輸入名則保留原樣
  function localizeDefaultName(name, targetLocale = currentLocale) {
    const locKey = DEFAULT_SEAT_NAMES[targetLocale] ? targetLocale : currentLocale;
    const trimmed = String(name || '').trim();
    for (let idx = 0; idx < 4; idx++) {
      for (const loc of SUPPORTED_LOCALES) {
        if (DEFAULT_SEAT_NAMES[loc][idx] === trimmed) {
          return DEFAULT_SEAT_NAMES[locKey][idx];
        }
      }
    }
    return name;
  }

  // 依語言切換卡圖資料夾（若該語言尚未設定獨立資料夾，直接回傳原始 39 張繁體原圖路徑）
  function resolveCardImage(basePath) {
    if (!basePath) return basePath;
    if (typeof CARD_IMAGE_LOCALE_PATHS !== 'undefined') {
      const prefix = CARD_IMAGE_LOCALE_PATHS[currentLocale];
      if (prefix && typeof basePath === 'string' && basePath.startsWith('./assets/cards/')) {
        return basePath.replace('./assets/cards/', prefix);
      }
    }
    return basePath;
  }

  // =========================================================================
  // 方案一（卡牌下方羊皮紙多語翻譯面板）：全套 39 張卡牌＋牌背四段式結構化翻譯
  // 包含：(a) 標題 Title、(b) 出現／觸發時機 Timing、(c) 背景故事／引言 Story、(d) 任務目標／卡牌效果 Effect
  // =========================================================================
  const DETAIL_LABELS = {
    'zh-Hant': {
      ribbon: '原卡詳解',
      langTag: '繁',
      stageTiming: '【出現時間】',
      stageStory: '【背景故事】',
      stageEffect: '【任務目標】',
      endingTiming: '【觸發條件】',
      endingStory: '【終章紀事】',
      endingEffect: '【結局結算】',
      locTiming: '【地點配置】',
      locStory: '【現場紀實】',
      locEffect: '【檢定與效果】',
      roleTiming: '【身分歸屬】',
      roleStory: '【人物檔案】',
      roleEffect: '【勝利條件與特性】',
      cardTiming: '【使用時機】',
      cardStory: '【調查筆記】',
      cardEffect: '【卡牌效果】',
      weakTiming: '【觸發時機】',
      weakStory: '【異變徵兆】',
      weakEffect: '【強制效果】',
    },
    'zh-Hans': {
      ribbon: '简体中文翻译 · TRANSLATION',
      langTag: '简',
      stageTiming: '【出现时间】',
      stageStory: '【背景故事】',
      stageEffect: '【任务目标】',
      endingTiming: '【触发条件】',
      endingStory: '【终章纪事】',
      endingEffect: '【结局结算】',
      locTiming: '【地点配置】',
      locStory: '【现场纪实】',
      locEffect: '【检定与效果】',
      roleTiming: '【身份归属】',
      roleStory: '【人物档案】',
      roleEffect: '【胜利条件与特性】',
      cardTiming: '【使用时机】',
      cardStory: '【调查笔记】',
      cardEffect: '【卡牌效果】',
      weakTiming: '【触发时机】',
      weakStory: '【异变征兆】',
      weakEffect: '【强制效果】',
    },
    en: {
      ribbon: 'ENGLISH TRANSLATION · 翻译',
      langTag: 'EN',
      stageTiming: '[TIMING]',
      stageStory: '[STORY]',
      stageEffect: '[OBJECTIVE]',
      endingTiming: '[TRIGGER]',
      endingStory: '[EPILOGUE]',
      endingEffect: '[RESOLUTION]',
      locTiming: '[LOCATION SETUP]',
      locStory: '[FIELD NOTES]',
      locEffect: '[CHECK & EFFECT]',
      roleTiming: '[ASSIGNMENT]',
      roleStory: '[DOSSIER]',
      roleEffect: '[VICTORY & TRAITS]',
      cardTiming: '[TIMING]',
      cardStory: '[FLAVOR]',
      cardEffect: '[EFFECT]',
      weakTiming: '[TRIGGER]',
      weakStory: '[OMEN]',
      weakEffect: '[MANDATORY EFFECT]',
    },
  };

  const CARD_DETAIL_LORE = {
    // --- 階段任務卡 (3) ---
    stage_1: {
      'zh-Hant': {
        timing: '遊戲開場即揭露並啟用。所有調查員初始位於【聖心市立醫院】展開調查。',
        story: '8 月 16 日，村莊迎來第一批在沉睡與迷惘中浮現的病患。病床上的患者精神渙散、胡言亂語，有人低聲呢喃著怪異的詞句，也有人在不安中抓緊床單。你們察覺這絕非尋常的疾病，一場足以吞噬整座村莊的大災難正在悄然逼近——必須趕在一切失控之前，找出異狀的起點並阻止它。',
      },
      'zh-Hans': {
        timing: '游戏开场即揭露其线索。所有调查员初始位于【圣心市立医院】展开调查。',
        story: '8 月 16 日，村庄迎来第一批在沉睡与迷惘中浮现的病患。病床上的患者精神涣散、胡言乱语，有人低声呢喃着怪异的词句，也有人在不安中抓紧床单。你们察觉这绝非寻常的疾病，一场足以吞噬整座村庄的大灾难正在悄然逼近——必须赶在一切失控之前，找出异状的起点并阻止它。',
      },
      en: {
        timing: 'Revealed immediately at game start. All investigators begin at Sacré-Cœur Municipal Hospital.',
        story: 'August 16. The first wave of delirium emerges in Pont-Saint-Esprit. Patients thrash in hospital beds, muttering frantic prophecies as an unnatural, sickening stench of spoiled grain fills the air. A dark outbreak is imminent—uncover the origin before chaos swallows the village.',
      },
    },
    stage_2: {
      'zh-Hant': {
        timing: '當階段一線索上繳完成且除隊長外所有存活調查員（1 人局為自己）抵達【聖堂樓閣】時翻開。',
        story: '閣樓塵封的祈禱室裡藏著手抄羊皮紙與詭譎的麥穗徽記。你們各自讀到了不同的真相——有人誓言守護村莊，有人只求保全性命，也有人在低語中聽見了來自深淵的召喚。信任從這一刻開始裂解。',
      },
      'zh-Hans': {
        timing: '当阶段一线索上缴完成且除队长外所有存活调查员（1 人局为自己）抵达【圣堂楼阁】时翻开。',
        story: '阁楼尘封的祈祷室里藏着手抄羊皮纸与诡谲的麦穗徽记。你们各自读到了不同的真相——有人誓言守护村庄，有人只求保全性命，也有人在低语中听见了来自深渊的召唤。信任从这一刻开始裂解。',
      },
      en: {
        timing: 'Revealed once Stage I Clues are submitted and every living non-Captain investigator (or solo player) reaches the Sanctum Attic.',
        story: 'Inside the dust-choked loft lie hand-copied parchments and blighted wheat sigils. Each investigator reads a different truth—some vow to save the town, some calculate survival, and one hears an older voice answering from the dark. Trust fractures here.',
      },
    },
    stage_3: {
      'zh-Hant': {
        timing: '階段二全隊累積並於【聖心市立醫院】獻上「玩家人數 × 2」個線索後翻開。',
        story: '午夜鐘聲在隆河河谷迴盪，受污染的麵粉已滲入整座小鎮的血脈。村郊荒廢石壇燃起幽暗火光，披袍人影正齊聲吟誦不可名狀的禱詞——這是阻止奉獻典禮的最後機會。',
      },
      'zh-Hans': {
        timing: '阶段二全队累积并于【圣心市立医院】献上「玩家人数 × 2」个线索后翻开。',
        story: '午夜钟声在隆河河谷回荡，受污染的面粉已渗入整座小镇的血脉。村郊荒废石坛燃起幽暗火光，披袍人影正齐声吟诵不可名状的祷词——这是阻止奉献典礼的最后机会。',
      },
      en: {
        timing: 'Revealed after submitting [Player Count × 2] Clues at Sacré-Cœur Municipal Hospital during Stage II.',
        story: 'Midnight bells toll across the Rhône valley as tainted flour courses through the town’s veins. Pale fire flares atop the Outskirts Altar while robed silhouettes chant an unspeakable liturgy—this is the final hour to break the ritual.',
      },
    },

    // --- 結局卡 (2) ---
    ending_1: {
      'zh-Hant': {
        timing: '階段三期間，任意調查員在【村郊祭壇】消耗 1 AP 與 2 線索並通過 4D6（至少 3 粒相同）檢定時觸發。',
        story: '祭壇石碑在黎明前的寒風中碎裂，縈繞河谷數日的甜膩霉味隨晨霧緩緩散去。倖存者望著重歸寂靜的石橋，深知某些裂痕永遠無法癒合，但至少今夜深淵並未吞噬這座小鎮。',
      },
      'zh-Hans': {
        timing: '阶段三期间，任意调查员在【村郊祭坛】消耗 1 AP 与 2 线索并通过 4D6（至少 3 粒相同）检定时触发。',
        story: '祭坛石碑在黎明前的寒风中碎裂，萦绕河谷数日的甜腻霉味随晨雾缓缓散去。幸存者望着重归寂静的石桥，深知某些裂痕永远无法愈合，但至少今夜深渊并未吞噬这座小镇。',
      },
      en: {
        timing: 'Triggered in Stage III when an investigator spends 1 AP and 2 Clues at the Outskirts Altar and passes the 4D6 check (at least 3 matching dice).',
        story: 'The monolith cracks beneath the pre-dawn wind, and the cloying stench of ergot drifts away with the river fog. Survivors gaze across the silent stone bridge—some scars will never fade, yet tonight the abyss was denied its harvest.',
      },
    },
    ending_2: {
      'zh-Hant': {
        timing: '共同牌庫達到抽乾上限（1–2 人局第 1 次；3–4 人局第 2 次）、全員陣亡，或場上已無線索可推進時立即觸發。',
        story: '鐘樓的巨鐘自行敲響，整條街巷在猩紅幻覺中陷入狂亂舞蹈。受詛咒的麵包終究完成了它的獻祭，1951 年的夏末之夜從所有官方檔案中被匆匆抹去。',
      },
      'zh-Hans': {
        timing: '共同牌库达到抽干上限（1–2 人局第 1 次；3–4 人局第 2 次）、全员阵亡，或场上已无线索可推进时立即触发。',
        story: '钟楼的巨钟自行敲响，整条街巷在猩红幻觉中陷入狂乱舞蹈。受诅咒的面包终究完成了它的献祭，1951 年的夏末之夜从所有官方档案中被匆匆抹去。',
      },
      en: {
        timing: 'Triggered immediately when the shared deck exhausts its limit (1st exhaustion in 1–2P; 2nd in 3–4P), all investigators die, or no Clues remain to progress.',
        story: 'The belfry tolls by no mortal hand as the cobbled streets erupt into crimson delirium. The cursed bread completes its offering, and that August night of 1951 is quietly scrubbed from every official ledger.',
      },
    },

    // --- 8 大地點卡 ---
    hospital: {
      'zh-Hant': {
        timing: '起點地點（線索：人數 × 3）。連接：【聖母廣場與老麵包坊】。階段一須先上繳線索才能離院。',
        story: '鐵架病床排滿潮濕長廊，石膏牆面映著昏黃煤油燈影。醫生們束手無策，只能反覆記錄病患口中提及的「黑麥與河水」。',
      },
      'zh-Hans': {
        timing: '起点地点（线索：人数 × 3）。连接：【圣母广场与老面包坊】。阶段一须先上缴线索才能离院。',
        story: '铁架病床排满潮湿长廊，石膏墙面映着昏黄煤油灯影。医生们束手无策，只能反复记录病患口中提及的「黑麦与河水」。',
      },
      en: {
        timing: 'Starting location (Clues: Players × 3). Connects to: Notre-Dame Square & Old Bakery. Stage I Clues must be submitted before leaving.',
        story: 'Iron cots line the damp corridor beneath flickering oil lamps. Helpless physicians scribble frantic transcripts of patients raving about black grain and rising river water.',
      },
    },
    attic: {
      'zh-Hant': {
        timing: '探索地點（線索：人數 + 2）。連接：【老麵包坊】、【鐘樓與地下聖堂】。多人局【隊長禁入】。',
        story: '窄陡木梯通往積滿灰塵的閣樓密室，破碎彩窗濾出冷冽月光，桌上攤開著未署名的禁忌祈禱錄。',
      },
      'zh-Hans': {
        timing: '探索地点（线索：人数 + 2）。连接：【老面包坊】、【钟楼与地下圣堂】。多人局【队长禁入】。',
        story: '窄陡木梯通往积满灰尘的阁楼密室，破碎彩窗滤出冷冽月光，桌上摊开着未署名的禁忌祈祷录。',
      },
      en: {
        timing: 'Exploration site (Clues: Players + 2). Connects to: Old Bakery, Bell Tower & Crypt. Captain Forbidden in 2–4P games.',
        story: 'A narrow timber stair climbs into a dust-choked chamber. Shattered stained glass spills pale moonlight across unsigned pages of forbidden scripture.',
      },
    },
    bakery: {
      'zh-Hant': {
        timing: '樞紐地點（線索：人數 × 2）。連接：【市立醫院】、【聖堂樓閣】、【水車磨坊】、【鎮公所】。',
        story: '熄火的磚窯仍殘留焦苦麥香，散落石板地的焦黑麵包屑彷彿帶著不自然的紫黑色菌斑。',
      },
      'zh-Hans': {
        timing: '枢纽地点（线索：人数 × 2）。连接：【市立医院】、【圣堂楼阁】、【水车磨坊】、【镇公所】。',
        story: '熄火的砖窑仍残留焦苦麦香，散落石板地的焦黑面包屑仿佛带着不自然的紫黑色菌斑。',
      },
      en: {
        timing: 'Central hub (Clues: Players × 2). Connects to: Hospital, Sanctum Attic, Watermill, Town Hall.',
        story: 'The cold brick ovens still exhale a bitter scent of scorched rye. Crumbled loaves litter the flagstones, veined with unnatural violet-black blight.',
      },
    },
    mill: {
      'zh-Hant': {
        timing: '探索地點（線索：人數 × 2）。連接：【老麵包坊】、【河畔旅店與秘密閣樓】。',
        story: '隆河急流推動吱呀作響的木製水車，石磨縫隙裡夾雜著來源不明的深紫色穀粉與潮濕麻袋。',
      },
      'zh-Hans': {
        timing: '探索地点（线索：人数 × 2）。连接：【老面包坊】、【河畔旅店与秘密阁楼】。',
        story: '隆河急流推动吱呀作响的木制水车，石磨缝隙里夹杂着来源不明的深紫色谷粉与潮湿麻袋。',
      },
      en: {
        timing: 'Exploration site (Clues: Players × 2). Connects to: Old Bakery, Riverside Inn & Secret Loft.',
        story: 'The rushing Rhône turns the groaning timber wheel. Deep-violet dust clings inside the millstone grooves beside unmarked, damp burlap sacks.',
      },
    },
    inn: {
      'zh-Hant': {
        timing: '探索地點（線索：人數 + 2）。連接：【水車磨坊】、【鎮公所】、【村郊祭壇】。',
        story: '河畔旅店早已緊閉門窗，唯獨二樓秘密閣樓留有外鄉旅客匆忙撤離時遺落的信箋與密碼本。',
      },
      'zh-Hans': {
        timing: '探索地点（线索：人数 + 2）。连接：【水车磨坊】、【镇公所】、【村郊祭坛】。',
        story: '河畔旅店早已紧闭门窗，唯独二楼秘密阁楼留有外乡旅客匆忙撤离时遗落的信笺与密码本。',
      },
      en: {
        timing: 'Exploration site (Clues: Players + 2). Connects to: Watermill, Town Hall, Outskirts Altar.',
        story: 'Shutters are bolted across the riverside tavern, yet its hidden upper loft still holds letters and a cipher ledger abandoned in frantic haste.',
      },
    },
    townhall: {
      'zh-Hant': {
        timing: '探索地點（線索：人數 + 2）。連接：【老麵包坊】、【河畔旅店】、【鐘樓與地下聖堂】。',
        story: '電報機仍在斷續敲擊無意義的摩斯雜訊，成堆的糧食調撥公文與隔離命令被胡亂揉成一團。',
      },
      'zh-Hans': {
        timing: '探索地点（线索：人数 + 2）。连接：【老面包坊】、【河畔旅店】、【钟楼与地下圣堂】。',
        story: '电报机仍在断续敲击无意义的摩斯杂讯，成堆的粮食调拨公文与隔离命令被胡乱揉成一团。',
      },
      en: {
        timing: 'Exploration site (Clues: Players + 2). Connects to: Old Bakery, Riverside Inn, Bell Tower & Crypt.',
        story: 'The telegraph key chatters with broken static while grain shipment manifests and unsigned quarantine decrees lie crumpled across the oak floor.',
      },
    },
    belltower: {
      'zh-Hant': {
        timing: '探索地點（線索：人數 + 2）。連接：【聖堂樓閣】、【鎮公所】、【村郊祭壇】。',
        story: '螺旋石階直通陰冷地下聖堂，古老石棺上刻滿被刻意刮除卻仍可辨認的異教祭祀紋樣。',
      },
      'zh-Hans': {
        timing: '探索地点（线索：人数 + 2）。连接：【圣堂楼阁】、【镇公所】、【村郊祭坛】。',
        story: '螺旋石阶直通阴冷地下圣堂，古老石棺上刻满被刻意刮除却仍可辨认的异教祭祀纹样。',
      },
      en: {
        timing: 'Exploration site (Clues: Players + 2). Connects to: Sanctum Attic, Town Hall, Outskirts Altar.',
        story: 'Spiral stone stairs descend into a freezing subterranean crypt where ancient sarcophagi bear half-chiseled, heretical ritual carvings.',
      },
    },
    altar: {
      'zh-Hant': {
        timing: '終局地點（線索：0）。連接：【河畔旅店】、【鐘樓與地下聖堂】。僅階段三可執行祭壇檢定。',
        story: '小鎮外圍的枯樹林深處矗立著浸染暗紅的古石祭壇，扭曲的麥束環繞著尚未熄滅的青色火盆。',
      },
      'zh-Hans': {
        timing: '终局地点（线索：0）。连接：【河畔旅店】、【钟楼与地下圣堂】。仅阶段三可执行祭坛检定。',
        story: '小镇外围的枯树林深处矗立着浸染暗红的古石祭坛，扭曲的麦束环绕着尚未熄灭的青色火盆。',
      },
      en: {
        timing: 'Finale location (Clues: 0). Connects to: Riverside Inn, Bell Tower & Crypt. Altar Check available in Stage III.',
        story: 'Deep within the dead woods beyond the village stands a blood-darkened stone altar ringed by braided blighted wheat and pale green braziers.',
      },
    },

    // --- 5 張人物／身分辨認卡 ---
    role_captain: {
      'zh-Hant': {
        timing: '開局公開身分（全隊固定 1 名，初始 8 HP 上限）。',
        story: '經驗老到的前線調查指揮官，提著黃銅油燈走在最前方，以血肉之軀替身後的同伴擋下黑夜中撲來的惡意。',
      },
      'zh-Hans': {
        timing: '开局公开身份（全队固定 1 名，初始 8 HP 上限）。',
        story: '经验老到的前线调查指挥官，提着黄铜油灯走在最前方，以血肉之躯替身后的同伴挡下黑夜中扑来的恶意。',
      },
      en: {
        timing: 'Public role assigned at setup (1 per team, 8 max HP).',
        story: 'A weathered field commander bearing the brass lantern at the vanguard, stepping between their companions and whatever stalks the fog.',
      },
    },
    role_investigator: {
      'zh-Hant': {
        timing: '階段二秘密抽取（牌堆共 3 張；初始 6 HP 上限）。',
        story: '即便目睹理智邊緣的幻象，你依然堅守調查員的誓言：在黎明之前查明真相、阻止祭壇典禮。',
      },
      'zh-Hans': {
        timing: '阶段二秘密抽取（牌堆共 3 张；初始 6 HP 上限）。',
        story: '即便目睹理智边缘的幻象，你依然坚守调查员的誓言：在黎明之前查明真相、阻止祭坛典礼。',
      },
      en: {
        timing: 'Secretly dealt in Stage II (3 copies in identity deck; 6 max HP).',
        story: 'Even as hallucinations claw at your sanity, you hold fast to your oath: uncover the truth and halt the ritual before dawn.',
      },
    },
    role_realist: {
      'zh-Hant': {
        timing: '階段二秘密抽取（牌堆共 1 張；初始 6 HP 上限）。',
        story: '英雄主義只會讓人白白送命。比起虛無縹緲的救贖，你更在乎這支隊伍能否全體活著走出河谷。',
      },
      'zh-Hans': {
        timing: '阶段二秘密抽取（牌堆共 1 张；初始 6 HP 上限）。',
        story: '英雄主义只会让人白白送命。比起虚无缥缈的救赎，你更在乎这支队伍能否全体活着走出河谷。',
      },
      en: {
        timing: 'Secretly dealt in Stage II (1 copy in identity deck; 6 max HP).',
        story: 'Heroics only fill graves. Far above pious miracles, your cold calculation demands that every member walks out of the valley alive.',
      },
    },
    role_cultist: {
      'zh-Hant': {
        timing: '階段二秘密抽取（牌堆共 1 張；初始 6 HP 上限）。',
        story: '當第一片受詛咒的麵包落入喉間，你便聽見了古老存在在血脈中發出的低笑——只要有人倒下，獻祭便已成立。',
      },
      'zh-Hans': {
        timing: '阶段二秘密抽取（牌堆共 1 张；初始 6 HP 上限）。',
        story: '当第一片受诅咒的面包落入喉间，你便听见了古老存在在血脉中发出的低笑——只要有人倒下，献祭便已成立。',
      },
      en: {
        timing: 'Secretly dealt in Stage II (1 copy in identity deck; 6 max HP).',
        story: 'Since the first bite of blighted bread, you have heard the Old God laughing in your veins—if even a single soul falls, the tribute is sealed.',
      },
    },
    role_chronicler: {
      'zh-Hant': {
        timing: '階段二秘密抽取（牌堆共 1 張；初始 6 HP 上限）。',
        story: '鎮民的死活與你無關，唯有將這份世紀禁忌的實證完整帶離村莊，才能讓世人見證真正的恐懼。',
      },
      'zh-Hans': {
        timing: '阶段二秘密抽取（牌堆共 1 张；初始 6 HP 上限）。',
        story: '镇民的死活与你无关，唯有将这份世纪禁忌的实证完整带离村庄，才能让世人见证真正的恐惧。',
      },
      en: {
        timing: 'Secretly dealt in Stage II (1 copy in identity deck; 6 max HP).',
        story: 'The villagers’ fate means nothing beside the truth itself. Seize enough evidence and flee the altar alone so the chronicle endures.',
      },
    },

    // --- 骰子調整卡 (4) ---
    dice_intuition: {
      'zh-Hant': {
        timing: '自己擲骰結果出現後、最終結算前打出（不耗 AP，計入每回合 3 張出牌上限；牌庫共 4 張）。',
        story: '一閃而逝的第六感讓你停下動作，在最後一瞬修正了原本會鑄成大錯的判斷。',
      },
      'zh-Hans': {
        timing: '自己掷骰结果出现后、最终结算前打出（不耗 AP，计入每回合 3 张出牌上限；牌库共 4 张）。',
        story: '一闪而逝的第六感让你停下动作，在最后一瞬修正了原本会铸成大错的判断。',
      },
      en: {
        timing: 'Play after your roll, before final resolution (0 AP, counts toward 3 plays/turn; 4 copies in deck).',
        story: 'A sudden prickle of instinct stays your hand, nudging a perilous misstep back onto steady ground.',
      },
    },
    dice_double: {
      'zh-Hant': {
        timing: '自己擲骰結果出現後、最終結算前打出（不耗 AP，計入出牌上限；牌庫共 3 張）。',
        story: '雙重比對筆記與現場痕跡，精準收斂每一個微小誤差。',
      },
      'zh-Hans': {
        timing: '自己掷骰结果出现后、最终结算前打出（不耗 AP，计入出牌上限；牌库共 3 张）。',
        story: '双重比对笔记与现场痕迹，精准收敛每一个微小误差。',
      },
      en: {
        timing: 'Play after your roll, before final resolution (0 AP, counts toward 3 plays/turn; 3 copies in deck).',
        story: 'Cross-checking ledger notes against physical traces tightens every margin in your favor.',
      },
    },
    dice_flip: {
      'zh-Hant': {
        timing: '自己擲骰結果出現後、最終結算前打出（不耗 AP，計入出牌上限；牌庫共 3 張）。',
        story: '命運的天平往往只懸於一念之間——翻過硬幣的另一面，或許正是生機。',
      },
      'zh-Hans': {
        timing: '自己掷骰结果出现后、最终结算前打出（不耗 AP，计入出牌上限；牌库共 3 张）。',
        story: '命运的天平往往只悬于一念之间——翻过硬币的另一面，或许正是生机。',
      },
      en: {
        timing: 'Play after your roll, before final resolution (0 AP, counts toward 3 plays/turn; 3 copies in deck).',
        story: 'Fate balances on a knife-edge—turn the die to its unseen opposite face and defy the omen.',
      },
    },
    dice_allin: {
      'zh-Hant': {
        timing: '自己擲骰結果出現後、最終結算前打出（不耗 AP，計入出牌上限；牌庫共 2 張）。',
        story: '你咬緊牙關壓上全部籌碼，寧可以傷痛換取突破迷霧的唯一缺口。',
      },
      'zh-Hans': {
        timing: '自己掷骰结果出现后、最终结算前打出（不耗 AP，计入出牌上限；牌库共 2 张）。',
        story: '你咬紧牙关压上全部筹码，宁可以伤痛换取突破迷雾的唯一缺口。',
      },
      en: {
        timing: 'Play after your roll, before final resolution (0 AP, counts toward 3 plays/turn; 2 copies in deck).',
        story: 'Gritting your teeth, you pay in blood to force an impossible breakthrough through the mist.',
      },
    },

    // --- 自身行動與生存卡 (5) ---
    self_deep_heal: {
      'zh-Hant': {
        timing: '自己回合行動階段打出（限對自己使用，不耗 AP，計入出牌上限；牌庫共 2 張）。',
        story: '珍貴的濃縮藥瓶散發刺鼻草藥與乙醚氣味，能迅速穩住瀕臨崩潰的傷勢。',
      },
      'zh-Hans': {
        timing: '自己回合行动阶段打出（限对自己使用，不耗 AP，计入出牌上限；牌库共 2 张）。',
        story: '珍贵的浓缩药瓶散发刺鼻草药与乙醚气味，能迅速稳住濒临崩溃的伤势。',
      },
      en: {
        timing: 'Play during your Action Phase (self only, 0 AP, counts toward 3 plays/turn; 2 copies in deck).',
        story: 'A rare vial of concentrated ether and tincture, sharp enough to pull a faltering body back from the brink.',
      },
    },
    self_sedative: {
      'zh-Hant': {
        timing: '自己回合行動階段打出（限對自己使用，不耗 AP，計入出牌上限；牌庫共 3 張）。',
        story: '一小劑鎮靜針劑平息了指尖的顫抖，讓你得以重新握穩手中的提燈。',
      },
      'zh-Hans': {
        timing: '自己回合行动阶段打出（限对自己使用，不耗 AP，计入出牌上限；牌库共 3 张）。',
        story: '一小剂镇静针剂平息了指尖的颤抖，让你得以重新握稳手中的提灯。',
      },
      en: {
        timing: 'Play during your Action Phase (self only, 0 AP, counts toward 3 plays/turn; 3 copies in deck).',
        story: 'A measured dose stills the tremor in your fingers long enough to keep the lantern steady.',
      },
    },
    self_adrenaline: {
      'zh-Hant': {
        timing: '自己回合行動階段打出（限對自己使用，不耗 AP，計入出牌上限；牌庫共 4 張）。',
        story: '恐懼與求生本能點燃了全身神經，你的步伐在石板巷弄間驟然加快。',
      },
      'zh-Hans': {
        timing: '自己回合行动阶段打出（限对自己使用，不耗 AP，计入出牌上限；牌库共 4 张）。',
        story: '恐惧与求生本能点燃了全身神经，你的步伐在石板巷弄间骤然加快。',
      },
      en: {
        timing: 'Play during your Action Phase (self only, 0 AP, counts toward 3 plays/turn; 4 copies in deck).',
        story: 'Dread and survival instinct ignite your nerves, driving you forward through the dark alleys.',
      },
    },
    self_calm_search: {
      'zh-Hant': {
        timing: '自己回合行動階段打出（限對自己使用，不耗 AP，計入出牌上限；牌庫共 3 張）。',
        story: '深吸一口冰冷夜風，你在混亂的現場中冷靜翻檢出被他人忽略的物資。',
      },
      'zh-Hans': {
        timing: '自己回合行动阶段打出（限对自己使用，不耗 AP，计入出牌上限；牌库共 3 张）。',
        story: '深吸一口冰冷夜风，你在混乱的现场中冷静翻检出被他人忽略的物资。',
      },
      en: {
        timing: 'Play during your Action Phase (self only, 0 AP, counts toward 3 plays/turn; 3 copies in deck).',
        story: 'Drawing a slow breath of cold night air, you methodically uncover supplies overlooked in the panic.',
      },
    },
    self_shortcut: {
      'zh-Hant': {
        timing: '自己回合行動階段打出（限對自己使用，不耗 AP，計入出牌上限；牌庫共 3 張）。',
        story: '穿過滿佈青苔的窄巷與鐵門，你繞開了街口警戒，搶先一步抵達目的地。',
      },
      'zh-Hans': {
        timing: '自己回合行动阶段打出（限对自己使用，不耗 AP，计入出牌上限；牌库共 3 张）。',
        story: '穿过满布青苔的窄巷与铁门，你绕开了街口警戒，抢先一步抵达目的地。',
      },
      en: {
        timing: 'Play during your Action Phase (self only, 0 AP, counts toward 3 plays/turn; 3 copies in deck).',
        story: 'Slipping through moss-slick back alleys and rusted gates, you bypass street blockades with silent speed.',
      },
    },

    // --- 幫助卡牌 (6) ---
    help_firstaid: {
      'zh-Hant': {
        timing: '自己回合行動階段打出（可指定全場任意玩家，不耗 AP；僅 2–4 人局加入，共 3 張）。',
        story: '你迅速遞出沾滿碘酒氣味的急救包，為身處險境的同伴包紮止血。',
      },
      'zh-Hans': {
        timing: '自己回合行动阶段打出（可指定全场任意玩家，不耗 AP；仅 2–4 人局加入，共 3 张）。',
        story: '你迅速递出沾满碘酒气味的急救包，为身处险境的同伴包扎止血。',
      },
      en: {
        timing: 'Play during your Action Phase on any investigator (0 AP; 2–4P deck only, 3 copies).',
        story: 'You pass an iodine-scented field kit across the dark, binding an ally’s wounds before shock sets in.',
      },
    },
    help_support: {
      'zh-Hant': {
        timing: '任意玩家（含隊友或 AI）擲骰結算前可隨時插隊打出（不耗 AP；僅 2–4 人局加入，共 3 張）。',
        story: '關鍵時刻的一聲提醒——或是刻意推偏的一把——足以徹底改寫這次檢定的結局。',
      },
      'zh-Hans': {
        timing: '任意玩家（含队友或 AI）掷骰结算前可随时插队打出（不耗 AP；仅 2–4 人局加入，共 3 张）。',
        story: '关键时刻的一声提醒——或是刻意推偏的一把——足以彻底改写这次检定的结局。',
      },
      en: {
        timing: 'Play during any investigator’s roll before resolution (0 AP; 2–4P deck only, 3 copies).',
        story: 'A sharp callout at the crucial second—or a subtle sabotage—can overturn the outcome of any check.',
      },
    },
    help_burden: {
      'zh-Hant': {
        timing: '自己回合行動階段打出（可指定全場任意玩家，不耗 AP；僅 2–4 人局加入，共 2 張）。',
        story: '接過同伴肩上的器材與沉重檔案，讓對方得以騰出雙手爭取寶貴時間。',
      },
      'zh-Hans': {
        timing: '自己回合行动阶段打出（可指定全场任意玩家，不耗 AP；仅 2–4 人局加入，共 2 张）。',
        story: '接过同伴肩上的器材与沉重档案，让对方得以腾出双手争取宝贵时间。',
      },
      en: {
        timing: 'Play during your Action Phase on any investigator (0 AP; 2–4P deck only, 2 copies).',
        story: 'Shouldering part of your companion’s heavy gear frees them to act with renewed urgency.',
      },
    },
    help_guide: {
      'zh-Hant': {
        timing: '自己回合行動階段打出（可指定全場任意玩家，不耗 AP；僅 2–4 人局加入，共 2 張）。',
        story: '沿著你提前在牆角留下的粉筆記號，同伴得以在濃霧中迅速通行。',
      },
      'zh-Hans': {
        timing: '自己回合行动阶段打出（可指定全场任意玩家，不耗 AP；仅 2–4 人局加入，共 2 张）。',
        story: '沿着你提前在墙角留下的粉笔记号，同伴得以在浓雾中迅速通行。',
      },
      en: {
        timing: 'Play during your Action Phase on any investigator (0 AP; 2–4P deck only, 2 copies).',
        story: 'Following the chalk marks you etched along the wet stone walls, your ally navigates the fog effortlessly.',
      },
    },
    help_awaken: {
      'zh-Hant': {
        timing: '自己回合行動階段打出（可指定全場任意玩家，不耗 AP；僅 2–4 人局加入，共 1 張）。',
        story: '清脆的一巴掌與冷泉潑面，硬生生把同伴從麥角低語的恍惚中拉回現實。',
      },
      'zh-Hans': {
        timing: '自己回合行动阶段打出（可指定全场任意玩家，不耗 AP；仅 2–4 人局加入，共 1 张）。',
        story: '清脆的一巴掌与冷泉泼面，硬生生把同伴从麦角低语的恍惚中拉回现实。',
      },
      en: {
        timing: 'Play during your Action Phase on any investigator (0 AP; 2–4P deck only, 1 copy).',
        story: 'Cold water and a firm grip drag your companion back from the edge of ergot-induced delirium.',
      },
    },
    help_dispel: {
      'zh-Hant': {
        timing: '自己回合行動階段打出（可指定全場任意玩家，不耗 AP；僅 2–4 人局加入，共 1 張）。',
        story: '你撕碎扭曲視線的幻象紗幕，在同伴心神失守前築起一道清醒防線。',
      },
      'zh-Hans': {
        timing: '自己回合行动阶段打出（可指定全场任意玩家，不耗 AP；仅 2–4 人局加入，共 1 张）。',
        story: '你撕碎扭曲视线的幻象纱幕，在同伴心神失守前筑起一道清醒防线。',
      },
      en: {
        timing: 'Play during your Action Phase on any investigator (0 AP; 2–4P deck only, 1 copy).',
        story: 'You pierce the veil of creeping hallucinations, shielding an ally’s mind before madness takes root.',
      },
    },

    // --- 弱點卡 (6) ---
    weak_burn: {
      'zh-Hant': {
        timing: '抽到時強制立即亮出並結算（不佔手牌上限與出牌額度，不可棄置規避；牌庫共 2 張）。',
        story: '彷彿吞下燃燒的炭火，四肢與血管湧起劇烈灼痛——歷史上稱之為「聖安東尼之火」。',
      },
      'zh-Hans': {
        timing: '抽到时强制立即亮出并结算（不占手牌上限与出牌额度，不可弃置规避；牌库共 2 张）。',
        story: '仿佛吞下燃烧的炭火，四肢与血管涌起剧烈灼痛——历史上称之为「圣安东尼之火」。',
      },
      en: {
        timing: 'Forced reveal & resolve immediately when drawn (ignores hand limit & play quota; 2 copies in deck).',
        story: 'Liquid fire surges through your limbs as though you swallowed live coals—the dreaded St. Anthony’s Fire.',
      },
    },
    weak_vision: {
      'zh-Hant': {
        timing: '抽到時強制立即亮出並結算（不佔手牌上限與出牌額度，不可棄置規避；牌庫共 1 張）。',
        story: '眼前的街道與字跡開始如融蠟般扭曲滑落，讓你難以辨清線索與陷阱的界線。',
      },
      'zh-Hans': {
        timing: '抽到时强制立即亮出并结算（不占手牌上限与出牌额度，不可弃置规避；牌库共 1 张）。',
        story: '眼前的街道与字迹开始如融蜡般扭曲滑落，让你难以辨清线索与陷阱的界线。',
      },
      en: {
        timing: 'Forced reveal & resolve immediately when drawn (ignores hand limit & play quota; 1 copy in deck).',
        story: 'Cobblestones and ink melt like wax before your eyes, blurring every clue into treacherous mirages.',
      },
    },
    weak_lockdown: {
      'zh-Hant': {
        timing: '抽到時強制立即亮出並結算（不佔手牌上限與出牌額度，不可棄置規避；牌庫共 2 張）。',
        story: '憲兵與巡邏隊封鎖了通往村郊的石橋與小徑，任何靠近祭壇的行動都變得寸步難行。',
      },
      'zh-Hans': {
        timing: '抽到时强制立即亮出并结算（不占手牌上限与出牌额度，不可弃置规避；牌库共 2 张）。',
        story: '宪兵与巡逻队封锁了通往村郊的石桥与小径，任何靠近祭坛的行动都变得寸步难行。',
      },
      en: {
        timing: 'Forced reveal & resolve immediately when drawn (ignores hand limit & play quota; 2 copies in deck).',
        story: 'Gendarmes barricade the bridges and lanes leading out of town, choking every route toward the altar.',
      },
    },
    weak_hysteria: {
      'zh-Hant': {
        timing: '抽到時強制立即亮出並結算（不佔手牌上限與出牌額度，不可棄置規避；牌庫共 1 張）。',
        story: '驚恐的尖叫在廣場此起彼落，失控的人群撲向隊伍中看來最鎮定的那個人。',
      },
      'zh-Hans': {
        timing: '抽到时强制立即亮出并结算（不占手牌上限与出牌额度，不可弃置规避；牌库共 1 张）。',
        story: '惊恐的尖叫在广场此起彼落，失控的人群扑向队伍中看来最镇定的那个人。',
      },
      en: {
        timing: 'Forced reveal & resolve immediately when drawn (ignores hand limit & play quota; 1 copy in deck).',
        story: 'Panic erupts across the square as a frenzied mob lashes out at the strongest figure standing.',
      },
    },
    weak_ergot: {
      'zh-Hant': {
        timing: '抽到時強制立即亮出並結算（不佔手牌上限與出牌額度，不可棄置規避；牌庫共 2 張）。',
        story: '空氣中瀰漫著黑麥霉菌的甜膩腥氣，所有人的腦海同時閃現揮之不去的惡夢殘影。',
      },
      'zh-Hans': {
        timing: '抽到时强制立即亮出并结算（不占手牌上限与出牌额度，不可弃置规避；牌库共 2 张）。',
        story: '空气中弥漫着黑麦霉菌的甜腻腥气，所有人的脑海同时闪现挥之不去的恶梦残影。',
      },
      en: {
        timing: 'Forced reveal & resolve immediately when drawn (ignores hand limit & play quota; 2 copies in deck).',
        story: 'The sickly perfume of ergot fungus hangs thick in the mist, forcing every mind to relive waking nightmares.',
      },
    },
    weak_abyss: {
      'zh-Hant': {
        timing: '抽到時強制立即亮出並結算（不佔手牌上限與出牌額度，不可棄置規避；牌庫共 2 張）。',
        story: '一陣不屬於人間的低沉共鳴自地底湧上，胸懷秘密的調查員瞬間感到四肢沉重如鉛。',
      },
      'zh-Hans': {
        timing: '抽到时强制立即亮出并结算（不占手牌上限与出牌额度，不可弃置规避；牌库共 2 张）。',
        story: '一阵不属于人间的低沉共鸣自地底涌上，胸怀秘密的调查员瞬间感到四肢沉重如铅。',
      },
      en: {
        timing: 'Forced reveal & resolve immediately when drawn (ignores hand limit & play quota; 2 copies in deck).',
        story: 'An unearthly resonance rises from beneath the cobblestones, weighing down every bearer of a secret.',
      },
    },
    cardBack: {
      'zh-Hant': {
        timing: '共同牌庫背面與秘密身分辨認卡未翻開時之牌背。',
        story: '1951 年龐特聖埃斯普里河谷小鎮的提燈與麥穗紋章，象徵隱藏在迷霧背後的未知命運。',
      },
      'zh-Hans': {
        timing: '共同牌库背面与秘密身份辨认卡未翻开时之牌背。',
        story: '1951 年庞特圣埃斯普里河谷小镇的提灯与麦穗纹章，象征隐藏在迷雾背后的未知命运。',
      },
      en: {
        timing: 'Shared deck back and concealed cover for Secret Identity Cards.',
        story: 'The Gothic lantern and blighted wheat crest of Pont-Saint-Esprit, 1951—veiling the fate waiting beneath.',
      },
    },
  };

  // 根據圖片路徑自動反查對應卡牌／地點／身分／階段／結局的當前語系四段式結構化翻譯（供 Lightbox 方案一與卡圖詳情顯示）
  function describeCardByImage(src, playerCount = 3) {
    if (!src) return null;
    const norm = (p) => String(p || '').split('/').pop();
    const targetFile = norm(src);
    const d = getDomain();
    const L = DETAIL_LABELS[currentLocale] || DETAIL_LABELS['zh-Hant'];
    const getLore = (key) => (CARD_DETAIL_LORE[key] && (CARD_DETAIL_LORE[key][currentLocale] || CARD_DETAIL_LORE[key]['zh-Hant'])) || null;

    if (typeof LOCATION_DEFS !== 'undefined') {
      for (const id of Object.keys(LOCATION_DEFS)) {
        if (norm(LOCATION_DEFS[id].image) === targetFile) {
          const info = d.locations[id];
          const lore = getLore(id);
          return {
            title: `${LOCATION_DEFS[id].number}. ${info.name}`,
            category: t('codex.cat.locations'),
            subtitle: `${info.checkLabel} — ${info.effectDesc}`,
            ribbon: L.ribbon,
            langTag: L.langTag,
            timingLabel: L.locTiming,
            timing: lore ? lore.timing : info.checkLabel,
            storyLabel: L.locStory,
            story: lore ? lore.story : '',
            effectLabel: L.locEffect,
            effect: `${info.checkLabel}. ${info.effectDesc}`,
          };
        }
      }
    }
    if (typeof ROLE_DEFS !== 'undefined') {
      for (const id of Object.keys(ROLE_DEFS)) {
        if (norm(ROLE_DEFS[id].image) === targetFile) {
          const info = d.roles[id];
          const lore = getLore(id);
          return {
            title: info.name,
            category: t('codex.cat.roles'),
            subtitle: info.goalSummary,
            ribbon: L.ribbon,
            langTag: L.langTag,
            timingLabel: L.roleTiming,
            timing: lore ? lore.timing : '',
            storyLabel: L.roleStory,
            story: lore ? lore.story : '',
            effectLabel: L.roleEffect,
            effect: info.goalSummary,
          };
        }
      }
    }
    if (typeof STAGE_DEFS !== 'undefined') {
      for (const s of Object.keys(STAGE_DEFS)) {
        if (norm(STAGE_DEFS[s].image) === targetFile) {
          const info = d.stages[s];
          const lore = getLore(`stage_${s}`);
          const objText = info.shortObjective(playerCount);
          return {
            title: info.name,
            category: t('codex.badge.stage', { n: s }),
            subtitle: objText,
            ribbon: L.ribbon,
            langTag: L.langTag,
            timingLabel: L.stageTiming,
            timing: lore ? lore.timing : '',
            storyLabel: L.stageStory,
            story: lore ? lore.story : '',
            effectLabel: L.stageEffect,
            effect: objText,
          };
        }
      }
    }
    if (typeof ENDING_DEFS !== 'undefined') {
      for (const e of Object.keys(ENDING_DEFS)) {
        if (norm(ENDING_DEFS[e].image) === targetFile) {
          const info = d.endings[e];
          const lore = getLore(`ending_${e}`);
          const resText = `${info.codexDesc} — ${info.defaultReason}`;
          return {
            title: info.name,
            category: t('codex.badge.ending', { n: e }),
            subtitle: info.codexDesc,
            ribbon: L.ribbon,
            langTag: L.langTag,
            timingLabel: L.endingTiming,
            timing: lore ? lore.timing : '',
            storyLabel: L.endingStory,
            story: lore ? lore.story : '',
            effectLabel: L.endingEffect,
            effect: resText,
          };
        }
      }
    }
    if (typeof CARD_DEFS !== 'undefined') {
      for (const id of Object.keys(CARD_DEFS)) {
        if (norm(CARD_DEFS[id].image) === targetFile) {
          const info = d.cards[id];
          const lore = getLore(id);
          const isWeak = CARD_DEFS[id].type === 'weakness';
          return {
            title: info.name,
            category: info.categoryLabel,
            subtitle: info.summary,
            ribbon: L.ribbon,
            langTag: L.langTag,
            timingLabel: isWeak ? L.weakTiming : L.cardTiming,
            timing: lore ? lore.timing : '',
            storyLabel: isWeak ? L.weakStory : L.cardStory,
            story: lore ? lore.story : '',
            effectLabel: isWeak ? L.weakEffect : L.cardEffect,
            effect: info.summary,
          };
        }
      }
    }
    if (typeof CARD_IMAGES !== 'undefined' && norm(CARD_IMAGES.cardBack) === targetFile) {
      const info = d.cards.cardBack;
      const lore = getLore('cardBack');
      return {
        title: info.name,
        category: info.categoryLabel,
        subtitle: info.summary,
        ribbon: L.ribbon,
        langTag: L.langTag,
        timingLabel: L.cardTiming,
        timing: lore ? lore.timing : '',
        storyLabel: L.cardStory,
        story: lore ? lore.story : '',
        effectLabel: L.cardEffect,
        effect: info.summary,
      };
    }
    return null;
  }

  // 將當前語系字典同步寫回全域資料定義（保留原有物件參考與 39 張原圖路徑不變）
  function applyToDataDefs() {
    const d = getDomain();

    if (typeof LOCATION_DEFS !== 'undefined') {
      for (const id of Object.keys(LOCATION_DEFS)) {
        const info = d.locations[id];
        if (info) {
          LOCATION_DEFS[id].name = info.name;
          LOCATION_DEFS[id].shortName = info.shortName;
          LOCATION_DEFS[id].checkLabel = info.checkLabel;
          LOCATION_DEFS[id].effectDesc = info.effectDesc;
        }
      }
    }
    if (typeof ROLE_DEFS !== 'undefined') {
      for (const id of Object.keys(ROLE_DEFS)) {
        const info = d.roles[id];
        if (info) {
          ROLE_DEFS[id].name = info.name;
          ROLE_DEFS[id].goalSummary = info.goalSummary;
        }
      }
    }
    if (typeof STAGE_DEFS !== 'undefined') {
      for (const s of Object.keys(STAGE_DEFS)) {
        const info = d.stages[s];
        if (info) {
          STAGE_DEFS[s].name = info.name;
          STAGE_DEFS[s].kicker = info.kicker;
          STAGE_DEFS[s].shortObjective = info.shortObjective;
        }
      }
    }
    if (typeof ENDING_DEFS !== 'undefined') {
      for (const e of Object.keys(ENDING_DEFS)) {
        const info = d.endings[e];
        if (info) {
          ENDING_DEFS[e].name = info.name;
          ENDING_DEFS[e].kicker = info.kicker;
          ENDING_DEFS[e].codexDesc = info.codexDesc;
          ENDING_DEFS[e].defaultReason = info.defaultReason;
        }
      }
    }
    if (typeof CARD_DEFS !== 'undefined') {
      for (const id of Object.keys(CARD_DEFS)) {
        const info = d.cards[id];
        if (info) {
          CARD_DEFS[id].name = info.name;
          CARD_DEFS[id].categoryLabel = info.categoryLabel;
          CARD_DEFS[id].summary = info.summary;
        }
      }
    }
  }

  function applyDocumentLang() {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = currentLocale;
      document.documentElement.classList.remove('lang-zh-Hant', 'lang-zh-Hans', 'lang-en');
      document.documentElement.classList.add(`lang-${currentLocale}`);
      document.title = t('doc.title');
    }
  }

  function setLocale(nextLocale) {
    if (!SUPPORTED_LOCALES.includes(nextLocale)) return false;
    if (nextLocale === currentLocale) return true;
    currentLocale = nextLocale;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, currentLocale);
      }
    } catch (e) {
      // 忽略存儲限制
    }
    applyToDataDefs();
    applyDocumentLang();
    listeners.forEach((fn) => {
      try {
        fn(currentLocale);
      } catch (err) {
        console.error('[I18N] subscriber error:', err);
      }
    });
    return true;
  }

  function getLocale() {
    return currentLocale;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function renderSwitcherHtml(variant = 'topbar') {
    const opts = [
      { code: 'zh-Hant', label: '繁', title: '繁體中文' },
      { code: 'zh-Hans', label: '简', title: '简体中文' },
      { code: 'en', label: 'EN', title: 'English' },
    ];
    return `
      <div class="lang-switcher variant-${variant}" role="group" aria-label="Language Switcher">
        ${opts
          .map(
            (o) => `
          <button
            type="button"
            class="lang-btn ${currentLocale === o.code ? 'is-active' : ''}"
            data-set-locale="${o.code}"
            title="${o.title}"
            aria-pressed="${currentLocale === o.code ? 'true' : 'false'}"
          >${o.label}</button>
        `
          )
          .join('')}
      </div>
    `;
  }

  // 啟動即刻套用初始語系至 DOM 與資料定義
  applyToDataDefs();
  applyDocumentLang();

  return {
    SUPPORTED_LOCALES,
    STORAGE_KEY,
    getLocale,
    setLocale,
    subscribe,
    t,
    tLog,
    translatePhrase,
    formatLogEntry,
    getDomain,
    getBadge,
    getDefaultNames,
    localizeDefaultName,
    resolveCardImage,
    describeCardByImage,
    applyToDataDefs,
    renderSwitcherHtml,
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  if (typeof globalThis !== 'undefined') {
    globalThis.I18N = I18N;
  }
  module.exports = { I18N };
}
