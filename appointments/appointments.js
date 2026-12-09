/**
 * Panchved Admin - Appointments Management JavaScript & REST API Integration
 */

document.addEventListener('DOMContentLoaded', () => {
  const API_BASE = window.API_BASE_URL || 'api';

  // Elements
  const searchInput = document.getElementById('appointmentSearchInput');
  const clearSearchBtn = document.getElementById('clearAppointmentSearchBtn');
  const filterApptStatus = document.getElementById('filterApptStatus');
  const filterApptDoctor = document.getElementById('filterApptDoctor');
  const filterApptDate = document.getElementById('filterApptDate');
  const resetApptFiltersBtn = document.getElementById('resetApptFiltersBtn');
  const appointmentsTableBody = document.getElementById('appointmentsTableBody');

  // Stats Counters
  const statTotalAppointments = document.getElementById('statTotalAppointments');
  const statTodayAppointments = document.getElementById('statTodayAppointments');
  const statCompletedAppointments = document.getElementById('statCompletedAppointments');

  // Pagination Elements
  const apptShowingStart = document.getElementById('apptShowingStart');
  const apptShowingEnd = document.getElementById('apptShowingEnd');
  const apptTotalItems = document.getElementById('apptTotalItems');
  const apptPageIndicator = document.getElementById('apptPageIndicator');
  const apptPrevPageBtn = document.getElementById('apptPrevPageBtn');
  const apptNextPageBtn = document.getElementById('apptNextPageBtn');

  // Reassign Modal Elements
  const reassignModal = document.getElementById('reassignDoctorModal');
  const closeReassignModalBtn = document.getElementById('closeReassignModalBtn');
  const reassignForm = document.getElementById('reassignForm');
  const doctorSelectInput = document.getElementById('doctorSelectInput');
  const reassignSubmitBtn = document.getElementById('reassignSubmitBtn');

  // Reschedule Modal Elements
  const rescheduleModal = document.getElementById('rescheduleAppointmentModal');
  const closeRescheduleModalBtn = document.getElementById('closeRescheduleModalBtn');
  const rescheduleForm = document.getElementById('rescheduleForm');
  const adminRescheduleDate = document.getElementById('adminRescheduleDate');
  const adminRescheduleStart = document.getElementById('adminRescheduleStart');
  const adminRescheduleEnd = document.getElementById('adminRescheduleEnd');
  const rescheduleSubmitBtn = document.getElementById('rescheduleSubmitBtn');

  // View Modal Elements
  const viewModal = document.getElementById('viewAppointmentModal');
  const closeApptModalBtn = document.getElementById('closeApptModalBtn');
  const modalApptId = document.getElementById('modalApptId');
  const modalApptPatient = document.getElementById('modalApptPatient');
  const modalApptPackage = document.getElementById('modalApptPackage');
  const modalApptDate = document.getElementById('modalApptDate');
  const modalApptTime = document.getElementById('modalApptTime');
  const modalApptDoctor = document.getElementById('modalApptDoctor');
  const modalApptDuration = document.getElementById('modalApptDuration');
  const modalApptAgenda = document.getElementById('modalApptAgenda');
  const modalApptPrescription = document.getElementById('modalApptPrescription');

  // State
  let currentTargetRow = null;
  let currentPage = 1;
  let totalPages = 1;
  const itemsPerPage = 5;
  let totalRecords = 0;
  let currentSearchQuery = '';
  let searchDebounceTimer = null;
  let availableDoctors = [];

  // Helper: Toast Alert
  function showToast(message, type = 'success') {
    if (window.showAppToast) {
      window.showAppToast(message, type);
      return;
    }
    let toast = document.querySelector('.toast-alert');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'toast-alert';
      toast.innerHTML = `
        <svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
        <span class="toast-message"></span>
      `;
      document.body.appendChild(toast);
    }
    toast.querySelector('.toast-message').textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3200);
  }

  // 1. Fetch Doctor List for Reassign Dropdown
  async function fetchDoctorsForDropdown() {
    try {
      const response = await fetch(`${API_BASE}/get_doctors.php?limit=50&status=Active&allow_consultations=1`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      const result = await response.json();
      if (result.status === '1' && Array.isArray(result.data)) {
        availableDoctors = result.data;
        populateDoctorDropdown();
      }
    } catch (e) {
      console.warn('Could not load doctors for dropdown:', e);
    }
  }

  function populateDoctorDropdown() {
    if (!doctorSelectInput) return;
    const currentVal = doctorSelectInput.value;
    doctorSelectInput.innerHTML = '<option value="" disabled selected>Select Doctor</option>';

    if (availableDoctors.length > 0) {
      availableDoctors.forEach(doc => {
        const opt = document.createElement('option');
        opt.value = doc.full_name;
        opt.setAttribute('data-id', doc.id);
        opt.textContent = `${doc.full_name} (${doc.expertise || 'Specialist'})`;
        doctorSelectInput.appendChild(opt);
      });
    } else {
      const opt = document.createElement('option');
      opt.value = '';
      opt.disabled = true;
      opt.textContent = 'No doctors available';
      doctorSelectInput.appendChild(opt);
    }

    if (currentVal) doctorSelectInput.value = currentVal;

    if (filterApptDoctor) {
      const prevDocFilter = filterApptDoctor.value;
      filterApptDoctor.innerHTML = '<option value="">All Doctors</option>';
      availableDoctors.forEach(doc => {
        const opt = document.createElement('option');
        opt.value = doc.full_name;
        opt.textContent = doc.full_name;
        filterApptDoctor.appendChild(opt);
      });
      if (prevDocFilter) filterApptDoctor.value = prevDocFilter;
    }
  }

  // 2. Fetch Appointments from API
  async function fetchAppointments(page = 1) {
    currentPage = page;
    if (!appointmentsTableBody) return;

    appointmentsTableBody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; padding: 36px; color: #64748b;">
          <div style="display: flex; align-items: center; justify-content: center; gap: 10px;">
            <svg style="animation: spin 1s linear infinite; width: 22px; height: 22px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
              <path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"></path>
            </svg>
            <span>Loading appointments...</span>
          </div>
          <style>@keyframes spin { 100% { transform: rotate(360deg); } }</style>
        </td>
      </tr>
    `;

    const params = new URLSearchParams();
    params.set('page', String(currentPage));
    params.set('limit', String(itemsPerPage));

    if (currentSearchQuery.trim()) {
      params.set('search', currentSearchQuery.trim());
    }
    if (filterApptStatus && filterApptStatus.value) {
      params.set('status', filterApptStatus.value);
    }
    if (filterApptDoctor && filterApptDoctor.value) {
      params.set('doctor', filterApptDoctor.value);
    }
    if (filterApptDate && filterApptDate.value) {
      params.set('date', filterApptDate.value);
    }

    try {
      const response = await fetch(`${API_BASE}/get_appointments.php?${params.toString()}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || result.status !== '1') {
        throw new Error(result.message || 'Failed to fetch appointments.');
      }

      // Update Stat Counters
      if (result.stats) {
        if (statTotalAppointments) statTotalAppointments.textContent = result.stats.total_appointments;
        if (statTodayAppointments) statTodayAppointments.textContent = result.stats.today_appointments;
        if (statCompletedAppointments) statCompletedAppointments.textContent = result.stats.completed_appointments;
      }

      const appointments = result.data || [];
      totalRecords = result.total_records || 0;
      totalPages = Math.max(1, result.total_pages || 1);

      renderAppointmentsTable(appointments);
      updatePaginationControls();

    } catch (err) {
      console.warn('Appointments API Error:', err);
      appointmentsTableBody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 36px; color: #ef4444;">
            <p style="margin-bottom: 8px; font-weight: 600;">${err.message || 'Error loading appointments.'}</p>
            <button type="button" class="filter-btn" style="display:inline-flex; padding: 6px 14px; font-size:13px;" onclick="window.retryFetchAppointments()">
              Retry
            </button>
          </td>
        </tr>
      `;
    }
  }

  window.retryFetchAppointments = () => fetchAppointments(currentPage);

  // 3. Render Appointments Table
  function renderAppointmentsTable(appointments) {
    if (!appointmentsTableBody) return;
    appointmentsTableBody.innerHTML = '';

    if (!appointments || appointments.length === 0) {
      appointmentsTableBody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 48px; color: #94a3b8; font-size: 15px;">
            No appointments found matching your search.
          </td>
        </tr>
      `;
      return;
    }

    appointments.forEach(apt => {
      const aptId = apt.id;
      const displayId = apt.appointment_id || (aptId ? `ABC-${String(aptId).padStart(3, '0')}` : '-');
      const patientName = apt.patient_name || '-';
      const packageName = apt.package_name || '-';
      const displayDate = apt.formatted_date || apt.appointment_date || '-';
      const displayTime = apt.appointment_time || '-';
      const doctorName = apt.doctor_name || '-';
      const duration = apt.duration || '-';
      const status = apt.status || 'Scheduled';
      const isCompleted = status.toLowerCase() === 'completed';
      const statusClass = isCompleted ? 'status-completed' : 'status-scheduled';
      const agenda = apt.agenda || '-';
      const prescription = apt.prescription || '-';

      const row = document.createElement('tr');
      row.className = 'appointment-row';
      row.setAttribute('data-id', String(aptId));
      row.setAttribute('data-appointment-id', displayId);
      row.setAttribute('data-patient', patientName);
      row.setAttribute('data-package', packageName);
      row.setAttribute('data-date', displayDate);
      row.setAttribute('data-raw-date', apt.appointment_date || displayDate);
      row.setAttribute('data-time', displayTime);
      row.setAttribute('data-doctor', doctorName);
      row.setAttribute('data-duration', duration);
      row.setAttribute('data-agenda', agenda);
      row.setAttribute('data-prescription', prescription);
      row.setAttribute('data-status', status);

      row.innerHTML = `
        <td class="td-patient-name font-bold">${patientName}</td>
        <td class="td-package text-muted-dark">${packageName}</td>
        <td class="td-date text-muted-dark">${displayDate}</td>
        <td class="td-time text-muted-dark">${displayTime}</td>
        <td class="td-doctor text-muted-dark doctor-name-cell">${doctorName}</td>
        <td class="td-status">
          <span class="status-badge appt-status ${statusClass}">${status}</span>
        </td>
        <td class="td-action text-right">
          <div class="action-menu-container">
            <button type="button" class="action-dots-btn" aria-label="Actions for ${patientName}">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="5" r="2"></circle>
                <circle cx="12" cy="12" r="2"></circle>
                <circle cx="12" cy="19" r="2"></circle>
              </svg>
            </button>
            <div class="action-dropdown appt-dropdown" role="menu">
              <button type="button" class="dropdown-item reschedule-appt-btn" role="menuitem">
                <svg class="item-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                  <line x1="16" y1="2" x2="16" y2="6"></line>
                  <line x1="8" y1="2" x2="8" y2="6"></line>
                  <line x1="3" y1="10" x2="21" y2="10"></line>
                </svg>
                <span>Reschedule</span>
              </button>
              <button type="button" class="dropdown-item reassign-btn" role="menuitem">
                <svg class="item-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path>
                </svg>
                <span>Reassign Doctor</span>
              </button>
              <button type="button" class="dropdown-item view-appt-btn" role="menuitem">
                <svg class="item-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                  <circle cx="12" cy="12" r="3"></circle>
                </svg>
                <span>View</span>
              </button>
            </div>
          </div>
        </td>
      `;

      appointmentsTableBody.appendChild(row);
    });
  }

  // 4. Update Pagination UI
  function updatePaginationControls() {
    if (apptPageIndicator) apptPageIndicator.textContent = `${currentPage} of ${totalPages}`;
    if (apptPrevPageBtn) apptPrevPageBtn.disabled = currentPage <= 1;
    if (apptNextPageBtn) apptNextPageBtn.disabled = currentPage >= totalPages;

    const start = totalRecords === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
    const end = Math.min(currentPage * itemsPerPage, totalRecords);

    if (apptShowingStart) apptShowingStart.textContent = String(start);
    if (apptShowingEnd) apptShowingEnd.textContent = String(end);
    if (apptTotalItems) apptTotalItems.textContent = String(totalRecords);
  }

  if (apptPrevPageBtn) {
    apptPrevPageBtn.addEventListener('click', () => {
      if (currentPage > 1) fetchAppointments(currentPage - 1);
    });
  }

  if (apptNextPageBtn) {
    nextPageBtn = apptNextPageBtn;
    apptNextPageBtn.addEventListener('click', () => {
      if (currentPage < totalPages) fetchAppointments(currentPage + 1);
    });
  }

  // 5. Action Dropdown Management
  function closeAllDropdowns() {
    document.querySelectorAll('.appt-dropdown.open').forEach(dropdown => {
      dropdown.classList.remove('open');
      dropdown.classList.remove('dropup');
    });
    document.querySelectorAll('.action-dots-btn.active').forEach(btn => {
      btn.classList.remove('active');
    });
  }

  document.addEventListener('click', (e) => {
    const dotsBtn = e.target.closest('.action-dots-btn');
    if (dotsBtn) {
      e.stopPropagation();
      const container = dotsBtn.closest('.action-menu-container');
      const dropdown = container.querySelector('.appt-dropdown');
      const isOpen = dropdown.classList.contains('open');

      closeAllDropdowns();

      if (!isOpen) {
        // Smart edge detection
        const btnRect = dotsBtn.getBoundingClientRect();
        const dropdownHeight = 160;
        const spaceBelow = window.innerHeight - btnRect.bottom;
        const spaceAbove = btnRect.top;

        if (spaceBelow < dropdownHeight && spaceAbove > dropdownHeight) {
          dropdown.classList.add('dropup');
        } else {
          dropdown.classList.remove('dropup');
        }

        dropdown.classList.add('open');
        dotsBtn.classList.add('active');
      }
      return;
    }

    if (!e.target.closest('.action-dropdown')) {
      closeAllDropdowns();
    }
  });

  // Modal Open/Close
  function openModal(modal) {
    if (!modal) return;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  if (closeReassignModalBtn) closeReassignModalBtn.addEventListener('click', () => closeModal(reassignModal));
  if (closeRescheduleModalBtn) closeRescheduleModalBtn.addEventListener('click', () => closeModal(rescheduleModal));
  if (closeApptModalBtn) closeApptModalBtn.addEventListener('click', () => closeModal(viewModal));

  [reassignModal, rescheduleModal, viewModal].forEach(modal => {
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal(modal);
      });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllDropdowns();
      closeModal(reassignModal);
      closeModal(rescheduleModal);
      closeModal(viewModal);
    }
  });

  function parseAdminTimeTo24Hr(tStr) {
    if (!tStr) return '';
    const m = tStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (!m) return '';
    let h = parseInt(m[1], 10);
    const min = m[2];
    const ampm = m[3] ? m[3].toUpperCase() : '';
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    return String(h).padStart(2, '0') + ':' + min;
  }

  function format24HrTo12Hr(val) {
    if (!val || !val.includes(':')) return val;
    const [hStr, mStr] = val.split(':');
    let h = parseInt(hStr, 10);
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${mStr} ${ampm}`;
  }

  function calcDurationMins(s24, e24) {
    if (!s24 || !e24 || !s24.includes(':') || !e24.includes(':')) return '45 mins';
    const [sh, sm] = s24.split(':').map(Number);
    const [eh, em] = e24.split(':').map(Number);
    let diff = (eh * 60 + em) - (sh * 60 + sm);
    if (diff <= 0) diff += 1440;
    return diff > 0 && diff <= 720 ? `${diff} mins` : '45 mins';
  }

  // 6A. Reschedule Modal Open & Submit
  document.addEventListener('click', (e) => {
    const reschedBtn = e.target.closest('.reschedule-appt-btn');
    if (reschedBtn) {
      e.preventDefault();
      closeAllDropdowns();

      currentTargetRow = reschedBtn.closest('.appointment-row');
      if (currentTargetRow) {
        const rawDate = currentTargetRow.getAttribute('data-raw-date') || '';
        const timeStr = currentTargetRow.getAttribute('data-time') || '';
        if (adminRescheduleDate) {
          if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) {
            adminRescheduleDate.value = rawDate.trim();
          } else {
            const parsed = new Date(rawDate);
            adminRescheduleDate.value = !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : '';
          }
        }
        let sVal = '10:00';
        let eVal = '10:45';
        if (timeStr.includes('-')) {
          const parts = timeStr.split('-');
          const p1 = parseAdminTimeTo24Hr(parts[0]);
          const p2 = parseAdminTimeTo24Hr(parts[1]);
          if (p1) sVal = p1;
          if (p2) eVal = p2;
        }
        if (adminRescheduleStart) adminRescheduleStart.value = sVal;
        if (adminRescheduleEnd) adminRescheduleEnd.value = eVal;
        openModal(rescheduleModal);
      }
    }
  });

  if (rescheduleForm) {
    rescheduleForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentTargetRow) return;

      const aptId = currentTargetRow.getAttribute('data-id');
      const aptCode = currentTargetRow.getAttribute('data-appointment-id');
      const newDate = adminRescheduleDate ? adminRescheduleDate.value : '';
      const s24 = adminRescheduleStart ? adminRescheduleStart.value : '10:00';
      const e24 = adminRescheduleEnd ? adminRescheduleEnd.value : '10:45';
      const combinedTime = `${format24HrTo12Hr(s24)} - ${format24HrTo12Hr(e24)}`;
      const duration = calcDurationMins(s24, e24);

      if (!newDate) return;

      if (rescheduleSubmitBtn) {
        rescheduleSubmitBtn.disabled = true;
        rescheduleSubmitBtn.innerHTML = '<span>Saving...</span>';
      }

      try {
        const response = await fetch(`${API_BASE}/update_appointment.php`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: Number(aptId),
            appointment_id: aptCode,
            appointment_date: newDate,
            appointment_time: combinedTime,
            duration: duration,
            status: 'Scheduled'
          })
        });
        const result = await response.json();
        if (result.status === '1') {
          closeModal(rescheduleModal);
          showToast('Appointment rescheduled successfully.');
          fetchAppointments(currentPage);
        } else {
          alert(result.message || 'Failed to reschedule appointment.');
        }
      } catch (err) {
        console.error(err);
        alert('Network error while rescheduling appointment.');
      } finally {
        if (rescheduleSubmitBtn) {
          rescheduleSubmitBtn.disabled = false;
          rescheduleSubmitBtn.innerHTML = '<span>Save Schedule</span>';
        }
      }
    });
  }

  // 6. Reassign Doctor Modal Open & Submit
  document.addEventListener('click', (e) => {
    const reassignBtn = e.target.closest('.reassign-btn');
    if (reassignBtn) {
      e.preventDefault();
      closeAllDropdowns();

      currentTargetRow = reassignBtn.closest('.appointment-row');
      if (currentTargetRow) {
        const currentDoctor = currentTargetRow.getAttribute('data-doctor') || '';
        if (doctorSelectInput) {
          doctorSelectInput.value = currentDoctor;
        }
        openModal(reassignModal);
      }
    }
  });

  if (reassignForm) {
    reassignForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const selectedDoctor = doctorSelectInput.value;
      if (!selectedDoctor || !currentTargetRow) return;

      const aptId = currentTargetRow.getAttribute('data-id');
      const aptCode = currentTargetRow.getAttribute('data-appointment-id');

      if (reassignSubmitBtn) {
        reassignSubmitBtn.disabled = true;
        reassignSubmitBtn.innerHTML = '<span>Saving...</span>';
      }

      try {
        const response = await fetch(`${API_BASE}/reassign_doctor.php`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: Number(aptId),
            appointment_id: aptCode,
            doctor_name: selectedDoctor
          })
        });

        const result = await response.json();
        if (result.status === '1') {
          // Update live DOM row
          currentTargetRow.setAttribute('data-doctor', selectedDoctor);
          const docCell = currentTargetRow.querySelector('.doctor-name-cell');
          if (docCell) docCell.textContent = selectedDoctor;

          closeModal(reassignModal);
          showToast(`Doctor successfully reassigned to ${selectedDoctor}`);
        } else {
          alert(result.message || 'Failed to reassign doctor.');
        }
      } catch (err) {
        console.error(err);
        // Fallback UI update
        currentTargetRow.setAttribute('data-doctor', selectedDoctor);
        const docCell = currentTargetRow.querySelector('.doctor-name-cell');
        if (docCell) docCell.textContent = selectedDoctor;

        closeModal(reassignModal);
        showToast(`Doctor reassigned to ${selectedDoctor}`);
      } finally {
        if (reassignSubmitBtn) {
          reassignSubmitBtn.disabled = false;
          reassignSubmitBtn.innerHTML = '<span>Reassign</span>';
        }
      }
    });
  }

  // 7. View Appointment Details Modal
  document.addEventListener('click', (e) => {
    const viewBtn = e.target.closest('.view-appt-btn');
    if (viewBtn) {
      e.preventDefault();
      closeAllDropdowns();

      const row = viewBtn.closest('.appointment-row');
      if (row) {
        const id = row.getAttribute('data-appointment-id') || row.getAttribute('data-id') || '-';
        const patient = row.getAttribute('data-patient') || '-';
        const pkg = row.getAttribute('data-package') || '-';
        const date = row.getAttribute('data-date') || '-';
        const time = row.getAttribute('data-time') || '-';
        const doctor = row.getAttribute('data-doctor') || '-';
        const duration = row.getAttribute('data-duration') || '45 min';
        const agenda = row.getAttribute('data-agenda') || '-';
        const prescription = row.getAttribute('data-prescription') || '-';

        if (modalApptId) modalApptId.textContent = id;
        if (modalApptPatient) modalApptPatient.textContent = patient;
        if (modalApptPackage) modalApptPackage.textContent = pkg;
        if (modalApptDate) modalApptDate.textContent = date;
        if (modalApptTime) modalApptTime.textContent = time;
        if (modalApptDoctor) modalApptDoctor.textContent = doctor;
        if (modalApptDuration) modalApptDuration.textContent = duration;
        if (modalApptAgenda) modalApptAgenda.textContent = agenda;
        let displayPrescription = prescription;
        if (prescription && prescription.startsWith('{')) {
          try {
            const parsed = JSON.parse(prescription);
            const parts = [];
            if (parsed.diagnosis) parts.push(`Diagnosis: ${parsed.diagnosis}${parsed.diagnosis_duration ? ' (' + parsed.diagnosis_duration + ')' : ''}`);
            if (Array.isArray(parsed.medications) && parsed.medications.length > 0) {
              const medList = parsed.medications.map(m => `${m.medication || ''} [${m.dose || ''}, ${m.frequency || ''}, ${m.duration || ''}]`).join('; ');
              parts.push(`Meds: ${medList}`);
            }
            if (parsed.examination_findings) parts.push(`Findings: ${parsed.examination_findings}`);
            if (parsed.notes) parts.push(`Notes: ${parsed.notes}`);
            if (parts.length > 0) displayPrescription = parts.join(' | ');
          } catch (_) {}
        }
        if (modalApptPrescription) modalApptPrescription.textContent = displayPrescription;

        openModal(viewModal);
      }
    }
  });

  // 8. Live Search with Debounce
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      currentSearchQuery = e.target.value;
      if (clearSearchBtn) {
        clearSearchBtn.style.display = currentSearchQuery ? 'block' : 'none';
      }

      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        fetchAppointments(1);
      }, 300);
    });
  }

  if (clearSearchBtn) {
    clearSearchBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      currentSearchQuery = '';
      clearSearchBtn.style.display = 'none';
      fetchAppointments(1);
    });
  }

  if (filterApptStatus) {
    filterApptStatus.addEventListener('change', () => fetchAppointments(1));
  }
  if (filterApptDoctor) {
    filterApptDoctor.addEventListener('change', () => fetchAppointments(1));
  }
  if (filterApptDate) {
    filterApptDate.addEventListener('change', () => fetchAppointments(1));
  }
  if (resetApptFiltersBtn) {
    resetApptFiltersBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      currentSearchQuery = '';
      if (clearSearchBtn) clearSearchBtn.style.display = 'none';
      if (filterApptStatus) filterApptStatus.value = '';
      if (filterApptDoctor) filterApptDoctor.value = '';
      if (filterApptDate) filterApptDate.value = '';
      fetchAppointments(1);
    });
  }

  // Initial Boot
  fetchDoctorsForDropdown();
  fetchAppointments(1);
});
