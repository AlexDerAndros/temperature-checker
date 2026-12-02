"use client";
import { useState, useEffect } from "react";
// GSAP
import { gsap } from "gsap/gsap-core";
// Charts
import { ResponsiveContainer, LineChart, XAxis, YAxis, Tooltip, Line } from "recharts";
//Routing
import  Link  from "next/link";
// Database and Authentification
import { db } from "@/config/firebaseClient";
import { onSnapshot, collection, query, where} from "firebase/firestore";
import { getOwnSensors } from "@/backend/getFrontend";

//Components Import
import { useDarkLight } from "@/contexts/DarkLightContext";
import { useAuth } from "@/contexts/AuthContext";
import { Activity, AlertTriangle, Cpu, TrendingUp } from "lucide-react";

import { useParams } from "next/navigation";


export default function Homepage() {
  const{container, containerHover} = useDarkLight();
  const hover = `hover:scale-[1.02] hover:shadow-md active:scale-[1.02] md:active:scale-[1.01] active:shadow-md ${containerHover} cursor-pointer`;
  const transition = "transition-alternate duration-300";
  const [ownSensors, setOwnSensors] = useState<any[]>([]);
  const [temperatures, setTemperatures] = useState<any[]>([]);
  const [difference, setDifference] = useState(0);
  const [typeDifference, setTypeDifference] = useState("");
  const [loading, setLoading] = useState(true);
  const [sensorColor, setSensorColor] = useState("");
  const { user } = useAuth();
  const params = useParams();
  const roomName = params.roomName as string;

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    // Warten, bis der User geladen ist, bevor die Abfrage startet
    if (!user) return;

    // Query mit Filter auf den eingeloggten User erstellen
    // (Je nachdem, ob 'user' ein Objekt mit .email ist oder direkt die E-Mail: user?.email oder user)
    const q = query(
      collection(db, 'temperatures'),
      where("user", "==", user?.email) // Falls 'user' direkt ein String ist, hier nur 'user' nutzen
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      // 1. Daten auslesen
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
        // 2. Sortieren, damit das neueste Element ganz hinten steht
        datas.sort((a:any, b:any) => a.timestamp - b.timestamp);

        // 3. Den neuesten Eintrag greifen (letzter Index im sortierten Array)
        const newestEntry = datas[datas.length - 1];

        // 4. Differenz fehlerfrei berechnen
        const timePast = newestEntry.timestamp; 
        const timeNow = Date.now(); 
        
        const difference = timeNow - timePast;
        const difInMin = Math.floor(difference / 1000 / 60);

        // 5. States setzen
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

      setLoading(false);
      setTemperatures(datas);
    }, (error:any) => {
      console.error("Fehler beim Laden der Temperaturen:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // Sensoren des Users laden
  useEffect(() => {
    const initData = async () => {
      if (user && user.email) {
        try {
          const ownRes = await getOwnSensors(user.email);
          let newArray: any[] = [];
          if (ownRes.success) newArray = ownRes.ownSensors;
          
          if (newArray.length <= 0) {
            setSensorColor("bg-warm");
          } else {
            setSensorColor("bg-normal");
          }
          setOwnSensors(newArray);
        } catch (error) {
          console.error("Fehler beim Laden der Sensoren:", error);
        }
      }
    };
     
    initData();
  }, [user]);
 
  return (
    <div className="w-full min-h-[calc(100vh-5rem)] flex flex-col items-center px-4 md:px-8 py-6 overflow-x-hidden">
      
      {/* Dashboard Header */}
      <div className="w-full max-w-5xl flex flex-col items-center text-center mb-8">
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 text-indigo-500 text-xs font-semibold mb-2">
          <Activity size={14} />
          <span>Live-Überwachung</span>
        </div>
        <h2 className={`font-extrabold text-2xl md:text-3xl tracking-tight ${transition} hover:text-secondary`}>
          Temperatur Dashboard vom Raum: {roomName}
        </h2>
        <p className="text-sm text-secondary mt-1">Echtzeit-Daten und Sensorstatus im Überblick</p>
      </div>
      
      {/* Haupt-Container */}
      <main className="w-full max-w-5xl flex flex-col gap-6 items-center">
        
        {/* Ladezustand, Leerzustand oder Haupt-Card mit Diagramm */}
        {loading === true ? (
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
            href={`/${roomName}/uebersicht`}
            className={`w-full flex flex-col gap-4 ${container} rounded-3xl border border-secondary/10 ${transition} ${hover} p-6 md:p-8 shadow-sm group cursor-pointer`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-secondary/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500">
                  <TrendingUp size={18} />
                </div>
                <h3 className={`font-bold text-base md:text-lg ${transition}`}>
                  Liniendiagramm der letzten 2 Stunden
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

        {/* Sidebar / Untere Info-Cards (Volle Breite im Grid) */}
        <aside className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
          
          {/* Warnungen Card */}
          <Link href="/warnungen" className="w-full">
            <section className={`${container} w-full rounded-3xl border border-secondary/10 p-6 flex items-center justify-between ${transition} ${hover} shadow-sm group cursor-pointer`}>
              <div className="flex items-center gap-4">
                <div className="p-3.5 rounded-2xl bg-amber-500/10 text-amber-500 group-hover:scale-110 transition-transform">
                  <AlertTriangle size={24} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-secondary font-medium">System Status</span>
                  <h3 className="font-bold text-lg">Warnungen</h3>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-extrabold">0</span>
                <div className="w-4 h-4 bg-normal rounded-full aniTemp shadow-md shadow-emerald-500/50"></div>
              </div>
            </section>
          </Link>

          {/* Aktive Sensoren Card */}
          <Link href="/sensoren" className="w-full">
            <section className={`${container} w-full rounded-3xl border border-secondary/10 p-6 flex items-center justify-between ${transition} ${hover} shadow-sm group cursor-pointer`}>
              <div className="flex items-center gap-4">
                <div className="p-3.5 rounded-2xl bg-indigo-500/10 text-indigo-500 group-hover:scale-110 transition-transform">
                  <Cpu size={24} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs text-secondary font-medium">Hardware</span>
                  <h3 className="font-bold text-lg">Aktive Sensoren</h3>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-extrabold">{ownSensors?.length ?? 0}</span>
                <div className={`w-4 h-4 ${sensorColor} rounded-full aniTemp shadow-md`}></div>
              </div>
            </section>
          </Link>

        </aside>

      </main>
    </div> 
  );
}