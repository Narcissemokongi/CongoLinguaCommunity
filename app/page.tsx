"use client";

import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import Link from "next/link";
import BrandLogo from "@/components/brand-logo";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Language = {
  id: string;
  code: string;
  name_fr: string;
  native_name: string;
  description: string | null;
};

export default function HomePage() {
  const [languages, setLanguages] = useState<Language[]>([]);
  const [user, setUser] = useState<any>(null);
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);

  const supabase = createClient();

  useEffect(() => {
    let mounted = true;

    async function loadData() {
      // Les données publiques et la session locale se chargent en parallèle.
      const [languageResult, sessionResult] = await Promise.all([
        supabase
          .from("languages")
          .select("id, code, name_fr, native_name, description")
          .eq("is_active", true)
          .order("name_fr"),
        supabase.auth.getSession(),
      ]);

      const session = sessionResult.data.session;
      if (!mounted) return;

      setLanguages(languageResult.data ?? []);
      setUser(session?.user ?? null);
      setDisplayName(
        session?.user?.user_metadata?.display_name ||
          session?.user?.email?.split("@")[0] ||
          "Membre"
      );
      // Ne pas retarder l'affichage de la page pour le profil facultatif.
      setLoading(false);

      if (session?.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("display_name")
          .eq("id", session.user.id)
          .maybeSingle();

        if (mounted && profile?.display_name) {
          setDisplayName(profile.display_name);
        }
      }
    }

    loadData();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      if (!mounted) return;

      setUser(session?.user ?? null);

      if (!session?.user) {
        setDisplayName("");
      } else {
        setDisplayName(
          session.user.user_metadata?.display_name ||
            session.user.email?.split("@")[0] ||
            "Membre"
        );
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleLogout() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <main>
      <header className="container">
        <nav className="navbar">
          <BrandLogo priority />

          <div className="nav-actions">
            <Link href="/community" className="nav-explore">Explorer</Link>
            {!loading && user ? (
              <>
                <span className="welcome">
                  Bonjour, {displayName}
                </span>

                <Link href="/dashboard" className="btn btn-primary">
                  Mon espace
                </Link>

                <button
                  onClick={handleLogout}
                  className="btn btn-outline"
                >
                  Déconnexion
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="btn btn-outline">
                  Connexion
                </Link>

                <Link href="/signup" className="btn btn-primary">
                  Rejoindre
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>

      <section className="hero container">
        <div className="hero-content">
          <h1>
            Nos langues.
            <br />
            Notre richesse.
            <br />
            <span>Notre communauté.</span>
          </h1>

          <p>
            Une plateforme collaborative dédiée à la collecte de données linguistiques en Lingala, Kikongo, Swahili congolais et Tshiluba, pour entraîner notre propre modèle d’intelligence artificielle.
          </p>

          <div className="hero-actions">
            {user ? (
              <Link href="/dashboard" className="btn btn-primary">
                Accéder à mon espace
              </Link>
            ) : (
              <>
                <Link href="/signup" className="btn btn-primary">
                  Participer au projet
                </Link>

                <Link href="/login" className="btn btn-outline">
                  Se connecter
                </Link>
              </>
            )}
          </div>

          <div className="hero-note">
            Gratuit · Ouvert à tous · Construit par la communauté
          </div>
          <div className="hero-mobile-link">
            <Link href="/community">Explorer le catalogue <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
        <aside className="hero-visual" aria-label="Les langues disponibles dans CongoLingua Community">
          <div className="hero-visual-orbit"></div>
          <div className="hero-visual-card">
            <span className="hero-visual-kicker">NOTRE MISSION DE COLLECTE</span>
            <strong>Construire une IA qui comprend nos langues.</strong>
            <p>Collecter et structurer des mots, expressions, phrases, traductions, définitions, exemples et enregistrements audio pour constituer un corpus d’entraînement de qualité.</p>
            <div className="hero-language-list">
              <span><b>L</b> Lingala</span>
              <span><b>K</b> Kikongo</span>
              <span><b>S</b> Swahili congolais</span>
              <span><b>T</b> Tshiluba</span>
            </div>
            <Link href="/community" className="hero-visual-link">Découvrir le catalogue <span aria-hidden="true">↗</span></Link>
          </div>
          <span className="hero-visual-stamp">RDC<br />CULTURE<br />& MÉMOIRE</span>
        </aside>
      </section>

      <section className="languages-section container" id="langues">
        <div className="section-heading">
          <span className="eyebrow">Nos langues nationales</span>
          <h2>Quatre langues pour bâtir notre modèle</h2>
          <p>
            Le corpus se construit progressivement grâce aux contributions
            des locuteurs et des communautés linguistiques.
          </p>
        </div>

        {loading ? (
          <p>Chargement des langues...</p>
        ) : languages.length > 0 ? (
          <div className="language-grid">
            {languages.map((language) => (
              <article className="language-card" key={language.id}>
                <div className="language-icon">
                  {language.code === "lingala"
                    ? "L"
                    : language.code === "kikongo"
                    ? "K"
                    : language.code === "swahili_cd"
                    ? "S"
                    : language.code === "tshiluba"
                    ? "T"
                    : "C"}
                </div>

                <h3>{language.name_fr}</h3>

                <p className="native-name">
                  {language.native_name}
                </p>

                <p>
                  {language.code === "kikongo"
                    ? "Collecter des mots, expressions, phrases, traductions et variantes régionales pour apprendre à notre modèle à comprendre la diversité du Kikongo."
                    : language.code === "lingala"
                    ? "Rassembler des données linguistiques variées pour permettre à notre modèle de comprendre, traduire et générer du contenu en Lingala."
                    : language.code === "swahili_cd"
                    ? "Documenter les mots, expressions et particularités du Swahili parlé en RDC pour développer une IA adaptée à ses usages locaux."
                    : language.code === "tshiluba"
                    ? "Constituer des données structurées et diversifiées pour apprendre à notre modèle à comprendre, traduire et produire du contenu en Tshiluba."
                    : language.description ||
                      "Contribuez à la collecte de données pour entraîner notre modèle d'intelligence artificielle."}
                </p>
              </article>
            ))}
          </div>
        ) : (
          <p>Aucune langue disponible pour le moment.</p>
        )}
      </section>

      <section className="participate-section">
        <div className="container participate-content">
          <span className="eyebrow">Votre contribution compte</span>

          <h2>
            Chaque contribution entraîne l'IA de demain.
          </h2>

          <p>
            Partagez des mots, expressions, phrases, traductions et exemples.
            Aidez la communauté à vérifier les données qui serviront à entraîner
            un modèle capable de comprendre, traduire et générer du contenu dans
            nos langues.
          </p>

          <Link
            href={user ? "/dashboard" : "/signup"}
            className="btn btn-primary"
          >
            {user ? "Accéder à mon espace" : "Rejoindre la communauté"}
          </Link>
        </div>
      </section>

      <footer className="container footer">
        <BrandLogo />
        <p>Des données linguistiques congolaises pour une IA construite ici.</p>
        <p className="copyright">
          © {new Date().getFullYear()} CongoLingua Community
        </p>
      </footer>
    </main>
  );
}
