/**
 * @file public/js/clinico.js
 * @description Controlador del Panel Nutricionista Clinico (menu estatico con scroll
 * normal con mouse para editar facilmente pacientes y modulos):
 *  - Tarjetas fijas de Modulo 1, Modulo 3 y Modulo 4 con "+ Crear Nuevo Usuario" y "Editar Capacidad"
 *  - Tabla estatica buscable/filtrable de todos los pacientes activos
 *  - Modales para crear/editar/dar alta pacientes y editar capacidad de modulos
 *  - Emision de alerta manual inmediata hacia la pantalla TV + Alarmas por Hora en Hora Chile
 *  - Gestion de Personal, Regimenes e Historial Clinico
 */

(function initPanelClinico() {
  'use strict';

  const token =
    sessionStorage.getItem('capredena_jwt') || localStorage.getItem('capredena_jwt');
  const rawUser =
    sessionStorage.getItem('capredena_user') || localStorage.getItem('capredena_user');

  if (!token || !rawUser) {
    window.location.replace('/login.html');
    return;
  }

  let currentUser;
  try {
    currentUser = JSON.parse(rawUser);
  } catch (_e) {
    window.location.replace('/login.html');
    return;
  }

  if (currentUser.rol !== 'CLINICO') {
    window.location.replace('/cocina.html');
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

  function formatFechaHoraChile(utcSqlStr) {
    if (!utcSqlStr) return '--';
    const raw = String(utcSqlStr).trim();
    const iso = raw.includes('T') ? (raw.endsWith('Z') ? raw : `${raw}Z`) : `${raw.replace(' ', 'T')}Z`;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return raw;
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(date);
  }

  const state = {
    modulos: [],
    pacientes: [],
    tiemposComida: [],
    tiempoSeleccionado: 'DESAYUNO',
    activoTv: null,
    moduloSeleccionado: '1', // '1' | '3' | '4' | 'TODOS'
    editingPacienteId: null,
    alarmas: [],
    usuarios: [],
    roles: [],
    regimenes: [],
    regimenes3fn: [],
    iddsiSolidos: [],
    iddsiLiquidos: [],
    histPagina: 1,
    histTotalPaginas: 1
  };

  window.CapredenaAlerts.setTvMode(false);

  document.getElementById('clinico-user-name').textContent =
    `${decodeHtmlEntities(currentUser.nombre_completo)} • Nutricionista`;

  // Reloj oficial Chile
  const clockEl = document.getElementById('clinico-clock');
  const alarmasClockEl = document.getElementById('alarmas-chile-now');
  function actualizarRelojChile() {
    const hora = new Date().toLocaleTimeString('es-CL', {
      timeZone: 'America/Santiago',
      hour12: false
    });
    clockEl.textContent = hora;
    if (alarmasClockEl) alarmasClockEl.textContent = `Hora Chile: ${hora}`;
  }
  actualizarRelojChile();
  setInterval(actualizarRelojChile, 1000);

  // Toast
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(msg, variant = 'violet') {
    if (toastTimer) clearTimeout(toastTimer);
    toastEl.textContent = msg;
    toastEl.className =
      variant === 'error'
        ? 'toast toast--error'
        : variant === 'success'
        ? 'toast toast--success'
        : 'toast';
    toastTimer = setTimeout(() => {
      toastEl.className = 'toast u-hidden';
    }, 4500);
  }

  function setSectionFeedback(elementId, message, variant = 'violet') {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.textContent = message;
    el.className = `form__notice section-notice form__notice--${variant}`;
  }

  function cerrarSesionSegura(motivo = '') {
    sessionStorage.removeItem('capredena_jwt');
    sessionStorage.removeItem('capredena_user');
    localStorage.removeItem('capredena_jwt');
    localStorage.removeItem('capredena_user');
    const suffix = motivo ? `?motivo=${encodeURIComponent(motivo)}` : '';
    window.location.replace(`/login.html${suffix}`);
  }

  document.getElementById('btn-logout').addEventListener('click', () => cerrarSesionSegura());

  // Cierre por inactividad (30 minutos)
  const INACTIVITY_LIMIT_MS = 30 * 60 * 1000;
  const WARNING_BEFORE_MS = 90 * 1000;
  let lastActivityTimestamp = Date.now();
  const inactivityBanner = document.getElementById('inactivity-banner');
  const inactivityMsg = document.getElementById('inactivity-message');

  function registrarActividad() {
    lastActivityTimestamp = Date.now();
    inactivityBanner.classList.add('u-hidden');
  }
  ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach((ev) => {
    window.addEventListener(ev, registrarActividad, { passive: true });
  });
  document.getElementById('btn-keep-alive').addEventListener('click', () => {
    registrarActividad();
    showToast('Sesión clínica renovada.', 'success');
  });
  setInterval(() => {
    const rem = INACTIVITY_LIMIT_MS - (Date.now() - lastActivityTimestamp);
    if (rem <= 0) {
      cerrarSesionSegura('inactividad');
      return;
    }
    if (rem <= WARNING_BEFORE_MS) {
      inactivityMsg.textContent = `Aviso: Su sesión se cerrará por inactividad en ${Math.ceil(rem / 1000)} segundos.`;
      inactivityBanner.classList.remove('u-hidden');
    }
  }, 1000);

  // Cliente Fetch autenticado
  async function apiFetch(url, options = {}) {
    const headers = Object.assign(
      {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      options.headers || {}
    );
    const response = await fetch(url, { ...options, headers });
    if (response.status === 401) {
      cerrarSesionSegura();
      throw new Error('Sesión expirada.');
    }
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      const error = new Error(payload.error || 'Error en la operación.');
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  // Modales
  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('u-hidden');
  }
  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('u-hidden');
  }
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.add('u-hidden');
    });
  });

  // Navegacion por pestanas
  const tabsMap = {
    modulos: { btn: document.getElementById('view-tab-modulos'), sec: document.getElementById('section-modulos') },
    alarmas: { btn: document.getElementById('view-tab-alarmas'), sec: document.getElementById('section-alarmas') },
    usuarios: { btn: document.getElementById('view-tab-usuarios'), sec: document.getElementById('section-usuarios') },
    regimenes: { btn: document.getElementById('view-tab-regimenes'), sec: document.getElementById('section-regimenes') },
    historial: { btn: document.getElementById('view-tab-historial'), sec: document.getElementById('section-historial') }
  };

  function activarVista(vista) {
    Object.entries(tabsMap).forEach(([key, pair]) => {
      const active = key === vista;
      pair.sec.classList.toggle('u-hidden', !active);
      pair.btn.classList.toggle('tabs__btn--active', active);
    });
    if (vista === 'alarmas') cargarAlarmas();
    if (vista === 'usuarios') cargarUsuarios();
    if (vista === 'regimenes') cargarRegimenes3FN();
    if (vista === 'historial') cargarHistorial(1);
  }

  Object.keys(tabsMap).forEach((key) => {
    tabsMap[key].btn.addEventListener('click', () => activarVista(key));
  });

  // ===========================================================================
  // 1. TIEMPOS DE COMIDA (7 EN ORDEN) + RECUADRO PRINCIPAL UNICO + EDICION LINEA
  // ===========================================================================
  function getTiempoActualObj() {
    return (
      state.tiemposComida.find((t) => t.codigo_tiempo === state.tiempoSeleccionado) || {
        codigo_tiempo: state.tiempoSeleccionado,
        nombre_tiempo: state.tiempoSeleccionado,
        hora_inicio: '06:30',
        hora_fin: '09:30',
        en_pantalla_ahora: false,
        es_pareado_tv: false
      }
    );
  }

  function renderBarraTiemposComida() {
    const bar = document.getElementById('meal-tabs-bar');
    if (!bar) return;
    bar.innerHTML = '';

    const frag = document.createDocumentFragment();
    state.tiemposComida.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = t.codigo_tiempo === state.tiempoSeleccionado;
      btn.className = 'meal-tab' + (isSelected ? ' meal-tab--active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');

      const nameRow = document.createElement('span');
      nameRow.className = 'meal-tab__name';
      nameRow.textContent = t.nombre_tiempo;

      if (t.en_pantalla_ahora) {
        const liveBadge = document.createElement('span');
        liveBadge.className = 'meal-tab__live';
        liveBadge.textContent = 'EN TV';
        nameRow.appendChild(liveBadge);
      }

      const timeRow = document.createElement('span');
      timeRow.className = 'meal-tab__time';
      timeRow.textContent = `${t.hora_inicio} – ${t.hora_fin}`;

      btn.appendChild(nameRow);
      btn.appendChild(timeRow);

      btn.addEventListener('click', () => {
        if (state.tiempoSeleccionado === t.codigo_tiempo) return;
        state.tiempoSeleccionado = t.codigo_tiempo;
        state.editingPacienteId = null;
        const filtroEl = document.getElementById('filter-disfagia');
        if (filtroEl) {
          filtroEl.value = t.codigo_tiempo === 'COLACION_PM' ? 'RECIBE' : '';
        }
        cargarModulosYCenso();
      });

      frag.appendChild(btn);
    });
    bar.appendChild(frag);

    // Poblar barra de horario del tiempo de comida seleccionado
    const actual = getTiempoActualObj();
    document.getElementById('label-horario-tiempo').textContent =
      `🕐 Horario de ${actual.nombre_tiempo} en Producción (Hora Chile):`;
    document.getElementById('tiempo-hora-inicio').value = actual.hora_inicio || '08:00';
    document.getElementById('tiempo-hora-fin').value = actual.hora_fin || '10:00';

    const badgePar = document.getElementById('badge-par-hidratacion');
    if (badgePar) {
      badgePar.classList.toggle('u-hidden', !actual.es_pareado_tv);
    }

    const badgeEstadoTv = document.getElementById('badge-estado-tv-tiempo');
    if (badgeEstadoTv) {
      if (actual.en_pantalla_ahora) {
        badgeEstadoTv.className = 'tag tag--success';
        badgeEstadoTv.textContent = actual.es_pareado_tv
          ? '● Activo ahora en TV (Hidratación + Colación AM a la par)'
          : `● Activo ahora en TV (${actual.nombre_tiempo})`;
      } else {
        badgeEstadoTv.className = 'tag tag--violet';
        const tvAhora = state.activoTv ? state.activoTv.etiqueta : '--';
        badgeEstadoTv.textContent = `En TV ahora: ${tvAhora}`;
      }
    }
  }

  document.getElementById('form-horario-tiempo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const horaInicio = document.getElementById('tiempo-hora-inicio').value;
    const horaFin = document.getElementById('tiempo-hora-fin').value;
    try {
      const resp = await apiFetch(
        `/api/tiempos-comida/${encodeURIComponent(state.tiempoSeleccionado)}/horario`,
        {
          method: 'PUT',
          body: JSON.stringify({ hora_inicio: horaInicio, hora_fin: horaFin })
        }
      );
      showToast(resp.mensaje, 'success');
      setSectionFeedback('censo-feedback', resp.mensaje, 'success');
      await cargarModulosYCenso();
    } catch (err) {
      showToast(err.message, 'error');
      setSectionFeedback('censo-feedback', err.message, 'danger');
    }
  });

  function renderTarjetasModulos() {
    let totalOcup = 0;
    let totalCap = 0;

    state.modulos.forEach((m) => {
      totalOcup += m.camas_ocupadas || 0;
      totalCap += m.capacidad_maxima || 25;
      const elCount = document.getElementById(`count-mod-${m.numero_modulo}`);
      if (elCount) elCount.textContent = `${m.camas_ocupadas}/${m.capacidad_maxima}`;
    });

    const elAll = document.getElementById('count-mod-all');
    if (elAll) elAll.textContent = `${totalOcup}/${totalCap}`;

    document.querySelectorAll('[data-modulo-opt]').forEach((btn) => {
      btn.classList.toggle(
        'tabs__btn--active',
        btn.getAttribute('data-modulo-opt') === state.moduloSeleccionado
      );
    });

    const tituloEl = document.getElementById('titulo-panel-modulos');
    const subEl = document.getElementById('subtitulo-panel-modulos');
    const btnAdd = document.getElementById('btn-global-nuevo-usuario');
    const btnCap = document.getElementById('btn-editar-capacidad-activo');
    const tiempoObj = getTiempoActualObj();

    if (state.moduloSeleccionado === 'TODOS') {
      const totalReciben = state.pacientes.filter((p) => p.recibe === 1).length;
      tituloEl.textContent = `${tiempoObj.nombre_tiempo} • Todos los Módulos (${totalReciben} reciben de ${totalOcup})`;
      subEl.textContent =
        `Horario TV: ${tiempoObj.hora_inicio}–${tiempoObj.hora_fin} hrs • Pulse Editar (o doble clic) para modificar los datos de ${tiempoObj.nombre_tiempo}.`;
      btnAdd.textContent = '+ Crear Nuevo Usuario';
      btnCap.textContent = '⚙ Editar Capacidad';
    } else {
      const mod = state.modulos.find((m) => String(m.numero_modulo) === state.moduloSeleccionado);
      if (mod) {
        const recibenMod = state.pacientes.filter(
          (p) => p.numero_modulo === mod.numero_modulo && p.recibe === 1
        ).length;
        tituloEl.textContent = `${tiempoObj.nombre_tiempo} • ${mod.nombre_modulo} (${recibenMod} reciben / ${mod.camas_ocupadas} de ${mod.capacidad_maxima} cupos)`;
        subEl.textContent =
          `Horario TV: ${tiempoObj.hora_inicio}–${tiempoObj.hora_fin} hrs • Cupos libres: ${mod.camas_libres} • Pulse Editar (o doble clic) para modificar.`;
        btnAdd.textContent = `+ Crear Usuario en ${mod.nombre_modulo}`;
        btnCap.textContent = `⚙ Capacidad ${mod.nombre_modulo} (${mod.capacidad_maxima})`;
      }
    }
  }

  document.querySelectorAll('[data-modulo-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.moduloSeleccionado = btn.getAttribute('data-modulo-opt');
      state.editingPacienteId = null;
      renderTarjetasModulos();
      renderTablaPacientes();
    });
  });

  function buildInlineSelect(items, selectedVal, getVal, getLabel) {
    const sel = document.createElement('select');
    sel.className = 'inline-select';
    items.forEach((it) => {
      const opt = document.createElement('option');
      const v = String(getVal(it));
      opt.value = v;
      opt.textContent = getLabel(it);
      if (v === String(selectedVal)) opt.selected = true;
      sel.appendChild(opt);
    });
    return sel;
  }

  function renderFilaEdicionEnLinea(p) {
    const tr = document.createElement('tr');
    tr.className = 'inline-edit-row';

    // 1. Modulo + Sala + Cama editables manualmente
    const tdUbic = document.createElement('td');
    const ubicGrid = document.createElement('div');
    ubicGrid.className = 'inline-ubic-grid';

    const selMod = buildInlineSelect(
      [
        { n: 1, l: 'Módulo 1' },
        { n: 3, l: 'Módulo 3' },
        { n: 4, l: 'Módulo 4' }
      ],
      p.numero_modulo,
      (x) => x.n,
      (x) => x.l
    );
    selMod.setAttribute('aria-label', 'Módulo');

    const inpSala = document.createElement('input');
    inpSala.type = 'text';
    inpSala.className = 'inline-input';
    inpSala.maxLength = 40;
    inpSala.placeholder = 'Ej: 1A, 2A...';
    inpSala.title = 'Sala (editable manualmente, ej: 1A, 2A)';
    inpSala.value = decodeHtmlEntities(p.sala || '1A');

    ubicGrid.appendChild(selMod);
    ubicGrid.appendChild(inpSala);
    tdUbic.appendChild(ubicGrid);

    // 2. Nombre completo
    const tdNom = document.createElement('td');
    const inpNom = document.createElement('input');
    inpNom.type = 'text';
    inpNom.className = 'inline-input';
    inpNom.maxLength = 120;
    inpNom.value = decodeHtmlEntities(p.nombre_paciente || p.codigo_ficha);
    tdNom.appendChild(inpNom);

    // 3. Recibe este tiempo de comida (Si / No)
    const tdRecibe = document.createElement('td');
    const selRecibe = buildInlineSelect(
      [
        { v: 1, l: 'Sí' },
        { v: 0, l: 'No' }
      ],
      p.recibe === 0 ? 0 : 1,
      (x) => x.v,
      (x) => x.l
    );
    tdRecibe.appendChild(selRecibe);

    // 4. Regimen + Detalle / Preparacion especifica de este tiempo de comida
    const tdReg = document.createElement('td');
    const regWrap = document.createElement('div');
    regWrap.className = 'inline-ubic-grid';

    const selReg = buildInlineSelect(
      state.regimenes,
      p.id_regimen_actual,
      (r) => r.id_regimen,
      (r) => r.nombre_regimen
    );

    const inpPrep = document.createElement('input');
    inpPrep.type = 'text';
    inpPrep.className = 'inline-input';
    inpPrep.maxLength = 180;
    inpPrep.placeholder = 'Preparación / detalle de este tiempo...';
    inpPrep.value = decodeHtmlEntities(p.detalle_preparacion || '');

    regWrap.appendChild(selReg);
    regWrap.appendChild(inpPrep);
    tdReg.appendChild(regWrap);

    // 5. IDDSI Solido
    const tdSol = document.createElement('td');
    const selSol = buildInlineSelect(
      state.iddsiSolidos,
      p.id_iddsi_solido,
      (c) => c.id_iddsi,
      (c) => `IDDSI ${c.nivel_iddsi} — ${c.nombre_oficial}`
    );
    tdSol.appendChild(selSol);

    // 6. IDDSI Liquido
    const tdLiq = document.createElement('td');
    const selLiq = buildInlineSelect(
      state.iddsiLiquidos,
      p.id_iddsi_liquido,
      (c) => c.id_iddsi,
      (c) => `IDDSI ${c.nivel_iddsi} — ${c.nombre_oficial}`
    );
    tdLiq.appendChild(selLiq);

    // 7. Observacion especifica de este tiempo
    const tdObs = document.createElement('td');
    const inpObs = document.createElement('input');
    inpObs.type = 'text';
    inpObs.className = 'inline-input';
    inpObs.maxLength = 255;
    inpObs.placeholder = 'Ej: Con cuchara pequeña.';
    inpObs.value = decodeHtmlEntities(p.observacion_alergias || '');
    tdObs.appendChild(inpObs);

    // 8. Acciones Guardar / Cancelar
    const tdAcc = document.createElement('td');
    const wrap = document.createElement('div');
    wrap.className = 'data-table__actions';

    async function guardarInline() {
      const nombreTrim = inpNom.value.trim();
      const salaTrim = inpSala.value.trim();
      if (!nombreTrim || nombreTrim.length < 2) {
        showToast('Ingrese un nombre válido (mínimo 2 caracteres).', 'error');
        inpNom.focus();
        return;
      }
      if (!salaTrim) {
        showToast('Ingrese la sala (ej: 1A, 2A).', 'error');
        inpSala.focus();
        return;
      }

      btnSave.disabled = true;
      btnSave.textContent = 'Guardando...';
      try {
        const resp = await apiFetch(
          `/api/tiempos-comida/${encodeURIComponent(state.tiempoSeleccionado)}/pacientes/${p.id_paciente}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              nombre_paciente: nombreTrim,
              numero_modulo: Number(selMod.value),
              sala: salaTrim,
              recibe: Number(selRecibe.value) === 1,
              id_regimen_actual: Number(selReg.value),
              detalle_preparacion: inpPrep.value.trim(),
              id_iddsi_solido: Number(selSol.value),
              id_iddsi_liquido: Number(selLiq.value),
              observacion_alergias: inpObs.value.trim()
            })
          }
        );
        state.editingPacienteId = null;
        showToast(`${resp.mensaje} Alerta enviada a Producción.`, 'success');
        setSectionFeedback(
          'censo-feedback',
          `${resp.mensaje} Alerta roja y sonido enviados a la pantalla de Producción.`,
          'success'
        );
        await cargarModulosYCenso();
      } catch (err) {
        btnSave.disabled = false;
        btnSave.textContent = '💾 Guardar';
        showToast(err.message, 'error');
      }
    }

    function cancelarInline() {
      state.editingPacienteId = null;
      renderTablaPacientes();
    }

    const btnSave = document.createElement('button');
    btnSave.type = 'button';
    btnSave.className = 'btn btn--success btn--xs';
    btnSave.textContent = '💾 Guardar';
    btnSave.addEventListener('click', guardarInline);

    const btnCancel = document.createElement('button');
    btnCancel.type = 'button';
    btnCancel.className = 'btn btn--xs';
    btnCancel.textContent = 'Cancelar';
    btnCancel.addEventListener('click', cancelarInline);

    [inpSala, inpNom, inpPrep, inpObs].forEach((el) => {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          guardarInline();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancelarInline();
        }
      });
    });

    wrap.appendChild(btnSave);
    wrap.appendChild(btnCancel);
    tdAcc.appendChild(wrap);

    tr.appendChild(tdUbic);
    tr.appendChild(tdNom);
    tr.appendChild(tdRecibe);
    tr.appendChild(tdReg);
    tr.appendChild(tdSol);
    tr.appendChild(tdLiq);
    tr.appendChild(tdObs);
    tr.appendChild(tdAcc);
    return tr;
  }

  function renderTablaPacientes() {
    const tbody = document.getElementById('tbody-pacientes');
    const query = document.getElementById('search-censo').value.trim().toLowerCase();
    const filtroCons = document.getElementById('filter-disfagia').value;
    const onlyDisf = filtroCons === 'DISFAGIA';
    const onlyRecibe = filtroCons === 'RECIBE';
    const mostrarTodos = state.moduloSeleccionado === 'TODOS';

    const modulosVisibles = mostrarTodos
      ? state.modulos
      : state.modulos.filter((m) => String(m.numero_modulo) === state.moduloSeleccionado);

    tbody.innerHTML = '';
    const frag = document.createDocumentFragment();
    let totalFilasMostradas = 0;

    modulosVisibles.forEach((mod) => {
      const pacientesModulo = state.pacientes
        .filter((p) => {
          if (p.numero_modulo !== mod.numero_modulo) return false;
          if (onlyDisf && !p.tiene_disfagia) return false;
          if (onlyRecibe && p.recibe !== 1) return false;
          if (!query) return true;
          const texto = [
            p.nombre_paciente,
            p.codigo_ficha,
            `modulo ${p.numero_modulo}`,
            `módulo ${p.numero_modulo}`,
            p.sala || '',
            p.nombre_regimen,
            p.detalle_preparacion || '',
            `iddsi ${p.nivel_iddsi_solido}`,
            `iddsi ${p.nivel_iddsi_liquido}`,
            p.nombre_iddsi_solido,
            p.nombre_iddsi_liquido,
            p.observacion_alergias
          ]
            .join(' ')
            .toLowerCase();
          return texto.includes(query);
        })
        .sort((a, b) => {
          const cmpSala = String(a.sala || '').localeCompare(String(b.sala || ''), 'es', {
            numeric: true,
            sensitivity: 'base'
          });
          if (cmpSala !== 0) return cmpSala;
          return a.numero_cama - b.numero_cama;
        });

      if (mostrarTodos) {
        const trGroup = document.createElement('tr');
        trGroup.className =
          mod.numero_modulo === 4
            ? 'module-group-row module-group-row--m4'
            : 'module-group-row';
        const tdGroup = document.createElement('td');
        tdGroup.colSpan = 8;
        tdGroup.textContent =
          `${mod.nombre_modulo.toUpperCase()} — ${pacientesModulo.length} paciente(s) mostrados (${mod.camas_ocupadas} / ${mod.capacidad_maxima} cupos • ${mod.camas_libres} libres)`;
        trGroup.appendChild(tdGroup);
        frag.appendChild(trGroup);
      }

      if (pacientesModulo.length === 0) {
        if (mostrarTodos) {
          const trEmptyMod = document.createElement('tr');
          const tdEmptyMod = document.createElement('td');
          tdEmptyMod.colSpan = 8;
          tdEmptyMod.className = 'panel__subtitle';
          tdEmptyMod.textContent = `Sin pacientes coincidentes en ${mod.nombre_modulo}.`;
          trEmptyMod.appendChild(tdEmptyMod);
          frag.appendChild(trEmptyMod);
        }
        return;
      }

      pacientesModulo.forEach((p) => {
        totalFilasMostradas++;
        if (state.editingPacienteId === p.id_paciente) {
          frag.appendChild(renderFilaEdicionEnLinea(p));
          return;
        }

        const tr = document.createElement('tr');
        if (p.recibe === 0) tr.style.opacity = '0.58';
        tr.title = 'Doble clic para editar manualmente esta fila';
        tr.addEventListener('dblclick', () => {
          state.editingPacienteId = p.id_paciente;
          renderTablaPacientes();
        });

        // 1. Sala (ej: 1A, 2A)
        const tdUbic = document.createElement('td');
        const bSala = document.createElement('span');
        bSala.className = p.numero_modulo === 4 ? 'tag tag--pink' : 'tag tag--violet';
        const sVal = decodeHtmlEntities(p.sala || '1A').trim();
        bSala.textContent = /^sala\b/i.test(sVal) ? sVal : `Sala ${sVal}`;
        tdUbic.appendChild(bSala);

        // 2. Nombre
        const tdNom = document.createElement('td');
        const strongNom = document.createElement('strong');
        strongNom.textContent = decodeHtmlEntities(p.nombre_paciente || p.codigo_ficha);
        tdNom.appendChild(strongNom);

        // 3. Recibe
        const tdRec = document.createElement('td');
        const tagRec = document.createElement('span');
        tagRec.className = p.recibe === 1 ? 'tag tag--success' : 'tag';
        tagRec.textContent = p.recibe === 1 ? 'Sí' : 'No';
        tdRec.appendChild(tagRec);

        // 4. Regimen + Preparacion especifica del tiempo
        const tdReg = document.createElement('td');
        const divReg = document.createElement('div');
        divReg.style.fontWeight = '700';
        divReg.textContent = decodeHtmlEntities(p.nombre_regimen);
        tdReg.appendChild(divReg);
        if (p.detalle_preparacion) {
          const divPrep = document.createElement('div');
          divPrep.className = 'panel__subtitle';
          divPrep.textContent = decodeHtmlEntities(p.detalle_preparacion);
          tdReg.appendChild(divPrep);
        }

        // 5. Solidos IDDSI
        const tdSol = document.createElement('td');
        const tagSol = document.createElement('span');
        tagSol.className = p.nivel_iddsi_solido < 7 ? 'tag tag--violet' : 'tag';
        tagSol.textContent = `IDDSI ${p.nivel_iddsi_solido}: ${p.nombre_iddsi_solido}`;
        tdSol.appendChild(tagSol);

        // 6. Liquidos IDDSI
        const tdLiq = document.createElement('td');
        const tagLiq = document.createElement('span');
        tagLiq.className = p.nivel_iddsi_liquido > 0 ? 'tag tag--pink' : 'tag';
        tagLiq.textContent = `IDDSI ${p.nivel_iddsi_liquido}: ${p.nombre_iddsi_liquido}`;
        tdLiq.appendChild(tagLiq);

        // 7. Observacion
        const tdObs = document.createElement('td');
        tdObs.textContent =
          decodeHtmlEntities(p.observacion_alergias || '').trim() || 'Sin observaciones.';

        // 8. Acciones
        const tdAcc = document.createElement('td');
        const wrap = document.createElement('div');
        wrap.className = 'data-table__actions';

        const btnEdit = document.createElement('button');
        btnEdit.type = 'button';
        btnEdit.className = 'btn btn--primary btn--xs';
        btnEdit.textContent = '✏️ Editar';
        btnEdit.addEventListener('click', () => {
          state.editingPacienteId = p.id_paciente;
          renderTablaPacientes();
        });

        const btnAlta = document.createElement('button');
        btnAlta.type = 'button';
        btnAlta.className = 'btn btn--danger-soft btn--xs';
        btnAlta.textContent = 'Alta';
        btnAlta.addEventListener('click', () => abrirModalAltaPaciente(p));

        wrap.appendChild(btnEdit);
        wrap.appendChild(btnAlta);
        tdAcc.appendChild(wrap);

        tr.appendChild(tdUbic);
        tr.appendChild(tdNom);
        tr.appendChild(tdRec);
        tr.appendChild(tdReg);
        tr.appendChild(tdSol);
        tr.appendChild(tdLiq);
        tr.appendChild(tdObs);
        tr.appendChild(tdAcc);
        frag.appendChild(tr);
      });
    });

    if (!mostrarTodos && totalFilasMostradas === 0) {
      const trEmpty = document.createElement('tr');
      const tdEmpty = document.createElement('td');
      tdEmpty.colSpan = 8;
      tdEmpty.textContent = 'No se encontraron pacientes activos con los criterios seleccionados.';
      trEmpty.appendChild(tdEmpty);
      frag.appendChild(trEmpty);
    }

    tbody.appendChild(frag);
  }

  document.getElementById('search-censo').addEventListener('input', renderTablaPacientes);
  document.getElementById('filter-disfagia').addEventListener('change', renderTablaPacientes);

  function poblarSelectoresCatalogo() {
    const fill = (sel, items, labelFn) => {
      const prev = sel.value;
      sel.innerHTML = '';
      items.forEach((it) => {
        const opt = document.createElement('option');
        opt.value = String(it.id_regimen || it.id_iddsi);
        opt.textContent = labelFn(it);
        sel.appendChild(opt);
      });
      if (prev) sel.value = prev;
    };

    fill(document.getElementById('ing-regimen'), state.regimenes, (r) => r.nombre_regimen);
    fill(document.getElementById('edit-regimen'), state.regimenes, (r) => r.nombre_regimen);

    const lbl = (c) => `IDDSI ${c.nivel_iddsi} — ${c.nombre_oficial}`;
    fill(document.getElementById('ing-iddsi-solido'), state.iddsiSolidos, lbl);
    fill(document.getElementById('edit-iddsi-solido'), state.iddsiSolidos, lbl);
    fill(document.getElementById('ing-iddsi-liquido'), state.iddsiLiquidos, lbl);
    fill(document.getElementById('edit-iddsi-liquido'), state.iddsiLiquidos, lbl);
  }

  function sugerirSalaNuevoUsuario() {
    const numMod = Number(document.getElementById('ing-modulo').value);
    const mod = state.modulos.find((m) => m.numero_modulo === numMod);
    const ocupados = mod ? mod.camas_ocupadas : 0;
    const nextNum = Math.floor(ocupados / 2) + 1;
    const nextLetra = ocupados % 2 === 0 ? 'A' : 'B';
    const salaInp = document.getElementById('ing-sala');
    if (salaInp) salaInp.value = `${nextNum}${nextLetra}`;
  }

  document.getElementById('ing-modulo').addEventListener('change', sugerirSalaNuevoUsuario);

  function abrirModalNuevoUsuario(numeroModulo = 1) {
    document.getElementById('ing-nombre').value = '';
    document.getElementById('ing-modulo').value = String(numeroModulo);
    document.getElementById('ing-alergias').value = '';
    const solNormal = state.iddsiSolidos.find((c) => c.nivel_iddsi === 7);
    const liqNormal = state.iddsiLiquidos.find((c) => c.nivel_iddsi === 0);
    if (solNormal) document.getElementById('ing-iddsi-solido').value = String(solNormal.id_iddsi);
    if (liqNormal) document.getElementById('ing-iddsi-liquido').value = String(liqNormal.id_iddsi);
    sugerirSalaNuevoUsuario();
    openModal('modal-nuevo-usuario');
    setTimeout(() => document.getElementById('ing-nombre').focus(), 80);
  }

  document.getElementById('btn-global-nuevo-usuario').addEventListener('click', () => {
    const modDef =
      state.moduloSeleccionado === 'TODOS' ? 1 : Number(state.moduloSeleccionado);
    abrirModalNuevoUsuario(modDef);
  });

  function poblarModalCapacidadParaModulo(numMod) {
    const modObj = state.modulos.find((m) => m.numero_modulo === Number(numMod));
    if (!modObj) return;
    document.getElementById('cap-numero-modulo').value = String(modObj.numero_modulo);
    document.getElementById('cap-maxima').value = String(modObj.capacidad_maxima);
    document.getElementById('cap-descripcion').value = decodeHtmlEntities(modObj.descripcion || '');
    document.getElementById('cap-info-banner').textContent =
      `${modObj.nombre_modulo}: actualmente tiene ${modObj.camas_ocupadas} usuarios activos de ${modObj.capacidad_maxima} cupos habilitados (base institucional: ${modObj.capacidad_base}).`;
  }

  document.getElementById('cap-numero-modulo').addEventListener('change', (e) => {
    poblarModalCapacidadParaModulo(e.target.value);
  });

  document.getElementById('btn-editar-capacidad-activo').addEventListener('click', () => {
    const modDef =
      state.moduloSeleccionado === 'TODOS' ? 1 : Number(state.moduloSeleccionado);
    poblarModalCapacidadParaModulo(modDef);
    openModal('modal-capacidad-modulo');
  });

  function abrirModalEditarPaciente(pac) {
    document.getElementById('edit-id-paciente').value = String(pac.id_paciente);
    document.getElementById('edit-nombre').value = decodeHtmlEntities(pac.nombre_paciente || pac.codigo_ficha);
    document.getElementById('edit-modulo').value = String(pac.numero_modulo);
    const editSalaEl = document.getElementById('edit-sala');
    if (editSalaEl) editSalaEl.value = decodeHtmlEntities(pac.sala || 'Sala 1');
    document.getElementById('edit-cama').value = String(pac.numero_cama);
    document.getElementById('edit-regimen').value = String(pac.id_regimen_actual);
    document.getElementById('edit-iddsi-solido').value = String(pac.id_iddsi_solido);
    document.getElementById('edit-iddsi-liquido').value = String(pac.id_iddsi_liquido);
    document.getElementById('edit-alergias').value = decodeHtmlEntities(pac.observacion_alergias || '');
    document.getElementById('edit-patient-banner').textContent =
      `Editando a ${decodeHtmlEntities(pac.nombre_paciente)} (Módulo ${pac.numero_modulo}, ${decodeHtmlEntities(pac.sala || 'Sala 1')}, Cama ${pac.numero_cama}). Al guardar se emitirá alerta roja con sonido en la pantalla TV de Producción.`;
    openModal('modal-editar-usuario');
  }

  function abrirModalAltaPaciente(pac) {
    document.getElementById('alta-id-paciente').value = String(pac.id_paciente);
    const sVal = decodeHtmlEntities(pac.sala || '1A').trim();
    const sLbl = /^sala\b/i.test(sVal) ? sVal : `Sala ${sVal}`;
    document.getElementById('alta-patient-summary').textContent =
      `¿Confirmar alta clínica de ${decodeHtmlEntities(pac.nombre_paciente)} (Módulo ${pac.numero_modulo}, ${sLbl} • ${pac.nombre_regimen})? Se liberará el cupo y se alertará a Producción.`;
    openModal('modal-alta-usuario');
  }

  function abrirModalCapacidad(modObj) {
    document.getElementById('cap-numero-modulo').value = String(modObj.numero_modulo);
    document.getElementById('cap-maxima').value = String(modObj.capacidad_maxima);
    document.getElementById('cap-descripcion').value = decodeHtmlEntities(modObj.descripcion || '');
    document.getElementById('cap-info-banner').textContent =
      `${modObj.nombre_modulo}: actualmente tiene ${modObj.camas_ocupadas} usuarios activos de ${modObj.capacidad_maxima} cupos habilitados (base institucional: ${modObj.capacidad_base}).`;
    openModal('modal-capacidad-modulo');
  }

  document.getElementById('btn-cap-plus1').addEventListener('click', () => {
    const el = document.getElementById('cap-maxima');
    el.value = String((Number(el.value) || 25) + 1);
  });
  document.getElementById('btn-cap-plus5').addEventListener('click', () => {
    const el = document.getElementById('cap-maxima');
    el.value = String((Number(el.value) || 25) + 5);
  });
  document.getElementById('btn-cap-base25').addEventListener('click', () => {
    document.getElementById('cap-maxima').value = '25';
  });

  async function cargarModulosYCenso() {
    try {
      const data = await apiFetch(
        `/api/tiempos-comida/${encodeURIComponent(state.tiempoSeleccionado)}/pacientes`
      );

      state.tiemposComida = data.tiempos || [];
      state.activoTv = data.activo_tv || null;
      state.pacientes = data.pacientes || [];
      state.modulos = (data.modulos || []).map((m) => ({
        ...m,
        camas_ocupadas: m.ocupados !== undefined ? m.ocupados : m.camas_ocupadas
      }));

      if (data.catalogos) {
        state.regimenes = data.catalogos.regimenes || [];
        const allIddsi = data.catalogos.consistencias_iddsi || [];
        state.iddsiSolidos = allIddsi.filter((c) => c.aplica_a_tipo === 'SOLIDO');
        state.iddsiLiquidos = allIddsi.filter((c) => c.aplica_a_tipo === 'LIQUIDO');
        poblarSelectoresCatalogo();
      }

      document.getElementById('badge-count-activos').textContent = String(data.total_activos);
      renderBarraTiemposComida();
      renderTarjetasModulos();
      renderTablaPacientes();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // Submit Nuevo Usuario
  document.getElementById('form-crud-ingreso').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const resp = await apiFetch('/api/pacientes/ingreso', {
        method: 'POST',
        body: JSON.stringify({
          nombre_paciente: document.getElementById('ing-nombre').value.trim(),
          numero_modulo: Number(document.getElementById('ing-modulo').value),
          sala: (document.getElementById('ing-sala').value || '1A').trim(),
          id_regimen_actual: Number(document.getElementById('ing-regimen').value),
          id_iddsi_solido: Number(document.getElementById('ing-iddsi-solido').value),
          id_iddsi_liquido: Number(document.getElementById('ing-iddsi-liquido').value),
          observacion_alergias: document.getElementById('ing-alergias').value.trim(),
          expandir_si_lleno: true
        })
      });
      closeModal('modal-nuevo-usuario');
      showToast(`${resp.mensaje} Alerta enviada a Producción.`, 'success');
      setSectionFeedback('censo-feedback', `${resp.mensaje} Alerta enviada a pantalla TV de Producción.`, 'success');
      await cargarModulosYCenso();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Submit Editar Usuario
  document.getElementById('form-crud-editar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const idPac = document.getElementById('edit-id-paciente').value;
    try {
      const resp = await apiFetch(`/api/pacientes/${idPac}/minuta`, {
        method: 'PUT',
        body: JSON.stringify({
          nombre_paciente: document.getElementById('edit-nombre').value.trim(),
          numero_modulo: Number(document.getElementById('edit-modulo').value),
          sala: (document.getElementById('edit-sala').value || 'Sala 1').trim(),
          numero_cama: Number(document.getElementById('edit-cama').value),
          id_regimen_actual: Number(document.getElementById('edit-regimen').value),
          id_iddsi_solido: Number(document.getElementById('edit-iddsi-solido').value),
          id_iddsi_liquido: Number(document.getElementById('edit-iddsi-liquido').value),
          observacion_alergias: document.getElementById('edit-alergias').value.trim()
        })
      });
      closeModal('modal-editar-usuario');
      showToast(`${resp.mensaje} Alerta roja enviada a Producción.`, 'success');
      setSectionFeedback('censo-feedback', `${resp.mensaje} Alerta enviada a pantalla TV de Producción.`, 'success');
      await cargarModulosYCenso();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Submit Alta Clinica
  document.getElementById('form-crud-alta').addEventListener('submit', async (e) => {
    e.preventDefault();
    const idPac = document.getElementById('alta-id-paciente').value;
    try {
      const resp = await apiFetch(`/api/pacientes/${idPac}/alta`, {
        method: 'PATCH',
        body: JSON.stringify({
          motivo_alta: document.getElementById('alta-motivo').value
        })
      });
      closeModal('modal-alta-usuario');
      showToast(resp.mensaje, 'success');
      setSectionFeedback('censo-feedback', resp.mensaje, 'violet');
      await cargarModulosYCenso();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Submit Editar Capacidad de Modulo
  document.getElementById('form-editar-capacidad').addEventListener('submit', async (e) => {
    e.preventDefault();
    const numMod = Number(document.getElementById('cap-numero-modulo').value);
    try {
      const resp = await apiFetch(`/api/modulos/${numMod}`, {
        method: 'PUT',
        body: JSON.stringify({
          capacidad_maxima: Number(document.getElementById('cap-maxima').value),
          descripcion: document.getElementById('cap-descripcion').value.trim()
        })
      });
      closeModal('modal-capacidad-modulo');
      showToast(resp.mensaje, 'success');
      setSectionFeedback('censo-feedback', resp.mensaje, 'success');
      await cargarModulosYCenso();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // ===========================================================================
  // 2. ALERTA MANUAL HACIA TV + ALARMAS PROGRAMADAS POR HORA (HORA CHILE)
  // ===========================================================================
  const inputAlertaManual = document.getElementById('input-alerta-manual-clinico');
  document.getElementById('btn-preset-manual-manos').addEventListener('click', () => {
    inputAlertaManual.value = 'Lavarse manos';
    inputAlertaManual.focus();
  });

  document.getElementById('form-alerta-manual-clinico').addEventListener('submit', async (e) => {
    e.preventDefault();
    const texto = inputAlertaManual.value.trim();
    if (!texto) return;
    window.CapredenaAlerts.unlockAudio();
    try {
      const resp = await apiFetch('/api/alertas/manual', {
        method: 'POST',
        body: JSON.stringify({
          titulo: texto,
          detalle: `Aviso inmediato para pantalla de Producción: ${texto}`
        })
      });
      inputAlertaManual.value = '';
      showToast(resp.mensaje, 'success');
      setSectionFeedback('alarmas-feedback', resp.mensaje, 'success');
    } catch (err) {
      showToast(err.message, 'error');
      setSectionFeedback('alarmas-feedback', err.message, 'danger');
    }
  });

  const formAlarma = document.getElementById('form-alarma');
  const btnCancelarAlarma = document.getElementById('btn-cancelar-alarma');

  function prepararNuevaAlarma() {
    document.getElementById('al-id').value = '';
    document.getElementById('al-titulo').value = '';
    document.getElementById('al-mensaje').value = '';
    document.getElementById('al-hora').value = '12:00';
    document.getElementById('al-dias').value = 'TODOS';
    document.getElementById('al-activa').value = '1';
    document.getElementById('alarma-form-title').textContent = 'Crear Alarma por Hora';
    document.getElementById('al-mode-banner').textContent =
      'Configure el aviso y la hora oficial de Chile (24h).';
    document.getElementById('btn-submit-alarma').textContent = 'Guardar Alarma Programada';
    btnCancelarAlarma.classList.add('u-hidden');
  }

  function seleccionarAlarmaParaEditar(al) {
    document.getElementById('al-id').value = String(al.id_alarma);
    document.getElementById('al-titulo').value = decodeHtmlEntities(al.titulo);
    document.getElementById('al-mensaje').value = decodeHtmlEntities(al.mensaje || '');
    document.getElementById('al-hora').value = al.hora_chile;
    document.getElementById('al-dias').value = al.dias_semana || 'TODOS';
    document.getElementById('al-activa').value = al.activa ? '1' : '0';
    document.getElementById('alarma-form-title').textContent = `Editar Alarma (${al.hora_chile} hrs)`;
    document.getElementById('al-mode-banner').textContent = `Modificando "${decodeHtmlEntities(al.titulo)}".`;
    document.getElementById('btn-submit-alarma').textContent = 'Actualizar Alarma';
    btnCancelarAlarma.classList.remove('u-hidden');
  }

  document.querySelectorAll('[data-preset-alarma]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [tit, msg] = btn.getAttribute('data-preset-alarma').split('|');
      document.getElementById('al-titulo').value = tit;
      document.getElementById('al-mensaje').value = msg || '';
    });
  });

  function formatDiasLabel(dias) {
    if (!dias || dias === 'TODOS') return 'Todos los días';
    if (dias === '1,2,3,4,5') return 'Lunes a Viernes';
    if (dias === '6,7') return 'Fin de semana';
    return dias;
  }

  function renderTablaAlarmas() {
    const tbody = document.getElementById('tbody-alarmas');
    tbody.innerHTML = '';

    const activasCount = state.alarmas.filter((a) => a.activa === 1).length;
    document.getElementById('badge-count-alarmas').textContent = String(activasCount);

    if (state.alarmas.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.textContent = 'No hay alarmas programadas aún.';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    const frag = document.createDocumentFragment();
    state.alarmas.forEach((al) => {
      const tr = document.createElement('tr');

      const tdHora = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'alarm-hour-badge';
      badge.textContent = `${al.hora_chile} hrs`;
      tdHora.appendChild(badge);

      const tdTit = document.createElement('td');
      const strong = document.createElement('strong');
      strong.textContent = decodeHtmlEntities(al.titulo);
      const sub = document.createElement('div');
      sub.className = 'panel__subtitle';
      sub.textContent = decodeHtmlEntities(al.mensaje || '');
      tdTit.appendChild(strong);
      tdTit.appendChild(sub);

      const tdDias = document.createElement('td');
      tdDias.textContent = formatDiasLabel(al.dias_semana);

      const tdEst = document.createElement('td');
      const tag = document.createElement('span');
      tag.className = al.activa ? 'tag tag--success' : 'tag';
      tag.textContent = al.activa ? 'Habilitada' : 'Desactivada';
      tdEst.appendChild(tag);

      const tdAcc = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.className = 'data-table__actions';

      const btnToggle = document.createElement('button');
      btnToggle.type = 'button';
      btnToggle.className = al.activa ? 'btn btn--xs' : 'btn btn--success btn--xs';
      btnToggle.textContent = al.activa ? 'Desactivar' : 'Habilitar';
      btnToggle.addEventListener('click', () => toggleAlarmaEstado(al));

      const btnProbar = document.createElement('button');
      btnProbar.type = 'button';
      btnProbar.className = 'btn btn--pink btn--xs';
      btnProbar.textContent = '🔊 Probar TV';
      btnProbar.addEventListener('click', () => probarAlarmaAhora(al));

      const btnEd = document.createElement('button');
      btnEd.type = 'button';
      btnEd.className = 'btn btn--primary btn--xs';
      btnEd.textContent = 'Editar';
      btnEd.addEventListener('click', () => seleccionarAlarmaParaEditar(al));

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn--danger-soft btn--xs';
      btnDel.textContent = 'Eliminar';
      btnDel.addEventListener('click', () => eliminarAlarma(al));

      wrap.appendChild(btnToggle);
      wrap.appendChild(btnProbar);
      wrap.appendChild(btnEd);
      wrap.appendChild(btnDel);
      tdAcc.appendChild(wrap);

      tr.appendChild(tdHora);
      tr.appendChild(tdTit);
      tr.appendChild(tdDias);
      tr.appendChild(tdEst);
      tr.appendChild(tdAcc);
      frag.appendChild(tr);
    });
    tbody.appendChild(frag);
  }

  async function cargarAlarmas() {
    try {
      const data = await apiFetch('/api/alertas/alarmas');
      state.alarmas = data.alarmas || [];
      renderTablaAlarmas();
    } catch (err) {
      setSectionFeedback('alarmas-feedback', err.message, 'danger');
    }
  }

  async function toggleAlarmaEstado(al) {
    try {
      const resp = await apiFetch(`/api/alertas/alarmas/${al.id_alarma}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ activa: !al.activa })
      });
      showToast(resp.mensaje, 'success');
      setSectionFeedback('alarmas-feedback', resp.mensaje, 'success');
      await cargarAlarmas();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function probarAlarmaAhora(al) {
    window.CapredenaAlerts.unlockAudio();
    try {
      const resp = await apiFetch(`/api/alertas/alarmas/${al.id_alarma}/probar`, {
        method: 'POST'
      });
      showToast(resp.mensaje, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function eliminarAlarma(al) {
    if (!window.confirm(`¿Eliminar la alarma "${decodeHtmlEntities(al.titulo)}" (${al.hora_chile} hrs)?`)) {
      return;
    }
    try {
      const resp = await apiFetch(`/api/alertas/alarmas/${al.id_alarma}`, { method: 'DELETE' });
      showToast(resp.mensaje, 'success');
      setSectionFeedback('alarmas-feedback', resp.mensaje, 'success');
      prepararNuevaAlarma();
      await cargarAlarmas();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  formAlarma.addEventListener('submit', async (e) => {
    e.preventDefault();
    const idEdit = document.getElementById('al-id').value;
    const payload = {
      titulo: document.getElementById('al-titulo').value.trim(),
      mensaje: document.getElementById('al-mensaje').value.trim(),
      hora_chile: document.getElementById('al-hora').value,
      dias_semana: document.getElementById('al-dias').value,
      activa: document.getElementById('al-activa').value === '1'
    };

    try {
      const resp = idEdit
        ? await apiFetch(`/api/alertas/alarmas/${idEdit}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
          })
        : await apiFetch('/api/alertas/alarmas', {
            method: 'POST',
            body: JSON.stringify(payload)
          });

      showToast(resp.mensaje, 'success');
      setSectionFeedback('alarmas-feedback', resp.mensaje, 'success');
      prepararNuevaAlarma();
      await cargarAlarmas();
    } catch (err) {
      showToast(err.message, 'error');
      setSectionFeedback('alarmas-feedback', err.message, 'danger');
    }
  });

  document.getElementById('btn-nueva-alarma').addEventListener('click', prepararNuevaAlarma);
  btnCancelarAlarma.addEventListener('click', prepararNuevaAlarma);

  // ===========================================================================
  // 3. MODAL RED LOCAL (LAN)
  // ===========================================================================
  document.getElementById('btn-abrir-red').addEventListener('click', async () => {
    openModal('modal-red-local');
    const container = document.getElementById('red-local-content');
    container.innerHTML = '';
    try {
      const resp = await fetch('/api/red');
      const net = await resp.json();

      const info = document.createElement('div');
      info.className = 'form__notice form__notice--violet';
      info.textContent =
        `Comparta esta dirección con los computadores de las nutricionistas y el televisor de Producción conectados a la red local (${net.hostname}):`;
      container.appendChild(info);

      const urls = [...(net.urls_acceso || []), net.url_hostname, net.url_local].filter(
        (v, i, a) => v && a.indexOf(v) === i
      );

      urls.forEach((url) => {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.gap = '0.5rem';
        row.style.alignItems = 'center';

        const inp = document.createElement('input');
        inp.type = 'text';
        inp.readOnly = true;
        inp.className = 'form__input';
        inp.value = url;

        const btnCopy = document.createElement('button');
        btnCopy.type = 'button';
        btnCopy.className = 'btn btn--primary btn--sm';
        btnCopy.textContent = 'Copiar';
        btnCopy.addEventListener('click', () => {
          if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
          inp.select();
          showToast(`Dirección copiada: ${url}`, 'success');
        });

        row.appendChild(inp);
        row.appendChild(btnCopy);
        container.appendChild(row);
      });

      const tip = document.createElement('div');
      tip.className = 'form__notice form__notice--pink';
      tip.textContent =
        'Desde la carpeta compartida en red, cualquier equipo puede abrir "ABRIR_SISTEMA_DESDE_RED.html" para ingresar directamente.';
      container.appendChild(tip);
    } catch (_err) {
      container.textContent = `Acceso actual: ${window.location.origin}`;
    }
  });

  // ===========================================================================
  // 4. CRUD PERSONAL (CUENTAS DE ACCESO)
  // ===========================================================================
  const formUsuario = document.getElementById('form-crud-usuario');
  const btnCancelarUsuario = document.getElementById('btn-cancelar-usuario');

  function prepararNuevoUsuario() {
    document.getElementById('usr-id').value = '';
    document.getElementById('usr-nombre').value = '';
    document.getElementById('usr-correo').value = '';
    document.getElementById('usr-estado').value = '1';
    document.getElementById('usr-password').value = '';
    document.getElementById('usr-password').required = true;
    document.getElementById('usr-password-label').textContent = 'Contraseña';
    document.getElementById('usr-form-title').textContent = 'Crear Cuenta de Acceso';
    document.getElementById('usr-mode-banner').textContent =
      'Registre un profesional para acceder desde cualquier PC de la red local.';
    document.getElementById('btn-submit-usuario').textContent = 'Crear Cuenta';
    btnCancelarUsuario.classList.add('u-hidden');
  }

  function seleccionarUsuarioParaEditar(u) {
    document.getElementById('usr-id').value = String(u.id_usuario);
    document.getElementById('usr-nombre').value = decodeHtmlEntities(u.nombre_completo);
    document.getElementById('usr-correo').value = decodeHtmlEntities(u.correo_institucional);
    document.getElementById('usr-rol').value = String(u.id_rol);
    document.getElementById('usr-estado').value = u.estado_activo ? '1' : '0';
    document.getElementById('usr-password').value = '';
    document.getElementById('usr-password').required = false;
    document.getElementById('usr-password-label').textContent = 'Nueva Contraseña (opcional)';
    document.getElementById('usr-form-title').textContent = `Editar Cuenta #${u.id_usuario}`;
    document.getElementById('usr-mode-banner').textContent = `Editando ${decodeHtmlEntities(u.nombre_completo)}.`;
    document.getElementById('btn-submit-usuario').textContent = 'Guardar Cambios';
    btnCancelarUsuario.classList.remove('u-hidden');
  }

  function renderTablaUsuarios() {
    const tbody = document.getElementById('tbody-usuarios');
    tbody.innerHTML = '';
    const frag = document.createDocumentFragment();
    state.usuarios.forEach((u) => {
      const tr = document.createElement('tr');

      const tdId = document.createElement('td');
      tdId.textContent = `#${u.id_usuario}`;

      const tdNom = document.createElement('td');
      const strong = document.createElement('strong');
      strong.textContent = decodeHtmlEntities(u.nombre_completo);
      const sub = document.createElement('div');
      sub.className = 'panel__subtitle';
      sub.textContent = decodeHtmlEntities(u.correo_institucional);
      tdNom.appendChild(strong);
      tdNom.appendChild(sub);

      const tdRol = document.createElement('td');
      const tRol = document.createElement('span');
      tRol.className = u.rol === 'CLINICO' ? 'tag tag--violet' : 'tag tag--pink';
      tRol.textContent = u.rol === 'CLINICO' ? 'Nutricionista' : 'Producción';
      tdRol.appendChild(tRol);

      const tdEst = document.createElement('td');
      const tEst = document.createElement('span');
      tEst.className = u.estado_activo ? 'tag tag--success' : 'tag tag--danger';
      tEst.textContent = u.estado_activo ? 'Activa' : 'Inactiva';
      tdEst.appendChild(tEst);

      const tdAud = document.createElement('td');
      tdAud.textContent = `${u.registros_historial} mov.`;

      const tdAcc = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.className = 'data-table__actions';

      const btnEd = document.createElement('button');
      btnEd.type = 'button';
      btnEd.className = 'btn btn--primary btn--xs';
      btnEd.textContent = 'Editar';
      btnEd.addEventListener('click', () => seleccionarUsuarioParaEditar(u));

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn--danger-soft btn--xs';
      btnDel.textContent = 'Eliminar';
      btnDel.addEventListener('click', async () => {
        if (!window.confirm(`¿Eliminar la cuenta "${decodeHtmlEntities(u.nombre_completo)}"?`)) return;
        try {
          const resp = await apiFetch(`/api/usuarios/${u.id_usuario}`, { method: 'DELETE' });
          showToast(resp.mensaje, 'success');
          setSectionFeedback('usuarios-feedback', resp.mensaje, 'success');
          prepararNuevoUsuario();
          await cargarUsuarios();
        } catch (err) {
          showToast(err.message, 'error');
          setSectionFeedback('usuarios-feedback', err.message, 'danger');
        }
      });

      wrap.appendChild(btnEd);
      wrap.appendChild(btnDel);
      tdAcc.appendChild(wrap);

      tr.appendChild(tdId);
      tr.appendChild(tdNom);
      tr.appendChild(tdRol);
      tr.appendChild(tdEst);
      tr.appendChild(tdAud);
      tr.appendChild(tdAcc);
      frag.appendChild(tr);
    });
    tbody.appendChild(frag);
  }

  async function cargarUsuarios() {
    try {
      const data = await apiFetch('/api/usuarios');
      state.usuarios = data.usuarios || [];
      state.roles = data.roles || [];
      document.getElementById('badge-count-usuarios').textContent = String(state.usuarios.length);
      const selRol = document.getElementById('usr-rol');
      const prev = selRol.value;
      selRol.innerHTML = '';
      state.roles.forEach((r) => {
        const opt = document.createElement('option');
        opt.value = String(r.id_rol);
        opt.textContent =
          r.nombre_rol === 'CLINICO' ? 'Nutricionista' : 'Producción';
        selRol.appendChild(opt);
      });
      if (prev) selRol.value = prev;
      renderTablaUsuarios();
    } catch (err) {
      setSectionFeedback('usuarios-feedback', err.message, 'danger');
    }
  }

  formUsuario.addEventListener('submit', async (e) => {
    e.preventDefault();
    const idEdit = document.getElementById('usr-id').value;
    const payload = {
      nombre_completo: document.getElementById('usr-nombre').value.trim(),
      correo_institucional: document.getElementById('usr-correo').value.trim(),
      id_rol: Number(document.getElementById('usr-rol').value),
      estado_activo: document.getElementById('usr-estado').value === '1',
      password: document.getElementById('usr-password').value
    };
    try {
      const resp = idEdit
        ? await apiFetch(`/api/usuarios/${idEdit}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await apiFetch('/api/usuarios', { method: 'POST', body: JSON.stringify(payload) });
      showToast(resp.mensaje, 'success');
      setSectionFeedback('usuarios-feedback', resp.mensaje, 'success');
      prepararNuevoUsuario();
      await cargarUsuarios();
    } catch (err) {
      showToast(err.message, 'error');
      setSectionFeedback('usuarios-feedback', err.message, 'danger');
    }
  });

  document.getElementById('btn-nuevo-personal').addEventListener('click', prepararNuevoUsuario);
  btnCancelarUsuario.addEventListener('click', prepararNuevoUsuario);

  // ===========================================================================
  // 5. CRUD REGIMENES
  // ===========================================================================
  const formRegimen = document.getElementById('form-crud-regimen');
  const btnCancelarRegimen = document.getElementById('btn-cancelar-regimen');

  function prepararNuevoRegimen() {
    document.getElementById('reg-id').value = '';
    document.getElementById('reg-nombre').value = '';
    document.getElementById('reg-restriccion').value = '';
    document.getElementById('reg-form-title').textContent = 'Crear Régimen';
    document.getElementById('btn-submit-regimen').textContent = 'Guardar Régimen';
    btnCancelarRegimen.classList.add('u-hidden');
  }

  function renderTablaRegimenes() {
    const tbody = document.getElementById('tbody-regimenes');
    tbody.innerHTML = '';
    const frag = document.createDocumentFragment();
    state.regimenes3fn.forEach((r) => {
      const tr = document.createElement('tr');
      const tdId = document.createElement('td');
      tdId.textContent = `#${r.id_regimen}`;

      const tdNom = document.createElement('td');
      const strong = document.createElement('strong');
      strong.textContent = decodeHtmlEntities(r.nombre_regimen);
      tdNom.appendChild(strong);

      const tdRes = document.createElement('td');
      tdRes.textContent = decodeHtmlEntities(r.restriccion_nutricional);

      const tdUso = document.createElement('td');
      const tag = document.createElement('span');
      tag.className = r.pacientes_activos > 0 ? 'tag tag--violet' : 'tag tag--success';
      tag.textContent = `${r.pacientes_activos} activos`;
      tdUso.appendChild(tag);

      const tdAcc = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.className = 'data-table__actions';

      const btnEd = document.createElement('button');
      btnEd.type = 'button';
      btnEd.className = 'btn btn--primary btn--xs';
      btnEd.textContent = 'Editar';
      btnEd.addEventListener('click', () => {
        document.getElementById('reg-id').value = String(r.id_regimen);
        document.getElementById('reg-nombre').value = decodeHtmlEntities(r.nombre_regimen);
        document.getElementById('reg-restriccion').value = decodeHtmlEntities(r.restriccion_nutricional);
        document.getElementById('reg-form-title').textContent = `Editar Régimen #${r.id_regimen}`;
        document.getElementById('btn-submit-regimen').textContent = 'Actualizar Régimen';
        btnCancelarRegimen.classList.remove('u-hidden');
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn--danger-soft btn--xs';
      btnDel.textContent = 'Eliminar';
      btnDel.addEventListener('click', async () => {
        if (!window.confirm(`¿Eliminar el régimen "${decodeHtmlEntities(r.nombre_regimen)}"?`)) return;
        try {
          const resp = await apiFetch(`/api/regimenes/${r.id_regimen}`, { method: 'DELETE' });
          showToast(resp.mensaje, 'success');
          setSectionFeedback('regimenes-feedback', resp.mensaje, 'success');
          prepararNuevoRegimen();
          await Promise.all([cargarRegimenes3FN(), cargarModulosYCenso()]);
        } catch (err) {
          showToast(err.message, 'error');
          setSectionFeedback('regimenes-feedback', err.message, 'danger');
        }
      });

      wrap.appendChild(btnEd);
      wrap.appendChild(btnDel);
      tdAcc.appendChild(wrap);

      tr.appendChild(tdId);
      tr.appendChild(tdNom);
      tr.appendChild(tdRes);
      tr.appendChild(tdUso);
      tr.appendChild(tdAcc);
      frag.appendChild(tr);
    });
    tbody.appendChild(frag);
  }

  async function cargarRegimenes3FN() {
    try {
      const data = await apiFetch('/api/regimenes');
      state.regimenes3fn = data.regimenes || [];
      document.getElementById('badge-count-regimenes').textContent = String(state.regimenes3fn.length);
      renderTablaRegimenes();
    } catch (err) {
      setSectionFeedback('regimenes-feedback', err.message, 'danger');
    }
  }

  formRegimen.addEventListener('submit', async (e) => {
    e.preventDefault();
    const idEdit = document.getElementById('reg-id').value;
    const payload = {
      nombre_regimen: document.getElementById('reg-nombre').value.trim(),
      restriccion_nutricional: document.getElementById('reg-restriccion').value.trim()
    };
    try {
      const resp = idEdit
        ? await apiFetch(`/api/regimenes/${idEdit}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await apiFetch('/api/regimenes', { method: 'POST', body: JSON.stringify(payload) });
      showToast(resp.mensaje, 'success');
      setSectionFeedback('regimenes-feedback', resp.mensaje, 'success');
      prepararNuevoRegimen();
      await Promise.all([cargarRegimenes3FN(), cargarModulosYCenso()]);
    } catch (err) {
      showToast(err.message, 'error');
      setSectionFeedback('regimenes-feedback', err.message, 'danger');
    }
  });

  document.getElementById('btn-nuevo-regimen').addEventListener('click', prepararNuevoRegimen);
  btnCancelarRegimen.addEventListener('click', prepararNuevoRegimen);

  // ===========================================================================
  // 6. HISTORIAL CLINICO + RESPALDO JSON
  // ===========================================================================
  async function cargarHistorial(pagina = 1) {
    try {
      const params = new URLSearchParams({ pagina: String(pagina), limite: '25' });
      const pac = document.getElementById('hist-paciente').value.trim();
      const tipo = document.getElementById('hist-tipo').value;
      const desde = document.getElementById('hist-desde').value;
      const hasta = document.getElementById('hist-hasta').value;
      if (pac) params.set('paciente', pac);
      if (tipo) params.set('tipo_movimiento', tipo);
      if (desde) params.set('fecha_desde', desde);
      if (hasta) params.set('fecha_hasta', hasta);

      const data = await apiFetch(`/api/historial?${params.toString()}`);
      const stats = data.estadisticas_acumuladas;
      document.getElementById('hist-kpi-total').textContent = String(stats.total_transacciones_historicas);
      document.getElementById('hist-kpi-ingresos').textContent = String(stats.total_ingresos);
      document.getElementById('hist-kpi-modificaciones').textContent = String(stats.total_modificaciones);
      document.getElementById('hist-kpi-altas').textContent = String(stats.total_altas);
      document.getElementById('hist-kpi-top-regimen').textContent = `Líder: ${stats.regimen_mas_prescrito}`;

      state.histPagina = data.paginacion.pagina_actual;
      state.histTotalPaginas = data.paginacion.total_paginas;
      document.getElementById('hist-paginacion-info').textContent =
        `Página ${state.histPagina} de ${state.histTotalPaginas} (${data.paginacion.total_registros_filtrados} registros)`;

      const tbody = document.getElementById('tbody-historial');
      tbody.innerHTML = '';
      if (!data.registros || data.registros.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 6;
        td.textContent = 'Sin registros históricos para estos filtros.';
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
      }

      const frag = document.createDocumentFragment();
      data.registros.forEach((h) => {
        const tr = document.createElement('tr');
        const tdId = document.createElement('td');
        tdId.textContent = `#${h.id_historial}`;

        const tdFecha = document.createElement('td');
        tdFecha.textContent = formatFechaHoraChile(h.fecha_hora_registro);

        const tdTipo = document.createElement('td');
        const tag = document.createElement('span');
        tag.className =
          h.tipo_movimiento === 'INGRESO'
            ? 'tag tag--success'
            : h.tipo_movimiento === 'ALTA'
            ? 'tag tag--danger'
            : 'tag tag--violet';
        tag.textContent = h.tipo_movimiento;
        tdTipo.appendChild(tag);

        const tdPac = document.createElement('td');
        const sHistRaw = decodeHtmlEntities(h.sala || '').trim();
        const salaHist = sHistRaw
          ? (/^sala\b/i.test(sHistRaw) ? ` · ${sHistRaw}` : ` · Sala ${sHistRaw}`)
          : '';
        tdPac.textContent = `${decodeHtmlEntities(h.nombre_paciente || h.codigo_ficha)} (Módulo ${h.numero_modulo}${salaHist})`;

        const tdPresc = document.createElement('td');
        tdPresc.textContent = `${h.nombre_regimen} | Sólido IDDSI ${h.nivel_iddsi_solido} | Líquido IDDSI ${h.nivel_iddsi_liquido}`;

        const tdDet = document.createElement('td');
        const d1 = document.createElement('div');
        d1.textContent = decodeHtmlEntities(h.detalle_clinico || '');
        const d2 = document.createElement('div');
        d2.className = 'panel__subtitle';
        d2.textContent = `Autor: ${decodeHtmlEntities(h.profesional_autor)}`;
        tdDet.appendChild(d1);
        tdDet.appendChild(d2);

        tr.appendChild(tdId);
        tr.appendChild(tdFecha);
        tr.appendChild(tdTipo);
        tr.appendChild(tdPac);
        tr.appendChild(tdPresc);
        tr.appendChild(tdDet);
        frag.appendChild(tr);
      });
      tbody.appendChild(frag);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  document.getElementById('form-filtros-historial').addEventListener('submit', (e) => {
    e.preventDefault();
    cargarHistorial(1);
  });
  document.getElementById('btn-limpiar-historial').addEventListener('click', () => {
    document.getElementById('hist-paciente').value = '';
    document.getElementById('hist-tipo').value = '';
    document.getElementById('hist-desde').value = '';
    document.getElementById('hist-hasta').value = '';
    cargarHistorial(1);
  });
  document.getElementById('btn-hist-prev').addEventListener('click', () => {
    if (state.histPagina > 1) cargarHistorial(state.histPagina - 1);
  });
  document.getElementById('btn-hist-next').addEventListener('click', () => {
    if (state.histPagina < state.histTotalPaginas) cargarHistorial(state.histPagina + 1);
  });

  document.getElementById('btn-exportar-respaldo').addEventListener('click', async () => {
    try {
      const resp = await apiFetch('/api/historial/respaldo');
      const blob = new Blob([JSON.stringify(resp, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `respaldo_capredena_local_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Respaldo JSON descargado correctamente.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Restaurar escenario base
  document.getElementById('btn-restaurar-demo').addEventListener('click', async () => {
    if (!window.confirm('¿Restaurar los Módulos 1, 3 y 4 y alarmas a su configuración inicial (base 25)?')) {
      return;
    }
    try {
      const resp = await apiFetch('/api/pacientes/restaurar-demo', { method: 'POST' });
      showToast(resp.mensaje, 'success');
      setSectionFeedback('censo-feedback', resp.mensaje, 'success');
      await Promise.all([
        cargarModulosYCenso(),
        cargarAlarmas(),
        cargarUsuarios(),
        cargarRegimenes3FN()
      ]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Socket.IO sincronizacion entre multiples PCs clinicos en la red local
  const wsPill = document.getElementById('ws-status-pill');
  const wsText = document.getElementById('ws-status-text');

  if (typeof window.io === 'function') {
    const socket = window.io({ auth: { token } });

    socket.on('connect', () => {
      wsPill.classList.remove('topbar__live--offline');
      wsText.textContent = 'EN VIVO';
    });

    socket.on('disconnect', () => {
      wsPill.classList.add('topbar__live--offline');
      wsText.textContent = 'RECONECTANDO';
    });

    socket.on('actualizacion_minuta', () => {
      if (state.editingPacienteId === null) {
        cargarModulosYCenso();
      }
    });

    socket.on('alerta_global', (alertaPayload) => {
      if (!alertaPayload) return;
      if (alertaPayload.tipo === 'MANUAL' || alertaPayload.tipo === 'ALARMA_HORARIA') {
        window.CapredenaAlerts.showCentralAlert(alertaPayload);
      }
    });
  }

  prepararNuevaAlarma();
  prepararNuevoUsuario();
  prepararNuevoRegimen();
  Promise.all([
    cargarModulosYCenso(),
    cargarAlarmas(),
    cargarUsuarios(),
    cargarRegimenes3FN()
  ]);
})();
