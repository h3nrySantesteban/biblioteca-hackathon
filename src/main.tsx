import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import Landing from "./Landing";
import { useSession } from "./lib/useSession";
import "./styles.css";
import "./demos.css";

// Rutas por hash: "/" = landing, "#/app" = biblioteca (requiere sesión).
function Root() {
  const [route, setRoute] = useState(window.location.hash);
  const { session, loading } = useSession();

  useEffect(() => {
    const onChange = () => setRoute(window.location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  // Tras confirmar el email, el enlace mágico o Google, se vuelve con ?next=app.
  useEffect(() => {
    if (session && new URLSearchParams(window.location.search).get("next") === "app") {
      window.history.replaceState(null, "", window.location.pathname);
      window.location.hash = "#/app";
    }
  }, [session]);

  const wantsApp = route === "#/app";

  // Sin sesión no se muestra la biblioteca: se vuelve a la landing.
  useEffect(() => {
    if (!loading && wantsApp && !session) window.location.hash = "";
  }, [loading, wantsApp, session]);

  if (wantsApp) {
    if (loading || !session) return null;
    return <App />;
  }
  return <Landing />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
