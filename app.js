const APP_VERSION = 'v1.2';
const APP_UPDATES = new Array(
  {
    version: 'v1.2',
    date: '05.12.2026',
    items: new Array(
      'Добавлен закреплённый чат «Избранное» для заметок и проверки работы сети',
      'Мгновенная синхронизация сообщений с самим собой между ПК и телефоном'
    )
  },
  {
    version: 'v1.1',
    date: '05.12.2026',
    items: new Array(
      'Добавлены Истории (статусы на 24 часа) с фото и цветным фоном',
      'Добавлена чёткая обводка пузырей сообщений',
      'Время сообщения уменьшено и перенесено в правый нижний угол',
      'Панель реакций скрыта — появляется при наведении или нажатии на сообщение'
    )
  },
  {
    version: 'v1.0',
    date: '04.12.2026',
    items: new Array(
      'Запуск мессенджера AVibe в сети',
      'Мгновенная регистрация и поиск друзей по @логину',
      'Текстовые сообщения, реакции, голосовые и медиа',
      'Автопереключение канала связи для ПК и мобильного 4G'
    )
  }
);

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

let me = null, usersList = new Array(), storiesList = new Array(), currentTarget = null, typingTimer = null;
let mediaRecorder = null, audioChunks = new Array(), pendingAvatarUrl = '';
let pendingStoryImg = '', selectedStoryBg = 'linear-gradient(135deg, #2563eb, #7c3aed)';
const unreadCounts = {};
let activeContacts = new Set(), onlineUsers = new Set(), realtimeChannel = null, syncTimer = null;

window.addEventListener('DOMContentLoaded', () => {
  initUpdatesModal();
  initStoriesUI();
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
  listEl.innerHTML = '';
  APP_UPDATES.forEach(u => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid rgba(148,163,184,0.2);';

    const title = document.createElement('div');
    title.style.cssText = 'font-weight: 700; color: #38bdf8; margin-bottom: 4px;';
    title.textContent = u.version + ' (' + u.date + ')';
    wrap.appendChild(title);

    const ul = document.createElement('ul');
    ul.style.cssText = 'margin: 0; padding-left: 18px; color: #e2e8f0;';
    u.items.forEach(text => {
      const li = document.createElement('li');
      li.textContent = text;
      ul.appendChild(li);
    });
    wrap.appendChild(ul);
    listEl.appendChild(wrap);
  });

  btn.onclick = () => modal.classList.remove('hidden');
  closeBtn.onclick = () => modal.classList.add('hidden');
}

function initStoriesUI() {
  document.querySelectorAll('.color-dot').forEach(dot => {
    dot.onclick = () => { selectedStoryBg = dot.dataset.bg; };
  });
  const fileIn = document.getElementById('story-file-input');
  if (fileIn) {
    fileIn.onchange = async (e) => {
      const file = e.target.files.item(0);
      if (!file) return;
      const url = await uploadFile(file);
      if (url) {
        pendingStoryImg = url;
        const prev = document.getElementById('story-preview-img');
        prev.src = url;
        prev.classList.remove('hidden');
      }
    };
  }
  const pubBtn = document.getElementById('publish-story-btn');
  if (pubBtn) {
    pubBtn.onclick = async () => {
      const text = document.getElementById('story-text-input').value.trim();
      if (!text && !pendingStoryImg) return alert('Добавьте текст или фото для истории');
      const story = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        author: me.login,
        text,
        media_url: pendingStoryImg,
        bg_color: selectedStoryBg,
        created_at: Date.now()
      };
      const { error } = await sb.from('stories').insert(new Array(story));
      if (error) return alert('Создайте таблицу stories в Supabase: ' + error.message);
      document.getElementById('add-story-modal').classList.add('hidden');
      document.getElementById('story-text-input').value = '';
      pendingStoryImg = '';
      document.getElementById('story-preview-img').classList.add('hidden');
      await loadStories();
    };
  }
  const closeAdd = document.getElementById('close-add-story-btn');
  if (closeAdd) closeAdd.onclick = () => document.getElementById('add-story-modal').classList.add('hidden');
  const closeView = document.getElementById('close-view-story-btn');
  if (closeView) closeView.onclick = () => document.getElementById('view-story-modal').classList.add('hidden');
}

