/* build-data.js — генерация обогащённого каталога для прототипа v3.
   Источник: prototypes-2/products_parsed.json
   (реальные отделы, 92 артикула, 94 ТН ВД, 91 описание, 123 фото). */
const fs = require('fs');
const path = require('path');

const OUT = __dirname;
// Источник можно переопределить: PYRA_SRC_DIR=/путь/к/prototypes-2 node build-data.js
const SRC_DIR = process.env.PYRA_SRC_DIR || path.join(__dirname, '..', 'prototypes-2');
const SRC = path.join(SRC_DIR, 'products_parsed.json');
const SRC_ASSETS = path.join(SRC_DIR, 'assets', 'products');
if (!fs.existsSync(SRC)) {
  console.error('Не найден источник: ' + SRC + '\nУкажите папку prototypes-2 через PYRA_SRC_DIR.');
  process.exit(1);
}

const src = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const P = src.products;

/* ------------------------------------------------------------ таксономия */
const L1 = {
  packaging: { name: 'Упаковка и HoReCa', slug: 'upakovka', desc: 'Пакеты, посуда и расходники для HoReCa' },
  newyear:   { name: 'Новый год и декор', slug: 'novyy-god', desc: 'Гирлянды, украшения, праздничный стол' },
  socks:     { name: 'Носки и трикотаж',  slug: 'noski', desc: 'Носки, следы, гольфы' },
  sport:     { name: 'Спорттовары',        slug: 'sport', desc: 'Экипировка, защита, тренажёры' },
  home:      { name: 'Хозтовары и уборка', slug: 'hoztovary', desc: 'Уборка, уход, электротовары' },
  textile:   { name: 'Текстиль и хранение',slug: 'tekstil', desc: 'Полотенца, вешалки, хранение' },
  bags:      { name: 'Сумки и аксессуары', slug: 'sumki', desc: 'Тоут, шоперы, аксессуары' },
  toys:      { name: 'Игрушки и творчество',slug: 'igrushki', desc: 'Головоломки, календари, подарочные наборы' }
};

const L2 = {
  'upakovka.paket':        { name: 'Пакеты и подарочная упаковка', l1: 'packaging' },
  'upakovka.posuda':       { name: 'Посуда и стаканы',             l1: 'packaging' },
  'upakovka.salfetki':     { name: 'Салфетки и расходники',        l1: 'packaging' },
  'upakovka.kuhnya':        { name: 'Кухонные мелочи',               l1: 'packaging' },
  'novyy-god.girlyandy':    { name: 'Гирлянды и иллюминация',        l1: 'newyear' },
  'novyy-god.ukrasheniya': { name: 'Ёлочные украшения и игрушки',  l1: 'newyear' },
  'novyy-god.stol':        { name: 'Праздничный стол',             l1: 'newyear' },
  'novyy-god.melochi':     { name: 'Праздничные мелочи',            l1: 'newyear' },
  'noski.noski':           { name: 'Носки',                        l1: 'socks' },
  'noski.sledki':          { name: 'Следы и гольфы',                l1: 'socks' },
  'sport.zashchita':       { name: 'Спортзащита и экипировка',      l1: 'sport' },
  'sport.treнажоры':       { name: 'Тренажёры и инвентарь',         l1: 'sport' },
  'hoztovary.mochalki':    { name: 'Мочалки и губки',               l1: 'home' },
  'hoztovary.uborka':      { name: 'Щётки, салфетки и уборка',      l1: 'home' },
  'hoztovary.uhod':        { name: 'Уход за одеждой',               l1: 'home' },
  'hoztovary.electro':     { name: 'Электротовары',                l1: 'home' },
  'tekstil.polotentsa':    { name: 'Полотенца и баня',              l1: 'textile' },
  'tekstil.veshalki':      { name: 'Вешалки и хранение',            l1: 'textile' },
  'sumki.tout':            { name: 'Тоут и шоперы',                l1: 'bags' },
  'igrushki.golovolomki':  { name: 'Головоломки и календари',       l1: 'toys' },
  'igrushki.podarochnye':  { name: 'Подарочные наборы',            l1: 'toys' }
};

