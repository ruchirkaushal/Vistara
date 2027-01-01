import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./styles/common.css";
import "./styles/index.css";
import "./styles/event.css";
import "./styles/seats.css";
import "./styles/checkout.css";
import "./styles/app.css";
import "./styles/browse.css";
import "./styles/venue.css";
import "./styles/account.css";
import "./styles/foundation.css";
import "./styles/motion.css";
import Layout from "./components/Layout.tsx";
import Home from "./pages/Home.tsx";
import Events from "./pages/Events.tsx";
import EventDetail from "./pages/EventDetail.tsx";
import Event from "./pages/Event.tsx";
import Seats from "./pages/Seats.tsx";
import Venue3D from "./pages/Venue3D.tsx";
import Checkout from "./pages/Checkout.tsx";
import OrderPage from "./pages/OrderPage.tsx";
import FindOrder from "./pages/FindOrder.tsx";
import Account from "./pages/Account.tsx";
import Login from "./pages/Login.tsx";
import Reset from "./pages/Reset.tsx";
import Admin from "./pages/Admin.tsx";
import NotFound from "./pages/NotFound.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/events" element={<Events />} />
          <Route path="/events/:id" element={<EventDetail />} />
          <Route path="/events/:id/tickets" element={<Event />} />
          <Route path="/events/:id/seats/:code" element={<Seats />} />
          <Route path="/events/:id/3d" element={<Venue3D />} />
          <Route path="/checkout/:holdId" element={<Checkout />} />
          <Route path="/order/:orderNo" element={<OrderPage />} />
          <Route path="/find-order" element={<FindOrder />} />
          <Route path="/account" element={<Account />} />
          <Route path="/account/password" element={<Account passwords />} />
          <Route path="/login" element={<Login />} />
          <Route path="/reset" element={<Reset />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
