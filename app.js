'use strict';
var NOMES = { documentos: 'Documentos', saude: 'Saúde', escola: 'Escola', contatos: 'Amiguinhos', rotina: 'Presentes', anotacoes: 'Anotações' };
var MENSAGENS = {
  senha_incorreta: 'Usuário ou senha incorretos.', bloqueado: 'Muitas tentativas. Aguarde 15 minutos.',
  sessao_expirada: 'Sessão encerrada. Entre novamente.', card_bloqueado: 'O card foi bloqueado. Digite a senha novamente.',
  sem_permissao: 'Seu perfil permite apenas consultar.', nome_invalido: 'Informe um nome de até 80 caracteres.',
  texto_longo: 'O texto passa do limite de caracteres.', link_invalido: 'Use um link do Google Drive ou Google Docs.',
  sem_conexao: 'Sem resposta do servidor. Verifique a internet.',
  campo_obrigatorio: 'Preencha os campos obrigatórios.', data_invalida: 'Data inválida.', hora_invalida: 'Horário inválido.', campo_longo: 'Um campo passa de 200 caracteres.',
  opcao_invalida: 'Escolha uma opção da lista.',
  foto_invalida: 'Não foi possível usar essa foto. Tente outra.',
  numero_invalido: 'Use só números: peso em kg (0,3 a 300) e altura em cm (20 a 250).'
};
var sessao = null, cardAberto = null, salvando = false, saiuEm = 0, toque = Date.now(), contato = 0;
var tela = document.getElementById('tela'), aviso = document.getElementById('aviso');
new MutationObserver(function () { vestirListas(); }).observe(tela, { childList: true, subtree: true });

function el(tag, attrs, filhos) {
  var e = document.createElement(tag);
  Object.keys(attrs || {}).forEach(function (k) {
    if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
    else e.setAttribute(k, attrs[k]);
  });
  [].concat(filhos || []).forEach(function (f) { if (f) e.append(f); });
  return e;
}
// ----- Listas de escolha no estilo do app -----
/** O select continua guardando o valor e a obrigatoriedade; só a lista aberta deixa de ser a do sistema. */
function abrirLista(s) {
  var rotulo = (s.labels && s.labels[0] && s.labels[0].textContent.replace(/ \*$/, '')) || s.getAttribute('aria-label') || 'Escolha';
  var j = el('dialog', { class: 'janela escolhas', 'aria-label': rotulo });
  function fechar() { j.close(); j.remove(); s.focus(); }
  var atual;
  var opcoes = el('div', { class: 'opcoes' }, Array.prototype.map.call(s.options, function (o) {
    var b = el('button', { type: 'button', 'aria-pressed': String(o.selected), onclick: function () {
      fechar();
      if (s.value === o.value) return;
      s.value = o.value;
      s.dispatchEvent(new Event('input', { bubbles: true }));
      s.dispatchEvent(new Event('change', { bubbles: true }));
    } }, o.text);
    if (o.selected) atual = b;
    return b;
  }));
  j.append(el('h2', {}, rotulo), opcoes, risco(), el('div', { class: 'rodape' }, [botao('Fechar', fechar)]));
  j.addEventListener('cancel', function (ev) { ev.preventDefault(); fechar(); });
  tela.append(j);
  j.showModal();
  if (atual) { atual.focus(); atual.scrollIntoView({ block: 'nearest' }); }
}

// ----- Calendário e horário no estilo do app -----
var MESES_CHEIOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
function doisDigitos(n) { return (n < 10 ? '0' : '') + n; }

/** Janela comum aos dois seletores; devolve também como gravar o valor escolhido no campo. */
function janelaDoCampo(campo, classe) {
  var rotulo = (campo.labels && campo.labels[0] && campo.labels[0].textContent.replace(/ \*$/, '')) || campo.getAttribute('aria-label') || 'Escolha';
  var j = el('dialog', { class: 'janela ' + classe, 'aria-label': rotulo });
  function fechar() { j.close(); j.remove(); campo.focus(); }
  function gravar(valor) {
    fechar();
    if (campo.value === valor) return;
    campo.value = valor;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    campo.dispatchEvent(new Event('change', { bubbles: true }));
  }
  j.addEventListener('cancel', function (ev) { ev.preventDefault(); fechar(); });
  j.append(el('h2', {}, rotulo));
  return { j: j, fechar: fechar, gravar: gravar };
}

function abrirCalendario(campo) {
  var w = janelaDoCampo(campo, 'calendario-app');
  var hoje = new Date(), hojeTexto = hoje.getFullYear() + '-' + doisDigitos(hoje.getMonth() + 1) + '-' + doisDigitos(hoje.getDate());
  var base = (campo.value || hojeTexto).split('-').map(Number), ano = base[0], mes = base[1] - 1;
  var anos = [];
  for (var a = Math.min(1940, ano); a <= Math.max(hoje.getFullYear() + 10, ano); a++) anos.push(a);
  var selMes = el('select', { 'aria-label': 'Mês', onchange: function () { mes = Number(selMes.value); desenhar(); } },
    MESES_CHEIOS.map(function (m, i) { return el('option', { value: String(i) }, m); }));
  var selAno = el('select', { 'aria-label': 'Ano', onchange: function () { ano = Number(selAno.value); desenhar(); } },
    anos.map(function (n) { return el('option', { value: String(n) }, String(n)); }));
  var dias = el('div', { class: 'dias' });
  function andar(s) {
    var d = new Date(ano, mes + s, 1);
    if (anos.indexOf(d.getFullYear()) < 0) return;
    ano = d.getFullYear(); mes = d.getMonth(); desenhar();
  }
  function desenhar() {
    selMes.value = String(mes); selAno.value = String(ano);
    var celulas = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(function (d) { return el('span', { 'aria-hidden': 'true' }, d); });
    for (var v = new Date(ano, mes, 1).getDay(); v > 0; v--) celulas.push(el('span', {}));
    var total = new Date(ano, mes + 1, 0).getDate();
    for (var n = 1; n <= total; n++) (function (n) {
      var iso = ano + '-' + doisDigitos(mes + 1) + '-' + doisDigitos(n);
      celulas.push(el('button', { type: 'button', class: iso === hojeTexto ? 'hoje-dia' : '', 'aria-pressed': String(iso === campo.value),
        'aria-label': n + ' de ' + MESES_CHEIOS[mes] + ' de ' + ano, onclick: function () { w.gravar(iso); } }, String(n)));
    })(n);
    dias.replaceChildren.apply(dias, celulas);
  }
  var antes = el('button', { type: 'button', 'aria-label': 'Mês anterior', onclick: function () { andar(-1); } }, '‹');
  var depois = el('button', { type: 'button', 'aria-label': 'Mês seguinte', onclick: function () { andar(1); } }, '›');
  w.j.append(el('div', { class: 'mes-ano' }, [antes, selMes, selAno, depois]), dias, risco(),
    el('div', { class: 'rodape' }, [el('button', { type: 'button', onclick: function () { w.gravar(''); } }, 'Limpar'), botao('Fechar', w.fechar)]));
  desenhar();
  tela.append(w.j);
  w.j.setAttribute('tabindex', '-1');
  w.j.showModal(); w.j.focus();
}

function abrirHorario(campo) {
  var w = janelaDoCampo(campo, 'horario-app');
  var partes = (campo.value || '08:00').split(':'), hora = partes[0], minuto = partes[1];
  var mostra = el('p', { class: 'horario-escolhido', 'aria-live': 'polite' }, hora + ':' + minuto);
  function coluna(nome, valores, atual, escolher) {
    var caixa = el('div', { class: 'coluna', role: 'group', 'aria-label': nome });
    valores.forEach(function (v) {
      var b = el('button', { type: 'button', 'aria-pressed': String(v === atual), 'data-valor': v, onclick: function () {
        caixa.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        escolher(v);
        mostra.textContent = hora + ':' + minuto;
      } }, v);
      caixa.append(b);
    });
    return el('div', {}, [el('small', {}, nome), caixa]);
  }
  var horas = [], minutos = [];
  for (var h = 0; h < 24; h++) horas.push(doisDigitos(h));
  for (var m = 0; m < 60; m += 5) minutos.push(doisDigitos(m));
  // um horário já gravado fora dos múltiplos de 5 continua na lista
  if (minutos.indexOf(minuto) < 0) { minutos.push(minuto); minutos.sort(); }
  w.j.append(mostra, el('div', { class: 'colunas' }, [coluna('Hora', horas, hora, function (v) { hora = v; }),
    coluna('Minuto', minutos, minuto, function (v) { minuto = v; })]), risco(),
    el('div', { class: 'rodape' }, [botao('Salvar horário', function () { w.gravar(hora + ':' + minuto); }),
      el('button', { type: 'button', onclick: function () { w.gravar(''); } }, 'Limpar'), botao('Fechar', w.fechar)]));
  tela.append(w.j);
  w.j.setAttribute('tabindex', '-1');
  w.j.showModal(); w.j.focus();
  w.j.querySelectorAll('.coluna [aria-pressed=true]').forEach(function (b) { b.parentNode.scrollTop = b.offsetTop - 96; });
}

/** Envolve cada select, data e horário que aparece na tela: o toque vai para a moldura, que abre a janela do app. */
function vestirListas() {
  tela.querySelectorAll('select:not([data-lista]),input[type=date]:not([data-lista]),input[type=time]:not([data-lista])').forEach(function (s) {
    var abrir = s.tagName === 'SELECT' ? abrirLista : s.type === 'date' ? abrirCalendario : abrirHorario;
    s.setAttribute('data-lista', '');
    var moldura = el('div', { class: 'escolha', onclick: function () { abrir(s); } });
    s.addEventListener('keydown', function (ev) {
      if (ev.key === 'Tab' || ev.key === 'Escape') return;
      ev.preventDefault(); abrir(s);
    });
    s.replaceWith(moldura); moldura.append(s);
  });
}

function botao(texto, acao, classe) { return iconizar(el('button', { type: 'button', class: classe || '', onclick: acao }), texto); }

// Ações que aparecem como ícone em todo o app. O texto continua como nome do botão (leitor de tela e dica).
var ICONES_BOTAO = [['config', /^Configurações$/], ['sino', /^Notificações/], ['sair', /^Sair$/], ['atualizar', /^Atualizar/], ['fotos', /^Fotos$/], ['voltar', /^←/], ['registrar', /^(\+ |Anexar )/], ['salvar', /^Salvar/], ['editar', /^(Editar|Trocar |Registrar ocorrência|Registrar aplicação)/],
  ['historico', /^Histórico/], ['lixeira', /^(Excluir|Retirar|Remover)/], ['delete', /^(Fechar|Cancelar)/], ['negrito', /^Negrito$/], ['topico', /^Tópicos$/], ['visualizar', /^(Visualizar|Ver )/]];

