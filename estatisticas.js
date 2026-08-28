// estatisticas.js — cálculos de progresso, recordes, estagnação e resumo semanal.
// Séries marcadas como aquecimento não entram em volume nem em recordes.

import * as bd from './db.js';
import { epley, arredondar, inicioDaSemana, porId, agrupar } from './util.js';

export function volumeDaSerie(s) {
  if (s.aquecimento) return 0;
  return (Number(s.cargaKg) || 0) * (Number(s.reps) || 0);
}

export function volumeTotal(series) {
  return arredondar(series.reduce((soma, s) => soma + volumeDaSerie(s), 0), 1);
}

/** Agrupa séries de um exercício por sessão, em ordem cronológica. */
export function porSessao(series) {
  const grupos = agrupar(series, 'sessaoId');
  const saida = [];
  for (const [sessaoId, lista] of grupos) {
    const validas = lista.filter((s) => !s.aquecimento);
    const base = validas.length ? validas : lista;
    const dataEm = Math.min(...lista.map((s) => s.dataEm || 0));
    saida.push({
      sessaoId,
      dataEm,
      series: [...lista].sort((a, b) => (a.ordem || 0) - (b.ordem || 0)),
      maxCarga: Math.max(0, ...base.map((s) => Number(s.cargaKg) || 0)),
      volume: volumeTotal(lista),
      repsTotais: validas.reduce((n, s) => n + (Number(s.reps) || 0), 0),
      melhor1RM: Math.max(0, ...base.map((s) => epley(s.cargaKg, s.reps)))
    });
  }
  return saida.sort((a, b) => a.dataEm - b.dataEm);
}

export function recordes(series) {
  const validas = series.filter((s) => !s.aquecimento && (Number(s.cargaKg) || 0) > 0);
  if (!validas.length) return null;
  let maiorCarga = validas[0];
  let maiorVolume = validas[0];
  let melhor1RM = validas[0];
  for (const s of validas) {
    if ((Number(s.cargaKg) || 0) > (Number(maiorCarga.cargaKg) || 0)) maiorCarga = s;
    if (volumeDaSerie(s) > volumeDaSerie(maiorVolume)) maiorVolume = s;
    if (epley(s.cargaKg, s.reps) > epley(melhor1RM.cargaKg, melhor1RM.reps)) melhor1RM = s;
  }
  return {
    maiorCarga: { serie: maiorCarga, valor: Number(maiorCarga.cargaKg) || 0 },
    maiorVolumeSerie: { serie: maiorVolume, valor: arredondar(volumeDaSerie(maiorVolume), 1) },
    melhor1RM: { serie: melhor1RM, valor: epley(melhor1RM.cargaKg, melhor1RM.reps) }
  };
}

/**
 * Quantas sessões seguidas sem bater o recorde anterior.
 * Retorna { sessoesSemGanhoCarga, sessoesSemGanhoVolume, estagnado }.
 */
export function estagnacao(sessoes, limite = 3) {
  if (sessoes.length < limite + 1) {
    return { sessoesSemGanhoCarga: 0, sessoesSemGanhoVolume: 0, estagnado: false, limite };
  }
  const contar = (campo) => {
    let melhor = -Infinity;
    let ultimoRecorde = -1;
    sessoes.forEach((s, i) => {
      if (s[campo] > melhor + 1e-9) { melhor = s[campo]; ultimoRecorde = i; }
    });
    return sessoes.length - 1 - ultimoRecorde;
  };
  const carga = contar('maxCarga');
  const volume = contar('volume');
  return {
    sessoesSemGanhoCarga: carga,
    sessoesSemGanhoVolume: volume,
    estagnado: carga >= limite || volume >= limite,
    limite
  };
}

/** Últimas séries registradas de um exercício (a sessão mais recente). */
export async function ultimaExecucao(exercicioId, ignorarSessaoId = null) {
  const series = await bd.seriesDoExercicio(exercicioId, true); // do mais novo para o mais antigo
  const filtradas = ignorarSessaoId ? series.filter((s) => s.sessaoId !== ignorarSessaoId) : series;
  if (!filtradas.length) return null;
  const sessaoId = filtradas[0].sessaoId;
  const doDia = filtradas.filter((s) => s.sessaoId === sessaoId);
  doDia.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  return { sessaoId, dataEm: doDia[0].dataEm, series: doDia };
}

/** Mapa exercicioId -> última execução, para pré-preencher a sessão inteira de uma vez. */
export async function ultimasExecucoes(exercicioIds, ignorarSessaoId = null) {
  const mapa = new Map();
  for (const id of exercicioIds) {
    mapa.set(id, await ultimaExecucao(id, ignorarSessaoId));
  }
  return mapa;
}

/** Resumo de um período: treinos, volume por grupo muscular e cardio. */
export async function resumoPeriodo(desdeTs, ateTs = Date.now()) {
  const sessoes = (await bd.todos('sessoes')).filter(
    (s) => s.status === 'concluida' && s.inicioEm >= desdeTs && s.inicioEm <= ateTs
  );
  const ids = new Set(sessoes.map((s) => s.id));
  const series = (await bd.todos('series')).filter((s) => ids.has(s.sessaoId));
  const cardios = (await bd.todos('cardio')).filter((c) => ids.has(c.sessaoId));
  const exercicios = porId(await bd.todos('exercicios'));

  const volumePorGrupo = new Map();
  let volume = 0;
  for (const s of series) {
    const v = volumeDaSerie(s);
    volume += v;
    const ex = exercicios.get(s.exercicioId);
    const grupo = ex ? ex.grupoMuscular : 'outros';
    volumePorGrupo.set(grupo, (volumePorGrupo.get(grupo) || 0) + v);
  }

  const minutosCardio = cardios.reduce((n, c) => n + (Number(c.duracaoMin) || 0), 0);
  const tempoTotalMin = sessoes.reduce(
    (n, s) => n + (s.fimEm && s.inicioEm ? (s.fimEm - s.inicioEm) / 60000 : 0), 0
  );

  return {
    treinos: sessoes.length,
    series: series.filter((s) => !s.aquecimento).length,
    volume: arredondar(volume, 0),
    volumePorGrupo: [...volumePorGrupo.entries()]
      .map(([grupo, valor]) => ({ grupo, valor: arredondar(valor, 0) }))
      .sort((a, b) => b.valor - a.valor),
    minutosCardio: arredondar(minutosCardio, 0),
    minutosTreino: arredondar(tempoTotalMin, 0),
    sessoes
  };
}

export function resumoSemanal() {
  return resumoPeriodo(inicioDaSemana());
}

/** Totais de uma sessão específica (usado no histórico). */
export async function resumoDaSessao(sessaoId) {
  const series = await bd.seriesDaSessao(sessaoId);
  const cardios = await bd.cardioDaSessao(sessaoId);
  return {
    series,
    cardios,
    qtdSeries: series.filter((s) => !s.aquecimento).length,
    volume: volumeTotal(series),
    exercicios: new Set(series.map((s) => s.exercicioId)).size,
    minutosCardio: cardios.reduce((n, c) => n + (Number(c.duracaoMin) || 0), 0)
  };
}
