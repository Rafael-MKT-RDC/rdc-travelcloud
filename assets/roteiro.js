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

function suave(t){ return t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2; }
function dorme(ms){ return new Promise(function(r){ setTimeout(r, Math.max(0, ms)); }); }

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
}

/* Encurta só as pausas de leitura e as rolagens. O anel de toque e as
   transições do próprio protótipo ficam na velocidade natural, senão o filme
   fica nervoso. As pausas longas — a comparação do Prime e a troca de tarifa —
   quase não encurtam, porque é quando a pessoa precisa ler. */
Estudio.prototype.ritmo = function(d){
  return Math.round(d / (d >= 1200 ? Math.min(this.vel, 1.15) : this.vel));
};
Estudio.prototype.espera = function(d){ return dorme(this.ritmo(d)); };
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
  return new Promise(function(pronto){
    var t0 = jan.performance.now();
    (function quadro(agora){
      if(eu.parar) return pronto();
      var f = Math.min(1, (agora - t0) / dur);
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
  });
  return Math.round(t);
}

window.TCRoteiro = {
  HOSPEDAGEM: HOSPEDAGEM,
  PASSAGENS: PASSAGENS,
  Estudio: Estudio,
  duracaoPrevista: duracaoPrevista,
  MESES_A_FRENTE: MESES_A_FRENTE,
  DIA_IDA: DIA_IDA,
  DIA_VOLTA: DIA_VOLTA
};
})();
