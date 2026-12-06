/**
 * VECTOR HORIZON - 3D neon wireframe shooter (WFS Game API v1)
 *
 * Port of "Vector Horizon - 3D Neon Wireframe Shooter" (React + three.js)
 * to the game pack: same engine, stages and procedural audio, rebuilt as
 * vanilla ES modules with the pack's host API and DOM HUD.
 *
 *   export async function mount(container, host) -> { unmount, pause, resume, restart, focus, debug... }
 *
 * host (WFS host):
 *   host.apiVersion  ... 1
 *   host.lang        ... "en" | "ja" | "zh"
 *   host.settings    ... { difficulty: "easy"|"normal"|"hard", sound: bool, bgm: bool }
 *   host.runStart()      ... (optional) a new play starts from the title
 *   host.stageClear(result) ... (optional) called for each cleared stage
 *   host.finish(result)  ... (optional) called once when the game ends
 *
 * result: { gameId, kind: "stage"|"ending"|"gameover", cleared, bonus, items, itemsTotal, score, stage, stagesTotal, stageName, negative,
 *           rewards: [{ type: "prompt", text, weight, source: "style"|"character"|"scene"|"clear" }] }
 *
 * Flow (same as the other WFS games): title -> story (VEGA briefs the heroine Mio) -> sector -> clear (Mio's line) -> result.
 * Each sector has 5 hearts; collect all of them for a private photo instead of the victory shot.
 * On game over: continue from the sector, or give up (only giving up returns the defeat scene).
 */
// Keep these ?v= in step with ASSET_VER and game.json "version" (WFS only versions the entry file).
import { NeonShooterEngine } from "./engine.js?v=0.3.0";
import { STAGES } from "./stages.js?v=0.3.0";
import { createHud, HUD_CSS } from "./hud.js?v=0.3.0";

const GAME_ID = "vector-horizon";
const ASSET_VER = "0.3.0";
const FACES = ["icon", "smile", "shock"];
const STYLE_ID = `vh-style-${ASSET_VER}`;

