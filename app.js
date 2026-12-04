const APP_VERSION = 'v1.0';
const APP_UPDATES = [
  {
    version: 'v1.0',
    date: '04.12.2026',
    items: [
      'Запуск мессенджера AVibe в сети',
      'Мгновенная регистрация и поиск друзей по @логину',
      'Текстовые сообщения, реакции, голосовые и медиа',
      'Автопереключение канала связи и стабильная доставка сообщений'
    ]
  }
];

const DIRECT_SUPABASE_URL = 'https://' + 'uqndurowqvsoxcxwgwst' + '.supabase.co';
const PROXY_SUPABASE_URL = 'https://' + 'avibe.pckristinartem' + '.workers.dev';
const SUPABASE_KEY = 'sb_publishable_XJ8ajg1cf4Xtor4uhK2Nzw_EgYvY_IK';

let sb = window.supabase.createClient(DIRECT_SUPABASE_URL, SUPABASE_KEY);
let usingProxy = false;

function switchToProxy() {
  if (usingProxy) return false;
  usingProxy = true;
  sb = window.supabase.createClient(PROXY_SUPABASE_URL, SUPABASE_KEY);
  return true;
}

let me = null, usersList = [], currentTarget = null, typingTimer = null;
let mediaRecorder = null, audioChunks = [], pendingAvatarUrl = '';
const unreadCounts = {};
let activeContacts = new Set(), onlineUsers = new Set(), realtimeChannel = null, syncTimer = null;

window.addEventListener('DOMContentLoaded', () => {
  initUpdatesModal();
  const savedUser = localStorage.getItem('avibe_user');
  if (savedUser) {
    try { me = JSON.parse(savedUser); enterApp(); }
    catch (e) { localStorage.removeItem('avibe_user'); }
  }
});

function initUpdatesModal() {
  const btn = document.getElementById('open-updates-btn');
  const modal = document.getElementById('updates-modal');
  const closeBtn = document.getElementById('close-updates-btn');
  const listEl = document.getElementById('updates-list');
  if (!btn || !modal || !listEl) return;

  btn.textContent = APP_VERSION;
  listEl.innerHTML = APP_UPDATES.map(u =>
    '<div style="margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid rgba(148,163,184,0.2);">' +
    '<div style="font-weight: 700; color: #38bdf8; margin-bottom: 4px;">' + escapeHtml(u.version) + ' <span style="font-weight:400; color:#94a3b8; font-size:12px;">(' + escapeHtml(u.date) + ')</span></div>' +
    '<ul style="margin: 0; padding-left: 18px; color: #e2e8f0;">' +
    u.items.map(i => '<li>' + escapeHtml(i) + '</li>').join('') +
    '</ul></div>'
  ).join('');

  btn.onclick = () => modal.classList.remove('hidden');
  closeBtn.onclick = () => modal.classList.add('hidden');
}

async function enterApp() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-screen').classList.remove('hidden');
  const saved = JSON.parse(localStorage.getItem('avibe_chats_' + me.login) || '[]');
  activeContacts = new Set(saved);
  updateMyCard();
  await loadAllUsers();
  setupRealtime();
  startFallbackSync();
}

function startFallbackSync() {
  if (syncTimer) clearInterval(syncTimer);
  syncTimer = setInterval(async () => {
    if (!me) return;
    if (currentTarget) {
      const target = currentTarget;
      const { data } = await sb.from('messages').select('*')
        .eq('chat_id', getDirectChatId(me.login, target))
        .order('created_at', { ascending: true });
      if (data && currentTarget === target) {
        data.forEach(msg => {
          if (!document.getElementById('msg-' + msg.id)) {
            appendMessage(msg);
            if (msg.sender !== me.login) playSound('receive');
          }
        });
      }
    }
  }, 2000);
}

async function loadAllUsers() {
  let { data, error } = await sb.from('users').select('login, name, bio, avatar');
  if (error && switchToProxy()) {
    const retry = await sb.from('users').select('login, name, bio, avatar');
    data = retry.data;
    error = retry.error;
  }
  if (error) {
    alert('Ошибка загрузки пользователей: ' + error.message);
    return;
  }
  if (!data) return;
  usersList = data.map(u => ({
    ...u,
    online: onlineUsers.has(u.login) || u.login === me.login
  }));
  const updatedMe = usersList.find(u => u.login === me.login);
  if (updatedMe) {
    me = { ...me, ...updatedMe };
    localStorage.setItem('avibe_user', JSON.stringify(me));
    updateMyCard();
  }
  renderChatsList();
  if (currentTarget) updateChatHeader();
}

