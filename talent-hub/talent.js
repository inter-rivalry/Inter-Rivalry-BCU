/* ============================================================
   NEMORIS TALENT HUB — APPLICATION LOGIC (main-app integration)
   ============================================================ */

const SUPABASE_URL      = "https://qfkxvflyzucvkeyucbzn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Se88Rw_onDUYfnMHxogs2g_q6WGY_3T";

const MAX_BYTES         = 50 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 30;
const PAGE_SIZE         = 12;
const SIGNED_URL_TTL    = 60 * 60;
const IMAGE_TYPES = ["image/jpeg","image/png","image/webp","image/gif"];
const VIDEO_TYPES = ["video/mp4","video/webm","video/quicktime"];

// Use the same default Supabase auth storage key as the main NEMORIS app.
// Both pages use the same project, so the signed-in session is shared in localStorage.
const NEMORIS_AUTH_STORAGE_KEY = "sb-qfkxvflyzucvkeyucbzn-auth-token";
const supabase = window.__nemorisTalentHub?.supabase
  || (window.__nemorisTalentHub = window.__nemorisTalentHub || {
    supabase: window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: window.localStorage,
        storageKey: NEMORIS_AUTH_STORAGE_KEY,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }),
  }).supabase;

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
  pendingKind: null,
  pendingDuration: null,
  activeCommentPostId: null,
};

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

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
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] || "") + (p[1]?.[0] || "")).toUpperCase() || name[0].toUpperCase();
}
function fmtDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
}

async function loadProfile(userId) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("id", userId)
    .single();
  if (error) { console.error("profile load:", error); return null; }
  return data;
}

let authGeneration = 0;
let enteringUserId = null;
let activeUserId = null;

async function enterApp(session) {
  const user = session?.user;
  if (!user?.id) return;
  if (activeUserId === user.id && state.user?.id === user.id) return;
  if (enteringUserId === user.id) return;

  const generation = ++authGeneration;
  enteringUserId = user.id;
  state.user = user;

  try {
    const profile = await loadProfile(user.id);
    // Ignore an old profile request if the user signed out or changed accounts.
    if (generation !== authGeneration || state.user?.id !== user.id) return;

    state.profile = profile;
    const name = profile?.full_name || user.email || "?";
    $("#my-initials").textContent = initials(name);
    showScreen("app-screen");
    activeUserId = user.id;
    resetFeed();
    await loadFeed();
  } finally {
    if (enteringUserId === user.id) enteringUserId = null;
  }
}

function showGate(reason) {
  // Invalidate any profile/feed initialization still in progress.
  authGeneration++;
  enteringUserId = null;
  activeUserId = null;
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
  const gateMsg = $("#gate-msg");
  if (gateMsg) setMsg(gateMsg, reason || "");
  showScreen("gate-screen");
}

function resetFeed() {
  state.page = 0;
  state.hasMore = true;
  state.loadingFeed = false;
  $("#feed").innerHTML = "";
  $("#btn-load-more").hidden = true;
  $("#feed-status").textContent = "";
}

function buildFeedQuery(from, to) {
  let q = supabase
    .from("talent_posts")
    .select(`
      id, title, caption, category, media_path, media_type, created_at, user_id,
      profiles!inner ( id, full_name ),
      talent_likes ( user_id )
    `)
    .range(from, to)
    .order("created_at", { ascending: false });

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
  if (!append) status.textContent = "Loading talents…";

  const from = state.page * PAGE_SIZE;
  const to   = from + PAGE_SIZE - 1;
  const { data, error } = await buildFeedQuery(from, to);

  if (error) {
    console.error(error);
    status.textContent = "Could not load feed.";
    state.loadingFeed = false;
    return;
  }

  const likeCounts = {};
  data.forEach(p => { likeCounts[p.id] = (p.talent_likes || []).length; });
  let ordered = data;
  if (state.sort === "most_liked") {
    ordered = [...data].sort((a, b) => (likeCounts[b.id] || 0) - (likeCounts[a.id] || 0));
  }

  const cards = await Promise.all(ordered.map(p => renderCard(p, likeCounts[p.id] || 0)));
  if (!append) $("#feed").innerHTML = "";
  cards.forEach(c => $("#feed").appendChild(c));

  state.page += 1;
  state.hasMore = data.length === PAGE_SIZE;
  $("#btn-load-more").hidden = !state.hasMore;
  status.textContent = (!data.length && !append) ? "No talents yet. Be the first to share yours." : "";
  state.loadingFeed = false;
}

