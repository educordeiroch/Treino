// app.js — casca do app: rotas, navegação inferior, barra de descanso e inicialização.

import * as bd from './db.js';
import { semearSeVazio } from './seed.js';
import { app, carregarPrefs, buscarSessaoAberta } from './estado.js';
import { registrar, rotaAtual, partes, irPara } from './roteador.js';
import { aviso, icone, fecharFolha } from './ui.js';
import { relogio, duracao } from './util.js';
import * as timer from './timer.js';
import { VERSAO } from './versao.js';

import * as vistaTreinar from './vista-treinar.js';
import * as vistaSessao from './vista-sessao.js';
import * as vistaHistorico from './vista-historico.js';
import * as vistaExercicios from './vista-exercicios.js';
import * as vistaModelos from './vista-modelos.js';
import * as vistaAjustes from './vista-ajustes.js';

const ROTAS = [
  { padrao: /^#\/treinar\/?$/, aba: 'treinar', montar: (raiz) => vistaTreinar.montar(raiz) },
  { padrao: /^#\/sessao\/?$/, aba: 'treinar', montar: (raiz) => vistaSessao.montar(raiz), desmontar: vistaSessao.desmontar },
  { padrao: /^#\/historico\/?$/, aba: 'historico', montar: (raiz) => vistaHistorico.montar(raiz) },
  { padrao: /^#\/historico\/(.+)$/, aba: 'historico', montar: (raiz, m) => vistaHistorico.montarDetalhe(raiz, decodeURIComponent(m[1])) },
  { padrao: /^#\/exercicios\/?$/, aba: 'exercicios', montar: (raiz) => vistaExercicios.montar(raiz) },
  { padrao: /^#\/exercicios\/(.+)$/, aba: 'exercicios', montar: (raiz, m) => vistaExercicios.montarDetalhe(raiz, decodeURIComponent(m[1])) },
  { padrao: /^#\/modelos\/?$/, aba: 'ajustes', montar: (raiz) => vistaModelos.montar(raiz) },
  { padrao: /^#\/modelos\/(.+)$/, aba: 'ajustes', montar: (raiz, m) => vistaModelos.montarEditor(raiz, decodeURIComponent(m[1])) },
  { padrao: /^#\/ajustes\/?$/, aba: 'ajustes', montar: (raiz) => vistaAjustes.montar(raiz) }
];

let desmontarAnterior = null;

async function renderizar(rota) {
  fecharFolha();
  if (desmontarAnterior) { try { desmontarAnterior(); } catch (e) { console.error(e); } }
  desmontarAnterior = null;

  const definicao = ROTAS.find((r) => r.padrao.test(rota));
  if (!definicao) return irPara('#/treinar', { substituir: true });
  const m = rota.match(definicao.padrao);

  // Um <main> novo a cada rota: garante que os ouvintes da tela anterior sumam.
  const antigo = document.getElementById('principal');
  const novo = document.createElement('main');
  novo.id = 'principal';
  novo.className = 'principal';
  antigo.replaceWith(novo);

  marcarAba(definicao.aba);
  try {
    await definicao.montar(novo, m);
  } catch (e) {
    console.error(e);
    novo.innerHTML = `<div class="vazio"><p>Algo deu errado ao abrir esta tela.</p><p class="texto-fraco">${e.message}</p></div>`;
  }
  desmontarAnterior = definicao.desmontar || null;
  window.scrollTo(0, 0);
}

function marcarAba(aba) {
  document.querySelectorAll('#navegacao [data-aba]').forEach((el) => {
    const ativo = el.dataset.aba === aba;
    el.classList.toggle('nav__item--ativo', ativo);
    if (ativo) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
}

// --- barra de descanso -----------------------------------------------------

function barra() { return document.getElementById('barra-descanso'); }

function desenharBarraDescanso(restante, total) {
  const el = barra();
  if (!el) return;
  el.hidden = false;
  el.classList.remove('barra-descanso--fim');
  const pct = total > 0 ? Math.max(0, Math.min(100, (restante / total) * 100)) : 0;
  el.querySelector('.barra-descanso__progresso').style.width = pct + '%';
  el.querySelector('.barra-descanso__tempo').textContent = relogio(restante);
  el.querySelector('.barra-descanso__nome').textContent = timer.exercicioAtual() || 'Descanso';
}

function barraTerminou() {
  const el = barra();
  if (!el) return;
  el.hidden = false;
  el.classList.add('barra-descanso--fim');
  el.querySelector('.barra-descanso__progresso').style.width = '100%';
  el.querySelector('.barra-descanso__tempo').textContent = '00:00';
  el.querySelector('.barra-descanso__nome').textContent = 'Descanso terminado';
  setTimeout(() => { if (!timer.ativo()) el.hidden = true; }, 6000);
}

function ligarBarraDescanso() {
  const el = barra();
  timer.aoTique(({ restante, total }) => desenharBarraDescanso(restante, total));
  timer.aoFim(({ cancelado }) => {
    if (cancelado) { el.hidden = true; return; }
    barraTerminou();
  });
  el.addEventListener('click', (ev) => {
    const acao = ev.target.closest('[data-acao]');
    if (!acao) return;
    if (acao.dataset.acao === 'menos15') timer.ajustar(-15);
    if (acao.dataset.acao === 'mais15') timer.ajustar(15);
    if (acao.dataset.acao === 'pular') { timer.parar(); el.hidden = true; }
  });
}

// --- inicialização ---------------------------------------------------------

async function pedirPersistencia() {
  if (!navigator.storage || !navigator.storage.persist) { app.armazenamentoPersistente = null; return; }
  try {
    const jaPersistente = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    app.armazenamentoPersistente = jaPersistente || await navigator.storage.persist();
  } catch (_) {
    app.armazenamentoPersistente = null;
  }
}

async function registrarAgora() {
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    reg.addEventListener('updatefound', () => {
      const novo = reg.installing;
      if (!novo) return;
      novo.addEventListener('statechange', () => {
        if (novo.state === 'installed' && navigator.serviceWorker.controller) {
          aviso('Nova versão baixada. Ela entra ao reabrir o app.', 'info', 5000);
        }
      });
    });
  } catch (e) {
    console.warn('Service worker não registrado:', e);
  }
}

function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !local) return;
  // A inicialização é assíncrona: o evento "load" pode já ter passado aqui.
  if (document.readyState === 'complete') registrarAgora();
  else window.addEventListener('load', registrarAgora, { once: true });
}

function destravarAudioNoPrimeiroToque() {
  const destravar = () => {
    timer.destravarAudio();
    document.removeEventListener('pointerdown', destravar);
    document.removeEventListener('touchstart', destravar);
  };
  document.addEventListener('pointerdown', destravar, { once: false });
  document.addEventListener('touchstart', destravar, { once: false });
}

async function iniciar() {
  document.documentElement.dataset.versao = VERSAO;
  try {
    await bd.abrir();
  } catch (e) {
    document.getElementById('principal').innerHTML =
      `<div class="vazio"><p>Não foi possível abrir o banco de dados local.</p><p class="texto-fraco">${e.message}</p></div>`;
    return;
  }

  await semearSeVazio();
  await carregarPrefs();
  await buscarSessaoAberta();
  await pedirPersistencia();

  ligarBarraDescanso();
  destravarAudioNoPrimeiroToque();
  registrarServiceWorker();

  const descanso = await timer.restaurar();
  if (descanso.expirouHa > 0) {
    aviso(`O descanso terminou há ${duracao(descanso.expirouHa)} enquanto o app estava fechado.`, 'info', 5000);
  }

  document.getElementById('navegacao').hidden = false;
  await registrar(renderizar);

  // Retomar treino em andamento ao abrir o app.
  if (app.sessaoAberta && rotaAtual() === '#/treinar') {
    const el = document.querySelector('[data-acao="retomar"]');
    if (el) el.focus({ preventScroll: true });
  }
}

document.getElementById('navegacao').addEventListener('click', (ev) => {
  const item = ev.target.closest('[data-aba]');
  if (!item) return;
  ev.preventDefault();
  irPara(item.dataset.rota);
});

iniciar();

// Exposto para depuração manual no console do Safari.
window.__treinos = { bd, app, timer, partes, VERSAO, icone };
