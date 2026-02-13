/**
 * SM-2 Spaced Repetition Algorithm Module
 * Implements the SuperMemo 2 algorithm for optimal review scheduling
 */

/**
 * @typedef {Object} CardStats
 * @property {number} interval - Days until next review
 * @property {number} repetitions - Number of successful reviews
 * @property {number} efactor - Easiness factor (>= 1.3)
 * @property {number} nextReview - Timestamp of next review
 * @property {number} wrongCount - Total number of wrong answers
 * @property {number} totalAttempts - Total number of attempts
 */

/**
 * @typedef {Object} ReviewResult
 * @property {CardStats} stats - Updated card statistics
 */

/**
 * Calculate the next review date and update card statistics
 * @param {CardStats} stats - Current card statistics
 * @param {number} quality - Rating (1=Again, 3=Good, 4=Easy)
 * @returns {CardStats} Updated card statistics
 */
export function calculateNextReview(stats, quality) {
    const s = { ...stats };
    const msPerDay = 24 * 60 * 60 * 1000;

    if (quality < 3) {
        // Failed - reset progress
        s.repetitions = 0;
        s.interval = 1;
        s.nextReview = Date.now() + (60 * 1000); // 1 minute for "Again"
    } else {
        // Passed - increase interval
        if (s.repetitions === 0) {
            s.interval = 1;
        } else if (s.repetitions === 1) {
            s.interval = 6;
        } else {
            s.interval = Math.round(s.interval * s.efactor);
        }
        s.repetitions += 1;

        // Add some randomness to prevent clustering
        const randomFactor = 0.9 + Math.random() * 0.2;
        s.nextReview = Date.now() + (s.interval * msPerDay * randomFactor);
    }

    // Update easiness factor
    s.efactor = s.efactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
    if (s.efactor < 1.3) s.efactor = 1.3;

    return s;
}

/**
 * Create default stats for a new card
 * @returns {CardStats}
 */
export function createDefaultStats() {
    return {
        interval: 0,
        repetitions: 0,
        efactor: 2.5,
        nextReview: Date.now(),
        wrongCount: 0,
        totalAttempts: 0
    };
}

/**
 * Check if a card is due for review
 * @param {CardStats} stats - Card statistics
 * @returns {boolean}
 */
export function isDue(stats) {
    return stats.nextReview <= Date.now();
}

/**
 * Build a study queue from cards, optionally filtered by category
 * @param {Object} appData - All card data
 * @param {string|string[]|null} categoryFilter - Optional category to filter by (string, array, or null for all)
 * @param {boolean} ignoreDue - If true, include all cards regardless of due date
 * @param {boolean} excludeNew - If true, exclude cards with interval 0 (never reviewed)
 * @returns {Array} Shuffled array of cards
 */
export function buildStudyQueue(appData, categoryFilter = null, ignoreDue = false, excludeNew = false) {
    const now = Date.now();
    const queue = [];

    Object.values(appData).forEach(card => {
        // Category filter check
        let categoryMatch = true;
        if (categoryFilter) {
            if (Array.isArray(categoryFilter)) {
                categoryMatch = categoryFilter.includes(card.cat);
            } else {
                categoryMatch = card.cat === categoryFilter;
            }
        }
        if (!categoryMatch) return;

        // Due check (or ignore if ignoreDue is true)
        const isDueCheck = ignoreDue || card.stats.nextReview <= now;
        if (!isDueCheck) return;

        // Exclude new cards check (interval 0 means never successfully reviewed)
        if (excludeNew && card.stats.interval === 0) return;

        queue.push(card);
    });

    // Shuffle the queue (especially for random mode with multiple categories)
    return queue.sort(() => Math.random() - 0.5);
}

/**
 * Get count of due cards
 * @param {Object} appData - All card data
 * @param {string|null} categoryFilter - Optional category to filter by
 * @returns {number}
 */
export function getDueCount(appData, categoryFilter = null) {
    const now = Date.now();
    let count = 0;

    Object.values(appData).forEach(card => {
        if (categoryFilter && card.cat !== categoryFilter) return;
        if (card.stats.nextReview <= now) count++;
    });

    return count;
}

/**
 * Get a human-readable "due in" text
 * @param {number} timestamp - Review timestamp
 * @returns {string}
 */
export function getDueText(timestamp) {
    const now = Date.now();
    const diff = timestamp - now;

    if (diff < 0) return "Due Now";

    const diffDays = Math.ceil(diff / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    return `In ${diffDays} days`;
}

/**
 * Get categories with their statistics
 * @param {Object} appData - All card data
 * @returns {Object} Category stats keyed by category name
 */
export function getCategoryStats(appData) {
    const now = Date.now();
    const categories = {};

    Object.values(appData).forEach(card => {
        if (!categories[card.cat]) {
            categories[card.cat] = {
                cards: [],
                dueCount: 0,
                masteredCount: 0,
                total: 0
            };
        }

        const cat = categories[card.cat];
        cat.cards.push(card);
        cat.total++;

        if (card.stats.nextReview <= now) cat.dueCount++;
        if (card.stats.interval >= 21) cat.masteredCount++;
    });

    // Calculate progress percentages
    Object.values(categories).forEach(cat => {
        cat.progress = cat.total === 0 ? 0 : Math.round((cat.masteredCount / cat.total) * 100);
    });

    return categories;
}
