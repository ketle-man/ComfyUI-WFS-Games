/**
 * TAROT HEART — 90年代アーケード風の対戦格闘ゲーム (WFS Games 第10弾、すべてオリジナル)
 *
 *   export async function mount(container, host) -> { unmount, pause, resume, restart, focus, debug... }
 *
 * host: apiVersion / lang / settings { difficulty, sound, bgm } / runStart() / stageClear(result) / finish(result)
 *
 * タロットの大アルカナに選ばれた闘士(まず5人)が、カードにちなんだ武器・魔法・必殺技で戦う。
 *  - 勝ち抜き戦: 他の4人 → 最後に「逆位置」の自分。勝つたびに画像生成(stageClear)
 *  - 対戦: CPU か 2P(同じキーボード)。勝者の画像を生成
 *  - 勝利に必要なラウンド数は 1〜3。最後のラウンドに勝つと FINISH の時間(とどめ技 ARCANA FINISH)
 * 描画: 384x216 の低解像度に骨格人形(puppet.js)をドット絵化して描き、3倍に拡大。文字は拡大後のキャンバスに描く。
 * 処理は 1/60 秒の固定刻み。
 */
import { createAudio } from "../../common/audio.js?v=0.7.1"; // loadMusic を使うので版を付けてキャッシュを避ける
import { loadFont, FONT_NAME } from "../../common/retro.js";
import { SONGS } from "./songs.js";
import { makeSfx } from "./sfx.js";
import { createVoice } from "./voices.js";
// 録音した BGM(曲名: { loop, vol })。vol は曲ごとの音量合わせ
const BGM_FILES = {
    title: { vol: 0.7 }, select: { vol: 0.7 }, fight1: { vol: 0.6 }, fight2: { vol: 0.6 }, boss: { vol: 0.6 },
    win: { loop: false, vol: 0.7 }, finish: { vol: 0.8 }, ending: { vol: 0.7 },
};
import { drawPuppet, drawHeld, POSES, lerpPose, reverseColor, along, mix, shade, joints } from "./puppet.js";
import { buildFighter, ROSTER, NAMES } from "./fighters.js";
import { makeStage, stageThumb, STAGE_OF, W, H, FLOOR, SCALE } from "./bg.js";

const GAME_ID = "tarot";
const S = SCALE;            // 表示倍率(bg.js と共通)
const STEP = 1 / 60;
const GRAV = 1000;
const WALL_L = 14;
const WALL_R = W - 14;
const HP = 1000;
const ROUND_TIME = 90;
const FINISH_TIME = 5;
const CMD_WINDOW = 0.75;    // コマンド入力の受付時間(最初の方向からボタンまで)
const BUF = 176;            // 人形を描く作業キャンバスの大きさ
const Z = 1.3;              // 人形を描く倍率(ベクターのまま拡大してからドット絵化するのでドットは崩れない)
const SETTINGS_KEY = "wfs_games_tarot_settings";
const LADDER_OPPONENTS = 6; // 勝ち抜き戦の相手の数(このあと逆位置の自分)
const UI_FONT = '"Segoe UI", "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif';
// タロットらしい文字(カード名・数字・見出し): セリフ体 / 明朝体
const SERIF = '"Cinzel", "Trajan Pro", "Palatino Linotype", "Book Antiqua", "Times New Roman", "Yu Mincho", "Hiragino Mincho ProN", "MS PMincho", serif';

const DIFFICULTY = {
    easy: { ai: 0.25, continues: 99, cpuDmg: 0.8 },
    normal: { ai: 0.45, continues: 99, cpuDmg: 1.0 },
    hard: { ai: 0.65, continues: 99, cpuDmg: 1.15 },
};

const TEXT = {
    en: {
        title: "TAROT HEART", sub: "THE 22 ARCANA TOURNAMENT",
        menu: ["ARCADE (LADDER)", "VERSUS  1P vs CPU", "VERSUS  1P vs 2P", "PRACTICE", "ROUNDS TO WIN", "VOICE", "GRAPHICS", "MOVE LIST"],
        gfx: { hires: "HI-RES", pixel: "PIXEL ART", pxreal: "PIXEL SPRITES (TEST)", pxchibi: "PIXEL CHIBI (TEST)", hand: "HAND-DRAWN (TEST)" },
        voiceNoSound: "Voices are silent while Sound Effects are OFF in the WFS Games settings",
        practice: "PRACTICE", practiceHelp: "R: RESET POSITION   ESC: MOVE LIST / PAUSE   Q (IN PAUSE): TITLE", comboInfo: (n, d) => `LAST COMBO  ${n} HIT  /  ${d} DAMAGE`,
        rounds: (n) => `${n}`, pushStart: "↑ ↓ SELECT   ← → CHANGE   SPACE / Z OK",
        select: "CHOOSE YOUR ARCANA", selectCpu: "CHOOSE YOUR OPPONENT", p1: "1P", p2: "2P", cpu: "CPU",
        round: (n) => `ROUND ${n}`, finalRound: "FINAL ROUND", fight: "FIGHT!", ko: "K.O.", timeUp: "TIME UP", draw: "DRAW",
        wins: (n) => `${n} WINS`, flawless: "FLAWLESS VICTORY", finishHim: "FINISH!", arcanaFinish: "ARCANA FINISH",
        finishHint: (c) => `FINISH: ${c}`, hits: (n) => `${n} HIT COMBO`, match: (n, t) => `MATCH ${n} / ${t}`, final: "FINAL MATCH",
        cont: "CONTINUE?", contHelp: "SPACE: CONTINUE   ESC / X: GIVE UP", gameOver: "GAME OVER", theEnd: "THE END",
        again: "SPACE / CLICK", paused: "PAUSE", pauseHelp: "ESC: RESUME   Q: QUIT TO TITLE",
        result: ["REMATCH", "CHARACTER SELECT", "TITLE"], moveList: "MOVE LIST",
        normals: "↓+Z UPPERCUT   ↓+X SWEEP   ←+X ROUNDHOUSE   NEAR →/←+Z THROW   C BLOCK",
        reversed: "REVERSED", vs: "VS", next: "SPACE / CLICK",
        dirs: { F: "→", B: "←", D: "↓", U: "↑" }, btn: { P: "Z", K: "X" },
        keys1: "MOVE ←→↑↓ / WASD   PUNCH Z / J   KICK X / K   BLOCK C / L", keys2: "2 PLAYERS (Z X C =)  1P: WASD + F G H     2P: ARROWS + , . / (NUMPAD 1 2 3)",
    },
    ja: {
        title: "TAROT HEART", sub: "大アルカナ 運命の勝ち抜き戦",
        menu: ["勝ち抜き戦", "対戦  1P vs CPU", "対戦  1P vs 2P", "練習モード", "勝利ラウンド数", "ボイス", "グラフィック", "技表"],
        gfx: { hires: "高精細", pixel: "ドット絵", pxreal: "ドット絵・等身(試作)", pxchibi: "ドット絵・ちび(試作)", hand: "手描き(試作)" },
        voiceNoSound: "WFS Games の設定で効果音がオフのため、声は鳴りません",
        practice: "練習", practiceHelp: "R: 位置リセット   ESC: 技表・一時停止   (一時停止中に Q でタイトルへ)", comboInfo: (n, d) => `直前のコンボ  ${n}ヒット / ${d}ダメージ`,
        rounds: (n) => `${n}本先取`, pushStart: "↑ ↓ 選択   ← → 変更   SPACE / Z 決定",
        select: "アルカナを選べ", selectCpu: "対戦相手を選べ", p1: "1P", p2: "2P", cpu: "CPU",
        round: (n) => `ROUND ${n}`, finalRound: "FINAL ROUND", fight: "FIGHT!", ko: "K.O.", timeUp: "TIME UP", draw: "DRAW",
        wins: (n) => `${n} の勝ち`, flawless: "FLAWLESS VICTORY", finishHim: "FINISH!", arcanaFinish: "ARCANA FINISH",
        finishHint: (c) => `とどめ: ${c}`, hits: (n) => `${n} HIT COMBO`, match: (n, t) => `第${n}戦 / ${t}`, final: "最終戦",
        cont: "CONTINUE?", contHelp: "SPACE: コンティニュー   ESC / X: あきらめる", gameOver: "GAME OVER", theEnd: "THE END",
        again: "SPACE / クリック", paused: "PAUSE", pauseHelp: "ESC: 再開   Q: タイトルへ戻る",
        result: ["もう一度", "キャラクター選択", "タイトルへ"], moveList: "技表",
        normals: "↓+Z アッパー   ↓+X 足払い   ←+X 回し蹴り   近くで →/←+Z 投げ   C ガード",
        reversed: "逆位置", vs: "VS", next: "SPACE / クリック",
        dirs: { F: "→", B: "←", D: "↓", U: "↑" }, btn: { P: "Z", K: "X" },
        keys1: "移動 ←→↑↓ / WASD   パンチ Z / J   キック X / K   ガード C / L", keys2: "2人対戦(Z X C に当たるキー)  1P: WASD + F G H     2P: 矢印 + , . / (テンキー 1 2 3)",
    },
    zh: {
        title: "TAROT HEART", sub: "大阿卡纳 命运淘汰赛",
        menu: ["淘汰赛", "对战  1P vs 电脑", "对战  1P vs 2P", "练习模式", "获胜回合数", "语音", "画面", "出招表"],
        gfx: { hires: "高清", pixel: "像素画", pxreal: "像素画·正常比例(试作)", pxchibi: "像素画·Q版(试作)", hand: "手绘(试作)" },
        voiceNoSound: "WFS Games 设置中音效已关闭，语音不会播放",
        practice: "练习", practiceHelp: "R: 重置位置   ESC: 出招表・暂停   (暂停中按 Q 返回标题)", comboInfo: (n, d) => `上次连段  ${n}击 / ${d}伤害`,
        rounds: (n) => `先取${n}回合`, pushStart: "↑ ↓ 选择   ← → 更改   SPACE / Z 确定",
        select: "选择你的阿卡纳", selectCpu: "选择对手", p1: "1P", p2: "2P", cpu: "CPU",
        round: (n) => `ROUND ${n}`, finalRound: "FINAL ROUND", fight: "FIGHT!", ko: "K.O.", timeUp: "TIME UP", draw: "DRAW",
        wins: (n) => `${n} 获胜`, flawless: "FLAWLESS VICTORY", finishHim: "FINISH!", arcanaFinish: "ARCANA FINISH",
        finishHint: (c) => `终结: ${c}`, hits: (n) => `${n} HIT COMBO`, match: (n, t) => `第${n}战 / ${t}`, final: "最终战",
        cont: "CONTINUE?", contHelp: "SPACE: 继续   ESC / X: 放弃", gameOver: "GAME OVER", theEnd: "THE END",
        again: "SPACE / 点击", paused: "PAUSE", pauseHelp: "ESC: 继续   Q: 返回标题",
        result: ["再来一局", "角色选择", "返回标题"], moveList: "出招表",
        normals: "↓+Z 上勾拳   ↓+X 扫腿   ←+X 回旋踢   靠近 →/←+Z 投掷   C 防御",
        reversed: "逆位", vs: "VS", next: "SPACE / 点击",
        dirs: { F: "→", B: "←", D: "↓", U: "↑" }, btn: { P: "Z", K: "X" },
        keys1: "移动 ←→↑↓ / WASD   拳 Z / J   踢 X / K   防御 C / L", keys2: "双人对战(对应 Z X C 的按键)  1P: WASD + F G H     2P: 方向键 + , . / (小键盘 1 2 3)",
    },
};

// ---- キー割り当て ----
const MAP_SOLO = { l: ["ArrowLeft", "KeyA"], r: ["ArrowRight", "KeyD"], u: ["ArrowUp", "KeyW"], d: ["ArrowDown", "KeyS"], P: ["KeyZ", "KeyJ"], K: ["KeyX", "KeyK"], G: ["KeyC", "KeyL"] };
const MAP_P1 = { l: ["KeyA"], r: ["KeyD"], u: ["KeyW"], d: ["KeyS"], P: ["KeyF"], K: ["KeyG"], G: ["KeyH"] };
const MAP_P2 = { l: ["ArrowLeft"], r: ["ArrowRight"], u: ["ArrowUp"], d: ["ArrowDown"], P: ["Comma", "Numpad1"], K: ["Period", "Numpad2"], G: ["Slash", "Numpad3"] };
const GAME_KEYS = new Set([...Object.values(MAP_SOLO).flat(), ...Object.values(MAP_P1).flat(), ...Object.values(MAP_P2).flat(), "Space", "Enter", "Escape", "KeyP", "KeyQ", "KeyR"]);

