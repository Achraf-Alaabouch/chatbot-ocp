from sentence_transformers import SentenceTransformer
import mysql.connector
import json

# 1. Charger le modèle NLP
model = SentenceTransformer("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")

# 2. Connexion à la base
conn = mysql.connector.connect(host="localhost", user="root", password="", database="chatbot_ocp")
cursor = conn.cursor(dictionary=True)

# 3. Récupérer toutes les questions
cursor.execute("SELECT id, question FROM questions_reponses")
for row in cursor.fetchall():
    # Calculer l'embedding
    emb = model.encode(row["question"]).tolist()  # transformer en liste
    # Stocker dans la base
    cursor.execute("UPDATE questions_reponses SET embedding=%s WHERE id=%s", (json.dumps(emb), row["id"]))

conn.commit()
cursor.close()
conn.close()
print("Embeddings mis à jour !")
