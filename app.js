// === ЧАСТЬ 1 ИЗ 4 ===
const APP_VERSION = 'v4.2';
const APP_UPDATES = [
  {
    version: 'v4.2',
    date: '22.12.2026',
    items: [
      'Переключение камеры (🔄) прямо во время записи видеокружка (фронтальная ↔ основная)',
      'Открытие любого видеокружка на полный экран по кнопке ⛶ со звуком и скачиванием'
    ]
  },
  {
    version: 'v4.1',
    date: '20.12.2026',
    items: [
      'Отдельное окно «Контакты» (👥), добавление в контакты из профиля и выбор участников галочками при создании группы/канала'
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

let me = null, usersList = [], groupsList = [], allCommunities = [], storiesList = [];
let currentTarget = null, currentChatType = 'dm', typingTimer = null;
let mediaRecorder = null, audioChunks = [], pendingAvatarUrl = '';
let vnoteRecorder = null, vnoteChunks = [], vnoteStream = null, vnoteTimerInt = null, vnoteFacing = 'user';
let pendingStoryImg = '', selectedStoryBg = 'linear-gradient(135deg, #2563eb, #7c3aed)';
let replyToMsg = null, forwardMsgData = null;
let expireSeconds = 0, isScreenSharing = false;
const unreadCounts = {};
const lastMessagesMap = {};
let activeContacts = new Set(), savedContacts = new Set(), blockedUsers = new Set(), pinnedChats = new Set(), onlineUsers = new Set(), realtimeChannel = null, syncTimer = null;
const notifiedMsgIds = new Set();
let lastCheckTimestamp = Date.now();

let peerConnection = null, localStream = null, activeCallPeer = null, activeCallIsVideo = false, pendingOffer = null;
let iceCandidatesQueue = [];
const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
  ],
  iceCandidatePoolSize: 10
};

const EMOJI_LIST = [
  '😀','😂','🤣','😊','😍','🥰','😘','😎','🤔','😴',
  '😭','😡','🤯','🥳','🥺','👍','👎','❤️','🔥','✨',
  '🎉','💯','🙏','👏','🤝','👀','💀','🤡','🚀','⭐'
];

function applyTheme(themeName) {
  document.body.classList.remove('theme-emerald', 'theme-purple', 'theme-light', 'theme-monochrome');
  if (themeName && themeName !== 'default') document.body.classList.add('theme-' + themeName);
  localStorage.setItem('avibe_theme', themeName || 'default');
}

function applyWallpaper(wpName) {
  const box = document.getElementById('messages-container');
  if (!box) return;
  box.classList.remove('wp-dots', 'wp-aurora', 'wp-sunset', 'wp-matrix');
  if (wpName && wpName !== 'none') box.classList.add('wp-' + wpName);
  localStorage.setItem('avibe_wallpaper', wpName || 'none');
}

function saveBlockedList() {
  if (!me) return;
  localStorage.setItem('avibe_blocked_' + me.login, JSON.stringify(Array.from(blockedUsers)));
}

function savePinnedChats() {
  if (!me) return;
  localStorage.setItem('avibe_pinned_chats_' + me.login, JSON.stringify(Array.from(pinnedChats)));
}

function saveContactsBook() {
  if (!me) return;
  localStorage.setItem('avibe_book_' + me.login, JSON.stringify(Array.from(savedContacts)));
}

function requestSystemNotifications() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

function showSystemNotification(title, body, targetId, chatType) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, { body: body || 'Новое сообщение', tag: 'avibe-' + targetId });
    n.onclick = () => { window.focus(); if (targetId) selectChat(targetId, chatType || 'dm'); n.close(); };
  } catch (e) {}
}

function generateFiveDigitId(existingUids) {
  let code = '';
  do { code = String(Math.floor(10000 + Math.random() * 90000)); } while (existingUids && existingUids.includes(code));
  return code;
}

window.addEventListener('DOMContentLoaded', () => {
  applyTheme(localStorage.getItem('avibe_theme') || 'default');
  applyWallpaper(localStorage.getItem('avibe_wallpaper') || 'none');
  initUpdatesModal();
  initStoriesUI();
  initContactsUI();
  initGroupsUI();
  initDmActionsUI();
  initV2FeaturesUI();
  initPollsUI();
  initCallsUI();
  initSecurityUI();
  initV3FeaturesUI();
  initV4FeaturesUI();

  const savedUser = localStorage.getItem('avibe_user');
  if (savedUser) {
    try {
      me = JSON.parse(savedUser);
      const savedPin = localStorage.getItem('avibe_pin_' + me.login);
      if (savedPin && savedPin.length === 4) showPinLockScreen(savedPin);
      else enterApp();
    } catch (e) { localStorage.removeItem('avibe_user'); }
  }
});

function initContactsUI() {
  const modal = document.getElementById('contacts-modal');
  document.getElementById('open-contacts-btn').onclick = async () => {
    await loadAllUsers();
    renderContactsModal();
    modal.classList.remove('hidden');
  };
  document.getElementById('close-contacts-btn').onclick = () => modal.classList.add('hidden');

  document.getElementById('add-contact-by-uid-btn').onclick = async () => {
    const cleanId = document.getElementById('add-contact-uid-input').value.trim().replace(/^#/, '');
    if (!cleanId) return;
    await loadAllUsers();
    const found = usersList.find(u => u.uid === cleanId && u.login !== me.login);
    if (!found) return alert('Пользователь с ID #' + cleanId + ' не найден');
    savedContacts.add(found.login);
    saveContactsBook();
    addContactToList(found.login);
    document.getElementById('add-contact-uid-input').value = '';
    renderContactsModal();
    renderChatsList();
  };
}

function renderContactsModal() {
  const list = document.getElementById('contacts-modal-list');
  if (!list) return;
  list.innerHTML = '';
  const contacts = usersList.filter(u => u.login !== me.login && savedContacts.has(u.login));
  if (!contacts.length) {
    list.innerHTML = '<div style="text-align:center; color:var(--text-muted); font-size:13px; padding:18px 8px;">У вас пока нет сохранённых контактов. Добавьте друга по 5-значному ID выше или из его профиля.</div>';
    return;
  }
  contacts.forEach(u => {
    const row = document.createElement('div');
    row.className = 'contact-book-item';
    const left = document.createElement('div');
    left.style.cssText = 'display:flex; align-items:center; gap:10px; min-width:0; flex:1;';
    const stEmoji = u.status_emoji ? (' ' + u.status_emoji) : '';
    const firstChar = (u.name || u.login || 'U').charAt(0).toUpperCase();
    const statusText = u.online ? 'в сети' : 'не в сети';
    left.innerHTML = '<div class="avatar-fallback" style="width:36px; height:36px; font-size:15px;">' + firstChar + '</div>' +
      '<div style="min-width:0; flex:1;">' +
        '<div style="font-weight:700; font-size:14px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></div>' +
        '<div style="font-size:12px; color:var(--text-muted);">ID: #' + (u.uid || '-----') + ' • ' + statusText + '</div>' +
      '</div>';
    left.querySelector('div > div').textContent = (u.name || u.login || 'Пользователь') + stEmoji;
    left.onclick = () => {
      document.getElementById('contacts-modal').classList.add('hidden');
      selectChat(u.login, 'dm');
    };

    const delBtn = document.createElement('button');
    delBtn.className = 'pinned-unpin-btn';
    delBtn.title = 'Убрать из контактов';
    delBtn.textContent = '✕';
    delBtn.onclick = (e) => {
      e.stopPropagation();
      savedContacts.delete(u.login);
      saveContactsBook();
      renderContactsModal();
    };

    row.appendChild(left);
    row.appendChild(delBtn);
    list.appendChild(row);
  });
}

function initV4FeaturesUI() {
  const extraBtn = document.getElementById('toggle-extra-btn');
  const extraMenu = document.getElementById('extra-tools-menu');
  if (extraBtn && extraMenu) {
    extraBtn.onclick = () => extraMenu.classList.toggle('hidden');
  }

  const vnoteBtn = document.getElementById('video-note-btn');
  const vnoteModal = document.getElementById('video-note-modal');
  const vnoteLive = document.getElementById('video-note-live');
  const vnoteTimer = document.getElementById('video-note-timer');
  const switchCamBtn = document.getElementById('switch-vnote-cam-btn');
  let vnoteSec = 0;

  const closeVnoteCamera = () => {
    clearInterval(vnoteTimerInt);
    if (vnoteStream) { vnoteStream.getTracks().forEach(t => t.stop()); vnoteStream = null; }
    if (vnoteLive) vnoteLive.srcObject = null;
    if (vnoteModal) vnoteModal.classList.add('hidden');
  };

  const getSupportedVideoMime = () => {
    const types = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    for (const t of types) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
    }
    return '';
  };

  const startVnoteRecording = async (facing, resetTimer) => {
    if (vnoteStream) vnoteStream.getTracks().forEach(t => t.stop());
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing },
      audio: true
    });
    vnoteStream = stream;
    if (vnoteLive) {
      vnoteLive.srcObject = stream;
      vnoteLive.classList.toggle('rear-cam', facing === 'environment');
      await vnoteLive.play().catch(() => {});
    }

    if (resetTimer) {
      vnoteChunks = [];
      vnoteSec = 0;
      if (vnoteTimer) vnoteTimer.textContent = '0:00';
      clearInterval(vnoteTimerInt);
      vnoteTimerInt = setInterval(() => {
        vnoteSec++;
        if (vnoteTimer) vnoteTimer.textContent = Math.floor(vnoteSec / 60) + ':' + String(vnoteSec % 60).padStart(2, '0');
        if (vnoteSec >= 60) document.getElementById('stop-send-vnote-btn')?.click();
      }, 1000);
    }

    const mime = getSupportedVideoMime();
    vnoteRecorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    vnoteRecorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) vnoteChunks.push(e.data); };
    vnoteRecorder.start(250);
  };

  if (switchCamBtn) {
    switchCamBtn.onclick = async () => {
      const nextFacing = vnoteFacing === 'user' ? 'environment' : 'user';
      try {
        if (vnoteRecorder && vnoteRecorder.state !== 'inactive') {
          vnoteRecorder.onstop = null;
          vnoteRecorder.stop();
        }
        await startVnoteRecording(nextFacing, false);
        vnoteFacing = nextFacing;
      } catch (e) {
        alert('Вторая камера недоступна на этом устройстве');
        await startVnoteRecording(vnoteFacing, false).catch(() => {});
      }
    };
  }

  if (vnoteBtn && vnoteModal) {
    vnoteBtn.onclick = async () => {
      if (!currentTarget) return;
      if (currentChatType === 'dm' && blockedUsers.has(currentTarget)) return alert('Сначала разблокируйте пользователя.');
      try {
        vnoteFacing = 'user';
        vnoteModal.classList.remove('hidden');
        await startVnoteRecording('user', true);
      } catch (err) {
        closeVnoteCamera();
        alert('Не удалось включить камеру/микрофон: ' + err.message);
      }
    };
  }

  const cancelVnoteBtn = document.getElementById('cancel-vnote-btn');
  if (cancelVnoteBtn) {
    cancelVnoteBtn.onclick = () => {
      if (vnoteRecorder && vnoteRecorder.state !== 'inactive') {
        vnoteRecorder.onstop = null;
        vnoteRecorder.stop();
      }
      closeVnoteCamera();
    };
  }

  const stopSendVnoteBtn = document.getElementById('stop-send-vnote-btn');
  if (stopSendVnoteBtn) {
    stopSendVnoteBtn.onclick = () => {
      const finishAndUpload = async () => {
        const mime = getSupportedVideoMime() || 'video/webm';
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(vnoteChunks, { type: mime });
        closeVnoteCamera();
        if (!blob.size) return alert('Пустая запись, попробуйте ещё раз');
        const url = await uploadFile(blob, 'videonote.' + ext);
        if (url && await createMessage({ mediaUrl: url, mediaType: 'videonote', fileName: 'videonote.' + ext })) playSound('send');
      };

      if (!vnoteRecorder || vnoteRecorder.state === 'inactive') {
        finishAndUpload();
        return;
      }
      vnoteRecorder.onstop = finishAndUpload;
      vnoteRecorder.stop();
    };
  }

  const vnoteViewerModal = document.getElementById('vnote-viewer-modal');
  const vnoteViewerVid = document.getElementById('vnote-viewer-video');
  const closeVnoteViewerBtn = document.getElementById('close-vnote-viewer-btn');
  if (closeVnoteViewerBtn && vnoteViewerModal && vnoteViewerVid) {
    closeVnoteViewerBtn.onclick = () => {
      vnoteViewerVid.pause();
      vnoteViewerVid.src = '';
      vnoteViewerModal.classList.add('hidden');
    };
  }

  const clModal = document.getElementById('checklist-modal');
  const openClBtn = document.getElementById('open-checklist-btn');
  if (openClBtn && clModal) {
    openClBtn.onclick = () => {
      extraMenu?.classList.add('hidden');
      document.getElementById('cl-title-input').value = '';
      document.getElementById('cl-items-input').value = '';
      clModal.classList.remove('hidden');
    };
  }
  const closeClBtn = document.getElementById('close-cl-btn');
  if (closeClBtn) closeClBtn.onclick = () => clModal.classList.add('hidden');

  const confirmClBtn = document.getElementById('confirm-cl-btn');
  if (confirmClBtn) {
    confirmClBtn.onclick = async () => {
      const title = document.getElementById('cl-title-input').value.trim() || 'Чек-лист';
      const lines = document.getElementById('cl-items-input').value.split('\n').map(s => s.trim()).filter(Boolean);
      if (!lines.length) return alert('Добавьте хотя бы один пункт');
      clModal.classList.add('hidden');
      const ok = await createMessage({
        text: '',
        pollData: { type: 'checklist', title, items: lines.map(t => ({ text: t, done: false })) }
      });
      if (ok) playSound('send');
    };
  }

  const sendTttBtn = document.getElementById('send-ttt-btn');
  if (sendTttBtn) {
    sendTttBtn.onclick = async () => {
      extraMenu?.classList.add('hidden');
      const ok = await createMessage({
        text: '',
        pollData: { type: 'ttt', board: Array(9).fill(''), turn: 'X', playerX: me.login, playerO: '', winner: '' }
      });
      if (ok) playSound('send');
    };
  }

  const schedModal = document.getElementById('schedule-modal');
  const openSchedBtn = document.getElementById('open-schedule-btn');
  if (openSchedBtn && schedModal) {
    openSchedBtn.onclick = () => {
      extraMenu?.classList.add('hidden');
      document.getElementById('sched-text-input').value = document.getElementById('msg-input').value.trim();
      const dt = new Date(Date.now() + 5 * 60000);
      dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
      document.getElementById('sched-time-input').value = dt.toISOString().slice(0, 16);
      schedModal.classList.remove('hidden');
    };
  }
  const closeSchedBtn = document.getElementById('close-sched-btn');
  if (closeSchedBtn) closeSchedBtn.onclick = () => schedModal.classList.add('hidden');

  const confirmSchedBtn = document.getElementById('confirm-sched-btn');
  if (confirmSchedBtn) {
    confirmSchedBtn.onclick = () => {
      const text = document.getElementById('sched-text-input').value.trim();
      const timeVal = document.getElementById('sched-time-input').value;
      if (!text || !timeVal) return alert('Введите текст и выберите время');
      const sendAt = new Date(timeVal).getTime();
      if (sendAt <= Date.now()) return alert('Выберите время в будущем');
      const chatId = getActiveChatId();
      if (!chatId) return;
      const key = 'avibe_sched_' + me.login;
      const list = JSON.parse(localStorage.getItem(key) || '[]');
      list.push({ id: Date.now().toString(36), chat_id: chatId, text, sendAt });
      localStorage.setItem(key, JSON.stringify(list));
      document.getElementById('msg-input').value = '';
      schedModal.classList.add('hidden');
      alert('Сообщение запланировано на ' + new Date(sendAt).toLocaleString('ru-RU'));
    };
  }

  const exportBtn = document.getElementById('export-chat-btn');
  if (exportBtn) {
    exportBtn.onclick = async () => {
      const chatId = getActiveChatId();
      if (!chatId) return;
      const { data } = await sb.from('messages').select('*').eq('chat_id', chatId).order('created_at', { ascending: true });
      if (!data || !data.length) return alert('Переписка пуста');
      const lines = data.map(m => {
        const d = new Date(m.created_at).toLocaleString('ru-RU');
        const u = usersList.find(x => x.login === m.sender);
        const author = u ? u.name : m.sender;
        const content = m.text || (m.media_type ? '[' + m.media_type + ']' : '[интерактив]');
        return '[' + d + '] ' + author + ': ' + content;
      });
      const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'AVibe_chat_' + Date.now() + '.txt';
      a.click();
    };
  }

  const clearHistBtn = document.getElementById('clear-history-btn');
  if (clearHistBtn) {
    clearHistBtn.onclick = async () => {
      const chatId = getActiveChatId();
      if (!chatId || !confirm('Очистить всю историю сообщений в этом чате?')) return;
      await sb.from('messages').delete().eq('chat_id', chatId);
      document.getElementById('messages-container').innerHTML = '';
      delete lastMessagesMap[chatId];
      renderChatsList();
      document.getElementById('user-info-modal').classList.add('hidden');
    };
  }
}
// === КОНЕЦ ЧАСТИ 1 ИЗ 4 ===
// === ЧАСТЬ 2 ИЗ 4 ===
window.toggleChecklistItem = async (msgId, itemIdx) => {
  const { data } = await sb.from('messages').select('*').eq('id', msgId).single();
  if (!data || !data.poll_data || data.poll_data.type !== 'checklist') return;
  const cl = data.poll_data;
  if (cl.items[itemIdx]) cl.items[itemIdx].done = !cl.items[itemIdx].done;
  const { error } = await sb.from('messages').update({ poll_data: cl }).eq('id', msgId);
  if (!error) { data.poll_data = cl; document.getElementById('msg-' + msgId)?.replaceWith(buildMessageEl(data)); }
};

