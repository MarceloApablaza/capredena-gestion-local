/**
 * @file public/js/login.js
 * @description Controlador del Portal de Acceso en Red Local (CAPREDENA Limache).
 */

(function initAuthPortal() {
  'use strict';

  const tabBtnLogin = document.getElementById('tab-btn-login');
  const tabBtnRecovery = document.getElementById('tab-btn-recovery');
  const formLogin = document.getElementById('form-login');
  const panelRecovery = document.getElementById('panel-recovery');
  const formSolicitarToken = document.getElementById('form-solicitar-token');
  const formRestablecerClave = document.getElementById('form-restablecer-clave');
  const feedbackBox = document.getElementById('auth-feedback');
  const lanBox = document.getElementById('login-lan-info');

  const inputLoginCorreo = document.getElementById('login-correo');
  const inputLoginPassword = document.getElementById('login-password');
  const inputRecCorreo = document.getElementById('rec-correo');
  const inputResToken = document.getElementById('res-token');
  const inputResPassword = document.getElementById('res-password');

  const btnDemoClinico = document.getElementById('demo-clinico');
  const btnDemoCocina = document.getElementById('demo-cocina');

  function mostrarFeedback(mensaje, tipo = 'violet') {
    feedbackBox.textContent = mensaje;
    feedbackBox.className = `form__notice form__notice--${tipo}`;
  }

  function cambiarModoVista(modo) {
    feedbackBox.className = 'form__notice u-hidden';
    if (modo === 'login') {
      formLogin.classList.remove('u-hidden');
      panelRecovery.classList.add('u-hidden');
      tabBtnLogin.classList.add('tabs__btn--active');
      tabBtnRecovery.classList.remove('tabs__btn--active');
      tabBtnLogin.setAttribute('aria-selected', 'true');
      tabBtnRecovery.setAttribute('aria-selected', 'false');
    } else {
      formLogin.classList.add('u-hidden');
      panelRecovery.classList.remove('u-hidden');
      tabBtnRecovery.classList.add('tabs__btn--active');
      tabBtnLogin.classList.remove('tabs__btn--active');
      tabBtnRecovery.setAttribute('aria-selected', 'true');
      tabBtnLogin.setAttribute('aria-selected', 'false');
      if (inputLoginCorreo.value && !inputRecCorreo.value) {
        inputRecCorreo.value = inputLoginCorreo.value;
      }
    }
  }

  function guardarSesion(token, usuario) {
    const payloadStr = JSON.stringify(usuario);
    sessionStorage.setItem('capredena_jwt', token);
    sessionStorage.setItem('capredena_user', payloadStr);
    localStorage.setItem('capredena_jwt', token);
    localStorage.setItem('capredena_user', payloadStr);
  }

  // Mostrar URL de red local para compartir con otros PCs del centro
  fetch('/api/red')
    .then((r) => r.json())
    .then((net) => {
      if (!net || !net.ok) return;
      lanBox.textContent = '';
      const strong = document.createElement('strong');
      strong.textContent = 'Dirección para otros PCs del centro: ';
      const urlSpan = document.createElement('span');
      urlSpan.textContent = net.url_principal_red || window.location.origin;
      const sub = document.createElement('div');
      sub.style.marginTop = '0.2rem';
      sub.style.color = '#6b4e7d';
      sub.textContent = `Servidor local: ${net.hostname} • Puerto ${net.puerto}`;
      lanBox.appendChild(strong);
      lanBox.appendChild(urlSpan);
      lanBox.appendChild(sub);
    })
    .catch(() => {
      lanBox.textContent = `Acceso activo en red local: ${window.location.origin}`;
    });

  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('motivo') === 'inactividad') {
    mostrarFeedback(
      'Por seguridad clínica, su sesión se cerró automáticamente por inactividad.',
      'danger'
    );
  }

  tabBtnLogin.addEventListener('click', () => cambiarModoVista('login'));
  tabBtnRecovery.addEventListener('click', () => cambiarModoVista('recovery'));

  btnDemoClinico.addEventListener('click', () => {
    cambiarModoVista('login');
    inputLoginCorreo.value = 'nutricion.clinica@capredena.gob.cl';
    inputLoginPassword.value = 'Clinica2026!';
    mostrarFeedback(
      'Perfil Nutricionista cargado. Pulse "Ingresar al Sistema".',
      'violet'
    );
  });

  btnDemoCocina.addEventListener('click', () => {
    cambiarModoVista('login');
    inputLoginCorreo.value = 'produccion.cocina@capredena.gob.cl';
    inputLoginPassword.value = 'Cocina2026!';
    mostrarFeedback(
      'Perfil Producción cargado. Pulse "Ingresar al Sistema".',
      'pink'
    );
  });

  formLogin.addEventListener('submit', async (event) => {
    event.preventDefault();
    const correo = inputLoginCorreo.value.trim();
    const password = inputLoginPassword.value;

    if (!correo || !password) {
      mostrarFeedback('Complete su correo institucional y contraseña.', 'danger');
      return;
    }

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo_institucional: correo, password })
      });

      const data = await response.json();
      if (!response.ok || !data.ok) {
        mostrarFeedback(data.error || 'No fue posible iniciar sesión.', 'danger');
        return;
      }

      guardarSesion(data.token, data.usuario);
      window.location.href =
        data.redirect_to ||
        (data.usuario.rol === 'CLINICO' ? '/clinico.html' : '/cocina.html');
    } catch (_err) {
      mostrarFeedback('Error de conexión con el servidor local.', 'danger');
    }
  });

  formSolicitarToken.addEventListener('submit', async (event) => {
    event.preventDefault();
    const correo = inputRecCorreo.value.trim();
    if (!correo) {
      mostrarFeedback('Ingrese su correo institucional para generar el token.', 'danger');
      return;
    }

    try {
      const response = await fetch('/api/auth/recuperar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo_institucional: correo })
      });

      const data = await response.json();
      if (!response.ok || !data.ok) {
        mostrarFeedback(data.error || 'Error al generar el token de recuperación.', 'danger');
        return;
      }

      if (data.dev_token_preview) {
        inputResToken.value = data.dev_token_preview;
        mostrarFeedback(
          `${data.mensaje} Código temporal: ${data.dev_token_preview}`,
          'success'
        );
      } else {
        mostrarFeedback(data.mensaje, 'success');
      }
    } catch (_err) {
      mostrarFeedback('No fue posible contactar al servidor local.', 'danger');
    }
  });

  formRestablecerClave.addEventListener('submit', async (event) => {
    event.preventDefault();
    const correo = inputRecCorreo.value.trim();
    const token = inputResToken.value.trim();
    const nuevaPassword = inputResPassword.value;

    if (!correo || !token || !nuevaPassword) {
      mostrarFeedback('Complete correo, token temporal y nueva contraseña.', 'danger');
      return;
    }

    try {
      const response = await fetch('/api/auth/restablecer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          correo_institucional: correo,
          token_recuperacion: token,
          nueva_password: nuevaPassword
        })
      });

      const data = await response.json();
      if (!response.ok || !data.ok) {
        mostrarFeedback(data.error || 'No se pudo restablecer la contraseña.', 'danger');
        return;
      }

      inputLoginCorreo.value = correo;
      inputLoginPassword.value = '';
      inputResToken.value = '';
      inputResPassword.value = '';
      cambiarModoVista('login');
      mostrarFeedback(data.mensaje, 'success');
    } catch (_err) {
      mostrarFeedback('Error de red al restablecer la contraseña.', 'danger');
    }
  });
})();
