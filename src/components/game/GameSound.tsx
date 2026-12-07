"use client";

import { Music, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  gameAudio,
  type MusicTrack,
  type SfxName,
  type SoundSettings,
} from "@/src/lib/game-audio";

const SERVER_SETTINGS: SoundSettings = { music: true, sfx: true, blocked: false };

export function useSoundSettings() {
  return useSyncExternalStore(
    gameAudio.subscribe,
    gameAudio.getSettings,
    () => SERVER_SETTINGS,
  );
}

/** Brauzer səsi yalnız istifadəçi toxunuşundan sonra açır. */
export function useAudioUnlock() {
  useEffect(() => {
    const events = ["pointerdown", "pointerup", "click", "touchend", "keydown"];
    const unlock = () => gameAudio.unlock();
    events.forEach((event) => window.addEventListener(event, unlock, { passive: true }));
    return () =>
      events.forEach((event) => window.removeEventListener(event, unlock));
  }, []);
}

export function useGameMusic(track: MusicTrack | null, urgent = false) {
  useEffect(() => {
    gameAudio.setMusic(track, urgent);
  }, [track, urgent]);
  useEffect(() => () => gameAudio.setMusic(null), []);
}

/** Dəyər dəyişəndə (ilk render istisna) effekt çalır. */
export function useTransitionSound<T>(
  value: T,
  pick: (previous: T, next: T) => SfxName | null,
) {
  const previous = useRef(value);
  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  });
  useEffect(() => {
    if (Object.is(previous.current, value)) return;
    const sfx = pickRef.current(previous.current, value);
    previous.current = value;
    if (sfx) gameAudio.play(sfx);
  }, [value]);
}

/** Son 5 saniyədə hər saniyə tıqqıltı. */
export function useCountdownTicks(seconds: number, active: boolean) {
  useTransitionSound(active ? seconds : -1, (previous, next) =>
    next >= 1 && next <= 5 && next < previous ? "tickUrgent" : null,
  );
}

export function playSfx(name: SfxName) {
  gameAudio.unlock();
  gameAudio.play(name);
}

export function SoundToggles({ withMusic = false }: { withMusic?: boolean }) {
  const settings = useSoundSettings();
  const base =
    "relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-white transition";
  const wantsSound = settings.sfx || (withMusic && settings.music);
  return (
    <>
      {settings.blocked && wantsSound && (
        <button
          type="button"
          onClick={() => playSfx("pop")}
          className="flex h-10 shrink-0 animate-pulse items-center gap-1.5 rounded-full bg-amber-300 px-3 text-sm font-black text-slate-900 shadow-lg"
        >
          <Volume2 className="h-4 w-4" /> Səsi aç
        </button>
      )}
      {withMusic && (
        <button
          type="button"
          onClick={() => gameAudio.setSettings({ music: !settings.music })}
          aria-pressed={settings.music}
          aria-label={settings.music ? "Musiqini söndür" : "Musiqini aç"}
          title={settings.music ? "Musiqini söndür" : "Musiqini aç"}
          className={`${base} ${settings.music ? "bg-white/20 hover:bg-white/30" : "bg-white/10 opacity-60"}`}
        >
          <Music className="h-5 w-5" />
          {!settings.music && (
            <span
              aria-hidden="true"
              className="absolute h-0.5 w-7 rotate-45 rounded-full bg-white"
            />
          )}
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          gameAudio.setSettings({ sfx: !settings.sfx });
          if (!settings.sfx) gameAudio.play("pop");
        }}
        aria-pressed={settings.sfx}
        aria-label={settings.sfx ? "Səsləri söndür" : "Səsləri aç"}
        title={settings.sfx ? "Səsləri söndür" : "Səsləri aç"}
        className={`${base} ${settings.sfx ? "bg-white/20 hover:bg-white/30" : "bg-white/10 opacity-60"}`}
      >
        {settings.sfx ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
      </button>
    </>
  );
}
