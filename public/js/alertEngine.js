/**
 * @file public/js/alertEngine.js
 * @description Motor compartido de alertas centrales rojas con sonido (Web Audio API):
 *  - Soporta tvMode=true (sin botones interactivos, cierre automatico limpio para TV sin mouse).
 *  - Soporta modo escritorio/clinico (con boton Entendido / Cerrar Alerta).
 */

(function exposeAlertEngine(global) {
  'use strict';

  let audioCtx = null;
  let soundEnabled = true;
  let tvMode = false;
  let overlayEl = null;
  let activeTimer = null;
  let alertQueue = [];
  let showingAlert = false;

  function decodeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        audioCtx = new Ctx();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playAlertSound(tipo = 'MODIFICACION') {
    if (!soundEnabled) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.03;

    const notes =
      tipo === 'ALARMA_HORARIA' || tipo === 'MANUAL'
        ? [
            { freq: 880, start: 0.0, dur: 0.22 },
            { freq: 1174.66, start: 0.26, dur: 0.22 },
            { freq: 1318.51, start: 0.52, dur: 0.3 },
            { freq: 880, start: 0.95, dur: 0.22 },
            { freq: 1174.66, start: 1.21, dur: 0.22 },
            { freq: 1318.51, start: 1.47, dur: 0.35 }
          ]
        : tipo === 'ALTA'
        ? [
            { freq: 987.77, start: 0.0, dur: 0.24 },
            { freq: 783.99, start: 0.28, dur: 0.24 },
            { freq: 987.77, start: 0.58, dur: 0.24 },
            { freq: 783.99, start: 0.86, dur: 0.36 },
            { freq: 987.77, start: 1.32, dur: 0.24 },
            { freq: 783.99, start: 1.6, dur: 0.38 }
          ]
        : [
            { freq: 783.99, start: 0.0, dur: 0.18 },
            { freq: 1046.5, start: 0.21, dur: 0.26 },
            { freq: 783.99, start: 0.6, dur: 0.18 },
            { freq: 1046.5, start: 0.81, dur: 0.32 }
          ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(n.freq * 2, now + n.start);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.34, now + n.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      gain2.gain.setValueAtTime(0.0001, now + n.start);
      gain2.gain.exponentialRampToValueAtTime(0.11, now + n.start + 0.025);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);

      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.03);
      osc2.start(now + n.start);
      osc2.stop(now + n.start + n.dur + 0.03);
    });
  }

  function ensureOverlayDom() {
    if (overlayEl) return overlayEl;
    overlayEl = document.createElement('div');
    overlayEl.id = 'central-alert-overlay';
    overlayEl.className = 'central-alert u-hidden';
    overlayEl.setAttribute('role', 'alertdialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-live', 'assertive');

    const box = document.createElement('div');
    box.className = 'central-alert__box';

    const cat = document.createElement('div');
    cat.id = 'ca-category';
    cat.className = 'central-alert__category';

    const title = document.createElement('h2');
    title.id = 'ca-title';
    title.className = 'central-alert__title';

    const subtitle = document.createElement('p');
    subtitle.id = 'ca-subtitle';
    subtitle.className = 'central-alert__subtitle';

    const details = document.createElement('div');
    details.id = 'ca-details';
    details.className = 'central-alert__details';

    const meta = document.createElement('div');
    meta.id = 'ca-meta';
    meta.className = 'central-alert__meta';

    const btnClose = document.createElement('button');
    btnClose.type = 'button';
    btnClose.id = 'ca-close-btn';
    btnClose.className = 'central-alert__btn';
    btnClose.textContent = '✓ Entendido / Cerrar Alerta';
    btnClose.addEventListener('click', dismissCurrentAlert);

    const timerWrap = document.createElement('div');
    timerWrap.className = 'central-alert__timer';
    const timerFill = document.createElement('div');
    timerFill.id = 'ca-timer-fill';
    timerFill.className = 'central-alert__timer-fill';
    timerWrap.appendChild(timerFill);

    box.appendChild(cat);
    box.appendChild(title);
    box.appendChild(subtitle);
    box.appendChild(details);
    box.appendChild(meta);
    box.appendChild(btnClose);
    box.appendChild(timerWrap);
    overlayEl.appendChild(box);
    document.body.appendChild(overlayEl);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && showingAlert) {
        dismissCurrentAlert();
      }
    });

    return overlayEl;
  }

  function dismissCurrentAlert() {
    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
    showingAlert = false;
    if (overlayEl) {
      overlayEl.classList.add('u-hidden');
    }
    if (alertQueue.length > 0) {
      const next = alertQueue.shift();
      setTimeout(() => renderAlertNow(next), 220);
    }
  }

  function renderAlertNow(payload) {
    const el = ensureOverlayDom();
    showingAlert = true;

    const catEl = el.querySelector('#ca-category');
    const titleEl = el.querySelector('#ca-title');
    const subEl = el.querySelector('#ca-subtitle');
    const detailsEl = el.querySelector('#ca-details');
    const metaEl = el.querySelector('#ca-meta');
    const btnClose = el.querySelector('#ca-close-btn');
    const timerFill = el.querySelector('#ca-timer-fill');

    const icon =
      payload.tipo === 'ALARMA_HORARIA'
        ? '⏰'
        : payload.tipo === 'MANUAL'
        ? '📢'
        : '🚨';

    catEl.textContent = `${icon} ${decodeHtml(payload.categoria || 'ALERTA CLÍNICA')}`;
    titleEl.textContent = decodeHtml(payload.titulo || 'ATENCIÓN PRODUCCIÓN');
    subEl.textContent = decodeHtml(payload.subtitulo || '');
    subEl.classList.toggle('u-hidden', !payload.subtitulo);

    detailsEl.innerHTML = '';

    if (payload.solido || payload.liquido || payload.regimen) {
      const tagsWrap = document.createElement('div');
      tagsWrap.className = 'central-alert__tags';

      if (payload.regimen) {
        const t = document.createElement('span');
        t.className = 'central-alert__tag';
        t.textContent = `Régimen: ${decodeHtml(payload.regimen)}`;
        tagsWrap.appendChild(t);
      }
      if (payload.solido) {
        const t = document.createElement('span');
        t.className = 'central-alert__tag';
        t.textContent = `Sólidos: ${decodeHtml(payload.solido)}`;
        tagsWrap.appendChild(t);
      }
      if (payload.liquido) {
        const t = document.createElement('span');
        t.className = 'central-alert__tag';
        t.textContent = `Líquidos: ${decodeHtml(payload.liquido)}`;
        tagsWrap.appendChild(t);
      }
      detailsEl.appendChild(tagsWrap);

      if (payload.observacion) {
        const obsP = document.createElement('div');
        obsP.textContent = `Observación: ${decodeHtml(payload.observacion)}`;
        detailsEl.appendChild(obsP);
      }
    } else if (payload.mensaje) {
      const msgP = document.createElement('div');
      msgP.textContent = decodeHtml(payload.mensaje);
      detailsEl.appendChild(msgP);
    }

    detailsEl.classList.toggle('u-hidden', detailsEl.childNodes.length === 0);

    const horaText =
      payload.hora_chile ||
      new Date().toLocaleTimeString('es-CL', { timeZone: 'America/Santiago', hour12: false });
    const autorText = payload.autor ? ` • ${decodeHtml(payload.autor)}` : '';
    metaEl.textContent = `Hora Chile: ${horaText}${autorText}`;

    // En modo TV (sin mouse/teclado), ocultamos el boton de cierre; se cierra solo automaticamente
    btnClose.classList.toggle('u-hidden', tvMode);

    el.classList.remove('u-hidden');
    playAlertSound(payload.tipo || 'MODIFICACION');

    const durationMs = payload.durationMs || 14000;
    timerFill.style.transition = 'none';
    timerFill.style.width = '100%';
    void timerFill.offsetWidth;
    timerFill.style.transition = `width ${durationMs}ms linear`;
    timerFill.style.width = '0%';

    if (activeTimer) clearTimeout(activeTimer);
    activeTimer = setTimeout(() => {
      dismissCurrentAlert();
    }, durationMs);
  }

  function showCentralAlert(payload) {
    if (!payload) return;
    if (showingAlert) {
      alertQueue.push(payload);
      return;
    }
    renderAlertNow(payload);
  }

  function setTvMode(enabled) {
    tvMode = Boolean(enabled);
    // Intenta inicializar AudioContext silenciosamente y desbloquearlo ante cualquier interaccion previa/futura
    ensureAudioContext();
    const unlockOnce = () => {
      ensureAudioContext();
      window.removeEventListener('click', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('click', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
  }

  global.CapredenaAlerts = {
    showCentralAlert,
    dismissCurrentAlert,
    playAlertSound,
    setTvMode,
    unlockAudio: ensureAudioContext
  };
})(window);