const TEXT = {
    en: {
        sectorLabel: "SECTOR",
        hearts: "Hearts (collect all 5 for a private photo)",
        giveUp: "GIVE UP",
        continueFrom: (n) => `CONTINUE FROM SECTOR ${n}`,
        continueSub: "Shield lost. Fly the sector again, or give up?",
        continueNote: "Only giving up adds the defeat scene to your prompts.",
        imagePrivate: "All 5 hearts: a private photo was added to your prompts.",
        dialogNext: "▼ SPACE / CLICK",
        warnStage: (n, name) => `SECTOR ${n}: ${name}`,
        warnBoss: (name) => `WARNING: ${name}`,
        warnDestroyed: "TARGET DESTROYED",
        eyebrow: "WFS GAMES · 3D NEON WIREFRAME SHOOTER",
        highScore: "HIGH SCORE",
        stageSelect: "SECTOR SELECT",
        stageSelectHint: "(choose your starting sector)",
        start: "LAUNCH",
        progress: "SECTOR PROGRESS",
        bossEncounter: "BOSS ENCOUNTER",
        shield: "SHIELD",
        energy: "BOOST",
        mute: "Sound on/off",
        pauseTitle: "Pause",
        paused: "PAUSED",
        resume: "RESUME",
        restartStage: "RESTART SECTOR",
        backToTitle: "BACK TO TITLE",
        score: "SCORE",
        destroyed: "DESTROYED",
        accuracy: "ACCURACY",
        nextStage: "NEXT SECTOR",
        retry: "RETRY",
        playAgain: "PLAY AGAIN",
        ctrlMove: "steer",
        ctrlShot: "fire",
        ctrlLock: "lock-on",
        ctrlRoll: "barrel roll",
        ctrlPause: "pause",
        ctrlAim: "aim reticle",
        dockHide: "CONTROLS ▲",
        dockShow: "CONTROLS ▼",
        roll: "ROLL READY",
        rollCharge: "ROLL",
        stageComplete: (n) => `SECTOR ${n} CLEARED`,
        signalLost: "SIGNAL LOST",
        allLiberated: "ALL SECTORS LIBERATED",
        stageClear: "SECTOR CLEAR",
        victory: "HORIZON REACHED",
        gameOver: "GAME OVER",
        clearSub: "The wireframe core collapses. Your interceptor holds together.",
        victorySub: "Six sectors of the neon grid are free. The horizon is yours.",
        gameOverSub: "The interceptor is lost to the dark between the grids.",
        imageStage: "Sector clear image added to your prompts.",
        imageEnding: "Ending image added to your prompts.",
        imageGameOver: "Defeat scene added to your prompts.",
    },
    ja: {
        sectorLabel: "SECTOR",
        hearts: "ハート(5つ全部でプライベート写真)",
        giveUp: "あきらめる",
        continueFrom: (n) => `セクター ${n} からやり直す`,
        continueSub: "シールドが尽きた。このセクターをもう一度飛ぶ?",
        continueNote: "敗北シーンの画像は、あきらめたときだけ生成されます。",
        imagePrivate: "ハートを5つ集めた: プライベート写真をプロンプトに追加しました。",
        dialogNext: "▼ SPACE / クリック",
        warnStage: (n, name) => `セクター ${n}: ${name}`,
        warnBoss: (name) => `警告: ${name}`,
        warnDestroyed: "目標撃破",
        eyebrow: "WFS GAMES · 3D ネオン・ワイヤーフレーム・シューター",
        highScore: "ハイスコア",
        stageSelect: "セクター選択",
        stageSelectHint: "（開始するセクターを選択）",
        start: "発進",
        progress: "セクター進行",
        bossEncounter: "ボス交戦",
        shield: "シールド",
        energy: "ブースト",
        mute: "サウンド ON/OFF",
        pauseTitle: "一時停止",
        paused: "一時停止",
        resume: "再開",
        restartStage: "セクターをやり直す",
        backToTitle: "タイトルへ戻る",
        score: "スコア",
        destroyed: "撃墜数",
        accuracy: "命中率",
        nextStage: "次のセクター",
        retry: "リトライ",
        playAgain: "もう一度",
        ctrlMove: "移動",
        ctrlShot: "射撃",
        ctrlLock: "ロックオン",
        ctrlRoll: "バレルロール",
        ctrlPause: "一時停止",
        ctrlAim: "照準",
        dockHide: "操作説明 ▲",
        dockShow: "操作説明 ▼",
        roll: "ロール可能",
        rollCharge: "ロール",
        stageComplete: (n) => `セクター ${n} クリア`,
        signalLost: "シグナル・ロスト",
        allLiberated: "全セクター解放",
        stageClear: "セクタークリア",
        victory: "地平線に到達",
        gameOver: "ゲームオーバー",
        clearSub: "ワイヤーフレームの核が崩れ落ちる。機体はまだ飛べる。",
        victorySub: "六つのセクターが解放された。地平線はあなたのものだ。",
        gameOverSub: "機体はグリッドの闇に消えた。",
        imageStage: "セクタークリア画像をプロンプトに追加しました。",
        imageEnding: "エンディング画像をプロンプトに追加しました。",
        imageGameOver: "敗北シーンをプロンプトに追加しました。",
    },
    zh: {
        sectorLabel: "SECTOR",
        hearts: "爱心(集齐5颗获得私人照片)",
        giveUp: "放弃",
        continueFrom: (n) => `从星区 ${n} 重来`,
        continueSub: "护盾耗尽。要重新挑战这个星区吗?",
        continueNote: "只有放弃时才会生成败北场景。",
        imagePrivate: "集齐5颗爱心: 已将私人照片加入提示词。",
        dialogNext: "▼ SPACE / 点击",
        warnStage: (n, name) => `星区 ${n}: ${name}`,
        warnBoss: (name) => `警告: ${name}`,
        warnDestroyed: "目标击破",
        eyebrow: "WFS GAMES · 3D 霓虹线框射击",
        highScore: "最高分",
        stageSelect: "选择星区",
        stageSelectHint: "（选择起始星区）",
        start: "出击",
        progress: "星区进度",
        bossEncounter: "首领战",
        shield: "护盾",
        energy: "加速",
        mute: "声音开关",
        pauseTitle: "暂停",
        paused: "已暂停",
        resume: "继续",
        restartStage: "重试本星区",
        backToTitle: "返回标题",
        score: "得分",
        destroyed: "击坠数",
        accuracy: "命中率",
        nextStage: "下一星区",
        retry: "重试",
        playAgain: "再玩一次",
        ctrlMove: "移动",
        ctrlShot: "射击",
        ctrlLock: "锁定",
        ctrlRoll: "翻滚",
        ctrlPause: "暂停",
        ctrlAim: "瞄准",
        dockHide: "操作说明 ▲",
        dockShow: "操作说明 ▼",
        roll: "翻滚就绪",
        rollCharge: "翻滚",
        stageComplete: (n) => `星区 ${n} 完成`,
        signalLost: "信号丢失",
        allLiberated: "全部星区解放",
        stageClear: "星区完成",
        victory: "抵达地平线",
        gameOver: "游戏结束",
        clearSub: "线框核心崩塌，你的战机仍然完整。",
        victorySub: "六个星区已经解放，地平线属于你。",
        gameOverSub: "战机消失在网格之间的黑暗里。",
        imageStage: "已将星区完成图片加入提示词。",
        imageEnding: "已将结局图片加入提示词。",
        imageGameOver: "已将失败场景加入提示词。",
    },
};

