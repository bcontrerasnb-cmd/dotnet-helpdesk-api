const DEFAULT_API_URL = 'https://dotnet-helpdesk-api.onrender.com';
const STORAGE_URL_KEY = 'helpdesk_dotnet_api_url';

let apiBaseUrl = localStorage.getItem(STORAGE_URL_KEY) || DEFAULT_API_URL;
let ticketsCache = [];
let ticketToEscalateId = null;
let currentView = 'table';

const ticketModal = new bootstrap.Modal(document.getElementById('ticketModal'));
const detailModal = new bootstrap.Modal(document.getElementById('detailModal'));
const escalateModal = new bootstrap.Modal(document.getElementById('escalateModal'));
const configModal = new bootstrap.Modal(document.getElementById('configModal'));
const toastInstance = new bootstrap.Toast(document.getElementById('liveToast'), { delay: 2600 });

// Configurar enlace inteligente de retorno al portafolio
(function setupPortfolioReturn() {
  const params = new URLSearchParams(window.location.search);
  const customPortfolio = params.get('portfolio');
  const backBtn = document.getElementById('btnBackPortfolio');

  if (customPortfolio) {
    backBtn.href = customPortfolio;
  } else if (document.referrer && !document.referrer.includes('dotnet-helpdesk-api')) {
    backBtn.href = document.referrer;
  }
})();

function showToast(msg) {
  document.getElementById('toastMessage').textContent = msg;
  toastInstance.show();
}

function logTelemetry(method, path, statusText, ms) {
  document.getElementById('telemetryLog').textContent = `${method} ${apiBaseUrl}${path} → ${statusText}`;
  document.getElementById('telemetryLatency').textContent = `${ms} ms`;
}

function setApiStatus(state, text) {
  const pill = document.getElementById('apiStatusPill');
  const label = document.getElementById('apiStatusText');
  pill.className = `api-status-pill status-${state}`;
  label.textContent = text;
  document.getElementById('btnSwaggerLink').href = `${apiBaseUrl}/index.html`;
}

async function fetchTickets() {
  setApiStatus('connecting', 'Sincronizando .NET API...');
  const t0 = performance.now();
  try {
    const res = await fetch(`${apiBaseUrl}/api/tickets`);
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    ticketsCache = await res.json();

    logTelemetry('GET', '/api/tickets', `${res.status} OK (${ticketsCache.length} registros)`, ms);
    setApiStatus('online', `API Online • ${ms}ms`);
    document.getElementById('loadingBanner').classList.add('d-none');
    applyActiveViewVisibility();
    renderDashboard();
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    logTelemetry('GET', '/api/tickets', 'ERROR DE CONEXIÓN', ms);
    setApiStatus('error', 'API Sin Respuesta');
    document.getElementById('loadingBanner').classList.remove('d-none');
    document.getElementById('tableWrapper').classList.add('d-none');
    document.getElementById('kanbanWrapper').classList.add('d-none');
    document.getElementById('loadingBanner').innerHTML = `
      <div class="text-danger mb-2"><i class="bi bi-exclamation-octagon fs-2"></i></div>
      <p class="fw-bold mb-1">No se pudo conectar con ${apiBaseUrl}</p>
      <small class="text-muted d-block mb-3">Si el servicio gratuito estaba en reposo, pulsa reintentar.</small>
      <button class="btn btn-indigo btn-sm px-3" onclick="fetchTickets()">Reintentar Conexión</button>
    `;
  }
}

function applyActiveViewVisibility() {
  const tableWrap = document.getElementById('tableWrapper');
  const kanbanWrap = document.getElementById('kanbanWrapper');
  const btnTable = document.getElementById('btnViewTable');
  const btnKanban = document.getElementById('btnViewKanban');

  if (currentView === 'table') {
    tableWrap.classList.remove('d-none');
    kanbanWrap.classList.add('d-none');
    btnTable.classList.add('active');
    btnKanban.classList.remove('active');
  } else {
    tableWrap.classList.add('d-none');
    kanbanWrap.classList.remove('d-none');
    btnTable.classList.remove('active');
    btnKanban.classList.add('active');
  }
}

