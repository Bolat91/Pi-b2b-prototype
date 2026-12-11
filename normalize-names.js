/* normalize-names.js — приводит названия товаров к единому виду для сайта и SEO.
   Модуль:  const { normalizeName, slugify } = require('./normalize-names');
   Запуск:  node normalize-names.js          — применить к data.js (сырое имя сохраняется в nameRaw)
            node normalize-names.js --dry    — только отчёт, data.js не меняется
   Отчёт:   docs/names-report.csv  (id; артикул; было; стало) — для проверки и импорта в Laravel. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

/* ---- похожие буквы латиница ⇄ кириллица ---- */
const L2C = { A:'А', B:'В', C:'С', E:'Е', H:'Н', K:'К', M:'М', O:'О', P:'Р', T:'Т', X:'Х', Y:'У', a:'а', c:'с', e:'е', o:'о', p:'р', x:'х', y:'у' };
const C2L = {}; Object.keys(L2C).forEach(k => { C2L[L2C[k]] = k; });
const isCyr = ch => /[А-Яа-яЁё]/.test(ch), isLat = ch => /[A-Za-z]/.test(ch);

function fixScripts(s) {
  s = s.replace(/[A-Za-zА-Яа-яЁё]+/g, w => {
    const cyr = [...w].filter(isCyr).length, lat = [...w].filter(isLat).length;
    if (!cyr || !lat) return w;
    const toCyr = cyr >= lat;
    const map = toCyr ? L2C : C2L;
    const minor = toCyr ? isLat : isCyr;
    const ok = [...w].every(ch => !minor(ch) || map[ch]);
    return ok ? [...w].map(ch => (minor(ch) ? map[ch] : ch)).join('') : w;
  });
  // одиночный латинский «c» вместо предлога «с»
  return s.replace(/(^|[\s,(])c(?=\s+[А-Яа-яЁё])/g, '$1с').replace(/(^|[\s,(])C(?=\s+[А-Яа-яЁё])/g, '$1С');
}

const CAPS_FIX = [
  [/\bСПОРТМ\b/g, '__SPORT__'],
  [/\bВ АССОРТИМЕНТЕ\b/g, 'в ассортименте'],
];
const SPORT_FORM = { суппорт: 'спортивный', шейкер: 'спортивный', перчатки: 'спортивные', бутылка: 'спортивная', скакалка: 'спортивная', мяч: 'массажный' };

function fromCaps(raw, sku) {
  let s = raw.replace(/^\s*\d{3,5}\s*/, '');                 // внутренний код в начале
  const parts = s.split(/\s+/);
  if (raw.length >= 44 && parts.length > 2) {                // обрезано источником на ~46 знаках
    if (!/\d/.test(parts[parts.length - 1])) parts.pop();
  }
  s = parts.join(' ').toLowerCase();
  s = s.replace(/\s\d{4}\b/g, '');                           // модельный код внутри
  const first = s.split(' ')[0].replace(/-.*/, '');
  s = s.replace(/(?<![А-Яа-яЁё])спортм(?![А-Яа-яЁё])/g, SPORT_FORM[first] || 'спортивный');
  s = s.replace(/фитнес-резинка спортивный/, 'фитнес-резинка');
  s = s.replace(/(\d+)уровней/, '$1 уровней');
  s = s.replace(/(?<![a-z])d(\d+)cm(?![a-z])/g, 'd $1 см').replace(/(?<![a-z])d(\d+)(?![\d a-z]*\s?см)/g, 'd $1 см');
  s = s.replace(/\s+в\s+ас\S*$/i, '').replace(/\s+\d{1,4}$/, '');
  s = s.replace(/(\s+(в|с|и|для|на|по))+$/i, '').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function normalizeName(raw, ctx) {
  ctx = ctx || {};
  let s = String(raw || '').normalize('NFC').replace(/[   ]/g, ' ').trim();
  if (/^[^а-яa-z]*[А-ЯЁ]{2,}/.test(s) && s === s.toUpperCase() && /[А-Я]/.test(s)) s = fromCaps(s, ctx.sku);
  s = fixScripts(s);

  // расшифровки и единый вид упаковки
  s = s.replace(/(?<![А-Яа-яЁё])шт\.?\s*\/\s*упак\.?/gi, 'шт/уп').replace(/(?<![А-Яа-яЁё])шт\.?\s*\/\s*кор\.?/gi, 'шт/кор').replace(/(?<![А-Яа-яЁё])шт\.(?=[\s,]|$)/gi, 'шт');
  s = s.replace(/^Упак\.\s+/i, 'Упаковка ');
  s = s.replace(/(?<![А-Яа-яЁё])(в|цвет в) асс\.(?=[\s,)]|$)/gi, (m, p) => p + ' ассортименте');

  // размеры: 70*100, 3х3м, 25х35 → 70×100 …
  for (let i = 0; i < 3; i++) s = s.replace(/(\d)\s*[*xхXХ×]\s*(\d)/g, '$1×$2');
  s = s.replace(/(?<![A-Za-z])d[-\s]?(\d)/g, 'd $1');
  // пробел между числом и единицей: 500мл → 500 мл
  s = s.replace(/(\d)(мкм|гсм|мм|см|мл|кг|шт|л|г|м)(?![A-Za-zА-Яа-яЁё])/g, '$1 $2');
  s = s.replace(/(\d)\s+(?=шт\/уп)/g, '$1 ');
  // внутренние коды: в конце названия 4–5 цифр (или равные артикулу), либо «…8031 2385»
  s = s.replace(/\s+(\d{4,5})\s*$/g, (m, c) => (ctx.keepCodes ? m : ''));
  if (ctx.sku) { const esc = String(ctx.sku).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); s = s.replace(new RegExp('\\s+' + esc + '\\s*$'), ''); }
  s = s.replace(/\s+(\d{3})\s*$/g, (m, c) => (ctx.sku && String(ctx.sku).includes(c) ? '' : m));

  s = s.replace(/\s+\d{3,4}-\d{3,5}\s*$/, '');
  s = s.replace(/(мл|мм|см|кг|г|л)\.(?=[\s,)]|$)/g, '$1').replace(/,(?=[А-Яа-яЁёA-Za-z])/g, ', ');
  // типографика
  s = s.replace(/"([^"]+)"/g, '«$1»').replace(/\s+([,.;:)])/g, '$1').replace(/\(\s+/g, '(');
  s = s.replace(/\s{2,}/g, ' ').replace(/,\s*,/g, ',').replace(/[\s,;:.\-–]+$/g, '').replace(/^[\s,;:.\-–]+/g, '').trim();
  s = s.replace(/--+/g, '-');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ---- транслитерация для ЧПУ ---- */
