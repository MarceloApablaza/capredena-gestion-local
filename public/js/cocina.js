/**
 * @file public/js/cocina.js
 * @description Controlador minimalista para Pantalla TV de Produccion (solo visualizacion,
 * sin mouse ni teclado):
 *  - Barra minima (Produccion + Hora Oficial Chile)
 *  - Carrusel horizontal continuo de Novedades (lavado de manos, cambios IDDSI, altas, ingresos)
 *  - 3 carruseles verticales (Modulo 1, Modulo 3 y Modulo 4) en pantalla unica sin scroll
 *  - Escucha en vivo Socket.IO -> letrero central rojo con sonido y cierre automatico
 */

(function initPantallaProduccionTV() {
  'use strict';

  const token =
    sessionStorage.getItem('capredena_jwt') || localStorage.getItem('capredena_jwt');
  const rawUser =
    sessionStorage.getItem('capredena_user') || localStorage.getItem('capredena_user');

  if (!token || !rawUser) {
    window.location.replace('/login.html');
    return;
  }

  function decodeHtmlEntities(str) {
    if (!str) return '';
    return String(str)
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }

  function formatHoraChileCorta(utcSqlStr) {
    if (!utcSqlStr) return '--:--';
    const raw = String(utcSqlStr).trim();
    const iso = raw.includes('T')
      ? raw.endsWith('Z')
        ? raw
        : `${raw}Z`
      : `${raw.replace(' ', 'T')}Z`;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '--:--';
    return new Intl.DateTimeFormat('es-CL', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(date);
  }

  // Modo TV en motor de alertas: sin boton de cierre manual, auto-cierre limpio + sonido
  window.CapredenaAlerts.setTvMode(true);

  // Reloj oficial de Chile (America/Santiago)
  const clockEl = document.getElementById('live-clock');
  function actualizarRelojChile() {
    clockEl.textContent = new Date().toLocaleTimeString('es-CL', {
      timeZone: 'America/Santiago',
      hour12: false
    });
  }
  actualizarRelojChile();
  setInterval(actualizarRelojChile, 1000);

  // Carrusel horizontal continuo de Novedades
  const tickerTrack = document.getElementById('tv-ticker-track');

  function buildTickerItemNode(alerta) {
    const span = document.createElement('span');
    const hora = formatHoraChileCorta(alerta.fecha_hora_registro);

    let icono = '🔄';
    let texto = '';

    if (alerta.origen === 'MANUAL' || alerta.tipo_movimiento === 'MANUAL') {
      icono = '📢';
      texto = `ANUNCIO: ${decodeHtmlEntities(alerta.titulo || alerta.detalle_clinico)}`;
    } else if (alerta.origen === 'ALARMA_HORARIA' || alerta.tipo_movimiento === 'ALARMA_HORARIA') {
      icono = '⏰';
      texto = `ALARMA: ${decodeHtmlEntities(alerta.titulo || alerta.detalle_clinico)}`;
    } else if (alerta.tipo_movimiento === 'ALTA') {
      icono = '🚨';
      const nom = decodeHtmlEntities(alerta.nombre_paciente || alerta.codigo_ficha);
      const sRaw = decodeHtmlEntities(alerta.sala || '').trim();
      const salaTxt = sRaw ? (/^sala\b/i.test(sRaw) ? ` · ${sRaw}` : ` · Sala ${sRaw}`) : '';
      texto = `ALTA (Suspender bandeja): ${nom} — Módulo ${alerta.numero_modulo}${salaTxt}`;
    } else if (alerta.tipo_movimiento === 'INGRESO') {
      icono = '➕';
      const nom = decodeHtmlEntities(alerta.nombre_paciente || alerta.codigo_ficha);
      const sRaw = decodeHtmlEntities(alerta.sala || '').trim();
      const salaTxt = sRaw ? (/^sala\b/i.test(sRaw) ? ` · ${sRaw}` : ` · Sala ${sRaw}`) : '';
      texto = `NUEVO USUARIO: ${nom} (M${alerta.numero_modulo}${salaTxt}) — Sólidos IDDSI ${alerta.nivel_iddsi_solido} · Líquidos IDDSI ${alerta.nivel_iddsi_liquido}`;
    } else {
      icono = '🔄';
      const nom = decodeHtmlEntities(alerta.nombre_paciente || alerta.codigo_ficha);
      const sRaw = decodeHtmlEntities(alerta.sala || '').trim();
      const salaTxt = sRaw ? (/^sala\b/i.test(sRaw) ? ` · ${sRaw}` : ` · Sala ${sRaw}`) : '';
      const obs = decodeHtmlEntities(alerta.observacion_alergias || '').trim();
      texto =
        `CAMBIO: ${nom} (M${alerta.numero_modulo}${salaTxt}) — ` +
        `Sólidos IDDSI ${alerta.nivel_iddsi_solido} · Líquidos IDDSI ${alerta.nivel_iddsi_liquido}` +
        (obs ? ` · Obs: ${obs}` : '');
    }

    span.className = 'tv-ticker-item';

    const timeEl = document.createElement('span');
    timeEl.className = 'tv-ticker-item__time';
    timeEl.textContent = `${icono} ${hora}`;

    const textEl = document.createElement('span');
    textEl.textContent = texto;

    span.appendChild(timeEl);
    span.appendChild(textEl);
    return span;
  }

  function renderNovedadesHorizontal(alertas) {
    if (!tickerTrack) return;
    tickerTrack.innerHTML = '';

    const lista = Array.isArray(alertas) ? alertas.slice(0, 25) : [];

    if (lista.length === 0) {
      tickerTrack.classList.add('tv-ticker__track--static');
      const g = document.createElement('div');
      g.className = 'tv-ticker__group';
      const empty = document.createElement('span');
      empty.className = 'tv-ticker-item';
      empty.textContent = 'Sin novedades registradas en las últimas 24 horas.';
      g.appendChild(empty);
      tickerTrack.appendChild(g);
      return;
    }

    // Construimos dos grupos identicos para bucle horizontal infinito sin saltos
    const groupA = document.createElement('div');
    groupA.className = 'tv-ticker__group';
    lista.forEach((al) => groupA.appendChild(buildTickerItemNode(al)));

    const groupB = groupA.cloneNode(true);
    groupB.setAttribute('aria-hidden', 'true');

    tickerTrack.appendChild(groupA);
    tickerTrack.appendChild(groupB);

    // Calculo dinamico de duracion para mantener velocidad calmada constante (~62 px/seg)
    requestAnimationFrame(() => {
      const halfWidth = groupA.getBoundingClientRect().width || 1200;
      const speedPxPerSec = 62;
      const durationSec = Math.max(16, Math.round(halfWidth / speedPxPerSec));
      tickerTrack.style.setProperty('--ticker-duration', `${durationSec}s`);
      tickerTrack.classList.remove('tv-ticker__track--static');
    });
  }

  // Carrusel vertical de 3 columnas (Modulo 1 | Modulo 3 | Modulo 4)
  const carousel = window.CapredenaCarousel.createModulesCarousel({
    container: document.getElementById('modules-board-produccion'),
    intervalMs: 9500
  });

  const mealBadgeEl = document.getElementById('tv-meal-badge');

  function aplicarDashboardTV(data, focusPatientId = null) {
    if (!data) return;
    const tiempoTv = data.tiempo_activo_tv || null;
    if (mealBadgeEl && tiempoTv) {
      const icono = tiempoTv.modo_par ? '💧🍎' : '🍽️';
      mealBadgeEl.textContent = `${icono} ${tiempoTv.etiqueta} (${tiempoTv.rango_horario})`;
    }
    if (data.modulos) {
      carousel.setModulos(data.modulos, focusPatientId, tiempoTv);
    }
    renderNovedadesHorizontal(data.alertas_24h || []);
  }

  async function cargarDashboardInicial() {
    try {
      const response = await fetch('/api/cocina/dashboard', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.status === 401) {
        window.location.replace('/login.html');
        return;
      }
      const data = await response.json();
      if (response.ok && data.ok) {
        aplicarDashboardTV(data, null);
      }
    } catch (_err) {
      setTimeout(cargarDashboardInicial, 10000);
    }
  }

  // Conexion Socket.IO en tiempo real
  const wsPill = document.getElementById('ws-status-pill');
  const wsText = document.getElementById('ws-status-text');

  if (typeof window.io === 'function') {
    const socket = window.io({ auth: { token } });

    socket.on('connect', () => {
      wsPill.classList.remove('topbar__live--offline');
      wsText.textContent = 'EN VIVO';
      cargarDashboardInicial();
    });

    socket.on('disconnect', () => {
      wsPill.classList.add('topbar__live--offline');
      wsText.textContent = 'RECONECTANDO';
    });

    socket.on('actualizacion_minuta', (payload) => {
      const ev = payload && payload.evento ? payload.evento : null;
      const focusId = ev && ev.id_paciente ? ev.id_paciente : null;
      if (payload && payload.dashboard) {
        aplicarDashboardTV(payload.dashboard, focusId);
      } else {
        cargarDashboardInicial();
      }
    });

    socket.on('alerta_global', (alertaPayload) => {
      window.CapredenaAlerts.showCentralAlert(alertaPayload);
    });
  }

  cargarDashboardInicial();
})();
