# Jasmine Chat

[Try Jasmine Chat in your browser](https://dirtybits.github.io/jasmine-chat-standalone/) or download [the single-file preview](dist/Jasmine-Preview.html) to use offline. Both demos generate sample replies in your browser. They never send your messages to a model.

Choose **Write code** and press Enter. Try Stop, Try again, Copy code, and the light and dark themes.

## Choose how much of the interface to use

| Layout | Jasmine provides | The host provides |
| --- | --- | --- |
| `workspace` | Sidebar, search, export, transcript, composer, theme and chat settings | A full page or a panel with a height |
| `compact` | Transcript, composer, new chat and theme switch | Navigation and branding |
| `thread` | Messages, Markdown, code highlighting, copy and retry actions, reported usage | The prompt form, Stop and New chat controls |

[Full workspace](dist/index.html) and [a separate page with its own composer](dist/embed.html) are runnable examples. The examples use simulated text by default. [The host page script](dist/embed.js) connects an ordinary HTML form to the thread. No application framework, package installation or model server is required to try either example.

## Add a thread to an existing page

Copy the built files from `dist/` to a static directory, for example `/chat/`. Keep `jasmine-chat.js`, `jasmine-chat.css` and `jasmine-flower.png` together. The script locates the other files relative to itself. Keep the license and attribution files with the browser bundle. The fonts and `page.css` style the example pages. An embedded chat can use the host font.

Add a container and two ordinary scripts to the host page. Load the bundle before your integration script. Give the container a height in the host stylesheet.

```html
<div id="answers"></div>
<script defer src="/chat/jasmine-chat.js"></script>
<script defer src="/connect-chat.js"></script>
```

```css
#answers {
  height: 60dvh;
  --jasmine-font: inherit;
  --jasmine-background: #fff;
  --jasmine-accent: #196142;
  --jasmine-avatar: none;
}
```

The widget uses a shadow root to isolate its styles. A container query adjusts the layout to the panel width. This example uses a form with the ID `ask`, a textarea and a submit button. Adjust the selectors to match the host page.

```js
// connect-chat.js
const form = document.querySelector('#ask');
const input = form.querySelector('textarea');
const button = form.querySelector('button[type="submit"]');
let busy = false;
const chat = JasmineChat.mount(document.getElementById('answers'), {
  name: 'Assistant',
  layout: 'thread',
  theme: 'light',
  mode: 'demo',
  onBusyChange(value) {
    busy = value;
    button.textContent = busy ? 'Stop' : 'Send';
  },
});

form.addEventListener('submit', event => {
  event.preventDefault();
  if (busy) return chat.stop();
  if (chat.send(input.value)) input.value = '';
});
```

Use one submit handler. Remove any old form handler that would also send the prompt. Call `chat.newChat()` to start over. Call `chat.destroy()` when removing the widget or changing users. The same container can then host a new instance. Each instance has its own conversation state. `chat.setTheme('dark')` changes the theme. `chat.focus()` focuses Jasmine’s built-in input when present.

## Connect an OpenAI-compatible API

The proposed Entropic endpoint is an example. The included tests use simulated responses. To enable requests, serve the app from an approved HTTPS origin. Replace the demo option in the mount call with these options.

```js
mode: 'api',
baseUrl: 'https://api.entropic.inc/v1',
model: 'auto',
```

For the standalone example, edit `dist/start.js` in the unpacked build. Edit `public/start.js` instead if you plan to rebuild. The single-file preview always stays offline.

- Supply a trusted HTTPS origin or its `/v1` base in application code. The component posts directly to `/v1/chat/completions`. It sends the configured model, completed turns in this conversation, the current prompt, `stream: true` and `stream_options.include_usage: true`. It omits cookies and rejects redirects.
- Confirm that the gateway accepts the model alias and permits the page’s origin. Cross-origin browser requests require an OPTIONS response for POST and Content-Type. If the gateway uses bearer authentication, allow Authorization too. Expose Retry-After for the wait hint. Include the API origin in the page’s connect-src policy.
- Anonymous access requires a gateway designed for it. If the host provides short-lived session tokens, pass an async `getAccessToken(signal)` callback that returns a token for each request. Never put a service key in browser code. The widget has no user-editable server address, automatic retry or fallback connection.
- The API should stream `text/event-stream` with visible content in `choices[0].delta.content`, a final usage event with empty choices and the `[DONE]` marker. Hidden reasoning and tool calls stay out of the display. A missing marker leaves an interrupted response.
- The first-text metric measures the interval from sending the browser request to receiving visible text. The widget displays the final completion count when supplied. It displays tokens per second only when the provider also supplies matching native `timings.predicted_n` and `timings.predicted_ms`. A missing measurement stays unavailable.
- Stop cancels the browser request. Verify upstream cancellation and usage accounting separately with the gateway operator. A manual retry sends a new request. The widget excludes failed or stopped turns from follow-ups.
- To disconnect, destroy the instance and remount with `mode: 'demo'`. This drops its in-memory history. The same API contract applies when the provider changes hardware.

## Data and limits

Chats and drafts live in this instance’s memory. Reloading clears them. Workspace mode retains earlier conversations in this tab until deletion, reload or teardown. Export writes a plain text file only on request. The host controls any additional storage. Check the API provider’s retention policy before using real prompts. The package includes no agent tools, search service, host controls or inference runtime.

The built-in input accepts up to 4,000 characters per message. The widget limits a visible reply to 262,144 characters and a request to three minutes. The API determines model context limits. Call `send(text)` with a nonempty string. A return value of `true` means the widget accepted the turn. Use `onBusyChange` to track completion.

## Rebuild from source

Use Node.js 22.12 or newer. Run these commands in the package directory.

```sh
npm ci
npm test
npm run build
npm run preview
```

The first three commands install dependencies, test the chat logic and rebuild the distribution. The last starts a local preview server. The public TypeScript interface is in [src/types.ts](src/types.ts). The network adapter is in [src/transport.ts](src/transport.ts).

## License

Copyright (c) 2026 dirtybits. Jasmine Chat uses the [MIT License](LICENSE). See the [attribution notice](NOTICE).

The bundled libraries and fonts retain their own licenses. See the [third-party notices](dist/THIRD-PARTY.md), [Geist license](dist/geist-LICENSE.txt) and [Geist Mono license](dist/geist-mono-LICENSE.txt).
