// backup.js — exportação em JSON e CSV, importação com validação e o
// lembrete de backup a cada 14 dias.

import * as bd from './db.js';
import { porId, dataLonga } from './util.js';

export const DIAS_LEMBRETE = 14;
const FORMATO = 'treinos-pwa';
const VERSAO_FORMATO = 1;

function carimbo() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

/** Entrega o arquivo: folha de compartilhamento no iOS quando possível, senão download. */
async function entregar(blob, nomeArquivo, tipo) {
  const arquivo = typeof File === 'function' ? new File([blob], nomeArquivo, { type: tipo }) : null;
  if (arquivo && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], title: nomeArquivo });
      return 'compartilhado';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelado';
      // qualquer outro erro cai no download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'baixado';
}

export async function coletarTudo() {
  const dados = {};
  for (const store of bd.STORES_DADOS) dados[store] = await bd.todos(store);
  return {
    formato: FORMATO,
    versaoFormato: VERSAO_FORMATO,
    exportadoEm: Date.now(),
    exportadoEmTexto: new Date().toISOString(),
    dados
  };
}

export async function exportarJSON() {
  const pacote = await coletarTudo();
  const blob = new Blob([JSON.stringify(pacote, null, 2)], { type: 'application/json' });
  const r = await entregar(blob, `treinos_${carimbo()}.json`, 'application/json');
  if (r !== 'cancelado') await marcarExportacao();
  return { resultado: r, registros: Object.values(pacote.dados).reduce((n, l) => n + l.length, 0) };
}

// --- CSV -------------------------------------------------------------------
// Separador ";" e vírgula decimal: abre direto no Excel/Numbers em português.