/* Маппинг исходных отделов источника */
const SRC_DEPT = {
  'Упаковка': 'upakovka.paket',
  'Тарелка одноразова': 'upakovka.posuda',
  'Стакан одноразовый': 'upakovka.posuda',
  'Мочалки': 'hoztovary.mochalki',
  'Мочалки и губки': 'hoztovary.mochalki',
  'Щетки': 'hoztovary.uborka',
  'Носки': 'noski.noski',
  'Носки НГ': 'noski.noski',
  'НГ': 'novyy-god.ukrasheniya',
  'Новый год': 'novyy-god.ukrasheniya',
  'Свечи декор': 'novyy-god.melochi',
  'Спорт': 'sport.treнажоры',
  'Вешалки': 'tekstil.veshalki',
  'Текстиль': 'tekstil.polotentsa',
  'Игрушки': 'igrushki.golovolomki'
};

/* Маркеры сезонного товара — отделяют «праздничный стол» от бытовых позиций */
const NY = /(свеч|ёлк|елк|рождеств|празднич|на нг|new ?year|звезд|золот(ой|ая) шар|ёл)/i;
const TABLEWARE = /(рюмка|бокал|тарелк|стакан|трубочк|набор столов|одноразов|кружк)/i;
const CLOTH = /(салфетк|микрофибр|тряпк|полотенц)/i;

function classify(name) {
  const n = name;
  if (/(носк|носки|следик|следы|гольфы|колготк)/i.test(n)) return /след/i.test(n) ? 'noski.sledki' : 'noski.noski';
  if (/(гирлянд|иллюминац|светодиодн.*лент|led ?лент)/i.test(n)) return 'novyy-god.girlyandy';
  if (/(сосульк|подвеск|снеговик|бусы на|колпак|шар(ы|и|ов)?(?![а-яё])|конфет)/i.test(n)) return 'novyy-god.ukrasheniya';
  if (/(игрушк|игрушк)/i.test(n) && !/празднич/i.test(n)) return 'igrushki.golovolomki';
  if (TABLEWARE.test(n)) return NY.test(n) ? 'novyy-god.stol' : 'upakovka.posuda';
  if (/(свеч|фейерверк|торт|скатерт|бокал|рюмк)/i.test(n)) return 'novyy-god.stol';
  if (/(пакет|мешок для подарк|подарочн.*пакет)/i.test(n)) return 'upakovka.paket';
  if (/(салфетк|насадк.*швабр)/i.test(n)) return 'upakovka.salfetki';
  if (/(доска разд|форм.*выпеч|шпател|капуст|орехокол|путешественник)/i.test(n)) return 'upakovka.kuhnya';
  if (/(головоломк|квиш|пазл|адвент|конструктор)/i.test(n)) return 'igrushki.golovolomki';
  if (/(мочал|губк)/i.test(n)) return 'hoztovary.mochalki';
  if (/(щетк|футляр|салфетк|тряпк)/i.test(n)) return 'hoztovary.uborka';
  if (/(стирк|капсул)/i.test(n)) return 'hoztovary.uhod';
  if (/(удлинител|фильтр сетев|зарядн|power ?bank|светодиодн|электрон)/i.test(n)) return 'hoztovary.electro';
  if (/(полотенц|пештемаль|держатель)/i.test(n)) return 'tekstil.polotentsa';
  if (/(вешалк|плечик|шкаф|хранен|крючок)/i.test(n)) return 'tekstil.veshalki';
  if (/(сумк|тоут|шопер)/i.test(n)) return 'sumki.tout';
  if (/(указк|суппорт|наколен|брюд|защит|перчатк.*спорт|спортивн|шейкер|гантел|мяч|эспандер|коврик|резинк|бутылк.*спорт|спортм)/i.test(n)) return 'sport.zashchita';
  if (/(национал|сувенир|матрёшк|хохлом|жостк)/i.test(n)) return 'igrushki.podarochnye';
  if (NY.test(n)) return 'novyy-god.melochi';
  return 'upakovka.kuhnya';
}

