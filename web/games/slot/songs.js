/**
 * LUCKY HEART の BGM (オリジナル曲)
 * 書式は common/audio.js を参照。1トークン = 16分音符。1小節 = 16トークン。
 */

const rep = (s, n) => Array(n).fill(s).join(" ");

export const SONGS = {
    // カジノのラウンジ風(ハネるリズム): Cmaj7 - Am7 - Dm7 - G7
    casino: {
        bpm: 128,
        swing: 0.3,
        loop: true,
        tracks: [
            {
                wave: "pulse25", vol: 0.045, gate: 0.85, vib: 0.15,
                notes: [
                    "E5 . G5 . - - C6 . B5 . G5 . E5 . - -",
                    "C5 . E5 . A5 . . . G5 . E5 . C5 . - -",
                    "D5 . F5 . A5 . C6 . B5 . A5 . F5 . - -",
                    "G5 . . . F5 . D5 . B4 . D5 . G5 . . .",
                ].join(" "),
            },
            {
                wave: "pulse12", vol: 0.018, gate: 0.5, decay: 0.25,
                notes: [
                    "- - E4 . - - G4 . - - E4 . - - B4 .",
                    "- - C4 . - - E4 . - - C4 . - - G4 .",
                    "- - F4 . - - A4 . - - F4 . - - C5 .",
                    "- - B3 . - - D4 . - - F4 . - - B4 .",
                ].join(" "),
            },
            {
                wave: "triangle", vol: 0.15, gate: 0.8,
                notes: [
                    "C2 . . . E2 . . . G2 . . . A2 . . .",
                    "A1 . . . C2 . . . E2 . . . G2 . . .",
                    "D2 . . . F2 . . . A2 . . . C3 . . .",
                    "G1 . . . B1 . . . D2 . . . F2 . . .",
                ].join(" "),
            },
            { wave: "drum", vol: 0.07, notes: rep("k - h h s - h h k - h h s - h o", 4) },
        ],
    },
};
