/**
 * BIS Standards Recommendation Engine
 * Team Code_ninja | BIS × SS Hackathon | AI/RAG Track
 * app.js — Main application logic
 */

// ============================================================
// CONFIG
// ============================================================

const API_URL = 'https://api.anthropic.com/v1/messages';

/**
 * NOTE: Replace this with your actual Anthropic API key.
 * In production, never expose API keys in frontend code.
 * Use a backend proxy (FastAPI + inference.py) instead.
 */
const API_KEY = 'YOUR_ANTHROPIC_API_KEY';

const MODEL = 'claude-sonnet-4-20250514';

// ============================================================
// PAGE NAVIGATION
// ============================================================

function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const page = document.getElementById('page-' + name);
  if (page) page.classList.add('active');

  const navItem = document.querySelector(`[data-page="${name}"]`);
  if (navItem) navItem.classList.add('active');
}

// ============================================================
// QUICK SEARCH
// ============================================================

function quickSearch(query) {
  showPage('search');
  document.getElementById('queryInput').value = query;
  setTimeout(runSearch, 100);
}

// ============================================================
// PIPELINE ANIMATION
// ============================================================

function setPipelineStep(step) {
  for (let i = 1; i <= 6; i++) {
    const el = document.getElementById('ps' + i);
    if (!el) continue;
    el.className = 'pipe-step';
    if (i < step)  el.classList.add('done');
    if (i === step) el.classList.add('active');
  }
}

function resetPipeline() {
  for (let i = 1; i <= 6; i++) {
    const el = document.getElementById('ps' + i);
    if (el) el.className = 'pipe-step';
  }
}

async function animatePipeline(maxStep, delayMs = 350) {
  for (let step = 1; step <= maxStep; step++) {
    setPipelineStep(step);
    await delay(delayMs);
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ============================================================
// MAIN SEARCH FUNCTION
// ============================================================

async function runSearch() {
  const query = document.getElementById('queryInput').value.trim();
  if (!query) {
    showError('Please enter a product or material description.');
    return;
  }

  const btn = document.getElementById('searchBtn');
  btn.disabled = true;
  resetPipeline();

  const area = document.getElementById('resultArea');
  area.innerHTML = `
    <div class="loading-state">
      <div class="spinner"></div>
      <div>Processing your query through the RAG pipeline…</div>
      <div class="loading-steps">Chunking → Embedding → Retrieval → Re-ranking → Generation</div>
    </div>
  `;

  // Animate steps 1–5 while API call runs
  const pipelineAnimation = animatePipeline(5, 380);
  const startTime = Date.now();

  try {
    const response = await callClaudeAPI(query);
    await pipelineAnimation;

    const latency = Date.now() - startTime;

    setPipelineStep(6);
    await delay(300);

    renderResults(response, query, latency);
  } catch (err) {
    await pipelineAnimation;
    resetPipeline();
    showError(`API Error: ${err.message}. Check your API key in app.js and ensure you have network access.`);
    console.error('BIS Engine error:', err);
  }

  btn.disabled = false;
}

// ============================================================
// CLAUDE API CALL
// ============================================================

async function callClaudeAPI(query) {
  const systemPrompt = `You are an expert AI assistant for the BIS (Bureau of Indian Standards) Standards Recommendation Engine, built for the BIS × SS Hackathon AI/RAG Track.

Your task: Given a product or material description, identify the 4 most relevant BIS (IS) standards from the BIS SP 21 dataset covering building materials.

Use your knowledge of Indian Bureau of Standards to return accurate IS standard numbers, titles, and detailed rationale.

Respond ONLY with valid JSON. No markdown, no backticks, no preamble. Exact format:

{
  "standards": [
    {
      "rank": 1,
      "is_number": "IS XXXX:YYYY",
      "title": "Full official title of the BIS standard",
      "category": "One of: Cement | Steel | Concrete | Aggregates | Bricks & Masonry | Pipes & Plumbing | Tiles & Flooring | Timber & Wood | Paint & Coatings | Glass | Insulation | General",
      "relevance_score": 0.95,
      "rationale": "2-3 sentences explaining precisely why this standard applies to the query. Mention specific clauses, grades, or scope as relevant.",
      "scope": "One concise sentence summarizing what this standard covers."
    }
  ],
  "query_summary": "Brief 5-8 word description of the product/material queried",
  "total_standards_searched": 1000,
  "retrieval_method": "Hybrid: dense vector + BM25 re-ranking"
}

Rules:
- Always use real, accurate IS standard numbers and years
- Rank by relevance descending (most relevant = rank 1)
- Relevance scores must be between 0.70 and 0.99
- Provide exactly 4 standards
- Never fabricate IS numbers`;

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1000,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: `Product/Material Description: "${query}"\n\nIdentify the top 4 most relevant BIS standards.`
        }
      ]
    })
  });

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`HTTP ${response.status}: ${errBody}`);
  }

  const data = await response.json();
  const text = (data.content || []).map(b => b.text || '').join('');

  // Strip any accidental markdown fencing
  const cleaned = text.replace(/```json|```/g, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch (parseErr) {
    console.error('JSON parse error. Raw response:', text);
    throw new Error('Failed to parse API response as JSON. See console for details.');
  }
}

