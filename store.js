// persistência: PostgreSQL se DATABASE_URL existir; senão, arquivo JSON
const fs = require('fs'), path = require('path');
const arquivo = path.join(process.env.DADOS || path.join(__dirname, '..', 'data'), 'contas.json');
const contas = new Map(), sujas = new Set(); let pg = null;
async function iniciar() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg'); pg = new Pool({ connectionString: process.env.DATABASE_URL });
    await pg.query('CREATE TABLE IF NOT EXISTS contas (nome text PRIMARY KEY, dados jsonb NOT NULL)');
    for (const r of (await pg.query('SELECT * FROM contas')).rows) contas.set(r.nome, r.dados);
  } else if (fs.existsSync(arquivo)) for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(arquivo)))) contas.set(k, v);
  setInterval(gravar, 3000);
}
async function gravar() {
  if (!sujas.size) return;
  const nomes = [...sujas]; sujas.clear();
  try {
    if (pg) for (const n of nomes) await pg.query('INSERT INTO contas VALUES($1,$2) ON CONFLICT (nome) DO UPDATE SET dados=$2', [n, contas.get(n)]);
    else { fs.mkdirSync(path.dirname(arquivo), { recursive: true }); fs.writeFileSync(arquivo + '.tmp', JSON.stringify(Object.fromEntries(contas))); fs.renameSync(arquivo + '.tmp', arquivo); }
  } catch (e) { nomes.forEach(n => sujas.add(n)); console.error('Falha ao salvar:', e.message); }
}
module.exports = { iniciar, gravar, ler: n => contas.get(n), salvar: (n, d) => { contas.set(n, d); sujas.add(n); } };