/* Уточнение L2 внутри отдела источника — правила не должны менять L1. */
function refine(name, l2) {
  const l1 = L2[l2].l1;
  if (l1 === 'newyear') {
    if (/гирлянд|иллюминац/i.test(name)) return 'novyy-god.girlyandy';
    if (/сосульк|подвеск|снеговик|бусы на|колпак|шар(ы|и|ов)?(?![а-яё])|игрушк/i.test(name)) return 'novyy-god.ukrasheniya';
    if (TABLEWARE.test(name) || /свеч|фейерверк|торт|скатерт/i.test(name)) return 'novyy-god.stol';
    return 'novyy-god.melochi';
  }
  if (l1 === 'packaging') {
    if (/пакет|мешок/i.test(name)) return 'upakovka.paket';
    if (/салфетк/i.test(name)) return 'upakovka.salfetki';
    if (TABLEWARE.test(name)) return 'upakovka.posuda';
    return 'upakovka.kuhnya';
  }
  if (l1 === 'home') {
    if (/мочал|губк/i.test(name)) return 'hoztovary.mochalki';
    if (/щетк|футляр|салфетк|тряпк/i.test(name)) return 'hoztovary.uborka';
    if (/стирк|капсул/i.test(name)) return 'hoztovary.uhod';
    return 'hoztovary.electro';
  }
  if (l1 === 'textile') return /полотенц|пештемаль|держатель/i.test(name) ? 'tekstil.polotentsa' : 'tekstil.veshalki';
  if (l1 === 'socks') return /след/i.test(name) ? 'noski.sledki' : 'noski.noski';
  if (l1 === 'sport') return /защит|суппорт|наколен|брюд|перчатк/i.test(name) ? 'sport.zashchita' : 'sport.treнажоры';
  if (l1 === 'toys') return /головолом|квиш|пазл|адвент|конструктор/i.test(name) ? 'igrushki.golovolomki' : 'igrushki.podarochnye';
  return l2;
}

/* --------------------------------------------------------------- утилиты */
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rnd(seed, mod) { return hash(String(seed)) % mod; }
const round10 = n => Math.max(10, Math.round(n / 10) * 10);

const BRANDS = [
  [/РОЙЕ|Roye/i, 'ROYE'], [/SolaFresh/i, 'SOLAFRESH'], [/Vinconte/i, 'VINCONTE'],
  [/Искринка/i, 'ISKRINKA'], [/Green ?Day/i, 'GREENDay'], [/Bouquet/i, 'BOUQUET'],
  [/Pasabahce/i, 'PASABAHCE'], [/Kitchen/i, 'KITCHEN'], [/Вес[её]лая затея/i, 'VESELAYA ZATEYA'],
  [/Пикми/i, 'PIKMI'], [/\bSVC\b/i, 'SVC'], [/Technoarmy/i, 'TECHNOARMY']
];
const brandOf = n => { for (const [re, b] of BRANDS) if (re.test(n)) return b; return 'ПИРАМИДА'; };

const MATERIAL = [
  [/крафт/i, 'Крафт-картон'], [/хлопок/i, 'Хлопок'], [/нейлон/i, 'Нейлон'], [/полиэстер/i, 'Полиэстер'],
  [/полиэтилен/i, 'Полиэтилен'], [/пластик/i, 'Пластик'], [/силикон/i, 'Силикон'], [/дерев|бамбук/i, 'Дерево'],
  [/металл/i, 'Металл'], [/стекл/i, 'Стекло'], [/микрофибр/i, 'Микрофибра'], [/шерст/i, 'Шерсть'],
  [/бумаж/i, 'Бумага'], [/воск/i, 'Воск'], [/латекс/i, 'Латекс'], [/капрон/i, 'Капрон'], [/резин/i, 'Резина']
];
const COLORS = [
  [/бел/i, 'Белый'], [/красн/i, 'Красный'], [/золот/i, 'Золотой'], [/серебр/i, 'Серебристый'],
  [/ч[её]рн/i, 'Чёрный'], [/зел[её]н/i, 'Зелёный'], [/син/i, 'Синий'], [/крафт/i, 'Крафтовый'],
  [/ж[её]лт/i, 'Жёлтый'], [/розов/i, 'Розовый'], [/разноцвет/i, 'Разноцветный'], [/пудра/i, 'Пудровый'],
  [/фиолет/i, 'Фиолетовый'], [/серы/i, 'Серый'], [/беж/i, 'Бежевый']
];
const pick = (list, n) => { for (const [re, v] of list) if (re.test(n)) return v; return null; };

