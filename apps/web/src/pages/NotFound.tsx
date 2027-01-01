import { Link } from "react-router-dom";
import { EmptyState } from "../components/States.tsx";

export default function NotFound() {
  return (
    <div className="section shell">
      <EmptyState title="We can't find that page" action={<Link className="btn btn-gold" to="/events">See all events</Link>}>
        The link may be old or mistyped. Go back to the events, or use the search at the top.
      </EmptyState>
    </div>
  );
}
