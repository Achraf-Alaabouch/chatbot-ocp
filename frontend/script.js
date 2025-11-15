// Éléments DOM
const sidebar = document.getElementById('sidebar');
const historyList = document.getElementById('history-list');
const textarea = document.getElementById('user-input');
const chatArea = document.getElementById('chat-area');
const notification = document.getElementById('notification');

// Variables d'état
let currentChatId = null;
let chats = {};
let isInitialized = false;

// Initialisation
document.addEventListener('DOMContentLoaded', async () => {
  textarea.focus();
  
  // Charger les chats depuis le serveur
  await loadChatsFromServer();
  
  // Si aucun chat n'existe OU si des chats existent mais aucun n'est chargé
  if (Object.keys(chats).length === 0) {
    await newChat();
  } else {
    // Charger le dernier chat utilisé
    const lastChatId = Object.keys(chats).sort((a, b) => {
      return new Date(chats[b].timestamp) - new Date(chats[a].timestamp);
    })[0];
    
    if (lastChatId) {
      loadChat(lastChatId);
    } else {
      await newChat();
    }
  }
  
  isInitialized = true;
  adjustInputBarPosition();
});

// Ajuster la position de la barre d'entrée
function adjustInputBarPosition() {
  const inputBar = document.querySelector('.input-bar');
  if (sidebar.classList.contains('closed')) {
    inputBar.style.left = '0';
    inputBar.style.width = '100%';
  } else {
    if (window.innerWidth > 768) {
      inputBar.style.left = '320px';
      inputBar.style.width = 'calc(100% - 320px)';
    } else {
      inputBar.style.left = '0';
      inputBar.style.width = '100%';
    }
  }
}

// Basculer la sidebar
function toggleSidebar() {
  sidebar.classList.toggle('closed');
  adjustInputBarPosition();
}

// -------------------- Gestion serveur --------------------

// Charger les chats depuis le serveur
async function loadChatsFromServer() {
  try {
    const token = localStorage.getItem('ocp-access-token');
    if (!token) {
      console.error('Aucun token trouvé');
      return;
    }
    
    const response = await fetch('http://127.0.0.1:8000/user/chats', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    
    if (response.ok) {
      const serverChats = await response.json();
      chats = {};
      
      if (serverChats && serverChats.length > 0) {
        serverChats.forEach(chat => {
          chats[chat.chat_id] = {
            id: chat.chat_id,
            title: chat.title,
            timestamp: chat.timestamp,
            messages: Array.isArray(chat.messages) ? chat.messages : []
          };
        });
        console.log('Chats chargés depuis le serveur:', Object.keys(chats).length);
      }
    } else {
      console.error('Erreur lors du chargement des chats');
      chats = {};
    }
  } catch (error) {
    console.error('Erreur:', error);
    chats = {};
  }
}

// Sauvegarder un chat sur le serveur
async function saveChatToServer(chatId) {
  if (!chats[chatId]) return;
  
  try {
    const token = localStorage.getItem('ocp-access-token');
    const response = await fetch('http://127.0.0.1:8000/user/chats', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify({
        chat_id: chatId,
        title: chats[chatId].title,
        messages: chats[chatId].messages,
        timestamp: chats[chatId].timestamp
      })
    });
    
    if (!response.ok) throw new Error('Erreur lors de la sauvegarde');
    
    // Mettre à jour le stockage local seulement après une sauvegarde réussie
    localStorage.setItem('ocp-current-chat-id', chatId);
    
  } catch (error) {
    console.error(error);
    showNotification('Erreur de synchronisation avec le serveur', 'error');
  }
}

