const APP_VERSION = 'v2.1';
const APP_UPDATES = [
  {
    version: 'v2.1',
    date: '19.12.2026',
    items: [
      'Каналы (📢): создание каналов с описанием, подписка через поиск по названию или ID, посты публикует только создатель',
      'Опросы в группах и каналах (📊): голосование в реальном времени с подсчётом процентов',
      'Аудио- и видеозвонки в браузере (📞 / 📹) через WebRTC в личных чатах',
      'Безопасность аккаунта (🔐): локальный 4-значный PIN-код на вход, смена пароля и удаление аккаунта'
    ]
  },
  {
    version: 'v2.0',
    date: '19.12.2026',
    items: [
      'Ответы на сообщения (цитирование с переходом к оригиналу по клику)',
      'Пересылка сообщений в любые личные чаты, группы и Избранное',
      'Закрепление важных сообщений в верхней панели чата',
      'Статусы прочтения сообщений (✓ отправлено, ✓✓ прочитано)',
      '4 темы оформления (Тёмная ночь, Изумрудный лес, Фиолетовый неон, Светлая)',
      'Превью последнего сообщения и времени в списке чатов с автосортировкой',
      'Поиск по сообщениям внутри открытого чата (кнопка 🔍)',
      'Панель быстрого выбора эмодзи (😊) и отправка любых файлов/документов',
      'Полноэкранный просмотр фотографий с кнопкой скачивания'
    ]
  },
  {
    version: 'v1.6',
    date: '05.12.2026',
    items: [
      'Добавлена кнопка «Удалить друга» (очищает переписку и убирает контакт из списка)',
      'Добавлена кнопка «Заблокировать» / «Разблокировать» в профиле собеседника'
    ]
  },
  {
    version: 'v1.5',
    date: '05.12.2026',
    items: [
      'Добавлено удаление группы для создателя и кнопка «Выйти из группы»',
      'Улучшены системные уведомления — теперь приходят из любых чатов и групп в фоне'
    ]
  },
  {
    version: 'v1.4',
    date: '05.12.2026',
    items: [
      'Автоматическое появление всех входящих и исходящих диалогов в списке чатов на любом устройстве',
      'Добавлены всплывающие системные уведомления на ПК и Android',
      'Исправлено мгновенное удаление сообщений, редактирование и обновление реакций'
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
let pendingStoryImg = '', selectedStoryBg = 'linear-gradient(135deg, #2563eb, #7c3aed)';
let replyToMsg = null, forwardMsgData = null;
const unreadCounts = {};
const lastMessagesMap = {};
let activeContacts = new Set(), blockedUsers = new Set(), onlineUsers = new Set(), realtimeChannel = null, syncTimer = null;
const notifiedMsgIds = new Set();
let lastCheckTimestamp = Date.now();

// WebRTC звонки
let peerConnection = null, localStream = null, activeCallPeer = null, activeCallIsVideo = false, pendingOffer = null;
const RTC_CONFIG = { iceServers: [{ urls: 'stun:google.com' }, { urls: 'stun:google.com' }] };

const EMOJI_LIST = [
  '😀','😂','🤣','😊','😍','🥰','😘','😎','🤔','😴',
  '😭','😡','🤯','🥳','🥺','👍','👎','❤️','🔥','✨',
  '🎉','💯','🙏','👏','🤝','👀','💀','🤡','🚀','⭐'
];

function applyTheme(themeName) {
  document.body.classList.remove('theme-emerald', 'theme-purple', 'theme-light');
  if (themeName && themeName !== 'default') {
    document.body.classList.add('theme-' + themeName);
  }
  localStorage.setItem('avibe_theme', themeName || 'default');
}

function saveBlockedList() {
  if (!me) return;
  localStorage.setItem('avibe_blocked_' + me.login, JSON.stringify(Array.from(blockedUsers)));
}

function requestSystemNotifications() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

function showSystemNotification(title, body, targetId, chatType) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, {
      body: body || 'Новое сообщение',
      icon: 'icon.png',
      tag: 'avibe-' + targetId
    });
    n.onclick = () => {
      window.focus();
      if (targetId) selectChat(targetId, chatType || 'dm');
      n.close();
    };
  } catch (e) {}
}

function generateFiveDigitId(existingUids) {
  let code = '';
  do {
    code = String(Math.floor(10000 + Math.random() * 90000));
  } while (existingUids && existingUids.includes(code));
  return code;
}

window.addEventListener('DOMContentLoaded', () => {
  applyTheme(localStorage.getItem('avibe_theme') || 'default');
  initUpdatesModal();
  initStoriesUI();
  initGroupsUI();
  initDmActionsUI();
  initV2FeaturesUI();
  initPollsUI();
  initCallsUI();
  initSecurityUI();

  const savedUser = localStorage.getItem('avibe_user');
  if (savedUser) {
    try {
      me = JSON.parse(savedUser);
      const savedPin = localStorage.getItem('avibe_pin_' + me.login);
      if (savedPin && savedPin.length === 4) {
        showPinLockScreen(savedPin);
      } else {
        enterApp();
      }
    } catch (e) {
      localStorage.removeItem('avibe_user');
    }
  }
});

function showPinLockScreen(expectedPin) {
  const lockScreen = document.getElementById('pin-lock-screen');
  const pinInput = document.getElementById('pin-unlock-input');
  const pinBtn = document.getElementById('pin-unlock-btn');
  const pinErr = document.getElementById('pin-unlock-error');
  const forgotBtn = document.getElementById('pin-forgot-btn');

  document.getElementById('auth-screen').classList.add('hidden');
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

  pinBtn.onclick = tryUnlock;
  pinInput.onkeydown = (e) => { if (e.key === 'Enter') tryUnlock(); };
  forgotBtn.onclick = () => {
    localStorage.removeItem('avibe_user');
    location.reload();
  };
}

function initSecurityUI() {
  const delAccBtn = document.getElementById('delete-account-btn');
  if (delAccBtn) {
    delAccBtn.onclick = async () => {
      if (!me) return;
      if (!confirm('Вы уверены, что хотите НАВСЕГДА удалить свой аккаунт «' + me.name + '»? Это действие нельзя отменить.')) return;
      const checkLogin = prompt('Для подтверждения введите ваш логин (' + me.login + '):');
      if (!checkLogin || checkLogin.trim().toLowerCase() !== me.login) {
        return alert('Логин не совпал. Удаление отменено.');
      }
      await sb.from('stories').delete().eq('author', me.login);
      await sb.from('messages').delete().eq('sender', me.login);
      const { error } = await sb.from('users').delete().eq('login', me.login);
      if (error) return alert('Ошибка удаления аккаунта: ' + error.message);

      localStorage.removeItem('avibe_user');
      localStorage.removeItem('avibe_pin_' + me.login);
      localStorage.removeItem('avibe_chats_' + me.login);
      localStorage.removeItem('avibe_blocked_' + me.login);
      alert('Аккаунт успешно удалён.');
      location.reload();
    };
  }
}

function initPollsUI() {
  const openBtn = document.getElementById('open-poll-btn');
  const modal = document.getElementById('poll-modal');
  const closeBtn = document.getElementById('close-poll-btn');
  const confirmBtn = document.getElementById('confirm-create-poll-btn');

  if (openBtn) {
    openBtn.onclick = () => {
      document.getElementById('poll-question-input').value = '';
      document.querySelectorAll('.poll-opt-input').forEach(i => i.value = '');
      modal.classList.remove('hidden');
    };
  }
  if (closeBtn) closeBtn.onclick = () => modal.classList.add('hidden');

  if (confirmBtn) {
    confirmBtn.onclick = async () => {
      const question = document.getElementById('poll-question-input').value.trim();
      const opts = Array.from(document.querySelectorAll('.poll-opt-input'))
        .map(i => i.value.trim())
        .filter(Boolean);

      if (!question) return alert('Введите вопрос опроса');
      if (opts.length < 2) return alert('Добавьте минимум 2 варианта ответа');

      const pollData = {
        question,
        options: opts.map(text => ({ text, votes: [] }))
      };

      modal.classList.add('hidden');
      const ok = await createMessage({ text: '', pollData });
      if (ok) playSound('send');
    };
  }
}

