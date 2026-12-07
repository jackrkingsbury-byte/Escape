// WebSocket client for the EVENT PROTOCOL (server → overlay, JSON per message) with auto-reconnect.
//
//   {type:'status', mode:'live'|'demo'|'connecting'|'offline', room?, error?}
//   {type:'chat', id, user:{id,name,nickname,avatar?}, text, ts}
//   {type:'gift', id, user, gift:{id,name,coins,count,image?}, ts}   (final count of a streak)
//   {type:'like', user, count, total, ts}  ·  {type:'follow', user, ts}  ·  {type:'share', user, ts}
//   {type:'control', action:'accept'|'deny'|'skip'|'pause'|'resume'|'party'|'clear'}
//
// URL: ws(s)://<same host>/ws, or ?ws=… . While the socket is down the overlay treats the mode as 'offline'
// (so the DEMO badge shows: nothing on screen can claim to be live). Duplicate event ids (e.g. replays after a
// reconnect) are dropped.

export class Net {
  constructor(onMessage, onSocket) {
    this.onMessage = onMessage; this.onSocket = onSocket || (() => {});
    const q = new URLSearchParams(location.search);
    this.url = q.get('ws') || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    this.backoff = 1000; this.ws = null; this.seen = new Set(); this.seenOrder = [];
    this.connected = false;
  }
  start() { this._connect(); }
  _connect() {
    let ws;
    try { ws = new WebSocket(this.url); } catch (e) { console.warn('[overlay] websocket error', e); return this._retry(); }
    this.ws = ws;
    ws.onopen = () => {
      this.connected = true; this.backoff = 1000; this.onSocket(true);
      console.log('[overlay] connected to', this.url);
      try { ws.send(JSON.stringify({ type: 'hello', role: 'overlay' })); } catch { /* ignore */ }
    };
    ws.onmessage = (ev) => {
      let msgs;
      try { msgs = JSON.parse(ev.data); } catch { return; }
      for (const m of Array.isArray(msgs) ? msgs : [msgs]) {
        if (!m || typeof m !== 'object' || typeof m.type !== 'string') continue;
        if (m.id != null && m.type !== 'status' && m.type !== 'control') {
          const k = m.type + ':' + m.id;
          if (this.seen.has(k)) continue;
          this.seen.add(k); this.seenOrder.push(k);
          if (this.seenOrder.length > 2000) this.seen.delete(this.seenOrder.shift());
        }
        try { this.onMessage(m); } catch (e) { console.error('[overlay] handler error', e, m); }
      }
    };
    ws.onclose = () => { if (this.connected) console.warn('[overlay] socket closed — reconnecting'); this.connected = false; this.onSocket(false); this._retry(); };
    ws.onerror = () => { try { ws.close(); } catch { /* ignore */ } };
  }
  _retry() {
    clearTimeout(this._t);
    this._t = setTimeout(() => this._connect(), this.backoff);
    this.backoff = Math.min(10000, this.backoff * 1.6);
  }
  /** overlay → server (best effort; e.g. state for the control page) */
  send(obj) { if (this.ws && this.ws.readyState === 1) { try { this.ws.send(JSON.stringify(obj)); } catch { /* ignore */ } } }
}