window.playTttMove = async (msgId, cellIdx) => {
  const { data } = await sb.from('messages').select('*').eq('id', msgId).single();
  if (!data || !data.poll_data || data.poll_data.type !== 'ttt') return;
  const g = data.poll_data;
  if (g.winner || g.board[cellIdx]) return;
  if (g.turn === 'X' && g.playerX !== me.login) return;
  if (g.turn === 'O') {
    if (!g.playerO && me.login !== g.playerX) g.playerO = me.login;
    else if (g.playerO !== me.login) return;
  }
  g.board[cellIdx] = g.turn;
  const wins = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a, b, c] of wins) {
    if (g.board[a] && g.board[a] === g.board[b] && g.board[a] === g.board[c]) {
      g.winner = g.board[a];
      break;
    }
  }
  if (!g.winner && !g.board.includes('')) g.winner = 'DRAW';
  if (!g.winner) g.turn = g.turn === 'X' ? 'O' : 'X';
  const { error } = await sb.from('messages').update({ poll_data: g }).eq('id', msgId);
  if (!error) { data.poll_data = g; document.getElementById('msg-' + msgId)?.replaceWith(buildMessageEl(data)); }
};

function initV3FeaturesUI() {
  const timerBtn = document.getElementById('timer-btn');
  const steps = [0, 10, 30, 60];
  if (timerBtn) {
    timerBtn.onclick = () => {
      const idx = (steps.indexOf(expireSeconds) + 1) % steps.length;
      expireSeconds = steps[idx];
      if (expireSeconds === 0) {
        timerBtn.textContent = '⏱️ Таймер: выкл';
        timerBtn.classList.remove('active-chip');
      } else {
        timerBtn.textContent = '⏱️ Таймер: ' + expireSeconds + 'с';
        timerBtn.classList.add('active-chip');
      }
    };
  }

  const pinChatBtn = document.getElementById('pin-chat-btn');
  if (pinChatBtn) {
    pinChatBtn.onclick = () => {
      if (!currentTarget) return;
      if (pinnedChats.has(currentTarget)) pinnedChats.delete(currentTarget);
      else pinnedChats.add(currentTarget);
      savePinnedChats();
      pinChatBtn.classList.toggle('pinned-active', pinnedChats.has(currentTarget));
      renderChatsList();
    };
  }

  const drawModal = document.getElementById('draw-modal');
  const canvas = document.getElementById('sketch-canvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  let drawing = false, brushColor = '#38bdf8';

  const openDrawBtn = document.getElementById('open-draw-btn');
  if (openDrawBtn && drawModal) {
    openDrawBtn.onclick = () => {
      document.getElementById('extra-tools-menu')?.classList.add('hidden');
      if (!currentTarget) return;
      if (currentChatType === 'dm' && blockedUsers.has(currentTarget)) return alert('Сначала разблокируйте пользователя.');
      if (ctx) { ctx.fillStyle = '#090d16'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      drawModal.classList.remove('hidden');
    };
  }
  const closeDrawBtn = document.getElementById('close-draw-btn');
  if (closeDrawBtn && drawModal) closeDrawBtn.onclick = () => drawModal.classList.add('hidden');

  const clearCanvasBtn = document.getElementById('clear-canvas-btn');
  if (clearCanvasBtn) {
    clearCanvasBtn.onclick = () => {
      if (ctx) { ctx.fillStyle = '#090d16'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    };
  }

  document.querySelectorAll('.draw-color').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.draw-color').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      brushColor = btn.dataset.color;
    };
  });

  if (canvas && ctx) {
    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: (clientX - rect.left) * (canvas.width / rect.width), y: (clientY - rect.top) * (canvas.height / rect.height) };
    };
    const startDraw = (e) => { drawing = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
    const moveDraw = (e) => { if (!drawing) return; e.preventDefault(); const p = getPos(e); ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.strokeStyle = brushColor; ctx.lineTo(p.x, p.y); ctx.stroke(); };
    const endDraw = () => { drawing = false; };

    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', moveDraw);
    window.addEventListener('mouseup', endDraw);
    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove', moveDraw, { passive: false });
    canvas.addEventListener('touchend', endDraw);

    const sendSketchBtn = document.getElementById('send-sketch-btn');
    if (sendSketchBtn) {
      sendSketchBtn.onclick = () => {
        canvas.toBlob(async (blob) => {
          if (!blob) return;
          drawModal?.classList.add('hidden');
          const url = await uploadFile(blob, 'sketch.png');
          if (url && await createMessage({ mediaUrl: url, mediaType: 'image', fileName: 'sketch.png' })) playSound('send');
        }, 'image/png');
      };
    }
  }
}

function showPinLockScreen(expectedPin) {
  const lockScreen = document.getElementById('pin-lock-screen');
  const pinInput = document.getElementById('pin-unlock-input');
  const pinErr = document.getElementById('pin-unlock-error');
  const authScreen = document.getElementById('auth-screen');
  const unlockBtn = document.getElementById('pin-unlock-btn');
  const forgotBtn = document.getElementById('pin-forgot-btn');

  if (!lockScreen || !pinInput || !pinErr) return;

  authScreen?.classList.add('hidden');
  lockScreen.classList.remove('hidden');
  pinInput.value = '';
  pinErr.textContent = '';

  const tryUnlock = () => {
    if (pinInput.value.trim() === expectedPin) {
      lockScreen.classList.add('hidden');
      enterApp();
    } else {
      pinErr.textContent = 'Неверный PIN-код';
      pinInput.value = '';
    }
  };
  if (unlockBtn) unlockBtn.onclick = tryUnlock;
  pinInput.onkeydown = (e) => { if (e.key === 'Enter') tryUnlock(); };
  if (forgotBtn) {
    forgotBtn.onclick = () => { localStorage.removeItem('avibe_user'); location.reload(); };
  }
}

function initSecurityUI() {
  const delBtn = document.getElementById('delete-account-btn');
  if (!delBtn) return;
  delBtn.onclick = async () => {
    if (!me || !confirm('Удалить аккаунт «' + me.name + '» навсегда?')) return;
    const checkLogin = prompt('Введите ваш логин (' + me.login + ') для подтверждения:');
    if (!checkLogin || checkLogin.trim().toLowerCase() !== me.login) return alert('Логин не совпал.');
    await sb.from('stories').delete().eq('author', me.login);
    await sb.from('messages').delete().eq('sender', me.login);
    const { error } = await sb.from('users').delete().eq('login', me.login);
    if (error) return alert('Ошибка: ' + error.message);
    localStorage.removeItem('avibe_user');
    localStorage.removeItem('avibe_pin_' + me.login);
    localStorage.removeItem('avibe_chats_' + me.login);
    localStorage.removeItem('avibe_book_' + me.login);
    localStorage.removeItem('avibe_blocked_' + me.login);
    localStorage.removeItem('avibe_pinned_chats_' + me.login);
    location.reload();
  };
}

