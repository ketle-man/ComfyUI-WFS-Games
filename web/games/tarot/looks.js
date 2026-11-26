/**
 * TAROT HEART のキャラの見た目(アニメ調): 体格・色・髪・服・顔・武器
 * 座標は puppet.js の joints() と同じ(右向き、足もとが原点、y は上がマイナス)。
 * bodyPt(J, base, fx, uy): 胴の向きに沿った点 / headPt(J, fx, uy): 頭の向きに沿った点
 * J.sw: 揺れ(-1〜1、動きと逆向きになびく)、J.tm: 時刻
 */
import { limb, ball, ellipse, blob, line, curve, spot, detail, face, along, headPt, bodyPt, shade, mix, isLinePass } from "./puppet.js";

const BASE = { torso: 20, neck: 3, headR: 6, upper: 11, fore: 11, thigh: 14, shin: 14, armW: 4.4, legW: 5.6, torsoW: 10 };
const scaled = (k, extra = {}) => {
    const o = {};
    for (const [key, v] of Object.entries(BASE)) o[key] = v * k;
    return { ...o, ...extra };
};

// 胴(肩幅 sw、胸の張り chest、腰 ww、尻 hw)
function torsoForm(ctx, J, { sw = 5, chest = 1, ww = 3.8, hw = 4.6, len = 20 }, col, d) {
    const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
    blob(ctx, [
        S(-sw, 1.2), S(sw * 0.7, 1.4), S(sw + chest, -3.5), S(ww + chest * 0.4, -len * 0.55),
        S(ww, -len * 0.75), S(hw, -len - 0.5), S(-hw, -len - 0.5), S(-ww - 0.4, -len * 0.62), S(-sw * 1.05, -len * 0.25),
    ], col, { d: d ?? 1.4 });
}
// すそ・スカート(腰から下へ広がる。脚の開きに合わせて揺れる)
function skirtForm(ctx, J, { top = 4.6, bottom = 8, len = 9, jag = 0, flare = 0, trim = null, motif = null }, col, pose) {
    const H = (fx, down) => [J.hip[0] + fx, J.hip[1] + down];
    const pts = [H(-top, -2.4), H(top, -2.4)];
    const n = 6;
    if (len >= 15) {
        // 長いすそは足に合わせて広がる: 各足を腰から len ぶん覆い、上がった足からは下へ垂れる
        const sway = (J.cs ?? J.sw ?? 0) * 1.5;
        const anchor = (knee, foot, thighA) => {
            const down = Math.max(0, Math.cos((thighA * Math.PI) / 180));
            const dist = len * (0.4 + 0.6 * down);
            const t1 = Math.hypot(knee[0] - J.hip[0], knee[1] - J.hip[1]);
            let p;
            if (dist <= t1) { const k = dist / t1; p = [J.hip[0] + (knee[0] - J.hip[0]) * k, J.hip[1] + (knee[1] - J.hip[1]) * k]; }
            else { const t2 = Math.hypot(foot[0] - knee[0], foot[1] - knee[1]) || 1; const k = Math.min(1, (dist - t1) / t2); p = [knee[0] + (foot[0] - knee[0]) * k, knee[1] + (foot[1] - knee[1]) * k]; }
            const minY = J.hip[1] + len * 0.72;
            if (p[1] < minY) p = [J.hip[0] + (p[0] - J.hip[0]) * 0.8, minY]; // 上がった足: 布は下へ垂れる
            return p;
        };
        const A = [anchor(J.fKnee, J.fFoot, J.fThighA), anchor(J.bKnee, J.bFoot, J.bThighA)];
        const floorY = Math.max(J.fFoot[1], J.bFoot[1]) + 0.3;
        const fr = A[0][0] >= A[1][0] ? A[0] : A[1], bk = A[0][0] >= A[1][0] ? A[1] : A[0];
        const sk = Math.min(1, bottom / 7); // 内側の重ねすそは狭く
        const fx = Math.max(bottom, (fr[0] - J.hip[0] + 3.5) * sk) + flare * 0.5 + sway;
        const bx = -Math.max(bottom, (J.hip[0] - bk[0] + 3.5) * sk) - flare * 0.5 + sway;
        const fy = Math.min(floorY, Math.max(fr[1], J.hip[1] + len * 0.72)) - J.hip[1];
        const by = Math.min(floorY, Math.max(bk[1], J.hip[1] + len * 0.72)) - J.hip[1];
        for (let i = 0; i <= n; i++) {
            const k = i / n;
            const x = fx + (bx - fx) * k;
            const y = Math.min(floorY - J.hip[1], fy + (by - fy) * k + (jag && i % 2 ? -jag : 0) + Math.sin(k * Math.PI) * 0.8);
            pts.push(H(x, y));
        }
        // 手前の布: 手前の足を描いたあと(puppet.js drawParts が J.drape を呼ぶ)、足の上に重ねる一枚
        if (J.drape) {
            const af = A[0];
            J.drape.push(() => {
                const ay = Math.min(floorY, Math.max(af[1], J.hip[1] + len * 0.72)) - J.hip[1];
                const x1 = Math.max(af[0] - J.hip[0] + 3.5 * sk, top * 0.6) + flare * 0.5 + sway; // 前の縁
                const x0 = Math.min(af[0] - J.hip[0] - 4.2 * sk, -top * 0.2) + sway; // 後ろの縁(ひだ)
                const dp = [H(-top * 0.3, 0.6), H(top * 0.95, 0.2)]; // 上端は腰の少し下(帯や腰の飾りを隠さない)
                const m = 4;
                for (let i = 0; i <= m; i++) {
                    const k = i / m;
                    dp.push(H(x1 + (x0 - x1) * k, Math.min(floorY - J.hip[1], ay + (jag && i % 2 ? -jag : 0) + Math.sin(k * Math.PI) * 0.6)));
                }
                blob(ctx, dp, col, { smooth: false, d: 1.1, noOutline: true });
                const dh = dp.slice(2);
                // 縁取り(上端は描かず、すそと一続きに見せる)
                // 外側の布: 前の縁とすそは墨の輪郭、腰へ戻る後ろの縁はひだの細線。内側の重ねすそはすべて細線
                const inner = sk < 0.75;
                const soft = shade(col, 0.5);
                detail(ctx, (g) => {
                    g.lineJoin = "round"; g.lineCap = "round";
                    g.strokeStyle = inner ? soft : "#24140e"; g.lineWidth = inner ? 0.3 : 0.5;
                    g.beginPath(); g.moveTo(dp[1][0], dp[1][1]); dh.forEach((q) => g.lineTo(q[0], q[1])); g.stroke();
                    g.strokeStyle = soft; g.lineWidth = 0.3;
                    const last = dh[dh.length - 1];
                    g.beginPath(); g.moveTo(last[0], last[1]); g.quadraticCurveTo((last[0] + dp[0][0]) / 2 - 0.8, (last[1] + dp[0][1]) / 2, dp[0][0], dp[0][1]); g.stroke();
                });
                if (trim) {
                    detail(ctx, (g) => {
                        g.strokeStyle = trim; g.lineWidth = 0.75; g.lineJoin = "round";
                        g.beginPath(); dh.forEach((q, i) => (i ? g.lineTo(q[0], q[1] - 0.9) : g.moveTo(q[0], q[1] - 0.9))); g.stroke();
                    });
                }
                if (motif) for (let i = 1; i < dh.length - 1; i++) motif(ctx, [dh[i][0], dh[i][1] - 3.2], i);
                // 足の形に沿うひだ
                detail(ctx, (g) => {
                    g.strokeStyle = shade(col, 0.55); g.globalAlpha = 0.55; g.lineWidth = 0.3;
                    const q = dh[2];
                    g.beginPath(); g.moveTo(J.hip[0] + 1, J.hip[1] + 1); g.quadraticCurveTo((J.hip[0] + q[0]) / 2 + 1, (J.hip[1] + q[1]) / 2, q[0], q[1] - 0.6); g.stroke();
                });
            });
        }
    } else {
        const sway = (J.fKnee[0] - J.bKnee[0]) * 0.22 + (J.cs ?? J.sw ?? 0) * 1.5;
        for (let i = 0; i <= n; i++) {
            const k = i / n;
            const x = bottom - k * bottom * 2 + sway + (k - 0.5) * flare;
            const y = len + (jag && i % 2 ? -jag : 0) + Math.sin(k * Math.PI) * 0.8;
            pts.push(H(x, y));
        }
    }
    blob(ctx, pts, col, { smooth: !jag, d: 1.3 });
    const hem = pts.slice(2);
    if (trim) {
        // すその金の縁取り
        detail(ctx, (g) => {
            g.strokeStyle = trim; g.lineWidth = 0.75; g.lineJoin = "round";
            g.beginPath(); hem.forEach((q, i) => (i ? g.lineTo(q[0], q[1] - 0.9) : g.moveTo(q[0], q[1] - 0.9))); g.stroke();
            g.strokeStyle = shade(trim, 0.6); g.lineWidth = 0.3;
            g.beginPath(); hem.forEach((q, i) => (i ? g.lineTo(q[0], q[1] - 1.9) : g.moveTo(q[0], q[1] - 1.9))); g.stroke();
        });
    }
    if (motif) for (let i = 1; i < hem.length - 1; i++) motif(ctx, [hem[i][0], hem[i][1] - 3.2], i);
    // ひだ
    detail(ctx, (g) => {
        g.strokeStyle = shade(col, 0.55); g.globalAlpha = 0.55; g.lineWidth = 0.3;
        for (let i = 1; i < hem.length - 1; i += 2) { const q = hem[i]; g.beginPath(); g.moveTo(J.hip[0] + (q[0] - J.hip[0]) * 0.35, J.hip[1] + 1); g.quadraticCurveTo(q[0] * 0.5 + J.hip[0] * 0.5 + 0.6, (q[1] + J.hip[1]) / 2, q[0], q[1] - 0.6); g.stroke(); }
    });
}
// 髪の束(根元 root から 角度 deg 方向へ長さ len、太さ w)。揺れ sw を足す
function lock(ctx, root, deg, len, w, col, J, k = 1) {
    const sway = (J.cs ?? J.sw ?? 0) * 18 * k + Math.sin(J.tm * 3 + root[0]) * 3 * k;
    const mid = along(root, deg + sway * 0.5, len * 0.55);
    const tip = along(root, deg + sway, len);
    blob(ctx, [along(root, deg - 90, w / 2), along(mid, deg - 90 + sway * 0.3, w * 0.4), tip, along(mid, deg + 90 + sway * 0.3, w * 0.4), along(root, deg + 90, w / 2)], col, { d: 0.9 });
}
// 髪の筋(毛流れの線)
function strands(ctx, J, list, col) {
    detail(ctx, (g) => {
        g.strokeStyle = col; g.lineWidth = 0.28; g.globalAlpha = 0.7; g.lineCap = "round";
        for (const [a, c, b] of list) { const A = headPt(J, ...a), C = headPt(J, ...c), B = headPt(J, ...b); g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(C[0], C[1], B[0], B[1]); g.stroke(); }
        g.strokeStyle = "#ffffff"; g.globalAlpha = 0.35; g.lineWidth = 0.45;
        const [a, c, b] = list[0]; const A = headPt(J, a[0] + 0.6, a[1] - 0.6), C = headPt(J, c[0] + 0.6, c[1] - 0.6), B = headPt(J, b[0] + 0.6, b[1] - 0.6);
        g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(C[0], C[1], B[0], B[1]); g.stroke();
    });
}
// 髪のつや(アニメ調の「天使の輪」)。前髪の blob の直後に呼ぶ(帽子などはこのあとに描かれて上に重なる)
function hairShine(ctx, J, col) {
    detail(ctx, (g) => {
        const P = (fx, uy) => headPt(J, fx, uy);
        g.lineCap = "round";
        const arc = [[-5.2, 3.6], [-3.6, 5.2], [-1.4, 6.1], [1, 6.2], [3.2, 5.5], [4.6, 4.4]];
        const hl = mix(col, "#ffffff", 0.6);
        // 途切れ途切れの白い帯
        for (let i = 0; i < arc.length - 1; i++) {
            if (i === 2) continue;
            const a = P(...arc[i]), b = P(...arc[i + 1]);
            g.strokeStyle = hl; g.globalAlpha = i === 1 || i === 3 ? 0.75 : 0.45; g.lineWidth = i === 1 || i === 3 ? 0.85 : 0.55;
            g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        }
        // 毛先側のやわらかい陰
        g.globalAlpha = 0.25; g.strokeStyle = shade(col, 0.6); g.lineWidth = 0.9;
        const c1 = P(-4.6, 1.8), c2 = P(0, 3.4), c3 = P(4.4, 2.2);
        g.beginPath(); g.moveTo(c1[0], c1[1]); g.quadraticCurveTo(c2[0], c2[1], c3[0], c3[1]); g.stroke();
    });
}
// 小さなバラ(白・赤)。花びらの渦
function rose(ctx, p, r, col) {
    ball(ctx, p, r, col, r * 0.3);
    detail(ctx, (g) => {
        g.strokeStyle = shade(col, 0.6); g.lineWidth = 0.22;
        g.beginPath(); g.arc(p[0], p[1], r * 0.62, 0.3, 4.6); g.stroke();
        g.beginPath(); g.arc(p[0] + 0.1, p[1], r * 0.3, 2.2, 7.4); g.stroke();
    });
}
function leaf(ctx, p, deg, len, col = "#4a9a3a") {
    const tip = along(p, deg, len);
    blob(ctx, [p, along(along(p, deg, len * 0.5), deg + 90, len * 0.3), tip, along(along(p, deg, len * 0.5), deg - 90, len * 0.3)], col, { d: 0.3, hi: false });
}
// 光る ∞(レムニスケート)
function lemniscate(ctx, p, k, col) {
    detail(ctx, (g) => {
        g.globalCompositeOperation = "lighter";
        const grd = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], 7 * k);
        grd.addColorStop(0, "rgba(255,230,120,0.5)"); grd.addColorStop(1, "rgba(255,200,80,0)");
        g.fillStyle = grd; g.beginPath(); g.arc(p[0], p[1], 7 * k, 0, Math.PI * 2); g.fill();
        g.globalCompositeOperation = "source-over";
        g.beginPath(); g.ellipse(p[0] - 2.4 * k, p[1], 2.4 * k, 1.5 * k, 0, 0, Math.PI * 2); g.ellipse(p[0] + 2.4 * k, p[1], 2.4 * k, 1.5 * k, 0, 0, Math.PI * 2);
        g.strokeStyle = "#3a2410"; g.lineWidth = 1.5 * k; g.stroke();
        g.strokeStyle = col; g.lineWidth = 0.85 * k; g.stroke();
        g.strokeStyle = "#fff8d0"; g.lineWidth = 0.3 * k; g.stroke();
    });
}
// 布の上の金の縁取り線(胴の前後の線)
function trimLine(ctx, pts, col, w = 0.6) {
    detail(ctx, (g) => {
        g.strokeStyle = col; g.lineWidth = w; g.lineJoin = "round"; g.lineCap = "round";
        g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke();
    });
}

// 布のなびき(マント)。肩 a から下へ、幅・長さ・ぎざぎざ
function cape(ctx, J, { a, len, w, jag = 0 }, col) {
    // 肩 a から裾へ広がる外套(前の縁は体に隠れ、背中側が見える)。
    // J.cs: ばねで遅れて追う揺れ(マイナス = 前へ進んでいて後ろへたなびく) / J.cl: 落下で浮き上がる量 / J.tm: 時刻
    const s = J.cs ?? J.sw ?? 0, lift = Math.max(0, J.cl || 0), t = J.tm || 0;
    const back = Math.max(0, -s);
    const stream = back * len * 0.5 + lift * len * 0.35;               // 後ろへ流れる量
    const L = len * (1 - Math.min(0.3, back * 0.18 + lift * 0.25));     // 流れるほど縦は短く
    const amp = 0.9 + back * 2.6 + lift * 1.6;                           // 波の大きさ
    // v: 肩(0)→すそ(1)、k: 後ろの縁(0)→前の縁(1)
    const P = (v, k) => {
        const x0 = (a[0] - 3 + 5 * k) * (1 - v) + (a[0] - 3 - w + (w + 1) * k) * v;
        const wave = Math.sin(t * 3.6 - v * 5.2 + k * 2.4) * amp * v;
        const x = x0 + s * 9 * Math.pow(v, 1.1) * (1 - 0.35 * k) - stream * Math.pow(v, 1.6) * (1 - 0.25 * k) + wave * 0.7;
        // 流れるときは後ろの縁ほど持ち上がり、扇のように広がる
        const y = a[1] + L * v - k * len * 0.08 * v - lift * len * 0.18 * v * v - back * len * 0.26 * Math.pow(v, 1.5) * (1 - k) + wave * 0.35 * (1 - k * 0.5);
        return [x, y];
    };
    const pts = [[a[0] + 2, a[1] - 1], [a[0] - 3, a[1] - 1.5]];
    for (let i = 1; i <= 4; i++) pts.push(P(i / 5, 0));                // 後ろの縁
    const n = 8;
    for (let i = 0; i <= n; i++) {                                      // すそ(波打つ)
        const k = i / n;
        const q = P(1, k);
        pts.push([q[0], q[1] + Math.sin(t * 4.4 + k * 7) * 0.7 * (1 + back) - (jag && i % 2 ? jag : 0)]);
    }
    for (let i = 4; i >= 2; i--) pts.push(P(i / 5, 1));                // 前の縁(体に隠れる側)
    blob(ctx, pts, col, { smooth: !jag, d: 1.6 });
    // ひだ(暗い谷と明るい山)と、すそから覗く裏地
    detail(ctx, (g) => {
        g.lineCap = "round"; g.lineJoin = "round";
        [0.22, 0.48, 0.74].forEach((k) => {
            const line2 = (dk, col2, lw, al) => {
                g.strokeStyle = col2; g.lineWidth = lw; g.globalAlpha = al;
                g.beginPath();
                for (let i = 0; i <= 10; i++) { const v = 0.12 + (i / 10) * 0.84; const q = P(v, k + dk); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }
                g.stroke();
            };
            line2(0, shade(col, 0.55), 0.4, 0.6);
            line2(0.07, mix(col, "#ffffff", 0.35), 0.55, 0.35);
        });
        g.globalAlpha = 0.7; g.strokeStyle = shade(col, 1.35); g.lineWidth = 0.8;
        g.beginPath();
        for (let i = 0; i <= n; i++) { const k = i / n; const q = P(0.97, k); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }
        g.stroke();
    });
    return P; // 模様をマントの上に置くための位置関数(v: 肩→すそ、k: 後ろ→前)
}

