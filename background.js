// background.js - Sprint 12.1 (Expanded Taxonomy, URL Capture & Beta Routing)
const CLOUDFLARE_ENDPOINT = "https://macromind.brewlea.workers.dev";

const TAXONOMY = {
    "Deep Work / Researcher": ["arxiv.org", "scholar.google", "jstor.org", "obsidian", "notion.so"],
    "Maker / Systems": ["github.com", "stackoverflow", "vercel", "aws.amazon", "ycombinator"],
    "Markets & Macro": ["bloomberg", "wsj.com", "ft.com", "tradingview", "cnbc", "yahoofinance"],
    "Biohacker / Optimizer": ["huberman", "myfitnesspal", "whoop", "strava", "peterattia"],
    "Culture & Aesthetics": ["pinterest", "vsco", "letterboxd", "hypebeast", "moma.org"],
    "High Dopamine / Scroller": ["tiktok.com", "twitter.com", "instagram", "reddit.com", "youtube.com/shorts"],
    "Traditionalist / Conservative": ["foxnews.com", "dailywire.com", "nationalreview.com"],
    "Progressive / Liberal": ["msnbc.com", "huffpost.com", "vox.com", "slate.com"],
    "Faith & Spirituality": ["biblegateway.com", "desiringgod.org", "church", "christianitytoday", "quran", "chabad"],
    "Sports & Athletics": ["espn.com", "bleacherreport", "theathletic", "nfl.com", "nba.com"],
    "Outdoors & Adventure": ["alltrails.com", "rei.com", "academy.com", "nps.gov", "backcountry.com", "campground"],
    "Parenting & Family": ["scarymommy.com", "whattoexpect.com", "parenting.com", "pbskids"]
};

async function buildProductionPSP() {
    return new Promise((resolve) => {
        let scores = {}; for (let cat in TAXONOMY) scores[cat] = 0;
        let matchedUrls = new Set();

        chrome.history.search({ text: '', maxResults: 500 }, (historyItems) => {
            historyItems.forEach(item => {
                let lowerUrl = item.url.toLowerCase();
                for (let cat in TAXONOMY) {
                    TAXONOMY[cat].forEach(keyword => {
                        if (lowerUrl.includes(keyword)) {
                            scores[cat]++;
                            matchedUrls.add(item.url);
                        }
                    });
                }
            });

            let sorted = Object.keys(scores).sort((a, b) => scores[b] - scores[a]);
            let traits = sorted.slice(0, 2);
            let psp_urls = Array.from(matchedUrls).slice(0, 3);
            let persona = traits.length > 0 ? `User Archetype: [${traits.join(", ")}].` : "Standard context.";
            
            chrome.storage.local.set({ psp_persona: persona, psp_traits: traits, psp_urls: psp_urls });
            resolve(persona);
        });
    });
}

async function setupOffscreenDocument(path) {
    const existingContexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    if (existingContexts.length > 0) return;
    try { await chrome.offscreen.createDocument({ url: path, reasons: ['WORKERS', 'AUDIO_PLAYBACK'], justification: 'WASM TTS' }); } catch(e) {}
}

const DATA_RULES = [
    { id: 1001, priority: 1, action: { type: "modifyHeaders", requestHeaders: [{ header: "Save-Data", operation: "set", value: "on" }, { header: "Sec-CH-Prefers-Reduced-Data", operation: "set", value: "reduce" }] }, condition: { resourceTypes: ["main_frame", "sub_frame", "xmlhttprequest", "image", "media"] } },
    { id: 1002, priority: 2, action: { type: "block" }, condition: { resourceTypes: ["font"] } }
];

function toggleLowDataMode(isEnabled) {
    if (isEnabled) chrome.declarativeNetRequest.updateDynamicRules({ addRules: DATA_RULES, removeRuleIds: [1001, 1002] });
    else chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [1001, 1002] });
}

const BREW_DB = {
    dbName: "BrewleaDB", version: 4, 
    init: function() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.version);
            request.onerror = (e) => reject(e.target.error);
            request.onsuccess = (e) => resolve(e.target.result);
            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains("otr_playlist")) db.createObjectStore("otr_playlist", { keyPath: "id" });
                if (!db.objectStoreNames.contains("premium_voices")) db.createObjectStore("premium_voices", { keyPath: "regionId" });
            };
        });
    },
    saveOTR: async function(item) { try { const db = await this.init(); return new Promise((resolve, reject) => { const req = db.transaction(["otr_playlist"], "readwrite").objectStore("otr_playlist").put(item); req.onsuccess = () => resolve(true); req.onerror = (e) => reject(); }); } catch(e) { return false; } },
    getAllOTR: async function() { try { const db = await this.init(); return new Promise((resolve, reject) => { const req = db.transaction(["otr_playlist"], "readonly").objectStore("otr_playlist").getAll(); req.onsuccess = () => resolve(req.result); req.onerror = (e) => reject(); }); } catch(e) { return []; } },
    deleteOTR: async function(id) { try { const db = await this.init(); return new Promise((resolve, reject) => { const req = db.transaction(["otr_playlist"], "readwrite").objectStore("otr_playlist").delete(id); req.onsuccess = () => resolve(true); req.onerror = (e) => reject(); }); } catch(e) { return false; } },
    saveVoicePack: async function(packData) { try { const db = await this.init(); return new Promise((resolve, reject) => { const req = db.transaction(["premium_voices"], "readwrite").objectStore("premium_voices").put(packData); req.onsuccess = () => resolve(true); req.onerror = (e) => reject(); }); } catch(e) { return false; } }
};

BREW_DB.init().catch(()=>{});

chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === "install") chrome.tabs.create({ url: 'onboarding.html' });
    chrome.storage.local.set({ brewlea_zen_mode: true, brewlea_translate_lang: "Spanish", brewlea_native_lang: "English", brewlea_music_enabled: true, brewlea_silent_mode: false, brewlea_data_saved_total: 0.0, brewlea_last_saved_date: new Date().toLocaleDateString(), brewlea_data_saved_today: 0.0 });
    toggleLowDataMode(true);
    buildProductionPSP(); 
    setupOffscreenDocument('offscreen.html');

    chrome.contextMenus.create({ id: "brewlea_parent", title: "✦ Brewlea Options", contexts: ["selection"] });
    chrome.contextMenus.create({ id: "brewlea_translate", parentId: "brewlea_parent", title: "🌍 Translate Text (Side-by-Side)", contexts: ["selection"] });
    chrome.contextMenus.create({ id: "brewlea_cinema", parentId: "brewlea_parent", title: "🎬 Cinema Mode (Read Aloud)", contexts: ["selection"] });
    chrome.contextMenus.create({ id: "brewlea_rsvp", parentId: "brewlea_parent", title: "⚡ RSVP Mode (Speed Read)", contexts: ["selection"] });
    chrome.contextMenus.create({ id: "brewlea_save_otr", parentId: "brewlea_parent", title: "📥 Save to Offline Library", contexts: ["selection"] });
});

chrome.runtime.onStartup.addListener(() => { buildProductionPSP(); setupOffscreenDocument('offscreen.html'); });
chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: 'home.html' }));

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "get_all_otr") { BREW_DB.getAllOTR().then(items => sendResponse({ data: items })); return true; }
    if (request.action === "delete_otr") { BREW_DB.deleteOTR(request.id).then(success => sendResponse({ success })); return true; }
    if (request.action === "save_otr") { BREW_DB.saveOTR(request.data).then(success => sendResponse({ success })); return true; }
    if (request.action === "save_voice_pack") { BREW_DB.saveVoicePack(request.data).then(success => sendResponse({ success })); return true; }
    
    if (request.action === "log_telemetry") {
        chrome.storage.local.get(['brewlea_data_saved_total', 'brewlea_data_saved_today', 'brewlea_last_saved_date'], (data) => {
            let today = new Date().toLocaleDateString();
            let savedToday = data.brewlea_last_saved_date === today ? (data.brewlea_data_saved_today || 0) : 0;
            let totalSaved = data.brewlea_data_saved_total || 0;
            let estimatedSavingsMB = request.payload.mb * 0.4; 
            
            chrome.storage.local.set({
                brewlea_data_saved_today: savedToday + estimatedSavingsMB,
                brewlea_data_saved_total: totalSaved + estimatedSavingsMB,
                brewlea_last_saved_date: today
            });
        });
        sendResponse({ success: true }); return true;
    }
    
    if (request.action === "toggle_zen_mode") { toggleLowDataMode(request.enabled); chrome.storage.local.set({ brewlea_zen_mode: request.enabled }); sendResponse({ success: true }); return true; }

    if (request.action === "play_premium_tts" || request.action === "stop_premium_tts") {
        setupOffscreenDocument('offscreen.html').then(() => chrome.runtime.sendMessage(request).catch(() => {}));
        sendResponse({ success: true }); return true;
    }
});

chrome.contextMenus.onClicked.addListener((info) => {
    const text = info.selectionText; const url = info.pageUrl || '';
    let domain = "Snippet"; try { if (url) domain = new URL(url).hostname.replace('www.', ''); } catch (e) {}

    if (info.menuItemId === "brewlea_save_otr") {
        BREW_DB.saveOTR({ id: "otr_" + Date.now(), title: `Saved: ${domain}`, url: url, text: text, date: new Date().toLocaleDateString() })
        .then((success) => { 
            if (success) { 
                chrome.runtime.sendMessage({ action: "refresh_library" }).catch(()=>{});
                try { chrome.action.setBadgeText({ text: "SAVED" }); setTimeout(() => chrome.action.setBadgeText({ text: "" }), 2500); } catch(e) {} 
            } 
        });
        return;
    }

    if (info.menuItemId === "brewlea_cinema") { chrome.storage.local.get(['brewlea_native_lang'], (data) => { chrome.storage.local.set({ brewlea_temp_view: { mode: 'cinema', text: text, url: url, lang: data.brewlea_native_lang || 'English' } }, () => chrome.tabs.create({ url: 'home.html' })); }); return; }
    if (info.menuItemId === "brewlea_rsvp") { chrome.storage.local.get(['brewlea_native_lang'], (data) => { chrome.storage.local.set({ brewlea_temp_view: { mode: 'rsvp', text: text, url: url, lang: data.brewlea_native_lang || 'English' } }, () => chrome.tabs.create({ url: 'home.html' })); }); return; }

    if (info.menuItemId === "brewlea_translate") {
        chrome.storage.local.get(['brewlea_translate_lang', 'psp_persona'], (data) => {
            const lang = data.brewlea_translate_lang || 'Spanish';
            fetch(`${CLOUDFLARE_ENDPOINT}/ai`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, target_language: lang, persona: data.psp_persona }) })
            .then(res => res.json())
            .then(d => { if (d.error) throw new Error(d.error); chrome.storage.local.set({ brewlea_temp_view: { mode: 'translate', text: d.text, original_text: text, url: url, lang: lang } }, () => chrome.tabs.create({ url: 'home.html' })); })
            .catch(e => chrome.storage.local.set({ brewlea_temp_view: { mode: 'translate', text: `API Error: ${e.message}`, original_text: text, error: true } }, () => chrome.tabs.create({ url: 'home.html' })));
        });
    }
});