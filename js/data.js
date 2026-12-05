window.AUA_DATA = {
  // Centered on Kyzylorda Left Bank (SolZhaghalau) & Syrdarya River curve
  KYZYLORDA_CENTER: [44.8158, 65.4875],

  // 3 Official Kyzylorda Meteo Winds (automatically evaluated together)
  KYZYLORDA_WINDS: [
    { id: "ne", directionDeg: 45, speedMs: 5.4, frequencyPct: 42, role: "dominant", color: "#38BDF8" },
    { id: "e", directionDeg: 90, speedMs: 4.3, frequencyPct: 28, role: "cooling", color: "#2DD4BF" },
    { id: "nw", directionDeg: 315, speedMs: 12.6, frequencyPct: 19, role: "storm", color: "#F87171" },
  ],

  // All 5 parcels placed strictly on the REAL Left Bank (west/south-west of Syrdarya River)
  PARCEL_ZONES: [
    {
      id: "solzhaghalau-north",
      name: { kz: "Сол жағалау — Солтүстік", ru: "Солжағалау — Север", en: "SolZhaghalau North" },
      district: { kz: "Өзен жағалауы (Сол жаға)", ru: "Прибрежье (Левый берег)", en: "Riverfront (Left Bank)" },
      center: [44.8218, 65.4828],
      polygon: [[44.8236, 65.4792], [44.8236, 65.4864], [44.8200, 65.4864], [44.8200, 65.4792]],
      baselineSafety: 78,
      windExposureFactor: 1.15,
    },
    {
      id: "youth-center-hub",
      name: { kz: "Жастар орталығы — Орталық", ru: "Центр молодёжи — Центр", en: "Youth Center Core" },
      district: { kz: "Сол жағалау орталығы", ru: "Центр Левого берега", en: "Left Bank Civic Core" },
      center: [44.8168, 65.4852],
      polygon: [[44.8186, 65.4816], [44.8186, 65.4888], [44.8150, 65.4888], [44.8150, 65.4816]],
      baselineSafety: 74,
      windExposureFactor: 1.05,
    },
    {
      id: "syrdarya-embankment",
      name: { kz: "Сырдария жағалауы — Шығыс", ru: "Набережная — Восток", en: "Syrdarya Embankment" },
      district: { kz: "Өзен бойы жел дәлізі", ru: "Речной ветровой коридор", en: "River Wind Corridor" },
      center: [44.8118, 65.4892],
      polygon: [[44.8136, 65.4858], [44.8136, 65.4926], [44.8100, 65.4926], [44.8100, 65.4858]],
      baselineSafety: 80,
      windExposureFactor: 1.22,
    },
    {
      id: "bolashak-south",
      name: { kz: "Болашақ — Оңтүстік", ru: "Болашак — Юг", en: "Bolashak South" },
      district: { kz: "Оңтүстік жаңа орам", ru: "Южный новый квартал", en: "South New Quarter" },
      center: [44.8082, 65.4835],
      polygon: [[44.8100, 65.4798], [44.8100, 65.4872], [44.8064, 65.4872], [44.8064, 65.4798]],
      baselineSafety: 76,
      windExposureFactor: 0.96,
    },
    {
      id: "smart-campus-west",
      name: { kz: "Ақылды кампус — Батыс", ru: "Смарт-кампус — Запад", en: "Smart Campus West" },
      district: { kz: "Батыс даму аймағы", ru: "Западная зона", en: "West Development Zone" },
      center: [44.8148, 65.4748],
      polygon: [[44.8166, 65.4712], [44.8166, 65.4784], [44.8130, 65.4784], [44.8130, 65.4712]],
      baselineSafety: 77,
      windExposureFactor: 1.02,
    },
  ],

  // Road nodes: Fire Station by main bridge + Nearby Medical Center right on Left Bank!
  ROAD_NODES: [
    {
      id: "n_fire_hq",
      name: { kz: "Өрт сөндіру бөлімі (Пожарный)", ru: "Пожарная часть №1", en: "Fire Station #1" },
      lat: 44.8245,
      lng: 65.4988,
      type: "fire_station",
    },
    {
      id: "n_omc_hq",
      name: { kz: "Мед. орталық / Жедел жәрдем (Сол жаға)", ru: "Медцентр / Скорая (Левый берег)", en: "Medical Center (Left Bank)" },
      lat: 44.8126,
      lng: 65.4816,
      type: "omc",
    },
    { id: "n_right_abay", name: { kz: "Абай даңғылы қиылысы", ru: "Перекрёсток пр. Абая", en: "Abay Ave Junction" }, lat: 44.8212, lng: 65.4985, type: "intersection" },
    { id: "n_right_zhibek", name: { kz: "Жібек Жолы көшесі", ru: "Ул. Жибек Жолы", en: "Zhibek Zholy St" }, lat: 44.8126, lng: 65.5028, type: "intersection" },
    { id: "n_bridge_north", name: { kz: "Солтүстік көпір", ru: "Северный мост", en: "North Bridge" }, lat: 44.8204, lng: 65.4922, type: "bridge" },
    { id: "n_bridge_south", name: { kz: "Оңтүстік көпір", ru: "Южный мост", en: "South Bridge" }, lat: 44.8116, lng: 65.4968, type: "bridge" },
    { id: "n_north_hub", name: { kz: "Солтүстік орам қиылысы", ru: "Северный квартал", en: "North Quarter Hub" }, lat: 44.8216, lng: 65.4835, type: "parcel_access" },
    { id: "n_civic_square", name: { kz: "Сол жағалау орталық алаңы", ru: "Центр Левого берега", en: "Left Bank Civic Core" }, lat: 44.8168, lng: 65.4856, type: "parcel_access" },
    { id: "n_east_embankment", name: { kz: "Жағалау айналмасы", ru: "Кольцо набережной", en: "Embankment Ring" }, lat: 44.8118, lng: 65.4896, type: "parcel_access" },
    { id: "n_south_avenue", name: { kz: "Болашақ даңғылы", ru: "Пр. Болашак", en: "Bolashak Ave" }, lat: 44.8084, lng: 65.4838, type: "parcel_access" },
    { id: "n_west_campus", name: { kz: "Батыс кампус кіреберісі", ru: "Западный кампус", en: "West Campus Access" }, lat: 44.8148, lng: 65.4754, type: "parcel_access" },
  ],

  ROAD_EDGES: [
    // Right bank & bridges
    { id: "e_fire_abay", from: "n_fire_hq", to: "n_right_abay", name: { kz: "Желтоқсан — Абай даңғылы", ru: "Желтоксан — пр. Абая", en: "Zheltoksan – Abay Ave" }, distanceKm: 0.45, baseSpeedKmh: 52, lanes: 4 },
    { id: "e_abay_zhibek", from: "n_right_abay", to: "n_right_zhibek", name: { kz: "Абай — Жібек Жолы", ru: "Абая — Жибек Жолы", en: "Abay – Zhibek Zholy" }, distanceKm: 1.02, baseSpeedKmh: 48, lanes: 4 },
    { id: "e_abay_bridge_n", from: "n_right_abay", to: "n_bridge_north", name: { kz: "Солтүстік көпір өткелі", ru: "Северный мост", en: "North Bridge Crossing" }, distanceKm: 0.56, baseSpeedKmh: 50, lanes: 4 },
    { id: "e_zhibek_bridge_s", from: "n_right_zhibek", to: "n_bridge_south", name: { kz: "Оңтүстік көпір өткелі", ru: "Южный мост", en: "South Bridge Crossing" }, distanceKm: 0.52, baseSpeedKmh: 50, lanes: 4 },
    // Bridge to Left Bank connectors
    { id: "e_bridge_n_north", from: "n_bridge_north", to: "n_north_hub", name: { kz: "Солтүстік даңғыл", ru: "Северный проспект", en: "North Avenue" }, distanceKm: 0.72, baseSpeedKmh: 48, lanes: 4 },
    { id: "e_bridge_n_civic", from: "n_bridge_north", to: "n_civic_square", name: { kz: "Тәуелсіздік даңғылы", ru: "Пр. Независимости", en: "Independence Ave" }, distanceKm: 0.68, baseSpeedKmh: 46, lanes: 4 },
    { id: "e_bridge_s_east", from: "n_bridge_south", to: "n_east_embankment", name: { kz: "Сырдария жағалау жолы", ru: "Набережная магистраль", en: "Embankment Road" }, distanceKm: 0.62, baseSpeedKmh: 48, lanes: 4 },
    // Left Bank Medical Center direct fast links
    { id: "e_med_civic", from: "n_omc_hq", to: "n_civic_square", name: { kz: "Мед. орталық — Орталық алаң", ru: "Медцентр — Центр", en: "Med Center – Civic Core" }, distanceKm: 0.58, baseSpeedKmh: 48, lanes: 4 },
    { id: "e_med_south", from: "n_omc_hq", to: "n_south_avenue", name: { kz: "Мед. орталық — Болашақ", ru: "Медцентр — Болашак", en: "Med Center – Bolashak" }, distanceKm: 0.52, baseSpeedKmh: 48, lanes: 4 },
    { id: "e_med_west", from: "n_omc_hq", to: "n_west_campus", name: { kz: "Мед. орталық — Кампус", ru: "Медцентр — Кампус", en: "Med Center – Campus" }, distanceKm: 0.56, baseSpeedKmh: 46, lanes: 4 },
    { id: "e_med_east", from: "n_omc_hq", to: "n_east_embankment", name: { kz: "Мед. орталық — Жағалау", ru: "Медцентр — Набережная", en: "Med Center – Embankment" }, distanceKm: 0.66, baseSpeedKmh: 46, lanes: 4 },
    // Left Bank internal street grid
    { id: "e_north_civic", from: "n_north_hub", to: "n_civic_square", name: { kz: "Сол жағалау орталық көшесі", ru: "Центральная ул.", en: "Left Bank Central St" }, distanceKm: 0.60, baseSpeedKmh: 44, lanes: 4 },
    { id: "e_north_west", from: "n_north_hub", to: "n_west_campus", name: { kz: "Батыс-Солтүстік жол", ru: "Сев.-Зап. связка", en: "NW Connector" }, distanceKm: 1.02, baseSpeedKmh: 46, lanes: 2 },
    { id: "e_civic_east", from: "n_civic_square", to: "n_east_embankment", name: { kz: "Жастар бульвары", ru: "Бульвар Молодёжи", en: "Youth Blvd" }, distanceKm: 0.65, baseSpeedKmh: 44, lanes: 4 },
    { id: "e_civic_west", from: "n_civic_square", to: "n_west_campus", name: { kz: "Кампус көшесі", ru: "Ул. Кампуса", en: "Campus Street" }, distanceKm: 0.85, baseSpeedKmh: 44, lanes: 4 },
    { id: "e_east_south", from: "n_east_embankment", to: "n_south_avenue", name: { kz: "Оңтүстік айналма", ru: "Южное полукольцо", en: "South Loop" }, distanceKm: 0.62, baseSpeedKmh: 46, lanes: 4 },
  ],

  SCENARIO_PRESETS: [
    {
      id: "risk-wall-90",
      label: { kz: "Қауіпті қабырға (12 қабат, 90°)", ru: "Опасная стена (12 эт., 90°)", en: "Wind-Blocking Wall (12 fl, 90°)" },
      params: { name: "SolZhaghalau Block A", parcelId: "youth-center-hub", windMode: "auto", floors: 12, height: 40, width: 22, length: 110, rotation: 90, lat: 44.8168, lng: 65.4852, greenBelt: false },
    },
    {
      id: "optimal-breeze",
      label: { kz: "Оңтайлы 9 қабат (Табиғи кондиционер)", ru: "Оптимальный 9-эт. (Природный кондиционер)", en: "Optimal 9-Floor Cooling Block" },
      params: { name: "Syr-Orda Residence", parcelId: "solzhaghalau-north", windMode: "auto", floors: 9, height: 30, width: 22, length: 60, rotation: 55, lat: 44.8218, lng: 65.4828, greenBelt: true },
    },
    {
      id: "storm-shield-east",
      label: { kz: "Сырдария жағалауы (14 қабат)", ru: "Набережная Сырдарьи (14 эт.)", en: "Syrdarya Embankment (14 fl)" },
      params: { name: "Syrdarya Horizon", parcelId: "syrdarya-embankment", windMode: "auto", floors: 14, height: 46, width: 24, length: 85, rotation: 35, lat: 44.8118, lng: 65.4892, greenBelt: false },
    },
    {
      id: "omc-nearby-south",
      label: { kz: "Болашақ оңтүстік (7 қабат)", ru: "Болашак южный (7 эт.)", en: "Bolashak South (7 fl)" },
      params: { name: "Bolashak Comfort", parcelId: "bolashak-south", windMode: "auto", floors: 7, height: 23, width: 20, length: 54, rotation: 50, lat: 44.8082, lng: 65.4835, greenBelt: true },
    },
  ],
};
