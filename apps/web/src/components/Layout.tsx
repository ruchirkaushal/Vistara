import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { CATEGORIES } from "@vistara/shared";
import { useApi } from "../api.ts";

const Logo = () => (
  <Link className="logo" to="/">VISTARA<span>See the game from the right seat</span></Link>
);

export default function Layout() {
  const [q, setQ] = useState("");
  const [city, setCity] = useState(localStorage.getItem("city") || "");
  const cities = useApi<{ cities: string[] }>("/cities").data?.cities || [];
  const go = useNavigate();
  // asked again on every page change, so the button follows log in and log out
  const user = useApi<{ user: unknown }>(`/auth/me?page=${useLocation().pathname}`).data?.user;
  const pickCity = (c: string) => {
    localStorage.setItem("city", c);
    setCity(c);
  };

  return (
    <>
      <div className="header">
        <div className="header-top">
          <Logo />
          <select aria-label="City" value={city} onChange={(e) => pickCity(e.target.value)}>
            <option value="">All cities</option>
            {cities.map((c) => <option key={c}>{c}</option>)}
          </select>
          <form className="search" onSubmit={(e) => { e.preventDefault(); go(`/events?q=${encodeURIComponent(q)}`); }}>
            <input type="search" placeholder="Team, race or ground" value={q} onChange={(e) => setQ(e.target.value)} />
            <button>Search</button>
          </form>
          <Link className="btn btn-light btn-small" to="/account">My bookings</Link>
          {user === null && <Link className="btn btn-gold btn-small" to="/login">Log in</Link>}
        </div>
        <div className="menu">
          <ul>
            <li><NavLink to="/" end>Home</NavLink></li>
            {CATEGORIES.filter((c) => !c.soon).map((c) => <li key={c.id}><Link to={`/events?category=${c.id}`}>{c.label}</Link></li>)}
            <li><NavLink to="/find-order">Find my order</NavLink></li>
          </ul>
        </div>
      </div>
      <Outlet context={city} />
      <div className="footer">
        <div className="shell footer-cols">
          <div><Logo /></div>
          <div>
            <h4>Buy</h4>
            <ul>
              <li><Link to="/events">All events</Link></li>
              <li><Link to="/account">My bookings</Link></li>
              <li><Link to="/find-order">Find an order</Link></li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
