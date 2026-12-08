const express = require('express');
const cors = require('cors');
const multer = require('multer');
const Database = require('better-sqlite3');
const jwt = require('jsonwebtoken');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET = 'demo-secret';

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));
if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');

const db = new Database('data.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT, password TEXT);
  CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, user_id INTEGER, title TEXT, image_url TEXT);
`);
db.prepare('INSERT OR IGNORE INTO users (username, password) VALUES (?, ?)').run('demo', '123456');

const upload = multer({ dest: 'uploads/' });

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'no token' });
  try { req.user = jwt.verify(token, SECRET); next(); }
  catch { res.status(401).json({ error: 'bad token' }); }
}

app.post('/api/login', (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE username=? AND password=?')
    .get(req.body.username, req.body.password);
  if (!user) return res.status(401).json({ error: 'wrong' });
  res.json({ token: jwt.sign({ id: user.id }, SECRET) });
});

app.get('/api/items', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM items WHERE user_id=?').all(req.user.id));
});

// ОБНОВЛЕННЫЙ ЭНДПОИНТ ДОБАВЛЕНИЯ
app.post('/api/items', auth, upload.single('image'), (req, res) => {
  let imageUrl = null;
  
  // Если пришел файл (с галереи или камеры)
  if (req.file) {
    imageUrl = `/uploads/${req.file.filename}`;
  } 
  // Если пришла ссылка (из интернета)
  else if (req.body.image_url_from_net) {
    imageUrl = req.body.image_url_from_net;
  }

  const r = db.prepare('INSERT INTO items (user_id,title,image_url) VALUES (?,?,?)')
    .run(req.user.id, req.body.title, imageUrl);
  res.json({ id: r.lastInsertRowid, title: req.body.title, image_url: imageUrl });
});

app.delete('/api/items/:id', auth, (req, res) => {
  db.prepare('DELETE FROM items WHERE id=? AND user_id=?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});

app.put('/api/items/:id', auth, (req, res) => {
  db.prepare('UPDATE items SET title=? WHERE id=? AND user_id=?')
    .run(req.body.title, req.params.id, req.user.id);
  res.json({ ok: true });
});

app.listen(PORT, "0.0.0.0", () => console.log('running'));
