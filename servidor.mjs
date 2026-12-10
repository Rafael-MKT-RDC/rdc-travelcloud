/* ============================================================
   Travel Cloud — o site inteiro num processo só.

   Na Vercel cada arquivo de api/ virava uma função separada e os estáticos
   eram servidos pela borda. Aqui é um contêiner: os mesmos handlers, as mesmas
   rotas, mas num servidor que fica de pé — e que por isso pode rodar o
   Chromium e o ffmpeg do vídeo sem depender de esteira nenhuma.

   Os handlers de api/ não foram reescritos: eles já usavam req.query,
   req.body, req.method, req.headers e res.status().json(), que é o que o
   Express entrega. O adaptador abaixo é só o encaixe.

   O armazenamento continua no Blob da Vercel, de propósito: os logos e os
   prints de app dos parceiros estão gravados nos cadastros como URLs
   absolutas, e trocar de armazenamento quebraria todas elas.
   ============================================================ */
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const PORTA = process.env.PORT || 3000;
const app = express();

/* Rede de segurança: um defeito no render de vídeo já derrubou o processo
   inteiro uma vez, e com ele a plataforma toda. Nada rodando em segundo plano
   pode ter esse poder — o erro é registrado e o site continua de pé. */
process.on('unhandledRejection', (e) => {
  console.error('promessa rejeitada sem tratamento (o site segue de pé):', e);
});
process.on('uncaughtException', (e) => {
  console.error('exceção sem tratamento (o site segue de pé):', e);
});

app.disable('x-powered-by');
/* sem o teto de 4,5 MB que a Vercel impõe no corpo da requisição */
app.use(express.json({ limit: '64mb' }));

/* --- as funções de api/, carregadas sob demanda --- */
const cache = new Map();
async function handler(nome) {
  if (cache.has(nome)) return cache.get(nome);
  const arq = path.join(RAIZ, 'api', nome + '.js');
  if (!fs.existsSync(arq)) return null;
  const mod = await import('file://' + arq);
  cache.set(nome, mod.default);
  return mod.default;
}

/* --- vídeo: aqui o render acontece no próprio contêiner ---
   Na Vercel isso precisava de uma esteira no GitHub, porque nem a função nem
   o navegador aguentam Chromium e ffmpeg. Aqui eles estão na imagem, então o
   pedido vira um trabalho em segundo plano e a consulta olha o Blob. */
const trabalhos = new Map();

/* A Railway põe o serviço para dormir quando para de chegar pedido de fora, e
   a caixa do editor promete que dá para fechar a página enquanto o filme é
   gerado. Se ninguém estiver olhando, o render de cinco minutos morreria no
   meio. Então, enquanto houver trabalho rodando, o próprio servidor se cutuca
   pela porta da rua — é o que conta como movimento para a Railway. */
let cutucada = null;
function manterAcordado() {
  const fora = process.env.RAILWAY_PUBLIC_DOMAIN
    ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN
    : (/^https?:\/\//.test(process.env.TC_BASE || '') && !/127\.0\.0\.1|localhost/.test(process.env.TC_BASE)
       ? process.env.TC_BASE.replace(/\/$/, '') : null);
  if (cutucada || !fora) return;
  cutucada = setInterval(() => {
    const rodando = [...trabalhos.values()].some(t => t.estado === 'rodando');
    if (!rodando) { clearInterval(cutucada); cutucada = null; return; }
    fetch(fora + '/', { method: 'HEAD' }).catch(() => {});
  }, 40000);
  cutucada.unref?.();
}

