// Shared state + helpers
const TEAM_COUNT = 8;
const CHANNEL_NAME = "baddie_draft_channel_v1";
const STORAGE_KEY = "baddie_draft_state_v1";

// Replace via Host Import CSV
const DEFAULT_PLAYERS = [{
  discord_name: "це фреш бар",
  main_role_raw: "adc",
  off_role_raw: "mid",
  peak_elo_raw: "PLATINUM",
  lol_acc: "https://www.leagueofgraphs.com/summoner/ru/Shoot+Command+O7-2707",
  main_role_char: "Jhin, Zeri, Jinx",
  off_role_char: "Mel, Zed, Akali, Azir"
}];


const RANK_ICONS = {
  iron: "assets/ranks/iron.svg",
  bronze: "assets/ranks/bronze.svg",
  silver: "assets/ranks/silver.svg",
  gold: "assets/ranks/gold.png",
  platinum: "assets/ranks/platinum.png",
  emerald: "assets/ranks/emerald.png",
  diamond: "assets/ranks/diamond.png",
  master: "assets/ranks/master.png",
  gm: "assets/ranks/grandmaster.png",
  grandmaster: "assets/ranks/grandmaster.png",
  gmt: "assets/ranks/grandmaster.png",
  challenger: "assets/ranks/challenger.png"
};

function rankKey(rankRaw){
  if(!rankRaw) return "";
  return rankRaw.toString().trim().toLowerCase();
}
function getRankIcon(rankRaw){
  const key = rankKey(rankRaw);
  return key ? (RANK_ICONS[key] || null) : null;
}
function rankBadgeHTML(rankRaw){
  const key = rankKey(rankRaw);
  const icon = getRankIcon(rankRaw);
  if(!key) return `<span class="rank-text">-</span>`;
  if(!icon) return `<span class="rank-text">${esc(rankRaw)}</span>`;
  // data-rank is used for click-to-filter
  return `<button type="button" data-rank="${esc(key)}" title="${esc(key)}"><img class="rank-icon" src="${icon}" alt="${esc(key)}"/></button>`;
}

function norm(s){ return (s ?? "").toString().trim().toLowerCase(); }
function uniq(arr){ return Array.from(new Set(arr.filter(Boolean))); }
function esc(s){
  return (s ?? "").toString()
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
    .replaceAll('"',"&quot;").replaceAll("'","&#039;");
}
function eloKey(s){
  const v = norm(s);
  const order = ["iron","bronze","silver","gold","platinum","emerald","diamond","master","grandmaster","challenger",
                 "желез","бронз","сереб","золот","плат","изум","алмаз","мастер","гранд","челлендж"];
  let idx = 999;
  order.forEach((k,i)=>{ if(v.includes(k)) idx = Math.min(idx, i); });
  return idx;
}