/** legenda: só onde dois ícones iguais ficam juntos e precisam ser distinguidos. */
function iconizar(e, texto, legenda) {
  var achado = ICONES_BOTAO.filter(function (i) { return i[1].test(texto); })[0];
  if (!achado) { e.textContent = texto; return e; }
  e.classList.add('so-icone');
  var nome = texto === '←' ? 'Voltar' : texto;
  e.setAttribute('aria-label', nome); e.setAttribute('title', nome);
  e.replaceChildren.apply(e, [el('img', { src: 'icons/botao-' + achado[0] + '.png', alt: '' })]
    .concat(legenda ? el('span', { 'aria-hidden': 'true' }, legenda) : []));
  return e;
}
function mostrar(filhos) { tela.replaceChildren.apply(tela, filhos.filter(Boolean)); window.scrollTo(0, 0); }
function avisar(t) { aviso.textContent = t; if (t) setTimeout(function () { if (aviso.textContent === t) aviso.textContent = ''; }, 6000); }

async function api(dados, semTroca) {
  // quem cadastra não precisa ser avisado no próprio aparelho
  if (dados.acao === 'salvar') { if (salvando) return null; salvando = true; dados = Object.assign({ aparelho: tokenAviso() }, dados); }
  avisar(''); contato = Date.now();
  if (dados.card === 'saude' && dados.acao !== 'listar' && dados.acao !== 'lixeira') memoSaude = null; // algo mudou
  var r;
  try {
    var resp = await fetch(window.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ token: sessao && sessao.token }, dados)) });
    r = await resp.json();
  } catch (e) { r = { erro: 'sem_conexao' }; }
  if (dados.acao === 'salvar') salvando = false;
  if (r.erro) {
    if (r.erro === 'sessao_expirada') { sessao = null; telaEntrada(); }
    if (r.erro === 'card_bloqueado' && !semTroca) telaSenha(cardAberto);
    avisar(MENSAGENS[r.erro] || 'Não foi possível concluir.');
    return null;
  }
  return r;
}

function campo(rotulo, id, attrs) {
  return [el('label', { for: id }, rotulo), el('input', Object.assign({ id: id }, attrs))];
}

// dados da Saúde guardados só na memória, e só enquanto se está dentro do card
var memoSaude = null;
function telaEntrada() {
  memoSaude = null;
  cardAberto = null; document.title = 'ARTHUR';
  var f = el('form', { onsubmit: async function (ev) {
    ev.preventDefault();
    var r = await api({ acao: 'entrar', usuario: f.querySelector('#u').value, senha: f.querySelector('#s').value });
    if (r) {
      sessao = r; sessao.usuario = f.querySelector('#u').value.trim().toLowerCase();
      if (sessao.vinheta) vinheta(); // cobre a tela inicial enquanto ela carrega
      renovarAviso();
      telaInicio();
    }
  } }, [].concat(
    campo('Usuário', 'u', { autocomplete: 'username', autocapitalize: 'none', required: '' }),
    campo('Senha', 's', { type: 'password', autocomplete: 'current-password', required: '' }),
    el('button', { class: 'principal' }, 'Entrar')));
  f.className = 'item';
  mostrar([cabecalho(), f]);
}

function icone(card) {
  var caixa = el('span', { class: 'icone', 'aria-hidden': 'true' }, NOMES[card][0]);
  var img = el('img', { src: 'icons/' + card + '.png', alt: '' });
  img.addEventListener('load', function () { caixa.classList.add('com-imagem'); caixa.style.background = '#fff'; caixa.replaceChildren(img); });
  return caixa;
}

function telaInicio() {
  memoSaude = null;
  if (cardAberto && sessao.protegidos.indexOf(cardAberto) >= 0) api({ acao: 'bloquear', card: cardAberto });
  // o nome exibido dispensa o prefixo "APP" que vem do servidor
  var titulo = sessao.titulo.replace(/^APP\s+/i, '');
  cardAberto = null; document.title = titulo;
  var grade = el('div', { class: 'grade' }, Object.keys(NOMES).map(function (c) {
    return el('button', { type: 'button', onclick: function () { abrir(c); } }, [icone(c), el('span', {}, NOMES[c])]);
  }));
  // a agenda só existe com o Code.gs que a informa no login
  var area = sessao.agenda && el('section', { class: 'item agenda', 'aria-label': 'Agenda' }, el('p', {}, 'Carregando…'));
  mostrar([el('div', { class: 'linha topo' }, [el('img', { class: 'logo', src: 'icon-a-192.png', alt: '' }), el('h1', { class: 'cresce' }, titulo),
    botao('Configurações', telaConfig),
    botao('Sair', fecharApp)].filter(Boolean)), area, grade]);
  if (area) carregarAgenda(area);
}

/** Encerra a sessão no servidor e fecha o app. Numa aba comum o navegador não deixa fechar: fica o aviso. */
async function fecharApp() {
  await api({ acao: 'sair' });
  sessao = null;
  mostrar([cabecalho(), el('article', { class: 'item' }, [el('p', { class: 'texto' }, 'Sessão encerrada. Pode fechar o app.'),
    botao('Entrar de novo', telaEntrada, 'principal')])]);
  window.close();
}

function abrir(card) {
  cardAberto = card;
  if (sessao.protegidos.indexOf(card) >= 0) telaSenha(card); else telaCard(card);
}

/** Ícone do card ao lado do título da seção, no padrão do logo na tela inicial. */
function iconeSecao(nome) { return el('img', { class: 'logo', src: 'icons/' + nome + '.png', alt: '' }); }

function cabecalho() {
  return el('div', { class: 'linha cabecalho' }, [el('img', { class: 'logo', src: 'icon-a-192.png', alt: '' }), el('h1', {}, 'ARTHUR')]);
}

async function telaSenha(card) {
  if (!sessao || !card) return;
  var usuario = sessao.usuario, pode = await Bio.disponivel(), ativa = pode && Bio.ativa(usuario);
  if (!sessao || cardAberto !== card) return;
  var marcar = el('input', { type: 'checkbox', id: 'bio' });
  var f = el('form', { class: 'item', onsubmit: async function (ev) {
    ev.preventDefault();
    var senha = f.querySelector('#c').value;
    if (!await api({ acao: 'desbloquear', card: card, senha: senha })) return;
    if (marcar.checked) telaAtivarDigital(card, senha); else telaCard(card);
  } }, [].concat(el('h2', {}, NOMES[card]),
    ativa && botao('Abrir com a digital', function () { abrirComDigital(card); }, 'principal'),
    campo('Senha do card', 'c', { type: 'password', autocomplete: 'off', required: '' }),
    pode && !ativa && el('label', { class: 'opcao' }, [marcar, 'Passar a abrir com a digital neste aparelho']),
    el('button', { class: ativa ? '' : 'principal' }, 'Abrir com a senha'),
    ativa && botao('Desativar a digital neste aparelho', function () { Bio.remover(usuario); telaSenha(card); }),
    botao('Cancelar', function () { cardAberto = null; telaInicio(); })).filter(Boolean));
  mostrar([cabecalho(), f]);
}

async function abrirComDigital(card) {
  var usuario = sessao.usuario, senha;
  try { senha = await Bio.senha(usuario); }
  catch (e) { return avisar('Não foi possível confirmar a digital. Use a senha.'); }
  if (!sessao || cardAberto !== card) return;
  if (await api({ acao: 'desbloquear', card: card, senha: senha })) return telaCard(card);
  // senha trocada na planilha: apaga a antiga para não repetir o erro e bloquear o usuário
  if (aviso.textContent === MENSAGENS.senha_incorreta) {
    Bio.remover(usuario); await telaSenha(card);
    avisar('A senha do card mudou. Digite a nova e ative a digital outra vez.');
  }
}

/** Tela própria: o navegador só abre o pedido de biometria a partir de um toque. */
function telaAtivarDigital(card, senha) {
  mostrar([cabecalho(), el('article', { class: 'item' }, [el('h2', {}, 'Ativar a digital'),
    el('p', { class: 'texto' }, 'O celular vai pedir sua confirmação, e pode pedir duas vezes. Qualquer digital, PIN ou padrão que desbloqueia este aparelho poderá abrir os cards.'),
    botao('Confirmar com a digital', async function () {
      var falha = '';
      try { await Bio.ativar(sessao.usuario, senha); }
      catch (e) {
        if (e.message !== 'sem_prf') return avisar('Ativação não concluída.');
        falha = 'Este aparelho ou navegador não permite esse recurso. Continue usando a senha.';
      }
      if (!sessao || cardAberto !== card) return;
      await telaCard(card);
      if (falha) avisar(falha); // depois de abrir o card, que limpa os avisos
    }, 'principal'),
    botao('Agora não', function () { telaCard(card); })])]);
}

function semAcento(t) { return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

/** Monta o texto sem usar HTML: só os trechos entre ** viram negrito. */
function formatado(texto) {
  return el('p', { class: 'texto' }, texto.split(/\*\*([\s\S]+?)\*\*/).map(function (t, i) {
    return i % 2 ? el('strong', {}, t) : t;
  }));
}

/** Negrito e tópicos, lado a lado, acima de cada caixa de texto. */
function barraTexto(campo, rotulo, contar) {
  var negrito = botao('Negrito', function () {
    var a = campo.selectionStart, b = campo.selectionEnd, sel = campo.value.slice(a, b);
    if (!sel.trim()) return avisar('Selecione primeiro o trecho.');
    campo.setRangeText('**' + sel + '**', a, b, 'select'); contar();
  });
  // liga ou desliga o tópico nas linhas em que está o cursor ou a seleção
  var topico = botao('Tópicos', function () {
    var v = campo.value, a = campo.selectionStart, b = campo.selectionEnd;
    var ini = v.lastIndexOf('\n', a - 1) + 1, fim = v.indexOf('\n', b);
    if (a === 0) ini = 0;
    if (fim < 0) fim = v.length;
    var linhas = v.slice(ini, fim).split('\n');
    var tirar = linhas.every(function (l) { return l.indexOf('• ') === 0; });
    var novo = linhas.map(function (l) { return tirar ? l.slice(2) : l.indexOf('• ') === 0 ? l : '• ' + l; }).join('\n');
    campo.focus();
    campo.setRangeText(novo, ini, fim, 'end'); contar();
  });
  negrito.setAttribute('aria-label', 'Negrito em ' + rotulo);
  topico.setAttribute('aria-label', 'Tópicos em ' + rotulo);
  // Enter num tópico abre o próximo; Enter num tópico vazio encerra a lista
  campo.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || campo.selectionStart !== campo.selectionEnd) return;
    var v = campo.value, p = campo.selectionStart, ini = p ? v.lastIndexOf('\n', p - 1) + 1 : 0, linha = v.slice(ini, p);
    if (linha.indexOf('• ') !== 0) return;
    ev.preventDefault();
    if (linha === '• ') campo.setRangeText('', ini, p, 'end'); else campo.setRangeText('\n• ', p, p, 'end');
    contar();
  });
  return el('div', { class: 'barra-texto' }, [negrito, topico]);
}

