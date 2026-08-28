// vista-treinar.js — tela inicial: treino do dia, retomar sessão, resumo da semana.

import * as bd from './db.js';
import { icone, vazio, confirmar, aviso } from './ui.js';
import { barrasHorizontais } from './charts.js';
import { esc, DIAS, dataLonga, milhar, porId, duracao } from './util.js';
import { app, buscarSessaoAberta } from './estado.js';
import { escolherModelo } from './seletores.js';
import * as sessaoSrv from './sessao.js';
import { resumoSemanal } from './estatisticas.js';
import { statusBackup, DIAS_LEMBRETE } from './backup.js';
import { irPara, atualizar } from './roteador.js';

async function modeloDoDia() {
  const hoje = new Date().getDay(); // 0 = domingo
  const modelos = await bd.todos('modelos');
  const doDia = modelos.filter((m) => Number(m.diaSemana) === hoje);
  return { modelo: doDia[0] || null, modelos };
}

export async function montar(raiz) {
  const { modelo } = await modeloDoDia();
  const exercicios = porId(await bd.todos('exercicios'));
  const aberta = await buscarSessaoAberta();
  const resumo = await resumoSemanal();
  const backup = await statusBackup();
  const agora = new Date();

  const listaPlano = modelo
    ? modelo.itens.map((i) => {
        const ex = exercicios.get(i.exercicioId);
        return `<li><span>${esc(ex ? ex.nome : 'Exercício removido')}</span>
          <span class="texto-fraco">${i.seriesAlvo}×${i.repsAlvoMin}-${i.repsAlvoMax}</span></li>`;
      }).join('')
    : '';

  raiz.innerHTML = `
    <header class="cabecalho">
      <p class="cabecalho__sup">${esc(DIAS[agora.getDay()])}, ${dataLonga(Date.now())}</p>
      <h1 class="cabecalho__titulo">${modelo ? esc(modelo.nome) : 'Dia de descanso'}</h1>
    </header>

    ${aberta ? `
      <div class="banner banner--acento">
        <div>
          ${icone('play', 20)}
          <strong>Treino em andamento</strong>
          <p class="texto-fraco">${esc(aberta.nomeTreino || aberta.tipoSessao)} · começou ${new Date(aberta.inicioEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
        </div>
        <div class="banner__acoes">
          <button class="botao botao--primario" data-acao="retomar">Retomar</button>
          <button class="botao botao--secundario" data-acao="descartar">Descartar</button>
        </div>
      </div>` : ''}

    ${backup.precisa ? `
      <div class="banner banner--aviso" data-acao="ir-backup">
        ${icone('alerta', 20)}
        <div>
          <strong>Faça um backup</strong>
          <p class="texto-fraco">${backup.nunca
            ? 'Você ainda não exportou seus dados.'
            : `Última exportação há ${backup.dias} dias (lembrete a cada ${DIAS_LEMBRETE}).`}</p>
        </div>
        ${icone('seta_direita', 18)}
      </div>` : ''}

    <section class="cartao">
      ${modelo ? `
        <div class="cartao__topo">
          <h2>${esc(modelo.tipoSessao)}</h2>
          <span class="etiqueta">${modelo.itens.length} exercícios</span>
        </div>
        <ul class="lista-plano">${listaPlano}</ul>
        ${modelo.cardio ? `<p class="texto-fraco linha-cardio">${icone('bike', 16)} Cardio ao final: ${esc(modelo.cardio.modalidade)} · ${modelo.cardio.duracaoMin} min · nível ${modelo.cardio.nivel}</p>` : ''}
      ` : `
        <p class="texto-corpo">Hoje não há treino programado. Aproveite para descansar — ou escolha um treino manualmente.</p>
      `}
      <button class="botao botao--grande botao--primario" data-acao="iniciar" ${aberta ? 'disabled' : ''}>
        ${icone('play', 22)} ${modelo ? 'Iniciar treino' : 'Escolher treino'}
      </button>
      <button class="botao botao--texto" data-acao="outro">Escolher outro treino</button>
    </section>

    <section class="cartao">
      <div class="cartao__topo">
        <h2>Resumo da semana</h2>
        <span class="etiqueta">${esc(dataLonga(Date.now()))}</span>
      </div>
      <div class="metricas">
        <div class="metrica"><span class="metrica__valor">${resumo.treinos}</span><span class="metrica__rotulo">treinos</span></div>
        <div class="metrica"><span class="metrica__valor">${milhar(resumo.volume)}</span><span class="metrica__rotulo">kg de volume</span></div>
        <div class="metrica"><span class="metrica__valor">${resumo.minutosCardio}</span><span class="metrica__rotulo">min de cardio</span></div>
        <div class="metrica"><span class="metrica__valor">${resumo.series}</span><span class="metrica__rotulo">séries</span></div>
      </div>
      ${resumo.volumePorGrupo.length
        ? barrasHorizontais(resumo.volumePorGrupo.map((g) => ({ rotulo: esc(g.grupo), valor: g.valor })))
        : vazio('Nenhum treino registrado nesta semana.', 'Comece pelo botão acima.')}
      ${resumo.treinos ? `<p class="texto-fraco">Tempo de treino na semana: ${duracao(resumo.minutosTreino * 60)}.</p>` : ''}
    </section>`;

  raiz.addEventListener('click', async (ev) => {
    const alvo = ev.target.closest('[data-acao]');
    if (!alvo) return;
    const acao = alvo.dataset.acao;

    if (acao === 'retomar') return irPara('#/sessao');

    if (acao === 'descartar') {
      const ok = await confirmar('Descartar o treino em andamento? As séries já registradas nele serão apagadas.',
        { titulo: 'Descartar treino', okRotulo: 'Descartar', perigo: true });
      if (!ok) return;
      await sessaoSrv.descartarSessao(app.sessaoAberta);
      aviso('Treino descartado.', 'ok');
      return atualizar();
    }

    if (acao === 'ir-backup') return irPara('#/ajustes');

    if (acao === 'iniciar' || acao === 'outro') {
      if (app.sessaoAberta) return irPara('#/sessao');
      let escolhido = modelo;
      if (acao === 'outro' || !modelo) {
        escolhido = await escolherModelo();
        if (!escolhido) return;
      }
      await sessaoSrv.iniciarSessao(escolhido);
      return irPara('#/sessao');
    }
  });
}