async function renderCard(post, likeCount) {
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.postId = post.id;

  const creatorName = post.profiles?.full_name || "Unknown";
  const creatorId   = post.user_id;
  const likedByMe   = !!post.talent_likes?.some(l => l.user_id === state.user?.id);

  card.innerHTML = `
    <div class="card-media"><div class="media-loading">Loading media…</div></div>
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
    </div>`;

  const host = card.querySelector(".card-media");
  const signed = await supabase.storage.from("talent-media").createSignedUrl(post.media_path, SIGNED_URL_TTL);
  if (signed.error || !signed.data?.signedUrl) {
    host.innerHTML = `<div class="media-loading">Media unavailable</div>`;
  } else if (post.media_type === "video") {
    host.innerHTML = `<video controls preload="metadata" src="${signed.data.signedUrl}"></video>`;
  } else {
    host.innerHTML = `<img loading="lazy" alt="${esc(post.title)}" src="${signed.data.signedUrl}" />`;
  }

  card.querySelector("[data-like]").addEventListener("click", e =>
    toggleLike(e.currentTarget, post.id, likeCount, likedByMe));
  card.querySelector("[data-comment]").addEventListener("click", () => openComments(post.id));
  card.querySelector("[data-creator]").addEventListener("click", () =>
    openCreatorProfile(creatorId, creatorName));
  return card;
}

function bindFeedControls() {
  $("#btn-load-more").addEventListener("click", () => loadFeed(true));
  let t;
  $("#search-input").addEventListener("input", e => {
    clearTimeout(t);
    t = setTimeout(() => { state.search = e.target.value.trim(); resetFeed(); loadFeed(); }, 300);
  });
  $("#category-filter").addEventListener("change", e => { state.category = e.target.value; resetFeed(); loadFeed(); });
  $("#sort-select").addEventListener("change", e => { state.sort = e.target.value; resetFeed(); loadFeed(); });
}

async function toggleLike(btn, postId, currentCount, wasLiked) {
  if (!state.user) return;
  const countEl = btn.querySelector(".like-count");
  const nextLiked = !wasLiked;
  const nextCount = currentCount + (nextLiked ? 1 : -1);

  btn.classList.toggle("liked", nextLiked);
  countEl.textContent = Math.max(0, nextCount);

  const op = nextLiked
    ? supabase.from("talent_likes").insert({ post_id: postId, user_id: state.user.id })
    : supabase.from("talent_likes").delete().match({ post_id: postId, user_id: state.user.id });

  const { error } = await op;
  if (error) {
    btn.classList.toggle("liked", wasLiked);
    countEl.textContent = currentCount;
    console.error(error);
    return;
  }
  btn.onclick = () => toggleLike(btn, postId, nextCount, nextLiked);
}

async function openComments(postId) {
  state.activeCommentPostId = postId;
  openModal("comments-modal");
  $("#comments-list").innerHTML = `<p class="muted">Loading…</p>`;
  setMsg($("#comments-msg"), "");

  const { data, error } = await supabase
    .from("talent_comments")
    .select(`id, body, created_at, user_id, profiles!inner(full_name)`)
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
  if (!rows.length) { list.innerHTML = `<p class="muted">No comments yet.</p>`; return; }
  list.innerHTML = rows.map(c => `
    <div class="comment">
      <div class="comment-head">
        <span class="comment-author">${esc(c.profiles?.full_name || "Unknown")}</span>
        <span class="comment-date">${esc(fmtDate(c.created_at))}</span>
      </div>
      <p class="comment-body">${esc(c.body)}</p>
    </div>`).join("");
}

function bindCommentForm() {
  const body = $("#comment-body");
  const counter = $("#comment-count");
  body.addEventListener("input", () => { counter.textContent = `${body.value.length} / 500`; });

  $("#comment-form").addEventListener("submit", async e => {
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

    body.value = ""; counter.textContent = "0 / 500"; setMsg(msg, "");
    await openComments(state.activeCommentPostId);
  });
}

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
      profiles!inner(id, full_name),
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
  const cards = await Promise.all(data.map(p => renderCard(p, (p.talent_likes || []).length)));
  cards.forEach(c => host.appendChild(c));
}

function bindUpload() {
  $("#btn-upload").addEventListener("click", () => {
    $("#upload-form").reset();
    $("#preview").hidden = true; $("#preview").innerHTML = "";
    $("#btn-publish").disabled = true;
    setMsg($("#upload-msg"), "");
    state.pendingFile = null; state.pendingKind = null; state.pendingDuration = null;
    openModal("upload-modal");
  });

  const dz = $("#dropzone"), fi = $("#up-file");
  dz.addEventListener("click", () => fi.click());
  dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("dragover"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", e => {
    e.preventDefault(); dz.classList.remove("dragover");
    const f = e.dataTransfer.files?.[0]; if (f) handleSelectedFile(f);
  });
  fi.addEventListener("change", e => { const f = e.target.files?.[0]; if (f) handleSelectedFile(f); });

  $("#upload-form").addEventListener("submit", submitUpload);
}

