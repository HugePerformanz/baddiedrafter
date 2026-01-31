const captains = ['Капитан А', 'Капитан Б'];

const allPlayers = [
  {
    discord_name: "это фреш бар",
    main_role_raw: "adc",
    off_role_raw: "mid",
    peak_elo_raw: "ПЛАТИНОИНД",
    lol_acc: "https://www.leagueofgraphs.com/summoner/ru/Shoot+Command+O7-2707",
    main_role_char: "Джин, Зери, Джинкс",
    off_role_char: "Мэл, Зед, Акали, Азир"
  },
  {
    discord_name: "Снэки",
    main_role_raw: "jungle",
    off_role_raw: "top",
    peak_elo_raw: "ЗОЛОТО",
    lol_acc: "https://www.leagueofgraphs.com/summoner/ru/SnakyLoL",
    main_role_char: "Вай, Грагас",
    off_role_char: "Орн, Гвен"
  }
  // Добавь больше игроков при необходимости
];

let teams = {};
let currentCaptainIndex = 0;

// UI команд
const teamsContainer = document.getElementById('teams');
captains.forEach(captain => {
  teams[captain] = [];
  const teamDiv = document.createElement('div');
  teamDiv.classList.add('team');
  teamDiv.id = `team-${captain}`;
  teamDiv.innerHTML = `<h3>${captain}</h3><ul id="list-${captain}" class="player-list"></ul>`;
  teamsContainer.appendChild(teamDiv);
});

function updateCurrentCaptain() {
  document.getElementById('currentCaptain').textContent = captains[currentCaptainIndex];
}

function renderPlayerPool() {
  const pool = document.getElementById('playerPool');
  pool.innerHTML = '';
  allPlayers.forEach((player, index) => {
    const li = document.createElement('li');
    li.classList.add('player-card');

    li.innerHTML = `
      <h4>${player.discord_name}</h4>
      <p><strong>Роль:</strong> ${player.main_role_raw}</p>
      <p><strong>Чемпионы:</strong> ${player.main_role_char}</p>
      <p><strong>Оффроль:</strong> ${player.off_role_raw}</p>
      <p><strong>Чемпионы:</strong> ${player.off_role_char}</p>
      <p><strong>Ранг:</strong> ${player.peak_elo_raw}</p>
      <p><a href="${player.lol_acc}" target="_blank">👤 Профиль</a></p>
      <button onclick="pickPlayer(${index})">Выбрать</button>
    `;
    pool.appendChild(li);
  });
}

window.pickPlayer = function(index) {
  const player = allPlayers.splice(index, 1)[0];
  const captain = captains[currentCaptainIndex];
  teams[captain].push(player);

  const list = document.getElementById(`list-${captain}`);
  const li = document.createElement('li');
  li.textContent = player.discord_name;
  list.appendChild(li);

  currentCaptainIndex = (currentCaptainIndex + 1) % captains.length;
  updateCurrentCaptain();
  renderPlayerPool();
};

updateCurrentCaptain();
renderPlayerPool();
