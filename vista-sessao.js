// vista-sessao.js — execução do treino. Registro em dois toques, pré-preenchido
// com a última vez, com gravação imediata no IndexedDB.

import * as bd from './db.js';
import { icone, confirmar, aviso, folha, selectHTML } from './ui.js';
import { esc, kg, num, paraNumero, relogio, duracao, milhar, dataCurta } from './util.js';
import { app } from './estado.js';
import * as sessaoSrv from './sessao.js';
import * as timer from './timer.js';
import { escolherExercicio } from './seletores.js';
import { irPara } from './roteador.js';
import { volumeTotal } from './estatisticas.js';

const MODALIDADES = ['bike', 'esteira', 'elíptico', 'escada', 'remo', 'corrida'];

let raizAtual = null;
let contextoAtual = null;
let relogioSessao = null;
const ativas = new Map();     // exercicioId -> índice da linha em edição
const rascunhos = new Map();  // "exId#i" -> { aquecimento, falha, rpe }

export function desmontar() {
  clearInterval(relogioSessao);
  relogioSessao = null;
  raizAtual = null;
  contextoAtual = null;
}

function chaveRascunho(exId, i) { return exId + '#' + i; }

function rascunho(exId, i) {
  const k = chaveRascunho(exId, i);
  if (!rascunhos.has(k)) rascunhos.set(k, { aquecimento: false, falha: false, rpe: '' });
  return rascunhos.get(k);
}

function descansoDoExercicio(item, ex) {
  return Number(item && item.descansoSegundos) || Number(ex && ex.descansoPadraoSegundos) || 90;
}

// --- desenho ---------------------------------------------------------------

function linhaFeita(serie, indice) {
  const marcas = [
    serie.aquecimento ? '<span class="etiqueta etiqueta--fraca">aq</span>' : '',
    serie.falha ? '<span class="etiqueta etiqueta--fraca">falha</span>' : '',
    serie.rpe ? `<span class="etiqueta etiqueta--fraca">RPE ${esc(serie.rpe)}</span>` : ''
  ].join('');
  return `
    <div class="serie serie--feita" data-i="${indice}">
      <span class="serie__n">${indice + 1}</span>
      <span class="serie__valor">${kg(serie.cargaKg)}<small>kg</small></span>
      <span class="serie__valor">${num(serie.reps)}<small>reps</small></span>
      <span class="serie__marcas">${marcas}</span>
      <button class="botao-icone" data-acao="editar-serie" data-i="${indice}" aria-label="Editar série">${icone('lapis', 18)}</button>
      <button class="botao-icone botao-icone--perigo" data-acao="apagar-serie" data-i="${indice}" aria-label="Apagar série">${icone('x', 18)}</button>
    </div>`;
}

function linhaEditavel(exId, indice, valores, ativa, item) {
  const flags = rascunho(exId, indice);
  return `
    <div class="serie ${ativa ? 'serie--ativa' : ''}" data-i="${indice}">
      <span class="serie__n">${indice + 1}</span>
      <input class="campo-num" type="text" inputmode="decimal" enterkeyhint="done"
        name="carga" data-i="${indice}" value="${esc(valores.cargaKg === '' ? '' : kg(valores.cargaKg))}"
        placeholder="kg" aria-label="Carga em quilos">
      <input class="campo-num" type="text" inputmode="numeric" enterkeyhint="done"
        name="reps" data-i="${indice}" value="${esc(valores.reps === '' ? '' : valores.reps)}"
        placeholder="${item ? item.repsAlvoMin + '-' + item.repsAlvoMax : 'reps'}" aria-label="Repetições">
      <button class="botao-check" data-acao="confirmar-serie" data-i="${indice}" aria-label="Confirmar série">${icone('check', 24)}</button>
    </div>
    ${ativa ? `
    <div class="ajustes-rapidos">
      <button class="botao-rapido" data-acao="delta-carga" data-i="${indice}" data-v="-${app.prefs.incrementoKg}">−${num(app.prefs.incrementoKg, 1)}</button>
      <button class="botao-rapido" data-acao="delta-carga" data-i="${indice}" data-v="${app.prefs.incrementoKg}">+${num(app.prefs.incrementoKg, 1)}</button>
      <button class="botao-rapido" data-acao="delta-reps" data-i="${indice}" data-v="-1">−1 rep</button>
      <button class="botao-rapido" data-acao="delta-reps" data-i="${indice}" data-v="1">+1 rep</button>
      <button class="botao-rapido" data-acao="repetir" data-i="${indice}">${icone('repetir', 16)} repetir anterior</button>
      <button class="botao-rapido ${flags.aquecimento ? 'botao-rapido--ativo' : ''}" data-acao="flag-aq" data-i="${indice}">aquecimento</button>
      <button class="botao-rapido ${flags.falha ? 'botao-rapido--ativo' : ''}" data-acao="flag-falha" data-i="${indice}">falha</button>
      ${app.prefs.mostrarRPE ? `<input class="campo-rpe" type="text" inputmode="decimal" name="rpe" data-i="${indice}"
        value="${esc(flags.rpe)}" placeholder="RPE" aria-label="RPE">` : ''}
    </div>` : ''}`;
}

