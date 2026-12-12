import { useEffect, useState } from "react";
import { useMutation } from "convex/react";
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { api } from "../../convex/_generated/api";
import { Eye, EyeOff, LoaderCircle, Pause, Play } from "lucide-react";
import { Brand } from "@/components/Brand";
import { SamplingScene } from "@/components/SamplingScene";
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
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(
    api.auth,
  );
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(
    api.auth,
  );
  const updateMyName = useMutation(api.users.updateMyName);

  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [animationPaused, setAnimationPaused] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pending = signingIn || signingUp || completing;

  useEffect(() => {
    if (!completing) return;
    const timer = window.setTimeout(() => {
      setCompleting(false);
      setError("Sesi membutuhkan waktu terlalu lama untuk aktif. Coba masuk lagi.");
    }, 10_000);
    return () => window.clearTimeout(timer);
  }, [completing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setError("Email atau username wajib diisi.");
      return;
    }

    try {
      if (mode === "signIn") {
        const result = await signIn({ username: trimmedUser, password });
        if (result.status !== "complete") {
          setError(mapAuthError(result.userError));
        } else {
          setCompleting(true);
        }
      } else {
        const result = await signUp({ username: trimmedUser, password });
        if (result.status !== "complete") {
          setError(mapAuthError(result.userError));
        } else {
          setCompleting(true);
          if (displayName.trim().length >= 2) {
            window.setTimeout(() => {
              void updateMyName({ name: displayName.trim() }).catch(() => {});
            }, 350);
          }
        }
      }
    } catch {
      setCompleting(false);
      setError("Gagal terhubung ke server autentikasi. Periksa koneksi lalu coba lagi.");
    }
  };

  const isRegistering = mode === "signUp";

  return (
    <main className="auth-stage">
      <div className="auth-frame" data-art-paused={animationPaused}>
        <div className="auth-paper">
          <SamplingScene />
        </div>
        <div className="auth-scene">
          <Brand />
          <div className="auth-caption">
            <span>Sampling air berbasis IoT</span>
            <span>pH · TDS · Suhu</span>
          </div>
          <button
            type="button"
            className="auth-motion-toggle"
            aria-label={animationPaused ? "Putar animasi ilustrasi" : "Jeda animasi ilustrasi"}
            title={animationPaused ? "Putar animasi ilustrasi" : "Jeda animasi ilustrasi"}
            onClick={() => setAnimationPaused((paused) => !paused)}
          >
            {animationPaused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
          </button>
        </div>

        <section className="auth-access" aria-labelledby="judul-login">
          <div className="auth-form">
            <h1 id="judul-login">{isRegistering ? "Buat akun" : "Masuk"}</h1>
            {isRegistering && <p className="auth-note">Akun pertama mendapat peran Admin. Akun berikutnya mendapat peran Peninjau.</p>}
            <form onSubmit={handleSubmit}>
              {isRegistering && (
                <div className="auth-field">
                  <Label htmlFor="displayName">Nama lengkap</Label>
                  <Input id="displayName" name="displayName" autoComplete="name" placeholder="Nama Anda"
                    value={displayName} onChange={(e) => setDisplayName(e.target.value)} disabled={pending} />
                </div>
              )}
              <div className="auth-field">
                <Label htmlFor="username">Email atau username</Label>
                <Input id="username" name="username" autoComplete="username" placeholder="nama@contoh.id"
                  value={username} onChange={(e) => setUsername(e.target.value)} required disabled={pending} />
              </div>
              <div className="auth-field">
                <Label htmlFor="password">Kata sandi</Label>
                <div className="password-field">
                  <Input id="password" name="password" type={showPassword ? "text" : "password"}
                    autoComplete={isRegistering ? "new-password" : "current-password"}
                    placeholder={isRegistering ? "Minimal 10 karakter" : "Masukkan kata sandi"}
                    value={password} onChange={(e) => setPassword(e.target.value)} required disabled={pending} />
                  <button type="button" aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>
                    {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                  </button>
                </div>
              </div>
              {error && <p role="alert" className="auth-error">{error}</p>}
              <Button className="login-submit" type="submit" disabled={pending}>
                {pending && <LoaderCircle size={16} className="motion-safe:animate-spin" aria-hidden="true" />}
                {pending ? "Memproses…" : isRegistering ? "Daftar" : "Masuk ke AquaTrace"}
              </Button>
            </form>
            <p className="auth-switch">
              {isRegistering ? "Sudah punya akun?" : "Belum punya akun?"}{" "}
              <button type="button" disabled={pending} onClick={() => {
                setMode(isRegistering ? "signIn" : "signUp");
                setError(null);
              }}>
                {isRegistering ? "Masuk" : "Daftar"}
              </button>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
