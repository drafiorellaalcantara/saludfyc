/**
 * Somos Salud FyC — Controlador de Acceso (Login Intranet)
 * Valida credenciales contra data/usuarios.csv y redirige a gestion-ns1.html
 */

(() => {
  const SESSION_KEY = 'saludfyc_session_user_v1';
  const FILE_WIN_PREFIX = 'SALUDFYC_SESSION::';
  const TARGET_PAGE = './gestion-ns1.html';

  const $ = (id) => document.getElementById(id);

  function getActiveSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignorar si el navegador restringe sessionStorage
    }
    if (window.location.protocol === 'file:' && typeof window.name === 'string' && window.name.startsWith(FILE_WIN_PREFIX)) {
      try {
        return JSON.parse(window.name.slice(FILE_WIN_PREFIX.length));
      } catch {
        return null;
      }
    }
    return null;
  }

  function saveSession(user) {
    const serialized = JSON.stringify(user);
    try {
      sessionStorage.setItem(SESSION_KEY, serialized);
    } catch {
      // Respaldo para file://
    }
    if (window.location.protocol === 'file:') {
      window.name = FILE_WIN_PREFIX + serialized;
    }
  }

  function handleLoginSubmit(e) {
    e.preventDefault();
    const errBox = $('loginError');
    errBox.hidden = true;

    const uInput = $('loginUser').value.trim();
    const pInput = $('loginPass').value;

    if (!uInput || !pInput) {
      errBox.textContent = 'Ingresa tu usuario y contraseña.';
      errBox.hidden = false;
      return;
    }

    const usuarios = SaludStorage.getState().usuarios;
    const found = usuarios.find(
      (u) =>
        String(u.usuario || '').trim().toLowerCase() === uInput.toLowerCase() &&
        String(u.contrasena || '') === pInput
    );

    if (!found) {
      errBox.textContent = 'Usuario o contraseña incorrectos. Verifica las credenciales en data/usuarios.csv.';
      errBox.hidden = false;
      return;
    }

    if (String(found.activo || 'SI').trim().toUpperCase() !== 'SI') {
      errBox.textContent = 'Esta cuenta de usuario se encuentra inactiva.';
      errBox.hidden = false;
      return;
    }

    saveSession({
      usuario: found.usuario,
      nombre_completo: found.nombre_completo,
      rol: found.rol,
    });

    window.location.href = TARGET_PAGE;
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (getActiveSession()) {
      window.location.replace(TARGET_PAGE);
      return;
    }

    $('loginForm').addEventListener('submit', handleLoginSubmit);
    await SaludStorage.init();

    const info = $('loginSourceInfo');
    if (info) {
      info.textContent = `Origen: ${SaludStorage.getState().sourceMode}`;
    }
    $('loginUser').focus();
  });
})();
