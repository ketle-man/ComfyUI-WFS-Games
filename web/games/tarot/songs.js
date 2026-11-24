/**
 * TAROT HEART の BGM (オリジナル曲)
 * 書式は common/audio.js を参照。1トークン = 16分音符、1小節 = 16トークン。
 * 格闘ゲームらしい短調の8ビート。他のゲームと似ないよう、和声的短音階とオルガン風の重ねを使う。
 */

const rep = (s, n) => Array(n).fill(s).join(" ");
const bar8 = (r, f) => `${r} . ${r} ${f} ${r} . ${r} ${f} ${r} . ${r} ${f} ${r} . ${f} ${r}`;

export const SONGS = {
    // タイトル: 重い鐘のようなベースとアルペジオ (Am - F - Dm - E)
    title: {
        bpm: 92, loop: true,
        tracks: [
            { wave: "square", vol: 0.04, gate: 0.95, decay: 1.2, echo: { time: 0.32, fb: 0.4, mix: 0.4 },
                notes: ["A4 . . . . . E5 . . . C5 . . . B4 .", "A4 . . . . . F5 . . . E5 . . . C5 .", "D5 . . . . . F5 . . . A5 . . . G#5 .", "B5 . . . . . G#5 . . . E5 . - - - -"].join(" ") },
            { wave: "pulse12", vol: 0.018, gate: 0.5, notes: [rep("A3 C4 E4 C4", 4), rep("F3 A3 C4 A3", 4), rep("D3 F3 A3 F3", 4), rep("E3 G#3 B3 G#3", 4)].join(" ") },
            { wave: "triangle", vol: 0.16, gate: 0.9, notes: ["A1 . . . . . . . A1 . . . . . . .", "F1 . . . . . . . F1 . . . . . . .", "D2 . . . . . . . D2 . . . . . . .", "E2 . . . . . . . E1 . . . . . . ."].join(" ") },
            { wave: "drum", vol: 0.08, notes: rep("k - - - - - - - s - - - - - - -", 4) },
        ],
    },
    // キャラ選択: 速めのアルペジオ (Dm - Bb - C - A)
    select: {
        bpm: 132, loop: true,
        tracks: [
            { wave: "pulse25", vol: 0.04, gate: 0.8,
                notes: ["D5 . F5 . A5 . F5 . D6 . A5 . F5 . A5 .", "D5 . F5 . Bb5 . F5 . D6 . Bb5 . F5 . Bb5 .", "E5 . G5 . C6 . G5 . E6 . C6 . G5 . C6 .", "C#6 . A5 . E5 . A5 . C#6 . E6 . . . - ."].join(" ") },
            { wave: "triangle", vol: 0.15, gate: 0.7, notes: [bar8("D2", "D3"), bar8("Bb1", "Bb2"), bar8("C2", "C3"), bar8("A1", "A2")].join(" ") },
            { wave: "drum", vol: 0.08, notes: rep("k - h - s - h - k k h - s - h h", 4) },
        ],
    },
    // 対戦1: 疾走する8ビート (Em - C - D - B)
    fight1: {
        bpm: 150, loop: true,
        tracks: [
            { wave: "sawtooth", vol: 0.03, gate: 0.85, echo: { time: 0.2, fb: 0.25, mix: 0.25 },
                notes: ["E5 . . B4 . . E5 . F#5 . G5 . F#5 . E5 .", "C5 . . . E5 . G5 . A5 . G5 . E5 . C5 .", "D5 . . A4 . . D5 . E5 . F#5 . A5 . F#5 .", "D#5 . . . F#5 . B5 . A5 . F#5 . D#5 . B4 .",
                    "E5 . G5 . B5 . . . A5 . G5 . F#5 . E5 .", "C6 . B5 . A5 . G5 . E5 . . . G5 . A5 .", "B5 . A5 . F#5 . D5 . A5 . F#5 . D5 . A4 .", "B4 . D#5 . F#5 . A5 . B5 . . . - - - -"].join(" ") },
            { wave: "pulse12", vol: 0.016, gate: 0.5, notes: [rep("E4 G4 B4 G4", 4), rep("C4 E4 G4 E4", 4), rep("D4 F#4 A4 F#4", 4), rep("B3 D#4 F#4 D#4", 4)].join(" ").repeat(1) + " " + [rep("E4 G4 B4 G4", 4), rep("C4 E4 G4 E4", 4), rep("D4 F#4 A4 F#4", 4), rep("B3 D#4 F#4 D#4", 4)].join(" ") },
            { wave: "triangle", vol: 0.17, gate: 0.6, notes: [bar8("E2", "E3"), bar8("C2", "C3"), bar8("D2", "D3"), bar8("B1", "B2"), bar8("E2", "E3"), bar8("C2", "C3"), bar8("D2", "D3"), bar8("B1", "B2")].join(" ") },
            { wave: "drum", vol: 0.09, notes: rep("k - h k s - h - k - h k s - h s", 8) },
        ],
    },
    // 対戦2: ゆっくり重いリフ (Cm - Ab - Bb - G)
    fight2: {
        bpm: 118, loop: true,
        tracks: [
            { wave: "square", vol: 0.035, gate: 0.9, vib: 0.15,
                notes: ["C5 . . . Eb5 . G5 . . . F5 . Eb5 . D5 .", "Eb5 . . . C5 . Ab4 . . . C5 . Eb5 . Ab5 .", "G5 . . . F5 . D5 . . . Bb4 . D5 . F5 .", "D5 . . . B4 . G4 . . . B4 . D5 . - ."].join(" ") },
            { wave: "sawtooth", vol: 0.022, gate: 0.5, notes: [bar8("C3", "G3"), bar8("Ab2", "Eb3"), bar8("Bb2", "F3"), bar8("G2", "D3")].join(" ") },
            { wave: "triangle", vol: 0.17, gate: 0.6, notes: [bar8("C2", "C2"), bar8("Ab1", "Ab1"), bar8("Bb1", "Bb1"), bar8("G1", "G1")].join(" ") },
            { wave: "drum", vol: 0.1, notes: rep("k - - k s - - - k - k - s - - h", 4) },
        ],
    },
    // 最終戦(逆位置): 不安なオルガン (Bm - G - F# - F#)
    boss: {
        bpm: 140, loop: true,
        tracks: [
            { wave: "square", vol: 0.035, gate: 0.95, echo: { time: 0.21, fb: 0.35, mix: 0.3 },
                notes: ["B4 . C5 . B4 . A#4 . B4 . F#5 . . . E5 .", "D5 . E5 . D5 . C#5 . D5 . B5 . . . G5 .", "F#5 . G5 . F#5 . F5 . F#5 . C#6 . . . A#5 .", "B5 . A#5 . G#5 . F#5 . F5 . . . C#5 . . ."].join(" ") },
            { wave: "pulse12", vol: 0.02, gate: 0.4, notes: [rep("B3 D4 F#4 B4", 4), rep("G3 B3 D4 G4", 4), rep("F#3 A#3 C#4 F#4", 4), rep("F#3 A#3 C#4 E4", 4)].join(" ") },
            { wave: "triangle", vol: 0.17, gate: 0.6, notes: [bar8("B1", "B2"), bar8("G1", "G2"), bar8("F#1", "F#2"), bar8("F#1", "F#2")].join(" ") },
            { wave: "drum", vol: 0.1, notes: rep("k h s h k k s h k h s h k s s s", 4) },
        ],
    },
    // 勝利
    win: {
        bpm: 140, loop: false,
        tracks: [
            { wave: "square", vol: 0.05, gate: 0.9, notes: "E5 . G5 . B5 . E6 . . . D6 . . . B5 . E6 . . . . . . . - - - - - - - -" },
            { wave: "triangle", vol: 0.16, gate: 0.9, notes: "E2 . . . E3 . . . C3 . . . D3 . . . E3 . . . . . . . - - - - - - - -" },
            { wave: "drum", vol: 0.09, notes: "k - - - s - - - k - - - s - s s k - - - - - - - - - - - - - - -" },
        ],
    },
    // とどめの時間: 鼓動のような低音
    finish: {
        bpm: 100, loop: true,
        tracks: [
            { wave: "triangle", vol: 0.2, gate: 0.4, notes: rep("C2 . C2 . - - - - - - - - - - - -", 2) },
            { wave: "square", vol: 0.025, gate: 0.9, decay: 1.6, notes: "C5 . . . . . . . . . . . . . . . Db5 . . . . . . . . . . . . . . ." },
        ],
    },
    // エンディング
    ending: {
        bpm: 96, loop: true,
        tracks: [
            { wave: "pulse25", vol: 0.045, gate: 0.95, echo: { time: 0.3, fb: 0.35, mix: 0.35 },
                notes: ["E5 . . . D5 . C5 . . . B4 . C5 . A4 .", "F5 . . . E5 . D5 . . . C5 . D5 . F5 .", "E5 . . . G5 . C6 . . . B5 . A5 . G5 .", "A5 . . . . . G#5 . . . . . A5 . . ."].join(" ") },
            { wave: "pulse12", vol: 0.018, gate: 0.5, notes: [rep("A3 C4 E4 C4", 4), rep("F3 A3 C4 A3", 4), rep("C4 E4 G4 E4", 4), rep("E3 G#3 B3 G#3", 2), rep("A3 C4 E4 C4", 2)].join(" ") },
            { wave: "triangle", vol: 0.15, gate: 0.9, notes: ["A1 . . . . . . . E2 . . . . . . .", "F1 . . . . . . . C2 . . . . . . .", "C2 . . . . . . . G2 . . . . . . .", "E2 . . . . . . . A1 . . . . . . ."].join(" ") },
        ],
    },
};
