/**
 * Somos Salud FyC — Controlador de la Intranet
 * Módulos: Login CSV, Resumen (3.e), Pacientes (3.a), Pruebas NS1 (3.b),
 * Resultados (3.c), Constancia PDF (3.d), Búsqueda (3.f) y Gestión Excel/CSV.
 */

(() => {
  const SESSION_KEY = 'saludfyc_session_user_v1';
  const FILE_WIN_PREFIX = 'SALUDFYC_SESSION::';
  const LOGIN_PAGE = './intranet.html';

  let currentUser = null;
  let currentPdfBundle = null;
  let lastFilteredPruebas = null;

  const $ = (id) => document.getElementById(id);

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    const container = $('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 250ms ease';
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  /* ========================================================================
     SESIÓN ACTIVA (REDIRIGE A intranet.html SI NO ESTÁ AUTENTICADO)
     ======================================================================== */

  function restoreSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignorar si sessionStorage no está disponible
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

  function clearSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignorar
    }
    if (typeof window.name === 'string' && window.name.startsWith(FILE_WIN_PREFIX)) {
      window.name = '';
    }
  }

  function isAdmin(user) {
    return String(user?.rol || '').trim().toLowerCase() === 'administrador';
  }

  function enterApp(user) {
    currentUser = user;
    const admin = isAdmin(user);
    $('currentUserChip').textContent = `${user.nombre_completo} (${user.rol || user.usuario})`;

    const adminNav = $('adminNavGroup');
    const tabDatos = $('tab-datos');
    if (adminNav) adminNav.hidden = !admin;
    if (tabDatos) tabDatos.hidden = !admin;

    updateStoragePill();
    resetPruebaForm();
    resetResultadoForm();
    if (admin) {
      loadGitHubConfigUI();
    }
    renderAll();
  }

  function exitApp() {
    currentUser = null;
    clearSession();
    window.location.replace(LOGIN_PAGE);
  }

  function updateStoragePill() {
    const st = SaludStorage.getState();
    $('storageModePill').textContent = st.sourceMode;
  }

  /* ========================================================================
     NAVEGACIÓN ENTRE TABS
     ======================================================================== */

  function switchTab(tabName) {
    if (tabName === 'datos' && !isAdmin(currentUser)) {
      return;
    }
    document.querySelectorAll('#intranetNav .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });
    if (tabName === 'busqueda') {
      renderBusqueda();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ========================================================================
     UTILIDADES DE RELACIÓN DE DATOS
     ======================================================================== */

  function getMaps() {
    const st = SaludStorage.getState();
    return {
      pacMap: new Map(st.pacientes.map((p) => [p.id_paciente, p])),
      pruMap: new Map(st.pruebas.map((pr) => [pr.id_prueba, pr])),
      resByPrueba: new Map(st.resultados.map((r) => [r.id_prueba, r])),
    };
  }

  function formatAuditCell(rec) {
    const reg = `${esc(rec.usuario_registro || '—')} · ${esc(SaludStorage.formatDateDisplay(rec.fecha_registro))}`;
    const modChanged =
      rec.fecha_modificacion &&
      (rec.fecha_modificacion !== rec.fecha_registro || rec.usuario_modificacion !== rec.usuario_registro);
    const mod = modChanged
      ? `<span class="cell-sub">Mod: ${esc(rec.usuario_modificacion || '—')} · ${esc(SaludStorage.formatDateDisplay(rec.fecha_modificacion))}</span>`
      : `<span class="cell-sub">Sin modificaciones</span>`;
    return `<div><span class="cell-sub" style="color:var(--slate-700);">Reg: ${reg}</span>${mod}</div>`;
  }

  function renderResultBadge(resultado) {
    if (!resultado || !resultado.resultado) {
      return '<span class="badge badge-pending">Pendiente</span>';
    }
    if (resultado.resultado.toLowerCase() === 'positivo') {
      return '<span class="badge badge-positive">POSITIVO</span>';
    }
    return '<span class="badge badge-negative">NEGATIVO</span>';
  }

  /* ========================================================================
     3.a REGISTRO DE PACIENTES
     ======================================================================== */

  function resetPacienteForm() {
    $('pacienteForm').reset();
    $('pacId').value = '';
    $('pacTipoDoc').value = 'DNI';
    $('pacienteFormModeBadge').textContent = 'Nuevo registro';
    $('pacienteFormModeBadge').className = 'badge badge-info';
    $('btnGuardarPaciente').textContent = 'Guardar Paciente';
    $('pacAuditBanner').hidden = true;
  }

  function editPaciente(id) {
    const pac = SaludStorage.getState().pacientes.find((p) => p.id_paciente === id);
    if (!pac) return;
    $('pacId').value = pac.id_paciente;
    $('pacNombre').value = pac.apellidos_nombres || '';
    $('pacTipoDoc').value = pac.tipo_documento || 'DNI';
    $('pacDocumento').value = pac.documento || '';
    $('pacEdad').value = pac.edad || '';
    $('pacSexo').value = pac.sexo || '';
    $('pacTelefono').value = pac.telefono || '';
    $('pacCorreo').value = pac.correo || '';

    $('pacienteFormModeBadge').textContent = `Editando ${pac.id_paciente}`;
    $('pacienteFormModeBadge').className = 'badge badge-pending';
    $('btnGuardarPaciente').textContent = 'Actualizar Paciente';

    const banner = $('pacAuditBanner');
    banner.innerHTML = `
      <span><strong>Registrado por:</strong> ${esc(pac.usuario_registro)} (${esc(SaludStorage.formatDateDisplay(pac.fecha_registro))})</span>
      <span><strong>Última modificación:</strong> ${esc(pac.usuario_modificacion)} (${esc(SaludStorage.formatDateDisplay(pac.fecha_modificacion))})</span>
    `;
    banner.hidden = false;
    switchTab('pacientes');
  }

  function notifySaveResult(baseMsg, saveRes) {
    if (saveRes && saveRes.githubError) {
      showToast(`${baseMsg} (Guardado local; error al sincronizar con GitHub: ${saveRes.githubError})`, 'error');
      return;
    }
    if (saveRes && saveRes.githubSynced) {
      showToast(`${baseMsg} Sincronizado en línea con GitHub.`, 'success');
      return;
    }
    if (saveRes && saveRes.folderSynced) {
      showToast(`${baseMsg} Guardado en carpeta local.`, 'success');
      return;
    }
    showToast(baseMsg, 'success');
  }

  async function handlePacienteSubmit(e) {
    e.preventDefault();
    const st = SaludStorage.getState();

    const id = $('pacId').value.trim();
    const apellidos_nombres = $('pacNombre').value.trim();
    const tipo_documento = $('pacTipoDoc').value;
    const documento = $('pacDocumento').value.trim();
    const edad = $('pacEdad').value.trim();
    const sexo = $('pacSexo').value;
    const telefono = $('pacTelefono').value.trim();
    const correo = $('pacCorreo').value.trim();

    if (!apellidos_nombres || !documento || !edad || !sexo || !telefono) {
      showToast('Completa todos los campos obligatorios del paciente.', 'error');
      return;
    }

    const edadNum = Number(edad);
    if (Number.isNaN(edadNum) || edadNum < 0 || edadNum > 120) {
      showToast('Ingresa una edad válida (0 a 120 años).', 'error');
      return;
    }

    if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      showToast('El correo electrónico no tiene un formato válido.', 'error');
      return;
    }

    const duplicate = st.pacientes.find(
      (p) => p.documento.toLowerCase() === documento.toLowerCase() && p.id_paciente !== id
    );
    if (duplicate) {
      showToast(`Ya existe un paciente registrado con el documento ${documento} (${duplicate.apellidos_nombres}).`, 'error');
      return;
    }

    const now = SaludStorage.nowTimestamp();
    const actor = currentUser.usuario;
    const saveBtn = $('btnGuardarPaciente');
    saveBtn.disabled = true;

    try {
      if (id) {
        const idx = st.pacientes.findIndex((p) => p.id_paciente === id);
        if (idx === -1) return;
        st.pacientes[idx] = {
          ...st.pacientes[idx],
          apellidos_nombres,
          edad: String(edadNum),
          tipo_documento,
          documento,
          sexo,
          telefono,
          correo,
          usuario_modificacion: actor,
          fecha_modificacion: now,
        };

        const changedKeys = ['pacientes'];
        st.pruebas.forEach((pr) => {
          if (pr.id_paciente === id) {
            pr.documento_paciente = documento;
            pr.paciente_nombre = apellidos_nombres;
            if (!changedKeys.includes('pruebas')) changedKeys.push('pruebas');
          }
        });
        st.resultados.forEach((r) => {
          if (r.id_paciente === id) {
            r.documento_paciente = documento;
            if (!changedKeys.includes('resultados')) changedKeys.push('resultados');
          }
        });

        const saveRes = await SaludStorage.saveAll({ keys: changedKeys, author: actor });
        notifySaveResult(`Paciente ${id} actualizado.`, saveRes);
      } else {
        const newId = SaludStorage.generateId('PAC', st.pacientes, 'id_paciente');
        st.pacientes.unshift({
          id_paciente: newId,
          apellidos_nombres,
          edad: String(edadNum),
          tipo_documento,
          documento,
          sexo,
          telefono,
          correo,
          usuario_registro: actor,
          fecha_registro: now,
          usuario_modificacion: actor,
          fecha_modificacion: now,
        });
        const saveRes = await SaludStorage.saveAll({ keys: ['pacientes'], author: actor });
        notifySaveResult(`Paciente ${newId} registrado.`, saveRes);
      }

      resetPacienteForm();
      renderAll();
    } finally {
      saveBtn.disabled = false;
    }
  }

  function renderPacientesTable() {
    const tbody = $('pacientesTableBody');
    const list = SaludStorage.getState().pacientes;

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No hay pacientes registrados aún.</td></tr>';
      return;
    }

    tbody.innerHTML = list
      .map(
        (p) => `
        <tr>
          <td class="cell-strong">${esc(p.id_paciente)}</td>
          <td><span class="cell-strong">${esc(p.apellidos_nombres)}</span></td>
          <td><span class="badge badge-neutral">${esc(p.tipo_documento || 'DOC')}</span> ${esc(p.documento)}</td>
          <td>${esc(p.edad)} años<span class="cell-sub">${esc(p.sexo)}</span></td>
          <td>${esc(p.telefono)}<span class="cell-sub">${esc(p.correo || 'Sin correo')}</span></td>
          <td>${formatAuditCell(p)}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn btn-outline btn-sm" data-action="edit-pac" data-id="${esc(p.id_paciente)}">Editar</button>
              <button type="button" class="btn btn-rose btn-sm" data-action="new-prueba-for" data-id="${esc(p.id_paciente)}">+ Prueba NS1</button>
            </div>
          </td>
        </tr>`
      )
      .join('');
  }

  /* ========================================================================
     3.b REGISTRO DE LA PRUEBA RÁPIDA DENGUE NS1
     ======================================================================== */

  function populatePacienteSelect(selectedId = '') {
    const select = $('pruPaciente');
    const pacientes = SaludStorage.getState().pacientes;
    const options = ['<option value="">Seleccionar paciente registrado...</option>'];
    pacientes.forEach((p) => {
      const sel = p.id_paciente === selectedId ? ' selected' : '';
      options.push(
        `<option value="${esc(p.id_paciente)}"${sel}>${esc(p.apellidos_nombres)} — ${esc(p.tipo_documento || 'DOC')}: ${esc(p.documento)} (${esc(p.id_paciente)})</option>`
      );
    });
    select.innerHTML = options.join('');
  }

  function resetPruebaForm(preselectPacienteId = '') {
    $('pruebaForm').reset();
    $('pruId').value = '';
    populatePacienteSelect(preselectPacienteId);
    $('pruFechaToma').value = SaludStorage.todayDate();
    $('pruHoraToma').value = SaludStorage.nowTime();
    $('pruebaFormModeBadge').textContent = 'Nueva prueba';
    $('pruebaFormModeBadge').className = 'badge badge-info';
    $('btnGuardarPrueba').textContent = 'Guardar Prueba NS1';
    $('pruAuditBanner').hidden = true;
  }

  function editPrueba(id) {
    const pr = SaludStorage.getState().pruebas.find((item) => item.id_prueba === id);
    if (!pr) return;
    populatePacienteSelect(pr.id_paciente);
    $('pruId').value = pr.id_prueba;
    $('pruPaciente').value = pr.id_paciente;
    $('pruLote').value = pr.numero_lote || '';
    $('pruMuestra').value = pr.muestra || '';
    $('pruFechaToma').value = pr.fecha_toma || '';
    $('pruHoraToma').value = pr.hora_toma || '';

    $('pruebaFormModeBadge').textContent = `Editando ${pr.id_prueba}`;
    $('pruebaFormModeBadge').className = 'badge badge-pending';
    $('btnGuardarPrueba').textContent = 'Actualizar Prueba NS1';

    const banner = $('pruAuditBanner');
    banner.innerHTML = `
      <span><strong>Registrado por:</strong> ${esc(pr.usuario_registro)} (${esc(SaludStorage.formatDateDisplay(pr.fecha_registro))})</span>
      <span><strong>Última modificación:</strong> ${esc(pr.usuario_modificacion)} (${esc(SaludStorage.formatDateDisplay(pr.fecha_modificacion))})</span>
    `;
    banner.hidden = false;
    switchTab('pruebas');
  }

  async function handlePruebaSubmit(e) {
    e.preventDefault();
    const st = SaludStorage.getState();

    const id = $('pruId').value.trim();
    const id_paciente = $('pruPaciente').value;
    const numero_lote = $('pruLote').value.trim();
    const muestra = $('pruMuestra').value;
    const fecha_toma = $('pruFechaToma').value;
    const hora_toma = $('pruHoraToma').value;

    if (!id_paciente || !numero_lote || !muestra || !fecha_toma || !hora_toma) {
      showToast('Completa todos los campos obligatorios de la prueba NS1.', 'error');
      return;
    }

    const pac = st.pacientes.find((p) => p.id_paciente === id_paciente);
    if (!pac) {
      showToast('Selecciona un paciente válido.', 'error');
      return;
    }

    const now = SaludStorage.nowTimestamp();
    const actor = currentUser.usuario;
    const saveBtn = $('btnGuardarPrueba');
    saveBtn.disabled = true;

    try {
      if (id) {
        const idx = st.pruebas.findIndex((p) => p.id_prueba === id);
        if (idx === -1) return;
        st.pruebas[idx] = {
          ...st.pruebas[idx],
          id_paciente,
          documento_paciente: pac.documento,
          paciente_nombre: pac.apellidos_nombres,
          numero_lote,
          muestra,
          fecha_toma,
          hora_toma,
          usuario_modificacion: actor,
          fecha_modificacion: now,
        };
        const changedKeys = ['pruebas'];
        st.resultados.forEach((r) => {
          if (r.id_prueba === id) {
            r.id_paciente = id_paciente;
            r.documento_paciente = pac.documento;
            if (!changedKeys.includes('resultados')) changedKeys.push('resultados');
          }
        });
        const saveRes = await SaludStorage.saveAll({ keys: changedKeys, author: actor });
        notifySaveResult(`Prueba ${id} actualizada.`, saveRes);
      } else {
        const newId = SaludStorage.generateId('NS1', st.pruebas, 'id_prueba');
        st.pruebas.unshift({
          id_prueba: newId,
          id_paciente,
          documento_paciente: pac.documento,
          paciente_nombre: pac.apellidos_nombres,
          numero_lote,
          muestra,
          fecha_toma,
          hora_toma,
          usuario_registro: actor,
          fecha_registro: now,
          usuario_modificacion: actor,
          fecha_modificacion: now,
        });
        const saveRes = await SaludStorage.saveAll({ keys: ['pruebas'], author: actor });
        notifySaveResult(`Prueba ${newId} registrada.`, saveRes);
      }

      resetPruebaForm();
      renderAll();
    } finally {
      saveBtn.disabled = false;
    }
  }

  function renderPruebasTable() {
    const tbody = $('pruebasTableBody');
    const st = SaludStorage.getState();
    const { pacMap, resByPrueba } = getMaps();

    if (st.pruebas.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="empty-state">No hay pruebas rápidas NS1 registradas.</td></tr>';
      return;
    }

    tbody.innerHTML = st.pruebas
      .map((pr) => {
        const pac = pacMap.get(pr.id_paciente);
        const res = resByPrueba.get(pr.id_prueba);
        const nombre = pac ? pac.apellidos_nombres : pr.paciente_nombre;
        const doc = pac ? `${pac.tipo_documento || 'DOC'}: ${pac.documento}` : pr.documento_paciente;

        return `
          <tr>
            <td class="cell-strong">${esc(pr.id_prueba)}</td>
            <td><span class="cell-strong">${esc(nombre)}</span><span class="cell-sub">${esc(doc)}</span></td>
            <td>${esc(pr.numero_lote)}</td>
            <td><span class="badge badge-info">${esc(pr.muestra)}</span></td>
            <td>${esc(SaludStorage.formatDateDisplay(pr.fecha_toma))}<span class="cell-sub">${esc(pr.hora_toma)} hrs</span></td>
            <td>${renderResultBadge(res)}</td>
            <td>${formatAuditCell(pr)}</td>
            <td>
              <div class="row-actions">
                <button type="button" class="btn btn-outline btn-sm" data-action="edit-prueba" data-id="${esc(pr.id_prueba)}">Editar</button>
                <button type="button" class="btn btn-primary btn-sm" data-action="open-result" data-id="${esc(pr.id_prueba)}">${res ? 'Ver/Editar Res.' : '+ Resultado'}</button>
                ${res ? `<button type="button" class="btn btn-rose btn-sm" data-action="open-pdf" data-id="${esc(pr.id_prueba)}">PDF</button>` : ''}
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  /* ========================================================================
     3.c REGISTRO DE RESULTADOS DE LA PRUEBA RÁPIDA
     ======================================================================== */

  function populatePruebaSelect(selectedPruebaId = '') {
    const select = $('resPrueba');
    const st = SaludStorage.getState();
    const { pacMap, resByPrueba } = getMaps();
    const options = ['<option value="">Seleccionar prueba NS1...</option>'];

    st.pruebas.forEach((pr) => {
      const pac = pacMap.get(pr.id_paciente);
      const res = resByPrueba.get(pr.id_prueba);
      const status = res ? `[${res.resultado.toUpperCase()}]` : '[PENDIENTE]';
      const nombre = pac ? pac.apellidos_nombres : pr.paciente_nombre;
      const doc = pac ? pac.documento : pr.documento_paciente;
      const sel = pr.id_prueba === selectedPruebaId ? ' selected' : '';
      options.push(
        `<option value="${esc(pr.id_prueba)}"${sel}>${esc(pr.id_prueba)} ${status} — ${esc(nombre)} (${esc(doc)})</option>`
      );
    });

    select.innerHTML = options.join('');
  }

  function updateResultContextBox(idPrueba) {
    const box = $('resPruebaContext');
    if (!idPrueba) {
      box.hidden = true;
      return;
    }
    const { pacMap, pruMap } = getMaps();
    const pr = pruMap.get(idPrueba);
    if (!pr) {
      box.hidden = true;
      return;
    }
    const pac = pacMap.get(pr.id_paciente) || {};
    box.innerHTML = `
      <strong>Paciente:</strong> ${esc(pac.apellidos_nombres || pr.paciente_nombre)} (${esc(pac.tipo_documento || 'DOC')}: ${esc(pac.documento || pr.documento_paciente)})
      &nbsp;|&nbsp; <strong>Lote:</strong> ${esc(pr.numero_lote)}
      &nbsp;|&nbsp; <strong>Muestra:</strong> ${esc(pr.muestra)}
      &nbsp;|&nbsp; <strong>Toma:</strong> ${esc(SaludStorage.formatDateDisplay(pr.fecha_toma))} ${esc(pr.hora_toma)}
    `;
    box.hidden = false;
  }

  function resetResultadoForm() {
    $('resultadoForm').reset();
    $('resId').value = '';
    populatePruebaSelect('');
    $('resFechaLectura').value = SaludStorage.todayDate();
    $('resHoraLectura').value = SaludStorage.nowTime();
    $('resPruebaContext').hidden = true;
    $('resultadoFormModeBadge').textContent = 'Nuevo resultado';
    $('resultadoFormModeBadge').className = 'badge badge-info';
    $('btnGuardarResultado').textContent = 'Guardar Resultado';
    $('resAuditBanner').hidden = true;
  }

  function loadResultadoForPrueba(idPrueba) {
    const { resByPrueba } = getMaps();
    const existing = resByPrueba.get(idPrueba);
    populatePruebaSelect(idPrueba);
    updateResultContextBox(idPrueba);

    if (existing) {
      $('resId').value = existing.id_resultado;
      $('resFechaLectura').value = existing.fecha_lectura || '';
      $('resHoraLectura').value = existing.hora_lectura || '';
      $('resResultado').value = existing.resultado || '';
      $('resObservaciones').value = existing.observaciones || '';
      $('resultadoFormModeBadge').textContent = `Editando ${existing.id_resultado}`;
      $('resultadoFormModeBadge').className = 'badge badge-pending';
      $('btnGuardarResultado').textContent = 'Actualizar Resultado';

      const banner = $('resAuditBanner');
      banner.innerHTML = `
        <span><strong>Registrado por:</strong> ${esc(existing.usuario_registro)} (${esc(SaludStorage.formatDateDisplay(existing.fecha_registro))})</span>
        <span><strong>Última modificación:</strong> ${esc(existing.usuario_modificacion)} (${esc(SaludStorage.formatDateDisplay(existing.fecha_modificacion))})</span>
      `;
      banner.hidden = false;
    } else {
      $('resId').value = '';
      $('resFechaLectura').value = SaludStorage.todayDate();
      $('resHoraLectura').value = SaludStorage.nowTime();
      $('resResultado').value = '';
      $('resObservaciones').value = '';
      $('resultadoFormModeBadge').textContent = 'Nuevo resultado';
      $('resultadoFormModeBadge').className = 'badge badge-info';
      $('btnGuardarResultado').textContent = 'Guardar Resultado';
      $('resAuditBanner').hidden = true;
    }
  }

  async function saveResultado(openPdfAfter = false) {
    const st = SaludStorage.getState();

    const id_prueba = $('resPrueba').value;
    const fecha_lectura = $('resFechaLectura').value;
    const hora_lectura = $('resHoraLectura').value;
    const resultado = $('resResultado').value;
    const observaciones = $('resObservaciones').value.trim();

    if (!id_prueba || !fecha_lectura || !hora_lectura || !resultado) {
      showToast('Completa la prueba, fecha/hora de lectura y resultado (Positivo o Negativo).', 'error');
      return;
    }

    const pr = st.pruebas.find((p) => p.id_prueba === id_prueba);
    if (!pr) {
      showToast('Selecciona una prueba NS1 válida.', 'error');
      return;
    }

    const now = SaludStorage.nowTimestamp();
    const actor = currentUser.usuario;
    const existingIdx = st.resultados.findIndex((r) => r.id_prueba === id_prueba);
    const saveBtn = $('btnGuardarResultado');
    const savePdfBtn = $('btnGuardarYVerPDF');
    saveBtn.disabled = true;
    savePdfBtn.disabled = true;

    try {
      if (existingIdx !== -1) {
        st.resultados[existingIdx] = {
          ...st.resultados[existingIdx],
          id_paciente: pr.id_paciente,
          documento_paciente: pr.documento_paciente,
          fecha_lectura,
          hora_lectura,
          resultado,
          observaciones,
          usuario_modificacion: actor,
          fecha_modificacion: now,
        };
        const saveRes = await SaludStorage.saveAll({ keys: ['resultados'], author: actor });
        notifySaveResult(`Resultado ${st.resultados[existingIdx].id_resultado} actualizado.`, saveRes);
      } else {
        const newId = SaludStorage.generateId('RES', st.resultados, 'id_resultado');
        st.resultados.unshift({
          id_resultado: newId,
          id_prueba,
          id_paciente: pr.id_paciente,
          documento_paciente: pr.documento_paciente,
          fecha_lectura,
          hora_lectura,
          resultado,
          observaciones,
          usuario_registro: actor,
          fecha_registro: now,
          usuario_modificacion: actor,
          fecha_modificacion: now,
        });
        const saveRes = await SaludStorage.saveAll({ keys: ['resultados'], author: actor });
        notifySaveResult(`Resultado ${newId} registrado.`, saveRes);
      }

      renderAll();
      if (openPdfAfter) {
        openPdfModal(id_prueba);
      }
      resetResultadoForm();
    } finally {
      saveBtn.disabled = false;
      savePdfBtn.disabled = false;
    }
  }

  function renderResultadosTable() {
    const tbody = $('resultadosTableBody');
    const st = SaludStorage.getState();
    const { pacMap, pruMap } = getMaps();

    if (st.resultados.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No hay resultados registrados todavía.</td></tr>';
      return;
    }

    tbody.innerHTML = st.resultados
      .map((r) => {
        const pr = pruMap.get(r.id_prueba) || {};
        const pac = pacMap.get(r.id_paciente) || {};
        const nombre = pac.apellidos_nombres || pr.paciente_nombre || '—';
        const doc = pac.documento || r.documento_paciente || '—';

        return `
          <tr>
            <td><span class="cell-strong">${esc(r.id_resultado)}</span><span class="cell-sub">${esc(r.id_prueba)}</span></td>
            <td><span class="cell-strong">${esc(nombre)}</span><span class="cell-sub">${esc(pac.tipo_documento || 'DOC')}: ${esc(doc)}</span></td>
            <td>${esc(SaludStorage.formatDateDisplay(r.fecha_lectura))}<span class="cell-sub">${esc(r.hora_lectura)} hrs</span></td>
            <td>${renderResultBadge(r)}</td>
            <td style="max-width:250px;">${esc(r.observaciones || 'Sin observaciones.')}</td>
            <td>${formatAuditCell(r)}</td>
            <td>
              <div class="row-actions">
                <button type="button" class="btn btn-outline btn-sm" data-action="open-result" data-id="${esc(r.id_prueba)}">Editar</button>
                <button type="button" class="btn btn-rose btn-sm" data-action="open-pdf" data-id="${esc(r.id_prueba)}">Constancia PDF</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  /* ========================================================================
     3.e RESUMEN DE FICHAS REGISTRADAS
     ======================================================================== */

  function renderResumen() {
    const st = SaludStorage.getState();
    const { pacMap, resByPrueba } = getMaps();

    const totalPac = st.pacientes.length;
    const totalPru = st.pruebas.length;
    let positivos = 0;
    let negativos = 0;
    let pendientes = 0;
    const muestras = { Sangre: 0, Suero: 0, Plasma: 0 };

    st.pruebas.forEach((pr) => {
      if (muestras[pr.muestra] !== undefined) muestras[pr.muestra]++;
      const res = resByPrueba.get(pr.id_prueba);
      if (!res) pendientes++;
      else if (res.resultado.toLowerCase() === 'positivo') positivos++;
      else negativos++;
    });

    const leidas = positivos + negativos;
    const posPct = leidas > 0 ? Math.round((positivos / leidas) * 100) : 0;
    const negPct = leidas > 0 ? Math.round((negativos / leidas) * 100) : 0;

    $('kpiPacientes').textContent = totalPac;
    $('kpiPruebas').textContent = totalPru;
    $('kpiPositivos').textContent = positivos;
    $('kpiPositivosPct').textContent = `${posPct}% de leídas`;
    $('kpiNegativos').textContent = negativos;
    $('kpiNegativosPct').textContent = `${negPct}% de leídas`;
    $('kpiPendientes').textContent = pendientes;

    $('countResumen').textContent = totalPru;
    $('countPacientes').textContent = totalPac;
    $('countPruebas').textContent = totalPru;
    $('countResultados').textContent = st.resultados.length;

    $('resumenMuestrasBar').innerHTML = `
      <span class="badge badge-info">Muestras Sangre: ${muestras.Sangre}</span>
      <span class="badge badge-info">Muestras Suero: ${muestras.Suero}</span>
      <span class="badge badge-info">Muestras Plasma: ${muestras.Plasma}</span>
    `;

    const tbody = $('resumenTableBody');
    if (st.pruebas.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No hay fichas registradas. Empieza registrando un paciente y su prueba NS1.</td></tr>';
      return;
    }

    tbody.innerHTML = st.pruebas
      .map((pr) => {
        const pac = pacMap.get(pr.id_paciente) || {};
        const res = resByPrueba.get(pr.id_prueba);
        const nombre = pac.apellidos_nombres || pr.paciente_nombre;
        const doc = `${pac.tipo_documento || 'DOC'}: ${pac.documento || pr.documento_paciente}`;

        return `
          <tr>
            <td class="cell-strong">${esc(pr.id_prueba)}</td>
            <td><span class="cell-strong">${esc(nombre)}</span><span class="cell-sub">${esc(doc)}</span></td>
            <td>${esc(pr.numero_lote)}<span class="cell-sub">${esc(pr.muestra)}</span></td>
            <td>${esc(SaludStorage.formatDateDisplay(pr.fecha_toma))}<span class="cell-sub">${esc(pr.hora_toma)} hrs</span></td>
            <td>
              ${renderResultBadge(res)}
              <span class="cell-sub">${res ? `${esc(SaludStorage.formatDateDisplay(res.fecha_lectura))} ${esc(res.hora_lectura)}` : 'Esperando lectura'}</span>
            </td>
            <td>${formatAuditCell(res || pr)}</td>
            <td>
              <div class="row-actions">
                <button type="button" class="btn btn-outline btn-sm" data-action="open-result" data-id="${esc(pr.id_prueba)}">${res ? 'Resultado' : '+ Resultado'}</button>
                <button type="button" class="btn btn-rose btn-sm" data-action="open-pdf" data-id="${esc(pr.id_prueba)}">Constancia PDF</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  /* ========================================================================
     3.f BÚSQUEDA DE FICHAS REGISTRADAS (DNI / CE / FECHA)
     ======================================================================== */

  function renderBusqueda() {
    const st = SaludStorage.getState();
    const { pacMap, resByPrueba } = getMaps();

    const docFilter = $('busqDoc').value.trim().toLowerCase();
    const fechaDesde = $('busqFechaDesde').value;
    const fechaHasta = $('busqFechaHasta').value;
    const nombreFilter = $('busqNombre').value.trim().toLowerCase();
    const resFilter = $('busqResultado').value;

    const filtered = st.pruebas.filter((pr) => {
      const pac = pacMap.get(pr.id_paciente) || {};
      const res = resByPrueba.get(pr.id_prueba);

      const docVal = String(pac.documento || pr.documento_paciente || '').toLowerCase();
      const nombreVal = String(pac.apellidos_nombres || pr.paciente_nombre || '').toLowerCase();
      const estadoRes = res ? res.resultado : 'Pendiente';

      if (docFilter && !docVal.includes(docFilter)) return false;
      if (nombreFilter && !nombreVal.includes(nombreFilter)) return false;
      if (resFilter && estadoRes.toLowerCase() !== resFilter.toLowerCase()) return false;

      // Filtro de fecha: compara contra fecha_toma, fecha_lectura o fecha_registro (YYYY-MM-DD)
      const fechasFicha = [
        pr.fecha_toma,
        res?.fecha_lectura,
        (pr.fecha_registro || '').slice(0, 10),
        (pac.fecha_registro || '').slice(0, 10),
      ].filter(Boolean);

      if (fechaDesde && !fechaHasta) {
        if (!fechasFicha.some((f) => f === fechaDesde)) return false;
      } else if (fechaDesde && fechaHasta) {
        if (!fechasFicha.some((f) => f >= fechaDesde && f <= fechaHasta)) return false;
      } else if (!fechaDesde && fechaHasta) {
        if (!fechasFicha.some((f) => f <= fechaHasta)) return false;
      }

      return true;
    });

    lastFilteredPruebas = filtered;
    $('busquedaCountText').textContent = `Se encontraron ${filtered.length} ficha(s) de ${st.pruebas.length} registradas.`;

    const tbody = $('busquedaTableBody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No se encontraron fichas con los criterios ingresados.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((pr) => {
        const pac = pacMap.get(pr.id_paciente) || {};
        const res = resByPrueba.get(pr.id_prueba);
        return `
          <tr>
            <td class="cell-strong">${esc(pr.id_prueba)}</td>
            <td><span class="cell-strong">${esc(pac.apellidos_nombres || pr.paciente_nombre)}</span><span class="cell-sub">${esc(pac.telefono || '')}</span></td>
            <td><span class="badge badge-neutral">${esc(pac.tipo_documento || 'DOC')}</span> ${esc(pac.documento || pr.documento_paciente)}</td>
            <td>Toma: ${esc(SaludStorage.formatDateDisplay(pr.fecha_toma))}<span class="cell-sub">Reg: ${esc(SaludStorage.formatDateDisplay(pr.fecha_registro))}</span></td>
            <td>${esc(pr.numero_lote)}<span class="cell-sub">${esc(pr.muestra)}</span></td>
            <td>${renderResultBadge(res)}</td>
            <td>
              <div class="row-actions">
                <button type="button" class="btn btn-outline btn-sm" data-action="edit-prueba" data-id="${esc(pr.id_prueba)}">Editar</button>
                <button type="button" class="btn btn-primary btn-sm" data-action="open-result" data-id="${esc(pr.id_prueba)}">${res ? 'Resultado' : '+ Resultado'}</button>
                <button type="button" class="btn btn-rose btn-sm" data-action="open-pdf" data-id="${esc(pr.id_prueba)}">Constancia PDF</button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  /* ========================================================================
     3.d MODAL DE CONSTANCIA PDF
     ======================================================================== */

  function openPdfModal(idPrueba) {
    const { pacMap, pruMap, resByPrueba } = getMaps();
    const prueba = pruMap.get(idPrueba);
    if (!prueba) {
      showToast('No se encontró la ficha solicitada.', 'error');
      return;
    }
    const paciente = pacMap.get(prueba.id_paciente) || {
      apellidos_nombres: prueba.paciente_nombre,
      documento: prueba.documento_paciente,
      fecha_registro: prueba.fecha_registro,
    };
    const resultado = resByPrueba.get(idPrueba) || null;

    currentPdfBundle = { paciente, prueba, resultado };
    $('pdfPreviewHost').innerHTML = ConstanciaPDF.buildHTML(currentPdfBundle);

    const dialog = $('pdfDialog');
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  /* ========================================================================
     GESTIÓN DE ARCHIVOS EXCEL / CSV / CARPETA LOCAL / GITHUB
     ======================================================================== */

  function loadGitHubConfigUI() {
    const cfg = SaludStorage.getGitHubConfig();
    $('ghOwner').value = cfg.owner || '';
    $('ghRepo').value = cfg.repo || '';
    $('ghBranch').value = cfg.branch || 'main';
    $('ghToken').value = cfg.token || '';
    $('ghAutoSync').checked = cfg.autoSync !== false;
  }

  function readGitHubConfigUI() {
    return {
      owner: $('ghOwner').value.trim(),
      repo: $('ghRepo').value.trim(),
      branch: $('ghBranch').value.trim() || 'main',
      token: $('ghToken').value.trim(),
      autoSync: $('ghAutoSync').checked,
    };
  }

  /* ========================================================================
     RENDER GENERAL Y DELEGACIÓN DE EVENTOS
     ======================================================================== */

  function renderAll() {
    renderResumen();
    renderPacientesTable();
    renderPruebasTable();
    renderResultadosTable();
    populatePacienteSelect($('pruPaciente').value);
    populatePruebaSelect($('resPrueba').value);
    renderBusqueda();
    updateStoragePill();
  }

  function bindEvents() {
    $('logoutBtn').addEventListener('click', exitApp);

    // Navegación sidebar
    $('intranetNav').addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-item[data-tab]');
      if (!btn) return;
      switchTab(btn.dataset.tab);
    });

    // Botones rápidos de salto de módulo
    document.body.addEventListener('click', (e) => {
      const gotoBtn = e.target.closest('[data-goto]');
      if (gotoBtn) {
        switchTab(gotoBtn.dataset.goto);
        return;
      }

      const actBtn = e.target.closest('[data-action]');
      if (!actBtn) return;

      const { action, id } = actBtn.dataset;
      if (action === 'edit-pac') {
        editPaciente(id);
      } else if (action === 'new-prueba-for') {
        resetPruebaForm(id);
        switchTab('pruebas');
      } else if (action === 'edit-prueba') {
        editPrueba(id);
      } else if (action === 'open-result') {
        loadResultadoForPrueba(id);
        switchTab('resultados');
      } else if (action === 'open-pdf') {
        openPdfModal(id);
      }
    });

    // Formularios CRUD
    $('pacienteForm').addEventListener('submit', handlePacienteSubmit);
    $('btnCancelarPaciente').addEventListener('click', resetPacienteForm);

    $('pruebaForm').addEventListener('submit', handlePruebaSubmit);
    $('btnCancelarPrueba').addEventListener('click', () => resetPruebaForm());

    $('resPrueba').addEventListener('change', (e) => {
      loadResultadoForPrueba(e.target.value);
    });
    $('resultadoForm').addEventListener('submit', (e) => {
      e.preventDefault();
      saveResultado(false);
    });
    $('btnGuardarYVerPDF').addEventListener('click', () => saveResultado(true));
    $('btnCancelarResultado').addEventListener('click', resetResultadoForm);

    // Búsqueda
    $('busquedaForm').addEventListener('submit', (e) => {
      e.preventDefault();
      renderBusqueda();
    });
    ['busqDoc', 'busqFechaDesde', 'busqFechaHasta', 'busqNombre', 'busqResultado'].forEach((id) => {
      $(id).addEventListener('input', renderBusqueda);
      $(id).addEventListener('change', renderBusqueda);
    });
    $('btnLimpiarBusqueda').addEventListener('click', () => {
      $('busquedaForm').reset();
      renderBusqueda();
    });

    // Constancia PDF Dialog
    $('btnClosePdfDialog').addEventListener('click', () => $('pdfDialog').close());
    $('pdfDialog').addEventListener('click', (e) => {
      if (e.target === $('pdfDialog')) $('pdfDialog').close();
    });
    $('btnPrintPDF').addEventListener('click', () => {
      if (currentPdfBundle) ConstanciaPDF.printCurrent(currentPdfBundle);
    });
    $('btnDownloadPDF').addEventListener('click', async () => {
      if (!currentPdfBundle) return;
      const res = await ConstanciaPDF.downloadDirectPDF(currentPdfBundle);
      if (res.fallbackPrint) {
        showToast('Modo sin conexión: selecciona "Guardar como PDF" en la ventana de impresión.', 'info');
      } else {
        showToast('Constancia PDF descargada correctamente.', 'success');
      }
    });

    // Exportación / Importación Excel y CSV
    const exportAllExcel = () => {
      const mode = SaludStorage.exportExcelWorkbook(null);
      showToast(
        mode === 'xlsx'
          ? 'Libro Excel (.xlsx) exportado con todas las hojas.'
          : 'Archivo consolidado .csv (compatible con Excel) exportado.',
        'success'
      );
    };

    $('btnExportExcelResumen').addEventListener('click', exportAllExcel);
    $('btnExportAllExcel').addEventListener('click', exportAllExcel);
    $('btnExportBusquedaExcel').addEventListener('click', () => {
      const mode = SaludStorage.exportExcelWorkbook(lastFilteredPruebas || SaludStorage.getState().pruebas);
      showToast(`Resultados filtrados exportados (${mode.toUpperCase()}).`, 'success');
    });

    $('btnExportPacientesCSV').addEventListener('click', () => SaludStorage.exportCSV('pacientes'));
    $('btnExportPruebasCSV').addEventListener('click', () => SaludStorage.exportCSV('pruebas'));
    $('btnExportResultadosCSV').addEventListener('click', () => SaludStorage.exportCSV('resultados'));
    $('btnDlPacientes').addEventListener('click', () => SaludStorage.exportCSV('pacientes'));
    $('btnDlPruebas').addEventListener('click', () => SaludStorage.exportCSV('pruebas'));
    $('btnDlResultados').addEventListener('click', () => SaludStorage.exportCSV('resultados'));
    $('btnDlUsuarios').addEventListener('click', () => SaludStorage.exportCSV('usuarios'));

    $('btnImportFile').addEventListener('click', async () => {
      const input = $('importFileInput');
      if (!input.files || !input.files[0]) {
        showToast('Selecciona primero un archivo .xlsx, .csv o .txt.', 'error');
        return;
      }
      try {
        const target = $('importTableTarget').value;
        const imported = await SaludStorage.importFile(input.files[0], target);
        input.value = '';
        renderAll();
        showToast(`Importado correctamente: ${imported.join(', ')}`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Carpeta Local (File System Access API)
    $('btnConnectFolder').addEventListener('click', async () => {
      try {
        const res = await SaludStorage.connectLocalFolder();
        renderAll();
        showToast(`Carpeta "${res.folderName}" vinculada. Los cambios se guardarán directo en disco.`, 'success');
      } catch (err) {
        if (err.name !== 'AbortError') showToast(err.message, 'error');
      }
    });

    $('btnReloadServerCSV').addEventListener('click', async () => {
      try {
        await SaludStorage.reloadFromServerCSV();
        renderAll();
        showToast('Datos recargados exactamente desde los archivos data/*.csv.', 'success');
      } catch (err) {
        if (err.name !== 'AbortError') showToast(err.message, 'error');
      }
    });

    // GitHub Sync en línea
    $('btnSaveGhConfig').addEventListener('click', () => {
      const cfg = readGitHubConfigUI();
      SaludStorage.saveGitHubConfig(cfg);
      showToast(
        cfg.autoSync && cfg.token
          ? 'Configuración guardada. La sincronización automática con GitHub está ACTIVA.'
          : 'Configuración de GitHub guardada en este navegador.',
        'success'
      );
    });

    $('btnPullGh').addEventListener('click', async () => {
      const cfg = readGitHubConfigUI();
      SaludStorage.saveGitHubConfig(cfg);
      const btn = $('btnPullGh');
      btn.disabled = true;
      btn.textContent = 'Actualizando...';
      try {
        await SaludStorage.pullFromGitHub(cfg);
        renderAll();
        showToast('Últimos datos descargados en línea desde GitHub.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '⬇ Traer desde GitHub';
      }
    });

    $('githubSyncForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const cfg = readGitHubConfigUI();
      SaludStorage.saveGitHubConfig(cfg);
      const btn = $('btnPushGh');
      btn.disabled = true;
      btn.textContent = 'Subiendo...';
      try {
        const files = await SaludStorage.pushToGitHub(cfg, currentUser?.usuario || 'Intranet');
        updateStoragePill();
        showToast(`Archivos actualizados en GitHub: ${files.join(', ')}`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '☁ Subir todo ahora';
      }
    });
  }

  /* ========================================================================
     ARRANQUE DE LA APLICACIÓN
     ======================================================================== */

  document.addEventListener('DOMContentLoaded', async () => {
    const saved = restoreSession();
    if (!saved) {
      window.location.replace(LOGIN_PAGE);
      return;
    }

    bindEvents();
    await SaludStorage.init();
    enterApp(saved);
  });
})();
