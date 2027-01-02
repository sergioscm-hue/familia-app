'use strict';
/** Agenda da tela inicial: linha do tempo horizontal, por mês, com os eventos em ordem de data. */
var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
var CARTAO = 112, PASSO = CARTAO / 2 + 6, MES_MINIMO = 184;
var ULTIMO_MES = 2027 * 12 + 11; // dezembro de 2027; depois disso, sempre 12 meses a partir de hoje

async function carregarAgenda(area) {
  var r = await api({ acao: 'listar', card: 'agenda' });
  if (!sessao || !area.isConnected) return;
  var admin = sessao.papel === 'admin';
  area.replaceChildren.apply(area, [
    r ? linhaDoTempo(area, r.dados.eventos) : el('p', {}, 'Não foi possível carregar a agenda.'),
    admin && el('div', { class: 'linha acoes-agenda' }, [
      // o histórico saiu da tela a pedido; telaEventosExcluidos continua pronta para ser chamada de outro lugar
      botao('+ Cadastrar evento', function () { editarEvento({}); }, 'principal'), atualizar(area)]),
    !admin && el('div', { class: 'linha acoes-agenda' }, [atualizar(area)])].filter(Boolean));
  var rolo = area.querySelector('.rolo'), hoje = area.querySelector('.hoje');
  if (rolo && hoje) rolo.scrollLeft = Math.max(0, parseFloat(hoje.style.left) - 40); // abre em "Hoje"
}

/** Busca de novo só os eventos; o resto da tela inicial fica como está. */
function atualizar(area) {
  var b = botao('Atualizar agenda', async function () {
    b.disabled = true;
    await carregarAgenda(area);
    b.disabled = false;
  });
  return b;
}

/** Classe que define a cor do evento. */
function cor(e) { return ' ' + ({ 'EVENTO MÉDICO': 'medico', 'EVENTO SOCIAL': 'social', 'EVENTO CULTURAL': 'cultural' }[e.tipo] || 'escolar'); }

/** Cria um elemento posicionado. A política de segurança do app só aceita estilo aplicado por código. */
function posto(tag, classe, estilo, filhos) {
  var e = el(tag, { class: classe }, filhos);
  Object.keys(estilo).forEach(function (k) { e.style[k] = estilo[k] + 'px'; });
  return e;
}

function linhaDoTempo(area, eventos) {
  var hoje = hojeISO(), lista = eventos.filter(function (e) { return e.data; }).sort(function (a, b) { return a.data.localeCompare(b.data) || (a.hora || '').localeCompare(b.hora || ''); });
  function mesDe(iso) { return Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1; }
  var atual = mesDe(hoje);
  var ini = lista.length ? Math.min(atual, mesDe(lista[0].data)) : atual;
  var fim = Math.max(ULTIMO_MES, atual + 11, lista.length ? mesDe(lista[lista.length - 1].data) : atual);
  var trilho = el('div', { class: 'trilho' }), x = 0;

  for (var m = ini; m <= fim; m++) {
    var doMes = lista.filter(function (e) { return mesDe(e.data) === m; });
    var largura = Math.max(MES_MINIMO, doMes.length ? CARTAO + 12 + (doMes.length - 1) * PASSO : 0);
    var centros = doMes.map(function (e, i) { return x + 6 + CARTAO / 2 + i * PASSO; });
    trilho.append(posto('div', 'mes' + ((m - ini) % 2 ? ' alt' : ''), { left: x, width: largura },
      el('div', { class: 'nome-mes' }, MESES[m % 12] + ' ' + Math.floor(m / 12))));
    if (m === atual) {
      // "Hoje" fica entre o último evento passado e o primeiro que ainda vem
      var antes = x, depois = x + largura;
      doMes.forEach(function (e, i) { if (e.data < hoje) antes = centros[i]; else depois = Math.min(depois, centros[i]); });
      if (!doMes.length) antes = depois = x + largura * Number(hoje.slice(8)) / 31;
      var meio = (antes + depois) / 2; // junto da borda, a etiqueta abre para a direita para não ser cortada
      trilho.append(posto('div', meio < 36 ? 'hoje borda' : 'hoje', { left: meio }, el('span', {}, 'Hoje')));
    }
    doMes.forEach(function (e, i) {
      var lado = i % 2 ? ' baixo' : ' cima', passado = (e.data < hoje ? ' passado' : '') + cor(e);
      trilho.append(
        posto('div', 'fio' + lado + passado, { left: centros[i] - 1 }),
        posto('div', 'ponto' + passado, { left: centros[i] }),
        posto('div', 'quando' + lado, { left: centros[i] }, e.data.slice(8) + '/' + e.data.slice(5, 7)),
        cartaoEvento(e, lado + passado, centros[i]));
    });
    x += largura;
  }
  trilho.prepend(posto('div', 'eixo', { width: x }));
  trilho.style.width = x + 'px';
  var rolo = el('div', { class: 'rolo', tabindex: '0', role: 'region', 'aria-label': 'Linha do tempo, role para os lados' }, trilho);
  function andar(s) { rolo.scrollBy({ left: s * 240, behavior: 'smooth' }); }
  var voltar = botao('‹', function () { andar(-1); }, 'seta esq'), avancar = botao('›', function () { andar(1); }, 'seta dir');
  voltar.setAttribute('aria-label', 'Datas anteriores'); avancar.setAttribute('aria-label', 'Datas seguintes');
  return el('div', { class: 'tempo' }, [rolo, voltar, avancar]);
}

/** Data do evento, com o horário quando houver: 01/01/2027 - 14:00 */
function dataHora(e) { return dataBR(e.data) + (e.hora ? ' - ' + e.hora : ''); }