window.voteInPoll = async (msgId, optIndex) => {
  const { data } = await sb.from('messages').select('*').eq('id', msgId).single();
  if (!data || !data.poll_data) return;
  const poll = data.poll_data;
  poll.options.forEach((opt, idx) => {
    opt.votes = (opt.votes || []).filter(u => u !== me.login);
    if (idx === optIndex) opt.votes.push(me.login);
  });
  const { error } = await sb.from('messages').update({ poll_data: poll }).eq('id', msgId);
  if (!error) {
    data.poll_data = poll;
    const el = document.getElementById('msg-' + msgId);
    if (el) el.replaceWith(buildMessageEl(data));
  }
};

function initCallsUI() {
  const audioBtn = document.getElementById('audio-call-btn');
  const videoBtn = document.getElementById('video-call-btn');
  const acceptBtn = document.getElementById('accept-call-btn');
  const rejectBtn = document.getElementById('reject-call-btn');
  const hangupBtn = document.getElementById('hangup-call-btn');
  const toggleMicBtn = document.getElementById('toggle-mic-btn');
  const toggleCamBtn = document.getElementById('toggle-cam-btn');

  if (audioBtn) audioBtn.onclick = () => startCall(false);
  if (videoBtn) videoBtn.onclick = () => startCall(true);

  if (acceptBtn) {
    acceptBtn.onclick = async () => {
      if (!pendingOffer || !activeCallPeer) return;
      document.getElementById('incoming-call-controls').classList.add('hidden');
      document.getElementById('active-call-controls').classList.remove('hidden');
      document.getElementById('call-status-text').textContent = 'Соединение...';
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: activeCallIsVideo });
        setupCallMediaUI(activeCallIsVideo);
        createPeerConnection(activeCallPeer);
        localStream.getTracks().forEach(t => peerConnection.addTrack(t, localStream));
        await peerConnection.setRemoteDescription(new RTCSessionDescription(pendingOffer));
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        sendCallSignal(activeCallPeer, 'call-answer', { answer });
        pendingOffer = null;
      } catch (err) {
        alert('Не удалось получить доступ к микрофону/камере: ' + err.message);
        endCall(true);
      }
    };
  }

  if (rejectBtn) rejectBtn.onclick = () => endCall(true);
  if (hangupBtn) hangupBtn.onclick = () => endCall(true);

  if (toggleMicBtn) {
    toggleMicBtn.onclick = () => {
      if (!localStream) return;
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        toggleMicBtn.classList.toggle('muted', !audioTrack.enabled);
      }
    };
  }

  if (toggleCamBtn) {
    toggleCamBtn.onclick = () => {
      if (!localStream) return;
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        toggleCamBtn.classList.toggle('muted', !videoTrack.enabled);
      }
    };
  }
}

function setupCallMediaUI(isVideo) {
  const localVid = document.getElementById('local-video');
  const avatarFallback = document.getElementById('audio-call-avatar');
  const toggleCamBtn = document.getElementById('toggle-cam-btn');
  if (isVideo) {
    localVid.srcObject = localStream;
    localVid.classList.remove('hidden');
    avatarFallback.classList.add('hidden');
    toggleCamBtn.classList.remove('hidden');
  } else {
    localVid.classList.add('hidden');
    avatarFallback.classList.remove('hidden');
    toggleCamBtn.classList.add('hidden');
  }
}

function createPeerConnection(targetLogin) {
  if (peerConnection) peerConnection.close();
  peerConnection = new RTCPeerConnection(RTC_CONFIG);

  peerConnection.onicecandidate = (event) => {
    if (event.candidate) {
      sendCallSignal(targetLogin, 'call-ice', { candidate: event.candidate });
    }
  };

  peerConnection.ontrack = (event) => {
    const remoteVid = document.getElementById('remote-video');
    if (remoteVid && event.streams[0]) {
      remoteVid.srcObject = event.streams[0];
    }
    document.getElementById('call-status-text').textContent = 'В разговоре';
  };

  peerConnection.onconnectionstatechange = () => {
    if (!peerConnection) return;
    if (['disconnected', 'failed', 'closed'].includes(peerConnection.connectionState)) {
      endCall(false);
    }
  };
}

function sendCallSignal(targetLogin, eventName, extraPayload = {}) {
  if (!realtimeChannel || !targetLogin) return;
  realtimeChannel.send({
    type: 'broadcast',
    event: eventName,
    payload: { from: me.login, target: targetLogin, ...extraPayload }
  });
}

async function startCall(isVideo) {
  if (currentChatType !== 'dm' || !currentTarget || currentTarget === me.login) return;
  if (blockedUsers.has(currentTarget)) return alert('Сначала разблокируйте пользователя');

  activeCallPeer = currentTarget;
  activeCallIsVideo = isVideo;
  const peerUser = usersList.find(u => u.login === activeCallPeer);

  document.getElementById('call-peer-name').textContent = peerUser ? peerUser.name : activeCallPeer;
  document.getElementById('call-status-text').textContent = isVideo ? 'Видеовызов...' : 'Аудиовызов...';
  document.getElementById('incoming-call-controls').classList.add('hidden');
  document.getElementById('active-call-controls').classList.remove('hidden');
  document.getElementById('call-modal').classList.remove('hidden');

  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: isVideo });
    setupCallMediaUI(isVideo);
    createPeerConnection(activeCallPeer);
    localStream.getTracks().forEach(t => peerConnection.addTrack(t, localStream));
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    sendCallSignal(activeCallPeer, 'call-offer', { offer, isVideo });
  } catch (err) {
    alert('Не удалось включить микрофон/камеру: ' + err.message);
    endCall(false);
  }
}

