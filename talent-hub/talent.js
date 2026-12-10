/* ============================================================
   NEMORIS TALENT HUB — APPLICATION LOGIC
   No login gate. The feed always shows. If there's no session,
   reads fail against RLS and we show "Sign in on NEMORIS" text.
   Write actions (upload / like / comment) are blocked client-side
   when no session exists, and RLS blocks them server-side anyway.
   ============================================================ */

import { supabase, getSession, getProfile } from './net.js';

/* -------- CONSTANTS -------- */
const MAX_BYTES         = 50 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 30;
const PAGE_SIZE         = 12;
const SIGNED_URL_TTL    = 60 * 60;
const IMAGE_TYPES = ['image/jpeg','image/png','image/webp','image/gif'];
const VIDEO_TYPES = ['video/mp4','video/webm','video/quicktime'];

/* -------- STATE -------- */
const state = {
  user: null,
  profile: null,
  page: 0,
  hasMore: true,
  sort: 'latest',
  category: '',
  search: '',
  loadingFeed: false,
  pendingFile: null,
  pendingKind: null,
  pendingDuration: null,
  activeCommentPostId: null,
};

/* -------- HELPERS -------- */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function openModal(id)  { const el = $('#' + id); if (el) el.classList.add('active'); }
function closeModal(id) { const el = $('#' + id); if (el) el.classList.remove('active'); }
function setMsg(el, text, kind = '') {
  if (!el) return;
  el.textContent = text || '';
  el.className = 'form-msg' + (kind ? ' ' + kind : '');
}
function initials(name) {
  if (!name) return '?';
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] || '') + (p[1]?.[0] || '')).toUpperCase() || name[0].toUpperCase();
}
function fmtDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

/* ============================================================
   SESSION
   ============================================================ */
async function loadSession() {
  const session = await getSession();
  if (session?.user) {
    state.user = session.user;
    state.profile = await getProfile(state.user.id);
    const name = state.profile?.full_name || state.user.email || '?';
    const initialsEl = $('#my-initials');
    if (initialsEl) initialsEl.textContent = initials(name);
  } else {
    state.user = null;
    state.profile = null;
    const initialsEl = $('#my-initials');
    if (initialsEl) initialsEl.textContent = '?';
  }
}

function requireAuth(action) {
  if (state.user) return true;
  const status = $('#feed-status');
  if (status) status.textContent = `Sign in on NEMORIS to ${action}.`;
  return false;
}

/* ============================================================
   FEED
   ============================================================ */
function resetFeed() {
  state.page = 0;
  state.hasMore = true;
  state.loadingFeed = false;
  const feed = $('#feed'); if (feed) feed.innerHTML = '';
  const more = $('#btn-load-more'); if (more) more.hidden = true;
  const st = $('#feed-status'); if (st) st.textContent = '';
}

function buildFeedQuery(from, to) {
  let q = supabase
    .from('talent_posts')
    .select(`
      id, title, caption, category, media_path, media_type, created_at, user_id,
      profiles!inner ( id, full_name ),
      talent_likes ( user_id )
    `)
    .range(from, to)
    .order('created_at', { ascending: false });

  if (state.category) q = q.eq('category', state.category);

  if (state.search) {
    const term = `%${state.search.replace(/[%_]/g, m => '\\' + m)}%`;
    q = q.or(`title.ilike.${term},caption.ilike.${term}`);
  }
  return q;
}

async function loadFeed(append = false) {
  if (state.loadingFeed) return;
  state.loadingFeed = true;

  const status = $('#feed-status');
  if (!append && status) status.textContent = 'Loading talents…';

  const from = state.page * PAGE_SIZE;
  const to   = from + PAGE_SIZE - 1;
  const { data, error } = await buildFeedQuery(from, to);

  if (error) {
    console.error('[TALENT] feed load error:', error);
    if (status) {
      if (!state.user) {
        status.textContent = 'Sign in on NEMORIS to see talents.';
      } else {
        status.textContent = 'Could not load feed. ' + (error.message || '');
      }
    }
    state.loadingFeed = false;
    return;
  }

  const likeCounts = {};
  data.forEach(p => { likeCounts[p.id] = (p.talent_likes || []).length; });
  let ordered = data;
  if (state.sort === 'most_liked') {
    ordered = [...data].sort((a, b) => (likeCounts[b.id] || 0) - (likeCounts[a.id] || 0));
  }

  const cards = await Promise.all(ordered.map(p => renderCard(p, likeCounts[p.id] || 0)));
  const feed = $('#feed');
  if (!append && feed) feed.innerHTML = '';
  cards.forEach(c => feed && feed.appendChild(c));

  state.page += 1;
  state.hasMore = data.length === PAGE_SIZE;
  const more = $('#btn-load-more');
  if (more) more.hidden = !state.hasMore;
  if (status) status.textContent = (!data.length && !append) ? 'No talents yet. Be the first to share yours.' : '';
  state.loadingFeed = false;
}

