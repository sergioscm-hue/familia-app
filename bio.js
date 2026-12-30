'use strict';
/**
 * Abertura dos cards pela biometria do aparelho (WebAuthn + extensão PRF).
 * A senha dos cards fica cifrada (AES-GCM) no celular; a chave só existe depois que o
 * aparelho confirma a identidade de quem está com ele. O servidor não muda.
 */
var Bio = (function () {
  function chave(u) { return 'bio:' + u; }
  function b64(b) { return btoa(String.fromCharCode.apply(null, new Uint8Array(b))); }
  function bin(t) { return Uint8Array.from(atob(t), function (c) { return c.charCodeAt(0); }); }
  function acaso(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function lido(u) { try { return JSON.parse(localStorage.getItem(chave(u))); } catch (e) { return null; } }
  function primeiro(cred) {
    var r = cred.getClientExtensionResults().prf;
    return r && r.results && r.results.first;
  }
  async function aes(segredo, uso) {
    var h = await crypto.subtle.digest('SHA-256', segredo);
    return crypto.subtle.importKey('raw', h, 'AES-GCM', false, [uso]);
  }
  async function pedir(id, sal) {
    var cred = await navigator.credentials.get({ publicKey: {
      challenge: acaso(32), allowCredentials: [{ type: 'public-key', id: id }],
      userVerification: 'required', extensions: { prf: { eval: { first: sal } } } } });
    var s = primeiro(cred);
    if (!s) throw new Error('sem_prf');
    return s;
  }
  return {
    disponivel: async function () {
      try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; }
    },
    ativa: function (u) { return Boolean(lido(u)); },
    remover: function (u) { localStorage.removeItem(chave(u)); },
    ativar: async function (u, senha) {
      var sal = acaso(32);
      var cred = await navigator.credentials.create({ publicKey: {
        challenge: acaso(32), rp: { name: 'Família' },
        // id fixo por usuário: reativar substitui a chave anterior em vez de acumular
        user: { id: new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('familia:' + u))), name: u, displayName: u },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
        extensions: { prf: { eval: { first: sal } } } } });
      var ext = cred.getClientExtensionResults().prf;
      // alguns aparelhos só entregam o segredo numa segunda confirmação
      var segredo = primeiro(cred);
      if (!segredo) {
        if (!ext || !ext.enabled) throw new Error('sem_prf');
        segredo = await pedir(cred.rawId, sal);
      }
      var iv = acaso(12);
      var cifra = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, await aes(segredo, 'encrypt'), new TextEncoder().encode(senha));
      localStorage.setItem(chave(u), JSON.stringify({ id: b64(cred.rawId), sal: b64(sal), iv: b64(iv), cifra: b64(cifra) }));
    },
    senha: async function (u) {
      var g = lido(u), segredo = await pedir(bin(g.id), bin(g.sal));
      var claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bin(g.iv) }, await aes(segredo, 'decrypt'), bin(g.cifra));
      return new TextDecoder().decode(claro);
    }
  };
})();
