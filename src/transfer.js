const CHUNK_SIZE = 16384;
const HIGH_WATER = 1024 * 1024;

function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function waitForDrain(dc) {
  if (dc.bufferedAmount <= HIGH_WATER) return undefined;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      dc.removeEventListener('bufferedamountlow', onDrain);
      dc.removeEventListener('close', onClose);
      dc.removeEventListener('error', onClose);
    };
    const onDrain = () => {
      cleanup();
      resolve();
    };
    const onClose = () => {
      cleanup();
      reject(new Error('Connection closed'));
    };
    dc.addEventListener('bufferedamountlow', onDrain);
    dc.addEventListener('close', onClose);
    dc.addEventListener('error', onClose);
  });
}

export function attachTransfer(dc, { onMeta, onProgress, onComplete }) {
  dc.binaryType = 'arraybuffer';
  dc.bufferedAmountLowThreshold = HIGH_WATER / 2;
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
      incoming.received += event.data.byteLength;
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
    const buffer = await file.slice(sent, sent + CHUNK_SIZE).arrayBuffer();
    if (dc.readyState !== 'open') throw new Error('Connection closed');
    await waitForDrain(dc);
    dc.send(buffer);
    sent += buffer.byteLength;
    onProgress(sent, file.size);
  }
  dc.send(JSON.stringify({ t: 'end', id }));
}
