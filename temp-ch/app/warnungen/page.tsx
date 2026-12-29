"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  Cpu,
  Flame,
  Home,
  Snowflake,
  Thermometer,
  Trash2,
} from "lucide-react";
import { gsap } from "gsap";
import { BackButton } from "@/components/Components";
import { getWarnings } from "@/backend/getFrontend";
import { deleteWarning } from "@/backend/actions";
import { askGemini } from "@/backend/analyse";
import { useAuth } from "@/contexts/AuthContext";
import { useDarkLight } from "@/contexts/DarkLightContext";

interface WarningItem {
  id: string;
  room?: string;
  sensorId?: string;
  time?: string;
  timestamp?: number;
  temperature?: number;
  warning?: string;
  reason?: string;
}

const GIF_LINKS = {
  alertWarm: "/gifs/warm.gif",
  alertCold: "https://media.giphy.com/media/s4Bi420mMDRBK/giphy.gif",
};

const getTimestampMs = (item: WarningItem): number => {
  if (typeof item.timestamp === "number") {
    return item.timestamp;
  }
  if (typeof item.time === "string") {
    // Erwartet Format "DD.MM.YYYY, HH:mm:ss"
    const [datePart, timePart] = item.time.split(",").map((part) => part.trim());
    if (datePart && timePart) {
      const [day, month, year] = datePart.split(".").map(Number);
      const [hour, minute, second] = timePart.split(":").map(Number);
      const parsed = new Date(
        year,
        (month || 1) - 1,
        day || 1,
        hour || 0,
        minute || 0,
        second || 0
      ).getTime();
      if (!Number.isNaN(parsed)) return parsed;
    }
  }
  return 0;
};

