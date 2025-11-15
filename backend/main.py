from fastapi import FastAPI, Request, HTTPException, status, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer
from groq import Groq
from langdetect import detect
import mysql.connector
from sentence_transformers import SentenceTransformer, util
import json
import torch
from jose import JWTError, jwt
from passlib.context import CryptContext
from datetime import datetime, timedelta
from pydantic import BaseModel
from typing import Optional
import os
from dotenv import load_dotenv
db_config = {
    "host": "localhost",
    "user": "root",
    "password": "",
    "database": "chatbot_ocp"
}


# --- CONFIGURATION AUTHENTIFICATION JWT ---
SECRET_KEY = "cle secret"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 300

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Déclaration OAuth2
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")  # <-- CETTE LIGNE DOIT ÊTRE ICI

# Modèles Pydantic
class LoginRequest(BaseModel):
    email: str
    password: str

class TokenData(BaseModel):
    email: Optional[str] = None
    role: Optional[str] = None

# --- FONCTIONS AUTHENTIFICATION ---
def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

def get_user_by_email(email: str):
    try:
        conn = mysql.connector.connect(
            host="localhost",
            user="root",
            password="",
            database="chatbot_ocp"
        )
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SELECT * FROM utilisateurs WHERE email = %s", (email,))
        user = cursor.fetchone()
        return user
    finally:
        try:
            cursor.close()
            conn.close()
        except:
            pass

def authenticate_user(email: str, password: str):
    user = get_user_by_email(email)
    if user and password == user["mot_de_passe"]:
        return user
    return False

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

# --- FONCTION POUR UTILISATEUR ACTUEL ---
# MAINTENANT, oauth2_scheme est défini avant cette fonction, donc elle peut l'utiliser
async def get_current_user(token: str = Depends(oauth2_scheme)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Impossible de valider les identifiants",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = payload.get("sub")
        role: str = payload.get("role")
        if email is None:
            raise credentials_exception
        token_data = TokenData(email=email, role=role)
    except JWTError:
        raise credentials_exception
    user = get_user_by_email(token_data.email)
    if user is None:
        raise credentials_exception
    return user

async def get_current_active_user(current_user: dict = Depends(get_current_user)):
    return current_user

# --- FASTAPI APP ---
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def root():
    return {"message": "Hello depuis FastAPI + Groq"}

# Endpoint test Groq
@app.get("/test")
def test():
    load_dotenv()
    client = Groq(api_key=os.getenv("GROQ_API_KEY"))
    resp = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[{"role": "user", "content": "Salut, ça marche ?"}]
    )
    return {"reponse": resp.choices[0].message.content}

# --- ENDPOINT LOGIN ---
@app.post("/login")
async def login(login_request: LoginRequest):
    user = authenticate_user(login_request.email, login_request.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email ou mot de passe incorrect",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token = create_access_token(
        data={"sub": user["email"], "role": user["role"]}
    )
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "name": user["nom"],
            "email": user["email"],
            "role": user["role"]
        }
    }

# --- NLP + Chat (inchangé) ---
nlp_model = SentenceTransformer("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")

def trouver_solution_nlp(message):
    try:
        conn = mysql.connector.connect(
            host="localhost",
            user="root",
            password="",
            database="chatbot_ocp"
        )
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SELECT * FROM questions_reponses")
        data = cursor.fetchall()
        if not data:
            return None

        user_embedding = nlp_model.encode(message, convert_to_tensor=True)
        user_embedding = torch.nn.functional.normalize(user_embedding, p=2, dim=0)

        best_match = None
        best_score = 0
        for row in data:
            if row["embedding"]:
                q_emb_list = json.loads(row["embedding"])
                q_embedding = torch.tensor(q_emb_list)
                q_embedding = torch.nn.functional.normalize(q_embedding, p=2, dim=0)
                score = util.cos_sim(user_embedding, q_embedding).item()
                if score > best_score:
                    best_score = score
                    best_match = row

        if best_score > 0.70:
            return {"reply": f"Solution trouvée : {best_match['reponse']}"}
        else:
            return None
    except Exception as e:
        print("Erreur NLP :", e)
        return None
    finally:
        try:
            cursor.close()
            conn.close()
        except:
            pass

