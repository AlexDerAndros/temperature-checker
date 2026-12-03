"use client";
import { useEffect, useState } from "react";

//Texte
import { WhatText } from "./texte";
// GSAP
import { gsap } from "gsap/gsap-core";

//Routing
import  Link  from "next/link";
import { useRouter } from "next/navigation";

import { getOwnRooms as getOwnRoomsAction } from "@/backend/getFrontend";
import { Sparkles,  ArrowRight, AlertCircle, Loader2, HomeIcon } from "lucide-react";
//Components Import
import { Login, Register } from "./components/Login_Register";
import { Button } from "./components/Components";
import WarningsSensorsTab from "./components/WarningsSensorsTab";
//Contexts
import { useDarkLight } from "./contexts/DarkLightContext";
import { useAuth } from "./contexts/AuthContext";

type HomepageProps = {
  container: string;
  hover: string;
  transition:string;
};

type ViewState = "landing" | "login" | "register";

export function HomeLandingPage({ container, hover, transition }: HomepageProps) {
  const [view, setView] = useState<ViewState>("landing");
  const padding = "p-6 md:p-8 rounded-md";
  const [temp, setTemp] = useState<number>(22);//Definition eines Number States

  // get-Funktion, die mehrere Variable basierend auf t als Nummerparameter wiedergibt,
  //if, else Statement wo zu verschiedenen Temperaturen verschiedene Farben sowie verschiedene Labels ausgewählt werden
  const getTempColor = (t: number) => {
    if (t < 18) return { text: "text-cold", bg: "bg-cold", label: "Kühl" };
    if (t <= 25) return { text: "text-normal", bg: "bg-normal", label: "Optimal" };
    return { text: "text-warm", bg: "bg-warm", label: "Kritisch" };
  };

  const status = getTempColor(temp); //Rückgabewerte wird als Object an die Konstante Status übergeben

  if (view === "login") {
    return <Login onClick={() => setView("landing")} />;
  } else if (view === "register") {
    return <Register onClick={() => setView("landing")} />;
  } else {
   return (
    <div className="w-full flex justify-center items-center flex-col mb-5">
      
      <main className="w-4/5 flex flex-col gap-y-7 mt-7">
        <section className={`${padding} ${container} ${hover} ${transition} max-w-4xl mx-auto my-8`}>
      <h3 className="font-bold text-2xl md:text-3xl text-center mb-6  ">
        Was ist TempCheck?
      </h3>

      <div className="flex flex-col md:flex-row items-center justify-between gap-8">
        
        {/* Interaktives 2D-Thermometer / Widget */}
        <div className={`w-full  ${transition} hover:scale-105  md:w-1/2 flex flex-col items-center justify-center p-6 bg-btn text-white rounded-xl `}>
          
          {/* Live Temp Display */}
          <div className="text-center mb-4">
            <span className="text-xs font-semibold uppercase tracking-wider ">
              Live-Simulation
            </span>
            <div className={`text-4xl font-black ${status.text} transition-colors duration-200`}>
              {temp.toFixed(1)} °C {/**Nummer Temp wird auf eine Nachkommastelle gerundet */}
            </div>
            <span className={`inline-block px-2.5 py-0.5 mt-1 text-xs font-bold rounded-full  ${status.bg} transition-colors duration-200`}>
              {status.label} {/**Object wird aufgerufen  */}
            </span>
          </div>

          {/* Slider & Skala */}
          <div className="w-full  space-y-2">
            {/**Schieberegler wird mit weiteren Attributen deklariert  */}
            <input 
              type="range" 
              min="10" 
              max="35" 
              step="0.5"
              value={temp}
              onChange={(e) => setTemp(parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
            <div className="flex justify-between text-xs text-slate-400 font-medium px-1">
              <span>10°C</span> 
              <span>22°C</span>
              <span>35°C</span>
            </div>
          </div>
        </div>

        {/* Beschreibungstext */}
        <div className="w-full md:w-1/2">
          <p className=" leading-relaxed text-base md:text-lg">
            {WhatText}
          </p>
        </div>

      </div>
    </section>

        <section className={`${padding} ${container} ${hover} ${transition}  max-w-4xl mx-auto my-8`}>
          <h3 className="font-bold text-center mb-6">Wozu brauchst du TempCheck?</h3>
          <div className={`w-full flex flex-col md:flex-row gap-8 items-center justify-between`} >
           <img 
             src="/images/WhyTempCheck.png" 
             alt="TempCheck Kontrast" 
             className={`w-full md:w-1/2 rounded-lg object-cover hover:scale-105 ${transition}`} 
           />
           <div className="w-full md:w-1/2 leading-relaxed text-lg">
             <ul className="space-y-3 text-sm md:text-base font-medium">
                <li className="flex items-center gap-x-3">
                <span className="text-xl">⚡</span>
               <span>Echtzeit-Überwachung rund um die Uhr</span>
              </li>
              <li className="flex items-center gap-x-3">
               <span className="text-xl">🔔</span>
               <span>Sofortige Warnung bei kritischer Temperatur</span>
             </li>
            <li className="flex items-center gap-x-3">
              <span className="text-xl">📊</span>
              <span>Automatische Daten-Historie & Berichte</span>
            </li>
           </ul>
           </div>
          </div>
        </section>
        
        <section className="text-center font-bold flex flex-col items-center gap-2">
          <Button 
            type="button"
            text="Logge dich jetzt ein!" 
            onClick={() => setView("login")}
            addStyle="bg-cold  hover:opacity-80"
          />

          <span className="text-tertiary text-sm">oder</span>

          <Button 
            type="button"
            text="Registriere dich!" 
            onClick={() => setView("register")}
            addStyle="bg-cold hover:opacity-80"
          />
        </section>
      </main>
    </div>
   );
  }
}


 function Homepage() {
  const { user } = useAuth();
  const {container, containerHover} = useDarkLight();
  const router = useRouter();
  
  const [rooms, setRooms] = useState<any[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);

  // Username formatieren
  let niceName = "";
  if (user && user.email) {
    const email = user.email;
    const username = email.split('@')[0]; 
    niceName = username
      .replace(/[._]/g, ' ') 
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  // Räume laden und automatischen Redirect durchführen, falls Räume existieren
  useEffect(() => {
    const fetchRoomsAndRedirect = async () => {
      if (user && user.email) {
        try {
          const result = await getOwnRoomsAction(user.email);
          if (result.success && result.ownRooms) {
              const sortedRooms = [...result.ownRooms].sort((a: any, b: any) => {
              const timeA = new Date(a.updated_at || a.updatedAt || 0).getTime();
              const timeB = new Date(b.updated_at || b.updatedAt || 0).getTime();
              return timeB - timeA;
            });
            
            setRooms(sortedRooms);

            // Wenn Räume vorhanden sind, direkt zum ersten Raum weiterleiten
            if (sortedRooms.length > 0) {
              const firstRoom: any = sortedRooms[0];
              const firstRoomName = firstRoom.name || firstRoom.id;
              const formattedSlug = firstRoomName.replace(/\s+/g, '-');
              router.push(`/${formattedSlug}/allgemein`);
            }
          }
        } catch (error) {
          console.error("Fehler beim Laden der Räume:", error);
        } finally {
          setLoadingRooms(false);
        }
      } else {
        setLoadingRooms(false);
      }
    };

    fetchRoomsAndRedirect();
  }, [user, router]);

  return (
    <div className="w-full min-h-[calc(100vh-5rem)] flex flex-col items-center px-4 md:px-8 py-6 overflow-x-hidden">
      
      {/* Dashboard Header / Begrüßung */}
      <div className="w-full max-w-4xl flex flex-col items-center text-center mb-8">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/10 text-indigo-500 text-xs sm:text-sm font-semibold mb-3 shadow-sm border border-indigo-500/20">
          <Sparkles size={16} className="animate-pulse" />
          <span>Willkommen zurück, {niceName || "Gast"}!</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          TempCheck Dashboard
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Deine zentrale Übersicht für Temperatur- und Sensordaten.
        </p>
      </div>

      {/* Haupt-Container */}
      <main className="w-full max-w-4xl flex flex-col gap-6 items-center flex-grow">
        
        {loadingRooms ? (
          // Lade-Zustand während geprüft wird, ob Räume da sind
          <div className={`w-full p-12 rounded-2xl flex flex-col items-center justify-center gap-3 ${container} border border-gray-200 dark:border-gray-800 shadow-lg`}>
            <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
            <p className="text-sm font-medium text-gray-500">Überprüfe Räume und leite weiter...</p>
          </div>
        ) : rooms.length === 0 ? (
          // Fall 1: Keine Räume vorhanden (Empty State)
          <div className={`w-full p-8 sm:p-10 rounded-3xl text-center  ${container} border border-gray-200 dark:border-gray-800 shadow-xl flex flex-col items-center gap-4`}>
            <div className="p-4 bg-indigo-500/10 text-indigo-500 rounded-2xl">
              <HomeIcon size={36} />
            </div>
            <div className="flex flex-col gap-1 max-w-md">
              <h3 className="font-bold text-lg">Keine Räume zugewiesen</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Aktuell sind deinem Account noch keine Räume oder Sensoren zugeordnet. Bitte wende dich an einen Administrator oder erstelle einen Raum.
              </p>
            </div>
            <div className="p-3 bg-amber-500/10 text-amber-500 rounded-xl text-xs font-medium flex items-center gap-2 mt-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>Bitte wähle oben im Header einen Raum aus oder erstelle einen.</span>
            </div>
          </div>
        ) : (
          <div className={`w-full p-6 sm:p-8 rounded-3xl ${container} border border-gray-200 dark:border-gray-800 shadow-xl flex flex-col gap-4`}>
            <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Bitte wähle einen Raum aus
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 font-bold">
                {rooms.length} Raum/-e verfügbar
              </span>
            </div>

            {/* Manuelle Raum-Liste als Fallback */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {rooms.map((room: any) => {
                const roomName = room.name || room.id;
                const slug = roomName.replace(/\s+/g, '-');
                return (
                  <Link
                    key={room.id || roomName}
                    href={`/${slug}/uebersicht`}
                    className={`flex items-center justify-between p-4 rounded-2xl ${containerHover} hover:border-indigo-500 border border-transparent transition-all group shadow-sm`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-500 group-hover:scale-105 transition">
                        <HomeIcon size={20} />
                      </div>
                      <div className="flex flex-col text-left">
                        <span className="font-bold text-sm group-hover:text-indigo-500 transition">
                          {roomName}
                        </span>
                        <span className="text-xs text-gray-400">
                          {room.sensors || 0} Sensoren aktiv
                        </span>
                      </div>
                    </div>
                    <ArrowRight size={18} className="text-gray-400 group-hover:translate-x-1 group-hover:text-indigo-500 transition" />
                  </Link>
                );
              })}
            </div>
          </div>
        )}

       <WarningsSensorsTab/>
        

      </main>
    </div>
  );
}

export default function Home() {
  const {user, loading} = useAuth();
  const{container, containerHover} = useDarkLight();
  const hover = `hover:scale-[1.02] hover:shadow-md active:scale-[1.02] md:active:scale-[1.01] active:shadow-md ${containerHover} cursor-pointer`;
  const transition = "transition-alternate duration-300";
  
  if (loading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${container}`}>
        <p className="animate-pulse">Lade Status...</p>
      </div>
    );
   } else if(user) {
     return <Homepage  />
   } 
  else {
    return <HomeLandingPage container={container} hover={hover} transition={transition} />;
  }
  
}
