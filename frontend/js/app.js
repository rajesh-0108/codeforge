const API_BASE = '/api';

const submitBtn = document.getElementById('submitBtn');
const codeInput = document.getElementById('codeInput');
const languageSelect = document.getElementById('language');
const resultContent = document.getElementById('resultContent');
const loadingMsg = document.getElementById('loadingMsg');
const historyList = document.getElementById('historyList');

submitBtn.addEventListener('click', async () => {
  const code = codeInput.value.trim();
  const language = languageSelect.value;

  if (!code) {
    alert('Please paste some code first.');
    return;
  }

  submitBtn.disabled = true;
  loadingMsg.classList.remove('hidden');
  resultContent.innerHTML = '';

  try {
    const res = await fetch(`${API_BASE}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, language })
    });

    const data = await res.json();

    if (!res.ok) {
      resultContent.innerHTML = `<p class="fail">Error: ${data.error}</p>`;
      return;
    }

    renderResult(data);
    loadHistory();
  } catch (err) {
    resultContent.innerHTML = `<p class="fail">Request failed: ${err.message}</p>`;
  } finally {
    submitBtn.disabled = false;
    loadingMsg.classList.add('hidden');
  }
});

function renderResult(data) {
  const { review, generatedTests, testRun, verdict } = data;

  const verdictClass = verdict.verdict === 'READY' ? 'verdict-ready' : 'verdict-not-ready';

  const issuesHtml = (review.issues || [])
    .map(
      (issue) => `
      <div class="issue-card ${issue.severity.toLowerCase()}">
        <strong>${issue.severity}</strong> ${issue.line ? `(line ${issue.line})` : ''}<br/>
        ${issue.issue}<br/>
        <em>Fix: ${issue.suggestedFix}</em>
      </div>`
    )
    .join('') || '<p class="empty-state">No issues found.</p>';

  const testsHtml = (testRun.results || [])
    .map((t) => {
      const status = t.passed === true ? '<span class="pass">PASS</span>' : t.passed === false ? '<span class="fail">FAIL</span>' : '<span class="empty-state">SKIPPED</span>';
      return `<div class="test-row"><span>${t.name} (${t.type})</span>${status}</div>`;
    })
    .join('') || '<p class="empty-state">No tests generated.</p>';

  resultContent.innerHTML = `
    <div class="section-block">
      <h3>Quality Score</h3>
      <span class="score-badge ${verdictClass}">${review.qualityScore}/100</span>
    </div>

    <div class="section-block">
      <h3>Deploy Verdict</h3>
      <span class="score-badge ${verdictClass}">${verdict.verdict}</span>
      <p>${verdict.reasoning}</p>
      ${
        verdict.blockingReasons && verdict.blockingReasons.length
          ? `<ul>${verdict.blockingReasons.map((r) => `<li>${r}</li>`).join('')}</ul>`
          : ''
      }
    </div>

    <div class="section-block">
      <h3>Review Summary</h3>
      <p>${review.summary}</p>
    </div>

    <div class="section-block">
      <h3>Issues Found (${(review.issues || []).length})</h3>
      ${issuesHtml}
    </div>

    <div class="section-block">
      <h3>Generated Tests — Pass Rate: ${testRun.passRate ?? 'N/A'}%</h3>
      ${testsHtml}
    </div>
  `;
}

async function loadHistory() {
  const res = await fetch(`${API_BASE}/submissions`);
  const all = await res.json();

  historyList.innerHTML = all
    .slice(0, 10)
    .map(
      (sub) => `
    <div class="history-item" data-id="${sub.id}">
      <strong>${sub.language}</strong> — Score: ${sub.review.qualityScore}/100 —
      <span class="${sub.verdict.verdict === 'READY' ? 'pass' : 'fail'}">${sub.verdict.verdict}</span>
      <span style="float:right; color:var(--muted)">${new Date(sub.timestamp).toLocaleString()}</span>
    </div>`
    )
    .join('');

  document.querySelectorAll('.history-item').forEach((el) => {
    el.addEventListener('click', async () => {
      const id = el.getAttribute('data-id');
      const res = await fetch(`${API_BASE}/submissions/${id}`);
      const sub = await res.json();
      codeInput.value = sub.code;
      languageSelect.value = sub.language;
      renderResult(sub);
    });
  });
}

// Load history on page load
loadHistory();
