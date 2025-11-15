// admin-script.js
console.log("Script d'administration avancé chargé");

// Variables globales
let knowledgeData = [];
let usersData = [];

// Vérifier les privilèges admin
document.addEventListener('DOMContentLoaded', function() {
    const currentUser = JSON.parse(localStorage.getItem('ocp-current-user'));
    const token = localStorage.getItem('ocp-access-token');
    
    if (!token || !currentUser || currentUser.role !== 'admin') {
        alert('Accès réservé aux administrateurs');
        window.location.href = 'login.html';
        return;
    }
    
    // Afficher les informations de l'utilisateur connecté
    document.getElementById('current-user-name').textContent = currentUser.name;
    document.getElementById('current-user-email').textContent = currentUser.email;
    
    console.log('Accès admin autorisé pour:', currentUser.email);
    loadKnowledge();
    loadUsers();
    loadStats();
    
    // Configurer les écouteurs d'événements pour la recherche
    document.getElementById('knowledge-search').addEventListener('input', filterKnowledge);
    document.getElementById('user-search').addEventListener('input', filterUsers);
    
    // Configurer les formulaires d'édition
    document.getElementById('edit-knowledge-form').addEventListener('submit', updateKnowledge);
    document.getElementById('edit-user-form').addEventListener('submit', updateUser);
});

// Fonctions de navigation
function showTab(tabName) {
    // Cacher tous les onglets
    document.querySelectorAll('.admin-tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Désactiver tous les boutons d'onglets
    document.querySelectorAll('.admin-tab').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Afficher l'onglet sélectionné
    document.getElementById(tabName + '-tab').classList.add('active');
    
    // Activer le bouton sélectionné
    document.querySelector(`.admin-tab[onclick="showTab('${tabName}')"]`).classList.add('active');
    
    // Recharger les données si nécessaire
    if (tabName === 'stats') {
        loadStats();
    }
}

function goBack() {
    window.location.href = 'index.html';
}

function logout() {
    localStorage.removeItem('ocp-access-token');
    localStorage.removeItem('ocp-current-user');
    window.location.href = 'login.html';
}

// Fonctions pour les modals
function openModal(modalId) {
    document.getElementById(modalId).style.display = 'flex';
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

// Gestion de la base de connaissances
document.getElementById('knowledge-form').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const question = document.getElementById('question').value;
    const answer = document.getElementById('answer').value;
    const token = localStorage.getItem('ocp-access-token');
    
    if (!question || !answer) {
        showNotification('Veuillez remplir tous les champs', 'error');
        return;
    }
    
    try {
        const response = await fetch('http://127.0.0.1:8000/admin/knowledge', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
            },
            body: JSON.stringify({ question, answer })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Erreur lors de l\'ajout');
        }
        
        showNotification('Question ajoutée avec succès!');
        document.getElementById('knowledge-form').reset();
        loadKnowledge();
        
    } catch (error) {
        console.error('Erreur:', error);
        showNotification(error.message, 'error');
    }
});

async function loadKnowledge() {
    try {
        const token = localStorage.getItem('ocp-access-token');
        const response = await fetch('http://127.0.0.1:8000/admin/knowledge', {
            headers: {
                'Authorization': 'Bearer ' + token
            }
        });
        
        if (response.ok) {
            knowledgeData = await response.json();
            displayKnowledge(knowledgeData);
        } else {
            document.getElementById('knowledge-list').innerHTML = 
                '<p>Erreur lors du chargement des questions</p>';
        }
    } catch (error) {
        console.error('Erreur:', error);
        document.getElementById('knowledge-list').innerHTML = 
            '<p>Erreur de connexion au serveur</p>';
    }
}

function displayKnowledge(knowledge) {
    const container = document.getElementById('knowledge-list');
    
    if (!knowledge || knowledge.length === 0) {
        container.innerHTML = '<p>Aucune question dans la base de données</p>';
        return;
    }
    
    container.innerHTML = knowledge.map(item => `
        <div class="item-card">
            <div class="item-info">
                <h4>${item.question || 'Sans titre'}</h4>
                <p>${(item.reponse || item.answer || 'Pas de réponse').substring(0, 100)}...</p>
            </div>
            <div class="item-actions">
                <button class="action-btn edit-btn" onclick="openEditKnowledgeModal(${item.id}, '${(item.question || '').replace(/'/g, "\\'")}', '${(item.reponse || item.answer || '').replace(/'/g, "\\'")}')">
                    <i class="fas fa-edit"></i> Modifier
                </button>
                <button class="action-btn delete-btn" onclick="deleteKnowledge(${item.id})">
                    <i class="fas fa-trash"></i> Supprimer
                </button>
            </div>
        </div>
    `).join('');
}

