(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const LOCAL_KEY = 'simpadis-dispositions-v1';
  const config = window.APP_CONFIG || {};
  const onlineMode = Boolean(config.supabaseUrl && config.supabaseAnonKey && window.supabase);
  let db = null;
  let currentUser = null;
  let records = [];
  let toastTimer = null;
  let sessionCheckInProgress = false;

  const RECIPIENT_OPTIONS = [
    'Kasijianbang Dik', 'Kasijianbang Lat', 'Pasijianbang Kur',
    'Pasijianbang Evlat', 'Batimin', 'Penata Min'
  ];
  const DIRECTIVE_OPTIONS = [
    'Hadir', 'Wakili', 'Ingatkan', 'Siapkan', 'Pelajari', 'Pedomani',
    'Koordinasikan', 'Saran', 'Tindaklanjuti', 'Laporkan hasilnya',
    'Sebagai bahan', 'Arsip', 'UMP', 'UDL', 'UDK', 'Buat SE', 'Buat ST', 'Buat Sprin'
  ];

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }
  function dateLabel(value) {
    if (!value) return '—';
    const d = new Date(`${value}T00:00:00`);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function dateTimeLabel(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function showToast(message) {
    const toast = $('toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
  }
  function getLocalRecords() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); }
    catch { return []; }
  }
  function saveLocalRecords() {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(records));
  }
  function statusClass(status) {
    return status === 'Selesai' ? 'selesai' : status === 'Diproses' ? 'diproses' : 'baru';
  }
  function statusBadge(status) {
    const safe = status || 'Baru';
    return `<span class="status-badge ${statusClass(safe)}">${escapeHtml(safe)}</span>`;
  }
  function recordNumber(record) {
    return record.agenda_no || record.letter_no || 'Tanpa nomor agenda';
  }
  function recordCard(record) {
    const subject = record.subject || '(Tanpa perihal)';
    const from = record.received_from || 'Pengirim belum diisi';
    const letter = record.letter_no ? `No. surat: ${escapeHtml(record.letter_no)}` : 'Nomor surat belum diisi';
    return `<article class="record-card">
      <div class="record-symbol">▤</div>
      <div class="record-main"><h3>${escapeHtml(subject)}</h3>
        <div class="record-meta"><span class="record-no">${escapeHtml(recordNumber(record))}</span><span>${escapeHtml(from)}</span><span>${escapeHtml(letter)}</span><span>${dateLabel(record.received_date)}</span></div>
      </div>
      <div class="record-actions">${statusBadge(record.status)}
        <button class="small-action" data-edit="${escapeHtml(record.id)}">Buka</button>
        <button class="small-action" data-print="${escapeHtml(record.id)}" title="Cetak">Cetak</button>
        <button class="small-action" data-delete="${escapeHtml(record.id)}" title="Hapus">Hapus</button>
      </div>
    </article>`;
  }
  function renderStats() {
    $('statTotal').textContent = records.length;
    $('statNew').textContent = records.filter(r => (r.status || 'Baru') === 'Baru').length;
    $('statProgress').textContent = records.filter(r => r.status === 'Diproses').length;
    $('statDone').textContent = records.filter(r => r.status === 'Selesai').length;
  }
  function renderRecent() {
    const el = $('recentList');
    const latest = records.slice(0, 5);
    el.innerHTML = latest.length ? latest.map(recordCard).join('') : emptyState('Belum ada disposisi', 'Data disposisi yang dibuat akan tampil di bagian ini.');
  }
  function renderAll() {
    const query = ($('searchInput')?.value || '').trim().toLowerCase();
    const status = $('statusFilter')?.value || 'all';
    const filtered = records.filter(r => {
      const haystack = [r.agenda_no, r.received_from, r.letter_no, r.subject, r.forwarded_to].join(' ').toLowerCase();
      return (!query || haystack.includes(query)) && (status === 'all' || (r.status || 'Baru') === status);
    });
    $('allRecords').innerHTML = filtered.length ? filtered.map(recordCard).join('') : emptyState(query || status !== 'all' ? 'Data tidak ditemukan' : 'Arsip masih kosong', query || status !== 'all' ? 'Coba ubah kata kunci atau filter status.' : 'Mulai dengan membuat lembar disposisi pertama.');
  }
  function emptyState(title, description) {
    return `<div class="empty-state"><div class="empty-icon">▤</div><b>${escapeHtml(title)}</b><p>${escapeHtml(description)}</p></div>`;
  }
  function updateLists() {
    records.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    renderStats(); renderRecent(); renderAll();
  }
  async function loadRecords() {
    if (!onlineMode) {
      records = getLocalRecords();
      updateLists();
      return;
    }
    const { data, error } = await db.from('dispositions').select('*').order('created_at', { ascending: false });
    if (error) {
      showToast(`Gagal memuat data: ${error.message}`);
      return;
    }
    records = data || [];
    updateLists();
  }
  function showPage(page) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active-page'));
    $(`page-${page}`).classList.add('active-page');
    document.querySelectorAll('.nav-item, .mobile-nav button').forEach(n => n.classList.toggle('active', n.dataset.page === page));
    const labels = { dashboard: 'Ringkasan', records: 'Data disposisi', new: 'Buat disposisi' };
    $('breadcrumbCurrent').textContent = labels[page] || 'Ringkasan';
    if (page === 'records') renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function setDefaultDates() {
    const today = new Date();
    const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (!$('receivedDate').value) $('receivedDate').value = localDate;
  }
  function openNewForm() {
    $('dispositionForm').reset();
    $('recordId').value = '';
    $('formTitle').textContent = 'Buat disposisi baru';
    $('saveBtn').innerHTML = 'Simpan disposisi <span>→</span>';
    $('status').value = 'Baru';
    $('kasiType').value = 'Dik/Lat';
    setDefaultDates();
    showPage('new');
  }
  function getChecked(name) {
    return [...document.querySelectorAll(`input[name="${name}"]:checked`)].map(el => el.value);
  }
  function setChecked(name, values) {
    const set = new Set(values || []);
    document.querySelectorAll(`input[name="${name}"]`).forEach(el => { el.checked = set.has(el.value); });
  }
  function fillForm(record) {
    const mapping = {
      recordId: 'id', agendaNo: 'agenda_no', receivedFrom: 'received_from', letterNo: 'letter_no',
      letterDate: 'letter_date', receivedDate: 'received_date', receivedTime: 'received_time',
      forwardedTo: 'forwarded_to', forwardedDate: 'forwarded_date', subject: 'subject',
      recipientOther1: 'recipient_other_1', recipientOther2: 'recipient_other_2', noteKabag: 'note_kabag',
      noteKasi: 'note_kasi', kasiType: 'kasi_type', resolution: 'resolution', status: 'status'
    };
    $('dispositionForm').reset();
    Object.entries(mapping).forEach(([id, key]) => {
      let value = record[key] ?? (id === 'kasiType' ? 'Dik/Lat' : '');
      if (id === 'receivedTime' && typeof value === 'string') value = value.slice(0, 5);
      $(id).value = value;
    });
    setChecked('recipient', record.recipients || []);
    setChecked('directive', record.directives || []);
    $('formTitle').textContent = 'Ubah disposisi';
    $('saveBtn').innerHTML = 'Simpan perubahan <span>→</span>';
    showPage('new');
  }
  function formPayload() {
    return {
      agenda_no: $('agendaNo').value.trim(),
      received_from: $('receivedFrom').value.trim(),
      letter_no: $('letterNo').value.trim(),
      letter_date: $('letterDate').value || null,
      received_date: $('receivedDate').value || null,
      received_time: $('receivedTime').value || null,
      forwarded_to: $('forwardedTo').value.trim(),
      forwarded_date: $('forwardedDate').value || null,
      subject: $('subject').value.trim(),
      recipients: getChecked('recipient'),
      recipient_other_1: $('recipientOther1').value.trim(),
      recipient_other_2: $('recipientOther2').value.trim(),
      directives: getChecked('directive'),
      note_kabag: $('noteKabag').value.trim(),
      note_kasi: $('noteKasi').value.trim(),
      kasi_type: $('kasiType').value,
      resolution: $('resolution').value.trim(),
      status: $('status').value
    };
  }
  async function saveDisposition(event) {
    event.preventDefault();
    const payload = formPayload();
    if (!payload.subject) { $('subject').focus(); showToast('Perihal wajib diisi.'); return; }
    const id = $('recordId').value;
    const button = $('saveBtn');
    button.disabled = true; button.textContent = 'Menyimpan...';
    try {
      if (onlineMode) {
        if (!currentUser) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');
        if (id) {
          const { error } = await db.from('dispositions').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', id);
          if (error) throw error;
        } else {
          const { error } = await db.from('dispositions').insert({ ...payload, created_by: currentUser.id, created_by_email: currentUser.email });
          if (error) throw error;
        }
      } else {
        if (id) {
          records = records.map(r => r.id === id ? { ...r, ...payload, updated_at: new Date().toISOString() } : r);
        } else {
          records.unshift({ id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())), ...payload, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), created_by_email: 'Mode pratinjau' });
        }
        saveLocalRecords();
      }
      await loadRecords();
      showToast(id ? 'Perubahan disposisi berhasil disimpan.' : 'Disposisi berhasil ditambahkan.');
      showPage('records');
      $('dispositionForm').reset(); $('recordId').value = '';
    } catch (error) {
      showToast(`Tidak dapat menyimpan: ${error.message || 'Terjadi kesalahan.'}`);
    } finally {
      button.disabled = false;
      button.innerHTML = id ? 'Simpan perubahan <span>→</span>' : 'Simpan disposisi <span>→</span>';
    }
  }
  async function deleteRecord(id) {
    const record = records.find(r => r.id === id);
    if (!record || !window.confirm(`Hapus disposisi "${record.subject}"? Tindakan ini tidak dapat dibatalkan.`)) return;
    try {
      if (onlineMode) {
        const { error } = await db.from('dispositions').delete().eq('id', id);
        if (error) throw error;
      } else {
        records = records.filter(r => r.id !== id); saveLocalRecords();
      }
      await loadRecords(); showToast('Data disposisi telah dihapus.');
    } catch (error) { showToast(`Gagal menghapus: ${error.message || 'Terjadi kesalahan.'}`); }
  }
  function checkboxPrint(label, checked) {
    return `<span class="print-check"><span class="print-box">${checked ? '✓' : ''}</span>${escapeHtml(label)}</span>`;
  }
  function printRecord(record) {
    const recipients = [...(record.recipients || [])];
    if (record.recipient_other_1) recipients.push(record.recipient_other_1);
    if (record.recipient_other_2) recipients.push(record.recipient_other_2);
    const directives = record.directives || [];
    const recipientHtml = RECIPIENT_OPTIONS.map(v => checkboxPrint(v, recipients.includes(v))).join('');
    const directiveHtml = DIRECTIVE_OPTIONS.map(v => checkboxPrint(v, directives.includes(v))).join('');
    const field = (label, value) => `<div>${label}</div><div>:</div><div class="print-value">${escapeHtml(value || '')}</div>`;
    $('printRoot').innerHTML = `<div class="print-paper">
      <div class="print-head"><div class="org">PUSDIKLATPASSUS KOPASSUS</div><div class="unit">BAGIAN PENGKAJIAN DAN PENGEMBANGAN</div><div class="print-title">LEMBAR DISPOSISI</div><div class="print-agenda">NO. AGENDA / ${escapeHtml(record.agenda_no || '')} / BAGJIANBANG/${new Date().getFullYear()}</div></div>
      <div class="print-rule"></div>
      <div class="print-fields">${field('TERIMA DARI', record.received_from)}${field('NOMOR SURAT', record.letter_no)}${field('TANGGAL SURAT', dateLabel(record.letter_date))}${field('TANGGAL TERIMA', dateLabel(record.received_date))}${field('PUKUL', record.received_time)}${field('DITERUSKAN KEPADA', record.forwarded_to)}${field('TANGGAL', dateLabel(record.forwarded_date))}</div>
      <div class="print-rule"></div>
      <div class="print-fields">${field('PERIHAL', record.subject)}</div>
      <div class="print-section"><div style="text-align:center;font-weight:bold">DISPOSISI KABAGJIANBANG</div></div>
      <div class="print-small"><b>KEPADA YTH :</b></div><div class="print-recips">${recipientHtml}${record.recipient_other_1 ? checkboxPrint(record.recipient_other_1, true) : ''}${record.recipient_other_2 ? checkboxPrint(record.recipient_other_2, true) : ''}</div>
      <div class="print-rule"></div><div class="print-recips">${directiveHtml}</div>
      <div class="print-notes"><div class="print-note"><div class="print-note-title">CATATAN KABAGJIANBANG :</div><div class="print-note-content">${escapeHtml(record.note_kabag || '')}</div></div><div class="print-note"><div class="print-note-title">CATATAN KASIJIANBANG ${escapeHtml(record.kasi_type || 'DIK/LAT').toUpperCase()} :</div><div class="print-note-content">${escapeHtml(record.note_kasi || '')}</div></div></div>
      <div class="print-resolution"><b>PENYELESAIAN :</b><div style="white-space:pre-wrap;margin-top:2mm">${escapeHtml(record.resolution || '')}</div><div style="margin-top:3mm">STATUS : <b>${escapeHtml(record.status || 'Baru')}</b></div></div>
    </div>`;
    window.print();
  }
  function exportCsv() {
    if (!records.length) { showToast('Belum ada data untuk diekspor.'); return; }
    const columns = [
      ['agenda_no','Nomor Agenda'],['received_from','Terima Dari'],['letter_no','Nomor Surat'],['letter_date','Tanggal Surat'],
      ['received_date','Tanggal Terima'],['received_time','Pukul'],['forwarded_to','Diteruskan Kepada'],['forwarded_date','Tanggal Diteruskan'],
      ['subject','Perihal'],['recipients','Kepada Yth'],['recipient_other_1','Tujuan Lain 1'],['recipient_other_2','Tujuan Lain 2'],
      ['directives','Instruksi'],['note_kabag','Catatan Kabagjianbang'],['note_kasi','Catatan Kasijianbang'],['kasi_type','Jenis Catatan'],
      ['resolution','Penyelesaian'],['status','Status'],['created_by_email','Dibuat Oleh'],['created_at','Waktu Input']
    ];
    const quote = value => `"${String(Array.isArray(value) ? value.join('; ') : value ?? '').replace(/"/g, '""')}"`;
    const csv = [columns.map(c => quote(c[1])).join(','), ...records.map(r => columns.map(c => quote(r[c[0]])).join(','))].join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = `arsip-disposisi-${new Date().toISOString().slice(0,10)}.csv`; a.click(); URL.revokeObjectURL(url);
    showToast('Ekspor CSV berhasil dibuat.');
  }
  function setUser(user) {
    currentUser = user;
    if (user) {
      $('userName').textContent = user.profile?.full_name || (user.email ? user.email.split('@')[0] : 'Pengguna');
      $('userEmail').textContent = user.email || '';
      $('userAvatar').textContent = (user.email || 'U').charAt(0).toUpperCase();
    }
  }
  async function startApp() {
    $('todayLabel').textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (!onlineMode) {
      $('loginScreen').classList.add('hidden');
      $('appShell').classList.remove('hidden');
      $('demoNotice').classList.remove('hidden');
      $('modeLabel').textContent = 'Mode lokal';
      if (config.supabaseUrl && config.supabaseAnonKey && !window.supabase) { $('demoNotice').querySelector('b').textContent = 'Koneksi database belum siap'; $('demoNotice').querySelector('p').textContent = 'Pustaka Supabase belum berhasil dimuat. Periksa koneksi internet atau konfigurasi sebelum memasukkan data bersama.'; }
      $('logoutBtn').classList.add('hidden');
      $('userName').textContent = 'Pratinjau'; $('userEmail').textContent = 'Data di perangkat ini'; $('userAvatar').textContent = 'P';
      await loadRecords();
      return;
    }
    $('demoNotice').classList.add('hidden');
    $('modeLabel').textContent = 'Online';
    $('loginScreen').classList.remove('hidden');
    $('appShell').classList.add('hidden');
    db = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    const { data } = await db.auth.getSession();
    if (data?.session?.user) await enterOnlineApp(data.session.user);
    db.auth.onAuthStateChange((event, session) => {
      if (session?.user && ['SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(event)) {
        Promise.resolve().then(() => enterOnlineApp(session.user));
      } else if (event === 'SIGNED_OUT' || !session?.user) {
        currentUser = null;
        $('appShell').classList.add('hidden'); $('loginScreen').classList.remove('hidden');
        $('logoutBtn').classList.add('hidden');
      }
    });
  }
  async function enterOnlineApp(user) {
    if (sessionCheckInProgress) return;
    sessionCheckInProgress = true;
    try {
      const { data: profile, error } = await db.from('profiles')
        .select('id, email, full_name, status, role').eq('id', user.id).maybeSingle();
      if (error || !profile || profile.status !== 'approved') {
        const message = profile?.status === 'pending'
          ? 'Pendaftaran berhasil, tetapi akun masih menunggu persetujuan administrator Bagian Jianbang.'
          : 'Akun belum memiliki persetujuan akses. Hubungi administrator SIMPADIS.';
        await db.auth.signOut();
        $('loginError').textContent = message;
        return;
      }
      setUser({ ...user, email: profile.email || user.email, profile });
      $('loginError').textContent = '';
      $('signupMessage').classList.add('hidden');
      $('loginScreen').classList.add('hidden'); $('appShell').classList.remove('hidden');
      $('logoutBtn').classList.remove('hidden');
      await loadRecords();
    } finally {
      sessionCheckInProgress = false;
    }
  }
  function showAuthMode(mode) {
    const signup = mode === 'signup';
    $('loginForm').classList.toggle('hidden', signup);
    $('signupForm').classList.toggle('hidden', !signup);
    $('showSignupBtn').classList.toggle('hidden', signup);
    $('loginError').textContent = '';
    $('signupMessage').classList.add('hidden');
  }

  document.addEventListener('click', async (event) => {
    const pageButton = event.target.closest('[data-page]');
    if (pageButton) { if (pageButton.dataset.page === 'new') openNewForm(); else showPage(pageButton.dataset.page); return; }
    const newButton = event.target.closest('[data-action="new"]');
    if (newButton) { openNewForm(); return; }
    const editButton = event.target.closest('[data-edit]');
    if (editButton) { const r = records.find(x => x.id === editButton.dataset.edit); if (r) fillForm(r); return; }
    const printButton = event.target.closest('[data-print]');
    if (printButton) { const r = records.find(x => x.id === printButton.dataset.print); if (r) printRecord(r); return; }
    const deleteButton = event.target.closest('[data-delete]');
    if (deleteButton) { await deleteRecord(deleteButton.dataset.delete); return; }
  });
  $('dispositionForm').addEventListener('submit', saveDisposition);
  $('resetFormBtn').addEventListener('click', () => {
    const id = $('recordId').value;
    if (id) { const r = records.find(x => x.id === id); if (r) fillForm(r); }
    else { openNewForm(); }
  });
  $('searchInput').addEventListener('input', renderAll);
  $('statusFilter').addEventListener('change', renderAll);
  $('exportBtn').addEventListener('click', exportCsv);
  $('showSignupBtn').addEventListener('click', () => showAuthMode('signup'));
  $('showLoginBtn').addEventListener('click', () => showAuthMode('login'));
  $('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    $('loginError').textContent = '';
    const button = event.submitter; if (button) button.disabled = true;
    try {
      const { error } = await db.auth.signInWithPassword({ email: $('loginEmail').value.trim(), password: $('loginPassword').value });
      if (error) $('loginError').textContent = error.message;
    } catch (error) { $('loginError').textContent = error.message || 'Login gagal. Coba kembali.'; }
    finally { if (button) button.disabled = false; }
  });
  $('signupForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    $('loginError').textContent = '';
    $('signupMessage').classList.add('hidden');
    const name = $('signupName').value.trim();
    const email = $('signupEmail').value.trim();
    const password = $('signupPassword').value;
    const confirm = $('signupPasswordConfirm').value;
    if (password.length < 8) { $('loginError').textContent = 'Kata sandi minimal 8 karakter.'; return; }
    if (password !== confirm) { $('loginError').textContent = 'Ulangi kata sandi belum sama.'; return; }
    const button = event.submitter; if (button) { button.disabled = true; button.textContent = 'Mendaftarkan...'; }
    try {
      const { data, error } = await db.auth.signUp({
        email, password,
        options: { data: { full_name: name }, emailRedirectTo: window.location.href.split('#')[0] }
      });
      if (error) throw error;
      $('signupMessage').textContent = data?.session
        ? 'Pendaftaran diterima. Akun Anda menunggu persetujuan administrator sebelum dapat mengakses data.'
        : 'Pendaftaran berhasil. Silakan cek email untuk verifikasi, lalu tunggu persetujuan administrator Bagian Jianbang.';
      $('signupMessage').classList.remove('hidden');
      $('signupForm').reset();
    } catch (error) {
      $('loginError').textContent = error.message || 'Pendaftaran gagal. Periksa kembali data Anda.';
    } finally {
      if (button) { button.disabled = false; button.innerHTML = 'Daftar akun <span>→</span>'; }
    }
  });
  $('logoutBtn').addEventListener('click', async () => {
    if (onlineMode && db) await db.auth.signOut();
  });

  startApp();
})();
