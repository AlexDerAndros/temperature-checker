"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BackButton } from "@/components/Components";
import { useEffect, useState, useRef } from "react";
import { onSnapshot, query, collection, where } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { useDarkLight } from "@/contexts/DarkLightContext";
import { db } from "@/config/firebaseClient";
import { getOwnRoomSensors, getOwnRooms } from "@/backend/getFrontend";
import gsap from "gsap";
import { Thermometer, Droplets, Clock, Activity, Cpu, AlertTriangle, ArrowLeft } from "lucide-react";

export default function Dashboard() {
  const { user } = useAuth();
  const { container, containerHover } = useDarkLight();

  const [temperatures, setTemperatures] = useState<any[]>([]);
  const [ownSensors, setOwnSensors] = useState<any[]>([]);
  const [difference, setDifference] = useState(0);
  const [typeDifference, setTypeDifference] = useState("");
  const [loadingData, setLoadingData] = useState(true);

  // Raum-Validierungs States: bis zur abgeschlossenen Prüfung isRoomValid auf false lassen
  const [validatingRoom, setValidatingRoom] = useState(true);
  const [isRoomValid, setIsRoomValid] = useState(false);
  const [errorSide, setErrorSide] = useState(false);
  const [verifiedRoomName, setVerifiedRoomName] = useState("");

  const params = useParams();
  const rawRoomNameFromUrl = params.roomName as string;

  // Refs für GSAP-Animationen und einmalige Initialanimation
  const headerRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  const hasAnimatedRef = useRef(false);

  // 1. Räume laden und URL-Raumnamen gegen Datenbank validieren
  useEffect(() => {
    let cancelled = false;

    const validateAndFetchRooms = async () => {
      // Solange Auth noch nicht aufgelöst ist (user === undefined), im Ladezustand bleiben
      if (user === undefined) {
        setValidatingRoom(true);
        return;
      }

      if (!user?.email) {
        if (!cancelled) {
          setIsRoomValid(false);
          setVerifiedRoomName("");
          setValidatingRoom(false);
          setLoadingData(false);
        }
        return;
      }

      setValidatingRoom(true);
      setLoadingData(true);

      try {
        const result = await getOwnRooms(user.email);
        if (cancelled) return;

        if (result.success && result.ownRooms) {
          const rooms = result.ownRooms;
          const decodedUrlRoom = rawRoomNameFromUrl ? rawRoomNameFromUrl.replace(/-/g, " ") : "";

          const matchedRoom = rooms.find(
            (r: any) => r.name && r.name.toLowerCase() === decodedUrlRoom.toLowerCase()
          );

          if (matchedRoom) {
            setVerifiedRoomName(matchedRoom.id);
            setIsRoomValid(true);
          } else if (decodedUrlRoom.toLowerCase() === "kein raum") {
            setIsRoomValid(true)
            setVerifiedRoomName("Kein Raum")
          } else {
            setIsRoomValid(false);
            setVerifiedRoomName("");
            setLoadingData(false);
          }
        } else {
          setIsRoomValid(false);
          setVerifiedRoomName("");
          setLoadingData(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Fehler bei der Raumvalidierung:", error);
          setIsRoomValid(false);
          setVerifiedRoomName("");
          setLoadingData(false);
        }
      } finally {
        if (!cancelled) {
          setValidatingRoom(false);
        }
      }
    };

    validateAndFetchRooms();

    return () => {
      cancelled = true;
    };
  }, [user, rawRoomNameFromUrl]);

  // 2. Temperaturen flüssig über onSnapshot laden (nur wenn Raum gültig und verifiziert ist)
  useEffect(() => {
    if (!user?.email || !isRoomValid || !verifiedRoomName) return;

    const q = query(
      collection(db, "temperatures"),
      where("user", "==", user.email),
      where("room", "==", verifiedRoomName)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const datas = snapshot.docs
          .map((doc) => {
            const data = doc.data();
            const timestamp = typeof data.timestamp === "number" ? data.timestamp : Date.now();
            const rawDate = new Date(timestamp);

            return {
              ...data,
              id: doc.id,
              timestamp,
              onlyTime: rawDate.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }),
            };
          })
          .sort((a: any, b: any) => b.timestamp - a.timestamp);

        if (datas.length > 0) {
          const newestEntry = datas[0];
          const timePast = newestEntry.timestamp;
          const timeNow = Date.now();

          const diffMs = Math.max(0, timeNow - timePast);
          const difInMin = Math.floor(diffMs / 1000 / 60);

          if (difInMin >= 0) {
            if (difInMin >= 1440) {
              const newNumber = Math.floor(difInMin / 60 / 24);
              setDifference(newNumber);
              setTypeDifference(newNumber === 1 ? "Tag" : "Tagen");
            } else if (difInMin < 1440 && difInMin >= 60) {
              const newNumber = Math.floor(difInMin / 60);
              setDifference(newNumber);
              setTypeDifference(newNumber === 1 ? "Stunde" : "Stunden");
            } else {
              setDifference(difInMin);
              setTypeDifference(difInMin === 1 ? "Minute" : "Minuten");
            }
          }
        } else {
          setDifference(0);
          setTypeDifference("");
        }

        setTemperatures(datas);
        setLoadingData(false);
      },
      (error: any) => {
        console.error("Fehler beim Laden der Temperaturen:", error);
        setLoadingData(false);
      }
    );

    return () => unsubscribe();
  }, [user, verifiedRoomName]);

  // 3. Sensoren des Users laden (nur wenn Raum gültig ist)
  useEffect(() => {

    const initData = async () => {
      if (user && user.email && isRoomValid && verifiedRoomName) {
        try {
          const ownRes = await getOwnRoomSensors(user.email, verifiedRoomName);
          let newArray: any[] = [];
          if (ownRes.success) newArray = ownRes.ownSensors;
          setOwnSensors(newArray);
        } catch (error) {
          console.error("Fehler beim Laden der Sensoren:", error);
        }
      }
    };

    initData();
  }, [user, isRoomValid, verifiedRoomName]);

 // 4. GSAP Entrance Animationen einmalig beim ersten fertigen Laden ausführen
  useEffect(() => {
    if (!validatingRoom && !loadingData && isRoomValid && !hasAnimatedRef.current) {
      hasAnimatedRef.current = true;
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

      if (headerRef.current) {
        tl.fromTo(headerRef.current, { y: -20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45 });
      }
      if (statsRef.current) {
        tl.fromTo(statsRef.current, { y: 15, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4 }, "-=0.25");
      }
      if (cardsRef.current) {
        tl.fromTo(
          cardsRef.current.children,
          { y: 20, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.35, stagger: 0.05 },
          "-=0.2"
        );
      }
    }
  }, [validatingRoom, loadingData, isRoomValid]);

  // 5. Verzögerte Fehleransicht erst nach abgeschlossener Raumprüfung und mit sauberem Cleanup
  useEffect(() => {
    setErrorSide(false);

    if (validatingRoom || isRoomValid) {
      return;
    }

    const timer = setTimeout(() => {
      setErrorSide(true);
    }, 1000);

    return () => clearTimeout(timer);
  }, [validatingRoom, isRoomValid]);

  // Solange Raum geprüft wird ODER (bei gültigem Raum) die ersten Messwerte noch laden: nur Ladeansicht zeigen
  if (validatingRoom) {
    return (
      <div className="w-full min-h-screen flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin"></div>
        <p className="text-secondary text-sm animate-pulse">
          {validatingRoom ? "Überprüfe Raum-Berechtigung..." : "Lade Dashboard-Daten..."}
        </p>
      </div>
    );
  }

  // Erst wenn die Prüfung komplett fertig ist und der Raum nachweislich ungültig ist: Error-Seite zeigen
  if (!isRoomValid && errorSide) {
    return (
      <div className="w-full min-h-screen flex flex-col items-center justify-center px-4">
        <div
          className={`w-full max-w-md p-8 rounded-3xl ${container} border border-secondary/10 shadow-xl flex flex-col items-center text-center gap-4`}
        >
          <div className="p-4 bg-red-500/10 text-red-500 rounded-2xl">
            <AlertTriangle size={36} />
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="font-bold text-lg">Ungültiger oder unbekannter Raum</h3>
            <p className="text-sm text-secondary">
              Der angegebene Raum <span className="font-semibold">"{rawRoomNameFromUrl}"</span> existiert nicht in
              deinem Account oder wurde gelöscht.
            </p>
          </div>
          <Link
            href="/"
            className="mt-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold transition flex items-center gap-2 shadow-md shadow-indigo-500/20"
          >
            <ArrowLeft size={16} />
            Zurück zur Startseite
          </Link>
        </div>
      </div>
    );
  }

  // Raum ist gültig und Daten sind da -> Dashboard rendern
  return (
    <div className="w-full min-h-screen px-4 md:px-12 py-8 flex flex-col items-center">
      <div className="w-full max-w-5xl mb-6">
        <Link href="/">
          <BackButton />
        </Link>
      </div>

      <div className="w-full max-w-5xl flex flex-col gap-8">
        {/* Header & Stats Info-Box */}
        <div ref={headerRef} className="flex flex-col items-center text-center gap-2">
          <h2 className="text-3xl font-extrabold tracking-tight">Dashboard</h2>
          <p className="text-secondary text-sm">Übersicht deiner aktiven Sensoren und Messwerte</p>
        </div>

        {/* Aufgewertete Stats-Bar (Sensor-ID, Raum, Letztes Update) */}
        <div
          ref={statsRef}
          className={`w-full grid grid-cols-1 md:grid-cols-3 gap-4 p-6 rounded-3xl border border-secondary/10 shadow-sm ${container}`}
        >
          {/* Sensor ID Box */}
          <div className="flex items-center gap-4 p-3 rounded-2xl">
            <div className="p-3 rounded-xl bg-indigo-500/10 text-indigo-500">
              <Cpu size={20} />
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-secondary font-medium">Sensor-ID</span>
              <span className="font-bold text-sm truncate max-w-[180px]">
                {ownSensors.length > 0
                  ? ownSensors.map((item) => item.sensorId).join(", ")
                  : "Kein Sensor"}
              </span>
            </div>
          </div>

          {/* Raum Box */}
          <div className="flex items-center gap-4 p-3 rounded-2xl">
            <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-500">
              <Activity size={20} />
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-secondary font-medium">Raum</span>
              <span className="font-bold text-sm">{verifiedRoomName}</span>
            </div>
          </div>

          {/* Letzte Aktualisierung Box */}
          <div className="flex items-center gap-4 p-3 rounded-2xl">
            <div className="p-3 rounded-xl bg-blue-500/10 text-blue-500">
              <Clock size={20} />
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-secondary font-medium">Letztes Update</span>
              <span className="font-bold text-sm">
                {difference > 0 || typeDifference ? `vor ${difference} ${typeDifference}` : "Gerade eben"}
              </span>
            </div>
          </div>
        </div>

        {/* Sektion für Temperaturkarten */}
        <div className="flex flex-col gap-4">
          <h3 className="text-xl font-bold px-1">Messwerte-Historie</h3>

          {temperatures.length === 0 ? (
            <div className={`${container} w-full p-12 text-center rounded-3xl`}>
              <p className="text-secondary">Es sind noch keine Temperaturdaten vorhanden.</p>
            </div>
          ) : (
            <div ref={cardsRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {temperatures.map((temp) => (
                <div
                  key={temp.id}
                  className={`flex flex-col justify-between p-6 rounded-3xl transition-all duration-300 border border-secondary/10 shadow-sm group hover:-translate-y-1 ${container} ${containerHover}`}
                >
                  {/* Karten Header */}
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2.5 rounded-2xl bg-indigo-500/10 text-indigo-500 group-hover:scale-110 transition-transform">
                        <Thermometer size={22} />
                      </div>
                      <div>
                        <span className="text-xs text-secondary font-medium">Messwert</span>
                        <h4 className="font-extrabold text-lg">{temp.temperature} °C</h4>
                      </div>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-secondary/10 text-secondary">
                      {temp.onlyTime}
                    </span>
                  </div>

                  {/* Details der Karte */}
                  <div className="flex flex-col gap-2 pt-3 border-t border-secondary/10 text-sm">
                    <div className="flex justify-between items-center text-secondary">
                      <span className="flex items-center gap-1.5">
                        <Droplets size={16} className="text-blue-500" /> Luftfeuchtigkeit
                      </span>
                      <span className="font-bold">
                        {Math.floor(temp.humidity)}%
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-secondary">
                      <span className="text-xs">Zeitpunkt</span>
                      <span className="text-xs font-medium">{temp.datePlusTime}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}