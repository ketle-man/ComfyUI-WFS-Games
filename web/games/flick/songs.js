/**
 * FLICK HEART の BGM (オリジナル曲・ファミコン風)
 * 書式は common/audio.js を参照。1トークン = 16分音符。1小節 = 16トークン。1曲の全トラックは同じ長さ。
 *
 * ほかの作品(Knight / Star Formation / Sky Heart など)の「矩形波25% + 16分の分散和音 + オクターブで跳ねるベース
 * + キック・スネア・ハイハット」と聞き分けられるように、Flick Heart は次の「音の個性」で統一する:
 *   - メロディ: 矩形波50%(丸くて柔らかい、机の上の小さな遊びの音)
 *   - リズム:   シャッフル(swing)。メロディは8分の格子で書く
 *   - 伴奏:     分散和音は使わない。メロディを3ステップ遅れて小さくなぞる「やまびこチャンネル」(ファミコンの定番の技)
 *   - ベース:   三角波で4分音符ごとに歩く(和音の音 + 次の和音への半音の寄り道)
 *   - ドラム:   スネア・ハイハットなし。リム(r)・シェイカー(c)・手拍子(p)と軽いキック
 *   - 旋法:     タイトル=F ミクソリディア(E♭)、対戦=D ドリア(B)、決勝=G マイナー、エンディング=C リディア風(D 長三和音)
 * 作ったら `node tools/song_overlap.mjs flick` で、ほかの作品と和音の進み方・メロディが重なっていないか確かめる。
 */
const rep = (s, n) => Array(n).fill(s).join(" ");

/**
 * 8分の格子で書いたメロディを16分のトークンにする。1小節 = 8つ。
 *   音名 = 8分音符 / "~" = 前の音をさらに8分伸ばす / "_" = 8分休符 / "|" = 小節の区切り(読みやすさ用、無視)
 */
const e8 = (s) => s.split(/\s+/).filter((t) => t && t !== "|").map((t) => (t === "~" ? ". ." : t === "_" ? "- -" : `${t} .`)).join(" ");
/** 4分音符4つの歩くベース(1小節)。音を少し切って弾ませる */
const walk = (s) => s.split(/\s+/).filter(Boolean).map((n) => `${n} . . -`).join(" ");
/** やまびこチャンネル: k ステップ遅らせる(ループ曲は最後を頭に回す、ジングルは頭を休符で埋める) */
const delay = (notes, k, wrap = true) => {
    const t = notes.trim().split(/\s+/);
    const tail = t.slice(t.length - k).map((x) => (wrap ? x : "-"));
    return [...tail, ...t.slice(0, t.length - k)].join(" ");
};

// 音色
const LEAD = { wave: "square", vol: 0.032, gate: 0.78, vib: 0.12, vibRate: 5.2, attack: 0.006 };
const ECHO = { wave: "pulse12", vol: 0.011, gate: 0.6 };
const BASS = { wave: "triangle", vol: 0.13, gate: 0.85 };

// ドラム(スネアなし)
const GROOVE = "k - c - r - c - - - c - r - c -";
const GROOVE_FILL = "k - c - r - c - r - r - p - p -";

/** ループ曲を組み立てる(メロディ・やまびこ・ベース・ドラム) */
function song({ bpm, swing, lead, bass, drums, echoStep = 3, leadOpt = {}, echoOpt = {} }) {
    const notes = e8(lead);
    return {
        bpm, swing, loop: true,
        tracks: [
            { ...LEAD, ...leadOpt, notes },
            { ...ECHO, ...echoOpt, notes: delay(notes, echoStep) },
            { ...BASS, notes: bass.map(walk).join(" ") },
            { wave: "drum", vol: 0.06, notes: drums },
        ],
    };
}

