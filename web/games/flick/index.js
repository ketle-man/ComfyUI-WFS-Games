/**
 * FLICK HEART - スーパーカー消しゴムの落としっこ
 *
 * WFS Game Host API v1:
 *   export async function mount(container, host) -> { unmount, pause, resume, restart, focus, debug... }
 * host: apiVersion / lang / settings { difficulty, sound, bgm } / runStart() / stageClear(result) / finish(result)
 *
 * 1970年代後半のスーパーカーブームで流行った「スーパーカー消しゴム」(ゴムの小さな車)を、
 * ノック式ボールペンのお尻で弾いて、相手の車を机から落とす遊び。
 *   - 順番に1回ずつ弾く。相手を全部落とせば勝ち、自分が落ちたら予備の消しゴムを1つ失う
 *   - ← → でペンの向き、↑ ↓ で当てる位置(ずらすと回る)、SPACE / Z 長押しで力をため、離して弾く
 *   - クラシック / スペシャルの2モード。クラシックは単色ゴム、スペシャルはフルカラーの車で、机にアイテム(ワープ・2回打ち・おもり・落とし穴)が出る。
 *     車でふれると手に入り、車が止まってから使う。自分の番に自分で取ればすぐ、押されて取ったら自分の番の最初に使う
 *   - 予備を減らさずに(ノーミスで)勝つと、そのステージの画像がプライベート写真になる
 *   - ステージの合間に改造(ホッチキスの芯・おもり・ペンのバネ…)を1つ選ぶ
 * 車・障害物・ペンはすべてスプライトスタック(stack.js)。車のスライスは tools/flick_cars.py で作る。
 * CPU は物理を先読みして(physics.js の simulateShot)一番よい1発を選び、ステージごとの誤差を足す。
 *
 * 画面は 640×400 の論理解像度(キャンバスは2倍)。机は真上からの 2D を縦に SQ でつぶして描く。
 */
import { loadStrip, makeStack, flipStack, drawRolled, SQ, turnOf } from "./stack.js?v=0.8.1"; // ?v= は ASSET_VER と同じ値に上げる(キャッシュ対策)
import * as PH from "./physics.js?v=0.8.1";
import { makeSfx } from "./sfx.js?v=0.8.1";
import { SONGS } from "./songs.js?v=0.8.1";
import { loadFont, FONT_NAME } from "../../common/retro.js";
import { createAudio } from "../../common/audio.js?v=0.8.1"; // 共通ファイルもキャッシュを避けるため版を付ける

const GAME_ID = "flick";
const ASSET_VER = "0.8.1"; // 画像を差し替えたら上げる(ブラウザのキャッシュ対策)
const W = 640, H = 400;
const TAU = Math.PI * 2;
const DESK_T = 14; // 机の厚み(画面 px)
// 打つ人の顔のパネル(Lucky Heart 風)。150×156 で描いて PANEL_K 倍に縮めて置く(机の奥行きを広く取るため小さめ)
const PANEL_K = 0.72;
const PANEL = { w: Math.round(150 * PANEL_K), h: Math.round(156 * PANEL_K) };
const GAME_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD", "KeyZ", "KeyX", "Space", "Enter", "Escape", "KeyP", "KeyQ"]);
const COL = { white: "#f8f8f8", yellow: "#f8f048", cyan: "#58e8f8", magenta: "#f858f8", green: "#58f858", gray: "#9898a8", red: "#f85858", orange: "#f89838", pink: "#ff78b8", dark: "#101018" };
const RIVAL_COLS = ["#f86060", "#58c8f8", "#f8c040", "#b080f8"];

const TEXT = {
    en: {
        subtitle: "- Supercar Eraser Battle -", start: "PRESS SPACE",
        controls: ["← →  AIM THE PEN", "↑ ↓  HIT OFF-CENTER (SPIN)", "HOLD SPACE / Z  CHARGE - RELEASE TO FLICK", "MOUSE: POINT THE PEN, HOLD AND RELEASE", "ESC / P  PAUSE"],
        rule: "Knock every rival car off the desk. Don't fall off yourself!",
        select: "CHOOSE YOUR ERASER CAR", weight: "WEIGHT", slide: "SLIDE", decide: "SPACE: DECIDE",
        selectPen: "CHOOSE YOUR BALLPOINT PEN", pPower: "SPRING", pGrip: "GRIP", pTwist: "SPIN", pGauge: "STEADY",
        flipped: "FLIPPED!", righting: (n) => `${n} TURNS THE CAR BACK OVER`, rightingMe: "TURNING BACK OVER...",
        yourTurn: "YOUR TURN", cpuTurn: (n) => `${n}'S TURN`, out: "OUT!", selfOut: "YOU FELL OFF!", win: "WIN!",
        lives: "SPARE", spin: "SPIN", power: "POWER", score: "SCORE",
        modeTitle: "CHOOSE A MODE", modeTag: "SPECIAL",
        modes: { normal: ["CLASSIC", "The classic knock-off battle with plain rubber erasers. Only your skill counts.", ""], special: ["SPECIAL", "Full-color painted cars, and items appear on the desk. Touch one with a car to get it.", "Got it on your own shot: used as soon as the cars stop. Pushed into it: used at the start of your turn."] },
        itemGot: (n) => `${n}!`, itemLater: (n) => `${n}: NEXT TURN`, itemUse: (who, n) => `${who}: ${n}`, you: "YOU",
        placeWarp: "WARP: CHOOSE WHERE TO MOVE", placeHole: "PITFALL: CHOOSE WHERE TO DIG", placeHint: "ARROWS / MOUSE: MOVE   SPACE / CLICK: DECIDE   X: SKIP", again: "ONE MORE SHOT!",
        tuneTitle: "TUNE-UP: PICK ONE", tuneHint: "← → CHOOSE   SPACE DECIDE",
        paused: "PAUSE", pauseHint: "ESC: RESUME   Q: GIVE UP",
        overTitle: "GAME OVER", cont: (n) => `RETRY STAGE ${n}`, giveUp: "GIVE UP", theEnd: "CHAMPION!", toTitle: "SPACE: BACK TO TITLE",
        privateShot: "NO-MISS WIN: PRIVATE PHOTO", victoryShot: "A commemorative picture will be generated.", thinking: "...", spareLeft: (n) => `SPARE ERASERS: ${n}`,
        clear: "STAGE CLEAR", sel: "▶",
    },
    ja: {
        subtitle: "- スーパーカー消しゴム -", start: "SPACE でスタート",
        controls: ["← →  ペンの向き", "↑ ↓  当てる位置をずらす(回転)", "SPACE / Z 長押しで力をためて、離して弾く", "マウス: ペンを向けて、押して離す", "ESC / P  一時停止"],
        rule: "相手の車を全部机から落とせば勝ち。自分が落ちたらアウト！",
        select: "消しゴムを選んでね", weight: "重さ", slide: "すべり", decide: "SPACE: 決定",
        selectPen: "ボールペンを選んでね", pPower: "バネ", pGrip: "グリップ", pTwist: "回転", pGauge: "ためやすさ",
        flipped: "ひっくり返った！", righting: (n) => `${n}は車を起こしている`, rightingMe: "車を起こしている……",
        yourTurn: "あなたの番", cpuTurn: (n) => `${n}の番`, out: "アウト！", selfOut: "落ちちゃった！", win: "勝ち！",
        lives: "予備", spin: "回転", power: "力", score: "SCORE",
        modeTitle: "モードを選んでね", modeTag: "スペシャル",
        modes: { normal: ["クラシック", "単色ゴムの消しゴムで、いつもの落としっこ。腕だけが頼り。", ""], special: ["スペシャル", "車はフルカラーの塗装。机にアイテムが出る。車でふれると手に入る。", "自分の番に自分で取れば、車が止まってすぐ使う。押されて取ったら、次の自分の番の最初に使う。"] },
        itemGot: (n) => `${n} ゲット！`, itemLater: (n) => `${n}: 次の番で使う`, itemUse: (who, n) => `${who}: ${n}`, you: "あなた",
        placeWarp: "ワープ: 移動する場所を選んでね", placeHole: "落とし穴: 掘る場所を選んでね", placeHint: "矢印 / マウス: 動かす   SPACE / クリック: 決定   X: 使わない", again: "もう1回！",
        tuneTitle: "改造: 1つ選ぶ", tuneHint: "← → 選択   SPACE 決定",
        paused: "一時停止", pauseHint: "ESC: 再開   Q: あきらめる",
        overTitle: "GAME OVER", cont: (n) => `STAGE ${n} をやり直す`, giveUp: "あきらめる", theEnd: "優勝！", toTitle: "SPACE: タイトルへ",
        privateShot: "ノーミスで勝利: プライベート写真", victoryShot: "記念カットを生成します。", thinking: "……", spareLeft: (n) => `予備の消しゴム: あと${n}個`,
        clear: "STAGE CLEAR", sel: "▶",
    },
    zh: {
        subtitle: "- 超跑橡皮擦 -", start: "按 SPACE 开始",
        controls: ["← →  笔的方向", "↑ ↓  错开击打位置(旋转)", "按住 SPACE / Z 蓄力，松开弹出", "鼠标: 用笔对准，按下后松开", "ESC / P  暂停"],
        rule: "把对手的车全部弹下桌子就赢。自己掉下去就出局！",
        select: "选择你的橡皮车", weight: "重量", slide: "滑行", decide: "SPACE: 决定",
        selectPen: "选择你的圆珠笔", pPower: "弹簧", pGrip: "抓力", pTwist: "旋转", pGauge: "蓄力稳定",
        flipped: "翻车了！", righting: (n) => `${n}正在把车翻回来`, rightingMe: "正在把车翻回来……",
        yourTurn: "轮到你了", cpuTurn: (n) => `轮到${n}`, out: "出局！", selfOut: "掉下去了！", win: "胜利！",
        lives: "备用", spin: "旋转", power: "力度", score: "SCORE",
        modeTitle: "选择模式", modeTag: "特别",
        modes: { normal: ["经典", "用单色橡皮车进行经典的弹落对战，全凭技术。", ""], special: ["特别", "车身为全彩涂装，桌上会出现道具，用车碰到就能获得。", "自己回合自己拿到：车停下后立即使用。被撞而拿到：在自己回合开始时使用。"] },
        itemGot: (n) => `获得${n}！`, itemLater: (n) => `${n}: 下回合使用`, itemUse: (who, n) => `${who}: ${n}`, you: "你",
        placeWarp: "瞬移: 选择移动的位置", placeHole: "陷阱: 选择挖洞的位置", placeHint: "方向键 / 鼠标: 移动   SPACE / 点击: 决定   X: 不使用", again: "再弹一次！",
        tuneTitle: "改装: 选择一项", tuneHint: "← → 选择   SPACE 决定",
        paused: "暂停", pauseHint: "ESC: 继续   Q: 放弃",
        overTitle: "GAME OVER", cont: (n) => `重来 STAGE ${n}`, giveUp: "放弃", theEnd: "夺冠！", toTitle: "SPACE: 返回标题",
        privateShot: "无失误获胜: 私人照片", victoryShot: "将生成纪念照。", thinking: "……", spareLeft: (n) => `备用橡皮擦: 还剩${n}个`,
        clear: "STAGE CLEAR", sel: "▶",
    },
};

// 改造(ステージの合間に1つ選ぶ。重ねがけできる)
const TUNES = {
    staple: { fric: 0.85, name: { en: "Staple Runners", ja: "ホッチキスの芯", zh: "订书钉滑轨" }, desc: { en: "Staples on the bottom. Slides farther.", ja: "裏に芯を貼る。よく滑る。", zh: "底部贴订书钉，滑得更远。" } },
    glue: { fric: 1.18, name: { en: "Glued Tires", ja: "タイヤに接着剤", zh: "轮胎涂胶" }, desc: { en: "Grippy tires. Stops short of the edge.", ja: "よく止まる。ふちで踏ん張る。", zh: "抓地力强，能在边缘停住。" } },
    weight: { m: 1.22, name: { en: "Lead Weight", ja: "おもりを埋める", zh: "埋入配重" }, desc: { en: "Heavier. Hard to push, hits harder.", ja: "重くなる。押されにくく当たりが重い。", zh: "变重，不易被推，撞击更猛。" } },
    spring: { power: 1.12, name: { en: "Strong Pen Spring", ja: "ペンのバネを強化", zh: "强化笔弹簧" }, desc: { en: "Your flicks are stronger.", ja: "弾く力が強くなる。", zh: "弹出的力量更强。" } },
    shave: { m: 0.86, name: { en: "Hollowed Out", ja: "裏をくり抜く", zh: "掏空底部" }, desc: { en: "Lighter. Flies farther, easier to push.", ja: "軽くなる。よく飛ぶが押されやすい。", zh: "变轻，飞得远但容易被推。" } },
};

/**
 * ボールペン(どれも架空のデザイン)。ノック側で車を弾く。
 *   shape: 軸の断面 round | box | hex | tri、rad: 太さ(半径 px)
 *   power: バネの強さ、grip: ノックが面で滑りにくいか(強いと押した向きへまっすぐ、弱いと面の向きへ押し出す)
 *   twist: 当てる位置をずらしたときの回りやすさ、charge: ゲージの速さ(遅いほど力を合わせやすい)
 * プレイヤーは最初の 3本から選ぶ。ほかはライバルの持ちペン(who ごと)。
 */
const PENS = {
    cuby: {
        shape: "box", rad: 3.6, body: "#3a74d8", grip: "#e8ecf4", accent: "#f0d040", knock: "#3a74d8", knockBox: true,
        power: 1.08, grip_: 0.9, twist: 1.0, charge: 1.0,
        name: { en: "CUBY", ja: "キュービィ", zh: "方块笔" },
        desc: { en: "Chunky square barrel and a stiff spring. The flat knock bites the car and pushes straight where you aim.", ja: "角ばった太軸と強いバネ。平らなノックが面に食いつき、狙った向きへまっすぐ押す。", zh: "方形粗杆、强力弹簧。平头按钮咬住车身，朝瞄准方向笔直推出。" },
    },
    roundy: {
        shape: "round", rad: 3.0, body: "#f0f0ea", grip: "#e05050", accent: "#c8c8d0", knock: "#e05050",
        power: 1.0, grip_: 0.3, twist: 0.9, charge: 0.7,
        name: { en: "ROUND KNOCK", ja: "マルノック", zh: "圆头笔" },
        desc: { en: "The round knock slips on the car and pushes off the face it hits. Slow gauge, easy to set the power.", ja: "丸いノックは面で滑り、当たった面の向きへ押し出す。ゲージがゆっくりで力を合わせやすい。", zh: "圆头会在车身上打滑，沿被击中的面推出。蓄力条慢，容易控制力度。" },
    },
    trigo: {
        shape: "tri", rad: 3.8, body: "#40b070", grip: "#205838", accent: "#e8e8e8", knock: "#e8e8e8",
        power: 0.95, grip_: 0.65, twist: 1.6, charge: 0.9,
        name: { en: "TRI-GRIP", ja: "サンカクグリップ", zh: "三角握笔" },
        desc: { en: "Triangular grip for precise off-center hits. Spins the car hard when you hit its side.", ja: "三角グリップで端を正確に突ける。当てる位置をずらすと車が大きく回る。", zh: "三角握把，能精准击打边缘。偏离中心击打时车会大幅旋转。" },
    },
    brass: { shape: "round", rad: 3.2, body: "#b08a40", grip: "#6a4a20", accent: "#e8d080", knock: "#e8d080", power: 1.0, grip_: 0.55, twist: 1, charge: 1 },
    slim: { shape: "round", rad: 2.4, body: "#c8ccd4", grip: "#5a5e68", accent: "#f8f8f8", knock: "#f8f8f8", power: 0.96, grip_: 0.7, twist: 1.1, charge: 1 },
    pastel: { shape: "round", rad: 3.0, body: "#f4b8d0", grip: "#ffffff", accent: "#a8d8f0", knock: "#a8d8f0", power: 0.95, grip_: 0.5, twist: 1, charge: 1 },
    quad: { shape: "round", rad: 4.3, body: "#f4f4ee", grip: "#9098a8", accent: "#9098a8", knock: "#f4f4ee", quad: true, power: 1.0, grip_: 0.6, twist: 1, charge: 1 },
    exec: { shape: "hex", rad: 3.5, body: "#202024", grip: "#202024", accent: "#d8b040", knock: "#d8b040", power: 1.1, grip_: 0.8, twist: 1, charge: 1 },
    royal: { shape: "box", rad: 3.6, body: "#6a3a9a", grip: "#2a1a3a", accent: "#e8c860", knock: "#6a3a9a", knockBox: true, power: 1.12, grip_: 0.9, twist: 1, charge: 1 },
};
const PLAYER_PENS = ["cuby", "roundy", "trigo"];

