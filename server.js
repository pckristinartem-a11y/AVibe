const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const db = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);

                                             
app.use(express.static(__dirname));

app.use('/uploads', express.static(uploadsDir));
app.use(express.json());

// Настройка сохранения файлов (аватарки, фото, видео, голосовые)
const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '.webm');
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } }); // лимит 50 МБ

// Отслеживание онлайн-статуса в памяти
const onlineUsers = new Map(); // login -> Set(socket.id)

// Хелпер для формирования ID личного чата (одинаковый для обоих собеседников)
function getDirectChatId(user1, user2) {
  return ['dm', ...[user1, user2].sort()].join(':');
}

// --- API РОУТЫ ---

// Регистрация и вход
app.post('/api/auth', (req, res) => {
  const login = (req.body.login || '').trim().toLowerCase();
  const password = (req.body.password || '').trim();

  if (login.length < 3 || password.length < 4) {
    return res.status(400).json({ error: 'Логин от 3 символов, пароль от 4' });
  }

  let user = db.prepare('SELECT * FROM users WHERE login = ?').get(login);

  if (!user) {
    const hash = bcrypt.hashSync(password, 8);
    db.prepare('INSERT INTO users (login, password, name) VALUES (?, ?, ?)').run(login, hash, login);
    user = db.prepare('SELECT login, name, bio, avatar FROM users WHERE login = ?').get(login);
  } else {
    if (!bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Неверный пароль' });
    }
    delete user.password;
  }

  res.json({ user });
});

// Загрузка медиафайлов
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Ошибка загрузки файла' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

// --- WEBSOCKETS (РЕАЛЬНОЕ ВРЕМЯ) ---

function broadcastUsers() {
  const allUsers = db.prepare('SELECT login, name, bio, avatar FROM users').all();
  const list = allUsers.map(u => ({
    ...u,
    online: onlineUsers.has(u.login)
  }));
  io.emit('users_update', list);
}

io.on('connection', (socket) => {
  let currentUser = null;

  socket.on('join', (login) => {
    currentUser = login;
    if (!onlineUsers.has(login)) onlineUsers.set(login, new Set());
    onlineUsers.get(login).add(socket.id);
    broadcastUsers();
  });

  // Загрузка истории выбранного чата (общий 'global' или личный по логину собеседника)
  socket.on('load_chat', ({ target }) => {
    if (!currentUser) return;
    const chatId = target === 'global' ? 'global' : getDirectChatId(currentUser, target);
    const rows = db.prepare('SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC LIMIT 200').all(chatId);
    const formatted = rows.map(r => ({ ...r, reactions: JSON.parse(r.reactions || '{}') }));
    socket.emit('chat_history', { target, messages: formatted });
  });

  // Обновление профиля (имя, о себе, аватарка)
  socket.on('update_profile', ({ name, bio, avatar }) => {
    if (!currentUser) return;
    db.prepare('UPDATE users SET name = ?, bio = ?, avatar = ? WHERE login = ?')
      .run(name.trim() || currentUser, bio.trim(), avatar, currentUser);
    broadcastUsers();
  });

  // Отправка сообщения
  socket.on('send_message', ({ target, text, mediaUrl, mediaType }) => {
    if (!currentUser) return;
    const chatId = target === 'global' ? 'global' : getDirectChatId(currentUser, target);
    const msg = {
      id: `${Date.now()}-${Math.round(Math.random() * 1e5)}`,
      chat_id: chatId,
      sender: currentUser,
      text: (text || '').trim(),
      media_url: mediaUrl || '',
      media_type: mediaType || '',
      edited: 0,
      reactions: '{}',
      created_at: Date.now()
    };

    db.prepare(`
      INSERT INTO messages (id, chat_id, sender, text, media_url, media_type, edited, reactions, created_at)
      VALUES (@id, @chat_id, @sender, @text, @media_url, @media_type, @edited, @reactions, @created_at)
    `).run(msg);

    io.emit('new_message', { ...msg, reactions: {} });
  });

  // Редактирование сообщения
  socket.on('edit_message', ({ id, newText }) => {
    const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
    if (row && row.sender === currentUser && newText.trim()) {
      db.prepare('UPDATE messages SET text = ?, edited = 1 WHERE id = ?').run(newText.trim(), id);
      const updated = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
      io.emit('update_message', { ...updated, reactions: JSON.parse(updated.reactions) });
    }
  });

  // Удаление сообщения
  socket.on('delete_message', (id) => {
    const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
    if (row && row.sender === currentUser) {
      db.prepare('DELETE FROM messages WHERE id = ?').run(id);
      io.emit('remove_message', { id, chat_id: row.chat_id });
    }
  });

  // Реакции на сообщения
  socket.on('toggle_reaction', ({ id, emoji }) => {
    if (!currentUser) return;
    const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
    if (!row) return;

    const reactions = JSON.parse(row.reactions || '{}');
    if (!reactions[emoji]) reactions[emoji] = [];

    const idx = reactions[emoji].indexOf(currentUser);
    if (idx === -1) reactions[emoji].push(currentUser);
    else reactions[emoji].splice(idx, 1);

    if (reactions[emoji].length === 0) delete reactions[emoji];

    db.prepare('UPDATE messages SET reactions = ? WHERE id = ?').run(JSON.stringify(reactions), id);
    io.emit('update_message', { ...row, reactions });
  });

  // Статус "печатает..."
  socket.on('typing', ({ target, isTyping }) => {
    if (!currentUser) return;
    socket.broadcast.emit('user_typing', { from: currentUser, target, isTyping });
  });

  socket.on('disconnect', () => {
    if (currentUser && onlineUsers.has(currentUser)) {
      const set = onlineUsers.get(currentUser);
      set.delete(socket.id);
      if (set.size === 0) onlineUsers.delete(currentUser);
      broadcastUsers();
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`🚀 Сервер AVibe запущен на порту ${PORT}`));

