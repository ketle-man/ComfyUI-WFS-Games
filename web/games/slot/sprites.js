/**
 * LUCKY HEART のドット絵(絵柄7種とディーラーの顔)。
 * 文字マップを Canvas に描いて、そのまま drawImage で使う。
 */

const PAL = {
    K: "#181018", W: "#f8f8f8",
    R: "#e82838", r: "#a01828",
    P: "#f85898", p: "#c02868",
    Y: "#f8c838", y: "#c08818",
    G: "#38b848", g: "#187828",
    V: "#9048d0", v: "#602890",
};

const MAPS = {
    seven: [
        "................",
        "..KKKKKKKKKKKK..",
        "..KWRRRRRRRRRK..",
        "..KRRRRRRRRRRK..",
        "..KRrrrrrrRRrK..",
        "..KKKKKKKKRRrK..",
        ".........KRRrK..",
        "........KRRrK...",
        ".......KRRrK....",
        "......KRRrK.....",
        "......KRRrK.....",
        ".....KRRrK......",
        ".....KRRrK......",
        ".....KRRrK......",
        ".....KKKKK......",
        "................",
    ],
    heart: [
        "................",
        "..KKKK....KKKK..",
        ".KPPPPK..KPPPPK.",
        "KPWWPPPKKPPPPPpK",
        "KPWPPPPPPPPPPPpK",
        "KPPPPPPPPPPPPPpK",
        "KPPPPPPPPPPPPPpK",
        ".KPPPPPPPPPPPpK.",
        "..KPPPPPPPPPpK..",
        "...KPPPPPPPpK...",
        "....KPPPPPpK....",
        ".....KPPPpK.....",
        "......KPpK......",
        ".......KK.......",
        "................",
        "................",
    ],
    bell: [
        "................",
        ".......KK.......",
        "......KYYK......",
        ".....KYYYyK.....",
        "....KWYYYYyK....",
        "....KWYYYYyK....",
        "...KWYYYYYYyK...",
        "...KYYYYYYYyK...",
        "...KYYYYYYYyK...",
        "..KYYYYYYYYYyK..",
        ".KYYYYYYYYYYYyK.",
        ".KKKKKKKKKKKKKK.",
        "......KyyK......",
        ".......KK.......",
        "................",
        "................",
    ],
    melon: [
        "................",
        ".....KKKKKK.....",
        "...KKGgGGgGKK...",
        "..KGGgGGgGGgGK..",
        ".KGWGgGGgGGgGGK.",
        ".KGWgGGgGGgGGgK.",
        "KGGgGGgGGgGGgGGK",
        "KGGgGGgGGgGGgGgK",
        "KGGgGGgGGgGGgGgK",
        "KGGgGGgGGgGGgGgK",
        ".KGgGGgGGgGGgGK.",
        ".KGgGGgGGgGGggK.",
        "..KKgGgGGgGgKK..",
        "....KKKKKKKK....",
        "................",
        "................",
    ],
    grape: [
        "........KK......",
        ".......KGgK.....",
        "...KKK.KgK......",
        "..KVVVKKKKKK....",
        "..KWVvKKVVVK....",
        "..KVvKVVKWVvK...",
        "...KKKWVvKVvK...",
        "...KVVKVvKKKKK..",
        "..KWVvKKKKVVVK..",
        "..KVvKVVVKWVvK..",
        "...KKKWVvKVvK...",
        "....KVKVvKKK....",
        "....KWVKKVVK....",
        ".....KVvKWvK....",
        "......KKKKK.....",
        "................",
    ],
    cherry: [
        "................",
        "...........KK...",
        "..........KGGK..",
        ".........KGK....",
        "........KGK.K...",
        ".......KGK..KK..",
        "......KGK....GK.",
        "..KKKKGK....KGK.",
        ".KRRRKK...KKKGK.",
        "KRWRRRrK.KRRRKK.",
        "KRWRRRrKKRWRRRrK",
        "KRRRRRrKKRWRRRrK",
        "KRRRRrrKKRRRRRrK",
        ".KrrrrK.KRRRRrrK",
        "..KKKK...KrrrrK.",
        "..........KKKK..",
    ],
};