function initPollsUI() {
  const modal = document.getElementById('poll-modal');
  const openPollBtn = document.getElementById('open-poll-btn');
  const closePollBtn = document.getElementById('close-poll-btn');
  const confirmPollBtn = document.getElementById('confirm-create-poll-btn');

  if (openPollBtn && modal) {
    openPollBtn.onclick = () => {
      document.getElementById('extra-tools-menu')?.classList.add('hidden');
      document.getElementById('poll-question-input').value = '';
      document.querySelectorAll('.poll-opt-input').forEach(i => i.value = '');
      modal.classList.remove('hidden');
    };
  }
  if (closePollBtn && modal) closePollBtn.onclick = () => modal.classList.add('hidden');
  if (confirmPollBtn) {
    confirmPollBtn.onclick = async () => {
      const question = document.getElementById('poll-question-input').value.trim();
      const opts = Array.from(document.querySelectorAll('.poll-opt-input')).map(i => i.value.trim()).filter(Boolean);
      if (!question) return alert('Введите вопрос опроса');
      if (opts.length < 2) return alert('Минимум 2 варианта ответа');
      const ok = await createMessage({
        text: '',
        pollData: { question, options: opts, votes: {} }
      });
      modal?.classList.add('hidden');
      if (ok) playSound('send');
    };
  }
}

function initCallsUI() {
  const minBtn = document.getElementById('minimize-call-btn');
  const miniPill = document.getElementById('call-mini-pill');
  if (minBtn && miniPill) {
    minBtn.onclick = () => {
      document.getElementById('call-modal')?.classList.add('hidden');
      document.getElementById('call-mini-text').textContent = '📞 ' + document.getElementById('call-peer-name').textContent;
      miniPill.classList.remove('hidden');
    };
    miniPill.onclick = () => {
      miniPill.classList.add('hidden');
      document.getElementById('call-modal')?.classList.remove('hidden');
    };
  }

  const shareBtn = document.getElementById('share-screen-btn');
  if (shareBtn) {
    shareBtn.onclick = async () => {
      if (!peerConnection || !localStream) return;
      try {
        if (!isScreenSharing) {
          const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
          const screenTrack = screenStream.getVideoTracks()[0];
          const sender = peerConnection.getSenders().find(s => s.track && s.track.kind === 'video');
          if (sender) await sender.replaceTrack(screenTrack);
          else peerConnection.addTrack(screenTrack, localStream);
          document.getElementById('local-video').srcObject = screenStream;
          document.getElementById('local-video').classList.remove('hidden');
          document.getElementById('audio-call-avatar').classList.add('hidden');
          isScreenSharing = true;
          shareBtn.classList.add('muted');
          screenTrack.onended = () => { if (isScreenSharing) shareBtn.click(); };
        } else {
          const camTrack = localStream.getVideoTracks()[0];
          const sender = peerConnection.getSenders().find(s => s.track && s.track.kind === 'video');
          if (sender && camTrack) await sender.replaceTrack(camTrack);
          setupCallMediaUI(activeCallIsVideo);
          isScreenSharing = false;
          shareBtn.classList.remove('muted');
        }
      } catch (e) {}
    };
  }

  const acceptBtn = document.getElementById('accept-call-btn');
  if (acceptBtn) {
    acceptBtn.onclick = async () => {
      if (!pendingOffer || !activeCallPeer) return;
      document.getElementById('incoming-call-controls').classList.add('hidden');
      document.getElementById('active-call-controls').classList.remove('hidden');
      document.getElementById('call-status-text').textContent = 'Подключение...';
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: activeCallIsVideo
        });
        setupCallMediaUI(activeCallIsVideo);
        createPeerConnection(activeCallPeer);
        localStream.getTracks().forEach(t => peerConnection.addTrack(t, localStream));
        await peerConnection.setRemoteDescription(new RTCSessionDescription(pendingOffer));
        while (iceCandidatesQueue.length) {
          try { await peerConnection.addIceCandidate(new RTCIceCandidate(iceCandidatesQueue.shift())); } catch (e) {}
        }
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        sendCallSignal(activeCallPeer, 'call-answer', { answer });
        pendingOffer = null;
      } catch (err) {
        alert('Ошибка микрофона/камеры: ' + err.message);
        endCall(true);
      }
    };
  }

  const toggleMicBtn = document.getElementById('toggle-mic-btn');
  if (toggleMicBtn) {
    toggleMicBtn.onclick = function() {
      if (!localStream) return;
      const t = localStream.getAudioTracks()[0];
      if (t) { t.enabled = !t.enabled; this.classList.toggle('muted', !t.enabled); }
    };
  }

  const toggleCamBtn = document.getElementById('toggle-cam-btn');
  if (toggleCamBtn) {
    toggleCamBtn.onclick = function() {
      if (!localStream) return;
      const t = localStream.getVideoTracks()[0];
      if (t) { t.enabled = !t.enabled; this.classList.toggle('muted', !t.enabled); }
    };
  }
}

function setupCallMediaUI(isVideo) {
  const localVid = document.getElementById('local-video');
  const remoteVid = document.getElementById('remote-video');
  const avatarFallback = document.getElementById('audio-call-avatar');
  const toggleCamBtn = document.getElementById('toggle-cam-btn');
  if (!localVid || !remoteVid || !avatarFallback || !toggleCamBtn) return;
  if (isVideo) {
    localVid.srcObject = localStream;
    localVid.classList.remove('hidden');
    remoteVid.classList.remove('hidden');
    avatarFallback.classList.add('hidden');
    toggleCamBtn.classList.remove('hidden');
  } else {
    localVid.classList.add('hidden');
    remoteVid.classList.remove('hidden');
    avatarFallback.classList.remove('hidden');
    toggleCamBtn.classList.add('hidden');
  }
}

function createPeerConnection(targetLogin) {
  if (peerConnection) peerConnection.close();
  peerConnection = new RTCPeerConnection(RTC_CONFIG);
  peerConnection.onicecandidate = (e) => { if (e.candidate) sendCallSignal(targetLogin, 'call-ice', { candidate: e.candidate }); };
  peerConnection.ontrack = (e) => {
    const remoteVid = document.getElementById('remote-video');
    if (remoteVid) {
      if (e.streams && e.streams[0]) remoteVid.srcObject = e.streams[0];
      else { if (!remoteVid.srcObject) remoteVid.srcObject = new MediaStream(); remoteVid.srcObject.addTrack(e.track); }
      remoteVid.muted = false;
      remoteVid.volume = 1.0;
      remoteVid.play().catch(() => {});
    }
    const statusEl = document.getElementById('call-status-text');
    if (statusEl) statusEl.textContent = 'В разговоре 🔊';
  };
  peerConnection.oniceconnectionstatechange = () => {
    if (!peerConnection) return;
    const st = peerConnection.iceConnectionState;
    const statusEl = document.getElementById('call-status-text');
    if (!statusEl) return;
    if (st === 'checking') statusEl.textContent = 'Установка связи...';
    if (st === 'connected' || st === 'completed') statusEl.textContent = 'В разговоре 🔊';
    if (st === 'failed') statusEl.textContent = 'Ошибка сети (NAT)';
    if (st === 'disconnected' || st === 'closed') endCall(false);
  };
}

function sendCallSignal(targetLogin, eventName, extraPayload = {}) {
  if (!realtimeChannel || !targetLogin) return;
  realtimeChannel.send({ type: 'broadcast', event: eventName, payload: { from: me.login, target: targetLogin, ...extraPayload } });
}

async function startCall(isVideo) {
  if (currentChatType !== 'dm' || !currentTarget || currentTarget === me.login) return;
  if (blockedUsers.has(currentTarget)) return alert('Сначала разблокируйте пользователя');
  activeCallPeer = currentTarget;
  activeCallIsVideo = isVideo;
  iceCandidatesQueue = [];
  const peerUser = usersList.find(u => u.login === activeCallPeer);
  document.getElementById('call-peer-name').textContent = peerUser ? peerUser.name : activeCallPeer;
  document.getElementById('call-status-text').textContent = isVideo ? 'Видеовызов...' : 'Аудиовызов...';
  document.getElementById('incoming-call-controls').classList.add('hidden');
  document.getElementById('active-call-controls').classList.remove('hidden');
  document.getElementById('call-mini-pill').classList.add('hidden');
  document.getElementById('call-modal').classList.remove('hidden');
  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: isVideo
    });
    setupCallMediaUI(isVideo);
    createPeerConnection(activeCallPeer);
    localStream.getTracks().forEach(t => peerConnection.addTrack(t, localStream));
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    sendCallSignal(activeCallPeer, 'call-offer', { offer, isVideo });
  } catch (err) {
    alert('Ошибка микрофона/камеры: ' + err.message);
    endCall(false);
  }
}

