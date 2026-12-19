/**
 * @file models/AlertaModel.js
 * @description Gestiona:
 *  1) Alertas manuales emitidas por Produccion o Clinico (ej: "Lavarse manos")
 *  2) Alarmas programadas por hora oficial de Chile (America/Santiago) configuradas
 *     por el Nutricionista Clinico, incluyendo verificacion de disparo automatico.
 */

const { db, runInTransaction } = require('../config/database');
const env = require('../config/env');
const { AppError } = require('../middlewares/errorHandler');

const HORA_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Obtiene la fecha y hora oficial exacta en Chile (America/Santiago).
 * @param {Date} [refDate=new Date()] Fecha de referencia.
 * @returns {{ fecha: string, hora: string, horaCompleta: string, diaSemana: number, claveMinuto: string }}
 */
function getAhoraChile(refDate = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: env.TIMEZONE_CHILE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false
  }).formatToParts(refDate);

  const map = {};
  parts.forEach((p) => {
    map[p.type] = p.value;
  });

  const weekdayMap = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  const hour = map.hour === '24' ? '00' : map.hour;
  const fecha = `${map.year}-${map.month}-${map.day}`;
  const hora = `${hour}:${map.minute}`;
  const horaCompleta = `${hour}:${map.minute}:${map.second}`;

  return {
    fecha,
    hora,
    horaCompleta,
    diaSemana: weekdayMap[map.weekday] || 1,
    claveMinuto: `${fecha} ${hora}`
  };
}

function nowUtcSqlite() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function aplicaDiaSemana(diasStr, diaActual) {
  if (!diasStr || diasStr === 'TODOS') return true;
  const lista = String(diasStr)
    .split(',')
    .map((d) => Number(d.trim()))
    .filter((n) => Number.isInteger(n));
  return lista.includes(diaActual);
}

const stmtInsertAlertaManual = db.prepare(`
  INSERT INTO Alertas_Manuales (tipo_alerta, titulo, mensaje, id_usuario_autor, fecha_hora_registro)
  VALUES (?, ?, ?, ?, ?)
`);

const stmtAlertasManuales24h = db.prepare(`
  SELECT
    a.id_alerta,
    a.tipo_alerta,
    a.titulo,
    a.mensaje,
    a.fecha_hora_registro,
    u.nombre_completo AS profesional_autor,
    r.nombre_rol AS rol_autor
  FROM Alertas_Manuales a
  INNER JOIN Usuarios u ON u.id_usuario = a.id_usuario_autor
  INNER JOIN Roles r ON r.id_rol = u.id_rol
  WHERE a.fecha_hora_registro >= datetime('now', '-24 hours')
  ORDER BY a.fecha_hora_registro DESC, a.id_alerta DESC
  LIMIT 60
`);

const stmtListarAlarmas = db.prepare(`
  SELECT
    ap.id_alarma,
    ap.titulo,
    ap.mensaje,
    ap.hora_chile,
    ap.dias_semana,
    ap.activa,
    ap.ultimo_disparo_clave,
    ap.fecha_creacion,
    u.nombre_completo AS autor
  FROM Alarmas_Programadas ap
  INNER JOIN Usuarios u ON u.id_usuario = ap.id_usuario_autor
  ORDER BY ap.hora_chile ASC, ap.id_alarma ASC
`);

const stmtAlarmaById = db.prepare(`
  SELECT
    ap.id_alarma,
    ap.titulo,
    ap.mensaje,
    ap.hora_chile,
    ap.dias_semana,
    ap.activa,
    ap.ultimo_disparo_clave,
    ap.id_usuario_autor,
    u.nombre_completo AS autor
  FROM Alarmas_Programadas ap
  INNER JOIN Usuarios u ON u.id_usuario = ap.id_usuario_autor
  WHERE ap.id_alarma = ?
  LIMIT 1
`);

