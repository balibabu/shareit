const CHUNK_SIZE = 256 * 1024;
const HIGH_WATER = 8 * 1024 * 1024;
const POLL_MS = 1;

function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function assertOpen(dc) {
  if (dc.readyState !== 'open') throw new Error('Connection closed');
}

async function waitForCapacity(dc) {
  while (dc.bufferedAmount > HIGH_WATER) {
    assertOpen(dc);
    await sleep(POLL_MS);
  }
}

export function attachTransfer(dc, { onMeta, onProgress, onComplete }) {
  dc.binaryType = 'arraybuffer';
  let incoming = null;
  dc.addEventListener('message', (event) => {
    if (typeof event.data === 'string') {
      const msg = JSON.parse(event.data);
      if (msg.t === 'meta') {
        incoming = { id: msg.id, name: msg.name, size: msg.size, type: msg.type, parts: [], received: 0 };
        onMeta(incoming);
      } else if (msg.t === 'end' && incoming) {
        const file = incoming;
        incoming = null;
        onComplete({ ...file, blob: new Blob(file.parts, { type: file.type }) });
      }
    } else if (incoming) {
      incoming.parts.push(event.data);
      onProgress(incoming);
    }
  });
}

export async function sendFile(dc, file, onProgress) {
  const id = uid();
  dc.send(JSON.stringify({ t: 'meta', id, name: file.name, size: file.size, type: file.type }));
  let sent = 0;
  onProgress(sent, file.size);
  while (sent < file.size) {
    await waitForCapacity(dc);
    const buffer = await file.slice(sent, sent + CHUNK_SIZE).arrayBuffer();
    assertOpen(dc);
    dc.send(buffer);
    sent += buffer.byteLength;
    onProgress(sent, file.size);
  }
  dc.send(JSON.stringify({ t: 'end', id }));
}
