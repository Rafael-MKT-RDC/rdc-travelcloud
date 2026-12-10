/* ============================================================
   Gera o vídeo do protótipo de um cliente.

   Roda na esteira do GitHub, não no navegador de ninguém: abre a página do
   cliente que já está no ar, percorre a jornada com o MESMO roteiro que o
   editor usa (assets/roteiro.js), grava quadro a quadro e junta com ffmpeg.

   Quadro a quadro, não gravação de tela: o enquadramento é sempre o mesmo,
   a imagem não depende do monitor de ninguém e o ffmpeg pode pensar antes de
   codificar — é por isso que sai nítido onde a gravação em tempo real saía mole.

   uso: node tools/gerar-video.mjs <slug> [--base https://...] [--vel 1.5]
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
  const VEL = Number(opcoes.vel || 1.5);
  const SAIDA = opcoes.saida || path.join(RAIZ, 'saida-video', SLUG);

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

  /* captura em paralelo com a jornada, batendo com o relógio */
  let n = 0, parar = false;
  async function capturar() {
    const t0 = Date.now();
    while (!parar) {
      const falta = t0 + n * (1000 / FPS) - Date.now();
      if (falta > 2) await new Promise(r => setTimeout(r, falta));
      if (parar) break;
      try { await pag.screenshot({ path: path.join(quadros, String(n).padStart(5, '0') + '.png') }); }
      catch (e) { if (!parar) throw e; }
      n++;
    }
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

  try {
    await abrir();
    const emCurso = capturar();
    await bloco('HOSPEDAGEM');
    await abrir();                     /* o recarregar é o corte entre as jornadas */
    await bloco('PASSAGENS');
    parar = true;
    await emCurso;
  } finally {
    parar = true;
    await nav.close().catch(() => {});
  }

  if (n < FPS * 10) throw new Error(`gravação curta demais: só ${n} quadros`);

  const mp4 = path.join(SAIDA, `prototipo-${SLUG}.mp4`);
  await roda('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS),
    '-i', path.join(quadros, '%05d.png'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow',
    '-movflags', '+faststart', mp4]);
  fs.rmSync(quadros, { recursive: true, force: true });

  return { mp4, bytes: fs.statSync(mp4).size, segundos: n / FPS, largura: LARG, altura: ALT, avisos };
}

/* --- linha de comando: node tools/gerar-video.mjs <slug> [--base ...] --- */
if (process.argv[1] && import.meta.url === 'file://' + path.resolve(process.argv[1])) {
  const a = process.argv.slice(2);
  const op = (nome, padrao) => { const i = a.indexOf('--' + nome); return i >= 0 && a[i+1] ? a[i+1] : padrao; };
  const slug = a[0];
  if (!slug) { console.error('uso: node tools/gerar-video.mjs <slug> [--base https://...]'); process.exit(1); }
  const base = op('base', 'https://rdc-travelcloud.vercel.app');
  console.log(`cliente: ${slug} · ${base}/${slug}`);
  const r = await gerar({ slug, base, vel: Number(op('vel', '1.5')), saida: op('saida', null) || undefined });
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
