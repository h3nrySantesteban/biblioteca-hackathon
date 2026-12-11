import { useEffect, useState } from "react";

const STYLE = "thumbs"; // estilo de DiceBear: https://www.dicebear.com/styles/thumbs/

/** URL del avatar procedural (SVG) generado por DiceBear a partir de una semilla. */
export function avatarUrl(seed: string): string {
  const params = new URLSearchParams({
    seed,
    radius: "50",
    backgroundColor: "b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf",
  });
  return `https://api.dicebear.com/9.x/${STYLE}/svg?${params}`;
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Semilla estable del avatar. Se usa un hash del id de usuario: así DiceBear nunca recibe
 * el email ni el id real, y cada usuario conserva siempre el mismo avatar.
 */
export function useAvatarSeed(userId: string): string | null {
  const [seed, setSeed] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    sha256Hex(userId)
      .then((h) => alive && setSeed(h.slice(0, 16)))
      .catch(() => alive && setSeed(userId.slice(0, 8))); // sin crypto.subtle (contexto no seguro)
    return () => {
      alive = false;
    };
  }, [userId]);

  return seed;
}
