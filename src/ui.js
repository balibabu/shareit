export const $ = (selector) => document.querySelector(selector);

const VIEWS = ['home', 'create', 'join', 'reply', 'connected'];
const ICONS = {
  in: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12m0 0l-4-4m4 4l4-4M4 20h16"/></svg>',
  out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V8m0 0l-4 4m4-4l4 4M4 4h16"/></svg>',
};

export function showView(name) {
  for (const view of VIEWS) $(`#view-${view}`).classList.toggle('hidden', view !== name);
  const reset = $('#btn-reset');
  reset.classList.toggle('hidden', name === 'home');
  reset.textContent = name === 'connected' ? 'Disconnect' : 'Start over';
}

export function setConnectionStatus(text, kind) {
  const status = $('#conn-status');
  status.textContent = text;
  status.className = `status ${kind}`;
}

export function toggleScanner(visible) {
  $('#scanner').classList.toggle('hidden', !visible);
}

export function clearToasts() {
  $('#toasts').replaceChildren();
}

export function toast(message, kind = 'info') {
  const element = document.createElement('div');
  element.className = `toast toast-${kind}`;
  element.textContent = message;
  $('#toasts').appendChild(element);
  setTimeout(() => element.remove(), 4000);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export async function pasteText() {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** index;
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[index]}`;
}

export function formatSpeed(bytesPerSecond) {
  return `${formatBytes(bytesPerSecond)}/s`;
}

export function createTransferItem(file, direction) {
  const element = document.createElement('li');
  element.className = 'transfer';
  element.innerHTML = `
    <span class="transfer-icon">${ICONS[direction]}</span>
    <div class="transfer-body">
      <div class="transfer-row"><span class="transfer-name"></span><span class="transfer-size"></span></div>
      <div class="transfer-bar"><div class="transfer-fill"></div></div>
      <div class="transfer-status"><span class="transfer-state"></span><a class="transfer-save hidden"></a></div>
    </div>`;
  const name = element.querySelector('.transfer-name');
  const size = element.querySelector('.transfer-size');
  const fill = element.querySelector('.transfer-fill');
  const state = element.querySelector('.transfer-state');
  const save = element.querySelector('.transfer-save');
  name.textContent = file.name;
  size.textContent = formatBytes(file.size);
  let startedAt = 0;
  let lastPaint = 0;
  const percent = (sent, total) => (total ? Math.round((sent / total) * 100) : 100);
  return {
    element,
    update(sent, total) {
      const now = performance.now();
      if (!startedAt) startedAt = now;
      if (now - lastPaint < 80 && sent < total) return;
      lastPaint = now;
      fill.style.width = `${percent(sent, total)}%`;
      size.textContent = `${formatBytes(sent)} / ${formatBytes(total)}`;
      const elapsed = (now - startedAt) / 1000;
      state.textContent = elapsed > 0.3 && sent < total
        ? `${formatSpeed(sent / elapsed)} · ${percent(sent, total)}%`
        : `${percent(sent, total)}%`;
    },
    complete(blob) {
      element.classList.add('done');
      fill.style.width = '100%';
      size.textContent = formatBytes(file.size);
      state.textContent = direction === 'in' ? 'Received' : 'Sent';
      if (blob) {
        save.href = URL.createObjectURL(blob);
        save.download = file.name;
        save.textContent = 'Save';
        save.classList.remove('hidden');
        save.click();
      }
    },
    fail(message) {
      element.classList.add('failed');
      state.textContent = message;
    },
  };
}

export function clearTransfers() {
  for (const link of $('#transfers').querySelectorAll('a[href^="blob:"]')) URL.revokeObjectURL(link.href);
  $('#transfers').replaceChildren();
}
