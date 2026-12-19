/**
 * @file public/js/carouselEngine.js
 * @description Motor de carruseles verticales de 3 columnas (Modulo 1, Modulo 3 y Modulo 4)
 * para la pantalla TV de Produccion (100vh sin scroll, sin botones ni controles interactivos).
 *  - Soporta modo estandar (1 tiempo de comida activo) y modo pareado exclusivo
 *    (Hidratacion + Colacion AM lado a lado por paciente).
 *  - Mantiene paleta lavanda/morado claro 100% pareja en los 3 modulos.
 */

(function exposeCarouselEngine(global) {
  'use strict';

  function decodeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }

  function createModulesCarousel(options) {
    const container = options.container;
    const intervalMs = Math.max(5000, Number(options.intervalMs) || 9500);
    let modulosData = [];
    let tiempoActivoTv = null;
    let highlightPatientId = null;

    const colState = {
      1: { page: 0, totalPages: 1 },
      3: { page: 0, totalPages: 1 },
      4: { page: 0, totalPages: 1 }
    };

    const domCols = {};
    let tickTimer = null;
    let elapsedPerCol = { 1: 0, 3: 0, 4: 0 };
    const TICK_STEP_MS = 120;

    function buildSkeleton() {
      container.innerHTML = '';
      [1, 3, 4].forEach((num) => {
        const col = document.createElement('section');
        col.className = `module-col module-col--m${num}`;
        col.setAttribute('aria-label', `Módulo ${num}`);

        const header = document.createElement('header');
        header.className = 'module-col__header';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'module-col__title-wrap';

        const h2 = document.createElement('h2');
        h2.className = 'module-col__title';
        h2.textContent = `Módulo ${num}`;

        const countSpan = document.createElement('span');
        countSpan.className = 'module-col__count';
        countSpan.textContent = '0 / 25';

        titleWrap.appendChild(h2);
        titleWrap.appendChild(countSpan);

        const pageLabel = document.createElement('span');
        pageLabel.className = 'module-col__pager-text';
        pageLabel.textContent = '1 / 1';

        header.appendChild(titleWrap);
        header.appendChild(pageLabel);

        const progressWrap = document.createElement('div');
        progressWrap.className = 'carousel-progress';
        const progressBar = document.createElement('div');
        progressBar.className = 'carousel-progress__bar';
        progressWrap.appendChild(progressBar);

        const viewport = document.createElement('div');
        viewport.className = 'carousel-viewport';

        const track = document.createElement('div');
        track.className = 'carousel-track';
        viewport.appendChild(track);

        col.appendChild(header);
        col.appendChild(progressWrap);
        col.appendChild(viewport);
        container.appendChild(col);

        domCols[num] = {
          col,
          countSpan,
          pageLabel,
          progressBar,
          viewport,
          track
        };
      });
    }

    function createPairMiniBox(titulo, info, soloLiquido) {
      const box = document.createElement('div');
      if (!info || !info.recibe) {
        box.className = 'pair-box pair-box--muted';
        const t = document.createElement('div');
        t.className = 'pair-box__title';
        t.textContent = titulo;
        const m = document.createElement('div');
        m.className = 'pair-box__detail';
        m.textContent = 'No recibe';
        box.appendChild(t);
        box.appendChild(m);
        return box;
      }

      box.className = 'pair-box';
      const t = document.createElement('div');
      t.className = 'pair-box__title';
      t.textContent = titulo;

      const iddsi = document.createElement('div');
      iddsi.className = 'pair-box__iddsi';
      iddsi.textContent = soloLiquido
        ? `Líquidos: IDDSI ${info.nivel_iddsi_liquido}`
        : `Sólidos: IDDSI ${info.nivel_iddsi_solido} • Líq: IDDSI ${info.nivel_iddsi_liquido}`;

      const det = document.createElement('div');
      det.className = 'pair-box__detail';
      det.textContent =
        decodeHtml(info.detalle_preparacion || '').trim() ||
        decodeHtml(info.nombre_regimen || '');

      const obs = document.createElement('div');
      obs.className = 'pair-box__obs';
      obs.textContent =
        `Obs: ${decodeHtml(info.observacion || '').trim() || 'Sin obs.'}`;

      box.appendChild(t);
      box.appendChild(iddsi);
      box.appendChild(det);
      box.appendChild(obs);
      return box;
    }

    function createPatientCard(p) {
      const card = document.createElement('article');
      const isHighlighted = highlightPatientId && p.id_paciente === highlightPatientId;
      card.className = 'patient-card' + (isHighlighted ? ' patient-card--highlight' : '');

      const salaTxt = decodeHtml(p.sala || '').trim();
      const salaLabel = salaTxt
        ? /^sala\b/i.test(salaTxt)
          ? salaTxt
          : `Sala ${salaTxt}`
        : `Cupo ${String(p.numero_cama).padStart(2, '0')}`;

      // MODO PAREADO EXCLUSIVO: HIDRATACION + COLACION AM A LA PAR
      if (p.modo_par) {
        const top = document.createElement('div');
        top.className = 'patient-card__top';

        const bedChip = document.createElement('span');
        bedChip.className = 'bed-chip';
        bedChip.textContent = salaLabel;

        const nameInline = document.createElement('div');
        nameInline.className = 'patient-card__name';
        nameInline.style.flex = '1';
        const nameLbl = document.createElement('span');
        nameLbl.className = 'patient-card__name-label';
        nameLbl.textContent = 'Nombre: ';
        const nameVal = document.createElement('span');
        nameVal.textContent = decodeHtml(p.nombre_paciente || p.codigo_ficha);
        nameInline.appendChild(nameLbl);
        nameInline.appendChild(nameVal);

        top.appendChild(bedChip);
        top.appendChild(nameInline);

        const pairGrid = document.createElement('div');
        pairGrid.className = 'patient-card__pair-grid';
        pairGrid.appendChild(createPairMiniBox('💧 Hidratación', p.hidratacion, true));
        pairGrid.appendChild(createPairMiniBox('🍎 Colación AM', p.colacion_am, false));

        card.appendChild(top);
        card.appendChild(pairGrid);
        return card;
      }

      // MODO ESTANDAR (1 TIEMPO DE COMIDA ACTIVO)
      // Fila superior unificada: Sala + Regimen a la izquierda, IDDSI Solidos y Liquidos a la misma altura
      const top = document.createElement('div');
      top.className = 'patient-card__top';

      const badges = document.createElement('div');
      badges.className = 'patient-card__badges';

      const bedChip = document.createElement('span');
      bedChip.className = 'bed-chip';
      bedChip.textContent = salaLabel;

      const regChip = document.createElement('span');
      regChip.className = 'regimen-chip';
      regChip.textContent = decodeHtml(p.nombre_regimen);

      badges.appendChild(bedChip);
      badges.appendChild(regChip);

      // Solidos: IDDSI X | Liquidos: IDDSI Y a la misma altura que Sala y Regimen
      const iddsiRow = document.createElement('div');
      iddsiRow.className = 'patient-card__iddsi';

      const solPill = document.createElement('span');
      solPill.className =
        p.nivel_iddsi_solido < 7 ? 'iddsi-pill iddsi-pill--modificado' : 'iddsi-pill';
      solPill.textContent = `Sólidos: IDDSI ${p.nivel_iddsi_solido}`;

      const liqPill = document.createElement('span');
      liqPill.className =
        p.nivel_iddsi_liquido > 0 ? 'iddsi-pill iddsi-pill--modificado' : 'iddsi-pill';
      liqPill.textContent = `Líquidos: IDDSI ${p.nivel_iddsi_liquido}`;

      iddsiRow.appendChild(solPill);
      iddsiRow.appendChild(liqPill);

      top.appendChild(badges);
      top.appendChild(iddsiRow);

      // Nombre: Residente USR-001 (seudonimizado)
      const nameDiv = document.createElement('div');
      nameDiv.className = 'patient-card__name';
      const nameLbl = document.createElement('span');
      nameLbl.className = 'patient-card__name-label';
      nameLbl.textContent = 'Nombre: ';
      const nameVal = document.createElement('span');
      nameVal.textContent = decodeHtml(p.nombre_paciente || p.codigo_ficha);
      nameDiv.appendChild(nameLbl);
      nameDiv.appendChild(nameVal);

      // Preparacion + Observacion completa (grande y sin recortar texto)
      const obsDiv = document.createElement('div');
      obsDiv.className = 'patient-card__obs';
      const prepTxt = decodeHtml(p.detalle_preparacion || '').trim();
      const obsTxt = decodeHtml(p.observacion_alergias || '').trim();
      const obsStrong = document.createElement('strong');
      obsStrong.textContent = 'Observación: ';
      const obsVal = document.createElement('span');
      if (prepTxt && obsTxt) {
        obsVal.textContent = `${prepTxt} • ${obsTxt}`;
      } else {
        obsVal.textContent = obsTxt || prepTxt || 'Sin observaciones especiales.';
      }
      obsDiv.appendChild(obsStrong);
      obsDiv.appendChild(obsVal);

      card.appendChild(top);
      card.appendChild(nameDiv);
      card.appendChild(obsDiv);

      return card;
    }

    function applyPageTransform(num, immediate = false) {
      const refs = domCols[num];
      if (!refs) return;
      const st = colState[num];
      const pageHeight = Math.max(240, refs.viewport.clientHeight - 16);
      const pages = refs.track.children;
      for (let i = 0; i < pages.length; i++) {
        pages[i].style.height = `${pageHeight}px`;
      }
      refs.track.style.transition = immediate
        ? 'none'
        : 'transform 0.85s cubic-bezier(0.22, 1, 0.36, 1)';
      refs.track.style.transform = `translateY(-${st.page * pageHeight}px)`;
      refs.pageLabel.textContent = `${st.page + 1} / ${st.totalPages}`;
    }

    function renderAll(focusPatientId = null) {
      if (focusPatientId) {
        highlightPatientId = focusPatientId;
      }

      [1, 3, 4].forEach((num) => {
        const refs = domCols[num];
        if (!refs) return;
        const mod = modulosData.find((m) => m.numero_modulo === num) || {
          numero_modulo: num,
          capacidad_maxima: 25,
          camas_ocupadas: 0,
          pacientes: []
        };

        const lista = mod.pacientes || [];
        refs.countSpan.textContent = `${lista.length} / ${mod.capacidad_maxima}`;

        const pageHeight = Math.max(240, refs.viewport.clientHeight - 16);
        refs.track.style.transition = 'none';
        refs.track.style.transform = 'translateY(0)';
        refs.track.innerHTML = '';

        const patientPageMap = new Map();

        if (lista.length === 0) {
          const pageEl = document.createElement('div');
          pageEl.className = 'carousel-page';
          pageEl.style.height = `${pageHeight}px`;
          const empty = document.createElement('div');
          empty.className = 'carousel-empty';
          empty.textContent = 'Sin usuarios asignados para este tiempo de comida.';
          pageEl.appendChild(empty);
          refs.track.appendChild(pageEl);
          colState[num].totalPages = 1;
        } else {
          // Paginacion dinamica midiendo la altura real de cada tarjeta para mostrar
          // siempre todas las observaciones completas sin recortes ni espacios desperdiciados
          let pageIdx = 0;
          let currentPage = document.createElement('div');
          currentPage.className = 'carousel-page';
          refs.track.appendChild(currentPage);

          lista.forEach((pac) => {
            const card = createPatientCard(pac);
            currentPage.appendChild(card);

            if (currentPage.children.length > 1 && currentPage.scrollHeight > pageHeight) {
              currentPage.removeChild(card);
              currentPage.style.height = `${pageHeight}px`;
              pageIdx++;
              currentPage = document.createElement('div');
              currentPage.className = 'carousel-page';
              refs.track.appendChild(currentPage);
              currentPage.appendChild(card);
            }

            patientPageMap.set(pac.id_paciente, pageIdx);
          });

          currentPage.style.height = `${pageHeight}px`;
          colState[num].totalPages = Math.max(1, pageIdx + 1);
        }

        if (focusPatientId && patientPageMap.has(focusPatientId)) {
          colState[num].page = patientPageMap.get(focusPatientId);
          elapsedPerCol[num] = 0;
        }
        if (colState[num].page >= colState[num].totalPages) {
          colState[num].page = 0;
        }

        applyPageTransform(num, true);
      });
    }

    function startTicker() {
      if (tickTimer) clearInterval(tickTimer);
      tickTimer = setInterval(() => {
        [1, 3, 4].forEach((num) => {
          const st = colState[num];
          const refs = domCols[num];
          if (!refs) return;

          if (st.totalPages <= 1) {
            refs.progressBar.style.width = '100%';
            return;
          }

          elapsedPerCol[num] += TICK_STEP_MS;
          const pct = Math.min(100, (elapsedPerCol[num] / intervalMs) * 100);
          refs.progressBar.style.width = `${pct}%`;

          if (elapsedPerCol[num] >= intervalMs) {
            elapsedPerCol[num] = 0;
            st.page = (st.page + 1) % st.totalPages;
            applyPageTransform(num, false);
          }
        });
      }, TICK_STEP_MS);
    }

    buildSkeleton();
    startTicker();

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => renderAll(null), 180);
    });

    return {
      setModulos(modulos, focusPatientId = null, tiempoTv = null) {
        modulosData = modulos || [];
        tiempoActivoTv = tiempoTv;
        renderAll(focusPatientId);
      }
    };
  }

  global.CapredenaCarousel = {
    createModulesCarousel
  };
})(window);