function splitCsvLine(line){
  const out=[]; let cur=""; let inQ=false;
  for(let i=0;i<line.length;i++){
    const ch=line[i], next=line[i+1];
    if(ch === '"'){
      if(inQ && next === '"'){ cur+='"'; i++; continue; }
      inQ = !inQ; continue;
    }
    if(!inQ && ch === ","){ out.push(cur.trim()); cur=""; continue; }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}
function parseCsv(text){
  const lines = text.replace(/\r\n/g,"\n").replace(/\r/g,"\n")
    .split("\n").filter(x=>x.trim().length);
  if(!lines.length) return [];
  const header = splitCsvLine(lines[0]);
  const rows=[];
  for(let i=1;i<lines.length;i++){
    const cols = splitCsvLine(lines[i]);
    const obj={};
    header.forEach((h,idx)=> obj[h]= cols[idx] ?? "");
    rows.push(obj);
  }
  return rows;
}

function blankState(){
  return {
    version: 1,
    started: false,
    ended: false,
    pickRule: "round_robin",
    maxPicks: 5,
    turnIndex: 0,
    snakeDir: 1,
    captains: Array.from({length: TEAM_COUNT}, ()=>""),
    players: DEFAULT_PLAYERS.slice(),
    history: [],
    picked: [],
    bracket: {},
    finalTeams: [],
    updatedAt: Date.now()
  };
}
function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return blankState();
    const s = JSON.parse(raw);
    if(!s || typeof s !== "object") return blankState();
    if(!Array.isArray(s.players)) s.players = DEFAULT_PLAYERS.slice();
    if(!Array.isArray(s.captains)) s.captains = Array.from({length: TEAM_COUNT}, ()=>"");
    if(!Array.isArray(s.history)) s.history = [];
    if(!Array.isArray(s.picked)) s.picked = [];
    if(!s.bracket || typeof s.bracket !== "object") s.bracket = {};
    if(!Array.isArray(s.finalTeams)) s.finalTeams = [];
    s.updatedAt = s.updatedAt || Date.now();
    return s;
  }catch(_){
    return blankState();
  }
}
function saveState(state){
  state.updatedAt = Date.now();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function createBus(){
  // Multi-device sync uses Firebase (see firebase-sync.js).
  // Keep null here — we no longer need BroadcastChannel.
  return null;
}
async function publish(bus, state){
  // Always keep a local copy too.
  saveState(state);
  // Publish to Firebase if configured (host only).
  if(window.FirebaseDraft?.publishState){
    try{ await window.FirebaseDraft.publishState(state); }catch(_){ /* ignore */ }
  }
}
function subscribe(bus, onState){
  // Firebase realtime (multi-device)
  const tryListen = ()=>{
    if(window.FirebaseDraft?.listen){
      try{ window.FirebaseDraft.listen(onState); }catch(_){ /* ignore */ }
      return true;
    }
    return false;
  };
  // Try immediately, then wait for firebase-sync.js to finish loading if needed.
  if(!tryListen()){
    window.addEventListener("FirebaseDraftReady", ()=>{ tryListen(); }, { once: true });
  }
  // Fallback: localStorage updates (same device)
  window.addEventListener("storage", (e)=>{
    if(e.key === STORAGE_KEY && e.newValue){
      try{ onState(JSON.parse(e.newValue)); }catch(_){}
    }
  });
}

// Turn logic
function nextTurnAfterPick(state){
  if(state.pickRule === "round_robin"){
    state.turnIndex = (state.turnIndex + 1) % TEAM_COUNT;
    return;
  }
  // snake 1..8, 8..1 (double pick at ends)
  if(state.snakeDir === 1){
    if(state.turnIndex === TEAM_COUNT - 1){
      state.snakeDir = -1; // stay for double pick
    }else{
      state.turnIndex += 1;
    }
  }else{
    if(state.turnIndex === 0){
      state.snakeDir = 1; // stay for double pick
    }else{
      state.turnIndex -= 1;
    }
  }
}

function teamLabel(i){ return `Команда ${i+1}`; }
function teamName(state,i){ return state.captains[i]?.trim() ? state.captains[i].trim() : teamLabel(i); }
function totalPickedByTeam(state,i){ return state.history.filter(x=>x.teamIndex===i).length; }
function maxTotal(state){ return state.maxPicks * TEAM_COUNT; }
function pickedSet(state){ return new Set(state.picked || []); }

function compactPlayerCardHTML(state, player, idx, opts){
  const picked = (opts.pickedSet || new Set()).has(idx);
  const canPickNow = opts.canPick && !picked && totalPickedByTeam(state, state.turnIndex) < state.maxPicks;
  const allowPick = opts.allowPick && canPickNow && (opts.myTeamIndex == null || opts.myTeamIndex === state.turnIndex);
  const btnText = !state.started ? "Ожидание" : picked ? "Выбран" : `Пикнуть за Команду ${state.turnIndex+1}`;
  const serverBadge = player.server ? `<div class="badge">${esc(player.server)}</div>` : "";
  return `
  <div class="player ${picked ? "picked" : ""}">
    <div class="player-inner">

        <div class="player-name">${esc(player.discord_name || "-")}</div>
        <div class="badges">
          <div class="badge red">${esc(player.main_role_raw || "-")}</div>
          <div class="badge rank">${rankBadgeHTML(player.peak_elo_raw)}</div>
          ${serverBadge}
        </div>

      <div class="player-actions">
        <button class="btn primary" ${allowPick ? "" : "disabled"} data-pick="${idx}">${esc(btnText)}</button>
        <button class="btn" data-details="${idx}">Детали</button>
      </div>
    </div>
  </div>`;
}

function playerDetailsHTML(player){
  const f = (k,v) => `<div class="kv"><div class="k">${esc(k)}</div><div class="v">${v}</div></div>`;
  const link = player.lol_acc ? `<a href="${esc(player.lol_acc)}" target="_blank" rel="noreferrer">${esc(player.lol_acc)}</a>` : "-";
  return [
    f("Ник в Discord", esc(player.discord_name || "-")),
    f("Основная роль", esc(player.main_role_raw || "-")),
    f("Вторая роль", esc(player.off_role_raw || "-")),
    f("Пиковый ранг", esc(player.peak_elo_raw || "-")),
    f("Сервер", esc(player.server || "-")),
    f("Аккаунт LoL", link),
    f("Мейн чемпы", esc(player.main_role_char || "-")),
    f("Офф чемпы", esc(player.off_role_char || "-")),
  ].join("");
}
