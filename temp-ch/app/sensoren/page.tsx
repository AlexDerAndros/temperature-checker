"use client"

import { useEffect, useState, useRef } from "react";
import { X, Cpu, Trash2, Home, Pencil } from 'lucide-react';
import Link from "next/link";
import gsap from "gsap";

import { useAuth } from "@/contexts/AuthContext";
import { useDarkLight } from "@/contexts/DarkLightContext";

import { getRole, getOwnSensors, getAllSensors, getAllRooms } from "@/backend/getFrontend"; 
import { addSensor, deleteSensor, setRoom, editSensor } from "@/backend/actions";
import { BackButton, Input } from "@/components/Components";

const iconStyle = "h-10 w-10 flex items-center justify-center p-2 cursor-pointer rounded-full transition hover:bg-containerHover hover:text-secondary text-3xl";

export default function Sensors() {
    const { user } = useAuth();
    const { container } = useDarkLight();
    const [isAdmin, setIsAdmin] = useState(false);
    const [loading, setLoading] = useState(true);
    const [isAdminForm, setIsAdminForm] = useState(false);
    
    // States für das Sensor-Formular (Hinzufügen)
    const [roomInput, setRoomInput] = useState('');
    const [sensorId, setSensorId] = useState('');
    const [email, setEmail] = useState('');
    const [formLoading, setFormLoading] = useState(false);
    const [message, setMessage] = useState('');

    // States für das Sensor-Bearbeiten-Modal (Admin)
    const [editingSensor, setEditingSensor] = useState<any | null>(null);
    const [editCurrentId, setEditCurrentId] = useState('');
    const [editNewSensorId, setEditNewSensorId] = useState('');
    const [editRoom, setEditRoom] = useState('');
    const [editUserEmail, setEditUserEmail] = useState('');
    const [editLoading, setEditLoading] = useState(false);
    const [editMessage, setEditMessage] = useState('');
    const [editError, setEditError] = useState<string | null>(null);

    const [ownSensors, setOwnSensors] = useState<any[]>([]);
    const [allSensors, setAllSensors] = useState<any[]>([]);

    // View-Modus für Admins ("mine" oder "all")
    const [viewMode, setViewMode] = useState<'mine' | 'all'>('mine');

    // Refs für GSAP Animationen
    const formRef = useRef<HTMLFormElement>(null);
    const editFormRef = useRef<HTMLFormElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const sensorRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});
    const touchStartX = useRef<number>(0);

    // Räume State für das Select-Dropdown
    const [rooms, setRooms] = useState<any[]>([]);

    const pressAdminForm = () => {
        setIsAdminForm(!isAdminForm);
        setMessage('');
    };

    const openEditModal = (sensor: any) => {
        const currentId = sensor.sensorId || sensor.id || '';
        setEditingSensor(sensor);
        setEditCurrentId(currentId);
        setEditNewSensorId(currentId);
        setEditRoom(sensor.room || '');
        setEditUserEmail(sensor.user || '');
        setEditMessage('');
        setEditError(null);
    };

    const closeEditModal = () => {
        setEditingSensor(null);
        setEditCurrentId('');
        setEditNewSensorId('');
        setEditRoom('');
        setEditUserEmail('');
        setEditMessage('');
        setEditError(null);
    };

    // GSAP Modal Animation (Hinzufügen)
    useEffect(() => {
        if (isAdminForm && formRef.current) {
            gsap.fromTo(
                formRef.current,
                { opacity: 0, scale: 0.8, y: -30 },
                { opacity: 1, scale: 1, y: 0, duration: 0.4, ease: "power3.out" }
            );
        }
    }, [isAdminForm]);

    // GSAP Modal Animation (Bearbeiten)
    useEffect(() => {
        if (editingSensor && editFormRef.current) {
            gsap.fromTo(
                editFormRef.current,
                { opacity: 0, scale: 0.85, y: -25 },
                { opacity: 1, scale: 1, y: 0, duration: 0.35, ease: "power3.out" }
            );
        }
    }, [editingSensor]);

    const fetchRooms = async () => {
        try {
            const result = await getAllRooms();
            if (result.success && result.allRooms) {
                setRooms(result.allRooms);
            }
        } catch (e) {
            console.error("Fehler beim Laden der Räume:", e);
        }
    };

    const initData = async () => {
        if (user && user.email) {
            try {
                const role = await getRole(user.email);
                if (role === "admin" || role === "Admin") {
                    setIsAdmin(true);
                    const allRes = await getAllSensors();
                    if (allRes.success) setAllSensors(allRes.allSensors);
                }
                const ownRes = await getOwnSensors(user.email);
                if (ownRes.success) setOwnSensors(ownRes.ownSensors);
                
                await fetchRooms();
            } catch (error) {
                console.error("Fehler beim Laden:", error);
            } finally {
                setLoading(false);
            }
        } else {
            setLoading(false);
        }
    };
    
    useEffect(() => {
        initData();
    }, [user]);

    const handleTouchStart = (e: React.TouchEvent) => {
        touchStartX.current = e.touches[0].clientX;
    };

    const handleTouchEnd = (e: React.TouchEvent) => {
        if (!isAdmin) return; 
        const touchEndX = e.changedTouches[0].clientX;
        const diff = touchStartX.current - touchEndX;

        if (Math.abs(diff) > 50) {
            if (diff > 0 && viewMode === 'mine') {
                switchView('all');
            } else if (diff < 0 && viewMode === 'all') {
                switchView('mine');
            }
        }
    };

    const switchView = (mode: 'mine' | 'all') => {
        if (viewMode === mode) return;
        if (listRef.current) {
            gsap.to(listRef.current, {
                opacity: 0,
                x: mode === 'all' ? -30 : 30,
                duration: 0.2,
                onComplete: () => {
                    setViewMode(mode);
                    gsap.fromTo(
                        listRef.current,
                        { opacity: 0, x: mode === 'all' ? 30 : -30 },
                        { opacity: 1, x: 0, duration: 0.3, ease: "power2.out" }
                    );
                }
            });
        } else {
            setViewMode(mode);
        }
    };

    const handleSubmitSensor = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormLoading(true);
        setMessage('');

        try {
            const result = await addSensor(roomInput, sensorId, email);
            if (result?.success) {
                const updatedSensorsList = allSensors.filter(s => s.room === roomInput);
                const newSensorCount = updatedSensorsList.length + 1;

                const targetRoom = rooms.find((r: any) => (r.name || r.id) === roomInput);
                const existingRoomUser = targetRoom ? targetRoom.user : email; 

                await setRoom(roomInput, existingRoomUser, newSensorCount, 0);

                setMessage('Sensor erfolgreich hinzugefügt und Raum aktualisiert!');
                setSensorId('');
                setEmail('');
                
                await initData();

                setTimeout(() => {
                    setIsAdminForm(false);
                    setMessage('');
                }, 1500);
            } else {
                setMessage(result?.error || 'Fehler beim Speichern.');
            }
        } catch (error) {
            console.error(error);
            setMessage('Ein unerwarteter Fehler ist aufgetreten.');
        } finally {
            setFormLoading(false);
        }
    };

    const handleUpdateSensor = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isAdmin || !editCurrentId) return;

        setEditLoading(true);
        setEditError(null);
        setEditMessage('');

        try {
            const result = await editSensor({
                currentSensorId: editCurrentId,
                newSensorId: editNewSensorId,
                room: editRoom,
                user: editUserEmail,
                actorUser: user?.email || undefined,
            });

            if (result?.success) {
                setEditMessage('Sensor erfolgreich aktualisiert!');
                await initData();

                setTimeout(() => {
                    closeEditModal();
                }, 1000);
            } else {
                setEditError(result?.error || 'Fehler beim Aktualisieren des Sensors.');
            }
        } catch (error) {
            console.error("Fehler beim Bearbeiten des Sensors:", error);
            setEditError('Ein unerwarteter Fehler ist aufgetreten.');
        } finally {
            setEditLoading(false);
        }
    };
    
    // GSAP Fly-Away Lösch-Animation
    const handleDeleteSensor = async (sensorIdKey: string) => {
        const cardElement = sensorRefs.current[sensorIdKey];

        if (cardElement) {
            gsap.to(cardElement, {
                x: 100,
                opacity: 0,
                scale: 0.9,
                duration: 0.3,
                ease: "power2.in",
                onComplete: () => {
                    (async () => {
                        try {
                            const result = await deleteSensor(sensorIdKey);
                            if (result?.success) {
                                initData();
                            }
                        } catch (e) {
                            console.error(e);
                        }
                    })();
                }
            });
        } else {
            const result = await deleteSensor(sensorIdKey);
            if (result?.success) initData();
        }
    };

    const displayedSensors = isAdmin && viewMode === 'all' ? allSensors : ownSensors;
    
    return (
        <div className="w-full min-h-screen bg-inherit flex flex-col pb-12">
            
            {/* Header-Bereich mit BackButton */}
            <div className="w-full max-w-4xl mx-auto px-4 pt-6 flex items-center justify-between">
                <div className="w-28 flex justify-start">
                    <Link href="/">
                        <BackButton />
                    </Link>
                </div>

                <h2 className="font-bold text-xl text-center flex-grow">Sensoren</h2>

                <div className="w-28 flex justify-end">
                    {isAdmin ? (
                        <span className={iconStyle} onClick={pressAdminForm} title="Sensor hinzufügen">+</span>
                    ) : (
                        <div className="w-10"></div>
                    )}
                </div>
            </div>

            {/* Admin Schieberegler (Tabs) */}
            {isAdmin && (
                <div className="flex justify-center my-6 px-4">
                    <div className="flex bg-gray-200 dark:bg-gray-800 p-1 rounded-full shadow-inner">
                        <button 
                            onClick={() => switchView('mine')}
                            className={`px-4 sm:px-6 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${viewMode === 'mine' ? 'bg-emerald-600 text-white shadow' : 'text-gray-500'}`}
                        >
                            Meine Sensoren
                        </button>
                        <button 
                            onClick={() => switchView('all')}
                            className={`px-4 sm:px-6 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all ${viewMode === 'all' ? 'bg-emerald-600 text-white shadow' : 'text-gray-500'}`}
                        >
                            Alle Sensoren (Admin)
                        </button>
                    </div>
                </div>
            )}

            {/* Admin Formular Modal (Neuer Sensor) */}
            {isAdmin && isAdminForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm bg-black/40 overflow-y-auto">
                    <form 
                        ref={formRef}
                        onSubmit={handleSubmitSensor}
                        className={`w-full max-w-lg p-6 ${container} rounded-2xl flex flex-col justify-between shadow-2xl border border-gray-700 my-auto`}
                    >
                        <header className="w-full flex flex-row justify-between items-center mb-4">
                            <h3 className="font-bold text-lg flex items-center gap-2">
                                <Cpu className="w-5 h-5 text-emerald-500" />
                                Neuen Sensor zuordnen
                            </h3>
                            <X className={iconStyle} onClick={pressAdminForm} />
                        </header>

                        <section className="w-full flex flex-col gap-4 my-2">
                            <div>
                                <label className="block text-sm mb-1 font-medium flex items-center gap-1.5">
                                    <Home className="w-4 h-4 text-emerald-500" /> Raum auswählen
                                </label>
                                <select 
                                    value={roomInput} 
                                    onChange={(e) => setRoomInput(e.target.value)}
                                    className="w-full h-10 px-3 border border-gray-500 rounded-lg bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    required
                                >
                                    <option value="" disabled>-- Bitte Raum wählen --</option>
                                    {rooms.map((r) => {
                                        const roomName = r.name || r.id;
                                        return (
                                            <option key={r.id || r.name} value={roomName} className="bg-white dark:bg-gray-900 text-black dark:text-white">
                                                {roomName}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm mb-1 font-medium">Sensor ID (MAC / Controller)</label>
                                <Input type="text" value={sensorId} setValue={setSensorId} addStyle="w-full h-10 px-3 border border-gray-500 rounded-lg" />
                            </div>
                            
                            <div>
                                <label className="block text-sm mb-1 font-medium">User E-Mail</label>
                                <Input type="text" value={email} setValue={setEmail} addStyle="w-full h-10 px-3 border border-gray-500 rounded-lg" />
                            </div>

                            {message && (
                                <p className={`text-sm font-semibold ${message.includes('erfolgreich') ? 'text-emerald-500' : 'text-red-500'}`}>
                                    {message}
                                </p>
                            )}
                        </section>

                        <footer className="w-full mt-6">
                            <button
                                type="submit"
                                disabled={formLoading}
                                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg transition-colors cursor-pointer shadow"
                            >
                                {formLoading ? 'Wird gespeichert...' : 'Sensor in Datenbank eintragen'}
                            </button>
                        </footer>
                    </form>
                </div>
            )}

            {/* Admin Formular Modal (Sensor bearbeiten) */}
            {isAdmin && editingSensor && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm bg-black/40 overflow-y-auto">
                    <form
                        ref={editFormRef}
                        onSubmit={handleUpdateSensor}
                        className={`w-full max-w-lg p-6 ${container} rounded-2xl flex flex-col justify-between shadow-2xl border border-gray-700 my-auto`}
                    >
                        <header className="w-full flex flex-row justify-between items-center mb-4">
                            <h3 className="font-bold text-lg flex items-center gap-2">
                                <Pencil className="w-5 h-5 text-emerald-500" />
                                Sensor bearbeiten
                            </h3>
                            <button
                                type="button"
                                onClick={closeEditModal}
                                className="p-2 rounded-full hover:bg-containerHover transition cursor-pointer"
                                aria-label="Bearbeiten schließen"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </header>

                        <section className="w-full flex flex-col gap-4 my-2">
                            <div>
                                <label className="block text-sm mb-1 font-medium">Neue / Aktuelle Sensor ID</label>
                                <Input
                                    type="text"
                                    value={editNewSensorId}
                                    setValue={setEditNewSensorId}
                                    addStyle="w-full h-10 px-3 border border-gray-500 rounded-lg"
                                />
                                {editNewSensorId.trim() && editNewSensorId.trim() !== editCurrentId && (
                                    <p className="text-[11px] text-amber-400 mt-1">
                                        ID wird geändert ({editCurrentId} → {editNewSensorId.trim()}) und in verknüpften Daten aktualisiert.
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="block text-sm mb-1 font-medium flex items-center gap-1.5">
                                    <Home className="w-4 h-4 text-emerald-500" /> Raum zuweisen
                                </label>
                                <select
                                    value={editRoom}
                                    onChange={(e) => setEditRoom(e.target.value)}
                                    className="w-full h-10 px-3 border border-gray-500 rounded-lg bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    required
                                >
                                    <option value="" disabled>-- Bitte Raum wählen --</option>
                                    {editRoom === "Kein Raum" && (
                                        <option value="Kein Raum" className="bg-white dark:bg-gray-900 text-black dark:text-white">
                                            Kein Raum
                                        </option>
                                    )}
                                    {rooms.map((r) => {
                                        const roomName = r.name || r.id;
                                        return (
                                            <option key={r.id || r.name} value={roomName} className="bg-white dark:bg-gray-900 text-black dark:text-white">
                                                {roomName}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm mb-1 font-medium">Zugewiesene User E-Mail</label>
                                <Input
                                    type="text"
                                    value={editUserEmail}
                                    setValue={setEditUserEmail}
                                    addStyle="w-full h-10 px-3 border border-gray-500 rounded-lg"
                                />
                            </div>

                            {editError && (
                                <p className="text-sm font-semibold text-red-500">{editError}</p>
                            )}
                            {editMessage && (
                                <p className="text-sm font-semibold text-emerald-500">{editMessage}</p>
                            )}
                        </section>

                        <footer className="w-full mt-6 flex gap-3">
                            <button
                                type="button"
                                onClick={closeEditModal}
                                disabled={editLoading}
                                className="w-1/3 py-3 border border-gray-600 hover:bg-containerHover rounded-lg font-semibold text-sm transition-colors cursor-pointer"
                            >
                                Abbrechen
                            </button>
                            <button
                                type="submit"
                                disabled={editLoading}
                                className="w-2/3 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg transition-colors cursor-pointer shadow"
                            >
                                {editLoading ? 'Speichert...' : 'Änderungen speichern'}
                            </button>
                        </footer>
                    </form>
                </div>
            )}

            {/* Sensor Liste mit Touch-Events & GSAP Ref */}
            <main 
                className="p-4 max-w-4xl mx-auto w-full flex-grow"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
            >
                {loading ? (
                    <p className="text-center text-gray-400 mt-10">Lade Sensoren...</p>
                ) : (
                    <div ref={listRef} className="flex flex-col gap-4">
                        <div className="text-xs text-center text-gray-400 mb-2">
                            {isAdmin ? `Ansicht: ${viewMode === 'mine' ? 'Meine Sensoren' : 'Alle Sensoren'} (Wischen zum Umschalten)` : 'Deine verknüpften Sensoren'}
                        </div>

                        {displayedSensors.length === 0 ? (
                            <div className={`p-8 rounded-2xl text-center ${container} border border-gray-700 shadow-md`}>
                                <p className="text-gray-400">Keine Sensoren gefunden.</p>
                            </div>
                        ) : (
                            displayedSensors.map((sensor: any) => {
                                const sensorKey = sensor.sensorId || sensor.id;
                                return (
                                    <div 
                                        key={sensor.id || sensorKey} 
                                        ref={(el) => { sensorRefs.current[sensorKey] = el; }}
                                        className={`flex flex-row items-center p-4 sm:p-5 rounded-2xl shadow-lg border border-gray-700 ${container} transition hover:scale-[1.01]`}
                                    >
                                        {/* Sensor-Icon links */}
                                        <div className="p-3 sm:p-4 bg-emerald-500/10 rounded-2xl mr-4 sm:mr-5 flex items-center justify-center text-emerald-500 shrink-0">
                                            <Cpu className="w-10 h-10 sm:w-12 sm:h-12" />
                                        </div>

                                        {/* Informationen rechts */}
                                        <div className="flex flex-col justify-center flex-grow gap-1 min-w-0">
                                            <div className="flex justify-between items-center gap-2">
                                                <h3 className="text-base sm:text-lg font-bold text-emerald-400 truncate">{sensor.room}</h3>
                                                
                                                <aside className="h-full flex items-center gap-2"> 
                                                    <span className={`text-[10px] sm:text-xs px-2.5 py-1 rounded-full font-semibold shrink-0 ${sensor.active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
                                                        {sensor.active ? 'Aktiv' : 'Inaktiv'}
                                                    </span>

                                                    {/* Admin-Aktionen: Bearbeiten & Löschen */}
                                                    {isAdmin && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => openEditModal(sensor)}
                                                                className="p-2 rounded-xl text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                                                                title="Sensor bearbeiten"
                                                                aria-label={`Sensor ${sensorKey} bearbeiten`}
                                                            >
                                                                <Pencil className="w-5 h-5" />
                                                            </button>
                                                            <button 
                                                                type="button"
                                                                onClick={() => handleDeleteSensor(sensorKey)} 
                                                                className="p-2 rounded-xl text-gray-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                                                                title="Sensor löschen"
                                                                aria-label={`Sensor ${sensorKey} löschen`}
                                                            >
                                                                <Trash2 className="w-5 h-5" />
                                                            </button>
                                                        </>
                                                    )} 
                                                </aside> 
                                            </div>
                                            <p className="text-xs sm:text-sm text-gray-400 font-mono truncate">ID: {sensor.sensorId}</p>
                                            <p className="text-[11px] sm:text-xs text-gray-500 truncate">User: {sensor.user}</p>
                                            <p className="text-[10px] sm:text-xs text-gray-500 mt-1">
                                               Letztes Signal: {sensor.lastSeen ? sensor.lastSeen : "Unbekannt"} 
                                            </p>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}