/* Red River Cantina consent loader.
   Non-essential analytics stay unloaded until a visitor chooses Accept.
   Global Privacy Control is treated as Decline while the signal is on. */
(function () {
  'use strict';

  if (window.rrcConsent) return;

  var GA_ID = 'G-61B527ML74';
  var STORAGE_KEY = 'rrc_consent';
  var MAX_AGE_SECONDS = 180 * 24 * 60 * 60;
  var METRICOOL = {
    richmond: '4ac7cbb7d8209f9c936bedb08934f28',
    leaguecity: '6fef15e8b824e9018adf365b2c4b239'
  };

  var banner = null;
  var lastTrigger = null;
  var reopenMode = false;

  function gpcOn() {
    return navigator.globalPrivacyControl === true;
  }

  function readStored() {
    var fromCookie = null;
    var parts = document.cookie ? document.cookie.split(';') : [];
    for (var i = 0; i < parts.length; i++) {
      var bits = parts[i].split('=');
      var key = (bits.shift() || '').trim();
      if (key === STORAGE_KEY) {
        fromCookie = decodeURIComponent(bits.join('=') || '');
      }
    }
    var fromStore = null;
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.exp > Date.now() && (parsed.v === 'accept' || parsed.v === 'decline')) {
          fromStore = parsed.v;
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    } catch (error) {
      fromStore = null;
    }
    if (fromStore === 'accept' || fromStore === 'decline') return fromStore;
    if (fromCookie === 'accept' || fromCookie === 'decline') return fromCookie;
    return null;
  }

  function writeStored(value) {
    var exp = Date.now() + MAX_AGE_SECONDS * 1000;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: value, exp: exp }));
    } catch (error) {}
    document.cookie = STORAGE_KEY + '=' + encodeURIComponent(value) +
      '; Max-Age=' + MAX_AGE_SECONDS + '; Path=/; SameSite=Lax';
  }

  function trackingAllowed() {
    return readStored() === 'accept' && !gpcOn();
  }

  function clearNonEssentialStorage() {
    var cookies = document.cookie ? document.cookie.split(';') : [];
    var host = location.hostname;
    var domains = ['', host, '.' + host];
    var labels = host.split('.');
    if (labels.length > 2) domains.push('.' + labels.slice(-2).join('.'));

    cookies.forEach(function (part) {
      var name = (part.split('=')[0] || '').trim();
      if (!name || name === STORAGE_KEY) return;
      domains.forEach(function (domain) {
        var domainAttr = domain ? '; Domain=' + domain : '';
        document.cookie = name + '=; Max-Age=0; Path=/' + domainAttr;
        document.cookie = name + '=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/' + domainAttr;
      });
    });

    try {
      var keep = STORAGE_KEY;
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      keys.forEach(function (key) {
        if (key && key !== keep) localStorage.removeItem(key);
      });
      sessionStorage.clear();
    } catch (error) {}
  }

  function metricoolHash() {
    var path = location.pathname.toLowerCase().replace(/\/+$/, '');
    if (path === '/richmond' || path.indexOf('/richmond/') === 0) return METRICOOL.richmond;
    if (path === '/leaguecity' || path.indexOf('/leaguecity/') === 0) return METRICOOL.leaguecity;
    return '';
  }


  /* ---- Meta Pixel 1525562062565758 (staged 2026-12-20, not live) ----
     Loads only when the visitor explicitly chose Accept AND Global Privacy Control is off.
     fbq('consent','revoke') is queued before init; 'grant' only after the Accept check. */
  var META_PIXEL_ID = '1525562062565758';
  var metaBound = false;
  var metaPageViewSent = false;

  function metaAllowed() {
    if (navigator.globalPrivacyControl === true) return false;
    return trackingAllowed();
  }

  function metaStub(onReady) {
    if (window.fbq && window.fbq.callMethod) { onReady(); return; }
    if (!window.fbq) {
      var n = window.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!window._fbq) window._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    }
    var existing = document.querySelector('script[data-rr-meta-pixel="true"]');
    if (existing) { existing.addEventListener('load', onReady); return; }
    var t = document.createElement('script');
    t.async = true;
    t.src = 'https://connect.facebook.net/en_US/fbevents.js';
    t.setAttribute('data-rr-meta-pixel', 'true');
    t.addEventListener('load', onReady);
    var s = document.getElementsByTagName('script')[0];
    s.parentNode.insertBefore(t, s);
  }

  function metaIsMenuPage() {
    var p = location.pathname.toLowerCase();
    return /(^|\/)[^\/]*menu[^\/]*(\/|$)/.test(p);
  }

  function metaIsDirections(href) {
    try {
      var u = new URL(href, location.href);
      var h = u.hostname.toLowerCase();
      return h === 'maps.app.goo.gl' || (h === 'goo.gl') ||
        (h.indexOf('google.') !== -1 && (u.pathname.toLowerCase().indexOf('/maps') !== -1 || u.searchParams.has('destination')));
    } catch (e) { return false; }
  }

  function metaTrack(name, params) {
    if (window.__rrMetaStopped || !metaAllowed() || !window.__rrMetaInitialized || typeof window.fbq !== 'function') return;
    window.fbq('track', name, params || {});
  }

  function metaBindEvents() {
    if (metaBound) return;
    metaBound = true;
    document.addEventListener('click', function (event) {
      var a = event.target && event.target.closest && event.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (href.indexOf('tel:') === 0) metaTrack('Contact', { content_name: 'phone_click' });
      else if (metaIsDirections(href)) metaTrack('Contact', { content_name: 'directions_click' });
    }, true);
    /* Lead is fired by the catering form success handlers via window.rrMetaLead(). */
  }

  /* Catering form handlers call this on their Formspree success path only. */
  window.rrMetaLead = function (name) {
    metaTrack('Lead', { content_name: name || 'catering_inquiry' });
  };

  function loadMetaPixel() {
    if (!metaAllowed()) return;
    metaStub(configureMetaPixel);
  }

  /* Runs only after fbevents.js has loaded: a consent command queued BEFORE the
     library loads stops the pixel from initializing (verified locally 2026-12-20). */
  function configureMetaPixel() {
    if (!metaAllowed() || !(window.fbq && window.fbq.callMethod)) return;
    window.__rrMetaStopped = false;
    if (!window.__rrMetaInitialized) {
      window.fbq('consent', 'revoke');
      window.fbq('init', META_PIXEL_ID);
      window.__rrMetaInitialized = true;
    }
    window.fbq('consent', 'grant');
    if (!metaPageViewSent) {
      metaPageViewSent = true;
      window.fbq('track', 'PageView');
      if (metaIsMenuPage()) window.fbq('track', 'ViewContent', { content_name: document.title, content_category: 'menu' });
    }
    metaBindEvents();
  }

  function clearMetaCookies() {
    var host = location.hostname;
    ['_fbp', '_fbc'].forEach(function (name) {
      ['', host, '.' + host, '.' + host.replace(/^www\./, '')].forEach(function (d) {
        document.cookie = name + '=; Path=/; Max-Age=0; SameSite=Lax' + (d ? '; Domain=' + d : '');
      });
    });
  }

  function stopMetaPixel() {
    if (window.__rrMetaInitialized && typeof window.fbq === 'function') {
      try { window.fbq('consent', 'revoke'); } catch (e) {}
    }
    metaPageViewSent = false;
    window.__rrMetaStopped = true;
    clearMetaCookies();
  }
  /* ---- end Meta Pixel ---- */
  function loadTrackers() {
    if (window.__rrcTrackersLoaded || !trackingAllowed()) return;
    window.__rrcTrackersLoaded = true;
    loadMetaPixel();

    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);

    var ga = document.createElement('script');
    ga.async = true;
    ga.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
    document.head.appendChild(ga);

    var hash = metricoolHash();
    if (!hash || window.__rivaMetricoolLoaded) return;
    window.__rivaMetricoolLoaded = true;
    var metricool = document.createElement('script');
    metricool.async = true;
    metricool.src = 'https://tracker.metricool.com/resources/be.js';
    metricool.onload = function () {
      if (window.beTracker && window.beTracker.t) window.beTracker.t({ hash: hash });
    };
    document.head.appendChild(metricool);
  }

  function injectStyles() {
    if (document.getElementById('rrc-consent-styles')) return;
    var style = document.createElement('style');
    style.id = 'rrc-consent-styles';
    style.textContent = [
      '.skip-link{position:absolute;left:.75rem;top:.75rem;z-index:100001;padding:.75rem 1rem;background:#fff;color:#102e2b;font-weight:700;text-decoration:none;border-radius:6px;border:2px solid #102e2b;transform:translateY(-200%);}',
      '.skip-link:focus{transform:none;}',
      '#main-content{scroll-margin-top:5.5rem;}',
      ':focus-visible{outline:3px solid #102e2b !important;outline-offset:3px !important;box-shadow:0 0 0 6px #ffe08a !important;}',
      '.rrc-consent{position:fixed;left:0;right:0;bottom:0;z-index:100000;background:#102e2b;color:#fff;padding:1rem 1.25rem 1.15rem;box-shadow:0 -6px 24px rgba(0,0,0,.28);max-height:55vh;overflow:auto;}',
      '.rrc-consent__panel{max-width:960px;margin:0 auto;font-family:"Open Sans",Arial,sans-serif;font-size:1rem;line-height:1.5;}',
      '.rrc-consent__title{margin:0 0 .35rem;font-family:"Oswald",Arial,sans-serif;font-size:1.25rem;letter-spacing:.03em;}',
      '.rrc-consent__panel p{margin:.35rem 0;}',
      '.rrc-consent a{color:#fff;text-decoration:underline;}',
      '.rrc-consent__actions{display:flex;flex-wrap:wrap;gap:.75rem;margin:.85rem 0 .35rem;}',
      '.rrc-consent__btn{flex:1 1 10rem;min-height:48px;min-width:10rem;background:#fff;color:#102e2b;border:2px solid #fff;border-radius:6px;font:inherit;font-weight:700;cursor:pointer;}',
      '.rrc-consent__btn:hover{background:#f4f7f6;}',
      '.rrc-consent__status{font-weight:700;}',
      '.rrc-legal-nav{display:flex;flex-wrap:wrap;justify-content:center;gap:.35rem 1.1rem;margin:1rem auto 0;padding:0 1rem 1.2rem;text-align:center;}',
      '.rrc-legal-nav a,.rrc-legal-nav button{background:transparent;border:0;color:inherit;font:inherit;font-size:.875rem;text-decoration:underline;cursor:pointer;padding:.55rem .2rem;min-height:44px;}',
      '.rrc-legal-footer{background:#102e2b;color:#fff;padding:1rem;}',
      '.rrc-form-privacy{margin:.75rem 0;font-size:.9rem;}',
      '.rrc-form-privacy a{color:#102e2b;text-decoration:underline;}',
      '.rrc-map-consent{min-height:200px;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.6rem;background:#e7efe9;color:#102e2b;border-radius:8px;padding:1rem;text-align:center;box-sizing:border-box;}',
      '.rrc-map-consent p{margin:0;max-width:28rem;}',
      '.rrc-map-consent button,.rrc-map-consent a{min-height:44px;display:inline-flex;align-items:center;justify-content:center;padding:.55rem 1rem;border-radius:6px;font-weight:700;text-decoration:none;}',
      '.rrc-map-consent button{background:#115e59;color:#fff;border:2px solid #115e59;cursor:pointer;}',
      '.rrc-map-consent a{color:#102e2b;border:2px solid #102e2b;background:#fff;}',
      '@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms !important;animation-iteration-count:1 !important;transition-duration:.01ms !important;scroll-behavior:auto !important;}}'
    ].join('');
    document.head.appendChild(style);
  }

  function bannerHtml() {
    return '' +
      '<div class="rrc-consent__panel" tabindex="-1">' +
        '<p class="rrc-consent__title" id="rrc-consent-title">Cookies And Analytics</p>' +
        '<p id="rrc-consent-desc">Red River Cantina uses Google Analytics 4, Metricool, and Meta Pixel to understand how this website is used. Those tools stay off unless you choose Accept. Decline leaves them off. You can change this choice any time with Cookie Settings in the footer. Read the <a href="/privacy-policy/">Privacy Policy</a>.</p>' +
        '<p class="rrc-consent__gpc" id="rrc-consent-gpc" hidden>Your browser is sending Global Privacy Control. We treat that signal as Decline, so non-essential analytics and the Meta Pixel stay off while it is on.</p>' +
        '<div class="rrc-consent__actions">' +
          '<button type="button" class="rrc-consent__btn" data-consent-choice="decline">Decline</button>' +
          '<button type="button" class="rrc-consent__btn" data-consent-choice="accept">Accept</button>' +
        '</div>' +
        '<p class="rrc-consent__status" id="rrc-consent-status" role="status" aria-live="polite"></p>' +
      '</div>';
  }

  function ensureBanner() {
    if (banner) return banner;
    banner = document.createElement('div');
    banner.className = 'rrc-consent';
    banner.id = 'rrc-consent';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-modal', 'false');
    banner.setAttribute('aria-labelledby', 'rrc-consent-title');
    banner.setAttribute('aria-describedby', 'rrc-consent-desc');
    banner.hidden = true;
    banner.innerHTML = bannerHtml();
    var skip = document.querySelector('.skip-link');
    if (skip && skip.parentNode) {
      skip.insertAdjacentElement('afterend', banner);
    } else if (document.body.firstChild) {
      document.body.insertBefore(banner, document.body.firstChild);
    } else {
      document.body.appendChild(banner);
    }
    banner.addEventListener('click', function (event) {
      var button = event.target.closest && event.target.closest('[data-consent-choice]');
      if (!button) return;
      choose(button.getAttribute('data-consent-choice'));
    });
    return banner;
  }

  function showBanner(fromReopen) {
    reopenMode = !!fromReopen;
    var node = ensureBanner();
    var gpcNote = node.querySelector('#rrc-consent-gpc');
    var status = node.querySelector('#rrc-consent-status');
    if (gpcNote) gpcNote.hidden = !gpcOn();
    if (status) status.textContent = '';
    node.hidden = false;
    var panel = node.querySelector('.rrc-consent__panel');
    if (fromReopen && panel) panel.focus();
  }

  function hideBanner() {
    if (!banner) return;
    banner.hidden = true;
    if (reopenMode && lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
    }
    reopenMode = false;
  }

  function choose(choice) {
    var status = banner && banner.querySelector('#rrc-consent-status');
    if (choice === 'accept' && gpcOn()) {
      writeStored('accept');
      clearNonEssentialStorage();
      stopMetaPixel();
      if (status) {
        status.textContent = 'Global Privacy Control is on, so analytics stay off for this visit. Your Accept choice is saved and applies only when that signal is off.';
      }
      return;
    }
    if (choice === 'accept') {
      var hadTrackers = !!window.__rrcTrackersLoaded;
      writeStored('accept');
      loadTrackers();
      hideBanner();
      if (!hadTrackers) return;
      return;
    }
    var loaded = !!window.__rrcTrackersLoaded;
    writeStored('decline');
    clearNonEssentialStorage();
    stopMetaPixel();
    window.__rrcTrackersLoaded = false;
    if (loaded) {
      location.reload();
      return;
    }
    hideBanner();
  }

  function setupMaps() {
    var frames = document.querySelectorAll('iframe[data-map-src]');
    for (var i = 0; i < frames.length; i++) {
      var iframe = frames[i];
      if (iframe.getAttribute('data-map-ready') === 'true') continue;
      iframe.setAttribute('data-map-ready', 'true');
      iframe.removeAttribute('src');
      var src = iframe.getAttribute('data-map-src');
      var wrap = document.createElement('div');
      wrap.className = 'rrc-map-consent';
      var copy = document.createElement('p');
      copy.textContent = 'This map is hosted by Google Maps and loads only after you choose Show Map.';
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Show Map';
      button.addEventListener('click', function (frame, mapSrc, holder) {
        return function () {
          frame.src = mapSrc;
          frame.hidden = false;
          if (holder.parentNode) holder.parentNode.replaceChild(frame, holder);
        };
      }(iframe, src, wrap));
      var link = document.createElement('a');
      link.href = src.replace(/([?&])output=embed&?/i, '$1').replace(/[?&]$/, '');
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'Open In Google Maps';
      wrap.appendChild(copy);
      wrap.appendChild(button);
      wrap.appendChild(link);
      iframe.hidden = true;
      if (iframe.parentNode) iframe.parentNode.insertBefore(wrap, iframe);
    }
  }

  function onKeydown(event) {
    if (event.key !== 'Escape') return;
    if (!banner || banner.hidden || !reopenMode) return;
    hideBanner();
  }

  function onClick(event) {
    var trigger = event.target.closest && event.target.closest('[data-cookie-settings]');
    if (!trigger) return;
    event.preventDefault();
    lastTrigger = trigger;
    showBanner(true);
  }

  injectStyles();
  if (gpcOn() || readStored() === 'decline') { clearNonEssentialStorage(); stopMetaPixel(); }
  if (trackingAllowed()) loadTrackers();

  function boot() {
    injectStyles();
    if (!readStored()) showBanner(false);
    setupMaps();
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('click', onClick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.rrcConsent = {
    getChoice: function () {
      if (gpcOn()) return 'decline';
      return readStored();
    },
    openSettings: function (trigger) {
      lastTrigger = trigger || document.activeElement;
      showBanner(true);
    }
  };
})();
