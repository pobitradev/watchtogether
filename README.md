# Cinehook

Private two-person watch-together web app (single static `index.html`): PeerJS video call + synced YouTube / direct-video playback, Meet-style invite links with a passkey, and a fullscreen mode with a side camera rail. Room identity → SHA-256 hash of (roomId + passkey) → deterministic PeerJS IDs (`-a` / `-b` slots). No server, no accounts, no secrets in the bundle.

## Status (2026-12-06)

- Live: https://movidekho.vercel.app and https://pobitradev.github.io/watchtogether/ (the site itself is branded **Cinehook**).
- Verified: static serve → HTTP 200, title OK, inline JS passes `node --check`.
- Features: legacy room-code join, "Create a room" invite link + passkey, reload rejoin (sessionStorage), TURN relays for strict NAT, text chat, device-file streaming, fullscreen side camera rail.

## How it works

1. Both people open the page, enter a name + the same secret room code, tap Join.
2. Camera/mic permission → video call connects automatically when the second person joins.
3. Paste a YouTube link or a direct video URL (.mp4/.webm/.mov) → loads on both sides; play/pause/seek broadcast over the PeerJS data connection; 4s heartbeat corrects drift > 1.5s. "Sync now" button forces a resync.
4. Limits: internet needed on both sides; strict NAT can block the call (rejoin usually fixes); Netflix/DRM can't be embedded (browser rule); local phone files can't be shared — links only.
