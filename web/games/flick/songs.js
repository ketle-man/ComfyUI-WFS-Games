/**
 * FLICK HEART の BGM (オリジナル曲)
 * 書式は common/audio.js を参照。1トークン = 16分音符。1小節 = 16トークン。1曲の全トラックは同じ長さ。
 *
 * 1970年代後半の雰囲気: オクターブで跳ねるディスコのベース + 4つ打ち + 裏打ちのスタブ、
 * 歌謡曲っぽいメロディを矩形波で。他の作品と聞き分けられるように、リードは pulse25 にビブラートを少し。
 */
const rep = (s, n) => Array(n).fill(s).join(" ");
/** オクターブベース(1小節): 根音を 8分で上下 */
const oct = (n) => { const lo = n, hi = n.replace(/\d/, (d) => String(+d + 1)); return `${lo} - ${hi} - ${lo} - ${hi} - ${lo} - ${hi} - ${lo} - ${hi} -`; };
/** 裏打ちのスタブ(1小節) */
const off = (a) => `- - ${a} - - - ${a} - - - ${a} - - - ${a} -`;

const LEAD = { wave: "pulse25", vol: 0.042, gate: 0.85, vib: 0.18, vibRate: 5.5, attack: 0.006 };
const BASS = { wave: "triangle", vol: 0.11, gate: 0.6 };
const STAB = { wave: "square", vol: 0.016, gate: 0.35 };
const DISCO = "k - h - k - o - k - h - k - o -";

export const SONGS = {
    // タイトル: F メジャー、明るい歌謡ポップ
    title: {
        bpm: 128,
        loop: true,
        tracks: [
            {
                ...LEAD,
                notes: [
                    "C5 . F5 . A5 . . . G5 . F5 . D5 . C5 .",
                    "Bb4 . D5 . F5 . . . E5 . D5 . C5 . . .",
                    "A4 . C5 . F5 . . . A5 . G5 . F5 . D5 .",
                    "E5 . . . G5 . . . C6 . . . . . - -",
                ].join(" "),
            },
            { ...STAB, notes: [off("A4"), off("F4"), off("A4"), off("G4")].join(" ") },
            { ...BASS, notes: [oct("F2"), oct("Bb1"), oct("D2"), oct("C2")].join(" ") },
            { wave: "drum", vol: 0.08, notes: rep(DISCO, 3) + " k - h - k - o - s - s - s s s s" },
        ],
    },

    // 対戦: A マイナーのディスコ。弾く前の緊張感を残して少し抑えめ
    stage: {
        bpm: 118,
        loop: true,
        tracks: [
            {
                ...LEAD, vol: 0.036,
                notes: [
                    "A4 . . . C5 . E5 . . . D5 . C5 . . .",
                    "G4 . . . B4 . D5 . . . C5 . B4 . . .",
                    "F4 . . . A4 . C5 . . . E5 . D5 . C5 .",
                    "E5 . . . . . G#4 . B4 . . . E5 . . .",
                    "A4 . . . C5 . E5 . . . A5 . G5 . E5 .",
                    "F5 . . . E5 . D5 . . . C5 . B4 . G4 .",
                    "A4 . . . C5 . F5 . . . E5 . D5 . C5 .",
                    "B4 . . . . . G#4 . E4 . . . - - - -",
                ].join(" "),
            },
            { ...STAB, notes: rep([off("C5"), off("B4"), off("A4"), off("G#4")].join(" "), 2) },
            { ...BASS, notes: rep([oct("A1"), oct("G1"), oct("F1"), oct("E1")].join(" "), 2) },
            { wave: "drum", vol: 0.075, notes: rep(DISCO, 7) + " k - h - k - o - s - h - s s s s" },
        ],
    },

    // 決勝: D マイナー、速く強く
    final: {
        bpm: 138,
        loop: true,
        tracks: [
            {
                ...LEAD, vol: 0.04,
                notes: [
                    "D5 . . D5 F5 . A5 . . . G5 . F5 . E5 .",
                    "C5 . . C5 E5 . G5 . . . F5 . E5 . D5 .",
                    "Bb4 . . Bb4 D5 . F5 . . . A5 . Bb5 . A5 .",
                    "A5 . . . . . C#5 . E5 . . . A5 . . .",
                ].join(" "),
            },
            { ...STAB, vol: 0.018, notes: [off("F4"), off("E4"), off("D4"), off("C#4")].join(" ") },
            { ...BASS, notes: [oct("D2"), oct("C2"), oct("Bb1"), oct("A1")].join(" ") },
            { wave: "drum", vol: 0.085, notes: rep("k - h k s - o - k - h k s - o -", 3) + " k - s - k - s - s s s s s s s s" },
        ],
    },

    // 勝ち(短いファンファーレ)
    clear: {
        bpm: 150,
        loop: false,
        tracks: [
            { ...LEAD, vol: 0.05, notes: "C5 - E5 - G5 - C6 . . . A5 - C6 - D6 . E6 . . . . . . . - - - - - - - -" },
            { ...STAB, notes: "E4 - - E4 - - G4 - - - A4 - A4 - - - G4 . . . . . . . - - - - - - - -" },
            { ...BASS, gate: 0.9, notes: "C2 - - - C2 - - - F1 - - - G1 - - - C2 . . . . . . . - - - - - - - -" },
            { wave: "drum", vol: 0.09, notes: "k - - - s - - - k - k - s - s s k - - - - - - - - - - - - - - -" },
        ],
    },

    // 自分の車が落ちた
    miss: {
        bpm: 120,
        loop: false,
        tracks: [
            { ...LEAD, vol: 0.045, notes: "E5 . D5 . C5 . B4 . A4 . . . . . - -" },
            { ...BASS, gate: 0.95, notes: "A2 . . . F2 . . . E2 . . . . . - -" },
        ],
    },

    // ゲームオーバー
    over: {
        bpm: 90,
        loop: false,
        tracks: [
            { ...LEAD, vol: 0.045, notes: "A4 . . . F4 . . . E4 . . . C4 . . . D4 . . . . . . . - - - - - - - -" },
            { ...BASS, gate: 0.95, notes: "D2 . . . . . . . Bb1 . . . A1 . . . D2 . . . . . . . - - - - - - - -" },
        ],
    },

    // エンディング: 夕暮れの駄菓子屋、ゆったり
    ending: {
        bpm: 96,
        loop: true,
        tracks: [
            {
                ...LEAD, vol: 0.044, echo: { time: 0.47, fb: 0.35, mix: 0.32 },
                notes: [
                    "E5 . . . G5 . C6 . . . B5 . . . G5 .",
                    "A5 . . . . . E5 . F5 . . . A5 . . .",
                    "G5 . . . E5 . C5 . D5 . . . E5 . G5 .",
                    "F5 . . . A5 . G5 . . . . . . . - .",
                ].join(" "),
            },
            { wave: "square", vol: 0.011, gate: 0.98, notes: ["E4 . . . . . . . D4 . . . . . . .", "C4 . . . . . . . C4 . . . . . . .", "E4 . . . . . . . D4 . . . . . . .", "C4 . . . . . . . B3 . . . . . . ."].join(" ") },
            { ...BASS, gate: 0.9, notes: ["C2 . . . G1 . . . B1 . . . G1 . . .", "A1 . . . E2 . . . F1 . . . C2 . . .", "C2 . . . G1 . . . B1 . . . G1 . . .", "F1 . . . C2 . . . G1 . . . D2 . . ."].join(" ") },
            { wave: "drum", vol: 0.06, notes: rep("k - c - s - c - k - c k s - c -", 4) },
        ],
    },
};