/**
 * スペシャルモードのアイテム。車でふれると手に入り、車が止まってから使う。
 *   warp: 好きな場所へ移動、double: 続けてもう1回打てる、heavy: 1周のあいだ重くなる、hole: 好きな所に落とし穴
 */
const ITEMS = {
    warp: { color: "#58e8f8", name: { en: "WARP", ja: "ワープ", zh: "瞬移" }, desc: { en: "Move anywhere", ja: "好きな場所へ移動", zh: "移动到任意位置" } },
    double: { color: "#f89838", name: { en: "DOUBLE SHOT", ja: "2回打ち", zh: "连弹" }, desc: { en: "Flick twice in a row", ja: "続けてもう1回打てる", zh: "连续弹两次" } },
    heavy: { color: "#b8c0d0", name: { en: "WEIGHT", ja: "おもり", zh: "配重" }, desc: { en: "Heavier for one lap", ja: "1周のあいだ重くなる", zh: "一轮内变重" } },
    hole: { color: "#f8d040", name: { en: "PITFALL", ja: "落とし穴", zh: "陷阱" }, desc: { en: "Dig a hole anywhere", ja: "好きな所に穴をあける", zh: "在任意位置挖洞" } },
};
const ITEM_KINDS = Object.keys(ITEMS);
const ITEM_MAX = 3;      // 机の上に同時に出ている数
const HOLE_R = 13;       // 落とし穴の半径
const HEAVY_K = 1.6;     // おもりの重さの倍率
const PEN_OF = { gen: "brass", takumi: "slim", ruri: "pastel", hakase: "quad", gouda: "exec", mikado: "royal" };
const penPhys = (id) => { const p = PENS[id] || PENS.cuby; return { grip: p.grip_, twist: p.twist }; };

let dataCache = null;
async function loadData() {
    if (!dataCache) dataCache = await (await fetch(new URL(`./stages.json?v=${ASSET_VER}`, import.meta.url), { cache: "no-cache" })).json();
    return dataCache;
}

// ---------- 小さな道具 ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    return [c, c.getContext("2d")];
}
function seeded(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mul = (c, k) => c.map((v) => clamp(Math.round(v * k), 0, 255));

/** 手続きでスライスを作る: fn(u, v, z) が [r,g,b] か null を返す */
function genStack(w, h, count, fn) {
    const slices = [];
    for (let z = 0; z < count; z++) {
        const d = new Uint8ClampedArray(w * h * 4);
        for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
            const c = fn(u, v, z);
            if (!c) continue;
            const i = (v * w + u) * 4;
            d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
        }
        slices.push(d);
    }
    return makeStack(slices, w, h);
}

/** 障害物のスタック(机の上の小物) */
function obstacleStack(o) {
    const k = o.kind;
    if (o.type === "circle") {
        const r = o.r, S = Math.ceil(r * 2) + 2, c0 = (S - 1) / 2;
        const prof = {
            bottle: { n: 26, rad: (z) => (z < 14 ? r : z < 18 ? r * (1 - (z - 14) * 0.12) : r * 0.5), col: (z, d) => (z > 22 ? [90, 120, 200] : mul([120, 210, 200], d > 0.75 ? 0.82 : 1.05)) },
            sugar: { n: 16, rad: (z) => (z < 12 ? r : z < 14 ? r * 0.8 : r * 0.35), col: (z, d) => (z >= 12 ? [200, 180, 140] : mul([235, 235, 228], d > 0.8 ? 0.85 : 1)) },
            cup: { n: 14, rad: (z) => r * (0.78 + z * 0.018), col: (z, d) => (z === 13 ? (d < 0.82 ? [70, 40, 25] : [245, 245, 240]) : mul([245, 242, 236], d > 0.85 ? 0.84 : 1)), hollow: 13 },
            mug: { n: 18, rad: () => r, col: (z, d) => (z === 17 ? (d < 0.8 ? [60, 35, 20] : [60, 110, 180]) : mul([60, 110, 180], d > 0.85 ? 0.8 : 1)) },
            trophy: { n: 30, rad: (z) => (z < 4 ? r : z < 14 ? r * 0.3 : r * (0.45 + (z - 14) * 0.035)), col: (z, d) => mul([240, 200, 70], d > 0.7 ? 0.78 : 1.08) },
        }[k] || { n: 12, rad: () => r, col: () => [200, 200, 200] };
        return genStack(S, S, prof.n, (u, v, z) => {
            const d = Math.hypot(u - c0, v - c0) / prof.rad(z);
            if (d > 1) return null;
            return prof.col(z, d);
        });
    }
    // 長方形の小物: u = 長さ方向、v = 幅方向
    const w = Math.round(o.w), h = Math.round(o.h);
    const base = hex(o.color || "#cccccc");
    if (k === "pencil") return pencilStack(o, 0);
    if (k === "case") {
        return genStack(w, h, 12, (u, v, z) => {
            const e = Math.min(u, w - 1 - u, v, h - 1 - v);
            if (z > 9 && e < z - 9) return null;
            if (z === 6 && e === 0) return mul(base, 0.6); // ファスナー
            return mul(base, z > 9 ? 1.1 : 1);
        });
    }
    if (k === "keyboard") {
        return genStack(w, h, 5, (u, v, z) => {
            if (z === 4) { // キー
                const ku = u % 8, kv = v % 8;
                if (u < 2 || v < 2 || u > w - 3 || v > h - 3 || ku === 0 || kv === 0) return null;
                return [235, 235, 228];
            }
            return mul(base, z === 3 ? 0.9 : 0.8);
        });
    }
    return genStack(w, h, 8, () => base);
}

/** 動く小物か(軽い鉛筆・ペン。重い物は動かない) */
const isProp = (o) => o.kind === "pencil";
const ROLL_FRAMES = 6;

/**
 * 鉛筆のスタック。phase: 軸まわりに転がった角度。
 * 六角(hex)は面ごとに明るさが違い、1つの面に金の文字が入る。丸(round)は白い帯が回る。
 * 転がると絵が変わって見えるよう、ROLL_FRAMES 枚を作って使い分ける。
 */
function pencilStack(o, phase) {
    const w = Math.round(o.w), h = Math.round(o.h), n = 6;
    const base = hex(o.color || "#e8b030");
    const hexShape = (o.shape || "hex") === "hex";
    const F = Math.PI / 3;
    return genStack(w, h, n, (u, v, z) => {
        const cy = (h - 1) / 2;
        const dv = (v - cy) / (h / 2), dz = (z + 0.5) / n * 2 - 1;
        const rad = Math.hypot(dv, dz), th = Math.atan2(dz, dv);
        let face = 0, lit;
        if (hexShape) {
            const tl = th - phase;
            face = ((Math.round(tl / F) % 6) + 6) % 6;
            if (rad * Math.cos(tl - face * F) > 0.98) return null;
            lit = 0.82 + 0.3 * Math.sin(face * F + phase); // 上を向いた面ほど明るい
        } else {
            if (rad > 1.08) return null;
            lit = 0.84 + 0.26 * dz;
        }
        if (u < 10) { // 削った先
            const t = u / 10;
            if (rad > t + 0.15) return null;
            return u < 3 ? [50, 50, 55] : [230, 200, 150];
        }
        if (u > w - 7) return u > w - 3 ? [240, 140, 150] : mul([200, 200, 205], lit); // 消しゴムと金具
        if (hexShape) {
            if (face === 0 && u > 22 && u < w - 26 && u % 6 < 3) return [236, 206, 96]; // 金の文字
        } else {
            let d = Math.abs(th - phase) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d;
            if (d < 0.55 && u > 18 && u < w - 20) return mul([245, 245, 240], lit); // 白い帯
        }
        return mul(base, lit);
    });
}

/** ボールペンのスタック(PENS の 1本)。機首(+v)がノック側 = 車に当たる側 */
function penStack(def) {
    const rad = def.rad, h = def.rad > 4 ? 100 : def.rad < 2.6 ? 108 : 104;
    const w = 2 * Math.ceil(rad) + 1, n = w;
    const c0 = (w - 1) / 2, zc = (n - 1) / 2;
    const body = hex(def.body), grip = hex(def.grip), acc = hex(def.accent), knock = hex(def.knock);
    const QUAD = [[220, 60, 60], [60, 110, 220], [60, 170, 90], [30, 30, 34]];
    const inside = (du, dz, r) => {
        switch (def.shape) {
            case "box": return Math.max(Math.abs(du), Math.abs(dz)) <= r * 0.92 && Math.hypot(du, dz) <= r * 1.2;
            case "hex": return Math.abs(dz) <= r * 0.88 && Math.abs(du) * 0.87 + Math.abs(dz) * 0.5 <= r * 0.9;
            case "tri": {
                if (Math.hypot(du, dz) > r * 1.05) return false;
                for (const k of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) if (du * Math.cos(k) + dz * Math.sin(k) > r * 0.62) return false;
                return true;
            }
            default: return Math.hypot(du, dz) <= r;
        }
    };
    return genStack(w, h, n, (u, v, z) => {
        const du = u - c0, dz = z - zc;
        const lit = z >= n - 2 ? 1.1 : z <= 1 ? 0.8 : 1;
        if (v < 10) { // 先(金属)
            if (Math.hypot(du, dz) > 0.6 + v * 0.26) return null;
            return mul([190, 190, 196], lit);
        }
        if (v > h - 9) { // ノック
            if (def.knockBox) { if (!inside(du, dz, rad * 0.95)) return null; return mul(knock, lit * 1.05); }
            if (def.quad) { // 4色ペン: 色ごとのノックが4本
                if (Math.abs(du) > rad * 0.8 || Math.abs(dz) > rad * 0.8) return null;
                return mul(QUAD[(du < 0 ? 0 : 1) + (dz < 0 ? 0 : 2)], lit);
            }
            if (Math.hypot(du, dz) > rad * 0.62) return null;
            return mul(knock, lit);
        }
        if (v > h - 12) { if (!inside(du, dz, rad * 1.04)) return null; return mul(acc, lit); } // 口金
        if (!inside(du, dz, rad)) return null;
        if (v < 28) return mul(grip, lit);                                              // グリップ
        if (v > h - 40 && v < h - 15 && u === 0 && z >= zc) return mul(acc, lit);         // クリップ
        return mul(body, lit);
    });
}

// ---------- 顔グラ(32×32 のドット絵) ----------
const LOOKS = {
    heroine: { bg: ["#7a3c20", "#3a1a0c"], hair: "#8a4a2a", hairD: "#5c2c16", eye: "#d89020", shirt: "#f4f4ee", shirt2: "#3c64a8", style: "pony", band: "#e03838", straps: true },
    gen: { bg: ["#3c5a2c", "#1a2c12"], hair: "#c8c8c8", hairD: "#909090", eye: "#4a3020", shirt: "#4a8a4a", shirt2: "#e8e0c8", style: "short", band: "#f4f4f4", mustache: true, skin: "#e8c0a0" },
    takumi: { bg: ["#2c3c5c", "#121a2c"], hair: "#24242c", hairD: "#14141a", eye: "#2c3040", shirt: "#f0f0f4", shirt2: "#3858c8", style: "short", tie: true },
    ruri: { bg: ["#5c2c40", "#2a1220"], hair: "#1c1828", hairD: "#100c18", eye: "#30a070", shirt: "#3a2820", shirt2: "#f4f0e8", style: "long" },
    hakase: { bg: ["#2c4c4c", "#122424"], hair: "#6a5038", hairD: "#463020", eye: "#305070", shirt: "#f4f4f4", shirt2: "#c8c8d0", style: "messy", glasses: true },
    gouda: { bg: ["#4c3c2c", "#241a12"], hair: "#3a3a40", hairD: "#202024", eye: "#3a2a20", shirt: "#3a3c4c", shirt2: "#c03030", style: "slick", tie: true, brows: true, skin: "#ecc4a4" },
    mikado: { bg: ["#3c2c5c", "#1a122c"], hair: "#e0e0f0", hairD: "#a8a8c8", eye: "#a040e0", shirt: "#4a2c7a", shirt2: "#e0c060", style: "long" },
};
function paintPortrait(look) {
    const P = LOOKS[look] || LOOKS.heroine;
    const [c, g] = makeCanvas(32, 32);
    const gr = g.createLinearGradient(0, 0, 0, 32);
    gr.addColorStop(0, P.bg[0]); gr.addColorStop(1, P.bg[1]);
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    const px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const skin = P.skin || "#f7d6be";
    if (P.style === "long") { px(6, 10, 20, 20, P.hairD); px(5, 14, 22, 14, P.hairD); }
    // 体
    px(5, 26, 22, 6, P.shirt); px(11, 25, 10, 3, P.shirt);
    if (P.straps) { px(9, 26, 3, 6, P.shirt2); px(20, 26, 3, 6, P.shirt2); px(11, 29, 10, 3, P.shirt2); }
    else px(5, 29, 22, 1, P.shirt2);
    if (P.tie) { px(15, 25, 2, 6, P.shirt2); px(14, 25, 4, 1, P.shirt2); }
    px(13, 22, 6, 4, "#efc4a8");
    // 顔
    px(9, 9, 14, 13, skin); px(10, 22, 12, 1, skin); px(11, 23, 10, 1, "#e8b898");
    // 髪
    px(8, 5, 16, 5, P.hair); px(7, 7, 18, 4, P.hair); px(7, 10, 3, 7, P.hair); px(22, 10, 3, 7, P.hair);
    if (P.style === "messy") { px(6, 4, 3, 3, P.hair); px(14, 3, 4, 2, P.hair); px(23, 5, 3, 3, P.hair); px(10, 9, 4, 2, P.hair); }
    else if (P.style === "slick") { px(8, 5, 16, 3, P.hairD); px(9, 9, 14, 1, skin); }
    else { px(10, 9, 3, 2, P.hair); px(14, 9, 2, 3, P.hair); px(18, 9, 3, 2, P.hair); }
    px(9, 5, 14, 1, P.hairD);
    if (P.style === "long") { px(6, 14, 3, 12, P.hair); px(23, 14, 3, 12, P.hair); }
    if (P.style === "pony") { px(24, 8, 4, 3, P.hair); px(26, 10, 3, 9, P.hair); px(27, 18, 2, 3, P.hairD); }
    if (P.band) px(8, 7, 16, 1, P.band);
    // 目
    for (const ex of [11, 18]) {
        px(ex, 14, 4, 4, "#ffffff"); px(ex + 1, 14, 2, 4, P.eye); px(ex + 1, 15, 2, 2, "#0c1a20"); px(ex + 1, 14, 1, 1, "#ffffff");
        px(ex - 1, 13, 6, 1, P.brows ? "#18141c" : "#2a2030");
        if (P.brows) px(ex - 1, 12, 6, 1, "#18141c");
    }
    if (P.glasses) { g.strokeStyle = "#202028"; g.lineWidth = 1; g.strokeRect(9.5, 13.5, 7, 5); g.strokeRect(16.5, 13.5, 7, 5); }
    px(12, 19, 1, 1, "#f0a8a0"); px(20, 19, 1, 1, "#f0a8a0");
    if (P.mustache) { px(12, 19, 8, 2, P.hair); px(15, 21, 3, 1, "#a05050"); }
    else px(15, 20, 3, 1, "#c86870");
    return c;
}