function getFilteredTickets() {
  const search = document.getElementById('searchInput').value.toLowerCase().trim();
  const filterEstado = document.getElementById('filterEstado').value;
  const filterPrioridad = document.getElementById('filterPrioridad').value;

  return ticketsCache.filter(t => {
    const matchEstado = filterEstado === 'Todos' || t.estado === filterEstado;
    const matchPrio = filterPrioridad === 'Todas' || t.prioridad === filterPrioridad;
    const matchText = !search ||
      (t.titulo || '').toLowerCase().includes(search) ||
      (t.descripcion || '').toLowerCase().includes(search) ||
      (t.usuarioAsignado || '').toLowerCase().includes(search) ||
      `#${t.id}`.includes(search);
    return matchEstado && matchPrio && matchText;
  });
}

function renderDashboard() {
  const abiertos = ticketsCache.filter(t => t.estado === 'Abierto' || t.estado === 'EnProceso').length;
  const escalados = ticketsCache.filter(t => t.estado === 'EscaladoNivel2').length;
  const resueltos = ticketsCache.filter(t => t.estado === 'Resuelto' || t.estado === 'Cerrado').length;

  document.getElementById('kpiTotal').textContent = ticketsCache.length;
  document.getElementById('kpiAbiertos').textContent = abiertos;
  document.getElementById('kpiEscalados').textContent = escalados;
  document.getElementById('kpiResueltos').textContent = resueltos;

  const filtered = getFilteredTickets();
  renderTable(filtered);
  renderKanban(filtered);
}

