/**
 * TAROT HEART の人形(骨格)描画 — アニメ調
 *
 * キャラは「関節の角度(ポーズ)」で動かす。ポーズは全キャラ共通なので、
 * キャラを増やすときは体格・色・小物(looks.js)と技(fighters.js)を足すだけでよい。
 *
 * 描画は2回に分ける:
 *   1. 輪郭線パス: すべての部品を輪郭色で、少し太らせて塗る(アニメの主線になる)
 *   2. 色パス: 影色で塗ってから、地の色を光の方向へ少しずらして重ねる(2段のアニメ塗り)
 * 部品は limb(太さの変わる腕・脚)/ ball(丸)/ blob(なめらかな多角形)/ detail(輪郭なしの描き込み)。
 *
 * ポーズ(右向き。角度は度):
 *   hx, hy  腰の位置のずれ(hy はマイナスで上)
 *   t       胴の前傾(+ で前へ)            h  頭の傾き
 *   fs, fe  前の腕: 肩(0 = 真下、+ で前へ振り上げる。胴の傾きに足される) / ひじ(+ で前へ曲げる)
 *   bs, be  後ろの腕
 *   fh, fk  前の脚: もも(0 = 真下、+ で前へ) / ひざ(+ ですねが後ろへ曲がる)
 *   bh, bk  後ろの脚
 *   w       武器の角度(前の前腕に対して)
 *   rot     体全体の回転(腰を中心に。- で後ろへ倒れる)   ly  1 で腰を床すれすれへ(寝転び)
 * 補間しない付加情報: sw(髪・マントの揺れ -1〜1)、tm(時刻。なびき用)、noW(武器なし)
 */

export const POSE_KEYS = ["hx", "hy", "t", "h", "fs", "fe", "bs", "be", "fh", "fk", "bh", "bk", "w", "rot", "ly"];

export function lerpPose(a, b, k) {
    const out = {};
    for (const key of POSE_KEYS) {
        const va = a[key] ?? 0;
        const vb = b[key] ?? 0;
        out[key] = va + (vb - va) * k;
    }
    return out;
}

const RAD = Math.PI / 180;
const dirDown = (deg) => [Math.sin(deg * RAD), Math.cos(deg * RAD)];

/** ポーズから関節の位置を出す。原点は足もとの床(右向き、y は上がマイナス) */
export function joints(body, pose) {
    const p = pose;
    const legLen = body.thigh + body.shin;
    const ly = p.ly || 0;
    const hip = [p.hx || 0, (-(legLen + 1) + (p.hy || 0)) * (1 - ly) - 5 * ly];
    const t = p.t || 0;
    const td = [Math.sin(t * RAD), -Math.cos(t * RAD)];
    const sh = [hip[0] + td[0] * body.torso, hip[1] + td[1] * body.torso];
    const neck = [sh[0] + td[0] * body.neck, sh[1] + td[1] * body.neck];
    const ha = t + (p.h || 0);
    const head = [neck[0] + Math.sin(ha * RAD) * body.headR, neck[1] - Math.cos(ha * RAD) * body.headR];
    const limb = (base, a1, a2, l1, l2) => {
        const d1 = dirDown(a1);
        const m = [base[0] + d1[0] * l1, base[1] + d1[1] * l1];
        const d2 = dirDown(a2);
        return [m, [m[0] + d2[0] * l2, m[1] + d2[1] * l2], a1, a2];
    };
    const fsA = (p.fs || 0) + t;
    const bsA = (p.bs || 0) + t;
    const [fElbow, fHand, , fForeA] = limb(sh, fsA, fsA + (p.fe || 0), body.upper, body.fore);
    const [bElbow, bHand, , bForeA] = limb(sh, bsA, bsA + (p.be || 0), body.upper, body.fore);
    const fhA = p.fh || 0;
    const bhA = p.bh || 0;
    const [fKnee, fFoot, , fShinA] = limb(hip, fhA, fhA - (p.fk || 0), body.thigh, body.shin);
    const [bKnee, bFoot, , bShinA] = limb(hip, bhA, bhA - (p.bk || 0), body.thigh, body.shin);
    return {
        hip, sh, neck, head, t, headA: ha, headR: body.headR,
        fElbow, fHand, bElbow, bHand, fKnee, fFoot, bKnee, bFoot,
        fForeA, bForeA, fShinA, bShinA, fUpperA: fsA, bUpperA: bsA, fThighA: fhA, bThighA: bhA,
        weaponA: fForeA + (p.w || 0),
        sw: p.sw || 0, tm: p.tm || 0, cs: p.cs ?? p.sw ?? 0, cl: p.cl || 0,
    };
}

