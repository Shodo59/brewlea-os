// home.js - Sprint 11 (Voice Mapping & Settings Upgrades)
const CLOUDFLARE_ENDPOINT = "https://macromind.brewlea.workers.dev";
const audioSyncChannel = new BroadcastChannel('brewlea_audio_sync');
audioSyncChannel.onmessage = (event) => {
    if (event.data === 'pause_music') { const p = document.getElementById("zen-audio"); if (p) p.pause(); }
};

let currentCinemaTextToSave = null; 
let currentOTRData = []; 
let rsvpInterval = null;
let currentTextArray = [];
let rsvpWordIndex = 0;

function showToast(msg) {
    const toast = document.getElementById("toast-notification");
    toast.innerText = msg;
    toast.style.display = "block";
    setTimeout(() => toast.style.display = "none", 3000);
}

document.addEventListener("DOMContentLoaded", () => {
    initializeVibeEngine();
    renderTopSites();
    checkIncomingTempView();
    loadPreferences();
    renderLocalDatabaseLibrary(); 
    updateTelemetryWidget();
    setInterval(updateTelemetryWidget, 5000);

    const omniInput = document.getElementById("brewlea-omnibox");
    if (omniInput) {
        omniInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                const val = omniInput.value.trim();
                if (!val) return;
                if (val.match(/^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)*\/?$/i)) {
                    let targetUrl = !/^https?:\/\//i.test(val) ? 'https://' + val : val;
                    window.open(targetUrl, '_blank'); 
                    omniInput.value = ''; 
                } else executeMacroMindPrompt(val);
            }
        });
    }

    document.getElementById("btn-settings")?.addEventListener("click", () => document.getElementById("settings-modal").style.display = "flex");
    document.getElementById("btn-close-settings")?.addEventListener("click", () => document.getElementById("settings-modal").style.display = "none");

    document.getElementById("btn-back-dashboard")?.addEventListener("click", () => {
        window.speechSynthesis.cancel();
        chrome.runtime.sendMessage({ action: "stop_premium_tts" }); 
        stopRSVP();
        document.getElementById("reel-view").style.display = "none";
        document.getElementById("main-container").style.display = "flex";
        renderLocalDatabaseLibrary(); 
    });

    document.getElementById("btn-save-cinema")?.addEventListener("click", (e) => {
        if (!currentCinemaTextToSave) return;
        chrome.runtime.sendMessage({ action: "save_otr", data: currentCinemaTextToSave }, (res) => {
            if (res && res.success) { e.target.innerText = "✅ Saved!"; setTimeout(() => e.target.innerText = "📥 Save to OTR", 2000); }
        });
    });

    document.getElementById("rsvp-speed-slider")?.addEventListener("input", (e) => {
        document.getElementById("rsvp-wpm-display").innerText = `${e.target.value} WPM`;
        if (currentTextArray.length > 0) startRSVPFlashing(e.target.value);
    });
    
    document.getElementById("otr-list-container")?.addEventListener("click", (e) => {
        const playBtn = e.target.closest('.play-btn');
        const delBtn = e.target.closest('.delete-btn');
        if (playBtn) {
            const item = currentOTRData.find(i => i.id === playBtn.dataset.id);
            if (item) chrome.storage.local.get(['brewlea_primary_voice'], (pref) => launchCinema(item.text, item.url, pref.brewlea_primary_voice));
        }
        if (delBtn) chrome.runtime.sendMessage({ action: "delete_otr", id: delBtn.dataset.id }, () => renderLocalDatabaseLibrary());
    });

    // Premium UI Logic
    const btnDlVoice = document.getElementById("btn-dl-voice");
    const btnUpgradeHub = document.getElementById("btn-upgrade-hub");
    const voiceSelect = document.getElementById("premium-voice-select");

    if (btnUpgradeHub) {
        btnUpgradeHub.addEventListener("click", () => {
            btnUpgradeHub.innerText = "Processing...";
            setTimeout(() => {
                chrome.storage.local.set({ brewlea_is_premium: true });
                btnUpgradeHub.style.display = "none";
                document.getElementById("badge-pro").style.display = "inline-block";
                btnDlVoice.classList.add("active");
                showToast("✅ Premium Activated. Voices Unlocked.");
            }, 1000);
        });
    }

    if (btnDlVoice && voiceSelect) {
        btnDlVoice.addEventListener("click", () => {
            chrome.storage.local.get(['brewlea_is_premium'], (res) => {
                if (!res.brewlea_is_premium) { showToast("Requires Active Premium Subscription."); return; }
                const sel = voiceSelect.value;
                btnDlVoice.innerText = `Fetching ${sel.toUpperCase()} Matrix...`;
                document.getElementById("dl-progress-container").style.display = "block";
                
                let p = 0;
                let intv = setInterval(() => {
                    p += 15; document.getElementById("dl-progress-fill").style.width = `${p}%`;
                    if (p >= 100) {
                        clearInterval(intv);
                        chrome.runtime.sendMessage({ action: "save_voice_pack", data: { regionId: sel, buffer: new ArrayBuffer(10), status: "ready" } }, (response) => {
                            chrome.storage.local.set({ brewlea_primary_voice: sel, brewlea_premium_voice_downloaded: sel });
                            btnDlVoice.innerText = "✅ Matrix Vaulted (IndexedDB)";
                            showToast(`Voice Engine Updated.`);
                            setTimeout(() => document.getElementById("dl-progress-container").style.display = "none", 1500);
                        });
                    }
                }, 300);
            });
        });
    }
});

