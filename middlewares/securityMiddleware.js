/**
 * @file middlewares/securityMiddleware.js
 * @description Controles de seguridad OWASP adaptados para ejecucion en Red Local (LAN)
 * via HTTP sin bloqueos HTTPS/HSTS sobre direcciones IP privadas (192.168.x.x / 10.x.x.x).
 */

const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'", 'ws:', 'wss:', 'http:', 'https:'],
      fontSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: null
    }
  },
  hsts: false,
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  originAgentCluster: false
});

/**
 * Determina si un origen pertenece a la red local privada (localhost, RFC1918 o .local).
 * @param {string} origin Cabecera HTTP Origin.
 * @returns {boolean} True si corresponde a la red local institucional.
 */
function isPrivateLanOrigin(origin) {
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      !host.includes('.') // Hostnames NetBIOS / Windows LAN (ej: http://PC-NUTRICION:3000)
    ) {
      return true;
    }
    if (host.startsWith('192.168.') || host.startsWith('10.')) return true;
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return true;
    return false;
  } catch (_err) {
    return false;
  }
}

function createCorsOptionsDelegate(methods) {
  return (req, callback) => {
    const origin = req.headers.origin;
    const rawHost = req.headers['x-forwarded-host'] || req.headers.host || '';
    const host = String(rawHost).split(',')[0].trim();
    const isSameOrigin =
      Boolean(origin && host) &&
      (origin === `http://${host}` || origin === `https://${host}`);

    if (!origin || isSameOrigin || isPrivateLanOrigin(origin)) {
      return callback(null, {
        origin: true,
        methods,
        allowedHeaders: ['Content-Type', 'Authorization'],
        maxAge: 600
      });
    }

    const corsError = new Error('Origen no autorizado por la política de red local.');
    corsError.statusCode = 403;
    return callback(corsError, { origin: false });
  };
}

const corsMiddleware = cors(
  createCorsOptionsDelegate(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
);
const socketCorsOptionsDelegate = createCorsOptionsDelegate(['GET', 'POST']);

const loginRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error: 'Demasiados intentos de inicio de sesión. Espere unos segundos antes de reintentar.'
  }
});

const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    error: 'Límite temporal de solicitudes excedido. Intente nuevamente en unos segundos.'
  }
});

function sanitizeText(rawValue, maxLength = 255) {
  if (rawValue === null || rawValue === undefined) {
    return '';
  }
  const clean = String(rawValue)
    .trim()
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  return clean.slice(0, maxLength);
}

function parsePositiveInt(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

module.exports = {
  helmetMiddleware,
  corsMiddleware,
  socketCorsOptionsDelegate,
  loginRateLimiter,
  apiRateLimiter,
  sanitizeText,
  parsePositiveInt
};
