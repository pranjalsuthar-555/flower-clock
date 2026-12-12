// seasons.ts: Japan's 72 micro-seasons (shichijuni-ko, 七十二候), about 5 days each.
//
// This is the version of the 1874 Ryakuhonreki almanac (略本暦), which Japan uses today.
// The start dates are the fixed calendar days commonly printed for it. The real almanac
// follows the sun, so a season can begin a day earlier or later from year to year.
// PLEASE CHECK this list against a source you trust. Each line is:
//     [month, day it starts, Japanese name, English name]
//
// One thing to know: Misaki Gothic (the Japanese pixel font) has no glyph for 4 rare kanji
// (睍 and 睆 in 黄鶯睍睆, 鱖 in 鱖魚群, 雊 in 雉始雊). For those three seasons the card
// prints the hiragana reading instead; they are the rows that have a fifth item (`shownAs`).

export interface Season {
  month: number;
  day: number;
  ja: string; //       the official name
  en: string; //       the English name
  shownAs?: string; // what the card prints when the font lacks a kanji (the hiragana reading)
}

type Row = [number, number, string, string, string?];

const ROWS: Row[] = [
  // ---- spring
  [2, 4, "東風解凍", "East wind melts the ice"],
  [2, 9, "黄鶯睍睆", "Bush warblers start singing in the mountains", "うぐいす なく"],
  [2, 14, "魚上氷", "Fish emerge from the ice"],
  [2, 19, "土脉潤起", "Rain moistens the soil"],
  [2, 24, "霞始靆", "Mist starts to linger"],
  [3, 1, "草木萌動", "Grass sprouts, trees bud"],
  [3, 6, "蟄虫啓戸", "Hibernating insects surface"],
  [3, 11, "桃始笑", "First peach blossoms"],
  [3, 16, "菜虫化蝶", "Caterpillars become butterflies"],
  [3, 21, "雀始巣", "Sparrows start to nest"],
  [3, 26, "桜始開", "The cherry trees begin to open"],
  [3, 31, "雷乃発声", "Distant thunder"],
  [4, 5, "玄鳥至", "Swallows return"],
  [4, 10, "鴻雁北", "Wild geese fly north"],
  [4, 15, "虹始見", "First rainbows"],
  [4, 20, "葭始生", "First reeds sprout"],
  [4, 25, "霜止出苗", "Last frost, rice seedlings grow"],
  [4, 30, "牡丹華", "Peonies bloom"],
  // ---- summer
  [5, 5, "蛙始鳴", "Frogs start singing"],
  [5, 10, "蚯蚓出", "Worms surface"],
  [5, 15, "竹笋生", "Bamboo shoots sprout"],
  [5, 21, "蚕起食桑", "Silkworms start feasting on mulberry leaves"],
  [5, 26, "紅花栄", "Safflowers bloom"],
  [5, 31, "麦秋至", "Wheat ripens and is harvested"],
  [6, 6, "螳螂生", "Praying mantises hatch"],
  [6, 11, "腐草為蛍", "Rotten grass becomes fireflies"],
  [6, 16, "梅子黄", "Plums turn yellow"],
  [6, 21, "乃東枯", "Self-heal withers"],
  [6, 26, "菖蒲華", "Irises bloom"],
  [7, 1, "半夏生", "Crow-dipper sprouts"],
  [7, 7, "温風至", "Warm winds blow"],
  [7, 12, "蓮始開", "First lotus blossoms"],
  [7, 17, "鷹乃学習", "Hawks learn to fly"],
  [7, 23, "桐始結花", "Paulownia trees produce seeds"],
  [7, 28, "土潤溽暑", "The earth is damp, the air is humid"],
  [8, 2, "大雨時行", "Great rains sometimes fall"],
  // ---- autumn
  [8, 7, "涼風至", "Cool winds blow"],
  [8, 12, "寒蝉鳴", "Evening cicadas sing"],
  [8, 17, "蒙霧升降", "Thick fog descends"],
  [8, 23, "綿柎開", "Cotton flowers bloom"],
  [8, 28, "天地始粛", "The heat starts to die down"],
  [9, 2, "禾乃登", "Rice ripens"],
  [9, 8, "草露白", "Dew glistens white on the grass"],
  [9, 13, "鶺鴒鳴", "Wagtails sing"],
  [9, 18, "玄鳥去", "Swallows leave"],
  [9, 23, "雷乃収声", "Thunder ceases"],
  [9, 28, "蟄虫坏戸", "Insects hole up underground"],
  [10, 3, "水始涸", "Farmers drain the fields"],
  [10, 8, "鴻雁来", "Wild geese return"],
  [10, 13, "菊花開", "Chrysanthemums bloom"],
  [10, 18, "蟋蟀在戸", "Crickets chirp around the door"],
  [10, 23, "霜始降", "First frost"],
  [10, 28, "霎時施", "Light rains sometimes fall"],
  [11, 2, "楓蔦黄", "Maple leaves and ivy turn yellow"],
  // ---- winter
  [11, 7, "山茶始開", "Camellias bloom"],
  [11, 12, "地始凍", "The land starts to freeze"],
  [11, 17, "金盞香", "Daffodils bloom"],
  [11, 22, "虹蔵不見", "Rainbows hide"],
  [11, 27, "朔風払葉", "The north wind blows the leaves from the trees"],
  [12, 2, "橘始黄", "Tachibana citrus leaves start to turn yellow"],
  [12, 7, "閉塞成冬", "The sky closes over, and it becomes winter"],
  [12, 12, "熊蟄穴", "Bears start hibernating in their dens"],
  [12, 17, "鱖魚群", "Salmon gather and swim upstream", "さけのうお むらがる"],
  [12, 22, "乃東生", "Self-heal sprouts"],
  [12, 27, "麋角解", "Deer shed their antlers"],
  [1, 1, "雪下出麦", "Wheat sprouts under the snow"],
  [1, 5, "芹乃栄", "Parsley flourishes"],
  [1, 10, "水泉動", "Springs thaw"],
  [1, 15, "雉始雊", "Pheasants start to call", "きじ はじめて なく"],
  [1, 20, "款冬華", "Butterburs bud"],
  [1, 25, "水沢腹堅", "Ice thickens on the streams"],
  [1, 30, "鶏始乳", "Hens start laying eggs"],
];

// Sorted by date in the year, so the lookup below is simple.
export const SEASONS: Season[] = ROWS.map(([month, day, ja, en, shownAs]) => ({ month, day, ja, en, shownAs })).sort(
  (a, b) => a.month - b.month || a.day - b.day
);

// The micro-season a date belongs to: the last one that has started on or before it.
export function seasonFor(date: Date): Season {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  let pick = SEASONS[SEASONS.length - 1]; // (never used: 1 January always has a season)
  for (const s of SEASONS) {
    if (s.month < m || (s.month === m && s.day <= d)) pick = s;
  }
  return pick;
}
