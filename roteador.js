// roteador.js — roteamento por hash, para funcionar em qualquer servidor estático.

let _renderizador = null;
let _atual = '';

export function rotaAtual() {
  const h = location.hash || '#/treinar';
  return h.startsWith('#/') ? h : '#/treinar';
}

export function partes() {
  return rotaAtual().slice(2).split('/').filter(Boolean).map(decodeURIComponent);
}

export function irPara(rota, { substituir = false } = {}) {
  const destino = rota.startsWith('#') ? rota : '#/' + rota.replace(/^\/+/, '');
  if (destino === rotaAtual()) return atualizar();
  if (substituir) location.replace(destino);
  else location.hash = destino;
}

export function voltar() {
  if (history.length > 1) history.back();
  else irPara('#/treinar');
}

/** Redesenha a rota atual (após salvar algo, por exemplo). */
export function atualizar() {
  if (_renderizador) return _renderizador(rotaAtual());
}

export function registrar(renderizador) {
  _renderizador = renderizador;
  window.addEventListener('hashchange', () => {
    const nova = rotaAtual();
    if (nova === _atual) return;
    _atual = nova;
    _renderizador(nova);
  });
  if (!location.hash) location.replace('#/treinar');
  _atual = rotaAtual();
  return _renderizador(_atual);
}
