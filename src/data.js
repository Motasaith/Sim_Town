// Static game data: constants, items, building catalog, balance tables.

export const T = 6;            // world units per tile
export const MAP = 40;         // tiles per side
export const PARCEL = 8;       // tiles per parcel side
export const PARCELS = MAP / PARCEL; // 5x5 parcels

export const HALF = (MAP * T) / 2;

// ---------------------------------------------------------------- items
export const RAW = {
  metal:     { n: 'Metal',       i: '🔩', c: '#9aa8b8', price: 6,  t: 20,  lvl: 1 },
  wood:      { n: 'Wood',        i: '🌲', c: '#a9743f', price: 6,  t: 30,  lvl: 1 },
  plastic:   { n: 'Plastic',     i: '🧴', c: '#e8584b', price: 8,  t: 45,  lvl: 3 },
  seeds:     { n: 'Seeds',       i: '🌱', c: '#6dbb4c', price: 8,  t: 55,  lvl: 5 },
  minerals:  { n: 'Minerals',    i: '💎', c: '#b79be0', price: 10, t: 70,  lvl: 2 },
  textiles:  { n: 'Textiles',    i: '🧵', c: '#e58bc4', price: 12, t: 90,  lvl: 9 },
  sugar:     { n: 'Sugar',       i: '🍬', c: '#f4a3c7', price: 14, t: 110, lvl: 11 },
  glass:     { n: 'Glass',       i: '🥃', c: '#7cd0e8', price: 16, t: 130, lvl: 14 },
  chemicals: { n: 'Chemicals',   i: '🧪', c: '#59d27a', price: 18, t: 150, lvl: 17 },
  feed:      { n: 'Animal Feed', i: '🌾', c: '#e5c14a', price: 20, t: 170, lvl: 20 },
};

