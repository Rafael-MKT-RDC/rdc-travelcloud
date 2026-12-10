# Travel Cloud — protótipo white-label de benefício de viagens

Protótipo de navegação funcional, dentro de um smartphone desenhado em CSS, com a
marca de cada parceiro aplicada automaticamente. Serve para apresentar a
plataforma a um cliente antes de existir qualquer integração.

Não há build de front-end: o HTML, o CSS e o JS do repositório são os que o
navegador recebe. A Railway constrói uma imagem, mas só para instalar o que o
servidor precisa (Node, Chromium, ffmpeg) — o código não passa por nenhuma
ferramenta no caminho.

---

## 1. Onde isto roda

São **duas hospedagens do mesmo repositório**, lendo o **mesmo armazenamento**.
Entender isso é o primeiro passo para não se perder.

| | Railway | Vercel |
|---|---|---|
| Endereço | `travelcloud-production.up.railway.app` | `rdc-travelcloud.vercel.app` |
| O que roda | `servidor.mjs` (Express) numa imagem Docker | funções em `api/` + arquivos estáticos |
| Como constrói | `docker/Dockerfile`, apontado por `railway.json` | o jeito padrão da Vercel, guiado por `vercel.json` |
| Gera vídeo | **sim** — tem Chromium, ffmpeg e gifsicle na imagem | **não** — a função não aguenta |
| Para que serve hoje | é onde tudo acontece | mantém no ar os links antigos já entregues |

Os parceiros **não** vivem no repositório: vivem no Vercel Blob, num arquivo só
(`estado/travelcloud.json`). Por isso um parceiro salvo em qualquer um dos dois
aparece nos dois, e um vídeo gerado na Railway aparece também no editor da Vercel.

O que mora no Blob:

```
estado/travelcloud.json      cadastro: e-mails, senha (hash) e todos os parceiros
marcas/<arquivo>             logos e prints de app enviados pelo editor
videos/<slug>.mp4            filme da navegação
videos/<slug>-prime.mp4      filme do Prime, fundo branco
videos/<slug>-prime.gif      filme do Prime, sem fundo
```

Os três `videos/...` têm caminho fixo de propósito: é assim que o editor acha o
arquivo sem ninguém precisar avisar que ficou pronto.

---

## 2. Criar ou editar um parceiro

Abra **`/editor`**, entre com um dos e-mails autorizados, preencha e salve.
O link entra no ar na hora, em `/<apelido>`. **Não** se cria pasta, nem arquivo,
nem commit — isso era o jeito antigo e acabou.

A rota `/:slug` monta a página na hora (`api/pagina.js`), lendo o cadastro do
Blob e injetando o bloco `window.TC` do parceiro:

```js
window.TC = {
  cliente : "BRB",                  // nome, aparece nos textos
  rotulo  : "Viagens",              // nome do benefício no header
  logo    : "https://.../logo.png", // null = espaço reservado
  prime   : true,                   // mostrar os blocos RDC Prime
  cores   : { brand: "#00AEEF" },   // ÚNICA cor obrigatória
  appProprio: {                     // parceiro que já tem app próprio
    ativo   : true,
    imagem  : "https://.../app-home.jpg",
    hotspot : { x:2.4, y:35.8, w:95, h:6.4 }   // o botão "Viagens", em % da imagem
  }
};
```

---

## 3. O motor do protótipo

`assets/tc.js` (telas, navegação, estado da viagem) e `assets/tc.css` (estilo,
sem nenhuma cor de marca escrita direto). O destino, as datas e o número de
hóspedes escolhidos alimentam todas as telas seguintes: barra de busca, contagem
de resultados, noites, check-in/check-out, prazo de reembolso, total,
parcelamento e a economia do Prime.

### As cores

| Token | O que é |
|---|---|
| `--brand` | cor principal do parceiro |
| `--brand-dark` | fecha o degradê das faixas, estado pressionado |
| `--brand-light` | intervalo de datas, chips, faixas claras |
| `--brand-ink` | texto por cima da cor principal (branco ou grafite, pelo contraste) |
| `--accent` | laranja do RDC Prime — igual para todos |

**Só `--brand` é obrigatório.** Os outros três saem dela por uma conta em HSL,
e a mesma fórmula vive em dois lugares, de propósito: `derivar()` em
`assets/tc.js` e em `assets/editor.js`, para a prévia do editor bater com a
página publicada. Se mexer numa, mexa na outra.

Nunca mudam por parceiro: neutros de texto e borda, verde de sucesso, dourado
das estrelas, laranja do Prime, fotos, tipografia e espaçamentos.

---

## 4. Os dois vídeos

Ambos saem do editor, por parceiro, com a marca aplicada. O roteiro dos dois
vive em **`assets/roteiro.js`**; quem grava é **`tools/gerar-video.mjs`**.

**Vídeo do protótipo** (`navegacao`) — a jornada inteira, hospedagem e
passagens, uns 50 segundos, 804×904, fundo cinza claro. Gravado em tempo real,
foto a foto, enquanto o roteiro navega de verdade pelo protótipo: ele toca,
digita, rola e espera.

