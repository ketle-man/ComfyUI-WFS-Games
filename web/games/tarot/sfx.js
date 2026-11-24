/**
 * TAROT HEART の効果音(その場で合成)。common/audio.js の addSynthSample / playSample を使う。
 * ここに無い名前は audio.sfx() の共通音に回す。
 */

const rnd = (() => { let s = 12345; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296) * 2 - 1; })();

function make(sec, sr, fn) {
    const n = Math.floor(sr * sec);
    const d = new Float32Array(n);
    let lp = 0, ph = 0;
    for (let i = 0; i < n; i++) {
        const t = i / n;
        const r = fn(t, i / sr, { lp: (x, k) => (lp += (x - lp) * k), ph: (f) => (ph += f / sr) });
        d[i] = Math.max(-1, Math.min(1, r));
    }
    return d;
}
const env = (t, a = 0.02, p = 1) => Math.min(1, t / a) * Math.pow(1 - t, p);
const sq = (ph) => (ph % 1 < 0.5 ? 1 : -1);

const DEFS = {
    // パンチが当たった: 低いドスッ + ノイズ
    hit: (sr) => make(0.14, sr, (t, s, o) => (o.lp(rnd(), 0.25) * 0.9 + Math.sin(o.ph(160 - 90 * t) * Math.PI * 2) * 0.6) * env(t, 0.01, 2)),
    // 重い一撃: 長めで低い
    heavy: (sr) => make(0.32, sr, (t, s, o) => (o.lp(rnd(), 0.18) * 0.9 + Math.sin(o.ph(120 - 80 * t) * Math.PI * 2) * 0.8) * env(t, 0.005, 2.2)),
    // ガード: 硬いカン
    block: (sr) => make(0.12, sr, (t, s, o) => (Math.sin(o.ph(1300) * Math.PI * 2) * 0.35 + rnd() * 0.25 * (1 - t)) * env(t, 0.003, 3)),
    // 空振り: シュッ
    whoosh: (sr) => make(0.16, sr, (t, s, o) => o.lp(rnd(), 0.08 + 0.3 * Math.sin(t * Math.PI)) * 0.7 * Math.sin(t * Math.PI)),
    jump: (sr) => make(0.1, sr, (t) => rnd() * 0.15 * (1 - t)),
    land: (sr) => make(0.1, sr, (t, s, o) => o.lp(rnd(), 0.12) * 0.6 * env(t, 0.005, 2)),
    // 倒れる: ドサッ
    fall: (sr) => make(0.3, sr, (t, s, o) => (o.lp(rnd(), 0.1) * 0.9 + Math.sin(o.ph(70) * Math.PI * 2) * 0.5) * env(t, 0.005, 1.6)),
    // 炎: ゴォッ
    fire: (sr) => make(0.45, sr, (t, s, o) => o.lp(rnd(), 0.2) * 0.7 * env(t, 0.06, 1)),
    // 水: ぶくぶく
    water: (sr) => make(0.4, sr, (t, s, o) => Math.sin(o.ph(300 + 200 * Math.sin(t * 40)) * Math.PI * 2) * 0.3 * env(t, 0.03, 1)),
    // 風: ヒュウ
    wind: (sr) => make(0.5, sr, (t, s, o) => o.lp(rnd(), 0.03 + 0.05 * Math.sin(t * Math.PI)) * 1.6 * Math.sin(t * Math.PI)),
    // 雷: バリバリ
    thunder: (sr) => make(0.9, sr, (t, s, o) => (rnd() * (Math.sin(t * 90) > 0 ? 0.9 : 0.4) * Math.pow(1 - t, 1.5) + o.lp(rnd(), 0.05) * 0.8 * (1 - t))),
    // 咆哮: ガオー(のこぎり波+揺れ)
    roar: (sr) => make(0.7, sr, (t, s, o) => (((o.ph(110 + 40 * Math.sin(t * 30) - 40 * t) % 1) * 2 - 1) * 0.5 + rnd() * 0.25) * env(t, 0.05, 1)),
    // 犬: ワン
    bark: (sr) => make(0.16, sr, (t, s, o) => (((o.ph(520 - 300 * t) % 1) * 2 - 1) * 0.4 + rnd() * 0.15) * env(t, 0.01, 1.5)),
    // 斬撃: シャキン
    slash: (sr) => make(0.22, sr, (t, s, o) => (o.lp(rnd(), 0.5) * 0.5 * (1 - t) + Math.sin(o.ph(2600 - 1200 * t) * Math.PI * 2) * 0.2) * env(t, 0.005, 1.5)),
    // 魔法: キラーン
    chime: (sr) => make(0.5, sr, (t, s, o) => (Math.sin(o.ph(1568) * Math.PI * 2) * 0.25 + Math.sin(s * 2093 * Math.PI * 2) * 0.12) * env(t, 0.005, 2)),
    // 投げ: ブン + ドン
    toss: (sr) => make(0.3, sr, (t, s, o) => (t < 0.5 ? o.lp(rnd(), 0.15) * 0.5 * Math.sin(t * 2 * Math.PI) : (o.lp(rnd(), 0.15) * 0.9 + Math.sin(o.ph(80) * Math.PI * 2) * 0.6) * (1 - t) * 2)),
    // 血しぶき: ぴしゃっ
    splat: (sr) => make(0.2, sr, (t, s, o) => o.lp(rnd(), 0.6) * 0.5 * env(t, 0.004, 3)),
    // 崩れる: ガラガラ
    crumble: (sr) => make(1.0, sr, (t) => rnd() * (Math.sin(t * 160 + Math.sin(t * 37) * 4) > 0.3 ? 0.6 : 0.15) * (1 - t)),
    // 呪い: ゴーン
    toll: (sr) => make(1.4, sr, (t, s, o) => (Math.sin(o.ph(110) * Math.PI * 2) * 0.4 + Math.sin(s * 277 * Math.PI * 2) * 0.15 + Math.sin(s * 440 * Math.PI * 2) * 0.06) * env(t, 0.004, 1.4)),
    // カードを封じる: きらきら上がる
    seal: (sr) => make(0.8, sr, (t, s, o) => sq(o.ph(600 + 1400 * t)) * 0.12 * (1 - t) * (Math.sin(t * 120) > 0 ? 1 : 0.5)),
    // メニュー
    cursor: (sr) => make(0.05, sr, (t, s, o) => sq(o.ph(1200)) * 0.12 * (1 - t)),
    decide: (sr) => make(0.25, sr, (t, s, o) => sq(o.ph(t < 0.4 ? 880 : 1320)) * 0.13 * (1 - t)),
};

export function makeSfx(audio) {
    return (name, opts) => {
        const def = DEFS[name];
        if (!def) { audio.sfx(name); return; }
        if (!audio.hasSample(name)) audio.addSynthSample(name, def);
        audio.playSample(name, opts);
    };
}
