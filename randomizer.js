(function () {
  const els = {
    values: document.getElementById("rndValues"),
    presetCaptains: document.getElementById("rndPresetCaptains"),
    presetTeams: document.getElementById("rndPresetTeams"),
    update: document.getElementById("rndUpdate"),
    spin: document.getElementById("rndSpin"),
    strike: document.getElementById("rndStrike"),
    count: document.getElementById("rndCount"),
    result: document.getElementById("rndResult"),
    list: document.getElementById("rndList"),
    canvas: document.getElementById("rndCanvas"),
    rotor: document.getElementById("rndRotor"),
  };

  const ctx = els.canvas.getContext("2d");
  const radius = els.canvas.width / 2 - 16;
  const center = els.canvas.width / 2;
  let entries = [];
  let disabled = new Set();
  let rotationDeg = 0;
  let spinning = false;
  let lastResult = "";

  function parseEntries(text) {
    return text
      .split(/\r?\n/g)
      .map((x) => x.trim())
      .filter(Boolean);
  }

  function presetCaptains() {
    els.values.value = Array.from({ length: 8 }, (_, i) => `Капитан ${i + 1}`).join("\n");
    refresh();
  }

  function presetTeams() {
    els.values.value = Array.from({ length: 8 }, (_, i) => `Команда ${i + 1}`).join("\n");
    refresh();
  }

  function segmentColor(i, n) {
    const t = i / Math.max(1, n - 1);
    const r = Math.round(255 - t * 65);
    const g = Math.round(58 - t * 26);
    const b = Math.round(98 - t * 38);
    return `rgb(${r},${g},${b})`;
  }

  function drawWheel() {
    const active = entries.filter((x) => !disabled.has(x));
    const n = active.length;
    ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);

    ctx.save();
    ctx.translate(center, center);

    ctx.beginPath();
    ctx.arc(0, 0, radius + 4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(8,10,20,.9)";
    ctx.fill();

    if (!n) {
      ctx.fillStyle = "rgba(255,255,255,.65)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 24px Segoe UI";
      ctx.fillText("Добавь варианты", 0, 0);
      ctx.restore();
      return;
    }

    const slice = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      const start = -Math.PI / 2 + i * slice;
      const end = start + slice;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = segmentColor(i, n);
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(16,18,34,.75)";
      ctx.stroke();

      const mid = start + slice / 2;
      ctx.save();
      ctx.rotate(mid);
      ctx.translate(radius * 0.67, 0);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 15px Segoe UI";
      const label = active[i].length > 18 ? `${active[i].slice(0, 17)}…` : active[i];
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(8,10,20,.95)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function normalizeDeg(x) {
    return ((x % 360) + 360) % 360;
  }

  function winnerByRotation(rot, n) {
    const slice = 360 / n;
    return Math.floor((360 - normalizeDeg(rot)) / slice) % n;
  }

  function spin() {
    const active = entries.filter((x) => !disabled.has(x));
    if (spinning || active.length < 2) return;
    spinning = true;
    els.spin.disabled = true;
    els.strike.disabled = true;

    const n = active.length;
    const targetIndex = Math.floor(Math.random() * n);
    const slice = 360 / n;
    const currentNorm = normalizeDeg(rotationDeg);
    const targetNorm = normalizeDeg(360 - (targetIndex + 0.5) * slice);
    const turns = 7 + Math.floor(Math.random() * 3);
    const delta = turns * 360 + normalizeDeg(targetNorm - currentNorm);
    rotationDeg += delta;

    els.rotor.style.transition = "transform 5.2s cubic-bezier(.16,.88,.2,1)";
    els.rotor.style.transform = `rotate(${rotationDeg}deg)`;

    setTimeout(() => {
      const idx = winnerByRotation(rotationDeg, n);
      lastResult = active[idx] || "";
      els.result.textContent = `Результат: ${lastResult || "—"}`;
      spinning = false;
      els.spin.disabled = false;
      els.strike.disabled = !lastResult || disabled.has(lastResult);
      els.rotor.style.transition = "";
    }, 5250);
  }

  function renderList() {
    els.list.innerHTML = entries
      .map((name) => {
        const off = disabled.has(name);
        return `<button class="ghost rnd-list-item ${off ? "off" : ""}" data-rnd-item="${name.replaceAll('"', "&quot;")}">${name}</button>`;
      })
      .join("");
    els.list.querySelectorAll("[data-rnd-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.getAttribute("data-rnd-item") || "";
        if (!name) return;
        if (disabled.has(name)) disabled.delete(name);
        else disabled.add(name);
        if (lastResult === name) els.strike.disabled = disabled.has(name);
        drawWheel();
        updateCounts();
        renderList();
      });
    });
  }

  function strikeLast() {
    if (!lastResult) return;
    disabled.add(lastResult);
    els.strike.disabled = true;
    drawWheel();
    updateCounts();
    renderList();
  }

  function updateCounts() {
    const active = entries.filter((x) => !disabled.has(x)).length;
    els.count.textContent = `Вариантов: ${entries.length} (в игре: ${active})`;
  }

  function refresh() {
    entries = parseEntries(els.values.value);
    disabled = new Set(Array.from(disabled).filter((x) => entries.includes(x)));
    lastResult = "";
    els.strike.disabled = true;
    updateCounts();
    drawWheel();
    renderList();
    if (!entries.length) els.result.textContent = "Результат: —";
  }

  els.presetCaptains.addEventListener("click", presetCaptains);
  els.presetTeams.addEventListener("click", presetTeams);
  els.update.addEventListener("click", refresh);
  els.spin.addEventListener("click", spin);
  els.strike.addEventListener("click", strikeLast);

  els.values.value = Array.from({ length: 8 }, (_, i) => `Капитан ${i + 1}`).join("\n");
  refresh();
})();
