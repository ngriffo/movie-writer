/* Movie Actor, hands-free lines: hears when you have finished speaking.
   Only how loud the room is gets looked at, on this device. No words are read, nothing is recorded, kept or sent. */

/* One of your lines. hear(level in dB, time in ms) returns true once, when you have finished.
   Every time, the whole turn is judged again with what has been heard since: the room can only be told from a voice afterwards. */
export function listener(words){
  const need = Math.max(250, words * 145), enough = Math.min(700, 200 + words * 40), T = [], L = [];
  let smooth = null, floor, top = -200, speaking = false, done = false;
  const SPAN = 2500, low = (i, j) => { let m = L[i]; for (; i <= j; i++) if (L[i] < m) m = L[i]; return m; };
  return {
    get speaking(){ return speaking; }, get floor(){ return floor; }, get top(){ return top; },
    hear(db, t){
      if (done || !Number.isFinite(db)) return false;
      smooth = smooth === null ? db : smooth + (db - smooth) * (1 - Math.exp(-Math.min(200, t - T[T.length - 1]) / 45));
      T.push(t); L.push(smooth); if (T.length > 4500){ T.shift(); L.shift(); }
      const n = T.length - 1; if (t - T[0] < 300) return false;
      let first = 0, voiced = 0, heard = -1e9, i0 = 0, j1 = 0; top = -200;
      for (let i = 0; i <= n; i++) if (L[i] > top) top = L[i];
      for (let i = 0; i <= n; i++){
        // a voice keeps dropping back to the room, before and after. A fan that starts running does not, so it becomes the room
        while (T[i0] < T[i] - SPAN) i0++; while (j1 < n && T[j1 + 1] <= T[i] + SPAN) j1++;
        let room = low(i0, i); const back = T[i] - T[0] < 1500, ahead = T[j1] - T[i] > 1500;
        if (ahead || back) room = back ? low(i, j1) : Math.max(room, low(i, j1));
        const loud = L[i] > room + Math.max(7, Math.min(16, (top - room) * .4)) && L[i] > -66;
        if (voiced < enough && T[i] - heard > 600){ voiced = 0; first = 0; } // a cough or a door is not a line
        if (loud){ if (!first) first = T[i]; voiced += i ? Math.min(200, T[i] - T[i - 1]) : 0; heard = T[i]; }
        if (i === n) floor = room;
      }
      speaking = voiced >= enough;
      // most of the line said: a normal pause ends it. Hardly any of it: that was a breath, or a shorter version, so wait longer
      return done = speaking && t - heard > (heard - first >= need ? 1200 : 3200);
    }
  };
}

/* The microphone. Call open() from a tap. */
export function ear({echo = true} = {}){
  let stream = null, ctx = null, node = null, buf = null, timer = 0, turn = 0;
  const level = () => { node.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x; return 10 * Math.log10(s / buf.length + 1e-12); };
  const me = {
    get on(){ return !!stream; },
    async open(){
      if (stream) return void ctx.resume?.().catch(() => {});
      const mine = ++turn;
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.().catch(() => {});
      const s = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:echo, noiseSuppression:false, autoGainControl:false}});
      if (mine !== turn || !ctx) return s.getTracks().forEach(t => t.stop()); // closed while the phone was asking
      stream = s; node = ctx.createAnalyser(); node.fftSize = 2048; buf = new Float32Array(node.fftSize);
      const cut = ctx.createBiquadFilter(); cut.type = 'highpass'; cut.frequency.value = 120;
      ctx.createMediaStreamSource(s).connect(cut); cut.connect(node);
      if (ctx.state !== 'running') await ctx.resume();
    },
    level:() => stream ? level() : -200,
    // waits for one line, then done(). The first moment is skipped, so the end of the reader's voice is not taken for yours
    wait(words, done, note){
      clearInterval(timer); const l = listener(words), from = performance.now() + 250;
      timer = setInterval(() => {
        const t = performance.now(); if (!stream || t < from) return;
        const db = level(), end = l.hear(db, t); note?.(l, db);
        if (end){ clearInterval(timer); done(l); }
      }, 40);
    },
    rest(){ clearInterval(timer); },
    close(){ turn++; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); stream = node = null; },
    end(){ me.close(); ctx?.close().catch(() => {}); ctx = null; }
  };
  return me;
}
