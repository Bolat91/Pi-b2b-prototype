/* theme.js — переключатель цветовых схем. ТОЛЬКО ДЛЯ ПРОТОТИПА: в продакшене не подключать.
   Тема хранится в localStorage (pyra3.theme); ссылкой можно поделиться: ?theme=indigo */
(function(){
  var THEMES = [
    ['terracotta','Терракота','#D9541E','#15171C'],
    ['emerald','Изумруд','#0F766E','#0E1F1C'],
    ['indigo','Индиго','#3B4FD8','#12152B'],
    ['burgundy','Бордо','#A3263F','#1D1216'],
    ['amber','Янтарь','#B45309','#1C1710'],
    ['sky','Небо','#0369A1','#0B1B2A'],
    ['plum','Слива','#6D28D9','#1A1226'],
    ['graphite','Графит','#1F2937','#111418'],
  ];
  var KEY = 'pyra3.theme', root = document.documentElement;
  function ok(id){ return THEMES.some(function(t){ return t[0] === id; }); }
  function get(){ try { return localStorage.getItem(KEY); } catch(e){ return null; } }
  function put(v){ try { localStorage.setItem(KEY, v); } catch(e){} }
  function apply(id){
    if (!ok(id)) id = 'terracotta';
    if (id === 'terracotta') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', id);
    return id;
  }
  var q = null;
  try { q = new URLSearchParams(location.search).get('theme'); } catch(e){}
  var cur = apply(ok(q) ? q : get());
  if (ok(q)) put(cur);

  function build(){
    if (document.getElementById('theme-fab')) return;
    var box = document.createElement('div');
    box.className = 'theme-fab'; box.id = 'theme-fab';
    box.innerHTML =
      '<div class="theme-panel" id="theme-panel" role="dialog" aria-label="Цветовая схема сайта"><h4>Цветовая схема</h4><div class="theme-list">' +
      THEMES.map(function(t){
        return '<button type="button" class="theme-opt" data-theme-id="' + t[0] + '" style="--c1:' + t[2] + ';--c2:' + t[3] + '" aria-pressed="' + (t[0] === cur) + '"><i></i>' + t[1] + '</button>';
      }).join('') +
      '</div><p class="theme-hint">Только для прототипа. Выбор запоминается; ссылкой с <b>?theme=indigo</b> можно показать схему клиенту.</p></div>' +
      '<button type="button" class="theme-btn" id="theme-btn" aria-expanded="false" aria-controls="theme-panel" title="Цветовая схема"><span class="theme-dot"></span><span class="theme-lbl">Цвета</span></button>';
    document.body.appendChild(box);
    var btn = box.querySelector('#theme-btn');
    function toggle(open){ box.classList.toggle('is-open', open); btn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
    btn.addEventListener('click', function(){ toggle(!box.classList.contains('is-open')); });
    box.addEventListener('click', function(e){
      var o = e.target.closest('[data-theme-id]'); if (!o) return;
      cur = apply(o.dataset.themeId); put(cur);
      box.querySelectorAll('[data-theme-id]').forEach(function(x){ x.setAttribute('aria-pressed', x === o ? 'true' : 'false'); });
    });
    document.addEventListener('click', function(e){ if (!e.target.closest('#theme-fab')) toggle(false); });
    document.addEventListener('keydown', function(e){ if (e.key === 'Escape') toggle(false); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
