/* ============================================================
   Gera o vídeo do protótipo de um cliente.

   Roda na esteira do GitHub, não no navegador de ninguém: abre a página do
   cliente que já está no ar, percorre a jornada com o MESMO roteiro que o
   editor usa (assets/roteiro.js), grava quadro a quadro e junta com ffmpeg.

   Quadro a quadro, não gravação de tela: o enquadramento é sempre o mesmo,
   a imagem não depende do monitor de ninguém e o ffmpeg pode pensar antes de
   codificar — é por isso que sai nítido onde a gravação em tempo real saía mole.

   uso: node tools/gerar-video.mjs <slug> [--base https://...] [--vel 1.2]
   ============================================================ */
import { chromium } from 'playwright';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const roda = promisify(execFile);
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');

const FPS = 25, LARG = 804, ALT = 904, FUNDO = '#ECEDF2';
const ESTILO = (fundo) => `html,body{background:${fundo}!important;margin:0;height:100%;
  display:flex;align-items:center;justify-content:center}.phone{transform:scale(1)!important}`;

/* Gera o vídeo de um cliente e devolve onde o arquivo ficou.
   Quadro a quadro, não gravação de tela: o enquadramento é sempre o mesmo e o
   ffmpeg pode pensar antes de codificar — é por isso que sai nítido onde a
   gravação em tempo real saía mole. */
