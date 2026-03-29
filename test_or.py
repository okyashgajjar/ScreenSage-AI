import urllib.request
import json
import base64

API_KEY = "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"

# 1x1 white pixel base64
b64 = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAYEBAQFBAYFBQYJBgUGCQsIBgYICwwKCgsKCgwQDAwMDAwMEAwODxAPDgwTExQUExMcGxsbHCAgICAgICAgICD/2wBDAQcHBw0MDRgQEBgWEBMQFBsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxv/wAARCAABAAEDAREAAhEBAxEB/8QAQwAAAgMBAAAAAAAAAAAAAAAAAQMAAgQFBv/EABQYAQEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAgP/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIAAwAAECf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/EEf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oCAGCAwE/EEf/8QAFBABAQAAAAAAAAAAAAAAAAAAAGD/2gAIAQEAAT8QQv/Z"

def test_model(model_name):
    req = urllib.request.Request(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={
            "Authorization": f"Bearer {API_KEY}",
            "Content-Type": "application/json"
        },
        data=json.dumps({
            "model": model_name,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "What is this image?"},
                        {"type": "image_url", "image_url": {"url": b64}}
                    ]
                }
            ]
        }).encode()
    )
    try:
        with urllib.request.urlopen(req) as response:
            res = json.loads(response.read().decode())
            print(f"{model_name}: {res['choices'][0]['message']['content'][:20]}...")
    except Exception as e:
        if hasattr(e, 'read'):
            print(f"{model_name}: Error {e.read().decode()}")
        else:
            print(f"{model_name}: {e}")

test_model("nvidia/nemotron-nano-12b-v2-vl:free")
test_model("google/gemma-3-4b-it:free")
test_model("google/gemini-2.0-flash-lite-preview-02-05:free")
test_model("qwen/qwen-vl-plus:free")
test_model("openrouter/free")
test_model("google/gemini-2.5-flash-free")
