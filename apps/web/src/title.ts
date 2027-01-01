import { useEffect } from "react";

// Sets the browser tab title for a page ("Checkout · VISTARA").
export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · VISTARA` : "VISTARA · See the game from the right seat";
  }, [title]);
}
