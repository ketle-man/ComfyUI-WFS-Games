/**
 * LUCKY HEART — カジノのスロットマシン (WFS Games 第11弾)
 *
 *   export async function mount(container, host) -> { unmount, pause, resume, restart, focus, debug... }
 *
 * host: apiVersion / lang / settings { difficulty, sound, bgm } / runStart() / stageClear(result) / finish(result)
 *
 * ルール
 * - 3リール x 3段、ライン5本(中段・上段・下段・斜め2本)。BET 1 = 中段のみ、BET 2 = 横3本、BET 3 = 5本
 * - レバー(SPACE)で回し、ストップボタン(Z X C / SPACE で左から)で止める
 * - 当たりはレバーを引いた時点で抽選する(stages.json の chance は BET 3 での1回あたりの確率。BET が少ないとライン数に比例して下がる)
 *   当たった絵柄が有効ラインの1本にそろうリール位置を、全組み合わせの中から選ぶ
 * - 絵柄が3つそろうたびに、ディーラーのセシルとその絵柄にちなんだ画像を生成する(host.stageClear)
 * - 7種類すべてそろえるとエンディング画像。コインが尽きると敗北シーン。Q で精算(見送りの画像)
 *
 * 描画は Canvas 2D(論理サイズ W x H を枠に合わせて拡大)。
 */
import { createAudio } from "../../common/audio.js?v=0.7.1"; // loadMusic を使うので版を付けてキャッシュを避ける
import { loadFont, FONT_NAME, COL, pad } from "../../common/retro.js";
// 古いファイルがブラウザに残らないよう、このゲームのファイルには版を付けて読む(game.json の version と合わせる)
import { SONGS } from "./songs.js?v=0.1.1";
import { makeSprites } from "./sprites.js?v=0.1.1";

const GAME_ID = "slot";
// 画像・音・データの URL に付ける版。WFS が入口に付ける ?v=(game.json の version)をそのまま使う
const ASSET_VER = new URL(import.meta.url).searchParams.get("v") || "0.1.1";
const asset = (path) => { const u = new URL(path, import.meta.url); u.search = `?v=${ASSET_VER}`; return u.href; };
const W = 640;
const H = 480;
const HISCORE_KEY = "wfs_games_slot_hiscore";
// BGM は録音した曲(bgm/*.ogg、Stable Audio 3 で生成)。読めないときは songs.js の音符の曲で鳴る
// title: タイトル・精算 / casino: プレイ中 / bigwin: 大当たりのジングル(1回) / ending: コンプリート / closing: コイン切れ(閉店)
// 効果音(sfx/*.ogg、Stable Audio 3 で生成)。読めないときは共通の合成音(fallback)で鳴らす
const SFX = {
    lever: { vol: 0.9, fallback: "start" }, stop: { vol: 0.9, fallback: "hit" }, reach: { vol: 0.6, fallback: "warning" },
    win: { vol: 0.8, fallback: "item" }, coin: { vol: 0.45, fallback: "pass" }, bet: { vol: 0.8, fallback: "countdown" },
    click: { vol: 0.8, fallback: "text" }, cashout: { vol: 0.9, fallback: "perfect" }, start: { vol: 0.8, fallback: "start" },
    spin: { vol: 0.55 }, // リール回転中のループ
};
const BGM_FILES = {
    title: { vol: 0.6 }, casino: { vol: 0.6 }, bigwin: { loop: false, vol: 0.75 },
    ending: { vol: 0.65 }, closing: { vol: 0.7 },
};
// 画面の文字はふつうのフォント(ドットフォントはリールの BAR の絵柄だけ)
const UI_FONT = `"Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", "Noto Sans JP", "Microsoft YaHei", sans-serif`;

// リール窓
const CELL = 72;
const REEL_W = 92;
const REEL_GAP = 8;
const REEL_X = 220;
const REEL_Y = 64;
const ROWS = 3;
const REEL_CX = REEL_X + (REEL_W * 3 + REEL_GAP * 2) / 2; // リール窓の中心
const SPIN_SPEED = 19;      // 回転中の速さ(コマ/秒)
const REACH_SPEED = 8;      // リーチ中の最後のリール
const MIN_SPIN = 0.45;      // 回し始めてから止められるまで(秒)
const AUTO_STOPS = [0.9, 1.35, 1.8];

// ライン(リールごとの段 0=上 1=中 2=下)
const LINES = [
    { rows: [1, 1, 1], color: "#f8f048" },
    { rows: [0, 0, 0], color: "#58e8f8" },
    { rows: [2, 2, 2], color: "#58f858" },
    { rows: [0, 1, 2], color: "#f858f8" },
    { rows: [2, 1, 0], color: "#f89838" },
];
const BET_LINES = { 1: [0], 2: [0, 1, 2], 3: [0, 1, 2, 3, 4] };
const MAX_BET = 3;

const TEXT = {
    en: {
        title: "LUCKY HEART", sub: "- CASINO SLOT -",
        rules: ["LINE UP 3 SYMBOLS AND CECILE POSES FOR A PHOTO.", "COLLECT ALL 7 SYMBOLS FOR THE ENDING."],
        pushStart: "PUSH SPACE KEY",
        controls: "SPACE LEVER / STOP   Z X C STOP   ↑↓ BET   A AUTO   Q CASH OUT   ESC PAUSE",
        credit: "CREDIT", bet: "BET", win: "WIN", hi: "HI",
        reach: "REACH!", paused: "PAUSE", resume: "ESC / P TO RESUME",
        complete: "COMPLETE!", gameOver: "GAME OVER", thanks: "THANK YOU!",
        again: "PUSH SPACE KEY", generating: "GENERATING IMAGE...",
        cashConfirm: "PRESS Q AGAIN TO CASH OUT", noCoin: "NOT ENOUGH COINS",
        difficulty: { easy: "EASY", normal: "NORMAL", hard: "HARD" },
        got: (n, total) => `ALBUM ${n}/${total}`,
    },
    ja: {
        title: "LUCKY HEART", sub: "- カジノ スロット -",
        rules: ["絵柄が3つそろうと、セシルが写真を撮らせてくれます。", "7種類ぜんぶそろえるとエンディング。"],
        pushStart: "PUSH SPACE KEY",
        controls: "SPACE レバー/ストップ  Z X C ストップ  ↑↓ BET  A オート  Q 精算  ESC 一時停止",
        credit: "CREDIT", bet: "BET", win: "WIN", hi: "HI",
        reach: "リーチ!", paused: "一時停止", resume: "ESC / P で再開",
        complete: "コンプリート!", gameOver: "GAME OVER", thanks: "THANK YOU!",
        again: "PUSH SPACE KEY", generating: "画像を生成中...",
        cashConfirm: "もう一度 Q で精算します", noCoin: "コインが足りません",
        difficulty: { easy: "EASY", normal: "NORMAL", hard: "HARD" },
        got: (n, total) => `アルバム ${n}/${total}`,
    },
    zh: {
        title: "LUCKY HEART", sub: "- 赌场老虎机 -",
        rules: ["三个图案连成一线，塞西尔就会让你拍一张照片。", "集齐全部7种图案即可看到结局。"],
        pushStart: "PUSH SPACE KEY",
        controls: "SPACE 拉杆/停止  Z X C 停止  ↑↓ 押注  A 自动  Q 结算  ESC 暂停",
        credit: "CREDIT", bet: "BET", win: "WIN", hi: "HI",
        reach: "听牌!", paused: "暂停", resume: "按 ESC / P 继续",
        complete: "全部集齐!", gameOver: "GAME OVER", thanks: "THANK YOU!",
        again: "PUSH SPACE KEY", generating: "正在生成图像...",
        cashConfirm: "再按一次 Q 结算", noCoin: "硬币不足",
        difficulty: { easy: "EASY", normal: "NORMAL", hard: "HARD" },
        got: (n, total) => `相册 ${n}/${total}`,
    },
};

