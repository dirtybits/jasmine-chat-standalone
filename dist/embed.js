// This form belongs to the surrounding site. The conversation is isolated in #thread.
const host = document.querySelector('#thread');
const tip = document.querySelector('#tip');
const input = document.querySelector('input');
const submit = document.querySelector('form button');
let busy = false;
const widget = JasmineChat.mount(host, {
  layout: 'thread', theme: 'light', name: 'Assistant', mode: 'demo',
  onBusyChange(value) {
    busy = value;
    submit.textContent = busy ? 'Stop' : 'Send';
  },
});
document.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  if (busy) { widget.stop(); return; }
  if (widget.send(input.value)) {
    host.hidden = false;
    tip.hidden = true;
    input.value = '';
    input.focus();
  }
});
document.querySelector('#reset').addEventListener('click', () => {
  widget.newChat();
  host.hidden = true;
  tip.hidden = false;
  input.value = '';
  input.focus();
});
