/* Teste como usuário final do simulador v2 — celular + desktop, screenshots em test-screenshots/ */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const SHOTS = path.join(DIR, 'test-screenshots');
const DL = path.join(DIR, 'test-downloads');
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });
const FILE = 'file://' + path.join(DIR, 'index.html');
const sleep = ms => new Promise(r => setTimeout(r, ms));

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log('  ✓', name); }
  else { failed++; failures.push(name + (detail ? ' — ' + detail : '')); console.log('  ✗ FALHOU:', name, detail); }
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();
  const consoleErrors = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => consoleErrors.push('pageerror: ' + e.message));
  page.on('dialog', async d => { consoleErrors.push('dialog inesperado: ' + d.message()); await d.dismiss(); });
  const cdp = await page.createCDPSession();
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await page.evaluateOnNewDocument(() => { try { if (!localStorage.getItem('nossa-arte-ui')) localStorage.setItem('nossa-arte-ui', JSON.stringify({mode:'full',welcomed:true,propsOpen:true,panelW:312,propsW:288,snap:true})); } catch(e){} });

  const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const eval_ = (fn, ...a) => page.evaluate(fn, ...a);
  const waitSaved = () => page.waitForFunction(
    () => document.getElementById('save-status').textContent.includes('Salvo'), { timeout: 8000 }).catch(() => {});
  const idbProjects = () => eval_(() => new Promise(res => {
    const r = indexedDB.open('canvas-studio-v2');
    r.onsuccess = () => {
      const q = r.result.transaction('projects').objectStore('projects').getAll();
      q.onsuccess = () => res(q.result.map(p => ({
        id: p.id, name: p.name, pages: p.pages.length,
        texts: p.pages.flatMap(pg => pg.elements.filter(e => e.type === 'text').map(e => e.text)),
        elements: p.pages.map(pg => pg.elements.length),
        drawings: p.pages.map(pg => pg.drawings.length),
        opacities: p.pages.flatMap(pg => pg.elements.map(e => e.opacity)),
      })));
      q.onerror = () => res([]);
    };
    r.onerror = () => res([]);
  }));
  const elCount = () => eval_(() => document.querySelectorAll('#elements > div').length);
  const bodyHas = t => eval_(t => document.body.innerText.includes(t), t);
  async function clickPanel(id) {
    await eval_(id => document.querySelector(`[data-panel="${id}"]`).click(), id);
    await sleep(350);
  }
  async function clickElementByText(txt, yFrac = 0.5) {
    const box = await eval_((txt, yFrac) => {
      const n = [...document.querySelectorAll('#elements > div')].find(e => e.textContent.includes(txt));
      if (!n) return null;
      const r = n.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height * yFrac };
    }, txt, yFrac);
    if (!box) throw new Error('elemento não encontrado: ' + txt);
    await page.mouse.click(box.x, box.y);
    await sleep(250);
  }
  async function exportAndPreview(kind) {
    await page.click('#btn-export'); await sleep(300);
    await eval_(k => document.querySelector(`[data-exp="${k}"]`).click(), kind);
    await page.waitForFunction(() => document.getElementById('modal-share').classList.contains('open'), { timeout: 15000 });
    await sleep(300);
    const src = await eval_(() => document.getElementById('share-preview').src);
    const info = await eval_(() => document.getElementById('share-info').textContent);
    return { src, info };
  }
  async function closeShare() {
    await eval_(() => document.querySelector('[data-close="modal-share"]').click());
    await sleep(200);
  }
  async function exportDownload(kind) {
    const before = new Set(fs.readdirSync(DL));
    await page.click('#btn-export'); await sleep(300);
    await eval_(k => document.querySelector(`[data-exp="${k}"]`).click(), kind);
    await page.waitForFunction(() => document.getElementById('modal-share').classList.contains('open'), { timeout: 15000 });
    await sleep(200);
    await page.click('#share-download');
    for (let i = 0; i < 50; i++) {
      await sleep(200);
      const news = fs.readdirSync(DL).filter(f => !before.has(f) && !f.endsWith('.crdownload'));
      if (news.length) { await closeShare(); return path.join(DL, news[0]); }
    }
    throw new Error('download não chegou: ' + kind);
  }
  const samplePixels = (src, points) => eval_(async (src, points) => {
    const img = new Image(); await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = src; });
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    return points.map(([px, py]) => [...x.getImageData(px, py, 1, 1).data]);
  }, src, points);

  /* ============ CELULAR ============ */
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  console.log('\n[1] Primeiro acesso + modelo + recarregar sem duplicar');
  await page.goto(FILE, { waitUntil: 'load' }); await sleep(900);
  await shot('01-celular-primeiro-acesso');
  check('dica de estado vazio visível', await eval_(() => document.getElementById('empty-hint').classList.contains('visible')));
  check('prancheta vazia no primeiro acesso', (await elCount()) === 0);
  check('nome Nossa Arte aplicado (marca N, sem Canvas Studio)', await eval_(() =>
    document.title.includes('Nossa Arte') && document.querySelector('.brand').textContent.trim() === 'N' &&
    !document.body.innerText.includes('Canvas Studio')));
  check('botão Enviar visível no celular', await eval_(() => {
    const r = document.getElementById('btn-export').getBoundingClientRect();
    return r.right <= innerWidth + 1 && r.left >= 0;
  }));
  check('prancheta inteira na tela após ajustar', await eval_(() => {
    const r = document.getElementById('artboard').getBoundingClientRect();
    return r.left >= -1 && r.right <= innerWidth + 1;
  }));
  await page.click('#hint-templates'); await sleep(600);
  await shot('02-celular-modelos');
  check('modelos com miniatura (canvas)', await eval_(() => document.querySelectorAll('#drawer-body .card canvas').length >= 6));
  await eval_(() => [...document.querySelectorAll('#drawer-body .card')].find(b => b.textContent.includes('Post Promo')).click());
  await sleep(600); await waitSaved();
  await shot('03-celular-modelo-promo');
  check('modelo promo aplicado (5 elementos)', (await elCount()) === 5, 'count=' + await elCount());
  check('texto SUPER OFERTA na tela', await bodyHas('SUPER'));
  let projs = await idbProjects();
  check('1 projeto no IndexedDB', projs.length === 1, JSON.stringify(projs.map(p => p.name)));
  for (let i = 0; i < 3; i++) { await page.reload({ waitUntil: 'load' }); await sleep(900); }
  projs = await idbProjects();
  check('após 3 recargas continua 1 projeto (não duplica)', projs.length === 1, 'count=' + projs.length);
  check('trabalho restaurado após recarregar', await bodyHas('SUPER'));
  check('dica de vazio não volta', await eval_(() => !document.getElementById('empty-hint').classList.contains('visible')));

  console.log('\n[3] Export PNG fiel (formas, gradiente, texto longo)');
  let exp = await exportAndPreview('png1');
  await shot('04-celular-export-pronto');
  let px = await samplePixels(exp.src, [[185, 195], [340, 840], [12, 12], [1068, 1068]]);
  const [badge, button, tl, br] = px;
  check('selo amarelo presente no PNG', badge[0] > 220 && badge[1] > 170 && badge[2] < 90, JSON.stringify(badge));
  check('botão branco presente no PNG', button[0] > 240 && button[1] > 240 && button[2] > 240, JSON.stringify(button));
  check('gradiente: canto superior esquerdo índigo (azul>vermelho)', tl[2] > tl[0] + 30, JSON.stringify(tl));
  check('gradiente: canto inferior direito rosa (vermelho>azul)', br[0] > br[2] + 30, JSON.stringify(br));
  fs.writeFileSync(path.join(SHOTS, 'export-promo.png'), Buffer.from(exp.src.split(',')[1], 'base64'));
  await closeShare();

  await clickElementByText('Até 50%');
  await clickPanel('ajustes');
  await eval_(() => {
    const ta = document.getElementById('e-text');
    ta.value = 'Uma frase bem longa que precisa quebrar em várias linhas dentro da caixa do texto sem vazar';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(500); await waitSaved();
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);
  exp = await exportAndPreview('png1');
  const leak = await eval_(async src => {
    const img = new Image(); await new Promise(r => { img.onload = r; img.src = src; });
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    let outside = 0;
    const d = x.getImageData(0, 600, 1080, 170).data;
    for (let yy = 0; yy < 170; yy++) for (let xx = 0; xx < 1080; xx++) {
      if (xx > 60 && xx < 1020) continue;
      const i = (yy * 1080 + xx) * 4;
      if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) outside++;
    }
    return outside;
  }, exp.src);
  check('texto longo quebra linha sem vazar da caixa', leak < 20, 'pixels brancos fora=' + leak);
  fs.writeFileSync(path.join(SHOTS, 'export-texto-longo.png'), Buffer.from(exp.src.split(',')[1], 'base64'));
  await closeShare();

  console.log('\n[2] QR real decodificável');
  await clickPanel('qr');
  await eval_(() => {
    const i = document.getElementById('qr-text');
    i.value = 'https://imprimolde.com.br';
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(400);
  await shot('05-celular-qr');
  check('prévia do QR sem erro', await eval_(() => !document.getElementById('qr-insert').disabled));
  await page.click('#qr-insert'); await sleep(500); await waitSaved();
  await shot('06-celular-qr-na-arte');
  exp = await exportAndPreview('png1');
  await page.addScriptTag({ path: path.join(DIR, 'node_modules/jsqr/dist/jsQR.js') });
  const decoded = await eval_(async src => {
    const img = new Image(); await new Promise(r => { img.onload = r; img.src = src; });
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height);
    const code = window.jsQR(d.data, c.width, c.height);
    return code ? code.data : null;
  }, exp.src);
  check('jsQR lê a URL exata do PNG exportado', decoded === 'https://imprimolde.com.br', 'lido=' + decoded);
  fs.writeFileSync(path.join(SHOTS, 'export-com-qr.png'), Buffer.from(exp.src.split(',')[1], 'base64'));
  await closeShare();

  console.log('\n[4] SVG / PDF / ZIP');
  await clickElementByText('SUPER', 0.18);
  await clickPanel('ajustes');
  await eval_(() => {
    const ta = document.getElementById('e-text');
    ta.value = '<Promo & "oferta">';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(400);
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);
  exp = await exportAndPreview('svg');
  const svgText = decodeURIComponent(exp.src.split(',').slice(1).join(','));
  check('SVG contém forma (selo amarelo)', svgText.includes('#facc15') && svgText.includes('<path'));
  check('SVG contém texto escapado', svgText.includes('&lt;Promo &amp;') && !svgText.includes('<Promo'));
  check('SVG contém gradiente', svgText.includes('linearGradient'));
  check('SVG contém QR (retângulos)', (svgText.match(/<rect/g) || []).length > 50);
  await closeShare();
  // restaura título
  await clickElementByText('Promo', 0.18);
  await clickPanel('ajustes');
  await eval_(() => {
    const ta = document.getElementById('e-text');
    ta.value = 'SUPER\nOFERTA';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(400); await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);

  console.log('\n[10a] Páginas: adicionar, duplicar, miniatura, excluir');
  const thumbsBefore = await eval_(() => document.querySelectorAll('.page-thumb').length);
  await page.click('#page-add'); await sleep(600); await waitSaved();
  check('página adicionada com miniatura', await eval_(() => document.querySelectorAll('.page-thumb').length) === thumbsBefore + 1);
  check('miniatura tem canvas desenhado', await eval_(() => !!document.querySelector('.page-thumb canvas')));
  await shot('07-celular-duas-paginas');
  const pdfPath = await exportDownload('pdf');
  const pdfHead = fs.readFileSync(pdfPath).subarray(0, 5).toString();
  check('PDF começa com %PDF', pdfHead === '%PDF-', pdfHead);
  const zipPath = await exportDownload('zip');
  const zipBuf = fs.readFileSync(zipPath);
  check('ZIP assinatura PK', zipBuf[0] === 0x50 && zipBuf[1] === 0x4b);
  check('ZIP contém as 2 páginas', zipBuf.includes('_p1.png') && zipBuf.includes('_p2.png'));
  await eval_(() => document.getElementById('page-dup').click()); await sleep(500);
  check('página duplicada', await eval_(() => document.querySelectorAll('.page-thumb').length) === 3);
  await eval_(() => document.getElementById('page-del').click()); await sleep(400);
  check('excluir página pede confirmação', await eval_(() => document.getElementById('modal-confirm').classList.contains('open')));
  await page.click('#confirm-yes'); await sleep(500);
  check('página excluída após confirmar', await eval_(() => document.querySelectorAll('.page-thumb').length) === 2);
  // volta à página 1 e apaga a 2 para seguir o roteiro
  await eval_(() => document.querySelectorAll('.page-thumb')[0].click()); await sleep(500);
  await eval_(() => document.querySelectorAll('.page-thumb')[1].click()); await sleep(400);
  await eval_(() => document.getElementById('page-del').click()); await sleep(300);
  await page.click('#confirm-yes'); await sleep(500); await waitSaved();
  check('voltou a 1 página', await eval_(() => document.querySelectorAll('.page-thumb').length) === 1);

  console.log('\n[5] Slider/texto persistem; Desfazer só a última ação');
  await clickElementByText('SUPER', 0.18);
  await clickPanel('ajustes');
  await eval_(() => {
    const s = document.querySelector('input[aria-label="Opacidade"]');
    s.value = '50'; s.dispatchEvent(new Event('input', { bubbles: true }));
    s.dispatchEvent(new Event('change', { bubbles: true }));
    const ta = document.getElementById('e-text');
    ta.value = 'OFERTA TESTE'; ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(700); await waitSaved();
  await page.reload({ waitUntil: 'load' }); await sleep(1000);
  check('texto editado persiste após recarregar', await bodyHas('OFERTA TESTE'));
  projs = await idbProjects();
  check('opacidade 50% persistiu no IndexedDB', projs[0].opacities.some(o => Math.abs(o - 0.5) < 0.01), JSON.stringify(projs[0].opacities));
  const countBeforeShape = await elCount();
  await clickPanel('elementos');
  await eval_(() => document.querySelector('#drawer-body .card').click()); await sleep(500);
  check('forma adicionada', (await elCount()) === countBeforeShape + 1);
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await sleep(500);
  check('Ctrl+Z desfaz só a forma', (await elCount()) === countBeforeShape);
  check('Ctrl+Z não apagou o texto editado', await bodyHas('OFERTA TESTE'));
  await clickPanel('elementos');
  await eval_(() => document.querySelector('#drawer-body .card').click()); await sleep(500);
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);
  await page.keyboard.press('Delete'); await sleep(500);
  check('Delete exclui o selecionado', (await elCount()) === countBeforeShape);

  console.log('\n[5b] Abrir outro projeto + Desfazer não contamina');
  await eval_(() => document.getElementById('btn-projects').click()); await sleep(700);
  await shot('08-celular-projetos');
  await page.click('#proj-new'); await sleep(700); await waitSaved();
  await clickPanel('texto');
  await eval_(() => [...document.querySelectorAll('#drawer-body button')].find(b => b.textContent.includes('Título')).click());
  await sleep(500);
  await eval_(() => {
    const i = document.getElementById('project-name');
    i.value = 'Projeto B'; i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(800); await waitSaved();
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);
  await eval_(() => document.getElementById('btn-projects').click()); await sleep(800);
  const opened = await eval_(() => {
    const row = [...document.querySelectorAll('.proj-row')].find(r => !r.textContent.includes('Projeto B'));
    if (!row) return false; row.querySelector('.p-open').click(); return true;
  });
  check('abriu o projeto original', opened);
  await sleep(800);
  check('projeto original mostra OFERTA TESTE', await bodyHas('OFERTA TESTE'));
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await sleep(400);
  await clickPanel('elementos');
  await eval_(() => document.querySelector('#drawer-body .card').click()); await sleep(600); await waitSaved();
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);
  projs = await idbProjects();
  const original = projs.find(p => p.name !== 'Projeto B');
  const projB = projs.find(p => p.name === 'Projeto B');
  check('original não foi sobrescrito (mantém OFERTA TESTE)', !!original && original.texts.some(t => t.includes('OFERTA TESTE')), JSON.stringify(projs.map(p => [p.name, p.texts])));
  check('Projeto B intacto', !!projB && projB.texts.some(t => t.includes('SEU TÍTULO')));
  // limpa a forma extra
  await page.keyboard.press('Delete'); await sleep(400); await waitSaved();

  console.log('\n[6] XSS e importação maliciosa');
  await eval_(() => { window.__xss = 0; });
  await eval_(() => {
    const i = document.getElementById('project-name');
    i.value = '<img src=x onerror="window.__xss=1">';
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(800); await waitSaved();
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);
  await eval_(() => document.getElementById('btn-projects').click()); await sleep(800);
  await shot('09-celular-xss-nome-projeto');
  check('nome de projeto com <img onerror> não executa', await eval_(() => window.__xss) === 0);
  await eval_(() => document.querySelector('[data-close="modal-projects"]').click()); await sleep(200);
  await eval_(() => {
    const i = document.getElementById('project-name');
    i.value = 'Meu Design'; i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(700); await waitSaved();
  await clickElementByText('OFERTA TESTE', 0.18);
  await clickPanel('ajustes');
  await eval_(() => {
    const ta = document.getElementById('e-text');
    ta.value = '</textarea><img src=x onerror="window.__xss=2">';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(500);
  await clickPanel('camadas');
  await sleep(400);
  check('texto/camada com onerror não executa', await eval_(() => window.__xss) === 0);
  await shot('10-celular-camadas');
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);
  // restaura texto
  await clickElementByText('textarea', 0.18);
  await clickPanel('ajustes');
  await eval_(() => {
    const ta = document.getElementById('e-text');
    ta.value = 'OFERTA TESTE'; ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(500); await waitSaved();
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);

  const countBeforeImport = await elCount();
  const badFiles = [
    ['malformado.json', JSON.stringify({ name: 'Quebrado', pages: [{ artboard: { width: 1080, height: 1080 }, elements: 'nao-array', drawings: [] }] })],
    ['malicioso.json', JSON.stringify({ name: 'Malicioso', pages: [{ artboard: { width: 99999, height: 99999, bgType: 'solid', bgColor: '#fff' }, elements: [{ id: 'e1', type: 'qr', x: 0, y: 0, w: 300, h: 300, qrText: '', svg: '<img src=x onerror="window.__xss=99">' }], drawings: [] }] })],
    ['lixo.json', 'isto não é json {{{'],
  ];
  for (const [fname, content] of badFiles) {
    const fpath = path.join(DL, fname);
    fs.writeFileSync(fpath, content);
    await page.click('#btn-export'); await sleep(300);
    const input = await page.$('#imp-json');
    await input.uploadFile(fpath);
    await sleep(700);
    const modalOpen = await eval_(() => document.getElementById('modal-export').classList.contains('open'));
    if (modalOpen) await eval_(() => document.querySelector('[data-close="modal-export"]').click());
    await sleep(200);
  }
  check('importações inválidas não executam XSS', await eval_(() => window.__xss) === 0);
  check('importações inválidas não alteram o projeto', (await elCount()) === countBeforeImport && await bodyHas('OFERTA TESTE'));
  check('prancheta não virou 99999px', await eval_(() => document.getElementById('artboard').style.width) !== '99999px');

  console.log('\n[7] Zoom 100%, pan, alça grande, pinça');
  await clickElementByText('OFERTA TESTE', 0.18);
  const handle = await eval_(() => {
    const h = document.querySelector('.handle[data-h="se"]');
    const r = h.getBoundingClientRect();
    return { w: r.width, h: r.height, display: getComputedStyle(h).display };
  });
  check('alça de seleção >= 24px reais no celular', handle.w >= 24 && handle.h >= 24, JSON.stringify(handle));
  await shot('11-celular-selecao-alcas');
  await page.click('#zoom-pct'); await sleep(400);
  const rectBefore = await eval_(() => { const r = document.getElementById('artboard').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; });
  check('zoom 100% amplia além da tela', rectBefore.w > 800, JSON.stringify(rectBefore));
  await shot('12-celular-zoom100');
  const panPoint = await eval_(() => {
    for (let y = 80; y < 700; y += 20) for (let x = 10; x < 380; x += 20) {
      const t = document.elementFromPoint(x, y);
      if (t && ['workspace', 'viewport', 'artboard', 'elements'].includes(t.id)) return { x, y };
    }
    return null;
  });
  check('achou ponto de fundo para arrastar (pan)', !!panPoint, JSON.stringify(panPoint));
  if (panPoint) {
    await page.mouse.move(panPoint.x, panPoint.y);
    await page.mouse.down();
    await page.mouse.move(panPoint.x + 180, panPoint.y + 120, { steps: 10 });
    await page.mouse.up();
    await sleep(300);
    const rectAfter = await eval_(() => { const r = document.getElementById('artboard').getBoundingClientRect(); return { x: r.x, y: r.y }; });
    check('pan move a vista (cantos alcançáveis)', Math.abs(rectAfter.x - rectBefore.x) > 100, JSON.stringify({ rectBefore, rectAfter }));
  }
  const zoomBeforePinch = await eval_(() => document.getElementById('zoom-pct').textContent);
  await eval_(() => {
    const ws = document.getElementById('workspace');
    const mk = (type, id, x, y) => ws.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, clientX: x, clientY: y, pointerType: 'touch' }));
    mk('pointerdown', 11, 150, 400); mk('pointerdown', 12, 240, 400);
    const mv = (id, x, y) => window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: id, clientX: x, clientY: y, pointerType: 'touch' }));
    mv(11, 90, 400); mv(12, 300, 400);
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 11 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 12 }));
  });
  await sleep(400);
  const zoomAfterPinch = await eval_(() => document.getElementById('zoom-pct').textContent);
  check('pinça altera o zoom', zoomAfterPinch !== zoomBeforePinch, zoomBeforePinch + ' -> ' + zoomAfterPinch);
  await page.click('#zoom-fit'); await sleep(400);

  console.log('\n[8] Imagem larga mantém proporção');
  const wideData = await eval_(() => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 300;
    const x = c.getContext('2d');
    x.fillStyle = 'red'; x.fillRect(0, 0, 400, 300);
    x.fillStyle = 'green'; x.fillRect(400, 0, 400, 300);
    x.fillStyle = 'blue'; x.fillRect(800, 0, 400, 300);
    return c.toDataURL('image/png');
  });
  const widePath = path.join(DL, 'larga.png');
  fs.writeFileSync(widePath, Buffer.from(wideData.split(',')[1], 'base64'));
  const imgInput = await page.$('#image-input');
  await imgInput.uploadFile(widePath);
  await sleep(900); await waitSaved();
  const imgBox = await eval_(() => {
    const imgs = [...document.querySelectorAll('#elements img')];
    const n = imgs[imgs.length - 1]; if (!n) return null;
    const p = n.parentElement;
    return { w: parseFloat(p.style.width), h: parseFloat(p.style.height) };
  });
  check('imagem 1200x300 entra larga (proporção ~4:1)', !!imgBox && imgBox.w / imgBox.h > 3.5, JSON.stringify(imgBox));
  await shot('13-celular-imagem-larga');
  await page.keyboard.press('Delete'); await sleep(400); await waitSaved();

  console.log('\n[9] Formato adaptado + modelo pede confirmação');
  await clickPanel('modelos');
  await eval_(() => [...document.querySelectorAll('#drawer-body .card')].find(b => b.textContent.includes('Story / Reels') && b.textContent.includes('1080×1920')).click());
  await sleep(600);
  check('virou Story 1080x1920', await eval_(() => document.getElementById('artboard').style.height) === '1920px');
  await eval_(() => [...document.querySelectorAll('#drawer-body .card')].find(b => b.textContent.includes('YouTube') && b.textContent.includes('1280×720')).click());
  await sleep(700); await waitSaved();
  const inside = await eval_(() => [...document.querySelectorAll('#elements > div')].every(n => {
    const l = parseFloat(n.style.left), t = parseFloat(n.style.top), w = parseFloat(n.style.width), h = parseFloat(n.style.height);
    return l >= -2 && t >= -2 && l + w <= 1282 && t + h <= 722;
  }));
  check('Story->YouTube adaptado mantém tudo dentro da prancheta', inside);
  await shot('14-celular-formato-youtube');
  const countBeforeTpl = await elCount();
  await eval_(() => [...document.querySelectorAll('#drawer-body .card')].find(b => b.textContent.includes('Post Promo')).click());
  await sleep(500);
  check('aplicar modelo com conteúdo pede confirmação', await eval_(() => document.getElementById('modal-confirm').classList.contains('open')));
  await page.click('#confirm-no'); await sleep(400);
  check('cancelar mantém o conteúdo', (await elCount()) === countBeforeTpl);
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);
  // volta ao quadrado adaptando
  await clickPanel('modelos');
  await eval_(() => [...document.querySelectorAll('#drawer-body .card')].find(b => b.textContent.includes('Post IG')).click());
  await sleep(600); await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);

  console.log('\n[10b] Camadas ocultar/bloquear; desenho ponto + borracha; temas');
  await clickPanel('camadas');
  const visibleBefore = await elCount();
  await eval_(() => document.querySelector('.layer-row [data-a="eye"]').click()); await sleep(400);
  check('ocultar camada some da arte', (await elCount()) === visibleBefore - 1);
  await eval_(() => document.querySelector('.layer-row [data-a="eye"]').click()); await sleep(400);
  check('mostrar camada volta', (await elCount()) === visibleBefore);
  await eval_(() => document.querySelector('.layer-row [data-a="lock"]').click()); await sleep(400);
  await eval_(() => document.querySelector('.layer-row [data-a="del"]').click()); await sleep(400);
  check('bloqueado não exclui', (await elCount()) === visibleBefore);
  await eval_(() => document.querySelector('.layer-row [data-a="lock"]').click()); await sleep(400);
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);

  await clickPanel('desenho');
  await page.click('#drw-on'); await sleep(400);
  const center = await eval_(() => {
    const r = document.getElementById('artboard').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.click(center.x, center.y); await sleep(600); await waitSaved();
  const dotPixel = await eval_(() => {
    const c = document.getElementById('draw-canvas');
    const d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data;
    return [...d];
  });
  check('ponto único de desenho é visível (pixel pintado)', dotPixel[3] > 0, JSON.stringify(dotPixel));
  projs = await idbProjects();
  const drawingsBefore = projs.find(p => p.name !== 'Projeto B').drawings[0];
  check('traço salvo', drawingsBefore >= 1, 'drawings=' + drawingsBefore);
  await shot('15-celular-desenho-ponto');
  await page.click('#btn-exit-draw'); await sleep(300);
  await clickPanel('desenho');
  await page.click('#drw-erase'); await sleep(400);
  await page.mouse.click(center.x, center.y); await sleep(600); await waitSaved();
  projs = await idbProjects();
  const drawingsAfter = projs.find(p => p.name !== 'Projeto B').drawings[0];
  check('borracha apaga o traço', drawingsAfter === drawingsBefore - 1, drawingsBefore + ' -> ' + drawingsAfter);
  await page.click('#btn-exit-draw'); await sleep(300);

  await clickPanel('config');
  await shot('16-celular-config-temas');
  await eval_(() => [...document.querySelectorAll('#drawer-body button')].find(b => b.textContent === 'Papel Claro').click());
  await sleep(500);
  check('tema troca na hora', await eval_(() => document.documentElement.getAttribute('data-theme')) === 'light-paper');
  await page.reload({ waitUntil: 'load' }); await sleep(1000);
  check('tema persiste após recarregar', await eval_(() => document.documentElement.getAttribute('data-theme')) === 'light-paper');
  await shot('17-celular-tema-claro');
  await clickPanel('config');
  await eval_(() => [...document.querySelectorAll('#drawer-body button')].find(b => b.textContent === 'Estúdio Escuro').click());
  await sleep(400);
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);

  /* ============ DESKTOP ============ */
  console.log('\n[Desktop 1440x900]');
  await page.setViewport({ width: 1440, height: 900, isMobile: false, hasTouch: false });
  await page.reload({ waitUntil: 'load' }); await sleep(1100);
  await shot('18-desktop-inicio');
  check('desktop sem rolagem horizontal', await eval_(() => document.documentElement.scrollWidth <= innerWidth + 1));
  const toolsBox = await eval_(() => { const r = document.getElementById('tools').getBoundingClientRect(); return { x: r.x, w: r.width, h: r.height }; });
  check('ferramentas à esquerda no desktop', toolsBox.x < 10 && toolsBox.h > 400, JSON.stringify(toolsBox));
  await clickPanel('modelos'); await sleep(600);
  await shot('19-desktop-modelos');
  const drawerBox = await eval_(() => { const r = document.getElementById('drawer').getBoundingClientRect(); return { x: r.x, w: r.width }; });
  check('painel da ferramenta à esquerda no PC (ao lado do trilho)', drawerBox.x >= 70 && drawerBox.x < 200, JSON.stringify(drawerBox));
  const propsBox = await eval_(() => { const r = document.getElementById('props').getBoundingClientRect(); return { x: r.x, w: r.width, d: getComputedStyle(document.getElementById('props')).display }; });
  check('propriedades persistentes à direita no PC', propsBox.d !== 'none' && propsBox.x > 900, JSON.stringify(propsBox));
  await eval_(() => document.getElementById('drawer-close').click()); await sleep(200);
  await clickElementByText('OFERTA TESTE', 0.18);
  await clickPanel('ajustes'); await sleep(500);
  await shot('20-desktop-ajustes');
  check('ajustes do texto no desktop (fonte/negrito)', await eval_(() => !!document.getElementById('e-font') && !!document.getElementById('e-bold')));
  await page.keyboard.down('Control'); await page.keyboard.press('z'); await page.keyboard.up('Control');
  await sleep(400);
  check('Ctrl+Z no desktop não quebra', await bodyHas('OFERTA TESTE'));

  console.log('\n[11] Erros de console');
  const realErrors = consoleErrors.filter(e => !/favicon/i.test(e));
  check('sem erros de console/pageerror', realErrors.length === 0, realErrors.join(' | ').slice(0, 400));

  await browser.close();
  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failures.length) { console.log('Falhas:'); failures.forEach(f => console.log(' -', f)); }
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
