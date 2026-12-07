import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { ArrowRight, ChevronDown, FlaskConical, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import meter from "@/assets/meter.webp";
import vials from "@/assets/sample-vials.webp";
import fieldMap from "@/assets/field-map.webp";
import { DashboardCharts } from "@/components/DashboardCharts";
import { SessionStatusBadge, SimulationBadge } from "@/components/ui/status-badges";
import { extractErrorMessage, formatNumber, formatRelativeTime, formatWibDateTime } from "@/lib/utils";

export function DashboardPage() {
  const user = useQuery(api.users.getCurrentUser);
  const summary = useQuery(api.sessions.getDashboardSummary);
  const ensureDemoSeed = useMutation(api.simulator.ensureDemoSeed);
  const [seeding, setSeeding] = useState(false);
  const [view, setView] = useState<"recent" | "active">("recent");
  const rows = view === "active" ? summary?.activeSessions : summary?.recentSessions;
  const needsLocation = summary?.locationCount === 0;

  async function seedSimulator() {
    setSeeding(true);
    try {
      const result = await ensureDemoSeed({});
      toast.success(`${result.createdLocations} lokasi contoh disiapkan. Perangkat simulasi siap digunakan.`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="dashboard-grid">
      <section className="ticket-strip" aria-label="Ringkasan pemantauan">
      <Link to="/devices" className="stat-ticket ticket-device">
        <span className="ticket-copy">
          <span>Perangkat online</span>
          <strong>{summary?.deviceOnlineCount ?? "—"}<small> / {summary?.deviceTotal ?? "—"}</small></strong>
          <em>{summary?.lastUpdatedAt ? formatRelativeTime(summary.lastUpdatedAt) : "Status perangkat"}</em>
        </span>
        <img src={meter} alt="" />
      </Link>
      <Link to="/sampling" className="stat-ticket ticket-sampling">
        <span className="ticket-copy">
          <span>Sesi berjalan</span>
          <strong>{summary?.activeSessions.length ?? "—"}</strong>
          <em>Pantau sampling <ArrowRight size={12} aria-hidden="true" /></em>
        </span>
        <img src={vials} alt="" />
      </Link>
      <Link to="/locations" className="stat-ticket ticket-locations">
        <span className="ticket-copy">
          <span>Titik lokasi</span>
          <strong>{summary?.locationCount ?? "—"}</strong>
          <em>Buka peta <ArrowRight size={12} aria-hidden="true" /></em>
        </span>
        <img src={fieldMap} alt="" />
      </Link>
      </section>

      <section className="desk-panel recent-panel" aria-labelledby="sesi-terbaru">
        <div className="panel-title-row">
          <div className="panel-heading">
            <h2 id="sesi-terbaru">{view === "recent" ? "Sesi terbaru" : "Sesi berjalan"}</h2>
            <p>{view === "recent" ? "Riwayat pengambilan sampel" : "Perangkat yang sedang dalam sesi"}</p>
          </div>
          <div className="session-filter">
            <select aria-label="Sesi yang ditampilkan" value={view} onChange={(e) => setView(e.target.value === "active" ? "active" : "recent")}>
              <option value="recent">Terbaru</option>
              <option value="active">Berjalan</option>
            </select>
            <ChevronDown size={13} aria-hidden="true" />
          </div>
        </div>

        {rows && rows.length > 0 ? (
          <div className="recent-scroll" tabIndex={0} role="region" aria-label="Daftar sesi">
            <table className="recent-table">
              <thead>
                <tr><th scope="col">Lokasi sampel</th><th scope="col" className="device-cell">Perangkat</th><th scope="col">Status</th><th scope="col" className="table-result">Hasil akhir</th></tr>
              </thead>
              <tbody>
                {rows.map((session) => {
                  const openSession = ["pending", "active", "finishing", "disconnected"].includes(session.status);
                  const target = openSession ? `/sampling?session=${session._id}` : `/history/${session._id}`;
                  const initials = session.operatorName.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("");
                  return (
                    <tr key={session._id}>
                      <td>
                        <div className="session-identity">
                          <span aria-hidden="true" className="operator-avatar" title={session.operatorName}>{initials}</span>
                          <div>
                            <Link to={target} title={`${session.sessionCode} · ${session.operatorName}`} aria-label={`${session.locationSnapshot.name}, sesi ${session.sessionCode}`}>{session.locationSnapshot.name}</Link>
                            <small title={formatWibDateTime(session.startedAt)}>{formatWibDateTime(session.startedAt)}</small>
                            {session.isSimulated && <span className="mobile-source"><SimulationBadge isSimulated /></span>}
                          </div>
                        </div>
                      </td>
                      <td className="device-cell"><span className="device-code">{session.deviceCode}</span>{session.isSimulated && <div><SimulationBadge isSimulated /></div>}</td>
                      <td><SessionStatusBadge status={session.status} finishAckDelayed={session.finishAckDelayed} /></td>
                      <td className="table-result">
                        {session.summary?.hasValidData ? (
                          <>
                            <strong>pH {formatNumber(session.summary.ph.finalValue, 2)}</strong>
                            <small>{formatNumber(session.summary.tds.finalValue, 0)} ppm · {formatNumber(session.summary.temperature.finalValue, 1)} °C</small>
                          </>
                        ) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="session-empty">
            <img src={vials} alt="" />
            <strong>{!rows ? "Memuat sesi…" : view === "active" ? "Belum ada sesi berjalan" : "Belum ada sesi sampling"}</strong>
            {needsLocation && user?.canOperate ? (
              <button type="button" className="seed-action" disabled={seeding} onClick={seedSimulator}>
                <FlaskConical size={14} aria-hidden="true" />{seeding ? "Menyiapkan…" : "Siapkan data simulasi"}
              </button>
            ) : rows && <p>{view === "active" ? "Sesi aktif akan muncul di sini." : "Hasil sampling pertama akan tampil di sini."}</p>}
          </div>
        )}

        <footer className="recent-footer">
          <Link to="/history">Semua riwayat <ArrowRight size={13} aria-hidden="true" /></Link>
          {user?.canOperate && (
            <Link className="start-sampling" to={needsLocation ? "/locations" : "/sampling"}>
              <Plus size={14} aria-hidden="true" />{needsLocation ? "Tambah lokasi" : "Mulai sampling"}
            </Link>
          )}
        </footer>
      </section>

      <DashboardCharts sessions={summary?.recentSessions} />
    </div>
  );
}
