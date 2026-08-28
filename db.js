// db.js — wrapper enxuto de IndexedDB. Nenhum dado de treino usa localStorage.

const NOME_BD = 'treinos-pwa';
const VERSAO_BD = 1;

export const STORES = ['exercicios', 'modelos', 'sessoes', 'series', 'cardio', 'meta'];
export const STORES_DADOS = ['exercicios', 'modelos', 'sessoes', 'series', 'cardio'];

let _bd = null;
let _abrindo = null;

function criarEsquema(bd) {
  if (!bd.objectStoreNames.contains('exercicios')) {
    const s = bd.createObjectStore('exercicios', { keyPath: 'id' });
    s.createIndex('nome', 'nome');
    s.createIndex('grupoMuscular', 'grupoMuscular');
  }
  if (!bd.objectStoreNames.contains('modelos')) {
    const s = bd.createObjectStore('modelos', { keyPath: 'id' });
    s.createIndex('diaSemana', 'diaSemana');
    s.createIndex('ordem', 'ordem');
  }
  if (!bd.objectStoreNames.contains('sessoes')) {
    const s = bd.createObjectStore('sessoes', { keyPath: 'id' });
    s.createIndex('inicioEm', 'inicioEm');
    s.createIndex('status', 'status');
    s.createIndex('modeloId', 'modeloId');
    s.createIndex('tipoSessao', 'tipoSessao');
  }
  if (!bd.objectStoreNames.contains('series')) {
    const s = bd.createObjectStore('series', { keyPath: 'id' });
    s.createIndex('sessaoId', 'sessaoId');
    s.createIndex('exercicioId', 'exercicioId');
    s.createIndex('dataEm', 'dataEm');
    // Índice principal de progresso: todas as séries de um exercício em ordem cronológica.
    s.createIndex('exercicio_data', ['exercicioId', 'dataEm']);
  }
  if (!bd.objectStoreNames.contains('cardio')) {
    const s = bd.createObjectStore('cardio', { keyPath: 'id' });
    s.createIndex('sessaoId', 'sessaoId');
    s.createIndex('dataEm', 'dataEm');
  }
  if (!bd.objectStoreNames.contains('meta')) {
    bd.createObjectStore('meta', { keyPath: 'chave' });
  }
}

export function abrir() {
  if (_bd) return Promise.resolve(_bd);
  if (_abrindo) return _abrindo;
  _abrindo = new Promise((resolve, reject) => {
    const req = indexedDB.open(NOME_BD, VERSAO_BD);
    req.onupgradeneeded = () => criarEsquema(req.result);
    req.onsuccess = () => {
      _bd = req.result;
      _bd.onversionchange = () => { _bd.close(); _bd = null; };
      resolve(_bd);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Banco bloqueado por outra aba aberta.'));
  });
  return _abrindo;
}

function promessaDeRequisicao(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Executa uma transação e resolve quando ela completa de fato. */
export async function transacao(stores, modo, trabalho) {
  const bd = await abrir();
  const lista = Array.isArray(stores) ? stores : [stores];
  return new Promise((resolve, reject) => {
    const tx = bd.transaction(lista, modo);
    let resultado;
    tx.oncomplete = () => resolve(resultado);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transação abortada.'));
    Promise.resolve(trabalho(tx))
      .then((r) => { resultado = r; })
      .catch((e) => { try { tx.abort(); } catch (_) {} reject(e); });
  });
}

export function obter(store, chave) {
  return transacao(store, 'readonly', (tx) => promessaDeRequisicao(tx.objectStore(store).get(chave)));
}

export function todos(store) {
  return transacao(store, 'readonly', (tx) => promessaDeRequisicao(tx.objectStore(store).getAll()));
}

export function salvar(store, valor) {
  return transacao(store, 'readwrite', (tx) => promessaDeRequisicao(tx.objectStore(store).put(valor)).then(() => valor));
}

export function salvarVarios(store, valores) {
  return transacao(store, 'readwrite', (tx) => {
    const os = tx.objectStore(store);
    return Promise.all(valores.map((v) => promessaDeRequisicao(os.put(v))));
  });
}

export function remover(store, chave) {
  return transacao(store, 'readwrite', (tx) => promessaDeRequisicao(tx.objectStore(store).delete(chave)));
}

export function limpar(store) {
  return transacao(store, 'readwrite', (tx) => promessaDeRequisicao(tx.objectStore(store).clear()));
}

export function contar(store) {
  return transacao(store, 'readonly', (tx) => promessaDeRequisicao(tx.objectStore(store).count()));
}

/** Busca por índice. `intervalo` aceita IDBKeyRange ou valor exato. */
export function porIndice(store, indice, intervalo = null, direcao = 'next', limite = Infinity) {
  return transacao(store, 'readonly', (tx) => new Promise((resolve, reject) => {
    const idx = tx.objectStore(store).index(indice);
    const faixa = intervalo instanceof IDBKeyRange || intervalo === null ? intervalo : IDBKeyRange.only(intervalo);
    const saida = [];
    const req = idx.openCursor(faixa, direcao);
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor || saida.length >= limite) return resolve(saida);
      saida.push(cursor.value);
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  }));
}

/** Todas as séries de um exercício, do mais antigo para o mais novo. */
export function seriesDoExercicio(exercicioId, desc = false) {
  const faixa = IDBKeyRange.bound([exercicioId, -Infinity], [exercicioId, Infinity]);
  return porIndice('series', 'exercicio_data', faixa, desc ? 'prev' : 'next');
}

export function seriesDaSessao(sessaoId) {
  return porIndice('series', 'sessaoId', sessaoId);
}

export function cardioDaSessao(sessaoId) {
  return porIndice('cardio', 'sessaoId', sessaoId);
}

/** Remove todos os registros de um índice (usado ao apagar uma sessão). */
export function removerPorIndice(store, indice, valor) {
  return transacao(store, 'readwrite', (tx) => new Promise((resolve, reject) => {
    const req = tx.objectStore(store).index(indice).openCursor(IDBKeyRange.only(valor));
    let n = 0;
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return resolve(n);
      cursor.delete();
      n++;
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  }));
}

// --- meta: preferências e marcadores do app ------------------------------

export async function lerMeta(chave, padrao = null) {
  const reg = await obter('meta', chave);
  return reg === undefined || reg === null ? padrao : reg.valor;
}

export function gravarMeta(chave, valor) {
  return salvar('meta', { chave, valor });
}

export async function metaCompleto() {
  const lista = await todos('meta');
  const saida = {};
  for (const m of lista) saida[m.chave] = m.valor;
  return saida;
}

/** Apaga todos os dados de treino (mantém ou não as preferências). */
export async function apagarTudo({ manterPreferencias = true } = {}) {
  const alvos = manterPreferencias ? STORES_DADOS : STORES;
  for (const s of alvos) await limpar(s);
}

export async function estatisticasDoBanco() {
  const saida = {};
  for (const s of STORES_DADOS) saida[s] = await contar(s);
  return saida;
}