function updateTelemetryWidget() {
    chrome.storage.local.get(['brewlea_data_saved_today', 'brewlea_data_saved_total', 'brewlea_last_saved_date'], (data) => {
        let todayStr = new Date().toLocaleDateString();
        let savedToday = data.brewlea_last_saved_date === todayStr ? (data.brewlea_data_saved_today || 0) : 0;
        let savedTotal = data.brewlea_data_saved_total || 0;
        const elToday = document.getElementById("tel-today");
        const elTotal = document.getElementById("tel-total");
        if (elToday) elToday.innerText = `${savedToday.toFixed(1)} MB`;
        if (elTotal) elTotal.innerText = `${savedTotal.toFixed(1)} MB`;
    });
}

function renderTopSites() {
    if (chrome.topSites) {
        chrome.topSites.get((sites) => {
            const container = document.getElementById("top-sites-container");
            if (!container) return;
            container.innerHTML = "";
            sites.slice(0, 5).forEach(site => { container.innerHTML += `<a href="${site.url}" target="_blank" class="top-site-card">🌍 ${site.title.substring(0, 20)}</a>`; });
        });
    }
}

function initializeVibeEngine() {
    const bgImages = ['image1.jpg', 'image2.jpg', 'image3.jpg'];
    const vibeTracks = ['vibe1.mp3', 'vibe2.mp3', 'vibe3.mp3'];
    document.body.style.backgroundImage = `url('${chrome.runtime.getURL('images/' + bgImages[Math.floor(Math.random() * bgImages.length)])}')`;
    document.body.style.backgroundSize = "cover";
    document.body.style.backgroundPosition = "center";
    
    const audioPlayer = document.getElementById("zen-audio");
    if (audioPlayer) {
        audioPlayer.src = chrome.runtime.getURL(`audio/${vibeTracks[Math.floor(Math.random() * vibeTracks.length)]}`);
        audioPlayer.volume = 0.15;
        chrome.storage.local.get(['brewlea_music_enabled'], (res) => { 
            if (res.brewlea_music_enabled !== false) { audioSyncChannel.postMessage('pause_music'); audioPlayer.play().catch(()=>{}); }
        });
    }

    fetch(`${CLOUDFLARE_ENDPOINT}/config`).then(res => res.json()).then(data => {
        if (data.quote) document.getElementById("daily-quote-container").innerHTML = `<div style="color: #cbd5e1; font-size: 15px; font-style: italic; text-shadow: 0 2px 4px rgba(0,0,0,0.8);">"${data.quote.text}"<br><span style="font-size: 12px; color: #94a3b8; display:block; margin-top:5px;">— ${data.quote.author}</span></div>`;
    }).catch(() => {});
}

