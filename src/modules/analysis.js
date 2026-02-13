/**
 * Analysis Module
 * Functions for analyzing learning progress and identifying problem areas
 */

/**
 * Get cards sorted by difficulty (most problematic first)
 * @param {Object} appData - All card data
 * @param {Object} options - Options for filtering
 * @param {number} options.minAttempts - Minimum attempts to include (default: 1)
 * @param {number} options.limit - Max cards to return (default: 20)
 * @param {string} options.sortBy - 'wrongCount' or 'errorRate' (default: 'wrongCount')
 * @returns {Array} Sorted array of problematic cards
 */
export function getProblematicCards(appData, options = {}) {
    const { minAttempts = 1, limit = 20, sortBy = 'wrongCount' } = options;

    const cards = Object.values(appData)
        .filter(card => (card.stats.totalAttempts || 0) >= minAttempts && (card.stats.wrongCount || 0) > 0)
        .map(card => ({
            ...card,
            errorRate: card.stats.totalAttempts > 0
                ? (card.stats.wrongCount / card.stats.totalAttempts) * 100
                : 0
        }));

    // Sort by selected criteria
    if (sortBy === 'errorRate') {
        cards.sort((a, b) => b.errorRate - a.errorRate);
    } else {
        cards.sort((a, b) => (b.stats.wrongCount || 0) - (a.stats.wrongCount || 0));
    }

    return cards.slice(0, limit);
}

/**
 * Get overall statistics
 * @param {Object} appData - All card data
 * @returns {Object} Overall stats
 */
export function getOverallStats(appData) {
    const cards = Object.values(appData);
    let totalAttempts = 0;
    let totalWrong = 0;
    let cardsWithAttempts = 0;
    let masteredCount = 0;
    let strugglingCount = 0;

    cards.forEach(card => {
        const attempts = card.stats.totalAttempts || 0;
        const wrong = card.stats.wrongCount || 0;

        totalAttempts += attempts;
        totalWrong += wrong;

        if (attempts > 0) {
            cardsWithAttempts++;
            const errorRate = wrong / attempts;
            if (errorRate > 0.5) strugglingCount++;
        }

        if (card.stats.interval >= 21) masteredCount++;
    });

    return {
        totalCards: cards.length,
        cardsStudied: cardsWithAttempts,
        totalAttempts,
        totalWrong,
        totalCorrect: totalAttempts - totalWrong,
        accuracy: totalAttempts > 0 ? Math.round(((totalAttempts - totalWrong) / totalAttempts) * 100) : 0,
        masteredCount,
        strugglingCount
    };
}

/**
 * Get per-category difficulty statistics
 * @param {Object} appData - All card data
 * @returns {Array} Categories sorted by average error rate
 */
export function getCategoryDifficulty(appData) {
    const categories = {};

    Object.values(appData).forEach(card => {
        if (!categories[card.cat]) {
            categories[card.cat] = {
                name: card.cat,
                totalAttempts: 0,
                totalWrong: 0,
                cardCount: 0,
                cardsWithErrors: 0
            };
        }

        const cat = categories[card.cat];
        cat.cardCount++;
        cat.totalAttempts += card.stats.totalAttempts || 0;
        cat.totalWrong += card.stats.wrongCount || 0;
        if ((card.stats.wrongCount || 0) > 0) cat.cardsWithErrors++;
    });

    // Calculate error rates and sort
    return Object.values(categories)
        .map(cat => ({
            ...cat,
            errorRate: cat.totalAttempts > 0
                ? Math.round((cat.totalWrong / cat.totalAttempts) * 100)
                : 0
        }))
        .sort((a, b) => b.errorRate - a.errorRate);
}