/** Abaixo da lista: adicionar à esquerda, histórico à direita. */
function rodapeLista(adicionar, historico) { return el('div', { class: 'linha pontas' }, [adicionar, historico].filter(Boolean)); }
/** Fim de todo formulário: risco e, na mesma linha, salvar à esquerda e fechar à direita. */
function rodapeForm(salvar, fechar) { return [risco(), el('div', { class: 'linha pontas' }, [salvar, fechar])]; }
function risco() { return el('hr', { class: 'divisor' }); }
/** Rótulo e valor; nada se o valor estiver vazio. */
function dado(rotulo, valor) {
  return valor ? el('div', {}, [el('small', {}, rotulo), el('p', { class: 'texto' }, valor)]) : false;
}

async function telaCard(card, naLixeira) {
  if (card === 'saude') return telaSaude(null, naLixeira);
  var r = await api({ acao: naLixeira ? 'lixeira' : 'listar', card: card });
  if (!r) return;
  if (card === 'documentos' && !naLixeira) return telaDocumentos(r.itens);
  var admin = sessao.papel === 'admin';
  var lista = el('div', { class: 'lista' }), busca = el('input', { type: 'search', placeholder: 'Buscar em ' + NOMES[card], 'aria-label': 'Buscar em ' + NOMES[card], oninput: desenhar });
  function desenhar() {
    var q = semAcento(busca.value);
    var itens = r.itens.slice().reverse().filter(function (i) {  return semAcento(i.nome + ' ' + (i.loja || '') + ' ' + (i.telefone || '') + ' ' + i.texto.replace(/\*\*/g, '')).indexOf(q) >= 0; });
    lista.replaceChildren.apply(lista, itens.length ? itens.map(function (i) {
      var presente = sessao.presentes && card === sessao.fotos, amigo = sessao.amigos && card === 'contatos';
      // cadastros antigos tinham o telefone dentro do texto
      var zap = card === 'contatos' && zapDoTexto(i.telefone || i.texto);
      var partes = [el('h2', { class: card === 'rotina' || card === 'contatos' ? 'nome-preto' : card === 'escola' ? 'nome-grande' : '' }, i.nome), i.temFoto && quadroFoto(card, i)].concat(
        presente ? [dado('Loja', i.loja), dado('Preço', i.preco && moedaBR(i.preco)), i.texto && el('div', {}, [el('small', {}, 'Observações'), formatado(i.texto)])]
          : amigo ? [dado('Telefone/Whatsapp', i.telefone), !naLixeira && zap && botaoZap(zap), i.texto && el('div', {}, [el('small', {}, 'Observações'), formatado(i.texto)])]
          : formatado(i.texto), [!amigo && !naLixeira && zap && botaoZap(zap), presente && dado('Cadastrado em', i.criado && new Date(i.criado).toLocaleDateString('pt-BR'))]);
      var icones = [
        !naLixeira && /^https:\/\/(drive|docs)\.google\.com\//.test(i.link) &&
          iconizar(el('a', { class: 'botao principal', href: i.link, target: '_blank', rel: 'noopener noreferrer' }), 'Visualizar')].filter(Boolean);
      // padrão do app: o risco vem sempre logo antes de Editar e Excluir
      return el('article', { class: 'item' }, partes.concat(icones, admin && risco(),
        admin && el('div', { class: 'linha' }, naLixeira ? [botao('Restaurar', async function () {
          if (await api({ acao: 'restaurar', card: card, id: i.id })) telaCard(card, true);
        }, 'cresce')] : [botao('Editar', function () { telaEditar(card, i); }, 'cresce'),
          botao('Excluir', async function () {
            if (confirm('Excluir "' + i.nome + '"? Ele vai para o histórico.') && await api({ acao: 'excluir', card: card, id: i.id })) telaCard(card);
          }, 'cresce')])).filter(Boolean));
    }) : [el('p', {}, r.itens.length ? 'Nada encontrado.' : (naLixeira ? 'O histórico está vazio.' : 'Nenhum registro.'))]);
  }
  desenhar();
  mostrar([el('div', { class: 'linha' }, [botao('←', function () { if (naLixeira) telaCard(card); else telaInicio(); }),
    iconeSecao(card), el('h1', { class: 'cresce' }, NOMES[card] + (naLixeira ? ' (histórico)' : ''))]), busca,
    admin && !naLixeira && rodapeLista(botao('+ Novo registro', function () { telaEditar(card, {}); }, 'principal'),
      botao('Histórico', function () { telaCard(card, true); })), lista]);
}

// ----- Documentos: um só card com todos, e uma só tela para editá-los -----
function telaDocumentos(itens) {
  var admin = sessao.papel === 'admin';
  var lista = el('article', { class: 'item' });
  var busca = el('input', { type: 'search', placeholder: 'Buscar em Documentos', 'aria-label': 'Buscar em Documentos', oninput: desenhar });
  function desenhar() {
    var q = semAcento(busca.value);
    var achados = itens.slice().reverse().filter(function (i) { return semAcento(i.nome + ' ' + i.texto.replace(/\*\*/g, '')).indexOf(q) >= 0; });
    lista.replaceChildren.apply(lista, achados.length ? achados.map(function (i) {
      var texto = formatado(i.texto);
      if (/\b(CPF|RG)\b/i.test(i.nome)) texto.classList.add('numero-grande'); // como na Ficha de emergência
      return el('div', { class: 'bloco' }, [el('h2', {}, i.nome), texto,
        /^https:\/\/(drive|docs)\.google\.com\//.test(i.link) &&
          iconizar(el('a', { class: 'botao principal', href: i.link, target: '_blank', rel: 'noopener noreferrer' }), 'Visualizar')]);
    }) : [el('p', {}, itens.length ? 'Nada encontrado.' : 'Nenhum documento.')]);
  }
  desenhar();
  mostrar([el('div', { class: 'linha' }, [botao('←', telaInicio), iconeSecao('documentos'), el('h1', { class: 'cresce' }, 'Documentos')]), busca,
    admin && rodapeLista(botao('Editar documentos', function () { telaEditarDocumentos(itens); }, 'principal'),
      botao('Histórico', function () { telaCard('documentos', true); })), lista]);
}

function telaEditarDocumentos(itens) {
  var blocos = [], removidos = [], seq = 0;
  var area = el('div', { class: 'lista' });

  function incluir(item) {
    var n = ++seq;
    var nome = el('input', { id: 'd-nome-' + n, type: 'text', maxlength: '80', required: '' });
    var texto = el('textarea', { id: 'd-texto-' + n, maxlength: '2000' });
    var link = el('input', { id: 'd-link-' + n, type: 'url', placeholder: 'Cole o link (opcional)' });
    nome.value = item.nome || ''; texto.value = item.texto || ''; link.value = item.link || '';
    var contador = el('p', { class: 'contador' });
    function contar() { contador.textContent = texto.value.replace(/\*\*/g, '').length + ' / 1.000'; }
    texto.addEventListener('input', contar); contar();
    var bloco = { item: item, ler: function () { return { nome: nome.value.trim(), texto: texto.value, link: link.value.trim() }; } };
    bloco.tela = el('fieldset', { class: 'item' }, [
      el('label', { for: nome.id }, 'Nome *'), nome,
      el('label', { for: texto.id }, 'Texto'),
      barraTexto(texto, 'Texto', contar), texto, contador,
      el('label', { for: link.id }, 'Link'), link,
      botao('Remover este documento', function () {
        if (bloco.item.id) {
          if (!confirm('Remover este documento? Ele vai para o histórico quando você salvar.')) return;
          removidos.push(bloco.item);
        }
        blocos.splice(blocos.indexOf(bloco), 1); bloco.tela.remove();
      }, 'a-direita')]);
    blocos.push(bloco); if (item.id) area.append(bloco.tela); else area.prepend(bloco.tela);
    return nome;
  }
  itens.slice().reverse().forEach(incluir);
  if (!itens.length) incluir({});

  var senha = el('input', { id: 'sc', type: 'password', autocomplete: 'off' });
  var pedido = el('div', { hidden: '' }, [el('label', { for: 'sc' }, 'O card foi bloqueado. Digite a senha do card e salve de novo.'), senha]);
  var gravando = false;

  /** Envia só o que mudou. O que já foi gravado é anotado, para uma nova tentativa não duplicar. */
  async function gravar() {
    for (var i = 0; i < blocos.length; i++) {
      var it = blocos[i].item, v = blocos[i].ler();
      if (it.id && v.nome === it.nome && v.texto === it.texto && v.link === it.link) continue;
      var r = await api(Object.assign({ acao: 'salvar', card: 'documentos', id: it.id }, v), true);
      if (!r) { if (v.nome) avisar(aviso.textContent + ' (Documento: ' + v.nome + ')'); return false; }
      if (!it.id) {
        // o servidor não devolve o id do registro novo: busca para não criar outro se algo falhar adiante
        var atual = await api({ acao: 'listar', card: 'documentos' }, true);
        if (!atual) return false;
        it = atual.itens[atual.itens.length - 1];
      }
      blocos[i].item = Object.assign({ id: it.id }, v);
    }
    while (removidos.length) {
      if (!await api({ acao: 'excluir', card: 'documentos', id: removidos[0].id }, true)) return false;
      removidos.shift();
    }
    return true;
  }

  var salvar = iconizar(el('button', { class: 'principal' }), 'Salvar tudo');
  var f = el('form', { class: 'lista', 'data-edicao': '', onsubmit: async function (ev) {
    ev.preventDefault();
    if (gravando) return;
    gravando = true; salvar.textContent = 'Salvando…';
    var ok = true;
    if (!pedido.hidden) {
      ok = Boolean(await api({ acao: 'desbloquear', card: 'documentos', senha: senha.value }, true));
      if (ok) pedido.hidden = true;
    }
    if (ok) ok = await gravar();
    gravando = false; iconizar(salvar, 'Salvar tudo');
    if (ok) return telaCard('documentos');
    if (aviso.textContent.indexOf(MENSAGENS.card_bloqueado) === 0) pedido.hidden = false;
  } }, [botao('+ Adicionar documento', function () { incluir({}).focus(); }, 'a-esquerda'), area, pedido]
    .concat(rodapeForm(salvar, botao('Cancelar', function () { telaCard('documentos'); }))));
  mostrar([el('h1', {}, 'Editar documentos'), f]);
}

