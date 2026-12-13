(function () {
  'use strict';
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('primary-nav');
  if (header && toggle && nav) {
    header.classList.add('js-nav');
    toggle.hidden = false;
    function setMenu(open) {
      header.classList.toggle('menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.querySelector('span').textContent = open ? '−' : '+';
    }
    toggle.addEventListener('click', function () {
      setMenu(toggle.getAttribute('aria-expanded') !== 'true');
    });
    header.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        toggle.focus();
      }
    });
    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) setMenu(false);
    });
  }
  document.querySelectorAll('a[data-journey]').forEach(function (link) {
    link.addEventListener('click', function () {
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'setup_journey_click', { journey_step: link.getAttribute('data-journey') });
      }
    });
  });
  document.querySelectorAll('a[data-product-id]').forEach(function (link) {
    link.addEventListener('click', function () {
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'merchant_click', {
          product_id: link.getAttribute('data-product-id'),
          merchant: link.getAttribute('data-merchant'),
          link_type: 'non_affiliate',
          transport_type: 'beacon'
        });
      }
    });
  });

  // affiliate_click: every outbound store button (Amazon, Awin merchants, finder and quiz results).
  var STORE_HOSTS = {
    'amazon.com': 'amazon', 'amzn.to': 'amazon', 'amzn.com': 'amazon',
    'letpot.com': 'letpot', 'trueleafmarket.com': 'trueleafmarket',
    'highmowingseeds.com': 'highmowing', 'plantaddicts.com': 'plantaddicts'
  };
  var AWIN_MERCHANTS = { '47605': 'letpot', '124042': 'trueleafmarket' };
  function hostOf(url) {
    try { return new URL(url, location.href).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { return ''; }
  }
  function knownStore(host) {
    for (var key in STORE_HOSTS) {
      if (host === key || host.slice(-(key.length + 1)) === '.' + key) return STORE_HOSTS[key];
    }
    return '';
  }
  function storeFor(link) {
    var href = link.getAttribute('href') || '';
    if (!/^https?:\/\//i.test(href)) return '';
    var host = hostOf(href);
    if (!host || host === 'smallspacegreens.com' || /\.smallspacegreens\.com$/.test(host)) return '';
    if (host === 'awin1.com') {
      var u;
      try { u = new URL(href); } catch (e) { return 'awin'; }
      var dest = knownStore(hostOf(u.searchParams.get('ued') || 'https://invalid.invalid/'));
      return dest || AWIN_MERCHANTS[u.searchParams.get('awinmid')] || 'awin';
    }
    var known = knownStore(host);
    if (known) {
      // Merchant homepages linked from photo credits are not store buttons.
      var rel = (link.getAttribute('rel') || '') + ' ' + (link.className || '');
      if (/sponsored|buy|cta|button/.test(rel) || link.hasAttribute('data-amazon')) return known;
      return '';
    }
    var relAttr = link.getAttribute('rel') || '';
    if (/\bsponsored\b/.test(relAttr)) return host;
    return '';
  }
  function cleanText(el) {
    if (!el) return '';
    var clone = el.cloneNode(true);
    clone.querySelectorAll('.sr-only, script, style').forEach(function (n) { n.remove(); });
    return (clone.textContent || '').replace(/\s+/g, ' ').trim();
  }
  var CARD_SELECTOR = 'li.pick, .result-pack, article, .static-product, .optional-product, .finder-extra, .result-copy, .result-layout, [data-shopping-product], [data-product]';
  function cardOf(link) {
    return link.closest(CARD_SELECTOR);
  }
  function productName(link, card) {
    var name = '';
    var pack = link.closest('.result-pack');
    if (pack) name = cleanText(pack.querySelector('.result-pack-product'));
    if (!name && card) {
      name = cleanText(card.querySelector('.pick-name, h3, .product-brand')) || cleanText(card.querySelector('h2, h1'));
    }
    if (!name) {
      var block = link.closest('p, div, section, li') || link;
      var prev = block;
      while (prev && !name) {
        var kid = prev.querySelector && prev !== block ? prev.querySelector('.result-pack-product, h3') : null;
        if (kid) name = cleanText(kid);
        prev = prev.previousElementSibling;
        if (prev && !name && /^H[1-4]$/.test(prev.tagName)) name = cleanText(prev);
      }
    }
    if (!name) {
      var scope = link.closest('section, article, div');
      if (scope) name = cleanText(scope.querySelector('h3, h2'));
    }
    if (!name) name = cleanText(link);
    return name.slice(0, 100);
  }
  function sectionHeading(link) {
    var headings = document.querySelectorAll('h1, h2');
    var best = '';
    for (var i = 0; i < headings.length; i++) {
      var h = headings[i];
      if (h.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING) best = cleanText(h);
    }
    if (!best) {
      var section = link.closest('section[aria-label]');
      if (section) best = section.getAttribute('aria-label');
    }
    return (best || '').slice(0, 100);
  }
  function cardPosition(link, card) {
    var links = Array.prototype.filter.call(document.querySelectorAll('a[href]'), function (a) { return !!storeFor(a); });
    var cards = [];
    links.forEach(function (a) {
      var c = cardOf(a) || a;
      if (cards.indexOf(c) === -1) cards.push(c);
    });
    var target = card || link;
    var idx = cards.indexOf(target);
    if (idx === -1) idx = cards.indexOf(link);
    return idx + 1;
  }
  function onStoreClick(event) {
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link) return;
    var store = storeFor(link);
    if (!store) return;
    try {
      var card = cardOf(link);
      var product = productName(link, card);
      var params = {
        store: store,
        product_name: product,
        page_path: location.pathname,
        card_position: cardPosition(link, card),
        section_heading: sectionHeading(link),
        link_url: link.href,
        transport_type: 'beacon'
      };
      if (typeof window.gtag === 'function') window.gtag('event', 'affiliate_click', params);
      if (typeof window.clarity === 'function') {
        window.clarity('event', 'affiliate_click');
        window.clarity('set', 'product', product);
      }
    } catch (e) {}
  }
  document.addEventListener('click', onStoreClick, true);
  document.addEventListener('auxclick', function (event) {
    if (event.button === 1) onStoreClick(event);
  }, true);
})();