app.all('/api/video', async (req, res) => {
  const { conferir, tokenDaRequisicao } = await import('file://' + path.join(RAIZ, 'api', '_estado.js'));
  if (!conferir(tokenDaRequisicao(req))) return res.status(401).json({ erro: 'Faça login para continuar.' });
  const corpo = req.method === 'POST' ? (req.body || {}) : req.query;
  const slug = String(corpo.slug || '').trim();
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return res.status(400).json({ erro: 'Apelido inválido.' });

  /* Dois filmes por cliente, cada um com seu arquivo e seu trabalho:
     a navegação (o sufixo vazio, que já estava no ar) e o do Prime. */
  const filme = corpo.filme === 'prime' ? 'prime' : 'navegacao';
  const base0 = 'videos/' + slug + (filme === 'prime' ? '-prime' : '');
  const arquivo = base0 + '.mp4';
  /* o filme do Prime entrega também um GIF, transparente, que é o formato em
     que esse material é usado nas apresentações */
  const arquivoGif = filme === 'prime' ? base0 + '.gif' : null;
  const chave = slug + '|' + filme;

  async function acharNoBlob(nome) {
    if (!nome) return null;
    try {
      const { list } = await import('@vercel/blob');
      const { blobs } = await list({ prefix: nome, limit: 2 });
      /* confere o nome exato antes de aceitar: o prefixo é uma busca, não uma
         igualdade, e um filme não pode devolver o arquivo do outro */
      const lista = blobs || [];
      const achado = lista.filter(b => b.pathname === nome)[0] ||
                     (lista.length === 1 ? lista[0] : null);
      return achado ? { url: achado.url, quando: achado.uploadedAt, bytes: achado.size } : null;
    } catch (e) { return null; }   /* sem token ou Blob fora do ar */
  }

  if (req.method === 'GET') {
    const video = await acharNoBlob(arquivo);
    const gif = await acharNoBlob(arquivoGif);
    const t = trabalhos.get(chave);
    const gerando = t && t.estado === 'rodando'
      ? { desde: new Date(t.desde).toISOString(), fase: t.fase || 'preparando', pct: t.pct || 1 }
      : null;
    const falha = t && t.estado === 'falhou' ? t.erro : null;
    return res.status(200).json({ video, gif, gerando, falha });
  }

  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use GET ou POST.' });

  const jaRodando = trabalhos.get(chave);
  if (jaRodando && jaRodando.estado === 'rodando')
    return res.status(200).json({ ok: true, jaRodando: true });

  trabalhos.set(chave, { estado: 'rodando', desde: Date.now(), fase: 'preparando', pct: 1 });
  manterAcordado();
  res.status(200).json({ ok: true });

  /* em segundo plano: quem perguntar pelo GET descobre quando terminou */
  (async () => {
    try {
      const { gerar } = await import('file://' + path.join(RAIZ, 'tools', 'gerar-video.mjs'));
      const base = process.env.TC_BASE || ('http://127.0.0.1:' + PORTA);
      const r = await gerar({ slug, base, filme, vel: 1.2, aoProgresso: p => {
        const t = trabalhos.get(chave);
        if (t && t.estado === 'rodando') { t.fase = p.fase; t.pct = p.pct; }
      }});
      const t = trabalhos.get(chave);
      if (t) { t.fase = 'guardando o arquivo'; t.pct = 96; }
      const { put } = await import('@vercel/blob');
      await put(arquivo, fs.readFileSync(r.mp4), {
        access: 'public', contentType: 'video/mp4',
        addRandomSuffix: false, allowOverwrite: true
      });
      if (r.gif && arquivoGif) {
        await put(arquivoGif, fs.readFileSync(r.gif), {
          access: 'public', contentType: 'image/gif',
          addRandomSuffix: false, allowOverwrite: true
        });
      }
      fs.rmSync(path.dirname(r.mp4), { recursive: true, force: true });
      trabalhos.set(chave, { estado: 'pronto', quando: Date.now() });
      console.log('vídeo pronto: ' + chave + ' · ' + (r.bytes/1048576).toFixed(2) + ' MB' +
                  (r.bytesGif ? ' + gif ' + (r.bytesGif/1048576).toFixed(2) + ' MB' : '') + ' · ' +
                  Math.round(r.segundos) + 's · ' + r.fps + ' q/s' +
                  (r.avisos.length ? ' · avisos: ' + r.avisos.join(' | ') : ''));
    } catch (e) {
      trabalhos.set(chave, { estado: 'falhou', erro: e.message, quando: Date.now() });
      console.error('vídeo falhou: ' + chave, e);
    }
  })();
});

app.use('/api', async (req, res, next) => {
  const nome = req.path.replace(/^\//, '').split('/')[0].replace(/\.js$/, '');
  if (!nome || nome.startsWith('_')) return next();
  const fn = await handler(nome);
  if (!fn) return next();
  res.setHeader('access-control-allow-origin', '*');
  try { await fn(req, res); }
  catch (e) {
    console.error('api/' + nome, e);
    if (!res.headersSent) res.status(500).json({ erro: 'Falhou aqui dentro.' });
  }
});

/* --- estáticos, com o mesmo cache-control do vercel.json --- */
app.use('/assets', express.static(path.join(RAIZ, 'assets'), {
  setHeaders: r => r.setHeader('cache-control', 'public, max-age=0, must-revalidate')
}));
/* redirect:false de propósito: há um parceiro com o apelido "brb", e com o
   redirect ligado o /brb viraria /brb/ e nunca chegaria na página dele.
   Os arquivos de dentro (/brb/logo.png) continuam sendo servidos. */
for (const pasta of ['brb', 'docs']) {
  const p = path.join(RAIZ, pasta);
  if (fs.existsSync(p)) app.use('/' + pasta, express.static(p, { redirect: false }));
}
app.get('/', (req, res) => res.sendFile(path.join(RAIZ, 'index.html')));
app.get('/editor', (req, res) => res.sendFile(path.join(RAIZ, 'editor', 'index.html')));

/* --- /apelido vira a página do parceiro, como o rewrite do vercel.json --- */
app.get('/:slug', async (req, res, next) => {
  const slug = req.params.slug;
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return next();
  const fn = await handler('pagina');
  if (!fn) return next();
  /* no Express req.query só tem getter, então não dá para atribuir direto:
     o handler de api/pagina.js espera o apelido em req.query.slug */
  Object.defineProperty(req, 'query', {
    value: Object.assign({}, req.query, { slug }), configurable: true });
  try { await fn(req, res); }
  catch (e) { console.error('pagina', e); if (!res.headersSent) res.status(500).send('Falhou aqui dentro.'); }
});

app.use((req, res) => res.status(404).send('Não achei ' + req.path));

app.listen(PORTA, () => console.log('Travel Cloud de pé na porta ' + PORTA));
