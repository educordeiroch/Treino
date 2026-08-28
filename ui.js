// ui.js — peças de interface compartilhadas: avisos, folhas modais e ícones.

import { esc } from './util.js';

// --- avisos rápidos --------------------------------------------------------

let _timerAviso = null;

export function aviso(mensagem, tipo = 'info', ms = 2600) {
  const alvo = document.getElementById('avisos');
  if (!alvo) return;
  alvo.className = 'aviso aviso--' + tipo + ' visivel';
  alvo.textContent = mensagem;
  clearTimeout(_timerAviso);
  _timerAviso = setTimeout(() => alvo.classList.remove('visivel'), ms);
}

// --- folha modal (bottom sheet) -------------------------------------------

let _folhaAberta = null;

/**
 * Abre uma folha modal.
 * acoes: [{ id, rotulo, tipo: 'primario'|'secundario'|'perigo', fechar:boolean }]
 * Resolve com { acao, campos } — campos é um objeto com os [name] do formulário.
 */
export function folha({ titulo, corpo = '', acoes = [], aoAbrir = null, largura = null }) {
  fecharFolha();
  return new Promise((resolve) => {
    const fundo = document.createElement('div');
    fundo.className = 'folha-fundo';
    fundo.innerHTML = `
      <div class="folha" role="dialog" aria-modal="true" aria-label="${esc(titulo)}"${largura ? ` style="max-width:${largura}"` : ''}>
        <div class="folha__topo">
          <h2 class="folha__titulo">${esc(titulo)}</h2>
          <button class="botao-icone" data-folha-acao="__fechar" aria-label="Fechar">${icone('x')}</button>
        </div>
        <div class="folha__corpo">${corpo}</div>
        ${acoes.length ? `<div class="folha__acoes">${acoes.map((a) => `
          <button class="botao botao--${a.tipo || 'secundario'}" data-folha-acao="${esc(a.id)}">${esc(a.rotulo)}</button>
        `).join('')}</div>` : ''}
      </div>`;

    const finalizar = (acao) => {
      if (_folhaAberta !== fundo) return;
      const campos = coletarCampos(fundo);
      _folhaAberta = null;
      fundo.classList.remove('visivel');
      setTimeout(() => fundo.remove(), 180);
      document.body.classList.remove('sem-rolagem');
      resolve({ acao, campos });
    };

    fundo.addEventListener('click', (ev) => {
      if (ev.target === fundo) return finalizar(null);
      const botao = ev.target.closest('[data-folha-acao]');
      if (!botao) return;
      const acao = botao.dataset.folhaAcao;
      if (acao === '__fechar') return finalizar(null);
      const def = acoes.find((a) => a.id === acao);
      if (def && def.fechar === false) return; // tratado pelo aoAbrir
      finalizar(acao);
    });

    document.body.appendChild(fundo);
    document.body.classList.add('sem-rolagem');
    _folhaAberta = fundo;
    requestAnimationFrame(() => fundo.classList.add('visivel'));
    if (aoAbrir) aoAbrir(fundo, finalizar);
  });
}

export function fecharFolha() {
  if (!_folhaAberta) return;
  const f = _folhaAberta;
  _folhaAberta = null;
  f.remove();
  document.body.classList.remove('sem-rolagem');
}

function coletarCampos(raiz) {
  const campos = {};
  raiz.querySelectorAll('[name]').forEach((el) => {
    if (el.type === 'checkbox') campos[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) campos[el.name] = el.value; }
    else campos[el.name] = el.value;
  });
  return campos;
}

export async function confirmar(mensagem, { titulo = 'Confirmar', okRotulo = 'Confirmar', perigo = false } = {}) {
  const r = await folha({
    titulo,
    corpo: `<p class="texto-corpo">${esc(mensagem)}</p>`,
    acoes: [
      { id: 'cancelar', rotulo: 'Cancelar', tipo: 'secundario' },
      { id: 'ok', rotulo: okRotulo, tipo: perigo ? 'perigo' : 'primario' }
    ]
  });
  return r.acao === 'ok';
}

// --- ícones SVG inline -----------------------------------------------------

const ICONES = {
  halter: '<path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12" />',
  historico: '<path d="M3 12a9 9 0 1 0 3-6.7M3 4v4h4M12 7v5l3.5 2" />',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />',
  ajustes: '<circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.5 19a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H1a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 2.6 7.5a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1A1.6 1.6 0 0 0 8 1.6V1a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.4 1H23a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z" />',
  mais: '<path d="M12 5v14M5 12h14" />',
  menos: '<path d="M5 12h14" />',
  x: '<path d="M18 6 6 18M6 6l12 12" />',
  check: '<path d="M20 6 9 17l-5-5" />',
  lapis: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />',
  lixeira: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />',
  play: '<path d="M6 4l14 8-14 8z" />',
  parar: '<rect x="6" y="6" width="12" height="12" rx="2" />',
  relogio: '<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />',
  repetir: '<path d="M17 2l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3" />',
  seta_baixo: '<path d="M12 5v14M6 13l6 6 6-6" />',
  seta_cima: '<path d="M12 19V5M6 11l6-6 6 6" />',
  seta_direita: '<path d="M9 6l6 6-6 6" />',
  seta_esquerda: '<path d="M15 6l-6 6 6 6" />',
  busca: '<circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />',
  bike: '<circle cx="5.5" cy="17.5" r="3.5" /><circle cx="18.5" cy="17.5" r="3.5" /><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 17.5 9 9l3-2 3 4h3" />',
  troféu: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" />',
  alerta: '<path d="M12 3 2 20h20zM12 9v5M12 17.5h.01" />',
  baixar: '<path d="M12 3v12M7 11l5 5 5-5M4 21h16" />',
  subir: '<path d="M12 21V9M7 13l5-5 5 5M4 3h16" />',
  grafico: '<path d="M4 20V6M20 20H4M8 16l3-4 3 3 4-6" />',
  chama: '<path d="M12 3c1 4 5 4.5 5 9a5 5 0 0 1-10 0c0-2 1-3 1.5-4.5C9.5 9.5 11 8 12 3z" />',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />',
  info: '<circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" />'
};

export function icone(nome, tamanho = 22) {
  const d = ICONES[nome] || ICONES.info;
  return `<svg class="icone" width="${tamanho}" height="${tamanho}" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

// --- blocos genéricos ------------------------------------------------------

export function vazio(mensagem, sugestao = '') {
  return `<div class="vazio">${icone('info', 28)}<p>${esc(mensagem)}</p>${sugestao ? `<p class="texto-fraco">${esc(sugestao)}</p>` : ''}</div>`;
}

export function selectHTML(nome, opcoes, valorAtual, extra = '') {
  return `<select name="${esc(nome)}" ${extra}>${opcoes.map((o) => {
    const valor = typeof o === 'string' ? o : o.valor;
    const rotulo = typeof o === 'string' ? o : o.rotulo;
    return `<option value="${esc(valor)}"${String(valor) === String(valorAtual) ? ' selected' : ''}>${esc(rotulo)}</option>`;
  }).join('')}</select>`;
}