async function handleSelectedFile(file) {
  const msg = $("#upload-msg");
  setMsg(msg, "");
  state.pendingFile = null; state.pendingKind = null; state.pendingDuration = null;
  $("#btn-publish").disabled = true;
  $("#preview").hidden = true; $("#preview").innerHTML = "";

  let kind = null;
  if (IMAGE_TYPES.includes(file.type)) kind = "image";
  else if (VIDEO_TYPES.includes(file.type)) kind = "video";
  else { setMsg(msg, "Unsupported file type.", "error"); return; }

  if (file.size > MAX_BYTES) { setMsg(msg, "File exceeds 50 MB.", "error"); return; }

  let duration = null;
  if (kind === "video") {
    try { duration = await getVideoDuration(file); }
    catch { setMsg(msg, "Could not read video duration.", "error"); return; }
    if (duration > MAX_VIDEO_SECONDS + 0.5) {
      setMsg(msg, `Video is ${duration.toFixed(1)}s. Max 30s.`, "error"); return;
    }
  }

  const url = URL.createObjectURL(file);
  const prev = $("#preview");
  prev.hidden = false;
  prev.innerHTML = kind === "video" ? `<video controls src="${url}"></video>` : `<img src="${url}" alt="preview"/>`;

  state.pendingFile = file; state.pendingKind = kind; state.pendingDuration = duration;
  $("#btn-publish").disabled = false;
  setMsg(msg, "Ready to publish.", "ok");
}

function getVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      const d = v.duration; URL.revokeObjectURL(url);
      Number.isFinite(d) ? resolve(d) : reject(new Error("bad duration"));
    };
    v.onerror = () => { URL.revokeObjectURL(url); reject(new Error("load error")); };
    v.src = url;
  });
}

async function submitUpload(e) {
  e.preventDefault();
  const msg = $("#upload-msg"), btn = $("#btn-publish");
  if (!state.pendingFile) { setMsg(msg, "Select a file first.", "error"); return; }

  const title = $("#up-title").value.trim();
  const caption = $("#up-caption").value.trim();
  const category = $("#up-category").value;
  if (!title || !category) { setMsg(msg, "Title and category required.", "error"); return; }

  btn.disabled = true;
  setMsg(msg, "Uploading…");

  const ext = (state.pendingFile.name.split(".").pop() || "bin").toLowerCase();
  const folder = state.pendingKind === "video" ? "videos" : "images";
  const path = `${folder}/${state.user.id}/${crypto.randomUUID()}.${ext}`;

  const { error: upErr } = await supabase.storage.from("talent-media").upload(path, state.pendingFile, {
    contentType: state.pendingFile.type, upsert: false, cacheControl: "3600",
  });
  if (upErr) {
    console.error(upErr); setMsg(msg, "Upload failed: " + upErr.message, "error");
    btn.disabled = false; return;
  }

  setMsg(msg, "Saving post…");
  const { error: insErr } = await supabase.from("talent_posts").insert({
    user_id: state.user.id, title, caption: caption || null, category,
    media_path: path, media_type: state.pendingKind,
    media_size: state.pendingFile.size,
    video_duration: state.pendingKind === "video" ? state.pendingDuration : null,
  });
  if (insErr) {
    console.error(insErr);
    await supabase.storage.from("talent-media").remove([path]);
    setMsg(msg, "Could not save post: " + insErr.message, "error");
    btn.disabled = false; return;
  }

  setMsg(msg, "Published!", "ok");
  closeModal("upload-modal");
  resetFeed(); await loadFeed();
}

function bindModalCloseButtons() {
  $$("[data-close]").forEach(b => b.addEventListener("click", () => closeModal(b.dataset.close)));
  $$(".modal").forEach(m => m.addEventListener("click", e => { if (e.target === m) closeModal(m.id); }));
}

async function boot() {
  if (!SUPABASE_URL.startsWith("http") || SUPABASE_ANON_KEY.length < 20) {
    alert("Supabase config missing. Edit talent.js CONFIG block.");
    return;
  }

  bindFeedControls();
  bindCommentForm();
  bindUpload();
  bindModalCloseButtons();

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-creator]");
    if (!b) return;
    openCreatorProfile(b.dataset.creator, b.querySelector("span:last-child")?.textContent || "");
  });

  // IMPORTANT: this callback must stay synchronous. Awaiting Supabase queries
  // inside onAuthStateChange can hold the auth lock and block getSession().
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      showGate("You are signed out. Return to NEMORIS and sign in again.");
      return;
    }

    // INITIAL_SESSION may briefly have no session. Do not treat every null
    // event as a logout; only the explicit SIGNED_OUT event should do that.
    if (session?.user) {
      queueMicrotask(() => {
        if (state.user?.id !== session.user.id) {
          enterApp(session).catch(error => {
            console.error("Talent Hub auth initialization:", error);
            showGate("Could not open Talent Hub. Refresh the page and try again.");
          });
        }
      });
    }
  });

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    console.error("Talent Hub getSession:", error);
    showGate("Could not verify your NEMORIS session. Refresh the page and try again.");
    return;
  }

  if (data?.session) {
    await enterApp(data.session);
  } else {
    showGate();
  }
}

if (!window.__nemorisTalentHub?.booted) {
  if (!window.__nemorisTalentHub) window.__nemorisTalentHub = {};
  window.__nemorisTalentHub.booted = true;
  document.addEventListener("DOMContentLoaded", boot);
}
