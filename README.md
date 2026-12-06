# Pobitra (WatchTogether)

Private two-person watch-together web app (single static `index.html`): PeerJS video call + synced YouTube / direct-video playback. Room code → SHA-256 hash → deterministic PeerJS IDs (`-a` / `-b` slots). No server, no accounts, no secrets in the bundle.

## Status (2026-12-06)

- Built and verified locally (static serve → HTTP 200, title OK, inline JS passes `node --check`).
- **Deployment BLOCKED**: the connected Vercel session can only see the "Bulletcash" team (slug `bulletcash1`), which contains no projects, and project creation returns 403 ("You don't have permission to create a project") for both `create_project` and `create_deployment`. His existing projects (proxypulse-alpha, telegram-postback) are not visible to this session at all.
- **Unblock options**: (a) Pobitra creates an empty project named `watchtogether` in the Bulletcash team from his Vercel dashboard, then a `create_deployment` into it can be retried; or (b) reconnect the Vercel connector with the account that owns his existing projects.

## How it works

1. Both people open the page, enter a name + the same secret room code, tap Join.
2. Camera/mic permission → video call connects automatically when the second person joins.
3. Paste a YouTube link or a direct video URL (.mp4/.webm/.mov) → loads on both sides; play/pause/seek broadcast over the PeerJS data connection; 4s heartbeat corrects drift > 1.5s. "Sync now" button forces a resync.
4. Limits: internet needed on both sides; strict NAT can block the call (rejoin usually fixes); Netflix/DRM can't be embedded (browser rule); local phone files can't be shared — links only.