// ---------------- 色 ----------------

const hexToRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = (r, g, b) => `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1)}`;

export function shade(hex, k) {
    const [r, g, b] = hexToRgb(hex);
    const f = (c) => Math.max(0, Math.min(255, c * k));
    return rgbToHex(f(r), f(g), f(b));
}
export function mix(a, b, k) {
    const A = hexToRgb(a), B = hexToRgb(b);
    return rgbToHex(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
}
/** アニメ塗りの影色: 暗くして少し青紫に寄せる */
export function shadowOf(hex) {
    return mix(shade(hex, 0.68), "#3a2860", 0.18);
}
export function lightOf(hex) {
    return mix(hex, "#fffaf0", 0.45);
}
/** 「逆位置」の配色: 色を反転して暗く紫寄りにする */
export function reverseColor(hex) {
    const [r0, g0, b0] = hexToRgb(hex);
    const r = (255 - r0) * 0.55 + 40, g = (255 - g0) * 0.4 + 10, b = (255 - b0) * 0.6 + 60;
    return rgbToHex(r, g, b);
}

// ---------------- 描画部品 ----------------

// 描画中の状態(drawPuppet が設定する)
const R = { pass: "fill", ow: 0.8, out: "#1c1226", lx: 0.55, ly: -0.83, back: false, hatch: true };

/** 点 base から角度 deg(0 = 真下、+ で前)に len 進んだ点 */
export function along(base, deg, len) {
    const d = dirDown(deg);
    return [base[0] + d[0] * len, base[1] + d[1] * len];
}
/** 頭の向きに沿った点(頭の中心から、前へ fx・上へ uy) */
export function headPt(J, fx, uy) {
    const a = (J.headA * Math.PI) / 180;
    return [J.head[0] + Math.cos(a) * fx + Math.sin(a) * uy, J.head[1] + Math.sin(a) * fx - Math.cos(a) * uy];
}

/** 形を描く。build(ctx) がパスを作る。d: 影の太さ(光の方向へ地の色をずらす量) */
/**
 * 形を描く。build(ctx) がパスを作る。
 * d: 影の太さ(光の方向へ地の色をずらす量) / bbox: [x0,y0,x1,y1](影の斜線の範囲) / size: 部品の太さ(ハイライトの幅に使う)
 * 色パスの重ね順: 影色 → 版画風の斜線(影の部分にだけ残る) → 地の色(光の方向へずらす) → ハイライト(さらに光の方向へずらす)
 */
function shapeDraw(ctx, build, col, d = 1.1, { flat = false, noOutline = false, bbox = null, size = 0 } = {}) {
    if (R.pass === "line") {
        if (noOutline) return;
        ctx.beginPath(); build(ctx);
        ctx.fillStyle = R.out; ctx.fill();
        ctx.lineWidth = R.ow * 2; ctx.strokeStyle = R.out; ctx.lineJoin = "round"; ctx.stroke();
        return;
    }
    const base = R.back ? shade(col, 0.82) : col;
    if (flat || d <= 0) { ctx.beginPath(); build(ctx); ctx.fillStyle = base; ctx.fill(); return; }
    ctx.save();
    ctx.beginPath(); build(ctx);
    const sh = shadowOf(base);
    ctx.fillStyle = sh; ctx.fill();
    ctx.clip();
    if (bbox && R.hatch) {
        // 版画のような斜線(影の側にだけ見える)
        const [x0, y0, x1, y1] = bbox;
        const h = y1 - y0;
        ctx.strokeStyle = shade(sh, 0.7); ctx.lineWidth = 0.18; ctx.globalAlpha = 0.42;
        ctx.beginPath();
        for (let k = x0 - h - 1; k < x1 + 1; k += 1.05) { ctx.moveTo(k, y1 + 1); ctx.lineTo(k + h + 2, y0 - 1); }
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    ctx.translate(R.lx * d, R.ly * d);
    ctx.beginPath(); build(ctx);
    if (bbox) {
        // 地の色は光の方向へ明るく、反対側を少し暗く(丸みを出す)
        const cx = (bbox[0] + bbox[2]) / 2, cy = (bbox[1] + bbox[3]) / 2;
        const r = Math.max(1, Math.min(bbox[2] - bbox[0], bbox[3] - bbox[1]) * 0.6 + 1);
        const gr = ctx.createLinearGradient(cx - R.lx * r, cy - R.ly * r, cx + R.lx * r, cy + R.ly * r);
        gr.addColorStop(0, shade(base, 0.8)); gr.addColorStop(0.5, base); gr.addColorStop(1, mix(base, "#ffffff", 0.2));
        ctx.fillStyle = gr;
    } else ctx.fillStyle = base;
    ctx.fill();
    if (size > 1.2) {
        // 光の当たる縁のハイライト
        const k = size * 0.62;
        ctx.translate(R.lx * k, R.ly * k);
        ctx.beginPath(); build(ctx);
        ctx.globalAlpha = 0.32; ctx.fillStyle = lightOf(base); ctx.fill();
    }
    ctx.restore();
}

/** 太さが a 側 wa → b 側 wb と変わる手足(両端は丸い) */
export function limb(ctx, a, b, wa, wb, col, d) {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const ra = wa / 2, rb = wb / 2;
    const m = Math.max(ra, rb);
    shapeDraw(ctx, (c) => {
        c.arc(a[0], a[1], ra, ang + Math.PI / 2, ang + Math.PI * 1.5);
        c.arc(b[0], b[1], rb, ang - Math.PI / 2, ang + Math.PI / 2);
        c.closePath();
    }, col, d ?? Math.min(1.2, (wa + wb) * 0.17), {
        bbox: [Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m],
        size: (wa + wb) / 2,
    });
}
export function ball(ctx, p, r, col, d) {
    shapeDraw(ctx, (c) => c.arc(p[0], p[1], r, 0, Math.PI * 2), col, d ?? Math.min(1.3, r * 0.35), { bbox: [p[0] - r, p[1] - r, p[0] + r, p[1] + r], size: r * 2 });
}
export function ellipse(ctx, p, rx, ry, rot, col, d) {
    const m = Math.max(rx, ry);
    shapeDraw(ctx, (c) => c.ellipse(p[0], p[1], rx, ry, rot, 0, Math.PI * 2), col, d ?? Math.min(1.3, Math.min(rx, ry) * 0.35), { bbox: [p[0] - m, p[1] - m, p[0] + m, p[1] + m], size: Math.min(rx, ry) * 2 });
}
/** なめらかな閉じた形(点の中点を2次曲線でつなぐ)。smooth=false なら角ばった多角形 */
export function blob(ctx, pts, col, { smooth = true, d = 1.1, flat = false, noOutline = false, hi = true } = {}) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    shapeDraw(ctx, (c) => {
        if (!smooth) { pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); return; }
        const n = pts.length;
        const mid = (i) => [(pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2];
        const m0 = mid(n - 1);
        c.moveTo(m0[0], m0[1]);
        for (let i = 0; i < n; i++) { const m = mid(i); c.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
        c.closePath();
    }, col, d, { flat, noOutline, bbox: [x0, y0, x1, y1], size: hi ? Math.min(x1 - x0, y1 - y0, 7) : 0 });
}
/** 輪郭線なしの描き込み(色パスだけで実行) */
export function detail(ctx, fn) {
    if (R.pass !== "fill") return;
    ctx.save();
    fn(ctx);
    ctx.restore();
}
export function line(ctx, a, b, w, col, alpha = 1) {
    detail(ctx, (c) => {
        c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round";
        c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    });
}
export function curve(ctx, a, ctl, b, w, col, alpha = 1) {
    detail(ctx, (c) => {
        c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round";
        c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(ctl[0], ctl[1], b[0], b[1]); c.stroke();
    });
}
export function spot(ctx, p, r, col, alpha = 1) {
    detail(ctx, (c) => { c.globalAlpha = alpha; c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fill(); });
}
export const isLinePass = () => R.pass === "line";

/**
 * アニメ調の顔(右向きの 3/4 顔)。o: { eye(瞳の色), brow, mouth: "smile"|"open"|"grin"|"flat"|"frown", lash, closed, cheek }
 */
export function face(ctx, J, o = {}) {
    detail(ctx, (c) => {
        const r = J.headR;
        const k = r / 6;
        const P = (fx, uy) => headPt(J, fx * k, uy * k);
        const ang = (J.headA * Math.PI) / 180;
        // 奥の目(細め)
        const eyeAt = (cx, cy, w, h, far) => {
            const p = P(cx, cy);
            c.save();
            c.translate(p[0], p[1]); c.rotate(ang);
            if (o.closed) {
                c.strokeStyle = "#2a1a24"; c.lineWidth = 0.55 * k;
                c.beginPath(); c.arc(0, -0.2 * k, w * k, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
                c.restore(); return;
            }
            c.fillStyle = "#fbf8f4";
            c.beginPath(); c.ellipse(0, 0, w * k, h * k, 0, 0, Math.PI * 2); c.fill();
            const ic = o.eye || "#5a3a2a";
            const ig = c.createLinearGradient(0, -h * k, 0, h * k);
            ig.addColorStop(0, shade(ic, 0.7)); ig.addColorStop(0.55, ic); ig.addColorStop(1, mix(ic, "#ffffff", 0.45));
            c.fillStyle = ig;
            c.beginPath(); c.ellipse(w * 0.25 * k, 0.15 * k, w * 0.62 * k, h * 0.85 * k, 0, 0, Math.PI * 2); c.fill();
            c.fillStyle = shade(ic, 0.45);
            c.beginPath(); c.ellipse(w * 0.25 * k, -h * 0.35 * k, w * 0.62 * k, h * 0.4 * k, 0, 0, Math.PI * 2); c.fill();
            c.fillStyle = "#140c14";
            c.beginPath(); c.ellipse(w * 0.3 * k, 0.2 * k, w * 0.28 * k, h * 0.45 * k, 0, 0, Math.PI * 2); c.fill();
            c.fillStyle = "#ffffff";
            c.beginPath(); c.arc(w * 0.05 * k, -h * 0.35 * k, 0.42 * k, 0, Math.PI * 2); c.fill();
            if (!far) { c.beginPath(); c.arc(w * 0.55 * k, h * 0.4 * k, 0.22 * k, 0, Math.PI * 2); c.fill(); }
            // 上まぶた(まつげ)
            c.strokeStyle = o.lash || "#24141c"; c.lineWidth = (o.lashW || 0.7) * k; c.lineCap = "round";
            c.beginPath(); c.ellipse(0, 0.1 * k, w * 1.05 * k, h * 1.02 * k, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
            c.restore();
        };
        eyeAt(4.6, 0.2, 0.75, 1.55, true);
        eyeAt(1.8, 0.3, 1.35, 1.75, false);
        // 眉
        c.strokeStyle = o.brow || "#3a2418"; c.lineWidth = 0.55 * k; c.lineCap = "round";
        const b1 = P(0.6, 2.9), b2 = P(2.9, 3.1 + (o.angry ? -0.6 : 0)), b3 = P(4.2, 2.8), b4 = P(5.3, 2.5 + (o.angry ? -0.4 : 0));
        c.beginPath(); c.moveTo(b1[0], b1[1]); c.lineTo(b2[0], b2[1]); c.stroke();
        c.beginPath(); c.moveTo(b3[0], b3[1]); c.lineTo(b4[0], b4[1]); c.stroke();
        // 鼻
        c.strokeStyle = shade(o.skin || "#f0c8a0", 0.7); c.lineWidth = 0.4 * k;
        const n1 = P(5.6, -0.9), n2 = P(5.9, -1.8);
        c.beginPath(); c.moveTo(n1[0], n1[1]); c.lineTo(n2[0], n2[1]); c.stroke();
        // 口
        const m = o.mouth || "smile";
        c.strokeStyle = "#5a2028"; c.lineWidth = 0.5 * k;
        const ma = P(3.4, -3.4), mb = P(5.0, -3.3);
        if (m === "open" || m === "grin") {
            c.fillStyle = "#6a1c28";
            c.beginPath(); c.moveTo(ma[0], ma[1]); c.quadraticCurveTo(...P(4.2, m === "open" ? -5.0 : -4.2), mb[0], mb[1]); c.closePath(); c.fill();
            if (m === "grin") { c.fillStyle = "#fbf8f4"; const t1 = P(3.6, -3.45), t2 = P(4.9, -3.35), t3 = P(4.25, -3.9); c.beginPath(); c.moveTo(t1[0], t1[1]); c.lineTo(t2[0], t2[1]); c.lineTo(t3[0], t3[1]); c.fill(); }
        } else {
            c.beginPath(); c.moveTo(ma[0], ma[1]);
            const curveY = m === "smile" ? -3.9 : m === "frown" ? -2.9 : -3.35;
            c.quadraticCurveTo(...P(4.2, curveY), mb[0], mb[1]); c.stroke();
        }
        if (o.cheek) { c.fillStyle = "#f87888"; c.globalAlpha = 0.3; const ch = P(2.4, -1.6); c.beginPath(); c.ellipse(ch[0], ch[1], 1.3 * k, 0.6 * k, ang, 0, Math.PI * 2); c.fill(); }
    });
}

/** 頭(あご付きの輪郭)。耳は髪で隠れる前提 */
export function headShape(ctx, J, skin) {
    const r = J.headR;
    const k = r / 6;
    const P = (fx, uy) => headPt(J, fx * k, uy * k);
    blob(ctx, [P(-5.6, 2), P(-4.8, 5.4), P(0, 6.6), P(4.8, 5.4), P(6.4, 1.2), P(6.6, -1.6), P(5.4, -4.4), P(3.0, -6.2), P(0.4, -5.6), P(-3.6, -3.4), P(-6.0, -0.6)], skin, { d: 1.0 * k });
}

// ---------------- 人形を描く ----------------

/**
 * 人形を描く(右向きの座標で。左右反転は呼び出し側)。
 * opts.fit: 地上ではいちばん低い足(ひざ)を床に合わせる / opts.ow: 輪郭線の太さ
 * 戻り値 { J, dy }  dy: fit で上下にずらした量
 */
export function drawPuppet(ctx, ch, pose, col, { fit = false, ow = 0.7, outline = "#24140e", hatch = true } = {}) {
    const J = joints(ch.body, pose);
    let dy = 0;
    if (fit && !pose.rot && !pose.ly) {
        const low = Math.max(J.fFoot[1] + 1.2, J.bFoot[1] + 1.2, J.fKnee[1] + 2.5, J.bKnee[1] + 2.5);
        if (Math.abs(low) > 0.3) dy = -low;
    }
    ctx.save();
    ctx.translate(0, dy);
    if (pose.rot) {
        ctx.translate(J.hip[0], J.hip[1]);
        ctx.rotate((pose.rot * Math.PI) / 180);
        ctx.translate(-J.hip[0], -J.hip[1]);
    }
    R.out = outline; R.ow = ow; R.hatch = hatch;
    R.pass = "line"; drawParts(ctx, ch, pose, col, J);
    R.pass = "fill"; drawParts(ctx, ch, pose, col, J);
    ctx.restore();
    return { J, dy };
}

/**
 * 武器と、それを握る手前の手だけを描く(ドット絵スプライトに武器を重ねる用。スプライトは武器なしで描いてある)。
 * J は絵と同じ体型・姿勢の関節。後ろ側の武器(drawWeaponBack)は手の下に、drawWeapon は手の上に描く。
 * behind: true なら体より奥の持ち物(drawWeaponBehind)だけを描く(絵の後ろに重ねる用)。
 */
export function drawHeld(ctx, ch, pose, col, J, { ow = 0.3, outline = "#24140e", hatch = false, behind = false } = {}) {
    R.out = outline; R.ow = ow; R.hatch = hatch; R.back = false;
    for (const pass of ["line", "fill"]) {
        R.pass = pass;
        // behind: 体より奥の持ち物(杖の後ろ側・盾など。noW の判定は各関数で)
        if (behind) { ch.drawWeaponBehind?.(ctx, J, col, pose); continue; }
        if (pose.noW) continue;
        if (ch.drawWeaponBack) {
            ch.drawWeaponBack(ctx, J, col, pose);
            ball(ctx, J.fHand, ch.body.armW * 0.5, col.glove || col.skin);
        }
        ch.drawWeapon?.(ctx, J, col, pose);
        ch.drawWeaponFx?.(ctx, J, col, pose);
    }
}

function drawLimbs(ctx, ch, J, col, front) {
    const b = ch.body;
    const aw = b.armW, lw = b.legW;
    R.back = !front;
    const pre = front ? "f" : "b";
    const sh = J.sh, el = J[pre + "Elbow"], hand = J[pre + "Hand"];
    const hip = J.hip, knee = J[pre + "Knee"], foot = J[pre + "Foot"];
    return {
        arm() {
            limb(ctx, sh, el, aw * 1.05, aw * 0.82, col.sleeve || col.cloth);
            limb(ctx, el, hand, aw * 0.84, aw * 0.6, col.glove || col.skin);
            ball(ctx, hand, aw * 0.5, col.glove || col.skin);
            R.back = false;
        },
        leg() {
            limb(ctx, hip, knee, lw * 1.15, lw * 0.78, col.pants);
            limb(ctx, knee, foot, lw * 0.8, lw * 0.55, col.boots || col.pants);
            // 靴
            const toe = [foot[0] + 4.2, foot[1] + 0.6];
            blob(ctx, [[foot[0] - 2, foot[1] - 1.6], [foot[0] + 1.5, foot[1] - 1.9], [toe[0], toe[1] - 0.6], [toe[0] + 0.4, toe[1] + 0.6], [foot[0] - 2.2, foot[1] + 1.2]], col.shoes || col.boots || col.pants, { d: 0.7 });
            R.back = false;
        },
    };
}

function drawParts(ctx, ch, pose, col, J) {
    const back = drawLimbs(ctx, ch, J, col, false);
    const front = drawLimbs(ctx, ch, J, col, true);
    ch.drawBack?.(ctx, J, col, pose);
    back.arm();
    ch.drawBackHand?.(ctx, J, col, pose);
    back.leg();
    // 長いすそのキャラ: 胴とすそ → 手前の足 → 手前の布(skirtForm が J.drape に積む)の順で重ねる
    J.drape = ch.robe ? [] : null;
    ch.drawTorso ? ch.drawTorso(ctx, J, col, pose) : limb(ctx, J.hip, J.sh, ch.body.torsoW, ch.body.torsoW, col.cloth);
    front.leg();
    if (J.drape) J.drape.forEach((fn) => fn());
    J.drape = null;
    ch.drawLegs?.(ctx, J, col, pose);
    limb(ctx, J.sh, J.neck, 2.6, 2.4, col.skin, 0.6);
    headShape(ctx, J, col.skin);
    ch.drawHead?.(ctx, J, col, pose);
    ch.drawWeaponBack?.(ctx, J, col, pose);
    if (ch.drawArm) ch.drawArm(ctx, J, col, pose, front.arm); else front.arm();
    ch.drawWeapon?.(ctx, J, col, pose);
    ch.drawFront?.(ctx, J, col, pose);
}

/** 体の向きに沿った点(base から、胴の前方向へ fx・胴の上方向へ uy) */
export function bodyPt(J, base, fx, uy) {
    const a = (J.t * Math.PI) / 180;
    return [base[0] + Math.cos(a) * fx + Math.sin(a) * uy, base[1] + Math.sin(a) * fx - Math.cos(a) * uy];
}

// ---------------- 共通ポーズ ----------------

const P = (o) => ({ hx: 0, hy: 0, t: 0, h: 0, fs: 0, fe: 0, bs: 0, be: 0, fh: 0, fk: 0, bh: 0, bk: 0, w: 0, ...o });

export const POSES = {
    stand: P({ hy: -1, t: 6, fs: 40, fe: 95, bs: 20, be: 100, fh: 14, fk: 8, bh: -16, bk: 6, w: 0 }),
    stand2: P({ hy: 0, t: 8, fs: 44, fe: 92, bs: 24, be: 98, fh: 15, fk: 12, bh: -15, bk: 10, w: 4 }),
    walk1: P({ hy: -1, t: 7, fs: 42, fe: 92, bs: 18, be: 100, fh: 28, fk: 6, bh: -24, bk: 18, w: 0 }),
    walk2: P({ hy: 0, t: 7, fs: 38, fe: 96, bs: 24, be: 96, fh: 2, fk: 30, bh: -4, bk: 6, w: 0 }),
    walk3: P({ hy: -1, t: 7, fs: 42, fe: 92, bs: 18, be: 100, fh: -18, fk: 20, bh: 22, bk: 4, w: 0 }),
    crouch: P({ hy: 16, t: 22, fs: 50, fe: 90, bs: 30, be: 100, fh: 70, fk: 120, bh: 10, bk: 130, w: 0 }),
    jump: P({ hy: -2, t: 10, fs: 60, fe: 80, bs: 30, be: 90, fh: 70, fk: 110, bh: 20, bk: 100, w: 0 }),
    jumpUp: P({ hy: -2, t: 4, fs: 120, fe: 20, bs: 70, be: 40, fh: 30, fk: 40, bh: -20, bk: 60, w: 0 }),
    // 攻撃
    jabPre: P({ hy: 0, t: 6, fs: 30, fe: 110, bs: 30, be: 100, fh: 16, fk: 10, bh: -18, bk: 8 }),
    jab: P({ hx: 2, hy: 0, t: 14, fs: 92, fe: 2, bs: 26, be: 110, fh: 22, fk: 8, bh: -22, bk: 6, w: -10 }),
    upperPre: P({ hy: 14, t: 26, fs: 10, fe: 120, bs: 30, be: 90, fh: 60, fk: 100, bh: 0, bk: 110 }),
    upper: P({ hx: 3, hy: -4, t: -6, fs: 168, fe: 4, bs: 10, be: 60, fh: 10, fk: 10, bh: -18, bk: 30, w: -30 }),
    kickPre: P({ hy: -1, t: -4, fs: 50, fe: 90, bs: 30, be: 90, fh: 70, fk: 110, bh: -10, bk: 4 }),
    kick: P({ hy: -2, t: -14, fs: 40, fe: 80, bs: 10, be: 90, fh: 92, fk: 2, bh: -8, bk: 2 }),
    roundPre: P({ hy: -1, t: -10, fs: 70, fe: 60, bs: -10, be: 40, fh: 40, fk: 60, bh: -4, bk: 4 }),
    round: P({ hy: -3, t: -26, fs: 80, fe: 30, bs: -30, be: 30, fh: 118, fk: 4, bh: -2, bk: 2 }),
    sweepPre: P({ hy: 18, t: 30, fs: 60, fe: 80, bs: 40, be: 90, fh: 60, fk: 130, bh: 10, bk: 140 }),
    sweep: P({ hx: 2, hy: 22, t: 26, fs: 70, fe: 70, bs: 50, be: 70, fh: 86, fk: 2, bh: 0, bk: 150 }),
    jpunch: P({ hy: -2, t: 18, fs: 70, fe: 4, bs: 30, be: 100, fh: 60, fk: 110, bh: 20, bk: 100, w: 20 }),
    jkick: P({ hy: -2, t: -6, fs: 70, fe: 70, bs: 40, be: 80, fh: 82, fk: 4, bh: 10, bk: 110 }),
    throwGrab: P({ hx: 3, t: 16, fs: 80, fe: 30, bs: 70, be: 40, fh: 22, fk: 10, bh: -22, bk: 8 }),
    throwToss: P({ hx: -2, t: -24, fs: 170, fe: 10, bs: 160, be: 20, fh: 10, fk: 6, bh: -26, bk: 10 }),
    cast: P({ hx: 2, t: 12, fs: 86, fe: 0, bs: 70, be: 10, fh: 24, fk: 8, bh: -24, bk: 6, w: -20 }),
    castPre: P({ hx: -1, t: -6, fs: 150, fe: 20, bs: 20, be: 90, fh: 14, fk: 8, bh: -16, bk: 10, w: 0 }),
    slash: P({ hx: 4, t: 22, fs: 100, fe: 0, bs: 10, be: 60, fh: 40, fk: 30, bh: -30, bk: 6, w: 40 }),
    slashPre: P({ hx: -2, t: -10, fs: 170, fe: 30, bs: 30, be: 80, fh: 14, fk: 12, bh: -16, bk: 8, w: -20 }),
    lowSlash: P({ hx: 4, hy: 16, t: 34, fs: 70, fe: 10, bs: 30, be: 80, fh: 70, fk: 100, bh: -10, bk: 130, w: 40 }),
    stomp: P({ hy: 2, t: 10, fs: 30, fe: 60, bs: 30, be: 60, fh: 36, fk: 20, bh: -20, bk: 10 }),
    stompUp: P({ hy: -4, t: -6, fs: 100, fe: 40, bs: 100, be: 40, fh: 80, fk: 80, bh: -14, bk: 6 }),
    roar: P({ hx: 2, t: 20, h: -16, fs: 60, fe: 40, bs: 50, be: 40, fh: 30, fk: 16, bh: -30, bk: 6 }),
    block: P({ hx: -1, t: -2, fs: 60, fe: 140, bs: 40, be: 140, fh: 12, fk: 10, bh: -16, bk: 10, w: 40 }),
    crouchBlock: P({ hy: 16, t: 14, fs: 60, fe: 140, bs: 40, be: 140, fh: 70, fk: 120, bh: 10, bk: 130, w: 40 }),
    // やられ
    hit: P({ hx: -2, t: -16, h: -14, fs: -20, fe: 40, bs: -30, be: 30, fh: 10, fk: 14, bh: -24, bk: 6 }),
    hitLow: P({ hy: 6, t: 30, h: 16, fs: 20, fe: 40, bs: 10, be: 40, fh: 30, fk: 50, bh: -10, bk: 40 }),
    air: P({ hy: -4, rot: -45, t: -10, h: -20, fs: 150, fe: 30, bs: 120, be: 20, fh: 30, fk: 50, bh: 0, bk: 40 }),
    down: P({ ly: 1, rot: -90, t: 0, h: -6, fs: 170, fe: 10, bs: 150, be: 10, fh: 4, fk: 4, bh: -2, bk: 8 }),
    getup: P({ hy: 12, t: 20, fs: 30, fe: 60, bs: 20, be: 70, fh: 60, fk: 120, bh: 0, bk: 120 }),
    dizzy1: P({ hx: -2, hy: 2, t: -10, h: 20, fs: 10, fe: 20, bs: -10, be: 20, fh: 10, fk: 16, bh: -12, bk: 10 }),
    dizzy2: P({ hx: 2, hy: 3, t: 14, h: -20, fs: 20, fe: 20, bs: 0, be: 20, fh: 18, fk: 18, bh: -6, bk: 14 }),
    win: P({ hy: -2, t: -4, h: -6, fs: 175, fe: 0, bs: 20, be: 100, fh: 10, fk: 4, bh: -12, bk: 4, w: 0 }),
    lose: P({ hy: 18, t: 40, h: 30, fs: 10, fe: 10, bs: 0, be: 10, fh: 80, fk: 150, bh: 10, bk: 160 }),
};
