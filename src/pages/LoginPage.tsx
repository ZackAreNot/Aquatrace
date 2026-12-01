import { useState } from "react";
import { useMutation } from "convex/react";
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { api } from "../../convex/_generated/api";
import { Droplets, Eye, EyeOff, Lock, ShieldCheck, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
      return "Akun tidak ditemukan. Periksa email/username atau daftar akun baru.";
    case "USERNAME_TAKEN":
      return "Email/username tersebut sudah terdaftar.";
    case "USERNAME_TOO_SHORT":
      return "Email/username terlalu pendek.";
    case "USERNAME_TOO_LONG":
      return "Email/username terlalu panjang.";
    case "USERNAME_HAS_SURROUNDING_WHITESPACE":
      return "Email/username tidak boleh diawali atau diakhiri spasi.";
    case "USERNAME_HAS_INVALID_CHARACTERS":
      return "Email/username mengandung karakter yang tidak diizinkan.";
    case "PASSWORD_TOO_SHORT":
      return `Kata sandi minimal ${userError.minimumLength ?? 10} karakter.`;
    case "PASSWORD_TOO_LONG":
      return `Kata sandi maksimal ${userError.maximumLength ?? 100} karakter.`;
    case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
      return "Kata sandi tidak boleh diawali atau diakhiri spasi.";
    case "PASSWORD_TOO_COMMON":
      return "Kata sandi terlalu umum. Gunakan kombinasi huruf, angka, dan simbol yang lebih unik.";
    case "RATE_LIMITED":
      return `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil((userError.retryAfterMs ?? 30_000) / 1000)} detik.`;
    default:
      return "Gagal memproses autentikasi. Periksa koneksi Anda lalu coba lagi.";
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
        // Save display name once session is established
        window.setTimeout(() => {
          void updateMyName({ name: displayName.trim() }).catch(() => {});
        }, 350);
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#eef6f7] via-[#f6f9fb] to-[#e9f2f6] px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-md">
            <Droplets className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            AquaTrace
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Platform Sampling Air Berbasis IoT &amp; Riwayat Peta
          </p>
        </div>

        <Card className="border-slate-200/90 shadow-lg shadow-slate-200/50">
          <CardHeader>
            <CardTitle>
              {mode === "signIn" ? "Masuk ke Platform" : "Daftar Akun Baru"}
            </CardTitle>
            <CardDescription>
              {mode === "signIn"
                ? "Gunakan email atau username terdaftar untuk membuka dashboard."
                : "Buat akun Operator atau Peninjau. Kata sandi minimal 10 karakter."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signUp" && (
                <div className="space-y-1.5">
                  <Label htmlFor="displayName">Nama Lengkap</Label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="displayName"
                      type="text"
                      placeholder="Contoh: Zaki Maulana"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="pl-9"
                      disabled={pending}
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="username">Email atau Username</Label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    placeholder="operator@aquatrace.id"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="pl-9"
                    required
                    disabled={pending}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Kata Sandi</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "signIn" ? "current-password" : "new-password"
                    }
                    placeholder="Minimal 10 karakter unik"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9 pr-10"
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
                    className="absolute right-2.5 top-2 rounded p-1 text-slate-400 hover:text-slate-700"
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
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={pending}>
                {pending
                  ? "Memproses..."
                  : mode === "signIn"
                    ? "Masuk"
                    : "Buat Akun"}
              </Button>
            </form>

            <div className="mt-4 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
              {mode === "signIn" ? (
                <>
                  Belum punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signUp");
                      setError(null);
                    }}
                    className="font-semibold text-teal-700 hover:underline"
                  >
                    Daftar di sini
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
                    className="font-semibold text-teal-700 hover:underline"
                  >
                    Masuk ke akun
                  </button>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="rounded-xl border border-teal-200/70 bg-white/80 p-3.5 text-xs text-slate-600">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
            <div>
              <p className="font-semibold text-slate-800">
                Hak Akses Berbasis Peran (AT-01)
              </p>
              <p className="mt-0.5 leading-relaxed">
                Akun pertama yang terdaftar otomatis menjadi <strong>Admin</strong>{" "}
                (akses penuh + kelola peran). Pendaftar berikutnya berstatus{" "}
                <strong>Peninjau</strong> (baca &amp; ekspor CSV) hingga diubah oleh
                Admin.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