// ディーラーのセリフ(場面ごとに1つ選ぶ)
const TALK = {
    greet: {
        en: ["Welcome! I'm Cecile, your dealer tonight.", "Line up three symbols and I'll pose for a photo. Good luck!"],
        ja: ["いらっしゃいませ。今夜のディーラー、セシルです。", "絵柄が3つそろったら、写真を撮らせてあげますね。"],
        zh: ["欢迎光临。我是今晚的荷官塞西尔。", "三个图案连成一线，我就让你拍一张照片哦。"],
    },
    reach: {
        en: ["Reach! Come on...!", "Just one more!", "Oh, this could be it!"],
        ja: ["リーチ! 来て……!", "あとひとつ!", "これは……来るかも!"],
        zh: ["听牌! 快来……!", "只差一个了!", "这次说不定能中!"],
    },
    win: {
        en: ["Congratulations! Say cheese!", "They lined up! Hold still for the photo.", "Nice! One photo coming up."],
        ja: ["おめでとうございます! はい、チーズ♪", "そろいましたね! 写真、撮りますよ。", "お見事! 一枚どうぞ。"],
        zh: ["恭喜! 来，笑一个♪", "连成一线了! 我要拍照啦。", "漂亮! 给你拍一张。"],
    },
    big: {
        en: ["JACKPOT!! I'll give you my best pose!", "Wow, a big one! This photo is special!"],
        ja: ["大当たり!! とっておきのポーズで撮りますね!", "すごい、大きいのが来ました! 特別な一枚です!"],
        zh: ["大奖!! 我会摆出最棒的姿势!", "哇，中大奖了! 这张照片很特别哦!"],
    },
    lose: {
        en: ["So close!", "Next time, surely.", "Don't give up!", "Hmm, not this time."],
        ja: ["惜しい!", "次はきっと……", "まだまだこれからです!", "うーん、今回はハズレですね。"],
        zh: ["好可惜!", "下次一定……", "别放弃!", "嗯，这次没中呢。"],
    },
    streak: {
        en: ["The cards change with the wind... let's turn it around!", "Try MAX BET? All five lines count."],
        ja: ["流れは変わるものです。ここから巻き返しましょう!", "MAX BET なら5ラインすべて有効ですよ。"],
        zh: ["运气总会转变的，从这里翻盘吧!", "试试最大押注? 5条线全部有效哦。"],
    },
    low: {
        en: ["Only a few coins left... careful now."],
        ja: ["コインが残りわずかです……慎重に。"],
        zh: ["硬币只剩一点了……小心哦。"],
    },
    newSymbol: {
        en: (name, left) => left > 0 ? `${name} added to your album. ${left} more to go!` : `${name}! That completes the album!`,
        ja: (name, left) => left > 0 ? `${name}の写真、アルバムに追加です。あと${left}種類!` : `${name}で、アルバムが全部そろいました!`,
        zh: (name, left) => left > 0 ? `${name}的照片加入相册了。还差${left}种!` : `${name}! 相册全部集齐了!`,
    },
    complete: {
        en: ["You collected them all! Here's a very special photo for you."],
        ja: ["全部そろいました! 特別な一枚をどうぞ。"],
        zh: ["全部集齐了! 送你一张特别的照片。"],
    },
    gameover: {
        en: ["That's all for tonight... please come again."],
        ja: ["今夜はここまで……またのお越しをお待ちしています。"],
        zh: ["今晚就到这里……欢迎再次光临。"],
    },
    cashout: {
        en: ["Thank you for playing! See you again."],
        ja: ["お疲れさまでした。またいらしてくださいね。"],
        zh: ["辛苦了。欢迎下次再来哦。"],
    },
};

const GAME_KEYS = new Set(["Space", "Enter", "KeyZ", "KeyX", "KeyC", "KeyA", "KeyQ", "KeyP", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyB"]);

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mod = (a, n) => ((a % n) + n) % n;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// セシルのアニメーション用のコマ(ComfyUI で描いたもの。cecile/<name>.webp)
const FACE_FRAMES = ["idle", "blink", "smile", "wink", "reach", "lose", "sad", "dance1", "dance2", "dance3", "dance4"];
const DANCE = ["dance1", "dance2", "dance3", "dance2", "dance1", "dance4"];

/** コマを全部読み込む。1枚でも読めなければ null(ドット絵の顔で代用する) */
async function loadFaces() {
    const load = (n) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve([n, img]);
        img.onerror = () => reject(new Error(`cecile/${n}.webp`));
        img.src = asset(`./cecile/${n}.webp`);
    });
    try { return Object.fromEntries(await Promise.all(FACE_FRAMES.map(load))); }
    catch (e) { console.warn("[slot] dealer frames missing, using the pixel portrait", e); return null; }
}

