"use client";
import { getOwnSensors, getWarnings } from "@/backend/getFrontend";
import { Activity, AlertTriangle, Cpu, TrendingUp } from "lucide-react";
import  Link  from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { useDarkLight } from "@/contexts/DarkLightContext";
import { useState, useEffect } from "react";



export default function WarningsSensorsTab() {
    const {container, containerHover} = useDarkLight();
    const {user} = useAuth();
    const hover = `hover:scale-[1.02] hover:shadow-md active:scale-[1.02] md:active:scale-[1.01] active:shadow-md ${containerHover} cursor-pointer`;
    const transition = "transition-alternate duration-300";
    const [ownSensors, setOwnSensors] = useState<any[]>([]);
    const [sensorColor, setSensorColor] = useState("");
    const [warnings, setWarnings] = useState<any[]>([]);
    const [warningsColor, setWarningsColor] = useState("");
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

  useEffect(() => {
    const initWarnings = async() => {
        if (user && user.email) {
        try {
          const res = await getWarnings(user.email);
          let newArray: any[] = [];
          if (res.success) newArray = res.warnings;
          
          if (newArray.length > 0) {
            setWarningsColor("bg-warm");
          } else {
            setWarningsColor("bg-normal");
          }
          setWarnings(newArray);
        } catch (error) {
          console.error("Fehler beim Laden der Warnungen:", error);
        }
      }
    }; 
    initWarnings();
  },[user])

    return (
       <>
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
                <span className="text-2xl font-extrabold">{warnings?.length || 0}</span>
                <div className={`w-4 h-4 ${warningsColor} rounded-full aniTemp shadow-md shadow-emerald-500/50`}></div>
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
      </>  
    );
}