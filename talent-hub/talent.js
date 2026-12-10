/* ============================================================
   NEMORIS TALENT HUB — APPLICATION LOGIC
   ============================================================
   Rules honoured:
   - Only anon/publishable key here. Never service-role.
   - All data access enforced by RLS (see supabase-setup.sql).
   - Original files uploaded unmodified (no compression).
   ============================================================ */

/* -------- 1. CONFIG (fill these in) -------- */
const SUPABASE_URL      = "https://qfkxvflyzucvkeyucbzn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Se88Rw_onDUYfnMHxogs2g_q6WGY_3T";

/* -------- 2. CONSTANTS -------- */
const MAX_BYTES          = 50 * 1024 * 1024;   // 50 MB
const MAX_VIDEO_SECONDS  = 30;
const PAGE_SIZE          = 12;
const SIGNED_URL_TTL     = 60 * 60;            // 1 hour
const IMAGE_TYPES = ["image/jpeg","image/png","image/webp","image/gif"];
const VIDEO_TYPES = ["video/mp4","video/webm","video/quicktime"];

/* -------- 3. SUPABASE CLIENT -------- */
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* -------- 4. STATE -------- */
const state = {
  user: null,
  profile: null,
  page: 0,
  hasMore: true,
  sort: "latest",
  category: "",
  search: "",
  loadingFeed: false,
  pendingFile: null,
  pendingKind: null,     // 'image' | 'video'
  pendingDuration: null, // seconds, for video
  activeCommentPostId: null,
};

/* -------- 5. DOM HELPERS -------- */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function showScreen(id) {
  $$(".screen").forEach(s => s.classList.remove("active"));
  $("#" + id).classList.add("active");
}
function openModal(id)  { $("#" + id).classList.add("active"); }
function closeModal(id) { $("#" + id).classList.remove("active"); }
function setMsg(el, text, kind = "") {
  el.textContent = text || "";
  el.className = "form-msg" + (kind ? " " + kind : "");
}
function initials(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || name[0].toUpperCase();
}
function fmtDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
}

/* ============================================================
   6. AUTH
   ============================================================ */
function bindAuthTabs() {
  $$(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      $$(".tab-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      $$(".auth-form").forEach(f => f.classList.remove("active"));
      $("#" + btn.dataset.tab + "-form").classList.add("active");
    });
  });
}

function bindAuthForms() {
  // Sign in
  $("#signin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("#signin-msg");
    setMsg(msg, "Signing in…");
    const { error } = await supabase.auth.signInWithPassword({
      email: $("#signin-email").value.trim(),
      password: $("#signin-password").value,
    });
    if (error) return setMsg(msg, error.message, "error");
    setMsg(msg, "");
  });

  // Sign up  (email confirmation left ON; we show a "check your email" message)
  $("#signup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("#signup-msg");
    setMsg(msg, "Creating account…");
    const display_name = $("#signup-name").value.trim();
    const { data, error } = await supabase.auth.signUp({
      email: $("#signup-email").value.trim(),
      password: $("#signup-password").value,
      options: { data: { display_name } },
    });
    if (error) return setMsg(msg, error.message, "error");

    if (data.session) {
      // Email confirmation disabled — session is live.
      setMsg(msg, "Account created. Loading…", "ok");
    } else {
      // Email confirmation required.
      setMsg(msg, "Account created. Check your email to confirm, then sign in.", "ok");
      $("#signup-form").reset();
    }
  });

  // Sign out
  $("#btn-signout").addEventListener("click", async () => {
    await supabase.auth.signOut();
  });
}

async function loadProfile(userId) {
  const { data, error } = await supabase
    .from("talent_profiles")
    .select("id, display_name")
    .eq("id", userId)
    .single();
  if (error) { console.error(error); return null; }
  return data;
}

/* ============================================================
   7. SESSION LIFECYCLE
   ============================================================ */
async function enterApp(session) {
  state.user = session.user;
  state.profile = await loadProfile(state.user.id);
  const name = state.profile?.display_name || state.user.email;
  $("#my-initials").textContent = initials(name);
  showScreen("app-screen");
  resetFeed();
  await loadFeed();
}