function setupRealtime() {
  if (realtimeChannel) sb.removeChannel(realtimeChannel);
  realtimeChannel = sb.channel('avibe-global', {
    config: { presence: { key: me.login } }
  });
  realtimeChannel
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (p) => {
      if (p.eventType === 'INSERT') handleIncomingMessage(p.new);
      if (p.eventType === 'UPDATE') {
        const el = document.getElementById('msg-' + p.new.id);
        if (el) el.replaceWith(buildMessageEl(p.new));
      }
      if (p.eventType === 'DELETE') {
        const el = document.getElementById('msg-' + p.old.id);
        if (el) el.remove();
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, loadAllUsers)
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      if (currentTarget === payload.from && payload.target === me.login) {
        const st = document.getElementById('chat-status');
        if (payload.isTyping) {
          const u = usersList.find(x => x.login === payload.from);
          st.textContent = (u ? u.name : payload.from) + ' печатает...';
        } else updateChatHeader();
      }
    })
    .on('presence', { event: 'sync' }, () => {
      onlineUsers = new Set(Object.keys(realtimeChannel.presenceState()));
      usersList = usersList.map(u => ({
        ...u,
        online: onlineUsers.has(u.login) || u.login === me.login
      }));
      renderChatsList();
      if (currentTarget) updateChatHeader();
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await realtimeChannel.track({ online_at: new Date().toISOString() });
      }
    });
}

function addContactToList(login) {
  if (!login || login === me.login) return;
  activeContacts.add(login);
  localStorage.setItem('avibe_chats_' + me.login, JSON.stringify([...activeContacts]));
}

function playSound(type) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(type === 'send' ? 580 : 520, ctx.currentTime);
    if (type === 'send') osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
    else osc.frequency.setValueAtTime(740, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    osc.start(); osc.stop(ctx.currentTime + 0.15);
  } catch (e) {}
}

function getDirectChatId(u1, u2) { return ['dm', ...[u1, u2].sort()].join(':'); }

document.getElementById('auth-btn').onclick = handleAuth;
document.getElementById('pass-input').onkeydown = (e) => { if (e.key === 'Enter') handleAuth(); };

async function handleAuth() {
  const errEl = document.getElementById('auth-error');
  if (!sb) { errEl.textContent = 'Ошибка: файл supabase.js не загрузился'; return; }
  const login = document.getElementById('login-input').value.trim().toLowerCase();
  const password = document.getElementById('pass-input').value.trim();
  errEl.textContent = 'Подключение...';

  if (login.length < 3) { errEl.textContent = 'Логин от 3 символов'; return; }
  if (password.length < 4) { errEl.textContent = 'Пароль от 4 символов'; return; }

  let { data: existing, error } = await sb.from('users').select('*').eq('login', login).maybeSingle();
  if (error && switchToProxy()) {
    const retry = await sb.from('users').select('*').eq('login', login).maybeSingle();
    existing = retry.data;
    error = retry.error;
  }
  if (error) { errEl.textContent = 'Ошибка базы: ' + error.message; return; }

  if (existing) {
    if (existing.password !== password) { errEl.textContent = 'Неверный пароль'; return; }
    me = existing;
  } else {
    const newUser = { login, password, name: login, bio: 'Привет! Я использую AVibe.', avatar: '' };
    const { error: insErr } = await sb.from('users').insert([newUser]);
    if (insErr) { errEl.textContent = 'Ошибка регистрации: ' + insErr.message; return; }
    me = newUser;
  }
  errEl.textContent = '';
  localStorage.setItem('avibe_user', JSON.stringify(me));
  enterApp();
}

function updateMyCard() {
  document.getElementById('my-name-display').textContent = me.name;
  document.getElementById('my-bio-display').textContent = me.bio || 'Нет описания';
  const img = document.getElementById('my-avatar-mini');
  const fb = document.getElementById('my-avatar-fallback');
  if (me.avatar) {
    img.src = me.avatar;
    img.classList.remove('hidden');
    fb.classList.add('hidden');
  } else {
    fb.textContent = me.name.charAt(0).toUpperCase();
    fb.classList.remove('hidden');
    img.classList.add('hidden');
  }
}

document.getElementById('search-input').oninput = async () => {
  await loadAllUsers();
  renderChatsList();
};

