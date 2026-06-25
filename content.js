// content.js - Sprint 12.1 (Soft Retro Mode + Premium Cookie Consent Bypass)

if (!document.getElementById('brewlea-antiflash')) {
    const veil = document.createElement('style');
    veil.id = 'brewlea-antiflash';
    veil.textContent = 'html { background: #121212 !important; } body { opacity: 0 !important; }'; 
    document.documentElement.appendChild(veil);
}

function bypassCookieBanners() {
    if (document.getElementById("brewlea-cookie-bypass")) return;
    const style = document.createElement('style');
    style.id = "brewlea-cookie-bypass";
    style.textContent = `
        #onetrust-consent-sdk, .cc-window, .cookie-banner, .cookie-notice, 
        .optanon-alert-box-wrapper, #cookie-law-info-bar, #cookie-notice, 
        .cmp-container, #CybotCookiebotDialog, .fc-consent-root { 
            display: none !important; 
            visibility: hidden !important; 
            opacity: 0 !important; 
            pointer-events: none !important; 
        }
        body { overflow: auto !important; position: static !important; }
    `;
    document.documentElement.appendChild(style);
}

function applySoftRetroMode() {
    if (document.getElementById("brewlea-soft-retro")) return;
    const retroStyle = document.createElement('style');
    retroStyle.id = "brewlea-soft-retro";
    
    retroStyle.textContent = `
        p, h1, h2, h3, h4, h5, h6, li, span, a {
            font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
            letter-spacing: 0.2px !important;
            line-height: 1.6 !important;
        }
        img, video, iframe, picture { filter: grayscale(40%) !important; border-radius: 4px !important; }
        *, *::before, *::after {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
        }
    `;
    document.documentElement.appendChild(retroStyle);
}

function enforceMediaThrottling() {
    document.querySelectorAll('video').forEach(vid => {
        if (!vid.dataset.brewThrottled) {
            vid.autoplay = false; vid.preload = "none"; vid.muted = true; vid.pause();
            vid.dataset.brewThrottled = "true";
        }
    });
    document.querySelectorAll('img, iframe').forEach(el => {
        if (!el.dataset.brewThrottled) {
            if (el.getAttribute('loading') !== 'lazy') el.setAttribute('loading', 'lazy');
            el.dataset.brewThrottled = "true";
        }
    });
}

function sendTelemetry(isZenMode) {
    try {
        const navEntry = window.performance.getEntriesByType("navigation")[0];
        let totalBytes = 0;
        window.performance.getEntriesByType("resource").forEach(res => { if (res.transferSize > 0) totalBytes += res.transferSize; });
        if (navEntry && navEntry.transferSize > 0) totalBytes += navEntry.transferSize;
        const mbTransferred = (totalBytes / (1024 * 1024)).toFixed(2);

        if (totalBytes > 0) {
            chrome.runtime.sendMessage({ action: "log_telemetry", payload: { mb: parseFloat(mbTransferred) } }).catch(() => {});
        }
    } catch (e) { }
}

chrome.storage.local.get(['brewlea_zen_mode', 'brewlea_is_premium'], (res) => {
    const liftVeil = () => { const veil = document.getElementById('brewlea-antiflash'); if (veil) veil.textContent = ''; };
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', liftVeil); window.addEventListener('load', liftVeil); } else { liftVeil(); }
    
    if (res.brewlea_is_premium) {
        bypassCookieBanners();
    }

    if (res.brewlea_zen_mode) {
        applySoftRetroMode();
        if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', enforceMediaThrottling); } else { enforceMediaThrottling(); }
    }

    const triggerTelemetry = () => setTimeout(() => sendTelemetry(res.brewlea_zen_mode), 1500);
    if (document.readyState === 'complete') { triggerTelemetry(); } else { window.addEventListener('load', triggerTelemetry); }
});