function leaveApp() {
  state.user = null;
  state.profile = null;
  state.pendingFile = null;
  state.pendingKind = null;
  state.pendingDuration = null;
  $("#feed").innerHTML = "";
  $("#upload-form").reset();
  $("#preview").hidden = true;
  $("#preview").innerHTML = "";
  $("#btn-publish").disabled = true;
  showScreen("auth-screen");
}

/* ============================================================
   8. FEED
   ============================================================ */
function resetFeed() {
  state.page = 0;
  state.hasMore = true;
  state.loadingFeed = false;
  $("#feed").innerHTML = "";
  $("#btn-load-more").hidden = true;
  $("#feed-status").textContent = "";
}

function buildFeedQuery(from, to) {
  // Aggregate like_count via a subquery embedded in select().
  let q = supabase
    .from("talent_posts")
    .select(`
      id, title, caption, category, media_path, media_type, created_at,
      user_id,
      talent_profiles!inner ( id, display_name ),
      talent_likes ( user_id )
    `, { count: "exact" })
    .range(from, to);

  if (state.sort === "latest") {
    q = q.order("created_at", { ascending: false });
  } else {
    // "most liked": order by like count client-side after fetch would be wrong with
    // pagination, so we approximate with created_at and re-sort within page.
    // For accurate most-liked across all posts, a SQL view/column is needed later.
    q = q.order("created_at", { ascending: false });
  }

  if (state.category) q = q.eq("category", state.category);

  if (state.search) {
    const term = `%${state.search.replace(/[%_]/g, m => "\\" + m)}%`;
    q = q.or(`title.ilike.${term},caption.ilike.${term}`);
  }

  return q;
}

async function loadFeed(append = false) {
  if (state.loadingFeed) return;
  state.loadingFeed = true;

  const status = $("#feed-status");
  if (!append) { status.textContent = "Loading talents…"; }

  const from = state.page * PAGE_SIZE;
  const to   = from + PAGE_SIZE - 1;

  const { data, error } = await buildFeedQuery(from, to);

  if (error) {
    console.error(error);
    status.textContent = "Could not load feed.";
    state.loadingFeed = false;
    return;
  }

  // Decorate with like counts and current-user like status
  const postIds = data.map(p => p.id);
  const likeCounts = {};
  data.forEach(p => { likeCounts[p.id] = (p.talent_likes || []).length; });

  // If most-liked sorting requested, re-order this page descending by likeCount
  let ordered = data;
  if (state.sort === "most_liked") {
    ordered = [...data].sort((a, b) => (likeCounts[b.id] || 0) - (likeCounts[a.id] || 0));
  }

  const cardPromises = ordered.map(p => renderCard(p, likeCounts[p.id] || 0));
  const cards = await Promise.all(cardPromises);

  if (!append) $("#feed").innerHTML = "";
  cards.forEach(c => $("#feed").appendChild(c));

  state.page += 1;
  state.hasMore = data.length === PAGE_SIZE;
  $("#btn-load-more").hidden = !state.hasMore;

  if (!data.length && !append) {
    status.textContent = "No talents yet. Be the first to share yours.";
  } else {
    status.textContent = "";
  }

  state.loadingFeed = false;
}

