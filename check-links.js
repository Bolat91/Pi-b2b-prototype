/* check-links.js — статическая проверка внутренних ссылок и параметров. */
const fs = require('fs');
const path = require('path');
const DIR = 'C:/Dev/Horeca/prototypes-3';

// подгружаем данные
const dataSrc = fs.readFileSync(path.join(DIR, 'data.js'), 'utf8');
eval(dataSrc.replace('window.PYRA3 =', 'globalThis.PYRA3 ='));
const D = globalThis.PYRA3;

const L1_SLUGS = new Set(Object.values(D.cats).map(c => c.slug));
const L2_SLUGS = new Set(Object.values(D.cats).flatMap(c => Object.values(c.subs).map(s => s.slug)));
const BRANDS = new Set(Object.keys(D.brands));
const ASSORT = new Set(D.assortments.map(a => a.id));
const CITY = new Set(D.cities.map(c => c.id));
const SKU = new Set(D.products.map(p => p.sku));
const EAN = new Set(D.products.map(p => p.ean).filter(Boolean));

const files = fs.readdirSync(DIR).filter(f => f.endsWith('.html') && !f.startsWith('_'));
let errors = 0, warns = 0, checks = 0;

function bad(msg) { errors++; console.log('  ✗ ' + msg); }
function warn(msg) { warns++; console.log('  ! ' + msg); }

console.log('Проверяем ' + files.length + ' страниц\n');

