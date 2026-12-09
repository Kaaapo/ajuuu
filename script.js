/* ==========================================================
   ME VALE V · TITO DOUBLE P
   Karaoke palabra por palabra · autoscroll · reproductor
   Animaciones con GSAP (si no carga, todo sigue funcionando)
   ========================================================== */

(() => {
    'use strict';

    const $  = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

    const G = window.gsap || null;
    if (G) {
        const plugins = [window.ScrollTrigger, window.ScrollToPlugin, window.SplitText].filter(Boolean);
        G.registerPlugin(...plugins);
    }
    const ST = G && window.ScrollTrigger;
    const Split = G && window.SplitText;
    const canScrollTo = G && window.ScrollToPlugin;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---------- Elementos ----------
    const intro        = $('#intro');
    const enterBtn     = $('#enter-btn');
    const loadBar      = $('#load-bar');
    const loadLabel    = $('#load-label');
    const app          = $('#app');
    const audio        = $('#audio');
    const sectionLabel = $('#section-label');
    const scrollProg   = $('#scroll-progress');
    const hero         = $('#hero');
    const heroPlay     = $('#hero-play');
    const heroPlayTxt  = $('#hero-play-txt');
    const heroLyrics   = $('#hero-lyrics');
    const heroGlow     = $('#hero-glow');
    const ringCanvas   = $('#ring');
    const embersCanvas = $('#embers');
    const stage        = $('#lyrics-stage');
    const cursorEl     = $('#line-cursor');
    const navEl        = $('#lyrics-nav');
    const dockSection  = $('#dock-section');
    const playBtn      = $('#play-btn');
    const playGlow     = $('#play-glow');
    const prevBtn      = $('#prev-btn');
    const nextBtn      = $('#next-btn');
    const wave         = $('#wave');
    const waveBase     = $('#wave-base');
    const waveGold     = $('#wave-gold');
    const wavePlayed   = $('#wave-played');
    const waveMarkers  = $('#wave-markers');
    const waveHead     = $('#wave-head');
    const waveTip      = $('#wave-tip');
    const dockTime     = $('#dock-time');
    const autoBtn      = $('#auto-btn');
    const loopBtn      = $('#loop-btn');
    const muteBtn      = $('#mute-btn');
    const volume       = $('#volume');
    const resumePill   = $('#resume-pill');
    const syncBtn      = $('#sync-btn');
    const syncResetBtn = $('#sync-reset-btn');
    const syncBanner   = $('#sync-banner');
    const syncTap      = $('#sync-tap');
    const offMinus     = $('#offset-minus');
    const offPlus      = $('#offset-plus');
    const offVal       = $('#offset-val');
    const toastEl      = $('#toast');

    // ---------- Utilidades ----------
    const KEYS = { vol: 'mvv:vol', muted: 'mvv:muted', loop: 'mvv:loop', auto: 'mvv:auto', sync: 'mvv:sync2', offset: 'mvv:offset' };
    const store = {
        get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin storage */ } },
        del(k)    { try { localStorage.removeItem(k); } catch { /* sin storage */ } },
    };
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const fmt = (s) => {
        if (!isFinite(s) || s < 0) s = 0;
        return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
    };
    const dpr = () => Math.min(window.devicePixelRatio || 1, 2);
    let toastTimer;
    function toast(msg, ms = 2400) {
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
    }

    /* ==========================================================
       MODELO DE LA LETRA
       ========================================================== */
    const blocks = $$('.lyric-block');
    const lines = [];
    blocks.forEach((block, bi) => {
        $$('.lyric-line', block).forEach((el) => {
            const text = el.textContent.trim().replace(/\s+/g, ' ');
            el.textContent = '';
            const words = text.split(' ').map((w, k) => {
                if (k) el.appendChild(document.createTextNode(' '));
                const span = document.createElement('span');
                span.className = 'w';
                span.textContent = w;
                el.appendChild(span);
                return { el: span, s: 0, e: 0 };
            });
            el.dataset.index = lines.length;
            el.tabIndex = 0;
            el.setAttribute('role', 'button');
            lines.push({ el, block, bi, label: block.dataset.label, words, start: 0, end: 0, until: 0 });
        });
    });

    const BASE = Array.isArray(window.LYRIC_TIMING) && window.LYRIC_TIMING.length === lines.length ? window.LYRIC_TIMING : null;
    let offset = clamp(Number(store.get(KEYS.offset, 0)) || 0, -5, 5);

    function applyTiming() {
        const custom = store.get(KEYS.sync, null);
        const useCustom = Array.isArray(custom) && custom.length === lines.length && custom.every(Number.isFinite);

        lines.forEach((l, i) => {
            const b = BASE ? BASE[i] : [5 + i * 3, 7.5 + i * 3, null];
            const shift = useCustom ? custom[i] - b[0] : 0;
            l.start = b[0] + shift;
            l.end = b[1] + shift;
            const wt = b[2];
            if (wt && wt.length === l.words.length) {
                l.words.forEach((w, k) => { w.s = wt[k][0] + shift; w.e = wt[k][1] + shift; });
            } else {
                const span = (l.end - l.start) / l.words.length;
                l.words.forEach((w, k) => { w.s = l.start + span * k; w.e = w.s + span; });
            }
        });
        // una línea sigue "activa" hasta que empieza la otra, o 1.2 s después de acabar si hay hueco
        lines.forEach((l, i) => {
            const next = lines[i + 1] ? lines[i + 1].start : Infinity;
            l.until = Math.min(next, l.end + 1.2);
        });
        syncResetBtn.classList.toggle('hidden', !useCustom);
        buildSections();
        buildMarkers();
        lastRef = -9;
        curSection = undefined;
    }

    // Secciones (para la navegación lateral y las marcas de la onda)
    let sections = [];
    function buildSections() {
        sections = [];
        lines.forEach((l) => {
            const last = sections[sections.length - 1];
            if (!last || last.bi !== l.bi) sections.push({ bi: l.bi, label: l.label, block: l.block, start: l.start, end: l.end, first: l });
            else last.end = l.end;
        });
        navEl.innerHTML = '';
        sections.forEach((s) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'nav-item';
            b.innerHTML = `<span>${s.label}</span><time>${fmt(s.start + offset)}</time><span class="nav-bar"><i></i></span>`;
            b.addEventListener('click', () => { seekToLine(lines.indexOf(s.first)); if (audio.paused) play(); });
            navEl.appendChild(b);
            s.nav = b;
            s.bar = b.querySelector('.nav-bar i');
        });
    }

    /* ==========================================================
       AUDIO
       ========================================================== */
    let loopOn = store.get(KEYS.loop, true);
    audio.loop = loopOn;
    audio.volume = clamp(Number(store.get(KEYS.vol, 0.8)), 0, 1);
    audio.muted = !!store.get(KEYS.muted, false);
    volume.value = audio.volume;

    // Precarga completa del mp3 como blob: muestra % real y hace que adelantar funcione
    // aunque el servidor (python http.server) no soporte peticiones de rango.
    function setLoad(p) {
        loadBar.style.transform = `scaleX(${p})`;
        loadLabel.textContent = p >= 1 ? 'LISTA PA\' SONAR' : `CARGANDO LA ROLA · ${Math.round(p * 100)}%`;
    }
    async function preload() {
        if (!location.protocol.startsWith('http') || !window.fetch) { setLoad(1); return; }
        try {
            const res = await fetch(audio.getAttribute('src'));
            if (!res.ok) throw new Error(res.status);
            const total = Number(res.headers.get('content-length')) || 0;
            let blob;
            if (res.body && total) {
                const reader = res.body.getReader();
                const chunks = [];
                let got = 0;
                for (;;) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    chunks.push(value);
                    got += value.length;
                    setLoad(got / total);
                }
                blob = new Blob(chunks, { type: 'audio/mpeg' });
            } else {
                blob = await res.blob();
            }
            const t = audio.currentTime;
            const wasPlaying = !audio.paused;
            audio.src = URL.createObjectURL(blob);
            audio.addEventListener('loadedmetadata', () => {
                if (t > 0) audio.currentTime = t;
                if (wasPlaying) audio.play().catch(() => {});
            }, { once: true });
        } catch (err) {
            console.warn('Precarga falló, se usa streaming:', err);
        }
        setLoad(1);
    }
    preload();

    let audioCtx = null;
    let analyser = null;
    let freq = null;
    function setupAudioGraph() {
        if (audioCtx || location.protocol === 'file:') return; // en file:// el analizador silenciaría el audio
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
            audioCtx = new AC();
            const src = audioCtx.createMediaElementSource(audio);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 512;
            analyser.smoothingTimeConstant = 0.8;
            src.connect(analyser);
            analyser.connect(audioCtx.destination);
            freq = new Uint8Array(analyser.frequencyBinCount);
        } catch (err) {
            console.warn('Visualizador real no disponible:', err);
            analyser = null;
        }
    }

    function play() {
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
        return audio.play().catch(() => toast('Dale play pa\' escuchar ▶'));
    }
    const togglePlay = () => (audio.paused ? play() : audio.pause());

    function seek(t) {
        const d = audio.duration;
        if (!d || !isFinite(d)) return;
        audio.currentTime = clamp(t, 0, d - 0.05);
        holdUntil = 0;
        resumePill.classList.remove('show');
        forceScroll = true;
    }
    const lyricT = () => audio.currentTime - offset;
    function seekToLine(i) {
        if (i < 0 || i >= lines.length) return;
        seek(lines[i].start + offset - 0.08);
    }

    function paintPlay() {
        const playing = !audio.paused;
        document.body.classList.toggle('is-playing', playing);
        heroPlayTxt.textContent = playing ? 'PAUSAR' : 'REPRODUCIR';
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    }
    audio.addEventListener('play', paintPlay);
    audio.addEventListener('pause', paintPlay);
    audio.addEventListener('loadedmetadata', () => { buildMarkers(); });
    audio.addEventListener('error', () => { if (!audio.src.startsWith('blob:')) toast('No se pudo cargar el audio 😕', 4000); });
    playBtn.addEventListener('click', togglePlay);
    heroPlay.addEventListener('click', togglePlay);

    prevBtn.addEventListener('click', () => {
        const t = lyricT();
        let i = lineIndexAt(t);
        if (i >= 0 && t - lines[i].start < 1.2) i--;
        seekToLine(Math.max(0, i));
    });
    nextBtn.addEventListener('click', () => seekToLine(Math.min(lines.length - 1, lineIndexAt(lyricT()) + 1)));

    // Volumen / mute / repetir
    function paintVolume() {
        const v = audio.muted ? 0 : audio.volume;
        volume.style.setProperty('--v', v * 100 + '%');
        muteBtn.textContent = v === 0 ? '🔇' : v < 0.45 ? '🔉' : '🔊';
    }
    volume.addEventListener('input', () => {
        audio.volume = Number(volume.value);
        audio.muted = audio.volume === 0;
        store.set(KEYS.vol, audio.volume);
        store.set(KEYS.muted, audio.muted);
        paintVolume();
    });
    function toggleMute() {
        audio.muted = !audio.muted;
        if (!audio.muted && audio.volume === 0) { audio.volume = 0.6; volume.value = 0.6; }
        store.set(KEYS.muted, audio.muted);
        paintVolume();
    }
    muteBtn.addEventListener('click', toggleMute);
    paintVolume();

    function paintLoop() { loopBtn.classList.toggle('on', loopOn); loopBtn.setAttribute('aria-pressed', loopOn); }
    loopBtn.addEventListener('click', () => {
        loopOn = !loopOn;
        audio.loop = loopOn;
        store.set(KEYS.loop, loopOn);
        paintLoop();
        toast(loopOn ? 'Repetir: activado ↻' : 'Repetir: desactivado');
    });
    paintLoop();

    // Offset de sincronía (positivo = la letra va más tarde)
    function paintOffset() {
        offVal.textContent = (offset > 0 ? '+' : '') + offset.toFixed(1) + ' s';
        sections.forEach((s) => { const t = s.nav && s.nav.querySelector('time'); if (t) t.textContent = fmt(s.start + offset); });
        buildMarkers();
    }
    function nudge(d) {
        offset = Math.round(clamp(offset + d, -5, 5) * 10) / 10;
        store.set(KEYS.offset, offset);
        paintOffset();
        lastRef = -9;
        toast(offset === 0 ? 'Sincronía original' : `Letra ${offset > 0 ? 'retrasada' : 'adelantada'} ${Math.abs(offset).toFixed(1)} s`, 1400);
    }
    offMinus.addEventListener('click', () => nudge(-0.1));
    offPlus.addEventListener('click', () => nudge(0.1));

    // Media Session
    if ('mediaSession' in navigator) {
        try {
            navigator.mediaSession.metadata = new MediaMetadata({ title: 'Me Vale V', artist: 'Tito Double P', album: 'Corridos Tumbados' });
            const ms = navigator.mediaSession;
            ms.setActionHandler('play', play);
            ms.setActionHandler('pause', () => audio.pause());
            ms.setActionHandler('seekbackward', () => seek(audio.currentTime - 10));
            ms.setActionHandler('seekforward', () => seek(audio.currentTime + 10));
            ms.setActionHandler('seekto', (e) => seek(e.seekTime));
            ms.setActionHandler('previoustrack', () => prevBtn.click());
            ms.setActionHandler('nexttrack', () => nextBtn.click());
        } catch { /* soporte parcial */ }
    }

    /* ==========================================================
       FORMA DE ONDA (barra de progreso)
       ========================================================== */
    const PEAKS = window.WAVE_PEAKS || new Array(200).fill(0.5);
    let waveW = 0;

    function drawWave() {
        const d = dpr();
        const w = wave.clientWidth;
        const h = wave.clientHeight;
        if (!w || !h) return;
        waveW = w;
        [waveBase, waveGold].forEach((c, ci) => {
            c.width = w * d;
            c.height = h * d;
            const ctx = c.getContext('2d');
            ctx.setTransform(d, 0, 0, d, 0, 0);
            ctx.clearRect(0, 0, w, h);
            if (ci === 0) {
                ctx.fillStyle = 'rgba(243,239,232,0.16)';
            } else {
                const g = ctx.createLinearGradient(0, 0, 0, h);
                g.addColorStop(0, '#ffd97e');
                g.addColorStop(1, '#c98f2a');
                ctx.fillStyle = g;
            }
            const bw = 2;
            const gap = 2;
            const n = Math.floor(w / (bw + gap));
            for (let i = 0; i < n; i++) {
                const v = PEAKS[Math.floor((i / n) * PEAKS.length)];
                const bh = Math.max(2, v * h * 0.92);
                ctx.fillRect(i * (bw + gap), (h - bh) / 2, bw, bh);
            }
        });
    }

    function buildMarkers() {
        waveMarkers.innerHTML = '';
        const d = audio.duration;
        if (!d || !isFinite(d)) return;
        sections.forEach((s) => {
            const m = document.createElement('span');
            m.className = 'wave-marker';
            m.style.left = ((s.start + offset) / d) * 100 + '%';
            m.title = s.label;
            waveMarkers.appendChild(m);
        });
    }

    let dragging = false;
    const pctAt = (e) => { const r = wave.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
    function tipAt(p) {
        if (!audio.duration) return;
        waveTip.textContent = fmt(p * audio.duration);
        const tw = waveTip.offsetWidth;
        waveTip.style.transform = `translateX(${clamp(p * waveW - tw / 2, -10, waveW - tw + 10)}px)`;
    }
    wave.addEventListener('pointerdown', (e) => {
        if (!audio.duration) return;
        dragging = true;
        wave.setPointerCapture(e.pointerId);
        wave.classList.add('dragging');
        tipAt(pctAt(e));
        paintProgress(pctAt(e));
    });
    wave.addEventListener('pointermove', (e) => { tipAt(pctAt(e)); if (dragging) paintProgress(pctAt(e)); });
    wave.addEventListener('pointerup', (e) => {
        if (!dragging) return;
        dragging = false;
        wave.classList.remove('dragging');
        seek(pctAt(e) * audio.duration);
    });
    wave.addEventListener('pointercancel', () => { dragging = false; wave.classList.remove('dragging'); });
    wave.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            seek(audio.currentTime + (e.key === 'ArrowRight' ? 5 : -5));
        }
    });

    function paintProgress(p) {
        wavePlayed.style.transform = `translateX(${(p - 1) * 100}%)`;
        waveGold.style.transform = `translateX(${(1 - p) * 100}%)`;
        waveHead.style.transform = `translateX(${p * waveW - 1}px)`;
    }

    /* ==========================================================
       AUTOSCROLL
       ========================================================== */
    let autoOn = store.get(KEYS.auto, true);
    let holdUntil = 0;
    let forceScroll = false;
    const HOLD_MS = 4500;

    function paintAuto() {
        autoBtn.classList.toggle('on', autoOn);
        autoBtn.setAttribute('aria-pressed', autoOn);
        if (!autoOn) resumePill.classList.remove('show');
    }
    function toggleAuto(force) {
        autoOn = typeof force === 'boolean' ? force : !autoOn;
        store.set(KEYS.auto, autoOn);
        paintAuto();
        toast(autoOn ? 'Autoscroll: activado' : 'Autoscroll: desactivado');
        if (autoOn) resumeAuto();
    }
    autoBtn.addEventListener('click', () => toggleAuto());
    paintAuto();

    function userScrolled() {
        if (G) G.killTweensOf(window);
        if (!autoOn || audio.paused || activeIdx < 0) return;
        holdUntil = performance.now() + HOLD_MS;
        resumePill.classList.add('show');
    }
    window.addEventListener('wheel', userScrolled, { passive: true });
    window.addEventListener('touchmove', userScrolled, { passive: true });

    function resumeAuto() {
        holdUntil = 0;
        resumePill.classList.remove('show');
        if (activeIdx >= 0) scrollToLine(lines[activeIdx].el);
    }
    resumePill.addEventListener('click', resumeAuto);

    function scrollToY(y, dur = 0.9) {
        y = Math.max(0, y);
        if (canScrollTo && !reduce) {
            G.to(window, { scrollTo: { y, autoKill: false }, duration: dur, ease: 'power3.out', overwrite: true });
        } else {
            window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
        }
    }
    function scrollToLine(el) {
        if (!autoOn) return;
        const r = el.getBoundingClientRect();
        const top = 56;
        const dockH = window.innerWidth <= 900 ? 140 : 100;
        const focus = top + (window.innerHeight - top - dockH) * 0.42;
        scrollToY(window.scrollY + r.top + r.height / 2 - focus);
    }

    /* ==========================================================
       KARAOKE
       ========================================================== */
    let lastRef = -9;      // última línea que ya empezó
    let activeIdx = -1;    // línea activa (-1 = ninguna)
    let wordIdx = -1;
    let curBlock = null;
    let curSection;

    function lineIndexAt(t) {
        let lo = 0, hi = lines.length - 1, ans = -1;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (lines[mid].start <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
        }
        return ans;
    }

    function clearWords(l) {
        l.words.forEach((w) => { w.el.classList.remove('sung', 'now'); w.el.style.removeProperty('--p'); });
    }

    function moveCursor(el) {
        if (!el) {
            if (G) G.to(cursorEl, { opacity: 0, duration: 0.4, overwrite: 'auto' }); else cursorEl.style.opacity = 0;
            return;
        }
        const sr = stage.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        const y = r.top - sr.top + r.height * 0.15;
        const h = r.height * 0.7;
        if (G) G.to(cursorEl, { y, height: h, opacity: 1, duration: 0.55, ease: 'power3.out', overwrite: true });
        else { cursorEl.style.transform = `translateY(${y}px)`; cursorEl.style.height = h + 'px'; cursorEl.style.opacity = 1; }
    }

    function setLabel(txt) {
        if (sectionLabel.textContent !== txt) { sectionLabel.textContent = txt; dockSection.textContent = txt; }
    }

    function updateKaraoke(t) {
        if (resumePill.classList.contains('show') && performance.now() > holdUntil) resumeAuto();

        const ref = sync ? sync.idx - 1 : lineIndexAt(t);
        const active = sync ? ref : (ref >= 0 && t < lines[ref].until ? ref : -1);

        if (ref !== lastRef || active !== activeIdx) {
            const prevActive = activeIdx;
            const prevRef = lastRef;
            if (prevActive >= 0 && prevActive !== active) {
                lines[prevActive].el.classList.remove('active');
                clearWords(lines[prevActive]);
            }
            lines.forEach((l, i) => l.el.classList.toggle('past', i < ref || (i === ref && active === -1)));
            lastRef = ref;
            activeIdx = active;
            wordIdx = -1;

            const block = active >= 0 ? lines[active].block : null;
            if (block !== curBlock) {
                if (curBlock) curBlock.classList.remove('current');
                if (block) block.classList.add('current');
                curBlock = block;
            }

            if (active >= 0) {
                const l = lines[active];
                l.el.classList.add('active');
                moveCursor(l.el);
                if (forceScroll || performance.now() > holdUntil) scrollToLine(l.el);
            } else {
                moveCursor(null);
                // regresó al inicio (loop o seek atrás): sube al hero
                if (ref === -1 && prevRef >= 0 && autoOn && performance.now() > holdUntil) scrollToY(0, 1.2);
            }
            forceScroll = false;
        }

        // palabra por palabra
        if (activeIdx >= 0 && !sync) {
            const l = lines[activeIdx];
            let k = -1;
            for (let i = 0; i < l.words.length; i++) { if (l.words[i].s <= t) k = i; else break; }
            if (k !== wordIdx) {
                l.words.forEach((w, i) => {
                    w.el.classList.toggle('sung', i < k);
                    w.el.classList.toggle('now', i === k);
                    if (i !== k) w.el.style.removeProperty('--p');
                });
                wordIdx = k;
            }
            if (k >= 0) {
                const w = l.words[k];
                const p = clamp((t - w.s) / Math.max(0.12, w.e - w.s), 0, 1);
                w.el.style.setProperty('--p', (p * 100).toFixed(1) + '%');
            }
        }

        // sección actual (nav lateral)
        let sec = null;
        for (const s of sections) if (t >= s.start - 0.05 && t <= s.end + 1.2) sec = s;
        if (sec !== curSection) {
            sections.forEach((s) => {
                s.nav.classList.toggle('active', s === sec);
                s.nav.classList.toggle('done', t > s.end + 1.2);
                if (s !== sec) s.bar.style.transform = '';
            });
            curSection = sec;
        }
        if (sec) sec.bar.style.transform = `scaleX(${clamp((t - sec.start) / Math.max(1, sec.end - sec.start), 0, 1)})`;

        if (sync) setLabel(`SYNC ${Math.min(sync.idx + 1, lines.length)}/${lines.length}`);
        else if (sec) setLabel(sec.label);
        else if (ref < 0) setLabel(t < 0.5 ? 'EN VIVO' : 'INTRO ♪');
        else setLabel(ref === lines.length - 1 ? 'OUTRO ♪' : 'INSTRUMENTAL ♪');
    }

    stage.addEventListener('click', (e) => {
        const el = e.target.closest('.lyric-line');
        if (!el || sync) return;
        seekToLine(Number(el.dataset.index));
        if (audio.paused) play();
    });
    stage.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.classList.contains('lyric-line') && !sync) { e.preventDefault(); e.target.click(); }
    });

    /* ==========================================================
       MODO SYNC (marcar a mano el inicio de cada línea)
       ========================================================== */
    let sync = null;
    function markNext() {
        lines.forEach((l, i) => l.el.classList.toggle('next-sync', !!sync && i === sync.idx));
    }
    function startSync() {
        sync = { times: [], idx: 0 };
        syncBanner.classList.remove('hidden');
        markNext();
        lastRef = -9;
        seek(0);
        play();
        if (!autoOn) toggleAuto(true);
        scrollToLine(lines[0].el);
        toast('Modo sync: marca cada línea cuando empiece 🎤', 3000);
    }
    function stopSync() {
        sync = null;
        syncBanner.classList.add('hidden');
        markNext();
        lastRef = -9;
    }
    function syncMark() {
        if (!sync) return;
        sync.times[sync.idx] = Math.max(0, audio.currentTime - 0.15 - offset);
        sync.idx++;
        markNext();
        if (lines[sync.idx]) scrollToLine(lines[sync.idx].el);
        if (sync.idx >= lines.length) {
            const times = sync.times.map((x) => Math.round(x * 100) / 100);
            stopSync();
            store.set(KEYS.sync, times);
            applyTiming();
            navigator.clipboard?.writeText(JSON.stringify(times)).catch(() => {});
            toast('¡Listo! Tiempos guardados ✔', 3000);
        }
    }
    function syncUndo() {
        if (!sync || !sync.idx) return;
        sync.idx--;
        sync.times.length = sync.idx;
        seek((sync.times[sync.idx - 1] ?? 0) + offset - 0.8);
        markNext();
    }
    syncBtn.addEventListener('click', () => (sync ? stopSync() : startSync()));
    syncTap.addEventListener('click', syncMark);
    syncResetBtn.addEventListener('click', () => {
        store.del(KEYS.sync);
        applyTiming();
        toast('Tiempos originales restablecidos');
    });

    /* ==========================================================
       VISUALES: anillo, brasas, pulso
       ========================================================== */
    const rctx = ringCanvas.getContext('2d');
    const ectx = embersCanvas.getContext('2d');
    let rW = 0, eW = 0, eH = 0;

    function sizeCanvases() {
        const d = 1; // a 1x: se ve igual (son efectos difusos) y cuesta mucho menos subirlos a la GPU
        rW = ringCanvas.clientWidth;
        ringCanvas.width = rW * d;
        ringCanvas.height = rW * d;
        rctx.setTransform(d, 0, 0, d, 0, 0);
        // las brasas van a media resolución: son puntitos difusos y así pesan 4 veces menos
        eW = embersCanvas.clientWidth;
        eH = embersCanvas.clientHeight;
        embersCanvas.width = Math.ceil(eW / 2);
        embersCanvas.height = Math.ceil(eH / 2);
        ectx.setTransform(0.5, 0, 0, 0.5, 0, 0);
        embers.length = 0;
    }

    const BANDS = 48;
    const levels = new Float32Array(BANDS);
    let beat = 0;

    function sampleAudio(now) {
        const playing = !audio.paused;
        let bass = 0;
        if (analyser && playing) {
            analyser.getByteFrequencyData(freq);
            const usable = Math.floor(freq.length * 0.72);
            for (let i = 0; i < BANDS; i++) {
                const a = Math.floor(Math.pow(i / BANDS, 1.7) * usable);
                const b = Math.max(a + 1, Math.floor(Math.pow((i + 1) / BANDS, 1.7) * usable));
                let sum = 0;
                for (let k = a; k < b; k++) sum += freq[k];
                const v = sum / (b - a) / 255;
                levels[i] += (v - levels[i]) * 0.5;
            }
            for (let k = 1; k < 6; k++) bass += freq[k];
            bass /= 5 * 255;
        } else {
            for (let i = 0; i < BANDS; i++) {
                const target = playing ? 0.25 + 0.2 * Math.sin(now / 240 + i * 0.5) : 0.03;
                levels[i] += (target - levels[i]) * 0.1;
            }
            bass = playing ? 0.55 + 0.25 * Math.sin(now / 230) : 0;
        }
        const target = clamp((bass - 0.45) / 0.45, 0, 1);
        beat += (target - beat) * (target > beat ? 0.55 : 0.09);
    }

    function drawRing() {
        const w = rW;
        if (!w) return;
        rctx.clearRect(0, 0, w, w);
        const c = w / 2;
        const r0 = (w / 1.44) / 2 * 1.05;
        const maxLen = (c - r0) * 0.8;
        const N = BANDS * 2;
        rctx.beginPath();
        for (let i = 0; i < N; i++) {
            const k = i < BANDS ? i : N - 1 - i; // espejo: queda simétrico
            const a = (i / N) * Math.PI * 2 - Math.PI / 2;
            const len = 3 + levels[k] * maxLen;
            const cos = Math.cos(a), sin = Math.sin(a);
            rctx.moveTo(c + cos * r0, c + sin * r0);
            rctx.lineTo(c + cos * (r0 + len), c + sin * (r0 + len));
        }
        rctx.lineCap = 'round';
        rctx.lineWidth = Math.max(2, ((Math.PI * 2 * r0) / N) * 0.42);
        rctx.strokeStyle = 'rgba(231,181,75,0.75)';
        rctx.stroke();
    }

    const embers = [];
    function newEmber(anyY) {
        return {
            x: Math.random() * eW,
            y: anyY ? Math.random() * eH : eH + 8,
            r: Math.random() * 1.8 + 0.5,
            vy: Math.random() * 0.45 + 0.2,
            vx: (Math.random() - 0.5) * 0.25,
            ph: Math.random() * 6.28,
            hot: Math.random() < 0.22,
        };
    }
    function drawEmbers() {
        if (!eW) return;
        if (!embers.length) for (let i = 0; i < 40; i++) embers.push(newEmber(true));
        ectx.clearRect(0, 0, eW, eH);
        const boost = 1 + beat * 2;
        for (const p of embers) {
            p.y -= p.vy * boost;
            p.x += p.vx + Math.sin(p.ph) * 0.15;
            p.ph += 0.03;
            if (p.y < -8) Object.assign(p, newEmber(false));
            const a = (0.35 + Math.sin(p.ph) * 0.25) * clamp(p.y / eH + 0.15, 0, 1);
            ectx.fillStyle = p.hot ? `rgba(255,110,40,${a})` : `rgba(240,190,90,${a})`;
            ectx.fillRect(p.x, p.y, p.r * 2.2, p.r * 2.2);
        }
    }

    let heroVisible = true;
    new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; }, { rootMargin: '100px' }).observe(hero);

    /* ==========================================================
       LOOP PRINCIPAL (un solo requestAnimationFrame)
       ========================================================== */
    let lastBeat = -1;
    let lastTimeTxt = '';

    // Calidad adaptativa: si el equipo no sostiene ~50 fps en el hero, se apagan
    // las brasas y el anillo se dibuja a medio ritmo. Se vuelve a medir en cada visita.
    let lite = false;
    const perf = { n: 0, t0: 0, low: 0 };
    function applyLite() {
        document.body.classList.toggle('lite', lite);
        if (lite) ectx.clearRect(0, 0, eW, eH);
    }
    function measurePerf(now) {
        if (lite || audio.paused || !heroVisible || document.hidden) { perf.t0 = 0; return; }
        if (!perf.t0) { perf.t0 = now; perf.n = 0; return; }
        perf.n++;
        if (now - perf.t0 >= 2000) {
            const fps = (perf.n * 1000) / (now - perf.t0);
            perf.low = fps < 50 ? perf.low + 1 : 0;
            perf.t0 = 0;
            if (perf.low >= 2) { lite = true; applyLite(); }
        }
    }
    let frameNo = 0;

    function frame(now) {
        frameNo++;
        sampleAudio(now);
        measurePerf(now);

        if (heroVisible && !reduce) {
            if (!lite || frameNo % 2 === 0) drawRing();
            if (!lite) drawEmbers();
        }

        if (Math.abs(beat - lastBeat) > (lite ? 0.03 : 0.008)) {
            lastBeat = beat;
            heroGlow.style.transform = `scale(${1 + beat * 0.16})`;
            heroGlow.style.opacity = (0.3 + beat * 0.6).toFixed(3);
            playGlow.style.transform = `scale(${1 + beat * 0.35})`;
            playGlow.style.opacity = (beat * 0.9).toFixed(3);
        }

        const d = audio.duration;
        if (d && isFinite(d)) {
            if (!dragging) paintProgress(audio.currentTime / d);
            const txt = fmt(audio.currentTime) + ' / ' + fmt(d);
            if (txt !== lastTimeTxt) { dockTime.textContent = txt; lastTimeTxt = txt; }
        }

        updateKaraoke(lyricT());
        requestAnimationFrame(frame);
    }

    /* ==========================================================
       ANIMACIONES (GSAP)
       ========================================================== */
    let introSplit = null;
    function animateIntro() {
        if (!G || reduce) return;
        if (Split) {
            introSplit = Split.create('.intro-title', { type: 'chars', mask: 'chars', charsClass: 'char' });
            const last = introSplit.chars[introSplit.chars.length - 1];
            if (last) last.classList.add('char-v');
        }
        const tl = G.timeline({ defaults: { ease: 'expo.out' } });
        tl.from('.intro-glow', { opacity: 0, scale: 0.6, duration: 2 }, 0);
        if (introSplit) tl.from(introSplit.chars, { yPercent: 110, rotate: 8, duration: 1.3, stagger: 0.055 }, 0.15);
        tl.from(['.intro-kicker', '.intro-loader', '#enter-btn', '.intro-hint'], { y: 24, opacity: 0, duration: 1, stagger: 0.1 }, 0.6);
    }

    function animateEnter(done) {
        if (!G || reduce) { done(); return; }
        G.killTweensOf(['.intro-kicker', '.intro-loader', '#enter-btn', '.intro-hint']);
        const tl = G.timeline({ onComplete: done });
        if (introSplit) tl.to(introSplit.chars, { yPercent: -110, duration: 0.6, stagger: 0.03, ease: 'power3.in', overwrite: true }, 0);
        tl.to(['.intro-kicker', '.intro-loader', '#enter-btn', '.intro-hint'], { opacity: 0, y: -16, duration: 0.4, stagger: 0.04, ease: 'power2.in' }, 0);
        tl.to(intro, { yPercent: -100, duration: 1, ease: 'expo.inOut' }, 0.45);
    }

    function animateHero() {
        if (!G || reduce) return;
        const tl = G.timeline({ defaults: { ease: 'expo.out' }, delay: 0.55 });
        if (Split) {
            const rows = Split.create('.ht-row:not(.ht-v)', { type: 'chars', mask: 'chars' });
            tl.from(rows.chars, { yPercent: 110, duration: 1.2, stagger: 0.045 }, 0.1);
        }
        tl.from('.ht-v', { yPercent: 40, opacity: 0, scale: 0.85, duration: 1.4 }, 0.3)
          .from('.hero-kicker', { x: -30, opacity: 0, duration: 1 }, 0.2)
          .from(['.hero-sub', '.hero-cta .btn'], { y: 26, opacity: 0, duration: 1, stagger: 0.08 }, 0.6)
          .from('.vinyl-stage', { scale: 0.6, rotate: -120, opacity: 0, duration: 1.6 }, 0.1)
          .from('.marquee', { yPercent: 120, opacity: 0, duration: 1.2 }, 0.5)
          .from('.topbar', { y: -60, opacity: 0, duration: 1, clearProps: 'transform,opacity' }, 0.5)
          .from('.dock', { y: 120, opacity: 0, duration: 1.1, clearProps: 'transform,opacity' }, 0.6);
    }

    function setupScrollAnimations() {
        if (!ST || reduce) return;

        // parallax suave del hero al salir
        G.to('.hero-copy', { yPercent: 18, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
        G.to('.hero-visual', { yPercent: -12, rotate: 25, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });

        // título de la sección de letra
        if (Split) {
            const t = Split.create('.section-title', { type: 'lines', mask: 'lines' });
            G.from(t.lines, { yPercent: 105, duration: 1.1, stagger: 0.1, ease: 'expo.out', scrollTrigger: { trigger: '.lyrics-head', start: 'top 80%' } });
        }
        G.from(['.lyrics-head .eyebrow', '.lyrics-hint'], { y: 20, opacity: 0, duration: 0.9, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: '.lyrics-head', start: 'top 80%' } });

        // bloques de letra
        blocks.forEach((b) => {
            G.from($$('.lyric-line', b), {
                y: 26, opacity: 0, duration: 0.8, stagger: 0.05, ease: 'power3.out',
                scrollTrigger: { trigger: b, start: 'top 88%' },
            });
        });
        G.from('.nav-item', { x: -20, opacity: 0, duration: 0.7, stagger: 0.05, ease: 'power3.out', scrollTrigger: { trigger: '.lyrics-layout', start: 'top 75%' } });

        // tarjetas del outro
        G.from('.card', { y: 40, opacity: 0, duration: 0.9, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: '.outro-cards', start: 'top 85%' } });

        // barra de progreso de scroll
        ST.create({ start: 0, end: 'max', onUpdate: (s) => { scrollProg.style.transform = `scaleX(${s.progress})`; } });
    }

    function setupScrollProgressFallback() {
        if (ST && !reduce) return;
        window.addEventListener('scroll', () => {
            const max = document.documentElement.scrollHeight - window.innerHeight;
            scrollProg.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
        }, { passive: true });
    }

    /* ==========================================================
       TECLADO
       ========================================================== */
    let entered = false;
    document.addEventListener('keydown', (e) => {
        if (!entered) {
            if (e.key === 'Enter' || e.code === 'Space') { e.preventDefault(); enterBtn.click(); }
            return;
        }
        if (e.target.matches('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;

        if (sync) {
            if (e.key === 'Enter') { e.preventDefault(); syncMark(); return; }
            if (e.key === 'Backspace') { e.preventDefault(); syncUndo(); return; }
            if (e.key === 'Escape') { stopSync(); toast('Modo sync cancelado'); return; }
        }

        switch (e.key) {
            case ' ':
                if (e.target.matches('button')) return;
                e.preventDefault(); togglePlay(); break;
            case 'ArrowRight': e.preventDefault(); seek(audio.currentTime + 5); break;
            case 'ArrowLeft':  e.preventDefault(); seek(audio.currentTime - 5); break;
            case 'ArrowUp':    e.preventDefault(); prevBtn.click(); break;
            case 'ArrowDown':  e.preventDefault(); nextBtn.click(); break;
            case '[': nudge(-0.1); break;
            case ']': nudge(0.1); break;
            case 'a': case 'A': toggleAuto(); break;
            case 'l': case 'L': loopBtn.click(); break;
            case 'm': case 'M': toggleMute(); break;
            case 's': case 'S': if (sync) stopSync(); else startSync(); break;
            case 'PageUp': case 'PageDown': case 'Home': case 'End': userScrolled(); break;
        }
    });

    /* ==========================================================
       NAVEGACIÓN
       ========================================================== */
    heroLyrics.addEventListener('click', () => {
        if (activeIdx >= 0) { holdUntil = 0; scrollToLine(lines[activeIdx].el); return; }
        const r = $('#lyrics').getBoundingClientRect();
        scrollToY(window.scrollY + r.top - 40, 1.1);
    });
    $('#brand').addEventListener('click', (e) => {
        e.preventDefault();
        userScrolled();
        scrollToY(0, 1.1);
    });

    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            drawWave();
            sizeCanvases();
            if (activeIdx >= 0) moveCursor(lines[activeIdx].el);
        }, 120);
    });

    /* ==========================================================
       ARRANQUE
       ========================================================== */
    applyTiming();
    paintOffset();
    animateIntro();

    enterBtn.addEventListener('click', () => {
        if (entered) return;
        entered = true;

        // todo lo de audio dentro del gesto del usuario
        setupAudioGraph();
        play();

        app.classList.remove('hidden');
        document.body.classList.remove('is-intro');
        window.scrollTo(0, 0);
        drawWave();
        sizeCanvases();
        animateHero();
        setupScrollAnimations();
        setupScrollProgressFallback();
        applyLite();
        requestAnimationFrame(frame);

        animateEnter(() => intro.classList.add('hidden'));

        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => {
                drawWave();
                if (ST) ST.refresh();
                if (activeIdx >= 0) moveCursor(lines[activeIdx].el);
            });
        }
    });
})();
