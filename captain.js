// Captain View (view-only): browse players, see teams, open details.
// Sync via BroadcastChannel + localStorage (same browser).

const bus = createBus();
let state = loadState();

const els = {
  statusPill: document.getElementById("statusPill"),
  turnPill: document.getElementById("turnPill"),
  countPill: document.getElementById("countPill"),
  q: document.getElementById("q"),
  sort: document.getElementById("sort"),
  fMainRole: document.getElementById("fMainRole"),
  fElo: document.getElementById("fElo"),
  btnClearFilters: document.getElementById("btnClearFilters"),
  players: document.getElementById("players"),
  teamsWrap: document.getElementById("teamsWrap"),
  btnOpenHost: document.getElementById("btnOpenHost"),
  btnReconnect: document.getElementById("btnReconnect"),
  detailsModal: document.getElementById("detailsModal"),
  detailsTitle: document.getElementById("detailsTitle"),
  detailsBody: document.getElementById("detailsBody"),
  btnCloseDetails: document.getElementById("btnCloseDetails"),
};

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

function viewOnlyCardHTML(state, player, idx, picked){
  const isPicked = picked.has(idx);
  const serverBadge = player.server ? `<div class="badge">${esc(player.server)}</div>` : "";
  return `
  <div class="player ${isPicked ? "picked" : ""}">
    <div class="player-inner">
      <div class="player-top">
        <div class="player-name">${esc(player.discord_name || "-")}</div>
        <div class="badges">
          <div class="badge red">${esc(player.main_role_raw || "-")}</div>
          <div class="badge rank">${rankBadgeHTML(player.peak_elo_raw)}</div>
          ${serverBadge}
        </div>
      </div>
      <div class="player-actions">
        <button class="btn" data-details="${idx}">Детали</button>
        <button class="btn" disabled>${isPicked ? "Выбран" : "Только просмотр"}</button>
      </div>
    </div>
  </div>`;
}

function renderPlayers(){
  const picked = pickedSet(state);
  const filtered = state.players.map((p,idx)=>({p,idx})).filter(x=>matchPlayer(x.p));
  const sortedPlayers = sortPlayers(filtered.map(x=>x.p));
  const sorted = sortedPlayers.map(p => ({p, idx: state.players.indexOf(p)}));

  els.players.innerHTML = sorted.map(x => viewOnlyCardHTML(state, x.p, x.idx, picked)).join("");

  document.querySelectorAll("[data-details]").forEach(btn=>{
    btn.addEventListener("click", ()=> openDetails(Number(btn.getAttribute("data-details"))));
  });
  bindRankClicks();
}

function renderTeams(){
  els.teamsWrap.innerHTML = Array.from({length: TEAM_COUNT}, (_,i)=>{
    const picks = state.history.filter(x=>x.teamIndex===i).map(x=>state.players[x.playerIndex]);
    const active = state.started && !state.ended && state.turnIndex===i;
    return `
      <div class="team ${active ? "active" : ""}">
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

function renderStatus(){
  if(!state.started) setStatus("Ожидание хоста…", "none");
  else if(state.ended) setStatus("Драфт завершён", "warn");
  else setStatus("Драфт идёт", "ok");
}

function updateHostLink(){
  if(!els.btnOpenHost) return;
  const room = (window.DraftRoom && window.DraftRoom.roomId) ? window.DraftRoom.roomId : "default";
  els.btnOpenHost.href = `index.html?room=${encodeURIComponent(room)}`;
}

function render(){
  renderStatus();
  renderPlayers();
  bindRankClicks();
  renderTeams();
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
els.q.addEventListener("input", renderPlayers);
els.sort.addEventListener("change", renderPlayers);
els.fMainRole.addEventListener("change", renderPlayers);
els.fElo.addEventListener("change", renderPlayers);
els.btnClearFilters.addEventListener("click", ()=>{ els.q.value=""; els.fMainRole.value=""; els.fElo.value=""; renderPlayers(); });
els.btnReconnect.addEventListener("click", ()=>{ state = loadState(); hydrateFilters(); render(); });

els.btnCloseDetails.addEventListener("click", closeDetails);
els.detailsModal.addEventListener("click", (e)=>{ if(e.target===els.detailsModal) closeDetails(); });

subscribe(bus, (s)=>{
  if(!s || typeof s !== "object") return;
  state = s;
  hydrateFilters();
  render();
});

updateHostLink();
hydrateFilters();
render();
