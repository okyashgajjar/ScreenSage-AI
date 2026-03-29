// ScreenSage AI - Content Script
// Minimal content script for potential future DOM interactions

// Listen for messages from background/sidepanel
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'ping') {
    sendResponse({ status: 'alive' });
    return false;
  }

  if (message.action === 'getPageInfo') {
    sendResponse({
      title: document.title,
      url: window.location.href,
      text: document.body?.innerText?.substring(0, 500) || ''
    });
    return false;
  }
});