function filterKnowledge() {
    const searchTerm = document.getElementById('knowledge-search').value.toLowerCase();
    if (!searchTerm) {
        displayKnowledge(knowledgeData);
        return;
    }
    
    const filteredKnowledge = knowledgeData.filter(item => {
        const question = item.question || '';
        const answer = item.reponse || item.answer || '';
        return question.toLowerCase().includes(searchTerm) || answer.toLowerCase().includes(searchTerm);
    });
    
    displayKnowledge(filteredKnowledge);
}

function openEditKnowledgeModal(id, question, answer) {
    document.getElementById('edit-knowledge-id').value = id;
    document.getElementById('edit-question').value = question;
    document.getElementById('edit-answer').value = answer;
    openModal('editKnowledgeModal');
}

async function updateKnowledge(e) {
    e.preventDefault();
    
    const id = document.getElementById('edit-knowledge-id').value;
    const question = document.getElementById('edit-question').value;
    const answer = document.getElementById('edit-answer').value;
    const token = localStorage.getItem('ocp-access-token');
    
    try {
        const response = await fetch(`http://127.0.0.1:8000/admin/knowledge/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
            },
            body: JSON.stringify({ question, answer })
        });
        
        if (!response.ok) {
            throw new Error('Erreur lors de la mise à jour');
        }
        
        showNotification('Question modifiée avec succès!');
        closeModal('editKnowledgeModal');
        loadKnowledge();
        
    } catch (error) {
        console.error('Erreur:', error);
        showNotification(error.message, 'error');
    }
}

async function deleteKnowledge(id) {
    if (!confirm('Voulez-vous vraiment supprimer cette question ?')) return;
    
    try {
        const token = localStorage.getItem('ocp-access-token');
        const response = await fetch(`http://127.0.0.1:8000/admin/knowledge/${id}`, {
            method: 'DELETE',
            headers: {
                'Authorization': 'Bearer ' + token
            }
        });
        
        if (!response.ok) {
            throw new Error('Erreur lors de la suppression');
        }
        
        showNotification('Question supprimée avec succès!');
        loadKnowledge();
    } catch (error) {
        console.error('Erreur:', error);
        showNotification(error.message, 'error');
    }
}

// Gestion des utilisateurs
document.getElementById('user-form').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const name = document.getElementById('user-name').value;
    const email = document.getElementById('user-email').value;
    const password = document.getElementById('user-password').value;
    const role = document.getElementById('user-role').value;
    const token = localStorage.getItem('ocp-access-token');
    
    if (!name || !email || !password) {
        showNotification('Veuillez remplir tous les champs', 'error');
        return;
    }
    
    try {
        const response = await fetch('http://127.0.0.1:8000/admin/users', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
            },
            body: JSON.stringify({ name, email, password, role })
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.detail || 'Erreur lors de la création');
        }
        
        showNotification('Utilisateur créé avec succès!');
        document.getElementById('user-form').reset();
        loadUsers();
        
    } catch (error) {
        console.error('Erreur:', error);
        showNotification(error.message, 'error');
    }
});

async function loadUsers() {
    try {
        const token = localStorage.getItem('ocp-access-token');
        const response = await fetch('http://127.0.0.1:8000/admin/users', {
            headers: {
                'Authorization': 'Bearer ' + token
            }
        });
        
        if (response.ok) {
            usersData = await response.json();
            displayUsers(usersData);
        } else {
            document.getElementById('users-list').innerHTML = 
                '<p>Erreur lors du chargement des utilisateurs</p>';
        }
    } catch (error) {
        console.error('Erreur:', error);
        document.getElementById('users-list').innerHTML = 
            '<p>Erreur de connexion au serveur</p>';
    }
}

function displayUsers(users) {
    const container = document.getElementById('users-list');
    
    if (!users || users.length === 0) {
        container.innerHTML = '<p>Aucun utilisateur dans la base de données</p>';
        return;
    }
    
    container.innerHTML = users.map(user => `
        <div class="item-card">
            <div class="item-info">
                <h4>${user.nom || user.name || 'Sans nom'}</h4>
                <p>${user.mail || user.email || 'Sans email'}</p>
            </div>
            <div class="item-actions">
                <span class="item-role ${(user.role === 'admin') ? 'role-admin' : 'role-user'}">
                    ${user.role === 'admin' ? 'Administrateur' : 'Utilisateur'}
                </span>
                <button class="action-btn edit-btn" onclick="openEditUserModal(${user.id}, '${(user.nom || user.name || '').replace(/'/g, "\\'")}', '${(user.mail || user.email || '').replace(/'/g, "\\'")}', '${user.role}')">
                    <i class="fas fa-edit"></i> Modifier
                </button>
                <button class="action-btn delete-btn" onclick="deleteUser(${user.id})">
                    <i class="fas fa-trash"></i> Supprimer
                </button>
            </div>
        </div>
    `).join('');
}

