/**
 * @file database/backup.js
 * @description Respaldo logico JSON integro de todas las tablas del sistema local
 * CAPREDENA Limache (excluyendo password_hash y tokens temporales).
 */

const fs = require('fs');
const path = require('path');
const { db } = require('../config/database');

function generarRespaldoJson3FN() {
  const fkActivo = db.pragma('foreign_keys', { simple: true }) === 1;

  const roles = db.prepare('SELECT id_rol, nombre_rol, descripcion_permisos FROM Roles ORDER BY id_rol ASC').all();
  const usuarios = db
    .prepare(
      `SELECT id_usuario, id_rol, nombre_completo, correo_institucional, fecha_creacion, estado_activo
       FROM Usuarios ORDER BY id_usuario ASC`
    )
    .all();
  const modulos = db
    .prepare('SELECT numero_modulo, nombre_modulo, capacidad_base, capacidad_maxima, descripcion FROM Modulos ORDER BY numero_modulo ASC')
    .all();
  const regimenes = db
    .prepare('SELECT id_regimen, nombre_regimen, restriccion_nutricional FROM Regimenes ORDER BY id_regimen ASC')
    .all();
  const consistencias_iddsi = db
    .prepare(
      `SELECT id_iddsi, nivel_iddsi, nombre_oficial, aplica_a_tipo, descripcion_clinica
       FROM Consistencias_IDDSI ORDER BY id_iddsi ASC`
    )
    .all();
  const pacientes = db
    .prepare(
      `SELECT id_paciente, codigo_ficha, nombre_paciente, numero_modulo, sala, numero_cama, id_regimen_actual,
              id_iddsi_solido, id_iddsi_liquido, observacion_alergias, estado_hospitalizado, ultima_actualizacion
       FROM Pacientes ORDER BY id_paciente ASC`
    )
    .all();
  const historial_minutas = db
    .prepare(
      `SELECT id_historial, id_paciente, id_usuario_autor, id_regimen_asignado,
              id_iddsi_solido_asignado, id_iddsi_liquido_asignado, tipo_movimiento,
              detalle_clinico, fecha_hora_registro
       FROM Historial_Minutas ORDER BY id_historial ASC`
    )
    .all();
  const alarmas_programadas = db
    .prepare(
      `SELECT id_alarma, titulo, mensaje, hora_chile, dias_semana, activa, ultimo_disparo_clave, id_usuario_autor, fecha_creacion
       FROM Alarmas_Programadas ORDER BY hora_chile ASC`
    )
    .all();
  const alertas_manuales = db
    .prepare(
      `SELECT id_alerta, tipo_alerta, titulo, mensaje, id_usuario_autor, fecha_hora_registro
       FROM Alertas_Manuales ORDER BY id_alerta DESC LIMIT 200`
    )
    .all();
  const tiempos_comida = db
    .prepare(
      `SELECT codigo_tiempo, nombre_tiempo, orden_visual, hora_inicio, hora_fin, activo, ultima_actualizacion
       FROM Tiempos_Comida ORDER BY orden_visual ASC`
    )
    .all();
  const pacientes_tiempos_comida = db
    .prepare(
      `SELECT id_paciente, codigo_tiempo, recibe, id_regimen, id_iddsi_solido, id_iddsi_liquido,
              detalle_preparacion, observacion, ultima_actualizacion
       FROM Pacientes_Tiempos_Comida ORDER BY id_paciente ASC, codigo_tiempo ASC`
    )
    .all();

  const totalRegistros =
    roles.length +
    usuarios.length +
    modulos.length +
    regimenes.length +
    consistencias_iddsi.length +
    pacientes.length +
    historial_minutas.length +
    alarmas_programadas.length +
    alertas_manuales.length +
    tiempos_comida.length +
    pacientes_tiempos_comida.length;

  return {
    metadatos: {
      sistema: 'Sistema Local en Red de Trazabilidad Dietoterapéutica CAPREDENA Limache',
      generado_en_utc: new Date().toISOString(),
      integridad_referencial_fk: fkActivo ? 'ON (PRAGMA foreign_keys = 1)' : 'OFF',
      total_registros_respaldados: totalRegistros,
      conteo_por_tabla: {
        Roles: roles.length,
        Usuarios: usuarios.length,
        Modulos: modulos.length,
        Regimenes: regimenes.length,
        Consistencias_IDDSI: consistencias_iddsi.length,
        Pacientes: pacientes.length,
        Historial_Minutas: historial_minutas.length,
        Alarmas_Programadas: alarmas_programadas.length,
        Alertas_Manuales: alertas_manuales.length,
        Tiempos_Comida: tiempos_comida.length,
        Pacientes_Tiempos_Comida: pacientes_tiempos_comida.length
      }
    },
    tablas: {
      Roles: roles,
      Usuarios: usuarios,
      Modulos: modulos,
      Regimenes: regimenes,
      Consistencias_IDDSI: consistencias_iddsi,
      Pacientes: pacientes,
      Historial_Minutas: historial_minutas,
      Alarmas_Programadas: alarmas_programadas,
      Alertas_Manuales: alertas_manuales,
      Tiempos_Comida: tiempos_comida,
      Pacientes_Tiempos_Comida: pacientes_tiempos_comida
    }
  };
}

if (require.main === module) {
  const snapshot = generarRespaldoJson3FN();
  const fechaTag = new Date().toISOString().slice(0, 10);
  const outDir = path.resolve(__dirname, 'backups');
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  const outFile = path.join(outDir, `respaldo_capredena_local_${fechaTag}.json`);
  fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(
    `[RESPALDO LOCAL] Snapshot generado en ${outFile} (${snapshot.metadatos.total_registros_respaldados} registros).`
  );
}

module.exports = {
  generarRespaldoJson3FN
};
