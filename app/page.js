"use client";

import { useEffect, useMemo, useState } from "react";

const fallbackProfile = { display_name: "Gentle link", bio: "A little space for everything I share.", profile_image_url: "", background_type: "starfield", background_url: "" };

export default function Home() {
  const [profile, setProfile] = useState(fallbackProfile);
  const [links, setLinks] = useState([]);
  const [tab, setTab] = useState("links");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const response = await fetch("/api/public", { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Public content could not be loaded.");
        if (alive) {
          if (payload.settings) setProfile({ ...fallbackProfile, ...payload.settings });
          setLinks(Array.isArray(payload.links) ? payload.links : []);
        }
      } catch (error) {
        if (alive) console.error("Gentle link public content:", error);
      } finally {
        if (alive) setLoading(false);
      }
    }
    load();
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") load(); };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("pageshow", refreshWhenVisible);
    return () => {
      alive = false;
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("pageshow", refreshWhenVisible);
    };
  }, []);

  const visibleLinks = useMemo(() => links.filter((item) => item.section === tab), [links, tab]);
  function youtubeEmbed(value) {
    try {
      const u = new URL(value);
      let id = "";
      if (u.hostname.includes("youtu.be")) id = u.pathname.slice(1);
      else if (u.hostname.includes("youtube.com")) id = u.searchParams.get("v") || (u.pathname.startsWith("/embed/") ? u.pathname.split("/")[2] : u.pathname.startsWith("/shorts/") ? u.pathname.split("/")[2] : "");
      return id ? "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(id) + "?autoplay=1&mute=1&loop=1&playlist=" + encodeURIComponent(id) + "&controls=0&playsinline=1&rel=0" : "";
    } catch { return ""; }
  }
  const youtubeBackground = profile.background_type === "youtube" ? youtubeEmbed(profile.background_url) : "";

  async function trackClick(id) {
    try { await fetch("/api/click", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ link_id: id }) }); } catch {}
  }

  return (
    <main className={["image", "video", "youtube"].includes(profile.background_type) ? "page-shell custom-background" : "page-shell"}>
      {profile.background_type === "image" && profile.background_url && <div className="custom-bg-image" style={{ backgroundImage: `url("${profile.background_url}")` }} />}
      {profile.background_type === "video" && profile.background_url && <video className="custom-bg-video" src={profile.background_url} autoPlay muted loop playsInline />}
      {youtubeBackground && <div className="custom-bg-youtube"><iframe src={youtubeBackground} title="Gentle link background video" allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" /></div>}
      <div className="ambient-wash" aria-hidden="true" />
      <div className="starfield" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
      <div className="nebula nebula-a" /><div className="nebula nebula-b" />
      <section className="profile-card" aria-label="Gentle link profile">
        <div className="brand-mark" aria-hidden="true"><span>g</span></div>
        <div className="avatar-wrap">
          {profile.profile_image_url ? <img className="avatar" src={profile.profile_image_url} alt={profile.display_name || "Profile"} /> : <div className="avatar avatar-placeholder">g.</div>}
          <span className="online-dot" />
        </div>
        <div className="profile-heading">
          <span className="eyebrow">A LITTLE SPACE ON THE INTERNET</span>
          <h1>{profile.display_name || "Gentle link"}</h1>
          {profile.bio && <p className="bio">{profile.bio}</p>}
        </div>
        <div className="content-divider"><span>EXPLORE</span></div>
        <nav className="tabs" aria-label="Profile sections">
          <button className={tab === "links" ? "tab active" : "tab"} onClick={() => setTab("links")}><span className="tab-symbol">↗</span> Links</button>
          <button className={tab === "shop" ? "tab active" : "tab"} onClick={() => setTab("shop")}><span className="tab-symbol">✧</span> Shop</button>
        </nav>
        <div className="link-list">
          {visibleLinks.map((item, index) => (
            <a className="link-card" href={item.destination_url} target="_blank" rel="noopener noreferrer" key={item.id} onClick={() => trackClick(item.id)}>
              {item.thumbnail_url ? <img className="link-thumb" src={item.thumbnail_url} alt="" loading="lazy" /> : <span className="link-thumb thumb-fallback">{tab === "shop" ? "✦" : "↗"}</span>}
              <span className="link-copy"><span className="link-kicker">{tab === "shop" ? "FEATURED ITEM" : `LINK  ${String(index + 1).padStart(2, "0")}`}</span><span className="link-title">{item.title}</span></span>
              <span className="link-arrow" aria-hidden="true">↗</span>
            </a>
          ))}
          {!visibleLinks.length && <div className="empty-state">{loading ? "Gathering everything for you…" : tab === "shop" ? "New finds are on their way." : "Links will appear here soon."}</div>}
        </div>
        <footer className="footer"><span className="footer-rule" /> <span>MADE WITH CARE</span> <span className="footer-heart">♥</span> <span>GENTLE LINK</span> <span className="footer-rule" /></footer>
      </section>
    </main>
  );
}
