# Ubuntu Browser Terminal

Minimal browser-based Ubuntu 22.04 shell via proot + WebSocket.

## Files

| File | Purpose |
|---|---|
| `server.js` | Node.js backend + embedded HTML frontend |
| `Dockerfile` | Container build |
| `package.json` | Dependencies (`ws` only) |

## Deploy on Suga

1. Push this repo to GitHub
2. Go to `dashboard.suga.app/new` → **Create empty project**
3. Canvas opens → **Add Service** → **Container**
4. Image source → **Build from GitHub**
5. Install Suga GitHub App → select this repo → branch `main`
6. Build method → **Dockerfile**
7. Config tab → Ports → `7860`
8. Add env var: `PORT = 7860`
9. Public Network → **Add Endpoint** → **HTTPS Domain** → port `7860`
10. **Deploy Changes**

First boot takes ~2 min (downloads proot + Ubuntu rootfs).
Subsequent boots are instant.

## Local run

```bash
npm install
node server.js
# open http://localhost:7860
```

## Port

Default `7860`. Override with `PORT` env var.
