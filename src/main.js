/**
 * German Anki - Main Application Entry Point
 * Wires together all modules and handles UI interactions
 */

import './styles/index.css';
import { vocabularyData } from './data/vocabulary.js';
import {
  calculateNextReview,
  getCategoryStats,
  getDueText,
  getDueCount
} from './modules/srs.js';
import {
  getProblematicCards,
  getOverallStats,
  getCategoryDifficulty
} from './modules/analysis.js';
import { playSound, initTTS, speakGerman, stopSpeaking, playKeySound, initTypingSounds } from './modules/audio.js';
import { initializeAppData, saveAppData, updateCardStats } from './modules/storage.js';
import {
  initState,
  getAppData,
  updateAppData,
  getState,
  startSession,
  nextCard,
  requeueCurrentCard,
  incrementSessionCount,
  getCurrentCard,
  getSessionProgress,
  setAnswerRevealed,
  isAnswerRevealed,
  resetToDashboard,
  setCategoryFilter,
  getCategoryFilter,
  subscribe
} from './modules/state.js';

// Keyboard shortcuts (customizable)
let shortcuts = {
  again: '1',
  good: '2',
  easy: '3'
};

// DOM Elements
const elements = {
  // Views
  dashboardView: document.getElementById('dashboard-view'),
  listView: document.getElementById('list-view'),
  studyView: document.getElementById('study-view'),
  studyActive: document.getElementById('study-active'),
  studyEmpty: document.getElementById('study-empty'),

  // Dashboard
  categoryList: document.getElementById('category-list'),
  globalDueCount: document.getElementById('global-due-count'),
  btnAllDue: document.getElementById('btn-all-due'),
  btnOpenAnalysis: document.getElementById('btn-open-analysis'),
  btnRandomMode: document.getElementById('btn-random-mode'),
  chkExcludeNew: document.getElementById('chk-exclude-new'),

  // List View
  listCategoryTitle: document.getElementById('list-category-title'),
  listContent: document.getElementById('list-content'),
  backToDashboardList: document.getElementById('back-to-dashboard-list'),

  // Study View
  backToDashboard: document.getElementById('back-to-dashboard'),
  progressContainer: document.getElementById('session-progress-container'),
  progressBar: document.getElementById('session-progress-bar'),
  progressText: document.getElementById('session-progress-text'),
  remainingText: document.getElementById('session-remaining-text'),
  cardCategoryLabel: document.getElementById('card-category-label'),
  cardQuestion: document.getElementById('card-question'),
  userInput: document.getElementById('user-input'),
  feedbackMessage: document.getElementById('feedback-message'),
  solutionDisplay: document.getElementById('solution-display'),
  btnSubmit: document.getElementById('btn-submit'),
  ratingControls: document.getElementById('rating-controls'),
  btnFinishSession: document.getElementById('btn-finish-session'),
  flashcard: document.querySelector('.flashcard'),

  // Settings Modal
  btnOpenSettings: document.getElementById('btn-open-settings'),
  settingsModal: document.getElementById('settings-modal'),
  btnCloseSettingsModal: document.getElementById('btn-close-settings-modal'),
  btnSaveSettings: document.getElementById('btn-save-settings'),
  keyBadgeAgain: document.getElementById('key-badge-again'),
  keyBadgeGood: document.getElementById('key-badge-good'),
  keyBadgeEasy: document.getElementById('key-badge-easy'),
  btnChangeAgain: document.getElementById('btn-change-again'),
  btnChangeGood: document.getElementById('btn-change-good'),
  btnChangeEasy: document.getElementById('btn-change-easy'),

  // Random Mode Modal
  randomModal: document.getElementById('random-modal'),
  btnCloseRandomModal: document.getElementById('btn-close-random-modal'),
  btnCancelRandom: document.getElementById('btn-cancel-random'),
  btnStartRandomSession: document.getElementById('btn-start-random-session'),
  randomCategoryList: document.getElementById('random-category-list'),
  chkStudyAllCards: document.getElementById('chk-study-all-cards'),
  btnSelectAll: document.getElementById('btn-select-all'),
  btnDeselectAll: document.getElementById('btn-deselect-all'),

  // Analysis View
  analysisView: document.getElementById('analysis-view'),
  backToDashboardAnalysis: document.getElementById('back-to-dashboard-analysis'),
  statCardsStudied: document.getElementById('stat-cards-studied'),
  statAccuracy: document.getElementById('stat-accuracy'),
  statStruggling: document.getElementById('stat-struggling'),
  statMastered: document.getElementById('stat-mastered'),
  strugglingWordsContent: document.getElementById('struggling-words-content'),
  categoryDifficultyContent: document.getElementById('category-difficulty-content')
};

