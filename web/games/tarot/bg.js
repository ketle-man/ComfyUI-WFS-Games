/**
 * TAROT HEART の背景(各キャラのカードの絵にちなんだ闘技場)— 高解像度・多層
 *
 * makeStage(id) -> { draw(ctx, t, cam) }   試合用の高解像度の層(メモリが大きいので最近使った数ステージだけ残す)
 * stageThumb(id) -> canvas                 カード・メニュー用の小さな静止画(W*THUMB x H*THUMB)
 *   draw:   層を奥行きに合わせてずらして描き、動く部分(雲・炎・雨・稲光…)も描く。cam: -1〜1(ふたりの中点の位置)
 * 座標はゲームの座標(384x216)。層の canvas は S 倍の解像度で、左右に MARGIN ずつ余白を持つ。
 */
import { seededRandom } from "../../common/retro.js";

export const W = 384;
export const H = 216;
export const FLOOR = 196;
export const SCALE = 6;     // 画面の解像度倍率(ゲーム座標 384x216 → 2304x1296)
const S = SCALE;
const THUMB = 2;            // カード用の静止画の倍率
const MARGIN = 26;
const LW = W + MARGIN * 2;

function layerCanvas(k = S) {
    const c = document.createElement("canvas");
    c.width = LW * k; c.height = H * k;
    const g = c.getContext("2d");
    g.setTransform(k, 0, 0, k, MARGIN * k, 0); // 層の座標も x=0 が画面の左端
    return [c, g];
}