async function renderCard(post, likeCount) {
  const card = document.createElement('article');
  card.className = 'card';
  card.dataset.postId = post.id;

  const creatorName = post.profiles?.full_name || 'Unknown';
  const creatorId   = post.user_id;
  const likedByMe   = !!post.talent_likes?.some(l => l.user_id === state.user?.id);

  card.innerHTML = `
    <div class="card-media"><div class="media-loading">Loading media…</div></div>
    <div class="card-body">
      <span class="badge">${esc(post.category)}</span>
      <h3 class="card-title">${esc(post.title)}</h3>
      ${post.caption ? `<p class="card-caption">${esc(post.caption)}</p>` : ''}
      <div class="card-meta">
        <button class="card-creator" data-creator="${esc(creatorId)}" title="View creator">
          <span class="avatar">${esc(initials(creatorName))}</span>
          <span>${esc(creatorName)}</span>
        </button>
        <span class="card-date">${esc(fmtDate(post.created_at))}</span>
      </div>
      <div class="card-actions">
        <button class="action-btn like-btn ${likedByMe ? 'liked' : ''}" data-like>
          ♥ <span class="like-count">${likeCount}</span>
        </button>
        <button class="action-btn comment-btn" data-comment>💬 Comments</button>
      </div>
    </div>`;

  const host = card.querySelector('.card-media');
  const signed = await supabase.storage.from('talent-media').createSignedUrl(post.media_path, SIGNED_URL_TTL);
  if (signed.error || !signed.data?.signedUrl) {
    host.innerHTML = `<div class="media-loading">Media unavailable</div>`;
  } else if (post.media_type === 'video') {
    host.innerHTML = `<video controls preload="metadata" src="${signed.data.signedUrl}"></video>`;
  } else {
    host.innerHTML = `<img loading="lazy" alt="${esc(post.title)}" src="${signed.data.signedUrl}" />`;
  }

  card.querySelector('[data-like]').addEventListener('click', e =>
    toggleLike(e.currentTarget, post.id, likeCount, likedByMe));
  card.querySelector('[data-comment]').addEventListener('click', () => openComments(post.id));
  card.querySelector('[data-creator]').addEventListener('click', () =>
    openCreatorProfile(creatorId, creatorName));
  return card;
}

function bindFeedControls() {
  const more = $('#btn-load-more');
  if (more) more.addEventListener('click', () => loadFeed(true));

  let t;
  const search = $('#search-input');
  if (search) search.addEventListener('input', e => {
    clearTimeout(t);
    t = setTimeout(() => { state.search = e.target.value.trim(); resetFeed(); loadFeed(); }, 300);
  });

  const cat = $('#category-filter');
  if (cat) cat.addEventListener('change', e => { state.category = e.target.value; resetFeed(); loadFeed(); });

  const sort = $('#sort-select');
  if (sort) sort.addEventListener('change', e => { state.sort = e.target.value; resetFeed(); loadFeed(); });
}

/* ============================================================
   LIKES
   ============================================================ */
async function toggleLike(btn, postId, currentCount, wasLiked) {
  if (!requireAuth('like talents')) return;
  const countEl = btn.querySelector('.like-count');
  const nextLiked = !wasLiked;
  const nextCount = currentCount + (nextLiked ? 1 : -1);

  btn.classList.toggle('liked', nextLiked);
  if (countEl) countEl.textContent = Math.max(0, nextCount);

  const op = nextLiked
    ? supabase.from('talent_likes').insert({ post_id: postId, user_id: state.user.id })
    : supabase.from('talent_likes').delete().match({ post_id: postId, user_id: state.user.id });

  const { error } = await op;
  if (error) {
    btn.classList.toggle('liked', wasLiked);
    if (countEl) countEl.textContent = currentCount;
    console.error('[TALENT] like toggle error:', error);
    return;
  }
  btn.onclick = () => toggleLike(btn, postId, nextCount, nextLiked);
}

/* ============================================================
   COMMENTS
   ============================================================ */