const stmtInsertAlarma = db.prepare(`
  INSERT INTO Alarmas_Programadas (titulo, mensaje, hora_chile, dias_semana, activa, id_usuario_autor)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const stmtUpdateAlarma = db.prepare(`
  UPDATE Alarmas_Programadas
  SET titulo = ?, mensaje = ?, hora_chile = ?, dias_semana = ?, activa = ?
  WHERE id_alarma = ?
`);

const stmtToggleAlarma = db.prepare(`
  UPDATE Alarmas_Programadas
  SET activa = ?
  WHERE id_alarma = ?
`);

const stmtDeleteAlarma = db.prepare(`
  DELETE FROM Alarmas_Programadas
  WHERE id_alarma = ?
`);

const stmtAlarmasActivasPorHora = db.prepare(`
  SELECT
    ap.id_alarma,
    ap.titulo,
    ap.mensaje,
    ap.hora_chile,
    ap.dias_semana,
    ap.ultimo_disparo_clave,
    ap.id_usuario_autor,
    u.nombre_completo AS autor
  FROM Alarmas_Programadas ap
  INNER JOIN Usuarios u ON u.id_usuario = ap.id_usuario_autor
  WHERE ap.activa = 1 AND ap.hora_chile = ?
`);

const stmtMarcarDisparoAlarma = db.prepare(`
  UPDATE Alarmas_Programadas
  SET ultimo_disparo_clave = ?
  WHERE id_alarma = ?
`);

const AlertaModel = {
  getAhoraChile,

  registrarAlertaManual({ tipo_alerta = 'MANUAL', titulo, mensaje = '', id_usuario_autor }) {
    const timestamp = nowUtcSqlite();
    const info = stmtInsertAlertaManual.run(
      tipo_alerta,
      titulo,
      mensaje,
      id_usuario_autor,
      timestamp
    );
    return {
      id_alerta: Number(info.lastInsertRowid),
      tipo_alerta,
      titulo,
      mensaje,
      fecha_hora_registro: timestamp
    };
  },

  listarAlertasManuales24h() {
    return stmtAlertasManuales24h.all();
  },

  listarAlarmas() {
    return stmtListarAlarmas.all();
  },

  getAlarmaById(idAlarma) {
    return stmtAlarmaById.get(idAlarma);
  },

  crearAlarma({ titulo, mensaje = '', hora_chile, dias_semana = 'TODOS', activa = 1, id_usuario_autor }) {
    if (!HORA_REGEX.test(hora_chile)) {
      throw new AppError('Formato de hora inválido. Use formato 24 horas HH:MM (ej: 08:00 o 14:30).', 400);
    }
    const info = stmtInsertAlarma.run(
      titulo,
      mensaje,
      hora_chile,
      dias_semana || 'TODOS',
      activa ? 1 : 0,
      id_usuario_autor
    );
    return stmtAlarmaById.get(Number(info.lastInsertRowid));
  },

  actualizarAlarma(idAlarma, { titulo, mensaje = '', hora_chile, dias_semana = 'TODOS', activa = 1 }) {
    const existente = stmtAlarmaById.get(idAlarma);
    if (!existente) {
      throw new AppError('La alarma programada indicada no existe.', 404);
    }
    if (!HORA_REGEX.test(hora_chile)) {
      throw new AppError('Formato de hora inválido. Use formato 24 horas HH:MM (ej: 08:00 o 14:30).', 400);
    }
    stmtUpdateAlarma.run(
      titulo,
      mensaje,
      hora_chile,
      dias_semana || 'TODOS',
      activa ? 1 : 0,
      idAlarma
    );
    return stmtAlarmaById.get(idAlarma);
  },

  toggleAlarma(idAlarma, activa) {
    const existente = stmtAlarmaById.get(idAlarma);
    if (!existente) {
      throw new AppError('La alarma programada indicada no existe.', 404);
    }
    stmtToggleAlarma.run(activa ? 1 : 0, idAlarma);
    return stmtAlarmaById.get(idAlarma);
  },

  eliminarAlarma(idAlarma) {
    const existente = stmtAlarmaById.get(idAlarma);
    if (!existente) {
      throw new AppError('La alarma programada indicada no existe.', 404);
    }
    stmtDeleteAlarma.run(idAlarma);
    return existente;
  },

  /**
   * Evalua que alarmas activas coinciden con el minuto actual en hora oficial de Chile
   * y aun no han sido disparadas en este minuto. Las marca y registra de forma atomica.
   * @returns {Array<Object>} Lista de alertas disparadas listas para difundir por Socket.IO.
   */
  procesarAlarmasPendientesChile() {
    const ahora = getAhoraChile();
    const candidatas = stmtAlarmasActivasPorHora.all(ahora.hora);
    if (candidatas.length === 0) return [];

    const disparadas = [];
    runInTransaction(() => {
      for (const al of candidatas) {
        if (!aplicaDiaSemana(al.dias_semana, ahora.diaSemana)) continue;
        if (al.ultimo_disparo_clave === ahora.claveMinuto) continue;

        stmtMarcarDisparoAlarma.run(ahora.claveMinuto, al.id_alarma);
        const registro = AlertaModel.registrarAlertaManual({
          tipo_alerta: 'ALARMA_HORARIA',
          titulo: al.titulo,
          mensaje: al.mensaje || `Alarma programada de las ${al.hora_chile} hrs (Hora Chile).`,
          id_usuario_autor: al.id_usuario_autor
        });

        disparadas.push({
          ...registro,
          id_alarma: al.id_alarma,
          hora_chile: al.hora_chile,
          autor: al.autor
        });
      }
    });

    return disparadas;
  },

  /**
   * Calcula cual es la proxima alarma programada activa en hora oficial de Chile.
   * @returns {Object|null}
   */
  obtenerProximaAlarma() {
    const ahora = getAhoraChile();
    const activas = stmtListarAlarmas
      .all()
      .filter((a) => a.activa === 1 && aplicaDiaSemana(a.dias_semana, ahora.diaSemana));

    if (activas.length === 0) return null;

    const futurasHoy = activas.filter((a) => a.hora_chile > ahora.hora);
    if (futurasHoy.length > 0) {
      return { ...futurasHoy[0], hoy: true };
    }
    return { ...activas[0], hoy: false };
  }
};

module.exports = AlertaModel;