function cartaoExercicio(item, ctx) {
  const ex = ctx.exercicios.get(item.exercicioId);
  const feitas = ctx.porExercicio.get(item.exercicioId) || [];
  const ultima = ctx.ultimas.get(item.exercicioId);
  const alvo = Math.max(1, Number(item.seriesAlvo) || 3);
  const totalLinhas = Math.max(alvo, feitas.length);
  // Sem override, a linha ativa é a primeira ainda não registrada (-1 = exercício completo).
  const padraoAtiva = feitas.length < totalLinhas ? feitas.length : -1;
  const ativa = ativas.has(item.exercicioId) ? ativas.get(item.exercicioId) : padraoAtiva;

  const linhas = [];
  for (let i = 0; i < totalLinhas; i++) {
    const feita = feitas[i];
    if (feita && ativa !== i) {
      linhas.push(linhaFeita(feita, i));
    } else {
      const valores = feita
        ? { cargaKg: feita.cargaKg, reps: feita.reps }
        : sessaoSrv.sugestao(ultima, i, item, feitas);
      linhas.push(linhaEditavel(item.exercicioId, i, valores, ativa === i, item, !!feita));
    }
  }

  const resumoUltima = ultima && ultima.series.length
    ? `última vez (${dataCurta(ultima.dataEm)}): ${ultima.series.map((s) => `${kg(s.cargaKg)}×${s.reps}`).join(' · ')}`
    : 'primeira vez com este exercício';

  return `
    <section class="cartao cartao--exercicio" data-ex="${esc(item.exercicioId)}">
      <div class="cartao__topo">
        <h3>${esc(ex ? ex.nome : 'Exercício removido')}</h3>
        <button class="botao-icone" data-acao="menu-ex" aria-label="Opções do exercício">${icone('ajustes', 18)}</button>
      </div>
      <p class="texto-fraco linha-meta">
        ${alvo}×${item.repsAlvoMin}-${item.repsAlvoMax} · descanso ${relogio(descansoDoExercicio(item, ex))}
      </p>
      <p class="texto-fraco linha-meta">${esc(resumoUltima)}</p>
      <div class="series">${linhas.join('')}</div>
      <div class="cartao__acoes">
        <button class="botao botao--texto" data-acao="add-serie">${icone('mais', 16)} série extra</button>
        <button class="botao botao--texto" data-acao="descansar">${icone('relogio', 16)} descansar</button>
        <button class="botao botao--texto" data-acao="progresso">${icone('grafico', 16)} progresso</button>
      </div>
    </section>`;
}

function cartaoCardio(ctx) {
  const c = ctx.cardio || ctx.sessao.cardioPlanejado || { modalidade: 'bike', duracaoMin: '', nivel: '', distanciaKm: '' };
  const salvo = !!ctx.cardio;
  return `
    <section class="cartao" id="cartao-cardio">
      <div class="cartao__topo">
        <h3>${icone('bike', 18)} Cardio</h3>
        ${salvo ? '<span class="etiqueta etiqueta--ok">registrado</span>' : ''}
      </div>
      <div class="grade-2">
        <label class="rotulo">Modalidade ${selectHTML('modalidade', MODALIDADES, c.modalidade, 'data-cardio')}</label>
        <label class="rotulo">Duração (min)
          <input type="text" inputmode="numeric" name="duracaoMin" data-cardio value="${esc(c.duracaoMin ?? '')}" placeholder="15">
        </label>
        <label class="rotulo">Nível
          <input type="text" inputmode="numeric" name="nivel" data-cardio value="${esc(c.nivel ?? '')}" placeholder="8">
        </label>
        <label class="rotulo">Distância (km)
          <input type="text" inputmode="decimal" name="distanciaKm" data-cardio value="${esc(c.distanciaKm ?? '')}" placeholder="opcional">
        </label>
      </div>
      <button class="botao botao--secundario" data-acao="salvar-cardio">${icone('check', 18)} ${salvo ? 'Atualizar cardio' : 'Registrar cardio'}</button>
    </section>`;
}

