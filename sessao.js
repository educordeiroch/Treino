// sessao.js — regras da sessão de treino. Tudo é gravado no IndexedDB a cada
// alteração, então fechar o app no meio do treino não perde nada.

import * as bd from './db.js';
import { uid, porId } from './util.js';
import { ultimasExecucoes } from './estatisticas.js';
import { app } from './estado.js';

export async function iniciarSessao(modelo) {
  const agora = Date.now();
  const sessao = {
    id: uid('s'),
    inicioEm: agora,
    fimEm: null,
    modeloId: modelo && modelo.id ? modelo.id : null,
    tipoSessao: (modelo && modelo.tipoSessao) || 'Livre',
    nomeTreino: (modelo && modelo.nome) || 'Treino livre',
    anotacoes: '',
    status: 'aberta',
    plano: (modelo && modelo.itens ? modelo.itens : []).map((i) => ({ ...i })),
    cardioPlanejado: modelo && modelo.cardio ? { ...modelo.cardio } : null
  };
  await bd.salvar('sessoes', sessao);
  app.sessaoAberta = sessao;
  return sessao;
}

export async function carregarSessao(id) {
  return bd.obter('sessoes', id);
}

/** Junta tudo que a tela de treino precisa em uma consulta só. */
export async function contexto(sessao) {
  const exercicios = porId(await bd.todos('exercicios'));
  const series = await bd.seriesDaSessao(sessao.id);
  const cardios = await bd.cardioDaSessao(sessao.id);
  const idsPlano = sessao.plano.map((i) => i.exercicioId);
  const idsExtras = [...new Set(series.map((s) => s.exercicioId))].filter((id) => !idsPlano.includes(id));
  const ids = [...idsPlano, ...idsExtras];
  const ultimas = await ultimasExecucoes(ids, sessao.id);

  const porExercicio = new Map();
  for (const id of ids) porExercicio.set(id, []);
  for (const s of series) {
    if (!porExercicio.has(s.exercicioId)) porExercicio.set(s.exercicioId, []);
    porExercicio.get(s.exercicioId).push(s);
  }
  for (const lista of porExercicio.values()) lista.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));

  return { sessao, exercicios, series, porExercicio, ultimas, cardio: cardios[0] || null, idsExtras };
}

export async function salvarSessao(sessao) {
  await bd.salvar('sessoes', sessao);
  if (app.sessaoAberta && app.sessaoAberta.id === sessao.id) app.sessaoAberta = sessao;
  return sessao;
}

export async function registrarSerie(sessao, dados) {
  const serie = {
    id: dados.id || uid('se'),
    sessaoId: sessao.id,
    exercicioId: dados.exercicioId,
    ordem: dados.ordem,
    reps: Number(dados.reps) || 0,
    cargaKg: Number(dados.cargaKg) || 0,
    rpe: dados.rpe === undefined || dados.rpe === null || dados.rpe === '' ? null : Number(dados.rpe),
    aquecimento: !!dados.aquecimento,
    falha: !!dados.falha,
    dataEm: dados.dataEm || Date.now()
  };
  await bd.salvar('series', serie);
  return serie;
}

export function removerSerie(id) {
  return bd.remover('series', id);
}

export async function salvarCardio(sessao, dados) {
  const registro = {
    id: dados.id || uid('c'),
    sessaoId: sessao.id,
    modalidade: dados.modalidade || 'bike',
    duracaoMin: Number(dados.duracaoMin) || 0,
    nivel: dados.nivel === '' || dados.nivel === null || dados.nivel === undefined ? null : Number(dados.nivel),
    distanciaKm: dados.distanciaKm === '' || dados.distanciaKm === null || dados.distanciaKm === undefined
      ? null : Number(dados.distanciaKm),
    dataEm: dados.dataEm || Date.now()
  };
  await bd.salvar('cardio', registro);
  return registro;
}

export function removerCardio(id) {
  return bd.remover('cardio', id);
}

export async function adicionarAoPlano(sessao, exercicioId) {
  const ex = await bd.obter('exercicios', exercicioId);
  sessao.plano.push({
    exercicioId,
    seriesAlvo: 3,
    repsAlvoMin: 8,
    repsAlvoMax: 12,
    descansoSegundos: ex ? ex.descansoPadraoSegundos : 90
  });
  return salvarSessao(sessao);
}

/** Remove o exercício do plano do dia, preservando as séries já registradas. */
export async function tirarDoPlano(sessao, exercicioId) {
  sessao.plano = sessao.plano.filter((i) => i.exercicioId !== exercicioId);
  return salvarSessao(sessao);
}

export async function finalizarSessao(sessao) {
  sessao.fimEm = Date.now();
  sessao.status = 'concluida';
  await bd.salvar('sessoes', sessao);
  app.sessaoAberta = null;
  return sessao;
}

export async function descartarSessao(sessao) {
  await bd.removerPorIndice('series', 'sessaoId', sessao.id);
  await bd.removerPorIndice('cardio', 'sessaoId', sessao.id);
  await bd.remover('sessoes', sessao.id);
  if (app.sessaoAberta && app.sessaoAberta.id === sessao.id) app.sessaoAberta = null;
}

/** Apaga uma sessão concluída junto com séries e cardio. */
export async function apagarSessao(sessaoId) {
  await bd.removerPorIndice('series', 'sessaoId', sessaoId);
  await bd.removerPorIndice('cardio', 'sessaoId', sessaoId);
  await bd.remover('sessoes', sessaoId);
}

/**
 * Sugestão de carga/reps para a série n:
 * 1) a última série já registrada hoje neste exercício (o que está valendo agora);
 * 2) a mesma série da última vez que o exercício foi treinado;
 * 3) o alvo do modelo.
 */
export function sugestao(ultima, indice, item, feitasHoje = []) {
  const deHoje = feitasHoje[feitasHoje.length - 1];
  if (deHoje) return { cargaKg: deHoje.cargaKg, reps: deHoje.reps, origem: 'hoje' };
  if (ultima && ultima.series.length) {
    const alvo = ultima.series[Math.min(indice, ultima.series.length - 1)];
    return { cargaKg: alvo.cargaKg, reps: alvo.reps, origem: 'ultimaVez' };
  }
  return { cargaKg: '', reps: item && item.repsAlvoMin ? item.repsAlvoMin : '', origem: 'alvo' };
}