**Vídeo do Prime** (`prime`) — curto, 8,9 segundos, 1080×1458 no MP4 e 800×1080
no GIF. O aparelho entra deitado girando em 3D, para de pé no resumo da reserva
e o valor desce até o preço com o Prime. Reproduz um GIF aprovado pelo cliente:
os ângulos saíram de medir os quatro cantos da carcaça quadro a quadro naquele
arquivo.

Duas coisas do filme do Prime que parecem defeito e não são:

- **O valor final não é o do catálogo.** O motor dá R$ 3.847,28 → R$ 3.445,32
  (uns 10%). O filme desce até R$ 2.308,37, que é a queda do GIF aprovado, por
  decisão do Rafael — o catálogo inteiro é fictício. A linha da economia é
  reescrita junto, para a tela não se contradizer. Está em `VALOR_CHEIO` e
  `VALOR_PRIME`, no `roteiro.js`.
- **A tela de destino é HTML congelado.** O roteiro monta o resumo da reserva
  antes de a gravação começar, guarda o HTML e usa essa cópia no empurrão. Não
  é navegação de verdade ali — é o que torna o filme independente de acertar
  uma sequência de toques.

---

## 5. Como o render funciona

```
editor  --POST /api/video {slug, filme}-->  servidor.mjs
                                              |
                                              +-- tools/gerar-video.mjs
                                              |     abre /<slug> no Chromium
                                              |     roda o roteiro, grava os quadros
                                              |     monta com ffmpeg (+ gifsicle no GIF)
                                              +-- guarda no Blob
editor  --GET  /api/video?slug&filme------>  diz se está gerando e onde está o arquivo
```

Há **duas formas de capturar**, escolhidas por filme em `FILMES`, dentro de
`gerar-video.mjs`:

- `captura: 'fotos'` — tempo real. O roteiro corre no relógio do mundo e um laço
  tira fotos tentando manter 25 por segundo. É o da navegação, que é quase todo
  tela parada.
- `captura: 'passo'` — relógio fixo. O roteiro anda 1/25 de segundo, a foto é
  tirada, e só então ele anda de novo. Não repete nem perde quadro, e sai
  idêntico em qualquer máquina. É o do Prime, que é movimento contínuo.

O modo `passo` também é o que permite **fundo transparente**: cada quadro é uma
foto de verdade, tirada com `omitBackground`, e o GIF sai recortado.

### O teto de memória

O contêiner da Railway tem **512 MB no total** — é o teto do plano. O render já
foi morto por estourar isso, e quando isso acontece o processo não consegue
avisar nada: ele simplesmente reinicia. Duas defesas:

- Os quadros vão para o disco **já reduzidos**, por um ffmpeg alimentado por
  cano enquanto a gravação anda. Guardá-los no tamanho cheio dava 90 MB; assim
  dão 44 MB, e a nitidez não muda, porque quem reduz é o lanczos.
- A captura é em **1,5×** e não 2×. Medi a nitidez do texto nos dois: diferença
  de 4%, que não se vê, mas o retrato de cada quadro cai de 13,8 MB para 7,8 MB.

O log imprime uma marca a cada etapa, com a memória em uso. Se faltar memória de
novo, **a última marca impressa diz onde parou** — é o único rastro que sobra.

O filme do Prime leva uns cinco minutos na Railway: a gravação é rápida, mas as
duas passagens do GIF (uma para escolher as cores, outra para pintar) custam
mais de três minutos naquela CPU. Aqui as mesmas contas levam 2 segundos.

### Por que o GIF passa pelo gifsicle

Um GIF transparente não pode guardar só o que mudou entre um quadro e outro, e
por isso nasce enorme: 7,6 MB. O `gifsicle -O3` derruba para 2,4 MB sem perder
nada, e ainda junta os quadros parados (97 quadros com durações variáveis, mesma
duração total). Ele está na imagem; se sumir, o filme segue com o arquivo
grande e um aviso no log.

---

## 6. Publicar uma mudança

Commit na branch `main`. A Railway reconstrói e publica sozinha; a Vercel
também. Não há etapa manual.

Duas regras que já custaram caro:

- **`package.json` não se mexe.** Ele é o mesmo que a Vercel usa. Pôr
  `playwright` nas dependências de lá quebra o build: o pacote baixa um
  navegador num postinstall e estoura o tamanho das funções. As dependências do
  servidor são instaladas por fora, no `docker/Dockerfile`.
- **O Dockerfile fica em `docker/`, não na raiz**, para a Vercel não se
  confundir. O `railway.json` aponta para ele. No painel da Railway o
  construtor aparece como "RAILPACK" — o `railway.json` manda mais, e o log do
  build mostra o Dockerfile sendo usado.

---

## 7. Armadilhas já pagas

Coisas que parecem bug e têm explicação, ou que foram testadas e descartadas.
Estão comentadas no código também, onde doem.

