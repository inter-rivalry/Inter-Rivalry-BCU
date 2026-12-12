(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const STORE_KEY = "ir_fitness_prototype_v1";
  const defaultState = { xp:0, level:1, rank:"E", cleared:0, plan:null, missions:[], runTarget:0.5, runDistance:0, runHistory:[], customDraft:[], activityHistory:[], earnedAchievements:{}, trainerSessions:[] };
  let state = loadState();
  state.activityHistory = Array.isArray(state.activityHistory) ? state.activityHistory : [];
  state.missions = Array.isArray(state.missions) ? state.missions : [];
  state.runHistory = Array.isArray(state.runHistory) ? state.runHistory : [];
  state.earnedAchievements = state.earnedAchievements && typeof state.earnedAchievements === "object" ? state.earnedAchievements : {};
  state.trainerSessions = Array.isArray(state.trainerSessions) ? state.trainerSessions : [];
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
    const toast = $("toast"); toast.textContent = message; toast.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }
  function dateLabel() { return new Intl.DateTimeFormat(undefined,{weekday:"short",month:"short",day:"numeric"}).format(new Date()); }
  function localDateKey(date = new Date()) {
    const y = date.getFullYear(), m = String(date.getMonth()+1).padStart(2,"0"), d = String(date.getDate()).padStart(2,"0");
    return `${y}-${m}-${d}`;
  }
  function go(view) {
    document.querySelectorAll(".view").forEach(v => v.classList.toggle("active",v.id===`view-${view}`));
    document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active",b.dataset.view===view));
    const titles = {dashboard:"SYSTEM DASHBOARD",workouts:"WORKOUT SYSTEM",missions:"DAILY MISSIONS",running:"RUNNING TRACKER",achievements:"ACHIEVEMENTS & TITLES",analytics:"PERFORMANCE ANALYTICS",trainer:"PERSONAL TRAINER",leaderboard:"GLOBAL LEADERBOARD",academy:"COMBAT ACADEMY"};
    $("page-title").textContent = titles[view] || "SYSTEM";
    window.scrollTo({top:0,behavior:"smooth"});
    if (view === "achievements") renderAchievements();
    if (view === "analytics") renderAnalytics();
  }
  document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click",() => go(b.dataset.view)));
  document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click",() => go(b.dataset.go)));
  document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click",() => $(b.dataset.close).classList.add("hidden")));

  function difficultyFor(name,target,unit) {
    const n = Number(target) || 0;
    if (unit === "km" || /running|walking/i.test(name)) return n <= 1 ? "easy" : n <= 3 ? "medium" : "hard";
    if (/pull-up/i.test(name)) return n <= 3 ? "easy" : n <= 8 ? "medium" : "hard";
    if (/plank/i.test(name)) return n <= 1 ? "easy" : n <= 3 ? "medium" : "hard";
    return n <= 10 ? "easy" : n <= 25 ? "medium" : "hard";
  }
  const XP_REWARDS = {easy:10,medium:12,hard:15};
  function missionReward(mission) { return XP_REWARDS[mission.difficulty || difficultyFor(mission.name,mission.target,mission.unit)] || 10; }
  function buildMissions(items) {
    return items.map((item,i) => {
      const unit = item.unit || (/running|walking/i.test(item.name) ? "km" : /plank/i.test(item.name) ? "minutes" : "reps");
      const target = Number(item.target);
      return {id:`${Date.now()}-${i}-${Math.random().toString(36).slice(2,6)}`,name:item.name,target,unit,sets:Number(item.sets||1),difficulty:item.difficulty||difficultyFor(item.name,target,unit),done:false};
    });
  }
  function setDefaultPlan() {
    const values = [["Push-ups",$("push-start").value,"reps"],["Sit-ups",$("sit-start").value,"reps"],["Squats",$("squat-start").value,"reps"],["Pull-ups",$("pull-start").value,"reps"],["Running",$("run-start").value,"km"]];
    for (const [,v] of values) if (v === "" || Number(v)<0) return notify("Enter valid starting targets.");
    const experience = $("experience").value;
    const factor = experience === "advanced" ? 1.6 : experience === "intermediate" ? 1.25 : 1;
    const items = values.map(([name,v,unit]) => ({name,target:Math.round(Number(v)*factor*10)/10,unit,sets:1})).filter(x=>x.target>0);
    state.plan = {type:"default",name:`${experience[0].toUpperCase()+experience.slice(1)} System`,created:new Date().toISOString(),experience};
    state.missions = buildMissions(items); state.trainerSessions=[]; state.runTarget = Number($("run-start").value)||0.5;
    $("default-form").classList.add("hidden"); $("active-plan").classList.remove("hidden");
    saveState(); go("missions"); notify("Your starting plan is ready.");
  }
  $("open-default").addEventListener("click",()=>{$("default-form").classList.remove("hidden");$("custom-form").classList.add("hidden");$("default-form").scrollIntoView({behavior:"smooth",block:"center"});});
  $("open-custom").addEventListener("click",()=>{$("custom-form").classList.remove("hidden");$("default-form").classList.add("hidden");$("custom-form").scrollIntoView({behavior:"smooth",block:"center"});});
  $("save-default").addEventListener("click",setDefaultPlan);
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function renderCustomDraft() {
    const list = $("custom-list");
    if (!state.customDraft.length) { list.innerHTML='<p class="muted">No exercises added yet.</p>'; return; }
    list.innerHTML = state.customDraft.map((x,i)=>`<div class="custom-row"><span>${escapeHtml(x.name)} · ${x.target} ${escapeHtml(x.unit||"reps")} × ${x.sets} sets</span><button data-remove="${i}" aria-label="Remove exercise">REMOVE</button></div>`).join("");
    list.querySelectorAll("[data-remove]").forEach(b=>b.addEventListener("click",()=>{state.customDraft.splice(Number(b.dataset.remove),1);renderCustomDraft();}));
  }
  $("add-exercise").addEventListener("click",()=>{
    const target=Number($("custom-target").value),sets=Number($("custom-sets").value),name=$("custom-exercise").value;
    if (!target||target<1||target>500||!sets||sets<1||sets>10) return notify("Enter a valid target and set count.");
    const unit = /running|walking/i.test(name) ? "km" : name === "Plank" ? "minutes" : "reps";
    state.customDraft.push({name,target,sets,unit}); renderCustomDraft(); notify("Exercise added to your draft.");
  });
  $("save-custom").addEventListener("click",()=>{
    const name=$("custom-name").value.trim()||"My Custom Plan";
    if (!state.customDraft.length) return notify("Add at least one exercise first.");
    state.plan={type:"custom",name,created:new Date().toISOString()}; state.missions=buildMissions(state.customDraft); state.trainerSessions=[];
    $("custom-form").classList.add("hidden"); $("active-plan").classList.remove("hidden"); saveState(); go("missions"); notify("Custom plan saved on this device.");
  });
  $("clear-plan").addEventListener("click",()=>{state.plan=null;state.missions=[];state.trainerSessions=[];state.runTarget=0.5;saveState();notify("Plan cleared. Choose a new workout path.");});

  const RANKS=[{name:"E",min:1,max:4},{name:"D",min:5,max:9},{name:"C",min:10,max:15},{name:"B",min:16,max:22},{name:"A",min:23,max:30},{name:"S",min:31,max:40},{name:"SS",min:41,max:55},{name:"NATIONAL",min:56,max:Infinity}];
  function syncProgress() { state.xp=Math.max(0,Number(state.xp)||0);state.level=Math.floor(state.xp/250)+1;state.rank=RANKS.slice().reverse().find(r=>state.level>=r.min).name; }
  function recordActivity(title,xp,kind="MISSION",details={}) {
    const today=localDateKey(); state.activityHistory=Array.isArray(state.activityHistory)?state.activityHistory:[];
    state.activityHistory.push({title,xp,kind,date:today,at:new Date().toISOString(),details}); state.activityHistory=state.activityHistory.slice(-500);
    state.xp+=xp;if(kind!=="SESSION"&&kind!=="ADJUSTMENT"&&kind!=="RECOVERY")state.cleared+=1;syncProgress();
  }
  function uniqueActivityDates() { return [...new Set((state.activityHistory||[]).map(a=>a.date).filter(Boolean))].sort(); }
  function recentActiveDays(days) {
    const cutoff=new Date();cutoff.setHours(0,0,0,0);cutoff.setDate(cutoff.getDate()-(days-1));
    const min=localDateKey(cutoff);return uniqueActivityDates().filter(d=>d>=min&&d<=localDateKey()).length;
  }
  function getStreak() {
    // A consistency indicator, not a demand to train on consecutive days.
    return recentActiveDays(7);
  }
  const ACHIEVEMENTS=[
    {id:"first_step",name:"FIRST STEP",title:"The journey begins",icon:"Ⅰ",description:"Record your first completed mission.",goal:1,progress:()=>Math.min(1,state.cleared),test:()=>state.cleared>=1},
    {id:"iron_beginner",name:"IRON BEGINNER",title:"First full session",icon:"Ⅱ",description:"Complete every mission in one workout plan.",goal:1,progress:()=>state.activityHistory.some(a=>a.kind==="SESSION")?1:0,test:()=>state.activityHistory.some(a=>a.kind==="SESSION")},
    {id:"disciplined_soul",name:"DISCIPLINED SOUL",title:"Consistency in motion",icon:"Ⅲ",description:"Log activity on 7 different days within a 14-day period. Recovery days are allowed.",goal:7,progress:()=>Math.min(7,recentActiveDays(14)),test:()=>recentActiveDays(14)>=7},
    {id:"iron_will",name:"IRON WILL",title:"Twenty-five milestones",icon:"Ⅳ",description:"Complete 25 missions or recorded runs.",goal:25,progress:()=>Math.min(25,state.cleared),test:()=>state.cleared>=25},
    {id:"rising_hunter",name:"RISING HUNTER",title:"D-rank reached",icon:"Ⅴ",description:"Reach D rank.",goal:5,progress:()=>Math.min(5,state.level),test:()=>state.level>=5},
    {id:"elite_hunter",name:"ELITE HUNTER",title:"A-rank reached",icon:"Ⅵ",description:"Reach A rank.",goal:23,progress:()=>Math.min(23,state.level),test:()=>state.level>=23},
    {id:"national_hunter",name:"NATIONAL HUNTER",title:"National level",icon:"Ⅶ",description:"Reach National Level.",goal:56,progress:()=>Math.min(56,state.level),test:()=>state.level>=56},
    {id:"unbreakable",name:"UNBREAKABLE",title:"A month of consistency",icon:"Ⅷ",description:"Log activity on 20 different days within a 30-day period. Rest and recovery days are part of the plan.",goal:20,progress:()=>Math.min(20,recentActiveDays(30)),test:()=>recentActiveDays(30)>=20}
  ];
  function checkAchievements() {
    let newly=[]; state.earnedAchievements=state.earnedAchievements||{};
    ACHIEVEMENTS.forEach(a=>{if(!state.earnedAchievements[a.id]&&a.test()){state.earnedAchievements[a.id]={earnedAt:new Date().toISOString()};newly.push(a);}});
    return newly;
  }
  function achievementCard(a) {
    const earned=!!state.earnedAchievements[a.id],p=a.progress(),percent=Math.round(p/a.goal*100);
    return `<article class="achievement-card ${earned?"achievement-earned":"achievement-locked"}"><div class="achievement-card-top"><span class="achievement-icon">${a.icon}</span><span class="achievement-state">${earned?"✓ EARNED":"LOCKED"}</span></div><h3>${escapeHtml(a.name)}</h3><b class="achievement-title">${escapeHtml(a.title)}</b><p>${escapeHtml(a.description)}</p><div class="achievement-progress"><div><span>${earned?"MILESTONE COMPLETE":"PROGRESS"}</span><b>${earned?"100":percent}%</b></div><div class="progress-track"><i style="width:${earned?100:percent}%"></i></div></div></article>`;
  }
  function renderAchievements() {
    const earned=ACHIEVEMENTS.filter(a=>state.earnedAchievements[a.id]).length;
    if ($("achievement-count")) $("achievement-count").textContent=`${earned} / ${ACHIEVEMENTS.length} EARNED`;
    if ($("achievement-summary-count")) $("achievement-summary-count").textContent=earned;
    if ($("achievement-grid")) $("achievement-grid").innerHTML=ACHIEVEMENTS.map(achievementCard).join("");
    if ($("dashboard-achievements")) {
      const featured=ACHIEVEMENTS.slice(0,4);
      $("dashboard-achievements").innerHTML=featured.map(a=>`<div class="achievement-mini ${state.earnedAchievements[a.id]?"earned":""}"><span>${a.icon}</span><b>${escapeHtml(a.name)}</b><small>${state.earnedAchievements[a.id]?"EARNED":`${Math.round(a.progress()/a.goal*100)}%`}</small></div>`).join("");
    }
  }
  function evaluateAndNotify() { const newly=checkAchievements(); renderAchievements(); return newly; }
  function renderProgression() {
    syncProgress();const levelXp=state.xp%250,pct=Math.round(levelXp/250*100);
    ["profile-rank","rank-value"].forEach(id=>{if($(id))$(id).textContent=state.rank;});
    $("profile-level").textContent=String(state.level).padStart(2,"0");$("profile-xp").textContent=state.xp.toLocaleString();$("streak-value").textContent=getStreak();
    $("level-xp-label").textContent=`${levelXp} / 250 XP TO NEXT LEVEL`;$ ("level-xp-percent").textContent=`${pct}%`;$("level-xp-bar").style.width=`${pct}%`;
    const currentIndex=RANKS.findIndex(r=>r.name===state.rank),next=RANKS[currentIndex+1];$("next-rank-label").textContent=next?`NEXT: ${next.name} · LV ${next.min}`:"TOP RANK REACHED";
    $("rank-ladder").innerHTML=RANKS.map(r=>`<div class="rank-step ${r.name===state.rank?"current":state.level>r.max?"passed":""}">${r.name}<small>${r.min===56?"56+":`${r.min}–${r.max}`}</small></div>`).join("");
    const history=(state.activityHistory||[]).slice().reverse().slice(0,5);
    $("activity-history").innerHTML=history.length?history.map(a=>`<div class="activity-row"><span>${escapeHtml(a.title)}<small> · ${escapeHtml(a.kind)}</small></span><b>${(Number(a.xp)||0)>0?"+":""}${Number(a.xp)||0} XP</b></div>`).join(""):'<p class="muted">Your completed missions will appear here.</p>';
    renderAchievements();
  }
  function trainerSessionStatus(sessionId) {
    const items = state.missions.filter(m => m.sessionId === sessionId);
    if (!items.length) return "pending";
    if (items.some(m => m.missed)) return "missed";
    if (items.every(m => m.done)) return "done";
    if (items.every(m => m.excused)) return "recovery";
    return "pending";
  }
  function trainerSessionItems(sessionId) {
    return state.missions.filter(m => m.sessionId === sessionId);
  }
  function completeTrainerSession(sessionId) {
    const items = trainerSessionItems(sessionId);
    if (!items.length || trainerSessionStatus(sessionId) !== "pending") return;
    items.forEach(m => { m.done = true; });
    const session = state.trainerSessions.find(x => x.id === sessionId);
    if (session) session.status = "done";
    recordActivity(`${session?.day || "Scheduled"} workout completed`, 15, "SESSION", {
      source:"PERSONAL_TRAINER", day:session?.day || "", exercises:items.map(m=>m.name)
    });
    state.cleared += 1;
    const newly = evaluateAndNotify();
    saveState();
    notify(newly.length ? `ACHIEVEMENT EARNED: ${newly[0].name}` : "Workout completed. +15 XP");
  }
  function markTrainerRecovery(sessionId) {
    const items = trainerSessionItems(sessionId);
    if (!items.length || trainerSessionStatus(sessionId) !== "pending") return;
    if (!window.confirm("Mark this session as recovery? No XP will be added or deducted.")) return;
    items.forEach(m => { m.excused = true; });
    const session = state.trainerSessions.find(x => x.id === sessionId);
    if (session) session.status = "recovery";
    recordActivity(`${session?.day || "Scheduled"} · recovery`, 0, "RECOVERY", {source:"PERSONAL_TRAINER"});
    saveState();
    notify("Recovery recorded. No XP change.");
  }
  function markTrainerMissed(sessionId) {
    const items = trainerSessionItems(sessionId);
    if (!items.length || trainerSessionStatus(sessionId) !== "pending") return;
    const session = state.trainerSessions.find(x => x.id === sessionId);
    if (!session?.dueDate || localDateKey() <= session.dueDate) return notify("A workout can only be marked missed after its scheduled day has passed.");
    if (!window.confirm("Mark this scheduled workout as missed? 15 XP will be deducted. Recovery days and rescheduled workouts should not be marked missed.")) return;
    items.forEach(m => { m.missed = true; });
    if (session) session.status = "missed";
    recordActivity(`${session?.day || "Scheduled"} workout missed`, -15, "ADJUSTMENT", {source:"PERSONAL_TRAINER"});
    syncProgress();
    saveState();
    notify("Workout marked missed. -15 XP");
  }
  function renderTrainerSessionActions(sessionId, day) {
    const status = trainerSessionStatus(sessionId);
    if (status === "done") return '<span class="trainer-session-status done">✓ COMPLETED · +15 XP</span>';
    if (status === "missed") return '<span class="trainer-session-status missed">MISSED · -15 XP</span>';
    if (status === "recovery") return '<span class="trainer-session-status recovery">RECOVERY · NO XP CHANGE</span>';
    const session = (state.trainerSessions||[]).find(x=>x.day===day);
    const past = !!session?.dueDate && localDateKey() > session.dueDate;
    return `<div class="trainer-session-actions"><button class="complete-btn" data-trainer-complete="${escapeHtml(sessionId)}">COMPLETE WORKOUT · +15 XP</button><button class="text-btn" data-trainer-recovery="${escapeHtml(sessionId)}">MARK AS RECOVERY</button>${past?`<button class="text-btn trainer-missed-btn" data-trainer-missed="${escapeHtml(sessionId)}">MARK MISSED · -15 XP</button>`:""}</div>`;
  }
  function completeMission(id) {
    const mission=state.missions.find(m=>m.id===id);if(!mission||mission.done)return;
    mission.done=true;const reward=missionReward(mission);recordActivity(mission.name,reward,"MISSION",{exercise:mission.name,target:Number(mission.target)||0,unit:mission.unit||"reps",sets:Number(mission.sets)||1});
    const allDone=state.missions.length>0&&state.missions.every(m=>m.done);
    if(allDone) recordActivity(`${state.plan?.name||"Workout"} completed`,0,"SESSION");
    const newly=evaluateAndNotify();saveState();notify(newly.length?`ACHIEVEMENT EARNED: ${newly[0].name}`:`Mission recorded. +${reward} XP`);
  }
  function renderMissions() {
    $("mission-date").textContent=dateLabel();const host=$("mission-list");
    if(!state.plan||!state.missions.length){host.innerHTML='<div class="empty-state">Choose a workout plan to generate your missions.<br><br><button class="secondary-btn" id="go-choose">CHOOSE WORKOUT</button></div>';$("go-choose").addEventListener("click",()=>go("workouts"));return;}
    if (state.plan.type === "trainer") {
      const sessions = state.trainerSessions || [];
      host.innerHTML = sessions.map(session => {
        const items = trainerSessionItems(session.id);
        const status = trainerSessionStatus(session.id);
        return `<article class="mission-card trainer-mission-card"><div class="trainer-mission-copy"><span class="tiny-tag">${escapeHtml(session.day)} · ${escapeHtml(session.focus)}</span><h3>${escapeHtml(session.title || `${session.day} Workout`)}</h3><ul>${items.map(m=>`<li>${escapeHtml(m.name)}</li>`).join("")}</ul></div><div class="mission-actions">${renderTrainerSessionActions(session.id,session.day)}</div></article>`;
      }).join("");
      host.querySelectorAll("[data-trainer-complete]").forEach(b=>b.addEventListener("click",()=>completeTrainerSession(b.dataset.trainerComplete)));
      host.querySelectorAll("[data-trainer-recovery]").forEach(b=>b.addEventListener("click",()=>markTrainerRecovery(b.dataset.trainerRecovery)));
      host.querySelectorAll("[data-trainer-missed]").forEach(b=>b.addEventListener("click",()=>markTrainerMissed(b.dataset.trainerMissed)));
      return;
    }
    host.innerHTML=state.missions.map(m=>{const reward=missionReward(m),difficulty=(m.difficulty||difficultyFor(m.name,m.target,m.unit)).toUpperCase();return `<article class="mission-card"><div><h3>${escapeHtml(m.name)}</h3><p>${m.sets} set${m.sets>1?"s":""} · Target ${m.target} ${escapeHtml(m.unit)} · <span class="difficulty-label ${difficulty.toLowerCase()}">${difficulty}</span> · +${reward} XP</p></div><div class="mission-actions"><span class="mission-count">${m.done?"CLEARED":`${m.target} ${escapeHtml(m.unit)}`}</span><button class="complete-btn ${m.done?"done":""}" data-mission="${m.id}" ${m.done?"disabled":""}>${m.done?"✓ COMPLETED":"MARK COMPLETE"}</button></div></article>`;}).join("");
    host.querySelectorAll("[data-mission]").forEach(b=>b.addEventListener("click",()=>completeMission(b.dataset.mission)));
  }
  function renderPlan() {
    const active=$("active-plan");if(!state.plan){active.classList.add("hidden");return;}active.classList.remove("hidden");$("active-plan-name").textContent=state.plan.name;
    if (state.plan.type === "trainer") {
      $("plan-details").innerHTML=(state.trainerSessions||[]).map(session=>`<div class="plan-row"><span>${escapeHtml(session.day)} · ${escapeHtml(session.focus)}</span><span>${trainerSessionItems(session.id).length} exercises · ${{done:"Completed",missed:"Missed",recovery:"Recovery",pending:"+15 XP on completion"}[trainerSessionStatus(session.id)]}</span></div>`).join("");
    } else {
      $("plan-details").innerHTML=state.missions.map(m=>`<div class="plan-row"><span>${escapeHtml(m.name)}</span><span>${m.target} ${escapeHtml(m.unit)} · ${m.sets} set(s) · ${missionReward(m)} XP</span></div>`).join("");
    }
    $("today-plan-title").textContent=state.plan.name;$("today-plan-desc").textContent=state.plan.type==="trainer"?`${(state.trainerSessions||[]).length} scheduled workouts connected to Plan Workouts.`:`${state.missions.length} training missions configured.`;
  }
  function renderDashboard() {
    $("rank-value").textContent=state.rank;$("level-value").textContent=String(state.level).padStart(2,"0");$("xp-value").textContent=state.xp;$("cleared-value").textContent=state.cleared;
    $("xp-bar").style.width=`${(state.xp%250)/250*100}%`;const total=state.missions.length,done=state.missions.filter(m=>m.done).length,pct=total?Math.round(done/total*100):0;
    $("today-percent").textContent=`${pct}%`;$("today-bar").style.width=`${pct}%`;
    if(!state.plan){$("today-plan-title").textContent="No active plan";$("today-plan-desc").textContent="Choose a default plan or create your own training schedule.";}
  }
  function renderRunning() {
    const distance=Number(state.runDistance||0),target=Number(state.runTarget||0.5),pct=target?Math.min(100,distance/target*100):0;
    $("run-distance-display").textContent=distance.toFixed(2);$("run-target-display").textContent=`${target.toFixed(2)} km`;$("run-bar").style.width=`${pct}%`;
    const steps=Number($("run-steps").value||0);$("run-steps-display").textContent=steps?steps.toLocaleString():"Not entered";$("run-status").textContent=pct>=100?"TARGET REACHED":distance>0?"IN PROGRESS":"NOT STARTED";
    $("run-distance").value=distance;$("run-history").innerHTML=state.runHistory.length?state.runHistory.slice().reverse().slice(0,6).map(r=>`<div class="history-item"><span>${escapeHtml(r.date)}</span><b>${Number(r.distance).toFixed(2)} km</b></div>`).join(""):'<p class="muted">No runs recorded yet.</p>';
  }
  $("save-run").addEventListener("click",()=>{
    const distance=Number($("run-distance").value),steps=Number($("run-steps").value||0);
    if(!Number.isFinite(distance)||distance<0||distance>100)return notify("Enter a valid distance.");
    state.runDistance=distance;
    if(distance>=state.runTarget&&state.runTarget>0){
      state.runHistory.push({date:dateLabel(),dateKey:localDateKey(),distance,steps});const reward=state.runTarget<=1?10:state.runTarget<=3?12:15;
      recordActivity(`Run · ${distance.toFixed(2)} km`,reward,"RUN",{distance,steps});state.runDistance=0;const newly=evaluateAndNotify();notify(newly.length?`ACHIEVEMENT EARNED: ${newly[0].name}`:`Running target reached. +${reward} XP`);
    } else notify("Running progress saved.");
    saveState();
  });
  let analyticsRange = "week";
  function dateFromKey(key) { const [y,m,d]=String(key||"").split("-").map(Number); return new Date(y,m-1,d); }
  function dateKeyOffset(offset) { const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-offset);return localDateKey(d); }
  function renderAnalytics() {
    const activities=Array.isArray(state.activityHistory)?state.activityHistory:[];
    const runs=Array.isArray(state.runHistory)?state.runHistory:[];
    const missionActivities=activities.filter(a=>a.kind==="MISSION");
    const runActivities=activities.filter(a=>a.kind==="RUN");
    const totalXp=activities.reduce((sum,a)=>sum+(Number(a.xp)||0),0);
    const totalDistance=runs.reduce((sum,r)=>sum+(Number(r.distance)||0),0);
    const activeDays=new Set(activities.map(a=>a.date).filter(Boolean)).size;
    $("analytics-total-xp").textContent=totalXp.toLocaleString();
    const completedTrainerSessions=activities.filter(a=>a.kind==="SESSION"&&a.details?.source==="PERSONAL_TRAINER");
    $("analytics-missions").textContent=(missionActivities.length+completedTrainerSessions.length).toLocaleString();
    $("analytics-distance").textContent=`${totalDistance.toFixed(2)} km`;
    $("analytics-days").textContent=activeDays.toLocaleString();

    const count=analyticsRange==="week"?7:30;
    const points=[];
    for(let i=count-1;i>=0;i--){const key=dateKeyOffset(i);const dayItems=activities.filter(a=>a.date===key);points.push({key,label:dateFromKey(key).toLocaleDateString(undefined,{weekday:count===7?"short":undefined,day:count===30?"numeric":undefined,month:count===30?"short":undefined}),xp:dayItems.reduce((s,a)=>s+(Number(a.xp)||0),0),missions:dayItems.filter(a=>a.kind==="MISSION").length});}
    $("analytics-chart-title").textContent=count===7?"LAST 7 DAYS":"LAST 30 DAYS";
    const max=Math.max(10,...points.map(p=>p.xp));
    const bars=points.map((p,i)=>{const h=Math.max(p.xp?5:2,p.xp/max*100);const show=count===7||i%5===0||i===points.length-1;return `<div class="analytics-bar-wrap" title="${p.key}: ${p.xp} XP"><div class="analytics-bar-value">${p.xp||""}</div><div class="analytics-bar" style="height:${h}%"></div><small>${show?escapeHtml(p.label):""}</small></div>`;}).join("");
    $("analytics-chart").innerHTML=`<div class="analytics-y-label"><span>${max} XP</span><span>${Math.round(max/2)} XP</span><span>0 XP</span></div><div class="analytics-bars" style="grid-template-columns:repeat(${points.length},minmax(0,1fr))">${bars}</div>`;

    const exerciseMap={};
    missionActivities.forEach(a=>{const d=a.details||{};const name=d.exercise||a.title;exerciseMap[name]=(exerciseMap[name]||0)+1;});
    completedTrainerSessions.forEach(a=>(a.details?.exercises||[]).forEach(name=>{exerciseMap[name]=(exerciseMap[name]||0)+1;}));
    const exerciseRows=Object.entries(exerciseMap).sort((a,b)=>b[1]-a[1]).slice(0,8);
    $("exercise-breakdown").innerHTML=exerciseRows.length?exerciseRows.map(([name,n])=>`<div class="analytics-list-row"><span>${escapeHtml(name)}</span><b>${n} ${n===1?"MISSION":"MISSIONS"}</b></div>`).join(""):'<p class="muted">Complete missions to build your exercise history.</p>';

    const bestRun=runs.reduce((best,r)=>Math.max(best,Number(r.distance)||0),0);
    const xpByDay={};activities.forEach(a=>{if(a.date)xpByDay[a.date]=(xpByDay[a.date]||0)+(Number(a.xp)||0);});const bestDay=Object.entries(xpByDay).reduce((best,[key,xp])=>xp>best.xp?{key,xp}:best,{xp:0,key:""});
    const bestExercise=exerciseRows[0];
    const records=[ ["LONGEST SAVED RUN",`${bestRun.toFixed(2)} km`], ["MOST XP IN A DAY",`${bestDay.xp} XP`], ["MOST RECORDED EXERCISE",bestExercise?`${bestExercise[0]} · ${bestExercise[1]} times`:"Not recorded yet"], ["HIGHEST RANK",state.rank] ];
    $("personal-records").innerHTML=records.map(([label,value])=>`<div class="analytics-list-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join("");

    const timeline=activities.slice().reverse().slice(0,15);
    $("analytics-timeline").innerHTML=timeline.length?timeline.map(a=>`<div class="timeline-row"><span class="timeline-dot ${a.kind==="RUN"?"run":a.kind==="SESSION"?"session":""}"></span><div><b>${escapeHtml(a.title)}</b><small>${escapeHtml(a.date||"")} · ${escapeHtml(a.kind||"ACTIVITY")}</small></div><strong>${(Number(a.xp)||0)>0?"+":""}${Number(a.xp)||0} XP</strong></div>`).join(""):'<p class="muted">Your recorded activities will appear here.</p>';
  }
  document.querySelectorAll("[data-analytics-range]").forEach(b=>b.addEventListener("click",()=>{analyticsRange=b.dataset.analyticsRange;document.querySelectorAll("[data-analytics-range]").forEach(x=>x.classList.toggle("active",x===b));renderAnalytics();}));


  // Phase 2.2 — Personal Trainer: local rules-based schedule builder.
  const TRAINER_KEY = "ir_fitness_personal_trainer_v1";
  const TRAINER_DAYS = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  let trainerProfile = loadTrainerProfile();
  function loadTrainerProfile() {
    try { return JSON.parse(localStorage.getItem(TRAINER_KEY) || "null"); }
    catch { return null; }
  }
  function trainerValue(id) { return $(id).value; }
  function readTrainerProfile() {
    return {
      experience:trainerValue("trainer-experience"),
      goal:trainerValue("trainer-goal"),
      equipment:trainerValue("trainer-equipment"),
      duration:Number(trainerValue("trainer-duration")),
      time:trainerValue("trainer-time"),
      start:trainerValue("trainer-start"),
      days:[...document.querySelectorAll("#trainer-days input:checked")].map(x=>x.value),
      push:trainerValue("trainer-push"),
      equipmentDetails:trainerValue("trainer-equipment-details").trim(),
      limitations:trainerValue("trainer-limitations").trim()
    };
  }
  function applyTrainerProfile(p) {
    if (!p) return;
    $("trainer-experience").value=p.experience||"beginner";
    $("trainer-goal").value=p.goal||"general";
    $("trainer-equipment").value=p.equipment||"bodyweight";
    $("trainer-duration").value=String(p.duration||45);
    $("trainer-time").value=p.time||"Morning";
    $("trainer-start").value=p.start||"07:00";
    $("trainer-push").value=p.push||"unknown";
    $("trainer-equipment-details").value=p.equipmentDetails||"";
    $("trainer-limitations").value=p.limitations||"";
    document.querySelectorAll("#trainer-days input").forEach(x=>x.checked=(p.days||[]).includes(x.value));
  }
  function trainerExercises(p) {
    const beginner=p.experience==="beginner";
    const sets=beginner?2:3;
    const push=p.push==="0"?"Wall push-ups":p.push==="1-5"?"Incline push-ups":"Comfortable push-ups";
    const bodyStrength=[
      `${push} · ${sets} sets × 5–8 comfortable reps`,
      `Bodyweight squat or sit-to-stand · ${sets} × 8–10`,
      `Glute bridge · 2 × 8–12`,
      `Bird-dog · 2 × 6 each side`,
      "Gentle cool-down mobility · 4 minutes"
    ];
    const weighted=[
      `Light dumbbell squat or sit-to-stand · ${sets} × 8–10`,
      `Light dumbbell floor press or wall push-up · ${sets} × 8–10`,
      `Supported light dumbbell row · ${sets} × 8–10`,
      `Glute bridge · 2 × 8–12`,
      "Gentle cool-down mobility · 4 minutes"
    ];
    const endurance=[
      "Comfortable walk or low-impact march · 8–15 minutes",
      "Easy step-ups or marching · 3 × 1 minute",
      "Gentle mobility · 5 minutes",
      "Cool-down · 3 minutes"
    ];
    const mobility=[
      "Gentle shoulder and upper-back mobility · 3 minutes",
      "Comfortable hip mobility · 3 minutes",
      "Ankle mobility · 2 minutes",
      "Easy full-body range-of-motion · 4 minutes"
    ];
    if(p.goal==="mobility") return mobility;
    if(p.goal==="endurance") return endurance;
    if(p.goal==="sports") return [...bodyStrength.slice(0,3),"Balance and coordination practice · 4 minutes","Cool-down mobility · 4 minutes"];
    if(p.equipment==="weights") return weighted;
    if(p.equipment==="both") return [...bodyStrength.slice(0,2),...weighted.slice(2)];
    return bodyStrength;
  }
  function trainerSessionFor(p,day,index) {
    const list=trainerExercises(p);
    const count=Math.max(3,Math.min(list.length,Math.ceil(p.duration/15)+1));
    const focus=p.goal==="endurance"?"ENDURANCE & STAMINA":p.goal==="mobility"?"MOBILITY":p.goal==="sports"?"GENERAL ATHLETIC SKILLS":index%2===0?"FULL BODY · A":"FULL BODY · B";
    const chosen=index%2===0?list.slice(0,count):list.slice().reverse().slice(0,count);
    return {day,focus,items:chosen};
  }
  function activateTrainerPlan(p) {
    const sessions = [];
    const missions = [];
    let sessionIndex = 0;
    TRAINER_DAYS.forEach(day => {
      if (!(p.days || []).includes(day)) return;
      const generated = trainerSessionFor(p, day, sessionIndex++);
      const id = `trainer-${Date.now()}-${day}-${sessionIndex}`;
      const today = new Date();
      const targetIndex = TRAINER_DAYS.indexOf(day);
      const todayIndex = (today.getDay() + 6) % 7;
      const offset = (targetIndex - todayIndex + 7) % 7;
      const due = new Date(today.getFullYear(),today.getMonth(),today.getDate()+offset);
      const dueDate = `${due.getFullYear()}-${String(due.getMonth()+1).padStart(2,"0")}-${String(due.getDate()).padStart(2,"0")}`;
      sessions.push({id,day,focus:generated.focus,title:`${day} · ${generated.focus}`,status:"pending",dueDate});
      generated.items.forEach((name,i) => missions.push({
        id:`${id}-${i}`, name, target:1, unit:"exercise", sets:1,
        difficulty:"medium", done:false, day, sessionId:id
      }));
    });
    state.plan = {type:"trainer",name:"Personal Trainer Weekly Plan",created:new Date().toISOString(),source:"personal-trainer"};
    state.missions = missions;
    state.trainerSessions = sessions;
    saveState();
  }
  function renderTrainerSchedule(p) {
    const labels={general:"General fitness",strength:"Strength development",endurance:"Stamina & endurance",mobility:"Mobility & flexibility",sports:"Sports performance"};
    const gear={bodyweight:"Without weights",weights:"With weights",both:"Weights + bodyweight"};
    $("trainer-plan-title").textContent=`${p.experience.toUpperCase()} · ${labels[p.goal]}`;
    $("trainer-plan-summary").innerHTML=[
      `${gear[p.equipment]}`,`${p.duration} MIN / SESSION`,
      `${p.time} · ${escapeHtml(p.start)}`,`${p.days.length} TRAINING DAYS`
    ].map(x=>`<span class="trainer-pill">${x}</span>`).join("");
    const active=new Set(p.days);let sessionIndex=0;
    $("trainer-schedule-grid").innerHTML=TRAINER_DAYS.map(day=>{
      if(!active.has(day)) return `<article class="trainer-day-card recovery"><h4>${day.toUpperCase()} · RECOVERY</h4><p>Rest or optional gentle everyday movement.</p><small>Recovery is part of the schedule.</small></article>`;
      const s=trainerSessionFor(p,day,sessionIndex++);
      const session=(state.trainerSessions||[]).find(x=>x.day===day);
      return `<article class="trainer-day-card"><h4>${day.toUpperCase()} · ${s.focus}</h4><small>${escapeHtml(p.start)} · ${p.duration} min</small><ul>${s.items.map(x=>`<li>${escapeHtml(x)}</li>`).join("")}</ul>${session?renderTrainerSessionActions(session.id,day):""}</article>`;
    }).join("");
    $("trainer-schedule").classList.remove("hidden");
    $("trainer-schedule-grid").querySelectorAll("[data-trainer-complete]").forEach(b=>b.addEventListener("click",()=>completeTrainerSession(b.dataset.trainerComplete)));
    $("trainer-schedule-grid").querySelectorAll("[data-trainer-recovery]").forEach(b=>b.addEventListener("click",()=>markTrainerRecovery(b.dataset.trainerRecovery)));
    $("trainer-schedule-grid").querySelectorAll("[data-trainer-missed]").forEach(b=>b.addEventListener("click",()=>markTrainerMissed(b.dataset.trainerMissed)));
  }
  $("trainer-form").addEventListener("submit",e=>{
    e.preventDefault();
    const p=readTrainerProfile();
    if(p.days.length<2||p.days.length>5){notify("Choose between 2 and 5 workout days to leave room for recovery.");return;}
    if(p.duration<20||p.duration>60){notify("Choose a session duration between 20 and 60 minutes.");return;}
    trainerProfile=p;
    localStorage.setItem(TRAINER_KEY,JSON.stringify(p));
    activateTrainerPlan(p);
    renderTrainerSchedule(p);
    go("missions");
    notify("Personal Trainer schedule added to Plan Workouts.");
  });
  $("trainer-edit").addEventListener("click",()=>$("trainer-form").scrollIntoView({behavior:"smooth",block:"start"}));
  $("trainer-readiness").addEventListener("click",()=>{
    const energy=trainerValue("trainer-energy"),soreness=trainerValue("trainer-soreness"),feeling=trainerValue("trainer-feeling");
    const box=$("trainer-readiness-result");box.className="trainer-readiness-result";
    if(feeling==="pain"||soreness==="high"){
      box.classList.add("stop");box.textContent="Skip the planned workout today. Avoid movements that cause pain or unusual symptoms and seek qualified guidance if needed.";
    }else if(energy!=="normal"||soreness==="some"||feeling==="tired"){
      box.classList.add("caution");box.textContent="Consider a shorter, easier session or a recovery day. Do not make up missed workouts by doubling the next session.";
    }else{
      box.classList.add("ready");box.textContent="Your check-in suggests you can follow the planned session at a comfortable effort. Adjust or stop if anything feels wrong.";
    }
  });
  if(trainerProfile){
    applyTrainerProfile(trainerProfile);
    if (!state.plan && !state.missions.length) activateTrainerPlan(trainerProfile);
    else if (state.plan?.type === "trainer" && state.trainerSessions.length) {
      const resolved = state.trainerSessions.every(session => trainerSessionStatus(session.id) !== "pending");
      const lastDue = state.trainerSessions.map(session=>session.dueDate||"").sort().slice(-1)[0];
      if (resolved && lastDue && localDateKey() > lastDue) activateTrainerPlan(trainerProfile);
    }
    renderTrainerSchedule(trainerProfile);
  }

  const boards={global:[["01","NOVA","88","8,450"],["02","SHADOW","76","7,920"],["03","VORTEX","64","6,780"],["04","PHANTOM","51","5,410"],["05","PLAYER","01","0"]],country:[["01","NOVA IN","88","8,450"],["02","SHADOW IN","76","7,920"],["03","VORTEX IN","64","6,780"],["04","PHANTOM IN","51","5,410"],["05","PLAYER","01","0"]],weekly:[["01","NOVA","12","1,450"],["02","VORTEX","10","1,120"],["03","SHADOW","09","980"],["04","PHANTOM","07","710"],["05","PLAYER","01","0"]],monthly:[["01","SHADOW","22","3,420"],["02","NOVA","20","3,150"],["03","VORTEX","18","2,870"],["04","PHANTOM","15","2,110"],["05","PLAYER","01","0"]]};
  function renderBoard(type="global"){ $("leader-rows").innerHTML=boards[type].map(row=>`<div class="leader-row"><div class="leader-person"><span class="leader-rank">#${row[0]}</span><span class="leader-avatar">${row[1][0]}</span><span><b>${row[1]}</b><small>${row[1]==="PLAYER"?"Your local profile":"Demo player"}</small></span></div><span class="leader-level">LV ${row[2]}</span><span class="leader-xp">${row[3]} XP</span></div>`).join(""); }
  document.querySelectorAll("[data-board]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-board]").forEach(x=>x.classList.toggle("active",x===b));renderBoard(b.dataset.board);}));
  function renderAll(){syncProgress();renderDashboard();renderMissions();renderPlan();renderRunning();renderProgression();if(trainerProfile&&state.plan?.type==="trainer")renderTrainerSchedule(trainerProfile);}
  // Migrate existing players: rank and XP remain intact; achievements are evaluated from their saved history.
  syncProgress();checkAchievements();$("today-label").textContent=dateLabel();renderBoard();renderAll();
})();
