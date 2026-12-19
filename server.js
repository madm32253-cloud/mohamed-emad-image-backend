import express from "express";
import cors from "cors";
import "dotenv/config";

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.OPENAI_API_KEY;
const ALLOWED_ORIGINS = (process.env.FRONTEND_ORIGIN || "")
  .split(",").map((s) => s.trim()).filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    // السماح بطلبات أدوات الاختبار بلا Origin، والسماح فقط بالمواقع المحددة في الإنتاج.
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
    return callback(new Error("Origin not allowed by CORS"));
  }
}));
app.use(express.json({ limit: "32kb" }));

app.get("/health", (_req, res) => res.json({ ok: true }));

app.post("/api/generate-image", async (req, res) => {
  try {
    if (!API_KEY) {
      return res.status(500).json({ error: "OPENAI_API_KEY غير مضبوط على الخادم." });
    }

    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const allowedSizes = new Set([
      "1024x1024", "1536x1024", "1024x1536", "3840x2160", "2160x3840"
    ]);
    const allowedQualities = new Set(["high", "xhigh", "max"]);
    const size = allowedSizes.has(req.body?.size) ? req.body.size : "1024x1024";
    const quality = allowedQualities.has(req.body?.quality) ? req.body.quality : "max";

    if (!prompt) return res.status(400).json({ error: "اكتب وصف الصورة." });
    if (prompt.length > 4000) {
      return res.status(400).json({ error: "وصف الصورة طويل جداً (الحد 4000 حرف)." });
    }

    const upstream = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-image-2.5-flare",
        prompt,
        size,
        quality,
        output_format: "png",
        n: 1
      })
    });

    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const message = payload?.error?.message || `OpenAI API error (${upstream.status})`;
      return res.status(upstream.status).json({ error: message });
    }

    const imageBase64 = payload?.data?.[0]?.b64_json;
    if (!imageBase64) {
      return res.status(502).json({ error: "لم تُرجع خدمة الصور صورة صالحة." });
    }

    return res.json({ imageBase64, mimeType: "image/png" });
  } catch (error) {
    console.error("Image generation error:", error);
    return res.status(500).json({ error: "حدث خطأ داخلي أثناء توليد الصورة." });
  }
});

app.listen(PORT, () => {
  console.log(`Mohamed Emad AI image backend listening on port ${PORT}`);
});
