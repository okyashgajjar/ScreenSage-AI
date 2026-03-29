# ScreenSage AI ✨

ScreenSage AI is a powerful, context-aware Chrome extension that lives right in your browser's side panel. With just a click, it captures your active tab and uses state-of-the-art Vision Language Models (VLMs) to analyze your screen, answer questions, and assist your workflow.

<div align="center">
  <img src="https://a.wunderber.com/screensage-demo-placeholder.png" alt="ScreenSage Interface" width="600"/>
</div>

## ✨ Features

- 📸 **1-Click Screen Capture**: Effortlessly snap your active tab and attach it as context for the AI.
- 🤖 **Multimodal Freedom**: Instantly seamlessly toggle between powerful vision models exactly when you need them. Currently configured for:
  - `Nvidia Nemotron Nano 12B VL`
  - `Google Gemma 3 27B IT`
- ⚡ **Real-time Streaming**: Enjoy instant, typewriter-style stream responses without waiting for the entire generation process to complete.
- 🎨 **Premium UI/UX**: Built with a sleek, modern, dark-mode design system featuring subtle glow effects, smooth transitions, and smart auto-resizing inputs.
- 📝 **Rich Text Support**: Automatically formats markdown, bold texts, lists, links, and syntax-highlighted code blocks for readability.
- 🚀 **Quick Actions**: Save time using preset visual prompts like "Summarize text", "Explain code", or "Suggest actions".

## 🚀 Installation & Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/screensage-ai.git
   ```

2. **Configure your API Key:**
   - Head over to [OpenRouter](https://openrouter.ai/) and generate an API key. 
   - Open `background.js` and securely place your `OPENROUTER_API_KEY` at the top of the file. *(Note: While there is a `.env` setup included, the pure extension JavaScript fetches it from this constant).*

3. **Install the Extension in Chrome:**
   - Open Chrome and navigate to `chrome://extensions/`.
   - Toggle **Developer mode** in the top-right corner.
   - Click **Load unpacked** in the top-left corner.
   - Select the `screensage-ai` (or `chrome-sidebar`) folder you just cloned.

4. **Pin It:** Click the puzzle piece icon in Chrome, and pin ScreenSage AI so you can open the side panel instantly!

## 💡 How It Works

ScreenSage operates entirely via Chrome's Side Panel API and Manifest V3 Service Workers:
- **`sidepanel.html` & `sidepanel.css`**: Contain the responsive, animated frontend UI and design tokens.
- **`sidepanel.js`**: Manages frontend state, UI interactions, chat array rendering, and streaming layout construction.
- **`background.js`**: Operates the hidden Service Worker. It uses Chrome's `tabs.captureVisibleTab` API to take a secure JPEG screenshot and pushes the formatted Base64 image via standard OpenAI Vision protocol to OpenRouter's API.
- **`manifest.json`**: Explicitly declares all required V3 permissions (`activeTab`, `sidePanel`, etc.).

## 🛠 Tech Stack
- Vanilla JavaScript (ES6+)
- Vanilla CSS 
- Chrome Extensions Manifest V3 API
- OpenRouter API (Streaming Chat Completions)

## 📌 Usage Restrictions & Tips
- Some free endpoint models (like Gemma 3 on OpenRouter) are subject to temporary rate limits upstream. The extension will gracefully surface these exact notifications if the provider is overwhelmed.
- You can clear your chat history at any time using the Reset icon in the top right to start a fresh context window.

---

*Built for intelligent, context-aware browsing.*
