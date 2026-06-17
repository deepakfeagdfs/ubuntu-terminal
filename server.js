/**
 * Deepak's Ubuntu 22.04 Browser Terminal
 * Proot-based userspace shell over WebSocket
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = process.env.PORT || 7860;

const BIN_DIR    = path.join(__dirname, 'bin');
const PROOT_PATH = path.join(BIN_DIR, 'proot');
const ROOTFS_DIR = path.join(__dirname, 'rootfs');
const ARCHIVE    = path.join(__dirname, 'rootfs.tar.gz');

const PROOT_URLS = [
  'https://proot.gitlab.io/proot/bin/proot',
  'https://raw.githubusercontent.com/proot-me/proot-static-build/master/proot-x86_64'
];

const ROOTFS_URLS = [
  'https://cdimage.ubuntu.com/ubuntu-base/releases/jammy/release/ubuntu-base-22.04-base-amd64.tar.gz'
];

// ── Logger ────────────────────────────────────────────────────────────────────
function log(level, msg) {
  const tag = { info: 'INFO', ok: ' OK ', warn: 'WARN', err: 'ERR ' }[level] || 'INFO';
  console.log(`[${tag}] ${msg}`);
}

// ── Downloader ────────────────────────────────────────────────────────────────
function download(urls, dest, i = 0) {
  return new Promise((resolve, reject) => {
    if (i >= urls.length) return reject(new Error('All download sources failed'));
    const url = urls[i];
    log('info', `Downloading from source ${i + 1}/${urls.length}`);
    const client = url.startsWith('https') ? https : http;
    client.get(url, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return download([res.headers.location, ...urls.slice(i + 1)], dest, 0).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        log('warn', `HTTP ${res.statusCode}, trying next source`);
        return download(urls, dest, i + 1).then(resolve).catch(reject);
      }
      const out = fs.createWriteStream(dest);
      res.pipe(out);
      out.on('finish', () => { out.close(); resolve(); });
    }).on('error', err => {
      log('warn', `Network error: ${err.message}`);
      download(urls, dest, i + 1).then(resolve).catch(reject);
    });
  });
}

// ── Environment setup ─────────────────────────────────────────────────────────
async function setup() {
  fs.mkdirSync(BIN_DIR, { recursive: true });

  // Proot binary
  if (!fs.existsSync(PROOT_PATH)) {
    log('info', 'Fetching proot binary...');
    await download(PROOT_URLS, PROOT_PATH);
    fs.chmodSync(PROOT_PATH, 0o755);
    log('ok', 'proot ready');
  } else {
    log('ok', 'proot already present');
  }

  // RootFS
  const bash = path.join(ROOTFS_DIR, 'bin', 'bash');
  if (fs.existsSync(ROOTFS_DIR) && !fs.existsSync(bash)) {
    log('warn', 'Incomplete rootfs, removing...');
    fs.rmSync(ROOTFS_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(ROOTFS_DIR, { recursive: true });

  if (!fs.existsSync(bash)) {
    log('info', 'Fetching Ubuntu 22.04 rootfs (~30 MB)...');
    await download(ROOTFS_URLS, ARCHIVE);
    log('info', 'Extracting rootfs...');
    await new Promise((resolve, reject) => {
      const tar = spawn('tar', ['-xzf', ARCHIVE, '-C', ROOTFS_DIR]);
      tar.on('close', code => code === 0 ? resolve() : reject(new Error(`tar exited ${code}`)));
    });
    try { fs.unlinkSync(ARCHIVE); } catch (_) {}
    log('ok', 'Ubuntu 22.04 rootfs ready');
  } else {
    log('ok', 'rootfs already present');
  }
}

// ── HTML ──────────────────────────────────────────────────────────────────────
const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Terminal</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg:       #0e0e0e;
    --surface:  #161616;
    --border:   #252525;
    --muted:    #444;
    --text:     #c8c8c8;
    --text-dim: #5a5a5a;
    --green:    #4dff91;
    --red:      #ff5555;
    --yellow:   #ffd700;
    --blue:     #5aafff;
    --cyan:     #4dd9e8;
    --magenta:  #c77dff;
    --white:    #e8e8e8;
    --font:     'JetBrains Mono', 'Courier New', monospace;
  }

  html, body {
    height: 100%;
    background: var(--bg);
    color: var(--text);
    font-family: var(--font);
    font-size: 13px;
    line-height: 1;
    overflow: hidden;
  }

  #app {
    display: flex;
    flex-direction: column;
    height: 100vh;
    padding: 16px;
    gap: 10px;
  }

  /* Header */
  #header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }

  #header-left {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .dot { width: 10px; height: 10px; border-radius: 50%; }
  .dot-red    { background: #ff5f57; }
  .dot-yellow { background: #febc2e; }
  .dot-green  { background: #28c840; }

  #title {
    font-size: 11px;
    color: var(--text-dim);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-left: 4px;
  }

  #header-right {
    display: flex;
    gap: 6px;
  }

  .btn {
    font-family: var(--font);
    font-size: 11px;
    padding: 4px 10px;
    border-radius: 4px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--text-dim);
    cursor: pointer;
    transition: color 0.15s, border-color 0.15s;
    letter-spacing: 0.04em;
  }
  .btn:hover { color: var(--text); border-color: var(--muted); }
  .btn-kill:hover  { color: var(--red);    border-color: var(--red); }
  .btn-reset:hover { color: var(--yellow); border-color: var(--yellow); }

  /* Terminal output */
  #output {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 8px 4px;
    white-space: pre-wrap;
    word-break: break-all;
    line-height: 1.55;
    color: var(--text);
    scrollbar-width: thin;
    scrollbar-color: var(--border) transparent;
  }
  #output::-webkit-scrollbar { width: 6px; }
  #output::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }

  /* Status bar */
  #statusbar {
    font-size: 11px;
    color: var(--text-dim);
    padding: 4px 4px 0;
    border-top: 1px solid var(--border);
    flex-shrink: 0;
    display: flex;
    gap: 16px;
  }

  #conn-status { display: flex; align-items: center; gap: 5px; }
  #conn-dot {
    width: 6px; height: 6px; border-radius: 50%;
    background: var(--text-dim);
    transition: background 0.3s;
  }
  #conn-dot.live { background: var(--green); }
  #conn-dot.dead { background: var(--red); }

  /* Input row */
  #input-row {
    display: flex;
    align-items: center;
    gap: 0;
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 8px 12px;
    flex-shrink: 0;
    transition: border-color 0.15s;
  }
  #input-row:focus-within { border-color: var(--muted); }

  #prompt {
    color: var(--green);
    user-select: none;
    flex-shrink: 0;
    margin-right: 8px;
    font-weight: 500;
  }

  #cmd {
    flex: 1;
    background: transparent;
    border: none;
    outline: none;
    font-family: var(--font);
    font-size: 13px;
    color: var(--white);
    caret-color: var(--green);
  }
  #cmd::placeholder { color: var(--text-dim); }
  #cmd:disabled { opacity: 0.35; }

  /* ANSI colours */
  .c30{color:#333}  .c31{color:var(--red)}     .c32{color:var(--green)}
  .c33{color:var(--yellow)} .c34{color:var(--blue)} .c35{color:var(--magenta)}
  .c36{color:var(--cyan)}   .c37{color:var(--white)}
  .c90{color:var(--muted)}  .c91{color:#ff7070}      .c92{color:#6fffaa}
  .c93{color:#ffe05a}       .c94{color:#7dc4ff}      .c95{color:#d9a0ff}
  .c96{color:#6de9f5}       .c97{color:#ffffff}
  .bold{font-weight:600}
  .sys { color: var(--text-dim); font-style: italic; }
</style>
</head>
<body>
<div id="app">
  <div id="header">
    <div id="header-left">
      <div class="dot dot-red"></div>
      <div class="dot dot-yellow"></div>
      <div class="dot dot-green"></div>
      <span id="title">ubuntu 22.04 — bash</span>
    </div>
    <div id="header-right">
      <button class="btn btn-kill"  id="btn-kill">kill</button>
      <button class="btn btn-reset" id="btn-reset">restart</button>
    </div>
  </div>

  <div id="output"></div>

  <div id="statusbar">
    <div id="conn-status">
      <div id="conn-dot"></div>
      <span id="conn-label">connecting...</span>
    </div>
    <span id="uptime">—</span>
  </div>

  <div id="input-row">
    <span id="prompt">root@ubuntu:~#</span>
    <input id="cmd" type="text" autocomplete="off" spellcheck="false" placeholder="type a command...">
  </div>
</div>

<script>
  const out      = document.getElementById('output');
  const cmd      = document.getElementById('cmd');
  const dot      = document.getElementById('conn-dot');
  const label    = document.getElementById('conn-label');
  const uptime   = document.getElementById('uptime');
  const btnKill  = document.getElementById('btn-kill');
  const btnReset = document.getElementById('btn-reset');

  let connectedAt = null;
  let uptimeTimer = null;

  // Uptime counter
  function startUptime() {
    connectedAt = Date.now();
    clearInterval(uptimeTimer);
    uptimeTimer = setInterval(() => {
      const s = Math.floor((Date.now() - connectedAt) / 1000);
      const h = String(Math.floor(s / 3600)).padStart(2,'0');
      const m = String(Math.floor((s % 3600) / 60)).padStart(2,'0');
      const sec = String(s % 60).padStart(2,'0');
      uptime.textContent = h + ':' + m + ':' + sec;
    }, 1000);
  }

  // ANSI parser
  const ANSI_MAP = {
    '1':'bold','30':'c30','31':'c31','32':'c32','33':'c33','34':'c34',
    '35':'c35','36':'c36','37':'c37','90':'c90','91':'c91','92':'c92',
    '93':'c93','94':'c94','95':'c95','96':'c96','97':'c97'
  };

  function ansiToHtml(raw) {
    // Escape HTML first
    let s = raw.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    // Split on ESC sequences
    let html = '';
    let parts = s.split(/\\x1b\\[|\\u001b\\[/);
    html += parts[0];
    for (let i = 1; i < parts.length; i++) {
      const m = parts[i].match(/^([0-9;]*)m(.*)/s);
      if (!m) { html += parts[i]; continue; }
      const codes = m[1].split(';');
      const content = m[2];
      if (codes[0] === '0' || codes[0] === '') {
        html += '</span>' + content;
      } else {
        const cls = codes.map(c => ANSI_MAP[c] || '').filter(Boolean).join(' ');
        html += (cls ? '<span class="' + cls + '">' : '') + content;
      }
    }
    return html.replace(/\\n/g, '\\n');
  }

  function print(html) {
    out.innerHTML += html;
    out.scrollTop = out.scrollHeight;
  }

  function sysmsg(text) {
    print('<span class="sys">// ' + text + '</span>\\n');
  }

  // WebSocket
  const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
  let ws;

  function connect() {
    ws = new WebSocket(proto + location.host);

    ws.onopen = () => {
      dot.className = 'live';
      label.textContent = 'connected';
      cmd.disabled = false;
      btnKill.disabled = false;
      btnReset.disabled = false;
      startUptime();
      sysmsg('session started');
      cmd.focus();
    };

    ws.onmessage = e => {
      try {
        const d = JSON.parse(e.data);
        if (d.type === 'reload') { location.reload(); return; }
      } catch (_) {}
      print(ansiToHtml(e.data));
    };

    ws.onclose = () => {
      dot.className = 'dead';
      label.textContent = 'disconnected';
      cmd.disabled = true;
      clearInterval(uptimeTimer);
      sysmsg('session ended — refresh to reconnect');
    };

    ws.onerror = () => {
      dot.className = 'dead';
      label.textContent = 'error';
    };
  }

  connect();

  // Send command
  cmd.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || cmd.disabled) return;
    const val = cmd.value;
    if (!val) return;
    ws.send(JSON.stringify({ type: 'cmd', data: val + '\\n' }));
    cmd.value = '';
  });

  btnKill.addEventListener('click', () => {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'action', action: 'SIGINT' }));
    cmd.focus();
  });

  btnReset.addEventListener('click', () => {
    if (!confirm('Restart the shell session?')) return;
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'action', action: 'RESTART' }));
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('button') && !cmd.disabled) cmd.focus();
  });
