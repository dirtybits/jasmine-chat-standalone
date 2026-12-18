// Offline until the host explicitly chooses API mode. Never put a secret here.
const chat = JasmineChat.mount(document.querySelector('#chat'), {
  mode: 'demo',
  layout: 'workspace',
  theme: 'dark',
  // To connect, change mode to 'api' and set these two options.
  // baseUrl: 'https://api.entropic.inc/v1',
  // model: 'auto',
});
