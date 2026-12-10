(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const STORE_KEY = "ir_fitness_prototype_v1";
  const defaultState = {
    xp: 0, level: 1, rank: "E", cleared: 0, plan: null, missions: [],
    runTarget: 0.5, runDistance: 0, runHistory: [], customDraft: [], activityHistory: []
  };
  let state = loadState();
  state.activityHistory = Array.isArray(state.activityHistory) ? state.activityHistory : [];
  let toastTimer;

  function loadState() {
    try { return { ...defaultState, ...JSON.parse(localStorage.getItem(STORE_KEY) || "{}") }; }
    catch { return { ...defaultState }; }
  }
  function saveState() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    renderAll();
  }
  function notify(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }
  function dateLabel() {
    return new Intl.DateTimeFormat(undefined, { weekday:"short", month:"short", day:"numeric" }).format(new Date());
  }
  function go(view) {
    document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === `view-${view}`));
    document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.view === view));
    const titles = { dashboard:"SYSTEM DASHBOARD", workouts:"WORKOUT SYSTEM", missions:"DAILY MISSIONS", running:"RUNNING TRACKER", leaderboard:"GLOBAL LEADERBOARD", academy:"COMBAT ACADEMY" };
    $("page-title").textContent = titles[view] || "SYSTEM";
    window.scrollTo({ top:0, behavior:"smooth" });
  }
  document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => go(b.dataset.view)));
  document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => go(b.dataset.go)));
  document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => $(b.dataset.close).classList.add("hidden")));

  function buildMissions(items) {
    return items.map((item, i) => ({
      id: `${Date.now()}-${i}`, name:item.name, target:Number(item.target), unit:item.unit || "reps",
      sets:Number(item.sets || 1), done:false
    }));
  }
  function setDefaultPlan() {
    const values = [
      ["Push-ups", $("push-start").value, "reps"],
      ["Sit-ups", $("sit-start").value, "reps"],
      ["Squats", $("squat-start").value, "reps"],
      ["Pull-ups", $("pull-start").value, "reps"],
      ["Running", $("run-start").value, "km"]
    ];
    for (const [,v] of values) if (v === "" || Number(v) < 0) return notify("Enter valid starting targets.");
    const experience = $("experience").value;
    const factor = experience === "advanced" ? 1.6 : experience === "intermediate" ? 1.25 : 1;
    const items = values.map(([name,v,unit]) => ({ name, target:Math.round(Number(v) * factor * 10) / 10, unit, sets:1 }))
      .filter(x => x.target > 0);
    state.plan = { type:"default", name:`${experience[0].toUpperCase()+experience.slice(1)} System`, created:new Date().toISOString(), experience };
    state.missions = buildMissions(items);
    state.runTarget = Number($("run-start").value) || 0.5;
    $("default-form").classList.add("hidden");
    $("active-plan").classList.remove("hidden");
    saveState(); go("missions");
    notify("Your starting plan is ready.");
  }
  $("open-default").addEventListener("click", () => {
    $("default-form").classList.remove("hidden");
    $("custom-form").classList.add("hidden");
    $("default-form").scrollIntoView({behavior:"smooth",block:"center"});
  });
  $("open-custom").addEventListener("click", () => {
    $("custom-form").classList.remove("hidden");
    $("default-form").classList.add("hidden");
    $("custom-form").scrollIntoView({behavior:"smooth",block:"center"});
  });
  $("save-default").addEventListener("click", setDefaultPlan);

  function renderCustomDraft() {
    const list = $("custom-list");
    if (!state.customDraft.length) { list.innerHTML = '<p class="muted">No exercises added yet.</p>'; return; }
    list.innerHTML = state.customDraft.map((x,i) => `<div class="custom-row"><span>${escapeHtml(x.name)} · ${x.target} × ${x.sets} sets</span><button data-remove="${i}" aria-label="Remove exercise">REMOVE</button></div>`).join("");
    list.querySelectorAll("[data-remove]").forEach(b => b.addEventListener("click", () => {
      state.customDraft.splice(Number(b.dataset.remove),1); renderCustomDraft();
    }));
  }
  $("add-exercise").addEventListener("click", () => {
    const target = Number($("custom-target").value), sets = Number($("custom-sets").value);
    if (!target || target < 1 || !sets || sets < 1) return notify("Enter a valid target and set count.");
    state.customDraft.push({ name:$("custom-exercise").value, target, sets, unit:"reps" });
    renderCustomDraft(); notify("Exercise added to your draft.");
  });
  $("save-custom").addEventListener("click", () => {
    const name = $("custom-name").value.trim() || "My Custom Plan";
    if (!state.customDraft.length) return notify("Add at least one exercise first.");
    state.plan = { type:"custom", name, created:new Date().toISOString() };
    state.missions = buildMissions(state.customDraft);
    $("custom-form").classList.add("hidden");
    $("active-plan").classList.remove("hidden");
    saveState(); go("missions"); notify("Custom plan saved on this device.");
  });
  $("clear-plan").addEventListener("click", () => {
    state.plan = null; state.missions = []; state.runTarget = 0.5;
    saveState(); notify("Plan cleared. Choose a new workout path.");
  });

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  }
  const RANKS = [
    { name:"E", min:1, max:4 }, { name:"D", min:5, max:9 },
    { name:"C", min:10, max:15 }, { name:"B", min:16, max:22 },
    { name:"A", min:23, max:30 }, { name:"S", min:31, max:40 },
    { name:"SS", min:41, max:55 }, { name:"NATIONAL", min:56, max:Infinity }
  ];
  const UNLOCKS = [
    { level:1, title:"Foundation movements", detail:"Bodyweight basics" },
    { level:5, title:"Incline push-up option", detail:"Adjustable push-up variation" },
    { level:10, title:"Tempo training", detail:"Controlled movement practice" },
    { level:16, title:"Assisted pull-up pathway", detail:"Progressive pulling practice" },
    { level:23, title:"Advanced variation library", detail:"More exercise choices" },
    { level:31, title:"Performance protocols", detail:"Structured challenge templates" },
    { level:41, title:"Elite training library", detail:"Additional guided variations" },
    { level:56, title:"National-level profile frame", detail:"Prestige profile milestone" }
  ];
  function syncProgress() {
    state.level = Math.floor(Math.max(0, Number(state.xp) || 0) / 250) + 1;
    state.rank = RANKS.slice().reverse().find(r => state.level >= r.min).name;
  }
  function recordActivity(title, xp, kind="MISSION") {
    const today = new Date().toISOString().slice(0,10);
    state.activityHistory = Array.isArray(state.activityHistory) ? state.activityHistory : [];
    state.activityHistory.push({ title, xp, kind, date:today, at:new Date().toISOString() });
    state.activityHistory = state.activityHistory.slice(-100);
    state.xp += xp;
    state.cleared += 1;
    syncProgress();
  }
  function getStreak() {
    const days = [...new Set((state.activityHistory || []).map(a => a.date))].sort().reverse();
    if (!days.length) return 0;
    const today = new Date(); today.setHours(0,0,0,0);
    const latest = new Date(days[0] + "T00:00:00");
    const gap = Math.round((today - latest) / 86400000);
    if (gap > 1) return 0;
    let streak = 1, cursor = latest;
    for (let i=1;i<days.length;i++) {
      const prev = new Date(days[i] + "T00:00:00");
      const diff = Math.round((cursor - prev) / 86400000);
      if (diff !== 1) break;
      streak++; cursor = prev;
    }
    return streak;
  }
  function renderProgression() {
    syncProgress();
    const levelXp = state.xp % 250, pct = Math.round(levelXp / 250 * 100);
    ["profile-rank","rank-value"].forEach(id => { if ($(id)) $(id).textContent = state.rank; });
    $("profile-level").textContent = String(state.level).padStart(2,"0");
    $("profile-xp").textContent = state.xp.toLocaleString();
    $("streak-value").textContent = getStreak();
    $("level-xp-label").textContent = `${levelXp} / 250 XP TO NEXT LEVEL`;
    $("level-xp-percent").textContent = `${pct}%`;
    $("level-xp-bar").style.width = `${pct}%`;
    const currentIndex = RANKS.findIndex(r => r.name === state.rank);
    const next = RANKS[currentIndex + 1];
    $("next-rank-label").textContent = next ? `NEXT: ${next.name} · LV ${next.min}` : "TOP RANK REACHED";
    $("rank-ladder").innerHTML = RANKS.map((r,i) => `<div class="rank-step ${r.name===state.rank?"current":state.level>r.max?"passed":""}">${r.name}<small>${r.min===56?"56+":`${r.min}–${r.max}`}</small></div>`).join("");
    const history = (state.activityHistory || []).slice().reverse().slice(0,5);
    $("activity-history").innerHTML = history.length ? history.map(a => `<div class="activity-row"><span>${escapeHtml(a.title)}<small> · ${escapeHtml(a.kind)}</small></span><b>+${a.xp} XP</b></div>`).join("") : '<p class="muted">Your completed missions will appear here.</p>';
    $("unlock-list").innerHTML = UNLOCKS.map(u => `<div class="unlock-row ${state.level>=u.level?"":"locked"}"><span>${escapeHtml(u.title)}<small> · ${escapeHtml(u.detail)}</small></span><b>${state.level>=u.level?"UNLOCKED":`LV ${u.level}`}</b></div>`).join("");
  }

  function completeMission(id) {
    const mission = state.missions.find(m => m.id === id);
    if (!mission || mission.done) return;
    mission.done = true;
    recordActivity(mission.name, 25, "MISSION");
    saveState();
    notify("Mission recorded. +25 XP");
  }
  function renderMissions() {
    $("mission-date").textContent = dateLabel();
    const host = $("mission-list");
    if (!state.plan || !state.missions.length) {
      host.innerHTML = '<div class="empty-state">Choose a workout plan to generate your missions.<br><br><button class="secondary-btn" id="go-choose">CHOOSE WORKOUT</button></div>';
      $("go-choose").addEventListener("click", () => go("workouts")); return;
    }
    host.innerHTML = state.missions.map(m => `
      <article class="mission-card">
        <div><h3>${escapeHtml(m.name)}</h3><p>${m.sets} set${m.sets>1?"s":""} · Target ${m.target} ${escapeHtml(m.unit)}</p></div>
        <div class="mission-actions"><span class="mission-count">${m.done ? "CLEARED" : `${m.target} ${escapeHtml(m.unit)}`}</span><button class="complete-btn ${m.done?"done":""}" data-mission="${m.id}" ${m.done?"disabled":""}>${m.done?"✓ COMPLETED":"MARK COMPLETE"}</button></div>
      </article>`).join("");
    host.querySelectorAll("[data-mission]").forEach(b => b.addEventListener("click", () => completeMission(b.dataset.mission)));
  }
  function renderPlan() {
    const active = $("active-plan");
    if (!state.plan) { active.classList.add("hidden"); return; }
    active.classList.remove("hidden");
    $("active-plan-name").textContent = state.plan.name;
    $("plan-details").innerHTML = state.missions.map(m => `<div class="plan-row"><span>${escapeHtml(m.name)}</span><span>${m.target} ${escapeHtml(m.unit)} · ${m.sets} set(s)</span></div>`).join("");
    $("today-plan-title").textContent = state.plan.name;
    $("today-plan-desc").textContent = `${state.missions.length} training missions configured.`;
  }
  function renderDashboard() {
    $("rank-value").textContent = state.rank;
    $("level-value").textContent = String(state.level).padStart(2,"0");
    $("xp-value").textContent = state.xp;
    $("cleared-value").textContent = state.cleared;
    $("xp-bar").style.width = `${(state.xp % 250) / 250 * 100}%`;
    const total = state.missions.length;
    const done = state.missions.filter(m => m.done).length;
    const pct = total ? Math.round(done/total*100) : 0;
    $("today-percent").textContent = `${pct}%`;
    $("today-bar").style.width = `${pct}%`;
    if (!state.plan) { $("today-plan-title").textContent = "No active plan"; $("today-plan-desc").textContent = "Choose a default plan or create your own training schedule."; }
  }
  function renderRunning() {
    const distance = Number(state.runDistance || 0), target = Number(state.runTarget || 0.5);
    const pct = target ? Math.min(100, distance/target*100) : 0;
    $("run-distance-display").textContent = distance.toFixed(2);
    $("run-target-display").textContent = `${target.toFixed(2)} km`;
    $("run-bar").style.width = `${pct}%`;
    const steps = Number($("run-steps").value || 0);
    $("run-steps-display").textContent = steps ? steps.toLocaleString() : "Not entered";
    $("run-status").textContent = pct >= 100 ? "TARGET REACHED" : distance > 0 ? "IN PROGRESS" : "NOT STARTED";
    $("run-distance").value = distance;
    $("run-history").innerHTML = state.runHistory.length ? state.runHistory.slice().reverse().slice(0,6).map(r => `<div class="history-item"><span>${escapeHtml(r.date)}</span><b>${Number(r.distance).toFixed(2)} km</b></div>`).join("") : '<p class="muted">No runs recorded yet.</p>';
  }
  $("save-run").addEventListener("click", () => {
    const distance = Number($("run-distance").value);
    const steps = Number($("run-steps").value || 0);
    if (!Number.isFinite(distance) || distance < 0 || distance > 100) return notify("Enter a valid distance.");
    state.runDistance = distance;
    if (distance >= state.runTarget && state.runTarget > 0) {
      state.runHistory.push({ date:dateLabel(), distance, steps });
      recordActivity(`Run · ${distance.toFixed(2)} km`, 25, "RUN");
      state.runDistance = 0;
      notify("Running target reached and saved. +25 XP");
    } else {
      notify("Running progress saved.");
    }
    saveState();
  });

  const boards = {
    global:[["01","NOVA","88","8,450"],["02","SHADOW","76","7,920"],["03","VORTEX","64","6,780"],["04","PHANTOM","51","5,410"],["05","PLAYER","01","0"]],
    country:[["01","NOVA IN","88","8,450"],["02","SHADOW IN","76","7,920"],["03","VORTEX IN","64","6,780"],["04","PHANTOM IN","51","5,410"],["05","PLAYER","01","0"]],
    weekly:[["01","NOVA","12","1,450"],["02","VORTEX","10","1,120"],["03","SHADOW","09","980"],["04","PHANTOM","07","710"],["05","PLAYER","01","0"]],
    monthly:[["01","SHADOW","22","3,420"],["02","NOVA","20","3,150"],["03","VORTEX","18","2,870"],["04","PHANTOM","15","2,110"],["05","PLAYER","01","0"]]
  };
  function renderBoard(type="global") {
    $("leader-rows").innerHTML = boards[type].map(row => `<div class="leader-row"><div class="leader-person"><span class="leader-rank">#${row[0]}</span><span class="leader-avatar">${row[1][0]}</span><span><b>${row[1]}</b><small>${row[1]==="PLAYER"?"Your local profile":"Demo player"}</small></span></div><span class="leader-level">LV ${row[2]}</span><span class="leader-xp">${row[3]} XP</span></div>`).join("");
  }
  document.querySelectorAll("[data-board]").forEach(b => b.addEventListener("click", () => {
    document.querySelectorAll("[data-board]").forEach(x => x.classList.toggle("active", x===b));
    renderBoard(b.dataset.board);
  }));

  function renderAll() {
    renderDashboard(); renderMissions(); renderPlan(); renderRunning(); renderProgression();
  }
  $("today-label").textContent = dateLabel();
  renderBoard(); renderAll();
})();