async function loadStories() {
  const bar = document.getElementById('stories-bar');
  if (!bar) return;
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const { data, error } = await sb.from('stories').select('*').gte('created_at', dayAgo).order('created_at', { ascending: false });
  if (error) return;
  storiesList = data || new Array();
  renderStoriesBar();
}

function renderStoriesBar() {
  const bar = document.getElementById('stories-bar');
  if (!bar) return;
  bar.innerHTML = '';

  const addItem = document.createElement('div');
  addItem.className = 'story-item';
  const addRing = document.createElement('div');
  addRing.className = 'story-ring add-ring';
  const addInner = document.createElement('div');
  addInner.className = 'story-ring-inner';
  addInner.textContent = '+';
  addRing.appendChild(addInner);
  const addLabel = document.createElement('div');
  addLabel.className = 'story-name';
  addLabel.textContent = 'Статус';
  addItem.appendChild(addRing);
  addItem.appendChild(addLabel);
  addItem.onclick = () => document.getElementById('add-story-modal').classList.remove('hidden');
  bar.appendChild(addItem);

  const seenAuthors = new Set();
  storiesList.forEach(s => {
    if (seenAuthors.has(s.author)) return;
    seenAuthors.add(s.author);
    const u = usersList.find(x => x.login === s.author) || { name: s.author, avatar: '' };
    const item = document.createElement('div');
    item.className = 'story-item';

    const ring = document.createElement('div');
    ring.className = 'story-ring';
    const inner = document.createElement('div');
    inner.className = 'story-ring-inner';
    if (u.avatar) {
      const img = document.createElement('img');
      img.src = u.avatar;
      inner.appendChild(img);
    } else {
      inner.textContent = u.name.charAt(0).toUpperCase();
    }
    ring.appendChild(inner);

    const label = document.createElement('div');
    label.className = 'story-name';
    label.textContent = u.name;

    item.appendChild(ring);
    item.appendChild(label);
    item.onclick = () => openStoryViewer(s);
    bar.appendChild(item);
  });
}

