"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

type Perfil = "cliente" | "admin";

interface AlertaSonidoCtx {
  /** Reproduce la alerta sonora del perfil actual. */
  play: () => void;
  /** Desbloquea audio con un gesto del usuario (click/tap). */
  unlock: () => void;
  /** Si el sonido está habilitado (admin puede togglear; cliente siempre true). */
  enabled: boolean;
  /** Alterna sonido (solo tiene efecto en admin). */
  toggle: () => void;
  /** Perfil activo. */
  perfil: Perfil;
}

const Ctx = createContext<AlertaSonidoCtx | null>(null);

export function useAlertaSonido(): AlertaSonidoCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAlertaSonido debe usarse dentro de <AlertaSonidoProvider>");
  return c;
}

const SOUND_KEY = "hr-panel-sonido";

const CLIENT_SOURCES = ["/sonidos/llamar-mesero.mp3"];

const MIME: Record<string, string> = {
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": 'audio/mp4; codecs="mp4a.40.2"',
  ".webm": 'audio/webm; codecs="opus"',
};

function aviso(msg: string, detalle?: unknown) {
  if (process.env.NODE_ENV !== "production") console.warn("[alerta-sonido] " + msg, detalle ?? "");
}

function pickSource(urls: string[]): string {
  if (urls.length <= 1) return urls[0] ?? "";
  const probe = document.createElement("audio");
  for (const url of urls) {
    const mime = MIME[url.slice(url.lastIndexOf(".")).toLowerCase()];
    if (!mime || probe.canPlayType(mime)) return url;
  }
  return urls[urls.length - 1];
}

function playBeep(ctx: AudioContext) {
  if (ctx.state === "suspended") ctx.resume();
  [0, 0.18].forEach((delay, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = i === 0 ? 880 : 1320;
    g.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + delay + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.25);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + delay);
    o.stop(ctx.currentTime + delay + 0.3);
  });
}

export function AlertaSonidoProvider({
  perfil,
  children,
}: {
  perfil: Perfil;
  children: React.ReactNode;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const unlockedRef = useRef(false);
  const [adminEnabled, setAdminEnabled] = useState(() => {
    if (perfil !== "admin") return true;
    try {
      return localStorage.getItem(SOUND_KEY) === "1";
    } catch {
      return false;
    }
  });

  const enabled = perfil === "admin" ? adminEnabled : true;

  useEffect(() => {
    if (perfil !== "cliente") return;
    const el = new Audio(pickSource(CLIENT_SOURCES));
    el.preload = "auto";
    el.volume = 0.7;
    const onError = () => aviso(`no se pudo cargar ${el.currentSrc || el.src}`, el.error?.message);
    el.addEventListener("error", onError);
    audioRef.current = el;
    unlockedRef.current = false;
    return () => {
      el.removeEventListener("error", onError);
      el.pause();
      audioRef.current = null;
    };
  }, [perfil]);

  const unlock = useCallback(() => {
    if (perfil === "admin") {
      if (!audioCtxRef.current) audioCtxRef.current = new AudioContext();
      audioCtxRef.current.resume().catch(() => { });
      return;
    }
    const el = audioRef.current;
    if (!el || unlockedRef.current) return;
    el.volume = 0;
    el.play()
      .then(() => {
        el.pause();
        el.currentTime = 0;
        el.volume = 0.7;
        unlockedRef.current = true;
      })
      .catch((err) => {
        el.volume = 0.7;
        aviso("no se pudo desbloquear el audio con este gesto", err);
      });
  }, [perfil]);

  const toggle = useCallback(() => {
    if (perfil !== "admin") return;
    unlock();
    setAdminEnabled((e) => {
      try {
        localStorage.setItem(SOUND_KEY, e ? "0" : "1");
      } catch { }
      return !e;
    });
  }, [perfil, unlock]);

  const play = useCallback(() => {
    if (!enabled) return;
    if (perfil === "admin") {
      if (!audioCtxRef.current) audioCtxRef.current = new AudioContext();
      playBeep(audioCtxRef.current);
      return;
    }
    const el = audioRef.current;
    if (!el) return;
    try {
      el.currentTime = 0;
    } catch {
      /* ignore */
    }
    el.play().catch((err) => {
      aviso(
        unlockedRef.current
          ? "el navegador rechazó reproducir el aviso"
          : "audio bloqueado: falta interacción del usuario en esta pestaña",
        err,
      );
    });
  }, [enabled, perfil]);

  const value = useMemo<AlertaSonidoCtx>(
    () => ({ play, unlock, enabled, toggle, perfil }),
    [play, unlock, enabled, toggle, perfil],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
