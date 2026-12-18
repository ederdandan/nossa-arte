/* Testes de usabilidade v2.2.1: modo simples guiado, modelos primeiro,
   barra 5+Mais, Enviar/Salvar por tarefa, alvos/fontes, toast com
   Desfazer, letras maiores, ajuda e boas-vindas. */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const http = require('http');

const DIR = __dirname;
const SHOTS = path.join(DIR, 'test-screenshots-ux');
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0; const failures = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log('  ✓', name); }
  else { failed++; failures.push(name + (detail ? ' — ' + detail : '')); console.log('  ✗ FALHOU:', name, detail); }
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon' };
let servedVersion = { version: '2.2.1', notes: 'teste' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.endsWith('version.json')) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(servedVersion));
  }
  let file = path.join(DIR, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('404');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({
    executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const errors = [];
  const watch = page => {
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
    page.on('dialog', async d => { await d.accept(d.defaultValue()); });
  };

  /* ---------- celular novo: modo simples guiado ponta a ponta ---------- */
  console.log('\n[Celular novo — modo simples]');
  const page = await browser.newPage(); watch(page);
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  await page.goto(BASE + '/index.html', { waitUntil: 'load' }); await sleep(1500);
  check('primeiro acesso abre "O que você quer fazer?"', await ev(() =>
    document.getElementById('simple-home').classList.contains('open') &&
    document.querySelectorAll('.simple-task').length >= 6));
  check('saída para editor completo visível', await ev(() => {
    const b = document.getElementById('simple-full'); const r = b.getBoundingClientRect();
    return r.height >= 44 && r.bottom <= innerHeight + 200;
  }));
  await shot('01-celular-modo-simples');

  await page.tap('[data-task="promo"]'); await sleep(900);
  const firstCard = await ev(() => {
    const c = document.querySelector('#drawer-body [data-tpl-name]');
    const r = c.getBoundingClientRect();
    const det = document.getElementById('tpl-save-details');
    return { name: c.dataset.tplName, top: r.top, bottom: r.bottom,
             inView: r.top >= 0 && r.top < innerHeight && r.bottom > 0,
             saveClosed: det && !det.open,
             cardBeforeSave: !!(c.compareDocumentPosition(det) & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  check('modelos aparecem de cara, sem rolar', firstCard.inView, JSON.stringify(firstCard));
  check('"Salvar como meu modelo" recolhido e depois da grade',
    firstCard.saveClosed && firstCard.cardBeforeSave, JSON.stringify(firstCard));
  check('barra guiada visível com os 3 passos', await ev(() =>
    document.body.classList.contains('simple-mode') &&
    getComputedStyle(document.getElementById('guided-bar')).display !== 'none' &&
    document.getElementById('guided-bar').innerText.includes('Enviar / Salvar')));
  await shot('02-celular-modelos-primeiro');

  await ev(() => document.querySelector('#drawer-body [data-tpl-name="Post Promo"]').click());
  await sleep(900);
  check('modelo aplicado no passo 1', await ev(() => document.body.innerText.includes('SUPER')));
  await page.tap('#guided-texts'); await sleep(600);
  const fields = await ev(() => document.querySelectorAll('.guided-text-input').length);
  check('passo 2: campos grandes de texto', fields >= 3, 'campos=' + fields);
  await ev(() => {
    const ta = document.querySelector('.guided-text-input');
    ta.value = 'PROMO DA LOJA'; ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(400);
  await page.tap('#guided-texts-done'); await sleep(500);
  check('texto trocado aparece na arte', await ev(() => document.body.innerText.includes('PROMO DA LOJA')));
  await shot('03-celular-guiado-arte');

  await page.tap('#guided-send'); await sleep(600);
  const exp = await ev(() => ({
    whatsapp: !!document.getElementById('exp-whatsapp'),
    saveImage: !!document.getElementById('exp-save-image'),
    savePdf: !!document.getElementById('exp-save-pdf'),
    advancedClosed: !document.getElementById('exp-advanced').open,
    pngHidden: !document.querySelector('[data-exp="png2"]').checkVisibility(),
  }));
  check('passo 3: Enviar/Salvar por tarefa, formatos recolhidos',
    exp.whatsapp && exp.saveImage && exp.savePdf && exp.advancedClosed && exp.pngHidden, JSON.stringify(exp));
  await shot('04-celular-enviar-salvar');
  await page.tap('#exp-save-image'); await sleep(2200);
  check('salvar imagem gera e avisa', await ev(() =>
    document.getElementById('toast').textContent.includes('Imagem salva') ||
    document.getElementById('modal-share').classList.contains('open')));

  /* ---------- barra 5 + Mais, alvos e fontes (editor completo) ---------- */
  console.log('\n[Barra, alvos e fontes]');
  await page.tap('#guided-full'); await sleep(900);
  if (await ev(() => document.getElementById('welcome').classList.contains('open'))) {
    await page.tap('#welcome-skip'); await sleep(400);
  }
  const tools = await ev(() => [...document.querySelectorAll('#tools .tool')]
    .filter(b => getComputedStyle(b).display !== 'none')
    .map(b => ({ label: b.innerText.trim(), h: b.getBoundingClientRect().height,
                 fs: parseFloat(getComputedStyle(b).fontSize) })));
  check('barra do celular com 5 itens visíveis + Mais nomeado',
    tools.length === 5 && tools.some(t => t.label.includes('Mais')) &&
    tools.some(t => t.label.includes('Modelos')), JSON.stringify(tools));
  check('ferramentas com alvo >=44px e fonte >=12px',
    tools.every(t => t.h >= 44 && t.fs >= 12), JSON.stringify(tools));
  const targets = await ev(() => ['btn-export', 'btn-undo', 'btn-redo', 'page-add', 'zoom-in', 'zoom-out', 'zoom-fit']
    .map(id => { const el = document.getElementById(id); const r = el.getBoundingClientRect();
      return { id, w: r.width, h: r.height, fs: parseFloat(getComputedStyle(el).fontSize) }; }));
  check('alvos principais >=44px de altura', targets.every(t => t.h >= 44), JSON.stringify(targets));
  check('fontes dos rótulos principais >=12px', targets.every(t => t.fs >= 12), JSON.stringify(targets));
  check('desfazer/refazer maiores e separados', await ev(() => {
    const a = document.getElementById('btn-undo').getBoundingClientRect();
    const b = document.getElementById('btn-redo').getBoundingClientRect();
    return a.width >= 44 && b.width >= 44 && b.left - a.right >= 2;
  }));
  await page.tap('#tool-more'); await sleep(600);
  check('Mais abre grade nomeada (Config, Tema, Atualizar, Letras, Simples)', await ev(() => {
    const t = document.getElementById('modal-more').innerText;
    return document.getElementById('modal-more').classList.contains('open') &&
      t.includes('Configurações') && t.includes('Tema') && t.includes('Atualizar o app') && t.includes('Letras maiores') && t.includes('Modo simples');
  }));
  await shot('05-celular-mais');
  await ev(() => document.querySelector('[data-close="modal-more"]').click()); await sleep(300);

  /* ---------- seleção com rótulos + excluir com Desfazer ---------- */
  console.log('\n[Seleção e excluir]');
  const center = await ev(() => {
    const n = [...document.querySelectorAll('#elements > div')].find(e => e.textContent.includes('PROMO DA LOJA'));
    const r = n.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.touchscreen.tap(center.x, center.y); await sleep(600);
  const fb = await ev(() => {
    const bar = document.getElementById('float-bar');
    const btns = [...bar.querySelectorAll('button')].filter(b => b.style.display !== 'none');
    return { visible: bar.classList.contains('visible'), labels: btns.map(b => b.textContent.trim()),
             minH: Math.min(...btns.map(b => b.getBoundingClientRect().height)) };
  });
  check('barra da seleção com rótulos de texto', fb.visible &&
    fb.labels.some(l => l.includes('Editar texto')) && fb.labels.some(l => l.includes('Fonte')) &&
    fb.labels.some(l => l.includes('Excluir')), JSON.stringify(fb));
  check('botões da seleção >=44px', fb.minH >= 44, JSON.stringify(fb));
  await shot('06-celular-selecao-rotulos');
  const before = await ev(() => document.querySelectorAll('#elements > div').length);
  await ev(() => document.querySelector('[data-fb="del"]').click()); await sleep(600);
  const toastState = await ev(() => ({
    text: document.getElementById('toast').textContent,
    hasUndo: !!document.querySelector('#toast .toast-action'),
    count: document.querySelectorAll('#elements > div').length,
  }));
  check('excluir mostra aviso com botão Desfazer', toastState.hasUndo && toastState.count === before - 1,
    JSON.stringify(toastState));
  await page.tap('#toast .toast-action'); await sleep(700);
  check('Desfazer do aviso recupera o elemento',
    await ev(() => document.querySelectorAll('#elements > div').length) === before);

  /* ---------- letras maiores + ajuda + memória do modo ---------- */
  console.log('\n[Letras, ajuda, memória]');
  await page.tap('#tool-more'); await sleep(500);
  await page.tap('#more-letters'); await sleep(500);
  const letters = await ev(() => ({
    scale: document.body.dataset.fontscale,
    toolFs: parseFloat(getComputedStyle(document.querySelector('#tools .tool')).fontSize),
  }));
  check('letras maiores aumentam a interface', letters.scale === '115' && letters.toolFs >= 14, JSON.stringify(letters));
  await ev(() => document.querySelector('[data-close="modal-more"]').click()); await sleep(300);
  await page.reload({ waitUntil: 'load' }); await sleep(1500);
  check('letras lembradas ao reabrir', await ev(() =>
    document.body.dataset.fontscale === '115'));
  await page.tap('#tool-more'); await sleep(500);
  await page.tap('#more-help'); await sleep(600);
  const help = await ev(() => ({
    open: document.getElementById('modal-help').classList.contains('open'),
    items: document.querySelectorAll('.help-item').length,
    text: document.getElementById('modal-help').innerText,
  }));
  check('ajuda "Como faço para…?" com tarefas', help.open && help.items >= 8 &&
    help.text.includes('WhatsApp') && help.text.includes('letras maiores'), 'itens=' + help.items);
  await shot('07-celular-ajuda');
  await ev(() => document.querySelector('[data-close="modal-help"]').click()); await sleep(300);

  /* ---------- v2.2.1: topo sem Tema, Atualizar no Mais, gesto no canvas ---------- */
  console.log('\n[v2.2.1 topo, atualizar e gesto]');
  check('sem botão Tema na barra (celular)', await ev(() => !document.getElementById('btn-theme')));
  const overscroll = await ev(() => ({
    workspace: getComputedStyle(document.getElementById('workspace')).overscrollBehaviorY,
    workspaceTouch: getComputedStyle(document.getElementById('workspace')).touchAction,
    drawer: getComputedStyle(document.querySelector('.drawer-body')).overscrollBehaviorY,
    simple: getComputedStyle(document.getElementById('simple-home')).overscrollBehaviorY,
  }));
  check('puxar p/ atualizar só fora do editor (canvas/painéis contêm, simples libera)',
    overscroll.workspace === 'none' && overscroll.workspaceTouch === 'none' &&
    overscroll.drawer === 'contain' && overscroll.simple === 'auto', JSON.stringify(overscroll));
  await shot('11-celular-topo-sem-tema');
  /* arrastar para baixo no canvas move a arte, não recarrega */
  const dragFrom = await ev(() => {
    window.__semRecarregar = 'vivo';
    const n = [...document.querySelectorAll('#elements > div')].find(e => e.textContent.includes('PROMO DA LOJA'));
    const r = n.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, top: n.style.top };
  });
  await page.touchscreen.touchStart(dragFrom.x, dragFrom.y);
  for (let i = 1; i <= 6; i++) { await page.touchscreen.touchMove(dragFrom.x, dragFrom.y + i * 20); await sleep(60); }
  await page.touchscreen.touchEnd(); await sleep(700);
  const dragAfter = await ev(() => {
    const n = [...document.querySelectorAll('#elements > div')].find(e => e.textContent.includes('PROMO DA LOJA'));
    return { mark: window.__semRecarregar, top: n.style.top };
  });
  check('arrastar para baixo no canvas não recarrega a página', dragAfter.mark === 'vivo', JSON.stringify(dragAfter));
  check('arrastar para baixo move o elemento', dragAfter.top !== dragFrom.top,
    dragFrom.top + ' -> ' + dragAfter.top);
  await ev(() => document.getElementById('btn-undo').click()); await sleep(500);
  /* Mais -> Atualizar o app com versão nova (mock) mostra o banner */
  servedVersion = { version: '9.9.9', notes: 'novidades de teste' };
  await page.tap('#tool-more'); await sleep(500);
  const updBox = await ev(() => {
    const b = document.getElementById('more-update'); const r = b.getBoundingClientRect();
    return { h: r.height, text: b.textContent.trim() };
  });
  check('item Atualizar o app no Mais com alvo >=44px', updBox.h >= 44 && updBox.text.includes('Atualizar o app'), JSON.stringify(updBox));
  await shot('12-celular-mais-atualizar');
  await page.tap('#more-update'); await sleep(900);
  check('Atualizar o app com versão nova mostra banner', await ev(() =>
    document.getElementById('update-banner').classList.contains('visible') &&
    document.getElementById('update-banner-txt').textContent.includes('v9.9.9')));
  await ev(() => document.getElementById('btn-update-later').click()); await sleep(300);
  /* já na mais nova: avisa e oferece recarregar salvando antes */
  servedVersion = { version: '2.2.1', notes: '' };
  await ev(() => {
    const inp = document.getElementById('project-name');
    inp.value = 'Antes de recarregar'; inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(400);
  await page.tap('#tool-more'); await sleep(500);
  await page.tap('#more-update'); await sleep(900);
  const latestDlg = await ev(() => ({
    open: document.getElementById('modal-confirm').classList.contains('open'),
    title: document.getElementById('confirm-title').textContent,
    text: document.getElementById('confirm-text').textContent,
    yes: document.getElementById('confirm-yes').textContent,
  }));
  check('já na mais nova avisa (v2.2.1) e oferece recarregar',
    latestDlg.open && latestDlg.title.includes('versão mais nova') &&
    latestDlg.text.includes('v2.2.1') && latestDlg.yes.includes('Recarregar'), JSON.stringify(latestDlg));
  await shot('13-celular-ja-na-mais-nova');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load', timeout: 15000 }).catch(() => {}),
    page.tap('#confirm-yes'),
  ]);
  await sleep(1800);
  check('recarregar mesmo assim salva antes e volta', page.url().includes('atualizado=2.2.1') &&
    await ev(() => document.getElementById('project-name').value === 'Antes de recarregar'), page.url());

  /* ---------- boas-vindas + editor completo lembrado ---------- */
  console.log('\n[Boas-vindas]');
  const ctx = await browser.createBrowserContext();
  const p2 = await ctx.newPage(); watch(p2);
  await p2.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await p2.goto(BASE + '/index.html', { waitUntil: 'load' }); await sleep(1500);
  await p2.tap('#simple-full'); await sleep(900);
  check('boas-vindas em balões na primeira abertura', await p2.evaluate(() =>
    document.getElementById('welcome').classList.contains('open')));
  await p2.screenshot({ path: path.join(SHOTS, '08-celular-boas-vindas.png') });
  await p2.tap('#welcome-next'); await sleep(300);
  await p2.tap('#welcome-next'); await sleep(300);
  await p2.tap('#welcome-next'); await sleep(500);
  check('balões terminam e não voltam', await p2.evaluate(() =>
    !document.getElementById('welcome').classList.contains('open')));
  await p2.reload({ waitUntil: 'load' }); await sleep(1500);
  check('editor completo lembrado, sem repetir boas-vindas', await p2.evaluate(() =>
    !document.getElementById('simple-home').classList.contains('open') &&
    !document.getElementById('welcome').classList.contains('open') &&
    !document.body.classList.contains('simple-mode')));
  await ctx.close();

  /* ---------- PC novo: simples, completo recolhido, volta ao simples ---------- */
  console.log('\n[PC]');
  const ctx2 = await browser.createBrowserContext();
  const p3 = await ctx2.newPage(); watch(p3);
  await p3.setViewport({ width: 1440, height: 900 });
  await p3.goto(BASE + '/index.html', { waitUntil: 'load' }); await sleep(1600);
  check('PC novo também cai no modo simples', await p3.evaluate(() =>
    document.getElementById('simple-home').classList.contains('open')));
  await p3.screenshot({ path: path.join(SHOTS, '09-pc-modo-simples.png') });
  await p3.click('#simple-full'); await sleep(900);
  await p3.evaluate(() => document.getElementById('welcome-skip').click()); await sleep(400);
  check('PC completo na primeira vez com propriedades recolhidas', await p3.evaluate(() =>
    getComputedStyle(document.getElementById('props')).display === 'none' &&
    getComputedStyle(document.getElementById('tools')).display !== 'none'));
  await p3.evaluate(() => document.querySelector('[data-panel="config"]').click()); await sleep(700);
  check('Config com letras, modo e ajuda', await p3.evaluate(() => {
    const t = document.getElementById('drawer-body').innerText;
    return t.includes('Letras enormes') && t.includes('Modo simples') && t.includes('Como faço para');
  }));
  await p3.screenshot({ path: path.join(SHOTS, '10-pc-config-facilidade.png') });
  await p3.evaluate(() => document.getElementById('cfg-simple').click()); await sleep(700);
  check('volta ao modo simples pelo Config', await p3.evaluate(() =>
    document.getElementById('simple-home').classList.contains('open')));
  await ctx2.close();

  check('zero erros de console/página/HTTP', errors.length === 0, errors.slice(0, 4).join(' | '));
  await browser.close(); server.close();
  console.log(`\nRESULTADO UX: ${passed} passaram, ${failed} falharam`);
  if (failures.length) console.log('Falhas:\n- ' + failures.join('\n- '));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