function celula(v) {
  if (v === null || v === undefined) return '';
  const texto = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  return /[";\n]/.test(texto) ? '"' + texto.replace(/"/g, '""') + '"' : texto;
}

function paraCSV(cabecalho, linhas) {
  const corpo = [cabecalho, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n');
  return '﻿' + corpo; // BOM para acentos no Excel
}

async function contexto() {
  const exercicios = porId(await bd.todos('exercicios'));
  const sessoes = porId(await bd.todos('sessoes'));
  return { exercicios, sessoes };
}

export async function exportarCSVSeries() {
  const { exercicios, sessoes } = await contexto();
  const series = await bd.todos('series');
  series.sort((a, b) => (a.dataEm || 0) - (b.dataEm || 0) || (a.ordem || 0) - (b.ordem || 0));
  const linhas = series.map((s) => {
    const ex = exercicios.get(s.exercicioId);
    const sessao = sessoes.get(s.sessaoId);
    return [
      dataLonga(s.dataEm),
      new Date(s.dataEm).toISOString(),
      sessao ? sessao.tipoSessao || '' : '',
      ex ? ex.nome : s.exercicioId,
      ex ? ex.grupoMuscular : '',
      ex ? ex.equipamento : '',
      s.ordem,
      s.cargaKg,
      s.reps,
      Math.round((Number(s.cargaKg) || 0) * (Number(s.reps) || 0) * 10) / 10,
      s.rpe === null || s.rpe === undefined ? '' : s.rpe,
      s.aquecimento ? 'sim' : 'não',
      s.falha ? 'sim' : 'não',
      s.sessaoId,
      s.id
    ];
  });
  const csv = paraCSV(
    ['data', 'data_iso', 'tipo_sessao', 'exercicio', 'grupo_muscular', 'equipamento',
      'serie', 'carga_kg', 'reps', 'volume_kg', 'rpe', 'aquecimento', 'falha', 'sessao_id', 'serie_id'],
    linhas
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const r = await entregar(blob, `treinos_series_${carimbo()}.csv`, 'text/csv');
  if (r !== 'cancelado') await marcarExportacao();
  return { resultado: r, registros: linhas.length };
}

export async function exportarCSVCardio() {
  const { sessoes } = await contexto();
  const cardios = await bd.todos('cardio');
  cardios.sort((a, b) => (a.dataEm || 0) - (b.dataEm || 0));
  const linhas = cardios.map((c) => {
    const sessao = sessoes.get(c.sessaoId);
    return [
      dataLonga(c.dataEm),
      new Date(c.dataEm).toISOString(),
      sessao ? sessao.tipoSessao || '' : '',
      c.modalidade,
      c.duracaoMin,
      c.nivel === null || c.nivel === undefined ? '' : c.nivel,
      c.distanciaKm === null || c.distanciaKm === undefined ? '' : c.distanciaKm,
      c.sessaoId,
      c.id
    ];
  });
  const csv = paraCSV(
    ['data', 'data_iso', 'tipo_sessao', 'modalidade', 'duracao_min', 'nivel', 'distancia_km', 'sessao_id', 'cardio_id'],
    linhas
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const r = await entregar(blob, `treinos_cardio_${carimbo()}.csv`, 'text/csv');
  if (r !== 'cancelado') await marcarExportacao();
  return { resultado: r, registros: linhas.length };
}

// --- importação ------------------------------------------------------------

const OBRIGATORIOS = {
  exercicios: ['id', 'nome'],
  modelos: ['id', 'nome'],
  sessoes: ['id', 'inicioEm'],
  series: ['id', 'sessaoId', 'exercicioId'],
  cardio: ['id', 'sessaoId']
};

export function validar(pacote) {
  const problemas = [];
  if (!pacote || typeof pacote !== 'object') return { ok: false, problemas: ['Arquivo não é um JSON válido.'] };
  const dados = pacote.dados || pacote;
  if (pacote.formato && pacote.formato !== FORMATO) {
    problemas.push(`Formato desconhecido: "${pacote.formato}".`);
  }
  const contagem = {};
  for (const store of bd.STORES_DADOS) {
    const lista = dados[store];
    if (lista === undefined) { contagem[store] = 0; continue; }
    if (!Array.isArray(lista)) { problemas.push(`"${store}" deveria ser uma lista.`); continue; }
    let validos = 0;
    for (const item of lista) {
      if (!item || typeof item !== 'object') continue;
      if (OBRIGATORIOS[store].every((campo) => item[campo] !== undefined && item[campo] !== null)) validos++;
    }
    if (validos !== lista.length) problemas.push(`${lista.length - validos} registro(s) inválido(s) em "${store}" serão ignorados.`);
    contagem[store] = validos;
  }
  const total = Object.values(contagem).reduce((n, v) => n + v, 0);
  if (total === 0) problemas.push('Nenhum registro utilizável encontrado.');
  return { ok: total > 0, problemas, contagem, dados };
}

/** modo: 'substituir' apaga tudo antes; 'mesclar' sobrescreve por id e mantém o resto. */
export async function importarJSON(texto, modo = 'mesclar') {
  let pacote;
  try {
    pacote = JSON.parse(texto);
  } catch (e) {
    return { ok: false, erro: 'JSON inválido: ' + e.message };
  }
  const check = validar(pacote);
  if (!check.ok) return { ok: false, erro: check.problemas.join(' '), problemas: check.problemas };

  if (modo === 'substituir') await bd.apagarTudo({ manterPreferencias: true });

  const importados = {};
  for (const store of bd.STORES_DADOS) {
    const lista = Array.isArray(check.dados[store]) ? check.dados[store] : [];
    const validos = lista.filter((item) => item && typeof item === 'object'
      && OBRIGATORIOS[store].every((campo) => item[campo] !== undefined && item[campo] !== null));
    if (validos.length) await bd.salvarVarios(store, validos);
    importados[store] = validos.length;
  }
  await bd.gravarMeta('semeadoEm', Date.now());
  await bd.gravarMeta('ultimaImportacao', Date.now());
  return { ok: true, importados, problemas: check.problemas };
}

// --- lembrete de backup ----------------------------------------------------

export function marcarExportacao() {
  return bd.gravarMeta('ultimaExportacao', Date.now());
}

export async function statusBackup() {
  const ultima = await bd.lerMeta('ultimaExportacao', null);
  const qtdSessoes = await bd.contar('sessoes');
  if (!ultima) {
    return { nunca: true, precisa: qtdSessoes > 0, dias: null, ultima: null };
  }
  const dias = Math.floor((Date.now() - ultima) / 86400000);
  return { nunca: false, precisa: dias >= DIAS_LEMBRETE, dias, ultima };
}
