/**
 * TAROT HEART のキャラと技のデータ
 *
 * 技(move):
 *   anim  [[ポーズ名 or ポーズ, 到達時刻(秒)], ...]  前のポーズから補間する。最後の時刻が技の長さ
 *   hit   { t0, t1, x, w, y, h, dmg, stun, bstun, push, kd, launch, lvl, chip, blood, heavy }
 *         x..x+w は体の中心から前方向、y..y+h は床からの高さ。lvl: "mid" | "low"(しゃがみガード) | "high"(立ちガード)
 *         kd: 転ばせる / launch: 打ち上げる速さ
 *   grab  { t0, t1, range, dmg, kind }  投げ・つかみ(ガード不可)
 *   proj  { t, type }  飛び道具を出す(index.js の PROJ)
 *   dash  [[t0, t1, vx]]  前へ進む
 *   armor [t0, t1]  ひるまない(ダメージは受ける)   invuln [t0, t1]  無敵
 *   air   空中技(着地で終わる)   pass  移動中は相手をすり抜ける
 * 必殺技のコマンドは向きに対する相対方向: F(前) B(後ろ) D(下) U(上)、ボタン P(パンチ) K(キック)
 */
import { LOOKS } from "./looks.js";

// ---- 全キャラ共通の通常技 (reach: 武器のぶんだけ届く距離を足す、slow: 遅さ、pow: 威力) ----
function normals({ reach = 0, slow = 0, pow = 1 }) {
    const s = (t) => +(t * (1 + slow)).toFixed(3);
    const d = (v) => Math.round(v * pow);
    return {
        jab: {
            anim: [["jabPre", s(0.05)], ["jab", s(0.09)], ["jab", s(0.16)], ["stand", s(0.25)]],
            hit: { t0: s(0.07), t1: s(0.14), x: 4, w: 26 + reach, y: 36, h: 18, dmg: d(40), stun: 0.26, bstun: 0.16, push: 70, lvl: "mid" },
            cancel: true,
        },
        upper: {
            anim: [["upperPre", s(0.08)], ["upper", s(0.16)], ["upper", s(0.3)], ["stand", s(0.48)]],
            hit: { t0: s(0.1), t1: s(0.2), x: 2, w: 28, y: 18, h: 56, dmg: d(110), stun: 0.5, bstun: 0.22, push: 40, launch: 380, kd: true, lvl: "mid", blood: 8, heavy: true },
        },
        kick: {
            anim: [["kickPre", s(0.08)], ["kick", s(0.14)], ["kick", s(0.24)], ["stand", s(0.36)]],
            hit: { t0: s(0.11), t1: s(0.22), x: 8, w: 30, y: 24, h: 20, dmg: d(60), stun: 0.3, bstun: 0.18, push: 110, lvl: "mid" },
            cancel: true,
        },
        round: {
            anim: [["roundPre", s(0.12)], ["round", s(0.22)], ["round", s(0.34)], ["stand", s(0.5)]],
            hit: { t0: s(0.18), t1: s(0.3), x: 6, w: 36 + reach * 0.5, y: 34, h: 26, dmg: d(90), stun: 0.5, bstun: 0.22, push: 160, launch: 200, kd: true, lvl: "mid", blood: 5, heavy: true },
        },
        sweep: {
            anim: [["sweepPre", s(0.08)], ["sweep", s(0.16)], ["sweep", s(0.3)], ["crouch", s(0.46)]],
            hit: { t0: s(0.12), t1: s(0.26), x: 6, w: 38 + reach * 0.6, y: 0, h: 12, dmg: d(70), stun: 0.4, bstun: 0.2, push: 60, kd: true, lvl: "low" },
            crouchEnd: true,
        },
        cjab: {
            anim: [["crouch", 0.03], ["sweepPre", s(0.06)], ["lowSlash", s(0.1)], ["crouch", s(0.22)]],
            hit: { t0: s(0.06), t1: s(0.13), x: 4, w: 24 + reach, y: 8, h: 18, dmg: d(30), stun: 0.22, bstun: 0.14, push: 60, lvl: "low" },
            crouchEnd: true, cancel: true,
        },
        jpunch: {
            anim: [["jpunch", 0.06], ["jpunch", 2]], air: true,
            hit: { t0: 0.04, t1: 0.5, x: 2, w: 26 + reach * 0.6, y: 18, h: 26, dmg: d(60), stun: 0.34, bstun: 0.18, push: 70, lvl: "high" },
        },
        jkick: {
            anim: [["jkick", 0.07], ["jkick", 2]], air: true,
            hit: { t0: 0.05, t1: 0.5, x: 4, w: 30, y: 8, h: 26, dmg: d(70), stun: 0.36, bstun: 0.2, push: 90, lvl: "high", blood: 3 },
        },
        throw: {
            anim: [["throwGrab", 0.08], ["throwGrab", 0.16], ["stand", 0.3]],
            grab: { t0: 0.04, t1: 0.1, range: 34, dmg: d(120), kind: "toss" },
        },
        throwHit: { anim: [["throwGrab", 0.06], ["throwToss", 0.3], ["throwToss", 0.42], ["stand", 0.6]] },
    };
}