export const SONGS = {
    // タイトル: F ミクソリディア。E♭ の和音で、のんびりとぼけた明るさ
    title: song({
        bpm: 120, swing: 0.3,
        lead: [
            "C5 D5 A5 ~ G5 F5 C5 _", "A4 C5 F5 ~ ~ ~ _ _", "Bb4 C5 G5 ~ F5 Eb5 Bb4 _", "D5 ~ F5 ~ Bb5 ~ _ _",
            "C5 D5 A5 ~ G5 F5 C6 ~", "A5 ~ F5 D5 E5 F5 A5 _", "G5 ~ Eb5 ~ Bb4 C5 Eb5 G5", "F5 ~ E5 ~ C5 ~ _ _",
            "D6 ~ C6 Bb5 F5 ~ D5 _", "F5 G5 Bb5 ~ ~ ~ _ _", "Bb5 ~ A5 G5 D5 ~ Bb4 _", "A4 D5 F#5 A5 D6 ~ _ _",
            "C6 ~ A5 F5 A5 ~ G5 _", "F5 ~ D5 A4 D5 E5 F5 _", "G5 ~ Eb5 ~ G5 Bb5 Eb6 ~", "D6 ~ C6 ~ _ _ _ _",
        ].join(" | "),
        bass: [
            "F2 A2 C3 A2", "F2 G2 A2 E2", "Eb2 G2 Bb2 C3", "Bb1 D2 F2 E2",
            "F2 A2 C3 C#2", "D2 F2 A2 E2", "Eb2 G2 Bb2 B1", "C2 E2 G2 B1",
            "Bb1 D2 F2 D2", "Bb1 C2 D2 F#2", "G2 Bb2 D2 C#2", "D2 F#2 A2 E2",
            "F2 A2 C3 C#2", "D2 F2 A2 D2", "Eb2 G2 Bb2 B1", "C2 E2 G2 E2",
        ],
        drums: [rep(GROOVE, 7), GROOVE_FILL, rep(GROOVE, 7), GROOVE_FILL].join(" "),
    }),

    // 対戦: D ドリア。スタッカートで、こっそり狙う感じ。キックなしで静かめ
    stage: song({
        bpm: 108, swing: 0.25, echoStep: 2,
        leadOpt: { gate: 0.55, vol: 0.03 }, echoOpt: { vol: 0.009 },
        lead: [
            "D5 _ F5 _ A5 B5 A5 _", "G5 _ B4 _ D5 E5 D5 _", "F5 _ A4 _ D5 F5 E5 D5", "B4 ~ ~ _ G4 A4 B4 _",
            "C5 _ F5 G5 A5 _ C6 A5", "E5 _ G5 _ C6 ~ B5 G5", "D5 E5 G5 _ B5 _ A5 G5", "E5 ~ ~ _ C#5 D5 E5 _",
            "F5 ~ E5 D5 Bb4 _ C5 D5", "A5 ~ G5 F5 C5 _ E5 F5", "B5 ~ A5 G5 D5 _ E5 G5", "A5 ~ ~ ~ _ _ F5 E5",
            "D5 _ F5 G5 Bb5 ~ A5 F5", "E5 _ G5 A5 Bb5 _ C6 G5", "B5 ~ A5 G5 D5 ~ B4 _", "C#5 ~ E5 ~ A5 ~ _ _",
        ].join(" | "),
        bass: [
            "D2 F2 A2 F#2", "G1 B1 D2 C#2", "D2 E2 F2 F#2", "G1 A1 B1 E2",
            "F1 A1 C2 B1", "C2 E2 G2 F#2", "G1 B1 D2 G#1", "A1 C#2 E2 A1",
            "Bb1 D2 F2 E2", "F1 A1 C2 F#1", "G1 B1 D2 C#2", "D2 F2 A2 A1",
            "Bb1 D2 F2 B1", "C2 E2 G2 F#2", "G1 B1 D2 G#1", "A1 C#2 E2 C#2",
        ],
        drums: [rep("- - c - r - c - - - c - r - c c", 7), "- - c - r - c - r - r - p - r -", rep("- - c - r - c - - - c - r - c c", 7), "- - c - r - c - r - r - p - p -"].join(" "),
    }),

    // 決勝: G マイナー。少しだけ真剣に(速さは控えめ、ハネも浅め)
    final: song({
        bpm: 120, swing: 0.15,
        leadOpt: { vol: 0.034 },
        lead: [
            "G5 ~ D5 ~ Bb5 C6 A5 G5", "G5 ~ Eb5 ~ Bb4 ~ C5 D5", "Eb5 ~ C5 ~ G5 ~ F5 Eb5", "D5 ~ F#5 ~ A5 ~ _ _",
            "G5 A5 Bb5 ~ D6 ~ C6 Bb5", "A5 ~ F5 ~ D5 ~ F5 _", "G5 ~ Eb5 C5 Eb5 G5 C6 ~", "Bb5 ~ A5 ~ F#5 ~ D5 _",
            "Bb5 ~ G5 Eb5 G5 ~ Bb5 _", "A5 ~ F#5 D5 F#5 ~ A5 _", "D6 ~ Bb5 F5 Bb5 ~ D6 _", "D6 ~ ~ ~ Bb5 ~ G5 _",
            "Eb6 ~ C6 G5 C6 ~ Eb6 _", "D6 ~ Bb5 G5 Eb5 ~ G5 _", "C6 ~ A5 ~ Eb5 ~ G5 _", "F#5 ~ A5 ~ D6 ~ _ _",
        ].join(" | "),
        bass: [
            "G1 A1 Bb1 B1", "C2 Eb2 G2 D2", "Eb2 G2 Bb2 C#2", "D2 F#2 A2 F#2",
            "G1 Bb1 D2 A1", "Bb1 D2 F2 B1", "C2 Eb2 G2 C#2", "D2 F#2 A2 D2",
            "Eb2 G2 Bb2 C#2", "D2 F#2 A2 A1", "Bb1 D2 F2 D2", "Eb2 G2 Bb2 B1",
            "C2 Eb2 G2 D2", "Eb2 G2 Bb2 Bb1", "A1 C2 Eb2 C#2", "D2 F#2 A2 F#2",
        ],
        drums: [rep("k - c - r - c - k - c k r - c -", 7), "k - r - r - r - p - p - p p p p", rep("k - c - r - c - k - c k r - c -", 7), "k - r - r - r - p - p - p p p p"].join(" "),
    }),

    // エンディング: C リディア風(D の長三和音が入る)。和音は2小節ずつゆっくり変わる。やまびこは遠め
    ending: song({
        bpm: 84, swing: 0.2,
        leadOpt: { gate: 0.9, vib: 0.18, vol: 0.032 }, echoOpt: { vol: 0.012, gate: 0.8 },
        lead: [
            "E5 ~ ~ ~ G5 ~ B5 ~", "C6 ~ ~ ~ G5 ~ E5 ~", "F#5 ~ ~ ~ A5 ~ D6 ~", "A5 ~ ~ ~ F#5 ~ E5 ~",
            "G5 ~ ~ ~ B5 ~ E6 ~", "D6 ~ B5 ~ G5 ~ E5 ~", "C6 ~ ~ ~ A5 ~ E5 ~", "E5 ~ ~ ~ ~ ~ _ _",
            "F5 ~ A5 ~ C6 ~ E6 D6", "C6 ~ ~ ~ A5 ~ F5 ~", "G5 ~ B5 ~ D6 ~ C6 ~", "B5 ~ ~ ~ ~ ~ _ _",
            "E6 ~ ~ ~ D6 ~ C6 ~", "G5 ~ ~ ~ E5 ~ C5 ~", "D5 ~ G5 ~ B5 ~ A5 ~", "G5 ~ ~ ~ ~ ~ _ _",
        ].join(" | "),
        bass: [
            "C2 E2 G2 E2", "C2 D2 E2 C#2", "D2 F#2 A2 F#2", "D2 E2 F#2 D#2",
            "E2 G2 B2 G2", "E2 F#2 G2 G#2", "A1 C2 E2 C2", "A1 B1 C2 E2",
            "F1 A1 C2 A1", "F1 G1 A1 F#1", "G1 B1 D2 B1", "G1 A1 B1 B1",
            "C2 E2 G2 E2", "C2 D2 E2 F#1", "G1 B1 D2 B1", "G1 A1 B1 B1",
        ],
        echoStep: 3,
        drums: rep("k - - - c - - - r - - - c - - -", 16),
    }),

    // 勝ち(短いファンファーレ): 最後に E♭(ミクソリディアの♭7)を通って F へ
    clear: (() => {
        const notes = e8("C5 F5 A5 C6 Eb6 ~ D6 ~ | F6 ~ ~ ~ ~ ~ _ _");
        return {
            bpm: 132, swing: 0.25, loop: false,
            tracks: [
                { ...LEAD, vol: 0.04, gate: 0.85, notes },
                { ...ECHO, vol: 0.014, notes: delay(notes, 3, false) },
                { ...BASS, notes: "F2 . . - A2 . . - C3 . . - Eb3 . . - F2 . . . . . . . . . . . - - - -" },
                { wave: "drum", vol: 0.07, notes: "k - c - r - c - r - r - p - p - k - - - - - - - - - - - - - - -" },
            ],
        };
    })(),

    // 自分の車が落ちた: 半音ずつ滑り落ちる
    miss: (() => {
        const notes = e8("A5 G#5 G5 F#5 F5 ~ ~ _");
        return {
            bpm: 120, swing: 0.25, loop: false,
            tracks: [
                { ...LEAD, vol: 0.036, gate: 0.85, notes },
                { ...ECHO, vol: 0.012, notes: delay(notes, 3, false) },
                { ...BASS, notes: "- - - - - - - - D2 . . . . . - -" },
                { wave: "drum", vol: 0.06, notes: "- - - - - - - - k - - - - - - -" },
            ],
        };
    })(),

    // ゲームオーバー: G マイナーへ静かに下がる
    over: (() => {
        const notes = e8("D5 ~ Bb4 ~ C5 ~ A4 ~ | G4 ~ ~ ~ ~ ~ _ _");
        return {
            bpm: 84, swing: 0.2, loop: false,
            tracks: [
                { ...LEAD, vol: 0.034, gate: 0.92, notes },
                { ...ECHO, vol: 0.012, gate: 0.8, notes: delay(notes, 3, false) },
                { ...BASS, notes: "G2 . . - F2 . . - Eb2 . . - D2 . . - G1 . . . . . . . . . . . - - - -" },
            ],
        };
    })(),
};
