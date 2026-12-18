// Resolve files beside the browser bundle even when the host page has a different path.
const script = document.currentScript as HTMLScriptElement | null;
const directory = new URL('.', script?.src || document.baseURI);
export function asset(name: string) {
  if (script?.hasAttribute('data-offline-preview')) {
    const embedded = document.getElementById(name)?.textContent;
    if (embedded?.startsWith('data:')) return embedded;
  }
  return new URL(name, directory).href;
}