function loadPreferences() {
    chrome.storage.local.get([
        'brewlea_zen_mode', 'brewlea_music_enabled', 'brewlea_silent_mode', 'brewlea_translate_lang', 'brewlea_is_premium', 'brewlea_primary_voice', 'brewlea_premium_voice_downloaded'
    ], (data) => {
        if (document.getElementById("toggle-silent")) { document.getElementById("toggle-silent").checked = !!data.brewlea_silent_mode; document.getElementById("toggle-silent").addEventListener("change", (e) => chrome.storage.local.set({ brewlea_silent_mode: e.target.checked })); }
        
        if (document.getElementById("toggle-zen-main")) { document.getElementById("toggle-zen-main").checked = data.brewlea_zen_mode !== false; document.getElementById("toggle-zen-main").addEventListener("change", (e) => chrome.runtime.sendMessage({ action: "toggle_zen_mode", enabled: e.target.checked })); }
        
        const musicToggle = document.getElementById("toggle-music");
        const audioPlayer = document.getElementById("zen-audio");
        if (musicToggle) {
            musicToggle.checked = data.brewlea_music_enabled !== false;
            musicToggle.addEventListener("change", (e) => {
                chrome.storage.local.set({ brewlea_music_enabled: e.target.checked });
                if (e.target.checked && audioPlayer) { audioSyncChannel.postMessage('pause_music'); audioPlayer.play().catch(()=>{}); } else if (audioPlayer) audioPlayer.pause();
            });
        }
        
        if (document.getElementById("select-translate-lang")) { document.getElementById("select-translate-lang").value = data.brewlea_translate_lang || "Spanish"; document.getElementById("select-translate-lang").addEventListener("change", (e) => chrome.storage.local.set({ brewlea_translate_lang: e.target.value })); }
        if (document.getElementById("premium-voice-select")) { document.getElementById("premium-voice-select").value = data.brewlea_primary_voice || "brittania"; document.getElementById("premium-voice-select").addEventListener("change", (e) => chrome.storage.local.set({ brewlea_primary_voice: e.target.value })); }

        if (data.brewlea_is_premium) {
            document.getElementById("btn-upgrade-hub").style.display = "none";
            document.getElementById("badge-pro").style.display = "inline-block";
            document.getElementById("btn-dl-voice").classList.add("active");
        }
        if (data.brewlea_premium_voice_downloaded) {
            document.getElementById("btn-dl-voice").innerText = `✅ ${data.brewlea_premium_voice_downloaded.toUpperCase()} Installed`;
        }
    });
}

function renderLocalDatabaseLibrary() {
    const container = document.getElementById("otr-list-container");
    if (!container) return;
    chrome.runtime.sendMessage({ action: "get_all_otr" }, (response) => {
        if (!response || !response.data || response.data.length === 0) { currentOTRData = []; container.innerHTML = `<div style="color:#475569; font-size:12px; text-align:center; padding:10px;">Library empty.</div>`; return; }
        currentOTRData = response.data;
        container.innerHTML = "";
        response.data.forEach(item => {
            let safeUrl = item.url ? (item.url.startsWith('http') ? item.url : `https://${item.url}`) : '#';
            let titleHTML = item.url ? `<a href="${safeUrl}" target="_blank">${item.title}</a>` : item.title;
            container.innerHTML += `
                <div class="otr-card">
                    <div class="otr-info">
                        <div class="otr-title">${titleHTML}</div>
                        <div class="otr-snippet">${item.text}</div>
                    </div>
                    <div class="otr-actions">
                        <button class="action-btn play-btn" data-id="${item.id}">🎬 Play</button>
                        <button class="action-btn delete-btn" data-id="${item.id}" style="color:#ef4444; border-color:rgba(239,68,68,0.3);">🗑️</button>
                    </div>
                </div>
            `;
        });
    });
}

function executeMacroMindPrompt(promptText) {
    const responseBox = document.getElementById("macromind-response");
    const textContainer = document.getElementById("macromind-text");
    responseBox.style.display = "block"; textContainer.style.color = "#94a3b8"; textContainer.innerText = "Consulting Cloud Brain...";
    const enhancedPrompt = promptText + "\n\n(Provide 2-3 relevant URLs starting with http)";

    fetch(`${CLOUDFLARE_ENDPOINT}/ai`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: enhancedPrompt, target_language: "English" }) })
    .then(res => res.json())
    .then(data => {
        if (data.error) throw new Error(data.error);
        textContainer.style.color = "#f8fafc";
        let formattedText = data.text.replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" style="color:#60a5fa; text-decoration:underline;">$1</a>');
        textContainer.innerHTML = formattedText;
    }).catch(err => { textContainer.style.color = "#FFD700"; textContainer.innerText = `[Error]: ${err.message}`; });
}

function checkIncomingTempView() {
    chrome.storage.local.get(['brewlea_temp_view'], (result) => {
        if (!result.brewlea_temp_view) return;
        const { mode, text, original_text, url, lang, error } = result.brewlea_temp_view;
        chrome.storage.local.remove(['brewlea_temp_view']);
        if (error) { alert("API Error: " + text); return; }
        if (mode === 'translate') launchTranslate(original_text, text, url, lang);
        else if (mode === 'rsvp') launchRSVP(text, url, lang);
        else launchCinema(text, url, lang); // lang here represents the Voice Preference string
    });
}

function setupReelContainer(url, textToSave, titlePrefix) {
    document.getElementById("main-container").style.display = 'none';
    document.getElementById("reel-view").style.display = 'flex';
    document.getElementById("translate-container").style.display = 'none';
    document.getElementById("rsvp-container").style.display = 'none';
    document.getElementById("cinema-scroll-container").style.display = 'none';
    document.getElementById("rsvp-controls").style.display = 'none';
    
    let safeUrl = url ? (url.startsWith('http') ? url : `https://${url}`) : '#';
    document.getElementById("cinema-source-url").innerHTML = url ? `Source: <a href="${safeUrl}" target="_blank">${url}</a>` : "Source: Direct Selection";
    
    let domainName = "Snippet"; try { if (url) domainName = new URL(safeUrl).hostname.replace('www.', ''); } catch(e){}
    currentCinemaTextToSave = { id: "otr_" + Date.now(), title: `${titlePrefix}: ${domainName}`, url: url || '', text: textToSave, date: new Date().toLocaleDateString() };
}

