// users-script.js
console.log("Script de gestion des utilisateurs chargé");

// Variables globales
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
    
    console.log('Accès users autorisé pour:', currentUser.email);
    loadUsers();
    
    // Configurer les écouteurs d'événements pour la recherche
    document.getElementById('user-search').addEventListener('input', filterUsers);
    
    // Configurer les formulaires d'édition
    document.getElementById('edit-user-form').addEventListener('submit', updateUser);
    document.getElementById('user-form').addEventListener('submit', addUser);
});

function goBack() {
    window.location.href = 'admin.html';
}

function goToAdmin() {
    window.location.href = 'admin.html';
}

// Fonctions pour les modals
function openModal(modalId) {
    document.getElementById(modalId).style.display = 'flex';
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

// Gestion des utilisateurs
async function addUser(e) {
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
}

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