// goods are made in stores from raw materials (and sometimes other goods)
export const GOODS = {
  // Building Supplies
  nails:   { n: 'Nails',        i: '📌', store: 'bsup', t: 30,  need: { metal: 1, minerals: 1 } },
  planks:  { n: 'Planks',       i: '📏', store: 'bsup', t: 40,  need: { wood: 2, metal: 1 } },
  bricks:  { n: 'Bricks',       i: '🧱', store: 'bsup', t: 55,  need: { minerals: 2, wood: 1 } },
  cement:  { n: 'Cement',       i: '🛢️', store: 'bsup', t: 70,  need: { minerals: 2, metal: 1 } },
  glue:    { n: 'Glue',         i: '🧷', store: 'bsup', t: 80,  need: { plastic: 1, wood: 1 } },
  paint:   { n: 'Paint',        i: '🎨', store: 'bsup', t: 95,  need: { plastic: 1, minerals: 1 } },
  // Hardware
  hammer:  { n: 'Hammer',       i: '🔨', store: 'hard', t: 60,  need: { metal: 1, wood: 1 } },
  shovel:  { n: 'Shovel',       i: '⛏️', store: 'hard', t: 80,  need: { metal: 2, wood: 1 } },
  ladder:  { n: 'Ladder',       i: '🏗️', store: 'hard', t: 95,  need: { wood: 2, metal: 1 } },
  drill:   { n: 'Drill',        i: '🔧', store: 'hard', t: 120, need: { metal: 2, plastic: 1 } },
  // Farmer's Market
  veg:     { n: 'Vegetables',   i: '🥕', store: 'farm', t: 60,  need: { seeds: 2 } },
  flour:   { n: 'Flour Bag',    i: '🌾', store: 'farm', t: 90,  need: { seeds: 2, minerals: 1 } },
  corn:    { n: 'Corn',         i: '🌽', store: 'farm', t: 100, need: { seeds: 3 } },
  berries: { n: 'Berries',      i: '🍇', store: 'farm', t: 130, need: { seeds: 2, sugar: 1 } },
  // Fashion
  hat:     { n: 'Hat',          i: '🎩', store: 'fash', t: 90,  need: { textiles: 1, plastic: 1 } },
  gloves:  { n: 'Gloves',       i: '🧤', store: 'fash', t: 110, need: { textiles: 2 } },
  shoes:   { n: 'Shoes',        i: '👟', store: 'fash', t: 130, need: { textiles: 2, plastic: 1 } },
  dress:   { n: 'Dress',        i: '👗', store: 'fash', t: 160, need: { textiles: 3, sugar: 1 } },
  // Furniture
  chair:   { n: 'Chair',        i: '🪑', store: 'furn', t: 100, need: { wood: 2, metal: 1 } },
  table:   { n: 'Table',        i: '🛋️', store: 'furn', t: 140, need: { wood: 3, metal: 1 } },
  lamp:    { n: 'Lamp',         i: '💡', store: 'furn', t: 150, need: { metal: 1, glass: 1 } },
  couch:   { n: 'Couch',        i: '🛏️', store: 'furn', t: 190, need: { wood: 2, textiles: 2 } },
  // Home appliances
  mixer:   { n: 'Blender',      i: '🥤', store: 'appl', t: 150, need: { plastic: 2, metal: 1 } },
  tv:      { n: 'TV',           i: '📺', store: 'appl', t: 200, need: { plastic: 2, glass: 1, metal: 1 } },
  fridge:  { n: 'Fridge',       i: '❄️', store: 'appl', t: 240, need: { metal: 3, plastic: 1, chemicals: 1 } },
  // Donut shop
  donut:   { n: 'Donut',        i: '🍩', store: 'donu', t: 110, need: { sugar: 2, seeds: 1 } },
  coffee:  { n: 'Coffee',       i: '☕', store: 'donu', t: 160, need: { seeds: 2, sugar: 1 } },
  cake:    { n: 'Cake',         i: '🍰', store: 'donu', t: 220, need: { sugar: 2, flour: 1, feed: 1 } },
  // Gardening supplies
  grass:   { n: 'Grass',        i: '🌿', store: 'gard', t: 70,  need: { seeds: 1, shovel: 1 } },
  sapling: { n: 'Tree Sapling', i: '🌳', store: 'gard', t: 100, need: { seeds: 2, shovel: 1 } },
  gfurn:   { n: 'Garden Chairs',i: '🪑', store: 'gard', t: 150, need: { plastic: 2, wood: 2, textiles: 1 } },
  firepit: { n: 'Fire Pit',     i: '🔥', store: 'gard', t: 190, need: { bricks: 2, shovel: 1, cement: 1 } },
  gnome:   { n: 'Garden Gnome', i: '🧙', store: 'gard', t: 210, need: { cement: 2, glue: 1 } },
  // Fast food
  icecream:{ n: 'Ice Cream',    i: '🍦', store: 'fast', t: 120, need: { feed: 1, sugar: 2 } },
  fries:   { n: 'Fries',        i: '🍟', store: 'fast', t: 140, need: { veg: 2, feed: 1 } },
  pizza:   { n: 'Pizza',        i: '🍕', store: 'fast', t: 200, need: { flour: 1, veg: 1, feed: 1 } },
  burger:  { n: 'Burger',       i: '🍔', store: 'fast', t: 230, need: { flour: 1, veg: 1, feed: 2 } },
  lemonade:{ n: 'Lemonade',     i: '🍋', store: 'fast', t: 170, need: { glass: 1, sugar: 1, berries: 1 } },
};

// special items: never made in factories, dropped by the city, rewards and trade. They do not use warehouse space.
export const SPECIAL = {
  camera: { n: 'Camera',      i: '📷', grp: 'storage' },
  lock:   { n: 'Lock',        i: '🔒', grp: 'storage' },
  bars:   { n: 'Steel Bars',  i: '⛓️', grp: 'storage' },
  dozer:  { n: 'Bulldozer',   i: '🚜', grp: 'land' },
  roller: { n: 'Road Roller', i: '🛻', grp: 'land' },
  excav:  { n: 'Excavator',   i: '⛏️', grp: 'land' },
};
export const SPECIAL_CASH = 6; // SimCash to buy one missing special item

