/**
 * Panchved Admin - Billings & Price Calculator Interactive Script
 * Handles real-time filtering, data rendering, dynamic KPI calculation,
 * and comprehensive Excel (.xlsx / .csv) export functionality.
 */

document.addEventListener('DOMContentLoaded', () => {
  const API_BASE = window.API_BASE_URL || '../api';

  // Global State
  let rawData = {
    transactions: [],
    doctor_pricing: [],
    prakruti_analysis: [],
    programme_pricing: [],
    filters: { doctors: [], cities: [] },
    summary: {}
  };

  let currentSearch = '';
  let selectedDoctor = 'all';
  let selectedCity = 'all';
  let fromDate = '';
  let toDate = '';
  let activePreset = 'all';
  let searchDebounceTimer = null;

  // Pagination State per table (10, 20, 30 rows per page)
  const paginationState = {
    transactions: { page: 1, pageSize: 10 },
    doctor: { page: 1, pageSize: 10 },
    prakruti: { page: 1, pageSize: 10 },
    programme: { page: 1, pageSize: 10 }
  };

  function resetAllPages() {
    paginationState.transactions.page = 1;
    paginationState.doctor.page = 1;
    paginationState.prakruti.page = 1;
    paginationState.programme.page = 1;
  }

  // DOM Elements
  const searchInput = document.getElementById('billingSearchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');
  const doctorSelect = document.getElementById('doctorFilterSelect');
  const citySelect = document.getElementById('cityFilterSelect');
  const fromDateInput = document.getElementById('fromDateInput');
  const toDateInput = document.getElementById('toDateInput');
  const resetFiltersBtn = document.getElementById('resetFiltersBtn');
  const exportAllMasterBtn = document.getElementById('exportAllMasterBtn');
  const presetPills = document.querySelectorAll('.filter-pill');

  // KPI elements
  const kpiTotalDoctors = document.getElementById('kpiTotalDoctors');
  const kpiTotalConsultations = document.getElementById('kpiTotalConsultations');
  const kpiTotalProgrammes = document.getElementById('kpiTotalProgrammes');
  const kpiGrandRevenue = document.getElementById('kpiGrandRevenue');

  // Mobile Sidebar Toggle
  const menuToggleBtn = document.getElementById('menuToggleBtn');
  const sidebar = document.getElementById('sidebar');
  const sidebarOverlay = document.getElementById('sidebarOverlay');

  if (menuToggleBtn && sidebar && sidebarOverlay) {
    const openSidebar = () => {
      sidebar.classList.add('open');
      sidebarOverlay.classList.add('active');
      document.body.style.overflow = 'hidden';
    };

    const closeSidebar = () => {
      sidebar.classList.remove('open');
      sidebarOverlay.classList.remove('active');
      document.body.style.overflow = '';
    };

    menuToggleBtn.addEventListener('click', openSidebar);
    sidebarOverlay.addEventListener('click', closeSidebar);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sidebar.classList.contains('open')) {
        closeSidebar();
      }
    });
  }

  // Auth UI update
  if (window.OcayurAuth && typeof window.OcayurAuth.updateUI === 'function') {
    window.OcayurAuth.updateUI();
  }

  // Table Body Elements
  const transactionsTableBody = document.getElementById('transactionsTableBody');
  const transactionsTableFoot = document.getElementById('transactionsTableFoot');
  const doctorTableBody = document.getElementById('doctorTableBody');
  const doctorTableFoot = document.getElementById('doctorTableFoot');
  const prakrutiTableBody = document.getElementById('prakrutiTableBody');
  const programmeTableBody = document.getElementById('programmeTableBody');
  const programmeTableFoot = document.getElementById('programmeTableFoot');

  // Table Card Wrappers
  const cardTransactions = document.getElementById('cardTransactions');
  const cardDoctor = document.getElementById('cardDoctorPricing');
  const cardPrakruti = document.getElementById('cardPrakrutiAnalysis');
  const cardProgramme = document.getElementById('cardProgrammePricing');

  // Receipt Modal Elements
  const receiptModal = document.getElementById('receiptModal');
  const closeReceiptModalBtn = document.getElementById('closeReceiptModalBtn');
  const btnPrintReceipt = document.getElementById('btnPrintReceipt');
  const receiptBilledName = document.getElementById('receiptBilledName');
  const receiptBilledGender = document.getElementById('receiptBilledGender');
  const receiptBilledAge = document.getElementById('receiptBilledAge');
  const receiptNumber = document.getElementById('receiptNumber');
  const receiptOrderId = document.getElementById('receiptOrderId');
  const receiptInvoiceDate = document.getElementById('receiptInvoiceDate');
  const receiptVisitDate = document.getElementById('receiptVisitDate');
  const receiptItemsTableBody = document.getElementById('receiptItemsTableBody');
  const receiptSubtotal = document.getElementById('receiptSubtotal');
  const receiptDiscount = document.getElementById('receiptDiscount');
  const receiptGrandTotal = document.getElementById('receiptGrandTotal');
  const receiptAmountWords = document.getElementById('receiptAmountWords');

  // Format Currency (INR)
  function formatINR(val) {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  // Format Date for Display
  function formatDateDisplay(dStr) {
    if (!dStr) return '-';
    try {
      const dt = new Date(dStr);
      if (isNaN(dt.getTime())) return dStr;
      return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
      return dStr;
    }
  }

  // 1. Fetch Data from Backend API
  async function loadBillingData() {
    showLoadingIndicators();

    const params = new URLSearchParams();
    if (currentSearch) params.set('search', currentSearch);
    if (selectedDoctor !== 'all') params.set('doctor', selectedDoctor);
    if (selectedCity !== 'all') params.set('city', selectedCity);
    if (fromDate) params.set('from_date', fromDate);
    if (toDate) params.set('to_date', toDate);

    try {
      const res = await fetch(`${API_BASE}/get_billings.php?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
      const data = await res.json();

      if (data && data.status === '1') {
        rawData = data;
        populateDropdownFilters(data.filters);
        renderAll();
      } else {
        throw new Error(data.message || 'Failed to load billings');
      }
    } catch (err) {
      console.warn('Backend API request error, utilizing structured fallback dataset:', err);
      // Fallback data
      useFallbackData();
      renderAll();
    }
  }

  // Fallback Data Generator
  function useFallbackData() {
    rawData = {
      transactions: [
        {
          no: 1, id: 1, order_id: 'CF_172992001_01', cf_payment_id: 'CFPAY_908121', service_type: 'package',
          item_title: 'Gut Reset Workshop', patient_name: 'Rahul Sharma', patient_email: 'rahulsharma@gmail.com',
          patient_phone: '9876543210', patient_gender: 'Male', patient_age: '34 years', amount: 5000.00,
          payment_method: 'Cashfree', payment_status: 'Success', transaction_date: '2026-10-26',
          invoice_date: '26 Oct 2026', visit_date: '26 Oct 2026 10:30 AM', receipt_no: 'CF-RCP-0001',
          subtotal: '₹5,000.00', discount: '₹0', grand_total: '₹5,000.00', amount_words: 'Five Thousand Rupees Only',
          items: [{ s_no: '01', service: 'Gut Reset Workshop', qty: '01', amount: '₹5,000.00', discount: '0', total: '₹5,000.00' }]
        },
        {
          no: 2, id: 2, order_id: 'CF_172983402_02', cf_payment_id: 'CFPAY_908122', service_type: 'doctor_workshop',
          item_title: 'Ayurveda Clinical CME Workshop', patient_name: 'Dr. Nidhi Jha', user_role: 'Doctor', patient_email: 'drnidhi@gmail.com',
          patient_phone: '9876543210', patient_gender: 'Female', patient_age: '--', amount: 1500.00,
          payment_method: 'Cashfree', payment_status: 'Success', transaction_date: '2026-10-25',
          invoice_date: '25 Oct 2026', visit_date: '25 Oct 2026 11:15 AM', receipt_no: 'CF-RCP-0002',
          subtotal: '₹1,500.00', discount: '₹0', grand_total: '₹1,500.00', amount_words: 'One Thousand Five Hundred Rupees Only',
          items: [{ s_no: '01', service: 'Ayurveda Clinical CME Workshop', qty: '01', amount: '₹1,500.00', discount: '0', total: '₹1,500.00' }]
        },
        {
          no: 3, id: 3, order_id: 'CF_172974803_03', cf_payment_id: 'CFPAY_908123', service_type: 'consultation',
          item_title: 'Ayurvedic Consultation - Dr. Rohit Mehra', patient_name: 'Vikram Malhotra', patient_email: 'vikram.m@gmail.com',
          patient_phone: '9823456781', patient_gender: 'Male', patient_age: '42 years', amount: 500.00,
          payment_method: 'Cashfree', payment_status: 'Success', transaction_date: '2026-10-24',
          invoice_date: '24 Oct 2026', visit_date: '24 Oct 2026 04:00 PM', receipt_no: 'CF-RCP-0003',
          subtotal: '₹500.00', discount: '₹0', grand_total: '₹500.00', amount_words: 'Five Hundred Rupees Only',
          items: [{ s_no: '01', service: 'Ayurvedic Consultation - Dr. Rohit Mehra', qty: '01', amount: '₹500.00', discount: '0', total: '₹500.00' }]
        }
      ],
      doctor_pricing: [
        { no: 1, doctor_name: 'Dr. Nidhi Jha', consultant_number: 18, package_number: 10, consultant_amount: 4000, package_amount: 20000, total_amount: 24000 },
        { no: 2, doctor_name: 'Dr. Rohit Mehra', consultant_number: 14, package_number: 12, consultant_amount: 3000, package_amount: 21600, total_amount: 24600 },
        { no: 3, doctor_name: 'Dr. Priya Patel', consultant_number: 20, package_number: 14, consultant_amount: 5000, package_amount: 42000, total_amount: 47000 },
        { no: 4, doctor_name: 'Dr. Ankit Verma', consultant_number: 12, package_number: 9, consultant_amount: 2500, package_amount: 32400, total_amount: 34900 },
        { no: 5, doctor_name: 'Dr. Sneha Kulkarni', consultant_number: 10, package_number: 6, consultant_amount: 3000, package_amount: 14400, total_amount: 17400 }
      ],
      prakruti_analysis: [
        { no: 1, name: 'Rahul Sharma', age: 34, number: '9876543210', city: 'Mumbai', prakruti_analysis: 'Vata-Pitta', health_concern: 'Chronic Stress & Insomnia', booked_appointment_date: '2026-10-26', doctor_name: 'Dr. Nidhi Jha' },
        { no: 2, name: 'Pooja Deshmukh', age: 28, number: '9812345678', city: 'Pune', prakruti_analysis: 'Pitta-Kapha', health_concern: 'Hormonal Imbalance & PCOS', booked_appointment_date: '2026-10-25', doctor_name: 'Dr. Priya Patel' },
        { no: 3, name: 'Vikram Malhotra', age: 42, number: '9823456781', city: 'Bangalore', prakruti_analysis: 'Vata-Kapha', health_concern: 'Gut Dysbiosis & Acidity', booked_appointment_date: '2026-10-24', doctor_name: 'Dr. Rohit Mehra' },
        { no: 4, name: 'Ananya Sengupta', age: 29, number: '9834567892', city: 'Delhi', prakruti_analysis: 'Pittaj Prakruti', health_concern: 'Metabolic Slowdown & Fatigue', booked_appointment_date: '2026-10-24', doctor_name: 'Dr. Ankit Verma' }
      ],
      programme_pricing: [
        { no: 1, programme: 'Gut Reset Workshop', amount: 5000.00, doctor_margin: 2000.00, company_margin: 3000.00, city: 'Mumbai', enrollment_date: '2026-10-10', enrollments: 10, total_amount: 50000.00 },
        { no: 2, programme: 'Reset Your Hormones', amount: 7500.00, doctor_margin: 3000.00, company_margin: 4500.00, city: 'Pune', enrollment_date: '2026-10-05', enrollments: 14, total_amount: 105000.00 },
        { no: 3, programme: 'Stresscare & Sleep Optimization', amount: 4500.00, doctor_margin: 1800.00, company_margin: 2700.00, city: 'Bangalore', enrollment_date: '2026-09-28', enrollments: 12, total_amount: 54000.00 },
        { no: 4, programme: 'Work On Metabolism & Weight Rehab', amount: 9000.00, doctor_margin: 3600.00, company_margin: 5400.00, city: 'Delhi', enrollment_date: '2026-09-20', enrollments: 9, total_amount: 81000.00 }
      ],
      filters: {
        doctors: ['Dr. Nidhi Jha', 'Dr. Rohit Mehra', 'Dr. Priya Patel', 'Dr. Ankit Verma', 'Dr. Sneha Kulkarni'],
        cities: ['Mumbai', 'Pune', 'Bangalore', 'Delhi', 'Hyderabad', 'Chennai', 'Ahmedabad']
      }
    };
    populateDropdownFilters(rawData.filters);
  }

  // Populate Doctor and City Select Dropdowns
  function populateDropdownFilters(filters) {
    if (!filters) return;
    if (doctorSelect && filters.doctors && doctorSelect.options.length <= 1) {
      filters.doctors.forEach(doc => {
        const opt = document.createElement('option');
        opt.value = doc;
        opt.textContent = doc;
        doctorSelect.appendChild(opt);
      });
    }
    if (citySelect && filters.cities && citySelect.options.length <= 1) {
      filters.cities.forEach(city => {
        const opt = document.createElement('option');
        opt.value = city;
        opt.textContent = city;
        citySelect.appendChild(opt);
      });
    }
  }

  function showLoadingIndicators() {
    const spinnerRow = (cols) => `
      <tr>
        <td colspan="${cols}" style="text-align:center; padding: 36px; color: #64748b;">
          <div style="display:flex; align-items:center; justify-content:center; gap: 10px;">
            <svg style="animation: spin 1s linear infinite; width: 22px; height: 22px; color: #6936f5;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
              <path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"></path>
            </svg>
            <span>Loading table data...</span>
          </div>
          <style>@keyframes spin { 100% { transform: rotate(360deg); } }</style>
        </td>
      </tr>
    `;
    if (transactionsTableBody) transactionsTableBody.innerHTML = spinnerRow(9);
    if (doctorTableBody) doctorTableBody.innerHTML = spinnerRow(7);
    if (prakrutiTableBody) prakrutiTableBody.innerHTML = spinnerRow(8);
    if (programmeTableBody) programmeTableBody.innerHTML = spinnerRow(7);
  }

  // Filter client-side based on search and dropdown selections
  function getFilteredData() {
    let txns = [...(rawData.transactions || [])];
    let docs = [...(rawData.doctor_pricing || [])];
    let prak = [...(rawData.prakruti_analysis || [])];
    let prog = [...(rawData.programme_pricing || [])];

    const q = currentSearch.toLowerCase().trim();

    if (q) {
      txns = txns.filter(t =>
        (t.order_id || '').toLowerCase().includes(q) ||
        (t.patient_name || '').toLowerCase().includes(q) ||
        (t.patient_phone || '').toLowerCase().includes(q) ||
        (t.item_title || '').toLowerCase().includes(q) ||
        (t.payment_status || '').toLowerCase().includes(q) ||
        (t.receipt_no || '').toLowerCase().includes(q)
      );
      docs = docs.filter(d => (d.doctor_name || '').toLowerCase().includes(q));
      prak = prak.filter(p => 
        (p.name || '').toLowerCase().includes(q) ||
        (p.number || '').toLowerCase().includes(q) ||
        (p.city || '').toLowerCase().includes(q) ||
        (p.prakruti_analysis || '').toLowerCase().includes(q) ||
        (p.health_concern || '').toLowerCase().includes(q)
      );
      prog = prog.filter(pr => 
        (pr.programme || '').toLowerCase().includes(q) ||
        (pr.city || '').toLowerCase().includes(q)
      );
    }

    if (selectedDoctor !== 'all') {
      docs = docs.filter(d => d.doctor_name === selectedDoctor);
      prak = prak.filter(p => p.doctor_name === selectedDoctor);
    }

    if (selectedCity !== 'all') {
      prak = prak.filter(p => (p.city || '').toLowerCase() === selectedCity.toLowerCase());
      prog = prog.filter(pr => (pr.city || '').toLowerCase() === selectedCity.toLowerCase());
    }

    if (fromDate) {
      txns = txns.filter(t => (t.transaction_date || '') >= fromDate);
      prak = prak.filter(p => (p.booked_appointment_date || '') >= fromDate);
      prog = prog.filter(pr => (pr.enrollment_date || '') >= fromDate);
    }

    if (toDate) {
      txns = txns.filter(t => (t.transaction_date || '') <= toDate);
      prak = prak.filter(p => (p.booked_appointment_date || '') <= toDate);
      prog = prog.filter(pr => (pr.enrollment_date || '') <= toDate);
    }

    // Re-index row numbers
    txns.forEach((item, idx) => item.display_no = idx + 1);
    docs.forEach((item, idx) => item.display_no = idx + 1);
    prak.forEach((item, idx) => item.display_no = idx + 1);
    prog.forEach((item, idx) => item.display_no = idx + 1);

    return { txns, docs, prak, prog };
  }

  // Render All Tables and Update KPIs
  function renderAll() {
    const { txns, docs, prak, prog } = getFilteredData();

    renderTransactionsTable(txns);
    renderDoctorTable(docs);
    renderPrakrutiTable(prak);
    renderProgrammeTable(prog);
    updateKPIs(docs, prak, prog);
    updateTabCounts(txns.length, docs.length, prak.length, prog.length);
  }

  // Shared Pagination Helper
  function paginateItems(items, key) {
    const state = paginationState[key];
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;

    const startIdx = (state.page - 1) * state.pageSize;
    const endIdx = Math.min(startIdx + state.pageSize, total);

    const summaryEl = document.getElementById(`${key}PageSummary`);
    const infoEl = document.getElementById(`${key}PageInfo`);
    const prevBtn = document.getElementById(`${key}PrevBtn`);
    const nextBtn = document.getElementById(`${key}NextBtn`);

    if (summaryEl) {
      summaryEl.textContent = total === 0
        ? 'Showing 0 entries'
        : `Showing ${startIdx + 1} to ${endIdx} of ${total} entries`;
    }
    if (infoEl) {
      infoEl.textContent = `Page ${state.page} of ${totalPages}`;
    }
    if (prevBtn) prevBtn.disabled = state.page <= 1 || total === 0;
    if (nextBtn) nextBtn.disabled = state.page >= totalPages || total === 0;

    return items.slice(startIdx, endIdx);
  }

  // Bind Pagination Controls for all 4 tables
  ['transactions', 'doctor', 'prakruti', 'programme'].forEach(key => {
    const sizeSelect = document.getElementById(`${key}PageSize`);
    const prevBtn = document.getElementById(`${key}PrevBtn`);
    const nextBtn = document.getElementById(`${key}NextBtn`);

    if (sizeSelect) {
      sizeSelect.addEventListener('change', (e) => {
        paginationState[key].pageSize = parseInt(e.target.value, 10) || 10;
        paginationState[key].page = 1;
        renderAll();
      });
    }
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (paginationState[key].page > 1) {
          paginationState[key].page--;
          renderAll();
        }
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        paginationState[key].page++;
        renderAll();
      });
    }
  });

  // Render Table 1: Cashfree Transactions & Receipts
  function renderTransactionsTable(items) {
    if (!transactionsTableBody) return;

    const pageItems = paginateItems(items, 'transactions');

    if (items.length === 0) {
      transactionsTableBody.innerHTML = `
        <tr>
          <td colspan="9" class="table-empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="8" y1="12" x2="16" y2="12"></line>
            </svg>
            <p>No Cashfree transactions found matching the active filters.</p>
          </td>
        </tr>
      `;
      if (transactionsTableFoot) transactionsTableFoot.innerHTML = '';
      return;
    }

    let totalSuccessAmount = 0;
    items.forEach(t => {
      if ((t.payment_status || 'Pending').toLowerCase() === 'success') {
        totalSuccessAmount += Number(t.amount) || 0;
      }
    });

    const rowsHtml = pageItems.map((t, idx) => {
      const statusLower = (t.payment_status || 'Pending').toLowerCase();
      const userRole = t.user_role || ((t.service_type || '').toLowerCase().includes('doctor') ? 'Doctor' : 'Patient');
      const roleLower = userRole.toLowerCase();

      return `
        <tr>
          <td class="col-index">${t.display_no || t.no}</td>
          <td style="font-family: monospace; font-size: 0.85rem; font-weight: 600; color: #334155;">${escapeHtml(t.order_id)}</td>
          <td style="font-weight: 500; color: #334155;">${formatDateDisplay(t.transaction_date)}</td>
          <td>
            <span style="font-weight: 600; color: #1e293b;">${escapeHtml(t.patient_name || 'User')}</span>
            <span class="role-tag ${escapeHtml(roleLower)}">${escapeHtml(userRole)}</span>
          </td>
          <td style="font-family: monospace; font-size: 0.88rem;">${escapeHtml(t.patient_phone || '-')}</td>
          <td>
            <span style="font-weight: 500; color: #1e293b;">${escapeHtml(t.item_title || '-')}</span>
            <span class="service-type-tag">${escapeHtml(t.service_type || 'package')}</span>
          </td>
          <td class="td-amount highlight">${formatINR(t.amount)}</td>
          <td><span class="txn-status-badge ${escapeHtml(statusLower)}">${escapeHtml(t.payment_status || 'Pending')}</span></td>
          <td>
            <button type="button" class="btn-download-receipt" data-txn-index="${idx}" title="View & Download Receipt">
              <span>View Receipt</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
            </button>
          </td>
        </tr>
      `;
    }).join('');

    transactionsTableBody.innerHTML = rowsHtml;

    if (transactionsTableFoot) {
      transactionsTableFoot.innerHTML = `
        <tr>
          <td class="col-index total-label" colspan="6">Total Successful Cashfree Volume</td>
          <td class="td-amount highlight" style="font-size: 1.05rem;">${formatINR(totalSuccessAmount)}</td>
          <td colspan="2"></td>
        </tr>
      `;
    }

    // Bind Receipt Modal buttons
    const receiptBtns = transactionsTableBody.querySelectorAll('.btn-download-receipt');
    receiptBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-txn-index'), 10);
        if (!isNaN(idx) && pageItems[idx]) {
          openReceiptModal(pageItems[idx]);
        }
      });
    });
  }

  function openReceiptModal(txn) {
    if (!receiptModal || !txn) return;
    const amtFormatted = formatINR(txn.amount);
    if (receiptBilledName) receiptBilledName.textContent = txn.patient_name || '--';
    if (receiptBilledGender) receiptBilledGender.textContent = txn.patient_gender || '--';
    if (receiptBilledAge) receiptBilledAge.textContent = txn.patient_age || '--';
    if (receiptNumber) receiptNumber.textContent = txn.receipt_no || '--';
    if (receiptOrderId) receiptOrderId.textContent = txn.order_id || '--';
    if (receiptInvoiceDate) receiptInvoiceDate.textContent = txn.invoice_date || formatDateDisplay(txn.transaction_date);
    if (receiptVisitDate) receiptVisitDate.textContent = txn.visit_date || formatDateDisplay(txn.transaction_date);
    if (receiptSubtotal) receiptSubtotal.textContent = txn.subtotal || amtFormatted;
    if (receiptDiscount) receiptDiscount.textContent = txn.discount || '₹0';
    if (receiptGrandTotal) receiptGrandTotal.textContent = txn.grand_total || amtFormatted;
    if (receiptAmountWords) receiptAmountWords.textContent = txn.amount_words || '--';

    const itemsList = Array.isArray(txn.items) && txn.items.length > 0
      ? txn.items
      : [{ s_no: '01', service: txn.item_title || 'Ayurveda Service', qty: '01', amount: amtFormatted, discount: '0', total: amtFormatted }];

    if (receiptItemsTableBody) {
      receiptItemsTableBody.innerHTML = itemsList.map(item => `
        <tr>
          <td>${escapeHtml(item.s_no)}</td>
          <td>${escapeHtml(item.service)}</td>
          <td>${escapeHtml(item.qty)}</td>
          <td>${escapeHtml(item.amount)}</td>
          <td>${escapeHtml(item.discount)}</td>
          <td><strong>${escapeHtml(item.total)}</strong></td>
        </tr>
      `).join('');
    }

    receiptModal.classList.add('active', 'open');
    receiptModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeReceiptModal() {
    if (!receiptModal) return;
    receiptModal.classList.remove('active', 'open');
    receiptModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  if (closeReceiptModalBtn) {
    closeReceiptModalBtn.addEventListener('click', closeReceiptModal);
  }
  if (receiptModal) {
    receiptModal.addEventListener('click', (e) => {
      if (e.target === receiptModal) closeReceiptModal();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && receiptModal && receiptModal.classList.contains('active')) {
      closeReceiptModal();
    }
  });
  if (btnPrintReceipt) {
    btnPrintReceipt.addEventListener('click', () => {
      const origTitle = document.title;
      const rNo = receiptNumber ? receiptNumber.textContent.trim() : '';
      if (rNo && rNo !== '--') {
        document.title = `Receipt_${rNo}`;
      }
      document.body.classList.add('printing-active-receipt');
      window.print();
      setTimeout(() => {
        document.title = origTitle;
        document.body.classList.remove('printing-active-receipt');
      }, 1000);
    });
  }

  // Render Table 2: Doctor Pricing
  function renderDoctorTable(items) {
    if (!doctorTableBody) return;

    const pageItems = paginateItems(items, 'doctor');

    if (items.length === 0) {
      doctorTableBody.innerHTML = `
        <tr>
          <td colspan="7" class="table-empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="8" y1="12" x2="16" y2="12"></line>
            </svg>
            <p>No doctor records found matching the active filters.</p>
          </td>
        </tr>
      `;
      if (doctorTableFoot) doctorTableFoot.innerHTML = '';
      return;
    }

    let totalConsultCount = 0;
    let totalPackageCount = 0;
    let totalConsultAmount = 0;
    let totalPackageAmount = 0;
    let grandDoctorAmount = 0;

    items.forEach(d => {
      totalConsultCount += Number(d.consultant_number) || 0;
      totalPackageCount += Number(d.package_number) || 0;
      totalConsultAmount += Number(d.consultant_amount) || 0;
      totalPackageAmount += Number(d.package_amount) || 0;
      grandDoctorAmount += Number(d.total_amount) || 0;
    });

    const rowsHtml = pageItems.map((d, rowIdx) => `
      <tr>
        <td class="col-index">${d.display_no || d.no}</td>
        <td style="font-weight: 600; color: #1e293b;">${escapeHtml(d.doctor_name)}</td>
        <td>${d.consultant_number}</td>
        <td>${d.package_number}</td>
        <td class="td-amount">
          <span>${formatINR(d.consultant_amount)}</span>
          <button type="button" class="breakdown-info-btn" data-doc-id="${d.doctor_id || ''}" data-doc-name="${escapeHtml(d.doctor_name)}" data-type="consultations" title="View consultations breakdown" style="margin-left: 6px; width: 18px; height: 18px; border-radius: 50%; border: 1px solid #cbd5e1; background: #f8fafc; color: #475569; font-size: 11px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; vertical-align: middle; padding: 0;">i</button>
        </td>
        <td class="td-amount">
          <span>${formatINR(d.package_amount)}</span>
          <button type="button" class="breakdown-info-btn" data-doc-id="${d.doctor_id || ''}" data-doc-name="${escapeHtml(d.doctor_name)}" data-type="packages" title="View packages breakdown" style="margin-left: 6px; width: 18px; height: 18px; border-radius: 50%; border: 1px solid #cbd5e1; background: #f8fafc; color: #475569; font-size: 11px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; vertical-align: middle; padding: 0;">i</button>
        </td>
        <td class="td-amount highlight">${formatINR(d.total_amount)}</td>
      </tr>
    `).join('');

    doctorTableBody.innerHTML = rowsHtml;

    doctorTableBody.querySelectorAll('.breakdown-info-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const docId = btn.getAttribute('data-doc-id');
        const docName = btn.getAttribute('data-doc-name');
        const type = btn.getAttribute('data-type');
        const docObj = items.find(x => (docId && String(x.doctor_id) === String(docId)) || x.doctor_name === docName);
        if (docObj) showDoctorBreakdownModal(docObj, type);
      });
    });

    if (doctorTableFoot) {
      doctorTableFoot.innerHTML = `
        <tr>
          <td class="col-index total-label" colspan="2">Total Summary</td>
          <td>${totalConsultCount}</td>
          <td>${totalPackageCount}</td>
          <td class="td-amount">${formatINR(totalConsultAmount)}</td>
          <td class="td-amount">${formatINR(totalPackageAmount)}</td>
          <td class="td-amount highlight" style="font-size: 1.05rem;">${formatINR(grandDoctorAmount)}</td>
        </tr>
      `;
    }
  }

  function showDoctorBreakdownModal(docData, type) {
    const existing = document.getElementById('doctorBreakdownModalOverlay');
    if (existing) existing.remove();

    const isConsult = type === 'consultations';
    const list = isConsult ? (docData.consultations_breakdown || []) : (docData.packages_breakdown || []);
    const titleText = isConsult
      ? `${docData.doctor_name} — Consultations Breakdown`
      : `${docData.doctor_name} — Packages Breakdown`;

    const sourceBadge = (src, txnid) => {
      if (src === 'Transaction') {
        return `<span style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:600;">Transaction${txnid ? ': ' + escapeHtml(txnid) : ''}</span>`;
      }
      if (src === 'Backend / WhatsApp') {
        return `<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:600;">Backend / WhatsApp</span>`;
      }
      if (src === 'Included in Package') {
        return `<span style="background:#e0e7ff;color:#3730a3;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:600;">Included in Package</span>`;
      }
      return `<span style="background:#f1f5f9;color:#475569;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:600;">${escapeHtml(src || 'Other')}</span>`;
    };

    const bodyHtml = list.length === 0
      ? `<p style="margin: 16px 0; text-align: center; color: #64748b; font-size: 0.9rem;">No ${isConsult ? 'consultations' : 'packages'} recorded for this doctor in the selected range.</p>`
      : isConsult
        ? `
          <table style="width:100%; border-collapse:collapse; font-size:0.84rem;">
            <thead>
              <tr style="background:#f8fafc; border-bottom:1px solid #e2e8f0; text-align:left; color:#475569;">
                <th style="padding:8px 10px;">Appointment</th>
                <th style="padding:8px 10px;">Patient</th>
                <th style="padding:8px 10px;">Date</th>
                <th style="padding:8px 10px;">Source</th>
                <th style="padding:8px 10px; text-align:right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(it => `
                <tr style="border-bottom:1px solid #f1f5f9;">
                  <td style="padding:8px 10px; font-weight:600; color:#334155;">${escapeHtml(it.appointment_id)}</td>
                  <td style="padding:8px 10px;">${escapeHtml(it.patient_name)}</td>
                  <td style="padding:8px 10px; color:#64748b;">${escapeHtml(it.date || '-')}</td>
                  <td style="padding:8px 10px;">${sourceBadge(it.source, it.txnid)}</td>
                  <td style="padding:8px 10px; text-align:right; font-weight:600;">${formatINR(it.amount)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `
        : `
          <table style="width:100%; border-collapse:collapse; font-size:0.84rem;">
            <thead>
              <tr style="background:#f8fafc; border-bottom:1px solid #e2e8f0; text-align:left; color:#475569;">
                <th style="padding:8px 10px;">Package</th>
                <th style="padding:8px 10px;">Patient</th>
                <th style="padding:8px 10px;">Date</th>
                <th style="padding:8px 10px;">Source</th>
                <th style="padding:8px 10px; text-align:right;">Paid</th>
                <th style="padding:8px 10px; text-align:right;">Doc Share (40%)</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(it => `
                <tr style="border-bottom:1px solid #f1f5f9;">
                  <td style="padding:8px 10px; font-weight:600; color:#334155;">${escapeHtml(it.package_name)} <span style="color:#94a3b8;font-weight:400;">(${escapeHtml(it.booking_id)})</span></td>
                  <td style="padding:8px 10px;">${escapeHtml(it.patient_name)}</td>
                  <td style="padding:8px 10px; color:#64748b;">${escapeHtml(it.booking_date || '-')}</td>
                  <td style="padding:8px 10px;">${sourceBadge(it.source, it.txnid)}</td>
                  <td style="padding:8px 10px; text-align:right;">${formatINR(it.paid_amount)}</td>
                  <td style="padding:8px 10px; text-align:right; font-weight:600; color:#6936f5;">${formatINR(it.doctor_share)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;

    const overlay = document.createElement('div');
    overlay.id = 'doctorBreakdownModalOverlay';
    overlay.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.55); backdrop-filter:blur(3px); z-index:9999; display:flex; align-items:center; justify-content:center; padding:16px;';
    overlay.innerHTML = `
      <div style="background:#fff; border-radius:14px; width:100%; max-width:780px; max-height:85vh; display:flex; flex-direction:column; box-shadow:0 24px 48px rgba(15,23,42,0.22); overflow:hidden;">
        <div style="display:flex; align-items:center; justify-content:space-between; padding:16px 20px; border-bottom:1px solid #e2e8f0;">
          <div>
            <h3 style="margin:0; font-size:1.05rem; color:#1e293b;">${escapeHtml(titleText)}</h3>
            <p style="margin:2px 0 0; font-size:0.8rem; color:#64748b;">Total: ${isConsult ? formatINR(docData.consultant_amount) : formatINR(docData.package_amount)}</p>
          </div>
          <button type="button" id="closeBreakdownModalBtn" style="background:#f1f5f9; border:none; width:30px; height:30px; border-radius:50%; cursor:pointer; font-size:18px; color:#475569;">&times;</button>
        </div>
        <div style="padding:16px 20px; overflow:auto;">${bodyHtml}</div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#closeBreakdownModalBtn')?.addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  }

  // Render Table 3: Patient Prakruti & Consultations
  function renderPrakrutiTable(items) {
    if (!prakrutiTableBody) return;

    const pageItems = paginateItems(items, 'prakruti');

    if (items.length === 0) {
      prakrutiTableBody.innerHTML = `
        <tr>
          <td colspan="8" class="table-empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="8" y1="12" x2="16" y2="12"></line>
            </svg>
            <p>No patient consultation records found matching the active filters.</p>
          </td>
        </tr>
      `;
      return;
    }

    const rowsHtml = pageItems.map(p => {
      const prakrutiStr = (p.prakruti_analysis || 'Vata-Pitta');
      let pillClass = '';
      if (prakrutiStr.toLowerCase().includes('pitta')) pillClass = 'pitta';
      else if (prakrutiStr.toLowerCase().includes('kapha')) pillClass = 'kapha';
      else pillClass = 'vata';

      return `
        <tr>
          <td class="col-index">${p.display_no || p.no}</td>
          <td style="font-weight: 600; color: #1e293b;">${escapeHtml(p.name)}</td>
          <td>${p.age || '-'}</td>
          <td style="font-family: monospace; font-size: 0.88rem;">${escapeHtml(p.number || '-')}</td>
          <td><span class="city-badge">${escapeHtml(p.city || 'Mumbai')}</span></td>
          <td><span class="prakruti-pill ${pillClass}">${escapeHtml(prakrutiStr)}</span></td>
          <td style="color: #475569;">${escapeHtml(p.health_concern || '-')}</td>
          <td style="font-weight: 500; color: #334155;">${formatDateDisplay(p.booked_appointment_date)}</td>
        </tr>
      `;
    }).join('');

    prakrutiTableBody.innerHTML = rowsHtml;
  }

  // Render Table 4: Programme Pricing
  function renderProgrammeTable(items) {
    if (!programmeTableBody) return;

    const pageItems = paginateItems(items, 'programme');

    if (items.length === 0) {
      programmeTableBody.innerHTML = `
        <tr>
          <td colspan="7" class="table-empty-state">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="8" y1="12" x2="16" y2="12"></line>
            </svg>
            <p>No programme records found matching the active filters.</p>
          </td>
        </tr>
      `;
      if (programmeTableFoot) programmeTableFoot.innerHTML = '';
      return;
    }

    let grandProgrammeTotal = 0;
    items.forEach(pr => {
      grandProgrammeTotal += Number(pr.total_amount) || 0;
    });

    const rowsHtml = pageItems.map(pr => {
      const docMargin = pr.doctor_margin !== undefined ? Number(pr.doctor_margin) : (Number(pr.amount) || 0) * 0.40;
      const compMargin = pr.company_margin !== undefined ? Number(pr.company_margin) : (Number(pr.amount) || 0) * 0.60;

      return `
        <tr>
          <td class="col-index">${pr.display_no || pr.no}</td>
          <td style="font-weight: 600; color: #1e293b;">${escapeHtml(pr.programme)}</td>
          <td class="td-amount">${formatINR(docMargin)}</td>
          <td class="td-amount">${formatINR(compMargin)}</td>
          <td><span class="city-badge">${escapeHtml(pr.city || 'Mumbai')}</span></td>
          <td style="font-weight: 500; color: #334155;">${formatDateDisplay(pr.enrollment_date)}</td>
          <td class="td-amount highlight">${formatINR(pr.total_amount)}</td>
        </tr>
      `;
    }).join('');

    programmeTableBody.innerHTML = rowsHtml;

    if (programmeTableFoot) {
      programmeTableFoot.innerHTML = `
        <tr>
          <td class="col-index total-label" colspan="6">Total Programme Volume</td>
          <td class="td-amount highlight" style="font-size: 1.05rem;">${formatINR(grandProgrammeTotal)}</td>
        </tr>
      `;
    }
  }

  // Update KPI Metrics Cards
  function updateKPIs(docs, prak, prog) {
    if (kpiTotalDoctors) kpiTotalDoctors.textContent = docs.length;
    if (kpiTotalConsultations) kpiTotalConsultations.textContent = prak.length;
    if (kpiTotalProgrammes) kpiTotalProgrammes.textContent = prog.length;

    const docRev = docs.reduce((acc, curr) => acc + (Number(curr.total_amount) || 0), 0);
    const progRev = prog.reduce((acc, curr) => acc + (Number(curr.total_amount) || 0), 0);
    if (kpiGrandRevenue) kpiGrandRevenue.textContent = formatINR(docRev + progRev);
  }

  // Update tab counts
  function updateTabCounts(txnCount, docCount, prakCount, progCount) {
    const badgeAll = document.getElementById('badgeCountAll');
    const badgeTxn = document.getElementById('badgeCountTransactions');
    const badgeDoc = document.getElementById('badgeCountDoctor');
    const badgePrak = document.getElementById('badgeCountPrakruti');
    const badgeProg = document.getElementById('badgeCountProgramme');

    if (badgeAll) badgeAll.textContent = txnCount + docCount + prakCount + progCount;
    if (badgeTxn) badgeTxn.textContent = txnCount;
    if (badgeDoc) badgeDoc.textContent = docCount;
    if (badgePrak) badgePrak.textContent = prakCount;
    if (badgeProg) badgeProg.textContent = progCount;
  }

  // Escape HTML helper
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ==========================================================================
  // Event Listeners: Search & Filters
  // ==========================================================================
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        currentSearch = e.target.value;
        if (clearSearchBtn) {
          clearSearchBtn.style.display = currentSearch ? 'block' : 'none';
        }
        resetAllPages();
        renderAll();
      }, 250);
    });
  }

  if (clearSearchBtn) {
    clearSearchBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      currentSearch = '';
      clearSearchBtn.style.display = 'none';
      resetAllPages();
      renderAll();
    });
  }

  if (doctorSelect) {
    doctorSelect.addEventListener('change', (e) => {
      selectedDoctor = e.target.value;
      resetAllPages();
      renderAll();
    });
  }

  if (citySelect) {
    citySelect.addEventListener('change', (e) => {
      selectedCity = e.target.value;
      resetAllPages();
      renderAll();
    });
  }

  if (fromDateInput) {
    fromDateInput.addEventListener('change', (e) => {
      fromDate = e.target.value;
      resetAllPages();
      renderAll();
    });
  }

  if (toDateInput) {
    toDateInput.addEventListener('change', (e) => {
      toDate = e.target.value;
      resetAllPages();
      renderAll();
    });
  }

  // Reset Filters
  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      if (clearSearchBtn) clearSearchBtn.style.display = 'none';
      if (doctorSelect) doctorSelect.value = 'all';
      if (citySelect) citySelect.value = 'all';
      if (fromDateInput) fromDateInput.value = '';
      if (toDateInput) toDateInput.value = '';

      currentSearch = '';
      selectedDoctor = 'all';
      selectedCity = 'all';
      fromDate = '';
      toDate = '';

      // Reset Preset Pills
      presetPills.forEach(p => p.classList.remove('active'));
      const allPill = document.querySelector('.filter-pill[data-preset="all"]');
      if (allPill) allPill.classList.add('active');

      resetAllPages();
      renderAll();
    });
  }

  // Preset Date Filter Pills
  presetPills.forEach(pill => {
    pill.addEventListener('click', () => {
      presetPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');

      const preset = pill.getAttribute('data-preset');
      activePreset = preset;
      const today = new Date();

      if (preset === 'all') {
        fromDate = '';
        toDate = '';
      } else if (preset === 'today') {
        const dStr = today.toISOString().split('T')[0];
        fromDate = dStr;
        toDate = dStr;
      } else if (preset === 'week') {
        const startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - 7);
        fromDate = startOfWeek.toISOString().split('T')[0];
        toDate = today.toISOString().split('T')[0];
      } else if (preset === 'month') {
        const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        fromDate = startOfMonth.toISOString().split('T')[0];
        toDate = today.toISOString().split('T')[0];
      } else if (preset === 'year') {
        const startOfYear = new Date(today.getFullYear(), 0, 1);
        fromDate = startOfYear.toISOString().split('T')[0];
        toDate = today.toISOString().split('T')[0];
      }

      if (fromDateInput) fromDateInput.value = fromDate;
      if (toDateInput) toDateInput.value = toDate;

      resetAllPages();
      renderAll();
    });
  });

  // ==========================================================================
  // Excel Export Module (Using SheetJS with CSV Fallback)
  // ==========================================================================

  // Attach individual table export buttons
  const exportBtnTransactions = document.getElementById('exportTransactionsBtn');
  const exportBtnDoctor = document.getElementById('exportDoctorBtn');
  const exportBtnPrakruti = document.getElementById('exportPrakrutiBtn');
  const exportBtnProgramme = document.getElementById('exportProgrammeBtn');

  if (exportBtnTransactions) {
    exportBtnTransactions.addEventListener('click', () => exportSingleTable('transactions'));
  }
  if (exportBtnDoctor) {
    exportBtnDoctor.addEventListener('click', () => exportSingleTable('doctor'));
  }
  if (exportBtnPrakruti) {
    exportBtnPrakruti.addEventListener('click', () => exportSingleTable('prakruti'));
  }
  if (exportBtnProgramme) {
    exportBtnProgramme.addEventListener('click', () => exportSingleTable('programme'));
  }

  // Master Export: Downloads all 4 tables as multiple worksheets in one Excel workbook
  if (exportAllMasterBtn) {
    exportAllMasterBtn.addEventListener('click', () => exportAllTables());
  }

  function exportSingleTable(type) {
    const { txns, docs, prak, prog } = getFilteredData();
    const isXlsxAvailable = typeof XLSX !== 'undefined';

    if (type === 'transactions') {
      const exportRows = txns.map(t => ({
        'No.': t.display_no || t.no,
        'Order / Txn ID': t.order_id,
        'Receipt No': t.receipt_no,
        'Date': t.transaction_date,
        'Name': t.patient_name,
        'Role': t.user_role || 'Patient',
        'Phone': t.patient_phone,
        'Service / Programme': t.item_title,
        'Service Type': t.service_type,
        'Amount': t.amount,
        'Status': t.payment_status
      }));
      downloadData(exportRows, 'Cashfree_Transactions', 'Transactions', isXlsxAvailable);
    } else if (type === 'doctor') {
      const exportRows = docs.map(d => ({
        'No.': d.display_no || d.no,
        'Doctor Name': d.doctor_name,
        'Consultant Number': d.consultant_number,
        'Package Number': d.package_number,
        'consultant Amount': d.consultant_amount,
        'Package Amount': d.package_amount,
        'Total Amount': d.total_amount
      }));
      downloadData(exportRows, 'Doctor_Price_Calculator', 'Doctor Pricing', isXlsxAvailable);
    } else if (type === 'prakruti') {
      const exportRows = prak.map(p => ({
        'No.': p.display_no || p.no,
        'Name': p.name,
        'Age': p.age,
        'Number': p.number,
        'city': p.city,
        'Prakruti Analysis': p.prakruti_analysis,
        'Health Concern': p.health_concern,
        'Booked Appointment Date': p.booked_appointment_date
      }));
      downloadData(exportRows, 'Prakruti_Consultation_Bookings', 'Prakruti Analysis', isXlsxAvailable);
    } else if (type === 'programme') {
      const exportRows = prog.map(pr => ({
        'No.': pr.display_no || pr.no,
        'Programme': pr.programme,
        'Doctor Margin (40%)': pr.doctor_margin !== undefined ? pr.doctor_margin : (Number(pr.amount) || 0) * 0.40,
        'Company Margin (60%)': pr.company_margin !== undefined ? pr.company_margin : (Number(pr.amount) || 0) * 0.60,
        'City': pr.city,
        'Enrollment date': pr.enrollment_date,
        'Total Amount': pr.total_amount
      }));
      downloadData(exportRows, 'Programme_Price_Calculator', 'Programme Pricing', isXlsxAvailable);
    }
  }

  function exportAllTables() {
    const { txns, docs, prak, prog } = getFilteredData();
    const isXlsxAvailable = typeof XLSX !== 'undefined';

    const txnRows = txns.map(t => ({
      'No.': t.display_no || t.no,
      'Order / Txn ID': t.order_id,
      'Receipt No': t.receipt_no,
      'Date': t.transaction_date,
      'Name': t.patient_name,
      'Role': t.user_role || 'Patient',
      'Phone': t.patient_phone,
      'Service / Programme': t.item_title,
      'Service Type': t.service_type,
      'Amount': t.amount,
      'Status': t.payment_status
    }));

    const doctorRows = docs.map(d => ({
      'No.': d.display_no || d.no,
      'Doctor Name': d.doctor_name,
      'Consultant Number': d.consultant_number,
      'Package Number': d.package_number,
      'consultant Amount': d.consultant_amount,
      'Package Amount': d.package_amount,
      'Total Amount': d.total_amount
    }));

    const prakrutiRows = prak.map(p => ({
      'No.': p.display_no || p.no,
      'Name': p.name,
      'Age': p.age,
      'Number': p.number,
      'city': p.city,
      'Prakruti Analysis': p.prakruti_analysis,
      'Health Concern': p.health_concern,
      'Booked Appointment Date': p.booked_appointment_date
    }));

    const programmeRows = prog.map(pr => ({
      'No.': pr.display_no || pr.no,
      'Programme': pr.programme,
      'Doctor Margin (40%)': pr.doctor_margin !== undefined ? pr.doctor_margin : (Number(pr.amount) || 0) * 0.40,
      'Company Margin (60%)': pr.company_margin !== undefined ? pr.company_margin : (Number(pr.amount) || 0) * 0.60,
      'City': pr.city,
      'Enrollment date': pr.enrollment_date,
      'Total Amount': pr.total_amount
    }));

    if (isXlsxAvailable) {
      const wb = XLSX.utils.book_new();

      const wsTxn = XLSX.utils.json_to_sheet(txnRows);
      const wsDoctor = XLSX.utils.json_to_sheet(doctorRows);
      const wsPrakruti = XLSX.utils.json_to_sheet(prakrutiRows);
      const wsProgramme = XLSX.utils.json_to_sheet(programmeRows);

      XLSX.utils.book_append_sheet(wb, wsTxn, 'Transactions');
      XLSX.utils.book_append_sheet(wb, wsDoctor, 'Doctor Pricing');
      XLSX.utils.book_append_sheet(wb, wsPrakruti, 'Prakruti Consultations');
      XLSX.utils.book_append_sheet(wb, wsProgramme, 'Programme Pricing');

      XLSX.writeFile(wb, `Price_Calculator_All_Tables_${new Date().toISOString().split('T')[0]}.xlsx`);
    } else {
      // Fallback CSV download for each table
      downloadCSV(txnRows, 'Cashfree_Transactions.csv');
      setTimeout(() => downloadCSV(doctorRows, 'Doctor_Price_Calculator.csv'), 250);
      setTimeout(() => downloadCSV(prakrutiRows, 'Prakruti_Consultation_Bookings.csv'), 500);
      setTimeout(() => downloadCSV(programmeRows, 'Programme_Price_Calculator.csv'), 750);
    }
  }

  function downloadData(rows, filename, sheetName, isXlsx) {
    if (isXlsx) {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, sheetName || 'Data');
      XLSX.writeFile(wb, `${filename}_${new Date().toISOString().split('T')[0]}.xlsx`);
    } else {
      downloadCSV(rows, `${filename}_${new Date().toISOString().split('T')[0]}.csv`);
    }
  }

  function downloadCSV(rows, filename) {
    if (!rows || !rows.length) return;
    const separator = ',';
    const keys = Object.keys(rows[0]);
    const csvContent =
      keys.join(separator) +
      '\n' +
      rows.map(row => {
        return keys.map(k => {
          let cell = row[k] === null || row[k] === undefined ? '' : String(row[k]);
          cell = cell.replace(/"/g, '""');
          if (cell.search(/("|,|\n)/g) >= 0) {
            cell = `"${cell}"`;
          }
          return cell;
        }).join(separator);
      }).join('\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // Initial Data Load
  loadBillingData();
});
