(() => {
  'use strict';

  function initThreadsBrowserHint() {
    const ua = navigator.userAgent || '';
    const ios = /iPhone|iPad|iPod/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(ua);
    // Barcelona is the Threads app's UA marker. A social referrer alone does
    // not identify an in-app browser: Safari can retain that referrer too.
    if ((!ios && !android) || !/\b(?:Barcelona\b|Threads\b|ThreadsWebView\b)/i.test(ua)) return;

    const hint = document.getElementById('threadsBrowserHint');
    if (!hint) return;
    const dismissalKey = 'taipei_threads_browser_hint_dismissed_v1';
    let dismissed = false;
    try { dismissed = sessionStorage.getItem(dismissalKey) === '1'; } catch (_) {}
    if (dismissed) return;

    const pageUrl = new URL(window.location.href);
    if (!/^https?:$/.test(pageUrl.protocol)) return;
    const description = document.getElementById('threadsBrowserDescription');
    const openButton = document.getElementById('threadsOpenBrowser');
    const copyButton = document.getElementById('threadsCopyLink');
    const dismissButton = document.getElementById('threadsDismissHint');
    const guide = document.getElementById('threadsBrowserGuide');
    const status = document.getElementById('threadsBrowserStatus');
    const manualCopy = document.getElementById('threadsManualCopy');
    const urlInput = document.getElementById('threadsPageUrl');
    description.textContent = `Threads 內建瀏覽器若顯示異常，可改用${ios ? ' Safari ' : '手機瀏覽器'}開啟。`;
    openButton.textContent = ios ? '以 Safari 開啟' : '以外部瀏覽器開啟';
    urlInput.value = pageUrl.href;

    // Show before the map's opening title. Keep this non-modal and preserve focus.
    hint.hidden = false;

    function dismissHint() {
      dismissed = true;
      hint.hidden = true;
      try { sessionStorage.setItem(dismissalKey, '1'); } catch (_) {}
      if (hint.contains(document.activeElement)) {
        document.getElementById('bookCoverButton')?.focus({ preventScroll: true });
      }
      window.startTitleIntro?.();
    }

    // Consume the complete gesture so controls never select a road underneath.
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchmove', 'touchend', 'click', 'dblclick', 'wheel']) {
      hint.addEventListener(type, event => event.stopPropagation(), { passive: true });
    }
    hint.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        dismissHint();
      }
    });
    dismissButton.addEventListener('click', dismissHint);

    openButton.addEventListener('click', () => {
      // Show the fallback before attempting navigation; app schemes may be
      // blocked silently. A returned window reference is not proof of success.
      guide.hidden = false;
      try {
        if (ios) {
          const safariUrl = pageUrl.href.replace(/^https?:/, `x-safari-${pageUrl.protocol}`);
          window.open(safariUrl, '_blank', 'noopener,noreferrer');
        } else {
          const scheme = pageUrl.protocol.slice(0, -1);
          const data = pageUrl.href.slice(pageUrl.protocol.length + 2);
          const intentUrl = `intent://${data}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(pageUrl.href)};end`;
          window.location.assign(intentUrl);
        }
      } catch (_) {
        // Keep the original page usable if this app refuses external schemes.
      }
    });

    function copyWithSelection() {
      const previousFocus = document.activeElement;
      const field = document.createElement('textarea');
      field.value = pageUrl.href;
      field.setAttribute('readonly', '');
      field.style.cssText = 'position:fixed;left:-9999px;top:0;font-size:16px;';
      document.body.appendChild(field);
      let copied = false;
      try {
        field.focus({ preventScroll: true });
        field.select();
        field.setSelectionRange(0, field.value.length);
        copied = Boolean(document.execCommand && document.execCommand('copy'));
      } catch (_) {}
      field.remove();
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus({ preventScroll: true });
      return copied;
    }

    copyButton.addEventListener('click', async () => {
      copyButton.disabled = true;
      let copied = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(pageUrl.href);
          copied = true;
        }
      } catch (_) {}
      if (dismissed) { copyButton.disabled = false; return; }
      if (!copied) copied = copyWithSelection();
      manualCopy.hidden = copied;
      status.textContent = copied
        ? `網址已複製，請貼到${ios ? ' Safari ' : '手機瀏覽器'}開啟。`
        : '無法自動複製，可以手動選取網址。';
      if (!copied) {
        urlInput.focus({ preventScroll: true });
        urlInput.select();
        urlInput.setSelectionRange(0, urlInput.value.length);
      }
      copyButton.disabled = false;
    });
  }

  // This script follows the hint markup and precedes the map script, so the
  // title can check its visibility even on a slow or uncached first visit.
  initThreadsBrowserHint();
})();
