// vista-exercicios.js — biblioteca de exercícios (CRUD + busca) e a tela de progresso.

import * as bd from './db.js';
import { icone, vazio, confirmar, aviso } from './ui.js';
import { esc, kg, num, milhar, dataLonga, dataCurta, chaveBusca, GRUPOS, epley } from './util.js';
import { irPara, atualizar } from './roteador.js';
import { formExercicio } from './seletores.js';
import { grafico } from './charts.js';
import { porSessao, recordes, estagnacao } from './estatisticas.js';

const filtro = { termo: '', grupo: '' };

export async function montar(raiz) {
  const exercicios = (await bd.todos('exercicios')).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const series = await bd.todos('series');
  const usoPorExercicio = new Map();
  for (const s of series) usoPorExercicio.set(s.exercicioId, (usoPorExercicio.get(s.exercicioId) || 0) + 1);

  const visiveis = exercicios.filter((e) => {
    const alvo = chaveBusca(e.nome + ' ' + e.grupoMuscular + ' ' + e.equipamento);
    return (!filtro.termo || alvo.includes(chaveBusca(filtro.termo)))
      && (!filtro.grupo || e.grupoMuscular === filtro.grupo);
  });

  raiz.innerHTML = `
    <header class="cabecalho">
      <h1 class="cabecalho__titulo">Exercícios</h1>
      <p class="cabecalho__sup">${exercicios.length} cadastrados</p>
    </header>

    <div class="campo-busca">
      ${icone('busca', 18)}
      <input type="search" id="busca-ex" placeholder="Buscar por nome ou grupo" value="${esc(filtro.termo)}" autocomplete="off">
    </div>

    <div class="chips" id="chips-grupo">
      <button class="chip ${!filtro.grupo ? 'chip--ativo' : ''}" data-grupo="">todos</button>
      ${GRUPOS.map((g) => `<button class="chip ${filtro.grupo === g ? 'chip--ativo' : ''}" data-grupo="${esc(g)}">${esc(g)}</button>`).join('')}
    </div>

    <button class="botao botao--secundario botao--largo" data-acao="novo">${icone('mais', 18)} Novo exercício</button>

    ${visiveis.length ? `<div class="lista-escolha">${visiveis.map((e) => `
      <button class="item-escolha" data-ex="${esc(e.id)}">
        <span class="item-escolha__nome">${esc(e.nome)}</span>
        <span class="item-escolha__meta">
          <span class="etiqueta">${esc(e.grupoMuscular)}</span>
          <span class="texto-fraco">${usoPorExercicio.get(e.id) || 0} séries</span>
        </span>
      </button>`).join('')}</div>` : vazio('Nenhum exercício encontrado.', 'Tente outro termo ou crie um novo.')}`;

  const busca = raiz.querySelector('#busca-ex');
  busca.addEventListener('input', () => {
    filtro.termo = busca.value;
    const termo = chaveBusca(filtro.termo);
    raiz.querySelectorAll('.item-escolha').forEach((el) => {
      const nome = chaveBusca(el.textContent);
      el.hidden = !!termo && !nome.includes(termo);
    });
  });

  raiz.addEventListener('click', async (ev) => {
    const chip = ev.target.closest('[data-grupo]');
    if (chip) { filtro.grupo = chip.dataset.grupo; return atualizar(); }
    const novo = ev.target.closest('[data-acao="novo"]');
    if (novo) {
      const criado = await formExercicio(null);
      if (criado) atualizar();
      return;
    }
    const item = ev.target.closest('[data-ex]');
    if (item) return irPara('#/exercicios/' + encodeURIComponent(item.dataset.ex));
  });
}

