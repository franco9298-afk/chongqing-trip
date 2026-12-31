/* 家庭同步：每台手机都存有完整资料，经加密后通过几个中继互相交换。中继只看得到密文。 */
(() => {
const AB = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const enc = new TextEncoder(), dec = new TextDecoder();
const RELAYS = window.__RELAYS || ['wss://mqtt.eclipseprojects.io:443/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://broker-cn.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const check = s => { let n = 7; for (const c of s) n = (n * 33 + AB.indexOf(c)) % 961; return AB[n % 31]; };
const clean = s => (s || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
const validCode = s => { s = clean(s); return s.length === 9 && [...s].every(c => AB.includes(c)) && check(s.slice(0, 8)) === s[8]; };
const fmtCode = s => clean(s).replace(/(.{3})(?=.)/g, '$1-');
const makeCode = () => { const r = crypto.getRandomValues(new Uint32Array(8)); const s = [...r].map(x => AB[x % 31]).join(''); return fmtCode(s + check(s)); };

const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const pkt = (h, ...parts) => {
  let n = 0; for (const p of parts) n += p.length;
  const len = []; let x = n; do { let b = x % 128; x = x >> 7; if (x) b |= 128; len.push(b); } while (x);
  const out = new Uint8Array(1 + len.length + n); out[0] = h; out.set(len, 1); let o = 1 + len.length;
  for (const p of parts) { out.set(p, o); o += p.length; } return out;
};

class Relay {
  constructor(url, topic, dev, on) { Object.assign(this, { url, topic, dev, on, ready: false, dead: false, wait: 1500, pid: 0, acks: new Map() }); this.open(); }
  open() {
    if (this.dead) return; let ws;
    try { ws = new WebSocket(this.url, 'mqtt'); } catch (e) { return this.retry(); }
    this.ws = ws; ws.binaryType = 'arraybuffer'; this.buf = new Uint8Array(0);
    this.to = setTimeout(() => ws.close(), 12000);
    ws.onopen = () => ws.send(pkt(0x10, str('MQTT'), [4, 2, 0, 50], str('cq' + this.dev + Math.random().toString(36).slice(2, 8))));
    ws.onmessage = e => { const a = new Uint8Array(e.data), b = new Uint8Array(this.buf.length + a.length); b.set(this.buf); b.set(a, this.buf.length); this.buf = b; this.parse(); };
    ws.onclose = () => { if (this.ws !== ws) return; clearTimeout(this.to); clearInterval(this.ping); this.ready = false; this.acks.clear(); this.on.state(); this.retry(); };
    ws.onerror = () => {};
  }
  retry() { if (this.dead) return; clearTimeout(this.rt); this.rt = setTimeout(() => this.open(), this.wait); this.wait = Math.min(this.wait * 1.7, 8000); }
  parse() {
    for (;;) {
      const b = this.buf; if (b.length < 2) return; let i = 1, n = 0, m = 1, c;
      do { if (i >= b.length) return; c = b[i++]; n += (c & 127) * m; m *= 128; if (i > 5) break; } while (c & 128);
      if (b.length < i + n) return; const p = b.subarray(i, i + n); this.handle(b[0], p); this.buf = b.slice(i + n);
    }
  }
  handle(h, p) {
    const t = h >> 4;
    if (t === 2) {
      clearTimeout(this.to); if (p[1]) return this.ws.close(); this.wait = 1500; this.ready = true; let miss = 0; this.pong = true;
      this.ping = setInterval(() => { if (!this.pong && ++miss > 0) return this.ws.close(); if (this.pong) miss = 0; this.pong = false; this.ws.send(new Uint8Array([0xC0, 0])); }, 12000);
      this.ws.send(pkt(0x82, [0, 1], str(this.topic + '/+'), [0])); this.on.ready(this);
    } else if (t === 3) {
      const l = p[0] << 8 | p[1], name = dec.decode(p.subarray(2, 2 + l)), q = h >> 1 & 3; let o = 2 + l;
      if (q) { this.ws.send(new Uint8Array([0x40, 2, p[o], p[o + 1]])); o += 2; }
      if (!name.endsWith('/' + this.dev) && p.length > o) this.on.data(p.slice(o), name.slice(name.lastIndexOf('/') + 1), !(h & 1));
    } else if (t === 4) { const id = p[0] << 8 | p[1], v = this.acks.get(id); if (v !== undefined) { this.acks.delete(id); this.on.ack(v); } }
    else if (t === 13) this.pong = true;
  }
  publish(bytes, ver) {
    if (!this.ready || this.ws.readyState !== 1) return;
    this.pid = this.pid % 65000 + 2; this.acks.set(this.pid, ver); const id = this.pid, ws = this.ws; setTimeout(() => { if (this.ws === ws && this.acks.has(id)) ws.close(); }, 6000); /* 送出后迟迟没有回音，就当作断线重连 */
    this.ws.send(pkt(0x33, str(this.topic + '/' + this.dev), [this.pid >> 8, this.pid & 255], bytes));
  }
  whisper(bytes) { if (this.ready && this.ws.readyState === 1) this.ws.send(pkt(0x30, str(this.topic + '/' + this.dev), bytes)); }
  stop() { this.dead = true; clearTimeout(this.rt); clearTimeout(this.to); clearInterval(this.ping); this.ready = false; try { this.ws && this.ws.close(); } catch (e) {} }
}

class Sync {
  constructor({ dev, getState, onRemote, onStatus, who = () => null }) { Object.assign(this, { dev, getState, onRemote, onStatus, who, relays: [], ver: 0, acked: 0, peers: {}, last: 0 }); setInterval(() => { if (this.relays.some(r => r.ready)) this.beat(); this.onStatus(); }, 10000); }
  /* 对账：每台手机不断报出自己资料的“指纹”，只要有一台不一样，就互相补齐 */
  print() { const o = this.getState(); let a = 7, b = 11; for (const k of Object.keys(o).sort()) for (const c of `${k}|${o[k][1]}|${o[k][2]};`) { const n = c.charCodeAt(0); a = Math.imul(a ^ n, 16777619) >>> 0; b = Math.imul(b + n, 2654435761) >>> 0; } return a.toString(36) + b.toString(36); }
  meta() { return { me: this.who(), h: this.print() }; }
  async beat() { if (!this.key) return; try { const b = await this.seal({}); this.relays.forEach(r => r.whisper(b)); } catch (e) {} }
  soon() { if (this.st) return; this.st = setTimeout(() => { this.st = 0; this.last = Date.now(); this.send(); }, Math.max(80 + Math.random() * 250, 2000 - (Date.now() - this.last))); }
  tell() { clearTimeout(this.bt); this.bt = setTimeout(() => this.beat(), 60 + Math.random() * 200); }
  online() { const t = Date.now(); return Object.values(this.peers).filter(p => t - p.t < 26000).map(p => ({ me: p.me, same: p.h === this.print() })); }
  async start(code) {
    this.stop(); const run = this.run = {};
    const base = await crypto.subtle.importKey('raw', enc.encode(clean(code)), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('chongqing-2027'), iterations: 210000 }, base, 512));
    const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    if (this.run !== run) return; this.key = key;
    this.topic = 'cq27/' + [...bits.slice(32, 48)].map(b => b.toString(16).padStart(2, '0')).join('');
    this.connect();
  }
  connect() {
    if (!this.key || this.relays.length) return; this.ver++;
    const on = { ready: r => { this.onStatus(); this.send(r); }, data: (d, f, l) => this.recv(d, f, l), ack: v => { if (v > this.acked) this.acked = v; this.onStatus(); }, state: () => this.onStatus() };
    this.relays = RELAYS.map(u => new Relay(u, this.topic, this.dev, on));
  }
  pause() { this.relays.forEach(r => r.stop()); this.relays = []; this.onStatus(); }
  stop() { this.pause(); this.key = null; this.run = null; clearTimeout(this.tm); }
  async seal(state = this.getState()) { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, enc.encode(JSON.stringify({ ...state, _: this.meta() })))); const o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
  /* 一次只送一份，保证中继留下的永远是最新的 */
  send(one) { return this.q = (this.q || Promise.resolve()).then(async () => { if (!this.key) return; const v = this.ver, b = await this.seal(); (one ? [one] : this.relays).forEach(r => r.publish(b, v)); }).catch(() => {}); }
  changed() { this.ver++; this.onStatus(); clearTimeout(this.tm); this.tm = setTimeout(() => this.send(), 20); }
  async recv(d, from, live) {
    let o; try { o = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, this.key, d.slice(12)))); } catch (e) { return; }
    const m = o._; delete o._; const was = this.print();
    if (Object.keys(o).length) this.onRemote(o); const now = this.print();
    if (m && live && !(Date.now() - this.peers[from]?.t < 26000)) this.tell(); /* 有人刚打开，马上回应 */
    if (m && live) this.peers[from] = { me: m.me, h: m.h, t: Date.now() };
    if (now !== was) this.tell();
    if (m ? m.h !== now : Object.entries(this.getState()).some(([k, v]) => !o[k] || o[k][1] < v[1])) this.soon();
    this.onStatus();
  }
  get status() { if (!this.key) return 'off'; if (!this.relays.some(r => r.ready)) return 'offline'; return this.acked >= this.ver ? 'ok' : 'busy'; }
}
window.FamilySync = { Sync, validCode, fmtCode, makeCode, clean };
})();