export const LOOKS = {
    // 0 愚者: 旅の若者ノア。羽根つきの赤い帽子、花模様のオレンジのチュニック、白い袖、黄色い靴、杖
    fool: {
        body: scaled(1, { armW: 4.0, legW: 5.0 }),
        col: {
            skin: "#f6d2b0", hair: "#f6d264", cloth: "#ec9a3a", sleeve: "#f6f0e2", pants: "#efe8d4", boots: "#f0c440", shoes: "#d8a028",
            glove: "#f6d2b0", accent: "#d83c3c", wood: "#8a5a30", flower: "#fbfbfb", feather: "#4cb84a", eye: "#2c8c8a", belt: "#7a4a28",
        },
        drawBack(ctx, J, c, pose) {
            this.drawWeaponBehind?.(ctx, J, c, pose);
            lock(ctx, headPt(J, -4, 1), -28, 9, 4, c.hair, J);
            lock(ctx, headPt(J, -5, -2), -15, 7, 3, shade(c.hair, 0.92), J);
        },
        // 杖の後ろ側(肩越し)と、その先に下げた旅の包み — 体より奥(ドット絵では絵の後ろに重ねる)
        drawWeaponBehind(ctx, J, c, pose) {
            if (!pose?.noW) {
                const a = J.weaponA - 90;
                const bot = along(J.fHand, a + 180, 15);
                limb(ctx, bot, J.fHand, 1.8, 2.0, c.wood, 0.6);
                const knot = along(bot, a, 1.2);
                const sway = Math.sin(J.tm * 3) * 0.8 + (J.cs ?? J.sw ?? 0) * 2;
                blob(ctx, [[knot[0] - 1, knot[1]], [knot[0] + 1.2, knot[1]], [knot[0] + 4 + sway, knot[1] + 4], [knot[0] + 2.4 + sway, knot[1] + 8.5], [knot[0] - 2.6 + sway, knot[1] + 8], [knot[0] - 3.4 + sway, knot[1] + 4]], "#a84830", { d: 1 });
                detail(ctx, (g) => { g.fillStyle = "#f2cc4a"; [[0, 4], [1.6, 6.4], [-1.4, 6.6]].forEach(([dx, dy]) => { g.beginPath(); g.arc(knot[0] + dx + sway, knot[1] + dy, 0.45, 0, Math.PI * 2); g.fill(); }); });
            }
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.6, chest: 0.6, ww: 3.6, hw: 4.6 }, c.cloth);
            skirtForm(ctx, J, { top: 4.8, bottom: 6.5, len: 8, jag: 1.4, trim: "#f2cc4a" }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            limb(ctx, S(-4.6, -17.5), S(4.8, -17.5), 2.0, 2.0, c.belt, 0.5);
            ball(ctx, S(3.2, -18.4), 1.5, "#c8a050", 0.4);
            // チュニックの円の模様(輪の中に花)
            detail(ctx, (g) => {
                [[-2.6, -4.5], [2.8, -9], [-1.6, -14.5], [3.4, -16]].forEach(([fx, uy]) => {
                    const p = S(fx, uy);
                    g.strokeStyle = "#a8481c"; g.lineWidth = 0.35; g.globalAlpha = 0.85;
                    g.beginPath(); g.arc(p[0], p[1], 1.9, 0, Math.PI * 2); g.stroke();
                    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.moveTo(p[0] + Math.cos(a) * 0.7, p[1] + Math.sin(a) * 0.7); g.lineTo(p[0] + Math.cos(a) * 1.6, p[1] + Math.sin(a) * 1.6); g.stroke(); }
                });
                g.globalAlpha = 1;
                [[1.5, -6], [-1.5, -10], [2.2, -13]].forEach(([fx, uy], i) => {
                    const p = S(fx, uy);
                    g.fillStyle = i === 1 ? c.accent : c.flower;
                    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.beginPath(); g.arc(p[0] + Math.cos(a) * 0.8, p[1] + Math.sin(a) * 0.8, 0.55, 0, Math.PI * 2); g.fill(); }
                    g.fillStyle = "#f8d040"; g.beginPath(); g.arc(p[0], p[1], 0.45, 0, Math.PI * 2); g.fill();
                });
            });
            // 襟
            blob(ctx, [S(-3, 1.4), S(3.4, 1.6), S(2.2, -1.6), S(0, -2.6), S(-2.2, -1.4)], c.sleeve, { d: 0.6 });
        },
        drawBackHand(ctx, J, c) {
            // 後ろの手に白いバラ
            const h = J.bHand;
            line(ctx, h, along(h, J.bForeA + 150, 4), 0.4, "#3a7a30");
            leaf(ctx, along(h, J.bForeA + 160, 2), J.bForeA + 100, 2.4);
            rose(ctx, along(h, J.bForeA + 150, 4.4), 1.5, "#fbfaf4");
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "grin", brow: "#b08830", skin: c.skin, lashW: 0.55 });
            // 前髪(はねた束)
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.6), P(-1, 7.2), P(4, 6.4), P(6.8, 3.2), P(5.2, 2.6), P(4.6, 0.6), P(3.4, 2.2), P(2.2, 0.8), P(0.8, 2.4), P(-2, 1.4), P(-4, -1.6)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            lock(ctx, P(-5.6, 0), -22, 6, 3, c.hair, J, 0.6);
            strands(ctx, J, [[[-4, 5], [0, 4], [3.6, 2.8]], [[-5, 3], [-2, 2], [1, 1.6]], [[-5.4, 1], [-4.4, -1], [-3.6, -2]]], shade(c.hair, 0.6));
            // 帽子とつば・羽根
            blob(ctx, [P(-6.6, 4.6), P(-3, 9.6), P(3, 10.2), P(7.2, 6.6), P(8.4, 4.4), P(1, 4.2)], c.accent, { d: 1.2 });
            limb(ctx, P(-6.8, 4.4), P(8.6, 4.6), 1.8, 1.4, shade(c.accent, 0.8), 0.4);
            const f0 = P(-2, 8.6);
            const sway = (J.cs ?? J.sw ?? 0) * 12 + Math.sin(J.tm * 4) * 4;
            blob(ctx, [f0, along(f0, 210 + sway, 6), along(f0, 222 + sway, 13), along(f0, 232 + sway, 7)], c.feather, { d: 0.6 });
            line(ctx, f0, along(f0, 222 + sway, 12), 0.35, shade(c.feather, 0.6));
        },
        drawWeaponBack(ctx, J, c) {
            // 手から前の部分(後ろ側と包みは drawBack で体の奥に描く)
            const a = J.weaponA - 90;
            const top = along(J.fHand, a, 22);
            limb(ctx, J.fHand, top, 2.0, 1.8, c.wood, 0.6);
            ball(ctx, top, 1.6, shade(c.wood, 1.15), 0.5);
        },
        weaponLen: 22,
    },

    // I 魔術師: ミラ。黒髪ロング、赤いローブに白いドレス、金の縁取り、頭上に光る∞、水晶の杖
    magician: {
        robe: true, // 長いすそ: 手前の足をすその下に描く
        body: scaled(0.98, { armW: 3.8, legW: 4.8 }),
        col: {
            skin: "#f8dcc4", hair: "#2a2240", cloth: "#f4f0f2", sleeve: "#f4f0f2", pants: "#c8303c", boots: "#5a2a30", shoes: "#4a2028",
            accent: "#f2cc4a", robe: "#c8303c", wand: "#fbf6e6", gem: "#68e8f8", eye: "#8a4ad0",
        },
        drawBack(ctx, J, c) {
            // 長い黒髪(腰まで。なびく)
            const r0 = headPt(J, -2, 3);
            const sway = (J.cs ?? J.sw ?? 0) * 10 + Math.sin(J.tm * 2.4) * 1.6;
            blob(ctx, [headPt(J, -6.5, 3), headPt(J, 1, 7), headPt(J, -1, -4), [r0[0] - 6 + sway * 0.6, r0[1] + 20], [r0[0] - 9 + sway, r0[1] + 32], [r0[0] - 13 + sway, r0[1] + 28], [r0[0] - 11 + sway * 0.6, r0[1] + 14]], c.hair, { d: 1.6 });
            // ローブの背中側
            cape(ctx, J, { a: bodyPt(J, J.sh, -2, 0), len: 30, w: 7 }, shade(c.robe, 0.9));
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.0, chest: 1.6, ww: 3.0, hw: 4.4 }, c.cloth);
            skirtForm(ctx, J, { top: 4.6, bottom: 8.5, len: 23, flare: 2, trim: c.accent }, c.robe, pose);
            skirtForm(ctx, J, { top: 2.4, bottom: 3.2, len: 22, trim: c.accent, motif: (cx, p, i) => (i % 2 ? rose(cx, p, 0.9, "#d82838") : rose(cx, p, 0.9, "#fbfaf4")) }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // ローブの前合わせ(赤)と金の縁
            blob(ctx, [S(-4.2, 1.2), S(0.4, 1.4), S(-0.6, -19.6), S(-4.6, -20)], c.robe, { d: 0.9 });
            line(ctx, S(0.3, 1.2), S(-0.7, -19.6), 0.6, c.accent);
            trimLine(ctx, [S(-4.2, 1.2), S(0.4, 1.4)], c.accent, 0.7);
            // ウロボロスの帯(自分の尾をかむ蛇)
            limb(ctx, S(-4.4, -15.6), S(5.0, -15.4), 1.8, 1.8, "#4a8a3a", 0.4);
            detail(ctx, (g) => { g.fillStyle = "#2a5a24"; for (let k = -3.6; k < 4.4; k += 1.1) { const q = S(k, -15.5); g.beginPath(); g.arc(q[0], q[1], 0.35, 0, Math.PI * 2); g.fill(); } });
            ellipse(ctx, S(4.6, -15.3), 1.6, 1.1, (J.t * Math.PI) / 180, "#5a9a44", 0.4);
            spot(ctx, S(5.3, -15.0), 0.3, "#f83838");
            // 胸元の飾り
            ball(ctx, S(1.6, -2.2), 1.1, c.gem, 0.4);
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "smile", brow: "#2a2240", skin: c.skin, cheek: true });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.9, 2.4), P(5.4, 3), P(4.4, 1.4), P(2.4, 3.2), P(0.4, 2), P(-3.2, 0.6), P(-4.4, -3)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            lock(ctx, P(-0.8, 1.6), 4, 10, 2.4, c.hair, J, 0.3);
            strands(ctx, J, [[[-4.4, 5], [0, 5], [4, 3.6]], [[-5, 2.4], [-2.4, 2.4], [0.6, 1.4]], [[-1, 6.4], [1.6, 5.2], [4.6, 5]]], "#5a4a80");
        },
        drawFront(ctx, J, c) {
            lemniscate(ctx, headPt(J, 0.5, 12.5), 1, c.accent);
        },
        drawWeapon(ctx, J, c) {
            const a = J.weaponA - 90;
            const tip = along(J.fHand, a, 13);
            limb(ctx, along(J.fHand, a + 180, 3), tip, 1.4, 1.1, c.wand, 0.4);
            ball(ctx, along(J.fHand, a, 1), 1.3, c.accent, 0.4);
            // 両端のある白い杖(反対側の短い端)
            ball(ctx, along(J.fHand, a + 180, 3.4), 1.0, c.wand, 0.3);
            blob(ctx, [along(tip, a, 3.6), along(tip, a + 90, 1.6), along(tip, a + 180, 1.2), along(tip, a - 90, 1.6)], c.gem, { d: 0.5, smooth: false });
            detail(ctx, (g) => {
                const p = along(tip, a, 1);
                g.globalCompositeOperation = "lighter";
                const grd = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], 5);
                grd.addColorStop(0, "rgba(140,250,255,0.7)"); grd.addColorStop(1, "rgba(80,200,255,0)");
                g.fillStyle = grd; g.beginPath(); g.arc(p[0], p[1], 5, 0, Math.PI * 2); g.fill();
            });
        },
        drawArm(ctx, J, c, pose, arm) {
            arm();
            // 広がる袖口
            const el = J.fElbow;
            blob(ctx, [along(el, J.fForeA - 90, 2.2), along(el, J.fForeA, 5), along(along(el, J.fForeA, 5), J.fForeA + 90, 3.2), along(el, J.fForeA + 90, 2)], c.sleeve, { d: 0.8 });
        },
        weaponLen: 16,
    },

    // VIII 力: レオナ。赤毛の波打つ髪と花冠、白い袖なしの服、獅子のたてがみの肩掛け、金のこて、頭上の ∞
    strength: {
        body: scaled(1.05, { armW: 5.0, legW: 5.8, torsoW: 12 }),
        col: {
            skin: "#eebc94", hair: "#c4602c", cloth: "#f8f4ea", sleeve: "#eebc94", glove: "#e4b434", pants: "#f0e8d8", boots: "#a0683a", shoes: "#86522a",
            accent: "#e48a2a", mane: "#d8781e", flower: "#f8709c", flower2: "#fbf8f4", leaf: "#58b040", eye: "#c88a20", belt: "#c89a2a",
        },
        drawBack(ctx, J, c) {
            const r0 = headPt(J, -3, 2);
            const sway = (J.cs ?? J.sw ?? 0) * 9 + Math.sin(J.tm * 2.6) * 1.4;
            blob(ctx, [headPt(J, -6.5, 3), headPt(J, 1, 7.5), headPt(J, -2, -3), [r0[0] - 4 + sway * 0.5, r0[1] + 14], [r0[0] - 8 + sway, r0[1] + 18], [r0[0] - 11 + sway, r0[1] + 12], [r0[0] - 9, r0[1] + 4]], c.hair, { d: 1.4 });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 5.6, chest: 1.6, ww: 4.0, hw: 5.0 }, c.cloth);
            skirtForm(ctx, J, { top: 5.2, bottom: 6.4, len: 7, trim: "#e8b840" }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 花の帯(バラの鎖)
            for (let k = -5; k <= 5.6; k += 1.6) {
                const q = S(k, -16.3);
                if (Math.round(k * 10) % 3 === 0) leaf(ctx, q, 60, 2.2);
                rose(ctx, q, 1.05, Math.round(k * 10) % 2 ? c.flower : c.flower2);
            }
            // 肩から斜めにかかる花の鎖
            for (let k = 0; k <= 1; k += 0.2) { const q = S(-3.6 + k * 8.4, -2 - k * 13); rose(ctx, q, 0.8, k * 10 % 4 < 2 ? c.flower : c.flower2); }
            // 獅子のたてがみの肩掛け(ふさふさ)
            const pts = [];
            for (let i = 0; i <= 10; i++) {
                const k = i / 10;
                const r = 6.2 + (i % 2 ? 1.6 : 0);
                const a = Math.PI * (0.95 + k * 1.15) + (J.t * Math.PI) / 180;
                pts.push([J.sh[0] + Math.cos(a) * r, J.sh[1] + Math.sin(a) * r * 0.85 + 1.5]);
            }
            pts.push(S(4, -3), S(-4, -4.5));
            blob(ctx, pts, c.mane, { d: 1.4 });
            curve(ctx, S(-4, -1), S(-1, -3), S(2.5, -1.5), 0.45, shade(c.mane, 0.65));
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "grin", brow: "#8a3a18", skin: c.skin, angry: true });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 6), P(0, 7.4), P(4.8, 6.4), P(7, 2.8), P(5.2, 3.4), P(4, 1.8), P(2, 3.6), P(-0.6, 2.2), P(-3.4, 0), P(-5, -3.5)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            strands(ctx, J, [[[-4, 5.6], [0, 5.4], [4, 4]], [[-5.2, 2.6], [-3, 2], [-0.6, 1.4]], [[-6, 0], [-5.4, -2], [-4.6, -3.4]]], "#7a3010");
            // 花冠
            [[-4.4, 6.2, c.leaf], [-2.2, 7.2, c.flower], [0.4, 7.6, c.flower2], [2.8, 7.2, c.flower], [4.8, 6.0, c.leaf]].forEach(([fx, uy, col]) => {
                if (col === c.leaf) ellipse(ctx, P(fx, uy), 1.4, 0.7, (J.headA * Math.PI) / 180 + 0.4, col, 0.3);
                else { ball(ctx, P(fx, uy), 1.3, col, 0.4); spot(ctx, P(fx, uy), 0.45, "#f8d040"); }
            });
        },
        drawArm(ctx, J, c, pose, arm) {
            arm();
            // こて(腕当て)
            const el = J.fElbow, hd = J.fHand;
            limb(ctx, along(el, J.fForeA, 2.5), along(hd, J.fForeA + 180, 0.8), 5.0, 4.6, c.glove, 0.8);
            ball(ctx, hd, 2.7, c.glove, 0.8);
            line(ctx, along(el, J.fForeA, 3.5), along(hd, J.fForeA + 180, 1.6), 0.5, mix(c.glove, "#ffffff", 0.6), 0.8);
        },
        drawFront(ctx, J) {
            lemniscate(ctx, headPt(J, 0, 13), 0.9, "#f2cc4a");
        },
        drawLegs(ctx, J, c) {
            // すねのバンド
            const k = J.fKnee, f = J.fFoot;
            for (let i = 1; i <= 2; i++) {
                const p = [k[0] + (f[0] - k[0]) * (0.25 + i * 0.22), k[1] + (f[1] - k[1]) * (0.25 + i * 0.22)];
                line(ctx, along(p, J.fShinA - 90, 2.4), along(p, J.fShinA + 90, 2.4), 0.6, shade(c.boots, 0.7));
            }
        },
        weaponLen: 6,
    },

    // XIII 死神: モルス。白い髪、骸骨の仮面、黒い鎧と破れたマント、大鎌
    death: {
        body: scaled(1.06, { armW: 4.0, legW: 5.2 }),
        col: {
            skin: "#eeeae6", hair: "#e8e6f0", cloth: "#2c2c38", sleeve: "#34343f", glove: "#3c3c48", pants: "#26262e", boots: "#3a3a4a", shoes: "#2a2a36",
            accent: "#b8c0d0", eye: "#f83838", blade: "#dde4ee", shaft: "#3a2a24", cloak: "#16161e", bone: "#f0ece0", glow: "#c070f8",
        },
        drawBack(ctx, J, c) {
            cape(ctx, J, { a: bodyPt(J, J.sh, -1, 0.5), len: 40, w: 11, jag: 2.6 }, c.cloak);
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.8, chest: 1.2, ww: 3.4, hw: 4.6 }, c.cloth);
            skirtForm(ctx, J, { top: 4.8, bottom: 7, len: 12, jag: 2 }, c.cloak, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 胸当てと肩当て(銀)
            blob(ctx, [S(-3.6, 0), S(4.6, 0.2), S(5.2, -5.5), S(3, -9.6), S(-3.6, -9)], shade(c.accent, 0.55), { d: 1.1 });
            line(ctx, S(0.6, -0.4), S(0.8, -8.6), 0.5, c.accent, 0.8);
            ellipse(ctx, S(-0.5, -0.4), 4.6, 3, (J.t * Math.PI) / 180, c.accent, 1);
            line(ctx, S(-3.6, 0.6), S(2.2, 1.8), 0.6, "#ffffff", 0.6);
            // 鎧の彫り模様
            detail(ctx, (g) => {
                g.strokeStyle = c.accent; g.lineWidth = 0.3; g.globalAlpha = 0.8;
                const a1 = S(-2.6, -2.6), c1 = S(0.6, -5.4), b1 = S(3.6, -2.8); g.beginPath(); g.moveTo(a1[0], a1[1]); g.quadraticCurveTo(c1[0], c1[1], b1[0], b1[1]); g.stroke();
                const a2 = S(-2.8, -7.6), c2 = S(0.8, -5.6), b2 = S(3.8, -7.8); g.beginPath(); g.moveTo(a2[0], a2[1]); g.quadraticCurveTo(c2[0], c2[1], b2[0], b2[1]); g.stroke();
            });
            // 胸の白いバラの紋章(死神のカードの旗印)
            const em = S(1.2, -5.2);
            detail(ctx, (g) => {
                g.fillStyle = "#fbfaf4";
                for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 - Math.PI / 2; g.beginPath(); g.arc(em[0] + Math.cos(a) * 1.0, em[1] + Math.sin(a) * 1.0, 0.85, 0, Math.PI * 2); g.fill(); }
                g.fillStyle = "#f2cc4a"; g.beginPath(); g.arc(em[0], em[1], 0.6, 0, Math.PI * 2); g.fill();
                g.strokeStyle = "#8a8070"; g.lineWidth = 0.18; g.beginPath(); g.arc(em[0], em[1], 1.85, 0, Math.PI * 2); g.stroke();
            });
        },
        drawHead(ctx, J, c) {
            const P = (fx, uy) => headPt(J, fx, uy);
            // 骸骨の仮面(目の部分が赤く光る)
            face(ctx, J, { eye: c.eye, mouth: "flat", brow: "#9890a0", skin: c.skin });
            blob(ctx, [P(-1, 4.6), P(4, 5), P(7, 2.4), P(7, -1.6), P(5.6, -2.4), P(2.2, -1.4), P(-0.6, 1)], c.bone, { d: 0.8 });
            detail(ctx, (g) => {
                g.fillStyle = "#1a0c10";
                [[2.2, 1.4, 1.5], [5.1, 1.3, 1.0]].forEach(([fx, uy, r]) => { const p = P(fx, uy); g.beginPath(); g.ellipse(p[0], p[1], r, r * 1.2, 0, 0, Math.PI * 2); g.fill(); });
                g.globalCompositeOperation = "lighter";
                [[2.4, 1.2], [5.2, 1.2]].forEach(([fx, uy]) => {
                    const p = P(fx, uy);
                    const grd = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], 2.4);
                    grd.addColorStop(0, "rgba(255,90,80,1)"); grd.addColorStop(1, "rgba(255,40,40,0)");
                    g.fillStyle = grd; g.beginPath(); g.arc(p[0], p[1], 2.4, 0, Math.PI * 2); g.fill();
                });
                g.globalCompositeOperation = "source-over";
                g.strokeStyle = "#6a6470"; g.lineWidth = 0.35;
                const n1 = P(6.2, -0.6), n2 = P(5.6, -1.6); g.beginPath(); g.moveTo(n1[0], n1[1]); g.lineTo(n2[0], n2[1]); g.stroke();
            });
            // 白い髪とフード
            blob(ctx, [P(-6.4, 0), P(-5, 5.4), P(0, 6.8), P(4.4, 5.8), P(6.4, 3.6), P(3.6, 4.2), P(1, 3.2), P(-2.8, 1.4), P(-4.6, -2.8)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            lock(ctx, P(-5, -1), -18, 6, 3, c.hair, J, 0.5);
            strands(ctx, J, [[[-4.4, 5], [-1, 4.6], [2.6, 3.6]], [[-5.4, 2], [-4, 0.4], [-3, -1.6]]], "#9890b0");
            blob(ctx, [P(-8, -2), P(-7.6, 6), P(-2, 9.6), P(4, 9), P(7.6, 5.6), P(5.4, 6.6), P(0, 7.6), P(-5, 5), P(-6, -5)], c.cloak, { d: 1.2 });
        },
        drawWeaponBack(ctx, J, c, pose) {
            if (pose?.noW) return; // 鎌を投げている間
            const a = J.weaponA - 90;
            // 柄の下端を持つ(手から下は石突きだけ)
            const top = along(J.fHand, a, 28);
            limb(ctx, along(J.fHand, a + 180, 4), top, 2.0, 1.8, c.shaft, 0.6);
            // 三日月の刃
            const outer = [], inner = [];
            for (let i = 0; i <= 10; i++) {
                const k = i / 10;
                // 刃は柄の先から横へ張り出す(手元まで戻らない)
                outer.push(along(top, a + 90 + k * 45, 2.5 + Math.sin(k * Math.PI) * 11 + k * 20));
                inner.push(along(top, a + 90 + k * 45, Math.sin(k * Math.PI) * 4 + k * 20));
            }
            blob(ctx, [...outer, ...inner.reverse()], c.blade, { smooth: false, d: 1.2 });
            detail(ctx, (g) => {
                g.strokeStyle = c.glow; g.globalAlpha = 0.7; g.lineWidth = 0.7;
                g.beginPath(); inner.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke();
            });
            limb(ctx, along(top, a + 180, 1.6), along(top, a, 2.2), 3.0, 3.0, c.accent, 0.5);
        },
        weaponLen: 40,
    },

    // XVI 塔: バベル。石の鎧の大男、ひびから光る雷、傾いた王冠、ひげ
    tower: {
        body: scaled(1.24, { armW: 6.6, legW: 7.4, torsoW: 16, headR: 6.4 }),
        col: {
            skin: "#c08e6e", hair: "#6a5a4e", cloth: "#8c8490", sleeve: "#7c7480", glove: "#a49c9e", pants: "#625a66", boots: "#4e4854", shoes: "#3e3844",
            accent: "#f6cc3a", crack: "#ffa830", eye: "#5a3a24",
        },
        drawTorso(ctx, J, c) {
            torsoForm(ctx, J, { sw: 8.2, chest: 2.2, ww: 6.4, hw: 6.6, len: 24.8 }, c.cloth, 1.8);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 石の板と光るひび
            blob(ctx, [S(-5, -1), S(6, -0.5), S(7.6, -8), S(5, -12), S(-5, -11)], shade(c.cloth, 1.12), { d: 1.2 });
            blob(ctx, [S(-5, -13), S(5.6, -13), S(6, -23), S(-5.6, -23)], shade(c.cloth, 0.95), { d: 1.2 });
            crack(ctx, [S(1, -1.5), S(2.4, -5), S(0.8, -8), S(2.8, -12.5), S(1.4, -18), S(3, -23)], c.crack);
            ball(ctx, J.sh, 5.4, shade(c.cloth, 1.2), 1.4);
            crack(ctx, [along(J.sh, 200, 4), J.sh, along(J.sh, 60, 4)], c.crack);
            // 石の目地
            detail(ctx, (g) => {
                g.strokeStyle = shade(c.cloth, 0.55); g.lineWidth = 0.3; g.globalAlpha = 0.8;
                [[-5, -6, 6, -6.4], [-5.2, -17, 5.8, -17.4], [-1.5, -13, -1.8, -23]].forEach(([a, b, c2, d2]) => { const A = S(a, b), B = S(c2, d2); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); });
            });
            // 肩から立ちのぼる炎(塔のカードの火)
            detail(ctx, (g) => {
                const base = along(J.sh, 200, 3.4);
                for (let i = 0; i < 3; i++) {
                    const ph = J.tm * 6 + i * 2.1;
                    const h = 4.5 + Math.sin(ph) * 1.4;
                    const x = base[0] - 2 + i * 2, y = base[1] - 1;
                    g.globalCompositeOperation = "lighter";
                    g.fillStyle = "rgba(255,120,40,0.7)";
                    g.beginPath(); g.moveTo(x - 1.4, y); g.quadraticCurveTo(x - 1.2, y - h * 0.6, x + Math.sin(ph) * 0.8, y - h); g.quadraticCurveTo(x + 1.2, y - h * 0.6, x + 1.4, y); g.fill();
                    g.fillStyle = "rgba(255,230,120,0.8)";
                    g.beginPath(); g.moveTo(x - 0.6, y); g.quadraticCurveTo(x, y - h * 0.5, x + 0.6, y); g.fill();
                }
            });
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "frown", brow: "#3a2a20", skin: c.skin, angry: true, lashW: 0.5 });
            const P = (fx, uy) => headPt(J, fx, uy);
            // ひげ
            blob(ctx, [P(-1, -1.5), P(6.6, -1.4), P(6.4, -6), P(3.6, -9.6), P(0.4, -8), P(-2.2, -4)], c.hair, { d: 1 });
            strands(ctx, J, [[[1, -3], [2, -6], [3, -8.6]], [[3.4, -3], [4.4, -6], [4.2, -8.4]], [[5.6, -2.6], [5.8, -5], [5.2, -6.6]]], "#3a2a20");
            detail(ctx, (g) => { g.fillStyle = "#4a2028"; const m = P(4.4, -3.6); g.beginPath(); g.ellipse(m[0], m[1], 1.3, 0.45, 0, 0, Math.PI * 2); g.fill(); });
            // 傾いた王冠
            const a = P(-5.4, 5.2), b = P(5.4, 6.4);
            blob(ctx, [a, b, P(5.6, 11), P(3, 8.6), P(0.4, 12.4), P(-2.2, 8.4), P(-5, 10.6)], c.accent, { smooth: false, d: 0.9 });
            [P(0.4, 9.4), P(-3.4, 7.2), P(3.6, 7.8)].forEach((p, i) => ball(ctx, p, 0.9, i ? "#e84040" : "#58b8f8", 0.3));
        },
        drawArm(ctx, J, c, pose, arm) {
            arm();
            const hd = J.fHand;
            ball(ctx, hd, 4.6, c.glove, 1.2);
            crack(ctx, [along(hd, J.fForeA - 60, 3), hd, along(hd, J.fForeA + 80, 3.4)], c.crack);
            crack(ctx, [J.fElbow, along(J.fElbow, J.fForeA, 5)], c.crack);
        },
        drawLegs(ctx, J, c) {
            crack(ctx, [J.fKnee, along(J.fKnee, J.fShinA, 6), along(J.fKnee, J.fShinA - 10, 10)], c.crack);
            ball(ctx, J.fKnee, 3.6, shade(c.pants, 1.25), 0.9);
        },
        weaponLen: 6,
    },

    // II 女教皇: ソフィア。銀青の長い髪、月の冠、青いローブと白い衣、胸の十字、巻物、ザクロ模様のヴェール
    priestess: {
        robe: true, // 長いすそ: 手前の足をすその下に描く
        body: scaled(0.98, { armW: 3.8, legW: 4.8 }),
        col: {
            skin: "#f6e2d4", hair: "#c8d8f0", cloth: "#eef2fa", sleeve: "#3a5aa8", pants: "#2e4a98", boots: "#283868", shoes: "#202c50",
            gold: "#f2cc4a", eye: "#4a78c8", moon: "#f8f4d0", veil: "#5a2a5a", pom: "#d83848", scroll: "#f2e8c8",
        },
        drawBack(ctx, J, c) {
            // ザクロ模様のヴェール(背中のマント)
            const a = bodyPt(J, J.sh, -1.5, 0.5);
            const CP = cape(ctx, J, { a, len: 38, w: 15 }, c.veil);
            detail(ctx, (g) => {
                for (let i = 0; i < 9; i++) {
                    // ヴェールの上のザクロ(布と一緒に動く)
                    const [x, y] = CP(0.35 + Math.floor(i / 3) * 0.22, 0.15 + (i % 3) * 0.27);
                    g.fillStyle = c.pom; g.beginPath(); g.arc(x, y, 1.1, 0, Math.PI * 2); g.fill();
                    g.fillStyle = "#4a8a3a"; g.fillRect(x - 0.3, y - 1.8, 0.6, 0.8);
                }
            });
            // 銀青の長い髪
            const r0 = headPt(J, -2, 3);
            const sway = (J.cs ?? J.sw ?? 0) * 9 + Math.sin(J.tm * 2.2) * 1.4;
            blob(ctx, [headPt(J, -6.5, 3), headPt(J, 1, 7), headPt(J, -1, -4), [r0[0] - 5 + sway * 0.6, r0[1] + 20], [r0[0] - 8 + sway, r0[1] + 31], [r0[0] - 12 + sway, r0[1] + 27], [r0[0] - 10 + sway * 0.6, r0[1] + 13]], c.hair, { d: 1.4 });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.0, chest: 1.4, ww: 3.0, hw: 4.4 }, c.cloth);
            skirtForm(ctx, J, { top: 4.6, bottom: 8, len: 23, flare: 1.5, trim: c.gold }, c.pants, pose);
            skirtForm(ctx, J, { top: 2.2, bottom: 2.8, len: 22 }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 青い肩掛けの前合わせ
            blob(ctx, [S(-4.2, 1.2), S(-0.4, 1.4), S(-1.4, -12), S(-4.4, -13)], c.pants, { d: 0.9 });
            trimLine(ctx, [S(-0.4, 1.3), S(-1.4, -12)], c.gold, 0.55);
            // 胸の十字(太陽十字)
            const x0 = S(1.8, -5.2);
            detail(ctx, (g) => {
                g.strokeStyle = c.gold; g.lineWidth = 1.5; g.lineCap = "butt";
                g.beginPath(); g.moveTo(x0[0] - 2, x0[1]); g.lineTo(x0[0] + 2, x0[1]); g.moveTo(x0[0], x0[1] - 2); g.lineTo(x0[0], x0[1] + 2); g.stroke();
                g.strokeStyle = "#ffffff"; g.lineWidth = 0.7; g.stroke();
            });
            limb(ctx, S(-4.2, -15.4), S(4.6, -15.2), 1.4, 1.4, c.gold, 0.4);
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "flat", brow: "#8a9ab8", skin: c.skin });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.9, 2.4), P(5.4, 3), P(4.2, 1.2), P(2.2, 3.0), P(0.2, 1.8), P(-3.4, 0.4), P(-4.6, -3)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            lock(ctx, P(-0.8, 1.6), 4, 10, 2.2, c.hair, J, 0.3);
            strands(ctx, J, [[[-4.4, 5], [0, 5], [4, 3.6]], [[-5, 2.4], [-2.4, 2.4], [0.6, 1.4]]], "#7a8ab0");
            // 月の冠(満月と両側の三日月)
            const top = P(0, 8.6);
            ball(ctx, top, 2.2, c.moon, 0.6);
            const horn = (side) => blob(ctx, [P(side * 1.6, 7.6), P(side * 4.6, 9.2), P(side * 5.4, 12.6), P(side * 4.0, 10.4), P(side * 2.6, 9.0)], c.moon, { d: 0.5 });
            horn(-1); horn(1);
            limb(ctx, P(-5.4, 6.4), P(5.4, 6.8), 1.0, 1.0, c.gold, 0.3);
        },
        drawWeapon(ctx, J, c) {
            // 巻物(TORA)
            const a = J.weaponA - 90;
            const a1 = along(J.fHand, a + 90, 3.2), a2 = along(J.fHand, a - 90, 3.2);
            limb(ctx, a1, a2, 2.8, 2.8, c.scroll, 0.5);
            ball(ctx, a1, 1.0, c.gold, 0.3); ball(ctx, a2, 1.0, c.gold, 0.3);
            line(ctx, along(J.fHand, a + 90, 1.4), along(J.fHand, a - 90, 1.4), 0.3, "#8a6a40");
        },
        weaponLen: 4,
    },

    // III 女帝: フローラ。金の巻き髪、12の星の冠、ザクロ模様の白いドレス、金星の盾、王笏
    empress: {
        robe: true, // 長いすそ: 手前の足をすその下に描く
        body: scaled(1.0, { armW: 4.0, legW: 5.0, torsoW: 11 }),
        col: {
            skin: "#f4d0b0", hair: "#e0a848", cloth: "#f8f4e8", sleeve: "#f8f4e8", pants: "#f0ead8", boots: "#c89850", shoes: "#a87838",
            pom: "#e04050", leaf: "#4a9a3a", gold: "#f2cc4a", eye: "#3a9a5a", shield: "#e86878",
        },
        drawBack(ctx, J, c) {
            const r0 = headPt(J, -2, 3);
            const sway = (J.cs ?? J.sw ?? 0) * 8 + Math.sin(J.tm * 2.4) * 1.4;
            blob(ctx, [headPt(J, -6.6, 3), headPt(J, 1, 7.4), headPt(J, -2, -3), [r0[0] - 3 + sway * 0.5, r0[1] + 15], [r0[0] - 7 + sway, r0[1] + 22], [r0[0] - 11 + sway, r0[1] + 18], [r0[0] - 10, r0[1] + 6]], c.hair, { d: 1.4 });
            detail(ctx, (g) => { g.strokeStyle = shade(c.hair, 0.7); g.lineWidth = 0.35; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(r0[0] - 6 + sway * 0.6, r0[1] + 8 + i * 4.5, 2, 0.5, 3.6); g.stroke(); } });
        },
        drawBackHand(ctx, J, c, pose) {
            this.drawWeaponBehind?.(ctx, J, c, pose);
        },
        drawWeaponBehind(ctx, J, c) {
            // ハートの盾(金星の印)
            const h = J.bHand;
            const k = 1;
            blob(ctx, [[h[0], h[1] + 6 * k], [h[0] - 5, h[1] + 1], [h[0] - 4.6, h[1] - 3.4], [h[0] - 1.6, h[1] - 4], [h[0], h[1] - 2], [h[0] + 1.6, h[1] - 4], [h[0] + 4.6, h[1] - 3.4], [h[0] + 5, h[1] + 1]], c.shield, { d: 1 });
            detail(ctx, (g) => {
                g.strokeStyle = c.gold; g.lineWidth = 0.6;
                g.beginPath(); g.arc(h[0], h[1] - 0.8, 1.3, 0, Math.PI * 2); g.moveTo(h[0], h[1] + 0.5); g.lineTo(h[0], h[1] + 3.2); g.moveTo(h[0] - 1.1, h[1] + 2); g.lineTo(h[0] + 1.1, h[1] + 2); g.stroke();
            });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.4, chest: 1.8, ww: 3.2, hw: 4.8 }, c.cloth);
            skirtForm(ctx, J, { top: 5, bottom: 9, len: 22, flare: 2.4, trim: c.gold, motif: (cx, p, i) => ball(cx, p, 0.9, i % 2 ? c.pom : c.leaf, 0.3) }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // ザクロの模様
            detail(ctx, (g) => {
                [[-2, -4], [2.4, -8], [-1.2, -12.5], [2.6, -14]].forEach(([fx, uy]) => {
                    const p = S(fx, uy);
                    g.fillStyle = c.pom; g.beginPath(); g.arc(p[0], p[1], 1.0, 0, Math.PI * 2); g.fill();
                    g.fillStyle = c.leaf; g.beginPath(); g.ellipse(p[0] + 1, p[1] - 1, 0.9, 0.4, -0.6, 0, Math.PI * 2); g.fill();
                });
            });
            limb(ctx, S(-4.6, -16.2), S(5, -16), 1.6, 1.6, c.gold, 0.4);
            // 真珠の首飾り
            detail(ctx, (g) => { for (let i = 0; i < 7; i++) { const p = S(-2.4 + i * 0.8, -1.2 - Math.sin((i / 6) * Math.PI) * 1.6); g.fillStyle = "#fbf8f0"; g.beginPath(); g.arc(p[0], p[1], 0.45, 0, Math.PI * 2); g.fill(); } });
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "smile", brow: "#a87830", skin: c.skin, cheek: true });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 6), P(0, 7.4), P(4.8, 6.4), P(7, 2.8), P(5.2, 3.4), P(4, 1.6), P(2, 3.4), P(-0.6, 2.0), P(-3.4, 0), P(-5, -3.5)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            strands(ctx, J, [[[-4, 5.6], [0, 5.4], [4, 4]], [[-5.2, 2.6], [-3, 2], [-0.6, 1.4]]], "#a87028");
            // ギンバイカの冠と 12 の星
            for (let i = -2; i <= 2; i++) leaf(ctx, P(i * 2.2, 6.8 + Math.abs(i) * -0.3), 180 + i * 25, 2.4, c.leaf);
            detail(ctx, (g) => {
                for (let i = 0; i < 12; i++) {
                    const a = Math.PI + (i / 11) * Math.PI;
                    const p = P(Math.cos(a) * 7.5, 9 + Math.sin(a) * -3.2);
                    g.fillStyle = c.gold; g.beginPath();
                    for (let k = 0; k < 10; k++) { const r = k % 2 ? 0.35 : 0.9; const b = (k / 10) * Math.PI * 2 - Math.PI / 2; k ? g.lineTo(p[0] + Math.cos(b) * r, p[1] + Math.sin(b) * r) : g.moveTo(p[0] + Math.cos(b) * r, p[1] + Math.sin(b) * r); }
                    g.closePath(); g.fill();
                }
            });
        },
        drawWeapon(ctx, J, c) {
            const a = J.weaponA - 90;
            const tip = along(J.fHand, a, 14);
            limb(ctx, along(J.fHand, a + 180, 3), tip, 1.3, 1.1, c.gold, 0.4);
            ball(ctx, tip, 1.9, c.gold, 0.5);
            spot(ctx, tip, 0.6, "#ffffff", 0.7);
        },
        weaponLen: 14,
    },

    // IV 皇帝: マグナス。白いひげ、牡羊の角の冠、鎧に赤いローブ、アンクの王笏、宝珠
    emperor: {
        body: scaled(1.12, { armW: 5.6, legW: 6.6, torsoW: 13 }),
        col: {
            skin: "#d8a888", hair: "#ececec", cloth: "#8a8a9a", sleeve: "#c83a30", glove: "#b8b8c8", pants: "#c83a30", boots: "#5a5a68", shoes: "#4a4a58",
            gold: "#f2cc4a", eye: "#5a3a24", cape: "#a82a24",
        },
        drawBack(ctx, J, c) {
            cape(ctx, J, { a: bodyPt(J, J.sh, -1.5, 0.5), len: 34, w: 11 }, c.cape);
        },
        drawBackHand(ctx, J, c, pose) {
            this.drawWeaponBehind?.(ctx, J, c, pose); // 手に持つ物(ドット絵では絵の後ろに重ねる)
        },
        drawWeaponBehind(ctx, J, c) {
            // 宝珠
            const h = J.bHand;
            ball(ctx, [h[0], h[1] - 2], 2.6, c.gold, 0.8);
            line(ctx, [h[0], h[1] - 4.6], [h[0], h[1] - 7], 0.6, c.gold);
            line(ctx, [h[0] - 1, h[1] - 6], [h[0] + 1, h[1] - 6], 0.6, c.gold);
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 6.6, chest: 1.6, ww: 4.8, hw: 5.6, len: 22.4 }, c.cloth, 1.5);
            skirtForm(ctx, J, { top: 5.6, bottom: 7.4, len: 14, trim: c.gold }, c.pants, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 胸当てと牡羊の紋章
            blob(ctx, [S(-4.6, -0.5), S(5.6, 0), S(6.4, -7), S(4, -11), S(-4.6, -10)], shade(c.cloth, 1.15), { d: 1.2 });
            const em = S(1.2, -5.4);
            ball(ctx, em, 2.2, c.gold, 0.5);
            detail(ctx, (g) => {
                g.strokeStyle = "#8a6020"; g.lineWidth = 0.4;
                g.beginPath(); g.arc(em[0] - 1, em[1] - 0.6, 0.9, Math.PI * 0.2, Math.PI * 1.6); g.stroke();
                g.beginPath(); g.arc(em[0] + 1, em[1] - 0.6, 0.9, Math.PI * 1.4, Math.PI * 2.8); g.stroke();
            });
            ball(ctx, J.sh, 4.2, shade(c.cloth, 1.25), 1.1);
            limb(ctx, S(-5.4, -18.8), S(6, -18.6), 2.0, 2.0, c.gold, 0.5);
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "frown", brow: "#d8d8d8", skin: c.skin, angry: true, lashW: 0.5 });
            const P = (fx, uy) => headPt(J, fx, uy);
            // 長い白ひげ
            blob(ctx, [P(-1.4, -1), P(6.6, -1.2), P(6.8, -6), P(4.6, -11.6), P(2.2, -13.6), P(0.4, -10), P(-2, -5)], c.hair, { d: 1 });
            strands(ctx, J, [[[1.6, -3], [2.6, -7], [3.4, -11]], [[4.2, -3], [4.8, -7], [4.6, -10]]], "#a8a8b0");
            blob(ctx, [P(-6.2, 1), P(-5, 5.4), P(-1, 6.6), P(3.6, 6.2), P(5.8, 3.6), P(2, 3.6), P(-3, 2), P(-5, -1)], c.hair, { d: 0.8 });
            // 冠と牡羊の角
            blob(ctx, [P(-5.2, 5.4), P(5.4, 6.2), P(5.4, 9.4), P(3, 8), P(0.4, 10.6), P(-2.2, 8), P(-5, 9.2)], c.gold, { smooth: false, d: 0.8 });
            detail(ctx, (g) => {
                const h0 = P(-4.6, 3.6);
                g.strokeStyle = "#24140e"; g.lineWidth = 2.6; g.lineCap = "round";
                g.beginPath(); g.arc(h0[0] - 1.4, h0[1] - 0.4, 2.4, -0.6, 4.2); g.stroke();
                g.strokeStyle = "#e8d8b0"; g.lineWidth = 1.6; g.stroke();
                g.strokeStyle = "#a89870"; g.lineWidth = 0.3;
                for (let i = 0; i < 5; i++) { const a = -0.6 + i * 0.9; g.beginPath(); g.moveTo(h0[0] - 1.4 + Math.cos(a) * 1.6, h0[1] - 0.4 + Math.sin(a) * 1.6); g.lineTo(h0[0] - 1.4 + Math.cos(a) * 3.2, h0[1] - 0.4 + Math.sin(a) * 3.2); g.stroke(); }
            });
        },
        drawWeapon(ctx, J, c) {
            // アンクの王笏
            const a = J.weaponA - 90;
            const top = along(J.fHand, a, 15);
            limb(ctx, along(J.fHand, a + 180, 3), top, 1.4, 1.2, c.gold, 0.4);
            limb(ctx, along(top, a + 90, 2.4), along(top, a - 90, 2.4), 1.2, 1.2, c.gold, 0.3);
            detail(ctx, (g) => {
                const o = along(top, a, 2.4);
                g.strokeStyle = "#24140e"; g.lineWidth = 2; g.beginPath(); g.ellipse(o[0], o[1], 1.6, 2.2, (a * Math.PI) / 180 - Math.PI / 2, 0, Math.PI * 2); g.stroke();
                g.strokeStyle = c.gold; g.lineWidth = 1.1; g.stroke();
            });
        },
        weaponLen: 16,
    },

    // VII 戦車: アレス。星の天蓋のマント、三日月の肩当て、銀の鎧、剣
    chariot: {
        body: scaled(1.04, { armW: 4.6, legW: 5.6, torsoW: 11 }),
        col: {
            skin: "#e8b890", hair: "#4a3020", cloth: "#b8c2d4", sleeve: "#b8c2d4", glove: "#9aa4b8", pants: "#2a3a6a", boots: "#a0aabe", shoes: "#7a8498",
            gold: "#f2cc4a", star: "#fff4a8", eye: "#3a6aa8", cape: "#1a2a5a", blade: "#e4ecf6",
        },
        drawBack(ctx, J, c) {
            const a = bodyPt(J, J.sh, -1.5, 0.5);
            const CP = cape(ctx, J, { a, len: 32, w: 15 }, c.cape);
            detail(ctx, (g) => {
                for (let i = 0; i < 10; i++) {
                    // マントの星(布と一緒に動く)
                    const [x, y] = CP(0.3 + Math.floor(i / 4) * 0.25 + (i % 2) * 0.05, 0.1 + (i % 4) * 0.22);
                    g.fillStyle = c.star; g.beginPath();
                    for (let k = 0; k < 8; k++) { const r = k % 2 ? 0.3 : 0.9; const b = (k / 8) * Math.PI * 2; k ? g.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r) : g.moveTo(x + Math.cos(b) * r, y + Math.sin(b) * r); }
                    g.closePath(); g.fill();
                }
            });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 5.4, chest: 1.4, ww: 3.8, hw: 4.8 }, c.cloth, 1.4);
            skirtForm(ctx, J, { top: 5, bottom: 6.4, len: 8, jag: 1.2, trim: c.gold }, shade(c.cloth, 0.9), pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 胸の四角い紋章
            const em = S(1.2, -5.6);
            detail(ctx, (g) => { g.fillStyle = c.gold; g.fillRect(em[0] - 1.6, em[1] - 1.6, 3.2, 3.2); g.fillStyle = c.cape; g.fillRect(em[0] - 0.8, em[1] - 0.8, 1.6, 1.6); });
            line(ctx, S(-3.4, 0.4), S(2.4, 1.4), 0.6, "#ffffff", 0.6);
            // 三日月の肩当て
            const sh = J.sh;
            blob(ctx, [along(sh, 200, 4.6), along(sh, 120, 5.2), along(sh, 60, 4.6), along(sh, 90, 2.6), along(sh, 150, 3)], c.gold, { d: 0.8 });
            detail(ctx, (g) => { const p = along(sh, 115, 3.6); g.fillStyle = "#8a6020"; g.beginPath(); g.arc(p[0], p[1], 0.35, 0, Math.PI * 2); g.fill(); });
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "grin", brow: "#3a2418", skin: c.skin, angry: true, lashW: 0.5 });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.2, 1), P(-5, 5.6), P(-1, 7), P(3.6, 6.6), P(6.4, 3.2), P(4.6, 3.4), P(3.2, 1.6), P(1.4, 3.2), P(-1.6, 1.4), P(-4.6, -1.6)], c.hair, { d: 0.9 });
            // 月桂冠と額の八芒星
            for (let i = -2; i <= 2; i++) leaf(ctx, P(i * 2, 6.4), 180 + i * 28, 2.2, "#5aa84a");
            detail(ctx, (g) => {
                const p = P(3.2, 5.6);
                g.fillStyle = c.star; g.beginPath();
                for (let k = 0; k < 16; k++) { const r = k % 2 ? 0.5 : 1.5; const b = (k / 16) * Math.PI * 2; k ? g.lineTo(p[0] + Math.cos(b) * r, p[1] + Math.sin(b) * r) : g.moveTo(p[0] + Math.cos(b) * r, p[1] + Math.sin(b) * r); }
                g.closePath(); g.fill();
                g.strokeStyle = "#a08020"; g.lineWidth = 0.2; g.stroke();
            });
        },
        drawWeapon(ctx, J, c) {
            const a = J.weaponA - 90;
            const tip = along(J.fHand, a, 20);
            blob(ctx, [along(J.fHand, a - 90, 0.9), along(along(J.fHand, a, 17), a - 90, 0.8), tip, along(along(J.fHand, a, 17), a + 90, 0.8), along(J.fHand, a + 90, 0.9)], c.blade, { smooth: false, d: 0.5 });
            line(ctx, along(J.fHand, a, 2), along(J.fHand, a, 17), 0.3, "#9aa4b8");
            limb(ctx, along(J.fHand, a + 90, 2.6), along(J.fHand, a - 90, 2.6), 1.2, 1.2, c.gold, 0.3);
            ball(ctx, along(J.fHand, a + 180, 2.2), 0.9, c.gold, 0.3);
        },
        weaponLen: 20,
    },

    // XV 悪魔: メフィスト。曲がった角、額の逆五芒星、コウモリの翼、しっぽ、獣の脚、下向きの松明
    devil: {
        body: scaled(1.1, { armW: 5.0, legW: 6.0, torsoW: 12 }),
        col: {
            skin: "#c45c48", hair: "#1a1018", cloth: "#c45c48", sleeve: "#c45c48", glove: "#c45c48", pants: "#5a3a2a", boots: "#4a2e20", shoes: "#1a100a",
            gold: "#f2cc4a", horn: "#e8dcc8", wing: "#3a1a30", eye: "#f8d040", fur: "#3a2418", chain: "#8a8a98",
        },
        drawBack(ctx, J, c) {
            // コウモリの翼(はばたく)
            const base = bodyPt(J, J.sh, -2, -2);
            const flap = Math.sin(J.tm * 5) * 6;
            const wing = (spread, col) => {
                const B = base;
                const P = (x, y) => [B[0] - x * spread, B[1] + y];
                const U = P(7, -13 - flap * 0.6);
                const tips = [P(17, -18 - flap), P(23, -6 - flap * 0.6), P(18, 4 - flap * 0.3), P(9, 9)];
                const toward = (q, k) => [q[0] + (B[0] - q[0]) * k, q[1] + (B[1] - q[1]) * k];
                const pts = [B, U, tips[0]];
                for (let i = 1; i < tips.length; i++) {
                    const m = [(tips[i - 1][0] + tips[i][0]) / 2, (tips[i - 1][1] + tips[i][1]) / 2];
                    pts.push(toward(m, 0.32), tips[i]);
                }
                pts.push(P(2, 7));
                blob(ctx, pts, col, { smooth: false, d: 1.2 });
                // 骨(指)
                detail(ctx, (g) => {
                    g.strokeStyle = shade(col, 0.5); g.lineWidth = 0.55; g.lineCap = "round";
                    tips.forEach((q) => { g.beginPath(); g.moveTo(U[0], U[1]); g.lineTo(q[0], q[1]); g.stroke(); });
                    g.beginPath(); g.moveTo(B[0], B[1]); g.lineTo(U[0], U[1]); g.stroke();
                });
            };
            wing(0.85, shade(c.wing, 0.85));
            wing(1, c.wing);
            // しっぽ(先が矢じり)
            const t0 = J.hip;
            const sw = Math.sin(J.tm * 3) * 3 + (J.cs ?? J.sw ?? 0) * 4;
            curve(ctx, [t0[0] - 3, t0[1]], [t0[0] - 12, t0[1] + 10 + sw], [t0[0] - 16 + sw, t0[1] - 2], 1.2, "#24140e");
            curve(ctx, [t0[0] - 3, t0[1]], [t0[0] - 12, t0[1] + 10 + sw], [t0[0] - 16 + sw, t0[1] - 2], 0.7, c.skin);
            blob(ctx, [[t0[0] - 16 + sw, t0[1] - 5], [t0[0] - 13.6 + sw, t0[1] - 1.4], [t0[0] - 16 + sw, t0[1] - 2.2], [t0[0] - 18.4 + sw, t0[1] - 1.4]], c.skin, { smooth: false, d: 0.3 });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 6, chest: 1.8, ww: 4.2, hw: 5 }, c.skin, 1.4);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 胸と腹の筋肉
            curve(ctx, S(-2.6, -4), S(0.6, -6.2), S(4.2, -4.2), 0.35, shade(c.skin, 0.6));
            line(ctx, S(1.0, -7.6), S(1.0, -15), 0.3, shade(c.skin, 0.6));
            for (let i = 0; i < 3; i++) line(ctx, S(-1.4, -9 - i * 2.4), S(3.4, -9 - i * 2.4), 0.25, shade(c.skin, 0.6), 0.7);
            skirtForm(ctx, J, { top: 5, bottom: 6.6, len: 8, jag: 1.6 }, c.fur, pose);
            // 鎖の帯
            detail(ctx, (g) => { for (let k = -4.6; k < 5.4; k += 1.4) { const q = S(k, -17); g.strokeStyle = c.chain; g.lineWidth = 0.45; g.beginPath(); g.ellipse(q[0], q[1], 0.8, 0.5, 0.3, 0, Math.PI * 2); g.stroke(); } });
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "grin", brow: "#1a1018", skin: c.skin, angry: true, lashW: 0.5 });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.2, 1), P(-5, 5.6), P(-1, 6.8), P(3.6, 6.4), P(6, 3.4), P(2.6, 3.6), P(-2, 2.2), P(-4.8, -1.4)], c.hair, { d: 0.8 });
            // あごひげ
            blob(ctx, [P(3.2, -4.6), P(5.6, -4.4), P(4.6, -8.4)], c.hair, { smooth: false, d: 0.3 });
            // とがった耳
            blob(ctx, [P(-2.2, 1.6), P(-5.4, 4.8), P(-1, 3.4)], c.skin, { smooth: false, d: 0.4 });
            // 曲がった角
            const horn = (fx, uy, sx, col) => blob(ctx, [P(fx, uy), P(fx + 2.6 * sx, uy + 0.6), P(fx + 4.4 * sx, uy + 3.6), P(fx + 3.6 * sx, uy + 7.4), P(fx + 1.4 * sx, uy + 9), P(fx + 2.4 * sx, uy + 6), P(fx + 1.8 * sx, uy + 3.2)], col, { d: 0.8 });
            horn(-2, 5.4, -1, shade(c.horn, 0.85));
            horn(2.2, 5.6, 1, c.horn);
            // 額の逆五芒星
            detail(ctx, (g) => {
                const p = P(3.4, 3.8);
                g.strokeStyle = c.gold; g.lineWidth = 0.35;
                g.beginPath();
                for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i * 4 * Math.PI) / 5; i ? g.lineTo(p[0] + Math.cos(a) * 1.3, p[1] + Math.sin(a) * 1.3) : g.moveTo(p[0] + Math.cos(a) * 1.3, p[1] + Math.sin(a) * 1.3); }
                g.closePath(); g.stroke();
            });
        },
        drawWeapon(ctx, J, c) {
            // 下向きの松明
            const a = J.weaponA - 90;
            const end = along(J.fHand, a, 12);
            limb(ctx, along(J.fHand, a + 180, 3), end, 1.6, 2.2, "#5a3a24", 0.4);
            detail(ctx, (g) => {
                const ph = J.tm * 9;
                g.globalCompositeOperation = "lighter";
                for (let i = 0; i < 3; i++) {
                    const h = 6 + Math.sin(ph + i * 2) * 1.6;
                    g.fillStyle = ["rgba(255,90,30,0.7)", "rgba(255,170,40,0.7)", "rgba(255,240,150,0.8)"][i];
                    const w = 2.6 - i * 0.7;
                    g.beginPath(); g.moveTo(end[0] - w, end[1]); g.quadraticCurveTo(end[0] - w * 0.8, end[1] - h * 0.6, end[0] + Math.sin(ph + i) * 0.8, end[1] - h); g.quadraticCurveTo(end[0] + w * 0.8, end[1] - h * 0.6, end[0] + w, end[1]); g.fill();
                }
            });
        },
        drawLegs(ctx, J, c) {
            // 獣の脚の毛並み
            line(ctx, along(J.fKnee, J.fThighA + 180, 4), J.fKnee, 0.3, shade(c.pants, 0.6), 0.7);
        },
        weaponLen: 12,
    },

    // XVIII 月: ルナ。銀髪、狼の耳としっぽ、藍色の衣、雫の模様、三日月の刃
    moon: {
        body: scaled(0.97, { armW: 3.8, legW: 5.0 }),
        col: {
            skin: "#f4e6ec", hair: "#e6eaf6", cloth: "#3a3a7a", sleeve: "#3a3a7a", glove: "#c8d0f0", pants: "#2e2e68", boots: "#dcdff2", shoes: "#a8acd0",
            gold: "#f8e8a0", eye: "#e8b030", fur: "#c4c8d6", dew: "#f8d860", blade: "#e8eefa",
        },
        drawBack(ctx, J, c) {
            // 狼のしっぽ
            const t0 = J.hip;
            const sw = Math.sin(J.tm * 3.4) * 2 + (J.cs ?? J.sw ?? 0) * 5;
            blob(ctx, [[t0[0] - 2, t0[1] - 1], [t0[0] - 8 + sw * 0.5, t0[1] + 1], [t0[0] - 14 + sw, t0[1] + 7], [t0[0] - 12 + sw, t0[1] + 11], [t0[0] - 7, t0[1] + 7], [t0[0] - 2, t0[1] + 3]], c.fur, { d: 1.2 });
            // 長い銀髪
            const r0 = headPt(J, -2, 3);
            const sway = (J.cs ?? J.sw ?? 0) * 10 + Math.sin(J.tm * 2.6) * 1.6;
            blob(ctx, [headPt(J, -6.5, 3), headPt(J, 1, 7), headPt(J, -1, -4), [r0[0] - 5 + sway * 0.6, r0[1] + 18], [r0[0] - 8 + sway, r0[1] + 28], [r0[0] - 12 + sway, r0[1] + 24], [r0[0] - 10 + sway * 0.6, r0[1] + 12]], c.hair, { d: 1.4 });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.0, chest: 1.5, ww: 2.9, hw: 4.4 }, c.cloth);
            skirtForm(ctx, J, { top: 4.6, bottom: 7, len: 9, jag: 1.2, trim: c.gold }, shade(c.cloth, 1.2), pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 胸の三日月の紋章と雫の模様
            detail(ctx, (g) => {
                const p = S(1.4, -5);
                g.fillStyle = c.gold; g.beginPath(); g.arc(p[0], p[1], 1.8, 0, Math.PI * 2); g.fill();
                g.fillStyle = c.cloth; g.beginPath(); g.arc(p[0] + 0.8, p[1] - 0.4, 1.5, 0, Math.PI * 2); g.fill();
                [[-2.4, -9], [2.6, -11.6], [-1, -14]].forEach(([fx, uy]) => {
                    const q = S(fx, uy);
                    g.fillStyle = c.dew; g.beginPath(); g.moveTo(q[0], q[1] - 1.2); g.quadraticCurveTo(q[0] + 0.8, q[1], q[0], q[1] + 0.6); g.quadraticCurveTo(q[0] - 0.8, q[1], q[0], q[1] - 1.2); g.fill();
                });
            });
            limb(ctx, S(-4.2, -15.6), S(4.6, -15.4), 1.2, 1.2, c.gold, 0.3);
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "smile", brow: "#a8acc0", skin: c.skin });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.9, 2.4), P(5.4, 3), P(4.4, 1.4), P(2.4, 3.2), P(0.4, 2), P(-3.2, 0.6), P(-4.4, -3)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            strands(ctx, J, [[[-4.4, 5], [0, 5], [4, 3.6]], [[-5, 2.4], [-2.4, 2.4], [0.6, 1.4]]], "#a0a8c8");
            // 狼の耳
            const ear = (fx, col) => {
                blob(ctx, [P(fx - 2, 6), P(fx, 11.4), P(fx + 2.2, 6.4)], col, { smooth: false, d: 0.6 });
                blob(ctx, [P(fx - 0.9, 6.6), P(fx, 9.6), P(fx + 1.1, 6.8)], "#f0b8c8", { smooth: false, d: 0, flat: true, noOutline: true });
            };
            ear(-3.4, shade(c.hair, 0.9));
            ear(1.6, c.hair);
            // 三日月の髪飾り
            detail(ctx, (g) => { const p = P(4.6, 5.2); g.fillStyle = c.gold; g.beginPath(); g.arc(p[0], p[1], 1.4, 0, Math.PI * 2); g.fill(); g.fillStyle = c.hair; g.beginPath(); g.arc(p[0] + 0.7, p[1] - 0.3, 1.2, 0, Math.PI * 2); g.fill(); });
        },
        drawWeapon(ctx, J, c) {
            // 三日月の刃
            const a = J.weaponA - 90;
            const center = along(J.fHand, a, 3);
            const outer = [], inner = [];
            for (let i = 0; i <= 10; i++) {
                const k = i / 10;
                const ang = a - 80 + k * 160;
                outer.push(along(center, ang, 8));
                inner.push(along(along(center, a, 2.6), ang, 6 + Math.sin(k * Math.PI) * -1.2));
            }
            blob(ctx, [...outer, ...inner.reverse()], c.blade, { smooth: false, d: 0.8 });
            detail(ctx, (g) => { g.globalCompositeOperation = "lighter"; g.strokeStyle = "rgba(180,200,255,0.6)"; g.lineWidth = 0.6; g.beginPath(); outer.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke(); });
        },
        weaponLen: 10,
    },

    // V 法王: ベネディクト。三重冠、赤い法衣と白い肩帯、交差した鍵、三重十字の杖
    hierophant: {
        robe: true, // 長いすそ: 手前の足をすその下に描く
        body: scaled(1.08, { armW: 5.0, legW: 6.0, torsoW: 13 }),
        col: {
            skin: "#e8c0a0", hair: "#e4e4e4", cloth: "#c83038", sleeve: "#c83038", glove: "#f4f0e8", pants: "#c83038", boots: "#7a2a20", shoes: "#5a1a14",
            gold: "#f2cc4a", white: "#f6f2ea", eye: "#5a3a24", cope: "#8a1c24",
        },
        drawBack(ctx, J, c) {
            cape(ctx, J, { a: bodyPt(J, J.sh, -1.5, 0.5), len: 36, w: 14 }, c.cope);
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 6.2, chest: 1.4, ww: 4.6, hw: 5.4, len: 21.6 }, c.cloth, 1.4);
            skirtForm(ctx, J, { top: 5.4, bottom: 9, len: 24, flare: 1.5, trim: c.gold }, c.pants, pose);
            skirtForm(ctx, J, { top: 2.6, bottom: 3.4, len: 23 }, c.white, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 白い肩帯(黒い十字つき)
            blob(ctx, [S(-5.4, 0.8), S(5.6, 1), S(1.6, -5), S(1.8, -17), S(-0.2, -17), S(-0.4, -5)], c.white, { d: 0.8 });
            detail(ctx, (g) => {
                g.strokeStyle = "#1a1018"; g.lineWidth = 0.55;
                [[-3, -0.6], [3.4, -0.4], [0.8, -9], [0.8, -14]].forEach(([fx, uy]) => { const q = S(fx, uy); g.beginPath(); g.moveTo(q[0] - 0.9, q[1]); g.lineTo(q[0] + 0.9, q[1]); g.moveTo(q[0], q[1] - 0.9); g.lineTo(q[0], q[1] + 0.9); g.stroke(); });
            });
            limb(ctx, S(-5, -18.4), S(5.4, -18.2), 1.8, 1.8, c.gold, 0.4);
            // 腰の交差した鍵
            detail(ctx, (g) => {
                const q = S(-3.6, -20.4);
                [[0.7, "#f2cc4a"], [-0.7, "#d8dce8"]].forEach(([r, col]) => {
                    g.save(); g.translate(q[0], q[1]); g.rotate(r);
                    g.strokeStyle = "#24140e"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -4); g.lineTo(0, 3); g.stroke();
                    g.strokeStyle = col; g.lineWidth = 0.7; g.stroke();
                    g.beginPath(); g.arc(0, -5, 1.2, 0, Math.PI * 2); g.stroke();
                    g.restore();
                });
            });
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "flat", brow: "#c8c8c8", skin: c.skin, lashW: 0.5 });
            const P = (fx, uy) => headPt(J, fx, uy);
            // 短い白ひげ
            blob(ctx, [P(0, -2), P(6.4, -1.6), P(5.8, -5.4), P(3.4, -7.4), P(1, -5.6)], c.hair, { d: 0.6 });
            blob(ctx, [P(-6, 1), P(-5.4, 4.4), P(-3, 4.6), P(-4.4, 1.2), P(-5, -1.6)], c.hair, { d: 0.6 });
            // 三重冠(段ごとに金の輪)
            blob(ctx, [P(-5.2, 4.6), P(5.6, 5.2), P(5.2, 9.6), P(3.4, 13.8), P(0.4, 15.6), P(-2.6, 13.8), P(-4.6, 9.6)], c.white, { d: 1 });
            [5.2, 8.6, 12].forEach((uy, i) => limb(ctx, P(-4.8 + i * 0.8, uy), P(5.2 - i * 0.8, uy + 0.4), 1.3, 1.3, c.gold, 0.3));
            detail(ctx, (g) => {
                const tq = P(0.4, 16);
                g.strokeStyle = c.gold; g.lineWidth = 0.8;
                g.beginPath(); g.moveTo(tq[0], tq[1]); g.lineTo(tq[0], tq[1] - 3); g.moveTo(tq[0] - 1.2, tq[1] - 2); g.lineTo(tq[0] + 1.2, tq[1] - 2); g.stroke();
            });
        },
        drawWeapon(ctx, J, c) {
            // 三重十字の杖
            const a = J.weaponA - 90;
            const top = along(J.fHand, a, 22);
            limb(ctx, along(J.fHand, a + 180, 10), top, 1.6, 1.4, c.gold, 0.4);
            [0, 2.6, 5.2].forEach((d, i) => { const q = along(top, a + 180, 1.4 + d); limb(ctx, along(q, a + 90, 2 + i * 0.8), along(q, a - 90, 2 + i * 0.8), 1.1, 1.1, c.gold, 0.3); });
        },
        weaponLen: 22,
    },

    // VI 恋人: エデン。白い天使の翼、花冠、白いドレスとハートのリボン、弓
    lovers: {
        robe: true, // 長いすそ: 手前の足をすその下に描く
        body: scaled(0.96, { armW: 3.6, legW: 4.8 }),
        col: {
            skin: "#fbe2d4", hair: "#f0a878", cloth: "#fbf4f4", sleeve: "#fbe2d4", pants: "#fbe2d4", boots: "#f8ece4", shoes: "#e8c8b8",
            gold: "#f2cc4a", pink: "#f888b8", wing: "#ffffff", eye: "#e05888", rose: "#f86890",
        },
        drawBack(ctx, J, c) {
            // 天使の翼(羽根を重ねる)
            const base = bodyPt(J, J.sh, -2, -3);
            const flap = Math.sin(J.tm * 4) * 5;
            const wing = (k, col) => {
                for (let i = 0; i < 6; i++) {
                    // 背中から斜め上(後ろ)へ広がる羽根。0 = 真下、180 = 真上、マイナス = 後ろ
                    const a = -168 + i * 17 + flap;
                    const len = (20 - i * 1.6) * k;
                    const tip = along(base, a, len);
                    const mid = along(base, a, len * 0.55);
                    blob(ctx, [base, along(mid, a + 90, 2.8 * k), tip, along(mid, a - 90, 1.6 * k)], col, { d: 0.6, hi: false });
                }
            };
            wing(0.85, "#e8e8f4");
            wing(1, c.wing);
            const r0 = headPt(J, -2, 3);
            const sway = (J.cs ?? J.sw ?? 0) * 8 + Math.sin(J.tm * 2.4) * 1.4;
            blob(ctx, [headPt(J, -6.6, 3), headPt(J, 1, 7.4), headPt(J, -2, -3), [r0[0] - 3 + sway * 0.5, r0[1] + 14], [r0[0] - 7 + sway, r0[1] + 20], [r0[0] - 10 + sway, r0[1] + 16], [r0[0] - 9, r0[1] + 5]], c.hair, { d: 1.3 });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 3.8, chest: 1.5, ww: 2.8, hw: 4.2 }, c.cloth);
            skirtForm(ctx, J, { top: 4.4, bottom: 8, len: 15, flare: 2, trim: c.pink }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            limb(ctx, S(-4, -14.4), S(4.4, -14.2), 1.8, 1.8, c.pink, 0.4);
            // 胸のハート
            detail(ctx, (g) => {
                const q = S(1.6, -4.4);
                g.fillStyle = c.rose; g.beginPath(); g.moveTo(q[0], q[1] + 1.6); g.bezierCurveTo(q[0] - 2.6, q[1] - 0.4, q[0] - 1.2, q[1] - 2.6, q[0], q[1] - 1); g.bezierCurveTo(q[0] + 1.2, q[1] - 2.6, q[0] + 2.6, q[1] - 0.4, q[0], q[1] + 1.6); g.fill();
            });
            // 腰のリボン
            const k = S(-3.6, -14.4);
            blob(ctx, [k, [k[0] - 4, k[1] + 2], [k[0] - 3, k[1] + 7 + (J.cs ?? J.sw ?? 0)], [k[0] - 1, k[1] + 2]], c.pink, { d: 0.4 });
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "smile", brow: "#c07848", skin: c.skin, cheek: true });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.9, 2.4), P(5.4, 3), P(4.4, 1.4), P(2.4, 3.2), P(0.4, 2), P(-3.2, 0.6), P(-4.4, -3)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            strands(ctx, J, [[[-4.4, 5], [0, 5], [4, 3.6]], [[-5, 2.4], [-2.4, 2.4], [0.6, 1.4]]], "#c87848");
            [[-4, 6.4, c.rose], [-1.6, 7.2, "#fbf4f0"], [1, 7.4, c.rose], [3.4, 6.6, "#fbf4f0"]].forEach(([fx, uy, col]) => rose(ctx, P(fx, uy), 1.2, col));
        },
        drawWeapon(ctx, J, c) {
            // 弓(手で握り、上下に弧)
            const a = J.weaponA - 90;
            const up = along(J.fHand, a - 90, 13), dn = along(J.fHand, a + 90, 13); // 握りから直角に上下へ
            const ctl = along(J.fHand, a, 9);
            detail(ctx, (g) => {
                g.strokeStyle = "#24140e"; g.lineWidth = 2; g.lineCap = "round";
                g.beginPath(); g.moveTo(up[0], up[1]); g.quadraticCurveTo(ctl[0], ctl[1], dn[0], dn[1]); g.stroke();
                g.strokeStyle = c.gold; g.lineWidth = 1.1; g.stroke();
                g.strokeStyle = "rgba(255,240,240,0.9)"; g.lineWidth = 0.3; g.beginPath(); g.moveTo(up[0], up[1]); g.lineTo(dn[0], dn[1]); g.stroke();
            });
        },
        weaponLen: 6,
        weaponRestA: { win: 90 }, // 弓は向きと直角に張るので、勝利では弓を縦に
    },

    // IX 隠者: オルド。灰色のフードと外套、白く長いひげ、星のランタン、杖
    hermit: {
        robe: true, // 長いすそ: 手前の足をすその下に描く
        body: scaled(1.0, { armW: 4.4, legW: 5.2 }),
        col: {
            skin: "#d8b8a0", hair: "#e4e4e8", cloth: "#7a7a88", sleeve: "#7a7a88", pants: "#6a6a78", boots: "#4a3a30", shoes: "#3a2a20",
            hood: "#5c5c6a", lantern: "#ffe880", wood: "#7a5a38", eye: "#4a5a8a",
        },
        drawBack(ctx, J, c) {
            cape(ctx, J, { a: bodyPt(J, J.sh, -1.5, 0.5), len: 38, w: 12, jag: 1.8 }, c.hood);
        },
        drawBackHand(ctx, J, c, pose) {
            this.drawWeaponBehind?.(ctx, J, c, pose); // 手に持つ物(ドット絵では絵の後ろに重ねる)
        },
        drawWeaponBehind(ctx, J, c) {
            // 星のランタン
            const h = J.bHand;
            const top = [h[0], h[1] + 1];
            line(ctx, top, [h[0], h[1] + 3], 0.4, "#5a4a3a");
            blob(ctx, [[h[0] - 2.6, h[1] + 3], [h[0] + 2.6, h[1] + 3], [h[0] + 3, h[1] + 7], [h[0] + 2.2, h[1] + 10], [h[0] - 2.2, h[1] + 10], [h[0] - 3, h[1] + 7]], "#c8a050", { smooth: false, d: 0.4 });
            detail(ctx, (g) => {
                const cx = h[0], cy = h[1] + 6.6;
                g.globalCompositeOperation = "lighter";
                const grd = g.createRadialGradient(cx, cy, 0, cx, cy, 12);
                grd.addColorStop(0, "rgba(255,240,160,0.7)"); grd.addColorStop(1, "rgba(255,220,120,0)");
                g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, 12, 0, Math.PI * 2); g.fill();
                g.globalCompositeOperation = "source-over";
                g.fillStyle = "#fffbe0"; g.beginPath();
                for (let k = 0; k < 12; k++) { const r = k % 2 ? 0.9 : 2; const a = (k / 12) * Math.PI * 2; k ? g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
                g.closePath(); g.fill();
            });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 5, chest: 0.8, ww: 4, hw: 5 }, c.cloth);
            skirtForm(ctx, J, { top: 5, bottom: 7.4, len: 24, jag: 1.6 }, c.pants, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 縄の帯
            limb(ctx, S(-4.6, -17.6), S(5, -17.4), 1.4, 1.4, "#b8945a", 0.3);
            curve(ctx, S(3, -17.6), S(4, -21), S(3.4, -24), 0.8, "#b8945a");
            // ひだ
            curve(ctx, S(-1, -2), S(0.4, -9), S(-0.6, -16), 0.35, shade(c.cloth, 0.6));
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "flat", brow: "#e8e8ec", skin: c.skin, closed: true, lashW: 0.5 });
            const P = (fx, uy) => headPt(J, fx, uy);
            // 長い白ひげ
            blob(ctx, [P(-1, -1), P(6.6, -1.2), P(6.6, -7), P(4, -14), P(1.8, -15.4), P(0.6, -10), P(-1.8, -4)], c.hair, { d: 1 });
            strands(ctx, J, [[[1.6, -3], [2.6, -8], [3, -13]], [[4.2, -3], [4.8, -8], [4.2, -12]]], "#a8a8b0");
            // フード
            blob(ctx, [P(-8, -3), P(-7.8, 6), P(-2, 9.6), P(4, 9.2), P(7.6, 5.4), P(5.6, 6.4), P(0, 7.4), P(-5, 4.8), P(-6, -6)], c.hood, { d: 1.2 });
        },
        drawWeapon(ctx, J, c) {
            const a = J.weaponA - 90;
            limb(ctx, along(J.fHand, a + 180, 10), along(J.fHand, a, 24), 1.8, 1.6, c.wood, 0.5);
            ball(ctx, along(J.fHand, a, 24), 1.3, shade(c.wood, 1.2), 0.3);
        },
        weaponLen: 24,
    },

    // X 運命の輪: フォルトゥナ。背中で回る金の輪、青いツインテール、金の胴着
    wheel: {
        body: scaled(1.0, { armW: 4.0, legW: 5.0 }),
        col: {
            skin: "#f2d4b8", hair: "#3a6ab0", cloth: "#f2cc4a", sleeve: "#4a7ac8", pants: "#2a4a8a", boots: "#f2cc4a", shoes: "#c89a2a",
            gold: "#f2cc4a", eye: "#e8a020", wheel: "#f2cc4a", blue: "#2a4a8a",
        },
        drawBack(ctx, J, c) {
            // 背中の大きな輪(ゆっくり回る)
            const ctr = bodyPt(J, J.sh, -3, -4);
            const rot = J.tm * 1.2;
            detail(ctx, (g) => {
                g.save(); g.translate(ctr[0], ctr[1]); g.rotate(rot);
                g.globalCompositeOperation = "lighter";
                const grd = g.createRadialGradient(0, 0, 8, 0, 0, 18); grd.addColorStop(0, "rgba(255,220,120,0)"); grd.addColorStop(0.8, "rgba(255,220,120,0.25)"); grd.addColorStop(1, "rgba(255,220,120,0)");
                g.fillStyle = grd; g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.fill();
                g.globalCompositeOperation = "source-over";
                [[2.6, "#24140e"], [1.6, c.wheel]].forEach(([w, col]) => {
                    g.strokeStyle = col; g.lineWidth = w;
                    g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.stroke();
                    g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.stroke();
                    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 3, Math.sin(a) * 3); g.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); g.stroke(); }
                });
                g.fillStyle = c.blue;
                for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 8; g.beginPath(); g.arc(Math.cos(a) * 11.5, Math.sin(a) * 11.5, 1.1, 0, Math.PI * 2); g.fill(); }
                g.restore();
            });
            // ツインテール
            lock(ctx, headPt(J, -4, 4), -35, 16, 4, c.hair, J, 1);
            lock(ctx, headPt(J, -1, 5.6), -15, 15, 3.6, shade(c.hair, 0.9), J, 1);
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.0, chest: 1.5, ww: 2.9, hw: 4.4 }, c.cloth);
            skirtForm(ctx, J, { top: 4.6, bottom: 8, len: 11, flare: 2.4, trim: c.gold }, c.blue, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 錬金術の印(☿ ♀ ♄ ≈)
            detail(ctx, (g) => {
                g.strokeStyle = "#8a5a10"; g.lineWidth = 0.4;
                const q = S(1.2, -6);
                g.beginPath(); g.arc(q[0], q[1], 1.2, 0, Math.PI * 2); g.moveTo(q[0], q[1] + 1.2); g.lineTo(q[0], q[1] + 3); g.moveTo(q[0] - 1, q[1] + 2.2); g.lineTo(q[0] + 1, q[1] + 2.2); g.stroke();
                g.beginPath(); g.arc(q[0], q[1] - 1.6, 1, Math.PI * 0.1, Math.PI * 0.9, true); g.stroke();
            });
            limb(ctx, S(-4.2, -15.4), S(4.6, -15.2), 1.4, 1.4, c.blue, 0.4);
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "grin", brow: "#2a4a80", skin: c.skin });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.9, 2.4), P(5.4, 3), P(4.4, 1.4), P(2.4, 3.2), P(0.4, 2), P(-3.2, 0.6), P(-4.4, -3)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            // 輪の髪飾り
            detail(ctx, (g) => {
                const q = P(-1, 7.2);
                g.strokeStyle = "#24140e"; g.lineWidth = 1.6; g.beginPath(); g.arc(q[0], q[1], 2.2, 0, Math.PI * 2); g.stroke();
                g.strokeStyle = c.gold; g.lineWidth = 0.9; g.stroke();
                for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + J.tm; g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0] + Math.cos(a) * 2.2, q[1] + Math.sin(a) * 2.2); g.stroke(); }
            });
        },
        drawWeapon(ctx, J, c) {
            // 手の中で回る小さな輪
            const q = along(J.fHand, J.weaponA - 90, 3);
            detail(ctx, (g) => {
                g.save(); g.translate(q[0], q[1]); g.rotate(J.tm * 6);
                g.strokeStyle = "#24140e"; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.stroke();
                g.strokeStyle = c.gold; g.lineWidth = 1.1; g.stroke();
                g.lineWidth = 0.6; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 4, Math.sin(a) * 4); g.stroke(); }
                g.restore();
            });
        },
        weaponLen: 6,
    },

    // XI 正義: アストレア。四角い宝石の冠、赤い衣と緑のマント、まっすぐな剣、天秤
    justice: {
        robe: true, // 長いすそ: 手前の足をすその下に描く
        body: scaled(1.02, { armW: 4.0, legW: 5.0 }),
        col: {
            skin: "#f4d4b8", hair: "#6a2a2a", cloth: "#c83040", sleeve: "#c83040", pants: "#c83040", boots: "#5a3020", shoes: "#3a1c10",
            gold: "#f2cc4a", cloak: "#3a7a5a", eye: "#7a3a2a", blade: "#e4ecf6",
        },
        drawBack(ctx, J, c) {
            cape(ctx, J, { a: bodyPt(J, J.sh, -1.5, 0.5), len: 34, w: 12 }, c.cloak);
            const r0 = headPt(J, -2, 3);
            const sway = (J.cs ?? J.sw ?? 0) * 8 + Math.sin(J.tm * 2.2) * 1.2;
            blob(ctx, [headPt(J, -6.5, 3), headPt(J, 1, 7), headPt(J, -1, -4), [r0[0] - 5 + sway * 0.6, r0[1] + 18], [r0[0] - 8 + sway, r0[1] + 26], [r0[0] - 11 + sway, r0[1] + 22], [r0[0] - 10 + sway * 0.6, r0[1] + 11]], c.hair, { d: 1.3 });
        },
        drawBackHand(ctx, J, c, pose) {
            this.drawWeaponBehind?.(ctx, J, c, pose); // 手に持つ物(ドット絵では絵の後ろに重ねる)
        },
        drawWeaponBehind(ctx, J, c) {
            // 天秤
            const h = J.bHand;
            const top = [h[0], h[1] - 1];
            detail(ctx, (g) => {
                g.strokeStyle = "#24140e"; g.lineWidth = 1.4;
                const beam = () => { g.beginPath(); g.moveTo(top[0] - 6, top[1]); g.lineTo(top[0] + 6, top[1]); [-6, 6].forEach((dx) => { g.moveTo(top[0] + dx, top[1]); g.lineTo(top[0] + dx - 2, top[1] + 5); g.moveTo(top[0] + dx, top[1]); g.lineTo(top[0] + dx + 2, top[1] + 5); }); g.stroke(); };
                beam(); g.strokeStyle = c.gold; g.lineWidth = 0.7; beam();
                g.fillStyle = c.gold; [-6, 6].forEach((dx) => { g.beginPath(); g.ellipse(top[0] + dx, top[1] + 5.4, 2.6, 0.9, 0, 0, Math.PI); g.fill(); });
            });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.2, chest: 1.5, ww: 3, hw: 4.6 }, c.cloth);
            skirtForm(ctx, J, { top: 4.8, bottom: 8.4, len: 23, flare: 1.4, trim: c.gold }, c.pants, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 胸の四角い留め金と緑の肩掛け
            blob(ctx, [S(-4.4, 1.2), S(-0.6, 1.4), S(-1.6, -11), S(-4.6, -12)], c.cloak, { d: 0.8 });
            detail(ctx, (g) => { const q = S(1.4, -1.6); g.fillStyle = c.gold; g.fillRect(q[0] - 1.6, q[1] - 1.6, 3.2, 3.2); g.fillStyle = "#58c8a8"; g.fillRect(q[0] - 0.8, q[1] - 0.8, 1.6, 1.6); });
            limb(ctx, S(-4.4, -15.6), S(4.8, -15.4), 1.4, 1.4, c.gold, 0.4);
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "flat", brow: "#4a1a1a", skin: c.skin, angry: true });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.9, 2.4), P(5.6, 3.6), P(4, 2.4), P(1, 3.6), P(-2.4, 1.4), P(-4.4, -3)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            // 四角い宝石の冠
            blob(ctx, [P(-5, 5.4), P(5.4, 6), P(5.2, 9.4), P(2.2, 8.6), P(0.2, 11.4), P(-1.8, 8.6), P(-4.8, 9.2)], c.gold, { smooth: false, d: 0.8 });
            detail(ctx, (g) => { const q = P(0.2, 8.2); g.fillStyle = "#58c8a8"; g.save(); g.translate(q[0], q[1]); g.rotate((J.headA * Math.PI) / 180); g.fillRect(-1.1, -1.1, 2.2, 2.2); g.restore(); });
        },
        drawWeapon(ctx, J, c) {
            const a = J.weaponA - 90;
            const tip = along(J.fHand, a, 24);
            blob(ctx, [along(J.fHand, a - 90, 1.1), along(along(J.fHand, a, 21), a - 90, 1), tip, along(along(J.fHand, a, 21), a + 90, 1), along(J.fHand, a + 90, 1.1)], c.blade, { smooth: false, d: 0.5 });
            line(ctx, along(J.fHand, a, 2), along(J.fHand, a, 21), 0.3, "#9aa4b8");
            limb(ctx, along(J.fHand, a + 90, 3), along(J.fHand, a - 90, 3), 1.3, 1.3, c.gold, 0.3);
            ball(ctx, along(J.fHand, a + 180, 2.6), 1, c.gold, 0.3);
        },
        weaponLen: 24,
    },

    // XII 吊られた男: オーディン。後光、青い上着に赤いタイツ、黄色い靴、肩にかけた縄
    hanged: {
        body: scaled(1.0, { armW: 4.2, legW: 5.2 }),
        col: {
            skin: "#f0c8a8", hair: "#e8c060", cloth: "#3a5aa8", sleeve: "#3a5aa8", pants: "#c83038", boots: "#c83038", shoes: "#f2cc4a",
            gold: "#f2cc4a", rope: "#b8945a", eye: "#3a6aa8",
        },
        drawBack(ctx, J, c) {
            // 後光
            const q = headPt(J, -0.4, 0.6);
            detail(ctx, (g) => {
                g.globalCompositeOperation = "lighter";
                const grd = g.createRadialGradient(q[0], q[1], 5, q[0], q[1], 13);
                grd.addColorStop(0, "rgba(255,230,140,0)"); grd.addColorStop(0.6, "rgba(255,230,140,0.55)"); grd.addColorStop(1, "rgba(255,230,140,0)");
                g.fillStyle = grd; g.beginPath(); g.arc(q[0], q[1], 13, 0, Math.PI * 2); g.fill();
                g.globalCompositeOperation = "source-over";
                g.strokeStyle = "rgba(255,220,120,0.9)"; g.lineWidth = 0.8; g.beginPath(); g.arc(q[0], q[1], 9.6, 0, Math.PI * 2); g.stroke();
            });
            lock(ctx, headPt(J, -4.6, 0), -20, 7, 3.4, c.hair, J, 0.6);
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.8, chest: 1, ww: 3.6, hw: 4.6 }, c.cloth);
            skirtForm(ctx, J, { top: 4.8, bottom: 6, len: 6, trim: c.gold }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 金のボタンと帯
            detail(ctx, (g) => { for (let i = 0; i < 4; i++) { const q = S(2.4, -3 - i * 3.4); g.fillStyle = c.gold; g.beginPath(); g.arc(q[0], q[1], 0.6, 0, Math.PI * 2); g.fill(); } });
            limb(ctx, S(-4.4, -17.2), S(4.8, -17), 1.4, 1.4, c.gold, 0.4);
            // 肩から斜めにかけた縄(編み目)
            const a1 = S(-4, 0.6), a2 = S(4.4, -16);
            limb(ctx, a1, a2, 1.6, 1.6, c.rope, 0.3);
            detail(ctx, (g) => { g.strokeStyle = shade(c.rope, 0.55); g.lineWidth = 0.3; for (let k = 0; k <= 1; k += 0.08) { const q = [a1[0] + (a2[0] - a1[0]) * k, a1[1] + (a2[1] - a1[1]) * k]; g.beginPath(); g.moveTo(q[0] - 0.7, q[1] - 0.4); g.lineTo(q[0] + 0.7, q[1] + 0.4); g.stroke(); } });
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "smile", brow: "#a8803a", skin: c.skin, closed: true });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.6, 3), P(4.6, 3.4), P(3.2, 1.8), P(1.2, 3.4), P(-1.6, 1.8), P(-4.4, -2)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            strands(ctx, J, [[[-4, 5.6], [0, 5.4], [4, 4]], [[-5.2, 2.6], [-3, 2], [-0.6, 1.4]]], "#a8802a");
        },
        drawFront(ctx, J, c) {
            // 手に巻いた縄の端
            curve(ctx, J.fHand, along(J.fHand, J.fForeA + 30, 4), along(J.fHand, J.fForeA + 10, 7), 1.2, c.rope);
        },
        weaponLen: 6,
    },
    // XIV 節制: イリス。赤い翼の天使、白い衣、胸の三角、額の円、ふたつの杯のあいだを流れる水
    temperance: {
        robe: true, // 長いすそ: 手前の足をすその下に描く
        body: scaled(1.0, { armW: 3.9, legW: 4.9 }),
        col: {
            skin: "#f6dcc8", hair: "#d88848", cloth: "#f6f2ea", sleeve: "#f6f2ea", pants: "#f6f2ea", boots: "#e8dcc8", shoes: "#d8c8b0",
            gold: "#f2cc4a", wing: "#e85840", wing2: "#f8a070", eye: "#d86830", tri: "#f89030", water: "#88d0ff",
        },
        drawBack(ctx, J, c) {
            // 赤い翼
            const base = bodyPt(J, J.sh, -2, -3);
            const flap = Math.sin(J.tm * 3) * 4;
            const wing = (k, col) => {
                for (let i = 0; i < 7; i++) {
                    const a = -170 + i * 16 + flap;
                    const len = (24 - i * 1.8) * k;
                    const tip = along(base, a, len);
                    const mid = along(base, a, len * 0.55);
                    blob(ctx, [base, along(mid, a + 90, 3 * k), tip, along(mid, a - 90, 1.6 * k)], col, { d: 0.6, hi: false });
                }
            };
            wing(0.85, c.wing2);
            wing(1, c.wing);
            const r0 = headPt(J, -2, 3);
            const sway = (J.cs ?? J.sw ?? 0) * 8 + Math.sin(J.tm * 2.2) * 1.2;
            blob(ctx, [headPt(J, -6.6, 3), headPt(J, 1, 7.2), headPt(J, -1, -4), [r0[0] - 4 + sway * 0.6, r0[1] + 16], [r0[0] - 7 + sway, r0[1] + 22], [r0[0] - 10 + sway, r0[1] + 18], [r0[0] - 9.6 + sway * 0.5, r0[1] + 8]], c.hair, { d: 1.3 });
        },
        drawBackHand(ctx, J, c, pose) {
            this.drawWeaponBehind?.(ctx, J, c, pose); // 手に持つ物(ドット絵では絵の後ろに重ねる)
        },
        drawWeaponBehind(ctx, J, c) {
            // 金の杯
            const h = J.bHand;
            blob(ctx, [[h[0] - 2.8, h[1] - 3], [h[0] + 2.8, h[1] - 3], [h[0] + 2, h[1] + 0.6], [h[0], h[1] + 1.4], [h[0] - 2, h[1] + 0.6]], c.gold, { d: 0.4 });
            line(ctx, [h[0], h[1] + 1.4], [h[0], h[1] + 3.4], 0.6, shade(c.gold, 0.7));
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.0, chest: 1.4, ww: 2.9, hw: 4.4 }, c.cloth);
            skirtForm(ctx, J, { top: 4.6, bottom: 8.2, len: 23, flare: 1.6, trim: c.gold }, c.pants, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 胸の四角と、その中のオレンジの三角
            detail(ctx, (g) => {
                const q = S(1.4, -5);
                g.strokeStyle = "#8a6a30"; g.lineWidth = 0.4; g.strokeRect(q[0] - 2.4, q[1] - 2.4, 4.8, 4.8);
                g.fillStyle = c.tri; g.beginPath(); g.moveTo(q[0], q[1] - 1.8); g.lineTo(q[0] + 1.8, q[1] + 1.6); g.lineTo(q[0] - 1.8, q[1] + 1.6); g.closePath(); g.fill();
            });
            limb(ctx, S(-4.2, -15.6), S(4.6, -15.4), 1.2, 1.2, c.gold, 0.4);
            curve(ctx, S(-1, -2), S(0.4, -9), S(-0.4, -15), 0.3, shade(c.cloth, 0.7));
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "smile", brow: "#a85828", skin: c.skin, closed: true });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.9, 2.4), P(5.2, 3.2), P(3.8, 1.8), P(1.4, 3.4), P(-1.8, 1.6), P(-4.4, -3)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            strands(ctx, J, [[[-4.4, 5], [0, 5], [4, 3.6]], [[-5, 2.4], [-2.4, 2.4], [0.6, 1.4]]], "#a85828");
            // 額の金の円(太陽)
            detail(ctx, (g) => { const q = P(3.6, 4.6); g.fillStyle = c.gold; g.beginPath(); g.arc(q[0], q[1], 1.1, 0, Math.PI * 2); g.fill(); g.strokeStyle = "#fff8c8"; g.lineWidth = 0.3; g.stroke(); });
        },
        drawWeapon(ctx, J, c) {
            // 銀の杯
            const h = J.fHand;
            blob(ctx, [[h[0] - 2.8, h[1] - 3.4], [h[0] + 2.8, h[1] - 3.4], [h[0] + 2, h[1] + 0.4], [h[0], h[1] + 1.2], [h[0] - 2, h[1] + 0.4]], "#d8dce8", { d: 0.4 });
        },
        drawFront(ctx, J, c, pose) {
            this.drawWeaponFx?.(ctx, J, c, pose);
        },
        drawWeaponFx(ctx, J, c) {
            // 杯から杯へ流れる水
            const a = [J.fHand[0], J.fHand[1] - 3], b = [J.bHand[0], J.bHand[1] - 3];
            const m = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 6 + Math.sin(J.tm * 6) * 1.2];
            detail(ctx, (g) => {
                g.globalCompositeOperation = "lighter";
                g.strokeStyle = "rgba(120,200,255,0.45)"; g.lineWidth = 2.2; g.lineCap = "round";
                g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(m[0], m[1], b[0], b[1]); g.stroke();
                g.strokeStyle = "rgba(230,248,255,0.9)"; g.lineWidth = 0.6; g.stroke();
            });
        },
        weaponLen: 6,
    },

    // XVII 星: ステラ。銀青の長い髪、八芒星のティアラ、薄い水色の衣、ふたつの水差し
    star: {
        body: scaled(0.97, { armW: 3.6, legW: 4.7 }),
        col: {
            skin: "#f8e0d0", hair: "#b8d0f0", cloth: "#bfe4f8", sleeve: "#f8e0d0", pants: "#f8e0d0", boots: "#f8e0d0", shoes: "#e8c8b8",
            gold: "#f2cc4a", eye: "#3a88d0", jug: "#e8a858", star: "#fff4b0",
        },
        drawBack(ctx, J, c) {
            // 長くなびく髪
            const r0 = headPt(J, -2, 3);
            const sway = (J.cs ?? J.sw ?? 0) * 10 + Math.sin(J.tm * 2) * 1.8;
            blob(ctx, [headPt(J, -6.6, 3), headPt(J, 1, 7.4), headPt(J, -1, -4), [r0[0] - 5 + sway * 0.6, r0[1] + 20], [r0[0] - 9 + sway, r0[1] + 30], [r0[0] - 13 + sway, r0[1] + 26], [r0[0] - 11 + sway * 0.6, r0[1] + 12]], c.hair, { d: 1.3 });
            lock(ctx, headPt(J, -5, 1), -30, 18, 3.4, shade(c.hair, 0.9), J, 1.2);
        },
        drawBackHand(ctx, J, c, pose) {
            this.drawWeaponBehind?.(ctx, J, c, pose); // 手に持つ物(ドット絵では絵の後ろに重ねる)
        },
        drawWeaponBehind(ctx, J, c) {
            const h = J.bHand;
            blob(ctx, [[h[0] - 2.4, h[1] - 1], [h[0] + 2.4, h[1] - 1], [h[0] + 3, h[1] + 3], [h[0] + 2, h[1] + 6], [h[0] - 2, h[1] + 6], [h[0] - 3, h[1] + 3]], c.jug, { d: 0.5 });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 3.8, chest: 1.5, ww: 2.7, hw: 4.2 }, c.cloth);
            skirtForm(ctx, J, { top: 4.4, bottom: 7.4, len: 10, flare: 2, trim: "#ffffff", motif: (cx, q, i) => (i % 2 ? spot(cx, q, 0.5, "#ffffff") : null) }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            limb(ctx, S(-4, -14.6), S(4.4, -14.4), 1.1, 1.1, "#ffffff", 0.4);
            // 胸の小さな星
            detail(ctx, (g) => {
                const q = S(1.6, -4.6);
                g.fillStyle = c.star; g.beginPath();
                for (let i = 0; i < 16; i++) { const r = i % 2 ? 0.6 : 1.7; const a = (i / 16) * Math.PI * 2; i ? g.lineTo(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r) : g.moveTo(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r); }
                g.closePath(); g.fill();
            });
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "smile", brow: "#7898c0", skin: c.skin, cheek: true });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.9, 2.4), P(5.4, 3), P(4.4, 1.4), P(2.4, 3.2), P(0.4, 2), P(-3.2, 0.6), P(-4.4, -3)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            strands(ctx, J, [[[-4.4, 5], [0, 5], [4, 3.6]], [[-5, 2.4], [-2.4, 2.4], [0.6, 1.4]]], "#8aa8d8");
            // 八芒星のティアラ
            detail(ctx, (g) => {
                const q = P(0.4, 8.4);
                g.globalCompositeOperation = "lighter";
                const grd = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], 6); grd.addColorStop(0, "rgba(255,250,200,0.6)"); grd.addColorStop(1, "rgba(255,240,160,0)");
                g.fillStyle = grd; g.beginPath(); g.arc(q[0], q[1], 6, 0, Math.PI * 2); g.fill();
                g.globalCompositeOperation = "source-over";
                g.fillStyle = c.star; g.strokeStyle = "#a88828"; g.lineWidth = 0.3; g.beginPath();
                for (let i = 0; i < 16; i++) { const r = i % 2 ? 0.9 : 2.6; const a = (i / 16) * Math.PI * 2 + J.tm * 0.6; i ? g.lineTo(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r) : g.moveTo(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r); }
                g.closePath(); g.fill(); g.stroke();
            });
        },
        drawWeapon(ctx, J, c) {
            // 水差し(口から水がこぼれる)
            const h = J.fHand;
            blob(ctx, [[h[0] - 2.4, h[1] - 1], [h[0] + 2.4, h[1] - 1], [h[0] + 3, h[1] + 3], [h[0] + 2, h[1] + 6], [h[0] - 2, h[1] + 6], [h[0] - 3, h[1] + 3]], c.jug, { d: 0.5 });
            detail(ctx, (g) => {
                g.globalCompositeOperation = "lighter";
                g.strokeStyle = "rgba(150,215,255,0.6)"; g.lineWidth = 1; g.lineCap = "round";
                const k = Math.sin(J.tm * 8) * 0.6;
                g.beginPath(); g.moveTo(h[0] + 2.4, h[1] - 0.6); g.quadraticCurveTo(h[0] + 5 + k, h[1] + 2, h[0] + 5.4, h[1] + 9); g.stroke();
            });
        },
        weaponLen: 6,
    },

    // XIX 太陽: ヘリオ。金の短髪、ひまわりの冠と赤い羽根、白い上着、赤い旗
    sun: {
        body: scaled(0.95, { armW: 4.0, legW: 5.0 }),
        col: {
            skin: "#f4ccaa", hair: "#f6c848", cloth: "#fbf6e8", sleeve: "#fbf6e8", pants: "#f0a838", boots: "#8a5a30", shoes: "#6a3a1c",
            gold: "#f2cc4a", eye: "#e07820", flag: "#d83038", petal: "#ffd020", wood: "#8a6a40",
        },
        drawBack(ctx, J, c) {
            // 後ろの髪のはね
            lock(ctx, headPt(J, -5, 2), -40, 6, 3, c.hair, J, 0.5);
            lock(ctx, headPt(J, -5.6, -1), -15, 5, 2.6, c.hair, J, 0.5);
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.6, chest: 0.8, ww: 3.6, hw: 4.4 }, c.cloth);
            skirtForm(ctx, J, { top: 4.6, bottom: 6, len: 6, trim: c.gold }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            limb(ctx, S(-4.4, -16.8), S(4.8, -16.6), 1.4, 1.4, c.gold, 0.4);
            // 胸の太陽の刺しゅう
            detail(ctx, (g) => {
                const q = S(1.6, -5.4);
                g.strokeStyle = "#e8a020"; g.lineWidth = 0.35;
                for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.moveTo(q[0] + Math.cos(a) * 1.4, q[1] + Math.sin(a) * 1.4); g.lineTo(q[0] + Math.cos(a) * 2.6, q[1] + Math.sin(a) * 2.6); g.stroke(); }
                g.fillStyle = "#f8c030"; g.beginPath(); g.arc(q[0], q[1], 1.2, 0, Math.PI * 2); g.fill();
            });
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "grin", brow: "#c89020", skin: c.skin });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5.6, 5.6), P(0, 7.2), P(4.6, 6.2), P(6.6, 3.4), P(5.4, 3.6), P(5, 2), P(3, 3.8), P(1.6, 2.2), P(-0.6, 3.6), P(-3, 1.4), P(-4.8, -1.6)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            strands(ctx, J, [[[-4.4, 5], [0, 5.4], [4, 4]], [[-5, 2.4], [-2.6, 2.6], [0.4, 2]]], "#c89020");
            // ひまわりの冠と赤い羽根
            const fl = [[-4.4, 6.4], [-1.4, 7.6], [1.8, 7.6], [4.4, 6.4]].map(([fx, uy]) => P(fx, uy));
            fl.forEach((q, i) => {
                detail(ctx, (g) => {
                    g.fillStyle = c.petal;
                    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + i; g.beginPath(); g.ellipse(q[0] + Math.cos(a) * 1.4, q[1] + Math.sin(a) * 1.4, 1, 0.5, a, 0, Math.PI * 2); g.fill(); }
                    g.fillStyle = "#6a3a14"; g.beginPath(); g.arc(q[0], q[1], 0.8, 0, Math.PI * 2); g.fill();
                });
            });
            const fb = P(-2, 8.4);
            const sway = (J.cs ?? J.sw ?? 0) * 4 + Math.sin(J.tm * 3) * 1.5;
            blob(ctx, [fb, [fb[0] - 3 + sway * 0.4, fb[1] - 5], [fb[0] - 6 + sway, fb[1] - 10], [fb[0] - 2.4 + sway * 0.6, fb[1] - 7], [fb[0] + 0.8, fb[1] - 1]], c.flag, { d: 0.5 });
        },
        drawWeapon(ctx, J, c) {
            // 赤い旗(竿の先でなびく)
            // 竿は前腕の向き(b)へ伸ばし、旗は竿の先から後ろへなびかせる
            const b = J.weaponA, a = b + 180;
            const top = along(J.fHand, b, 24);
            limb(ctx, along(J.fHand, a, 7), top, 1.3, 1.1, c.wood, 0.4);
            ball(ctx, top, 1.2, c.gold, 0.3);
            const wv = Math.sin(J.tm * 7) * 1.6;
            const p1 = along(top, a, 1.6), p2 = along(top, a, 11);
            const back = (q, d) => along(q, b + 90, d);
            const pm = along(p1, a, 4.7);
            // ツバメの尾の旗(先が二股)
            blob(ctx, [p1, back(along(p1, a, 0.6 + wv * 0.3), 14), back(pm, 9.5 + wv * 0.5), back(along(p2, b, 0.6 - wv * 0.3), 14), p2], c.flag, { smooth: false, d: 0.6 });
            detail(ctx, (g) => { const q = back(pm, 4); g.fillStyle = c.gold; g.beginPath(); g.arc(q[0], q[1], 1.4, 0, Math.PI * 2); g.fill(); });
        },
        weaponLen: 26,
        weaponAlong: true, // weaponA がそのまま竿の向き(ちびの絵の持ち位置合わせ用)
    },

    // XX 審判: セラフィナ。大きな青白い翼、金の髪、白と青の衣、十字の旗をつけた金のラッパ
    judgement: {
        robe: true, // 長いすそ: 手前の足をすその下に描く
        body: scaled(1.03, { armW: 4.0, legW: 5.0 }),
        col: {
            skin: "#f6dccc", hair: "#f4d878", cloth: "#f6f4f8", sleeve: "#7a9ad8", pants: "#5a7ac0", boots: "#e8e4f0", shoes: "#a8a0c0",
            gold: "#f2cc4a", wing: "#f4f6ff", wing2: "#a8c0f0", eye: "#4a6ad0", cross: "#d83038",
        },
        drawBack(ctx, J, c) {
            // 大きな翼(上へ高く)
            const base = bodyPt(J, J.sh, -2, -3);
            const flap = Math.sin(J.tm * 2.4) * 4;
            const wing = (k, col) => {
                for (let i = 0; i < 8; i++) {
                    const a = -176 + i * 14 + flap;
                    const len = (30 - i * 2.2) * k;
                    const tip = along(base, a, len);
                    const mid = along(base, a, len * 0.55);
                    blob(ctx, [base, along(mid, a + 90, 3.2 * k), tip, along(mid, a - 90, 1.7 * k)], col, { d: 0.6, hi: false });
                }
            };
            wing(0.86, c.wing2);
            wing(1, c.wing);
            const r0 = headPt(J, -2, 3);
            const sway = (J.cs ?? J.sw ?? 0) * 8 + Math.sin(J.tm * 2.2) * 1.2;
            blob(ctx, [headPt(J, -6.6, 3), headPt(J, 1, 7.2), headPt(J, -1, -4), [r0[0] - 5 + sway * 0.6, r0[1] + 14], [r0[0] - 8 + sway, r0[1] + 19], [r0[0] - 11 + sway, r0[1] + 15], [r0[0] - 9.6 + sway * 0.5, r0[1] + 6]], c.hair, { d: 1.3 });
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 4.2, chest: 1.4, ww: 3, hw: 4.6 }, c.cloth);
            skirtForm(ctx, J, { top: 4.8, bottom: 8.6, len: 23, flare: 1.4, trim: c.gold }, c.pants, pose);
            skirtForm(ctx, J, { top: 2.4, bottom: 3, len: 22 }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 金の胸当ての縁と、赤い十字
            trimLine(ctx, [S(-3.6, 0.6), S(-2.6, -9), S(3.2, -9.4), S(4.6, -2)], c.gold, 0.6);
            detail(ctx, (g) => { const q = S(1.2, -4.6); g.fillStyle = c.cross; g.fillRect(q[0] - 0.5, q[1] - 2, 1, 4); g.fillRect(q[0] - 1.6, q[1] - 0.9, 3.2, 1); });
            limb(ctx, S(-4.4, -15.6), S(4.8, -15.4), 1.3, 1.3, c.gold, 0.4);
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "flat", brow: "#c8a040", skin: c.skin });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.9, 2.4), P(5.4, 3), P(4.4, 1.4), P(2.4, 3.2), P(0.4, 2), P(-3.2, 0.6), P(-4.4, -3)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            strands(ctx, J, [[[-4.4, 5], [0, 5], [4, 3.6]], [[-5, 2.4], [-2.4, 2.4], [0.6, 1.4]]], "#c8a040");
            // 細い金の輪の冠
            trimLine(ctx, [P(-5, 5.6), P(0, 7.6), P(5, 6.2)], c.gold, 0.7);
        },
        drawWeapon(ctx, J, c) {
            // 金のラッパと、十字の旗
            // ラッパは前腕の向きに伸ばし、旗はその下に垂らす
            const a = J.weaponA;
            const mouth = along(J.fHand, a, 14);
            limb(ctx, along(J.fHand, a + 180, 2), mouth, 1, 1.2, c.gold, 0.4);
            const b1 = along(mouth, a - 90, 3.4), b2 = along(mouth, a + 90, 3.4);
            blob(ctx, [along(mouth, a + 180, 3), b1, along(b1, a, 1), along(b2, a, 1), b2], c.gold, { smooth: false, d: 0.5 });
            const f0 = along(J.fHand, a, 5), f1 = along(J.fHand, a, 11);
            const dn = (q, d) => along(q, a - 90, d);
            blob(ctx, [f0, f1, dn(f1, 7 + Math.sin(J.tm * 4)), dn(f0, 7)], "#fbfaf6", { smooth: false, d: 0.4 });
            detail(ctx, (g) => {
                const cc = dn(along(J.fHand, a, 8), 3.6);
                g.fillStyle = c.cross; g.save(); g.translate(cc[0], cc[1]); g.rotate((a * Math.PI) / 180);
                g.fillRect(-2.6, -0.5, 5.2, 1); g.fillRect(-0.5, -2.6, 1, 5.2); g.restore();
            });
        },
        weaponLen: 14,
        weaponAlong: true,
    },

    // XXI 世界: アニマ。黒髪、月桂の冠、紫の帯をらせんに巻いた踊り手、両手に二本の杖
    world: {
        body: scaled(0.98, { armW: 3.6, legW: 4.8 }),
        col: {
            skin: "#f4d6c0", hair: "#3a2a3a", cloth: "#e8d8f4", sleeve: "#f4d6c0", pants: "#f4d6c0", boots: "#f4d6c0", shoes: "#c8a8d8",
            gold: "#f2cc4a", eye: "#8a4ac8", sash: "#8a3ab8", laurel: "#5a9a3a", ribbon: "#d83848",
        },
        drawBack(ctx, J, c) {
            const r0 = headPt(J, -2, 3);
            const sway = (J.cs ?? J.sw ?? 0) * 10 + Math.sin(J.tm * 2.6) * 1.6;
            blob(ctx, [headPt(J, -6.6, 3), headPt(J, 1, 7.4), headPt(J, -1, -4), [r0[0] - 4 + sway * 0.6, r0[1] + 18], [r0[0] - 8 + sway, r0[1] + 26], [r0[0] - 12 + sway, r0[1] + 22], [r0[0] - 10 + sway * 0.6, r0[1] + 10]], c.hair, { d: 1.3 });
            // 背中でなびく帯の端
            const q = bodyPt(J, J.sh, -3, -12);
            const sw2 = (J.cs ?? J.sw ?? 0) * 12 + Math.sin(J.tm * 3) * 3;
            blob(ctx, [q, [q[0] - 6 + sw2 * 0.4, q[1] + 6], [q[0] - 12 + sw2, q[1] + 16], [q[0] - 9 + sw2, q[1] + 17], [q[0] - 3 + sw2 * 0.3, q[1] + 7]], c.sash, { d: 0.6 });
        },
        drawBackHand(ctx, J, c, pose) {
            this.drawWeaponBehind?.(ctx, J, c, pose); // 手に持つ物(ドット絵では絵の後ろに重ねる)
        },
        drawWeaponBehind(ctx, J, c) {
            const a = J.bForeA ?? J.weaponA;
            const h = J.bHand;
            limb(ctx, along(h, a + 90, 6), along(h, a - 90, 6), 0.9, 0.9, "#fbf4e0", 0.3);
            ball(ctx, along(h, a + 90, 6.4), 0.9, c.gold, 0.2);
            ball(ctx, along(h, a - 90, 6.4), 0.9, c.gold, 0.2);
        },
        drawTorso(ctx, J, c, pose) {
            torsoForm(ctx, J, { sw: 3.8, chest: 1.5, ww: 2.7, hw: 4.2 }, c.cloth);
            skirtForm(ctx, J, { top: 4.4, bottom: 7, len: 8, flare: 2.4, trim: c.gold }, c.cloth, pose);
            const S = (fx, uy) => bodyPt(J, J.sh, fx, uy);
            // 体にらせんに巻いた紫の帯
            const band = (a1, a2, w) => blob(ctx, [S(a1[0], a1[1]), S(a2[0], a2[1]), S(a2[0], a2[1] - w), S(a1[0], a1[1] - w)], c.sash, { d: 0.5 });
            band([-4.2, 0.4], [4.6, -6.4], 2.6);
            band([-3.6, -11], [4.4, -18.4], 2.4);
            curve(ctx, S(-3.8, -1.4), S(0.4, -4.6), S(4.4, -7.6), 0.3, "#d8a8f8");
        },
        drawHead(ctx, J, c) {
            face(ctx, J, { eye: c.eye, mouth: "smile", brow: "#3a2a3a", skin: c.skin });
            const P = (fx, uy) => headPt(J, fx, uy);
            blob(ctx, [P(-6.4, 1), P(-5, 5.8), P(0, 7.2), P(4.6, 6.2), P(6.9, 2.4), P(5.6, 3.6), P(4, 2.4), P(1, 3.6), P(-2.4, 1.4), P(-4.4, -3)], c.hair, { d: 1 });
            hairShine(ctx, J, c.hair);
            strands(ctx, J, [[[-4.4, 5], [0, 5], [4, 3.6]], [[-5, 2.4], [-2.4, 2.4], [0.6, 1.4]]], "#6a5a6a");
            // 月桂の冠
            [[-5, 5.2, 150], [-3, 6.6, 170], [-0.6, 7.3, 185], [1.8, 7.3, 200], [4.2, 6.4, 215]].forEach(([fx, uy, d]) => leaf(ctx, P(fx, uy), d - 90 + (J.headA || 0), 2.6, c.laurel));
        },
        drawWeapon(ctx, J, c) {
            // 白い杖(両端に金の玉と赤いリボン)
            const a = J.weaponA - 90;
            const e1 = along(J.fHand, a, 7), e2 = along(J.fHand, a + 180, 7);
            limb(ctx, e2, e1, 0.95, 0.95, "#fbf4e0", 0.3);
            ball(ctx, e1, 1, c.gold, 0.2);
            ball(ctx, e2, 1, c.gold, 0.2);
            const sw = Math.sin(J.tm * 5) * 2;
            curve(ctx, e1, along(e1, a + 60, 4 + sw), along(e1, a + 120, 7), 0.6, c.ribbon);
        },
        weaponLen: 12,
    },
};

// 光るひび(石の割れ目から雷の光)
function crack(ctx, pts, col) {
    detail(ctx, (g) => {
        g.globalCompositeOperation = "lighter";
        g.strokeStyle = "rgba(255,150,40,0.45)"; g.lineWidth = 2.2; g.lineJoin = "round"; g.lineCap = "round";
        g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke();
        g.globalCompositeOperation = "source-over";
        g.strokeStyle = col; g.lineWidth = 0.7; g.stroke();
        g.strokeStyle = "#fff4c0"; g.lineWidth = 0.3; g.stroke();
    });
}
