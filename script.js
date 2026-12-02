import { Student } from './models.js';

const PAGE_SIZE = 6;
const TOKEN_KEY = 'campusdesk_session_token';

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || '',
  students: [],
  filtered: [],
  page: 1,
  editingRecord: null
};

const els = {
  authView: document.getElementById('auth-view'),
  workspaceView: document.getElementById('workspace-view'),
  loginForm: document.getElementById('login-form'),
  loginError: document.getElementById('login-error'),
  logoutBtn: document.getElementById('logout-btn'),
  currentDate: document.getElementById('current-date'),
  activeCrumb: document.getElementById('active-crumb'),
  navItems: document.querySelectorAll('.nav-item'),
  tabs: {
    students: document.getElementById('tab-students'),
    overview: document.getElementById('tab-overview'),
    departments: document.getElementById('tab-departments'),
    backups: document.getElementById('tab-backups')
  },
  statTotal: document.getElementById('stat-total'),
  statDepartments: document.getElementById('stat-departments'),
  statActive: document.getElementById('stat-active'),
  statSemesters: document.getElementById('stat-semesters'),
  recordCountBadge: document.getElementById('record-count-badge'),
  searchInput: document.getElementById('search-input'),
  deptFilter: document.getElementById('department-filter'),
  semFilter: document.getElementById('semester-filter'),
  tbody: document.getElementById('student-tbody'),
  emptyState: document.getElementById('empty-state'),
  paginationInfo: document.getElementById('pagination-info'),
  prevPageBtn: document.getElementById('prev-page-btn'),
  nextPageBtn: document.getElementById('next-page-btn'),
  studentModal: document.getElementById('student-modal'),
  studentForm: document.getElementById('student-form'),
  modalTitle: document.getElementById('modal-title'),
  formError: document.getElementById('form-error'),
  inspectModal: document.getElementById('inspect-modal'),
  inspectTitle: document.getElementById('inspect-title'),
  inspectDetails: document.getElementById('inspect-details'),
  overviewBreakdown: document.getElementById('overview-breakdown'),
  departmentCards: document.getElementById('department-cards'),
  importForm: document.getElementById('import-json-form'),
  backupFileInput: document.getElementById('backup-file-input'),
  importFeedback: document.getElementById('import-feedback')
};

