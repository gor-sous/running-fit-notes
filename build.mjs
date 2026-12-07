// 러닝핏노트 정적 사이트 빌더 (의존성: marked)
//   node build.mjs          → _site/ 에 빌드
//   BASE_PATH=/running-fit-notes node build.mjs
//     GitHub Pages 프로젝트 사이트처럼 하위 경로에 올릴 때 사용
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, '_site');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const basePath = String(process.env.BASE_PATH ?? cfg.basePath ?? '').replace(/\/$/, '');
const rel = (p) => basePath + (p.startsWith('/') ? p : `/${p}`);
const CATS = {
  'size-guide': { name: '사이즈 가이드', desc: '브랜드별 공식 사이즈표로 고르는 기준' },
  'compare': { name: '비교', desc: '같은 용도의 제품을 같은 기준으로 비교' },
  'winter': { name: '겨울 러닝', desc: '추운 날 달릴 때 고르는 기준' },
  'tools': { name: '도구', desc: '내 치수로 바로 확인하는 계산기' },
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function parseFM(raw, file) {
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error('front matter missing: ' + file);
  const fm = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':'); if (i < 0) continue;
    let v = line.slice(i + 1).trim();
    if (v === 'true') v = true; else if (v === 'false') v = false;
    fm[line.slice(0, i).trim()] = v;
  }
  return { fm, body: m[2] };
}

// 형광 띠는 글에서 쓰는 예시 입력값(허리 33인치)입니다.
const VIZ = {
  'nike-waist': {
    title: '나이키 아시아 사이즈 · 몸 허리 범위(인치)',
    min: 26, max: 40, band: [33, 33], bandLabel: '예시 33인치',
    rows: [['XS', 26, 28.5], ['S', 28.5, 31], ['M', 31, 33.5], ['L', 33.5, 36], ['XL', 36, 38], ['XXL', 38, 40]],
    src: '나이키 코리아 · 남성 하의(아시아 사이즈)',
  },
  'brand-waist': {
    title: '같은 허리, 브랜드마다 다른 M·L 경계 (몸 허리, 인치)',
    min: 30, max: 37, band: [33, 33], bandLabel: '예시 33인치',
    rows: [['나이키 M', 31, 33.5], ['나이키 L', 33.5, 36], ['룰루레몬 M', 31.5, 33.5], ['룰루레몬 L', 33.5, 35.5], ['데카트론 M', 30.7, 32.7], ['데카트론 L', 33.1, 35]],
    src: '각 브랜드 공식 사이즈표 · 노랑 = M, 주황 = L · 룰루레몬은 정수 인치 표를 반올림 구간으로 표시',
  },
};
function viz(key) {
  const v = VIZ[key]; if (!v) return '';
  const pos = (x) => (((Math.min(Math.max(x, v.min), v.max) - v.min) / (v.max - v.min)) * 100).toFixed(2);
  const ticks = []; for (let t = Math.ceil(v.min); t <= v.max; t++) ticks.push(t);
  const bandWidth = Math.max(Number(pos(v.band[1])) - Number(pos(v.band[0])), 1.2);
  const rows = v.rows.map(([l, a, b]) => {
    const on = !(b < v.band[0] || a > v.band[1]);
    return `<div class="viz-row${on ? ' on' : ''}${/ L$/.test(l) ? ' alt' : ''}"><span class="viz-label">${esc(l)}</span><span class="viz-track"><span class="viz-bar" style="left:${pos(a)}%;width:${(pos(b) - pos(a)).toFixed(2)}%"></span></span><span class="viz-val">${a}–${b}</span></div>`;
  }).join('');
  return `<figure class="viz" role="img" aria-label="${esc(v.title)}: ${v.rows.map(([l, a, b]) => `${l} ${a}~${b}`).join(', ')}">
<figcaption><span>${esc(v.title)}</span></figcaption>
<div class="viz-plot"><span class="viz-band" style="left:${pos(v.band[0])}%;width:${bandWidth}%"><em>${esc(v.bandLabel)}</em></span>${rows}
<div class="viz-axis">${ticks.map((t) => `<span style="left:${pos(t)}%">${t}</span>`).join('')}</div></div>
<p class="viz-src">출처: ${esc(v.src)} · 형광 띠 = 글에서 쓰는 예시 입력값</p></figure>`;
}

