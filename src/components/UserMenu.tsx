import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { avatarUrl, useAvatarSeed } from "../lib/avatar";

interface Props {
  userId: string;
  email?: string;
  signOutLabel: string;
  /** Texto accesible del botón del avatar. */
  accountLabel?: string;
  onSignedOut?: () => void;
}

export function UserMenu({ userId, email, signOutLabel, accountLabel = "Mi cuenta", onSignedOut }: Props) {
  const [open, setOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const seed = useAvatarSeed(userId);

  // Cierra con clic afuera o Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initial = (email?.[0] ?? "?").toUpperCase();

  return (
    <div className="user-menu" ref={root}>
      <button
        className="avatar-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label={accountLabel}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {seed && !imgFailed ? (
          <img src={avatarUrl(seed)} alt="" width={36} height={36} onError={() => setImgFailed(true)} />
        ) : (
          <span className="avatar-initial" aria-hidden="true">
            {initial}
          </span>
        )}
      </button>

      {open && (
        <div className="menu" role="menu">
          {email && <p className="menu-email">{email}</p>}
          <button
            role="menuitem"
            className="menu-item"
            onClick={async () => {
              setOpen(false);
              await supabase.auth.signOut();
              onSignedOut?.();
            }}
          >
            {signOutLabel}
          </button>
        </div>
      )}
    </div>
  );
}
