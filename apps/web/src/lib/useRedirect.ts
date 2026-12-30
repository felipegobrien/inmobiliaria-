"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// A dónde volver después de entrar o registrarse (?redirect=/ruta).
// Solo acepta rutas de este sitio.
export function getRedirect(): string {
  const r = new URLSearchParams(window.location.search).get("redirect");
  return r && /^\/(?![/\\])/.test(r) ? r : "/";
}

/** Agrega el ?redirect actual a un enlace entre login y registro. */
export function useAuthHref(path: string): string {
  const redirect = useSyncExternalStore(subscribe, getRedirect, () => "/");
  return redirect === "/"
    ? path
    : `${path}?redirect=${encodeURIComponent(redirect)}`;
}