export const ITEMS = {};
for (const [k, v] of Object.entries(RAW)) ITEMS[k] = { id: k, raw: true, ...v };
for (const [k, v] of Object.entries(GOODS)) {
  let p = 0;
  for (const [n, q] of Object.entries(v.need)) p += (RAW[n]?.price ?? GOODS[n]?.price ?? 10) * q;
  v.price = Math.ceil(p * 1.5 + v.t * 0.25);
  ITEMS[k] = { id: k, raw: false, ...v };
}

// ---------------------------------------------------------------- catalog
// cat: res ind com util svc park land
// w,d footprint in tiles. cost in simoleons. lvl = city level needed.
const c = (o) => o;
export const CATALOG = {
  house: c({ n: 'House', cat: 'res', w: 2, d: 2, cost: 120, lvl: 1, kind: 'house', xp: 12, desc: 'Residents pay taxes. Upgrade it to fit more people.' }),

  // utilities
  wind:    c({ n: 'Wind Turbine', cat: 'util', w: 1, d: 1, cost: 350,  lvl: 1,  kind: 'util', power: 12, desc: 'Clean power, small output.' }),
  coal:    c({ n: 'Coal Plant',   cat: 'util', w: 3, d: 3, cost: 1400, lvl: 2,  kind: 'util', power: 70, pollute: 1, desc: 'Lots of power, but pollution hurts nearby happiness.' }),
  solar:   c({ n: 'Solar Farm',   cat: 'util', w: 3, d: 2, cost: 4200, lvl: 7,  kind: 'util', power: 50, desc: 'Clean, strong power.' }),
  wtower:  c({ n: 'Water Tower',  cat: 'util', w: 2, d: 2, cost: 500,  lvl: 1,  kind: 'util', water: 40, desc: 'Fresh water for your citizens.' }),
  wplant:  c({ n: 'Water Plant',  cat: 'util', w: 3, d: 3, cost: 3600, lvl: 8,  kind: 'util', water: 140, desc: 'Big water supply.' }),
  sewage:  c({ n: 'Sewage Outlet',cat: 'util', w: 2, d: 2, cost: 700,  lvl: 3,  kind: 'util', sewage: 45, desc: 'Keeps the city clean.' }),
  sewplant:c({ n: 'Sewage Plant', cat: 'util', w: 3, d: 3, cost: 4800, lvl: 10, kind: 'util', sewage: 150, desc: 'Treats a whole district.' }),
  dump:    c({ n: 'Trash Dump',   cat: 'util', w: 2, d: 2, cost: 650,  lvl: 3,  kind: 'util', waste: 40, pollute: 0.5, desc: 'Collects waste.' }),
  recycle: c({ n: 'Recycling Center', cat: 'util', w: 3, d: 3, cost: 5200, lvl: 11, kind: 'util', waste: 140, desc: 'Clean waste handling.' }),

  // services (radius in tiles)
  fire:    c({ n: 'Fire Station',   cat: 'svc', w: 2, d: 2, cost: 1800, lvl: 4,  kind: 'svc', svc: 'fire',   r: 11, desc: 'Fire protection for nearby homes.' }),
  police:  c({ n: 'Police Station', cat: 'svc', w: 2, d: 2, cost: 2200, lvl: 5,  kind: 'svc', svc: 'police', r: 11, desc: 'Keeps the streets safe.' }),
  clinic:  c({ n: 'Clinic',         cat: 'svc', w: 2, d: 2, cost: 3000, lvl: 6,  kind: 'svc', svc: 'health', r: 11, desc: 'Healthcare for residents.' }),
  school:  c({ n: 'School',         cat: 'svc', w: 3, d: 2, cost: 4500, lvl: 8,  kind: 'svc', svc: 'edu',    r: 11, desc: 'Education boosts happiness.' }),

  // parks
  park1:   c({ n: 'Pocket Park',   cat: 'park', w: 1, d: 1, cost: 120,  lvl: 1,  kind: 'park', joy: 0.05, r: 6, desc: 'A little green space.' }),
  park2:   c({ n: 'City Park',     cat: 'park', w: 2, d: 2, cost: 900,  lvl: 4,  kind: 'park', joy: 0.09, r: 8, desc: 'Trees, benches and a pond.' }),
  play:    c({ n: 'Playground',    cat: 'park', w: 2, d: 2, cost: 1600, lvl: 9,  kind: 'park', joy: 0.1,  r: 8, desc: 'Kids love it.' }),
  plaza:   c({ n: 'Fountain Plaza',cat: 'park', w: 3, d: 3, cost: 4000, lvl: 13, kind: 'park', joy: 0.14, r: 10, desc: 'A grand fountain in the middle of town.' }),

  // factories (one raw material each)
  f_metal:    c({ n: 'Metal Factory',    cat: 'ind', w: 3, d: 3, cost: 250,  lvl: 1,  kind: 'factory', makes: 'metal',    pollute: 0.7 }),
  f_wood:     c({ n: 'Wood Factory',     cat: 'ind', w: 3, d: 3, cost: 300,  lvl: 1,  kind: 'factory', makes: 'wood',     pollute: 0.5 }),
  f_minerals: c({ n: 'Mineral Quarry',   cat: 'ind', w: 3, d: 3, cost: 500,  lvl: 2,  kind: 'factory', makes: 'minerals', pollute: 0.7 }),
  f_plastic:  c({ n: 'Plastics Factory', cat: 'ind', w: 3, d: 3, cost: 700,  lvl: 3,  kind: 'factory', makes: 'plastic',  pollute: 0.8 }),
  f_seeds:    c({ n: 'Seed Farm',        cat: 'ind', w: 3, d: 3, cost: 900,  lvl: 5,  kind: 'factory', makes: 'seeds',    pollute: 0.2 }),
  f_textiles: c({ n: 'Textile Mill',     cat: 'ind', w: 3, d: 3, cost: 1800, lvl: 9,  kind: 'factory', makes: 'textiles', pollute: 0.5 }),
  f_sugar:    c({ n: 'Sugar Mill',       cat: 'ind', w: 3, d: 3, cost: 2600, lvl: 11, kind: 'factory', makes: 'sugar',    pollute: 0.3 }),
  f_glass:    c({ n: 'Glass Works',      cat: 'ind', w: 3, d: 3, cost: 3400, lvl: 14, kind: 'factory', makes: 'glass',    pollute: 0.6 }),
  f_chemicals:c({ n: 'Chemical Plant',   cat: 'ind', w: 3, d: 3, cost: 4800, lvl: 17, kind: 'factory', makes: 'chemicals',pollute: 1 }),
  f_feed:     c({ n: 'Feed Mill',        cat: 'ind', w: 3, d: 3, cost: 6000, lvl: 20, kind: 'factory', makes: 'feed',     pollute: 0.4 }),

  // stores (goods)
  bsup: c({ n: 'Building Supplies', cat: 'com', w: 3, d: 2, cost: 600,  lvl: 2,  kind: 'store', desc: 'Nails, planks, bricks and more. Needed for upgrades.' }),
  hard: c({ n: 'Hardware Store',    cat: 'com', w: 3, d: 2, cost: 1500, lvl: 4,  kind: 'store', desc: 'Tools for bigger projects.' }),
  farm: c({ n: "Farmer's Market",   cat: 'com', w: 3, d: 2, cost: 2400, lvl: 6,  kind: 'store', desc: 'Fresh produce.' }),
  fash: c({ n: 'Fashion Store',     cat: 'com', w: 3, d: 2, cost: 4200, lvl: 10, kind: 'store', desc: 'Hats, shoes and dresses.' }),
  furn: c({ n: 'Furniture Store',   cat: 'com', w: 3, d: 2, cost: 6000, lvl: 14, kind: 'store', desc: 'Make every home cozy.' }),
  appl: c({ n: 'Home Appliances',   cat: 'com', w: 3, d: 2, cost: 8500, lvl: 18, kind: 'store', desc: 'Blenders, TVs and fridges.' }),
  donu: c({ n: 'Donut Shop',        cat: 'com', w: 3, d: 2, cost: 11000,lvl: 22, kind: 'store', desc: 'Sweet treats.' }),

  // landmarks
  clock:  c({ n: 'Clock Tower',   cat: 'land', w: 2, d: 2, cost: 22000, lvl: 15, kind: 'land', joy: 0.16, r: 12, tour: 40, desc: 'A proud symbol of your city. Tourists pay a visit.' }),
  wheel:  c({ n: 'Ferris Wheel',  cat: 'land', w: 4, d: 4, cost: 38000, lvl: 19, kind: 'land', joy: 0.2,  r: 14, tour: 80, desc: 'Sky-high fun and a steady tourist income.' }),
  mill:   c({ n: 'Windmill',      cat: 'land', w: 3, d: 3, cost: 30000, lvl: 24, kind: 'land', joy: 0.18, r: 13, tour: 60, desc: 'Charming countryside landmark.' }),

  // more stores
  gard: c({ n: 'Gardening Supplies', cat: 'com', w: 3, d: 2, cost: 9500,  lvl: 13, kind: 'store', desc: 'Grass, saplings and garden decor.' }),
  fast: c({ n: 'Fast Food',          cat: 'com', w: 3, d: 2, cost: 16000, lvl: 25, kind: 'store', desc: 'Ice cream, pizza and burgers.' }),

  // trade and Vu (one of each)
  thq:     c({ n: 'Global Trade HQ', cat: 'hq', w: 3, d: 3, cost: 2500,  lvl: 6,  kind: 'thq',     unique: true, desc: 'Sell your goods in a market stall and buy from other mayors.' }),
  depot:   c({ n: 'Trade Depot',     cat: 'hq', w: 2, d: 2, cost: 3000,  lvl: 9,  kind: 'depot',   unique: true, desc: 'Barter with travelling traders: swap items you have for items you need.' }),
  vu:      c({ n: 'Vu Tower',        cat: 'hq', w: 2, d: 2, cost: 6000,  lvl: 10, kind: 'vu',      unique: true, desc: "Dr. Vu's tower. Launch disasters, repair the damage and earn Vu Passes." }),
  port:    c({ n: 'Cargo Port',      cat: 'hq', w: 4, d: 3, cost: 9000,  lvl: 12, kind: 'port',    unique: true, edge: true, desc: 'A cargo ship docks here. Fill its crates for big rewards. Must touch the coast.' }),
  airport: c({ n: 'Cargo Airport',   cat: 'hq', w: 4, d: 4, cost: 18000, lvl: 18, kind: 'airport', unique: true, desc: 'Send cargo planes to other cities for rare rewards.' }),

  // specializations: raise the population of nearby homes (boost per category is capped)
  cinema:   c({ n: 'Movie Theater',      cat: 'spec', spec: 'ent',   w: 2, d: 2, cost: 7000,  lvl: 13, kind: 'spec', boost: 0.06, r: 10 }),
  bowling:  c({ n: 'Bowling Alley',      cat: 'spec', spec: 'ent',   w: 3, d: 2, cost: 11000, lvl: 15, kind: 'spec', boost: 0.08, r: 11 }),
  concert:  c({ n: 'Concert Hall',       cat: 'spec', spec: 'ent',   w: 3, d: 3, cost: 24000, lvl: 20, kind: 'spec', boost: 0.12, r: 13 }),
  stadium:  c({ n: 'Stadium',            cat: 'spec', spec: 'ent',   w: 4, d: 4, cost: 52000, lvl: 26, kind: 'spec', boost: 0.2,  r: 16 }),
  library:  c({ n: 'Library',            cat: 'spec', spec: 'edu',   w: 2, d: 2, cost: 6500,  lvl: 12, kind: 'spec', boost: 0.06, r: 10 }),
  college:  c({ n: 'Community College',  cat: 'spec', spec: 'edu',   w: 3, d: 2, cost: 15000, lvl: 16, kind: 'spec', boost: 0.09, r: 12 }),
  univ:     c({ n: 'University',         cat: 'spec', spec: 'edu',   w: 4, d: 3, cost: 38000, lvl: 22, kind: 'spec', boost: 0.15, r: 15 }),
  planet:   c({ n: 'Planetarium',        cat: 'spec', spec: 'edu',   w: 3, d: 3, cost: 48000, lvl: 27, kind: 'spec', boost: 0.17, r: 15 }),
  busterm:  c({ n: 'Bus Terminal',       cat: 'spec', spec: 'trans', w: 3, d: 2, cost: 9000,  lvl: 14, kind: 'spec', boost: 0.07, r: 12 }),
  helipad:  c({ n: 'Heliport',           cat: 'spec', spec: 'trans', w: 2, d: 2, cost: 26000, lvl: 24, kind: 'spec', boost: 0.1,  r: 14 }),
  trainst:  c({ n: 'Train Station',      cat: 'spec', spec: 'trans', w: 4, d: 2, cost: 34000, lvl: 21, kind: 'spec', boost: 0.13, r: 15 }),
  lifeguard:c({ n: 'Lifeguard Tower',    cat: 'spec', spec: 'beach', w: 2, d: 2, cost: 8000,  lvl: 16, kind: 'spec', boost: 0.08, r: 11, edge: true }),
  boardwalk:c({ n: 'Boardwalk',          cat: 'spec', spec: 'beach', w: 3, d: 2, cost: 18000, lvl: 19, kind: 'spec', boost: 0.11, r: 13, edge: true }),
  resort:   c({ n: 'Beach Resort',       cat: 'spec', spec: 'beach', w: 3, d: 3, cost: 42000, lvl: 23, kind: 'spec', boost: 0.17, r: 15, edge: true }),
};
export const SPECS = {
  ent:   { n: 'Entertainment',  i: '🎭' },
  edu:   { n: 'Education',      i: '🎓' },
  trans: { n: 'Transportation', i: '🚌' },
  beach: { n: 'Beach',          i: '🏖️' },
};
export const SPEC_CAP = 0.35; // max population boost per specialization type
for (const [k, v] of Object.entries(CATALOG)) {
  v.id = k;
  if (v.kind === 'factory') { v.desc = `Produces ${RAW[v.makes].n}.`; }
  if (v.kind === 'spec') { v.desc = `${SPECS[v.spec].n}: +${Math.round(v.boost * 100)}% population for homes within ${v.r} tiles.${v.edge ? ' Must touch the coast.' : ''}`; }
}