async function apiFetch(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`/api${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && path !== '/auth/login') {
    clearSession();
    throw new Error('Session expired. Please sign in again.');
  }

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }

  return data;
}

function setSession(token) {
  state.token = token;
  sessionStorage.setItem(TOKEN_KEY, token);
  els.authView.hidden = true;
  els.workspaceView.hidden = false;
}

function clearSession() {
  state.token = '';
  state.students = [];
  sessionStorage.removeItem(TOKEN_KEY);
  els.workspaceView.hidden = true;
  els.authView.hidden = false;
}

function getInitials(name) {
  return String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'ST';
}

function updateSummaryStats() {
  const total = state.students.length;
  const departments = new Set(state.students.map((s) => s.department));
  const active = state.students.filter((s) => s.status === 'Active').length;
  const semesters = new Set(state.students.map((s) => s.semester));

  els.statTotal.textContent = String(total);
  els.statDepartments.textContent = String(departments.size);
  els.statActive.textContent = String(active);
  els.statSemesters.textContent = String(semesters.size);
  els.recordCountBadge.textContent = `${total} record${total === 1 ? '' : 's'}`;

  const currentDept = els.deptFilter.value;
  const currentSem = els.semFilter.value;

  els.deptFilter.innerHTML = '<option value="">All departments</option>' +
    [...departments].sort().map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
  els.deptFilter.value = departments.has(currentDept) ? currentDept : '';

  els.semFilter.innerHTML = '<option value="">All semesters</option>' +
    [...semesters].sort().map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  els.semFilter.value = semesters.has(currentSem) ? currentSem : '';
}

function applyFilters() {
  const query = els.searchInput.value.trim().toLowerCase();
  const dept = els.deptFilter.value;
  const sem = els.semFilter.value;

  state.filtered = state.students.filter((s) => {
    const matchesQuery = !query || s.name.toLowerCase().includes(query) || s.studentId.toLowerCase().includes(query) || (s.email && s.email.toLowerCase().includes(query));
    const matchesDept = !dept || s.department === dept;
    const matchesSem = !sem || s.semester === sem;
    return matchesQuery && matchesDept && matchesSem;
  });

  const totalPages = Math.max(1, Math.ceil(state.filtered.length / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;
  renderTable();
}

function renderTable() {
  const total = state.filtered.length;
  const startIdx = (state.page - 1) * PAGE_SIZE;
  const pageItems = state.filtered.slice(startIdx, startIdx + PAGE_SIZE);

  els.tbody.innerHTML = '';
  els.emptyState.hidden = total > 0;

  for (const student of pageItems) {
    const tr = document.createElement('tr');
    const badgeClass = student.status === 'Active' ? 'status-badge' : 'status-badge inactive';

    tr.innerHTML = `
      <td>
        <div class="student-cell">
          <span class="avatar-initials">${escapeHtml(getInitials(student.name))}</span>
          <div>
            <strong>${escapeHtml(student.name)}</strong>
            <span class="student-email">${escapeHtml(student.email || 'No email')}</span>
          </div>
        </div>
      </td>
      <td><code>${escapeHtml(student.studentId)}</code></td>
      <td>${escapeHtml(student.department)}</td>
      <td>${escapeHtml(student.semester)}</td>
      <td><span class="${badgeClass}">${escapeHtml(student.status)}</span></td>
      <td class="text-right">
        <div class="row-actions">
          <button type="button" class="btn btn-outline btn-sm" data-action="view">View</button>
          <button type="button" class="btn btn-outline btn-sm" data-action="edit">Edit</button>
          <button type="button" class="btn btn-outline btn-sm btn-danger" data-action="delete">Delete</button>
        </div>
      </td>
    `;

    tr.querySelector('[data-action="view"]').addEventListener('click', () => openInspectModal(student));
    tr.querySelector('[data-action="edit"]').addEventListener('click', () => openEditModal(student));
    tr.querySelector('[data-action="delete"]').addEventListener('click', () => handleDelete(student));
    els.tbody.appendChild(tr);
  }

  const from = total === 0 ? 0 : startIdx + 1;
  const to = Math.min(startIdx + PAGE_SIZE, total);
  els.paginationInfo.textContent = `Showing ${from}–${to} of ${total}`;
  els.prevPageBtn.disabled = state.page <= 1;
  els.nextPageBtn.disabled = startIdx + PAGE_SIZE >= total;
}

function renderSecondaryTabs() {
  const statusCounts = {};
  const deptCounts = {};
  for (const s of state.students) {
    statusCounts[s.status] = (statusCounts[s.status] || 0) + 1;
    deptCounts[s.department] = (deptCounts[s.department] || 0) + 1;
  }

  els.overviewBreakdown.innerHTML = Object.entries(statusCounts)
    .map(([status, count]) => `<div class="mini-card"><span class="stat-label">${escapeHtml(status)}</span><strong class="stat-value">${count}</strong></div>`)
    .join('') || '<p class="muted">No records available.</p>';

  els.departmentCards.innerHTML = Object.entries(deptCounts)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dept, count]) => `<div class="mini-card"><strong>${escapeHtml(dept)}</strong><p class="muted">${count} enrolled student${count === 1 ? '' : 's'}</p><button type="button" class="btn btn-outline btn-sm" data-dept="${escapeHtml(dept)}">Filter directory</button></div>`)
    .join('') || '<p class="muted">No departments recorded yet.</p>';

  els.departmentCards.querySelectorAll('[data-dept]').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.deptFilter.value = btn.dataset.dept;
      switchTab('students');
      state.page = 1;
      applyFilters();
    });
  });
}

async function loadStudents() {
  const data = await apiFetch('/students');
  state.students = Array.isArray(data.students) ? data.students : [];
  updateSummaryStats();
  applyFilters();
  renderSecondaryTabs();
}

function openAddModal() {
  state.editingRecord = null;
  els.modalTitle.textContent = 'Add Student';
  els.studentForm.reset();
  document.getElementById('field-studentId').disabled = false;
  els.formError.hidden = true;
  els.studentModal.showModal();
}

function openEditModal(student) {
  state.editingRecord = student;
  els.modalTitle.textContent = `Edit ${student.name}`;
  els.formError.hidden = true;
  document.getElementById('field-studentId').value = student.studentId;
  document.getElementById('field-studentId').disabled = true;
  document.getElementById('field-name').value = student.name;
  document.getElementById('field-department').value = student.department;
  document.getElementById('field-semester').value = student.semester;
  document.getElementById('field-status').value = student.status;
  document.getElementById('field-email').value = student.email || '';
  document.getElementById('field-phone').value = student.phone || '';
  document.getElementById('field-address').value = student.address || '';
  els.studentModal.showModal();
}

function openInspectModal(student) {
  els.inspectTitle.textContent = `${student.name} (${student.studentId})`;
  const rows = [
    ['Student ID', student.studentId],
    ['Full Name', student.name],
    ['Department', student.department],
    ['Semester', student.semester],
    ['Status', student.status],
    ['Email', student.email || '—'],
    ['Phone', student.phone || '—'],
    ['Address', student.address || '—']
  ];
  els.inspectDetails.innerHTML = rows.map(([label, val]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(val)}</dd>`).join('');
  els.inspectModal.showModal();
}