async function renderCard(post, likeCount) {
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.postId = post.id;

  const creatorName = post.talent_profiles?.display_name || "Unknown";
  const creatorId   = post.user_id;
  const likedByMe   = !!post.talent_likes?.some(l => l.user_id === state.user?.id);

  card.innerHTML = `
    <div class="card-media">
      <div class="media-loading">Loading media…</div>
    </div>
    <div class="card-body">
      <span class="badge">${esc(post.category)}</span>
      <h3 class="card-title">${esc(post.title)}</h3>
      ${post.caption ? `<p class="card-caption">${esc(post.caption)}</p>` : ""}
      <div class="card-meta">
        <button class="card-creator" data-creator="${esc(creatorId)}" title="View creator">
          <span class="avatar">${esc(initials(creatorName))}</span>
          <span>${esc(creatorName)}</span>
        </button>
        <span class="card-date">${esc(fmtDate(post.created_at))}</span>
      </div>
      <div class="card-actions">
        <button class="action-btn like-btn ${likedByMe ? "liked" : ""}" data-like>
          ♥ <span class="like-count">${likeCount}</span>
        </button>
        <button class="action-btn comment-btn" data-comment>💬 Comments</button>
      </div>
    </div>
  `;

  // Media (signed URL)
  const mediaHost = card.querySelector(".card-media");
  const signed = await supabase.storage
    .from("talent-media")
    .createSignedUrl(post.media_path, SIGNED_URL_TTL);

  if (signed.error || !signed.data?.signedUrl) {
    mediaHost.innerHTML = `<div class="media-loading">Media unavailable</div>`;
  } else if (post.media_type === "video") {
    mediaHost.innerHTML = `<video controls preload="metadata" src="${signed.data.signedUrl}"></video>`;
  } else {
    mediaHost.innerHTML = `<img loading="lazy" alt="${esc(post.title)}" src="${signed.data.signedUrl}" />`;
  }

  // Actions
  card.querySelector("[data-like]").addEventListener("click", (e) => toggleLike(e.currentTarget, post.id, likeCount, likedByMe));
  card.querySelector("[data-comment]").addEventListener("click", () => openComments(post.id));
  card.querySelector("[data-creator]").addEventListener("click", () => openCreatorProfile(creatorId, creatorName));

  return card;
}

function bindFeedControls() {
  $("#btn-load-more").addEventListener("click", () => loadFeed(true));

  let searchTimer;
  $("#search-input").addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = e.target.value.trim();
      resetFeed(); loadFeed();
    }, 300);
  });

  $("#category-filter").addEventListener("change", (e) => {
    state.category = e.target.value;
    resetFeed(); loadFeed();
  });

  $("#sort-select").addEventListener("change", (e) => {
    state.sort = e.target.value;
    resetFeed(); loadFeed();
  });
}

/* ============================================================
   9. LIKES
   ============================================================ */
async function toggleLike(btn, postId, currentCount, wasLiked) {
  if (!state.user) return;
  const countEl = btn.querySelector(".like-count");
  const nextLiked = !wasLiked;
  const nextCount = currentCount + (nextLiked ? 1 : -1);

  // Optimistic UI
  btn.classList.toggle("liked", nextLiked);
  countEl.textContent = Math.max(0, nextCount);

  const op = nextLiked
    ? supabase.from("talent_likes").insert({ post_id: postId, user_id: state.user.id })
    : supabase.from("talent_likes").delete().match({ post_id: postId, user_id: state.user.id });

  const { error } = await op;
  if (error) {
    // Roll back
    btn.classList.toggle("liked", wasLiked);
    countEl.textContent = currentCount;
    console.error(error);
    return;
  }

  // Update card's internal cache so future clicks flip correctly
  btn.dataset.liked = String(nextLiked);
  // Rebind click with new state (simplest approach given our closure)
  btn.onclick = () => toggleLike(btn, postId, nextCount, nextLiked);
}

/* ============================================================
   10. COMMENTS
   ============================================================ */
async function openComments(postId) {
  state.activeCommentPostId = postId;
  openModal("comments-modal");
  $("#comments-list").innerHTML = `<p class="muted">Loading…</p>`;
  setMsg($("#comments-msg"), "");

  const { data, error } = await supabase
    .from("talent_comments")
    .select(`id, body, created_at, user_id, talent_profiles!inner(display_name)`)
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  if (error) {
    $("#comments-list").innerHTML = `<p class="form-msg error">Could not load comments.</p>`;
    return;
  }
  renderComments(data || []);
}

