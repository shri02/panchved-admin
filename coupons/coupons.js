/**
 * Ocayur Admin Portal - Coupons Management
 */
document.addEventListener('DOMContentLoaded', () => {
  const menuToggleBtn = document.getElementById('menuToggleBtn');
  const sidebar = document.getElementById('sidebar');
  const sidebarOverlay = document.getElementById('sidebarOverlay');
  if (menuToggleBtn && sidebar && sidebarOverlay) {
    menuToggleBtn.addEventListener('click', () => {
      sidebar.classList.toggle('open');
      sidebarOverlay.classList.toggle('active');
    });
    sidebarOverlay.addEventListener('click', () => {
      sidebar.classList.remove('open');
      sidebarOverlay.classList.remove('active');
    });
  }

  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  let editingCouponId = null;
  let couponsById = new Map();

  const couponFormCard = document.getElementById('couponFormCard');
  const couponFormHeading = document.getElementById('couponFormHeading');
  const btnSaveCoupon = document.getElementById('btnSaveCoupon');
  const btnCancelEdit = document.getElementById('btnCancelEdit');

  const couponCodeInput = document.getElementById('couponCode');
  const btnGenCode = document.getElementById('btnGenCode');
  if (btnGenCode && couponCodeInput) {
    btnGenCode.addEventListener('click', () => {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = 'OCA';
      for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
      couponCodeInput.value = code;
    });
  }

  async function loadCoupons() {
    const tbody = document.getElementById('couponsTableBody');
    const ubody = document.getElementById('usagesTableBody');
    try {
      const res = await fetch('../api/coupons.php');
      const data = await res.json();
      if (!data.success) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:#dc2626;padding:20px;">${esc(data.message || 'Unable to load coupons.')}</td></tr>`;
        return;
      }

      const list = Array.isArray(data.coupons) ? data.coupons : [];
      couponsById = new Map(list.map(c => [Number(c.id), c]));
      if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#64748b;padding:24px;">No coupons generated yet.</td></tr>';
      } else {
        tbody.innerHTML = list.map(c => {
          const disc = c.is_free_bypass ? '100% Free (Dev Bypass)' : (c.discount_type === 'percent' ? `${c.discount_value}%` : `₹${c.discount_value}`);
          const cap = c.max_discount ? `Max ₹${c.max_discount}` : 'No cap';
          const perUser = c.per_user_limit ? ` • ${c.per_user_limit}/user` : '';
          const used = c.usage_limit ? `${c.used_count} / ${c.usage_limit}` : `${c.used_count} / ∞`;
          const badge = c.status === 'Active' ? '<span class="badge-active">Active</span>' : '<span class="badge-inactive">Inactive</span>';
          const nextStatus = c.status === 'Active' ? 'Inactive' : 'Active';
          return `
            <tr>
              <td><span class="coupon-code-pill">${esc(c.code)}</span></td>
              <td>${esc(c.title || '--')}</td>
              <td><strong>${esc(disc)}</strong></td>
              <td style="text-transform: capitalize;">${esc(c.applicable_to)}</td>
              <td>Min ₹${c.min_amount} • ${esc(cap)}${esc(perUser)}</td>
              <td>${esc(used)}</td>
              <td>${esc(c.valid_until || 'No expiry')}</td>
              <td>${badge}</td>
              <td style="display:flex;gap:6px;">
                <button type="button" class="btn-sm btn-sm-edit" onclick="editCoupon(${c.id})">Edit</button>
                <button type="button" class="btn-sm" onclick="toggleCouponStatus(${c.id}, '${nextStatus}')">${c.status === 'Active' ? 'Disable' : 'Enable'}</button>
                <button type="button" class="btn-sm btn-sm-danger" onclick="deleteCoupon(${c.id}, '${esc(c.code)}')">Delete</button>
              </td>
            </tr>
          `;
        }).join('');
      }

      const usages = Array.isArray(data.usages) ? data.usages : [];
      if (ubody) {
        if (usages.length === 0) {
          ubody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#64748b;padding:20px;">No coupon redemptions recorded yet.</td></tr>';
        } else {
          ubody.innerHTML = usages.map(u => `
            <tr>
              <td><span class="coupon-code-pill">${esc(u.coupon_code)}</span></td>
              <td>${esc(u.user_name || 'User')} <small style="color:#64748b;">(${esc(u.user_type)})</small></td>
              <td>${esc(u.service_type || '--')}</td>
              <td>₹${Number(u.original_amount || 0).toFixed(2)}</td>
              <td style="color:#16a34a;font-weight:600;">-₹${Number(u.discount_amount || 0).toFixed(2)}</td>
              <td><strong>₹${Number(u.final_amount || 0).toFixed(2)}</strong></td>
              <td>${esc(u.used_at || '--')}</td>
            </tr>
          `).join('');
        }
      }
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:#dc2626;padding:20px;">Error loading coupons: ${esc(err.message)}</td></tr>`;
    }
  }

  function resetEditMode() {
    editingCouponId = null;
    if (form) form.reset();
    if (couponFormHeading) couponFormHeading.textContent = 'Generate New Coupon';
    if (btnSaveCoupon) btnSaveCoupon.textContent = 'Create Coupon';
    if (btnCancelEdit) btnCancelEdit.style.display = 'none';
  }

  if (btnCancelEdit) {
    btnCancelEdit.addEventListener('click', resetEditMode);
  }

  window.editCoupon = (id) => {
    const c = couponsById.get(Number(id));
    if (!c) return;
    editingCouponId = Number(c.id);

    document.getElementById('couponCode').value = c.code || '';
    document.getElementById('couponTitle').value = c.title || '';
    document.getElementById('couponType').value = c.discount_type || 'percent';
    document.getElementById('couponValue').value = c.discount_value ?? '';
    document.getElementById('couponTarget').value = c.applicable_to || 'all';
    document.getElementById('couponMinAmount').value = c.min_amount ?? 0;
    document.getElementById('couponMaxDiscount').value = c.max_discount ?? '';
    document.getElementById('couponUsageLimit').value = c.usage_limit ?? '';
    document.getElementById('couponPerUserLimit').value = c.per_user_limit ?? '';
    document.getElementById('couponValidUntil').value = c.valid_until ? String(c.valid_until).slice(0, 10) : '';
    const freeBypassEl = document.getElementById('couponFreeBypass');
    if (freeBypassEl) freeBypassEl.checked = Boolean(c.is_free_bypass);

    if (couponFormHeading) couponFormHeading.textContent = `Edit Coupon: ${c.code}`;
    if (btnSaveCoupon) btnSaveCoupon.textContent = 'Update Coupon';
    if (btnCancelEdit) btnCancelEdit.style.display = 'inline-block';

    if (couponFormCard) {
      couponFormCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  window.toggleCouponStatus = async (id, status) => {
    const res = await fetch('../api/coupons.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle_status', id, status })
    });
    const data = await res.json();
    if (data.success) loadCoupons();
    else alert(data.message || 'Failed to update status.');
  };

  window.deleteCoupon = async (id, code) => {
    if (!confirm(`Delete coupon "${code}"?`)) return;
    const res = await fetch('../api/coupons.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id })
    });
    const data = await res.json();
    if (data.success) loadCoupons();
    else alert(data.message || 'Failed to delete coupon.');
  };

  const form = document.getElementById('createCouponForm');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = btnSaveCoupon || document.getElementById('btnSaveCoupon');
      const isEdit = editingCouponId !== null;
      btn.disabled = true;
      btn.textContent = isEdit ? 'Updating...' : 'Saving...';
      try {
        const res = await fetch('../api/coupons.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: isEdit ? 'update' : 'create',
            id: isEdit ? editingCouponId : undefined,
            code: document.getElementById('couponCode').value.trim().toUpperCase(),
            title: document.getElementById('couponTitle').value.trim(),
            discount_type: document.getElementById('couponType').value,
            discount_value: document.getElementById('couponValue').value,
            applicable_to: document.getElementById('couponTarget').value,
            min_amount: document.getElementById('couponMinAmount').value || 0,
            max_discount: document.getElementById('couponMaxDiscount').value || null,
            usage_limit: document.getElementById('couponUsageLimit').value || null,
            per_user_limit: document.getElementById('couponPerUserLimit').value || null,
            is_free_bypass: document.getElementById('couponFreeBypass')?.checked || false,
            valid_until: document.getElementById('couponValidUntil').value || null
          })
        });
        const data = await res.json();
        if (data.success) {
          resetEditMode();
          loadCoupons();
        } else {
          alert(data.message || `Could not ${isEdit ? 'update' : 'create'} coupon.`);
        }
      } catch (err) {
        alert(`Error ${isEdit ? 'updating' : 'creating'} coupon: ` + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = editingCouponId !== null ? 'Update Coupon' : 'Create Coupon';
      }
    });
  }

  loadCoupons();
});
