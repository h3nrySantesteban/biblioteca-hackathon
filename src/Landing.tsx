import { useEffect, useState } from "react";
import { copy, detectLang, saveLang, type Lang } from "./i18n";
import { AuthModal } from "./components/AuthModal";
import { Demos } from "./components/Demos";
import { useSession } from "./lib/useSession";
import { UserMenu } from "./components/UserMenu";

export default function Landing() {
  const [lang, setLang] = useState<Lang>(detectLang);
  const [showAuth, setShowAuth] = useState(false);
  const { session } = useSession();
  const t = copy[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const choose = (l: Lang) => {
    setLang(l);
    saveLang(l);
  };

  return (
    <div className="landing">
      <div className="landing-top">
        {session ? (
          <UserMenu
            userId={session.user.id}
            email={session.user.email}
            signOutLabel={t.auth.signOut}
            accountLabel={t.auth.account}
          />
        ) : (
          <button className="lang login" onClick={() => setShowAuth(true)}>
            {t.auth.login}
          </button>
        )}
        <div className="lang-switch" role="group" aria-label="Language / Idioma">
          {(["es", "en"] as const).map((l) => (
            <button
              key={l}
              className={lang === l ? "lang active" : "lang"}
              onClick={() => choose(l)}
              aria-pressed={lang === l}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="landing-body">
        <p className="eyebrow">Mi Biblioteca · {t.ctaHint}</p>
        <h1 className="landing-title">
          {t.title[0]} <strong>{t.title[1]}</strong>
        </h1>
        <p className="landing-lead">{t.lead}</p>

        <Demos lang={lang} items={t.points} />

        {session ? (
          <a className="cta" href="#/app">
            {t.cta} →
          </a>
        ) : (
          <button className="cta" onClick={() => setShowAuth(true)}>
            {t.auth.login} →
          </button>
        )}
      </div>

      {showAuth && !session && <AuthModal t={t.auth} onClose={() => setShowAuth(false)} />}
    </div>
  );
}