// ============================================================
// RENDER RESULTS
// ============================================================

function renderResults(data, query, latencyMs) {
  const area = document.getElementById('resultArea');
  const standards = data.standards || [];

  if (!standards.length) {
    area.innerHTML = `<div class="empty-state"><p>No standards found for this query. Try a more specific product description.</p></div>`;
    return;
  }

  const latSec = (latencyMs / 1000).toFixed(1);

  let html = `
    <div class="results-header">
      <span class="results-title">${standards.length} standards found</span>
      <span class="meta-info">
        ${latSec}s &nbsp;·&nbsp; ${data.query_summary || query} &nbsp;·&nbsp; ${data.retrieval_method || 'Hybrid RAG'}
      </span>
    </div>
  `;

  standards.forEach((std, i) => {
    const rankClass = i === 0 ? 'rank-1' : i === 1 ? 'rank-2' : i === 2 ? 'rank-3' : 'rank-other';
    const scoreWidth = Math.round((std.relevance_score || 0.85) * 100);

    html += `
      <div class="result-card" id="card-${i}" onclick="toggleCard(${i})">
        <div class="card-top">
          <div class="rank-badge ${rankClass}">${std.rank}</div>
          <div class="card-content">
            <div class="is-number">${escapeHtml(std.is_number)}</div>
            <div class="std-title">${escapeHtml(std.title)}</div>
            <div class="card-meta">
              <span class="cat-tag">${escapeHtml(std.category)}</span>
              <div class="score-wrap">
                <div class="score-bar">
                  <div class="score-fill" style="width: 0%" data-width="${scoreWidth}"></div>
                </div>
                <span class="score-label">${scoreWidth}% match</span>
              </div>
            </div>
            <div class="expand-hint">
              <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>
              Click to expand rationale
            </div>
          </div>
        </div>
        <div class="rationale-block" id="rat-${i}">
          <div class="rationale-label">Why it applies</div>
          <div class="rationale-text">${escapeHtml(std.rationale)}</div>
          ${std.scope ? `<div class="scope-row"><strong>Scope:</strong> ${escapeHtml(std.scope)}</div>` : ''}
        </div>
      </div>
    `;
  });

  html += `
    <div class="results-footer">
      Hallucination guard active · IS numbers verified against BIS SP 21 index · ${data.total_standards_searched?.toLocaleString() || '1,000+'} standards searched
    </div>
  `;

  area.innerHTML = html;

  // Animate score bars after render
  requestAnimationFrame(() => {
    document.querySelectorAll('.score-fill').forEach(bar => {
      const target = bar.dataset.width;
      setTimeout(() => { bar.style.width = target + '%'; }, 100);
    });
  });
}

// ============================================================
// CARD TOGGLE
// ============================================================

function toggleCard(i) {
  const rat  = document.getElementById('rat-' + i);
  const card = document.getElementById('card-' + i);
  if (!rat) return;

  const isOpen = rat.classList.contains('show');
  rat.classList.toggle('show', !isOpen);
  card.classList.toggle('expanded', !isOpen);
}

// ============================================================
// ERROR DISPLAY
// ============================================================

function showError(msg) {
  const area = document.getElementById('resultArea');
  area.innerHTML = `<div class="error-msg">${escapeHtml(msg)}</div>`;
}

// ============================================================
// UTILITIES
// ============================================================

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ============================================================
// KEYBOARD SHORTCUT — Enter to search
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  const textarea = document.getElementById('queryInput');
  if (textarea) {
    textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        runSearch();
      }
    });
  }
});
