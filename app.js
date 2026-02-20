/* ── FILE TYPE MAP ───────────────────────────────────────── */
const TYPES = {
  image:   { exts: ['jpg','jpeg','png','gif','webp','svg','bmp','ico','avif'], emoji: '🖼', label: 'IMG' },
  video:   { exts: ['mp4','mov','avi','mkv','webm','flv','m4v'],              emoji: '▶', label: 'VID' },
  audio:   { exts: ['mp3','wav','ogg','flac','aac','m4a','wma'],              emoji: '♪', label: 'AUD' },
  pdf:     { exts: ['pdf'],                                                    emoji: '◼', label: 'PDF' },
  doc:     { exts: ['doc','docx','odt','rtf','pages'],                         emoji: '✎', label: 'DOC' },
  sheet:   { exts: ['xls','xlsx','csv','ods','numbers'],                       emoji: '▦', label: 'XLS' },
  slide:   { exts: ['ppt','pptx','odp','key'],                                 emoji: '▷', label: 'PPT' },
  archive: { exts: ['zip','rar','tar','gz','7z','bz2','xz'],                   emoji: '⬡', label: 'ZIP' },
  code:    { exts: ['js','ts','py','html','css','json','xml','yml','sh','php','rb','go','rs','c','cpp','java'], emoji: '⌨', label: 'CODE' },
  text:    { exts: ['txt','md','log','csv'],                                    emoji: '≡', label: 'TXT' },
};

const MAX_FILE  = 100 * 1024 * 1024; // 100 MB
const MAX_STORE = 500 * 1024 * 1024; // 500 MB

/* ── STATE ───────────────────────────────────────────────── */
let files    = [];   // uploaded
let usedBytes = 0;
let viewMode = 'grid';

/* ── UTILS ───────────────────────────────────────────────── */
const $ = id => document.getElementById(id);

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }

function fmtSize(b) {
  if (b < 1024) return b + ' B';
  if (b < 1024**2) return (b/1024).toFixed(1) + ' KB';
  return (b/1024**2).toFixed(2) + ' MB';
}

function fmtTime(d) {
  return d.toLocaleTimeString('en-US', { hour:'2-digit', minute:'2-digit' });
}

function getType(name) {
  const ext = name.split('.').pop().toLowerCase();
  for (const [key, t] of Object.entries(TYPES)) {
    if (t.exts.includes(ext)) return { key, ...t };
  }
  return { key:'other', emoji:'◎', label: (name.split('.').pop().toUpperCase().slice(0,4) || 'FILE') };
}

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

/* ── TOASTS ──────────────────────────────────────────────── */
function toast(msg, error = false) {
  const stack = $('toastStack');
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' error' : '');
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateX(-12px)'; el.style.transition = '.2s'; setTimeout(() => el.remove(), 220); }, 2800);
}

/* ── STORAGE UI ──────────────────────────────────────────── */
function updateStorage() {
  const pct = Math.min(usedBytes / MAX_STORE * 100, 100);
  $('storageBar').style.width = pct + '%';
  $('storageBar').style.background = pct > 85 ? '#e8201a' : pct > 60 ? '#f0a000' : '#f0e000';
  $('storageText').textContent = fmtSize(usedBytes) + ' / 500 MB';
}

/* ── DROP ZONE ───────────────────────────────────────────── */
const dz = $('dropzone');

dz.addEventListener('click', e => {
  if (!e.target.closest('.q-cancel') && !e.target.closest('.f-action')) $('fileInput').click();
});
$('browseBtn').addEventListener('click', e => { e.stopPropagation(); $('fileInput').click(); });
$('fileInput').addEventListener('change', e => { handleFiles([...e.target.files]); e.target.value = ''; });

document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => e.preventDefault());

dz.addEventListener('dragenter', e => { e.preventDefault(); dz.classList.add('drag-over'); });
dz.addEventListener('dragleave', e => { if (!dz.contains(e.relatedTarget)) dz.classList.remove('drag-over'); });
dz.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
dz.addEventListener('drop', e => {
  e.preventDefault();
  dz.classList.remove('drag-over');
  handleFiles([...e.dataTransfer.files]);
});

/* ── FILE HANDLING ───────────────────────────────────────── */
function handleFiles(fileList) {
  const valid = fileList.filter(f => {
    if (f.size > MAX_FILE) { toast(`${f.name}: exceeds 100 MB limit`, true); return false; }
    return true;
  });
  if (valid.length) simulateUpload(valid);
}

