"use client";
import { useState, useEffect } from "react";
// GSAP
import { gsap } from "gsap/gsap-core";
// Charts
import { ResponsiveContainer, LineChart, XAxis, YAxis, Tooltip, Line } from "recharts";
//Routing
import Link from "next/link";
import { useRouter } from "next/navigation";
// Database and Authentication
import { db } from "@/config/firebaseClient";
import { onSnapshot, collection, query, where} from "firebase/firestore";
import { getOwnRooms } from "@/backend/getFrontend";

//Components Import
import { useDarkLight } from "@/contexts/DarkLightContext";
import { useAuth } from "@/contexts/AuthContext";
import { Activity, AlertTriangle, Cpu, TrendingUp, Home, ArrowLeft } from "lucide-react";
import WarningsSensorsTab from "@/components/WarningsSensorsTab";
import { useParams } from "next/navigation";


export default function Homepage() {
  const { container, containerHover } = useDarkLight();
  const router = useRouter();
  const hover = `hover:scale-[1.02] hover:shadow-md active:scale-[1.02] md:active:scale-[1.01] active:shadow-md ${containerHover} cursor-pointer`;
  const transition = "transition-alternate duration-300";
  
  const [temperatures, setTemperatures] = useState<any[]>([]);
  const [difference, setDifference] = useState(0);
  const [typeDifference, setTypeDifference] = useState("");
  const [loadingTemperatures, setLoadingTemperatures] = useState(true);
  
  // Raum-Validierungs States (Standardmäßig auf 'isValidating = true' und 'isRoomValid = false' für sauberes Laden)
  const [isValidating, setIsValidating] = useState(true);
  const [isRoomValid, setIsRoomValid] = useState(false);
  const [verifiedRoomName, setVerifiedRoomName] = useState("");
  const [errorSide, setErrorSide] = useState(false);

  const { user } = useAuth();
  const params = useParams();
  const rawRoomNameFromUrl = params.roomName as string;

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // 1. Räume laden und URL-Raumnamen gegen Datenbank validieren
  useEffect(() => {
    const validateAndFetchRooms = async () => {
      if (!user?.email) {
        if (user === null) {
          setIsRoomValid(false);
          setIsValidating(false);
        }
        return;
      }

      try {
        setIsValidating(true);
        const result = await getOwnRooms(user.email);
        if (result.success && result.ownRooms) {
          const rooms = result.ownRooms;
          
          const decodedUrlRoom = rawRoomNameFromUrl ? rawRoomNameFromUrl.replace(/-/g, ' ') : "";

          const matchedRoom = rooms.find((r: any) => 
            r.name && r.name.toLowerCase() === decodedUrlRoom.toLowerCase()
          );

          if (matchedRoom) {
            setVerifiedRoomName(matchedRoom.id);
            setIsRoomValid(true);
          } else if (decodedUrlRoom.toLowerCase() === "kein raum") {
            setIsRoomValid(true)
            setVerifiedRoomName("Kein Raum")
          } else {
            setIsRoomValid(false);
          }
        } else {
          setIsRoomValid(false);
        }
      } catch (error) {
        console.error("Fehler bei der Raumvalidierung:", error);
        setIsRoomValid(false);
      } finally {
        setIsValidating(false);
      }
    };

    validateAndFetchRooms();
  }, [user, rawRoomNameFromUrl]);

  // 2. Temperaturen laden (nur wenn Validierung erfolgreich und Raum gültig ist)
  useEffect(() => {
    if (!user?.email || !isRoomValid) return;

    const q = query(
      collection(db, 'temperatures'),
      where("user", "==", user.email),
      where("room", "==", verifiedRoomName)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const datas = snapshot.docs.map(doc => {
        const data = doc.data();
        const rawDate = new Date(data.timestamp || Date.now());
        
        return {
          ...data,
          id: doc.id,
          timestamp: data.timestamp || Date.now(),
          onlyTime: rawDate.toLocaleTimeString("de-DE", { hour: '2-digit', minute: '2-digit' })
        };
      });

      if (datas.length > 0) {
        datas.sort((a:any, b:any) => a.timestamp - b.timestamp);
        const newestEntry = datas[datas.length - 1];
        const timePast = newestEntry.timestamp; 
        const timeNow = Date.now(); 
        
        const difference = timeNow - timePast;
        const difInMin = Math.floor(difference / 1000 / 60);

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

      setLoadingTemperatures(false);
      setTemperatures(datas);
    }, (error:any) => {
      console.error("Fehler beim Laden der Temperaturen:", error);
      setLoadingTemperatures(false);
    });

    return () => unsubscribe();
  }, [user, isRoomValid]);
   useEffect(() => {
    setErrorSide(false);

    if (isValidating || isRoomValid) {
      return;
    }

    const timer = setTimeout(() => {
      setErrorSide(true);
    }, 1000);

    return () => clearTimeout(timer);
  }, [isValidating, isRoomValid]);
 
  if (isValidating) {
    return (
      <div className="w-full min-h-[calc(100vh-5rem)] flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin"></div>
        <p className="text-secondary text-sm animate-pulse">Überprüfe Raum-Berechtigung...</p>
      </div>
    );
  }

  // Zustand 2: Wenn der Raum nach der Prüfung ungültig ist (Fehlerseite)
  if (!isRoomValid && errorSide) {
    return (
      <div className="w-full min-h-[calc(100vh-5rem)] flex flex-col items-center justify-center px-4">
        <div className={`w-full max-w-md p-8 rounded-3xl ${container} border border-secondary/10 shadow-xl flex flex-col items-center text-center gap-4`}>
          <div className="p-4 bg-red-500/10 text-red-500 rounded-2xl">
            <AlertTriangle size={36} />
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="font-bold text-lg">Ungültiger oder unbekannter Raum</h3>
            <p className="text-sm text-secondary">
              Der angegebene Raum <span className="font-semibold">"{rawRoomNameFromUrl}"</span> existiert nicht in deinem Account oder wurde gelöscht.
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

  // Zustand 3: Raum ist offiziell gültig -> Reguläres Dashboard anzeigen
  return (
    <div className="w-full min-h-[calc(100vh-5rem)] flex flex-col items-center px-4 md:px-8 py-6 overflow-x-hidden">
      
      {/* Dashboard Header */}
      <div className="w-full max-w-5xl flex flex-col items-center text-center mb-8">
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 text-indigo-500 text-xs font-semibold mb-2">
          <Activity size={14} />
          <span>Live-Überwachung</span>
        </div>
        <h2 className={`font-extrabold text-2xl md:text-3xl tracking-tight ${transition} hover:text-secondary`}>
          Temperatur Dashboard vom Raum: {verifiedRoomName}
        </h2>
        <p className="text-sm text-secondary mt-1">Echtzeit-Daten und Sensorstatus im Überblick</p>
      </div>
      
      {/* Haupt-Container */}
      <main className="w-full max-w-5xl flex flex-col gap-6 items-center">
        
        {loadingTemperatures === true ? (
          <div className={`w-full h-96 flex flex-col items-center justify-center gap-3 rounded-3xl ${container} border border-secondary/10 shadow-sm`}>
            <div className="w-8 h-8 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin"></div>
            <p className="text-secondary text-sm animate-pulse">Lade Status und Messwerte...</p>
          </div>
        ) : temperatures.length === 0 ? (
          <div className={`w-full h-96 flex flex-col items-center justify-center gap-3 rounded-3xl ${container} border border-secondary/10 shadow-sm p-6 text-center`}>
            <div className="p-3.5 rounded-2xl bg-indigo-500/10 text-indigo-500 mb-1">
              <Activity size={28} />
            </div>
            <h3 className="font-bold text-lg">Keine Temperaturdaten vorhanden</h3>
            <p className="text-secondary text-sm max-w-sm">
              Aktuell liegen keine Messwerte für diesen Sensor vor. Sobald Daten eintreffen, erscheint hier das Live-Diagramm.
            </p>
          </div>
        ) : (
          <Link 
            href={`/${rawRoomNameFromUrl}/uebersicht`}
            className={`w-full flex flex-col gap-4 ${container} rounded-3xl border border-secondary/10 ${transition} ${hover} p-6 md:p-8 shadow-sm group cursor-pointer`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-secondary/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500">
                  <TrendingUp size={18} />
                </div>
                <h3 className={`font-bold text-base md:text-lg ${transition}`}>
                  Liniendiagramm der letzten 2 Messungsstunden
                </h3>
              </div>
              {mounted && (
                <span className="text-xs font-medium px-3 py-1 rounded-full bg-secondary/10 text-secondary w-fit">
                  Aktualisiert vor {difference} {typeDifference}
                </span>
              )}
            </div>

            {/* Recharts Diagramm */}
            <div className="w-full h-[280px] md:h-[340px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={temperatures} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis 
                    dataKey="onlyTime" 
                    stroke="currentColor" 
                    opacity={0.6}
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                  />
                  <YAxis 
                    stroke="currentColor" 
                    opacity={0.6}
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    domain={['auto', 'auto']}
                  />
                  <Tooltip 
                    labelFormatter={(value, items) => {
                        const item = items[0]?.payload;
                        return item ? `Zeitpunkt: ${item.datePlusTime}` : value;
                    }}
                    formatter={(value: any) => [`${value} °C`, "Temperatur"]}
                    contentStyle={{ 
                        backgroundColor: "var(--color-container)", 
                        borderRadius: "1rem", 
                        border: "1px solid rgba(107, 114, 128, 0.2)",
                        boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
                        color: "var(--color-primary)"
                    }}
                    itemStyle={{
                        color: "var(--color-primary)",
                        fontWeight: "600"
                    }}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="temperature" 
                    stroke="#6366f1" 
                    strokeWidth={3} 
                    dot={false}
                    activeDot={{ r: 6, fill: "#6366f1" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Link>
        )}
        <WarningsSensorsTab/>

      </main>
    </div> 
  );
}