function desenhar(ctx) {
  const { sessao } = ctx;
  const volume = volumeTotal(ctx.series);
  const qtd = ctx.series.filter((s) => !s.aquecimento).length;

  raizAtual.innerHTML = `
    <header class="cabecalho cabecalho--sessao">
      <div>
        <p class="cabecalho__sup">${esc(sessao.tipoSessao)} · começou ${new Date(sessao.inicioEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
        <h1 class="cabecalho__titulo">${esc(sessao.nomeTreino || 'Treino')}</h1>
      </div>
      <div class="cronometro-sessao" id="tempo-sessao">${duracao((Date.now() - sessao.inicioEm) / 1000)}</div>
    </header>

    <div class="tira-metricas">
      <span>${qtd} séries</span>
      <span>${milhar(volume)} kg</span>
      <span>${ctx.porExercicio.size} exercícios</span>
      <button class="botao-tira ${timer.telaAcesaAtiva() ? 'botao-tira--ativo' : ''}" data-acao="toggle-tela">
        ${icone('chama', 15)} tela ${timer.telaAcesaAtiva() ? 'acesa' : 'normal'}
      </button>
    </div>

    ${sessao.plano.map((item) => cartaoExercicio(item, ctx)).join('')}

    ${ctx.idsExtras.map((id) => cartaoExercicio(
      { exercicioId: id, seriesAlvo: (ctx.porExercicio.get(id) || []).length, repsAlvoMin: 8, repsAlvoMax: 12 }, ctx
    )).join('')}

    <button class="botao botao--secundario botao--largo" data-acao="add-exercicio">
      ${icone('mais', 18)} Adicionar exercício
    </button>

    ${cartaoCardio(ctx)}

    <section class="cartao">
      <label class="rotulo">Anotações do treino
        <textarea name="anotacoes" rows="3" placeholder="Como foi o treino, dores, ajustes…">${esc(sessao.anotacoes || '')}</textarea>
      </label>
    </section>

    <button class="botao botao--grande botao--primario" data-acao="finalizar">${icone('check', 22)} Finalizar treino</button>
    <button class="botao botao--texto botao--perigo-texto" data-acao="descartar">Descartar treino</button>`;

  clearInterval(relogioSessao);
  relogioSessao = setInterval(() => {
    const el = document.getElementById('tempo-sessao');
    if (!el) return clearInterval(relogioSessao);
    el.textContent = duracao((Date.now() - sessao.inicioEm) / 1000);
  }, 1000);
}

async function redesenhar(manterRolagem = true) {
  const y = window.scrollY;
  contextoAtual = await sessaoSrv.contexto(contextoAtual.sessao);
  desenhar(contextoAtual);
  if (manterRolagem) window.scrollTo(0, y);
}

// --- interações ------------------------------------------------------------

function valoresDaLinha(exId, indice) {
  const cartao = raizAtual.querySelector(`[data-ex="${CSS.escape(exId)}"]`);
  if (!cartao) return null;
  const carga = cartao.querySelector(`input[name="carga"][data-i="${indice}"]`);
  const reps = cartao.querySelector(`input[name="reps"][data-i="${indice}"]`);
  const rpe = cartao.querySelector(`input[name="rpe"][data-i="${indice}"]`);
  return {
    campoCarga: carga,
    campoReps: reps,
    cargaKg: carga ? paraNumero(carga.value) : null,
    reps: reps ? paraNumero(reps.value) : null,
    rpe: rpe ? paraNumero(rpe.value) : null
  };
}

