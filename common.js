// Shared state + helpers
const TEAM_COUNT = 8;
const CHANNEL_NAME = "baddie_draft_channel_v1";
const STORAGE_KEY = "baddie_draft_state_v1";

// Replace via Host Импорт CSV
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
  gold: "assets/ranks/gold.svg",
  platinum: "assets/ranks/platinum.svg",
  emerald: "assets/ranks/emerald.svg",
  diamond: "assets/ranks/diamond.svg",
  master: "assets/ranks/master.svg",
  gm: "assets/ranks/grandmaster.svg",
  grandmaster: "assets/ranks/grandmaster.svg",
  gmt: "assets/ranks/grandmaster.svg",
  challenger: "assets/ranks/challenger.webp"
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
  // Keep fixed layout even when rank is missing
  if(!key) return `<div class="rank-placeholder" title="rank: -">-</div>`;
  if(!icon) return `<div class="rank-placeholder" title="${esc(key)}">${esc(key).slice(0,4).toUpperCase()}</div>`;
  // data-rank is used for click-to-filter
  return `<button type="button" class="rank-btn" data-rank="${esc(key)}" title="${esc(key)}">
            <img class="rank-icon" src="${icon}" alt="${esc(key)}"/>
          </button>`;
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
    maxВыбратьs: 5,
    turnIndex: 0,
    snakeDir: 1,
    captains: Array.from({length: TEAM_COUNT}, ()=>""),
    players: DEFAULT_PLAYERS.slice(),
    history: [],
    picked: [],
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
  if(window.FirebaseDraft?.listen){
    try{ window.FirebaseDraft.listen(onState); }catch(_){ /* ignore */ }
  }
  // Fallback: localStorage updates (same device)
  window.addEventListener("storage", (e)=>{
    if(e.key === STORAGE_KEY && e.newValue){
      try{ onState(JSON.parse(e.newValue)); }catch(_){}
    }
  });
}

// Turn logic
function nextTurnAfterВыбрать(state){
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

function teamLabel(i){ return `Team ${i+1}`; }
function teamName(state,i){ return state.captains[i]?.trim() ? state.captains[i].trim() : teamLabel(i); }
function totalВыбратьedByTeam(state,i){ return state.history.filter(x=>x.teamIndex===i).length; }
function maxTotal(state){ return state.maxВыбратьs * TEAM_COUNT; }
function pickedSet(state){ return new Set(state.picked || []); }


function isPicked(player, state){ return pickedSet(state).has(player.id); }
function compactPlayerCardHTML(state, player, idx, opts){
  const picked = (opts?.pickedSet?.has(player.id) || opts?.pickedSet?.has(String(idx))) ? true : false;
  const role = (player.main_role_raw || "-").toLowerCase();
  const canPick = !!opts?.canPick;
  const allowPick = !!opts?.allowPick;
  const teamLabel = (opts?.team ?? state?.turnTeam ?? 1);

  const disabled = !canPick || !allowPick || picked;

  const pickLabel = picked
    ? "Выбран"
    : (!canPick ? "Ожидание" : (!allowPick ? "Только просмотр" : `Выбрать в Team ${teamLabel}`));

  return `
    <div class="player ${picked ? "picked" : ""}">
      <div class="player-inner">
        <div class="player-top">
          <div class="player-name" title="${esc(player.discord_name)}">${esc(player.discord_name)}</div>
          <div class="badges-row">
            <div class="role-circle" title="роль: ${esc(role)}">${esc(role)}</div>
            ${rankBadgeHTML(player.peak_elo_raw)}
          </div>
        </div>

        <div class="player-body"></div>

        <div class="player-actions actions-stack">
          <button class="btn ${disabled ? "disabled" : ""}" data-pick="${idx}" ${disabled ? "disabled" : ""}>
            ${pickLabel}
          </button>
          <button class="btn ghost" data-details="${idx}">Детали</button>
        </div>
      </div>
    </div>`;
}

function playerДеталиHTML(player){
  const f = (k,v) => `<div class="kv"><div class="k">${esc(k)}</div><div class="v">${v}</div></div>`;
  const link = player.lol_acc ? `<a href="${esc(player.lol_acc)}" target="_blank" rel="noreferrer">${esc(player.lol_acc)}</a>` : "-";
  return [
    f("Discord nick", esc(player.discord_name || "-")),
    f("Main role", esc(player.main_role_raw || "-")),
    f("Off role", esc(player.off_role_raw || "-")),
    f("Peak rank", esc(player.peak_elo_raw || "-")),
    f("LoL account", link),
    f("Main champs", esc(player.main_role_char || "-")),
    f("Off champs", esc(player.off_role_char || "-")),
  ].join("");
}