function filterUsers() {
    const searchTerm = document.getElementById('user-search').value.toLowerCase();
    if (!searchTerm) {
        displayUsers(usersData);
        return;
    }
    
    const filteredUsers = usersData.filter(user => {
        const name = user.nom || user.name || '';
        const email = user.mail || user.email || '';
        return name.toLowerCase().includes(searchTerm) || email.toLowerCase().includes(searchTerm);
    });
    
    displayUsers(filteredUsers);
}

function openEditUserModal(id, name, email, role) {
    document.getElementById('edit-user-id').value = id;
    document.getElementById('edit-user-name').value = name;
    document.getElementById('edit-user-email').value = email;
    document.getElementById('edit-user-role').value = role;
    document.getElementById('edit-user-password').value = '';
    openModal('editUserModal');
}

async function updateUser(e) {
    e.preventDefault();
    
    const id = document.getElementById('edit-user-id').value;
    const name = document.getElementById('edit-user-name').value;
    const email = document.getElementById('edit-user-email').value;
    const role = document.getElementById('edit-user-role').value;
    const password = document.getElementById('edit-user-password').value;
    const token = localStorage.getItem('ocp-access-token');
    
    try {
        const updateData = { name, email, role };
        if (password) {
            updateData.password = password;
        }
        
        const response = await fetch(`http://127.0.0.1:8000/admin/users/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
            },
            body: JSON.stringify(updateData)
        });
        
        if (!response.ok) {
            throw new Error('Erreur lors de la mise à jour');
        }
        
        showNotification('Utilisateur modifié avec succès!');
        closeModal('editUserModal');
        loadUsers();
        
    } catch (error) {
        console.error('Erreur:', error);
        showNotification(error.message, 'error');
    }
}

async function deleteUser(id) {
    if (!confirm('Voulez-vous vraiment supprimer cet utilisateur ?')) return;
    
    try {
        const token = localStorage.getItem('ocp-access-token');
        const response = await fetch(`http://127.0.0.1:8000/admin/users/${id}`, {
            method: 'DELETE',
            headers: {
                'Authorization': 'Bearer ' + token
            }
        });
        
        if (!response.ok) {
            throw new Error('Erreur lors de la suppression');
        }
        
        showNotification('Utilisateur supprimé avec succès!');
        loadUsers();
    } catch (error) {
        console.error('Erreur:', error);
        showNotification(error.message, 'error');
    }
}

// Gestion des statistiques
async function loadStats() {
    try {
        // Simuler des données de statistiques (à remplacer par des appels API réels)
        document.getElementById('total-users').textContent = usersData.length;
        document.getElementById('total-questions').textContent = knowledgeData.length;
        document.getElementById('total-chats').textContent = Math.floor(Math.random() * 50) + 10;
        document.getElementById('resolved-rate').textContent = `${Math.floor(Math.random() * 30) + 70}%`;
    } catch (error) {
        console.error('Erreur lors du chargement des statistiques:', error);
    }
}

// Fonction pour les notifications
function showNotification(message, type = 'success') {
    const notification = document.getElementById('notification');
    if (notification) {
        notification.textContent = message;
        notification.className = `notification ${type}`;
        notification.classList.add('show');
        
        setTimeout(() => {
            notification.classList.remove('show');
        }, 3000);
    }
}
// Fonctions de navigation vers les pages dédiées
function goToKnowledge() {
    window.location.href = 'knowledge.html';
}

function goToUsers() {
    window.location.href = 'users.html';
}

// Chargement des statistiques pour le tableau de bord
async function loadStats() {
    try {
        const token = localStorage.getItem('ocp-access-token');
        
        // Charger les utilisateurs
        const usersResponse = await fetch('http://127.0.0.1:8000/admin/users', {
            headers: { 'Authorization': 'Bearer ' + token }
        });
        
        if (usersResponse.ok) {
            const users = await usersResponse.json();
            document.getElementById('total-users').textContent = users.length;
            document.getElementById('admin-users').textContent = users.filter(u => u.role === 'admin').length;
        }
        
        // Charger les questions
        const knowledgeResponse = await fetch('http://127.0.0.1:8000/admin/knowledge', {
            headers: { 'Authorization': 'Bearer ' + token }
        });
        
        if (knowledgeResponse.ok) {
            const knowledge = await knowledgeResponse.json();
            document.getElementById('total-questions').textContent = knowledge.length;
            document.getElementById('active-questions').textContent = knowledge.length; // Suppose que toutes sont actives
        }
        
    } catch (error) {
        console.error('Erreur lors du chargement des statistiques:', error);
    }
}