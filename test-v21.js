/* Testes v2.1: salvamento sempre, pasta no PC (mock), meus modelos,
   biblioteca ampliada, migração IDB v1->v2, PWA offline, aviso de atualização. */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const http = require('http');

const DIR = __dirname;
const SHOTS = path.join(DIR, 'test-screenshots-v21');
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0; const failures = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log('  ✓', name); }
  else { failed++; failures.push(name + (detail ? ' — ' + detail : '')); console.log('  ✗ FALHOU:', name, detail); }
}

/* servidor local: arquivos do repo + version.json controlável + página seed v1 */
let servedVersion = { version: '2.2.0', notes: 'teste' };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.md': 'text/markdown' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.endsWith('version.json')) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(servedVersion));
  }
  if (url.pathname === '/seed-v1') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(`<script>
      const r=indexedDB.open('canvas-studio-v2',1);
      r.onupgradeneeded=()=>{const d=r.result;
        d.createObjectStore('projects',{keyPath:'id'});
        d.createObjectStore('images',{keyPath:'id'});
        d.createObjectStore('meta',{keyPath:'k'});};
      r.onsuccess=()=>{const db=r.result;
        const t=db.transaction(['projects','meta'],'readwrite');
        t.objectStore('projects').put({id:'proj_antigo',name:'Projeto da v2.0',updatedAt:Date.now(),
          pages:[{id:'pg1',name:'Página 1',drawings:[],
            artboard:{width:1080,height:1080,bgType:'solid',bgColor:'#ffffff',bgGradStart:'#4f46e5',bgGradEnd:'#ec4899',bgGradAngle:135},
            elements:[{id:'el1',type:'text',text:'TRABALHO ANTIGO',x:90,y:400,w:900,h:160,fontSize:90,bold:true,color:'#111827',align:'center',font:0,rotation:0,opacity:1}]}]});
        t.objectStore('meta').put({k:'lastProjectId',v:'proj_antigo'});
        t.oncomplete=()=>{document.title='seed-ok';};
      };
    </script>seed`);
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
  window.__mockPerm = 'granted';
  const makeFileHandle = name => ({
    kind: 'file', name,
    async getFile() { return new File([window.__mockFiles.get(name) || ''], name, { type: 'application/json' }); },
    async createWritable() {
      let buf = '';
      return {
        async write(data) { buf += typeof data === 'string' ? data : await new Response(data).text(); },
        async close() { window.__mockFiles.set(name, buf); },
      };
    },
  });
  window.__mockDir = {
    kind: 'directory', name: 'MinhaPasta',
    async queryPermission() { return window.__mockPerm; },
    async requestPermission() { return window.__mockPerm; },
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
  const consoleErrors = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => consoleErrors.push('pageerror: ' + e.message));
  page.on('response', r => { if (r.status() >= 400) consoleErrors.push('HTTP ' + r.status() + ' ' + r.url()); });
  page.on('requestfailed', r => consoleErrors.push('requestfailed ' + r.url()));
  page.on('dialog', async d => { await d.accept(page.__dialogAnswer ?? d.defaultValue()); });
  await page.evaluateOnNewDocument(() => { try { if (!localStorage.getItem('nossa-arte-ui')) localStorage.setItem('nossa-arte-ui', JSON.stringify({mode:'full',welcomed:true,propsOpen:true,panelW:312,propsW:288,snap:true})); } catch(e){} });
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png') });
  const bodyHas = t => ev(t => document.body.innerText.includes(t), t);
  const clickPanel = async id => { await ev(id => document.querySelector(`[data-panel="${id}"]`).click(), id); await sleep(450); };
  const waitSaved = () => page.waitForFunction(
    () => /Salvo ✓/.test(document.getElementById('save-status').textContent), { timeout: 8000 }).catch(() => {});

  /* ---------- migração IDB v1 -> v2 sem perder projeto ---------- */
  console.log('\n[A] Migração do banco v1 -> v2');
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(BASE + '/seed-v1', { waitUntil: 'load' });
  await page.waitForFunction(() => document.title === 'seed-ok', { timeout: 8000 });
  await page.goto(BASE + '/index.html', { waitUntil: 'load' }); await sleep(1500);
  check('projeto da v2.0 restaurado após migração', await bodyHas('TRABALHO ANTIGO'));
  const stores = await ev(() => new Promise(res => {
    const r = indexedDB.open('canvas-studio-v2');
    r.onsuccess = () => res({ v: r.result.version, stores: [...r.result.objectStoreNames] });
    r.onerror = () => res(null);
  }));
  check('banco na v2 com store templates', stores && stores.v === 2 && stores.stores.includes('templates'), JSON.stringify(stores));
  check('versão v2.2 visível no topo', await ev(() => document.querySelector('.ver').textContent.includes('2.2')));

  /* ---------- biblioteca ampliada ---------- */
  console.log('\n[B] Biblioteca de modelos do dia a dia');
  const t0 = Date.now();
  await clickPanel('modelos'); await sleep(1200);
  const openMs = Date.now() - t0;
  check('painel Modelos abre rápido com 50+ itens', openMs < 4000, openMs + 'ms');
  const readyCount = await ev(() => document.querySelectorAll('[data-tpl-name]').length);
  check('pelo menos 50 modelos prontos', readyCount >= 50, 'count=' + readyCount);
  await shot('01-desktop-modelos');
  await ev(() => {
    const i = document.getElementById('tpl-search');
    i.value = 'cardapio'; i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(500);
  const filtered = await ev(() => [...document.querySelectorAll('[data-tpl-name]')].map(b => b.dataset.tplName));
  check('busca "cardapio" acha Cardápio (sem acento)', filtered.length === 1 && filtered[0].includes('Cardápio'), JSON.stringify(filtered));
  await ev(() => {
    const i = document.getElementById('tpl-search');
    i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(400);
  // aplica 3 de categorias diferentes (com confirmação de substituição)
  for (const [name, expect] of [['Cardápio do dia', 'CARDÁPIO'], ['Aniversário', 'PARABÉNS'], ['Vaga de emprego', 'CONTRATANDO']]) {
    await ev(n => document.querySelector(`[data-tpl-name="${n}"]`).click(), name);
    await sleep(400);
    const confirmOpen = await ev(() => document.getElementById('modal-confirm').classList.contains('open'));
    if (confirmOpen) { await page.click('#confirm-yes'); await sleep(500); }
    check('modelo aplicado: ' + name, await bodyHas(expect));
    await clickPanel('modelos'); await sleep(600);
  }
  await shot('02-desktop-modelo-vaga');
  // categorias com contagem + buscas por palavra-chave
  const chips = await ev(() => [...document.querySelectorAll('#tpl-cats .chip')].map(c => c.textContent));
  check('chips de categoria com contagem', chips.length >= 10 && chips.every(c => /\(\d+\)/.test(c)), JSON.stringify(chips));
  check('chip Todas soma 50+', parseInt((chips[0].match(/\((\d+)\)/) || [])[1]) >= 50, chips[0]);
  for (const [q, expect] of [['aniversário', 'Aniversário'], ['pizza', 'Pizza'], ['igreja', 'Igreja']]) {
    await ev(q => {
      const i = document.getElementById('tpl-search');
      i.value = q; i.dispatchEvent(new Event('input', { bubbles: true }));
    }, q);
    await sleep(450);
    const names = await ev(() => [...document.querySelectorAll('[data-tpl-name]')].map(b => b.dataset.tplName + '|' + b.textContent));
    check('busca "' + q + '" encontra modelo', names.some(n => n.toLowerCase().includes(expect.toLowerCase())), JSON.stringify(names.slice(0, 4)));
  }
  await ev(() => {
    const i = document.getElementById('tpl-search');
    i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(500);
  // aplicar 1 de 6 categorias diferentes + export PNG amostragem
  for (const [name, expect] of [['Pizza delivery', 'PIZZA'], ['Unhas / manicure', 'Unhas'], ['Grupo de jovens', 'JOVENS'],
                                ['Matrículas abertas', 'MATRÍCULAS'], ['Bingo / rifa', 'BINGO'], ['Dia dos Pais', 'Pais']]) {
    await ev(n => document.querySelector(`[data-tpl-name="${n}"]`).click(), name);
    await sleep(400);
    if (await ev(() => document.getElementById('modal-confirm').classList.contains('open'))) { await page.click('#confirm-yes'); await sleep(500); }
    const inside = await ev(() => {
      const ab = document.getElementById('artboard');
      const W = parseFloat(ab.style.width), H = parseFloat(ab.style.height);
      return [...document.querySelectorAll('#elements > div')].every(e =>
        parseFloat(e.style.left) > -W && parseFloat(e.style.top) > -H &&
        parseFloat(e.style.left) < W && parseFloat(e.style.top) < H);
    });
    check('categoria ok + dentro da prancheta: ' + name, (await bodyHas(expect)) && inside);
    await clickPanel('modelos'); await sleep(500);
  }
  // export PNG de um modelo novo não quebra
  await ev(() => document.getElementById('drawer-close').click()); await sleep(200);
  await ev(() => document.getElementById('btn-export').click()); await sleep(400);
  await ev(() => document.querySelector('[data-exp="png1"]').click()); await sleep(1500);
  const previewLen = await ev(() => (document.getElementById('share-preview').src || '').length);
  check('export PNG de modelo novo gera prévia', previewLen > 5000, 'len=' + previewLen);
  await ev(() => document.querySelector('[data-close="modal-share"]').click()); await sleep(200);


  /* ---------- meus modelos ---------- */
  console.log('\n[C] Meus modelos: criar, usar, editar, renomear, duplicar, exportar/importar, excluir');
  // volta para um modelo conhecido e altera um texto (modelo pronto alterado -> meu modelo)
  await ev(() => document.querySelector('[data-tpl-name="Post Promo"]').click()); await sleep(400);
  if (await ev(() => document.getElementById('modal-confirm').classList.contains('open'))) { await page.click('#confirm-yes'); await sleep(500); }
  await ev(() => {
    const els = [...document.querySelectorAll('#elements > div')];
    const t = els.find(e => e.textContent.includes('SUPER'));
    t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  });
  await sleep(300);
  await clickPanel('ajustes');
  await ev(() => {
    const ta = document.getElementById('e-text');
    ta.value = 'PROMO DA LOJA'; ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(600); await waitSaved();
  await clickPanel('modelos'); await sleep(500);
  await ev(() => {
    document.getElementById('tpl-name').value = 'Promo da minha loja';
    document.getElementById('tpl-cat').value = 'Vendas';
    document.getElementById('tpl-save').click();
  });
  await sleep(900);
  check('meu modelo criado e listado', await bodyHas('Promo da minha loja'));
  await shot('03-desktop-meus-modelos');
  // muda a arte e reaplica o meu modelo
  await ev(() => document.querySelector('[data-tpl-name="Natal"]').click()); await sleep(400);
  if (await ev(() => document.getElementById('modal-confirm').classList.contains('open'))) { await page.click('#confirm-yes'); await sleep(500); }
  check('arte trocada para Natal', await bodyHas('Feliz Natal'));
  await clickPanel('modelos'); await sleep(500);
  await ev(() => {
    const cards = [...document.querySelectorAll('#drawer-body .card')];
    const card = cards.find(c => c.textContent.includes('Promo da minha loja'));
    card.querySelector('[data-a="use"]').click();
  });
  await sleep(400);
  if (await ev(() => document.getElementById('modal-confirm').classList.contains('open'))) { await page.click('#confirm-yes'); await sleep(600); }
  check('meu modelo reaplicado com a alteração', await bodyHas('PROMO DA LOJA'));
  // editar o modelo e salvar por cima
  await clickPanel('modelos'); await sleep(500);
  await ev(() => {
    const card = [...document.querySelectorAll('#drawer-body .card')].find(c => c.textContent.includes('Promo da minha loja'));
    card.querySelector('[data-a="edit"]').click();
  });
  await sleep(700);
  check('banner de edição do modelo visível', await ev(() => document.getElementById('template-banner').classList.contains('visible')));
  await ev(() => {
    const t = [...document.querySelectorAll('#elements > div')].find(e => e.textContent.includes('PROMO DA LOJA'));
    t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  });
  await sleep(300); await clickPanel('ajustes');
  await ev(() => {
    const ta = document.getElementById('e-text');
    ta.value = 'PROMO EDITADA'; ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('drawer-close').click();
  });
  await sleep(500);
  await ev(() => document.getElementById('btn-save-template').click()); await sleep(700);
  await ev(() => document.getElementById('btn-exit-template').click()); await sleep(300);
  // aplica de novo: tem que vir editado
  await clickPanel('modelos'); await sleep(500);
  await ev(() => {
    const card = [...document.querySelectorAll('#drawer-body .card')].find(c => c.textContent.includes('Promo da minha loja'));
    card.querySelector('[data-a="use"]').click();
  });
  await sleep(400);
  if (await ev(() => document.getElementById('modal-confirm').classList.contains('open'))) { await page.click('#confirm-yes'); await sleep(600); }
  check('edição salva por cima no modelo', await bodyHas('PROMO EDITADA'));
  // renomear + duplicar
  page.__dialogAnswer = 'Promo renomeada';
  await clickPanel('modelos'); await sleep(500);
  await ev(() => {
    const card = [...document.querySelectorAll('#drawer-body .card')].find(c => c.textContent.includes('Promo da minha loja'));
    card.querySelector('[data-a="rename"]').click();
  });
  await sleep(700);
  check('modelo renomeado', await bodyHas('Promo renomeada'));
  await ev(() => {
    const card = [...document.querySelectorAll('#drawer-body .card')].find(c => c.textContent.includes('Promo renomeada'));
    card.querySelector('[data-a="dup"]').click();
  });
  await sleep(700);
  check('modelo duplicado', await bodyHas('Promo renomeada cópia'));
  // exportar (abre cartão de arquivo pronto) e importar de volta
  await ev(() => {
    const card = [...document.querySelectorAll('#drawer-body .card')].find(c => c.textContent.includes('Promo renomeada') && !c.textContent.includes('cópia'));
    card.querySelector('[data-a="export"]').click();
  });
  await sleep(700);
  check('exportar modelo abre arquivo pronto', await ev(() => document.getElementById('modal-share').classList.contains('open')));
  await ev(() => document.querySelector('[data-close="modal-share"]').click()); await sleep(200);
  const tplFile = path.join(SHOTS, 'modelo-importado.json');
  fs.writeFileSync(tplFile, JSON.stringify({
    app: 'nossa-arte-modelo', version: 1, name: 'Modelo importado teste', category: 'Importados',
    pages: [{ id: 'pgx', name: 'Página 1', drawings: [],
      artboard: { width: 1080, height: 1080, bgType: 'solid', bgColor: '#111827', bgGradStart: '#4f46e5', bgGradEnd: '#ec4899', bgGradAngle: 135 },
      elements: [{ id: 'elx', type: 'text', text: 'MODELO IMPORTADO', x: 90, y: 450, w: 900, h: 160, fontSize: 84, bold: true, color: '#ffffff', align: 'center', font: 0, rotation: 0, opacity: 1 }] }],
    images: [],
  }));
  const fileInput = await page.$('#template-import');
  await fileInput.uploadFile(tplFile); await sleep(900);
  check('modelo importado aparece na lista', await bodyHas('Modelo importado teste'));
  // excluir a cópia
  await ev(() => {
    const card = [...document.querySelectorAll('#drawer-body .card')].find(c => c.textContent.includes('Promo renomeada cópia'));
    card.querySelector('[data-a="del"]').click();
  });
  await sleep(400); await page.click('#confirm-yes'); await sleep(700);
  check('modelo excluído some da lista', !(await bodyHas('Promo renomeada cópia')));

  /* ---------- pasta no PC (mock) ---------- */
  console.log('\n[D] Pasta de salvamento no PC (File System Access mockada)');
  await ev(MOCK_FS);
  await clickPanel('config'); await sleep(600);
  check('botão escolher pasta visível', await bodyHas('Escolher pasta de salvamento'));
  check('seção Por que o Nossa Arte', await ev(() => document.body.textContent.includes('Por que o Nossa Arte')));
  await shot('04-desktop-config-pasta');
  await ev(() => {
    const box = document.querySelector('#drawer-body [data-folder-box]');
    [...box.querySelectorAll('button')].find(b => b.textContent.includes('Escolher pasta')).click();
  });
  await sleep(1200);
  const files1 = await ev(() => [...window.__mockFiles.keys()]);
  check('arquivo do projeto gravado na pasta', files1.some(f => f.endsWith('.nossa-arte.json')), JSON.stringify(files1));
  const content1 = await ev(() => {
    const k = [...window.__mockFiles.keys()].find(f => f.endsWith('.nossa-arte.json'));
    const d = JSON.parse(window.__mockFiles.get(k));
    return { app: d.app, name: d.name, pages: d.pages.length };
  });
  check('conteúdo do arquivo é projeto válido', content1.app === 'nossa-arte' && content1.pages >= 1, JSON.stringify(content1));
  check('status mostra salvo na pasta', await ev(() => document.getElementById('save-status').textContent.includes('pasta')));
  // alterar -> grava de novo sozinho
  await ev(() => {
    const inp = document.getElementById('project-name');
    inp.value = 'Projeto da Pasta'; inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(2200);
  const files2 = await ev(() => [...window.__mockFiles.keys()]);
  check('alteração gravou arquivo com novo nome', files2.includes('Projeto-da-Pasta.nossa-arte.json'), JSON.stringify(files2));
  // abrir da pasta: semeia outro projeto e abre pela lista
  await ev(() => {
    window.__mockFiles.set('Outro.nossa-arte.json', JSON.stringify({
      app: 'nossa-arte', version: 2, name: 'Veio da Pasta', pageIndex: 0, images: [],
      pages: [{ id: 'pg9', name: 'Página 1', drawings: [],
        artboard: { width: 1080, height: 1080, bgType: 'solid', bgColor: '#052e16', bgGradStart: '#4f46e5', bgGradEnd: '#ec4899', bgGradAngle: 135 },
        elements: [{ id: 'el9', type: 'text', text: 'VEIO DA PASTA', x: 90, y: 450, w: 900, h: 160, fontSize: 84, bold: true, color: '#ffffff', align: 'center', font: 0, rotation: 0, opacity: 1 }] }],
    }));
  });
  await ev(() => document.getElementById('btn-projects').click()); await sleep(800);
  await ev(() => {
    const box = document.querySelector('#modal-projects [data-folder-box]');
    [...box.querySelectorAll('button')].find(b => b.textContent.includes('Abrir da pasta')).click();
  });
  await sleep(700);
  check('lista arquivos da pasta', await bodyHas('Outro.nossa-arte.json'));
  await shot('05-desktop-abrir-da-pasta');
  await ev(() => {
    const row = [...document.querySelectorAll('#modal-projects .file-row')].find(r => r.textContent.includes('Outro.nossa-arte.json'));
    row.querySelector('button').click();
  });
  await sleep(1000);
  check('projeto aberto da pasta restaura a arte', await bodyHas('VEIO DA PASTA'));
  // permissão negada: não finge salvar
  await ev(() => { window.__mockPerm = 'denied'; window.__mockFiles.clear(); });
  await clickPanel('config'); await sleep(500);
  await ev(() => {
    const box = document.querySelector('#drawer-body [data-folder-box]');
    const b = [...box.querySelectorAll('button')].find(x => x.textContent.includes('Trocar pasta'));
    if (b) b.click();
  });
  await sleep(900);
  const filesDenied = await ev(() => [...window.__mockFiles.keys()]);
  check('permissão negada não grava nada', filesDenied.length === 0, JSON.stringify(filesDenied));
  check('aviso honesto de permissão negada', await bodyHas('Permissão negada') || await ev(() => document.getElementById('toast').textContent.includes('Permissão negada')));
  await shot('06-desktop-permissao-negada');

  /* ---------- salvamento sempre: visibilitychange + status com hora ---------- */
  console.log('\n[E] Salvamento sempre');
  await ev(() => { window.__mockPerm = 'granted'; });
  await ev(() => {
    const inp = document.getElementById('project-name');
    inp.value = 'Salvo ao esconder'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await sleep(1200);
  const idbName = await ev(() => new Promise(res => {
    const r = indexedDB.open('canvas-studio-v2');
    r.onsuccess = () => {
      const q = r.result.transaction('projects').objectStore('projects').getAll();
      q.onsuccess = () => res(q.result.map(p => p.name));
    };
  }));
  check('visibilitychange salvou no aparelho', idbName.includes('Salvo ao esconder'), JSON.stringify(idbName));
  check('status com hora do salvamento', await ev(() => /Salvo sozinho ✓ \d{2}:\d{2}/.test(document.getElementById('save-status').textContent)),
    await ev(() => document.getElementById('save-status').textContent));

  /* ---------- aviso de atualização ---------- */
  console.log('\n[F] Aviso de nova versão');
  servedVersion = { version: '2.2.0', notes: '' };
  await ev(() => checkForUpdate(true)); await sleep(600);
  check('versão igual não mostra banner', await ev(() => !document.getElementById('update-banner').classList.contains('visible')));
  servedVersion = { version: '9.9.9', notes: 'novidades de teste' };
  await ev(() => checkForUpdate(true)); await sleep(600);
  check('versão nova mostra banner', await ev(() => document.getElementById('update-banner').classList.contains('visible')));
  check('banner diz a versão', await bodyHas('Nova versão v9.9.9'));
  await shot('07-desktop-aviso-atualizacao');
  await ev(() => document.getElementById('btn-update-later').click()); await sleep(300);
  check('"Depois" adia o aviso', await ev(() => !document.getElementById('update-banner').classList.contains('visible')));
  await ev(() => checkForUpdate(true)); await sleep(600);
  check('aviso reaparece na conferência seguinte', await ev(() => document.getElementById('update-banner').classList.contains('visible')));
  // atualizar agora: salva antes e recarrega
  await ev(() => {
    const inp = document.getElementById('project-name');
    inp.value = 'Antes de atualizar'; inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(300);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load', timeout: 15000 }).catch(() => {}),
    ev(() => document.getElementById('btn-update-now').click()),
  ]);
  await sleep(1800);
  check('atualizar recarregou a página', page.url().includes('atualizado=9.9.9'), page.url());
  check('projeto salvo antes de atualizar', await ev(() => document.getElementById('project-name').value === 'Antes de atualizar'));
  servedVersion = { version: '2.2.0', notes: '' };

  /* ---------- PWA offline ---------- */
  console.log('\n[G] PWA offline (service worker)');
  await page.goto(BASE + '/index.html', { waitUntil: 'load' }); await sleep(2000);
  const swState = await ev(async () => {
    if (!('serviceWorker' in navigator)) return 'sem-sw';
    const reg = await navigator.serviceWorker.getRegistration();
    return reg && reg.active ? 'ativo' : 'registrado-sem-ativo';
  });
  check('service worker ativo', swState === 'ativo', swState);
  const manifestOk = await ev(async () => {
    const r = await fetch('manifest.webmanifest'); const m = await r.json();
    return m.name.includes('Nossa Arte') && m.icons.length >= 3;
  });
  check('manifest com ícones', manifestOk);
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'load' }).catch(() => {});
  await sleep(1800);
  check('abre offline pelo cache', await bodyHas('Modelos') && await ev(() => !!document.querySelector('.ver')));
  await shot('08-desktop-offline');
  await page.setOfflineMode(false);

  /* ---------- celular ---------- */
  console.log('\n[H] Celular 390x844');
  const mobCtx = await browser.createBrowserContext();
  const mob = await mobCtx.newPage();
  mob.on('dialog', async d => { await d.accept(d.defaultValue()); });
  await mob.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await mob.goto(BASE + '/index.html', { waitUntil: 'load' }); await sleep(1600);
  check('celular novo cai no modo simples com versão no DOM', await mob.evaluate(() =>
    document.getElementById('simple-home').classList.contains('open') &&
    document.querySelector('.ver').textContent.includes('2.2')));
  check('sem rolagem horizontal no celular', await mob.evaluate(() => document.documentElement.scrollWidth <= 391));
  await mob.evaluate(() => document.querySelector('[data-panel="modelos"]').click()); await sleep(1400);
  await mob.screenshot({ path: path.join(SHOTS, '09-celular-modelos.png') });
  const mobCount = await mob.evaluate(() => document.querySelectorAll('[data-tpl-name]').length);
  check('biblioteca completa no celular (50+)', mobCount >= 50, 'count=' + mobCount);
  await mob.evaluate(() => document.querySelector('[data-panel="config"]').click()); await sleep(600);
  const folderHint = await mob.evaluate(() => document.body.innerText.toLowerCase().includes('pasta de salvamento'));
  check('pasta explicada no celular', folderHint);
  await mob.screenshot({ path: path.join(SHOTS, '10-celular-config.png') });

  const realErrors = consoleErrors.filter(e => !e.includes('favicon.ico'));
  check('sem erros de console/pageerror', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
  console.log(`\nRESULTADO v2.1: ${passed} passaram, ${failed} falharam`);
  if (failures.length) console.log('Falhas:\n - ' + failures.join('\n - '));
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