// ---- 必殺技 ----
const SPECIALS = {
    fool: {
        bundle: {
            cmd: ["B", "F"], btn: "P", name: { en: "Wanderer's Bundle", ja: "放浪の包み", zh: "流浪包袱" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "bundle" },
        },
        dog: {
            cmd: ["D", "F"], btn: "K", name: { en: "White Dog", ja: "白い犬", zh: "白犬" },
            anim: [["crouch", 0.1], ["cast", 0.2], ["cast", 0.3], ["stand", 0.46]], proj: { t: 0.16, type: "dog" },
        },
        leap: {
            cmd: ["D", "B"], btn: "P", name: { en: "Step off the Cliff", ja: "崖っぷちの一歩", zh: "悬崖一步" },
            anim: [["jumpUp", 0.12], ["jumpUp", 0.5]], leap: true, invuln: [0.08, 0.5],
        },
        leapFall: {
            anim: [["jkick", 0.05], ["jkick", 3]], air: true,
            hit: { t0: 0, t1: 3, x: -14, w: 30, y: -6, h: 30, dmg: 100, stun: 0.5, bstun: 0.24, push: 60, kd: true, lvl: "high", blood: 6, heavy: true },
        },
    },
    magician: {
        element: {
            cmd: ["B", "F"], btn: "P", name: { en: "Four Elements", ja: "四大元素", zh: "四大元素" },
            anim: [["castPre", 0.1], ["cast", 0.18], ["cast", 0.32], ["stand", 0.46]], proj: { t: 0.16, type: "element" },
        },
        pentacle: {
            cmd: ["D", "F"], btn: "P", name: { en: "Pentacle Seal", ja: "ペンタクルの封印", zh: "星币封印" },
            anim: [["crouch", 0.08], ["castPre", 0.2], ["castPre", 0.4], ["stand", 0.56]], proj: { t: 0.2, type: "pentacle" },
        },
        flash: {
            cmd: ["D", "B"], btn: "K", name: { en: "Sword of Light", ja: "光の剣", zh: "光之剑" },
            anim: [["slashPre", 0.1], ["slash", 0.16], ["slash", 0.34], ["stand", 0.52]], dash: [[0.1, 0.3, 430]], pass: true, invuln: [0.1, 0.3],
            hit: { t0: 0.11, t1: 0.3, x: -6, w: 36, y: 10, h: 50, dmg: 90, stun: 0.5, bstun: 0.24, push: 40, kd: true, launch: 160, lvl: "mid", blood: 6, heavy: true },
        },
    },
    strength: {
        lion: {
            cmd: ["B", "F"], btn: "K", name: { en: "Lion's Charge", ja: "獅子の突進", zh: "狮子冲锋" },
            anim: [["roar", 0.14], ["roar", 0.36], ["stand", 0.56]], proj: { t: 0.16, type: "lion" },
        },
        grab: {
            cmd: ["D", "F"], btn: "P", name: { en: "Mighty Grip", ja: "剛腕掴み", zh: "刚腕擒拿" },
            anim: [["throwGrab", 0.12], ["throwGrab", 0.22], ["stand", 0.42]], dash: [[0.02, 0.14, 160]],
            grab: { t0: 0.06, t1: 0.16, range: 44, dmg: 160, kind: "slam" },
        },
        roar: {
            cmd: ["D", "B"], btn: "P", name: { en: "Roar", ja: "獅子の咆哮", zh: "狮吼" },
            anim: [["roar", 0.1], ["roar", 0.42], ["stand", 0.6]], armor: [0.04, 0.4], roar: true,
            hit: { t0: 0.1, t1: 0.3, x: 0, w: 62, y: 0, h: 70, dmg: 50, stun: 0.6, bstun: 0.3, push: 280, lvl: "mid" },
        },
    },
    death: {
        scythe: {
            cmd: ["B", "F"], btn: "P", name: { en: "Reaper's Scythe", ja: "死の鎌", zh: "死亡镰刀" },
            anim: [["slashPre", 0.12], ["slash", 0.2], ["slash", 0.4], ["stand", 0.56]], proj: { t: 0.18, type: "scythe" }, noWeapon: true,
        },
        reap: {
            cmd: ["D", "F"], btn: "K", name: { en: "Harvest", ja: "刈り取り", zh: "收割" },
            anim: [["sweepPre", 0.12], ["lowSlash", 0.2], ["lowSlash", 0.36], ["crouch", 0.54]], dash: [[0.08, 0.22, 230]],
            hit: { t0: 0.14, t1: 0.3, x: 0, w: 62, y: 0, h: 16, dmg: 90, stun: 0.5, bstun: 0.24, push: 60, kd: true, lvl: "low", blood: 6 },
            crouchEnd: true,
        },
        drain: {
            cmd: ["D", "B"], btn: "P", name: { en: "Soul Drain", ja: "魂吸い", zh: "吸魂" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.62], ["stand", 0.78]], proj: { t: 0.18, type: "soulhand" },
        },
    },
    tower: {
        bolt: {
            cmd: ["B", "F"], btn: "P", name: { en: "Lightning Strike", ja: "落雷", zh: "落雷" },
            anim: [["castPre", 0.16], ["castPre", 0.5], ["stand", 0.66]], proj: { t: 0.14, type: "lightning" }, armor: [0.05, 0.4],
        },
        rock: {
            cmd: ["D", "F"], btn: "P", name: { en: "Falling Masonry", ja: "瓦礫投げ", zh: "投掷瓦砾" },
            anim: [["throwToss", 0.2], ["cast", 0.3], ["cast", 0.44], ["stand", 0.6]], proj: { t: 0.26, type: "rock" }, armor: [0.05, 0.3],
        },
        quake: {
            cmd: ["D", "B"], btn: "K", name: { en: "Collapse Stomp", ja: "崩落の踏みつけ", zh: "崩塌践踏" },
            anim: [["stompUp", 0.2], ["stomp", 0.28], ["stomp", 0.46], ["stand", 0.62]], proj: { t: 0.27, type: "shock" }, armor: [0.05, 0.3], shake: 0.3,
        },
    },
    priestess: {
        moonorb: {
            cmd: ["B", "F"], btn: "P", name: { en: "Moon Mirror", ja: "月の水鏡", zh: "月之水镜" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "moonorb" },
        },
        scroll: {
            cmd: ["D", "F"], btn: "P", name: { en: "Sealing Scroll", ja: "巻物の封", zh: "封印卷轴" },
            anim: [["cast", 0.12], ["cast", 0.62], ["stand", 0.76]], proj: { t: 0.14, type: "scroll" },
        },
        ward: {
            cmd: ["D", "B"], btn: "K", name: { en: "Pillar Ward (counter)", ja: "柱の結界(当て身)", zh: "双柱结界(反击)" },
            anim: [["block", 0.06], ["block", 0.55], ["stand", 0.7]], counter: [0.04, 0.5],
        },
        counterStrike: {
            anim: [["slashPre", 0.04], ["slash", 0.12], ["slash", 0.3], ["stand", 0.45]], invuln: [0, 0.2],
            hit: { t0: 0.04, t1: 0.16, x: -4, w: 34, y: 10, h: 50, dmg: 110, stun: 0.6, bstun: 0.3, push: 60, kd: true, launch: 260, lvl: "mid", blood: 4, heavy: true },
        },
    },
    empress: {
        petal: {
            cmd: ["B", "F"], btn: "P", name: { en: "Harvest Storm", ja: "麦穂の嵐", zh: "麦穗风暴" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "petal" },
        },
        thorns: {
            cmd: ["D", "F"], btn: "K", name: { en: "Embrace of Thorns", ja: "茨の抱擁", zh: "荆棘拥抱" },
            anim: [["crouch", 0.08], ["castPre", 0.2], ["castPre", 0.42], ["stand", 0.58]], proj: { t: 0.18, type: "thorns" },
        },
        bloom: {
            cmd: ["D", "B"], btn: "P", name: { en: "Blessing of Plenty (heal)", ja: "豊穣の恵み(回復)", zh: "丰饶恩惠(回复)" },
            anim: [["win", 0.25], ["win", 0.75], ["stand", 0.9]], heal: { t: 0.6, amount: 70 },
        },
    },
    emperor: {
        ankh: {
            cmd: ["B", "F"], btn: "P", name: { en: "Scepter Bolt", ja: "王笏の光弾", zh: "王笏光弹" },
            anim: [["castPre", 0.1], ["cast", 0.18], ["cast", 0.32], ["stand", 0.46]], proj: { t: 0.16, type: "ankh" },
        },
        charge: {
            cmd: ["D", "F"], btn: "K", name: { en: "Throne Charge", ja: "玉座の突進", zh: "王座冲撞" },
            anim: [["roundPre", 0.1], ["jab", 0.18], ["jab", 0.42], ["stand", 0.58]], dash: [[0.1, 0.36, 260]], armor: [0.05, 0.36],
            hit: { t0: 0.12, t1: 0.36, x: 0, w: 30, y: 16, h: 44, dmg: 95, stun: 0.5, bstun: 0.26, push: 160, kd: true, launch: 170, lvl: "mid", blood: 4, heavy: true },
        },
        ram: {
            cmd: ["D", "B"], btn: "P", name: { en: "Ram's Horn", ja: "牡羊の角", zh: "牡羊之角" },
            anim: [["upper", 0.08], ["upper", 3]], air: true, jumpV: [40, 340], invuln: [0, 0.18],
            hit: { t0: 0, t1: 0.45, x: 0, w: 26, y: 20, h: 50, dmg: 105, stun: 0.5, bstun: 0.26, push: 40, kd: true, launch: 360, lvl: "mid", blood: 5, heavy: true },
        },
    },
    chariot: {
        sphinx: {
            cmd: ["B", "F"], btn: "K", name: { en: "Sphinx Rush", ja: "スフィンクス突撃", zh: "斯芬克斯突击" },
            anim: [["roar", 0.14], ["roar", 0.36], ["stand", 0.56]], proj: { t: 0.16, type: "sphinx" },
        },
        triumph: {
            cmd: ["D", "F"], btn: "P", name: { en: "Triumphal Charge", ja: "凱旋の突進", zh: "凯旋冲锋" },
            anim: [["slashPre", 0.08], ["jab", 0.14], ["jab", 0.36], ["stand", 0.5]], dash: [[0.08, 0.3, 380]],
            hit: { t0: 0.1, t1: 0.3, x: 0, w: 30, y: 20, h: 40, dmg: 85, stun: 0.5, bstun: 0.24, push: 120, kd: true, launch: 150, lvl: "mid", blood: 3, heavy: true },
        },
        dive: {
            cmd: ["D", "B"], btn: "K", name: { en: "Star Canopy Dive", ja: "星天蓋の跳躍", zh: "星盖飞跃" },
            anim: [["jumpUp", 0.1], ["jkick", 0.35], ["jkick", 3]], air: true, jumpV: [60, 380], diveAt: { t: 0.32, vx: 260, vy: -330 },
            hit: { t0: 0.32, t1: 3, x: 0, w: 30, y: -6, h: 30, dmg: 90, stun: 0.5, bstun: 0.24, push: 80, kd: true, launch: 160, lvl: "high", blood: 4, heavy: true },
        },
    },
    devil: {
        hellfire: {
            cmd: ["B", "F"], btn: "P", name: { en: "Infernal Torch", ja: "地獄の松明", zh: "地狱火炬" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "hellfire" },
        },
        chain: {
            cmd: ["D", "F"], btn: "P", name: { en: "Binding Chain", ja: "束縛の鎖", zh: "束缚锁链" },
            anim: [["cast", 0.12], ["cast", 0.62], ["stand", 0.76]], proj: { t: 0.14, type: "chain" },
        },
        shadow: {
            cmd: ["D", "B"], btn: "K", name: { en: "Shadow Step", ja: "影渡り", zh: "影渡" },
            anim: [["crouch", 0.1], ["crouch", 0.3]], warp: true, next: "warpStrike", invuln: [0.05, 0.3],
        },
        warpStrike: {
            anim: [["slashPre", 0.06], ["slash", 0.14], ["slash", 0.3], ["stand", 0.46]],
            hit: { t0: 0.08, t1: 0.18, x: 0, w: 30, y: 14, h: 46, dmg: 90, stun: 0.5, bstun: 0.26, push: 80, kd: true, launch: 200, lvl: "mid", blood: 5, heavy: true },
        },
    },
    moon: {
        clone: {
            cmd: ["B", "F"], btn: "P", name: { en: "Phantom Double", ja: "幻影分身", zh: "幻影分身" },
            anim: [["cast", 0.12], ["cast", 0.3], ["stand", 0.46]], proj: { t: 0.14, type: "clone" },
        },
        dew: {
            cmd: ["D", "F"], btn: "P", name: { en: "Moonlit Dew", ja: "月光の雫", zh: "月光露滴" },
            anim: [["castPre", 0.14], ["castPre", 0.44], ["stand", 0.58]], proj: { t: 0.16, type: "dew" },
        },
        claw: {
            cmd: ["D", "B"], btn: "K", name: { en: "Crayfish Claw", ja: "ザリガニの爪", zh: "螯虾之钳" },
            anim: [["sweepPre", 0.08], ["lowSlash", 0.16], ["lowSlash", 0.34], ["crouch", 0.5]], dash: [[0.06, 0.26, 300]],
            hit: { t0: 0.1, t1: 0.28, x: 0, w: 40, y: 0, h: 16, dmg: 80, stun: 0.45, bstun: 0.24, push: 70, kd: true, launch: 120, lvl: "low", blood: 3 },
            crouchEnd: true,
        },
    },
    hierophant: {
        keys: {
            cmd: ["B", "F"], btn: "P", name: { en: "Keys of Heaven", ja: "天の鍵", zh: "天国之钥" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "keys" },
        },
        holy: {
            cmd: ["D", "F"], btn: "P", name: { en: "Triple Cross", ja: "三重の十字", zh: "三重十字" },
            anim: [["slashPre", 0.12], ["slash", 0.22], ["slash", 0.44], ["stand", 0.6]], proj: { t: 0.2, type: "holy" }, shake: 0.15,
        },
        excommunicate: {
            cmd: ["D", "B"], btn: "K", name: { en: "Excommunication", ja: "破門", zh: "破门" },
            anim: [["throwGrab", 0.12], ["throwGrab", 0.22], ["stand", 0.42]], dash: [[0.02, 0.14, 140]],
            grab: { t0: 0.06, t1: 0.16, range: 44, dmg: 150, kind: "slam" },
        },
    },
    lovers: {
        arrow: {
            cmd: ["B", "F"], btn: "P", name: { en: "Arrow of Love", ja: "愛の矢", zh: "爱之箭" },
            anim: [["castPre", 0.1], ["cast", 0.18], ["cast", 0.3], ["stand", 0.44]], proj: { t: 0.16, type: "arrow" },
        },
        apple: {
            cmd: ["D", "F"], btn: "K", name: { en: "Forbidden Apple (charm)", ja: "林檎の誘惑(魅了)", zh: "禁果诱惑(魅惑)" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "apple" },
        },
        flutter: {
            cmd: ["D", "B"], btn: "P", name: { en: "Angel's Flutter", ja: "天使の羽ばたき", zh: "天使振翅" },
            anim: [["jumpUp", 0.1], ["jump", 3]], air: true, jumpV: [-150, 330], invuln: [0, 0.35],
        },
    },
    hermit: {
        lantern: {
            cmd: ["B", "F"], btn: "P", name: { en: "Star Lantern", ja: "星のランタン", zh: "星之提灯" },
            anim: [["castPre", 0.14], ["cast", 0.22], ["cast", 0.36], ["stand", 0.52]], proj: { t: 0.2, type: "lantern" },
        },
        poke: {
            cmd: ["D", "F"], btn: "P", name: { en: "Staff Thrust", ja: "杖の一突き", zh: "杖击" },
            anim: [["jabPre", 0.1], ["jab", 0.18], ["jab", 0.38], ["stand", 0.54]], dash: [[0.08, 0.2, 120]],
            hit: { t0: 0.12, t1: 0.26, x: 6, w: 62, y: 30, h: 16, dmg: 80, stun: 0.45, bstun: 0.24, push: 150, kd: true, launch: 150, lvl: "mid", heavy: true },
        },
        recluse: {
            cmd: ["D", "B"], btn: "K", name: { en: "Recluse (fade)", ja: "隠遁(姿を消す)", zh: "隐遁(隐身)" },
            anim: [["crouch", 0.1], ["crouch", 0.3], ["stand", 0.4]], cloak: 2.2,
        },
    },
    wheel: {
        wheelroll: {
            cmd: ["B", "F"], btn: "K", name: { en: "Wheel of Fate (random size)", ja: "運命の輪(大きさは運)", zh: "命运之轮(大小随机)" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "wheel" },
        },
        roulette: {
            cmd: ["D", "F"], btn: "P", name: { en: "Roulette of Fortune", ja: "吉凶のルーレット", zh: "吉凶轮盘" },
            anim: [["win", 0.2], ["win", 0.6], ["cast", 0.7], ["cast", 0.85], ["stand", 1.0]], roulette: 0.62,
        },
        spin: {
            cmd: ["D", "B"], btn: "K", name: { en: "Turning Wheel", ja: "輪転", zh: "轮转" },
            anim: [["crouch", 0.08], ["air", 0.2], ["air", 0.42], ["stand", 0.56]], dash: [[0.08, 0.42, 300]], pass: true,
            hit: { t0: 0.1, t1: 0.42, x: -8, w: 34, y: 6, h: 40, dmg: 85, stun: 0.5, bstun: 0.26, push: 90, kd: true, launch: 180, lvl: "mid", blood: 3, heavy: true },
        },
    },
    justice: {
        scales: {
            cmd: ["B", "F"], btn: "P", name: { en: "Scales of Judgment", ja: "天秤の裁き", zh: "天秤审判" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "scales" },
        },
        verdict: {
            cmd: ["D", "F"], btn: "P", name: { en: "Sword of Justice (overhead)", ja: "正義の剣(中段)", zh: "正义之剑(中段)" },
            anim: [["slashPre", 0.16], ["slash", 0.26], ["slash", 0.46], ["stand", 0.62]], dash: [[0.12, 0.26, 220]],
            hit: { t0: 0.16, t1: 0.3, x: 0, w: 40, y: 8, h: 56, dmg: 100, stun: 0.5, bstun: 0.28, push: 100, kd: true, launch: 140, lvl: "high", blood: 5, heavy: true },
        },
        condemn: {
            cmd: ["D", "B"], btn: "K", name: { en: "Condemnation", ja: "断罪", zh: "断罪" },
            anim: [["win", 0.14], ["win", 0.4], ["stand", 0.56]], proj: { t: 0.16, type: "judgesword" },
        },
    },
    hanged: {
        halo: {
            cmd: ["B", "F"], btn: "P", name: { en: "Halo of Insight", ja: "悟りの光輪", zh: "开悟光环" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "halo" },
        },
        swing: {
            cmd: ["D", "B"], btn: "K", name: { en: "Hanging Swing", ja: "逆さ吊りの蹴り", zh: "倒吊摆踢" },
            anim: [["jumpUp", 0.12], ["jkick", 0.38], ["jkick", 3]], air: true, jumpV: [20, 420], diveAt: { t: 0.38, vx: 300, vy: -260 },
            hit: { t0: 0.38, t1: 3, x: 0, w: 30, y: -4, h: 30, dmg: 90, stun: 0.5, bstun: 0.24, push: 90, kd: true, launch: 170, lvl: "high", blood: 3, heavy: true },
        },
        reversal: {
            cmd: ["D", "F"], btn: "P", name: { en: "Reversal (swap places)", ja: "逆転(位置入れ替え)", zh: "逆转(交换位置)" },
            anim: [["castPre", 0.12], ["cast", 0.24], ["cast", 0.4], ["stand", 0.54]], swap: 0.24,
        },
    },
    temperance: {
        flow: {
            cmd: ["B", "F"], btn: "P", name: { en: "Flowing Water", ja: "流れる水", zh: "流水" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "flow" },
        },
        rainbow: {
            cmd: ["D", "F"], btn: "P", name: { en: "Iris Rainbow (overhead)", ja: "虹の橋(中段)", zh: "彩虹之桥(中段)" },
            anim: [["castPre", 0.14], ["throwToss", 0.24], ["throwToss", 0.38], ["stand", 0.54]], proj: { t: 0.22, type: "rainbow" },
        },
        absorb: {
            cmd: ["D", "B"], btn: "K", name: { en: "Tempering (absorb)", ja: "調和(吸収)", zh: "调和(吸收)" },
            anim: [["cast", 0.08], ["cast", 0.66], ["stand", 0.8]], absorb: [0.04, 0.62],
        },
    },
    star: {
        starfall: {
            cmd: ["B", "F"], btn: "P", name: { en: "Falling Star", ja: "流れ星", zh: "流星" },
            anim: [["win", 0.14], ["win", 0.3], ["stand", 0.46]], proj: { t: 0.16, type: "starfall" },
        },
        seven: {
            cmd: ["D", "F"], btn: "P", name: { en: "Seven Stars", ja: "七つの星", zh: "七星" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.36], ["stand", 0.52]], proj: { t: 0.18, type: "twinkle", count: 3 },
        },
        meteor: {
            cmd: ["D", "B"], btn: "K", name: { en: "Shooting Star Kick", ja: "流星蹴り", zh: "流星踢" },
            anim: [["jumpUp", 0.1], ["jkick", 0.32], ["jkick", 3]], air: true, jumpV: [30, 400], diveAt: { t: 0.32, vx: 330, vy: -380 }, invuln: [0, 0.12],
            hit: { t0: 0.32, t1: 3, x: 0, w: 30, y: -6, h: 30, dmg: 85, stun: 0.5, bstun: 0.24, push: 90, kd: true, launch: 160, lvl: "high", blood: 3, heavy: true },
        },
    },
    sun: {
        sunbeam: {
            cmd: ["B", "F"], btn: "P", name: { en: "Sunbeam", ja: "太陽光線", zh: "太阳光线" },
            anim: [["castPre", 0.1], ["cast", 0.18], ["cast", 0.32], ["stand", 0.46]], proj: { t: 0.16, type: "sunbeam" },
        },
        horse: {
            cmd: ["D", "F"], btn: "K", name: { en: "White Horse Charge", ja: "白馬の突進", zh: "白马冲锋" },
            anim: [["roar", 0.14], ["roar", 0.36], ["stand", 0.56]], proj: { t: 0.16, type: "horse" },
        },
        flare: {
            cmd: ["D", "B"], btn: "P", name: { en: "Solar Flare", ja: "太陽フレア", zh: "太阳耀斑" },
            anim: [["crouch", 0.08], ["win", 0.16], ["win", 0.4], ["stand", 0.6]], invuln: [0, 0.22], burst: "#ffd040",
            hit: { t0: 0.12, t1: 0.26, x: -22, w: 66, y: 0, h: 84, dmg: 95, stun: 0.5, bstun: 0.3, push: 160, kd: true, launch: 320, lvl: "mid", blood: 3, heavy: true },
        },
    },
    judgement: {
        trumpet: {
            cmd: ["B", "F"], btn: "P", name: { en: "Last Trumpet", ja: "終末のラッパ", zh: "末日号角" },
            anim: [["castPre", 0.14], ["cast", 0.22], ["cast", 0.5], ["stand", 0.66]], proj: { t: 0.2, type: "soundwave" },
        },
        rise: {
            cmd: ["D", "F"], btn: "K", name: { en: "Rise from the Grave", ja: "墓よりの目覚め", zh: "墓中复苏" },
            anim: [["crouch", 0.08], ["castPre", 0.2], ["castPre", 0.42], ["stand", 0.58]], proj: { t: 0.18, type: "grave" },
        },
        summon: {
            cmd: ["D", "B"], btn: "P", name: { en: "Called to Judgment", ja: "審判への召喚", zh: "审判召唤" },
            anim: [["throwGrab", 0.12], ["throwGrab", 0.22], ["stand", 0.42]], dash: [[0.02, 0.14, 150]],
            grab: { t0: 0.06, t1: 0.16, range: 42, dmg: 145, kind: "toss" },
        },
    },
    world: {
        wreath: {
            cmd: ["B", "F"], btn: "P", name: { en: "Laurel Wreath", ja: "月桂の環", zh: "月桂之环" },
            anim: [["castPre", 0.12], ["cast", 0.2], ["cast", 0.34], ["stand", 0.5]], proj: { t: 0.18, type: "wreath" },
        },
        dance: {
            cmd: ["D", "F"], btn: "K", name: { en: "Cosmic Dance", ja: "宇宙の舞", zh: "宇宙之舞" },
            anim: [["roundPre", 0.08], ["round", 0.18], ["kick", 0.3], ["round", 0.42], ["stand", 0.58]], dash: [[0.08, 0.42, 250]], pass: true, invuln: [0.08, 0.2],
            hit: { t0: 0.12, t1: 0.42, x: -6, w: 40, y: 10, h: 44, dmg: 85, stun: 0.5, bstun: 0.26, push: 100, kd: true, launch: 190, lvl: "mid", blood: 3, heavy: true },
        },
        beasts: {
            cmd: ["D", "B"], btn: "P", name: { en: "Four Living Creatures", ja: "四つの聖獣", zh: "四圣兽" },
            anim: [["win", 0.14], ["cast", 0.24], ["cast", 0.44], ["stand", 0.6]], proj: { t: 0.22, type: "beast", count: 4 },
        },
    },
};

