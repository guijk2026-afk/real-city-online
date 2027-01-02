const http = require('http'), fs = require('fs'), path = require('path');
const aceitar = require('./ws'), auth = require('./auth'), sala = require('./sala'), store = require('./store');
const publico = __dirname;
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
let msgs = 0, cpuAntes = process.cpuUsage(), cpu = 0;
const servidor = http.createServer((req, res) => {
  // Permite que o jogo, mesmo hospedado em outro endereço, consulte a API.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  const json = (s, o) => { res.writeHead(s, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
  const url = req.url.split('?')[0];
  if (url === '/api/status') return json(200, { online: sala.total(), max: sala.MAX, nomes: sala.nomes(), cpu, ramMB: Math.round(process.memoryUsage().rss / 1e6), msgsPorSegundo: msgs });
  if (req.method === 'POST' && url.startsWith('/api/')) {
    let corpo = '';
    req.on('data', d => { corpo += d; if (corpo.length > 2000) req.destroy(); });
    return req.on('end', async () => {
      try {
        const d = JSON.parse(corpo), ip = req.socket.remoteAddress;
        if (url === '/api/sair') { auth.sair(d.token); return json(200, {}); }
        json(200, await auth.entrar(d, ip, url === '/api/registrar'));
      } catch (e) { json(400, { erro: e.message }); }
    });
  }
  const nome = url === '/' ? 'index.html' : path.basename(url);
  fs.readFile(path.join(publico, nome), (e, d) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': tipos[path.extname(nome)] || 'application/octet-stream' });
    res.end(d);
  });
});
servidor.on('upgrade', (req, socket) => {
  if (!req.headers['sec-websocket-key']) return socket.destroy();
  let j = null, conta = 0, janela = Date.now();
  const prazo = setTimeout(() => socket.destroy(), 8000);
  const ws = aceitar(req, socket, m => {
    msgs++;
    if (Date.now() - janela > 1000) { janela = Date.now(); conta = 0; }
    if (++conta > 40) return;
    if (j) return sala.mensagem(j, m);
    const nome = m.t === 'auth' && auth.validar(m.token);
    if (!nome) { ws.enviar({ t: 'fora', m: 'Sessão expirada.' }); return ws.fechar(); }
    clearTimeout(prazo); j = sala.entrar(ws, nome);
  }, () => { clearTimeout(prazo); if (j) sala.remover(j); });
});
let acum = 0;
store.iniciar().then(() => {
  setInterval(sala.tique, 1000 / 12);
  setInterval(() => {
    const u = process.cpuUsage(cpuAntes); cpuAntes = process.cpuUsage();
    cpu = Math.round((u.user + u.system) / 1e4); acum = msgs; msgs = 0;
  }, 1000);
  setInterval(() => sala.total() && console.log(`online ${sala.total()} | cpu ${cpu}% | ram ${Math.round(process.memoryUsage().rss / 1e6)} MB | msg/s ${acum}`), 30000);
  servidor.listen(process.env.PORT || 2567, () => console.log('Real City Online na porta ' + (process.env.PORT || 2567)));
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await store.gravar(); process.exit(0); });