async function confirmarSerie(exId, indice) {
  const v = valoresDaLinha(exId, indice);
  if (!v) return;
  if (v.reps === null || v.reps <= 0) {
    aviso('Informe as repetições.', 'erro');
    if (v.campoReps) v.campoReps.focus();
    return;
  }
  const flags = rascunho(exId, indice);
  const feitas = contextoAtual.porExercicio.get(exId) || [];
  const existente = feitas[indice];

  await sessaoSrv.registrarSerie(contextoAtual.sessao, {
    id: existente ? existente.id : null,
    exercicioId: exId,
    ordem: indice + 1,
    cargaKg: v.cargaKg === null ? 0 : v.cargaKg,
    reps: v.reps,
    rpe: flags.rpe === '' ? v.rpe : paraNumero(flags.rpe),
    aquecimento: flags.aquecimento,
    falha: flags.falha,
    dataEm: existente ? existente.dataEm : Date.now()
  });

  timer.tocarClique();
  rascunhos.delete(chaveRascunho(exId, indice));
  ativas.delete(exId); // volta a seguir a primeira linha pendente

  const item = contextoAtual.sessao.plano.find((i) => i.exercicioId === exId);
  const ex = contextoAtual.exercicios.get(exId);
  if (app.prefs.descansoAutomatico && !flags.aquecimento && !existente) {
    timer.iniciar(descansoDoExercicio(item, ex), { exercicioNome: ex ? ex.nome : '', exercicioId: exId });
  }
  await redesenhar();
}

/** Reposiciona a barra de ajustes rápidos sob a linha recém-focada. */
function moverAjustesRapidos(cartao, indice) {
  const barra = cartao.querySelector('.ajustes-rapidos');
  const linha = cartao.querySelector(`.serie[data-i="${indice}"]`);
  if (!barra || !linha) return;
  cartao.querySelectorAll('.serie').forEach((l) => {
    l.classList.toggle('serie--ativa', Number(l.dataset.i) === indice);
  });
  barra.querySelectorAll('[data-i]').forEach((b) => { b.dataset.i = String(indice); });
  linha.after(barra);
}

function ajustarCampo(exId, indice, campo, delta) {
  const v = valoresDaLinha(exId, indice);
  if (!v) return;
  const alvo = campo === 'carga' ? v.campoCarga : v.campoReps;
  if (!alvo) return;
  const atual = paraNumero(alvo.value) || 0;
  const novo = Math.max(0, Math.round((atual + delta) * 100) / 100);
  alvo.value = campo === 'carga' ? kg(novo) : String(novo);
  timer.tocarClique();
}

async function menuExercicio(exId) {
  const ex = contextoAtual.exercicios.get(exId);
  const item = contextoAtual.sessao.plano.find((i) => i.exercicioId === exId);
  const r = await folha({
    titulo: ex ? ex.nome : 'Exercício',
    corpo: item ? `
      <div class="grade-3">
        <label class="rotulo">Séries
          <input type="text" inputmode="numeric" name="seriesAlvo" value="${esc(item.seriesAlvo)}">
        </label>
        <label class="rotulo">Reps mín.
          <input type="text" inputmode="numeric" name="repsAlvoMin" value="${esc(item.repsAlvoMin)}">
        </label>
        <label class="rotulo">Reps máx.
          <input type="text" inputmode="numeric" name="repsAlvoMax" value="${esc(item.repsAlvoMax)}">
        </label>
      </div>
      <label class="rotulo">Descanso deste exercício (segundos)
        <input type="text" inputmode="numeric" name="descansoSegundos" value="${esc(descansoDoExercicio(item, ex))}">
      </label>` : '<p class="texto-corpo">Exercício adicionado fora do plano do dia.</p>',
    acoes: [
      { id: 'progresso', rotulo: 'Ver progresso', tipo: 'secundario' },
      { id: 'tirar', rotulo: 'Tirar do treino', tipo: 'perigo' },
      { id: 'salvar', rotulo: 'Salvar', tipo: 'primario' }
    ]
  });
  if (r.acao === 'progresso') return irPara('#/exercicios/' + encodeURIComponent(exId));
  if (r.acao === 'tirar') {
    const ok = await confirmar('Tirar este exercício do treino de hoje? As séries já registradas continuam salvas.',
      { okRotulo: 'Tirar', perigo: true });
    if (!ok) return;
    await sessaoSrv.tirarDoPlano(contextoAtual.sessao, exId);
    return redesenhar();
  }
  if (r.acao === 'salvar' && item) {
    item.seriesAlvo = Math.max(1, paraNumero(r.campos.seriesAlvo) || item.seriesAlvo);
    item.repsAlvoMin = Math.max(1, paraNumero(r.campos.repsAlvoMin) || item.repsAlvoMin);
    item.repsAlvoMax = Math.max(item.repsAlvoMin, paraNumero(r.campos.repsAlvoMax) || item.repsAlvoMax);
    item.descansoSegundos = Math.max(0, paraNumero(r.campos.descansoSegundos) || 0);
    await sessaoSrv.salvarSessao(contextoAtual.sessao);
    return redesenhar();
  }
}

