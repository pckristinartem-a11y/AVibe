const SUPABASE_URL = 'https://supabase.co';
const SUPABASE_KEY = 'sb_publishable_XJ8ajg1cf4Xtor4uhK2Nzw_EgYvY_IK';

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let me = null, usersList = [], currentTarget = null, typingTimer = null, mediaRecorder = null, audioChunks = [], pendingAvatarUrl = '';
const unreadCounts = {};
let activeContacts = new Set();
let onlineUsers = new Set();
let realtimeChannel = null;

window.addEventListener('DOMContentLoaded', () => {
  const savedUser = localStorage.getItem('avibe_user');
  if (savedUser) {
    try {
      me = JSON.parse(savedUser);
      enterApp();
    } catch (e) { localStorage.removeItem('avibe_user'); }
  }
});

async function enterApp() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-screen').classList.remove('hidden');
  const savedChats = JSON.parse(localStorage.getItem(`avibe_chats_${me.login}`) || '[]');
  activeContacts = new Set(savedChats);
  updateMyCard();
  await loadAllUsers();
  setupRealtime();
}

async function loadAllUsers() {
  const { data } = await sb.from('users').select('login, name, bio, avatar');
  if (data) {
    usersList = data.map(u => ({ ...u, online: onlineUsers.has(u.login) || u.login === me.login }));
    const updatedMe = usersList.find(u => u.login === me.login);
    if (updatedMe) {
      me = { ...me, ...updatedMe };
      localStorage.setItem('avibe_user', JSON.stringify(me));
      updateMyCard();
    }
    renderChatsList();
    if (currentTarget) updateChatHeader();
  }
}

function setupRealtime() {
  if (realtimeChannel) sb.removeChannel(realtimeChannel);

  realtimeChannel = sb.channel('avibe-global', {
    config: { presence: { key: me.login } }
  });

  realtimeChannel.on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (payload) => {
    if (payload.eventType === 'INSERT') handleIncomingMessage(payload.new);
    if (payload.eventType === 'UPDATE') {
      const existing = document.getElementById(`msg-${payload.new.id}`);
      if (existing) existing.replaceWith(buildMessageEl(payload.new));
    }
    if (payload.eventType === 'DELETE') {
      const existing = document.getElementById(`msg-${payload.old.id}`);
      if (existing) existing.remove();
    }
  });

  realtimeChannel.on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, () => {
    loadAllUsers();
  });

  realtimeChannel.on('broadcast', { event: 'typing' }, ({ payload }) => {
    const { from, target, isTyping } = payload;
    if (currentTarget === from && target === me.login) {
      const statusEl = document.getElementById('chat-status');
      if (isTyping) {
        const senderObj = usersList.find(u => u.login === from);
        statusEl.textContent = `${senderObj ? senderObj.name : from} печатает...`;
      } else {
        updateChatHeader();
      }
    }
  });

  realtimeChannel.on('presence', { event: 'sync' }, () => {
    const state = realtimeChannel.presenceState();
    onlineUsers = new Set(Object.keys(state));
    usersList = usersList.map(u => ({ ...u, online: onlineUsers.has(u.login) || u.login === me.login }));
    renderChatsList();
    if (currentTarget) updateChatHeader();
  });

  realtimeChannel.subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      await realtimeChannel.track({ online_at: new Date().toISOString() });
    }
  });
}
function addContactToList(login) {
  if (!login || login === me.login) return;
  activeContacts.add(login);
  localStorage.setItem(`avibe_chats_${me.login}`, JSON.stringify([...activeContacts]));
}

function playSound(type) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    if (type === 'send') {
      osc.frequency.setValueAtTime(580, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
      osc.start(); osc.stop(ctx.currentTime + 0.09);
    } else {
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.setValueAtTime(740, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.start(); osc.stop(ctx.currentTime + 0.2);
    }
  } catch (e) {}
}

function getDirectChatId(u1, u2) { return ['dm', ...[u1, u2].sort()].join(':'); }

document.getElementById('auth-btn').onclick = handleAuth;
document.getElementById('pass-input').onkeydown = (e) => { if (e.key === 'Enter') handleAuth(); };