async function handleDelete(student) {
  if (!window.confirm(`Delete student record for ${student.name} (${student.studentId})?`)) return;
  try {
    await apiFetch(`/students/${encodeURIComponent(student.idKey)}`, {
      method: 'DELETE',
      body: JSON.stringify({ revision: student.revision })
    });
    await loadStudents();
  } catch (err) {
    alert(err.message);
  }
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportCsv() {
  const headers = ['Student ID', 'Name', 'Department', 'Semester', 'Status', 'Email', 'Phone', 'Address'];
  const escapeCsv = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
  const lines = [
    headers.join(','),
    ...state.students.map((s) => [s.studentId, s.name, s.department, s.semester, s.status, s.email, s.phone, s.address].map(escapeCsv).join(','))
  ];
  downloadFile(`campusdesk-students-${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
}

function exportJsonBackup() {
  const payload = {
    app: 'CampusDesk',
    version: 1,
    exportedAt: new Date().toISOString(),
    records: state.students.map(({ revision, idKey, ...rest }) => rest)
  };
  downloadFile(`campusdesk-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json');
}

function switchTab(tabName) {
  els.navItems.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));
  Object.entries(els.tabs).forEach(([key, section]) => { section.hidden = key !== tabName; });
  const labelMap = { students: 'Students', overview: 'Overview', departments: 'Departments', backups: 'Data & backups' };
  els.activeCrumb.textContent = labelMap[tabName] || 'Students';
}

function escapeHtml(str) {
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

els.loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  els.loginError.hidden = true;
  try {
    const res = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password: document.getElementById('admin-password').value })
    });
    els.loginForm.reset();
    setSession(res.token);
    await loadStudents();
  } catch (err) {
    els.loginError.textContent = err.message;
    els.loginError.hidden = false;
  }
});

els.logoutBtn.addEventListener('click', async () => {
  try { await apiFetch('/auth/logout', { method: 'POST' }); } catch (_) {}
  clearSession();
});

els.navItems.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
document.getElementById('open-add-modal-btn').addEventListener('click', openAddModal);
document.getElementById('close-modal-btn').addEventListener('click', () => els.studentModal.close());
document.getElementById('cancel-modal-btn').addEventListener('click', () => els.studentModal.close());
document.getElementById('close-inspect-btn').addEventListener('click', () => els.inspectModal.close());
document.getElementById('done-inspect-btn').addEventListener('click', () => els.inspectModal.close());

els.studentForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  els.formError.hidden = true;
  const rawPayload = {
    studentId: document.getElementById('field-studentId').value,
    name: document.getElementById('field-name').value,
    department: document.getElementById('field-department').value,
    semester: document.getElementById('field-semester').value,
    status: document.getElementById('field-status').value,
    email: document.getElementById('field-email').value,
    phone: document.getElementById('field-phone').value,
    address: document.getElementById('field-address').value,
    revision: state.editingRecord?.revision || null
  };

  try {
    const validatedStudent = new Student(rawPayload);
    if (state.editingRecord) {
      await apiFetch(`/students/${encodeURIComponent(state.editingRecord.idKey)}`, {
        method: 'PUT',
        body: JSON.stringify({ ...validatedStudent.toJSON(), revision: state.editingRecord.revision })
      });
    } else {
      await apiFetch('/students', {
        method: 'POST',
        body: JSON.stringify(validatedStudent.toJSON())
      });
    }
    els.studentModal.close();
    await loadStudents();
  } catch (err) {
    els.formError.textContent = err.message;
    els.formError.hidden = false;
  }
});

els.searchInput.addEventListener('input', () => { state.page = 1; applyFilters(); });
els.deptFilter.addEventListener('change', () => { state.page = 1; applyFilters(); });
els.semFilter.addEventListener('change', () => { state.page = 1; applyFilters(); });
els.prevPageBtn.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; renderTable(); } });
els.nextPageBtn.addEventListener('click', () => { if (state.page * PAGE_SIZE < state.filtered.length) { state.page += 1; renderTable(); } });
document.getElementById('refresh-btn').addEventListener('click', loadStudents);
document.getElementById('export-csv-btn').addEventListener('click', exportCsv);
document.getElementById('export-csv-backup-btn').addEventListener('click', exportCsv);
document.getElementById('export-json-btn').addEventListener('click', exportJsonBackup);

els.importForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = els.backupFileInput.files[0];
  if (!file) return;
  els.importFeedback.textContent = 'Validating and merging backup...';
  try {
    const parsed = JSON.parse(await file.text());
    const records = Array.isArray(parsed) ? parsed : parsed.records;
    const result = await apiFetch('/students/import', {
      method: 'POST',
      body: JSON.stringify({ records })
    });
    els.importFeedback.textContent = `Success: Merged ${result.mergedCount} student record(s).`;
    els.importForm.reset();
    await loadStudents();
  } catch (err) {
    els.importFeedback.textContent = `Import failed: ${err.message}`;
  }
});

els.currentDate.textContent = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
if (state.token) {
  setSession(state.token);
  loadStudents().catch(() => clearSession());
}
