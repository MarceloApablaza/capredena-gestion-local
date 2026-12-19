/**
 * @file server.js
 * @description Servidor Local en Red (LAN) para el Sistema de Trazabilidad Dietoterapeutica
 * y Alertas Clinicas CAPREDENA Limache (Modulos 1, 3 y 4).
 * Ejecuta localmente sobre 0.0.0.0 para que cualquier PC de la red local del centro
 * acceda con su usuario via navegador, sincronizando carruseles y alertas con Socket.IO
 * y disparando alarmas programadas en hora oficial de Chile (America/Santiago).
 */

const http = require('http');
const path = require('path');
const express = require('express');
const compression = require('compression');
const { Server: SocketIOServer } = require('socket.io');
const swaggerUi = require('swagger-ui-express');
const jwt = require('jsonwebtoken');

const env = require('./config/env');
const { getNetworkInfo, generateLanLauncherHtml } = require('./config/network');
const swaggerSpec = require('./config/swagger');
const { ensureSeedData } = require('./database/seed');
const AlertaModel = require('./models/AlertaModel');
const CocinaModel = require('./models/CocinaModel');
const TiempoComidaModel = require('./models/TiempoComidaModel');
const {
  helmetMiddleware,
  corsMiddleware,
  socketCorsOptionsDelegate,
  apiRateLimiter
} = require('./middlewares/securityMiddleware');
const { errorHandler } = require('./middlewares/errorHandler');

const authRoutes = require('./routes/authRoutes');
const pacienteRoutes = require('./routes/pacienteRoutes');
const moduloRoutes = require('./routes/moduloRoutes');
const alertaRoutes = require('./routes/alertaRoutes');
const tiempoComidaRoutes = require('./routes/tiempoComidaRoutes');
const usuarioRoutes = require('./routes/usuarioRoutes');
const regimenRoutes = require('./routes/regimenRoutes');
const cocinaRoutes = require('./routes/cocinaRoutes');
const historialRoutes = require('./routes/historialRoutes');

// 1. Inicializacion de base de datos local SQLite, poblado inicial y tiempos de comida
ensureSeedData(true);
TiempoComidaModel.ensureTiemposYDatosPacientes();

// 2. Servidor HTTP + Express + Socket.IO en red local
const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: socketCorsOptionsDelegate,
  pingInterval: 10000,
  pingTimeout: 5000
});

io.use((socket, next) => {
  const token =
    socket.handshake.auth && socket.handshake.auth.token
      ? socket.handshake.auth.token
      : null;

  if (!token) {
    return next(new Error('Token JWT requerido para conexión en tiempo real.'));
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    socket.user = decoded;
    return next();
  } catch (_err) {
    return next(new Error('Token JWT inválido o expirado en canal WebSocket.'));
  }
});

io.on('connection', (socket) => {
  const salaRol = socket.user && socket.user.rol ? `rol:${socket.user.rol}` : 'general';
  socket.join(salaRol);
});

app.set('io', io);

// 3. Programador automatico de Alarmas y Cambio de Tiempo de Comida (Hora Oficial Chile)
let ultimaClaveTiempoTv = TiempoComidaModel.obtenerTiemposActivosTV().clave_activa;

function revisarAlarmasProgramadas() {
  try {
    // 3A. Verificar cambio automatico de tiempo de comida segun rango horario Chile
    const tiempoActualTv = TiempoComidaModel.obtenerTiemposActivosTV();
    if (tiempoActualTv.clave_activa !== ultimaClaveTiempoTv) {
      ultimaClaveTiempoTv = tiempoActualTv.clave_activa;
      console.log(
        `[TIEMPO DE COMIDA CHILE ${tiempoActualTv.hora_chile}] Cambio automático en TV -> ${tiempoActualTv.etiqueta} (${tiempoActualTv.rango_horario})`
      );
      io.emit('actualizacion_minuta', {
        emitido_en: new Date().toISOString(),
        autor: 'Horario Chile',
        evento: null,
        dashboard: CocinaModel.getDashboardData()
      });
    }

    // 3B. Verificar alarmas programadas por hora Chile
    const disparadas = AlertaModel.procesarAlarmasPendientesChile();
    if (disparadas.length === 0) return;

    const horaChile = AlertaModel.getAhoraChile().horaCompleta;
    const dashboardActualizado = CocinaModel.getDashboardData();

    disparadas.forEach((al) => {
      console.log(
        `[ALARMA CHILE ${al.hora_chile}] Disparada: "${al.titulo}" -> difundida a todas las pantallas.`
      );
      io.emit('alerta_global', {
        tipo: 'ALARMA_HORARIA',
        categoria: `ALARMA HORARIA (${al.hora_chile} HRS CHILE)`,
        titulo: al.titulo,
        subtitulo: `Alarma programada • ${al.hora_chile} hrs (Hora Oficial de Chile)`,
        mensaje: al.mensaje || 'Recordatorio programado por Nutricionista.',
        autor: al.autor || 'Nutricionista',
        hora_chile: horaChile
      });
    });

    io.emit('actualizacion_minuta', {
      emitido_en: new Date().toISOString(),
      autor: 'Alarma Programada Chile',
      evento: null,
      dashboard: dashboardActualizado
    });
  } catch (err) {
    console.error('[ERROR PROGRAMADOR ALARMAS]', err.message);
  }
}

