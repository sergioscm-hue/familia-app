// Guarda só a "casca" do app. Respostas com dados (POST) nunca são armazenadas.
var CACHE = 'casca-v69';
var ARQUIVOS = ['./', 'index.html', 'app.css', 'app.js', 'oms.js', 'agenda.js', 'calendario.js', 'bio.js', 'manifest.webmanifest', 'icon-a-192.png', 'icon-a-512.png', 'icons/documentos.png', 'icons/saude.png', 'icons/escola.png', 'icons/contatos.png', 'icons/rotina.png', 'icons/anotacoes.png', 'icons/whatsapp.png', 'icons/botao-registrar.png', 'icons/botao-editar.png', 'icons/botao-delete.png', 'icons/botao-lixeira.png', 'icons/botao-visualizar.png', 'icons/botao-salvar.png', 'icons/botao-voltar.png', 'icons/botao-historico.png', 'icons/botao-sair.png', 'icons/botao-fotos.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ARQUIVOS); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // rede primeiro, para que atualizações cheguem sem demora
  e.respondWith(fetch(e.request).catch(function () { return caches.match(e.request); }));
});
