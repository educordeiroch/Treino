// vista-modelos.js — divisão de treino: criar, renomear, reordenar e excluir modelos.

import * as bd from './db.js';
import { icone, vazio, confirmar, aviso, folha, selectHTML } from './ui.js';
import { esc, num, paraNumero, uid, DIAS, porId } from './util.js';
import { irPara, atualizar } from './roteador.js';
import { escolherExercicio } from './seletores.js';

const MODALIDADES = ['bike', 'esteira', 'elíptico', 'escada', 'remo', 'corrida'];
const OPCOES_DIA = [{ valor: '', rotulo: 'sem dia fixo' }]
  .concat(DIAS.map((d, i) => ({ valor: String(i), rotulo: d })));

export async function montar(raiz) {
  const modelos = (await bd.todos('modelos')).sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99));

  raiz.innerHTML = `
    <header class="cabecalho cabecalho--com-voltar">
      <button class="botao-icone" data-acao="voltar" aria-label="Voltar">${icone('seta_esquerda', 22)}</button>
      <div>
        <h1 class="cabecalho__titulo">Modelos de treino</h1>
        <p class="cabecalho__sup">${modelos.length} modelos · toque para editar</p>
      </div>
    </header>

    ${modelos.length ? `<div class="lista-escolha">${modelos.map((m) => `
      <button class="item-escolha" data-modelo="${esc(m.id)}">
        <span class="item-escolha__nome">${esc(m.nome)}</span>
        <span class="item-escolha__meta">
          <span class="etiqueta">${esc(DIAS[m.diaSemana] || 'sem dia')}</span>
          <span class="texto-fraco">${m.itens.length} exercícios${m.cardio ? ' · cardio' : ''}</span>
        </span>
      </button>`).join('')}</div>` : vazio('Nenhum modelo cadastrado.')}

    <button class="botao botao--secundario botao--largo" data-acao="novo">${icone('mais', 18)} Novo modelo</button>
    <p class="texto-fraco nota">Os exercícios de cada modelo aparecem prontos na tela de treino do dia correspondente.</p>`;

  raiz.addEventListener('click', async (ev) => {
    const alvo = ev.target.closest('[data-acao], [data-modelo]');
    if (!alvo) return;
    if (alvo.dataset.acao === 'voltar') return irPara('#/ajustes');
    if (alvo.dataset.acao === 'novo') {
      const r = await folha({
        titulo: 'Novo modelo',
        corpo: `
          <label class="rotulo">Nome <input type="text" name="nome" placeholder="Ex.: Push B"></label>
          <div class="grade-2">
            <label class="rotulo">Tipo <input type="text" name="tipoSessao" placeholder="Push"></label>
            <label class="rotulo">Dia da semana ${selectHTML('diaSemana', OPCOES_DIA, '')}</label>
          </div>`,
        acoes: [
          { id: 'cancelar', rotulo: 'Cancelar', tipo: 'secundario' },
          { id: 'criar', rotulo: 'Criar', tipo: 'primario' }
        ]
      });
      if (r.acao !== 'criar') return;
      const nome = (r.campos.nome || '').trim();
      if (!nome) return aviso('Dê um nome ao modelo.', 'erro');
      const modelo = {
        id: uid('m'),
        nome,
        tipoSessao: (r.campos.tipoSessao || '').trim() || nome,
        diaSemana: r.campos.diaSemana === '' ? null : Number(r.campos.diaSemana),
        ordem: modelos.length,
        itens: [],
        cardio: { modalidade: 'bike', duracaoMin: 15, nivel: 8 },
        criadoEm: Date.now()
      };
      await bd.salvar('modelos', modelo);
      return irPara('#/modelos/' + encodeURIComponent(modelo.id));
    }
    if (alvo.dataset.modelo) return irPara('#/modelos/' + encodeURIComponent(alvo.dataset.modelo));
  });
}