# --- ENDPOINT CHAT ---
@app.post("/chat")
async def chat(request: Request, current_user: dict = Depends(get_current_active_user)):
    data = await request.json()
    message = data.get("message", "").strip().lower()

    # Détection langue
    lang_map = {"ar": "arabe", "fr": "français", "en": "anglais", "es": "espagnol", "nl": "néerlandais"}
    try:
        language_code = detect(message)
    except:
        language_code = "fr"
    language_name = lang_map.get(language_code, "français")

    greetings = {
        "fr": ["salut", "bonjour", "coucou", "hey", "bonsoir", "salutations","hello"],
        "en": ["hello", "hi", "hey", "good morning", "good afternoon", "greetings"],
        "es": ["hola", "buenos días", "buenas tardes"],
        "nl": ["hallo", "hoi", "hey"],
        "ar": ["مرحبا", "أهلا", "السلام عليكم"]
    }

    current_lang_greetings = greetings.get(language_code, greetings["fr"])
    if any(greet in message for greet in current_lang_greetings):
        greeting_responses = {
            "fr": "Salut ! Comment puis-je vous aider avec vos problèmes informatiques ?",
            "en": "Hello! How can I assist you with your computer issues?",
            "es": "¡Hola! ¿Cómo puedo ayudarle con sus problemas informáticos?",
            "nl": "Hallo! Hoe kan ik u helpen met uw computerproblemen?",
            "ar": "مرحباً! كيف يمكنني مساعدتك في مشاكلك الحاسوبية؟"
        }
        return {"reply": greeting_responses.get(language_code, greeting_responses["fr"])}

    try:
        conn = mysql.connector.connect(
            host="localhost",
            user="root",
            password="",
            database="chatbot_ocp"
        )
        cursor = conn.cursor(dictionary=True)

        nlp_result = trouver_solution_nlp(message)
        if nlp_result:
            return nlp_result

        # --- Groq AI ---
        try:
            client = Groq(api_key=os.getenv("GROQ_API_KEY"))
            resp = client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "Tu es un assistant spécialisé en informatique. "
                            "Réponds uniquement aux questions qui concernent l'informatique, la programmation, les réseaux, "
                            "la cybersécurité, le matériel, les systèmes d'exploitation ou les technologies. "
                            "Si la question n’est pas en rapport avec l’informatique, réponds simplement : "
                            "'Désolé, je suis un assistant qui répond uniquement aux questions liées aux problèmes informatiques.'"
                        )
                    },
                    {
                        "role": "user",
                        "content": f"Réponds uniquement et intégralement en {language_name}. Question : {message}"
                    }
                ]
            )
            ia_reply = resp.choices[0].message.content
            return {"reply": ia_reply}
        except Exception as ia_error:
            print("Erreur IA :", ia_error)
            cursor.execute("""
                SELECT e.name, e.email, e.phone, s.name AS service_name
                FROM employees e
                JOIN services s ON e.service_id = s.id
                LIMIT 1
            """)
            employee = cursor.fetchone()
            if employee:
                return {
                    "reply": "Je n'ai pas trouvé de solution. Veuillez contacter cet employé :",
                    "employee_info": employee
                }
            else:
                return {"reply": "Aucun employé disponible pour vous aider."}
    except Exception as e:
        print("Erreur dans /chat :", e)
        return {"reply": f"Erreur interne : {str(e)}"}
    finally:
        try:
            cursor.close()
            conn.close()
        except Exception as e:
            print("Erreur lors de la fermeture de la connexion :", e)
# --- ENDPOINTS ADMIN ---

