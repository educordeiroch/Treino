// estado.js — preferências do app e a sessão em andamento, compartilhados entre as telas.

import * as bd from './db.js';
import * as timer from './timer.js';

export const PADRAO_PREFS = {
  som: true,
  vibracao: true,
  telaAcesa: true,
  descansoAutomatico: true,
  incrementoKg: 2.5,
  mostrarRPE: false
};

export const app = {
  prefs: { ...PADRAO_PREFS },
  armazenamentoPersistente: null,
  sessaoAberta: null
};

export async function carregarPrefs() {
  const salvas = await bd.lerMeta('prefs', null);
  app.prefs = { ...PADRAO_PREFS, ...(salvas || {}) };
  timer.configurar({ som: app.prefs.som, vibracao: app.prefs.vibracao });
  return app.prefs;
}

export async function salvarPrefs(parcial) {
  app.prefs = { ...app.prefs, ...parcial };
  await bd.gravarMeta('prefs', app.prefs);
  timer.configurar({ som: app.prefs.som, vibracao: app.prefs.vibracao });
  return app.prefs;
}

/** Sessão com status "aberta", se existir (retomar treino). */
export async function buscarSessaoAberta() {
  const abertas = await bd.porIndice('sessoes', 'status', 'aberta');
  abertas.sort((a, b) => b.inicioEm - a.inicioEm);
  app.sessaoAberta = abertas[0] || null;
  return app.sessaoAberta;
}
