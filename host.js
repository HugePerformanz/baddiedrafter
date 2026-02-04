// Host logic
const bus = createBus();
let state = loadState();
const hostKeyParam = new URLSearchParams(window.location.search).get("hostKey") || "";
const isHost = !!hostKeyParam || !!(window.DraftRoom && window.DraftRoom.isHost);


const els = {
  pickRule: document.getElementById("pickRule"),
  maxPicks: document.getElementById("maxPicks"),
  btnStart: document.getElementById("btnStart"),
  btnUndo: document.getElementById("btnUndo"),
  btnEnd: document.getElementById("btnEnd"),
  statusPill: document.getElementById("statusPill"),
  q: document.getElementById("q"),
  sort: document.getElementById("sort"),
  fMainRole: document.getElementById("fMainRole"),
  fElo: document.getElementById("fElo"),
  btnClearFilters: document.getElementById("btnClearFilters"),
  players: document.getElementById("players"),
  teamsWrap: document.getElementById("teamsWrap"),
  teamNamesWrap: document.getElementById("teamNamesWrap"),
  btnSaveTeamNames: document.getElementById("btnSaveTeamNames"),
  swapTeamA: document.getElementById("swapTeamA"),
  swapPlayerA: document.getElementById("swapPlayerA"),
  swapTeamB: document.getElementById("swapTeamB"),
  swapPlayerB: document.getElementById("swapPlayerB"),
  btnSwapPlayers: document.getElementById("btnSwapPlayers"),
  turnPill: document.getElementById("turnPill"),
  countPill: document.getElementById("countPill"),
  btnCopyCaptainLink: document.getElementById("btnCopyCaptainLink"),
  btnOpenBracket: document.getElementById("btnOpenBracket"),
  btnOpenRandomizer: document.getElementById("btnOpenRandomizer"),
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
  detailsModal: document.getElementById("detailsModal"),
  detailsTitle: document.getElementById("detailsTitle"),
  detailsBody: document.getElementById("detailsBody"),
  btnCloseDetails: document.getElementById("btnCloseDetails"),
  btnSaveBracket: document.getElementById("btnSaveBracket"),
  bracketSaveHint: document.getElementById("bracketSaveHint"),
};

function buildFinalTeams(){
  return Array.from({length: TEAM_COUNT}, (_, teamIndex)=>{
    const picks = state.history
      .filter((x)=>x.teamIndex === teamIndex)
      .map((x)=>({
        playerIndex: x.playerIndex,
        discord_name: state.players[x.playerIndex]?.discord_name || "",
        main_role_raw: state.players[x.playerIndex]?.main_role_raw || "",
        peak_elo_raw: state.players[x.playerIndex]?.peak_elo_raw || "",
      }));
    return {
      teamIndex: teamIndex + 1,
      teamName: teamName(state, teamIndex),
      picks,
    };
  });
}

function publishState(){
  state.finalTeams = buildFinalTeams();
  publish(bus, state);
}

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

function hydrateFilters(){
  const mainRoles = uniq(state.players.map(p=>p.main_role_raw));
  const elos = uniq(state.players.map(p=>p.peak_elo_raw));
  els.fMainRole.innerHTML = '<option value="">Основная роль: все</option>' + mainRoles.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join("");
  els.fElo.innerHTML = '<option value="">Пик эло: все</option>' + elos.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join("");
}

function matchPlayer(p){
  const q = norm(els.q.value);
  const fRole = els.fMainRole.value;
  const fElo = els.fElo.value;
  if(fRole && (p.main_role_raw||"") !== fRole) return false;
  if(fElo && (p.peak_elo_raw||"") !== fElo) return false;
  if(!q) return true;
  const hay = [p.discord_name,p.main_role_raw,p.off_role_raw,p.peak_elo_raw,p.main_role_char,p.off_role_char].map(norm).join(" | ");
  return hay.includes(q);
}
function sortPlayers(list){
  const s = els.sort.value;
  const arr = list.slice();
  if(s === "name") arr.sort((a,b)=> norm(a.discord_name).localeCompare(norm(b.discord_name)));
  else if(s === "role") arr.sort((a,b)=> norm(a.main_role_raw).localeCompare(norm(b.main_role_raw)) || norm(a.discord_name).localeCompare(norm(b.discord_name)));
  else if(s === "elo") arr.sort((a,b)=> eloKey(a.peak_elo_raw)-eloKey(b.peak_elo_raw) || norm(a.discord_name).localeCompare(norm(b.discord_name)));
  return arr;
}

