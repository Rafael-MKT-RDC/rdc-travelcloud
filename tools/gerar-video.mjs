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

const argumentos = process.argv.slice(2);
const SLUG = argumentos[0];
if (!SLUG || /[^a-z0-9-]/.test(SLUG)) {
  console.error('uso: node tools/gerar-video.mjs <slug>   (só letras minúsculas, números e hífen)');
  process.exit(1);
}
function opcao(nome, padrao) {
  const i = argumentos.indexOf('--' + nome);
  return i >= 0 && argumentos[i + 1] ? argumentos[i + 1] : padrao;
}
const BASE = (opcao('base', 'https://rdc-travelcloud.vercel.app')).replace(/\/$/, '');
const VEL  = Number(opcao('vel', '1.5'));
const SAIDA = opcao('saida', path.join(RAIZ, 'saida-video'));

const FPS = 25, LARG = 804, ALT = 904, FUNDO = '#ECEDF2';
const ESTILO = `html,body{background:${FUNDO}!important;margin:0;height:100%;
  display:flex;align-items:center;justify-content:center}.phone{transform:scale(1)!important}`;

const quadros = path.join(SAIDA, 'quadros');
fs.rmSync(SAIDA, { recursive: true, force: true });
fs.mkdirSync(quadros, { recursive: true });

const nav = await chromium.launch();
const pag = await nav.newPage({ viewport: { width: LARG, height: ALT }, deviceScaleFactor: 1 });
const avisos = [];
pag.on('pageerror', e => avisos.push('erro na página: ' + e.message));

async function abrir() {
  await pag.goto(`${BASE}/${SLUG}`, { waitUntil: 'networkidle' });
  const temMotor = await pag.evaluate(() =>
    !!(document.querySelector('[data-cat]') || document.querySelector('.appscreen')));
  if (!temMotor) throw new Error(`a página ${BASE}/${SLUG} não abriu o protótipo`);
  await pag.addStyleTag({ content: ESTILO });
  await pag.addScriptTag({ path: path.join(RAIZ, 'assets', 'roteiro.js') });
}

/* captura em paralelo com a jornada, batendo com o relógio: no tamanho nativo
   a tirada de foto acompanha os 25 quadros por segundo sem atrasar */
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

console.log(`cliente: ${SLUG} · ritmo ${VEL}x · ${BASE}/${SLUG}`);
await abrir();
const emCurso = capturar();

await bloco('HOSPEDAGEM');
console.log(`  hospedagem: ${(n / FPS).toFixed(1)}s`);
await abrir();                       /* o recarregar é o corte entre as jornadas */
await bloco('PASSAGENS');
parar = true;
await emCurso;
console.log(`  passagens: até ${(n / FPS).toFixed(1)}s`);
await nav.close();

if (n < FPS * 10) throw new Error(`gravação curta demais: só ${n} quadros`);

const mp4 = path.join(SAIDA, `prototipo-${SLUG}.mp4`);
await roda('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS),
  '-i', path.join(quadros, '%05d.png'),
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow',
  '-movflags', '+faststart', mp4]);

const tamanho = fs.statSync(mp4).size;
console.log(`  arquivo: ${(tamanho / 1048576).toFixed(2)} MB · ${(n / FPS).toFixed(1)}s · ${LARG}x${ALT}`);
if (avisos.length) { console.log('  AVISOS:'); avisos.forEach(a => console.log('   - ' + a)); }
fs.rmSync(quadros, { recursive: true, force: true });

/* guarda no Blob num caminho fixo: assim o editor acha o vídeo pelo slug,
   sem precisar de ninguém avisando que ficou pronto */
if (process.env.BLOB_READ_WRITE_TOKEN) {
  const { put } = await import('@vercel/blob');
  const b = await put(`videos/${SLUG}.mp4`, fs.readFileSync(mp4), {
    access: 'public', contentType: 'video/mp4',
    addRandomSuffix: false, allowOverwrite: true,
    token: process.env.BLOB_READ_WRITE_TOKEN
  });
  console.log('  no ar: ' + b.url);
} else {
  console.log('  (sem BLOB_READ_WRITE_TOKEN: o arquivo ficou só em ' + mp4 + ')');
}