// ---- とどめ(ARCANA FINISH) のコマンド ----
const FINISH = {
    fool: { cmd: ["F", "D", "F"], btn: "K", name: { en: "The Abyss", ja: "奈落の崖", zh: "无底悬崖" } },
    magician: { cmd: ["B", "F", "B"], btn: "P", name: { en: "Pillars of the Elements", ja: "四元素の柱", zh: "四元素之柱" } },
    strength: { cmd: ["D", "D", "D"], btn: "P", name: { en: "Pride of the Lion", ja: "獅子の誇り", zh: "狮之荣耀" } },
    death: { cmd: ["F", "B", "D"], btn: "K", name: { en: "Final Harvest", ja: "最後の刈り取り", zh: "最终收割" } },
    tower: { cmd: ["D", "B", "D"], btn: "P", name: { en: "Fall of the Tower", ja: "塔の崩壊", zh: "高塔崩塌" } },
    priestess: { cmd: ["B", "D", "F"], btn: "P", name: { en: "Veil of Mysteries", ja: "神秘のヴェール", zh: "神秘面纱" } },
    empress: { cmd: ["D", "F", "D"], btn: "K", name: { en: "Return to the Earth", ja: "大地への還元", zh: "回归大地" } },
    emperor: { cmd: ["F", "F", "D"], btn: "P", name: { en: "Royal Verdict", ja: "王の裁定", zh: "王之裁决" } },
    chariot: { cmd: ["B", "B", "F"], btn: "K", name: { en: "Triumphal March", ja: "凱旋", zh: "凯旋" } },
    devil: { cmd: ["D", "B", "B"], btn: "P", name: { en: "Devil's Pact", ja: "悪魔の契約", zh: "恶魔契约" } },
    moon: { cmd: ["F", "D", "B"], btn: "K", name: { en: "Lunatic Moon", ja: "狂気の月", zh: "狂月" } },
    hierophant: { cmd: ["F", "B", "F"], btn: "P", name: { en: "Sentence of Excommunication", ja: "破門の宣告", zh: "破门宣告" } },
    lovers: { cmd: ["B", "F", "F"], btn: "P", name: { en: "Bound by Fate", ja: "結ばれた運命", zh: "命中注定" } },
    hermit: { cmd: ["D", "D", "B"], btn: "K", name: { en: "Lonely Light", ja: "孤独の灯", zh: "孤独之灯" } },
    wheel: { cmd: ["F", "D", "D"], btn: "K", name: { en: "Judgment of the Wheel", ja: "運命の審判", zh: "命运审判" } },
    justice: { cmd: ["B", "B", "D"], btn: "P", name: { en: "Final Verdict", ja: "最終判決", zh: "最终判决" } },
    hanged: { cmd: ["D", "F", "B"], btn: "K", name: { en: "Hung Upside Down", ja: "逆さ吊り", zh: "倒吊" } },
    temperance: { cmd: ["B", "D", "B"], btn: "K", name: { en: "Perfect Balance", ja: "完全なる調和", zh: "完美调和" } },
    star: { cmd: ["D", "D", "F"], btn: "P", name: { en: "Star of Hope", ja: "希望の星", zh: "希望之星" } },
    sun: { cmd: ["D", "F", "F"], btn: "P", name: { en: "Noonday Sun", ja: "真昼の太陽", zh: "正午烈阳" } },
    judgement: { cmd: ["B", "F", "D"], btn: "P", name: { en: "The Last Judgment", ja: "最後の審判", zh: "最后的审判" } },
    world: { cmd: ["F", "B", "B"], btn: "K", name: { en: "Completion of the World", ja: "世界の完成", zh: "世界圆满" } },
};

