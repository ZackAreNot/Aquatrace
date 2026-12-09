import { useMemo, useState, type ReactNode } from "react";
import { useAction } from "convex/react";
import { Droplet, Fish, LoaderCircle, Sparkles, Waves } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import {
  FRESHWATER_HABITAT_PH,
  FRESHWATER_TDS_PPM,
  NEUTRAL_PH,
  summarizeWaterReadings,
} from "../../convex/lib/waterInsights";
import { Button } from "@/components/ui/button";
import { extractErrorMessage } from "@/lib/utils";

type SensorStats = ReturnType<typeof summarizeWaterReadings>["temperature"];

function formatValue(value: number, digits = 2) {
  return value.toLocaleString("id-ID", { maximumFractionDigits: digits });
}

const percentages = new Intl.NumberFormat("id-ID", {
  style: "percent",
  maximumFractionDigits: 1,
});

function share(count: number, total: number) {
  return percentages.format(count / total);
}

function formatDuration(ms: number) {
  const seconds = Math.floor(ms / 1_000);
  if (seconds === 0) return "kurang dari 1 detik";
  const minutes = Math.floor(seconds / 60);
  return minutes > 0 ? `${minutes} menit ${seconds % 60} detik` : `${seconds} detik`;
}

function ReadingCard({ name, stats, unit = "", digits = 2, description }: {
  name: string;
  stats: SensorStats;
  unit?: string;
  digits?: number;
  description: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 p-4">
      <h4 className="text-sm font-extrabold text-navy">{name}</h4>
      {stats.mean === null ? (
        <p className="mt-2 text-sm text-slate-600">Belum ada pembacaan valid.</p>
      ) : (
        <>
          <p className="mt-1 font-mono text-2xl font-bold text-navy">
            {formatValue(stats.mean, digits)}
            {unit && <span className="ml-1 text-xs font-semibold text-slate-600">{unit}</span>}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {stats.count === 1 ? "1 pembacaan valid" : `Rerata dari ${stats.count} pembacaan valid`}
          </p>
          {stats.count > 1 && stats.min !== null && stats.max !== null && (
            <p className="mt-1 text-xs text-slate-600">
              Min–maks {formatValue(stats.min, digits)}–{formatValue(stats.max, digits)} {unit}
            </p>
          )}
          <p className="mt-3 border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-700">
            {description}
          </p>
        </>
      )}
    </div>
  );
}

function describePh(ph: ReturnType<typeof summarizeWaterReadings>["ph"]) {
  if (ph.count === 0) return "pH belum terukur";
  if (ph.acidic > ph.count / 2) return "pH cenderung asam";
  if (ph.basic > ph.count / 2) return "pH cenderung basa";
  if (ph.acidic + ph.basic === 0) return "pH berada di angka 7";
  return "pH bervariasi";
}

function WaterUseCard({ title, icon: Icon, result, caution = false, children }: {
  title: string;
  icon: typeof Droplet;
  result: string;
  caution?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <h5 className="flex items-center gap-2 text-xs font-bold text-slate-600">
        <Icon className="size-4" aria-hidden="true" />{title}
      </h5>
      <p className={`mt-2 text-sm font-extrabold ${caution ? "text-amber-900" : "text-navy"}`}>
        {result}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-slate-700">{children}</p>
    </div>
  );
}