/** Mantém "R$ " na frente e aceita só reais com até dois centavos. */
function campoMoeda(e) {
  e.setAttribute('inputmode', 'decimal'); e.setAttribute('placeholder', 'R$ 0,00'); e.setAttribute('maxlength', '15');
  e.addEventListener('input', function () {
    var p = e.value.replace('R$', '').replace(/\./g, ',').replace(/[^\d,]/g, '').split(',');
    var reais = p[0].slice(0, 9), centavos = p.slice(1).join('').slice(0, 2);
    e.value = p.length > 1 ? 'R$ ' + (reais || '0') + ',' + centavos : reais ? 'R$ ' + reais : '';
  });
}

function moedaBR(v) { return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }

/** Telefone que o botão do WhatsApp consiga usar: exige o DDD. */
function campoFone(e) {
  e.setAttribute('type', 'tel'); e.setAttribute('maxlength', '200'); e.setAttribute('placeholder', '(21) 99999-9999');
  e.addEventListener('input', function () { e.setCustomValidity(!e.value || zapDoTexto(e.value) ? '' : 'Informe o telefone com DDD.'); });
}

/** Formulário usado por todos os cards. campos: [chave, rótulo, formato, obrigatório] */
function formulario(card, titulo, campos, valores, montar, voltar) {
  var entradas = {}, partes = [];
  campos.forEach(function (c) {
    var chave = c[0], formato = c[2], id = 'f-' + chave, e;
    if (formato === 'foto') {
      entradas[chave] = campoFoto(card, valores);
      return partes.push.apply(partes, [el('p', { class: 'texto' }, c[1])].concat(entradas[chave].partes));
    }
    if (formato === 'simnao') {
      var opcoesSN = ['Sim', 'Não'].map(function (o) {
        var m = el('input', { type: 'radio', name: id, value: o });
        if (c[3]) m.setAttribute('required', '');
        m.checked = valores[chave] === o;
        return m;
      });
      entradas[chave] = { opcoes: opcoesSN, get value() { var m = this.opcoes.filter(function (x) { return x.checked; })[0]; return m ? m.value : ''; } };
      return partes.push(el('fieldset', { class: 'simnao' }, [el('legend', {}, c[1] + (c[3] ? ' *' : ''))].concat(opcoesSN.map(function (m) {
        return el('label', { class: 'opcao' }, [m, m.value]);
      }))));
    }
    if (formato === 'check') {
      e = el('input', { id: id, type: 'checkbox' });
      e.checked = Boolean(valores[chave]);
      entradas[chave] = e;
      return partes.push(el('label', { class: 'opcao' }, [e, c[1]]));
    }
    var max = formato === 'longo' && c[4] || 1000;
    if (formato === 'lista') {
      // mantém na lista um valor antigo, digitado, para não apagá-lo ao editar
      var opcoes = c[4].concat(valores[chave] && c[4].indexOf(valores[chave]) < 0 ? [valores[chave]] : []);
      e = el('select', { id: id }, [el('option', { value: '' }, 'Selecione')].concat(opcoes.map(function (o) { return el('option', { value: o }, o); })));
    } else if (formato === 'longo') e = el('textarea', { id: id, maxlength: String(2 * max) });
    else e = el('input', { id: id, type: { data: 'date', hora: 'time', link: 'url' }[formato] || 'text' });
    if (formato === 'texto') e.setAttribute('maxlength', chave === 'nome' && card !== 'saude' ? '80' : '200');
    if (formato === 'numero') e.setAttribute('inputmode', 'decimal');
    if (formato === 'moeda') campoMoeda(e);
    if (formato === 'fone') campoFone(e);
    if (formato === 'link') e.setAttribute('placeholder', 'Cole o link (opcional)');
    if (c[3]) e.setAttribute('required', '');
    e.value = formato === 'numero' ? (valores[chave] || '').replace('.', ',') : valores[chave] || '';
    if (formato === 'moeda' && valores[chave]) e.value = 'R$ ' + Number(valores[chave]).toFixed(2).replace('.', ',');
    if (formato === 'fone') e.dispatchEvent(new Event('input')); // confere o valor já gravado
    entradas[chave] = e;
    partes.push(el('label', { for: id }, c[1] + (c[3] ? ' *' : '')));
    if (formato !== 'longo') return partes.push(e);
    var contador = el('p', { class: 'contador' });
    function contar() { contador.textContent = e.value.replace(/\*\*/g, '').length + ' / ' + max.toLocaleString('pt-BR'); }
    e.addEventListener('input', contar); contar();
    partes.push(barraTexto(e, c[1], contar), e, contador);
  });
  var senha = el('input', { id: 'sc', type: 'password', autocomplete: 'off' });
  var pedido = el('div', { hidden: '' }, [el('label', { for: 'sc' }, 'O card foi bloqueado. Digite a senha do card e salve de novo.'), senha]);
  var f = el('form', { class: 'item', 'data-edicao': '', onsubmit: async function (ev) {
    ev.preventDefault();
    if (!pedido.hidden) {
      if (!await api({ acao: 'desbloquear', card: card, senha: senha.value }, true)) return;
      pedido.hidden = true;
    }
    var v = {};
    Object.keys(entradas).forEach(function (k) { v[k] = entradas[k].type === 'checkbox' ? (entradas[k].checked ? '1' : '') : entradas[k].value; });
    campos.forEach(function (c) { if (c[2] === 'moeda') v[c[0]] = v[c[0]].replace('R$ ', '').replace(/,$/, ''); });
    if (await api(montar(v), true)) return voltar();
    if (aviso.textContent === MENSAGENS.card_bloqueado) pedido.hidden = false;
  } }, partes.concat(pedido, rodapeForm(iconizar(el('button', { class: 'principal' }), 'Salvar'), botao('Cancelar', voltar))));
  mostrar([el('h1', {}, titulo), f]);
}

function telaEditar(card, item) {
  var campos = [['nome', 'Nome', 'texto', 1], ['texto', 'Texto', 'longo'], ['link', 'Link', 'link']];
  // só com o Code.gs que sabe guardar loja e preço
  if (sessao.presentes && card === sessao.fotos) campos.splice(1, 1, ['loja', 'Loja', 'texto'], ['preco', 'Preço', 'moeda'], ['texto', 'Observações', 'longo']);
  if (card === 'contatos') campos[1][1] = 'Observações';
  // só com o Code.gs que sabe guardar o telefone
  if (sessao.amigos && card === 'contatos') campos.splice(1, 1, ['telefone', 'Telefone/Whatsapp', 'fone', 1], ['texto', 'Observações', 'longo']);
  // só com o Code.gs que sabe guardar fotos; antes disso a foto se perderia
  if (sessao.fotos === card) campos.push(['foto', 'Foto', 'foto']);
  formulario(card, item.id ? 'Editar registro' : 'Novo registro', campos, item,
    function (v) { return { acao: 'salvar', card: card, id: item.id, nome: v.nome, texto: v.texto, link: v.link, foto: v.foto, loja: v.loja, preco: v.preco, telefone: v.telefone }; },
    function () { telaCard(card); });
}

// ----- Fotos -----
/** As fotos são pedidas uma de cada vez, para não sobrecarregar o servidor. */
var filaFotos = Promise.resolve();
function quadroFoto(card, item) {
  var quadro = el('div', { class: 'foto' }, el('small', {}, 'Carregando foto…'));
  filaFotos = filaFotos.then(async function () {
    if (!sessao || cardAberto !== card) return;
    var r = await api({ acao: 'foto', card: card, id: item.id }, true);
    quadro.replaceChildren(r ? el('img', { src: r.foto, alt: 'Foto de ' + item.nome }) : el('small', {}, 'Foto indisponível.'));
  }).catch(function () {});
  return quadro;
}

/** Reduz a foto no próprio celular (lado maior de 1.280 px) antes de enviar. */
async function reduzir(arquivo) {
  var img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  var k = Math.min(1, 1280 / Math.max(img.width, img.height));
  var tela2d = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  var c = tela2d.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, tela2d.width, tela2d.height);
  c.drawImage(img, 0, 0, tela2d.width, tela2d.height);
  return tela2d.toDataURL('image/jpeg', 0.75);
}

/** Campo de foto: valor ausente mantém a atual, '' retira, outro valor é a foto nova. */
function campoFoto(card, item) {
  var campo = { type: 'foto', value: undefined };
  var previa = el('div', { class: 'foto' });
  var arquivo = el('input', { type: 'file', accept: 'image/*', hidden: '' });
  var escolher = botao('Anexar foto', function () { arquivo.click(); }, 'principal');
  var retirar = botao('Retirar foto', function () { campo.value = ''; arquivo.value = ''; previa.replaceChildren(); atualizar(); });
  function atualizar() {
    var tem = campo.value === undefined ? Boolean(item.temFoto) : Boolean(campo.value);
    iconizar(escolher, tem ? 'Trocar foto' : 'Anexar foto');
    retirar.hidden = !tem;
  }
  arquivo.addEventListener('change', async function () {
    if (!arquivo.files[0]) return;
    try { campo.value = await reduzir(arquivo.files[0]); }
    catch (e) { return avisar(MENSAGENS.foto_invalida); }
    previa.replaceChildren(el('img', { src: campo.value, alt: 'Foto escolhida' }));
    atualizar();
  });
  if (item.temFoto) previa.append(quadroFoto(card, item));
  atualizar();
  campo.partes = [previa, arquivo, risco(), el('div', { class: 'linha pontas' }, [escolher, retirar])]; // anexar à esquerda, excluir à direita
  return campo;
}

// ----- Configurações -----
function telaConfig() {
  function opcao(titulo, texto, controle) {
    return el('article', { class: 'item opcao-config' }, [el('div', { class: 'cresce' }, [el('h2', {}, titulo), el('p', { class: 'texto' }, texto)]), controle].filter(Boolean));
  }
  var sino = botaoAvisos();
  mostrar([el('div', { class: 'linha' }, [botao('←', telaInicio), iconeSecao('botao-config'), el('h1', { class: 'cresce' }, 'Configurações')]),
    sessao.gereVinheta && opcao('Fotos da vinheta', 'As fotos sorteadas na abertura do app.', botao('Fotos', telaVinheta)),
    opcao('Notificações', sino ? (avisosLigados() ? 'Ligadas neste aparelho.' : 'Desligadas neste aparelho.')
      : 'Ainda não disponíveis: falta concluir a configuração.', sino)]);
}

