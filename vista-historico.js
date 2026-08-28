// vista-historico.js — lista de sessões concluídas (com filtros) e o detalhe de uma sessão.

import * as bd from './db.js';
import { icone, vazio, confirmar, aviso } from './ui.js';
import { esc, kg, num, milhar, dataLonga, hora, duracao, porId, agrupar } from './util.js';
import { irPara, atualizar } from './roteador.js';
import * as sessaoSrv from './sessao.js';
import { volumeTotal, volumeDaSerie } from './estatisticas.js';

const PERIODOS = [
  { id: '7', rotulo: '7 dias', dias: 7 },
  { id: '30', rotulo: '30 dias', dias: 30 },
  { id: '90', rotulo: '90 dias', dias: 90 },
  { id: 'tudo', rotulo: 'tudo', dias: null }
];

const filtro = { tipo: '', periodo: '30' };

export async function montar(raiz) {
  const todas = (await bd.todos('sessoes')).filter((s) => s.status === 'concluida');
  todas.sort((a, b) => b.inicioEm - a.inicioEm);
  const tipos = [...new Set(todas.map((s) => s.tipoSessao).filter(Boolean))];

  const periodo = PERIODOS.find((p) => p.id === filtro.periodo) || PERIODOS[1];
  const limite = periodo.dias ? Date.now() - periodo.dias * 86400000 : 0;
  const sessoes = todas.filter((s) => s.inicioEm >= limite && (!filtro.tipo || s.tipoSessao === filtro.tipo));

  const series = await bd.todos('series');
  const cardios = await bd.todos('cardio');
  const seriesPorSessao = agrupar(series, 'sessaoId');
  const cardioPorSessao = agrupar(cardios, 'sessaoId');

  const volumeTotalPeriodo = sessoes.reduce(
    (n, s) => n + volumeTotal(seriesPorSessao.get(s.id) || []), 0
  );

  raiz.innerHTML = `
    <header class="cabecalho">
      <h1 class="cabecalho__titulo">Histórico</h1>
      <p class="cabecalho__sup">${sessoes.length} treino(s) · ${milhar(volumeTotalPeriodo)} kg no período</p>
    </header>

    <div class="chips" id="filtro-periodo">
      ${PERIODOS.map((p) => `<button class="chip ${filtro.periodo === p.id ? 'chip--ativo' : ''}" data-periodo="${p.id}">${p.rotulo}</button>`).join('')}
    </div>
    <div class="chips" id="filtro-tipo">
      <button class="chip ${!filtro.tipo ? 'chip--ativo' : ''}" data-tipo="">todos</button>
      ${tipos.map((t) => `<button class="chip ${filtro.tipo === t ? 'chip--ativo' : ''}" data-tipo="${esc(t)}">${esc(t)}</button>`).join('')}
    </div>

    ${sessoes.length ? `<div class="lista-sessoes">${sessoes.map((s) => {
      const ss = seriesPorSessao.get(s.id) || [];
      const cc = cardioPorSessao.get(s.id) || [];
      const minutos = cc.reduce((n, c) => n + (Number(c.duracaoMin) || 0), 0);
      return `
        <button class="item-sessao" data-sessao="${esc(s.id)}">
          <div class="item-sessao__linha">
            <strong>${esc(s.nomeTreino || s.tipoSessao || 'Treino')}</strong>
            <span class="texto-fraco">${dataLonga(s.inicioEm)}</span>
          </div>
          <div class="item-sessao__linha texto-fraco">
            <span>${ss.filter((x) => !x.aquecimento).length} séries · ${milhar(volumeTotal(ss))} kg</span>
            <span>${s.fimEm ? duracao((s.fimEm - s.inicioEm) / 1000) : '—'}${minutos ? ' · ' + minutos + ' min bike' : ''}</span>
          </div>
        </button>`;
    }).join('')}</div>` : vazio('Nenhum treino no período selecionado.', 'Ajuste os filtros ou registre um treino.')}`;

  raiz.addEventListener('click', (ev) => {
    const periodoBtn = ev.target.closest('[data-periodo]');
    if (periodoBtn) { filtro.periodo = periodoBtn.dataset.periodo; return atualizar(); }
    const tipoBtn = ev.target.closest('[data-tipo]');
    if (tipoBtn) { filtro.tipo = tipoBtn.dataset.tipo; return atualizar(); }
    const item = ev.target.closest('[data-sessao]');
    if (item) return irPara('#/historico/' + encodeURIComponent(item.dataset.sessao));
  });
}