export function WaterInsights({ session, readings, canGenerate, aiEnabled }: {
  session: Doc<"samplingSessions">;
  readings: Doc<"readings">[];
  canGenerate: boolean;
  aiEnabled: boolean;
}) {
  const generate = useAction(api.waterAi.generate);
  const stats = useMemo(() => summarizeWaterReadings(readings), [readings]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assessment = session.aiSummary?.assessment;
  const hasOldAnalysis = Boolean(session.aiSummary?.analysis || session.aiSummary?.context || session.aiSummary?.priorities || session.aiSummary?.highlights);
  const { ph, tds, temperature } = stats;
  const hasReadings = ph.count > 0 || tds.count > 0 || temperature.count > 0;
  const phDescription = describePh(ph);
  const tdsDescription = tds.mean === null
    ? "Kadar zat terlarut belum terukur"
    : tds.mean < FRESHWATER_TDS_PPM
      ? "Rerata zat terlarut masih pada kisaran air tawar"
      : "Rerata zat terlarut mencapai atau melebihi batas kisaran air tawar";
  const temperatureSpread = temperature.min !== null && temperature.max !== null
    ? formatValue(temperature.max - temperature.min)
    : null;
  const neutralCount = ph.count - ph.acidic - ph.basic;
  const habitatResult = ph.count === 0
    ? "pH belum tersedia"
    : ph.max !== null && ph.max < FRESHWATER_HABITAT_PH.min
      ? "Lebih asam dari acuan habitat"
      : ph.min !== null && ph.min > FRESHWATER_HABITAT_PH.max
        ? "Lebih basa dari acuan habitat"
        : ph.freshwaterHabitat === ph.count
          ? "pH berada dalam acuan habitat"
          : "Ada pembacaan pH di luar acuan";

  const aiDetails = [
    ["Keasaman dan habitat", assessment?.keasaman],
    ["Kadar zat terlarut", assessment?.zatTerlarut],
    ["Suhu dan oksigen", assessment?.suhu],
  ] as const;

  async function handleGenerate() {
    setPending(true);
    setError(null);
    try {
      await generate({ sessionId: session._id });
    } catch (error) {
      setError(extractErrorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="page-panel space-y-5" aria-labelledby="water-profile">
      <div className="space-y-1">
        <h3 id="water-profile" className="text-base font-extrabold text-navy">Kesimpulan kondisi air</h3>
        <p className="text-sm leading-relaxed text-slate-600">
          {stats.total > 0
            ? `${stats.total} paket pembacaan · ${stats.complete} memuat pH, TDS, dan suhu valid`
            : "Sesi ini belum memiliki pembacaan."}
          {stats.durationMs > 0 && ` · ${formatDuration(stats.durationMs)}`}
          {session.isSimulated && (
            <span className="ml-2 text-xs font-bold text-blue-700">Data simulasi</span>
          )}
        </p>
      </div>

      {hasReadings && (
        <div className="rounded-xl bg-blue-50 px-4 py-3">
          <p className="text-sm font-bold text-navy">{phDescription}. {tdsDescription}.</p>
        </div>
      )}

      <div className="space-y-2.5">
        <h4 className="text-sm font-extrabold text-navy">Arti hasil bagi penggunaan air</h4>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <WaterUseCard title="Air minum" icon={Droplet} result="Jangan diminum langsung" caution>
            Keamanan untuk diminum belum terverifikasi. pH, TDS, dan suhu tidak menunjukkan keberadaan E. coli atau cemaran kimia tertentu. Untuk air dari danau atau sungai, gunakan sumber air minum yang sudah terverifikasi.
            {" "}<a className="font-semibold text-blue-700 underline" href="https://www.who.int/news-room/fact-sheets/detail/drinking-water" target="_blank" rel="noreferrer">Panduan WHO</a>
          </WaterUseCard>
          <WaterUseCard title="Berenang" icon={Waves} result="Cek advisori sebelum berenang" caution>
            Keamanan berenang belum dinilai dari pembacaan ini. Pilih lokasi yang dipantau. Hindari masuk jika lokasi ditutup atau ada peringatan setempat, air berubah warna, berbau, atau terlihat lapisan alga.
            {" "}<a className="font-semibold text-blue-700 underline" href="https://www.cdc.gov/healthy-swimming/safety/how-to-safely-visit-oceans-lakes-and-rivers.html" target="_blank" rel="noreferrer">Panduan CDC</a>
          </WaterUseCard>
          <WaterUseCard title="Habitat air tawar" icon={Fish} result={habitatResult} caution={ph.count > ph.freshwaterHabitat}>
            {ph.count > 0 && (
              <>{ph.freshwaterHabitat} dari {ph.count} pembacaan ({share(ph.freshwaterHabitat, ph.count)}) berada dalam acuan pH {formatValue(FRESHWATER_HABITAT_PH.min)}–{FRESHWATER_HABITAT_PH.max} untuk biota air tawar. </>
            )}
            {ph.count > ph.freshwaterHabitat && "Jika berlanjut, pH di luar acuan dapat memberi tekanan pada sebagian biota. "}
            Kondisi habitat juga bergantung pada jenis biota, oksigen terlarut, dan kadar amonia.
            {" "}<a className="font-semibold text-blue-700 underline" href="https://www.epa.gov/caddis/ph" target="_blank" rel="noreferrer">Acuan EPA</a>
          </WaterUseCard>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <ReadingCard
          name="pH"
          stats={ph}
          description={ph.count > 0
            ? `${share(ph.acidic, ph.count)} di bawah pH ${NEUTRAL_PH} dan ${share(ph.basic, ph.count)} di atasnya.${neutralCount > 0 ? ` ${share(neutralCount, ph.count)} tepat di pH ${NEUTRAL_PH}.` : ""}`
            : ""}
        />
        <ReadingCard
          name="TDS"
          stats={tds}
          unit="ppm"
          digits={1}
          description={tds.count > 0 && (
            <>
              {share(tds.freshwater, tds.count)} pembacaan berada di bawah {formatValue(FRESHWATER_TDS_PPM)} ppm.
              TDS memperkirakan jumlah zat terlarut. Komposisi mineral, kesadahan, dan cemaran tertentu membutuhkan pengujian tersendiri.
              {" "}<a className="font-semibold text-blue-700 underline" href="https://www.usgs.gov/water-science-school/science/water-science-glossary" target="_blank" rel="noreferrer">Acuan air tawar USGS</a>
            </>
          )}
        />
        <ReadingCard
          name="Suhu air"
          stats={temperature}
          unit="°C"
          description={(
            <>
              {temperature.count > 1 && `Selisih tertinggi dan terendah ${temperatureSpread} °C selama sesi. `}
              Air yang lebih hangat umumnya menahan lebih sedikit oksigen. Kadar oksigen terlarut belum diukur pada sesi ini.
              {" "}<a className="font-semibold text-blue-700 underline" href="https://www.usgs.gov/water-science-school/science/dissolved-oxygen-and-water" target="_blank" rel="noreferrer">Panduan USGS</a>
            </>
          )}
        />
      </div>

      {ph.count > 0 && temperature.count > 0 && (
        <details className="rounded-xl border border-slate-200 px-4 py-3 text-xs text-slate-700">
          <summary className="cursor-pointer font-bold text-navy">Kaitan pH, suhu, dan amonia</summary>
          <p className="mt-2 leading-relaxed">
            Jika amonia ada di air, pH dan suhu memengaruhi berapa banyak yang berada dalam bentuk amonia bebas, yang lebih toksik bagi ikan. AquaTrace belum mengukur kadar amonia, jadi faktor ini belum bisa dipakai untuk menyimpulkan risiko pada sampel.
            {" "}<a className="font-semibold text-blue-700 underline" href="https://www.epa.gov/caddis/ammonia" target="_blank" rel="noreferrer">Panduan EPA</a>
          </p>
        </details>
      )}

      {hasReadings && (
        <div className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h4 className="text-sm font-extrabold text-navy">Interpretasi AI sesi</h4>
              <p className="mt-1 text-xs text-slate-600">
                {assessment
                  ? "Ditulis oleh GLM 5.3 Flash dari hasil sesi ini."
                  : !aiEnabled
                    ? "Arilo belum terhubung. API key belum diatur di Convex."
                    : canGenerate
                      ? "Buat kesimpulan dan uraian makna tiap parameter."
                      : "Interpretasi sesi tersedia setelah dibuat oleh Operator atau Admin."}
              </p>
            </div>
            {aiEnabled && canGenerate && !assessment && (
              <Button size="sm" onClick={() => void handleGenerate()} disabled={pending}>
                {pending ? (
                  <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="size-4" aria-hidden="true" />
                )}
                {pending ? "Menganalisis…" : hasOldAnalysis ? "Buat interpretasi baru" : "Analisis dengan AI"}
              </Button>
            )}
          </div>
          {error && !assessment && <p role="alert" className="page-notice page-notice-warn">{error}</p>}
          <div aria-live="polite">
            {assessment && (
              <div className="space-y-3 text-sm leading-relaxed text-slate-700">
                <p className="break-words font-semibold text-navy">{assessment.kesimpulan}</p>
                <ul className="grid gap-3 lg:grid-cols-3">
                  {aiDetails.map(([label, text]) => text && (
                    <li key={label} className="rounded-lg bg-white p-3">
                      <h5 className="mb-1 text-xs font-extrabold text-navy">{label}</h5>
                      <p className="break-words">{text}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