function openDetails(idx){
  const p = state.players[idx];
  if(!p) return;
  els.detailsTitle.textContent = `Детали игрока: ${p.discord_name || "-"}`;
  els.detailsBody.innerHTML = playerDetailsHTML(p);
  els.detailsModal.classList.remove("hidden");
}
function closeDetails(){ els.detailsModal.classList.add("hidden"); }

function renderPlayers(){
  const picked = pickedSet(state);
  const filtered = state.players.map((p,idx)=>({p,idx})).filter(x=>matchPlayer(x.p));
  const sortedPlayers = sortPlayers(filtered.map(x=>x.p));
  const sorted = sortedPlayers.map(p => ({p, idx: state.players.indexOf(p)}));

  els.players.innerHTML = sorted.map(x => compactPlayerCardHTML(
    state, x.p, x.idx,
    { pickedSet: picked, canPick: state.started && !state.ended, allowPick: isHost }
  )).join("");

  document.querySelectorAll("[data-pick]").forEach(btn=>{
    btn.addEventListener("click", ()=> doPick(Number(btn.getAttribute("data-pick"))));
  });
  document.querySelectorAll("[data-details]").forEach(btn=>{
    btn.addEventListener("click", ()=> openDetails(Number(btn.getAttribute("data-details"))));
  });
  bindRankClicks();
}

function renderTeams(){
  els.teamsWrap.innerHTML = Array.from({length: TEAM_COUNT}, (_,i)=>{
    const picks = state.history.filter(x=>x.teamIndex===i).map(x=>state.players[x.playerIndex]);
    return `
      <div class="team ${state.started && !state.ended && state.turnIndex===i ? "active" : ""}">
        <div class="team-head">
          <div class="team-name">${esc(teamName(state,i))}</div>
          <div class="team-meta">${picks.length} / ${state.maxPicks} picks</div>
        </div>
        <div class="team-list">
          ${picks.map((p,idx)=>`
            <div class="pick">
              <div class="left">
                <div class="nick">${idx+1}. ${esc(p.discord_name)}</div>
                <div class="mini">${esc(p.main_role_raw||"-")} • <span class="badge rank">${rankBadgeHTML(p.peak_elo_raw)}</span></div>
              </div>
            </div>
          `).join("")}
        </div>
      </div>`;
  }).join("");

  els.turnPill.textContent = state.started ? `Ход: Команда ${state.turnIndex+1} (${teamName(state,state.turnIndex)})` : "Ход: —";
  els.countPill.textContent = `${state.history.length} / ${maxTotal(state)}`;
  bindRankClicks();
}

function renderTeamNameEditor(){
  if(!els.teamNamesWrap) return;
  els.teamNamesWrap.innerHTML = Array.from({length: TEAM_COUNT}, (_,i)=>`
    <input
      class="input"
      type="text"
      data-team-name-index="${i}"
      value="${esc(state.captains[i] || "")}"
      placeholder="Команда ${i+1}"
    />
  `).join("");
}

function saveTeamNames(){
  if(!isHost) return;
  const next = state.captains.slice();
  document.querySelectorAll("[data-team-name-index]").forEach((input)=>{
    const idx = Number(input.getAttribute("data-team-name-index"));
    if(Number.isNaN(idx)) return;
    next[idx] = (input.value || "").trim();
  });
  state.captains = next;
  publishState();
  render();
}

function teamPickHistoryIndices(teamIdx){
  return state.history
    .map((x, historyIndex)=>({x, historyIndex}))
    .filter((r)=>r.x.teamIndex === teamIdx)
    .map((r)=>r.historyIndex);
}

function fillSwapTeamSelect(selectEl, selected){
  if(!selectEl) return;
  selectEl.innerHTML = Array.from({length: TEAM_COUNT}, (_,i)=>
    `<option value="${i}">${esc(teamName(state, i))}</option>`
  ).join("");
  selectEl.value = String(Math.min(TEAM_COUNT - 1, Math.max(0, Number(selected || 0))));
}

function fillSwapPlayerSelect(teamSelectEl, playerSelectEl, selectedHistoryIndex){
  if(!teamSelectEl || !playerSelectEl) return;
  const teamIdx = Number(teamSelectEl.value || 0);
  const indices = teamPickHistoryIndices(teamIdx);
  playerSelectEl.innerHTML = indices.length
    ? indices.map((historyIndex, order)=>{
      const player = state.players[state.history[historyIndex].playerIndex];
      const label = `${order + 1}. ${player?.discord_name || "—"}`;
      return `<option value="${historyIndex}">${esc(label)}</option>`;
    }).join("")
    : '<option value="">Нет игроков</option>';
  if(indices.length){
    const next = indices.includes(Number(selectedHistoryIndex)) ? Number(selectedHistoryIndex) : indices[0];
    playerSelectEl.value = String(next);
  }
}

