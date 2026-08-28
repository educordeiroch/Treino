// util.js — funções auxiliares sem dependências externas.

export const GRUPOS = [
  'peito', 'costas', 'ombro', 'bíceps', 'tríceps',
  'quadríceps', 'posterior', 'glúteo', 'panturrilha', 'abdômen'
];

export const EQUIPAMENTOS = ['barra', 'halter', 'máquina', 'cabo', 'peso corporal'];

export const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function uid(prefixo = '') {
  const base = (self.crypto && self.crypto.randomUUID)
    ? self.crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = Math.random() * 16 | 0;
        return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
      });
  return prefixo ? prefixo + '-' + base : base;
}

/** Aceita "62,5" e "62.5". Retorna null quando não é número. */
export function paraNumero(valor) {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim().replace(',', '.');
  if (texto === '') return null;
  const n = Number(texto);
  return Number.isFinite(n) ? n : null;
}

/** Carga sempre com uma casa decimal e vírgula. */
export function kg(valor) {
  const n = paraNumero(valor);
  if (n === null) return '—';
  return n.toFixed(1).replace('.', ',');
}

export function num(valor, casas = 0) {
  const n = paraNumero(valor);
  if (n === null) return '—';
  return n.toFixed(casas).replace('.', ',');
}

/** 12345 -> "12.345" */
export function milhar(valor, casas = 0) {
  const n = paraNumero(valor);
  if (n === null) return '—';
  return n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function arredondar(valor, casas = 1) {
  const f = Math.pow(10, casas);
  return Math.round((valor + Number.EPSILON) * f) / f;
}

export function inicioDoDia(ts = Date.now()) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Semana começando na segunda-feira. */
export function inicioDaSemana(ts = Date.now()) {
  const d = new Date(inicioDoDia(ts));
  const dia = (d.getDay() + 6) % 7; // 0 = segunda
  d.setDate(d.getDate() - dia);
  return d.getTime();
}

export function dataCurta(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function dataLonga(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function hora(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function dataHora(ts) {
  if (!ts) return '—';
  return dataLonga(ts) + ' ' + hora(ts);
}

/** 3725 -> "1h 02min"; 125 -> "2min 05s" */
export function duracao(segundos) {
  const s = Math.max(0, Math.round(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return h + 'h ' + String(m).padStart(2, '0') + 'min';
  if (m > 0) return m + 'min ' + String(r).padStart(2, '0') + 's';
  return r + 's';
}

/** 125 -> "02:05" */
export function relogio(segundos) {
  const s = Math.max(0, Math.round(segundos));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}

export function esc(texto) {
  return String(texto === null || texto === undefined ? '' : texto)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Normaliza para busca: remove acentos e caixa. */
export function chaveBusca(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function debounce(fn, ms = 200) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/** 1RM estimado — fórmula de Epley. */
export function epley(cargaKg, reps) {
  const c = paraNumero(cargaKg) || 0;
  const r = paraNumero(reps) || 0;
  if (c <= 0 || r <= 0) return 0;
  if (r === 1) return c;
  return arredondar(c * (1 + r / 30), 1);
}

export function porId(lista) {
  const mapa = new Map();
  for (const item of lista) mapa.set(item.id, item);
  return mapa;
}

export function agrupar(lista, chave) {
  const mapa = new Map();
  for (const item of lista) {
    const k = typeof chave === 'function' ? chave(item) : item[chave];
    if (!mapa.has(k)) mapa.set(k, []);
    mapa.get(k).push(item);
  }
  return mapa;
}

export function ordenarPor(lista, seletor, desc = false) {
  return [...lista].sort((a, b) => {
    const va = seletor(a), vb = seletor(b);
    if (va === vb) return 0;
    return (va > vb ? 1 : -1) * (desc ? -1 : 1);
  });
}
