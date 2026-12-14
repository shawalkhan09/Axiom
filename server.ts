import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/analyze', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { module, snapshot } = req.body as {
      module?: string;
      snapshot?: Record<string, unknown>;
    };

    if (!module || !snapshot) {
      res.status(400).json({ error: 'Missing simulation module or snapshot payload.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this live Artificial Intelligence course simulation state for module "${module}".\n\nSimulation telemetry:\n${JSON.stringify(snapshot, null, 2)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a rigorous university Artificial Intelligence teaching assistant (CS188 / Russell & Norvig level). Inspect the exact numerical telemetry from the student simulation and provide concise, mathematically accurate analysis without fluff. Ground every statement in the actual numbers provided (nodes expanded, path cost, heuristic admissibility/consistency, alpha-beta pruning ratio, Bellman residuals, discount factor gamma). Create one sharp multiple-choice exam question directly referencing this scenario.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'A crisp 2-sentence conceptual synthesis of what happened in the simulation.',
              },
              optimalityCheck: {
                type: Type.STRING,
                description: 'Formal assessment of optimality, heuristic admissibility/consistency, pruning soundness, or Bellman convergence.',
              },
              complexityNote: {
                type: Type.STRING,
                description: 'Time and space complexity interpretation tied directly to the observed counts.',
              },
              quiz: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
            required: ['summary', 'optimalityCheck', 'complexityNote', 'quiz'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to analyze simulation state.';
      console.error('Gemini /api/ai/analyze error:', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/ask', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { module, question, snapshot } = req.body as {
      module?: string;
      question?: string;
      snapshot?: Record<string, unknown>;
    };

    if (!question || !question.trim()) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Active AI Lab Module: ${module ?? 'general'}\nLive State Snapshot:\n${JSON.stringify(snapshot ?? {}, null, 2)}\n\nStudent Question: ${question.trim()}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an Artificial Intelligence university course tutor. Answer the student question directly in 3 to 5 clear sentences using precise mathematical terminology (e.g., g(n), h(n), f(n), admissibility, alpha-beta bounds, Bellman optimality) grounded in the live simulation snapshot provided. Avoid filler or markdown headings.',
        },
      });

      res.json({ answer: (response.text ?? '').trim() });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate tutor response.';
      console.error('Gemini /api/ai/ask error:', message);
      res.status(502).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Axiom AI Lab server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