export async function montarDetalhe(raiz, id) {
  const ex = await bd.obter('exercicios', id);
  if (!ex) {
    raiz.innerHTML = vazio('Exercício não encontrado.');
    return;
  }
  const series = await bd.seriesDoExercicio(id);
  const sessoes = porSessao(series);
  const prs = recordes(series);
  const est = estagnacao(sessoes);

  const pontosCarga = sessoes.map((s) => ({ x: s.dataEm, y: s.maxCarga }));
  const pontosVolume = sessoes.map((s) => ({ x: s.dataEm, y: s.volume }));

  raiz.innerHTML = `
    <header class="cabecalho cabecalho--com-voltar">
      <button class="botao-icone" data-acao="voltar" aria-label="Voltar">${icone('seta_esquerda', 22)}</button>
      <div>
        <h1 class="cabecalho__titulo">${esc(ex.nome)}</h1>
        <p class="cabecalho__sup">${esc(ex.grupoMuscular)} · ${esc(ex.equipamento)} · descanso ${num(ex.descansoPadraoSegundos)}s</p>
      </div>
    </header>

    ${ex.observacoes ? `<p class="texto-corpo nota">${icone('info', 16)} ${esc(ex.observacoes)}</p>` : ''}

    ${est.estagnado ? `
      <div class="banner banner--aviso">
        ${icone('alerta', 20)}
        <div>
          <strong>Progresso parado</strong>
          <p class="texto-fraco">
            ${est.sessoesSemGanhoCarga >= est.limite ? `Sem aumentar a carga máxima há ${est.sessoesSemGanhoCarga} sessões. ` : ''}
            ${est.sessoesSemGanhoVolume >= est.limite ? `Sem novo recorde de volume há ${est.sessoesSemGanhoVolume} sessões.` : ''}
          </p>
        </div>
      </div>` : ''}

    ${prs ? `
      <section class="cartao">
        <div class="cartao__topo"><h3>${icone('troféu', 18)} Recordes pessoais</h3></div>
        <div class="metricas">
          <div class="metrica">
            <span class="metrica__valor">${kg(prs.maiorCarga.valor)}<small>kg</small></span>
            <span class="metrica__rotulo">maior carga</span>
            <span class="metrica__nota">${dataCurta(prs.maiorCarga.serie.dataEm)} · ${num(prs.maiorCarga.serie.reps)} reps</span>
          </div>
          <div class="metrica">
            <span class="metrica__valor">${milhar(prs.maiorVolumeSerie.valor)}<small>kg</small></span>
            <span class="metrica__rotulo">volume numa série</span>
            <span class="metrica__nota">${kg(prs.maiorVolumeSerie.serie.cargaKg)} × ${num(prs.maiorVolumeSerie.serie.reps)}</span>
          </div>
          <div class="metrica">
            <span class="metrica__valor">${kg(prs.melhor1RM.valor)}<small>kg</small></span>
            <span class="metrica__rotulo">1RM estimado</span>
            <span class="metrica__nota">Epley · ${dataCurta(prs.melhor1RM.serie.dataEm)}</span>
          </div>
        </div>
      </section>` : ''}

    <section class="cartao">
      <div class="cartao__topo"><h3>Maior carga por sessão</h3><span class="etiqueta">kg</span></div>
      <canvas id="g-carga" class="grafico"></canvas>
    </section>

    <section class="cartao">
      <div class="cartao__topo"><h3>Volume por sessão</h3><span class="etiqueta">kg × reps</span></div>
      <canvas id="g-volume" class="grafico"></canvas>
    </section>

    <section class="cartao">
      <div class="cartao__topo"><h3>Histórico completo</h3><span class="etiqueta">${series.length} séries</span></div>
      ${sessoes.length ? `<div class="historico-ex">${[...sessoes].reverse().map((s) => `
        <div class="historico-ex__sessao">
          <div class="historico-ex__data">
            <strong>${dataLonga(s.dataEm)}</strong>
            <span class="texto-fraco">${milhar(s.volume)} kg · máx ${kg(s.maxCarga)} kg · 1RM ${kg(s.melhor1RM)} kg</span>
          </div>
          <table class="tabela">
            <thead><tr><th>#</th><th>kg</th><th>reps</th><th>1RM</th><th></th></tr></thead>
            <tbody>${s.series.map((se, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${kg(se.cargaKg)}</td>
                <td>${num(se.reps)}</td>
                <td class="texto-fraco">${kg(epley(se.cargaKg, se.reps))}</td>
                <td class="texto-fraco">${se.aquecimento ? 'aq' : ''}${se.falha ? ' falha' : ''}${se.rpe ? ' RPE ' + esc(se.rpe) : ''}</td>
              </tr>`).join('')}</tbody>
          </table>
        </div>`).join('')}</div>` : vazio('Este exercício ainda não tem séries registradas.')}
    </section>

    <button class="botao botao--secundario botao--largo" data-acao="editar">${icone('lapis', 18)} Editar exercício</button>
    <button class="botao botao--texto botao--perigo-texto" data-acao="apagar">Apagar exercício</button>`;

  grafico(raiz.querySelector('#g-carga'), pontosCarga, { tipo: 'linha', sufixo: 'kg', casas: 1 });
  grafico(raiz.querySelector('#g-volume'), pontosVolume, { tipo: 'barras', sufixo: 'kg', casas: 0 });

  raiz.addEventListener('click', async (ev) => {
    const alvo = ev.target.closest('[data-acao]');
    if (!alvo) return;
    if (alvo.dataset.acao === 'voltar') return irPara('#/exercicios');
    if (alvo.dataset.acao === 'editar') {
      const salvo = await formExercicio(ex);
      if (salvo) atualizar();
      return;
    }
    if (alvo.dataset.acao === 'apagar') {
      const ok = await confirmar(
        series.length
          ? `Este exercício tem ${series.length} séries no histórico. Apagar o exercício mantém as séries, mas elas ficam sem nome. Continuar?`
          : 'Apagar este exercício?',
        { titulo: 'Apagar exercício', okRotulo: 'Apagar', perigo: true }
      );
      if (!ok) return;
      await bd.remover('exercicios', ex.id);
      aviso('Exercício apagado.', 'ok');
      return irPara('#/exercicios');
    }
  });
}
