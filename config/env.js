/**
 * @file config/env.js
 * @description Centraliza la carga y validacion de las variables de entorno del
 * Sistema Local en Red (LAN) de Trazabilidad Dietoterapeutica CAPREDENA Limache.
 */

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const env = Object.freeze({
  PORT: parseInt(process.env.PORT || '3000', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',

  JWT_SECRET:
    process.env.JWT_SECRET ||
    'CAPREDENA_LIMACHE_LOCAL_2026_SECURE_CLINICAL_KEY_9f8a7b6c5d4e3f2a1b',

  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '12h',

  GRAMOS_ESPESANTE_POR_RACION: parseFloat(
    process.env.GRAMOS_ESPESANTE_POR_RACION || '2.4'
  ),

  SERVICIOS_HIDRATACION_DIARIOS: parseInt(
    process.env.SERVICIOS_HIDRATACION_DIARIOS || '4',
    10
  ),

  SQLITE_DB_PATH: path.resolve(
    __dirname,
    '..',
    process.env.SQLITE_DB_PATH || './database/capredena_local.sqlite'
  ),

  // Modulos clinicos reales del centro CAPREDENA Limache: Modulo 1, Modulo 3 y Modulo 4
  MODULOS_VALIDOS: [1, 3, 4],
  CAPACIDAD_BASE_MODULO: 25,

  // Zona horaria oficial de Chile (respeta horario de verano/invierno automaticamente)
  TIMEZONE_CHILE: process.env.TZ_CHILE || 'America/Santiago',

  SMTP_CONFIGURADO: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER)
});

module.exports = env;