function openStoryViewer(story) {
  const modal = document.getElementById('view-story-modal');
  const bg = document.getElementById('story-viewer-bg');
  const u = usersList.find(x => x.login === story.author);
  bg.style.background = story.bg_color || 'linear-gradient(135deg, #2563eb, #7c3aed)';
  document.getElementById('story-viewer-author').textContent = u ? u.name : '@' + story.author;
  document.getElementById('story-viewer-time').textContent = new Date(story.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const img = document.getElementById('story-viewer-img');
  if (story.media_url) {
    img.src = story.media_url;
    img.classList.remove('hidden');
  } else {
    img.classList.add('hidden');
  }
  document.getElementById('story-viewer-text').textContent = story.text || '';
  const delBtn = document.getElementById('delete-story-btn');
  if (story.author === me.login) {
    delBtn.classList.remove('hidden');
    delBtn.onclick = async () => {
      await sb.from('stories').delete().eq('id', story.id);
      modal.classList.add('hidden');
      await loadStories();
    };
  } else {
    delBtn.classList.add('hidden');
  }
  modal.classList.remove('hidden');
}

async function enterApp() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-screen').classList.remove('hidden');
  const saved = JSON.parse(localStorage.getItem('avibe_chats_' + me.login) || '[]');
  activeContacts = new Set(saved);
  updateMyCard();
  renderChatsList();
  await loadAllUsers();
  await loadStories();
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
renderStoriesBar();
if (currentTarget) updateChatHeader();
}
function setupRealtime() {
if (realtimeChannel) sb.removeChannel(realtimeChannel);
realtimeChannel = sb.channel('avibe-global', {
config: { presence: { key: me.login } }
});
realtimeChannel
.on('postgres_changes', { event: '', schema: 'public', table: 'messages' }, (p) => {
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
.on('postgres_changes', { event: '', schema: 'public', table: 'users' }, loadAllUsers)
.on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, loadStories)
.on('broadcast', { event: 'typing' }, ({ payload }) => {
if (currentTarget === payload.from && payload.target === me.login && payload.from !== me.login) {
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
localStorage.setItem('avibe_chats_' + me.login, JSON.stringify(Array.from(activeContacts)));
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
function getDirectChatId(u1, u2) {
const pair = new Array(u1, u2).sort();
return 'dm:' + pair.join(':');
}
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
let { data: existing, error } = await sb.from('users').select('').eq('login', login).maybeSingle();
if (error && switchToProxy()) {
const retry = await sb.from('users').select('').eq('login', login).maybeSingle();
existing = retry.data;
error = retry.error;
}
if (error) { errEl.textContent = 'Ошибка базы: ' + error.message; return; }
if (existing) {
if (existing.password !== password) { errEl.textContent = 'Неверный пароль'; return; }
me = existing;
} else {
const newUser = { login, password, name: login, bio: 'Привет! Я использую AVibe.', avatar: '' };
const { error: insErr } = await sb.from('users').insert(new Array(newUser));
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
const showSaved = !query || 'избранное'.includes(query) || 'заметки'.includes(query) || me.login.includes(query);
if (showSaved) {
const favItem = document.createElement('div');
favItem.className = 'chat-item' + (currentTarget === me.login ? ' active' : '');
const favWrap = document.createElement('div');
favWrap.className = 'avatar-wrap';
const favFb = document.createElement('div');
favFb.className = 'avatar-fallback';
favFb.textContent = '🔖';
favWrap.appendChild(favFb);
const favInfo = document.createElement('div');
favInfo.className = 'chat-item-info';
const favName = document.createElement('div');
favName.className = 'chat-item-name';
favName.textContent = 'Избранное';
const favSub = document.createElement('div');
favSub.className = 'chat-item-sub';
favSub.textContent = 'Заметки и проверка работы сети';
favInfo.appendChild(favName);
favInfo.appendChild(favSub);
favItem.appendChild(favWrap);
favItem.appendChild(favInfo);
favItem.onclick = () => selectChat(me.login);
container.appendChild(favItem);
}
const filtered = usersList.filter(u =>
u.login !== me.login &&
(query ? (u.name.toLowerCase().includes(query) || u.login.includes(query)) : activeContacts.has(u.login))
);
if (!filtered.length && !showSaved) {
const emptyEl = document.createElement('div');
emptyEl.style.cssText = 'text-align:center;color:#94a3b8;font-size:13px;padding:24px 12px;';
emptyEl.textContent = query ? 'Пользователь не найден' : 'Введите @логин друга в поиск выше';
container.appendChild(emptyEl);
return;
}
filtered.forEach(u => {
const item = document.createElement('div');
item.className = 'chat-item' + (currentTarget === u.login ? ' active' : '');
const avWrap = document.createElement('div');
avWrap.className = 'avatar-wrap';
if (u.avatar) {
const img = document.createElement('img');
img.src = u.avatar;
img.className = 'avatar';
avWrap.appendChild(img);
} else {
const fb = document.createElement('div');
fb.className = 'avatar-fallback';
fb.textContent = u.name.charAt(0).toUpperCase();
avWrap.appendChild(fb);
}
const dot = document.createElement('span');
dot.className = 'status-dot' + (u.online ? ' online' : '');
avWrap.appendChild(dot);
const info = document.createElement('div');
info.className = 'chat-item-info';
const nameEl = document.createElement('div');
nameEl.className = 'chat-item-name';
nameEl.textContent = u.name;
const subEl = document.createElement('div');
subEl.className = 'chat-item-sub';
subEl.textContent = u.bio || '@' + u.login;
info.appendChild(nameEl);
info.appendChild(subEl);
item.appendChild(avWrap);
item.appendChild(info);
const count = unreadCounts[u.login] || 0;
if (count > 0) {
const badge = document.createElement('div');
badge.className = 'unread-badge';
badge.textContent = count;
item.appendChild(badge);
}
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
new Array('chat-header', 'messages-container', 'chat-input-bar').forEach(id => document.getElementById(id).classList.remove('hidden'));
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
const img = document.getElementById('chat-avatar');
const fb = document.getElementById('chat-avatar-fallback');
if (currentTarget === me.login) {
document.getElementById('chat-title').textContent = 'Избранное';
document.getElementById('chat-status').textContent = 'облачное хранилище • сеть подключена';
fb.textContent = '🔖';
fb.classList.remove('hidden');
img.classList.add('hidden');
return;
}
const p = usersList.find(u => u.login === currentTarget);
if (!p) return;
document.getElementById('chat-title').textContent = p.name;
document.getElementById('chat-status').textContent = p.online ? 'в сети' : 'не в сети';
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
const p = usersList.find(u => u.login === currentTarget) || me;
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
const file = e.target.files.item(0);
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
const { error } = await sb.from('messages').insert(new Array(msg));
if (error) {
alert('Ошибка базы при отправке: ' + error.message);
return false;
}
appendMessage(msg);
return true;
}
function sendTypingState(isTyping) {
if (!realtimeChannel || !currentTarget || currentTarget === me.login) return;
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
const file = e.target.files.item(0);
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
audioChunks = new Array();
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
const timeStr = new Date(msg.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const bubble = document.createElement('div');
bubble.className = 'msg-bubble';
if (msg.text) {
const textDiv = document.createElement('div');
textDiv.className = 'msg-text';
textDiv.textContent = msg.text;
bubble.appendChild(textDiv);
}
if (msg.media_type === 'image') {
const img = document.createElement('img');
img.src = msg.media_url;
img.className = 'msg-media';
bubble.appendChild(img);
} else if (msg.media_type === 'video') {
const vid = document.createElement('video');
vid.src = msg.media_url;
vid.className = 'msg-media';
vid.controls = true;
bubble.appendChild(vid);
} else if (msg.media_type === 'voice') {
const aud = document.createElement('audio');
aud.src = msg.media_url;
aud.className = 'msg-audio';
aud.controls = true;
bubble.appendChild(aud);
}
const reactEntries = Object.entries(msg.reactions || {});
if (reactEntries.length) {
const rList = document.createElement('div');
rList.className = 'reactions-list';
reactEntries.forEach(pair => {
const emoji = pair.at(0);
const users = pair.at(1);
const chip = document.createElement('span');
chip.className = 'reaction-chip';
chip.textContent = emoji + ' ' + users.length;
chip.onclick = (e) => {
e.stopPropagation();
toggleReaction(msg.id, emoji);
};
rList.appendChild(chip);
});
bubble.appendChild(rList);
}
const meta = document.createElement('div');
meta.className = 'msg-meta';
meta.textContent = (msg.edited ? 'изм. • ' : '') + timeStr;
bubble.appendChild(meta);
const tools = document.createElement('div');
tools.className = 'msg-tools';
new Array('👍', '❤️', '🔥').forEach(emoji => {
const btn = document.createElement('button');
btn.textContent = emoji;
btn.onclick = (e) => {
e.stopPropagation();
toggleReaction(msg.id, emoji);
};
tools.appendChild(btn);
});
if (isMine && msg.text) {
const edBtn = document.createElement('button');
edBtn.textContent = '✏️';
edBtn.onclick = (e) => {
e.stopPropagation();
editMessage(msg.id);
};
tools.appendChild(edBtn);
}
if (isMine) {
const delBtn = document.createElement('button');
delBtn.textContent = '🗑️';
delBtn.onclick = (e) => {
e.stopPropagation();
deleteMessage(msg.id);
};
tools.appendChild(delBtn);
}
bubble.onclick = () => {
const wasOpen = row.classList.contains('show-tools');
document.querySelectorAll('.msg-row.show-tools').forEach(el => el.classList.remove('show-tools'));
if (!wasOpen) row.classList.add('show-tools');
};
row.appendChild(bubble);
row.appendChild(tools);
return row;
}
window.toggleReaction = async (id, emoji) => {
const { data } = await sb.from('messages').select('reactions').eq('id', id).single();
if (!data) return;
const reactions = data.reactions || {};
const list = reactions[emoji] || new Array();
if (list.includes(me.login)) {
reactions[emoji] = list.filter(u => u !== me.login);
if (!reactions[emoji].length) delete reactions[emoji];
} else {
reactions[emoji] = list.concat(new Array(me.login));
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