// ---------------- 描画の道具 ----------------
function vgrad(g, y0, y1, stops, x0 = -MARGIN, x1 = W + MARGIN) {
    const gr = g.createLinearGradient(0, y0, 0, y1);
    stops.forEach(([k, c]) => gr.addColorStop(k, c));
    g.fillStyle = gr;
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
}
function glow(g, x, y, r, color, alpha = 1) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, color);
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.save();
    g.globalAlpha = alpha;
    g.globalCompositeOperation = "lighter";
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.restore();
}
// 山並み(なめらか)。top: 山頂側の色、bottom: ふもと側の色
function ridge(g, rnd, baseY, amp, step, top, bottom, { snow = null, sharp = false } = {}) {
    const pts = [];
    let h = baseY;
    for (let x = -MARGIN - step; x <= W + MARGIN + step; x += step) {
        h = baseY - rnd() * amp;
        pts.push([x, h]);
    }
    const gr = g.createLinearGradient(0, baseY - amp, 0, FLOOR);
    gr.addColorStop(0, top); gr.addColorStop(1, bottom);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(pts[0][0], FLOOR + 10);
    pts.forEach((p, i) => {
        if (sharp || i === 0) g.lineTo(p[0], p[1]);
        else { const q = pts[i - 1]; g.quadraticCurveTo(q[0] + step / 2, Math.min(q[1], p[1]) - amp * 0.2, p[0], p[1]); }
    });
    g.lineTo(pts[pts.length - 1][0], FLOOR + 10);
    g.closePath(); g.fill();
    // 版画のような斜線(ふもとほど濃く)とインクの稜線
    g.save();
    g.clip();
    const hg = g.createLinearGradient(0, baseY - amp, 0, FLOOR);
    hg.addColorStop(0, "rgba(30,15,10,0)"); hg.addColorStop(1, "rgba(30,15,10,0.22)");
    g.strokeStyle = hg; g.lineWidth = 0.3;
    g.beginPath();
    for (let x = -MARGIN - 60; x < W + MARGIN; x += 2.2) { g.moveTo(x, FLOOR + 10); g.lineTo(x + 60, baseY - amp - 10); }
    g.stroke();
    g.restore();
    g.strokeStyle = "rgba(40,20,12,0.55)"; g.lineWidth = 0.55; g.lineJoin = "round";
    g.beginPath();
    pts.forEach((p, i) => {
        if (sharp || i === 0) (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
        else { const q = pts[i - 1]; g.quadraticCurveTo(q[0] + step / 2, Math.min(q[1], p[1]) - amp * 0.2, p[0], p[1]); }
    });
    g.stroke();
    if (snow) {
        g.fillStyle = snow;
        pts.forEach((p, i) => {
            if (i === 0 || p[1] > baseY - amp * 0.55) return;
            g.beginPath(); g.moveTo(p[0] - step * 0.32, p[1] + 6); g.lineTo(p[0], p[1] - 0.5); g.lineTo(p[0] + step * 0.3, p[1] + 5);
            g.lineTo(p[0] + step * 0.12, p[1] + 3.5); g.lineTo(p[0] - 0.5, p[1] + 5.5); g.lineTo(p[0] - step * 0.15, p[1] + 3.5); g.fill();
        });
    }
    return pts;
}
function cloud(g, x, y, s, col, shadow) {
    const parts = [[0, 0, 9], [10, -4, 11], [22, -1, 9], [31, 2, 7], [-9, 3, 6]];
    g.fillStyle = shadow;
    parts.forEach(([dx, dy, r]) => { g.beginPath(); g.arc(x + dx * s, y + dy * s + 2 * s, r * s, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = col;
    parts.forEach(([dx, dy, r]) => { g.beginPath(); g.arc(x + dx * s - 0.8 * s, y + dy * s, r * s * 0.95, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = shadow;
    g.fillRect(x - 15 * s, y + 6 * s, 54 * s, 4 * s);
}
// 円柱(陰影つき)
function column(g, x, top, bottom, w, light, dark, cap) {
    const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    gr.addColorStop(0, dark); gr.addColorStop(0.35, light); gr.addColorStop(1, dark);
    g.fillStyle = gr;
    g.fillRect(x - w / 2, top, w, bottom - top);
    g.fillStyle = "rgba(0,0,0,0.15)";
    for (let i = -1; i <= 1; i++) g.fillRect(x + i * w * 0.25 - 0.3, top, 0.6, bottom - top);
    g.fillStyle = cap;
    g.fillRect(x - w * 0.7, top - 3, w * 1.4, 3.5);
    g.fillRect(x - w * 0.7, bottom - 3, w * 1.4, 3.5);
    g.strokeStyle = "rgba(40,20,12,0.6)"; g.lineWidth = 0.5;
    g.strokeRect(x - w / 2, top, w, bottom - top);
    g.strokeRect(x - w * 0.7, top - 3, w * 1.4, 3.5);
    g.strokeRect(x - w * 0.7, bottom - 3, w * 1.4, 3.5);
}
// タロットの太陽(顔と、まっすぐ・波打つ光線が交互)
function tarotSun(g, x, y, r, face = true) {
    glow(g, x, y, r * 4.5, "rgba(255,246,200,0.5)");
    g.save();
    g.translate(x, y);
    for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        g.save(); g.rotate(a);
        g.fillStyle = i % 2 ? "#f6c040" : "#ffe27a";
        g.strokeStyle = "rgba(120,60,10,0.6)"; g.lineWidth = 0.35;
        g.beginPath();
        if (i % 2) { g.moveTo(r * 0.9, -1.4); g.lineTo(r * 1.75, 0); g.lineTo(r * 0.9, 1.4); }
        else { g.moveTo(r * 0.9, -1.2); g.quadraticCurveTo(r * 1.2, -2.6, r * 1.4, 0); g.quadraticCurveTo(r * 1.6, 2.4, r * 2.0, 0); g.quadraticCurveTo(r * 1.6, 1.0, r * 1.4, 1.6); g.lineTo(r * 0.9, 1.2); }
        g.closePath(); g.fill(); g.stroke();
        g.restore();
    }
    const sg = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
    sg.addColorStop(0, "#fff8d0"); sg.addColorStop(1, "#f6c848");
    g.fillStyle = sg; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(120,60,10,0.7)"; g.lineWidth = 0.5; g.stroke();
    if (face) {
        g.strokeStyle = "rgba(130,70,20,0.85)"; g.lineWidth = 0.55; g.lineCap = "round";
        g.beginPath(); g.arc(-r * 0.35, -r * 0.1, r * 0.16, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
        g.beginPath(); g.arc(r * 0.35, -r * 0.1, r * 0.16, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
        g.beginPath(); g.moveTo(0, -r * 0.05); g.lineTo(-r * 0.06, r * 0.22); g.lineTo(r * 0.04, r * 0.24); g.stroke();
        g.beginPath(); g.arc(0, r * 0.3, r * 0.26, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
        g.fillStyle = "rgba(240,120,80,0.3)";
        g.beginPath(); g.arc(-r * 0.5, r * 0.25, r * 0.15, 0, Math.PI * 2); g.arc(r * 0.5, r * 0.25, r * 0.15, 0, Math.PI * 2); g.fill();
    }
    g.restore();
}
function stars(g, rnd, n, maxY, x0 = -MARGIN, x1 = W + MARGIN) {
    for (let i = 0; i < n; i++) {
        const x = x0 + rnd() * (x1 - x0), y = rnd() * maxY, r = rnd() < 0.1 ? 0.8 : 0.35;
        g.fillStyle = `rgba(255,${230 + rnd() * 25},${200 + rnd() * 55},${0.4 + rnd() * 0.6})`;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
}
// 奥行きのある床(遠いほど暗く、線は消失点へ)
function floor(g, top, bottom, line, { tiles = 16, shine = null } = {}) {
    const gr = g.createLinearGradient(0, FLOOR, 0, H);
    gr.addColorStop(0, top); gr.addColorStop(1, bottom);
    g.fillStyle = gr;
    g.fillRect(-MARGIN, FLOOR, LW, H - FLOOR);
    g.strokeStyle = line; g.lineWidth = 0.4;
    for (let i = -tiles; i <= tiles * 2; i++) {
        const x = (i / tiles) * W;
        g.beginPath(); g.moveTo(W / 2 + (x - W / 2) * 0.8, FLOOR); g.lineTo(W / 2 + (x - W / 2) * 1.6, H); g.stroke();
    }
    [FLOOR + 4, FLOOR + 9.5, FLOOR + 16].forEach((y) => { g.beginPath(); g.moveTo(-MARGIN, y); g.lineTo(W + MARGIN, y); g.stroke(); });
    if (shine) {
        const sg = g.createLinearGradient(0, FLOOR, 0, FLOOR + 10);
        sg.addColorStop(0, shine); sg.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = sg; g.fillRect(-MARGIN, FLOOR, LW, 10);
    }
    g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(-MARGIN, FLOOR, LW, 0.6);
}
function tree(g, x, y, h, col) {
    g.fillStyle = col;
    g.fillRect(x - 0.8, y - h * 0.4, 1.6, h * 0.4);
    for (let i = 0; i < 3; i++) {
        g.beginPath(); g.moveTo(x - h * (0.32 - i * 0.07), y - h * (0.3 + i * 0.22)); g.lineTo(x, y - h * (0.62 + i * 0.2)); g.lineTo(x + h * (0.32 - i * 0.07), y - h * (0.3 + i * 0.22)); g.fill();
    }
}
function deadTree(g, x, y, h, col) {
    g.strokeStyle = col; g.lineCap = "round";
    const br = (x0, y0, a, len, w, d) => {
        if (d > 4 || len < 2) return;
        const x1 = x0 + Math.sin(a) * len, y1 = y0 - Math.cos(a) * len;
        g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        br(x1, y1, a - 0.5, len * 0.7, w * 0.65, d + 1);
        br(x1, y1, a + 0.45, len * 0.65, w * 0.65, d + 1);
    };
    br(x, y, 0.05, h * 0.42, 2.4, 0);
}

// ---------------- ステージ ----------------
// 各ステージ: layers = [{ depth, paint(g, rnd) }], anim(ctx, t, ox(depth))
const STAGES = {
    // 0 愚者: 晴れた崖の上。雪山と白い太陽、草花
    cliff: {
        layers: [
            { depth: 0, paint(g) {
                vgrad(g, 0, FLOOR, [[0, "#2a6ad0"], [0.5, "#5a9ae8"], [0.85, "#a8d4f6"], [1, "#d8eefa"]]);
                tarotSun(g, 306, 44, 12);
            } },
            { depth: 0.15, paint(g, rnd) {
                ridge(g, rnd, 132, 46, 34, "#8ea6d0", "#b8cce6", { snow: "#f4f8fc", sharp: true });
            } },
            { depth: 0.35, paint(g, rnd) {
                ridge(g, rnd, 160, 22, 26, "#5c9a6a", "#7cb07a");
                for (let i = 0; i < 26; i++) tree(g, -MARGIN + rnd() * LW, 158 + rnd() * 14, 12 + rnd() * 9, rnd() < 0.5 ? "#2e6a44" : "#3a7a4c");
            } },
            { depth: 0.7, paint(g, rnd) {
                ridge(g, rnd, 182, 8, 20, "#4a8a3a", "#5c9a40");
                for (let i = 0; i < 70; i++) {
                    const x = -MARGIN + rnd() * LW, y = 176 + rnd() * 18;
                    g.fillStyle = ["#f8f8f8", "#f8e050", "#f878a0"][i % 3];
                    g.beginPath(); g.arc(x, y, 0.8, 0, Math.PI * 2); g.fill();
                }
            } },
            { depth: 1, paint(g) {
                floor(g, "#a0805a", "#6a5038", "rgba(60,40,20,0.35)", { shine: "rgba(255,240,200,0.25)" });
                // 草の縁
                g.fillStyle = "#58a040";
                for (let x = -MARGIN; x < W + MARGIN; x += 2) { g.beginPath(); g.moveTo(x, FLOOR + 1); g.lineTo(x + 1, FLOOR - 2.2 - (x * 7) % 3); g.lineTo(x + 2, FLOOR + 1); g.fill(); }
            } },
        ],
        anim(g, t, ox) {
            for (let i = 0; i < 5; i++) {
                const x = ((i * 110 + t * (5 + i * 2)) % (W + 140)) - 70 + ox(0.1);
                cloud(g, x, 26 + i * 13 + (i % 2) * 6, 0.55 + (i % 3) * 0.15, "rgba(255,255,255,0.95)", "rgba(200,215,240,0.9)");
            }
        },
    },
    // I 魔術師: 薔薇と百合の祭壇の間。ステンドグラスから光
    altar: {
        layers: [
            { depth: 0, paint(g, rnd) {
                vgrad(g, 0, FLOOR, [[0, "#1e0810"], [0.5, "#3e1420"], [1, "#5a2028"]]);
                // ステンドグラスの窓
                [[96, 30], [192, 22], [288, 30]].forEach(([x, y], i) => {
                    const w = i === 1 ? 34 : 26, h = i === 1 ? 70 : 56;
                    g.fillStyle = "#1a0a10";
                    g.beginPath(); g.moveTo(x - w / 2, y + h); g.lineTo(x - w / 2, y + w / 2); g.arc(x, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y + h); g.fill();
                    const cols = ["#e83848", "#3878e8", "#f8c838", "#38b868", "#a848e8"];
                    for (let k = 0; k < 40; k++) {
                        g.fillStyle = cols[Math.floor(rnd() * cols.length)];
                        g.globalAlpha = 0.8;
                        const px = x - w / 2 + 2 + rnd() * (w - 4), py = y + 4 + rnd() * (h - 6);
                        g.fillRect(px, py, 3 + rnd() * 3, 3 + rnd() * 4);
                    }
                    g.globalAlpha = 1;
                    glow(g, x, y + h / 2, w, "rgba(255,200,180,0.35)");
                });
            } },
            { depth: 0.3, paint(g) {
                for (let x = -10; x < W + 30; x += 56) column(g, x, 26, FLOOR, 13, "#e8d0a8", "#8a6a48", "#c8a878");
                vgrad(g, 0, 26, [[0, "#2a0c14"], [1, "#4a1a20"]]);
                g.fillStyle = "#c8a878"; g.fillRect(-MARGIN, 22, LW, 5);
            } },
            { depth: 0.6, paint(g, rnd) {
                // 祭壇と4つの道具
                const gr = g.createLinearGradient(0, 146, 0, 196);
                gr.addColorStop(0, "#8a4a34"); gr.addColorStop(1, "#4a2418");
                g.fillStyle = gr; g.fillRect(146, 150, 92, 46);
                g.fillStyle = "#c89048"; g.fillRect(142, 146, 100, 5);
                g.fillStyle = "#f2cc4a"; g.fillRect(146, 160, 92, 1.2); g.fillRect(146, 188, 92, 1.2);
                // 杯
                g.fillStyle = "#f2cc4a"; g.beginPath(); g.moveTo(156, 132); g.lineTo(168, 132); g.lineTo(165, 140); g.lineTo(162.6, 141); g.lineTo(162.6, 145); g.lineTo(166, 146); g.lineTo(158, 146); g.lineTo(161.4, 145); g.lineTo(161.4, 141); g.lineTo(159, 140); g.fill();
                // 剣
                g.fillStyle = "#e0e8f4"; g.fillRect(181.5, 118, 2, 24); g.fillStyle = "#f2cc4a"; g.fillRect(178, 140, 9, 1.6); g.fillRect(181.6, 141.6, 1.8, 4.4);
                // 杖
                g.fillStyle = "#b08050"; g.fillRect(203, 120, 1.8, 26); glow(g, 204, 120, 5, "rgba(140,240,255,0.8)");
                // 金貨(ペンタクル)
                g.fillStyle = "#f2cc4a"; g.beginPath(); g.arc(224, 139, 6, 0, Math.PI * 2); g.fill();
                g.strokeStyle = "#8a6020"; g.lineWidth = 0.6; g.beginPath();
                for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; const px = 224 + Math.cos(a) * 4.4, py = 139 + Math.sin(a) * 4.4; i ? g.lineTo(px, py) : g.moveTo(px, py); }
                g.closePath(); g.stroke();
                // 薔薇と百合の飾り
                for (let i = 0; i < 90; i++) {
                    const x = -MARGIN + rnd() * LW, y = 28 + rnd() * 6 + Math.sin(x * 0.08) * 3;
                    g.fillStyle = i % 4 ? "#d82838" : "#fbf8f0";
                    g.beginPath(); g.arc(x, y, 1.3, 0, Math.PI * 2); g.fill();
                    if (i % 3 === 0) { g.fillStyle = "#3a7030"; g.beginPath(); g.ellipse(x + 1.6, y + 1, 1.2, 0.6, 0.5, 0, Math.PI * 2); g.fill(); }
                }
                for (let i = 0; i < 60; i++) {
                    const x = -MARGIN + rnd() * LW, y = FLOOR - 2 - rnd() * 7;
                    g.fillStyle = i % 3 ? "#c82030" : "#fbf8f0";
                    g.beginPath(); g.arc(x, y, 1.1, 0, Math.PI * 2); g.fill();
                }
            } },
            { depth: 1, paint(g) {
                floor(g, "#6a3030", "#2a1014", "rgba(255,200,160,0.12)", { tiles: 12, shine: "rgba(255,180,160,0.25)" });
            } },
        ],
        anim(g, t, ox) {
            // 光の筋
            g.save();
            g.globalCompositeOperation = "lighter";
            [[96, 60], [192, 54], [288, 60]].forEach(([x, y], i) => {
                const a = 0.08 + 0.04 * Math.sin(t * 0.8 + i);
                const gr = g.createLinearGradient(0, y, 0, FLOOR);
                gr.addColorStop(0, `rgba(255,210,180,${a})`); gr.addColorStop(1, "rgba(255,210,180,0)");
                g.fillStyle = gr;
                g.beginPath(); g.moveTo(x - 10 + ox(0), y); g.lineTo(x + 10 + ox(0), y); g.lineTo(x + 34 + ox(0.6), FLOOR); g.lineTo(x - 2 + ox(0.6), FLOOR); g.fill();
            });
            // 舞うほこり
            for (let i = 0; i < 24; i++) {
                const x = (i * 47 + Math.sin(t * 0.5 + i) * 10) % W, y = (i * 31 + t * 6) % (FLOOR - 40) + 40;
                g.fillStyle = "rgba(255,230,200,0.5)"; g.beginPath(); g.arc(x, y, 0.4, 0, Math.PI * 2); g.fill();
            }
            g.restore();
            // ろうそく
            [[150, 140], [234, 140]].forEach(([x, y], i) => {
                const X = x + ox(0.6);
                g.fillStyle = "#f8f0d8"; g.fillRect(X - 1.2, y, 2.4, 8);
                const fl = 1 + 0.15 * Math.sin(t * 17 + i * 3);
                glow(g, X, y - 3, 10 * fl, "rgba(255,180,80,0.6)");
                g.fillStyle = "#f8a838"; g.beginPath(); g.ellipse(X, y - 2.6, 1.3, 3 * fl, 0, 0, Math.PI * 2); g.fill();
                g.fillStyle = "#fff8c0"; g.beginPath(); g.ellipse(X, y - 2, 0.6, 1.5 * fl, 0, 0, Math.PI * 2); g.fill();
            });
        },
    },
    // VIII 力: 金色の空と麦の野、古い闘技場のアーチ
    arena: {
        layers: [
            { depth: 0, paint(g) {
                vgrad(g, 0, FLOOR, [[0, "#e88a30"], [0.45, "#f4b850"], [0.8, "#f8dc8c"], [1, "#fbecc0"]]);
                glow(g, 110, 120, 90, "rgba(255,240,180,0.6)");
                tarotSun(g, 110, 118, 14, false);
            } },
            { depth: 0.15, paint(g, rnd) { ridge(g, rnd, 140, 30, 40, "#9a7ab0", "#c8a8b8"); } },
            { depth: 0.35, paint(g, rnd) {
                // 闘技場のアーチ(シルエット)
                g.fillStyle = "#b89a7a";
                g.fillRect(-MARGIN, 120, LW, 52);
                g.fillStyle = "#a08060"; g.fillRect(-MARGIN, 118, LW, 4); g.fillRect(-MARGIN, 144, LW, 3);
                for (let x = -MARGIN + 6; x < W + MARGIN; x += 22) {
                    g.fillStyle = "#e8b868";
                    g.beginPath(); g.moveTo(x, 142); g.lineTo(x, 129); g.arc(x + 7, 129, 7, Math.PI, 0); g.lineTo(x + 14, 142); g.fill();
                    g.beginPath(); g.moveTo(x, 170); g.lineTo(x, 157); g.arc(x + 7, 157, 7, Math.PI, 0); g.lineTo(x + 14, 170); g.fill();
                }
                // 崩れた上部
                g.fillStyle = "#f4b850";
                for (let x = -MARGIN; x < W + MARGIN; x += 8) { const h = rnd() * 14; g.fillRect(x, 116, 8, h); }
            } },
            { depth: 0.65, paint(g, rnd) {
                ridge(g, rnd, 178, 6, 18, "#d8a030", "#c08828");
                for (let i = 0; i < 200; i++) {
                    const x = -MARGIN + rnd() * LW, y = 172 + rnd() * 24;
                    g.strokeStyle = i % 2 ? "#f8d870" : "#d89830"; g.lineWidth = 0.5;
                    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1, y - 4); g.stroke();
                }
            } },
            { depth: 1, paint(g) { floor(g, "#c8a060", "#8a6838", "rgba(90,60,20,0.3)", { shine: "rgba(255,240,200,0.3)" }); } },
        ],
        anim(g, t, ox) {
            for (let i = 0; i < 20; i++) {
                const x = (i * 53 + t * 22 + Math.sin(t + i) * 12) % (W + 20) - 10;
                const y = (i * 37 + t * 15) % FLOOR;
                g.save(); g.translate(x, y); g.rotate(t * 2 + i);
                g.fillStyle = i % 2 ? "#f878a0" : "#fbf8f4";
                g.beginPath(); g.ellipse(0, 0, 1.4, 0.7, 0, 0, Math.PI * 2); g.fill();
                g.restore();
            }
        },
    },
    // XIII 死神: 二本の塔のあいだに沈む夕陽、川と墓標、霧
    grave: {
        layers: [
            { depth: 0, paint(g, rnd) {
                vgrad(g, 0, FLOOR, [[0, "#140c2a"], [0.35, "#3a1c44"], [0.65, "#8a3040"], [0.85, "#d86838"], [1, "#f0a050"]]);
                stars(g, rnd, 40, 60);
                glow(g, 192, 128, 80, "rgba(255,170,90,0.55)");
                g.fillStyle = "#ffd890"; g.beginPath(); g.arc(192, 128, 20, Math.PI, 0); g.fill();
                g.fillStyle = "#fff0c0"; g.beginPath(); g.arc(192, 128, 14, Math.PI, 0); g.fill();
            } },
            { depth: 0.12, paint(g) {
                // 二本の塔
                [[150], [234]].forEach(([x]) => {
                    g.fillStyle = "#1e1426";
                    g.fillRect(x - 8, 56, 16, 74);
                    g.fillRect(x - 10, 50, 20, 7);
                    for (let i = 0; i < 4; i++) g.fillRect(x - 10 + i * 6, 46, 3, 4);
                    glow(g, x, 68, 6, "rgba(255,210,120,0.8)");
                    g.fillStyle = "#ffd890"; g.fillRect(x - 1.5, 64, 3, 6);
                });
            } },
            { depth: 0.3, paint(g, rnd) {
                ridge(g, rnd, 132, 8, 24, "#3a1c34", "#2a1428");
                // 川
                const gr = g.createLinearGradient(0, 138, 0, 150);
                gr.addColorStop(0, "#c87850"); gr.addColorStop(1, "#4a2a50");
                g.fillStyle = gr; g.fillRect(-MARGIN, 138, LW, 12);
            } },
            { depth: 0.6, paint(g, rnd) {
                ridge(g, rnd, 166, 6, 20, "#1c1224", "#160e1c");
                for (let i = 0; i < 4; i++) deadTree(g, -MARGIN + 20 + i * 120 + rnd() * 30, 168, 40 + rnd() * 20, "#140c18");
                for (let x = -MARGIN + 8; x < W + MARGIN; x += 30 + rnd() * 10) {
                    const h = 11 + rnd() * 8;
                    const gr = g.createLinearGradient(x, 0, x + 9, 0);
                    gr.addColorStop(0, "#6a6478"); gr.addColorStop(1, "#3a3448");
                    g.fillStyle = gr;
                    g.beginPath(); g.moveTo(x, FLOOR - 2); g.lineTo(x, FLOOR - h); g.arc(x + 4.5, FLOOR - h, 4.5, Math.PI, 0); g.lineTo(x + 9, FLOOR - 2); g.fill();
                    g.fillStyle = "#2a2434"; g.fillRect(x + 3.8, FLOOR - h - 1, 1.4, 6); g.fillRect(x + 2, FLOOR - h + 1, 5, 1.2);
                }
            } },
            { depth: 1, paint(g) { floor(g, "#3a2c40", "#1a1220", "rgba(200,160,220,0.1)", { shine: "rgba(255,150,100,0.2)" }); } },
        ],
        anim(g, t, ox) {
            // 川のきらめき
            for (let i = 0; i < 10; i++) {
                g.fillStyle = `rgba(255,220,180,${0.3 + 0.3 * Math.sin(t * 3 + i * 2)})`;
                g.fillRect(((i * 41 + t * 8) % (W + 20)) - 10 + ox(0.3), 141 + (i % 3) * 3, 5, 0.6);
            }
            // 霧
            g.save();
            for (let i = 0; i < 4; i++) {
                const x = ((t * (6 + i * 3) + i * 130) % (W + 200)) - 160 + ox(0.8);
                const gr = g.createRadialGradient(x + 80, 186 + i * 3, 0, x + 80, 186 + i * 3, 90);
                gr.addColorStop(0, "rgba(210,200,230,0.22)"); gr.addColorStop(1, "rgba(210,200,230,0)");
                g.fillStyle = gr; g.fillRect(x - 10, 150, 180, 66);
            }
            g.restore();
        },
    },
    // XVI 塔: 嵐の夜、雷に打たれて燃える塔
    tower: {
        layers: [
            { depth: 0, paint(g, rnd) {
                vgrad(g, 0, FLOOR, [[0, "#06060e"], [0.5, "#141428"], [1, "#2a2440"]]);
                for (let i = 0; i < 18; i++) {
                    const x = -MARGIN + rnd() * LW, y = 10 + rnd() * 70;
                    g.fillStyle = `rgba(${40 + rnd() * 20},${40 + rnd() * 20},${70 + rnd() * 20},0.8)`;
                    g.beginPath(); g.ellipse(x, y, 40 + rnd() * 40, 8 + rnd() * 8, 0, 0, Math.PI * 2); g.fill();
                }
            } },
            { depth: 0.2, paint(g, rnd) {
                ridge(g, rnd, 168, 16, 30, "#14121e", "#1c1828", { sharp: true });
                // 塔
                const gr = g.createLinearGradient(252, 0, 296, 0);
                gr.addColorStop(0, "#3a3444"); gr.addColorStop(0.35, "#6a6074"); gr.addColorStop(1, "#2a2434");
                g.fillStyle = gr; g.fillRect(252, 70, 44, 126);
                g.fillStyle = "rgba(0,0,0,0.3)"; for (let y = 78; y < FLOOR; y += 8) g.fillRect(252, y, 44, 0.6);
                // 崩れた頂上と傾いた王冠
                g.fillStyle = "#5a5064"; g.beginPath(); g.moveTo(250, 72); g.lineTo(258, 62); g.lineTo(266, 68); g.lineTo(276, 58); g.lineTo(288, 66); g.lineTo(298, 60); g.lineTo(298, 72); g.fill();
                g.save(); g.translate(300, 44); g.rotate(0.5);
                g.fillStyle = "#f6cc3a"; g.beginPath(); g.moveTo(-10, 4); g.lineTo(10, 4); g.lineTo(10, -4); g.lineTo(5, 0); g.lineTo(0, -6); g.lineTo(-5, 0); g.lineTo(-10, -4); g.fill();
                g.restore();
                [[262, 92], [282, 124], [262, 156]].forEach(([x, y]) => { g.fillStyle = "#1a1018"; g.fillRect(x, y, 8, 11); });
            } },
            { depth: 0.55, paint(g, rnd) {
                ridge(g, rnd, 182, 8, 16, "#0e0c16", "#121018", { sharp: true });
                // 落ちてくる人影ではなく、崩れた石
                for (let i = 0; i < 14; i++) { g.fillStyle = "#24202e"; const x = -MARGIN + rnd() * LW; g.fillRect(x, 186 + rnd() * 8, 4 + rnd() * 6, 3 + rnd() * 3); }
            } },
            { depth: 1, paint(g) { floor(g, "#3a3442", "#16121c", "rgba(160,160,200,0.12)", { shine: "rgba(255,160,80,0.15)" }); } },
        ],
        anim(g, t, ox, info) {
            // 塔の窓の炎
            [[262, 92], [282, 124], [262, 156]].forEach(([x, y], i) => {
                const X = x + 4 + ox(0.2);
                const fl = 1 + 0.2 * Math.sin(t * 13 + i * 2);
                glow(g, X, y + 3, 16 * fl, "rgba(255,120,40,0.5)");
                g.fillStyle = "#f86828"; g.beginPath(); g.moveTo(X - 4, y + 11); g.quadraticCurveTo(X - 4, y - 2 * fl, X, y - 6 * fl); g.quadraticCurveTo(X + 4, y - 2 * fl, X + 4, y + 11); g.fill();
                g.fillStyle = "#ffd050"; g.beginPath(); g.moveTo(X - 2, y + 11); g.quadraticCurveTo(X, y - 1 * fl, X + 2, y + 11); g.fill();
            });
            // 火の粉
            for (let i = 0; i < 16; i++) {
                const k = (t * 0.4 + i / 16) % 1;
                g.fillStyle = `rgba(255,${150 + i * 6},60,${1 - k})`;
                g.beginPath(); g.arc(274 + Math.sin(t * 2 + i) * 14 + ox(0.2), 160 - k * 120, 0.6, 0, Math.PI * 2); g.fill();
            }
            // 雨
            g.strokeStyle = "rgba(150,170,210,0.45)"; g.lineWidth = 0.5;
            g.beginPath();
            for (let i = 0; i < 70; i++) {
                const x = (i * 97 + t * 60) % (W + 20) - 10;
                const y = (i * 53 + t * 420) % (FLOOR + 10);
                g.moveTo(x, y); g.lineTo(x - 2.5, y + 8);
            }
            g.stroke();
            // 稲光
            const ph = t % 5.3;
            if (ph < 0.12 || (ph > 0.22 && ph < 0.3)) {
                g.fillStyle = "rgba(220,220,255,0.28)"; g.fillRect(0, 0, W, FLOOR);
                g.save(); g.globalCompositeOperation = "lighter";
                g.strokeStyle = "rgba(200,210,255,0.6)"; g.lineWidth = 3;
                g.beginPath(); g.moveTo(230, 0); g.lineTo(246, 22); g.lineTo(238, 34); g.lineTo(262, 60); g.stroke();
                g.strokeStyle = "#ffffff"; g.lineWidth = 1; g.stroke();
                g.restore();
            }
        },
    },
    // 最終戦: 星の海に浮かぶカードと魔法陣
    cosmos: {
        layers: [
            { depth: 0, paint(g, rnd) {
                vgrad(g, 0, H, [[0, "#04040c"], [0.5, "#0c0a22"], [1, "#1c1036"]]);
                glow(g, 110, 70, 120, "rgba(150,70,220,0.35)");
                glow(g, 290, 110, 110, "rgba(60,120,230,0.3)");
                glow(g, 200, 40, 60, "rgba(230,90,160,0.2)");
                stars(g, rnd, 260, H);
            } },
            { depth: 0.3, paint(g, rnd) {
                for (let i = 0; i < 6; i++) {
                    const x = -MARGIN + rnd() * LW, y = 30 + rnd() * 110, r = 2 + rnd() * 5;
                    glow(g, x, y, r * 4, "rgba(255,220,255,0.25)");
                }
            } },
            { depth: 1, paint(g) {
                const gr = g.createLinearGradient(0, FLOOR, 0, H);
                gr.addColorStop(0, "#1a1440"); gr.addColorStop(1, "#06040e");
                g.fillStyle = gr; g.fillRect(-MARGIN, FLOOR, LW, H - FLOOR);
            } },
        ],
        anim(g, t, ox) {
            // 浮かぶカード
            for (let i = 0; i < 8; i++) {
                const x = (i * 57 + t * (3 + i)) % (W + 40) - 20 + ox(0.3);
                const y = 26 + i * 17 + Math.sin(t + i) * 5;
                g.save(); g.translate(x, y); g.rotate(Math.sin(t * 0.7 + i) * 0.4);
                g.globalAlpha = 0.65;
                g.fillStyle = "#f0e0b0"; g.fillRect(-5, -8, 10, 16);
                g.fillStyle = "#3a2a80"; g.fillRect(-3.6, -6.4, 7.2, 12.8);
                g.fillStyle = "#f2cc4a"; g.beginPath(); g.arc(0, 0, 1.6, 0, Math.PI * 2); g.fill();
                g.restore();
            }
            // 魔法陣(回る)
            g.save();
            g.translate(W / 2 + ox(1), FLOOR + 10);
            g.scale(1, 0.12);
            g.globalCompositeOperation = "lighter";
            const k = 0.6 + 0.4 * Math.sin(t * 2);
            g.strokeStyle = `rgba(170,130,255,${0.5 * k + 0.2})`; g.lineWidth = 6;
            g.beginPath(); g.arc(0, 0, 160, 0, Math.PI * 2); g.stroke();
            g.lineWidth = 3;
            g.beginPath(); g.arc(0, 0, 110, 0, Math.PI * 2); g.stroke();
            g.rotate(t * 0.3);
            g.beginPath();
            for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; const px = Math.cos(a) * 110, py = Math.sin(a) * 110; i ? g.lineTo(px, py) : g.moveTo(px, py); }
            g.closePath(); g.stroke();
            for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillStyle = `rgba(220,200,255,${0.6 * k})`; g.beginPath(); g.arc(Math.cos(a) * 135, Math.sin(a) * 135, 5, 0, Math.PI * 2); g.fill(); }
            g.restore();
        },
    },

    // II 女教皇: 黒と白の二本の柱、ザクロのヴェール、奥に海と三日月
    temple: {
        layers: [
            { depth: 0, paint(g, rnd) {
                vgrad(g, 0, FLOOR, [[0, "#0a1030"], [0.5, "#16224a"], [1, "#2a3a6a"]]);
                stars(g, rnd, 50, 90);
                // 奥の海
                vgrad(g, 120, FLOOR, [[0, "#3a5a98"], [1, "#1a2a58"]]);
                g.fillStyle = "rgba(200,220,255,0.35)"; for (let i = 0; i < 30; i++) g.fillRect(-MARGIN + rnd() * LW, 125 + rnd() * 60, 4 + rnd() * 6, 0.5);
                // 三日月
                glow(g, 192, 60, 40, "rgba(220,230,255,0.35)");
                g.fillStyle = "#f4f2dc"; g.beginPath(); g.arc(192, 60, 13, 0, Math.PI * 2); g.fill();
                g.fillStyle = "#101a40"; g.beginPath(); g.arc(198, 56, 11.5, 0, Math.PI * 2); g.fill();
            } },
            { depth: 0.35, paint(g, rnd) {
                // ザクロ模様のヴェール(二本の柱のあいだに張る)
                const x0 = 70, x1 = 314;
                g.fillStyle = "#4a1e4e";
                g.beginPath(); g.moveTo(x0, 30); for (let x = x0; x <= x1; x += 8) g.lineTo(x, 34 + Math.sin(x * 0.12) * 2); g.lineTo(x1, 150); for (let x = x1; x >= x0; x -= 8) g.lineTo(x, 146 + Math.sin(x * 0.2) * 3); g.closePath(); g.fill();
                g.strokeStyle = "rgba(20,0,20,0.35)"; g.lineWidth = 0.5; for (let x = x0 + 6; x < x1; x += 10) { g.beginPath(); g.moveTo(x, 34); g.quadraticCurveTo(x + 3, 90, x, 146); g.stroke(); }
                for (let i = 0; i < 70; i++) {
                    const x = x0 + 8 + rnd() * (x1 - x0 - 16), y = 42 + rnd() * 96;
                    g.fillStyle = "#d83848"; g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill();
                    g.fillStyle = "#58a048"; g.beginPath(); g.ellipse(x + 1.4, y - 1.6, 1.2, 0.5, -0.6, 0, Math.PI * 2); g.fill();
                }
                g.fillStyle = "#c8a050"; g.fillRect(x0 - 4, 28, x1 - x0 + 8, 3);
            } },
            { depth: 0.6, paint(g) {
                // B(黒)と J(白)の柱
                column(g, 58, 24, FLOOR, 22, "#4a4a5a", "#141420", "#2a2a38");
                column(g, 326, 24, FLOOR, 22, "#f4f4f8", "#a8a8b8", "#d8d8e0");
                const label = (x, ch, col) => { g.fillStyle = col; g.font = `bold 11px ${'"Times New Roman", serif'}`; g.textAlign = "center"; g.fillText(ch, x, 70); };
                label(58, "B", "#e8e8f0"); label(326, "J", "#2a2a3a");
                // 柱の頭の蓮
                [[58, "#2a2a38"], [326, "#d8d8e0"]].forEach(([x, c]) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, 22, 16, 5, 0, 0, Math.PI * 2); g.fill(); });
            } },
            { depth: 1, paint(g) { floor(g, "#2a3a6a", "#0e1430", "rgba(180,200,255,0.12)", { tiles: 12, shine: "rgba(200,220,255,0.25)" }); } },
        ],
        anim(g, t, ox) {
            g.save(); g.globalCompositeOperation = "lighter";
            for (let i = 0; i < 18; i++) {
                const x = (i * 43 + Math.sin(t * 0.6 + i) * 12) % W, y = 40 + ((i * 29 + t * 5) % 140);
                g.fillStyle = `rgba(200,220,255,${0.25 + 0.25 * Math.sin(t * 2 + i)})`; g.beginPath(); g.arc(x, y, 0.6, 0, Math.PI * 2); g.fill();
            }
            g.restore();
        },
    },
    // III 女帝: 滝、糸杉、黄金の麦畑
    garden: {
        layers: [
            { depth: 0, paint(g) {
                vgrad(g, 0, FLOOR, [[0, "#f0c860"], [0.5, "#f6dc90"], [1, "#fbeec0"]]);
                glow(g, 90, 50, 70, "rgba(255,250,210,0.55)");
                tarotSun(g, 90, 50, 10, false);
            } },
            { depth: 0.2, paint(g, rnd) {
                ridge(g, rnd, 130, 20, 30, "#7aa870", "#9ac080");
                // 滝の岩
                g.fillStyle = "#6a7a68"; g.beginPath(); g.moveTo(270, FLOOR); g.lineTo(276, 70); g.lineTo(330, 64); g.lineTo(344, FLOOR); g.fill();
                g.strokeStyle = "rgba(40,20,12,0.5)"; g.lineWidth = 0.5; g.stroke();
            } },
            { depth: 0.4, paint(g, rnd) {
                // 糸杉
                for (let i = 0; i < 9; i++) {
                    const x = -MARGIN + 10 + i * 50 + rnd() * 16, h = 60 + rnd() * 30;
                    if (x > 262 && x < 350) continue;
                    const gr = g.createLinearGradient(x - 6, 0, x + 6, 0); gr.addColorStop(0, "#1e4a2a"); gr.addColorStop(0.4, "#3a7a44"); gr.addColorStop(1, "#163a20");
                    g.fillStyle = gr; g.beginPath(); g.ellipse(x, 168 - h / 2, 7, h / 2, 0, 0, Math.PI * 2); g.fill();
                    g.strokeStyle = "rgba(20,30,10,0.5)"; g.lineWidth = 0.4; g.stroke();
                }
            } },
            { depth: 0.7, paint(g, rnd) {
                ridge(g, rnd, 176, 5, 16, "#d8a840", "#c09030");
                for (let i = 0; i < 260; i++) {
                    const x = -MARGIN + rnd() * LW, y = 170 + rnd() * 26;
                    g.strokeStyle = i % 2 ? "#f8d870" : "#d89a30"; g.lineWidth = 0.5;
                    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.8, y - 5); g.stroke();
                    if (i % 9 === 0) { g.fillStyle = ["#f86888", "#fbf8f4", "#f8c848"][i % 3]; g.beginPath(); g.arc(x, y - 5, 1, 0, Math.PI * 2); g.fill(); }
                }
            } },
            { depth: 1, paint(g) { floor(g, "#9a8a50", "#5a5030", "rgba(60,40,10,0.3)", { shine: "rgba(255,240,200,0.3)" }); } },
        ],
        anim(g, t, ox) {
            // 滝
            const X = 300 + ox(0.2);
            g.save();
            const gr = g.createLinearGradient(0, 70, 0, FLOOR); gr.addColorStop(0, "rgba(230,245,255,0.9)"); gr.addColorStop(1, "rgba(200,230,255,0.6)");
            g.fillStyle = gr; g.fillRect(X - 9, 70, 18, FLOOR - 74);
            g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 0.6;
            for (let i = 0; i < 8; i++) { const y = 70 + ((t * 120 + i * 17) % (FLOOR - 74)); g.beginPath(); g.moveTo(X - 8 + i * 2, y); g.lineTo(X - 8 + i * 2, y + 8); g.stroke(); }
            for (let i = 0; i < 6; i++) { g.fillStyle = "rgba(255,255,255,0.5)"; g.beginPath(); g.arc(X - 10 + i * 4, FLOOR - 6 + Math.sin(t * 8 + i) * 1.5, 2.4, 0, Math.PI * 2); g.fill(); }
            g.restore();
            // ちょうちょ
            for (let i = 0; i < 4; i++) {
                const x = (i * 97 + t * 14) % (W + 20) - 10, y = 120 + Math.sin(t * 2 + i) * 20 + i * 8;
                const fl = Math.abs(Math.sin(t * 14 + i));
                g.fillStyle = i % 2 ? "#f8f0a0" : "#f8a8c8";
                g.beginPath(); g.ellipse(x - 1.2, y, 1.6, 1.2 * fl + 0.2, 0, 0, Math.PI * 2); g.ellipse(x + 1.2, y, 1.6, 1.2 * fl + 0.2, 0, 0, Math.PI * 2); g.fill();
            }
        },
    },
    // IV 皇帝: 牡羊の頭を刻んだ石の玉座と、荒れたオレンジの山
    throne: {
        layers: [
            { depth: 0, paint(g) {
                vgrad(g, 0, FLOOR, [[0, "#c8402a"], [0.45, "#e8703a"], [0.8, "#f4a058"], [1, "#f8c888"]]);
                glow(g, 300, 70, 60, "rgba(255,220,150,0.45)");
            } },
            { depth: 0.15, paint(g, rnd) { ridge(g, rnd, 130, 50, 26, "#a84a2a", "#d07a40", { sharp: true }); } },
            { depth: 0.3, paint(g, rnd) { ridge(g, rnd, 160, 26, 22, "#8a3a20", "#b05a30", { sharp: true }); } },
            { depth: 0.55, paint(g) {
                // 石の玉座
                const gr = g.createLinearGradient(150, 0, 234, 0); gr.addColorStop(0, "#6a6068"); gr.addColorStop(0.4, "#a89aa0"); gr.addColorStop(1, "#4a4048");
                g.fillStyle = gr;
                g.fillRect(156, 70, 72, 126);
                g.fillRect(146, 130, 92, 14);
                g.fillRect(144, 120, 14, 76); g.fillRect(226, 120, 14, 76);
                g.strokeStyle = "rgba(30,15,10,0.6)"; g.lineWidth = 0.6;
                g.strokeRect(156, 70, 72, 126); g.strokeRect(146, 130, 92, 14);
                // 牡羊の頭(背もたれと肘掛け)
                const ram = (x, y, s) => {
                    g.fillStyle = "#c8b8a8"; g.beginPath(); g.ellipse(x, y, 5 * s, 6 * s, 0, 0, Math.PI * 2); g.fill();
                    g.strokeStyle = "#5a4a40"; g.lineWidth = 1.6 * s;
                    g.beginPath(); g.arc(x - 5 * s, y - 2 * s, 3.4 * s, -0.4, 4.4); g.stroke();
                    g.beginPath(); g.arc(x + 5 * s, y - 2 * s, 3.4 * s, -1.3, 3.5, true); g.stroke();
                    g.fillStyle = "#3a2a20"; g.fillRect(x - 2.2 * s, y - 1 * s, 1.2 * s, 1.2 * s); g.fillRect(x + 1 * s, y - 1 * s, 1.2 * s, 1.2 * s);
                };
                ram(192, 86, 1.4); ram(151, 124, 0.9); ram(233, 124, 0.9);
            } },
            { depth: 1, paint(g) { floor(g, "#8a6a58", "#4a3428", "rgba(40,20,10,0.35)", { shine: "rgba(255,200,150,0.25)" }); } },
        ],
        anim(g, t) {
            for (let i = 0; i < 16; i++) {
                const k = (t * 0.25 + i / 16) % 1;
                g.fillStyle = `rgba(255,${180 + i * 3},120,${0.5 * (1 - k)})`;
                g.beginPath(); g.arc((i * 29 + Math.sin(t + i) * 10) % W, FLOOR - k * 150, 0.6, 0, Math.PI * 2); g.fill();
            }
        },
    },
    // VII 戦車: 川の向こうの城壁と塔、星の天蓋
    city: {
        layers: [
            { depth: 0, paint(g) { vgrad(g, 0, FLOOR, [[0, "#e8b048"], [0.5, "#f4cc70"], [1, "#fbe8b0"]]); } },
            { depth: 0.2, paint(g, rnd) {
                // 城壁と塔
                g.fillStyle = "#9a8a90";
                g.fillRect(-MARGIN, 112, LW, 30);
                for (let x = -MARGIN; x < W + MARGIN; x += 8) g.fillRect(x, 108, 5, 4);
                for (let i = 0; i < 6; i++) {
                    const x = -MARGIN + 20 + i * 76 + rnd() * 10, h = 40 + rnd() * 26;
                    g.fillStyle = "#8a7a82"; g.fillRect(x, 112 - h, 18, h + 30);
                    g.fillStyle = "#c8503a"; g.beginPath(); g.moveTo(x - 3, 112 - h); g.lineTo(x + 9, 112 - h - 14); g.lineTo(x + 21, 112 - h); g.fill();
                    g.fillStyle = "#3a2a30"; g.fillRect(x + 7, 112 - h + 10, 4, 6);
                    g.strokeStyle = "rgba(40,20,12,0.45)"; g.lineWidth = 0.5; g.strokeRect(x, 112 - h, 18, h + 30);
                }
                // 川
                const gr = g.createLinearGradient(0, 142, 0, 156); gr.addColorStop(0, "#5a90c8"); gr.addColorStop(1, "#2a5a98");
                g.fillStyle = gr; g.fillRect(-MARGIN, 142, LW, 14);
            } },
            { depth: 0.5, paint(g, rnd) {
                ridge(g, rnd, 172, 5, 18, "#7a9a58", "#5a7a40");
                for (let i = 0; i < 8; i++) tree(g, -MARGIN + rnd() * LW, 174, 14 + rnd() * 8, "#3a6a34");
            } },
            { depth: 1, paint(g) { floor(g, "#a08870", "#5a4a38", "rgba(40,20,10,0.35)", { tiles: 18, shine: "rgba(255,240,200,0.25)" }); } },
        ],
        anim(g, t, ox) {
            // 星の天蓋(上から垂れる)
            g.save();
            g.translate(ox(0.05), 0);
            g.fillStyle = "#1a2a5a";
            g.beginPath(); g.moveTo(-MARGIN, 0); g.lineTo(W + MARGIN, 0); g.lineTo(W + MARGIN, 10);
            for (let x = W + MARGIN; x >= -MARGIN; x -= 16) g.quadraticCurveTo(x - 8, 20 + Math.sin(t * 1.5 + x * 0.05) * 1.5, x - 16, 10);
            g.closePath(); g.fill();
            g.fillStyle = "#fff4a8";
            for (let i = 0; i < 26; i++) { const x = -MARGIN + i * 17, y = 5 + (i % 3) * 3; g.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? 0.4 : 1.3; const b = (k / 8) * Math.PI * 2; k ? g.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r) : g.moveTo(x + Math.cos(b) * r, y + Math.sin(b) * r); } g.closePath(); g.fill(); }
            g.restore();
            // 川のきらめき
            for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + 0.3 * Math.sin(t * 3 + i)})`; g.fillRect(((i * 41 + t * 12) % (W + 20)) - 10 + ox(0.2), 145 + (i % 3) * 3, 5, 0.6); }
            // 旗
            for (let i = 0; i < 3; i++) {
                const x = 60 + i * 130 + ox(0.2), y = 60;
                g.strokeStyle = "#3a2a20"; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 14); g.stroke();
                g.fillStyle = "#c83a30"; g.beginPath(); g.moveTo(x, y - 14);
                for (let k = 0; k <= 6; k++) g.lineTo(x + k * 1.6, y - 14 + Math.sin(t * 6 + k * 0.8 + i) * 1.2);
                for (let k = 6; k >= 0; k--) g.lineTo(x + k * 1.6, y - 9 + Math.sin(t * 6 + k * 0.8 + i) * 1.2);
                g.closePath(); g.fill();
            }
        },
    },
    // XV 悪魔: 鎖の台座、炎、溶岩のひび
    hell: {
        layers: [
            { depth: 0, paint(g) {
                vgrad(g, 0, FLOOR, [[0, "#050204"], [0.6, "#1a0608"], [1, "#4a1008"]]);
                glow(g, 192, 170, 140, "rgba(255,60,20,0.3)");
            } },
            { depth: 0.25, paint(g, rnd) {
                // つらら石
                g.fillStyle = "#140808";
                for (let x = -MARGIN; x < W + MARGIN; x += 14) { const h = 12 + rnd() * 30; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 7, h); g.lineTo(x + 14, 0); g.fill(); }
                ridge(g, rnd, 150, 26, 24, "#1e0a0a", "#2a0e0a", { sharp: true });
            } },
            { depth: 0.55, paint(g) {
                // 鎖の台座
                const gr = g.createLinearGradient(160, 0, 224, 0); gr.addColorStop(0, "#1a1418"); gr.addColorStop(0.4, "#3a3038"); gr.addColorStop(1, "#100c10");
                g.fillStyle = gr; g.fillRect(160, 120, 64, 76);
                g.fillRect(152, 114, 80, 8);
                g.strokeStyle = "rgba(255,80,40,0.35)"; g.lineWidth = 0.5; g.strokeRect(160, 120, 64, 76);
                g.strokeStyle = "#7a7a88"; g.lineWidth = 0.8;
                [[168, 124], [216, 124]].forEach(([x, y]) => { for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse(x + (x < 192 ? -k * 2.2 : k * 2.2), y + k * 7, 1.6, 2.6, 0.3, 0, Math.PI * 2); g.stroke(); } });
                // 逆五芒星
                g.strokeStyle = "#a83020"; g.lineWidth = 1;
                g.beginPath();
                for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i * 4 * Math.PI) / 5; i ? g.lineTo(192 + Math.cos(a) * 14, 154 + Math.sin(a) * 14) : g.moveTo(192 + Math.cos(a) * 14, 154 + Math.sin(a) * 14); }
                g.closePath(); g.stroke();
            } },
            { depth: 1, paint(g, rnd) {
                floor(g, "#2a1410", "#0a0404", "rgba(255,80,30,0.12)", { shine: "rgba(255,90,40,0.25)" });
                // 溶岩のひび
                g.strokeStyle = "#ff6a20"; g.lineWidth = 0.7;
                for (let i = 0; i < 9; i++) { let x = -MARGIN + rnd() * LW, y = FLOOR + 2 + rnd() * 16; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += 4 + rnd() * 8; y += (rnd() - 0.5) * 4; g.lineTo(x, y); } g.stroke(); }
            } },
        ],
        anim(g, t, ox) {
            // 両脇の炎
            [[40, 1.2], [344, 1.2], [120, 0.7], [264, 0.7]].forEach(([x, s], i) => {
                const X = x + ox(0.4);
                glow(g, X, FLOOR - 10, 34 * s, "rgba(255,90,20,0.45)");
                for (let k = 0; k < 3; k++) {
                    const h = (26 + Math.sin(t * 9 + i + k * 2) * 6) * s * (1 - k * 0.25);
                    g.fillStyle = ["#c82810", "#f86820", "#ffd060"][k];
                    const w = (9 - k * 2.5) * s;
                    g.beginPath(); g.moveTo(X - w, FLOOR); g.quadraticCurveTo(X - w * 0.8, FLOOR - h * 0.6, X + Math.sin(t * 6 + i + k) * 2, FLOOR - h); g.quadraticCurveTo(X + w * 0.8, FLOOR - h * 0.6, X + w, FLOOR); g.fill();
                }
            });
            // 火の粉
            for (let i = 0; i < 24; i++) {
                const k = (t * 0.3 + i / 24) % 1;
                g.fillStyle = `rgba(255,${120 + i * 4},40,${1 - k})`;
                g.beginPath(); g.arc((i * 37 + Math.sin(t * 2 + i) * 12) % W, FLOOR - k * 170, 0.6, 0, Math.PI * 2); g.fill();
            }
        },
    },
    // XVIII 月: 顔のある月と雫、二本の塔、遠くへ続く小道、ザリガニの池
    moonland: {
        layers: [
            { depth: 0, paint(g, rnd) {
                vgrad(g, 0, FLOOR, [[0, "#06081c"], [0.5, "#12183a"], [1, "#2a3060"]]);
                stars(g, rnd, 80, 140);
                // 顔のある月(満月の中に三日月の横顔)
                glow(g, 192, 52, 70, "rgba(255,240,170,0.4)");
                for (let i = 0; i < 32; i++) {
                    const a = (i / 32) * Math.PI * 2;
                    g.strokeStyle = i % 2 ? "rgba(255,230,140,0.7)" : "rgba(255,240,180,0.5)"; g.lineWidth = 0.6;
                    g.beginPath(); g.moveTo(192 + Math.cos(a) * 19, 52 + Math.sin(a) * 19); g.lineTo(192 + Math.cos(a) * (i % 2 ? 26 : 30), 52 + Math.sin(a) * (i % 2 ? 26 : 30)); g.stroke();
                }
                g.fillStyle = "#f8eca8"; g.beginPath(); g.arc(192, 52, 18, 0, Math.PI * 2); g.fill();
                g.fillStyle = "#e8d888"; g.beginPath(); g.arc(197, 50, 14, 0, Math.PI * 2); g.fill();
                g.strokeStyle = "rgba(120,90,30,0.8)"; g.lineWidth = 0.6;
                g.beginPath(); g.arc(186, 47, 2.2, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
                g.beginPath(); g.moveTo(181, 51); g.lineTo(179, 55); g.lineTo(182, 55.5); g.stroke();
                g.beginPath(); g.arc(184, 59, 3, 0.1 * Math.PI, 0.7 * Math.PI); g.stroke();
            } },
            { depth: 0.15, paint(g, rnd) {
                ridge(g, rnd, 132, 18, 30, "#1e2448", "#2a3058");
                // 二本の塔
                [[110], [274]].forEach(([x]) => {
                    const gr = g.createLinearGradient(x - 8, 0, x + 8, 0); gr.addColorStop(0, "#3a3a58"); gr.addColorStop(0.4, "#6a6a88"); gr.addColorStop(1, "#2a2a44");
                    g.fillStyle = gr; g.fillRect(x - 8, 70, 16, 70);
                    g.fillRect(x - 10, 64, 20, 7);
                    for (let i = 0; i < 4; i++) g.fillRect(x - 10 + i * 6, 60, 3, 4);
                    g.fillStyle = "#f8e080"; g.fillRect(x - 1.5, 84, 3, 5);
                });
            } },
            { depth: 0.45, paint(g, rnd) {
                ridge(g, rnd, 166, 8, 20, "#1a2240", "#141a34");
                // 遠くへ続く小道
                g.fillStyle = "#6a6a80";
                g.beginPath(); g.moveTo(186, 138); g.quadraticCurveTo(170, 160, 200, 175); g.quadraticCurveTo(230, 186, 180, FLOOR); g.lineTo(220, FLOOR); g.quadraticCurveTo(250, 186, 212, 172); g.quadraticCurveTo(184, 160, 196, 138); g.fill();
            } },
            { depth: 0.8, paint(g) {
                // ザリガニの池
                const gr = g.createLinearGradient(0, 184, 0, FLOOR); gr.addColorStop(0, "#2a4a8a"); gr.addColorStop(1, "#1a2a5a");
                g.fillStyle = gr; g.beginPath(); g.ellipse(72, FLOOR - 2, 46, 9, 0, 0, Math.PI * 2); g.fill();
                g.fillStyle = "#c8503a"; g.beginPath(); g.ellipse(74, FLOOR - 7, 5, 2.4, -0.2, 0, Math.PI * 2); g.fill();
                g.beginPath(); g.ellipse(80, FLOOR - 10, 2, 1.2, -0.6, 0, Math.PI * 2); g.ellipse(80, FLOOR - 5, 2, 1.2, 0.6, 0, Math.PI * 2); g.fill();
            } },
            { depth: 1, paint(g) { floor(g, "#2a3050", "#0e1028", "rgba(180,190,255,0.1)", { shine: "rgba(255,240,170,0.2)" }); } },
        ],
        anim(g, t, ox) {
            // 月から落ちる雫
            for (let i = 0; i < 12; i++) {
                const k = (t * 0.35 + i / 12) % 1;
                const x = 192 + ox(0) + Math.sin(i * 2.3) * 40, y = 70 + k * 120;
                g.fillStyle = `rgba(255,220,100,${0.8 * (1 - k)})`;
                g.beginPath(); g.moveTo(x, y - 2); g.quadraticCurveTo(x + 1.2, y, x, y + 1); g.quadraticCurveTo(x - 1.2, y, x, y - 2); g.fill();
            }
            // 池のさざ波
            g.strokeStyle = `rgba(200,220,255,${0.3 + 0.2 * Math.sin(t * 3)})`; g.lineWidth = 0.4;
            g.beginPath(); g.ellipse(72 + ox(0.8), FLOOR - 2, 20 + Math.sin(t * 2) * 4, 3, 0, 0, Math.PI * 2); g.stroke();
        },
    },

    // V 法王: バラ窓のある大聖堂
    cathedral: {
        layers: [
            { depth: 0, paint(g, rnd) {
                vgrad(g, 0, FLOOR, [[0, "#1a1218"], [0.6, "#2e2228"], [1, "#4a3830"]]);
                // バラ窓
                const cx = 192, cy = 58;
                g.fillStyle = "#120c10"; g.beginPath(); g.arc(cx, cy, 34, 0, Math.PI * 2); g.fill();
                const cols = ["#d83848", "#3870d8", "#f2c040", "#40a868", "#9848d8"];
                for (let ring = 0; ring < 3; ring++) {
                    const n = 8 + ring * 8, r0 = 6 + ring * 9;
                    for (let i = 0; i < n; i++) {
                        const a = (i / n) * Math.PI * 2;
                        g.fillStyle = cols[(i + ring) % cols.length]; g.globalAlpha = 0.85;
                        g.beginPath(); g.arc(cx + Math.cos(a) * (r0 + 4), cy + Math.sin(a) * (r0 + 4), 3.4 + ring, 0, Math.PI * 2); g.fill();
                    }
                }
                g.globalAlpha = 1;
                g.strokeStyle = "#2a1e1a"; g.lineWidth = 1.2; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34); g.stroke(); }
                glow(g, cx, cy, 50, "rgba(255,200,180,0.35)");
            } },
            { depth: 0.35, paint(g) {
                // 尖頭アーチと柱
                for (let x = -MARGIN + 10; x < W + MARGIN; x += 64) {
                    if (Math.abs(x - 192) < 40) continue;
                    g.fillStyle = "#3a2c2a";
                    g.beginPath(); g.moveTo(x, FLOOR); g.lineTo(x, 70); g.quadraticCurveTo(x + 22, 30, x + 44, 70); g.lineTo(x + 44, FLOOR); g.closePath(); g.fill();
                    g.fillStyle = "#1a1012"; g.beginPath(); g.moveTo(x + 6, FLOOR); g.lineTo(x + 6, 74); g.quadraticCurveTo(x + 22, 42, x + 38, 74); g.lineTo(x + 38, FLOOR); g.closePath(); g.fill();
                    column(g, x - 6, 40, FLOOR, 10, "#a89890", "#4a3c38", "#8a7a70");
                }
            } },
            { depth: 0.6, paint(g) {
                // 祭壇と交差した鍵の紋章
                g.fillStyle = "#5a2a2a"; g.fillRect(156, 150, 72, 46);
                g.fillStyle = "#f2cc4a"; g.fillRect(152, 146, 80, 4);
                g.save(); g.translate(192, 168);
                [[0.7, "#f2cc4a"], [-0.7, "#d8dce8"]].forEach(([r, col]) => { g.save(); g.rotate(r); g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, -12); g.lineTo(0, 9); g.moveTo(0, 6); g.lineTo(3, 6); g.stroke(); g.beginPath(); g.arc(0, -14, 3.4, 0, Math.PI * 2); g.stroke(); g.restore(); });
                g.restore();
            } },
            { depth: 1, paint(g) { floor(g, "#5a4a44", "#1a1210", "rgba(255,220,200,0.12)", { tiles: 10, shine: "rgba(255,200,170,0.25)" }); } },
        ],
        anim(g, t, ox) {
            [[150, 140], [234, 140]].forEach(([x, y], i) => {
                const X = x + ox(0.6);
                g.fillStyle = "#f8f0d8"; g.fillRect(X - 1.2, y, 2.4, 10);
                const fl = 1 + 0.15 * Math.sin(t * 15 + i * 3);
                glow(g, X, y - 3, 10 * fl, "rgba(255,180,80,0.6)");
                g.fillStyle = "#f8a838"; g.beginPath(); g.ellipse(X, y - 2.6, 1.3, 3 * fl, 0, 0, Math.PI * 2); g.fill();
            });
            g.save(); g.globalCompositeOperation = "lighter";
            const gr = g.createLinearGradient(0, 90, 0, FLOOR); gr.addColorStop(0, `rgba(255,200,190,${0.1 + 0.03 * Math.sin(t)})`); gr.addColorStop(1, "rgba(255,200,190,0)");
            g.fillStyle = gr; g.beginPath(); g.moveTo(172 + ox(0), 90); g.lineTo(212 + ox(0), 90); g.lineTo(250 + ox(0.6), FLOOR); g.lineTo(150 + ox(0.6), FLOOR); g.fill();
            g.restore();
        },
    },
    // VI 恋人: 知恵の木(林檎と蛇)と炎の木、光の中の天使
    eden: {
        layers: [
            { depth: 0, paint(g) {
                vgrad(g, 0, FLOOR, [[0, "#78b8f0"], [0.5, "#a8d4f6"], [1, "#e8f0f8"]]);
                glow(g, 192, 40, 90, "rgba(255,250,210,0.7)");
                tarotSun(g, 192, 36, 12, false);
            } },
            { depth: 0.15, paint(g, rnd) {
                // 遠くの山の頂
                g.fillStyle = "#a89ab8"; g.beginPath(); g.moveTo(150, FLOOR); g.lineTo(192, 96); g.lineTo(234, FLOOR); g.fill();
                g.fillStyle = "#f4f2fa"; g.beginPath(); g.moveTo(182, 112); g.lineTo(192, 96); g.lineTo(202, 112); g.fill();
                ridge(g, rnd, 158, 14, 26, "#78a868", "#90b878");
            } },
            { depth: 0.45, paint(g) {
                // 知恵の木(左)
                g.fillStyle = "#6a4a2a"; g.fillRect(52, 120, 8, 62);
                g.fillStyle = "#3a8a3a"; [[56, 108, 24], [40, 122, 16], [72, 122, 16]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); });
                g.fillStyle = "#d82838"; [[46, 112], [62, 102], [70, 118], [52, 126], [38, 124]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); });
                g.strokeStyle = "#5a9a3a"; g.lineWidth = 2; g.beginPath(); g.moveTo(56, 178); g.bezierCurveTo(46, 168, 66, 158, 54, 148); g.bezierCurveTo(46, 140, 64, 134, 58, 128); g.stroke();
                // 炎の木(右)
                g.fillStyle = "#6a4a2a"; g.fillRect(324, 120, 8, 62);
                g.fillStyle = "#3a7a3a"; g.beginPath(); g.arc(328, 112, 22, 0, Math.PI * 2); g.fill();
            } },
            { depth: 0.7, paint(g, rnd) {
                ridge(g, rnd, 180, 5, 16, "#6aa858", "#58984a");
                for (let i = 0; i < 70; i++) { g.fillStyle = ["#f8f8f8", "#f878a0", "#f8d848"][i % 3]; g.beginPath(); g.arc(-MARGIN + rnd() * LW, 176 + rnd() * 18, 0.9, 0, Math.PI * 2); g.fill(); }
            } },
            { depth: 1, paint(g) { floor(g, "#8a9a58", "#4a5a30", "rgba(40,50,10,0.3)", { shine: "rgba(255,250,210,0.3)" }); } },
        ],
        anim(g, t, ox) {
            // 炎の木の火
            for (let i = 0; i < 8; i++) {
                const x = 312 + (i % 4) * 10 + ox(0.45), y = 100 + Math.floor(i / 4) * 16;
                const h = 7 + Math.sin(t * 9 + i) * 2;
                g.fillStyle = i % 2 ? "#f86828" : "#ffd050";
                g.beginPath(); g.moveTo(x - 2.4, y + 3); g.quadraticCurveTo(x - 2, y - h * 0.5, x + Math.sin(t * 6 + i), y - h); g.quadraticCurveTo(x + 2, y - h * 0.5, x + 2.4, y + 3); g.fill();
            }
            // 天使の光
            g.save(); g.globalCompositeOperation = "lighter";
            for (let i = 0; i < 9; i++) {
                const a = -Math.PI / 2 + (i - 4) * 0.22 + Math.sin(t * 0.5) * 0.04;
                g.strokeStyle = "rgba(255,250,220,0.12)"; g.lineWidth = 6;
                g.beginPath(); g.moveTo(192 + ox(0), 36); g.lineTo(192 + ox(0) + Math.cos(a + Math.PI) * -200, 36 - Math.sin(a + Math.PI) * -200); g.stroke();
            }
            g.restore();
            // 舞う花びら
            for (let i = 0; i < 12; i++) { const x = (i * 53 + t * 16) % W, y = (i * 31 + t * 12) % FLOOR; g.fillStyle = i % 2 ? "#f878a0" : "#fbf8f4"; g.beginPath(); g.ellipse(x, y, 1.3, 0.7, t + i, 0, Math.PI * 2); g.fill(); }
        },
    },
    // IX 隠者: 夜の雪の頂
    peak: {
        layers: [
            { depth: 0, paint(g, rnd) {
                vgrad(g, 0, FLOOR, [[0, "#04060e"], [0.6, "#101828"], [1, "#2a3a58"]]);
                stars(g, rnd, 180, 150);
                glow(g, 300, 40, 30, "rgba(220,230,255,0.3)");
            } },
            { depth: 0.15, paint(g, rnd) { ridge(g, rnd, 150, 50, 30, "#5a6a88", "#8a9ab8", { snow: "#eef2fa", sharp: true }); } },
            { depth: 0.4, paint(g, rnd) { ridge(g, rnd, 172, 26, 24, "#7a8aa8", "#a8b8d0", { snow: "#f4f6fc", sharp: true }); } },
            { depth: 1, paint(g) {
                const gr = g.createLinearGradient(0, FLOOR, 0, H); gr.addColorStop(0, "#e8eef8"); gr.addColorStop(1, "#98a8c8");
                g.fillStyle = gr; g.fillRect(-MARGIN, FLOOR, LW, H - FLOOR);
                g.fillStyle = "rgba(255,255,255,0.4)"; g.fillRect(-MARGIN, FLOOR, LW, 0.8);
            } },
        ],
        anim(g, t) {
            // 横なぐりの雪
            for (let i = 0; i < 60; i++) {
                const x = (i * 71 - t * (40 + (i % 5) * 10)) % (W + 20); const X = x < -10 ? x + W + 20 : x;
                const y = (i * 37 + t * (20 + (i % 3) * 8)) % (FLOOR + 10);
                g.fillStyle = `rgba(255,255,255,${0.5 + (i % 3) * 0.15})`; g.beginPath(); g.arc(X, y, 0.5 + (i % 3) * 0.3, 0, Math.PI * 2); g.fill();
            }
        },
    },
    // X 運命の輪: 雲の中で回る金の輪と、四隅の天使・鷲・獅子・牛
    heaven: {
        layers: [
            { depth: 0, paint(g) { vgrad(g, 0, FLOOR, [[0, "#3a6ab8"], [0.5, "#78a8e0"], [1, "#c8dcf4"]]); } },
            { depth: 0.2, paint(g, rnd) {
                for (let i = 0; i < 10; i++) cloud(g, -MARGIN + rnd() * LW, 140 + rnd() * 40, 0.6 + rnd() * 0.6, "rgba(255,255,255,0.95)", "rgba(200,215,240,0.9)");
                // 四隅の聖獣(簡略なシルエット)
                const beast = (x, y, col, lab) => { g.fillStyle = "rgba(255,255,255,0.9)"; g.beginPath(); g.arc(x, y + 6, 14, 0, Math.PI * 2); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); g.fillStyle = "#f8f0d0"; g.fillRect(x - 6, y + 8, 12, 6); g.strokeStyle = "#8a6a30"; g.lineWidth = 0.4; g.strokeRect(x - 6, y + 8, 12, 6); };
                beast(30, 30, "#f4d8b8"); beast(354, 30, "#8a6a40"); beast(30, 120, "#d8a040"); beast(354, 120, "#a87a50");
                g.fillStyle = "#ffffff"; [[22, 28], [38, 28]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x - 6, y, 6, 2.4, -0.5, 0, Math.PI * 2); g.fill(); });
            } },
            { depth: 1, paint(g) {
                const gr = g.createLinearGradient(0, FLOOR, 0, H); gr.addColorStop(0, "#f4f6fc"); gr.addColorStop(1, "#b8c8e4");
                g.fillStyle = gr; g.fillRect(-MARGIN, FLOOR, LW, H - FLOOR);
            } },
        ],
        anim(g, t, ox) {
            // 回る大きな輪
            const cx = 192 + ox(0.1), cy = 80;
            g.save(); g.translate(cx, cy); g.rotate(t * 0.3);
            glow(g, 0, 0, 70, "rgba(255,230,150,0.3)");
            [[5, "rgba(120,80,20,0.7)"], [3, "#f2cc4a"]].forEach(([w, c]) => {
                g.strokeStyle = c; g.lineWidth = w;
                g.beginPath(); g.arc(0, 0, 52, 0, Math.PI * 2); g.stroke();
                g.beginPath(); g.arc(0, 0, 34, 0, Math.PI * 2); g.stroke();
                for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); g.lineTo(Math.cos(a) * 52, Math.sin(a) * 52); g.stroke(); }
            });
            g.fillStyle = "#3a5aa8"; g.font = `bold 9px ${'"Times New Roman", serif'}`; g.textAlign = "center"; g.textBaseline = "middle";
            "TARO".split("").forEach((ch, i) => { const a = (i / 4) * Math.PI * 2 - Math.PI / 2; g.save(); g.translate(Math.cos(a) * 43, Math.sin(a) * 43); g.rotate(a + Math.PI / 2); g.fillText(ch, 0, 0); g.restore(); });
            g.restore();
            for (let i = 0; i < 4; i++) { const x = ((i * 120 + t * (6 + i)) % (W + 140)) - 70; cloud(g, x, 20 + i * 14, 0.4, "rgba(255,255,255,0.8)", "rgba(210,225,245,0.8)"); }
        },
    },
    // XI 正義: 二本の柱と紫の幕の審判の間
    court: {
        layers: [
            { depth: 0, paint(g) { vgrad(g, 0, FLOOR, [[0, "#2a1a2a"], [1, "#4a3048"]]); } },
            { depth: 0.3, paint(g) {
                // 紫の幕
                const gr = g.createLinearGradient(80, 0, 304, 0); gr.addColorStop(0, "#4a1a5a"); gr.addColorStop(0.5, "#7a3a8a"); gr.addColorStop(1, "#4a1a5a");
                g.fillStyle = gr; g.fillRect(80, 20, 224, FLOOR - 20);
                g.strokeStyle = "rgba(20,0,30,0.4)"; g.lineWidth = 0.8; for (let x = 86; x < 304; x += 9) { g.beginPath(); g.moveTo(x, 20); g.quadraticCurveTo(x + 3, 110, x, FLOOR); g.stroke(); }
                g.fillStyle = "#c8a050"; g.fillRect(76, 16, 232, 5);
                // 天秤の紋章
                g.strokeStyle = "#f2cc4a"; g.lineWidth = 1.4;
                g.beginPath(); g.moveTo(192, 40); g.lineTo(192, 76); g.moveTo(172, 46); g.lineTo(212, 46); g.moveTo(172, 46); g.lineTo(166, 60); g.lineTo(178, 60); g.closePath(); g.moveTo(212, 46); g.lineTo(206, 60); g.lineTo(218, 60); g.closePath(); g.stroke();
            } },
            { depth: 0.6, paint(g) {
                column(g, 70, 20, FLOOR, 22, "#a8a8b0", "#5a5a64", "#8a8a94");
                column(g, 314, 20, FLOOR, 22, "#a8a8b0", "#5a5a64", "#8a8a94");
            } },
            { depth: 1, paint(g) { floor(g, "#c8c0c8", "#6a6070", "rgba(40,30,40,0.25)", { tiles: 8, shine: "rgba(255,255,255,0.3)" }); } },
        ],
        anim(g, t, ox) {
            g.save(); g.globalCompositeOperation = "lighter";
            for (let i = 0; i < 14; i++) { const x = 90 + ((i * 41 + Math.sin(t * 0.5 + i) * 10) % 210) + ox(0.3), y = 30 + ((i * 29 + t * 4) % 150); g.fillStyle = `rgba(255,220,160,${0.2 + 0.2 * Math.sin(t * 2 + i)})`; g.beginPath(); g.arc(x, y, 0.6, 0, Math.PI * 2); g.fill(); }
            g.restore();
        },
    },
    // XII 吊られた男: 夜明けの森の生きた木(T 字)と縄
    forest: {
        layers: [
            { depth: 0, paint(g) { vgrad(g, 0, FLOOR, [[0, "#6a88c8"], [0.5, "#e8b8a0"], [1, "#f8e0b8"]]); glow(g, 192, 150, 100, "rgba(255,230,180,0.5)"); } },
            { depth: 0.2, paint(g, rnd) {
                for (let i = 0; i < 14; i++) { const x = -MARGIN + rnd() * LW, h = 50 + rnd() * 40; g.fillStyle = "#4a6a5a"; g.fillRect(x, FLOOR - h, 4 + rnd() * 4, h); g.beginPath(); g.arc(x + 3, FLOOR - h, 12 + rnd() * 6, 0, Math.PI * 2); g.fill(); }
            } },
            { depth: 0.5, paint(g) {
                // T 字の生きた木
                g.fillStyle = "#5a3a20"; g.fillRect(186, 56, 12, FLOOR - 56);
                g.fillRect(140, 52, 104, 10);
                g.fillStyle = "#4a8a3a";
                [[146, 50], [166, 48], [218, 48], [238, 50], [192, 46]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 6, 3, -0.3, 0, Math.PI * 2); g.fill(); });
                g.strokeStyle = "rgba(30,15,5,0.6)"; g.lineWidth = 0.6; g.strokeRect(186, 56, 12, FLOOR - 56); g.strokeRect(140, 52, 104, 10);
            } },
            { depth: 1, paint(g) { floor(g, "#7a8a50", "#3a4a28", "rgba(30,40,10,0.3)", { shine: "rgba(255,230,180,0.3)" }); } },
        ],
        anim(g, t, ox) {
            // 枝から下がる縄(ゆれる)
            const x0 = 226 + ox(0.5), y0 = 62;
            const sw = Math.sin(t * 1.4) * 4;
            g.strokeStyle = "#b8945a"; g.lineWidth = 1.2;
            g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + sw * 0.5, y0 + 30, x0 + sw, y0 + 56); g.stroke();
            g.beginPath(); g.ellipse(x0 + sw, y0 + 60, 3, 4, 0, 0, Math.PI * 2); g.stroke();
            // 木もれ日
            g.save(); g.globalCompositeOperation = "lighter";
            for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(255,240,200,${0.08 + 0.04 * Math.sin(t + i)})`; g.beginPath(); g.moveTo(60 + i * 70, 0); g.lineTo(80 + i * 70, 0); g.lineTo(110 + i * 70, FLOOR); g.lineTo(70 + i * 70, FLOOR); g.fill(); }
            g.restore();
            for (let i = 0; i < 8; i++) { const x = (i * 61 + t * 10) % W, y = (i * 43 + t * 14) % FLOOR; g.fillStyle = "#6a9a3a"; g.beginPath(); g.ellipse(x, y, 1.2, 0.6, t + i, 0, Math.PI * 2); g.fill(); }
        },
    },
    // XIV 節制: 池のほとり、アヤメ、山あいへ続く道と光の冠
    river: {
        layers: [
            { depth: 0, paint(g) {
                vgrad(g, 0, FLOOR, [[0, "#88b0e0"], [0.55, "#c8dcf0"], [1, "#f4ecd8"]]);
                glow(g, 236, 98, 70, "rgba(255,240,190,0.8)");
            } },
            { depth: 0.15, paint(g, rnd) {
                // ふたつの峰と、そのあいだの光の冠
                g.fillStyle = "#8a98b8"; g.beginPath(); g.moveTo(170, FLOOR); g.lineTo(212, 100); g.lineTo(228, 118); g.lineTo(244, 104); g.lineTo(290, FLOOR); g.fill();
                g.strokeStyle = "rgba(40,20,12,0.5)"; g.lineWidth = 0.5; g.stroke();
                g.strokeStyle = "#f2cc4a"; g.lineWidth = 1.4;
                g.beginPath(); g.moveTo(218, 104); g.lineTo(222, 94); g.lineTo(228, 101); g.lineTo(234, 94); g.lineTo(238, 104); g.stroke();
                ridge(g, rnd, 160, 14, 26, "#88a878", "#9ab888");
            } },
            { depth: 0.45, paint(g) {
                // 山へ続く道
                g.fillStyle = "#d8c8a0";
                g.beginPath(); g.moveTo(222, FLOOR); g.quadraticCurveTo(232, 160, 226, 140); g.quadraticCurveTo(222, 128, 228, 120); g.lineTo(231, 120); g.quadraticCurveTo(228, 130, 234, 142); g.quadraticCurveTo(248, 166, 262, FLOOR); g.closePath(); g.fill();
                g.strokeStyle = "rgba(90,70,40,0.35)"; g.lineWidth = 0.4; g.stroke();
                // 池
                const gr = g.createLinearGradient(0, 168, 0, 190); gr.addColorStop(0, "#78b8e8"); gr.addColorStop(1, "#4a88c8");
                g.fillStyle = gr; g.beginPath(); g.ellipse(110, 182, 110, 12, 0, 0, Math.PI * 2); g.fill();
                g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 0.5;
                for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(30 + i * 30, 178 + (i % 3) * 3); g.lineTo(46 + i * 30, 178 + (i % 3) * 3); g.stroke(); }
                // アヤメ
                const iris = (x, y) => {
                    g.strokeStyle = "#4a8a3a"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 14); g.moveTo(x, y); g.quadraticCurveTo(x - 4, y - 8, x - 3, y - 12); g.stroke();
                    g.fillStyle = "#6a58c8"; g.beginPath(); g.ellipse(x - 1.6, y - 15, 1.8, 3, -0.5, 0, Math.PI * 2); g.ellipse(x + 1.6, y - 15, 1.8, 3, 0.5, 0, Math.PI * 2); g.fill();
                    g.fillStyle = "#f2cc4a"; g.beginPath(); g.arc(x, y - 14, 0.8, 0, Math.PI * 2); g.fill();
                };
                [[248, 186], [262, 182], [276, 188], [300, 184], [320, 188], [16, 186], [214, 188]].forEach(([x, y]) => iris(x, y));
            } },
            { depth: 1, paint(g) { floor(g, "#8a9a68", "#4a5a38", "rgba(40,50,10,0.3)", { shine: "rgba(255,250,210,0.3)" }); } },
        ],
        anim(g, t, ox) {
            // 水面のきらめき
            g.save(); g.globalCompositeOperation = "lighter";
            for (let i = 0; i < 10; i++) { const x = 20 + ((i * 37 + t * 6) % 180) + ox(0.45), y = 176 + (i % 4) * 3; g.fillStyle = `rgba(255,255,255,${0.2 + 0.3 * Math.abs(Math.sin(t * 2 + i))})`; g.fillRect(x, y, 3, 0.6); }
            g.restore();
        },
    },
    // XVII 星: 夜の泉、大きな八芒星と七つの星、木にとまるトキ
    starpool: {
        layers: [
            { depth: 0, paint(g, rnd) {
                vgrad(g, 0, FLOOR, [[0, "#0a1438"], [0.6, "#24407a"], [1, "#5a7ab0"]]);
                stars(g, rnd, 160, 160);
            } },
            { depth: 0.15, paint(g, rnd) { ridge(g, rnd, 166, 22, 30, "#3a4a78", "#5a6a98"); } },
            { depth: 0.45, paint(g) {
                // 木と、とまるトキ
                g.fillStyle = "#3a3048"; g.fillRect(320, 110, 6, 72);
                g.fillStyle = "#2a4a3a"; [[323, 104, 18], [310, 116, 12], [336, 114, 12]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); });
                g.fillStyle = "#e8e0d8"; g.beginPath(); g.ellipse(316, 94, 5, 3, -0.3, 0, Math.PI * 2); g.fill();
                g.strokeStyle = "#e8e0d8"; g.lineWidth = 1; g.beginPath(); g.moveTo(312, 92); g.quadraticCurveTo(308, 86, 304, 88); g.stroke();
                g.strokeStyle = "#2a1a1a"; g.beginPath(); g.moveTo(304, 88); g.quadraticCurveTo(300, 89, 298, 93); g.stroke();
                // 泉
                const gr = g.createLinearGradient(0, 170, 0, 192); gr.addColorStop(0, "#5a88d0"); gr.addColorStop(1, "#2a4a90");
                g.fillStyle = gr; g.beginPath(); g.ellipse(150, 184, 130, 11, 0, 0, Math.PI * 2); g.fill();
            } },
            { depth: 1, paint(g) { floor(g, "#4a5a78", "#1a2a40", "rgba(10,20,40,0.35)", { shine: "rgba(180,210,255,0.3)" }); } },
        ],
        anim(g, t, ox) {
            const star = (x, y, r, a) => {
                g.beginPath();
                for (let i = 0; i < 16; i++) { const rr = i % 2 ? r * 0.38 : r; const b = (i / 16) * Math.PI * 2 + a; i ? g.lineTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr) : g.moveTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr); }
                g.closePath(); g.fill();
            };
            const cx = 192 + ox(0.05);
            glow(g, cx, 44, 60, "rgba(255,240,180,0.5)");
            g.fillStyle = "#fff4c0"; star(cx, 44, 16 + Math.sin(t * 2) * 1.2, 0);
            g.fillStyle = "#ffffff"; star(cx, 44, 7, 0);
            [[110, 30], [150, 18], [234, 18], [274, 30], [96, 66], [288, 66], [192, 92]].forEach(([x, y], i) => { g.fillStyle = `rgba(255,250,220,${0.7 + 0.3 * Math.sin(t * 3 + i)})`; star(x + ox(0.05), y, 5, 0); });
            // 泉に注がれる水のきらめき
            g.save(); g.globalCompositeOperation = "lighter";
            for (let i = 0; i < 12; i++) { const x = 40 + ((i * 41 + t * 5) % 220) + ox(0.45), y = 178 + (i % 4) * 3; g.fillStyle = `rgba(200,230,255,${0.2 + 0.3 * Math.abs(Math.sin(t * 2 + i))})`; g.fillRect(x, y, 3, 0.6); }
            g.restore();
        },
    },
    // XIX 太陽: 顔のある大きな太陽、灰色のれんがの壁、ひまわり
    sunwall: {
        layers: [
            { depth: 0, paint(g) {
                vgrad(g, 0, FLOOR, [[0, "#58a8f0"], [0.6, "#98cef8"], [1, "#e8f4fc"]]);
                tarotSun(g, 192, 54, 26, true);
            } },
            { depth: 0.4, paint(g) {
                // れんがの壁
                g.fillStyle = "#a8a4a0"; g.fillRect(-MARGIN, 128, LW, 52);
                g.strokeStyle = "rgba(60,50,40,0.5)"; g.lineWidth = 0.5;
                for (let r = 0; r < 7; r++) { const y = 128 + r * 7.4; g.beginPath(); g.moveTo(-MARGIN, y); g.lineTo(W + MARGIN, y); g.stroke(); for (let x = -MARGIN + (r % 2) * 7; x < W + MARGIN; x += 14) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 7.4); g.stroke(); } }
                g.fillStyle = "#8a8682"; g.fillRect(-MARGIN, 124, LW, 4);
                // ひまわり
                const sf = (x, y, h) => {
                    g.strokeStyle = "#4a8a2a"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, 180); g.lineTo(x, y); g.stroke();
                    g.fillStyle = "#5a9a3a"; g.beginPath(); g.ellipse(x - 4, y + h * 0.5, 4, 1.6, 0.5, 0, Math.PI * 2); g.fill();
                    g.fillStyle = "#ffd020";
                    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(a) * 4.4, y + Math.sin(a) * 4.4, 2.6, 1.1, a, 0, Math.PI * 2); g.fill(); }
                    g.fillStyle = "#6a3a14"; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
                };
                [[30, 116], [70, 110], [116, 118], [270, 116], [312, 108], [352, 118]].forEach(([x, y]) => sf(x, y, 40));
            } },
            { depth: 1, paint(g) { floor(g, "#c8b078", "#7a6038", "rgba(60,40,10,0.3)", { shine: "rgba(255,250,210,0.4)" }); } },
        ],
        anim(g, t, ox) {
            g.save(); g.globalCompositeOperation = "lighter";
            for (let i = 0; i < 12; i++) {
                const a = (i / 12) * Math.PI * 2 + t * 0.15;
                g.strokeStyle = "rgba(255,245,200,0.07)"; g.lineWidth = 10;
                g.beginPath(); g.moveTo(192 + ox(0), 54); g.lineTo(192 + ox(0) + Math.cos(a) * 300, 54 + Math.sin(a) * 300); g.stroke();
            }
            g.restore();
        },
    },
    // XX 審判: 雲間からラッパを吹く天使の光、氷の山、棺の浮かぶ海
    doomsday: {
        layers: [
            { depth: 0, paint(g) { vgrad(g, 0, FLOOR, [[0, "#5a7aa8"], [0.5, "#a8bcd8"], [1, "#d8e0ec"]]); } },
            { depth: 0.15, paint(g, rnd) { ridge(g, rnd, 150, 46, 28, "#d8e4f4", "#98a8c8", { snow: "#ffffff", sharp: true }); } },
            { depth: 0.35, paint(g, rnd) {
                for (let i = 0; i < 9; i++) cloud(g, 40 + rnd() * 300, 30 + rnd() * 22, 0.7 + rnd() * 0.5, "rgba(250,250,255,0.95)", "rgba(190,200,225,0.9)");
                // 海
                const gr = g.createLinearGradient(0, 160, 0, 190); gr.addColorStop(0, "#5a7898"); gr.addColorStop(1, "#3a5070");
                g.fillStyle = gr; g.fillRect(-MARGIN, 160, LW, 30);
                // 開いた棺と、起き上がる人々
                const cof = (x, y) => {
                    g.fillStyle = "#5a3a24"; g.strokeStyle = "rgba(30,15,5,0.7)"; g.lineWidth = 0.5;
                    g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.lineTo(x + 7, y + 5); g.lineTo(x - 7, y + 5); g.closePath(); g.fill(); g.stroke();
                    g.fillStyle = "#a8a4b0"; g.beginPath(); g.ellipse(x, y - 6, 2, 6, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(x, y - 13, 2, 0, Math.PI * 2); g.fill();
                    g.strokeStyle = "#a8a4b0"; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 1, y - 9); g.lineTo(x - 5, y - 15); g.moveTo(x + 1, y - 9); g.lineTo(x + 5, y - 15); g.stroke();
                };
                [[60, 172], [150, 168], [240, 174], [330, 170]].forEach(([x, y]) => cof(x, y));
            } },
            { depth: 1, paint(g) { floor(g, "#8a98a8", "#4a5868", "rgba(20,30,40,0.3)", { shine: "rgba(230,240,255,0.3)" }); } },
        ],
        anim(g, t, ox) {
            // 雲間の光とラッパの響き
            const cx = 192 + ox(0.35);
            g.save(); g.globalCompositeOperation = "lighter";
            for (let i = 0; i < 10; i++) {
                const a = Math.PI / 2 + (i - 4.5) * 0.16 + Math.sin(t * 0.6) * 0.03;
                g.strokeStyle = "rgba(255,250,220,0.1)"; g.lineWidth = 7;
                g.beginPath(); g.moveTo(cx, 46); g.lineTo(cx + Math.cos(a) * 240, 46 + Math.sin(a) * 240); g.stroke();
            }
            for (let i = 0; i < 3; i++) {
                const k = ((t * 0.5 + i / 3) % 1);
                g.strokeStyle = `rgba(255,240,200,${0.25 * (1 - k)})`; g.lineWidth = 1.2;
                g.beginPath(); g.ellipse(cx, 48, 10 + k * 70, 3 + k * 20, 0, 0, Math.PI); g.stroke();
            }
            g.restore();
            // 金のラッパ
            g.save(); g.translate(cx, 44);
            g.strokeStyle = "#c8a040"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-14, -4); g.lineTo(0, 2); g.stroke();
            g.fillStyle = "#f2cc4a"; g.beginPath(); g.moveTo(-1, 0); g.lineTo(5, -1); g.lineTo(5, 6); g.closePath(); g.fill();
            g.fillStyle = "#fbfaf6"; g.fillRect(-10, -1, 6, 6); g.fillStyle = "#d83038"; g.fillRect(-7.5, -1, 1, 6); g.fillRect(-10, 1.5, 6, 1);
            g.restore();
        },
    },
    // XXI 世界: 宇宙に浮かぶ大きな月桂の環と、四隅の聖獣
    wreath: {
        layers: [
            { depth: 0, paint(g, rnd) {
                vgrad(g, 0, FLOOR, [[0, "#140a30"], [0.6, "#3a2468"], [1, "#6a4a98"]]);
                stars(g, rnd, 200, FLOOR);
            } },
            { depth: 0.2, paint(g, rnd) {
                for (let i = 0; i < 6; i++) cloud(g, -MARGIN + rnd() * LW, 160 + rnd() * 24, 0.6 + rnd() * 0.5, "rgba(200,180,240,0.6)", "rgba(120,100,170,0.6)");
                // 四隅の聖獣(雲に乗った天使・鷲・牛・獅子の頭)
                const beast = (x, y, col, kind) => {
                    cloud(g, x - 12, y + 10, 0.55, "rgba(240,235,255,0.9)", "rgba(170,150,210,0.9)");
                    g.fillStyle = col; g.strokeStyle = "rgba(40,20,30,0.6)"; g.lineWidth = 0.5;
                    if (kind === "lion") { g.fillStyle = "#c87820"; g.beginPath(); g.arc(x, y, 8.5, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = col; }
                    if (kind === "eagle") { g.beginPath(); g.moveTo(x - 6, y - 4); g.lineTo(x + 4, y - 3); g.lineTo(x + 9, y + 1); g.lineTo(x + 4, y + 2); g.lineTo(x - 6, y + 5); g.closePath(); g.fill(); g.stroke(); }
                    else { g.beginPath(); g.arc(x, y, kind === "bull" ? 6.5 : 6, 0, Math.PI * 2); g.fill(); g.stroke(); }
                    if (kind === "angel") { g.fillStyle = "#f2cc4a"; g.beginPath(); g.arc(x, y - 3, 6.4, Math.PI, Math.PI * 2); g.fill(); g.fillStyle = "#ffffff"; g.beginPath(); g.ellipse(x - 9, y + 2, 6, 2.4, -0.5, 0, Math.PI * 2); g.ellipse(x + 9, y + 2, 6, 2.4, 0.5, 0, Math.PI * 2); g.fill(); }
                    if (kind === "bull") { g.strokeStyle = "#f4ecd8"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 4, y - 4); g.quadraticCurveTo(x - 9, y - 8, x - 7, y - 12); g.moveTo(x + 4, y - 4); g.quadraticCurveTo(x + 9, y - 8, x + 7, y - 12); g.stroke(); }
                    g.fillStyle = "#24140e"; [[-2, -1], [2, -1]].forEach(([dx, dy]) => { g.beginPath(); g.arc(x + dx, y + dy, 0.6, 0, Math.PI * 2); g.fill(); });
                };
                beast(34, 58, "#f4d8b8", "angel"); beast(350, 58, "#a87a40", "eagle"); beast(34, 140, "#a87a50", "bull"); beast(350, 140, "#e8b048", "lion");
            } },
            { depth: 1, paint(g) { floor(g, "#6a5a90", "#2a1a48", "rgba(20,10,40,0.35)", { shine: "rgba(220,200,255,0.3)" }); } },
        ],
        anim(g, t, ox) {
            const cx = 192 + ox(0.1), cy = 90;
            glow(g, cx, cy, 90, "rgba(200,170,255,0.25)");
            g.save(); g.translate(cx, cy);
            g.strokeStyle = "#1a3a14"; g.lineWidth = 6; g.beginPath(); g.ellipse(0, 0, 46, 72, 0, 0, Math.PI * 2); g.stroke();
            g.strokeStyle = "#4a8a3a"; g.lineWidth = 3.6; g.stroke();
            g.fillStyle = "#7aba4a";
            for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2 + t * 0.05; g.beginPath(); g.ellipse(Math.cos(a) * 46, Math.sin(a) * 72, 4, 1.6, a + 0.8 + (i % 2) * 1.4, 0, Math.PI * 2); g.fill(); }
            g.fillStyle = "#d83848";
            [[0, -72], [0, 72]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x - 8, y - 4); g.lineTo(x + 8, y + 4); g.lineTo(x + 8, y - 4); g.lineTo(x - 8, y + 4); g.closePath(); g.fill(); });
            g.restore();
            for (let i = 0; i < 10; i++) { const a = t * 0.4 + i * 0.63; g.fillStyle = `rgba(255,240,255,${0.4 + 0.4 * Math.sin(t * 3 + i)})`; g.beginPath(); g.arc(cx + Math.cos(a) * 54, cy + Math.sin(a) * 80, 0.8, 0, Math.PI * 2); g.fill(); }
        },
    },
};

