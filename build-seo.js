/* build-seo.js — генерирует sitemap.xml и robots.txt.
   Запуск:  node build-seo.js https://ваш-домен.kz/
   Без аргумента берётся адрес демо на GitHub Pages. */
const fs = require('fs'), path = require('path');
const DIR = __dirname;
const BASE = (process.argv[2] || 'https://bolat91.github.io/Pi-b2b-prototype/').replace(/\/?$/, '/');
global.window = {}; require(path.join(DIR, 'data.js'));
const D = window.PYRA3;
const today = new Date().toISOString().slice(0, 10);

const urls = [];
const add = (loc, pri, freq) => urls.push({ loc: BASE + loc, pri, freq });
['index.html', 'catalog.html', 'pricing.html', 'suppliers.html', 'about.html', 'contacts.html', 'blog.html', 'market.html', 'samples.html']
  .forEach((p, i) => add(p === 'index.html' ? '' : p, i === 0 ? '1.0' : '0.8', 'weekly'));
Object.values(D.cats).forEach(c => add('catalog.html?cat=' + c.slug, '0.8', 'weekly'));
const blog = fs.readFileSync(path.join(DIR, 'blog.html'), 'utf8');
[...blog.matchAll(/slug:\s*'([^']+)'/g)].forEach(m => add('blog.html?slug=' + m[1], '0.6', 'monthly'));
D.products.forEach(p => add('product.html?id=' + p.id, '0.5', 'weekly'));

const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map(u => `  <url><loc>${u.loc}</loc><lastmod>${today}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.pri}</priority></url>`).join('\n') + '\n</urlset>\n';
fs.writeFileSync(path.join(DIR, 'sitemap.xml'), xml);

const robots = `User-agent: *
Allow: /
Disallow: /cart.html
Disallow: /account.html
Disallow: /compare.html
Disallow: /*?*sort=
Disallow: /*?*q=

Sitemap: ${BASE}sitemap.xml
`;
fs.writeFileSync(path.join(DIR, 'robots.txt'), robots);
console.log('sitemap.xml:', urls.length, 'URL · база', BASE);