const alarmInterval = setInterval(revisarAlarmasProgramadas, 5000);
if (typeof alarmInterval.unref === 'function') {
  alarmInterval.unref();
}

// 4. Middlewares globales adaptados a Red Local (LAN)
app.disable('x-powered-by');
app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(compression());
app.use(express.json({ limit: '64kb' }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

// 5. Documentacion OpenAPI y endpoints de estado / descubrimiento de red local
app.use(
  '/api/docs',
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customSiteTitle: 'API Local - CAPREDENA Limache'
  })
);
app.get('/api/docs.json', (_req, res) => res.status(200).json(swaggerSpec));

app.get('/api/health', (_req, res) => {
  return res.status(200).json({
    ok: true,
    status: 'UP',
    modo: 'RED_LOCAL_LAN',
    hora_chile: AlertaModel.getAhoraChile()
  });
});

app.get('/api/red', (_req, res) => {
  return res.status(200).json({
    ok: true,
    ...getNetworkInfo(env.PORT)
  });
});

// 6. Endpoints RESTful
app.use('/api', apiRateLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/pacientes', pacienteRoutes);
app.use('/api/modulos', moduloRoutes);
app.use('/api/alertas', alertaRoutes);
app.use('/api/tiempos-comida', tiempoComidaRoutes);
app.use('/api/usuarios', usuarioRoutes);
app.use('/api/regimenes', regimenRoutes);
app.use('/api/cocina', cocinaRoutes);
app.use('/api/historial', historialRoutes);

app.use('/api/*', (_req, res) => {
  return res.status(404).json({
    ok: false,
    error: '404 Not Found: El endpoint solicitado no existe.'
  });
});

// 7. Archivos estaticos del frontend (100% local sin internet requerido)
const publicDir = path.join(__dirname, 'public');
app.get('/', (_req, res) => {
  res.sendFile(path.join(publicDir, 'login.html'));
});
app.use(express.static(publicDir));

// 8. Manejador centralizado de errores
app.use(errorHandler);

if (require.main === module) {
  server.listen(env.PORT, '0.0.0.0', () => {
    const netInfo = generateLanLauncherHtml(__dirname, env.PORT);
    console.log('========================================================================');
    console.log(' SISTEMA DIETOTERAPEUTICO CAPREDENA LIMACHE — MODO RED LOCAL (LAN)');
    console.log('========================================================================');
    console.log(` Acceso en este PC       : ${netInfo.url_local}`);
    if (netInfo.urls_acceso.length > 0) {
      netInfo.urls_acceso.forEach((u, idx) => {
        console.log(` Acceso otros PCs (LAN ${idx + 1}): ${u}`);
      });
    }
    console.log(` Acceso por nombre de PC : ${netInfo.url_hostname}`);
    console.log(' Acceso directo carpeta  : ABRIR_SISTEMA_DESDE_RED.html (actualizado)');
    console.log(` Reloj Alarmas Chile     : ${AlertaModel.getAhoraChile().horaCompleta} (America/Santiago)`);
    console.log(' Estado WebSockets       : EN VIVO (alertas y carruseles sincronizados)');
    console.log('========================================================================');
  });
}

module.exports = { app, server, io, revisarAlarmasProgramadas };