export const STAGE_OF = { fool: "cliff", magician: "altar", strength: "arena", death: "grave", tower: "tower", priestess: "temple", empress: "garden", emperor: "throne", chariot: "city", devil: "hell", moon: "moonland", hierophant: "cathedral", lovers: "eden", hermit: "peak", wheel: "heaven", justice: "court", hanged: "forest", temperance: "river", star: "starpool", sun: "sunwall", judgement: "doomsday", world: "wreath", final: "cosmos" };

const cache = new Map(); // 高解像度の層(最近使った順。古いものから捨てる)
const CACHE_MAX = 3;
const thumbs = {};
function paintLayers(id, k) {
    const def = STAGES[id] || STAGES.cosmos;
    const rnd = seededRandom(id.length * 977 + id.charCodeAt(0));
    const rnd2 = seededRandom(id.length * 131 + id.charCodeAt(1 % id.length) * 7 + 3); // 仕上げ用(絵の乱数とは別)
    let haze = null;
    return def.layers.map((L, i) => {
        const [c, g] = layerCanvas(k);
        L.paint(g, rnd);
        if (i === 0) haze = sampleHaze(c, k);
        finish(g, L.depth, haze, rnd2);
        return { canvas: c, depth: L.depth };
    });
}
// 空の地平あたりの色(遠くの層をこの色に溶け込ませる)
function sampleHaze(c, k) {
    try {
        const d = c.getContext("2d").getImageData(Math.round((MARGIN + W / 2) * k), Math.round((FLOOR - 24) * k), 1, 1).data;
        return [d[0], d[1], d[2]];
    } catch { return [180, 170, 160]; }
}
/** 全ステージ共通の仕上げ: 空気遠近(遠い層ほど空の色に溶ける)・筆のタッチ・地面の粒と地平の霞 */
function finish(g, depth, haze, rnd) {
    const hz = haze || [180, 170, 160];
    const rgba = (a) => `rgba(${hz[0]},${hz[1]},${hz[2]},${a})`;
    g.save();
    g.globalCompositeOperation = "source-atop"; // 描かれたところにだけかける
    if (depth > 0.02 && depth < 0.98) {
        // 空気遠近: 下(ふもと)ほど霞む
        const a = (1 - depth) * 0.42;
        const gr = g.createLinearGradient(0, 60, 0, FLOOR);
        gr.addColorStop(0, rgba(a * 0.5)); gr.addColorStop(1, rgba(a));
        g.fillStyle = gr; g.fillRect(-MARGIN, 0, LW, H);
    }
    if (depth > 0.02) {
        // 筆のタッチ(短い斜めの筆跡の明暗)
        const n = depth >= 0.98 ? 700 : 900;
        for (let i = 0; i < n; i++) {
            const x = -MARGIN + rnd() * LW, y = rnd() * H;
            const len = 1.5 + rnd() * 3.5, ang = -0.5 + rnd() * 0.35;
            g.strokeStyle = rnd() < 0.5 ? `rgba(255,248,230,${0.05 + rnd() * 0.06})` : `rgba(20,10,5,${0.05 + rnd() * 0.07})`;
            g.lineWidth = 0.3 + rnd() * 0.6;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
        }
    }
    if (depth >= 0.98) {
        // 地面の粒(小石・草の点)と、奥の地平の霞
        for (let i = 0; i < 520; i++) {
            const y = FLOOR + Math.pow(rnd(), 1.6) * (H - FLOOR), x = -MARGIN + rnd() * LW;
            const r = (0.15 + rnd() * 0.45) * (0.6 + (y - FLOOR) / (H - FLOOR));
            g.fillStyle = rnd() < 0.55 ? `rgba(15,8,4,${0.12 + rnd() * 0.15})` : `rgba(255,245,220,${0.08 + rnd() * 0.12})`;
            g.beginPath(); g.ellipse(x, y, r * 1.6, r * 0.7, 0, 0, Math.PI * 2); g.fill();
        }
        const fg = g.createLinearGradient(0, FLOOR, 0, FLOOR + 7);
        fg.addColorStop(0, rgba(0.35)); fg.addColorStop(1, rgba(0));
        g.fillStyle = fg; g.fillRect(-MARGIN, FLOOR, LW, 7);
        // 手前ほど暗く(画面の下端を締める)
        const bg2 = g.createLinearGradient(0, H - 10, 0, H);
        bg2.addColorStop(0, "rgba(0,0,0,0)"); bg2.addColorStop(1, "rgba(0,0,0,0.3)");
        g.fillStyle = bg2; g.fillRect(-MARGIN, H - 10, LW, 10);
    }
    g.restore();
}
/** カード・メニュー用の小さな静止画(カメラ中央、動く部分なし) */
export function stageThumb(id) {
    if (thumbs[id]) return thumbs[id];
    const layers = paintLayers(id, THUMB);
    const still = document.createElement("canvas");
    still.width = W * THUMB; still.height = H * THUMB;
    const sg = still.getContext("2d");
    layers.forEach((L) => sg.drawImage(L.canvas, MARGIN * THUMB, 0, W * THUMB, H * THUMB, 0, 0, W * THUMB, H * THUMB));
    return (thumbs[id] = still);
}
export function makeStage(id) {
    if (cache.has(id)) { const st = cache.get(id); cache.delete(id); cache.set(id, st); return st; }
    const def = STAGES[id] || STAGES.cosmos;
    const layers = paintLayers(id, S);
    const st = {
        /** 層をずらして描く。cam: -1(左寄り)〜1(右寄り) */
        draw(ctx, t, cam = 0, info = {}) {
            const ox = (depth) => -cam * MARGIN * 0.9 * depth;
            layers.forEach((L) => ctx.drawImage(L.canvas, -MARGIN + ox(L.depth), 0, LW, H));
            def.anim?.(ctx, t, ox, info);
        },
    };
    cache.set(id, st);
    while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return st;
}
