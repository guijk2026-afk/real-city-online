// contas e sessões: senha com scrypt + sal; o token é guardado só como hash
const crypto = require('crypto'), store = require('./store');
const hash = t => crypto.createHash('sha256').update(t).digest('hex');
const scrypt = (s, sal) => new Promise((ok, no) => crypto.scrypt(s, sal, 32, (e, k) => e ? no(e) : ok(k)));
const sessoes = new Map(), tentativas = new Map(), LIMITE = +process.env.LIMITE_LOGIN || 10;
setInterval(() => tentativas.clear(), 60000).unref();
function abrir(nome) { const token = crypto.randomBytes(32).toString('hex'), c = store.ler(nome); c.sessao = { h: hash(token), ate: Date.now() + 7 * 864e5 }; store.salvar(nome, c); sessoes.set(c.sessao.h, nome); return { token, nome, dados: c.jogo }; }
async function entrar({ nome, senha }, ip, novo) {
  tentativas.set(ip, (tentativas.get(ip) || 0) + 1);
  if (tentativas.get(ip) > LIMITE) throw Error('Muitas tentativas. Aguarde um minuto.');
  if (!/^[\wÀ-ú]{3,16}$/.test(nome || '') || typeof senha !== 'string' || senha.length < 6 || senha.length > 72) throw Error('Nome (3 a 16 letras) ou senha (mínimo 6) inválidos.');
  const id = nome.toLowerCase();
  if (novo) {
    const sal = crypto.randomBytes(16).toString('hex'), senhaH = (await scrypt(senha, sal)).toString('hex');
    if (store.ler(id)) throw Error('Esse nome já existe.');
    store.salvar(id, { nome, sal, senha: senhaH, amigos: [], jogo: null });
  } else { const c = store.ler(id); if (!c || !crypto.timingSafeEqual(await scrypt(senha, c.sal), Buffer.from(c.senha, 'hex'))) throw Error('Nome ou senha incorretos.'); }
  return abrir(id);
}
function validar(token) { const h = hash(String(token)); let n = sessoes.get(h); const c = n && store.ler(n); if (c && c.sessao && c.sessao.h === h && c.sessao.ate > Date.now()) return n; return null; }
function restaurar(token) { const h = hash(String(token)); const n = validar(token); if (n) return n; return null; }
function sair(token) { const n = validar(token); if (n) { const c = store.ler(n); c.sessao = null; store.salvar(n, c); } }
module.exports = { entrar, validar: restaurar, sair, indexar: (h, n) => sessoes.set(h, n) };
