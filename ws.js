// WebSocket (RFC 6455) sem dependências
const crypto = require('crypto');
module.exports = function aceitar(req, socket, aoMensagem, aoFechar) {
  const chave = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + chave + '\r\n\r\n');
  let buf = Buffer.alloc(0), aberto = true;
  const quadro = (op, dados) => { const n = dados.length, h = n < 126 ? Buffer.from([128 | op, n]) : n < 65536 ? Buffer.from([128 | op, 126, n >> 8, n & 255]) : null; if (h && aberto && socket.writableLength < 1e6) socket.write(Buffer.concat([h, dados])); };
  const fim = () => { if (aberto) { aberto = false; socket.destroy(); aoFechar(); } };
  socket.on('data', d => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 6) {
      let n = buf[1] & 127, i = 2;
      if (n === 126) { if (buf.length < 8) return; n = buf.readUInt16BE(2); i = 4; }
      if (n === 127 || n > 32768 || !(buf[1] & 128)) return fim();
      if (buf.length < i + 4 + n) return;
      const m = buf.subarray(i, i + 4), c = Buffer.from(buf.subarray(i + 4, i + 4 + n)), op = buf[0] & 15;
      for (let k = 0; k < n; k++) c[k] ^= m[k & 3];
      buf = buf.subarray(i + 4 + n);
      if (op === 8) return fim();
      if (op === 9) quadro(10, c);
      if (op === 1) { try { aoMensagem(JSON.parse(c)); } catch (e) { /* mensagem inválida */ } }
    }
  });
  socket.on('close', fim); socket.on('error', fim);
  return { enviar: o => quadro(1, Buffer.from(JSON.stringify(o))), fechar: fim };
};
