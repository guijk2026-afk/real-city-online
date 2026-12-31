// cliente online: login, outros jogadores, veículos, chat e amigos
(() => {
  const ler = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  let token = ler('vco-token'), meuNome = ler('vco-nome'), ws, meuId = 0, amigos = [], espera = 1000, carroAntes = null, canal = 'global', carona = null, ping = 0;
  const remotos = new Map(), frota = new Map(), fichas = new Map();
  const el = (tag, pai, css, texto) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (texto) e.textContent = texto; (pai || document.body).append(e); return e; };
  const vidro = 'background:#101a2ed9;color:#fff;border:1px solid #ffffff22;border-radius:12px;font:600 14px Rajdhani,sans-serif;';
  async function api(rota, corpo) { const r = await fetch('/api/' + rota, { method: 'POST', body: JSON.stringify(corpo) }), d = await r.json(); if (!r.ok) throw Error(d.erro); return d; }
  function telaLogin(aviso) {
    const t = el('div', null, 'position:fixed;inset:0;z-index:50;overflow:auto;background:linear-gradient(110deg,#1c2740 0,#22385cf2 45%,#ff3d81aa);color:#fff;font:600 15px Rajdhani,sans-serif;padding:7vh 8vw');
    const c = el('div', t, 'max-width:300px');
    el('div', c, 'font:400 42px Bungee,sans-serif;line-height:1;color:#ffd166', 'VICE CITY LIFE'); el('div', c, 'letter-spacing:3px;margin:6px 0 4px', 'ONLINE');
    const status = el('div', c, 'margin-bottom:22px;opacity:.85', 'Consultando o servidor...'), lista = el('div', c, 'font-size:12px;opacity:.7');
    fetch('/api/status').then(r => r.json()).then(d => { status.textContent = `● Servidor no ar · ${d.online}/${d.max} jogadores`; lista.textContent = d.nomes.join(', '); }).catch(() => status.textContent = '● Servidor fora do ar');
    const campo = (p, tipo) => { const i = el('input', c, vidro + 'display:block;width:100%;box-sizing:border-box;padding:13px;margin:8px 0'); i.placeholder = p; i.type = tipo; return i; };
    const nome = campo('Nome de jogador', 'text'), senha = campo('Senha', 'password'), erro = el('div', c, 'color:#ffb4b4;min-height:20px', aviso || '');
    const botao = (texto, rota, cor) => el('button', c, `width:48%;margin-right:2%;padding:13px;border:0;border-radius:10px;color:#fff;font:700 14px Rajdhani,sans-serif;background:${cor}`, texto).onclick = async () => {
      try {
        const d = await api(rota, { nome: nome.value.trim(), senha: senha.value });
        localStorage.setItem('vco-token', d.token); localStorage.setItem('vco-nome', nome.value.trim());
        if (d.dados) localStorage.setItem('vcl', JSON.stringify(d.dados)); else { localStorage.removeItem('vcl'); localStorage.setItem('vco-novo', '1'); }
        clearInterval(auto); location.reload();
      } catch (e) { erro.textContent = e.message; }
    };
    botao('JOGAR ONLINE', 'entrar', '#2f9bf0'); botao('CADASTRAR', 'registrar', '#3b4f70');
    return t;
  }
  if (!token) return telaLogin();
  if (typeof inicio !== 'undefined' && inicio) jogar();
  if (ler('vco-novo')) { localStorage.removeItem('vco-novo'); setTimeout(() => shopMenus.barbearia(), 500); }
  const sessaoFora = async () => { try { await api('sair', { token }); } catch (e) {} localStorage.removeItem('vco-token'); location.reload(); };
  // chat e painel
  const caixa = el('div', null, 'position:fixed;left:8px;bottom:150px;width:min(300px,56vw);z-index:4;pointer-events:none');
  const log = el('div', caixa, 'max-height:130px;overflow:hidden;font:600 13px Rajdhani,sans-serif;color:#fff;text-shadow:0 1px 3px #000');
  const barra = el('div', null, 'position:fixed;left:50%;transform:translateX(-50%);top:8px;z-index:6;display:flex;gap:6px');
  const linha = (t, cor) => { el('div', log, 'color:' + (cor || '#fff'), t); while (log.children.length > 8) log.firstChild.remove(); };
  const enviar = o => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));
  function falar() {
    const t = prompt(`Mensagem (${canal}). Use /p perto, /g global, @nome privado`); if (!t) return;
    let m = t, c = canal, para;
    if (t.startsWith('/p ')) { c = canal = 'perto'; m = t.slice(3); } else if (t.startsWith('/g ')) { c = canal = 'global'; m = t.slice(3); }
    else if (t[0] === '@') { c = 'privado'; para = t.slice(1).split(' ')[0]; m = t.slice(para.length + 2); }
    enviar({ t: 'chat', c, m, para });
  }
  function social() {
    menu(`👥 Jogadores (${fichas.size}) · ${ping} ms`, [...fichas.values()].filter(f => f[0] !== meuId).map(f => [(amigos.includes(f[1]) ? '★ ' : '') + f[1], () => menu(f[1], [['➕ Pedir amizade', () => { enviar({ t: 'amigo', para: f[1] }); close(); }], ['📍 Convidar para vir', () => { enviar({ t: 'convite', para: f[1] }); close(); }]])]).concat([['🚪 Sair da conta', sessaoFora]]));
  }
  for (const [t, f] of [['💬', falar], ['👥', social]]) el('button', barra, vidro + 'padding:8px 14px', t).onclick = f;
  const contador = el('div', barra, vidro + 'padding:8px 10px', 'Conectando...');
  addEventListener('keydown', e => { if (e.key === 'Enter' && !menuOn) falar(); if (e.key.toLowerCase() === 'g') pegarCarona(); });
  function pegarCarona() {
    if (carona) { carona = null; me.g.visible = true; P.x += 3; return; }
    carona = [...frota.values()].find(v => v.motorista && Math.hypot(v.car.g.position.x - P.x, v.car.g.position.z - P.z) < 6) || null;
  }
  function cracha(nome) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(256, 48, g => { g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#000'; g.strokeText(nome, 128, 34); g.fillStyle = '#fff'; g.fillText(nome, 128, 34); }), transparent: true, depthTest: false })); s.scale.set(2.6, .5, 1); sc.add(s); return s; }
  function removerRemoto(id) { const r = remotos.get(id); if (!r) return; sc.remove(r.h.g, r.tag); remotos.delete(id); }
  function removerCarro(id) { const v = frota.get(id); if (!v || P.car === v.car) return; sc.remove(v.car.g); const i = cars.indexOf(v.car); if (i >= 0) cars.splice(i, 1); frota.delete(id); }
  function receber(m) {
    const agora = performance.now();
    if (m.t === 'oi') { meuId = m.id; amigos = m.amigos; espera = 1000; carroAntes = null; enviar({ t: 'look', look: myLook() }); linha('Conectado à cidade!', '#7dffb0'); }
    else if (m.t === 'lista') { fichas.clear(); m.p.forEach(f => fichas.set(f[0], f)); remotos.forEach((r, id) => (!fichas.has(id) || JSON.stringify(fichas.get(id)[2]) !== r.look) && removerRemoto(id)); contador.textContent = `🟢 ${m.p.length}/100`; }
    else if (m.t === 's') {
      const vistos = new Set(), carros = new Set();
      for (const [id, x, y, z, h, vid, f] of m.p) {
        const ficha = fichas.get(id); if (!ficha) continue; vistos.add(id);
        let r = remotos.get(id);
        if (!r) { const hu = human(Object.assign({ hc: HAIRS[0], w: 1, h: 1, jaw: 1, nose: 1, eye: 0x2a1a10 }, ficha[2])); r = { h: hu, tag: cracha(ficha[1]), fila: [], fase: 0, look: JSON.stringify(ficha[2]), x, z }; remotos.set(id, r); }
        r.fila.push({ t: agora, x, y, z, h }); if (r.fila.length > 12) r.fila.shift(); r.vid = vid; r.f = f;
      }
      for (const [id, k, c, x, y, z, h, s, motorista] of m.v) {
        if (!TYPES[k]) continue; carros.add(id);
        let v = frota.get(id);
        if (!v) { const car = vehicle(k, x, z, h, c || undefined); car.rid = id; cars.push(car); v = { car, fila: [] }; frota.set(id, v); }
        v.motorista = motorista; v.fila.push({ t: agora, x, y, z, h }); if (v.fila.length > 12) v.fila.shift(); v.car.v = s;
      }
      remotos.forEach((r, id) => vistos.has(id) || removerRemoto(id)); frota.forEach((v, id) => carros.has(id) || removerCarro(id));
    }
    else if (m.t === 'vid' && P.car) P.car.rid = m.vid;
    else if (m.t === 'negado') { say(m.m); if (P.car) { P.car.roof.visible = true; P.x = P.car.g.position.x + 3; P.z = P.car.g.position.z; P.car = null; carroAntes = null; } }
    else if (m.t === 'corrige' && !P.car) { P.x = m.x; P.z = m.z; }
    else if (m.t === 'chat') linha(`${m.c === 'privado' ? '✉ ' : m.c === 'perto' ? '📍 ' : ''}${m.de}: ${m.m}`, m.c === 'privado' ? '#ffb3d9' : m.c === 'perto' ? '#b3f0ff' : '#fff');
    else if (m.t === 'aviso') linha(m.m, '#ffd166');
    else if (m.t === 'pedido') menu(`${m.de} quer ser seu amigo`, [['✔ Aceitar', () => { enviar({ t: 'aceitar', para: m.de }); close(); }]]);
    else if (m.t === 'amigos') { amigos = m.l; linha('Novo amigo adicionado!', '#7dffb0'); }
    else if (m.t === 'convite') menu(`${m.de} chamou você`, [['📍 Marcar no GPS', () => { gps = [m.x, m.z]; close(); }]]);
    else if (m.t === 'dinheiro') { S.money = m.money; S.banco = m.banco || 0; }
    else if (m.t === 'pong') ping = Math.round(performance.now() - m.n);
    else if (m.t === 'fora') { ws.onclose = null; ws.close(); localStorage.removeItem('vco-token'); telaLogin(m.m); }
  }
  function conectar() {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    ws.onopen = () => enviar({ t: 'auth', token });
    ws.onmessage = e => receber(JSON.parse(e.data));
    ws.onclose = () => { contador.textContent = '🔴 reconectando'; [...remotos.keys()].forEach(removerRemoto); setTimeout(conectar, espera); espera = Math.min(15000, espera * 2); };
  }
  // posição 100 ms atrasada, interpolada entre dois pacotes
  function interpolar(fila, t) { let a = fila[0], b = fila[fila.length - 1]; for (let i = 1; i < fila.length; i++) if (fila[i].t >= t) { a = fila[i - 1]; b = fila[i]; break; } const q = b === a ? 1 : Math.max(0, Math.min(1.2, (t - a.t) / (b.t - a.t))), giro = Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)); return { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, z: a.z + (b.z - a.z) * q, h: a.h + giro * q }; }
  function quadro() {
    requestAnimationFrame(quadro);
    const t = performance.now() - 120;
    frota.forEach(v => { if (P.car === v.car || !v.fila.length) return; const p = interpolar(v.fila, t), o = v.car.g; v.car.w.forEach(w => w.rotation.x += v.car.v * .03); o.position.set(p.x, p.y, p.z); o.rotation.y = p.h; });
    remotos.forEach(r => {
      const p = interpolar(r.fila, t), d = Math.hypot(p.x - r.x, p.z - r.z), h = r.h, agach = r.f & 1, senta = r.f & 2;
      r.x = p.x; r.z = p.z; r.fase += d * 3;
      h.g.position.set(p.x, p.y - (senta ? .6 : agach ? .35 : 0), p.z); h.g.rotation.y = p.h; h.g.visible = !r.vid;
      anim(h, r.fase, d > .01 ? Math.min(1, d * 12) : 0);
      if (agach || senta || r.f & 4) for (let k = 0; k < 2; k++) { h.l[k].rotation.x -= senta ? 1.5 : .8; h.knee[k].rotation.x += senta ? 1.5 : 1.4; }
      r.tag.position.set(p.x, p.y + 2.7, p.z); r.tag.visible = !r.vid && Math.hypot(p.x - P.x, p.z - P.z) < 60;
    });
    if (carona) { if (!carona.motorista) pegarCarona(); else { P.x = carona.car.g.position.x; P.z = carona.car.g.position.z; me.g.visible = false; } }
  }
  setInterval(() => {
    if (!meuId) return;
    if (P.car !== carroAntes) { if (P.car) enviar({ t: 'entrar', vid: P.car.rid, k: P.car.k, c: P.car.paint.color.getHex(), h: P.car.g.rotation.y }); else enviar({ t: 'sair' }); carroAntes = P.car; }
    if (!P.dentro) { const c = P.car; enviar({ t: 'm', x: P.x, y: P.y, z: P.z, h: c ? c.g.rotation.y : me.g.rotation.y, vh: c ? c.g.rotation.y : 0, s: c ? c.v : 0, f: (P.agach ? 1 : 0) | (P.sit ? 2 : 0) | (P.y > .1 ? 4 : 0) }); }
  }, 70);
  let lookAntes = '';
  setInterval(() => { enviar({ t: 'salvar', d: S }); enviar({ t: 'ping', n: performance.now() }); const l = JSON.stringify(myLook()); if (l !== lookAntes) { lookAntes = l; enviar({ t: 'look', look: myLook() }); } }, 5000);
  conectar(); requestAnimationFrame(quadro);
})();