function endCall(notifyPeer) {
  if (notifyPeer && activeCallPeer) {
    sendCallSignal(activeCallPeer, 'call-end');
  }
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }
  if (localStream) {
    localStream.getTracks().forEach(t => t.stop());
    localStream = null;
  }
  const remoteVid = document.getElementById('remote-video');
  const localVid = document.getElementById('local-video');
  if (remoteVid) remoteVid.srcObject = null;
  if (localVid) localVid.srcObject = null;

  document.getElementById('toggle-mic-btn')?.classList.remove('muted');
  document.getElementById('toggle-cam-btn')?.classList.remove('muted');
  document.getElementById('call-modal')?.classList.add('hidden');
  activeCallPeer = null;
  pendingOffer = null;
}
function initV2FeaturesUI() {
  const cancelReplyBtn = document.getElementById('cancel-reply-btn');
  if (cancelReplyBtn) cancelReplyBtn.onclick = clearReplyState;

  const closeForwardBtn = document.getElementById('close-forward-btn');
  if (closeForwardBtn) {
    closeForwardBtn.onclick = () => {
      forwardMsgData = null;
      document.getElementById('forward-modal').classList.add('hidden');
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

  const pinnedClick = document.getElementById('pinned-bar-click');
  if (pinnedClick) {
    pinnedClick.onclick = () => {
      const chatId = getActiveChatId();
      const pin = getPinnedMessage(chatId);
      if (pin && pin.id) scrollToMessage(pin.id);
    };
  }

  const toggleSearchBtn = document.getElementById('toggle-chat-search-btn');
  const searchBar = document.getElementById('chat-search-bar');
  const searchInput = document.getElementById('chat-search-input');
  const closeSearchBtn = document.getElementById('close-chat-search-btn');
  const searchCount = document.getElementById('chat-search-count');

  if (toggleSearchBtn && searchBar && searchInput) {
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
    closeSearchBtn.onclick = () => {
      searchBar.classList.add('hidden');
      searchInput.value = '';
      searchCount.textContent = '';
      document.querySelectorAll('.msg-row.search-match').forEach(el => el.classList.remove('search-match'));
    };
    searchInput.oninput = () => {
      const q = searchInput.value.trim().toLowerCase();
      let matches = [];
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
      if (!q) {
        searchCount.textContent = '';
      } else {
        searchCount.textContent = matches.length ? ('Найдено: ' + matches.length) : 'Не найдено';
        if (matches.length) matches[matches.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };
  }

  const emojiBtn = document.getElementById('emoji-btn');
  const emojiPicker = document.getElementById('emoji-picker');
  const msgIn = document.getElementById('msg-input');
  if (emojiBtn && emojiPicker && msgIn) {
    emojiPicker.innerHTML = '';
    EMOJI_LIST.forEach(em => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'emoji-item';
      b.textContent = em;
      b.onclick = () => {
        msgIn.value += em;
        msgIn.focus();
      };
      emojiPicker.appendChild(b);
    });
    emojiBtn.onclick = () => emojiPicker.classList.toggle('hidden');
  }

  const closeLightbox = document.getElementById('close-lightbox-btn');
  const lightboxModal = document.getElementById('lightbox-modal');
  if (closeLightbox && lightboxModal) {
    closeLightbox.onclick = () => lightboxModal.classList.add('hidden');
    lightboxModal.onclick = (e) => {
      if (e.target === lightboxModal) lightboxModal.classList.add('hidden');
    };
  }
}

function openLightbox(url) {
  const modal = document.getElementById('lightbox-modal');
  const img = document.getElementById('lightbox-img');
  const dl = document.getElementById('lightbox-download');
  if (!modal || !img) return;
  img.src = url;
  if (dl) dl.href = url;
  modal.classList.remove('hidden');
}

function setReplyState(msg) {
  const authorObj = usersList.find(u => u.login === msg.sender);
  const authorName = msg.sender === me.login ? 'Вы' : (authorObj ? authorObj.name : msg.sender);
  const previewText = msg.poll_data ? ('📊 ' + msg.poll_data.question) : (msg.text || (msg.media_type === 'voice' ? '🎤 Голосовое сообщение' : (msg.file_name || '📎 Медиафайл')));
  replyToMsg = { id: msg.id, sender: msg.sender, authorName, text: previewText };
  document.getElementById('reply-preview-author').textContent = 'Ответ: ' + authorName;
  document.getElementById('reply-preview-text').textContent = previewText;
  document.getElementById('reply-preview-bar').classList.remove('hidden');
  document.getElementById('msg-input').focus();
}

function clearReplyState() {
  replyToMsg = null;
  document.getElementById('reply-preview-bar').classList.add('hidden');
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
  if (currentChatType === 'group') {
    const grp = groupsList.find(g => g.id === chatId);
    return grp ? grp.pinned_msg : null;
  }
  const raw = localStorage.getItem('avibe_pin_' + me.login + '_' + chatId);
  try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}

function renderPinnedBar() {
  const bar = document.getElementById('pinned-bar');
  const textEl = document.getElementById('pinned-bar-text');
  if (!bar || !textEl) return;
  const chatId = getActiveChatId();
  const pin = getPinnedMessage(chatId);
  if (pin && pin.text) {
    textEl.textContent = pin.text;
    bar.classList.remove('hidden');
  } else {
    bar.classList.add('hidden');
  }
}

async function pinMessage(msg) {
  const chatId = getActiveChatId();
  if (!chatId) return;
  const label = msg.poll_data ? ('📊 ' + msg.poll_data.question) : (msg.text || (msg.media_type === 'voice' ? '🎤 Голосовое сообщение' : (msg.file_name || '📎 Медиафайл')));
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
    ...usersList
      .filter(u => u.login !== me.login && activeContacts.has(u.login) && !blockedUsers.has(u.login))
      .map(u => ({ id: u.login, type: 'dm', label: '👤 ' + u.name + (u.uid ? ' #' + u.uid : '') }))
  ];

  targets.forEach(t => {
    const item = document.createElement('div');
    item.className = 'forward-item';
    item.textContent = t.label;
    item.onclick = async () => {
      const targetChatId = t.type === 'group' ? t.id : getDirectChatId(me.login, t.id);
      const origAuthor = usersList.find(u => u.login === forwardMsgData.sender);
      const origName = origAuthor ? origAuthor.name : forwardMsgData.sender;
      const newMsg = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        chat_id: targetChatId,
        sender: me.login,
        text: forwardMsgData.text || '',
        media_url: forwardMsgData.media_url || '',
        media_type: forwardMsgData.media_type || '',
        file_name: forwardMsgData.file_name || '',
        poll_data: forwardMsgData.poll_data || null,
        forwarded_from: forwardMsgData.forwarded_from || origName,
        is_read: false,
        edited: false,
        reactions: {},
        created_at: Date.now()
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
  const blockBtn = document.getElementById('block-user-btn');
  const removeBtn = document.getElementById('remove-friend-btn');

  if (blockBtn) {
    blockBtn.onclick = () => {
      if (currentChatType !== 'dm' || !currentTarget || currentTarget === me.login) return;
      if (blockedUsers.has(currentTarget)) {
        blockedUsers.delete(currentTarget);
        saveBlockedList();
        blockBtn.textContent = '🚫 Заблокировать';
        blockBtn.style.color = '#fbbf24';
        alert('Пользователь разблокирован');
      } else {
        if (!confirm('Заблокировать этого пользователя? Вы перестанете получать от него сообщения и уведомления.')) return;
        blockedUsers.add(currentTarget);
        saveBlockedList();
        blockBtn.textContent = '✅ Разблокировать';
        blockBtn.style.color = '#22c55e';
        alert('Пользователь заблокирован');
      }
      renderChatsList();
      updateChatHeader();
    };
  }

  if (removeBtn) {
    removeBtn.onclick = async () => {
      if (currentChatType !== 'dm' || !currentTarget || currentTarget === me.login) return;
      const targetLogin = currentTarget;
      const p = usersList.find(u => u.login === targetLogin);
      const label = p ? p.name : targetLogin;
      if (!confirm('Удалить «' + label + '» из друзей и очистить ваш чат?')) return;

      const chatId = getDirectChatId(me.login, targetLogin);
      await sb.from('messages').delete().eq('chat_id', chatId);

      activeContacts.delete(targetLogin);
      localStorage.setItem('avibe_chats_' + me.login, JSON.stringify(Array.from(activeContacts)));
      delete unreadCounts[targetLogin];
      delete lastMessagesMap[chatId];

      document.getElementById('user-info-modal').classList.add('hidden');
      currentTarget = null;
      document.getElementById('chat-panel').classList.add('mobile-hidden');
      document.getElementById('sidebar').classList.remove('mobile-hidden');
      ['chat-header', 'messages-container', 'chat-input-bar', 'pinned-bar', 'chat-search-bar', 'channel-readonly-banner'].forEach(id => document.getElementById(id).classList.add('hidden'));
      document.getElementById('empty-chat-screen').classList.remove('hidden');
      renderChatsList();
    };
  }
}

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
    ul.style.cssText = 'margin: 0; padding-left: 18px; color: var(--text-main);';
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

function initGroupsUI() {
  const openBtn = document.getElementById('open-create-group-btn');
  const modal = document.getElementById('create-group-modal');
  const closeBtn = document.getElementById('close-create-group-btn');
  const confirmBtn = document.getElementById('confirm-create-group-btn');
  const addMemberBtn = document.getElementById('add-member-btn');
  const deleteGroupBtn = document.getElementById('delete-group-btn');
  const leaveGroupBtn = document.getElementById('leave-group-btn');

  if (openBtn) openBtn.onclick = () => modal.classList.remove('hidden');
  if (closeBtn) closeBtn.onclick = () => modal.classList.add('hidden');

  if (confirmBtn) {
    confirmBtn.onclick = async () => {
      const isChannel = document.getElementById('community-type-select')?.value === 'channel';
      const name = document.getElementById('group-name-input').value.trim();
      const description = document.getElementById('group-desc-input')?.value.trim() || '';
      const rawIds = document.getElementById('group-members-input').value.trim();
      if (!name) return alert('Введите название');

      const memberLogins = [me.login];
      if (rawIds) {
        rawIds.split(',').forEach(part => {
          const cleanId = part.trim().replace(/^#/, '');
          const found = usersList.find(u => u.uid === cleanId);
          if (found && !memberLogins.includes(found.login)) memberLogins.push(found.login);
        });
      }

      const group = {
        id: 'grp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        name,
        description,
        is_channel: isChannel,
        owner: me.login,
        members: memberLogins,
        created_at: Date.now()
      };

      const { error } = await sb.from('groups').insert([group]);
      if (error) return alert('Ошибка создания: ' + error.message);

      document.getElementById('group-name-input').value = '';
      if (document.getElementById('group-desc-input')) document.getElementById('group-desc-input').value = '';
      document.getElementById('group-members-input').value = '';
      modal.classList.add('hidden');
      await loadGroups();
      selectChat(group.id, 'group');
    };
  }

  if (addMemberBtn) {
    addMemberBtn.onclick = async () => {
      if (currentChatType !== 'group') return;
      const cleanId = document.getElementById('add-member-uid-input').value.trim().replace(/^#/, '');
      const found = usersList.find(u => u.uid === cleanId);
      if (!found) return alert('Пользователь с таким 5-значным ID не найден');
      const grp = groupsList.find(g => g.id === currentTarget);
      if (!grp) return;
      const members = Array.isArray(grp.members) ? grp.members.slice() : [me.login];
      if (members.includes(found.login)) return alert('Этот пользователь уже состоит здесь');
      members.push(found.login);
      await sb.from('groups').update({ members }).eq('id', grp.id);
      document.getElementById('add-member-uid-input').value = '';
      await loadGroups();
      updateChatHeader();
      alert('Пользователь ' + found.name + ' добавлен!');
    };
  }

  if (deleteGroupBtn) {
    deleteGroupBtn.onclick = async () => {
      if (currentChatType !== 'group') return;
      const grp = groupsList.find(g => g.id === currentTarget);
      if (!grp) return;
      if (!confirm('Удалить «' + grp.name + '» и все сообщения навсегда?')) return;
      await sb.from('messages').delete().eq('chat_id', grp.id);
      const { error } = await sb.from('groups').delete().eq('id', grp.id);
      if (error) return alert('Ошибка удаления: ' + error.message);
      document.getElementById('user-info-modal').classList.add('hidden');
      currentTarget = null;
      document.getElementById('chat-panel').classList.add('mobile-hidden');
      document.getElementById('sidebar').classList.remove('mobile-hidden');
      ['chat-header', 'messages-container', 'chat-input-bar', 'pinned-bar', 'chat-search-bar', 'channel-readonly-banner'].forEach(id => document.getElementById(id).classList.add('hidden'));
      document.getElementById('empty-chat-screen').classList.remove('hidden');
      await loadGroups();
    };
  }

  if (leaveGroupBtn) {
    leaveGroupBtn.onclick = async () => {
      if (currentChatType !== 'group') return;
      const grp = groupsList.find(g => g.id === currentTarget);
      if (!grp) return;
      if (!confirm('Выйти / отписаться от «' + grp.name + '»?')) return;
      const members = (Array.isArray(grp.members) ? grp.members : []).filter(login => login !== me.login);
      const { error } = await sb.from('groups').update({ members }).eq('id', grp.id);
      if (error) return alert('Ошибка: ' + error.message);
      document.getElementById('user-info-modal').classList.add('hidden');
      currentTarget = null;
      document.getElementById('chat-panel').classList.add('mobile-hidden');
      document.getElementById('sidebar').classList.remove('mobile-hidden');
      ['chat-header', 'messages-container', 'chat-input-bar', 'pinned-bar', 'chat-search-bar', 'channel-readonly-banner'].forEach(id => document.getElementById(id).classList.add('hidden'));
      document.getElementById('empty-chat-screen').classList.remove('hidden');
      await loadGroups();
    };
  }
}

async function loadGroups() {
  const { data, error } = await sb.from('groups').select('*').order('created_at', { ascending: false });
  if (error || !data) return;
  allCommunities = data;
  groupsList = data.filter(g => Array.isArray(g.members) && g.members.includes(me.login));
  renderChatsList();
  if (currentChatType === 'group' && currentTarget) renderPinnedBar();
}

function initStoriesUI() {
  document.querySelectorAll('.color-dot').forEach(dot => {
    dot.onclick = () => { selectedStoryBg = dot.dataset.bg; };
  });
  const fileIn = document.getElementById('story-file-input');
  if (fileIn) {
    fileIn.onchange = async (e) => {
      const file = e.target.files[0];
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
      const { error } = await sb.from('stories').insert([story]);
      if (error) return alert('Ошибка таблицы stories: ' + error.message);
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
  storiesList = data || [];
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
    if (seenAuthors.has(s.author) || blockedUsers.has(s.author)) return;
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

function formatPreviewLabel(msg) {
  if (!msg) return '';
  const prefix = msg.sender === me.login ? 'Вы: ' : '';
  if (msg.poll_data && msg.poll_data.question) return prefix + '📊 ' + msg.poll_data.question;
  if (msg.text) return prefix + msg.text;
  if (msg.media_type === 'voice') return prefix + '🎤 Голосовое сообщение';
  if (msg.media_type === 'image') return prefix + '🖼️ Фотография';
  if (msg.media_type === 'video') return prefix + '🎬 Видео';
  if (msg.media_type === 'file') return prefix + '📄 ' + (msg.file_name || 'Файл');
  return prefix + 'Сообщение';
}

function formatShortTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

async function syncContactsFromServer() {
  if (!me) return;
  const { data, error } = await sb.from('messages')
    .select('chat_id, sender, text, media_type, file_name, poll_data, created_at')
    .order('created_at', { ascending: false })
    .limit(400);
  if (error || !data) return;

  let added = false;
  let updatedMap = false;

  data.forEach(row => {
    if (!row.chat_id) return;
    if (row.chat_id.startsWith('dm:')) {
      const parts = row.chat_id.split(':');
      if (parts.length === 3 && (parts[1] === me.login || parts[2] === me.login)) {
        const other = parts[1] === me.login ? parts[2] : parts[1];
        if (!lastMessagesMap[row.chat_id] || row.created_at > lastMessagesMap[row.chat_id].created_at) {
          lastMessagesMap[row.chat_id] = row;
          updatedMap = true;
        }
        if (other && other !== me.login && !blockedUsers.has(other) && !activeContacts.has(other)) {
          activeContacts.add(other);
          added = true;
        }
      }
    } else if (row.chat_id.startsWith('grp_')) {
      if (!lastMessagesMap[row.chat_id] || row.created_at > lastMessagesMap[row.chat_id].created_at) {
        lastMessagesMap[row.chat_id] = row;
        updatedMap = true;
      }
    }
  });

  if (added) {
    localStorage.setItem('avibe_chats_' + me.login, JSON.stringify(Array.from(activeContacts)));
  }
  if (added || updatedMap) renderChatsList();
}
async function enterApp() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-screen').classList.remove('hidden');
  requestSystemNotifications();
  lastCheckTimestamp = Date.now();
  const savedRaw = localStorage.getItem('avibe_chats_' + me.login);
  const saved = savedRaw ? JSON.parse(savedRaw) : [];
  activeContacts = new Set(saved);
  const blockedRaw = localStorage.getItem('avibe_blocked_' + me.login);
  const blocked = blockedRaw ? JSON.parse(blockedRaw) : [];
  blockedUsers = new Set(blocked);
  updateMyCard();
  renderChatsList();
  await loadAllUsers();
  await syncContactsFromServer();
  await loadGroups();
  await loadStories();
  setupRealtime();
  startFallbackSync();
}

function getActiveChatId() {
  if (!currentTarget) return null;
  if (currentChatType === 'group') return currentTarget;
  return getDirectChatId(me.login, currentTarget);
}

async function markChatAsRead(chatId) {
  if (!chatId || !me) return;
  await sb.from('messages')
    .update({ is_read: true })
    .eq('chat_id', chatId)
    .neq('sender', me.login)
    .eq('is_read', false);
}

function startFallbackSync() {
  if (syncTimer) clearInterval(syncTimer);
  syncTimer = setInterval(async () => {
    if (!me) return;
    await syncContactsFromServer();
    await loadGroups();
    const { data: recentMsgs } = await sb.from('messages').select('*')
      .gt('created_at', lastCheckTimestamp)
      .order('created_at', { ascending: true });
    if (recentMsgs && recentMsgs.length) {
      recentMsgs.forEach(m => {
        if (m.created_at > lastCheckTimestamp) lastCheckTimestamp = m.created_at;
        handleIncomingMessage(m);
      });
    }
    const chatId = getActiveChatId();
    if (chatId) {
      const { data, error } = await sb.from('messages').select('*')
        .eq('chat_id', chatId)
        .order('created_at', { ascending: true });
      if (!error && data && getActiveChatId() === chatId) {
        let hasUnreadIncoming = false;
        const serverIds = new Set(data.map(m => m.id));
        document.querySelectorAll('#messages-container .msg-row').forEach(rowEl => {
          const domId = rowEl.id.replace('msg-', '');
          if (domId && !serverIds.has(domId)) rowEl.remove();
        });
        data.forEach(msg => {
          if (blockedUsers.has(msg.sender)) return;
          if (msg.sender !== me.login && !msg.is_read) hasUnreadIncoming = true;
          const existingEl = document.getElementById('msg-' + msg.id);
          if (!existingEl) {
            appendMessage(msg);
          } else {
            const sig = JSON.stringify({
              t: msg.text,
              e: msg.edited,
              r: msg.reactions,
              rd: msg.is_read,
              p: msg.poll_data
            });
            if (existingEl.dataset.sig !== sig) {
              existingEl.replaceWith(buildMessageEl(msg));
            }
          }
        });
        if (hasUnreadIncoming && !document.hidden) markChatAsRead(chatId);
      }
    }
  }, 2000);
}

async function loadAllUsers() {
  let { data, error } = await sb.from('users').select('login, name, bio, avatar, uid');
  if (error) {
    const fallback = await sb.from('users').select('login, name, bio, avatar');
    data = fallback.data;
    error = fallback.error;
  }
  if (error && switchToProxy()) {
    const retry = await sb.from('users').select('login, name, bio, avatar, uid');
    data = retry.data;
    error = retry.error;
  }
  if (error || !data) return;
  const allUids = data.map(u => u.uid).filter(Boolean);
  usersList = data.map(u => ({
    ...u,
    online: onlineUsers.has(u.login) || u.login === me.login
  }));
  const updatedMe = usersList.find(u => u.login === me.login);
  if (updatedMe) {
    if (!updatedMe.uid) {
      const newUid = generateFiveDigitId(allUids);
      updatedMe.uid = newUid;
      await sb.from('users').update({ uid: newUid }).eq('login', me.login);
    }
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
    .on('postgres_changes', { event: '*', schema: 'public', table: 'groups' }, loadGroups)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, loadStories)
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      if (blockedUsers.has(payload.from)) return;
      if (currentChatType === 'dm' && currentTarget === payload.from && payload.target === me.login && payload.from !== me.login) {
        const st = document.getElementById('chat-status');
        if (payload.isTyping) {
          const u = usersList.find(x => x.login === payload.from);
          st.textContent = (u ? u.name : payload.from) + ' печатает...';
        } else updateChatHeader();
      }
    })
    .on('broadcast', { event: 'call-offer' }, ({ payload }) => {
      if (payload.target !== me.login || blockedUsers.has(payload.from)) return;
      if (activeCallPeer) {
        sendCallSignal(payload.from, 'call-end');
        return;
      }
      activeCallPeer = payload.from;
      activeCallIsVideo = !!payload.isVideo;
      pendingOffer = payload.offer;
      const caller = usersList.find(u => u.login === payload.from);
      document.getElementById('call-peer-name').textContent = caller ? caller.name : payload.from;
      document.getElementById('call-status-text').textContent = activeCallIsVideo ? 'Входящий видеозвонок...' : 'Входящий аудиозвонок...';
      document.getElementById('incoming-call-controls').classList.remove('hidden');
      document.getElementById('active-call-controls').classList.add('hidden');
      document.getElementById('local-video').classList.add('hidden');
      document.getElementById('audio-call-avatar').classList.remove('hidden');
      document.getElementById('call-modal').classList.remove('hidden');
      playSound('receive');
    })
    .on('broadcast', { event: 'call-answer' }, async ({ payload }) => {
      if (payload.target !== me.login || payload.from !== activeCallPeer || !peerConnection) return;
      await peerConnection.setRemoteDescription(new RTCSessionDescription(payload.answer));
      document.getElementById('call-status-text').textContent = 'В разговоре';
    })
    .on('broadcast', { event: 'call-ice' }, async ({ payload }) => {
      if (payload.target !== me.login || payload.from !== activeCallPeer || !peerConnection) return;
      try {
        await peerConnection.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch (e) {}
    })
    .on('broadcast', { event: 'call-end' }, ({ payload }) => {
      if (payload.target !== me.login || payload.from !== activeCallPeer) return;
      endCall(false);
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
  const pair = [u1, u2].sort();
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
    const { data: allUsers } = await sb.from('users').select('uid');
    const existingUids = (allUsers || []).map(x => x.uid).filter(Boolean);
    const uid = generateFiveDigitId(existingUids);
    const newUser = { login, password, name: login, bio: 'Привет! Я использую AVibe.', avatar: '', uid };
    const { error: insErr } = await sb.from('users').insert([newUser]);
    if (insErr) { errEl.textContent = 'Ошибка регистрации: ' + insErr.message; return; }
    me = newUser;
  }
  errEl.textContent = '';
  localStorage.setItem('avibe_user', JSON.stringify(me));
  enterApp();
}

function updateMyCard() {
  document.getElementById('my-name-display').textContent = me.name + (me.uid ? '  #' + me.uid : '');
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
  await loadGroups();
  renderChatsList();
};

function renderChatsList() {
  const rawQuery = document.getElementById('search-input').value.trim();
  const query = rawQuery.replace(/^#/, '');
  const container = document.getElementById('chats-list');
  container.innerHTML = '';

  if (!query) {
    const favChatId = getDirectChatId(me.login, me.login);
    const favLast = lastMessagesMap[favChatId];
    const favItem = document.createElement('div');
    favItem.className = 'chat-item' + (currentChatType === 'dm' && currentTarget === me.login ? ' active' : '');
    const favWrap = document.createElement('div');
    favWrap.className = 'avatar-wrap';
    const favFb = document.createElement('div');
    favFb.className = 'avatar-fallback';
    favFb.textContent = '🔖';
    favWrap.appendChild(favFb);

    const favInfo = document.createElement('div');
    favInfo.className = 'chat-item-info';
    const favTop = document.createElement('div');
    favTop.className = 'chat-item-top';
    const favName = document.createElement('div');
    favName.className = 'chat-item-name';
    favName.textContent = 'Избранное';
    favTop.appendChild(favName);
    if (favLast) {
      const favTime = document.createElement('div');
      favTime.className = 'chat-item-time';
      favTime.textContent = formatShortTime(favLast.created_at);
      favTop.appendChild(favTime);
    }
    const favSub = document.createElement('div');
    favSub.className = 'chat-item-sub';
    favSub.textContent = favLast ? formatPreviewLabel(favLast) : ('Ваш ID: #' + (me.uid || '-----'));
    favInfo.appendChild(favTop);
    favInfo.appendChild(favSub);
    favItem.appendChild(favWrap);
    favItem.appendChild(favInfo);
    favItem.onclick = () => selectChat(me.login, 'dm');
    container.appendChild(favItem);

    const sortedGroups = [...groupsList].sort((a, b) => {
      const ta = lastMessagesMap[a.id]?.created_at || a.created_at || 0;
      const tb = lastMessagesMap[b.id]?.created_at || b.created_at || 0;
      return tb - ta;
    });

    sortedGroups.forEach(g => {
      const lastMsg = lastMessagesMap[g.id];
      const gItem = document.createElement('div');
      gItem.className = 'chat-item' + (currentChatType === 'group' && currentTarget === g.id ? ' active' : '');
      const gWrap = document.createElement('div');
      gWrap.className = 'avatar-wrap';
      const gFb = document.createElement('div');
      gFb.className = 'avatar-fallback';
      gFb.textContent = g.is_channel ? '📢' : '👥';
      gWrap.appendChild(gFb);

      const gInfo = document.createElement('div');
      gInfo.className = 'chat-item-info';
      const gTop = document.createElement('div');
      gTop.className = 'chat-item-top';
      const gName = document.createElement('div');
      gName.className = 'chat-item-name';
      gName.textContent = g.name;
      gTop.appendChild(gName);
      if (lastMsg) {
        const gTime = document.createElement('div');
        gTime.className = 'chat-item-time';
        gTime.textContent = formatShortTime(lastMsg.created_at);
        gTop.appendChild(gTime);
      }
      const gSub = document.createElement('div');
      gSub.className = 'chat-item-sub';
      const roleLabel = g.is_channel ? ('Канал • ' + g.members.length + ' подп.') : ('Группа • ' + g.members.length + ' уч.');
      gSub.textContent = lastMsg ? formatPreviewLabel(lastMsg) : roleLabel;
      gInfo.appendChild(gTop);
      gInfo.appendChild(gSub);
      gItem.appendChild(gWrap);
      gItem.appendChild(gInfo);

      const gCount = unreadCounts[g.id] || 0;
      if (gCount > 0) {
        const badge = document.createElement('div');
        badge.className = 'unread-badge';
        badge.textContent = gCount;
        gItem.appendChild(badge);
      }
      gItem.onclick = () => selectChat(g.id, 'group');
      container.appendChild(gItem);
    });
  } else {
    const foundChannels = allCommunities.filter(c =>
      c.is_channel && c.name.toLowerCase().includes(query.toLowerCase())
    );
    foundChannels.forEach(ch => {
      const isMember = Array.isArray(ch.members) && ch.members.includes(me.login);
      const chItem = document.createElement('div');
      chItem.className = 'chat-item';
      const chWrap = document.createElement('div');
      chWrap.className = 'avatar-wrap';
      const chFb = document.createElement('div');
      chFb.className = 'avatar-fallback';
      chFb.textContent = '📢';
      chWrap.appendChild(chFb);

      const chInfo = document.createElement('div');
      chInfo.className = 'chat-item-info';
      const chName = document.createElement('div');
      chName.className = 'chat-item-name';
      chName.textContent = ch.name;
      const chSub = document.createElement('div');
      chSub.className = 'chat-item-sub';
      chSub.textContent = isMember ? 'Канал • Вы подписаны' : 'Нажмите, чтобы подписаться (' + (ch.members?.length || 1) + ' подп.)';
      chInfo.appendChild(chName);
      chInfo.appendChild(chSub);
      chItem.appendChild(chWrap);
      chItem.appendChild(chInfo);
      chItem.onclick = async () => {
        if (!isMember) {
          const members = [...(ch.members || []), me.login];
          await sb.from('groups').update({ members }).eq('id', ch.id);
          await loadGroups();
        }
        selectChat(ch.id, 'group');
      };
      container.appendChild(chItem);
    });
  }

  let filtered = usersList.filter(u =>
    u.login !== me.login &&
    (query ? (u.uid === query) : activeContacts.has(u.login))
  );

  if (!query) {
    filtered.sort((a, b) => {
      const ta = lastMessagesMap[getDirectChatId(me.login, a.login)]?.created_at || 0;
      const tb = lastMessagesMap[getDirectChatId(me.login, b.login)]?.created_at || 0;
      return tb - ta;
    });
  }

  if (!filtered.length && query && !container.children.length) {
    const emptyEl = document.createElement('div');
    emptyEl.style.cssText = 'text-align:center;color:#94a3b8;font-size:13px;padding:24px 12px;';
    emptyEl.textContent = 'Ничего не найдено. Введите точный 5-значный ID друга или название канала';
    container.appendChild(emptyEl);
    return;
  }

  filtered.forEach(u => {
    const isBlocked = blockedUsers.has(u.login);
    const dmId = getDirectChatId(me.login, u.login);
    const lastMsg = lastMessagesMap[dmId];
    const item = document.createElement('div');
    item.className = 'chat-item' + (currentChatType === 'dm' && currentTarget === u.login ? ' active' : '');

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
    dot.className = 'status-dot' + (!isBlocked && u.online ? ' online' : '');
    avWrap.appendChild(dot);

    const info = document.createElement('div');
    info.className = 'chat-item-info';
    const topRow = document.createElement('div');
    topRow.className = 'chat-item-top';
    const nameEl = document.createElement('div');
    nameEl.className = 'chat-item-name';
    nameEl.textContent = u.name + (u.uid ? ' #' + u.uid : '') + (isBlocked ? ' 🚫' : '');
    topRow.appendChild(nameEl);
    if (lastMsg && !isBlocked) {
      const timeEl = document.createElement('div');
      timeEl.className = 'chat-item-time';
      timeEl.textContent = formatShortTime(lastMsg.created_at);
      topRow.appendChild(timeEl);
    }

    const subEl = document.createElement('div');
    subEl.className = 'chat-item-sub';
    subEl.textContent = isBlocked
      ? 'Пользователь заблокирован'
      : (lastMsg ? formatPreviewLabel(lastMsg) : (u.bio || 'ID: #' + (u.uid || '-----')));
    info.appendChild(topRow);
    info.appendChild(subEl);

    item.appendChild(avWrap);
    item.appendChild(info);

    const count = unreadCounts[u.login] || 0;
    if (count > 0 && !isBlocked) {
      const badge = document.createElement('div');
      badge.className = 'unread-badge';
      badge.textContent = count;
      item.appendChild(badge);
    }
    item.onclick = () => selectChat(u.login, 'dm');
    container.appendChild(item);
  });
}

async function selectChat(targetId, type = 'dm') {
  currentTarget = targetId;
  currentChatType = type;
  clearReplyState();
  document.getElementById('emoji-picker')?.classList.add('hidden');
  document.getElementById('chat-search-bar')?.classList.add('hidden');
  document.getElementById('chat-search-input').value = '';
  document.getElementById('chat-search-count').textContent = '';

  if (type === 'dm') addContactToList(targetId);
  document.getElementById('search-input').value = '';
  unreadCounts[targetId] = 0;
  renderChatsList();
  updateChatHeader();
  renderPinnedBar();

  document.getElementById('empty-chat-screen').classList.add('hidden');
  ['chat-header', 'messages-container'].forEach(id => document.getElementById(id).classList.remove('hidden'));

  const inputBar = document.getElementById('chat-input-bar');
  const readonlyBanner = document.getElementById('channel-readonly-banner');
  const pollBtn = document.getElementById('open-poll-btn');
  const audioCallBtn = document.getElementById('audio-call-btn');
  const videoCallBtn = document.getElementById('video-call-btn');

  if (type === 'group') {
    const grp = groupsList.find(g => g.id === targetId);
    const isReadonlyChannel = grp && grp.is_channel && grp.owner !== me.login;
    if (isReadonlyChannel) {
      inputBar.classList.add('hidden');
      readonlyBanner.classList.remove('hidden');
    } else {
      inputBar.classList.remove('hidden');
      readonlyBanner.classList.add('hidden');
    }
    pollBtn?.classList.remove('hidden');
    audioCallBtn?.classList.add('hidden');
    videoCallBtn?.classList.add('hidden');
  } else {
    inputBar.classList.remove('hidden');
    readonlyBanner.classList.add('hidden');
    pollBtn?.classList.add('hidden');
    if (targetId !== me.login && !blockedUsers.has(targetId)) {
      audioCallBtn?.classList.remove('hidden');
      videoCallBtn?.classList.remove('hidden');
    } else {
      audioCallBtn?.classList.add('hidden');
      videoCallBtn?.classList.add('hidden');
    }
  }

  document.getElementById('sidebar').classList.add('mobile-hidden');
  document.getElementById('chat-panel').classList.remove('mobile-hidden');

  const box = document.getElementById('messages-container');
  box.innerHTML = '';
  const chatId = getActiveChatId();
  const { data } = await sb.from('messages').select('*')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: true });

  if (data && getActiveChatId() === chatId) {
    let hasUnread = false;
    data.forEach(msg => {
      if (!blockedUsers.has(msg.sender)) {
        if (msg.sender !== me.login && !msg.is_read) hasUnread = true;
        appendMessage(msg);
      }
    });
    if (hasUnread) markChatAsRead(chatId);
  }
}

document.getElementById('back-btn').onclick = () => {
  currentTarget = null;
  clearReplyState();
  renderChatsList();
  document.getElementById('chat-panel').classList.add('mobile-hidden');
  document.getElementById('sidebar').classList.remove('mobile-hidden');
};

function updateChatHeader() {
  const img = document.getElementById('chat-avatar');
  const fb = document.getElementById('chat-avatar-fallback');
  if (currentChatType === 'group') {
    const grp = groupsList.find(g => g.id === currentTarget);
    if (!grp) return;
    document.getElementById('chat-title').textContent = grp.name;
    document.getElementById('chat-status').textContent = grp.is_channel
      ? ('канал • подписчиков: ' + grp.members.length)
      : ('участников: ' + grp.members.length + ' (нажмите для управления)');
    fb.textContent = grp.is_channel ? '📢' : '👥';
    fb.classList.remove('hidden');
    img.classList.add('hidden');
    return;
  }
  if (currentTarget === me.login) {
    document.getElementById('chat-title').textContent = 'Избранное';
    document.getElementById('chat-status').textContent = 'Ваш личный ID: #' + (me.uid || '-----');
    fb.textContent = '🔖';
    fb.classList.remove('hidden');
    img.classList.add('hidden');
    return;
  }
  const p = usersList.find(u => u.login === currentTarget);
  if (!p) return;
  const isBlocked = blockedUsers.has(p.login);
  document.getElementById('chat-title').textContent = p.name;
  document.getElementById('chat-status').textContent = isBlocked ? 'заблокирован' : (p.online ? 'в сети' : 'не в сети');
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
  const img = document.getElementById('view-user-avatar');
  const fb = document.getElementById('view-user-fallback');
  const addBox = document.getElementById('group-add-member-box');
  const addRow = document.getElementById('add-member-row');
  const dmBox = document.getElementById('dm-actions-box');
  const delGrpBtn = document.getElementById('delete-group-btn');
  const leaveGrpBtn = document.getElementById('leave-group-btn');
  const blockBtn = document.getElementById('block-user-btn');

  if (currentChatType === 'group') {
    const grp = groupsList.find(g => g.id === currentTarget);
    if (!grp) return;
    document.getElementById('view-user-name').textContent = grp.name;
    document.getElementById('view-user-login').textContent = grp.is_channel
      ? ('Канал • ' + grp.members.length + ' подп.')
      : ('Групповой чат • ' + grp.members.length + ' уч.');
    const memberNames = grp.members.map(login => {
      const u = usersList.find(x => x.login === login);
      return u ? (u.name + (u.uid ? ' (#' + u.uid + ')' : '')) : login;
    });
    const descPart = grp.description ? (grp.description + '\n\n') : '';
    document.getElementById('view-user-bio').textContent = descPart + 'Участники: ' + memberNames.join(', ');
    fb.textContent = grp.is_channel ? '📢' : '👥';
    fb.classList.remove('hidden');
    img.classList.add('hidden');
    dmBox.classList.add('hidden');
    addBox.classList.remove('hidden');
    if (grp.is_channel && grp.owner !== me.login) {
      addRow?.classList.add('hidden');
    } else {
      addRow?.classList.remove('hidden');
    }
    if (grp.owner === me.login) {
      delGrpBtn.classList.remove('hidden');
      leaveGrpBtn.classList.add('hidden');
    } else {
      delGrpBtn.classList.add('hidden');
      leaveGrpBtn.classList.remove('hidden');
    }
    document.getElementById('user-info-modal').classList.remove('hidden');
    return;
  }

  addBox.classList.add('hidden');
  delGrpBtn.classList.add('hidden');
  leaveGrpBtn.classList.add('hidden');
  const p = usersList.find(u => u.login === currentTarget) || me;
  if (!p) return;
  document.getElementById('view-user-name').textContent = p.name;
  document.getElementById('view-user-login').textContent = 'ID: #' + (p.uid || '-----');
  document.getElementById('view-user-bio').textContent = p.bio || 'Пользователь ничего не указал о себе.';

  if (p.login !== me.login) {
    dmBox.classList.remove('hidden');
    if (blockedUsers.has(p.login)) {
      blockBtn.textContent = '✅ Разблокировать';
      blockBtn.style.color = '#22c55e';
    } else {
      blockBtn.textContent = '🚫 Заблокировать';
      blockBtn.style.color = '#fbbf24';
    }
  } else {
    dmBox.classList.add('hidden');
  }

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
  document.getElementById('edit-pin').value = localStorage.getItem('avibe_pin_' + me.login) || '';
  document.getElementById('edit-new-password').value = '';
  document.getElementById('my-uid-badge').textContent = 'Ваш личный ID для поиска: #' + (me.uid || '-----');
  const themeSel = document.getElementById('theme-select');
  if (themeSel) themeSel.value = localStorage.getItem('avibe_theme') || 'default';
  const prev = document.getElementById('edit-avatar-preview');
  if (pendingAvatarUrl) {
    prev.src = pendingAvatarUrl;
    prev.classList.remove('hidden');
  } else {
    prev.classList.add('hidden');
  }
  document.getElementById('profile-modal').classList.remove('hidden');
};

document.getElementById('theme-select').onchange = (e) => {
  applyTheme(e.target.value);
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
  const pinVal = document.getElementById('edit-pin').value.trim();
  const newPass = document.getElementById('edit-new-password').value.trim();
  const themeVal = document.getElementById('theme-select')?.value || 'default';

  if (pinVal && !/^\d{4}$/.test(pinVal)) {
    return alert('PIN-код должен состоять ровно из 4 цифр (или оставьте поле пустым)');
  }
  if (newPass && newPass.length < 4) {
    return alert('Новый пароль должен быть не короче 4 символов');
  }

  if (pinVal) localStorage.setItem('avibe_pin_' + me.login, pinVal);
  else localStorage.removeItem('avibe_pin_' + me.login);

  applyTheme(themeVal);

  const updatePayload = { name, bio, avatar: pendingAvatarUrl };
  if (newPass) updatePayload.password = newPass;

  const { error } = await sb.from('users').update(updatePayload).eq('login', me.login);
  if (error) return alert('Ошибка сохранения профиля: ' + error.message);

  Object.assign(me, updatePayload);
  localStorage.setItem('avibe_user', JSON.stringify(me));
  updateMyCard();
  document.getElementById('profile-modal').classList.add('hidden');
};

document.getElementById('close-profile-btn').onclick = () => {
  applyTheme(localStorage.getItem('avibe_theme') || 'default');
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
  if (currentChatType === 'dm' && blockedUsers.has(currentTarget)) {
    alert('Сначала разблокируйте пользователя, чтобы отправить ему сообщение.');
    return;
  }
  msgInput.value = '';
  document.getElementById('emoji-picker')?.classList.add('hidden');
  sendTypingState(false);
  const ok = await createMessage({ text });
  if (ok) playSound('send');
}

async function createMessage({ text = '', mediaUrl = '', mediaType = '', fileName = '', pollData = null }) {
  const chatId = getActiveChatId();
  if (!chatId) return false;
  const msg = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    chat_id: chatId,
    sender: me.login,
    text,
    media_url: mediaUrl,
    media_type: mediaType,
    file_name: fileName,
    poll_data: pollData,
    reply_to: replyToMsg ? { ...replyToMsg } : null,
    is_read: currentTarget === me.login,
    edited: false,
    reactions: {},
    created_at: Date.now()
  };
  clearReplyState();
  const { error } = await sb.from('messages').insert([msg]);
  if (error) {
    alert('Ошибка базы при отправке: ' + error.message);
    return false;
  }
  lastMessagesMap[chatId] = msg;
  renderChatsList();
  appendMessage(msg);
  return true;
}

function sendTypingState(isTyping) {
  if (!realtimeChannel || !currentTarget || currentChatType !== 'dm' || currentTarget === me.login || blockedUsers.has(currentTarget)) return;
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
  if (currentChatType === 'dm' && blockedUsers.has(currentTarget)) {
    alert('Сначала разблокируйте пользователя.');
    e.target.value = '';
    return;
  }
  const url = await uploadFile(file);
  if (url) {
    let type = 'file';
    if (file.type.startsWith('image/')) type = 'image';
    else if (file.type.startsWith('video/')) type = 'video';
    const ok = await createMessage({ mediaUrl: url, mediaType: type, fileName: file.name });
    if (ok) playSound('send');
  }
  e.target.value = '';
};

const recordBtn = document.getElementById('record-btn');
const recBanner = document.getElementById('recording-banner');
recordBtn.onclick = async () => {
  if (!currentTarget) return;
  if (currentChatType === 'dm' && blockedUsers.has(currentTarget)) {
    alert('Сначала разблокируйте пользователя.');
    return;
  }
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
  if (blockedUsers.has(msg.sender)) return;
  const activeId = getActiveChatId();
  const senderObj = usersList.find(u => u.login === msg.sender);
  const senderName = senderObj ? senderObj.name : msg.sender;
  const bodyText = msg.poll_data ? ('📊 ' + msg.poll_data.question) : (msg.text || (msg.media_type === 'voice' ? '🎤 Голосовое сообщение' : (msg.file_name || '📎 Медиафайл')));

  if (msg.chat_id.startsWith('grp_')) {
    const grp = groupsList.find(g => g.id === msg.chat_id);
    if (!grp) return;
    lastMessagesMap[msg.chat_id] = msg;
    if (msg.chat_id === activeId) {
      if (!document.getElementById('msg-' + msg.id)) appendMessage(msg);
      if (msg.sender !== me.login) {
        playSound('receive');
        if (!document.hidden) markChatAsRead(msg.chat_id);
      }
    } else if (msg.sender !== me.login && !notifiedMsgIds.has(msg.id)) {
      unreadCounts[msg.chat_id] = (unreadCounts[msg.chat_id] || 0) + 1;
      playSound('receive');
    }
    renderChatsList();
    if (msg.sender !== me.login && (document.hidden || msg.chat_id !== activeId) && !notifiedMsgIds.has(msg.id)) {
      notifiedMsgIds.add(msg.id);
      showSystemNotification(grp.name + ' • ' + senderName, bodyText, grp.id, 'group');
    }
    return;
  }

  if (!msg.chat_id.startsWith('dm:') || !msg.chat_id.split(':').includes(me.login)) return;
  lastMessagesMap[msg.chat_id] = msg;
  if (msg.sender !== me.login) addContactToList(msg.sender);

  if (msg.chat_id === activeId) {
    if (!document.getElementById('msg-' + msg.id)) appendMessage(msg);
    if (msg.sender !== me.login) {
      playSound('receive');
      if (!document.hidden) markChatAsRead(msg.chat_id);
    }
  } else if (msg.sender !== me.login && !notifiedMsgIds.has(msg.id)) {
    unreadCounts[msg.sender] = (unreadCounts[msg.sender] || 0) + 1;
    playSound('receive');
  }
  renderChatsList();
  if (msg.sender !== me.login && (document.hidden || msg.chat_id !== activeId) && !notifiedMsgIds.has(msg.id)) {
    notifiedMsgIds.add(msg.id);
    showSystemNotification('AVibe • ' + senderName, bodyText, msg.sender, 'dm');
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
  row.dataset.sig = JSON.stringify({
    t: msg.text,
    e: msg.edited,
    r: msg.reactions,
    rd: msg.is_read,
    p: msg.poll_data
  });

  const timeStr = new Date(msg.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  if (msg.forwarded_from) {
    const fwdDiv = document.createElement('div');
    fwdDiv.className = 'msg-forwarded';
    fwdDiv.textContent = '↪️ Переслано от ' + msg.forwarded_from;
    bubble.appendChild(fwdDiv);
  }

  if (msg.reply_to && msg.reply_to.text) {
    const repDiv = document.createElement('div');
    repDiv.className = 'msg-reply-quote';
    const repAuth = document.createElement('div');
    repAuth.className = 'msg-reply-author';
    repAuth.textContent = msg.reply_to.authorName || 'Сообщение';
    const repTxt = document.createElement('div');
    repTxt.className = 'msg-reply-text';
    repTxt.textContent = msg.reply_to.text;
    repDiv.appendChild(repAuth);
    repDiv.appendChild(repTxt);
    repDiv.onclick = (e) => {
      e.stopPropagation();
      if (msg.reply_to.id) scrollToMessage(msg.reply_to.id);
    };
    bubble.appendChild(repDiv);
  }

  if (currentChatType === 'group' && !isMine) {
    const grp = groupsList.find(g => g.id === currentTarget);
    if (!grp || !grp.is_channel) {
      const authorUser = usersList.find(u => u.login === msg.sender);
      const authorDiv = document.createElement('div');
      authorDiv.className = 'msg-author';
      authorDiv.textContent = authorUser ? (authorUser.name + (authorUser.uid ? ' #' + authorUser.uid : '')) : msg.sender;
      bubble.appendChild(authorDiv);
    }
  }

  if (msg.poll_data && Array.isArray(msg.poll_data.options)) {
    const pollCard = document.createElement('div');
    pollCard.className = 'poll-card';
    const qEl = document.createElement('div');
    qEl.className = 'poll-question';
    qEl.textContent = '📊 ' + msg.poll_data.question;
    pollCard.appendChild(qEl);

    const totalVotes = msg.poll_data.options.reduce((sum, o) => sum + (o.votes?.length || 0), 0);

    msg.poll_data.options.forEach((opt, idx) => {
      const votes = opt.votes || [];
      const pct = totalVotes > 0 ? Math.round((votes.length / totalVotes) * 100) : 0;
      const isVoted = votes.includes(me.login);

      const optBtn = document.createElement('div');
      optBtn.className = 'poll-option' + (isVoted ? ' voted' : '');
      const bar = document.createElement('div');
      bar.className = 'poll-bar';
      bar.style.width = pct + '%';

      const txtSpan = document.createElement('span');
      txtSpan.className = 'poll-opt-text';
      txtSpan.textContent = (isVoted ? '✓ ' : '') + opt.text;

      const pctSpan = document.createElement('span');
      pctSpan.className = 'poll-opt-pct';
      pctSpan.textContent = pct + '% (' + votes.length + ')';

      optBtn.appendChild(bar);
      optBtn.appendChild(txtSpan);
      optBtn.appendChild(pctSpan);
      optBtn.onclick = (e) => {
        e.stopPropagation();
        voteInPoll(msg.id, idx);
      };
      pollCard.appendChild(optBtn);
    });

    const totalEl = document.createElement('div');
    totalEl.className = 'poll-total';
    totalEl.textContent = 'Всего голосов: ' + totalVotes;
    pollCard.appendChild(totalEl);
    bubble.appendChild(pollCard);
  }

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
    img.onclick = (e) => {
      e.stopPropagation();
      openLightbox(msg.media_url);
    };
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
  } else if (msg.media_type === 'file' && msg.media_url) {
    const fileCard = document.createElement('a');
    fileCard.href = msg.media_url;
    fileCard.target = '_blank';
    fileCard.download = msg.file_name || 'file';
    fileCard.className = 'msg-file-card';
    fileCard.onclick = (e) => e.stopPropagation();
    const fIcon = document.createElement('span');
    fIcon.className = 'msg-file-icon';
    fIcon.textContent = '📄';
    const fName = document.createElement('span');
    fName.className = 'msg-file-name';
    fName.textContent = msg.file_name || 'Скачать файл';
    fileCard.appendChild(fIcon);
    fileCard.appendChild(fName);
    bubble.appendChild(fileCard);
  }

  const reactEntries = Object.entries(msg.reactions || {});
  if (reactEntries.length) {
    const rList = document.createElement('div');
    rList.className = 'reactions-list';
    reactEntries.forEach(([emoji, users]) => {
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
    btn.title = 'Реакция';
    btn.textContent = emoji;
    btn.onclick = (e) => {
      e.stopPropagation();
      toggleReaction(msg.id, emoji);
    };
    tools.appendChild(btn);
  });

  const grpObj = currentChatType === 'group' ? groupsList.find(g => g.id === currentTarget) : null;
  const canWriteHere = !grpObj || !grpObj.is_channel || grpObj.owner === me.login;

  if (canWriteHere) {
    const repBtn = document.createElement('button');
    repBtn.title = 'Ответить';
    repBtn.textContent = '↩️';
    repBtn.onclick = (e) => {
      e.stopPropagation();
      row.classList.remove('show-tools');
      setReplyState(msg);
    };
    tools.appendChild(repBtn);
  }

  const fwdBtn = document.createElement('button');
  fwdBtn.title = 'Переслать';
  fwdBtn.textContent = '↪️';
  fwdBtn.onclick = (e) => {
    e.stopPropagation();
    row.classList.remove('show-tools');
    openForwardModal(msg);
  };
  tools.appendChild(fwdBtn);

  if (canWriteHere) {
    const pinBtn = document.createElement('button');
    pinBtn.title = 'Закрепить';
    pinBtn.textContent = '📌';
    pinBtn.onclick = (e) => {
      e.stopPropagation();
      row.classList.remove('show-tools');
      pinMessage(msg);
    };
    tools.appendChild(pinBtn);
  }

  if (isMine && msg.text) {
    const edBtn = document.createElement('button');
    edBtn.title = 'Редактировать';
    edBtn.textContent = '✏️';
    edBtn.onclick = (e) => {
      e.stopPropagation();
      editMessage(msg.id);
    };
    tools.appendChild(edBtn);
  }

  if (isMine) {
    const delBtn = document.createElement('button');
    delBtn.title = 'Удалить';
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
  const { data } = await sb.from('messages').select('*').eq('id', id).single();
  if (!data) return;
  const reactions = data.reactions || {};
  const list = reactions[emoji] || [];
  if (list.includes(me.login)) {
    reactions[emoji] = list.filter(u => u !== me.login);
    if (!reactions[emoji].length) delete reactions[emoji];
  } else {
    reactions[emoji] = [...list, me.login];
  }
  const { error } = await sb.from('messages').update({ reactions }).eq('id', id);
  if (!error) {
    data.reactions = reactions;
    const el = document.getElementById('msg-' + id);
    if (el) el.replaceWith(buildMessageEl(data));
  }
};

window.deleteMessage = async (id) => {
  if (!confirm('Удалить сообщение?')) return;
  const { error } = await sb.from('messages').delete().eq('id', id);
  if (error) {
    alert('Ошибка удаления: ' + error.message);
    return;
  }
  const el = document.getElementById('msg-' + id);
  if (el) el.remove();
};

window.editMessage = async (id) => {
  const rowEl = document.getElementById('msg-' + id);
  const oldText = rowEl ? (rowEl.querySelector('.msg-text')?.textContent || '') : '';
  const newText = prompt('Редактировать сообщение:', oldText);
  if (newText !== null && newText.trim()) {
    const { data, error } = await sb.from('messages')
      .update({ text: newText.trim(), edited: true })
      .eq('id', id)
      .select()
      .single();
    if (error) {
      alert('Ошибка редактирования: ' + error.message);
      return;
    }
    if (data && rowEl) rowEl.replaceWith(buildMessageEl(data));
  }
};
