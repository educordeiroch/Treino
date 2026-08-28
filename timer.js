// timer.js — cronômetro de descanso baseado em timestamp, som (Web Audio),
// vibração e Screen Wake Lock. Nada de contador incremental: o tempo restante é
// sempre recalculado a partir de Date.now(), então bloquear a tela não atrapalha.

import * as bd from './db.js';

const CHAVE = 'descansoAtivo';

const preferencias = { som: true, vibracao: true };

let estado = null;      // { fimEm, duracaoSegundos, exercicioNome, exercicioId }
let intervalo = null;
let terminouEm = null;  // marca o fim para o aviso pós-retorno
const ouvintes = { tique: new Set(), fim: new Set() };

export function configurar({ som, vibracao }) {
  if (som !== undefined) preferencias.som = !!som;
  if (vibracao !== undefined) preferencias.vibracao = !!vibracao;
}

export function aoTique(fn) { ouvintes.tique.add(fn); return () => ouvintes.tique.delete(fn); }
export function aoFim(fn) { ouvintes.fim.add(fn); return () => ouvintes.fim.delete(fn); }

function emitir(conjunto, dados) {
  for (const fn of conjunto) {
    try { fn(dados); } catch (e) { console.error(e); }
  }
}

export function ativo() { return !!estado; }

export function restanteSegundos() {
  if (!estado) return 0;
  return Math.max(0, (estado.fimEm - Date.now()) / 1000);
}

export function totalSegundos() {
  return estado ? estado.duracaoSegundos : 0;
}

export function exercicioAtual() {
  return estado ? estado.exercicioNome : '';
}

function persistir() {
  return bd.gravarMeta(CHAVE, estado).catch(() => {});
}

function garantirLoop() {
  if (intervalo) return;
  intervalo = setInterval(() => {
    if (!estado) return;
    const restante = restanteSegundos();
    emitir(ouvintes.tique, { restante, total: estado.duracaoSegundos });
    if (restante <= 0) concluir();
  }, 250);
}

function pararLoop() {
  clearInterval(intervalo);
  intervalo = null;
}

function concluir(silencioso = false) {
  const info = estado;
  estado = null;
  terminouEm = Date.now();
  pararLoop();
  bd.gravarMeta(CHAVE, null).catch(() => {});
  if (!silencioso) {
    tocarAlerta();
    vibrar();
  }
  emitir(ouvintes.fim, { info, silencioso });
}

/** Inicia (ou reinicia) o descanso. */
export function iniciar(segundos, { exercicioNome = '', exercicioId = '' } = {}) {
  const dur = Math.max(5, Math.round(segundos || 0));
  estado = {
    fimEm: Date.now() + dur * 1000,
    duracaoSegundos: dur,
    exercicioNome,
    exercicioId
  };
  terminouEm = null;
  persistir();
  garantirLoop();
  emitir(ouvintes.tique, { restante: dur, total: dur });
  return estado;
}

export function parar() {
  if (!estado) return;
  estado = null;
  pararLoop();
  bd.gravarMeta(CHAVE, null).catch(() => {});
  emitir(ouvintes.fim, { info: null, silencioso: true, cancelado: true });
}

/** Soma ou subtrai segundos ao descanso em andamento. */
export function ajustar(delta) {
  if (!estado) return;
  estado.fimEm += delta * 1000;
  estado.duracaoSegundos = Math.max(5, estado.duracaoSegundos + delta);
  if (estado.fimEm <= Date.now()) return concluir();
  persistir();
  emitir(ouvintes.tique, { restante: restanteSegundos(), total: estado.duracaoSegundos });
}

/**
 * Recupera o descanso salvo (ex.: app reaberto no meio do treino).
 * Retorna { restaurado, expirouHa } para a interface avisar.
 */
export async function restaurar() {
  const salvo = await bd.lerMeta(CHAVE, null);
  if (!salvo || !salvo.fimEm) return { restaurado: false, expirouHa: 0 };
  const restante = (salvo.fimEm - Date.now()) / 1000;
  if (restante <= 0) {
    await bd.gravarMeta(CHAVE, null);
    return { restaurado: false, expirouHa: Math.round(-restante), info: salvo };
  }
  estado = salvo;
  garantirLoop();
  emitir(ouvintes.tique, { restante, total: salvo.duracaoSegundos });
  return { restaurado: true, expirouHa: 0, info: salvo };
}

// Ao voltar do segundo plano, recalcula e avisa se já acabou.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !estado) return;
  if (restanteSegundos() <= 0) concluir();
  else emitir(ouvintes.tique, { restante: restanteSegundos(), total: estado.duracaoSegundos });
});

export function terminadoRecentemente() {
  if (!terminouEm) return 0;
  return Math.round((Date.now() - terminouEm) / 1000);
}

// --- som gerado na hora (Web Audio, sem arquivo) ---------------------------

let audio = null;

/** O iOS só libera áudio dentro de um gesto do usuário: chamamos no primeiro toque. */
export function destravarAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audio) audio = new Ctx();
    if (audio.state === 'suspended') audio.resume();
  } catch (e) { /* sem áudio disponível */ }
}

function bip(frequencia, inicio, duracao, volume = 0.22) {
  const osc = audio.createOscillator();
  const ganho = audio.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequencia, inicio);
  ganho.gain.setValueAtTime(0.0001, inicio);
  ganho.gain.exponentialRampToValueAtTime(volume, inicio + 0.015);
  ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);
  osc.connect(ganho).connect(audio.destination);
  osc.start(inicio);
  osc.stop(inicio + duracao + 0.02);
}

export function tocarAlerta() {
  if (!preferencias.som) return;
  destravarAudio();
  if (!audio || audio.state !== 'running') return;
  const t = audio.currentTime;
  bip(880, t, 0.16);
  bip(1174.7, t + 0.18, 0.26);
}

export function tocarClique() {
  if (!preferencias.som || !audio || audio.state !== 'running') return;
  bip(1320, audio.currentTime, 0.05, 0.08);
}

export function vibrar(padrao = [180, 90, 180]) {
  if (!preferencias.vibracao) return;
  if (navigator.vibrate) {
    try { navigator.vibrate(padrao); } catch (e) { /* ignorado */ }
  }
}

// --- Screen Wake Lock ------------------------------------------------------

let travaTela = null;
let telaDesejada = false;

export function wakeLockSuportado() {
  return 'wakeLock' in navigator;
}

export async function manterTelaAcesa(ligar) {
  telaDesejada = !!ligar;
  if (!wakeLockSuportado()) return false;
  if (!telaDesejada) {
    if (travaTela) { try { await travaTela.release(); } catch (e) {} }
    travaTela = null;
    return false;
  }
  try {
    travaTela = await navigator.wakeLock.request('screen');
    travaTela.addEventListener('release', () => { travaTela = null; });
    return true;
  } catch (e) {
    travaTela = null;
    return false;
  }
}

export function telaAcesaAtiva() { return !!travaTela; }

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && telaDesejada && !travaTela) {
    manterTelaAcesa(true);
  }
});
