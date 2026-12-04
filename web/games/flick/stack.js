/**
 * FLICK HEART - スライス列(スプライトスタック)の読み込みと描画
 *
 * cars/<id>.png は横一列のスライス列(左が地面の層、右が屋根)。1枚のスライスは
 * 幅 = 車幅、高さ = 全長で、機首は下(+y)を向く(tools/flick_cars.py が作る)。
 *
 * 描画: 角度ごとに 1x のドット画像へ焼き込んでキャッシュする(ソフトウェアで最近傍サンプリング)。
 *   - 回転の中心はスライスの (w-1)/2, (h-1)/2(偶数サイズでも 90° ごとにぶれない)
 *   - 縦は SQ でつぶし、層ごとに SP ずつ持ち上げる
 *   - 輪郭線は焼き込んだ後の全体に 1回だけ引く(層ごとに引くと縞が出る)
 * 影は地面に近い数層の和集合を 1枚にして、別に焼く(落下中の車は影と本体を離して描く)。
 */

export const SQ = 0.75;   // 見下ろしの縦のつぶれ
export const SP = 1.0;    // 1層あたりの持ち上げ(px)
export const ANGLES = 96; // 焼き込む角度の段階

const TAU = Math.PI * 2;

function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    return [c, c.getContext("2d")];
}

/** スライス列の PNG を読み込んで、層ごとの RGBA 配列にする */
export async function loadStrip(url, count) {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (img.width % count !== 0) throw new Error(`[flick] ${url}: width ${img.width} is not a multiple of ${count} slices`);
    const w = img.width / count, h = img.height;
    const [c, g] = makeCanvas(img.width, h);
    g.drawImage(img, 0, 0);
    const all = g.getImageData(0, 0, img.width, h).data;
    const slices = [];
    for (let z = 0; z < count; z++) {
        const d = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y++) {
            const src = (y * img.width + z * w) * 4;
            d.set(all.subarray(src, src + w * 4), y * w * 4);
        }
        slices.push(d);
    }
    return makeStack(slices, w, h);
}

/**
 * スライスから描画用のスタックを作る
 *   stack.get(angle) -> { img, ox, oy }  (ox, oy: 地面の中心が img のどこにあるか)
 *   stack.shadow(angle) -> { img, ox, oy }
 */
export function makeStack(slices, w, h, { outline = 0.38 } = {}) {
    const count = slices.length;
    const R = Math.ceil(Math.hypot(w, h) / 2) + 2;
    const BW = R * 2 + 1;
    const BH = Math.ceil(R * 2 * SQ) + Math.ceil(count * SP) + 3;
    const cx = R, cy = BH - Math.ceil(R * SQ) - 2; // 地面の中心
    const scx = (w - 1) * 0.5, scy = (h - 1) * 0.5;
    const cache = new Map(), shadowCache = new Map();
    // 輪郭の色: 車の平均色を暗くしたもの(真っ黒より消しゴムらしい)
    let sr = 0, sg = 0, sb = 0, sn = 0;
    for (const d of slices) for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; sn++; }
    const oc = sn ? [sr / sn * outline, sg / sn * outline, sb / sn * outline].map(Math.round) : [20, 20, 20];

    const idxOf = (a) => ((Math.round((a / TAU) * ANGLES) % ANGLES) + ANGLES) % ANGLES;

    function bake(k) {
        const a = (k / ANGLES) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const out = new Uint8ClampedArray(BW * BH * 4);
        const filled = new Uint8Array(BW * BH);
        // 上の層から描いて、先に埋まった画素は上書きしない(= 下の層を後ろに隠す)
        for (let z = count - 1; z >= 0; z--) {
            const s = slices[z];
            const lift = Math.round(z * SP);
            for (let oy = 0; oy < BH; oy++) {
                const ry = (oy + lift - cy) / SQ;
                if (ry < -R - 1 || ry > R + 1) continue;
                for (let ox = 0; ox < BW; ox++) {
                    const o = oy * BW + ox;
                    if (filled[o]) continue;
                    const rx = ox - cx;
                    // 画面の (rx, ry) をスライスの座標へ逆回転
                    const u = Math.round(ca * rx + sa * ry + scx);
                    const v = Math.round(-sa * rx + ca * ry + scy);
                    if (u < 0 || v < 0 || u >= w || v >= h) continue;
                    const si = (v * w + u) * 4;
                    if (s[si + 3] < 128) continue;
                    out[o * 4] = s[si]; out[o * 4 + 1] = s[si + 1]; out[o * 4 + 2] = s[si + 2]; out[o * 4 + 3] = 255;
                    filled[o] = 1;
                }
            }
        }
        // 輪郭(外側 1px)
        for (let oy = 0; oy < BH; oy++) for (let ox = 0; ox < BW; ox++) {
            const o = oy * BW + ox;
            if (filled[o]) continue;
            const n = (ox > 0 && filled[o - 1] === 1) || (ox < BW - 1 && filled[o + 1] === 1) || (oy > 0 && filled[o - BW] === 1) || (oy < BH - 1 && filled[o + BW] === 1);
            if (n) { out[o * 4] = oc[0]; out[o * 4 + 1] = oc[1]; out[o * 4 + 2] = oc[2]; out[o * 4 + 3] = 255; filled[o] = 2; }
        }
        const [c, g] = makeCanvas(BW, BH);
        g.putImageData(new ImageData(out, BW, BH), 0, 0);
        return { img: c, ox: cx, oy: cy };
    }

    function bakeShadow(k) {
        const a = (k / ANGLES) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const SW = BW, SH = Math.ceil(R * 2 * SQ) + 3;
        const scy2 = Math.ceil(R * SQ) + 1;
        const out = new Uint8ClampedArray(SW * SH * 4);
        const zs = slices.slice(0, Math.min(4, count));
        for (let oy = 0; oy < SH; oy++) for (let ox = 0; ox < SW; ox++) {
            const rx = ox - cx, ry = (oy - scy2) / SQ;
            const u = Math.round(ca * rx + sa * ry + scx);
            const v = Math.round(-sa * rx + ca * ry + scy);
            if (u < 0 || v < 0 || u >= w || v >= h) continue;
            const si = (v * w + u) * 4;
            if (!zs.some((s) => s[si + 3] >= 128)) continue;
            const o = (oy * SW + ox) * 4;
            out[o] = 20; out[o + 1] = 12; out[o + 2] = 8; out[o + 3] = 255;
        }
        const [c, g] = makeCanvas(SW, SH);
        g.putImageData(new ImageData(out, SW, SH), 0, 0);
        return { img: c, ox: cx, oy: scy2 };
    }

    return {
        w, h, count, R, slices,
        get(a) {
            const k = idxOf(a);
            let b = cache.get(k);
            if (!b) { b = bake(k); cache.set(k, b); }
            return b;
        },
        shadow(a) {
            const k = idxOf(a);
            let b = shadowCache.get(k);
            if (!b) { b = bakeShadow(k); shadowCache.set(k, b); }
            return b;
        },
        /** 全角度を前もって焼く(プレイ中のひっかかり防止) */
        warm() { for (let k = 0; k < ANGLES; k++) { this.get((k / ANGLES) * TAU); this.shadow((k / ANGLES) * TAU); } },
    };
}

