/**
 * TAROT HEART の声
 *
 * 1. 音声ファイル(voice/<キャラ>/*.ogg、tools/tarot_voice_gen.py で piper-plus から作る)があれば、それを WebAudio で鳴らす。
 *    キャラごとに響き・歪み・ささやきの重ね・反響・フェイザーをかけ(voice.json の fx)、2人同時にも叫べる。
 * 2. 無ければ(または英語・中国語の画面のセリフは)ブラウザの音声合成(Web Speech API)で鳴らす。
 *
 * 設定はすべて voice.json(キャラごとの tts / gen / fx と掛け声の文)。22人に増やすときも voice.json に1件足して
 * 生成スクリプトを流すだけでよい。
 *
 * 掛け声の種類: attack / heavy / special(技ごとに specials)/ hurt / ko / finish
 * セリフ: intro(登場)/ winq(勝利)/ rev_intro(逆位置の登場)
 * 優先度: 1 攻撃 < 2 被弾 < 3 KO・とどめ・アナウンス < 4 セリフ。同じ話し手の声は優先度が同じか高いときだけ割り込む。
 */

const BASE = new URL("./", import.meta.url);

const DEFAULT = {
    f: { tts: { gender: "f", pitch: 1.1, rate: 1.1 }, attack: ["ハッ"], heavy: ["ヤアッ!"], hurt: ["キャッ", "ウッ"], ko: ["キャアアッ"], finish: ["これで終わり!"], specials: {}, fx: {} },
    m: { tts: { gender: "m", pitch: 0.9, rate: 1.05 }, attack: ["ハッ"], heavy: ["ウオオッ!"], hurt: ["グッ", "ウッ"], ko: ["グワアアッ"], finish: ["これで終わりだ!"], specials: {}, fx: {} },
};
const EN_SHOUT = {
    attack: ["Hah!", "Hyah!"], heavy: ["Hyaaah!", "Take this!"], special: ["Haaah!"], hurt: ["Ugh!", "Agh!"], ko: ["Aaaargh!"], finish: ["It's over!"],
};

// 声の名前から性別を推測する(Windows / macOS / Chrome / Edge の主な日本語・英語・中国語の声)
const FEMALE = /haruka|ayumi|sayaka|nanami|aoi|mayu|shiori|kyoko|o-?ren|zira|aria|jenny|samantha|karen|susan|hazel|xiaoxiao|xiaoyi|huihui|yaoyao|ting-?ting|google 日本語|google 普通话|female|女/i;
const MALE = /ichiro|keita|daichi|naoki|otoya|hattori|david|mark|guy|davis|tony|yunxi|yunjian|kangkang|male|男/i;

// ブラウザ音声合成の速さの倍率
export const SPEED = { shout: 1.6, line: 1.3, announce: 1.15 };
const MAX_RATE = 3;

const pick = (arr) => (arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : null);
const pickIndex = (n) => Math.floor(Math.random() * n);
const hash = (str) => { let h = 7; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };

export function createVoice({ enabled = true, lang = "ja" } = {}) {
    let on = !!enabled;
    let cfg = null;        // voice.json
    let manifest = null;   // voice/manifest.json
    const ready = Promise.all([
        fetch(new URL("voice.json", BASE)).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch(new URL("voice/manifest.json", BASE)).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([c, m]) => { cfg = c; manifest = m; });

    const charCfg = (id) => {
        const c = cfg?.chars?.[id];
        if (c) return c;
        return DEFAULT.f;
    };

    // ---------------- ブラウザ音声合成(予備) ----------------
    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    let sysVoices = [];
    const loadVoices = () => { try { sysVoices = synth?.getVoices() || []; } catch { sysVoices = []; } };
    loadVoices();
    try { synth?.addEventListener?.("voiceschanged", loadVoices); } catch { /* ignore */ }
    let ttsCur = null;
    function findVoice(langPrefix, gender, { local = false, prefer = null, id = "" } = {}) {
        const list = sysVoices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(langPrefix));
        if (!list.length) return null;
        const byGender = list.filter((v) => (gender === "f" ? FEMALE.test(v.name) : MALE.test(v.name)));
        let pool = byGender.length ? byGender : list;
        if (local) { const l = pool.filter((v) => v.localService); if (l.length) pool = l; }
        else { const nat = pool.filter((v) => /natural|online|neural/i.test(v.name)); if (nat.length) pool = nat; }
        for (const name of prefer || []) { const hit = pool.find((v) => v.name.toLowerCase().includes(name)); if (hit) return hit; }
        const sorted = [...pool].sort((a, b) => a.name.localeCompare(b.name));
        return sorted[hash(id) % sorted.length];
    }
    function tts(textStr, o = {}) {
        if (!on || !synth || !textStr) return;
        const prio = o.prio ?? 1;
        const now = performance.now();
        if (ttsCur && now < ttsCur.until && synth.speaking && !o.queue && prio < ttsCur.prio) return;
        if (!o.queue) synth.cancel();
        const langPrefix = (o.lang || "ja").slice(0, 2);
        const v = findVoice(langPrefix, o.gender || "f", { local: prio <= 2, prefer: o.prefer, id: o.id });
        const u = new SpeechSynthesisUtterance(textStr);
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = { ja: "ja-JP", en: "en-US", zh: "zh-CN" }[langPrefix] || "ja-JP";
        u.pitch = Math.max(0, Math.min(2, o.pitch ?? 1));
        u.rate = Math.max(0.5, Math.min(MAX_RATE, o.rate ?? 1));
        const entry = { prio, until: (o.queue && ttsCur ? Math.max(ttsCur.until, now) : now) + (textStr.length * 140) / u.rate + 350 };
        ttsCur = entry;
        u.onend = () => { if (ttsCur === entry) ttsCur = null; };
        try { synth.speak(u); } catch { /* ignore */ }
    }

    // ---------------- 音声ファイル(WebAudio) ----------------
    let ac = null, master = null;
    const buffers = new Map();   // 相対パス → AudioBuffer | Promise
    const irCache = new Map();   // 響きの長さ → インパルス応答
    const speakers = new Map();  // 話し手 → { prio, until, nodes }
    function ensureAc() {
        if (ac) return ac;
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            ac = new AC();
            master = ac.createGain();
            master.gain.value = 0.9;
            const comp = ac.createDynamicsCompressor();
            comp.threshold.value = -14; comp.ratio.value = 4;
            master.connect(comp).connect(ac.destination);
        } catch { ac = null; }
        return ac;
    }
    function load(rel) {
        if (!rel) return Promise.resolve(null);
        if (buffers.has(rel)) return Promise.resolve(buffers.get(rel));
        if (!ensureAc()) return Promise.resolve(null);
        const p = fetch(new URL(`voice/${rel}`, BASE))
            .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
            .then((ab) => ac.decodeAudioData(ab))
            .then((buf) => { buffers.set(rel, buf); return buf; })
            .catch(() => { buffers.set(rel, null); return null; });
        buffers.set(rel, p);
        return p;
    }
    const loaded = (rel) => { const b = buffers.get(rel); return b && !(b instanceof Promise) ? b : null; };

    // 部屋の響き(減衰するノイズのインパルス応答)
    function impulse(seconds) {
        const key = Math.round(seconds * 10);
        if (irCache.has(key)) return irCache.get(key);
        const len = Math.max(1, Math.floor(ac.sampleRate * seconds));
        const ir = ac.createBuffer(2, len, ac.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
            const d = ir.getChannelData(ch);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
        }
        irCache.set(key, ir);
        return ir;
    }
    function driveCurve(k) {
        const n = 1024, c = new Float32Array(n);
        const a = 1 + k * 25;
        for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(a * x) / Math.tanh(a); }
        return c;
    }
    /** バッファをキャラの fx で鳴らす。戻り値: 止めるための関数と長さ */
    function playBuffer(buf, fx = {}, vol = 1) {
        const t = ac.currentTime;
        const nodes = [];
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = fx.rate || 1;
        nodes.push(src);
        let node = src;
        const chain = (n) => { node.connect(n); node = n; nodes.push(n); return n; };
        if (fx.drive) { const ws = ac.createWaveShaper(); ws.curve = driveCurve(fx.drive); ws.oversample = "2x"; chain(ws); }
        if (fx.lowshelf) { const f = ac.createBiquadFilter(); f.type = "lowshelf"; f.frequency.value = 220; f.gain.value = fx.lowshelf; chain(f); }
        if (fx.lowpass) { const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = fx.lowpass; chain(f); }
        if (fx.phaser) {
            // うねり: 4段のオールパスを LFO で動かす
            const lfo = ac.createOscillator(); lfo.frequency.value = 0.6;
            const depth = ac.createGain(); depth.gain.value = 600 * fx.phaser;
            lfo.connect(depth); lfo.start(t); lfo.stop(t + buf.duration / (fx.rate || 1) + (fx.room || 1) + 0.5);
            nodes.push(lfo, depth);
            const dry = ac.createGain(); dry.gain.value = 0.6;
            const wetIn = node;
            let ap = wetIn;
            for (let i = 0; i < 4; i++) { const f = ac.createBiquadFilter(); f.type = "allpass"; f.frequency.value = 700 + i * 350; depth.connect(f.frequency); ap.connect(f); ap = f; nodes.push(f); }
            const sum = ac.createGain(); sum.gain.value = 0.8;
            wetIn.connect(dry).connect(sum); ap.connect(sum);
            nodes.push(dry, sum);
            node = sum;
        }
        const out = ac.createGain();
        out.gain.value = vol;
        nodes.push(out);
        node.connect(out);
        out.connect(master);
        if (fx.whisper) {
            // ささやき: 高い成分だけを少し遅らせて重ねる
            const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2200;
            const dl = ac.createDelay(0.1); dl.delayTime.value = 0.014;
            const g = ac.createGain(); g.gain.value = fx.whisper;
            node.connect(hp).connect(dl).connect(g).connect(master);
            nodes.push(hp, dl, g);
        }
        if (fx.echo) {
            const dl = ac.createDelay(1); dl.delayTime.value = 0.19;
            const fb = ac.createGain(); fb.gain.value = 0.32;
            const g = ac.createGain(); g.gain.value = fx.echo;
            out.connect(dl); dl.connect(fb).connect(dl); dl.connect(g).connect(master);
            nodes.push(dl, fb, g);
        }
        if (fx.reverb) {
            const cv = ac.createConvolver(); cv.buffer = impulse(fx.room || 1.2);
            const g = ac.createGain(); g.gain.value = fx.reverb;
            out.connect(cv).connect(g).connect(master);
            nodes.push(cv, g);
        }
        src.start(t);
        const dur = buf.duration / (fx.rate || 1);
        const stop = () => {
            try { out.gain.setTargetAtTime(0, ac.currentTime, 0.015); src.stop(ac.currentTime + 0.06); } catch { /* ignore */ }
        };
        setTimeout(() => nodes.forEach((n) => { try { n.disconnect(); } catch { /* ignore */ } }), (dur + (fx.room || 1) + 2) * 1000);
        return { stop, dur };
    }
    /** 話し手ごとに1つずつ鳴らす(優先度が同じか高いときだけ前の声を止める) */
    function speak(speaker, rel, fx, prio, vol = 1) {
        const buf = loaded(rel);
        if (!buf || !ac) return false;
        const now = ac.currentTime;
        const cur = speakers.get(speaker);
        if (cur && now < cur.until && prio < cur.prio) return true; // 鳴らさないが「扱った」ことにする
        cur?.stop?.();
        const p = playBuffer(buf, fx, vol);
        speakers.set(speaker, { prio, until: now + p.dur, stop: p.stop });
        return true;
    }
    const fxFor = (id, reversed) => {
        const c = charCfg(id);
        const fx = { ...(c.fx || {}) };
        if (reversed) Object.assign(fx, cfg?.reversed?.fx || {}, { rate: (fx.rate || 1) * (cfg?.reversed?.fx?.rate || 0.9) });
        return fx;
    };

    return {
        ready,
        get enabled() { return on; },
        setEnabled(v) { on = !!v; if (!on) this.cancel(); },
        setPaused(p) { if (!ac) return; try { p ? ac.suspend() : ac.resume(); } catch { /* ignore */ } if (p) synth?.cancel(); },
        cancel() {
            try { synth?.cancel(); } catch { /* ignore */ }
            ttsCur = null;
            speakers.forEach((s) => s.stop?.());
            speakers.clear();
        },
        /** ユーザー操作のときに呼ぶ(音を鳴らせる状態にする) */
        warm() {
            if (!on) return;
            ensureAc();
            try { ac?.resume(); } catch { /* ignore */ }
            if (synth) { try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synth.speak(u); } catch { /* ignore */ } }
        },
        /** キャラの音声ファイルを先に読み込む */
        async preload(ids) {
            await ready;
            if (!manifest || !ensureAc()) return;
            const jobs = [];
            for (const id of ids) {
                const m = manifest.chars?.[id];
                if (!m) continue;
                for (const k of ["attack", "heavy", "hurt", "ko", "finish"]) (m[k] || []).forEach((r) => jobs.push(load(r)));
                Object.values(m.specials || {}).forEach((r) => jobs.push(load(r)));
                ["intro", "winq", "rev_intro"].forEach((k) => m[k] && jobs.push(load(m[k])));
            }
            await Promise.all(jobs);
        },
        /** 音声ファイルのクレジット(README・ゲーム内の表示用) */
        credits() { return manifest?.credits || []; },
        /** キャラの掛け声。kind: attack/heavy/special/hurt/ko/finish、key: 必殺技の名前 */
        shout(id, kind, { reversed = false, key = null, speaker = id } = {}) {
            if (!on) return;
            const prio = kind === "ko" || kind === "finish" ? 3 : kind === "hurt" ? 2 : 1;
            const m = manifest?.chars?.[id];
            if (m) {
                const list = kind === "special" ? [m.specials?.[key]].filter(Boolean) : m[kind];
                const rel = list && list.length ? list[pickIndex(list.length)] : null;
                const vol = kind === "attack" ? 0.8 : 1;
                if (rel && speak(speaker, rel, fxFor(id, reversed), prio, vol)) return;
                if (rel) { load(rel); }
            }
            // 予備: ブラウザ音声合成
            const c = charCfg(id);
            const tp = { ...DEFAULT[c.tts?.gender || "f"].tts, ...(c.tts || {}) };
            let t = kind === "special" && key && c.specials?.[key] ? c.specials[key] : pick(c[kind] || c.attack || DEFAULT.f.attack);
            let l = "ja";
            if (!sysVoices.some((v) => v.lang?.toLowerCase().startsWith("ja")) && sysVoices.length) { t = pick(EN_SHOUT[kind] || EN_SHOUT.attack); l = "en"; }
            const pitch = tp.pitch * (reversed ? 0.78 : 1), rate = tp.rate * (reversed ? 0.9 : 1);
            tts(t, { lang: l, gender: tp.gender, pitch, rate: rate * SPEED.shout * (kind === "attack" ? 1.15 : 1), prio, prefer: tp.prefer, id });
        },
        /** キャラのセリフ。key: intro / winq / rev_intro、text: 表示言語の文(音声ファイルが無いときに読み上げる) */
        line(id, textStr, { key = "intro", reversed = false, queue = false } = {}) {
            if (!on) return;
            const rel = lang === "ja" ? manifest?.chars?.[id]?.[key] : null;
            const play = () => speak(id, rel, fxFor(id, reversed), 4, 1);
            if (rel) {
                if (play()) return;
                // まだ読み込んでいなければ読み込んでから(少し遅れても鳴らす)
                load(rel).then((b) => { if (b && on) play(); });
                return;
            }
            const c = charCfg(id);
            const tp = { ...DEFAULT[c.tts?.gender || "f"].tts, ...(c.tts || {}) };
            tts(textStr, { lang, gender: tp.gender, pitch: tp.pitch * (reversed ? 0.78 : 1), rate: tp.rate * (reversed ? 0.9 : 1) * SPEED.line, prio: 4, queue, prefer: tp.prefer, id });
        },
        /** アナウンス(ROUND 1 / FIGHT など。英語の低い声、ブラウザ音声合成) */
        announce(textStr) {
            tts(textStr, { lang: "en", gender: "m", pitch: 0.5, rate: 0.85 * SPEED.announce, prio: 3 });
        },
    };
}
