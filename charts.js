// charts.js — gráficos desenhados à mão em <canvas>. Sem bibliotecas.

import { dataCurta, num } from './util.js';

function cor(nome, padrao) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
  return v || padrao;
}

function ticksBonitos(min, max, alvo = 4) {
  if (max === min) { max = min + 1; }
  const bruto = (max - min) / alvo;
  const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
  const norm = bruto / mag;
  const passo = (norm >= 7.5 ? 10 : norm >= 3.5 ? 5 : norm >= 1.5 ? 2 : 1) * mag;
  const inicio = Math.floor(min / passo) * passo;
  const fim = Math.ceil(max / passo) * passo;
  const saida = [];
  for (let v = inicio; v <= fim + passo / 2; v += passo) saida.push(Math.round(v * 1e6) / 1e6);
  return saida;
}

/**
 * pontos: [{ x: timestamp, y: número, rotulo?: string }]
 * config: { tipo: 'linha' | 'barras', sufixo, casas, altura, aPartirDoZero }
 */
export function desenhar(canvas, pontos, config = {}) {
  const {
    tipo = 'linha',
    sufixo = '',
    casas = 1,
    aPartirDoZero = tipo === 'barras'
  } = config;

  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const larguraCSS = canvas.clientWidth || canvas.parentElement.clientWidth || 320;
  const alturaCSS = config.altura || 190;
  canvas.width = Math.round(larguraCSS * dpr);
  canvas.height = Math.round(alturaCSS * dpr);
  canvas.style.height = alturaCSS + 'px';

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, larguraCSS, alturaCSS);

  const corTexto = cor('--texto-fraco', '#9aa7b4');
  const corGrade = cor('--borda', '#2a323b');
  const corAcento = config.cor || cor('--acento', '#a3e635');

  ctx.font = '11px -apple-system, system-ui, sans-serif';

  if (!pontos || pontos.length === 0) {
    ctx.fillStyle = corTexto;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Sem dados suficientes ainda', larguraCSS / 2, alturaCSS / 2);
    return;
  }

  const valores = pontos.map((p) => p.y);
  let minY = aPartirDoZero ? 0 : Math.min(...valores);
  let maxY = Math.max(...valores);
  if (!aPartirDoZero) minY = Math.max(0, minY - (maxY - minY) * 0.25 || minY * 0.9);
  if (maxY === minY) { maxY = minY + Math.max(1, minY * 0.1); }

  const ticks = ticksBonitos(minY, maxY);
  minY = ticks[0];
  maxY = ticks[ticks.length - 1];

  const rotulosY = ticks.map((t) => num(t, t >= 100 ? 0 : casas) + (sufixo ? '' : ''));
  const largRotulo = Math.max(...rotulosY.map((r) => ctx.measureText(r).width));

  const padE = largRotulo + 10;
  const padD = 8;
  const padT = 12;
  const padB = 22;
  const largura = larguraCSS - padE - padD;
  const altura = alturaCSS - padT - padB;

  const paraY = (v) => padT + altura - ((v - minY) / (maxY - minY)) * altura;

  // grade + rótulos do eixo Y
  ctx.strokeStyle = corGrade;
  ctx.lineWidth = 1;
  ctx.fillStyle = corTexto;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ticks.forEach((t, i) => {
    const y = Math.round(paraY(t)) + 0.5;
    ctx.globalAlpha = i === 0 ? 0.9 : 0.45;
    ctx.beginPath();
    ctx.moveTo(padE, y);
    ctx.lineTo(padE + largura, y);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillText(rotulosY[i], padE - 6, y);
  });

  const n = pontos.length;
  const paraX = n === 1
    ? () => padE + largura / 2
    : (i) => padE + (i / (n - 1)) * largura;

  // rótulos do eixo X (no máximo 4)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = corTexto;
  const passoRotulo = Math.max(1, Math.ceil(n / 4));
  pontos.forEach((p, i) => {
    if (i % passoRotulo !== 0 && i !== n - 1) return;
    const x = tipo === 'barras' ? padE + (i + 0.5) * (largura / n) : paraX(i);
    const texto = p.rotulo || dataCurta(p.x);
    ctx.fillText(texto, Math.min(Math.max(x, padE + 12), padE + largura - 12), padT + altura + 6);
  });

  if (tipo === 'barras') {
    const passo = largura / n;
    const larguraBarra = Math.max(4, Math.min(34, passo * 0.62));
    ctx.fillStyle = corAcento;
    pontos.forEach((p, i) => {
      const x = padE + (i + 0.5) * passo - larguraBarra / 2;
      const y = paraY(p.y);
      const h = Math.max(2, padT + altura - y);
      const r = Math.min(5, larguraBarra / 2);
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.lineTo(x + larguraBarra - r, y);
      ctx.quadraticCurveTo(x + larguraBarra, y, x + larguraBarra, y + r);
      ctx.lineTo(x + larguraBarra, y + h);
      ctx.closePath();
      ctx.fill();
    });
    return;
  }

  // área sob a linha
  const grad = ctx.createLinearGradient(0, padT, 0, padT + altura);
  grad.addColorStop(0, corAcento + '55');
  grad.addColorStop(1, corAcento + '00');
  ctx.beginPath();
  ctx.moveTo(paraX(0), paraY(pontos[0].y));
  pontos.forEach((p, i) => ctx.lineTo(paraX(i), paraY(p.y)));
  ctx.lineTo(paraX(n - 1), padT + altura);
  ctx.lineTo(paraX(0), padT + altura);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // linha
  ctx.beginPath();
  pontos.forEach((p, i) => {
    const x = paraX(i), y = paraY(p.y);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = corAcento;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // pontos (só quando não polui)
  if (n <= 30) {
    const corFundo = cor('--superficie', '#14181d');
    pontos.forEach((p, i) => {
      const x = paraX(i), y = paraY(p.y);
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = corFundo;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = corAcento;
      ctx.stroke();
    });
  }

  // último valor em destaque
  const ultimo = pontos[n - 1];
  const xu = paraX(n - 1), yu = paraY(ultimo.y);
  const etiqueta = num(ultimo.y, casas) + (sufixo ? ' ' + sufixo : '');
  const larguraEtiqueta = ctx.measureText(etiqueta).width + 12;
  let ex = xu - larguraEtiqueta / 2;
  ex = Math.min(Math.max(ex, padE), padE + largura - larguraEtiqueta);
  const ey = Math.max(padT, yu - 24);
  ctx.fillStyle = corAcento;
  ctx.beginPath();
  const rr = 6;
  ctx.moveTo(ex + rr, ey);
  ctx.lineTo(ex + larguraEtiqueta - rr, ey);
  ctx.quadraticCurveTo(ex + larguraEtiqueta, ey, ex + larguraEtiqueta, ey + rr);
  ctx.lineTo(ex + larguraEtiqueta, ey + 18 - rr);
  ctx.quadraticCurveTo(ex + larguraEtiqueta, ey + 18, ex + larguraEtiqueta - rr, ey + 18);
  ctx.lineTo(ex + rr, ey + 18);
  ctx.quadraticCurveTo(ex, ey + 18, ex, ey + 18 - rr);
  ctx.lineTo(ex, ey + rr);
  ctx.quadraticCurveTo(ex, ey, ex + rr, ey);
  ctx.fill();
  ctx.fillStyle = cor('--acento-texto', '#101a04');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(etiqueta, ex + larguraEtiqueta / 2, ey + 9);
}

/** Desenha e redesenha quando o canvas muda de tamanho (rotação de tela). */
export function grafico(canvas, pontos, config = {}) {
  if (!canvas) return;
  const render = () => desenhar(canvas, pontos, config);
  render();
  if (typeof ResizeObserver === 'function') {
    if (canvas._observador) canvas._observador.disconnect();
    let largura = canvas.clientWidth;
    canvas._observador = new ResizeObserver(() => {
      if (canvas.clientWidth === largura) return;
      largura = canvas.clientWidth;
      render();
    });
    canvas._observador.observe(canvas);
  }
}

/** Barras horizontais simples em HTML (volume por grupo muscular). */
export function barrasHorizontais(itens, sufixo = 'kg') {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  return `<div class="barras-h">${itens.map((i) => `
    <div class="barras-h__linha">
      <span class="barras-h__rotulo">${i.rotulo}</span>
      <span class="barras-h__trilho"><span class="barras-h__barra" style="width:${Math.max(3, (i.valor / max) * 100)}%"></span></span>
      <span class="barras-h__valor">${num(i.valor, 0)}${sufixo ? ' ' + sufixo : ''}</span>
    </div>`).join('')}</div>`;
}