function renderSwapControls(){
  if(!els.swapTeamA || !els.swapTeamB || !els.swapPlayerA || !els.swapPlayerB) return;
  const prevTeamA = els.swapTeamA.value;
  const prevTeamB = els.swapTeamB.value || "1";
  const prevPlayerA = els.swapPlayerA.value;
  const prevPlayerB = els.swapPlayerB.value;
  fillSwapTeamSelect(els.swapTeamA, prevTeamA || 0);
  fillSwapTeamSelect(els.swapTeamB, prevTeamB || 1);
  fillSwapPlayerSelect(els.swapTeamA, els.swapPlayerA, prevPlayerA);
  fillSwapPlayerSelect(els.swapTeamB, els.swapPlayerB, prevPlayerB);
}

function swapPlayers(){
  if(!isHost) return;
  const historyA = Number(els.swapPlayerA?.value);
  const historyB = Number(els.swapPlayerB?.value);
  if(Number.isNaN(historyA) || Number.isNaN(historyB)) return;
  if(historyA === historyB) return;
  const recA = state.history[historyA];
  const recB = state.history[historyB];
  if(!recA || !recB) return;
  const t = recA.teamIndex;
  recA.teamIndex = recB.teamIndex;
  recB.teamIndex = t;
  state.picked = state.history.map((x)=>x.playerIndex);
  publishState();
  render();
}

function renderStatus(){
  if(!state.started) setStatus("Не начато", "none");
  else if(state.ended) setStatus("Драфт завершён", "warn");
  else setStatus("Драфт идёт", "ok");
}
const BRACKET_STAGE_KEYS = [
  "qf_a_1","qf_a_2","qf_b_1","qf_b_2","qf_c_1","qf_c_2","qf_d_1","qf_d_2",
  "sf_left_1","sf_left_2","sf_right_1","sf_right_2",
  "final_1","final_2","winner",
  "aram_sf_a_1","aram_sf_a_2","aram_sf_b_1","aram_sf_b_2",
  "aram_final_1","aram_final_2","aram_winner"
];

function ensureBracketState(){
  if(!state.bracket || typeof state.bracket !== "object") state.bracket = {};
  BRACKET_STAGE_KEYS.forEach((k)=>{
    if(typeof state.bracket[k] !== "string") state.bracket[k] = "";
  });
}

function teamChoices(){
  return Array.from({length: TEAM_COUNT}, (_,i)=> teamName(state, i));
}

function fillBracketSelect(selectEl, selectedValue){
  const current = (selectedValue && selectedValue.trim()) ? selectedValue : "";
  const choices = teamChoices();
  const hasCurrent = current && choices.includes(current);
  const list = hasCurrent ? choices : (current ? [current, ...choices] : choices);
  selectEl.innerHTML = ['<option value="">—</option>', ...list.map((name)=>`<option value="${esc(name)}">${esc(name)}</option>`)].join("");
  selectEl.value = current;
}

function renderBracketControls(){
  ensureBracketState();
  const stageSelects = document.querySelectorAll("[data-bracket-key]");
  stageSelects.forEach((sel)=>{
    const key = sel.getAttribute("data-bracket-key") || "";
    fillBracketSelect(sel, state.bracket[key] || "");
  });
}

function saveBracketResults(){
  if(!isHost) return;
  ensureBracketState();
  document.querySelectorAll("[data-bracket-key]").forEach((sel)=>{
    const key = sel.getAttribute("data-bracket-key");
    if(key) state.bracket[key] = sel.value || "";
  });
  publishState();
  if(els.bracketSaveHint){
    els.bracketSaveHint.textContent = "Сохранено";
    setTimeout(()=>{
      if(els.bracketSaveHint) els.bracketSaveHint.textContent = "Не сохранено";
    }, 1200);
  }
}

function render(){
  ensureBracketState();
  els.pickRule.value = state.pickRule;
  els.maxPicks.value = state.maxPicks;
  renderStatus();
  renderPlayers();
  bindRankClicks();
  renderTeams();
  renderTeamNameEditor();
  renderSwapControls();
  renderBracketControls();
}

