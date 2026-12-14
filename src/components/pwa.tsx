"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

/** The browser offers installation once, often before the button is on screen, so keep the offer. */
type InstallOffer = Event & { prompt: () => Promise<unknown> };
let offer: InstallOffer | null = null;
const listeners = new Set<() => void>();

function setOffer(next: InstallOffer | null) {
  offer = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Put once in the root layout. */
export function PwaSetup() {
  useEffect(() => {
    const keep = (event: Event) => {
      event.preventDefault();
      setOffer(event as InstallOffer);
    };
    const installed = () => setOffer(null);
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", installed);
    // Browsers allow service workers only on https or localhost.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error: unknown) => console.warn("No service worker", error));
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  return null;
}

export function InstallButton() {
  const t = useTranslations("nav");
  const available = useSyncExternalStore(
    subscribe,
    () => offer !== null,
    () => false,
  );
  if (!available) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        await offer?.prompt();
        setOffer(null);
      }}
    >
      {t("install")}
    </Button>
  );
}