/**
 * Initialize the application
 */
async function init() {
  // Load data
  const appData = await initializeAppData(vocabularyData);
  initState(appData);

  // Initialize TTS and typing sounds
  initTTS();
  initTypingSounds(elements.userInput);

  // Update shortcut display
  updateShortcutDisplay();

  // Render dashboard
  renderDashboard();

  // Setup event listeners
  setupEventListeners();

  console.log('German Anki initialized with', Object.keys(appData).length, 'cards');
}

/**
 * Render the dashboard with category cards
 */
function renderDashboard() {
  const appData = getAppData();
  const categoryStats = getCategoryStats(appData);
  const now = Date.now();

  elements.categoryList.innerHTML = '';
  let globalDue = 0;

  Object.entries(categoryStats).forEach(([catName, stats]) => {
    globalDue += stats.dueCount;

    const el = document.createElement('div');
    el.className = 'category-card';
    el.innerHTML = `
            <div class="card-header">
                <div class="cat-title">${catName}</div>
                <button class="btn-list-icon" title="View List" data-category="${catName}">📋</button>
            </div>
            <div>
                <div class="cat-stats">${stats.dueCount} due • ${stats.total} total</div>
                <div class="progress-container">
                    <div class="progress-bar" style="width: ${stats.progress}%"></div>
                </div>
            </div>
        `;

    // Click category card to start study
    el.addEventListener('click', (e) => {
      if (e.target.classList.contains('btn-list-icon')) return;
      handleStartSession(catName);
    });

    // Click list icon to open list view
    el.querySelector('.btn-list-icon').addEventListener('click', (e) => {
      e.stopPropagation();
      handleOpenListView(catName);
    });

    elements.categoryList.appendChild(el);
  });

  elements.globalDueCount.textContent = globalDue;
}

/**
 * Start a study session
 * @param {string|string[]|null} category - Single category, array of categories, or null for all
 * @param {boolean} ignoreDue - If true, include all cards regardless of due date
 * @param {boolean} excludeNew - If true, exclude cards with interval 0 (never reviewed)
 */
function handleStartSession(category = null, ignoreDue = false, excludeNew = false) {
  playSound('click');
  startSession(category, ignoreDue, excludeNew);

  showView('study');
  updateProgressUI();
  showNextCard();
}

/**
 * Open list view for a category
 */
function handleOpenListView(category) {
  playSound('click');
  setCategoryFilter(category);

  showView('list');
  elements.listCategoryTitle.textContent = category;
  renderListView(category);
}

/**
 * Render the list view table
 */