const STATS = {
    // walk: 歩く速さ, back: 下がる速さ, jump: 跳ぶ速さ, hp: 体力倍率, def: 受けるダメージ倍率
    fool: { walk: 82, back: 70, jump: 350, hp: 1, def: 1.05, normals: { reach: 10 } },
    magician: { walk: 74, back: 62, jump: 340, hp: 1, def: 1.05, normals: { reach: 4 } },
    strength: { walk: 72, back: 58, jump: 330, hp: 1.05, def: 0.95, normals: { pow: 1.15 } },
    death: { walk: 70, back: 60, jump: 330, hp: 1, def: 1, normals: { reach: 16, slow: 0.12 } },
    tower: { walk: 56, back: 46, jump: 300, hp: 1.15, def: 0.85, normals: { reach: 6, slow: 0.18, pow: 1.3 }, armorRound: true },
    priestess: { walk: 70, back: 64, jump: 340, hp: 0.95, def: 1.05, normals: { reach: 6 } },
    empress: { walk: 68, back: 60, jump: 330, hp: 1.05, def: 1, normals: { reach: 4 } },
    emperor: { walk: 64, back: 52, jump: 315, hp: 1.1, def: 0.9, normals: { reach: 8, slow: 0.08, pow: 1.15 } },
    chariot: { walk: 88, back: 66, jump: 350, hp: 1, def: 1, normals: { reach: 10, slow: -0.05, pow: 1.05 } },
    devil: { walk: 72, back: 62, jump: 345, hp: 1, def: 1, normals: { reach: 6 } },
    moon: { walk: 82, back: 70, jump: 360, hp: 0.95, def: 1.05, normals: { reach: 6, slow: -0.05 } },
    hierophant: { walk: 62, back: 54, jump: 315, hp: 1.1, def: 0.92, normals: { reach: 12, slow: 0.1, pow: 1.1 } },
    lovers: { walk: 78, back: 72, jump: 360, hp: 0.92, def: 1.05, normals: { reach: 4, slow: -0.05 } },
    hermit: { walk: 66, back: 62, jump: 330, hp: 1, def: 1, normals: { reach: 14, slow: 0.05 } },
    wheel: { walk: 76, back: 66, jump: 345, hp: 1, def: 1, normals: { reach: 6 } },
    justice: { walk: 72, back: 62, jump: 335, hp: 1, def: 1, normals: { reach: 14, pow: 1.05 } },
    hanged: { walk: 74, back: 68, jump: 380, hp: 1, def: 1, normals: { reach: 4 } },
    temperance: { walk: 70, back: 64, jump: 345, hp: 1, def: 1, normals: { reach: 4 } },
    star: { walk: 80, back: 72, jump: 370, hp: 0.95, def: 1.05, normals: { reach: 4, slow: -0.05 } },
    sun: { walk: 84, back: 68, jump: 355, hp: 1, def: 1, normals: { reach: 12 } },
    judgement: { walk: 68, back: 60, jump: 335, hp: 1.05, def: 0.95, normals: { reach: 8, slow: 0.05, pow: 1.05 } },
    world: { walk: 80, back: 70, jump: 360, hp: 1, def: 1, normals: { reach: 10, slow: -0.03 } },
};

