/* Testes dos temas do editor (v2.2.1): 15 temas, tema fora da barra
   (Mais -> Tema / Configurações),
   prévia de cores, contraste calculado, persistência e primeiro acesso
   seguindo o claro/escuro do aparelho. */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const http = require('http');

const DIR = __dirname;
const SHOTS = path.join(DIR, 'test-screenshots-themes');
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0; const failures = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log('  ✓', name); }
  else { failed++; failures.push(name + (detail ? ' — ' + detail : '')); console.log('  ✗ FALHOU:', name, detail); }
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.endsWith('version.json')) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ version: '2.2.1', notes: 'teste' }));
  }
  let file = path.join(DIR, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('404');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const OLD = ['dark-studio', 'light-paper', 'midnight-indigo', 'emerald-pro', 'solar-warm', 'cyber-neon', 'minimal-cream'];
const NEW = ['rosa-suave', 'verde-menta', 'lavanda', 'areia', 'oceano', 'grafite', 'por-do-sol', 'uva'];

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({
    executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const theme = () => ev(() => document.documentElement.getAttribute('data-theme'));
  await page.evaluateOnNewDocument(() => { try { if (!localStorage.getItem('nossa-arte-ui')) localStorage.setItem('nossa-arte-ui', JSON.stringify({mode:'full',welcomed:true,propsOpen:true,panelW:312,propsW:288,snap:true})); } catch(e){} });

  /* ---------- celular 390x844: sem botão Tema na barra, via Mais ---------- */
  console.log('\n[Celular 390x844]');
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/index.html', { waitUntil: 'load' });
  await sleep(1400);
  const topBox = await ev(() => {
    const exp = document.getElementById('btn-export').getBoundingClientRect();
    const name = document.getElementById('project-name').getBoundingClientRect();
    return { hasThemeBtn: !!document.getElementById('btn-theme'),
             topbarText: document.querySelector('.topbar').innerText,
             exportVisible: exp.width > 0 && exp.right <= innerWidth, nameW: name.width };
  });
  check('sem botão Tema na barra do celular', !topBox.hasThemeBtn, JSON.stringify(topBox));
  check('topo com respiro: Enviar visível e nome com espaço', topBox.exportVisible && topBox.nameW >= 80, JSON.stringify(topBox));
  check('sem rolagem horizontal no celular', await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await shot('01-celular-topo-sem-tema');

  await page.tap('#tool-more'); await sleep(500);
  const moreBox = await ev(() => {
    const t = document.getElementById('more-theme').getBoundingClientRect();
    const u = document.getElementById('more-update').getBoundingClientRect();
    return { open: document.getElementById('modal-more').classList.contains('open'),
             themeH: t.height, updateH: u.height,
             updateText: document.getElementById('more-update').textContent.trim() };
  });
  check('Mais tem Tema e Atualizar o app com alvo >=44px',
    moreBox.open && moreBox.themeH >= 44 && moreBox.updateH >= 44 && moreBox.updateText.includes('Atualizar o app'),
    JSON.stringify(moreBox));
  await shot('01b-celular-mais-tema-atualizar');
  await page.tap('#more-theme'); await sleep(500);
  check('Mais -> Tema abre o seletor de temas', await ev(() =>
    document.getElementById('modal-themes').classList.contains('open')));
  const cards = await ev(() => [...document.querySelectorAll('#theme-grid .theme-card')].map(b => ({
    id: b.dataset.theme, name: b.querySelector('.theme-name').textContent,
    swatches: b.querySelectorAll('.theme-swatches i').length,
    active: b.classList.contains('active'), pressed: b.getAttribute('aria-pressed'),
  })));
  check('total de temas >= 14 (são 15)', cards.length === 15, 'total=' + cards.length);
  check('7 temas antigos continuam na lista', OLD.every(id => cards.some(c => c.id === id)),
    JSON.stringify(cards.map(c => c.id)));
  check('8 temas novos na lista', NEW.every(id => cards.some(c => c.id === id)));
  check('cada tema tem prévia com 4 cores', cards.every(c => c.swatches === 4));
  check('tema atual marcado no seletor', cards.filter(c => c.active && c.pressed === 'true').length === 1,
    JSON.stringify(cards.filter(c => c.active)));
  await shot('02-celular-seletor-temas');

  /* troca para cada tema novo pelo seletor, sem erro e sem perder a arte */
  const projBefore = await ev(() => document.getElementById('project-name').value);
  for (const id of NEW) {
    await ev(id => document.querySelector(`#theme-grid .theme-card[data-theme="${id}"]`).click(), id);
    await sleep(220);
    const now = await theme();
    const marked = await ev(id => {
      const b = document.querySelector(`#theme-grid .theme-card[data-theme="${id}"]`);
      return b.classList.contains('active') && b.getAttribute('aria-pressed') === 'true';
    }, id);
    check(`troca para ${id} na hora e marca no seletor`, now === id && marked, 'atual=' + now);
  }
  check('trocar de tema não mexe no projeto', await ev(() => document.getElementById('project-name').value) === projBefore);
  await ev(() => document.querySelector('#modal-themes .modal-close').click()); await sleep(300);
  await shot('03-celular-tema-uva');

  /* persistência: recarrega e continua no último tema escolhido (uva) */
  await page.reload({ waitUntil: 'load' }); await sleep(1300);
  check('tema persiste após recarregar', await theme() === 'uva', 'atual=' + await theme());
  check('meta theme-color acompanha o tema', await ev(() =>
    document.querySelector('meta[name="theme-color"]').content ===
    getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()));

  /* ---------- contraste calculado de todos os temas ---------- */
  console.log('\n[Contraste]');
  const contrast = await ev(ids => {
    const parse = c => {
      c = c.trim();
      if (c.startsWith('#')) {
        if (c.length === 4) c = '#' + [...c.slice(1)].map(x => x + x).join('');
        return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
      }
      const m = c.match(/[\d.]+/g).map(Number); return m.slice(0, 3);
    };
    const lum = rgb => {
      const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
    };
    const ratio = (a, b) => { const [hi, lo] = [lum(parse(a)), lum(parse(b))].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    return ids.map(id => {
      document.documentElement.setAttribute('data-theme', id);
      const cs = getComputedStyle(document.documentElement);
      const v = n => cs.getPropertyValue(n).trim();
      return { id,
        textBg: ratio(v('--text'), v('--bg')), textPanel: ratio(v('--text'), v('--panel')),
        textPanel2: ratio(v('--text'), v('--panel2')), mutedPanel: ratio(v('--muted'), v('--panel')),
        onAccent: ratio(v('--on-accent'), v('--accent')) };
    });
  }, [...OLD, ...NEW]);
  for (const c of contrast) {
    const min = Math.min(c.textBg, c.textPanel, c.textPanel2);
    check(`contraste texto principal ${c.id} >= 4.5`, min >= 4.5,
      `bg=${c.textBg.toFixed(2)} panel=${c.textPanel.toFixed(2)} panel2=${c.textPanel2.toFixed(2)}`);
    check(`contraste texto secundário ${c.id} >= 4.5`, c.mutedPanel >= 4.5, c.mutedPanel.toFixed(2));
  }
  const newOnAccent = contrast.filter(c => NEW.includes(c.id));
  check('texto sobre o destaque legível nos temas novos (>= 4.5)',
    newOnAccent.every(c => c.onAccent >= 4.5),
    JSON.stringify(newOnAccent.map(c => c.id + '=' + c.onAccent.toFixed(2))));

  /* ---------- PC 1440x900 ---------- */
  console.log('\n[PC 1440x900]');
  await page.setViewport({ width: 1440, height: 900, isMobile: false, hasTouch: false });
  await page.reload({ waitUntil: 'load' }); await sleep(1400);
  check('tema escolhido continua no PC', await theme() === 'uva', 'atual=' + await theme());
  const pcTop = await ev(() => ({
    hasThemeBtn: !!document.getElementById('btn-theme'),
    exportVisible: document.getElementById('btn-export').getBoundingClientRect().right <= innerWidth,
  }));
  check('sem botão Tema na barra do PC', !pcTop.hasThemeBtn && pcTop.exportVisible, JSON.stringify(pcTop));
  await ev(() => openThemes()); await sleep(500);
  await shot('04-pc-seletor-temas');
  await ev(() => document.querySelector('#theme-grid .theme-card[data-theme="rosa-suave"]').click());
  await sleep(400);
  await ev(() => document.querySelector('#modal-themes .modal-close').click()); await sleep(300);
  await shot('05-pc-tema-rosa-suave');
  check('PC trocou para Rosa Suave', await theme() === 'rosa-suave');

  /* Config também tem a grade com prévia */
  await ev(() => document.querySelector('[data-panel="config"]').click()); await sleep(600);
  const cfgCards = await ev(() => document.querySelectorAll('#drawer-body .theme-card').length);
  check('Config mostra a grade de temas com prévia', cfgCards === 15, 'cards=' + cfgCards);
  await ev(() => [...document.querySelectorAll('#drawer-body .theme-card')]
    .find(b => b.dataset.theme === 'oceano').click());
  await sleep(400);
  check('troca pela grade do Config funciona', await theme() === 'oceano');
  await shot('06-pc-tema-oceano-config');

  /* ---------- primeiro acesso segue o aparelho ---------- */
  console.log('\n[Primeiro acesso]');
  const ctx = await browser.createBrowserContext();
  const p2 = await ctx.newPage();
  p2.on('pageerror', e => errors.push('pageerror p2: ' + e.message));
  await p2.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await p2.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await p2.goto(BASE + '/index.html', { waitUntil: 'load' }); await sleep(1400);
  check('primeiro acesso com aparelho claro abre em tema claro',
    await p2.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'light-paper');
  /* escolha da pessoa vence a preferência do aparelho */
  await p2.evaluate(() => { openThemes(); });
  await sleep(400);
  await p2.evaluate(() => document.querySelector('#theme-grid .theme-card[data-theme="grafite"]').click());
  await sleep(400);
  await p2.reload({ waitUntil: 'load' }); await sleep(1300);
  check('escolha da pessoa vence o claro do aparelho',
    await p2.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'grafite');
  await ctx.close();

  const ctx2 = await browser.createBrowserContext();
  const p3 = await ctx2.newPage();
  await p3.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await p3.goto(BASE + '/index.html', { waitUntil: 'load' }); await sleep(1400);
  check('primeiro acesso com aparelho escuro abre em tema escuro',
    await p3.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'dark-studio');
  await ctx2.close();

  check('zero erros de console/página/HTTP', errors.length === 0, errors.slice(0, 4).join(' | '));

  await browser.close(); server.close();
  console.log(`\nRESULTADO temas: ${passed} passaram, ${failed} falharam`);
  if (failures.length) console.log('Falhas:\n- ' + failures.join('\n- '));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