async function handleAuth() {
  const login = document.getElementById('login-input').value.trim().toLowerCase();
  const password = document.getElementById('pass-input').value.trim();
  const errEl = document.getElementById('auth-error');
  errEl.textContent = '';

  if (login.length < 3) { errEl.textContent = 'Логин от 3 символов'; return; }
  if (password.length < 4) { errEl.textContent = 'Пароль от 4 символов'; return; }

  const { data: existing, error } = await sb.from('users').select('*').eq('login', login).maybeSingle();
  if (error) { errEl.textContent = 'Ошибка подключения к базе'; return; }

  if (existing) {
    if (existing.password !== password) { errEl.textContent = 'Неверный пароль'; return; }
    me = existing;
  } else {
    const newUser = { login, password, name: login, bio: 'Привет! Я использую AVibe.', avatar: '' };
    const { error: insErr } = await sb.from('users').insert([newUser]);
    if (insErr) { errEl.textContent = 'Ошибка регистрации'; return; }
    me = newUser;
  }

  localStorage.setItem('avibe_user', JSON.stringify(me));
  enterApp();
}

function updateMyCard() {
  document.getElementById('my-name-display').textContent = me.name;
  document.getElementById('my-bio-display').textContent = me.bio || 'Нет описания';
  const img = document.getElementById('my-avatar-mini'), fb = document.getElementById('my-avatar-fallback');
  if (me.avatar) { img.src = me.avatar; img.classList.remove('hidden'); fb.classList.add('hidden'); }
  else { fb.textContent = me.name.charAt(0).toUpperCase(); fb.classList.remove('hidden'); img.classList.add('hidden'); }
}

document.getElementById('search-input').oninput = renderChatsList;