export async function gerar(opcoes) {
  const SLUG = String(opcoes.slug || '');
  if (!/^[a-z0-9-]{1,60}$/.test(SLUG)) throw new Error('apelido inválido');
  const BASE = String(opcoes.base || process.env.TC_BASE || 'http://127.0.0.1:' + (process.env.PORT || 3000)).replace(/\/$/, '');
  const VEL = Number(opcoes.vel || 1.2);
  const SAIDA = opcoes.saida || path.join(RAIZ, 'saida-video', SLUG);
  /* avisa quem chamou em que pé está: a barra do editor sai daqui, não de um
     palpite de tempo */
  const aviso = opcoes.aoProgresso || function(){};

  const quadros = path.join(SAIDA, 'quadros');
  fs.rmSync(SAIDA, { recursive: true, force: true });
  fs.mkdirSync(quadros, { recursive: true });

  const nav = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const pag = await nav.newPage({ viewport: { width: LARG, height: ALT }, deviceScaleFactor: 1 });
  const avisos = [];
  pag.on('pageerror', e => avisos.push('erro na página: ' + e.message));

  async function abrir() {
    await pag.goto(`${BASE}/${SLUG}`, { waitUntil: 'networkidle' });
    const temMotor = await pag.evaluate(() =>
      !!(document.querySelector('[data-cat]') || document.querySelector('.appscreen')));
    if (!temMotor) throw new Error(`a página ${BASE}/${SLUG} não abriu o protótipo`);
    await pag.addStyleTag({ content: ESTILO(FUNDO) });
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

  async function bloco(qual) {
    const erros = await pag.evaluate(async ([qual, vel]) => {
      const R = window.TCRoteiro;
      const e = new R.Estudio(document, { vel });
      e.instalarAnel();
      await e.rodar(R[qual]);
      return e.erros;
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

  /* a promessa da captura é vigiada desde já: solta, uma rejeição dela
     derrubaria o processo inteiro do servidor */
  let erroDaCaptura = null;
  let emCurso = null;
  let relogio = null;   /* limpo no finally: um erro no meio deixaria o timer solto */
  try {
    aviso({ fase: 'abrindo o protótipo', pct: 2 });
    await abrir();
    /* quantos quadros o filme inteiro deve ter, para a barra ser honesta */
    const esperado = Math.max(1, Math.round(await pag.evaluate(v => {
      const R = window.TCRoteiro;
      return (R.duracaoPrevista(R.HOSPEDAGEM, v) + R.duracaoPrevista(R.PASSAGENS, v) + 2600) / 1000 * 25;
    }, VEL)));
    relogio = setInterval(() => {
      if (!parar) aviso({ fase: 'gravando a jornada', pct: Math.min(88, 4 + Math.round(n / esperado * 84)) });
    }, 1500);
    emCurso = capturar().catch(e => { erroDaCaptura = e; parar = true; });
    await bloco('HOSPEDAGEM');
    await pausarCaptura();             /* não fotografa durante o recarregar */
    await abrir();                     /* o recarregar é o corte entre as jornadas */
    pausado = false;
    await bloco('PASSAGENS');
    parar = true;
    await emCurso;
  } finally {
    parar = true;
    if (relogio) clearInterval(relogio);
    if (emCurso) await emCurso.catch(() => {});
    await nav.close().catch(() => {});
  }
  if (erroDaCaptura) throw erroDaCaptura;

  if (n < FPS * 10) throw new Error(`gravação curta demais: só ${n} quadros`);

  aviso({ fase: 'juntando os quadros', pct: 92 });
  /* Numa máquina mais lenta o laço não alcança os 25 quadros por segundo, e
     montar o filme a 25 o faz correr mais depressa do que a jornada aconteceu
     — era a diferença entre os 45s gerados aqui e os 34s da Railway. Então o
     filme é montado na cadência que a máquina realmente entregou, e só a
     saída é normalizada em 25 (o ffmpeg repete quadros). */
  const fpsReal = msGravados > 0 ? n / (msGravados / 1000) : FPS;
  const fpsEntrada = Math.min(FPS, Math.max(5, fpsReal));
  const mp4 = path.join(SAIDA, `prototipo-${SLUG}.mp4`);
  await roda('ffmpeg', ['-v', 'error', '-y', '-framerate', fpsEntrada.toFixed(3),
    '-i', path.join(quadros, '%05d.png'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow',
    '-r', String(FPS), '-movflags', '+faststart', mp4]);
  /* TC_GUARDA_QUADROS=1 preserva os PNGs: serve para conferir se a captura
     ficou contínua quando algo sair estranho */
  if (!process.env.TC_GUARDA_QUADROS) fs.rmSync(quadros, { recursive: true, force: true });

  return { mp4, bytes: fs.statSync(mp4).size, segundos: n / fpsEntrada, quadros: n, fps: Number(fpsEntrada.toFixed(2)), largura: LARG, altura: ALT, avisos };
}

/* --- linha de comando: node tools/gerar-video.mjs <slug> [--base ...] --- */
if (process.argv[1] && import.meta.url === 'file://' + path.resolve(process.argv[1])) {
  const a = process.argv.slice(2);
  const op = (nome, padrao) => { const i = a.indexOf('--' + nome); return i >= 0 && a[i+1] ? a[i+1] : padrao; };
  const slug = a[0];
  if (!slug) { console.error('uso: node tools/gerar-video.mjs <slug> [--base https://...]'); process.exit(1); }
  const base = op('base', 'https://rdc-travelcloud.vercel.app');
  console.log(`cliente: ${slug} · ${base}/${slug}`);
  const r = await gerar({ slug, base, vel: Number(op('vel', '1.2')), saida: op('saida', null) || undefined });
  console.log(`  ${(r.bytes/1048576).toFixed(2)} MB · ${r.segundos.toFixed(1)}s · ${r.largura}x${r.altura}`);
  if (r.avisos.length) { console.log('  AVISOS:'); r.avisos.forEach(x => console.log('   - ' + x)); }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import('@vercel/blob');
    const b = await put(`videos/${slug}.mp4`, fs.readFileSync(r.mp4), {
      access: 'public', contentType: 'video/mp4',
      addRandomSuffix: false, allowOverwrite: true,
      token: process.env.BLOB_READ_WRITE_TOKEN });
    console.log('  no ar: ' + b.url);
  }
}