const TNVED_BY_L2 = {
  'upakovka.paket': '3923290000', 'upakovka.posuda': '3923370000', 'upakovka.salfetki': '6310900000',
  'upakovka.kuhnya': '8215990000', 'novyy-god.girlyandy': '9405109000', 'novyy-god.ukrasheniya': '9505109000',
  'novyy-god.stol': '9403800000', 'novyy-god.melochi': '9505909000', 'noski.noski': '6110200000',
  'noski.sledki': '6110300000', 'sport.zashchita': '4015190000', 'sport.treнажоры': '9506910000',
  'hoztovary.mochalki': '5605009000', 'hoztovary.uborka': '9603309000', 'hoztovary.uhod': '3402200000',
  'hoztovary.electro': '8544490000', 'tekstil.polotentsa': '6302600000', 'tekstil.veshalki': '9403600000',
  'sumki.tout': '4202920000', 'igrushki.golovolomki': '9503009000', 'igrushki.podarochnye': '9504909000'
};

const CITIES = [
  { id: 'almaty', name: 'Алматы', weight: 100 }, { id: 'astana', name: 'Астана', weight: 62 },
  { id: 'shymkent', name: 'Шымкент', weight: 48 }, { id: 'karaganda', name: 'Караганда', weight: 34 },
  { id: 'aktobe', name: 'Актобе', weight: 26 }, { id: 'atyrau', name: 'Атырау', weight: 22 }
];

/* --------------------------------------------------- дедупликация по EAN-13 */
const byEan = new Map(), kept = [], merged = [];
P.forEach(p => {
  const ean = p.barcode || null;
  if (ean && byEan.has(ean)) {
    const k = byEan.get(ean);
    if (!k.variants) k.variants = [];
    k.variants.push({ name: p.name, dept: p.category });
    merged.push(p.id);
    return;
  }
  if (ean) byEan.set(ean, p);
  kept.push(p);
});

/* ------------------------------------------------------------- обогащение */
/* Ценовые bands — за упаковку, по каждой L2-категории. */
const BASE = {
  'upakovka.paket': [400, 2600], 'upakovka.posuda': [500, 4200], 'upakovka.salfetki': [300, 1800],
  'upakovka.kuhnya': [350, 2200],
  'novyy-god.girlyandy': [800, 5200], 'novyy-god.ukrasheniya': [400, 3000],
  'novyy-god.stol': [300, 2400], 'novyy-god.melochi': [300, 2200],
  'noski.noski': [700, 3200], 'noski.sledki': [400, 1600],
  'sport.zashchita': [1400, 6800], 'sport.trenazhory': [900, 6500],
  'hoztovary.mochalki': [400, 2200], 'hoztovary.uborka': [350, 1800],
  'hoztovary.uhod': [300, 1600], 'hoztovary.electro': [600, 3600],
  'tekstil.polotentsa': [1200, 7200], 'tekstil.veshalki': [900, 3200],
  'sumki.tout': [900, 4200],
  'igrushki.golovolomki': [500, 2600], 'igrushki.podarochnye': [600, 3000]
};

function packOf(p, name) {
  const n = name.toLowerCase();
  const m = n.match(/(\d+)\s*шт\s*\/?\s*уп/) || n.match(/(\d+)\s*пар/) || n.match(/(\d+)\s*шт/);
  const per = m ? parseInt(m[1], 10) : (p.unit === 'пара' ? 1 : p.unit === 'уп' ? 10 : 1);
  const label = /пар/.test(n) || p.unit === 'пара' ? 'пар' : 'шт';
  let pack = p.unit === 'пара' ? 'пара' : p.unit === 'шт' ? 'шт' : 'уп (' + per + ' ' + label + ')';
  return { per: Math.max(1, Math.min(200, per)), label, pack };
}

