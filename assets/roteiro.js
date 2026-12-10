/* ============================================================
   Travel Cloud — roteiro do vídeo do protótipo.

   Uma peça só, usada em dois lugares: o editor, que grava o MP4 dentro
   do navegador de quem está usando, e o script de bancada, que renderiza
   quadro a quadro fora do ar. Se a jornada mudar, muda aqui e vale nos dois.

   Dirige um documento do protótipo: toca, digita, rola e espera, no tempo
   real do relógio — é assim que a gravação de tela enxerga.
   ============================================================ */
(function(){
'use strict';

/* As datas da viagem ficam sempre TRÊS MESES à frente do dia da gravação:
   o filme nasce com validade e nunca mostra data vencida.
   Três meses de calendário, não 90 dias corridos — o motor desenha só quatro
   meses a partir do mês corrente, e 90 dias podem cair no quinto (31/01 + 90
   = 1/05). Contando por mês, a data sempre existe na tela.
   O data-d do motor numera os meses a partir do mês corrente e não normaliza
   o ano: o terceiro mês à frente sai como "<ano de hoje>-<mês de hoje + 3>-<dia>". */
var MESES_A_FRENTE = 3, DIA_IDA = 12, DIA_VOLTA = 19;

var HOSPEDAGEM = [
  { app: true },                                   /* só age se o cliente tiver app próprio */
  { pausa: 585 },
  { toque: '[data-cat="hosp"]' },
  { pausa: 455 },
  { toque: '.mfield[data-go="destino"]' },
  { pausa: 260 },
  { digitar: 'Rio de Jan', em: '#qDest', porLetra: 62 },
  { pausa: 358 },
  { toque: '.opt[data-pick]' },                    /* segue direto para o calendário */
  { pausa: 455 },
  { toque: { dia: DIA_IDA } },
  { pausa: 292 },
  { toque: { dia: DIA_VOLTA } },
  { pausa: 455 },
  { toque: '#okDatas' },
  { conferirDatas: true },
  { pausa: 520 },
  { toque: '.btn.block[data-go="resultados"]' },
  { pausa: 715 },
  { rolar: 430, tempo: 1200 },                     /* passeia pela lista de hotéis */
  { pausa: 325 },
  { toque: '.card[data-hotel="2"] .btn' },
  { pausa: 650 },
  { rolar: 820, tempo: 1400 },                     /* fotos e descrição do hotel */
  { pausa: 260 },
  { toque: '.btn.block[data-sec="q"]' },
  { pausa: 585 },
  { pausa: 1500 },                                 /* o momento que vende: com Prime × sem Prime */
  { toque: '.oferta.com[data-opt="0:1"]' },
  { pausa: 1600 },                                 /* a gaveta do resumo subindo */
  { toque: '.btn.avancar[data-go="checkout"]' },
  { pausa: 520 },
  { rolar: 'fim', tempo: 1150 },                   /* hóspedes, já preenchidos */
  { pausa: 260 },
  { toque: '.btn.avancar[data-go="pagamento"]' },
  { pausa: 520 },
  { rolar: 'fim', tempo: 1250 },                   /* pagamento, já preenchido */
  { pausa: 195 },
  { toque: '.termo[data-check="1"]' },
  { pausa: 180 },
  { toque: '.termo[data-check="2"]' },
  { pausa: 325 },
  { toque: '.btn.avancar[data-go="conclusao"]' },
  { pausa: 1700 }
];

var PASSAGENS = [
  /* Entre os dois blocos o protótipo é recarregado, e num cliente com app
     próprio isso devolve a tela do app, não a home. Sem este passo, todo
     seletor daqui para baixo procura coisa que não está na tela. */
  { app: true },
  { pausa: 455 },
  { toque: '[data-cat="aereo"]' },
  { pausa: 455 },
  { toque: '.mfield[data-go="aereoOrigem"]' },
  { pausa: 260 },
  { digitar: 'Guarulhos', em: '#qAer', porLetra: 58 },
  { pausa: 325 },
  { toque: '.opt[data-aer]' },                     /* segue direto para o destino */
  { pausa: 390 },
  { digitar: 'Rio de Jan', em: '#qAer', porLetra: 58 },
  { pausa: 325 },
  { toque: '.opt[data-aer]' },
  { pausa: 455 },
  { toque: { dia: DIA_IDA } },
  { pausa: 292 },
  { toque: { dia: DIA_VOLTA } },
  { pausa: 455 },
  { toque: '#okDatasAer' },
  { conferirDatas: true },
  { pausa: 520 },
  { toque: '[data-buscar-aereo]' },
  { pausa: 780 },
  { rolar: 360, tempo: 1100 },                     /* passeia pelas opções de voo */
  { pausa: 180 },
  { toque: '[data-selvoo="8"]' },
  { pausa: 780 },
  { toque: '.tchip[data-tar="standard"]' },        /* Light → Standard */
  { pausa: 1400 },
  { toque: '[data-aplicar-tarifa="1"]' },
  { pausa: 650 },
  { toque: '.btn.avancar[data-go="aereoPagamento"]' },
  { pausa: 520 },
  { rolar: 'fim', tempo: 1250 },
  { pausa: 195 },
  { toque: '.termo[data-check="1"]' },
  { pausa: 180 },
  { toque: '.termo[data-check="2"]' },
  { pausa: 325 },
  { toque: '.btn.avancar[data-go="aereoConclusao"]' },
  { pausa: 1700 }
];


/* ============================================================
   FILME DO PRIME — curto, 8,8 s, feito a partir do GIF aprovado.

   Medido quadro a quadro no GIF: o aparelho entra por baixo, deitado,
   girando no sentido horário; PARA inclinado em 32°; e só então levanta
   até ficar de pé enquanto, dentro da tela, o resumo entra pela direita
   empurrando a home para a esquerda. No fim o valor desce e o bloco do
   Prime aparece em fade.

   Os tempos abaixo são os do GIF, em milissegundos, e por isso este filme
   roda sempre em velocidade 1: encurtar aqui desmonta a coreografia.
   ============================================================ */
var PRIME = [
  { pausa: 880 },
  { entrada: 1120 },
  { pausa: 160 },
  { levantar: 1040 },
  { pausa: 1760 },
  { valor: 1680 },
  { pausa: 2200 }
];

/* O valor que desce na tela.

   O cheio é o do catálogo do motor (Rio Othon Palace, quarto Standard).
   O final NÃO é o do catálogo: lá o Prime tira R$ 401,96, uns 10%, e o
   Rafael decidiu manter a queda do GIF aprovado, que é bem maior. Como o
   catálogo inteiro é fictício, o combinado é que o filme fale um número só
   — por isso a linha da economia é reescrita aqui para bater com a queda,
   em vez de contradizê-la como acontecia no GIF. Isto vale só para o filme:
   o protótipo no ar continua com os valores dele. */
var VALOR_CHEIO = 3847.28, VALOR_PRIME = 2308.37;

function suave(t){ return t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2; }
function dorme(ms){ return new Promise(function(r){ setTimeout(r, Math.max(0, ms)); }); }


/* O movimento da entrada: ganha corpo depressa e desacelera longo, com o pico
   de deslocamento a ~1/3 do trecho, como no GIF.

   A primeira versão era uma curva partida em duas, e na emenda a velocidade
   pulava de uma hora para outra — era isso que dava o tranco no meio da
   entrada. Esta é uma função só, lisa de ponta a ponta: começa e termina
   com velocidade zero, sem emenda nenhuma. */
function arranque(t){
  var g = t*t*(3 - 2*t);                 /* suaviza as duas pontas */
  return 1 - Math.pow(1 - g, 2.2);       /* e joga o peso para o começo */
}

/* A queda do valor: quase parada no começo, despenca no meio e chega
   arrastando. Medida no GIF: 4% do caminho nos primeiros 14% do tempo,
   67% aos 38%, 92% aos 62%. */
function queda(t){
  var k = 11, c = 0.34;
  function g(x){ return 1/(1+Math.exp(-k*(x-c))); }
  var a = g(0), b = g(1);
  return (g(t)-a)/(b-a);
}

function dinheiro(v){
  return 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

var ANEL_CSS =
  '#tq{position:fixed;left:0;top:0;z-index:99999;pointer-events:none;opacity:0;'+
  'width:120px;height:120px;margin:-60px 0 0 -60px}'+
  '#tq i{position:absolute;inset:0;border-radius:50%;display:block}';

function Estudio(doc, opcoes){
  opcoes = opcoes || {};
  this.d = doc;
  this.jan = doc.defaultView;
  this.vel = opcoes.vel || 1.5;
  this.aoAndar = opcoes.aoAndar || function(){};
  this.erros = [];
  this.parar = false;
  /* Relógio fixo: em vez de andar com o tempo do mundo, o filme anda de
     quadro em quadro e espera a foto de cada um. Assim o resultado não
     depende de a máquina estar rápida ou devagar — na Railway, que é mais
     lenta que a bancada, o filme em tempo real repetia quadros e dava a
     sensação de travada. O filme da navegação continua em tempo real. */
  this.fixo = !!opcoes.fixo;
  this.fps = opcoes.fps || 25;
  this.anims = [];
}

/* Empurra todas as animações vivas um quadro para a frente e devolve o
   controle a quem está fotografando. */
Estudio.prototype.umQuadro = function(){
  var dt = 1000 / this.fps, vivas = [];
  for(var i = 0; i < this.anims.length; i++){
    var a = this.anims[i];
    a.t += dt;
    var f = Math.min(1, a.t / a.dur);
    a.passo(f);
    if(f >= 1) a.pronto(); else vivas.push(a);
  }
  this.anims = vivas;
};

/* Encurta só as pausas de leitura e as rolagens. O anel de toque e as
   transições do próprio protótipo ficam na velocidade natural, senão o filme
   fica nervoso. As pausas longas — a comparação do Prime e a troca de tarifa —
   quase não encurtam, porque é quando a pessoa precisa ler. */
Estudio.prototype.ritmo = function(d){
  return Math.round(d / (d >= 1200 ? Math.min(this.vel, 1.15) : this.vel));
};
Estudio.prototype.espera = function(d){
  if(this.fixo) return this.animar(this.ritmo(d), function(){});
  return dorme(this.ritmo(d));
};
Estudio.prototype.rolo = function(){
  return this.d.getElementById('scr') || this.d.scrollingElement;
};

Estudio.prototype.instalarAnel = function(){
  var d = this.d, marca = this.jan.getComputedStyle(d.documentElement)
            .getPropertyValue('--brand').trim() || '#001489';
  var st = d.createElement('style'); st.textContent = ANEL_CSS; d.head.appendChild(st);
  var el = d.createElement('div'); el.id = 'tq';
  el.innerHTML = '<i class="anel"></i><i class="halo"></i><i class="miolo"></i>';
  d.body.appendChild(el);
  var anel = el.querySelector('.anel'), halo = el.querySelector('.halo'), miolo = el.querySelector('.miolo');
  /* cor do cliente com contorno branco: o anel precisa ler tanto sobre a faixa
     da marca (escura) quanto sobre o branco das telas internas */
  anel.style.border = '4px solid ' + marca;
  anel.style.boxShadow = '0 0 0 3px rgba(255,255,255,.98), inset 0 0 0 3px rgba(255,255,255,.98), 0 2px 10px rgba(0,0,0,.28)';
  halo.style.background = 'radial-gradient(circle,'+marca+'66 0%,'+marca+'1A 45%, transparent 70%)';
  miolo.style.background = marca;
  miolo.style.boxShadow = '0 0 0 3px rgba(255,255,255,.95), 0 2px 8px rgba(0,0,0,.3)';
  this.anel = { caixa: el, anel: anel, halo: halo, miolo: miolo };
};

Estudio.prototype.pingar = function(x, y, f){
  var a = this.anel; if(!a) return;
  a.caixa.style.transform = 'translate('+x+'px,'+y+'px)';
  a.caixa.style.opacity = '1';
  var e = 1 - Math.pow(1-f, 2);
  a.anel.style.transform = 'scale('+(0.16 + e*0.74)+')';
  a.anel.style.opacity = String(Math.max(0, 1 - Math.pow(f,1.6)*1.05));
  a.halo.style.transform = 'scale('+(0.18 + e*0.75)+')';
  a.halo.style.opacity = String(Math.max(0, 1 - f*1.4));
  var m = f < .28 ? f/.28 : Math.max(0, 1-(f-.28)/.45);
  a.miolo.style.transform = 'scale('+(0.10 + m*0.10)+')';
  a.miolo.style.opacity = String(m*0.95);
};
Estudio.prototype.apagarAnel = function(){ if(this.anel) this.anel.caixa.style.opacity = '0'; };

/* anima com requestAnimationFrame: a gravação de tela lê o que está pintado */
Estudio.prototype.animar = function(dur, passo){
  var jan = this.jan, eu = this;
  if(this.fixo){
    return new Promise(function(pronto){
      if(eu.parar || dur <= 0){ passo(1); return pronto(); }
      eu.anims.push({ t: 0, dur: dur, passo: passo, pronto: pronto });
    });
  }
  return new Promise(function(pronto){
    var t0 = jan.performance.now();
    (function quadro(agora){
      if(eu.parar) return pronto();
      /* o relógio do requestAnimationFrame é o do início do quadro, e pode vir
         ANTES do instante em que a animação foi criada: sem o piso em zero o
         primeiro quadro passa um valor negativo adiante. Dava para ver no
         preço, que piscava mais alto do que o cheio antes de começar a cair. */
      var f = Math.max(0, Math.min(1, (agora - t0) / dur));
      passo(f);
      if(f < 1) jan.requestAnimationFrame(quadro); else pronto();
    })(t0);
  });
};

Estudio.prototype.rolar = function(quanto, tempo){
  var s = this.rolo(), eu = this;
  if(!s) return dorme(200);
  var de = s.scrollTop;
  var ate = quanto === 'fim' ? (s.scrollHeight - s.clientHeight) : Math.max(0, de + quanto);
  if(Math.abs(ate - de) < 2) return this.espera(tempo || 300);
  return this.animar(Math.round((tempo || 1200) / this.vel), function(f){
    s.scrollTop = de + (ate - de) * suave(f);
  });
};

Estudio.prototype.seletorDia = function(dia){
  var h = new Date();
  return '.day[data-d="' + h.getFullYear() + '-' + (h.getMonth() + MESES_A_FRENTE) + '-' + dia + '"]';
};
Estudio.prototype.dataPorExtenso = function(dia){
  var h = new Date();
  var a = new Date(h.getFullYear(), h.getMonth() + MESES_A_FRENTE, dia);
  return ('0'+a.getDate()).slice(-2)+'/'+('0'+(a.getMonth()+1)).slice(-2)+'/'+a.getFullYear();
};

Estudio.prototype.toque = function(sel){
  var eu = this;
  if(sel && typeof sel === 'object' && sel.dia != null) sel = this.seletorDia(sel.dia);
  var el = this.d.querySelector(sel);
  if(!el){ this.erros.push('não achei ' + sel); return Promise.resolve(); }

  /* A tela tem cabeçalho e barra de ação fixos. Um alvo que cai debaixo deles
     continua "visível" pela conta crua, mas o toque acerta a barra — foi assim
     que o calendário escolheu os dias errados. Por isso a faixa segura é
     estreita e o alvo é trazido para o meio da tela. */
  var alt = this.d.documentElement.clientHeight;
  var r = el.getBoundingClientRect(), meio = r.top + r.height/2;
  var fora = (meio < 130 || meio > alt - 190) ? Math.round(meio - alt*0.45) : 0;

  return (fora ? this.rolar(fora, Math.min(1700, Math.max(520, Math.abs(fora)*1.5))) : Promise.resolve())
    .then(function(){
      var e2 = eu.d.querySelector(sel);
      if(!e2){ eu.erros.push('sumiu depois de rolar: ' + sel); return; }
      var b = e2.getBoundingClientRect();
      var x = b.left + b.width/2, y = b.top + Math.min(b.height/2, 28);
      var dur = Math.round(440 / 1), bateu = false;
      return eu.animar(dur, function(f){
        eu.pingar(x, y, f);
        if(!bateu && f > 0.27){           /* o toque acende antes do clique */
          bateu = true;
          var alvo = eu.d.querySelector(sel);
          if(alvo) alvo.click(); else eu.erros.push('sumiu na hora do toque: ' + sel);
        }
      }).then(function(){ eu.apagarAnel(); });
    });
};

Estudio.prototype.digitar = function(texto, sel, porLetra){
  var eu = this, i = 0;
  function proxima(){
    if(eu.parar || i >= texto.length) return Promise.resolve();
    var campo = eu.d.querySelector(sel);
    if(!campo){ eu.erros.push('não achei o campo ' + sel); return Promise.resolve(); }
    campo.focus();
    campo.value = campo.value + texto.charAt(i++);
    campo.dispatchEvent(new eu.jan.Event('input', { bubbles: true }));
    return eu.espera(porLetra || 62).then(proxima);
  }
  return proxima();
};

Estudio.prototype.conferirDatas = function(){
  var e = this.d.querySelector('.mfield[data-go="datas"] b, .mfield[data-go="aereoDatas"] b');
  var lido = e ? e.innerText.trim() : '(não li)';
  var esperado = this.dataPorExtenso(DIA_IDA) + ' - ' + this.dataPorExtenso(DIA_VOLTA);
  if(lido !== esperado) this.erros.push('DATAS ERRADAS: o motor ficou com "'+lido+'", eu pedi "'+esperado+'"');
  return lido === esperado;
};


/* ---------- filme do Prime ---------- */

Estudio.prototype.celular = function(){ return this.d.querySelector('.phone'); };

/* As três poses do aparelho.

   O GIF não gira o celular no plano: ele gira em 3D, deitado para trás. Eu
   medi os quatro cantos da carcaça quadro a quadro e ajustei um transform
   com perspectiva até os cantos baterem — daí saíram estes números, em
   pixels de um quadro de 800x1080. O "tombado" é onde ele para no meio do
   caminho; o "de pé" é o enquadramento final, que ainda guarda uns 3° de
   rotateY, como no GIF.

   As medidas são reescaladas pela altura real do quadro, para o filme
   continuar certo se um dia ele mudar de tamanho. */
var POSES_PRIME = {
  fora:    { tx:-170, ty: 775, rx: 88.0, ry: 16.0, rz:-17.0, s: 1.0200 },
  /* o giro todo acontece na entrada: aqui ele já chega no eixo, só deitado
     para trás. Assim o segundo movimento é levantar reto, sem torcer mais. */
  tombado: { tx:   0, ty:  64, rx: 56.5, ry:  0.0, rz:  0.0, s: 0.9534 },
  /* de pé é de pé: zero em tudo. O GIF guardava uns 3° de rotateY no quadro
     final e era isso que deixava o aparelho parecendo torto na parada. */
  pe:      { tx:   0, ty: -20, rx:  0.0, ry:  0.0, rz:  0.0, s: 1.0085 }
};
var FUNDO_MEDIDO = 1080, PERSPECTIVA = 1200;

/* Espessura do aparelho.

   A moldura do protótipo é um retângulo chapado: de frente ninguém nota, mas
   deitada a 88° ela vira uma folha de papel.

   A primeira tentativa empilhou dez camadas no eixo Z, e cada uma virou uma
   superfície 3D própria para o navegador pintar: o filme caiu para 14 quadros
   por segundo e ficou travado. Aqui a lateral é uma sombra sólida empilhada
   num elemento só, na mesma camada da tela — custa quase nada e, nos ângulos
   deste filme, lê igual. É cenário, não muda nada do protótipo no ar. */
function sombraDoCorpo(){
  var tons = ['#101D30','#0E1A2B','#0C1726','#0A1422','#091220','#08101C','#070E18'],
      fora = [], d = 3;
  for(var i = 0; i < tons.length; i++){ fora.push('0 ' + d + 'px 0 ' + tons[i]); d += 3; }
  /* sem sombra no chão de propósito: o GIF aprovado é um recorte limpo do
     aparelho, e num GIF a transparência é tudo ou nada — uma sombra desfocada
     viraria uma mancha de borda dura sobre o fundo de quem usar */
  return fora.join(',');
}

Estudio.prototype.palco = function(){
  var ph = this.celular();
  if(!ph){ this.erros.push('não achei a moldura do celular'); return; }
  var d = this.d;
  var alt = d.documentElement.clientHeight;
  this.k = alt / FUNDO_MEDIDO;

  var larg = ph.offsetWidth, altura = ph.offsetHeight;
  var raio = d.defaultView.getComputedStyle(ph).borderRadius || '46px';

  /* o palco é quem gira; a moldura passa a morar dentro dele, junto com as
     camadas da carcaça, para todas virarem no mesmo bloco */
  var palco = d.createElement('div');
  palco.id = 'tcPalco';
  palco.style.cssText = 'position:relative;flex:0 0 auto;width:' + larg + 'px;height:' + altura +
    'px;will-change:transform;visibility:hidden';
  ph.parentNode.insertBefore(palco, ph);

  var corpo = d.createElement('div');
  corpo.style.cssText = 'position:absolute;inset:-1px;border-radius:' + raio +
    ';background:#0E1A2B;box-shadow:' + sombraDoCorpo();
  palco.appendChild(corpo);
  palco.appendChild(ph);
  ph.style.setProperty('position', 'absolute', 'important');
  ph.style.setProperty('inset', '0', 'important');
  ph.style.setProperty('transform', 'none', 'important');
  /* a moldura traz uma sombra de 70px de desfoque; repintada a cada quadro
     dentro de um transform 3D, ela sozinha come quadros. Quem faz a sombra
     agora é o corpo, numa camada só */
  ph.style.setProperty('box-shadow', 'inset 0 0 0 2px #223247', 'important');

  this.palcoEl = palco;
  this.pose(POSES_PRIME.fora);
  /* o aparelho nasce escondido pelo estilo da gravação e só aparece agora,
     já posicionado: senão o primeiro quadro pega ele de pé no meio da tela */
  ph.style.setProperty('visibility', 'visible', 'important');
  palco.style.visibility = 'visible';
};

Estudio.prototype.pose = function(p){
  var ph = this.palcoEl || this.celular();
  if(!ph || !this.k) return;
  ph.style.setProperty('transition', 'none', 'important');
  ph.style.setProperty('transform',
    'perspective(' + (PERSPECTIVA * this.k).toFixed(0) + 'px) ' +
    'translate(' + (p.tx * this.k).toFixed(1) + 'px,' + (p.ty * this.k).toFixed(1) + 'px) ' +
    'rotateZ(' + p.rz.toFixed(2) + 'deg) ' +
    'rotateY(' + p.ry.toFixed(2) + 'deg) ' +
    'rotateX(' + p.rx.toFixed(2) + 'deg) ' +
    'scale(' + (p.s * this.k).toFixed(4) + ')', 'important');
};

function entrePoses(a, b, f){
  var r = {};
  for(var k in a) r[k] = a[k] + (b[k] - a[k]) * f;
  return r;
}

Estudio.prototype.cena = function(){
  var eu = this, d = this.d, jan = this.jan;
  var S = jan.TC_STATE, go = jan.TC_GO;
  if(!S || !go){ this.erros.push('o motor não expôs TC_STATE/TC_GO'); return Promise.resolve(); }
  var h = new Date();
  S.ini = new Date(h.getFullYear(), h.getMonth()+MESES_A_FRENTE, DIA_IDA);
  S.fim = new Date(h.getFullYear(), h.getMonth()+MESES_A_FRENTE, DIA_VOLTA);
  S.quartoIdx = 0;
  S.prime = true;
  go('hotel');
  var gaveta = d.getElementById('sheet');
  if(!gaveta) this.erros.push('a gaveta do resumo não montou');
  else {
    gaveta.classList.remove('fechado');
    /* No GIF o resumo começa logo abaixo da faixa da marca e vai até embaixo.
       A gaveta de verdade ocupa 70% da tela e deixa aparecer a busca de hotéis
       por cima — aqui ela é esticada para o filme ficar igual ao aprovado. */
    var faixa = d.querySelector('.hd');
    var alturaFaixa = faixa ? faixa.offsetHeight : 60;
    var medida = 'calc(100% - ' + alturaFaixa + 'px)';
    /* o max-height de 74% também segura a gaveta: mexer só na altura não
       adianta, ela continua parando no meio da tela */
    gaveta.style.setProperty('height', medida, 'important');
    gaveta.style.setProperty('max-height', medida, 'important');
    gaveta.style.setProperty('transition', 'none', 'important');
  }
  return dorme(140).then(function(){
    var vp = d.getElementById('vp');
    eu.cenaHTML = vp ? vp.innerHTML : '';
    if(!eu.cenaHTML) eu.erros.push('não consegui guardar a tela do resumo');
    go('home');
  });
};

Estudio.prototype.entrada = function(dur){
  var eu = this;
  if(!this.k) return this.espera(dur);
  return this.animar(dur, function(f){
    eu.pose(entrePoses(POSES_PRIME.fora, POSES_PRIME.tombado, arranque(f)));
  });
};

/* Levanta o aparelho e, no meio do caminho, empurra a tela. Os dois
   movimentos correm juntos de propósito: separados, o filme fica com um
   tempo morto no meio. */
Estudio.prototype.levantar = function(dur){
  var eu = this, empurrou = false;
  if(!this.k) return this.espera(dur);
  return this.animar(dur, function(f){
    eu.pose(entrePoses(POSES_PRIME.tombado, POSES_PRIME.pe, suave(f)));
    if(!empurrou && f > 0.30){ empurrou = true; eu.empurrar(Math.round(dur*0.42)); }
  });
};

Estudio.prototype.empurrar = function(dur){
  var eu = this, d = this.d, vp = d.getElementById('vp');
  if(!vp || !this.cenaHTML){ this.erros.push('não tenho a tela de destino'); return Promise.resolve(); }
  var st = d.createElement('style');
  st.textContent = '.camada{position:absolute;inset:0;overflow:hidden;background:#fff;will-change:transform}';
  d.head.appendChild(st);
  var velho = d.createElement('div'); velho.className = 'camada';
  while(vp.firstChild) velho.appendChild(vp.firstChild);
  var novo = d.createElement('div'); novo.className = 'camada';
  novo.innerHTML = this.cenaHTML;
  novo.style.transform = 'translateX(100%)';
  vp.appendChild(velho); vp.appendChild(novo);
  /* antes de deslizar, não depois: senão o valor com desconto aparece por um
     instante durante o empurrão e estraga a virada */
  this.prepararValor(novo);
  return this.animar(dur, function(f){
    var e = suave(f);
    velho.style.transform = 'translateX(' + (-100*e).toFixed(2) + '%)';
    novo.style.transform  = 'translateX(' + (100*(1-e)).toFixed(2) + '%)';
  }).then(function(){
    if(velho.parentNode) velho.parentNode.removeChild(velho);
    novo.style.transform = 'none';
  });
};

/* Deixa o resumo no estado "antes do Prime": só o valor cheio, com o bloco
   do Prime montado mas invisível. É ele que vai aparecer em fade enquanto o
   número desce. */
Estudio.prototype.prepararValor = function(raiz){
  var d = raiz || this.d;
  this.vNow  = d.querySelector('#sheet .now');
  this.vTit  = d.querySelector('#sheet .t-tit');
  this.vFrom = d.querySelector('#sheet .from');
  this.vEco  = d.querySelector('#sheet .eco2');
  if(!this.vNow){ this.erros.push('não achei o valor no resumo'); return; }
  var escondidos = [this.vTit, this.vFrom, this.vEco];
  for(var i=0;i<escondidos.length;i++){
    if(escondidos[i]){ escondidos[i].style.transition='none'; escondidos[i].style.opacity='0'; }
  }
  if(this.vFrom) this.vFrom.textContent = 'de ' + dinheiro(VALOR_CHEIO);
  var verde = this.vEco ? this.vEco.querySelector('.verde') : null;
  if(verde) verde.textContent = dinheiro(VALOR_CHEIO - VALOR_PRIME);
  this.escreverValor(VALOR_CHEIO);
};

Estudio.prototype.escreverValor = function(v){
  if(this.vNow) this.vNow.innerHTML = '<span>por</span> ' + dinheiro(v);
};

Estudio.prototype.valor = function(dur){
  var eu = this;
  if(!this.vNow) return this.espera(dur);
  return this.animar(dur, function(f){
    eu.escreverValor(VALOR_CHEIO - (VALOR_CHEIO - VALOR_PRIME) * queda(f));
    var o = Math.max(0, Math.min(1, (f - 0.25) / 0.37));
    var els = [eu.vTit, eu.vFrom, eu.vEco];
    for(var i=0;i<els.length;i++) if(els[i]) els[i].style.opacity = String(o);
  }).then(function(){ eu.escreverValor(VALOR_PRIME); });
};

Estudio.prototype.rodar = function(roteiro){
  var eu = this, i = 0;
  function passo(){
    if(eu.parar || i >= roteiro.length) return Promise.resolve();
    var p = roteiro[i++];
    eu.aoAndar(i, roteiro.length);
    var fila = Promise.resolve();
    if(p.app){
      var hot = eu.d.querySelector('.appscreen .hot');
      if(hot) fila = eu.espera(1400).then(function(){ return eu.toque('.appscreen .hot'); })
                     .then(function(){ return eu.espera(500); });
    }
    if(p.pausa)   fila = fila.then(function(){ return eu.espera(p.pausa); });
    if(p.rolar !== undefined) fila = fila.then(function(){ return eu.rolar(p.rolar, p.tempo); });
    if(p.toque)   fila = fila.then(function(){ return eu.toque(p.toque); });
    if(p.digitar) fila = fila.then(function(){ return eu.digitar(p.digitar, p.em, p.porLetra); });
    if(p.conferirDatas) fila = fila.then(function(){ eu.conferirDatas(); });
    if(p.palco)    fila = fila.then(function(){ eu.palco(); });
    if(p.cena)     fila = fila.then(function(){ return eu.cena(); });
    if(p.entrada)  fila = fila.then(function(){ return eu.entrada(p.entrada); });
    if(p.levantar) fila = fila.then(function(){ return eu.levantar(p.levantar); });
    if(p.valor)    fila = fila.then(function(){ return eu.valor(p.valor); });
    return fila.then(passo);
  }
  return passo();
};

/* quanto tempo o filme vai levar, para a barra de progresso */
function duracaoPrevista(roteiro, vel){
  var t = 0;
  roteiro.forEach(function(p){
    if(p.pausa) t += p.pausa / (p.pausa >= 1200 ? Math.min(vel,1.15) : vel);
    if(p.rolar !== undefined) t += (p.tempo || 1200) / vel;
    if(p.toque) t += 440;
    if(p.digitar) t += p.digitar.length * ((p.porLetra || 62) / vel);
    if(p.app) t += 1900;
    if(p.cena) t += 200;
    if(p.entrada) t += p.entrada;
    if(p.levantar) t += p.levantar;
    if(p.valor) t += p.valor;
  });
  return Math.round(t);
}

window.TCRoteiro = {
  HOSPEDAGEM: HOSPEDAGEM,
  PASSAGENS: PASSAGENS,
  PRIME: PRIME,
  Estudio: Estudio,
  duracaoPrevista: duracaoPrevista,
  MESES_A_FRENTE: MESES_A_FRENTE,
  DIA_IDA: DIA_IDA,
  DIA_VOLTA: DIA_VOLTA
};
})();