/* ── SIMULATED UPLOAD ────────────────────────────────────── */
function simulateUpload(fileList) {
  const qPanel = $('queuePanel');
  const qList  = $('queueList');
  qPanel.hidden = false;

  const items = fileList.map(f => {
    const id = uid();
    const type = getType(f.name);
    let preview = null;

    if (type.key === 'image') {
      const reader = new FileReader();
      reader.onload = e => { preview = e.target.result; };
      reader.readAsDataURL(f);
    }

    return { id, file: f, name: f.name, size: f.size, type, preview: () => preview, cancelled: false };
  });

  updateQueueCount(items.length);

  items.forEach((item, i) => {
    const el = buildQueueItem(item);
    qList.appendChild(el);

    setTimeout(() => {
      if (!item.cancelled) startUpload(item, el, () => {
        if (!item.cancelled) {
          usedBytes += item.size;
          updateStorage();
          files.unshift({ id: item.id, name: item.name, size: item.size, type: item.type, preview: item.preview(), uploadedAt: new Date() });
          renderFiles();
          toast(item.name.length > 30 ? item.name.slice(0,28)+'…' : item.name);
        }
        el.style.transition = 'all .25s';
        el.style.opacity = '0';
        el.style.transform = 'translateX(10px)';
        setTimeout(() => {
          el.remove();
          updateQueueCount($('queueList').children.length);
          if (!$('queueList').children.length) qPanel.hidden = true;
        }, 270);
      });
    }, i * 200);
  });
}

function buildQueueItem(item) {
  const el = document.createElement('div');
  el.className = 'q-item';
  el.id = 'qi-' + item.id;
  el.innerHTML = `
    <div class="q-type">${item.type.label}</div>
    <div class="q-info">
      <div class="q-name">${escHtml(item.name)}</div>
      <div class="q-bar-wrap">
        <div class="q-track"><div class="q-fill" id="qf-${item.id}" style="width:0%"></div></div>
        <span class="q-pct" id="qp-${item.id}">0%</span>
      </div>
      <div class="q-size">${fmtSize(item.size)}</div>
    </div>
    <div class="q-actions">
      <span class="q-status" id="qs-${item.id}">⏳</span>
      <button class="q-cancel" id="qc-${item.id}">✕</button>
    </div>
  `;

  el.querySelector('#qc-'+item.id).addEventListener('click', e => {
    e.stopPropagation();
    item.cancelled = true;
    el.style.opacity = '.35';
    $('qs-'+item.id).textContent = '✗';
    $('qc-'+item.id).style.display = 'none';
    setTimeout(() => { el.remove(); updateQueueCount($('queueList').children.length); if (!$('queueList').children.length) $('queuePanel').hidden = true; }, 600);
  });

  return el;
}

function startUpload(item, el, onDone) {
  const dur = 1400 + Math.random() * 2000;
  const start = Date.now();

  function tick() {
    if (item.cancelled) return;
    const t = Math.min((Date.now() - start) / dur, 1);
    const ease = t < .9 ? (t / .9) * .9 : .9 + (t - .9) * 10 * .1;
    const pct = Math.round(Math.min(ease, 1) * 100);

    const fill = $('qf-' + item.id);
    const pctEl = $('qp-' + item.id);
    if (fill) fill.style.width = pct + '%';
    if (pctEl) pctEl.textContent = pct + '%';

    if (t < 1) {
      requestAnimationFrame(tick);
    } else {
      const st = $('qs-'+item.id);
      const cc = $('qc-'+item.id);
      if (st) st.textContent = '✓';
      if (cc) cc.style.display = 'none';
      setTimeout(onDone, 350);
    }
  }

  requestAnimationFrame(tick);
}

function updateQueueCount(n) {
  $('queueCount').textContent = n;
}

/* ── CANCEL ALL ──────────────────────────────────────────── */
$('cancelAll').addEventListener('click', () => {
  $('queuePanel').hidden = true;
  $('queueList').innerHTML = '';
});

/* ── RENDER FILES ────────────────────────────────────────── */
function renderFiles() {
  const panel = $('filesPanel');
  const grid  = $('filesGrid');
  panel.hidden = files.length === 0;
  if (!files.length) return;

  $('filesCount').textContent = files.length;
  grid.innerHTML = '';
  grid.className = `files-grid${viewMode === 'list' ? ' list-mode' : ''}`;

  files.forEach((f, idx) => {
    const card = buildFileCard(f, idx);
    grid.appendChild(card);
  });
}