export default function WarningsPage() {
  const { user } = useAuth();
  const { container, containerHover } = useDarkLight();

  const [warnings, setWarnings] = useState<WarningItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [brokenGifs, setBrokenGifs] = useState<Record<string, boolean>>({});

  // Gemini-Test States
  const [inputG, setInputG] = useState("");
  const [outputG, setOutputG] = useState("");
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [geminiError, setGeminiError] = useState<string | null>(null);

  const pageRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const transition = "transition-all duration-300";
  const rowHover = `hover:translate-x-1 ${containerHover}`;

  const loadWarnings = useCallback(async (isCancelled?: () => boolean) => {
    if (!user?.email) {
      if (!isCancelled?.()) {
        setWarnings([]);
        setLoading(false);
      }
      return;
    }

    if (!isCancelled?.()) {
      setLoading(true);
      setErrorMsg(null);
    }

    try {
      const res = await getWarnings(user.email);
      if (isCancelled?.()) return;

      if (res.success && Array.isArray(res.warnings)) {
        const sorted = [...res.warnings].sort(
          (a, b) => getTimestampMs(b) - getTimestampMs(a)
        );
        setWarnings(sorted);
      } else {
        setErrorMsg(res.error || "Warnungen konnten nicht geladen werden.");
      }
    } catch (err) {
      console.error("Fehler beim Laden der Warnungen:", err);
      if (!isCancelled?.()) {
        setErrorMsg("Fehler beim Abrufen der Warnungen.");
      }
    } finally {
      if (!isCancelled?.()) {
        setLoading(false);
      }
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    loadWarnings(() => cancelled);

    return () => {
      cancelled = true;
    };
  }, [loadWarnings]);

  useEffect(() => {
    if (!pageRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        pageRef.current,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" }
      );
    }, pageRef);

    return () => ctx.revert();
  }, []);

  const handleDelete = async (id: string) => {
    if (!id || deletingId) return;
    setDeletingId(id);

    const rowEl = itemRefs.current[id];
    const btnEl = btnRefs.current[id];

    if (btnEl) {
      gsap.to(btnEl, {
        scale: 0.85,
        rotate: -15,
        duration: 0.14,
        yoyo: true,
        repeat: 1,
        ease: "power2.inOut",
      });
    }

    if (rowEl) {
      gsap.to(rowEl, {
        x: 60,
        opacity: 0,
        duration: 0.24,
        ease: "power2.in",
      });
    }

    try {
      const result = await deleteWarning(id);
      if (result?.success) {
        setWarnings((prev) => prev.filter((item) => item.id !== id));
      } else if (rowEl) {
        gsap.to(rowEl, { x: 0, opacity: 1, duration: 0.2, ease: "power2.out" });
      }
    } catch (e) {
      console.error("Fehler beim Löschen:", e);
      if (rowEl) {
        gsap.to(rowEl, { x: 0, opacity: 1, duration: 0.2, ease: "power2.out" });
      }
    } finally {
      setDeletingId(null);
    }
  };

 const handleGeminiTest = async (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed || geminiLoading) return;

    setGeminiLoading(true);
    setGeminiError(null);
    setOutputG("");

    try {
      const result = await askGemini(trimmed);
      if (result?.ok) {
        setOutputG(result.text || "Leere Antwort von Gemini erhalten.");
      } else {
        const errMessage =
          typeof result?.error === "string"
            ? result.error
            : result?.error instanceof Error
            ? result.error.message
            : "Gemini-Anfrage fehlgeschlagen.";
        setGeminiError(errMessage);
      }
    } catch (e: unknown) {
      console.error("Fehler beim Gemini-Test:", e);
      const catchMessage =
        e instanceof Error
          ? e.message
          : "Unerwarteter Fehler beim Aufruf von Gemini.";
      setGeminiError(catchMessage);
    } finally {
      setGeminiLoading(false);
    }
  };

  return (
    <div
      ref={pageRef}
      className="w-full min-h-[calc(100vh-5rem)] flex flex-col items-center px-4 md:px-10 py-8 overflow-x-hidden"
    >
      <div className="w-full max-w-5xl flex flex-col gap-8">
        {/* Offene Kopfzeile ohne schweren Kasten */}
        <header className="flex flex-col gap-5 border-b border-secondary/15 pb-6">
          <div className="flex items-center justify-between gap-4">
            <Link href="/">
              <BackButton />
            </Link>
            <span className="text-xs font-semibold px-3.5 py-1.5 rounded-full bg-amber-500/10 text-amber-500">
              {warnings.length} {warnings.length === 1 ? "Warnung" : "Warnungen"}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-500">
                <AlertTriangle size={24} />
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
                  Warnungen
                </h1>
                <p className="text-sm text-secondary mt-0.5">
                  Räumeübergreifende Temperatur-Warnungen im Überblick
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Direkt in den Seitenfluss integrierter Inhalt */}
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
            <div className="w-8 h-8 rounded-full border-4 border-amber-500 border-t-transparent animate-spin" />
            <p className="text-sm text-secondary animate-pulse">
              Lade Warnungen...
            </p>
          </div>
        ) : errorMsg ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-[var(--color-warm)]">
              {errorMsg}
            </p>
          </div>
        ) : warnings.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[var(--color-normal)]" />
              <p className="font-bold text-base">Keine aktiven Warnungen</p>
            </div>
            <p className="text-sm text-secondary max-w-md">
              Alles läuft im grünen Bereich – aktuell gab es keine Grenzwertverstöße.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-secondary/15">
            {warnings.map((item) => {
              const isLow = item.warning?.toLowerCase().includes("niedrig");
              const badgeColor = isLow
                ? "bg-[var(--color-cold)]/15 text-[var(--color-cold)]"
                : "bg-[var(--color-warm)]/15 text-[var(--color-warm)]";
              const dotColor = isLow
                ? "bg-[var(--color-cold)]"
                : "bg-[var(--color-warm)]";
              const gifKey = isLow ? "alertCold" : "alertWarm";
              const gifSrc = isLow ? GIF_LINKS.alertCold : GIF_LINKS.alertWarm;
              const showGif = !brokenGifs[gifKey];

              return (
                <article
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[item.id] = el;
                  }}
                  className={`${container} py-5 px-4 md:px-6 first:rounded-t-2xl last:rounded-b-2xl ${transition} ${rowHover} flex flex-col gap-3`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {showGif ? (
                        <img
                          src={gifSrc}
                          alt={isLow ? "Kalte Temperatur GIF" : "Warme Temperatur GIF"}
                          onError={() =>
                            setBrokenGifs((prev) => ({ ...prev, [gifKey]: true }))
                          }
                          className="w-11 h-11 rounded-xl object-cover shrink-0"
                        />
                      ) : (
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${badgeColor}`}
                        >
                          {isLow ? <Snowflake size={18} /> : <Flame size={18} />}
                        </div>
                      )}
                      <span className={`w-2.5 h-2.5 rounded-full ${dotColor}`} />
                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full ${badgeColor}`}
                      >
                        {item.warning || "Temperaturwarnung"}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      {typeof item.temperature === "number" && (
                        <span className="flex items-center gap-1.5 text-lg font-extrabold">
                          <Thermometer size={18} className="text-secondary" />
                          {item.temperature}°C
                        </span>
                      )}

                      <button
                        ref={(el) => {
                          btnRefs.current[item.id] = el;
                        }}
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleDelete(item.id)}
                        aria-label="Warnung löschen"
                        className="p-2 rounded-xl bg-[var(--color-btn)] text-[var(--color-inverse)] hover:bg-[var(--color-btn-hover)] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-secondary pl-0 sm:pl-13">
                    <span className="flex items-center gap-1.5">
                      <Home size={14} />
                      Raum: <strong className="font-semibold">{item.room || "—"}</strong>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Cpu size={14} />
                      Sensor: <strong className="font-semibold">{item.sensorId || "—"}</strong>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Clock size={14} />
                      Zeit: <strong className="font-semibold">{item.time || "—"}</strong>
                    </span>
                  </div>

                  {item.reason && (
                    <div className="pt-2.5 pl-0 sm:pl-13 text-xs text-secondary">
                      <span className="font-semibold">Möglicher Grund (KI): </span>
                      <span>{item.reason}</span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Gemini-Testbereich
        <section
          className={`${container} ${transition} p-5 md:p-6 rounded-2xl border border-secondary/15 flex flex-col gap-4`}
        >
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-bold">Gemini API Test</h2>
            <p className="text-xs text-secondary">
              Teste deinen `askGemini`-Aufruf direkt mit einem beliebigen Prompt.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={inputG}
              onChange={(e) => setInputG(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleGeminiTest(inputG);
                }
              }}
              placeholder="z. B. Warum könnte es im Wohnzimmer plötzlich 29 °C sein?"
              className="flex-1 px-4 py-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-secondary/20 text-sm outline-none focus:border-amber-500 transition-colors"
            />
            <button
              type="button"
              disabled={geminiLoading || !inputG.trim()}
              onClick={() => handleGeminiTest(inputG)}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--color-btn)] text-[var(--color-inverse)] hover:bg-[var(--color-btn-hover)] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {geminiLoading ? "Sendet..." : "Senden"}
            </button>
          </div>

          {geminiError && (
            <p className="text-xs font-medium text-[var(--color-warm)]">
              {geminiError}
            </p>
          )}

          {outputG && (
            <div className="p-4 rounded-xl bg-black/5 dark:bg-white/5 text-sm leading-relaxed whitespace-pre-line">
              {outputG}
            </div>
          )}
        </section> */}
      </div>
    </div>
  );
}