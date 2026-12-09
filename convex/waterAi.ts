"use node";

import { ConvexError, v } from "convex/values";
import { api, internal } from "./_generated/api";
import { action, env } from "./_generated/server";
import {
  FRESHWATER_HABITAT_PH,
  FRESHWATER_TDS_PPM,
  NEUTRAL_PH,
  summarizeWaterReadings,
} from "./lib/waterInsights";

const ENDPOINT = "https://api.arilo.id/v1/chat/completions";
const MODEL = "glm-5.3-flash";
const FACT_TOKEN = /\[([A-Z_]+)\]/g;
const OUTSIDE_SCOPE = /\b(?:minum|diminum|konsumsi|dikonsumsi|aman|berbahaya|bahaya|beracun|racun|layak|kelayakan|potabilitas|sehat|penyakit|bakteri|patogen|virus|mikroba|berenang|renang|rekreasi|polusi|tercemar|pencemaran|kontaminasi|terkontaminasi)\b/i;

function buildFacts(stats: ReturnType<typeof summarizeWaterReadings>) {
  const number = (value: number, digits = 2) => value.toLocaleString("id-ID", { maximumFractionDigits: digits });
  const facts: Record<string, string> = {
    ACUAN_PH: `pH ${number(FRESHWATER_HABITAT_PH.min)}–${number(FRESHWATER_HABITAT_PH.max)}`,
    ACUAN_TDS: `${number(FRESHWATER_TDS_PPM)} ppm`,
  };
  if (stats.ph.mean !== null) {
    facts.PH = `pH ${number(stats.ph.mean)}`;
    facts.PH_DALAM_ACUAN = `${stats.ph.freshwaterHabitat} dari ${stats.ph.count} pembacaan pH`;
  }
  if (stats.tds.mean !== null) facts.TDS = `${number(stats.tds.mean, 1)} ppm`;
  if (stats.temperature.mean !== null) facts.SUHU = `${number(stats.temperature.mean)} °C`;
  return facts;
}

function describeResults(stats: ReturnType<typeof summarizeWaterReadings>) {
  const { ph, tds, temperature } = stats;
  return {
    keasaman: ph.mean === null ? null : {
      sifatRerata: ph.mean < NEUTRAL_PH ? "asam" : ph.mean > NEUTRAL_PH ? "basa" : "netral pada skala pH",
      posisiTerhadapAcuanHabitat: ph.max !== null && ph.max < FRESHWATER_HABITAT_PH.min
        ? "semua pembacaan di bawah acuan"
        : ph.min !== null && ph.min > FRESHWATER_HABITAT_PH.max
          ? "semua pembacaan di atas acuan"
          : ph.freshwaterHabitat === ph.count
            ? "semua pembacaan dalam acuan"
            : "sebagian atau seluruh pembacaan berada di luar acuan",
    },
    zatTerlarut: tds.mean === null ? null : tds.mean < FRESHWATER_TDS_PPM
      ? "rerata di bawah batas acuan air tawar"
      : "rerata mencapai atau melebihi batas acuan air tawar",
    suhu: temperature.count === 0 ? null : temperature.count === 1 ? "satu pembacaan" : "rerata sesi",
  };
}

function renderParagraph(text: unknown, facts: Record<string, string>, required: RegExp) {
  if (typeof text !== "string" || text.length < 45 || text.length > 700 || !required.test(text)) {
    return null;
  }
  const prose = text.replace(FACT_TOKEN, "");
  if (/[\p{N}\[\]<>%]/u.test(prose) || OUTSIDE_SCOPE.test(prose) || /https?:|www\./i.test(prose)) {
    return null;
  }
  const tokens = [...text.matchAll(FACT_TOKEN)].map((match) => match[1]);
  if (tokens.some((token) => !Object.prototype.hasOwnProperty.call(facts, token))) return null;

  return text.replace(FACT_TOKEN, (_, token: string) => facts[token]).replace(/\s+/g, " ").trim();
}

