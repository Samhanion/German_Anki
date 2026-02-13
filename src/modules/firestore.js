/**
 * Firestore Storage Provider
 * Syncs user progress with Firebase Firestore
 */

import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    serverTimestamp
} from 'firebase/firestore';
import { initFirebase, getCurrentUser, onAuthChange } from './auth.js';
import { createDefaultStats } from './srs.js';

let db = null;

/**
 * Initialize Firestore
 * @returns {Firestore}
 */
export function initFirestore() {
    if (!db) {
        const { app } = initFirebase();
        db = getFirestore(app);
    }
    return db;
}

/**
 * Get user document reference
 * @param {string} userId 
 * @returns {DocumentReference}
 */
function getUserDocRef(userId) {
    return doc(initFirestore(), 'users', userId);
}

/**
 * Firestore storage provider
 */
export const firestoreProvider = {
    /**
     * Load user progress from Firestore
     * @returns {Promise<Object|null>}
     */
    async load() {
        const user = getCurrentUser();
        if (!user) return null;

        try {
            const userDoc = await getDoc(getUserDocRef(user.uid));

            if (userDoc.exists()) {
                const data = userDoc.data();
                return data.progress || null;
            }

            return null;
        } catch (error) {
            console.error('Error loading from Firestore:', error);
            return null;
        }
    },

    /**
     * Save user progress to Firestore
     * @param {Object} data - App data to save
     * @returns {Promise<void>}
     */
    async save(data) {
        const user = getCurrentUser();
        if (!user) return;

        try {
            await setDoc(getUserDocRef(user.uid), {
                progress: data,
                lastUpdated: serverTimestamp(),
                email: user.email
            }, { merge: true });
        } catch (error) {
            console.error('Error saving to Firestore:', error);
            throw error;
        }
    },

    /**
     * Check if user is authenticated
     * @returns {boolean}
     */
    isAuthenticated() {
        return !!getCurrentUser();
    }
};

/**
 * Merge local data with cloud data (local takes priority for conflicts)
 * @param {Object} localData - Local app data
 * @param {Object} cloudData - Cloud app data
 * @returns {Object} Merged data
 */
export function mergeData(localData, cloudData) {
    if (!cloudData) return localData;
    if (!localData) return cloudData;

    const merged = { ...cloudData };

    // For each local card, use local if more recently updated
    Object.entries(localData).forEach(([id, card]) => {
        if (!merged[id]) {
            // Card doesn't exist in cloud, add it
            merged[id] = card;
        } else {
            // Both exist - use the one with later nextReview (more progress)
            if (card.stats.nextReview > merged[id].stats.nextReview) {
                merged[id] = card;
            }
        }
    });

    return merged;
}

/**
 * Sync local storage with Firestore
 * @param {Object} localData - Current local app data
 * @param {Function} onDataUpdate - Callback when data is updated
 * @returns {Promise<Object>} Synced data
 */
export async function syncWithCloud(localData, onDataUpdate) {
    const cloudData = await firestoreProvider.load();

    if (!cloudData) {
        // First sync - upload local data
        await firestoreProvider.save(localData);
        return localData;
    }

    // Merge and save
    const mergedData = mergeData(localData, cloudData);
    await firestoreProvider.save(mergedData);

    if (onDataUpdate) {
        onDataUpdate(mergedData);
    }

    return mergedData;
}