const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`; };
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

async function loadData() {
    const res = await fetch(new URL("./stages.json", import.meta.url));
    if (!res.ok) throw new Error(`stages.json: HTTP ${res.status}`);
    return res.json();
}

function loadSettings() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") || {}; } catch { return {}; }
}
function saveSettings(o) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(o)); } catch { /* ignore */ }
}

// ---------------- 飛び道具 ----------------
// update(p, dt, game) / hit パラメータ / 当たり判定の大きさ(w, h: 中心からの半幅・高さ)
const PROJ = {
    bundle: { w: 6, h: 12, life: 3, make: (f) => ({ vx: 170 * f.face, vy: 210, g: 560, y: 46 }), hit: { dmg: 80, stun: 0.4, bstun: 0.2, push: 90, lvl: "mid", chip: 10 } },
    dog: { w: 10, h: 14, life: 3, ground: true, make: (f) => ({ vx: 215 * f.face, y: 0 }), hit: { dmg: 90, stun: 0.5, bstun: 0.24, push: 60, kd: true, launch: 180, lvl: "low", chip: 10, blood: 4 } },
    fire: { w: 8, h: 8, life: 3, make: (f) => ({ vx: 270 * f.face, y: 38 }), hit: { dmg: 70, stun: 0.4, bstun: 0.2, push: 100, lvl: "mid", chip: 10 } },
    water: { w: 13, h: 13, life: 4, make: (f) => ({ vx: 140 * f.face, y: 30 }), hit: { dmg: 90, stun: 0.55, bstun: 0.3, push: 230, lvl: "mid", chip: 12 } },
    wind: { w: 9, h: 10, life: 3, make: (f) => ({ vx: 190 * f.face, y: 30 }), hit: { dmg: 60, stun: 0.5, bstun: 0.2, push: 60, launch: 330, kd: true, lvl: "mid", chip: 8 } },
    earth: { w: 8, h: 14, life: 3, ground: true, make: (f) => ({ vx: 175 * f.face, y: 0 }), hit: { dmg: 80, stun: 0.5, bstun: 0.24, push: 80, kd: true, launch: 160, lvl: "low", chip: 10 } },
    pentacle: { w: 14, h: 80, life: 1.1, trap: true, make: (f, opp) => ({ vx: 0, y: 0, x: opp.x, delay: 0.55 }), hit: { dmg: 90, stun: 0.5, bstun: 0.24, push: 30, launch: 340, kd: true, lvl: "mid", chip: 12, blood: 4 } },
    lion: { w: 18, h: 26, life: 3, ground: true, heavy: true, make: (f) => ({ vx: 240 * f.face, y: 0 }), hit: { dmg: 120, stun: 0.6, bstun: 0.3, push: 120, kd: true, launch: 220, lvl: "mid", chip: 16, blood: 8 } },
    scythe: { w: 10, h: 10, life: 3, rehit: true, make: (f) => ({ vx: 300 * f.face, ax: -560 * f.face, y: 40 }), hit: { dmg: 60, stun: 0.4, bstun: 0.2, push: 60, lvl: "mid", chip: 8, blood: 4 } },
    soulhand: { w: 6, h: 8, life: 0.9, make: (f) => ({ vx: 330 * f.face, y: 42 }), hit: { dmg: 90, stun: 0.6, bstun: 0.2, push: 20, lvl: "mid", chip: 6, drain: 50 } },
    lightning: { w: 12, h: 200, life: 1.0, trap: true, make: (f, opp) => ({ vx: 0, y: 0, x: opp.x, delay: 0.55 }), hit: { dmg: 110, stun: 0.6, bstun: 0.3, push: 40, kd: true, launch: 240, lvl: "mid", chip: 16, blood: 3 } },
    rock: { w: 12, h: 18, life: 3, make: (f) => ({ vx: 150 * f.face, vy: 240, g: 620, y: 60 }), hit: { dmg: 110, stun: 0.6, bstun: 0.3, push: 120, kd: true, launch: 200, lvl: "mid", chip: 16, blood: 5 } },
    shock: { w: 10, h: 14, life: 3, ground: true, make: (f) => ({ vx: 225 * f.face, y: 0 }), hit: { dmg: 90, stun: 0.5, bstun: 0.26, push: 80, kd: true, launch: 180, lvl: "low", chip: 12 } },
    // II 女教皇: 遅い大きな水球 / 伸びて縛る巻物
    moonorb: { w: 11, h: 11, life: 4.5, make: (f) => ({ vx: 115 * f.face, y: 36 }), hit: { dmg: 90, stun: 0.5, bstun: 0.28, push: 150, lvl: "mid", chip: 12 } },
    scroll: { w: 6, h: 7, life: 0.9, reach: true, make: (f) => ({ vx: 360 * f.face, y: 40 }), hit: { dmg: 60, stun: 1.0, bstun: 0.2, push: 10, lvl: "mid", chip: 6, bind: true } },
    // III 女帝: 山なりの花びら / 足元から縛る茨
    petal: { w: 9, h: 9, life: 3, make: (f) => ({ vx: 165 * f.face, vy: 230, g: 520, y: 50 }), hit: { dmg: 75, stun: 0.4, bstun: 0.2, push: 90, lvl: "mid", chip: 10 } },
    thorns: { w: 13, h: 46, life: 1.1, trap: true, make: (f, opp) => ({ vx: 0, y: 0, x: opp.x, delay: 0.5 }), hit: { dmg: 70, stun: 1.05, bstun: 0.3, push: 0, lvl: "low", chip: 10, bind: true, blood: 3 } },
    // IV 皇帝: 速い光弾
    ankh: { w: 8, h: 6, life: 3, make: (f) => ({ vx: 330 * f.face, y: 44 }), hit: { dmg: 65, stun: 0.36, bstun: 0.18, push: 90, lvl: "mid", chip: 9 } },
    // VII 戦車: 白黒のスフィンクス
    sphinx: { w: 20, h: 26, life: 3, ground: true, heavy: true, make: (f) => ({ vx: 255 * f.face, y: 0 }), hit: { dmg: 110, stun: 0.6, bstun: 0.3, push: 120, kd: true, launch: 210, lvl: "mid", chip: 14, blood: 6 } },
    // XV 悪魔: 地獄の松明 / 引き寄せる鎖
    hellfire: { w: 9, h: 9, life: 3, make: (f) => ({ vx: 235 * f.face, y: 28 }), hit: { dmg: 80, stun: 0.42, bstun: 0.22, push: 100, lvl: "mid", chip: 12 } },
    chain: { w: 6, h: 7, life: 0.9, reach: true, make: (f) => ({ vx: 390 * f.face, y: 42 }), hit: { dmg: 55, stun: 0.95, bstun: 0.2, push: 0, lvl: "mid", chip: 6, pull: true, blood: 3 } },
    // XVIII 月: 自分の幻の突進 / 頭上から降る月光の雫
    clone: { w: 12, h: 50, life: 2.5, ground: true, make: (f) => ({ vx: 285 * f.face, y: 0 }), hit: { dmg: 85, stun: 0.5, bstun: 0.24, push: 100, kd: true, launch: 160, lvl: "mid", chip: 10 } },
    dew: { w: 16, h: 200, life: 1.1, trap: true, make: (f, opp) => ({ vx: 0, y: 0, x: opp.x, delay: 0.5 }), hit: { dmg: 75, stun: 0.5, bstun: 0.24, push: 30, lvl: "high", chip: 10 } },
    // V 法王: 回る天の鍵 / 前方に立つ聖なる光の柱
    keys: { w: 9, h: 9, life: 3, make: (f) => ({ vx: 220 * f.face, y: 40 }), hit: { dmg: 75, stun: 0.42, bstun: 0.22, push: 100, lvl: "mid", chip: 10 } },
    holy: { w: 15, h: 90, life: 0.8, trap: true, make: (f) => ({ vx: 0, y: 0, x: f.x + f.face * 72 * f.sc, delay: 0.25 }), hit: { dmg: 95, stun: 0.5, bstun: 0.26, push: 60, launch: 330, kd: true, lvl: "mid", chip: 12, blood: 3 } },
    // VI 恋人: 速い矢 / 当たると魅了される林檎
    arrow: { w: 9, h: 3, life: 3, make: (f) => ({ vx: 380 * f.face, y: 44 }), hit: { dmg: 60, stun: 0.34, bstun: 0.16, push: 70, lvl: "mid", chip: 8, blood: 2 } },
    apple: { w: 7, h: 7, life: 3, make: (f) => ({ vx: 175 * f.face, vy: 130, g: 470, y: 50 }), hit: { dmg: 40, stun: 1.1, bstun: 0.2, push: 0, lvl: "mid", chip: 6, bind: true, charm: true } },
    // IX 隠者: 相手を追うランタンの光
    lantern: { w: 7, h: 7, life: 3.2, make: (f) => ({ vx: 70 * f.face, y: 46 }), hit: { dmg: 70, stun: 0.45, bstun: 0.22, push: 80, lvl: "mid", chip: 10 } },
    // X 運命の輪: 大きさが運で変わる車輪 / 大吉の光弾
    wheel: { w: 12, h: 24, life: 3, ground: true, make: (f) => ({ vx: 210 * f.face, y: 0 }), hit: { dmg: 80, stun: 0.5, bstun: 0.24, push: 90, kd: true, launch: 170, lvl: "mid", chip: 10, blood: 3 } },
    fortune: { w: 16, h: 16, life: 3, heavy: true, make: (f) => ({ vx: 260 * f.face, y: 40 }), hit: { dmg: 150, stun: 0.6, bstun: 0.3, push: 160, kd: true, launch: 260, lvl: "mid", chip: 20, blood: 5 } },
    // XI 正義: 体力差で重くなる天秤 / 頭上から降る剣
    scales: { w: 9, h: 9, life: 3, make: (f) => ({ vx: 200 * f.face, y: 42 }), hit: { dmg: 55, stun: 0.45, bstun: 0.22, push: 100, lvl: "mid", chip: 9 } },
    judgesword: { w: 9, h: 200, life: 1.0, trap: true, make: (f, opp) => ({ vx: 0, y: 0, x: opp.x, delay: 0.55 }), hit: { dmg: 100, stun: 0.5, bstun: 0.26, push: 30, kd: true, launch: 120, lvl: "high", chip: 14, blood: 5 } },
    // XII 吊られた男: 飛び道具を貫く光輪
    halo: { w: 10, h: 10, life: 3, heavy: true, make: (f) => ({ vx: 230 * f.face, y: 44 }), hit: { dmg: 70, stun: 0.42, bstun: 0.22, push: 90, lvl: "mid", chip: 10 } },
    // XIV 節制: 流れる水 / 山なりの虹
    flow: { w: 12, h: 8, life: 3, make: (f) => ({ vx: 205 * f.face, y: 30 }), hit: { dmg: 70, stun: 0.42, bstun: 0.22, push: 150, lvl: "mid", chip: 10 } },
    rainbow: { w: 10, h: 10, life: 3, make: (f) => ({ vx: 150 * f.face, vy: 250, g: 480, y: 56 }), hit: { dmg: 85, stun: 0.5, bstun: 0.24, push: 90, lvl: "high", chip: 12 } },
    // XVII 星: 空から斜めに降る流れ星 / 3つの小さな星
    starfall: { w: 9, h: 9, life: 3, make: (f) => ({ x: f.x - f.face * 30, vx: 210 * f.face, vy: -200, y: 190 }), hit: { dmg: 80, stun: 0.45, bstun: 0.22, push: 90, lvl: "high", chip: 10 } },
    twinkle: { w: 6, h: 6, life: 2.5, make: (f, opp, i) => ({ vx: (190 + i * 35) * f.face, y: 22 + i * 16 }), hit: { dmg: 35, stun: 0.3, bstun: 0.14, push: 50, lvl: "mid", chip: 5 } },
    // XIX 太陽: 速い光線(飛び道具を貫く) / 白馬
    sunbeam: { w: 16, h: 4, life: 2, heavy: true, make: (f) => ({ vx: 430 * f.face, y: 42 }), hit: { dmg: 70, stun: 0.4, bstun: 0.2, push: 110, lvl: "mid", chip: 10 } },
    horse: { w: 22, h: 30, life: 3, ground: true, heavy: true, make: (f) => ({ vx: 270 * f.face, y: 0 }), hit: { dmg: 110, stun: 0.6, bstun: 0.3, push: 130, kd: true, launch: 220, lvl: "mid", chip: 14, blood: 4 } },
    // XX 審判: 短く強い音の波 / 足もとの墓から伸びる手
    soundwave: { w: 10, h: 20, life: 0.7, heavy: true, make: (f) => ({ vx: 260 * f.face, y: 40 }), hit: { dmg: 60, stun: 0.5, bstun: 0.3, push: 300, kd: true, launch: 160, lvl: "mid", chip: 8 } },
    grave: { w: 13, h: 40, life: 1.2, trap: true, make: (f, opp) => ({ vx: 0, y: 0, x: opp.x, delay: 0.5 }), hit: { dmg: 70, stun: 1.05, bstun: 0.3, push: 0, lvl: "low", chip: 10, bind: true } },
    // XXI 世界: ゆっくり進む月桂の環 / 高さの違う四つの聖獣
    wreath: { w: 12, h: 18, life: 3.2, heavy: true, make: (f) => ({ vx: 150 * f.face, y: 38 }), hit: { dmg: 75, stun: 0.45, bstun: 0.24, push: 110, lvl: "mid", chip: 10 } },
    beast: { w: 7, h: 7, life: 3, make: (f, opp, i) => ({ vx: [215, 245, 195, 170][i] * f.face, y: [62, 46, 12, 12][i], x: f.x + f.face * (16 - (i === 3 ? 14 : 0)) * f.sc }), hit: { dmg: 35, stun: 0.3, bstun: 0.14, push: 50, lvl: "mid", chip: 5 } },
};
const ELEMENTS = ["fire", "water", "wind", "earth"];
// 飛び道具の残像の色(書いていない種類は残像なし)
const PROJ_TRAIL = {
    fire: "#ff9838", water: "#88c8ff", wind: "#e8fff8", scythe: "#d8c0ff", soulhand: "#b868f8", moonorb: "#c8e0ff", petal: "#ffd0e0",
    ankh: "#ffd860", hellfire: "#ff7030", keys: "#ffe080", arrow: "#ff9ac0", lantern: "#fff0a0", fortune: "#ffd040", scales: "#ffd860",
    halo: "#ffe8a0", flow: "#88d0ff", rainbow: "#fff8f0", starfall: "#fff4c0", twinkle: "#a8d8ff", sunbeam: "#ffd040", wreath: "#b8f090", beast: "#fff0d0",
};

// ---------------- 本体 ----------------

export async function mount(container, host = {}) {
    const lang = TEXT[host.lang] ? host.lang : "en";
    const tx = TEXT[lang];
    const tr = (k, ...a) => {
        const v = tx[k] ?? TEXT.en[k] ?? k;
        return typeof v === "function" ? v(...a) : v;
    };
    const loc = (obj) => (obj && (obj[lang] || obj.en)) || "";
    const settings = { difficulty: "normal", sound: true, bgm: true, ...(host.settings || {}) };
    const diff = DIFFICULTY[settings.difficulty] || DIFFICULTY.normal;
    const [data] = await Promise.all([loadData(), loadFont()]);
    const audio = createAudio({ sound: settings.sound !== false, bgm: settings.bgm !== false, songs: SONGS });
    const sfx = makeSfx(audio);
    // BGM は録音した曲(bgm/*.ogg、Stable Audio 3 で生成)。読めない曲は songs.js の音符の曲で鳴る
    audio.loadMusic(Object.fromEntries(Object.entries(BGM_FILES).map(([n, o]) => [n, { ...o, url: new URL(`./bgm/${n}.ogg`, import.meta.url).href }])));
    const saved = loadSettings();
    // 声(掛け声・セリフ・アナウンス)。効果音がオフなら鳴らさない
    const voice = createVoice({ enabled: settings.sound !== false && saved.voice !== false, lang });

    const ctx = {
        finished: false, externalPause: false, paused: false,
        rounds: clamp(saved.rounds || 2, 1, 3),
        voiceOn: saved.voice !== false,
        gfx: ["hires", "pixel", "pxreal", "pxchibi", "hand"].includes(saved.gfx) ? saved.gfx : "hires", // 描き方: 高精細 / ドット絵 / ドット絵の絵(等身・ちび、試作) / 手描き(試作)
        scene: null,           // { name, ... }
        keys: new Set(), pressed: new Set(),
        padPrev: [{}, {}],
        advance: false,
        invincible: false,
    };

    const finishHost = (result) => {
        if (ctx.finished) return;
        ctx.finished = true;
        try { host.finish?.(result); } catch (e) { console.error("[tarot] host.finish failed", e); }
    };
    const stageClearHost = (result) => {
        try { host.stageClear?.(result); } catch (e) { console.error("[tarot] host.stageClear failed", e); }
    };
    const runStartHost = () => {
        ctx.finished = false;
        try { host.runStart?.(); } catch (e) { console.error("[tarot] host.runStart failed", e); }
    };

    // ---- 画面 ----
    container.innerHTML = "";
    const root = document.createElement("div");
    root.tabIndex = 0;
    root.style.cssText = "width:100%;height:100%;outline:none;position:relative;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden;";
    container.appendChild(root);
    const canvas = document.createElement("canvas");
    canvas.width = W * S;
    canvas.height = H * S;
    canvas.style.cssText = "max-width:100%;max-height:100%;aspect-ratio:16/9;display:block;";
    root.appendChild(canvas);
    const out = canvas.getContext("2d");
    // ゲームの座標(384x216)のまま、画面のキャンバスに S 倍の変換で直接描く(高解像度)
    let g = out; // ワールド(背景・キャラ・エフェクト)を描く先。ドット絵モードでは低解像度のキャンバスに差し替える
    // ドット絵モード: ワールドを 384x216 で描いて拡大する
    // PK = 1 ゲーム単位あたりのドット数。ドット絵(等身)は 1.5(絵を細かく)、それ以外は 1
    let PK = 1;
    const lowCanvas = document.createElement("canvas");
    lowCanvas.width = W * PK; lowCanvas.height = H * PK;
    const lowCtx = lowCanvas.getContext("2d");
    // 人形はいったん高解像度の作業キャンバスに描く(被弾の白光り・色づけをまとめてかけるため)
    const buf = document.createElement("canvas");
    buf.width = BUF * S; buf.height = BUF * S;
    const bg2 = buf.getContext("2d");
    // 小さく表示する人形(カードの絵など)用の低解像度の作業キャンバス
    const SL = 2;
    const bufLo = document.createElement("canvas");
    bufLo.width = BUF * SL; bufLo.height = BUF * SL;
    const bgLo = bufLo.getContext("2d");
    // ドット絵用(1 ゲーム単位 = 1 ドット)
    const bufPx = document.createElement("canvas");
    bufPx.width = BUF * PK; bufPx.height = BUF * PK;
    const bgPx = bufPx.getContext("2d", { willReadFrequently: true });
    function setPixelScale(k) {
        if (k === PK) return;
        PK = k;
        lowCanvas.width = Math.round(W * PK); lowCanvas.height = Math.round(H * PK);
        bufPx.width = bufPx.height = Math.round(BUF * PK);
    }
    /** ドット化: 半透明を切り捨て、色数を減らし、外側に 1 ドットの縁取りを付ける */
    function pixelize(c2, cv) {
        const w = cv.width, h = cv.height;
        const img = c2.getImageData(0, 0, w, h), d = img.data;
        const op = new Uint8Array(w * h);
        const STEP = 24;
        for (let i = 0, j = 0; i < w * h; i++, j += 4) {
            if (d[j + 3] < 110) { d[j + 3] = 0; continue; }
            op[i] = 1; d[j + 3] = 255;
            d[j] = Math.min(255, Math.round(d[j] / STEP) * STEP);
            d[j + 1] = Math.min(255, Math.round(d[j + 1] / STEP) * STEP);
            d[j + 2] = Math.min(255, Math.round(d[j + 2] / STEP) * STEP);
        }
        for (let y = 1; y < h - 1; y++) {
            for (let x = 1; x < w - 1; x++) {
                const i = y * w + x;
                if (op[i] || !(op[i - 1] || op[i + 1] || op[i - w] || op[i + w])) continue;
                const j = i * 4; d[j] = 30; d[j + 1] = 16; d[j + 2] = 14; d[j + 3] = 255;
            }
        }
        c2.putImageData(img, 0, 0);
    }

    // ---- 入力 ----
    const onKey = (e) => {
        e.stopPropagation();
        if (GAME_KEYS.has(e.code)) e.preventDefault();
        if (e.type === "keyup") { ctx.keys.delete(e.code); return; }
        audio.unlock();
        if (!ctx.voiceWarm) { ctx.voiceWarm = true; voice.warm(); }
        if (!e.repeat) ctx.pressed.add(e.code);
        ctx.keys.add(e.code);
    };
    container.addEventListener("keydown", onKey);
    container.addEventListener("keyup", onKey);
    const onBlur = () => ctx.keys.clear();
    window.addEventListener("blur", onBlur);
    const focusRoot = () => root.focus({ preventScroll: true });
    const onPointer = () => { focusRoot(); audio.unlock(); if (!ctx.voiceWarm) { ctx.voiceWarm = true; voice.warm(); } ctx.advance = true; };
    root.addEventListener("pointerdown", onPointer);

    const held = (codes) => codes.some((c) => ctx.keys.has(c));
    const tapped = (codes) => codes.some((c) => ctx.pressed.has(c));

    function padState(i) {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        const p = pads && pads[i];
        if (!p) return null;
        const b = (n) => !!p.buttons[n]?.pressed;
        const ax = p.axes || [];
        return {
            l: b(14) || (ax[0] ?? 0) < -0.5, r: b(15) || (ax[0] ?? 0) > 0.5, u: b(12) || (ax[1] ?? 0) < -0.5, d: b(13) || (ax[1] ?? 0) > 0.5,
            P: b(2) || b(3), K: b(0), G: b(1) || b(5) || b(4), start: b(9),
        };
    }

    /** slot 0 = 1P、1 = 2P。twoP なら 1P/2P で別のキー割り当て */
    function readInput(slot, twoP) {
        const map = twoP ? (slot === 0 ? MAP_P1 : MAP_P2) : MAP_SOLO;
        const pad = padState(slot);
        const prev = ctx.padPrev[slot] || {};
        const st = {};
        for (const k of ["l", "r", "u", "d", "P", "K", "G"]) {
            const ph = !!pad?.[k];
            st[k] = held(map[k]) || ph;
            st[k + "p"] = tapped(map[k]) || (ph && !prev[k]);
        }
        ctx.padPrev[slot] = pad ? { ...pad } : {};
        return st;
    }
    // メニュー用(どのキー割り当てでも反応する)
    function menuInput() {
        const a = readInputMenu();
        return a;
    }
    function readInputMenu() {
        const any = (k) => tapped(MAP_SOLO[k]) || tapped(MAP_P2[k]);
        const pad = padState(0);
        const prev = ctx.padMenuPrev || {};
        ctx.padMenuPrev = pad ? { ...pad } : {};
        const pe = (k) => !!pad?.[k] && !prev[k];
        return {
            up: any("u") || pe("u"), down: any("d") || pe("d"), left: any("l") || pe("l"), right: any("r") || pe("r"),
            ok: tapped(["Space", "Enter", "KeyZ", "KeyJ"]) || pe("K") || pe("P") || pe("start") || ctx.advance,
            back: tapped(["Escape", "KeyX", "KeyK"]) || pe("G"),
        };
    }

    // ---- 音声(アナウンス) ----
    function announce(text) {
        voice.announce(text);
    }
    /** キャラの掛け声。攻撃・被弾は続けて鳴りすぎないよう間引く */
    function shout(f, kind, key = null) {
        const now = performance.now();
        if ((kind === "attack" || kind === "hurt") && (now - (f.lastShout || 0) < (kind === "hurt" ? 300 : 420) || Math.random() < (kind === "hurt" ? 0.25 : 0.3))) return;
        // 同じ必殺技の名前は続けて叫ばない
        if (kind === "special" && key === f.lastSpecial && now - (f.lastShout || 0) < 2500) return;
        if (kind === "special") f.lastSpecial = key;
        f.lastShout = now;
        voice.shout(f.id, kind, { reversed: f.reversed, key, speaker: `p${f.side}` });
    }

    // ---- 文字 ----
    function text(str, x, y, size = 8, color = "#f8f8f8", align = "center", { outline = "#000", alpha = 1, weight = 700, italic = false, serif = false } = {}) {
        out.save();
        out.setTransform(1, 0, 0, 1, 0, 0); // 文字は画面の座標で描く
        out.globalAlpha = alpha;
        out.font = `${italic ? "italic " : ""}${weight} ${size * S}px ${serif ? SERIF : UI_FONT}`;
        out.textAlign = align;
        out.textBaseline = "top";
        if (outline) {
            out.lineWidth = Math.max(2.5, size * S * 0.2);
            out.strokeStyle = outline;
            out.lineJoin = "round";
            out.strokeText(str, x * S, y * S);
        }
        out.fillStyle = color;
        out.fillText(str, x * S, y * S);
        out.restore();
    }

    function wrapText(str, x, y, width, size, color, lineH = size * 1.5) {
        out.save();
        out.font = `700 ${size * S}px ${UI_FONT}`;
        const lines = [];
        let cur = "";
        const tokens = /[　-鿿＀-￯]/.test(str) ? [...str] : str.split(/(\s+)/);
        for (const tk of tokens) {
            const next = cur + tk;
            if (out.measureText(next).width > width * S && cur.trim()) { lines.push(cur); cur = tk.trimStart(); } else cur = next;
        }
        if (cur.trim()) lines.push(cur);
        out.restore();
        lines.forEach((ln, i) => text(ln, x, y + i * lineH, size, color, "center"));
        return lines.length;
    }
    // 大きな見出し(ゆれる・色つき)
    // 大きな見出し(斜体・グラデーション・光。出たときは大きく、すぐ定位置へ縮む)
    function banner(str, y, size, color, t = 0) {
        const k = Math.min(1, Math.max(0, t) * 7);
        const sz = size * (1.45 - 0.45 * k) * S;
        out.save();
        out.setTransform(1, 0, 0, 1, 0, 0);
        out.globalAlpha = Math.min(1, Math.max(0, t) * 8 + 0.15);
        out.font = `900 ${sz}px ${SERIF}`;
        out.textAlign = "center";
        out.textBaseline = "middle";
        const x = (W / 2) * S, yy = (y + size * 0.5) * S;
        out.lineJoin = "round";
        out.lineWidth = sz * 0.24; out.strokeStyle = "#1a0612"; out.strokeText(str, x, yy);
        out.lineWidth = sz * 0.1; out.strokeStyle = "#fffaf0"; out.strokeText(str, x, yy);
        const gr = out.createLinearGradient(0, yy - sz * 0.5, 0, yy + sz * 0.5);
        gr.addColorStop(0, mix(color, "#ffffff", 0.7)); gr.addColorStop(0.45, color); gr.addColorStop(0.55, shade(color, 0.75)); gr.addColorStop(1, mix(color, "#ffffff", 0.25));
        out.shadowColor = color; out.shadowBlur = sz * 0.4;
        out.fillStyle = gr; out.fillText(str, x, yy);
        out.restore();
    }

    const cmdLabel = (cmd, btn) => `${cmd.map((d) => tx.dirs[d]).join("")}+${tx.btn[btn]}`;

    // ---------------- ファイター ----------------

    function makeFighter(id, side, { cpu = false, level = 0.5, reversed = false, dmgMul = 1 } = {}) {
        const ch = buildFighter(id);
        const col = reversed ? Object.fromEntries(Object.entries(ch.col).map(([k, v]) => [k, reverseColor(v)])) : ch.col;
        const sc = (ch.body.torso / 20) * Z;
        const maxHp = Math.round(HP * ch.stats.hp);
        return {
            id, ch, col, sc, side, cpu, level, reversed, dmgMul,
            x: side === 0 ? 120 : W - 120, y: 0, vx: 0, vy: 0, face: side === 0 ? 1 : -1,
            hp: maxHp, maxHp, shownHp: maxHp, wins: 0,
            state: "idle", st: 0, move: null, moveKey: "", mt: 0, pose0: POSES.stand, lastPose: POSES.stand,
            hitDone: false, grabbed: false, spawned: false, connected: false, chain: 0,
            stun: 0, juggle: 0, combo: 0, flash: 0, invuln: 0, blocking: false, crouchBlock: false,
            jumpAttack: false, dirHist: [], elemIdx: 0, weaponGone: false, roundDamage: 0,
            ai: { t: 0, hold: {}, cmd: null, react: 0 }, render: null, hidden: false, walkPh: 0,
        };
    }

    const hw = (f) => 10 * f.sc;
    const isAir = (f) => f.y > 0.01 || f.state === "jump" || f.state === "air";
    function hurtbox(f) {
        if (f.hidden || f.state === "down" || f.state === "getup" || f.state === "vanish" || f.state === "thrown") return null;
        if (f.invuln > 0) return null;
        if (f.move?.invuln && f.mt >= f.move.invuln[0] && f.mt <= f.move.invuln[1]) return null;
        let h = 58 * f.sc;
        if (f.state === "crouch" || (f.state === "block" && f.crouchBlock) || (f.move && f.move.crouchEnd && f.mt > 0.05)) h = 36 * f.sc;
        if (f.state === "air") h = 30 * f.sc;
        return { x0: f.x - hw(f), x1: f.x + hw(f), y0: f.y, y1: f.y + h };
    }
    function hitboxWorld(f, hit) {
        const sc = f.sc;
        const x0 = hit.x * sc, x1 = (hit.x + hit.w) * sc;
        const a = f.face > 0 ? f.x + x0 : f.x - x1;
        const b = f.face > 0 ? f.x + x1 : f.x - x0;
        return { x0: a, x1: b, y0: f.y + hit.y * sc, y1: f.y + (hit.y + hit.h) * sc };
    }
    const overlap = (a, b) => a && b && a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

    function setState(f, s) {
        f.state = s;
        f.st = 0;
        if (s !== "move") { f.move = null; f.moveKey = ""; }
    }

    function startMove(f, key) {
        const m = f.ch.moves[key];
        if (!m) return false;
        f.pose0 = f.lastPose || POSES.stand;
        f.move = m;
        f.moveKey = key;
        f.mt = 0;
        f.state = "move";
        f.st = 0;
        f.hitDone = false;
        f.grabbed = false;
        f.spawned = false;
        f.connected = false;
        f.blocking = false;
        f.healed = false;
        f.dived = false;
        f.rouletted = false;
        f.swapped = false;
        f.bursted = false;
        if (m.cloak) { f.cloakT = m.cloak; sfx("wind", { vol: 0.6 }); }
        if (!m.air) f.vx = 0;
        if (m.jumpV) { f.vx = m.jumpV[0] * f.face; f.vy = m.jumpV[1]; f.jumpAttack = true; } // 地上から斜めに跳ぶ技
        if (m.hit || m.grab || m.special) sfx("whoosh", { vol: 0.5, rate: rand(0.9, 1.1) });
        if (m.roar) sfx("roar");
        if (m.special) shout(f, "special", key);
        else if (m.hit?.heavy || m.grab) shout(f, "heavy");
        else if (m.hit) shout(f, "attack");
        return true;
    }

    // ---------------- 演出(粒子) ----------------
    const fx = { parts: [], stains: [], rings: [], texts: [], shake: 0, hitstop: 0, slow: 0, flashScreen: 0, dark: 0 };

    // 血しぶき(しずく)。床に落ちると染みになる
    /** キャラの頭上に文字を出す(ルーレットの結果など) */
    function popup(f, ja, en, zh, col) {
        fx.texts.push({ str: { ja, en, zh }[lang] || en, x: f.x, y: FLOOR - 82 * f.sc, life: 1.4, max: 1.4, col });
    }
    function blood(x, y, n, dir = 0, power = 1) {
        for (let i = 0; i < n; i++) {
            fx.parts.push({ kind: "blood", x, y, vx: dir * rand(30, 130) * power + rand(-45, 45), vy: rand(40, 180) * power, life: rand(0.5, 1.1), col: Math.random() < 0.5 ? "#d41c24" : "#9a0c14", size: rand(0.6, 1.5) });
        }
    }
    // 打撃の火花: 光の筋 + 星形の閃光 + 衝撃の輪。青ならガード
    function sparks(x, y, col = "#fff0a0", n = 6) {
        const guard = col === "#88c8f8";
        const big = n >= 9;
        for (let i = 0; i < n + 2; i++) {
            const a = rand(0, Math.PI * 2);
            const sp = rand(90, 220) * (big ? 1.3 : 1);
            fx.parts.push({ kind: "streak", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.12, 0.24), max: 0.24, col: guard ? "#a8e0ff" : col, nograv: true });
        }
        fx.parts.push({ kind: "flash", x, y, vx: 0, vy: 0, life: 0.12, max: 0.12, size: big ? 15 : 10, col: guard ? "#c8ecff" : "#fffbe0", rot: rand(0, 1), nograv: true });
        fx.rings.push({ x, y, r: 2, max: big ? 26 : 16, life: 0.24, total: 0.24, col: guard ? "120,200,255" : "255,230,150", hex: guard });
        fx.rings.push({ x, y, r: 1, max: big ? 14 : 9, life: 0.16, total: 0.16, col: "255,255,255", thin: true });
        // 舞い散る火の粉(重力で落ちる光の粒)
        for (let i = 0; i < n + 3; i++) fx.parts.push({ kind: "p", x: x + rand(-3, 3), y: y + rand(-3, 3), vx: rand(-110, 110), vy: rand(20, 170), life: rand(0.3, 0.65), max: 0.65, col: guard ? "#a8e0ff" : col, size: rand(0.35, 0.8), glow: true });
        // 強い打撃: 放射状の集中線
        if (big && !guard) fx.parts.push({ kind: "burst", x, y, vx: 0, vy: 0, life: 0.14, max: 0.14, rot: rand(0, 1), col, nograv: true });
    }
    function dust(x, n = 6, col = "#c8b898") {
        for (let i = 0; i < n; i++) fx.parts.push({ kind: "dust", x: x + rand(-8, 8), y: 1, vx: rand(-50, 50), vy: rand(10, 45), life: rand(0.35, 0.7), max: 0.7, col, size: rand(2.5, 5), nograv: true });
    }
    function particles(x, y, n, col, { spread = 80, up = 60, life = 0.8, size = 1, grav = true, glow = false } = {}) {
        for (let i = 0; i < n; i++) fx.parts.push({ kind: "p", x: x + rand(-4, 4), y: y + rand(-4, 4), vx: rand(-spread, spread), vy: rand(0, up * 2) - up * 0.3, life: rand(life * 0.5, life), max: life, col, size: size * rand(0.7, 1.3), nograv: !grav, glow });
    }
    function updateFx(dt) {
        for (const p of fx.parts) {
            p.life -= dt;
            if (!p.nograv) p.vy -= GRAV * 0.6 * dt;
            if (p.kind === "streak") { p.vx *= Math.pow(0.02, dt); p.vy *= Math.pow(0.02, dt); }
            if (p.kind === "dust") p.size += dt * 6;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.kind === "blood" && p.y <= 0) {
                p.life = 0;
                if (fx.stains.length < 160) fx.stains.push({ x: p.x, w: p.size * rand(1.2, 2.4), a: 1 });
            }
            if (p.y < 0 && p.kind !== "blood") { p.y = 0; p.vy *= -0.3; p.vx *= 0.6; }
        }
        fx.parts = fx.parts.filter((p) => p.life > 0);
        for (const r of fx.rings) { r.life -= dt; r.r += (r.max - r.r) * Math.min(1, dt * 14); }
        fx.rings = fx.rings.filter((r) => r.life > 0);
        for (const t of fx.texts) t.life -= dt;
        fx.texts = fx.texts.filter((t) => t.life > 0);
        fx.shake = Math.max(0, fx.shake - dt);
        fx.flashScreen = Math.max(0, fx.flashScreen - dt);
        fx.dark = Math.max(0, fx.dark - dt * 0.6);
    }
    /** キャラより奥: 床の染みと土ぼこり */
    function drawFxBack() {
        for (const s2 of fx.stains) {
            g.fillStyle = `rgba(110,8,14,${0.75 * s2.a})`;
            g.beginPath(); g.ellipse(s2.x, FLOOR + 1.5, s2.w, s2.w * 0.3, 0, 0, Math.PI * 2); g.fill();
        }
        for (const p of fx.parts) {
            if (p.kind !== "dust") continue;
            const a = Math.min(1, p.life / p.max * 1.5) * 0.45;
            const gr = g.createRadialGradient(p.x, FLOOR - p.y, 0, p.x, FLOOR - p.y, p.size);
            gr.addColorStop(0, hexA(p.col, a)); gr.addColorStop(1, hexA(p.col, 0));
            g.fillStyle = gr; g.beginPath(); g.arc(p.x, FLOOR - p.y, p.size, 0, Math.PI * 2); g.fill();
        }
    }
    /** キャラより手前: 血・火花・閃光・衝撃の輪・粒 */
    function drawFxFront() {
        for (const p of fx.parts) {
            const X = p.x, Y = FLOOR - p.y;
            if (p.kind === "blood") {
                const a = Math.atan2(-p.vy, p.vx);
                g.fillStyle = p.col;
                g.beginPath(); g.ellipse(X, Y, p.size * 1.6, p.size * 0.8, a, 0, Math.PI * 2); g.fill();
                g.fillStyle = "rgba(255,200,200,0.5)"; g.beginPath(); g.arc(X - 0.3, Y - 0.3, p.size * 0.3, 0, Math.PI * 2); g.fill();
            } else if (p.kind === "p") {
                const a = Math.min(1, p.life / p.max * 2);
                if (p.glow) {
                    // にじむ光(外側のぼかし + 白い芯)
                    g.globalCompositeOperation = "lighter";
                    const r = p.size * 3;
                    const gr = g.createRadialGradient(X, Y, 0, X, Y, r);
                    gr.addColorStop(0, hexA(p.col, a * 0.9)); gr.addColorStop(1, hexA(p.col, 0));
                    g.fillStyle = gr; g.beginPath(); g.arc(X, Y, r, 0, Math.PI * 2); g.fill();
                    g.fillStyle = hexA("#ffffff", a * 0.85); g.beginPath(); g.arc(X, Y, p.size * 0.55, 0, Math.PI * 2); g.fill();
                    g.globalCompositeOperation = "source-over";
                } else {
                    g.globalAlpha = a;
                    g.fillStyle = p.col; g.beginPath(); g.arc(X, Y, p.size, 0, Math.PI * 2); g.fill();
                    g.globalAlpha = 1;
                }
            }
        }
        g.save();
        g.globalCompositeOperation = "lighter";
        for (const p of fx.parts) {
            const X = p.x, Y = FLOOR - p.y;
            if (p.kind === "streak") {
                const k = p.life / p.max;
                g.strokeStyle = hexA(p.col, k); g.lineWidth = 1.4 * k + 0.3; g.lineCap = "round";
                g.beginPath(); g.moveTo(X, Y); g.lineTo(X - p.vx * 0.045, Y + p.vy * 0.045); g.stroke();
            } else if (p.kind === "burst") {
                const k = p.life / p.max;
                g.fillStyle = hexA("#fffbe8", k * 0.9);
                for (let i = 0; i < 14; i++) {
                    const a = p.rot * 6 + (i / 14) * Math.PI * 2 + (i % 2) * 0.12;
                    const r0 = 9 + (1 - k) * 6, r1 = r0 + (i % 3 === 0 ? 22 : 13) * (0.6 + k * 0.4), w = 1.1;
                    const ca = Math.cos(a), sa = Math.sin(a);
                    g.beginPath(); g.moveTo(X + ca * r0 - sa * w, Y + sa * r0 + ca * w); g.lineTo(X + ca * r1, Y + sa * r1); g.lineTo(X + ca * r0 + sa * w, Y + sa * r0 - ca * w); g.closePath(); g.fill();
                }
            } else if (p.kind === "flash") {
                const k = p.life / p.max;
                const r = p.size * (0.6 + (1 - k) * 0.6);
                const gr = g.createRadialGradient(X, Y, 0, X, Y, r);
                gr.addColorStop(0, hexA(p.col, k)); gr.addColorStop(1, hexA(p.col, 0));
                g.fillStyle = gr; g.beginPath(); g.arc(X, Y, r, 0, Math.PI * 2); g.fill();
                g.fillStyle = hexA("#ffffff", k);
                g.save(); g.translate(X, Y); g.rotate(p.rot);
                g.beginPath();
                for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.18 : r; const a = (i / 8) * Math.PI * 2; i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
                g.closePath(); g.fill(); g.restore();
            }
        }
        for (const r of fx.rings) {
            const k = r.life / r.total;
            g.strokeStyle = `rgba(${r.col},${k * 0.9})`; g.lineWidth = r.thin ? 0.8 * k + 0.2 : 2.2 * k + 0.4;
            g.beginPath();
            if (r.hex) { for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; i ? g.lineTo(r.x + Math.cos(a) * r.r, FLOOR - r.y + Math.sin(a) * r.r) : g.moveTo(r.x + Math.cos(a) * r.r, FLOOR - r.y + Math.sin(a) * r.r); } }
            else g.arc(r.x, FLOOR - r.y, r.r, 0, Math.PI * 2);
            g.stroke();
        }
        g.restore();
    }

    // ---------------- 試合 ----------------

    /** 試合を始める。opts: { mode: "ladder"|"cpu"|"2p", p1, p2, stage, level, reversed, matchIndex } */
    function startMatch(opts) {
        voice.cancel(); // VS 画面のセリフが残っていると試合中の掛け声が通らないので止める
        voice.preload([opts.p1, opts.p2]);
        const twoP = opts.mode === "2p";
        const lvl = opts.level ?? diff.ai;
        const f1 = makeFighter(opts.p1, 0, {});
        const f2 = makeFighter(opts.p2, 1, { cpu: !twoP, level: lvl, reversed: !!opts.reversed, dmgMul: twoP ? 1 : diff.cpuDmg * (opts.reversed ? 1.15 : 1) });
        const stageId = opts.stage || STAGE_OF[opts.p2] || "cosmos";
        ctx.scene = {
            name: "fight", opts, twoP, f: [f1, f2], projs: [], stageId, stage: makeStage(stageId),
            round: 1, phase: "intro", pt: 0, time: ROUND_TIME, t: 0, winner: -1, matchWinner: -1,
            finished: false, flawless: false, anyFlawless: false, finishSeq: null, timeUp: false, comboShow: [0, 0], comboT: [0, 0],
        };
        resetRound(ctx.scene);
        if (opts.mode === "practice") {
            // 練習: 相手は動かない・時間切れなし・KO なし
            ctx.scene.practice = true;
            ctx.scene.phase = "fight";
            ctx.scene.pCombo = null;
        }
        const song = opts.reversed ? "boss" : (opts.matchIndex ?? Math.floor(Math.random() * 2)) % 2 ? "fight2" : "fight1";
        ctx.scene.song = song;
        audio.playMusic(song);
    }

    function resetRound(sc) {
        sc.f.forEach((f, i) => {
            f.x = i === 0 ? 130 : W - 130;
            f.y = 0; f.vx = 0; f.vy = 0;
            f.face = i === 0 ? 1 : -1;
            f.hp = f.maxHp; f.shownHp = f.maxHp;
            setState(f, "idle");
            f.stun = 0; f.juggle = 0; f.combo = 0; f.flash = 0; f.invuln = 0;
            f.dirHist = []; f.weaponGone = false; f.roundDamage = 0; f.render = null; f.hidden = false; f.cloakT = 0; f.charmed = false;
            f.ai = { t: 0.5, hold: {}, cmd: null, react: 0 };
        });
        sc.projs = [];
        fx.parts = []; fx.texts = []; fx.dark = 0;
        fx.stains.forEach((s) => (s.a *= 0.5));
        fx.stains = fx.stains.filter((s) => s.a > 0.2);
        sc.phase = "intro"; sc.pt = 0; sc.time = ROUND_TIME; sc.winner = -1; sc.finishSeq = null; sc.timeUp = false;
        sc.announced = false;
    }

    // ---- 1人ぶんの更新 ----
    function updateFighter(sc, f, opp, inp, dt) {
        f.st += dt;
        if (f.cloakT > 0) f.cloakT -= dt;
        f.flash = Math.max(0, f.flash - dt);
        f.invuln = Math.max(0, f.invuln - dt);
        const canAct = sc.phase === "fight" || (sc.phase === "finish" && f.side === sc.winner);
        const fwd = f.face > 0 ? inp.r : inp.l;
        const back = f.face > 0 ? inp.l : inp.r;
        const fwdP = f.face > 0 ? inp.rp : inp.lp;
        const backP = f.face > 0 ? inp.lp : inp.rp;

        // 方向の入力履歴(必殺技のコマンド用)
        const now = sc.t;
        if (inp.dp) f.dirHist.push({ d: "D", t: now });
        if (fwdP) f.dirHist.push({ d: "F", t: now });
        if (backP) f.dirHist.push({ d: "B", t: now });
        if (inp.up) f.dirHist.push({ d: "U", t: now });
        if (f.dirHist.length > 8) f.dirHist.splice(0, f.dirHist.length - 8);

        const grounded = f.y <= 0.01 && f.vy <= 0;
        const free = f.state === "idle" || f.state === "walk" || f.state === "crouch" || (f.state === "block" && f.stun <= 0);

        // 向き
        if (grounded && (free || f.state === "intro") && Math.abs(opp.x - f.x) > 2) f.face = opp.x > f.x ? 1 : -1;

        // ---- 行動の選択 ----
        const btn = inp.Pp ? "P" : inp.Kp ? "K" : null;
        const cancelOk = f.state === "move" && f.move?.cancel && f.connected && f.mt > (f.move.hit?.t1 ?? 0) && f.chain < 3;
        if (canAct && (free || cancelOk || (f.state === "jump" && !f.jumpAttack)) && (btn || f.cpu)) {
            let key = null;
            if (f.cpu && f.ai.cmd) { key = f.ai.cmd; f.ai.cmd = null; }
            else if (btn) key = chooseMove(sc, f, opp, inp, btn, fwd, back);
            if (key === "finish") { startFinish(sc, f, opp); return; }
            if (key) {
                const m = f.ch.moves[key];
                const airOk = !!m?.air;
                if (m && (m.jumpV ? f.state !== "jump" : airOk === (f.state === "jump"))) {
                    if (cancelOk) f.chain++; else f.chain = 0;
                    if (key === "finish") { startFinish(sc, f, opp); return; }
                    if (key === "throw" && !canThrow(f, opp)) key = "jab";
                    if (f.state === "jump") f.jumpAttack = true;
                    startMove(f, key);
                    if (key === "element") { f.elemType = ELEMENTS[f.elemIdx % 4]; f.elemIdx++; }
                }
            }
        }

        // ---- 状態ごと ----
        switch (f.state) {
            case "intro": break;
            case "idle": case "walk": case "crouch": case "block": {
                if (f.state === "block" && f.stun > 0) { f.stun -= dt; f.vx *= Math.pow(0.02, dt); break; }
                if (!canAct) { f.vx = 0; setStateKeep(f, "idle"); break; }
                f.blocking = inp.G;
                if (inp.G) {
                    f.crouchBlock = inp.d;
                    if (f.state !== "block") setState(f, "block");
                    f.vx = 0;
                    break;
                }
                if (inp.u && grounded) {
                    setState(f, "jump");
                    f.vy = f.ch.stats.jump * 1.12;
                    f.vx = fwd ? f.ch.stats.walk * 1.5 * f.face : back ? -f.ch.stats.walk * 1.4 * f.face : 0;
                    f.jumpAttack = false;
                    sfx("jump");
                    break;
                }
                if (inp.d) { setStateKeep(f, "crouch"); f.vx = 0; break; }
                if (fwd) { setStateKeep(f, "walk"); f.vx = f.ch.stats.walk * 1.15 * f.face; f.walkPh += dt * 7; }
                else if (back) { setStateKeep(f, "walk"); f.vx = -f.ch.stats.back * 1.15 * f.face; f.walkPh -= dt * 6; }
                else { setStateKeep(f, "idle"); f.vx = 0; }
                break;
            }
            case "jump": break;
            case "move": updateMove(sc, f, opp, dt, inp); break;
            case "hit":
                f.stun -= dt;
                f.vx *= Math.pow(0.01, dt);
                if (f.pullTo != null) {
                    // 鎖で引き寄せられる
                    const dx = f.pullTo - f.x;
                    f.x += Math.sign(dx) * Math.min(Math.abs(dx), 430 * dt);
                    if (Math.abs(dx) < 2) f.pullTo = null;
                }
                if (f.stun <= 0) { setState(f, "idle"); f.combo = 0; f.juggle = 0; f.pullTo = null; f.bound = false; f.charmed = false; }
                break;
            case "air": break; // 着地で down へ
            case "down":
                f.vx *= Math.pow(0.001, dt);
                if (f.st > 0.7 && f.hp > 0) setState(f, "getup");
                break;
            case "getup":
                if (f.st > 0.35) { setState(f, "idle"); f.invuln = 0.15; f.combo = 0; f.juggle = 0; }
                break;
            case "vanish":
                if (f.st > (f.vanishMode === "behind" ? 0.16 : 0.22)) {
                    f.hidden = false;
                    if (f.vanishMode === "behind") {
                        // 相手の背後の地面に現れる
                        f.x = clamp(opp.x - opp.face * 24 * f.sc, WALL_L + 10, WALL_R - 10);
                        f.y = 0; f.vy = 0; f.vx = 0;
                        f.face = opp.x >= f.x ? 1 : -1;
                        startMove(f, f.vanishMove || "warpStrike");
                    } else {
                        f.x = clamp(opp.x - opp.face * 4, WALL_L + 10, WALL_R - 10);
                        f.y = 120; f.vy = 0; f.vx = 0;
                        f.face = opp.x >= f.x ? 1 : -1;
                        startMove(f, f.vanishMove || "leapFall");
                        f.jumpAttack = true;
                    }
                }
                break;
            case "thrown": updateThrown(sc, f, dt); break;
            case "dizzy": f.vx = 0; break;
            case "ko": case "lose": case "win": f.vx *= Math.pow(0.01, dt); break;
            default: break;
        }

        // ---- 物理 ----
        if (f.state === "thrown") return;
        // 空中かどうかは状態でも見る(浮動小数点の誤差で y がわずかに 0 より上に残ると、着地できずに固まるため)
        const airborne = f.y > 0 || f.vy > 0 || f.state === "air" || f.state === "jump" || (f.state === "move" && f.move?.air);
        if (airborne && f.state !== "vanish") {
            f.vy -= GRAV * dt;
            f.y += f.vy * dt;
            f.x += f.vx * dt;
            if (f.y <= 0.001) {
                f.y = 0;
                const vy = f.vy;
                f.vy = 0;
                onLand(sc, f, vy);
            }
        } else if (f.state !== "vanish") {
            f.x += f.vx * dt;
        }
        f.x = clamp(f.x, WALL_L, WALL_R);
    }

    function setStateKeep(f, s) { if (f.state !== s) setState(f, s); }

    function onLand(sc, f, vy) {
        if (f.state === "air") {
            setState(f, "down");
            sfx("fall");
            dust(f.x, 8);
            fx.shake = Math.max(fx.shake, 0.1);
            if (f.hp <= 0) f.state = "down";
            return;
        }
        if (f.state === "move" && f.move?.air) {
            if (f.moveKey === "leapFall") { dust(f.x, 10); sfx("land"); }
            setState(f, "idle");
            f.vx = 0;
            return;
        }
        if (f.state === "jump") { setState(f, "idle"); f.vx = 0; sfx("land", { vol: 0.5 }); return; }
        if (f.state === "hit") { f.vx = 0; return; }
        f.vx = 0;
    }

    function canThrow(f, opp) {
        return Math.abs(opp.x - f.x) < 34 * f.sc + hw(opp) && opp.y <= 0.01
            && ["idle", "walk", "crouch", "block"].includes(opp.state) && opp.invuln <= 0;
    }

    /** ボタンと方向から技を選ぶ(必殺技・とどめ・通常技) */
    function chooseMove(sc, f, opp, inp, btn, fwd, back) {
        const now = sc.t;
        const recent = f.dirHist.filter((h) => now - h.t <= CMD_WINDOW).map((h) => h.d);
        const ends = (cmd) => recent.length >= cmd.length && cmd.every((d, i) => recent[recent.length - cmd.length + i] === d);
        // とどめ
        if (sc.phase === "finish" && f.side === sc.winner && f.ch.finish.btn === btn && ends(f.ch.finish.cmd)) return "finish";
        if (f.state === "jump") return btn === "P" ? "jpunch" : "jkick";
        // 長いコマンドから先に見る
        const list = [...f.ch.specialList].sort((a, b) => b.cmd.length - a.cmd.length);
        for (const sp of list) {
            if (sp.btn !== btn || !ends(sp.cmd)) continue;
            if (sp.key === "scythe" && f.weaponGone) continue;
            if (sc.projs.some((p) => p.owner === f && !p.dead && !PROJ[p.type].trap) && f.ch.moves[sp.key].proj && !PROJ[f.ch.moves[sp.key].proj.type]?.trap) continue;
            f.dirHist = [];
            return sp.key;
        }
        if (btn === "P") {
            if ((fwd || back) && canThrow(f, opp)) return "throw";
            return inp.d ? "upper" : "jab";
        }
        if (inp.d) return "sweep";
        if (back) return "round";
        return "kick";
    }

    function poseAtMove(f) {
        const m = f.move;
        let prevT = 0;
        let prev = f.pose0;
        for (const [pz, t] of m.anim) {
            const pose = typeof pz === "string" ? POSES[pz] : pz;
            if (f.mt <= t) {
                const k = t > prevT ? (f.mt - prevT) / (t - prevT) : 1;
                return lerpPose(prev, pose, clamp(k, 0, 1));
            }
            prev = pose; prevT = t;
        }
        return prev;
    }
    const moveLen = (m) => m.anim[m.anim.length - 1][1];

    function updateMove(sc, f, opp, dt, inp) {
        const m = f.move;
        f.mt += dt;
        // 前進
        if (m.dash) {
            let v = 0;
            for (const [a, b, vx] of m.dash) if (f.mt >= a && f.mt <= b) v = vx;
            if (!m.air) f.vx = v * f.face;
        } else if (!m.air) {
            f.vx *= Math.pow(0.001, dt);
        }
        // 当たり
        if (m.hit && !f.hitDone && f.mt >= m.hit.t0 && f.mt <= m.hit.t1) {
            const hb = hitboxWorld(f, m.hit);
            if (overlap(hb, hurtbox(opp))) {
                applyHit(sc, f, opp, m.hit, { special: !!m.special, x: (Math.max(hb.x0, opp.x - hw(opp)) + Math.min(hb.x1, opp.x + hw(opp))) / 2, y: (hb.y0 + hb.y1) / 2 });
                f.hitDone = true;
            }
            // 咆哮は飛び道具を消す
            if (m.roar) for (const p of sc.projs) if (p.owner !== f && !PROJ[p.type].heavy && overlap(hb, projBox(p))) killProj(p);
        }
        // 投げ・つかみ
        if (m.grab && !f.grabbed && f.mt >= m.grab.t0 && f.mt <= m.grab.t1) {
            if (Math.abs(opp.x - f.x) < m.grab.range * f.sc + hw(opp) && opp.y <= 0.01 && hurtbox(opp) && !["down", "getup", "air", "thrown", "vanish"].includes(opp.state)) {
                f.grabbed = true;
                doThrow(sc, f, opp, m.grab);
                return;
            }
        }
        // 飛び道具
        if (m.proj && !f.spawned && f.mt >= m.proj.t) {
            f.spawned = true;
            for (let i = 0; i < (m.proj.count || 1); i++) spawnProj(sc, f, opp, m.proj.type === "element" ? f.elemType || "fire" : m.proj.type, i);
        }
        if (m.absorb && f.mt >= m.absorb[0] && f.mt <= m.absorb[1] && Math.random() < dt * 20) {
            // 調和: 体のまわりに水の輪(飛び道具を吸収する間)
            const a = Math.random() * Math.PI * 2;
            particles(f.x + Math.cos(a) * 14, 32 * f.sc + Math.sin(a) * 20, 1, Math.random() < 0.5 ? "#88d8ff" : "#ff9870", { spread: 4, up: 6, life: 0.4, size: 1, grav: false, glow: true });
        }
        if (m.burst && m.hit && !f.bursted && f.mt >= m.hit.t0) {
            // 太陽フレア: 全身から光が弾ける
            f.bursted = true;
            fx.flashScreen = Math.max(fx.flashScreen, 0.1);
            particles(f.x, 36 * f.sc, 30, m.burst, { spread: 120, up: 90, life: 0.6, size: 1.6, grav: false, glow: true });
            sfx("fire", { vol: 0.9, rate: 0.8 });
        }
        if (m.roulette && !f.rouletted && f.mt >= m.roulette) {
            // 吉凶のルーレット: 大吉 = 巨大な光弾 / 吉 = 回復 / 凶 = 不発
            f.rouletted = true;
            const r = Math.random();
            if (r < 0.35) { spawnProj(sc, f, opp, "fortune"); popup(f, "大吉!", "GREAT!", "大吉!", "#ffd040"); sfx("perfect"); }
            else if (r < 0.7) { f.hp = Math.min(f.maxHp, f.hp + 60); popup(f, "吉 +60", "LUCKY +60", "吉 +60", "#90f8a0"); particles(f.x, 30 * f.sc, 16, "#90f8a0", { spread: 30, up: 50, life: 1, size: 1.2, grav: false, glow: true }); sfx("chime"); }
            else { popup(f, "凶…", "BAD LUCK…", "凶…", "#a8a8c8"); sfx("playerDown"); }
        }
        if (m.swap && !f.swapped && f.mt >= m.swap) {
            // 逆転: 相手と位置を入れ替える(相手が地上にいるときだけ)
            f.swapped = true;
            if (opp.y <= 0.01 && !["down", "thrown", "vanish", "air"].includes(opp.state) && hurtbox(opp)) {
                const x = f.x; f.x = opp.x; opp.x = x;
                f.face = opp.x > f.x ? 1 : -1;
                setState(opp, "hit"); opp.stun = 0.4; opp.face = f.x > opp.x ? 1 : -1;
                sparks(f.x, 40, "#a8c8ff", 8); sparks(opp.x, 40, "#a8c8ff", 8);
                sfx("chime");
            } else sfx("whoosh");
        }
        if (m.diveAt && !f.dived && f.mt >= m.diveAt.t) {
            // 跳んだあと急降下に切り替える
            f.dived = true;
            f.vx = m.diveAt.vx * f.face;
            f.vy = m.diveAt.vy;
        }
        if (m.heal && !f.healed && f.mt >= m.heal.t) {
            f.healed = true;
            f.hp = Math.min(f.maxHp, f.hp + m.heal.amount);
            particles(f.x, 30 * f.sc, 22, "#90f8a0", { spread: 30, up: 50, life: 1, size: 1.2, grav: false, glow: true });
            sfx("chime");
        }
        if (m.shake && f.mt >= m.proj?.t && f.mt < m.proj.t + dt * 1.5) { fx.shake = Math.max(fx.shake, m.shake); dust(f.x + f.face * 14, 12); }
        // 終わり
        if (!m.air && f.mt >= moveLen(m)) {
            if (m.leap || m.warp) {
                setState(f, "vanish");
                f.hidden = true;
                f.vanishMode = m.warp ? "behind" : "above";
                f.vanishMove = m.next || (m.warp ? "warpStrike" : "leapFall");
                sfx("chime");
                return;
            }
            const crouch = m.crouchEnd && inp.d;
            setState(f, crouch ? "crouch" : "idle");
        }
    }

    function doThrow(sc, att, def, grab) {
        startMove(att, "throwHit");
        setState(def, "thrown");
        def.thrownShout = false;
        def.thrownBy = att;
        def.thrownKind = grab.kind;
        def.thrownDmg = Math.round(grab.dmg * att.dmgMul * def.ch.stats.def);
        def.vx = 0; def.vy = 0;
        def.blocking = false;
        sfx("toss");
    }
    function updateThrown(sc, f, dt) {
        const att = f.thrownBy;
        const t = f.st;
        if (f.thrownKind === "slam") {
            // 持ち上げて目の前に叩きつける
            if (t < 0.28) { f.x = att.x + att.face * 16 * att.sc; f.y = 10 + t * 120; }
            else {
                f.y = 0;
                damage(sc, att, f, f.thrownDmg, { heavy: true });
                blood(f.x, 20, 6, att.face);
                fx.shake = 0.3;
                sfx("heavy");
                setState(f, "down");
                dust(f.x, 14);
                finishCheck(sc, f, att);
            }
            return;
        }
        if (!f.thrownShout) { f.thrownShout = true; shout(f, "hurt"); }
        // 頭の上を越えて後ろへ投げる
        if (t < 0.24) {
            const k = t / 0.24;
            f.x = att.x + att.face * 14 * (1 - 2 * k);
            f.y = 20 + Math.sin(k * Math.PI) * 30;
        } else {
            damage(sc, att, f, f.thrownDmg, { heavy: true });
            f.state = "air"; f.st = 0;
            f.vx = -att.face * 150; f.vy = 160;
            f.juggle = 99;
            f.x = clamp(att.x - att.face * 16, WALL_L, WALL_R);
            finishCheck(sc, f, att);
        }
    }

    /** ダメージを与える(体力ゲージ・無傷判定・KO はここ) */
    function damage(sc, att, def, dmg, { heavy = false } = {}) {
        if (ctx.invincible && !def.cpu && sc.twoP === false && def.side === 0) dmg = 0;
        def.hp = Math.max(sc.practice ? 1 : 0, def.hp - dmg);
        def.roundDamage += dmg;
        if (sc.practice && dmg > 0) {
            if (!sc.pCombo || def.combo === 0) sc.pCombo = { hits: 0, dmg: 0 };
            sc.pCombo.dmg += dmg;
            sc.pCombo.hits = Math.max(sc.pCombo.hits, def.combo + 1);
        }
        def.flash = 0.08;
        if (heavy) fx.hitstop = Math.max(fx.hitstop, 0.08);
    }

    function applyHit(sc, att, def, hit, { special = false, x = def.x, y = def.y + 40, proj = null } = {}) {
        if (!hurtbox(def)) return false;
        // 当て身(受けの構え中に打撃を受けたら、相手の背後へ回って反撃)
        if (!proj && def.state === "move" && def.move?.counter && def.mt >= def.move.counter[0] && def.mt <= def.move.counter[1] && def.ch.moves.counterStrike) {
            def.invuln = 0.35;
            def.x = clamp(att.x - att.face * 22 * def.sc, WALL_L + 10, WALL_R - 10);
            def.face = att.x > def.x ? 1 : -1;
            sparks(def.x, def.y + 40, "#88c8f8", 8);
            sfx("chime");
            startMove(def, "counterStrike");
            return true;
        }
        const fromDir = proj ? Math.sign(proj.vx || (def.x - proj.x)) || att.face : att.face;
        // ガード(相手のほうを向いているときだけ)
        const facing = proj && PROJ[proj.type].trap ? def.face === (att.x > def.x ? 1 : -1) : def.face === -fromDir;
        const blockOk = def.state === "block" && facing && !(hit.lvl === "low" && !def.crouchBlock);
        if (blockOk) {
            const chip = special || proj ? (hit.chip ?? Math.round(hit.dmg * 0.12)) : 0;
            if (chip) damage(sc, att, def, chip);
            def.stun = hit.bstun ?? 0.15;
            def.vx = fromDir * (hit.push ?? 60) * 0.8;
            if (def.x <= WALL_L + 1 || def.x >= WALL_R - 1) att.vx = -att.face * (hit.push ?? 60) * 0.6;
            sparks(x, y, "#88c8f8", 5);
            sfx("block");
            fx.hitstop = Math.max(fx.hitstop, 0.04);
            att.connected = true;
            if (def.hp <= 0) finishCheck(sc, def, att);
            return true;
        }
        // スーパーアーマー
        const armored = def.state === "move" && def.move?.armor && def.mt >= def.move.armor[0] && def.mt <= def.move.armor[1];
        let dmg = hit.dmg * att.dmgMul * def.ch.stats.def;
        if (def.state === "air") dmg *= Math.max(0.35, 1 - 0.22 * def.juggle);
        if (def.combo >= 3) dmg *= Math.max(0.5, 1 - 0.08 * (def.combo - 2));
        dmg = Math.round(dmg);
        damage(sc, att, def, dmg, { heavy: !!hit.heavy });
        def.combo++;
        att.connected = true;
        if (def.combo >= 2) { sc.comboShow[att.side] = def.combo; sc.comboT[att.side] = 1.2; }
        sfx(hit.heavy || dmg >= 90 ? "heavy" : "hit", { rate: rand(0.9, 1.1) });
        sparks(x, y, "#f8f070", hit.heavy ? 10 : 6);
        if (hit.blood) { blood(x, y, hit.blood, fromDir, hit.heavy ? 1.3 : 1); if (hit.heavy) sfx("splat", { vol: 0.5 }); }
        fx.hitstop = Math.max(fx.hitstop, hit.heavy ? 0.1 : 0.06);
        if (hit.heavy) fx.shake = Math.max(fx.shake, 0.15);
        if (hit.drain) {
            att.hp = Math.min(att.maxHp, att.hp + hit.drain);
            particles(def.x, def.y + 40, 14, "#b868f8", { spread: 40, up: 40, grav: false });
            sfx("toll", { vol: 0.5 });
        }
        if (def.hp > 0) shout(def, "hurt");
        if (def.hp <= 0) {
            // KO: 打ち上げて倒す
            if (sc.phase === "fight") voice.shout(def.id, "ko", { reversed: def.reversed, speaker: `p${def.side}` });
            def.state = "air"; def.st = 0; def.move = null;
            def.vy = Math.max(hit.launch || 0, 220); def.vx = fromDir * 120;
            finishCheck(sc, def, att);
            return true;
        }
        if (armored && !hit.kd) { def.flash = 0.15; return true; }
        if (armored && hit.kd) { def.flash = 0.15; return true; }
        if ((hit.pull || hit.bind) && !isAir(def)) {
            // 引き寄せ(鎖)・縛り(巻物・茨): しばらく動けない
            setState(def, "hit");
            def.hitLow = false;
            def.stun = hit.stun ?? 0.9;
            def.vx = 0;
            def.bound = !!hit.bind;
            def.charmed = !!hit.charm;
            def.pullTo = hit.pull ? clamp(att.x + att.face * 26 * att.sc, WALL_L, WALL_R) : null;
            return true;
        }
        if (hit.kd || hit.launch || isAir(def)) {
            def.state = "air"; def.st = 0; def.move = null;
            def.vy = hit.launch || (isAir(def) ? 200 : 150);
            def.vx = fromDir * ((hit.push ?? 80) * 0.6 + 40);
            def.juggle++;
            if (def.juggle > 3) def.invuln = 0.2;
        } else {
            const low = def.state === "crouch" || hit.lvl === "low";
            setState(def, "hit");
            def.hitLow = low;
            def.stun = hit.stun ?? 0.3;
            def.vx = fromDir * (hit.push ?? 70);
            if (def.x <= WALL_L + 1 || def.x >= WALL_R - 1) att.vx = -att.face * (hit.push ?? 70) * 0.7;
        }
        return true;
    }

    // ---- 飛び道具 ----
    function spawnProj(sc, f, opp, type, idx = 0) {
        const d = PROJ[type];
        const o = d.make(f, opp, idx);
        const p = {
            type, owner: f, x: o.x ?? f.x + f.face * 16 * f.sc, y: (o.y ?? 40) * (d.ground ? 1 : f.sc), vx: o.vx || 0, vy: o.vy || 0, g: o.g || 0, ax: o.ax || 0,
            delay: o.delay || 0, t: 0, dead: false, hits: 0, face: f.face, returning: false, hitOnce: false, idx,
        };
        if (type === "beast" && idx >= 2) p.hit = { ...d.hit, lvl: "low" }; // 獅子と牛は足もと
        p.y0 = p.y;
        if (type === "wheel") {
            // 大きさは運: 0.6〜1.6 倍、威力も比例
            const k = 0.6 + Math.random();
            p.scale = k; p.w = d.w * k; p.h = d.h * k;
            p.hit = { ...d.hit, dmg: Math.round(d.hit.dmg * k), launch: d.hit.launch * (0.8 + k * 0.3) };
        }
        if (type === "scales") {
            // 自分の体力が相手より少ないほど重い
            const gap = Math.max(0, opp.hp / opp.maxHp - f.hp / f.maxHp);
            p.hit = { ...d.hit, dmg: Math.round(d.hit.dmg + gap * 170), heavy: gap > 0.3, kd: gap > 0.3, launch: gap > 0.3 ? 220 : 0 };
            p.gap = gap;
        }
        sc.projs.push(p);
        const s = { fire: "fire", water: "water", wind: "wind", earth: "land", dog: "bark", lion: "roar", scythe: "slash", soulhand: "toll", lightning: "chime", pentacle: "chime", rock: "toss", shock: "heavy", bundle: "whoosh",
            moonorb: "water", scroll: "whoosh", petal: "wind", thorns: "land", ankh: "chime", sphinx: "roar", hellfire: "fire", chain: "slash", clone: "chime", dew: "water",
            keys: "chime", holy: "chime", arrow: "whoosh", apple: "whoosh", lantern: "chime", wheel: "toss", fortune: "chime", scales: "chime", judgesword: "slash", halo: "chime",
            flow: "water", rainbow: "chime", starfall: "whoosh", twinkle: "chime", sunbeam: "fire", horse: "whoosh", soundwave: "toll", grave: "land", wreath: "wind", beast: "chime" }[type];
        if (s && idx === 0) sfx(s, { vol: 0.7 });
        if (type === "scythe") f.weaponGone = true;
    }
    function projBox(p) {
        const d = PROJ[p.type];
        if (d.trap) {
            if (p.t < p.delay || p.t > p.delay + 0.3) return null;
            return { x0: p.x - d.w, x1: p.x + d.w, y0: 0, y1: d.h };
        }
        const w = p.w ?? d.w, h = p.h ?? d.h;
        return { x0: p.x - w, x1: p.x + w, y0: d.ground ? 0 : p.y - h, y1: d.ground ? h : p.y + h };
    }
    function killProj(p) {
        if (p.dead) return;
        p.dead = true;
        const col = { fire: "#f89828", water: "#68b8f8", wind: "#e8f8f8", earth: "#a07848", rock: "#a09898", bundle: "#c89858", scythe: "#d8e0e8", soulhand: "#b868f8" }[p.type] || "#f8f8f8";
        particles(p.x, p.y + 6, 10, col, { spread: 60, up: 50, life: 0.5 });
        if (p.type === "scythe") p.owner.weaponGone = false;
    }
    function updateProjs(sc, dt) {
        for (const p of sc.projs) {
            if (p.dead) continue;
            const d = PROJ[p.type];
            p.t += dt;
            const opp = sc.f[1 - p.owner.side];
            if (p.type === "scythe") {
                p.vx += p.ax * dt;
                if (!p.returning && Math.sign(p.vx) !== p.face) { p.returning = true; p.hitOnce = false; }
                if (p.returning && Math.abs(p.x - p.owner.x) < 12) { p.dead = true; p.owner.weaponGone = false; continue; }
            }
            const reach = p.type === "soulhand" || d.reach;
            if (reach && p.t > 0.35) p.vx = -330 * p.face; // 伸びきったら戻る
            if (reach && p.t > 0.7) { p.dead = true; continue; }
            if (p.type === "wind") p.y = p.y0 + Math.sin(p.t * 9) * 12;
            if (p.type === "lantern") {
                p.vx = clamp(p.vx + Math.sign(opp.x - p.x) * 220 * dt, -150, 150);
                p.y += (opp.y + 40 * opp.sc - p.y) * Math.min(1, dt * 1.6);
            }
            if (p.g) { p.vy -= p.g * dt; p.y += p.vy * dt; if (p.y <= 4) { killProj(p); sfx(p.type === "rock" ? "crumble" : "land", { vol: 0.5 }); if (p.type === "rock") fx.shake = 0.15; continue; } }
            else if (p.vy) { p.y += p.vy * dt; if (p.y <= 3) { killProj(p); dust(p.x, 6, "#fff4c0"); sfx("land", { vol: 0.4 }); continue; } }
            p.x += p.vx * dt;
            // 光る飛び道具は残像の光を残す
            const tc = PROJ_TRAIL[p.type];
            if (tc && !d.trap && !d.ground && Math.random() < dt * 50) fx.parts.push({ kind: "p", x: p.x - p.face * 3 + rand(-2, 2), y: p.y + rand(-2, 2), vx: -p.vx * 0.08, vy: rand(-10, 10), life: rand(0.2, 0.4), max: 0.4, col: tc, size: rand(0.6, 1.2), nograv: true, glow: true });
            // 地をはう飛び道具は土ぼこりを上げる
            if (d.ground && Math.random() < dt * 30) dust(p.x - p.face * 6, 1, p.type === "dog" ? "#e0d8c8" : "#a08870");
            if (!d.trap && (p.x < -30 || p.x > W + 30)) { p.dead = true; if (p.type === "scythe") p.owner.weaponGone = false; continue; }
            if (p.t > d.life && p.type !== "scythe") { p.dead = true; continue; }
            if (p.type === "scythe" && p.t > 4) { p.dead = true; p.owner.weaponGone = false; continue; }
            if (d.trap && p.t >= p.delay && !p.boomed) {
                p.boomed = true;
                if (p.type === "lightning") { sfx("thunder"); fx.flashScreen = 0.12; fx.shake = 0.2; }
                else sfx("fire", { vol: 0.6, rate: 1.4 });
            }
            const box = projBox(p);
            if (!box) continue;
            // 調和(吸収): 飛び道具を消して体力に変える
            const om = opp.state === "move" ? opp.move : null;
            if (om?.absorb && opp.mt >= om.absorb[0] && opp.mt <= om.absorb[1] && overlap(box, hurtbox(opp))) {
                killProj(p);
                opp.hp = Math.min(opp.maxHp, opp.hp + 40);
                popup(opp, "吸収 +40", "ABSORB +40", "吸收 +40", "#88d8ff");
                particles(opp.x, 36 * opp.sc, 14, "#88d8ff", { spread: 30, up: 40, life: 0.8, size: 1.2, grav: false, glow: true });
                sfx("water");
                continue;
            }
            // 当たり
            if (!p.hitOnce && !(opp.cloakT > 0) && overlap(box, hurtbox(opp)) && sc.phase !== "intro") {
                p.hitOnce = true;
                applyHit(sc, p.owner, opp, p.hit || d.hit, { proj: p, x: p.x, y: (box.y0 + Math.min(box.y1, opp.y + 50)) / 2 });
                if (!d.trap && !d.rehit && !d.heavy) killProj(p);
                if (d.heavy) p.vx *= 0.5;
                if (p.type === "soulhand" || d.reach) p.t = Math.max(p.t, 0.35);
            }
        }
        // 飛び道具どうしの相殺
        const live = sc.projs.filter((p) => !p.dead && !PROJ[p.type].trap);
        for (let i = 0; i < live.length; i++) {
            for (let j = i + 1; j < live.length; j++) {
                const a = live[i], b = live[j];
                if (a.owner === b.owner || a.dead || b.dead) continue;
                if (!overlap(projBox(a), projBox(b))) continue;
                const ha = PROJ[a.type].heavy, hb = PROJ[b.type].heavy;
                if (!ha) killProj(a);
                if (!hb) killProj(b);
                sfx("block", { vol: 0.6 });
            }
        }
        sc.projs = sc.projs.filter((p) => !p.dead);
    }

    // ---- 相手を押し出す(重ならない) ----
    function separate(sc) {
        const [a, b] = sc.f;
        if (a.hidden || b.hidden) return;
        if (["down", "thrown", "vanish"].includes(a.state) || ["down", "thrown", "vanish"].includes(b.state)) return;
        if ((a.move?.pass && a.state === "move") || (b.move?.pass && b.state === "move")) return;
        if (Math.abs(a.y - b.y) > 44) return;
        const minD = hw(a) + hw(b) - 4;
        const dx = b.x - a.x;
        if (Math.abs(dx) >= minD) return;
        const push = (minD - Math.abs(dx)) / 2;
        const s = dx === 0 ? (a.face > 0 ? 1 : -1) : Math.sign(dx);
        a.x -= s * push; b.x += s * push;
        if (a.x < WALL_L) { b.x += WALL_L - a.x; a.x = WALL_L; }
        if (b.x < WALL_L) { a.x += WALL_L - b.x; b.x = WALL_L; }
        if (a.x > WALL_R) { b.x -= a.x - WALL_R; a.x = WALL_R; }
        if (b.x > WALL_R) { a.x -= b.x - WALL_R; b.x = WALL_R; }
    }

    // ---------------- KO・ラウンドの流れ ----------------

    function finishCheck(sc, loser, winner) {
        if (loser.hp > 0 || sc.phase !== "fight") {
            if (sc.phase === "finish" && loser.side !== sc.winner) endFinishWindow(sc, false);
            return;
        }
        sc.winner = winner.side;
        winner.wins++;
        const matchOver = winner.wins >= ctx.rounds;
        sc.flawless = winner.roundDamage === 0;
        if (sc.flawless && !winner.cpu) sc.anyFlawless = true;
        fx.slow = 0.8;
        sfx("bossDown");
        if (matchOver) {
            // とどめの時間: 負けた側はふらふらで立つ
            sc.phase = "koToFinish";
            sc.pt = 0;
        } else {
            sc.phase = "ko";
            sc.pt = 0;
            announce("K.O.");
        }
    }

    function enterFinishWindow(sc) {
        const loser = sc.f[1 - sc.winner];
        const winner = sc.f[sc.winner];
        sc.phase = "finish";
        sc.pt = 0;
        sc.projs = [];
        setState(loser, "dizzy");
        loser.y = 0; loser.vx = 0; loser.vy = 0; loser.hp = 0; loser.invuln = 0;
        if (winner.state !== "move") setState(winner, "idle");
        winner.dirHist = [];
        audio.playMusic("finish");
        announce("Finish!");
        sfx("toll");
    }

    /** とどめの時間が終わる(殴った・時間切れ) */
    function endFinishWindow(sc, timeout) {
        if (sc.phase !== "finish") return;
        const loser = sc.f[1 - sc.winner];
        if (timeout || loser.state === "dizzy") {
            setState(loser, "air");
            loser.vy = 150;
            loser.vx = -loser.face * 60;
        }
        sc.phase = "end";
        sc.pt = 0;
        sc.finished = false;
        winPose(sc);
    }

    function winPose(sc) {
        const w = sc.f[sc.winner];
        if (w && w.state !== "air") { setState(w, "win"); w.vx = 0; }
        audio.playMusic("win");
        const name = loc(NAMES[w.id].name);
        announce(`${NAMES[w.id].name.en} wins${sc.flawless ? ". Flawless victory" : ""}`);
        if (w.wins >= ctx.rounds) {
            const q = w.reversed ? data.reversed.intro : data.characters[w.id]?.winq;
            if (q) voice.line(w.id, loc(q), { key: w.reversed ? "rev_intro" : "winq", reversed: w.reversed, queue: true });
        }
        sc.winText = tr("wins", w.reversed ? `${loc(data.reversed.name)}${lang === "en" ? " " : ""}${name}` : name);
    }

    // ---- ARCANA FINISH ----
    function startFinish(sc, att, def) {
        if (sc.winner < 0) { sc.winner = att.side; att.wins = Math.max(att.wins, ctx.rounds); } // 勝者が未定のまま呼ばれたとき(動作確認用)の保険
        sc.phase = "finishing";
        sc.pt = 0;
        sc.finished = true;
        setState(att, "move");
        att.move = { anim: [["cast", 0.2], ["cast", 99]] };
        att.moveKey = "finishPose";
        att.mt = 0;
        att.pose0 = att.lastPose;
        att.vx = 0;
        def.vx = 0;
        sc.finishSeq = { id: att.id, t: 0, att, def, stage: 0, data: {} };
        voice.shout(att.id, "finish", { reversed: att.reversed, speaker: `p${att.side}` });
        audio.playMusic("finish");
        sfx("toll");
    }

    const FINISHES = {
        // 愚者: 足もとに奈落の崖が開き、落ちていく
        fool(F, dt) {
            const { att, def, data: d } = F;
            if (F.t < 0.05) { d.pit = 0; att.move.anim = [["castPre", 0.25], ["cast", 0.5], ["cast", 99]]; }
            d.pit = Math.min(1, F.t / 0.7);
            if (F.t > 0.8 && !d.fall) { d.fall = true; sfx("whoosh", { vol: 1, rate: 0.6 }); setState(def, "air"); def.vy = 60; def.vx = 0; def.noLand = true; }
            if (d.fall) { const k = F.t - 0.8; def.render = { scale: Math.max(0.05, 1 - k * 0.6), sink: k * k * 60 }; }
            else if (F.t > 0.45) def.x += Math.sin(F.t * 50) * 0.4; // 足もとが崩れてよろめく
            if (F.t > 1.9 && !d.puff) { d.puff = true; sfx("splat", { vol: 0.6 }); sfx("bark"); blood(def.x, -2, 6, 0, 0.6); def.hidden = true; }
            return F.t > 2.6;
        },
        // 魔術師: 四元素の柱が集まり、灰になって崩れる
        magician(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("chime"); }
            d.k = Math.min(1, F.t / 1.1);
            if (F.t > 1.1 && !d.boom) { d.boom = true; fx.flashScreen = 0.25; fx.shake = 0.3; sfx("fire"); sfx("thunder", { vol: 0.5 }); }
            if (d.boom) def.render = { tint: [60, 56, 64, Math.min(1, (F.t - 1.1) * 3)] };
            if (F.t > 1.8 && !d.ash) { d.ash = true; sfx("crumble"); particles(def.x, 30, 60, "#5a5660", { spread: 50, up: 30, life: 1.4, size: 2 }); def.hidden = true; }
            return F.t > 3.0;
        },
        // 力: ライオンが飛びかかる
        strength(F, dt) {
            const { att, def, data: d } = F;
            if (!d.lion) { d.lion = { x: att.face > 0 ? -30 : W + 30, y: 0, vy: 0 }; sfx("roar"); }
            const L = d.lion;
            const dir = def.x > L.x ? 1 : -1;
            if (F.t < 0.9) { L.x += dir * 300 * dt; if (Math.abs(def.x - L.x) < 60 && !d.leap) { d.leap = true; L.vy = 200; } }
            if (d.leap && !d.landed) { L.vy -= GRAV * dt; L.y = Math.max(0, L.y + L.vy * dt); L.x += dir * 160 * dt; if (Math.abs(def.x - L.x) < 10 || (L.y <= 0 && L.vy < 0)) { d.landed = true; L.y = 0; L.x = def.x - dir * 4; setState(def, "down"); def.hp = 0; sfx("heavy"); fx.shake = 0.3; } }
            if (d.landed && F.t < 2.6) {
                L.shakeT = (L.shakeT || 0) + dt;
                if (L.shakeT > 0.22) { L.shakeT = 0; blood(def.x + rand(-6, 6), 8, 3, rand(-1, 1), 0.9); sfx("splat", { vol: 0.5, rate: rand(0.8, 1.2) }); }
            }
            if (F.t > 2.6 && !d.roared) { d.roared = true; sfx("roar"); }
            L.face = dir;
            return F.t > 3.4;
        },
        // 死神: 一閃 → 血しぶき → 骸骨になって崩れる
        death(F, dt) {
            const { att, def, data: d } = F;
            if (!d.tp) { d.tp = true; att.hidden = true; sfx("toll"); fx.darkCol = "60,0,0"; }
            if (F.t > 0.4 && !d.slash) {
                d.slash = true; att.hidden = false;
                att.x = clamp(def.x - def.face * 30, WALL_L + 10, WALL_R - 10);
                att.face = def.x > att.x ? 1 : -1;
                att.move.anim = [["slashPre", 0.01], ["slash", 0.12], ["slash", 99]];
                att.mt = 0; att.pose0 = POSES.slashPre;
                fx.flashScreen = 0.15; fx.dark = 1; sfx("slash", { vol: 1, rate: 0.8 });
            }
            if (d.slash && F.t < 1.2 && Math.floor(F.t * 10) !== Math.floor((F.t - dt) * 10)) blood(def.x, 40, 3, -att.face, 1.1);
            if (F.t > 0.7 && !d.splat) { d.splat = true; sfx("splat"); }
            if (F.t > 1.2) def.render = { tint: [232, 228, 216, Math.min(1, (F.t - 1.2) * 2.5)], skeleton: true };
            if (F.t > 2.0 && !d.crumble) { d.crumble = true; sfx("crumble"); particles(def.x, 30, 40, "#e8e4d8", { spread: 40, up: 40, life: 1.6, size: 2 }); def.hidden = true; }
            fx.dark = Math.max(0, fx.dark - dt * 0.5);
            return F.t > 3.2;
        },
        // 塔: 落雷 → 瓦礫が降りそそぐ
        tower(F, dt) {
            const { def, data: d } = F;
            if (!d.bolt && F.t > 0.4) { d.bolt = true; fx.flashScreen = 0.3; fx.shake = 0.3; sfx("thunder"); d.boltT = 0.3; }
            d.boltT = Math.max(0, (d.boltT || 0) - dt);
            if (F.t > 0.9 && F.t < 2.0) {
                d.next = (d.next || 0) - dt;
                if (d.next <= 0) { d.next = 0.05; (d.bricks ||= []).push({ x: def.x + rand(-20, 20), y: 220, vy: 0, w: 10 + Math.floor(rand(0, 7)), h: 6 + Math.floor(rand(0, 4)), rest: false }); }
            }
            for (const b of d.bricks || []) {
                if (b.rest) continue;
                b.vy -= GRAV * dt; b.y += b.vy * dt;
                const stack = (d.bricks || []).filter((o) => o.rest && Math.abs(o.x - b.x) < (o.w + b.w) / 2).reduce((m, o) => Math.max(m, o.y + o.h), 0);
                if (b.y <= stack) { b.y = stack; b.rest = true; sfx("land", { vol: 0.4, rate: rand(0.7, 1.2) }); dust(b.x, 2, "#9890a0"); if (stack === 0 && !d.crushed) { d.crushed = true; sfx("crumble"); blood(def.x, 6, 10, 0, 0.8); setState(def, "down"); } }
            }
            if (F.t > 1.8 && !d.pool) { d.pool = true; def.hidden = true; for (let i = -10; i <= 10; i++) fx.stains.push({ x: def.x + i * 1.2, w: 2, a: 1 }); }
            return F.t > 3.0;
        },
        // 女教皇: ヴェールが降りて青く透け、水の波紋に消える
        priestess(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("chime"); }
            d.veil = Math.min(1, F.t / 1.0);
            if (F.t > 1.0) def.render = { tint: [120, 170, 255, Math.min(0.9, (F.t - 1.0) * 1.5)], alpha: Math.max(0, 1 - (F.t - 1.4) * 1.2) };
            if (F.t > 1.2 && !d.splash) { d.splash = true; sfx("water"); particles(def.x, 10, 30, "#a8d0ff", { spread: 50, up: 40, life: 1, size: 1.4, glow: true }); }
            if (F.t > 2.2 && !d.gone) { d.gone = true; def.hidden = true; }
            return F.t > 2.9;
        },
        // 女帝: 茨が巻きつき、花の茂みに変わる
        empress(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("land"); }
            d.k = Math.min(1, F.t / 1.3);
            if (F.t > 0.8 && F.t < 1.6 && Math.floor(F.t * 8) !== Math.floor((F.t - dt) * 8)) blood(def.x + rand(-5, 5), 30, 2, rand(-1, 1), 0.6);
            if (F.t > 1.0) def.render = { tint: [70, 140, 60, Math.min(0.85, (F.t - 1.0) * 1.4)] };
            if (F.t > 1.6 && !d.gone) { d.gone = true; def.hidden = true; sfx("chime"); particles(def.x, 30, 30, "#f878a0", { spread: 40, up: 50, life: 1.4, size: 1.3 }); }
            d.bush = Math.max(0, Math.min(1, (F.t - 1.5) / 0.6));
            return F.t > 3.0;
        },
        // 皇帝: 巨大なアンクが落ちてきて押しつぶす
        emperor(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("toll"); d.ay = -80; d.vy = 0; }
            if (F.t > 0.5 && !d.landed) {
                d.vy += 900 * dt; d.ay += d.vy * dt;
                if (d.ay >= FLOOR) { d.ay = FLOOR; d.landed = true; fx.shake = 0.4; fx.flashScreen = 0.12; sfx("heavy"); sfx("crumble"); blood(def.x, 8, 10, 0, 0.9); dust(def.x, 16); setState(def, "down"); def.hidden = true; }
            }
            return F.t > 2.9;
        },
        // 戦車: スフィンクスの引く戦車でひく
        chariot(F, dt) {
            const { att, def, data: d } = F;
            if (!d.on) { d.on = true; d.face = def.x > att.x ? 1 : -1; d.cx = d.face > 0 ? -60 : W + 60; sfx("roar"); }
            d.cx += d.face * 300 * dt;
            if (!d.hit && Math.abs(d.cx - def.x) < 30) {
                d.hit = true; sfx("heavy"); sfx("crash"); fx.shake = 0.35; blood(def.x, 30, 10, d.face, 1.3);
                setState(def, "air"); def.vy = 320; def.vx = d.face * 220; def.noLand = false;
            }
            if (d.hit && def.x > W + 30 || def.x < -30) def.hidden = true;
            return F.t > 3.0;
        },
        // 悪魔: 炎の逆五芒星から鎖が伸び、引きずり込む
        devil(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("toll"); }
            d.star = Math.min(1, F.t / 0.7);
            d.chain = Math.max(0, Math.min(1, (F.t - 0.6) / 0.5));
            if (F.t > 1.1) {
                if (!d.sinking) { d.sinking = true; sfx("fire"); sfx("slash", { rate: 0.6 }); }
                const k = F.t - 1.1;
                def.render = { sink: k * k * 40, scale: 1, tint: [255, 80, 30, Math.min(0.6, k)] };
                if (Math.floor(F.t * 8) !== Math.floor((F.t - dt) * 8)) particles(def.x, 4, 6, "#ff7830", { spread: 30, up: 60, life: 0.7, size: 1.4, glow: true });
            }
            if (F.t > 2.4 && !d.gone) { d.gone = true; def.hidden = true; blood(def.x, 2, 6, 0, 0.6); }
            return F.t > 3.0;
        },
        // 月: 顔のある月が昇り、狼と犬が両側から飛びかかる
        moon(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("toll"); d.wx = def.x - 160; d.dx = def.x + 160; }
            fx.dark = Math.min(1, F.t * 1.2) * 1.4;
            fx.darkCol = "8,10,40";
            d.moon = Math.min(1, F.t / 0.8);
            if (F.t > 0.6 && !d.met) {
                d.wx += 330 * dt; d.dx -= 330 * dt;
                if (d.dx - d.wx < 16) { d.met = true; sfx("roar"); sfx("bark"); setState(def, "down"); fx.shake = 0.25; }
            }
            if (d.met && F.t < 2.6) {
                d.bite = (d.bite || 0) + dt;
                if (d.bite > 0.22) { d.bite = 0; blood(def.x + rand(-6, 6), 8, 3, rand(-1, 1), 0.9); sfx("splat", { vol: 0.5, rate: rand(0.8, 1.2) }); }
            }
            if (F.t > 2.6 && !d.howl) { d.howl = true; sfx("roar", { rate: 1.3 }); }
            return F.t > 3.3;
        },
        // 法王: 巨大な鍵が交差して封じ、光の柱の中で昇って消える
        hierophant(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("toll"); }
            d.keys = Math.min(1, F.t / 0.8);
            if (F.t > 0.8 && !d.lock) { d.lock = true; sfx("block"); fx.flashScreen = 0.12; fx.shake = 0.2; }
            if (F.t > 1.2) {
                if (!d.beam) { d.beam = true; sfx("chime"); }
                const k = F.t - 1.2;
                def.y = k * k * 40;
                def.render = { tint: [255, 250, 230, Math.min(0.9, k * 1.2)], alpha: Math.max(0, 1 - k * 0.8) };
            }
            if (F.t > 2.4 && !d.gone) { d.gone = true; def.hidden = true; }
            return F.t > 3.0;
        },
        // 恋人: 矢の雨と、砕ける大きなハート
        lovers(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; d.arrows = []; sfx("whoosh"); }
            if (F.t > 0.3 && F.t < 1.4 && Math.floor(F.t * 7) !== Math.floor((F.t - dt) * 7)) d.arrows.push({ x: def.x + rand(-10, 10), y: -10, hit: false });
            for (const a of d.arrows) {
                if (a.hit) continue;
                a.y += 520 * dt;
                if (a.y > FLOOR - 40 * def.sc) { a.hit = true; sfx("hit", { rate: rand(1, 1.3) }); blood(a.x, 40 * def.sc, 2, rand(-1, 1), 0.6); def.flash = 0.06; }
            }
            d.heart = Math.max(0, Math.min(1, (F.t - 1.3) / 0.5));
            if (F.t > 2.0 && !d.burst) { d.burst = true; def.hidden = true; sfx("splat"); sfx("chime"); particles(def.x, 40, 40, "#ff6898", { spread: 70, up: 60, life: 1.2, size: 1.6, glow: true }); }
            return F.t > 2.9;
        },
        // 隠者: 闇に飲まれ、ランタンの灯だけが残る
        hermit(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("toll"); }
            fx.dark = Math.min(1, F.t * 1.2) * 2.2;
            fx.darkCol = "0,0,6";
            if (F.t > 0.9) def.render = { tint: [0, 0, 0, Math.min(1, (F.t - 0.9) * 1.4)], alpha: Math.max(0, 1 - (F.t - 1.2) * 1.2) };
            if (F.t > 1.9 && !d.gone) { d.gone = true; def.hidden = true; sfx("wind"); }
            return F.t > 2.8;
        },
        // 運命の輪: 巨大な輪が回って「死」で止まり、転がって押しつぶす
        wheel(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; d.rot = 0; d.spd = 14; d.wy = 70; sfx("toss"); }
            if (F.t < 1.4) { d.spd = Math.max(0.6, d.spd - dt * 10); d.rot += d.spd * dt; if (Math.floor(d.rot * 1.3) !== Math.floor((d.rot - d.spd * dt) * 1.3)) sfx("cursor"); }
            else if (!d.stop) { d.stop = true; sfx("toll"); popup(def, "死", "DEATH", "死", "#ff4848"); }
            if (F.t > 1.8) {
                d.wy = Math.min(FLOOR - 44, d.wy + 600 * dt);
                d.rot += 8 * dt;
                if (d.wy >= FLOOR - 44 && !d.crush) { d.crush = true; fx.shake = 0.4; sfx("heavy"); sfx("crumble"); blood(def.x, 6, 12, 0, 1); setState(def, "down"); def.hidden = true; }
            }
            return F.t > 3.0;
        },
        // 正義: 天秤が傾き、天から剣が落ちる
        justice(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("chime"); }
            d.tilt = Math.max(0, Math.min(1, (F.t - 0.4) / 0.7));
            if (F.t > 1.3 && !d.drop) { d.drop = true; d.sy = -60; }
            if (d.drop && !d.strike) {
                d.sy += 900 * dt;
                if (d.sy > FLOOR - 70) { d.strike = true; fx.flashScreen = 0.2; fx.shake = 0.35; sfx("slash", { rate: 0.7 }); sfx("splat"); blood(def.x, 40, 14, 0, 1.3); setState(def, "down"); }
            }
            return F.t > 2.9;
        },
        // 吊られた男: 足から逆さに吊り上げて振り回し、縄を切って落とす
        hanged(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("whoosh"); }
            d.rope = Math.min(1, F.t / 0.5);
            if (F.t > 0.5 && F.t < 2.2) {
                const k = Math.min(1, (F.t - 0.5) / 0.5);
                def.y = k * 70;
                def.render = { rot: 180 + Math.sin(F.t * 5) * 25 * k };
                if (!d.hoist) { d.hoist = true; sfx("toss"); }
            }
            if (F.t >= 2.2 && !d.cut) {
                d.cut = true; sfx("slash");
                def.render = { rot: 180 };
                setState(def, "air"); def.vy = 0; def.vx = 0; def.noLand = false;
            }
            if (d.cut && !d.landed && def.y <= 0.5) { d.landed = true; def.render = null; fx.shake = 0.3; sfx("fall"); sfx("splat"); blood(def.x, 4, 10, 0, 0.9); }
            return F.t > 3.2;
        },
        // 節制: 左右の杯のあいだで水に溶かされ、杯へ注ぎこまれる
        temperance(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("chime"); }
            d.cups = Math.min(1, F.t / 0.6);
            if (F.t > 0.7) {
                if (!d.flow) { d.flow = true; sfx("water"); }
                const k = F.t - 0.7;
                def.render = { tint: [110, 190, 255, Math.min(0.9, k * 1.2)], alpha: Math.max(0, 1 - (k - 0.5) * 1.1) };
                if (Math.random() < dt * 40) particles(def.x + rand(-6, 6), 20 + rand(0, 40), 1, "#88d8ff", { spread: 20, up: 70, life: 0.7, size: 1.3, grav: false, glow: true });
            }
            if (F.t > 2.0 && !d.gone) { d.gone = true; def.hidden = true; sfx("water", { rate: 0.7 }); sfx("splat", { vol: 0.4 }); }
            return F.t > 2.9;
        },
        // 星: 大きな八芒星が落ちてきて、星くずになって昇る
        star(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; d.sy = -50; d.vy = 0; sfx("chime"); }
            if (!d.hit) {
                d.vy += 500 * dt; d.sy += d.vy * dt;
                if (d.sy >= FLOOR - 44) { d.hit = true; d.sy = FLOOR - 44; fx.flashScreen = 0.25; fx.shake = 0.35; sfx("thunder", { vol: 0.6 }); sfx("splat"); blood(def.x, 30, 8, 0, 0.8); setState(def, "down"); }
            }
            if (d.hit) {
                const k = F.t - (d.hitT ??= F.t);
                def.render = { tint: [230, 245, 255, Math.min(1, k * 2)], alpha: Math.max(0, 1 - (k - 0.4) * 1.4) };
                if (k > 0.2 && k < 1.2 && Math.random() < dt * 40) particles(def.x + rand(-14, 14), 6, 1, "#fff4c0", { spread: 10, up: 80, life: 1.2, size: 1.2, grav: false, glow: true });
                if (k > 1.1 && !d.gone) { d.gone = true; def.hidden = true; sfx("chime", { rate: 1.3 }); }
            }
            return F.t > 3.0;
        },
        // 太陽: 真昼の太陽が降りてきて、影だけを焼き残す
        sun(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("fire", { rate: 0.6 }); }
            d.sun = Math.min(1, F.t / 1.0);
            if (F.t > 1.0 && !d.blaze) { d.blaze = true; fx.flashScreen = 0.35; fx.shake = 0.3; sfx("fire"); sfx("thunder", { vol: 0.4 }); }
            if (d.blaze) def.render = { tint: [30, 16, 8, Math.min(1, (F.t - 1.0) * 2.5)] };
            if (d.blaze && F.t < 1.9 && Math.random() < dt * 30) particles(def.x + rand(-8, 8), 10 + rand(0, 50), 1, "#ff9830", { spread: 10, up: 60, life: 0.6, size: 1.4, grav: false, glow: true });
            if (F.t > 1.9 && !d.ash) { d.ash = true; sfx("crumble"); particles(def.x, 30, 50, "#3a2a20", { spread: 50, up: 30, life: 1.4, size: 1.8 }); def.hidden = true; }
            return F.t > 3.0;
        },
        // 審判: ラッパが鳴り、地面から棺がせり上がって閉じこめ、沈んでいく
        judgement(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("toll"); }
            d.ring = F.t;
            d.cof = Math.max(0, Math.min(1, (F.t - 0.4) / 0.6));
            if (F.t > 0.4 && !d.rise) { d.rise = true; sfx("crumble"); fx.shake = 0.2; }
            if (F.t > 1.0 && F.t < 1.6) def.render = { tint: [200, 210, 230, Math.min(0.8, (F.t - 1.0) * 1.6)], alpha: Math.max(0, 1 - (F.t - 1.0) * 1.7) };
            if (F.t > 1.6 && !d.shut) { d.shut = true; def.hidden = true; sfx("block"); sfx("heavy"); fx.shake = 0.3; }
            d.sink = Math.max(0, (F.t - 1.9) / 0.7);
            if (d.sink > 0 && !d.down) { d.down = true; sfx("crumble"); }
            return F.t > 2.9;
        },
        // 世界: 月桂の環が降りてきて、相手を小さく回しながら閉じこめる
        world(F, dt) {
            const { def, data: d } = F;
            if (!d.on) { d.on = true; sfx("wind"); }
            d.wr = Math.min(1, F.t / 0.6);
            if (F.t > 0.8) {
                const k = Math.min(1, (F.t - 0.8) / 1.2);
                def.y = k * 30;
                def.render = { scale: Math.max(0.05, 1 - k * 0.95), rot: k * 720, tint: [210, 180, 255, k * 0.7] };
                if (!d.spin) { d.spin = true; sfx("whoosh", { rate: 0.7 }); }
            }
            if (F.t > 2.0 && !d.gone) { d.gone = true; def.hidden = true; fx.flashScreen = 0.15; sfx("chime"); particles(def.x, 70, 30, "#e0b8ff", { spread: 60, up: 60, life: 1.2, size: 1.4, grav: false, glow: true }); }
            return F.t > 2.9;
        },
    };

    function updateFinishSeq(sc, dt) {
        const F = sc.finishSeq;
        F.t += dt;
        if (F.stage === 0) {
            const done = FINISHES[F.id](F, dt);
            if (done) { F.stage = 1; F.t2 = 0; F.def.hidden = true; sfx("seal"); }
        } else if (F.stage === 1) {
            F.t2 += dt;
            if (F.t2 > 1.4 && !F.banner) { F.banner = true; announce("Arcana finish"); }
            if (F.t2 > 3.4) {
                sc.phase = "end";
                sc.pt = 0;
                winPose(sc);
            }
        }
    }

    // ---------------- CPU ----------------
    function aiInput(sc, f, opp, dt) {
        const A = f.ai;
        const inp = { l: false, r: false, u: false, d: false, P: false, K: false, G: false, lp: false, rp: false, up: false, dp: false, Pp: false, Kp: false, Gp: false };
        if (sc.practice) return inp; // 練習の相手は何もしない
        const L = f.level;
        const dist = Math.abs(opp.x - f.x);
        const toward = opp.x > f.x ? "r" : "l";
        const away = toward === "r" ? "l" : "r";
        A.t -= dt;
        A.react -= dt;
        const canDo = ["idle", "walk", "crouch", "block"].includes(f.state);

        // FINISH の時間に勝っていれば、たまにとどめ
        if (sc.phase === "finish" && f.side === sc.winner) {
            if (sc.pt > 1.2 && !A.triedFinish && canDo) {
                A.triedFinish = true;
                if (Math.random() < 0.35 + L * 0.5) { startFinish(sc, f, opp); return inp; }
            }
            return inp;
        }
        if (sc.phase !== "fight") return inp;

        // 相手の攻撃への反応(ガード)
        const oppAttacking = opp.state === "move" && opp.move?.hit && opp.mt < (opp.move.hit.t1 ?? 0) && dist < 90;
        const incoming = sc.projs.find((p) => p.owner === opp && !p.dead && Math.sign(f.x - p.x) === Math.sign(p.vx || 1) && Math.abs(p.x - f.x) < 110);
        const trapUnder = sc.projs.find((p) => p.owner === opp && PROJ[p.type].trap && Math.abs(p.x - f.x) < 24 && p.t < p.delay);
        if ((oppAttacking || incoming || trapUnder) && A.react <= 0 && canDo) {
            A.react = 0.25;
            const r = Math.random();
            if (trapUnder && r < L) { A.hold = { [away]: true }; A.t = 0.4; }
            else if (incoming && PROJ[incoming.type].ground && r < L * 0.7) { A.jump = true; A.hold = { [toward]: Math.random() < 0.5 }; A.t = 0.3; }
            else if (r < L * 0.9) { A.hold = { G: true, d: oppAttacking ? opp.move.hit.lvl === "low" : incoming && PROJ[incoming.type].ground }; A.t = 0.35 + Math.random() * 0.2; }
        }
        // 対空
        if (canDo && opp.state === "jump" && dist < 70 && opp.vy < 120 && Math.random() < L * 0.12) A.cmd = "upper";
        // 起き上がり・距離に応じた行動
        if (A.t <= 0 && canDo) {
            A.hold = {};
            A.jump = false;
            const ai = f.ch.ai;
            const r = Math.random();
            A.t = 0.18 + Math.random() * (0.5 - L * 0.3);
            const usable = (k) => !(k === "scythe" && f.weaponGone) && !(f.ch.moves[k]?.proj && !PROJ[f.ch.moves[k].proj.type]?.trap && sc.projs.some((p) => p.owner === f));
            if (dist > 150) {
                if (r < ai.zoner * (0.5 + L)) { const k = pick(ai.far.filter(usable)); if (k) A.cmd = k; }
                else if (r < ai.zoner + ai.jumpy * 0.3) { A.jump = true; A.hold = { [toward]: true }; }
                else { A.hold = { [toward]: true }; A.t = 0.4; }
            } else if (dist > 58) {
                if (r < 0.35 + L * 0.3) { const k = pick(ai.mid.filter(usable)); if (k) A.cmd = k; }
                else if (r < 0.55 + ai.jumpy * 0.3) { A.jump = true; A.hold = { [toward]: true }; }
                else if (r < 0.85) { A.hold = { [toward]: true }; A.t = 0.3; }
                else { A.hold = { G: true }; }
            } else {
                if (r < 0.45 + L * 0.35) {
                    let k = pick(ai.near);
                    if (k === "throw" && !canThrow(f, opp)) k = "jab";
                    A.cmd = k;
                } else if (r < 0.75) { A.hold = { G: true, d: Math.random() < 0.4 }; A.t = 0.3; }
                else { A.hold = { [away]: true }; A.t = 0.3; }
            }
            if (f.hp < f.maxHp * 0.3 && Math.random() < 0.2) A.hold = { [away]: true };
        }
        // 空中なら攻撃
        if (f.state === "jump" && !f.jumpAttack && dist < 60 && Math.random() < 0.08 + L * 0.1) A.cmd = Math.random() < 0.5 ? "jkick" : "jpunch";
        Object.assign(inp, A.hold);
        if (A.jump && canDo) { inp.u = true; A.jump = false; }
        if (A.cmd && !canDo && f.state !== "jump") A.cmd = null;
        if (A.cmd && ["jkick", "jpunch"].includes(A.cmd) !== (f.state === "jump")) A.cmd = null;
        return inp;
    }

    // ---------------- 試合の更新 ----------------
    function updateFight(sc, dt) {
        sc.t += dt;
        sc.pt += dt;
        const [a, b] = sc.f;
        const in1 = a.cpu ? aiInput(sc, a, b, dt) : readInput(0, sc.twoP);
        const in2 = b.cpu ? aiInput(sc, b, a, dt) : readInput(1, sc.twoP);

        switch (sc.phase) {
            case "intro":
                if (sc.pt > 0.2 && !sc.announced) {
                    sc.announced = true;
                    const last = Math.max(a.wins, b.wins) === ctx.rounds - 1 && a.wins === b.wins && ctx.rounds > 1;
                    announce(last ? "Final round" : `Round ${sc.round}`);
                    sc.roundLabel = last ? tr("finalRound") : tr("round", sc.round);
                }
                if (sc.pt > 1.6 && !sc.fightCalled) { sc.fightCalled = true; announce("Fight!"); sfx("go"); }
                if (sc.pt > 2.2) { sc.phase = "fight"; sc.pt = 0; sc.fightCalled = false; }
                break;
            case "fight":
                if (sc.practice) { updatePractice(sc, dt); break; }
                sc.time = Math.max(0, sc.time - dt);
                if (sc.time <= 0) timeUp(sc);
                break;
            case "ko":
                if (sc.pt > 1.2 && !sc.winText) winPose(sc);
                if (sc.pt > 4.0) nextRound(sc);
                break;
            case "koToFinish": {
                const loser = sc.f[1 - sc.winner];
                if (sc.pt > 1.1 && (loser.state === "down" || loser.y <= 0)) enterFinishWindow(sc);
                break;
            }
            case "finish":
                if (sc.pt > FINISH_TIME) endFinishWindow(sc, true);
                break;
            case "finishing":
                updateFinishSeq(sc, dt);
                break;
            case "end":
                if (sc.pt > 3.6) matchEnd(sc);
                break;
            default: break;
        }

        if (sc.phase === "finishing") {
            // 倒れる・落ちる動きだけ続ける
            for (const f of sc.f) {
                if (f.state === "move") f.mt += dt;
                if (f.state === "air" && !f.noLand) { f.vy -= GRAV * dt; f.x += f.vx * dt; f.y = Math.max(0, f.y + f.vy * dt); if (f.y <= 0) { f.vy = 0; setState(f, "down"); } }
            }
        } else {
            updateFighter(sc, a, b, in1, dt);
            updateFighter(sc, b, a, in2, dt);
            separate(sc);
            updateProjs(sc, dt);
            // FINISH の時間に殴られたら普通に倒れる
            if (sc.phase === "finish") {
                const loser = sc.f[1 - sc.winner];
                if (loser.state !== "dizzy") endFinishWindow(sc, false);
            }
        }
        for (const f of sc.f) f.shownHp += (f.hp - f.shownHp) * Math.min(1, dt * 4);
        sc.comboT = sc.comboT.map((t) => t - dt);
    }

    // 練習モード: 攻撃をやめて1秒たつと全回復、R で立ち位置を戻す
    function updatePractice(sc, dt) {
        for (const f of sc.f) {
            const calm = ["idle", "walk", "crouch", "block", "jump"].includes(f.state) && f.combo === 0;
            f.calm = calm ? (f.calm || 0) + dt : 0;
            if (f.calm > 1 && f.hp < f.maxHp) { f.hp = f.maxHp; f.roundDamage = 0; }
        }
        if (tapped(["KeyR"])) {
            sc.f.forEach((f, i) => {
                f.x = i === 0 ? 130 : W - 130; f.y = 0; f.vx = 0; f.vy = 0;
                f.face = i === 0 ? 1 : -1;
                setState(f, "idle");
                f.hp = f.maxHp; f.combo = 0; f.juggle = 0; f.invuln = 0; f.hidden = false; f.weaponGone = false;
            });
            sc.projs = [];
            sfx("cursor");
        }
    }

    function timeUp(sc) {
        const [a, b] = sc.f;
        sc.timeUp = true;
        announce("Time");
        if (a.hp === b.hp) {
            sc.phase = "ko"; sc.pt = 0; sc.winner = -1; sc.winText = tr("draw");
            return;
        }
        const w = a.hp > b.hp ? a : b;
        const l = w === a ? b : a;
        sc.winner = w.side;
        w.wins++;
        sc.flawless = w.roundDamage === 0;
        setState(l, "lose");
        sc.phase = w.wins >= ctx.rounds ? "end" : "ko";
        sc.pt = 0;
        winPose(sc);
    }

    function nextRound(sc) {
        sc.round++;
        sc.winText = "";
        resetRound(sc);
        audio.playMusic(sc.song);
    }

    // ---------------- 試合の結果 ----------------
    function matchEnd(sc) {
        const winner = sc.f[sc.winner];
        const loser = sc.f[1 - sc.winner];
        const o = sc.opts;
        if (o.mode === "ladder") {
            if (winner.side === 0) {
                const L = ctx.ladder;
                stageClearHost(buildResult("stage", { me: winner.id, opp: loser.id, reversed: !!o.reversed, stageId: sc.stageId, flawless: sc.anyFlawless, finished: sc.finished, index: L.index }));
                L.index++;
                if (L.index >= L.order.length) startEnding(winner.id);
                else goLadder();
            } else {
                ctx.scene = { name: "continue", t: 0, count: 9.99 };
                audio.playMusic("title");
            }
            return;
        }
        // 対戦
        const human = o.mode === "2p" || winner.side === 0;
        if (human) stageClearHost(buildResult("stage", { me: winner.id, opp: loser.id, reversed: false, stageId: sc.stageId, flawless: sc.anyFlawless && winner.side === 0, finished: sc.finished, index: 0, vs: true }));
        ctx.scene = { name: "result", t: 0, sel: 0, winner: winner.id, winnerSide: winner.side, opts: o };
        audio.playMusic("select");
    }

    function buildResult(kind, { me, opp, reversed, stageId, flawless, finished, index, vs = false }) {
        const P = data.prompts;
        const C = data.characters[me];
        const rewards = [];
        const add = (t, source) => { if (t) rewards.push({ type: "prompt", text: t, weight: 1, source }); };
        const bonus = kind === "stage" && flawless;
        add(P.style, "style");
        add(bonus ? C.private : C.prompt, "character");
        let negative = [P.negative];
        if (kind === "stage") {
            if (!bonus) add(C.win, "scene");
            add(data.stages[stageId]?.clear_prompt, "clear");
            if (!bonus) {
                const card = NAMES[opp].card.en.toLowerCase();
                add((reversed ? "holding an upside-down {card} tarot card" : P.enemy).replace("{card}", card), "enemy");
                if (finished) { add(P.finish, "bonus"); negative.push(P.finish_negative); }
            } else {
                add(P.flawless, "bonus");
                negative.push(P.private_negative);
            }
        } else if (kind === "ending") {
            add(C.ending, "scene");
            add(data.stages.cosmos.clear_prompt, "clear");
        } else {
            add(C.gameover, "scene");
            add(data.stages[stageId]?.clear_prompt, "clear");
            negative.push(P.gameover_negative);
        }
        const oppName = opp ? `${NAMES[opp].numeral} ${loc(NAMES[opp].card)} ${reversed ? loc(data.reversed.name) : ""}${loc(NAMES[opp].name)}` : "";
        return {
            gameId: GAME_ID, kind, cleared: kind !== "gameover", score: 0, bonus,
            items: 0, itemsTotal: 0,
            stage: vs ? 1 : index + 1, stagesTotal: vs ? 1 : (ctx.ladder?.order.length || 5),
            stageName: vs ? `VS ${oppName}` : kind === "ending" ? "ENDING" : oppName,
            negative: negative.filter(Boolean).join(", "), rewards,
        };
    }

    // ---------------- 画面: タイトル ----------------
    function goTitle() {
        ctx.scene = { name: "title", t: 0, sel: 0 };
        audio.playMusic("title");
    }
    function updateTitle(sc, dt) {
        sc.t += dt;
        const m = menuInput();
        const n = tx.menu.length;
        if (sc.moves) {
            if (m.ok || m.back) { sc.moves = false; sfx("cursor"); }
            if (m.left || m.right) { sc.moveIdx = (sc.moveIdx || 0) + (m.right ? 1 : -1); sfx("cursor"); }
            return;
        }
        if (m.up) { sc.sel = (sc.sel + n - 1) % n; sfx("cursor"); }
        if (m.down) { sc.sel = (sc.sel + 1) % n; sfx("cursor"); }
        if (sc.sel === 4 && (m.left || m.right)) {
            ctx.rounds = clamp(ctx.rounds + (m.right ? 1 : -1), 1, 3);
            saveSettings({ ...loadSettings(), rounds: ctx.rounds });
            sfx("cursor");
        }
        const toggleVoice = () => {
            ctx.voiceOn = !ctx.voiceOn;
            voice.setEnabled(ctx.voiceOn && settings.sound !== false);
            saveSettings({ ...loadSettings(), voice: ctx.voiceOn });
            sfx("cursor");
            if (ctx.voiceOn) { const id = pick(ROSTER); voice.warm(); voice.preload([id]).then(() => voice.shout(id, "heavy", { speaker: "menu" })); }
        };
        if (sc.sel === 5 && (m.left || m.right)) toggleVoice();
        const GFX = ["hires", "pixel", "pxreal", "pxchibi", "hand"];
        const cycleGfx = (d) => { ctx.gfx = GFX[(GFX.indexOf(ctx.gfx) + d + GFX.length) % GFX.length]; saveSettings({ ...loadSettings(), gfx: ctx.gfx }); sfx("cursor"); };
        if (sc.sel === 6 && (m.left || m.right)) cycleGfx(m.right ? 1 : -1);
        if (m.ok) {
            sfx("decide");
            if (sc.sel === 4) { ctx.rounds = ctx.rounds % 3 + 1; saveSettings({ ...loadSettings(), rounds: ctx.rounds }); return; }
            if (sc.sel === 5) { toggleVoice(); return; }
            if (sc.sel === 6) { cycleGfx(1); return; }
            if (sc.sel === 7) { sc.moves = true; sc.moveIdx = 0; return; }
            const mode = ["ladder", "cpu", "2p", "practice"][sc.sel];
            if (mode !== "practice") runStartHost(); // 練習は画像を生成しない
            goSelect(mode);
        }
    }

    // ---------------- 画面: キャラ選択 ----------------
    function goSelect(mode) {
        ctx.scene = { name: "select", mode, t: 0, cur: [0, ROSTER.length - 1], done: [false, false], step: 0 };
        audio.playMusic("select");
    }
    /** 上下の段へ移る(同じ列、無ければ端) */
    function moveRow(i, dir) {
        const L = selLayout();
        if (L.rows < 2) return i;
        const r = Math.floor(i / L.cols), c = i % L.cols;
        const nr = (r + dir + L.rows) % L.rows;
        return Math.min(L.n - 1, nr * L.cols + c);
    }
    function updateSelect(sc, dt) {
        sc.t += dt;
        const n = ROSTER.length;
        if (sc.mode === "2p") {
            for (let s = 0; s < 2; s++) {
                const i = readInput(s, true);
                if (sc.done[s]) { if (i.Gp) { sc.done[s] = false; sfx("cursor"); } continue; }
                if (i.lp) { sc.cur[s] = (sc.cur[s] + n - 1) % n; sfx("cursor"); }
                if (i.rp) { sc.cur[s] = (sc.cur[s] + 1) % n; sfx("cursor"); }
                if (i.up || i.dp) { sc.cur[s] = moveRow(sc.cur[s], i.up ? -1 : 1); sfx("cursor"); }
                if (i.Pp || i.Kp) { sc.done[s] = true; sfx("decide"); }
            }
            if (tapped(["Escape"])) { goTitle(); return; }
            if (sc.done[0] && sc.done[1]) {
                sc.wait = (sc.wait || 0) + dt;
                if (sc.wait > 0.8) goVs({ mode: "2p", p1: ROSTER[sc.cur[0]], p2: ROSTER[sc.cur[1]] });
            }
            return;
        }
        const m = menuInput();
        const s = sc.step; // 0: 自分、1: 相手(対CPU)
        if (m.back) {
            sfx("cursor");
            if (s === 1) { sc.step = 0; sc.done[0] = false; } else goTitle();
            return;
        }
        if (sc.wait != null) {
            sc.wait += dt;
            if (sc.wait > 0.8) {
                if (sc.mode === "ladder") startLadder(ROSTER[sc.cur[0]]);
                else if (sc.mode === "practice") startMatch({ mode: "practice", p1: ROSTER[sc.cur[0]], p2: ROSTER[sc.cur[1]] });
                else goVs({ mode: "cpu", p1: ROSTER[sc.cur[0]], p2: ROSTER[sc.cur[1]] });
            }
            return;
        }
        if (m.left) { sc.cur[s] = (sc.cur[s] + n - 1) % n; sfx("cursor"); }
        if (m.right) { sc.cur[s] = (sc.cur[s] + 1) % n; sfx("cursor"); }
        if (m.up || m.down) { sc.cur[s] = moveRow(sc.cur[s], m.up ? -1 : 1); sfx("cursor"); }
        if (m.ok) {
            sfx("decide");
            sc.done[s] = true;
            if ((sc.mode === "cpu" || sc.mode === "practice") && s === 0) { sc.step = 1; return; }
            sc.wait = 0;
        }
    }

    // ---------------- 勝ち抜き戦 ----------------
    function startLadder(me) {
        const others = shuffle(ROSTER.filter((id) => id !== me)).slice(0, LADDER_OPPONENTS);
        ctx.ladder = { me, order: [...others, "final"], index: 0, opening: true };
        goLadder();
    }
    function goLadder() {
        ctx.scene = { name: "ladder", t: 0 };
        audio.playMusic("select");
    }
    function ladderOpp() {
        const L = ctx.ladder;
        const o = L.order[L.index];
        return o === "final" ? { id: L.me, reversed: true } : { id: o, reversed: false };
    }
    function updateLadder(sc, dt) {
        sc.t += dt;
        const m = menuInput();
        if (m.back && sc.t > 0.3) { goTitle(); return; }
        if ((m.ok && sc.t > 0.4) || sc.t > 9) {
            const L = ctx.ladder;
            if (L.opening && sc.t > 0.4 && !sc.skippedOpening) { L.opening = false; sc.t = 0.3; sc.skippedOpening = true; sfx("cursor"); return; }
            L.opening = false;
            sfx("decide");
            const o = ladderOpp();
            const level = clamp(diff.ai + L.index * 0.07 + (o.reversed ? 0.12 : 0), 0, 0.95);
            goVs({ mode: "ladder", p1: L.me, p2: o.id, reversed: o.reversed, stage: o.reversed ? "cosmos" : STAGE_OF[o.id], level, matchIndex: L.index });
        }
    }

    // ---------------- VS 画面 ----------------
    function goVs(opts) {
        ctx.scene = { name: "vs", t: 0, opts };
        audio.playMusic(null);
        sfx("toll");
        const q = opts.reversed ? data.reversed.intro : data.characters[opts.p2]?.intro;
        voice.cancel();
        voice.preload([opts.p1, opts.p2]).then(() => {
            if (ctx.scene?.name === "vs" && q) voice.line(opts.p2, loc(q), { key: opts.reversed ? "rev_intro" : "intro", reversed: !!opts.reversed });
        });
    }
    function updateVs(sc, dt) {
        sc.t += dt;
        const m = menuInput();
        if ((m.ok && sc.t > 0.6) || sc.t > 3.2) startMatch(sc.opts);
    }

    // ---------------- 結果・コンティニュー・エンディング ----------------
    function updateResult(sc, dt) {
        sc.t += dt;
        const m = menuInput();
        if (m.up) { sc.sel = (sc.sel + 2) % 3; sfx("cursor"); }
        if (m.down) { sc.sel = (sc.sel + 1) % 3; sfx("cursor"); }
        if (m.ok && sc.t > 0.5) {
            sfx("decide");
            if (sc.sel === 0) goVs({ ...sc.opts });
            else if (sc.sel === 1) goSelect(sc.opts.mode);
            else goTitle();
        }
    }
    function updateContinue(sc, dt) {
        sc.t += dt;
        sc.count -= dt * 0.8;
        const m = menuInput();
        if (m.ok && sc.t > 0.5) {
            sfx("decide");
            const L = ctx.ladder;
            const o = ladderOpp();
            const level = clamp(diff.ai + L.index * 0.07 + (o.reversed ? 0.12 : 0) - 0.05, 0, 0.95);
            goVs({ mode: "ladder", p1: L.me, p2: o.id, reversed: o.reversed, stage: o.reversed ? "cosmos" : STAGE_OF[o.id], level, matchIndex: L.index });
            return;
        }
        if ((m.back && sc.t > 0.3) || sc.count <= 0) {
            const L = ctx.ladder;
            const o = ladderOpp();
            finishHost(buildResult("gameover", { me: L.me, opp: o.id, reversed: o.reversed, stageId: o.reversed ? "cosmos" : STAGE_OF[o.id], index: L.index }));
            ctx.scene = { name: "gameover", t: 0 };
            audio.playMusic(null);
            sfx("playerDown");
        }
    }
    function startEnding(me) {
        finishHost(buildResult("ending", { me, opp: null, index: 4 }));
        ctx.scene = { name: "ending", t: 0, me, line: 0 };
        audio.playMusic("ending");
    }
    function updateEnding(sc, dt) {
        sc.t += dt;
        const m = menuInput();
        const lines = data.characters[sc.me].ending_story;
        if (m.ok && sc.t > 0.8) {
            sfx("cursor");
            if (sc.line < lines.length) { sc.line++; sc.t = 0.3; } else goTitle();
        }
    }
    function updateGameOver(sc, dt) {
        sc.t += dt;
        const m = menuInput();
        if (m.ok && sc.t > 1.2) goTitle();
    }

    // ---------------- 描画 ----------------

    function poseOf(f, t) {
        let p;
        switch (f.state) {
            case "idle": case "intro": p = lerpPose(POSES.stand, POSES.stand2, 0.5 + 0.5 * Math.sin(t * 4 + f.side)); break;
            case "walk": {
                const ph = ((f.walkPh % 4) + 4) % 4;
                const seq = [POSES.walk1, POSES.walk2, POSES.walk3, POSES.walk2];
                const i = Math.floor(ph);
                p = lerpPose(seq[i], seq[(i + 1) % 4], ph - i);
                break;
            }
            case "crouch": p = POSES.crouch; break;
            case "block": p = f.crouchBlock ? POSES.crouchBlock : POSES.block; break;
            case "jump": p = f.vy > 80 ? POSES.jumpUp : POSES.jump; break;
            case "move": p = poseAtMove(f); break;
            case "hit": p = f.hitLow ? POSES.hitLow : POSES.hit; break;
            case "air": case "thrown": p = POSES.air; break;
            case "down": case "ko": p = POSES.down; break;
            case "getup": p = lerpPose(POSES.down, POSES.getup, Math.min(1, f.st / 0.2)); if (f.st > 0.2) p = lerpPose(POSES.getup, POSES.stand, Math.min(1, (f.st - 0.2) / 0.15)); break;
            case "dizzy": p = lerpPose(POSES.dizzy1, POSES.dizzy2, 0.5 + 0.5 * Math.sin(t * 3)); break;
            case "win": p = lerpPose(POSES.stand, POSES.win, Math.min(1, f.st * 4)); break;
            case "lose": p = lerpPose(POSES.stand, POSES.lose, Math.min(1, f.st * 3)); break;
            default: p = POSES.stand;
        }
        if (f.state === "thrown") p = { ...p, rot: (f.thrownBy?.face || 1) * -f.st * 600 };
        if (f.weaponGone) p = { ...p, noW: true };
        f.lastPose = p;
        return p;
    }

    /** 人形を高解像度の作業キャンバスに描き(被弾の白光り・色づけもここで)、画面へ置く。戻り値は関節 J と fit のずれ dy */
    /** 人形を高解像度の作業キャンバスに描く(被弾の白光り・色づけもここで)。戻り値は関節 J と fit のずれ dy */
    function renderToBuf(f, pose, { flash = 0, tint = null, grounded = true, lo = false, px = false } = {}) {
        const c2 = px ? bgPx : lo ? bgLo : bg2, cv = px ? bufPx : lo ? bufLo : buf, k = px ? PK : lo ? SL : S;
        c2.setTransform(1, 0, 0, 1, 0, 0);
        c2.clearRect(0, 0, cv.width, cv.height);
        c2.setTransform(k, 0, 0, k, 0, 0);
        c2.translate(BUF / 2, BUF - 10);
        c2.scale(Z, Z);
        const res = drawPuppet(c2, f.ch, pose, f.col, { fit: grounded, outline: f.reversed ? "#2a0a3c" : "#24140e", ...(px ? { ow: 0.45, hatch: false } : {}) });
        if (flash > 0 || tint) {
            c2.setTransform(1, 0, 0, 1, 0, 0);
            c2.globalCompositeOperation = "source-atop";
            c2.fillStyle = flash > 0 ? `rgba(255,255,255,${0.55 * flash})` : `rgba(${tint[0]},${tint[1]},${tint[2]},${tint[3]})`;
            c2.fillRect(0, 0, cv.width, cv.height);
            c2.globalCompositeOperation = "source-over";
        }
        if (px) pixelize(c2, cv);
        return res;
    }
    /** 人形を描いて画面へ置く */
    // ---- 手描き(試作): ComfyUI で描き直したポーズの絵(hand/<キャラ>/)。無いキャラは人形で描く ----
    // 絵のセット: 描き方ごとのフォルダ。ドット絵のセットは拡大時にぼかさない
    const SPRITE_SETS = { hand: { dir: "hand", ext: "webp" }, pxreal: { dir: "px_real", ext: "png", px: true }, pxchibi: { dir: "px_chibi", ext: "png", px: true } };
    const handSprites = {};
    const HAND_KEYS = ["hx", "hy", "t", "h", "fs", "fe", "bs", "be", "fh", "fk", "bh", "bk", "w"];
    const handCanvas = document.createElement("canvas");
    handCanvas.width = handCanvas.height = 640;
    const handCtx = handCanvas.getContext("2d");
    // 武器を別に描くセット(index.json の weapon: true)用。絵と同じドットの細かさで武器を描いてドット化する
    const weapCanvas = document.createElement("canvas");
    const weapCtx = weapCanvas.getContext("2d", { willReadFrequently: true });
    // ちびの絵の武器の持ち位置(ポーズ名ごと)。x, y は頭の半径を単位に、頭の中心(y0: "hip" なら腰の高さ)から。
    // a は武器の向き(0 = 真下、90 = 前、180 = 真上。回す前の姿勢で)。a が無ければ人形の向きのまま。
    // hr は武器を頭の後ろに通す丸の大きさ(頭の半径の倍率)、b は後ろの手の位置(腰の高さから)
    const WEAPON_REST = {
        ...Object.fromEntries(["stand", "stand2", "dizzy1", "dizzy2", "walk1", "walk2", "walk3"].map((n) => [n, { x: 1.0, y: 0, y0: "hip", hr: 1.2 }])),
        win: { x: 1.4, y: 1.1, a: 165, hr: 1.2, b: [0.7, -0.1] },
        down: { x: -0.4, y: -1.35, a: 180 }, // 寝転ぶと頭の先の床に置いた形になる
        lose: { x: 1.3, y: 1.7, a: 45, hr: 1.2 }, getup: { x: 1.3, y: 1.7, a: 45, hr: 1.2 },
    };
    const weapBackCanvas = document.createElement("canvas"); // 体より奥の持ち物(絵の後ろに重ねる)
    const weapBackCtx = weapBackCanvas.getContext("2d", { willReadFrequently: true });
    /** 絵のポーズに合わせて、武器と握る手を weapCanvas、体より奥の持ち物を weapBackCanvas(どちらも絵と同じ大きさ)に描く。奥の物があれば true */
    function drawSpriteWeapon(f, name, pose, hs, cw) {
        const info = hs.info;
        const body = { ...f.ch.body };
        if (info.chibi) for (const [k, v] of Object.entries(info.chibi)) body[k] *= v;
        // 絵と同じ姿勢(いちばん近いポーズ・回さない)で関節を求める。書き出しと同じく足を床に合わせる
        const sp = { ...POSES[name], noW: pose.noW, tm: pose.tm };
        const J0 = joints(body, sp);
        const low = Math.max(J0.fFoot[1] + 1.2, J0.bFoot[1] + 1.2, J0.fKnee[1] + 2.5, J0.bKnee[1] + 2.5);
        const dy0 = Math.abs(low) > 0.3 ? -low : 0;
        // ちびは頭が大きく腕が短いので、人形どおりの手の位置だと武器が顔に重なる。決めポーズ・倒れは持ち位置を顔の外へ移す
        const rest = info.chibi && WEAPON_REST[name];
        if (rest) {
            const r = J0.headR, hd = J0.head;
            J0.fHand = [hd[0] + rest.x * r, (rest.y0 === "hip" ? J0.hip[1] : hd[1]) + rest.y * r];
            if (rest.b) J0.bHand = [hd[0] + rest.b[0] * r, J0.hip[1] + rest.b[1] * r]; // 後ろの手の持ち物(絵の後ろに重なる)も顔の前から外す
            const a = f.ch.weaponRestA?.[name] ?? rest.a;
            if (a != null) { J0.weaponA = f.ch.weaponAlong ? a : a + 90; J0.fForeA = a + 90; }
        }
        const [cx, cy, cs] = info.crop;
        const k = Z * (info.zoom || 1);
        const ch = { ...f.ch, body };
        const layer = (cv, wc, behind) => {
            if (cv.width !== cw) cv.width = cv.height = cw;
            wc.setTransform(1, 0, 0, 1, 0, 0);
            wc.clearRect(0, 0, cw, cw);
            wc.scale(cw / cs, cw / cs);
            wc.translate(BUF / 2 - cx, BUF - 10 - cy);
            wc.scale(k, k);
            wc.translate(0, dy0);
            drawHeld(wc, ch, sp, f.col, J0, { outline: f.reversed ? "#2a0a3c" : "#24140e", behind });
            if (rest) {
                // 杖の柄など手より後ろへ伸びる部分は、頭の後ろを通す(頭の丸に重なるところを消す)
                wc.globalCompositeOperation = "destination-out";
                wc.beginPath(); wc.arc(J0.head[0], J0.head[1], J0.headR * (rest.hr || 1), 0, Math.PI * 2); wc.fill();
                wc.globalCompositeOperation = "source-over";
            }
            wc.setTransform(1, 0, 0, 1, 0, 0);
            pixelize(wc, cv);
        };
        layer(weapCanvas, weapCtx, false);
        if (!ch.drawWeaponBehind) return false;
        layer(weapBackCanvas, weapBackCtx, true);
        return true;
    }
    // 手描きの絵があるキャラの一覧(hand/index.json)。載っていないキャラは問い合わせない
    const handLists = {};
    for (const [mode, set] of Object.entries(SPRITE_SETS)) {
        fetch(new URL(`./${set.dir}/index.json`, import.meta.url)).then((r) => (r.ok ? r.json() : { chars: [] })).then((j) => { handLists[mode] = new Set(j.chars || []); }).catch(() => { handLists[mode] = new Set(); });
    }
    function handSprite(id, mode) {
        const set = SPRITE_SETS[mode], key = `${mode}/${id}`;
        if (handSprites[key] !== undefined) return handSprites[key];
        const list = handLists[mode];
        if (!list) return null; // 一覧の読み込み待ち
        handSprites[key] = null;
        if (!list.has(id)) return null;
        fetch(new URL(`./${set.dir}/${id}/index.json`, import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((info) => {
            if (!info) return;
            const hs = { info, imgs: {}, keys: [], ready: false };
            let left = info.poses.length;
            info.poses.forEach((name) => {
                const im = new Image();
                // 展開済みの ImageBitmap にしておく(img のままだと描くたびに展開し直して重い)
                im.onload = () => {
                    const done = (bmp) => { hs.imgs[name] = bmp; hs.keys.push(name); if (--left === 0) hs.ready = true; };
                    if (window.createImageBitmap) createImageBitmap(im).then(done, () => done(im)); else done(im);
                };
                im.onerror = () => { if (--left === 0) hs.ready = hs.keys.length > 0; };
                im.src = new URL(`./${set.dir}/${id}/${name}.${set.ext}`, import.meta.url).href;
            });
            handSprites[key] = hs;
        }).catch(() => {});
        return null;
    }
    /** いまの姿勢にいちばん近い(関節の角度が近い)絵のポーズ名 */
    function nearestHandPose(pose, keys) {
        let best = keys[0], bd = Infinity;
        for (const name of keys) {
            const P = POSES[name];
            let d = 0;
            for (const k of HAND_KEYS) { const w = k === "hx" || k === "hy" ? 3 : 1; const v = ((pose[k] || 0) - (P[k] || 0)) * w; d += v * v; }
            if (d < bd) { bd = d; best = name; }
        }
        return best;
    }
    function drawHandSprite(f, pose, x, yUp, { scale, flash, tint, alpha, face, grounded }) {
        const hs = handSprite(f.id, ctx.gfx);
        if (!hs?.ready) return null;
        const set = SPRITE_SETS[ctx.gfx], px = set.px;
        if ((pose.rot || pose.ly) && !hs.info.rotates) return null; // 回転に対応していない絵は人形で描く
        const name = nearestHandPose(pose, hs.keys), img = hs.imgs[name];
        const weap = !!hs.info.weapon; // 武器は絵に描かず、ゲーム側で重ねる(投げている間は drawHeld が描かない)
        // 関節(武器の軌跡に使う)と、足を床に合わせたずれ(書き出し時と同じ計算)
        const J = joints(f.ch.body, pose);
        let dy = 0;
        if (grounded && !pose.rot && !pose.ly) { const low = Math.max(J.fFoot[1] + 1.2, J.bFoot[1] + 1.2, J.fKnee[1] + 2.5, J.bKnee[1] + 2.5); if (Math.abs(low) > 0.3) dy = -low; }
        // 回転・寝転びのポーズ: 絵は回さない姿勢で描いてあるので、腰を合わせてから腰中心に回す(人形と同じ)
        const spin = (gg) => {
            if (!pose.rot && !pose.ly) return;
            // 絵の体型(ちびは頭が大きく手足が短い)と表示倍率で腰の位置を求める
            const info = hs.info, body = info.chibi ? { ...f.ch.body } : f.ch.body;
            if (info.chibi) for (const [k, v] of Object.entries(info.chibi)) body[k] *= v;
            const Jr = joints(body, pose), J0 = joints(body, { ...pose, rot: 0, ly: 0 });
            const low = Math.max(J0.fFoot[1] + 1.2, J0.bFoot[1] + 1.2, J0.fKnee[1] + 2.5, J0.bKnee[1] + 2.5);
            const dy0 = Math.abs(low) > 0.3 ? -low : 0;
            const k = Z * (info.zoom || 1);
            const rad = ((pose.rot || 0) * Math.PI) / 180, cr = Math.cos(rad), sr = Math.sin(rad);
            let lift = 0;
            if (pose.ly) {
                // 寝転び: 回したあとのいちばん低い点(頭の下側・手足)が床に来るように持ち上げる
                const yOf = (p) => Jr.hip[1] + sr * (p[0] - J0.hip[0]) + cr * (p[1] - J0.hip[1]);
                let low = yOf(J0.head) + J0.headR;
                for (const p of [J0.fFoot, J0.bFoot, J0.fKnee, J0.bKnee, J0.fHand, J0.bHand]) low = Math.max(low, yOf(p) + 1);
                lift = -low * pose.ly;
            }
            // 足元基準の座標(作業キャンバス単位 = 人形の座標 × Z × 表示倍率)で、腰を J0 → Jr に移して回す
            gg.scale(k, k);
            gg.translate(Jr.hip[0], Jr.hip[1] + lift); gg.rotate(rad);
            gg.translate(-J0.hip[0], -J0.hip[1] - dy0);
            gg.scale(1 / k, 1 / k);
        };
        const [cx, cy, cs] = hs.info.crop; // 書き出した絵の範囲(作業キャンバスの座標)
        const plain = !(flash > 0) && !tint && !f.reversed && !weap;
        if (plain) {
            // 加工なしはそのまま描く(作業キャンバスを通さない)
            g.save(); g.globalAlpha = alpha;
            if (px) { g.imageSmoothingEnabled = false; g.translate(Math.round(x * PK) / PK, Math.round((FLOOR - yUp) * PK) / PK); } else g.translate(x, FLOOR - yUp);
            g.scale(face * scale, scale);
            spin(g);
            g.drawImage(img, -BUF / 2 + cx, -(BUF - 10) + cy, cs, cs);
            g.restore();
            return { J, dy };
        }
        const cw = img.width;
        if (handCanvas.width !== cw) handCanvas.width = handCanvas.height = cw;
        const hc = handCtx;
        hc.setTransform(1, 0, 0, 1, 0, 0);
        hc.clearRect(0, 0, cw, cw);
        hc.filter = f.reversed ? "invert(0.9) hue-rotate(180deg)" : "none";
        hc.drawImage(img, 0, 0, cw, cw);
        hc.filter = "none";
        if (weap) {
            // 武器は人形の色(逆位置ならすでに反転済みの f.col)で描くので、絵の反転フィルタはかけない
            const back = drawSpriteWeapon(f, name, pose, hs, cw);
            hc.drawImage(weapCanvas, 0, 0);
            if (back) { hc.globalCompositeOperation = "destination-over"; hc.drawImage(weapBackCanvas, 0, 0); hc.globalCompositeOperation = "source-over"; }
        }
        if (flash > 0 || tint) {
            hc.globalCompositeOperation = "source-atop";
            hc.fillStyle = flash > 0 ? `rgba(255,255,255,${0.55 * flash})` : `rgba(${tint[0]},${tint[1]},${tint[2]},${tint[3]})`;
            hc.fillRect(0, 0, cw, cw);
            hc.globalCompositeOperation = "source-over";
        }
        g.save();
        g.globalAlpha = alpha;
        if (px) { g.imageSmoothingEnabled = false; g.translate(Math.round(x * PK) / PK, Math.round((FLOOR - yUp) * PK) / PK); } else g.translate(x, FLOOR - yUp);
        g.scale(face * scale, scale);
        spin(g);
        g.drawImage(handCanvas, -BUF / 2 + cx, -(BUF - 10) + cy, cs, cs);
        g.restore();
        return { J, dy };
    }
    // カードの絵など、小さく動きの少ない人形は描いた絵を取っておき、毎秒 15 回だけ描き直す(キーごとに時刻をずらす)
    const snapCache = {};
    function drawFighterAt(f, pose, x, yUp, { scale = 1, flash = 0, tint = null, alpha = 1, face = f.face, snap = null } = {}) {
        const lo = scale < 0.6; // 小さく描くときは低解像度で十分(カードの絵など)
        let img = lo ? bufLo : buf, res = null;
        if (SPRITE_SETS[ctx.gfx]) {
            const r = drawHandSprite(f, pose, x, yUp, { scale, flash, tint, alpha, face, grounded: yUp <= 0.01 });
            if (r) return r;
        }
        if (ctx.gfx === "pixel" || SPRITE_SETS[ctx.gfx]?.px) {
            res = renderToBuf(f, pose, { flash, tint, grounded: yUp <= 0.01 && !pose.rot && !pose.ly, px: true });
            g.save();
            g.imageSmoothingEnabled = false;
            g.globalAlpha = alpha;
            g.translate(Math.round(x * PK) / PK, Math.round((FLOOR - yUp) * PK) / PK);
            g.scale(face * scale, scale);
            g.drawImage(bufPx, -BUF / 2, -(BUF - 10), BUF, BUF);
            g.restore();
            return res;
        }
        if (snap && lo) {
            const now = performance.now();
            let e = snapCache[snap];
            if (!e) { const c = document.createElement("canvas"); c.width = bufLo.width; c.height = bufLo.height; e = snapCache[snap] = { c, t: now - 1000 + Math.random() * 66, res: null }; }
            if (now - e.t >= 66) {
                e.res = renderToBuf(f, pose, { flash, tint, grounded: yUp <= 0.01 && !pose.rot && !pose.ly, lo });
                const cc = e.c.getContext("2d"); cc.clearRect(0, 0, e.c.width, e.c.height); cc.drawImage(bufLo, 0, 0);
                e.t = now;
            }
            img = e.c; res = e.res;
        } else res = renderToBuf(f, pose, { flash, tint, grounded: yUp <= 0.01 && !pose.rot && !pose.ly, lo });
        g.save();
        g.globalAlpha = alpha;
        g.translate(x, FLOOR - yUp);
        g.scale(face * scale, scale);
        g.drawImage(img, -BUF / 2, -(BUF - 10), BUF, BUF);
        g.restore();
        return res;
    }
    // 古紙の粒子と周辺の焼け(画面全体に重ねる)。一度だけ作る
    let paperCanvas = null;
    function paper() {
        if (paperCanvas) return paperCanvas;
        const c = document.createElement("canvas");
        c.width = W * S; c.height = H * S;
        const x = c.getContext("2d");
        const img = x.createImageData(c.width, c.height);
        const d = img.data;
        let seed = 7;
        const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < d.length; i += 4) {
            const n = r();
            d[i] = 120 + n * 60; d[i + 1] = 90 + n * 50; d[i + 2] = 50 + n * 40;
            d[i + 3] = n < 0.5 ? 0 : (n - 0.5) * 34;
        }
        x.putImageData(img, 0, 0);
        // 周辺の焼け(セピア)
        const vg = x.createRadialGradient(c.width / 2, c.height / 2, c.height * 0.35, c.width / 2, c.height / 2, c.width * 0.62);
        vg.addColorStop(0, "rgba(90,50,20,0)"); vg.addColorStop(1, "rgba(70,36,12,0.42)");
        x.fillStyle = vg; x.fillRect(0, 0, c.width, c.height);
        return (paperCanvas = c);
    }
    // アールヌーヴォー風の金の飾り枠(画面の縁)
    function drawFrame() {
        g.save();
        const gold = "#e8c26a", dark = "#4a2c10";
        g.strokeStyle = dark; g.lineWidth = 2.6; g.strokeRect(2.2, 2.2, W - 4.4, H - 4.4);
        g.strokeStyle = gold; g.lineWidth = 1.2; g.strokeRect(2.2, 2.2, W - 4.4, H - 4.4);
        g.strokeStyle = "rgba(232,194,106,0.55)"; g.lineWidth = 0.4; g.strokeRect(4.4, 4.4, W - 8.8, H - 8.8);
        // 四隅の渦巻き
        const corner = (x, y, sx, sy) => {
            g.save(); g.translate(x, y); g.scale(sx, sy);
            [[dark, 2.2], [gold, 1]].forEach(([c2, w]) => {
                g.strokeStyle = c2; g.lineWidth = w; g.lineCap = "round";
                g.beginPath(); g.moveTo(2, 18); g.bezierCurveTo(2, 6, 6, 2, 18, 2); g.stroke();
                g.beginPath(); g.moveTo(5, 12); g.bezierCurveTo(5, 6, 8, 4, 12, 5); g.bezierCurveTo(14, 6, 13, 9, 10.5, 9); g.bezierCurveTo(9, 9, 8.5, 7.5, 9.5, 7); g.stroke();
                g.beginPath(); g.moveTo(18, 2); g.bezierCurveTo(22, 2, 24, 4, 26, 3); g.stroke();
                g.beginPath(); g.moveTo(2, 18); g.bezierCurveTo(2, 22, 4, 24, 3, 26); g.stroke();
            });
            g.fillStyle = gold; g.beginPath(); g.arc(4.2, 4.2, 1.6, 0, Math.PI * 2); g.fill();
            g.restore();
        };
        corner(0, 0, 1, 1); corner(W, 0, -1, 1); corner(0, H, 1, -1); corner(W, H, -1, -1);
        // 下辺中央の飾り(ひし形と葉)
        const cx = W / 2, cy = H - 2.2;
        [[dark, 2], [gold, 0.9]].forEach(([c2, w]) => {
            g.strokeStyle = c2; g.lineWidth = w;
            g.beginPath(); g.moveTo(cx - 22, cy); g.bezierCurveTo(cx - 12, cy - 5, cx - 6, cy - 1, cx, cy - 4); g.bezierCurveTo(cx + 6, cy - 1, cx + 12, cy - 5, cx + 22, cy); g.stroke();
        });
        g.fillStyle = gold; g.beginPath(); g.moveTo(cx, cy - 7); g.lineTo(cx + 2.4, cy - 4); g.lineTo(cx, cy - 1); g.lineTo(cx - 2.4, cy - 4); g.closePath(); g.fill();
        g.restore();
    }
    function drawTarotOverlay() {
        g.drawImage(paper(), 0, 0, W, H);
        drawFrame();
    }

    // セリフ体の文字を今の座標系で描く(カードの中など。回転していても描ける)
    function cardText(str, x, y, size, color, { maxW = 0, outline = null } = {}) {
        g.save();
        g.font = `700 ${size}px ${SERIF}`;
        g.textAlign = "center"; g.textBaseline = "middle";
        let sz = size;
        if (maxW) { const w = g.measureText(str).width; if (w > maxW) { sz = size * maxW / w; g.font = `700 ${sz}px ${SERIF}`; } }
        if (outline) { g.lineWidth = sz * 0.22; g.strokeStyle = outline; g.lineJoin = "round"; g.strokeText(str, x, y); }
        g.fillStyle = color; g.fillText(str, x, y);
        g.restore();
    }

    // 顔アイコン(体力ゲージの横)。立ちポーズの頭のまわりを切り抜いて保存しておく
    const portraitCache = {};
    function portrait(f) {
        const key = f.id + (f.reversed ? "r" : "");
        if (portraitCache[key]) return portraitCache[key];
        const res = renderToBuf(f, { ...POSES.stand, h: -6, tm: 0, sw: 0 });
        const cx = (BUF / 2 + res.J.head[0] * Z) * S, cy = (BUF - 10 + (res.J.head[1] + res.dy) * Z + 2) * S;
        const half = 12 * Z * S * (f.id === "tower" ? 1.1 : 1);
        const c = document.createElement("canvas");
        c.width = c.height = Math.round(half * 2);
        c.getContext("2d").drawImage(buf, cx - half, cy - half, half * 2, half * 2, 0, 0, c.width, c.height);
        return (portraitCache[key] = c);
    }

    function drawFighter(sc, f) {
        if (f.hidden) return;
        const pose = { ...poseOf(f, sc.t) }; // 共通ポーズの定数を書き換えないようコピー
        pose.sw = clamp(-f.vx / 160, -1, 1) * f.face + (f.state === "air" ? 0.6 : 0);
        pose.tm = sc.t;
        // マントの揺れ: 動きと逆向きへ、ばねで遅れて追いつく(止まると揺り戻す)。落ちるときは浮き上がる
        const cs = f.capeS || (f.capeS = { x: 0, v: 0, l: 0, t: sc.t });
        const dtc = Math.min(0.05, Math.max(0, sc.t - cs.t)); cs.t = sc.t;
        const tgt = clamp(-f.vx / 150, -1.3, 1.3);
        cs.v += ((tgt - cs.x) * 70 - cs.v * 8) * dtc; cs.x += cs.v * dtc;
        cs.l += (clamp(-f.vy / 380, -1, 1) - cs.l) * Math.min(1, dtc * 7);
        pose.cs = cs.x * f.face;
        pose.cl = cs.l;
        // 影(やわらかい楕円)
        if (!f.render?.sink) {
            const w = 15 * f.sc * Math.max(0.4, 1 - f.y / 160);
            const gr = g.createRadialGradient(f.x, FLOOR + 1, 0, f.x, FLOOR + 1, w);
            gr.addColorStop(0, "rgba(0,0,0,0.45)"); gr.addColorStop(1, "rgba(0,0,0,0)");
            g.fillStyle = gr; g.beginPath(); g.ellipse(f.x, FLOOR + 1, w, 3, 0, 0, Math.PI * 2); g.fill();
        }
        const r = f.render || {};
        if (r.rot != null) pose.rot = r.rot;
        if (r.sink) {
            // 奈落へ落ちる: 床の下を切り取って描く
            g.save();
            g.beginPath(); g.rect(0, 0, W, FLOOR + 6); g.clip();
            drawFighterAt(f, pose, f.x, -r.sink, { scale: r.scale ?? 1, flash: f.flash > 0 ? 0.8 : 0 });
            g.restore();
            return;
        }
        drawTrail(f, sc.t);
        const cloakA = f.cloakT > 0 ? (f.cloakT < 0.4 && Math.floor(sc.t * 16) % 2 ? 0.5 : 0.18) : 1;
        const res = drawFighterAt(f, pose, f.x, f.y, { scale: r.scale ?? 1, flash: f.flash > 0 ? 0.8 : 0, tint: r.tint || null, alpha: (r.alpha ?? 1) * cloakA });
        recordTrail(f, res, pose, r.scale ?? 1, sc.t);
        if (f.state === "hit" && f.charmed) {
            for (let i = 0; i < 3; i++) {
                const a = sc.t * 3 + (i * Math.PI * 2) / 3;
                const X = f.x + Math.cos(a) * 10, Y = FLOOR - 72 * f.sc + Math.sin(a) * 3;
                g.fillStyle = "#ff6898";
                g.beginPath(); g.moveTo(X, Y + 2); g.bezierCurveTo(X - 3.4, Y - 0.4, X - 1.6, Y - 3.2, X, Y - 1.2); g.bezierCurveTo(X + 1.6, Y - 3.2, X + 3.4, Y - 0.4, X, Y + 2); g.fill();
            }
        }
        if (f.state === "dizzy") {
            // 頭の上を回る星
            for (let i = 0; i < 3; i++) {
                const a = sc.t * 4 + (i * Math.PI * 2) / 3;
                const X = f.x + Math.cos(a) * 9, Y = FLOOR - 70 * f.sc + Math.sin(a) * 2.5;
                g.fillStyle = "#ffe85a";
                g.beginPath();
                for (let k = 0; k < 10; k++) { const rr = k % 2 ? 0.9 : 2.2; const b2 = (k / 10) * Math.PI * 2 + sc.t * 3; k ? g.lineTo(X + Math.cos(b2) * rr, Y + Math.sin(b2) * rr) : g.moveTo(X + Math.cos(b2) * rr, Y + Math.sin(b2) * rr); }
                g.closePath(); g.fill();
            }
        }
    }

    // 武器(または拳・足)の軌跡。攻撃が当たる時間のあいだ先端の位置を記録し、光の帯で描く
    const TRAIL_COL = { fool: "#fff0b0", magician: "#a8f8ff", strength: "#ffd860", death: "#d0a0ff", tower: "#ffb050", priestess: "#b8d8ff", empress: "#c8ffa8", emperor: "#ffd070", chariot: "#fff4b0", devil: "#ff7848", moon: "#d8e0ff", hierophant: "#fff0c0", lovers: "#ffb8d8", hermit: "#fff8c8", wheel: "#ffe080", justice: "#e8f0ff", hanged: "#ffe8a0", temperance: "#a8e8ff", star: "#d0f0ff", sun: "#ffe060", judgement: "#f0f4ff", world: "#e0b8ff" };
    function recordTrail(f, res, pose, scale, t) {
        f.trail = (f.trail || []).filter((q) => t - q.t < 0.13);
        const m = f.move;
        if (f.state !== "move" || !m || !m.hit || !res || pose.rot) return;
        if (f.mt < m.hit.t0 - 0.05 || f.mt > m.hit.t1 + 0.04) return;
        const J = res.J;
        const kick = /kick|round|sweep|leapFall|jkick/.test(f.moveKey);
        const wl = f.ch.weaponLen || 0;
        let tip, base;
        if (kick) { tip = J.fFoot; base = J.fKnee; }
        else if (wl > 8 && !pose.noW) { tip = along(J.fHand, J.weaponA - 90, wl); base = along(J.fHand, J.weaponA - 90, wl * 0.45); }
        else { tip = J.fHand; base = J.fElbow; }
        const k = Z * scale;
        const toW = (q) => [f.x + f.face * q[0] * k, FLOOR - f.y + (q[1] + res.dy) * k];
        f.trail.push({ a: toW(tip), b: toW(base), t });
    }
    function drawTrail(f, t) {
        const tr = (f.trail || []).filter((q) => t - q.t < 0.13);
        if (tr.length < 2) return;
        g.save();
        g.globalCompositeOperation = "lighter";
        const col = TRAIL_COL[f.id] || "#ffffff";
        for (let i = 1; i < tr.length; i++) {
            const A = tr[i - 1], B = tr[i];
            const k = 1 - (t - B.t) / 0.13;
            g.fillStyle = hexA(col, 0.55 * k);
            g.beginPath(); g.moveTo(A.a[0], A.a[1]); g.lineTo(B.a[0], B.a[1]); g.lineTo(B.b[0], B.b[1]); g.lineTo(A.b[0], A.b[1]); g.closePath(); g.fill();
            g.strokeStyle = hexA("#ffffff", 0.8 * k); g.lineWidth = 0.9;
            g.beginPath(); g.moveTo(A.a[0], A.a[1]); g.lineTo(B.a[0], B.a[1]); g.stroke();
        }
        g.restore();
    }

    // 光の玉(中心が白く、外が色)
    function orb(x, y, r, col, core = "#ffffff") {
        g.save();
        g.globalCompositeOperation = "lighter";
        const gr = g.createRadialGradient(x, y, 0, x, y, r * 2.2);
        gr.addColorStop(0, hexA(core, 0.95)); gr.addColorStop(0.3, hexA(col, 0.8)); gr.addColorStop(1, hexA(col, 0));
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 2.2, 0, Math.PI * 2); g.fill();
        g.restore();
    }
    // ライオン(突進・とどめで共通)
    function drawLion(x, y, face, k, t, run = true) {
        const f = run ? Math.sin(t * 22) : 0;
        g.save(); g.translate(x, y); g.scale(face * k, k);
        const leg = (lx, ph, col) => { g.save(); g.translate(lx, -9); g.rotate(ph * 0.5); g.fillStyle = col; g.beginPath(); g.ellipse(0, 4.5, 2.3, 5.2, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = "#6a3a14"; g.beginPath(); g.ellipse(0.8, 9.2, 2.6, 1.3, 0, 0, Math.PI * 2); g.fill(); g.restore(); };
        leg(-12, -f, "#b87a30"); leg(6, f, "#b87a30");
        // しっぽ
        g.strokeStyle = "#c8862e"; g.lineWidth = 1.6; g.lineCap = "round";
        g.beginPath(); g.moveTo(-17, -16); g.quadraticCurveTo(-26, -20 - f * 3, -25, -11); g.stroke();
        g.fillStyle = "#7a3e14"; g.beginPath(); g.arc(-25, -11, 2, 0, Math.PI * 2); g.fill();
        // 胴
        const bg3 = g.createLinearGradient(0, -24, 0, -8);
        bg3.addColorStop(0, "#f2c060"); bg3.addColorStop(1, "#c08032");
        g.fillStyle = bg3; g.beginPath(); g.ellipse(-4, -15, 16, 7.5, 0, 0, Math.PI * 2); g.fill();
        leg(-8, f, "#d89a44"); leg(10, -f, "#d89a44");
        // たてがみ
        g.fillStyle = "#a8481c";
        g.beginPath();
        for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const r = i % 2 ? 9 : 12; g.lineTo(13 + Math.cos(a) * r, -21 + Math.sin(a) * r); }
        g.closePath(); g.fill();
        g.fillStyle = "#c8601e"; g.beginPath(); g.arc(13, -21, 8.6, 0, Math.PI * 2); g.fill();
        // 顔
        g.fillStyle = "#f2c264"; g.beginPath(); g.ellipse(16, -20, 6, 6.4, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#f8dca0"; g.beginPath(); g.ellipse(20, -17, 3.6, 2.8, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#3a1808"; g.beginPath(); g.ellipse(22.6, -18.4, 1.3, 1, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#1a0c06"; g.beginPath(); g.ellipse(18, -22.4, 1.1, 1.4, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#ffffff"; g.beginPath(); g.arc(17.7, -22.9, 0.4, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "#5a2a0c"; g.lineWidth = 0.6; g.beginPath(); g.moveTo(16.4, -24.6); g.lineTo(19.4, -24); g.stroke();
        g.fillStyle = "#c06a1e"; g.beginPath(); g.arc(12, -26.4, 2, 0, Math.PI * 2); g.fill();
        // 口(ほえる)
        g.fillStyle = "#6a1418"; g.beginPath(); g.moveTo(19, -15.4); g.lineTo(24, -15.6); g.lineTo(21.4, -12.6); g.fill();
        g.restore();
    }
    // 狼・犬(月のとどめ)
    function drawCanine(x, y, face, k, t, col, dark, run = true) {
        const f = run ? Math.sin(t * 24) : 0;
        g.save(); g.translate(x, y); g.scale(face * k, k);
        const leg = (lx, ph, c) => { g.save(); g.translate(lx, -7); g.rotate(ph * 0.55); g.fillStyle = c; g.beginPath(); g.ellipse(0, 3.6, 1.6, 4.2, 0, 0, Math.PI * 2); g.fill(); g.restore(); };
        leg(-8, -f, dark); leg(5, f, dark);
        g.strokeStyle = col; g.lineWidth = 2.2; g.lineCap = "round";
        g.beginPath(); g.moveTo(-11, -12); g.quadraticCurveTo(-18, -16 - f * 2, -19, -9); g.stroke();
        g.fillStyle = col; g.beginPath(); g.ellipse(-2, -11, 11, 5, 0, 0, Math.PI * 2); g.fill();
        leg(-5, f, col); leg(8, -f, col);
        g.beginPath(); g.ellipse(10, -15, 4.6, 4, -0.3, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.moveTo(12, -16); g.lineTo(19, -14); g.lineTo(18.4, -11.6); g.lineTo(12, -12); g.fill();
        g.beginPath(); g.moveTo(7.4, -18); g.lineTo(8.6, -23.4); g.lineTo(11, -18.6); g.fill();
        g.fillStyle = "#1a0e10"; g.beginPath(); g.arc(12, -16.4, 0.7, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(19, -13.6, 0.7, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#fbfaf4"; g.beginPath(); g.moveTo(14, -12.2); g.lineTo(15, -10.8); g.lineTo(16, -12.2); g.fill();
        g.strokeStyle = "rgba(20,10,10,0.6)"; g.lineWidth = 0.4; g.beginPath(); g.ellipse(-2, -11, 11, 5, 0, 0, Math.PI * 2); g.stroke();
        g.restore();
    }
    // スフィンクス(戦車): 黒と白
    function drawSphinx(x, y, face, k, t, light) {
        const f = Math.sin(t * 20);
        const col = light ? "#f4f0e8" : "#2a2630", dark = light ? "#c8c0b8" : "#141018", line2 = light ? "#8a8070" : "#5a5060";
        g.save(); g.translate(x, y); g.scale(face * k, k);
        const leg = (lx, ph, c) => { g.save(); g.translate(lx, -8); g.rotate(ph * 0.5); g.fillStyle = c; g.beginPath(); g.ellipse(0, 4, 2, 4.6, 0, 0, Math.PI * 2); g.fill(); g.restore(); };
        leg(-10, -f, dark); leg(6, f, dark);
        g.fillStyle = col; g.beginPath(); g.ellipse(-3, -13, 13, 6, 0, 0, Math.PI * 2); g.fill();
        leg(-6, f, col); leg(9, -f, col);
        // 人の顔と頭巾(ネメス)
        g.fillStyle = "#f2cc4a"; g.beginPath(); g.moveTo(6, -24); g.lineTo(17, -24); g.lineTo(18, -12); g.lineTo(5, -12); g.closePath(); g.fill();
        g.strokeStyle = light ? "#3a5a98" : "#c83a30"; g.lineWidth = 0.8; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(5.6 + i * 0.4, -21 + i * 2.6); g.lineTo(17.4 - i * 0.1, -21 + i * 2.6); g.stroke(); }
        g.fillStyle = light ? "#f4dcc0" : "#8a6a58"; g.beginPath(); g.ellipse(13, -18, 3.6, 4.4, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#1a0e0a"; g.beginPath(); g.arc(14.6, -19, 0.6, 0, Math.PI * 2); g.fill();
        g.strokeStyle = line2; g.lineWidth = 0.4; g.beginPath(); g.ellipse(-3, -13, 13, 6, 0, 0, Math.PI * 2); g.stroke();
        g.restore();
    }
    // 戦車(とどめ): 二頭のスフィンクスが引く
    function drawChariotCart(x, face, t) {
        drawSphinx(x + face * 34, FLOOR, face, 1.15, t, false);
        drawSphinx(x + face * 26, FLOOR + 1, face, 1.2, t + 0.3, true);
        g.save(); g.translate(x, FLOOR); g.scale(face, 1);
        g.strokeStyle = "#5a3a20"; g.lineWidth = 1; g.beginPath(); g.moveTo(10, -14); g.lineTo(24, -12); g.stroke();
        const gr = g.createLinearGradient(-16, -34, 12, 0); gr.addColorStop(0, "#d8dce8"); gr.addColorStop(1, "#7a8090");
        g.fillStyle = gr; g.fillRect(-16, -30, 26, 20);
        g.fillStyle = "#1a2a5a"; g.fillRect(-18, -44, 30, 4);
        g.fillStyle = "#fff4a8"; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-15 + i * 6, -42, 0.8, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = "#8a8070"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-16, -40); g.lineTo(-16, -30); g.moveTo(10, -40); g.lineTo(10, -30); g.stroke();
        // 車輪
        g.save(); g.translate(-3, -9); g.rotate(-t * 18);
        g.strokeStyle = "#3a2a1a"; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 8.5, 0, Math.PI * 2); g.stroke();
        g.lineWidth = 0.8; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 8.5, Math.sin(a) * 8.5); g.stroke(); }
        g.fillStyle = "#f2cc4a"; g.beginPath(); g.arc(0, 0, 1.6, 0, Math.PI * 2); g.fill();
        g.restore();
        g.restore();
    }
    // 天から降る正義の剣
    function drawJudgeSword(x, y) {
        g.save(); g.translate(x, y);
        const gr = g.createLinearGradient(-3, 0, 3, 0); gr.addColorStop(0, "#9aa4b8"); gr.addColorStop(0.5, "#ffffff"); gr.addColorStop(1, "#8a94a8");
        g.fillStyle = gr; g.beginPath(); g.moveTo(-2.6, 0); g.lineTo(2.6, 0); g.lineTo(2.6, 34); g.lineTo(0, 40); g.lineTo(-2.6, 34); g.closePath(); g.fill();
        g.strokeStyle = "#2a2430"; g.lineWidth = 0.5; g.stroke();
        g.fillStyle = "#f2cc4a"; g.fillRect(-8, -2, 16, 2.6); g.fillRect(-1.4, -10, 2.8, 8);
        g.beginPath(); g.arc(0, -11, 2, 0, Math.PI * 2); g.fill();
        g.restore();
    }
    function drawProj(sc, p) {
        const X = p.x, Y = FLOOR - p.y;
        const t = p.t;
        switch (p.type) {
            case "bundle":
                g.save(); g.translate(X, Y); g.rotate(t * 10);
                g.fillStyle = "#c89858"; g.beginPath(); g.moveTo(-5, -3); g.quadraticCurveTo(0, -7, 5, -3); g.lineTo(5, 4); g.quadraticCurveTo(0, 6, -5, 4); g.closePath(); g.fill();
                g.strokeStyle = "#5a3a1a"; g.lineWidth = 0.6; g.stroke();
                g.fillStyle = "#e8b878"; g.fillRect(-4, -3, 8, 1.4);
                g.fillStyle = "#d83c3c"; g.beginPath(); g.arc(0, -5.4, 1.8, 0, Math.PI * 2); g.fill();
                g.restore(); break;
            case "dog": {
                const f = Math.sin(t * 26);
                g.save(); g.translate(X, Y); g.scale(p.face, 1);
                g.fillStyle = "#fbfaf4";
                [[-6, f], [-2, -f], [3, f], [6, -f]].forEach(([lx, ph]) => { g.save(); g.translate(lx, -6); g.rotate(ph * 0.5); g.fillRect(-1, 0, 2, 6); g.restore(); });
                g.beginPath(); g.ellipse(0, -9, 9, 4.5, 0, 0, Math.PI * 2); g.fill();
                g.beginPath(); g.ellipse(8, -13, 4.2, 3.8, 0, 0, Math.PI * 2); g.fill();
                g.beginPath(); g.ellipse(11.4, -12, 2.6, 1.8, 0, 0, Math.PI * 2); g.fill();
                g.fillStyle = "#e8e0d0"; g.beginPath(); g.ellipse(6, -16, 1.6, 2.6, -0.4, 0, Math.PI * 2); g.fill();
                g.fillStyle = "#201818"; g.beginPath(); g.arc(9, -14, 0.8, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(13.6, -12.4, 0.8, 0, Math.PI * 2); g.fill();
                g.strokeStyle = "#fbfaf4"; g.lineWidth = 1.6; g.lineCap = "round"; g.beginPath(); g.moveTo(-8, -10); g.lineTo(-11, -14 + f * 2); g.stroke();
                g.restore();
                break;
            }
            case "fire":
                for (let i = 5; i >= 0; i--) orb(X - p.face * i * 3.5, Y + Math.sin(t * 30 + i) * 0.8, 4.5 - i * 0.6, i ? "#ff6020" : "#ffb040", i ? "#ffa040" : "#ffffe0");
                break;
            case "water": {
                orb(X, Y, 8, "#3a8af8", "#c8f0ff");
                g.save(); g.globalAlpha = 0.85;
                const gr = g.createRadialGradient(X - 3, Y - 3, 1, X, Y, 11);
                gr.addColorStop(0, "#e8fbff"); gr.addColorStop(0.4, "#68c0f8"); gr.addColorStop(1, "#1a50c0");
                g.fillStyle = gr; g.beginPath(); g.ellipse(X, Y, 10.5 + Math.sin(t * 18), 10.5 - Math.sin(t * 18), 0, 0, Math.PI * 2); g.fill();
                g.restore();
                g.fillStyle = "#ffffff"; g.beginPath(); g.ellipse(X - 4, Y - 4.5, 2.4, 1.4, -0.6, 0, Math.PI * 2); g.fill();
                break;
            }
            case "wind":
                g.save(); g.globalCompositeOperation = "lighter";
                for (let i = 0; i < 3; i++) { g.strokeStyle = `rgba(220,255,250,${0.8 - i * 0.22})`; g.lineWidth = 2 - i * 0.5; g.beginPath(); g.arc(X - p.face * i * 5, Y, 8 - i * 2, t * 16 + i, t * 16 + i + 4.2); g.stroke(); }
                g.restore();
                break;
            case "earth": {
                g.save(); g.translate(X, Y - 7); g.rotate(t * 12 * p.face);
                const gr = g.createLinearGradient(-7, -7, 7, 7); gr.addColorStop(0, "#c09060"); gr.addColorStop(1, "#5a3a20");
                g.fillStyle = gr; g.beginPath(); g.moveTo(-7, -3); g.lineTo(-3, -7.5); g.lineTo(5, -6); g.lineTo(7.5, 2); g.lineTo(2, 7.5); g.lineTo(-6, 5); g.closePath(); g.fill();
                g.strokeStyle = "#3a2410"; g.lineWidth = 0.6; g.stroke();
                g.fillStyle = "#58c048"; g.fillRect(-3, -8, 6, 1.6);
                g.restore();
                break;
            }
            case "pentacle": {
                const on = t >= p.delay;
                g.save(); g.translate(X, FLOOR - 1); g.scale(1, 0.25);
                g.globalCompositeOperation = "lighter";
                g.strokeStyle = `rgba(255,220,90,${on ? 0.9 : 0.5 + 0.4 * Math.sin(t * 20)})`; g.lineWidth = 2.4;
                g.beginPath(); g.arc(0, 0, 17, 0, Math.PI * 2); g.stroke();
                g.rotate(t * 2);
                g.beginPath();
                for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; i ? g.lineTo(Math.cos(a) * 15, Math.sin(a) * 15) : g.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); }
                g.closePath(); g.stroke();
                g.restore();
                if (on && t < p.delay + 0.4) {
                    const k = (t - p.delay) / 0.4;
                    const h = 90 * Math.min(1, k * 3);
                    g.save(); g.globalCompositeOperation = "lighter";
                    const gr = g.createLinearGradient(X - 12, 0, X + 12, 0);
                    gr.addColorStop(0, "rgba(255,210,80,0)"); gr.addColorStop(0.5, `rgba(255,240,170,${1 - k * 0.7})`); gr.addColorStop(1, "rgba(255,210,80,0)");
                    g.fillStyle = gr; g.fillRect(X - 12, FLOOR - h, 24, h);
                    g.restore();
                }
                break;
            }
            case "lion":
                drawLion(X, Y, p.face, 1, t);
                break;
            case "scythe": {
                g.save(); g.translate(X, Y); g.rotate(t * 18 * p.face);
                g.globalCompositeOperation = "lighter";
                g.strokeStyle = "rgba(200,140,255,0.5)"; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.stroke();
                g.globalCompositeOperation = "source-over";
                g.strokeStyle = "#3a2a24"; g.lineWidth = 2; g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.stroke();
                const bl = g.createLinearGradient(0, 0, 0, 16); bl.addColorStop(0, "#ffffff"); bl.addColorStop(1, "#9aa4b8");
                g.fillStyle = bl; g.beginPath(); g.moveTo(12, 0); g.quadraticCurveTo(15, 15, -3, 17); g.quadraticCurveTo(8, 10, 9, 0); g.fill();
                g.restore();
                break;
            }
            case "soulhand": {
                const ox = p.owner.x + p.owner.face * 12;
                g.save(); g.globalCompositeOperation = "lighter";
                for (let i = 0; i < 3; i++) {
                    g.strokeStyle = `rgba(180,90,255,${0.5 - i * 0.12})`; g.lineWidth = 5 - i * 1.4;
                    g.beginPath(); g.moveTo(ox, Y); g.quadraticCurveTo((ox + X) / 2, Y + Math.sin(t * 25 + i) * 4, X, Y); g.stroke();
                }
                orb(X, Y, 5, "#b060ff", "#f0d8ff");
                g.restore();
                g.fillStyle = "#f0ece0";
                g.beginPath(); g.ellipse(X, Y, 3, 3.8, 0, 0, Math.PI * 2); g.fill();
                for (let i = -1; i <= 1; i++) { g.fillRect(X + p.face * 2, Y + i * 2.2 - 0.5, 4.5 * p.face, 1); }
                break;
            }
            case "lightning": {
                if (t < p.delay) {
                    const k = t / p.delay;
                    g.save(); g.translate(X, FLOOR - 1); g.scale(1, 0.25);
                    g.strokeStyle = `rgba(255,240,120,${0.4 + 0.5 * Math.sin(t * 30)})`; g.lineWidth = 2.4;
                    g.beginPath(); g.arc(0, 0, 14 * (1.4 - k * 0.4), 0, Math.PI * 2); g.stroke();
                    g.restore();
                } else if (t < p.delay + 0.35) {
                    g.save(); g.globalCompositeOperation = "lighter";
                    const pts = [[X + rand(-4, 4), 0]];
                    for (let y = 18; y <= FLOOR; y += 18) pts.push([X + rand(-8, 8), y]);
                    [[10, "rgba(140,170,255,0.25)"], [5, "rgba(200,220,255,0.6)"], [2, "#ffffff"]].forEach(([w, c]) => {
                        g.strokeStyle = c; g.lineWidth = w; g.lineJoin = "round";
                        g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke();
                    });
                    orb(X, FLOOR - 2, 12, "#a8c0ff");
                    g.restore();
                }
                break;
            }
            case "rock": {
                g.save(); g.translate(X, Y); g.rotate(t * 6 * p.face);
                const gr = g.createLinearGradient(-12, -10, 12, 10); gr.addColorStop(0, "#b0a8b4"); gr.addColorStop(1, "#4a4450");
                g.fillStyle = gr; g.beginPath(); g.moveTo(-12, -4); g.lineTo(-6, -10); g.lineTo(6, -10); g.lineTo(12, -2); g.lineTo(9, 9); g.lineTo(-8, 10); g.closePath(); g.fill();
                g.strokeStyle = "#2a2430"; g.lineWidth = 0.8; g.stroke();
                g.strokeStyle = "#ffa838"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-2, -6); g.lineTo(1, 0); g.lineTo(-1, 6); g.stroke();
                g.restore();
                break;
            }
            case "shock": {
                g.save();
                for (let i = 0; i < 4; i++) {
                    const h = 16 - i * 3.5 + Math.sin(t * 30 + i) * 2;
                    const gx = X - p.face * i * 7;
                    const gr = g.createLinearGradient(0, FLOOR - h, 0, FLOOR);
                    gr.addColorStop(0, "#ffd070"); gr.addColorStop(1, "#7a5030");
                    g.fillStyle = gr;
                    g.beginPath(); g.moveTo(gx - 6, FLOOR); g.lineTo(gx - 1, FLOOR - h); g.lineTo(gx + 2, FLOOR - h * 0.7); g.lineTo(gx + 6, FLOOR); g.fill();
                }
                g.restore();
                orb(X, FLOOR - 4, 7, "#ff9030");
                break;
            }
            case "moonorb": {
                orb(X, Y, 9, "#5a8af8", "#e8f4ff");
                g.save(); g.globalAlpha = 0.85;
                const gr = g.createRadialGradient(X - 3, Y - 3, 1, X, Y, 11);
                gr.addColorStop(0, "#f0faff"); gr.addColorStop(0.5, "#7ab0f8"); gr.addColorStop(1, "#2a4ab0");
                g.fillStyle = gr; g.beginPath(); g.arc(X, Y, 10 + Math.sin(t * 6) * 0.6, 0, Math.PI * 2); g.fill();
                g.restore();
                g.fillStyle = "#fff8d8"; g.beginPath(); g.arc(X, Y, 5, 0, Math.PI * 2); g.fill();
                g.fillStyle = "#5a8af8"; g.beginPath(); g.arc(X + 2.2, Y - 1, 4.4, 0, Math.PI * 2); g.fill();
                break;
            }
            case "scroll": case "chain": {
                const o = p.owner;
                const ox = o.x + o.face * 12 * o.sc, oy = FLOOR - 40 * o.sc;
                const len = Math.hypot(X - ox, Y - oy);
                if (p.type === "scroll") {
                    g.save(); g.translate(ox, oy); g.rotate(Math.atan2(Y - oy, X - ox));
                    g.fillStyle = "#f2e8c8"; g.fillRect(0, -2.2, len, 4.4);
                    g.strokeStyle = "#8a6a40"; g.lineWidth = 0.4; g.strokeRect(0, -2.2, len, 4.4);
                    g.fillStyle = "#5a3a20"; for (let i = 4; i < len - 4; i += 4) g.fillRect(i, -0.8, 2.2, 0.5);
                    g.fillStyle = "#f2cc4a"; g.fillRect(len - 1.5, -3.4, 3, 6.8);
                    g.restore();
                    orb(X, Y, 3, "#a8c8ff");
                } else {
                    // 鎖の輪と矢じり
                    g.save(); g.translate(ox, oy); g.rotate(Math.atan2(Y - oy, X - ox));
                    g.strokeStyle = "#9a9aa8"; g.lineWidth = 0.9;
                    for (let i = 0; i < len - 4; i += 3.2) { g.beginPath(); g.ellipse(i + 1.6, 0, 1.8, i % 6.4 < 3.2 ? 1.2 : 0.5, 0, 0, Math.PI * 2); g.stroke(); }
                    g.fillStyle = "#d8dce8"; g.beginPath(); g.moveTo(len + 6, 0); g.lineTo(len - 1, -3.2); g.lineTo(len + 1, 0); g.lineTo(len - 1, 3.2); g.closePath(); g.fill();
                    g.strokeStyle = "#3a3440"; g.lineWidth = 0.4; g.stroke();
                    g.restore();
                }
                break;
            }
            case "petal": {
                g.save(); g.translate(X, Y); g.rotate(t * 8);
                for (let i = 0; i < 6; i++) {
                    const a = (i / 6) * Math.PI * 2;
                    g.fillStyle = i % 2 ? "#f878a0" : "#fbf4f0";
                    g.beginPath(); g.ellipse(Math.cos(a) * 3.6, Math.sin(a) * 3.6, 2.6, 1.3, a, 0, Math.PI * 2); g.fill();
                }
                g.strokeStyle = "#d8a030"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-5, 4); g.lineTo(5, -4); g.stroke();
                g.fillStyle = "#f2cc4a"; g.beginPath(); g.arc(0, 0, 1.4, 0, Math.PI * 2); g.fill();
                g.restore();
                break;
            }
            case "thorns": {
                if (t < p.delay) {
                    g.save(); g.translate(X, FLOOR - 1); g.scale(1, 0.25);
                    g.strokeStyle = `rgba(80,200,90,${0.4 + 0.4 * Math.sin(t * 24)})`; g.lineWidth = 2.4;
                    g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.stroke();
                    g.restore();
                } else {
                    const k = Math.min(1, (t - p.delay) / 0.18) * (t > p.delay + 0.7 ? Math.max(0, 1 - (t - p.delay - 0.7) / 0.3) : 1);
                    for (let i = 0; i < 5; i++) {
                        const bx = X - 10 + i * 5, h = (30 + (i % 2) * 16) * k;
                        g.strokeStyle = "#2a6a2a"; g.lineWidth = 2.2; g.lineCap = "round";
                        g.beginPath(); g.moveTo(bx, FLOOR); g.bezierCurveTo(bx - 6, FLOOR - h * 0.4, bx + 6, FLOOR - h * 0.7, bx + (i - 2) * 2, FLOOR - h); g.stroke();
                        g.strokeStyle = "#58a848"; g.lineWidth = 0.9; g.stroke();
                        g.fillStyle = "#1a4a1a";
                        for (let q = 1; q < 4; q++) { const yy = FLOOR - (h * q) / 4; g.beginPath(); g.moveTo(bx, yy); g.lineTo(bx + (q % 2 ? 3 : -3), yy - 1.5); g.lineTo(bx, yy - 2); g.fill(); }
                        if (k >= 1 && i % 2 === 0) { g.fillStyle = "#e84060"; g.beginPath(); g.arc(bx + (i - 2) * 2, FLOOR - h, 1.6, 0, Math.PI * 2); g.fill(); }
                    }
                }
                break;
            }
            case "ankh": {
                orb(X, Y, 6, "#ffc840");
                g.save(); g.translate(X, Y); g.rotate(-p.face * 0.3);
                g.strokeStyle = "#5a3a10"; g.lineWidth = 2.6; g.lineCap = "round";
                g.beginPath(); g.ellipse(0, -3.6, 2, 2.6, 0, 0, Math.PI * 2); g.moveTo(0, -1); g.lineTo(0, 6); g.moveTo(-3.6, 0.4); g.lineTo(3.6, 0.4); g.stroke();
                g.strokeStyle = "#ffe070"; g.lineWidth = 1.3; g.stroke();
                g.restore();
                break;
            }
            case "sphinx":
                drawSphinx(X - p.face * 14, Y, p.face, 0.95, t + 0.4, false);
                drawSphinx(X, Y + 1, p.face, 1, t, true);
                break;
            case "hellfire":
                for (let i = 5; i >= 0; i--) orb(X - p.face * i * 3.6, Y + Math.sin(t * 26 + i) * 1.2, 5 - i * 0.6, i ? "#a030f0" : "#60ff90", i ? "#e080ff" : "#f0fff0");
                break;
            case "clone": {
                const o = p.owner;
                drawFighterAt(o, { ...POSES.jab, sw: 0.6, tm: t }, X, 0, { face: p.face, alpha: 0.5, tint: [150, 170, 255, 0.55] });
                g.save(); g.globalCompositeOperation = "lighter";
                for (let i = 1; i < 4; i++) { g.globalAlpha = 0.18 / i; g.fillStyle = "#a8b8ff"; g.fillRect(X - p.face * i * 9 - 6, FLOOR - 60 * o.sc, 12, 60 * o.sc); }
                g.restore();
                break;
            }
            case "dew": {
                if (t < p.delay) {
                    g.save(); g.translate(X, FLOOR - 1); g.scale(1, 0.25);
                    g.strokeStyle = `rgba(255,220,120,${0.3 + 0.4 * Math.sin(t * 22)})`; g.lineWidth = 2.2;
                    g.beginPath(); g.arc(0, 0, 16, 0, Math.PI * 2); g.stroke();
                    g.restore();
                } else if (t < p.delay + 0.5) {
                    const k = (t - p.delay) / 0.5;
                    g.save(); g.globalCompositeOperation = "lighter";
                    const gr = g.createLinearGradient(X - 16, 0, X + 16, 0);
                    gr.addColorStop(0, "rgba(255,230,140,0)"); gr.addColorStop(0.5, `rgba(255,240,180,${0.35 * (1 - k)})`); gr.addColorStop(1, "rgba(255,230,140,0)");
                    g.fillStyle = gr; g.fillRect(X - 16, 0, 32, FLOOR);
                    for (let i = 0; i < 12; i++) {
                        const yy = ((i * 37 + (t - p.delay) * 520) % (FLOOR + 10)), xx = X - 13 + ((i * 7) % 26);
                        g.fillStyle = "rgba(255,220,110,0.9)";
                        g.beginPath(); g.moveTo(xx, yy - 3); g.quadraticCurveTo(xx + 1.6, yy, xx, yy + 1.4); g.quadraticCurveTo(xx - 1.6, yy, xx, yy - 3); g.fill();
                    }
                    g.restore();
                }
                break;
            }
            case "keys": {
                orb(X, Y, 6, "#ffd860");
                g.save(); g.translate(X, Y); g.rotate(t * 12 * p.face);
                [0, Math.PI / 2].forEach((r, i) => {
                    g.save(); g.rotate(r + Math.PI / 4);
                    g.strokeStyle = "#3a2410"; g.lineWidth = 2.4; g.lineCap = "round";
                    g.beginPath(); g.moveTo(-7, 0); g.lineTo(5, 0); g.moveTo(3, 0); g.lineTo(3, 2.4); g.moveTo(5, 0); g.lineTo(5, 2.4); g.stroke();
                    g.strokeStyle = i ? "#f2cc4a" : "#d8dce8"; g.lineWidth = 1.2; g.stroke();
                    g.beginPath(); g.arc(-7.5, 0, 2.2, 0, Math.PI * 2); g.strokeStyle = "#3a2410"; g.lineWidth = 2; g.stroke(); g.strokeStyle = i ? "#f2cc4a" : "#d8dce8"; g.lineWidth = 1; g.stroke();
                    g.restore();
                });
                g.restore();
                break;
            }
            case "holy": {
                if (t < p.delay) {
                    g.save(); g.translate(X, FLOOR - 1); g.scale(1, 0.25);
                    g.strokeStyle = `rgba(255,240,200,${0.5 + 0.4 * Math.sin(t * 30)})`; g.lineWidth = 2;
                    g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.stroke();
                    g.restore();
                } else if (t < p.delay + 0.45) {
                    const k = (t - p.delay) / 0.45;
                    g.save(); g.globalCompositeOperation = "lighter";
                    const gr = g.createLinearGradient(X - 16, 0, X + 16, 0);
                    gr.addColorStop(0, "rgba(255,240,200,0)"); gr.addColorStop(0.5, `rgba(255,250,230,${1 - k * 0.6})`); gr.addColorStop(1, "rgba(255,240,200,0)");
                    const h = 95 * Math.min(1, k * 4);
                    g.fillStyle = gr; g.fillRect(X - 16, FLOOR - h, 32, h);
                    g.strokeStyle = `rgba(255,220,120,${1 - k})`; g.lineWidth = 2;
                    const cy = FLOOR - h + 10;
                    g.beginPath(); g.moveTo(X, cy - 6); g.lineTo(X, cy + 14); for (let i = 0; i < 3; i++) { const w = 3 + i * 2; g.moveTo(X - w, cy - 3 + i * 5); g.lineTo(X + w, cy - 3 + i * 5); } g.stroke();
                    g.restore();
                }
                break;
            }
            case "arrow": {
                g.save(); g.translate(X, Y); g.scale(p.face, 1);
                g.globalCompositeOperation = "lighter"; g.strokeStyle = "rgba(255,150,200,0.5)"; g.lineWidth = 2; g.beginPath(); g.moveTo(-22, 0); g.lineTo(-6, 0); g.stroke(); g.globalCompositeOperation = "source-over";
                g.strokeStyle = "#8a5a30"; g.lineWidth = 1; g.beginPath(); g.moveTo(-10, 0); g.lineTo(6, 0); g.stroke();
                g.fillStyle = "#ff6898"; g.beginPath(); g.moveTo(10, 0); g.bezierCurveTo(7, -3.6, 4, -2, 5.2, 0); g.bezierCurveTo(4, 2, 7, 3.6, 10, 0); g.fill();
                g.fillStyle = "#fbf4f0"; g.beginPath(); g.moveTo(-10, 0); g.lineTo(-13, -2.4); g.lineTo(-8, 0); g.lineTo(-13, 2.4); g.fill();
                g.restore();
                break;
            }
            case "apple": {
                g.save(); g.translate(X, Y); g.rotate(t * 5);
                const gr = g.createRadialGradient(-1.6, -1.6, 0.5, 0, 0, 5.6); gr.addColorStop(0, "#ff9090"); gr.addColorStop(1, "#c81828");
                g.fillStyle = gr; g.beginPath(); g.arc(-1.4, 0, 4, 0, Math.PI * 2); g.arc(1.4, 0, 4, 0, Math.PI * 2); g.fill();
                g.strokeStyle = "#5a3a20"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, -3.6); g.lineTo(0.6, -6); g.stroke();
                g.fillStyle = "#58a848"; g.beginPath(); g.ellipse(2, -5.2, 1.8, 0.8, -0.4, 0, Math.PI * 2); g.fill();
                g.restore();
                break;
            }
            case "lantern": {
                orb(X, Y, 8, "#ffe890", "#ffffff");
                g.save(); g.strokeStyle = "#fffbe0"; g.lineWidth = 0.7; g.translate(X, Y); g.rotate(t * 2);
                g.beginPath();
                for (let i = 0; i < 2; i++) { g.moveTo(Math.cos(i * Math.PI + Math.PI / 2) * 4, Math.sin(i * Math.PI + Math.PI / 2) * 4); for (let k = 1; k <= 3; k++) { const a = i * Math.PI + Math.PI / 2 + (k * 2 * Math.PI) / 3; g.lineTo(Math.cos(a) * 4, Math.sin(a) * 4); } }
                g.stroke(); g.restore();
                break;
            }
            case "wheel": {
                const k = p.scale || 1, r = 11 * k;
                g.save(); g.translate(X, FLOOR - r); g.rotate(t * 10 * p.face);
                g.strokeStyle = "#3a2410"; g.lineWidth = 3.2 * k; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
                g.strokeStyle = "#f2cc4a"; g.lineWidth = 2 * k; g.stroke();
                g.strokeStyle = "#c8a050"; g.lineWidth = 1 * k;
                for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
                g.fillStyle = "#f8e8b0"; g.beginPath(); g.arc(0, 0, 3 * k, 0, Math.PI * 2); g.fill();
                g.restore();
                break;
            }
            case "fortune": {
                orb(X, Y, 16, "#ffd040", "#ffffff");
                g.save(); g.translate(X, Y); g.rotate(t * 6);
                g.fillStyle = "#fff8d0"; g.beginPath();
                for (let i = 0; i < 16; i++) { const r = i % 2 ? 4 : 10; const a = (i / 16) * Math.PI * 2; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
                g.closePath(); g.fill(); g.restore();
                break;
            }
            case "scales": {
                const heavy = (p.gap || 0) > 0.3;
                orb(X, Y, heavy ? 10 : 6, heavy ? "#ff6878" : "#ffd860");
                g.save(); g.translate(X, Y);
                g.strokeStyle = "#3a2410"; g.lineWidth = 1.6;
                g.beginPath(); g.moveTo(0, -6); g.lineTo(0, 4); g.moveTo(-6, -4); g.lineTo(6, -4); g.moveTo(-6, -4); g.lineTo(-8, 1); g.lineTo(-4, 1); g.closePath(); g.moveTo(6, -4); g.lineTo(4, 1); g.lineTo(8, 1); g.closePath(); g.stroke();
                g.strokeStyle = "#f2cc4a"; g.lineWidth = 0.8; g.stroke();
                g.restore();
                break;
            }
            case "judgesword": {
                if (t < p.delay) {
                    g.save(); g.translate(X, FLOOR - 1); g.scale(1, 0.25);
                    g.strokeStyle = `rgba(255,90,100,${0.4 + 0.4 * Math.sin(t * 26)})`; g.lineWidth = 2.2;
                    g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.stroke();
                    g.restore();
                    const yy = -40 + (t / p.delay) * 30;
                    g.globalAlpha = 0.5; drawJudgeSword(X, yy); g.globalAlpha = 1;
                } else if (t < p.delay + 0.45) {
                    const k = Math.min(1, (t - p.delay) / 0.08);
                    drawJudgeSword(X, -10 + k * (FLOOR - 50));
                    if (k >= 1) orb(X, FLOOR - 4, 10, "#ffe0a0");
                }
                break;
            }
            case "flow": {
                g.save(); g.globalCompositeOperation = "lighter";
                for (let i = 0; i < 5; i++) {
                    const xx = X - p.face * i * 5, yy = Y + Math.sin(t * 14 - i) * 3;
                    const gr = g.createRadialGradient(xx, yy, 0, xx, yy, 9 - i);
                    gr.addColorStop(0, `rgba(220,245,255,${0.9 - i * 0.15})`); gr.addColorStop(0.6, `rgba(100,190,255,${0.6 - i * 0.1})`); gr.addColorStop(1, "rgba(60,140,255,0)");
                    g.fillStyle = gr; g.beginPath(); g.arc(xx, yy, 9 - i, 0, Math.PI * 2); g.fill();
                }
                g.restore();
                g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 0.8;
                g.beginPath(); g.arc(X, Y, 5, Math.PI * 1.1, Math.PI * 1.7); g.stroke();
                break;
            }
            case "rainbow": {
                g.save(); g.translate(X, Y); g.rotate(-Math.atan2(p.vy, Math.abs(p.vx)) * p.face); g.scale(p.face, 1);
                ["#ff5050", "#ffa040", "#ffe050", "#60d060", "#50a0ff", "#a060e0"].forEach((c, i) => {
                    g.strokeStyle = c; g.lineWidth = 1.6; g.globalAlpha = 0.85;
                    g.beginPath(); g.arc(-10, 4, 12 - i * 1.6, Math.PI * 1.15, Math.PI * 1.95); g.stroke();
                });
                g.restore();
                orb(X, Y, 5, "#fff4c0");
                break;
            }
            case "starfall": {
                g.save(); g.globalCompositeOperation = "lighter";
                const gr = g.createLinearGradient(X, Y, X - p.face * 34, Y - 32);
                gr.addColorStop(0, "rgba(255,245,200,0.8)"); gr.addColorStop(1, "rgba(150,200,255,0)");
                g.strokeStyle = gr; g.lineWidth = 4; g.lineCap = "round";
                g.beginPath(); g.moveTo(X, Y); g.lineTo(X - p.face * 34, Y - 32); g.stroke();
                g.restore();
                orb(X, Y, 7, "#fff0a0");
                g.save(); g.translate(X, Y); g.rotate(t * 8);
                g.fillStyle = "#fffbe8"; g.beginPath();
                for (let i = 0; i < 10; i++) { const r = i % 2 ? 2 : 5.4; const a = (i / 10) * Math.PI * 2; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
                g.closePath(); g.fill(); g.restore();
                break;
            }
            case "twinkle": {
                orb(X, Y, 4.5, "#5aa8ff");
                g.save(); g.translate(X, Y); g.rotate(t * 10 + (p.idx || 0));
                g.fillStyle = "#fffbe0"; g.strokeStyle = "#2a5aa8"; g.lineWidth = 0.8; g.beginPath();
                for (let i = 0; i < 8; i++) { const r = i % 2 ? 1.6 : 5; const a = (i / 8) * Math.PI * 2; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
                g.closePath(); g.stroke(); g.fill(); g.restore();
                break;
            }
            case "sunbeam": {
                g.save(); g.globalCompositeOperation = "lighter";
                const len = Math.min(70, t * 600);
                const gr = g.createLinearGradient(X - p.face * len, 0, X, 0);
                gr.addColorStop(0, "rgba(255,200,60,0)"); gr.addColorStop(1, "rgba(255,240,170,0.95)");
                g.fillStyle = gr; g.fillRect(Math.min(X, X - p.face * len), Y - 3.5, len, 7);
                g.fillStyle = "rgba(255,255,240,0.95)"; g.fillRect(Math.min(X, X - p.face * len * 0.7), Y - 1, len * 0.7, 2);
                g.restore();
                orb(X, Y, 7, "#ffd040");
                break;
            }
            case "horse": {
                // 白馬(駆ける)
                const run = Math.sin(t * 24);
                g.save(); g.translate(X, FLOOR); g.scale(p.face, 1);
                g.globalCompositeOperation = "lighter"; g.fillStyle = "rgba(255,240,200,0.25)"; g.beginPath(); g.ellipse(-4, -22, 30, 18, 0, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = "source-over";
                const leg = (lx, ph) => { g.save(); g.translate(lx, -18); g.rotate(ph * 0.6); g.strokeStyle = "#3a2a20"; g.lineWidth = 3.4; g.lineCap = "round"; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 17); g.stroke(); g.strokeStyle = "#f4f2ec"; g.lineWidth = 2.2; g.stroke(); g.restore(); };
                leg(-14, -run); leg(-10, run); leg(8, run); leg(12, -run);
                g.fillStyle = "#f4f2ec"; g.strokeStyle = "#3a2a20"; g.lineWidth = 0.9;
                g.beginPath(); g.ellipse(-2, -24, 17, 8, 0, 0, Math.PI * 2); g.fill(); g.stroke();
                g.beginPath(); g.moveTo(10, -28); g.quadraticCurveTo(16, -40, 22, -40); g.lineTo(26, -34); g.lineTo(22, -32); g.quadraticCurveTo(18, -30, 15, -22); g.closePath(); g.fill(); g.stroke();
                g.fillStyle = "#e8b850"; g.beginPath(); g.moveTo(11, -30); g.quadraticCurveTo(14, -42, 21, -42); g.lineTo(16, -36); g.closePath(); g.fill();
                g.beginPath(); g.moveTo(-18, -26); g.quadraticCurveTo(-28, -24 + run * 2, -30, -14); g.lineTo(-25, -18); g.closePath(); g.fill();
                g.fillStyle = "#24140e"; g.beginPath(); g.arc(21, -37, 0.8, 0, Math.PI * 2); g.fill();
                g.restore();
                break;
            }
            case "soundwave": {
                const k = Math.min(1, t / 0.7);
                g.save();
                for (let i = 0; i < 3; i++) {
                    g.strokeStyle = `rgba(255,240,190,${(0.9 - i * 0.25) * (1 - k * 0.6)})`; g.lineWidth = 2.4 - i * 0.6;
                    g.beginPath(); g.ellipse(X - p.face * i * 6, Y, 4 + i * 2 + k * 4, 12 + i * 3 + k * 8, 0, p.face > 0 ? -Math.PI / 2 : Math.PI / 2, p.face > 0 ? Math.PI / 2 : Math.PI * 1.5); g.stroke();
                }
                g.restore();
                break;
            }
            case "grave": {
                if (t < p.delay) {
                    g.save(); g.translate(X, FLOOR - 1); g.scale(1, 0.25);
                    g.strokeStyle = `rgba(160,180,200,${0.4 + 0.4 * Math.sin(t * 24)})`; g.lineWidth = 2;
                    g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.stroke();
                    g.restore();
                } else if (t < p.delay + 0.7) {
                    const k = Math.min(1, (t - p.delay) / 0.12), fade = Math.min(1, (p.delay + 0.7 - t) / 0.2);
                    g.save(); g.globalAlpha = fade;
                    g.fillStyle = "#4a3a2a"; g.fillRect(X - 14, FLOOR - 3, 28, 4);
                    [-7, 0, 7].forEach((dx, i) => {
                        const h = (22 + i % 2 * 8) * k;
                        g.strokeStyle = "#24140e"; g.lineWidth = 3.4; g.lineCap = "round";
                        g.beginPath(); g.moveTo(X + dx, FLOOR); g.lineTo(X + dx + Math.sin(t * 9 + i) * 2, FLOOR - h); g.stroke();
                        g.strokeStyle = "#c8ccd4"; g.lineWidth = 2; g.stroke();
                        g.fillStyle = "#c8ccd4"; g.beginPath(); g.arc(X + dx + Math.sin(t * 9 + i) * 2, FLOOR - h - 1, 2.2, 0, Math.PI * 2); g.fill();
                    });
                    g.restore();
                }
                break;
            }
            case "wreath": {
                g.save(); g.translate(X, Y); g.scale(0.7 + 0.3 * Math.abs(Math.cos(t * 3)), 1);
                orb(0, 0, 10, "#b8f090");
                g.strokeStyle = "#2a5a20"; g.lineWidth = 3.4; g.beginPath(); g.ellipse(0, 0, 9, 15, 0, 0, Math.PI * 2); g.stroke();
                g.strokeStyle = "#6aaa3a"; g.lineWidth = 2; g.stroke();
                g.fillStyle = "#8aca5a";
                for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + t * 2; g.beginPath(); g.ellipse(Math.cos(a) * 9, Math.sin(a) * 15, 2, 1, a + 0.8, 0, Math.PI * 2); g.fill(); }
                g.fillStyle = "#d83848"; g.beginPath(); g.moveTo(-3, -16); g.lineTo(3, -14); g.lineTo(3, -18); g.lineTo(-3, -12); g.closePath(); g.fill();
                g.restore();
                break;
            }
            case "beast": {
                // 天使・鷲・獅子・牛(光の中の頭)
                const i = p.idx || 0;
                const col = ["#fff4d8", "#c89858", "#f0b040", "#b07850"][i];
                orb(X, Y, 6, col);
                g.save(); g.translate(X, Y); g.scale(p.face, 1);
                g.fillStyle = col; g.strokeStyle = "#3a2410"; g.lineWidth = 0.7;
                if (i === 0) { g.beginPath(); g.arc(0, 0, 3.4, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = "#ffffff"; g.beginPath(); g.ellipse(-5, -2, 4, 1.8, -0.6, 0, Math.PI * 2); g.fill(); g.stroke(); }
                else if (i === 1) { g.beginPath(); g.moveTo(-4, -3); g.lineTo(3, -2); g.lineTo(6, 0); g.lineTo(3, 1); g.lineTo(-4, 3); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-2, -2); g.lineTo(-8, -7); g.lineTo(-5, 0); g.closePath(); g.fill(); g.stroke(); }
                else if (i === 2) { g.fillStyle = "#c87820"; g.beginPath(); g.arc(-1, 0, 5, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = col; g.beginPath(); g.arc(0.6, 0.4, 3, 0, Math.PI * 2); g.fill(); g.stroke(); }
                else { g.beginPath(); g.ellipse(0, 0.6, 4, 3.4, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.strokeStyle = "#f4ecd8"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-2, -2.6); g.quadraticCurveTo(-3, -6, 0, -6); g.moveTo(2, -2.6); g.quadraticCurveTo(4, -5, 5, -4); g.stroke(); }
                g.fillStyle = "#24140e"; g.beginPath(); g.arc(1.6, -0.6, 0.5, 0, Math.PI * 2); g.fill();
                g.restore();
                break;
            }
            case "halo": {
                g.save(); g.translate(X, Y); g.scale(0.55 + 0.45 * Math.abs(Math.cos(t * 8)), 1);
                g.globalCompositeOperation = "lighter";
                [[6, "rgba(255,220,120,0.35)"], [2.4, "rgba(255,240,180,0.9)"], [1, "#ffffff"]].forEach(([w, c]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.stroke(); });
                g.restore();
                break;
            }
            default: break;
        }
    }

    function drawFinishFx(sc) {
        const F = sc.finishSeq;
        if (!F) return;
        const d = F.data;
        if (F.id === "fool" && d.pit) {
            const X = F.def.x;
            const gr = g.createRadialGradient(X, FLOOR + 2, 0, X, FLOOR + 2, 24 * d.pit);
            gr.addColorStop(0, "#000000"); gr.addColorStop(0.8, "#0a0408"); gr.addColorStop(1, "rgba(40,20,10,0)");
            g.fillStyle = gr; g.beginPath(); g.ellipse(X, FLOOR + 2, 24 * d.pit, 5 * d.pit, 0, 0, Math.PI * 2); g.fill();
            g.strokeStyle = `rgba(120,80,40,${d.pit})`; g.lineWidth = 0.8; g.beginPath(); g.ellipse(X, FLOOR + 1.6, 22 * d.pit, 4.4 * d.pit, 0, Math.PI, 0); g.stroke();
        }
        if (F.id === "magician" && d.k != null && !d.ash) {
            const cols = ["#ff5828", "#3878ff", "#c8fff0", "#c09050"];
            g.save(); g.globalCompositeOperation = "lighter";
            cols.forEach((c, i) => {
                const a = (i / 4) * Math.PI * 2 + F.t * 3;
                const r = 60 * (1 - d.k) + 4;
                const x = F.def.x + Math.cos(a) * r;
                const gr = g.createLinearGradient(x - 8, 0, x + 8, 0);
                gr.addColorStop(0, hexA(c, 0)); gr.addColorStop(0.5, hexA(c, 0.85)); gr.addColorStop(1, hexA(c, 0));
                g.fillStyle = gr; g.fillRect(x - 8, 0, 16, FLOOR);
                orb(x, FLOOR - 2, 8, c);
            });
            g.restore();
        }
        if (F.id === "strength" && d.lion) {
            const L = d.lion;
            drawLion(L.x, FLOOR - L.y, L.face || 1, 1.3, F.t, !d.landed);
        }
        if (F.id === "death" && d.slash && F.t < 1.0) {
            const k = 1 - (F.t - 0.4) / 0.6;
            g.save(); g.globalCompositeOperation = "lighter";
            [[8, `rgba(200,120,255,${0.35 * k})`], [3, `rgba(255,255,255,${k})`]].forEach(([w, c]) => {
                g.strokeStyle = c; g.lineWidth = w; g.lineCap = "round";
                g.beginPath(); g.moveTo(F.def.x - 50, FLOOR - 80); g.quadraticCurveTo(F.def.x, FLOOR - 40, F.def.x + 50, FLOOR - 8); g.stroke();
            });
            g.restore();
        }
        if (F.id === "tower") {
            if (d.boltT > 0) {
                g.save(); g.globalCompositeOperation = "lighter";
                const pts = [[F.def.x, 0]];
                for (let y = 18; y <= FLOOR; y += 16) pts.push([F.def.x + rand(-9, 9), y]);
                [[14, "rgba(150,170,255,0.3)"], [6, "rgba(210,225,255,0.7)"], [2.4, "#ffffff"]].forEach(([w, c]) => {
                    g.strokeStyle = c; g.lineWidth = w; g.lineJoin = "round";
                    g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke();
                });
                g.restore();
            }
            for (const b of d.bricks || []) {
                const x = b.x - b.w / 2, y = FLOOR - b.y - b.h;
                const gr = g.createLinearGradient(0, y, 0, y + b.h);
                gr.addColorStop(0, "#a098a6"); gr.addColorStop(1, "#4a4452");
                g.fillStyle = gr; g.fillRect(x, y, b.w, b.h);
                g.strokeStyle = "#241e2a"; g.lineWidth = 0.6; g.strokeRect(x, y, b.w, b.h);
            }
        }
        if (F.id === "priestess" && d.veil != null && !d.gone) {
            const h = (FLOOR - 10) * d.veil;
            const x = F.def.x;
            const gr = g.createLinearGradient(0, 0, 0, h);
            gr.addColorStop(0, "rgba(90,40,100,0.9)"); gr.addColorStop(1, "rgba(120,80,160,0.55)");
            g.fillStyle = gr;
            g.beginPath(); g.moveTo(x - 26, 0); g.lineTo(x + 26, 0); g.lineTo(x + 22 + Math.sin(F.t * 3) * 2, h); g.lineTo(x - 22 + Math.sin(F.t * 3 + 1) * 2, h); g.closePath(); g.fill();
            g.fillStyle = "#d83848"; for (let i = 0; i < 12; i++) { const yy = (i * 23) % Math.max(1, h); g.beginPath(); g.arc(x - 18 + (i * 11) % 36, yy, 1.4, 0, Math.PI * 2); g.fill(); }
        }
        if (F.id === "priestess" && F.t > 1.1) {
            const k = (F.t - 1.1);
            g.strokeStyle = `rgba(170,210,255,${Math.max(0, 0.7 - k * 0.3)})`; g.lineWidth = 0.8;
            for (let i = 0; i < 3; i++) { const r = ((k * 30 + i * 12) % 40); g.beginPath(); g.ellipse(F.def.x, FLOOR + 1, r, r * 0.18, 0, 0, Math.PI * 2); g.stroke(); }
        }
        if (F.id === "empress" && d.k != null) {
            const x = F.def.x;
            g.strokeStyle = "#2a6a2a"; g.lineWidth = 2; g.lineCap = "round";
            for (let i = 0; i < 6; i++) {
                const h = 70 * d.k * (0.7 + (i % 3) * 0.15), sx = x - 14 + i * 5.6;
                g.beginPath(); g.moveTo(sx, FLOOR);
                for (let q = 1; q <= 10; q++) { const yy = FLOOR - (h * q) / 10; g.lineTo(x + Math.sin(q * 1.3 + i) * (12 - q * 0.6), yy); }
                g.stroke();
            }
            if (d.bush > 0) {
                const r = 22 * d.bush;
                g.fillStyle = "#3a8a3a"; [[-10, 10], [8, 12], [0, 24], [-14, 22], [14, 24]].forEach(([dx, dy]) => { g.beginPath(); g.arc(x + dx * d.bush, FLOOR - dy * d.bush, r * 0.55, 0, Math.PI * 2); g.fill(); });
                g.fillStyle = "#f878a0"; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x - 16 * d.bush + i * 4 * d.bush, FLOOR - 12 * d.bush - (i % 3) * 8 * d.bush, 1.8 * d.bush, 0, Math.PI * 2); g.fill(); }
            }
        }
        if (F.id === "emperor" && d.ay != null) {
            const x = F.def.x, y = d.ay;
            orb(x, y - 40, 22, "#ffc840");
            g.save(); g.translate(x, y);
            g.strokeStyle = "#5a3a10"; g.lineWidth = 9; g.lineCap = "round";
            g.beginPath(); g.ellipse(0, -62, 8, 11, 0, 0, Math.PI * 2); g.moveTo(0, -51); g.lineTo(0, 0); g.moveTo(-16, -46); g.lineTo(16, -46); g.stroke();
            g.strokeStyle = "#ffd860"; g.lineWidth = 5; g.stroke();
            g.restore();
        }
        if (F.id === "chariot" && d.cx != null) drawChariotCart(d.cx, d.face, F.t);
        if (F.id === "devil" && d.star != null) {
            const x = F.def.x;
            g.save(); g.translate(x, FLOOR); g.scale(1, 0.25); g.globalCompositeOperation = "lighter";
            g.strokeStyle = `rgba(255,70,30,${0.9 * d.star})`; g.lineWidth = 3;
            g.beginPath(); g.arc(0, 0, 26, 0, Math.PI * 2); g.stroke();
            g.beginPath(); for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i * 4 * Math.PI) / 5; i ? g.lineTo(Math.cos(a) * 24, Math.sin(a) * 24) : g.moveTo(Math.cos(a) * 24, Math.sin(a) * 24); } g.closePath(); g.stroke();
            g.restore();
            if (d.chain > 0) {
                g.strokeStyle = "#9a9aa8"; g.lineWidth = 0.9;
                [-18, -6, 8, 20].forEach((dx, i) => {
                    const top = FLOOR - 50 * d.chain;
                    for (let yy = FLOOR; yy > top; yy -= 3.2) { g.beginPath(); g.ellipse(x + dx * (1 - (FLOOR - yy) / 60) , yy, 1.2, 1.8, 0, 0, Math.PI * 2); g.stroke(); }
                });
            }
        }
        if (F.id === "moon" && d.moon != null) {
            const k = d.moon;
            const mx = W / 2, my = 70 - k * 20, r = 30 * k;
            orb(mx, my, r * 1.2, "#fff0a0");
            g.fillStyle = "#f8eca8"; g.beginPath(); g.arc(mx, my, r, 0, Math.PI * 2); g.fill();
            g.strokeStyle = "rgba(120,80,20,0.85)"; g.lineWidth = 1.2;
            g.beginPath(); g.arc(mx - r * 0.35, my - r * 0.1, r * 0.16, Math.PI * 1.1, Math.PI * 1.9); g.arc(mx + r * 0.35, my - r * 0.1, r * 0.16, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
            g.beginPath(); g.arc(mx, my + r * 0.35, r * 0.3, 1.1 * Math.PI, 1.9 * Math.PI); g.stroke();
            if (d.wx != null) {
                drawCanine(d.met ? F.def.x - 6 : d.wx, FLOOR, 1, 1.3, F.t, "#8a8a98", "#5a5a68", !d.met);
                drawCanine(d.met ? F.def.x + 6 : d.dx, FLOOR, -1, 1.2, F.t + 0.5, "#e8dcc0", "#b8a888", !d.met);
            }
        }
        if (F.id === "hierophant" && d.keys != null) {
            const x = F.def.x, k = d.keys;
            [[0.7, "#f2cc4a"], [-0.7, "#d8dce8"]].forEach(([r, col], i) => {
                g.save(); g.translate(x + (1 - k) * (i ? 80 : -80), FLOOR - 50 - (1 - k) * 60); g.rotate(r * k);
                g.strokeStyle = "#3a2410"; g.lineWidth = 6; g.lineCap = "round"; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, 26); g.moveTo(0, 18); g.lineTo(8, 18); g.moveTo(0, 24); g.lineTo(8, 24); g.stroke();
                g.beginPath(); g.arc(0, -36, 8, 0, Math.PI * 2); g.stroke();
                g.strokeStyle = col; g.lineWidth = 3.4; g.stroke();
                g.beginPath(); g.moveTo(0, -30); g.lineTo(0, 26); g.moveTo(0, 18); g.lineTo(8, 18); g.moveTo(0, 24); g.lineTo(8, 24); g.stroke();
                g.restore();
            });
            if (d.beam) {
                const k2 = Math.min(1, (F.t - 1.2) * 3);
                g.save(); g.globalCompositeOperation = "lighter";
                const gr = g.createLinearGradient(x - 24, 0, x + 24, 0);
                gr.addColorStop(0, "rgba(255,240,200,0)"); gr.addColorStop(0.5, `rgba(255,250,230,${0.8 * k2})`); gr.addColorStop(1, "rgba(255,240,200,0)");
                g.fillStyle = gr; g.fillRect(x - 24, 0, 48, FLOOR);
                g.restore();
            }
        }
        if (F.id === "lovers" && d.arrows) {
            for (const a of d.arrows) {
                g.save(); g.translate(a.x, a.hit ? FLOOR - 40 * F.def.sc : a.y); g.rotate(Math.PI / 2);
                g.strokeStyle = "#8a5a30"; g.lineWidth = 1; g.beginPath(); g.moveTo(-12, 0); g.lineTo(4, 0); g.stroke();
                g.fillStyle = "#ff6898"; g.beginPath(); g.moveTo(8, 0); g.bezierCurveTo(5, -3, 2, -2, 3, 0); g.bezierCurveTo(2, 2, 5, 3, 8, 0); g.fill();
                g.restore();
            }
            if (d.heart > 0 && !d.burst) {
                const x = F.def.x, y = FLOOR - 40, r = 30 * d.heart;
                g.save(); g.globalAlpha = 0.7; g.fillStyle = "#ff6898";
                g.beginPath(); g.moveTo(x, y + r * 0.9); g.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.6, y - r * 1.1, x, y - r * 0.4); g.bezierCurveTo(x + r * 0.6, y - r * 1.1, x + r * 1.4, y - r * 0.1, x, y + r * 0.9); g.fill();
                g.restore();
            }
        }
        if (F.id === "wheel" && d.rot != null) {
            const x = F.def.x, y = d.wy, r = 40;
            g.save(); g.translate(x, y); g.rotate(d.rot);
            orb(0, 0, 26, "#ffdc78");
            [[6, "#3a2410"], [3.6, "#f2cc4a"]].forEach(([w, c]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); for (let i = 0; i < 8; i++) { const aa = (i / 8) * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(aa) * r, Math.sin(aa) * r); g.stroke(); } });
            const marks = ["吉", "凶", "福", "死", "富", "禍", "愛", "無"];
            g.fillStyle = "#3a2410"; g.font = `bold 8px ${'"Yu Mincho", serif'}`; g.textAlign = "center"; g.textBaseline = "middle";
            marks.forEach((m, i) => { const aa = ((i + 0.5) / 8) * Math.PI * 2; g.save(); g.translate(Math.cos(aa) * r * 0.7, Math.sin(aa) * r * 0.7); g.rotate(aa + Math.PI / 2); g.fillStyle = m === "死" ? "#c82828" : "#3a2410"; g.fillText(m, 0, 0); g.restore(); });
            g.restore();
            if (!d.crush) { g.fillStyle = "#c82828"; g.beginPath(); g.moveTo(x, y - r - 2); g.lineTo(x - 5, y - r - 12); g.lineTo(x + 5, y - r - 12); g.fill(); }
        }
        if (F.id === "justice" && d.tilt != null) {
            const x = F.def.x, y = 40, tl = d.tilt * 0.35;
            g.save(); g.translate(x, y);
            g.strokeStyle = "#3a2410"; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -6); g.lineTo(0, 20); g.stroke();
            g.rotate(tl);
            [[4, "#3a2410"], [2, "#f2cc4a"]].forEach(([w, c]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-34, 0); g.lineTo(34, 0); g.stroke(); });
            [[-30, "#c83040"], [30, "#ffffff"]].forEach(([dx, col], i) => {
                g.save(); g.translate(dx, 0); g.rotate(-tl);
                g.strokeStyle = "#f2cc4a"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(-8, 16); g.moveTo(0, 0); g.lineTo(8, 16); g.stroke();
                g.fillStyle = "#f2cc4a"; g.beginPath(); g.ellipse(0, 17, 10, 3, 0, 0, Math.PI); g.fill();
                if (i) { g.fillStyle = col; g.beginPath(); g.ellipse(0, 12, 6, 2, -0.4, 0, Math.PI * 2); g.fill(); }
                else { g.fillStyle = col; g.beginPath(); g.arc(0, 11, 4, 0, Math.PI * 2); g.fill(); }
                g.restore();
            });
            g.restore();
            if (d.drop) { g.save(); g.translate(x, 0); g.scale(2, 2); drawJudgeSword(0, d.sy / 2); g.restore(); }
        }
        if (F.id === "hanged" && d.rope != null && !d.cut) {
            const x = F.def.x;
            const footY = FLOOR - F.def.y + 6;
            g.strokeStyle = "#b8945a"; g.lineWidth = 1.6;
            g.beginPath(); g.moveTo(x, 0); g.lineTo(x, d.rope < 1 ? FLOOR * d.rope : footY); g.stroke();
        }
        if (F.id === "temperance" && d.cups != null) {
            const x = F.def.x;
            [-1, 1].forEach((s2) => {
                const cx = x + s2 * (54 - 20 * d.cups), cy = FLOOR - 70;
                g.save(); g.globalAlpha = d.cups; g.translate(cx, cy);
                orb(0, -4, 10, s2 < 0 ? "#ffd860" : "#c8d8f0");
                g.fillStyle = s2 < 0 ? "#f2cc4a" : "#d8dce8"; g.strokeStyle = "#3a2410"; g.lineWidth = 1;
                g.beginPath(); g.moveTo(-9, -10); g.quadraticCurveTo(-8, 4, 0, 6); g.quadraticCurveTo(8, 4, 9, -10); g.closePath(); g.fill(); g.stroke();
                g.fillRect(-1.6, 6, 3.2, 8); g.strokeRect(-1.6, 6, 3.2, 8);
                g.beginPath(); g.ellipse(0, 15, 6, 2, 0, 0, Math.PI * 2); g.fill(); g.stroke();
                g.restore();
            });
            if (d.flow && !d.gone) {
                // 人から杯へ流れる水
                const t = F.t;
                g.save(); g.globalCompositeOperation = "lighter";
                [-1, 1].forEach((s2) => {
                    g.strokeStyle = "rgba(120,200,255,0.75)"; g.lineWidth = 3; g.lineCap = "round";
                    g.beginPath(); g.moveTo(x, FLOOR - 40); g.quadraticCurveTo(x + s2 * 18, FLOOR - 96 + Math.sin(t * 12) * 3, x + s2 * 34, FLOOR - 82); g.stroke();
                });
                g.restore();
            }
        }
        if (F.id === "star" && d.sy != null && !d.gone) {
            const x = F.def.x, y = d.sy;
            orb(x, y, 26, "#fff4c0");
            g.save(); g.translate(x, y); g.rotate(F.t * 2);
            g.fillStyle = "#fffbe8"; g.strokeStyle = "#c8a040"; g.lineWidth = 1;
            g.beginPath();
            for (let i = 0; i < 16; i++) { const r = i % 2 ? 9 : 24; const a = (i / 16) * Math.PI * 2; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
            g.closePath(); g.fill(); g.stroke();
            g.restore();
        }
        if (F.id === "sun" && d.sun != null) {
            const x = F.def.x, k = d.sun;
            g.save(); g.globalCompositeOperation = "lighter";
            const gr = g.createRadialGradient(x, 50, 0, x, 50, 60 + k * 120);
            gr.addColorStop(0, `rgba(255,250,220,${0.6 * k})`); gr.addColorStop(1, "rgba(255,200,80,0)");
            g.fillStyle = gr; g.fillRect(0, 0, W, H);
            g.restore();
            g.save(); g.translate(x, 50); g.rotate(F.t * 0.8);
            const r = 6 + k * 22;
            for (let i = 0; i < 16; i++) { g.save(); g.rotate((i / 16) * Math.PI * 2); g.fillStyle = i % 2 ? "#f6c040" : "#ffe27a"; g.beginPath(); g.moveTo(r * 0.9, -2); g.lineTo(r * 1.8, 0); g.lineTo(r * 0.9, 2); g.fill(); g.restore(); }
            const sg = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r); sg.addColorStop(0, "#fffbe0"); sg.addColorStop(1, "#f6c848");
            g.fillStyle = sg; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
            g.restore();
            if (d.blaze && !d.ash) {
                // 降りそそぐ光の柱
                g.save(); g.globalCompositeOperation = "lighter";
                const bg2 = g.createLinearGradient(x - 18, 0, x + 18, 0);
                bg2.addColorStop(0, "rgba(255,220,120,0)"); bg2.addColorStop(0.5, "rgba(255,240,180,0.7)"); bg2.addColorStop(1, "rgba(255,220,120,0)");
                g.fillStyle = bg2; g.fillRect(x - 18, 50, 36, FLOOR - 50);
                g.restore();
            }
        }
        if (F.id === "judgement" && d.ring != null) {
            // 上空からのラッパの響き(広がる輪)
            g.save();
            for (let i = 0; i < 3; i++) {
                const k = ((d.ring * 1.4 + i / 3) % 1);
                g.strokeStyle = `rgba(255,240,200,${0.6 * (1 - k)})`; g.lineWidth = 2;
                g.beginPath(); g.ellipse(F.def.x, 10, 20 + k * 120, 6 + k * 40, 0, 0, Math.PI); g.stroke();
            }
            g.restore();
            if (d.cof > 0) {
                const x = F.def.x, h = 66, top = FLOOR - h * d.cof + d.sink * 70;
                g.save(); g.beginPath(); g.rect(0, 0, W, FLOOR + 4); g.clip();
                const body = [[x - 12, top + 4], [x - 16, top + 20], [x - 10, top + h], [x + 10, top + h], [x + 16, top + 20], [x + 12, top + 4]];
                g.fillStyle = "#5a3a24"; g.strokeStyle = "#24140e"; g.lineWidth = 1;
                g.beginPath(); body.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fill(); g.stroke();
                if (!d.shut) {
                    // 開いた棺の中(暗い)
                    g.fillStyle = "#1a0e08"; g.beginPath(); body.forEach((q, i) => { const xx = x + (q[0] - x) * 0.8, yy = top + (q[1] - top) * 0.96 + 2; i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }); g.closePath(); g.fill();
                } else {
                    g.strokeStyle = "#c8a050"; g.lineWidth = 1.6;
                    g.beginPath(); g.moveTo(x, top + 12); g.lineTo(x, top + 40); g.moveTo(x - 7, top + 20); g.lineTo(x + 7, top + 20); g.stroke();
                }
                g.restore();
            }
        }
        if (F.id === "world" && d.wr != null) {
            const x = F.def.x, cy = FLOOR - 40 - (1 - d.wr) * 120, k = d.gone ? Math.max(0, 1 - (F.t - 2.0) * 2) : 1;
            if (k > 0) {
                g.save(); g.translate(x, cy); g.globalAlpha = k;
                const rx = 26 * (d.gone ? 0.4 + k * 0.6 : 1), ry = 40 * (d.gone ? 0.4 + k * 0.6 : 1);
                g.strokeStyle = "#2a5a20"; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.stroke();
                g.strokeStyle = "#5a9a3a"; g.lineWidth = 3; g.stroke();
                g.fillStyle = "#7aba4a";
                for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2 + F.t; g.beginPath(); g.ellipse(Math.cos(a) * rx, Math.sin(a) * ry, 3, 1.4, a + 0.8, 0, Math.PI * 2); g.fill(); }
                g.fillStyle = "#d83848"; [[0, -ry], [0, ry]].forEach(([dx, dy]) => { g.beginPath(); g.moveTo(dx - 5, dy - 3); g.lineTo(dx + 5, dy + 3); g.lineTo(dx + 5, dy - 3); g.lineTo(dx - 5, dy + 3); g.closePath(); g.fill(); });
                g.restore();
            }
        }
        // カードに封じる(光りながら逆さまに回って昇る)
        if (F.stage === 1) {
            const k = Math.min(1, F.t2 / 1.2);
            const x = F.def.x, y = FLOOR - 40 - k * 50;
            orb(x, y, 18 * (1 - k * 0.3), "#ffd860");
            g.save(); g.translate(x, y); g.rotate(Math.PI * k); g.scale(1 - Math.abs(Math.sin(k * Math.PI)) * 0.5, 1);
            drawCardShape(g, -13, -20, 26, 40, F.def.id, F.def.reversed);
            g.restore();
        }
    }

    // 小さなタロットカード(枠と数字)
    function drawCardShape(c, x, y, w, h, id, rev) {
        const gr = c.createLinearGradient(x, y, x + w, y + h);
        gr.addColorStop(0, "#fff4d0"); gr.addColorStop(1, "#d8c088");
        c.fillStyle = gr; c.fillRect(x, y, w, h);
        c.strokeStyle = "#a07828"; c.lineWidth = 1; c.strokeRect(x + 1, y + 1, w - 2, h - 2);
        const ig = c.createLinearGradient(0, y, 0, y + h);
        ig.addColorStop(0, rev ? "#4a2a70" : "#2a4a90"); ig.addColorStop(1, rev ? "#1a0a28" : "#0e1a40");
        c.fillStyle = ig; c.fillRect(x + 3, y + 5, w - 6, h - 10);
        c.fillStyle = NAMES[id]?.color || "#f8f8f8";
        c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 2 : 5; const a = (i / 10) * Math.PI * 2 - Math.PI / 2; i ? c.lineTo(x + w / 2 + Math.cos(a) * r, y + h / 2 + Math.sin(a) * r) : c.moveTo(x + w / 2 + Math.cos(a) * r, y + h / 2 + Math.sin(a) * r); } c.closePath(); c.fill();
    }

    function drawHud(sc) {
        const [a, b] = sc.f;
        // 上部の帯
        const band = g.createLinearGradient(0, 0, 0, 44);
        band.addColorStop(0, "rgba(0,0,10,0.65)"); band.addColorStop(1, "rgba(0,0,10,0)");
        g.fillStyle = band; g.fillRect(0, 0, W, 44);
        const BW = 136, BH = 9, BY = 9, SK = 5;
        const bar = (f, side) => {
            const x0 = side === 0 ? 38 : W - 38 - BW;
            const path = (x, w) => {
                g.beginPath();
                if (side === 0) { g.moveTo(x + SK, BY); g.lineTo(x + w + SK, BY); g.lineTo(x + w, BY + BH); g.lineTo(x, BY + BH); }
                else { g.moveTo(x, BY); g.lineTo(x + w, BY); g.lineTo(x + w - SK, BY + BH); g.lineTo(x - SK, BY + BH); }
                g.closePath();
            };
            // 地
            path(x0, BW); g.fillStyle = "#1a0c14"; g.fill();
            const frac = (v) => clamp(v / f.maxHp, 0, 1);
            const fill = (v, style) => {
                const w = BW * frac(v);
                if (w <= 0) return;
                path(side === 0 ? x0 + BW - w : x0, w);
                g.fillStyle = style; g.fill();
            };
            const trail = g.createLinearGradient(0, BY, 0, BY + BH);
            trail.addColorStop(0, "#ff9a7a"); trail.addColorStop(1, "#c82830");
            fill(f.shownHp, trail);
            const low = f.hp < f.maxHp * 0.25;
            const gr = g.createLinearGradient(0, BY, 0, BY + BH);
            if (low) { const k = 0.5 + 0.5 * Math.sin(sc.t * 10); gr.addColorStop(0, mix("#ffd080", "#ffffff", k * 0.3)); gr.addColorStop(1, "#e85020"); }
            else { gr.addColorStop(0, "#f8ffb0"); gr.addColorStop(0.45, "#9cf060"); gr.addColorStop(1, "#2ca84a"); }
            fill(f.hp, gr);
            // つや
            g.save(); path(x0, BW); g.clip();
            g.fillStyle = "rgba(255,255,255,0.28)"; g.fillRect(x0 - SK, BY, BW + SK * 2, BH * 0.35);
            g.restore();
            // 枠
            path(x0, BW); g.lineWidth = 1.1; g.strokeStyle = "#f6d06a"; g.stroke();
            path(x0 - 0.8, BW + 1.6); g.lineWidth = 0.5; g.strokeStyle = "rgba(60,30,10,0.9)"; g.stroke();
            // 勝ち星(小さなカード)
            for (let i = 0; i < (sc.practice ? 0 : ctx.rounds); i++) {
                const on = i < f.wins;
                const cx = side === 0 ? x0 + BW - 6 - i * 8 : x0 + 2 + i * 8;
                g.fillStyle = on ? "#f6d06a" : "rgba(40,30,20,0.8)";
                g.fillRect(cx, BY + BH + 3, 5, 8);
                g.strokeStyle = on ? "#fff6c0" : "#6a5a40"; g.lineWidth = 0.5; g.strokeRect(cx, BY + BH + 3, 5, 8);
                if (on) { g.fillStyle = "#c83040"; g.beginPath(); g.arc(cx + 2.5, BY + BH + 7, 1.2, 0, Math.PI * 2); g.fill(); }
            }
            // 顔アイコン
            // 小さなタロットカード形
            const cw2 = 24, ch2 = 33, px = side === 0 ? 8 : W - 8 - cw2, py = 5;
            const cg = g.createLinearGradient(px, py, px + cw2, py + ch2);
            cg.addColorStop(0, "#fff4d0"); cg.addColorStop(1, "#c8ac70");
            g.fillStyle = cg; g.fillRect(px, py, cw2, ch2);
            g.strokeStyle = "#5a3a14"; g.lineWidth = 0.6; g.strokeRect(px + 0.4, py + 0.4, cw2 - 0.8, ch2 - 0.8);
            g.save();
            g.beginPath(); g.rect(px + 2, py + 2, cw2 - 4, ch2 - 9);
            const pg = g.createLinearGradient(0, py, 0, py + ch2);
            pg.addColorStop(0, f.reversed ? "#3a1a5a" : "#3a4a7a"); pg.addColorStop(1, "#140a20");
            g.fillStyle = pg; g.fill();
            g.clip();
            const img = portrait(f);
            g.translate(px + cw2 / 2, py + 2 + (ch2 - 9) / 2);
            if (side === 1) g.scale(-1, 1);
            g.drawImage(img, -14, -13, 28, 28);
            g.restore();
            g.strokeStyle = "#a07c38"; g.lineWidth = 0.5; g.strokeRect(px + 2, py + 2, cw2 - 4, ch2 - 9);
            cardText(NAMES[f.id].numeral, px + cw2 / 2, py + ch2 - 3.6, 4.6, "#3a1c0c");
        };
        bar(a, 0);
        bar(b, 1);
        // タイマーの飾り枠
        const cx = W / 2, cy = 17;
        g.save();
        g.beginPath();
        for (let i = 0; i < 16; i++) { const r = i % 2 ? 13 : 15.5; const an = (i / 16) * Math.PI * 2 - Math.PI / 2; i ? g.lineTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r) : g.moveTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r); }
        g.closePath();
        g.fillStyle = "#f6d06a"; g.fill();
        g.beginPath(); g.arc(cx, cy, 12, 0, Math.PI * 2);
        const tg = g.createRadialGradient(cx, cy - 4, 1, cx, cy, 12);
        tg.addColorStop(0, "#3a2a5a"); tg.addColorStop(1, "#0e0818");
        g.fillStyle = tg; g.fill();
        g.restore();
    }

    function drawHudText(sc) {
        const [a, b] = sc.f;
        const nm = (f) => `${NAMES[f.id].numeral}  ${f.reversed ? loc(data.reversed.name) + (lang === "en" ? " " : "") : ""}${loc(NAMES[f.id].name)}`;
        text(nm(a), 40, 21, 7.4, "#fff2d0", "left", { outline: "#140810", serif: true });
        text(nm(b), W - 40, 21, 7.4, "#fff2d0", "right", { outline: "#140810", serif: true });
        text(tr("p1"), 33, 30, 5, "#68e8ff", "left", { outline: "#000" });
        text(b.cpu ? tr("cpu") : tr("p2"), W - 33, 30, 5, b.cpu ? "#ffb048" : "#ff68f8", "right", { outline: "#000" });
        if (sc.practice) {
            text("∞", W / 2, 9, 13, "#a8f0ff", "center", { outline: "#000" });
            text(tr("practice"), W / 2, 33, 6, "#68e8ff");
            if (sc.pCombo) text(tr("comboInfo", sc.pCombo.hits, sc.pCombo.dmg), W / 2, 50, 8, "#ffe860");
            text(tr("practiceHelp"), W / 2, H - 10, 6, "#d8d8e8");
        } else text(String(Math.ceil(sc.time)).padStart(2, "0"), W / 2, 10.5, 11, sc.time < 10 ? "#ff6858" : "#fff8e8", "center", { outline: "#000" });
        for (const p of fx.texts) {
            const k = 1 - p.life / p.max;
            text(p.str, p.x, p.y - k * 12, 9, p.col, "center", { outline: "#1a0a04", alpha: Math.min(1, p.life * 2), weight: 900 });
        }
        for (let s2 = 0; s2 < 2; s2++) {
            if (sc.comboT[s2] > 0 && sc.comboShow[s2] >= 2) {
                const k = Math.min(1, (1.2 - sc.comboT[s2]) * 8);
                const x = s2 === 0 ? 14 : W - 14;
                text(String(sc.comboShow[s2]), x, 44, 16 * (1.3 - 0.3 * k), "#ffe060", s2 === 0 ? "left" : "right", { outline: "#401000", italic: true, weight: 900 });
                text("HITS!", s2 === 0 ? x + (sc.comboShow[s2] >= 10 ? 22 : 12) : x - (sc.comboShow[s2] >= 10 ? 22 : 12), 52, 7, "#fff0c0", s2 === 0 ? "left" : "right", { outline: "#401000", italic: true, weight: 900 });
            }
        }
        // 見出し
        switch (sc.phase) {
            case "intro":
                if (sc.pt > 0.2 && sc.pt < 1.6) banner(sc.roundLabel || "", 78, 20, "#ffd858", sc.pt - 0.2);
                if (sc.pt >= 1.6) banner(tr("fight"), 72, 30, "#ff5838", sc.pt - 1.6);
                break;
            case "ko": case "koToFinish":
                if (sc.pt < 1.2 && !sc.timeUp) banner(tr("ko"), 70, 34, "#ff3838", sc.pt);
                if (sc.timeUp && sc.pt < 1.2) banner(tr("timeUp"), 74, 24, "#ffd858", sc.pt);
                if (sc.pt >= 1.2 && sc.winText) { banner(sc.winText, 70, 16, "#f0f4ff", sc.pt - 1.2); if (sc.flawless) banner(tr("flawless"), 96, 13, "#ffd040", sc.pt - 1.2); }
                break;
            case "finish": {
                banner(tr("finishHim"), 56, 28, Math.floor(sc.pt * 4) % 2 ? "#ff3838" : "#ffd040", sc.pt);
                const w = sc.f[sc.winner];
                if (!w.cpu) text(tr("finishHint", `${cmdLabel(w.ch.finish.cmd, w.ch.finish.btn)}  (${loc(w.ch.finish.name)})`), W / 2, 96, 8, "#ffffff", "center", { outline: "#300008" });
                text(String(Math.max(0, Math.ceil(FINISH_TIME - sc.pt))), W / 2, 110, 12, "#ffb048", "center", { outline: "#300008" });
                break;
            }
            case "finishing": {
                const F = sc.finishSeq;
                if (F?.banner) {
                    banner(tr("arcanaFinish"), 60, 26, "#ffd040", F.t2 - 1.4);
                    text(loc(F.att.ch.finish.name), W / 2, 98, 10, "#ffffff", "center", { outline: "#300008" });
                }
                break;
            }
            case "end":
                if (sc.winText) banner(sc.winText, 70, 16, "#f0f4ff", sc.pt);
                if (sc.flawless) banner(tr("flawless"), 96, 13, "#ffd040", sc.pt);
                break;
            default: break;
        }
    }

    function drawStage(sc) {
        const shakeX = fx.shake > 0 ? rand(-2.2, 2.2) : 0;
        const shakeY = fx.shake > 0 ? rand(-1.2, 1.2) : 0;
        g.save();
        g.translate(shakeX, shakeY);
        const mid = (sc.f[0].x + sc.f[1].x) / 2;
        sc.cam = (sc.cam ?? 0) + (clamp((mid - W / 2) / (W / 2 - 40), -1, 1) - (sc.cam ?? 0)) * 0.08;
        sc.stage.draw(g, sc.t, sc.cam);
        drawFxBack();
        for (const p of sc.projs) if (PROJ[p.type].trap) drawProj(sc, p);
        // 後ろ(攻撃していない側)から描く
        const order = [...sc.f].sort((x, y) => (x.state === "move" ? 1 : 0) - (y.state === "move" ? 1 : 0));
        for (const f of order) drawFighter(sc, f);
        for (const p of sc.projs) if (!PROJ[p.type].trap) drawProj(sc, p);
        drawFinishFx(sc);
        drawFxFront();
        g.restore();
        if (fx.dark > 0) { g.fillStyle = `rgba(${fx.darkCol || "60,0,0"},${0.4 * fx.dark})`; g.fillRect(0, 0, W, H); }
        if (sc.phase === "finishing" && sc.finishSeq?.id === "hermit") {
            // 隠者のとどめ: 闇の中でランタンの灯だけが見える
            const at = sc.finishSeq.att;
            orb(at.x - at.face * 6, FLOOR - 38 * at.sc, 26, "#ffe890", "#ffffff");
        }
        if (fx.flashScreen > 0) { g.fillStyle = "rgba(255,255,255,0.6)"; g.fillRect(0, 0, W, H); }
        if (sc.phase === "finish") { g.fillStyle = "rgba(40,0,0,0.25)"; g.fillRect(0, 0, W, H); }
        drawHud(sc);
        if (sc.phase === "intro" && sc.round === 1 && !sc.practice) drawIntroCards(sc);
    }

    // 第1ラウンドの開始: 両者のカードがめくれて現れ、ROUND 1 の前に消える
    function drawIntroCards(sc) {
        const t = sc.pt;
        if (t > 1.5) return;
        const out2 = t > 1.15 ? (t - 1.15) / 0.35 : 0;
        g.fillStyle = `rgba(10,4,0,${0.55 * (1 - out2)})`; g.fillRect(0, 0, W, H);
        sc.f.forEach((f, i) => {
            const delay = i * 0.15;
            const k = clamp((t - delay) / 0.35, 0, 1);
            if (k <= 0) return;
            const flip = Math.cos((1 - k) * Math.PI / 2); // 0 → 1 でめくれる
            const cw = 72, chh = 118;
            const cx = i === 0 ? W / 2 - 70 : W / 2 + 70;
            const cy = 40 + chh / 2 - out2 * 12;
            g.save();
            g.globalAlpha = 1 - out2;
            g.translate(cx, cy);
            g.scale(Math.max(0.02, flip), 1);
            if (k < 0.5) {
                // 裏面
                const bg4 = g.createLinearGradient(0, -chh / 2, 0, chh / 2);
                bg4.addColorStop(0, "#3a2a80"); bg4.addColorStop(1, "#140a30");
                g.fillStyle = bg4; g.fillRect(-cw / 2, -chh / 2, cw, chh);
                g.strokeStyle = "#e8c26a"; g.lineWidth = 1.6; g.strokeRect(-cw / 2 + 3, -chh / 2 + 3, cw - 6, chh - 6);
                g.fillStyle = "#e8c26a"; g.beginPath();
                for (let j = 0; j < 10; j++) { const r = j % 2 ? 6 : 16; const a = (j / 10) * Math.PI * 2 - Math.PI / 2; j ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
                g.closePath(); g.fill();
            } else {
                drawBigCard(-cw / 2, -chh / 2, cw, chh, f.id, { sel: true, rev: f.reversed, t: sc.t + i });
            }
            g.restore();
        });
    }

    // カード(選択画面・勝ち抜き表)
    function drawBigCard(x, y, w, h, id, { sel = false, rev = false, t = 0, dim = false, pose = null, label = true } = {}) {
        const k = w / 52; // 52 幅を基準にした大きさ
        // 紙と金の縁
        if (sel) { g.save(); g.shadowColor = "#ffd860"; g.shadowBlur = 14 * k; }
        const pg = g.createLinearGradient(x, y, x + w, y + h);
        pg.addColorStop(0, sel ? "#fff6d8" : "#f0e2bc"); pg.addColorStop(1, sel ? "#e6c886" : "#c0aa78");
        g.fillStyle = pg; g.fillRect(x, y, w, h);
        if (sel) g.restore();
        g.strokeStyle = "#5a3a14"; g.lineWidth = 0.8 * k; g.strokeRect(x + 0.6 * k, y + 0.6 * k, w - 1.2 * k, h - 1.2 * k);
        g.strokeStyle = sel ? "#c89028" : "#a07c38"; g.lineWidth = 0.9 * k; g.strokeRect(x + 2 * k, y + 2 * k, w - 4 * k, h - 4 * k);
        // 絵の窓(上がアーチ)
        const ax = x + 4.2 * k, ay = y + 11 * k, aw = w - 8.4 * k, ah = h - 23 * k;
        const arch = () => { g.beginPath(); g.moveTo(ax, ay + ah); g.lineTo(ax, ay + aw * 0.32); g.quadraticCurveTo(ax, ay, ax + aw / 2, ay); g.quadraticCurveTo(ax + aw, ay, ax + aw, ay + aw * 0.32); g.lineTo(ax + aw, ay + ah); g.closePath(); };
        const th = stageThumb(STAGE_OF[id] || "cosmos"), TK = th.width / W;
        g.save(); arch(); g.clip();
        g.drawImage(th, 130 * TK, 50 * TK, 124 * TK, 150 * TK, ax, ay, aw, ah);
        const vg = g.createRadialGradient(ax + aw / 2, ay + ah * 0.55, aw * 0.2, ax + aw / 2, ay + ah * 0.55, aw);
        vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, rev ? "rgba(40,0,60,0.6)" : "rgba(30,10,0,0.42)");
        g.fillStyle = vg; g.fillRect(ax, ay, aw, ah);
        const f = previewFighter(id, rev);
        const p = { ...(pose || lerpPose(POSES.stand, POSES.stand2, 0.5 + 0.5 * Math.sin(t * 3))), tm: t, sw: 0.2 * Math.sin(t) };
        drawFighterAt(f, p, ax + aw / 2, FLOOR - (ay + ah + 2 * k), { face: 1, scale: (ah - 6 * k) / (88 * f.sc), snap: `${id}${rev ? "r" : ""}${pose ? "p" : ""}` });
        g.restore();
        arch(); g.strokeStyle = "#4a2c10"; g.lineWidth = 0.7 * k; g.stroke();
        // 窓の両脇のつる草
        g.strokeStyle = sel ? "#b8862a" : "#8a6a30"; g.lineWidth = 0.4 * k;
        [ax - 1.6 * k, ax + aw + 1.6 * k].forEach((vx, side) => {
            g.beginPath();
            for (let i = 0; i <= 12; i++) { const yy = ay + aw * 0.3 + (ah - aw * 0.3) * (i / 12); const xx = vx + Math.sin(i * 1.3) * 0.6 * k * (side ? -1 : 1); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
            g.stroke();
        });
        // 数字の札(上)と名前の帯(下)
        const plate = (py, ph) => {
            const pg2 = g.createLinearGradient(0, py, 0, py + ph);
            pg2.addColorStop(0, "#fff8e0"); pg2.addColorStop(1, "#e4cc90");
            g.fillStyle = pg2;
            g.beginPath(); g.moveTo(x + w * 0.2, py); g.lineTo(x + w * 0.8, py); g.lineTo(x + w * 0.86, py + ph / 2); g.lineTo(x + w * 0.8, py + ph); g.lineTo(x + w * 0.2, py + ph); g.lineTo(x + w * 0.14, py + ph / 2); g.closePath();
            g.fill(); g.strokeStyle = "#7a5420"; g.lineWidth = 0.45 * k; g.stroke();
        };
        if (label) {
            plate(y + 3.4 * k, 6.6 * k);
            cardText(NAMES[id].numeral, x + w / 2, y + 6.9 * k, 5 * k, "#4a2410");
            plate(y + h - 10.2 * k, 7 * k);
            cardText((rev ? loc(data.reversed.name) + (lang === "en" ? " " : "") : "") + loc(NAMES[id].card), x + w / 2, y + h - 6.6 * k, 4.4 * k, "#3a1c0c", { maxW: w * 0.6 });
        }
        // 角の飾り
        g.fillStyle = sel ? "#d89a28" : "#9a7a38";
        [[x + 2, y + 2], [x + w - 2, y + 2], [x + 2, y + h - 2], [x + w - 2, y + h - 2]].forEach(([cx, cy]) => { g.beginPath(); g.moveTo(cx, cy - 1.6 * k); g.lineTo(cx + 1.6 * k, cy); g.lineTo(cx, cy + 1.6 * k); g.lineTo(cx - 1.6 * k, cy); g.fill(); });
        if (sel) {
            g.save(); g.globalCompositeOperation = "lighter";
            const sh = (t * 0.6) % 1.6 - 0.3;
            const sg = g.createLinearGradient(x + w * sh - 10 * k, y, x + w * sh + 10 * k, y + h);
            sg.addColorStop(0, "rgba(255,255,255,0)"); sg.addColorStop(0.5, "rgba(255,250,220,0.22)"); sg.addColorStop(1, "rgba(255,255,255,0)");
            g.fillStyle = sg; g.fillRect(x, y, w, h);
            g.restore();
        }
        if (dim) { g.fillStyle = "rgba(20,8,0,0.55)"; g.fillRect(x, y, w, h); }
    }

    const previewCache = {};
    function previewFighter(id, rev) {
        const k = id + (rev ? "r" : "");
        return previewCache[k] || (previewCache[k] = makeFighter(id, 0, { reversed: rev }));
    }

    function render() {
        const sc = ctx.scene;
        out.setTransform(1, 0, 0, 1, 0, 0);
        out.clearRect(0, 0, canvas.width, canvas.height);
        out.setTransform(S, 0, 0, S, 0, 0);
        out.imageSmoothingEnabled = true;
        out.imageSmoothingQuality = "high";
        const pixel = ctx.gfx === "pixel" || !!SPRITE_SETS[ctx.gfx]?.px;
        setPixelScale(ctx.gfx === "pxreal" ? 1.5 : 1);
        if (pixel) {
            g = lowCtx;
            g.setTransform(PK, 0, 0, PK, 0, 0);
            g.imageSmoothingEnabled = true;
        }
        g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
        const name = sc?.name;
        if (name === "fight") drawStage(sc);
        else if (name === "title") drawTitleLow(sc);
        else if (name === "select") drawSelectLow(sc);
        else if (name === "ladder") drawLadderLow(sc);
        else if (name === "vs") drawVsLow(sc);
        else if (name === "result" || name === "continue" || name === "gameover" || name === "ending") drawPanelLow(sc);
        if (pixel) {
            g = out;
            out.setTransform(1, 0, 0, 1, 0, 0);
            out.imageSmoothingEnabled = false;
            out.drawImage(lowCanvas, 0, 0, canvas.width, canvas.height);
            out.imageSmoothingEnabled = true;
        }
        out.setTransform(S, 0, 0, S, 0, 0);
        if (sc) drawTarotOverlay();
        if (name === "fight") drawHudText(sc);
        else if (name === "title") drawTitleText(sc);
        else if (name === "select") drawSelectText(sc);
        else if (name === "ladder") drawLadderText(sc);
        else if (name === "vs") drawVsText(sc);
        else if (name === "result") drawResultText(sc);
        else if (name === "continue") drawContinueText(sc);
        else if (name === "gameover") drawGameOverText(sc);
        else if (name === "ending") drawEndingText(sc);
        if (ctx.paused && name === "fight") drawPause(sc);
    }

    // ---- タイトル ----
    function drawTitleLow(sc) {
        const st = makeStage("cosmos");
        st.draw(g, sc.t, 0);
        g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, 0, W, H);
        // 5枚のカードが扇状に(数秒ごとに次のカードへ)
        const off = Math.floor(sc.t / 4) * 5;
        Array.from({ length: Math.min(5, ROSTER.length) }, (_, k) => ROSTER[(off + k) % ROSTER.length]).forEach((id, i) => {
            const a = (i - 2) * 0.22;
            g.save();
            g.translate(W / 2 + (i - 2) * 46, 162 + Math.abs(i - 2) * 8);
            g.rotate(a);
            drawBigCard(-20, -34, 40, 68, id, { t: sc.t + i });
            g.restore();
        });
        if (sc.moves) { g.fillStyle = "rgba(0,0,12,0.9)"; g.fillRect(10, 10, W - 20, H - 20); }
    }
    function drawTitleText(sc) {
        if (sc.moves) { drawMoveList(ROSTER, 16, sc.moveIdx || 0); return; }
        banner(tr("title"), 10, 30, "#ffcc48", 1);
        text(tr("sub"), W / 2, 44, 8, "#f0e0c0", "center", { serif: true, outline: "#2a1408" });
        tx.menu.forEach((m, i) => {
            const y = 54 + i * 8.6;
            const label = i === 4 ? `${m}  < ${tr("rounds", ctx.rounds)} >` : i === 5 ? `${m}  < ${ctx.voiceOn ? "ON" : "OFF"} >` : i === 6 ? `${m}  < ${tx.gfx[ctx.gfx]} >` : m;
            text(label, W / 2, y, 8.4, sc.sel === i ? "#ffe070" : "#d8c8b0", "center", { serif: true, outline: "#1a0c04" });
            if (sc.sel === i) text("▶", W / 2 - 80, y, 8, "#f8f048");
        });
        // 声は効果音の設定に連動する。オフのときは切り替えても鳴らない理由を出す
        if (sc.sel === 5 && settings.sound === false) text(tr("voiceNoSound"), W / 2, 54 + tx.menu.length * 8.6 + 1, 5, "#ff9a70", "center", { outline: "#000" });
        const cr = voice.credits();
        text(tr("pushStart"), W / 2, H - (cr.length ? 19 : 12), 6, "#9898a8");
        // 音声のクレジット(音声合成モデルの利用規約で表記が必要)
        if (cr.length) text(`VOICE: ${cr.join(" / ")}`, W / 2, H - 10.5, 4.2, "#c8b898", "center", { outline: "#000" });
    }

    function drawMoveList(ids, y0, page = 0) {
        const per = 4;
        const pages = Math.max(1, Math.ceil(ids.length / per));
        const pg = ((page % pages) + pages) % pages;
        text(tr("moveList"), W / 2, y0, 10, "#f8d848", "center", { serif: true, outline: "#1a0a04" });
        text(tr("normals"), W / 2, y0 + 14, 6, "#c8c8d8");
        ids.slice(pg * per, pg * per + per).forEach((id, i) => {
            const ch = buildFighter(id);
            const y = y0 + 26 + i * 30;
            text(`${ch.numeral} ${loc(ch.card)}  ${loc(ch.name)}`, 20, y, 7, ch.color, "left", { serif: true, outline: "#000" });
            const sp = ch.specialList.map((s2) => `${loc(s2.name)} ${cmdLabel(s2.cmd, s2.btn)}`).join("   ");
            text(sp, 26, y + 10, 6, "#f8f8f8", "left");
            text(`ARCANA FINISH: ${loc(ch.finish.name)} ${cmdLabel(ch.finish.cmd, ch.finish.btn)}`, 26, y + 19, 6, "#f88888", "left");
        });
        if (pages > 1) text(`◀  ${pg + 1} / ${pages}  ▶`, W - 20, y0 + 2, 6, "#e8d8a8", "right");
        text(tr("keys1"), W / 2, H - 22, 6, "#9898a8");
        text(tr("keys2"), W / 2, H - 13, 6, "#9898a8");
    }

    // ---- キャラ選択 ----
    /** カードの並べ方(人数に合わせて1段か2段) */
    function selLayout() {
        const n = ROSTER.length;
        const rows = n <= 6 ? 1 : 2;
        const cols = Math.ceil(n / rows);
        const ch = rows === 1 ? 86 : 46;
        const cw = Math.round(ch / 1.62);
        const gx = rows === 1 ? 14 : Math.min(12, (W - 24 - cols * cw) / Math.max(1, cols - 1));
        const gy = 12;
        const top = rows === 1 ? 40 : 30;
        const pos = (i) => {
            const r = Math.floor(i / cols), c = i % cols;
            const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
            const rowW = inRow * cw + (inRow - 1) * gx;
            return { x: (W - rowW) / 2 + c * (cw + gx), y: top + r * (ch + gy) };
        };
        return { n, rows, cols, cw, ch, pos, bottom: top + rows * (ch + gy) };
    }
    function drawSelectLow(sc) {
        const st = makeStage("cosmos");
        st.draw(g, sc.t, 0);
        g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(0, 0, W, H);
        const L = selLayout();
        ROSTER.forEach((id, i) => {
            const s1 = sc.cur[0] === i && (sc.mode !== "cpu" || sc.step === 0 || sc.done[0]);
            const s2 = (sc.mode === "2p" || ((sc.mode === "cpu" || sc.mode === "practice") && sc.step === 1)) && sc.cur[1] === i;
            const { x, y } = L.pos(i);
            const lift = s1 || s2 ? -3 : 0;
            drawBigCard(x, y + lift, L.cw, L.ch, id, { sel: s1 || s2, t: sc.t + i, pose: (s1 && sc.done[0]) || (s2 && sc.done[1]) ? POSES.win : null });
            if (s1) { g.strokeStyle = "#58e8f8"; g.lineWidth = 1; g.strokeRect(x - 1.5, y + lift - 1.5, L.cw + 3, L.ch + 3); }
            if (s2) { g.strokeStyle = sc.mode === "2p" ? "#f858f8" : "#f8a838"; g.lineWidth = 1; g.strokeRect(x - 3, y + lift - 3, L.cw + 6, L.ch + 6); }
        });
    }

    function drawSelectText(sc) {
        const cpuStep = (sc.mode === "cpu" || sc.mode === "practice") && sc.step === 1;
        text(cpuStep ? tr("selectCpu") : tr("select"), W / 2, 11, 13, "#f6d070", "center", { serif: true, outline: "#3a1c08" });
        const L = selLayout();
        ROSTER.forEach((id, i) => {
            const { x, y } = L.pos(i);
            text(loc(NAMES[id].name), x + L.cw / 2, y + L.ch + 1.5, L.rows === 1 ? 7 : 5, "#f8ecd0", "center", { serif: true, outline: "#2a1408" });
        });
        const show = (slot, x, align, col) => {
            const id = ROSTER[sc.cur[slot]];
            const ch = buildFighter(id);
            const y0 = L.bottom + 2;
            text(`${ch.numeral}  ${loc(ch.card)}  ${loc(ch.name)}`, x, y0, 10, col, align, { serif: true, outline: "#1a0a04" });
            ch.specialList.forEach((s, k) => text(`${loc(s.name)} ${cmdLabel(s.cmd, s.btn)}`, x, y0 + 13 + k * 8.5, 6, "#f8f8f8", align));
        };
        if (sc.mode === "2p") { show(0, 16, "left", "#58e8f8"); show(1, W - 16, "right", "#f858f8"); }
        else if (cpuStep) { show(0, 16, "left", "#58e8f8"); show(1, W - 16, "right", "#f8a838"); }
        else show(0, W / 2, "center", "#58e8f8");
        text(sc.mode === "2p" ? "1P: WASD + F    2P: ←↑→↓ + ,      H / / : CANCEL" : "←↑→↓ SELECT   SPACE / Z OK   ESC / X BACK", W / 2, H - 9, 6, "#9898a8");
    }

    // ---- 勝ち抜き表 ----
    function drawLadderLow(sc) {
        const st = makeStage("cosmos");
        st.draw(g, sc.t, 0);
        g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(0, 0, W, H);
        const L = ctx.ladder;
        // 塔のように縦に並べる(下から)
        const step = Math.min(34, 150 / Math.max(1, L.order.length - 1));
        L.order.forEach((o, i) => {
            const id = o === "final" ? L.me : o;
            const y = 166 - i * step;
            const x = 40;
            const cur = i === L.index;
            const done = i < L.index;
            g.save();
            if (o === "final") { g.translate(x + 15, y + 15); g.rotate(Math.PI); g.translate(-(x + 15), -(y + 15)); }
            drawBigCard(x, y - 10 + (cur ? Math.sin(sc.t * 4) * 1.5 : 0), 30, 44, id, { sel: cur, rev: o === "final", dim: done, t: sc.t });
            g.restore();
            if (done) { g.strokeStyle = "#c83030"; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 30, y + 32); g.stroke(); }
        });
        // 右に自分と相手
        const o = ladderOpp();
        if (!L.opening) {
            drawBigCard(150, 40, 60, 100, L.me, { t: sc.t, sel: true });
            drawBigCard(290, 40, 60, 100, o.id, { t: sc.t + 1, sel: true, rev: o.reversed });
        }
    }
    function drawLadderText(sc) {
        const L = ctx.ladder;
        if (L.opening) {
            data.story.opening.forEach((ln, i) => wrapText(loc(ln), W / 2 + 40, 60 + i * 40, 250, 8, "#f8f0d8"));
            text(tr("next"), W / 2 + 40, H - 16, 6, "#9898a8");
            return;
        }
        const o = ladderOpp();
        const n = L.index + 1, t = L.order.length;
        text(o.reversed ? tr("final") : tr("match", n, t), 250, 12, 12, "#f8d848");
        text(loc(NAMES[L.me].name), 180, 146, 9, "#58e8f8");
        text(tr("vs"), 250, 80, 16, "#f84838");
        text(`${o.reversed ? loc(data.reversed.name) + (lang === "en" ? " " : "") : ""}${loc(NAMES[o.id].name)}`, 320, 146, 9, "#f8a838");
        const q = o.reversed ? data.reversed.intro : data.characters[o.id].intro;
        wrapText(lang === "en" ? `"${loc(q)}"` : `「${loc(q)}」`, 250, 162, 220, 7, "#f8f8f8");
        text(tr("next"), 250, H - 12, 6, "#9898a8");
    }

    // ---- VS 画面 ----
    function drawVsLow(sc) {
        const o = sc.opts;
        makeStage(o.stage || STAGE_OF[o.p2] || "cosmos").draw(g, sc.t, 0);
        g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(0, 0, W, H);
        const k = Math.min(1, sc.t * 3);
        drawBigCard(40 - (1 - k) * 120, 34, 84, 140, o.p1, { t: sc.t, sel: true });
        drawBigCard(W - 124 + (1 - k) * 120, 34, 84, 140, o.p2, { t: sc.t + 1, sel: true, rev: o.reversed });
    }
    function drawVsText(sc) {
        const o = sc.opts;
        banner(tr("vs"), 74, 32, "#ff5838", 1);
        text(loc(NAMES[o.p1].name), 82, 182, 12, "#68e8ff", "center", { serif: true, outline: "#0a0408" });
        text(`${o.reversed ? loc(data.reversed.name) + (lang === "en" ? " " : "") : ""}${loc(NAMES[o.p2].name)}`, W - 82, 182, 12, "#ffb048", "center", { serif: true, outline: "#0a0408" });
        text(loc(data.stages[o.stage || STAGE_OF[o.p2]]?.name), W / 2, 22, 8, "#c8c0e8");
    }

    // ---- 結果など ----
    function drawPanelLow(sc) {
        const st = makeStage(sc.name === "ending" ? "cosmos" : sc.name === "gameover" ? "grave" : "cosmos");
        st.draw(g, sc.t, 0);
        g.fillStyle = sc.name === "gameover" ? "rgba(30,0,0,0.6)" : "rgba(0,0,0,0.45)";
        g.fillRect(0, 0, W, H);
        if (sc.name === "result") drawBigCard(40, 40, 70, 116, sc.winner, { t: sc.t, sel: true, pose: POSES.win });
        if (sc.name === "ending") drawBigCard(30, 34, 84, 140, sc.me, { t: sc.t, sel: true, pose: POSES.win });
        if (sc.name === "continue" || sc.name === "gameover") {
            const id = ctx.ladder?.me || ROSTER[0];
            drawBigCard(W / 2 - 30, 60, 60, 100, id, { t: sc.t, dim: sc.name === "gameover", pose: POSES.lose });
        }
    }
    function drawResultText(sc) {
        text(tr("wins", loc(NAMES[sc.winner].name)), 240, 40, 14, "#f8d848");
        const q = data.characters[sc.winner].winq;
        wrapText(lang === "en" ? `"${loc(q)}"` : `「${loc(q)}」`, 240, 66, 220, 8, "#f8f8f8");
        tx.result.forEach((r, i) => {
            text(r, 240, 120 + i * 14, 9, sc.sel === i ? "#f8f048" : "#b8b0c8");
            if (sc.sel === i) text("▶", 180, 120 + i * 14, 9, "#f8f048");
        });
    }
    function drawContinueText(sc) {
        text(tr("cont"), W / 2, 20, 18, "#f8d848");
        text(String(Math.max(0, Math.floor(sc.count))), W / 2, 166, 20, "#f84838");
        text(tr("contHelp"), W / 2, H - 12, 6, "#c8c8d8");
    }
    function drawGameOverText(sc) {
        text(tr("gameOver"), W / 2, 24, 22, "#f84838");
        text(tr("again"), W / 2, H - 14, 6, "#9898a8");
    }
    function drawEndingText(sc) {
        const lines = data.characters[sc.me].ending_story;
        const n = Math.min(sc.line + 1, lines.length);
        for (let i = 0; i < n; i++) wrapText(loc(lines[i]), 250, 40 + i * 52, 230, 8, "#f8f0d8");
        if (sc.line >= lines.length) text(tr("theEnd"), 250, 160, 18, "#f8d848");
        text(tr("next"), 250, H - 12, 6, "#9898a8");
    }
    function drawPause(sc) {
        out.fillStyle = "rgba(0,0,10,0.85)";
        out.fillRect(0, 0, W, H);
        const ids = sc.twoP ? [sc.f[0].id, sc.f[1].id] : [sc.f[0].id];
        drawMoveList(ids, 14);
        text(tr("paused"), W / 2, 120, 16, "#f8f048");
        text(tr("pauseHelp"), W / 2, 142, 8, "#c8c8d8");
    }

    // ---------------- ループ ----------------
    let acc = 0;
    let last = performance.now();
    let raf = 0;
    let alive = true;

    function step(dt) {
        const sc = ctx.scene;
        if (!sc) return;
        if (sc.name === "fight") {
            if (tapped(["Escape", "KeyP"]) || (padState(0)?.start && !ctx.padStartPrev)) {
                ctx.paused = !ctx.paused;
                audio.setPaused(ctx.paused || ctx.externalPause);
                voice.setPaused(ctx.paused || ctx.externalPause);
            }
            ctx.padStartPrev = !!padState(0)?.start;
            if (ctx.paused) {
                if (tapped(["KeyQ"])) { ctx.paused = false; audio.setPaused(ctx.externalPause); voice.setPaused(false); voice.cancel(); goTitle(); }
                return;
            }
            if (fx.hitstop > 0) { fx.hitstop -= dt; return; }
            let d = dt;
            if (fx.slow > 0) { fx.slow -= dt; d = dt * 0.4; }
            updateFight(sc, d);
            updateFx(d);
            return;
        }
        if (sc.name === "title") updateTitle(sc, dt);
        else if (sc.name === "select") updateSelect(sc, dt);
        else if (sc.name === "ladder") updateLadder(sc, dt);
        else if (sc.name === "vs") updateVs(sc, dt);
        else if (sc.name === "result") updateResult(sc, dt);
        else if (sc.name === "continue") updateContinue(sc, dt);
        else if (sc.name === "ending") updateEnding(sc, dt);
        else if (sc.name === "gameover") updateGameOver(sc, dt);
        updateFx(dt);
    }

    function frame(now) {
        if (!alive) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (ctx.externalPause) { render(); return; }
        acc += dt * (ctx.speed || 1);
        let n = 0;
        const maxSteps = 6 * (ctx.speed || 1);
        while (acc >= STEP && n < maxSteps) {
            step(STEP);
            ctx.pressed.clear();
            ctx.advance = false;
            acc -= STEP;
            n++;
        }
        if (n >= maxSteps) acc = 0;
        render();
    }

    goTitle();
    raf = requestAnimationFrame(frame);
    focusRoot();

    function restart() {
        ctx.paused = false;
        ctx.finished = false;
        goTitle();
    }

    return {
        unmount() {
            alive = false;
            cancelAnimationFrame(raf);
            voice.cancel();
            audio.close?.();
            container.removeEventListener("keydown", onKey);
            container.removeEventListener("keyup", onKey);
            window.removeEventListener("blur", onBlur);
            container.innerHTML = "";
        },
        pause() { ctx.externalPause = true; audio.setPaused(true); voice.setPaused(true); },
        resume() { ctx.externalPause = false; audio.setPaused(ctx.paused); voice.setPaused(ctx.paused); focusRoot(); },
        restart,
        focus: focusRoot,
        // ---- 動作確認用 ----
        debugFight(p1 = "fool", p2 = "death", opts = {}) { startMatch({ mode: opts.mode || "cpu", p1, p2, ...opts }); return true; },
        debugLadder(me = "fool", index = 0) { runStartHost(); startLadder(me); ctx.ladder.index = index; ctx.ladder.opening = false; return true; },
        debugScene() { return ctx.scene; },
        /** 確認用: キャラ(行)×ポーズ(列)を並べた絵。絵の読み込み待ちのあいだは null(少し待って呼び直す) */
        debugPoseSheet(ids, poses, cell = 170) {
            const c = document.createElement("canvas");
            c.width = poses.length * cell; c.height = ids.length * cell;
            const old = g, cc = c.getContext("2d");
            cc.fillStyle = "#8a9aa8"; cc.fillRect(0, 0, c.width, c.height);
            let ready = true;
            g = cc;
            try {
                ids.forEach((id, r) => poses.forEach((p, k) => {
                    const f = makeFighter(id, 0);
                    if (SPRITE_SETS[ctx.gfx] && !handSprite(id, ctx.gfx)?.ready) ready = false;
                    cc.save(); cc.translate(k * cell + cell / 2, r * cell + cell - 12 - FLOOR);
                    drawFighterAt(f, POSES[p], 0, 0);
                    cc.restore();
                }));
            } finally { g = old; }
            return ready ? c.toDataURL() : null;
        },
        debugSpeed(n = 1) { ctx.speed = Math.max(1, n | 0); return ctx.speed; },
        debugSkipIntro() { const sc = ctx.scene; if (sc?.name !== "fight") return false; sc.phase = "fight"; sc.pt = 0; return true; },
        debugHp(side, hp) { const f = ctx.scene?.f?.[side]; if (!f) return false; f.hp = hp; f.shownHp = hp; return true; },
        debugInvincible(on = true) { ctx.invincible = !!on; return ctx.invincible; },
        debugMove(side, key) { const sc = ctx.scene; const f = sc?.f?.[side]; if (!f) return false; if (key === "finish") { startFinish(sc, f, sc.f[1 - side]); return true; } return startMove(f, key); },
        debugAi(side, on = true) { const f = ctx.scene?.f?.[side]; if (!f) return false; f.cpu = on; f.level = f.level || 0.5; return true; },
        debugState() {
            const sc = ctx.scene;
            if (!sc) return null;
            if (sc.name !== "fight") return { scene: sc.name };
            return {
                scene: sc.name, phase: sc.phase, round: sc.round, time: +sc.time.toFixed(1), winner: sc.winner,
                f: sc.f.map((f) => ({ id: f.id, x: Math.round(f.x), y: Math.round(f.y), hp: f.hp, wins: f.wins, state: f.state, move: f.moveKey, face: f.face })),
                projs: sc.projs.map((p) => p.type),
            };
        },
    };
}
