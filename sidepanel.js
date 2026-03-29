// ScreenSage AI - Side Panel JavaScript

class ScreenSageApp {
  constructor() {
    this.currentModel = 'nemotron';
    this.currentScreenshot = null;
    this.conversationHistory = [];
    this.isProcessing = false;

    this.initElements();
    this.initEventListeners();
  }

  initElements() {
    this.chatArea = document.getElementById('chatArea');
    this.welcomeScreen = document.getElementById('welcomeScreen');
    this.userInput = document.getElementById('userInput');
    this.sendBtn = document.getElementById('sendBtn');
    this.captureBtn = document.getElementById('captureBtn');
    this.captureStatus = document.getElementById('captureStatus');
    this.clearChatBtn = document.getElementById('clearChat');
    this.screenshotPreview = document.getElementById('screenshotPreview');
    this.screenshotImage = document.getElementById('screenshotImage');
    this.removeScreenshotBtn = document.getElementById('removeScreenshot');
    this.modelBtns = document.querySelectorAll('.model-btn');
    this.quickActions = document.querySelectorAll('.quick-action');
  }

  initEventListeners() {
    // Send message
    this.sendBtn.addEventListener('click', () => this.sendMessage());

    // Input handling
    this.userInput.addEventListener('input', () => {
      this.autoResize();
      this.updateSendBtn();
    });

    this.userInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!this.sendBtn.disabled) {
          this.sendMessage();
        }
      }
    });

    // Capture screen
    this.captureBtn.addEventListener('click', () => this.captureScreen());

    // Clear chat
    this.clearChatBtn.addEventListener('click', () => this.clearChat());

    // Remove screenshot
    this.removeScreenshotBtn.addEventListener('click', () => this.removeScreenshot());

    // Model selection
    this.modelBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        this.modelBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentModel = btn.dataset.model;
      });
    });

    // Quick actions
    this.quickActions.forEach(btn => {
      btn.addEventListener('click', () => {
        const prompt = btn.dataset.prompt;
        this.userInput.value = prompt;
        this.autoResize();
        this.updateSendBtn();
        // Auto-capture and send
        this.captureAndSend(prompt);
      });
    });
  }

  autoResize() {
    this.userInput.style.height = 'auto';
    this.userInput.style.height = Math.min(this.userInput.scrollHeight, 120) + 'px';
  }

  updateSendBtn() {
    this.sendBtn.disabled = !this.userInput.value.trim() || this.isProcessing;
  }

  async captureScreen() {
    if (this.captureBtn.classList.contains('loading')) return;

    this.captureBtn.classList.add('loading');

    try {
      // Get the active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      const response = await chrome.runtime.sendMessage({
        action: 'captureScreen',
        tabId: tab.id
      });

      if (response.success) {
        this.currentScreenshot = response.dataUrl;
        this.showScreenshotPreview(response.dataUrl);
        this.captureBtn.classList.add('captured');
      } else {
        this.showError('Failed to capture screen: ' + response.error);
      }
    } catch (err) {
      this.showError('Capture error: ' + err.message);
    } finally {
      this.captureBtn.classList.remove('loading');
    }
  }

  showScreenshotPreview(dataUrl) {
    this.screenshotImage.src = dataUrl;
    this.screenshotPreview.classList.remove('hidden');
  }

  removeScreenshot() {
    this.currentScreenshot = null;
    this.screenshotPreview.classList.add('hidden');
    this.screenshotImage.src = '';
    this.captureBtn.classList.remove('captured');
  }

  async captureAndSend(prompt) {
    await this.captureScreen();
    if (this.currentScreenshot) {
      this.userInput.value = prompt;
      this.autoResize();
      this.sendMessage();
    }
  }

  async sendMessage() {
    const question = this.userInput.value.trim();
    if (!question || this.isProcessing) return;

    this.isProcessing = true;
    this.updateSendBtn();

    if (this.welcomeScreen) {
      this.welcomeScreen.remove();
      this.welcomeScreen = null;
    }

    if (!this.currentScreenshot) {
      await this.captureScreen();
    }

    this.addMessage('user', question, this.currentScreenshot);
    this.userInput.value = '';
    this.autoResize();

    const resultMessageId = 'msg-' + Date.now();
    const typingEl = this.addTypingIndicator();
    let currentAssistantEl = null;
    let fullContent = '';

    const port = chrome.runtime.connect({ name: 'chatStream' });

    port.onMessage.addListener((msg) => {
      if (msg.event === 'start') {
        typingEl.remove();
        // Create an empty assistant message where chunks will be appended
        currentAssistantEl = this.createEmptyAssistantMessage(resultMessageId);
      } else if (msg.event === 'chunk') {
        if (!currentAssistantEl && typingEl) {
          typingEl.remove();
          currentAssistantEl = this.createEmptyAssistantMessage(resultMessageId);
        }
        
        fullContent = msg.fullText;
        const contentContainer = currentAssistantEl.querySelector('.message-content .text-container');
        if (contentContainer) {
          contentContainer.innerHTML = this.parseMarkdown(fullContent);
        }
        this.scrollToBottom();
      } else if (msg.event === 'reasoning') {
        const reasoningContainer = currentAssistantEl.querySelector('.message-content .reasoning-stats');
        if (reasoningContainer) {
           reasoningContainer.innerText = `[Reasoning tokens: ${msg.tokens}]`;
           reasoningContainer.style.display = 'block';
        }
      } else if (msg.event === 'done') {
        this.conversationHistory.push(
          { role: 'user', content: question },
          { role: 'assistant', content: msg.fullResponse || fullContent }
        );
        if (this.conversationHistory.length > 20) {
          this.conversationHistory = this.conversationHistory.slice(-20);
        }
        this.isProcessing = false;
        this.updateSendBtn();
        port.disconnect();
      } else if (msg.event === 'error') {
        if (typingEl && document.body.contains(typingEl)) typingEl.remove();
        this.showError(msg.error || 'Failed to get response');
        this.isProcessing = false;
        this.updateSendBtn();
        port.disconnect();
      }
    });

    try {
      port.postMessage({
        action: 'askAI',
        model: this.currentModel,
        question: question,
        imageDataUrl: this.currentScreenshot,
        conversationHistory: this.conversationHistory
      });
    } catch (err) {
      typingEl.remove();
      this.showError('Error: ' + err.message);
      this.isProcessing = false;
      this.updateSendBtn();
    }
  }

  createEmptyAssistantMessage(id) {
    const messageEl = document.createElement('div');
    messageEl.className = `message assistant`;
    messageEl.id = id;

    const avatarEl = document.createElement('div');
    avatarEl.className = 'message-avatar';
    avatarEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;

    const contentEl = document.createElement('div');
    contentEl.className = 'message-content';

    const modelName = this.currentModel === 'nemotron' ? 'Nemotron Nano 12B' : 'Gemma 3 27B';
    const dotClass = this.currentModel === 'nemotron' ? 'nemotron' : 'gemma3';
    const labelEl = document.createElement('div');
    labelEl.className = 'model-label';
    labelEl.innerHTML = `<span class="model-dot ${dotClass}" style="width:6px;height:6px;display:inline-block;border-radius:50%;"></span> ${modelName}`;
    contentEl.appendChild(labelEl);

    const textContainer = document.createElement('div');
    textContainer.className = 'text-container';
    contentEl.appendChild(textContainer);
    
    const reasoningStats = document.createElement('div');
    reasoningStats.className = 'reasoning-stats';
    reasoningStats.style.fontSize = '10px';
    reasoningStats.style.color = 'var(--accent-indigo)';
    reasoningStats.style.marginTop = '6px';
    reasoningStats.style.display = 'none';
    contentEl.appendChild(reasoningStats);

    messageEl.appendChild(avatarEl);
    messageEl.appendChild(contentEl);
    this.chatArea.appendChild(messageEl);
    this.scrollToBottom();

    return messageEl;
  }

  addMessage(role, content, screenshotUrl = null) {
    const messageEl = document.createElement('div');
    messageEl.className = `message ${role}`;

    const avatarEl = document.createElement('div');
    avatarEl.className = 'message-avatar';
    
    if (role === 'user') {
      avatarEl.textContent = 'Y';
    } else {
      avatarEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;
    }

    const contentEl = document.createElement('div');
    contentEl.className = 'message-content';

    if (role === 'assistant') {
      // Add model label
      const modelName = this.currentModel === 'nemotron' ? 'Nemotron Nano 12B' : 'Gemma 3 27B';
      const dotClass = this.currentModel === 'nemotron' ? 'nemotron' : 'gemma3';
      const labelEl = document.createElement('div');
      labelEl.className = 'model-label';
      labelEl.innerHTML = `<span class="model-dot ${dotClass}" style="width:6px;height:6px;display:inline-block;border-radius:50%;"></span> ${modelName}`;
      contentEl.appendChild(labelEl);
    }

    // Add screenshot thumbnail for user messages
    if (screenshotUrl && role === 'user') {
      const img = document.createElement('img');
      img.src = screenshotUrl;
      img.className = 'message-screenshot';
      img.alt = 'Screenshot';
      contentEl.appendChild(img);
    }

    // Parse and add content
    const textEl = document.createElement('div');
    textEl.innerHTML = this.parseMarkdown(content);
    contentEl.appendChild(textEl);

    messageEl.appendChild(avatarEl);
    messageEl.appendChild(contentEl);
    this.chatArea.appendChild(messageEl);
    this.scrollToBottom();
  }

  addTypingIndicator() {
    const el = document.createElement('div');
    el.className = 'message assistant';
    el.innerHTML = `
      <div class="message-avatar">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
      </div>
      <div class="message-content">
        <div class="typing-indicator">
          <span></span><span></span><span></span>
        </div>
      </div>
    `;
    this.chatArea.appendChild(el);
    this.scrollToBottom();
    return el;
  }

  showError(message) {
    const el = document.createElement('div');
    el.className = 'error-message';
    el.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"></circle>
        <line x1="15" y1="9" x2="9" y2="15"></line>
        <line x1="9" y1="9" x2="15" y2="15"></line>
      </svg>
      <span>${this.escapeHtml(message)}</span>
    `;
    this.chatArea.appendChild(el);
    this.scrollToBottom();
  }

  clearChat() {
    this.conversationHistory = [];
    this.chatArea.innerHTML = '';
    this.removeScreenshot();
    
    // Re-add welcome screen
    const welcomeHTML = `
      <div class="welcome-screen" id="welcomeScreen">
        <div class="welcome-icon">
          <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="8" y="8" width="64" height="64" rx="16" stroke="url(#wg2)" stroke-width="3" opacity="0.3"/>
            <rect x="16" y="16" width="48" height="48" rx="12" stroke="url(#wg2)" stroke-width="2.5"/>
            <circle cx="30" cy="34" r="4" fill="url(#wg2)"/>
            <path d="M20 52L32 40L40 48L52 36L60 44V56C60 58.2091 58.2091 60 56 60H24C21.7909 60 20 58.2091 20 56V52Z" fill="url(#wg2)" opacity="0.4"/>
            <circle cx="56" cy="14" r="8" fill="#818cf8" opacity="0.8"/>
            <path d="M53 14H59M56 11V17" stroke="white" stroke-width="1.5" stroke-linecap="round"/>
            <defs>
              <linearGradient id="wg2" x1="8" y1="8" x2="72" y2="72">
                <stop stop-color="#818cf8"/>
                <stop offset="1" stop-color="#c084fc"/>
              </linearGradient>
            </defs>
          </svg>
        </div>
        <h2>What do you see?</h2>
        <p>Capture your screen and ask me anything about it. I'll analyze the content and help you understand what's there.</p>
        <div class="quick-actions">
          <button class="quick-action" data-prompt="What's on my screen right now?">
            <span>👁️</span> What's on screen?
          </button>
          <button class="quick-action" data-prompt="Summarize all the text content visible on the screen">
            <span>📝</span> Summarize text
          </button>
          <button class="quick-action" data-prompt="Explain any code or technical content visible on the screen">
            <span>💻</span> Explain code
          </button>
          <button class="quick-action" data-prompt="What actions can I take on this page?">
            <span>🎯</span> Suggest actions
          </button>
        </div>
      </div>
    `;
    this.chatArea.innerHTML = welcomeHTML;
    this.welcomeScreen = document.getElementById('welcomeScreen');
    
    // Re-bind quick action listeners
    this.quickActions = document.querySelectorAll('.quick-action');
    this.quickActions.forEach(btn => {
      btn.addEventListener('click', () => {
        const prompt = btn.dataset.prompt;
        this.userInput.value = prompt;
        this.autoResize();
        this.updateSendBtn();
        this.captureAndSend(prompt);
      });
    });
  }

  parseMarkdown(text) {
    if (!text) return '';
    
    let html = this.escapeHtml(text);

    // Code blocks (``` ... ```)
    html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (match, lang, code) => {
      return `<pre><code class="language-${lang}">${code.trim()}</code></pre>`;
    });

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Bold
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    // Italic
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

    // Headers
    html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');

    // Blockquotes
    html = html.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');

    // Unordered lists
    html = html.replace(/^[\-\*] (.+)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');

    // Ordered lists
    html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');

    // Links
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

    // Horizontal rules
    html = html.replace(/^---$/gm, '<hr>');

    // Line breaks -> paragraphs
    html = html.replace(/\n\n/g, '</p><p>');
    html = html.replace(/\n/g, '<br>');
    html = `<p>${html}</p>`;

    // Clean up empty paragraphs
    html = html.replace(/<p><\/p>/g, '');
    html = html.replace(/<p>(<h[1-3]>)/g, '$1');
    html = html.replace(/(<\/h[1-3]>)<\/p>/g, '$1');
    html = html.replace(/<p>(<pre>)/g, '$1');
    html = html.replace(/(<\/pre>)<\/p>/g, '$1');
    html = html.replace(/<p>(<ul>)/g, '$1');
    html = html.replace(/(<\/ul>)<\/p>/g, '$1');
    html = html.replace(/<p>(<blockquote>)/g, '$1');
    html = html.replace(/(<\/blockquote>)<\/p>/g, '$1');
    html = html.replace(/<p>(<hr>)<\/p>/g, '$1');

    return html;
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  scrollToBottom() {
    requestAnimationFrame(() => {
      this.chatArea.scrollTop = this.chatArea.scrollHeight;
    });
  }
}

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
  window.app = new ScreenSageApp();
});
