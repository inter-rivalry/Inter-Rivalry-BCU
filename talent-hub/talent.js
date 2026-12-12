/* NEMORIS Talent Hub — standalone frontend
   Add your Supabase project URL and anon/publishable key below.
   Never place a Supabase service_role key in browser code. */
(() => {
  "use strict";

  const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
  const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";
  const BUCKET = "talent-media";
  const MAX_BYTES = 50 * 1024 * 1024;
  const MAX_VIDEO_SECONDS = 30;
  const PAGE_SIZE = 9;
  const CATEGORIES = ["Art & Creativity","Music & Singing","Dance","Sports","Martial Arts","Gaming","Technology","Video Editing","Photography","Other"];
  const $ = (id) => document.getElementById(id);
  const state = { client:null, user:null, category:"all", search:"", sort:"latest", page:0, posts:[], hasMore:false, commentPost:null, objectUrl:null, busy:false, authMode:"signin" };

  const esc = (value="") => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const dateLabel = (value) => new Date(value).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
  const toast = (message) => { const el=$("toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2600); };
  const showMessage = (id,message,isError=false) => { const el=$(id); el.textContent=message; el.style.color=isError?"#ff7897":"#18c8ff"; };
  const configured = () => !SUPABASE_URL.startsWith("YOUR_") && !SUPABASE_ANON_KEY.startsWith("YOUR_");

  function setSignedIn(user) {
    state.user=user;
    $("auth-open").classList.toggle("hidden",!!user);
    $("signout-btn").classList.toggle("hidden",!user);
    $("create-open").disabled=!user;
    $("session-label").textContent=user ? "MEMBER SESSION ACTIVE" : "MEMBERS ONLY";
    $("auth-gate").classList.toggle("hidden",!!user);
    $("hub-content").classList.toggle("hidden",!user);
    if(user) loadFeed(true);
  }

  async function init() {
    if(!window.supabase){showMessage("auth-message","Supabase library did not load. Check your connection.",true);return;}
    if(!configured()){
      $("status-line").textContent="Setup required: add your Supabase URL and anon/publishable key in talent.js.";
      $("auth-open").disabled=true;$("gate-signin").disabled=true;return;
    }
    state.client=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
    const {data,error}=await state.client.auth.getSession();
    if(error) console.error(error);
    setSignedIn(data?.session?.user||null);
    state.client.auth.onAuthStateChange((_event,session)=>{
      // Defer database work so it does not run while the auth lock is held.
      setTimeout(()=>setSignedIn(session?.user||null),0);
    });
  }

  function openAuth(mode="signin") {
    state.authMode=mode;
    $("auth-title").textContent=mode==="signup"?"CREATE ACCOUNT":"SIGN IN";
    $("auth-submit").textContent=mode==="signup"?"CREATE ACCOUNT":"SIGN IN";
    $("name-wrap").classList.toggle("hidden",mode!=="signup");
    $("password").autocomplete=mode==="signup"?"new-password":"current-password";
    $("auth-message").textContent="";
    $("auth-dialog").showModal();
  }

  async function submitAuth(event) {
    event.preventDefault();
    if(!state.client)return;
    const email=$("email").value.trim(), password=$("password").value;
    $("auth-submit").disabled=true;showMessage("auth-message","Please wait…");
    try{
      if(state.authMode==="signup"){
        const name=$("display-name").value.trim();
        if(!name)throw new Error("Enter a display name.");
        const {data,error}=await state.client.auth.signUp({email,password,options:{data:{display_name:name}}});
        if(error)throw error;
        if(data.session){$("auth-dialog").close();toast("Account created.");}
        else showMessage("auth-message","Account created. Check your email to confirm, then sign in.");
      }else{
        const {error}=await state.client.auth.signInWithPassword({email,password});
        if(error)throw error;
        $("auth-dialog").close();toast("Signed in successfully.");
      }
    }catch(error){showMessage("auth-message",error.message||"Authentication failed.",true);}
    finally{$("auth-submit").disabled=false;}
  }

  async function signOut(){
    if(!state.client)return;
    const {error}=await state.client.auth.signOut();
    if(error)toast(error.message);else{state.posts=[];toast("Signed out.");}
  }

  async function loadFeed(reset=false){
    if(!state.user||!state.client)return;
    if(reset){state.page=0;state.posts=[];$("feed").innerHTML="";}
    $("status-line").textContent="Loading showcase…";
    let query=state.client.from("talent_posts").select("id,user_id,title,caption,category,media_path,media_type,created_at,talent_profiles(display_name),talent_likes(count)",{count:"exact"});
    if(state.category!=="all")query=query.eq("category",state.category);
    if(state.search){
      const safe=state.search.replace(/[%,()]/g," ").trim();
      if(safe)query=query.or(`title.ilike.%${safe}%,caption.ilike.%${safe}%`);
    }
    query=query.order("created_at",{ascending:false}).range(state.page*PAGE_SIZE,(state.page+1)*PAGE_SIZE-1);
    const {data,error}=await query;
    if(error){$("status-line").textContent=`Could not load posts: ${error.message}`;return;}
    const rows=data||[];
    const paths=rows.map(p=>p.media_path).filter(Boolean);
    let signed={};
    if(paths.length){
      const {data:urls,error:urlError}=await state.client.storage.from(BUCKET).createSignedUrls(paths,3600);
      if(urlError)console.warn("Could not create signed media URLs",urlError);
      (urls||[]).forEach(item=>{if(item.path&&item.signedUrl)signed[item.path]=item.signedUrl;});
    }
    const {data:likesData}=await state.client.from("talent_likes").select("post_id").eq("user_id",state.user.id).in("post_id",rows.map(p=>p.id).length?rows.map(p=>p.id):["00000000-0000-0000-0000-000000000000"]);
    const liked=new Set((likesData||[]).map(x=>x.post_id));
    const mapped=rows.map(p=>({...p,media_url:signed[p.media_path]||"",like_count:p.talent_likes?.[0]?.count||0,liked:liked.has(p.id)}));
    state.posts=reset?mapped:state.posts.concat(mapped);
    state.hasMore=rows.length===PAGE_SIZE;
    if(state.sort==="popular")state.posts.sort((a,b)=>b.like_count-a.like_count||new Date(b.created_at)-new Date(a.created_at));
    renderFeed();
    $("status-line").textContent=state.posts.length?`${state.posts.length} POSTS LOADED`:"No talent posts yet. Be the first to share yours.";
    $("load-more").classList.toggle("hidden",!state.hasMore);
  }

  function renderFeed(){
    const feed=$("feed");
    if(!state.posts.length){feed.innerHTML="";return;}
    feed.innerHTML=state.posts.map(p=>{
      const media=p.media_url?(p.media_type==="video"
        ?`<video class="post-media" src="${esc(p.media_url)}" controls playsinline preload="metadata"></video>`
        :`<img class="post-media" src="${esc(p.media_url)}" alt="${esc(p.title)}" loading="lazy">`)
        :`<div class="post-media"></div>`;
      const creator=p.talent_profiles?.display_name||"NEMORIS MEMBER";
      return `<article class="post-card" data-post="${p.id}">
        ${media}<div class="post-body">
          <div class="post-meta"><span class="post-category">${esc(p.category)}</span><span>${dateLabel(p.created_at)}</span></div>
          <h3 class="post-title">${esc(p.title)}</h3>
          ${p.caption?`<div class="post-caption">${esc(p.caption)}</div>`:""}
          <div class="post-footer">
            <button class="creator-button" data-creator="${p.user_id}">${esc(creator)}</button>
            <div class="post-actions">
              <button class="action-button ${p.liked?"liked":""}" data-like="${p.id}" aria-label="Like post">♥ ${p.like_count}</button>
              <button class="action-button" data-comments="${p.id}">COMMENTS</button>
              ${p.user_id===state.user.id?`<button class="action-button" data-delete="${p.id}">DELETE</button>`:""}
            </div>
          </div>
        </div></article>`;
    }).join("");
  }

  async function toggleLike(postId){
    const post=state.posts.find(p=>p.id===postId);if(!post)return;
    const wasLiked=post.liked;post.liked=!wasLiked;post.like_count+=wasLiked?-1:1;renderFeed();
    const result=wasLiked
      ?await state.client.from("talent_likes").delete().eq("post_id",postId).eq("user_id",state.user.id)
      :await state.client.from("talent_likes").insert({post_id:postId,user_id:state.user.id});
    if(result.error){post.liked=wasLiked;post.like_count+=wasLiked?1:-1;renderFeed();toast(result.error.message);}
  }

  async function deletePost(postId){
    const post=state.posts.find(p=>p.id===postId);if(!post||post.user_id!==state.user.id)return;
    if(!confirm("Delete this talent post? This cannot be undone."))return;
    const {error}=await state.client.from("talent_posts").delete().eq("id",postId).eq("user_id",state.user.id);
    if(error){toast(error.message);return;}
    const {error:storageError}=await state.client.storage.from(BUCKET).remove([post.media_path]);
    if(storageError)console.warn("Post deleted but media cleanup failed",storageError);
    state.posts=state.posts.filter(p=>p.id!==postId);renderFeed();toast("Post deleted.");
  }

  async function openComments(postId){
    state.commentPost=postId;$("comments-list").innerHTML="Loading…";$("comment-message").textContent="";
    $("comments-dialog").showModal();
    const {data,error}=await state.client.from("talent_comments").select("id,body,created_at,user_id,talent_profiles(display_name)").eq("post_id",postId).order("created_at",{ascending:true});
    if(error){$("comments-list").textContent=error.message;return;}
    $("comments-list").innerHTML=(data||[]).map(c=>`<div class="comment-item"><strong>${esc(c.talent_profiles?.display_name||"MEMBER")}</strong><span class="muted"> · ${dateLabel(c.created_at)}</span><p>${esc(c.body)}</p></div>`).join("")||'<p class="muted">No comments yet.</p>';
  }

  async function addComment(event){
    event.preventDefault();const body=$("comment-input").value.trim();if(!body||!state.commentPost)return;
    const {error}=await state.client.from("talent_comments").insert({post_id:state.commentPost,user_id:state.user.id,body});
    if(error){showMessage("comment-message",error.message,true);return;}
    $("comment-input").value="";await openComments(state.commentPost);
  }

  async function openCreator(userId){
    const [{data:profile},{data:posts}] = await Promise.all([
      state.client.from("talent_profiles").select("display_name").eq("id",userId).maybeSingle(),
      state.client.from("talent_posts").select("id,title,category,created_at").eq("user_id",userId).order("created_at",{ascending:false}).limit(20)
    ]);
    $("profile-name").textContent=profile?.display_name||"NEMORIS MEMBER";
    $("profile-count").textContent=`${posts?.length||0} recent showcase posts`;
    $("profile-posts").innerHTML=(posts||[]).map(p=>`<div class="profile-post"><strong>${esc(p.title)}</strong><span class="muted"> · ${esc(p.category)} · ${dateLabel(p.created_at)}</span></div>`).join("")||'<p class="muted">No posts yet.</p>';
    $("profile-dialog").showModal();
  }

  function validateMedia(file){
    if(!file)throw new Error("Choose an image or video.");
    if(file.size>MAX_BYTES)throw new Error("File is larger than 50 MB.");
    const imageTypes=["image/jpeg","image/png","image/webp","image/gif"];
    const videoTypes=["video/mp4","video/webm","video/quicktime"];
    if(!imageTypes.includes(file.type)&&!videoTypes.includes(file.type))throw new Error("Choose JPG, PNG, WebP, GIF, MP4, WebM or MOV.");
    return videoTypes.includes(file.type)?"video":"image";
  }

  async function inspectVideo(file){
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(file), video=document.createElement("video");
      video.preload="metadata";video.onloadedmetadata=()=>{const d=video.duration;URL.revokeObjectURL(url);if(!Number.isFinite(d)||d>MAX_VIDEO_SECONDS+0.15)reject(new Error("Video must be 30 seconds or shorter."));else resolve(d);};
      video.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Could not read this video file."));};video.src=url;
    });
  }

  function previewFile(){
    const file=$("post-file").files[0],box=$("media-preview");
    if(state.objectUrl)URL.revokeObjectURL(state.objectUrl);state.objectUrl=null;
    if(!file){box.textContent="MEDIA PREVIEW";return;}
    try{
      const type=validateMedia(file);state.objectUrl=URL.createObjectURL(file);
      box.innerHTML=type==="image"?`<img src="${state.objectUrl}" alt="Selected media preview">`:`<video src="${state.objectUrl}" controls playsinline></video>`;
    }catch(error){box.textContent=error.message;}
  }

  async function publishPost(event){
    event.preventDefault();if(state.busy)return;
    const file=$("post-file").files[0];let mediaType;
    try{mediaType=validateMedia(file);if(mediaType==="video")await inspectVideo(file);}
    catch(error){showMessage("post-message",error.message,true);return;}
    const title=$("post-title").value.trim(),caption=$("post-caption").value.trim(),category=$("post-category").value;
    if(!title){showMessage("post-message","Enter a title.",true);return;}
    state.busy=true;$("publish-btn").disabled=true;$("upload-progress").classList.remove("hidden");$("progress-bar").style.width="35%";
    const ext=(file.name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"");
    const path=`${mediaType==="image"?"images":"videos"}/${state.user.id}/${crypto.randomUUID()}.${ext}`;
    try{
      const {error:uploadError}=await state.client.storage.from(BUCKET).upload(path,file,{contentType:file.type,upsert:false,cacheControl:"3600"});
      if(uploadError)throw uploadError;
      $("progress-bar").style.width="75%";
      const payload={user_id:state.user.id,title,caption,category,media_path:path,media_type:mediaType,media_size:file.size};
      if(mediaType==="video")payload.video_duration=await inspectVideo(file);
      const {error:insertError}=await state.client.from("talent_posts").insert(payload);
      if(insertError){await state.client.storage.from(BUCKET).remove([path]);throw insertError;}
      $("progress-bar").style.width="100%";$("post-form").reset();$("media-preview").textContent="MEDIA PREVIEW";
      if(state.objectUrl)URL.revokeObjectURL(state.objectUrl);state.objectUrl=null;
      $("post-dialog").close();toast("Your talent is now live.");await loadFeed(true);
    }catch(error){showMessage("post-message",error.message||"Upload failed.",true);}
    finally{state.busy=false;$("publish-btn").disabled=false;setTimeout(()=>{$("upload-progress").classList.add("hidden");$("progress-bar").style.width="0";},700);}
  }

  function bind(){
    $("auth-open").addEventListener("click",()=>openAuth("signin"));
    $("gate-signin").addEventListener("click",()=>openAuth("signin"));
    $("auth-form").addEventListener("submit",submitAuth);
    $("auth-switch").addEventListener("click",()=>openAuth(state.authMode==="signin"?"signup":"signin"));
    $("signout-btn").addEventListener("click",signOut);
    $("create-open").addEventListener("click",()=>$("post-dialog").showModal());
    $("post-form").addEventListener("submit",publishPost);
    $("post-file").addEventListener("change",previewFile);
    $("comment-form").addEventListener("submit",addComment);
    $("load-more").addEventListener("click",()=>{state.page++;loadFeed(false);});
    $("sort-select").addEventListener("change",e=>{state.sort=e.target.value;loadFeed(true);});
    $("search-input").addEventListener("input",e=>{state.search=e.target.value.trim();clearTimeout(window.__talentSearchTimer);window.__talentSearchTimer=setTimeout(()=>loadFeed(true),350);});
    $("category-list").addEventListener("click",e=>{
      const button=e.target.closest("[data-category]");if(!button)return;
      state.category=button.dataset.category;
      document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("active",c===button));
      loadFeed(true);
    });
    $("feed").addEventListener("click",e=>{
      const like=e.target.closest("[data-like]"),comments=e.target.closest("[data-comments]"),creator=e.target.closest("[data-creator]"),del=e.target.closest("[data-delete]");
      if(like)toggleLike(like.dataset.like);else if(comments)openComments(comments.dataset.comments);else if(creator)openCreator(creator.dataset.creator);else if(del)deletePost(del.dataset.delete);
    });
  }

  bind();
  init();
})();