/* Vídeo do protótipo: pede a geração e conta como está.

   Quem gera é a esteira do GitHub (.github/workflows/video.yml), porque o
   render precisa de um Chromium de verdade e do ffmpeg. Esta função só:
     GET  /api/video?slug=x   diz se já existe vídeo e se há uma geração andando
     POST /api/video {slug}   manda a esteira gerar

   O arquivo pronto vive no Blob em videos/<slug>.mp4, caminho fixo — é assim
   que o vídeo é encontrado sem ninguém precisar avisar que ficou pronto. */
import { list } from '@vercel/blob';
import { conferir, tokenDaRequisicao } from './_estado.js';

const DONO = 'Rafael-MKT-RDC';
const REPO = 'rdc-travelcloud';
const ESTEIRA = 'video.yml';

async function noGitHub(caminho, opcoes) {
  const token = process.env.GH_TOKEN;
  if (!token) { const e = new Error('sem_token'); e.semToken = true; throw e; }
  const r = await fetch('https://api.github.com/repos/' + DONO + '/' + REPO + caminho,
    Object.assign({}, opcoes, {
      headers: Object.assign({
        'authorization': 'Bearer ' + token,
        'accept': 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'travelcloud-editor'
      }, (opcoes && opcoes.headers) || {})
    }));
  return r;
}

async function arquivoDoCliente(slug) {
  const { blobs } = await list({ prefix: 'videos/' + slug + '.mp4', limit: 1 });
  const b = blobs && blobs[0];
  return b ? { url: b.url, quando: b.uploadedAt, bytes: b.size } : null;
}

async function geracaoAndando(slug) {
  try {
    const r = await noGitHub('/actions/workflows/' + ESTEIRA + '/runs?per_page=12');
    if (!r.ok) return null;
    const d = await r.json();
    /* o run-name da esteira traz o apelido, então dá para saber se a geração
       que está rodando é a deste cliente ou a de outro */
    const viva = (d.workflow_runs || []).find(x =>
      (x.status === 'queued' || x.status === 'in_progress') &&
      String(x.display_title || '').indexOf(slug) >= 0);
    if (!viva) return null;
    return { desde: viva.run_started_at || viva.created_at, link: viva.html_url };
  } catch (e) { return null; }
}

export default async function handler(req, res) {
  const quem = conferir(tokenDaRequisicao(req));
  if (!quem) return res.status(401).json({ erro: 'Faça login para continuar.' });

  const slug = String((req.method === 'POST' ? (req.body || {}).slug : req.query.slug) || '').trim();
  if (!/^[a-z0-9-]{1,60}$/.test(slug))
    return res.status(400).json({ erro: 'Apelido inválido.' });

  if (req.method === 'GET') {
    try {
      const [arq, andando] = await Promise.all([arquivoDoCliente(slug), geracaoAndando(slug)]);
      return res.status(200).json({ video: arq, gerando: andando });
    } catch (e) {
      return res.status(500).json({ erro: 'Não consegui consultar o vídeo.' });
    }
  }

  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use GET ou POST.' });

  try {
    const r = await noGitHub('/actions/workflows/' + ESTEIRA + '/dispatches', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ref: 'main', inputs: { slug } })
    });
    if (r.status === 204) return res.status(200).json({ ok: true });
    const texto = await r.text();
    if (r.status === 401 || r.status === 403)
      return res.status(500).json({ erro: 'A chave de acesso à esteira não vale mais. ' +
        'Gere outra no GitHub e troque a variável GH_TOKEN na Vercel.' });
    if (r.status === 404)
      return res.status(500).json({ erro: 'A esteira não foi encontrada. Confirme que o arquivo ' +
        '.github/workflows/video.yml está na branch main.' });
    return res.status(500).json({ erro: 'A esteira recusou o pedido (' + r.status + '): ' + texto.slice(0, 180) });
  } catch (e) {
    if (e.semToken)
      return res.status(500).json({ erro: 'Falta a variável GH_TOKEN na Vercel — sem ela eu não ' +
        'consigo acionar a esteira. Veja as instruções que eu deixei.' });
    return res.status(500).json({ erro: 'Não consegui falar com a esteira.' });
  }
}