export async function montarEditor(raiz, id) {
  const modelo = await bd.obter('modelos', id);
  if (!modelo) { raiz.innerHTML = vazio('Modelo não encontrado.'); return; }
  const exercicios = porId(await bd.todos('exercicios'));
  const cardio = modelo.cardio || { modalidade: 'bike', duracaoMin: '', nivel: '' };

  const salvar = async () => { await bd.salvar('modelos', modelo); };

  raiz.innerHTML = `
    <header class="cabecalho cabecalho--com-voltar">
      <button class="botao-icone" data-acao="voltar" aria-label="Voltar">${icone('seta_esquerda', 22)}</button>
      <div>
        <h1 class="cabecalho__titulo">${esc(modelo.nome)}</h1>
        <p class="cabecalho__sup">${modelo.itens.length} exercícios</p>
      </div>
    </header>

    <section class="cartao">
      <label class="rotulo">Nome <input type="text" name="nome" value="${esc(modelo.nome)}"></label>
      <div class="grade-2">
        <label class="rotulo">Tipo <input type="text" name="tipoSessao" value="${esc(modelo.tipoSessao || '')}"></label>
        <label class="rotulo">Dia da semana ${selectHTML('diaSemana', OPCOES_DIA, modelo.diaSemana === null || modelo.diaSemana === undefined ? '' : String(modelo.diaSemana))}</label>
      </div>
    </section>

    <section class="cartao">
      <div class="cartao__topo"><h3>Exercícios</h3><span class="etiqueta">arraste com as setas</span></div>
      ${modelo.itens.length ? `<div class="lista-itens">${modelo.itens.map((it, i) => {
        const ex = exercicios.get(it.exercicioId);
        return `
          <div class="item-modelo" data-i="${i}">
            <div class="item-modelo__info" data-acao="editar-item" data-i="${i}">
              <strong>${esc(ex ? ex.nome : 'Exercício removido')}</strong>
              <span class="texto-fraco">${num(it.seriesAlvo)}×${num(it.repsAlvoMin)}-${num(it.repsAlvoMax)}${ex ? ' · ' + esc(ex.grupoMuscular) : ''}</span>
            </div>
            <div class="item-modelo__acoes">
              <button class="botao-icone" data-acao="subir" data-i="${i}" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>${icone('seta_cima', 18)}</button>
              <button class="botao-icone" data-acao="descer" data-i="${i}" aria-label="Descer" ${i === modelo.itens.length - 1 ? 'disabled' : ''}>${icone('seta_baixo', 18)}</button>
              <button class="botao-icone botao-icone--perigo" data-acao="remover-item" data-i="${i}" aria-label="Remover">${icone('x', 18)}</button>
            </div>
          </div>`;
      }).join('')}</div>` : vazio('Nenhum exercício neste modelo.')}
      <button class="botao botao--secundario" data-acao="add-item">${icone('mais', 18)} Adicionar exercício</button>
    </section>

    <section class="cartao">
      <div class="cartao__topo"><h3>${icone('bike', 18)} Cardio ao final</h3></div>
      <div class="grade-3">
        <label class="rotulo">Modalidade ${selectHTML('cardioModalidade', MODALIDADES, cardio.modalidade)}</label>
        <label class="rotulo">Minutos
          <input type="text" inputmode="numeric" name="cardioDuracao" value="${esc(cardio.duracaoMin ?? '')}">
        </label>
        <label class="rotulo">Nível
          <input type="text" inputmode="numeric" name="cardioNivel" value="${esc(cardio.nivel ?? '')}">
        </label>
      </div>
      <button class="botao botao--texto" data-acao="sem-cardio">Remover bloco de cardio</button>
    </section>

    <button class="botao botao--texto botao--perigo-texto" data-acao="apagar-modelo">Apagar modelo</button>`;

  raiz.addEventListener('change', async (ev) => {
    const campo = ev.target;
    if (campo.name === 'nome') modelo.nome = campo.value.trim() || modelo.nome;
    else if (campo.name === 'tipoSessao') modelo.tipoSessao = campo.value.trim();
    else if (campo.name === 'diaSemana') modelo.diaSemana = campo.value === '' ? null : Number(campo.value);
    else if (campo.name.startsWith('cardio')) {
      modelo.cardio = modelo.cardio || { modalidade: 'bike', duracaoMin: 0, nivel: null };
      if (campo.name === 'cardioModalidade') modelo.cardio.modalidade = campo.value;
      if (campo.name === 'cardioDuracao') modelo.cardio.duracaoMin = paraNumero(campo.value) || 0;
      if (campo.name === 'cardioNivel') modelo.cardio.nivel = paraNumero(campo.value);
    } else return;
    await salvar();
    aviso('Modelo salvo.', 'ok', 1200);
  });

  raiz.addEventListener('click', async (ev) => {
    const alvo = ev.target.closest('[data-acao]');
    if (!alvo) return;
    const acao = alvo.dataset.acao;
    const i = alvo.dataset.i !== undefined ? Number(alvo.dataset.i) : null;

    if (acao === 'voltar') return irPara('#/modelos');

    if (acao === 'subir' || acao === 'descer') {
      const j = acao === 'subir' ? i - 1 : i + 1;
      if (j < 0 || j >= modelo.itens.length) return;
      const tmp = modelo.itens[i];
      modelo.itens[i] = modelo.itens[j];
      modelo.itens[j] = tmp;
      await salvar();
      return atualizar();
    }

    if (acao === 'remover-item') {
      modelo.itens.splice(i, 1);
      await salvar();
      return atualizar();
    }

    if (acao === 'add-item') {
      const escolhido = await escolherExercicio({ titulo: 'Adicionar ao modelo' });
      if (!escolhido) return;
      modelo.itens.push({ exercicioId: escolhido, seriesAlvo: 3, repsAlvoMin: 8, repsAlvoMax: 12 });
      await salvar();
      return atualizar();
    }

    if (acao === 'editar-item') {
      const it = modelo.itens[i];
      const ex = exercicios.get(it.exercicioId);
      const r = await folha({
        titulo: ex ? ex.nome : 'Exercício',
        corpo: `
          <div class="grade-3">
            <label class="rotulo">Séries <input type="text" inputmode="numeric" name="seriesAlvo" value="${esc(it.seriesAlvo)}"></label>
            <label class="rotulo">Reps mín. <input type="text" inputmode="numeric" name="repsAlvoMin" value="${esc(it.repsAlvoMin)}"></label>
            <label class="rotulo">Reps máx. <input type="text" inputmode="numeric" name="repsAlvoMax" value="${esc(it.repsAlvoMax)}"></label>
          </div>
          <label class="rotulo">Descanso deste exercício (segundos, opcional)
            <input type="text" inputmode="numeric" name="descansoSegundos" value="${esc(it.descansoSegundos ?? '')}"
              placeholder="${esc(ex ? ex.descansoPadraoSegundos : 90)}">
          </label>`,
        acoes: [
          { id: 'cancelar', rotulo: 'Cancelar', tipo: 'secundario' },
          { id: 'salvar', rotulo: 'Salvar', tipo: 'primario' }
        ]
      });
      if (r.acao !== 'salvar') return;
      it.seriesAlvo = Math.max(1, paraNumero(r.campos.seriesAlvo) || it.seriesAlvo);
      it.repsAlvoMin = Math.max(1, paraNumero(r.campos.repsAlvoMin) || it.repsAlvoMin);
      it.repsAlvoMax = Math.max(it.repsAlvoMin, paraNumero(r.campos.repsAlvoMax) || it.repsAlvoMax);
      const d = paraNumero(r.campos.descansoSegundos);
      if (d === null) delete it.descansoSegundos; else it.descansoSegundos = Math.max(0, d);
      await salvar();
      return atualizar();
    }

    if (acao === 'sem-cardio') {
      modelo.cardio = null;
      await salvar();
      aviso('Bloco de cardio removido.', 'ok');
      return atualizar();
    }

    if (acao === 'apagar-modelo') {
      const ok = await confirmar('Apagar este modelo? As sessões já registradas com ele continuam no histórico.',
        { titulo: 'Apagar modelo', okRotulo: 'Apagar', perigo: true });
      if (!ok) return;
      await bd.remover('modelos', modelo.id);
      aviso('Modelo apagado.', 'ok');
      return irPara('#/modelos');
    }
  });
}
