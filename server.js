require('dotenv').config({ path: __dirname + '/.env' });
const express = require('express');
const { Pool } = require('pg');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const { APP_KEY, PORT = 3000 } = process.env;
if (!APP_KEY || APP_KEY.startsWith('change-this')) {
  console.error('Set a real APP_KEY in .env'); process.exit(1);
}
const db = new Pool({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});
const app = express();
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const hash = s => crypto.createHash('sha256').update(s).digest();
let fails = 0;
setInterval(() => (fails = 0), 60000);
app.use('/api', (req, res, next) => {
  if (fails >= 20) return res.status(429).json({ error: 'Too many attempts. Wait a minute.' });
  if (crypto.timingSafeEqual(hash(req.get('x-app-key') || ''), hash(APP_KEY))) return next();
  fails++; res.status(401).json({ error: 'Wrong password' });
});

const wrap = fn => (req, res) => fn(req, res).catch(e => {
  console.error(e); res.status(500).json({ error: 'Database error' });
});
const clean = b => ({
  text: String(b.text || '').trim().slice(0, 10000),
  project: String(b.project || '').trim().slice(0, 80),
  done: !!b.done
});

app.get('/api/ideas', wrap(async (req, res) => {
  const { rows } = await db.query('SELECT * FROM ideas ORDER BY created_at DESC, id DESC');
  res.json(rows);
}));
app.post('/api/ideas', wrap(async (req, res) => {
  const i = clean(req.body);
  if (!i.text) return res.status(400).json({ error: 'Idea is empty' });
  const { rows } = await db.query('INSERT INTO ideas (text, project, done, created_at) VALUES ($1,$2,$3,$4) RETURNING id',
    [i.text, i.project, i.done, Date.now()]);
  res.status(201).json({ id: rows[0].id });
}));
app.put('/api/ideas/:id', wrap(async (req, res) => {
  const i = clean(req.body);
  if (!i.text) return res.status(400).json({ error: 'Idea is empty' });
  await db.query('UPDATE ideas SET text=$1, project=$2, done=$3 WHERE id=$4',
    [i.text, i.project, i.done, req.params.id]);
  res.json({ ok: true });
}));
app.delete('/api/ideas/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM ideas WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

db.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))
  .then(() => app.listen(PORT, () => console.log('Say It running on port ' + PORT)))
  .catch(e => { console.error('Database connection failed:', e.code || e.message); process.exit(1); });