// ----- Vinheta de abertura -----
/** Foto sorteada sobre fundo azul, 5 segundos; um toque pula. Falhas fecham sem aviso. */
function vinheta() {
  var tampa = el('div', { class: 'vinheta', role: 'presentation' }), fim;
  function fechar() { clearTimeout(fim); tampa.remove(); }
  tampa.addEventListener('click', fechar);
  document.body.append(tampa);
  fim = setTimeout(fechar, 8000); // limite de espera pela foto
  var anterior = '';
  try { anterior = localStorage.getItem('vinheta') || ''; } catch (e) {}
  fetch(window.API_URL, { method: 'POST', body: JSON.stringify({ token: sessao.token, card: 'vinheta', acao: 'sortear', anterior: anterior }) })
    .then(function (r) { return r.json(); })
    .then(function (r) {
      if (!tampa.isConnected) return;
      if (!r.foto) return fechar();
      try { localStorage.setItem('vinheta', r.id); } catch (e) {}
      var img = el('img', { alt: '' });
      img.addEventListener('load', function () { clearTimeout(fim); tampa.append(img); fim = setTimeout(fechar, 5000); });
      img.addEventListener('error', fechar);
      img.src = r.foto;
    }).catch(fechar);
}

async function telaVinheta() {
  var total = el('p', {}, 'Contando as fotos…');
  var arquivos = el('input', { type: 'file', accept: 'image/*', multiple: '', hidden: '' });
  var incluir = botao('+ Adicionar fotos', function () { arquivos.click(); }, 'principal');
  function contar(n) { total.textContent = n === 1 ? '1 foto na vinheta.' : n + ' fotos na vinheta.'; sessao.vinheta = n > 0; }
  arquivos.addEventListener('change', async function () {
    var lista = Array.from(arquivos.files), falhas = 0;
    incluir.disabled = true;
    for (var i = 0; i < lista.length && sessao && total.isConnected; i++) {
      total.textContent = 'Enviando ' + (i + 1) + ' de ' + lista.length + '…';
      var foto = null, r = null;
      try { foto = await reduzir(lista[i]); } catch (e) {}
      if (foto) r = await api({ acao: 'incluir', card: 'vinheta', foto: foto });
      if (!r) falhas++;
    }
    arquivos.value = ''; incluir.disabled = false;
    if (!sessao || !total.isConnected) return;
    var c = await api({ acao: 'contar', card: 'vinheta' });
    if (c) contar(c.total);
    if (falhas) avisar(falhas + ' foto(s) não puderam ser enviadas.');
  });
  mostrar([el('div', { class: 'linha' }, [botao('←', telaConfig), el('h1', {}, 'Fotos da vinheta')]),
    el('article', { class: 'item' }, [total,
      el('p', { class: 'texto' }, 'Uma delas é sorteada a cada entrada. Ficam na pasta privada "APP - Vinheta" do Drive; para remover, apague lá.'),
      arquivos, risco(), // adicionar à esquerda, ver a vinheta à direita
      el('div', { class: 'linha pontas' }, [incluir, botao('Ver a vinheta', function () { if (sessao.vinheta) vinheta(); else avisar('Adicione uma foto primeiro.'); })])])]);
  var r = await api({ acao: 'contar', card: 'vinheta' });
  if (r && total.isConnected) contar(r.total);
}

// ----- WhatsApp -----
/** Número no formato do wa.me (país + DDD + número), ou '' se faltar o DDD. */
function numeroZap(trecho) {
  var d = trecho.replace(/\D/g, ''), internacional = trecho.trim().charAt(0) === '+';
  if (!internacional) d = d.replace(/^0+/, '');
  if (!internacional && (d.length === 10 || d.length === 11)) return '55' + d;
  return d.length >= 12 && d.length <= 13 || internacional && d.length >= 10 && d.length <= 15 ? d : '';
}