function renderBody(body) {
  let md = body.replace(/\{\{viz:([a-z-]+)\}\}/g, (_, k) => '\n\n' + viz(k).replace(/\n/g, ' ') + '\n\n');
  md = md.replace(/~/g, '&#126;'); // '32~34' 가 취소선으로 해석되지 않게
  let html = marked.parse(md, { gfm: true });
  html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');
  return html;
}

const url = (p) => cfg.baseUrl.replace(/\/$/, '') + p;
const NAV = [['/guides/', '전체 글'], ['/category/size-guide/', '사이즈 가이드'], ['/category/compare/', '비교'], ['/category/winter/', '겨울 러닝'], ['/tools/size-finder/', '사이즈 찾기'], ['/about/', '소개']];
function pic(name, alt, { w, h, eager = false, cls = '' } = {}) {
  return `<picture><source srcset="${rel('/img/' + name + '.webp')}" type="image/webp"><img class="${cls}" src="${rel('/img/' + name + '.jpg')}" alt="${esc(alt)}" width="${w}" height="${h}" ${eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}></picture>`;
}
function layout({ title, desc, path: p, body, type = 'website', jsonld = [], noindex = false, image = 'hero', bodyClass = '' }) {
  const fullTitle = p === '/' ? `${cfg.name} · ${cfg.tagline}` : `${title} | ${cfg.name}`;
  return `<!doctype html>
<html lang="${cfg.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url(p)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(cfg.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url(p)}">
<meta property="og:image" content="${url('/img/' + image + '.jpg')}">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0a0a0b">
<meta name="color-scheme" content="dark">
<link rel="alternate" type="application/rss+xml" title="${esc(cfg.name)}" href="${rel('/feed.xml')}">
<link rel="preload" href="${rel('/fonts/BarlowCondensed-800.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${rel('/fonts/latin.css')}">
<link rel="stylesheet" href="${rel('/fonts/pretendard/pretendard.css')}">
<link rel="stylesheet" href="${rel('/style.css')}">
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
</head>
<body class="${bodyClass}">
<a class="skip" href="#main">본문으로 건너뛰기</a>
<header class="site-header"><div class="wrap">
  <a class="brand" href="${rel('/')}" aria-label="${esc(cfg.name)} 홈"><span class="brand-word">${esc(cfg.nameEn.toUpperCase()).replace(/(RUN)(FIT)(NOTE)/, '$1<i>/</i>$2<i>/</i>$3')}</span><span class="brand-ko">${esc(cfg.name)}</span></a>
  <input type="checkbox" id="nav-toggle" class="nav-toggle" aria-label="메뉴 열기">
  <label for="nav-toggle" class="nav-burger" aria-hidden="true"><span></span><span></span></label>
  <nav aria-label="주 메뉴">${NAV.map(([h, l]) => `<a href="${rel(h)}">${l}</a>`).join('')}</nav>
</div></header>
<main id="main">
${body}
</main>
<footer class="site-footer"><div class="wrap">
  <div class="foot-big" aria-hidden="true">SIZE IT<br>RIGHT.</div>
  <div class="foot-cols">
    <div><strong class="foot-name">${esc(cfg.name)}</strong><p>${esc(cfg.tagline)}</p></div>
    <p class="foot-links"><a href="${rel('/about/')}">소개</a><a href="${rel('/editorial-policy/')}">콘텐츠 작성 원칙</a><a href="${rel('/contact/')}">문의</a><a href="${rel('/privacy/')}">개인정보처리방침</a><a href="${rel('/feed.xml')}">RSS</a></p>
  </div>
  <p class="fine">제품 정보는 작성일 기준이며 브랜드 사정에 따라 바뀔 수 있습니다. 사이트 이미지는 모두 AI로 새로 만든 연출 이미지이며 실제 제품 사진이 아닙니다.</p>
  <p class="fine">© ${new Date().getFullYear()} ${esc(cfg.name)}</p>
</div></footer>
</body></html>`;
}

