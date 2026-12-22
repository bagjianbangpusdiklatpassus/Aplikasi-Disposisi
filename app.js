(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const LOCAL_KEY = 'simpadis-dispositions-v3';
  const STORAGE_BUCKET = 'surat-masuk';
  const MAX_FILE_SIZE = 10 * 1024 * 1024;
  const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  const config = window.APP_CONFIG || {};
  const onlineMode = Boolean(config.supabaseUrl && config.supabaseAnonKey && window.supabase);
  let db = null;
  let currentUser = null;
  let currentRole = 'staf';
  let records = [];
  let activeRecord = null;
  let toastTimer = null;
  let sessionCheckInProgress = false;

  const RECIPIENT_OPTIONS = ['Kasijianbang Dik', 'Kasijianbang Lat', 'Pasijianbang Kur', 'Pasijianbang Evlat', 'Batimin', 'Penata Min'];
  const DIRECTIVE_OPTIONS = ['Hadir', 'Wakili', 'Ingatkan', 'Siapkan', 'Pelajari', 'Pedomani', 'Koordinasikan', 'Saran', 'Tindaklanjuti', 'Laporkan hasilnya', 'Sebagai bahan', 'Arsip', 'UMP', 'UDL', 'UDK', 'Buat SE', 'Buat ST', 'Buat Sprin'];

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  function dateLabel(value) {
    if (!value) return '—';
    const d = new Date(`${value}T00:00:00`);
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function dateTimeLabel(value) {
    if (!value) return '—';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  }
  function localToday() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function showToast(message) {
    const toast = $('toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3600);
  }
  function getLocalRecords() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); } catch { return []; }
  }
  function saveLocalRecords() { localStorage.setItem(LOCAL_KEY, JSON.stringify(records)); }
  function normalizeRole(role) { return role === 'user' ? 'staf' : (['admin', 'kabag', 'staf'].includes(role) ? role : 'staf'); }
  function canDispose() { return ['admin', 'kabag'].includes(currentRole); }
  function roleLabel(role) { return ({ admin: 'ADMINISTRATOR', kabag: 'KABAGJIANBANG', staf: 'STAF' })[role] || 'STAF'; }
  function stageText(record) { return record.workflow_stage || (record.recipients?.length || record.directives?.length ? 'Sudah Didisposisi' : 'Menunggu Disposisi'); }
  function stageClass(stage) { return stage === 'Sudah Didisposisi' ? 'stage-done' : 'stage-waiting'; }
  function stageBadge(record) { const stage = stageText(record); return `<span class="stage-badge ${stageClass(stage)}">${escapeHtml(stage)}</span>`; }
  function statusBadge(status) {
    const safe = status || 'Baru';
    const cls = safe === 'Selesai' ? 'selesai' : safe === 'Diproses' ? 'diproses' : 'baru';
    return `<span class="status-badge ${cls}">${escapeHtml(safe)}</span>`;
  }
  function recordNumber(record) { return record.agenda_no || 'Belum diberi nomor agenda'; }
  function recordCard(record) {
    const action = canDispose()
      ? `<button class="small-action primary-action" data-dispose="${escapeHtml(record.id)}">${stageText(record) === 'Sudah Didisposisi' ? 'Lihat / ubah' : 'Isi disposisi'}</button>`
      : '';
    const attachment = record.attachment_path
      ? `<button class="small-action" data-attachment="${escapeHtml(record.id)}">Lihat berkas</button>`
      : '<span class="small-muted">Tanpa lampiran</span>';
    const reporter = record.reported_by_name || record.created_by_email || 'Staf';
    return `<article class="record-card">
      <div class="record-symbol">▤</div>
      <div class="record-main"><h3>${escapeHtml(record.subject || '(Tanpa perihal)')}</h3>
        <div class="record-meta"><span class="record-no">Agenda: ${escapeHtml(recordNumber(record))}</span><span>${escapeHtml(record.received_from || 'Pengirim belum diisi')}</span><span>No. surat: ${escapeHtml(record.letter_no || '—')}</span><span>Diterima: ${dateLabel(record.received_date)}</span><span>Pelapor: ${escapeHtml(reporter)}</span></div>
        <div class="record-status-line">${stageBadge(record)} ${statusBadge(record.status || 'Baru')}</div>
      </div>
      <div class="record-actions">${attachment}${action}<button class="small-action" data-print="${escapeHtml(record.id)}" title="Cetak lembar disposisi">Cetak</button></div>
    </article>`;
  }
  function emptyState(title, description) {
    return `<div class="empty-state"><div class="empty-icon">▤</div><b>${escapeHtml(title)}</b><p>${escapeHtml(description)}</p></div>`;
  }
  function renderStats() {
    $('statTotal').textContent = records.length;
    $('statPending').textContent = records.filter(r => stageText(r) === 'Menunggu Disposisi').length;
    $('statDisposed').textContent = records.filter(r => stageText(r) === 'Sudah Didisposisi').length;
    $('statDone').textContent = records.filter(r => r.status === 'Selesai').length;
  }
  function renderRecent() {
    const latest = records.slice(0, 5);
    $('recentList').innerHTML = latest.length ? latest.map(recordCard).join('') : emptyState('Belum ada surat masuk', currentRole === 'staf' ? 'Gunakan menu Laporkan surat untuk mencatat surat masuk.' : 'Laporan surat dari staf akan tampil di bagian ini.');
  }
  function renderAll() {
    const query = ($('searchInput')?.value || '').trim().toLowerCase();
    const stage = $('stageFilter')?.value || 'all';
    const filtered = records.filter(r => {
      const haystack = [r.agenda_no, r.received_from, r.letter_no, r.subject, r.forwarded_to, r.reported_by_name, r.created_by_email].join(' ').toLowerCase();
      return (!query || haystack.includes(query)) && (stage === 'all' || stageText(r) === stage);
    });
    $('allRecords').innerHTML = filtered.length ? filtered.map(recordCard).join('') : emptyState(query || stage !== 'all' ? 'Data tidak ditemukan' : 'Arsip masih kosong', query || stage !== 'all' ? 'Coba ubah kata kunci atau filter proses.' : currentRole === 'staf' ? 'Laporan surat yang Anda kirim akan tersimpan di sini.' : 'Belum ada staf yang melaporkan surat masuk.');
    $('archiveSummary').textContent = `${filtered.length} dari ${records.length} surat ditampilkan · ${records.filter(r => stageText(r) === 'Menunggu Disposisi').length} menunggu disposisi · ${records.filter(r => stageText(r) === 'Sudah Didisposisi').length} sudah didisposisi`;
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
    if (error) { showToast(`Gagal memuat arsip: ${error.message}`); return; }
    records = data || [];
    updateLists();
  }
  function allowedPage(page) {
    if (page === 'report') return currentRole === 'staf';
    if (page === 'new') return canDispose();
    return ['dashboard', 'records'].includes(page);
  }
  function showPage(page) {
    if (!allowedPage(page)) { showToast('Menu ini tidak tersedia untuk peran akun Anda.'); return; }
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active-page'));
    $(`page-${page}`).classList.add('active-page');
    document.querySelectorAll('.nav-item, .mobile-nav button').forEach(n => n.classList.toggle('active', n.dataset.page === page));
    const labels = { dashboard: 'Ringkasan', records: 'Arsip & Buku Agenda', report: 'Pelaporan Surat Masuk', new: 'Pengisian Disposisi' };
    $('breadcrumbCurrent').textContent = labels[page] || 'Ringkasan';
    if (page === 'records') renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function applyRoleUI() {
    document.querySelectorAll('[data-show-role]').forEach(el => {
      const roles = el.dataset.showRole.split(',').map(s => s.trim());
      el.classList.toggle('hidden', !roles.includes(currentRole));
    });
    $('dashboardIntro').textContent = currentRole === 'staf'
      ? 'Laporkan surat masuk dan pantau status laporan yang telah Anda kirim.'
      : 'Pantau seluruh surat masuk, pengisian disposisi, dan arsip Bagian Jianbang.';
    $('recentHeading').textContent = currentRole === 'staf' ? 'Laporan surat terbaru' : 'Surat masuk terbaru';
    $('recordsIntro').textContent = currentRole === 'staf'
      ? 'Riwayat laporan surat yang Anda kirim. Staf hanya dapat melihat laporan miliknya.'
      : 'Seluruh surat yang dilaporkan staf dan hasil disposisi Kabag tersimpan di sini.';
    $('userRoleLabel').textContent = roleLabel(currentRole);
  }
  function openReportForm() {
    if (currentRole !== 'staf') return;
    $('reportForm').reset();
    $('reportReceivedDate').value = localToday();
    $('filePicked').textContent = 'Belum ada file dipilih.';
    $('filePicked').classList.remove('file-picked-active');
    showPage('report');
  }
  function getChecked(name) { return [...document.querySelectorAll(`input[name="${name}"]:checked`)].map(el => el.value); }
  function setChecked(name, values) {
    const set = new Set(values || []);
    document.querySelectorAll(`input[name="${name}"]`).forEach(el => { el.checked = set.has(el.value); });
  }
  function setReadonlySource(record) {
    $('recordId').value = record.id;
    $('agendaNo').value = record.agenda_no || '';
    $('receivedFrom').value = record.received_from || '';
    $('letterNo').value = record.letter_no || '';
    $('letterDate').value = record.letter_date || '';
    $('receivedDate').value = record.received_date || '';
    $('receivedTime').value = record.received_time ? String(record.received_time).slice(0, 5) : '';
    $('subject').value = record.subject || '';
    $('forwardedTo').value = record.forwarded_to || '';
    $('forwardedDate').value = record.forwarded_date || '';
    $('recipientOther1').value = record.recipient_other_1 || '';
    $('recipientOther2').value = record.recipient_other_2 || '';
    $('noteKabag').value = record.note_kabag || '';
    $('noteKasi').value = record.note_kasi || '';
    $('kasiType').value = record.kasi_type || 'Dik/Lat';
    $('resolution').value = record.resolution || '';
    $('status').value = record.status === 'Selesai' ? 'Selesai' : 'Diproses';
    setChecked('recipient', record.recipients || []);
    setChecked('directive', record.directives || []);
    $('attachmentName').textContent = record.attachment_name || 'Tidak ada lampiran.';
    $('openAttachmentBtn').disabled = !record.attachment_path;
    $('reporterNoteView').textContent = record.reporter_note || 'Tidak ada catatan dari staf.';
    $('reporterIdentity').textContent = `Dilaporkan oleh ${record.reported_by_name || record.created_by_email || 'staf'} · ${dateTimeLabel(record.created_at)}`;
    activeRecord = record;
  }
  function openDispositionForm(record) {
    if (!canDispose()) return;
    $('dispositionForm').reset();
    setReadonlySource(record);
    $('formTitle').textContent = stageText(record) === 'Sudah Didisposisi' ? 'Lihat / ubah disposisi' : 'Lengkapi disposisi surat';
    $('saveBtn').innerHTML = 'Simpan disposisi <span>→</span>';
    showPage('new');
  }
  function dispositionPayload() {
    return {
      agenda_no: $('agendaNo').value.trim() || null,
      forwarded_to: $('forwardedTo').value.trim() || null,
      forwarded_date: $('forwardedDate').value || null,
      recipients: getChecked('recipient'),
      recipient_other_1: $('recipientOther1').value.trim() || null,
      recipient_other_2: $('recipientOther2').value.trim() || null,
      directives: getChecked('directive'),
      note_kabag: $('noteKabag').value.trim() || null,
      note_kasi: $('noteKasi').value.trim() || null,
      kasi_type: $('kasiType').value,
      resolution: $('resolution').value.trim() || null,
      status: $('status').value,
      workflow_stage: 'Sudah Didisposisi',
      disposition_completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
  }
  async function saveDisposition(event) {
    event.preventDefault();
    if (!canDispose()) { showToast('Hanya akun Kabagjianbang/Admin yang dapat mengisi disposisi.'); return; }
    const id = $('recordId').value;
    if (!id) { showToast('Pilih surat dari arsip terlebih dahulu.'); return; }
    if (!onlineMode) { showToast('Mode pratinjau tidak menyimpan disposisi ke database. Hubungkan Supabase terlebih dahulu.'); return; }
    const button = $('saveBtn');
    button.disabled = true; button.textContent = 'Menyimpan disposisi...';
    try {
      const { error } = await db.from('dispositions').update(dispositionPayload()).eq('id', id);
      if (error) throw error;
      await loadRecords();
      showToast('Disposisi berhasil disimpan ke arsip database.');
      showPage('records');
    } catch (error) {
      showToast(`Tidak dapat menyimpan disposisi: ${error.message || 'Terjadi kesalahan.'}`);
    } finally {
      button.disabled = false;
      button.innerHTML = 'Simpan disposisi <span>→</span>';
    }
  }
  function safeFileName(name) {
    return String(name || 'lampiran').normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^\.+/, '').slice(-100) || 'lampiran';
  }
  async function submitReport(event) {
    event.preventDefault();
    if (currentRole !== 'staf') { showToast('Menu laporan hanya untuk akun staf.'); return; }
    if (!onlineMode || !db) { showToast('Hubungkan Supabase terlebih dahulu. Mode lokal tidak dapat menyimpan lampiran online.'); return; }
    const file = $('reportAttachment').files?.[0];
    if (!file) { showToast('Lampiran foto atau PDF wajib dipilih.'); return; }
    if (!ALLOWED_TYPES.includes(file.type)) { showToast('Format file harus PDF, JPG, PNG, atau WEBP.'); return; }
    if (file.size > MAX_FILE_SIZE) { showToast('Ukuran file melebihi batas 10 MB.'); return; }
    const payload = {
      received_from: $('reportReceivedFrom').value.trim(),
      letter_no: $('reportLetterNo').value.trim(),
      letter_date: $('reportLetterDate').value || null,
      received_date: $('reportReceivedDate').value || localToday(),
      received_time: $('reportReceivedTime').value || null,
      subject: $('reportSubject').value.trim(),
      reporter_note: $('reporterNote').value.trim() || null,
      status: 'Baru',
      workflow_stage: 'Menunggu Disposisi',
      attachment_name: file.name,
      attachment_mime: file.type,
      created_by: currentUser.id,
      created_by_email: currentUser.email,
      reported_by_name: currentUser.profile?.full_name || currentUser.email
    };
    if (!payload.received_from || !payload.letter_no || !payload.subject) { showToast('Pengirim, nomor surat, dan perihal wajib diisi.'); return; }
    const button = $('submitReportBtn');
    button.disabled = true; button.textContent = 'Mengunggah dan menyimpan...';
    let uploadedPath = null;
    try {
      const unique = (window.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
      uploadedPath = `${currentUser.id}/${unique}-${safeFileName(file.name)}`;
      const { error: uploadError } = await db.storage.from(STORAGE_BUCKET).upload(uploadedPath, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      payload.attachment_path = uploadedPath;
      const { error: insertError } = await db.from('dispositions').insert(payload);
      if (insertError) throw insertError;
      $('reportForm').reset();
      $('filePicked').textContent = 'Belum ada file dipilih.';
      await loadRecords();
      showToast('Laporan surat dan lampiran berhasil tersimpan di database.');
      showPage('records');
    } catch (error) {
      if (uploadedPath) {
        try { await db.storage.from(STORAGE_BUCKET).remove([uploadedPath]); } catch (_) { /* best-effort cleanup */ }
      }
      showToast(`Laporan gagal disimpan: ${error.message || 'Periksa koneksi dan pengaturan database.'}`);
    } finally {
      button.disabled = false;
      button.innerHTML = 'Kirim laporan surat <span>→</span>';
    }
  }
  async function openAttachment(record) {
    if (!onlineMode || !record?.attachment_path) { showToast('Lampiran tidak tersedia.'); return; }
    // Buka jendela langsung dari interaksi pengguna agar tidak diblokir popup blocker.
    const previewWindow = window.open('about:blank', '_blank');
    try {
      const { data, error } = await db.storage.from(STORAGE_BUCKET).createSignedUrl(record.attachment_path, 90);
      if (error) throw error;
      if (previewWindow) {
        previewWindow.location.href = data.signedUrl;
      } else {
        const link = document.createElement('a');
        link.href = data.signedUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.click();
      }
    } catch (error) {
      if (previewWindow) previewWindow.close();
      showToast(`Tidak dapat membuka lampiran: ${error.message}`);
    }
  }
  function checkboxPrint(label, checked) {
    return `<span class="print-check"><span class="print-box">${checked ? '✓' : ''}</span>${escapeHtml(label)}</span>`;
  }
  function printRecord(record) {
    if (!record) return;
    const recipients = [...(record.recipients || [])];
    if (record.recipient_other_1) recipients.push(record.recipient_other_1);
    if (record.recipient_other_2) recipients.push(record.recipient_other_2);
    const recipientHtml = RECIPIENT_OPTIONS.map(v => checkboxPrint(v, recipients.includes(v))).join('');
    const directiveHtml = DIRECTIVE_OPTIONS.map(v => checkboxPrint(v, (record.directives || []).includes(v))).join('');
    const field = (label, value) => `<div>${label}</div><div>:</div><div class="print-value">${escapeHtml(value || '')}</div>`;
    $('printRoot').innerHTML = `<div class="print-paper">
      <div class="print-head"><div class="org">PUSDIKLATPASSUS KOPASSUS</div><div class="unit">BAGIAN PENGKAJIAN DAN PENGEMBANGAN</div><div class="print-title">LEMBAR DISPOSISI</div><div class="print-agenda">NO. AGENDA / ${escapeHtml(record.agenda_no || 'BELUM DIISI')} / BAGJIANBANG/${new Date().getFullYear()}</div></div>
      <div class="print-rule"></div><div class="print-fields">${field('TERIMA DARI', record.received_from)}${field('NOMOR SURAT', record.letter_no)}${field('TANGGAL SURAT', dateLabel(record.letter_date))}${field('TANGGAL TERIMA', dateLabel(record.received_date))}${field('PUKUL', record.received_time)}${field('DITERUSKAN KEPADA', record.forwarded_to)}${field('TANGGAL', dateLabel(record.forwarded_date))}</div>
      <div class="print-rule"></div><div class="print-fields">${field('PERIHAL', record.subject)}</div>
      <div class="print-section"><div style="text-align:center;font-weight:bold">DISPOSISI KABAGJIANBANG</div></div>
      <div class="print-small"><b>KEPADA YTH :</b></div><div class="print-recips">${recipientHtml}${record.recipient_other_1 ? checkboxPrint(record.recipient_other_1, true) : ''}${record.recipient_other_2 ? checkboxPrint(record.recipient_other_2, true) : ''}</div>
      <div class="print-rule"></div><div class="print-recips">${directiveHtml}</div>
      <div class="print-notes"><div class="print-note"><div class="print-note-title">CATATAN KABAGJIANBANG :</div><div class="print-note-content">${escapeHtml(record.note_kabag || '')}</div></div><div class="print-note"><div class="print-note-title">CATATAN KASIJIANBANG ${(record.kasi_type || 'DIK/LAT').toUpperCase()} :</div><div class="print-note-content">${escapeHtml(record.note_kasi || '')}</div></div></div>
      <div class="print-resolution"><b>PENYELESAIAN :</b><div style="white-space:pre-wrap;margin-top:2mm">${escapeHtml(record.resolution || '')}</div><div style="margin-top:3mm">STATUS : <b>${escapeHtml(record.status || 'Baru')}</b></div><div style="margin-top:2mm">PROSES : <b>${escapeHtml(stageText(record))}</b></div></div>
    </div>`;
    window.print();
  }
  function exportCsv() {
    if (!records.length) { showToast('Belum ada data untuk diekspor.'); return; }
    const columns = [
      ['agenda_no','Nomor Agenda'],['received_date','Tanggal Terima'],['received_time','Pukul Terima'],['received_from','Terima Dari'],['letter_no','Nomor Surat'],['letter_date','Tanggal Surat'],['subject','Perihal'],['reported_by_name','Dilaporkan Oleh'],['reporter_note','Catatan Staf'],['attachment_name','Nama Lampiran'],['workflow_stage','Tahap Disposisi'],['forwarded_to','Diteruskan Kepada'],['forwarded_date','Tanggal Diteruskan'],['recipients','Kepada Yth'],['recipient_other_1','Tujuan Lain 1'],['recipient_other_2','Tujuan Lain 2'],['directives','Instruksi'],['note_kabag','Catatan Kabagjianbang'],['note_kasi','Catatan Kasijianbang'],['kasi_type','Jenis Catatan'],['resolution','Penyelesaian'],['status','Status Tindak Lanjut'],['created_by_email','Email Pelapor'],['created_at','Waktu Laporan'],['disposition_completed_at','Waktu Disposisi']
    ];
    const quote = value => `"${String(Array.isArray(value) ? value.join('; ') : value ?? '').replace(/"/g, '""')}"`;
    const csv = [columns.map(c => quote(c[1])).join(','), ...records.map(r => columns.map(c => quote(r[c[0]])).join(','))].join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = `buku-agenda-simpadis-${localToday()}.csv`; a.click(); URL.revokeObjectURL(url);
    showToast('Ekspor buku agenda berhasil dibuat. Buka file CSV menggunakan Excel.');
  }
  function setUser(user, profile) {
    currentUser = { ...user, email: profile.email || user.email, profile };
    currentRole = normalizeRole(profile.role);
    $('userName').textContent = profile.full_name || (user.email ? user.email.split('@')[0] : 'Pengguna');
    $('userEmail').textContent = profile.email || user.email || '';
    $('userAvatar').textContent = (profile.full_name || user.email || 'U').charAt(0).toUpperCase();
    applyRoleUI();
  }
  async function startApp() {
    $('todayLabel').textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (!onlineMode) {
      currentRole = 'admin';
      $('loginScreen').classList.add('hidden'); $('appShell').classList.remove('hidden');
      $('demoNotice').classList.remove('hidden'); $('modeLabel').textContent = 'Mode lokal';
      if (config.supabaseUrl && config.supabaseAnonKey && !window.supabase) {
        $('demoNotice').querySelector('b').textContent = 'Koneksi database belum siap';
        $('demoNotice').querySelector('p').textContent = 'Pustaka Supabase belum berhasil dimuat. Periksa koneksi dan konfigurasi.';
      }
      $('userName').textContent = 'Pratinjau'; $('userEmail').textContent = 'Data di perangkat ini'; $('userAvatar').textContent = 'P';
      $('userRoleLabel').textContent = 'MODE PRATINJAU'; $('logoutBtn').classList.add('hidden');
      applyRoleUI(); await loadRecords(); return;
    }
    $('demoNotice').classList.add('hidden'); $('modeLabel').textContent = 'Online';
    $('loginScreen').classList.remove('hidden'); $('appShell').classList.add('hidden');
    db = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    const { data } = await db.auth.getSession();
    if (data?.session?.user) await enterOnlineApp(data.session.user);
    db.auth.onAuthStateChange((event, session) => {
      if (session?.user && ['SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(event)) {
        Promise.resolve().then(() => enterOnlineApp(session.user));
      } else if (event === 'SIGNED_OUT' || !session?.user) {
        currentUser = null; currentRole = 'staf';
        $('appShell').classList.add('hidden'); $('loginScreen').classList.remove('hidden'); $('logoutBtn').classList.add('hidden');
      }
    });
  }
  async function enterOnlineApp(user) {
    if (sessionCheckInProgress) return;
    sessionCheckInProgress = true;
    try {
      const { data: profile, error } = await db.from('profiles').select('id, email, full_name, status, role').eq('id', user.id).maybeSingle();
      if (error || !profile || profile.status !== 'approved') {
        const message = profile?.status === 'pending'
          ? 'Pendaftaran berhasil, tetapi akun masih menunggu persetujuan administrator.'
          : 'Akun belum disetujui atau profil tidak ditemukan. Hubungi administrator SIMPADIS.';
        await db.auth.signOut(); $('loginError').textContent = message; return;
      }
      setUser(user, profile);
      $('loginError').textContent = ''; $('signupMessage').classList.add('hidden');
      $('loginScreen').classList.add('hidden'); $('appShell').classList.remove('hidden'); $('logoutBtn').classList.remove('hidden');
      showPage('dashboard'); await loadRecords();
    } finally { sessionCheckInProgress = false; }
  }
  function showAuthMode(mode) {
    const signup = mode === 'signup';
    $('loginForm').classList.toggle('hidden', signup); $('signupForm').classList.toggle('hidden', !signup);
    $('showSignupBtn').classList.toggle('hidden', signup); $('loginError').textContent = ''; $('signupMessage').classList.add('hidden');
  }

  document.addEventListener('click', async (event) => {
    const pageButton = event.target.closest('[data-page]');
    if (pageButton) { showPage(pageButton.dataset.page); return; }
    const reportButton = event.target.closest('[data-action="report"]');
    if (reportButton) { openReportForm(); return; }
    const disposeButton = event.target.closest('[data-dispose]');
    if (disposeButton) { const record = records.find(r => r.id === disposeButton.dataset.dispose); if (record) openDispositionForm(record); return; }
    const attachmentButton = event.target.closest('[data-attachment]');
    if (attachmentButton) { const record = records.find(r => r.id === attachmentButton.dataset.attachment); if (record) await openAttachment(record); return; }
    const printButton = event.target.closest('[data-print]');
    if (printButton) { const record = records.find(r => r.id === printButton.dataset.print); if (record) printRecord(record); return; }
  });
  $('reportForm').addEventListener('submit', submitReport);
  $('dispositionForm').addEventListener('submit', saveDisposition);
  $('reportForm').addEventListener('reset', () => setTimeout(() => { $('filePicked').textContent = 'Belum ada file dipilih.'; $('filePicked').classList.remove('file-picked-active'); }, 0));
  $('reportAttachment').addEventListener('change', () => {
    const file = $('reportAttachment').files?.[0];
    $('filePicked').textContent = file ? `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB` : 'Belum ada file dipilih.';
    $('filePicked').classList.toggle('file-picked-active', Boolean(file));
  });
  $('openAttachmentBtn').addEventListener('click', () => openAttachment(activeRecord));
  $('searchInput').addEventListener('input', renderAll);
  $('stageFilter').addEventListener('change', renderAll);
  $('exportBtn').addEventListener('click', exportCsv);
  $('refreshBtn').addEventListener('click', loadRecords);
  $('showSignupBtn').addEventListener('click', () => showAuthMode('signup'));
  $('showLoginBtn').addEventListener('click', () => showAuthMode('login'));
  $('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault(); $('loginError').textContent = '';
    if (!db) { $('loginError').textContent = 'Koneksi database belum dikonfigurasi.'; return; }
    const button = event.submitter; if (button) button.disabled = true;
    try {
      const { error } = await db.auth.signInWithPassword({ email: $('loginEmail').value.trim(), password: $('loginPassword').value });
      if (error) $('loginError').textContent = error.message;
    } catch (error) { $('loginError').textContent = error.message || 'Login gagal. Coba kembali.'; }
    finally { if (button) button.disabled = false; }
  });
  $('signupForm').addEventListener('submit', async (event) => {
    event.preventDefault(); $('loginError').textContent = ''; $('signupMessage').classList.add('hidden');
    if (!db) { $('loginError').textContent = 'Koneksi database belum dikonfigurasi.'; return; }
    const name = $('signupName').value.trim(); const email = $('signupEmail').value.trim();
    const password = $('signupPassword').value; const confirm = $('signupPasswordConfirm').value;
    if (password.length < 8) { $('loginError').textContent = 'Kata sandi minimal 8 karakter.'; return; }
    if (password !== confirm) { $('loginError').textContent = 'Ulangi kata sandi belum sama.'; return; }
    const button = event.submitter; if (button) { button.disabled = true; button.textContent = 'Mendaftarkan...'; }
    try {
      const { data, error } = await db.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: window.location.href.split('#')[0] } });
      if (error) throw error;
      $('signupMessage').textContent = data?.session
        ? 'Pendaftaran berhasil. Akun staf menunggu persetujuan administrator.'
        : 'Pendaftaran berhasil. Verifikasi email jika diminta, lalu tunggu persetujuan administrator.';
      $('signupMessage').classList.remove('hidden'); $('signupForm').reset();
    } catch (error) { $('loginError').textContent = error.message || 'Pendaftaran gagal. Periksa kembali data Anda.'; }
    finally { if (button) { button.disabled = false; button.innerHTML = 'Daftar akun staf <span>→</span>'; } }
  });
  $('logoutBtn').addEventListener('click', async () => { if (onlineMode && db) await db.auth.signOut(); });
  startApp();
})();