export const CATS = [
  { id: 'res',  n: 'Homes',     i: '🏠' },
  { id: 'ind',  n: 'Factories', i: '🏭' },
  { id: 'com',  n: 'Stores',    i: '🛒' },
  { id: 'util', n: 'Utilities', i: '⚡' },
  { id: 'svc',  n: 'Services',  i: '🚒' },
  { id: 'park', n: 'Parks',     i: '🌳' },
  { id: 'land', n: 'Landmarks', i: '🗼' },
  { id: 'spec', n: 'Specialize', i: '⭐' },
  { id: 'hq',   n: 'Trade & Vu', i: '🚢' },
];

export const STORE_ITEMS = {};
for (const [k, g] of Object.entries(GOODS)) (STORE_ITEMS[g.store] ||= []).push(k);

// ---------------------------------------------------------------- houses
export const HOUSE_POP = [4, 8, 14, 22, 36, 55, 80, 120];
export const HOUSE_LVL_REQ = [1, 2, 4, 7, 11, 16, 22, 29];
export const HOUSE_NAMES = ['Cottage', 'Family Home', 'Villa', 'Townhouse', 'Apartments', 'Mid-Rise', 'High-Rise', 'Skyscraper'];

// materials needed to upgrade from level L (1-based) to L+1
export function upgradeCost(L) {
  const pools = [
    { nails: 2, planks: 2 },
    { nails: 3, planks: 3, bricks: 1 },
    { bricks: 3, cement: 2, hammer: 1 },
    { cement: 3, glue: 2, hammer: 2, shovel: 1 },
    { glue: 3, paint: 2, ladder: 2, shovel: 2 },
    { paint: 3, ladder: 3, drill: 2, bricks: 4 },
    { paint: 4, drill: 3, cement: 5, glue: 4 },
  ];
  return { ...pools[Math.min(L - 1, pools.length - 1)] };
}
export function upgradeTime(L) { return 25 + L * 20; }
export function upgradeSimoleons(L) { return Math.round(100 * Math.pow(2.1, L - 1)); }