/* Размерный множитель: крупный товар дороже. По максимальной стороне в см. */
function sizeFactor(name) {
  const dims = [];
  // составные габариты: 30x40x5 см
  for (const m of name.matchAll(/(\d+(?:[.,]\d+)?)\s*[xх*×]\s*(\d+)(?:\s*[xх*×]\s*(\d+))?/gi)) {
    dims.push(Math.max(
      parseFloat(m[1].replace(',', '.')), parseFloat(m[2].replace(',', '.')),
      m[3] ? parseFloat(m[3].replace(',', '.')) : 0));
  }
  // одиночный габарит с единицей: 100м, 38см, 8.5см.
  // Важно: без \b — в JS граница слова не работает после кириллицы.
  for (const m of name.matchAll(/(\d+(?:[.,]\d+)?)\s*(см|мм|м)(?![а-яёa-z])/gi)) {
    let v = parseFloat(m[1].replace(',', '.'));
    const u = m[2].toLowerCase();
    if (u === 'мм') v /= 10; else if (u === 'м') v *= 100;
    dims.push(v);
  }
  // диаметр: d7см
  for (const m of name.matchAll(/[dд]\s*(\d+(?:[.,]\d+)?)\s*см/gi)) dims.push(parseFloat(m[1].replace(',', '.')));

  const real = dims.filter(v => v > 0 && v < 100000);
  if (!real.length) return 1;
  const mx = Math.max(...real);
  if (mx < 15) return 0.62;
  if (mx < 40) return 0.85;
  if (mx < 80) return 1;
  if (mx < 150) return 1.55;
  if (mx < 300) return 2.3;
  if (mx < 2000) return 3.2;
  if (mx < 5000) return 3.9;
  if (mx < 10000) return 4.5;
  return 5;
}

/* Расходники: свечи, салфетки, шарики для стирки и т.п. — дешёвая мелочёвка */
const CONSUMABLE = /(свеча|спич|салфетк|стирк|капсул|шарик|фольга|лента|скотч|кетчут|губк|мочал|пенал)/i;

/* Генерация артикулов: реальный артикул поставщика → код из названия →
   house-артикул. Артикул обязан быть уникальным и непустым. */
const L2CODE = {
  'upakovka.paket': 'UPK', 'upakovka.posuda': 'POS', 'upakovka.salfetki': 'SAL', 'upakovka.kuhnya': 'KUH',
  'novyy-god.girlyandy': 'GIR', 'novyy-god.ukrasheniya': 'UKR', 'novyy-god.stol': 'STL', 'novyy-god.melochi': 'MEL',
  'noski.noski': 'NOS', 'noski.sledki': 'SLD', 'sport.zashchita': 'SPZ', 'sport.trenazhory': 'SPT',
  'hoztovary.mochalki': 'MOC', 'hoztovary.uborka': 'UBR', 'hoztovary.uhod': 'UHD', 'hoztovary.electro': 'ELC',
  'tekstil.polotentsa': 'POL', 'tekstil.veshalki': 'VSH', 'sumki.tout': 'TOT',
  'igrushki.golovolomki': 'GLV', 'igrushki.podarochnye': 'PDN'
};
const usedArt = new Set();
const seqByL2 = {};
function registerArt(base, id) {
  let a = base;
  if (usedArt.has(a)) a = base + '-' + id.slice(0, 4);
  let i = 2;
  while (usedArt.has(a)) { a = base + '-' + id.slice(0, 4) + '-' + i; i++; }
  usedArt.add(a);
  return a;
}
function articleFor(p, name, l2key) {
  let base = p.sku ? String(p.sku).trim() : '';
  if (!base) {
    // код из названия: 4–6 цифр, не являющиеся габаритом или количеством в упаковке
    const m = name.match(/(?:^|[\s\-–/])(\d{4,6})(?!\s*(см|мм|шт|пар|уп|%))/i);
    base = m ? m[1] : '';
  }
  if (!base) {
    const pre = L2CODE[l2key] || 'GEN';
    seqByL2[l2key] = (seqByL2[l2key] || 0) + 1;
    base = 'P3-' + pre + '-' + String(seqByL2[l2key]).padStart(3, '0');
  }
  return registerArt(base, p.id);
}

