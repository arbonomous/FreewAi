"""FreewAI with LangChain — it is just an OpenAI-compatible endpoint.

    pip install langchain-openai langchain-core
    export FREEWAI_API_KEY=fw-...
    python examples/langchain/agent.py
"""

import os

from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI

BASE_URL = os.getenv("FREEWAI_BASE_URL", "http://localhost:8000/v1")
API_KEY = os.getenv("FREEWAI_API_KEY", "anonymous")


def make_llm(model: str = "auto", **kwargs) -> ChatOpenAI:
    return ChatOpenAI(base_url=BASE_URL, api_key=API_KEY, model=model, **kwargs)


def simple_chain() -> None:
    chain = (
        ChatPromptTemplate.from_messages(
            [("system", "You are a terse assistant."), ("human", "{question}")]
        )
        | make_llm()
        | StrOutputParser()
    )
    print(chain.invoke({"question": "Why route across multiple LLM providers?"}))


def streaming_chain() -> None:
    for chunk in make_llm("auto:fast").stream("Count from one to five."):
        print(chunk.content, end="", flush=True)
    print()


def tool_agent() -> None:
    @tool
    def multiply(a: int, b: int) -> int:
        """Multiply two integers."""
        return a * b

    llm = make_llm("auto:tools").bind_tools([multiply])
    result = llm.invoke("What is 12 times 8? Use the tool.")
    print(result.tool_calls or result.content)


def pinned_provider() -> None:
    """Routing hints ride along in extra_body."""
    llm = make_llm(extra_body={"freewai_providers": ["groq"]})
    print(llm.invoke("Say hi.").content)


if __name__ == "__main__":
    for title, fn in [
        ("simple chain", simple_chain),
        ("streaming", streaming_chain),
        ("tool agent", tool_agent),
        ("pinned provider", pinned_provider),
    ]:
        print(f"\n=== {title} ===")
        try:
            fn()
        except Exception as exc:
            print(f"  failed: {type(exc).__name__}: {exc}")