export const BUILD_TIME = { house: 8, util: 12, svc: 20, park: 6, factory: 10, store: 14, land: 40, spec: 30, thq: 20, depot: 16, vu: 25, port: 30, airport: 40 };

export function xpForLevel(L) { return Math.round(70 + L * L * 14); }

export function houseCost(count) { return Math.round(120 * Math.pow(1.12, count)); }

export function parcelCost(n) { return Math.round(800 * Math.pow(1.55, n)); }
// special items for land and storage expansion (BuildIt style)
export function parcelItems(n) { const k = 1 + Math.floor(n / 2); return { dozer: k, roller: k, excav: k }; }
export function storageItems(cap) { const k = 1 + Math.floor((cap - 120) / 60); return { camera: k, lock: k, bars: k }; }

// income cycle (game seconds) and per-pop coin value
export const TAX_CYCLE = 30;
export const TAX_PER_POP = 2.6;

export const NEEDS = [
  { id: 'power',  i: '⚡', n: 'Power' },
  { id: 'water',  i: '💧', n: 'Water' },
  { id: 'sewage', i: '🚽', n: 'Sewage' },
  { id: 'waste',  i: '🗑️', n: 'Waste' },
  { id: 'fire',   i: '🚒', n: 'Fire' },
  { id: 'police', i: '🚓', n: 'Police' },
  { id: 'health', i: '🏥', n: 'Health' },
  { id: 'edu',    i: '🎓', n: 'Education' },
];