const fmtDate = (d) => d.replace(/-/g, '.');
function postCard(p, { big = false, i = 0 } = {}) {
  const imgName = p.fm.image || 'hero';
  return `<article class="card${big ? ' card--big' : ''}" style="--i:${i}"><a href="${rel(p.path)}"><div class="card-img">${pic(imgName, p.fm.imageAlt || p.fm.title, { w: 900, h: 675 })}<span class="chip">${esc(CATS[p.fm.category]?.name || '')}</span></div><div class="card-body"><time datetime="${p.fm.date}">${fmtDate(p.fm.date)}</time><h3>${esc(p.fm.title)}</h3><p>${esc(p.fm.description)}</p><span class="more">READ <b aria-hidden="true">→</b></span></div></a></article>`;
}

function withBase(html) {
  // Markdown and tool HTML still use root-relative href="/...". Prefix them.
  // Skip paths that already include basePath (layout helpers also call rel()).
  if (!basePath) return html;
  return html.replace(/(href|src|srcset)="(\/(?!\/)[^"]*)"/g, (m, attr, path) => {
    if (path === basePath || path.startsWith(basePath + '/')) return m;
    return `${attr}="${basePath}${path}"`;
  });
}

// ---------- load content ----------
const read = (dir) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.md')).sort();
const posts = read('content/posts').map((f) => {
  const { fm, body } = parseFM(fs.readFileSync(path.join(ROOT, 'content/posts', f), 'utf8'), f);
  const slug = fm.slug || f.replace(/\.md$/, '');
  return { fm, body, file: f, slug, path: `/guides/${slug}/` };
}).sort((a, b) => (a.fm.date < b.fm.date ? 1 : -1));
const pages = read('content/pages').map((f) => {
  const { fm, body } = parseFM(fs.readFileSync(path.join(ROOT, 'content/pages', f), 'utf8'), f);
  const slug = fm.slug || f.replace(/\.md$/, '');
  return { fm, body, file: f, slug, path: `/${slug}/` };
});

fs.rmSync(OUT, { recursive: true, force: true });
const write = (p, content) => { const fp = path.join(OUT, p); fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, content); };
fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });
write('.nojekyll', '');

const sitemap = [];
const addMap = (p, lastmod) => sitemap.push({ p, lastmod });

// ---------- posts ----------
for (const p of posts) {
  const html = renderBody(p.body);
  const cat = CATS[p.fm.category];
  const imgName = p.fm.image || 'hero';
  const body = withBase(`<header class="post-hero"><div class="post-hero-img">${pic(imgName, p.fm.imageAlt || p.fm.title, { w: 900, h: 675, eager: true })}</div><div class="wrap post-hero-text">
    <nav class="crumbs" aria-label="현재 위치"><a href="${rel('/')}">HOME</a><span>/</span><a href="${rel('/category/' + p.fm.category + '/')}">${esc(cat.name)}</a></nav>
    <span class="chip">${esc(cat.name)}</span>
    <h1>${esc(p.fm.title)}</h1>
    <p class="meta"><span>작성 <time datetime="${p.fm.date}">${fmtDate(p.fm.date)}</time></span>${p.fm.updated ? `<span>수정 <time datetime="${p.fm.updated}">${fmtDate(p.fm.updated)}</time></span>` : ''}<span>공식 자료 확인 ${fmtDate(p.fm.checked || p.fm.date)}</span></p>
  </div></header>
<div class="wrap article-wrap">
<article class="post">
  <p class="lead">${esc(p.fm.description)}</p>
  <div class="prose">${html}</div>
  <aside class="author-box"><strong>작성 기준</strong><p>치수는 브랜드 공식 페이지에서 확인한 값만 씁니다. <a href="${rel('/editorial-policy/')}">작성 원칙 보기</a></p></aside>
</article>
<section class="related"><h2 class="section-title"><span>MORE</span>다른 글</h2><div class="grid">${posts.filter((x) => x !== p).slice(0, 3).map((x, i) => postCard(x, { i })).join('')}</div></section>
</div>`);
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: p.fm.title, description: p.fm.description, datePublished: p.fm.date, dateModified: p.fm.updated || p.fm.date, inLanguage: 'ko', author: { '@type': 'Organization', name: cfg.name }, publisher: { '@type': 'Organization', name: cfg.name }, mainEntityOfPage: url(p.path) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: '홈', item: url('/') }, { '@type': 'ListItem', position: 2, name: cat.name, item: url(`/category/${p.fm.category}/`) }, { '@type': 'ListItem', position: 3, name: p.fm.title, item: url(p.path) }] },
  ];
  write(p.path + 'index.html', layout({ title: p.fm.title, desc: p.fm.description, path: p.path, body, type: 'article', jsonld: ld, image: imgName, bodyClass: 'is-post' }));
  addMap(p.path, p.fm.updated || p.fm.date);
}

