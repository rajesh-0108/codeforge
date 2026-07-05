/**
 * testRunner.js
 * Executes generated unit tests in an isolated child process with a hard
 * timeout, so arbitrary generated code never runs unbounded in the main
 * server process.
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { v4: uuidv4 } = require('uuid');

const TIMEOUT_MS = 5000;

function runSingleTest(userCode, testCode) {
  return new Promise((resolve) => {
    const tmpFile = path.join(os.tmpdir(), `codeforge_test_${uuidv4()}.js`);

    const wrapped = `
const assert = require('assert');
${userCode}

try {
  ${testCode}
  console.log(JSON.stringify({ passed: true }));
} catch (err) {
  console.log(JSON.stringify({ passed: false, error: err.message }));
}
`;

    fs.writeFileSync(tmpFile, wrapped);

    const child = spawn('node', [tmpFile], { timeout: TIMEOUT_MS });
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (d) => (stdout += d.toString()));
    child.stderr.on('data', (d) => (stderr += d.toString()));

    child.on('close', () => {
      fs.unlink(tmpFile, () => {});
      try {
        const lastLine = stdout.trim().split('\n').pop();
        const parsed = JSON.parse(lastLine);
        resolve(parsed);
      } catch (e) {
        resolve({ passed: false, error: stderr || 'Test execution failed or timed out' });
      }
    });

    child.on('error', (err) => {
      fs.unlink(tmpFile, () => {});
      resolve({ passed: false, error: err.message });
    });
  });
}

/**
 * runTests - runs an array of { name, type, code } test objects against
 * the submitted user code and returns pass/fail results for each.
 */
async function runTests(userCode, tests) {
  const results = [];
  for (const test of tests) {
    const outcome = await runSingleTest(userCode, test.code);
    results.push({
      name: test.name,
      type: test.type,
      passed: outcome.passed,
      error: outcome.error || null
    });
  }
  const passCount = results.filter((r) => r.passed).length;
  const passRate = tests.length > 0 ? Math.round((passCount / tests.length) * 100) : 0;
  return { results, passRate };
}

module.exports = { runTests };