files.forEach(f => {
  const html = fs.readFileSync(path.join(DIR, f), 'utf8');
  const problems = [];

  // 1. ссылки на файлы
  const hrefs = [...html.matchAll(/href="([^"#][^"]*)"/g)].map(m => m[1]);
  hrefs.forEach(h => {
    if (/^(https?:|mailto:|tel:|javascript:)/.test(h)) return;
    if (/['"+]/.test(h)) return;            // динамическая сборка в JS — проверяется в рантайме
    checks++;
    const [file, query] = h.split('?');
    if (file && !/^https?:/.test(file)) {
      const target = path.join(DIR, file.split('#')[0]);
      if (!fs.existsSync(target)) problems.push('нет файла: ' + h);
    }
    if (query) {
      const p = new URLSearchParams(query);
      if (p.has('cat') && !L1_SLUGS.has(p.get('cat'))) problems.push('неизвестный cat: ' + p.get('cat'));
      if (p.has('sub') && !L2_SLUGS.has(p.get('sub'))) problems.push('неизвестный sub: ' + p.get('sub'));
      if (p.has('assort') && !ASSORT.has(p.get('assort'))) problems.push('неизвестный assort: ' + p.get('assort'));
      if (p.has('brands')) p.get('brands').split(',').filter(Boolean).forEach(b => {
        if (!BRANDS.has(b)) problems.push('неизвестный бренд: ' + b);
      });
    }
  });

  // 2. скрипты и стили
  [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).forEach(s => {
    checks++;
    if (!fs.existsSync(path.join(DIR, s.split('?')[0]))) problems.push('нет скрипта: ' + s);
  });
  [...html.matchAll(/<link[^>]+href="([^"]+\.css)"/g)].map(m => m[1]).forEach(s => {
    checks++;
    if (!fs.existsSync(path.join(DIR, s.split('?')[0]))) problems.push('нет стиля: ' + s);
  });

  // 3. изображения
  [...html.matchAll(new RegExp('<im'+'g[^>]+src="([^"]+)"', 'g'))].map(m => m[1]).forEach(s => {
    if (/^https?:/.test(s)) return;
    if (/['"+]/.test(s)) return;            // динамический src
    checks++;
    if (!fs.existsSync(path.join(DIR, s))) problems.push('нет картинки: ' + s);
  });

  // 4. id из ссылки на товар существуют
  [...html.matchAll(/id=([0-9a-f]{8})/g)].map(m => m[1]).forEach(id => {
    checks++;
    if (!D.products.some(p => p.id === id)) problems.push('нет товара с id: ' + id);
  });

  // 5. парность тегов script/style + баланс блочной разметки
  const sc = (html.match(/<script/g) || []).length, scl = (html.match(/<\/script>/g) || []).length;
  if (sc !== scl) problems.push('несбалансированные <script>');
  const st = (html.match(/<style/g) || []).length, stl = (html.match(/<\/style>/g) || []).length;
  if (st !== stl) problems.push('несбалансированные <style>');
  ['div', 'section', 'form', 'table', 'tbody', 'thead', 'tr', 'td', 'th', 'dl', 'ol', 'ul', 'label'].forEach(t => {
    const open = (html.match(new RegExp('<' + t + '(\\s|>)', 'gi')) || []).length;
    const close = (html.match(new RegExp('</' + t + '>', 'gi')) || []).length;
    if (open !== close) problems.push('несбалансированные <' + t + '>: открыто ' + open + ', закрыто ' + close);
  });

  // 5b. дубли id
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  const dupIds = ids.filter((v, i) => ids.indexOf(v) !== i);
  if (dupIds.length) problems.push('дубли id: ' + [...new Set(dupIds)].join(', '));

  // 6. наличие обязательных блоков
  if (!/id="chrome-header"/.test(html)) problems.push('нет контейнера #chrome-header');
  if (!/id="chrome-footer"/.test(html)) problems.push('нет контейнера #chrome-footer');
  if (!/src="data\.js(\?[^"]*)?"/.test(html)) problems.push('не подключён data.js');
  if (!/src="app\.js(\?[^"]*)?"/.test(html)) problems.push('не подключён app.js');

  console.log((problems.length ? '✗ ' : '✓ ') + f + (problems.length ? ' — ' + problems.length + ' проблем' : ''));
  problems.forEach(p => bad(f + ' → ' + p));
});

// 7. согласованность данных
console.log('\nДанные:');
if (D.meta.uniqueSkus !== D.products.length) bad('uniqueSkus не совпадает с числом товаров');
const dupEan = {};
D.products.forEach(p => { if (p.ean) (dupEan[p.ean] = dupEan[p.ean] || []).push(p.id); });
const dupList = Object.entries(dupEan).filter(([, v]) => v.length > 1);
if (dupList.length) bad('дубли EAN: ' + dupList.map(([k, v]) => k + '×' + v.length).join(', '));
else console.log('  ✓ дубликатов EAN-13 нет');

const dupSku = {};
D.products.forEach(p => { if (p.sku) (dupSku[p.sku] = dupSku[p.sku] || []).push(p.id); });
const dupSkuList = Object.entries(dupSku).filter(([, v]) => v.length > 1);
if (dupSkuList.length) warn('повторяющиеся артикулы: ' + dupSkuList.length + ' (наследие исходных данных)');

const noPhoto = D.products.filter(p => !p.hasPhoto).length;
console.log('  • без фото: ' + noPhoto + ' из ' + D.products.length + ' (заглушка по категории)');
console.log('  • нет EAN: ' + D.products.filter(p => !p.ean).length + ' (штрихкод честно не показывается)');
console.log('  • ТН ВД не задан: ' + D.products.filter(p => !p.tnved).length + ' (помечены как оценка)');
const noStock = D.products.filter(p => !p.inStock).length;
console.log('  • нет в наличии: ' + noStock + ' (фильтр «Нет в наличии» теперь рабочий)');

// 8. скидки сходятся с ценой
let mismatch = 0;
D.products.forEach(p => {
  if (Math.round((1 - p.p10 / p.p1) * 100) !== p.d10) mismatch++;
  if (Math.round((1 - p.p50 / p.p1) * 100) !== p.d50) mismatch++;
});
if (mismatch) bad('расхождение бейджа скидки и цены: ' + mismatch);
else console.log('  ✓ скидки во всех позициях сходятся с ценами');

console.log('\nПроверок: ' + checks + ' | ошибок: ' + errors + ' | предупреждений: ' + warns);
process.exit(errors ? 1 : 0);
