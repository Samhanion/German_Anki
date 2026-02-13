/**
 * Firebase Authentication Module
 * Handles user authentication with Email/Password and Google Sign-In
 */

import { initializeApp, getApps } from 'firebase/app';
import {
    getAuth,
    signInWithPopup,
    GoogleAuthProvider,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    updateProfile
} from 'firebase/auth';
import firebaseConfig from '../config/firebase.config.js';

// Initialize Firebase (only once)
let app;
let auth;

/**
 * Initialize Firebase app and auth
 * @returns {Object} { app, auth }
 */
export function initFirebase() {
    if (!getApps().length) {
        app = initializeApp(firebaseConfig);
    } else {
        app = getApps()[0];
    }
    auth = getAuth(app);
    return { app, auth };
}

/**
 * Get the current Firebase Auth instance
 * @returns {Auth}
 */
export function getAuthInstance() {
    if (!auth) initFirebase();
    return auth;
}

/**
 * Get the current user
 * @returns {User|null}
 */
export function getCurrentUser() {
    return getAuthInstance().currentUser;
}

/**
 * Check if user is logged in
 * @returns {boolean}
 */
export function isLoggedIn() {
    return !!getCurrentUser();
}

/**
 * Sign up with email and password
 * @param {string} email 
 * @param {string} password 
 * @param {string} displayName 
 * @returns {Promise<UserCredential>}
 */
export async function signUpWithEmail(email, password, displayName = '') {
    const auth = getAuthInstance();
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);

    if (displayName) {
        await updateProfile(userCredential.user, { displayName });
    }

    return userCredential;
}

/**
 * Sign in with email and password
 * @param {string} email 
 * @param {string} password 
 * @returns {Promise<UserCredential>}
 */
export async function signInWithEmail(email, password) {
    const auth = getAuthInstance();
    return signInWithEmailAndPassword(auth, email, password);
}

/**
 * Sign in with Google
 * @returns {Promise<UserCredential>}
 */
export async function signInWithGoogle() {
    const auth = getAuthInstance();
    const provider = new GoogleAuthProvider();
    provider.addScope('profile');
    provider.addScope('email');

    return signInWithPopup(auth, provider);
}

/**
 * Sign out the current user
 * @returns {Promise<void>}
 */
export async function logOut() {
    const auth = getAuthInstance();
    return signOut(auth);
}

/**
 * Subscribe to auth state changes
 * @param {Function} callback - Callback with (user) parameter
 * @returns {Function} Unsubscribe function
 */
export function onAuthChange(callback) {
    const auth = getAuthInstance();
    return onAuthStateChanged(auth, callback);
}

/**
 * Get user display info
 * @returns {Object|null} { uid, email, displayName, photoURL }
 */
export function getUserInfo() {
    const user = getCurrentUser();
    if (!user) return null;

    return {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email?.split('@')[0] || 'User',
        photoURL: user.photoURL
    };
}