// AI の好み(どの技をよく使うか)
const AI = {
    fool: { zoner: 0.45, rush: 0.5, jumpy: 0.45, far: ["bundle", "dog"], mid: ["dog", "leap", "round"], near: ["jab", "upper", "throw", "sweep"] },
    magician: { zoner: 0.75, rush: 0.3, jumpy: 0.25, far: ["element", "element", "pentacle"], mid: ["flash", "pentacle", "element"], near: ["jab", "upper", "flash", "sweep"] },
    strength: { zoner: 0.3, rush: 0.75, jumpy: 0.3, far: ["lion"], mid: ["lion", "grab", "round"], near: ["grab", "roar", "upper", "jab", "throw"] },
    death: { zoner: 0.5, rush: 0.5, jumpy: 0.3, far: ["scythe", "drain"], mid: ["reap", "drain", "round", "scythe"], near: ["jab", "reap", "upper", "sweep"] },
    tower: { zoner: 0.55, rush: 0.4, jumpy: 0.15, far: ["bolt", "rock", "quake"], mid: ["quake", "rock", "round"], near: ["upper", "round", "throw", "jab"] },
    priestess: { zoner: 0.7, rush: 0.25, jumpy: 0.2, far: ["moonorb", "scroll"], mid: ["scroll", "ward", "moonorb"], near: ["ward", "jab", "upper", "sweep"] },
    empress: { zoner: 0.65, rush: 0.3, jumpy: 0.2, far: ["petal", "thorns", "bloom"], mid: ["thorns", "petal"], near: ["jab", "upper", "sweep", "kick"] },
    emperor: { zoner: 0.45, rush: 0.55, jumpy: 0.2, far: ["ankh"], mid: ["charge", "ankh", "round"], near: ["ram", "upper", "jab", "throw"] },
    chariot: { zoner: 0.3, rush: 0.8, jumpy: 0.45, far: ["sphinx", "triumph"], mid: ["triumph", "dive", "sphinx"], near: ["jab", "kick", "sweep", "throw"] },
    devil: { zoner: 0.5, rush: 0.45, jumpy: 0.3, far: ["chain", "hellfire", "shadow"], mid: ["chain", "shadow", "hellfire"], near: ["jab", "upper", "sweep", "throw"] },
    moon: { zoner: 0.5, rush: 0.5, jumpy: 0.4, far: ["clone", "dew"], mid: ["claw", "dew", "clone"], near: ["claw", "jab", "upper", "kick"] },
    hierophant: { zoner: 0.55, rush: 0.4, jumpy: 0.15, far: ["keys", "holy"], mid: ["holy", "keys", "round"], near: ["excommunicate", "upper", "jab", "round"] },
    lovers: { zoner: 0.75, rush: 0.2, jumpy: 0.3, far: ["arrow", "apple"], mid: ["arrow", "apple", "flutter"], near: ["flutter", "jab", "kick", "upper"] },
    hermit: { zoner: 0.6, rush: 0.3, jumpy: 0.15, far: ["lantern", "recluse"], mid: ["poke", "lantern", "recluse"], near: ["poke", "jab", "upper", "sweep"] },
    wheel: { zoner: 0.5, rush: 0.5, jumpy: 0.3, far: ["wheelroll", "roulette"], mid: ["spin", "wheelroll", "roulette"], near: ["spin", "jab", "upper", "throw"] },
    justice: { zoner: 0.45, rush: 0.5, jumpy: 0.2, far: ["scales", "condemn"], mid: ["verdict", "condemn", "scales"], near: ["verdict", "jab", "upper", "sweep"] },
    hanged: { zoner: 0.45, rush: 0.45, jumpy: 0.45, far: ["halo", "reversal"], mid: ["swing", "halo", "reversal"], near: ["reversal", "jab", "kick", "upper"] },
    temperance: { zoner: 0.65, rush: 0.25, jumpy: 0.2, far: ["flow", "rainbow", "absorb"], mid: ["rainbow", "flow", "absorb"], near: ["jab", "upper", "sweep", "kick"] },
    star: { zoner: 0.6, rush: 0.4, jumpy: 0.45, far: ["starfall", "seven"], mid: ["meteor", "seven", "starfall"], near: ["jab", "kick", "upper", "meteor"] },
    sun: { zoner: 0.45, rush: 0.6, jumpy: 0.35, far: ["sunbeam", "horse"], mid: ["horse", "sunbeam", "round"], near: ["flare", "jab", "upper", "throw"] },
    judgement: { zoner: 0.55, rush: 0.4, jumpy: 0.2, far: ["rise", "trumpet"], mid: ["trumpet", "rise", "round"], near: ["summon", "trumpet", "jab", "upper"] },
    world: { zoner: 0.5, rush: 0.5, jumpy: 0.35, far: ["wreath", "beasts"], mid: ["dance", "beasts", "wreath"], near: ["dance", "jab", "kick", "upper"] },
};