/** O cartão inteiro é o botão que abre os detalhes; mostra só o nome, e a cor indica o tipo. */
function cartaoEvento(e, classes, centro) {
  var c = posto('button', 'evento' + classes, { left: centro - CARTAO / 2, width: CARTAO }, e.nome);
  c.type = 'button';
  c.setAttribute('aria-label', e.tipo + ', ' + e.nome + ', ' + dataHora(e) + '. Ver detalhes');
  c.addEventListener('click', function () { abrirEvento(e); });
  return c;
}

/** Abre o Google Agenda com o evento preenchido; a pessoa confere e salva. Com horário, dura 1 hora. */
function linkGoogleAgenda(e) {
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  var d = e.data.split('-').map(Number), h = (e.hora || '').split(':').map(Number);
  // contas em UTC só para somar 1 hora ou 1 dia; o horário continua sendo o do Brasil (ctz)
  var ini = new Date(Date.UTC(d[0], d[1] - 1, d[2], h[0] || 0, h[1] || 0));
  var fim = new Date(ini.getTime() + (e.hora ? 3600000 : 86400000));
  var fmt = function (x) {
    return x.getUTCFullYear() + p(x.getUTCMonth() + 1) + p(x.getUTCDate()) + (e.hora ? 'T' + p(x.getUTCHours()) + p(x.getUTCMinutes()) + '00' : '');
  };
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: e.nome + ' (' + e.tipo + ')',
    dates: fmt(ini) + '/' + fmt(fim), ctz: 'America/Sao_Paulo', location: e.local || '', details: (e.descricao || '').replace(/\*\*/g, '') }).toString();
}

/** Tipo do documento anexo e o olho para abri-lo, separados do link do Google Agenda por um risco. */
function anexoDoEvento(e) {
  var tem = /^https:\/\/(drive|docs)\.google\.com\//.test(e.link_anexo || '');
  if (!e.anexo && !tem) return [];
  var ver = tem && el('a', { class: 'botao principal', href: e.link_anexo, target: '_blank', rel: 'noopener noreferrer' });
  if (ver) iconizar(ver, 'Visualizar anexo');
  return [e.anexo && el('p', { class: 'texto forte' }, e.anexo), ver, risco()];
}

/** Janela sobre a tela com a descrição do evento. */
function abrirEvento(e) {
  var admin = sessao.papel === 'admin';
  var j = el('dialog', { class: 'janela' + cor(e), 'aria-label': e.nome });
  function fechar() { j.close(); j.remove(); }
  j.append.apply(j, [el('small', {}, e.tipo), el('small', { class: 'hora-evento' }, dataHora(e)),
    e.local && el('small', { class: 'hora-evento' }, e.local), el('h2', {}, e.nome),
    e.descricao ? formatado(e.descricao) : el('p', {}, 'Sem descrição.'),
    ...anexoDoEvento(e),
    el('a', { class: 'google-agenda', href: linkGoogleAgenda(e), target: '_blank', rel: 'noopener noreferrer' }, 'Inserir no Google Agenda'),
    admin && risco(),
    el('div', { class: 'rodape' }, [].concat(admin ? [
      botao('Editar', function () { fechar(); editarEvento(e); }),
      botao('Excluir', async function () {
        if (!await confirmar('Confirmar exclusão do evento?', 'Excluir evento')) return;
        fechar();
        if (await api({ acao: 'excluir', card: 'agenda', tipo: 'eventos', id: e.id })) telaInicio();
      })] : [], botao('Fechar', fechar)))].filter(Boolean));
  j.addEventListener('cancel', function () { j.remove(); });
  tela.append(j); // sai junto com a tela se a sessão terminar
  j.setAttribute('tabindex', '-1');
  j.showModal(); j.focus(); // sem isso o link já abre com o contorno de foco
}

/** Pergunta em janela do próprio app: a do navegador sempre mostra o endereço do site antes do texto. */
function confirmar(pergunta, rotulo) {
  return new Promise(function (resolver) {
    var j = el('dialog', { class: 'janela', 'aria-label': pergunta });
    function fim(sim) { j.close(); j.remove(); resolver(sim); }
    j.append(el('p', { class: 'texto forte' }, pergunta), risco(),
      el('div', { class: 'rodape' }, [botao(rotulo, function () { fim(true); }), botao('Cancelar', function () { fim(false); })]));
    j.addEventListener('cancel', function (ev) { ev.preventDefault(); fim(false); });
    tela.append(j);
    j.setAttribute('tabindex', '-1');
    j.showModal(); j.focus();
  });
}

function editarEvento(e) {
  formulario('agenda', e.id ? 'Editar evento' : 'Novo evento', sessao.agenda.campos, e,
    function (v) { return { acao: 'salvar', card: 'agenda', tipo: 'eventos', id: e.id, dados: v }; }, telaInicio);
}

async function telaEventosExcluidos() {
  var r = await api({ acao: 'lixeira', card: 'agenda' });
  if (!r) return;
  var itens = r.dados.eventos;
  mostrar([el('div', { class: 'linha' }, [botao('←', telaInicio), el('h1', { class: 'cresce' }, 'Histórico da agenda')])].concat(
    itens.length ? itens.map(function (e) {
      return el('article', { class: 'item' }, [el('h2', {}, e.nome), el('small', {}, e.tipo + ' · ' + dataHora(e)), e.local && el('small', {}, e.local), risco(),
        botao('Restaurar', async function () {
          if (await api({ acao: 'restaurar', card: 'agenda', tipo: 'eventos', id: e.id })) telaEventosExcluidos();
        })]);
    }) : [el('p', {}, 'Nenhum evento excluído.')]));
}
