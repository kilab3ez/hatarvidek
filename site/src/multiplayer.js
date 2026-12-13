const PEERJS_URL = "https://esm.sh/peerjs@1.5.5";
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
let peerModulePromise;

export function normalizePlayerName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, 20);
}

export function normalizeRoomCode(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

export function createRoomCode() {
  const bytes = new Uint8Array(8);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => ROOM_ALPHABET[byte % ROOM_ALPHABET.length]).join("");
}

export async function createPeer(peerId) {
  peerModulePromise ||= import(PEERJS_URL);
  const { Peer } = await peerModulePromise;
  return new Peer(peerId || undefined, { debug: 1, secure: true });
}

export function gameViewForPlayer(game, playerId) {
  const view = JSON.parse(JSON.stringify(game));
  const hiddenPlayer = view.players.find((player) => player.id !== playerId);
  if (!hiddenPlayer) return view;

  hiddenPlayer.hiddenHandCount = hiddenPlayer.hand.length;
  hiddenPlayer.hiddenDeckCount = hiddenPlayer.deck.length;
  if (view.pendingChoice?.playerId !== playerId) {
    hiddenPlayer.hand = [];
  }
  hiddenPlayer.deck = [];
  return view;
}
