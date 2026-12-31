/** Notificações no celular (Firebase Cloud Messaging). Sem PUSH_CONFIG em config.js, nada aparece. */
var CHAVE_AVISO = 'aviso-token';

function tokenAviso() { try { return localStorage.getItem(CHAVE_AVISO) || ''; } catch (e) { return ''; } }
function guardarAviso(t) { try { t ? localStorage.setItem(CHAVE_AVISO, t) : localStorage.removeItem(CHAVE_AVISO); } catch (e) {} }

/** O aparelho aceita avisos, o app foi configurado e o servidor tem a chave. */
function avisosPossiveis() {
  return Boolean(window.PUSH_CONFIG && sessao && sessao.avisos &&
    'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator);
}

function avisosLigados() { return Boolean(tokenAviso()) && window.Notification && Notification.permission === 'granted'; }

var firebasePronto = null;
/** As bibliotecas do Firebase vêm junto com o app e só são carregadas quando usadas. */
function mensageiro() {
  function carregar(src) {
    return new Promise(function (ok, falha) {
      var s = el('script', { src: src });
      s.addEventListener('load', ok); s.addEventListener('error', falha);
      document.head.append(s);
    });
  }
  if (!firebasePronto) firebasePronto = carregar('vendor/firebase-app-compat.js')
    .then(function () { return carregar('vendor/firebase-messaging-compat.js'); })
    .then(function () { window.firebase.initializeApp(window.PUSH_CONFIG); return window.firebase.messaging(); })
    .catch(function (e) { firebasePronto = null; throw e; });
  return firebasePronto;
}

async function registrarAviso() {
  var m = await mensageiro(), reg = await navigator.serviceWorker.ready;
  var token = await m.getToken({ vapidKey: window.PUSH_CONFIG.vapidKey, serviceWorkerRegistration: reg });
  if (!token || !await api({ acao: 'ligar', card: 'avisos', token_push: token })) return false;
  guardarAviso(token);
  return true;
}

/** Ao entrar: o Firebase pode ter trocado o identificador deste aparelho. */
function renovarAviso() {
  if (avisosPossiveis() && avisosLigados()) registrarAviso().catch(function () {});
}

async function alternarAvisos() {
  if (avisosLigados()) {
    if (!confirm('Desligar as notificações neste aparelho?')) return;
    if (!await api({ acao: 'desligar', card: 'avisos', token_push: tokenAviso() })) return;
    guardarAviso('');
    telaInicio(); return avisar('Notificações desligadas neste aparelho.');
  }
  // o pedido de permissão precisa partir direto do toque
  var permissao = await Notification.requestPermission();
  if (permissao !== 'granted') return avisar('Permita as notificações deste app nas configurações do celular.');
  var ok = false;
  try { ok = await registrarAviso(); } catch (e) {}
  if (!sessao) return;
  telaInicio();
  avisar(ok ? 'Notificações ligadas neste aparelho.' : 'Não foi possível ligar as notificações.');
}

function botaoAvisos() {
  if (!avisosPossiveis()) return false;
  var ligados = avisosLigados();
  return botao(ligados ? 'Notificações ligadas' : 'Notificações desligadas', alternarAvisos, ligados ? '' : 'apagado');
}