</script>
</body>
</html>`;

// ── HTTP + WebSocket server ───────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(HTML);
});

const wss = new WebSocket.Server({ server });

function spawnShell() {
  return spawn(PROOT_PATH, [
    '-r', ROOTFS_DIR,
    '-0',
    '-w', '/',
    '-b', '/proc',
    '-b', '/dev',
    '-b', '/sys',
    '/bin/bash', '--login'
  ], {
    env: {
      ...process.env,
      TERM: 'xterm-256color',
      HOME: '/root',
      PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'
    }
  });
}

wss.on('connection', ws => {
  log('info', 'Client connected');

  // Write DNS
  try {
    const etc = path.join(ROOTFS_DIR, 'etc');
    fs.mkdirSync(etc, { recursive: true });
    fs.writeFileSync(path.join(etc, 'resolv.conf'), 'nameserver 8.8.8.8\nnameserver 1.1.1.1\n');
  } catch (_) {}

  let shell = spawnShell();

  function pipe(proc) {
    proc.stdout.on('data', d => { if (ws.readyState === WebSocket.OPEN) ws.send(d.toString()); });
    proc.stderr.on('data', d => { if (ws.readyState === WebSocket.OPEN) ws.send(d.toString()); });
    proc.on('close', code => {
      if (ws.readyState === WebSocket.OPEN && code !== null)
        ws.send(`\n\x1b[31m[process exited: ${code}]\x1b[0m\n`);
    });
  }

  pipe(shell);

  ws.on('message', raw => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'cmd') {
        if (shell.stdin.writable) shell.stdin.write(msg.data);
      } else if (msg.type === 'action') {
        if (msg.action === 'SIGINT') {
          shell.kill('SIGINT');
        } else if (msg.action === 'RESTART') {
          shell.kill();
          shell = spawnShell();
          pipe(shell);
          ws.send(JSON.stringify({ type: 'reload' }));
        }
      }
    } catch (_) {
      if (shell.stdin.writable) shell.stdin.write(raw.toString());
    }
  });

  ws.on('close', () => {
    log('info', 'Client disconnected');
    shell.kill();
  });
});

// ── Boot ──────────────────────────────────────────────────────────────────────
setup().then(() => {
  server.listen(PORT, () => {
    log('ok', `Listening on port ${PORT}`);
  });
}).catch(err => {
  log('err', `Setup failed: ${err.message}`);
  process.exit(1);
});
