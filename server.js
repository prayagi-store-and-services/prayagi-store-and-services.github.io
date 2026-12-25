import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  ALL_ASSISTANT_TOOLS,
  buildStatelessInput,
  buildSystemInstruction,
  buildWebsiteKnowledge,
  extractServiceDetailsFromHtml,
  redactSensitiveInput,
  sanitizeChatHistory,
} from './server/gemini-knowledge.js';
import {
  calculateAgeTool,
  checkVoterSirDeletedListTool,
  loadHouseDatabase,
  loadSirDatabase,
  searchHouseNumberTool,
} from './server/site-tools.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_MODEL = 'gemini-helium';

// Load ONLY verified allowed website data once at startup so Netra stays strictly grounded.
function loadWebsiteKnowledge() {
  let serviceDetails = [];
  try {
    serviceDetails = extractServiceDetailsFromHtml(fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8'));
  } catch {}
  return buildWebsiteKnowledge({ serviceDetails });
}

const WEBSITE_KNOWLEDGE = loadWebsiteKnowledge();

// Preload local read-only databases so tool lookups stay instant.
try { loadHouseDatabase(); } catch {}
try { loadSirDatabase(); } catch {}

// Shared server-side Gemini client (never exposes GEMINI_API_KEY to browser).
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Simple bounded in-memory rate limiter for /api/chat (20 requests / minute / IP).
const rateHits = new Map();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 20;

function checkRateLimit(ip) {
  const now = Date.now();
  const key = String(ip || 'unknown');
  if (rateHits.size > 500) {
    for (const [k, v] of rateHits) {
      if (now > v.resetAt) rateHits.delete(k);
    }
  }
  const entry = rateHits.get(key);
  if (!entry || now > entry.resetAt) {
    rateHits.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX) return false;
  entry.count += 1;
  return true;
}

app.use(express.json({ limit: '32kb' }));

app.post('/api/chat', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || req.socket.remoteAddress;
  if (!checkRateLimit(clientIp)) {
    return res.status(429).json({
      error: 'बहुत अधिक संदेश भेजे गए हैं। कृपया एक मिनट बाद फिर प्रयास करें। (Too many messages — please wait a minute.)',
    });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'नेत्रा AI अभी उपलब्ध नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY जाँचें या 92359 39809 पर कॉल करें।',
    });
  }

  const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!rawMessage || rawMessage.length > 1000) {
    return res.status(400).json({ error: 'कृपया 1 से 1000 अक्षरों का संदेश लिखें।' });
  }

  // Redact Aadhaar, PAN, card numbers, passwords, and OTPs BEFORE sending anything to Gemini.
  const redaction = redactSensitiveInput(rawMessage);
  const safeMessage = redaction.text;

  // Netra defaults to simple Hindi in Devanagari.
  const lang = req.body?.lang === 'en' ? 'en' : 'hi';
  const history = sanitizeChatHistory(req.body?.history);

  const systemInstruction = buildSystemInstruction(WEBSITE_KNOWLEDGE, lang);
  const inputSteps = buildStatelessInput(history, safeMessage);
  const tools = ALL_ASSISTANT_TOOLS;

  function runAssistantTool(name, args) {
    if (name === 'start_token_flow') {
      return {
        tokenFlow: { start: true, url: '/token/' },
        payload: {
          ok: true,
          url: '/token/',
          message: 'Real token flow button is now shown to the customer. Do not create a token or invent a token number.',
        },
      };
    }
    if (name === 'calculate_age') {
      return { payload: calculateAgeTool(args || {}) };
    }
    if (name === 'find_house_number') {
      return { payload: searchHouseNumberTool(args || {}) };
    }
    if (name === 'check_voter_sir_list') {
      return { payload: checkVoterSirDeletedListTool(args || {}) };
    }
    return { payload: { ok: false, error: 'Unsupported tool.' } };
  }

  try {
    let conversationSteps = [...inputSteps];
    let tokenFlow = null;
    let finalReply = '';
    const MAX_TOOL_ROUNDS = 3;

    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const turn = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: conversationSteps,
        system_instruction: systemInstruction,
        tools,
        store: false,
      });

      const turnSteps = turn.steps ?? [];
      const functionCalls = turnSteps.filter((step) => step.type === 'function_call');
      if (turn.output_text) finalReply = turn.output_text;

      if (functionCalls.length === 0 || round === MAX_TOOL_ROUNDS) break;

      const resultSteps = functionCalls.map((call) => {
        const outcome = runAssistantTool(call.name, call.arguments || {});
        if (outcome.tokenFlow) tokenFlow = outcome.tokenFlow;
        return {
          type: 'function_result',
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(outcome.payload),
        };
      });

      conversationSteps = [...conversationSteps, ...turnSteps, ...resultSteps];
    }

    if (!finalReply && tokenFlow?.start) {
      finalReply = lang === 'en'
        ? 'I am Netra AI. Please use the button below to open the real token flow at /token/ — I do not create or invent token numbers myself.'
        : 'नमस्ते, मैं नेत्रा AI हूँ। नीचे दिए गए बटन से असली टोकन पेज (/token/) खोलें — मैं खुद टोकन नंबर नहीं बनाती।';
    }

    const privacyWarning = redaction.redacted
      ? (lang === 'en'
          ? 'For your safety, please never share Aadhaar, PAN, card numbers, passwords, or OTPs in chat. Sensitive details were removed and not stored.'
          : 'आपकी सुरक्षा के लिए, कृपया चैट में आधार नंबर, PAN नंबर, कार्ड नंबर, पासवर्ड या OTP कभी न लिखें। ऐसी जानकारी हटा दी गई है और सेव नहीं की गई।')
      : null;

    return res.json({
      reply: finalReply,
      tokenFlow,
      privacyWarning,
    });
  } catch (err) {
    const status = Number(err?.status || err?.statusCode || 0);
    const code = String(err?.code || err?.error?.status || '');
    const msg = String(err?.message || '');
    // Log only non-secret status/code metadata, never user messages or API keys.
    console.error('Netra chat error:', status || 'unknown', code);
    if (status === 400 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
      return res.status(502).json({
        error: 'नेत्रा AI अभी Gemini से जुड़ नहीं पा रही है। कृपया Settings > Secrets में API key जाँचें या 92359 39809 पर कॉल करें।',
      });
    }
    if (status === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
      return res.status(429).json({
        error: 'नेत्रा AI की उपयोग सीमा अभी पूरी हो गई है। कृपया थोड़ी देर बाद कोशिश करें या 92359 39809 पर कॉल करें।',
      });
    }
    return res.status(500).json({
      error: 'माफ़ कीजिए, नेत्रा AI अभी जवाब नहीं दे पाई। आप /token/ खोल सकते हैं या 92359 39809 पर कॉल कर सकते हैं।',
    });
  }
});

// Serve static files from root directory
app.use(express.static(__dirname, {
  extensions: ['html', 'htm'],
}));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Prayagi Store & Services server running on http://0.0.0.0:${PORT}`);
});
