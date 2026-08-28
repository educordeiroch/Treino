// seed.js — biblioteca inicial de exercícios e a divisão PPL + Upper/Lower.

import * as bd from './db.js';

/** [id, nome, grupoMuscular, equipamento, descansoPadraoSegundos, observacoes] */
const EXERCICIOS = [
  // peito
  ['supino-reto-barra', 'Supino reto com barra', 'peito', 'barra', 150, 'Escápulas retraídas, pés firmes no chão.'],
  ['supino-inclinado-halter', 'Supino inclinado com halteres', 'peito', 'halter', 120, 'Banco a 30–45°.'],
  ['supino-reto-halter', 'Supino reto com halteres', 'peito', 'halter', 120, ''],
  ['crucifixo-maquina', 'Crucifixo na máquina (peck deck)', 'peito', 'máquina', 90, 'Cotovelos levemente flexionados.'],
  ['crossover-cabo', 'Crossover no cabo', 'peito', 'cabo', 75, ''],
  ['flexao-braco', 'Flexão de braço', 'peito', 'peso corporal', 75, 'Registrar carga 0 quando for sem peso extra.'],
  // costas
  ['barra-fixa', 'Barra fixa', 'costas', 'peso corporal', 150, 'Somar a carga extra quando usar cinto.'],
  ['puxada-frente-cabo', 'Puxada frente na polia', 'costas', 'cabo', 105, ''],
  ['remada-curvada-barra', 'Remada curvada com barra', 'costas', 'barra', 150, 'Coluna neutra, tronco a ~45°.'],
  ['remada-serrote-halter', 'Remada serrote com halter', 'costas', 'halter', 105, 'Carga por lado.'],
  ['remada-baixa-cabo', 'Remada baixa no cabo', 'costas', 'cabo', 105, ''],
  ['remada-maquina', 'Remada na máquina', 'costas', 'máquina', 105, ''],
  ['pulldown-braco-reto', 'Pulldown com braço reto', 'costas', 'cabo', 75, ''],
  // ombro
  ['desenvolvimento-halter', 'Desenvolvimento com halteres', 'ombro', 'halter', 120, ''],
  ['desenvolvimento-maquina', 'Desenvolvimento na máquina', 'ombro', 'máquina', 105, ''],
  ['elevacao-lateral-halter', 'Elevação lateral com halteres', 'ombro', 'halter', 75, 'Subir até a linha dos ombros.'],
  ['elevacao-lateral-cabo', 'Elevação lateral no cabo', 'ombro', 'cabo', 75, 'Carga por lado.'],
  ['elevacao-frontal-halter', 'Elevação frontal com halteres', 'ombro', 'halter', 75, ''],
  ['crucifixo-inverso-maquina', 'Crucifixo inverso na máquina', 'ombro', 'máquina', 75, 'Foco no deltoide posterior.'],
  ['encolhimento-halter', 'Encolhimento com halteres', 'ombro', 'halter', 90, 'Trapézio.'],
  // bíceps
  ['rosca-direta-barra', 'Rosca direta com barra', 'bíceps', 'barra', 90, ''],
  ['rosca-alternada-halter', 'Rosca alternada com halteres', 'bíceps', 'halter', 75, 'Carga por lado.'],
  ['rosca-martelo-halter', 'Rosca martelo', 'bíceps', 'halter', 75, 'Carga por lado.'],
  ['rosca-scott-maquina', 'Rosca scott na máquina', 'bíceps', 'máquina', 75, ''],
  ['rosca-cabo', 'Rosca na polia baixa', 'bíceps', 'cabo', 75, ''],
  // tríceps
  ['triceps-pulley-corda', 'Tríceps pulley com corda', 'tríceps', 'cabo', 75, ''],
  ['triceps-testa-barra', 'Tríceps testa com barra W', 'tríceps', 'barra', 90, ''],
  ['triceps-frances-halter', 'Tríceps francês com halter', 'tríceps', 'halter', 90, ''],
  ['triceps-coice-cabo', 'Tríceps coice no cabo', 'tríceps', 'cabo', 60, 'Carga por lado.'],
  ['mergulho-banco', 'Mergulho no banco', 'tríceps', 'peso corporal', 90, ''],
  // quadríceps
  ['agachamento-livre', 'Agachamento livre', 'quadríceps', 'barra', 180, 'Descer até a coxa paralela ou abaixo.'],
  ['leg-press-45', 'Leg press 45 graus', 'quadríceps', 'máquina', 150, ''],
  ['agachamento-hack', 'Agachamento hack', 'quadríceps', 'máquina', 150, ''],
  ['cadeira-extensora', 'Cadeira extensora', 'quadríceps', 'máquina', 90, ''],
  ['afundo-halter', 'Afundo com halteres', 'quadríceps', 'halter', 120, 'Carga por lado.'],
  ['agachamento-bulgaro', 'Agachamento búlgaro', 'quadríceps', 'halter', 120, 'Carga por lado.'],
  // posterior
  ['levantamento-terra', 'Levantamento terra', 'posterior', 'barra', 210, 'Barra rente às canelas, coluna neutra.'],
  ['stiff-barra', 'Stiff com barra', 'posterior', 'barra', 150, ''],
  ['mesa-flexora', 'Mesa flexora', 'posterior', 'máquina', 90, ''],
  ['cadeira-flexora', 'Cadeira flexora', 'posterior', 'máquina', 90, ''],
  // glúteo
  ['elevacao-pelvica-barra', 'Elevação pélvica com barra', 'glúteo', 'barra', 120, ''],
  ['cadeira-abdutora', 'Cadeira abdutora', 'glúteo', 'máquina', 75, ''],
  ['coice-cabo', 'Coice no cabo', 'glúteo', 'cabo', 75, 'Carga por lado.'],
  // panturrilha
  ['panturrilha-em-pe', 'Panturrilha em pé na máquina', 'panturrilha', 'máquina', 60, 'Amplitude completa, pausa embaixo.'],
  ['panturrilha-sentado', 'Panturrilha sentado', 'panturrilha', 'máquina', 60, ''],
  ['panturrilha-leg-press', 'Panturrilha no leg press', 'panturrilha', 'máquina', 60, ''],
  // abdômen
  ['abdominal-cabo', 'Abdominal na polia alta', 'abdômen', 'cabo', 60, ''],
  ['elevacao-pernas-suspenso', 'Elevação de pernas suspenso', 'abdômen', 'peso corporal', 60, ''],
  ['prancha-isometrica', 'Prancha isométrica', 'abdômen', 'peso corporal', 60, 'Registre as repetições como segundos.'],
  ['abdominal-solo', 'Abdominal supra no solo', 'abdômen', 'peso corporal', 45, '']
];