function endCall(notifyPeer) {
  if (notifyPeer && activeCallPeer) sendCallSignal(activeCallPeer, 'call-end');
  if (peerConnection) { peerConnection.close(); peerConnection = null; }
  if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
  const r = document.getElementById('remote-video'), l = document.getElementById('local-video');
  if (r) r.srcObject = null;
  if (l) l.srcObject = null;
  document.getElementById('toggle-mic-btn')?.classList.remove('muted');
  document.getElementById('toggle-cam-btn')?.classList.remove('muted');
  document.getElementById('share-screen-btn')?.classList.remove('muted');
  document.getElementById('call-modal')?.classList.add('hidden');
  document.getElementById('call-mini-pill')?.classList.add('hidden');
  activeCallPeer = null;
  pendingOffer = null;
  isScreenSharing = false;
  iceCandidatesQueue = [];
}
// === КОНЕЦ ЧАСТИ 2 ИЗ 4 ===
// === ЧАСТЬ 3 ИЗ 4 ===
function initV2FeaturesUI() {
  const cancelReplyBtn = document.getElementById('cancel-reply-btn');
  if (cancelReplyBtn) cancelReplyBtn.onclick = clearReplyState;

  const closeForwardBtn = document.getElementById('close-forward-btn');
  if (closeForwardBtn) {
    closeForwardBtn.onclick = () => {
      forwardMsgData = null;
      document.getElementById('forward-modal')?.classList.add('hidden');
    };
  }

  const unpinBtn = document.getElementById('unpin-btn');
  if (unpinBtn) {
    unpinBtn.onclick = async (e) => {
      e.stopPropagation();
      const chatId = getActiveChatId();
      if (!chatId) return;
      if (currentChatType === 'group') {
        await sb.from('groups').update({ pinned_msg: null }).eq('id', chatId);
        await loadGroups();
      } else {
        localStorage.removeItem('avibe_pin_' + me.login + '_' + chatId);
      }
      renderPinnedBar();
    };
  }

  const pinnedBarClick = document.getElementById('pinned-bar-click');
  if (pinnedBarClick) {
    pinnedBarClick.onclick = () => {
      const pin = getPinnedMessage(getActiveChatId());
      if (pin && pin.id) scrollToMessage(pin.id);
    };
  }

  const toggleSearchBtn = document.getElementById('toggle-chat-search-btn');
  const searchBar = document.getElementById('chat-search-bar');
  const searchInput = document.getElementById('chat-search-input');
  const searchCount = document.getElementById('chat-search-count');

  if (toggleSearchBtn && searchBar && searchInput && searchCount) {
    toggleSearchBtn.onclick = () => {
      searchBar.classList.toggle('hidden');
      if (!searchBar.classList.contains('hidden')) {
        searchInput.focus();
      } else {
        searchInput.value = '';
        searchCount.textContent = '';
        document.querySelectorAll('.msg-row.search-match').forEach(el => el.classList.remove('search-match'));
      }
    };
  }

  const closeChatSearchBtn = document.getElementById('close-chat-search-btn');
  if (closeChatSearchBtn && searchBar && searchInput && searchCount) {
    closeChatSearchBtn.onclick = () => {
      searchBar.classList.add('hidden');
      searchInput.value = '';
      searchCount.textContent = '';
      document.querySelectorAll('.msg-row.search-match').forEach(el => el.classList.remove('search-match'));
    };
  }

  if (searchInput && searchCount) {
    searchInput.oninput = () => {
      const q = searchInput.value.trim().toLowerCase();
      const matches = [];
      document.querySelectorAll('#messages-container .msg-row').forEach(row => {
        const txt = row.querySelector('.msg-text')?.textContent.toLowerCase() || '';
        const fileTxt = row.querySelector('.msg-file-name')?.textContent.toLowerCase() || '';
        const pollTxt = row.querySelector('.poll-question')?.textContent.toLowerCase() || '';
        if (q && (txt.includes(q) || fileTxt.includes(q) || pollTxt.includes(q))) {
          row.classList.add('search-match');
          matches.push(row);
        } else {
          row.classList.remove('search-match');
        }
      });
      searchCount.textContent = !q ? '' : (matches.length ? ('Найдено: ' + matches.length) : 'Не найдено');
      if (matches.length) matches[matches.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
  }

  const emojiPicker = document.getElementById('emoji-picker');
  const msgIn = document.getElementById('msg-input');
  const emojiBtn = document.getElementById('emoji-btn');

  if (emojiPicker && msgIn) {
    emojiPicker.innerHTML = '';
    EMOJI_LIST.forEach(em => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'emoji-item';
      b.textContent = em;
      b.onclick = () => { msgIn.value += em; msgIn.focus(); };
      emojiPicker.appendChild(b);
    });
  }
  if (emojiBtn && emojiPicker) {
    emojiBtn.onclick = () => emojiPicker.classList.toggle('hidden');
  }

  const lightboxModal = document.getElementById('lightbox-modal');
  const closeLightboxBtn = document.getElementById('close-lightbox-btn');
  if (closeLightboxBtn && lightboxModal) {
    closeLightboxBtn.onclick = () => lightboxModal.classList.add('hidden');
  }
  if (lightboxModal) {
    lightboxModal.onclick = (e) => { if (e.target === lightboxModal) lightboxModal.classList.add('hidden'); };
  }
}

function openLightbox(url) {
  const img = document.getElementById('lightbox-img');
  const dl = document.getElementById('lightbox-download');
  const modal = document.getElementById('lightbox-modal');
  if (img) img.src = url;
  if (dl) dl.href = url;
  if (modal) modal.classList.remove('hidden');
}

function setReplyState(msg) {
  const authorObj = usersList.find(u => u.login === msg.sender);
  const authorName = msg.sender === me.login ? 'Вы' : (authorObj ? authorObj.name : msg.sender);
  const previewText = msg.poll_data
    ? (msg.poll_data.type === 'checklist'
        ? '☑️ Чек-лист'
        : (msg.poll_data.type === 'ttt'
            ? '🎮 Крестики-нолики'
            : '📊 ' + msg.poll_data.question))
    : (msg.text || (msg.media_type === 'voice'
        ? '🎤 Голосовое'
        : (msg.media_type === 'videonote'
            ? '⭕ Видеокружок'
            : (msg.file_name || '📎 Медиафайл'))));
  replyToMsg = { id: msg.id, sender: msg.sender, authorName, text: previewText };
  const a = document.getElementById('reply-preview-author');
  const t = document.getElementById('reply-preview-text');
  const bar = document.getElementById('reply-preview-bar');
  if (a) a.textContent = 'Ответ: ' + authorName;
  if (t) t.textContent = previewText;
  if (bar) bar.classList.remove('hidden');
  document.getElementById('msg-input')?.focus();
}

function clearReplyState() {
  replyToMsg = null;
  document.getElementById('reply-preview-bar')?.classList.add('hidden');
}

function scrollToMessage(msgId) {
  const targetEl = document.getElementById('msg-' + msgId);
  if (!targetEl) return;
  targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  targetEl.classList.remove('highlight-flash');
  void targetEl.offsetWidth;
  targetEl.classList.add('highlight-flash');
}

function getPinnedMessage(chatId) {
  if (!chatId) return null;
  if (currentChatType === 'group') return groupsList.find(g => g.id === chatId)?.pinned_msg || null;
  try {
    const raw = localStorage.getItem('avibe_pin_' + me.login + '_' + chatId);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function renderPinnedBar() {
  const bar = document.getElementById('pinned-bar');
  if (!bar) return;
  const pin = getPinnedMessage(getActiveChatId());
  const textEl = document.getElementById('pinned-bar-text');
  if (pin && pin.text) {
    if (textEl) textEl.textContent = pin.text;
    bar.classList.remove('hidden');
  } else {
    bar.classList.add('hidden');
  }
}

async function pinMessage(msg) {
  const chatId = getActiveChatId();
  if (!chatId) return;
  const label = msg.poll_data
    ? (msg.poll_data.type === 'checklist'
        ? '☑️ Чек-лист'
        : (msg.poll_data.type === 'ttt'
            ? '🎮 Крестики-нолики'
            : '📊 ' + msg.poll_data.question))
    : (msg.text || (msg.media_type === 'voice'
        ? '🎤 Голосовое'
        : (msg.media_type === 'videonote'
            ? '⭕ Видеокружок'
            : (msg.file_name || '📎 Медиафайл'))));
  const pinPayload = { id: msg.id, text: label };
  if (currentChatType === 'group') {
    await sb.from('groups').update({ pinned_msg: pinPayload }).eq('id', chatId);
    await loadGroups();
  } else {
    localStorage.setItem('avibe_pin_' + me.login + '_' + chatId, JSON.stringify(pinPayload));
  }
  renderPinnedBar();
}

function openForwardModal(msg) {
  forwardMsgData = msg;
  const list = document.getElementById('forward-list');
  const modal = document.getElementById('forward-modal');
  if (!list || !modal) return;
  list.innerHTML = '';
  const writableGroups = groupsList.filter(g => !g.is_channel || g.owner === me.login);
  const targets = [
    { id: me.login, type: 'dm', label: '🔖 Избранное' },
    ...writableGroups.map(g => ({ id: g.id, type: 'group', label: (g.is_channel ? '📢 ' : '👥 ') + g.name })),
    ...usersList.filter(u => u.login !== me.login && (activeContacts.has(u.login) || savedContacts.has(u.login)) && !blockedUsers.has(u.login)).map(u => ({ id: u.login, type: 'dm', label: '👤 ' + u.name + (u.uid ? ' #' + u.uid : '') }))
  ];
  targets.forEach(t => {
    const item = document.createElement('div');
    item.className = 'forward-item';
    item.textContent = t.label;
    item.onclick = async () => {
      const targetChatId = t.type === 'group' ? t.id : getDirectChatId(me.login, t.id);
      const origAuthor = usersList.find(u => u.login === forwardMsgData.sender);
      const newMsg = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        chat_id: targetChatId,
        sender: me.login,
        text: forwardMsgData.text || '',
        media_url: forwardMsgData.media_url || '',
        media_type: forwardMsgData.media_type || '',
        file_name: forwardMsgData.file_name || '',
        poll_data: forwardMsgData.poll_data || null,
        forwarded_from: forwardMsgData.forwarded_from || (origAuthor ? origAuthor.name : forwardMsgData.sender),
        is_read: false, edited: false, reactions: {}, created_at: Date.now()
      };
      const { error } = await sb.from('messages').insert([newMsg]);
      modal.classList.add('hidden');
      forwardMsgData = null;
      if (error) return alert('Ошибка пересылки: ' + error.message);
      playSound('send');
      await selectChat(t.id, t.type);
    };
    list.appendChild(item);
  });
  modal.classList.remove('hidden');
}

function initDmActionsUI() {
  const toggleContactBtn = document.getElementById('toggle-contact-btn');
  const blockBtn = document.getElementById('block-user-btn');
  const removeBtn = document.getElementById('remove-friend-btn');

  if (toggleContactBtn) {
    toggleContactBtn.onclick = () => {
      if (currentChatType !== 'dm' || !currentTarget || currentTarget === me.login) return;
      if (savedContacts.has(currentTarget)) {
        savedContacts.delete(currentTarget);
        toggleContactBtn.textContent = '➕ Добавить в контакты';
        toggleContactBtn.className = 'primary-btn';
      } else {
        savedContacts.add(currentTarget);
        addContactToList(currentTarget);
        toggleContactBtn.textContent = '✅ В контактах';
        toggleContactBtn.className = 'secondary-btn';
      }
      saveContactsBook();
      renderChatsList();
    };
  }

  if (blockBtn) {
    blockBtn.onclick = () => {
      if (currentChatType !== 'dm' || !currentTarget || currentTarget === me.login) return;
      if (blockedUsers.has(currentTarget)) {
        blockedUsers.delete(currentTarget);
        saveBlockedList();
        blockBtn.textContent = '🚫 Заблокировать';
        blockBtn.style.color = '#fbbf24';
      } else {
        if (!confirm('Заблокировать пользователя?')) return;
        blockedUsers.add(currentTarget);
        saveBlockedList();
        blockBtn.textContent = '✅ Разблокировать';
        blockBtn.style.color = '#22c55e';
      }
      renderChatsList();
      updateChatHeader();
    };
  }

  if (removeBtn) {
    removeBtn.onclick = async () => {
      if (currentChatType !== 'dm' || !currentTarget || currentTarget === me.login) return;
      const targetLogin = currentTarget;
      if (!confirm('Удалить из друзей и очистить чат?')) return;
      const chatId = getDirectChatId(me.login, targetLogin);
      await sb.from('messages').delete().eq('chat_id', chatId);
      activeContacts.delete(targetLogin);
      savedContacts.delete(targetLogin);
      pinnedChats.delete(targetLogin);
      saveContactsBook();
      savePinnedChats();
      localStorage.setItem('avibe_chats_' + me.login, JSON.stringify(Array.from(activeContacts)));
      delete unreadCounts[targetLogin];
      delete lastMessagesMap[chatId];
      document.getElementById('user-info-modal')?.classList.add('hidden');
      currentTarget = null;
      document.getElementById('chat-panel')?.classList.add('mobile-hidden');
      document.getElementById('sidebar')?.classList.remove('mobile-hidden');
      ['chat-header', 'messages-container', 'chat-input-bar', 'pinned-bar', 'chat-search-bar', 'channel-readonly-banner'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
      document.getElementById('empty-chat-screen')?.classList.remove('hidden');
      renderChatsList();
    };
  }
}

function initUpdatesModal() {
  const btn = document.getElementById('open-updates-btn');
  const modal = document.getElementById('updates-modal');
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
    ul.style.cssText = 'margin: 0; padding-left: 18px; color: var(--text-main);';
    u.items.forEach(text => { const li = document.createElement('li'); li.textContent = text; ul.appendChild(li); });
    wrap.appendChild(ul);
    listEl.appendChild(wrap);
  });
  btn.onclick = () => modal.classList.remove('hidden');
  const closeBtn = document.getElementById('close-updates-btn');
  if (closeBtn) closeBtn.onclick = () => modal.classList.add('hidden');
}

function renderGroupContactsPicker() {
  const picker = document.getElementById('group-contacts-picker');
  if (!picker) return;
  picker.innerHTML = '';
  const candidates = usersList.filter(u => u.login !== me.login && (savedContacts.has(u.login) || activeContacts.has(u.login)) && !blockedUsers.has(u.login));
  if (!candidates.length) {
    picker.innerHTML = '<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:8px;">Список контактов пуст — введите ID ниже</div>';
    return;
  }
  candidates.forEach(u => {
    const label = document.createElement('label');
    label.className = 'contact-pick-row';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = u.login;
    cb.className = 'group-pick-cb';
    const span = document.createElement('span');
    span.textContent = (u.name || u.login) + (u.uid ? ' (#' + u.uid + ')' : '');
    label.appendChild(cb);
    label.appendChild(span);
    picker.appendChild(label);
  });
}

function initGroupsUI() {
  const modal = document.getElementById('create-group-modal');
  const openCreateGroupBtn = document.getElementById('open-create-group-btn');
  const closeCreateGroupBtn = document.getElementById('close-create-group-btn');
  const confirmCreateGroupBtn = document.getElementById('confirm-create-group-btn');

  if (openCreateGroupBtn && modal) {
    openCreateGroupBtn.onclick = async () => {
      await loadAllUsers();
      renderGroupContactsPicker();
      modal.classList.remove('hidden');
    };
  }
  if (closeCreateGroupBtn && modal) closeCreateGroupBtn.onclick = () => modal.classList.add('hidden');

  if (confirmCreateGroupBtn) {
    confirmCreateGroupBtn.onclick = async () => {
      const isChannel = document.getElementById('community-type-select').value === 'channel';
      const name = document.getElementById('group-name-input').value.trim();
      const description = document.getElementById('group-desc-input').value.trim();
      const rawIds = document.getElementById('group-members-input').value.trim();
      if (!name) return alert('Введите название');
      const memberLogins = [me.login];

      document.querySelectorAll('.group-pick-cb:checked').forEach(cb => {
        if (cb.value && !memberLogins.includes(cb.value)) memberLogins.push(cb.value);
      });

      if (rawIds) {
        rawIds.split(',').forEach(part => {
          const cleanId = part.trim().replace(/^#/, '');
          const found = usersList.find(u => u.uid === cleanId);
          if (found && !memberLogins.includes(found.login)) memberLogins.push(found.login);
        });
      }
      const group = {
        id: 'grp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        name, description, is_channel: isChannel, owner: me.login, members: memberLogins, created_at: Date.now()
      };
      const { error } = await sb.from('groups').insert([group]);
      if (error) return alert('Ошибка: ' + error.message);
      document.getElementById('group-name-input').value = '';
      document.getElementById('group-desc-input').value = '';
      document.getElementById('group-members-input').value = '';
      modal?.classList.add('hidden');
      await loadGroups();
      selectChat(group.id, 'group');
    };
  }

  const addMemberBtn = document.getElementById('add-member-btn');
  if (addMemberBtn) {
    addMemberBtn.onclick = async () => {
      if (currentChatType !== 'group') return;
      const cleanId = document.getElementById('add-member-uid-input').value.trim().replace(/^#/, '');
      const found = usersList.find(u => u.uid === cleanId);
      if (!found) return alert('Пользователь не найден');
      const grp = groupsList.find(g => g.id === currentTarget);
      if (!grp) return;
      const members = Array.isArray(grp.members) ? grp.members.slice() : [me.login];
      if (members.includes(found.login)) return alert('Уже в списке');
      members.push(found.login);
      await sb.from('groups').update({ members }).eq('id', grp.id);
      document.getElementById('add-member-uid-input').value = '';
      await loadGroups();
      updateChatHeader();
      alert('Добавлен: ' + found.name);
    };
  }

  const deleteGroupBtn = document.getElementById('delete-group-btn');
  if (deleteGroupBtn) {
    deleteGroupBtn.onclick = async () => {
      const grp = groupsList.find(g => g.id === currentTarget);
      if (!grp || !confirm('Удалить «' + grp.name + '» навсегда?')) return;
      await sb.from('messages').delete().eq('chat_id', grp.id);
      await sb.from('groups').delete().eq('id', grp.id);
      pinnedChats.delete(grp.id);
      savePinnedChats();
      document.getElementById('user-info-modal')?.classList.add('hidden');
      currentTarget = null;
      document.getElementById('chat-panel')?.classList.add('mobile-hidden');
      document.getElementById('sidebar')?.classList.remove('mobile-hidden');
      ['chat-header', 'messages-container', 'chat-input-bar', 'pinned-bar', 'chat-search-bar', 'channel-readonly-banner'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
      document.getElementById('empty-chat-screen')?.classList.remove('hidden');
      await loadGroups();
    };
  }

  const leaveGroupBtn = document.getElementById('leave-group-btn');
  if (leaveGroupBtn) {
    leaveGroupBtn.onclick = async () => {
      const grp = groupsList.find(g => g.id === currentTarget);
      if (!grp || !confirm('Выйти из «' + grp.name + '»?')) return;
      const members = (grp.members || []).filter(l => l !== me.login);
      await sb.from('groups').update({ members }).eq('id', grp.id);
      pinnedChats.delete(grp.id);
      savePinnedChats();
      document.getElementById('user-info-modal')?.classList.add('hidden');
      currentTarget = null;
      document.getElementById('chat-panel')?.classList.add('mobile-hidden');
      document.getElementById('sidebar')?.classList.remove('mobile-hidden');
      ['chat-header', 'messages-container', 'chat-input-bar', 'pinned-bar', 'chat-search-bar', 'channel-readonly-banner'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
      document.getElementById('empty-chat-screen')?.classList.remove('hidden');
      await loadGroups();
    };
  }
}

function initStoriesUI() {
  const addModal = document.getElementById('add-story-modal');
  const viewModal = document.getElementById('view-story-modal');
  const fileIn = document.getElementById('story-file-input');
  const prevImg = document.getElementById('story-preview-img');

  document.querySelectorAll('#add-story-modal .color-dot').forEach(dot => {
    dot.onclick = () => {
      selectedStoryBg = dot.dataset.bg || 'linear-gradient(135deg, #2563eb, #7c3aed)';
    };
  });

  if (fileIn && prevImg) {
    fileIn.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const url = await uploadFile(file, file.name);
      if (url) {
        pendingStoryImg = url;
        prevImg.src = url;
        prevImg.classList.remove('hidden');
      }
    };
  }

  const closeAddStoryBtn = document.getElementById('close-add-story-btn');
  if (closeAddStoryBtn) {
    closeAddStoryBtn.onclick = () => {
      addModal?.classList.add('hidden');
      pendingStoryImg = '';
      if (prevImg) { prevImg.src = ''; prevImg.classList.add('hidden'); }
      const stInput = document.getElementById('story-text-input');
      if (stInput) stInput.value = '';
    };
  }

  const publishStoryBtn = document.getElementById('publish-story-btn');
  if (publishStoryBtn) {
    publishStoryBtn.onclick = async () => {
      const stInput = document.getElementById('story-text-input');
      const text = stInput ? stInput.value.trim() : '';
      if (!text && !pendingStoryImg) return alert('Добавьте фото или текст истории');
      const story = {
        id: 'st_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        author: me.login,
        text,
        media_url: pendingStoryImg || '',
        bg: selectedStoryBg,
        created_at: Date.now()
      };
      const { error } = await sb.from('stories').insert([story]);
      if (error) return alert('Ошибка публикации истории: ' + error.message);
      document.getElementById('close-add-story-btn')?.click();
      await loadStories();
    };
  }

  const closeViewStoryBtn = document.getElementById('close-view-story-btn');
  if (closeViewStoryBtn && viewModal) {
    closeViewStoryBtn.onclick = () => viewModal.classList.add('hidden');
  }
}

async function loadStories() {
  const bar = document.getElementById('stories-bar');
  if (!bar) return;
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const { data } = await sb.from('stories').select('*').gte('created_at', dayAgo).order('created_at', { ascending: false });
  storiesList = data || [];

  bar.innerHTML = '';
  const addChip = document.createElement('div');
  addChip.className = 'story-item add-story';
  addChip.innerHTML = '<div class="story-ring">+</div><div class="story-name">Моя история</div>';
  addChip.onclick = () => {
    pendingStoryImg = '';
    document.getElementById('story-preview-img')?.classList.add('hidden');
    const stInput = document.getElementById('story-text-input');
    if (stInput) stInput.value = '';
    document.getElementById('add-story-modal')?.classList.remove('hidden');
  };
  bar.appendChild(addChip);

  storiesList.forEach(st => {
    if (blockedUsers.has(st.author)) return;
    const u = usersList.find(x => x.login === st.author);
    const authorName = st.author === me.login ? 'Вы' : (u ? (u.name || u.login) : st.author);
    const chip = document.createElement('div');
    chip.className = 'story-item';
    const letter = (authorName || 'U').charAt(0).toUpperCase();
    chip.innerHTML = '<div class="story-ring">' + letter + '</div><div class="story-name"></div>';
    const nameEl = chip.querySelector('.story-name');
    if (nameEl) nameEl.textContent = authorName;
    chip.onclick = () => openStoryViewer(st, authorName);
    bar.appendChild(chip);
  });
}

function openStoryViewer(st, authorName) {
  const modal = document.getElementById('view-story-modal');
  const bg = document.getElementById('story-viewer-bg');
  const img = document.getElementById('story-viewer-img');
  const txt = document.getElementById('story-viewer-text');
  const delBtn = document.getElementById('delete-story-btn');

  if (bg) bg.style.background = st.bg || 'linear-gradient(135deg, #2563eb, #7c3aed)';
  const authorEl = document.getElementById('story-viewer-author');
  if (authorEl) authorEl.textContent = authorName;
  const timeEl = document.getElementById('story-viewer-time');
  if (timeEl) timeEl.textContent = new Date(st.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

  if (img) {
    if (st.media_url) {
      img.src = st.media_url;
      img.classList.remove('hidden');
    } else {
      img.src = '';
      img.classList.add('hidden');
    }
  }
  if (txt) txt.textContent = st.text || '';

  if (delBtn) {
    if (st.author === me.login) {
      delBtn.classList.remove('hidden');
      delBtn.onclick = async () => {
        if (!confirm('Удалить эту историю?')) return;
        await sb.from('stories').delete().eq('id', st.id);
        modal?.classList.add('hidden');
        await loadStories();
      };
    } else {
      delBtn.classList.add('hidden');
    }
  }

  modal?.classList.remove('hidden');
}

function addContactToList(login) {
  if (!login || login === me.login || blockedUsers.has(login)) return;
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
  return 'dm:' + [u1, u2].sort().join(':');
}

function getActiveChatId() {
  if (!currentTarget) return null;
  return currentChatType === 'group' ? currentTarget : getDirectChatId(me.login, currentTarget);
}

async function handleAuth() {
  const loginInput = document.getElementById('login-input');
  const passInput = document.getElementById('pass-input');
  const errEl = document.getElementById('auth-error');
  const btn = document.getElementById('auth-btn');
  if (!loginInput || !passInput || !errEl || !btn) return;

  const login = loginInput.value.trim().toLowerCase();
  const pass = passInput.value.trim();
  errEl.textContent = '';

  if (login.length < 3) { errEl.textContent = 'Логин должен быть от 3 символов'; return; }
  if (pass.length < 4) { errEl.textContent = 'Пароль должен быть от 4 символов'; return; }

  btn.disabled = true;
  btn.textContent = 'Вход...';

  try {
    let { data: existing, error } = await sb.from('users').select('*').eq('login', login).maybeSingle();
    if (error && switchToProxy()) {
      const retry = await sb.from('users').select('*').eq('login', login).maybeSingle();
      existing = retry.data;
      error = retry.error;
    }
    if (error) throw error;

    if (existing) {
      if (existing.password !== pass) {
        errEl.textContent = 'Неверный пароль';
        btn.disabled = false;
        btn.textContent = 'Продолжить';
        return;
      }
      me = existing;
    } else {
      const { data: allU } = await sb.from('users').select('uid');
      const uid = generateFiveDigitId((allU || []).map(x => x.uid));
      const newUser = {
        login,
        password: pass,
        name: login,
        bio: 'В сети AVibe',
        avatar_url: '',
        uid,
        online: true
      };
      const { data: created, error: insErr } = await sb.from('users').insert([newUser]).select().single();
      if (insErr) throw insErr;
      me = created || newUser;
    }

    localStorage.setItem('avibe_user', JSON.stringify(me));
    enterApp();
  } catch (e) {
    errEl.textContent = 'Ошибка подключения: ' + (e.message || e);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Продолжить';
  }
}

async function enterApp() {
  document.getElementById('auth-screen')?.classList.add('hidden');
  document.getElementById('app-screen')?.classList.remove('hidden');

  try {
    activeContacts = new Set(JSON.parse(localStorage.getItem('avibe_chats_' + me.login) || '[]'));
    savedContacts = new Set(JSON.parse(localStorage.getItem('avibe_book_' + me.login) || '[]'));
    blockedUsers = new Set(JSON.parse(localStorage.getItem('avibe_blocked_' + me.login) || '[]'));
    pinnedChats = new Set(JSON.parse(localStorage.getItem('avibe_pinned_chats_' + me.login) || '[]'));
  } catch (e) {}

  requestSystemNotifications();
  renderMyMiniProfile();
  initProfileAndChatUI();

  await sb.from('users').update({ online: true }).eq('login', me.login);
  await loadAllUsers();
  await loadGroups();
  await loadStories();
  await refreshRecentChats();
  renderChatsList();
  setupRealtime();

  if (syncTimer) clearInterval(syncTimer);
  syncTimer = setInterval(async () => {
    await checkScheduledMessages();
    await checkExpiredMessages();
    await refreshRecentChats();
  }, 4000);
}
// === КОНЕЦ ЧАСТИ 3 ИЗ 4 ===
// === ЧАСТЬ 4 ИЗ 4 ===
function renderMyMiniProfile() {
  if (!me) return;
  const st = me.status_emoji ? (' ' + me.status_emoji) : '';
  const nameEl = document.getElementById('my-name-display');
  if (nameEl) nameEl.textContent = (me.name || me.login) + st;
  const bioEl = document.getElementById('my-bio-display');
  if (bioEl) bioEl.textContent = 'ID: #' + (me.uid || '-----') + ' • ' + (me.bio || '');
  const avImg = document.getElementById('my-avatar-mini');
  const avFb = document.getElementById('my-avatar-fallback');
  if (!avImg || !avFb) return;
  if (me.avatar_url) {
    avImg.src = me.avatar_url;
    avImg.classList.remove('hidden');
    avFb.classList.add('hidden');
  } else {
    avImg.classList.add('hidden');
    avFb.classList.remove('hidden');
    avFb.textContent = (me.name || me.login).charAt(0).toUpperCase();
  }
}

async function loadAllUsers() {
  const { data } = await sb.from('users').select('*');
  if (data) {
    usersList = data;
    const freshMe = usersList.find(u => u.login === me.login);
    if (freshMe) {
      me = freshMe;
      localStorage.setItem('avibe_user', JSON.stringify(me));
      renderMyMiniProfile();
    }
  }
}

async function loadGroups() {
  const { data } = await sb.from('groups').select('*');
  if (data) {
    allCommunities = data;
    groupsList = data.filter(g => g.owner === me.login || (Array.isArray(g.members) && g.members.includes(me.login)));
    renderChatsList();
  }
}

async function refreshRecentChats() {
  const { data } = await sb.from('messages').select('*').order('created_at', { ascending: false }).limit(200);
  if (!data) return;
  data.forEach(m => {
    if (!lastMessagesMap[m.chat_id] || m.created_at > lastMessagesMap[m.chat_id].created_at) {
      lastMessagesMap[m.chat_id] = m;
    }
    if (m.chat_id.startsWith('dm:')) {
      const parts = m.chat_id.split(':');
      if (parts.includes(me.login)) {
        const peer = parts[1] === me.login ? parts[2] : parts[1];
        if (peer && peer !== me.login && !blockedUsers.has(peer)) addContactToList(peer);
      }
    }
  });
  renderChatsList();
}

function renderChatsList() {
  const container = document.getElementById('chats-list');
  if (!container) return;
  const q = (document.getElementById('search-input')?.value || '').trim().toLowerCase().replace(/^#/, '');
  container.innerHTML = '';

  const items = [];

  if (!q || 'избранное'.includes(q) || (me.uid && me.uid.includes(q))) {
    items.push({
      id: me.login,
      type: 'dm',
      name: '🔖 Избранное',
      sub: 'Личные заметки и файлы',
      avatar: '',
      pinned: pinnedChats.has(me.login),
      lastTime: lastMessagesMap[getDirectChatId(me.login, me.login)]?.created_at || 0
    });
  }

  const visibleGroups = q
    ? allCommunities.filter(g => g.is_channel || groupsList.some(x => x.id === g.id))
    : groupsList;

  visibleGroups.forEach(g => {
    if (q && !(g.name || '').toLowerCase().includes(q) && !(g.id || '').toLowerCase().includes(q)) return;
    const last = lastMessagesMap[g.id];
    items.push({
      id: g.id,
      type: 'group',
      name: (g.is_channel ? '📢 ' : '👥 ') + (g.name || 'Группа'),
      sub: last ? (last.text || '[Медиа]') : (g.description || (g.is_channel ? 'Канал' : 'Группа')),
      avatar: '',
      pinned: pinnedChats.has(g.id),
      lastTime: last?.created_at || g.created_at || 0
    });
  });

  usersList.forEach(u => {
    if (u.login === me.login) return;
    const isKnown = activeContacts.has(u.login) || savedContacts.has(u.login);
    const uname = (u.name || u.login || '').toLowerCase();
    const matchesSearch = q && ((u.uid && u.uid.includes(q)) || uname.includes(q) || (u.login || '').includes(q));
    if (!isKnown && !matchesSearch) return;
    if (q && !matchesSearch) return;

    const chatId = getDirectChatId(me.login, u.login);
    const last = lastMessagesMap[chatId];
    const st = u.status_emoji ? (' ' + u.status_emoji) : '';
    items.push({
      id: u.login,
      type: 'dm',
      name: (u.name || u.login) + st + (blockedUsers.has(u.login) ? ' 🚫' : ''),
      sub: last ? (last.text || '[Медиа]') : ('ID: #' + (u.uid || '-----')),
      avatar: u.avatar_url || '',
      online: u.online,
      pinned: pinnedChats.has(u.login),
      lastTime: last?.created_at || 0
    });
  });

  items.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.lastTime - a.lastTime;
  });

  if (!items.length) {
    container.innerHTML = '<div style="text-align:center; color:var(--text-muted); font-size:13px; padding:20px;">Ничего не найдено. Введите 5-значный ID друга в поиске выше.</div>';
    return;
  }

  items.forEach(item => {
    const el = document.createElement('div');
    el.className = 'chat-item' + (currentTarget === item.id && currentChatType === item.type ? ' active' : '');
    const unread = unreadCounts[item.id] || 0;
    const pinMark = item.pinned ? '📌 ' : '';
    const letter = item.name.replace(/^[^\wА-Яа-яЁё]+/, '').charAt(0).toUpperCase() || 'A';

    el.innerHTML =
      (item.avatar
        ? '<img src="' + item.avatar + '" class="avatar">'
        : '<div class="avatar-fallback">' + letter + '</div>') +
      '<div class="chat-item-info">' +
        '<div class="chat-item-top">' +
          '<span class="chat-item-name"></span>' +
          (unread ? '<span class="unread-badge">' + unread + '</span>' : '') +
        '</div>' +
        '<div class="chat-item-last"></div>' +
      '</div>';

    el.querySelector('.chat-item-name').textContent = pinMark + item.name;
    el.querySelector('.chat-item-last').textContent = item.sub;
    el.onclick = () => selectChat(item.id, item.type);
    container.appendChild(el);
  });
}

async function selectChat(targetId, type = 'dm') {
  currentTarget = targetId;
  currentChatType = type;
  unreadCounts[targetId] = 0;
  clearReplyState();

  document.getElementById('empty-chat-screen')?.classList.add('hidden');
  document.getElementById('chat-header')?.classList.remove('hidden');
  document.getElementById('messages-container')?.classList.remove('hidden');
  document.getElementById('sidebar')?.classList.add('mobile-hidden');
  document.getElementById('chat-panel')?.classList.remove('mobile-hidden');

  if (type === 'dm' && targetId !== me.login) {
    addContactToList(targetId);
  }

  if (type === 'group') {
    const foundComm = allCommunities.find(g => g.id === targetId);
    if (foundComm && foundComm.is_channel && !(foundComm.members || []).includes(me.login)) {
      const updatedMembers = [...(foundComm.members || []), me.login];
      await sb.from('groups').update({ members: updatedMembers }).eq('id', foundComm.id);
      await loadGroups();
    }
  }

  updateChatHeader();
  renderPinnedBar();
  renderChatsList();
  await loadMessages();
}

function updateChatHeader() {
  const titleEl = document.getElementById('chat-title');
  const statusEl = document.getElementById('chat-status');
  const avImg = document.getElementById('chat-avatar');
  const avFb = document.getElementById('chat-avatar-fallback');
  const audioBtn = document.getElementById('audio-call-btn');
  const videoBtn = document.getElementById('video-call-btn');
  const inputBar = document.getElementById('chat-input-bar');
  const readonlyBanner = document.getElementById('channel-readonly-banner');
  const pollBtn = document.getElementById('open-poll-btn');
  const pinChatBtn = document.getElementById('pin-chat-btn');

  pinChatBtn?.classList.toggle('pinned-active', pinnedChats.has(currentTarget));

  if (!titleEl || !statusEl || !avImg || !avFb || !audioBtn || !videoBtn || !inputBar || !readonlyBanner) return;

  if (currentChatType === 'group') {
    const grp = groupsList.find(g => g.id === currentTarget) || allCommunities.find(g => g.id === currentTarget);
    titleEl.textContent = grp ? grp.name : 'Группа';
    const count = grp?.members?.length || 1;
    statusEl.textContent = (grp?.is_channel ? 'Канал • подписчиков: ' : 'Группа • участников: ') + count;
    avImg.classList.add('hidden');
    avFb.classList.remove('hidden');
    avFb.textContent = (grp?.name || 'G').charAt(0).toUpperCase();
    audioBtn.classList.add('hidden');
    videoBtn.classList.add('hidden');
    pollBtn?.classList.remove('hidden');

    const canPost = !grp?.is_channel || grp.owner === me.login;
    inputBar.classList.toggle('hidden', !canPost);
    readonlyBanner.classList.toggle('hidden', canPost);
  } else if (currentTarget === me.login) {
    titleEl.textContent = '🔖 Избранное';
    statusEl.textContent = 'Ваше облачное хранилище';
    avImg.classList.add('hidden');
    avFb.classList.remove('hidden');
    avFb.textContent = '🔖';
    audioBtn.classList.add('hidden');
    videoBtn.classList.add('hidden');
    pollBtn?.classList.add('hidden');
    inputBar.classList.remove('hidden');
    readonlyBanner.classList.add('hidden');
  } else {
    const u = usersList.find(x => x.login === currentTarget);
    const st = u?.status_emoji ? (' ' + u.status_emoji) : '';
    titleEl.textContent = (u ? (u.name || u.login) : currentTarget) + st;
    const isBlocked = blockedUsers.has(currentTarget);
    statusEl.textContent = isBlocked ? '🚫 Заблокирован' : (u?.online ? 'в сети' : 'не в сети');
    if (u?.avatar_url) {
      avImg.src = u.avatar_url;
      avImg.classList.remove('hidden');
      avFb.classList.add('hidden');
    } else {
      avImg.classList.add('hidden');
      avFb.classList.remove('hidden');
      avFb.textContent = (u?.name || currentTarget || 'U').charAt(0).toUpperCase();
    }
    audioBtn.classList.toggle('hidden', isBlocked);
    videoBtn.classList.toggle('hidden', isBlocked);
    pollBtn?.classList.add('hidden');
    inputBar.classList.remove('hidden');
    readonlyBanner.classList.add('hidden');
  }
}

async function loadMessages() {
  const chatId = getActiveChatId();
  const box = document.getElementById('messages-container');
  if (!chatId || !box) return;
  box.innerHTML = '';

  const { data } = await sb.from('messages').select('*').eq('chat_id', chatId).order('created_at', { ascending: true });
  const now = Date.now();
  (data || []).forEach(msg => {
    if (msg.expires_at && msg.expires_at <= now) return;
    box.appendChild(buildMessageEl(msg));
    if (msg.sender !== me.login && !msg.is_read && currentChatType === 'dm') {
      sb.from('messages').update({ is_read: true }).eq('id', msg.id);
    }
  });
  box.scrollTop = box.scrollHeight;
}

async function createMessage({ text = '', mediaUrl = '', mediaType = '', fileName = '', pollData = null }) {
  const chatId = getActiveChatId();
  if (!chatId) return false;
  if (currentChatType === 'dm' && blockedUsers.has(currentTarget)) {
    alert('Пользователь заблокирован. Разблокируйте его в профиле.');
    return false;
  }

  let finalText = text;
  if (finalText === '/dice') finalText = '🎲 Выпало: ' + (Math.floor(Math.random() * 6) + 1);
  if (finalText === '/coin') finalText = '🪙 Монетка: ' + (Math.random() < 0.5 ? 'Орёл' : 'Решка');

  const msg = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    chat_id: chatId,
    sender: me.login,
    text: finalText,
    media_url: mediaUrl,
    media_type: mediaType,
    file_name: fileName,
    poll_data: pollData,
    reply_to: replyToMsg ? { ...replyToMsg } : null,
    expires_at: expireSeconds > 0 ? (Date.now() + expireSeconds * 1000) : null,
    is_read: false,
    edited: false,
    reactions: {},
    created_at: Date.now()
  };

  const { error } = await sb.from('messages').insert([msg]);
  if (error) {
    alert('Ошибка отправки: ' + error.message);
    return false;
  }

  clearReplyState();
  lastMessagesMap[chatId] = msg;
  const box = document.getElementById('messages-container');
  if (box && !document.getElementById('msg-' + msg.id)) {
    box.appendChild(buildMessageEl(msg));
    box.scrollTop = box.scrollHeight;
  }
  renderChatsList();
  return true;
}

async function uploadFile(blobOrFile, name) {
  const ext = (name.split('.').pop() || 'bin').toLowerCase();
  const path = me.login + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) + '.' + ext;
  const { error } = await sb.storage.from('media').upload(path, blobOrFile, { upsert: true });
  if (error) {
    alert('Ошибка загрузки файла: ' + error.message);
    return '';
  }
  const { data } = sb.storage.from('media').getPublicUrl(path);
  return data?.publicUrl || '';
}

function buildMessageEl(msg) {
  const isMine = msg.sender === me.login;
  const row = document.createElement('div');
  row.id = 'msg-' + msg.id;
  row.className = 'msg-row ' + (isMine ? 'mine' : 'theirs');

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  if (!isMine && currentChatType === 'group') {
    const author = usersList.find(u => u.login === msg.sender);
    const authorEl = document.createElement('div');
    authorEl.className = 'msg-sender-name';
    authorEl.textContent = author ? (author.name || author.login) : msg.sender;
    bubble.appendChild(authorEl);
  }

  if (msg.forwarded_from) {
    const fwd = document.createElement('div');
    fwd.className = 'msg-forwarded';
    fwd.textContent = '↪️ Переслано от: ' + msg.forwarded_from;
    bubble.appendChild(fwd);
  }

  if (msg.reply_to) {
    const rep = document.createElement('div');
    rep.className = 'msg-reply-box';
    rep.innerHTML = '<div class="msg-reply-author"></div><div class="msg-reply-text"></div>';
    rep.querySelector('.msg-reply-author').textContent = msg.reply_to.authorName || 'Ответ';
    rep.querySelector('.msg-reply-text').textContent = msg.reply_to.text || '';
    rep.onclick = (e) => { e.stopPropagation(); if (msg.reply_to.id) scrollToMessage(msg.reply_to.id); };
    bubble.appendChild(rep);
  }

  if (msg.media_url) {
    if (msg.media_type === 'image') {
      const img = document.createElement('img');
      img.src = msg.media_url;
      img.className = 'msg-media';
      img.onclick = (e) => { e.stopPropagation(); openLightbox(msg.media_url); };
      bubble.appendChild(img);
    } else if (msg.media_type === 'voice') {
      const audio = document.createElement('audio');
      audio.controls = true;
      audio.src = msg.media_url;
      audio.className = 'msg-audio';
      audio.onclick = (e) => e.stopPropagation();
      bubble.appendChild(audio);
    } else if (msg.media_type === 'videonote') {
      const wrap = document.createElement('div');
      wrap.className = 'videonote-wrap';
      const vid = document.createElement('video');
      vid.src = msg.media_url;
      vid.className = 'msg-videonote';
      vid.loop = true;
      vid.muted = true;
      vid.autoplay = true;
      vid.playsInline = true;
      vid.onclick = (e) => {
        e.stopPropagation();
        vid.muted = !vid.muted;
      };
      const fsBtn = document.createElement('button');
      fsBtn.className = 'vnote-fs-btn';
      fsBtn.textContent = '⛶';
      fsBtn.title = 'На весь экран';
      fsBtn.onclick = (e) => {
        e.stopPropagation();
        const vModal = document.getElementById('vnote-viewer-modal');
        const vVid = document.getElementById('vnote-viewer-video');
        if (vModal && vVid) {
          vVid.src = msg.media_url;
          vVid.muted = false;
          const dl = document.getElementById('vnote-viewer-download');
          if (dl) dl.href = msg.media_url;
          vModal.classList.remove('hidden');
          vVid.play().catch(() => {});
        } else {
          window.open(msg.media_url, '_blank');
        }
      };
      wrap.appendChild(vid);
      wrap.appendChild(fsBtn);
      bubble.appendChild(wrap);
    } else {
      const link = document.createElement('a');
      link.href = msg.media_url;
      link.target = '_blank';
      link.className = 'msg-file-link';
      link.textContent = '📎 ' + (msg.file_name || 'Скачать файл');
      link.onclick = (e) => e.stopPropagation();
      bubble.appendChild(link);
    }
  }

  if (msg.poll_data) {
    if (msg.poll_data.type === 'checklist') {
      const clBox = document.createElement('div');
      clBox.className = 'checklist-card';
      const t = document.createElement('div');
      t.style.fontWeight = '700';
      t.textContent = '☑️ ' + msg.poll_data.title;
      clBox.appendChild(t);
      (msg.poll_data.items || []).forEach((it, idx) => {
        const line = document.createElement('div');
        line.className = 'cl-item' + (it.done ? ' done' : '');
        line.textContent = (it.done ? '✅ ' : '⬜ ') + it.text;
        line.onclick = (e) => { e.stopPropagation(); toggleChecklistItem(msg.id, idx); };
        clBox.appendChild(line);
      });
      bubble.appendChild(clBox);
    } else if (msg.poll_data.type === 'ttt') {
      const g = msg.poll_data;
      const tttBox = document.createElement('div');
      tttBox.className = 'ttt-card';
      const st = document.createElement('div');
      st.style.cssText = 'font-size:12px; font-weight:700; margin-bottom:6px;';
      st.textContent = g.winner
        ? (g.winner === 'DRAW' ? '🤝 Ничья!' : ('🏆 Победил: ' + g.winner))
        : ('🎮 Ход: ' + g.turn);
      tttBox.appendChild(st);
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid; grid-template-columns:repeat(3,44px); gap:4px;';
      g.board.forEach((cell, idx) => {
        const cBtn = document.createElement('button');
        cBtn.type = 'button';
        cBtn.style.cssText = 'height:44px; font-size:20px; font-weight:700; border-radius:8px; border:1px solid rgba(148,163,184,0.3); background:rgba(15,23,42,0.6); color:#fff; cursor:pointer;';
        cBtn.textContent = cell;
        cBtn.onclick = (e) => { e.stopPropagation(); playTttMove(msg.id, idx); };
        grid.appendChild(cBtn);
      });
      tttBox.appendChild(grid);
      bubble.appendChild(tttBox);
    } else if (msg.poll_data.question) {
      const pBox = document.createElement('div');
      pBox.className = 'poll-card';
      const qEl = document.createElement('div');
      qEl.className = 'poll-question';
      qEl.textContent = '📊 ' + msg.poll_data.question;
      pBox.appendChild(qEl);
      const votes = msg.poll_data.votes || {};
      const totalVotes = Object.keys(votes).length;
      (msg.poll_data.options || []).forEach((opt, idx) => {
        const count = Object.values(votes).filter(v => v === idx).length;
        const pct = totalVotes ? Math.round((count / totalVotes) * 100) : 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'poll-opt-btn' + (votes[me.login] === idx ? ' voted' : '');
        btn.textContent = opt + ' — ' + count + ' (' + pct + '%)';
        btn.onclick = (e) => { e.stopPropagation(); votePoll(msg.id, idx); };
        pBox.appendChild(btn);
      });
      bubble.appendChild(pBox);
    }
  }

  if (msg.text) {
    const txt = document.createElement('div');
    txt.className = 'msg-text';
    txt.textContent = msg.text;
    bubble.appendChild(txt);
  }

  if (msg.reactions && Object.keys(msg.reactions).length) {
    const rBar = document.createElement('div');
    rBar.className = 'msg-reactions';
    Object.entries(msg.reactions).forEach(([em, users]) => {
      if (!users || !users.length) return;
      const chip = document.createElement('span');
      chip.className = 'reaction-chip' + (users.includes(me.login) ? ' mine' : '');
      chip.textContent = em + ' ' + users.length;
      chip.onclick = (e) => { e.stopPropagation(); toggleReaction(msg.id, em); };
      rBar.appendChild(chip);
    });
    bubble.appendChild(rBar);
  }

  const timeStr = new Date(msg.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const meta = document.createElement('div');
  meta.className = 'msg-meta';
  meta.textContent = (msg.edited ? 'изм. • ' : '') + timeStr;
  if (isMine && currentChatType === 'dm' && currentTarget !== me.login) {
    const ticks = document.createElement('span');
    ticks.className = 'msg-ticks' + (msg.is_read ? ' read' : '');
    ticks.textContent = msg.is_read ? '✓✓' : '✓';
    meta.appendChild(ticks);
  }
  bubble.appendChild(meta);

  const tools = document.createElement('div');
  tools.className = 'msg-tools';
  ['👍', '❤️', '🔥'].forEach(emoji => {
    const btn = document.createElement('button');
    btn.textContent = emoji;
    btn.onclick = (e) => { e.stopPropagation(); toggleReaction(msg.id, emoji); };
    tools.appendChild(btn);
  });

  const grpObj = currentChatType === 'group' ? groupsList.find(g => g.id === currentTarget) : null;
  const canWriteHere = !grpObj || !grpObj.is_channel || grpObj.owner === me.login;

  if (canWriteHere) {
    const repBtn = document.createElement('button');
    repBtn.textContent = '↩️';
    repBtn.onclick = (e) => { e.stopPropagation(); row.classList.remove('show-tools'); setReplyState(msg); };
    tools.appendChild(repBtn);
  }
  const fwdBtn = document.createElement('button');
  fwdBtn.textContent = '↪️';
  fwdBtn.onclick = (e) => { e.stopPropagation(); row.classList.remove('show-tools'); openForwardModal(msg); };
  tools.appendChild(fwdBtn);

  if (canWriteHere) {
    const pinBtn = document.createElement('button');
    pinBtn.textContent = '📌';
    pinBtn.onclick = (e) => { e.stopPropagation(); row.classList.remove('show-tools'); pinMessage(msg); };
    tools.appendChild(pinBtn);
  }
  if (isMine && msg.text) {
    const edBtn = document.createElement('button');
    edBtn.textContent = '✏️';
    edBtn.onclick = (e) => { e.stopPropagation(); editMessage(msg.id); };
    tools.appendChild(edBtn);
  }
  if (isMine) {
    const delBtn = document.createElement('button');
    delBtn.textContent = '🗑️';
    delBtn.onclick = (e) => { e.stopPropagation(); deleteMessage(msg.id); };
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

window.votePoll = async (msgId, optIdx) => {
  const { data } = await sb.from('messages').select('*').eq('id', msgId).single();
  if (!data || !data.poll_data) return;
  const pd = data.poll_data;
  pd.votes = pd.votes || {};
  pd.votes[me.login] = optIdx;
  const { error } = await sb.from('messages').update({ poll_data: pd }).eq('id', msgId);
  if (!error) { data.poll_data = pd; document.getElementById('msg-' + msgId)?.replaceWith(buildMessageEl(data)); }
};

window.toggleReaction = async (id, emoji) => {
  const { data } = await sb.from('messages').select('*').eq('id', id).single();
  if (!data) return;
  const reactions = data.reactions || {};
  const list = reactions[emoji] || [];
  if (list.includes(me.login)) {
    reactions[emoji] = list.filter(u => u !== me.login);
    if (!reactions[emoji].length) delete reactions[emoji];
  } else reactions[emoji] = [...list, me.login];
  const { error } = await sb.from('messages').update({ reactions }).eq('id', id);
  if (!error) { data.reactions = reactions; document.getElementById('msg-' + id)?.replaceWith(buildMessageEl(data)); }
};

window.deleteMessage = async (id) => {
  if (!confirm('Удалить сообщение?')) return;
  const { error } = await sb.from('messages').delete().eq('id', id);
  if (!error) document.getElementById('msg-' + id)?.remove();
};

window.editMessage = async (id) => {
  const rowEl = document.getElementById('msg-' + id);
  const oldText = rowEl?.querySelector('.msg-text')?.textContent || '';
  const newText = prompt('Редактировать сообщение:', oldText);
  if (newText !== null && newText.trim()) {
    const { data, error } = await sb.from('messages').update({ text: newText.trim(), edited: true }).eq('id', id).select().single();
    if (!error && data && rowEl) rowEl.replaceWith(buildMessageEl(data));
  }
};

function initProfileAndChatUI() {
  const sendBtn = document.getElementById('send-btn');
  const msgInput = document.getElementById('msg-input');
  if (sendBtn && msgInput) {
    const sendTextMsg = async () => {
      const txt = msgInput.value.trim();
      if (!txt) return;
      msgInput.value = '';
      if (await createMessage({ text: txt })) playSound('send');
    };
    sendBtn.onclick = sendTextMsg;
    msgInput.onkeydown = (e) => { if (e.key === 'Enter') sendTextMsg(); };
  }

  const searchInput = document.getElementById('search-input');
  if (searchInput) searchInput.oninput = renderChatsList;

  const backBtn = document.getElementById('back-btn');
  if (backBtn) {
    backBtn.onclick = () => {
      currentTarget = null;
      document.getElementById('chat-panel')?.classList.add('mobile-hidden');
      document.getElementById('sidebar')?.classList.remove('mobile-hidden');
      renderChatsList();
    };
  }

  const mediaInput = document.getElementById('media-input');
  if (mediaInput) {
    mediaInput.onchange = async (e) => {
      document.getElementById('extra-tools-menu')?.classList.add('hidden');
      const file = e.target.files?.[0];
      if (!file) return;
      const isImg = file.type.startsWith('image/');
      const url = await uploadFile(file, file.name);
      if (url && await createMessage({ mediaUrl: url, mediaType: isImg ? 'image' : 'file', fileName: file.name })) playSound('send');
      e.target.value = '';
    };
  }

  const recBtn = document.getElementById('record-btn');
  const recBanner = document.getElementById('recording-banner');
  if (recBtn && recBanner) {
    recBtn.onclick = async () => {
      if (!currentTarget) return;
      if (!mediaRecorder || mediaRecorder.state === 'inactive') {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioChunks = [];
          mediaRecorder = new MediaRecorder(stream);
          mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunks.push(e.data); };
          mediaRecorder.onstop = async () => {
            stream.getTracks().forEach(t => t.stop());
            recBanner.classList.add('hidden');
            const blob = new Blob(audioChunks, { type: 'audio/webm' });
            if (blob.size > 0) {
              const url = await uploadFile(blob, 'voice.webm');
              if (url && await createMessage({ mediaUrl: url, mediaType: 'voice', fileName: 'voice.webm' })) playSound('send');
            }
          };
          mediaRecorder.start();
          recBanner.classList.remove('hidden');
        } catch (err) {
          alert('Нет доступа к микрофону: ' + err.message);
        }
      } else {
        mediaRecorder.stop();
      }
    };
  }

  const profModal = document.getElementById('profile-modal');
  const openProfileBtn = document.getElementById('open-profile-btn');
  if (openProfileBtn && profModal) {
    openProfileBtn.onclick = () => {
      pendingAvatarUrl = me.avatar_url || '';
      const prev = document.getElementById('edit-avatar-preview');
      if (prev) {
        if (pendingAvatarUrl) { prev.src = pendingAvatarUrl; prev.classList.remove('hidden'); }
        else prev.classList.add('hidden');
      }
      const badge = document.getElementById('my-uid-badge');
      if (badge) badge.textContent = 'Ваш ID: #' + (me.uid || '-----');
      const statusSel = document.getElementById('status-emoji-select');
      if (statusSel) statusSel.value = me.status_emoji || '';
      const themeSel = document.getElementById('theme-select');
      if (themeSel) themeSel.value = localStorage.getItem('avibe_theme') || 'default';
      const wpSel = document.getElementById('wallpaper-select');
      if (wpSel) wpSel.value = localStorage.getItem('avibe_wallpaper') || 'none';
      const nameIn = document.getElementById('edit-name');
      if (nameIn) nameIn.value = me.name || '';
      const bioIn = document.getElementById('edit-bio');
      if (bioIn) bioIn.value = me.bio || '';
      const pinIn = document.getElementById('edit-pin');
      if (pinIn) pinIn.value = localStorage.getItem('avibe_pin_' + me.login) || '';
      const newPassIn = document.getElementById('edit-new-password');
      if (newPassIn) newPassIn.value = '';
      profModal.classList.remove('hidden');
    };
  }
  const closeProfileBtn = document.getElementById('close-profile-btn');
  if (closeProfileBtn && profModal) closeProfileBtn.onclick = () => profModal.classList.add('hidden');

  const avatarInput = document.getElementById('avatar-file-input');
  if (avatarInput) {
    avatarInput.onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const url = await uploadFile(f, f.name);
      if (url) {
        pendingAvatarUrl = url;
        const prev = document.getElementById('edit-avatar-preview');
        if (prev) { prev.src = url; prev.classList.remove('hidden'); }
      }
    };
  }

  const saveProfileBtn = document.getElementById('save-profile-btn');
  if (saveProfileBtn) {
    saveProfileBtn.onclick = async () => {
      const name = (document.getElementById('edit-name')?.value || '').trim() || me.login;
      const bio = (document.getElementById('edit-bio')?.value || '').trim();
      const status_emoji = document.getElementById('status-emoji-select')?.value || '';
      const theme = document.getElementById('theme-select')?.value || 'default';
      const wallpaper = document.getElementById('wallpaper-select')?.value || 'none';
      const pin = (document.getElementById('edit-pin')?.value || '').trim();
      const newPass = (document.getElementById('edit-new-password')?.value || '').trim();

      if (pin && (!/^\d{4}$/.test(pin))) return alert('PIN-код должен состоять ровно из 4 цифр');
      if (newPass && newPass.length < 4) return alert('Новый пароль должен быть от 4 символов');

      const updates = { name, bio, status_emoji, avatar_url: pendingAvatarUrl };
      if (newPass) updates.password = newPass;

      const { error } = await sb.from('users').update(updates).eq('login', me.login);
      if (error) return alert('Ошибка сохранения профиля: ' + error.message);

      Object.assign(me, updates);
      localStorage.setItem('avibe_user', JSON.stringify(me));
      if (pin) localStorage.setItem('avibe_pin_' + me.login, pin);
      else localStorage.removeItem('avibe_pin_' + me.login);

      applyTheme(theme);
      applyWallpaper(wallpaper);
      renderMyMiniProfile();
      profModal?.classList.add('hidden');
    };
  }

  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.onclick = async () => {
      await sb.from('users').update({ online: false }).eq('login', me.login);
      localStorage.removeItem('avibe_user');
      location.reload();
    };
  }

  const headerClickable = document.getElementById('chat-header-clickable');
  if (headerClickable) {
    headerClickable.onclick = () => {
      if (!currentTarget) return;
      const infoModal = document.getElementById('user-info-modal');
      const dmBox = document.getElementById('dm-actions-box');
      const grpBox = document.getElementById('group-add-member-box');
      const vAv = document.getElementById('view-user-avatar');
      const vFb = document.getElementById('view-user-fallback');
      if (!infoModal || !dmBox || !grpBox || !vAv || !vFb) return;

      if (currentChatType === 'group') {
        const grp = groupsList.find(g => g.id === currentTarget) || allCommunities.find(g => g.id === currentTarget);
        if (!grp) return;
        dmBox.classList.add('hidden');
        grpBox.classList.remove('hidden');
        vAv.classList.add('hidden');
        vFb.classList.remove('hidden');
        vFb.textContent = (grp.name || 'G').charAt(0).toUpperCase();
        const nameEl = document.getElementById('view-user-name');
        if (nameEl) nameEl.textContent = grp.name;
        const isOwner = grp.owner === me.login;
        document.getElementById('add-member-row')?.classList.toggle('hidden', !isOwner);
        document.getElementById('delete-group-btn')?.classList.toggle('hidden', !isOwner);
        document.getElementById('leave-group-btn')?.classList.toggle('hidden', isOwner);
      } else if (currentTarget !== me.login) {
        const u = usersList.find(x => x.login === currentTarget);
        if (!u) return;
        grpBox.classList.add('hidden');
        dmBox.classList.remove('hidden');
        if (u.avatar_url) { vAv.src = u.avatar_url; vAv.classList.remove('hidden'); vFb.classList.add('hidden'); }
        else { vAv.classList.add('hidden'); vFb.classList.remove('hidden'); vFb.textContent = (u.name || u.login || 'U').charAt(0).toUpperCase(); }
        const nameEl = document.getElementById('view-user-name');
        if (nameEl) nameEl.textContent = (u.name || u.login) + ' (#' + (u.uid || '-----') + ')';
        const toggleContactBtn = document.getElementById('toggle-contact-btn');
        if (toggleContactBtn) {
          if (savedContacts.has(u.login)) {
            toggleContactBtn.textContent = '✅ В контактах';
            toggleContactBtn.className = 'secondary-btn';
          } else {
            toggleContactBtn.textContent = '➕ Добавить в контакты';
            toggleContactBtn.className = 'primary-btn';
          }
        }
        const blockBtn = document.getElementById('block-user-btn');
        if (blockBtn) {
          blockBtn.textContent = blockedUsers.has(u.login) ? '✅ Разблокировать' : '🚫 Заблокировать';
          blockBtn.style.color = blockedUsers.has(u.login) ? '#22c55e' : '#fbbf24';
        }
      } else {
        return;
      }
      infoModal.classList.remove('hidden');
    };
  }
  const closeUserInfoBtn = document.getElementById('close-user-info-btn');
  if (closeUserInfoBtn) {
    closeUserInfoBtn.onclick = () => document.getElementById('user-info-modal')?.classList.add('hidden');
  }

  document.getElementById('audio-call-btn')?.addEventListener('click', () => startCall(false));
  document.getElementById('video-call-btn')?.addEventListener('click', () => startCall(true));
  document.getElementById('hangup-call-btn')?.addEventListener('click', () => endCall(true));
  document.getElementById('reject-call-btn')?.addEventListener('click', () => endCall(true));
}

function setupRealtime() {
  if (realtimeChannel) sb.removeChannel(realtimeChannel);
  realtimeChannel = sb.channel('avibe-global')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
      const msg = payload.new;
      if (!msg) return;
      lastMessagesMap[msg.chat_id] = msg;
      const activeId = getActiveChatId();

      if (msg.chat_id === activeId) {
        const box = document.getElementById('messages-container');
        if (box && !document.getElementById('msg-' + msg.id)) {
          box.appendChild(buildMessageEl(msg));
          box.scrollTop = box.scrollHeight;
        }
        if (msg.sender !== me.login) {
          playSound('recv');
          if (currentChatType === 'dm') sb.from('messages').update({ is_read: true }).eq('id', msg.id);
        }
      } else if (msg.sender !== me.login && !notifiedMsgIds.has(msg.id)) {
        const isMyDm = msg.chat_id.startsWith('dm:') && msg.chat_id.split(':').includes(me.login);
        const isMyGrp = groupsList.some(g => g.id === msg.chat_id);
        if (isMyDm || isMyGrp) {
          notifiedMsgIds.add(msg.id);
          const peer = isMyDm ? (msg.chat_id.split(':')[1] === me.login ? msg.chat_id.split(':')[2] : msg.chat_id.split(':')[1]) : msg.chat_id;
          if (!blockedUsers.has(peer)) {
            if (isMyDm) addContactToList(peer);
            unreadCounts[peer] = (unreadCounts[peer] || 0) + 1;
            playSound('recv');
            const senderUser = usersList.find(u => u.login === msg.sender);
            showSystemNotification(senderUser ? (senderUser.name || senderUser.login) : msg.sender, msg.text || 'Новое вложение', peer, isMyDm ? 'dm' : 'group');
          }
        }
      }
      renderChatsList();
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (payload) => {
      const msg = payload.new;
      if (msg && document.getElementById('msg-' + msg.id)) {
        document.getElementById('msg-' + msg.id).replaceWith(buildMessageEl(msg));
      }
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (payload) => {
      if (payload.old?.id) document.getElementById('msg-' + payload.old.id)?.remove();
    })
    .on('broadcast', { event: 'call-offer' }, ({ payload }) => {
      if (payload?.target !== me.login || blockedUsers.has(payload.from)) return;
      activeCallPeer = payload.from;
      activeCallIsVideo = !!payload.isVideo;
      pendingOffer = payload.offer;
      iceCandidatesQueue = [];
      const caller = usersList.find(u => u.login === payload.from);
      const nameEl = document.getElementById('call-peer-name');
      if (nameEl) nameEl.textContent = caller ? (caller.name || caller.login) : payload.from;
      const statusEl = document.getElementById('call-status-text');
      if (statusEl) statusEl.textContent = activeCallIsVideo ? 'Входящий видеозвонок...' : 'Входящий аудиозвонок...';
      document.getElementById('incoming-call-controls')?.classList.remove('hidden');
      document.getElementById('active-call-controls')?.classList.add('hidden');
      document.getElementById('call-modal')?.classList.remove('hidden');
    })
    .on('broadcast', { event: 'call-answer' }, async ({ payload }) => {
      if (payload?.target === me.login && peerConnection && payload.answer) {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(payload.answer));
      }
    })
    .on('broadcast', { event: 'call-ice' }, async ({ payload }) => {
      if (payload?.target !== me.login || !payload.candidate) return;
      if (peerConnection && peerConnection.remoteDescription) {
        try { await peerConnection.addIceCandidate(new RTCIceCandidate(payload.candidate)); } catch (e) {}
      } else {
        iceCandidatesQueue.push(payload.candidate);
      }
    })
    .on('broadcast', { event: 'call-end' }, ({ payload }) => {
      if (payload?.target === me.login) endCall(false);
    })
    .subscribe();
}

