export type Lang = "es" | "en";

const STORAGE_KEY = "biblioteca.lang";

// Zonas horarias de países hispanohablantes: sirven de respaldo cuando el
// navegador no declara un idioma reconocible.
const SPANISH_TZ = /^(America\/(Argentina|Bogota|Caracas|Lima|Santiago|Montevideo|Asuncion|La_Paz|Guayaquil|Mexico_City|Monterrey|Merida|Tijuana|Costa_Rica|Panama|Guatemala|El_Salvador|Tegucigalpa|Managua|Havana|Santo_Domingo|Puerto_Rico)|Europe\/Madrid|Atlantic\/Canary|Africa\/Ceuta)/;

/** Idioma de la página según la ubicación/preferencias del usuario. */
export function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "es" || saved === "en") return saved;
  } catch {
    /* localStorage no disponible: se ignora */
  }

  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const l of langs) {
    const code = l?.toLowerCase() ?? "";
    if (code.startsWith("es")) return "es";
    if (code.startsWith("en")) return "en";
  }

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (SPANISH_TZ.test(tz)) return "es";
  } catch {
    /* sin Intl: se usa el idioma por defecto */
  }
  return "en";
}

export function saveLang(lang: Lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignorar */
  }
}

export interface Copy {
  /** [primera frase sin negrita, segunda frase en negrita] */
  title: [string, string];
  lead: string;
  points: { heading: string; text: string }[];
  cta: string;
  ctaHint: string;
  auth: {
    login: string;
    signOut: string;
    account: string;
    titleIn: string;
    titleUp: string;
    email: string;
    password: string;
    submitIn: string;
    submitUp: string;
    magic: string;
    toUp: string;
    toIn: string;
    close: string;
    working: string;
    checkEmailConfirm: string;
    checkEmailMagic: string;
    needEmail: string;
  };
}

export const copy: Record<Lang, Copy> = {
  es: {
    title: [
      "Llegó fin de año y no sé cuántos libros leí este 2026.",
      "No quiero que me vuelva a pasar.",
    ],
    lead:
      "Mi Biblioteca es tu estantería digital: guardá lo que leíste, lo que querés leer, y llevá la cuenta sin esfuerzo.",
    points: [
      { heading: "Escaneá", text: "Apuntá la cámara al código de barras y el libro se carga solo." },
      { heading: "Organizá", text: "Marcá cada libro como leído o quiero leer." },
      { heading: "Mirá tu año", text: "Tus portadas en una estantería, siempre a la vista." },
    ],
    cta: "Ver mi biblioteca",
    ctaHint: "Proyecto de hackathon",
    auth: {
      login: "Ingresar",
      signOut: "Cerrar sesión",
      account: "Mi cuenta",
      titleIn: "Ingresá a tu biblioteca",
      titleUp: "Creá tu cuenta",
      email: "Email",
      password: "Contraseña",
      submitIn: "Ingresar",
      submitUp: "Crear cuenta",
      magic: "Enviarme un enlace por email",
      toUp: "¿No tenés cuenta? Creá una",
      toIn: "¿Ya tenés cuenta? Ingresá",
      close: "Cerrar",
      working: "Un momento…",
      checkEmailConfirm: "Te enviamos un email para confirmar tu cuenta. Revisá tu bandeja.",
      checkEmailMagic: "Te enviamos un enlace para ingresar. Revisá tu email.",
      needEmail: "Escribí tu email primero.",    },
  },
  en: {
    title: [
      "The year is ending and I have no idea how many books I read in 2026.",
      "I don't want that to happen again.",
    ],
    lead:
      "Mi Biblioteca is your digital bookshelf: keep track of what you've read and what you want to read, effortlessly.",
    points: [
      { heading: "Scan", text: "Point your camera at the barcode and the book fills itself in." },
      { heading: "Organize", text: "Mark each book as read or want to read." },
      { heading: "See your year", text: "Your covers on a shelf, always in view." },
    ],
    cta: "Open my library",
    ctaHint: "Hackathon project",
    auth: {
      login: "Sign in",
      signOut: "Sign out",
      account: "My account",
      titleIn: "Sign in to your library",
      titleUp: "Create your account",
      email: "Email",
      password: "Password",
      submitIn: "Sign in",
      submitUp: "Create account",
      magic: "Email me a sign-in link",
      toUp: "No account? Create one",
      toIn: "Already have an account? Sign in",
      close: "Close",
      working: "One moment…",
      checkEmailConfirm: "We sent you an email to confirm your account. Check your inbox.",
      checkEmailMagic: "We sent you a sign-in link. Check your email.",
      needEmail: "Enter your email first.",    },
  },
};
