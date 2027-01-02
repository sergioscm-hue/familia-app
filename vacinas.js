/** Timeline de vacinas: cada dose do Calendário Nacional (calendario.js) é um cartão, pendente até ser
 *  registrada. Os registros são os mesmos da aba Vacinas; a data de nascimento vem da ficha de emergência. */
var MESES_MARCO = { 'Ao nascer': 0, '6 a 8 meses': 6 };
var SITUACOES_VACINA = ['APLICADA', 'PENDENTE'], TIPOS_VACINA = ['Obrigatória', 'Opcional'];
var DOSES_VACINA = ['Dose única', '1ª dose', '2ª dose', '3ª dose', 'Reforço'];
var vacinaVista = null; // depois de salvar, a tela volta no cartão mexido
var filtroVacinas = ''; // '', 'Aplicada' ou 'Pendente'; vale enquanto o app estiver aberto

/** As doses do calendário, com o título separado da dose. */
function dosesDoCalendario() {
  var doses = [];
  CALENDARIO.marcos.forEach(function (m, i) {
    m[1].forEach(function (v) {
      var titulo = v[0].map(function (s) { return typeof s === 'string' ? s : s[0]; }).join('').trim();
      var achado = titulo.match(/\s*\(([^()]*dose[^()]*)\)$/), dose = achado ? achado[1] : '';
      dose = /reforço/.test(dose) ? 'Reforço' : /^[123]ª/.test(dose) ? dose.slice(0, 2) + ' dose' : 'Dose única';
      doses.push({ marco: i, nome: achado ? titulo.slice(0, achado.index) : titulo, dose: dose, reg: null });
    });
  });
  return doses;
}
function mesesDoMarco(i) {
  var nome = CALENDARIO.marcos[i][0];
  if (nome in MESES_MARCO) return MESES_MARCO[nome];
  return parseInt(nome, 10) * (/ano/.test(nome) ? 12 : 1);
}
function mesmaVacina(a, b) {
  function limpo(t) { return semAcento(String(t || '')).replace(/^vacina\s+/, '').replace(/\s+trivalente$/, '').trim(); } // "Influenza" é a do calendário
  return limpo(a) === limpo(b);
}
/** Liga cada registro à sua dose; o que não está no calendário vira cartão extra, na idade em que foi aplicado. */
function distribuirVacinas(registros, nascimento) {
  var doses = dosesDoCalendario();
  registros.forEach(function (r) {
    var mesmas = doses.filter(function (d) { return mesmaVacina(d.nome, r.vacina); });
    var alvo = mesmas.filter(function (d) { return !d.reg && d.dose === r.dose; })[0] ||
      (mesmas.length === 1 && !mesmas[0].reg && !r.dose ? mesmas[0] : null);
    if (!alvo) {
      var marco = mesmas.length ? mesmas[0].marco : 0;
      if (nascimento && r.data) {
        CALENDARIO.marcos.forEach(function (m, i) { if (previstaPara(nascimento, mesesDoMarco(i)) <= r.data) marco = i; });
      }
      alvo = { marco: marco, nome: r.vacina, dose: r.dose, reg: null };
      doses.push(alvo);
    }
    alvo.reg = r;
  });
  return doses;
}
function previstaPara(nascimento, meses) {
  var n = nascimento.split('-').map(Number), d = new Date(n[0], n[1] - 1 + meses, n[2]);
  return d.getFullYear() + '-' + doisDigitos(d.getMonth() + 1) + '-' + doisDigitos(d.getDate());
}
/** Idade completa entre o nascimento e a data, por extenso. */
function idadeEm(nascimento, data) {
  var n = nascimento.split('-').map(Number), d = data.split('-').map(Number);
  var anos = d[0] - n[0], meses = d[1] - n[1], dias = d[2] - n[2];
  if (dias < 0) { meses--; dias = Math.max(0, dias + new Date(d[0], d[1] - 1, 0).getDate()); }
  if (meses < 0) { anos--; meses += 12; }
  function um(v, s, p) { return v > 0 ? v + ' ' + (v === 1 ? s : p) : ''; }
  var partes = [um(anos, 'ano', 'anos'), um(meses, 'mês', 'meses'), um(dias, 'dia', 'dias')].filter(Boolean);
  if (!partes.length) return 'no dia do nascimento';
  return partes.length > 1 ? partes.slice(0, -1).join(', ') + ' e ' + partes[partes.length - 1] : partes[0];
}

