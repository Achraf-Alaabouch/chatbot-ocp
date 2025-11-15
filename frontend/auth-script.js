// auth-script.js - NOUVEAU SYSTÈME AVEC API
console.log("Script d'authentification chargé");

// Fonction pour afficher les notifications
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

// Fonction pour basculer la visibilité du mot de passe
function togglePassword(inputId) {
    const input = document.getElementById(inputId);
    if (input) {
        const icon = input.nextElementSibling.querySelector('i');
        
        if (input.type === 'password') {
            input.type = 'text';
            icon.classList.remove('fa-eye');
            icon.classList.add('fa-eye-slash');
        } else {
            input.type = 'password';
            icon.classList.remove('fa-eye-slash');
            icon.classList.add('fa-eye');
        }
    }
}

// Attendre que le DOM soit complètement chargé
document.addEventListener('DOMContentLoaded', function() {
    console.log("DOM complètement chargé");
    
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    
    // 1. CACHER L'INSCRIPTION (puisqu'elle n'est plus utilisée)
    if (registerForm) {
        registerForm.style.display = 'none';
    }
    const registerTab = document.getElementById('register-tab');
    if (registerTab) {
        registerTab.style.display = 'none';
    }
    
    if (!loginForm) {
        console.error("Formulaire de login non trouvé!");
        return;
    }
    
    console.log("Formulaire de login trouvé");

    // 2. GESTION DE LA CONNEXION (NOUVELLE METHODE AVEC API)
    loginForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        console.log("Formulaire de connexion soumis");
        
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        
        if (!email || !password) {
            showNotification('Veuillez remplir tous les champs', 'error');
            return;
        }

        console.log("Tentative de connexion avec:", email);

        // Afficher un indicateur de chargement
        const loginBtn = e.target.querySelector('button[type="submit"]');
        const originalText = loginBtn.textContent;
        loginBtn.textContent = 'Connexion...';
        loginBtn.disabled = true;

        try {
            // Faire une requête POST à votre endpoint /login
            console.log("Envoi de la requête au serveur...");
            const response = await fetch('http://127.0.0.1:8000/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();
            console.log("Réponse du serveur:", data);

            if (!response.ok) {
                throw new Error(data.detail || 'Échec de la connexion');
            }

            // Si connexion réussie :
            localStorage.setItem('ocp-access-token', data.access_token);
            localStorage.setItem('ocp-current-user', JSON.stringify(data.user));
            
            console.log("Connexion réussie, redirection...");
            // Rediriger vers la page principale
            window.location.href = 'index.html';

        } catch (error) {
            console.error('Erreur de connexion:', error);
            showNotification(error.message || 'Email ou mot de passe incorrect', 'error');
        } finally {
            // Réactiver le bouton
            loginBtn.textContent = originalText;
            loginBtn.disabled = false;
        }
    });
    
    console.log("Écouteur d'événement ajouté avec succès");
});