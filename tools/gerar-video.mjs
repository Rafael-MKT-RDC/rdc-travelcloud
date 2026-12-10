/* ============================================================
   Gera o vídeo do protótipo de um cliente.

   Roda na esteira do GitHub, não no navegador de ninguém: abre a página do
   cliente que já está no ar, percorre a jornada com o MESMO roteiro que o
   editor usa (assets/roteiro.js), grava quadro a quadro e junta com ffmpeg.

   Quadro a quadro, não gravação de tela: o enquadramento é sempre o mesmo,
   a imagem não depende do monitor de ninguém e o ffmpeg pode pensar antes de
   codificar — é por isso que sai nítido onde a gravação em tempo real saía mole.

   uso: node tools/gerar-video.mjs <slug> [--base https://...] [--filme prime] [--vel 1.2]
   ============================================================ */
import { chromium } from 'playwright';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const roda = promisify(execFile);
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');

const FPS_PADRAO = 25;

/* Dois filmes saem daqui. O da navegação mostra a jornada inteira num quadro
   deitado; o do Prime é curto, em pé, e o celular se move dentro do quadro —
   por isso ele NÃO pode levar a regra que trava a escala da moldura, e roda
   sempre em velocidade 1 (os tempos dele são coreografia medida, encurtar
   desmonta). */
const FILMES = {
  navegacao: { larg: 804, alt:  904, fundo: '#ECEDF2', blocos: ['HOSPEDAGEM', 'PASSAGENS'],
               vel: null, travarMoldura: true,  rabo: 2600, nome: 'prototipo',
               captura: 'fotos',      ext: 'png' },
  /* O filme do Prime é gravado QUADRO A QUADRO, num relógio fixo: o roteiro
     avança 1/25 de segundo, a foto é tirada, e só então ele avança de novo.
     Sai sempre igual, rápida ou lenta a máquina — em tempo real a Railway
     repetia quadros e dava a sensação de travada. E, como cada quadro é uma
     foto de verdade, dá para pedir fundo transparente, que é como o GIF
     aprovado foi entregue. */
  prime:     { larg: 800, alt: 1080, fundo: 'transparent', blocos: ['PRIME'],
               vel: 1,    travarMoldura: false, rabo: 600,  nome: 'prime',
               captura: 'passo', ext: 'png', preparo: true, fps: 25,
               /* grava no dobro da resolução e reduz na montagem: o texto da
                  tela fica nítido de verdade */
               /* 1,5x e não 2x de propósito: medi a nitidez do texto nos dois
                  e a diferença é de 4%, mas o retrato de cada quadro cai de
                  13,8 MB para 7,8 MB — e o contêiner da Railway tem 512 MB */
               dsf: 1.5, saidaLarg: 1080, crf: 17, semFundo: true,
               gif: true, gifLarg: 800, gifCores: 128 }
};

const ESTILO = (fundo, travar) => `html,body{background:${fundo}!important;margin:0;height:100%;
  display:flex;align-items:center;justify-content:center;overflow:hidden}` +
  (travar ? '.phone{transform:scale(1)!important}'
          : '.phone{visibility:hidden!important}');

/* Gera o vídeo de um cliente e devolve onde o arquivo ficou.
   Quadro a quadro, não gravação de tela: o enquadramento é sempre o mesmo e o
   ffmpeg pode pensar antes de codificar — é por isso que sai nítido onde a
   gravação em tempo real saía mole. */
