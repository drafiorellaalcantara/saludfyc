/**
 * Somos Salud FyC — Vista Previa, Impresión A4 y Generación de Constancia PDF
 * Estructura exacta solicitada para Prueba Rápida de Dengue NS1
 */

const ConstanciaPDF = (() => {
  const LOGO_PATH = './Logo%20Somos%20Salud%20FyC.jpeg';
  const FIRMA_PATH = './firma_carmen.jpeg';
  const TITULO_DOC = 'CONSTANCIA DE RESULTADO – PRUEBA RÁPIDA DE DENGUE NS1';
  const NOTA_IMPORTANTE =
    'Un resultado negativo de NS1 no descarta dengue. Debe interpretarse junto con la evaluación clínica, los días de enfermedad y los exámenes que correspondan. Esta constancia no reemplaza la evaluación ni el diagnóstico médico.';
  const PROFESIONAL = {
    nombre: 'Carmen Yessenia Palomino de la Cruz',
    profesion: 'Enfermera',
    colegiatura: 'CEP 123326',
  };
  const FOOTER_TEXT = 'SOMOS SALUD FYC  |  “Trabajamos en equipo por tu salud”';

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDocLabel(paciente) {
    const tipo = paciente.tipo_documento ? `${paciente.tipo_documento}: ` : '';
    return `${tipo}${paciente.documento || '—'}`;
  }

  function buildHTML(bundle) {
    const { paciente, prueba, resultado } = bundle;
    const resValor = (resultado?.resultado || 'Pendiente').toUpperCase();
    const resClass =
      resValor === 'POSITIVO'
        ? 'positivo'
        : resValor === 'NEGATIVO'
          ? 'negativo'
          : '';
    const fechaRegPaciente = SaludStorage.formatDateDisplay(paciente.fecha_registro || prueba.fecha_registro);
    const fechaToma = SaludStorage.formatDateDisplay(prueba.fecha_toma);
    const fechaLectura = SaludStorage.formatDateDisplay(resultado?.fecha_lectura);
    const observaciones =
      resultado?.observaciones && resultado.observaciones.trim()
        ? resultado.observaciones.trim()
        : 'Sin observaciones.';

    return `
      <article class="constancia-sheet" aria-label="${esc(TITULO_DOC)}">
        <div>
          <!-- i. Logo de la empresa -->
          <header class="constancia-header">
            <img class="constancia-logo" src="${LOGO_PATH}" alt="Logo Somos Salud FyC">
            <div class="constancia-meta">
              <strong>N° Ficha: ${esc(prueba.id_prueba)}</strong>
              <div>Código Resultado: ${esc(resultado?.id_resultado || 'Pendiente')}</div>
              <div>Fecha de emisión: ${esc(SaludStorage.formatDateDisplay(SaludStorage.todayDate()))}</div>
            </div>
          </header>

          <!-- ii. Título -->
          <div class="constancia-title-box">${esc(TITULO_DOC)}</div>

          <!-- iii. Datos del paciente -->
          <section class="constancia-section">
            <div class="constancia-section-title">1. Datos del Paciente</div>
            <div class="constancia-grid">
              <div class="constancia-item full-width">
                <label>Apellidos y Nombres</label>
                <span>${esc(paciente.apellidos_nombres || prueba.paciente_nombre || '—')}</span>
              </div>
              <div class="constancia-item">
                <label>DNI o Carné de Extranjería</label>
                <span>${esc(formatDocLabel(paciente))}</span>
              </div>
              <div class="constancia-item">
                <label>Edad</label>
                <span>${paciente.edad ? `${esc(paciente.edad)} años` : '—'}</span>
              </div>
              <div class="constancia-item">
                <label>Teléfono</label>
                <span>${esc(paciente.telefono || '—')}</span>
              </div>
              <div class="constancia-item">
                <label>Sexo</label>
                <span>${esc(paciente.sexo || '—')}</span>
              </div>
              <div class="constancia-item full-width">
                <label>Fecha de Registro</label>
                <span>${esc(fechaRegPaciente)}</span>
              </div>
            </div>
          </section>

          <!-- iv. Datos de la prueba -->
          <section class="constancia-section">
            <div class="constancia-section-title">2. Datos de la Prueba</div>
            <div class="constancia-grid">
              <div class="constancia-item">
                <label>Prueba</label>
                <span>Antígeno Dengue NS1</span>
              </div>
              <div class="constancia-item">
                <label>Lote</label>
                <span>${esc(prueba.numero_lote || '—')}</span>
              </div>
              <div class="constancia-item">
                <label>Método</label>
                <span>Inmunocromatografía rápida</span>
              </div>
              <div class="constancia-item">
                <label>Muestra</label>
                <span>${esc(prueba.muestra || '—')}</span>
              </div>
              <div class="constancia-item">
                <label>Fecha de Toma</label>
                <span>${esc(fechaToma)}</span>
              </div>
              <div class="constancia-item">
                <label>Hora de Toma</label>
                <span>${esc(prueba.hora_toma || '—')}</span>
              </div>
            </div>
          </section>

          <!-- v. Resultado -->
          <section class="constancia-section">
            <div class="constancia-section-title">3. Resultado</div>
            <div class="constancia-grid">
              <div class="constancia-item full-width">
                <label>Resultado</label>
                <span class="constancia-result-highlight ${resClass}">${esc(resValor)}</span>
              </div>
              <div class="constancia-item">
                <label>Fecha de Lectura</label>
                <span>${esc(fechaLectura)}</span>
              </div>
              <div class="constancia-item">
                <label>Hora de Lectura</label>
                <span>${esc(resultado?.hora_lectura || '—')}</span>
              </div>
              <div class="constancia-item full-width">
                <label>Observaciones</label>
                <span>${esc(observaciones)}</span>
              </div>
            </div>
          </section>

          <!-- vi. Nota importante -->
          <section class="constancia-important">
            <strong>IMPORTANTE:</strong> ${esc(NOTA_IMPORTANTE)}
          </section>

          <!-- vii. Profesional responsable -->
          <section class="constancia-section">
            <div class="constancia-section-title">4. Profesional Responsable</div>
            <div class="constancia-prof-grid">
              <div class="constancia-prof-details">
                <p><strong>Nombres y Apellidos:</strong> ${esc(PROFESIONAL.nombre)}</p>
                <p><strong>Profesión:</strong> ${esc(PROFESIONAL.profesion)}</p>
                <p><strong>N° de Colegiatura:</strong> ${esc(PROFESIONAL.colegiatura)}</p>
              </div>
              <div class="constancia-sign-box">
                <img class="constancia-sign-img" src="${FIRMA_PATH}" alt="Firma y sello de ${esc(PROFESIONAL.nombre)}">
                <div class="constancia-sign-line">Firma y Sello</div>
              </div>
            </div>
          </section>
        </div>

        <!-- viii. Pie de página institucional -->
        <footer class="constancia-footer">
          ${esc(FOOTER_TEXT)}
        </footer>
      </article>
    `;
  }

  function loadImageDataURL(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 600;
          canvas.height = img.naturalHeight || 600;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          resolve({
            dataUrl: canvas.toDataURL('image/jpeg', 0.92),
            ratio: canvas.width / canvas.height,
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function downloadDirectPDF(bundle) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      printCurrent(bundle);
      return { fallbackPrint: true };
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const { paciente, prueba, resultado } = bundle;

    const marginX = 16;
    const pageW = 210;
    const contentW = pageW - marginX * 2;
    let y = 12;

    const navy = [19, 45, 82];
    const rose = [227, 30, 100];
    const green = [31, 160, 83];
    const slate = [71, 85, 105];
    const dark = [15, 23, 42];
    const borderCol = [203, 213, 225];
    const headBg = [237, 243, 250];

    // i. Logo + Encabezado (cargar logo y firma en paralelo)
    const [logoInfo, firmaInfo] = await Promise.all([
      loadImageDataURL(LOGO_PATH),
      loadImageDataURL(FIRMA_PATH),
    ]);
    if (logoInfo && logoInfo.dataUrl) {
      const logoH = 26;
      const logoW = Math.min(48, logoH * logoInfo.ratio);
      doc.addImage(logoInfo.dataUrl, 'JPEG', marginX, y, logoW, logoH);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(...navy);
      doc.text('Somos Salud FyC', marginX, y + 12);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...navy);
    doc.text(`N° Ficha: ${prueba.id_prueba || ''}`, pageW - marginX, y + 7, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...slate);
    doc.text(`Código Resultado: ${resultado?.id_resultado || 'Pendiente'}`, pageW - marginX, y + 13, { align: 'right' });
    doc.text(`Fecha de emisión: ${SaludStorage.formatDateDisplay(SaludStorage.todayDate())}`, pageW - marginX, y + 19, { align: 'right' });

    y += 28;
    doc.setDrawColor(...navy);
    doc.setLineWidth(0.7);
    doc.line(marginX, y, pageW - marginX, y);
    y += 5;

    // ii. Título
    doc.setFillColor(...navy);
    doc.roundedRect(marginX, y, contentW, 10, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    doc.text(TITULO_DOC, pageW / 2, y + 6.7, { align: 'center' });
    y += 14;

    // Helper para dibujar secciones en tabla limpia
    function drawSectionHeader(title) {
      doc.setFillColor(...headBg);
      doc.setDrawColor(...borderCol);
      doc.setLineWidth(0.3);
      doc.rect(marginX, y, contentW, 7, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...navy);
      doc.text(title, marginX + 3, y + 4.9);
      y += 7;
    }

    function drawRow2(label1, val1, label2, val2) {
      const half = contentW / 2;
      const rowH = 11.5;
      doc.setDrawColor(...borderCol);
      doc.rect(marginX, y, half, rowH);
      doc.rect(marginX + half, y, half, rowH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...slate);
      doc.text(label1.toUpperCase(), marginX + 3, y + 4);
      doc.text(label2.toUpperCase(), marginX + half + 3, y + 4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(...dark);
      doc.text(String(val1 || '—'), marginX + 3, y + 9.2);
      doc.text(String(val2 || '—'), marginX + half + 3, y + 9.2);
      y += rowH;
    }

    function drawRow1(label, val, minH = 11.5) {
      const wrapped = doc.splitTextToSize(String(val || '—'), contentW - 6);
      const rowH = Math.max(minH, 6.5 + wrapped.length * 4.5);
      doc.setDrawColor(...borderCol);
      doc.rect(marginX, y, contentW, rowH);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...slate);
      doc.text(label.toUpperCase(), marginX + 3, y + 4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(...dark);
      doc.text(wrapped, marginX + 3, y + 9.2);
      y += rowH;
    }

    // iii. Datos del Paciente
    drawSectionHeader('1. DATOS DEL PACIENTE');
    drawRow1('Apellidos y Nombres', paciente.apellidos_nombres || prueba.paciente_nombre || '—');
    drawRow2(
      'DNI o Carné de Extranjería',
      formatDocLabel(paciente),
      'Edad',
      paciente.edad ? `${paciente.edad} años` : '—'
    );
    drawRow2('Teléfono', paciente.telefono || '—', 'Sexo', paciente.sexo || '—');
    drawRow1(
      'Fecha de Registro',
      SaludStorage.formatDateDisplay(paciente.fecha_registro || prueba.fecha_registro)
    );
    y += 4;

    // iv. Datos de la Prueba
    drawSectionHeader('2. DATOS DE LA PRUEBA');
    drawRow2('Prueba', 'Antígeno Dengue NS1', 'Lote', prueba.numero_lote || '—');
    drawRow2('Método', 'Inmunocromatografía rápida', 'Muestra', prueba.muestra || '—');
    drawRow2(
      'Fecha de Toma',
      SaludStorage.formatDateDisplay(prueba.fecha_toma),
      'Hora de Toma',
      prueba.hora_toma || '—'
    );
    y += 4;

    // v. Resultado
    drawSectionHeader('3. RESULTADO');
    const resValor = (resultado?.resultado || 'Pendiente').toUpperCase();
    const resBoxH = 14;
    doc.setDrawColor(...borderCol);
    doc.rect(marginX, y, contentW, resBoxH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...slate);
    doc.text('RESULTADO', marginX + 3, y + 4);

    if (resValor === 'POSITIVO') {
      doc.setFillColor(253, 232, 239);
      doc.setDrawColor(...rose);
      doc.roundedRect(marginX + 3, y + 5.5, 36, 7, 3, 3, 'FD');
      doc.setTextColor(...rose);
    } else if (resValor === 'NEGATIVO') {
      doc.setFillColor(228, 247, 236);
      doc.setDrawColor(...green);
      doc.roundedRect(marginX + 3, y + 5.5, 36, 7, 3, 3, 'FD');
      doc.setTextColor(...green);
    } else {
      doc.setFillColor(254, 243, 199);
      doc.setDrawColor(217, 119, 6);
      doc.roundedRect(marginX + 3, y + 5.5, 36, 7, 3, 3, 'FD');
      doc.setTextColor(146, 64, 14);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(resValor, marginX + 21, y + 10.3, { align: 'center' });
    y += resBoxH;

    drawRow2(
      'Fecha de Lectura',
      SaludStorage.formatDateDisplay(resultado?.fecha_lectura),
      'Hora de Lectura',
      resultado?.hora_lectura || '—'
    );
    const obsText =
      resultado?.observaciones && resultado.observaciones.trim()
        ? resultado.observaciones.trim()
        : 'Sin observaciones.';
    drawRow1('Observaciones', obsText, 14);
    y += 4;

    // vi. IMPORTANTE
    const impLines = doc.splitTextToSize(`IMPORTANTE: ${NOTA_IMPORTANTE}`, contentW - 8);
    const impH = 5 + impLines.length * 4.2;
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(245, 158, 11);
    doc.roundedRect(marginX, y, contentW, impH, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(120, 53, 15);
    doc.text(impLines, marginX + 4, y + 5.2);
    y += impH + 5;

    // vii. Profesional Responsable
    drawSectionHeader('4. PROFESIONAL RESPONSABLE');
    const profH = 34;
    doc.setDrawColor(...borderCol);
    doc.rect(marginX, y, contentW, profH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...navy);
    doc.text('Nombres y Apellidos:', marginX + 4, y + 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...dark);
    doc.text(PROFESIONAL.nombre, marginX + 40, y + 9.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...navy);
    doc.text('Profesión:', marginX + 4, y + 17);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...dark);
    doc.text(PROFESIONAL.profesion, marginX + 40, y + 17);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...navy);
    doc.text('N° de Colegiatura:', marginX + 4, y + 24.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...dark);
    doc.text(PROFESIONAL.colegiatura, marginX + 40, y + 24.5);

    // Espacio para firma y sello con imagen firma_carmen.jpeg
    const signW = 66;
    const signH = 27;
    const signX = marginX + contentW - signW - 4;
    const signY = y + 3.5;
    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([1.5, 1.5], 0);
    doc.roundedRect(signX, signY, signW, signH, 1.5, 1.5);
    doc.setLineDashPattern([], 0);

    if (firmaInfo && firmaInfo.dataUrl) {
      const maxImgW = signW - 6;
      const maxImgH = 18;
      let imgW = maxImgW;
      let imgH = imgW / firmaInfo.ratio;
      if (imgH > maxImgH) {
        imgH = maxImgH;
        imgW = imgH * firmaInfo.ratio;
      }
      const imgX = signX + (signW - imgW) / 2;
      const imgY = signY + 1.5 + (maxImgH - imgH) / 2;
      doc.addImage(firmaInfo.dataUrl, 'JPEG', imgX, imgY, imgW, imgH);
    }

    doc.setDrawColor(51, 65, 85);
    doc.line(signX + 7, signY + 21, signX + signW - 7, signY + 21);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...slate);
    doc.text('Firma y Sello', signX + signW / 2, signY + 25, { align: 'center' });

    // viii. Pie de página institucional
    const footerY = 282;
    doc.setDrawColor(...rose);
    doc.setLineWidth(0.7);
    doc.line(marginX, footerY - 5, pageW - marginX, footerY - 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...navy);
    doc.text(FOOTER_TEXT, pageW / 2, footerY, { align: 'center' });

    const safeDoc = String(paciente.documento || prueba.id_prueba || 'paciente').replace(/[^a-zA-Z0-9_-]/g, '');
    const safeDate = String(prueba.fecha_toma || SaludStorage.todayDate()).replace(/[^0-9-]/g, '');
    doc.save(`Constancia_NS1_${safeDoc}_${safeDate}.pdf`);
    return { fallbackPrint: false };
  }

  function printCurrent(bundle) {
    const printRoot = document.getElementById('print-root');
    if (printRoot) {
      printRoot.innerHTML = buildHTML(bundle);
    }
    window.print();
  }

  return {
    buildHTML,
    downloadDirectPDF,
    printCurrent,
  };
})();
