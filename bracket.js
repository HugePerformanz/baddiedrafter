const bus = createBus();
let state = loadState();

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

function renderBracket(){
  ensureBracketState();
  document.querySelectorAll("[data-bracket-slot]").forEach((el)=>{
    const key = el.getAttribute("data-bracket-slot") || "";
    el.textContent = state.bracket[key] && state.bracket[key].trim() ? state.bracket[key] : "—";
  });
}

function updateBackLink(){
  const back = document.querySelector('a[href="index.html"]');
  if(!back) return;
  const room = (window.DraftRoom && window.DraftRoom.roomId) ? window.DraftRoom.roomId : "default";
  back.href = `index.html?room=${encodeURIComponent(room)}`;
}

subscribe(bus, (s)=>{
  if(!state.updatedAt || (s.updatedAt && s.updatedAt >= state.updatedAt)){
    state = s;
    renderBracket();
  }
});

updateBackLink();
renderBracket();
