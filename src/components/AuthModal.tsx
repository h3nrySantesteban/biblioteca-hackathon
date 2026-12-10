import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import type { Copy } from "../i18n";

interface Props {
  t: Copy["auth"];
  onClose: () => void;
}

export function AuthModal({ t, onClose }: Props) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Sin hash en la URL de retorno: Supabase agrega sus tokens en el hash.
  // El parámetro next=app hace que main.tsx lleve al usuario a la biblioteca.
  const redirectTo = `${window.location.origin}/?next=app`;


  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);

    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError(error.message);
      else window.location.hash = "#/app";
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: redirectTo },
      });
      if (error) setError(error.message);
      else if (data.session) window.location.hash = "#/app";
      else setInfo(t.checkEmailConfirm);
    }
    setBusy(false);
  }

  async function magicLink() {
    if (!email) {
      setError(t.needEmail);
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo },
    });
    if (error) setError(error.message);
    else setInfo(t.checkEmailMagic);
    setBusy(false);
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form
        className="detail auth"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-label={mode === "in" ? t.titleIn : t.titleUp}
      >
        <h2>{mode === "in" ? t.titleIn : t.titleUp}</h2>


        <label>
          {t.email}
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
        </label>
        <label>
          {t.password}
          <input
            type="password"
            required
            minLength={8}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && <p className="auth-msg error">{error}</p>}
        {info && <p className="auth-msg">{info}</p>}

        <button className="cta auth-submit" type="submit" disabled={busy}>
          {busy ? t.working : mode === "in" ? t.submitIn : t.submitUp}
        </button>
        <button className="link" type="button" onClick={magicLink} disabled={busy}>
          {t.magic}
        </button>
        <button
          className="link"
          type="button"
          onClick={() => {
            setMode(mode === "in" ? "up" : "in");
            setError(null);
            setInfo(null);
          }}
        >
          {mode === "in" ? t.toUp : t.toIn}
        </button>
        <button className="link muted" type="button" onClick={onClose}>
          {t.close}
        </button>
      </form>
    </div>
  );
}
