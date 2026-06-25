// offscreen.js
// Import the Transformers.js library from the local bundled file
import { pipeline, env } from './transformers.js';

// Optimize environment for Chrome Extension WebAssembly
env.allowLocalModels = false; // We are fetching the model from HuggingFace on first run
env.useBrowserCache = true;   // Caches the heavy ONNX model in IndexedDB automatically so it only downloads once!

let synthesizer = null;

async function loadWasmModel() {
    if (synthesizer) return synthesizer;
    
    // Xenova/speecht5_tts is an extremely capable, lightweight offline ONNX model
    console.log("Loading WASM TTS Model into WebGPU...");
    synthesizer = await pipeline('text-to-speech', 'Xenova/speecht5_tts', {
        quantized: true // Ensure it stays ultra-small for extension memory limits
    });
    return synthesizer;
}

// Generate Audio Blob from WASM and play it using the Web Audio API
async function synthesizeAndPlay(text) {
    const synth = await loadWasmModel();
    
    // The model uses predefined speaker embeddings to determine the voice profile. 
    // We use a default embedding tensor URL provided by the library.
    const speaker_embeddings = 'https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/speaker_embeddings.bin';
    
    console.log("Synthesizing Offline Audio via WebGPU/WASM...");
    const result = await synth(text, { speaker_embeddings });
    
    // Create an AudioContext to play the Float32Array raw audio
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const buffer = audioContext.createBuffer(1, result.audio.length, result.sampling_rate);
    buffer.copyToChannel(result.audio, 0);
    
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);
    source.start();
    
    return true;
}

// Listen for messages from background.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "generate_wasm_tts") {
        synthesizeAndPlay(request.text)
            .then(() => sendResponse({ success: true }))
            .catch((err) => {
                console.error("WASM Generation Failed:", err);
                sendResponse({ success: false, error: err.message });
            });
        return true; // Keep message channel open for async response
    }
});