import mysql.connector

def get_connection():
    return mysql.connector.connect(
        host="localhost",
        user="root",
        password="123456789",  # remplace ici
        database="chatbot_ocp"
    )