function startDraft(){
  if(!isHost) return;

  state.pickRule = els.pickRule.value;
  state.maxPicks = Math.max(1, Number(els.maxPicks.value || 5));
  state.started = true;
  state.ended = false;
  state.turnIndex = 0;
  state.snakeDir = 1;
  publishState();
  render();
}

function doPick(playerIndex){
  if(!isHost) return;

  if(!state.started || state.ended) return;
  const picked = pickedSet(state);
  if(picked.has(playerIndex)) return;
  if(totalPickedByTeam(state, state.turnIndex) >= state.maxPicks) return;

  picked.add(playerIndex);
  state.picked = Array.from(picked);
  state.history.push({teamIndex: state.turnIndex, playerIndex});

  if(state.history.length >= maxTotal(state)) state.ended = true;
  else nextTurnAfterPick(state);

  publishState();
  render();
}

function undo(){
  if(!isHost) return;

  if(!state.history.length) return;
  state.history.pop();
  state.picked = state.history.map(x=>x.playerIndex);
  state.turnIndex = 0; state.snakeDir = 1;
  for(let i=0;i<state.history.length;i++) nextTurnAfterPick(state);
  state.ended = false;
  publishState();
  render();
}
function endDraft(){
  if(!isHost) return;
  state.ended = true; publishState(); render();
}
function resetAll(){
  if(!isHost) return;

  if(!confirm("Сбросить драфт (пики), но оставить игроков?")) return;
  state.started = false; state.ended = false;
  state.turnIndex = 0; state.snakeDir = 1;
  state.history = []; state.picked = [];
  publishState(); render();
}

function openImport(){ els.csvInput.value=""; els.importModal.classList.remove("hidden"); }
function closeImport(){ els.importModal.classList.add("hidden"); }
function doImport(){
  if(!isHost) return;

  const txt = els.csvInput.value.trim();
  if(!txt){ closeImport(); return; }
  const rows = parseCsv(txt);
  const needed = ["discord_name","main_role_raw","off_role_raw","peak_elo_raw","lol_acc","main_role_char","off_role_char"];
  const ok = rows.length && needed.every(k => Object.prototype.hasOwnProperty.call(rows[0], k));
  if(!ok){ alert("Неверный заголовок CSV. Проверь названия колонок."); return; }
  state.players = rows.map(r=>({
    discord_name: r.discord_name,
    main_role_raw: r.main_role_raw,
    off_role_raw: r.off_role_raw,
    peak_elo_raw: r.peak_elo_raw,
    server: r.server || "",
    lol_acc: r.lol_acc,
    main_role_char: r.main_role_char,
    off_role_char: r.off_role_char,
  }));
  // reset draft
  state.started=false; state.ended=false; state.turnIndex=0; state.snakeDir=1; state.history=[]; state.picked=[];
  publishState();
  hydrateFilters();
  closeImport();
  render();
}