async function salvarCardioDaTela() {
  const cartao = document.getElementById('cartao-cardio');
  if (!cartao) return;
  const ler = (nome) => {
    const el = cartao.querySelector(`[name="${nome}"]`);
    return el ? el.value : '';
  };
  const duracaoMin = paraNumero(ler('duracaoMin'));
  if (!duracaoMin || duracaoMin <= 0) return aviso('Informe a duração do cardio.', 'erro');
  await sessaoSrv.salvarCardio(contextoAtual.sessao, {
    id: contextoAtual.cardio ? contextoAtual.cardio.id : null,
    modalidade: ler('modalidade'),
    duracaoMin,
    nivel: paraNumero(ler('nivel')),
    distanciaKm: paraNumero(ler('distanciaKm')),
    dataEm: contextoAtual.cardio ? contextoAtual.cardio.dataEm : Date.now()
  });
  aviso('Cardio registrado.', 'ok');
  await redesenhar();
}

async function finalizar() {
  const volume = volumeTotal(contextoAtual.series);
  if (contextoAtual.series.length === 0) {
    const ok = await confirmar('Nenhuma série registrada. Finalizar mesmo assim?', { okRotulo: 'Finalizar' });
    if (!ok) return;
  }
  const ok = await confirmar(
    `Finalizar o treino com ${contextoAtual.series.length} séries e ${milhar(volume)} kg de volume?`,
    { titulo: 'Finalizar treino', okRotulo: 'Finalizar' }
  );
  if (!ok) return;
  const s = contextoAtual.sessao;
  await sessaoSrv.finalizarSessao(s);
  timer.parar();
  await timer.manterTelaAcesa(false);
  aviso('Treino concluído. Bom trabalho.', 'ok');
  irPara('#/historico/' + encodeURIComponent(s.id));
}

// --- montagem --------------------------------------------------------------

