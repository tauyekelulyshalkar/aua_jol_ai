window.AUA_SIM = (function () {
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function round1(v) { return Math.round(v * 10) / 10; }

  function getSafetyRiskLevel(safetyScore) {
    if (safetyScore >= 72) return "low";
    if (safetyScore >= 52) return "moderate";
    if (safetyScore >= 36) return "high";
    return "critical";
  }

  function getParcelById(id) {
    const zones = window.AUA_DATA.PARCEL_ZONES;
    return zones.find((p) => p.id === id) || zones[0];
  }

  function computeBuildingFootprintPolygon(lat, lng, widthM, lengthM, rotationDeg) {
    const rad = (rotationDeg * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    const mLat = 111320;
    const mLng = 111320 * Math.cos((lat * Math.PI) / 180);
    const hw = widthM / 2;
    const hl = lengthM / 2;
    return [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([x, y]) => [
      lat + (x * sinR + y * cosR) / mLat,
      lng + (x * cosR - y * sinR) / mLng,
    ]);
  }

  // Evaluate ONE Kyzylorda wind against building geometry (Dual-Mode: Cooling vs Storm Shield)
  function evaluateSingleWind(params, parcel, windDef) {
    // Angle between building length axis and incoming wind
    // 0° = wind flows smoothly along the building (corridor open)
    // 90° = building stands like a flat wall perpendicular to wind (blocks airflow / traps heat or acts as barrier)
    const relRad = ((params.rotation - windDef.directionDeg) * Math.PI) / 180;
    const sinAbs = Math.abs(Math.sin(relRad));
    const cosAbs = Math.abs(Math.cos(relRad));

    const frontalWidth = params.length * sinAbs + params.width * cosAbs;
    const blockageRatio = clamp(frontalWidth / Math.max(params.length, 40), 0.18, 1.0);
    const heightFactor = clamp(params.height / 36, 0.55, 1.65);

    if (windDef.role === "storm") {
      // NW Aral Dust Storm / Blizzard mode (12.6 m/s):
      // Goal: NEVER turn into a courtyard blizzard!
      // Need moderate shielding deflection (40-75% frontal interception) + controlled Venturi so courtyard speed stays <= 7.8 m/s
      const venturiRisk = cosAbs > 0.88 && params.floors >= 10 ? 1.24 : 1.0; // narrow canyon acceleration if strictly parallel
      const shieldReduction = 0.25 + 0.44 * blockageRatio * clamp(heightFactor, 0.7, 1.25);
      const greenBeltFactor = params.greenBelt ? 0.78 : 1.0; // NW shelterbelt cuts storm & salt dust gusts by ~22%
      const courtyardSpeedMs = round1(clamp(windDef.speedMs * (1 - shieldReduction) * venturiRisk * greenBeltFactor, 2.2, 13.8));

      // Best storm shield keeps courtyard speed safely between 3.0 and 7.2 m/s (deflecting salt/dust upward without creating blizzard gusts)
      const stormPenalty = courtyardSpeedMs > 7.5 ? (courtyardSpeedMs - 7.5) * 14 : 0;
      const canyonPenalty = venturiRisk > 1.05 ? 16 : 0;
      const greenBeltBonus = params.greenBelt ? 9 : 0;
      const stormSafetyScore = round1(clamp(90 + greenBeltBonus - stormPenalty - canyonPenalty - (params.floors > 16 ? (params.floors - 16) * 2.5 : 0), 18, 98));

      return {
        id: windDef.id,
        directionDeg: windDef.directionDeg,
        incomingSpeedMs: windDef.speedMs,
        frequencyPct: windDef.frequencyPct,
        role: windDef.role,
        color: windDef.color,
        courtyardSpeedMs,
        blockagePct: Math.round(blockageRatio * 100),
        score: stormSafetyScore,
        isBlizzardSafe: courtyardSpeedMs <= 8.0,
      };
    } else {
      // NE (Dominant 42%) & E (Summer Heat 28%):
      // Goal: Natural Air Conditioner (Табиғи кондиционер) — keep gentle steady cooling breeze (2.2 - 5.2 m/s), avoid dead stagnation zone!
      const stagnationFactor = blockageRatio * heightFactor * parcel.windExposureFactor;
      const venturiBoost = cosAbs > 0.75 ? 1.12 : 1.0; // mild cooling Venturi boost when aligned
      const courtyardSpeedMs = round1(clamp(windDef.speedMs * (1 - 0.62 * blockageRatio) * venturiBoost, 0.6, 6.2));

      // Penalty if building forms a wall (blocks cooling breeze -> dust/heat stagnation)
      const wallPenalty = blockageRatio * 52 + (params.length > 85 ? (params.length - 85) * 0.28 : 0) + (params.floors > 12 ? (params.floors - 12) * 1.8 : 0);
      const comfortBonus = courtyardSpeedMs >= 2.2 && courtyardSpeedMs <= 5.2 ? 10 : 0;
      const coolingScore = round1(clamp(94 - wallPenalty + comfortBonus, 14, 96));

      return {
        id: windDef.id,
        directionDeg: windDef.directionDeg,
        incomingSpeedMs: windDef.speedMs,
        frequencyPct: windDef.frequencyPct,
        role: windDef.role,
        color: windDef.color,
        courtyardSpeedMs,
        blockagePct: Math.round(blockageRatio * 100),
        score: coolingScore,
        isBlizzardSafe: true,
      };
    }
  }

  // Evaluate ALL 3 Kyzylorda Winds automatically!
  function computeMultiWind(params, parcel) {
    const winds = window.AUA_DATA.KYZYLORDA_WINDS;
    const perWind = winds.map((w) => evaluateSingleWind(params, parcel, w));

    const ne = perWind.find((w) => w.id === "ne");
    const e = perWind.find((w) => w.id === "e");
    const nw = perWind.find((w) => w.id === "nw");

    // Weighted across the 3 Kyzylorda frequencies (42 + 28 + 19 = 89 -> normalized)
    const weightedSafety = round1(
      (ne.score * 0.47 + e.score * 0.31 + nw.score * 0.22)
    );

    // If user selected a specific wind mode to inspect, show its focused metrics while keeping overall 3-wind balance
    const activeWind = params.windMode === "auto" ? null : perWind.find((w) => w.id === params.windMode);
    const displaySafety = activeWind ? activeWind.score : weightedSafety;

    // Courtyard temperature change (°C):
    // Good cooling alignment -> -2.1°C to -0.4°C (Natural AC); Bad wall blockage -> +0.8°C to +3.8°C (Overheating)
    const coolingIndex = (ne.score * 0.55 + e.score * 0.45) + (params.greenBelt ? 6 : 0);
    const tempDeltaC = round1(clamp(3.9 - (coolingIndex / 100) * 6.0 - (params.greenBelt ? 0.6 : 0), -2.8, 4.1));

    // Dust & smoke clearing quality
    const dustStatus = coolingIndex >= 68 ? "fast" : coolingIndex >= 46 ? "medium" : "slow";

    // Akimat standard compliance
    const akimatStatus = displaySafety >= 68 && nw.isBlizzardSafe ? "pass" : displaySafety >= 48 ? "warn" : "fail";

    // Average steady cooling breeze speed (summer NE+E)
    const steadyBreezeMs = round1((ne.courtyardSpeedMs * 0.6 + e.courtyardSpeedMs * 0.4));

    return {
      safetyScore: displaySafety,
      weightedAll3Score: weightedSafety,
      beforeSafetyScore: parcel.baselineSafety,
      tempDeltaC,
      dustStatus,
      stormShieldScore: nw.score,
      stormCourtyardSpeedMs: nw.courtyardSpeedMs,
      isBlizzardSafe: nw.isBlizzardSafe,
      steadyBreezeMs,
      akimatStatus,
      perWind,
      riskLevel: getSafetyRiskLevel(displaySafety),
    };
  }

  // AI Optimal Angle Finder ("✨ ЖИ: Оңтайлы бұрышты табу")
  // Sweeps 0..175° to maximize BOTH summer cooling AND NW storm shielding simultaneously!
  function findOptimalAngle(params) {
    const parcel = getParcelById(params.parcelId);
    let bestAngle = params.rotation;
    let bestScore = -1;

    for (let deg = 0; deg < 180; deg += 5) {
      const candidate = { ...params, rotation: deg, windMode: "auto" };
      const res = computeMultiWind(candidate, parcel);
      // Strongly prefer blizzard-safe angles with highest combined 3-wind score
      const objective = res.weightedAll3Score + (res.isBlizzardSafe ? 12 : -25) + (res.tempDeltaC < 0 ? 5 : 0);
      if (objective > bestScore) {
        bestScore = objective;
        bestAngle = deg;
      }
    }
    return bestAngle;
  }

  // Emergency Proximity & Dijkstra Routing: OMC + Fire Station
  function findNearestNode(lat, lng) {
    let bestId = window.AUA_DATA.ROAD_NODES[0].id;
    let bestD = Infinity;
    for (const n of window.AUA_DATA.ROAD_NODES) {
      if (n.type === "fire_station" || n.type === "omc") continue;
      const d = (n.lat - lat) ** 2 + (n.lng - lng) ** 2;
      if (d < bestD) { bestD = d; bestId = n.id; }
    }
    return bestId;
  }

  function runDijkstra(startId, targetId, blockedSet) {
    const nodes = window.AUA_DATA.ROAD_NODES;
    const edges = window.AUA_DATA.ROAD_EDGES;
    const dist = {}, kmAcc = {}, prev = {}, unvisited = new Set();
    nodes.forEach((n) => { dist[n.id] = Infinity; kmAcc[n.id] = Infinity; prev[n.id] = null; unvisited.add(n.id); });
    dist[startId] = 0; kmAcc[startId] = 0;

    while (unvisited.size > 0) {
      let cur = null, smallest = Infinity;
      unvisited.forEach((id) => { if (dist[id] < smallest) { smallest = dist[id]; cur = id; } });
      if (!cur || smallest === Infinity || cur === targetId) break;
      unvisited.delete(cur);

      for (const e of edges) {
        if (blockedSet.has(e.id) || (e.from !== cur && e.to !== cur)) continue;
        const nxt = e.from === cur ? e.to : e.from;
        if (!unvisited.has(nxt)) continue;
        const speed = Math.max(22, e.baseSpeedKmh / (e.lanes <= 2 ? 1.1 : 1.0));
        const alt = dist[cur] + (e.distanceKm / speed) * 60;
        if (alt < dist[nxt]) { dist[nxt] = alt; kmAcc[nxt] = kmAcc[cur] + e.distanceKm; prev[nxt] = cur; }
      }
    }
    if (dist[targetId] === Infinity) return { reachable: false, pathNodeIds: [], distanceKm: 0, etaMinutes: 99 };
    const path = [];
    for (let u = targetId; u; u = prev[u]) path.unshift(u);
    return { reachable: true, pathNodeIds: path, distanceKm: round1(kmAcc[targetId]), etaMinutes: round1(dist[targetId] + 1.1) };
  }

  function buildRoute(startId, targetId, blockedIds) {
    const base = runDijkstra(startId, targetId, new Set());
    const cur = runDijkstra(startId, targetId, new Set(blockedIds));
    const nMap = new Map(window.AUA_DATA.ROAD_NODES.map((n) => [n.id, n]));
    const coords = cur.pathNodeIds.map((id) => nMap.get(id)).filter(Boolean).map((n) => [n.lat, n.lng]);
    const proximityStatus = !cur.reachable ? "far" : cur.distanceKm <= 2.4 && cur.etaMinutes <= 5.5 ? "close" : cur.distanceKm <= 3.8 ? "medium" : "far";

    return {
      reachable: cur.reachable,
      pathNodeIds: cur.pathNodeIds,
      pathCoordinates: coords,
      distanceKm: cur.distanceKm,
      etaMinutes: cur.etaMinutes,
      baselineEtaMinutes: base.etaMinutes,
      delayMinutes: cur.reachable ? round1(Math.max(0, cur.etaMinutes - base.etaMinutes)) : 99,
      rerouted: cur.reachable && base.pathNodeIds.join("->") !== cur.pathNodeIds.join("->"),
      proximityStatus,
    };
  }

  function computeEmergencyProximity(params, blockedIds) {
    const target = findNearestNode(params.lat, params.lng);
    const fireRoute = buildRoute("n_fire_hq", target, blockedIds);
    const omcRoute = buildRoute("n_omc_hq", target, blockedIds);

    let proximityScore = 88;
    if (!fireRoute.reachable || !omcRoute.reachable) {
      proximityScore = 10;
    } else {
      const avgKm = (fireRoute.distanceKm + omcRoute.distanceKm) / 2;
      const avgEta = (fireRoute.etaMinutes + omcRoute.etaMinutes) / 2;
      const delayPen = (fireRoute.delayMinutes + omcRoute.delayMinutes) * 5;
      proximityScore = round1(clamp(108 - avgKm * 11 - avgEta * 4.5 - delayPen, 15, 97));
    }

    const beforeProximityScore = round1(clamp(proximityScore + blockedIds.length * 6, 40, 96));

    return {
      proximityScore,
      beforeProximityScore,
      blockedEdgeIds: [...blockedIds],
      fireRoute,
      omcRoute,
      riskLevel: getSafetyRiskLevel(proximityScore),
    };
  }

  function runFullSimulation(params, blockedEdgeIds, language) {
    const parcel = getParcelById(params.parcelId);
    const wind = computeMultiWind(params, parcel);
    const emergency = computeEmergencyProximity(params, blockedEdgeIds);

    const overallSafetyScore = round1(clamp(wind.weightedAll3Score * 0.65 + emergency.proximityScore * 0.35, 10, 98));
    const beforeOverallSafetyScore = round1(clamp(parcel.baselineSafety * 0.65 + emergency.beforeProximityScore * 0.35, 20, 95));

    return {
      id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      parcelId: parcel.id,
      parcelName: parcel.name[language] || parcel.name.kz,
      parameters: { ...params },
      blockedEdgeIds: [...blockedEdgeIds],
      wind,
      emergency,
      overallSafetyScore,
      beforeOverallSafetyScore,
      riskLevel: getSafetyRiskLevel(overallSafetyScore),
    };
  }

  function generateDeterministicReport(sim, language, reasonNote) {
    const w = sim.wind;
    const em = sim.emergency;
    const optDeg = findOptimalAngle(sim.parameters);
    const tempStr = w.tempDeltaC > 0 ? `+${w.tempDeltaC}°C` : `${w.tempDeltaC}°C`;

    if (language === "kz") {
      return {
        id: `rep-${Date.now()}`,
        simulationId: sim.id,
        createdAt: new Date().toISOString(),
        language: "kz",
        usedLiveLlm: false,
        providerLabel: "AUA-JOL AI Engine",
        notice: reasonNote || "Нақты симуляция сандары бойынша есептелді (3 жел + ОМЦ & Өрт сөндіру).",
        executiveSummary: `«${sim.parameters.name}» (${sim.parameters.floors} қабат, ${sim.parameters.rotation}°) жобасының жалпы қауіпсіздік балы — ${sim.overallSafetyScore}/100. Қызылорданың 3 басым желі бойынша аула температурасы ${tempStr}, тұрақты салқын ағын ${w.steadyBreezeMs} м/с, бораннан қорғаныс ${w.stormShieldScore}/100. Өрт сөндіруге дейін ${em.fireRoute.distanceKm} км (${em.fireRoute.etaMinutes} мин), ОМЦ-ға дейін ${em.omcRoute.distanceKm} км (${em.omcRoute.etaMinutes} мин).`,
        keyRisks: [
          w.tempDeltaC > 0.5
            ? `Қызып кету және шаң іркілісі: ${sim.parameters.rotation}° бұрышында аула температурасы ${tempStr} көтеріліп, шаң мен түтін жиналады.`
            : `Салқындату тиімді: аула температурасы ${tempStr}, тұрақты ауа ағыны (${w.steadyBreezeMs} м/с) шаң мен түтінді таратады.`,
          w.isBlizzardSafe
            ? `Боран қаупі жоқ: Солтүстік-батыстан 12.6 м/с боран соққанда аула ішіндегі жел ${w.stormCourtyardSpeedMs} м/с деңгейінде тежеледі (қалқан режимі).`
            : `Боран/Вентури қаупі: Солтүстік-батыс дауылында аула желі ${w.stormCourtyardSpeedMs} м/с-қа дейін күшейіп кетуі мүмкін.`,
          !em.fireRoute.reachable || !em.omcRoute.reachable
            ? `Жол үзілген: Өрт сөндіру немесе ОМЦ көлігі жете алмайды.`
            : `Жедел жақындық (${em.proximityScore}/100): Өрт сөндіру ${em.fireRoute.distanceKm} км (${em.fireRoute.etaMinutes} мин), ОМЦ ${em.omcRoute.distanceKm} км (${em.omcRoute.etaMinutes} мин).`,
        ],
        recommendations: [
          Math.abs(sim.parameters.rotation - optDeg) >= 10
            ? `Ғимарат бұрышын ${sim.parameters.rotation}°-тан ${optDeg}°-қа бұрыңыз («✨ ЖИ: Оңтайлы бұрышты табу» батырмасы) — салқындату мен бораннан қорғаныс теңгеріледі.`
            : `Ағымдағы ${sim.parameters.rotation}° бұрышы оңтайлы; 1-қабатта жел аркасын қалдыру ұсынылады.`,
          sim.parameters.greenBelt ? `🌳 Солтүстік-батыс жасыл белдеуі белсенді — боран екпіні мен Арал шаңы ~22% төмендетіліп, аула қосымша -0.6°C салқындатылды.` : `Арал жақтан (Солтүстік-батыс) келетін шаңды ұстау үшін «🌳 Жасыл белдеу» режимін қосып, ғимараттың СБ жағына ағаш қатарын жоспарлаңыз.`,
          `ОМЦ және Өрт сөндіру бөліміне тікелей шығатын кемінде 2 бос кіреберіс жолын сақтаңыз.`,
        ],
        moduleNotes: {
          cooling: `Жазғы режим (СШ 42% + Шығыс 28%): аула желдетуі ${w.steadyBreezeMs} м/с, температура өзгерісі ${tempStr}.`,
          storm: `Бораннан қорғаныс (СБ 19%, 12.6 м/с): ауладағы жылдамдық ${w.stormCourtyardSpeedMs} м/с (Қорғаныс балы: ${w.stormShieldScore}/100).`,
          emergency: `Өрт сөндіру: ${em.fireRoute.distanceKm} км (${em.fireRoute.etaMinutes} мин) · ОМЦ: ${em.omcRoute.distanceKm} км (${em.omcRoute.etaMinutes} мин).`,
        },
      };
    }

    if (language === "ru") {
      return {
        id: `rep-${Date.now()}`,
        simulationId: sim.id,
        createdAt: new Date().toISOString(),
        language: "ru",
        usedLiveLlm: false,
        providerLabel: "AUA-JOL AI Engine",
        notice: reasonNote || "Рассчитано строго по данным симуляции (3 ветра + ОМЦ и Пожарная).",
        executiveSummary: `Общий балл безопасности «${sim.parameters.name}» (${sim.parameters.floors} эт., ${sim.parameters.rotation}°) — ${sim.overallSafetyScore}/100. По 3 ветрам Кызылорды температура двора ${tempStr}, мягкий обдув ${w.steadyBreezeMs} м/с, защита от бури ${w.stormShieldScore}/100. До Пожарной ${em.fireRoute.distanceKm} км (${em.fireRoute.etaMinutes} мин), до ОМЦ ${em.omcRoute.distanceKm} км (${em.omcRoute.etaMinutes} мин).`,
        keyRisks: [
          w.tempDeltaC > 0.5
            ? `Перегрев и застой пыли: при угле ${sim.parameters.rotation}° температура двора растёт на ${tempStr}.`
            : `Охлаждение в норме: температура двора ${tempStr}, поток ${w.steadyBreezeMs} м/с очищает воздух от пыли и дыма.`,
          w.isBlizzardSafe
            ? `Защита от бури работает: при шторме 12.6 м/с с северо-запада скорость во дворе снижена до ${w.stormCourtyardSpeedMs} м/с.`
            : `Риск усиления ветра при буре: при СЗ шторме скорость во дворе достигает ${w.stormCourtyardSpeedMs} м/с.`,
          !em.fireRoute.reachable || !em.omcRoute.reachable
            ? `Проезд заблокирован: Пожарная или скорая из ОМЦ не могут доехать.`
            : `Близость экстренных служб (${em.proximityScore}/100): Пожарная ${em.fireRoute.distanceKm} км (${em.fireRoute.etaMinutes} мин), ОМЦ ${em.omcRoute.distanceKm} км (${em.omcRoute.etaMinutes} мин).`,
        ],
        recommendations: [
          Math.abs(sim.parameters.rotation - optDeg) >= 10
            ? `Поверните здание с ${sim.parameters.rotation}° на оптимальный угол ${optDeg}° для баланса охлаждения и защиты от бури.`
            : `Текущий угол ${sim.parameters.rotation}° оптимален; добавьте проветриваемые арки на 1-м этаже.`,
          sim.parameters.greenBelt ? `🌳 Северо-западный зелёный пояс активен — порывы бури и соляная пыль снижены на ~22%, дополнительное охлаждение -0.6°C.` : `Включите «🌳 Зелёный пояс» и высадите полосу деревьев с СЗ стороны для защиты от пыли со стороны Арала.`,
          `Обеспечьте не менее 2 свободных выездов в сторону ОМЦ и Пожарной части.`,
        ],
        moduleNotes: {
          cooling: `Летний режим (СВ 42% + В 28%): обдув ${w.steadyBreezeMs} м/с, температура ${tempStr}.`,
          storm: `Защита от бури (СЗ 19%, 12.6 м/с): скорость во дворе ${w.stormCourtyardSpeedMs} м/с (Балл: ${w.stormShieldScore}/100).`,
          emergency: `Пожарная: ${em.fireRoute.distanceKm} км (${em.fireRoute.etaMinutes} мин) · ОМЦ: ${em.omcRoute.distanceKm} км (${em.omcRoute.etaMinutes} мин).`,
        },
      };
    }

    return {
      id: `rep-${Date.now()}`,
      simulationId: sim.id,
      createdAt: new Date().toISOString(),
      language: "en",
      usedLiveLlm: false,
      providerLabel: "AUA-JOL AI Engine",
      notice: reasonNote || "Computed strictly from simulation metrics (3 Kyzylorda winds + OMC & Fire proximity).",
      executiveSummary: `Overall safety score for "${sim.parameters.name}" (${sim.parameters.floors} fl, ${sim.parameters.rotation}°) is ${sim.overallSafetyScore}/100. Across all 3 Kyzylorda winds, courtyard temp delta is ${tempStr}, steady breeze is ${w.steadyBreezeMs} m/s, and storm shielding is ${w.stormShieldScore}/100. Fire Station is ${em.fireRoute.distanceKm} km (${em.fireRoute.etaMinutes} min) and OMC is ${em.omcRoute.distanceKm} km (${em.omcRoute.etaMinutes} min).`,
      keyRisks: [
        w.tempDeltaC > 0.5
          ? `Overheating & dust stagnation: at ${sim.parameters.rotation}°, courtyard temp increases by ${tempStr}.`
          : `Healthy cooling: courtyard temp delta ${tempStr} with steady ${w.steadyBreezeMs} m/s airflow clearing dust and smoke.`,
        w.isBlizzardSafe
          ? `Blizzard-safe shield: during 12.6 m/s NW storms, courtyard wind is capped at ${w.stormCourtyardSpeedMs} m/s.`
          : `Storm Venturi warning: during NW storms, courtyard gusts may reach ${w.stormCourtyardSpeedMs} m/s.`,
        !em.fireRoute.reachable || !em.omcRoute.reachable
          ? `Access cut off: Fire Station or OMC cannot reach the parcel.`
          : `Emergency proximity (${em.proximityScore}/100): Fire ${em.fireRoute.distanceKm} km (${em.fireRoute.etaMinutes} min), OMC ${em.omcRoute.distanceKm} km (${em.omcRoute.etaMinutes} min).`,
      ],
      recommendations: [
        Math.abs(sim.parameters.rotation - optDeg) >= 10
          ? `Rotate the building from ${sim.parameters.rotation}° to the AI-optimal ${optDeg}° to balance summer cooling and storm shielding.`
          : `Maintain ${sim.parameters.rotation}° orientation and add porous ground-level breezeways.`,
        sim.parameters.greenBelt ? `🌳 NW Green Shelterbelt is active — storm gusts and Aral dust are reduced by ~22% with an extra -0.6°C cooling benefit.` : `Enable the "🌳 Green Belt" option to plant a NW shelterbelt that deflects Aral salt dust upward.`,
        `Keep at least 2 unobstructed emergency corridors toward OMC and the Fire Station.`,
      ],
      moduleNotes: {
        cooling: `Summer mode (NE 42% + E 28%): breeze ${w.steadyBreezeMs} m/s, temp delta ${tempStr}.`,
        storm: `Storm shield (NW 19%, 12.6 m/s): courtyard speed ${w.stormCourtyardSpeedMs} m/s (Score: ${w.stormShieldScore}/100).`,
        emergency: `Fire: ${em.fireRoute.distanceKm} km (${em.fireRoute.etaMinutes} min) · OMC: ${em.omcRoute.distanceKm} km (${em.omcRoute.etaMinutes} min).`,
      },
    };
  }

  return {
    clamp,
    round1,
    getParcelById,
    computeBuildingFootprintPolygon,
    findOptimalAngle,
    runFullSimulation,
    generateDeterministicReport,
  };
})();