function aplicada(d) { return Boolean(d.reg) && d.reg.situacao !== 'PENDENTE'; }
function seloVacina(d) { return el('div', { class: 'sit ' + (aplicada(d) ? 'aplicada' : 'pendente') }, aplicada(d) ? 'APLICADA' : 'PENDENTE'); }
function linhaVacina(rotulo, valor) { return el('p', {}, rotulo + ': ' + (valor || '—')); }
function idadePrevista(d, nascimento) {
  var texto = 'Idade prevista: ' + CALENDARIO.marcos[d.marco][0].toLowerCase();
  if (nascimento) {
    var quando = previstaPara(nascimento, mesesDoMarco(d.marco));
    if (!aplicada(d)) texto += ' (' + (quando > hojeISO() ? 'a partir de ' : 'desde ') + dataBR(quando) + ')';
    else if (d.reg.data && d.reg.data >= nascimento) texto += ' (aplicada com ' + idadeEm(nascimento, d.reg.data) + ')';
  }
  return el('p', { class: 'idade-vac' }, texto);
}

function telaVacinas(def, dados) {
  var admin = sessao.papel === 'admin';
  var nascimento = ((dados.ficha || [])[0] || {}).nascimento;
  var doses = distribuirVacinas(dados.vacinas || [], nascimento);
  var nomes = [];
  // nomes fixos da lista, na grafia pedida; substituem a variação do calendário
  var fixos = ['Vacina Covid-19', 'Vacina Influenza', 'Vacina Meningocócica B', 'Vacina Pneumocócica 13-valente',
    'Vacina Pneumocócica 20-valente', 'Vacina Pneumocócica 23-valente'];
  var padrao = function (n) { return fixos.filter(function (p) { return mesmaVacina(p, n); })[0] || n; };
  doses.map(function (d) { return d.nome; }).concat(fixos).forEach(function (n) {
    n = padrao(n);
    if (n && nomes.indexOf(n) < 0) nomes.push(n);
  });
  var voltarAqui = function () { telaSaude('vacinas'); };
  // só o Code.gs novo guarda Situação, Tipo, Equivalente e Lote
  var completo = def.campos.some(function (c) { return c[0] === 'situacao'; });
  var foco = null;

  function registrar(d) {
    if (!completo) { avisar('Para registrar na timeline, atualize o Code.gs e implante uma nova versão.'); return; }
    var r = (d && d.reg) || {};
    var valores = { vacina: padrao(r.vacina || (d ? d.nome : '')), equivalente: r.equivalente, situacao: r.situacao || 'APLICADA', tipo: r.tipo,
      dose: r.dose || (d ? d.dose : ''), data: r.data, local: r.local, lote: r.lote, obs: r.obs, link: r.link };
    var campos = [['vacina', 'Nome', 'lista', 1, nomes], ['equivalente', 'Nome Alternativo', 'texto'], ['situacao', 'Situação', 'lista', 1, SITUACOES_VACINA],
      ['tipo', 'Tipo', 'lista', 1, TIPOS_VACINA], ['dose', 'Dose', 'lista', 1, DOSES_VACINA], ['data', 'Data', 'data', 1],
      ['local', 'Local', 'texto'], ['lote', 'Lote', 'texto'], ['obs', 'Detalhes', 'texto'], ['link', 'Link', 'link']];
    formulario('saude', r.id ? 'Editar vacina' : 'Registrar vacina', campos, valores, function (v) {
      v.proxima = r.proxima || ''; // campo antigo, fora deste formulário, não se perde
      vacinaVista = v.vacina + '|' + v.dose;
      return { acao: 'salvar', card: 'saude', tipo: 'vacinas', id: r.id, dados: v };
    }, voltarAqui);
    var maximos = { equivalente: 100, local: 50, lote: 100, obs: 100 };
    Object.keys(maximos).forEach(function (k) { tela.querySelector('#f-' + k).setAttribute('maxlength', maximos[k]); });
    tela.querySelector('#f-vacina').classList.add('nome-campo');
  }

  function lixeira(r, antes) {
    return admin && r.id && botao('Excluir vacina', async function () {
      if (!await confirmar('Excluir este registro? Ele vai para o histórico.', 'Excluir vacina')) return;
      if (antes) antes();
      if (await api({ acao: 'excluir', card: 'saude', tipo: 'vacinas', id: r.id })) voltarAqui();
    });
  }

  function detalhesVacina(d) {
    var r = d.reg || {};
    var j = el('dialog', { class: 'janela vac-janela', 'aria-label': r.vacina || d.nome });
    function fechar() { j.close(); j.remove(); }
    var doc = /^https:\/\/(drive|docs)\.google\.com\//.test(r.link || '')
      ? iconizar(el('a', { class: 'botao principal', href: r.link, target: '_blank', rel: 'noopener noreferrer' }), 'Visualizar documento')
      : el('p', {}, 'Link: nenhum documento anexado.');
    var excluir = lixeira(r, fechar);
    j.append.apply(j, [el('p', { class: 'nome-vac' }, r.vacina || d.nome), r.equivalente && el('p', { class: 'nome-vac' }, 'Nome Alternativo: ' + r.equivalente),
      seloVacina(d), linhaVacina('Tipo', r.tipo), linhaVacina('Dose', r.dose || d.dose), linhaVacina('Data', r.data && dataBR(r.data)),
      linhaVacina('Local', r.local), linhaVacina('Lote', r.lote), linhaVacina('Detalhes', r.obs), idadePrevista(d, nascimento), doc, risco(),
      el('div', { class: 'rodape' }, [excluir, botao('Fechar', fechar)].filter(Boolean))].filter(Boolean));
    j.addEventListener('cancel', function () { j.remove(); });
    tela.append(j);
    j.setAttribute('tabindex', '-1');
    j.showModal(); j.focus();
  }

  function cartao(d) {
    var r = d.reg || {};
    var c = el('article', { class: 'item vac' }, [
      el('p', { class: 'nome-vac' }, r.vacina || d.nome),
      r.equivalente && el('p', { class: 'nome-vac' }, 'Nome Alternativo: ' + r.equivalente),
      seloVacina(d),
      linhaVacina('Tipo', r.tipo), linhaVacina('Dose', r.dose || d.dose), linhaVacina('Data', r.data && dataBR(r.data)),
      idadePrevista(d, nascimento), risco(),
      el('div', { class: 'linha pontas' }, [admin && botao(d.reg ? 'Editar' : 'Registrar aplicação', function () { registrar(d); }), lixeira(r),
        botao('Ver detalhes', function () { detalhesVacina(d); })].filter(Boolean))
    ]);
    if (vacinaVista === (r.vacina || d.nome) + '|' + (r.dose || d.dose)) foco = c;
    return c;
  }

  var linhaDoTempo = el('div', { class: 'marcos' });
  function desenhar() {
    var blocos = [];
    for (var i = CALENDARIO.marcos.length - 1; i >= 0; i--) { // dos 9 anos, em cima, até o nascimento
      var lista = doses.filter(function (d) { return d.marco === i; });
      var feitas = lista.filter(aplicada).length;
      var visiveis = lista.filter(function (d) { return !filtroVacinas || aplicada(d) === (filtroVacinas === 'Aplicada'); });
      if (visiveis.length) blocos.push(el('details', { class: 'marco', open: '' }, [
        el('summary', {}, [CALENDARIO.marcos[i][0], el('small', {}, feitas + ' de ' + lista.length + (lista.length === 1 ? ' aplicada' : ' aplicadas'))]),
        el('div', { class: 'cartoes' }, visiveis.map(cartao))]));
    }
    linhaDoTempo.replaceChildren.apply(linhaDoTempo, blocos.length ? blocos : [el('p', {}, 'Nenhuma vacina nesta situação.')]);
  }
  var filtro = el('select', { 'aria-label': 'Filtrar por situação', onchange: function () { filtroVacinas = filtro.value; desenhar(); } },
    [el('option', { value: '' }, 'Todas as vacinas'), el('option', { value: 'Aplicada' }, 'Aplicada'), el('option', { value: 'Pendente' }, 'Pendente')]);
  filtro.value = filtroVacinas;
  desenhar();
  var total = doses.filter(aplicada).length;
  mostrar([el('div', { class: 'linha' }, [botao('←', function () { telaSaude(); }), el('h1', { class: 'cresce' }, 'Vacinas')]),
    el('div', { class: 'timeline-vac' }, [
      el('article', { class: 'item' }, [
        el('p', { class: 'texto' }, nascimento ? 'Nascimento: ' + dataBR(nascimento) : 'Preencha a data de nascimento na Ficha de emergência para ver as idades.'),
        nascimento && el('p', { class: 'texto forte' }, 'Idade hoje: ' + idadeEm(nascimento, hojeISO())),
        el('p', { class: 'texto' }, total + ' aplicadas e ' + (doses.length - total) + ' pendentes'),
        admin && el('div', { class: 'linha pontas' }, [botao('+ Registrar vacina', function () { registrar(null); }),
          botao('Histórico', function () { telaSaude('vacinas', true); })])].filter(Boolean)),
      botao('Calendário de vacinação (Criança)', telaCalendario, 'principal'),
      filtro,
      linhaDoTempo])]);
  if (foco) foco.scrollIntoView({ block: 'center' });
  vacinaVista = null;
}
