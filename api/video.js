/* Vídeo do protótipo — a parte que sobrou na Vercel.

   Quem gera os filmes é a Railway: lá o servidor tem Chromium, ffmpeg e
   gifsicle na própria imagem, e o render roda no contêiner (veja
   `servidor.mjs` e `tools/gerar-video.mjs`). Houve uma fase em que a
   geração era disparada numa esteira do GitHub porque nada disso cabia
   numa função da Vercel; essa fase acabou.

   Esta função continua aqui porque a Vercel ainda serve os parceiros
   antigos, e o editor que roda lá precisa de uma resposta honesta:

     GET  /api/video?slug=x&filme=y   diz se o arquivo já existe no Blob
     POST                              explica onde se gera, em vez de
                                       fingir que consegue

   Os dois ambientes leem o MESMO Blob, então um filme gerado na Railway
   aparece também no editor da Vercel. */
import { list } from '@vercel/blob';
import { conferir, tokenDaRequisicao } from './_estado.js';

const NA_RAILWAY = 'https://travelcloud-production.up.railway.app/editor';

async function achar(nome) {
  try {
    const { blobs } = await list({ prefix: nome, limit: 2 });
    const lista = blobs || [];
    const achado = lista.filter(b => b.pathname === nome)[0] ||
                   (lista.length === 1 ? lista[0] : null);
    return achado ? { url: achado.url, quando: achado.uploadedAt, bytes: achado.size } : null;
  } catch (e) { return null; }
}

export default async function handler(req, res) {
  if (!conferir(tokenDaRequisicao(req)))
    return res.status(401).json({ erro: 'Faça login para continuar.' });

  const corpo = req.method === 'POST' ? (req.body || {}) : (req.query || {});
  const slug = String(corpo.slug || '').trim();
  if (!/^[a-z0-9-]{1,60}$/.test(slug))
    return res.status(400).json({ erro: 'Apelido inválido.' });

  const filme = corpo.filme === 'prime' ? 'prime' : 'navegacao';
  const base = 'videos/' + slug + (filme === 'prime' ? '-prime' : '');

  if (req.method === 'GET') {
    const video = await achar(base + '.mp4');
    const gif = filme === 'prime' ? await achar(base + '.gif') : null;
    return res.status(200).json({ video, gif, gerando: null, falha: null });
  }

  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use GET ou POST.' });

  return res.status(501).json({
    erro: 'A geração de vídeo mora na Railway, não aqui. Abra o editor em ' + NA_RAILWAY +
          ' e gere por lá — o arquivo fica no mesmo armazenamento e aparece nos dois.'
  });
}
