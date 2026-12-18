# Auditoria crítica — Canvas Studio Pro (arquivo único, 85 KB, 1.990 linhas)
Data: 17/12/2026. Método: leitura do código + uso real renderizado em 390×844 (celular) e 1440×900 (PC),
tocando nos controles, exportando PNG/SVG de verdade, importando JSON, recarregando, desfazendo e
abrindo projetos. Scripts reexecutáveis: `audit.js` e `audit2.js` nesta pasta; prints `phone-*.png`,
`desktop-*.png` e o PNG exportado `export-longtext.png`. Não testado no aparelho real do Eder.
"Canvas oficial" interpretado como Canva.

## Veredito
Protótipo bonito e leve (zero CDN, 7 temas, páginas, camadas, desenho, kit de cores), mas **não é
confiável para uso real nem publicável**: exporta diferente da tela, o QR é falso, perde/sobrescreve
trabalho e não é PWA instalável. Igualar o Canva no básico do editor é viável 100% local; biblioteca
de milhões de itens e IA de nuvem não são (custo/licença) — o diferencial é offline, sem login,
sem marca d'água e com recursos que lá são pagos (transparente, SVG, resize, kit de marca) de graça.

## P0 — confirmados em teste
1. **QR Code falso.** `generateOfflineQRSvg` desenha os 3 quadrados de canto e preenche o resto com
   bits pseudoaleatórios de um hash do texto. Não há codificação QR (dados, Reed–Solomon, formato):
   nenhum leitor lê. Pior: o texto/URL nem é guardado no elemento, só o SVG decorativo.
2. **Export PNG não é a tela.** Formas somem (selo amarelo e botão branco do template não saem —
   SVG com `width/height:100%` sem tamanho intrínseco ao virar imagem), gradiente sai invertido,
   texto longo não quebra linha (vaza dos dois lados), blur/sombra ignorados, imagem exporta
   esticada em vez do corte `object-fit:cover` da tela, alinhamento sempre centralizado.
3. **Export SVG é decorativo.** Só fundo sólido + textos: perde gradiente, formas, imagens, QR,
   desenhos, rotação, opacidade, negrito e quebras de linha; texto sem escape quebra o XML.
4. **Cada abertura cria um projeto novo.** A inicialização sempre aplica o template "promo" com ID
   novo e salva: 3 aberturas = 3 projetos "Meu Design Pro" duplicados, e o trabalho anterior nunca
   é restaurado na tela (fica órfão na lista).
5. **Desfazer contamina outro projeto.** Abrir o Projeto A e apertar Desfazer volta ao histórico do
   projeto anterior; a próxima ação salva esse conteúdo por cima do A. Provado: A (YouTube) virou
   um quadrado em 1080×1080. Importar JSON e Novo Projeto têm o mesmo defeito de histórico global.
6. **Sliders e texto não salvam nem entram no histórico.** Opacidade, rotação, blur, raio, cor,
   fonte, texto e fundo só redesenham: fechar perde, Desfazer não desfaz só aquilo (ou nada, ou
   junto com a ação anterior quando ela finalmente salva).
7. **XSS provado em 3 vias + importação.** Nome do projeto, texto da camada e `</textarea>` no
   editor de texto executam HTML; JSON importado com `svg` malicioso no elemento QR também.
   Importação sem validação: `elements` inválido quebra a tela com toast mentiroso "JSON inválido"
   depois de já trocar o estado; prancheta de 99.999px é aceita.
8. **Não é PWA.** Manifest em `blob:` (não instalável), sem service worker (sem offline de verdade),
   um único ícone SVG 192 (sem 512/maskable), sem botão instalar/atualizar, sem versão visível,
   `user-scalable=no`.
9. **Zoom sem pan.** A 100% no celular a prancheta fica em x=-345/y=-144 com `overflow:hidden`:
   cantos inalcançáveis, sem arrastar a vista nem pinça. Alça de redimensionar mede **8px** reais
   no celular (24px × zoom 34%) — impossível de pegar com o dedo; só existe a alça do canto.
10. **Imagem entra quadrada e cortada em silêncio.** Foto 1200×300 vira caixa 460×460 `cover`
    (só o miolo aparece), sem preservar proporção nem recorte editável. Tudo em base64 no
    `localStorage` (~5 MB) com erro de cota engolido em silêncio (`catch {}`): salvou nada e o
    toast diz "adicionado". Histórico guarda até 30 cópias integrais do projeto, imagem incluída.
