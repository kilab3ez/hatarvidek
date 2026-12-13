function makeGridMap(options) {
  const nodes = [];
  const edges = [];
  const edgeKeys = new Set();
  const baseId = (column, row) => "base-" + column + "-" + row;
  const addEdge = (first, second) => {
    const key = [first, second].sort().join("|");
    if (!edgeKeys.has(key)) {
      edgeKeys.add(key);
      edges.push([first, second]);
    }
  };

  nodes.push({
    id: "hq-0",
    type: "headquarters",
    label: "Türkiz főhadiszállás",
    homeOf: 0,
    x: 0,
    y: 1,
  });
  nodes.push({
    id: "hq-1",
    type: "headquarters",
    label: "Korall főhadiszállás",
    homeOf: 1,
    x: options.baseColumns + 1,
    y: 1,
  });

  for (let column = 0; column < options.baseColumns; column += 1) {
    for (let row = 0; row < options.rows; row += 1) {
      const id = baseId(column, row);
      const restriction = options.restrictedBases?.[id] || {};
      nodes.push({
        id,
        type: "base",
        label: restriction.label || ("Bázis " + (column + 1) + "-" + (row + 1)),
        x: column + 1,
        y: row,
        minStrength: restriction.minStrength || null,
        maxStrength: restriction.maxStrength || null,
      });

      if (column > 0) addEdge(id, baseId(column - 1, row));
      if (row > 0) addEdge(id, baseId(column, row - 1));
    }
  }

  const middleRow = Math.floor(options.rows / 2);
  addEdge("hq-0", baseId(0, middleRow));
  addEdge("hq-1", baseId(options.baseColumns - 1, middleRow));

  const regions = [];
  for (let column = 0; column < options.baseColumns - 1; column += 1) {
    for (let row = 0; row < options.rows - 1; row += 1) {
      const id = "region-" + column + "-" + row;
      regions.push({
        id,
        label: (row === 0 ? "Északi" : "Déli") + " " + (column + 1) + ". régió",
        boundary: [
          baseId(column, row),
          baseId(column + 1, row),
          baseId(column + 1, row + 1),
          baseId(column, row + 1),
        ],
        medals: options.regionMedals?.[id] || 1,
      });
    }
  }

  return {
    id: options.id,
    name: options.name,
    description: options.description,
    baseColumns: options.baseColumns,
    rows: options.rows,
    medalGoal: options.medalGoal,
    backgroundImage: options.backgroundImage || null,
    nodes,
    edges,
    regions,
  };
}

export const MAPS = [
  makeGridMap({
    id: "paraberki-utak",
    name: "Páraberek",
    description: "Keskeny, négy régiót összekötő útvonalhálózat.",
    baseColumns: 3,
    rows: 3,
    medalGoal: 3,
    backgroundImage: "./assets/maps/paraberki.png",
  }),
  makeGridMap({
    id: "zuzmara-gerinc",
    name: "Zúzmaragerinc",
    description: "Szélesebb fennsík központi, erősebb őrhellyel.",
    baseColumns: 4,
    rows: 3,
    medalGoal: 4,
    backgroundImage: "./assets/maps/zuzmara-gerinc.png",
    regionMedals: {
      "region-1-0": 2,
      "region-1-1": 2,
    },
    restrictedBases: {
      "base-1-1": { label: "Sziklaszoros", minStrength: 4 },
    },
  }),
  makeGridMap({
    id: "bastyak-probaja",
    name: "Bástyák próbája",
    description: "Bemutató pálya három, eltérő erejű tornyot őrző bázissal.",
    baseColumns: 4,
    rows: 3,
    medalGoal: 4,
    regionMedals: {
      "region-1-0": 2,
      "region-1-1": 2,
    },
    restrictedBases: {
      "base-0-1": { label: "Őrtorony", minStrength: 2, maxStrength: 4 },
      "base-1-1": { label: "Napbástya", minStrength: 6 },
      "base-2-1": { label: "Kőszoros", maxStrength: 3 },
    },
  }),
];

export const PLAYERS = [
  { name: "Türkiz Szövetség", shortName: "Türkiz", marker: "◆", color: "turquoise" },
  { name: "Korall Szövetség", shortName: "Korall", marker: "●", color: "coral" },
];

export const UNITS = [
  { id: "borsocsillag", name: "Borsócsillag", symbol: "✦", image: "./assets/units/unit-borsocsillag.png", strength: 1, ability: null },
  { id: "tuzorszem", name: "Tűzőrszem", symbol: "◈", image: "./assets/units/unit-tuzorszem.png", strength: 2, ability: null },
  { id: "lapbuvar", name: "Lápbúvár", symbol: "⬟", image: "./assets/units/unit-lapbuvar.png", strength: 3, ability: null },
  {
    id: "terkepfurkesz",
    name: "Térképfürkész",
    symbol: "⌖",
    image: "./assets/units/unit-terkepfurkesz.png",
    strength: 3,
    ability: {
      type: "drawOne",
      description: "Lehelyezés után húzz 1 egységet, ha van helyed.",
    },
  },
  { id: "rezlovag", name: "Rézlovag", symbol: "♜", image: "./assets/units/unit-rezlovag.png", strength: 4, ability: null },
  { id: "kohatu", name: "Kőhátú", symbol: "⬢", image: "./assets/units/unit-kohatu.png", strength: 5, ability: null },
  { id: "felhojaro", name: "Felhőjáró", symbol: "☁", image: "./assets/units/unit-felhojaro.png", strength: 6, ability: null },
  { id: "ustokos", name: "Üstököskígyó", symbol: "☄", image: "./assets/units/unit-ustokos.png", strength: 7, ability: null },
  {
    id: "terszokkento",
    name: "Térszökkenő",
    symbol: "✧",
    image: "./assets/units/unit-terszokkento.png",
    strength: 4,
    ability: {
      type: "anywhere",
      description: "Kapcsolódástól függetlenül letehető, kivéve az ellenfél főhadiszállására: oda csak a saját főhadiszállásodhoz kapcsolódva tehető.",
    },
  },
  {
    id: "maghordo-mano",
    name: "Maghordó manó",
    symbol: "❀",
    image: "./assets/units/unit-maghordo-mano.png",
    strength: 1,
    ability: {
      type: "drawTwo",
      description: "Lehelyezés után húzz 2 egységet a készletből.",
    },
  },
  {
    id: "kemfutar",
    name: "Kémfutár",
    symbol: "⌕",
    image: "./assets/units/unit-kemfutar.png",
    strength: 5,
    ability: {
      type: "destroyOpponentHandUnit",
      description: "Válassz egy lapot az ellenfél kezéből; fedd fel és küldd a temetőbe.",
    },
  },
  {
    id: "alakvalto",
    name: "Alakváltó joker",
    symbol: "◇",
    image: "./assets/units/unit-alakvalto.png",
    strength: 0,
    ability: {
      type: "joker",
      description: "0 erejű joker: bármely erejű ellenfél-egységre is letehető, és bármi rátehető.",
    },
  },
];

export const UNIT_BY_ID = Object.fromEntries(UNITS.map((unit) => [unit.id, unit]));
export const MAP_BY_ID = Object.fromEntries(MAPS.map((map) => [map.id, map]));