export async function gerar(opcoes) {
  const SLUG = String(opcoes.slug || '');
  if (!/^[a-z0-9-]{1,60}$/.test(SLUG)) throw new Error('apelido inválido');
  const BASE = String(opcoes.base || process.env.TC_BASE || 'http://127.0.0.1:' + (process.env.PORT || 3000)).replace(/\/$/, '');
  const F = FILMES[opcoes.filme || 'navegacao'];
  if (!F) throw new Error('filme desconhecido: ' + opcoes.filme);
  const LARG = F.larg, ALT = F.alt, FUNDO = F.fundo;
  /* o filme do Prime é movimento contínuo: 30 quadros por segundo tiram o
     tranco que 25 deixava na entrada e no empurrão */
  const FPS = F.fps || FPS_PADRAO;
  const VEL = F.vel !== null ? F.vel : Number(opcoes.vel || 1.2);
  const SAIDA = opcoes.saida || path.join(RAIZ, 'saida-video', SLUG);
  /* avisa quem chamou em que pé está: a barra do editor sai daqui, não de um
     palpite de tempo */
  const aviso = opcoes.aoProgresso || function(){};
  /* Deixa rastro no log a cada etapa. Se o contêiner for morto por falta de
     memória, o processo não consegue avisar nada — a última marca impressa é
     o que diz onde ele estava. */
  const marco = (o) => console.log('  [' + SLUG + '/' + (opcoes.filme || 'navegacao') + '] ' + o +
    ' · memória ' + Math.round(process.memoryUsage().rss / 1048576) + ' MB');

  const quadros = path.join(SAIDA, 'quadros');
  fs.rmSync(SAIDA, { recursive: true, force: true });
  fs.mkdirSync(quadros, { recursive: true });

  const nav = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const DSF = F.dsf || 1;
  const pag = await nav.newPage({ viewport: { width: LARG, height: ALT }, deviceScaleFactor: DSF });
  const avisos = [];
  pag.on('pageerror', e => avisos.push('erro na página: ' + e.message));

  async function abrir() {
    await pag.goto(`${BASE}/${SLUG}`, { waitUntil: 'networkidle' });
    const temMotor = await pag.evaluate(() =>
      !!(document.querySelector('[data-cat]') || document.querySelector('.appscreen')));
    if (!temMotor) throw new Error(`a página ${BASE}/${SLUG} não abriu o protótipo`);
    await pag.addStyleTag({ content: ESTILO(FUNDO, F.travarMoldura) });
    await pag.addScriptTag({ path: path.join(RAIZ, 'assets', 'roteiro.js') });
  }

  /* Captura em paralelo com a jornada, batendo com o relógio.

     Duas lições de produção estão aqui. A primeira: o recarregar entre as duas
     jornadas acontece enquanto este laço tira fotos, e uma foto tirada no meio
     da navegação devolve "Unable to capture screenshot". Por isso a pausa —
     e, ao voltar, o relógio é reancorado para não disparar uma rajada de
     quadros atrasados. A segunda: uma foto que falha não pode derrubar nada;
     ela é pulada, e só uma sequência longa de falhas é tratada como erro. */
  let n = 0, parar = false, pausado = false, dormindo = false, falhasSeguidas = 0;
  /* Quanto tempo de relógio a captura passou de fato fotografando (fora a
     pausa do recarregar, que é um corte). É com isso que se descobre quantos
     quadros por segundo a máquina alcançou. */
  let msGravados = 0, desde = 0;
  async function capturar() {
    let t0 = Date.now();
    desde = t0;
    while (!parar) {
      if (pausado) {
        if (desde) { msGravados += Date.now() - desde; desde = 0; }
        dormindo = true;                        /* avisa que a foto em voo já terminou */
        await new Promise(r => setTimeout(r, 30));
        t0 = Date.now() - n * (1000 / FPS);     /* reancora o relógio */
        continue;
      }
      if (!desde) desde = Date.now();
      dormindo = false;
      const falta = t0 + n * (1000 / FPS) - Date.now();
      if (falta > 2) await new Promise(r => setTimeout(r, falta));
      if (parar || pausado) continue;
      try {
        /* tempo limite curto de propósito: o padrão do Playwright é 30s, mais
           que um bloco inteiro do filme — uma foto pendurada comia a jornada
           toda em silêncio */
        await pag.screenshot({ path: path.join(quadros, String(n).padStart(5, '0') + '.png'),
                               timeout: 5000 });
        n++; falhasSeguidas = 0;
      } catch (e) {
        if (parar) break;
        falhasSeguidas++;
        if (falhasSeguidas > 40) throw e;       /* aí sim é defeito, não soluço */
        await new Promise(r => setTimeout(r, 40));
      }
    }
    if (desde) { msGravados += Date.now() - desde; desde = 0; }
  }

  /* O estúdio fica guardado na página entre uma chamada e outra: o filme do
     Prime prepara o palco e a tela de destino ANTES de a captura começar, e
     o mesmo estúdio precisa continuar valendo quando o roteiro rodar. */
  async function preparar() {
    const erros = await pag.evaluate(async (vel) => {
      const R = window.TCRoteiro;
      const e = new R.Estudio(document, { vel });
      e.instalarAnel();
      window.__tcEstudio = e;
      e.palco();
      await e.cena();
      return e.erros;
    }, VEL);
    avisos.push(...erros);
  }

  async function bloco(qual) {
    const erros = await pag.evaluate(async ([qual, vel]) => {
      const R = window.TCRoteiro;
      let e = window.__tcEstudio;
      if (!e) { e = new R.Estudio(document, { vel }); e.instalarAnel(); }
      const antes = e.erros.length;
      await e.rodar(R[qual]);
      return e.erros.slice(antes);
    }, [qual, VEL]);
    avisos.push(...erros);
  }

  /* Pausar não é só erguer a bandeira: a foto que já estava em voo continua,
     e é justamente ela que fica pendurada durante o recarregar. Aqui a pausa
     espera o laço confirmar que parou antes de deixar navegar. */
  async function pausarCaptura() {
    pausado = true;
    const limite = Date.now() + 10000;
    while (!dormindo && !parar && Date.now() < limite)
      await new Promise(r => setTimeout(r, 20));
  }

  /* Captura pelo compositor do Chromium, no lugar de foto a foto.

     No filme do Prime o aparelho se mexe em todo quadro, e a foto a foto não
     alcança 25 por segundo num quadro de 800x1080 — medi 15 com PNG e 20 com
     JPEG, contra 52 aqui. Com menos quadros do que o filme pede, o movimento
     sai aos pulos. Além disso cada quadro chega com a hora em que foi pintado,
     então a remontagem em 25 fps é feita pelo relógio: cada casa de 40 ms fica
     com o último quadro pintado até ali, que é o que um olho veria.

     O filme da navegação continua na foto a foto: ele é quase todo tela
     parada, já está no ar e funcionando, e não há por que mexer. */
  async function capturarPorScreencast(trabalho) {
    const bruto = path.join(SAIDA, 'bruto');
    fs.mkdirSync(bruto, { recursive: true });
    const cli = await pag.context().newCDPSession(pag);
    const tempos = [];
    let i = 0, fechado = false;
    cli.on('Page.screencastFrame', async (f) => {
      if (!fechado) {
        fs.writeFileSync(path.join(bruto, String(i).padStart(6, '0') + '.jpg'),
                         Buffer.from(f.data, 'base64'));
        tempos.push(Date.now());
        i++; n = i;
      }
      try { await cli.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {}
    });
    await cli.send('Page.startScreencast',
      { format: 'jpeg', quality: 95, maxWidth: LARG * DSF, maxHeight: ALT * DSF, everyNthFrame: 1 });
    const t0 = Date.now();
    await trabalho();
    await new Promise(r => setTimeout(r, 240));   /* deixa o último quadro chegar */
    fechado = true;
    try { await cli.send('Page.stopScreencast'); } catch (e) {}
    const tFim = Date.now();
    if (!tempos.length) throw new Error('o screencast não entregou quadro nenhum');
    /* A média do filme inteiro não serve: nas paradas o navegador não pinta
       nada, e isso puxa a conta para baixo sem que haja problema nenhum. O que
       interessa é a cadência ENQUANTO há movimento — a metade mais rápida dos
       intervalos. */
    const vãos = [];
    for (let v = 1; v < tempos.length; v++) vãos.push(tempos[v] - tempos[v - 1]);
    vãos.sort((x, y) => x - y);
    const rapidos = vãos.slice(0, Math.max(1, Math.round(vãos.length / 2)));
    const cadencia = 1000 / (rapidos.reduce((a2, b2) => a2 + b2, 0) / rapidos.length);
    if (cadencia < FPS)
      avisos.push('em movimento o navegador pintou ' + cadencia.toFixed(1) +
                  ' quadros/s, abaixo dos ' + FPS + ' do filme');

    let k = 0, j = 0;
    for (let t = t0; t <= tFim; t += 1000 / FPS) {
      /* o quadro MAIS PERTO da casa, não o último antes dela: com a pintura
         e a montagem em cadências parecidas, pegar o último antes repetia um
         quadro aqui e pulava outro ali — e isso se vê como tranco */
      while (j + 1 < tempos.length &&
             Math.abs(tempos[j + 1] - t) <= Math.abs(tempos[j] - t)) j++;
      fs.linkSync(path.join(bruto, String(j).padStart(6, '0') + '.jpg'),
                  path.join(quadros, String(k).padStart(5, '0') + '.jpg'));
      k++;
    }
    fs.rmSync(bruto, { recursive: true, force: true });
    return k;
  }

  /* Captura quadro a quadro, com o roteiro parado entre uma foto e outra.

     O navegador avisa que pintou um quadro, aqui a foto é tirada, e só então
     ele recebe ordem de andar mais 1/25 de segundo. Não há como repetir nem
     perder quadro: o filme sai idêntico em qualquer máquina. É mais devagar
     que o tempo real — uns 30 segundos para nove de filme — mas é o preço de
     um resultado que não depende de quem está rodando. */
  async function capturarPasso(blocos) {
    let i = 0;

    /* A foto sai em 1600x2160 e vai para o disco já reduzida ao tamanho final.

       Guardar os 222 quadros no tamanho cheio dava 90 MB, e o contêiner da
       Railway tem 512 MB no total: com o Chromium aberto em dobro de
       resolução, isso estourava e o processo era morto no meio do render —
       era por isso que o GIF não aparecia. Reduzidos, os mesmos quadros dão
       uns 55 MB, e a nitidez não muda, porque quem reduz é o lanczos e não a
       captura. Um ffmpeg só, alimentado pelo cano, faz a conta enquanto a
       gravação anda. */
    let escalador = null, fimDoEscalador = null;
    if (F.saidaLarg) {
      escalador = spawn('ffmpeg', ['-v', 'error', '-f', 'image2pipe', '-c:v', 'png', '-i', 'pipe:0',
        '-vf', 'scale=' + F.saidaLarg + ':-2:flags=lanczos',
        '-start_number', '0', path.join(quadros, '%05d.png')], { stdio: ['pipe', 'ignore', 'pipe'] });
      let reclamo = '';
      escalador.stderr.on('data', d => { reclamo += d.toString().slice(0, 2000); });
      fimDoEscalador = new Promise((ok, falhou) => {
        escalador.on('error', falhou);
        escalador.on('close', c => c === 0 ? ok() : falhou(new Error('ffmpeg da redução: ' + reclamo)));
      });
    }
    function mandar(buf) {
      if (escalador.stdin.write(buf)) return Promise.resolve();
      return new Promise(r => escalador.stdin.once('drain', r));   /* respeita o cano cheio */
    }

    await pag.exposeFunction('__tcFoto', async () => {
      const buf = await pag.screenshot({ omitBackground: !!F.semFundo, type: 'png', timeout: 15000 });
      if (escalador) await mandar(buf);
      else fs.writeFileSync(path.join(quadros, String(i).padStart(5, '0') + '.png'), buf);
      i++; n = i;                     /* a barra do editor lê n */
      return i;
    });
    const erros = await pag.evaluate(async ([blocos, vel, fps]) => {
      const R = window.TCRoteiro;
      const e = window.__tcEstudio;
      e.fixo = true; e.fps = fps;
      const antes = e.erros.length;
      let fim = false;
      const roteiro = (async () => {
        for (const b of blocos) await e.rodar(R[b]);
        fim = true;
      })();
      /* o primeiro quadro é o palco já montado, antes de qualquer passo */
      await window.__tcFoto();
      let guarda = 0;
      while (!fim && guarda++ < 20000) {
        e.umQuadro();
        await window.__tcFoto();
        await new Promise(r => setTimeout(r, 0));   /* deixa as promessas do roteiro andarem */
      }
      await roteiro;
      return e.erros.slice(antes);
    }, [blocos, VEL, FPS]);
    avisos.push(...erros);
    if (escalador) { escalador.stdin.end(); await fimDoEscalador; }
    marco('gravou ' + i + ' quadros');
    return i;
  }

  /* a promessa da captura é vigiada desde já: solta, uma rejeição dela
     derrubaria o processo inteiro do servidor */
  let erroDaCaptura = null;
  let emCurso = null;
  let relogio = null;   /* limpo no finally: um erro no meio deixaria o timer solto */
  let quadrosProntos = 0, cadenciaCerta = false;
  try {
    aviso({ fase: 'abrindo o protótipo', pct: 2 });
    await abrir();
    if (F.preparo) await preparar();
    /* quanto o filme inteiro deve durar, para a barra ser honesta */
    const previstoMs = Math.max(1000, Math.round(await pag.evaluate(([blocos, v, rabo]) => {
      const R = window.TCRoteiro;
      return blocos.reduce((t, b) => t + R.duracaoPrevista(R[b], v), 0) + rabo;
    }, [F.blocos, VEL, F.rabo])));
    const abertura = Date.now();
    relogio = setInterval(() => {
      const f = F.captura === 'screencast'
        ? (Date.now() - abertura) / previstoMs
        : n / (previstoMs / 1000 * FPS);   /* 'passo' e 'fotos' contam quadros */
      if (!parar) aviso({ fase: 'gravando a jornada', pct: Math.min(88, 4 + Math.round(f * 84)) });
    }, 1500);

    /* o roteiro inteiro, igual para as duas formas de captura */
    const rodarBlocos = async () => {
      for (let i = 0; i < F.blocos.length; i++) {
        if (i > 0) {
          await pausarCaptura();       /* não fotografa durante o recarregar */
          await abrir();               /* o recarregar é o corte entre as jornadas */
          pausado = false;
        }
        await bloco(F.blocos[i]);
      }
    };

    if (F.captura === 'passo') {
      quadrosProntos = await capturarPasso(F.blocos);
      cadenciaCerta = true;
      parar = true;
    } else if (F.captura === 'screencast') {
      quadrosProntos = await capturarPorScreencast(rodarBlocos);
      cadenciaCerta = true;            /* já remontado em 25 fps pelo relógio */
      parar = true;
    } else {
      emCurso = capturar().catch(e => { erroDaCaptura = e; parar = true; });
      await rodarBlocos();
      parar = true;
      await emCurso;
      quadrosProntos = n;
    }
  } finally {
    parar = true;
    if (relogio) clearInterval(relogio);
    if (emCurso) await emCurso.catch(() => {});
    await nav.close().catch(() => {});
  }
  if (erroDaCaptura) throw erroDaCaptura;

  if (quadrosProntos < FPS * 5) throw new Error(`gravação curta demais: só ${quadrosProntos} quadros`);

  aviso({ fase: 'juntando os quadros', pct: 92 });
  marco('juntando os quadros');
  /* Numa máquina mais lenta o laço não alcança os 25 quadros por segundo, e
     montar o filme a 25 o faz correr mais depressa do que a jornada aconteceu
     — era a diferença entre os 45s gerados aqui e os 34s da Railway. Então o
     filme é montado na cadência que a máquina realmente entregou, e só a
     saída é normalizada em 25 (o ffmpeg repete quadros). */
  const fpsReal = msGravados > 0 ? n / (msGravados / 1000) : FPS;
  const fpsEntrada = cadenciaCerta ? FPS : Math.min(FPS, Math.max(5, fpsReal));
  const mp4 = path.join(SAIDA, `${F.nome}-${SLUG}.mp4`);
  /* Quando os quadros têm transparência, o MP4 precisa de um fundo: vídeo não
     guarda alfa. O branco é o que o pessoal usa em apresentação; quem quiser o
     recorte usa o GIF. */
  /* na captura 'passo' os quadros já foram gravados no tamanho final, então
     aqui só falta o fundo (vídeo não guarda transparência) */
  const reduzir = (F.captura !== 'passo' && F.saidaLarg)
    ? 'scale=' + F.saidaLarg + ':-2:flags=lanczos' : '';
  await roda('ffmpeg', ['-v', 'error', '-y',
    ...(F.semFundo ? ['-f', 'lavfi', '-i', 'color=white:s=' + (F.saidaLarg || LARG) + 'x' +
                      Math.round((F.saidaLarg || LARG) * ALT / LARG)] : []),
    '-framerate', fpsEntrada.toFixed(3), '-i', path.join(quadros, '%05d.' + F.ext),
    ...(F.semFundo
        ? ['-filter_complex', '[0:v][1:v]overlay=shortest=1' + (reduzir ? ',' + reduzir : '')]
        : (reduzir ? ['-vf', reduzir] : [])),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', String(F.crf || 20), '-preset', 'slow',
    '-r', String(FPS), '-movflags', '+faststart', mp4]);

  /* O GIF é o entregável deste filme: transparente, como o aprovado. A
     paleta guarda uma cor para o vazio e o alfa vira tudo-ou-nada. */
  let gif = null;
  if (F.gif) {
    gif = path.join(SAIDA, `${F.nome}-${SLUG}.gif`);
    const paleta = path.join(SAIDA, 'paleta.png');
    const prep = 'fps=' + FPS + ',scale=' + (F.gifLarg || 800) + ':-1:flags=lanczos';
    await roda('ffmpeg', ['-v', 'error', '-y', '-framerate', fpsEntrada.toFixed(3),
      '-i', path.join(quadros, '%05d.' + F.ext),
      '-vf', prep + ',palettegen=max_colors=' + (F.gifCores || 128) + ':reserve_transparent=1',
      paleta]);
    /* sem pontilhado: a tela é arte chapada, e o pontilhado só engorda o
       arquivo — a foto do topo aguenta bem sem ele */
    await roda('ffmpeg', ['-v', 'error', '-y', '-framerate', fpsEntrada.toFixed(3),
      '-i', path.join(quadros, '%05d.' + F.ext), '-i', paleta,
      '-lavfi', prep + '[x];[x][1:v]paletteuse=dither=none:alpha_threshold=128',
      '-loop', '0', gif]);
    fs.rmSync(paleta, { force: true });

    /* O GIF transparente não aceita o truque de só guardar o que mudou entre
       um quadro e outro, e por isso sai enorme: 7,6 MB. O gifsicle recupera
       isso sem perder nada — medi 2,4 MB, menos que o GIF aprovado. Se ele
       não estiver na máquina, o filme segue com o arquivo grande. */
    marco('gif montado, otimizando');
    try {
      await roda('gifsicle', ['-O3', gif, '-o', gif + '.tmp']);
      fs.renameSync(gif + '.tmp', gif);
    } catch (e) {
      avisos.push('gifsicle não rodou, o GIF ficou sem otimizar: ' + e.message);
      fs.rmSync(gif + '.tmp', { force: true });
    }
  }
  /* TC_GUARDA_QUADROS=1 preserva os quadros: serve para conferir se a captura
     ficou contínua quando algo sair estranho */
  if (!process.env.TC_GUARDA_QUADROS) fs.rmSync(quadros, { recursive: true, force: true });

  return { mp4, gif, bytes: fs.statSync(mp4).size,
           bytesGif: gif ? fs.statSync(gif).size : 0,
           segundos: quadrosProntos / fpsEntrada,
           quadros: quadrosProntos, fps: Number(fpsEntrada.toFixed(2)),
           largura: LARG, altura: ALT, avisos };
}

/* --- linha de comando: node tools/gerar-video.mjs <slug> [--base ...] --- */
if (process.argv[1] && import.meta.url === 'file://' + path.resolve(process.argv[1])) {
  const a = process.argv.slice(2);
  const op = (nome, padrao) => { const i = a.indexOf('--' + nome); return i >= 0 && a[i+1] ? a[i+1] : padrao; };
  const slug = a[0];
  if (!slug) { console.error('uso: node tools/gerar-video.mjs <slug> [--base https://...]'); process.exit(1); }
  const base = op('base', 'https://travelcloud-production.up.railway.app');
  const filme = op('filme', 'navegacao');
  console.log(`cliente: ${slug} · ${base}/${slug} · filme: ${filme}`);
  const r = await gerar({ slug, base, filme, vel: Number(op('vel', '1.2')), saida: op('saida', null) || undefined });
  console.log(`  ${(r.bytes/1048576).toFixed(2)} MB · ${r.segundos.toFixed(1)}s · ${r.largura}x${r.altura}`);
  if (r.avisos.length) { console.log('  AVISOS:'); r.avisos.forEach(x => console.log('   - ' + x)); }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import('@vercel/blob');
    const b = await put(`videos/${slug}${filme === 'prime' ? '-prime' : ''}.mp4`, fs.readFileSync(r.mp4), {
      access: 'public', contentType: 'video/mp4',
      addRandomSuffix: false, allowOverwrite: true,
      token: process.env.BLOB_READ_WRITE_TOKEN });
    console.log('  no ar: ' + b.url);
  }
}