// ---------- static pages ----------
for (const pg of pages) {
  const html = withBase(renderBody(pg.body));
  const body = `<div class="wrap article-wrap"><article class="post"><header><h1>${esc(pg.fm.title)}</h1>${pg.fm.description ? `<p class="lead">${esc(pg.fm.description)}</p>` : ''}</header><div class="prose">${html}</div></article></div>`;
  write(pg.path + 'index.html', layout({ title: pg.fm.title, desc: pg.fm.description || pg.fm.title, path: pg.path, body }));
  addMap(pg.path, pg.fm.date);
}

// ---------- listing pages ----------
const listBody = (title, intro, items) => `<div class="wrap"><header class="page-head"><span class="kicker">INDEX</span><h1>${esc(title)}</h1><p class="lead">${esc(intro)}</p></header><div class="grid">${items.map((x, i) => postCard(x, { i })).join('')}</div></div>`;
write('guides/index.html', layout({ title: '전체 글', desc: '러닝 용품 사이즈 가이드와 비교 글 전체 목록', path: '/guides/', body: listBody('전체 글', '러닝 용품 사이즈 가이드와 비교 글 전체 목록', posts) }));
addMap('/guides/', posts[0].fm.date);
for (const [k, c] of Object.entries(CATS)) {
  const items = posts.filter((x) => x.fm.category === k);
  if (!items.length || k === 'tools') continue;
  write(`category/${k}/index.html`, layout({ title: c.name, desc: c.desc, path: `/category/${k}/`, body: listBody(c.name, c.desc, items) }));
  addMap(`/category/${k}/`, items[0].fm.date);
}

// ---------- size finder tool ----------
const toolBody = withBase(fs.readFileSync(path.join(ROOT, 'content/tool-size-finder.html'), 'utf8'));
write('tools/size-finder/index.html', layout({ title: '내 치수로 브랜드별 사이즈 찾기', desc: '허리·엉덩이 치수(인치)를 넣으면 나이키 아시아핏, 룰루레몬, 데카트론 공식 사이즈표에서 해당하는 사이즈를 보여 줍니다.', path: '/tools/size-finder/', body: toolBody }));
addMap('/tools/size-finder/', posts[0].fm.date);