// ディーラー(セシル): ワインレッドの髪・サイドポニー・緑の目・白シャツに黒ベスト・赤い蝶ネクタイ
const DEALER = [
    "...........KKKKKKKK.............",
    ".........KKRRRRRRRRKK...........",
    "........KRRhhRRRRRRRRK..........",
    ".......KRRhRRRRRRRRRRRK.........",
    "......KRRhRRRRRRRRRRRRRK........",
    "......KRRRRRRRRRRRRRRRRK........",
    ".....KRRRRrRRRRRRRRrRRRRK.......",
    ".....KRRRrSSSSRRRSSSSrRRRK......",
    ".....KRRrSSSSSSSSSSSSSrRRK......",
    ".....KRRSSSSSSSSSSSSSSSRRKK.....",
    ".....KRRSKKKSSSSSSKKKSSRRRRK....",
    ".....KRRSWEESSSSSSWEESSRRhRK....",
    ".....KRRSWEESSSSSSWEESSRRRRK....",
    ".....KRRSSSSSSSSSSSSSSSRRRRRK...",
    "......KRSmSSSSSSSSSSSmSRrRRRK...",
    "......KRSSSSSSSSSSSSSSSRRRRRK...",
    "......KRRSSSSSMMSSSSSSRRRRRRK...",
    ".......KRSSSSSSSSSSSSSRRRrRRK...",
    ".......KRRsSSSSSSSSSsRRKRRRK....",
    "........KRKsSSSSSSSsKRK.KRRK....",
    ".........K.KsSSSSSsK.K..KRRK....",
    "..........KWWsSSSsWWK....KRK....",
    ".......KKKWWWWTTTTWWWWKKK.KK....",
    ".....KKVVVWWWTTKTTWWWVVVKK......",
    "....KVVVVVVWWWTTWWWVVVVVVVK.....",
    "...KVVVVVVVWWWWWWWWVVVVVVVVK....",
    "...KVVvVVVVVWWWYWWWVVVVVvVVK....",
    "..KVVVvVVVVVWWWWWWVVVVVVvVVVK...",
    "..KVVVVVVVVVVWWWWVVVVVVVVVVVK...",
    "..KVVVVVVVVVVWWYWVVVVVVVVVVVK...",
    "..KVVVVVVVVVVVWWVVVVVVVVVVVVK...",
    "..KKKKKKKKKKKKKKKKKKKKKKKKKKK...",
];
const DEALER_PAL = {
    K: "#201018", R: "#a02838", r: "#701828", h: "#d85060",
    S: "#f8d0b0", s: "#e0a888", m: "#f8a8a8", E: "#30a060", W: "#f0f0f8",
    M: "#d06070", V: "#202030", v: "#404058", T: "#e02030", Y: "#f8d048",
};

function drawMap(rows, pal, scale) {
    const w = Math.max(...rows.map((r) => r.length));
    const c = document.createElement("canvas");
    c.width = w * scale;
    c.height = rows.length * scale;
    const g = c.getContext("2d");
    rows.forEach((row, y) => {
        [...row].forEach((ch, x) => {
            const col = pal[ch];
            if (!col) return;
            g.fillStyle = col;
            g.fillRect(x * scale, y * scale, scale, scale);
        });
    });
    return c;
}

function drawBar(size, fontName) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const u = size / 16;
    g.fillStyle = PAL.K;
    g.fillRect(0, 4 * u, size, 8 * u);
    g.fillStyle = "#282838";
    g.fillRect(u, 5 * u, size - 2 * u, 6 * u);
    g.fillStyle = PAL.W;
    g.fillRect(u, 5 * u, size - 2 * u, u * 0.5);
    g.fillStyle = PAL.Y;
    g.font = `${Math.round(5.6 * u)}px "${fontName}", monospace`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("BAR", size / 2, 8.2 * u);
    return c;
}

/** 絵柄ごとに { big: 64px, small: 32px } の canvas と、ディーラーの顔(160px)を作る */
export function makeSprites(fontName) {
    const symbols = {};
    for (const id of ["seven", "heart", "bell", "melon", "grape", "cherry"]) {
        symbols[id] = { big: drawMap(MAPS[id], PAL, 4), small: drawMap(MAPS[id], PAL, 2) };
    }
    symbols.bar = { big: drawBar(64, fontName), small: drawBar(32, fontName) };
    const dealer = drawMap(DEALER, DEALER_PAL, 5);
    return { symbols, dealer };
}