// Supprimer un chat du serveur
async function deleteChatFromServer(chatId) {
  try {
    const token = localStorage.getItem('ocp-access-token');
    const response = await fetch(`http://127.0.0.1:8000/user/chats/${chatId}`, {
      method: 'DELETE',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    
    if (!response.ok) throw new Error('Erreur lors de la suppression');
  } catch (error) {
    console.error(error);
    showNotification('Erreur de synchronisation avec le serveur', 'error');
  }
}

// -------------------- Gestion chats --------------------

// Créer un nouveau chat
async function newChat() {
  const chatId = 'chat-' + Date.now();
  currentChatId = chatId;
  
  chats[chatId] = {
    id: chatId,
    title: 'Nouvelle discussion',
    timestamp: new Date().toISOString(),
    messages: []
  };
  
  await saveChatToServer(chatId);
  renderChat();
  loadChatHistory();
  
  showNotification('Nouvelle conversation créée');
  textarea.focus();
  
  if (window.innerWidth <= 768) {
    sidebar.classList.add('closed');
    adjustInputBarPosition();
  }
  
  return chatId;
}

// Ajouter un message
async function addMessage(sender, text) {
  if (!currentChatId || !chats[currentChatId]) {
    await newChat();
  }
  
  const message = { sender, text, time: new Date().toISOString() };
  chats[currentChatId].messages.push(message);
  chats[currentChatId].timestamp = new Date().toISOString();
  
  await saveChatToServer(currentChatId);
  addMessageToChat(sender, text, message.time);
  scrollToBottom();
}

// Supprimer un chat
async function deleteChat(chatId) {
  if (Object.keys(chats).length <= 1) {
    showNotification('Impossible de supprimer la seule conversation', 'error');
    return;
  }
  
  if (confirm('Voulez-vous vraiment supprimer cette conversation ?')) {
    await deleteChatFromServer(chatId);
    delete chats[chatId];
    
    if (currentChatId === chatId) {
      const remainingChats = Object.keys(chats);
      if (remainingChats.length > 0) {
        loadChat(remainingChats[0]);
      } else {
        await newChat();
      }
    } else {
      loadChatHistory();
    }
    
    showNotification('Conversation supprimée');
  }
}

// Effacer tout l'historique
async function clearHistory() {
  if (confirm('Voulez-vous vraiment effacer tout l\'historique ?')) {
    for (const chatId of Object.keys(chats)) {
      await deleteChatFromServer(chatId);
    }
    chats = {};
    await newChat();
    showNotification('Historique effacé');
  }
}

// Charger un chat spécifique
function loadChat(chatId) {
  if (!chats[chatId]) {
    newChat();
    return;
  }
  
  currentChatId = chatId;
  chats[chatId].timestamp = new Date().toISOString();
  renderChat();
  loadChatHistory();
  textarea.focus();
  
  // Sauvegarder l'ID du chat actuel
  localStorage.setItem('ocp-current-chat-id', chatId);
  
  if (window.innerWidth <= 768) {
    sidebar.classList.add('closed');
    adjustInputBarPosition();
  }
}

// Charger l'historique dans la sidebar
function loadChatHistory() {
  historyList.innerHTML = '';
  
  const sortedChats = Object.values(chats).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  
  sortedChats.forEach(chat => {
    const chatItem = document.createElement('div');
    chatItem.className = 'history-item';
    if (chat.id === currentChatId) chatItem.classList.add('active');
    
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-chat';
    deleteBtn.innerHTML = '<i class="fas fa-times"></i>';
    deleteBtn.onclick = (e) => { e.stopPropagation(); deleteChat(chat.id); };
    
    chatItem.innerHTML = `<div class="chat-title">${chat.title}</div>
                          <small class="chat-time">${formatTime(chat.timestamp)}</small>`;
    chatItem.appendChild(deleteBtn);
    chatItem.addEventListener('click', () => loadChat(chat.id));
    
    historyList.appendChild(chatItem);
  });
}

// Afficher le chat actuel
function renderChat() {
  if (!currentChatId || !chats[currentChatId]) {
    chatArea.innerHTML = getWelcomeHTML();
    return;
  }
  
  const chat = chats[currentChatId];
  chatArea.innerHTML = '';
  
  if (chat.messages.length === 0) {
    chatArea.innerHTML = getWelcomeHTML(chat.title);
    return;
  }
  
  chat.messages.forEach(msg => addMessageToChat(msg.sender, msg.text, msg.time, false));
  scrollToBottom();
}

// Générer HTML message de bienvenue
function getWelcomeHTML(title = 'Assistant Technique OCP') {
  return `
  <div class="welcome-message">
    <div class="welcome-content">
      <div class="logo-container">
        <img src="logo_ocp.png" alt="OCP Logo" class="welcome-logo">
      </div>
      <h2>${title}</h2>
      <p>Comment puis-je vous aider aujourd'hui ?</p>
      <div class="welcome-features">
        <div class="feature"><i class="fas fa-lightbulb"></i><span>Résolution de problèmes techniques</span></div>
        <div class="feature"><i class="fas fa-book"></i><span>Documentation et guides</span></div>
        <div class="feature"><i class="fas fa-question-circle"></i><span>Support 24/7</span></div>
      </div>
    </div>
  </div>`;
}

// Ajouter un message à l'interface
function addMessageToChat(sender, text, time, animate = true) {
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${sender}-msg`;
  if (animate) messageDiv.style.animation = 'fadeInUp 0.4s ease';
  messageDiv.innerHTML = `${text}<span class="message-time">${formatTime(time)}</span>`;
  chatArea.appendChild(messageDiv);
}

// Envoyer un message
async function sendMessage() {
  const message = textarea.value.trim();
  const lang = document.getElementById('lang-select').value;
  if (!message) return;
  
  if (!currentChatId || !chats[currentChatId]) {
    await newChat();
  }
  
  addMessage('user', message);
  textarea.value = '';
  textarea.style.height = 'auto';
  showLoading();
  
  try {
    const token = localStorage.getItem('ocp-access-token');
    const response = await fetch('http://127.0.0.1:8000/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify({ message, language: lang })
    });
    
    if (!response.ok) throw new Error('Erreur serveur');
    
    const data = await response.json();
    addMessage('bot', data.reply);
    
    // Mettre à jour le titre seulement si c'est le premier échange
    if (chats[currentChatId].messages.length === 2) {
      updateChatTitle(message);
    }
  } catch (error) {
    handleError(error);
  } finally {
    removeLoading();
    textarea.focus();
  }
}

// Mettre à jour le titre du chat
async function updateChatTitle(message) {
  if (!currentChatId || !chats[currentChatId]) return;
  
  chats[currentChatId].title = message.substring(0, 30) + (message.length > 30 ? '...' : '');
  await saveChatToServer(currentChatId);
  loadChatHistory();
}

// -------------------- Utils --------------------

// Afficher loader
function showLoading() {
  const loader = document.createElement('div');
  loader.className = 'typing-indicator';
  loader.id = 'loading-indicator';
  loader.innerHTML = '<span></span><span></span><span></span>';
  chatArea.appendChild(loader);
  scrollToBottom();
}

// Supprimer loader
function removeLoading() {
  const loader = document.getElementById('loading-indicator');
  if (loader) loader.remove();
}

// Gérer erreurs
function handleError(error) {
  console.error(error);
  addMessage('bot', 'Désolé, une erreur est survenue. Veuillez réessayer.');
  showNotification('Erreur de connexion', 'error');
}

// Notifications
function showNotification(message, type = 'success') {
  notification.textContent = message;
  notification.className = `notification ${type}`;
  notification.classList.add('show');
  setTimeout(() => notification.classList.remove('show'), 3000);
}

// Scroll en bas
function scrollToBottom() {
  chatArea.scrollTop = chatArea.scrollHeight;
}

// Formater l'heure
function formatTime(timestamp) {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Gestion textarea
textarea.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

textarea.addEventListener('input', function() {
  this.style.height = 'auto';
  this.style.height = this.scrollHeight + 'px';
});

// Resize window
window.addEventListener('resize', adjustInputBarPosition);

// Vérifier le backend
async function checkBackendStatus() {
  try {
    const res = await fetch('http://127.0.0.1:8000/', { method: 'GET' });
    setStatus(res.ok);
  } catch {
    setStatus(false);
  }
}

function setStatus(isOnline) {
  const status = document.querySelector('.connection-status');
  if (!status) return;
  
  const icon = status.querySelector('i');
  const text = status.querySelector('span');
  
  if (isOnline) {
    icon.style.color = '#4CAF50';
    text.textContent = 'En ligne';
  } else {
    icon.style.color = '#f44336';
    text.textContent = 'Hors ligne';
  }
}

// Vérifier périodiquement l'état du backend
checkBackendStatus();
setInterval(checkBackendStatus, 30000);

// Sauvegarder l'état avant de quitter
window.addEventListener('beforeunload', () => {
  if (currentChatId) {
    localStorage.setItem('ocp-current-chat-id', currentChatId);
  }
});