// BADDIE Draft Platform (Neon Dark / Red) — 8 teams
// Local single-page draft tool. Open index.html and run.

const TEAM_COUNT = 8;

const PLAYERS = [
  {
    discord_name: "це фреш бар",
    main_role_raw: "adc",
    off_role_raw: "mid",
    peak_elo_raw: "ПЛАТИНОИНД",
    lol_acc: "https://www.leagueofgraphs.com/summoner/ru/Shoot+Command+O7-2707",
    main_role_char: "Джин, Зери, Джинкс",
    off_role_char: "Мэл, Зед, Акали, Азир"
  },
  // Add more players here or import CSV.
];

function norm(s){ return (s ?? "").toString().trim().toLowerCase(); }
function uniq(arr){ return Array.from(new Set(arr.filter(Boolean))); }
function esc(s){
  return (s ?? "").toString()
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
    .replaceAll('"',"&quot;").replaceAll("'","&#039;");
}
function eloKey(s){
  const v = norm(s);
  const order = ["желез","iron","бронз","bronze","сереб","silver","золот","gold","плат","platinum","изум","emerald","алмаз","diamond","мастер","master","гранд","grandmaster","челлендж","challenger"];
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
  const lines = text.replace(/\r\n/g,"\n").replace(/\r/g,"\n").split("\n").filter(x=>x.trim().length);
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

const state = {
  started:false,
  ended:false,
  captains: Array.from({length: TEAM_COUNT}, ()=>""),
  pickRule:"round_robin",
  maxPicks:5,
  turnIndex:0,          // 0..7
  snakeDir: 1,          // +1 or -1 (used in snake rule)
  history:[],           // {teamIndex, playerIndex}
  picked:new Set(),

  q:"",
  sort:"name",
  fMainRole:"",
  fOffRole:"",
  fElo:""
};

const els = {
  captainGrid: document.getElementById("captainGrid"),
  pickRule: document.getElementById("pickRule"),
  maxPicks: document.getElementById("maxPicks"),
  btnStart: document.getElementById("btnStart"),
  btnUndo: document.getElementById("btnUndo"),
  btnEnd: document.getElementById("btnEnd"),
  statusPill: document.getElementById("statusPill"),

  q: document.getElementById("q"),
  sort: document.getElementById("sort"),
  fMainRole: document.getElementById("fMainRole"),
  fOffRole: document.getElementById("fOffRole"),
  fElo: document.getElementById("fElo"),
  btnClearFilters: document.getElementById("btnClearFilters"),
  players: document.getElementById("players"),

  teamsWrap: document.getElementById("teamsWrap"),
  turnPill: document.getElementById("turnPill"),
  countPill: document.getElementById("countPill"),

  btnOpenImport: document.getElementById("btnOpenImport"),
  importModal: document.getElementById("importModal"),
  btnCloseImport: document.getElementById("btnCloseImport"),
  csvInput: document.getElementById("csvInput"),
  btnImport: document.getElementById("btnImport"),

  btnExport: document.getElementById("btnExport"),
  exportModal: document.getElementById("exportModal"),
  btnCloseExport: document.getElementById("btnCloseExport"),
  exportOut: document.getElementById("exportOut"),
  btnCopy: document.getElementById("btnCopy"),
  btnDownloadJson: document.getElementById("btnDownloadJson"),
  btnResetAll: document.getElementById("btnResetAll"),
};

function teamLabel(i){ return `Команда ${i+1}`; }
function teamName(i){ return state.captains[i]?.trim() ? state.captains[i].trim() : teamLabel(i); }
function totalPickedByTeam(i){ return state.history.filter(x=>x.teamIndex===i).length; }
function maxTotal(){ return state.maxPicks * TEAM_COUNT; }
function canPick(){ return state.started && !state.ended; }

function setStatus(text, kind){
  els.statusPill.textContent = text;
  const map = {
    ok: ["rgba(54,255,157,.35)", "rgba(54,255,157,.10)"],
    warn: ["rgba(255,212,59,.35)", "rgba(255,212,59,.10)"],
    bad: ["rgba(255,74,110,.35)", "rgba(255,74,110,.10)"],
    none: ["rgba(255,46,77,.35)", "rgba(255,46,77,.10)"],
  };
  const k = map[kind] || map.none;
  els.statusPill.style.borderColor = k[0];
  els.statusPill.style.background = k[1];
}

function buildCaptainInputs(){
  els.captainGrid.innerHTML = Array.from({length: TEAM_COUNT}, (_,i)=>`
    <div class="captain-card">
      <div class="captain-title">
        <div class="label">${teamLabel(i)}</div>
        <div class="tag ${i===state.turnIndex && state.started && !state.ended ? "red" : ""}">#${i+1}</div>
      </div>
      <input class="input" id="cap_${i}" placeholder="Имя капитана (ник в Discord)" value="${esc(state.captains[i] || "")}" />
      <div class="tiny">Оставь пустым → будет “${teamLabel(i)}”.</div>
    </div>
  `).join("");

  for(let i=0;i<TEAM_COUNT;i++){
    const inp = document.getElementById(`cap_${i}`);
    inp.addEventListener("input", ()=>{
      state.captains[i] = inp.value;
      renderTeams();
    });
  }
}

function validateCaptains(){
  // allow empty captains, but at least 1 non-empty is nice; not required
  return true;
}

function nextTurnAfterPick(){
  if(state.pickRule === "round_robin"){
    state.turnIndex = (state.turnIndex + 1) % TEAM_COUNT;
    return;
  }
  // snake: 1..8, 8..1, repeat (double pick at ends)
  if(state.snakeDir === 1){
    if(state.turnIndex === TEAM_COUNT - 1){
      state.snakeDir = -1; // stay on last -> double pick
    }else{
      state.turnIndex += 1;
    }
  }else{
    if(state.turnIndex === 0){
      state.snakeDir = 1; // stay on first -> double pick
    }else{
      state.turnIndex -= 1;
    }
  }
}

function startDraft(){
  state.pickRule = els.pickRule.value;
  state.maxPicks = Math.max(1, Number(els.maxPicks.value || 5));
  if(!validateCaptains()){
    setStatus("Заполни имена капитанов", "warn");
    return;
  }
  state.started = true;
  state.ended = false;
  state.turnIndex = 0;
  state.snakeDir = 1;
  setStatus("Драфт идёт", "ok");
  render();
}

function pickPlayer(idx){
  if(!canPick()) return;
  if(state.picked.has(idx)) return;

  const t = state.turnIndex;
  if(totalPickedByTeam(t) >= state.maxPicks) return;

  state.picked.add(idx);
  state.history.push({ teamIndex: t, playerIndex: idx });

  if(state.history.length >= maxTotal()){
    state.ended = true;
    setStatus("Драфт завершён", "warn");
  }else{
    nextTurnAfterPick();
  }
  render();
}

function undo(){
  if(!state.history.length) return;
  const last = state.history.pop();
  state.picked.delete(last.playerIndex);
  state.ended = false;

  if(!state.history.length){
    state.turnIndex = 0;
    state.snakeDir = 1;
  }else{
    // Recompute turnIndex by simulating from start (simple & safe)
    const rule = state.pickRule;
    const picks = state.history.slice();
    state.turnIndex = 0;
    state.snakeDir = 1;
    for(let i=0;i<picks.length;i++){
      nextTurnAfterPick();
    }
  }
  render();
}

function resetAll(){
  state.started=false;
  state.ended=false;
  state.turnIndex=0;
  state.snakeDir=1;
  state.history=[];
  state.picked=new Set();
  setStatus("Не начато", "none");
  buildCaptainInputs();
  render();
}

function hydrateFilters(){
  const mainRoles = uniq(PLAYERS.map(p=>p.main_role_raw));
  const offRoles = uniq(PLAYERS.map(p=>p.off_role_raw));
  const elos = uniq(PLAYERS.map(p=>p.peak_elo_raw));

  els.fMainRole.innerHTML = '<option value="">Основная роль: все</option>' + mainRoles.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join("");
  els.fOffRole.innerHTML = '<option value="">Вторая роль: все</option>' + offRoles.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join("");
  els.fElo.innerHTML = '<option value="">Пик эло: все</option>' + elos.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join("");
}

function matchPlayer(p){
  if(state.fMainRole && p.main_role_raw !== state.fMainRole) return false;
  if(state.fOffRole && p.off_role_raw !== state.fOffRole) return false;
  if(state.fElo && p.peak_elo_raw !== state.fElo) return false;
  const q = norm(state.q);
  if(!q) return true;
  const hay = [p.discord_name,p.main_role_raw,p.off_role_raw,p.peak_elo_raw,p.main_role_char,p.off_role_char].map(norm).join(" | ");
  return hay.includes(q);
}

function sortPlayers(list){
  const s = state.sort;
  const arr = list.slice();
  if(s === "name") arr.sort((a,b)=> norm(a.discord_name).localeCompare(norm(b.discord_name)));
  else if(s === "role") arr.sort((a,b)=> norm(a.main_role_raw).localeCompare(norm(b.main_role_raw)) || norm(a.discord_name).localeCompare(norm(b.discord_name)));
  else if(s === "elo") arr.sort((a,b)=> eloKey(a.peak_elo_raw)-eloKey(b.peak_elo_raw) || norm(a.discord_name).localeCompare(norm(b.discord_name)));
  return arr;
}

function playerCard(p, idx){
  const picked = state.picked.has(idx);
  const t = state.turnIndex;
  const disabled = !canPick() || picked || (totalPickedByTeam(t) >= state.maxPicks);

  const btnText = !state.started ? "Начать драфт" : picked ? "Выбран" : `Пик за Команду ${t+1}`;

  return `
  <div class="player ${picked ? "picked" : ""}">
    <div class="player-inner">
      <div class="player-top">
        <div class="player-name">${esc(p.discord_name)}</div>
        <div class="badges">
          <div class="badge red">${esc(p.main_role_raw || "-")}</div>
          <div class="badge dim">${esc(p.off_role_raw || "-")}</div>
          <div class="badge">${esc(p.peak_elo_raw || "-")}</div>
        </div>
      </div>

      <div class="player-mid">
        <div class="field"><div class="k">АККАУНТ LOL</div><div class="v">${p.lol_acc ? `<a href="${esc(p.lol_acc)}" target="_blank" rel="noreferrer">LeagueOfGraphs</a>` : "-"}</div></div>
        <div class="field"><div class="k">МЕЙН ЧЕМПЫ</div><div class="v">${esc(p.main_role_char || "-")}</div></div>
        <div class="field"><div class="k">ОФФ ЧЕМПЫ</div><div class="v">${esc(p.off_role_char || "-")}</div></div>
      </div>

      <div class="player-actions">
        <button class="btn primary" ${disabled ? "disabled" : ""} data-pick="${idx}">${esc(btnText)}</button>
      </div>
    </div>
  </div>`;
}

function renderTeams(){
  const teamsHtml = Array.from({length: TEAM_COUNT}, (_,i)=>{
    const picks = state.history.filter(x=>x.teamIndex===i).map(x=>PLAYERS[x.playerIndex]);
    return `
      <div class="team ${state.started && !state.ended && state.turnIndex===i ? "active" : ""}">
        <div class="team-head">
          <div class="team-name">${esc(teamName(i))}</div>
          <div class="team-meta">${picks.length} / ${state.maxPicks} пиков</div>
        </div>
        <div class="team-list">
          ${picks.map((p,idx)=>`
            <div class="pick">
              <div class="left">
                <div class="nick">${idx+1}. ${esc(p.discord_name)}</div>
                <div class="mini">${esc(p.main_role_raw||"-")}/${esc(p.off_role_raw||"-")} • ${esc(p.peak_elo_raw||"-")}</div>
              </div>
              <div class="right">
                <span class="pill">${esc(p.main_role_raw||"-")}</span>
                <span class="pill">${esc(p.peak_elo_raw||"-")}</span>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }).join("");

  els.teamsWrap.innerHTML = teamsHtml;

  els.turnPill.textContent = state.started ? `Ход: Команда ${state.turnIndex+1} (${teamName(state.turnIndex)})` : "Ход: —";
  els.countPill.textContent = `${state.history.length} / ${maxTotal()}`;

  // update captain tags highlighting
  buildCaptainInputs();
}

function render(){
  if(!state.started) setStatus("Не начато", "none");
  else if(state.ended) setStatus("Драфт завершён", "warn");
  else setStatus("Драфт идёт", "ok");

  state.q = els.q.value;
  state.sort = els.sort.value;
  state.fMainRole = els.fMainRole.value;
  state.fOffRole = els.fOffRole.value;
  state.fElo = els.fElo.value;

  const filtered = PLAYERS.map((p,idx)=>({p,idx})).filter(x=>matchPlayer(x.p));
  const sortedPlayers = sortPlayers(filtered.map(x=>x.p));
  const sorted = sortedPlayers.map(p => ({p, idx: PLAYERS.indexOf(p)}));

  els.players.innerHTML = sorted.map(x => playerCard(x.p, x.idx)).join("");
  Array.from(document.querySelectorAll("[data-pick]")).forEach(btn => {
    btn.addEventListener("click", () => pickPlayer(Number(btn.getAttribute("data-pick"))));
  });

  renderTeams();
}

function openImport(){ els.csvInput.value=""; els.importModal.classList.remove("hidden"); }
function closeImport(){ els.importModal.classList.add("hidden"); }
function doImport(){
  const txt = els.csvInput.value.trim();
  if(!txt){ closeImport(); return; }
  const rows = parseCsv(txt);
  const needed = ["discord_name","main_role_raw","off_role_raw","peak_elo_raw","lol_acc","main_role_char","off_role_char"];
  const ok = rows.length && needed.every(k => Object.prototype.hasOwnProperty.call(rows[0], k));
  if(!ok){ alert("Неверный заголовок CSV. Проверь названия колонок."); return; }

  PLAYERS.length = 0;
  rows.forEach(r => PLAYERS.push({
    discord_name: r.discord_name,
    main_role_raw: r.main_role_raw,
    off_role_raw: r.off_role_raw,
    peak_elo_raw: r.peak_elo_raw,
    lol_acc: r.lol_acc,
    main_role_char: r.main_role_char,
    off_role_char: r.off_role_char
  }));

  hydrateFilters();
  // keep captains, reset draft picks
  state.started=false; state.ended=false; state.turnIndex=0; state.snakeDir=1; state.history=[]; state.picked=new Set();
  render();
  closeImport();
}

function openExport(){
  const lines=[];
  lines.push("Результаты BADDIE Draft");
  lines.push(`Команд: ${TEAM_COUNT} • Правило: ${state.pickRule} • Пиков на команду: ${state.maxPicks}`);
  lines.push("");

  for(let i=0;i<TEAM_COUNT;i++){
    const picks = state.history.filter(x=>x.teamIndex===i).map(x=>PLAYERS[x.playerIndex]);
    lines.push(`${teamLabel(i)} — ${teamName(i)}`);
    if(!picks.length) lines.push("  (пиков нет)");
    else lines.push(...picks.map((p,idx)=>`  ${idx+1}. ${p.discord_name} (${p.main_role_raw}/${p.off_role_raw}) • ${p.peak_elo_raw}`));
    lines.push("");
  }

  lines.push(`Прогресс: ${state.history.length}/${maxTotal()} • Ход: Команда ${state.turnIndex+1}`);
  els.exportOut.value = lines.join("\n");
  els.exportModal.classList.remove("hidden");
}
function closeExport(){ els.exportModal.classList.add("hidden"); }
function copyExport(){ els.exportOut.select(); document.execCommand("copy"); }
function downloadJson(){
  const payload = {
    teams: Array.from({length: TEAM_COUNT}, (_,i)=>({ index:i+1, name: teamName(i) })),
    rule: state.pickRule,
    maxPicksEach: state.maxPicks,
    picks: state.history.map(x => ({ teamIndex: x.teamIndex+1, teamName: teamName(x.teamIndex), player: PLAYERS[x.playerIndex] }))
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "baddie-draft-result.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// events
els.btnStart.addEventListener("click", startDraft);
els.btnUndo.addEventListener("click", undo);
els.btnEnd.addEventListener("click", () => { state.ended=true; render(); });

els.q.addEventListener("input", render);
els.sort.addEventListener("change", render);
els.fMainRole.addEventListener("change", render);
els.fOffRole.addEventListener("change", render);
els.fElo.addEventListener("change", render);

els.btnClearFilters.addEventListener("click", () => {
  els.q.value=""; els.fMainRole.value=""; els.fOffRole.value=""; els.fElo.value="";
  render();
});

els.btnOpenImport.addEventListener("click", openImport);
els.btnCloseImport.addEventListener("click", closeImport);
els.importModal.addEventListener("click", (e)=>{ if(e.target===els.importModal) closeImport(); });
els.btnImport.addEventListener("click", doImport);

els.btnExport.addEventListener("click", openExport);
els.btnCloseExport.addEventListener("click", closeExport);
els.exportModal.addEventListener("click", (e)=>{ if(e.target===els.exportModal) closeExport(); });
els.btnCopy.addEventListener("click", copyExport);
els.btnDownloadJson.addEventListener("click", downloadJson);

els.btnResetAll.addEventListener("click", () => {
  if(confirm("Сбросить капитанов и пики?")){
    state.captains = Array.from({length: TEAM_COUNT}, ()=>"");
    resetAll();
  }
});

// init
buildCaptainInputs();
hydrateFilters();
render();
