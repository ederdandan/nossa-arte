# Nossa Arte

**A arte é nossa.**

Editor de artes gratuito e 100% local: posts, stories, cartazes, capas e QR Code
direto no celular ou no PC — sem login, sem marca d'água e sem enviar nada para
servidor. Projetos, imagens e modelos ficam no aparelho de quem usa.

Publicado em https://ederdandan.github.io/nossa-arte/ (repo público por decisão
do autor).

## O que faz (v2.2.1)

- **Modo simples/guiado** como porta de entrada de quem chega: "O que você
  quer fazer?" (promoção, story, convite, aniversário, do zero, continuar) →
  modelo → trocar texto/foto em campos grandes → enviar/salvar, sempre com
  saída para o **editor completo** (escolha lembrada; quem já usa não é
  obrigado). Boas-vindas em 3 balões puláveis na primeira abertura
- **Usabilidade para todas as idades**: modelos primeiro no painel (salvar
  como meu modelo recolhido), barra do celular com 5 ferramentas + **Mais**
  nomeado, botão **Enviar / Salvar** por tarefa (WhatsApp/compartilhar,
  salvar imagem, PDF; formatos técnicos em "Outras opções"), alvos de toque
  de 44px e fontes mínimas de 12px, barra da seleção com rótulos
  (Editar texto · Fonte · Cor · Tamanho · Duplicar · Excluir), excluir com
  botão **Desfazer** no aviso por 6s, linguagem comum (partes da arte,
  duas cores, minhas cores e logo, temas em português), **Letras maiores**
  (normal/grandes/enormes, salva) e ajuda **"Como faço para…?"**
- **56 modelos prontos do dia a dia** em português, em 13 categorias com busca
  (vendas, redes sociais, igreja, negócios, festa, comida, beleza, saúde,
  serviços, educação, eventos, datas e social), com favoritos e recentes
- **Meus modelos**: salvar a arte atual (página ou projeto inteiro) como modelo
  próprio, usar, editar e salvar por cima, duplicar, renomear, excluir,
  exportar e importar modelo em JSON
- **Salvamento sempre**: toda alteração salva sozinha no aparelho (inclusive ao
  trocar de aba/fechar), com status "Salvo ✓ HH:MM" e cópia de emergência
- **Pasta no PC** (Chrome/Edge): escolher uma pasta do computador e cada
  alteração grava o arquivo `<projeto>.nossa-arte.json` nela; abrir projetos da
  pasta; reconexão com um clique ao reabrir (exigência de segurança do navegador)
- **Modo PC consolidado** (a partir de 1024px): trilho de ferramentas + painel
  ao lado, arte no centro, propriedades persistentes à direita, páginas embaixo
  com miniaturas (reordenar arrastando, renomear com dois cliques), réguas,
  grade e encaixe liga/desliga, zoom no canto, painéis recolhíveis e
  redimensionáveis com estado lembrado
- **Mouse e teclado de verdade**: menu de contexto (botão direito), Alt+arrastar
  duplica, Shift+clique e retângulo (marquee) para seleção múltipla,
  Ctrl+roda zoom no cursor, Espaço+arrastar move a vista, Ctrl+S salva agora,
  Ctrl+G agrupa/desagrupa, Ctrl+0/Ctrl+1, ajuda de atalhos no botão "?"
- **Barra de ações flutuante** sobre a seleção (celular e PC), agrupar elementos
  para mover/redimensionar juntos, histórico com nome da ação
  ("Desfazer: mover", "Desfazer: agrupar"…)
- Formas, adesivos, texto com fontes/negrito/itálico/alinhamento, edição no lugar
- Imagem na proporção original, com recorte, filtros e **paleta de cores
  extraída da foto**; biblioteca de imagens do aparelho
- Desenho livre com borracha, camadas, alinhar e distribuir
- **QR Code de verdade**, gerado no aparelho
- Kit de marca: cores, cores recentes, logo, fonte e **"Aplicar cores da marca
  nesta página"** num clique
