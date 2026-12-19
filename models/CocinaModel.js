/**
 * @file models/CocinaModel.js
 * @description Consolidado en tiempo real para la pantalla unica de 3 modulos
 * verticales en carrusel (Modulo 1, Modulo 3 y Modulo 4), KPIs nutricionales,
 * alertas 24h (clinicas + manuales + horarias) y proxima alarma programada en Chile.
 */

const { db } = require('../config/database');
const env = require('../config/env');
const ModuloModel = require('./ModuloModel');
const AlertaModel = require('./AlertaModel');
const TiempoComidaModel = require('./TiempoComidaModel');

const stmtKpisActivos = db.prepare(`
  SELECT
    COUNT(*) AS total_bandejas_activas,
    SUM(CASE WHEN sol.nivel_iddsi < 7 OR liq.nivel_iddsi > 0 THEN 1 ELSE 0 END) AS pacientes_disfagia,
    SUM(CASE WHEN liq.aplica_a_tipo = 'LIQUIDO' AND liq.nivel_iddsi = 2 THEN 1 ELSE 0 END) AS raciones_poco_espeso
  FROM Pacientes p
  INNER JOIN Consistencias_IDDSI sol ON sol.id_iddsi = p.id_iddsi_solido
  INNER JOIN Consistencias_IDDSI liq ON liq.id_iddsi = p.id_iddsi_liquido
  WHERE p.estado_hospitalizado = 1
`);

const stmtConteoNovedades24h = db.prepare(`
  SELECT
    (SELECT COUNT(*) FROM Historial_Minutas WHERE fecha_hora_registro >= datetime('now', '-24 hours')) +
    (SELECT COUNT(*) FROM Alertas_Manuales WHERE fecha_hora_registro >= datetime('now', '-24 hours')) AS total
`);

const stmtSerieRegimenes = db.prepare(`
  SELECT
    r.id_regimen,
    r.nombre_regimen,
    COUNT(p.id_paciente) AS cantidad
  FROM Regimenes r
  LEFT JOIN Pacientes p
    ON p.id_regimen_actual = r.id_regimen
   AND p.estado_hospitalizado = 1
  GROUP BY r.id_regimen, r.nombre_regimen
  ORDER BY cantidad DESC, r.nombre_regimen ASC
`);

const stmtSerieIddsiPorTipo = db.prepare(`
  SELECT
    c.id_iddsi,
    c.nivel_iddsi,
    c.nombre_oficial,
    c.aplica_a_tipo,
    COUNT(p.id_paciente) AS cantidad
  FROM Consistencias_IDDSI c
  LEFT JOIN Pacientes p
    ON (
      (c.aplica_a_tipo = 'SOLIDO' AND p.id_iddsi_solido = c.id_iddsi) OR
      (c.aplica_a_tipo = 'LIQUIDO' AND p.id_iddsi_liquido = c.id_iddsi)
    )
   AND p.estado_hospitalizado = 1
  WHERE c.aplica_a_tipo = ?
  GROUP BY c.id_iddsi, c.nivel_iddsi, c.nombre_oficial, c.aplica_a_tipo
  ORDER BY c.nivel_iddsi ASC
`);

const stmtAlertasClinicas24h = db.prepare(`
  SELECT
    h.id_historial,
    h.tipo_movimiento,
    h.detalle_clinico,
    h.fecha_hora_registro,
    p.id_paciente,
    p.codigo_ficha,
    p.nombre_paciente,
    p.numero_modulo,
    p.sala,
    p.numero_cama,
    p.observacion_alergias,
    r.nombre_regimen,
    sol.nivel_iddsi AS nivel_iddsi_solido,
    sol.nombre_oficial AS nombre_iddsi_solido,
    liq.nivel_iddsi AS nivel_iddsi_liquido,
    liq.nombre_oficial AS nombre_iddsi_liquido,
    u.nombre_completo AS profesional_autor
  FROM Historial_Minutas h
  INNER JOIN Pacientes p ON p.id_paciente = h.id_paciente
  INNER JOIN Regimenes r ON r.id_regimen = h.id_regimen_asignado
  INNER JOIN Consistencias_IDDSI sol ON sol.id_iddsi = h.id_iddsi_solido_asignado
  INNER JOIN Consistencias_IDDSI liq ON liq.id_iddsi = h.id_iddsi_liquido_asignado
  INNER JOIN Usuarios u ON u.id_usuario = h.id_usuario_autor
  WHERE h.fecha_hora_registro >= datetime('now', '-24 hours')
  ORDER BY h.fecha_hora_registro DESC, h.id_historial DESC
  LIMIT 60
`);

