import requests

# Points to your running web_api.py (FastAPI + uvicorn server)
API_BASE_URL = "http://192.168.1.24:8002"
CHAT_ENDPOINT = f"{API_BASE_URL}/api/chat"
HEALTH_ENDPOINT = f"{API_BASE_URL}/api/health"


def check_server():
    """Confirm web_api.py is actually running before starting the chat loop."""
    try:
        res = requests.get(HEALTH_ENDPOINT, timeout=5)
        res.raise_for_status()
        print(f"✅ Connected to HR Policy API — {res.json()}")
        return True
    except requests.exceptions.RequestException as e:
        print(f"❌ Could not reach the API at {API_BASE_URL}")
        print(f"   Make sure web_api.py is running. Error: {e}")
        return False


def ask_question(question: str):
    try:
        res = requests.post(
            CHAT_ENDPOINT,
            json={"question": question},
            timeout=60,  # local LLM calls can be slow, give it room
        )
        res.raise_for_status()
        return res.json()
    except requests.exceptions.Timeout:
        return {"answer": "⏱️ Request timed out. The model may be taking too long.", "escalated": True, "sources": []}
    except requests.exceptions.RequestException as e:
        return {"answer": f"⚠️ Request failed: {e}", "escalated": True, "sources": []}


def main():
    print("\n🤖 HR POLICY CHATBOT — CONSOLE TEST CLIENT 🤖")
    print(f"Talking to: {API_BASE_URL}")
    print("Type 'exit' or 'quit' to stop.\n")

    if not check_server():
        return

    while True:
        try:
            user_query = input("\n🧑 Wayne: ").strip()
            if user_query.lower() in ("exit", "quit"):
                print("👋 Goodbye!")
                break
            if not user_query:
                continue

            print("🤖 Thinking...")
            result = ask_question(user_query)

            print(f"\n=== RESPONSE ===\n{result.get('answer', '(no answer returned)')}")

            if result.get("sources"):
                print(f"\n📎 Sources: {', '.join(result['sources'])}")
            if result.get("escalated"):
                print("🔺 This question was escalated to HR.")
            print("================")

        except KeyboardInterrupt:
            print("\n👋 Goodbye!")
            break


if __name__ == "__main__":
    main()