function renderChatsList() {
  const query = document.getElementById('search-input').value.trim().toLowerCase().replace(/^@/, '');
  const container = document.getElementById('chats-list');
  container.innerHTML = '';
  const filtered = usersList.filter(u =>
    u.login !== me.login &&
    (query ? (u.name.toLowerCase().includes(query) || u.login.includes(query)) : activeContacts.has(u.login))
  );
  if (!filtered.length) {
    const emptyText = query ? 'Пользователь не найден' : 'У вас пока нет чатов.<br>Введите @логин друга в поиск выше';
    container.innerHTML = '<div style="text-align:center;color:#94a3b8;font-size:13px;padding:24px 12px;">' + emptyText + '</div>';
    return;
  }
  filtered.forEach(u => {
    const item = document.createElement('div');
    item.className = 'chat-item' + (currentTarget === u.login ? ' active' : '');
    const av = u.avatar
      ? '<img src="' + u.avatar + '" class="avatar">'
: '' + u.name.charAt(0).toUpperCase() + '';
const count = unreadCounts[u.login] || 0;
const badge = count > 0 ? '' + count + '' : '';
const dot = '';
item.innerHTML = '' + av + dot + '' +
'' + escapeHtml(u.name) + '' +
'' + escapeHtml(u.bio || '@' + u.login) + '' + badge;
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
['chat-header', 'messages-container', 'chat-input-bar'].forEach(id => document.getElementById(id).classList.remove('hidden'));
document.getElementById('chat-panel').classList.remove('mobile-hidden');
const box = document.getElementById('messages-container');
box.innerHTML = '';
const { data } = await sb.from('messages').select('*')
.eq('chat_id', getDirectChatId(me.login, targetLogin))
.order('created_at', { ascending: true });
if (data && currentTarget === targetLogin) data.forEach(appendMessage);
}
document.getElementById('back-btn').onclick = () => {
currentTarget = null;
renderChatsList();
document.getElementById('chat-panel').classList.add('mobile-hidden');
};
function updateChatHeader() {
const p = usersList.find(u => u.login === currentTarget);
if (!p) return;
document.getElementById('chat-title').textContent = p.name;
document.getElementById('chat-status').textContent = p.online ? 'в сети' : 'не в сети';
const img = document.getElementById('chat-avatar');
const fb = document.getElementById('chat-avatar-fallback');
if (p.avatar) {
img.src = p.avatar;
img.classList.remove('hidden');
fb.classList.add('hidden');
} else {
fb.textContent = p.name.charAt(0).toUpperCase();
fb.classList.remove('hidden');
img.classList.add('hidden');
}
}
document.getElementById('chat-header-clickable').onclick = () => {
const p = usersList.find(u => u.login === currentTarget);
if (!p) return;
document.getElementById('view-user-name').textContent = p.name;
document.getElementById('view-user-login').textContent = '@' + p.login;
document.getElementById('view-user-bio').textContent = p.bio || 'Пользователь ничего не указал о себе.';
const img = document.getElementById('view-user-avatar');
const fb = document.getElementById('view-user-fallback');
if (p.avatar) {
img.src = p.avatar;
img.classList.remove('hidden');
fb.classList.add('hidden');
} else {
fb.textContent = p.name.charAt(0).toUpperCase();
fb.classList.remove('hidden');
img.classList.add('hidden');
}
document.getElementById('user-info-modal').classList.remove('hidden');
};
document.getElementById('close-user-info-btn').onclick = () => {
document.getElementById('user-info-modal').classList.add('hidden');
};
document.getElementById('open-profile-btn').onclick = () => {
pendingAvatarUrl = me.avatar || '';
document.getElementById('edit-name').value = me.name;
document.getElementById('edit-bio').value = me.bio || '';
const prev = document.getElementById('edit-avatar-preview');
if (pendingAvatarUrl) {
prev.src = pendingAvatarUrl;
prev.classList.remove('hidden');
} else {
prev.classList.add('hidden');
}
document.getElementById('profile-modal').classList.remove('hidden');
};
document.getElementById('avatar-file-input').onchange = async (e) => {
const file = e.target.files[0];
if (!file) return;
const url = await uploadFile(file);
if (url) {
pendingAvatarUrl = url;
const prev = document.getElementById('edit-avatar-preview');
prev.src = url;
prev.classList.remove('hidden');
}
};
document.getElementById('save-profile-btn').onclick = async () => {
const name = document.getElementById('edit-name').value.trim() || me.login;
const bio = document.getElementById('edit-bio').value.trim();
await sb.from('users').update({ name, bio, avatar: pendingAvatarUrl }).eq('login', me.login);
Object.assign(me, { name, bio, avatar: pendingAvatarUrl });
localStorage.setItem('avibe_user', JSON.stringify(me));
updateMyCard();
document.getElementById('profile-modal').classList.add('hidden');
};
document.getElementById('close-profile-btn').onclick = () => {
document.getElementById('profile-modal').classList.add('hidden');
};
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
const ok = await createMessage({ text });
if (ok) playSound('send');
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
const { error } = await sb.from('messages').insert([msg]);
if (error) {
alert('Ошибка базы при отправке: ' + error.message);
return false;
}
appendMessage(msg);
return true;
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
const type = file.type.startsWith('video') ? 'video' : 'image';
const ok = await createMessage({ mediaUrl: url, mediaType: type });
if (ok) playSound('send');
}
e.target.value = '';
};
const recordBtn = document.getElementById('record-btn');
const recBanner = document.getElementById('recording-banner');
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
const blob = new Blob(audioChunks, { type: 'audio/webm' });
const url = await uploadFile(blob, 'voice.webm');
if (url) {
const ok = await createMessage({ mediaUrl: url, mediaType: 'voice' });
if (ok) playSound('send');
}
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
const path = Date.now() + '_' + Math.random().toString(36).slice(2, 7) + '.' + ext;
const { error } = await sb.storage.from('media').upload(path, fileOrBlob);
if (error) { alert('Ошибка загрузки файла: ' + error.message); return null; }
return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
}
function handleIncomingMessage(msg) {
if (!msg.chat_id.startsWith('dm:') || !msg.chat_id.split(':').includes(me.login)) return;
if (msg.sender !== me.login) addContactToList(msg.sender);
const activeId = currentTarget ? getDirectChatId(me.login, currentTarget) : null;
if (msg.chat_id === activeId) {
if (!document.getElementById('msg-' + msg.id)) appendMessage(msg);
if (msg.sender !== me.login) playSound('receive');
} else if (msg.sender !== me.login) {
unreadCounts[msg.sender] = (unreadCounts[msg.sender] || 0) + 1;
renderChatsList();
playSound('receive');
}
}
function appendMessage(msg) {
if (document.getElementById('msg-' + msg.id)) return;
const box = document.getElementById('messages-container');
box.appendChild(buildMessageEl(msg));
box.scrollTop = box.scrollHeight;
}
function buildMessageEl(msg) {
const isMine = msg.sender === me.login;
const row = document.createElement('div');
row.id = 'msg-' + msg.id;
row.className = 'msg-row ' + (isMine ? 'mine' : 'other');
const timeStr = new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
let mediaHtml = '';
if (msg.media_type === 'image') mediaHtml = '';
if (msg.media_type === 'video') mediaHtml = '';
if (msg.media_type === 'voice') mediaHtml = '';
const reactionsHtml = Object.entries(msg.reactions || {}).map(([emoji, users]) =>
'' + emoji + ' ' + users.length + ''
).join('');
const editBtn = isMine && msg.text ? '✏️' : '';
const delBtn = isMine ? '🗑️' : '';
row.innerHTML = '' +
(msg.text ? '' + escapeHtml(msg.text) + '' : '') +
mediaHtml +
(reactionsHtml ? '' + reactionsHtml + '' : '') +
'' + (msg.edited ? 'изм. • ' : '') + timeStr + '' +
'' +
'👍' +
'❤️' +
'🔥' +
editBtn + delBtn + '';
return row;
}
window.toggleReaction = async (id, emoji) => {
const { data } = await sb.from('messages').select('reactions').eq('id', id).single();
if (!data) return;
const reactions = data.reactions || {};
const list = reactions[emoji] || [];
if (list.includes(me.login)) {
reactions[emoji] = list.filter(u => u !== me.login);
if (!reactions[emoji].length) delete reactions[emoji];
} else {
reactions[emoji] = [...list, me.login];
}
await sb.from('messages').update({ reactions }).eq('id', id);
};
window.deleteMessage = async (id) => {
if (confirm('Удалить сообщение?')) await sb.from('messages').delete().eq('id', id);
};
window.editMessage = async (id) => {
const oldText = document.getElementById('msg-' + id).querySelector('.msg-text')?.textContent || '';
const newText = prompt('Редактировать сообщение:', oldText);
if (newText !== null && newText.trim()) {
await sb.from('messages').update({ text: newText.trim(), edited: true }).eq('id', id);
}
};
function escapeHtml(str) {
return String(str)
.replace(/&/g, '&')
.replace(/</g, '<')
.replace(/>/g, '>')
.replace(/"/g, '"');
}
