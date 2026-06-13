(function () {
  'use strict';

  if (window.__fridaysUpsell) return;
  window.__fridaysUpsell = true;

  const CONFIG = {
    isTargetPage: function (path) {
      return /\/onboarding|\/checkout|\/plans/.test(path);
    },

    planItemSelector: '[data-slot="radio-group-item"]',

    continueBtn: { selector: '[data-slot="action"]', text: 'continue' },

    proceed: { onUpgrade: true, onDecline: true },

    tiers: [
      { id: 'medication', text: 'Medication Only' },
      { id: 'monthly',    text: 'Monthly Auto-Refill' },
      { id: 'quarterly',  text: '3 Month Supply' }
    ],

    upsell: {
      monthly: {
        accent: 'Save $30/mo',
        headlineLead: "Don't Pay Full Retail -",
        sub: 'Switch to auto-refill and unlock coaching, app access and member pricing.',
        pill: 'Monthly Auto-Refill',
        productName: 'Monthly Auto-Refill',
        productSub: 'Compounded Semaglutide (GLP-1)',
        features: ['Lock in member pricing', 'Coaching & app access included', 'Pause or cancel anytime'],
        priceNow: '$249', per: '/mo', priceWas: '$279', save: 'SAVE $30/MO',
        fine: 'Billed monthly ($249). Cancel anytime.',
        cta: 'Upgrade my plan',
        decline: "No thanks, I'll pay full retail"
      },
      quarterly: {
        accent: 'Save $150 Instantly',
        headlineLead: 'Commit to Results &',
        sub: 'Visible results start around month 3 - lock in your supply and save.',
        pill: 'Starter Bundle',
        productName: '3 Month Supply',
        productSub: 'Compounded Semaglutide (GLP-1)',
        features: ['$199/mo - lowest monthly rate', 'Guaranteed supply for 3 months', 'Unlimited provider visits'],
        priceNow: '$199', per: '/mo', priceWas: '$249', save: 'SAVE $150',
        fine: 'Billed quarterly ($596). Cancel anytime.',
        cta: 'Upgrade my plan',
        decline: "I'll stick to the monthly plan"
      }
    }
  };

  const state = {
    bypass: false,
    originalEl: null,
    upgradeTier: null,
    modal: null,
    lastFocused: null
  };

  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();

  function planItems() {
    return Array.prototype.slice.call(document.querySelectorAll(CONFIG.planItemSelector));
  }

  function tierOfLabel(label) {
    const txt = norm(label.textContent);
    const hits = CONFIG.tiers.filter((t) => txt.indexOf(norm(t.text)) !== -1);
    if (!hits.length) return null;
    hits.sort((a, b) => norm(b.text).length - norm(a.text).length);
    return hits[0];
  }

  function tierOfElement(target) {
    const label = target.closest && target.closest(CONFIG.planItemSelector);
    if (!label || label.closest('.fut-overlay')) return null;
    const tier = tierOfLabel(label);
    return tier ? { tier: tier, el: label } : null;
  }

  function findTierLabel(tier) {
    const items = planItems();
    for (let i = 0; i < items.length; i++) {
      const label = items[i];
      if (label.closest('.fut-overlay')) continue;
      if (tierOfLabel(label) === tier) return label;
    }
    return null;
  }

  function radioOf(label) {
    return (label && label.querySelector(
      'button[role="radio"],[role="radio"],input[type="radio"]'
    )) || label;
  }

  function findContinue() {
    const { selector, text } = CONFIG.continueBtn;
    if (selector) { const el = document.querySelector(selector); if (el) return el; }
    const phrase = norm(text);
    if (!phrase) return null;
    const els = document.querySelectorAll('button,[role="button"],a');
    for (const el of els) {
      if (el.closest('.fut-overlay')) continue;
      if (norm(el.textContent).indexOf(phrase) !== -1) return el;
    }
    return null;
  }

  function injectStyles() {
    if (document.getElementById('fut-styles')) return;
    const s = document.createElement('style');
    s.id = 'fut-styles';
    s.textContent = `
      .fut-overlay{position:fixed;inset:0;z-index:2147483000;display:flex;
        align-items:center;justify-content:center;padding:16px;
        background:rgba(12,14,10,.55);backdrop-filter:blur(4px);opacity:0;
        transition:opacity .2s ease;
        font-family:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;}
      .fut-overlay.fut-open{opacity:1;}
      .fut-modal{position:relative;width:100%;max-width:460px;background:#fff;
        border-radius:22px;overflow:hidden;box-shadow:0 24px 70px rgba(12,14,10,.35);
        transform:translateY(12px) scale(.98);transition:transform .22s ease;
        max-height:calc(100vh - 32px);display:flex;flex-direction:column;}
      .fut-overlay.fut-open .fut-modal{transform:translateY(0) scale(1);}
      .fut-topbar{flex:0 0 auto;background:#0c0e0a;color:#fff;text-align:center;
        padding:15px 16px;font-weight:800;letter-spacing:.06em;font-size:15px;
        display:flex;align-items:center;justify-content:center;gap:9px;}
      .fut-check{display:inline-grid;place-items:center;width:22px;height:22px;
        border-radius:50%;background:#b6e94f;color:#0c0e0a;font-size:13px;font-weight:900;}
      .fut-x{position:absolute;top:11px;right:13px;width:30px;height:30px;border:0;
        border-radius:50%;background:rgba(255,255,255,.16);color:#fff;cursor:pointer;
        font-size:18px;line-height:1;display:grid;place-items:center;}
      .fut-x:hover{background:rgba(255,255,255,.28);}
      .fut-body{overflow:auto;padding:22px 22px 20px;}
      .fut-badge{display:inline-block;background:#efeee9;color:#1a1a14;font-size:13px;
        font-weight:600;padding:7px 13px;border-radius:10px;}
      .fut-headline{margin:15px 0 7px;font-size:27px;line-height:1.12;font-weight:800;
        color:#14140d;letter-spacing:-.01em;}
      .fut-accent{color:#2f7d32;}
      .fut-sub{margin:0 0 18px;font-size:15px;font-weight:700;color:#3a3a30;}
      .fut-product{background:#f6f5f0;border-radius:16px;padding:16px;
        display:grid;grid-template-columns:auto 1fr auto;gap:14px;align-items:center;}
      .fut-rx{width:74px;height:74px;border-radius:13px;flex:0 0 auto;color:#eef4e2;
        background:linear-gradient(150deg,#5c7138,#3a4a23);display:grid;
        place-items:center;font-size:30px;font-weight:800;box-shadow:0 6px 14px rgba(58,74,35,.3);}
      .fut-pinfo{min-width:0;}
      .fut-pill{display:inline-flex;align-items:center;gap:6px;background:#c7ef72;
        color:#143318;font-size:12px;font-weight:700;padding:5px 11px;border-radius:999px;
        margin-bottom:8px;}
      .fut-pname{font-size:19px;font-weight:800;color:#14140d;line-height:1.15;}
      .fut-psub{font-size:13px;color:#6b6b5f;margin-bottom:10px;}
      .fut-features{list-style:none;margin:0;padding:0;display:grid;gap:6px;}
      .fut-features li{font-size:13px;color:#2b2b22;display:flex;gap:7px;align-items:flex-start;}
      .fut-features li::before{content:"✓";color:#2f7d32;font-weight:900;flex:0 0 auto;}
      .fut-price{text-align:right;flex:0 0 auto;}
      .fut-price-now{font-size:30px;font-weight:800;color:#14140d;line-height:1;
        white-space:nowrap;}
      .fut-per{font-size:15px;font-weight:600;color:#9a9a8c;}
      .fut-price-was{font-size:16px;color:#9a9a8c;text-decoration:line-through;
        text-decoration-color:#d23b3b;margin:2px 0 9px;}
      .fut-save{display:inline-block;background:#b07d2a;color:#fff;font-size:13px;
        font-weight:800;padding:6px 14px;border-radius:999px;}
      .fut-cta{width:100%;margin-top:18px;border:0;border-radius:13px;padding:17px;
        cursor:pointer;color:#fff;font-size:17px;font-weight:800;letter-spacing:.04em;
        text-transform:uppercase;background:linear-gradient(180deg,#5e7d3c,#33501f);
        box-shadow:0 8px 18px rgba(51,80,31,.28);transition:filter .15s ease;}
      .fut-cta:hover{filter:brightness(1.07);}
      .fut-fine{text-align:center;font-size:13px;color:#8a8a7c;margin:13px 0 0;}
      .fut-decline{display:block;width:100%;margin-top:14px;background:none;border:0;
        cursor:pointer;color:#3a3a30;font-size:15px;text-decoration:underline;padding:6px;}
      .fut-decline:hover{color:#14140d;}
      .fut-cta:focus-visible,.fut-decline:focus-visible,.fut-x:focus-visible{
        outline:3px solid #2f7d32;outline-offset:2px;}
      @media (max-width:430px){
        .fut-headline{font-size:23px;}
        .fut-product{grid-template-columns:auto 1fr;}
        .fut-price{grid-column:1 / -1;text-align:left;display:flex;align-items:center;
          gap:12px;border-top:1px solid #e6e5dd;padding-top:12px;}
        .fut-price-was{margin:0;}
      }
      @media (prefers-reduced-motion:reduce){.fut-overlay,.fut-modal{transition:none;}}
    `;
    document.head.appendChild(s);
  }

  function buildModal(c) {
    const overlay = document.createElement('div');
    overlay.className = 'fut-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'fut-headline');
    overlay.innerHTML = `
      <div class="fut-modal">
        <div class="fut-topbar">
          <span class="fut-check">✓</span> RECOMMENDED PLAN UPGRADE
          <button class="fut-x" data-fut="dismiss" aria-label="Close">&times;</button>
        </div>
        <div class="fut-body">
          <span class="fut-badge">🔥 Most Popular for New Patients</span>
          <h2 class="fut-headline" id="fut-headline">${c.headlineLead}
            <span class="fut-accent">${c.accent}</span></h2>
          <p class="fut-sub">${c.sub}</p>
          <div class="fut-product">
            <div class="fut-rx" aria-hidden="true">℞</div>
            <div class="fut-pinfo">
              <span class="fut-pill">⟳ ${c.pill}</span>
              <div class="fut-pname">${c.productName}</div>
              <div class="fut-psub">${c.productSub}</div>
              <ul class="fut-features">
                ${c.features.map((f) => `<li>${f}</li>`).join('')}
              </ul>
            </div>
            <div class="fut-price">
              <div class="fut-price-now">${c.priceNow}<span class="fut-per">${c.per}</span></div>
              <div class="fut-price-was">${c.priceWas}</div>
              <span class="fut-save">${c.save}</span>
            </div>
          </div>
          <button class="fut-cta" data-fut="accept">${c.cta}</button>
          <p class="fut-fine">${c.fine}</p>
          <button class="fut-decline" data-fut="decline">${c.decline}</button>
        </div>
      </div>`;

    overlay.addEventListener('click', function (e) {
      const action = e.target.getAttribute('data-fut');
      if (action === 'accept') acceptUpgrade();
      else if (action === 'decline') declineUpgrade();
      else if (action === 'dismiss' || e.target === overlay) closeModal();
    });
    return overlay;
  }

  function openModal(tier) {
    injectStyles();
    const content = CONFIG.upsell[tier.id];
    if (!content) return;
    closeModal(true);
    state.lastFocused = document.activeElement;
    const overlay = buildModal(content);
    state.modal = overlay;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('fut-open'));
    document.addEventListener('keydown', onKeydown, true);
    const cta = overlay.querySelector('.fut-cta');
    if (cta) cta.focus();
  }

  function closeModal(instant) {
    const overlay = state.modal;
    state.modal = null;
    document.removeEventListener('keydown', onKeydown, true);
    if (!overlay) return;
    if (instant) { overlay.remove(); }
    else {
      overlay.classList.remove('fut-open');
      const rm = () => overlay.isConnected && overlay.remove();
      overlay.addEventListener('transitionend', rm, { once: true });
      setTimeout(rm, 300);
    }
    if (state.lastFocused && state.lastFocused.focus) state.lastFocused.focus();
  }

  function onKeydown(e) {
    if (e.key === 'Escape') { e.stopPropagation(); closeModal(); }
  }

  function selectPlan(labelOrEl) {
    if (!labelOrEl) return;
    const isLabel = labelOrEl.matches && labelOrEl.matches(CONFIG.planItemSelector);
    const el = isLabel ? radioOf(labelOrEl) : labelOrEl;
    state.bypass = true;
    el.click();
    state.bypass = false;
  }

  function proceed() {
    const btn = findContinue();
    if (btn) btn.click();
  }

  function acceptUpgrade() {
    const tier = state.upgradeTier;
    selectPlan(findTierLabel(tier));
    closeModal();
    if (CONFIG.proceed.onUpgrade) setTimeout(proceed, 80);
  }

  function declineUpgrade() {
    selectPlan(state.originalEl);
    closeModal();
    if (CONFIG.proceed.onDecline) setTimeout(proceed, 80);
  }

  function onDocumentClick(e) {
    if (state.bypass) return;
    if (state.modal && state.modal.contains(e.target)) return;
    if (!CONFIG.isTargetPage(location.pathname)) return;

    const hit = tierOfElement(e.target);
    if (!hit) return;
    const idx = CONFIG.tiers.indexOf(hit.tier);
    const next = CONFIG.tiers[idx + 1];
    if (!next) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    state.originalEl = hit.el;
    state.upgradeTier = next;
    openModal(next);
  }

  function patchHistory() {
    if (window.__futHistoryPatched) return;
    window.__futHistoryPatched = true;
    ['pushState', 'replaceState'].forEach(function (m) {
      const orig = history[m];
      history[m] = function () {
        const r = orig.apply(this, arguments);
        window.dispatchEvent(new Event('fut:locationchange'));
        return r;
      };
    });
    window.addEventListener('popstate', function () {
      window.dispatchEvent(new Event('fut:locationchange'));
    });
  }

  function onLocationChange() {
    closeModal(true);
    if (CONFIG.isTargetPage(location.pathname)) injectStyles();
  }

  function init() {
    document.addEventListener('click', onDocumentClick, true);
    patchHistory();
    window.addEventListener('fut:locationchange', onLocationChange);
    document.addEventListener('livewire:navigated', onLocationChange);
    if (CONFIG.isTargetPage(location.pathname)) injectStyles();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.__fridaysUpsellAPI = {
    open: (tierId) => {
      const t = CONFIG.tiers.find((x) => x.id === tierId) || CONFIG.tiers[0];
      state.upgradeTier = t;
      state.originalEl = null;
      openModal(t);
    },
    close: () => closeModal(),
    config: CONFIG
  };
})();
