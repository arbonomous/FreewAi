"""FreewAI quickstart — the OpenAI Python SDK, unmodified.

    pip install openai
    export FREEWAI_API_KEY=fw-...        # from http://localhost:8000/dashboard
    python examples/python/quickstart.py
"""

import os

from openai import OpenAI

client = OpenAI(
    base_url=os.getenv("FREEWAI_BASE_URL", "http://localhost:8000/v1"),
    api_key=os.getenv("FREEWAI_API_KEY", "anonymous"),
)


def basic() -> None:
    """`auto` lets FreewAI pick the best healthy free model."""
    resp = client.chat.completions.create(
        model="auto",
        messages=[
            {"role": "system", "content": "You are concise."},
            {"role": "user", "content": "What is an LLM gateway, in one sentence?"},
        ],
    )
    print(resp.choices[0].message.content)
    print(f"  ↳ served by {resp.model}")


def streaming() -> None:
    stream = client.chat.completions.create(
        model="auto:fast",
        messages=[{"role": "user", "content": "Count from one to five."}],
        stream=True,
    )
    for chunk in stream:
        if chunk.choices and chunk.choices[0].delta.content:
            print(chunk.choices[0].delta.content, end="", flush=True)
    print()


def tool_calling() -> None:
    """`auto:tools` guarantees a model that actually supports function calling."""
    tools = [
        {
            "type": "function",
            "function": {
                "name": "get_weather",
                "description": "Get the current weather for a city",
                "parameters": {
                    "type": "object",
                    "properties": {"city": {"type": "string"}},
                    "required": ["city"],
                },
            },
        }
    ]
    resp = client.chat.completions.create(
        model="auto:tools",
        messages=[{"role": "user", "content": "What's the weather in Paris?"}],
        tools=tools,
    )
    calls = resp.choices[0].message.tool_calls
    print(f"tool calls: {[(c.function.name, c.function.arguments) for c in calls]}" if calls
          else resp.choices[0].message.content)


def json_mode() -> None:
    resp = client.chat.completions.create(
        model="auto",
        messages=[{"role": "user", "content": "Give me {name, capital} for France as JSON."}],
        response_format={"type": "json_object"},
    )
    print(resp.choices[0].message.content)


def vision() -> None:
    resp = client.chat.completions.create(
        model="auto:vision",
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": "Describe this image in one sentence."},
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/"
                            "4/47/PNG_transparency_demonstration_1.png/280px-"
                            "PNG_transparency_demonstration_1.png"
                        },
                    },
                ],
            }
        ],
    )
    print(resp.choices[0].message.content)


def pin_providers() -> None:
    """FreewAI-specific routing hints. Plain OpenAI clients ignore them."""
    resp = client.chat.completions.create(
        model="auto",
        messages=[{"role": "user", "content": "Say hi."}],
        extra_body={"freewai_providers": ["groq", "cerebras"], "freewai_min_context": 32000},
    )
    print(f"{resp.choices[0].message.content}\n  ↳ served by {resp.model}")


def list_models() -> None:
    models = client.models.list()
    live = [m for m in models.data if getattr(m, "id", "").count("/") == 1]
    print(f"{len(live)} model endpoints available")
    for m in live[:8]:
        print(f"  {m.id}")


if __name__ == "__main__":
    demos = [
        ("basic completion", basic),
        ("streaming", streaming),
        ("tool calling", tool_calling),
        ("json mode", json_mode),
        ("vision", vision),
        ("provider pinning", pin_providers),
        ("model list", list_models),
    ]
    for title, fn in demos:
        print(f"\n=== {title} ===")
        try:
            fn()
        except Exception as exc:  # free tiers fail; show it plainly
            print(f"  failed: {type(exc).__name__}: {exc}")
