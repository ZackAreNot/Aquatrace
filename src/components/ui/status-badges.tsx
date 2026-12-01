import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FlaskConical,
  Loader2,
  WifiOff,
  XCircle,
} from "lucide-react";
import { Badge } from "./badge";

export function OnlineBadge({ online }: { online: boolean }) {
  return online ? (
    <Badge variant="success">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      Online
    </Badge>
  ) : (
    <Badge variant="danger">
      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
      Offline
    </Badge>
  );
}

export function SimulationBadge({ isSimulated }: { isSimulated: boolean }) {
  if (!isSimulated) return null;
  return (
    <Badge variant="simulation" title="Data berasal dari perangkat simulasi">
      <FlaskConical className="h-3 w-3" />
      Simulasi
    </Badge>
  );
}

export function SessionStatusBadge({
  status,
  finishAckDelayed,
}: {
  status: string;
  finishAckDelayed?: boolean;
}) {
  switch (status) {
    case "pending":
      return (
        <Badge variant="warning">
          <Clock className="h-3 w-3" />
          Menunggu
        </Badge>
      );
    case "active":
      return (
        <Badge variant="default">
          <Loader2 className="h-3 w-3 animate-spin" />
          Mengukur
        </Badge>
      );
    case "finishing":
      return (
        <Badge variant="warning">
          <Clock className="h-3 w-3" />
          {finishAckDelayed ? "Tertunda" : "Mengakhiri"}
        </Badge>
      );
    case "completed":
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" />
          Selesai
        </Badge>
      );
    case "disconnected":
      return (
        <Badge variant="danger">
          <WifiOff className="h-3 w-3" />
          Terputus
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="danger">
          <XCircle className="h-3 w-3" />
          Gagal
        </Badge>
      );
    default:
      return <Badge variant="neutral">{status}</Badge>;
  }
}

export function QualityBadge({ quality }: { quality: string }) {
  switch (quality) {
    case "valid":
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" />
          Valid
        </Badge>
      );
    case "fault":
      return (
        <Badge variant="danger">
          <XCircle className="h-3 w-3" />
          Gagal
        </Badge>
      );
    case "out_of_sensor_range":
      return (
        <Badge variant="warning">
          <AlertTriangle className="h-3 w-3" />
          Di Luar Batas
        </Badge>
      );
    case "missing":
      return (
        <Badge variant="neutral">
          <Clock className="h-3 w-3" />
          Hilang
        </Badge>
      );
    default:
      return <Badge variant="neutral">{quality}</Badge>;
  }
}

export function SensorHealthBadge({ health }: { health: string }) {
  if (health === "ok") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Normal
      </span>
    );
  }
  if (health === "fault") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        Gangguan
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
      Belum dicek
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  if (role === "admin") {
    return <Badge variant="default">Admin</Badge>;
  }
  if (role === "operator") {
    return <Badge variant="info">Operator</Badge>;
  }
  return <Badge variant="neutral">Peninjau</Badge>;
}

export function CommandStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "queued":
      return <Badge variant="neutral">Antre</Badge>;
    case "sent":
      return <Badge variant="info">Terkirim</Badge>;
    case "accepted":
      return <Badge variant="default">Diterima</Badge>;
    case "completed":
      return <Badge variant="success">Selesai</Badge>;
    case "failed":
      return <Badge variant="danger">Gagal</Badge>;
    case "expired":
      return <Badge variant="warning">Kedaluwarsa</Badge>;
    default:
      return <Badge variant="neutral">{status}</Badge>;
  }
}