async function openComments(postId) {
  state.activeCommentPostId = postId;
  openModal('comments-modal');
  const list = $('#comments-list');
  if (list) list.innerHTML = `<p class="muted">Loading…</p>`;
  setMsg($('#comments-msg'), '');

  const { data, error } = await supabase
    .from('talent_comments')
    .select(`id, body, created_at, user_id, profiles!inner(full_name)`)
    .eq('post_id', postId)
    .order('created_at', { ascending: true });

  if (error) {
    if (list) list.innerHTML = `<p class="form-msg error">Could not load comments.</p>`;
    return;
  }
  renderComments(data || []);
}

function renderComments(rows) {
  const list = $('#comments-list');
  if (!list) return;
  if (!rows.length) { list.innerHTML = `<p class="muted">No comments yet.</p>`; return; }
  list.innerHTML = rows.map(c => `
    <div class="comment">
      <div class="comment-head">
        <span class="comment-author">${esc(c.profiles?.full_name || 'Unknown')}</span>
        <span class="comment-date">${esc(fmtDate(c.created_at))}</span>
      </div>
      <p class="comment-body">${esc(c.body)}</p>
    </div>`).join('');
}

function bindCommentForm() {
  const body = $('#comment-body');
  const counter = $('#comment-count');
  const form = $('#comment-form');
  if (!form) return;

  if (body && counter) body.addEventListener('input', () => {
    counter.textContent = `${body.value.length} / 500`;
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!requireAuth('comment')) return;
    if (!state.activeCommentPostId || !body) return;
    const text = body.value.trim();
    if (!text) return;

    const msg = $('#comments-msg');
    setMsg(msg, 'Posting…');
    const { error } = await supabase.from('talent_comments').insert({
      post_id: state.activeCommentPostId,
      user_id: state.user.id,
      body: text,
    });
    if (error) return setMsg(msg, error.message, 'error');

    body.value = '';
    if (counter) counter.textContent = '0 / 500';
    setMsg(msg, '');
    await openComments(state.activeCommentPostId);
  });
}

/* ============================================================
   CREATOR PROFILE
   ============================================================ */
