/* ═══════════════════════════════════════════════════════════════════════
   ONE PIECE CHARACTER GAME  –  game.js  (Iteration 2)
   ═══════════════════════════════════════════════════════════════════════ */

// ── Occupation → CSS colour map ──────────────────────────────────────────
const OCC_COLORS = {
  'PIRATE':            '#c0392b',
  'MARINES':           '#2471a3',
  'REVOLUTIONARY':     '#8e44ad',
  'ROYALTY':           '#d4ac0d',
  'WORLD GOVERNMENT':  '#1a9e7a',
  'CELESTIAL DRAGON':  '#ca6f1e',
  'SCIENTIST':         '#2e86c1',
  'FIGHTER':           '#6c3483',
  'ISLANDER/CITIZEN':  '#1e8449',
  'OTHER':             '#717d7e',
};

function occBackground(occupations) {
  const colors = (occupations || []).map(o => OCC_COLORS[o] || OCC_COLORS['OTHER']);
  if (colors.length === 0) return OCC_COLORS['OTHER'];
  if (colors.length === 1) return colors[0];
  const stops = colors.map((c, i) => `${c} ${Math.round(i / (colors.length - 1) * 100)}%`);
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

// ── State ────────────────────────────────────────────────────────────────
let allCharacters = [];        // full sorted list (appearance_rank order)

let pool = [];                 // remaining names to guess
let currentIndex = 0;

let score = 0;
let lastMissedId = null;       // appearance_rank of last missed target
let revealedCards = new Map(); // appearance_rank → 'correct' | 'wrong'

let paused = false;
let timerSeconds = 0;
let timerInterval = null;

// Filter state: org name → visible (true/false). Visual-only, never affects pool.
let orgVisible = new Map();
// occupation → sorted array of org names (built from data)
let occToOrgs = new Map();

// ── DOM refs ─────────────────────────────────────────────────────────────
const $grid          = document.getElementById('character-grid');
const $currentName   = document.getElementById('current-name');
const $scoreCorrect  = document.getElementById('score-correct');
const $scoreTotal    = document.getElementById('score-total');
const $remaining     = document.getElementById('remaining-count');
const $timerDisplay  = document.getElementById('timer-display');
const $prevBtn       = document.getElementById('prev-btn');
const $nextBtn       = document.getElementById('next-btn');
const $pauseBtn      = document.getElementById('pause-btn');
const $pauseOverlay  = document.getElementById('pause-overlay');
const $unpauseBtn    = document.getElementById('unpause-btn');
const $filterTree    = document.getElementById('filter-tree');
const $filterSearch  = document.getElementById('filter-search');
const $clearFilters  = document.getElementById('clear-filters-btn');
const $allToggle     = document.getElementById('all-toggle');

// ── Timer ────────────────────────────────────────────────────────────────
function formatTime(s) {
  if (s < 3600) {
    const m = String(Math.floor(s / 60)).padStart(2, '0');
    const sec = String(s % 60).padStart(2, '0');
    return `${m}:${sec}`;
  }
  const h = Math.floor(s / 3600);
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const sec = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${sec}`;
}

function startTimer() {
  if (timerInterval) return;
  timerInterval = setInterval(() => {
    if (!paused) {
      timerSeconds++;
      $timerDisplay.textContent = formatTime(timerSeconds);
    }
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

// ── Pause ────────────────────────────────────────────────────────────────
function setPaused(val) {
  paused = val;
  $pauseOverlay.classList.toggle('hidden', !val);
}

$pauseBtn.addEventListener('click', () => setPaused(true));
$unpauseBtn.addEventListener('click', () => setPaused(false));

// ── Navigation ───────────────────────────────────────────────────────────
function updateNavButtons() {
  if (pool.length === 0) {
    $prevBtn.dataset.tip = '';
    $nextBtn.dataset.tip = '';
    return;
  }
  // How many are "before" (wrapping) and "after" (wrapping)?
  const before = currentIndex;                        // items before current
  const after  = pool.length - 1 - currentIndex;     // items after current
  $prevBtn.dataset.tip = before === 0 ? `${pool.length - 1} before (wrap)` : `${before} before`;
  $nextBtn.dataset.tip = after  === 0 ? `${pool.length - 1} after (wrap)`  : `${after} after`;
}

function navigate(dir) { // dir: -1 or +1
  if (pool.length === 0) return;
  currentIndex = (currentIndex + dir + pool.length) % pool.length;
  renderCurrentName();
}

$prevBtn.addEventListener('click', () => navigate(-1));
$nextBtn.addEventListener('click', () => navigate(+1));

function renderCurrentName() {
  if (pool.length === 0) {
    $currentName.textContent = pool.length === 0 ? '🎉 All guessed!' : '—';
  } else {
    $currentName.textContent = pool[currentIndex].name;
  }
  updateNavButtons();
}

// ── Score / remaining ────────────────────────────────────────────────────
function updateScoreDisplay() {
  $scoreCorrect.textContent = score;
  $scoreTotal.textContent   = allCharacters.length;
  $remaining.textContent    = pool.length;
}

// All org visibility keys are scoped per-occupation to prevent cross-occupation bleed.
function orgKey(occ, org) {
  return `${occ}::${org}`;
}

// ── Visual-only filter (never affects pool or score totals) ──────────────
function isCharVisible(char) {
  if (!orgVisible.size) return true;
  // Visible if any (occupation, organization) pair for this character is visible
  return char.occupation.some(occ =>
    char.organization.some(org => orgVisible.get(`${occ}::${org}`) !== false)
  );
}

function applyVisibility() {
  for (const char of allCharacters) {
    const card = document.getElementById(`card-${char.appearance_rank}`);
    if (card) card.style.display = isCharVisible(char) ? '' : 'none';
  }
}

// ── Guess handling ───────────────────────────────────────────────────────
function handleGuess(clickedFaceId) {
  if (pool.length === 0 || paused) return;

  const target = pool[currentIndex];

  // Clear previous yellow border
  if (lastMissedId !== null) {
    const prevMissedEl = document.getElementById(`card-${lastMissedId}`);
    if (prevMissedEl) prevMissedEl.classList.remove('last-missed');
    lastMissedId = null;
  }

  const correct = clickedFaceId === target.appearance_rank;

  if (correct) {
    score++;
    markCard(clickedFaceId, 'correct', target.name);
  } else {
    // Only mark the target (the character that should have been guessed)
    markCard(target.appearance_rank, 'wrong', target.name);
    const targetEl = document.getElementById(`card-${target.appearance_rank}`);
    if (targetEl) {
      targetEl.classList.add('last-missed');
      // Reveal all cards so the target is guaranteed visible before scrolling
      document.querySelectorAll('.char-card').forEach(c => c.style.display = '');
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    lastMissedId = target.appearance_rank;
  }

  // Remove current target from pool
  pool.splice(currentIndex, 1);
  if (currentIndex >= pool.length) currentIndex = Math.max(0, pool.length - 1);

  updateScoreDisplay();
  renderCurrentName();

  if (pool.length === 0) {
    showFinishBanner();
  }
}

function markCard(faceId, state, name) {
  // Don't downgrade a correct card to wrong
  if (revealedCards.get(faceId) === 'correct') return;

  revealedCards.set(faceId, state);

  const card = document.getElementById(`card-${faceId}`);
  if (!card) return;

  let overlay = card.querySelector('.char-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'char-overlay';
    card.appendChild(overlay);
  }
  overlay.className = `char-overlay ${state}`;

  if (name) {
    let label = card.querySelector('.char-label');
    if (!label) {
      label = document.createElement('div');
      label.className = 'char-label';
      card.appendChild(label);
    }
    label.textContent = name;
  }
}

// ── Finish banner ────────────────────────────────────────────────────────
function showFinishBanner() {
  stopTimer();
  const banner = document.createElement('div');
  banner.id = 'finish-banner';
  banner.innerHTML = `
    <div class="banner-box">
      <h2>🎉 Game Over!</h2>
      <p>Score: ${score} / ${allCharacters.length} — Time: ${formatTime(timerSeconds)}</p>
      <button id="play-again-btn">Play Again</button>
    </div>`;
  document.body.appendChild(banner);
  banner.querySelector('#play-again-btn').addEventListener('click', () => {
    banner.remove();
    resetGame();
  });
}

// ── Grid rendering ───────────────────────────────────────────────────────
function renderGrid() {
  $grid.innerHTML = '';
  for (const char of allCharacters) {
    const card = document.createElement('div');
    card.className = 'char-card';
    card.id = `card-${char.appearance_rank}`;
    card.style.background = occBackground(char.occupation);
    if (!isCharVisible(char)) card.style.display = 'none';

    const img = document.createElement('img');
    img.src = char.image;
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => { img.style.display = 'none'; };
    card.appendChild(img);

    const state = revealedCards.get(char.appearance_rank);
    if (state) {
      const overlay = document.createElement('div');
      overlay.className = `char-overlay ${state}`;
      card.appendChild(overlay);
      const label = document.createElement('div');
      label.className = 'char-label';
      label.textContent = char.name;
      card.appendChild(label);
    }

    card.addEventListener('click', () => handleGuess(char.appearance_rank));
    $grid.appendChild(card);
  }
}

// ── Reset game ───────────────────────────────────────────────────────────
function resetGame() {
  stopTimer();
  score = 0;
  timerSeconds = 0;
  $timerDisplay.textContent = '00:00';
  paused = false;
  $pauseOverlay.classList.add('hidden');
  revealedCards.clear();
  lastMissedId = null;

  // Fisher-Yates shuffle of full character list
  pool = [...allCharacters];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  currentIndex = 0;

  renderGrid();
  updateScoreDisplay();
  renderCurrentName();

  if (allCharacters.length > 0) startTimer();
}

// ── Tree filter builder ───────────────────────────────────────────────────
function buildOccToOrgs() {
  occToOrgs = new Map();
  for (const char of allCharacters) {
    for (const occ of char.occupation) {
      if (!occToOrgs.has(occ)) occToOrgs.set(occ, new Set());
      for (const org of char.organization) {
        occToOrgs.get(occ).add(org);
      }
    }
  }
  for (const [occ, set] of occToOrgs) {
    const sorted = [...set].filter(o => o !== 'UNCATEGORIZED').sort();
    if (set.has('UNCATEGORIZED')) sorted.push('UNCATEGORIZED');
    occToOrgs.set(occ, sorted);
  }
}

function buildFilterTree(searchTerm = '') {
  const term = searchTerm.toLowerCase().trim();
  $filterTree.innerHTML = '';

  const sortedOccs = [...occToOrgs.keys()].sort();
  for (const occ of sortedOccs) {
    const orgs = occToOrgs.get(occ);
    const matchingOrgs = term ? orgs.filter(o => o.toLowerCase().includes(term)) : orgs;
    if (term && matchingOrgs.length === 0) continue;

    const node = document.createElement('div');
    node.className = 'occ-node';

    // Children container — collapsed by default, expanded when search has a term
    const children = document.createElement('div');
    children.className = 'occ-children' + (term ? '' : ' collapsed');

    const header = document.createElement('div');
    header.className = 'occ-header';

    // +/- toggle
    const toggle = document.createElement('button');
    toggle.className = 'occ-toggle';
    toggle.textContent = children.classList.contains('collapsed') ? '+' : '\u2212';
    toggle.addEventListener('click', () => {
      children.classList.toggle('collapsed');
      toggle.textContent = children.classList.contains('collapsed') ? '+' : '\u2212';
    });

    // Occupation-level select-all checkbox
    const allCb = document.createElement('input');
    allCb.type = 'checkbox';
    allCb.className = 'occ-all-cb';
    const allOnInit = orgs.every(o => orgVisible.get(orgKey(occ, o)) !== false);
    const anyOnInit = orgs.some(o => orgVisible.get(orgKey(occ, o)) !== false);
    allCb.checked = allOnInit;
    allCb.indeterminate = !allOnInit && anyOnInit;
    allCb.addEventListener('change', () => {
      for (const org of orgs) orgVisible.set(orgKey(occ, org), allCb.checked);
      children.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = allCb.checked);
      applyVisibility();
      syncAllCheckbox();
    });

    // Colour dot + occupation name label (clicking also toggles expand)
    const labelSpan = document.createElement('span');
    labelSpan.className = 'occ-label';
    labelSpan.addEventListener('click', () => {
      children.classList.toggle('collapsed');
      toggle.textContent = children.classList.contains('collapsed') ? '+' : '\u2212';
    });
    const dot = document.createElement('span');
    dot.className = 'occ-dot';
    dot.style.background = OCC_COLORS[occ] || OCC_COLORS['OTHER'];
    labelSpan.appendChild(dot);
    labelSpan.appendChild(document.createTextNode(' ' + occ));

    header.appendChild(toggle);
    header.appendChild(allCb);
    header.appendChild(labelSpan);
    node.appendChild(header);

    // Child org checkboxes
    for (const org of matchingOrgs) {
      const row = document.createElement('label');
      row.className = 'org-label';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      const key = orgKey(occ, org);
      cb.checked = orgVisible.get(key) !== false;
      cb.addEventListener('change', () => {
        orgVisible.set(key, cb.checked);
        const ac = orgs.every(o => orgVisible.get(orgKey(occ, o)) !== false);
        const ay = orgs.some(o => orgVisible.get(orgKey(occ, o)) !== false);
        allCb.checked = ac;
        allCb.indeterminate = !ac && ay;
        applyVisibility();
        syncAllCheckbox();
      });
      row.appendChild(cb);
      row.appendChild(document.createTextNode(' ' + org));
      children.appendChild(row);
    }

    node.appendChild(children);
    $filterTree.appendChild(node);
  }
}

// Sync the master All checkbox to match current orgVisible state
function syncAllCheckbox() {
  const total = orgVisible.size;
  const onCount = [...orgVisible.values()].filter(v => v !== false).length;
  $allToggle.checked = onCount === total;
  $allToggle.indeterminate = onCount > 0 && onCount < total;
}

$allToggle.addEventListener('change', () => {
  for (const key of orgVisible.keys()) orgVisible.set(key, $allToggle.checked);
  buildFilterTree($filterSearch.value);
  applyVisibility();
});

$filterSearch.addEventListener('input', () => buildFilterTree($filterSearch.value));

$clearFilters.addEventListener('click', () => {
  for (const key of orgVisible.keys()) orgVisible.set(key, true);
  $filterSearch.value = '';
  buildFilterTree();
  applyVisibility();
  syncAllCheckbox();
});

// ── Init ─────────────────────────────────────────────────────────────────
async function init() {
  const res = await fetch('./data/characters.json');
  const raw = await res.json();
  allCharacters = raw.slice().sort((a, b) => a.appearance_rank - b.appearance_rank);

  // Seed orgVisible — all visible by default, keyed per-occupation
  for (const char of allCharacters) {
    for (const occ of char.occupation) {
      for (const org of char.organization) {
        const key = `${occ}::${org}`;
        if (!orgVisible.has(key)) orgVisible.set(key, true);
      }
    }
  }

  buildOccToOrgs();
  buildFilterTree();
  syncAllCheckbox();
  resetGame();
}

init().catch(err => {
  $currentName.textContent = 'Error loading data';
  console.error(err);
});
