// vista-ajustes.js — backup, preferências, armazenamento persistente e manutenção.

import * as bd from './db.js';
import { icone, confirmar, aviso, folha } from './ui.js';
import { esc, num, dataHora, milhar } from './util.js';
import { app, salvarPrefs } from './estado.js';
import { irPara, atualizar } from './roteador.js';
import * as backup from './backup.js';
import { ressemear } from './seed.js';
import * as timer from './timer.js';
import { VERSAO } from './versao.js';

function interruptor(chave, rotulo, descricao, ligado, desabilitado = false) {
  return `
    <label class="interruptor ${desabilitado ? 'interruptor--off' : ''}">
      <span class="interruptor__texto">
        <strong>${esc(rotulo)}</strong>
        ${descricao ? `<span class="texto-fraco">${esc(descricao)}</span>` : ''}
      </span>
      <input type="checkbox" name="${esc(chave)}" ${ligado ? 'checked' : ''} ${desabilitado ? 'disabled' : ''}>
      <span class="interruptor__trilho"><span class="interruptor__bolinha"></span></span>
    </label>`;
}

async function estimativaArmazenamento() {
  if (!navigator.storage || !navigator.storage.estimate) return null;
  try {
    const e = await navigator.storage.estimate();
    return { uso: e.usage || 0, cota: e.quota || 0 };
  } catch (_) { return null; }
}

