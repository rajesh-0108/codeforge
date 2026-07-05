const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();

const { callLLM } = require('../services/llmService');
const { reviewPrompt, testGenPrompt, deployVerdictPrompt } = require('../services/prompts');
const { runTests } = require('../services/testRunner');
const store = require('../services/store');

/**
 * POST /api/submit
 * Full pipeline: review -> generate tests -> run tests -> deploy verdict
 * Body: { code: string, language: string }
 */
router.post('/submit', async (req, res) => {
  try {
    const { code, language } = req.body;
    if (!code || !code.trim()) {
      return res.status(400).json({ error: 'code is required' });
    }
    const lang = language || 'javascript';

    // Stage 1: Review
    const { system: revSys, user: revUser } = reviewPrompt(code, lang);
    const review = await callLLM(revSys, revUser);

    // Stage 2: Generate tests
    const { system: testSys, user: testUser } = testGenPrompt(code, lang);
    const testGen = await callLLM(testSys, testUser);

    // Stage 3: Run tests in sandbox (JS only — other languages return skipped)
    let testRun = { results: [], passRate: 0 };
    if (lang.toLowerCase() === 'javascript' || lang.toLowerCase() === 'js') {
      testRun = await runTests(code, testGen.tests || []);
    } else {
      testRun = {
        results: (testGen.tests || []).map((t) => ({ name: t.name, type: t.type, passed: null, error: 'Sandboxed execution only supported for JavaScript in this build' })),
        passRate: null
      };
    }

    // Stage 4: Deploy verdict
    const { system: verSys, user: verUser } = deployVerdictPrompt(
      review.qualityScore,
      review.issues,
      testRun
    );
    const verdict = await callLLM(verSys, verUser);

    const submission = {
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      language: lang,
      code,
      review,
      generatedTests: testGen.tests || [],
      testRun,
      verdict
    };

    store.save(submission);

    res.json(submission);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/submissions - full history, newest first
 */
router.get('/submissions', (req, res) => {
  res.json(store.getAll());
});

/**
 * GET /api/submissions/:id
 */
router.get('/submissions/:id', (req, res) => {
  const sub = store.getById(req.params.id);
  if (!sub) return res.status(404).json({ error: 'Not found' });
  res.json(sub);
});

module.exports = router;