async function openCreatorProfile(userId, displayName) {
  openModal('profile-modal');
  const av = $('#profile-avatar'); if (av) av.textContent = initials(displayName);
  const nm = $('#profile-name'); if (nm) nm.textContent = displayName;
  const host = $('#profile-posts'); if (host) host.innerHTML = '';
  const status = $('#profile-status'); if (status) status.textContent = 'Loading…';

  const { data, error } = await supabase
    .from('talent_posts')
    .select(`
      id, title, caption, category, media_path, media_type, created_at, user_id,
      profiles!inner(id, full_name),
      talent_likes(user_id)
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(0, 23);

  if (error) {
    if (status) status.textContent = 'Could not load creator posts.';
    return;
  }
  if (status) status.textContent = data.length ? '' : "This creator hasn't posted yet.";
  const cards = await Promise.all(data.map(p => renderCard(p, (p.talent_likes || []).length)));
  cards.forEach(c => host && host.appendChild(c));
}

/* ============================================================
   UPLOAD
   ============================================================ */
function bindUpload() {
  const btn = $('#btn-upload');
  if (btn) btn.addEventListener('click', () => {
    if (!requireAuth('publish a talent')) return;
    const form = $('#upload-form'); if (form) form.reset();
    const preview = $('#preview'); if (preview) { preview.hidden = true; preview.innerHTML = ''; }
    const pub = $('#btn-publish'); if (pub) pub.disabled = true;
    setMsg($('#upload-msg'), '');
    state.pendingFile = null; state.pendingKind = null; state.pendingDuration = null;
    openModal('upload-modal');
  });

  const dz = $('#dropzone'), fi = $('#up-file');
  if (dz && fi) {
    dz.addEventListener('click', () => fi.click());
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', e => {
      e.preventDefault(); dz.classList.remove('dragover');
      const f = e.dataTransfer.files?.[0]; if (f) handleSelectedFile(f);
    });
    fi.addEventListener('change', e => { const f = e.target.files?.[0]; if (f) handleSelectedFile(f); });
  }

  const form = $('#upload-form');
  if (form) form.addEventListener('submit', submitUpload);
}

async function handleSelectedFile(file) {
  const msg = $('#upload-msg');
  setMsg(msg, '');
  state.pendingFile = null; state.pendingKind = null; state.pendingDuration = null;
  const pub = $('#btn-publish'); if (pub) pub.disabled = true;
  const preview = $('#preview'); if (preview) { preview.hidden = true; preview.innerHTML = ''; }

  let kind = null;
  if (IMAGE_TYPES.includes(file.type)) kind = 'image';
  else if (VIDEO_TYPES.includes(file.type)) kind = 'video';
  else { setMsg(msg, 'Unsupported file type.', 'error'); return; }

  if (file.size > MAX_BYTES) { setMsg(msg, 'File exceeds 50 MB.', 'error'); return; }

  let duration = null;
  if (kind === 'video') {
    try { duration = await getVideoDuration(file); }
    catch { setMsg(msg, 'Could not read video duration.', 'error'); return; }
    if (duration > MAX_VIDEO_SECONDS + 0.5) {
      setMsg(msg, `Video is ${duration.toFixed(1)}s. Max 30s.`, 'error'); return;
    }
  }

  const url = URL.createObjectURL(file);
  if (preview) {
    preview.hidden = false;
    preview.innerHTML = kind === 'video'
      ? `<video controls src="${url}"></video>`
      : `<img src="${url}" alt="preview"/>`;
  }

  state.pendingFile = file; state.pendingKind = kind; state.pendingDuration = duration;
  if (pub) pub.disabled = false;
  setMsg(msg, 'Ready to publish.', 'ok');
}

function getVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      const d = v.duration; URL.revokeObjectURL(url);
      Number.isFinite(d) ? resolve(d) : reject(new Error('bad duration'));
    };
    v.onerror = () => { URL.revokeObjectURL(url); reject(new Error('load error')); };
    v.src = url;
  });
}

async function submitUpload(e) {
  e.preventDefault();
  if (!requireAuth('publish a talent')) return;
  const msg = $('#upload-msg'), btn = $('#btn-publish');
  if (!state.pendingFile) { setMsg(msg, 'Select a file first.', 'error'); return; }

  const title = $('#up-title')?.value.trim() || '';
  const caption = $('#up-caption')?.value.trim() || '';
  const category = $('#up-category')?.value || '';
  if (!title || !category) { setMsg(msg, 'Title and category required.', 'error'); return; }

  if (btn) btn.disabled = true;
  setMsg(msg, 'Uploading…');

  const ext = (state.pendingFile.name.split('.').pop() || 'bin').toLowerCase();
  const folder = state.pendingKind === 'video' ? 'videos' : 'images';
  const path = `${folder}/${state.user.id}/${crypto.randomUUID()}.${ext}`;

  const { error: upErr } = await supabase.storage.from('talent-media').upload(path, state.pendingFile, {
    contentType: state.pendingFile.type, upsert: false, cacheControl: '3600',
  });
  if (upErr) {
    console.error('[TALENT] upload error:', upErr);
    setMsg(msg, 'Upload failed: ' + upErr.message, 'error');
    if (btn) btn.disabled = false;
    return;
  }

  setMsg(msg, 'Saving post…');
  const { error: insErr } = await supabase.from('talent_posts').insert({
    user_id: state.user.id, title, caption: caption || null, category,
    media_path: path, media_type: state.pendingKind,
    media_size: state.pendingFile.size,
    video_duration: state.pendingKind === 'video' ? state.pendingDuration : null,
  });
  if (insErr) {
    console.error('[TALENT] post insert error:', insErr);
    await supabase.storage.from('talent-media').remove([path]);
    setMsg(msg, 'Could not save post: ' + insErr.message, 'error');
    if (btn) btn.disabled = false;
    return;
  }

  setMsg(msg, 'Published!', 'ok');
  closeModal('upload-modal');
  resetFeed(); await loadFeed();
}

/* ============================================================
   MISC
   ============================================================ */
function bindModalCloseButtons() {
  $$('[data-close]').forEach(b => b.addEventListener('click', () => closeModal(b.dataset.close)));
  $$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) closeModal(m.id); }));
}

/* ============================================================
   BOOT
   ============================================================ */
async function boot() {
  bindFeedControls();
  bindCommentForm();
  bindUpload();
  bindModalCloseButtons();

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-creator]');
    if (!b) return;
    openCreatorProfile(b.dataset.creator, b.querySelector('span:last-child')?.textContent || '');
  });

  // React to login/logout on the main site (no gate — just updates state).
  supabase.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_OUT' || !session) {
      state.user = null;
      state.profile = null;
      const initialsEl = $('#my-initials');
      if (initialsEl) initialsEl.textContent = '?';
      resetFeed();
      await loadFeed();
      return;
    }
    if (!state.user || state.user.id !== session.user.id) {
      await loadSession();
      resetFeed();
      await loadFeed();
    }
  });

  await loadSession();
  await loadFeed();
}

boot();
