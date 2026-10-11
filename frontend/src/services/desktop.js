// Bridge to the LoveTee POS desktop app (Windows, WebView2, see desktop-pos/). The app injects
// window.__LOVETEE_CONFIG__ = { apiBaseUrl, desktop: { version, autoPrint, printerName, paperWidthMm } } before the page
// runs and answers messages sent with window.chrome.webview.postMessage. In a normal browser `available` is false.
const config = typeof window !== 'undefined' ? window.__LOVETEE_CONFIG__ : undefined;
const host = typeof window !== 'undefined' ? window.chrome?.webview : undefined;
const available = Boolean(host && config?.desktop);
const pending = new Map();
let nextId = 1;
let info = config?.desktop || null;

if (available) {
  host.addEventListener('message', (event) => {
    const message = event.data;
    if (message?.type === 'print-result' && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    } else if (message?.type === 'config' && message.desktop) {
      info = message.desktop; // settings saved in the app (printer, auto print...)
    }
  });
}

/**
 * Prints the receipt of a POS invoice (detail of POST /pos/invoices or GET /staff/invoices/{id}) on the thermal printer
 * chosen in the app, without a dialog. reason 'paid' prints only when the app setting "Tự in sau khi thanh toán" is on.
 * Resolves { ok, skipped, message }; never rejects.
 */
const printReceipt = (detail, reason = 'manual') => {
  if (!available) return Promise.resolve({ ok: false, message: 'Chỉ in thẳng ra máy in trong app LoveTee POS' });
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    host.postMessage({ type: 'print-receipt', id, reason, detail });
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        resolve({ ok: false, message: 'Máy in không phản hồi, kiểm tra máy in rồi bấm In lại' });
      }
    }, 30000);
  });
};

export const desktop = {
  available,
  /** { version, autoPrint, printerName, paperWidthMm } or null outside the app. */
  getInfo: () => info,
  printReceipt,
  openSettings: () => host?.postMessage({ type: 'open-settings' }),
};

export default desktop;