async function loadData() {
    const res = await fetch(asset("./stages.json"));
    if (!res.ok) throw new Error(`stages.json: HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data?.symbols) || !Array.isArray(data?.reels) || data.reels.length !== 3) throw new Error("stages.json: symbols / reels missing");
    return data;
}

function loadNum(key) { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } }
function saveNum(key, v) { try { localStorage.setItem(key, String(v)); } catch { /* ignore */ } }

/** 3リールの止まる位置(上段のコマ番号)から、3x3 の絵柄を返す */
function gridOf(reels, stops) {
    return reels.map((strip, i) => [0, 1, 2].map((r) => strip[mod(stops[i] + r, strip.length)]));
}

/** 有効ラインのうち3つそろったもの [{ line, symbol }] */
function winsOf(grid, lines) {
    const out = [];
    for (const li of lines) {
        const rows = LINES[li].rows;
        const a = grid[0][rows[0]];
        if (a === grid[1][rows[1]] && a === grid[2][rows[2]]) out.push({ line: li, symbol: a });
    }
    return out;
}

/**
 * 全組み合わせを BET ごとに「ハズレ」「ある絵柄が1ラインだけそろう」に分ける。
 * 抽選で決めた結果に合うリール位置をここから選ぶ。
 */
function buildBuckets(reels) {
    const [n0, n1, n2] = reels.map((r) => r.length);
    const buckets = {};
    for (const bet of [1, 2, 3]) buckets[bet] = { lose: [] };
    for (let a = 0; a < n0; a++) for (let b = 0; b < n1; b++) for (let c = 0; c < n2; c++) {
        const grid = gridOf(reels, [a, b, c]);
        for (const bet of [1, 2, 3]) {
            const wins = winsOf(grid, BET_LINES[bet]);
            const key = wins.length === 0 ? "lose" : wins.length === 1 ? wins[0].symbol : null;
            if (!key) continue;
            (buckets[bet][key] ||= []).push([a, b, c]);
        }
    }
    return buckets;
}

const easeOut = (t) => 1 - (1 - t) * (1 - t);

// ---------------------------------------------------------------------------
// mount
// ---------------------------------------------------------------------------

export async function mount(container, host = {}) {
    const lang = TEXT[host.lang] ? host.lang : "en";
    const tr = (k, ...a) => {
        const v = TEXT[lang][k] ?? TEXT.en[k] ?? k;
        return typeof v === "function" ? v(...a) : v;
    };
    const loc = (obj) => (obj && (obj[lang] || obj.en)) || "";
    const talk = (key, ...a) => {
        const v = TALK[key]?.[lang] ?? TALK[key]?.en;
        return typeof v === "function" ? v(...a) : Array.isArray(v) ? pick(v) : "";
    };
    const settings = { difficulty: "normal", sound: true, bgm: true, ...(host.settings || {}) };
    const [data, faces] = await Promise.all([loadData(), loadFaces(), loadFont()]);
    const prompts = data.prompts || {};
    const symbols = data.symbols;
    const symById = Object.fromEntries(symbols.map((s) => [s.id, s]));
    const reels = data.reels;
    const buckets = buildBuckets(reels);
    const startCoins = data.start_coins?.[settings.difficulty] ?? 100;
    const chanceMul = data.chance?.[settings.difficulty] ?? 1;
    const dealerName = loc(data.dealer?.name) || "CECILE";
    const sprites = makeSprites(FONT_NAME);
    const audio = createAudio({ sound: settings.sound !== false, bgm: settings.bgm !== false, songs: SONGS });
    audio.loadSamples(Object.fromEntries(Object.keys(SFX).map((n) => [n, asset(`./sfx/${n}.ogg`)])));
    /** 効果音を鳴らす。rateJitter: 音程を少し揺らして、同じ音の繰り返しに聞こえにくくする */
    const se = (name, { rateJitter = 0, vol = 1 } = {}) => {
        const d = SFX[name] || {};
        if (audio.hasSample(name)) audio.playSample(name, { vol: (d.vol ?? 1) * vol, rate: 1 + (Math.random() * 2 - 1) * rateJitter });
        else if (d.fallback) audio.sfx(d.fallback);
    };
    const spinLoop = (on) => { if (on) audio.startLoop("spin", SFX.spin.vol); else audio.stopLoop("spin"); };
    audio.loadMusic(Object.fromEntries(Object.entries(BGM_FILES).map(([n, o]) => [n, { ...o, url: asset(`./bgm/${n}.ogg`) }])));

    const ctx = {
        mode: "title",       // title | idle | spin | settle | over
        finished: false,
        userPause: false,
        externalPause: false,
        hiScore: loadNum(HISCORE_KEY),
        credits: startCoins,
        bet: MAX_BET,
        win: 0,               // 直前の払い出し(表示用)
        payLeft: 0,           // 払い出し中の残り
        payT: 0,
        wins: [],             // 直前のスピンでそろったライン
        winCount: 0,          // 画像を生成した回数
        collected: {},        // 絵柄 id: そろった回数
        loseStreak: 0,
        auto: false,
        autoT: 0,
        spinT: 0,
        outcome: null,        // [a, b, c]
        forced: null,         // 動作確認用: 次のスピンの結果
        reach: false,
        speech: "",
        speechT: 0,
        banner: "", bannerSub: "", bannerT: 0, bannerColor: COL.yellow,
        overKind: "",         // ending | gameover | cashout
        cashConfirmT: 0,
        flashT: 0,
        pendingOver: "",      // 払い出し後に移る終了画面
        leverT: 0,            // レバーの引き具合 1=いっぱいに引いた → 0 に戻る
        face: "idle",         // セシルの表情(faceT 秒のあいだ)
        faceT: 0,
        blinkT: 3,            // 次のまばたきまで
    };
    const reelState = reels.map((strip) => ({ pos: Math.floor(Math.random() * strip.length), state: "stopped", pressT: 0, from: 0, to: 0, t: 0, dur: 0, bounce: 0, speed: SPIN_SPEED }));
    const paused = () => ctx.userPause || ctx.externalPause;

    // ---- DOM ----
    container.innerHTML = "";
    const root = document.createElement("div");
    root.tabIndex = 0;
    root.style.cssText = "width:100%;height:100%;position:relative;outline:none;overflow:hidden;background:#05030a;";
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    canvas.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%, -50%);";
    root.appendChild(canvas);
    container.appendChild(root);
    const g = canvas.getContext("2d");

    // 表示する大きさ x 画面の解像度で描く(拡大でぼやけたりドットっぽくならないように)。座標は論理サイズ W x H のまま
    let scale = 1;
    const fit = () => {
        scale = Math.min(root.clientWidth / W, root.clientHeight / H) || 1;
        const dpr = window.devicePixelRatio || 1;
        canvas.style.width = `${Math.round(W * scale)}px`;
        canvas.style.height = `${Math.round(H * scale)}px`;
        canvas.width = Math.max(1, Math.round(W * scale * dpr));
        canvas.height = Math.max(1, Math.round(H * scale * dpr));
    };
    const ro = new ResizeObserver(fit);
    ro.observe(root);
    fit();
    const focusRoot = () => root.focus({ preventScroll: true });

    const finish = (result) => {
        if (ctx.finished) return;
        ctx.finished = true;
        try { host.finish?.(result); } catch (e) { console.error("[slot] host.finish failed", e); }
    };

    const say = (text, sec = 4) => { ctx.speech = text; ctx.speechT = sec; };
    const setFace = (name, sec = 2.5) => { ctx.face = name; ctx.faceT = sec; };
    const banner = (text, sub = "", color = COL.yellow, sec = 2.2) => Object.assign(ctx, { banner: text, bannerSub: sub, bannerColor: color, bannerT: sec });
    const collectedCount = () => symbols.filter((s) => ctx.collected[s.id]).length;
    const saveHi = () => { if (ctx.credits > ctx.hiScore) { ctx.hiScore = ctx.credits; saveNum(HISCORE_KEY, ctx.hiScore); } };

    // ---------------- prompts ----------------

    function rewardsFor(scene) {
        const out = [];
        const add = (text, source) => { if (text) out.push({ type: "prompt", text, weight: 1, source }); };
        add(prompts.style, "style");
        add(prompts.character, "character");
        add(scene, "scene");
        return out;
    }

    function sendWinImage(sym, pay) {
        ctx.winCount++;
        try {
            host.stageClear?.({
                gameId: GAME_ID, kind: "stage", cleared: true,
                stage: ctx.winCount, stagesTotal: symbols.length,
                stageName: `${loc(sym.name)} x3  +${pay}`,
                score: ctx.credits, symbol: sym.id,
                negative: prompts.negative || "",
                rewards: rewardsFor(sym.scene),
            });
        } catch (e) { console.error("[slot] host.stageClear failed", e); }
    }

    function endRun(kind) {
        ctx.mode = "over";
        ctx.overKind = kind;
        ctx.auto = false;
        saveHi();
        audio.playMusic(kind === "ending" ? "ending" : kind === "cashout" ? "title" : "closing");
        const scene = kind === "ending" ? prompts.ending : kind === "cashout" ? prompts.cashout : prompts.gameover;
        const negative = [prompts.negative, kind === "gameover" ? prompts.gameover_negative : ""].filter(Boolean).join(", ");
        say(talk(kind === "ending" ? "complete" : kind), 99);
        setFace(kind === "gameover" ? "sad" : kind === "cashout" ? "wink" : "smile", 1e9);
        spinLoop(false);
        if (kind === "cashout") se("cashout");
        finish({
            gameId: GAME_ID, kind: kind === "ending" ? "ending" : "gameover", cleared: kind === "ending",
            score: ctx.credits, stage: ctx.winCount, stagesTotal: symbols.length,
            stageName: kind === "ending" ? "COMPLETE" : kind === "cashout" ? `CASH OUT ${ctx.credits}` : "GAME OVER",
            negative, rewards: rewardsFor(scene),
        });
    }

    // ---------------- spin ----------------

    function startRun() {
        Object.assign(ctx, {
            mode: "idle", finished: false, credits: startCoins, bet: Math.min(MAX_BET, startCoins), win: 0, payLeft: 0, wins: [],
            winCount: 0, collected: {}, loseStreak: 0, auto: false, overKind: "", pendingOver: "", banner: "", bannerT: 0,
        });
        try { host.runStart?.(); } catch (e) { console.error("[slot] host.runStart failed", e); }
        se("start");
        audio.playMusic("casino");
        say((TALK.greet[lang] || TALK.greet.en).join(lang === "en" ? " " : ""), 6);
        setFace("smile", 2.5);
    }

    /** 抽選: 当たりの絵柄(または "lose")を決め、それに合うリール位置を選ぶ */
    function draw() {
        const bet = ctx.bet;
        const lines = BET_LINES[bet].length;
        let key = "lose";
        if (ctx.forced) { key = ctx.forced; ctx.forced = null; }
        else {
            let r = Math.random();
            for (const s of symbols) {
                const p = (Number(s.chance) || 0) * chanceMul * lines / LINES.length;
                if (r < p) { key = s.id; break; }
                r -= p;
            }
        }
        const list = buckets[bet][key]?.length ? buckets[bet][key] : buckets[bet].lose;
        return pick(list);
    }

    function lever() {
        if (ctx.mode !== "idle" || paused()) return;
        if (ctx.credits < 1) return;
        if (ctx.credits < ctx.bet) ctx.bet = ctx.credits;
        ctx.credits -= ctx.bet;
        ctx.win = 0;
        ctx.wins = [];
        ctx.reach = false;
        ctx.cashConfirmT = 0;
        ctx.outcome = draw();
        ctx.mode = "spin";
        ctx.spinT = 0;
        for (const r of reelState) Object.assign(r, { state: "spin", speed: SPIN_SPEED, bounce: 0 });
        ctx.leverT = 1;
        ctx.faceT = 0;
        se("lever");
        spinLoop(true);
    }

    function stopReel(i) {
        const r = reelState[i];
        if (ctx.mode !== "spin" || paused() || r.state !== "spin" || ctx.spinT < MIN_SPIN) return;
        const n = reels[i].length;
        const target = ctx.outcome[i];
        // 下向きに流れる(pos が減る)。止まる位置まで最低2コマは進める
        let d = mod(r.pos - target, n);
        if (d < 2) d += n;
        r.pressT = 0.18;
        Object.assign(r, { state: "stopping", from: r.pos, to: r.pos - d, t: 0, dur: clamp(d / r.speed * 1.5, 0.18, 1.4) });
    }

    function stopNext() {
        const i = reelState.findIndex((r) => r.state === "spin");
        if (i >= 0) stopReel(i);
    }

    function onReelStopped() {
        se("stop", { rateJitter: 0.04 });
        const spinning = reelState.filter((r) => r.state !== "stopped");
        // 2本止まって、残り1本でそろう可能性があればリーチ(残りのリールはゆっくり回す)
        if (spinning.length === 1 && !ctx.reach) {
            const last = reelState.indexOf(spinning[0]);
            const stops = reelState.map((r, i) => (i === last ? 0 : mod(Math.round(r.pos), reels[i].length)));
            const grid = gridOf(reels, stops);
            const reach = BET_LINES[ctx.bet].some((li) => {
                const rows = LINES[li].rows;
                const others = [0, 1, 2].filter((k) => k !== last).map((k) => grid[k][rows[k]]);
                return others[0] === others[1];
            });
            if (reach) {
                ctx.reach = true;
                if (spinning[0].state === "spin") spinning[0].speed = REACH_SPEED;
                se("reach");
                banner(tr("reach"), "", COL.magenta, 1.2);
                say(talk("reach"), 2.5);
            }
        }
        if (spinning.length === 0) { spinLoop(false); settle(); }
    }

    function settle() {
        const stops = reelState.map((r, i) => mod(Math.round(r.pos), reels[i].length));
        const grid = gridOf(reels, stops);
        const wins = winsOf(grid, BET_LINES[ctx.bet]);
        ctx.wins = wins;
        ctx.mode = "settle";
        ctx.flashT = 0;
        if (!wins.length) {
            ctx.loseStreak++;
            if (ctx.loseStreak >= 8 && ctx.loseStreak % 8 === 0) say(talk("streak"), 4);
            else if (ctx.reach || Math.random() < 0.25) say(talk("lose"), 2.5);
            if (ctx.reach) setFace("lose", 2.2);
            if (ctx.credits > 0 && ctx.credits < 10 && Math.random() < 0.4) say(talk("low"), 3);
            ctx.settleT = 0.35;
            return;
        }
        ctx.loseStreak = 0;
        let pay = 0;
        let best = null;
        for (const w of wins) {
            const s = symById[w.symbol];
            pay += Number(s?.pay) || 0;
            if (!best || (Number(s?.pay) || 0) > (Number(best.pay) || 0)) best = s;
        }
        ctx.win = pay;
        ctx.payLeft = pay;
        ctx.payT = 0;
        ctx.settleT = 1.2;
        const isNew = !ctx.collected[best.id];
        ctx.collected[best.id] = (ctx.collected[best.id] || 0) + 1;
        const big = best.pay >= 30;
        if (big) {
            // 大当たりはジングル。鳴り終わったらプレイ中の曲に戻す(その間に終わっていたら戻さない)
            audio.playMusic("bigwin", { onEnd: () => { if (ctx.mode !== "over" && ctx.mode !== "title") audio.playMusic("casino"); } });
        } else se("win");
        banner(big ? "BIG WIN!" : "WIN!", `${loc(best.name)} x3   +${pay}`, big ? COL.magenta : COL.yellow, 2.4);
        const left = symbols.length - collectedCount();
        say(isNew ? talk("newSymbol", loc(best.name), left) : talk(big ? "big" : "win"), 4);
        setFace(big || Math.random() < 0.5 ? "smile" : "wink", 3);
        if (best.image !== false) sendWinImage(best, pay);
        if (left === 0 && isNew) ctx.pendingOver = "ending";
    }

    function afterSettle() {
        saveHi();
        if (ctx.pendingOver) { const k = ctx.pendingOver; ctx.pendingOver = ""; endRun(k); return; }
        if (ctx.credits < 1) { endRun("gameover"); return; }
        if (ctx.credits < ctx.bet) ctx.bet = ctx.credits;
        ctx.mode = "idle";
        ctx.autoT = 0.5;
    }

    function changeBet(d) {
        if (ctx.mode !== "idle") return;
        const n = clamp(ctx.bet + d, 1, Math.min(MAX_BET, Math.max(1, ctx.credits)));
        if (n !== ctx.bet) { ctx.bet = n; se("bet", { rateJitter: 0.05 }); }
    }

    function cashOut() {
        if (ctx.mode !== "idle") return;
        if (ctx.cashConfirmT > 0) { endRun("cashout"); return; }
        ctx.cashConfirmT = 2.5;
        banner(tr("cashConfirm"), "", COL.orange, 2.5);
        se("click");
    }

    // ---------------- update ----------------

    function update(dt) {
        ctx.speechT = Math.max(0, ctx.speechT - dt);
        ctx.bannerT = Math.max(0, ctx.bannerT - dt);
        ctx.cashConfirmT = Math.max(0, ctx.cashConfirmT - dt);
        ctx.flashT += dt;
        ctx.leverT = Math.max(0, ctx.leverT - dt * 1.6);
        ctx.faceT = Math.max(0, ctx.faceT - dt);
        ctx.blinkT -= dt;
        if (ctx.blinkT < -0.14) ctx.blinkT = 2.2 + Math.random() * 3.5;
        for (const r of reelState) r.pressT = Math.max(0, r.pressT - dt);

        for (let i = 0; i < reelState.length; i++) {
            const r = reelState[i];
            const n = reels[i].length;
            if (r.state === "spin") {
                r.pos = mod(r.pos - r.speed * dt, n);
            } else if (r.state === "stopping") {
                r.t += dt;
                const k = Math.min(1, r.t / r.dur);
                r.pos = mod(r.from + (r.to - r.from) * easeOut(k), n);
                if (k >= 1) {
                    r.pos = mod(Math.round(r.to), n);
                    r.state = "stopped";
                    r.bounce = 0.12;
                    onReelStopped();
                }
            }
            if (r.bounce > 0) r.bounce = Math.max(0, r.bounce - dt);
        }

        if (ctx.mode === "spin") {
            ctx.spinT += dt;
            if (ctx.auto) AUTO_STOPS.forEach((t, i) => { if (ctx.spinT >= t + (ctx.reach && i === 2 ? 0.8 : 0)) stopReel(i); });
        } else if (ctx.mode === "settle") {
            if (ctx.payLeft > 0) {
                ctx.payT -= dt;
                while (ctx.payT <= 0 && ctx.payLeft > 0) {
                    const step = ctx.payLeft > 40 ? 5 : 1;
                    ctx.payLeft -= step;
                    ctx.credits += step;
                    ctx.payT += 0.045;
                    se("coin", { rateJitter: 0.08 });
                }
            } else {
                ctx.settleT -= dt;
                if (ctx.settleT <= 0) afterSettle();
            }
        } else if (ctx.mode === "idle" && ctx.auto) {
            ctx.autoT -= dt;
            if (ctx.autoT <= 0) lever();
        }
    }

    // ---------------- draw ----------------

    const font = (size) => `600 ${size}px ${UI_FONT}`;
    function text(str, x, y, { size = 16, color = COL.white, align = "left", shadow = null } = {}) {
        g.font = font(size);
        g.textAlign = align;
        g.textBaseline = "top";
        if (shadow) { g.fillStyle = shadow; g.fillText(str, x + 2, y + 2); }
        g.fillStyle = color;
        g.fillText(str, x, y);
    }
    function frame(x, y, w, h, outer = COL.white, inner = COL.cyan, fill = "#0a0614") {
        g.fillStyle = fill;
        g.fillRect(x, y, w, h);
        g.strokeStyle = outer; g.lineWidth = 2;
        g.strokeRect(x + 1, y + 1, w - 2, h - 2);
        g.strokeStyle = inner; g.lineWidth = 1;
        g.strokeRect(x + 5.5, y + 5.5, w - 11, h - 11);
    }
    function wrap(str, maxW, size) {
        g.font = font(size);
        const out = [];
        let line = "";
        // 英語は単語、日本語・中国語は1文字ずつ折り返す
        const tokens = lang === "en" ? str.split(/(\s+)/) : [...str];
        for (const t of tokens) {
            const next = line + t;
            // 句読点・閉じかっこは行頭に置かない(前の行にはみ出させる)
            const noHead = /^[。、，．！？!?」』）)…ー]$/.test(t);
            if (g.measureText(next).width > maxW && line.trim() && !noHead) { out.push(line.trim()); line = t.trimStart(); }
            else line = next;
        }
        if (line.trim()) out.push(line.trim());
        return out;
    }

    // レバー(右の筐体)・ストップボタン(各リールの下の丸ボタン)・BET ボタン
    const LEVER = { x: 530, y: 22, w: 98, h: 400, px: 579, py: 250, len: 150 };
    const STOP_R = 22;
    const STOP_Y = 392;
    const stopCx = (i) => REEL_X + i * (REEL_W + REEL_GAP) + REEL_W / 2;
    const BUTTONS = {
        bet: { x: 210, y: 344, w: 96, h: 20 },
    };
    function button(b, label, active, accent = COL.yellow) {
        g.fillStyle = active ? "#302048" : "#141020";
        g.fillRect(b.x, b.y, b.w, b.h);
        g.strokeStyle = active ? accent : "#505070"; g.lineWidth = 2;
        g.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
        text(label, b.x + b.w / 2, b.y + (b.h - 14) / 2, { size: 14, color: active ? accent : "#707090", align: "center" });
    }

    function drawBackground(t) {
        const grd = g.createRadialGradient(W / 2, H * 0.4, 40, W / 2, H * 0.4, W * 0.7);
        grd.addColorStop(0, "#3a0c24");
        grd.addColorStop(1, "#08030c");
        g.fillStyle = grd;
        g.fillRect(0, 0, W, H);
        // ネオンの電球
        for (let i = 0; i < 32; i++) {
            const on = (Math.floor(t * 6) + i) % 4 === 0;
            for (const y of [9, H - 9]) {
                const x = 11 + i * 19.6;
                if (on) {
                    const glow = g.createRadialGradient(x, y, 0, x, y, 8);
                    glow.addColorStop(0, "rgba(255,240,120,0.55)"); glow.addColorStop(1, "rgba(255,240,120,0)");
                    g.fillStyle = glow;
                    g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
                }
                g.fillStyle = on ? "#fff4a0" : "#5a4020";
                g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill();
            }
        }
    }

    function drawReels(t) {
        const winCells = new Set();
        const showWin = ctx.wins.length && (ctx.mode === "settle" || ctx.mode === "idle" || ctx.mode === "over");
        if (showWin) for (const w of ctx.wins) LINES[w.line].rows.forEach((row, i) => winCells.add(`${i},${row}`));
        const winX = REEL_X - 10;
        const winW = REEL_W * 3 + REEL_GAP * 2 + 20;
        frame(winX, REEL_Y - 10, winW, CELL * ROWS + 20, COL.yellow, COL.magenta, "#1a0a18");
        for (let i = 0; i < 3; i++) {
            const x = REEL_X + i * (REEL_W + REEL_GAP);
            const strip = reels[i];
            const n = strip.length;
            const r = reelState[i];
            g.save();
            g.beginPath();
            g.rect(x, REEL_Y, REEL_W, CELL * ROWS);
            g.clip();
            const rg = g.createLinearGradient(0, REEL_Y, 0, REEL_Y + CELL * ROWS);
            rg.addColorStop(0, "#b8b0c0"); rg.addColorStop(0.5, "#f8f8f8"); rg.addColorStop(1, "#b8b0c0");
            g.fillStyle = rg;
            g.fillRect(x, REEL_Y, REEL_W, CELL * ROWS);
            const bounceY = r.bounce > 0 ? Math.sin((r.bounce / 0.12) * Math.PI) * 5 : 0;
            const base = Math.floor(r.pos);
            const frac = r.pos - base;
            const blur = r.state === "spin" || (r.state === "stopping" && r.t / r.dur < 0.6);
            for (let k = -1; k <= ROWS; k++) {
                const idx = mod(base + k, n);
                const y = REEL_Y + (k - frac) * CELL + bounceY;
                const sym = sprites.symbols[strip[idx]];
                if (!sym) continue;
                const row = k;
                const lit = r.state === "stopped" && winCells.has(`${i},${row}`);
                if (lit && Math.floor(t * 5) % 2 === 0) {
                    g.fillStyle = "#f8f048";
                    g.fillRect(x + 2, y + 2, REEL_W - 4, CELL - 4);
                }
                g.globalAlpha = blur ? 0.55 : 1;
                g.drawImage(sym.big, x + (REEL_W - 64) / 2, y + (CELL - 64) / 2);
                if (blur) g.drawImage(sym.big, x + (REEL_W - 64) / 2, y + (CELL - 64) / 2 - 14);
                g.globalAlpha = 1;
            }
            // 上下の影
            const sh = g.createLinearGradient(0, REEL_Y, 0, REEL_Y + CELL * ROWS);
            sh.addColorStop(0, "rgba(0,0,0,0.45)"); sh.addColorStop(0.18, "rgba(0,0,0,0)");
            sh.addColorStop(0.82, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,0.45)");
            g.fillStyle = sh;
            g.fillRect(x, REEL_Y, REEL_W, CELL * ROWS);
            g.restore();
            if (ctx.reach && r.state !== "stopped" && Math.floor(t * 8) % 2 === 0) {
                g.strokeStyle = COL.magenta; g.lineWidth = 3;
                g.strokeRect(x - 1, REEL_Y - 1, REEL_W + 2, CELL * ROWS + 2);
            }
        }
        // ラインの番号ランプ(有効なものだけ点灯)
        const active = new Set(BET_LINES[ctx.bet]);
        LINES.forEach((ln, li) => {
            const yL = REEL_Y + ln.rows[0] * CELL + CELL / 2;
            const yR = REEL_Y + ln.rows[2] * CELL + CELL / 2;
            const on = active.has(li);
            const lampY = li < 3 ? yL : (li === 3 ? REEL_Y + 12 : REEL_Y + CELL * 3 - 12);
            g.fillStyle = on ? ln.color : "#302838";
            g.fillRect(winX - 22, lampY - 8, 16, 16);
            text(String(li + 1), winX - 14, lampY - 7, { size: 12, color: on ? "#101010" : "#605870", align: "center" });
            // そろったライン
            if (showWin && ctx.wins.some((w) => w.line === li)) {
                g.strokeStyle = ln.color; g.lineWidth = 4;
                g.beginPath();
                g.moveTo(REEL_X - 4, yL);
                g.lineTo(REEL_X + REEL_W * 1.5 + REEL_GAP, REEL_Y + ln.rows[1] * CELL + CELL / 2);
                g.lineTo(REEL_X + REEL_W * 3 + REEL_GAP * 2 + 4, yR);
                g.stroke();
            }
        });
    }

    function drawLed(label, value, x, y, w, color) {
        g.fillStyle = "#000";
        g.fillRect(x, y, w, 40);
        g.strokeStyle = "#504060"; g.lineWidth = 2;
        g.strokeRect(x + 1, y + 1, w - 2, 38);
        text(label, x + 6, y + 3, { size: 11, color: COL.gray });
        text(String(value), x + w - 8, y + 16, { size: 20, color, align: "right" });
    }

    /** 今のセシルのコマ: 回転中はダンス(リーチ中はドキドキ)、場面の表情、ふだんはまばたき */
    function faceFrame(t) {
        if (ctx.mode === "spin") return ctx.reach ? "reach" : DANCE[Math.floor(t * 3.2) % DANCE.length];
        if (ctx.faceT > 0) return ctx.face;
        return ctx.blinkT < 0 ? "blink" : "idle";
    }

    /** セシルを (x, y) から size 四方に描く。息づかいでわずかに上下し、ダンス中は弾む */
    function drawCecile(t, x, y, size) {
        if (!faces) { g.drawImage(sprites.dealer, x + (size - 160) / 2, y + size - 160 + Math.round(Math.sin(t * 2) * 1.5)); return; }
        const name = ctx.mode === "title" ? (ctx.blinkT < 0 ? "blink" : "idle") : faceFrame(t);
        const img = faces[name] || faces.idle;
        const dancing = name.startsWith("dance");
        // 伸び縮みさせると顔がゆがんで見えるので、絵はそのまま 0.6px ほど上下させるだけにする
        const breath = dancing ? 0 : Math.sin(t * 1.9) * 0.6;
        const hop = dancing ? Math.abs(Math.sin(t * Math.PI * 3.2)) * 5 : 0;
        g.save();
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = "high";
        g.drawImage(img, x, y - breath - hop, size, size);
        g.restore();
    }

    function drawDealer(t) {
        frame(12, 22, 170, 210, COL.white, COL.magenta, "#1c0c22");
        g.save();
        g.beginPath();
        g.rect(15, 25, 164, 175);
        g.clip();
        const bg = g.createRadialGradient(97, 110, 10, 97, 110, 120);
        bg.addColorStop(0, "#5a1838"); bg.addColorStop(1, "#1c0c22");
        g.fillStyle = bg;
        g.fillRect(15, 25, 164, 175);
        drawCecile(t, 15, 30, 170);
        g.restore();
        g.fillStyle = "#0a0614";
        g.fillRect(12, 200, 170, 32);
        g.strokeStyle = COL.white; g.lineWidth = 2;
        g.strokeRect(13, 201, 168, 30);
        text(dealerName, 97, 208, { size: 16, color: COL.yellow, align: "center" });
        // 吹き出し
        frame(12, 240, 170, 182, COL.white, COL.cyan, "#000010");
        if (ctx.speech) {
            const lines = wrap(ctx.speech, 146, 14);
            lines.slice(0, 8).forEach((ln, i) => text(ln, 24, 254 + i * 19, { size: 14 }));
        }
    }

    function drawLever(t) {
        const L = LEVER;
        // 筐体の側面
        const cab = g.createLinearGradient(L.x, 0, L.x + L.w, 0);
        cab.addColorStop(0, "#2a1020"); cab.addColorStop(0.5, "#4a1a34"); cab.addColorStop(1, "#200818");
        g.fillStyle = cab;
        g.fillRect(L.x, L.y, L.w, L.h);
        g.strokeStyle = COL.yellow; g.lineWidth = 2;
        g.strokeRect(L.x + 1, L.y + 1, L.w - 2, L.h - 2);
                // leverT は 1→0。最初の1/4で倒れきり、残りでゆっくり戻る
        const pull = ctx.leverT > 0.75 ? (1 - ctx.leverT) * 4 : ctx.leverT / 0.75;
        const ang = pull * Math.PI * 0.8;              // 0〜144度 手前へ倒れる
        const knobY = L.py - Math.cos(ang) * L.len;
        const near = 1 + Math.sin(ang) * 0.35;          // 手前に来るほど大きく見える
        // 溝
        g.fillStyle = "#08030a";
        g.beginPath();
        g.roundRect(L.px - 7, L.py - L.len - 4, 14, L.len * 2 * 0.9 + 8, 7);
        g.fill();
        g.strokeStyle = "#704060"; g.lineWidth = 1;
        g.stroke();
        // 軸
        const shaftW = 8 * near;
        const sg = g.createLinearGradient(L.px - shaftW, 0, L.px + shaftW, 0);
        sg.addColorStop(0, "#808898"); sg.addColorStop(0.45, "#f0f4f8"); sg.addColorStop(1, "#606878");
        g.fillStyle = sg;
        const top = Math.min(knobY, L.py), bot = Math.max(knobY, L.py);
        g.fillRect(L.px - shaftW / 2, top, shaftW, bot - top);
        // 根元の金具
        g.fillStyle = "#c8a030";
        g.beginPath(); g.arc(L.px, L.py, 13, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#806010";
        g.beginPath(); g.arc(L.px, L.py, 6, 0, Math.PI * 2); g.fill();
        // 玉
        const kr = 18 * near;
        const kg = g.createRadialGradient(L.px - kr * 0.35, knobY - kr * 0.35, kr * 0.1, L.px, knobY, kr);
        kg.addColorStop(0, "#ffb0b0"); kg.addColorStop(0.35, "#f02838"); kg.addColorStop(1, "#600810");
        g.fillStyle = kg;
        g.beginPath(); g.arc(L.px, knobY, kr, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "#300408"; g.lineWidth = 2; g.stroke();
        // 引ける合図
        const ready = ctx.mode === "idle" && ctx.credits > 0 && !paused();
        if (ready && ctx.leverT === 0 && Math.floor(t * 2) % 2 === 0) {
            text("▼", L.px, L.py + 26, { size: 16, color: COL.yellow, align: "center" });
            text("PULL", L.px, L.py + 46, { size: 14, color: COL.yellow, align: "center" });
        }
        text(tr("got", collectedCount(), symbols.length), L.px, L.y + L.h - 22, { size: 12, color: COL.cyan, align: "center" });
        if (ctx.auto) text("AUTO", L.px, L.y + 14, { size: 14, color: Math.floor(t * 3) % 2 ? COL.green : "#206020", align: "center" });
    }

    function drawStopButtons(t) {
        const spin = ctx.mode === "spin";
        ["Z", "X", "C"].forEach((key, i) => {
            const r = reelState[i];
            const cx = stopCx(i);
            const lit = spin && r.state === "spin" && ctx.spinT >= MIN_SPIN;
            const press = r.pressT > 0 ? 3 : 0;
            // 台座
            g.fillStyle = "#100810";
            g.beginPath(); g.arc(cx, STOP_Y + 4, STOP_R + 5, 0, Math.PI * 2); g.fill();
            g.fillStyle = "#c0c0c8";
            g.beginPath(); g.arc(cx, STOP_Y + 2, STOP_R + 3, 0, Math.PI * 2); g.fill();
            // 側面(押し込むと見えなくなる)
            g.fillStyle = lit ? "#801018" : "#301018";
            g.beginPath(); g.arc(cx, STOP_Y + 4, STOP_R, 0, Math.PI * 2); g.fill();
            // ボタンの面
            const y = STOP_Y - 2 + press;
            const grad = g.createRadialGradient(cx - 7, y - 8, 2, cx, y, STOP_R);
            if (lit) { grad.addColorStop(0, "#ffd0d0"); grad.addColorStop(0.4, "#ff3040"); grad.addColorStop(1, "#a01020"); }
            else { grad.addColorStop(0, "#806068"); grad.addColorStop(0.5, "#502030"); grad.addColorStop(1, "#301018"); }
            g.fillStyle = grad;
            g.beginPath(); g.arc(cx, y, STOP_R, 0, Math.PI * 2); g.fill();
            if (lit && Math.floor(t * 4) % 2 === 0) {
                g.strokeStyle = "rgba(255,120,120,0.8)"; g.lineWidth = 2;
                g.beginPath(); g.arc(cx, y, STOP_R + 6, 0, Math.PI * 2); g.stroke();
            }
            text(key, cx, y - 8, { size: 16, color: lit ? "#fff0f0" : "#806070", align: "center" });
        });
    }

    function drawPanel() {
        drawLed(tr("credit"), ctx.credits, 210, 300, 120, COL.yellow);
        drawLed(tr("bet"), ctx.bet, 336, 300, 64, COL.cyan);
        drawLed(tr("win"), ctx.win, 406, 300, 114, COL.green);
        // BET のランプ
        for (let i = 1; i <= MAX_BET; i++) {
            g.fillStyle = i <= ctx.bet ? COL.red : "#402028";
            g.fillRect(314 + (i - 1) * 16, 348, 12, 8);
        }
        text(`${tr("hi")} ${pad(ctx.hiScore)}`, 520, 345, { size: 12, color: COL.gray, align: "right" });
        button(BUTTONS.bet, `${tr("bet")} ${ctx.bet}`, ctx.mode === "idle", COL.cyan);
        text(tr("controls"), W / 2, 436, { size: 12, color: "#9090b0", align: "center" });
        if (ctx.mode === "settle" && ctx.wins.length) text(tr("generating"), 420, 346, { size: 11, color: COL.gray, align: "center" });
    }

    function drawBanner() {
        if (ctx.bannerT <= 0 || !ctx.banner) return;
        const y = REEL_Y + CELL * 1.5 - 34;
        g.fillStyle = "rgba(0,0,0,0.72)";
        g.fillRect(REEL_X - 10, y, REEL_W * 3 + REEL_GAP * 2 + 20, ctx.bannerSub ? 68 : 44);
        text(ctx.banner, REEL_CX, y + 6, { size: 28, color: ctx.bannerColor, align: "center", shadow: "#301030" });
        if (ctx.bannerSub) text(ctx.bannerSub, REEL_CX, y + 42, { size: 16, color: COL.white, align: "center" });
    }

    function drawTitle(t) {
        drawBackground(t);
        frame(40, 40, W - 80, H - 80, COL.white, COL.magenta, "rgba(10,4,16,0.9)");
        text(tr("title"), W / 2, 66, { size: 44, color: COL.yellow, align: "center", shadow: COL.magenta });
        text(tr("sub"), W / 2, 120, { size: 16, color: COL.white, align: "center" });
        text(`- ${tr("difficulty")[settings.difficulty] || ""} -`, W / 2, 142, { size: 14, color: COL.gray, align: "center" });
        drawCecile(t, 50, 168, 200);
        text(dealerName, 150, 374, { size: 16, color: COL.yellow, align: "center" });
        ["seven", "heart", "bar", "bell", "melon", "grape", "cherry"].forEach((id, i) => {
            const sp = sprites.symbols[id];
            if (sp) g.drawImage(sp.small, 268 + (i % 4) * 40, 180 + Math.floor(i / 4) * 40);
        });
        tr("rules").forEach((ln, i) => wrap(ln, 330, 13).forEach((l, j) => text(l, 268, 270 + i * 34 + j * 16, { size: 13, color: COL.cyan })));
        if (Math.floor(t * 2) % 2 === 0) text(tr("pushStart"), W / 2, 372, { size: 18, color: COL.yellow, align: "center" });
        text(`${tr("hi")} ${pad(ctx.hiScore)}    START ${startCoins}`, W / 2, 400, { size: 13, color: COL.white, align: "center" });
    }

    function drawOver() {
        g.fillStyle = "rgba(0,0,0,0.6)";
        g.fillRect(REEL_X - 10, REEL_Y + 40, REEL_W * 3 + REEL_GAP * 2 + 20, 130);
        const k = ctx.overKind;
        const title = k === "ending" ? tr("complete") : k === "cashout" ? tr("thanks") : tr("gameOver");
        const color = k === "gameover" ? COL.red : COL.yellow;
        text(title, REEL_CX, REEL_Y + 54, { size: 30, color, align: "center", shadow: "#301030" });
        text(`${tr("credit")} ${ctx.credits}   ${tr("got", collectedCount(), symbols.length)}`, REEL_CX, REEL_Y + 100, { size: 14, align: "center" });
        text(tr("again"), REEL_CX, REEL_Y + 130, { size: 16, color: COL.yellow, align: "center" });
    }

    function drawPause() {
        g.fillStyle = "rgba(0,0,0,0.6)";
        g.fillRect(0, 0, W, H);
        text(tr("paused"), W / 2, H / 2 - 30, { size: 32, color: COL.yellow, align: "center" });
        text(tr("resume"), W / 2, H / 2 + 14, { size: 14, color: COL.gray, align: "center" });
    }

    function render(t) {
        const k = canvas.width / W;
        g.setTransform(k, 0, 0, k, 0, 0);
        g.imageSmoothingEnabled = false; // リールの絵柄はドット絵のままくっきり
        if (ctx.mode === "title") { drawTitle(t); return; }
        drawBackground(t);
        drawDealer(t);
        drawReels(t);
        drawLever(t);
        drawPanel();
        drawStopButtons(t);
        drawBanner();
        if (ctx.mode === "over") drawOver();
        if (ctx.userPause) drawPause();
    }

    // ---------------- input ----------------

    function togglePause() {
        if (ctx.mode === "title" || ctx.mode === "over") return;
        ctx.userPause = !ctx.userPause;
        audio.setPaused(paused());
    }

    function handleKey(code) {
        if (code === "Escape" || code === "KeyP") { togglePause(); return; }
        if (ctx.userPause) return;
        switch (ctx.mode) {
            case "title":
                if (code === "Space" || code === "Enter") startRun();
                break;
            case "over":
                if (code === "Space" || code === "Enter") { ctx.mode = "title"; se("click"); audio.playMusic("title"); }
                break;
            case "idle":
                if (code === "Space" || code === "Enter") lever();
                else if (code === "ArrowUp" || code === "ArrowRight" || code === "KeyB") changeBet(code === "KeyB" && ctx.bet === MAX_BET ? -(MAX_BET - 1) : 1);
                else if (code === "ArrowDown" || code === "ArrowLeft") changeBet(-1);
                else if (code === "KeyA") { ctx.auto = !ctx.auto; ctx.autoT = 0.3; se("click"); }
                else if (code === "KeyQ") cashOut();
                break;
            case "spin":
                if (code === "Space" || code === "Enter") stopNext();
                else if (code === "KeyZ") stopReel(0);
                else if (code === "KeyX") stopReel(1);
                else if (code === "KeyC") stopReel(2);
                else if (code === "KeyA") { ctx.auto = !ctx.auto; se("click"); }
                break;
            case "settle":
                if (code === "KeyA") { ctx.auto = !ctx.auto; se("click"); }
                break;
            default: break;
        }
    }

    const onKey = (e) => {
        e.stopPropagation(); // WFS 全体のショートカットへ渡さない
        if (GAME_KEYS.has(e.code)) e.preventDefault();
        if (e.type !== "keydown") return;
        audio.unlock();
        if (e.repeat) return;
        handleKey(e.code);
    };
    container.addEventListener("keydown", onKey);
    container.addEventListener("keyup", onKey);

    const inBtn = (b, x, y) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
    const onPointer = (e) => {
        focusRoot();
        audio.unlock();
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width * W;
        const y = (e.clientY - rect.top) / rect.height * H;
        if (ctx.userPause) { togglePause(); return; }
        if (ctx.mode === "title" || ctx.mode === "over") { handleKey("Space"); return; }
        if (inBtn(BUTTONS.bet, x, y)) { changeBet(ctx.bet >= Math.min(MAX_BET, ctx.credits) ? -(ctx.bet - 1) : 1); return; }
        if (inBtn(LEVER, x, y)) { lever(); return; }
        for (let i = 0; i < 3; i++) if (Math.hypot(x - stopCx(i), y - STOP_Y) <= STOP_R + 6) { stopReel(i); return; }
        // リールをクリックしたらそのリールを止める
        for (let i = 0; i < 3; i++) {
            const rx = REEL_X + i * (REEL_W + REEL_GAP);
            if (x >= rx && x < rx + REEL_W && y >= REEL_Y && y < REEL_Y + CELL * ROWS) { if (ctx.mode === "spin") stopReel(i); else lever(); return; }
        }
    };
    root.addEventListener("pointerdown", onPointer);

    // ---------------- loop ----------------

    let raf = 0;
    let lastTs = 0;
    let clock = 0;
    const loop = (ts) => {
        raf = requestAnimationFrame(loop);
        const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
        lastTs = ts;
        if (!paused()) {
            clock += dt;
            update(dt);
        }
        render(clock);
    };
    raf = requestAnimationFrame(loop);

    function restart() {
        Object.assign(ctx, { mode: "title", finished: false, userPause: false, externalPause: false, auto: false });
        for (const r of reelState) Object.assign(r, { state: "stopped", pos: Math.round(r.pos) });
        audio.setPaused(false);
        spinLoop(false);
        audio.playMusic("title");
        focusRoot();
    }

    setTimeout(focusRoot, 0);
    audio.playMusic("title"); // ブラウザの自動再生の制限で、最初のキー入力かクリックまでは鳴らないことがある

    return {
        unmount() {
            cancelAnimationFrame(raf);
            ro.disconnect();
            audio.close();
            container.removeEventListener("keydown", onKey);
            container.removeEventListener("keyup", onKey);
            root.removeEventListener("pointerdown", onPointer);
            container.innerHTML = "";
        },
        pause() {
            ctx.externalPause = true;
            audio.setPaused(true);
        },
        resume() {
            ctx.externalPause = false;
            audio.setPaused(paused());
            focusRoot();
        },
        restart,
        focus: focusRoot,
        /** 動作確認用: 次のスピンの結果を決める("seven" など絵柄の id、または "lose") */
        debugForce(id) { ctx.forced = id; return id; },
        /** 動作確認用: キー操作を送る(KeyboardEvent.code) */
        debugKey(code) { handleKey(code); return ctx.mode; },
        /** 動作確認用: 1回分を最後まで回す(レバー→3つ止める→払い出し完了) */
        debugSpin(id) {
            if (ctx.mode === "title") startRun();
            if (ctx.mode !== "idle") return null;
            if (id) ctx.forced = id;
            lever();
            ctx.spinT = MIN_SPIN;
            for (let i = 0; i < 3; i++) stopReel(i);
            for (let k = 0; k < 600 && ctx.mode !== "idle" && ctx.mode !== "over"; k++) update(0.05);
            return { mode: ctx.mode, credits: ctx.credits, win: ctx.win, wins: ctx.wins, collected: { ...ctx.collected } };
        },
        /** 動作確認用: BET ごとの1コインあたりの期待払い出し(stages.json の配当と確率から) */
        debugRtp() {
            const out = {};
            for (const bet of [1, 2, 3]) {
                const lines = BET_LINES[bet].length;
                let ev = 0, hit = 0;
                for (const s of symbols) { const p = s.chance * chanceMul * lines / LINES.length; ev += p * s.pay; hit += p; }
                out[bet] = { rtp: +(ev / bet).toFixed(3), hitRate: +hit.toFixed(3), buckets: Object.fromEntries(Object.entries(buckets[bet]).map(([k, v]) => [k, v.length])) };
            }
            return out;
        },
        debugState() {
            return { mode: ctx.mode, credits: ctx.credits, bet: ctx.bet, win: ctx.win, winCount: ctx.winCount, collected: { ...ctx.collected }, auto: ctx.auto, paused: paused(), reels: reelState.map((r) => ({ pos: r.pos, state: r.state })) };
        },
    };
}