function renderComments(rows) {
  const list = $("#comments-list");
  if (!rows.length) {
    list.innerHTML = `<p class="muted">No comments yet.</p>`;
    return;
  }
  list.innerHTML = rows.map(c => `
    <div class="comment">
      <div class="comment-head">
        <span class="comment-author">${esc(c.talent_profiles?.display_name || "Unknown")}</span>
        <span class="comment-date">${esc(fmtDate(c.created_at))}</span>
      </div>
      <p class="comment-body">${esc(c.body)}</p>
    </div>
  `).join("");
}

function bindCommentForm() {
  const body = $("#comment-body");
  const counter = $("#comment-count");
  body.addEventListener("input", () => {
    counter.textContent = `${body.value.length} / 500`;
  });

  $("#comment-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.activeCommentPostId) return;
    const text = body.value.trim();
    if (!text) return;

    const msg = $("#comments-msg");
    setMsg(msg, "Posting…");

    const { error } = await supabase.from("talent_comments").insert({
      post_id: state.activeCommentPostId,
      user_id: state.user.id,
      body: text,
    });
    if (error) return setMsg(msg, error.message, "error");

    body.value = "";
    counter.textContent = "0 / 500";
    setMsg(msg, "");
    await openComments(state.activeCommentPostId);
  });
}

/* ============================================================
   11. CREATOR PROFILE
   ============================================================ */
async function openCreatorProfile(userId, displayName) {
  openModal("profile-modal");
  $("#profile-avatar").textContent = initials(displayName);
  $("#profile-name").textContent = displayName;
  const host = $("#profile-posts");
  host.innerHTML = "";
  $("#profile-status").textContent = "Loading…";

  const { data, error } = await supabase
    .from("talent_posts")
    .select(`
      id, title, caption, category, media_path, media_type, created_at, user_id,
      talent_profiles!inner(id, display_name),
      talent_likes(user_id)
    `)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .range(0, 23);

  if (error) {
    $("#profile-status").textContent = "Could not load creator posts.";
    return;
  }
  $("#profile-status").textContent = data.length ? "" : "This creator hasn't posted yet.";

  const cards = await Promise.all(
    data.map(p => renderCard(p, (p.talent_likes || []).length))
  );
  cards.forEach(c => host.appendChild(c));
}

/* ============================================================
   12. UPLOAD
   ============================================================ */
function bindUpload() {
  $("#btn-upload").addEventListener("click", () => {
    $("#upload-form").reset();
    $("#preview").hidden = true;
    $("#preview").innerHTML = "";
    $("#btn-publish").disabled = true;
    setMsg($("#upload-msg"), "");
    state.pendingFile = null;
    state.pendingKind = null;
    state.pendingDuration = null;
    openModal("upload-modal");
  });

  const dz = $("#dropzone");
  const fileInput = $("#up-file");

  dz.addEventListener("click", () => fileInput.click());
  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("dragover");
    const file = e.dataTransfer.files?.[0];
    if (file) handleSelectedFile(file);
  });
  fileInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) handleSelectedFile(file);
  });

  $("#upload-form").addEventListener("submit", submitUpload);
}

async function handleSelectedFile(file) {
  const msg = $("#upload-msg");
  setMsg(msg, "");
  state.pendingFile = null;
  state.pendingKind = null;
  state.pendingDuration = null;
  $("#btn-publish").disabled = true;
  $("#preview").hidden = true;
  $("#preview").innerHTML = "";

  // Type
  let kind = null;
  if (IMAGE_TYPES.includes(file.type)) kind = "image";
  else if (VIDEO_TYPES.includes(file.type)) kind = "video";
  else {
    setMsg(msg, "Unsupported file type. Use JPG/PNG/WebP/GIF or MP4/WebM/MOV.", "error");
    return;
  }

  // Size
  if (file.size > MAX_BYTES) {
    setMsg(msg, "File exceeds 50 MB limit.", "error");
    return;
  }

  // Duration (video)
  let duration = null;
  if (kind === "video") {
    try {
      duration = await getVideoDuration(file);
    } catch {
      setMsg(msg, "Could not read video duration.", "error");
      return;
    }
    if (duration > MAX_VIDEO_SECONDS + 0.5) {
      setMsg(msg, `Video is ${duration.toFixed(1)}s. Max allowed is 30s.`, "error");
      return;
    }
  }

  // Preview
  const url = URL.createObjectURL(file);
  const prev = $("#preview");
  prev.hidden = false;
  prev.innerHTML = kind === "video"
    ? `<video controls src="${url}"></video>`
    : `<img src="${url}" alt="preview" />`;

  state.pendingFile = file;
  state.pendingKind = kind;
  state.pendingDuration = duration;
  $("#btn-publish").disabled = false;
  setMsg(msg, "Ready to publish.", "ok");
}

function getVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      const d = v.duration;
      URL.revokeObjectURL(url);
      Number.isFinite(d) ? resolve(d) : reject(new Error("bad duration"));
    };
    v.onerror = () => { URL.revokeObjectURL(url); reject(new Error("load error")); };
    v.src = url;
  });
}

function sanitizeName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
}

async function submitUpload(e) {
  e.preventDefault();
  const msg = $("#upload-msg");
  const publishBtn = $("#btn-publish");

  if (!state.pendingFile) {
    setMsg(msg, "Select a file first.", "error");
    return;
  }

  const title    = $("#up-title").value.trim();
  const caption  = $("#up-caption").value.trim();
  const category = $("#up-category").value;

  if (!title || !category) {
    setMsg(msg, "Title and category are required.", "error");
    return;
  }

  publishBtn.disabled = true;
  setMsg(msg, "Uploading…");

  const ext = (state.pendingFile.name.split(".").pop() || "bin").toLowerCase();
  const folder = state.pendingKind === "video" ? "videos" : "images";
  const path = `${folder}/${state.user.id}/${crypto.randomUUID()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from("talent-media")
    .upload(path, state.pendingFile, {
      contentType: state.pendingFile.type,
      upsert: false,
      cacheControl: "3600",
    });

  if (upErr) {
    console.error(upErr);
    setMsg(msg, "Upload failed: " + upErr.message, "error");
    publishBtn.disabled = false;
    return;
  }

  setMsg(msg, "Saving post…");

  const { error: insErr } = await supabase.from("talent_posts").insert({
    user_id: state.user.id,
    title,
    caption: caption || null,
    category,
    media_path: path,
    media_type: state.pendingKind,
    media_size: state.pendingFile.size,
    video_duration: state.pendingKind === "video" ? state.pendingDuration : null,
  });

  if (insErr) {
    console.error(insErr);
    // Best-effort cleanup
    await supabase.storage.from("talent-media").remove([path]);
    setMsg(msg, "Could not save post: " + insErr.message, "error");
    publishBtn.disabled = false;
    return;
  }

  setMsg(msg, "Published!", "ok");
  closeModal("upload-modal");
  resetFeed();
  await loadFeed();
}

/* ============================================================
   13. MISC WIRING
   ============================================================ */
function bindModalCloseButtons() {
  $$("[data-close]").forEach(btn => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });
  $$(".modal").forEach(m => {
    m.addEventListener("click", (e) => {
      if (e.target === m) closeModal(m.id);
    });
  });
}

/* ============================================================
   14. BOOT
   ============================================================ */
async function boot() {
  if (!SUPABASE_URL.startsWith("http") || SUPABASE_ANON_KEY.length < 20) {
    alert("Supabase config missing. Edit talent.js CONFIG block.");
    return;
  }

  bindAuthTabs();
  bindAuthForms();
  bindFeedControls();
  bindCommentForm();
  bindUpload();
  bindModalCloseButtons();

  // Creator profile click via event delegation on feed & profile grids
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-creator]");
    if (!btn) return;
    const id = btn.dataset.creator;
    const name = btn.querySelector("span:last-child")?.textContent || "";
    openCreatorProfile(id, name);
  });

  // Session
  const { data: { session } } = await supabase.auth.getSession();
  if (session) await enterApp(session);

  supabase.auth.onAuthStateChange(async (_event, session) => {
    if (session) await enterApp(session);
    else leaveApp();
  });
}

document.addEventListener("DOMContentLoaded", boot);
