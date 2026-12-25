import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeSignal, decodeSignal, extractPayload, trimSdp, restoreSdp } from '../src/signaling.js';

const SDP = [
  'v=0',
  'o=- 4611731400430051336 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'a=extmap-allow-mixed',
  'a=msid-semantic: WMS',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=candidate:1108715522 1 udp 2113939711 9b0c1d2e-3f4a-4b5c-8d6e-7f9a0b1c2d3e.local 44908 typ host generation 0 network-cost 999',
  'a=ice-ufrag:4ZcD',
  'a=ice-pwd:2/1muCWoOi3uLifh0NuRHlLH',
  'a=ice-options:trickle',
  'a=fingerprint:sha-256 1A:2B:3C:4D:5E:6F:70:81:92:A3:B4:C5:D6:E7:F8:09:1A:2B:3C:4D:5E:6F:70:81:92:A3:B4:C5:D6:E7:F8:09:1A:2B',
  'a=setup:actpass',
  'a=mid:0',
  'a=sctp-port:5000',
  'a=max-message-size:262144',
  'a=end-of-candidates',
].join('\r\n');

test('trimSdp drops lines browsers do not need', () => {
  const lines = trimSdp(SDP).split('\r\n').filter(Boolean);
  assert.ok(!lines.some((line) => /extmap|msid|ice-options/.test(line)));
  assert.ok(!lines.some((line) => /generation|network-cost/.test(line)));
  assert.ok(lines.includes('a=candidate:1108715522 1 udp 2113939711 9b0c1d2e-3f4a-4b5c-8d6e-7f9a0b1c2d3e.local 44908 typ host'));
  assert.ok(lines.includes('a=fingerprint:sha-256 1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D5E6F708192A3B4C5D6E7F8091A2B'));
  assert.ok(trimSdp(SDP).endsWith('\r\n'));
});

test('restoreSdp rebuilds a fingerprint browsers accept', () => {
  const restored = restoreSdp(trimSdp(SDP));
  assert.ok(restored.includes(':1A:2B:3C:4D:5E:6F:70:81:92:A3:B4:C5:D6:E7:F8:09:1A:2B'));
  assert.equal(restored.includes('generation'), false);
});

test('signal survives a round trip through a URL hash', async () => {
  const payload = await encodeSignal('o', SDP);
  const url = `https://example.com/app/#o=${payload}`;
  assert.equal(extractPayload(url), payload);
  assert.equal(extractPayload(`  ${payload}\n`), payload);
  const decoded = await decodeSignal(extractPayload(url));
  assert.equal(decoded.type, 'o');
  assert.equal(decoded.sdp, restoreSdp(trimSdp(SDP)));
  assert.ok(decoded.sdp.includes('a=fingerprint:sha-256 1A:2B'));
});

test('answer codes decode with their own type', async () => {
  const decoded = await decodeSignal(await encodeSignal('a', SDP));
  assert.equal(decoded.type, 'a');
});

test('payload stays small enough for a scannable QR code', async () => {
  const payload = await encodeSignal('o', SDP);
  assert.ok(payload.length < 700, `payload was ${payload.length} chars`);
});

test('garbage is rejected', async () => {
  assert.equal(extractPayload('hello world'), null);
  assert.equal(extractPayload('https://example.com/#x=abc'), null);
  await assert.rejects(decodeSignal('dl1.Garbage'), /Invalid code/);
  await assert.rejects(decodeSignal('dl0.bm90LWpzb24'), /Invalid code/);
});
