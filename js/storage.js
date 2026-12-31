/**
 * Somos Salud FyC — Capa de Datos (CSV / Texto Plano / Excel .xlsx / LocalStorage / Carpeta Local / GitHub opcional)
 */

const SaludStorage = (() => {
  const LS_KEY = 'saludfyc_intranet_db_v1';
  const LS_GH_KEY = 'saludfyc_github_sync_v1';

  const SCHEMAS = {
    usuarios: [
      'usuario',
      'contrasena',
      'nombre_completo',
      'rol',
      'activo',
    ],
    pacientes: [
      'id_paciente',
      'apellidos_nombres',
      'edad',
      'tipo_documento',
      'documento',
      'sexo',
      'telefono',
      'correo',
      'usuario_registro',
      'fecha_registro',
      'usuario_modificacion',
      'fecha_modificacion',
    ],
    pruebas: [
      'id_prueba',
      'id_paciente',
      'documento_paciente',
      'paciente_nombre',
      'numero_lote',
      'muestra',
      'fecha_toma',
      'hora_toma',
      'usuario_registro',
      'fecha_registro',
      'usuario_modificacion',
      'fecha_modificacion',
    ],
    resultados: [
      'id_resultado',
      'id_prueba',
      'id_paciente',
      'documento_paciente',
      'fecha_lectura',
      'hora_lectura',
      'resultado',
      'observaciones',
      'usuario_registro',
      'fecha_registro',
      'usuario_modificacion',
      'fecha_modificacion',
    ],
  };

  const FILE_NAMES = {
    usuarios: 'usuarios.csv',
    pacientes: 'pacientes.csv',
    pruebas: 'pruebas_ns1.csv',
    resultados: 'resultados_ns1.csv',
  };

  // Respaldo embebido en caso se abra intranet.html directo por file:// (donde CORS impide fetch)
  const FALLBACK_CSV = {
    usuarios: `usuario,contrasena,nombre_completo,rol,activo
admin,saludfyc2026,Administrador Somos Salud FyC,Administrador,SI
cpalomino,enfermeria2026,Carmen Yessenia Palomino de la Cruz,Enfermera,SI
dfiorella,medica2026,Dra. Fiorella Alcántara,Médico,SI
recepcion,salud2026,Personal de Recepción,Operador,SI`,
    pacientes: `id_paciente,apellidos_nombres,edad,tipo_documento,documento,sexo,telefono,correo,usuario_registro,fecha_registro,usuario_modificacion,fecha_modificacion`,
    pruebas: `id_prueba,id_paciente,documento_paciente,paciente_nombre,numero_lote,muestra,fecha_toma,hora_toma,usuario_registro,fecha_registro,usuario_modificacion,fecha_modificacion`,
    resultados: `id_resultado,id_prueba,id_paciente,documento_paciente,fecha_lectura,hora_lectura,resultado,observaciones,usuario_registro,fecha_registro,usuario_modificacion,fecha_modificacion`,
  };

  let state = {
    usuarios: [],
    pacientes: [],
    pruebas: [],
    resultados: [],
    sourceMode: 'Inicializando...',
    dirHandle: null,
    lastServerHash: '',
  };

  /* -------------------- Utilidades de Fecha / IDs -------------------- */

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function nowTimestamp() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function todayDate() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function nowTime() {
    const d = new Date();
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function formatDateDisplay(value) {
    if (!value) return '—';
    const str = String(value).trim();
    const match = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2})(?::\d{2})?)?$/);
    if (!match) return str;
    const [, y, m, d, hm] = match;
    return hm ? `${d}/${m}/${y} ${hm}` : `${d}/${m}/${y}`;
  }

  function generateId(prefix, existingList, fieldName) {
    const year = new Date().getFullYear();
    const base = `${prefix}-${year}-`;
    let maxNum = 0;
    for (const item of existingList) {
      const val = String(item[fieldName] || '');
      if (val.startsWith(base)) {
        const num = parseInt(val.slice(base.length), 10);
        if (!Number.isNaN(num) && num > maxNum) maxNum = num;
      }
    }
    return `${base}${String(maxNum + 1).padStart(4, '0')}`;
  }

  /* -------------------- Parser & Serializer CSV (RFC 4180) -------------------- */

  function detectDelimiter(headerLine) {
    const commas = (headerLine.match(/,/g) || []).length;
    const semis = (headerLine.match(/;/g) || []).length;
    const tabs = (headerLine.match(/\t/g) || []).length;
    if (tabs > commas && tabs > semis) return '\t';
    if (semis > commas) return ';';
    return ',';
  }

  function parseCSV(text, expectedHeaders = null) {
    if (!text) return [];
    const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!clean) return [];

    const firstNewline = clean.indexOf('\n');
    const firstLine = firstNewline === -1 ? clean : clean.slice(0, firstNewline);
    const delimiter = detectDelimiter(firstLine);

    const rows = [];
    let currentRow = [];
    let currentVal = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          currentVal += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          currentVal += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delimiter) {
          currentRow.push(currentVal.trim());
          currentVal = '';
        } else if (ch === '\n') {
          currentRow.push(currentVal.trim());
          rows.push(currentRow);
          currentRow = [];
          currentVal = '';
        } else {
          currentVal += ch;
        }
      }
    }

    currentRow.push(currentVal.trim());
    if (currentRow.some((cell) => cell !== '')) {
      rows.push(currentRow);
    }

    if (rows.length < 2) return [];

    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const out = [];

    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row.some((c) => c !== '')) continue;
      const obj = {};
      if (expectedHeaders) {
        expectedHeaders.forEach((h) => {
          obj[h] = '';
        });
      }
      headers.forEach((h, idx) => {
        obj[h] = row[idx] !== undefined ? row[idx] : '';
      });
      out.push(obj);
    }
    return out;
  }

  function escapeCSVValue(val) {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function toCSV(records, headers) {
    const lines = [headers.join(',')];
    for (const rec of records) {
      lines.push(headers.map((h) => escapeCSVValue(rec[h] ?? '')).join(','));
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  /* -------------------- Carga y Guardado -------------------- */

  async function fetchCSVText(key) {
    const url = `./data/${FILE_NAMES[key]}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status} al leer ${url}`);
    return res.text();
  }

  function simpleHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  async function fetchAllServerCSVs() {
    const [uTxt, pTxt, prTxt, rTxt] = await Promise.all([
      fetchCSVText('usuarios'),
      fetchCSVText('pacientes'),
      fetchCSVText('pruebas'),
      fetchCSVText('resultados'),
    ]);
    return {
      usuarios: parseCSV(uTxt, SCHEMAS.usuarios),
      pacientes: parseCSV(pTxt, SCHEMAS.pacientes),
      pruebas: parseCSV(prTxt, SCHEMAS.pruebas),
      resultados: parseCSV(rTxt, SCHEMAS.resultados),
      hash: simpleHash(`${pTxt}\n---\n${prTxt}\n---\n${rTxt}`),
    };
  }

  function loadLocalStorage() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.pacientes) && Array.isArray(parsed.pruebas) && Array.isArray(parsed.resultados)) {
        return parsed;
      }
    } catch {
      // Ignorar storage dañado
    }
    return null;
  }

  function persistLocalStorage() {
    try {
      localStorage.setItem(
        LS_KEY,
        JSON.stringify({
          usuarios: state.usuarios,
          pacientes: state.pacientes,
          pruebas: state.pruebas,
          resultados: state.resultados,
          lastServerHash: state.lastServerHash || '',
          updatedAt: nowTimestamp(),
        })
      );
    } catch (err) {
      console.error('No se pudo guardar en localStorage:', err);
    }
  }

  async function writeToLinkedFolder() {
    if (!state.dirHandle) return { written: false };
    const keys = ['pacientes', 'pruebas', 'resultados'];
    const writtenTexts = {};
    for (const key of keys) {
      const csvText = toCSV(state[key], SCHEMAS[key]);
      writtenTexts[key] = csvText;
      const fileHandle = await state.dirHandle.getFileHandle(FILE_NAMES[key], { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(csvText);
      await writable.close();
    }
    state.lastServerHash = simpleHash(`${writtenTexts.pacientes}\n---\n${writtenTexts.pruebas}\n---\n${writtenTexts.resultados}`);
    return { written: true };
  }

  async function init() {
    const cached = loadLocalStorage();

    // 0. Si la sincronización en línea con GitHub está activa, leer directamente desde GitHub API (tiempo real)
    const ghCfg = getGitHubConfig();
    if (isGitHubAutoSyncEnabled(ghCfg)) {
      try {
        await pullFromGitHub(ghCfg);
        return state;
      } catch (err) {
        console.warn('No se pudo leer en línea desde GitHub, usando respaldo local/servidor:', err);
      }
    }

    let serverBundle = null;

    // 1. Intentar leer todos los data/*.csv desde el servidor (HTTP local o GitHub Pages)
    try {
      serverBundle = await fetchAllServerCSVs();
    } catch {
      serverBundle = null;
    }

    if (serverBundle) {
      state.usuarios = serverBundle.usuarios.length > 0 ? serverBundle.usuarios : parseCSV(FALLBACK_CSV.usuarios, SCHEMAS.usuarios);

      // Si los archivos data/*.csv cambiaron externamente (o es la primera carga), reflejar automáticamente el contenido del archivo CSV
      if (!cached || cached.lastServerHash !== serverBundle.hash) {
        state.pacientes = serverBundle.pacientes;
        state.pruebas = serverBundle.pruebas;
        state.resultados = serverBundle.resultados;
        state.lastServerHash = serverBundle.hash;
        state.sourceMode = 'Archivos data/*.csv (Actualizado)';
      } else {
        state.pacientes = cached.pacientes;
        state.pruebas = cached.pruebas;
        state.resultados = cached.resultados;
        state.lastServerHash = cached.lastServerHash;
        state.sourceMode = 'Archivo CSV + Guardado local';
      }
      persistLocalStorage();
      return state;
    }

    // 2. Modo sin servidor (file://)
    if (cached) {
      state.usuarios = Array.isArray(cached.usuarios) && cached.usuarios.length > 0
        ? cached.usuarios
        : parseCSV(FALLBACK_CSV.usuarios, SCHEMAS.usuarios);
      state.pacientes = cached.pacientes;
      state.pruebas = cached.pruebas;
      state.resultados = cached.resultados;
      state.lastServerHash = cached.lastServerHash || '';
      state.sourceMode = 'Modo local offline (LocalStorage)';
      return state;
    }

    state.usuarios = parseCSV(FALLBACK_CSV.usuarios, SCHEMAS.usuarios);
    state.pacientes = parseCSV(FALLBACK_CSV.pacientes, SCHEMAS.pacientes);
    state.pruebas = parseCSV(FALLBACK_CSV.pruebas, SCHEMAS.pruebas);
    state.resultados = parseCSV(FALLBACK_CSV.resultados, SCHEMAS.resultados);
    state.sourceMode = 'Modo local offline (file://)';
    persistLocalStorage();
    return state;
  }

  async function resolveDataDirectoryHandle(pickedHandle) {
    let targetHandle = pickedHandle;
    let displayName = pickedHandle.name;
    if (pickedHandle.name.toLowerCase() !== 'data') {
      try {
        const subData = await pickedHandle.getDirectoryHandle('data', { create: false });
        targetHandle = subData;
        displayName = `${pickedHandle.name}/data`;
      } catch {
        // No existe subcarpeta "data", usar directamente la carpeta elegida
      }
    }
    return { targetHandle, displayName };
  }

  async function readExactFromFolderHandle(targetHandle, displayName) {
    for (const key of ['usuarios', 'pacientes', 'pruebas', 'resultados']) {
      try {
        const fh = await targetHandle.getFileHandle(FILE_NAMES[key]);
        const file = await fh.getFile();
        const text = await file.text();
        const rows = parseCSV(text, SCHEMAS[key]);
        if (key === 'usuarios') {
          if (rows.length > 0) state.usuarios = rows;
        } else {
          state[key] = rows;
        }
      } catch {
        if (key !== 'usuarios') state[key] = [];
      }
    }
    state.dirHandle = targetHandle;
    state.sourceMode = `Carpeta local: ${displayName}`;
    persistLocalStorage();
    return state;
  }

  async function reloadFromServerCSV() {
    // 1. Si ya hay una carpeta local vinculada, recargar exactamente desde esos archivos en disco
    if (state.dirHandle) {
      return readExactFromFolderHandle(state.dirHandle, state.dirHandle.name);
    }

    // 2. Intentar leer data/*.csv vía HTTP (Live Server o GitHub Pages)
    try {
      const serverBundle = await fetchAllServerCSVs();
      if (serverBundle.usuarios.length > 0) state.usuarios = serverBundle.usuarios;
      state.pacientes = serverBundle.pacientes;
      state.pruebas = serverBundle.pruebas;
      state.resultados = serverBundle.resultados;
      state.lastServerHash = serverBundle.hash;
      state.sourceMode = 'Recargado desde data/*.csv';
      persistLocalStorage();
      return state;
    } catch {
      // 3. En modo file://, pedir la carpeta data/ y cargar exactamente el contenido de los archivos CSV
      if (!supportsLocalFolder()) {
        throw new Error('No se pudo leer data/*.csv automáticamente en modo file://. Usa Chrome/Edge o abre el proyecto desde un servidor local.');
      }
      const pickedHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      const { targetHandle, displayName } = await resolveDataDirectoryHandle(pickedHandle);
      return readExactFromFolderHandle(targetHandle, displayName);
    }
  }

  async function saveAll(options = {}) {
    const keys = Array.isArray(options.keys) && options.keys.length > 0
      ? options.keys
      : ['pacientes', 'pruebas', 'resultados'];
    const author = options.author || 'Intranet';

    persistLocalStorage();
    const result = { folderSynced: false, githubSynced: false, error: null, githubError: null };

    if (state.dirHandle) {
      try {
        await writeToLinkedFolder();
        result.folderSynced = true;
      } catch (err) {
        console.warn('Error escribiendo en carpeta local vinculada:', err);
        result.error = err.message;
      }
    }

    const ghCfg = getGitHubConfig();
    if (!options.skipGitHub && isGitHubAutoSyncEnabled(ghCfg)) {
      try {
        await pushToGitHub(ghCfg, author, keys);
        result.githubSynced = true;
      } catch (err) {
        console.warn('Error sincronizando automáticamente con GitHub:', err);
        result.githubError = err.message;
      }
    }

    return result;
  }

  /* -------------------- File System Access API (Carpeta Local) -------------------- */

  function supportsLocalFolder() {
    return typeof window.showDirectoryPicker === 'function';
  }

  function mergeRecordsByKey(diskRows, memRows, pkField) {
    const map = new Map();
    for (const row of diskRows) {
      const k = String(row[pkField] || '');
      if (k) map.set(k, row);
    }
    for (const row of memRows) {
      const k = String(row[pkField] || '');
      if (!k) continue;
      const existing = map.get(k);
      if (!existing) {
        map.set(k, row);
      } else {
        const memMod = String(row.fecha_modificacion || row.fecha_registro || '');
        const diskMod = String(existing.fecha_modificacion || existing.fecha_registro || '');
        if (memMod >= diskMod) {
          map.set(k, row);
        }
      }
    }
    return Array.from(map.values());
  }

  async function connectLocalFolder() {
    if (!supportsLocalFolder()) {
      throw new Error('Tu navegador no soporta escritura directa en carpetas locales. Usa Chrome o Edge en escritorio, o utiliza Exportar/Importar Excel y CSV.');
    }
    const pickedHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    const { targetHandle, displayName } = await resolveDataDirectoryHandle(pickedHandle);
    state.dirHandle = targetHandle;

    const pkByKey = {
      usuarios: 'usuario',
      pacientes: 'id_paciente',
      pruebas: 'id_prueba',
      resultados: 'id_resultado',
    };

    // Combinar archivos existentes en disco con los registros actuales del navegador sin perder cambios recientes
    const loaded = [];
    for (const key of ['usuarios', 'pacientes', 'pruebas', 'resultados']) {
      try {
        const fh = await targetHandle.getFileHandle(FILE_NAMES[key]);
        const file = await fh.getFile();
        const text = await file.text();
        const rows = parseCSV(text, SCHEMAS[key]);
        if (key === 'usuarios') {
          if (rows.length > 0) {
            state.usuarios = rows;
            loaded.push(FILE_NAMES[key]);
          }
        } else {
          state[key] = mergeRecordsByKey(rows, state[key], pkByKey[key]);
          loaded.push(FILE_NAMES[key]);
        }
      } catch {
        // Si no existe todavía, se creará al guardar
      }
    }

    await writeToLinkedFolder();
    state.sourceMode = `Carpeta local: ${displayName}`;
    persistLocalStorage();
    return { folderName: displayName, loaded };
  }

  /* -------------------- Exportación / Importación CSV y Excel (.xlsx) -------------------- */

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCSV(key, customRows = null, customFilename = null) {
    const headers = SCHEMAS[key];
    const rows = customRows || state[key];
    const csvContent = toCSV(rows, headers);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, customFilename || FILE_NAMES[key]);
  }

  function buildConsolidatedRows(pruebasList = null) {
    const pruebas = pruebasList || state.pruebas;
    const pacMap = new Map(state.pacientes.map((p) => [p.id_paciente, p]));
    const resMap = new Map(state.resultados.map((r) => [r.id_prueba, r]));

    return pruebas.map((pr) => {
      const pac = pacMap.get(pr.id_paciente) || {};
      const res = resMap.get(pr.id_prueba) || {};
      return {
        id_prueba: pr.id_prueba,
        id_paciente: pr.id_paciente,
        apellidos_nombres: pac.apellidos_nombres || pr.paciente_nombre || '',
        tipo_documento: pac.tipo_documento || '',
        documento: pac.documento || pr.documento_paciente || '',
        edad: pac.edad || '',
        sexo: pac.sexo || '',
        telefono: pac.telefono || '',
        correo: pac.correo || '',
        numero_lote: pr.numero_lote || '',
        muestra: pr.muestra || '',
        fecha_toma: pr.fecha_toma || '',
        hora_toma: pr.hora_toma || '',
        fecha_lectura: res.fecha_lectura || '',
        hora_lectura: res.hora_lectura || '',
        resultado: res.resultado || 'Pendiente',
        observaciones: res.observaciones || '',
        prueba_usuario_registro: pr.usuario_registro || '',
        prueba_fecha_registro: pr.fecha_registro || '',
        prueba_usuario_modificacion: pr.usuario_modificacion || '',
        prueba_fecha_modificacion: pr.fecha_modificacion || '',
        resultado_usuario_registro: res.usuario_registro || '',
        resultado_fecha_registro: res.fecha_registro || '',
        resultado_usuario_modificacion: res.usuario_modificacion || '',
        resultado_fecha_modificacion: res.fecha_modificacion || '',
      };
    });
  }

  function exportExcelWorkbook(filteredPruebas = null) {
    const dateStamp = todayDate();
    const consolidated = buildConsolidatedRows(filteredPruebas);

    if (typeof window.XLSX !== 'undefined') {
      const wb = window.XLSX.utils.book_new();

      if (filteredPruebas) {
        const wsFiltered = window.XLSX.utils.json_to_sheet(consolidated);
        window.XLSX.utils.book_append_sheet(wb, wsFiltered, 'Busqueda_Fichas');
        window.XLSX.writeFile(wb, `SomosSaludFyC_Busqueda_${dateStamp}.xlsx`);
        return 'xlsx';
      }

      const wsPac = window.XLSX.utils.json_to_sheet(state.pacientes, { header: SCHEMAS.pacientes });
      const wsPru = window.XLSX.utils.json_to_sheet(state.pruebas, { header: SCHEMAS.pruebas });
      const wsRes = window.XLSX.utils.json_to_sheet(state.resultados, { header: SCHEMAS.resultados });
      const wsCon = window.XLSX.utils.json_to_sheet(consolidated);

      window.XLSX.utils.book_append_sheet(wb, wsCon, 'Consolidado_Fichas');
      window.XLSX.utils.book_append_sheet(wb, wsPac, 'Pacientes');
      window.XLSX.utils.book_append_sheet(wb, wsPru, 'Pruebas_NS1');
      window.XLSX.utils.book_append_sheet(wb, wsRes, 'Resultados_NS1');

      window.XLSX.writeFile(wb, `SomosSaludFyC_Datos_${dateStamp}.xlsx`);
      return 'xlsx';
    }

    // Fallback sin conexión a CDN: CSV compatible con Excel (UTF-8 BOM)
    const headers = consolidated.length > 0 ? Object.keys(consolidated[0]) : SCHEMAS.pruebas;
    const csv = toCSV(consolidated, headers);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `SomosSaludFyC_Consolidado_${dateStamp}.csv`);
    return 'csv';
  }

  async function importFile(file, targetKey = 'auto') {
    const ext = file.name.split('.').pop().toLowerCase();

    if (ext === 'xlsx' || ext === 'xls') {
      if (typeof window.XLSX === 'undefined') {
        throw new Error('Para importar archivos .xlsx necesitas conexión a internet (librería Excel) o guardar el archivo como .csv.');
      }
      const buffer = await file.arrayBuffer();
      const wb = window.XLSX.read(buffer, { type: 'array' });
      const importedTables = [];
      const importedKeys = [];

      const sheetMap = {
        Pacientes: 'pacientes',
        Pruebas_NS1: 'pruebas',
        Resultados_NS1: 'resultados',
        Usuarios: 'usuarios',
      };

      for (const sheetName of wb.SheetNames) {
        const mappedKey = sheetMap[sheetName] || (targetKey !== 'auto' ? targetKey : null);
        if (!mappedKey) continue;
        const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
        const normalized = rows.map((row) => {
          const cleanRow = {};
          SCHEMAS[mappedKey].forEach((col) => {
            cleanRow[col] = row[col] !== undefined ? String(row[col]) : '';
          });
          return cleanRow;
        });
        state[mappedKey] = normalized;
        importedTables.push(`${sheetName} (${normalized.length})`);
        if (!importedKeys.includes(mappedKey)) importedKeys.push(mappedKey);
      }

      if (importedTables.length === 0) {
        throw new Error('No se encontraron hojas reconocidas (Pacientes, Pruebas_NS1, Resultados_NS1 o Usuarios).');
      }

      await saveAll({ keys: importedKeys, author: 'Importación Excel' });
      return importedTables;
    }

    // CSV o TXT
    const text = await file.text();
    let resolvedKey = targetKey;
    if (resolvedKey === 'auto') {
      const lower = file.name.toLowerCase();
      if (lower.includes('usuario')) resolvedKey = 'usuarios';
      else if (lower.includes('paciente')) resolvedKey = 'pacientes';
      else if (lower.includes('prueba')) resolvedKey = 'pruebas';
      else if (lower.includes('resultado')) resolvedKey = 'resultados';
      else throw new Error('Selecciona el tipo de tabla a importar (Usuarios, Pacientes, Pruebas NS1 o Resultados).');
    }

    const rows = parseCSV(text, SCHEMAS[resolvedKey]);
    if (rows.length === 0) {
      throw new Error('El archivo no contiene registros válidos o sus cabeceras no coinciden.');
    }
    state[resolvedKey] = rows;
    await saveAll({ keys: [resolvedKey], author: 'Importación CSV' });
    return [`${FILE_NAMES[resolvedKey]} (${rows.length} registros)`];
  }

  /* -------------------- Sincronización en línea con GitHub Contents API -------------------- */

  let ghSyncChain = Promise.resolve();

  function getGitHubConfig() {
    const defaults = {
      owner: 'drafiorellaalcantara',
      repo: 'saludfyc',
      branch: 'main',
      token: '',
      autoSync: true,
    };
    try {
      const raw = localStorage.getItem(LS_GH_KEY);
      return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
    } catch {
      return defaults;
    }
  }

  function saveGitHubConfig(cfg) {
    localStorage.setItem(LS_GH_KEY, JSON.stringify({
      owner: cfg.owner || '',
      repo: cfg.repo || '',
      branch: cfg.branch || 'main',
      token: cfg.token || '',
      autoSync: cfg.autoSync !== false,
    }));
  }

  function isGitHubAutoSyncEnabled(cfg) {
    return Boolean(cfg && cfg.owner && cfg.repo && cfg.branch && cfg.token && cfg.autoSync !== false);
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  async function fetchGitHubFile(cfg, key) {
    const { owner, repo, branch, token } = cfg;
    const path = `data/${FILE_NAMES[key]}`;
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`;
    const res = await fetch(apiUrl, {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
    });
    if (res.status === 404) {
      return { exists: false, sha: undefined, text: '' };
    }
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(`GitHub (${path}): ${errData.message || res.status}`);
    }
    const meta = await res.json();
    return {
      exists: true,
      sha: meta.sha,
      text: base64ToUtf8(meta.content || ''),
    };
  }

  async function pullFromGitHub(cfg = null) {
    const activeCfg = cfg || getGitHubConfig();
    if (!activeCfg.owner || !activeCfg.repo || !activeCfg.branch || !activeCfg.token) {
      throw new Error('Completa propietario, repositorio, rama y Token de GitHub.');
    }

    const [uFile, pFile, prFile, rFile] = await Promise.all([
      fetchGitHubFile(activeCfg, 'usuarios'),
      fetchGitHubFile(activeCfg, 'pacientes'),
      fetchGitHubFile(activeCfg, 'pruebas'),
      fetchGitHubFile(activeCfg, 'resultados'),
    ]);

    const usuarios = uFile.exists ? parseCSV(uFile.text, SCHEMAS.usuarios) : [];
    if (usuarios.length > 0) state.usuarios = usuarios;
    state.pacientes = pFile.exists ? parseCSV(pFile.text, SCHEMAS.pacientes) : [];
    state.pruebas = prFile.exists ? parseCSV(prFile.text, SCHEMAS.pruebas) : [];
    state.resultados = rFile.exists ? parseCSV(rFile.text, SCHEMAS.resultados) : [];
    state.lastServerHash = simpleHash(`${pFile.text}\n---\n${prFile.text}\n---\n${rFile.text}`);
    state.sourceMode = `En línea: GitHub (${activeCfg.owner}/${activeCfg.repo})`;
    persistLocalStorage();
    return state;
  }

  function pushToGitHub(cfg, commitAuthor = 'Intranet', keys = ['pacientes', 'pruebas', 'resultados']) {
    const run = async () => {
      const { owner, repo, branch, token } = cfg;
      if (!owner || !repo || !branch || !token) {
        throw new Error('Completa propietario, repositorio, rama y Token de GitHub.');
      }

      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      };

      const pkByKey = {
        usuarios: 'usuario',
        pacientes: 'id_paciente',
        pruebas: 'id_prueba',
        resultados: 'id_resultado',
      };

      const targetKeys = Array.isArray(keys) && keys.length > 0 ? keys : ['pacientes', 'pruebas', 'resultados'];
      const syncedFiles = [];

      for (const key of targetKeys) {
        const path = `data/${FILE_NAMES[key]}`;
        const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}`;

        for (let attempt = 0; attempt < 2; attempt++) {
          const remote = await fetchGitHubFile(cfg, key);
          if (attempt === 1 && remote.exists && key !== 'usuarios') {
            // Resolver conflicto 409 combinando datos remotos y locales antes de reintentar
            const remoteRows = parseCSV(remote.text, SCHEMAS[key]);
            state[key] = mergeRecordsByKey(remoteRows, state[key], pkByKey[key]);
          }

          const csvText = toCSV(state[key], SCHEMAS[key]);
          const putRes = await fetch(apiUrl, {
            method: 'PUT',
            headers,
            body: JSON.stringify({
              message: `Actualización ${path} desde Intranet (${commitAuthor} - ${nowTimestamp()})`,
              content: utf8ToBase64(csvText),
              branch,
              ...(remote.sha ? { sha: remote.sha } : {}),
            }),
          });

          if (putRes.status === 409 && attempt === 0) {
            continue;
          }

          if (!putRes.ok) {
            const errData = await putRes.json().catch(() => ({}));
            throw new Error(`Error al subir ${path}: ${errData.message || putRes.status}`);
          }
          syncedFiles.push(path);
          break;
        }
      }

      const pTxt = toCSV(state.pacientes, SCHEMAS.pacientes);
      const prTxt = toCSV(state.pruebas, SCHEMAS.pruebas);
      const rTxt = toCSV(state.resultados, SCHEMAS.resultados);
      state.lastServerHash = simpleHash(`${pTxt}\n---\n${prTxt}\n---\n${rTxt}`);
      state.sourceMode = `En línea: GitHub (${owner}/${repo})`;
      persistLocalStorage();
      return syncedFiles;
    };

    const next = ghSyncChain.then(run, run);
    ghSyncChain = next.catch(() => {});
    return next;
  }

  return {
    SCHEMAS,
    FILE_NAMES,
    init,
    getState: () => state,
    saveAll,
    reloadFromServerCSV,
    nowTimestamp,
    todayDate,
    nowTime,
    formatDateDisplay,
    generateId,
    exportCSV,
    exportExcelWorkbook,
    importFile,
    buildConsolidatedRows,
    supportsLocalFolder,
    connectLocalFolder,
    getGitHubConfig,
    saveGitHubConfig,
    isGitHubAutoSyncEnabled,
    pullFromGitHub,
    pushToGitHub,
  };
})();