// ---------------------------------------------------------------- characters (roam mode)
export const CHARACTERS = [
  { id: 'mayor',  n: 'Mayor Mia',     role: 'The Mayor',     skin: 0xf0c4a0, hair: 0x3a2418, top: 0x2f6fb5, bottom: 0x2b2f3a, hat: 'sash',   speed: 1.0,  desc: 'Knows every street by name.' },
  { id: 'chef',   n: 'Chef Chen',     role: 'Master Chef',   skin: 0xe8b88a, hair: 0x15110f, top: 0xf6f6f2, bottom: 0x4a4a52, hat: 'chef',   speed: 1.0,  desc: 'Fast with a spatula, faster on foot.' },
  { id: 'builder',n: 'Builder Bob',   role: 'Foreman',       skin: 0xd9a073, hair: 0x5a3a1e, top: 0xf2a01c, bottom: 0x3a4a6a, hat: 'hard',   speed: 0.95, desc: 'Hard hat, hard worker.' },
  { id: 'pilot',  n: 'Captain Priya', role: 'Pilot',         skin: 0xb27a54, hair: 0x120d0c, top: 0x23324d, bottom: 0x23324d, hat: 'cap',    speed: 1.05, desc: 'Always on schedule.' },
  { id: 'cop',    n: 'Officer Carlos',role: 'Police',        skin: 0xe2ae86, hair: 0x2a1b12, top: 0x2a4f9e, bottom: 0x1f2a45, hat: 'police', speed: 1.1,  desc: 'Protect and serve.' },
  { id: 'rock',   n: 'Rex Rocket',    role: 'Rock Star',     skin: 0xf0c4a0, hair: 0xd32f6a, top: 0x1b1b1f, bottom: 0x6a1f9e, hat: 'shades', speed: 1.0,  desc: 'Loud, proud, and glowing.' },
  { id: 'farmer', n: 'Farmer Fern',   role: 'Green Thumb',   skin: 0xd6a37a, hair: 0xb06a2a, top: 0x6aa84f, bottom: 0x6b4b2a, hat: 'straw',  speed: 1.0,  desc: 'Grows everything, even this city.' },
  { id: 'astro',  n: 'Nova',          role: 'Astronaut',     skin: 0xcf9a74, hair: 0x20202a, top: 0xe9edf2, bottom: 0xe9edf2, hat: 'helmet', speed: 1.0,  desc: 'Low gravity, high ambition.' },
];