export async function montar(raiz) {
  const status = await backup.statusBackup();
  const contagens = await bd.estatisticasDoBanco();
  const estimativa = await estimativaArmazenamento();
  const persistente = app.armazenamentoPersistente;
  const p = app.prefs;

  raiz.innerHTML = `
    <header class="cabecalho">
      <h1 class="cabecalho__titulo">Ajustes</h1>
      <p class="cabecalho__sup">Versão ${esc(VERSAO)} · uso pessoal, sem conta e sem servidor</p>
    </header>

    <section class="cartao">
      <div class="cartao__topo"><h3>${icone('baixar', 18)} Backup</h3></div>
      <p class="texto-fraco">
        ${status.nunca ? 'Você ainda não exportou seus dados.' : `Última exportação: ${dataHora(status.ultima)}${status.dias !== null ? ` (há ${status.dias} dias)` : ''}.`}
        O lembrete aparece na tela inicial a cada ${backup.DIAS_LEMBRETE} dias.
      </p>
      <div class="grade-2">
        <button class="botao botao--primario" data-acao="exportar-json">${icone('baixar', 18)} Exportar JSON</button>
        <button class="botao botao--secundario" data-acao="importar">${icone('subir', 18)} Importar JSON</button>
        <button class="botao botao--secundario" data-acao="exportar-csv-series">CSV de séries</button>
        <button class="botao botao--secundario" data-acao="exportar-csv-cardio">CSV de cardio</button>
      </div>
      <input type="file" id="arquivo-import" accept="application/json,.json" hidden>
      <p class="texto-fraco nota">No iPhone o arquivo vai para a folha de compartilhamento ou para o app Arquivos.</p>
    </section>

    <section class="cartao">
      <div class="cartao__topo"><h3>Durante o treino</h3></div>
      ${interruptor('descansoAutomatico', 'Descanso automático', 'Inicia o cronômetro ao confirmar cada série.', p.descansoAutomatico)}
      ${interruptor('som', 'Som no fim do descanso', 'Bipe curto gerado pelo próprio app.', p.som)}
      ${interruptor('vibracao', 'Vibração', navigator.vibrate ? 'Alerta por vibração quando o descanso acaba.' : 'Não disponível neste navegador (iOS não expõe vibração).', p.vibracao, !navigator.vibrate)}
      ${interruptor('telaAcesa', 'Manter tela acesa', timer.wakeLockSuportado() ? 'Usa a Screen Wake Lock durante o treino.' : 'Não disponível neste navegador.', p.telaAcesa, !timer.wakeLockSuportado())}
      ${interruptor('mostrarRPE', 'Campo de RPE', 'Mostra um campo de esforço percebido na linha ativa.', p.mostrarRPE)}
      <label class="rotulo">Incremento rápido de carga (kg)
        <input type="text" inputmode="decimal" name="incrementoKg" value="${esc(num(p.incrementoKg, 1))}">
      </label>
    </section>

    <section class="cartao">
      <div class="cartao__topo"><h3>Armazenamento</h3></div>
      <p class="texto-corpo">
        ${persistente === true
          ? `${icone('check', 16)} Armazenamento persistente concedido — o iOS não vai apagar seus dados por falta de uso.`
          : persistente === false
            ? `${icone('alerta', 16)} Armazenamento persistente <strong>não concedido</strong>. Instale o app na tela de início e exporte backups com frequência.`
            : 'Este navegador não informa o estado do armazenamento persistente.'}
      </p>
      ${estimativa ? `<p class="texto-fraco">Uso estimado: ${milhar(estimativa.uso / 1024, 0)} KB de ${milhar(estimativa.cota / 1048576, 0)} MB disponíveis.</p>` : ''}
      <button class="botao botao--secundario" data-acao="pedir-persistencia">Solicitar armazenamento persistente</button>
    </section>

    <section class="cartao">
      <div class="cartao__topo"><h3>Dados</h3></div>
      <div class="metricas metricas--compactas">
        <div class="metrica"><span class="metrica__valor">${contagens.exercicios}</span><span class="metrica__rotulo">exercícios</span></div>
        <div class="metrica"><span class="metrica__valor">${contagens.modelos}</span><span class="metrica__rotulo">modelos</span></div>
        <div class="metrica"><span class="metrica__valor">${contagens.sessoes}</span><span class="metrica__rotulo">sessões</span></div>
        <div class="metrica"><span class="metrica__valor">${contagens.series}</span><span class="metrica__rotulo">séries</span></div>
      </div>
      <button class="botao botao--secundario botao--largo" data-acao="modelos">${icone('calendario', 18)} Gerenciar modelos de treino</button>
      <button class="botao botao--texto" data-acao="ressemear">Restaurar a divisão PPL + Upper/Lower padrão</button>
      <button class="botao botao--texto botao--perigo-texto" data-acao="apagar-tudo">Apagar todos os dados</button>
    </section>

    <section class="cartao">
      <div class="cartao__topo"><h3>Aplicativo</h3></div>
      <p class="texto-fraco">Funciona offline. Para instalar no iPhone: Safari → Compartilhar → Adicionar à Tela de Início.</p>
      <button class="botao botao--secundario" data-acao="atualizar-app">${icone('repetir', 18)} Procurar atualização</button>
    </section>`;

  raiz.addEventListener('change', async (ev) => {
    const campo = ev.target;
    if (campo.type === 'checkbox') {
      await salvarPrefs({ [campo.name]: campo.checked });
      if (campo.name === 'telaAcesa' && !campo.checked) await timer.manterTelaAcesa(false);
      aviso('Preferência salva.', 'ok', 1200);
      return;
    }
    if (campo.name === 'incrementoKg') {
      const v = Number(String(campo.value).replace(',', '.'));
      if (!Number.isFinite(v) || v <= 0) return aviso('Valor inválido.', 'erro');
      await salvarPrefs({ incrementoKg: v });
      aviso('Preferência salva.', 'ok', 1200);
      return;
    }
    if (campo.id === 'arquivo-import') {
      const arquivo = campo.files && campo.files[0];
      if (!arquivo) return;
      const texto = await arquivo.text();
      const r = await folha({
        titulo: 'Importar backup',
        corpo: `
          <p class="texto-corpo">Arquivo: <strong>${esc(arquivo.name)}</strong> (${milhar(arquivo.size / 1024, 0)} KB)</p>
          <label class="escolha-radio"><input type="radio" name="modo" value="mesclar" checked>
            <span><strong>Mesclar</strong><br><span class="texto-fraco">Mantém o que já existe e sobrescreve registros com o mesmo id.</span></span></label>
          <label class="escolha-radio"><input type="radio" name="modo" value="substituir">
            <span><strong>Substituir tudo</strong><br><span class="texto-fraco">Apaga os dados atuais antes de importar.</span></span></label>`,
        acoes: [
          { id: 'cancelar', rotulo: 'Cancelar', tipo: 'secundario' },
          { id: 'importar', rotulo: 'Importar', tipo: 'primario' }
        ]
      });
      campo.value = '';
      if (r.acao !== 'importar') return;
      const resultado = await backup.importarJSON(texto, r.campos.modo);
      if (!resultado.ok) return aviso('Falha: ' + resultado.erro, 'erro', 5000);
      const total = Object.values(resultado.importados).reduce((n, v) => n + v, 0);
      aviso(`${total} registros importados.`, 'ok', 3500);
      return atualizar();
    }
  });

  raiz.addEventListener('click', async (ev) => {
    const alvo = ev.target.closest('[data-acao]');
    if (!alvo) return;
    const acao = alvo.dataset.acao;

    if (acao === 'exportar-json' || acao === 'exportar-csv-series' || acao === 'exportar-csv-cardio') {
      alvo.disabled = true;
      try {
        const r = acao === 'exportar-json' ? await backup.exportarJSON()
          : acao === 'exportar-csv-series' ? await backup.exportarCSVSeries()
            : await backup.exportarCSVCardio();
        if (r.resultado === 'cancelado') aviso('Exportação cancelada.', 'info');
        else aviso(`${r.registros} registros exportados.`, 'ok');
      } catch (e) {
        aviso('Erro ao exportar: ' + e.message, 'erro', 4000);
      } finally {
        alvo.disabled = false;
      }
      return atualizar();
    }

    if (acao === 'importar') return raiz.querySelector('#arquivo-import').click();

    if (acao === 'pedir-persistencia') {
      if (!navigator.storage || !navigator.storage.persist) return aviso('Não suportado neste navegador.', 'info');
      const concedido = await navigator.storage.persist();
      app.armazenamentoPersistente = concedido;
      aviso(concedido ? 'Armazenamento persistente concedido.' : 'O navegador não concedeu agora. Instale o app na tela de início e tente de novo.',
        concedido ? 'ok' : 'info', 4000);
      return atualizar();
    }

    if (acao === 'modelos') return irPara('#/modelos');

    if (acao === 'ressemear') {
      const ok = await confirmar('Restaurar a divisão padrão? Exercícios e modelos com os mesmos ids voltam ao original; o histórico não é tocado.',
        { titulo: 'Restaurar padrão', okRotulo: 'Restaurar' });
      if (!ok) return;
      await ressemear();
      aviso('Divisão padrão restaurada.', 'ok');
      return atualizar();
    }

    if (acao === 'apagar-tudo') {
      const ok = await confirmar('Isso apaga exercícios, modelos, sessões, séries e cardio deste dispositivo. Exporte um backup antes. Continuar?',
        { titulo: 'Apagar tudo', okRotulo: 'Apagar tudo', perigo: true });
      if (!ok) return;
      const confirma = await confirmar('Tem certeza absoluta? Não há como desfazer.',
        { titulo: 'Última confirmação', okRotulo: 'Apagar', perigo: true });
      if (!confirma) return;
      await bd.apagarTudo({ manterPreferencias: true });
      await bd.gravarMeta('semeadoEm', null);
      aviso('Tudo apagado.', 'ok');
      location.reload();
      return;
    }

    if (acao === 'atualizar-app') {
      if (!('serviceWorker' in navigator)) return aviso('Service worker não suportado.', 'info');
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return aviso('App ainda não instalado como PWA.', 'info');
      await reg.update();
      aviso('Verificação concluída. Se houver versão nova, ela entra no próximo abrir.', 'ok', 4000);
    }
  });
}