const stmtPacientesPorModulo = db.prepare(`
  SELECT
    p.id_paciente,
    p.codigo_ficha,
    p.nombre_paciente,
    p.numero_modulo,
    p.sala,
    p.numero_cama,
    p.id_regimen_actual,
    p.id_iddsi_solido,
    p.id_iddsi_liquido,
    p.observacion_alergias,
    p.ultima_actualizacion,
    r.nombre_regimen,
    sol.nivel_iddsi AS nivel_iddsi_solido,
    sol.nombre_oficial AS nombre_iddsi_solido,
    liq.nivel_iddsi AS nivel_iddsi_liquido,
    liq.nombre_oficial AS nombre_iddsi_liquido
  FROM Pacientes p
  INNER JOIN Regimenes r ON r.id_regimen = p.id_regimen_actual
  INNER JOIN Consistencias_IDDSI sol ON sol.id_iddsi = p.id_iddsi_solido
  INNER JOIN Consistencias_IDDSI liq ON liq.id_iddsi = p.id_iddsi_liquido
  WHERE p.estado_hospitalizado = 1
  ORDER BY p.numero_modulo ASC, p.numero_cama ASC
`);

const CocinaModel = {
  getDashboardData() {
    const rawKpis = stmtKpisActivos.get();
    const totalActivos = rawKpis.total_bandejas_activas || 0;
    const pacientesDisfagia = rawKpis.pacientes_disfagia || 0;
    const racionesPocoEspeso = rawKpis.raciones_poco_espeso || 0;
    const novedades24h = stmtConteoNovedades24h.get().total || 0;

    const porcentajeDisfagia =
      totalActivos > 0
        ? Number(((pacientesDisfagia / totalActivos) * 100).toFixed(1))
        : 0;

    const gramosEspesanteDiario = Number(
      (
        racionesPocoEspeso *
        env.GRAMOS_ESPESANTE_POR_RACION *
        env.SERVICIOS_HIDRATACION_DIARIOS
      ).toFixed(1)
    );

    const calcPct = (cant) =>
      totalActivos > 0 ? Number(((cant / totalActivos) * 100).toFixed(1)) : 0;

    const porRegimen = stmtSerieRegimenes.all().map((row) => ({
      ...row,
      porcentaje: calcPct(row.cantidad)
    }));

    const porIddsiSolido = stmtSerieIddsiPorTipo.all('SOLIDO').map((row) => ({
      ...row,
      porcentaje: calcPct(row.cantidad)
    }));

    const porIddsiLiquido = stmtSerieIddsiPorTipo.all('LIQUIDO').map((row) => ({
      ...row,
      porcentaje: calcPct(row.cantidad)
    }));

    const alertasClinicas = stmtAlertasClinicas24h.all().map((a) => ({
      origen: 'CLINICO',
      ...a
    }));
    const alertasManuales = AlertaModel.listarAlertasManuales24h().map((a) => ({
      origen: a.tipo_alerta,
      tipo_movimiento: a.tipo_alerta,
      id_alerta: a.id_alerta,
      titulo: a.titulo,
      detalle_clinico: a.mensaje,
      fecha_hora_registro: a.fecha_hora_registro,
      profesional_autor: a.profesional_autor
    }));

    const alertas24h = [...alertasClinicas, ...alertasManuales]
      .sort((a, b) => String(b.fecha_hora_registro).localeCompare(String(a.fecha_hora_registro)))
      .slice(0, 60);

    // Determinar tiempo(s) de comida activos en Hora Oficial de Chile
    const tiempoActivoTv = TiempoComidaModel.obtenerTiemposActivosTV();

    // Agrupar pacientes activos por los 3 modulos reales con datos del tiempo de comida activo
    const porModuloMap = new Map();

    if (tiempoActivoTv.modo_par) {
      // Modo exclusivo a la par: Hidratacion + Colacion AM lado a lado por paciente
      const listaHid = TiempoComidaModel.obtenerPacientesPorTiempo('HIDRATACION');
      const listaCol = TiempoComidaModel.obtenerPacientesPorTiempo('COLACION_AM');
      const mapCol = new Map(listaCol.map((p) => [p.id_paciente, p]));

      listaHid.forEach((pHid) => {
        const pCol = mapCol.get(pHid.id_paciente) || null;
        const recibeHid = pHid.recibe === 1;
        const recibeCol = pCol ? pCol.recibe === 1 : false;
        if (!recibeHid && !recibeCol) return;

        if (!porModuloMap.has(pHid.numero_modulo)) porModuloMap.set(pHid.numero_modulo, []);
        porModuloMap.get(pHid.numero_modulo).push({
          id_paciente: pHid.id_paciente,
          codigo_ficha: pHid.codigo_ficha,
          nombre_paciente: pHid.nombre_paciente,
          numero_modulo: pHid.numero_modulo,
          sala: pHid.sala,
          numero_cama: pHid.numero_cama,
          modo_par: true,
          hidratacion: {
            recibe: recibeHid,
            nombre_regimen: pHid.nombre_regimen,
            detalle_preparacion: pHid.detalle_preparacion,
            nivel_iddsi_solido: pHid.nivel_iddsi_solido,
            nombre_iddsi_solido: pHid.nombre_iddsi_solido,
            nivel_iddsi_liquido: pHid.nivel_iddsi_liquido,
            nombre_iddsi_liquido: pHid.nombre_iddsi_liquido,
            observacion: pHid.observacion_alergias
          },
          colacion_am: pCol
            ? {
                recibe: recibeCol,
                nombre_regimen: pCol.nombre_regimen,
                detalle_preparacion: pCol.detalle_preparacion,
                nivel_iddsi_solido: pCol.nivel_iddsi_solido,
                nombre_iddsi_solido: pCol.nombre_iddsi_solido,
                nivel_iddsi_liquido: pCol.nivel_iddsi_liquido,
                nombre_iddsi_liquido: pCol.nombre_iddsi_liquido,
                observacion: pCol.observacion_alergias
              }
            : null
        });
      });
    } else {
      const codActivo = tiempoActivoTv.codigos_activos[0] || 'DESAYUNO';
      const listaTiempo = TiempoComidaModel.obtenerPacientesPorTiempo(codActivo);
      listaTiempo.forEach((p) => {
        if (p.recibe !== 1) return;
        if (!porModuloMap.has(p.numero_modulo)) porModuloMap.set(p.numero_modulo, []);
        porModuloMap.get(p.numero_modulo).push({
          ...p,
          modo_par: false,
          requiere_alerta_disfagia: p.nivel_iddsi_solido < 7 || p.nivel_iddsi_liquido > 0
        });
      });
    }

    // Ordenar cada modulo por Sala (natural) y luego por cupo interno
    for (const [, arr] of porModuloMap.entries()) {
      arr.sort((a, b) => {
        const cmpSala = String(a.sala || '').localeCompare(String(b.sala || ''), 'es', {
          numeric: true,
          sensitivity: 'base'
        });
        if (cmpSala !== 0) return cmpSala;
        return a.numero_cama - b.numero_cama;
      });
    }

    const modulosMeta = ModuloModel.listarModulos();
    const modulos = modulosMeta.map((m) => ({
      numero_modulo: m.numero_modulo,
      nombre_modulo: m.nombre_modulo,
      capacidad_base: m.capacidad_base,
      capacidad_maxima: m.capacidad_maxima,
      descripcion: m.descripcion,
      camas_ocupadas: m.ocupados,
      camas_libres: m.camas_libres,
      camas_libres_lista: m.camas_libres_lista,
      pacientes_disfagia: m.pacientes_disfagia,
      pacientes: porModuloMap.get(m.numero_modulo) || []
    }));

    return {
      generado_en: new Date().toISOString(),
      hora_chile: AlertaModel.getAhoraChile(),
      tiempo_activo_tv: tiempoActivoTv,
      proxima_alarma: AlertaModel.obtenerProximaAlarma(),
      kpis: {
        total_bandejas_activas: totalActivos,
        pacientes_disfagia: pacientesDisfagia,
        porcentaje_disfagia: porcentajeDisfagia,
        raciones_liquido_poco_espeso: racionesPocoEspeso,
        gramos_espesante_por_racion: env.GRAMOS_ESPESANTE_POR_RACION,
        servicios_diarios: env.SERVICIOS_HIDRATACION_DIARIOS,
        gramos_espesante_diario: gramosEspesanteDiario,
        novedades_24h: novedades24h
      },
      series: {
        por_regimen: porRegimen,
        por_iddsi_solido: porIddsiSolido,
        por_iddsi_liquido: porIddsiLiquido
      },
      alertas_24h: alertas24h,
      modulos
    };
  }
};

module.exports = CocinaModel;
