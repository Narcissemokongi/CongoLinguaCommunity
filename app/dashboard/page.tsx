"use client";

import Link from "next/link";
import BrandLogo from "@/components/brand-logo";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User, AuthChangeEvent, Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

export default function DashboardPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [contributions, setContributions] = useState(0);
  const [votes, setVotes] = useState(0);
  const [canModerate, setCanModerate] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string; link: string; created_at: string; read_at: string | null }>>([]);
  const [notificationBusy, setNotificationBusy] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (!active) return;

      if (sessionError || !sessionData.session?.user) {
        router.replace("/login");
        return;
      }

      const currentUser = sessionData.session.user;
      setUser(currentUser);

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("id", currentUser.id)
        .maybeSingle();

      if (!active) return;

      if (profileError) {
        setMessage("Impossible de charger votre profil : " + profileError.message);
      }

      const { data: moderationAccess } = await supabase.rpc("current_user_can_moderate");
      if (active) setCanModerate(moderationAccess === true);
      const { data: adminAccess } = await supabase.rpc("current_user_is_admin");
      if (active) setIsAdmin(adminAccess === true);

      setDisplayName(
        profile?.display_name ||
          currentUser.user_metadata?.display_name ||
          currentUser.email?.split("@")[0] ||
          "Membre"
      );

      const { count: contributionCount, error: contributionError } =
        await supabase
          .from("contributions")
          .select("*", { count: "exact", head: true })
          .eq("submitted_by", currentUser.id);

      if (!active) return;

      if (!contributionError) {
        setContributions(contributionCount ?? 0);
      }

      const { count: voteCount, error: voteError } = await supabase
        .from("votes")
        .select("*", { count: "exact", head: true })
        .eq("user_id", currentUser.id);

      if (!active) return;

      if (!voteError) {
        setVotes(voteCount ?? 0);
      }

      const { data: notificationRows } = await supabase
        .from("notifications")
        .select("id, title, message, link, created_at, read_at")
        .order("created_at", { ascending: false })
        .limit(12);

      if (!active) return;
      setNotifications(notificationRows ?? []);

      setLoading(false);
    }

    loadDashboard();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      if (!session) {
        router.replace("/login");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [router, supabase]);

  async function markNotificationRead(id: string) {
    setNotificationBusy(id);
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      setMessage("Impossible de mettre à jour la notification : " + error.message);
    } else {
      setNotifications((current) =>
        current.map((item) => item.id === id ? { ...item, read_at: new Date().toISOString() } : item)
      );
    }
    setNotificationBusy(null);
  }

  async function handleSignOut() {
    setBusy(true);
    setMessage("");

    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
      setBusy(false);
      return;
    }

    router.replace("/");
    router.refresh();
  }

  if (loading) {
    return (
      <main className="shell section">
        <p role="status">Chargement de votre espace membre...</p>
      </main>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <main>
      <header className="shell topbar">
        <BrandLogo priority />

        <nav className="navlinks">
          <Link href="/">Accueil</Link>
          <Link href="/community">Communauté</Link>
          <button
            className="btn btn-light"
            onClick={handleSignOut}
            disabled={busy}
          >
            {busy ? "Déconnexion..." : "Déconnexion"}
          </button>
        </nav>
      </header>

      <section className="shell section">
        <span className="eyebrow">ESPACE MEMBRE</span>
        <h1>Bienvenue, {displayName} !</h1>
        <p>
          Heureux de vous retrouver dans la communauté qui valorise
          les langues de la République démocratique du Congo.
        </p>
        <p>{user.email}</p>

        {message && (
          <div className="notice error" role="alert">
            {message}
          </div>
        )}

        <section className="notifications-panel" aria-labelledby="notifications-title">
          <div className="section-heading">
            <div>
              <span className="eyebrow">ACTUALITÉS DE VOTRE COMPTE</span>
              <h2 id="notifications-title">Notifications</h2>
              <p>Suivez les réactions et les décisions concernant vos contributions.</p>
            </div>
            <span className="notification-count">
              {notifications.filter((item) => !item.read_at).length} non lue(s)
            </span>
          </div>
          {notifications.length === 0 ? (
            <p className="empty-notifications">Vous n’avez pas encore de notification. Les nouvelles activités apparaîtront ici.</p>
          ) : (
            <div className="notification-list">
              {notifications.map((item) => (
                <article className={item.read_at ? "notification-item is-read" : "notification-item is-unread"} key={item.id}>
                  <div className="notification-copy">
                    <h3>{item.title}</h3>
                    <p>{item.message}</p>
                    <small>{new Date(item.created_at).toLocaleString("fr-FR")}</small>
                    <Link href={item.link || "/community"}>Consulter</Link>
                  </div>
                  {!item.read_at && (
                    <button className="btn btn-light notification-read-button" onClick={() => markNotificationRead(item.id)} disabled={notificationBusy === item.id}>
                      {notificationBusy === item.id ? "..." : "Marquer comme lue"}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <div className="grid dashboard-stats">
          <article className="language-card">
            <p>Mes contributions</p>
            <h2>{contributions}</h2>
            <p>Contributions envoyées</p>
          </article>

          <article className="language-card">
            <p>Mes validations</p>
            <h2>{votes}</h2>
            <p>Votes effectués</p>
          </article>
        </div>

        {isAdmin && (
          <section className="staff-dashboard-card admin-entry-card">
            <div><span className="eyebrow">ESPACE ADMINISTRATEUR</span><h2>Administration de la plateforme</h2><p>Gérez les rôles, les membres et consultez les indicateurs de CongoLingua Community.</p></div>
            <Link className="btn btn-primary" href="/admin">Ouvrir l’administration</Link>
          </section>
        )}

        {canModerate && (
          <section className="staff-dashboard-card">
            <div><span className="eyebrow">ESPACE RÉSERVÉ À L’ÉQUIPE</span><h2>Centre de modération</h2><p>Examinez les contributions en attente, traitez les signalements et vérifiez les droits d’utilisation.</p></div>
            <Link className="btn btn-primary" href="/moderation">Ouvrir la modération</Link>
          </section>
        )}

        <div className="section-heading">
          <div>
            <h2>Que souhaitez-vous faire ?</h2>
            <p>Participez à la documentation de nos langues.</p>
          </div>
        </div>

        <div className="language-grid">
          <article className="language-card">
            <h3>Messagerie privée</h3>
            <p>Échangez directement avec les autres membres, posez vos questions et partagez vos connaissances.</p>
            <Link className="btn btn-primary" href="/messages">Ouvrir la messagerie</Link>
          </article>
          <article className="language-card">
            <h3>Ajouter une contribution</h3>
            <p>
              Proposez un mot, une expression ou une phrase dans
              une langue congolaise.
            </p>
            <Link className="btn btn-primary" href="/contributions/new">
              Ajouter une contribution
            </Link>
          </article>

          <article className="language-card">
            <h3>Explorer les langues</h3>
            <p>
              Découvrez les langues disponibles dans notre catalogue.
            </p>
            <Link className="btn btn-light" href="/#langues">
              Voir les langues
            </Link>
          </article>

          <article className="language-card">
            <h3>Consulter les contributions</h3>
            <p>
              Parcourez les mots et expressions proposés par les membres.
              Confirmez les usages que vous connaissez ou signalez les points à discuter.
            </p>
            <Link className="btn btn-primary" href="/community">
              Explorer la communauté
            </Link>
          </article>

          <article className="language-card">
            <h3>Mon profil public</h3>
            <p>
              Présentez-vous aux autres membres et consultez les contributions
              publiées sous votre nom.
            </p>
            <Link className="btn btn-primary" href={`/members/${user.id}`}>
              Voir mon profil
            </Link>
            <Link className="btn btn-light" href="/profile/edit">
              Modifier mon profil
            </Link>
          </article>
        </div>
      </section>

      <footer className="shell footer">
        CongoLingua Community · Un projet communautaire libre pour valoriser
        les langues de la RDC.
      </footer>
    </main>
  );
}