const out = kept.map(p => {
  const name = p.name.trim();
  let l2key = classify(name);
  if (l2key === 'upakovka.kuhnya' && SRC_DEPT[p.category]) l2key = SRC_DEPT[p.category];
  l2key = refine(name, l2key);
  const l2 = L2[l2key], l1 = L1[l2.l1];
  const h = hash(p.id);
  const pk = packOf(p, name);
  let [lo, hi] = BASE[l2key] || [500, 3000];
  if (CONSUMABLE.test(name)) { lo = Math.round(lo * 0.45); hi = Math.round(hi * 0.30); }

  let p1 = round10(((lo + hi) / 2) * (0.86 + rnd(h + 21, 29) / 100) * sizeFactor(name));
  p1 = Math.max(p1, round10(16 * pk.per));          // не ниже ~16 ₸ за единицу
  const d10w = 8 + rnd(h + 2, 11);
  const d50w = 5 + rnd(h + 3, 9);
  const p10 = round10(p1 * (1 - d10w / 100));
  const p50 = round10(p10 * (1 - d50w / 100));
  // Скидка считается ИЗ итоговых округлённых цен — тогда бейдж и цена
  // не могут разойтись ни на одном товаре.
  const d10 = Math.round((1 - p10 / p1) * 100);
  const d50 = Math.round((1 - p50 / p1) * 100);

  const outAll = rnd(h + 11, 100) < 6;
  const total = outAll ? 0 : (rnd(h + 12, 100) < 7 ? 3 + rnd(h + 13, 13) : 40 + rnd(h + 14, 900));
  const stock = {};
  let assigned = 0;
  CITIES.forEach((c, ci) => {
    let q;
    if (ci === 0) q = Math.round(total * 0.55);
    else if (ci === CITIES.length - 1) q = Math.max(0, total - assigned);
    else q = Math.round(total * 0.45 * (c.weight / 100) / 2.1);
    assigned += q;
    stock[c.id] = Math.max(0, q);
  });
  const totalStock = Object.values(stock).reduce((a, b) => a + b, 0);

  const material = pick(MATERIAL, name) || (l2.l1 === 'packaging' ? 'Полимерный материал' : 'Не указан поставщиком');
  const color = pick(COLORS, name) || 'Ассорти';
  const sizeM = name.match(/(\d+)\s*[xх*×]\s*(\d+)(?:\s*[xх*×]\s*(\d+))?\s*(см|мм|м)?/i);
  const size = sizeM ? sizeM[0].replace(/\s+/g, ' ') : (/(\d+\s*см|\d+[-–]\d+)/i.exec(name) || [null])[0] || 'Не указан';

  const art = articleFor(p, name, l2key);

  const specs = {
    'Артикул': art,
    'Бренд': brandOf(name),
    'Категория': l1.name + ' / ' + l2.name,
    'Материал': material,
    'Цвет': color,
    'Размер / габарит': size,
    'Единица поставки': pk.pack,
    'В единице': pk.per + ' ' + pk.label,
    'ТН ВД': p.tnved || TNVED_BY_L2[l2key],
    'EAN-13': p.barcode || 'нет данных',
    'Назначение': l2.name
  };
  if (p.description) specs['Описание'] = String(p.description).slice(0, 400);

  const imgs = [];
  const localId = p.id.slice(0, 8);
  if (fs.existsSync(path.join(SRC_ASSETS, localId + '.webp'))) imgs.push('assets/products/' + localId + '.webp');
  (p.images || []).slice(0, 2).forEach(u => { if (!imgs.includes(u)) imgs.push(u); });
  if (!imgs.length) imgs.push('assets/placeholder/' + l2key.replace('.', '-') + '.svg');

  return {
    id: localId, fullId: p.id, name,
    sku: art, ean: p.barcode || null,
    tnved: p.tnved || null, tnvedEstimated: !p.tnved,
    l1: l2.l1, l1Slug: l1.slug, l1Name: l1.name,
    l2: l2key, l2Name: l2.name, l2Slug: l2key.replace('.', '-'),
    brand: specs['Бренд'],
    unit: pk.pack, perUnitCount: pk.per, perUnitLabel: pk.label,
    p1, p10, p50, d10, d50,
    stock, totalStock, inStock: totalStock > 0, lowStock: totalStock > 0 && totalStock <= 15,
    specs, imgs, hasPhoto: imgs[0].startsWith('assets/products/'),
    variants: p.variants || []
  };
});

