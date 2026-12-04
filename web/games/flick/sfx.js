/**
 * FLICK HEART の効果音(その場で合成)。ここに無い名前は audio.sfx() の共通音に回す。
 */
const noiseBurst = (d, sr, at, dur, vol, lp = 0.5, curve = 1) => {
    const s = Math.floor(sr * at), n = Math.floor(sr * dur);
    let y = 0;
    for (let i = 0; i < n && s + i < d.length; i++) {
        y += ((Math.random() * 2 - 1) - y) * lp;
        d[s + i] += y * vol * Math.pow(1 - i / n, curve);
    }
};
const osc = (d, sr, at, dur, f0, f1, vol, { decay = 4, type = "sine" } = {}) => {
    const s = Math.floor(sr * at), n = Math.floor(sr * dur);
    let ph = 0;
    for (let i = 0; i < n && s + i < d.length; i++) {
        const t = i / n;
        ph += (f0 * Math.pow(f1 / f0, t)) / sr;
        const p = ph % 1;
        const w = type === "square" ? (p < 0.5 ? 1 : -1) : type === "tri" ? 1 - 4 * Math.abs(p - 0.5) : Math.sin(2 * Math.PI * ph);
        d[s + i] += w * vol * Math.exp(-t * decay);
    }
};
const buf = (sr, sec) => new Float32Array(Math.floor(sr * sec));

const DEFS = {
    // ノック式ボールペンを構える: カチッ
    knock: (sr) => { const d = buf(sr, 0.06); noiseBurst(d, sr, 0, 0.012, 0.5, 0.95); osc(d, sr, 0, 0.04, 3200, 2600, 0.12, { decay: 9 }); noiseBurst(d, sr, 0.025, 0.01, 0.35, 0.95); return d; },
    // 弾く: ペチッ(プラスチックがゴムを叩く)
    flick: (sr) => { const d = buf(sr, 0.14); noiseBurst(d, sr, 0, 0.03, 0.7, 0.8, 2); osc(d, sr, 0, 0.1, 900, 380, 0.3, { decay: 7 }); return d; },
    // 車どうしが当たる: ポコッ(ゴムの鈍い音)
    hit: (sr) => { const d = buf(sr, 0.16); osc(d, sr, 0, 0.14, 520, 260, 0.45, { decay: 8 }); noiseBurst(d, sr, 0, 0.02, 0.3, 0.6); return d; },
    // 障害物に当たる: コツッ
    wall: (sr) => { const d = buf(sr, 0.1); osc(d, sr, 0, 0.08, 1300, 900, 0.22, { decay: 10, type: "tri" }); noiseBurst(d, sr, 0, 0.015, 0.25, 0.9); return d; },
    // 机から落ちる: ヒュー
    fall: (sr) => { const d = buf(sr, 0.7); osc(d, sr, 0, 0.65, 1400, 380, 0.12, { decay: 1.2, type: "tri" }); return d; },
    // 床に落ちる: コトン
    land: (sr) => { const d = buf(sr, 0.25); osc(d, sr, 0, 0.2, 260, 140, 0.4, { decay: 7 }); noiseBurst(d, sr, 0, 0.04, 0.3, 0.4); osc(d, sr, 0.1, 0.1, 300, 200, 0.15, { decay: 9 }); return d; },
    // ハート: キラリン
    heart: (sr) => { const d = buf(sr, 0.7); [1319, 1568, 2093, 2637].forEach((f, i) => osc(d, sr, i * 0.07, 0.4, f, f, 0.1, { type: "tri", decay: 4 })); return d; },
    // 決定・カーソル
    cursor: (sr) => { const d = buf(sr, 0.05); osc(d, sr, 0, 0.04, 1500, 1500, 0.1, { type: "square", decay: 3 }); return d; },
    // 改造: カチャカチャ
    tune: (sr) => { const d = buf(sr, 0.5); [0, 0.12, 0.24].forEach((t) => { noiseBurst(d, sr, t, 0.03, 0.4, 0.9); osc(d, sr, t, 0.06, 2400, 1800, 0.1, { decay: 6 }); }); [784, 1047].forEach((f, i) => osc(d, sr, 0.34 + i * 0.07, 0.15, f, f, 0.1, { type: "square", decay: 5 })); return d; },
};

export function makeSfx(audio) {
    return (name, opts) => {
        const def = DEFS[name];
        if (!def) { audio.sfx(name); return; }
        if (!audio.hasSample(name)) audio.addSynthSample(name, def);
        audio.playSample(name, opts);
    };
}
