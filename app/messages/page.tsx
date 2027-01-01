"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import BrandLogo from "@/components/brand-logo";

type Profile = { id: string; display_name: string; username: string | null; avatar_url: string | null };
type Conversation = { id: string; user_one_id: string; user_two_id: string; last_message_at: string };
type Message = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string };

export default function MessagesPage() {
  const [supabase] = useState(() => createClient());
  const [userId, setUserId] = useState("");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeId, setActiveId] = useState("");
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");

  const profileById = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const activeConversation = conversations.find((c) => c.id === activeId) ?? null;
  const otherId = activeConversation ? (activeConversation.user_one_id === userId ? activeConversation.user_two_id : activeConversation.user_one_id) : "";
  const otherProfile = profileById.get(otherId);

  const loadConversations = useCallback(async (currentUserId: string) => {
    const { data, error } = await supabase.from("conversations")
      .select("id,user_one_id,user_two_id,last_message_at")
      .order("last_message_at", { ascending: false });
    if (error) { setNotice("Impossible de charger les conversations : " + error.message); return; }
    const rows = (data ?? []) as Conversation[];
    setConversations(rows);
    const ids = [...new Set(rows.map((c) => c.user_one_id === currentUserId ? c.user_two_id : c.user_one_id))];
    if (ids.length) {
      const { data: people } = await supabase.from("profiles").select("id,display_name,username,avatar_url").in("id", ids);
      setProfiles((people ?? []) as Profile[]);
    }
  }, [supabase]);

  const loadMessages = useCallback(async (conversationId: string) => {
    const { data, error } = await supabase.from("messages")
      .select("id,conversation_id,sender_id,body,created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true })
      .limit(100);
    if (error) { setNotice("Impossible de charger les messages : " + error.message); return; }
    setMessages((data ?? []) as Message[]);
    await supabase.from("conversation_members").update({ last_read_at: new Date().toISOString() })
      .eq("conversation_id", conversationId).eq("user_id", userId);
  }, [supabase, userId]);

  useEffect(() => {
    let active = true;
    async function init() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) { window.location.href = "/login"; return; }
      if (!active) return;
      setUserId(session.user.id);
      await loadConversations(session.user.id);
      if (active) setLoading(false);
    }
    init();
    return () => { active = false; };
  }, [supabase, loadConversations]);

  useEffect(() => {
    if (!activeId) { setMessages([]); return; }
    loadMessages(activeId);
    const channel = supabase.channel("messages-" + activeId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: "conversation_id=eq." + activeId }, (payload: RealtimePostgresChangesPayload<Message>) => {
        const incoming = payload.new as Message;
        setMessages((current) => current.some((m) => m.id === incoming.id) ? current : [...current, incoming]);
        if (incoming.sender_id !== userId) {
          supabase.from("conversation_members").update({ last_read_at: new Date().toISOString() })
            .eq("conversation_id", activeId).eq("user_id", userId);
        }
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeId, loadMessages, supabase, userId]);

  async function searchMembers(value: string) {
    setSearch(value);
    if (value.trim().length < 2) { setSearchResults([]); return; }
    const { data, error } = await supabase.from("profiles")
      .select("id,display_name,username,avatar_url")
      .neq("id", userId)
      .or("display_name.ilike.%"+value+"%,username.ilike.%"+value+"%")
      .limit(8);
    if (error) { setNotice("Recherche impossible : " + error.message); return; }
    setSearchResults((data ?? []) as Profile[]);
  }

  async function openConversation(profile: Profile) {
    setNotice("");
    const { data, error } = await supabase.rpc("start_direct_conversation", { p_other_user: profile.id });
    if (error || !data) { setNotice(error?.message ?? "Impossible d’ouvrir cette conversation."); return; }
    await loadConversations(userId);
    setActiveId(data as string);
    setSearch("");
    setSearchResults([]);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !activeId || sending) return;
    setSending(true);
    const { data, error } = await supabase.from("messages")
      .insert({ conversation_id: activeId, sender_id: userId, body })
      .select("id,conversation_id,sender_id,body,created_at").single();
    if (error) setNotice(error.message);
    else {
      setMessages((current) => current.some((m) => m.id === data.id) ? current : [...current, data as Message]);
      setDraft("");
      await loadConversations(userId);
    }
    setSending(false);
  }

  async function blockMember() {
    if (!otherId || !window.confirm("Bloquer ce membre ? Il ne pourra plus vous envoyer de messages.")) return;
    const { error } = await supabase.from("user_blocks").insert({ blocker_id: userId, blocked_id: otherId });
    if (error) setNotice(error.message);
    else { setNotice("Membre bloqué."); setActiveId(""); await loadConversations(userId); }
  }

  async function reportMessage(message: Message) {
    const reason = window.prompt("Pourquoi souhaitez-vous signaler ce message ?");
    if (!reason?.trim()) return;
    const { error } = await supabase.from("message_reports").insert({ message_id: message.id, reporter_id: userId, reason: reason.trim() });
    setNotice(error ? error.message : "Signalement transmis à l’équipe de modération.");
  }

  if (loading) return <main className="shell section"><p>Chargement de la messagerie...</p></main>;

  return (
    <main>
      <header className="shell topbar">
        <BrandLogo priority />
        <nav className="navlinks"><Link href="/dashboard">Mon espace</Link><Link href="/community">Communauté</Link></nav>
      </header>
      <section className="shell section messages-page">
        <span className="eyebrow">ÉCHANGES ENTRE MEMBRES</span>
        <h1>Messagerie</h1>
        <p className="community-intro">Échangez directement avec les membres qui contribuent à valoriser les langues de la RDC.</p>
        {notice && <p className="notice" role="status">{notice}</p>}
        <div className="messages-layout">
          <aside className="messages-sidebar">
            <label htmlFor="member-search">Nouvelle conversation</label>
            <input id="member-search" value={search} onChange={(e) => searchMembers(e.target.value)} placeholder="Rechercher un membre..." />
            {searchResults.length > 0 && <div className="member-search-results">{searchResults.map((p) => <button key={p.id} onClick={() => openConversation(p)}>{p.display_name}{p.username ? <small> @{p.username}</small> : null}</button>)}</div>}
            <h2>Conversations</h2>
            {conversations.length === 0 ? <p className="empty-notifications">Aucune conversation pour le moment.</p> : conversations.map((c) => {
              const id = c.user_one_id === userId ? c.user_two_id : c.user_one_id;
              const person = profileById.get(id);
              return <button key={c.id} className={"conversation-choice " + (activeId === c.id ? "active" : "")} onClick={() => setActiveId(c.id)}>
                <span className="conversation-avatar">{person?.display_name?.slice(0,1).toUpperCase() ?? "M"}</span>
                <span><strong>{person?.display_name ?? "Membre"}</strong><small>{new Date(c.last_message_at).toLocaleDateString("fr-FR")}</small></span>
              </button>;
            })}
          </aside>
          <section className="messages-thread">
            {!activeConversation ? <div className="messages-empty"><h2>Vos échanges, au même endroit</h2><p>Choisissez une conversation ou recherchez un membre pour commencer.</p></div> : <>
              <div className="thread-header">
                <div><strong>{otherProfile?.display_name ?? "Membre"}</strong>{otherProfile?.username && <small>@{otherProfile.username}</small>}</div>
                <div className="thread-actions"><Link href={"/members/" + otherId}>Profil</Link><button type="button" onClick={blockMember}>Bloquer</button></div>
              </div>
              <div className="message-list" aria-live="polite">
                {messages.length === 0 ? <p className="messages-empty">Démarrez la conversation avec un message respectueux.</p> : messages.map((m) => <article key={m.id} className={"message-bubble " + (m.sender_id === userId ? "mine" : "theirs")}>
                  <p>{m.body}</p><small>{new Date(m.created_at).toLocaleString("fr-FR")}</small>
                  {m.sender_id !== userId && <button type="button" className="message-report" onClick={() => reportMessage(m)}>Signaler</button>}
                </article>)}
              </div>
              <form className="message-composer" onSubmit={sendMessage}>
                <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} rows={2} placeholder="Écrire un message..." aria-label="Votre message" />
                <button className="btn btn-primary" disabled={sending || !draft.trim()}>{sending ? "Envoi..." : "Envoyer"}</button>
              </form>
            </>}
          </section>
        </div>
      </section>
    </main>
  );
}
