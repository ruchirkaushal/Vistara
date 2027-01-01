import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { CATEGORIES } from "@vistara/shared";
import { useApi } from "../api.ts";

const Logo = () => (
  <Link className="logo" to="/"><img src="/favicon.svg" alt="" width="36" height="36" />VISTARA<span>See the game from the right seat</span></Link>
);

const TITLES: [RegExp, string][] = [
  [/^\/$/, ""], [/^\/events$/, "Events"], [/^\/events\/[^/]+\/3d$/, "Choose seats in 3D"], [/^\/events\/[^/]+\/seats\//, "Pick your seats"],
  [/^\/events\//, "Event"], [/^\/checkout/, "Checkout"], [/^\/order/, "Your tickets"], [/^\/find-order/, "Find my order"],
  [/^\/account\/password/, "Change password"], [/^\/account/, "My bookings"], [/^\/login/, "Log in"], [/^\/reset/, "Reset password"], [/^\/admin/, "Organiser dashboard"],
];

export default function Layout() {
  const [q, setQ] = useState("");
  const [city, setCity] = useState(localStorage.getItem("city") || "");
  const [open, setOpen] = useState(false);
  const cities = useApi<{ cities: string[] }>("/cities").data?.cities || [];
  const go = useNavigate();
  const { pathname, search } = useLocation();
  // asked again on every page change, so the button follows log in and log out
  const user = useApi<{ user: unknown }>(`/auth/me?page=${pathname}`).data?.user;
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const category = new URLSearchParams(search).get("category");

  // every page gets its own title, and keyboard and screen-reader users land at the top of the new page
  useEffect(() => {
    const hit = TITLES.find(([re]) => re.test(pathname));
    document.title = hit ? (hit[1] ? `${hit[1]} · VISTARA` : "VISTARA · See the game from the right seat") : "Page not found · VISTARA";
    setOpen(false);
    if (first.current) first.current = false;
    else main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname]);

  const pickCity = (c: string) => {
    localStorage.setItem("city", c);
    setCity(c);
  };

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to content</a>
      <header className="header">
        <div className="header-top">
          <Logo />
          <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="header-panel" onClick={() => setOpen(!open)}>{open ? "Close" : "Search & menu"}</button>
          <div className={"header-panel" + (open ? " open" : "")} id="header-panel">
            <label className="city-label">
              <span className="sr-only">City</span>
              <select aria-label="City" value={city} onChange={(e) => pickCity(e.target.value)}>
                <option value="">All cities</option>
                {cities.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); go(`/events?q=${encodeURIComponent(q)}`); }}>
              <label className="sr-only" htmlFor="site-search">Search events</label>
              <input id="site-search" type="search" placeholder="Team, race or ground" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
              {q && <button type="button" className="clear" aria-label="Clear search" onClick={() => setQ("")}>✕</button>}
              <button type="submit">Search</button>
            </form>
            <Link className="btn btn-light btn-small" to="/account">My bookings</Link>
            {user === null && <Link className="btn btn-gold btn-small" to="/login">Log in</Link>}
          </div>
        </div>
        <nav className="menu" aria-label="Main">
          <ul>
            <li><NavLink to="/" end>Home</NavLink></li>
            {CATEGORIES.filter((c) => !c.soon).map((c) => (
              <li key={c.id}><Link to={`/events?category=${c.id}`} className={pathname === "/events" && category === c.id ? "active" : ""} aria-current={pathname === "/events" && category === c.id ? "page" : undefined}>{c.label}</Link></li>
            ))}
            <li><NavLink to="/find-order">Find my order</NavLink></li>
          </ul>
        </nav>
      </header>
      <main id="main" ref={main} tabIndex={-1}>
        <Outlet context={city} />
      </main>
      <footer className="footer">
        <div className="shell footer-cols">
          <div><Logo /></div>
          <nav aria-label="Footer">
            <h4>Buy</h4>
            <ul>
              <li><Link to="/events">All events</Link></li>
              <li><Link to="/account">My bookings</Link></li>
              <li><Link to="/find-order">Lost your tickets? Find my order</Link></li>
            </ul>
          </nav>
        </div>
        <div className="shell"><p className="legal-line">Payments on this site are a demo: nothing is charged.</p></div>
      </footer>
    </>
  );
}
