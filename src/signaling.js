const KEPT_LINES = [
  /^v=/,
  /^o=/,
  /^s=/,
  /^t=/,
  /^a=group/,
  /^m=/,
  /^c=/,
  /^a=ice-ufrag/,
  /^a=ice-pwd/,
  /^a=fingerprint/,
  /^a=setup/,
  /^a=mid/,
  /^a=sctp-port/,
  /^a=max-message-size/,
  /^a=candidate/,
  /^a=end-of-candidates/,
];

export function trimSdp(sdp) {
  const lines = sdp.split(/\r?\n/).filter((line) => KEPT_LINES.some((pattern) => pattern.test(line)));
  return `${lines.map(compactLine).join('\r\n')}\r\n`;
}

function compactLine(line) {
  return line
    .replace(/ generation \d+/g, '')
    .replace(/ network-cost \d+/g, '')
    .replace(/^(a=fingerprint:\S+ )([0-9A-F:]+)$/i, (_, head, hex) => head + hex.replace(/:/g, ''));
}

function restoreLine(line) {
  return line.replace(/^(a=fingerprint:\S+ )([0-9A-F]+)$/i, (_, head, hex) => head + hex.match(/../g).join(':'));
}

export function restoreSdp(sdp) {
  return sdp.split(/\r?\n/).map(restoreLine).join('\r\n');
}

function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function compress(text) {
  if (typeof CompressionStream === 'undefined') return null;
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function decompress(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

export async function encodeSignal(type, sdp) {
  const json = JSON.stringify({ t: type, s: trimSdp(sdp) });
  const packed = await compress(json);
  if (packed) return `dl1.${toBase64Url(packed)}`;
  return `dl0.${toBase64Url(new TextEncoder().encode(json))}`;
}

export async function decodeSignal(payload) {
  try {
    const [format, body] = payload.split('.');
    if (!body) throw new Error('missing body');
    const bytes = fromBase64Url(body);
    const json = format === 'dl1' ? await decompress(bytes) : new TextDecoder().decode(bytes);
    const signal = JSON.parse(json);
    if ((signal.t !== 'o' && signal.t !== 'a') || typeof signal.s !== 'string') throw new Error('bad payload');
    return { type: signal.t, sdp: restoreSdp(signal.s) };
  } catch {
    throw new Error('That code is not valid');
  }
}

export function extractPayload(text) {
  const value = text.trim();
  const match = value.match(/#[oa]=([A-Za-z0-9_.-]+)/);
  if (match) return match[1];
  return /^dl[01]\.[A-Za-z0-9_-]+$/.test(value) ? value : null;
}

export function pageUrl(type, payload) {
  return `${location.href.split('#')[0]}#${type}=${payload}`;
}