export const NAMES = {
    fool: { numeral: "0", card: { en: "THE FOOL", ja: "愚者", zh: "愚者" }, name: { en: "NOA", ja: "ノア", zh: "诺亚" }, color: "#f8c848" },
    magician: { numeral: "I", card: { en: "THE MAGICIAN", ja: "魔術師", zh: "魔术师" }, name: { en: "MIRA", ja: "ミラ", zh: "米拉" }, color: "#f85868" },
    strength: { numeral: "VIII", card: { en: "STRENGTH", ja: "力", zh: "力量" }, name: { en: "LEONA", ja: "レオナ", zh: "蕾欧娜" }, color: "#f8a838" },
    death: { numeral: "XIII", card: { en: "DEATH", ja: "死神", zh: "死神" }, name: { en: "MORS", ja: "モルス", zh: "莫尔丝" }, color: "#b8c0d8" },
    tower: { numeral: "XVI", card: { en: "THE TOWER", ja: "塔", zh: "高塔" }, name: { en: "BABEL", ja: "バベル", zh: "巴别" }, color: "#f87838" },
    priestess: { numeral: "II", card: { en: "THE HIGH PRIESTESS", ja: "女教皇", zh: "女祭司" }, name: { en: "SOPHIA", ja: "ソフィア", zh: "索菲亚" }, color: "#88b8f8" },
    empress: { numeral: "III", card: { en: "THE EMPRESS", ja: "女帝", zh: "女皇" }, name: { en: "FLORA", ja: "フローラ", zh: "芙罗拉" }, color: "#78d878" },
    emperor: { numeral: "IV", card: { en: "THE EMPEROR", ja: "皇帝", zh: "皇帝" }, name: { en: "MAGNUS", ja: "マグナス", zh: "马格努斯" }, color: "#f86848" },
    chariot: { numeral: "VII", card: { en: "THE CHARIOT", ja: "戦車", zh: "战车" }, name: { en: "ARES", ja: "アレス", zh: "阿瑞斯" }, color: "#f8d860" },
    devil: { numeral: "XV", card: { en: "THE DEVIL", ja: "悪魔", zh: "恶魔" }, name: { en: "MEPHISTO", ja: "メフィスト", zh: "梅菲斯特" }, color: "#c858f8" },
    moon: { numeral: "XVIII", card: { en: "THE MOON", ja: "月", zh: "月亮" }, name: { en: "LUNA", ja: "ルナ", zh: "露娜" }, color: "#a8c8f8" },
    hierophant: { numeral: "V", card: { en: "THE HIEROPHANT", ja: "法王", zh: "教皇" }, name: { en: "BENEDICT", ja: "ベネディクト", zh: "本笃" }, color: "#e85050" },
    lovers: { numeral: "VI", card: { en: "THE LOVERS", ja: "恋人", zh: "恋人" }, name: { en: "EDEN", ja: "エデン", zh: "伊甸" }, color: "#f888b8" },
    hermit: { numeral: "IX", card: { en: "THE HERMIT", ja: "隠者", zh: "隐者" }, name: { en: "ORDO", ja: "オルド", zh: "奥尔多" }, color: "#c8c0a8" },
    wheel: { numeral: "X", card: { en: "WHEEL OF FORTUNE", ja: "運命の輪", zh: "命运之轮" }, name: { en: "FORTUNA", ja: "フォルトゥナ", zh: "福尔图娜" }, color: "#f8b848" },
    justice: { numeral: "XI", card: { en: "JUSTICE", ja: "正義", zh: "正义" }, name: { en: "ASTRAEA", ja: "アストレア", zh: "阿斯特莱雅" }, color: "#d84060" },
    hanged: { numeral: "XII", card: { en: "THE HANGED MAN", ja: "吊られた男", zh: "倒吊人" }, name: { en: "ODIN", ja: "オーディン", zh: "奥丁" }, color: "#6898e8" },
    temperance: { numeral: "XIV", card: { en: "TEMPERANCE", ja: "節制", zh: "节制" }, name: { en: "IRIS", ja: "イリス", zh: "伊莉丝" }, color: "#f87858" },
    star: { numeral: "XVII", card: { en: "THE STAR", ja: "星", zh: "星星" }, name: { en: "STELLA", ja: "ステラ", zh: "斯黛拉" }, color: "#88d8f8" },
    sun: { numeral: "XIX", card: { en: "THE SUN", ja: "太陽", zh: "太阳" }, name: { en: "HELIO", ja: "ヘリオ", zh: "赫利欧" }, color: "#f8d038" },
    judgement: { numeral: "XX", card: { en: "JUDGEMENT", ja: "審判", zh: "审判" }, name: { en: "SERAPHINA", ja: "セラフィナ", zh: "塞拉菲娜" }, color: "#a8c8f8" },
    world: { numeral: "XXI", card: { en: "THE WORLD", ja: "世界", zh: "世界" }, name: { en: "ANIMA", ja: "アニマ", zh: "阿尼玛" }, color: "#b878e8" },
};

// カードの番号順
export const ROSTER = ["fool", "magician", "priestess", "empress", "emperor", "hierophant", "lovers", "chariot", "strength", "hermit", "wheel", "justice", "hanged", "death", "temperance", "devil", "tower", "star", "moon", "sun", "judgement", "world"];

export function buildFighter(id) {
    const st = STATS[id];
    const moves = { ...normals(st.normals || {}) };
    const specials = SPECIALS[id];
    for (const [k, v] of Object.entries(specials)) moves[k] = { ...v, special: !!v.cmd };
    if (st.armorRound) moves.round = { ...moves.round, armor: [0.04, 0.24] };
    const specialList = Object.entries(specials).filter(([, v]) => v.cmd).map(([k, v]) => ({ key: k, cmd: v.cmd, btn: v.btn, name: v.name }));
    return { id, ...LOOKS[id], ...NAMES[id], stats: st, moves, specialList, finish: FINISH[id], ai: AI[id] };
}