function renderChatsList() {
  const query = document.getElementById('search-input').value.trim().toLowerCase().replace(/^@/, '');
  const container = document.getElementById('chats-list');
  container.innerHTML = '';

  const filtered = usersList.filter(u => {
    if (u.login === me.login) return false;
    if (query) return u.name.toLowerCase().includes(query) || u.login.includes(query);
    return activeContacts.has(u.login);
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div style="text-align:center; color:#94a3b8; font-size:13px; padding:24px 12px;">${query ? 'Пользователь не найден' : 'У вас пока нет чатов.<br>Введите @логин друга в поиск выше'}</div>`;
    return;
  }

  filtered.forEach(u => {
    const item = document.createElement('div');
    item.className = `chat-item ${currentTarget === u.login ? 'active' : ''}`;
    const avatarHtml = u.avatar ? `<img src="${u.avatar}" class="avatar">` : `<div class="avatar-fallback">${u.name.charAt(0).toUpperCase()}</div>`;
    const count = unreadCounts[u.login] || 0;
    const badgeHtml = count > 0 ? `<div class="unread-badge">${count}</div>` : '';
    item.innerHTML = `<div class="avatar-wrap">${avatarHtml}<span class="status-dot ${u.online ? 'online' : ''}"></span></div><div class="chat-item-info"><div class="chat-item-name">${escapeHtml(u.name)}</div><div class="chat-item-sub">${escapeHtml(u.bio || '@' + u.login)}</div></div>${badgeHtml}`;
    item.onclick = () => selectChat(u.login);
    container.appendChild(item);
  });
}

async function selectChat(targetLogin) {
  currentTarget = targetLogin;
  addContactToList(targetLogin);
  document.getElementById('search-input').value = '';
  unreadCounts[targetLogin] = 0;
  renderChatsList();
  updateChatHeader();
  document.getElementById('empty-chat-screen').classList.add('hidden');
  document.getElementById('chat-header').classList.remove('hidden');
  document.getElementById('messages-container').classList.remove('hidden');
  document.getElementById('chat-input-bar').classList.remove('hidden');
  document.getElementById('chat-panel').classList.remove('mobile-hidden');

  const chatId = getDirectChatId(me.login, targetLogin);
  const box = document.getElementById('messages-container');
  box.innerHTML = '';

  const { data } = await sb.from('messages').select('*').eq('chat_id', chatId).order('created_at', { ascending: true });
  if (data && currentTarget === targetLogin) {
    data.forEach(appendMessage);
  }
}

document.getElementById('back-btn').onclick = () => {
  currentTarget = null;
  renderChatsList();
  document.getElementById('chat-panel').classList.add('mobile-hidden');
};
function updateChatHeader() {
  const partner = usersList.find(u => u.login === currentTarget);
  if (!partner) return;
  document.getElementById('chat-title').textContent = partner.name;
  document.getElementById('chat-status').textContent = partner.online ? 'в сети' : 'не в сети';
  const avatarImg = document.getElementById('chat-avatar'), avatarFb = document.getElementById('chat-avatar-fallback');
  if (partner.avatar) { avatarImg.src = partner.avatar; avatarImg.classList.remove('hidden'); avatarFb.classList.add('hidden'); }
  else { avatarFb.textContent = partner.name.charAt(0).toUpperCase(); avatarFb.classList.remove('hidden'); avatarImg.classList.add('hidden'); }
}

document.getElementById('chat-header-clickable').onclick = () => {
  const partner = usersList.find(u => u.login === currentTarget);
  if (!partner) return;
  document.getElementById('view-user-name').textContent = partner.name;
  document.getElementById('view-user-login').textContent = '@' + partner.login;
  document.getElementById('view-user-bio').textContent = partner.bio || 'Пользователь ничего не указал о себе.';
  const img = document.getElementById('view-user-avatar'), fb = document.getElementById('view-user-fallback');
  if (partner.avatar) { img.src = partner.avatar; img.classList.remove('hidden'); fb.classList.add('hidden'); }
  else { fb.textContent = partner.name.charAt(0).toUpperCase(); fb.classList.remove('hidden'); img.classList.add('hidden'); }
  document.getElementById('user-info-modal').classList.remove('hidden');
};
document.getElementById('close-user-info-btn').onclick = () => document.getElementById('user-info-modal').classList.add('hidden');

document.getElementById('open-profile-btn').onclick = () => {
  pendingAvatarUrl = me.avatar || '';
  document.getElementById('edit-name').value = me.name;
  document.getElementById('edit-bio').value = me.bio || '';
  const preview = document.getElementById('edit-avatar-preview');
  if (pendingAvatarUrl) { preview.src = pendingAvatarUrl; preview.classList.remove('hidden'); }
  else preview.classList.add('hidden');
  document.getElementById('profile-modal').classList.remove('hidden');
};

document.getElementById('avatar-file-input').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = await uploadFile(file);
  if (url) { pendingAvatarUrl = url; const preview = document.getElementById('edit-avatar-preview'); preview.src = url; preview.classList.remove('hidden'); }
};

document.getElementById('save-profile-btn').onclick = async () => {
  const newName = document.getElementById('edit-name').value.trim() || me.login;
  const newBio = document.getElementById('edit-bio').value.trim();
  await sb.from('users').update({ name: newName, bio: newBio, avatar: pendingAvatarUrl }).eq('login', me.login);
  me.name = newName;
  me.bio = newBio;
  me.avatar = pendingAvatarUrl;
  localStorage.setItem('avibe_user', JSON.stringify(me));
  updateMyCard();
  document.getElementById('profile-modal').classList.add('hidden');
};
document.getElementById('close-profile-btn').onclick = () => document.getElementById('profile-modal').classList.add('hidden');

document.getElementById('logout-btn').onclick = () => {
  localStorage.removeItem('avibe_user');
  location.reload();
};

const msgInput = document.getElementById('msg-input');
document.getElementById('send-btn').onclick = sendTextMessage;
msgInput.onkeydown = (e) => { if (e.key === 'Enter') sendTextMessage(); };

async function sendTextMessage() {
  const text = msgInput.value.trim();
  if (!text || !currentTarget) return;
  msgInput.value = '';
  sendTypingState(false);
  await createMessage({ text });
  playSound('send');
}

async function createMessage({ text = '', mediaUrl = '', mediaType = '' }) {
  const msg = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    chat_id: getDirectChatId(me.login, currentTarget),
    sender: me.login,
    text,
    media_url: mediaUrl,
    media_type: mediaType,
    edited: false,
    reactions: {},
    created_at: Date.now()
  };
  await sb.from('messages').insert([msg]);
}

function sendTypingState(isTyping) {
  if (!realtimeChannel || !currentTarget) return;
  realtimeChannel.send({
    type: 'broadcast',
    event: 'typing',
    payload: { from: me.login, target: currentTarget, isTyping }
  });
}

msgInput.oninput = () => {
  if (!currentTarget) return;
  sendTypingState(true);
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => sendTypingState(false), 2000);
};

document.getElementById('media-input').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file || !currentTarget) return;
  const url = await uploadFile(file);
  if (url) {
    await createMessage({ mediaUrl: url, mediaType: file.type.startsWith('video') ? 'video' : 'image' });
    playSound('send');
  }
  e.target.value = '';
};

const recordBtn = document.getElementById('record-btn'), recBanner = document.getElementById('recording-banner');
recordBtn.onclick = async () => {
  if (!currentTarget) return;
  if (!mediaRecorder || mediaRecorder.state === 'inactive') {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      audioChunks = [];
      mediaRecorder.ondataavailable = (e) => audioChunks.push(e.data);
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const url = await uploadFile(new Blob(audioChunks, { type: 'audio/webm' }), 'voice.webm');
        if (url) { await createMessage({ mediaUrl: url, mediaType: 'voice' }); playSound('send'); }
      };
      mediaRecorder.start();
      recordBtn.classList.add('recording');
      recBanner.classList.remove('hidden');
    } catch (err) { alert('Разрешите доступ к микрофону'); }
  } else {
    mediaRecorder.stop();
    recordBtn.classList.remove('recording');
    recBanner.classList.add('hidden');
  }
};

async function uploadFile(fileOrBlob, filename) {
  const ext = (filename || fileOrBlob.name || 'file.bin').split('.').pop();
  const path = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await sb.storage.from('media').upload(path, fileOrBlob);
  if (error) { alert('Ошибка загрузки файла'); return null; }
  const { data } = sb.storage.from('media').getPublicUrl(path);
  return data.publicUrl;
}

function handleIncomingMessage(msg) {
  const isForMe = msg.chat_id.startsWith('dm:') && msg.chat_id.split(':').includes(me.login);
  if (!isForMe) return;

  if (msg.sender !== me.login) addContactToList(msg.sender);

  const activeChatId = currentTarget ? getDirectChatId(me.login, currentTarget) : null;
  if (msg.chat_id === activeChatId) {
    if (!document.getElementById(`msg-${msg.id}`)) appendMessage(msg);
    if (msg.sender !== me.login) playSound('receive');
  } else if (msg.sender !== me.login) {
    unreadCounts[msg.sender] = (unreadCounts[msg.sender] || 0) + 1;
    renderChatsList();
    playSound('receive');
  }
}

function appendMessage(msg) {
  const box = document.getElementById('messages-container');
  box.appendChild(buildMessageEl(msg));
  box.scrollTop = box.scrollHeight;
}

function buildMessageEl(msg) {
  const isMine = msg.sender === me.login;
  const row = document.createElement('div');
  row.id = `msg-${msg.id}`;
  row.className = `msg-row ${isMine ? 'mine' : 'other'}`;
  const timeStr = new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  let mediaHtml = '';
  if (msg.media_type === 'image') mediaHtml = `<img src="${msg.media_url}" class="msg-media">`;
  if (msg.media_type === 'video') mediaHtml = `<video src="${msg.media_url}" class="msg-media" controls></video>`;
  if (msg.media_type === 'voice') mediaHtml = `<audio src="${msg.media_url}" class="msg-audio" controls></audio>`;

  const reactionsHtml = Object.entries(msg.reactions || {}).map(([emoji, users]) =>
    `<span class="reaction-chip" onclick="toggleReaction('${msg.id}', '${emoji}')">${emoji} ${users.length}</span>`
  ).join('');

  row.innerHTML = `
    <div class="msg-bubble">
      ${msg.text ? `<div class="msg-text">${escapeHtml(msg.text)}</div>` : ''}
      ${mediaHtml}
      ${reactionsHtml ? `<div class="reactions-list">${reactionsHtml}</div>` : ''}
      <div class="msg-meta">${msg.edited ? 'изм. • ' : ''}${timeStr}</div>
    </div>
    <div class="msg-tools">
      <button onclick="toggleReaction('${msg.id}', '👍')">👍</button>
      <button onclick="toggleReaction('${msg.id}', '❤️')">❤️</button>
      <button onclick="toggleReaction('${msg.id}', '🔥')">🔥</button>
      ${isMine && msg.text ? `<button onclick="editMessage('${msg.id}')">✏️</button>` : ''}
      ${isMine ? `<button onclick="deleteMessage('${msg.id}')">🗑️</button>` : ''}
    </div>
  `;
  return row;
}

window.toggleReaction = async (id, emoji) => {
  const { data } = await sb.from('messages').select('reactions').eq('id', id).single();
  if (!data) return;
  const reactions = data.reactions || {};
  const list = reactions[emoji] || [];
  if (list.includes(me.login)) {
    reactions[emoji] = list.filter(u => u !== me.login);
    if (reactions[emoji].length === 0) delete reactions[emoji];
  } else {
    reactions[emoji] = [...list, me.login];
  }
  await sb.from('messages').update({ reactions }).eq('id', id);
};

window.deleteMessage = async (id) => {
  if (confirm('Удалить сообщение?')) {
    await sb.from('messages').delete().eq('id', id);
  }
};

window.editMessage = async (id) => {
  const row = document.getElementById(`msg-${id}`);
  const oldText = row.querySelector('.msg-text')?.textContent || '';
  const newText = prompt('Редактировать сообщение:', oldText);
  if (newText !== null && newText.trim()) {
    await sb.from('messages').update({ text: newText.trim(), edited: true }).eq('id', id);
  }
};

function escapeHtml(str) {
return String(str).replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
}
