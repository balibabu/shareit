import './style.css';
import { encodeSignal, decodeSignal, extractPayload, pageUrl } from './signaling.js';
import { createPeer, createOffer, acceptOffer, acceptAnswer } from './peer.js';
import { attachTransfer, sendFile } from './transfer.js';
import { drawQr, scanCamera } from './qr.js';
import {
  $,
  showView,
  setConnectionStatus,
  toggleScanner,
  clearToasts,
  toast,
  copyText,
  pasteText,
  createTransferItem,
  clearTransfers,
} from './ui.js';

const codeInputs = {
  o: { area: $('#input-offer'), submit: $('#btn-submit-offer') },
  a: { area: $('#input-reply'), submit: $('#btn-submit-reply') },
};

let pc = null;
let dc = null;
let scanner = null;
const links = { o: '', a: '' };
let sending = false;
const queue = [];

function newPeer() {
  const peer = createPeer();
  peer.addEventListener('connectionstatechange', () => {
    if (peer !== pc) return;
    if (peer.connectionState === 'failed') {
      reset();
      toast('Connection failed. Please try again.', 'error');
    } else if (peer.connectionState === 'disconnected') {
      toast('Other device disconnected', 'error');
    }
  });
  return peer;
}

function bindChannel(channel) {
  dc = channel;
  const items = new Map();
  attachTransfer(channel, {
    onMeta: (file) => {
      const item = createTransferItem(file, 'in');
      items.set(file.id, item);
      $('#transfers').appendChild(item.element);
    },
    onProgress: (file) => items.get(file.id)?.update(file.received, file.size),
    onComplete: (file) => items.get(file.id)?.complete(file.blob),
  });
  channel.addEventListener('open', () => {
    setConnectionStatus('Connected', 'online');
    clearToasts();
    showView('connected');
  });
  channel.addEventListener('close', () => {
    if (dc !== channel) return;
    setConnectionStatus('Other device disconnected', 'offline');
    $('#dropzone').classList.add('disabled');
  });
}

function reset() {
  scanner?.cancel();
  scanner = null;
  const channel = dc;
  const peer = pc;
  dc = null;
  pc = null;
  queue.length = 0;
  channel?.close();
  peer?.close();
  clearTransfers();
  $('#dropzone').classList.remove('disabled');
  links.o = '';
  links.a = '';
  hideCodeInputs();
  showView('home');
}

function hideCodeInputs() {
  for (const { area, submit } of Object.values(codeInputs)) {
    area.value = '';
    area.classList.add('hidden');
    submit.classList.add('hidden');
  }
}

async function startCreate() {
  try {
    pc = newPeer();
    bindChannel(pc.createDataChannel('files'));
    const payload = await encodeSignal('o', await createOffer(pc));
    links.o = pageUrl('o', payload);
    await drawQr($('#qr-offer'), links.o);
    showView('create');
  } catch (error) {
    pc?.close();
    pc = null;
    toast(error.message, 'error');
  }
}

async function joinOffer(sdp) {
  reset();
  pc = newPeer();
  pc.addEventListener('datachannel', (event) => bindChannel(event.channel));
  const payload = await encodeSignal('a', await acceptOffer(pc, sdp));
  links.a = pageUrl('a', payload);
  await drawQr($('#qr-answer'), links.a);
  showView('reply');
}

async function handleCode(text, expected) {
  const payload = extractPayload(text);
  if (!payload) throw new Error('That is not a valid code');
  const signal = await decodeSignal(payload);
  if (signal.type !== expected) {
    throw new Error(expected === 'a' ? 'That is a room code, not a reply code' : 'That is a reply code, not a room code');
  }
  if (signal.type === 'o') {
    await joinOffer(signal.sdp);
  } else {
    if (!pc) throw new Error('Create a room first, then enter the reply code');
    if (dc?.readyState === 'open') throw new Error('Already connected');
    await acceptAnswer(pc, signal.sdp);
    toast('Connecting…');
  }
}