function buildFileCard(f, idx) {
  const card = document.createElement('div');
  card.className = 'f-card';
  card.style.animationDelay = (idx * 0.03) + 's';

  const imgHtml = f.preview
    ? `<img src="${f.preview}" alt="${escHtml(f.name)}" loading="lazy" />`
    : `<span class="f-emoji">${f.type.emoji}</span>`;

  const listImgHtml = f.preview
    ? `<img src="${f.preview}" alt="" />`
    : f.type.emoji;

  card.innerHTML = `
    <!-- grid view -->
    <div class="f-card-preview">
      ${imgHtml}
      <div class="f-card-hover">
        <button class="f-action eye" title="Preview">👁</button>
        <button class="f-action del" title="Delete">✕</button>
      </div>
    </div>
    <div class="f-card-info">
      <div class="f-card-name" title="${escHtml(f.name)}">${escHtml(f.name)}</div>
      <div class="f-card-meta">${fmtSize(f.size)} · ${fmtTime(f.uploadedAt)}</div>
    </div>

    <!-- list view -->
    <div class="f-list-row">
      <div class="f-list-icon">${f.preview ? `<img src="${f.preview}" alt="">` : f.type.emoji}</div>
      <div class="f-list-info">
        <div class="f-list-name">${escHtml(f.name)}</div>
        <div class="f-list-meta">${fmtSize(f.size)} · ${fmtTime(f.uploadedAt)}</div>
      </div>
      <div class="f-list-actions">
        <button class="f-action eye" title="Preview">👁</button>
        <button class="f-action del" title="Delete">✕</button>
      </div>
    </div>
  `;

  card.querySelectorAll('.eye').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); openPreview(f); }));
  card.querySelectorAll('.del').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); deleteFile(f.id); }));
  card.addEventListener('click', () => openPreview(f));

  return card;
}

/* ── DELETE ──────────────────────────────────────────────── */
function deleteFile(id) {
  const f = files.find(x => x.id === id);
  if (!f) return;
  usedBytes -= f.size;
  files = files.filter(x => x.id !== id);
  updateStorage();
  renderFiles();
}

$('clearAll').addEventListener('click', () => {
  files = []; usedBytes = 0;
  updateStorage(); renderFiles();
});

/* ── VIEW TOGGLE ─────────────────────────────────────────── */
$('gridBtn').addEventListener('click', () => { viewMode = 'grid'; $('gridBtn').classList.add('active'); $('listBtn').classList.remove('active'); renderFiles(); });
$('listBtn').addEventListener('click', () => { viewMode = 'list'; $('listBtn').classList.add('active'); $('gridBtn').classList.remove('active'); renderFiles(); });

/* ── PREVIEW MODAL ───────────────────────────────────────── */
function openPreview(f) {
  const bg      = $('modalBg');
  const media   = $('modalMedia');
  const info    = $('modalInfo');

  // Media
  if (f.preview) {
    media.innerHTML = `<img src="${f.preview}" alt="${escHtml(f.name)}" />`;
  } else if (f.type.key === 'video') {
    const url = URL.createObjectURL(f.file);
    media.innerHTML = `<video src="${url}" controls></video>`;
  } else if (f.type.key === 'audio') {
    const url = URL.createObjectURL(f.file);
    media.innerHTML = `<audio src="${url}" controls></audio>`;
  } else if (['text','code'].includes(f.type.key)) {
    const reader = new FileReader();
    reader.onload = e => {
      media.innerHTML = `<pre>${escHtml(e.target.result.slice(0,3000))}${e.target.result.length > 3000 ? '\n\n[truncated]' : ''}</pre>`;
    };
    reader.readAsText(f.file);
    media.innerHTML = `<div class="big-emoji">${f.type.emoji}</div>`;
  } else {
    media.innerHTML = `<div class="big-emoji">${f.type.emoji}</div>`;
  }

  // Info grid
  const ext = f.name.split('.').pop().toUpperCase();
  info.innerHTML = `
    <div class="mi"><div class="mi-label">NAME</div><div class="mi-val">${escHtml(f.name)}</div></div>
    <div class="mi"><div class="mi-label">SIZE</div><div class="mi-val">${fmtSize(f.size)}</div></div>
    <div class="mi"><div class="mi-label">TYPE</div><div class="mi-val">${ext}</div></div>
    <div class="mi"><div class="mi-label">UPLOADED</div><div class="mi-val">${fmtTime(f.uploadedAt)}</div></div>
  `;

  bg.classList.add('open');
}

$('modalClose').addEventListener('click', closeModal);
$('modalBg').addEventListener('click', e => { if (e.target === $('modalBg')) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

function closeModal() {
  $('modalBg').classList.remove('open');
  $('modalMedia').innerHTML = '';
}

/* ── INIT ────────────────────────────────────────────────── */
updateStorage();