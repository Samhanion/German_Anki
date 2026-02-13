/**
 * Application State Management
 * Central state store for the flashcard application
 */

import { buildStudyQueue, getCategoryStats } from './srs.js';

/**
 * Application state
 */
const state = {
    appData: {},
    studyQueue: [],
    currentCard: null,
    currentCategoryFilter: null,
    isAnswerRevealed: false,
    sessionTotal: 0,
    sessionCount: 0,
    view: 'dashboard' // 'dashboard' | 'study' | 'list'
};

/**
 * State change listeners
 */
const listeners = new Set();

/**
 * Subscribe to state changes
 * @param {Function} listener
 * @returns {Function} Unsubscribe function
 */
export function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/**
 * Notify all listeners of state change
 */
function notifyListeners() {
    listeners.forEach(listener => listener(state));
}

/**
 * Get current state (read-only)
 * @returns {Object}
 */
export function getState() {
    return { ...state };
}

/**
 * Initialize state with app data
 * @param {Object} appData
 */
export function initState(appData) {
    state.appData = appData;
    notifyListeners();
}

/**
 * Get app data
 * @returns {Object}
 */
export function getAppData() {
    return state.appData;
}

/**
 * Update app data
 * @param {Object} appData
 */
export function updateAppData(appData) {
    state.appData = appData;
    notifyListeners();
}

/**
 * Set current view
 * @param {'dashboard' | 'study' | 'list'} view
 */
export function setView(view) {
    state.view = view;
    notifyListeners();
}

/**
 * Get current view
 * @returns {string}
 */
export function getView() {
    return state.view;
}

/**
 * Start a study session
 * @param {string|string[]|null} category - Optional category filter (string, array, or null for all)
 * @param {boolean} ignoreDue - If true, include all cards regardless of due date
 * @param {boolean} excludeNew - If true, exclude cards with interval 0 (never reviewed)
 */
export function startSession(category = null, ignoreDue = false, excludeNew = false) {
    state.currentCategoryFilter = category;
    state.studyQueue = buildStudyQueue(state.appData, category, ignoreDue, excludeNew);
    state.sessionTotal = state.studyQueue.length;
    state.sessionCount = 0;
    state.currentCard = state.studyQueue[0] || null;
    state.isAnswerRevealed = false;
    state.view = 'study';
    notifyListeners();
}

/**
 * Move to next card in queue
 */
export function nextCard() {
    if (state.studyQueue.length > 0) {
        state.studyQueue.shift();
    }
    state.currentCard = state.studyQueue[0] || null;
    state.isAnswerRevealed = false;
    notifyListeners();
}

/**
 * Push current card to back of queue (for "Again" rating)
 */
export function requeueCurrentCard() {
    if (state.studyQueue.length > 0 && state.studyQueue.length < 20) {
        state.studyQueue.push(state.studyQueue.shift());
    } else if (state.studyQueue.length > 0) {
        state.studyQueue.shift();
    }
    state.currentCard = state.studyQueue[0] || null;
    state.isAnswerRevealed = false;
    notifyListeners();
}

/**
 * Increment session count (for progress bar)
 */
export function incrementSessionCount() {
    state.sessionCount++;
    notifyListeners();
}

/**
 * Get current card
 * @returns {Object|null}
 */
export function getCurrentCard() {
    return state.currentCard;
}

/**
 * Get study queue
 * @returns {Array}
 */
export function getStudyQueue() {
    return state.studyQueue;
}

/**
 * Set answer revealed state
 * @param {boolean} revealed
 */
export function setAnswerRevealed(revealed) {
    state.isAnswerRevealed = revealed;
    notifyListeners();
}

/**
 * Check if answer is revealed
 * @returns {boolean}
 */
export function isAnswerRevealed() {
    return state.isAnswerRevealed;
}

/**
 * Get session progress
 * @returns {{count: number, total: number, remaining: number, percentage: number}}
 */
export function getSessionProgress() {
    return {
        count: state.sessionCount,
        total: state.sessionTotal,
        remaining: state.sessionTotal - state.sessionCount,
        percentage: state.sessionTotal > 0
            ? Math.round((state.sessionCount / state.sessionTotal) * 100)
            : 0
    };
}

/**
 * Set category filter for list view
 * @param {string} category
 */
export function setCategoryFilter(category) {
    state.currentCategoryFilter = category;
    state.view = 'list';
    notifyListeners();
}

/**
 * Get category filter
 * @returns {string|null}
 */
export function getCategoryFilter() {
    return state.currentCategoryFilter;
}

/**
 * Reset to dashboard
 */
export function resetToDashboard() {
    state.view = 'dashboard';
    state.currentCategoryFilter = null;
    state.studyQueue = [];
    state.currentCard = null;
    state.sessionTotal = 0;
    state.sessionCount = 0;
    notifyListeners();
}