11. **Template e formato destroem sem avisar.** Aplicar modelo apaga elementos e desenhos da página
    sem confirmação; trocar Story→YouTube não reposiciona nada (botão fica em y=1460 numa
    prancheta de 720 de altura, fora da arte e do export).

## P1 — UX e editor
- Drawer de Ajustes cobre a arte no celular (editar texto/cor sem ver o resultado); toast cobre a
  pílula de zoom a cada ação; seletor de tema ocupa a topbar do celular; barra de ferramentas
  rola para fora da tela sem indicação (QR/Marca/Camadas escondidos no primeiro acesso).
- PC é a coluna do celular ampliada: ferramentas embaixo, laterais vazias, zoom "ajustar" limitado
  a 100%, sem painel esquerdo de biblioteca nem propriedades persistentes.
- Texto pobre: sem família de fonte, negrito/itálico/alinhamento/espaçamento na UI (campos existem
  no estado), sem edição inline (dois toques), sem auto-ajuste; redimensionar a caixa não escala a fonte.
- Sem snap/guias, alinhar/distribuir, agrupar, seleção múltipla, posição numérica, travar proporção,
  atalhos de teclado (Ctrl+Z/Delete/setas/copiar), arrastar-e-soltar/colagem de imagem.
- Elemento arrastado para fora some de vez (provado x=-5870, sem limite nem "trazer de volta");
  elemento bloqueado pode ser excluído/duplicado pelos Ajustes; páginas sem miniatura, nome ou
  reordenar, excluir sem confirmação; camadas mostram nome interno ("rect", "badge").
- Desenho: toque único (ponto) não aparece (traço com 1 ponto é ignorado no render), sem borracha,
  sem suavização/pressão, desenhos sempre acima de tudo e fora das camadas; grade é só enfeite,
  sem encaixe. Raio de forma distorce (rx no viewBox 100×100 esticado: botão vira elipse).
- Projetos: sem miniatura, busca, data, duplicar ou lixeira; excluir o projeto aberto faz ele
  "ressuscitar" ao reabrir a lista; nome do projeto não aparece na topbar; botão Salvar confunde
  (já salva sozinho, quando salva). Kit de Marca é só cor (sem logo/fonte, sem excluir cor).
- Acessibilidade: botões só com `title` (sem aria-label), drawer/modal sem Esc/foco, alvos de
  28px, emojis como ícones de camada.

## O que igualar do Canva (e onde dá para melhorar)
Igualar no editor: modelos com miniatura e busca por categoria; elementos (formas, linhas, ícones,
molduras, grades); fontes de verdade com efeitos; uploads como biblioteca reutilizável; posição/
alinhamento preciso; redimensionar para outro formato adaptando a composição (o "resize" de lá é
pago e aceita tamanho personalizado em px/mm/cm); kit de marca com logo+cores+fontes; exportar
todas as páginas ou selecionadas, PDF, PNG transparente, SVG, qualidade/tamanho controlados
(transparente/SVG e controles são pagos lá); histórico de versões; QR real como app; colaboração
e comentários (exigem servidor — fora do zero-custo).
Melhorar/diferenciar: 100% offline e local (privacidade, sem login, sem marca d'água), transparente/
SVG/PDF/resize/kit de marca grátis, QR real offline, modelos de nicho em português (costura/
Imprimolde, igreja/liturgia, viola, catálogo de WhatsApp, preço de ateliê), exportar carrossel em
lote e compartilhar direto, abrir rápido no celular fraco.
Não prometer: biblioteca de milhões de fotos/elementos licenciados e IA de nuvem (remover fundo,
Magic Edit/Expand, gerar imagem) não cabem no zero-custo; remoção de fundo local é possível com
modelo pequeno, mas pesa no celular — fase 2, opcional e rotulada. Fontes e ícones abertos
embutidos e fotos de bancos livres com atribuição são o caminho honesto.

## Plano recomendado
1. **Simulador v2 corrigido** (antes de publicar qualquer coisa): QR real, export fiel conferido
   pixel a pixel, IndexedDB, histórico por projeto, autosave de tudo, PWA real com versão e
   atualizar, pan/pinça, alças grandes, snap/alinhar, fontes embutidas, imagem com proporção e
   recorte, validações e escape em tudo, nome próprio (Canvas Studio Pro confunde com Canva).
2. Biblioteca de modelos/elementos de nicho + kit de marca completo + export PDF/lote.
3. Só depois, IA local opcional (remover fundo) se o aparelho aguentar.
