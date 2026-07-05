/**
 * llmService.js
 * Single wrapper around whichever LLM provider is configured (Gemini or Groq).
 * Every prompt in this project goes through callLLM() so provider-switching
 * happens in exactly one place.
 */

const fetch = require('node-fetch');
const https = require('https');

const providerInput = process.env.LLM_PROVIDER?.trim().toLowerCase() || 'gemini';
const PROVIDER = providerInput === 'grok' || providerInput === 'xai' ? 'xai' : providerInput;
// Use the grok.ai hostname for TLS/SNI to avoid the unrecognized name TLS handshake failure.
const xaiAgent = new https.Agent({ servername: 'grok.ai' });

function getRequiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is missing or empty. Set it in backend/.env or your environment variables.`);
  }
  return value;
}

async function callGemini(systemPrompt, userPrompt) {
  const apiKey = getRequiredEnv('GEMINI_API_KEY');
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const body = {
    contents: [
      { role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }
    ],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json'
    }
  };

  // Retry logic for transient errors like rate limits (429). Honor `Retry-After` header
  // or provider-provided retryDelay inside the JSON body if present.
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; ++attempt) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (res.ok) {
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      return text;
    }

    // Read status and body for error handling and possible fallback.
    const httpStatus = res.status;
    const raw = await res.text();

    // If rate-limited, consider falling back to another provider (Groq) if configured.
    // This helps dev workflows when the Gemini key has no quota.
    if (httpStatus === 429) {
      const groqKey = process.env.GROQ_API_KEY;
      if (groqKey) {
        console.warn('Gemini returned 429 and GROQ_API_KEY is present — falling back to Groq provider');
        try {
          return await callGroq(systemPrompt, userPrompt);
        } catch (fbErr) {
          console.warn('Fallback to Groq also failed:', fbErr && fbErr.message);
          // continue to retry Gemini as before
        }
      }
    }

    // If not a 429, throw immediately with details.
    if (httpStatus !== 429 || attempt === maxAttempts) {
      throw new Error(`Gemini API error: ${httpStatus} ${raw}`);
    }

    // Parse Retry-After header (seconds or HTTP-date) if present.
    let delayMs = 0;
    const ra = res.headers && res.headers.get && res.headers.get('retry-after');
    if (ra) {
      const raInt = parseInt(ra, 10);
      if (!isNaN(raInt)) {
        delayMs = raInt * 1000;
      } else {
        // Try parse HTTP-date
        const parsed = Date.parse(ra);
        if (!isNaN(parsed)) {
          delayMs = Math.max(0, parsed - Date.now());
        }
      }
    }

    // If provider included RetryInfo.retryDelay in JSON body, use it.
    if (!delayMs) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.error && parsed.error.details) {
          for (const d of parsed.error.details) {
            if (d['@type'] && d['@type'].includes('RetryInfo') && d.retryDelay) {
              // retryDelay often in format "16s" or "16s"
              const m = String(d.retryDelay).match(/(\d+)(?:s)?/);
              if (m) delayMs = parseInt(m[1], 10) * 1000;
            }
          }
        }
      } catch (e) {
        // ignore parse errors
      }
    }

    // Exponential backoff (base 1000ms) if we still don't have a delay.
    if (!delayMs) {
      delayMs = Math.pow(2, attempt - 1) * 1000;
    }

    console.warn(`Gemini 429 received. Attempt ${attempt}/${maxAttempts}. Retrying after ${delayMs}ms`);
    await new Promise((r) => setTimeout(r, delayMs));
  }

  throw new Error('Gemini API failed after retries');
}

async function callGroq(systemPrompt, userPrompt) {
  const apiKey = getRequiredEnv('GROQ_API_KEY');
  const model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  const url = 'https://api.groq.com/openai/v1/chat/completions';

  const body = {
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    temperature: 0.3,
    response_format: { type: 'json_object' }
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq API error: ${res.status} ${errText}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || '{}';
}

async function callXai(systemPrompt, userPrompt) {
  const apiKey = getRequiredEnv('XAI_API_KEY');
  const model = process.env.XAI_MODEL || 'grok-1.0';
  const body = {
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    temperature: 0.3
  };

  const postData = JSON.stringify(body);
  const makeRequest = (path) => {
    const options = {
      hostname: 'api.grok.ai',
      path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
        Authorization: `Bearer ${apiKey}`,
        Host: 'api.grok.ai'
      },
      agent: xaiAgent
    };

    return new Promise((resolve, reject) => {
      console.debug('[xAI] Request', options.method, options.hostname + options.path, options.headers);
      const req = https.request(options, (res) => {
        let responseBody = '';
        res.on('data', (chunk) => { responseBody += chunk; });
        res.on('end', () => {
          console.debug('[xAI] Response', res.statusCode, responseBody.substring(0, 1000));
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const err = new Error(`xAI API error: ${res.statusCode} ${responseBody}`);
            err.status = res.statusCode;
            err.body = responseBody;
            return reject(err);
          }

          try {
            resolve(JSON.parse(responseBody));
          } catch (err) {
            reject(err);
          }
        });
      });

      req.on('error', (e) => {
        console.error('[xAI] request error', e && e.message);
        reject(e);
      });
      req.write(postData);
      req.end();
    });
  };

  // Primary path
  try {
    const data = await makeRequest('/v1/chat/completions');
    return data.choices?.[0]?.message?.content || '{}';
  } catch (err) {
    // If server responds 405 Method Not Allowed, try the alternate Grok path
    if (err && err.status === 405) {
      console.warn('[xAI] Received 405 from /v1/chat/completions, retrying /v1/complete');
      try {
        const data2 = await makeRequest('/v1/complete');
        return data2.choices?.[0]?.message?.content || '{}';
      } catch (err2) {
        console.error('[xAI] fallback /v1/complete failed', err2 && err2.message);
        throw err2;
      }
    }

    throw err;
  }
}

/**
 * callLLM - sends a system + user prompt to whichever provider is configured
 * and returns PARSED JSON. Every prompt template in this project instructs
 * the model to respond in strict JSON only, so this is the single place
 * that parses (and safely falls back on parse failure).
 */
async function callLLM(systemPrompt, userPrompt) {
  let rawText;
  if (PROVIDER === 'groq') {
    rawText = await callGroq(systemPrompt, userPrompt);
  } else if (PROVIDER === 'xai') {
    rawText = await callXai(systemPrompt, userPrompt);
  } else {
    rawText = await callGemini(systemPrompt, userPrompt);
  }

  const cleaned = rawText.replace(/```json/g, '').replace(/```/g, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    console.error('Failed to parse LLM JSON output:', cleaned);
    throw new Error('LLM returned malformed JSON. Raw output logged to console.');
  }
}

module.exports = { callLLM };