/* ------------------------------------------------------ категории и счётчики */
const cats = {};
out.forEach(i => {
  if (!cats[i.l1]) cats[i.l1] = { slug: i.l1Slug, name: i.l1Name, count: 0, subs: {} };
  cats[i.l1].count++;
  cats[i.l1].subs[i.l2] = { name: i.l2Name, slug: i.l2Slug, count: (cats[i.l1].subs[i.l2]?.count || 0) + 1 };
});
const brands = {};
out.forEach(i => { brands[i.brand] = (brands[i.brand] || 0) + 1; });

const assortments = [
  { id: 'opt', name: 'Опт', desc: 'Полный склад в Алматы', ids: out.map(i => i.id) },
  { id: 'ready', name: 'Фото + EAN-13', desc: 'Готовый медиа-кит и штрихкод', ids: out.filter(i => i.hasPhoto && i.ean).map(i => i.id) },
  { id: 'horeca', name: 'Для HoReCa', desc: 'Расходники для кафе и доставки', ids: out.filter(i => ['packaging', 'home'].includes(i.l1)).map(i => i.id) },
  { id: 'ny', name: 'Наурыз 2027', desc: 'Сезонная подборка к празднику', ids: out.filter(i => i.l1 === 'newyear').map(i => i.id) }
];

/* ---------------------------------------------------------------- запись */
// ВАЖНО: data.js уже собрана из расширенной выгрузки (1 449 SKU, источник
// https://piramida-dusky.vercel.app/). Пересборка из prototypes-2/products_parsed.json
// вернёт старый набор из 237 позиций и потеряет новые. Поэтому без --force не пишем.
const OUT_DATA = path.join(OUT, 'data.js');
const force = process.argv.includes('--force');
let existingCount = 0;
if (fs.existsSync(OUT_DATA)) {
  const m = fs.readFileSync(OUT_DATA, 'utf8').match(/"sku":/g);
  existingCount = m ? m.length : 0;
}
if (existingCount > P.length && !force) {
  console.log('data.js уже содержит ' + existingCount + ' SKU — пересборка из products_parsed.json даст ' +
    P.length + ' и потеряет расширенную выгрузку.');
  console.log('Запись пропущена. Если пересборка нужна осознанно: node build-data.js --force');
  process.exit(0);
}

fs.writeFileSync(OUT_DATA,
  '/* Сгенерировано build-data.js — не редактировать руками. */\nwindow.PYRA3 = ' +
  JSON.stringify({
    meta: { generated: new Date().toISOString().slice(0, 10), source: src.source, sourceTotal: P.length, uniqueSkus: out.length, mergedDuplicates: merged.length },
    cities: CITIES.map(c => ({ id: c.id, name: c.name })),
    l1: L1, l2: L2, cats, brands, assortments, products: out
  }, null, 1) + ';\n', 'utf8');

/* ------------------------------------------------------- ассеты и заглушки */
const OUT_ASSETS = path.join(OUT, 'assets/products');
fs.mkdirSync(OUT_ASSETS, { recursive: true });
(fs.existsSync(SRC_ASSETS) ? fs.readdirSync(SRC_ASSETS) : []).forEach(f => fs.copyFileSync(path.join(SRC_ASSETS, f), path.join(OUT_ASSETS, f)));
['banner-main.jpg', 'banner-bags.jpg', 'banner-nauryz.jpg', 'logo-piramida.svg'].forEach(f => {
  const s = path.join(SRC_DIR, 'assets', f);
  if (fs.existsSync(s)) fs.copyFileSync(s, path.join(OUT, 'assets', f));
});