# Get all knowledge items
@app.get("/admin/knowledge")
async def get_knowledge(current_user: dict = Depends(get_current_active_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SELECT * FROM questions_reponses")
        knowledge = cursor.fetchall()
        return knowledge
    finally:
        cursor.close()
        conn.close()

# Add new knowledge item
@app.post("/admin/knowledge")
async def add_knowledge(request: Request, current_user: dict = Depends(get_current_active_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    data = await request.json()
    question = data.get("question")
    answer = data.get("answer")
    
    if not question or not answer:
        raise HTTPException(status_code=400, detail="Question et réponse requises")
    
    try:
        # 1. Insérer dans la base
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO questions_reponses (question, reponse) VALUES (%s, %s)",
            (question, answer)
        )
        conn.commit()
        
        # 2. Calculer et mettre à jour l'embedding
        emb = nlp_model.encode(question).tolist()
        cursor.execute(
            "UPDATE questions_reponses SET embedding = %s WHERE id = %s",
            (json.dumps(emb), cursor.lastrowid)
        )
        conn.commit()
        
        return {"message": "Question ajoutée avec succès"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")
    finally:
        cursor.close()
        conn.close()

# Get all users
@app.get("/admin/users")
async def get_users(current_user: dict = Depends(get_current_active_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SELECT id, nom, email, role FROM utilisateurs")
        users = cursor.fetchall()
        return users
    finally:
        cursor.close()
        conn.close()

# Add new user
@app.post("/admin/users")
async def add_user(request: Request, current_user: dict = Depends(get_current_active_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    data = await request.json()
    name = data.get("name")
    email = data.get("email")
    password = data.get("password")
    role = data.get("role", "user")
    
    if not name or not email or not password:
        raise HTTPException(status_code=400, detail="Tous les champs sont requis")
    
    # Hasher le mot de passe
    hashed_password = pwd_context.hash(password)
    
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor()
        
        # Vérifier si l'email existe déjà
        cursor.execute("SELECT id FROM utilisateurs WHERE email = %s", (email,))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Cet email est déjà utilisé")
        
        # Créer l'utilisateur
        cursor.execute(
            "INSERT INTO utilisateurs (nom, email, mot_de_passe, role) VALUES (%s, %s, %s, %s)",
            (name, email, password, role)
        )
        conn.commit()
        
        return {"message": "Utilisateur créé avec succès"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")
    finally:
        cursor.close()
        conn.close()
# --- MODÈLE PYDANTIC POUR HISTORIQUE ---
class ChatHistory(BaseModel):
    chat_id: str
    title: str
    messages: list
    timestamp: str

# --- ENDPOINTS POUR L'HISTORIQUE ---

# Récupérer l'historique des chats d'un utilisateur
@app.get("/user/chats")
async def get_user_chats(current_user: dict = Depends(get_current_active_user)):
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT chat_id, title, messages, timestamp FROM historique_chats WHERE user_id = %s ORDER BY timestamp DESC",
            (current_user["id"],)
        )
        chats = cursor.fetchall()
        
        # Convertir les messages JSON en objets Python
        for chat in chats:
            if isinstance(chat["messages"], str):
                chat["messages"] = json.loads(chat["messages"])
                
        return chats
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")
    finally:
        cursor.close()
        conn.close()

# Sauvegarder un chat
@app.post("/user/chats")
async def save_chat(chat_data: ChatHistory, current_user: dict = Depends(get_current_active_user)):
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor()
        
        # Vérifier si le chat existe déjà
        cursor.execute(
            "SELECT id FROM historique_chats WHERE user_id = %s AND chat_id = %s",
            (current_user["id"], chat_data.chat_id)
        )
        existing_chat = cursor.fetchone()
        
        if existing_chat:
            # Mettre à jour le chat existant
            cursor.execute(
                "UPDATE historique_chats SET title = %s, messages = %s, timestamp = %s WHERE id = %s",
                (chat_data.title, json.dumps(chat_data.messages), chat_data.timestamp, existing_chat[0])
            )
        else:
            # Créer un nouveau chat
            cursor.execute(
                "INSERT INTO historique_chats (user_id, chat_id, title, messages, timestamp) VALUES (%s, %s, %s, %s, %s)",
                (current_user["id"], chat_data.chat_id, chat_data.title, json.dumps(chat_data.messages), chat_data.timestamp)
            )
        
        conn.commit()
        return {"message": "Chat sauvegardé avec succès"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")
    finally:
        cursor.close()
        conn.close()

# Supprimer un chat
@app.delete("/user/chats/{chat_id}")
async def delete_chat(chat_id: str, current_user: dict = Depends(get_current_active_user)):
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor()
        
        cursor.execute(
            "DELETE FROM historique_chats WHERE user_id = %s AND chat_id = %s",
            (current_user["id"], chat_id)
        )
        
        conn.commit()
        return {"message": "Chat supprimé avec succès"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")
    finally:
        cursor.close()
        conn.close()
# Endpoint pour mettre à jour une question
@app.put("/admin/knowledge/{knowledge_id}")
async def update_knowledge(knowledge_id: int, request: Request, current_user: dict = Depends(get_current_active_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    data = await request.json()
    question = data.get("question")
    answer = data.get("answer")
    
    if not question or not answer:
        raise HTTPException(status_code=400, detail="Question et réponse requises")
    
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor()
        
        # Mettre à jour la question
        cursor.execute(
            "UPDATE questions_reponses SET question = %s, reponse = %s WHERE id = %s",
            (question, answer, knowledge_id)
        )
        
        # Recalculer l'embedding
        emb = nlp_model.encode(question).tolist()
        cursor.execute(
            "UPDATE questions_reponses SET embedding = %s WHERE id = %s",
            (json.dumps(emb), knowledge_id)
        )
        
        conn.commit()
        
        return {"message": "Question mise à jour avec succès"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")
    finally:
        cursor.close()
        conn.close()

# Endpoint pour supprimer une question
@app.delete("/admin/knowledge/{knowledge_id}")
async def delete_knowledge(knowledge_id: int, current_user: dict = Depends(get_current_active_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor()
        
        cursor.execute(
            "DELETE FROM questions_reponses WHERE id = %s",
            (knowledge_id,)
        )
        
        conn.commit()
        
        return {"message": "Question supprimée avec succès"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")
    finally:
        cursor.close()
        conn.close()

# Endpoint pour mettre à jour un utilisateur
@app.put("/admin/users/{user_id}")
async def update_user(user_id: int, request: Request, current_user: dict = Depends(get_current_active_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    data = await request.json()
    name = data.get("name")
    email = data.get("email")
    password = data.get("password")
    role = data.get("role")
    
    if not name or not email or not role:
        raise HTTPException(status_code=400, detail="Tous les champs sont requis")
    
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor()
        
        # Vérifier si l'email existe déjà pour un autre utilisateur
        cursor.execute("SELECT id FROM utilisateurs WHERE email = %s AND id != %s", (email, user_id))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Cet email est déjà utilisé")
        
        # Mettre à jour l'utilisateur
        if password:
            cursor.execute(
                "UPDATE utilisateurs SET nom = %s, email = %s, mot_de_passe = %s, role = %s WHERE id = %s",
                (name, email, password, role, user_id)
            )
        else:
            cursor.execute(
                "UPDATE utilisateurs SET nom = %s, email = %s, role = %s WHERE id = %s",
                (name, email, role, user_id)
            )
        
        conn.commit()
        
        return {"message": "Utilisateur mis à jour avec succès"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")
    finally:
        cursor.close()
        conn.close()

# Endpoint pour supprimer un utilisateur
@app.delete("/admin/users/{user_id}")
async def delete_user(user_id: int, current_user: dict = Depends(get_current_active_user)):
    if current_user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Accès refusé")
    
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor()
        
        cursor.execute(
            "DELETE FROM utilisateurs WHERE id = %s",
            (user_id,)
        )
        
        conn.commit()
        
        return {"message": "Utilisateur supprimé avec succès"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur: {str(e)}")
    finally:
        cursor.close()
        conn.close()