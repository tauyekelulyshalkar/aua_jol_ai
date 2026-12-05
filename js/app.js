(function () {
  const HISTORY_KEY = "aua_jol_kzo_history_v6";
  const LANG_KEY = "aua_jol_kzo_lang_v3";

  const state = {
    page: "overview",
    language: "kz",
    activeTab: "wind", // wind | emergency (NO sewage!)
    viewModeAfter: true,
    params: { ...window.AUA_DATA.SCENARIO_PRESETS[0].params },
    blockedEdgeIds: [],
    history: [],
    activeSimulation: null,
    aiReport: null,
    compareRunAId: "",
    compareRunBId: "",
    isGeneratingAi: false,
    basemap: "street",
    locks: { overviewMap: false, simMap: false, sim3D: false },
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function seedHistory() {
    const rBad = window.AUA_SIM.runFullSimulation(window.AUA_DATA.SCENARIO_PRESETS[0].params, [], state.language);
    rBad.id = "sim-seed-wall90";
    rBad.createdAt = new Date(Date.now() - 3600000 * 2).toISOString();

    const rGood = window.AUA_SIM.runFullSimulation(window.AUA_DATA.SCENARIO_PRESETS[1].params, [], state.language);
    rGood.id = "sim-seed-optimal";
    rGood.createdAt = new Date(Date.now() - 1800000).toISOString();

    return [rGood, rBad];
  }

  function persistHistory() {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history.slice(0, 18))); } catch {}
  }

  function hydrate() {
    try {
      const l = localStorage.getItem(LANG_KEY);
      if (l === "kz" || l === "ru" || l === "en") state.language = l;
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (Array.isArray(p) && p.length > 0) state.history = p;
      }
    } catch {}
    if (state.history.length === 0) state.history = seedHistory();
    state.activeSimulation = state.history[0];
    state.params = { ...state.activeSimulation.parameters };
    state.blockedEdgeIds = [...(state.activeSimulation.blockedEdgeIds || [])];
    state.compareRunAId = state.history[0]?.id || "";
    state.compareRunBId = state.history[1]?.id || state.history[0]?.id || "";
    state.aiReport = window.AUA_SIM.generateDeterministicReport(state.activeSimulation, state.language);

    if (window.AUA_SERVICES.isSupabaseActive()) {
      window.AUA_SERVICES.fetchSimulationsFromSupabase().then((remote) => {
        if (remote && remote.length > 0) {
          state.history = remote;
          state.activeSimulation = remote[0];
          state.params = { ...remote[0].parameters };
          state.blockedEdgeIds = [...(remote[0].blockedEdgeIds || [])];
          state.compareRunAId = remote[0]?.id || "";
          state.compareRunBId = remote[1]?.id || remote[0]?.id || "";
          state.aiReport = window.AUA_SIM.generateDeterministicReport(state.activeSimulation, state.language);
          renderAll();
        }
      });
    }
  }

  function setDrawerOpen(open) {
    const mm = $("mobile-menu");
    if (mm) mm.classList.toggle("open", open);
  }

  function applyLockUI() {
    const toggle = (key, ovId, btnId, fn) => {
      const u = state.locks[key];
      if ($(ovId)) $(ovId).style.display = u ? "none" : "flex";
      if ($(btnId)) $(btnId).style.display = u ? "inline-flex" : "none";
      if (fn) fn(u);
    };
    toggle("overviewMap", "lock-overview-map", "btn-relock-overview-map", (u) => window.AUA_VISUALS.setMapInteractive("overview-map", u));
    toggle("simMap", "lock-sim-map", "btn-relock-sim-map", (u) => window.AUA_VISUALS.setMapInteractive("simulator-map", u));
    toggle("sim3D", "lock-sim-3d", "btn-relock-sim-3d", (u) => window.AUA_VISUALS.setThreeInteractive(u));
  }

  function applyTranslations() {
    const t = window.AUA_I18N[state.language];
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const keys = el.getAttribute("data-i18n").split(".");
      let val = t;
      for (const k of keys) val = val ? val[k] : undefined;
      if (typeof val === "string") el.textContent = val;
    });
    document.querySelectorAll("[data-lang-btn]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-lang-btn") === state.language);
    });
    const sb = window.AUA_SERVICES.isSupabaseActive();
    if ($("sidebar-storage-status")) $("sidebar-storage-status").textContent = sb ? t.storage.supabase : t.storage.local;
  }

  function switchPage(pageName) {
    state.page = pageName;
    state.locks.overviewMap = false;
    state.locks.simMap = false;
    state.locks.sim3D = false;

    document.querySelectorAll(".app-page").forEach((s) => s.classList.toggle("active", s.id === `page-${pageName}`));
    document.querySelectorAll("[data-nav-page]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-nav-page") === pageName));
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderAll();
    window.AUA_VISUALS.invalidateAllMaps();
    if (pageName === "overview" && window.AUA_SNOW) setTimeout(() => window.AUA_SNOW.resize(), 60);
  }

  // =========================================================================
  // PAGE 1: CITY OVERVIEW
  // =========================================================================
  function renderOverview() {
    const t = window.AUA_I18N[state.language];
    const sim = state.activeSimulation;
    const tempStr = sim.wind.tempDeltaC > 0 ? `+${sim.wind.tempDeltaC}°C` : `${sim.wind.tempDeltaC}°C`;

    const kpis = [
      { label: t.overview.kpiSafety, val: `${sim.wind.weightedAll3Score}%`, sub: t.risk[sim.wind.riskLevel] },
      { label: t.overview.kpiTemp, val: tempStr, sub: `${sim.wind.steadyBreezeMs} m/s` },
      { label: t.overview.kpiStorm, val: `${sim.wind.stormShieldScore}%`, sub: `${sim.wind.stormCourtyardSpeedMs} m/s` },
      {
        label: t.overview.kpiEmergency,
        val: `${sim.emergency.omcRoute.distanceKm} / ${sim.emergency.fireRoute.distanceKm} ${t.common.km}`,
        sub: `${sim.emergency.omcRoute.etaMinutes} / ${sim.emergency.fireRoute.etaMinutes} ${t.common.min}`,
      },
    ];

    $("overview-kpi-grid").innerHTML = kpis
      .map(
        (k) => `
      <div class="studio-card p-5 flex flex-col justify-between gap-3">
        <span class="text-xs text-slate-400 font-medium">${esc(k.label)}</span>
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-2xl font-semibold text-white tracking-tight">${esc(k.val)}</span>
          <span class="text-xs text-slate-400 truncate">${esc(k.sub)}</span>
        </div>
      </div>`
      )
      .join("");

    $("overview-map-meta").textContent = `${sim.parameters.name} · ${sim.overallSafetyScore}/100`;

    $("overview-zones-grid").innerHTML = window.AUA_DATA.PARCEL_ZONES.map((z) => {
      const sel = z.id === state.params.parcelId;
      return `
      <div class="studio-subcard p-3.5 flex flex-col justify-between gap-3 ${sel ? "border-sky-400/50" : ""}">
        <div>
          <div class="text-[11px] text-slate-500 mb-1">${esc(z.district[state.language])}</div>
          <div class="text-sm font-medium text-slate-100">${esc(z.name[state.language])}</div>
        </div>
        <button type="button" data-jump-parcel="${z.id}" class="btn-secondary w-full py-1.5 text-xs">
          ${esc(t.overview.selectZoneBtn)} →
        </button>
      </div>`;
    }).join("");

    document.querySelectorAll("[data-jump-parcel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectParcel(btn.getAttribute("data-jump-parcel"));
        switchPage("simulator");
      });
    });

    if (state.page === "overview") {
      window.AUA_VISUALS.renderMapLayers("overview-map", {
        language: state.language,
        mode: "overview",
        selectedParcelId: state.params.parcelId,
        buildingParams: sim.parameters,
        windResult: sim.wind,
        emergencyResult: sim.emergency,
        showProposedBuilding: true,
        onSelectParcel: (pid) => { selectParcel(pid); renderOverview(); },
      });
      window.AUA_VISUALS.renderTrendChart("overview-trend-chart", state.history, state.language);
      window.AUA_VISUALS.renderThreeWindsChart("overview-winds-chart", sim, state.language);
      window.AUA_VISUALS.setBasemapMode(state.basemap);
      applyLockUI();
    }
  }

  // =========================================================================
  // PAGE 2: SIMULATOR (Auto 3 Winds + AI Optimal Angle + OMC & Fire)
  // =========================================================================
  function syncSimInputs() {
    const t = window.AUA_I18N[state.language];
    $("sim-preset").innerHTML =
      `<option value="" disabled selected>— ${esc(t.simulator.presetLabel)} —</option>` +
      window.AUA_DATA.SCENARIO_PRESETS.map((p) => `<option value="${p.id}">${esc(p.label[state.language])}</option>`).join("");

    $("sim-parcel").innerHTML = window.AUA_DATA.PARCEL_ZONES.map(
      (z) => `<option value="${z.id}" ${z.id === state.params.parcelId ? "selected" : ""}>${esc(z.name[state.language])}</option>`
    ).join("");

    $("sim-wind-mode").innerHTML = ["auto", "ne", "e", "nw"]
      .map((m) => `<option value="${m}" ${m === (state.params.windMode || "auto") ? "selected" : ""}>${esc(t.winds[m])}</option>`)
      .join("");

    $("sim-name").value = state.params.name;
    $("sim-floors").value = state.params.floors;
    $("sim-rotation").value = state.params.rotation;
    $("sim-width").value = state.params.width;
    $("sim-length").value = state.params.length;
    $("sim-height").value = state.params.height;
    updateReadouts();
  }

  function updateReadouts() {
    const t = window.AUA_I18N[state.language];
    const p = state.params;
    $("val-floors").textContent = `${p.floors} ${t.common.floors}`;
    $("val-rotation").textContent = `${p.rotation}°`;
    $("val-width").textContent = `${p.width} ${t.common.meters}`;
    $("val-length").textContent = `${p.length} ${t.common.meters}`;
    $("val-height").textContent = `${p.height} ${t.common.meters}`;
    $("sim-3d-dims").textContent = `${p.width}×${p.length}×${p.height}m · ${p.rotation}°`;
  }

  function renderSimulator() {
    const t = window.AUA_I18N[state.language];
    const sim = state.activeSimulation;
    const w = sim.wind;
    const em = sim.emergency;
    syncSimInputs();

    $("btn-mode-before").className = !state.viewModeAfter ? "lang-btn active" : "lang-btn";
    $("btn-mode-after").className = state.viewModeAfter ? "lang-btn active" : "lang-btn";

    const gbBtn = $("btn-green-belt");
    if (gbBtn) {
      const on = Boolean(state.params.greenBelt);
      gbBtn.textContent = on ? t.common.greenBeltOn : t.common.greenBeltOff;
      gbBtn.className = on
        ? "btn-secondary btn-green-active px-3.5 py-2 text-xs sm:text-sm"
        : "btn-secondary px-3.5 py-2 text-xs sm:text-sm";
    }

    $("tab-wind-score").textContent = `${w.safetyScore}%`;
    $("tab-emergency-score").textContent = `${em.proximityScore}/100`;

    $("tab-btn-wind").className = `mod-tab ${state.activeTab === "wind" ? "active" : ""}`;
    $("tab-btn-emergency").className = `mod-tab ${state.activeTab === "emergency" ? "active" : ""}`;

    $("panel-wind").style.display = state.activeTab === "wind" ? "block" : "none";
    $("panel-emergency").style.display = state.activeTab === "emergency" ? "block" : "none";

    // WindFlow Cards (Natural AC + Dust + Blizzard Prevention + Akimat Standard)
    const tempStr = w.tempDeltaC > 0 ? `+${w.tempDeltaC}°C` : `${w.tempDeltaC}°C`;
    const dustLbl = w.dustStatus === "fast" ? t.simulator.wind.dustFast : w.dustStatus === "medium" ? t.simulator.wind.dustMed : t.simulator.wind.dustSlow;
    const stdLbl = w.akimatStatus === "pass" ? t.simulator.wind.stdPass : w.akimatStatus === "warn" ? t.simulator.wind.stdWarn : t.simulator.wind.stdFail;

    const windCards = [
      { label: t.simulator.wind.safetyScore, val: `${w.safetyScore}%` },
      { label: t.simulator.wind.tempDelta, val: tempStr },
      { label: t.simulator.wind.dustClear, val: dustLbl },
      { label: t.simulator.wind.stormShield, val: `${w.stormShieldScore}%` },
      { label: t.simulator.wind.venturiSpeed, val: `${w.steadyBreezeMs} m/s` },
      { label: t.simulator.wind.akimatStd, val: stdLbl },
    ];
    $("wind-metrics-grid").innerHTML = windCards
      .map(
        (c) => `
      <div class="studio-subcard p-3.5">
        <div class="text-[11px] text-slate-400">${esc(c.label)}</div>
        <div class="text-base font-semibold text-white mt-1">${esc(c.val)}</div>
      </div>`
      )
      .join("");

    // Automatic 3-Winds Live Table
    const roleMap = {
      dominant: t.simulator.wind.roleDominant,
      cooling: t.simulator.wind.roleCooling,
      storm: t.simulator.wind.roleStorm,
    };
    $("wind-3-table-body").innerHTML = w.perWind
      .map(
        (pw) => `
      <tr>
        <td class="py-2 pr-3 font-medium text-slate-200 flex items-center gap-2">
          <span class="inline-block w-2.5 h-2.5 rounded-full" style="background:${pw.color}"></span>
          <span>${esc(t.winds[pw.id])}</span>
        </td>
        <td class="py-2 px-3 text-slate-400">${esc(roleMap[pw.role])}</td>
        <td class="py-2 px-3 text-white font-medium">${pw.courtyardSpeedMs} m/s</td>
        <td class="py-2 pl-3 text-right font-semibold text-white">${pw.score}%</td>
      </tr>`
      )
      .join("");

    // Emergency Panel: OMC + Fire Station Proximity
    $("em-proximity-score").textContent = `${em.proximityScore}/100`;
    $("em-risk-label").textContent = t.risk[em.riskLevel];

    $("em-fire-dist").textContent = em.fireRoute.reachable
      ? `${em.fireRoute.distanceKm} ${t.common.km} · ${em.fireRoute.etaMinutes} ${t.common.min}`
      : "∞";
    $("em-fire-meta").textContent = `${t.proximity[em.fireRoute.proximityStatus]} · ${
      !em.fireRoute.reachable ? t.simulator.emergency.unreachableBadge : em.fireRoute.rerouted ? t.simulator.emergency.reroutedBadge : t.simulator.emergency.directBadge
    }`;

    $("em-omc-dist").textContent = em.omcRoute.reachable
      ? `${em.omcRoute.distanceKm} ${t.common.km} · ${em.omcRoute.etaMinutes} ${t.common.min}`
      : "∞";
    $("em-omc-meta").textContent = `${t.proximity[em.omcRoute.proximityStatus]} · ${
      !em.omcRoute.reachable ? t.simulator.emergency.unreachableBadge : em.omcRoute.rerouted ? t.simulator.emergency.reroutedBadge : t.simulator.emergency.directBadge
    }`;

    $("road-blockages-grid").innerHTML = window.AUA_DATA.ROAD_EDGES.map((edge) => {
      const blocked = state.blockedEdgeIds.includes(edge.id);
      return `
      <button type="button" data-toggle-edge="${edge.id}"
        class="p-2.5 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
          blocked ? "bg-sky-500/15 border-sky-400/50 text-sky-100" : "bg-[#0a1222] border-slate-800 hover:border-slate-700 text-slate-300"
        }">
        <span class="text-xs truncate">${esc(edge.name[state.language])}</span>
        <span class="text-[10px] font-semibold px-2 py-0.5 rounded ${
          blocked ? "bg-sky-400 text-slate-950" : "bg-slate-800 text-slate-400"
        }">${esc(blocked ? t.simulator.emergency.blocked : t.simulator.emergency.open)}</span>
      </button>`;
    }).join("");

    document.querySelectorAll("[data-toggle-edge]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-toggle-edge");
        state.blockedEdgeIds = state.blockedEdgeIds.includes(id)
          ? state.blockedEdgeIds.filter((x) => x !== id)
          : [...state.blockedEdgeIds, id];
        executeSimulation(false);
      });
    });

    if (state.page === "simulator") {
      window.AUA_VISUALS.renderMapLayers("simulator-map", {
        language: state.language,
        mode: "simulator",
        selectedParcelId: state.params.parcelId,
        buildingParams: state.params,
        windResult: w,
        emergencyResult: em,
        showProposedBuilding: state.viewModeAfter,
        onSelectParcel: (pid) => { selectParcel(pid); executeSimulation(false); },
        onMapClick: (lat, lng) => {
          state.params.lat = lat;
          state.params.lng = lng;
          executeSimulation(false);
        },
      });

      window.AUA_VISUALS.updateThreePreview("simulator-3d-canvas", state.params, state.viewModeAfter, w);
      window.AUA_VISUALS.setBasemapMode(state.basemap);
      applyLockUI();
    }
  }

  // =========================================================================
  // PAGE 3: AI INSIGHTS & REPORTS
  // =========================================================================
  function renderInsights() {
    const t = window.AUA_I18N[state.language];
    const sim = state.activeSimulation;
    const rep = state.aiReport;

    $("ins-building-name").textContent = sim.parameters.name;
    $("ins-parcel-name").textContent = sim.parcelName;
    $("ins-overall-score").textContent = `${sim.overallSafetyScore}`;
    $("ins-risk-level").textContent = t.risk[sim.riskLevel];
    $("ins-wind-mini").textContent = `${sim.wind.weightedAll3Score}%`;
    $("ins-storm-mini").textContent = `${sim.wind.stormShieldScore}%`;
    $("ins-em-mini").textContent = `${sim.emergency.proximityScore}`;

    $("ins-ai-status-title").textContent = `${rep.usedLiveLlm ? t.insights.aiStatusLive : t.insights.aiStatusFallback} · ${rep.providerLabel}`;
    $("ins-ai-notice").textContent = rep.notice;
    $("ins-exec-summary").textContent = rep.executiveSummary;

    $("ins-risks-list").innerHTML = rep.keyRisks.map((r) => `<li class="flex gap-2"><span class="text-slate-500">•</span><span>${esc(r)}</span></li>`).join("");
    $("ins-recs-list").innerHTML = rep.recommendations.map((r) => `<li class="flex gap-2"><span class="text-slate-500">→</span><span>${esc(r)}</span></li>`).join("");

    $("ins-note-cooling").textContent = rep.moduleNotes.cooling;
    $("ins-note-storm").textContent = rep.moduleNotes.storm;
    $("ins-note-emergency").textContent = rep.moduleNotes.emergency;

    const genBtn = $("btn-generate-ai");
    genBtn.disabled = state.isGeneratingAi;
    genBtn.textContent = state.isGeneratingAi ? t.insights.generatingBtn : t.insights.generateBtn;

    const runA = state.history.find((r) => r.id === state.compareRunAId) || state.history[0];
    const runB = state.history.find((r) => r.id === state.compareRunBId) || state.history[1] || state.history[0];

    const opts = (sel) =>
      state.history.map((r) => `<option value="${r.id}" ${r.id === sel ? "selected" : ""}>${esc(r.parameters.name)} (${r.parameters.rotation}° · ${r.overallSafetyScore}%)</option>`).join("");

    $("compare-select-a").innerHTML = opts(runA.id);
    $("compare-select-b").innerHTML = opts(runB.id);
    $("compare-th-a").textContent = runA.parameters.name;
    $("compare-th-b").textContent = runB.parameters.name;

    const rows = [
      { label: t.insights.overallTitle, a: runA.overallSafetyScore, b: runB.overallSafetyScore },
      { label: "3 Winds Safety (%)", a: runA.wind.weightedAll3Score, b: runB.wind.weightedAll3Score },
      { label: "Storm Shield (%)", a: runA.wind.stormShieldScore, b: runB.wind.stormShieldScore },
      { label: "Med Center (km)", a: runA.emergency.omcRoute.distanceKm, b: runB.emergency.omcRoute.distanceKm },
      { label: "Fire (km)", a: runA.emergency.fireRoute.distanceKm, b: runB.emergency.fireRoute.distanceKm },
    ];
    $("compare-table-body").innerHTML = rows
      .map((row) => {
        const diff = Number((row.a - row.b).toFixed(1));
        return `<tr>
          <td class="py-2 pr-3 text-slate-400">${esc(row.label)}</td>
          <td class="py-2 px-3 text-white font-medium">${row.a}</td>
          <td class="py-2 px-3 text-white font-medium">${row.b}</td>
          <td class="py-2 pl-3 text-right text-slate-300 font-medium">${diff > 0 ? `+${diff}` : diff}</td>
        </tr>`;
      })
      .join("");

    if (state.page === "insights") {
      window.AUA_VISUALS.renderCompareChart("insights-compare-chart", runA, runB, state.language);
    }

    $("insights-history-list").innerHTML = state.history
      .map((run) => {
        const active = run.id === sim.id;
        return `
        <div class="studio-subcard p-3.5 flex flex-wrap items-center justify-between gap-2 ${active ? "border-sky-400/50" : ""}">
          <div>
            <div class="text-sm font-medium text-white">${esc(run.parameters.name)}</div>
            <div class="text-[11px] text-slate-500">${run.parameters.floors} ${t.common.floors} · ${run.parameters.rotation}° · ${run.overallSafetyScore}/100</div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" data-select-run="${run.id}" class="btn-secondary px-2.5 py-1 text-xs">${esc(t.insights.selectRun)}</button>
            <button type="button" data-load-run="${run.id}" class="btn-secondary px-2.5 py-1 text-xs">${esc(t.insights.loadIntoSim)}</button>
          </div>
        </div>`;
      })
      .join("");

    document.querySelectorAll("[data-select-run]").forEach((b) => {
      b.addEventListener("click", () => {
        const f = state.history.find((r) => r.id === b.getAttribute("data-select-run"));
        if (f) loadRun(f, false);
      });
    });
    document.querySelectorAll("[data-load-run]").forEach((b) => {
      b.addEventListener("click", () => {
        const f = state.history.find((r) => r.id === b.getAttribute("data-load-run"));
        if (f) loadRun(f, true);
      });
    });

    $("print-timestamp").textContent = `Kyzylorda Left Bank · ${new Date().toLocaleString()}`;
  }

  function selectParcel(parcelId) {
    const p = window.AUA_SIM.getParcelById(parcelId);
    state.params.parcelId = p.id;
    state.params.lat = p.center[0];
    state.params.lng = p.center[1];
  }

  function loadRun(run, goSim) {
    state.activeSimulation = run;
    state.params = { ...run.parameters };
    state.blockedEdgeIds = [...(run.blockedEdgeIds || [])];
    state.aiReport = window.AUA_SIM.generateDeterministicReport(run, state.language);
    if (goSim) switchPage("simulator");
    else renderAll();
  }

  function executeSimulation(saveToHistory = true) {
    const run = window.AUA_SIM.runFullSimulation(state.params, state.blockedEdgeIds, state.language);
    state.activeSimulation = run;
    if (saveToHistory) {
      state.history = [run, ...state.history].slice(0, 18);
      state.compareRunAId = run.id;
      state.compareRunBId = state.history[1]?.id || run.id;
      persistHistory();
      void window.AUA_SERVICES.saveSimulationToSupabase(run);
    }
    state.viewModeAfter = true;
    state.aiReport = window.AUA_SIM.generateDeterministicReport(run, state.language);
    renderAll();
  }

  function handleAiOptimizeAngle() {
    const bestDeg = window.AUA_SIM.findOptimalAngle(state.params);
    state.params.rotation = bestDeg;
    state.params.windMode = "auto";
    executeSimulation(true);
  }

  async function runAiReport() {
    state.isGeneratingAi = true;
    renderInsights();
    state.aiReport = await window.AUA_SERVICES.requestAiReport(state.activeSimulation, state.language);
    state.isGeneratingAi = false;
    renderInsights();
  }

  function renderAll() {
    applyTranslations();
    renderOverview();
    renderSimulator();
    renderInsights();
  }

  function bindEvents() {
    $("btn-hamburger").addEventListener("click", () => {
      const mm = $("mobile-menu");
      if (mm) mm.classList.toggle("open");
    });

    document.querySelectorAll("[data-nav-page]").forEach((b) => {
      b.addEventListener("click", () => switchPage(b.getAttribute("data-nav-page")));
    });

    $("btn-hero-sim").addEventListener("click", () => switchPage("simulator"));
    $("btn-sim-to-insights").addEventListener("click", () => switchPage("insights"));

    // Interactive Lock / Unlock
    $("lock-overview-map").addEventListener("click", () => { state.locks.overviewMap = true; applyLockUI(); });
    $("btn-relock-overview-map").addEventListener("click", () => { state.locks.overviewMap = false; applyLockUI(); });
    $("lock-sim-map").addEventListener("click", () => { state.locks.simMap = true; applyLockUI(); });
    $("btn-relock-sim-map").addEventListener("click", () => { state.locks.simMap = false; applyLockUI(); });
    $("lock-sim-3d").addEventListener("click", () => { state.locks.sim3D = true; applyLockUI(); });
    $("btn-relock-sim-3d").addEventListener("click", () => { state.locks.sim3D = false; applyLockUI(); });

    // Basemap Switcher (Map / Satellite)
    document.querySelectorAll("[data-basemap-btn]").forEach((b) => {
      b.addEventListener("click", () => {
        state.basemap = b.getAttribute("data-basemap-btn");
        window.AUA_VISUALS.setBasemapMode(state.basemap);
        document.querySelectorAll("[data-basemap-btn]").forEach((btn) => {
          btn.classList.toggle("active", btn.getAttribute("data-basemap-btn") === state.basemap);
        });
      });
    });

    // Language Switcher
    document.querySelectorAll("[data-lang-btn]").forEach((b) => {
      b.addEventListener("click", () => {
        state.language = b.getAttribute("data-lang-btn");
        try { localStorage.setItem(LANG_KEY, state.language); } catch {}
        state.aiReport = window.AUA_SIM.generateDeterministicReport(state.activeSimulation, state.language);
        renderAll();
      });
    });

    // Simulator Controls & Actions
    $("btn-mode-before").addEventListener("click", () => { state.viewModeAfter = false; renderSimulator(); });
    $("btn-mode-after").addEventListener("click", () => { state.viewModeAfter = true; renderSimulator(); });
    $("btn-run-sim").addEventListener("click", () => executeSimulation(true));
    $("btn-ai-optimize").addEventListener("click", handleAiOptimizeAngle);
    $("btn-green-belt").addEventListener("click", () => {
      state.params.greenBelt = !Boolean(state.params.greenBelt);
      executeSimulation(false);
    });
    $("btn-clear-blockages").addEventListener("click", () => { state.blockedEdgeIds = []; executeSimulation(false); });

    $("tab-btn-wind").addEventListener("click", () => { state.activeTab = "wind"; renderSimulator(); });
    $("tab-btn-emergency").addEventListener("click", () => { state.activeTab = "emergency"; renderSimulator(); });

    $("sim-preset").addEventListener("change", (e) => {
      const p = window.AUA_DATA.SCENARIO_PRESETS.find((x) => x.id === e.target.value);
      if (p) { state.params = { ...p.params }; executeSimulation(true); }
    });
    $("sim-parcel").addEventListener("change", (e) => { selectParcel(e.target.value); executeSimulation(false); });
    $("sim-wind-mode").addEventListener("change", (e) => { state.params.windMode = e.target.value; executeSimulation(false); });
    $("sim-name").addEventListener("input", (e) => { state.params.name = e.target.value; });

    $("sim-floors").addEventListener("input", (e) => {
      state.params.floors = Number(e.target.value);
      state.params.height = Math.round(state.params.floors * 3.3);
      $("sim-height").value = state.params.height;
      executeSimulation(false);
    });
    $("sim-rotation").addEventListener("input", (e) => { state.params.rotation = Number(e.target.value); executeSimulation(false); });
    $("sim-width").addEventListener("input", (e) => { state.params.width = Number(e.target.value); executeSimulation(false); });
    $("sim-length").addEventListener("input", (e) => { state.params.length = Number(e.target.value); executeSimulation(false); });
    $("sim-height").addEventListener("input", (e) => { state.params.height = Number(e.target.value); executeSimulation(false); });

    // Insights
    $("btn-generate-ai").addEventListener("click", runAiReport);
    $("btn-export-pdf").addEventListener("click", () => window.print());
    $("compare-select-a").addEventListener("change", (e) => { state.compareRunAId = e.target.value; renderInsights(); });
    $("compare-select-b").addEventListener("change", (e) => { state.compareRunBId = e.target.value; renderInsights(); });
    $("acc-compare").addEventListener("toggle", (e) => {
      if (e.target.open) {
        const runA = state.history.find((r) => r.id === state.compareRunAId) || state.history[0];
        const runB = state.history.find((r) => r.id === state.compareRunBId) || state.history[1] || state.history[0];
        setTimeout(() => window.AUA_VISUALS.renderCompareChart("insights-compare-chart", runA, runB, state.language), 40);
      }
    });

    // Settings Modal
    const modal = $("settings-modal");
    const openM = () => {
      const s = window.AUA_SERVICES.loadSettings();
      $("cfg-gemini").value = s.geminiApiKey;
      $("cfg-sb-url").value = s.supabaseUrl;
      $("cfg-sb-key").value = s.supabaseAnonKey;
      setDrawerOpen(false);
      modal.classList.remove("hidden");
      modal.classList.add("flex");
    };
    const closeM = () => { modal.classList.add("hidden"); modal.classList.remove("flex"); };

    // Snowfall toggle (Desktop + Mobile)
    const toggleSnow = () => {
      if (!window.AUA_SNOW) return;
      const next = !window.AUA_SNOW.isEnabled();
      window.AUA_SNOW.setEnabled(next);
      ["btn-toggle-snow", "btn-toggle-snow-mobile"].forEach((id) => {
        if ($(id)) $(id).classList.toggle("snow-on", next);
      });
    };
    if ($("btn-toggle-snow")) $("btn-toggle-snow").addEventListener("click", toggleSnow);
    if ($("btn-toggle-snow-mobile")) $("btn-toggle-snow-mobile").addEventListener("click", toggleSnow);

    $("btn-open-settings").addEventListener("click", openM);
    if ($("btn-open-settings-mobile")) $("btn-open-settings-mobile").addEventListener("click", openM);
    $("btn-close-settings").addEventListener("click", closeM);
    modal.addEventListener("click", (e) => { if (e.target === modal) closeM(); });
    $("btn-save-settings").addEventListener("click", () => {
      window.AUA_SERVICES.saveSettings({
        geminiApiKey: $("cfg-gemini").value.trim(),
        supabaseUrl: $("cfg-sb-url").value.trim(),
        supabaseAnonKey: $("cfg-sb-key").value.trim(),
      });
      closeM();
      renderAll();
    });
    $("btn-clear-settings").addEventListener("click", () => {
      window.AUA_SERVICES.saveSettings({ geminiApiKey: "", supabaseUrl: "", supabaseAnonKey: "" });
      $("cfg-gemini").value = ""; $("cfg-sb-url").value = ""; $("cfg-sb-key").value = "";
      renderAll();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    hydrate();
    bindEvents();
    renderAll();
    if (window.AUA_SNOW) window.AUA_SNOW.init();
  });
})();
