/* FreewAI Builder runtime — injected into generated apps.
 *
 * Gives every generated app a real, secure way to talk to FreewAI:
 *   - freewai.chat()  streams completions (with tool/JSON support) through the
 *                     gateway, using a token the host page injects (never a raw
 *                     API key baked into the HTML).
 *   - freewai.store   persists key/value data through the gateway backend
 *                     (survives reloads, shared across the app's users).
 *
 * The app author just calls these; they never see or handle credentials.
 */
(function (global) {
  "use strict";

  function token() {
    return global.__FREEWAI_TOKEN__ || (global.freewai && global.freewai.token) || "";
  }

  // Stream a chat completion. onToken receives incremental text deltas.
  async function chat(opts) {
    opts = opts || {};
    const messages = opts.messages || [];
    const body = {
      model: opts.model || "auto",
      messages: messages,
      stream: true,
      temperature: opts.temperature != null ? opts.temperature : 0.7,
    };
    if (opts.tools && opts.tools.length) body.tools = opts.tools;
    if (opts.json) body.response_format = { type: "json_object" };

    const res = await fetch("/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token(),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error("FreewAI error " + res.status + ": " + txt.slice(0, 200));
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let full = "";
    let toolCalls = {};
    const onToken = opts.onToken || function () {};
    const onTool = opts.onTool || function () {};
    const onDone = opts.onDone || function () {};

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop();
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith("data:")) continue;
        const data = t.slice(5).trim();
        if (data === "[DONE]") continue;
        let evt;
        try { evt = JSON.parse(data); } catch (_) { continue; }
        const delta = (evt.choices && evt.choices[0] && evt.choices[0].delta) || {};
        if (delta.content) {
          full += delta.content;
          onToken(delta.content, full);
        }
        if (delta.tool_calls) {
          for (const tc of delta.tool_calls) {
            const id = tc.index != null ? tc.index : (tc.id || "0");
            toolCalls[id] = toolCalls[id] || { name: "", arguments: "" };
            if (tc.function && tc.function.name) toolCalls[id].name += tc.function.name;
            if (tc.function && tc.function.arguments) toolCalls[id].arguments += tc.function.arguments;
          }
        }
      }
    }
    const calls = Object.values(toolCalls)
      .filter((c) => c.name)
      .map((c) => ({ name: c.name, arguments: (() => { try { return JSON.parse(c.arguments || "{}"); } catch (_) { return {}; } })() }));
    if (calls.length) calls.forEach((c) => onTool(c));
    onDone({ content: full, toolCalls: calls });
    return { content: full, toolCalls: calls };
  }

  // Persist data through the gateway (real backend, not localStorage).
  const store = {
    async get(appId, key) {
      const r = await fetch("/api/builder/apps/" + encodeURIComponent(appId) + "/data/" + encodeURIComponent(key), {
        headers: { Authorization: "Bearer " + token() },
      });
      if (!r.ok) return null;
      const j = await r.json().catch(() => ({}));
      return j.value != null ? j.value : null;
    },
    async set(appId, key, value) {
      const r = await fetch("/api/builder/apps/" + encodeURIComponent(appId) + "/data/" + encodeURIComponent(key), {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token() },
        body: JSON.stringify({ value: value }),
      });
      return r.ok;
    },
  };

  global.freewai = { chat: chat, store: store, token: "" };
})(window);