- **Fechar a gaveta do resumo tocando fora** foi testado e descartado. Não
  reintroduzir sem combinar.
- **Cortar as laterais da imagem do protótipo** foi testado e descartado: a tela
  do app do parceiro entra na largura cheia, e o que sobra embaixo é preenchido
  com a cor amostrada da base.
- **O arquivo de vídeo no Blob tem sempre o mesmo endereço** e vem com cache de
  um ano. O editor pendura a data de envio no endereço; sem isso, "Gerar de
  novo" continuava mostrando o vídeo antigo.
- **A consulta olha a esteira ANTES do arquivo.** Quem já tem vídeo e pediu
  outro continua com um arquivo no Blob o tempo todo; lendo o arquivo primeiro,
  a caixa dava a geração por pronta na hora e a barra nem aparecia.
- **O relógio do `requestAnimationFrame`** é o do início do quadro e pode vir
  antes do instante em que a animação foi criada. Sem piso em zero, o primeiro
  quadro passava um valor negativo adiante — dava para ver o preço piscando mais
  alto que o cheio antes de começar a cair.
- **`/brb` precisa de `redirect:false`** no estático: há um parceiro com o
  apelido `brb`, e com o redirect ligado `/brb` virava `/brb/` e nunca chegava
  na página dele.
- **`req.query` é só de leitura no Express**, por isso a rota `/:slug` usa
  `Object.defineProperty` para entregar o slug do jeito que `api/pagina.js`
  espera.
- **Promessa rejeitada sem tratamento derruba o Node inteiro** e, com ele, o
  site. O servidor tem guarda para isso; já aconteceu de uma foto falhar no meio
  de um render e levar a plataforma junto.
- **A Railway dorme quando para de chegar pedido de fora.** Enquanto há trabalho
  rodando, o servidor se cutuca pela porta da rua a cada 40 segundos — senão um
  render de cinco minutos morreria quando a pessoa fechasse a página, que é
  justamente o que a caixa diz que pode fazer.

---

## 8. Mapa dos arquivos

```
servidor.mjs            o site inteiro num processo só (Railway)
railway.json            manda usar o docker/Dockerfile
docker/Dockerfile       imagem com Chromium, ffmpeg e gifsicle
vercel.json             reescrita /:slug e cache, na Vercel

index.html              galeria pública dos protótipos
editor/index.html       editor interno

assets/tc.js            motor do protótipo
assets/tc.css           estilo do protótipo
assets/editor.js        editor: formulário, prévia, imagens, QR, vídeos
assets/editor.css       estilo do editor
assets/roteiro.js       roteiro dos dois filmes, usado pelo render
assets/img/             fotos (sem cor de marca — servem para todos)

tools/gerar-video.mjs   grava e monta os filmes (módulo e linha de comando)

api/_estado.js          cadastro no Blob: ler, gravar, login
api/entrar.js           login
api/dados.js            salvar o cadastro
api/pagina.js           monta /<slug> na hora
api/arquivo.js          recebe logo e print de app
api/brand.js            captura logo e cor a partir do site do parceiro
api/video.js            só na Vercel: diz onde o vídeo está, e que gerar é na Railway
```

O `?v=22` nos `<script>` e `<link>`, e o `const V = '22'` em `api/pagina.js`,
são só quebra de cache antiga. Os assets já são servidos com
`must-revalidate`, então **não é preciso mexer nesse número** ao trocar um
arquivo: o navegador confere a cada visita.

Para gerar um filme fora da plataforma, pela linha de comando:

```
node tools/gerar-video.mjs <apelido> --filme prime \
     --base https://travelcloud-production.up.railway.app
```

---

## 9. Pendências conhecidas

- **O repositório é público e `api/_estado.js` traz a senha padrão e os e-mails
  autorizados em texto.** A senha guardada no Blob é o que vale para entrar, mas
  enquanto for a padrão, ela está publicada. Resolver é fechar o repositório,
  trocar a senha, e tirar os dois do código para variáveis de ambiente.
- **A Vercel e a Railway servem o mesmo cadastro.** Enquanto as duas estiverem
  no ar, uma mudança de comportamento precisa valer nas duas.
- **`sleepApplication` está ligado na Railway**: a primeira visita depois de um
  tempo parado demora. Medido em 10/12/2026, com o serviço dormindo de verdade:
  **2,9 s na primeira visita**, 0,2 s nas seguintes — o pedido não é recusado,
  ele espera o serviço subir. A cutucada do item anterior cobre o render, não a
  visita.

  Ficou combinado desligar o sono quando a conta virar paga, **medindo antes
  quanto custa ficar sempre de pé**. O consumo parado é de uns 0,044 GB de
  memória e CPU zerada; sempre ligado, isso dá por volta de 32 GB-hora por mês,
  e o preço por GB-hora está no plano. Com o sono ligado, só se paga o tempo
  acordado.
- **512 MB é o teto do plano**. Com um plano maior esse aperto some e o render
  fica mais folgado.