async function loadData() {
    const res = await fetch(new URL(`./stages.json?v=${ASSET_VER}`, import.meta.url), { cache: "no-cache" });
    if (!res.ok) throw new Error(`stages.json: HTTP ${res.status}`);
    return res.json();
}

/** ComfyUI-drawn faces of the heroine (faces/heroine_<face>.webp). Missing files just hide the portrait. */
async function loadFaces() {
    const out = {};
    await Promise.all(FACES.map((ex) => new Promise((resolve) => {
        const url = new URL(`./faces/heroine_${ex}.webp?v=${ASSET_VER}`, import.meta.url).href;
        const img = new Image();
        img.onload = () => { out[ex] = url; resolve(); };
        img.onerror = () => resolve();
        img.src = url;
    })));
    return out;
}

function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    // a newer pack version is mounted without reloading the page: drop the old CSS
    document.querySelectorAll('style[id^="vh-style"]').forEach((n) => n.remove());
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = HUD_CSS;
    document.head.appendChild(style);
}

export async function mount(container, host = {}) {
    const lang = TEXT[host.lang] ? host.lang : "en";
    const tr = (key, ...args) => {
        const v = TEXT[lang][key] ?? TEXT.en[key] ?? key;
        return typeof v === "function" ? v(...args) : v;
    };
    const loc = (obj) => (obj && (obj[lang] || obj.en)) || "";

    const settings = { difficulty: "normal", sound: true, bgm: true, ...(host.settings || {}) };
    const data = await loadData();
    const stages = data.stages;
    const P = data.prompts || {};
    const faces = await loadFaces();
    const stageMeta = stages.map((s, i) => ({
        ...STAGES[i],
        id: s.id,
        number: s.number,
        name: loc(s.name),
        subtitle: loc(s.subtitle),
    }));
    const lines = (list) => (list || []).map((l) => ({ speaker: l.speaker, face: l.face, text: loc(l.text) }));
    const speakerName = (who) => (who === "heroine" ? loc(data.heroine?.name) : who === "ai" ? loc(data.ai?.name) : "");
    const cardName = (i) => `SECTOR ${stages[i].number}  ${loc(stages[i].name)}`;

    ensureStyle();
    container.innerHTML = "";
    const root = document.createElement("div");
    root.className = "vh-root";
    root.tabIndex = 0;
    container.appendChild(root);

    const scan = document.createElement("div");
    scan.className = "vh-scan";
    root.appendChild(scan);
    const vignette = document.createElement("div");
    vignette.className = "vh-vignette";
    root.appendChild(vignette);

    const stageHost = document.createElement("div");
    stageHost.className = "vh-canvas";
    stageHost.tabIndex = 0;
    root.appendChild(stageHost);

    const text = {
        ...TEXT[lang],
        stageNames: stageMeta.map((s) => s.name),
        stageSubtitles: stageMeta.map((s) => s.subtitle),
    };

    let alive = true;
    let finished = false;
    let muted = settings.sound === false;
    let engine = null;
    let hud = null;
    let started = false;
    const cleared = new Set();

    const buildRewards = (scene, place, character) => {
        const out = [];
        const add = (value, source) => { if (value) out.push({ type: "prompt", text: value, weight: 1, source }); };
        add(P.style, "style");
        add(character, "character");
        add(scene, "scene");
        add(place, "clear");
        return out;
    };

    const result = (kind, stageIndex, ev = {}) => {
        const def = stages[stageIndex] || stages[0];
        const base = {
            gameId: GAME_ID, kind, cleared: kind !== "gameover", bonus: false,
            score: engine ? engine.debugState().score : 0,
            stage: stageIndex + 1, stagesTotal: stages.length, stageName: cardName(stageIndex),
        };
        if (kind === "stage") {
            const bonus = (ev.hearts || 0) >= 5 && !!def.private_prompt;
            const worn = (ev.shield ?? 100) <= (engine?.maxShield || 100) * 0.3 ? P.worn : P.victory;
            return {
                ...base, bonus, items: ev.hearts || 0, itemsTotal: 5,
                negative: [P.negative, bonus ? P.private_negative : ""].filter(Boolean).join(", "),
                rewards: bonus ? buildRewards(def.private_prompt, "", P.character_private) : buildRewards(worn, def.boss_bg || def.bg, P.character),
            };
        }
        if (kind === "ending") {
            return { ...base, stage: stages.length, stageName: "ALL CLEAR", negative: P.negative || "", rewards: buildRewards(P.ending, "", P.character) };
        }
        return {
            ...base,
            negative: [P.negative, P.gameover_negative].filter(Boolean).join(", "),
            rewards: buildRewards(P.gameover, def.bg, P.character),
        };
    };

    const finish = (kind, stageIndex) => {
        if (finished) return;
        finished = true;
        try {
            host.finish?.(result(kind, stageIndex));
        } catch (e) {
            console.error(`[${GAME_ID}] host.finish failed`, e);
        }
    };

    const focusRoot = () => {
        try {
            stageHost.focus({ preventScroll: true });
        } catch {
            /* ignore */
        }
    };

    /** Story before a sector, then the sector itself. */
    const playStage = (stageIndex, withIntro = false) => {
        engine.enterStory(stageIndex);
        const def = stages[stageIndex];
        const talk = [...(withIntro ? lines(data.intro) : []), ...lines(def.story)];
        hud.showDialogue(talk, () => { if (alive) engine.startGame(stageIndex); });
        focusRoot();
    };

    const handleEvent = (event) => {
        if (!alive) return;
        if (event.type === "stage_clear") {
            const res = result("stage", event.stageIndex, event);
            hud.setFlow({ over: null, bonus: res.bonus });
            if (!cleared.has(event.stageIndex)) {
                cleared.add(event.stageIndex);
                try {
                    host.stageClear?.(res);
                } catch (e) {
                    console.error(`[${GAME_ID}] host.stageClear failed`, e);
                }
            }
            hud.showDialogue(lines(stages[event.stageIndex].clear));
        } else if (event.type === "victory") {
            const res = result("stage", event.stageIndex, event);
            hud.setFlow({ over: null, bonus: res.bonus });
            if (!cleared.has(event.stageIndex)) {
                cleared.add(event.stageIndex);
                try {
                    host.stageClear?.(res);
                } catch (e) {
                    console.error(`[${GAME_ID}] host.stageClear failed`, e);
                }
            }
            finish("ending", stages.length - 1);
            hud.showDialogue([...lines(stages[event.stageIndex].clear), ...lines(data.ending)]);
        } else if (event.type === "game_over") {
            hud.setFlow({ over: "choice", bonus: false });
        }
    };

    const giveUp = () => {
        if (!started) return;
        engine.giveUp();
        finish("gameover", engine.stageIndex);
        hud.setFlow({ over: "final" });
        focusRoot();
    };

    const toTitle = () => {
        hud.cancelDialogue();
        hud.setFlow({ over: null, bonus: false });
        engine.returnToTitle();
        engine.previewStageOnTitle(hud.getSelectedStage());
        focusRoot();
    };

    engine = new NeonShooterEngine(
        stageHost,
        (snapshot) => {
            if (!alive || !hud) return;
            hud.update(snapshot);
        },
        {
            difficulty: settings.difficulty,
            sound: settings.sound !== false,
            bgm: settings.bgm !== false,
            onEvent: handleEvent,
            onMenu: (action) => hud?.menu(action),
            say: (kind, i) => kind === "boss" ? tr("warnBoss", STAGES[i].bossName)
                : kind === "destroyed" ? tr("warnDestroyed")
                : tr("warnStage", stages[i].number, loc(stages[i].name)),
        }
    );

    const startRun = (stageIndex) => {
        if (!alive) return;
        started = true;
        finished = false;
        cleared.clear();
        hud.setFlow({ over: null, bonus: false });
        try {
            host.runStart?.();
        } catch (e) {
            console.error(`[${GAME_ID}] host.runStart failed`, e);
        }
        playStage(stageIndex, stageIndex === 0);
    };

    hud = createHud(root, {
        text,
        stages: stageMeta,
        speakerName,
        faceUrl: (ex) => faces[ex] || null,
        callbacks: {
            onSelectStage: (index) => engine.previewStageOnTitle(index),
            onStart: (index) => startRun(index),
            onNext: () => {
                hud.setFlow({ over: null, bonus: false });
                const next = engine.stageIndex + 1;
                if (next < stages.length) playStage(next);
            },
            onContinue: () => {
                hud.setFlow({ over: null, bonus: false });
                focusRoot();
                engine.continueStage();
            },
            onGiveUp: giveUp,
            onRetry: toTitle,
            onResume: () => {
                focusRoot();
                engine.togglePause();
            },
            onRestartStage: () => {
                focusRoot();
                engine.restartStage();
            },
            onTitle: toTitle,
            onToggleMute: () => {
                muted = !muted;
                engine.setMuted(muted);
                hud.setMuted(muted);
                focusRoot();
            },
            onTogglePause: () => {
                focusRoot();
                engine.togglePause();
            },
            onRoll: () => {
                engine.triggerBarrelRoll();
                focusRoot();
            },
        },
    });
    hud.setMuted(muted);
    engine.previewStageOnTitle(0);
    focusRoot();

    // WFS normally pauses us; keep working when embedded in a plain page too.
    const onVisibility = () => {
        if (document.hidden) engine.pause();
        else engine.resume();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return {
        unmount() {
            alive = false;
            document.removeEventListener("visibilitychange", onVisibility);
            try {
                hud?.destroy();
            } catch {
                /* ignore */
            }
            try {
                engine?.dispose();
            } catch {
                /* ignore */
            }
            container.innerHTML = "";
        },
        pause() {
            engine?.pause();
        },
        resume() {
            engine?.resume();
            focusRoot();
        },
        /** WFS "Restart": back to the title screen (same as the other games). */
        restart() {
            finished = false;
            started = false;
            toTitle();
        },
        focus: focusRoot,
        // ---- testing hooks ----
        debugState() {
            return engine ? { ...engine.debugState(), talking: hud.isTalking() } : { phase: "unmounted" };
        },
        debugStart(stage = 1) {
            startRun(Math.max(0, Math.min(stages.length - 1, (stage | 0) - 1)));
            return true;
        },
        debugSkipTalk() {
            let n = 0;
            while (hud.isTalking() && n++ < 50) hud.menu("ok");
            return true;
        },
        debugMenu(action) {
            return hud.menu(action);
        },
        debugSkipToBoss() {
            return engine ? engine.debugSkipToBoss() : false;
        },
        debugEnemies() {
            return engine ? engine.debugEnemies() : [];
        },
        debugSpawnGround(type = "tank", x = 0, z = -45) {
            return engine ? engine.debugSpawnGround(type, x, z) : false;
        },
        debugClear(hearts = null) {
            if (engine && hearts !== null) engine.heartsCollected = hearts;
            return engine ? engine.debugStageClear() : false;
        },
        debugHeart() {
            return engine ? engine.debugHeart() : false;
        },
        debugGameOver() {
            return engine ? engine.debugGameOver() : false;
        },
        debugResult(kind = "stage", stageIndex = 0, hearts = 0) {
            return result(kind, stageIndex, { hearts, shield: 100 });
        },
    };
}
