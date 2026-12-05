window.AUA_VISUALS = (function () {
  const maps = {};
  const charts = {};
  let threeState = null;

  // Helper: create a directional wind arrow line + arrowhead on Leaflet
  function drawWindArrowOnMap(group, centerLat, centerLng, fromDeg, color, labelText, offsetLat, offsetLng) {
    // Wind coming FROM fromDeg blows TOWARD (fromDeg + 180)
    const blowRad = ((fromDeg + 180) * Math.PI) / 180;
    const dLat = Math.cos(blowRad) * 0.0036;
    const dLng = Math.sin(blowRad) * 0.0048;

    const start = [centerLat - dLat * 0.9 + offsetLat, centerLng - dLng * 0.9 + offsetLng];
    const end = [centerLat + dLat * 0.65 + offsetLat, centerLng + dLng * 0.65 + offsetLng];

    L.polyline([start, end], {
      color,
      weight: 2.6,
      opacity: 0.9,
      dashArray: "6 4",
    })
      .bindTooltip(labelText, { sticky: true })
      .addTo(group);

    // Arrowhead dot/triangle at tip
    const arrowIcon = L.divIcon({
      className: "wind-tip",
      html: `<div style="width:9px;height:9px;border-radius:999px;background:${color};border:1.5px solid #080E1A;box-shadow:0 0 8px ${color}"></div>`,
      iconSize: [9, 9],
      iconAnchor: [4.5, 4.5],
    });
    L.marker(end, { icon: arrowIcon, interactive: false }).addTo(group);
  }

  function ensureMap(containerId, onMapClick) {
    if (maps[containerId]) {
      setTimeout(() => maps[containerId].map.invalidateSize(), 60);
      return maps[containerId];
    }
    const el = document.getElementById(containerId);
    if (!el || typeof L === "undefined") return null;

    const map = L.map(el, {
      center: window.AUA_DATA.KYZYLORDA_CENTER,
      zoom: 14,
      zoomControl: true,
      dragging: false,
      scrollWheelZoom: false,
      touchZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
    });

    // Keyless Esri ArcGIS Street & High-Res Satellite basemaps (works locally file:// and on Vercel without API keys)
    const streetLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      {
        attribution: "Tiles &copy; Esri | AUA-JOL AI",
        maxZoom: 19,
      }
    );

    const satelliteLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        attribution: "Imagery &copy; Esri | AUA-JOL AI",
        maxZoom: 19,
      }
    );

    streetLayer.addTo(map);
    el.classList.add("map-mode-street");

    const group = L.layerGroup().addTo(map);
    const inst = { map, group, el, streetLayer, satelliteLayer, basemap: "street", unlocked: false };

    if (onMapClick) {
      map.on("click", (e) => {
        if (!inst.unlocked) return;
        onMapClick(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      });
    }

    maps[containerId] = inst;
    return inst;
  }

  function setMapInteractive(containerId, unlocked) {
    const inst = maps[containerId];
    if (!inst) return;
    inst.unlocked = unlocked;
    const m = inst.map;
    if (unlocked) {
      m.dragging.enable();
      m.scrollWheelZoom.enable();
      m.touchZoom.enable();
      m.doubleClickZoom.enable();
    } else {
      m.dragging.disable();
      m.scrollWheelZoom.disable();
      m.touchZoom.disable();
      m.doubleClickZoom.disable();
    }
  }

  function setBasemapMode(mode) {
    Object.values(maps).forEach((inst) => {
      if (!inst || inst.basemap === mode) return;
      inst.basemap = mode;
      if (mode === "satellite") {
        inst.map.removeLayer(inst.streetLayer);
        inst.satelliteLayer.addTo(inst.map);
        inst.el.classList.remove("map-mode-street");
        inst.el.classList.add("map-mode-satellite");
      } else {
        inst.map.removeLayer(inst.satelliteLayer);
        inst.streetLayer.addTo(inst.map);
        inst.el.classList.remove("map-mode-satellite");
        inst.el.classList.add("map-mode-street");
      }
    });
  }

  function renderMapLayers(containerId, options) {
    const inst = ensureMap(containerId, options.onMapClick);
    if (!inst) return;
    const { group } = inst;
    group.clearLayers();

    const {
      language,
      selectedParcelId,
      buildingParams,
      windResult,
      emergencyResult,
      showProposedBuilding = true,
      onSelectParcel,
      mode = "overview",
    } = options;

    const t = window.AUA_I18N[language];

    // Clean real Syrdarya map without extra text overlay

    // 2. Parcel Zones (clear light borders so map stays uncluttered)
    window.AUA_DATA.PARCEL_ZONES.forEach((parcel) => {
      const isSelected = parcel.id === selectedParcelId;
      const poly = L.polygon(parcel.polygon, {
        color: isSelected ? "#38BDF8" : "#475569",
        weight: isSelected ? 2.2 : 1.1,
        fillColor: isSelected ? "#38BDF8" : "#1e3a5f",
        fillOpacity: isSelected ? 0.16 : 0.06,
      });

      poly.bindPopup(
        `<div style="min-width:160px">
          <div style="font-weight:600;color:#ffffff;margin-bottom:2px">${parcel.name[language]}</div>
          <div style="font-size:11px;color:#94a3b8">${parcel.district[language]}</div>
        </div>`
      );

      if (onSelectParcel && mode === "overview") {
        poly.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectParcel(parcel.id);
        });
      }
      poly.addTo(group);

      const dotIcon = L.divIcon({
        className: "custom-parcel-dot",
        html: `<div style="width:${isSelected ? 12 : 8}px;height:${isSelected ? 12 : 8}px;border-radius:999px;background:${
          isSelected ? "#38BDF8" : "#94a3b8"
        };border:2px solid #080E1A;"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      });

      const marker = L.marker(parcel.center, { icon: dotIcon });
      marker.bindTooltip(parcel.name[language], { direction: "top", offset: [0, -6] });
      if (onSelectParcel) {
        marker.on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectParcel(parcel.id);
        });
      }
      marker.addTo(group);
    });

    // 3. OMC & Fire Station Routes (Clean & Uncluttered: show only blocked roads + active routes!)
    if (emergencyResult) {
      const nodeMap = new Map(window.AUA_DATA.ROAD_NODES.map((n) => [n.id, n]));
      const blockedSet = new Set(emergencyResult.blockedEdgeIds || []);

      // Show only blocked segments in red dashed so the map stays clean & readable
      window.AUA_DATA.ROAD_EDGES.forEach((edge) => {
        if (!blockedSet.has(edge.id)) return;
        const a = nodeMap.get(edge.from);
        const b = nodeMap.get(edge.to);
        if (!a || !b) return;
        L.polyline([[a.lat, a.lng], [b.lat, b.lng]], {
          color: "#F87171",
          weight: 4,
          opacity: 0.95,
          dashArray: "6 6",
        })
          .bindTooltip(`${edge.name[language]} (✕)`, { sticky: true })
          .addTo(group);
      });

      // Fire Route (Orange)
      if (emergencyResult.fireRoute.reachable && emergencyResult.fireRoute.pathCoordinates.length > 1) {
        L.polyline(emergencyResult.fireRoute.pathCoordinates, {
          color: "#FB923C",
          weight: 4,
          opacity: 0.92,
        })
          .bindTooltip(
            `${t.simulator.emergency.fireTitle}: ${emergencyResult.fireRoute.distanceKm} ${t.common.km} (${emergencyResult.fireRoute.etaMinutes} ${t.common.min})`,
            { sticky: true }
          )
          .addTo(group);
      }

      // OMC Route (Emerald Green)
      if (emergencyResult.omcRoute.reachable && emergencyResult.omcRoute.pathCoordinates.length > 1) {
        L.polyline(emergencyResult.omcRoute.pathCoordinates, {
          color: "#22C55E",
          weight: 3.6,
          opacity: 0.92,
          dashArray: "8 5",
        })
          .bindTooltip(
            `${t.simulator.emergency.omcTitle}: ${emergencyResult.omcRoute.distanceKm} ${t.common.km} (${emergencyResult.omcRoute.etaMinutes} ${t.common.min})`,
            { sticky: true }
          )
          .addTo(group);
      }

      // Clear Landmark Pins for FIRE & OMC
      window.AUA_DATA.ROAD_NODES.filter(
        (n) => n.type === "fire_station" || n.type === "omc"
      ).forEach((station) => {
        const isFire = station.type === "fire_station";
        const badgeText = isFire ? (language === "en" ? "🚒 Fire Station" : language === "ru" ? "🚒 Пожарная" : "🚒 Өрт сөндіру") : (language === "en" ? "🏥 Med Center" : language === "ru" ? "🏥 Медцентр" : "🏥 Мед. орталық");
        const icon = L.divIcon({
          className: "station-pin",
          html: `<div style="padding:3px 8px;border-radius:7px;background:${
            isFire ? "#EA580C" : "#15803D"
          };color:#fff;font-size:11px;font-weight:700;white-space:nowrap;border:1.5px solid #ffffff;box-shadow:0 3px 12px rgba(0,0,0,0.65)">${badgeText}</div>`,
          iconSize: [105, 24],
          iconAnchor: [52, 12],
        });
        L.marker([station.lat, station.lng], { icon })
          .bindTooltip(station.name[language])
          .addTo(group);
      });
    }

    // 4. Proposed Building + Automatic 3 Kyzylorda Winds + Stagnation / Cooling Zone
    if (buildingParams && showProposedBuilding) {
      const footprint = window.AUA_SIM.computeBuildingFootprintPolygon(
        buildingParams.lat,
        buildingParams.lng,
        buildingParams.width,
        buildingParams.length,
        buildingParams.rotation
      );

      // Show Red Stagnation/Heat Wake Circle if safety is low, or Cool Blue Breeze Halo if safe
      const isBadAirflow = windResult && windResult.tempDeltaC > 0.5;
      const wakeRad = ((45 + 180) * Math.PI) / 180; // Downwind of dominant NE wind
      const wakeCenter = [
        buildingParams.lat + Math.cos(wakeRad) * 0.0014,
        buildingParams.lng + Math.sin(wakeRad) * 0.0019,
      ];

      L.circle(wakeCenter, {
        radius: isBadAirflow ? 195 : 145,
        color: isBadAirflow ? "#F87171" : "#2DD4BF",
        weight: 1.5,
        fillColor: isBadAirflow ? "#EF4444" : "#14B8A6",
        fillOpacity: isBadAirflow ? 0.28 : 0.16,
      })
        .bindTooltip(isBadAirflow ? t.legend.stagnation : t.legend.coolWind)
        .addTo(group);

      // Optional NW Green Belt Shelterbelt (Protects courtyard from Aral NW dust storms)
      if (buildingParams.greenBelt) {
        const gbLine = [
          [buildingParams.lat + 0.00145, buildingParams.lng - 0.00045],
          [buildingParams.lat + 0.00045, buildingParams.lng - 0.00195],
        ];
        L.polyline(gbLine, {
          color: "#22C55E",
          weight: 7,
          opacity: 0.85,
          lineCap: "round",
        })
          .bindTooltip(`🌳 ${t.legend.greenBelt}`, { sticky: true })
          .addTo(group);

        for (let k = 0; k <= 4; k++) {
          const frac = k / 4;
          const tLat = gbLine[0][0] + (gbLine[1][0] - gbLine[0][0]) * frac;
          const tLng = gbLine[0][1] + (gbLine[1][1] - gbLine[0][1]) * frac;
          L.circleMarker([tLat, tLng], {
            radius: 5,
            color: "#052e16",
            weight: 1.5,
            fillColor: "#4ADE80",
            fillOpacity: 1,
          })
            .bindTooltip(`🌳 ${t.legend.greenBelt}`)
            .addTo(group);
        }
      }

      // Proposed Building Footprint
      L.polygon(footprint, {
        color: "#FACC15",
        weight: 2.6,
        fillColor: "#38BDF8",
        fillOpacity: 0.65,
      })
        .bindTooltip(`${buildingParams.name} (${buildingParams.floors} ${t.common.floors} · ${buildingParams.rotation}°)`, {
          direction: "top",
        })
        .addTo(group);

      // Draw Automatic 3 Kyzylorda Winds around the building!
      const modeFilter = buildingParams.windMode || "auto";
      const windsToShow =
        modeFilter === "auto"
          ? window.AUA_DATA.KYZYLORDA_WINDS
          : window.AUA_DATA.KYZYLORDA_WINDS.filter((w) => w.id === modeFilter);

      windsToShow.forEach((w, idx) => {
        const offset = (idx - 1) * 0.0005;
        drawWindArrowOnMap(
          group,
          buildingParams.lat,
          buildingParams.lng,
          w.directionDeg,
          w.color,
          t.winds[w.id],
          offset,
          offset
        );
      });
    }
  }

  function invalidateAllMaps() {
    Object.values(maps).forEach((inst) => {
      if (inst && inst.map) setTimeout(() => inst.map.invalidateSize(), 80);
    });
  }

  // =========================================================================
  // THREE.JS 3D AERODYNAMIC MODEL (Locked until clicked, NO auto-spin)
  // =========================================================================
  function initThree(containerId) {
    if (threeState) return threeState;
    const container = document.getElementById(containerId);
    if (!container || typeof THREE === "undefined") return null;

    const width = container.clientWidth || 480;
    const height = container.clientHeight || 350;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#091121");

    const camera = new THREE.PerspectiveCamera(44, width / height, 1, 900);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x94a3b8, 0.95));
    const keyLight = new THREE.DirectionalLight(0x38bdf8, 1.2);
    keyLight.position.set(80, 120, 70);
    scene.add(keyLight);

    scene.add(new THREE.GridHelper(220, 22, 0x1e3a5f, 0x13233b));

    // Neighbor context blocks
    const ctxMat = new THREE.MeshStandardMaterial({ color: 0x16253d, roughness: 0.85 });
    [
      { x: -62, z: -48, w: 22, d: 34, h: 18 },
      { x: 64, z: -52, w: 26, d: 24, h: 24 },
      { x: -66, z: 46, w: 30, d: 22, h: 15 },
      { x: 62, z: 52, w: 24, d: 36, h: 21 },
    ].forEach((b) => {
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const mesh = new THREE.Mesh(geo, ctxMat);
      mesh.position.set(b.x, b.h / 2, b.z);
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x2b4368 })));
      scene.add(mesh);
    });

    const proposedGroup = new THREE.Group();
    const windGroup = new THREE.Group();
    scene.add(proposedGroup);
    scene.add(windGroup);

    const orbit = { yaw: 0.72, pitch: 0.52, distance: 155, dragging: false, lastX: 0, lastY: 0, unlocked: false };

    function renderFrame() {
      camera.position.x = orbit.distance * Math.cos(orbit.pitch) * Math.sin(orbit.yaw);
      camera.position.y = orbit.distance * Math.sin(orbit.pitch);
      camera.position.z = orbit.distance * Math.cos(orbit.pitch) * Math.cos(orbit.yaw);
      camera.lookAt(0, 14, 0);
      renderer.render(scene, camera);
    }

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", (e) => {
      if (!orbit.unlocked) return;
      orbit.dragging = true;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
    });
    window.addEventListener("pointermove", (e) => {
      if (!orbit.unlocked || !orbit.dragging) return;
      orbit.yaw -= (e.clientX - orbit.lastX) * 0.008;
      orbit.pitch = Math.max(0.18, Math.min(1.35, orbit.pitch + (e.clientY - orbit.lastY) * 0.008));
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
      renderFrame();
    });
    window.addEventListener("pointerup", () => { orbit.dragging = false; });
    dom.addEventListener("wheel", (e) => {
      if (!orbit.unlocked) return;
      e.preventDefault();
      orbit.distance = Math.max(70, Math.min(270, orbit.distance + e.deltaY * 0.12));
      renderFrame();
    }, { passive: false });

    const handleResize = () => {
      if (!container.clientWidth) return;
      const w = container.clientWidth;
      const h = container.clientHeight || 350;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderFrame();
    };
    window.addEventListener("resize", handleResize);

    renderFrame();
    threeState = { container, camera, renderer, proposedGroup, windGroup, orbit, renderFrame, handleResize };
    return threeState;
  }

  function setThreeInteractive(unlocked) {
    if (threeState) {
      threeState.orbit.unlocked = unlocked;
      if (!unlocked) threeState.orbit.dragging = false;
    }
  }

  function updateThreePreview(containerId, params, showAfter, windResult) {
    const st = initThree(containerId);
    if (!st) return;

    const { proposedGroup, windGroup } = st;
    while (proposedGroup.children.length > 0) proposedGroup.remove(proposedGroup.children[0]);
    while (windGroup.children.length > 0) windGroup.remove(windGroup.children[0]);

    const h = Math.max(8, params.height);
    const w = Math.max(10, params.width);
    const l = Math.max(12, params.length);
    const rotRad = (-params.rotation * Math.PI) / 180;
    const safety = windResult ? windResult.safetyScore : 70;

    if (showAfter) {
      const accentHex = safety < 48 ? 0xf87171 : safety < 68 ? 0xfacc15 : 0x2dd4bf;
      const bodyGeo = new THREE.BoxGeometry(l, h, w);
      const bodyMesh = new THREE.Mesh(
        bodyGeo,
        new THREE.MeshStandardMaterial({ color: 0x163252, roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.93 })
      );
      bodyMesh.position.y = h / 2;
      bodyMesh.rotation.y = rotRad;
      bodyMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(bodyGeo), new THREE.LineBasicMaterial({ color: accentHex })));

      const step = h / Math.max(params.floors, 1);
      const bandMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
      for (let i = 1; i < params.floors; i++) {
        const yPos = -h / 2 + i * step;
        const pts = [
          new THREE.Vector3(-l / 2 - 0.1, yPos, -w / 2 - 0.1),
          new THREE.Vector3(l / 2 + 0.1, yPos, -w / 2 - 0.1),
          new THREE.Vector3(l / 2 + 0.1, yPos, w / 2 + 0.1),
          new THREE.Vector3(-l / 2 - 0.1, yPos, w / 2 + 0.1),
          new THREE.Vector3(-l / 2 - 0.1, yPos, -w / 2 - 0.1),
        ];
        bodyMesh.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), bandMat));
      }
      proposedGroup.add(bodyMesh);

      // Downwind stagnation (red) or cooling breeze (teal) ground zone
      const zoneColor = windResult && windResult.tempDeltaC > 0.5 ? 0xf87171 : 0x2dd4bf;
      const zoneDisc = new THREE.Mesh(
        new THREE.CircleGeometry(Math.max(l, w) * 0.65, 28),
        new THREE.MeshBasicMaterial({ color: zoneColor, transparent: true, opacity: 0.2, side: THREE.DoubleSide })
      );
      zoneDisc.rotation.x = -Math.PI / 2;
      zoneDisc.position.set(-22, 0.12, 22);
      proposedGroup.add(zoneDisc);

      // Optional 3D Green Belt Trees along the NW storm-facing side!
      if (params.greenBelt) {
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
        const crownMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7 });
        const crownMat2 = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75 });
        const treeCount = 7;
        for (let i = 0; i < treeCount; i++) {
          const offset = (i - (treeCount - 1) / 2) * 14;
          // Diagonal NW shelterbelt row facing (-X, -Z)
          const tx = -36 + offset * 0.7;
          const tz = -36 - offset * 0.7;

          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 6, 6), trunkMat);
          trunk.position.set(tx, 3, tz);
          proposedGroup.add(trunk);

          const crown = new THREE.Mesh(new THREE.ConeGeometry(5.5, 13, 7), i % 2 === 0 ? crownMat : crownMat2);
          crown.position.set(tx, 11.5, tz);
          proposedGroup.add(crown);
        }
      }
    } else {
      const ghost = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(l, 2, w)),
        new THREE.LineBasicMaterial({ color: 0x2dd4bf })
      );
      ghost.position.y = 1;
      ghost.rotation.y = rotRad;
      proposedGroup.add(ghost);
    }

    // 3 Kyzylorda Wind Arrows in 3D!
    const modeFilter = params.windMode || "auto";
    const windsToDraw =
      modeFilter === "auto"
        ? window.AUA_DATA.KYZYLORDA_WINDS
        : window.AUA_DATA.KYZYLORDA_WINDS.filter((wi) => wi.id === modeFilter);

    windsToDraw.forEach((wi) => {
      const blowRad = ((wi.directionDeg + 180) * Math.PI) / 180;
      const dir = new THREE.Vector3(Math.sin(blowRad), 0, -Math.cos(blowRad)).normalize();
      const arrowLen = wi.role === "storm" ? 36 : 26;
      const hex = parseInt(wi.color.replace("#", ""), 16);
      [-24, 24].forEach((lat) => {
        const perp = new THREE.Vector3(-dir.z, 0, dir.x);
        const origin = dir.clone().multiplyScalar(-74).add(perp.multiplyScalar(lat)).add(new THREE.Vector3(0, wi.role === "storm" ? 18 : 10, 0));
        windGroup.add(new THREE.ArrowHelper(dir, origin, arrowLen, hex, 7, 4.5));
      });
    });

    st.handleResize();
    st.renderFrame();
  }

  // =========================================================================
  // COLORFUL CHART.JS DIAGRAMS
  // =========================================================================
  function renderTrendChart(canvasId, history, language) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    const ctx = canvas.getContext("2d");
    const t = window.AUA_I18N[language];

    const ordered = [...history].slice(0, 6).reverse();
    const labels = ordered.map((r, i) => `#${i + 1} ${r.parameters.name.slice(0, 9)}`);

    const gTeal = ctx.createLinearGradient(0, 0, 0, 210);
    gTeal.addColorStop(0, "rgba(45, 212, 191, 0.34)");
    gTeal.addColorStop(1, "rgba(45, 212, 191, 0.01)");

    const gCyan = ctx.createLinearGradient(0, 0, 0, 210);
    gCyan.addColorStop(0, "rgba(56, 189, 248, 0.38)");
    gCyan.addColorStop(1, "rgba(56, 189, 248, 0.01)");

    if (charts[canvasId]) charts[canvasId].destroy();
    charts[canvasId] = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          { label: t.common.before, data: ordered.map((r) => r.beforeOverallSafetyScore), borderColor: "#2DD4BF", backgroundColor: gTeal, borderWidth: 2, tension: 0.38, fill: true, pointRadius: 3 },
          { label: t.common.after, data: ordered.map((r) => r.overallSafetyScore), borderColor: "#38BDF8", backgroundColor: gCyan, borderWidth: 2.4, tension: 0.38, fill: true, pointRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: "#cbd5e1", font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: "#94a3b8", font: { size: 11 } }, grid: { display: false } },
          y: { min: 0, max: 100, ticks: { color: "#94a3b8", font: { size: 11 } }, grid: { color: "rgba(148,163,184,0.12)" } },
        },
      },
    });
  }

  function renderThreeWindsChart(canvasId, sim, language) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    const ctx = canvas.getContext("2d");

    const labels =
      language === "kz"
        ? ["СШ (42%)", "Шығыс (28%)", "СБ Боран (19%)"]
        : language === "ru"
        ? ["СВ (42%)", "Восток (28%)", "СЗ Буря (19%)"]
        : ["NE (42%)", "East (28%)", "NW Storm (19%)"];

    const ne = sim.wind.perWind.find((w) => w.id === "ne");
    const e = sim.wind.perWind.find((w) => w.id === "e");
    const nw = sim.wind.perWind.find((w) => w.id === "nw");

    if (charts[canvasId]) charts[canvasId].destroy();
    charts[canvasId] = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "%",
            data: [ne.score, e.score, nw.score],
            backgroundColor: ["#38BDF8", "#2DD4BF", "#F87171"],
            borderRadius: 6,
            maxBarThickness: 42,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#cbd5e1", font: { size: 11 } }, grid: { display: false } },
          y: { min: 0, max: 100, ticks: { color: "#94a3b8", font: { size: 11 } }, grid: { color: "rgba(148,163,184,0.12)" } },
        },
      },
    });
  }

  function renderCompareChart(canvasId, runA, runB, language) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined") return;
    const ctx = canvas.getContext("2d");
    const t = window.AUA_I18N[language];

    if (charts[canvasId]) charts[canvasId].destroy();
    charts[canvasId] = new Chart(ctx, {
      type: "bar",
      data: {
        labels: ["Overall", "3 Winds", "Storm Shield", "OMC / Fire"],
        datasets: [
          {
            label: `${t.insights.runALabel}: ${runA.parameters.name}`,
            data: [runA.overallSafetyScore, runA.wind.weightedAll3Score, runA.wind.stormShieldScore, runA.emergency.proximityScore],
            backgroundColor: "#38BDF8",
            borderRadius: 6,
            maxBarThickness: 28,
          },
          {
            label: `${t.insights.runBLabel}: ${runB.parameters.name}`,
            data: [runB.overallSafetyScore, runB.wind.weightedAll3Score, runB.wind.stormShieldScore, runB.emergency.proximityScore],
            backgroundColor: "#A78BFA",
            borderRadius: 6,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: "#cbd5e1", font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: "#cbd5e1", font: { size: 11 } }, grid: { display: false } },
          y: { min: 0, max: 100, ticks: { color: "#94a3b8", font: { size: 11 } }, grid: { color: "rgba(148,163,184,0.12)" } },
        },
      },
    });
  }

  return {
    renderMapLayers,
    setMapInteractive,
    setBasemapMode,
    invalidateAllMaps,
    updateThreePreview,
    setThreeInteractive,
    renderTrendChart,
    renderThreeWindsChart,
    renderCompareChart,
  };
})();