/** 裏返したスタック(上下を逆にし、横を鏡に映す = 長い軸のまわりに 180° 転がした形) */
export function flipStack(stack) {
    const { w, h } = stack;
    const out = stack.slices.slice().reverse().map((d) => {
        const o = new Uint8ClampedArray(d.length);
        for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
            const si = (v * w + u) * 4, di = (v * w + (w - 1 - u)) * 4;
            o[di] = d[si]; o[di + 1] = d[si + 1]; o[di + 2] = d[si + 2]; o[di + 3] = d[si + 3];
        }
        return o;
    });
    return makeStack(out, w, h);
}

/**
 * 転がっている途中を描く(長い軸のまわりに roll ラジアン、hop だけ持ち上げる)。
 * 層を 1枚ずつ、アフィン変換で傾けて描く(短い時間だけなので焼き込まない)。
 *   スライスの点 (u, v) と層の高さ hz(中心からの高さ)は、転がると
 *   横 = u cos(roll) - hz sin(roll)、高さ = u sin(roll) + hz cos(roll) へ移る。
 */
export function drawRolled(g, stack, x, y, turn, roll, hop = 0, alpha = 1) {
    const { w, h, count } = stack;
    if (!stack._cv) {
        stack._cv = stack.slices.map((d) => {
            const [c, cg] = makeCanvas(w, h);
            cg.putImageData(new ImageData(new Uint8ClampedArray(d), w, h), 0, 0);
            return c;
        });
    }
    const ct = Math.cos(turn), st = Math.sin(turn), cr = Math.cos(roll), sr = Math.sin(roll);
    const zc = ((count - 1) / 2) * SP;           // 回転の中心の高さ
    const scx = (w - 1) * 0.5, scy = (h - 1) * 0.5;
    const order = [...Array(count).keys()].map((z) => ({ z, hz: z * SP - zc })).sort((a, b) => a.hz * cr - b.hz * cr);
    const sm = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = false;
    if (alpha < 1) g.globalAlpha = alpha;
    for (const { z, hz } of order) {
        // 画面 = (a, b) * u + (c, d) * v + (e, f)
        const a = ct * cr, b = SQ * st * cr - sr;
        const c = -st, d = SQ * ct;
        const lat = -hz * sr;
        const e = x + ct * lat;
        const f = y + SQ * st * lat - (zc + hz * cr) - hop;
        g.save();
        g.transform(a, b, c, d, e - a * scx - c * scy, f - b * scx - d * scy);
        g.drawImage(stack._cv[z], 0, 0);
        g.restore();
    }
    if (alpha < 1) g.globalAlpha = 1;
    g.imageSmoothingEnabled = sm;
}

/**
 * 物理の向き(機首の方向 a、ラジアン。0 = 画面右)を、スタックの回転角に直す。
 * スライスは機首が +y(下)なので turn = a - PI/2。
 */
export const turnOf = (a) => a - Math.PI / 2;
