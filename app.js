/* app.js — Пирамида B2B v3. Общее ядро: шапка, корзина, сравнение, избранное,
   город, ассортимент, фильтры, прайс-матрица, EAN-13 SVG. */
(function () {
  'use strict';

  const D = window.PYRA3;
  D.cities = D.cities.filter(c => c.id === 'almaty');   // склад один — Алматы
  const P = D.products;

  /* Фасовка: «100 шт/уп» в названии — значит цена за упаковку из 100 штук.
     Приводим данные к одной модели: unit = «уп», perUnitCount = штук в упаковке. */
  P.forEach(it => {
    const m = /(\d+)\s*(шт|пар)\s*\/\s*уп/i.exec(it.name || '');
    const sp = parseInt((it.specs && it.specs['Количество в упаковке']) || '', 10);
    if (m && +m[1] > 1) { it.perUnitCount = +m[1]; it.perUnitLabel = m[2].toLowerCase(); it.unit = 'уп'; }
    else if (sp > 1 && it.perUnitCount <= 1) { it.perUnitCount = sp; it.perUnitLabel = 'шт'; it.unit = 'уп'; }   // фасовка из характеристик поставщика
  });
  // цена за штуку: до 10 ₸ показываем с десятыми (1,5 ₸), иначе целым
  const unitPrice = (price, item) => { const v = price / (item.perUnitCount || 1); return v < 10 ? Math.round(v * 10) / 10 : Math.round(v); };
  const unitLine = (price, item) => item.perUnitCount > 1 ? item.perUnitCount + ' ' + item.perUnitLabel + ' · ' + unitStr(price, item) + ' ₸/' + item.perUnitLabel : unitStr(price, item) + ' ₸ за ' + item.perUnitLabel;
  const unitStr = (price, item) => String(unitPrice(price, item)).replace('.', ',');

  /* ---------------------------------------------- ступени цены: 10 / 20 / 50+ */
  // Опт только от 10 упаковок. data.js хранит старые ступени 1/10/50; здесь они
  // приводятся к модели 10 / 20 / 50+: p10 — базовая цена, p20 — ДЕМО-интерполяция
  // между p10 и p50 (в Laravel заменяется реальной ценой из price_tiers),
  // d20 / d50 — скидка относительно базовой цены «от 10 уп».
  const MIN_PACKS = 10;
  const WA_PHONE = '77000000000';   // TODO: реальный номер WhatsApp Business
  const WA_LINK = 'https://wa.me/' + WA_PHONE + '?text=' + encodeURIComponent('Здравствуйте! Вопрос по оптовому заказу на сайте Пирамида B2B.');
  P.forEach(it => {
    if (it.p20 != null) return;
    const base = it.p10, top = it.p50;
    let mid = Math.round((base + top) / 2 / 10) * 10;
    mid = Math.min(base, Math.max(top, mid));
    it.p20 = mid;
    it.d20 = Math.round((1 - mid / base) * 100);
    it.d50 = Math.round((1 - top / base) * 100);
    delete it.p1; delete it.d10;   // старые ступени «от 1 уп» больше не используются
  });

  /* ----------------------------------------------------------- состояние */
  const KEY = 'pyra3.';
  const store = {
    get(k, dflt) { try { const v = localStorage.getItem(KEY + k); return v == null ? dflt : JSON.parse(v); } catch (e) { return dflt; } },
    set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { } }
  };

  const state = {
    city: 'almaty',               // склад один — Алматы
    assortment: 'opt',           // переключатель ассортимента убран: продаём только опт
    dcity: store.get('dcity', 'almaty'),  // город доставки (покупателя)
    cart: store.get('cart', []),        // [{id, qty}]
    compare: store.get('compare', []),  // [id]
    wish: store.get('wish', []),        // [id]
    filters: null
  };
  const save = () => { store.set('city', state.city); store.set('assortment', state.assortment); store.set('cart', state.cart); store.set('compare', state.compare); store.set('wish', state.wish); };

  /* ------------------------------------------------------------- утилиты */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ') + ' ₸';
  const byId = id => P.find(x => x.id === id);
  const cityName = id => (D.cities.find(c => c.id === id) || {}).name || 'Алматы';
  const currentCity = () => state.city;

  function toast(msg, kind) {
    let box = $('#pyra-toasts');
    if (!box) { box = document.createElement('div'); box.id = 'pyra-toasts'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'pt' + (kind ? ' pt-' + kind : '');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateY(6px)'; }, 2200);
    setTimeout(() => t.remove(), 2600);
  }

  /* --------------------------------------------------------- цены и скидки */
  // Порог выбирается по числу УПАКОВОК: от 10 / от 20 / от 50.
  function tier(item, packs) {
    if (packs >= 50) return item.p50;
    if (packs >= 20) return item.p20;
    return item.p10;
  }
  function tierLabel(item, packs) {
    if (packs >= 50) return 'от 50 уп';
    if (packs >= 20) return 'от 20 уп';
    return 'от 10 уп';
  }
  const perPiece = (item, packs) => tier(item, packs || MIN_PACKS) / item.perUnitCount;
  // скидка от базовой цены («от 10 уп») — всегда совпадает с ценой
  function discountOf(item, packs) {
    if (packs >= 50) return Math.round((1 - item.p50 / item.p10) * 100);
    if (packs >= 20) return Math.round((1 - item.p20 / item.p10) * 100);
    return 0;
  }
  const packQty = (item, packs) => packs * item.perUnitCount;

  /* ---------------------------------------------------------- наличие */
  function stockOf(item) { return item.stock[state.city] || 0; }
  // Клиенту показываем статус, а не точное число: «в наличии / мало / под заказ».
  function stockLabel(item) {
    const q = stockOf(item);
    if (q <= 0) return { text: 'Под заказ', cls: 'out' };
    if (q <= 15) return { text: 'Мало', cls: 'low' };
    return { text: 'В наличии', cls: 'ok' };
  }
  function stockAcross(item) {
    return Object.entries(item.stock).filter(([, v]) => v > 0).map(([k, v]) => ({ city: k, name: cityName(k), qty: v }));
  }

  /* --------------------------------------------------- EAN-13 как SVG */
  const EAN_L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
  const EAN_G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
  const EAN_R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
  const EAN_PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];

  function ean13Bits(code) {
    const c = String(code).replace(/\D/g, '');
    if (c.length !== 13) return null;
    let bits = '101';
    const p = EAN_PARITY[+c[0]];
    for (let i = 1; i <= 6; i++) bits += (p[i - 1] === 'L' ? EAN_L : EAN_G)[+c[i]];
    bits += '01010';
    for (let i = 7; i <= 12; i++) bits += EAN_R[+c[i]];
    bits += '101';
    return bits;
  }

  function ean13Svg(code, opts) {
    const c = String(code).replace(/\D/g, '');
    const bits = ean13Bits(c);
    if (!bits) return null;
    const o = opts || {};
    const w = o.width || 240, h = o.height || 86;
    const quiet = 11, modW = bits.length + quiet * 2; // 117 модулей
    const top = 5, barH = 36, guardH = 41, vh = 54;
    let rects = '';
    for (let i = 0; i < bits.length;) {
      if (bits[i] === '1') {
        const start = i;
        while (i < bits.length && bits[i] === '1') i++;
        const isGuard = (start < 3) || (start >= 45 && start <= 49) || (start >= 92);
        const bh = isGuard ? guardH : barH;
        rects += '<rect x="' + (quiet + start) + '" y="' + top + '" width="' + (i - start) + '" height="' + bh + '"/>';
      } else {
        i++;
      }
    }
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + modW + ' ' + vh + '" width="' + w + '" height="' + h + '" shape-rendering="crispEdges" role="img" aria-label="EAN-13 ' + c + '">' +
      '<rect width="' + modW + '" height="' + vh + '" fill="#fff"/>' +
      '<g fill="#000">' + rects + '</g>' +
      '<g fill="#000" font-family="monospace" font-size="8.5" font-weight="700">' +
        '<text x="' + (quiet - 2) + '" y="' + (top + guardH + 6) + '" text-anchor="end">' + c[0] + '</text>' +
        '<text x="' + (quiet + 24) + '" y="' + (top + guardH + 6) + '" text-anchor="middle" letter-spacing="1.2">' + c.slice(1, 7) + '</text>' +
        '<text x="' + (quiet + 71) + '" y="' + (top + guardH + 6) + '" text-anchor="middle" letter-spacing="1.2">' + c.slice(7, 13) + '</text>' +
      '</g>' +
      '</svg>';
    return svg;
  }

  function downloadEanLabel(item) {
    const svg = ean13Svg(item.ean, { width: 420, height: 150, barH: 82 });
    if (!svg) { toast('Штрихкод не предоставлен поставщиком', 'err'); return; }
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'EAN-' + item.ean + '-' + (item.sku || item.id) + '.svg';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Этикетка EAN-13 сохранена');
  }

  function exportCsv(rows, name) {
    const csv = rows.map(r => r.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name || 'price-list.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Файл выгружен: ' + (name || 'price-list.csv'));
  }

  /* ---------------------------------------------------------- корзина */
  const MIN_ORDER = 100000;   // минимальная сумма заказа, ₸

  function cartRows() {
    return state.cart.map(c => ({ item: byId(c.id), qty: c.qty })).filter(r => r.item);
  }
  function cartTotals() {
    const rows = cartRows();
    const sum = rows.reduce((a, r) => a + tier(r.item, r.qty) * r.qty, 0);
    const units = rows.reduce((a, r) => a + r.qty * r.item.perUnitCount, 0);
    const saved = rows.reduce((a, r) => a + (r.item.p10 - tier(r.item, r.qty)) * r.qty, 0);
    return { rows, sum, units, saved, count: rows.reduce((a, r) => a + r.qty, 0), minOrder: MIN_ORDER };
  }
  function addToCart(id, packs) {
    const item = byId(id); if (!item) return;
    const q = Math.max(MIN_PACKS, packs || MIN_PACKS);
    const line = state.cart.find(c => c.id === id);
    if (line) line.qty += q; else state.cart.push({ id, qty: q });
    save(); renderBadges();
    toast(item.name.slice(0, 46) + ' — ' + q + ' уп в заказ');
  }
  // шаг кнопок «−/+» — 5 упаковок, выравнивание на кратное 5 (10 → 15 → 20; 17 → 20 / 15), но не ниже минимума
  const STEP_PACKS = 5;
  function stepPacks(cur, dir) {
    cur = Math.max(MIN_PACKS, parseInt(cur, 10) || MIN_PACKS);
    return dir > 0 ? (Math.floor(cur / STEP_PACKS) + 1) * STEP_PACKS
                   : Math.max(MIN_PACKS, (Math.ceil(cur / STEP_PACKS) - 1) * STEP_PACKS);
  }
  function setCartQty(id, qty) {
    const line = state.cart.find(c => c.id === id); if (!line) return;
    line.qty = qty <= 0 ? 0 : Math.max(MIN_PACKS, qty);   // ниже 10 упаковок нельзя — только удалить
    state.cart = state.cart.filter(c => c.qty > 0);
    save(); renderBadges();
  }
  function inCart(id) { const l = state.cart.find(c => c.id === id); return l ? l.qty : 0; }

  function toggleCompare(id) {
    const i = state.compare.indexOf(id);
    if (i >= 0) { state.compare.splice(i, 1); toast('Убрано из сравнения'); }
    else {
      if (state.compare.length >= 4) { toast('Сравнивать можно до 4 позиций', 'err'); return; }
      state.compare.push(id); toast('Добавлено к сравнению');
    }
    save(); renderBadges();
  }
  function toggleWish(id) {
    const i = state.wish.indexOf(id);
    if (i >= 0) { state.wish.splice(i, 1); toast('Убрано из избранного'); }
    else { state.wish.push(id); toast('Добавлено в избранное'); }
    save(); renderBadges();
  }
  const inCompare = id => state.compare.includes(id);
  const inWish = id => state.wish.includes(id);

  /* --------------------------------------------------------- ассортименты */
  function assortmentIds() {
    const a = D.assortments.find(x => x.id === state.assortment);
    return a ? a.ids : P.map(p => p.id);
  }
  const assortment = () => D.assortments.find(x => x.id === state.assortment);

  /* ----------------------------------------------------------- рендеры */
  function renderBadges() {
    const c = $('#cart-count'); if (c) c.textContent = state.cart.reduce((a, x) => a + x.qty, 0);
    const cm = $('#compare-count'); if (cm) cm.textContent = state.compare.length;
    const w = $('#wish-count'); if (w) w.textContent = state.wish.length;
    const ct = $('#cart-total'); if (ct) ct.textContent = money(cartTotals().sum);
    $$('[data-cart-total]').forEach(el => el.textContent = money(cartTotals().sum));
    const mc = $('#mb-cart'); if (mc) mc.textContent = state.cart.reduce((a, x) => a + x.qty, 0);
    const mw = $('#mb-wish'); if (mw) mw.textContent = state.wish.length;
  }

  function productCard(item, opts) {
    const o = opts || {};
    const st = stockLabel(item);
    const inCmp = inCompare(item.id), inW = inWish(item.id);
    const dMax = discountOf(item, 50);
    const img = item.hasPhoto
      ? '<img src="' + item.imgs[0] + '" alt="' + esc(item.name) + '" loading="lazy" width="600" height="600">'
      : '<img src="' + item.imgs[0] + '" alt="" loading="lazy" width="600" height="600" class="img-ph">';
    const img2 = item.imgs[1] && !item.imgs[1].startsWith('assets/placeholder/') ? item.imgs[1] : '';
    return '<article class="card' + (o.cls ? ' ' + o.cls : '') + '" data-id="' + item.id + '">' +
      '<div class="card-media">' +
        (st.cls === 'out' ? '<span class="pill pill-out">Под заказ</span>' : st.cls === 'low' ? '<span class="pill pill-low">Мало</span>' : '') +
        (dMax ? '<span class="pill pill-disc">до −' + dMax + '% от 50 уп</span>' : '') +
        (item.l1 === 'newyear' ? '<span class="pill pill-ny">НГ</span>' : '') +
        '<a href="product.html?id=' + item.id + '" class="block">' + img + '</a>' +
        (img2 ? '<img src="' + img2 + '" alt="" loading="lazy" class="card-alt">' : '') +
      '</div>' +
      '<div class="card-body">' +
        '<a class="card-cat" href="catalog.html?cat=' + item.l1Slug + '">' + esc(item.l1Name) + ' · ' + esc(item.l2Name) + '</a>' +
        '<a class="card-title" href="product.html?id=' + item.id + '">' + esc(item.name) + '</a>' +
        '<div class="card-meta"><span class="mono">' + esc(item.sku) + '</span>' + (item.ean ? '<span class="mono dim">EAN ' + item.ean + '</span>' : '<span class="mono dim warn">EAN нет</span>') + '</div>' +
        '<div class="card-price"><b>' + money(item.p10) + '</b><span>' + esc(item.unit) + '</span>' +
          '<em>' + unitStr(item.p10, item) + ' ₸/ед</em></div>' +
        '<div class="card-steps">' +
          '<span class="step"><b>' + money(item.p10) + '</b><i>от 10 уп</i></span>' +
          '<span class="step"><b>' + money(item.p20) + '</b><i>от 20 уп</i></span>' +
          '<span class="step"><b>' + money(item.p50) + '</b><i>от 50 уп</i></span>' +
        '</div>' +
        '<div class="card-actions">' +
          '<button class="btn btn-primary btn-sm" data-add="' + item.id + '">' + (st.cls === 'out' ? 'Заказать' : 'В заказ') + '</button>' +
          '<button class="icon-btn' + (inCmp ? ' is-on' : '') + '" data-cmp="' + item.id + '" title="Сравнить">' + ICON.compare + '</button>' +
          '<button class="icon-btn' + (inW ? ' is-on' : '') + '" data-wish="' + item.id + '" title="В избранное">' + ICON.heart + '</button>' +
        '</div>' +
      '</div></article>';
  }

  /* ---------------------------------------- карточка в стиле маркетплейса */
  // Пороги — рабочие кнопки: выбирают количество упаковок и пересчитывают цену.
  const TIERS = [
    { n: 10, label: 'от 10 уп' },
    { n: 20, label: 'от 20 уп' },
    { n: 50, label: 'от 50 уп' }
  ];

  /* Русские числительные: 1 позиция / 2 позиции / 5 позиций */
  function plural(n, forms){
    const a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
  }

  function mkCard(item, opts) {
    const o = opts || {};
    const st = stockLabel(item);
    const inCmp = inCompare(item.id), inW = inWish(item.id);
    const d50 = discountOf(item, 50);
    const stock = stockOf(item);
    const img = item.hasPhoto
      ? '<img src="' + item.imgs[0] + '" alt="' + esc(item.name) + '" loading="lazy" class="mk-img">'
      : '<img src="' + item.imgs[0] + '" alt="" loading="lazy" class="mk-img mk-img-ph">';

    const badges =
      (st.cls === 'out' ? '<span class="mk-badge is-out">Под заказ</span>' : '') +
      (st.cls === 'low' ? '<span class="mk-badge is-low">Мало</span>' : '') +
      (d50 ? '<span class="mk-badge is-disc">до −' + d50 + '% от 50 уп</span>' : '') +
      (item.l1 === 'newyear' ? '<span class="mk-badge is-ny">Наурыз 2027</span>' : '') +
      '';

    const specs = [
      '<span class="mk-spec">' + esc(item.brand) + '</span>',
            '<span class="mk-spec">' + (item.perUnitCount > 1 ? 'В упаковке ' + item.perUnitCount + ' ' + esc(item.perUnitLabel) : 'Продаётся поштучно') + '</span>',
      (item.tnved && !item.tnvedEstimated ? '<span class="mk-spec">ТН ВЭД: ' + esc(item.tnved) + '</span>' : '')
    ].join('');

    const tierBtns = TIERS.map(function(t, i){
      const price = tier(item, t.n);
      const disc = discountOf(item, t.n);
      return '<button type="button" class="mk-tier' + (i === 0 ? ' is-active' : '') + '" data-tier="' + t.n + '" data-id="' + item.id + '"' +
        ' title="Цена при заказе от ' + t.n + ' упаковок">' +
        '<i>' + esc(t.label) + '</i><b>' + money(price) + '</b>' +
        (disc ? '<em>−' + disc + '%</em>' : '') + '</button>';
    }).join('');

    return '<article class="mkcard' + (o.cls ? ' ' + o.cls : '') + '" data-id="' + item.id + '">' +
      '<div class="mk-media">' +
        '<div class="mk-badges">' + badges + '</div>' +
        '<div class="mk-icons">' +
          '<button class="mk-ic' + (inW ? ' is-on' : '') + '" data-wish="' + item.id + '" title="В избранное">' + ICON.heart + '</button>' +
          '<button class="mk-ic' + (inCmp ? ' is-on' : '') + '" data-cmp="' + item.id + '" title="Сравнить">' + ICON.compare + '</button>' +
        '</div>' +
        '<a href="product.html?id=' + item.id + '" class="mk-imglink">' + img + '</a>' +
      '</div>' +
      '<div class="mk-body">' +
        '<a class="mk-cat" href="catalog.html?cat=' + item.l1Slug + '">' + esc(item.l1Name) + ' · ' + esc(item.l2Name) + '</a>' +
        '<a class="mk-name" href="product.html?id=' + item.id + '">' + esc(item.name) + '</a>' +
        '<div class="mk-code mono">Код товара: ' + esc(item.sku) + '</div>' +
        '<div class="mk-stock"><span class="dot ' + st.cls + '"></span>' + st.text + '</div>' +
        '<div class="mk-specs">' + specs + '</div>' +
        '<div class="mk-tiers-h"><span class="mk-opt">Опт</span><span class="mk-tiers-t">цена за упаковку</span>' +
          '<span class="mk-tip"><button type="button" class="mk-info" aria-label="Как считается оптовая цена">i</button>' +
          '<span class="mk-tip-box" role="tooltip"><b>Цена зависит от количества</b>' +
          TIERS.map(function(t){ return '<span>' + esc(t.label) + '<i>' + money(tier(item, t.n)) + '</i></span>'; }).join('') +
          '<em>Минимальный заказ ' + money(MIN_ORDER) + '</em></span></span></div>' +
        '<div class="mk-tiers">' + tierBtns + '</div>' +
        '<div class="mk-buy">' +
          '<div class="mk-price"><b data-price>' + money(item.p10) + '</b>' +
            '<span data-price-unit>' + unitLine(item.p10, item) + '</span></div>' +
          '<div class="mk-qty">' +
            '<button type="button" data-step="-1" data-id="' + item.id + '" aria-label="Меньше">−</button>' +
            '<input type="number" min="' + MIN_PACKS + '" step="5" value="' + MIN_PACKS + '" data-qty="' + item.id + '" aria-label="Количество упаковок">' +
            '<button type="button" data-step="1" data-id="' + item.id + '" aria-label="Больше">+</button>' +
          '</div>' +
          '<button class="btn btn-primary btn-sm mk-add" data-add="' + item.id + '">' + (st.cls === 'out' ? 'Заказать' : 'В заказ') + '</button>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  // Пересчитывает цену карточки под выбранное количество упаковок.
  function updateCardPrice(card) {
    const item = byId(card.dataset.id);
    if (!item) return;
    const input = card.querySelector('[data-qty]');
    const packs = input ? Math.max(MIN_PACKS, parseInt(input.value, 10) || MIN_PACKS) : MIN_PACKS;
    const price = tier(item, packs);
    const p = card.querySelector('[data-price]');
    if (p) p.textContent = money(price);
    const old = card.querySelector('[data-price-old]');
    if (old) old.textContent = price < item.p10 ? money(item.p10) : '';
    const u = card.querySelector('[data-price-unit]');
    if (u) u.textContent = unitLine(price, item);
    const disc = discountOf(item, packs);
    const applied = TIERS.reduce(function(m, t){ return t.n <= packs ? t.n : m; }, TIERS[0].n);   // действующая ступень: наибольшая, не выше количества
    card.querySelectorAll('.mk-tier').forEach(function(b){
      const on = +b.dataset.tier === applied;
      b.classList.toggle('is-active', on);
      b.classList.toggle('is-active-tier', on && packs >= 10);
    });
    card.dataset.qtyTier = String(packs);
    return { price: price, packs: packs, disc: disc };
  }

  const ICON = {
    compare: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h7"/><path d="M14 6h7"/><rect x="3" y="3" width="4" height="6" rx="1"/><rect x="17" y="3" width="4" height="6" rx="1"/><rect x="3" y="15" width="4" height="6" rx="1"/><rect x="17" y="15" width="4" height="6" rx="1"/></svg>',
    heart: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 14c1.5-1.5 3-3.4 3-5.5A5.5 5.5 0 0 0 12 5.5 5.5 5.5 0 0 0 2 8.5c0 2.1 1.5 4 3 5.5l7 7Z"/></svg>',
    cart: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.4 12.4a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.6L22 7H6"/></svg>',
    pin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
    chevron: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>',
    grid: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
    list: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
    table: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></svg>',
    download: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/></svg>',
    search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>',
    menu: '<svg width="20" height="16" viewBox="0 0 20 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M13.75 1.75H.75a.75.75 0 0 0 0 1.5h13a.75.75 0 0 0 0-1.5ZM19.5 7h-18.75a.75.75 0 0 0 0 1.5H19.5a.75.75 0 0 0 0-1.5ZM10.5 13H.75a.75.75 0 0 0 0 1.5h9.75a.75.75 0 0 0 0-1.5Z"/></svg>',
    filter: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h7"/><path d="M14 6h7"/><path d="M3 12h3"/><path d="M10 12h11"/><path d="M3 18h9"/><path d="M16 18h5"/></svg>',
    home: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-8h6v8"/></svg>',
    phone: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M15.5 21A13.5 13.5 0 0 1 3 8.5 2.5 2.5 0 0 1 5.5 6h2L9 9.5 7 11a11 11 0 0 0 6 6l1.5-2 3.5 1.5v2A2.5 2.5 0 0 1 15.5 21Z"/></svg>',
    user: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    price: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4h16v16H4z"/><path d="M8 9h8M8 13h5"/></svg>',
    close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>'
  };

  /* ------------------------------------------------------- шапка и подвал */

  /* ------------------------------------------------------------------ SEO
     INDEXABLE = false: пока это демо с тестовыми ценами, страницы закрыты от индексации.
     На боевом домене поставить true (и пересобрать sitemap: node build-seo.js https://домен). */
  const SEO = { indexable: false, siteName: 'Пирамида B2B' };
  const abs = u => { try { return new URL(u, location.href).href; } catch (e) { return u; } };
  function metaTag(attr, key, val) {
    let el = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
    el.setAttribute('content', val);
  }
  function linkTag(rel, href) {
    let el = document.head.querySelector('link[rel="' + rel + '"]');
    if (!el) { el = document.createElement('link'); el.rel = rel; document.head.appendChild(el); }
    el.href = href;
  }
  function addJsonLd(obj, id) {
    let el = id && document.head.querySelector('script[data-ld="' + id + '"]');
    if (!el) { el = document.createElement('script'); el.type = 'application/ld+json'; if (id) el.dataset.ld = id; document.head.appendChild(el); }
    el.textContent = JSON.stringify(obj);
  }
  /* seoSet({title, description, image, query}) — для динамических страниц (товар, категория, статья) */
  function seoSet(o) {
    o = o || {};
    if (o.title) { document.title = o.title; metaTag('property', 'og:title', o.title); metaTag('name', 'twitter:title', o.title); }
    if (o.description) { metaTag('name', 'description', o.description); metaTag('property', 'og:description', o.description); metaTag('name', 'twitter:description', o.description); }
    const url = new URL(location.href); url.hash = '';
    const keep = o.query || [];
    [...url.searchParams.keys()].forEach(k => { if (keep.indexOf(k) < 0) url.searchParams.delete(k); });
    const canon = document.documentElement.dataset.canonical ? abs(document.documentElement.dataset.canonical) : url.href;
    linkTag('canonical', canon); metaTag('property', 'og:url', canon);
    const img = abs(o.image || 'assets/banner-main.jpg');
    metaTag('property', 'og:image', img); metaTag('name', 'twitter:image', img);
  }
  function seoInit() {
    const root = document.documentElement;
    const noindex = !SEO.indexable || root.hasAttribute('data-noindex');
    metaTag('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');
    metaTag('property', 'og:site_name', SEO.siteName);
    metaTag('property', 'og:locale', 'ru_RU');
    metaTag('property', 'og:type', 'website');
    metaTag('name', 'twitter:card', 'summary_large_image');
    metaTag('name', 'theme-color', '#15171C');
    const t = document.title, d = (document.head.querySelector('meta[name="description"]') || {}).content || '';
    seoSet({ title: t, description: d, query: ['cat', 'id', 'slug'] });
    addJsonLd({
      '@context': 'https://schema.org', '@type': 'Organization',
      name: 'ТОО «Пирамида Трейдинг»', alternateName: SEO.siteName, url: abs('index.html'), logo: abs('assets/logo-piramida.svg'),
      telephone: '+7 800 555-07-07', email: 'b2b@piramida.kz',
      address: { '@type': 'PostalAddress', streetAddress: 'ул. Канахина 5', addressLocality: 'Алматы', addressCountry: 'KZ' }
    }, 'org');
    addJsonLd({
      '@context': 'https://schema.org', '@type': 'WebSite', name: SEO.siteName, url: abs('index.html'), inLanguage: 'ru-KZ',
      potentialAction: { '@type': 'SearchAction', target: abs('catalog.html') + '?q={search_term_string}', 'query-input': 'required name=search_term_string' }
    }, 'site');
    const bc = document.querySelector('.breadcrumb');
    if (bc) {
      const parts = [...bc.children].filter(n => n.tagName === 'A' || n.tagName === 'SPAN' && n.textContent.trim() !== '/');
      addJsonLd({
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: parts.map((n, i) => { const it = { '@type': 'ListItem', position: i + 1, name: n.textContent.trim() }; if (n.tagName === 'A') it.item = abs(n.getAttribute('href')); return it; })
      }, 'bc');
    }
  }

  function chrome(opts) {
    const o = opts || {};
    seoInit();
    const cats = Object.values(D.cats).sort((a, b) => b.count - a.count);
    const activeCat = new URLSearchParams(location.search).get('cat') || '';
    const total = cartTotals();

    const header =
      /* служебная строка */
      '<div class="utilbar">' +
        '<div class="wrap utilbar-in">' +
          '<nav class="util-links">' +
            '<a href="about.html">О компании</a>' +
            '<a href="suppliers.html#delivery">Доставка и оплата</a>' +
            '<a href="suppliers.html#partners">Стать партнёром</a>' +
            '<a href="home-classic.html">Главная · классика</a>' +
            '<a href="samples.html">Образцы</a>' +
            '<a href="contacts.html">Контакты</a>' +
            '<a href="blog.html">Блог</a>' +
          '</nav>' +
          '<div class="util-right">' +
            '<button type="button" class="tb-city" id="tb-city" aria-haspopup="dialog" title="Город доставки"><span>Доставка:</span> <b>' + esc(deliveryEta().name) + '</b></button>' +
            '<a href="tel:+78005550707" class="util-phone">8 800 555-07-07</a>' +
            '<span class="tb-lang"><b>RU</b><span>ҚАЗ</span></span>' +
          '</div>' +
        '</div>' +
      '</div>' +

      /* основная шапка: логотип · КАТАЛОГ · поиск · действия */
      '<header class="header">' +
        '<div class="wrap header-in">' +
          '<a class="logo" href="index.html"><img src="assets/logo-piramida.svg" alt="Пирамида"><span><b>Пирамида</b><i>B2B ОПТ</i></span></a>' +
          '<button class="catbtn" id="catbtn" aria-expanded="false" aria-controls="megamenu" aria-label="Каталог" title="Каталог">' + ICON.grid + '<span>Каталог</span></button>' +
          '<div class="searchwrap has-scope">' +
            '<select id="search-scope" class="search-scope" aria-label="Где искать"><option value="">Везде</option>' +
              cats.map(c => '<option value="' + c.slug + '">' + esc(c.name) + '</option>').join('') + '</select>' +
            '<input id="global-search" type="search" placeholder="' + (document.documentElement.clientWidth < 640 ? 'Поиск: название или артикул' : 'Название товара или артикул') + '" autocomplete="off">' +
            '<button id="search-go" aria-label="Найти">' + ICON.search + '</button>' +
            '<div id="search-suggest" class="suggest" hidden></div>' +
          '</div>' +
          '<div class="head-actions">' +
            '<a class="ha ha-client" href="account.html">' + ICON.user + '<span>Кабинет</span></a>' +
            '<a class="ha" href="account.html#wish" title="Избранное">' + ICON.heart + '<span class="badge" id="wish-count">0</span></a>' +
            '<a class="ha ha-cart" href="cart.html" title="Корзина">' + ICON.cart + '<span class="badge" id="cart-count">0</span></a>' +
            '<button class="burger" id="burger-btn" aria-label="Меню">' + ICON.menu + '</button>' +
          '</div>' +
        '</div>' +
        /* мега-меню каталога — раскрывается прямо под шапкой */
        '<div class="megamenu" id="megamenu" aria-hidden="true">' +
          '<div class="wrap megamenu-in">' +
            cats.map(c => '<div class="mega-col">' +
              '<a class="mega-l1" href="catalog.html?cat=' + c.slug + '">' + esc(c.name) + ' <i>' + c.count + '</i></a>' +
              Object.values(c.subs).sort((a, b) => b.count - a.count).map(s =>
                '<a class="mega-l2" href="catalog.html?cat=' + c.slug + '&sub=' + s.slug + '">' + esc(s.name) + ' <i>' + s.count + '</i></a>'
              ).join('') +
            '</div>').join('') +
            '<div class="mega-col mega-col--cta">' +
              '<a class="mega-cta" href="pricing.html">Прайс-лист B2B</a>' +
              '<a class="mega-cta" href="compare.html">Сравнение позиций</a>' +
              '<a class="mega-cta" href="market.html">Наурыз 2027</a>' +
              '<a class="mega-cta" href="suppliers.html">Поставщикам и тендерам</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</header>' +

      /* полоса категорий */
      '<div class="catstrip">' +
        '<div class="wrap catstrip-in">' +
          '<a class="cstrip-cat is-promo" href="pricing.html">Оптовые закупки</a>' +
          '<a class="cstrip-cat is-promo" href="catalog.html?sort=new">Новинки</a>' +
          '<a class="cstrip-cat is-promo" href="catalog.html?sort=discount">Акции</a>' +
          '<a class="cstrip-cat is-promo" href="market.html">Наурыз 2027</a>' +
          '<span class="cstrip-sep" aria-hidden="true"></span>' +
          cats.map(c => '<a class="cstrip-cat' + (c.slug === activeCat ? ' is-active' : '') + '" href="catalog.html?cat=' + c.slug + '">' +
            '<img src="assets/placeholder/category.svg" alt="">' + esc(c.name) + '</a>').join('') +
          '<a class="cstrip-cat is-all" href="catalog.html">Весь каталог</a>' +
        '</div>' +
      '</div>' +

      /* боковое меню (бургер) */
      '<div class="mobmenu" id="mobmenu" aria-hidden="true">' +
        '<div class="mobmenu-head"><b>Меню</b><button class="icon-btn" id="mobmenu-close" aria-label="Закрыть">' + ICON.close + '</button></div>' +
        '<nav class="mobmenu-nav">' +
          '<a href="catalog.html">Каталог</a>' +
          '<a href="pricing.html">Оптовые закупки · прайс-лист</a>' +
          '<a href="catalog.html?sort=new">Новинки</a>' +
          '<a href="catalog.html?sort=discount">Акции</a>' +
          '<a href="home-classic.html">Классическая главная</a>' +
          '<a href="market.html">Наурыз 2027</a>' +
          '<a href="blog.html">Блог B2B</a>' +
          '<a href="about.html">О компании</a>' +
          '<a href="contacts.html">Контакты</a>' +
          '<a href="compare.html">Сравнение позиций</a>' +
          '<a href="cart.html">Корзина и заказ</a>' +
          '<a href="account.html">Личный кабинет</a>' +
          '<a href="suppliers.html">Поставщикам</a><a href="samples.html">Заказать образцы</a>' +
          '<a href="suppliers.html#tenders">Госзакупки и тендеры</a>' +
        '</nav>' +
        '<div class="mobmenu-foot">' +
          '<a class="btn btn-ghost btn-sm" href="tel:+78005550707">' + ICON.phone + ' 8 800 555-07-07</a>' +
          '<span class="mono">b2b@piramida.kz · Алматы</span>' +
        '</div>' +
      '</div>' +

      '';

    const footer =
      '<footer class="footer">' +
        '<div class="wrap footer-in">' +
          '<div class="fcol"><b>Пирамида B2B</b><p>Оптовый поставщик упаковки, трикотажа, новогоднего ассортимента, спорт- и хозтоваров по Казахстану. Работаем с юридическими лицами и ИП.</p>' +
            '<p class="fmono">ТОО «Пирамида Трейдинг» · демонстрационный прототип: цены и остатки ориентировочные</p></div>' +
          '<div class="fcol"><b>Каталог</b>' + cats.slice(0, 6).map(c => '<a href="catalog.html?cat=' + c.slug + '">' + esc(c.name) + '</a>').join('') + '</div>' +
          '<div class="fcol"><b>Закупщику</b><a href="pricing.html">Прайс-лист B2B</a><a href="catalog.html">Каталог</a><a href="cart.html">Корзина и заказ</a><a href="compare.html">Сравнение позиций</a><a href="account.html">Личный кабинет</a></div>' +
          '<div class="fcol"><b>Партнёрам</b><a href="about.html">О компании</a><a href="home-classic.html">Классическая главная</a><a href="suppliers.html">Поставщикам</a><a href="samples.html">Заказать образцы</a><a href="suppliers.html#tenders">Госзакупки и тендеры</a><a href="market.html">Наурыз 2027</a><a href="blog.html">Блог и гайды</a></div>' +
          '<div class="fcol"><b><a href="contacts.html" style="color:inherit">Контакты</a></b><p class="fmono">8 800 555-07-07<br>b2b@piramida.kz</p><p class="fmono">Алматы, ул. Канахина 5<br>Пн–Сб 09:00–19:00</p></div>' +
        '</div>' +
        '<div class="wrap footer-bot"><span>© 2026 ТОО «Пирамида Трейдинг». Прототип интерфейса.</span><span>Цены на сайте не являются публичной офертой.</span></div>' +
      '</footer>' +

      /* нижняя навигация — мобильный экран */
      '<nav class="mobilebar" aria-label="Навигация">' +
        '<a href="catalog.html" class="' + (o.page === 'catalog' ? 'is-active' : '') + '">' + ICON.filter.replace('width="15" height="15"', 'width="19" height="19"') + '<span>Каталог</span></a>' +
        '<a href="index.html">' + ICON.home + '<span>Главная</span></a>' +
        '<a href="pricing.html">' + ICON.price + '<span>Прайс</span></a>' +
        '<a href="account.html#wish">' + ICON.heart + '<span>Закладки</span><i class="mb-badge" id="mb-wish">0</i></a>' +
        '<a href="cart.html">' + ICON.cart + '<span>Корзина</span><i class="mb-badge" id="mb-cart">0</i></a>' +
      '</nav>';

    const el = $('#chrome-header');
    if (el) el.outerHTML = header;
    let lastY = window.scrollY;
    window.addEventListener('scroll', () => {
      const hdr = $('header.header');
      if (!hdr) return;
      const y = window.scrollY;
      hdr.classList.toggle('is-scrolled', y > 36);
      // мобильный экран: вниз — прячем поиск, вверх — показываем (и всегда показываем, если в поле есть фокус)
      const focused = document.activeElement && document.activeElement.id === 'global-search';
      if (Math.abs(y - lastY) > 6) {
        hdr.classList.toggle('search-hide', y > 140 && y > lastY && !focused);
        lastY = y;
      }
    }, { passive: true });
    const fl = $('#chrome-footer');
    if (fl) fl.innerHTML = footer;
    if (!$('#wa-fab')) {
      const wa = document.createElement('a');
      wa.id = 'wa-fab'; wa.className = 'wa-fab' + (['pricing', 'cart'].indexOf(o.page) >= 0 ? ' wa-high' : ''); wa.href = WA_LINK; wa.target = '_blank'; wa.rel = 'noopener';
      wa.setAttribute('aria-label', 'Написать в WhatsApp');
      wa.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.2c-.2.6-1.2 1.2-1.7 1.2-.4.1-1 .1-1.6-.1-.4-.1-.9-.3-1.5-.6-2.6-1.1-4.3-3.8-4.4-4-.1-.2-1-1.3-1-2.5s.6-1.8.9-2c.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5.2.6.8 2 .9 2.1.1.2.1.3 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.7 1.2 1.5 1.9 1 .9 1.9 1.2 2.2 1.3.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l1.8.9c.3.1.4.2.5.3.1.3.1.8-.1 1.4z"/></svg><span>Написать в WhatsApp</span>';
      document.body.appendChild(wa);
    }

    /* обработчики шапки */
    $$('#tb-city').forEach(b => b.addEventListener('click', openCityPicker));
    const cs = $('#city-select');
    if (cs) cs.addEventListener('change', e => { state.city = e.target.value; save(); toast('Город: ' + cityName(state.city)); document.dispatchEvent(new CustomEvent('pyra:city')); });

    $$('[data-assort]').forEach(b => b.addEventListener('click', () => {
      state.assortment = b.dataset.assort; save();
      $$('[data-assort]').forEach(x => x.classList.toggle('is-active', x === b));
      toast('Ассортимент: ' + assortment().name);
      document.dispatchEvent(new CustomEvent('pyra:assortment'));
    }));

    const gs = $('#global-search'), sug = $('#search-suggest');
    if (gs) {
      gs.addEventListener('input', () => {
        const q = gs.value.trim().toLowerCase();
        if (!q) { sug.hidden = true; return; }
        const scope = ($('#search-scope') || {}).value || '';
        const hit = P.filter(p => (!scope || p.l1Slug === scope) && (p.name.toLowerCase().includes(q) || (p.ean || '').includes(q) || String(p.sku || '').toLowerCase().includes(q))).slice(0, 8);
        sug.hidden = false;
        sug.innerHTML = hit.length ? hit.map(p => '<a href="product.html?id=' + p.id + '"><span>' + esc(p.name.slice(0, 54)) + '</span><i class="mono">' + esc(p.sku) + ' · ' + money(p.p10) + '</i></a>').join('') : '<div class="sug-empty">Ничего не найдено. Проверьте артикул или EAN-13.</div>';
      });
      const goSearch = () => {
        const sc = ($('#search-scope') || {}).value || '';
        location.href = 'catalog.html?q=' + encodeURIComponent(gs.value.trim()) + (sc ? '&cat=' + encodeURIComponent(sc) : '');
      };
      const scEl = $('#search-scope');
      if (scEl) scEl.addEventListener('change', () => { if (gs.value.trim()) gs.dispatchEvent(new Event('input')); gs.focus(); });
      gs.addEventListener('keydown', e => {
        if (e.key === 'Enter') { goSearch(); }
        if (e.key === 'Escape') sug.hidden = true;
      });
      const go = $('#search-go');
      if (go) go.addEventListener('click', goSearch);
    }
    document.addEventListener('click', e => { if (sug && !e.target.closest('.searchwrap')) sug.hidden = true; });

    /* мега-меню «Каталог» */
    const catbtn = $('#catbtn'), mega = $('#megamenu');
    if (catbtn && mega) {
      const closeMega = () => { mega.classList.remove('is-open'); catbtn.setAttribute('aria-expanded','false'); };
      catbtn.addEventListener('click', () => {
        const open = !mega.classList.contains('is-open');
        mega.classList.toggle('is-open', open);
        catbtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      mega.addEventListener('click', e => { if (e.target.closest('a')) closeMega(); });
      document.addEventListener('click', e => {
        if (!mega.classList.contains('is-open')) return;
        if (e.target.closest('#megamenu') || e.target.closest('#catbtn')) return;
        closeMega();
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMega(); });
    }

    /* бургер-меню */
    const burger = $('#burger-btn'), menu = $('#mobmenu');
    if (burger && menu) {
      const close = () => { menu.classList.remove('is-open'); menu.setAttribute('aria-hidden','true'); document.body.classList.remove('is-locked'); };
      burger.addEventListener('click', () => {
        const open = !menu.classList.contains('is-open');
        menu.classList.toggle('is-open', open);
        menu.setAttribute('aria-hidden', open ? 'false' : 'true');
        document.body.classList.toggle('is-locked', open);
      });
      const cl = $('#mobmenu-close');
      if (cl) cl.addEventListener('click', close);
      menu.addEventListener('click', e => { if (e.target.closest('a')) close(); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('is-open')) close(); });
    }

    renderBadges();
  }

  document.addEventListener('input', e => {
    const q = e.target.closest && e.target.closest('.mkcard [data-qty]');
    if (q) updateCardPrice(q.closest('.mkcard'));
  });

  /* ------------------------------------------- запасное фото при ошибке загрузки */
  // Внешняя ссылка могла устареть: подставляем заглушку раздела вместо сломанной картинки.
  document.addEventListener('error', e => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG' || img.dataset.fb === '2') return;
    const holder = img.closest('[data-id]');
    const item = holder && byId(holder.dataset.id);
    const second = img.dataset.fb === '1';
    img.dataset.fb = second ? '2' : '1';
    img.classList.add('img-ph');
    img.src = (!second && item && item.l2Slug) ? 'assets/placeholder/' + item.l2Slug + '.svg' : 'assets/placeholder/category.svg';
  }, true);

  /* -------------------------------------------------------- глобальные клики */
  document.addEventListener('click', e => {
    // порог 10 / 20 / 50 упаковок — рабочие кнопки
    const tb = e.target.closest('.mk-tier');
    if (tb) {
      const card = tb.closest('.mkcard');
      const input = card && card.querySelector('[data-qty]');
      if (input) {
        input.value = tb.dataset.tier;
        input.setAttribute('value', tb.dataset.tier);
        updateCardPrice(card);
      }
      return;
    }
    // шкала цен на карточке товара
    const plt = e.target.closest('[data-pl-tier]');
    if (plt) {
      const q = document.getElementById('qty');
      if (q) {
        q.value = plt.dataset.plTier;
        q.setAttribute('value', plt.dataset.plTier);
        q.dispatchEvent(new Event('input', {bubbles:true}));
      }
      return;
    }
    // степпер количества
    const step = e.target.closest('[data-step]');
    if (step) {
      const card = step.closest('.mkcard');
      const input = card && card.querySelector('[data-qty]');
      if (input) {
        const next = stepPacks(input.value, +step.dataset.step);
        input.value = next;
        input.setAttribute('value', next);
        updateCardPrice(card);
      }
      return;
    }
    const add = e.target.closest('[data-add]');
    if (add) {
      const id = add.dataset.add;
      const qtyInput = document.querySelector('[data-qty="' + id + '"]');
      const packs = qtyInput ? Math.max(MIN_PACKS, parseInt(qtyInput.value, 10) || MIN_PACKS) : MIN_PACKS;
      addToCart(id, packs);
      add.textContent = '✓ В заказе';
      setTimeout(() => { add.textContent = 'В заказ'; }, 1600);
      return;
    }
    const cmp = e.target.closest('[data-cmp]');
    if (cmp) { toggleCompare(cmp.dataset.cmp); cmp.classList.toggle('is-on', inCompare(cmp.dataset.cmp)); return; }
    const wsh = e.target.closest('[data-wish]');
    if (wsh) { toggleWish(wsh.dataset.wish); wsh.classList.toggle('is-on', inWish(wsh.dataset.wish)); return; }
  });

  /* ------------------------------------------- заказ списком (Excel/CSV) */
  function openBulkModal() {
    var prev = document.getElementById('bulk-backdrop');
    if (prev) prev.remove();

    var wrap = document.createElement('div');
    wrap.id = 'bulk-backdrop';
    wrap.style.cssText = 'position:fixed;inset:0;background:rgba(20,23,28,.5);z-index:150;display:flex;align-items:center;justify-content:center;padding:20px';
    wrap.innerHTML =
      '<div style="background:var(--card);border-radius:16px;max-width:720px;width:100%;max-height:88vh;overflow:auto;box-shadow:var(--shadow-lg)">' +
        '<div style="padding:20px 24px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center">' +
          '<div><div style="font-family:\'DM Serif Display\',serif;font-size:22px">Заказ списком</div>' +
          '<div style="font-size:12.5px;color:var(--muted)">Вставьте строки вида <span class="mono">артикул количество</span> — по одному в строке</div></div>' +
          '<button id="bulk-close" class="icon-btn">✕</button></div>' +
        '<div style="padding:20px 24px">' +
          '<div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">' +
            '<button class="btn btn-ghost btn-sm" id="bulk-sample">Вставить пример</button>' +
            '<button class="btn btn-ghost btn-sm" id="bulk-file">Загрузить CSV</button>' +
            '<input type="file" id="bulk-file-input" accept=".csv,.txt" hidden>' +
          '</div>' +
          '<textarea id="bulk-text" rows="9" style="width:100%;border:1px solid var(--line);border-radius:11px;padding:12px;outline:none;font-family:\'JetBrains Mono\',monospace;font-size:12.5px;resize:vertical" placeholder="0630СУППОРТ СПОРТМ 5\n6921015962265 10\nШЕЙКЕР 2"></textarea>' +
          '<div id="bulk-preview" style="margin-top:14px"></div>' +
        '</div>' +
        '<div style="padding:16px 24px;border-top:1px solid var(--line);display:flex;gap:10px;align-items:center">' +
          '<span id="bulk-status" style="font-size:13px;color:var(--muted)"></span>' +
          '<button class="btn btn-primary" id="bulk-apply" style="margin-left:auto">Добавить в заказ</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);

    var ta = wrap.querySelector('#bulk-text');
    var preview = wrap.querySelector('#bulk-preview');
    var status = wrap.querySelector('#bulk-status');
    var resolved = [];

    function parse(){
      var rows = ta.value.split(/\r?\n/).map(function(l){ return l.trim(); }).filter(Boolean);
      resolved = []; var bad = [];
      rows.forEach(function(line){
        var parts = line.split(/[\s;,\t]+/).filter(Boolean);
        if (!parts.length) return;
        var key = parts[0];
        var qty = parseInt(parts[1], 10);
        if (!isFinite(qty) || qty <= 0) qty = 1;
        var keyLow = key.toLowerCase();
        var hit = P.find(function(p){
          return String(p.sku||'').toLowerCase() === keyLow
              || (p.ean && p.ean === key)
              || p.id.toLowerCase() === keyLow
              || p.name.toLowerCase().indexOf(keyLow) >= 0;
        });
        if (hit) resolved.push({item:hit, qty:qty}); else bad.push(line);
      });
      var total = resolved.reduce(function(a,r){ return a + r.qty; }, 0);
      status.innerHTML = bad.length
        ? 'Распознано <b>'+resolved.length+'</b> строк, не найдено: <b style="color:var(--err)">'+bad.length+'</b>'
        : 'Распознано строк: <b>'+resolved.length+'</b>';
      preview.innerHTML = resolved.length
        ? '<div style="border:1px solid var(--line);border-radius:11px;overflow:hidden">' +
            resolved.slice(0,8).map(function(r){
              return '<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 13px;border-bottom:1px solid var(--line-soft);font-size:13px">' +
                '<span>'+esc(r.item.name.slice(0,58))+'</span><b>'+r.qty+' уп</b></div>';
            }).join('') +
            (resolved.length>8 ? '<div style="padding:8px 13px;font-size:12px;color:var(--muted)">и ещё '+(resolved.length-8)+'</div>' : '') +
          '</div>' +
          (bad.length ? '<div style="margin-top:10px;font-size:12.5px;color:var(--err)">Не распознано: '+bad.slice(0,4).map(esc).join(' · ')+(bad.length>4?' и ещё '+(bad.length-4):'')+'</div>' : '')
        : '';
      return resolved;
    }

    ta.addEventListener('input', parse);
    wrap.querySelector('#bulk-sample').addEventListener('click', function(){
      var sample = P.slice(0,3).map(function(p,i){ return (p.sku||p.id)+' '+(i===0?5:(i===1?10:2)); }).join('\n');
      ta.value = sample; parse();
    });
    wrap.querySelector('#bulk-file').addEventListener('click', function(){ wrap.querySelector('#bulk-file-input').click(); });
    wrap.querySelector('#bulk-file-input').addEventListener('change', function(e){
      var f = e.target.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function(){ ta.value = rd.result; parse(); };
      rd.readAsText(f, 'utf-8');
    });
    wrap.querySelector('#bulk-close').addEventListener('click', function(){ wrap.remove(); });
    wrap.addEventListener('click', function(e){ if (e.target === wrap) wrap.remove(); });
    wrap.querySelector('#bulk-apply').addEventListener('click', function(){
      var r = parse();
      if (!r.length) { toast('Не удалось распознать ни одной позиции', 'err'); return; }
      r.forEach(function(x){ Y.addToCartSilent ? Y.addToCartSilent(x.item.id, x.qty) : null; });
      // добавляем напрямую, чтобы не спамить тостами
      state.cart = state.cart.filter(function(c){ return !r.some(function(x){ return x.item.id === c.id; }); });
      r.forEach(function(x){
        var line = state.cart.find(function(c){ return c.id === x.item.id; });
        if (line) line.qty += x.qty; else state.cart.push({id:x.item.id, qty:x.qty});
      });
      save(); renderBadges();
      wrap.remove();
      toast('В заказ добавлено позиций: ' + r.length + ', упаковок: ' + r.reduce(function(a,x){return a+x.qty;},0), 'ok');
    });
  }


  /* ------------------------------------------- город доставки и сроки (ДЕМО-данные) */
  // id, название, срок от/до (дней), свой транспорт. Список городов и сроки — уточнить у заказчика.
  const DELIVERY = [
    ['almaty', 'Алматы', 1, 2, 1], ['astana', 'Астана', 4, 6, 0], ['shymkent', 'Шымкент', 3, 5, 0],
    ['karaganda', 'Караганда', 4, 6, 0], ['aktobe', 'Актобе', 5, 7, 0], ['atyrau', 'Атырау', 6, 8, 0],
    ['pavlodar', 'Павлодар', 5, 7, 0], ['semey', 'Семей', 5, 7, 0], ['ust-kamenogorsk', 'Усть-Каменогорск', 5, 7, 0],
    ['kostanay', 'Костанай', 6, 8, 0], ['kyzylorda', 'Кызылорда', 4, 6, 0], ['uralsk', 'Уральск', 6, 8, 0],
    ['petropavlovsk', 'Петропавловск', 6, 8, 0], ['aktau', 'Актау', 6, 9, 0], ['taraz', 'Тараз', 2, 4, 0],
    ['temirtau', 'Темиртау', 4, 6, 0], ['turkestan', 'Туркестан', 4, 6, 0], ['kokshetau', 'Кокшетау', 5, 7, 0],
    ['taldykorgan', 'Талдыкорган', 1, 3, 0]
  ];
  if (!DELIVERY.some(c => c[0] === state.dcity)) state.dcity = 'almaty';
  const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const dayStr = d => d.getDate() + ' ' + MONTHS[d.getMonth()];
  function deliveryEta(id) {
    const c = DELIVERY.find(x => x[0] === (id || state.dcity)) || DELIVERY[0];
    const a = new Date(), b = new Date();
    a.setDate(a.getDate() + c[2]); b.setDate(b.getDate() + c[3]);
    const eta = a.getMonth() === b.getMonth() ? a.getDate() + '–' + dayStr(b) : dayStr(a) + ' – ' + dayStr(b);
    return { id: c[0], name: c[1], own: !!c[4], eta, how: c[4] ? 'собственным транспортом' : 'курьерской службой' };
  }
  function setDcity(id) {
    state.dcity = id; store.set('dcity', id);
    $$('.tb-city b').forEach(b => { b.textContent = deliveryEta().name; });
    toast('Город доставки: ' + deliveryEta().name);
    document.dispatchEvent(new CustomEvent('pyra:dcity'));
  }
  function closeCityPicker() {
    const m = $('#citymodal'); if (m) m.remove();
    document.removeEventListener('keydown', cityEsc);
  }
  function cityEsc(e) { if (e.key === 'Escape') closeCityPicker(); }
  function openCityPicker() {
    closeCityPicker();
    const m = document.createElement('div');
    m.className = 'citymodal'; m.id = 'citymodal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Город доставки');
    m.innerHTML = '<div class="citybox"><button type="button" class="citybox-x" aria-label="Закрыть">×</button>' +
      '<h3>Город доставки</h3><p>Склад — Алматы, ул. Канахина 5. Сроки ориентировочные, точные подтвердит менеджер.</p><div class="citygrid">' +
      DELIVERY.map(c => '<button type="button" data-dcity="' + c[0] + '" class="' + (c[0] === state.dcity ? 'is-on' : '') + '">' + esc(c[1]) +
        '<i>' + (c[4] ? 'свой транспорт' : c[2] + '–' + c[3] + ' дн.') + '</i></button>').join('') + '</div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', e => {
      if (e.target === m || e.target.closest('.citybox-x')) return closeCityPicker();
      const b = e.target.closest('[data-dcity]');
      if (b) { setDcity(b.dataset.dcity); closeCityPicker(); }
    });
    document.addEventListener('keydown', cityEsc);
    const on = m.querySelector('.is-on'); if (on) on.focus();
  }
  const waLink = t => 'https://wa.me/' + WA_PHONE + '?text=' + encodeURIComponent(t);

  /* ------------------------------------- варианты одного товара (размеры, объёмы) */
  const FAM_U = '(?:мл|л|см|мм|мкм|г\\/м²|г|кг|шт|м)(?![а-яёa-z])';
  const FAM_RE = new RegExp('\\d+(?:[.,]\\d+)?(?:\\s*[×xх*]\\s*\\d+(?:[.,]\\d+)?)*\\s*' + FAM_U + '\\.?', 'gi');
  let FAM = null;
  function buildFamilies() {
    const g = {};
    P.forEach(p => {
      const toks = [];
      const base = p.name.replace(/,?\s*арт\.?\s*\S+$/i, '').replace(FAM_RE, m => { toks.push(m.replace(/\s+/g, ' ').trim()); return '#'; });
      const key = [p.l2Slug, p.brand, base.replace(/[\s,;]+/g, ' ').trim().toLowerCase()].join('|');
      (g[key] = g[key] || []).push({ p, toks });
    });
    FAM = {};
    Object.values(g).forEach(a => {
      if (a.length < 2 || a.some(x => !x.toks.length)) return;
      const n = a[0].toks.length;
      const same = a.every(x => x.toks.length === n);
      // оставляем только те части подписи, которые различаются между вариантами
      const vary = same ? a[0].toks.map((_, i) => a.some(x => x.toks[i] !== a[0].toks[i])) : null;
      const rows = a.map(x => ({ p: x.p, label: (same && vary.some(Boolean) ? x.toks.filter((_, i) => vary[i]) : x.toks).join(', ') }));
      if (new Set(rows.map(r => r.label)).size !== rows.length) return;
      const area = l => (l.match(/\d+(?:[.,]\d+)?/g) || ['0']).reduce((a, n) => a * parseFloat(n.replace(',', '.')), 1);
      rows.sort((x, y) => area(x.label) - area(y.label));
      rows.forEach(r => { FAM[r.p.id] = rows; });
    });
  }
  const family = item => { if (!FAM) buildFamilies(); return FAM[item.id] || null; };

  /* --------------------------------------------------------- публичный API */
  window.PYRA = {
    D, P, state, save,
    $, $$, esc, money, byId, cityName, currentCity,
    DELIVERY, deliveryEta, setDcity, openCityPicker, waLink, family,
    toast, tier, tierLabel, perPiece, discountOf, packQty, MIN_PACKS,
    stockOf, stockLabel, stockAcross,
    ean13Svg, ean13Bits, downloadEanLabel, exportCsv,
    cartRows, cartTotals, addToCart, setCartQty, inCart,
    toggleCompare, toggleWish, inCompare, inWish,
    assortment, assortmentIds, chrome, renderBadges,
    productCard: mkCard, mkCard, stepPacks, seoSet, addJsonLd, SEO, updateCardPrice, plural, ICON, MIN_ORDER, unitPrice, unitStr, unitLine, WA_LINK, openBulkModal
  };
})();
