// a cidade compartilhada: jogadores, veículos, chat, amigos e economia
const store = require('./store');
const MAX = 100, ALCANCE = 220, jogadores = new Map(), veiculos = new Map();
let prox = 1, proxV = 1;
const perto = (a, b, d) => Math.hypot(a.x - b.x, a.z - b.z) <= d;
const todos = o => jogadores.forEach(j => j.ws.enviar(o));
const lista = () => todos({ t: 'lista', p: [...jogadores.values()].map(j => [j.id, j.nome, j.look]) });
const num = (v, lim = 2000) => Number.isFinite(v) ? Math.max(-lim, Math.min(lim, Math.round(v * 100) / 100)) : 0;
const achar = nome => [...jogadores.values()].find(j => j.chave === String(nome).toLowerCase());
function limpaLook(l = {}) { const o = {}; for (const k of ['st', 'skin', 'fem', 'body', 'cut', 'beard', 'c1', 'c2', 'tat']) o[k] = num(l[k], 0xffffff); o.st = Math.abs(o.st) % 35; o.cut = Math.abs(o.cut) % 12; o.beard = Math.abs(o.beard) % 4; o.fem = o.fem ? 1 : 0; o.body = Math.abs(o.body) % 6; return o; }
function entrar(ws, chave) {
  const velho = achar(chave); if (velho) { velho.ws.enviar({ t: 'fora', m: 'Sua conta entrou em outro aparelho.' }); remover(velho); velho.ws.fechar(); }
  if (jogadores.size >= MAX) { ws.enviar({ t: 'fora', m: 'Servidor cheio.' }); return null; }
  const c = store.ler(chave), j = { id: prox++, ws, chave, nome: c.nome, x: num(c.jogo?.x), y: 0, z: num(c.jogo?.z), h: 0, v: 0, f: 0, look: limpaLook(), ultimo: 0, salto: 0, fala: 0, ganho: 0, janela: Date.now() };
  jogadores.set(j.id, j);
  ws.enviar({ t: 'oi', id: j.id, amigos: c.amigos }); lista(); return j;
}
function soltar(j) { const v = veiculos.get(j.v); if (v && v.motorista === j.id) { v.motorista = 0; v.s = 0; v.livre = Date.now(); } j.v = 0; }
function remover(j) { if (!jogadores.delete(j.id)) return; soltar(j); lista(); }
function mover(j, m) {
  const agora = Date.now(), x = num(m.x), z = num(m.z), dt = Math.max(0.05, (agora - j.ultimo) / 1000);
  // movimento impossível: só aceito um salto a cada 5 s (hospital, prisão, interiores)
  if (j.ultimo && Math.hypot(x - j.x, z - j.z) > (j.v ? 110 : 22) * dt + 4) {
    if (agora - j.salto < 5000) return j.ws.enviar({ t: 'corrige', x: j.x, z: j.z });
    j.salto = agora;
  }
  Object.assign(j, { x, z, y: num(m.y, 200), h: num(m.h, 1e4), f: m.f & 7, ultimo: agora });
  const v = veiculos.get(j.v);
  if (v && v.motorista === j.id) Object.assign(v, { x, z, y: j.y, h: num(m.vh, 1e4), s: num(m.s, 90) });
}
function embarcar(j, m) {
  soltar(j);
  let v = veiculos.get(m.vid);
  if (v) { if (v.motorista || !perto(j, v, 16)) return j.ws.enviar({ t: 'negado', m: 'Veículo ocupado ou longe.' }); }
  else {
    if (!/^[a-z]{2,14}$/.test(m.k || '') || veiculos.size >= 300) return j.ws.enviar({ t: 'negado', m: 'Veículo inválido.' });
    v = { id: proxV++, k: m.k, c: num(m.c, 0xffffff), x: j.x, y: j.y, z: j.z, h: num(m.h, 1e4), s: 0, carona: 0 }; veiculos.set(v.id, v);
  }
  v.motorista = j.id; j.v = v.id; j.ws.enviar({ t: 'vid', vid: v.id });
}
function chat(j, m) {
  const agora = Date.now(), texto = String(m.m || '').trim().slice(0, 160);
  if (!texto || agora - j.fala < 700) return; j.fala = agora;
  const adm = (process.env.ADMIN || '').toLowerCase() === j.chave;
  if (adm && texto.startsWith('/expulsar ')) { const a = achar(texto.slice(10)); if (a) { a.ws.enviar({ t: 'fora', m: 'Você foi expulso.' }); remover(a); a.ws.fechar(); } return; }
  const msg = { t: 'chat', de: j.nome, c: m.c, m: texto };
  if (m.c === 'privado') { const a = achar(m.para); if (!a) return j.ws.enviar({ t: 'aviso', m: 'Jogador não está online.' }); a.ws.enviar(msg); j.ws.enviar(msg); }
  else if (m.c === 'perto') jogadores.forEach(o => { if (perto(o, j, 30)) o.ws.enviar(msg); });
  else todos({ ...msg, c: 'global' });
}
function social(j, m) {
  const a = achar(m.para); if (!a || a === j) return j.ws.enviar({ t: 'aviso', m: 'Jogador não encontrado.' });
  if (m.t === 'convite') return a.ws.enviar({ t: 'convite', de: j.nome, x: j.x, z: j.z });
  if (m.t === 'amigo') { a.pedidos = a.pedidos || new Set(); a.pedidos.add(j.chave); return a.ws.enviar({ t: 'pedido', de: j.nome }); }
  if (!j.pedidos?.delete(a.chave)) return;
  for (const [p, q] of [[j, a], [a, j]]) { const c = store.ler(p.chave); if (!c.amigos.includes(q.nome)) c.amigos.push(q.nome); store.salvar(p.chave, c); p.ws.enviar({ t: 'amigos', l: c.amigos }); }
}
// economia: o servidor limita quanto o dinheiro pode crescer por minuto
function salvar(j, d) {
  if (!d || typeof d !== 'object' || JSON.stringify(d).length > 20000) return;
  const c = store.ler(j.chave), antes = c.jogo ? c.jogo.money + (c.jogo.banco || 0) : 1500;
  if (Date.now() - j.janela > 60000) { j.janela = Date.now(); j.ganho = 0; }
  const total = num(d.money, 1e9) + num(d.banco || 0, 1e9), mais = total - antes;
  if (mais > 0) { if (j.ganho + mais > 40000) { d.money = c.jogo ? c.jogo.money : 1500; d.banco = c.jogo ? c.jogo.banco : 0; j.ws.enviar({ t: 'dinheiro', money: d.money, banco: d.banco }); } else j.ganho += mais; }
  c.jogo = d; store.salvar(j.chave, c);
}
function mensagem(j, m) {
  if (m.t === 'm') mover(j, m); else if (m.t === 'entrar') embarcar(j, m); else if (m.t === 'sair') soltar(j);
  else if (m.t === 'look') { j.look = limpaLook(m.look); lista(); } else if (m.t === 'chat') chat(j, m);
  else if (['amigo', 'aceitar', 'convite'].includes(m.t)) social(j, m); else if (m.t === 'salvar') salvar(j, m.d);
  else if (m.t === 'ping') j.ws.enviar({ t: 'pong', n: m.n });
}
// 12 vezes por segundo, cada um recebe só o que está por perto
function tique() {
  const agora = Date.now();
  veiculos.forEach(v => { if (!v.motorista && agora - v.livre > 300000) veiculos.delete(v.id); });
  jogadores.forEach(j => j.ws.enviar({ t: 's',
    p: [...jogadores.values()].filter(o => o !== j && perto(o, j, ALCANCE)).map(o => [o.id, o.x, o.y, o.z, o.h, o.v, o.f]),
    v: [...veiculos.values()].filter(v => v.motorista !== j.id && perto(v, j, ALCANCE)).map(v => [v.id, v.k, v.c, v.x, v.y, v.z, v.h, v.s, v.motorista]) }));
}
module.exports = { entrar, remover, mensagem, tique, total: () => jogadores.size, nomes: () => [...jogadores.values()].map(j => j.nome), MAX };