const CARDIO_PADRAO = { modalidade: 'bike', duracaoMin: 15, nivel: 8 };

/** [id, nome, tipoSessao, diaSemana (1 = segunda), itens [exercicioId, series, repsMin, repsMax]] */
const MODELOS = [
  ['modelo-push-a', 'Push A — peito, ombro, tríceps', 'Push', 1, [
    ['supino-reto-barra', 4, 6, 10],
    ['supino-inclinado-halter', 3, 8, 12],
    ['crucifixo-maquina', 3, 10, 15],
    ['desenvolvimento-halter', 3, 8, 12],
    ['elevacao-lateral-halter', 3, 12, 15],
    ['triceps-testa-barra', 3, 8, 12],
    ['triceps-pulley-corda', 3, 10, 15]
  ]],
  ['modelo-pull-a', 'Pull A — costas, bíceps', 'Pull', 2, [
    ['barra-fixa', 4, 6, 10],
    ['remada-curvada-barra', 4, 6, 10],
    ['puxada-frente-cabo', 3, 8, 12],
    ['remada-baixa-cabo', 3, 10, 12],
    ['crucifixo-inverso-maquina', 3, 12, 15],
    ['rosca-direta-barra', 3, 8, 12],
    ['rosca-martelo-halter', 3, 10, 12]
  ]],
  ['modelo-legs', 'Legs — pernas completa', 'Legs', 3, [
    ['agachamento-livre', 4, 5, 8],
    ['leg-press-45', 4, 8, 12],
    ['mesa-flexora', 3, 10, 12],
    ['cadeira-extensora', 3, 12, 15],
    ['elevacao-pelvica-barra', 3, 8, 12],
    ['panturrilha-em-pe', 4, 12, 20],
    ['prancha-isometrica', 3, 30, 60]
  ]],
  ['modelo-upper', 'Upper — superiores', 'Upper', 4, [
    ['supino-inclinado-halter', 4, 8, 12],
    ['remada-serrote-halter', 4, 8, 12],
    ['desenvolvimento-maquina', 3, 8, 12],
    ['puxada-frente-cabo', 3, 10, 12],
    ['elevacao-lateral-cabo', 3, 12, 15],
    ['rosca-scott-maquina', 3, 10, 12],
    ['triceps-frances-halter', 3, 10, 12]
  ]],
  ['modelo-lower', 'Lower — inferiores', 'Lower', 5, [
    ['levantamento-terra', 4, 4, 6],
    ['agachamento-hack', 3, 8, 12],
    ['stiff-barra', 3, 8, 12],
    ['cadeira-flexora', 3, 12, 15],
    ['afundo-halter', 3, 10, 12],
    ['panturrilha-sentado', 4, 12, 20],
    ['abdominal-cabo', 3, 12, 15]
  ]],
  ['modelo-push-pull-b', 'Push/Pull B — complementar', 'Push/Pull', 6, [
    ['supino-reto-halter', 3, 8, 12],
    ['remada-maquina', 3, 10, 12],
    ['crossover-cabo', 3, 12, 15],
    ['elevacao-lateral-halter', 4, 12, 20],
    ['rosca-alternada-halter', 3, 10, 12],
    ['triceps-coice-cabo', 3, 12, 15],
    ['elevacao-pernas-suspenso', 3, 10, 15]
  ]]
];

