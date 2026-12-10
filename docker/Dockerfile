# Travel Cloud na Railway.
#
# A imagem carrega Chromium e ffmpeg porque o vídeo do protótipo é renderizado
# aqui dentro — foi para isso que a plataforma saiu das funções da Vercel.
#
# Fica em docker/ e não na raiz de propósito: a Vercel continua construindo o
# mesmo repositório do jeito dela, e um Dockerfile na raiz poderia confundi-la.

FROM node:20-bookworm-slim

# ffmpeg junta os quadros; as fontes evitam que o protótipo renderize com
# fallback feio quando o Google Fonts demorar
RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg gifsicle ca-certificates fonts-liberation fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# O package.json do repositório fica INTOCADO: ele é o mesmo que a Vercel usa,
# e pôr playwright nas dependências de lá quebraria o build dela — o pacote
# baixa o navegador num postinstall e estoura o tamanho das funções.
# Aqui as dependências do servidor são instaladas por fora.
COPY package.json ./
RUN npm install --no-audit --no-fund \
      @vercel/blob@^0.27.0 \
      express@^4.21.2 \
      playwright@^1.49.0

# o navegador tem de bater com a versão que o npm acabou de resolver
RUN npx playwright install --with-deps chromium

COPY . .

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
CMD ["node", "servidor.mjs"]
