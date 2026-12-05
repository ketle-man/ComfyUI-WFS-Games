/**
 * WFS Games の BGM (web/games/<id>/songs.js) どうしの「似すぎ」を調べる
 *
 *   node tools/song_overlap.mjs flick          # flick の曲を、ほかの全ゲームの曲と比べる
 *   node tools/song_overlap.mjs flick --self   # 同じゲームの中の曲どうしも比べる
 *   node tools/song_overlap.mjs --all          # 全ゲームの総当たり(既存の重なりの一覧)
 *
 * 調べること(どれも移調しても同じなら「同じ」とみなす):
 *   1. 和音の進み方 … 各小節のベースの最初の音(根音)の動きを 4小節ずつ比べる
 *   2. メロディ     … 各小節のメロディの最初の5音の「音程の動き + 鳴る位置」を比べる
 *   3. 音の個性     … メロディの音色 / 伴奏の型(16分の分散和音・裏打ち・持続音) / ベースの型(オクターブ跳ね・根音5度・歩く) / ドラムの音の種類 / ハネ
 * 重なりが見つかったら終了コード 1。
 */
import { readdirSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const GAMES = resolve(dirname(fileURLToPath(import.meta.url)), "..", "web", "games");
const NOTE = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const midi = (t) => { const m = /^([A-G][#b]?)(\d)$/.exec(t); return m ? (+m[2] + 1) * 12 + NOTE[m[1]] : null; };

function onsets(notes) {
    const toks = notes.trim().split(/\s+/);
    const out = [];
    toks.forEach((t, i) => { if (t !== "." && t !== "-") out.push({ step: i, tok: t, m: midi(t) }); });
    return { steps: toks.length, out };
}

/** 曲の各トラックの役割を決める(メロディ=最初の音程トラック、ベース=いちばん低いトラック、伴奏=残り) */
function analyze(game, name, song) {
    const tracks = song.tracks.map((tr) => ({ tr, ...onsets(tr.notes) }));
    const pitched = tracks.filter((t) => t.tr.wave !== "drum" && t.out.some((o) => o.m !== null));
    if (!pitched.length) return null;
    const avg = (t) => { const ms = t.out.filter((o) => o.m !== null).map((o) => o.m); return ms.reduce((a, b) => a + b, 0) / ms.length; };
    const lead = pitched[0];
    const bass = pitched.slice(1).sort((a, b) => avg(a) - avg(b))[0] || null;
    const accs = pitched.filter((t) => t !== lead && t !== bass);
    const drum = tracks.find((t) => t.tr.wave === "drum");
    const steps = Math.max(...tracks.map((t) => t.steps));
    const bars = Math.floor(steps / 16);

    // 1. 根音の動き(小節ごと)
    const roots = [];
    for (let b = 0; b < bars; b++) {
        const o = bass?.out.find((x) => x.m !== null && x.step >= b * 16 && x.step < b * 16 + 16);
        roots.push(o ? o.m % 12 : null);
    }
    // 2. メロディ(小節ごとの最初の5音)
    const melo = [];
    for (let b = 0; b < bars; b++) {
        const os = lead.out.filter((x) => x.m !== null && x.step >= b * 16 && x.step < b * 16 + 16).slice(0, 5);
        if (os.length < 4) { melo.push(null); continue; }
        melo.push(os.map((o, i) => `${o.step - b * 16}${i ? ":" + (o.m - os[i - 1].m) : ""}`).join(" "));
    }
    // 3. 音の個性
    const accType = (t) => {
        const dense = t.out.length / Math.max(1, steps);
        if (dense > 0.8) return "arp16";
        if (dense > 0.4) return "arp8";
        const offs = t.out.filter((o) => o.step % 4 === 2).length / Math.max(1, t.out.length);
        if (offs > 0.7) return "offbeat";
        return dense < 0.15 ? "pad" : "line";
    };
    const bassType = (() => {
        if (!bass) return "none";
        const ms = bass.out.filter((o) => o.m !== null);
        let octJ = 0, fifth = 0, step = 0;
        for (let i = 1; i < ms.length; i++) {
            const d = Math.abs(ms[i].m - ms[i - 1].m);
            if (d === 12) octJ++; else if (d === 7 || d === 5) fifth++; else if (d <= 2 && d > 0) step++;
        }
        const n = Math.max(1, ms.length - 1);
        if (octJ / n > 0.4) return "octave";
        if (step / n > 0.3) return "walking";
        if (fifth / n > 0.3) return "root-fifth";
        return "other";
    })();
    const kit = drum ? [...new Set(drum.out.map((o) => o.tok))].sort().join("") : "-";
    const sig = {
        lead: lead.tr.wave,
        acc: accs.map((t) => `${t.tr.wave}/${accType(t)}`).join(",") || "-",
        bass: bass ? `${bass.tr.wave}/${bassType}` : "-",
        kit,
        swing: song.swing ? "swing" : "straight",
    };
    return { game, name, roots, melo, sig, bars };
}

async function load(game) {
    const f = join(GAMES, game, "songs.js");
    if (!existsSync(f)) return [];
    try {
        const mod = await import(pathToFileURL(f).href + `?t=${Date.now()}`);
        const songs = mod.SONGS || mod.default || {};
        return Object.entries(songs).map(([n, s]) => (s?.tracks ? analyze(game, n, s) : null)).filter(Boolean);
    } catch (e) {
        console.warn(`[skip] ${game}: ${e.message}`);
        return [];
    }
}

/** 根音の動きを、移調に関係ない形(前の小節からの半音差)にして 4小節の窓に分ける */
function progWindows(a) {
    const w = [];
    for (let i = 0; i + 4 <= a.roots.length; i++) {
        const r = a.roots.slice(i, i + 4);
        if (r.some((x) => x === null)) continue;
        const d = r.slice(1).map((x, j) => (x - r[j] + 12) % 12);
        if (d.every((x) => x === 0)) continue; // 同じ根音が続くだけのものは数えない
        w.push({ bar: i + 1, key: d.join(",") });
    }
    return w;
}

const args = process.argv.slice(2);
const all = args.includes("--all");
const self = args.includes("--self");
const target = args.find((a) => !a.startsWith("--"));
if (!all && !target) { console.log("usage: node tools/song_overlap.mjs <game> [--self] | --all"); process.exit(2); }

const games = readdirSync(GAMES, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const songs = (await Promise.all(games.map(load))).flat();
const mine = all ? songs : songs.filter((s) => s.game === target);
const comparable = (a, b) => (all ? a.game < b.game : b.game !== target || (self && a.name < b.name && b.game === a.game));
let hits = 0;

console.log(`\n== 1. 和音の進み方(4小節の根音の動きが同じ)`);
for (const a of mine) for (const b of songs) {
    if (a === b || !comparable(a, b)) continue;
    const wb = new Map(progWindows(b).map((w) => [w.key, w.bar]));
    const same = progWindows(a).filter((w) => wb.has(w.key));
    if (same.length) { hits++; console.log(`  ${a.game}/${a.name} 小節${same.map((w) => w.bar).join(",")}  =  ${b.game}/${b.name} 小節${same.map((w) => wb.get(w.key)).join(",")}`); }
}

console.log(`\n== 2. メロディ(小節の最初の5音の音程とリズムが同じ)`);
for (const a of mine) for (const b of songs) {
    if (a === b || !comparable(a, b)) continue;
    const mb = new Map(b.melo.map((m, i) => [m, i + 1]).filter(([m]) => m));
    const same = a.melo.map((m, i) => [m, i + 1]).filter(([m]) => m && mb.has(m));
    if (same.length) { hits++; console.log(`  ${a.game}/${a.name} 小節${same.map(([, i]) => i).join(",")}  =  ${b.game}/${b.name} 小節${same.map(([m]) => mb.get(m)).join(",")}`); }
}

console.log(`\n== 3. 音の個性(メロディ音色 / 伴奏 / ベース / ドラム / ハネ)`);
const sigStr = (s) => `${s.lead} | ${s.acc} | ${s.bass} | ${s.kit} | ${s.swing}`;
const count = new Map();
for (const s of songs) { const k = sigStr(s.sig); count.set(k, (count.get(k) || []).concat(`${s.game}/${s.name}`)); }
for (const a of mine) {
    const others = (count.get(sigStr(a.sig)) || []).filter((x) => !x.startsWith(a.game + "/"));
    console.log(`  ${a.game}/${a.name}: ${sigStr(a.sig)}${others.length ? `   ← 同じ型: ${others.join(", ")}` : ""}`);
    if (!all && others.length) hits++;
}

console.log(`\n重なり: ${hits} 件`);
process.exit(hits ? 1 : 0);
