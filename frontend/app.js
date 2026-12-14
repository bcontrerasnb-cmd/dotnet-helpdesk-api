const DEFAULT_API_URL = 'https://dotnet-helpdesk-api.onrender.com';
const STORAGE_URL_KEY = 'helpdesk_dotnet_api_url';

let apiBaseUrl = localStorage.getItem(STORAGE_URL_KEY) || DEFAULT_API_URL;
let ticketsCache = [];
let ticketToEscalateId = null;

const ticketModal = new bootstrap.Modal(document.getElementById('ticketModal'));
const escalateModal = new bootstrap.Modal(document.getElementById('escalateModal'));
const configModal = new bootstrap.Modal(document.getElementById('configModal'));
const toastInstance = new bootstrap.Toast(document.getElementById('liveToast'), { delay: 2600 });

function showToast(msg) {
  document.getElementById('toastMessage').textContent = msg;
  toastInstance.show();
}

function setApiStatus(state, text) {
  const pill = document.getElementById('apiStatusPill');
  const label = document.getElementById('apiStatusText');
  pill.className = `api-status-pill status-${state}`;
  label.textContent = text;
  document.getElementById('btnSwaggerLink').href = `${apiBaseUrl}/`;
}

async function fetchTickets() {
  setApiStatus('connecting', 'Sincronizando .NET API...');
  try {
    const res = await fetch(`${apiBaseUrl}/api/tickets`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    ticketsCache = await res.json();

    setApiStatus('online', 'API .NET 10 Online');
    document.getElementById('loadingBanner').classList.add('d-none');
    document.getElementById('tableWrapper').classList.remove('d-none');
    renderDashboard();
  } catch (err) {
    console.error('Error conectando con HelpdeskAPI:', err);
    setApiStatus('error', 'API Sin Respuesta');
    document.getElementById('loadingBanner').innerHTML = `
      <div class="text-danger mb-2"><i class="bi bi-exclamation-octagon fs-2"></i></div>
      <p class="fw-bold mb-1">No se pudo conectar con ${apiBaseUrl}</p>
      <small class="text-muted d-block mb-3">Verifica que el servicio en Render esté en estado Live o actualiza la URL arriba.</small>
      <button class="btn btn-indigo btn-sm px-3" onclick="fetchTickets()">Reintentar Conexión</button>
    `;
  }
}

function renderDashboard() {
  // Actualizar KPIs
  const abiertos = ticketsCache.filter(t => t.estado === 'Abierto' || t.estado === 'EnProceso').length;
  const escalados = ticketsCache.filter(t => t.estado === 'EscaladoNivel2').length;
  const resueltos = ticketsCache.filter(t => t.estado === 'Resuelto' || t.estado === 'Cerrado').length;

  document.getElementById('kpiTotal').textContent = ticketsCache.length;
  document.getElementById('kpiAbiertos').textContent = abiertos;
  document.getElementById('kpiEscalados').textContent = escalados;
  document.getElementById('kpiResueltos').textContent = resueltos;

  // Filtrar tabla
  const search = document.getElementById('searchInput').value.toLowerCase().trim();
  const filterEstado = document.getElementById('filterEstado').value;

  const filtered = ticketsCache.filter(t => {
    const matchEstado = filterEstado === 'Todos' || t.estado === filterEstado;
    const matchText = !search ||
      (t.titulo || '').toLowerCase().includes(search) ||
      (t.descripcion || '').toLowerCase().includes(search) ||
      (t.usuarioAsignado || '').toLowerCase().includes(search);
    return matchEstado && matchText;
  });

  const tbody = document.getElementById('ticketsTableBody');
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-5 text-muted">No hay tickets que coincidan con el filtro actual.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(t => `
    <tr>
      <td class="fw-bold text-indigo">#${t.id}</td>
      <td style="max-width: 340px;">
        <div class="fw-semibold text-dark">${escapeHtml(t.titulo)}</div>
        <div class="small text-muted text-truncate">${escapeHtml(t.descripcion)}</div>
      </td>
      <td>${renderPriorityBadge(t.prioridad)}</td>
      <td>${renderEstadoPill(t.estado)}</td>
      <td>
        <span class="small fw-medium ${t.usuarioAsignado ? 'text-dark' : 'text-muted fst-italic'}">
          <i class="bi bi-person-badge me-1"></i>${escapeHtml(t.usuarioAsignado || 'Sin asignar')}
        </span>
      </td>
      <td class="small text-muted">${formatDate(t.fechaCreacion)}</td>
      <td class="text-end">
        <div class="d-inline-flex gap-1">
          ${t.estado !== 'EscaladoNivel2' && t.estado !== 'Resuelto' && t.estado !== 'Cerrado' ? `
            <button class="btn btn-outline-warning btn-sm" onclick="openEscalateModal(${t.id})" title="Escalar a Nivel 2 (PUT /escalar)">
              <i class="bi bi-arrow-up-right-circle"></i> Escalar N2
            </button>` : ''}
          ${t.estado !== 'Resuelto' && t.estado !== 'Cerrado' ? `
            <button class="btn btn-outline-success btn-sm" onclick="resolveTicket(${t.id})" title="Marcar como Resuelto">
              <i class="bi bi-check2-lg"></i>
            </button>` : ''}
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

// Abrir modal Nuevo Ticket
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

// Abrir modal Editar Ticket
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

  try {
    if (!id) {
      const res = await fetch(`${apiBaseUrl}/api/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ titulo, descripcion, prioridad, usuarioAsignado })
      });
      if (!res.ok) throw new Error();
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
      if (!res.ok) throw new Error();
      showToast(`Ticket #${numericId} actualizado`);
    }
    ticketModal.hide();
    await fetchTickets();
  } catch {
    showToast('Error al guardar el ticket en la API');
  }
});

// Regla de negocio: Escalar a Nivel 2 (PUT /api/tickets/{id}/escalar)
window.openEscalateModal = (id) => {
  ticketToEscalateId = id;
  document.getElementById('escalateTicketLabel').textContent = `#${id}`;
  escalateModal.show();
};

document.getElementById('btnConfirmEscalate').addEventListener('click', async () => {
  if (!ticketToEscalateId) return;
  const specialist = document.getElementById('escalateSpecialist').value;

  try {
    const res = await fetch(`${apiBaseUrl}/api/tickets/${ticketToEscalateId}/escalar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(specialist)
    });
    if (!res.ok) throw new Error();
    escalateModal.hide();
    showToast(`Ticket #${ticketToEscalateId} escalado a Nivel 2`);
    await fetchTickets();
  } catch {
    showToast('Error al escalar el ticket');
  }
});

// Resolver rápido
window.resolveTicket = async (id) => {
  const t = ticketsCache.find(item => item.id === id);
  if (!t) return;

  try {
    const res = await fetch(`${apiBaseUrl}/api/tickets/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...t, estado: 'Resuelto' })
    });
    if (!res.ok) throw new Error();
    showToast(`Ticket #${id} marcado como Resuelto`);
    await fetchTickets();
  } catch {
    showToast('Error al actualizar estado');
  }
};

// Eliminar (DELETE)
window.deleteTicket = async (id) => {
  if (!confirm(`¿Eliminar permanentemente el ticket #${id}?`)) return;
  try {
    const res = await fetch(`${apiBaseUrl}/api/tickets/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error();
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

// Eventos de filtros
document.getElementById('searchInput').addEventListener('input', renderDashboard);
document.getElementById('filterEstado').addEventListener('change', renderDashboard);
document.getElementById('btnRefresh').addEventListener('click', fetchTickets);

// Inicializar
fetchTickets();

