/* Testes do modo PC (ferramentas consolidadas) + melhorias extras v2.1. */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const http = require('http');

const DIR = __dirname;
const SHOTS = path.join(DIR, 'test-screenshots-pc');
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
const MOCK_FS = () => {
  window.__mockFiles = new Map();
  const makeFileHandle = name => ({
    kind: 'file', name,
    async getFile() { return new File([window.__mockFiles.get(name) || ''], name, { type: 'application/json' }); },
    async createWritable() {
      let buf = '';
      return { async write(d) { buf += typeof d === 'string' ? d : await new Response(d).text(); },
               async close() { window.__mockFiles.set(name, buf); } };
    },
  });
  window.__mockDir = {
    kind: 'directory', name: 'MinhaPasta',
    async queryPermission() { return 'granted'; },
    async requestPermission() { return 'granted'; },
    async getFileHandle(name, opts) {
      if (!window.__mockFiles.has(name)) {
        if (opts && opts.create) window.__mockFiles.set(name, '');
        else throw new Error('não existe');
      }
      return makeFileHandle(name);
    },
    async *values() { for (const n of window.__mockFiles.keys()) yield makeFileHandle(n); },
  };
  window.showDirectoryPicker = async () => window.__mockDir;
};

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
  let dialogAnswer = null;
  page.on('dialog', async d => { await d.accept(dialogAnswer ?? d.defaultValue()); dialogAnswer = null; });
  await page.evaluateOnNewDocument(MOCK_FS);
  await page.evaluateOnNewDocument(() => { try { if (!localStorage.getItem('nossa-arte-ui')) localStorage.setItem('nossa-arte-ui', JSON.stringify({mode:'full',welcomed:true,propsOpen:true,panelW:312,propsW:288,snap:true})); } catch(e){} });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const rect = sel => ev(sel => {
    const el = document.querySelector(sel); if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2,
             display: getComputedStyle(el).display };
  }, sel);
  const elCount = () => ev(() => document.querySelectorAll('.el-node').length);
  const pickEl = () => ev(() => {
    const ws = document.getElementById('workspace').getBoundingClientRect();
    const nodes = [...document.querySelectorAll('.el-node')]
      .map(n => ({ n, r: n.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 30 && r.height > 18 &&
        r.x + r.width / 2 > ws.x + 20 && r.x + r.width / 2 < ws.x + ws.width - 20 &&
        r.y + r.height / 2 > ws.y + 30 && r.y + r.height / 2 < ws.y + ws.height - 30)
      .sort((a, b) => (a.r.width * a.r.height) - (b.r.width * b.r.height));
    const t = nodes[0]; if (!t) return null;
    return { x: t.r.x + t.r.width / 2, y: t.r.y + t.r.height / 2 };
  });

  console.log('\n[PC-1] Layout consolidado 1440x900');
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE + '/index.html', { waitUntil: 'load' }); await sleep(1700);
  await ev(() => document.querySelector('[data-panel="modelos"]').click()); await sleep(900);
  const tools = await rect('#tools'), drawer = await rect('#drawer'),
        props = await rect('#props'), wsR = await rect('#workspace'),
        pages = await rect('.pages-bar'), top = await rect('.topbar');
  check('trilho à esquerda com rótulos', tools.x === 0 && tools.w >= 70 &&
    await ev(() => document.querySelector('#tools').innerText.includes('Modelos')));
  check('painel da ferramenta ao lado do trilho, sem cobrir a arte',
    drawer.x >= 70 && drawer.x < 90 && drawer.x + drawer.w <= wsR.x + 2, JSON.stringify({ drawer, wsR }));
  check('propriedades persistentes à direita', props.display !== 'none' && props.x > 1100, JSON.stringify(props));
  check('arte no centro entre painéis', wsR.x > drawer.x + drawer.w - 2 && wsR.x + wsR.w <= props.x + 2);
  check('páginas embaixo da arte', pages.y > wsR.y + wsR.h - 2 && Math.abs(pages.x - wsR.x) < 3);
  check('topo com pasta, ajuda, propriedades e exportar',
    await ev(() => ['btn-folder', 'btn-help', 'btn-props-toggle', 'btn-export']
      .every(id => getComputedStyle(document.getElementById(id)).display !== 'none')));
  check('zoom/grade/encaixe/réguas no canto da arte',
    await ev(() => ['zoom-pct', 'btn-grid', 'btn-snap', 'btn-rulers']
      .every(id => !!document.getElementById(id))));
  const art = await rect('#artboard');
  check('arte centrada na área livre', Math.abs(art.cx - wsR.cx) < 90, JSON.stringify({ art, wsR }));
  await shot('01-pc-1440-modelos');

  console.log('\n[PC-2] Modelo, favoritos e recentes');
  await ev(() => document.querySelector('#drawer-body [data-tpl-name]').click()); await sleep(900);
  check('modelo aplicado gera elementos', await elCount() >= 3, 'n=' + await elCount());
  await ev(() => document.querySelector('[data-panel="modelos"]').click()); await sleep(800);
  check('recentes aparece após usar modelo',
    await ev(() => document.getElementById('drawer-body').innerText.includes('Recentes')));
  await ev(() => document.querySelector('#drawer-body .fav-star').click()); await sleep(700);
  check('favoritar modelo cria categoria Favoritos',
    await ev(() => document.getElementById('drawer-body').innerText.includes('Favoritos')));
  await ev(() => document.getElementById('drawer-close').click()); await sleep(500);

  console.log('\n[PC-3] Seleção, barra flutuante, grupo, menu de contexto, Alt+arrastar, marquee');
  await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control');
  await sleep(300);
  check('Ctrl+A seleciona tudo + barra flutuante visível',
    await ev(() => document.getElementById('float-bar').classList.contains('visible') &&
      /elementos/.test(document.getElementById('props-title').textContent)));
  await page.keyboard.down('Control'); await page.keyboard.press('g'); await page.keyboard.up('Control');
  await sleep(300);
  check('Ctrl+G agrupa (histórico nomeado)',
    await ev(() => document.getElementById('btn-undo').title.includes('agrupar')));
  const before = await ev(() => [...document.querySelectorAll('.el-node')].slice(0, 3)
    .map(n => Math.round(n.getBoundingClientRect().x)));
  const p1 = await pickEl();
  await page.mouse.move(p1.x, p1.y); await page.mouse.down();
  await page.mouse.move(p1.x + 70, p1.y + 40, { steps: 8 }); await page.mouse.up();
  await sleep(400);
  const after = await ev(() => [...document.querySelectorAll('.el-node')].slice(0, 3)
    .map(n => Math.round(n.getBoundingClientRect().x)));
  check('grupo move junto ao arrastar', after.every((x, i) => Math.abs(x - before[i]) > 30),
    JSON.stringify({ before, after }));
  check('desfazer nomeia a ação (mover)',
    await ev(() => document.getElementById('btn-undo').title.includes('mover')));

  const countBeforeCtx = await elCount();
  const p2 = await pickEl();
  await page.mouse.click(p2.x, p2.y, { button: 'right' }); await sleep(400);
  check('botão direito abre menu de contexto',
    await ev(() => document.getElementById('ctx-menu').classList.contains('open') &&
      document.getElementById('ctx-menu').innerText.includes('Duplicar')));
  await shot('02-pc-menu-contexto');
  await ev(() => [...document.querySelectorAll('#ctx-menu button')]
    .find(b => b.textContent.includes('Duplicar')).click());
  await sleep(400);
  check('menu Duplicar duplica a seleção', await elCount() > countBeforeCtx,
    countBeforeCtx + ' -> ' + await elCount());

  const countBeforeAlt = await elCount();
  const p3 = await pickEl();
  await page.mouse.move(p3.x, p3.y);
  await page.keyboard.down('Alt');
  await page.mouse.down();
  await page.mouse.move(p3.x + 90, p3.y + 60, { steps: 8 });
  await page.mouse.up(); await page.keyboard.up('Alt');
  await sleep(400);
  check('Alt+arrastar duplica', await elCount() > countBeforeAlt,
    countBeforeAlt + ' -> ' + await elCount());

  await page.keyboard.press('Escape'); await sleep(250);
  const ws2 = await rect('#workspace');
  await page.mouse.move(ws2.x + 14, ws2.y + 14); await page.mouse.down();
  await page.mouse.move(ws2.cx + 60, ws2.cy + 60, { steps: 10 }); await page.mouse.up();
  await sleep(400);
  check('marquee seleciona vários', await ev(() =>
    /elementos/.test(document.getElementById('props-title').textContent) ||
    document.getElementById('selection').classList.contains('visible')));
  await shot('03-pc-selecao');

  console.log('\n[PC-4] Ctrl+S salva na pasta, atalhos e ajuda');
  await ev(() => document.getElementById('btn-folder').click()); await sleep(900);
  check('botão Pasta do topo escolhe e grava', await ev(() => window.__mockFiles.size >= 1));
  await ev(() => window.__mockFiles.clear());
  await page.keyboard.down('Control'); await page.keyboard.press('s'); await page.keyboard.up('Control');
  await sleep(900);
  check('Ctrl+S grava na pasta (mock registra escrita)', await ev(() => window.__mockFiles.size >= 1));
  check('Ctrl+S confirma visualmente', await ev(() =>
    /Salvo/.test(document.getElementById('save-status').textContent)));
  await page.keyboard.down('Control'); await page.keyboard.press('1'); await page.keyboard.up('Control');
  await sleep(300);
  check('Ctrl+1 = zoom 100%', await ev(() => document.getElementById('zoom-pct').textContent === '100%'));
  await page.keyboard.down('Control'); await page.keyboard.press('0'); await page.keyboard.up('Control');
  await sleep(300);
  check('Ctrl+0 ajusta (sai dos 100%)', await ev(() => document.getElementById('zoom-pct').textContent !== '100%'));
  await page.keyboard.press('?'); await sleep(350);
  check('? abre ajuda (tarefas + atalhos)', await ev(() =>
    document.getElementById('modal-help').classList.contains('open') &&
    document.getElementById('modal-help').textContent.includes('Ctrl+S')));
  await shot('04-pc-ajuda-atalhos');
  await page.keyboard.press('Escape'); await sleep(250);

  console.log('\n[PC-5] Réguas, painel recolhível/redimensionável com memória');
  await ev(() => document.getElementById('btn-rulers').click()); await sleep(500);
  check('réguas ligam e mostram números', await ev(() =>
    document.body.classList.contains('show-rulers') &&
    document.getElementById('ruler-x').innerText.trim().length > 0));
  await shot('05-pc-reguas');
  await ev(() => document.querySelector('[data-panel="elementos"]').click()); await sleep(600);
  const wBefore = (await rect('#drawer')).w;
  const handle = await rect('#drawer-resize');
  await page.mouse.move(handle.cx, handle.cy); await page.mouse.down();
  await page.mouse.move(handle.cx + 70, handle.cy, { steps: 6 }); await page.mouse.up();
  await sleep(500);
  const wAfter = (await rect('#drawer')).w;
  check('painel redimensionável arrastando a borda', wAfter > wBefore + 40, wBefore + ' -> ' + wAfter);
  await page.reload({ waitUntil: 'load' }); await sleep(1700);
  const wReload = await rect('#drawer');
  check('painel e largura lembrados após recarregar',
    wReload.display !== 'none' && Math.abs(wReload.w - wAfter) < 6, JSON.stringify({ wAfter, wReload }));
  await ev(() => document.getElementById('props-close').click()); await sleep(500);
  check('propriedades recolhem', await ev(() =>
    getComputedStyle(document.getElementById('props')).display === 'none'));
  await page.reload({ waitUntil: 'load' }); await sleep(1700);
  check('recolhimento lembrado após recarregar', await ev(() =>
    getComputedStyle(document.getElementById('props')).display === 'none'));
  await ev(() => document.getElementById('btn-props-toggle').click()); await sleep(500);
  check('propriedades reabrem pelo topo', await ev(() =>
    getComputedStyle(document.getElementById('props')).display !== 'none'));
  await ev(() => document.getElementById('drawer-close').click()); await sleep(400);

  console.log('\n[PC-6] Páginas: adicionar, reordenar, renomear');
  const thumbs0 = await ev(() => document.querySelectorAll('.page-thumb').length);
  await ev(() => document.getElementById('page-add').click()); await sleep(600);
  check('página adicionada', await ev(() => document.querySelectorAll('.page-thumb').length) === thumbs0 + 1);
  dialogAnswer = 'Capa nova';
  await ev(() => {
    const t = document.querySelectorAll('.page-thumb');
    t[t.length - 1].dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  });
  await sleep(500);
  check('dois cliques renomeiam a página', await ev(() =>
    document.getElementById('pages-list').innerText.includes('Capa nova')));
  await ev(() => document.getElementById('page-left').click()); await sleep(500);
  check('botão ◀ reordena a página', await ev(() => {
    const labels = [...document.querySelectorAll('.page-thumb')].map(t => t.innerText);
    return labels.findIndex(l => l.includes('Capa nova')) === labels.length - 2;
  }));

  console.log('\n[PC-7] Cores da marca, paleta da imagem, exportar perfil com data');
  await ev(() => document.querySelector('[data-panel="marca"]').click()); await sleep(600);
  check('botão aplicar minhas cores existe', await ev(() =>
    document.getElementById('drawer-body').innerText.includes('Aplicar minhas cores')));
  await ev(() => [...document.querySelectorAll('#drawer-body button')]
    .find(b => b.textContent.includes('Aplicar minhas cores')).click());
  await sleep(500);
  check('aplicar minhas cores confirma', await ev(() =>
    document.getElementById('toast').textContent.includes('Suas cores aplicadas')));
  // imagem de teste (vermelho/azul) gerada na hora
  const imgPath = path.join(SHOTS, 'foto-teste.png');
  const b64 = await ev(() => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 200;
    const x = c.getContext('2d');
    x.fillStyle = '#dc2626'; x.fillRect(0, 0, 100, 200);
    x.fillStyle = '#2563eb'; x.fillRect(100, 0, 100, 200);
    return c.toDataURL('image/png').split(',')[1];
  });
  fs.writeFileSync(imgPath, Buffer.from(b64, 'base64'));
  const input = await page.$('#image-input');
  await input.uploadFile(imgPath); await sleep(900);
  await ev(() => document.querySelector('[data-panel="imagem"]').click()); await sleep(600);
  await ev(() => [...document.querySelectorAll('#drawer-body button')]
    .find(b => b.textContent.includes('Cores da imagem')).click());
  await sleep(700);
  const palInfo = await ev(() => ({
    txt: document.getElementById('drawer-body').innerText.slice(0, 200),
    sw: document.querySelectorAll('#drawer-body .recent-row .swatch').length,
    allSw: document.querySelectorAll('#drawer-body .swatch').length,
  }));
  check('paleta extraída da imagem aparece',
    palInfo.txt.toLowerCase().includes('cores da imagem') && palInfo.sw >= 2,
    JSON.stringify(palInfo));
  await shot('06-pc-paleta-imagem');
  await ev(() => document.getElementById('drawer-close').click()); await sleep(300);
  await ev(() => document.getElementById('btn-export').click()); await sleep(400);
  await ev(() => document.querySelector('[data-exp="profile"]').click()); await sleep(1200);
  const shareInfo = await ev(() => document.getElementById('share-info').textContent);
  check('exportar perfil gera PNG com data no nome',
    /_\d{4}-\d{2}-\d{2}.*\.png/.test(shareInfo), shareInfo);
  check('prévia do perfil é 1080x1080', await ev(() => {
    const i = document.getElementById('share-preview');
    return i.naturalWidth === 1080 && i.naturalHeight === 1080;
  }));
  await ev(() => document.getElementById('modal-share').classList.remove('open'));

  console.log('\n[PC-8] 1920x1080, 1024 e zoom 200% (largura CSS equivalente)');
  await page.setViewport({ width: 1920, height: 1080 }); await sleep(700);
  await ev(() => document.querySelector('[data-panel="modelos"]').click()); await sleep(700);
  const wsBig = await rect('#workspace'), propsBig = await rect('#props');
  check('1920: arte com respiro, sem esticar painéis',
    wsBig.w > 900 && propsBig.w < 340, JSON.stringify({ wsBig, propsBig }));
  await shot('07-pc-1920');
  await page.setViewport({ width: 1024, height: 768 }); await sleep(700);
  const ws1024 = await rect('#workspace');
  check('1024: sem rolagem horizontal e arte utilizável',
    await ev(() => document.documentElement.scrollWidth <= 1025) && ws1024.w > 240,
    JSON.stringify(ws1024));
  await shot('08-pc-1024');
  await page.setViewport({ width: 720, height: 450 }); await sleep(700);
  check('zoom 200% (720 CSS px): sem sobreposição/rolagem horizontal',
    await ev(() => document.documentElement.scrollWidth <= 721 &&
      getComputedStyle(document.getElementById('props')).display === 'none'));
  await shot('09-zoom200');

  console.log('\n[PC-9] Celular 390x844 sem regressão');
  const mob = await browser.newPage();
  mob.on('dialog', async d => { await d.accept(d.defaultValue()); });
  await mob.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await mob.goto(BASE + '/index.html', { waitUntil: 'load' }); await sleep(1600);
  check('celular: propriedades ocultas, ferramentas embaixo, sem rolagem horizontal',
    await mob.evaluate(() => {
      const tools = document.getElementById('tools').getBoundingClientRect();
      return getComputedStyle(document.getElementById('props')).display === 'none' &&
        tools.y > 700 && document.documentElement.scrollWidth <= 391;
    }));
  await mob.evaluate(() => document.querySelector('[data-panel="modelos"]').click()); await sleep(900);
  check('celular: modelos abrem como gaveta inferior', await mob.evaluate(() => {
    const d = document.getElementById('drawer').getBoundingClientRect();
    return d.y > 100 && d.y < 400 && d.width >= 388;
  }));
  await mob.screenshot({ path: path.join(SHOTS, '10-celular.png') });

  const realErrors = errors.filter(e => !e.includes('favicon.ico'));
  check('sem erros de console/pageerror/HTTP', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
  console.log(`\nRESULTADO PC: ${passed} passaram, ${failed} falharam`);
  if (failures.length) console.log('Falhas:\n - ' + failures.join('\n - '));
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