async function scanCode(expected) {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast('Camera access needs HTTPS — paste the code instead', 'error');
    return;
  }
  toggleScanner(true);
  try {
    scanner = await scanCamera($('#scanner-video'));
    const text = await scanner.result;
    if (text) await handleCode(text, expected);
  } catch (error) {
    const denied = error.name === 'NotAllowedError' || error.name === 'NotFoundError';
    toast(denied ? 'Camera unavailable — paste the code instead' : error.message, 'error');
  } finally {
    toggleScanner(false);
    scanner = null;
  }
}

async function submitCode(expected) {
  const { area, submit } = codeInputs[expected];
  try {
    await handleCode(area.value, expected);
    hideCodeInputs();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function pasteCode(expected) {
  const { area, submit } = codeInputs[expected];
  area.classList.remove('hidden');
  submit.classList.remove('hidden');
  const text = await pasteText();
  if (text && extractPayload(text)) {
    area.value = text;
    await submitCode(expected);
  } else {
    area.focus();
  }
}

async function copyLink(kind) {
  const link = links[kind];
  if (!link) return;
  const ok = await copyText(link);
  toast(ok ? 'Link copied' : 'Could not copy the link', ok ? 'success' : 'error');
}

async function enqueueFiles(files) {
  if (!dc || dc.readyState !== 'open') {
    toast('Not connected yet', 'error');
    return;
  }
  queue.push(...files);
  if (sending) return;
  sending = true;
  const channel = dc;
  while (queue.length) {
    const file = queue.shift();
    const item = createTransferItem(file, 'out');
    $('#transfers').appendChild(item.element);
    try {
      await sendFile(channel, file, (sent, total) => item.update(sent, total));
      item.complete();
    } catch (error) {
      item.fail(error.message);
    }
    if (channel !== dc) break;
  }
  queue.length = 0;
  sending = false;
}

function openFromHash() {
  const match = location.hash.match(/^#([oa])=([A-Za-z0-9_.-]+)/);
  if (!match) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (match[1] === 'o') {
    handleCode(match[0], 'o').catch((error) => toast(error.message, 'error'));
  } else {
    toast('Reply codes must be entered on the device that created the room', 'error');
  }
}

$('#btn-create').addEventListener('click', startCreate);
$('#btn-join').addEventListener('click', () => showView('join'));
$('#btn-reset').addEventListener('click', reset);
$('#btn-scan-reply').addEventListener('click', () => scanCode('a'));
$('#btn-scan-offer').addEventListener('click', () => scanCode('o'));
$('#btn-paste-reply').addEventListener('click', () => pasteCode('a'));
$('#btn-paste-offer').addEventListener('click', () => pasteCode('o'));
$('#btn-copy-offer').addEventListener('click', () => copyLink('o'));
$('#btn-copy-answer').addEventListener('click', () => copyLink('a'));
codeInputs.o.submit.addEventListener('click', () => submitCode('o'));
codeInputs.a.submit.addEventListener('click', () => submitCode('a'));
$('#btn-scan-cancel').addEventListener('click', () => scanner?.cancel());
$('#file-input').addEventListener('change', (event) => {
  enqueueFiles(event.target.files);
  event.target.value = '';
});

const dropzone = $('#dropzone');
for (const type of ['dragenter', 'dragover']) {
  dropzone.addEventListener(type, (event) => {
    event.preventDefault();
    dropzone.classList.add('active');
  });
}
for (const type of ['dragleave', 'drop']) {
  dropzone.addEventListener(type, (event) => {
    event.preventDefault();
    dropzone.classList.remove('active');
  });
}
dropzone.addEventListener('drop', (event) => enqueueFiles(event.dataTransfer.files));
document.addEventListener('dragover', (event) => event.preventDefault());
document.addEventListener('drop', (event) => event.preventDefault());

showView('home');
openFromHash();
window.addEventListener('hashchange', openFromHash);