- Exportação fiel ao que está na tela: PNG (1x/2x/3x, fundo transparente), JPG,
  WebP, SVG, PDF de todas as páginas, ZIP, foto de perfil 1080×1080, capa
  1640×924 e backup do projeto — nome do arquivo com a data
- **PWA instalável e offline** (manifest, service worker, ícones) e **aviso de
  nova versão**: o app confere `version.json` ao abrir, ao voltar para a aba e
  a cada 30 min; havendo versão nova, mostra faixa com "Atualizar agora"
  (salva antes e recarrega direto para a última) e "Depois". Conferir na hora
  por **Mais → 🔄 Atualizar o app** (caminho no app instalado, sem puxar a
  tela; dentro da edição arrastar move a arte e não recarrega, na tela
  inicial simples dá para puxar para atualizar)
- **15 temas do editor** (claros e escuros: Dark Studio, Light Paper, Midnight
  Indigo, Emerald Pro, Solar Warm, Cyber Neon, Minimal Cream, Rosa Suave,
  Verde Menta, Lavanda, Areia, Oceano, Grafite, Pôr do Sol e Uva), por
  **Mais → 🎨 Tema do editor** ou em Configurações, com prévia de cores, troca imediata
  e escolha salva no aparelho; no primeiro acesso segue o claro/escuro do
  aparelho. Versão visível no topo e em Configurações

## Diferenciais

Sem login e sem marca d'água; tudo no aparelho e offline depois de instalado;
arquivo do projeto na pasta da própria pessoa no PC; modelos próprios editáveis
e 56 modelos de nicho em português; grátis o que costuma ser pago em outros
editores (fundo transparente, SVG, PDF, ZIP, redimensionar adaptando, kit de
marca e QR real); exportação fiel.

## Limitações honestas

- Pasta de salvamento só no Chrome/Edge do computador (File System Access);
  Firefox/Safari/celular salvam no aparelho e usam exportar backup
- Sem biblioteca de fotos/elementos licenciados nem IA de nuvem — de propósito,
  para continuar gratuito, local e sem login
- Domínio próprio ainda não registrado; o endereço atual é o GitHub Pages

## Desenvolvimento

Fonte editável em `app-template.html` (placeholder `/*__QRCODE_LIB__*/`);
`node build.js` injeta a biblioteca QR e gera `index.html`.
Testes (Puppeteer + Chromium local): `node test-v2.js` (regressão),
`node test-v21.js` (pasta mockada, meus modelos, 56 modelos, PWA offline,
aviso de atualização) e `node test-pc.js` (modo PC, menu de contexto,
Alt+arrastar, marquee, Ctrl+S na pasta mockada, painéis com memória,
1024/1440/1920, celular) e `node test-themes.js` (15 temas, contraste
calculado, persistência, tema via Mais/Config e fora da barra, Atualizar o app) e
`node test-ux.js` (modo simples guiado, modelos primeiro, barra 5+Mais,
enviar/salvar por tarefa, alvos/fontes medidos, toast com Desfazer,
letras maiores, ajuda). `npm test` roda os cinco.

### Passo de release (obrigatório)

1. Subir `APP_VERSION` em `app-template.html` **e** `version`/`notes` em
   `version.json` juntos (é isso que dispara o aviso "nova versão disponível"
   para quem já usa), e o nome do cache em `sw.js`
2. `node build.js`, rodar os testes até verde
3. Commit + push para `main`; conferir o GitHub Pages servindo a versão nova
   (`index.html` e `version.json`)

## Tecnologia

Arquivo único, zero CDN. QR Code com a biblioteca
[qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)
de Kazuhiko Arase (licença MIT), embutida com a licença.

## Licença

Proprietária — ver [LICENSE](LICENSE). Bibliotecas de terceiros mantêm suas licenças.
