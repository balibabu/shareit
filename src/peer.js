export function createPeer() {
  return new RTCPeerConnection({ iceServers: [] });
}

export function waitForIce(pc, timeout = 3000) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    let timer;
    const finish = () => {
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    timer = setTimeout(finish, timeout);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

export async function createOffer(pc) {
  await pc.setLocalDescription(await pc.createOffer());
  await waitForIce(pc);
  return pc.localDescription.sdp;
}

export async function acceptOffer(pc, sdp) {
  await pc.setRemoteDescription({ type: 'offer', sdp });
  await pc.setLocalDescription(await pc.createAnswer());
  await waitForIce(pc);
  return pc.localDescription.sdp;
}

export async function acceptAnswer(pc, sdp) {
  await pc.setRemoteDescription({ type: 'answer', sdp });
}
