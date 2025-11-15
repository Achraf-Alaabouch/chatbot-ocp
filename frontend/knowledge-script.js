// knowledge-script.js
console.log("Script de gestion des connaissances chargé");

// Variables globales
let knowledgeData = [];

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
    
    console.log('Accès knowledge autorisé pour:', currentUser.email);
    loadKnowledge();
    
    // Configurer les écouteurs d'événements pour la recherche
    document.getElementById('knowledge-search').addEventListener('input', filterKnowledge);
    
    // Configurer les formulaires d'édition
    document.getElementById('edit-knowledge-form').addEventListener('submit', updateKnowledge);
    document.getElementById('knowledge-form').addEventListener('submit', addKnowledge);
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

// Gestion de la base de connaissances
async function addKnowledge(e) {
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
}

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