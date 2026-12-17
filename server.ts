import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const aiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Simple per-IP sliding window rate limiter for AI endpoint (20 req / min)
const rateBucket = new Map<string, number[]>();
function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (rateBucket.get(ip) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 20) {
    rateBucket.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateBucket.set(ip, recent);
  return false;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(aiClient),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/ai/explain', async (req, res) => {
    if (!aiClient) {
      return res.status(503).json({
        error: 'AI_NOT_CONFIGURED',
        message: 'Gemini AI assistant is not configured on this server. Core offline vocabulary learning continues normally.',
      });
    }

    const clientIp = req.ip || 'local';
    if (isRateLimited(clientIp)) {
      return res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many AI requests. Please wait a minute and try again.',
      });
    }

    const { word, persianMeaning, cefrLevel, task, question, interfaceLanguage, history } = req.body ?? {};
    if (!word || typeof word !== 'string') {
      return res.status(400).json({ error: 'INVALID_INPUT', message: 'A vocabulary word is required.' });
    }

    const langLabel = interfaceLanguage === 'en' ? 'English' : 'Persian (فارسی) with clear English examples';
    const taskPrompts: Record<string, string> = {
      context: `Explain the nuance, context, and register of "${word}" (Persian: ${persianMeaning || ''}, CEFR: ${cefrLevel || 'B2'}).`,
      compare: `Compare "${word}" with 2–3 similar English words and explain how Persian speakers can avoid confusing them.`,
      mnemonic: `Give a memorable, tasteful mnemonic or etymology technique for remembering "${word}" (${persianMeaning || ''}).`,
      examples: `Write 3 natural example sentences for "${word}" at CEFR ${cefrLevel || 'B2'} level with accurate Persian translations.`,
      mistakes: `Identify common grammar, preposition, or translation mistakes Persian speakers make with "${word}".`,
      quiz: `Create 2 quick contextual mini-quiz questions (with answers clearly separated) for "${word}".`,
    };

    const userPrompt =
      typeof question === 'string' && question.trim().length > 0
        ? `Word: "${word}" (${persianMeaning || ''}, ${cefrLevel || 'B2'}). User question: ${question.trim()}`
        : taskPrompts[String(task || 'context')] || taskPrompts.context;

    const historyContext = Array.isArray(history) && history.length > 0
      ? `\nPrevious conversation:\n${history
          .slice(-4)
          .map((m: { role?: string; text?: string }) => `${m.role === 'user' ? 'Learner' : 'Tutor'}: ${m.text ?? ''}`)
          .join('\n')}\n`
      : '';

    try {
      const interaction = await aiClient.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `You are an expert English-Persian lexicographer and bilingual tutor. Respond primarily in ${langLabel}. Be concise, structured, accurate, and practical. Never invent false etymologies.`,
        input: `${historyContext}${userPrompt}`,
        store: false,
      });

      const answer = interaction.output_text?.trim();
      if (!answer) {
        return res.status(502).json({ error: 'EMPTY_RESPONSE', message: 'AI returned an empty response.' });
      }
      return res.json({ answer });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI request failed.';
      return res.status(502).json({ error: 'UPSTREAM_ERROR', message: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws',
          transform(code, id) {
            const normalizedId = id.split('?')[0].replace(/\\/g, '/');
            if (!normalizedId.endsWith('/vite/dist/client/client.mjs')) {
              return null;
            }
            const startMarker = 'const transport = normalizeModuleRunnerTransport((() => {';
            const endMarker = '})());';
            const startIdx = code.indexOf(startMarker);
            const endIdx = startIdx === -1 ? -1 : code.indexOf(endMarker, startIdx);
            if (startIdx === -1 || endIdx === -1) {
              return null;
            }
            return {
              code:
                code.slice(0, startIdx) +
                'const transport = normalizeModuleRunnerTransport({ connect() {}, disconnect() {}, send() {} });' +
                code.slice(endIdx + endMarker.length),
              map: null,
            };
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LuminaLex server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