/** Primeiro telefone de um texto livre: o primeiro número longo o bastante para ter DDD. */
function zapDoTexto(texto) {
  var achados = texto.replace(/\*\*/g, '').match(/\+?\(?\d[\d ().-]{7,}\d/g) || [];
  for (var i = 0; i < achados.length; i++) if (numeroZap(achados[i])) return numeroZap(achados[i]);
  return '';
}

function botaoZap(numero) {
  return el('a', { class: 'botao so-icone zap', href: 'https://wa.me/' + numero, target: '_blank', rel: 'noopener noreferrer',
    'aria-label': 'Contatar pelo WhatsApp', title: 'Contatar pelo WhatsApp' }, el('img', { src: 'icons/whatsapp.png', alt: '' }));
}

// ----- Saúde -----
function dataBR(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : v; }

/** Um registro de saúde, só com os campos preenchidos. */
function detalhes(def, r) {
  var partes = def.campos.filter(function (c) { return r[c[0]] || (c[2] === 'check' && r.orientacoes); }).map(function (c) {
    if (c[2] === 'check') return el('p', { class: 'texto' }, r[c[0]] ? '✓ Pedidos resolvidos' : '☐ Pedidos pendentes');
    if (c[2] === 'link') {
      if (!/^https:\/\/(drive|docs)\.google\.com\//.test(r[c[0]])) return false;
      var ver = el('a', { class: 'botao principal', href: r[c[0]], target: '_blank', rel: 'noopener noreferrer' });
      var texto = 'Visualizar', legenda = '';
      // na ficha há vários links: se o item está em branco, o nome dele vai junto do botão
      var dono = def.tipo === 'ficha' && def.campos.filter(function (x) { return x[0] === (c[0] === 'link' ? 'sus' : c[0].slice(5)); })[0];
      // medicamentos e exames têm dois links: a legenda diz qual é qual
      if (def.tipo === 'medicamentos') legenda = c[0] === 'link' ? 'Receita' : 'Administração';
      if (def.tipo === 'exames') legenda = c[0] === 'link' ? 'Resultados' : 'Pedido';
      if (def.tipo === 'consultas' && def.campos.some(function (x) { return x[0] === 'link_nota'; })) legenda = 'Receitas e pedidos';
      if (c[0] === 'link_nota') legenda = 'Nota fiscal';
      iconizar(ver, legenda ? texto + ' ' + legenda : texto, legenda);
      return dono && !r[dono[0]] ? el('div', { class: 'bloco' }, [el('small', {}, dono[1]), ver]) : ver;
    }
    if (c[2] === 'longo') return el('div', {}, [el('small', {}, c[1]), formatado(r[c[0]])]);
    if (c[0] === 'chave') return el('div', {}, [el('small', {}, c[1]), el('p', { class: 'texto' }, r.chave),
      botao('Copiar chave', async function () {
        try { await navigator.clipboard.writeText(r.chave); avisar('Chave copiada. Confira o nome do recebedor antes de pagar.'); }
        catch (e) { avisar('Não foi possível copiar. Selecione a chave e copie.'); }
      }, 'principal')]);
    if ((def.tipo === 'contatos' || def.tipo === 'pix') && c[0] === 'telefone') {
      var numero = numeroZap(r.telefone.split(/[,;\/]/)[0]); // só o primeiro telefone
      return el('div', { class: 'bloco' }, [el('div', {}, [el('small', {}, c[1]), el('p', { class: 'texto' }, r.telefone)]),
        numero ? botaoZap(numero) : el('small', {}, 'Para contatar pelo WhatsApp, inclua o DDD.')]);
    }
    return el('div', {}, [el('small', { class: c[0] === 'vacina' ? 'destaque' : '' }, c[1]), el('p', { class: /^(nome|profissional|vacina|agente|pedido_por|prescritor)$/.test(c[0]) ? (def.tipo === 'pix' || def.tipo === 'consultas' && c[0] === 'profissional' || (def.tipo === 'medicamentos' || def.tipo === 'contatos' || def.tipo === 'exames') && c[0] === 'nome' || c[0] === 'vacina' || c[0] === 'agente' ? 'texto forte numero-grande' : 'texto forte') : 'texto' }, c[2] === 'data' ? dataBR(r[c[0]]) : c[2] === 'numero' ? r[c[0]].replace('.', ',') : c[2] === 'moeda' ? moedaBR(r[c[0]]) : r[c[0]])]);
  }).filter(Boolean);
  // na ficha, uma linha separa um item do outro; o link fica junto do item a que pertence
  if (def.tipo === 'ficha') partes.forEach(function (p, i) { if (i && p.tagName !== 'A') p.classList.add('separado'); });
  return partes;
}

function combina(def, r, busca) {
  var tudo = def.nome + ' ' + def.campos.map(function (c) {
    if (c[2] === 'link' || c[2] === 'check') return '';
    return c[2] === 'data' ? dataBR(r[c[0]]) : r[c[0]].replace(/\*\*/g, '');
  }).join(' ');
  return semAcento(tudo).indexOf(semAcento(busca)) >= 0;
}

/** Mais recentes primeiro quando há data; senão, ordem alfabética. */
function ordenar(def, itens) {
  var temData = def.campos.some(function (c) { return c[0] === 'data' || c[0] === 'inicio'; });
  var chave = def.campos[0][0];
  return itens.slice().sort(function (a, b) {
    return temData ? (b.data || b.inicio || '').localeCompare(a.data || a.inicio || '') || (b.hora || '').localeCompare(a.hora || '') : a[chave].localeCompare(b[chave], 'pt-BR');
  });
}

function registro(def, r, naLixeira, comTipo) {
  var recarregar = function () { telaSaude(def.tipo, naLixeira); };
  var alterar = async function (acao) {
    if (await api({ acao: acao, card: 'saude', tipo: def.tipo, id: r.id })) recarregar();
  };
  var admin = sessao.papel === 'admin';
  // padrão do app: o risco vem sempre logo antes de Editar e Excluir
  var partes = detalhes(def, r).concat(admin ? risco() : []);
  return el('article', { class: def.tipo === 'ocorrencias' ? 'item rotulos-azuis' : 'item' }, [comTipo && el('h2', {}, def.nome)].concat(partes,
    sessao.papel === 'admin' && el('div', { class: 'linha' }, naLixeira ? [botao('Restaurar', function () { alterar('restaurar'); }, 'cresce')]
      : [botao('Editar', function () { editarSaude(def, r); }, 'cresce'),
        botao('Excluir', function () { if (confirm('Excluir este registro? Ele vai para o histórico.')) alterar('excluir'); }, 'cresce')])));
}

function editarSaude(def, r, aoVoltar) {
  var unico = def.tipo === 'ficha' || def.tipo === 'unimed'; // registro único: abre direto a edição
  var voltar = aoVoltar || function () { telaSaude(unico ? null : def.tipo); };
  formulario('saude', unico ? def.nome : (r.id ? 'Editar: ' : 'Novo: ') + def.nome, def.campos, r,
    function (v) { return { acao: 'salvar', card: 'saude', tipo: def.tipo, id: r.id, dados: v }; }, voltar);
}

// ----- Pendências: consultas com pedidos ainda não marcados como resolvidos -----
/** Mais antigas primeiro, porque esperam há mais tempo. */
function pendentes(consultas) {
  return consultas.filter(function (r) { return r.orientacoes && !r.resolvido; })
    .sort(function (a, b) { return a.data.localeCompare(b.data); });
}

function pendencia(def, r) {
  return el('article', { class: 'item' }, [
    el('h2', {}, 'Pendências da Consulta do(a) profissional ' + r.profissional + ' no dia ' + dataBR(r.data)),
    formatado(r.orientacoes),
    sessao.papel === 'admin' && risco(),
    sessao.papel === 'admin' && el('div', { class: 'linha' }, [
      botao('✓ Resolvido', async function () {
        if (!confirm('Marcar estes pedidos como resolvidos?')) return;
        var dados = Object.assign({}, r, { resolvido: '1' });
        if (await api({ acao: 'salvar', card: 'saude', tipo: def.tipo, id: r.id, dados: dados })) telaSaude('pendencias');
      }, 'cresce'),
      botao('Editar', function () { editarSaude(def, r, function () { telaSaude('pendencias'); }); }, 'cresce')])
  ].filter(Boolean));
}

// ----- Relatórios -----
/** Consultas por especialidade, da mais à menos frequente. */
function porEspecialidade(consultas) {
  var n = {};
  consultas.forEach(function (r) { var k = r.especialidade || 'Não informada'; n[k] = (n[k] || 0) + 1; });
  return Object.keys(n).map(function (k) { return [k, n[k]]; })
    .sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'); });
}

function quadroNotas(dados) {
  var notas = dados.consultas.map(function (r) { return { tipo: 'Consulta', quem: r.profissional, data: r.data, r: r }; })
    .concat(dados.exames.map(function (r) { return { tipo: 'Exame', quem: r.clinica || r.pedido_por, data: r.data, r: r }; })) // a nota é de quem fez o exame
    .filter(function (n) { return /^https:\/\/(drive|docs)\.google\.com\//.test(n.r.link_nota || ''); });
  var porQuem = { nome: 'Profissional, clínica ou laboratório', todos: 'Todos os profissionais e clínicas', valor: function (n) { return n.quem || ''; } };
  return cartaoRelatorio('Notas fiscais', notas, [FILTRO_ANO, porQuem], function (n) {
    var quem = n.quem || 'Profissional não informado', valor = n.r.valor ? moedaBR(n.r.valor) : 'Valor não informado';
    return { busca: [quem, n.tipo, valor], tela: el('div', { class: 'linha nota' }, [el('div', { class: 'cresce' }, [el('p', { class: 'texto forte' }, quem),
      el('small', {}, n.tipo + ' · ' + dataBR(n.data)), el('p', { class: 'texto' }, valor)]),
      iconizar(el('a', { class: 'botao', href: n.r.link_nota, target: '_blank', rel: 'noopener noreferrer' }), 'Visualizar nota fiscal de ' + dataBR(n.data))]) };
  }, 'Nenhuma nota fiscal cadastrada.');
}

function quadroEspecialidades(consultas) {
  var anos = consultas.map(function (r) { return r.data.slice(0, 4); })
    .filter(function (a, i, v) { return a && v.indexOf(a) === i; }).sort().reverse();
  var periodo = el('select', { 'aria-label': 'Período', onchange: desenhar },
    [el('option', { value: '' }, 'Todo o período')].concat(anos.map(function (a) { return el('option', { value: a }, a); })));
  var corpo = el('div', { class: 'bloco' });
  function desenhar() {
    var sel = consultas.filter(function (r) { return !periodo.value || r.data.slice(0, 4) === periodo.value; });
    var linhas = porEspecialidade(sel);
    corpo.replaceChildren.apply(corpo, linhas.length ? linhas.map(function (l) {
      var barra = el('div', { class: 'barra' });
      barra.style.width = 100 * l[1] / linhas[0][1] + '%';
      return el('div', {}, [el('p', { class: 'texto' }, l[0] + ': ' + l[1] + (l[1] === 1 ? ' consulta' : ' consultas') +
        ' (' + Math.round(100 * l[1] / sel.length) + '%)'), barra]);
    }).concat(el('small', {}, 'Total: ' + sel.length)) : [el('p', {}, 'Nenhuma consulta registrada.')]);
  }
  desenhar();
  return el('article', { class: 'item' }, [el('h2', {}, 'Especialidades mais utilizadas'), periodo, corpo]);
}

// ----- Gráficos (desenhados em SVG, sem bibliotecas externas) -----
function svg(tag, attrs, texto) {
  var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
  if (texto) e.textContent = texto;
  return e;
}

// ----- Comparação com a OMS (método LMS) -----
var DIAS_MES = 30.4375;

/** L, M e S para a idade em dias, ou null fora da faixa da referência. */
function lms(chave, dias) {
  var ref = window.OMS[chave], tab = dias <= 1826 ? ref.dias : ref.meses, idade = dias <= 1826 ? dias : dias / DIAS_MES;
  if (idade < 0 || idade > tab[tab.length - 1][0]) return null;
  var i = 1;
  while (i < tab.length - 1 && tab[i][0] < idade) i++;
  var a = tab[i - 1], b = tab[i], f = Math.max(0, Math.min(1, (idade - a[0]) / (b[0] - a[0])));
  return { l: a[1] + (b[1] - a[1]) * f, m: a[2] + (b[2] - a[2]) * f, s: a[3] + (b[3] - a[3]) * f };
}

function valorEmZ(p, z) { return p.l ? p.m * Math.pow(1 + p.l * p.s * z, 1 / p.l) : p.m * Math.exp(p.s * z); }

/** Escore z; além de ±3 usa o ajuste linear da OMS (muda peso e IMC; na altura L = 1). */
function escoreZ(p, v) {
  var z = p.l ? (Math.pow(v / p.m, p.l) - 1) / (p.l * p.s) : Math.log(v / p.m) / p.s;
  if (z > 3) return 3 + (v - valorEmZ(p, 3)) / (valorEmZ(p, 3) - valorEmZ(p, 2));
  if (z < -3) return -3 + (v - valorEmZ(p, -3)) / (valorEmZ(p, -2) - valorEmZ(p, -3));
  return z;
}

/** Percentil da distribuição normal (aproximação de Abramowitz e Stegun). */
function percentil(z) {
  var t = 1 / (1 + 0.2316419 * Math.abs(z));
  var q = 0.3989423 * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  var p = 100 * (z > 0 ? 1 - q : q);
  return p < 1 ? 'menor que 1' : p > 99 ? 'maior que 99' : String(Math.round(p));
}

function idadeTexto(dias) {
  var m = Math.floor(dias / DIAS_MES + 0.01), a = Math.floor(m / 12);
  m %= 12;
  return (a ? a + (a > 1 ? ' anos' : ' ano') : '') + (a && m ? ' e ' : '') + (m || !a ? m + (m === 1 ? ' mês' : ' meses') : '');
}

/** Medidas ao longo do tempo; com a data de nascimento, sobre as curvas da OMS por idade. */
function grafico(titulo, registros, chave, nascimento, semMedidas) {
  var nasc = nascimento ? Date.parse(nascimento) : NaN, comOMS = !isNaN(nasc);
  var pts = registros.filter(function (r) { return r.data && Number(r[chave]) > 0; })
    .map(function (r) {
      var t = Date.parse(r.data);
      return { x: comOMS ? (t - nasc) / 864e5 : t / 864e5, v: Number(r[chave]), d: dataBR(r.data) };
    })
    .filter(function (p) { return !comOMS || p.x >= 0; })
    .sort(function (a, b) { return a.x - b.x; });
  var caixa = el('article', { class: 'item grafico' }, el('h2', {}, titulo));
  if (!pts.length) { caixa.append(el('p', {}, semMedidas || 'Sem medidas registradas.')); return caixa; }

  var x0 = pts[0].x, x1 = pts[pts.length - 1].x, curvas = [];
  if (comOMS) { // janela de pelo menos um ano, com folga de dois meses
    x0 = Math.max(0, x0 - 61); x1 = Math.max(x1 + 61, x0 + 365);
    var idades = [];
    for (var i = 0; i <= 60; i++) idades.push(x0 + (x1 - x0) * i / 60);
    curvas = [-2, 0, 2].map(function (z) {
      return { z: z, pts: idades.map(function (d) { var p = lms(chave, d); return p && { x: d, v: valorEmZ(p, z) }; }).filter(Boolean) };
    }).filter(function (c) { return c.pts.length > 1; });
  }
  var vs = pts.map(function (p) { return p.v; });
  curvas.forEach(function (c) { c.pts.forEach(function (p) { vs.push(p.v); }); });
  var min = Math.min.apply(null, vs), max = Math.max.apply(null, vs);
  var folga = (max - min) * 0.08 || 1, base = Math.max(0, min - folga), topo = max + folga;
  function x(v) { return x1 === x0 ? 180 : 48 + (v - x0) / (x1 - x0) * 244; }
  function y(v) { return 170 - (v - base) / (topo - base) * 150; }
  function num(v) { return String(Math.round(v * 10) / 10).replace('.', ','); }
  function linha(lista, classe) {
    return svg('polyline', { class: classe, points: lista.map(function (p) { return x(p.x) + ',' + y(p.v); }).join(' ') });
  }

  var g = svg('svg', { viewBox: '-28 0 406 200', role: 'img', 'aria-label': titulo + ': ' +
    pts.map(function (p) { return num(p.v) + ' em ' + p.d; }).join('; ') });
  [base, (base + topo) / 2, topo].forEach(function (v) {
    g.append(svg('line', { x1: 40, x2: 292, y1: y(v), y2: y(v), class: 'guia' }),
      svg('text', { x: 36, y: y(v) + 4, 'text-anchor': 'end' }, num(v)));
  });
  curvas.forEach(function (c) {
    var fim = c.pts[c.pts.length - 1];
    g.append(linha(c.pts, c.z ? 'ref' : 'ref mediana'),
      svg('text', { x: x(fim.x) + 3, y: y(fim.v) + 4 }, c.z ? (c.z > 0 ? '+2 DP' : '−2 DP') : 'mediana'));
  });
  g.append(linha(pts, 'curva'));
  pts.forEach(function (p) {
    // um traço mínimo de ponta redonda dá uma bola de 10px na tela, qualquer que seja a largura do gráfico
    var c = svg('path', { class: 'medida', d: 'M' + x(p.x) + ' ' + y(p.v) + 'h.01' });
    c.append(svg('title', {}, num(p.v) + ' em ' + p.d));
    g.append(c);
  });
  var rotulo = function (v, p) { return comOMS ? idadeTexto(v).replace(/ anos?/, 'a').replace(/ (mês|meses)/, 'm').replace(' e ', ' ') : p.d; };
  if (x1 === x0) g.append(svg('text', { x: 180, y: 192, 'text-anchor': 'middle' }, pts[0].d));
  else g.append(svg('text', { x: 48, y: 192 }, rotulo(x0, pts[0])), svg('text', { x: 292, y: 192, 'text-anchor': 'end' }, rotulo(x1, pts[pts.length - 1])));

  var u = pts[pts.length - 1];
  caixa.append(g, el('small', {}, el('strong', {}, 'Última medida: ' + num(u.v) + ' em ' + u.d)));
  if (!comOMS) caixa.append(el('small', {}, 'Para comparar com a OMS, preencha a data de nascimento na ficha fixa.'));
  else {
    var p = lms(chave, u.x);
    if (!p) caixa.append(el('p', { class: 'texto' }, 'Idade fora da faixa da referência da OMS para esta medida.'));
    else {
      var z = escoreZ(p, u.v);
      caixa.append(el('p', { class: 'texto' }, 'Aos ' + idadeTexto(u.x) + ': escore z ' + (z > 0 ? '+' : '') +
        z.toFixed(2).replace('.', ',') + ' (percentil ' + percentil(z) + '). Mediana para a idade: ' + num(p.m) + '.'));
    }
    caixa.append(el('small', {}, 'Referência: OMS, meninos. A interpretação cabe ao pediatra.'));
  }
  return caixa;
}

/** IMC (kg/m²) dos registros que têm peso e altura na mesma data. */
function comIMC(registros) {
  return registros.filter(function (r) { return Number(r.peso) > 0 && Number(r.altura) > 0; })
    .map(function (r) { return { data: r.data, imc: Number(r.peso) / Math.pow(Number(r.altura) / 100, 2) }; });
}

// ----- Ficha de emergência: só leitura, reúne o que importa numa urgência -----
function hojeISO() {
  var d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function telaEmergencia(dados) {
  var hoje = hojeISO();
  function def(tipo) { return sessao.saude.filter(function (d) { return d.tipo === tipo; })[0]; }
  function secao(titulo, itens, desenhar, vazio, rodape) {
    return el('article', { class: 'item rotulos-azuis' }, [el('h2', {}, titulo)].concat(itens.length
      ? itens.map(function (r) { return el('div', { class: 'bloco' }, desenhar(r)); }) : el('p', {}, vazio), rodape || []));
  }
  /** Detalhes do registro com o valor em destaque (22px, negrito) nos campos escolhidos pelo rótulo. */
  function ampliar(tipo, r, escolher) {
    return detalhes(def(tipo), r).map(function (p) {
      var rotulo = p.querySelector && p.querySelector('small');
      if (rotulo && escolher(rotulo.textContent)) p.classList.add('valor-grande');
      return p;
    });
  }
  // depois de salvar ou cancelar, volta para a emergência com os dados atualizados
  async function voltarAqui() {
    var r = await api({ acao: 'listar', card: 'saude' });
    if (r) telaEmergencia(r.dados);
  }
  var editar = sessao.papel === 'admin' && botao('Editar ficha', function () { editarSaude(def('ficha'), dados.ficha[0] || {}, voltarAqui); });
  var emUso = dados.medicamentos.filter(function (m) {
    return (!m.inicio || m.inicio <= hoje) && (!m.fim || m.fim >= hoje);
  });
  // Unimed LF: só aparece com o Code.gs que tem esses campos
  var unimed = def('unimed'), cartaoUnimed = null;
  if (unimed) {
    var editarUnimed = sessao.papel === 'admin' && botao('Editar Unimed LF', function () { editarSaude(unimed, (dados.unimed || [])[0] || {}, voltarAqui); });
    // um risco antes do Tel/SAC e outro depois dele, antes das Informações
    var comRiscos = function (r) {
      return [].concat.apply([], ampliar('unimed', r, function (x) { return x === 'Núm da carteira' || x === 'Tel/SAC'; }).map(function (p) {
        var rotulo = p.querySelector && p.querySelector('small');
        return rotulo && /^(Tel\/SAC|Informações)$/.test(rotulo.textContent) ? [risco(), p] : [p];
      }));
    };
    cartaoUnimed = secao('Unimed LF', dados.unimed || [], comRiscos,
      'Dados da Unimed ainda não preenchidos.', editarUnimed && [risco(), editarUnimed]);
    cartaoUnimed.classList.add('cartao-unimed');
  }
  mostrar([el('div', { class: 'linha' }, [botao('←', function () { telaSaude(); }), el('h1', { class: 'cresce' }, 'Emergência')]),
    // valores maiores da data de nascimento até o Exoma; Observações fica no tamanho normal
    secao('Dados principais', dados.ficha, function (r) { return ampliar('ficha', r, function (rotulo) { return rotulo !== 'Observações'; }); }, 'Ficha fixa ainda não preenchida.', editar && [risco(), editar]),
    cartaoUnimed,
    secao('Alergias', ordenar(def('alergias'), dados.alergias), function (r) { return ampliar('alergias', r, function (x) { return x === 'Agente'; }); }, 'Nenhuma alergia registrada.'),
    secao('Medicamentos em uso', ordenar(def('medicamentos'), emUso), function (r) { return ampliar('medicamentos', r, function (x) { return x === 'Nome'; }); }, 'Nenhum medicamento em uso registrado.'),
    secao('Contatos médicos', ordenar(def('contatos'), dados.contatos), function (r) { return ampliar('contatos', r, function (x) { return x === 'Nome'; }); }, 'Nenhum contato registrado.')]);
}

// ----- Relatórios -----
/**
 * Card de relatório: busca em primeiro lugar, filtros logo abaixo e a lista, do mais recente para o mais antigo.
 * filtros: [{ nome, todos, valor(item) }]; linha(item) devolve { tela, busca: [textos] }.
 */
function cartaoRelatorio(titulo, itens, filtros, linha, vazio) {
  var ordem = itens.slice().sort(function (a, b) { return (b.data || '').localeCompare(a.data || ''); });
  var busca = el('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar em ' + titulo, oninput: desenhar });
  var selecoes = filtros.map(function (f) {
    var opcoes = [];
    ordem.forEach(function (i) { [].concat(f.valor(i) || []).forEach(function (v) { if (v && opcoes.indexOf(v) < 0) opcoes.push(v); }); });
    if (f.nome === 'Ano') opcoes.sort().reverse(); // um item pode valer para vários anos
    if (f.nome === 'Data') opcoes.sort(function (a, b) { return b.split('/').reverse().join('').localeCompare(a.split('/').reverse().join('')); });
    if (f.nome !== 'Ano' && f.nome !== 'Data') opcoes.sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
    return el('select', { 'aria-label': 'Filtrar por ' + f.nome.toLowerCase(), onchange: desenhar },
      [el('option', { value: '' }, f.todos)].concat(opcoes.map(function (o) { return el('option', { value: o }, o); })));
  });
  var cabeca = el('h2', { class: 'contagem' }, titulo), lista = el('div', { class: 'lista' });
  function desenhar() {
    var q = semAcento(busca.value);
    var achados = ordem.filter(function (i) {
      return filtros.every(function (f, n) { return !selecoes[n].value || [].concat(f.valor(i)).indexOf(selecoes[n].value) >= 0; });
    }).map(function (i) { var l = linha(i); return { tela: l.tela, texto: semAcento([i.data ? dataBR(i.data) : ''].concat(l.busca).join(' ')) }; })
      .filter(function (l) { return l.texto.indexOf(q) >= 0; });
    cabeca.textContent = titulo + ' (' + achados.length + ')';
    lista.replaceChildren.apply(lista, achados.length ? achados.map(function (l) { return l.tela; })
      : [el('p', {}, ordem.length ? 'Nada encontrado.' : vazio || 'Nenhum registro.')]);
  }
  desenhar();
  return el('article', { class: 'item' }, [busca].concat(selecoes, cabeca, risco(), lista));
}
var FILTRO_ANO = { nome: 'Ano', todos: 'Todos os anos', valor: function (r) { return (r.data || '').slice(0, 4); } };

/** Lista simples: data e o campo pedido (e, se houver, um segundo). */
function listaDesdeOInicio(titulo, itens, campo, filtros, extra) {
  return cartaoRelatorio(titulo, itens || [], filtros, function (r) {
    return { busca: [r[campo], extra && r[extra], r.nome, r.exame], tela: el('div', { class: 'nota' }, [el('small', {}, r.data ? dataBR(r.data) : 'Sem data'),
      el('p', { class: 'texto forte' }, r[campo] || 'Não informado'), extra && el('p', { class: 'texto' }, r[extra] || 'Especialidade não informada')].filter(Boolean)) };
  });
}
function relatorioOcorrencias(itens) {
  var porData = { nome: 'Data', todos: 'Todas as datas', valor: function (r) { return r.data ? dataBR(r.data) : ''; } };
  return cartaoRelatorio('Ocorrências encontradas', itens, [porData], function (r) {
    return { busca: [(r.ocorrencia || '').replace(/\*\*/g, '')], tela: el('div', { class: 'nota' }, [
      el('small', {}, (r.data ? dataBR(r.data) : 'Sem data') + (r.hora ? ' - ' + r.hora : '')), formatado(r.ocorrencia || '')]) };
  }, 'Nenhuma ocorrência registrada.');
}
function relatorioMedicamentos(itens) {
  // os mesmos registros da tela Medicamentos; a lista segue a data de início
  var lista = itens.map(function (r) { return { data: r.inicio, nome: r.nome, fim: r.fim, continuo: Boolean(r.inicio && !r.fim) }; });
  // vale para todos os anos em que esteve em uso; o contínuo segue até o ano atual
  var porAno = { nome: 'Ano', todos: 'Todos os anos', valor: function (r) {
    if (!r.data) return [];
    var anos = [], ultimo = Number((r.fim || hojeISO()).slice(0, 4));
    for (var a = Number(r.data.slice(0, 4)); a <= ultimo; a++) anos.push(String(a));
    return anos.length ? anos : [r.data.slice(0, 4)];
  } };
  var porData = { nome: 'Data', todos: 'Todas as datas', valor: function (r) { return [r.data, r.fim].filter(Boolean).map(dataBR); } };
  return cartaoRelatorio('Medicamentos', lista, [porAno, porData], function (r) {
    var fim = r.fim ? dataBR(r.fim) : r.continuo ? 'uso contínuo' : 'não informado';
    return { busca: [r.nome, fim], tela: el('div', { class: 'nota' }, [el('p', { class: 'texto forte' }, r.nome || 'Não informado'),
      el('p', { class: 'texto' }, 'Início: ' + (r.data ? dataBR(r.data) : 'não informado')),
      el('p', { class: 'texto' }, 'Fim: ' + fim)]) };
  }, 'Nenhum medicamento registrado.');
}
var RELATORIOS = [
  { id: 'consultas', nome: 'Consultas', desenhar: function (d) { return listaDesdeOInicio('Data, profissional e especialidade', d.consultas, 'profissional', [FILTRO_ANO,
    { nome: 'Especialidade', todos: 'Todas as especialidades', valor: function (r) { return r.especialidade; } }], 'especialidade'); } },
  { id: 'exames', nome: 'Exames', desenhar: function (d) { return listaDesdeOInicio('Data e clínica ou laboratório', d.exames, 'clinica', [FILTRO_ANO,
    { nome: 'Tipo', todos: 'Todos os tipos', valor: function (r) { return r.exame; } }]); } },
  { id: 'ocorrencias', nome: 'Ocorrências', desenhar: function (d) { return relatorioOcorrencias(d.ocorrencias || []); } },
  { id: 'medicamentos', nome: 'Medicamentos', desenhar: function (d) { return relatorioMedicamentos(d.medicamentos || []); } },
  { id: 'vacinas', nome: 'Vacinas', desenhar: function (d) { return listaDesdeOInicio('Data e vacina', (d.vacinas || []).filter(function (r) { return r.situacao !== 'PENDENTE'; }), 'vacina', []); } },
  { id: 'peso', nome: 'Peso (kg)', desenhar: function (d) { return grafico('Peso (kg)', d.crescimento, 'peso', (d.ficha[0] || {}).nascimento); } },
  { id: 'altura', nome: 'Altura (cm)', desenhar: function (d) { return grafico('Altura (cm)', d.crescimento, 'altura', (d.ficha[0] || {}).nascimento); } },
  { id: 'imc', nome: 'IMC por idade', desenhar: function (d) {
    return grafico('IMC por idade (kg/m²)', comIMC(d.crescimento), 'imc', (d.ficha[0] || {}).nascimento, 'Para o IMC, registre peso e altura na mesma data.'); } },
  { id: 'internacoes', nome: 'Internações', desenhar: function (d) { return listaDesdeOInicio('Data e local', d.internacoes, 'local', []); } },
  { id: 'especialidades', nome: 'Especialidades', titulo: 'Especialidades mais utilizadas', desenhar: function (d) { return quadroEspecialidades(d.consultas); } },
  { id: 'notas', nome: 'Notas fiscais', desenhar: function (d) { return quadroNotas(d); } }
];

/** Sem tipo: ficha fixa, subcards e busca em tudo. Com tipo: lista daquele assunto. */
async function telaSaude(tipo, naLixeira) {
  // navegando entre as subseções, reaproveita por até 1 minuto a última lista, sem ir ao servidor
  var resp = !naLixeira && memoSaude && memoSaude.token === sessao.token && Date.now() - memoSaude.quando < 60000 && memoSaude.resp;
  if (!resp) {
    resp = await api({ acao: naLixeira ? 'lixeira' : 'listar', card: 'saude' });
    if (!resp) return;
    if (!naLixeira) memoSaude = { token: sessao.token, quando: Date.now(), resp: resp };
  }
  var admin = sessao.papel === 'admin', dados = resp.dados;
  // Vacinas tem tela própria (vacinas.js); só o histórico segue a lista comum
  var vacinas = tipo === 'vacinas' && !naLixeira && sessao.saude.filter(function (d) { return d.tipo === 'vacinas'; })[0];
  if (vacinas) return telaVacinas(vacinas, dados);
  var tipos = sessao.saude.filter(function (d) { return d.tipo !== 'ficha' && d.tipo !== 'unimed'; });
  var def = tipos.filter(function (d) { return d.tipo === tipo; })[0];
  var consultas = tipos.filter(function (d) { return d.tipo === 'consultas'; })[0];
  // só existe com o Code.gs que tem a marcação de resolvido
  var temPendencias = consultas && consultas.campos.some(function (c) { return c[2] === 'check'; });
  var verPendencias = tipo === 'pendencias';
  var relatorio = /^rel:/.test(tipo || '') && RELATORIOS.filter(function (x) { return x.id === tipo.slice(4); })[0]; // um relatório aberto
  var verRelatorios = tipo === 'relatorios' || Boolean(relatorio);
  var nome = relatorio ? relatorio.titulo || relatorio.nome : verRelatorios ? 'Relatórios' : verPendencias ? 'Pendências' : def ? def.nome : 'Saúde';
  var rotulo = 'Buscar em ' + nome;
  var lista = el('div', { class: 'lista' });
  var busca = el('input', { type: 'search', placeholder: rotulo, 'aria-label': rotulo, oninput: desenhar });

  function achados(d, comTipo) {
    return dados[d.tipo].slice().reverse().filter(function (r) { return combina(d, r, busca.value); })
      .map(function (r) { return registro(d, r, naLixeira, comTipo); });
  }
  function desenhar() {
    var partes;
    if (relatorio) {
      partes = [relatorio.desenhar(dados)];
    } else if (verRelatorios) {
      // o menu: um card por relatório, que abre em tela própria
      partes = [el('div', { class: 'grade sub' }, RELATORIOS.map(function (x) {
        return el('button', { type: 'button', onclick: function () { telaSaude('rel:' + x.id); } }, [el('span', {}, x.nome)]);
      }))];
    } else if (verPendencias) {
      partes = pendentes(dados.consultas).reverse().filter(function (r) { return combina(consultas, r, busca.value); })
        .map(function (r) { return pendencia(consultas, r); });
      if (!partes.length) partes = [el('p', {}, busca.value ? 'Nada encontrado.' : 'Nenhuma pendência.')];
    } else if (def || naLixeira || busca.value) {
      partes = def ? achados(def) : [].concat.apply([], tipos.map(function (d) { return achados(d, true); }));
      if (!partes.length) partes = [el('p', {}, busca.value ? 'Nada encontrado.' : (naLixeira ? 'O histórico está vazio.' : 'Nenhum registro.'))];
    } else {
      // nos cards, Internações e Crescimento trocam de lugar em relação à ordem do servidor
      var ordem = tipos.filter(function (d) { return d.tipo !== 'ocorrencias'; }), i = ordem.findIndex(function (d) { return d.tipo === 'internacoes'; }),
        j = ordem.findIndex(function (d) { return d.tipo === 'crescimento'; });
      if (i >= 0 && j >= 0) { var troca = ordem[i]; ordem[i] = ordem[j]; ordem[j] = troca; }
      partes = [el('div', { class: 'grade sub' }, ordem.map(function (d) {
          var n = dados[d.tipo].length;
          return el('button', { type: 'button', onclick: function () { telaSaude(d.tipo); } },
            [el('span', {}, d.nome), el('small', {}, n + (n === 1 ? ' registro' : ' registros'))]);
        }))];
      if (temPendencias) {
        var p = pendentes(dados.consultas).length;
        partes[partes.length - 1].append(el('button', { type: 'button', onclick: function () { telaSaude('pendencias'); } },
          [el('span', {}, 'Pendências'), el('small', {}, p + (p === 1 ? ' pendência' : ' pendências'))]));
        // Pendências ocupa o lugar do PIX, que passa a vir depois
        var cards = partes[partes.length - 1], pix = cards.children[ordem.findIndex(function (d) { return d.tipo === 'pix'; })];
        if (pix) cards.insertBefore(cards.lastChild, pix);
      }
      partes[partes.length - 1].append(el('button', { type: 'button', onclick: function () { telaSaude('relatorios'); } },
        [el('span', {}, 'Relatórios'), el('small', {}, 'Listas e gráficos')]));
      // na mesma grade dos demais, para o espaçamento ser um só
      partes[0].classList.add('afastada-da-busca');
      partes[0].prepend(botao('Ficha de emergência', function () { telaEmergencia(dados); }, 'emergencia'),
        el('button', { type: 'button', onclick: function () {
          if (tipos.some(function (d) { return d.tipo === 'ocorrencias'; })) telaSaude('ocorrencias');
          else avisar('Para usar as Ocorrências, atualize o Code.gs e implante uma nova versão.');
        } }, [el('span', {}, 'Ocorrências')]));
    }
    if (tipo === 'crescimento' && !naLixeira && !busca.value) {
      var nasc = (dados.ficha[0] || {}).nascimento;
      partes = [grafico('Peso (kg)', dados.crescimento, 'peso', nasc), grafico('Altura (cm)', dados.crescimento, 'altura', nasc),
        grafico('IMC por idade (kg/m²)', comIMC(dados.crescimento), 'imc', nasc, 'Para o IMC, registre peso e altura na mesma data.')].concat(partes);
    }
    lista.replaceChildren.apply(lista, partes);
  }
  desenhar();
  var titulo = nome + (naLixeira ? ' (histórico)' : '');
  mostrar([el('div', { class: 'linha' }, [botao('←', function () {
    if (naLixeira) telaSaude(tipo); else if (relatorio) telaSaude('relatorios'); else if (def || verPendencias || verRelatorios) telaSaude(); else telaInicio();
  }), !tipo && iconeSecao('saude'), el('h1', { class: 'cresce' }, titulo)].filter(Boolean)),
  tipo === 'ocorrencias' && el('p', { class: 'texto forte' }, 'Registro de ocorrências de saúde'), !verRelatorios && busca,
  // na tela inicial da Saúde não há ícones; o histórico geral segue disponível em telaSaude(null, true)
  def && admin && !naLixeira && rodapeLista(botao(def.tipo === 'ocorrencias' ? 'Registrar ocorrência' : '+ Novo registro', function () { editarSaude(def, {}); }, 'principal'),
    botao('Histórico', function () { telaSaude(tipo, true); })), lista]);
}

// Fora do app: card protegido é fechado
document.addEventListener('visibilitychange', function () {
  if (document.hidden) { saiuEm = Date.now(); return; }
  // quem está preenchendo um formulário tem 5 minutos, para consultar um papel ou copiar um link
  var limite = document.querySelector('[data-edicao]') ? 5 * 60000 : 60000;
  if (sessao && cardAberto && sessao.protegidos.indexOf(cardAberto) >= 0 && Date.now() - saiuEm > limite) telaInicio();
});
// Sem toque por 5 minutos, o card protegido fecha
['pointerdown', 'keydown', 'input'].forEach(function (tipo) {
  document.addEventListener(tipo, function () {
    toque = Date.now();
    // quem está digitando um texto longo mantém a sessão viva no servidor
    if (sessao && cardAberto && document.querySelector('[data-edicao]') && Date.now() - contato > 120000) {
      api({ acao: 'manter', card: cardAberto }, true);
    }
  });
});
setInterval(function () {
  if (sessao && cardAberto && sessao.protegidos.indexOf(cardAberto) >= 0 && !document.querySelector('[data-edicao]') &&
      Date.now() - toque > 5 * 60000) telaInicio();
}, 5000);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
telaEntrada();
