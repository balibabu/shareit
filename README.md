# DropLink

Share files straight from one device to another on the same network.
Static frontend only: no signaling server, no STUN/TURN, nothing uploaded or stored anywhere.

## Why this works without a server (and Sharedrop doesn't)

Sharedrop and Snapdrop are not pure frontends. They use a WebSocket **signaling server** to carry the WebRTC offer/answer between the two browsers, plus a STUN server to help peers find each other from outside networks.

On a single network neither is needed:

- Browsers connect directly over the LAN using local host candidates, so there is no STUN or TURN.
- The only job left for a server is carrying one small message in each direction (the offer and the answer). DropLink carries those by **QR code or copied link** instead. After that handshake everything flows peer-to-peer.

## How it works

1. **Create a room** on one device. It shows a QR code (and a copyable link).
2. **Join** from the other device: open the link with the phone's camera app, scan the code in the page, or paste the link. The joining device shows a reply code.
3. **Scan or paste the reply** on the first device. Connected. Drop files either way.

Each code is a trimmed, compressed WebRTC session description (~550 characters), so the QR codes stay comfortably scannable.

## Run

```sh
npm install
npm run dev       # http://localhost:5173, also on your LAN at http://<your-ip>:5173
npm run build     # static site in dist/
npm test          # signaling codec tests
```

`npm run build` produces plain static files. Host `dist/` anywhere (GitHub Pages, Cloudflare Pages, Netlify, Vercel, a folder on a NAS, …).

## Camera scanning needs HTTPS

Browsers only expose the camera on secure origins. Over plain HTTP (for example `npm run dev` on your LAN) you can still:

- open the room link with the phone's **native camera app** (the QR code is a URL), and
- move the reply back by **copy/paste**.

On any HTTPS host the in-page camera scanner works as well.

## Notes and limits

- Both devices must be on the same network. Access-point "client isolation" blocks any peer-to-peer tool, this one included.
- Chrome may ask for permission to look for devices on your local network (mDNS / local network access). Allow it.
- Received files are held in memory until saved, so very large files are limited by the receiving device's RAM.
- The sender keeps up to 8 MB queued (the browser's hard send-queue limit is 16 MB) using 256 KB chunks, so the link stays saturated instead of pausing for an acknowledgement every megabyte. Speed is bounded by Wi-Fi, not by the app.
- No folders, no resume, no text snippets, no cross-network transfers. On purpose.

## Layout

```
index.html            markup
src/main.js           app state and flow
src/signaling.js      SDP trimming, compression, code/link encoding
src/peer.js           RTCPeerConnection offer/answer helpers
src/transfer.js       chunked file sending and receiving over the data channel
src/qr.js             QR rendering and camera scanning
src/ui.js             views, toasts, transfer list items
src/style.css         styling
test/signaling.test.js
```