function launchTranslate(original, translated, url, lang) {
    setupReelContainer(url, translated, "Translation");
    const container = document.getElementById("translate-container");
    container.style.display = 'grid';
    container.innerHTML = `<div><div class="pane-title">Original Text</div><div class="text-content">${original}</div></div><div><div class="pane-title">Translation (${lang})</div><div class="text-content" style="color:#d4af37;">${translated}</div></div>`;
    speakTextWithAccent(translated, lang, 1.0);
}

function launchCinema(text, url, voicePref) {
    setupReelContainer(url, text, "Cinema");
    const container = document.getElementById("cinema-scroll-container");
    const textEl = document.getElementById("cinema-scroll-text");
    container.style.display = 'flex'; 
    textEl.innerText = text;
    
    const wordCount = text.split(/\s+/).length;
    const readingTimeSeconds = Math.max(30, (wordCount / 130) * 60);

    textEl.style.animation = 'none';
    textEl.offsetHeight; 
    textEl.style.animation = `cinematic-crawl ${readingTimeSeconds}s linear forwards`; 
    
    speakTextWithAccent(text, voicePref, 1.0);
}

function launchRSVP(text, url, voicePref) {
    setupReelContainer(url, text, "RSVP");
    document.getElementById("rsvp-container").style.display = 'flex';
    document.getElementById("rsvp-controls").style.display = 'flex';
    currentTextArray = text.split(/\s+/); rsvpWordIndex = 0;
    const wpm = parseInt(document.getElementById("rsvp-speed-slider").value) || 250;
    startRSVPFlashing(wpm);
    const voiceRate = Math.min(Math.max(wpm / 200, 0.5), 2.0);
    speakTextWithAccent(text, voicePref, voiceRate);
}

function startRSVPFlashing(wpm) {
    stopRSVP();
    const display = document.getElementById("rsvp-word-display");
    const msPerWord = 60000 / wpm;
    rsvpInterval = setInterval(() => {
        if (rsvpWordIndex >= currentTextArray.length) { stopRSVP(); display.innerText = "End."; return; }
        display.innerText = currentTextArray[rsvpWordIndex]; rsvpWordIndex++;
    }, msPerWord);
}

function stopRSVP() { clearInterval(rsvpInterval); }

function speakTextWithAccent(text, voicePref, rate = 1.0) {
    chrome.storage.local.get(['brewlea_silent_mode', 'brewlea_is_premium', 'brewlea_premium_voice_downloaded'], (data) => {
        if (data.brewlea_silent_mode) return;

        // Premium Route -> Offscreen WASM Model
        if (data.brewlea_is_premium && data.brewlea_premium_voice_downloaded === voicePref) {
            showToast(`🔊 Booting Offline Matrix: ${data.brewlea_premium_voice_downloaded.toUpperCase()}`);
            chrome.runtime.sendMessage({ action: "play_premium_tts", text: text });
            return; 
        }

        // Native Fallback Route (Maps to OS voices based on requested accent)
        if (!('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel(); 

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = rate; 
        
        let targetLangCode = 'en-US';
        if (voicePref === 'brittania' || voicePref === 'English') targetLangCode = 'en-GB';
        else if (voicePref === 'iberian' || voicePref === 'Spanish') targetLangCode = 'es-ES';
        else if (voicePref === 'central_europe' || voicePref === 'German') targetLangCode = 'de-DE';
        else if (voicePref === 'east_asia' || voicePref === 'Japanese') targetLangCode = 'ja-JP';
        else if (voicePref === 'French') targetLangCode = 'fr-FR';

        utterance.lang = targetLangCode;
        const voices = window.speechSynthesis.getVoices();
        
        // Hunt for specific high-quality OS voices if English
        if (targetLangCode === 'en-GB') {
            const bestVoice = voices.find(v => v.name.includes('Google UK English Male')) || voices.find(v => v.name.includes('Hazel')) || voices.find(v => v.lang === 'en-GB');
            if (bestVoice) utterance.voice = bestVoice;
        } else {
            const matchingVoice = voices.find(v => v.lang.startsWith(targetLangCode.split('-')[0]));
            if (matchingVoice) utterance.voice = matchingVoice;
        }
        
        window.speechSynthesis.speak(utterance);
    });
}
if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = () => {};