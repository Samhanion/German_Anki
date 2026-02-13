/**
 * Audio Feedback Module
 * Uses Web Audio API for sound effects
 */

let audioCtx = null;

/**
 * Initialize Audio Context (call on first user interaction)
 */
export function initAudio() {
    if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContext();
    }
    return audioCtx;
}

/**
 * Resume audio context if suspended (required after user interaction)
 */
export async function resumeAudio() {
    if (audioCtx && audioCtx.state === 'suspended') {
        await audioCtx.resume();
    }
}

/**
 * Play a sound effect
 * @param {'success' | 'error' | 'click'} type - Type of sound to play
 */
export function playSound(type) {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    switch (type) {
        case 'success':
            osc.type = 'sine';
            osc.frequency.setValueAtTime(500, now);
            osc.frequency.exponentialRampToValueAtTime(1000, now + 0.1);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
            osc.start();
            osc.stop(now + 0.3);
            break;

        case 'error':
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(150, now);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.linearRampToValueAtTime(0.01, now + 0.3);
            osc.start();
            osc.stop(now + 0.3);
            break;

        case 'click':
        default:
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(300, now);
            gain.gain.setValueAtTime(0.05, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            osc.start();
            osc.stop(now + 0.05);
            break;
    }
}

/**
 * Text-to-Speech functionality
 * Priority order:
 *   1. Pre-computed static audio files (/audio/{id}.wav) - instant playback
 *   2. Local Piper TTS server - high-quality, slight delay
 *   3. Browser speechSynthesis - always available fallback
 */

// Piper TTS Server configuration
const PIPER_TTS_URL = 'http://localhost:5050/tts';
let piperAvailable = null; // null = unknown, true = available, false = unavailable
let ttsVoices = [];
let currentAudio = null; // Track current playing audio for cancellation

/**
 * Check if Piper TTS server is available
 */
async function checkPiperAvailability() {
    if (piperAvailable !== null) return piperAvailable;

    try {
        const response = await fetch('http://localhost:5050/health', {
            method: 'GET',
            signal: AbortSignal.timeout(2000), // 2 second timeout
        });
        piperAvailable = response.ok;
        if (piperAvailable) {
            console.log('🎙️ Piper TTS server detected - available as fallback');
        }
    } catch (e) {
        piperAvailable = false;
        console.log('ℹ️ Piper TTS server not available');
    }

    return piperAvailable;
}

/**
 * Initialize TTS voices (browser fallback)
 */
export function initTTS() {
    // Check Piper availability in background
    checkPiperAvailability();

    return new Promise((resolve) => {
        ttsVoices = speechSynthesis.getVoices();

        if (ttsVoices.length > 0) {
            resolve(ttsVoices);
        } else {
            speechSynthesis.onvoiceschanged = () => {
                ttsVoices = speechSynthesis.getVoices();
                resolve(ttsVoices);
            };
        }
    });
}

/**
 * Play a pre-computed audio file by card ID
 * @param {number} cardId - The vocabulary card ID
 * @param {Function} [onEnd] - Callback when playback ends
 * @returns {Promise<HTMLAudioElement|null>} The audio element, or null if file not found
 */
async function speakWithPrecomputed(cardId, onEnd = null) {
    // Cancel any currently playing audio
    if (currentAudio) {
        currentAudio.pause();
        currentAudio = null;
    }

    // URL for Firebase Storage (replace bucket name if different)
    // Format: https://firebasestorage.googleapis.com/v0/b/[BUCKET_NAME]/o/[FOLDER]%2F[FILE]?alt=media
    const STORAGE_BUCKET = 'flic-chat.firebasestorage.app';
    const audioPath = `https://firebasestorage.googleapis.com/v0/b/${STORAGE_BUCKET}/o/audio%2F${cardId}.wav?alt=media`;

    return new Promise((resolve) => {
        const audio = new Audio(audioPath);
        currentAudio = audio;

        audio.onended = () => {
            currentAudio = null;
            if (onEnd) onEnd();
        };

        audio.onerror = () => {
            currentAudio = null;
            resolve(null); // Signal that pre-computed file was not found
        };

        audio.oncanplaythrough = () => {
            audio.play()
                .then(() => resolve(audio))
                .catch(() => {
                    currentAudio = null;
                    resolve(null);
                });
        };

        // If it takes too long, consider it unavailable
        setTimeout(() => {
            if (currentAudio === audio && audio.readyState < 3) {
                currentAudio = null;
                resolve(null);
            }
        }, 1000);
    });
}

/**
 * Speak text in German using Piper TTS server
 * @param {string} text - Text to speak
 * @param {Function} [onEnd] - Callback when speaking ends
 */
async function speakWithPiper(text, onEnd = null) {
    // Cancel any currently playing audio
    if (currentAudio) {
        currentAudio.pause();
        currentAudio = null;
    }

    try {
        const response = await fetch(PIPER_TTS_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, speed: 1.0 }),
        });

        if (!response.ok) throw new Error('TTS request failed');

        const audioBlob = await response.blob();
        const audioUrl = URL.createObjectURL(audioBlob);

        const audio = new Audio(audioUrl);
        currentAudio = audio;

        audio.onended = () => {
            URL.revokeObjectURL(audioUrl);
            currentAudio = null;
            if (onEnd) onEnd();
        };

        audio.onerror = () => {
            URL.revokeObjectURL(audioUrl);
            currentAudio = null;
            // Fallback to browser TTS on error
            speakWithBrowser(text, onEnd);
        };

        await audio.play();
        return audio;

    } catch (e) {
        console.warn('Piper TTS failed, falling back to browser TTS:', e.message);
        piperAvailable = false; // Mark as unavailable for future calls
        return speakWithBrowser(text, onEnd);
    }
}

/**
 * Speak text in German using browser speechSynthesis (fallback)
 * @param {string} text - Text to speak
 * @param {Function} [onEnd] - Callback when speaking ends
 */
function speakWithBrowser(text, onEnd = null) {
    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'de-DE';

    // Try to find a German voice
    const germanVoice = ttsVoices.find(v => v.lang.startsWith('de'));
    if (germanVoice) {
        utterance.voice = germanVoice;
    }

    utterance.rate = 0.9;
    utterance.pitch = 1;

    if (onEnd) {
        utterance.onend = onEnd;
    }

    speechSynthesis.speak(utterance);
    return utterance;
}

/**
 * Speak text in German
 * Priority: pre-computed file → Piper TTS server → browser TTS
 * @param {string} text - Text to speak
 * @param {Function} [onEnd] - Callback when speaking ends
 * @param {number} [cardId] - Optional card ID for pre-computed audio lookup
 */
export async function speakGerman(text, onEnd = null, cardId = null) {
    if (!text) return;

    // 1. Try pre-computed audio file (instant playback)
    if (cardId) {
        const audio = await speakWithPrecomputed(cardId, onEnd);
        if (audio) {
            return audio;
        }
        // Pre-computed file not found, fall through to next option
    }

    // 2. Try Piper TTS server
    const usePiper = await checkPiperAvailability();
    if (usePiper) {
        return speakWithPiper(text, onEnd);
    }

    // 3. Fall back to browser TTS
    return speakWithBrowser(text, onEnd);
}

/**
 * Stop any currently playing TTS audio
 */
export function stopSpeaking() {
    // Stop Piper audio
    if (currentAudio) {
        currentAudio.pause();
        currentAudio = null;
    }
    // Stop browser TTS
    speechSynthesis.cancel();
}

/**
 * Typing sounds - uses actual key sound files
 */
const soundFiles = ['/sounds/key1.wav', '/sounds/key2.wav', '/sounds/key3.wav', '/sounds/key4.wav', '/sounds/key5.wav'];
let lastKeyIndex = -1;

/**
 * Get a random sound index (avoiding the same sound twice in a row)
 */
function getRandomIndex() {
    if (soundFiles.length === 1) return 0;

    let index;
    do {
        index = Math.floor(Math.random() * soundFiles.length);
    } while (index === lastKeyIndex);

    lastKeyIndex = index;
    return index;
}

/**
 * Play a randomized keyboard sound using actual wav files
 */
export function playKeySound() {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const index = getRandomIndex();
    const audio = new Audio(soundFiles[index]);

    // Volume variation for realism
    const volumeVariation = (Math.random() * 0.2) - 0.2;
    audio.volume = Math.min(Math.max(0.7 + volumeVariation, 0), 1);

    // Pitch variation for realism
    const pitchVariation = (Math.random() * 0.1) + 0.95;
    audio.playbackRate = pitchVariation;

    audio.currentTime = 0;
    audio.play().catch(err => console.log('Browser blocked audio until user interacts.', err));
}

/**
 * Initialize typing sounds for an input element
 * @param {HTMLInputElement} inputElement - The input element to attach sounds to
 */
export function initTypingSounds(inputElement) {
    if (!inputElement) return;

    inputElement.addEventListener('keydown', (event) => {
        // Play sound for character keys, backspace, and delete
        if (
            event.key.length === 1 ||
            event.key === 'Backspace' ||
            event.key === 'Delete'
        ) {
            playKeySound();
        }
    });
}