export function exerciciosSemente() {
  const agora = Date.now();
  return EXERCICIOS.map(([id, nome, grupoMuscular, equipamento, descansoPadraoSegundos, observacoes]) => ({
    id, nome, grupoMuscular, equipamento, descansoPadraoSegundos, observacoes, criadoEm: agora
  }));
}

export function modelosSemente() {
  const agora = Date.now();
  return MODELOS.map(([id, nome, tipoSessao, diaSemana, itens], i) => ({
    id,
    nome,
    tipoSessao,
    diaSemana,
    ordem: i,
    itens: itens.map(([exercicioId, seriesAlvo, repsAlvoMin, repsAlvoMax]) => ({
      exercicioId, seriesAlvo, repsAlvoMin, repsAlvoMax
    })),
    cardio: { ...CARDIO_PADRAO },
    criadoEm: agora
  }));
}

/** Popula o banco apenas na primeira execução. */
export async function semearSeVazio() {
  const jaSemeado = await bd.lerMeta('semeadoEm', null);
  const qtdExercicios = await bd.contar('exercicios');
  const qtdModelos = await bd.contar('modelos');
  if (jaSemeado && (qtdExercicios > 0 || qtdModelos > 0)) return false;
  if (qtdExercicios === 0) await bd.salvarVarios('exercicios', exerciciosSemente());
  if (qtdModelos === 0) await bd.salvarVarios('modelos', modelosSemente());
  await bd.gravarMeta('semeadoEm', Date.now());
  return true;
}

/** Recria a divisão padrão por cima do que existe (usado nos Ajustes). */
export async function ressemear() {
  await bd.salvarVarios('exercicios', exerciciosSemente());
  await bd.salvarVarios('modelos', modelosSemente());
  await bd.gravarMeta('semeadoEm', Date.now());
}

export { CARDIO_PADRAO };
