/**
 * @file config/network.js
 * @description Detecta automaticamente las direcciones IPv4 de la red local (LAN)
 * del equipo anfitrion y actualiza el archivo de acceso directo compartido
 * (ABRIR_SISTEMA_DESDE_RED.html) para que cualquier nutricionista del centro
 * pueda abrir el sistema desde la carpeta compartida en red.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * Clasifica prioridad de una IPv4 LAN para preferir 192.168.x.x / 10.x.x.x / 172.16-31.x.x
 * sobre interfaces virtuales secundarias.
 * @param {string} ip Direccion IPv4.
 * @param {string} ifaceName Nombre del adaptador de red.
 * @returns {number} Puntaje menor = mayor prioridad.
 */
function scoreLanInterface(ip, ifaceName) {
  const lower = String(ifaceName || '').toLowerCase();
  const isVirtual =
    lower.includes('virtual') ||
    lower.includes('vmware') ||
    lower.includes('vbox') ||
    lower.includes('wsl') ||
    lower.includes('docker') ||
    lower.includes('hyper-v') ||
    lower.includes('vethernet');

  let score = isVirtual ? 50 : 0;
  if (ip.startsWith('192.168.')) score += 1;
  else if (ip.startsWith('10.')) score += 2;
  else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) score += 3;
  else score += 10;

  return score;
}

/**
 * Obtiene la informacion de acceso local y en red LAN del servidor.
 * @param {number} port Puerto HTTP de escucha.
 * @returns {Object} Metadatos de red local.
 */
function getNetworkInfo(port) {
  const interfaces = os.networkInterfaces();
  const candidatos = [];

  for (const [nombre, direcciones] of Object.entries(interfaces)) {
    if (!Array.isArray(direcciones)) continue;
    for (const dir of direcciones) {
      const isIPv4 = dir.family === 'IPv4' || dir.family === 4;
      if (isIPv4 && !dir.internal && dir.address) {
        candidatos.push({
          interfaz: nombre,
          ip: dir.address,
          score: scoreLanInterface(dir.address, nombre)
        });
      }
    }
  }

  candidatos.sort((a, b) => a.score - b.score);
  const ipsLan = candidatos.map((c) => c.ip);
  const ipPrincipal = ipsLan[0] || '127.0.0.1';
  const hostname = os.hostname();

  const urlsAcceso = ipsLan.map((ip) => `http://${ip}:${port}`);
  const urlHostname = `http://${hostname}:${port}`;

  return {
    puerto: port,
    hostname,
    ip_principal: ipPrincipal,
    ips_lan: ipsLan,
    url_local: `http://localhost:${port}`,
    url_principal_red: `http://${ipPrincipal}:${port}`,
    url_hostname: urlHostname,
    urls_acceso: urlsAcceso
  };
}

/**
 * Genera/actualiza el archivo HTML de acceso rapido en la raiz de la carpeta compartida.
 * Al abrir este archivo desde cualquier PC de la red local del centro, redirige al servidor activo.
 * @param {string} projectRoot Ruta absoluta de la raiz del proyecto.
 * @param {number} port Puerto HTTP activo.
 * @returns {Object} Informacion de red utilizada.
 */
function generateLanLauncherHtml(projectRoot, port) {
  const netInfo = getNetworkInfo(port);
  const targetUrl = netInfo.url_principal_red;
  const linksHtml = [
    ...netInfo.urls_acceso,
    netInfo.url_hostname,
    netInfo.url_local
  ]
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .map(
      (url) =>
        `<a class="btn" href="${url}">${url}</a>`
    )
    .join('\n        ');

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="refresh" content="1;url=${targetUrl}" />
  <title>Abrir Sistema CAPREDENA Limache (Red Local)</title>
  <style>
    body {
      margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
      font-family: 'Segoe UI', system-ui, sans-serif;
      background: linear-gradient(135deg, #fdf2f8 0%, #f3e8ff 100%);
      color: #2e1042; padding: 1.5rem;
    }
    .card {
      background: #fff; border: 2px solid #d8b4fe; border-radius: 16px;
      padding: 2rem; max-width: 520px; width: 100%; text-align: center;
      box-shadow: 0 12px 32px rgba(124, 58, 237, 0.12);
    }
    h1 { margin: 0 0 0.5rem; font-size: 1.4rem; color: #7c3aed; }
    p { margin: 0.4rem 0 1rem; color: #6b4e7d; font-size: 0.95rem; }
    .links { display: flex; flex-direction: column; gap: 0.6rem; margin-top: 1rem; }
    .btn {
      display: block; padding: 0.75rem 1rem; border-radius: 10px; text-decoration: none;
      background: linear-gradient(90deg, #9333ea, #db2777); color: #fff; font-weight: 700;
    }
    .note { margin-top: 1.2rem; font-size: 0.82rem; color: #6b4e7d; }
  </style>
</head>
<body>
  <div class="card">
    <h1>CAPREDENA Limache &bull; Red Local</h1>
    <p>Conectando automaticamente al servidor local del centro...</p>
    <div class="links">
        ${linksHtml}
    </div>
    <p class="note">
      Equipo servidor: <strong>${netInfo.hostname}</strong> &bull; Puerto <strong>${port}</strong>.<br />
      Si no abre automaticamente, haga clic en el enlace superior o verifique que
      <strong>INICIAR_SERVIDOR_LOCAL.bat</strong> este abierto en el computador principal.
    </p>
  </div>
  <script>
    setTimeout(function () { window.location.href = "${targetUrl}"; }, 600);
  </script>
</body>
</html>
`;

  try {
    fs.writeFileSync(path.join(projectRoot, 'ABRIR_SISTEMA_DESDE_RED.html'), html, 'utf8');
  } catch (_err) {
    // Si el directorio fuera solo lectura en algun entorno, no interrumpe el arranque
  }

  return netInfo;
}

module.exports = {
  getNetworkInfo,
  generateLanLauncherHtml
};