// ---------- 机と背景(1x のドット絵) ----------
const THEMES = {
    dagashi: { top: [214, 160, 104], face: [150, 98, 56], lip: [236, 192, 140], grain: 0.13, kind: "wood", bg: "concrete" },
    cafe: { top: [128, 76, 46], face: [80, 44, 24], lip: [170, 110, 70], grain: 0.16, kind: "wood", bg: "checker" },
    lecture: { top: [224, 186, 134], face: [160, 120, 76], lip: [244, 214, 170], grain: 0.1, kind: "wood", bg: "lino" },
    office: { top: [196, 198, 196], face: [130, 132, 136], lip: [228, 230, 228], grain: 0.04, kind: "laminate", bg: "carpet" },
    final: { top: [46, 130, 84], face: [150, 110, 40], lip: [230, 190, 80], grain: 0.05, kind: "felt", bg: "stage" },
};
function bgColor(theme, x, y, rnd) {
    switch (theme.bg) {
        case "concrete": { const n = rnd(); const sun = y < 120 ? 1.08 : 1; return mul([150, 146, 138], (0.92 + n * 0.12) * sun); }
        case "checker": { const c = ((x >> 4) + (y >> 3)) & 1; return mul(c ? [196, 168, 120] : [110, 70, 50], 0.95 + rnd() * 0.06); }
        case "lino": { const line = (x % 40 === 0) || (y % 24 === 0); return mul([120, 134, 146], line ? 0.82 : 0.96 + rnd() * 0.06); }
        case "carpet": { const t = ((x >> 5) + (y >> 4)) & 1; return mul(t ? [70, 86, 110] : [62, 78, 100], 0.9 + rnd() * 0.16); }
        case "stage": {
            const s1 = Math.max(0, 1 - Math.abs(x - 160 - y * 0.3) / 90), s2 = Math.max(0, 1 - Math.abs(x - 480 + y * 0.3) / 90);
            const k = 0.5 + (s1 + s2) * 0.5;
            return mul([30, 26, 60], k * (0.95 + rnd() * 0.08));
        }
        default: return [40, 40, 40];
    }
}

