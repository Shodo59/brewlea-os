// onboarding.js - Sprint 11 (Premium Conversion & Audio Hook)

document.addEventListener('DOMContentLoaded', () => {
    const btnStart = document.getElementById('btn-start');
    const btnUpgrade = document.getElementById('btn-upgrade-premium');
    const translateSelect = document.getElementById('target-translate-lang');
    const voiceSelect = document.getElementById('primary-voice');
    
    const selectionState = document.getElementById('selection-state');
    const loadingState = document.getElementById('loading-state');
    const loadingText = document.getElementById('loading-text');
    const onboardAudio = document.getElementById('onboard-audio');

    let isPremiumUnlocked = false;

    // Premium Upgrade Flow
    if (btnUpgrade) {
        btnUpgrade.addEventListener('click', () => {
            // Fake Stripe / Auth API Call
            btnUpgrade.innerHTML = `<h4>🔄 Processing...</h4><p>Securely connecting to Stripe...</p>`;
            
            setTimeout(() => {
                isPremiumUnlocked = true;
                btnUpgrade.style.background = "rgba(34, 197, 94, 0.2)";
                btnUpgrade.style.borderColor = "#22c55e";
                btnUpgrade.innerHTML = `<h4 style="color:#22c55e;">✅ Premium Unlocked!</h4><p style="color:#f8fafc;">60MB Offline Matrix will cache in the background.</p>`;
                
                // Change primary button text
                btnStart.style.background = "#d4af37";
                btnStart.style.color = "#020617";
                btnStart.innerText = "Boot Premium OS";

                // Play dopamine-inducing vibe music
                if (onboardAudio) {
                    onboardAudio.volume = 0.2;
                    onboardAudio.play().catch(()=>{});
                }
            }, 1200);
        });
    }

    if (btnStart) {
        btnStart.addEventListener('click', () => {
            selectionState.style.display = 'none';
            loadingState.style.display = 'block';
            
            if (isPremiumUnlocked) {
                loadingText.innerText = "Initializing Premium Matrix...";
            }

            chrome.storage.local.set({ 
                brewlea_translate_lang: translateSelect.value,
                brewlea_primary_voice: voiceSelect.value,
                brewlea_is_premium: isPremiumUnlocked,
                setup_complete: true
            }, () => {
                setTimeout(() => window.location.href = "home.html", 2500);
            });
        });
    }
});