// ---------- home ----------
const [feat, ...rest] = posts;
const home = withBase(`<section class="hero">
  <div class="hero-img">${pic('hero', '새벽 푸른 시간, 젖은 도로를 달리는 러너의 뒷모습', { w: 1280, h: 720, eager: true })}</div>
  <div class="wrap hero-inner">
    <p class="kicker">RUNNING GEAR · SIZE CHARTS</p>
    <h1><span class="hero-en">SIZE IT<br><em>RIGHT.</em></span><span class="hero-ko">러닝 용품, 사이즈 실패 없이 고르기</span></h1>
    <p class="lead">브랜드 공식 사이즈표를 한곳에 모으고, 같은 치수가 브랜드마다 어떤 사이즈가 되는지 비교합니다.</p>
    <p class="cta"><a class="btn" href="${rel('/tools/size-finder/')}">내 치수로 사이즈 찾기 <b aria-hidden="true">→</b></a><a class="btn btn--ghost" href="${rel('/guides/')}">전체 글</a></p>
  </div>
  <div class="ticker" aria-hidden="true"><div class="ticker-track"><span>SIZE CHARTS</span><span>COMPARE BRANDS</span><span>WINTER RUNS</span><span>OFFICIAL DATA ONLY</span><span>SIZE CHARTS</span><span>COMPARE BRANDS</span><span>WINTER RUNS</span><span>OFFICIAL DATA ONLY</span></div></div>
</section>
<div class="wrap">
<section class="stats" aria-label="사이트 요약"><div><b>${posts.length}</b><span>가이드</span></div><div><b>4</b><span>브랜드 공식 사이즈표</span></div><div><b>100%</b><span>수치는 공식 출처</span></div><div><b>0</b><span>AI 대량 생성 글</span></div></section>
<section class="latest"><h2 class="section-title"><span>LATEST</span>최근 글</h2>
<div class="feature">${postCard(feat, { big: true })}</div>
<div class="grid">${rest.map((x, i) => postCard(x, { i })).join('')}</div></section>
<section class="tool-cta"><div><span class="kicker">TOOL</span><h2>허리·엉덩이 치수 → 브랜드별 사이즈</h2><p>나이키 아시아핏, 룰루레몬, 데카트론 공식표에서 해당하는 사이즈를 바로 보여 줍니다. 입력값은 서버로 보내지 않습니다.</p></div><a class="btn" href="${rel('/tools/size-finder/')}">사이즈 찾기 <b aria-hidden="true">→</b></a></section>
<section class="how"><h2 class="section-title"><span>RULES</span>이 사이트가 글을 쓰는 방식</h2><ul class="ticks"><li><strong>수치는 공식 페이지에서만</strong> 가져오고, 글마다 출처 링크와 확인일을 적습니다.</li><li><strong>같은 치수도 브랜드마다 사이즈 글자가 다릅니다.</strong> 글자보다 치수 표를 먼저 봅니다.</li><li><strong>공식 안내와 일반적인 고르는 기준을 구분</strong>해서 적습니다.</li></ul><p><a href="${rel('/editorial-policy/')}">콘텐츠 작성 원칙 전문 →</a></p></section>
</div>`);
write('index.html', layout({ title: cfg.name, desc: cfg.tagline, path: '/', body: home, bodyClass: 'is-home', jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: cfg.name, url: url('/'), inLanguage: 'ko' }] }));
addMap('/', posts[0].fm.date);

// ---------- 404, robots, sitemap, feed ----------
write('404.html', layout({ title: '페이지를 찾을 수 없어요', desc: '요청한 페이지가 없습니다.', path: '/404.html', noindex: true, body: `<div class="wrap article-wrap"><h1>페이지를 찾을 수 없어요</h1><p>주소가 바뀌었거나 삭제된 글일 수 있습니다. <a href="${rel('/guides/')}">전체 글 목록</a>에서 찾아보세요.</p></div>` }));
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${url('/sitemap.xml')}\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map((s) => `  <url><loc>${url(s.p)}</loc><lastmod>${s.lastmod}</lastmod></url>`).join('\n')}\n</urlset>\n`);
write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(cfg.name)}</title><link>${url('/')}</link><description>${esc(cfg.tagline)}</description><language>ko</language>\n${posts.map((p) => `<item><title>${esc(p.fm.title)}</title><link>${url(p.path)}</link><guid>${url(p.path)}</guid><pubDate>${new Date(p.fm.date).toUTCString()}</pubDate><description>${esc(p.fm.description)}</description></item>`).join('\n')}\n</channel></rss>\n`);

console.log(`built ${posts.length} posts, ${pages.length} pages → ${OUT} (basePath=${basePath || '/'})`);
