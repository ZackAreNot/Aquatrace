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
      <span className="h-1.5 w-1.5 rounded-full bg-[#2f7264]" />
      Online
    </Badge>
  ) : (
    <Badge variant="danger">
      <span className="h-1.5 w-1.5 rounded-full bg-[#c77066]" />
      Offline
    </Badge>
  );
}

export function SimulationBadge({
  isSimulated,
  className,
}: {
  isSimulated: boolean;
  className?: string;
}) {
  if (!isSimulated) return null;
  return (
    <Badge
      variant="simulation"
      className={className}
      title="Data berasal dari perangkat simulasi"
    >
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
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#285148]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#2f7264]" />
        Normal
      </span>
    );
  }
  if (health === "fault") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#7c3c33]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#c77066]" />
        Gangguan
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6b8492]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#b7cdd5]" />
      Belum dicek
    </span>
  );
}

export function RoleBadge({
  role,
  className,
}: {
  role: string;
  className?: string;
}) {
  if (role === "admin") {
    return (
      <Badge variant="default" className={className}>
        Admin
      </Badge>
    );
  }
  if (role === "operator") {
    return (
      <Badge variant="info" className={className}>
        Operator
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" className={className}>
      Peninjau
    </Badge>
  );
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