const PH = path.join(OUT, 'assets/placeholder');
fs.mkdirSync(PH, { recursive: true });
const TINT = { packaging: '#c97b3f', newyear: '#8a5fb0', socks: '#2f6f5e', sport: '#3b6ea5', home: '#6b7b3a', textile: '#a05b4a', bags: '#7a6a9b', toys: '#c25f6a' };
const seen = new Set();
out.forEach(i => {
  if (seen.has(i.l2Slug)) return;
  seen.add(i.l2Slug);
  const tint = TINT[i.l1];
  fs.writeFileSync(path.join(PH, i.l2Slug + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf9f5"/><stop offset="1" stop-color="#f1ece3"/></linearGradient></defs>
  <rect width="600" height="600" fill="url(#g)"/>
  <rect x="28" y="28" width="544" height="544" fill="none" stroke="${tint}" stroke-opacity=".22" stroke-width="2" rx="18"/>
  <g transform="translate(300 250)" fill="none" stroke="${tint}" stroke-opacity=".5" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">
    <rect x="-78" y="-72" width="156" height="128" rx="12"/><path d="M-52 -72v-22a52 22 0 0 1 104 0v22"/></g>
  <text x="300" y="466" font-family="Outfit,Segoe UI,sans-serif" font-size="27" font-weight="600" fill="${tint}" fill-opacity=".78" text-anchor="middle">${i.l2Name}</text>
  <text x="300" y="506" font-family="Outfit,Segoe UI,sans-serif" font-size="20" fill="${tint}" fill-opacity=".48" text-anchor="middle">Фото не предоставлено поставщиком</text>
</svg>`, 'utf8');
});

/* --------------------------------------------------------------- отчёт */
console.log('Исходных SKU:', P.length, '| уникальных:', out.length, '| объединено дублей:', merged.length);
console.log('\n=== L1 ===');
Object.entries(cats).sort((a, b) => b[1].count - a[1].count).forEach(([, v]) => console.log(String(v.count).padStart(4), v.name));
console.log('\n=== L2 + ПРОБА ===');
Object.entries(cats).forEach(([, v]) => {
  console.log('#', v.name);
  Object.values(v.subs).sort((a, b) => b.count - a.count).forEach(s => {
    console.log('  ', s.name, '(' + s.count + ')');
    out.filter(i => i.l2Name === s.name).slice(0, 2).forEach(i =>
      console.log('      -', i.name.slice(0, 58), '|', i.p1 + '₸/' + i.unit, '|', Math.round(i.p1 / i.perUnitCount) + '₸/ед'));
  });
});
console.log('\nБрендов:', Object.keys(brands).length, '| с фото:', out.filter(i => i.hasPhoto).length,
  '| ТН ВД реальный:', out.filter(i => !i.tnvedEstimated).length, '| с EAN:', out.filter(i => i.ean).length);
console.log('Нет в наличии:', out.filter(i => !i.inStock).length, '| низкий остаток:', out.filter(i => i.lowStock).length);
console.log('Цена за упаковку:', Math.min(...out.map(i => i.p1)), '-', Math.max(...out.map(i => i.p1)), '₸');
console.log('Цена за единицу:', Math.min(...out.map(i => Math.round(i.p1 / i.perUnitCount))), '-', Math.max(...out.map(i => Math.round(i.p1 / i.perUnitCount))), '₸');
console.log('Скидка 1->10: средняя', (out.reduce((a, i) => a + i.d10, 0) / out.length).toFixed(1) + '% | 1->50: средняя',
  (out.reduce((a, i) => a + i.d50, 0) / out.length).toFixed(1) + '% | макс', Math.max(...out.map(i => i.d50)) + '%');

// Названия приводятся к единому виду (регистр, коды, размеры, кавычки, ЧПУ-slug) —
// сырое имя остаётся в nameRaw. Подробности: normalize-names.js
require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'normalize-names.js')], { stdio: 'inherit' });
