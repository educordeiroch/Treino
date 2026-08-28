// seletores.js — folhas reutilizáveis: escolher exercício, criar/editar exercício,
// escolher modelo de treino.

import * as bd from './db.js';
import { folha, icone, selectHTML, aviso } from './ui.js';
import { GRUPOS, EQUIPAMENTOS, DIAS, esc, chaveBusca, uid, paraNumero } from './util.js';

function itemHTML(ex) {
  return `<button class="item-escolha" data-folha-acao="escolher:${esc(ex.id)}"
      data-busca="${esc(chaveBusca(ex.nome + ' ' + ex.grupoMuscular + ' ' + ex.equipamento))}">
    <span class="item-escolha__nome">${esc(ex.nome)}</span>
    <span class="etiqueta">${esc(ex.grupoMuscular)}</span>
  </button>`;
}

/** Abre a lista de exercícios e resolve com o id escolhido (ou null). */
export async function escolherExercicio({ titulo = 'Escolher exercício', excluir = [] } = {}) {
  const exercicios = (await bd.todos('exercicios')).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const disponiveis = exercicios.filter((e) => !excluir.includes(e.id));
  const corpo = `
    <div class="campo-busca">
      ${icone('busca', 18)}
      <input type="search" id="busca-escolha" placeholder="Buscar exercício" autocomplete="off" enterkeyhint="search">
    </div>
    <div class="chips" id="chips-grupo">
      <button class="chip chip--ativo" data-grupo="">todos</button>
      ${GRUPOS.map((g) => `<button class="chip" data-grupo="${esc(g)}">${esc(g)}</button>`).join('')}
    </div>
    <div class="lista-escolha" id="lista-escolha">
      ${disponiveis.map(itemHTML).join('') || '<p class="texto-fraco">Nenhum exercício cadastrado.</p>'}
    </div>`;

  const r = await folha({
    titulo,
    corpo,
    acoes: [{ id: 'novo', rotulo: '+ Criar exercício', tipo: 'secundario' }],
    aoAbrir: (raiz) => {
      const busca = raiz.querySelector('#busca-escolha');
      const lista = raiz.querySelector('#lista-escolha');
      let grupo = '';
      const filtrar = () => {
        const termo = chaveBusca(busca.value);
        lista.querySelectorAll('.item-escolha').forEach((el) => {
          const texto = el.dataset.busca;
          const okTermo = !termo || texto.includes(termo);
          const okGrupo = !grupo || texto.includes(chaveBusca(grupo));
          el.hidden = !(okTermo && okGrupo);
        });
      };
      busca.addEventListener('input', filtrar);
      raiz.querySelector('#chips-grupo').addEventListener('click', (ev) => {
        const chip = ev.target.closest('[data-grupo]');
        if (!chip) return;
        raiz.querySelectorAll('#chips-grupo .chip').forEach((c) => c.classList.remove('chip--ativo'));
        chip.classList.add('chip--ativo');
        grupo = chip.dataset.grupo;
        filtrar();
      });
    }
  });

  if (!r.acao) return null;
  if (r.acao === 'novo') {
    const criado = await formExercicio(null);
    return criado ? criado.id : null;
  }
  if (r.acao.startsWith('escolher:')) return r.acao.slice('escolher:'.length);
  return null;
}

/** Formulário de exercício. Passe null para criar. Resolve com o exercício salvo. */
export async function formExercicio(exercicio) {
  const ex = exercicio || {
    id: uid('ex'), nome: '', grupoMuscular: 'peito', equipamento: 'barra',
    descansoPadraoSegundos: 90, observacoes: '', criadoEm: Date.now()
  };
  const corpo = `
    <label class="rotulo">Nome
      <input type="text" name="nome" value="${esc(ex.nome)}" placeholder="Ex.: Supino reto com barra" enterkeyhint="done">
    </label>
    <div class="grade-2">
      <label class="rotulo">Grupo muscular ${selectHTML('grupoMuscular', GRUPOS, ex.grupoMuscular)}</label>
      <label class="rotulo">Equipamento ${selectHTML('equipamento', EQUIPAMENTOS, ex.equipamento)}</label>
    </div>
    <label class="rotulo">Descanso padrão (segundos)
      <input type="number" name="descansoPadraoSegundos" inputmode="numeric" min="0" step="15" value="${esc(ex.descansoPadraoSegundos)}">
    </label>
    <label class="rotulo">Observações
      <textarea name="observacoes" rows="2" placeholder="Ajustes de banco, pegada, altura do assento…">${esc(ex.observacoes || '')}</textarea>
    </label>`;

  const r = await folha({
    titulo: exercicio ? 'Editar exercício' : 'Novo exercício',
    corpo,
    acoes: [
      { id: 'cancelar', rotulo: 'Cancelar', tipo: 'secundario' },
      { id: 'salvar', rotulo: 'Salvar', tipo: 'primario' }
    ]
  });
  if (r.acao !== 'salvar') return null;
  const nome = (r.campos.nome || '').trim();
  if (!nome) { aviso('Dê um nome ao exercício.', 'erro'); return null; }
  const salvo = {
    ...ex,
    nome,
    grupoMuscular: r.campos.grupoMuscular,
    equipamento: r.campos.equipamento,
    descansoPadraoSegundos: Math.max(0, paraNumero(r.campos.descansoPadraoSegundos) || 0),
    observacoes: (r.campos.observacoes || '').trim()
  };
  await bd.salvar('exercicios', salvo);
  aviso('Exercício salvo.', 'ok');
  return salvo;
}

/** Escolhe um modelo de treino. Resolve com o modelo (objeto) ou null. */
export async function escolherModelo({ titulo = 'Escolher treino' } = {}) {
  const modelos = (await bd.todos('modelos')).sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));
  if (!modelos.length) { aviso('Nenhum modelo cadastrado.', 'erro'); return null; }
  const corpo = `<div class="lista-escolha">${modelos.map((m) => `
    <button class="item-escolha" data-folha-acao="escolher:${esc(m.id)}">
      <span class="item-escolha__nome">${esc(m.nome)}</span>
      <span class="etiqueta">${esc(DIAS[m.diaSemana] || 'livre')} · ${m.itens.length} ex.</span>
    </button>`).join('')}
    <button class="item-escolha" data-folha-acao="escolher:__vazio">
      <span class="item-escolha__nome">Treino livre (sem modelo)</span>
      <span class="etiqueta">montar na hora</span>
    </button>
  </div>`;
  const r = await folha({ titulo, corpo });
  if (!r.acao || !r.acao.startsWith('escolher:')) return null;
  const id = r.acao.slice('escolher:'.length);
  if (id === '__vazio') return { id: null, nome: 'Treino livre', tipoSessao: 'Livre', itens: [], cardio: null };
  return modelos.find((m) => m.id === id) || null;
}