function renderTable(filtered) {
  const tbody = document.getElementById('ticketsTableBody');
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-5 text-muted">No hay tickets que coincidan con el filtro actual.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(t => `
    <tr>
      <td>
        <button class="btn btn-link p-0 fw-bold text-indigo text-decoration-none" onclick="openDetailModal(${t.id})">#${t.id}</button>
      </td>
      <td style="max-width: 330px; cursor: pointer;" onclick="openDetailModal(${t.id})">
        <div class="fw-semibold text-dark">${escapeHtml(t.titulo)}</div>
        <div class="small text-muted text-truncate">${escapeHtml(t.descripcion)}</div>
      </td>
      <td>${renderPriorityBadge(t.prioridad)}</td>
      <td>${renderEstadoPill(t.estado)}</td>
      <td>${renderSpecialist(t.usuarioAsignado)}</td>
      <td class="small text-muted">${formatDate(t.fechaCreacion)}</td>
      <td class="text-end">
        <div class="d-inline-flex gap-1">
          ${t.estado !== 'EscaladoNivel2' && t.estado !== 'Resuelto' && t.estado !== 'Cerrado' ? `
            <button class="btn btn-outline-warning btn-sm" onclick="openEscalateModal(${t.id})" title="Escalar a Nivel 2">
              <i class="bi bi-arrow-up-right-circle"></i> N2
            </button>` : ''}
          ${t.estado !== 'Resuelto' && t.estado !== 'Cerrado' ? `
            <button class="btn btn-outline-success btn-sm" onclick="quickChangeState(${t.id}, 'Resuelto')" title="Marcar Resuelto">
              <i class="bi bi-check2-lg"></i>
            </button>` : ''}
          <button class="btn btn-outline-secondary btn-sm" onclick="openDetailModal(${t.id})" title="Inspeccionar ticket">
            <i class="bi bi-eye"></i>
          </button>
          <button class="btn btn-outline-primary btn-sm" onclick="openEditModal(${t.id})" title="Editar ticket">
            <i class="bi bi-pencil-square"></i>
          </button>
          <button class="btn btn-outline-danger btn-sm" onclick="deleteTicket(${t.id})" title="Eliminar ticket">
            <i class="bi bi-trash3"></i>
          </button>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderKanban(filtered) {
  const columns = [
    { key: 'Abierto', title: 'Abierto', badge: 'bg-info-subtle text-info-emphasis' },
    { key: 'EnProceso', title: 'En Proceso', badge: 'bg-primary-subtle text-primary' },
    { key: 'EscaladoNivel2', title: 'Escalado Nivel 2', badge: 'bg-warning-subtle text-warning-emphasis' },
    { key: 'Resuelto', title: 'Resuelto / Cerrado', badge: 'bg-success-subtle text-success' }
  ];

  const container = document.getElementById('kanbanColumns');
  container.innerHTML = columns.map(col => {
    const items = filtered.filter(t =>
      col.key === 'Resuelto' ? (t.estado === 'Resuelto' || t.estado === 'Cerrado') : t.estado === col.key
    );

    return `
      <div class="col-12 col-md-6 col-xl-3">
        <div class="kanban-col">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <span class="fw-bold small text-dark">${col.title}</span>
            <span class="badge rounded-pill ${col.badge}">${items.length}</span>
          </div>
          ${items.length === 0 ? `<div class="text-center text-muted small py-4">Sin incidencias</div>` : ''}
          ${items.map(t => `
            <div class="kanban-ticket-card prio-left-${t.prioridad}">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <span class="fw-bold text-indigo small" style="cursor:pointer" onclick="openDetailModal(${t.id})">#${t.id}</span>
                ${renderPriorityBadge(t.prioridad)}
              </div>
              <div class="fw-semibold text-dark small mb-1" style="cursor:pointer" onclick="openDetailModal(${t.id})">${escapeHtml(t.titulo)}</div>
              <p class="text-muted mb-2" style="font-size: 0.74rem; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">
                ${escapeHtml(t.descripcion)}
              </p>
              <div class="d-flex justify-content-between align-items-center pt-2 border-top">
                ${renderSpecialist(t.usuarioAsignado)}
                <div class="btn-group btn-group-sm">
                  ${t.estado === 'Abierto' ? `<button class="btn btn-outline-primary py-0 px-2" onclick="quickChangeState(${t.id}, 'EnProceso')" title="Tomar ticket">Atender</button>` : ''}
                  ${t.estado !== 'EscaladoNivel2' && t.estado !== 'Resuelto' && t.estado !== 'Cerrado' ? `<button class="btn btn-outline-warning py-0 px-2" onclick="openEscalateModal(${t.id})" title="Escalar N2">N2</button>` : ''}
                  ${t.estado !== 'Resuelto' && t.estado !== 'Cerrado' ? `<button class="btn btn-outline-success py-0 px-2" onclick="quickChangeState(${t.id}, 'Resuelto')" title="Resolver">✓</button>` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function renderSpecialist(name) {
  if (!name) {
    return `<span class="small text-muted fst-italic">Sin asignar</span>`;
  }
  const initials = name.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase();
  return `
    <span class="d-inline-flex align-items-center gap-1 small fw-medium text-dark">
      <span class="avatar-initials">${escapeHtml(initials)}</span>
      <span>${escapeHtml(name)}</span>
    </span>
  `;
}

function renderPriorityBadge(p) {
  const map = {
    Critica: 'bg-danger-subtle text-danger border border-danger-subtle',
    Alta: 'bg-warning-subtle text-warning-emphasis border border-warning-subtle',
    Media: 'bg-info-subtle text-info-emphasis border border-info-subtle',
    Baja: 'bg-light text-secondary border'
  };
  const label = p === 'Critica' ? 'Crítica' : p;
  return `<span class="badge rounded-pill px-2 py-1 ${map[p] || map.Media}">${label}</span>`;
}

function renderEstadoPill(e) {
  const map = {
    Abierto: { cls: 'st-abierto', label: 'Abierto' },
    EnProceso: { cls: 'st-enproceso', label: 'En Proceso' },
    EscaladoNivel2: { cls: 'st-escalado', label: 'Escalado N2' },
    Resuelto: { cls: 'st-resuelto', label: 'Resuelto' },
    Cerrado: { cls: 'st-cerrado', label: 'Cerrado' }
  };
  const item = map[e] || { cls: 'st-abierto', label: e };
  return `<span class="state-pill ${item.cls}">${item.label}</span>`;
}

function formatDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleDateString('es-CL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

// Botón Probar Demo (1 Clic) - crea una incidencia realista en vivo
const demoSamples = [
  { titulo: 'Latencia elevada en enlace fibra Bodega Sur', descripcion: 'Pérdida de paquetes del 18% detectada en monitoreo SNMP.', prioridad: 'Alta', usuarioAsignado: 'Bastian Contreras' },
  { titulo: 'Impresora térmica de etiquetas sin respuesta', descripcion: 'Cola de despacho detenida en estación de embalaje 2.', prioridad: 'Critica', usuarioAsignado: 'Carlos Mendoza' },
  { titulo: 'Solicitud acceso VPN para auditoría externa', descripcion: 'Habilitar perfil temporal de solo lectura por 48 horas.', prioridad: 'Media', usuarioAsignado: 'Andrea Rojas' },
  { titulo: 'Actualización de agente antivirus en sala capacitación', descripcion: 'Despliegue preventivo en 15 estaciones de trabajo.', prioridad: 'Baja', usuarioAsignado: null }
];

document.getElementById('btnQuickDemo').addEventListener('click', async () => {
  const sample = demoSamples[Math.floor(Math.random() * demoSamples.length)];
  const t0 = performance.now();
  try {
    const res = await fetch(`${apiBaseUrl}/api/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sample)
    });
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) throw new Error();
    const created = await res.json();
    logTelemetry('POST', '/api/tickets', `${res.status} Created (Ticket #${created.id})`, ms);
    showToast(`Ticket demo #${created.id} creado en .NET 10`);
    await fetchTickets();
  } catch {
    showToast('No se pudo crear el ticket demo');
  }
});

// Inspeccionar Ticket
window.openDetailModal = (id) => {
  const t = ticketsCache.find(item => item.id === id);
  if (!t) return;

  document.getElementById('detailIdBadge').textContent = `#${t.id}`;
  document.getElementById('detailTitle').textContent = t.titulo;
  document.getElementById('detailBadges').innerHTML = `${renderPriorityBadge(t.prioridad)} ${renderEstadoPill(t.estado)}`;
  document.getElementById('detailDescription').textContent = t.descripcion;
  document.getElementById('detailAssignee').textContent = t.usuarioAsignado || 'Sin asignar';
  document.getElementById('detailCreated').textContent = formatDate(t.fechaCreacion);

  const states = ['Abierto', 'EnProceso', 'EscaladoNivel2', 'Resuelto', 'Cerrado'];
  document.getElementById('detailQuickStates').innerHTML = states.map(st => `
    <button class="btn btn-sm ${t.estado === st ? 'btn-indigo' : 'btn-outline-secondary'}"
      onclick="quickChangeState(${t.id}, '${st}', true)">
      ${st}
    </button>
  `).join('');

  detailModal.show();
};

// Cambio rápido de estado (PUT)
window.quickChangeState = async (id, nuevoEstado, closeDetail = false) => {
  const t = ticketsCache.find(item => item.id === id);
  if (!t) return;

  const t0 = performance.now();
  try {
    const res = await fetch(`${apiBaseUrl}/api/tickets/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...t, estado: nuevoEstado })
    });
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) throw new Error();
    logTelemetry('PUT', `/api/tickets/${id}`, `${res.status} No Content (${nuevoEstado})`, ms);
    if (closeDetail) detailModal.hide();
    showToast(`Ticket #${id} → ${nuevoEstado}`);
    await fetchTickets();
  } catch {
    showToast('Error al actualizar estado');
  }
};

// Modal Nuevo Ticket
document.getElementById('btnNewTicket').addEventListener('click', () => {
  document.getElementById('ticketModalTitle').textContent = 'Nuevo Ticket de Soporte';
  document.getElementById('ticketId').value = '';
  document.getElementById('ticketTitulo').value = '';
  document.getElementById('ticketDescripcion').value = '';
  document.getElementById('ticketPrioridad').value = 'Media';
  document.getElementById('ticketEstado').value = 'Abierto';
  document.getElementById('ticketAsignado').value = '';
  document.getElementById('estadoFieldGroup').classList.add('d-none');
  ticketModal.show();
});

// Modal Editar Ticket
window.openEditModal = (id) => {
  const t = ticketsCache.find(item => item.id === id);
  if (!t) return;

  document.getElementById('ticketModalTitle').textContent = `Editar Ticket #${t.id}`;
  document.getElementById('ticketId').value = t.id;
  document.getElementById('ticketFecha').value = t.fechaCreacion;
  document.getElementById('ticketTitulo').value = t.titulo;
  document.getElementById('ticketDescripcion').value = t.descripcion;
  document.getElementById('ticketPrioridad').value = t.prioridad;
  document.getElementById('ticketEstado').value = t.estado;
  document.getElementById('ticketAsignado').value = t.usuarioAsignado || '';
  document.getElementById('estadoFieldGroup').classList.remove('d-none');
  ticketModal.show();
};

// Guardar (POST o PUT)
document.getElementById('btnSaveTicket').addEventListener('click', async () => {
  const id = document.getElementById('ticketId').value;
  const titulo = document.getElementById('ticketTitulo').value.trim();
  const descripcion = document.getElementById('ticketDescripcion').value.trim();
  const prioridad = document.getElementById('ticketPrioridad').value;
  const estado = document.getElementById('ticketEstado').value;
  const usuarioAsignado = document.getElementById('ticketAsignado').value || null;

  if (!titulo || !descripcion) {
    showToast('Completa título y descripción');
    return;
  }

  const t0 = performance.now();
  try {
    if (!id) {
      const res = await fetch(`${apiBaseUrl}/api/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ titulo, descripcion, prioridad, usuarioAsignado })
      });
      const ms = Math.round(performance.now() - t0);
      if (!res.ok) throw new Error();
      logTelemetry('POST', '/api/tickets', `${res.status} Created`, ms);
      showToast('Ticket creado en SQLite');
    } else {
      const numericId = parseInt(id, 10);
      const fechaCreacion = document.getElementById('ticketFecha').value;
      const res = await fetch(`${apiBaseUrl}/api/tickets/${numericId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: numericId,
          titulo,
          descripcion,
          fechaCreacion,
          estado,
          prioridad,
          usuarioAsignado
        })
      });
      const ms = Math.round(performance.now() - t0);
      if (!res.ok) throw new Error();
      logTelemetry('PUT', `/api/tickets/${numericId}`, `${res.status} No Content`, ms);
      showToast(`Ticket #${numericId} actualizado`);
    }
    ticketModal.hide();
    await fetchTickets();
  } catch {
    showToast('Error al guardar el ticket en la API');
  }
});

// Escalar a Nivel 2
window.openEscalateModal = (id) => {
  ticketToEscalateId = id;
  document.getElementById('escalateTicketLabel').textContent = `#${id}`;
  escalateModal.show();
};

document.getElementById('btnConfirmEscalate').addEventListener('click', async () => {
  if (!ticketToEscalateId) return;
  const specialist = document.getElementById('escalateSpecialist').value;
  const t0 = performance.now();

  try {
    const res = await fetch(`${apiBaseUrl}/api/tickets/${ticketToEscalateId}/escalar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(specialist)
    });
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) throw new Error();
    logTelemetry('PUT', `/api/tickets/${ticketToEscalateId}/escalar`, `${res.status} OK (Escalado N2)`, ms);
    escalateModal.hide();
    showToast(`Ticket #${ticketToEscalateId} escalado a Nivel 2`);
    await fetchTickets();
  } catch {
    showToast('Error al escalar el ticket');
  }
});

// Eliminar
window.deleteTicket = async (id) => {
  if (!confirm(`¿Eliminar permanentemente el ticket #${id}?`)) return;
  const t0 = performance.now();
  try {
    const res = await fetch(`${apiBaseUrl}/api/tickets/${id}`, { method: 'DELETE' });
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) throw new Error();
    logTelemetry('DELETE', `/api/tickets/${id}`, `${res.status} No Content`, ms);
    showToast(`Ticket #${id} eliminado`);
    await fetchTickets();
  } catch {
    showToast('Error al eliminar ticket');
  }
};

// Configuración URL Render
document.getElementById('btnConfigApi').addEventListener('click', () => {
  document.getElementById('apiBaseInput').value = apiBaseUrl;
  configModal.show();
});

document.getElementById('btnSaveApiUrl').addEventListener('click', () => {
  const val = document.getElementById('apiBaseInput').value.trim().replace(/\/+$/, '');
  if (val) {
    apiBaseUrl = val;
    localStorage.setItem(STORAGE_URL_KEY, apiBaseUrl);
    configModal.hide();
    fetchTickets();
  }
});

document.getElementById('btnResetApiUrl').addEventListener('click', () => {
  apiBaseUrl = DEFAULT_API_URL;
  localStorage.removeItem(STORAGE_URL_KEY);
  document.getElementById('apiBaseInput').value = apiBaseUrl;
  configModal.hide();
  fetchTickets();
});

// Switcher de vista y filtros
document.getElementById('btnViewTable').addEventListener('click', () => {
  currentView = 'table';
  applyActiveViewVisibility();
});

document.getElementById('btnViewKanban').addEventListener('click', () => {
  currentView = 'kanban';
  applyActiveViewVisibility();
});

document.getElementById('searchInput').addEventListener('input', renderDashboard);
document.getElementById('filterEstado').addEventListener('change', renderDashboard);
document.getElementById('filterPrioridad').addEventListener('change', renderDashboard);
document.getElementById('btnRefresh').addEventListener('click', fetchTickets);

// Inicializar
fetchTickets();