export const generate = action({
  args: { sessionId: v.id("samplingSessions") },
  returns: v.null(),
  handler: async (ctx, { sessionId }): Promise<null> => {
    const detail = await ctx.runQuery(api.sessions.getSessionDetail, { sessionId });
    if (!detail || detail.session.status !== "completed") {
      throw new ConvexError("Interpretasi AI tersedia setelah sesi selesai.");
    }
    if (detail.session.aiSummary?.assessment) return null;

    const stats = summarizeWaterReadings(detail.readings);
    if (stats.ph.count + stats.tds.count + stats.temperature.count === 0) {
      throw new ConvexError("Sesi ini belum memiliki pembacaan valid.");
    }
    const facts = buildFacts(stats);
    const key = env.ARILO_API_KEY?.trim();
    if (!key) throw new ConvexError("Arilo belum terhubung. ARILO_API_KEY belum diatur di Convex.");

    const requestedAt = await ctx.runMutation(internal.sessions.reserveAiSummary, { sessionId });
    if (requestedAt === null) return null;

    const timeout = AbortSignal.timeout(45_000);
    let response: Response;
    try {
      response = await fetch(ENDPOINT, {
        method: "POST",
        redirect: "error",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        signal: timeout,
        body: JSON.stringify({
          model: MODEL,
          max_tokens: 850,
          reasoning_effort: "none",
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: [
                "Tulis penilaian akhir profil fisikokimia sampel air dalam bahasa Indonesia yang mudah dipahami. Utamakan arti hasil akhir dan alasan, tanpa menceritakan proses sensor, perubahan menit ke menit, atau daftar saran.",
                'Kembalikan JSON {"kesimpulan":"...","keasaman":"...","zatTerlarut":"...","suhu":"..."}. Tulis dua kalimat singkat per bagian. Abaikan bagian sensor jika nilainya null.',
                "Pada kesimpulan, sebutkan temuan terpenting dan hubungkan parameter yang tersedia. Gunakan minimal satu token hasil seperti [PH], [TDS], atau [SUHU]. Tulis bahwa penilaian berlaku untuk sampel ini. Jangan memberi skor mutu umum.",
                "Pada keasaman, gunakan [PH]. Jelaskan apakah pH sampel cenderung asam atau basa. Bila membahas habitat air tawar, gunakan [ACUAN_PH] dan simpulkan hanya posisi pH terhadap acuan EPA, tanpa menebak jenis, keberadaan, atau peluang hidup biota.",
                "Pada zatTerlarut, gunakan [TDS]. Bandingkan dengan [ACUAN_TDS] sebagai acuan kadar zat terlarut air tawar USGS. Jelaskan bahwa TDS mengukur perkiraan jumlah zat terlarut dan tidak menjelaskan komposisi atau kesadahan.",
                "Pada suhu, awali dengan 'Pada [SUHU],'. Jelaskan kaitan umum suhu dengan kapasitas air menahan oksigen. Kadar oksigen sebenarnya belum diukur. Jangan menggolongkan suhu sebagai wajar atau ideal. Jika membahas amonia, sebutkan bahwa kadarnya belum diukur.",
                "Gunakan penanda yang tersedia untuk menyebut nilai. Contoh format kalimat: 'Pada [PH], sampel berada di sisi asam.' Tulis penandanya sekali tanpa mengulang nilai, label pH, atau satuan di sebelahnya. Jangan tulis angka dalam bentuk apa pun.",
                "Jangan menebak kadar kimia, penyebab, organisme, risiko kesehatan, penilaian minum atau berenang. Aplikasi menampilkan arahan penggunaan secara terpisah.",
              ].join(" "),
            },
            {
              role: "user",
              content: JSON.stringify({
                hasil: describeResults(stats),
                simulasi: detail.session.isSimulated,
                penandaTersedia: Object.keys(facts).map((key) => `[${key}]`),
              }),
            },
          ],
        }),
      });
    } catch {
      if (timeout.aborted) {
        throw new ConvexError("Arilo belum merespons dalam 45 detik. Coba lagi sebentar lagi.");
      }
      throw new ConvexError("Arilo tidak dapat dijangkau. Coba lagi dalam satu menit.");
    }

    if (response.status === 401 || response.status === 403) {
      throw new ConvexError("Arilo menolak autentikasi. Periksa API key dan akses model.");
    }
    if (!response.ok) {
      throw new ConvexError(`Arilo mengembalikan HTTP ${response.status}. Coba lagi dalam satu menit.`);
    }

    let output: Record<string, unknown> | null = null;
    try {
      const payload = await response.json();
      const content: unknown = payload?.choices?.[0]?.message?.content;
      if (typeof content === "string") output = JSON.parse(content);
    } catch {
      if (timeout.aborted) {
        throw new ConvexError("Arilo belum menyelesaikan balasan dalam 45 detik. Coba lagi sebentar lagi.");
      }
      throw new ConvexError("Balasan Arilo tidak bisa dibaca. Coba lagi dalam satu menit.");
    }

    const kesimpulan = renderParagraph(output?.kesimpulan, facts, /\[(?:PH|TDS|SUHU)\]/);
    const keasaman = facts.PH ? renderParagraph(output?.keasaman, facts, /\[PH\]/) : null;
    const zatTerlarut = facts.TDS ? renderParagraph(output?.zatTerlarut, facts, /\[TDS\]/) : null;
    const suhu = facts.SUHU ? renderParagraph(output?.suhu, facts, /\[SUHU\]/) : null;
    if (!kesimpulan || (!keasaman && !zatTerlarut && !suhu)) {
      throw new ConvexError("Balasan Arilo belum sesuai dengan data sesi. Coba lagi dalam satu menit.");
    }

    await ctx.runMutation(internal.sessions.storeAiSummary, {
      sessionId,
      requestedAt,
      assessment: {
        kesimpulan,
        ...(keasaman ? { keasaman } : {}),
        ...(zatTerlarut ? { zatTerlarut } : {}),
        ...(suhu ? { suhu } : {}),
      },
    });
    return null;
  },
});