export async function mount(container, host = {}) {
    const lang = TEXT[host.lang] ? host.lang : "en";
    const tr = (k, ...a) => { const v = TEXT[lang][k] ?? TEXT.en[k] ?? k; return typeof v === "function" ? v(...a) : v; };
    const loc = (obj) => (obj && (obj[lang] || obj.en)) || "";
    const cardName = (def) => loc(def.name).replace(/^STAGE\s*\d+\s*/, "");
    const settings = { difficulty: "normal", sound: true, bgm: true, ...(host.settings || {}) };
    const [data] = await Promise.all([loadData(), loadFont()]);
    const stages = data.stages;
    const DIFF = {
        easy: { lives: 5, aim: 1.6, guide: true },
        normal: { lives: 3, aim: 1, guide: true },
        hard: { lives: 2, aim: 0.55, guide: false },
    }[settings.difficulty] || { lives: 3, aim: 1, guide: true };
    const audio = createAudio({ sound: settings.sound !== false, bgm: settings.bgm !== false, songs: SONGS });
    const sfx = makeSfx(audio);
    // BGM は songs.js のファミコン風の曲(矩形波・三角波・ノイズをブラウザで鳴らす)

    // ---------- DOM ----------
    container.innerHTML = "";
    const root = document.createElement("div");
    root.tabIndex = 0;
    root.style.cssText = "width:100%;height:100%;outline:none;position:relative;overflow:hidden;background:#000;";
    container.appendChild(root);
    const canvas = document.createElement("canvas");
    canvas.width = W * 2; canvas.height = H * 2;
    canvas.style.cssText = `position:absolute;left:50%;top:50%;width:${W}px;height:${H}px;transform-origin:0 0;image-rendering:pixelated;`;
    root.appendChild(canvas);
    const g = canvas.getContext("2d");
    const fit = () => {
        const s = Math.min(root.clientWidth / W, root.clientHeight / H) || 1;
        canvas.style.transform = `scale(${s}) translate(-50%, -50%)`;
    };
    const ro = new ResizeObserver(fit);
    ro.observe(root);
    fit();

    // ---------- 素材 ----------
    const carDefs = data.cars;
    // クラシックは単色ゴム(cars/<id>.png)、スペシャルは塗装したフルカラー(cars/<id>_color.png)
    const stacks = {}, colorStacks = {};
    await Promise.all(Object.entries(carDefs).flatMap(([id, d]) => [
        loadStrip(new URL(`./cars/${id}.png?v=${ASSET_VER}`, import.meta.url).href, d.slices).then((s) => { stacks[id] = s; }),
        loadStrip(new URL(`./cars/${id}_color.png?v=${ASSET_VER}`, import.meta.url).href, d.slices).then((s) => { colorStacks[id] = s; }),
    ]));
    const penStacks = {};
    for (const id of Object.keys(PENS)) penStacks[id] = penStack(PENS[id]);
    const flipped = {}, colorFlipped = {};
    for (const id of Object.keys(stacks)) { flipped[id] = flipStack(stacks[id]); colorFlipped[id] = flipStack(colorStacks[id]); }
    const carSet = (mode) => (mode === "special" ? colorStacks : stacks);
    const runCars = () => carSet(run?.mode);
    const portraits = {};
    for (const k of Object.keys(LOOKS)) portraits[k] = paintPortrait(k);
    // ComfyUI で描いた顔(faces/<who>_<expr>.webp、会話用は <who>_icon.webp)。読めなければドット絵の顔のまま
    const faces = {};
    const FACE_EXPRS = ["idle", "blink", "smile", "shock", "icon"];
    const loadImg = (url) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = url; });
    await Promise.all(Object.keys(LOOKS).flatMap((who) => FACE_EXPRS.map(async (ex) => {
        const im = await loadImg(new URL(`./faces/${who}_${ex}.webp?v=${ASSET_VER}`, import.meta.url).href);
        if (im) (faces[who] ||= {})[ex] = im;
    })));
    // アイテムのドット絵(11×11)
    const ICON_ROWS = {
        warp: ["...BBBBB...", "..BCCCCCB..", ".BCC...CCB.", "BCC..W..CCB", "BC..WWW..CB", "BC.WWWWW.CB", "BC..WWW..CB", "BCC..W..CCB", ".BCC...CCB.", "..BCCCCCB..", "...BBBBB..."],
        double: ["..OOOOOOO..", ".OYYYYYYYO.", "OYYY###YYYO", "OYY#YYY#YYO", "OYYYYYY#YYO", "OYYYYY#YYYO", "OYYYY#YYYYO", "OYYY#YYYYYO", "OYY#####YYO", ".OYYYYYYYO.", "..OOOOOOO.."],
        heavy: ["....DDD....", "...D...D...", "...D...D...", "..DDDDDDD..", "..DLLLGGD..", ".DGLGGGGGD.", ".DGLGGGGGD.", "DGLGGGGGGGD", "DGGGGGGGGGD", "DGGGGGGGGGD", "DDDDDDDDDDD"],
        hole: ["...YYKKY...", ".YK.....KY.", "K..#####..Y", "Y.#######.K", "Y.#######.K", "K.#######.Y", "K..#####..Y", ".YK.....KY.", "...KYYKK...", "...........", "..........."],
    };
    const ICON_PAL = { B: "#1850a0", C: "#58e8f8", W: "#ffffff", O: "#a04810", Y: "#f8d040", "#": "#3a1800", D: "#383c48", G: "#8890a0", L: "#d8dce8", K: "#202020" };
    const itemIcons = {};
    for (const [k, rows] of Object.entries(ICON_ROWS)) {
        const [c, cg] = makeCanvas(11, 11);
        rows.forEach((row, y) => [...row].forEach((ch, x) => {
            let col = ICON_PAL[ch];
            if (k === "hole" && ch === "#") col = "#000000";
            if (col) { cg.fillStyle = col; cg.fillRect(x, y, 1, 1); }
        }));
        itemIcons[k] = c;
    }

    // ---------- 状態 ----------
    const ctx = { state: "title", paused: false, externalPause: false, finished: false, t: 0, story: null, banner: null, menu: null, popups: [], parts: [], decals: [] };
    let run = null;      // 1回のプレイ
    let st = null;       // 今のステージ
    let world = null;    // 物理の世界
    let meta = {};       // 車 id -> { who, name, color, stack, isPlayer }
    let layers = null;   // { bg, desk }
    let view = { ox: 0, oy: 0 };
    let panelPos = { x: 4, y: H - PANEL.h - 22 };
    const sx = (x) => x + view.ox;
    const sy = (y) => y * SQ + view.oy;
    const timers = [];
    const later = (sec, fn) => timers.push({ t: sec, fn });

    // ---------- 入力 ----------
    const held = new Set();
    const taps = new Set();
    const KEYMAP = {
        ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
        KeyZ: "fire", Space: "fire", KeyX: "back", Enter: "ok", Escape: "pause", KeyP: "pause", KeyQ: "quit",
    };
    const onKey = (e) => {
        e.stopPropagation();
        if (GAME_KEYS.has(e.code)) e.preventDefault();
        const a = KEYMAP[e.code];
        if (!a) return;
        if (e.type === "keydown") {
            audio.unlock();
            if (!e.repeat) { taps.add(a); if (a === "fire") taps.add("ok"); }
            held.add(a);
        } else held.delete(a);
    };
    const onBlur = () => held.clear();
    container.addEventListener("keydown", onKey);
    container.addEventListener("keyup", onKey);
    root.addEventListener("blur", onBlur);
    const focusRoot = () => { try { root.focus({ preventScroll: true }); } catch { /* ignore */ } };
    // マウス: ペンの位置 = ポインタ。押してためて、離して弾く
    const mouse = { x: 0, y: 0, on: false, down: false, moved: false };
    const toLogical = (e) => {
        const r = canvas.getBoundingClientRect();
        return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
    };
    const onPMove = (e) => { [mouse.x, mouse.y] = toLogical(e); mouse.on = true; mouse.moved = true; };
    const onPDown = (e) => {
        audio.unlock(); focusRoot();
        [mouse.x, mouse.y] = toLogical(e); mouse.on = true;
        if (ctx.state === "aim" && !ctx.story && !ctx.paused) { mouse.down = true; held.add("mfire"); taps.add("mfireDown"); }
        else { if (ctx.state === "place") mouse.moved = true; taps.add("ok"); }
    };
    const onPUp = () => { if (mouse.down) { mouse.down = false; held.delete("mfire"); } };
    canvas.addEventListener("pointermove", onPMove);
    canvas.addEventListener("pointerdown", onPDown);
    window.addEventListener("pointerup", onPUp);
    let padPrev = {};
    function pollPad() {
        const pad = navigator.getGamepads?.()?.find((q) => q);
        if (!pad) return;
        const b = (i) => !!pad.buttons[i]?.pressed;
        const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
        const now = { fire: b(0), back: b(1), pause: b(9), left: b(14) || ax < -0.5, right: b(15) || ax > 0.5, up: b(12) || ay < -0.5, down: b(13) || ay > 0.5 };
        for (const k of Object.keys(now)) {
            if (now[k] && !padPrev[k]) { taps.add(k); if (k === "fire") taps.add("ok"); }
            if (now[k]) held.add("pad_" + k); else held.delete("pad_" + k);
        }
        padPrev = now;
    }
    const isHeld = (a) => held.has(a) || held.has("pad_" + a);
    const tapped = (a) => taps.has(a);

    // ---------- 進行 ----------
    function newRun(car, pen = "cuby", mode = "normal") {
        return { stage: 0, score: 0, stageScore: 0, lives: DIFF.lives, noMiss: {}, car, pen, mode, tunes: [], cleared: [], lostInStage: 0 };
    }
    function playerStats() {
        const d = carDefs[run.car];
        let m = d.m, fric = d.fric, power = 1;
        for (const t of run.tunes) { const T = TUNES[t]; m *= T.m || 1; fric *= T.fric || 1; power *= T.power || 1; }
        return { m, fric, power };
    }
    function startGame(car, pen, mode) {
        run = newRun(car, pen, mode);
        ctx.finished = false;
        try { host.runStart?.(); } catch (e) { console.error("[flick] host.runStart failed", e); }
        startStage(0);
    }
    function startStage(idx, { skipStory = false } = {}) {
        run.stage = idx;
        run.stageScore = run.score;
        run.lostInStage = 0;
        const def = stages[idx];
        st = { def, idx, turn: 0, shooter: null, shot: null };
        buildLayers(def);
        st.obstacles = def.obstacles.filter((o) => !isProp(o)).map((o) => ({ ...o, stack: obstacleStack(o) }));
        // 鉛筆: 転がった角度ごとの絵を用意する
        st.propDefs = def.obstacles.filter(isProp).map((o, i) => ({
            o, id: "k" + i,
            frames: Array.from({ length: ROLL_FRAMES }, (_, f) => pencilStack(o, (f / ROLL_FRAMES) * TAU)),
        }));
        resetRound();
        ctx.state = "story";
        audio.playMusic(def.theme === "final" ? "final" : "stage");
        const lines = def.story || [];
        if (lines.length && !skipStory) say(lines, beginRound); else beginRound();
    }
    function resetRound() {
        const def = st.def;
        const ps = playerStats();
        const cars = [];
        meta = {};
        const [px, py, pa] = def.starts[0];
        const pd = carDefs[run.car];
        const s0 = stacks[run.car];
        cars.push(PH.makeCar({ id: "p", model: run.car, x: px, y: py, a: pa, m: ps.m, fric: ps.fric, L: s0.h, W: s0.w, H: s0.count }));
        meta.p = { who: "heroine", name: loc(data.heroine.name), color: COL.yellow, isPlayer: true, power: ps.power, model: run.car, pen: run.pen || "cuby", stock: [], extra: 0, heavy: 0 };
        void pd;
        const used = new Set([run.car, ...def.rivals.map((r) => r.car)]);
        def.rivals.forEach((r, i) => {
            const [x, y, a] = def.starts[i + 1];
            // 自分と同じ車なら、使われていない車に替える(見分けがつくように)
            let car = r.car;
            if (car === run.car) { car = data.playable.find((k) => !used.has(k)) || "brick"; used.add(car); }
            r = { ...r, car };
            const d = carDefs[r.car], s = stacks[r.car];
            const id = "r" + i;
            cars.push(PH.makeCar({ id, model: r.car, x, y, a, m: d.m, fric: d.fric, L: s.h, W: s.w, H: s.count }));
            meta[id] = { who: r.who, name: loc(data.people[r.who]?.name), color: RIVAL_COLS[i % RIVAL_COLS.length], isPlayer: false, power: 1, aim: r.aim, model: r.car, pen: PEN_OF[r.who] || "brass", stock: [], extra: 0, heavy: 0 };
        });
        // 鉛筆は毎ラウンド元の位置に戻す
        const props = st.propDefs.map(({ o, id }) => PH.makeProp({ id, kind: o.kind, x: o.x, y: o.y, a: o.a || 0, L: o.w, W: o.h, m: o.m ?? 0.45, shape: o.shape || "hex" }));
        world = { desk: def.desk, obstacles: st.obstacles, cars, props, holes: [] };
        for (const c of cars) c.baseM = c.m;
        ctx.decals = [];
        ctx.parts = [];
        st.order = cars.map((c) => c.id);
        st.turn = 0;
        st.aim = { ang: cars[0].a, spin: 0, charge: 0, charging: false, chargeT: 0 };
        st.fell = [];
        // スペシャル: アイテムを置く
        st.items = [];
        st.selfItems = [];
        st.itemTimer = 2;
        if (run.mode === "special") for (let i = 0; i < ITEM_MAX; i++) spawnItem();
    }
    function aimAtNearest(c) {
        let best = null, bd = 1e9;
        for (const q of world?.cars || []) {
            if (q === c || !q.alive || q.falling) continue;
            const d = (q.x - c.x) ** 2 + (q.y - c.y) ** 2;
            if (d < bd) { bd = d; best = q; }
        }
        return best ? Math.atan2(best.y - c.y, best.x - c.x) : c.a;
    }
    function beginRound() {
        ctx.banner = { text: cardName(st.def), sub: tr("rule"), t: 0, dur: 2.4 };
        later(1.2, () => startTurn(0));
        ctx.state = "wait";
    }
    function carById(id) { return world.cars.find((c) => c.id === id); }
    function startTurn(i) {
        // 生きている次の車を探す
        const n = st.order.length;
        for (let k = 0; k < n; k++) {
            const id = st.order[(i + k) % n];
            const c = carById(id);
            if (c && c.alive && !c.falling) {
                st.turn = (i + k) % n;
                st.shooter = id;
                const m = meta[id];
                if (!c.up && !c.flip) { // 裏返っている: この番は車を起こすだけ
                    ctx.state = "wait";
                    ctx.turnBanner = { text: m.isPlayer ? tr("rightingMe") : tr("righting", m.name), color: m.color, t: 0 };
                    later(0.5, () => { c.flip = { t: 0, dir: Math.random() < 0.5 ? -1 : 1 }; sfx("knock"); });
                    later(0.5 + PH.FLIP_T + 0.5, () => { tickHeavy(); startTurn(st.turn + 1); });
                    return;
                }
                // 押されて取ったアイテムは、この番の最初に使う
                if (m.stock.length) {
                    ctx.state = "wait";
                    ctx.turnBanner = { text: m.isPlayer ? tr("yourTurn") : tr("cpuTurn", m.name), color: m.color, t: 0 };
                    const list = m.stock.splice(0);
                    later(0.9, () => useItems(id, list, () => beginTurn(id, true)));
                    return;
                }
                beginTurn(id);
                return;
            }
        }
    }
    /** 打つ番を始める(ペンを構える / CPU が考える) */
    function beginTurn(id, quiet = false) {
        const c = carById(id), m = meta[id];
        if (!c || !c.alive || c.falling) { startTurn(st.turn + 1); return; }
        const again = st.againFor === id;
        st.againFor = null;
        if (!quiet || again) ctx.turnBanner = { text: again ? tr("again") : m.isPlayer ? tr("yourTurn") : tr("cpuTurn", m.name), color: again ? COL.orange : m.color, t: 0 };
        if (m.isPlayer) {
            ctx.state = "aim";
            st.aim.charging = false; st.aim.charge = 0;
            st.aim.ang = c.a; // 最初は車の向き(相手に向けるのは自分で)
            if (mouse.on) mouse.moved = false;
        } else {
            ctx.state = "cpu";
            st.cpu = { t: 0, phase: "think", plan: null, ang: aimAtNearest(c), charge: 0 };
        }
        sfx("knock");
    }
    /** ペンの倍率(おもりを積んだ車は同じ速さで飛び出す = 当たりが重い) */
    const penBoost = (id) => { const c = carById(id); return meta[id].power * PENS[meta[id].pen].power * (c.m / c.baseM); };
    function doFlick(id, ang, power, spin) {
        const c = carById(id);
        const hit = PH.flick(c, ang, power, spin, penBoost(id), penPhys(meta[id].pen));
        st.shot = { id, t: 0, ang, power, spin, penT: 0, hit };
        st.fellThisShot = [];
        ctx.state = "moving";
        sfx("flick");
        // 消しカス
        for (let i = 0; i < 5; i++) addPart(c.x - Math.cos(ang) * 20, c.y - Math.sin(ang) * 20, "crumb");
    }
    /** パネルの顔を一時的に替える(who の expr を sec 秒) */
    function react(who, expr, sec = 1.4) { ctx.react = { who, expr, t: sec }; }
    function endShot() {
        const p = carById("p");
        // 相手を落として自分は残った → 打った人が喜ぶ
        const sh = st.shot && carById(st.shot.id);
        if (sh && sh.alive && !sh.falling && (st.fellThisShot || []).some((id) => id !== st.shot.id)) react(meta[st.shot.id].who, "smile", 1.3);
        const rivalsLeft = world.cars.filter((c) => c.id !== "p" && c.alive && !c.falling).length;
        if (!p.alive || p.falling) { missed(); return; }
        if (rivalsLeft === 0) { stageWon(); return; }
        tickHeavy();
        if (run.mode === "special" && st.items.length < ITEM_MAX && --st.itemTimer <= 0) { spawnItem(true); st.itemTimer = 2; }
        const id = st.shot?.id, c = id && carById(id);
        const mine = st.selfItems.splice(0);
        const go = () => {
            if (c && c.alive && !c.falling && meta[id].extra > 0) { meta[id].extra--; st.againFor = id; startTurn(st.turn); return; }
            startTurn(st.turn + 1);
        };
        // 自分の番に自分で取ったアイテムは、車が止まったいま使う
        if (c && c.alive && !c.falling && mine.length) { ctx.state = "wait"; later(0.3, () => useItems(id, mine, go)); }
        else go();
    }

    // ---------- アイテム(スペシャル) ----------
    function deskBox() {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const p of world.desk) {
            const [a, b, c, d] = p.type === "rect" ? [p.x, p.y, p.x + p.w, p.y + p.h] : [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r];
            x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d);
        }
        return [x0, y0, x1, y1];
    }
    function spawnItem(pop = false) {
        const [x0, y0, x1, y1] = deskBox();
        for (let n = 0; n < 200; n++) {
            const x = x0 + Math.random() * (x1 - x0), y = y0 + Math.random() * (y1 - y0);
            if (!PH.spotFree(world, x, y, 10, null, 8)) continue;
            if (st.items.some((it) => Math.hypot(it.x - x, it.y - y) < 48)) continue;
            // 少ない種類を出やすく
            const count = (k) => st.items.filter((it) => it.kind === k).length;
            const pool = ITEM_KINDS.filter((k) => count(k) === Math.min(...ITEM_KINDS.map(count)));
            st.items.push({ kind: pool[Math.floor(Math.random() * pool.length)], x, y, t: Math.random() * 6, born: pop ? 0 : 1 });
            return true;
        }
        return false;
    }
    /** 物理の1ステップごと: 車がアイテムにふれたか */
    function checkItems() {
        if (!st.items?.length) return;
        for (const c of world.cars) {
            if (!c.alive || c.falling) continue;
            const fx = Math.cos(c.a), fy = Math.sin(c.a);
            for (let i = st.items.length - 1; i >= 0; i--) {
                const it = st.items[i];
                const s0 = clamp((it.x - c.x) * fx + (it.y - c.y) * fy, -c.off, c.off);
                if (Math.hypot(it.x - (c.x + fx * s0), it.y - (c.y + fy * s0)) > c.r + 6) continue;
                st.items.splice(i, 1);
                const m = meta[c.id], name = loc(ITEMS[it.kind].name);
                const self = ctx.state === "moving" && st.shot?.id === c.id;
                if (self) st.selfItems.push(it.kind); else m.stock.push(it.kind);
                sfx("heart");
                for (let k = 0; k < 6; k++) addPart(it.x, it.y, "spark");
                ctx.popups.push({ x: it.x, y: it.y, text: self ? tr("itemGot", name) : tr("itemLater", name), color: ITEMS[it.kind].color, t: 0 });
                if (m.isPlayer) run.score += 200;
            }
        }
    }
    function setHeavy(c, on) {
        c.m = c.baseM * (on ? HEAVY_K : 1);
        c.I = (c.m * (c.L * c.L + c.W * c.W)) / 12;
    }
    /** 1発ごとに、おもりの残りを減らす(1周 = 生きている台数ぶんの番) */
    function tickHeavy() {
        for (const c of world.cars) {
            const m = meta[c.id];
            if (m.heavy > 0 && --m.heavy === 0) setHeavy(c, false);
        }
    }
    function useItems(id, list, done) {
        const next = () => {
            const c = carById(id);
            if (!list.length || !c || !c.alive || c.falling) { done(); return; }
            applyItem(id, list.shift(), () => later(0.25, next));
        };
        next();
    }
    function applyItem(id, kind, done) {
        const c = carById(id), m = meta[id];
        const name = loc(ITEMS[kind].name);
        ctx.state = "wait";
        st.shooter = id;
        ctx.turnBanner = { text: tr("itemUse", m.isPlayer ? tr("you") : m.name, name), color: ITEMS[kind].color, t: 0 };
        sfx("tune");
        if (kind === "double") {
            m.extra++;
            ctx.popups.push({ x: c.x, y: c.y, text: "×2", color: ITEMS.double.color, t: 0 });
            later(0.8, done);
        } else if (kind === "heavy") {
            setHeavy(c, true);
            m.heavy = world.cars.filter((q) => q.alive && !q.falling).length;
            for (let k = 0; k < 6; k++) addPart(c.x, c.y, "crumb");
            sfx("land");
            later(0.8, done);
        } else if (kind === "warp" || kind === "hole") {
            const finish = (x, y) => {
                if (x == null) { done(); return; }
                if (kind === "warp") warpTo(c, x, y); else digHole(x, y);
                later(0.45, done);
            };
            if (m.isPlayer) startPlace(kind, id, finish);
            else {
                const spot = kind === "warp" ? cpuWarpSpot(id) : cpuHoleSpot(id);
                if (!spot) { later(0.6, done); return; }
                ctx.cpuPlace = { kind, id, x: spot.x, y: spot.y, t: 0 };
                later(0.9, () => { ctx.cpuPlace = null; finish(spot.x, spot.y); });
            }
        } else done();
    }
    function warpTo(c, x, y) {
        for (let k = 0; k < 8; k++) addPart(c.x, c.y, "spark");
        c.x = x; c.y = y; c.vx = 0; c.vy = 0; c.w = 0;
        for (let k = 0; k < 8; k++) addPart(x, y, "spark");
        sfx("heart");
    }
    function digHole(x, y) {
        world.holes.push({ x, y, r: HOLE_R, t: 0 });
        for (let k = 0; k < 10; k++) addPart(x, y, "crumb");
        sfx("land");
    }
    // 場所えらび(プレイヤー)
    function startPlace(kind, id, done) {
        const c = carById(id);
        let x = c.x, y = c.y;
        if (kind === "hole") { const t = aimAtNearest(c); x = c.x + Math.cos(t) * 50; y = c.y + Math.sin(t) * 50; }
        ctx.place = { kind, id, x, y, done, ok: false };
        ctx.state = "place";
        if (mouse.on) mouse.moved = false;
    }
    function placeRadius(pl) { return pl.kind === "warp" ? carById(pl.id).L / 2 : HOLE_R; }
    function updatePlace(dt) {
        const pl = ctx.place;
        if (!pl) { ctx.state = "wait"; return; }
        if (mouse.on && mouse.moved) { pl.x = mouse.x - view.ox; pl.y = (mouse.y - view.oy) / SQ; }
        const dx = (isHeld("right") ? 1 : 0) - (isHeld("left") ? 1 : 0), dy = (isHeld("down") ? 1 : 0) - (isHeld("up") ? 1 : 0);
        if (dx || dy) { pl.holdT = (pl.holdT || 0) + dt; const v = 60 + Math.min(200, pl.holdT * 260); pl.x += dx * v * dt; pl.y += (dy * v * dt) / SQ; mouse.moved = false; }
        else pl.holdT = 0;
        const [x0, y0, x1, y1] = deskBox();
        pl.x = clamp(pl.x, x0, x1); pl.y = clamp(pl.y, y0, y1);
        pl.ok = PH.spotFree(world, pl.x, pl.y, placeRadius(pl), pl.kind === "warp" ? pl.id : null);
        if (tapped("back")) { ctx.place = null; ctx.state = "wait"; sfx("cursor"); pl.done(null); return; }
        if (tapped("ok")) {
            if (!pl.ok) { sfx("wall"); return; }
            ctx.place = null;
            ctx.state = "wait";
            pl.done(pl.x, pl.y);
        }
    }
    /** 机のふちまで、(x, y) から (dx, dy) の向きに何 px あるか(落とし穴も「ふち」) */
    function runToEdge(x, y, dx, dy) {
        for (let d = 0; d < 400; d += 4) {
            const px = x + dx * d, py = y + dy * d;
            if (!PH.onDesk(world.desk, px, py) || PH.inHole(world, px, py)) return d;
        }
        return 400;
    }
    const cpuOpps = (id) => world.cars.filter((c) => c.id !== id && c.alive && !c.falling && (st.def.royale || c.id === "p"));
    /** CPU のワープ先: 相手のすぐ後ろ(相手から近いふちへ押し出せる向き) */
    function cpuWarpSpot(id) {
        const me = carById(id);
        let best = null;
        for (const o of cpuOpps(id)) {
            for (let k = 0; k < 16; k++) {
                const a = (k / 16) * TAU;
                for (const d of [36, 48, 62]) {
                    const x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d;
                    if (!PH.spotFree(world, x, y, me.L / 2, id)) continue;
                    const ux = -Math.cos(a), uy = -Math.sin(a);   // 押す向き
                    const s = -runToEdge(o.x, o.y, ux, uy) + Math.min(PH.edgeDist(world.desk, x, y), 60) * 0.8 - d * 0.3 + (o.id === "p" ? 15 : 0) + Math.random() * 4;
                    if (!best || s > best.s) best = { s, x, y };
                }
            }
        }
        return best;
    }
    /** CPU の落とし穴: 自分から見て相手の向こう側(押したら穴へ) */
    function cpuHoleSpot(id) {
        const me = carById(id);
        let best = null;
        for (const o of cpuOpps(id)) {
            const tx = o.x - me.x, ty = o.y - me.y, tl = Math.hypot(tx, ty) || 1;
            for (let k = 0; k < 16; k++) {
                const a = (k / 16) * TAU;
                for (const d of [34, 42, 52]) {
                    const x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d;
                    if (Math.hypot(x - me.x, y - me.y) < 50) continue;
                    if (!PH.spotFree(world, x, y, HOLE_R, null)) continue;
                    const align = (Math.cos(a) * tx + Math.sin(a) * ty) / tl;
                    const s = align * 60 - d + (o.id === "p" ? 10 : 0) + Math.random() * 4;
                    if (!best || s > best.s) best = { s, x, y };
                }
            }
        }
        return best;
    }

    // ---------- CPU ----------
    function cpuPlan(id) {
        const me = carById(id);
        // 決勝(royale)以外はライバルどうしは味方: 狙うのは自分(プレイヤー)だけ、味方を落とすと減点
        const royale = !!st.def.royale;
        const isOpp = (c) => royale || c.id === "p";
        const opps = world.cars.filter((c) => c.id !== id && c.alive && !c.falling && isOpp(c));
        const center = deskCenter();
        const cands = [];
        for (const o of opps) {
            const base = Math.atan2(o.y - me.y, o.x - me.x);
            for (const da of [-0.22, -0.1, 0, 0.1, 0.22]) for (const pw of [0.4, 0.6, 0.8, 1]) cands.push([base + da, pw, 0]);
            for (const sp of [-0.7, 0.7]) for (const pw of [0.7, 1]) cands.push([base, pw, sp]); // 端を突いて回す
        }
        const toC = Math.atan2(center[1] - me.y, center[0] - me.x);
        for (const pw of [0.12, 0.25, 0.4]) cands.push([toC, pw, 0]);
        const before = {};
        const wasUp = {};
        for (const c of world.cars) if (c.alive && !c.falling) { before[c.id] = PH.edgeDist(world.desk, c.x, c.y); wasUp[c.id] = c.up; }
        const pph = penPhys(meta[id].pen);
        let best = null;
        for (const [ang, pw, spin] of cands) {
            const w2 = PH.simulateShot(world, id, ang, pw, spin, penBoost(id), 4.5, pph);
            let s = 0;
            for (const c of w2.cars) {
                if (!(c.id in before)) continue;
                const out = !c.alive || c.falling;
                // ひっくり返し: 相手は1回休み、自分が返ると1回休み
                if (!out && wasUp[c.id] && !c.up) s += c.id === id ? -300 : isOpp(c) ? 260 : -120;
                if (c.id === id) { s += out ? -1200 : Math.min(PH.edgeDist(w2.desk, c.x, c.y), 70) * 2; continue; }
                if (!isOpp(c)) { s += out ? -800 : -clamp(before[c.id] - PH.edgeDist(w2.desk, c.x, c.y), 0, 80); continue; }
                const wgt = c.id === "p" ? 1.3 : 1;
                if (out) s += 700 * wgt;
                else s += clamp(before[c.id] - PH.edgeDist(w2.desk, c.x, c.y), -60, 80) * 1.2 * wgt;
            }
            s += Math.random() * 6;
            if (!best || s > best.s) best = { s, ang, pw, spin };
        }
        // ステージと難易度ごとの手元の狂い
        const noise = ((meta[id].aim || 6) * DIFF.aim * Math.PI) / 180;
        best.ang += gauss() * noise;
        best.pw = clamp(best.pw + gauss() * 0.05 * DIFF.aim, 0.08, 1);
        return best;
    }
    function updateCpu(dt) {
        const cp = st.cpu;
        cp.t += dt;
        const me = carById(st.shooter);
        if (cp.phase === "think") {
            if (cp.t > 0.45) {
                cp.plan = cpuPlan(st.shooter);
                cp.phase = "turn"; cp.t = 0; cp.from = cp.ang;
            }
        } else if (cp.phase === "turn") {
            const k = clamp(cp.t / 0.55, 0, 1);
            const e = k * k * (3 - 2 * k);
            cp.ang = cp.from + wrapA(cp.plan.ang - cp.from) * e;
            if (k >= 1) { cp.phase = "charge"; cp.t = 0; }
        } else if (cp.phase === "charge") {
            cp.charge = Math.min(cp.plan.pw, cp.t * 0.95);
            if (cp.charge >= cp.plan.pw) { cp.phase = "hold"; cp.t = 0; }
        } else if (cp.phase === "hold") {
            if (cp.t > 0.12) doFlick(st.shooter, cp.plan.ang, cp.plan.pw, cp.plan.spin);
        }
        void me;
    }
    function deskCenter() {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const p of world.desk) {
            const [a, b, c, d] = p.type === "rect" ? [p.x, p.y, p.x + p.w, p.y + p.h] : [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r];
            x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d);
        }
        // 中心が机の外(L字など)なら一番大きい部品の中心
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        if (PH.onDesk(world.desk, cx, cy)) return [cx, cy];
        const p = world.desk[0];
        return p.type === "rect" ? [p.x + p.w / 2, p.y + p.h / 2] : [p.x, p.y];
    }

    // ---------- プレイヤーの操作 ----------
    function updateAim(dt) {
        const a = st.aim;
        const me = carById("p");
        // マウス: ペンの位置 = ポインタ
        if (mouse.on && mouse.moved) {
            const wx = mouse.x - view.ox, wy = (mouse.y - view.oy) / SQ;
            if (Math.hypot(wx - me.x, wy - me.y) > 6) a.ang = Math.atan2(me.y - wy, me.x - wx);
        }
        const dir = (isHeld("right") ? 1 : 0) - (isHeld("left") ? 1 : 0);
        if (dir) { a.holdT = (a.holdT || 0) + dt; a.ang += dir * dt * (0.35 + Math.min(2.2, a.holdT * 2.6)); mouse.moved = false; }
        else a.holdT = 0;
        if (tapped("up")) { a.spin = clamp(a.spin - 0.25, -1, 1); sfx("cursor"); }
        if (tapped("down")) { a.spin = clamp(a.spin + 0.25, -1, 1); sfx("cursor"); }
        const firing = isHeld("fire") || held.has("mfire");
        if (!a.charging && firing && (tapped("fire") || tapped("mfireDown") || held.has("pad_fire"))) {
            a.charging = true; a.chargeT = 0; sfx("knock");
        }
        if (a.charging) {
            a.chargeT += dt;
            const ph = (a.chargeT * 0.85 * (PENS[meta.p.pen]?.charge ?? 1)) % 2;
            a.charge = ph < 1 ? ph : 2 - ph; // 上がって下がる(力加減)
            if (tapped("back")) { a.charging = false; a.charge = 0; return; }
            if (!firing) {
                a.charging = false;
                doFlick("p", a.ang, Math.max(0.04, a.charge), a.spin);
            }
        }
    }

    // ---------- 勝ち負け ----------
    function missed() {
        ctx.state = "roundEnd";
        run.lives--;
        run.lostInStage++;
        audio.playMusic("miss");
        react("heroine", "shock", 2.6);
        ctx.banner = { text: tr("selfOut"), sub: run.lives > 0 ? tr("spareLeft", run.lives) : "", t: 0, dur: 2.4, color: COL.red };
        later(2.6, () => {
            if (run.lives > 0) {
                resetRound();
                audio.playMusic(st.def.theme === "final" ? "final" : "stage");
                beginRound();
            } else gameOver();
        });
    }
    function stageWon() {
        ctx.state = "clear";
        audio.playMusic("clear");
        const idx = run.stage;
        run.score += 2000 + run.lives * 300;
        if (run.lostInStage === 0) run.noMiss[idx] = true;
        const res = stageResult(idx);
        if (!run.cleared.includes(idx)) {
            run.cleared.push(idx);
            try { host.stageClear?.(res); } catch (e) { console.error("[flick] host.stageClear failed", e); }
        }
        react("heroine", "smile", 3.6);
        ctx.banner = { text: tr("win"), sub: res.bonus ? tr("privateShot") : tr("victoryShot"), t: 0, dur: 3.4, color: COL.yellow };
        later(3.6, () => {
            const next = () => { if (idx + 1 < stages.length) openTune(); else endingSequence(); };
            const lines = stages[idx].clear || [];
            if (lines.length) say(lines, next); else next();
        });
    }
    function stageResult(idx) {
        const def = stages[idx];
        const P = data.prompts;
        const bonus = !!run.noMiss[idx] && !!def.private_prompt; // ノーミスで勝つとプライベート写真
        const rewards = bonus
            ? buildRewards(def.private_prompt, "", P.character_private)
            : buildRewards(run.lostInStage > 0 ? P.worn : P.victory, def.bg, P.character);
        return {
            gameId: GAME_ID, kind: "stage", cleared: true, score: run.score, bonus,
            items: run.noMiss[idx] ? 1 : 0, itemsTotal: 1, stage: idx + 1, stagesTotal: stages.length, stageName: cardName(def),
            negative: [P.negative, bonus ? P.private_negative : ""].filter(Boolean).join(", "), rewards,
        };
    }
    function buildRewards(scene, place, character) {
        const out = [];
        const add = (text, source) => { if (text) out.push({ type: "prompt", text, weight: 1, source }); };
        add(data.prompts.style, "style");
        add(character, "character");
        add(scene, "scene");
        add(place, "clear");
        return out;
    }
    function openTune() {
        const keys = Object.keys(TUNES).sort(() => Math.random() - 0.5).slice(0, 3);
        ctx.state = "tune";
        ctx.menu = { kind: "tune", sel: 0, options: keys };
        audio.playMusic("title");
    }
    function endingSequence() {
        ctx.state = "ending";
        audio.playMusic("ending");
        say(data.ending || [], () => {
            ctx.state = "theEnd";
            if (ctx.finished) return;
            ctx.finished = true;
            const P = data.prompts;
            const total = Object.keys(run.noMiss).length;
            try {
                host.finish?.({
                    gameId: GAME_ID, kind: "ending", cleared: true, score: run.score, bonus: false,
                    stage: stages.length, stagesTotal: stages.length, stageName: "ALL CLEAR", items: total, itemsTotal: stages.length,
                    negative: P.negative, rewards: buildRewards(P.ending, "", P.character),
                });
            } catch (e) { console.error("[flick] host.finish failed", e); }
        });
    }
    function gameOver() {
        ctx.state = "over";
        ctx.menu = { kind: "over", sel: 0, options: [tr("cont", run.stage + 1), tr("giveUp")] };
        audio.playMusic("over");
    }
    function giveUp() {
        ctx.state = "finished";
        ctx.menu = null;
        ctx.paused = false;
        audio.setPaused(false);
        if (ctx.finished) return;
        ctx.finished = true;
        const P = data.prompts;
        const def = stages[run.stage];
        try {
            host.finish?.({
                gameId: GAME_ID, kind: "gameover", cleared: false, score: run.score, bonus: false,
                stage: run.stage + 1, stagesTotal: stages.length, stageName: cardName(def),
                negative: [P.negative, P.gameover_negative].filter(Boolean).join(", "),
                rewards: buildRewards(P.gameover, def.bg, P.character),
            });
        } catch (e) { console.error("[flick] host.finish failed", e); }
        audio.playMusic("over");
    }
    function continueStage() {
        ctx.menu = null;
        run.score = run.stageScore;
        run.lives = DIFF.lives;
        startStage(run.stage, { skipStory: true });
    }

    // ---------- 会話 ----------
    function say(lines, done) {
        ctx.story = { lines, idx: 0, pos: 0, done, blink: 0 };
    }
    function updateStory(dt) {
        const s = ctx.story;
        const line = s.lines[s.idx];
        const full = loc(line.text);
        if (s.pos < full.length) {
            const before = Math.floor(s.pos);
            s.pos = Math.min(full.length, s.pos + dt * 30);
            if (Math.floor(s.pos) !== before && Math.floor(s.pos) % 2 === 0) audio.sfx("text");
        } else s.blink += dt;
        if (tapped("ok") || tapped("fire")) {
            if (s.pos < full.length) s.pos = full.length;
            else {
                s.idx++; s.pos = 0; s.blink = 0;
                if (s.idx >= s.lines.length) { ctx.story = null; s.done?.(); }
            }
        }
    }

    // ---------- 机のレイヤー ----------
    /**
     * 机の位置と、打つ人のパネルを置く角を決める。パネルが机にかぶらない組み合わせを探す
     * (机を上下左右に少しずらす × 4つの角)。かぶりが同じなら、ずらしが小さい方。
     */
    function layoutView(def, x0, y0, x1, y1) {
        const ox0 = W / 2 - (x0 + x1) / 2, oy0 = 214 - ((y0 + y1) / 2) * SQ;
        const corners = [[4, H - PANEL.h - 22], [W - PANEL.w - 4, H - PANEL.h - 22], [4, 28], [W - PANEL.w - 4, 28]];
        const hit = (ox, oy, px, py) => {
            let n = 0;
            for (let y = py - 4; y < py + PANEL.h + 4; y += 5) for (let x = px - 4; x < px + PANEL.w + 4; x += 5) {
                const wx = x - ox;
                if (PH.onDesk(def.desk, wx, (y - oy) / SQ) || PH.onDesk(def.desk, wx, (y - DESK_T - oy) / SQ)) n++;
            }
            return n;
        };
        let best = null;
        for (let dy = -96; dy <= 96; dy += 8) for (let dx = -96; dx <= 96; dx += 8) {
            const ox = ox0 + dx, oy = oy0 + dy;
            if (x0 + ox < 4 || x1 + ox > W - 4 || y0 * SQ + oy < 30 || y1 * SQ + oy + DESK_T > H - 22) continue;
            corners.forEach(([px, py], ci) => {
                const sc = hit(ox, oy, px, py) * 1000 + Math.abs(dx) + Math.abs(dy) * 1.2 + ci * 0.5;
                if (!best || sc < best.sc) best = { sc, ox, oy, px, py };
            });
        }
        if (!best) best = { ox: ox0, oy: oy0, px: corners[0][0], py: corners[0][1] };
        view = { ox: Math.round(best.ox), oy: Math.round(best.oy) };
        panelPos = { x: best.px, y: best.py };
    }
    function buildLayers(def) {
        const theme = THEMES[def.theme] || THEMES.dagashi;
        // 机がおさまるように視点を決める(中心を画面の中央やや下へ)
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const p of def.desk) {
            const [a, b, c, d] = p.type === "rect" ? [p.x, p.y, p.x + p.w, p.y + p.h] : [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r];
            x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d);
        }
        layoutView(def, x0, y0, x1, y1);
        const rnd = seeded(def.id * 977);
        const [bc, bg2] = makeCanvas(W, H);
        const [dc, dg] = makeCanvas(W, H);
        const bimg = bg2.createImageData(W, H), dimg = dg.createImageData(W, H);
        const bd = bimg.data, dd = dimg.data;
        const top = (px, py) => PH.onDesk(def.desk, px - view.ox, (py - view.oy) / SQ);
        // 木目: 世界座標の横縞を揺らす
        const grain = (wx, wy) => {
            if (theme.kind === "wood") {
                const v = Math.sin(wy * 0.21 + Math.sin(wx * 0.013 + wy * 0.02) * 2.4 + Math.sin(wx * 0.004) * 4);
                return 1 + v * theme.grain + (rnd() - 0.5) * 0.05;
            }
            if (theme.kind === "felt") return 1 + (rnd() - 0.5) * 0.1;
            return 1 + (rnd() - 0.5) * 0.06 + (rnd() < 0.02 ? -0.08 : 0);
        };
        for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
            const i = (py * W + px) * 4;
            const b = bgColor(theme, px, py, rnd);
            bd[i] = b[0]; bd[i + 1] = b[1]; bd[i + 2] = b[2]; bd[i + 3] = 255;
            let col = null;
            if (top(px, py)) {
                const wx = px - view.ox, wy = (py - view.oy) / SQ;
                col = mul(theme.top, grain(wx, wy));
                if (!top(px, py + 1)) col = theme.lip;           // 手前のふち
                else if (!top(px, py - 1) || !top(px - 1, py) || !top(px + 1, py)) col = mul(theme.top, 1.12);
            } else {
                for (let k = 1; k <= DESK_T; k++) {
                    if (top(px, py - k)) { col = mul(theme.face, k === DESK_T ? 0.6 : 1 - k * 0.012); break; }
                }
            }
            if (col) { dd[i] = col[0]; dd[i + 1] = col[1]; dd[i + 2] = col[2]; dd[i + 3] = 255; }
        }
        bg2.putImageData(bimg, 0, 0);
        dg.putImageData(dimg, 0, 0);
        layers = { bg: shadowed(bc, dc), desk: dc };
    }
    /** 背景に机の影を落とす */
    function shadowed(bc, dc) {
        const [c, cg] = makeCanvas(W, H);
        cg.drawImage(bc, 0, 0);
        const [s, sg] = makeCanvas(W, H);
        sg.drawImage(dc, 0, 0);
        sg.globalCompositeOperation = "source-in";
        sg.fillStyle = "rgba(0,0,0,0.4)";
        sg.fillRect(0, 0, W, H);
        cg.drawImage(s, 8, 12);
        return c;
    }

    // ---------- 粒 ----------
    function addPart(x, y, kind, color) {
        if (kind === "crumb") {
            const a = Math.random() * TAU, v = 20 + Math.random() * 60;
            ctx.parts.push({ x, y, z: 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 40 + Math.random() * 60, life: 1.2, kind, color: color || "#d8d0c0" });
        } else if (kind === "spark") {
            const a = Math.random() * TAU, v = 60 + Math.random() * 120;
            ctx.parts.push({ x, y, z: 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 30 + Math.random() * 50, life: 0.35, kind, color: Math.random() < 0.5 ? "#fff8a0" : "#ffffff" });
        }
    }
    function updateParts(dt) {
        for (const p of ctx.parts) {
            p.life -= dt;
            p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 300 * dt;
            p.vx *= 0.96; p.vy *= 0.96;
            if (p.z <= 0) {
                p.z = 0; p.vz = 0; p.vx *= 0.5; p.vy *= 0.5;
                if (p.kind === "crumb" && !p.landed) {
                    p.landed = true;
                    if (PH.onDesk(world.desk, p.x, p.y) && ctx.decals.length < 160) ctx.decals.push({ x: p.x, y: p.y, color: p.color });
                    p.life = 0;
                }
            }
        }
        ctx.parts = ctx.parts.filter((p) => p.life > 0);
        for (const q of ctx.popups) q.t += dt;
        ctx.popups = ctx.popups.filter((q) => q.t < 1.4);
    }

    // ---------- 更新 ----------
    let acc = 0;
    function update(dt) {
        ctx.t += dt;
        pollPad();
        for (const tm of timers) tm.t -= dt;
        for (let i = timers.length - 1; i >= 0; i--) if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); f(); }
        if (ctx.banner) { ctx.banner.t += dt; if (ctx.banner.t > ctx.banner.dur) ctx.banner = null; }
        if (ctx.turnBanner) { ctx.turnBanner.t += dt; if (ctx.turnBanner.t > 1.4) ctx.turnBanner = null; }
        if (ctx.react) { ctx.react.t -= dt; if (ctx.react.t <= 0) ctx.react = null; }
        ctx.blinkT = (ctx.blinkT ?? 3) - dt;
        if (ctx.blinkT < -0.14) ctx.blinkT = 2.2 + Math.random() * 3.2;

        if (tapped("pause") && run && !ctx.story && !["title", "mode", "select", "selectPen", "theEnd", "finished", "over"].includes(ctx.state)) {
            ctx.paused = !ctx.paused; audio.setPaused(ctx.paused); sfx("cursor");
        }
        if (ctx.paused) { if (tapped("quit")) giveUp(); return; }
        if (ctx.story) { updateStory(dt); if (st) stepWorld(dt); updateParts(dt); return; }

        switch (ctx.state) {
            case "title":
                if (tapped("ok")) { sfx("cursor"); ctx.state = "mode"; ctx.menu = { kind: "mode", sel: ctx.mode === "special" ? 1 : 0, options: ["normal", "special"] }; }
                break;
            case "mode": {
                const m = ctx.menu;
                if (tapped("left") || tapped("right") || tapped("up") || tapped("down")) { m.sel = 1 - m.sel; sfx("cursor"); }
                if (tapped("back")) { ctx.state = "title"; ctx.menu = null; }
                else if (tapped("ok")) { sfx("tune"); ctx.mode = m.options[m.sel]; ctx.state = "select"; ctx.menu = { kind: "select", sel: 0, options: data.playable }; }
                break;
            }
            case "select": {
                const m = ctx.menu, n = m.options.length;
                if (tapped("left")) { m.sel = (m.sel + n - 1) % n; sfx("cursor"); }
                if (tapped("right")) { m.sel = (m.sel + 1) % n; sfx("cursor"); }
                if (tapped("up") || tapped("down")) { m.sel = (m.sel + 3) % n; sfx("cursor"); }
                if (tapped("back")) { ctx.state = "mode"; ctx.menu = { kind: "mode", sel: ctx.mode === "special" ? 1 : 0, options: ["normal", "special"] }; }
                else if (tapped("ok")) { sfx("tune"); const car = m.options[m.sel]; ctx.state = "selectPen"; ctx.menu = { kind: "pen", sel: 0, options: PLAYER_PENS, car, carSel: m.sel }; }
                break;
            }
            case "selectPen": {
                const m = ctx.menu, n = m.options.length;
                if (tapped("left") || tapped("up")) { m.sel = (m.sel + n - 1) % n; sfx("cursor"); }
                if (tapped("right") || tapped("down")) { m.sel = (m.sel + 1) % n; sfx("cursor"); }
                if (tapped("back")) { ctx.state = "select"; ctx.menu = { kind: "select", sel: m.carSel, options: data.playable }; }
                else if (tapped("ok")) { sfx("tune"); const { car } = m; const pen = m.options[m.sel]; ctx.menu = null; startGame(car, pen, ctx.mode || "normal"); }
                break;
            }
            case "aim": updateAim(dt); stepWorld(dt); break;
            case "cpu": updateCpu(dt); stepWorld(dt); break;
            case "place": updatePlace(dt); stepWorld(dt); break;
            case "moving": {
                stepWorld(dt);
                st.shot.t += dt;
                if (st.shot.t > 0.35 && PH.atRest(world)) endShot();
                else if (st.shot.t > 12) { world.cars.forEach((c) => { c.vx = 0; c.vy = 0; c.w = 0; }); }
                break;
            }
            case "tune": {
                const m = ctx.menu;
                if (tapped("left")) { m.sel = (m.sel + 2) % 3; sfx("cursor"); }
                if (tapped("right")) { m.sel = (m.sel + 1) % 3; sfx("cursor"); }
                if (tapped("ok")) { sfx("tune"); run.tunes.push(m.options[m.sel]); ctx.menu = null; startStage(run.stage + 1); }
                break;
            }
            case "over": {
                const m = ctx.menu;
                if (tapped("up") || tapped("down")) { m.sel = 1 - m.sel; sfx("cursor"); }
                if (tapped("ok")) { sfx("cursor"); if (m.sel === 0) continueStage(); else giveUp(); }
                break;
            }
            case "theEnd": case "finished":
                if (tapped("ok")) restart();
                break;
            default: if (st) stepWorld(dt);
        }
        updateParts(dt);
    }
    function stepWorld(dt) {
        if (!world) return;
        acc = Math.min(acc + dt, 0.1);
        const events = [];
        while (acc >= PH.STEP) { PH.step(world, PH.STEP, events); acc -= PH.STEP; checkItems(); }
        for (const e of events) {
            if (e.type === "hit") {
                sfx("hit", { vol: clamp(e.j / 300, 0.25, 1), rate: 0.9 + Math.random() * 0.2 });
                for (let i = 0; i < 4; i++) addPart(e.x, e.y, "spark");
                for (let i = 0; i < 2; i++) addPart(e.x, e.y, "crumb");
            } else if (e.type === "wall") {
                sfx("wall", { vol: clamp(e.j / 300, 0.25, 1) });
            } else if (e.type === "flip") {
                const m = meta[e.a];
                const c = carById(e.a);
                sfx("hit", { vol: 1, rate: 0.7 });
                for (let i = 0; i < 6; i++) addPart(e.x, e.y, "crumb");
                if (!e.up) { // 裏返った(起き上がったときは何も言わない)
                    ctx.popups.push({ x: c.x, y: c.y - 10, text: tr("flipped"), color: COL.orange, t: 0 });
                    react(m.who, "shock", 1.4);
                    if (!m.isPlayer && st.shot && st.shot.id === "p") run.score += 500;
                }
            } else if (e.type === "flipLand") {
                sfx("wall", { vol: 0.8, rate: 0.85 });
                for (let i = 0; i < 4; i++) addPart(e.x, e.y, "crumb");
            } else if (e.type === "prop") { // 鉛筆が当たった(木の軽い音)
                sfx("wall", { vol: clamp(e.j / 220, 0.15, 0.8), rate: 1.25 + Math.random() * 0.2 });
                if (e.j > 60) addPart(e.x, e.y, "crumb");
            } else if (e.type === "propFall") {
                const p = world.props.find((q) => q.id === e.a);
                if (p) p.fall.behind = !p.fall.hole && PH.onDesk(world.desk, p.x, p.y + 26);
                later(0.65, () => sfx("land", { vol: 0.5, rate: 1.4 }));
            } else if (e.type === "fall") {
                sfx("fall");
                const c = carById(e.a);
                // 机の奥側へ落ちたか(手前に机があれば、机の後ろへ隠れる)
                c.fall.behind = !c.fall.hole && PH.onDesk(world.desk, c.x, c.y + 26);
                const m = meta[e.a];
                ctx.popups.push({ x: c.x, y: c.y, text: m.isPlayer ? tr("selfOut") : tr("out"), color: m.isPlayer ? COL.red : COL.yellow, t: 0 });
                (st.fellThisShot ||= []).push(e.a);
                react(m.who, "shock", 1.5);
                if (!m.isPlayer && st.shot && st.shot.id === "p") run.score += 1000;
                later(0.7, () => sfx("land"));
            }
        }
    }
    // ---------- 描画 ----------
    const font = (size) => `${size}px "${FONT_NAME}", monospace`;
    function text(str, x, y, size = 16, color = COL.white, align = "left", shadow = true) {
        g.font = font(size);
        g.textAlign = align;
        g.textBaseline = "top";
        if (shadow) { g.fillStyle = "rgba(0,0,0,0.75)"; g.fillText(str, x + 1, y + 1); }
        g.fillStyle = color;
        g.fillText(str, x, y);
    }
    const snap = (v) => Math.round(v * 2) / 2;
    function drawStack(stack, x, y, turn, alpha = 1) {
        const b = stack.get(turn);
        if (alpha < 1) g.globalAlpha = alpha;
        g.drawImage(b.img, snap(x - b.ox), snap(y - b.oy));
        if (alpha < 1) g.globalAlpha = 1;
    }
    function drawShadow(stack, x, y, turn, alpha = 0.32) {
        const b = stack.shadow(turn);
        g.globalAlpha = alpha;
        g.drawImage(b.img, snap(x - b.ox + 2), snap(y - b.oy + 2));
        g.globalAlpha = 1;
    }
    function propFrame(p) {
        const pd = st.propDefs.find((q) => q.id === p.id);
        const k = ((Math.round((p.roll / TAU) * ROLL_FRAMES) % ROLL_FRAMES) + ROLL_FRAMES) % ROLL_FRAMES;
        return pd.frames[k];
    }
    function drawProp(p, behindPass) {
        const s = propFrame(p);
        if (p.falling) {
            const f = p.fall;
            if (!!f.behind !== behindPass) return;
            if (f.hole) clipHole(f.hole);
            drawStack(s, sx(p.x), sy(p.y) + f.z, p.a, clamp(1 - (f.t - 0.8) / 0.5, 0, 1));
            if (f.hole) g.restore();
            return;
        }
        if (behindPass) return;
        drawStack(s, sx(p.x), sy(p.y), p.a);
    }
    const carStack = (c) => (c.up ? runCars() : run?.mode === "special" ? colorFlipped : flipped)[c.model];
    /** 落とし穴に落ちる物は、穴の口から下を隠す */
    function clipHole(h) {
        g.save();
        g.beginPath();
        g.rect(sx(h.x) - h.r, 0, h.r * 2, sy(h.y));
        g.ellipse(sx(h.x), sy(h.y), h.r, h.r * SQ, 0, 0, TAU);
        g.clip();
    }
    function drawCar(c, behindPass) {
        const s = carStack(c);
        const turn = turnOf(c.a);
        if (c.falling) {
            const f = c.fall;
            if (!!f.behind !== behindPass) return;
            const alpha = clamp(1 - (f.t - 0.8) / 0.5, 0, 1);
            if (f.hole) { clipHole(f.hole); drawStack(s, sx(c.x), sy(c.y) + f.z * 0.7, turn, alpha); g.restore(); return; }
            if (c.flip) drawRolled(g, runCars()[c.model], sx(c.x), sy(c.y) + f.z, turn, rollOf(c), 0, alpha);
            else drawStack(s, sx(c.x), sy(c.y) + f.z, turn, alpha);
            return;
        }
        if (behindPass) return;
        if (c.flip) {
            const k = clamp(c.flip.t / PH.FLIP_T, 0, 1);
            drawRolled(g, runCars()[c.model], sx(c.x), sy(c.y), turn, rollOf(c), Math.sin(Math.PI * k) * 16);
        } else drawStack(s, sx(c.x), sy(c.y), turn);
    }
    /** 転がっている角度(長い軸のまわり)。起きていれば 0、裏返っていれば PI から始まる */
    function rollOf(c) {
        const k = clamp(c.flip.t / PH.FLIP_T, 0, 1);
        const e = k * k * (3 - 2 * k);
        return (c.up ? 0 : Math.PI) + c.flip.dir * Math.PI * e;
    }
    /** ペンを構えた絵。ノックの先は、実際に当たる点(penContact)の手前 */
    function drawPen(c, ang, charge, spin, penId) {
        const ps = penStacks[penId] || penStacks.cuby;
        const dx = Math.cos(ang), dy = Math.sin(ang);
        const gap = 3 + charge * 30;
        const hit = PH.penContact(c, ang, spin) || PH.penContact(c, ang, 0);
        const tipX = hit.x - dx * gap, tipY = hit.y - dy * gap;
        const cx = tipX - dx * (ps.h / 2), cy = tipY - dy * (ps.h / 2);
        // ペンは少し浮かせる(車の真ん中の高さ)
        drawShadow(ps, sx(cx), sy(cy) + 4, turnOf(ang), 0.2);
        drawStack(ps, sx(cx), sy(cy) - 3, turnOf(ang));
    }
    /** ガイド: 実際に弾いたときの飛び出す向きと距離、当たる点、回る向き */
    function drawGuide(c, ang, charge, spin) {
        const pv = PH.flickPreview(c, ang, st.aim.charging ? charge : 0.5, spin, penBoost("p"), penPhys(meta.p.pen));
        const sp = Math.hypot(pv.vx, pv.vy) || 1;
        const dx = pv.vx / sp, dy = pv.vy / sp;
        const fk = c.up ? 1 : 1.4;
        const dist = (sp * sp) / (2 * PH.G_FRIC * c.fric * fk);
        const len = st.aim.charging ? dist : 40;
        g.fillStyle = "rgba(255,255,255,0.85)";
        for (let d = 10; d < len; d += 9) {
            const x = c.x + dx * d, y = c.y + dy * d;
            g.fillRect(snap(sx(x)) - 1, snap(sy(y)) - 1, 2, 2);
        }
        if (st.aim.charging) {
            const x = c.x + dx * len, y = c.y + dy * len;
            const on = PH.onDesk(world.desk, x, y) && !PH.inHole(world, x, y);
            g.strokeStyle = on ? "#ffffff" : COL.red;
            g.lineWidth = 1;
            g.beginPath(); g.ellipse(snap(sx(x)), snap(sy(y)), 6, 4.5, 0, 0, TAU); g.stroke();
        }
        // 当たる点(車の高さの真ん中)
        const hx = snap(sx(pv.hit.x)), hy = snap(sy(pv.hit.y)) - 5;
        g.fillStyle = COL.cyan;
        g.fillRect(hx - 2, hy - 0.5, 5, 1); g.fillRect(hx - 0.5, hy - 2, 1, 5);
        // 回る向き(車のまわりの小さな弧)
        if (Math.abs(pv.w) > 1.5) {
            const r = c.L * 0.62, a0 = -Math.PI / 2, sweep = clamp(pv.w / 12, -1, 1) * 1.6;
            g.strokeStyle = COL.cyan; g.lineWidth = 1;
            g.beginPath(); g.ellipse(snap(sx(c.x)), snap(sy(c.y)) - 4, r, r * SQ, 0, a0, a0 + sweep, sweep < 0); g.stroke();
            const ea = a0 + sweep, ex = sx(c.x) + Math.cos(ea) * r, ey = sy(c.y) - 4 + Math.sin(ea) * r * SQ;
            g.fillRect(snap(ex) - 1, snap(ey) - 1, 3, 3);
        }
    }
    function drawWorld() {
        g.drawImage(layers.bg, 0, 0);
        for (const c of world.cars) if (c.alive) drawCar(c, true);
        for (const p of world.props) if (p.alive) drawProp(p, true);
        g.drawImage(layers.desk, 0, 0);
        // 消しカス
        for (const d of ctx.decals) { g.fillStyle = d.color; g.fillRect(snap(sx(d.x)), snap(sy(d.y)), 1, 1); }
        // 落とし穴
        for (const h of world.holes) {
            h.t += 1 / 60;
            const k = clamp(h.t * 5, 0, 1), r = h.r * k;
            const x = sx(h.x), y = sy(h.y);
            g.fillStyle = "#3a2418"; g.beginPath(); g.ellipse(x, y, r + 1.5, (r + 1.5) * SQ, 0, 0, TAU); g.fill();
            g.fillStyle = "#050308"; g.beginPath(); g.ellipse(x, y, r, r * SQ, 0, 0, TAU); g.fill();
            // 奥の壁(穴の内側が見える)
            g.fillStyle = "#6a4428"; g.beginPath(); g.ellipse(x, y - r * SQ * 0.35, r * 0.92, r * SQ * 0.62, 0, Math.PI, TAU); g.fill();
            g.fillStyle = "#050308"; g.beginPath(); g.ellipse(x, y + 1, r * 0.86, r * SQ * 0.7, 0, 0, TAU); g.fill();
        }
        // アイテム
        for (const it of st.items) {
            it.born = Math.min(1, it.born + 1 / 30);
            const bob = Math.sin(ctx.t * 3 + it.t) * 1.5;
            const col = ITEMS[it.kind].color;
            g.globalAlpha = (0.3 + 0.15 * Math.sin(ctx.t * 4 + it.t)) * it.born;
            g.fillStyle = col;
            g.beginPath(); g.ellipse(sx(it.x), sy(it.y), 10, 7.5, 0, 0, TAU); g.fill();
            g.globalAlpha = it.born;
            g.drawImage(itemIcons[it.kind], snap(sx(it.x) - 5.5), snap(sy(it.y) - 13 + bob - (1 - it.born) * 10));
            g.globalAlpha = 1;
        }
        // 影
        for (const o of st.obstacles) drawShadow(o.stack, sx(o.x), sy(o.y), o.type === "circle" ? 0 : (o.a || 0), 0.3);
        for (const c of world.cars) if (c.alive && !c.falling) drawShadow(carStack(c), sx(c.x), sy(c.y), turnOf(c.a), c.flip ? 0.18 : 0.32);
        for (const p of world.props) if (p.alive && !p.falling) drawShadow(propFrame(p), sx(p.x), sy(p.y), p.a, 0.3);
        // 物と車を地面の y で並べる
        const items = [];
        for (const o of st.obstacles) items.push({ y: o.y, draw: () => drawStack(o.stack, sx(o.x), sy(o.y), o.type === "circle" ? 0 : (o.a || 0)) });
        for (const c of world.cars) if (c.alive && !(c.falling && c.fall.behind)) items.push({ y: c.falling && !c.fall.hole ? c.y + 400 : c.y, draw: () => drawCar(c, false) });
        for (const p of world.props) if (p.alive && !(p.falling && p.fall.behind)) items.push({ y: p.falling && !p.fall.hole ? p.y + 400 : p.y, draw: () => drawProp(p, false) });
        items.sort((a, b) => a.y - b.y);
        // 名札(車の下に色の印)
        for (const c of world.cars) {
            if (!c.alive || c.falling) continue;
            const m = meta[c.id];
            g.strokeStyle = m.color; g.lineWidth = 1;
            g.globalAlpha = 0.7;
            g.beginPath(); g.ellipse(snap(sx(c.x)), snap(sy(c.y)), c.L * 0.55, c.L * 0.55 * SQ, 0, 0, TAU); g.stroke();
            g.globalAlpha = 1;
        }
        items.forEach((it) => it.draw());
        // ペンとガイド
        if (ctx.state === "aim" && !ctx.story) {
            const c = carById("p");
            if (DIFF.guide) drawGuide(c, st.aim.ang, st.aim.charge, st.aim.spin);
            drawPen(c, st.aim.ang, st.aim.charge, st.aim.spin, meta.p.pen);
        } else if (ctx.state === "cpu" && st.cpu && st.cpu.phase !== "think") {
            drawPen(carById(st.shooter), st.cpu.ang, st.cpu.charge, st.cpu.plan?.spin || 0, meta[st.shooter].pen);
        } else if (ctx.state === "moving" && st.shot && st.shot.t < 0.3) {
            const c = carById(st.shot.id);
            if (c && c.alive) {
                g.globalAlpha = clamp(1 - st.shot.t / 0.3, 0, 1);
                // 弾いた位置にペンを残す(車は前へ進んでいる)
                const s0 = st.shot;
                const ps = penStacks[meta[s0.id].pen] || penStacks.cuby;
                if (!s0.penAt) {
                    const dx = Math.cos(s0.ang), dy = Math.sin(s0.ang);
                    s0.penAt = { x: s0.hit.x - dx * (1 + ps.h / 2), y: s0.hit.y - dy * (1 + ps.h / 2) };
                }
                drawStack(ps, sx(s0.penAt.x), sy(s0.penAt.y) - 3, turnOf(s0.ang));
                g.globalAlpha = 1;
            }
        }
        if (ctx.state === "cpu" && st.cpu?.phase === "think") {
            const c = carById(st.shooter);
            text(tr("thinking"), sx(c.x), sy(c.y) - 34, 12, meta[st.shooter].color, "center");
        }
        if (ctx.place) drawPlace(ctx.place.kind, ctx.place.id, ctx.place.x, ctx.place.y, ctx.place.ok, true);
        if (ctx.cpuPlace) drawPlace(ctx.cpuPlace.kind, ctx.cpuPlace.id, ctx.cpuPlace.x, ctx.cpuPlace.y, true, false);
        // 粒
        for (const p of ctx.parts) {
            g.fillStyle = p.color;
            const s = p.kind === "spark" ? 2 : 1;
            g.fillRect(snap(sx(p.x)), snap(sy(p.y) - p.z), s, s);
        }
        // 名前
        for (const c of world.cars) {
            if (!c.alive || c.falling) continue;
            const m = meta[c.id];
            const label = m.isPlayer ? "YOU" : m.name;
            text(label, snap(sx(c.x)), snap(sy(c.y) - 30), 10, m.color, "center");
            // 持っているアイテム・効いているもの(名前の上に小さく)
            const marks = [...m.stock, ...(m.extra > 0 ? ["double"] : []), ...(m.heavy > 0 ? ["heavy"] : [])];
            marks.forEach((k, i) => {
                const x = snap(sx(c.x) - (marks.length * 9) / 2 + i * 9), y = snap(sy(c.y) - 41);
                g.globalAlpha = m.stock.includes(k) && i < m.stock.length ? 0.75 : 1;
                g.drawImage(itemIcons[k], x, y, 8, 8);
                g.globalAlpha = 1;
            });
        }
        for (const q of ctx.popups) {
            const a = clamp(1.4 - q.t, 0, 1);
            g.globalAlpha = a;
            text(q.text, sx(q.x), sy(q.y) - 30 - q.t * 18, 14, q.color, "center");
            g.globalAlpha = 1;
        }
    }
    /** 場所えらびの印: ワープは半透明の車、落とし穴は点線の輪 */
    function drawPlace(kind, id, x, y, ok, mine) {
        const c = carById(id);
        const blink = 0.55 + 0.25 * Math.sin(ctx.t * 8);
        const col = ok ? (mine ? "#ffffff" : meta[id].color) : COL.red;
        if (kind === "warp") {
            drawStack(carStack(c), sx(x), sy(y), turnOf(c.a), 0.5 * blink + 0.2);
            g.strokeStyle = col; g.lineWidth = 1;
            g.beginPath(); g.ellipse(snap(sx(x)), snap(sy(y)), c.L * 0.6, c.L * 0.6 * SQ, 0, 0, TAU); g.stroke();
            // 今の位置から線
            g.globalAlpha = 0.5; g.setLineDash([3, 3]);
            g.beginPath(); g.moveTo(sx(c.x), sy(c.y)); g.lineTo(sx(x), sy(y)); g.stroke();
            g.setLineDash([]); g.globalAlpha = 1;
        } else {
            g.globalAlpha = blink;
            g.fillStyle = "rgba(0,0,0,0.45)"; g.beginPath(); g.ellipse(sx(x), sy(y), HOLE_R, HOLE_R * SQ, 0, 0, TAU); g.fill();
            g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([3, 2]);
            g.beginPath(); g.ellipse(snap(sx(x)), snap(sy(y)), HOLE_R + 2, (HOLE_R + 2) * SQ, 0, 0, TAU); g.stroke();
            g.setLineDash([]); g.globalAlpha = 1;
        }
        g.drawImage(itemIcons[kind], snap(sx(x) - 5.5), snap(sy(y) - 30));
    }
    function drawHud() {
        g.fillStyle = "rgba(0,0,0,0.55)";
        g.fillRect(0, 0, W, 24);
        text(cardName(st.def), 8, 5, 12, COL.white);
        if (run.mode === "special") text(tr("modeTag"), 250, 5, 12, COL.magenta);
        // 予備の消しゴム
        text(tr("lives"), 330, 5, 12, COL.gray);
        for (let i = 0; i < run.lives; i++) {
            const b = runCars()[run.car].get(-Math.PI / 2 + 0.0001);
            g.drawImage(b.img, 0, 0, b.img.width, b.img.height, 370 + i * 20, 2, b.img.width * 0.4, b.img.height * 0.4);
        }
        text(`${tr("score")} ${String(run.score).padStart(6, "0")}`, W - 8, 5, 12, COL.yellow, "right");
        drawPanel();
        if (ctx.turnBanner) {
            const tb = ctx.turnBanner;
            const a = clamp(Math.min(tb.t * 6, (1.4 - tb.t) * 4), 0, 1);
            g.globalAlpha = a;
            g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(0, 34, W, 26);
            text(tb.text, W / 2, 39, 16, tb.color, "center");
            g.globalAlpha = 1;
        }
        if (ctx.state === "place" && ctx.place) {
            g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(0, 34, W, 26);
            text(tr(ctx.place.kind === "warp" ? "placeWarp" : "placeHole"), W / 2, 39, 16, ITEMS[ctx.place.kind].color, "center");
            g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(0, H - 18, W, 18);
            text(tr("placeHint"), W / 2, H - 15, 10, COL.gray, "center");
        }
        // 操作のヒント
        if (ctx.state === "aim" && !ctx.story) {
            g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(0, H - 18, W, 18);
            text(tr("controls")[0] + "   " + tr("controls")[1] + "   " + tr("controls")[2], W / 2, H - 15, 10, COL.gray, "center");
        }
    }
    /** パネルに出す人と表情: 反応中はその人、ふだんは打つ番の人(まばたきあり) */
    function panelFace() {
        if (ctx.react) return { who: ctx.react.who, expr: ctx.react.expr };
        const id = st.shooter || "p";
        const who = meta[id]?.who || "heroine";
        return { who, expr: ctx.blinkT < 0 ? "blink" : "idle" };
    }
    function drawPanel() {
        if (ctx.story || !["aim", "cpu", "moving", "wait", "place", "roundEnd", "clear"].includes(ctx.state)) return;
        g.save();
        g.translate(panelPos.x, panelPos.y);
        g.scale(PANEL_K, PANEL_K);
        const x = 0, y = 0;
        const f = panelFace();
        const id = Object.keys(meta).find((k) => meta[k].who === f.who) || "p";
        const color = meta[id]?.color || COL.yellow;
        // 枠
        g.fillStyle = "rgba(4,8,24,0.88)"; g.fillRect(x, y, 150, 156);
        g.strokeStyle = color; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, 148, 154);
        // 顔(背景は人の色の光)
        const px = x + 6, py = y + 6, ps = 120;
        g.save();
        g.beginPath(); g.rect(px, py, ps, ps); g.clip();
        const bg = g.createRadialGradient(px + ps / 2, py + ps * 0.45, 6, px + ps / 2, py + ps / 2, ps * 0.75);
        bg.addColorStop(0, color); bg.addColorStop(0.55, "#1a2048"); bg.addColorStop(1, "#060814");
        g.globalAlpha = 0.9; g.fillStyle = bg; g.fillRect(px, py, ps, ps); g.globalAlpha = 1;
        const set = faces[f.who];
        const img = set?.[f.expr] || set?.idle;
        if (img) {
            // 伸び縮みさせると顔がゆがむので、0.5px ほど上下させるだけ(息づかい)
            const breath = Math.sin(ctx.t * 1.9) * 0.5;
            const hop = f.expr === "smile" ? Math.abs(Math.sin(ctx.t * 9)) * 2 : f.expr === "shock" ? Math.sin(ctx.t * 40) * 0.8 : 0;
            g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
            g.drawImage(img, px - 4 + (f.expr === "shock" ? hop : 0), py + 2 - breath - (f.expr === "smile" ? hop : 0), ps + 8, ps + 8);
            g.imageSmoothingEnabled = false;
        } else {
            g.drawImage(portraits[LOOKS[f.who] ? f.who : "heroine"], px + 12, py + 12, 96, 96);
        }
        g.restore();
        g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 1; g.strokeRect(px - 0.5, py - 0.5, ps + 1, ps + 1);
        // 名札
        const name = f.who === "heroine" ? loc(data.heroine.name) : loc(data.people[f.who]?.name);
        g.fillStyle = "#0a1430"; g.fillRect(x + 6, y + 131, ps, 19);
        g.strokeStyle = color; g.strokeRect(x + 6.5, y + 131.5, ps - 1, 18);
        text(name, x + 6 + ps / 2, y + 134, 12, color, "center");
        // 力のゲージ(右の縦の棒)
        const ch = ctx.state === "aim" ? st.aim.charge : ctx.state === "cpu" ? (st.cpu?.charge || 0) : 0;
        const gx = x + 132, gy = y + 18, gh = 108;
        text(tr("power"), gx + 6, y + 4, 9, COL.white, "center");
        g.fillStyle = "#303040"; g.fillRect(gx, gy, 12, gh);
        const fh = Math.round(gh * ch);
        g.fillStyle = ch > 0.85 ? COL.red : ch > 0.55 ? COL.orange : COL.green;
        g.fillRect(gx, gy + gh - fh, 12, fh);
        g.strokeStyle = "#f8f8f8"; g.strokeRect(gx + 0.5, gy + 0.5, 11, gh - 1);
        // 回転(自分の番だけ): 名札の右に印
        if (ctx.state === "aim") {
            text(tr("spin"), gx + 6, y + 131, 9, COL.white, "center");
            g.fillStyle = "rgba(255,255,255,0.4)"; g.fillRect(gx - 1, y + 146, 14, 1);
            g.fillStyle = COL.cyan; g.fillRect(gx + 5 + Math.round(st.aim.spin * 6), y + 144, 3, 3);
        }
        g.restore();
    }
    function drawBanner() {
        const b = ctx.banner;
        if (!b) return;
        const a = clamp(Math.min(b.t * 4, (b.dur - b.t) * 3), 0, 1);
        g.globalAlpha = a;
        g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(0, 150, W, b.sub ? 70 : 46);
        text(b.text, W / 2, 158, 26, b.color || COL.white, "center");
        if (b.sub) text(b.sub, W / 2, 194, 12, COL.white, "center");
        g.globalAlpha = 1;
    }
    function drawStory() {
        const s = ctx.story;
        if (!s) return;
        const line = s.lines[s.idx];
        const full = loc(line.text);
        const top = H - 118;
        g.fillStyle = "rgba(0,0,16,0.92)"; g.fillRect(10, top, W - 20, 108);
        g.strokeStyle = "#f8f8f8"; g.lineWidth = 2; g.strokeRect(12, top + 2, W - 24, 104);
        g.strokeStyle = COL.cyan; g.lineWidth = 1; g.strokeRect(17.5, top + 7.5, W - 35, 93);
        const isNarr = line.speaker === "narr";
        let x = 30;
        if (!isNarr) {
            const look = line.speaker === "heroine" ? "heroine" : data.people[line.speaker]?.look || line.speaker;
            const icon = faces[look]?.icon;
            const img = icon || portraits[look];
            if (icon) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; }
            if (img) { g.drawImage(img, 26, top + 18, 64, 64); g.imageSmoothingEnabled = false; g.strokeStyle = "#f8f8f8"; g.strokeRect(25.5, top + 17.5, 65, 65); }
            const nm = line.speaker === "heroine" ? loc(data.heroine.name) : loc(data.people[line.speaker]?.name);
            text(nm, 104, top + 14, 14, COL.yellow);
            x = 104;
        }
        // 折り返し
        g.font = font(14);
        const maxW = W - x - 40;
        const shown = full.slice(0, Math.floor(s.pos));
        const lines = [];
        let cur = "";
        for (const ch of shown) {
            if (g.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch.trimStart(); } else cur += ch;
        }
        lines.push(cur);
        lines.slice(0, 3).forEach((l, i) => text(l, x, top + 36 + i * 20, 14, COL.white));
        if (s.pos >= full.length && Math.floor(s.blink * 2.5) % 2 === 0) text("▼", W - 36, top + 84, 12, COL.cyan);
    }
    function drawTitle() {
        const t = ctx.t;
        const gr = g.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, "#f8a848"); gr.addColorStop(0.55, "#f86848"); gr.addColorStop(1, "#4a2058");
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        // 太陽の縞(70年代)
        for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(255,240,180,${0.12 + i * 0.03})`; g.fillRect(0, 60 + i * 14, W, 6 - i * 0.6); }
        // 机と回る車
        g.fillStyle = "#c89060"; g.fillRect(70, 250, 500, 70);
        g.fillStyle = "#8a5a34"; g.fillRect(70, 320, 500, 14);
        const ids = data.playable;
        ids.forEach((id, i) => {
            const x = 120 + i * 80, y = 292;
            const a = t * 0.8 + i * 0.9;
            drawShadow(stacks[id], x, y, a);
            drawStack(stacks[id], x, y, a);
        });
        text("FLICK HEART", W / 2 + 3, 63, 52, "#5a1830", "center", false);
        text("FLICK HEART", W / 2, 60, 52, "#fff4c0", "center", false);
        text(tr("subtitle"), W / 2, 128, 18, "#ffffff", "center");
        tr("controls").forEach((l, i) => text(l, W / 2, 160 + i * 16, 11, "#fff0e0", "center"));
        if (Math.floor(t * 2) % 2 === 0) text(tr("start"), W / 2, 352, 16, COL.yellow, "center");
    }
    function drawSelect() {
        g.fillStyle = "#2a1a30"; g.fillRect(0, 0, W, H);
        text(tr("select"), W / 2, 18, 20, COL.yellow, "center");
        const m = ctx.menu;
        m.options.forEach((id, i) => {
            const col = i % 3, row = Math.floor(i / 3);
            const x = 120 + col * 200, y = 118 + row * 130;
            const on = i === m.sel;
            g.fillStyle = on ? "rgba(248,240,72,0.18)" : "rgba(255,255,255,0.05)";
            g.fillRect(x - 90, y - 62, 180, 120);
            if (on) { g.strokeStyle = COL.yellow; g.lineWidth = 2; g.strokeRect(x - 89, y - 61, 178, 118); }
            const a = on ? ctx.t * 1.2 : -2.4;
            const sel = carSet(ctx.mode)[id];
            drawShadow(sel, x, y - 6, a);
            drawStack(sel, x, y - 6, a);
            text(loc(carDefs[id].name), x, y + 26, 12, on ? COL.white : COL.gray, "center");
        });
        const id = m.options[m.sel], d = carDefs[id];
        g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(40, 320, W - 80, 64);
        text(loc(d.note), W / 2, 328, 13, COL.white, "center");
        const bar = (label, v, y) => {
            text(label, 200, y - 2, 11, COL.gray, "right");
            g.fillStyle = "#404050"; g.fillRect(210, y, 200, 8);
            g.fillStyle = COL.cyan; g.fillRect(210, y, Math.round(200 * clamp(v, 0, 1)), 8);
        };
        bar(tr("weight"), (d.m - 0.75) / 0.5, 352);
        bar(tr("slide"), (1.25 - d.fric) / 0.45, 366);
        text(tr("decide"), W - 50, 360, 11, COL.yellow, "right");
    }
    function drawMode() {
        g.fillStyle = "#24182e"; g.fillRect(0, 0, W, H);
        text(tr("modeTitle"), W / 2, 24, 20, COL.yellow, "center");
        const m = ctx.menu;
        m.options.forEach((k, i) => {
            const x = 40, y = 70 + i * 160, w = W - 80, h = 144;
            const on = i === m.sel;
            g.fillStyle = on ? "rgba(248,240,72,0.16)" : "rgba(255,255,255,0.05)"; g.fillRect(x, y, w, h);
            if (on) { g.strokeStyle = COL.yellow; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2); }
            const [name, l1, l2] = tr("modes")[k];
            text((on ? "▶ " : "  ") + name, x + 16, y + 12, 18, on ? COL.white : COL.gray);
            text(l1, x + 24, y + 42, 12, on ? COL.white : COL.gray);
            if (l2) {
                g.font = font(11);
                const lines = []; let cur = "";
                for (const ch of l2) { if (g.measureText(cur + ch).width > w - 48 && cur) { lines.push(cur); cur = ch.trimStart(); } else cur += ch; }
                lines.push(cur);
                lines.slice(0, 2).forEach((l, j) => text(l, x + 24, y + 60 + j * 14, 11, on ? "#d8d0e8" : COL.gray));
            }
            if (k === "special") {
                ITEM_KINDS.forEach((ik, j) => {
                    const ix = x + 16 + j * 136, iy = y + 98;
                    g.drawImage(itemIcons[ik], ix, iy, 22, 22);
                    text(loc(ITEMS[ik].name), ix + 28, iy + 1, 11, ITEMS[ik].color);
                    text(loc(ITEMS[ik].desc), ix + 28, iy + 14, 9, on ? COL.white : COL.gray);
                });
            } else {
                // 車が2台向かい合う絵
                const ids = data.playable;
                drawShadow(stacks[ids[0]], x + 140, y + 104, -Math.PI / 2); drawStack(stacks[ids[0]], x + 140, y + 104, -Math.PI / 2);
                drawShadow(stacks[ids[1]], x + 210, y + 104, Math.PI / 2); drawStack(stacks[ids[1]], x + 210, y + 104, Math.PI / 2);
            }
        });
        text(tr("decide"), W - 44, H - 18, 11, COL.yellow, "right");
    }
    function drawSelectPen() {
        g.fillStyle = "#1a2234"; g.fillRect(0, 0, W, H);
        text(tr("selectPen"), W / 2, 18, 20, COL.yellow, "center");
        const m = ctx.menu;
        m.options.forEach((id, i) => {
            const x = 120 + i * 200, y = 150;
            const on = i === m.sel;
            g.fillStyle = on ? "rgba(248,240,72,0.18)" : "rgba(255,255,255,0.05)";
            g.fillRect(x - 90, y - 96, 180, 176);
            if (on) { g.strokeStyle = COL.yellow; g.lineWidth = 2; g.strokeRect(x - 89, y - 95, 178, 174); }
            const ps = penStacks[id];
            // 立てたペンをゆっくり回す(選ばれていれば速く)
            const a = (on ? ctx.t * 1.1 : 0.5) + Math.PI;
            g.save(); g.translate(x, y); g.scale(1.6, 1.6); // 大きく見せる(断面の形が分かるように)
            drawShadow(ps, 0, 0, a, 0.25);
            drawStack(ps, 0, 0, a);
            g.restore();
            text(loc(PENS[id].name), x, y + 58, 13, on ? COL.white : COL.gray, "center");
        });
        const id = m.options[m.sel], d = PENS[id];
        g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(30, 250, W - 60, 134);
        const words = loc(d.desc);
        // 長い説明は 2行に分ける
        const cut = words.length > 38 ? (words.lastIndexOf("。", 38) + 1 || words.lastIndexOf(" ", 60) + 1 || 38) : words.length;
        text(words.slice(0, cut), W / 2, 258, 13, COL.white, "center");
        if (cut < words.length) text(words.slice(cut).trim(), W / 2, 276, 13, COL.white, "center");
        const bar = (label, v, y) => {
            text(label, 230, y - 2, 11, COL.gray, "right");
            g.fillStyle = "#404050"; g.fillRect(240, y, 200, 8);
            g.fillStyle = COL.cyan; g.fillRect(240, y, Math.round(200 * clamp(v, 0, 1)), 8);
        };
        bar(tr("pPower"), (d.power - 0.85) / 0.3, 302);
        bar(tr("pGrip"), d.grip_, 318);
        bar(tr("pTwist"), d.twist / 1.8, 334);
        bar(tr("pGauge"), (1.15 - d.charge) / 0.55, 350);
        text(tr("decide"), W - 44, 366, 11, COL.yellow, "right");
    }
    function drawTune() {
        g.fillStyle = "rgba(10,6,20,0.88)"; g.fillRect(0, 0, W, H);
        text(tr("tuneTitle"), W / 2, 40, 22, COL.yellow, "center");
        const m = ctx.menu;
        m.options.forEach((k, i) => {
            const T = TUNES[k];
            const x = 110 + i * 210, y = 110;
            const on = i === m.sel;
            g.fillStyle = on ? "rgba(248,240,72,0.2)" : "rgba(255,255,255,0.06)"; g.fillRect(x - 95, y, 190, 170);
            if (on) { g.strokeStyle = COL.yellow; g.lineWidth = 2; g.strokeRect(x - 94, y + 1, 188, 168); }
            drawTuneIcon(k, x, y + 50);
            text(loc(T.name), x, y + 96, 14, on ? COL.white : COL.gray, "center");
            g.font = font(11);
            const words = loc(T.desc);
            // 2行に折る
            const lines = [];
            let cur = "";
            for (const ch of words) { if (g.measureText(cur + ch).width > 170 && cur) { lines.push(cur); cur = ch.trimStart(); } else cur += ch; }
            lines.push(cur);
            lines.slice(0, 3).forEach((l, j) => text(l, x, y + 120 + j * 15, 11, COL.white, "center"));
        });
        const got = run.tunes.map((k) => loc(TUNES[k].name)).join(" / ");
        if (got) text(got, W / 2, 300, 11, COL.cyan, "center");
        text(tr("tuneHint"), W / 2, 350, 12, COL.gray, "center");
    }
    function drawTuneIcon(k, x, y) {
        g.save();
        g.translate(x, y);
        g.fillStyle = "#e0e0e8";
        if (k === "staple") { g.fillRect(-14, -2, 28, 3); g.fillRect(-14, -2, 3, 10); g.fillRect(11, -2, 3, 10); }
        else if (k === "glue") { g.fillStyle = "#f0f0f0"; g.fillRect(-6, -14, 12, 24); g.fillStyle = "#e04040"; g.fillRect(-6, -4, 12, 8); g.fillStyle = "#c0c0c0"; g.fillRect(-2, -20, 4, 6); }
        else if (k === "weight") { g.fillStyle = "#707884"; g.fillRect(-12, -8, 24, 16); g.fillStyle = "#a0a8b4"; g.fillRect(-12, -8, 24, 4); }
        else if (k === "spring") { g.strokeStyle = "#e0e0e8"; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(-16 + i * 4, i % 2 ? -8 : 8); g.stroke(); }
        else if (k === "shave") { g.fillStyle = "#f0a040"; g.fillRect(-14, -8, 28, 16); g.fillStyle = "#2a1a30"; g.fillRect(-9, -4, 18, 8); }
        g.restore();
    }
    function drawMenu(title, m) {
        g.fillStyle = "rgba(0,0,0,0.65)"; g.fillRect(0, 0, W, H);
        text(title, W / 2, 130, 30, COL.red, "center");
        m.options.forEach((o, i) => text((i === m.sel ? "▶ " : "  ") + o, W / 2, 200 + i * 28, 16, i === m.sel ? COL.yellow : COL.white, "center"));
    }
    function drawEnd() {
        g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(0, 0, W, H);
        const win = ctx.state === "theEnd";
        text(win ? tr("theEnd") : tr("overTitle"), W / 2, 140, 34, win ? COL.yellow : COL.red, "center");
        text(`${tr("score")} ${String(run?.score || 0).padStart(6, "0")}`, W / 2, 196, 16, COL.white, "center");
        if (Math.floor(ctx.t * 2) % 2 === 0) text(tr("toTitle"), W / 2, 250, 14, COL.gray, "center");
    }
    function render() {
        g.setTransform(2, 0, 0, 2, 0, 0);
        g.imageSmoothingEnabled = false;
        g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
        if (ctx.state === "title") { drawTitle(); return; }
        if (ctx.state === "mode") { drawMode(); return; }
        if (ctx.state === "select") { drawSelect(); return; }
        if (ctx.state === "selectPen") { drawSelectPen(); return; }
        if (world && layers) { drawWorld(); drawHud(); }
        if (ctx.state === "tune") drawTune();
        drawBanner();
        if (ctx.state === "over") drawMenu(tr("overTitle"), ctx.menu);
        if (ctx.state === "theEnd" || ctx.state === "finished") drawEnd();
        drawStory();
        if (ctx.paused) {
            g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(0, 0, W, H);
            text(tr("paused"), W / 2, 170, 28, COL.white, "center");
            text(tr("pauseHint"), W / 2, 212, 12, COL.gray, "center");
        }
    }

    // ---------- ループ ----------
    let alive = true, raf = 0, last = performance.now();
    const loop = (now) => {
        if (!alive) return;
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!ctx.externalPause) {
            try { update(dt); } catch (e) { console.error("[flick] update failed", e); }
        }
        taps.clear();
        try { render(); } catch (e) { console.error("[flick] render failed", e); }
    };
    raf = requestAnimationFrame(loop);
    setTimeout(focusRoot, 0);
    audio.playMusic("title");

    function restart() {
        run = null; st = null; world = null; layers = null; timers.length = 0;
        Object.assign(ctx, { state: "title", paused: false, finished: false, story: null, banner: null, menu: null, popups: [], parts: [], decals: [], turnBanner: null, place: null, cpuPlace: null });
        audio.setPaused(false);
        audio.playMusic("title");
        focusRoot();
    }

    return {
        unmount() {
            alive = false;
            cancelAnimationFrame(raf);
            ro.disconnect();
            container.removeEventListener("keydown", onKey);
            container.removeEventListener("keyup", onKey);
            window.removeEventListener("pointerup", onPUp);
            audio.close();
            container.innerHTML = "";
        },
        pause() { ctx.externalPause = true; audio.setPaused(true); },
        resume() { ctx.externalPause = false; audio.setPaused(false); focusRoot(); },
        restart,
        focus: focusRoot,
        // ---- 動作確認用 ----
        debugState() {
            return {
                state: ctx.state, story: !!ctx.story, stage: run?.stage, lives: run?.lives, score: run?.score, mode: run?.mode, noMiss: run?.noMiss, tunes: run?.tunes,
                items: st?.items?.map((it) => ({ kind: it.kind, x: Math.round(it.x), y: Math.round(it.y) })), holes: world?.holes?.map((h) => ({ x: Math.round(h.x), y: Math.round(h.y) })),
                meta: meta && Object.fromEntries(Object.entries(meta).map(([k, m]) => [k, { stock: m.stock, extra: m.extra, heavy: m.heavy }])), place: ctx.place && { kind: ctx.place.kind, x: Math.round(ctx.place.x), y: Math.round(ctx.place.y), ok: ctx.place.ok },
                shooter: st?.shooter, cars: world?.cars.map((c) => ({ id: c.id, x: Math.round(c.x), y: Math.round(c.y), a: +c.a.toFixed(2), alive: c.alive, falling: c.falling, up: c.up, flip: !!c.flip })),
                props: world?.props?.map((p) => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), a: +p.a.toFixed(2), roll: +p.roll.toFixed(2), alive: p.alive, falling: p.falling })),
            };
        },
        debugStart(stage = 1, car = "wedge", pen = null, mode = null) {
            if (!run) run = newRun(car);
            if (pen) run.pen = pen;
            if (mode) run.mode = mode;
            ctx.finished = false;
            startStage(clamp((stage | 0) - 1, 0, stages.length - 1), { skipStory: true });
            return true;
        },
        debugSkipStory() { while (ctx.story) { const d = ctx.story.done; ctx.story = null; d?.(); } return true; },
        debugShot(ang, power, spin = 0) { if (ctx.state !== "aim") return false; doFlick("p", ang, power, spin); return true; },
        debugWin() { world.cars.forEach((c) => { if (c.id !== "p") { c.alive = false; } }); if (["aim", "cpu", "moving"].includes(ctx.state)) { ctx.state = "moving"; st.shot = { id: "p", t: 1 }; } return true; },
        debugMiss() { const p = carById("p"); p.alive = false; ctx.state = "moving"; st.shot = { id: "p", t: 1 }; return true; },
        debugItem(kind, x, y) { st.items.push({ kind, x, y, t: 0, born: 1 }); return true; },
        debugStock(id, kind) { meta[id].stock.push(kind); return true; },
        debugHole(x, y) { digHole(x, y); return true; },
        debugResult() { return run && stageResult(run.stage); },
        debugTap(a) { taps.add(a); return true; },
        debugHeld(a, on = true) { if (on) held.add(a); else held.delete(a); return true; },
        debugPlace(id, x, y, a) { const c = carById(id); if (c) { c.x = x; c.y = y; if (a != null) c.a = a; } return !!c; },
    };
}