function renderListView(category) {
  const appData = getAppData();
  const cards = Object.values(appData).filter(c => c.cat === category);
  cards.sort((a, b) => a.stats.nextReview - b.stats.nextReview);

  let tableHtml = `
        <table class="list-table">
            <thead>
                <tr><th>German</th><th>English</th><th>Due Status</th></tr>
            </thead>
            <tbody>
    `;

  cards.forEach(card => {
    const isDue = card.stats.nextReview <= Date.now();
    const dueClass = isDue ? 'status-due' : 'status-future';
    const dueText = getDueText(card.stats.nextReview);

    // Format detailed date/time for debugging
    const dateObj = new Date(card.stats.nextReview);
    const detailedDateStr = dateObj.toLocaleString(undefined, {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    tableHtml += `
            <tr>
                <td><strong>${card.de}</strong><br><small style="color:#666">${card.prep} ${card.case.substring(0, 3)}</small></td>
                <td>${card.en}</td>
                <td>
                    <span class="${dueClass}">${dueText}</span>
                    <span class="due-date-time">${detailedDateStr}</span>
                </td>
            </tr>
        `;
  });

  tableHtml += '</tbody></table>';
  elements.listContent.innerHTML = tableHtml;
}

/**
 * Show the next card in the study queue
 */
function showNextCard() {
  const card = getCurrentCard();

  if (!card) {
    elements.studyActive.style.display = 'none';
    elements.studyEmpty.style.display = 'block';
    elements.progressContainer.classList.remove('active');
    return;
  }

  elements.studyActive.style.display = 'block';
  elements.studyEmpty.style.display = 'none';

  // Reset UI
  elements.userInput.value = '';
  elements.userInput.disabled = false;
  elements.feedbackMessage.className = 'feedback-msg';
  elements.solutionDisplay.style.display = 'none';
  elements.btnSubmit.style.display = 'inline-block';
  elements.ratingControls.classList.remove('enabled');

  // Display card
  elements.cardCategoryLabel.textContent = card.cat.split(' ')[1] || card.cat;
  elements.cardQuestion.textContent = card.en;
  elements.userInput.focus();
}

/**
 * Update the progress bar UI
 */
function updateProgressUI() {
  const { count, total, remaining, percentage } = getSessionProgress();

  if (total === 0) {
    elements.progressContainer.classList.remove('active');
  } else {
    elements.progressContainer.classList.add('active');
    elements.progressBar.style.width = `${percentage}%`;
    elements.progressText.textContent = `${count} / ${total} Done`;
    elements.remainingText.textContent = `${remaining} Remaining`;
  }
}

/**
 * Check the user's answer
 */
function checkAnswer() {
  if (isAnswerRevealed()) return;

  const input = elements.userInput.value.trim().toLowerCase();
  if (!input) return;

  setAnswerRevealed(true);

  const card = getCurrentCard();
  const correctVerb = card.de.toLowerCase();
  const correctPrep = card.prep.toLowerCase();
  const targetCase = card.case.toLowerCase();

  const userParts = input.split(/\s+/);

  // Check verb (including reflexive verbs)
  const correctVerbParts = correctVerb.split(/\s+/);
  const hasVerb = correctVerbParts.every(part => userParts.includes(part));

  const hasPrep = userParts.includes(correctPrep);

  let caseMatch = false;
  if (targetCase.startsWith('akk') && (input.includes('akk') || input.includes('acc'))) caseMatch = true;
  else if (targetCase.startsWith('dat') && input.includes('dat')) caseMatch = true;
  else if (targetCase.startsWith('gen') && input.includes('gen')) caseMatch = true;
  else if (targetCase.startsWith('nom') && input.includes('nom')) caseMatch = true;

  const isCorrect = hasVerb && hasPrep && caseMatch;

  // Track attempt statistics
  const appData = getAppData();
  card.stats.totalAttempts = (card.stats.totalAttempts || 0) + 1;
  if (!isCorrect) {
    card.stats.wrongCount = (card.stats.wrongCount || 0) + 1;
  }
  saveAppData(appData);

  if (isCorrect) {
    playSound('success');
    elements.feedbackMessage.innerHTML = `<span style="font-size:1.2rem">✓ Correct!</span>`;
    elements.feedbackMessage.classList.add('visible', 'feedback-correct');
    elements.btnSubmit.style.display = 'none';
    elements.userInput.disabled = true;

    // Show solution with example sentence on correct answer too
    let solutionHtml = `<div>${card.de} + ${card.prep} + ${card.case}</div>`;

    if (card.exSentenceDE && card.exSentenceDE.length > 0) {
      solutionHtml += `
                <div class="example-sentence fade-in-text">
                    <div class="ex-de">${card.exSentenceDE}</div>
                    <div class="ex-en">${card.exSentenceEN}</div>
                </div>
            `;
      // Speak the German sentence (uses pre-computed audio if available)
      speakGerman(card.exSentenceDE, null, card.id);
    }

    elements.solutionDisplay.innerHTML = solutionHtml;
    elements.solutionDisplay.style.display = 'block';

    enableRating(true);
  } else {
    playSound('error');
    elements.flashcard.classList.add('shake');
    setTimeout(() => elements.flashcard.classList.remove('shake'), 500);

    elements.feedbackMessage.textContent = 'Incorrect. See solution.';
    elements.feedbackMessage.classList.add('visible', 'feedback-wrong');

    // Show solution with example sentence
    let solutionHtml = `<div>${card.de} + ${card.prep} + ${card.case}</div>`;

    if (card.exSentenceDE && card.exSentenceDE.length > 0) {
      solutionHtml += `
                <div class="example-sentence">
                    <div class="ex-de">${card.exSentenceDE}</div>
                    <div class="ex-en">${card.exSentenceEN}</div>
                </div>
            `;
      // Speak the German sentence (uses pre-computed audio if available)
      speakGerman(card.exSentenceDE, null, card.id);
    }

    elements.solutionDisplay.innerHTML = solutionHtml;
    elements.solutionDisplay.style.display = 'block';
    elements.btnSubmit.style.display = 'none';
    elements.userInput.disabled = true;
    enableRating(false);
  }
}

/**
 * Enable rating buttons after answer check
 */
function enableRating(wasCorrect) {
  elements.ratingControls.classList.add('enabled');

  const againBtn = document.querySelector('.btn-again');
  const goodBtn = document.querySelector('.btn-good');
  const easyBtn = document.querySelector('.btn-easy');

  if (wasCorrect) {
    againBtn.style.opacity = '0.5';
    goodBtn.style.opacity = '1';
    easyBtn.style.opacity = '1';
  } else {
    againBtn.style.opacity = '1';
    goodBtn.style.opacity = '0.5';
    easyBtn.style.opacity = '0.5';
  }
}

/**
 * Process rating and move to next card
 */
async function processRating(quality) {
  playSound('click');

  const card = getCurrentCard();
  const appData = getAppData();

  // Calculate new review schedule
  const newStats = calculateNextReview(card.stats, quality);
  await updateCardStats(appData, card.id, newStats);
  updateAppData(appData);

  // Update session progress
  if (quality !== 1) {
    incrementSessionCount();
    updateProgressUI();
    nextCard();
  } else {
    requeueCurrentCard();
  }

  setAnswerRevealed(false);
  showNextCard();
}

/**
 * Show a specific view
 */
function showView(viewName) {
  elements.dashboardView.classList.remove('active');
  elements.listView.classList.remove('active');
  elements.studyView.classList.remove('active');
  elements.analysisView.classList.remove('active');

  if (viewName === 'dashboard') {
    elements.dashboardView.classList.add('active');
    renderDashboard();
  } else if (viewName === 'list') {
    elements.listView.classList.add('active');
  } else if (viewName === 'study') {
    elements.studyView.classList.add('active');
  } else if (viewName === 'analysis') {
    elements.analysisView.classList.add('active');
    renderAnalysisView();
  }
}

/**
 * Render the analysis view with statistics
 */
function renderAnalysisView() {
  const appData = getAppData();

  // Overall stats
  const stats = getOverallStats(appData);
  elements.statCardsStudied.textContent = stats.cardsStudied;
  elements.statAccuracy.textContent = `${stats.accuracy}%`;
  elements.statStruggling.textContent = stats.strugglingCount;
  elements.statMastered.textContent = stats.masteredCount;

  // Struggling words table
  const problematicCards = getProblematicCards(appData, { limit: 15 });

  if (problematicCards.length === 0) {
    elements.strugglingWordsContent.innerHTML = `
      <div class="empty-analysis">
        <p>📚 No struggling words yet!</p>
        <p style="margin-top: 10px; font-size: 0.85rem;">Complete some study sessions to see your problem areas.</p>
      </div>
    `;
  } else {
    let tableHtml = `
      <table class="analysis-table">
        <thead>
          <tr>
            <th>Word</th>
            <th>Wrong</th>
            <th>Error Rate</th>
          </tr>
        </thead>
        <tbody>
    `;

    problematicCards.forEach(card => {
      const errorRateClass = card.errorRate > 50 ? 'high' : card.errorRate > 25 ? 'medium' : 'low';
      tableHtml += `
        <tr>
          <td>
            <div class="word-de">${card.de} + ${card.prep}</div>
            <div class="word-en">${card.en}</div>
          </td>
          <td>${card.stats.wrongCount || 0}</td>
          <td><span class="error-rate ${errorRateClass}">${Math.round(card.errorRate)}%</span></td>
        </tr>
      `;
    });

    tableHtml += '</tbody></table>';
    elements.strugglingWordsContent.innerHTML = tableHtml;
  }

  // Category difficulty table
  const categoryDiff = getCategoryDifficulty(appData);
  const categoriesWithData = categoryDiff.filter(c => c.totalAttempts > 0);

  if (categoriesWithData.length === 0) {
    elements.categoryDifficultyContent.innerHTML = `
      <div class="empty-analysis">
        <p>No category data yet.</p>
      </div>
    `;
  } else {
    let catTableHtml = `
      <table class="analysis-table">
        <thead>
          <tr>
            <th>Category</th>
            <th>Cards</th>
            <th>Error Rate</th>
          </tr>
        </thead>
        <tbody>
    `;

    categoriesWithData.forEach(cat => {
      const errorRateClass = cat.errorRate > 50 ? 'high' : cat.errorRate > 25 ? 'medium' : 'low';
      catTableHtml += `
        <tr>
          <td>${cat.name}</td>
          <td>${cat.cardsWithErrors} / ${cat.cardCount}</td>
          <td><span class="error-rate ${errorRateClass}">${cat.errorRate}%</span></td>
        </tr>
      `;
    });

    catTableHtml += '</tbody></table>';
    elements.categoryDifficultyContent.innerHTML = catTableHtml;
  }
}

/**
 * Handle back to dashboard
 */
function handleBackToDashboard() {
  resetToDashboard();
  showView('dashboard');
}

/**
 * Setup all event listeners
 */
function setupEventListeners() {
  // Dashboard - Review All Due (with exclude new option)
  elements.btnAllDue.addEventListener('click', () => {
    const excludeNew = elements.chkExcludeNew.checked;
    handleStartSession(null, false, excludeNew);
  });

  // Analysis Button
  elements.btnOpenAnalysis.addEventListener('click', () => {
    playSound('click');
    showView('analysis');
  });
  elements.backToDashboardAnalysis.addEventListener('click', handleBackToDashboard);

  // Random Mode Button
  elements.btnRandomMode.addEventListener('click', openRandomModeModal);

  // Navigation
  elements.backToDashboard.addEventListener('click', handleBackToDashboard);
  elements.backToDashboardList.addEventListener('click', handleBackToDashboard);
  elements.btnFinishSession.addEventListener('click', handleBackToDashboard);

  // Study - Input keydown (Enter to check, Enter again for Good)
  elements.userInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if (isAnswerRevealed()) {
        // Enter again = Good rating
        processRating(3);
      } else {
        checkAnswer();
      }
    }
  });
  elements.btnSubmit.addEventListener('click', checkAnswer);

  // Rating buttons
  document.querySelectorAll('.btn-rate').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const rating = parseInt(e.target.closest('.btn-rate').dataset.rating);
      processRating(rating);
    });
  });

  // Keyboard shortcuts for ratings (customizable)
  document.addEventListener('keydown', (e) => {
    // Skip if typing in input/textarea
    if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
      return;
    }

    const isStudyActive = elements.studyView.classList.contains('active');
    if (isStudyActive && isAnswerRevealed()) {
      if (e.key === shortcuts.again) {
        e.preventDefault();
        processRating(1);
      } else if (e.key === shortcuts.good) {
        e.preventDefault();
        processRating(3);
      } else if (e.key === shortcuts.easy) {
        e.preventDefault();
        processRating(4);
      }
    }
  });

  // Settings Modal
  elements.btnOpenSettings.addEventListener('click', openSettingsModal);
  elements.btnCloseSettingsModal.addEventListener('click', closeSettingsModal);
  elements.btnSaveSettings.addEventListener('click', closeSettingsModal);
  elements.btnChangeAgain.addEventListener('click', () => startRecording('again'));
  elements.btnChangeGood.addEventListener('click', () => startRecording('good'));
  elements.btnChangeEasy.addEventListener('click', () => startRecording('easy'));

  // Random Mode Modal
  elements.btnCloseRandomModal.addEventListener('click', closeRandomModeModal);
  elements.btnCancelRandom.addEventListener('click', closeRandomModeModal);
  elements.btnStartRandomSession.addEventListener('click', startRandomSession);
  elements.btnSelectAll.addEventListener('click', () => {
    document.querySelectorAll('#random-category-list input[type="checkbox"]').forEach(cb => cb.checked = true);
  });
  elements.btnDeselectAll.addEventListener('click', () => {
    document.querySelectorAll('#random-category-list input[type="checkbox"]').forEach(cb => cb.checked = false);
  });
}

