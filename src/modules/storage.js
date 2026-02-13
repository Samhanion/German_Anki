/**
 * Storage Module
 * Provides an abstraction layer for localStorage and Firebase Firestore
 */

import { createDefaultStats } from './srs.js';

const STORAGE_KEY = 'german_anki_srs_v1';

/**
 * @typedef {Object} StorageProvider
 * @property {function(): Promise<Object>} load - Load all data
 * @property {function(Object): Promise<void>} save - Save all data
 * @property {function(): boolean} isAuthenticated - Check if user is logged in
 */

/**
 * LocalStorage provider (default/fallback)
 */
export const localStorageProvider = {
    /**
     * Load data from localStorage
     * @returns {Promise<Object|null>}
     */
    async load() {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            return stored ? JSON.parse(stored) : null;
        } catch (e) {
            console.error('Error loading from localStorage:', e);
            return null;
        }
    },

    /**
     * Save data to localStorage
     * @param {Object} data
     */
    async save(data) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } catch (e) {
            console.error('Error saving to localStorage:', e);
        }
    },

    isAuthenticated() {
        return false;
    }
};

// Firestore module reference (lazy loaded)
let firestoreModule = null;

/**
 * Enable Firestore storage by providing the firestore module
 * @param {Object} module - The firestore module
 */
export function enableFirestore(module) {
    firestoreModule = module;
    activeProvider = module.firestoreProvider;
}

/**
 * Disable Firestore storage (fallback to localStorage)
 */
export function disableFirestore() {
    firestoreModule = null;
    activeProvider = localStorageProvider;
}

/**
 * Check if Firestore is enabled and authenticated
 * @returns {boolean}
 */
export function isCloudEnabled() {
    return firestoreModule && activeProvider.isAuthenticated();
}

// Active storage provider (can be swapped for Firebase)
let activeProvider = localStorageProvider;

/**
 * Set the active storage provider
 * @param {StorageProvider} provider
 */
export function setStorageProvider(provider) {
    activeProvider = provider;
}

/**
 * Get the active storage provider
 * @returns {StorageProvider}
 */
export function getStorageProvider() {
    return activeProvider;
}

/**
 * Initialize app data from vocabulary and stored progress
 * @param {Array} vocabularyData - Raw vocabulary items
 * @returns {Promise<Object>} Merged app data
 */
export async function initializeAppData(vocabularyData) {
    const stored = await activeProvider.load();
    const appData = {};
    let newCardsFound = false;

    vocabularyData.forEach(item => {
        if (stored && stored[item.id]) {
            // Use stored progress, but ensure new stats fields exist
            const storedStats = stored[item.id].stats;
            appData[item.id] = {
                ...item,
                stats: {
                    ...storedStats,
                    wrongCount: storedStats.wrongCount || 0,
                    totalAttempts: storedStats.totalAttempts || 0
                }
            };
        } else {
            // New card
            appData[item.id] = {
                ...item,
                stats: createDefaultStats()
            };
            newCardsFound = true;
        }
    });

    // Save if new cards were found
    if (newCardsFound) {
        await saveAppData(appData);
    }

    return appData;
}

/**
 * Save app data
 * @param {Object} appData
 */
export async function saveAppData(appData) {
    await activeProvider.save(appData);
}

/**
 * Update a single card's stats
 * @param {Object} appData - Full app data
 * @param {number} cardId - Card ID to update
 * @param {Object} newStats - New statistics
 * @returns {Promise<Object>} Updated app data
 */
export async function updateCardStats(appData, cardId, newStats) {
    appData[cardId].stats = newStats;
    await saveAppData(appData);
    return appData;
}

/**
 * Export data for backup
 * @param {Object} appData
 * @returns {string} JSON string of data
 */
export function exportData(appData) {
    return JSON.stringify(appData, null, 2);
}

/**
 * Import data from backup
 * @param {string} jsonData - JSON string to import
 * @returns {Promise<Object|null>} Imported data or null on error
 */
export async function importData(jsonData) {
    try {
        const data = JSON.parse(jsonData);
        await saveAppData(data);
        return data;
    } catch (e) {
        console.error('Error importing data:', e);
        return null;
    }
}