export async function montarDetalhe(raiz, id) {
  const sessao = await bd.obter('sessoes', id);
  if (!sessao) {
    raiz.innerHTML = vazio('Sessão não encontrada.');
    return;
  }
  const exercicios = porId(await bd.todos('exercicios'));
  const series = await bd.seriesDaSessao(sessao.id);
  const cardios = await bd.cardioDaSessao(sessao.id);
  series.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));

  const ordemPlano = (sessao.plano || []).map((i) => i.exercicioId);
  const grupos = [...agrupar(series, 'exercicioId').entries()].sort((a, b) => {
    const ia = ordemPlano.indexOf(a[0]);
    const ib = ordemPlano.indexOf(b[0]);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  raiz.innerHTML = `
    <header class="cabecalho cabecalho--com-voltar">
      <button class="botao-icone" data-acao="voltar" aria-label="Voltar">${icone('seta_esquerda', 22)}</button>
      <div>
        <h1 class="cabecalho__titulo">${esc(sessao.nomeTreino || sessao.tipoSessao || 'Treino')}</h1>
        <p class="cabecalho__sup">${dataLonga(sessao.inicioEm)} · ${hora(sessao.inicioEm)}${sessao.fimEm ? ' – ' + hora(sessao.fimEm) : ''}</p>
      </div>
    </header>

    <div class="metricas">
      <div class="metrica"><span class="metrica__valor">${series.filter((s) => !s.aquecimento).length}</span><span class="metrica__rotulo">séries</span></div>
      <div class="metrica"><span class="metrica__valor">${milhar(volumeTotal(series))}</span><span class="metrica__rotulo">kg</span></div>
      <div class="metrica"><span class="metrica__valor">${grupos.length}</span><span class="metrica__rotulo">exercícios</span></div>
      <div class="metrica"><span class="metrica__valor">${sessao.fimEm ? duracao((sessao.fimEm - sessao.inicioEm) / 1000) : '—'}</span><span class="metrica__rotulo">duração</span></div>
    </div>

    ${grupos.length ? grupos.map(([exId, lista]) => {
      const ex = exercicios.get(exId);
      return `
        <section class="cartao">
          <div class="cartao__topo">
            <h3>${esc(ex ? ex.nome : 'Exercício removido')}</h3>
            <button class="botao-icone" data-acao="ver-exercicio" data-ex="${esc(exId)}" aria-label="Ver progresso">${icone('grafico', 18)}</button>
          </div>
          <table class="tabela">
            <thead><tr><th>#</th><th>kg</th><th>reps</th><th>volume</th><th></th></tr></thead>
            <tbody>${lista.map((s, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${kg(s.cargaKg)}</td>
                <td>${num(s.reps)}</td>
                <td>${milhar(volumeDaSerie(s))}</td>
                <td class="texto-fraco">${s.aquecimento ? 'aq' : ''}${s.falha ? ' falha' : ''}${s.rpe ? ' RPE ' + esc(s.rpe) : ''}</td>
              </tr>`).join('')}</tbody>
          </table>
        </section>`;
    }).join('') : vazio('Nenhuma série registrada nesta sessão.')}

    ${cardios.length ? `
      <section class="cartao">
        <div class="cartao__topo"><h3>${icone('bike', 18)} Cardio</h3></div>
        ${cardios.map((c) => `<p class="texto-corpo">${esc(c.modalidade)} · ${num(c.duracaoMin)} min${c.nivel ? ' · nível ' + num(c.nivel) : ''}${c.distanciaKm ? ' · ' + num(c.distanciaKm, 1) + ' km' : ''}</p>`).join('')}
      </section>` : ''}

    ${sessao.anotacoes ? `
      <section class="cartao">
        <div class="cartao__topo"><h3>Anotações</h3></div>
        <p class="texto-corpo">${esc(sessao.anotacoes)}</p>
      </section>` : ''}

    <button class="botao botao--secundario botao--largo" data-acao="repetir-treino">${icone('repetir', 18)} Repetir este treino</button>
    <button class="botao botao--texto botao--perigo-texto" data-acao="apagar-sessao">Apagar esta sessão</button>`;

  raiz.addEventListener('click', async (ev) => {
    const alvo = ev.target.closest('[data-acao]');
    if (!alvo) return;
    const acao = alvo.dataset.acao;
    if (acao === 'voltar') return irPara('#/historico');
    if (acao === 'ver-exercicio') return irPara('#/exercicios/' + encodeURIComponent(alvo.dataset.ex));
    if (acao === 'repetir-treino') {
      const abertas = await bd.porIndice('sessoes', 'status', 'aberta');
      if (abertas.length) { aviso('Já existe um treino em andamento.', 'erro'); return irPara('#/sessao'); }
      const modelo = sessao.modeloId ? await bd.obter('modelos', sessao.modeloId) : null;
      await sessaoSrv.iniciarSessao(modelo || {
        id: null,
        nome: sessao.nomeTreino,
        tipoSessao: sessao.tipoSessao,
        itens: (sessao.plano || []).map((i) => ({ ...i })),
        cardio: sessao.cardioPlanejado
      });
      return irPara('#/sessao');
    }
    if (acao === 'apagar-sessao') {
      const ok = await confirmar('Apagar esta sessão e todas as séries dela? Não dá para desfazer.',
        { titulo: 'Apagar sessão', okRotulo: 'Apagar', perigo: true });
      if (!ok) return;
      await sessaoSrv.apagarSessao(sessao.id);
      aviso('Sessão apagada.', 'ok');
      return irPara('#/historico');
    }
  });
}