// --- SETTINGS MODAL FUNCTIONS ---
function openSettingsModal() {
  playSound('click');
  elements.settingsModal.classList.add('active');
}

function closeSettingsModal() {
  elements.settingsModal.classList.remove('active');
  stopRecording();
  document.querySelectorAll('.btn-change-key').forEach(b => {
    b.classList.remove('recording');
    b.innerText = 'Change';
  });
}

let keyRecordingListener = null;

function stopRecording() {
  if (keyRecordingListener) {
    window.removeEventListener('keydown', keyRecordingListener);
    keyRecordingListener = null;
  }
}

function startRecording(action) {
  stopRecording();

  // Reset all buttons
  document.querySelectorAll('.btn-change-key').forEach(b => {
    b.classList.remove('recording');
    b.innerText = 'Change';
  });

  const btn = document.getElementById(`btn-change-${action}`);
  btn.classList.add('recording');
  btn.innerText = 'Press Key...';

  keyRecordingListener = (e) => {
    if (e.key === 'Escape') {
      closeSettingsModal();
      stopRecording();
      return;
    }

    // Store the new shortcut
    shortcuts[action] = e.key;
    updateShortcutDisplay();

    // Reset button state
    btn.classList.remove('recording');
    btn.innerText = 'Change';
    stopRecording();
  };

  window.addEventListener('keydown', keyRecordingListener);
}

