// ScreenSage AI - Background Service Worker

const OPENROUTER_API_KEY = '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';
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

const MODELS = {
  'nemotron': {
    id: 'nvidia/nemotron-nano-12b-v2-vl:free',
    name: 'Nemotron Nano 12B VL',
    icon: '🟢'
  },
  'gemma3': {
    id: 'google/gemma-3-27b-it:free',
    name: 'Gemma 3 27B',
    icon: '🔵'
  }
};

// Open side panel when extension icon is clicked
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

// Listen for long-lived connections for streaming
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'chatStream') {
    port.onMessage.addListener(async (msg) => {
      if (msg.action === 'askAI') {
        try {
          await streamOpenRouter(msg.model, msg.question, msg.imageDataUrl, msg.conversationHistory, port);
        } catch (err) {
          port.postMessage({ event: 'error', error: err.message });
        }
      }
    });
  }
});

// Regular message listener for single requests (like captureScreen)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'captureScreen') {
    captureVisibleTab(message.tabId)
      .then(dataUrl => sendResponse({ success: true, dataUrl }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // Keep channel open for async response
  }

  if (message.action === 'getModels') {
    sendResponse({ models: MODELS });
    return false;
  }
});

async function captureVisibleTab(tabId) {
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(null, {
      format: 'jpeg',
      quality: 70 // slightly lower quality to reduce base64 size
    });
    return dataUrl;
  } catch (err) {
    throw new Error('Failed to capture screen: ' + err.message);
  }
}

async function streamOpenRouter(modelKey, question, imageDataUrl, conversationHistory, port) {
  const model = MODELS[modelKey] || MODELS['nemotron'];
  
  const messages = [];
  const systemPrompt = 'You are ScreenSage AI, a helpful assistant that analyzes screenshots of the user\'s browser screen. Be concise and accurate.';

  // Some strict free provider endpoints reject the "system" role entirely. 
  // For gemma3, we'll bypass it by prepending the instructions into the first user prompt.
  if (modelKey !== 'gemma3') {
    messages.push({
      role: 'system',
      content: systemPrompt
    });
  }

  if (conversationHistory && conversationHistory.length > 0) {
    messages.push(...conversationHistory);
  }

  const userContent = [];
  let currentTextPrompt = question || "Please analyze this image.";

  if (modelKey === 'gemma3' && (!conversationHistory || conversationHistory.length === 0)) {
    currentTextPrompt = systemPrompt + "\n\n" + currentTextPrompt;
  }
  
  userContent.push({ type: 'text', text: currentTextPrompt });

  if (imageDataUrl) {
    // OpenRouter expects full base64 data URI here
    userContent.push({
      type: 'image_url',
      image_url: { url: imageDataUrl }
    });
  }

  messages.push({
    role: 'user',
    content: !imageDataUrl ? currentTextPrompt : userContent
  });

  const requestBody = {
    model: model.id,
    messages: messages,
    stream: true,
    max_tokens: 2048
  };

  if (modelKey !== 'gemma3') {
    requestBody.temperature = 0.7;
    requestBody.extra_body = {
      reasoning: {
        enabled: true
      }
    };
  }

  const response = await fetch(OPENROUTER_API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'chrome-extension://screensage-ai',
      'X-Title': 'ScreenSage AI'
    },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const errorText = await response.text();
    let errorMessage = `API error ${response.status}`;
    try {
      const errorData = JSON.parse(errorText);
      errorMessage = errorData.error?.message || errorData.message || errorMessage;
      
      const rawMeta = errorData.error?.metadata?.raw;
      if (rawMeta) {
        if (typeof rawMeta === 'string') {
          // If it's a plain string (like a rate limit text), use it
          try {
             const parsed = JSON.parse(rawMeta);
             if (parsed.error?.message) {
               errorMessage += `: ${parsed.error.message}`;
             } else {
               errorMessage += `: ${rawMeta}`;
             }
          } catch(e) {
             errorMessage += `: ${rawMeta}`;
          }
        } else {
          errorMessage += `: ${JSON.stringify(rawMeta)}`;
        }
      }
    } catch(e) {}
    throw new Error(errorMessage);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let incomingMessage = '';
  
  port.postMessage({ event: 'start' });

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split('\n');

    for (const line of lines) {
      if (line.trim() === '') continue;
      if (line.trim() === 'data: [DONE]') {
        port.postMessage({ event: 'done', fullResponse: incomingMessage });
        return;
      }
      
      if (line.startsWith('data: ')) {
        try {
          const data = JSON.parse(line.slice(6));
          const content = data.choices?.[0]?.delta?.content;
          
          if (content) {
            incomingMessage += content;
            port.postMessage({ event: 'chunk', text: content, fullText: incomingMessage });
          }
          
          if (data.usage?.reasoningTokens) {
            port.postMessage({ event: 'reasoning', tokens: data.usage.reasoningTokens });
          }
        } catch (e) {
          // Ignore incomplete JSON chunks, let next read handle it
        }
      }
    }
  }

  port.postMessage({ event: 'done', fullResponse: incomingMessage });
}
