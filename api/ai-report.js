// Vercel Serverless Function: /api/ai-report
function buildSystemPrompt(language) {
  const langName =
    language === "kz" ? "Kazakh (Қазақ тілі)" : language === "ru" ? "Russian (Русский)" : "English";
  return [
    "You are AUA-JOL AI — an AI urban aerodynamics and emergency proximity digital twin for Kyzylorda Left Bank (SolZhaghalau & Syrdarya).",
    `Respond STRICTLY in ${langName}.`,
    "CRITICAL RULES:",
    "1. Use ONLY the simulation metrics provided in the user JSON payload. Never invent real-world meteorological measurements.",
    "2. Explain the Dual-Mode Wind Algorithm clearly: AUA-JOL AI does NOT create artificial wind; it regulates existing Kyzylorda winds (NE 42%, E 28% summer heat, NW 19% Aral dust storm) to keep gentle cooling airflow (preventing heat/dust/smoke stagnation) while shielding courtyards from blizzards/dust storms.",
    "3. Evaluate proximity and Dijkstra routing to OMC (Regional Medical Center) and Fire Station.",
    '4. Return ONLY valid JSON: {"executiveSummary":"...","keyRisks":["...","...","..."],"recommendations":["...","...","..."],"moduleNotes":{"cooling":"...","storm":"...","emergency":"..."}}',
  ].join("\n");
}

function extractJson(rawText) {
  try {
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
    return JSON.parse(cleaned);
  } catch {
    const s = rawText.indexOf("{");
    const e = rawText.lastIndexOf("}");
    if (s !== -1 && e > s) {
      try { return JSON.parse(rawText.slice(s, e + 1)); } catch { return null; }
    }
    return null;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const { simulation, language = "kz" } = body;
    if (!simulation) return res.status(400).json({ error: "Missing simulation payload" });

    const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
    const geminiModel = (process.env.GEMINI_MODEL || "gemini-2.0-flash").trim();
    const openaiKey = (process.env.OPENAI_API_KEY || "").trim();
    const openaiBaseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").trim();
    const openaiModel = (process.env.OPENAI_MODEL || "gpt-4o-mini").trim();

    if (!geminiKey && !openaiKey) {
      return res.status(200).json({ fallback: true, reason: "NO_SERVER_API_KEY" });
    }

    const systemPrompt = buildSystemPrompt(language);
    const userPayload = JSON.stringify({
      parcelName: simulation.parcelName,
      building: simulation.parameters,
      overallSafetyScore: simulation.overallSafetyScore,
      wind: simulation.wind,
      emergency: {
        proximityScore: simulation.emergency.proximityScore,
        fireDistanceKm: simulation.emergency.fireRoute.distanceKm,
        fireEtaMin: simulation.emergency.fireRoute.etaMinutes,
        omcDistanceKm: simulation.emergency.omcRoute.distanceKm,
        omcEtaMin: simulation.emergency.omcRoute.etaMinutes,
        blockedRoadsCount: (simulation.blockedEdgeIds || []).length,
      },
    });

    let rawText = "";
    let providerLabel = "";

    if (geminiKey) {
      providerLabel = `Google Gemini (${geminiModel})`;
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        geminiModel
      )}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPayload }] }],
          generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
        }),
      });
      if (!r.ok) throw new Error(`Gemini HTTP ${r.status}`);
      const json = await r.json();
      rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    } else {
      providerLabel = `LLM (${openaiModel})`;
      const r = await fetch(`${openaiBaseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({
          model: openaiModel,
          temperature: 0.3,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPayload },
          ],
        }),
      });
      if (!r.ok) throw new Error(`LLM HTTP ${r.status}`);
      const json = await r.json();
      rawText = json?.choices?.[0]?.message?.content || "";
    }

    const parsed = extractJson(rawText);
    if (!parsed || !parsed.executiveSummary || !Array.isArray(parsed.keyRisks)) {
      return res.status(200).json({ fallback: true, reason: "INVALID_LLM_JSON" });
    }

    const notice =
      language === "kz"
        ? `Тікелей ${providerLabel} API арқылы нақты симуляция сандары негізінде жасалды.`
        : language === "ru"
        ? `Сформировано через живой API ${providerLabel} строго по данным симуляции.`
        : `Generated via live ${providerLabel} API strictly grounded in simulation metrics.`;

    return res.status(200).json({
      fallback: false,
      report: {
        id: `rep-${Date.now()}`,
        simulationId: simulation.id,
        createdAt: new Date().toISOString(),
        language,
        usedLiveLlm: true,
        providerLabel,
        notice,
        executiveSummary: String(parsed.executiveSummary),
        keyRisks: parsed.keyRisks.map(String),
        recommendations: (parsed.recommendations || []).map(String),
        moduleNotes: {
          cooling: String(parsed.moduleNotes?.cooling || ""),
          storm: String(parsed.moduleNotes?.storm || ""),
          emergency: String(parsed.moduleNotes?.emergency || ""),
        },
      },
    });
  } catch (err) {
    return res.status(200).json({ fallback: true, reason: err?.message || "SERVER_ERROR" });
  }
};