function updateShortcutDisplay() {
  // Update badge displays
  elements.keyBadgeAgain.textContent = shortcuts.again;
  elements.keyBadgeGood.textContent = shortcuts.good;
  elements.keyBadgeEasy.textContent = shortcuts.easy;

  // Update button hints
  document.querySelectorAll('.key-ref-again').forEach(el => el.textContent = shortcuts.again);
  document.querySelectorAll('.key-ref-good').forEach(el => el.textContent = shortcuts.good);
  document.querySelectorAll('.key-ref-easy').forEach(el => el.textContent = shortcuts.easy);
}

// --- RANDOM MODE MODAL FUNCTIONS ---
function openRandomModeModal() {
  playSound('click');
  const list = elements.randomCategoryList;
  list.innerHTML = '';

  const appData = getAppData();
  const categories = [...new Set(Object.values(appData).map(c => c.cat))].sort();

  categories.forEach(cat => {
    const item = document.createElement('label');
    item.className = 'checkbox-item';
    item.innerHTML = `
      <input type="checkbox" value="${cat}" checked>
      <span class="checkbox-label">${cat}</span>
    `;
    list.appendChild(item);
  });

  elements.randomModal.classList.add('active');
}

function closeRandomModeModal() {
  elements.randomModal.classList.remove('active');
}

function startRandomSession() {
  const checkboxes = document.querySelectorAll('#random-category-list input[type="checkbox"]');
  const selected = [];
  checkboxes.forEach(cb => {
    if (cb.checked) selected.push(cb.value);
  });

  if (selected.length === 0) {
    alert('Please select at least one category.');
    return;
  }

  // Check options
  const studyAll = elements.chkStudyAllCards.checked;
  const excludeNew = elements.chkExcludeNew.checked;

  closeRandomModeModal();
  handleStartSession(selected, studyAll, excludeNew);
}

// Initialize app
init();

