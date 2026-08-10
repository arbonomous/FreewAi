/**
 * FreewAI quickstart — the official OpenAI Node SDK, unmodified.
 *
 *   npm install openai
 *   export FREEWAI_API_KEY=fw-...
 *   node examples/javascript/quickstart.mjs
 */
import OpenAI from 'openai';

const client = new OpenAI({
  baseURL: process.env.FREEWAI_BASE_URL || 'http://localhost:8000/v1',
  apiKey: process.env.FREEWAI_API_KEY || 'anonymous',
});

async function basic() {
  const resp = await client.chat.completions.create({
    model: 'auto',
    messages: [{ role: 'user', content: 'What is an LLM gateway, in one sentence?' }],
  });
  console.log(resp.choices[0].message.content);
  console.log(`  ↳ served by ${resp.model}`);
}

async function streaming() {
  const stream = await client.chat.completions.create({
    model: 'auto:fast',
    messages: [{ role: 'user', content: 'Count from one to five.' }],
    stream: true,
  });
  for await (const chunk of stream) {
    process.stdout.write(chunk.choices[0]?.delta?.content || '');
  }
  console.log();
}

async function toolCalling() {
  const resp = await client.chat.completions.create({
    model: 'auto:tools',
    messages: [{ role: 'user', content: "What's the weather in Tokyo?" }],
    tools: [
      {
        type: 'function',
        function: {
          name: 'get_weather',
          description: 'Get current weather for a city',
          parameters: {
            type: 'object',
            properties: { city: { type: 'string' } },
            required: ['city'],
          },
        },
      },
    ],
  });
  console.log(resp.choices[0].message.tool_calls ?? resp.choices[0].message.content);
}

async function providerPinning() {
  // Non-standard fields go straight through in the request body.
  const resp = await client.chat.completions.create({
    model: 'auto',
    messages: [{ role: 'user', content: 'Say hi.' }],
    // @ts-expect-error FreewAI routing extension
    freewai_providers: ['groq', 'cerebras'],
  });
  console.log(`${resp.choices[0].message.content}\n  ↳ served by ${resp.model}`);
}

async function listModels() {
  const models = await client.models.list();
  const live = models.data.filter((m) => m.id.includes('/'));
  console.log(`${live.length} model endpoints available`);
  live.slice(0, 8).forEach((m) => console.log(`  ${m.id}`));
}

const demos = [
  ['basic completion', basic],
  ['streaming', streaming],
  ['tool calling', toolCalling],
  ['provider pinning', providerPinning],
  ['model list', listModels],
];

for (const [title, fn] of demos) {
  console.log(`\n=== ${title} ===`);
  try {
    await fn();
  } catch (err) {
    console.log(`  failed: ${err.message}`);
  }
}
