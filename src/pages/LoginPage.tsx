import { useState } from "react";
import { useMutation } from "convex/react";
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { api } from "../../convex/_generated/api";
import { Droplets, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

function mapAuthError(userError: {
  error: string;
  minimumLength?: number;
  maximumLength?: number;
  retryAfterMs?: number;
}): string {
  switch (userError.error) {
    case "INVALID_CREDENTIALS":
      return "Email/username atau kata sandi salah.";
    case "USER_NOT_FOUND":
      return "Akun tidak ditemukan.";
    case "USERNAME_TAKEN":
      return "Email/username tersebut sudah terdaftar.";
    case "USERNAME_TOO_SHORT":
      return "Email/username terlalu pendek.";
    case "USERNAME_TOO_LONG":
      return "Email/username terlalu panjang.";
    case "USERNAME_HAS_SURROUNDING_WHITESPACE":
      return "Email/username tidak boleh diawali atau diakhiri spasi.";
    case "USERNAME_HAS_INVALID_CHARACTERS":
      return "Email/username mengandung karakter tidak valid.";
    case "PASSWORD_TOO_SHORT":
      return `Kata sandi minimal ${userError.minimumLength ?? 10} karakter.`;
    case "PASSWORD_TOO_LONG":
      return `Kata sandi maksimal ${userError.maximumLength ?? 100} karakter.`;
    case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
      return "Kata sandi tidak boleh diawali atau diakhiri spasi.";
    case "PASSWORD_TOO_COMMON":
      return "Kata sandi terlalu umum. Gunakan kombinasi yang lebih unik.";
    case "RATE_LIMITED":
      return `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil((userError.retryAfterMs ?? 30_000) / 1000)} detik.`;
    default:
      return "Gagal memproses autentikasi. Coba lagi.";
  }
}

export function LoginPage() {
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth);
  const updateMyName = useMutation(api.users.updateMyName);

  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pending = signingIn || signingUp;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setError("Email atau username wajib diisi.");
      return;
    }

    if (mode === "signIn") {
      const result = await signIn({ username: trimmedUser, password });
      if (result.status !== "complete") {
        setError(mapAuthError(result.userError));
      }
    } else {
      const result = await signUp({ username: trimmedUser, password });
      if (result.status !== "complete") {
        setError(mapAuthError(result.userError));
      } else if (displayName.trim().length >= 2) {
        window.setTimeout(() => {
          void updateMyName({ name: displayName.trim() }).catch(() => {});
        }, 350);
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-blue-50/70 via-[#f8fafc] to-[#f8fafc] px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Droplets className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            AquaTrace
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Platform sampling air berbasis IoT
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">
            {mode === "signIn" ? "Masuk" : "Buat Akun"}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {mode === "signIn"
              ? "Masukkan akun terdaftar untuk membuka dashboard."
              : "Akun pertama otomatis menjadi Admin; akun berikutnya Peninjau."}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === "signUp" && (
              <div className="space-y-1.5">
                <Label htmlFor="displayName">Nama Lengkap</Label>
                <Input
                  id="displayName"
                  type="text"
                  placeholder="Nama Anda"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={pending}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="username">Email atau Username</Label>
              <Input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="nama@aquatrace.id"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                disabled={pending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Kata Sandi</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    mode === "signIn" ? "current-password" : "new-password"
                  }
                  placeholder="Minimal 10 karakter"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                  required
                  disabled={pending}
                />
                <button
                  type="button"
                  aria-label={
                    showPassword
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {error}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={pending}>
              {pending
                ? "Memproses..."
                : mode === "signIn"
                  ? "Masuk"
                  : "Daftar"}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-500">
            {mode === "signIn" ? (
              <>
                Belum punya akun?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signUp");
                    setError(null);
                  }}
                  className="font-medium text-blue-600 hover:underline cursor-pointer"
                >
                  Daftar
                </button>
              </>
            ) : (
              <>
                Sudah punya akun?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signIn");
                    setError(null);
                  }}
                  className="font-medium text-blue-600 hover:underline cursor-pointer"
                >
                  Masuk
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