async function checkScheduledMessages() {
  if (!me) return;
  const key = 'avibe_sched_' + me.login;
  const list = JSON.parse(localStorage.getItem(key) || '[]');
  if (!list.length) return;
  const now = Date.now();
  const remaining = [];
  for (const item of list) {
    if (item.sendAt <= now) {
      await sb.from('messages').insert([{
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        chat_id: item.chat_id,
        sender: me.login,
        text: item.text,
        is_read: false,
        edited: false,
        reactions: {},
        created_at: now
      }]);
    } else {
      remaining.push(item);
    }
  }
  localStorage.setItem(key, JSON.stringify(remaining));
}

async function checkExpiredMessages() {
  const now = Date.now();
  const rows = Array.from(document.querySelectorAll('#messages-container .msg-row'));
  for (const row of rows) {
    const id = row.id.replace('msg-', '');
    const { data } = await sb.from('messages').select('expires_at').eq('id', id).maybeSingle();
    if (data?.expires_at && data.expires_at <= now) {
      await sb.from('messages').delete().eq('id', id);
      row.remove();
    }
  }
}

const authBtnEl = document.getElementById('auth-btn');
if (authBtnEl) authBtnEl.onclick = handleAuth;
const passInputEl = document.getElementById('pass-input');
if (passInputEl) passInputEl.onkeydown = (e) => { if (e.key === 'Enter') handleAuth(); };
// === КОНЕЦ ЧАСТИ 4 ИЗ 4 ===