const TR = { а:'a', б:'b', в:'v', г:'g', д:'d', е:'e', ё:'e', ж:'zh', з:'z', и:'i', й:'y', к:'k', л:'l', м:'m', н:'n', о:'o', п:'p', р:'r', с:'s', т:'t', у:'u', ф:'f', х:'kh', ц:'ts', ч:'ch', ш:'sh', щ:'sch', ъ:'', ы:'y', ь:'', э:'e', ю:'yu', я:'ya' };
function slugify(s, max) {
  const t = String(s).toLowerCase().replace(/×/g, 'x').replace(/[а-яё]/g, ch => TR[ch]).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return (max && t.length > max ? t.slice(0, max).replace(/-[^-]*$/, '') : t) || 'item';
}

module.exports = { normalizeName, slugify, fixScripts };

/* ---- CLI ---- */
if (require.main === module) {
  const dry = process.argv.includes('--dry');
  const file = path.join(__dirname, 'data.js');
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
  const D = ctx.window.PYRA3, P = D.products;

  const rows = [['id', 'sku', 'было', 'стало', 'изменено', 'slug']];
  const seen = {};
  P.forEach(p => {
    const raw = p.nameRaw || p.name;
    p._n = normalizeName(raw, { sku: p.sku });
    seen[p._n.toLowerCase()] = (seen[p._n.toLowerCase()] || 0) + 1;
  });
  let changed = 0, deduped = 0, descDropped = 0;
  P.forEach(p => {
    const raw = p.nameRaw || p.name;
    let n = p._n; delete p._n;
    if (seen[n.toLowerCase()] > 1) { n = n + ', арт. ' + p.sku; deduped++; }
    if (n !== raw) changed++;
    p.nameRaw = raw; p.name = n;
    // «Описание» из источника часто мусор (цена «900 тг», штрихкод, вес, таблица чисел) — оставляем только связный текст
    if (p.specs && p.specs['Описание'] != null) {
      // иероглифы в скобках и строки с названием китайского производителя — не публикуем (коммерческая информация поставщика)
      p.specs['Описание'] = String(p.specs['Описание'])
        .replace(/\s*[（(][^)）]*[\u3400-\u9fff][^)）]*[)）]/g, '')
        .split(/\n/).filter(l => !/(Co\.?\s*,?\s*Ltd|Адрес|фабрик|Hosiery|Trading|Factory|Manufactur|Textile|Garment|Knitting|Import|Export|City)/i.test(l) && !/[\u3400-\u9fff]/.test(l)).join('\n')
        .replace(/[ \t]+\n/g, '\n').trim();
    }
    const d = p.specs && p.specs['Описание'];
    if (d != null) {
      const words = (String(d).match(/[А-Яа-яЁёA-Za-z]{3,}/g) || []).length;
      const digits = (String(d).match(/\d/g) || []).length;
      if (!(String(d).length >= 25 && words >= 4 && digits < String(d).length * 0.3)) { delete p.specs['Описание']; descDropped++; }
    }
    // откуда фото: cdn.yans.kz (чужой CDN), своя база или заглушка
    p.imgSource = (p.imgs || []).some(u => /cdn\.yans\.kz/.test(u)) ? 'yans' : ((p.imgs || []).some(u => /supabase|assets\/products/.test(u)) ? 'own' : 'none');
    p.slug = slugify(n, 70) + '-' + slugify(String(p.sku), 20);
    (p.variants || []).forEach(v => { v.nameRaw = v.nameRaw || v.name; v.name = normalizeName(v.nameRaw); });
    rows.push([p.id, p.sku, raw, n, n !== raw ? 'да' : '', p.slug]);
  });
  const slugs = {}; P.forEach(p => { slugs[p.slug] = (slugs[p.slug] || 0) + 1; });
  const badSlugs = Object.values(slugs).filter(v => v > 1).length;
  console.log('товаров:', P.length, '| изменено:', changed, '| дубли с припиской арт.:', deduped, '| конфликтов slug:', badSlugs, '| мусорных описаний убрано:', descDropped);
  const cnt = {}; P.forEach(p => { cnt[p.imgSource] = (cnt[p.imgSource] || 0) + 1; }); console.log('источник фото:', cnt);
  if (!dry) {
    fs.writeFileSync(file, '/* Сгенерировано build-data.js; названия приведены normalize-names.js — не редактировать руками. */\nwindow.PYRA3 = ' + JSON.stringify(D, null, 1) + ';\n');
    const csv = rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\n');
    fs.mkdirSync(path.join(__dirname, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(__dirname, 'docs', 'names-report.csv'), '﻿' + csv + '\n');
    console.log('data.js обновлён, отчёт: docs/names-report.csv');
  } else {
    rows.slice(1).filter(r => r[4]).filter((_, i) => i % 8 === 0).slice(0, 60).forEach(r => console.log(r[2], '\n   →', r[3]));
  }
}
