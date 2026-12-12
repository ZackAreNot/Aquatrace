import { Component, type ErrorInfo, type ReactNode } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";

interface AppErrorBoundaryProps {
  resetKey: string;
  children: ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
}

function isAuthTransitionError(error: Error | null): boolean {
  if (!error) return false;
  const data = (error as { data?: unknown }).data;
  if (
    typeof data === "object" &&
    data !== null &&
    "code" in data &&
    (data as { code?: unknown }).code === "UNAUTHENTICATED"
  ) {
    return true;
  }
  const msg = error.message ?? "";
  return (
    msg.includes("UNAUTHENTICATED") ||
    msg.includes("harus masuk terlebih dahulu")
  );
}

function isChunkLoadError(error: Error | null): boolean {
  if (!error) return false;
  const msg = error.message ?? "";
  return (
    error.name === "ChunkLoadError" ||
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("Importing a module script failed") ||
    msg.includes("Loading chunk")
  );
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (!isAuthTransitionError(error)) {
      console.error("[AquaTrace] Render error caught by boundary:", error, info);
    }
  }

  componentDidUpdate(prevProps: AppErrorBoundaryProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    const { error } = this.state;
    if (!error) {
      return this.props.children;
    }

    if (isAuthTransitionError(error)) {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas text-navy">
          <Brand />
          <div
            role="status"
            className="flex items-center gap-2 text-sm font-medium text-slate-600"
          >
            <Loader2
              aria-hidden="true"
              className="size-4 motion-safe:animate-spin"
            />
            Mengalihkan ke halaman masuk…
          </div>
        </div>
      );
    }

    const chunkError = isChunkLoadError(error);

    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 text-navy">
        <div className="w-full max-w-md space-y-4 rounded-3xl border border-[#d5e3e8] bg-white p-7 text-center shadow-sm">
          <div className="flex justify-center">
            <Brand />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-extrabold text-[#17394c]">
              {chunkError
                ? "Versi terbaru AquaTrace tersedia"
                : "Terjadi gangguan tampilan"}
            </h1>
            <p className="text-xs leading-relaxed text-[#526b79]">
              {chunkError
                ? "Aplikasi baru saja diperbarui. Muat ulang halaman untuk membuka versi terbaru."
                : "Halaman mengalami kesalahan saat dimuat. Silakan muat ulang untuk melanjutkan."}
            </p>
          </div>
          <div className="flex justify-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              onClick={() => window.location.reload()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Muat ulang halaman
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