export async function montar(raiz) {
  const abertas = await bd.porIndice('sessoes', 'status', 'aberta');
  abertas.sort((a, b) => b.inicioEm - a.inicioEm);
  const sessao = abertas[0];
  if (!sessao) {
    aviso('Nenhum treino em andamento.', 'info');
    return irPara('#/treinar', { substituir: true });
  }
  app.sessaoAberta = sessao;
  raizAtual = raiz;
  ativas.clear();
  rascunhos.clear();
  contextoAtual = await sessaoSrv.contexto(sessao);
  desenhar(contextoAtual);

  if (app.prefs.telaAcesa) timer.manterTelaAcesa(true);

  raiz.addEventListener('click', async (ev) => {
    const alvo = ev.target.closest('[data-acao]');
    if (!alvo) return;
    const acao = alvo.dataset.acao;
    const cartao = alvo.closest('[data-ex]');
    const exId = cartao ? cartao.dataset.ex : null;
    const i = alvo.dataset.i !== undefined ? Number(alvo.dataset.i) : null;

    switch (acao) {
      case 'confirmar-serie': return confirmarSerie(exId, i);
      case 'delta-carga': return ajustarCampo(exId, i, 'carga', Number(alvo.dataset.v));
      case 'delta-reps': return ajustarCampo(exId, i, 'reps', Number(alvo.dataset.v));
      case 'repetir': {
        const feitas = contextoAtual.porExercicio.get(exId) || [];
        const anterior = feitas[i - 1] || feitas[feitas.length - 1]
          || ((contextoAtual.ultimas.get(exId) || { series: [] }).series.slice(-1)[0]);
        if (!anterior) return aviso('Não há série anterior para repetir.', 'info');
        const v = valoresDaLinha(exId, i);
        if (v.campoCarga) v.campoCarga.value = kg(anterior.cargaKg);
        if (v.campoReps) v.campoReps.value = String(anterior.reps);
        timer.tocarClique();
        return;
      }
      case 'flag-aq': {
        const f = rascunho(exId, i);
        f.aquecimento = !f.aquecimento;
        return redesenhar();
      }
      case 'flag-falha': {
        const f = rascunho(exId, i);
        f.falha = !f.falha;
        return redesenhar();
      }
      case 'editar-serie': {
        ativas.set(exId, i);
        return redesenhar();
      }
      case 'apagar-serie': {
        const feitas = contextoAtual.porExercicio.get(exId) || [];
        const serie = feitas[i];
        if (!serie) return;
        const ok = await confirmar(`Apagar a série ${i + 1} (${kg(serie.cargaKg)} kg × ${serie.reps})?`,
          { okRotulo: 'Apagar', perigo: true });
        if (!ok) return;
        await sessaoSrv.removerSerie(serie.id);
        ativas.set(exId, Math.max(0, i));
        return redesenhar();
      }
      case 'add-serie': {
        const feitas = contextoAtual.porExercicio.get(exId) || [];
        const item = contextoAtual.sessao.plano.find((it) => it.exercicioId === exId);
        if (item) {
          item.seriesAlvo = Math.max(Number(item.seriesAlvo) || 0, feitas.length) + 1;
          await sessaoSrv.salvarSessao(contextoAtual.sessao);
        } else {
          await sessaoSrv.adicionarAoPlano(contextoAtual.sessao, exId);
          const novo = contextoAtual.sessao.plano.find((it) => it.exercicioId === exId);
          novo.seriesAlvo = feitas.length + 1;
          await sessaoSrv.salvarSessao(contextoAtual.sessao);
        }
        ativas.set(exId, feitas.length);
        return redesenhar();
      }
      case 'descansar': {
        const item = contextoAtual.sessao.plano.find((it) => it.exercicioId === exId);
        const ex = contextoAtual.exercicios.get(exId);
        timer.iniciar(descansoDoExercicio(item, ex), { exercicioNome: ex ? ex.nome : '', exercicioId: exId });
        return;
      }
      case 'progresso': return irPara('#/exercicios/' + encodeURIComponent(exId));
      case 'menu-ex': return menuExercicio(exId);
      case 'add-exercicio': {
        const escolhido = await escolherExercicio({
          titulo: 'Adicionar ao treino',
          excluir: contextoAtual.sessao.plano.map((it) => it.exercicioId)
        });
        if (!escolhido) return;
        await sessaoSrv.adicionarAoPlano(contextoAtual.sessao, escolhido);
        return redesenhar(false);
      }
      case 'salvar-cardio': return salvarCardioDaTela();
      case 'toggle-tela': {
        const ligado = timer.telaAcesaAtiva();
        const novo = await timer.manterTelaAcesa(!ligado);
        if (!ligado && !novo) aviso('Este navegador não permite manter a tela acesa.', 'info');
        return redesenhar();
      }
      case 'finalizar': return finalizar();
      case 'descartar': {
        const ok = await confirmar('Descartar este treino? Tudo que foi registrado nele será apagado.',
          { titulo: 'Descartar treino', okRotulo: 'Descartar', perigo: true });
        if (!ok) return;
        await sessaoSrv.descartarSessao(contextoAtual.sessao);
        timer.parar();
        await timer.manterTelaAcesa(false);
        return irPara('#/treinar');
      }
    }
  });

  // Enter confirma a série; tocar em uma linha torna ela a ativa.
  raiz.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    const campo = ev.target.closest('input[data-i]');
    if (!campo) return;
    ev.preventDefault();
    const cartao = campo.closest('[data-ex]');
    confirmarSerie(cartao.dataset.ex, Number(campo.dataset.i));
  });

  // Ao tocar em outra linha, a barra de ajustes rápidos se move para ela sem
  // redesenhar a tela — assim o teclado do iOS não fecha no meio do registro.
  raiz.addEventListener('focusin', (ev) => {
    const campo = ev.target.closest('input[data-i]');
    if (!campo) return;
    const cartao = campo.closest('[data-ex]');
    if (!cartao) return;
    const i = Number(campo.dataset.i);
    if (ativas.get(cartao.dataset.ex) === i) return;
    ativas.set(cartao.dataset.ex, i);
    moverAjustesRapidos(cartao, i);
  });

  raiz.addEventListener('change', async (ev) => {
    if (ev.target.name === 'anotacoes') {
      contextoAtual.sessao.anotacoes = ev.target.value;
      await sessaoSrv.salvarSessao(contextoAtual.sessao);
    }
  });
}
