/* Shauna Lane in-page website editor */
(() => {
  if (new URLSearchParams(location.search).get('edit') !== '1') return;

  let pendingChanges = 0;
  const editedText = new Map();
  const editedPhotos = new Map();
  // 1. INJECT STYLES
  const style = document.createElement('style');
  style.id = 'sl-admin-styles';
  style.textContent = `
    /* Magic Floating Admin Bar */
    .sl-admin-bar {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 2147483647;
      background: rgba(24, 21, 18, 0.96);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 999px;
      padding: 8px 18px;
      display: flex;
      align-items: center;
      gap: 14px;
      box-shadow: 0 16px 45px rgba(0, 0, 0, 0.5);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #fff;
      font-size: 13px;
      animation: slSlideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1);
      max-width: 95vw;
      flex-wrap: wrap;
      justify-content: center;
    }
    @keyframes slSlideUp {
      from { transform: translate(-50%, 40px); opacity: 0; }
      to { transform: translate(-50%, 0); opacity: 1; }
    }
    .sl-admin-status {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      letter-spacing: 0.02em;
      white-space: nowrap;
    }
    .sl-admin-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #00d26a;
      box-shadow: 0 0 10px #00d26a;
      animation: slPulse 2s infinite;
    }
    @keyframes slPulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.6; transform: scale(1.15); }
    }
    .sl-admin-page-select {
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.2);
      color: #fff;
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      outline: none;
      cursor: pointer;
    }
    .sl-admin-page-select option {
      background: #181512;
      color: #fff;
    }
    .sl-admin-counter {
      color: rgba(255, 255, 255, 0.7);
      font-size: 12px;
      background: rgba(255, 255, 255, 0.1);
      padding: 4px 10px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .sl-admin-counter.has-changes {
      background: rgba(255, 110, 180, 0.25);
      color: #ff8ec7;
      font-weight: 700;
    }
    .sl-admin-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .sl-admin-btn {
      border: 0;
      border-radius: 999px;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      padding: 8px 16px;
      transition: all 0.2s ease;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      text-decoration: none;
      white-space: nowrap;
    }
    .sl-admin-btn-publish {
      background: linear-gradient(135deg, #00d26a 0%, #00a854 100%);
      color: #fff;
      box-shadow: 0 4px 14px rgba(0, 210, 106, 0.35);
    }
    .sl-admin-btn-publish:hover {
      transform: translateY(-1px);
      box-shadow: 0 6px 18px rgba(0, 210, 106, 0.45);
    }
    .sl-admin-btn-publish:disabled {
      opacity: 0.6;
      cursor: not-allowed;
      transform: none;
    }
    .sl-admin-btn-settings, .sl-admin-btn-exit {
      background: rgba(255, 255, 255, 0.1);
      color: rgba(255, 255, 255, 0.85);
    }
    .sl-admin-btn-settings:hover, .sl-admin-btn-exit:hover {
      background: rgba(255, 255, 255, 0.2);
      color: #fff;
    }

    /* Editable Element Outlines */
    .sl-editable-active {
      outline: 2px dashed rgba(255, 110, 180, 0.55) !important;
      outline-offset: 3px !important;
      border-radius: 3px !important;
      cursor: text !important;
      transition: outline 0.2s ease, background 0.2s ease !important;
    }
    .sl-editable-active:hover {
      outline: 2px dashed #ff6eb4 !important;
      background: rgba(255, 110, 180, 0.06) !important;
    }
    .sl-editable-active:focus {
      outline: 2px solid #00d26a !important;
      background: transparent !important;
    }

    /* Editable Image Overlays */
    .sl-img-container {
      position: relative !important;
      display: inline-block !important;
    }
    .sl-img-badge {
      position: absolute;
      top: 12px;
      right: 12px;
      background: rgba(24, 21, 18, 0.88);
      color: #fff;
      backdrop-filter: blur(8px);
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      border: 1px solid rgba(255, 255, 255, 0.25);
      cursor: pointer;
      display: none;
      z-index: 1000;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      transition: all 0.2s ease;
    }
    .sl-img-container:hover .sl-img-badge {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .sl-img-badge:hover {
      background: #ff6eb4;
      border-color: #ff6eb4;
      transform: scale(1.05);
    }
    .sl-img-dropzone-active {
      outline: 4px dashed #00d26a !important;
      outline-offset: -4px !important;
      filter: brightness(0.85) !important;
    }

    /* Security Login & Reset Modals */
    .sl-modal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(18, 15, 12, 0.85);
      backdrop-filter: blur(14px);
      z-index: 2147483647;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      animation: slFadeIn 0.25s ease;
    }
    @keyframes slFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .sl-modal-dialog {
      background: #FAF1E4;
      border: 1px solid #d4c2b2;
      border-radius: 18px;
      padding: 32px 36px;
      width: 100%;
      max-width: 440px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
      text-align: center;
      color: #181512;
    }
    .sl-modal-dialog h3 {
      font-size: 24px;
      margin: 0 0 8px;
      font-family: 'Gelasio', Georgia, serif;
    }
    .sl-modal-dialog p {
      font-size: 13px;
      color: #6e5a4e;
      margin: 0 0 18px;
      line-height: 1.5;
    }
    .sl-modal-input {
      width: 100%;
      box-sizing: border-box;
      padding: 12px 16px;
      border-radius: 10px;
      border: 1px solid #c2b09f;
      font-size: 15px;
      margin-bottom: 12px;
      font-family: inherit;
      outline: none;
      background: #fff;
    }
    .sl-modal-input.pin-style {
      font-size: 20px;
      letter-spacing: 0.25em;
      text-align: center;
    }
    .sl-modal-input:focus {
      border-color: #ff6eb4;
      box-shadow: 0 0 0 3px rgba(255, 110, 180, 0.2);
    }
    .sl-email-pills {
      display: flex;
      gap: 6px;
      margin-bottom: 10px;
    }
    .sl-email-pill {
      flex: 1;
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid #c2b09f;
      background: rgba(255, 255, 255, 0.5);
      font-size: 12px;
      font-weight: 700;
      color: #6e5a4e;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .sl-email-pill.active {
      background: #181512;
      color: #fff;
      border-color: #181512;
    }
    .sl-modal-btn {
      width: 100%;
      padding: 12px;
      border: 0;
      border-radius: 10px;
      background: #181512;
      color: #fff;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.2s ease;
      margin-bottom: 8px;
    }
    .sl-modal-btn:hover {
      background: #ff6eb4;
    }
    .sl-modal-btn-subtle {
      background: transparent;
      color: #6e5a4e;
      font-size: 12px;
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
      border: 0;
      padding: 4px;
      margin: 4px 0;
      display: inline-block;
    }
    .sl-modal-btn-subtle:hover {
      color: #ff6eb4;
    }
    .sl-modal-error {
      color: #d93838;
      font-size: 12px;
      margin: 8px 0;
      display: none;
      background: #ffebeb;
      padding: 6px 12px;
      border-radius: 6px;
    }
    .sl-modal-success {
      color: #0b7e40;
      font-size: 12px;
      margin: 8px 0;
      display: none;
      background: #e6f7ee;
      padding: 8px 12px;
      border-radius: 6px;
      line-height: 1.4;
    }

    /* Notification Toast */
    .sl-toast {
      position: fixed;
      top: 24px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(24, 21, 18, 0.94);
      color: #fff;
      backdrop-filter: blur(12px);
      padding: 12px 24px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 700;
      z-index: 2147483647;
      box-shadow: 0 10px 30px rgba(0,0,0,0.3);
      display: flex;
      align-items: center;
      gap: 10px;
      border: 1px solid rgba(255,255,255,0.15);
      animation: slSlideDown 0.3s ease;
    }
    @keyframes slSlideDown {
      from { transform: translate(-50%, -30px); opacity: 0; }
      to { transform: translate(-50%, 0); opacity: 1; }
    }
  `;
  document.head.appendChild(style);

  // Helper: Toast
  const showToast = (msg, duration = 3500) => {
    const existing = document.getElementById('slToast');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.id = 'slToast';
    toast.className = 'sl-toast';
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  };

  // Helper: Get Current Page File Name
  const getCurrentPagePath = () => {
    let p = window.location.pathname;
    if (p.endsWith('/')) p += 'index.html';
    if (!p.endsWith('.html')) p += '.html';
    return p.replace(/^\//, '') || 'index.html';
  };

  const request = async (action, body) => {
    const response = await fetch('/api/admin/' + action, body === undefined ? {
      cache: 'no-store'
    } : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.error || 'The editor could not complete this request.');
    }
    return data;
  };

  const promptSecurityModal = () => new Promise((resolve) => {
    const modal = document.createElement('div');
    modal.className = 'sl-modal-overlay';
    modal.id = 'slSecurityModal';
    modal.innerHTML = `
      <form class="sl-modal-dialog">
        <h3>Website Editor Login</h3>
        <p>Sign in with a one-time code sent to your email.</p>
        <label for="slEditorEmail">Administrator email</label>
        <input class="sl-modal-input" id="slEditorEmail" type="email" autocomplete="email" required>
        <div id="slEditorCodeField" hidden>
          <label for="slEditorCode">Six-digit code</label>
          <input class="sl-modal-input pin-style" id="slEditorCode" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" disabled>
        </div>
        <p id="slEditorMessage" role="status"></p>
        <button class="sl-modal-btn" type="submit">Send login code</button>
        <button class="sl-modal-btn" id="slEditorRestart" type="button" hidden>Use a different email or request another code</button>
      </form>`;
    document.body.appendChild(modal);
    const form = modal.querySelector('form');
    const email = modal.querySelector('#slEditorEmail');
    const code = modal.querySelector('#slEditorCode');
    const codeField = modal.querySelector('#slEditorCodeField');
    const message = modal.querySelector('#slEditorMessage');
    const submit = form.querySelector('[type="submit"]');
    const restart = modal.querySelector('#slEditorRestart');
    let challenge;
    restart.addEventListener('click', () => {
      challenge = undefined;
      code.value = '';
      code.required = false;
      code.disabled = true;
      codeField.hidden = true;
      email.readOnly = false;
      restart.hidden = true;
      message.textContent = '';
      submit.textContent = 'Send login code';
      email.focus();
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      submit.disabled = true;
      restart.disabled = true;
      message.textContent = '';
      try {
        if (!challenge) {
          ({ challenge } = await request('send-otp', { email: email.value }));
          email.readOnly = true;
          restart.hidden = false;
          codeField.hidden = false;
          code.disabled = false;
          code.required = true;
          submit.textContent = 'Sign in';
          message.textContent = 'Check your email for the one-time code.';
          code.focus();
        } else {
          await request('verify-otp', { email: email.value, code: code.value, challenge });
          modal.remove();
          resolve();
        }
      } catch (error) {
        message.textContent = error.message;
      } finally {
        submit.disabled = false;
        restart.disabled = false;
      }
    });
    email.focus();
  });

  // Match the rendered element to the saved source by tag and sibling position.
  // Elements produced only by runtime scripts do not become editable.
  const sourceElement = (element, source) => {
    const steps = [];
    for (let cursor = element; cursor && cursor !== document.body; cursor = cursor.parentElement) {
      const peers = Array.from(cursor.parentElement?.children ?? []).filter(child => child.tagName === cursor.tagName);
      steps.unshift([cursor.tagName, peers.indexOf(cursor)]);
    }
    let target = source.body;
    for (const [tag, nth] of steps) {
      if (!target) return null;
      target = Array.from(target.children).filter(child => child.tagName === tag)[nth];
    }
    return target ?? null;
  };

  const initEditor = async () => {
    const currentPath = getCurrentPagePath();
    const page = await request('page?path=' + encodeURIComponent(currentPath));
    const source = new DOMParser().parseFromString(page.content, 'text/html');
    let revision = page.revision;
    const publishLabel = page.preview ? 'Publish to Preview' : 'Publish Live';

    // A. Intercept All Internal Links so Edit Mode Persists Seamlessly Across Pages!
    document.querySelectorAll('a[href]').forEach(a => {
      const href = a.getAttribute('href');
      if (href && !href.startsWith('http') && !href.startsWith('#') && !href.startsWith('mailto:') && !href.startsWith('tel:')) {
        if (!href.includes('edit=1')) {
          a.href = href + (href.includes('?') ? '&' : '?') + 'edit=1';
        }
      }
    });

    // B. Inject Magic Floating Toolbar with Built-In Page Switcher
    const bar = document.createElement('div');
    bar.id = 'slAdminBar';
    bar.className = 'sl-admin-bar';
    bar.innerHTML = `
      <div class="sl-admin-status">
        <span class="sl-admin-dot"></span>
        <span>Edit Mode Active</span>
      </div>
      
      <!-- Quick Page Switcher -->
      <select class="sl-admin-page-select" id="slPageSelect" title="Jump to Page">
        <option value="index.html" ${currentPath.includes('index') ? 'selected' : ''}>📄 Home</option>
        <option value="comedy.html" ${currentPath.includes('comedy') ? 'selected' : ''}>🎭 Comedy &amp; Charlie</option>
        <option value="acting.html" ${currentPath.includes('acting') ? 'selected' : ''}>🎬 Acting &amp; Screen</option>
        <option value="tutoring.html" ${currentPath.includes('tutoring') ? 'selected' : ''}>📚 Terra Cotta Tutoring</option>
        <option value="about.html" ${currentPath.includes('about') ? 'selected' : ''}>👤 About</option>
        <option value="podcast.html" ${currentPath.includes('podcast') ? 'selected' : ''}>🎙️ Podcast</option>
        <option value="contact.html" ${currentPath.includes('contact') ? 'selected' : ''}>✉️ Contact</option>
      </select>

      <div class="sl-admin-counter" id="slAdminCounter">0 changes pending</div>
      
      <div class="sl-admin-actions">
        <button id="slAdminPublishBtn" class="sl-admin-btn sl-admin-btn-publish">💾 ${publishLabel}</button>
        <button id="slAdminExitBtn" class="sl-admin-btn sl-admin-btn-exit" title="Exit Edit Mode">✕ Exit</button>
      </div>
    `;
    document.body.appendChild(bar);

    // Page Switcher Navigation
    document.getElementById('slPageSelect').addEventListener('change', (e) => {
      const target = e.target.value;
      if (pendingChanges > 0) {
        if (!confirm('You have unsaved changes on this page. Navigate to another page anyway?')) return;
      }
      window.location.href = '/' + target + '?edit=1';
    });

    const counterEl = document.getElementById('slAdminCounter');
    const publishBtn = document.getElementById('slAdminPublishBtn');
    const exitBtn = document.getElementById('slAdminExitBtn');

    const updateCounter = () => {
      counterEl.textContent = `${pendingChanges} change${pendingChanges === 1 ? '' : 's'} pending`;
      if (pendingChanges > 0) {
        counterEl.classList.add('has-changes');
      } else {
        counterEl.classList.remove('has-changes');
      }
    };

    // C. Make Text Elements In-Page Editable
    const textSelectors = [
      '.editable',
      'h1:not(.no-edit)', 'h2:not(.no-edit)', 'h3:not(.no-edit)',
      'p:not(.no-edit)', 'figcaption:not(.no-edit)',
      '.wc-hero-sub', '.wc-hero-note-card', '.wc-tri-sub',
      '.video-card-body h3', '.video-card-body p'
    ];

    document.querySelectorAll(textSelectors.join(',')).forEach(el => {
      if (el.matches('img') || el.closest('.topbar, #slAdminBar, .version-switcher-dock') ||
          el.querySelector(textSelectors.join(','))) return;
      const target = sourceElement(el, source);
      if (!target || target.textContent.trim() !== el.textContent.trim()) return;

      el.setAttribute('contenteditable', 'plaintext-only');
      el.classList.add('sl-editable-active');

      el.addEventListener('input', () => {
        const fragments = document.createElement('template');
        fragments.innerHTML = el.innerHTML;
        if (fragments.content.querySelector('script, iframe, object, embed, svg')) return;
        editedText.set(target, fragments.innerHTML);
        pendingChanges = editedText.size + editedPhotos.size;
        updateCounter();
      });
    });

    // D. Make All Site Images Click-to-Replace & Drag-and-Drop
    const imageSelectors = [
      'main img',
      'section img',
      'figure img',
      '.wc-container img',
      '.wc-bio-polaroid img',
      '.wc-hero-center img',
      '.wc-polaroid img',
      'img.hero-photo',
      '.photo-float img',
      'img.editable'
    ];

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.style.display = 'none';
    document.body.appendChild(fileInput);

    let activeImgTarget = null;
    const photoTargets = new Map();

    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0] && activeImgTarget) {
        handleImageFile(fileInput.files[0], activeImgTarget);
      }
    });

    const handleImageFile = (file, targetImg) => {
      const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
      const extension = extensions[file.type];
      if (!extension || file.size > 4 * 1024 * 1024 || (!editedPhotos.has(targetImg) && editedPhotos.size >= 4)) {
        showToast('Choose up to four JPG, PNG, WebP, or GIF photos under 4 MB each.');
        return;
      }
      const reader = new FileReader();
      reader.addEventListener('load', () => {
        const filename = crypto.randomUUID() + '.' + extension;
        targetImg.src = reader.result;
        targetImg.removeAttribute('srcset');
        editedPhotos.set(targetImg, { filename, base64: reader.result });
        pendingChanges = editedText.size + editedPhotos.size;
        updateCounter();
        showToast('Photo updated.');
      });
      reader.readAsDataURL(file);
    };

    document.querySelectorAll(imageSelectors.join(',')).forEach(img => {
      if (img.closest('#slAdminBar, .topbar')) return;
      const target = sourceElement(img, source);
      if (!target || target.getAttribute('src') !== img.getAttribute('src')) return;
      photoTargets.set(img, target);

      const parent = img.parentElement;
      if (!parent.classList.contains('sl-img-container')) {
        parent.classList.add('sl-img-container');
      }

      const badge = document.createElement('button');
      badge.className = 'sl-img-badge';
      badge.type = 'button';
      badge.innerHTML = '📷 Change Photo';
      parent.appendChild(badge);

      badge.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        activeImgTarget = img;
        fileInput.click();
      });

      ['dragenter', 'dragover'].forEach(eventName => {
        img.addEventListener(eventName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          img.classList.add('sl-img-dropzone-active');
        });
      });

      ['dragleave', 'drop'].forEach(eventName => {
        img.addEventListener(eventName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          img.classList.remove('sl-img-dropzone-active');
        });
      });

      img.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleImageFile(e.dataTransfer.files[0], img);
        }
      });
    });

    exitBtn.addEventListener('click', async () => {
      if (pendingChanges > 0 && !confirm('Exit without saving your changes?')) return;
      try {
        await request('logout', {});
        const next = new URL(location.href);
        next.searchParams.delete('edit');
        location.href = next;
      } catch (error) {
        showToast(error.message, 6000);
      }
    });

    publishBtn.addEventListener('click', async () => {
      if (pendingChanges === 0) {
        showToast('There are no changes to publish.');
        return;
      }
      publishBtn.disabled = true;
      publishBtn.textContent = 'Publishing…';
      const sentText = [...editedText];
      const sentPhotos = [...editedPhotos];
      try {
        for (const [target, markup] of sentText) target.innerHTML = markup;
        for (const [image, edit] of sentPhotos) {
          const target = photoTargets.get(image);
          target.setAttribute('src', 'assets/' + edit.filename);
          target.removeAttribute('srcset');
        }
        const result = await request('save', {
          path: currentPath,
          revision,
          content: '<!doctype html>\n' + source.documentElement.outerHTML,
          images: sentPhotos.map(([, edit]) => edit)
        });
        revision = result.revision;
        for (const [target, markup] of sentText) {
          if (editedText.get(target) === markup) editedText.delete(target);
        }
        for (const [image, edit] of sentPhotos) {
          if (editedPhotos.get(image) === edit) editedPhotos.delete(image);
        }
        pendingChanges = editedText.size + editedPhotos.size;
        updateCounter();
        showToast(page.preview ? 'Saved to the preview branch. The live site was not updated.' : 'Saved. The live site will update when deployment finishes.', 6000);
      } catch (error) {
        showToast(error.message, 8000);
      } finally {
        publishBtn.disabled = false;
        publishBtn.textContent = publishLabel;
      }
    });

    showToast('Edit Mode Ready. Click a supported text field or image to edit it.');
  };

  (async () => {
    try {
      try {
        await request('session');
      } catch {
        await promptSecurityModal();
      }
      await initEditor();
    } catch (error) {
      showToast(error.message, 9000);
    }
  })();
})();
