import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FlaskConical,
  Loader2,
  Shield,
  UserCheck,
  Eye,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import { Badge } from "./badge";

export function OnlineBadge({ online }: { online: boolean }) {
  return online ? (
    <Badge variant="success">
      <Wifi className="h-3 w-3" />
      Online
    </Badge>
  ) : (
    <Badge variant="danger">
      <WifiOff className="h-3 w-3" />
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
          Menunggu Perangkat
        </Badge>
      );
    case "active":
      return (
        <Badge variant="default">
          <Loader2 className="h-3 w-3 animate-spin" />
          Sedang Mengukur
        </Badge>
      );
    case "finishing":
      return (
        <Badge variant="warning">
          <Clock className="h-3 w-3" />
          {finishAckDelayed ? "Mengakhiri (Tertunda)" : "Mengakhiri"}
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
          Koneksi Terputus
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
          Sensor Gagal
        </Badge>
      );
    case "out_of_sensor_range":
      return (
        <Badge variant="warning">
          <AlertTriangle className="h-3 w-3" />
          Di Luar Batas Alat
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
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" />
        Normal
      </Badge>
    );
  }
  if (health === "fault") {
    return (
      <Badge variant="danger">
        <AlertTriangle className="h-3 w-3" />
        Gangguan
      </Badge>
    );
  }
  return (
    <Badge variant="neutral">
      <Clock className="h-3 w-3" />
      Belum dicek
    </Badge>
  );
}

export function RoleBadge({ role }: { role: string }) {
  if (role === "admin") {
    return (
      <Badge variant="default">
        <Shield className="h-3 w-3" />
        Admin
      </Badge>
    );
  }
  if (role === "operator") {
    return (
      <Badge variant="info">
        <UserCheck className="h-3 w-3" />
        Operator
      </Badge>
    );
  }
  return (
    <Badge variant="neutral">
      <Eye className="h-3 w-3" />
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
      return <Badge variant="default">Diterima Alat</Badge>;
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
