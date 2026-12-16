/*
 * PhysioVisit - Cookiebanner + Google Consent Mode v2
 * -----------------------------------------------------
 * De standaard-toestemming ("denied") wordt per pagina inline in de <head>
 * gezet, vóór de gtag-config, zodat GA4 en Google Ads pas meten/laden na
 * expliciete toestemming. Dit script toont de banner en werkt de toestemming
 * bij op basis van de keuze van de bezoeker. De keuze wordt bewaard in
 * localStorage, zodat de banner nadien niet opnieuw verschijnt.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'pv_cookie_consent'; // waarde: 'granted' of 'denied'
  var STYLE_ID = 'pv-cookie-consent-style';
  var BANNER_ID = 'pv-cookie-consent';

  function gtag() {
    window.dataLayer = window.dataLayer || [];
    // Gebruik de bestaande gtag indien aanwezig, anders een veilige fallback.
    if (typeof window.gtag === 'function') {
      window.gtag.apply(window, arguments);
    } else {
      window.dataLayer.push(arguments);
    }
  }

  function updateConsent(granted) {
    var state = granted ? 'granted' : 'denied';
    gtag('consent', 'update', {
      ad_storage: state,
      ad_user_data: state,
      ad_personalization: state,
      analytics_storage: state
    });
    // Meta/Facebook Pixel (indien aanwezig) dezelfde toestemming geven.
    if (typeof window.fbq === 'function') {
      window.fbq('consent', granted ? 'grant' : 'revoke');
    }
  }

  function store(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch (e) { /* stil */ }
  }

  function read() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  var isFr = (document.documentElement.getAttribute('lang') || 'nl')
    .toLowerCase().indexOf('fr') === 0;

  var T = isFr ? {
    text: 'Nous utilisons des cookies pour améliorer notre site web et pour analyser le trafic et les publicités. Les cookies nécessaires sont toujours actifs ; pour l’analyse et le marketing, nous demandons votre consentement.',
    more: 'Politique de confidentialité',
    moreHref: '/fr/politique-de-confidentialite',
    accept: 'Tout accepter',
    reject: 'Uniquement nécessaires',
    aria: 'Avis relatif aux cookies'
  } : {
    text: 'Wij gebruiken cookies om onze website te verbeteren en om websiteverkeer en advertenties te analyseren. Noodzakelijke cookies zijn altijd actief; voor analyse en marketing vragen wij uw toestemming.',
    more: 'Privacybeleid',
    moreHref: '/privacybeleid',
    accept: 'Alles accepteren',
    reject: 'Alleen noodzakelijke',
    aria: 'Cookiemelding'
  };

  var bodyText = T.text;

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var css =
      '#' + BANNER_ID + '{position:fixed;left:0;right:0;bottom:0;z-index:2000;' +
      'background:#2F2F2F;color:#F5F1E9;padding:1rem 1.25rem;' +
      'box-shadow:0 -2px 16px rgba(0,0,0,.25);font-size:.95rem;line-height:1.6;' +
      'font-family:\'Roboto\',system-ui,-apple-system,sans-serif}' +
      '#' + BANNER_ID + ' .pv-cc-inner{max-width:1140px;margin:0 auto;display:flex;' +
      'flex-wrap:wrap;align-items:center;gap:1rem;justify-content:space-between}' +
      '#' + BANNER_ID + ' p{margin:0;flex:1 1 300px;min-width:260px}' +
      '#' + BANNER_ID + ' a{color:#D4A373;text-decoration:underline}' +
      '#' + BANNER_ID + ' .pv-cc-buttons{display:flex;flex-wrap:wrap;gap:.6rem;flex:0 0 auto}' +
      '#' + BANNER_ID + ' button{cursor:pointer;border:none;border-radius:.5rem;' +
      'padding:.6rem 1.2rem;font-weight:600;font-size:.95rem;font-family:inherit}' +
      '#' + BANNER_ID + ' .pv-cc-accept{background:#D4A373;color:#2F2F2F}' +
      '#' + BANNER_ID + ' .pv-cc-accept:hover{background:#c69460}' +
      '#' + BANNER_ID + ' .pv-cc-reject{background:transparent;color:#F5F1E9;' +
      'border:1px solid #F5F1E9}' +
      '#' + BANNER_ID + ' .pv-cc-reject:hover{background:rgba(245,241,233,.12)}' +
      '@media(max-width:575px){#' + BANNER_ID + ' .pv-cc-buttons{width:100%}' +
      '#' + BANNER_ID + ' .pv-cc-buttons button{flex:1 1 auto}}';
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);
  }

  function removeBanner() {
    var el = document.getElementById(BANNER_ID);
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function buildBanner() {
    if (document.getElementById(BANNER_ID)) return;
    injectStyle();

    var banner = document.createElement('div');
    banner.id = BANNER_ID;
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', T.aria);
    banner.setAttribute('aria-live', 'polite');

    var inner = document.createElement('div');
    inner.className = 'pv-cc-inner';

    var p = document.createElement('p');
    p.appendChild(document.createTextNode(bodyText + ' '));
    var link = document.createElement('a');
    link.href = T.moreHref;
    link.textContent = T.more;
    p.appendChild(link);
    p.appendChild(document.createTextNode('.'));

    var buttons = document.createElement('div');
    buttons.className = 'pv-cc-buttons';

    var reject = document.createElement('button');
    reject.type = 'button';
    reject.className = 'pv-cc-reject';
    reject.textContent = T.reject;
    reject.addEventListener('click', function () {
      updateConsent(false);
      store('denied');
      removeBanner();
    });

    var accept = document.createElement('button');
    accept.type = 'button';
    accept.className = 'pv-cc-accept';
    accept.textContent = T.accept;
    accept.addEventListener('click', function () {
      updateConsent(true);
      store('granted');
      removeBanner();
    });

    buttons.appendChild(reject);
    buttons.appendChild(accept);
    inner.appendChild(p);
    inner.appendChild(buttons);
    banner.appendChild(inner);
    document.body.appendChild(banner);
  }

  var choice = read();
  if (choice === 'granted') {
    updateConsent(true);
    return;
  }
  if (choice === 'denied') {
    // Toestemming eerder geweigerd: standaard blijft 'denied', geen banner.
    return;
  }

  // Nog geen keuze gemaakt: toon de banner.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildBanner);
  } else {
    buildBanner();
  }
})();
