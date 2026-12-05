window.AUA_SERVICES = (function () {
  const SETTINGS_KEY = "aua_jol_ai_settings_v1";
  let sbClient = null, lastUrl = "", lastKey = "";

  function loadSettings() {
    try {
      const p = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
      return { geminiApiKey: p.geminiApiKey || "", supabaseUrl: p.supabaseUrl || "", supabaseAnonKey: p.supabaseAnonKey || "" };
    } catch { return { geminiApiKey: "", supabaseUrl: "", supabaseAnonKey: "" }; }
  }

  function saveSettings(s) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch {}
    sbClient = null;
  }

  function getSupabase() {
    const s = loadSettings();
    if (!s.supabaseUrl || !s.supabaseAnonKey || typeof window.supabase === "undefined") return null;
    if (!sbClient || lastUrl !== s.supabaseUrl || lastKey !== s.supabaseAnonKey) {
      sbClient = window.supabase.createClient(s.supabaseUrl, s.supabaseAnonKey);
      lastUrl = s.supabaseUrl; lastKey = s.supabaseAnonKey;
    }
    return sbClient;
  }

  function isSupabaseActive() {
    const s = loadSettings();
    return Boolean(s.supabaseUrl && s.supabaseAnonKey && typeof window.supabase !== "undefined");
  }

  async function saveSimulationToSupabase(run) {
    const c = getSupabase();
    if (!c) return false;
    try {
      const { error } = await c.from("simulations").upsert({
        id: run.id, created_at: run.createdAt, parcel_id: run.parcelId, parcel_name: run.parcelName,
        building_name: run.parameters.name, parameters: run.parameters, wind_result: run.wind,
        emergency_result: run.emergency, overall_safety_score: run.overallSafetyScore, risk_level: run.riskLevel,
      });
      return !error;
    } catch { return false; }
  }

  async function saveReportToSupabase(rep) {
    const c = getSupabase();
    if (!c) return false;
    try {
      const { error } = await c.from("ai_reports").upsert({
        id: rep.id, simulation_id: rep.simulationId, created_at: rep.createdAt, language: rep.language,
        provider: rep.providerLabel, used_live_llm: rep.usedLiveLlm, report_json: rep,
      });
      return !error;
    } catch { return false; }
  }

  async function fetchSimulationsFromSupabase() {
    const c = getSupabase();
    if (!c) return null;
    try {
      const { data, error } = await c.from("simulations").select("*").order("created_at", { ascending: false }).limit(20);
      if (error || !data) return null;
      return data.map((row) => ({
        id: row.id, createdAt: row.created_at, parcelId: row.parcel_id, parcelName: row.parcel_name,
        parameters: row.parameters, blockedEdgeIds: row.emergency_result?.blockedEdgeIds || [],
        wind: row.wind_result, emergency: row.emergency_result,
        overallSafetyScore: Number(row.overall_safety_score),
        beforeOverallSafetyScore: Number(row.wind_result?.beforeSafetyScore || 75),
        riskLevel: row.risk_level,
      }));
    } catch { return null; }
  }

  async function callBrowserGemini(apiKey, sim, language) {
    const langName = language === "kz" ? "Kazakh (Қазақ тілі)" : language === "ru" ? "Russian (Русский)" : "English";
    const sys = [
      "You are AUA-JOL AI for Kyzylorda Left Bank.",
      `Respond STRICTLY in ${langName}. Use ONLY provided numbers, never invent facts.`,
      'Return ONLY JSON: {"executiveSummary":"...","keyRisks":["...","...","..."],"recommendations":["...","...","..."],"moduleNotes":{"cooling":"...","storm":"...","emergency":"..."}}',
    ].join("\n");
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(sim) }] }],
        generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
      }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    const raw = (data?.candidates?.[0]?.content?.parts?.[0]?.text || "").replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(raw);
    return {
      id: `rep-${Date.now()}`, simulationId: sim.id, createdAt: new Date().toISOString(), language,
      usedLiveLlm: true, providerLabel: "Google Gemini",
      notice: language === "kz" ? "Тікелей Gemini API арқылы жасалды." : language === "ru" ? "Сформировано через Gemini API." : "Generated via live Gemini API.",
      executiveSummary: String(parsed.executiveSummary || ""),
      keyRisks: (parsed.keyRisks || []).map(String),
      recommendations: (parsed.recommendations || []).map(String),
      moduleNotes: { cooling: String(parsed.moduleNotes?.cooling || ""), storm: String(parsed.moduleNotes?.storm || ""), emergency: String(parsed.moduleNotes?.emergency || "") },
    };
  }

  async function requestAiReport(sim, language) {
    if (window.location.protocol.startsWith("http")) {
      try {
        const res = await fetch("/api/ai-report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ simulation: sim, language }) });
        if (res.ok) {
          const data = await res.json();
          if (data && data.fallback === false && data.report) { void saveReportToSupabase(data.report); return data.report; }
        }
      } catch {}
    }
    const s = loadSettings();
    if (s.geminiApiKey) {
      try { const rep = await callBrowserGemini(s.geminiApiKey, sim, language); void saveReportToSupabase(rep); return rep; }
      catch (err) { return window.AUA_SIM.generateDeterministicReport(sim, language, `API Fallback (${err?.message || "error"})`); }
    }
    return window.AUA_SIM.generateDeterministicReport(sim, language);
  }

  return { loadSettings, saveSettings, isSupabaseActive, saveSimulationToSupabase, saveReportToSupabase, fetchSimulationsFromSupabase, requestAiReport };
})();