function openExport(){
  const lines=[];
  lines.push("Результаты BADDIE Draft");
  lines.push(`Команд: 8 • Правило: ${state.pickRule} • Пиков на команду: ${state.maxPicks}`);
  lines.push("");
  for(let i=0;i<TEAM_COUNT;i++){
    const picks = state.history.filter(x=>x.teamIndex===i).map(x=>state.players[x.playerIndex]);
    lines.push(`${teamLabel(i)} — ${teamName(state,i)}`);
    if(!picks.length) lines.push("  (пиков нет)");
    else lines.push(...picks.map((p,idx)=>`  ${idx+1}. ${p.discord_name} (${p.main_role_raw}) • ${p.peak_elo_raw}`));
    lines.push("");
  }
  els.exportOut.value = lines.join("\n");
  els.exportModal.classList.remove("hidden");
}
function closeExport(){ els.exportModal.classList.add("hidden"); }
function copyExport(){ els.exportOut.select(); document.execCommand("copy"); }
function downloadJson(){
  const payload = {
    teams: Array.from({length: TEAM_COUNT}, (_,i)=>({ index:i+1, name: teamName(state,i) })),
    rule: state.pickRule,
    maxPicksEach: state.maxPicks,
    picks: state.history.map(x => ({ teamIndex: x.teamIndex+1, teamName: teamName(state,x.teamIndex), player: state.players[x.playerIndex] }))
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "baddie-draft-result.json";
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function copyCaptainLink(){
  const room = (window.DraftRoom && window.DraftRoom.roomId) ? window.DraftRoom.roomId : "default";
  const base = window.location.origin + window.location.pathname.replace(/\/index\.html?$/,"/");
  const link = `${base}captain.html?room=${encodeURIComponent(room)}`;
  navigator.clipboard.writeText(link).then(()=>{
    els.btnCopyCaptainLink.textContent = "Скопировано!";
    setTimeout(()=>els.btnCopyCaptainLink.textContent="Скопировать ссылку капитана", 1200);
  }).catch(()=> alert("Не удалось скопировать. Открой captain.html вручную."));
}

function updateBracketLink(){
  if(!els.btnOpenBracket) return;
  const room = (window.DraftRoom && window.DraftRoom.roomId) ? window.DraftRoom.roomId : "default";
  els.btnOpenBracket.href = `bracket.html?room=${encodeURIComponent(room)}`;
  if(els.btnOpenRandomizer) els.btnOpenRandomizer.href = `randomizer.html?room=${encodeURIComponent(room)}`;
}


function bindRankClicks(){
  document.querySelectorAll('[data-rank]').forEach(el=>{
    el.addEventListener('click', ()=>{
      const key = el.getAttribute('data-rank') || "";
      // Toggle filter: if same is selected, clear
      if(els.fElo && els.fElo.value === key) els.fElo.value = "";
      else if(els.fElo){
        // fElo options are raw values, but we set to matching option if exists; fallback to key
        const opt = Array.from(els.fElo.options).find(o => norm(o.value) === norm(key));
        els.fElo.value = opt ? opt.value : key;
      }
      // also clear search to make it obvious
      // (comment out if you don't want)
      // els.q.value = "";
      renderPlayers();
    });
  });
}


// events
els.btnStart.addEventListener("click", startDraft);
els.btnUndo.addEventListener("click", undo);
els.btnEnd.addEventListener("click", endDraft);
els.btnResetAll.addEventListener("click", resetAll);
if(els.btnSaveTeamNames) els.btnSaveTeamNames.addEventListener("click", saveTeamNames);
if(els.btnSwapPlayers) els.btnSwapPlayers.addEventListener("click", swapPlayers);
if(els.swapTeamA) els.swapTeamA.addEventListener("change", ()=> fillSwapPlayerSelect(els.swapTeamA, els.swapPlayerA, ""));
if(els.swapTeamB) els.swapTeamB.addEventListener("change", ()=> fillSwapPlayerSelect(els.swapTeamB, els.swapPlayerB, ""));

els.q.addEventListener("input", renderPlayers);
els.sort.addEventListener("change", renderPlayers);
els.fMainRole.addEventListener("change", renderPlayers);
els.fElo.addEventListener("change", renderPlayers);
els.btnClearFilters.addEventListener("click", ()=>{ els.q.value=""; els.fMainRole.value=""; els.fElo.value=""; renderPlayers(); });

els.btnOpenImport.addEventListener("click", openImport);
els.btnCloseImport.addEventListener("click", closeImport);
els.importModal.addEventListener("click", (e)=>{ if(e.target===els.importModal) closeImport(); });
els.btnImport.addEventListener("click", doImport);

els.btnExport.addEventListener("click", openExport);
els.btnCloseExport.addEventListener("click", closeExport);
els.exportModal.addEventListener("click", (e)=>{ if(e.target===els.exportModal) closeExport(); });
els.btnCopy.addEventListener("click", copyExport);
els.btnDownloadJson.addEventListener("click", downloadJson);

els.btnCopyCaptainLink.addEventListener("click", copyCaptainLink);
if(els.btnSaveBracket) els.btnSaveBracket.addEventListener("click", saveBracketResults);
document.querySelectorAll("[data-bracket-key]").forEach((sel)=>{
  sel.addEventListener("change", ()=>{
    if(els.bracketSaveHint) els.bracketSaveHint.textContent = "Не сохранено";
  });
});

els.btnCloseDetails.addEventListener("click", closeDetails);
els.detailsModal.addEventListener("click", (e)=>{ if(e.target===els.detailsModal) closeDetails(); });


if(!isHost){
  // Disable host-only controls
  [els.btnStart, els.btnUndo, els.btnEnd, els.btnResetAll, els.btnOpenImport, els.btnExport, els.btnSaveBracket, els.btnSaveTeamNames, els.btnSwapPlayers].forEach(b=>{
    if(b) b.disabled = true;
  });
  setStatus("Ключ хоста не указан (только просмотр)", "warn");
}

subscribe(bus, (s)=>{
  if(!s || typeof s !== "object") return;
  state = s;
  hydrateFilters();
  render();
});

hydrateFilters();
updateBracketLink();
publishState();
render();





