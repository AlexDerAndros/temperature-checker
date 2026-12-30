"use client";
import { useState, useRef, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useDarkLight } from "@/contexts/DarkLightContext";
import { useAuth } from "@/contexts/AuthContext";
import { setRoom, deleteRoom as deleteRoomAction, renameRoom as renameRoomAction } from "@/backend/actions";
import { getOwnRooms as getOwnRoomsAction } from "@/backend/getFrontend";
import { Moon, SunMoon, SettingsIcon, X, LogOut, User, ChevronRight, Trash2, Plus, Home, AlertCircle, Pencil, Check } from "lucide-react";
import { GithubIcon } from "@/icons/GitHubIcon";
import Link from "next/link";
import { gsap } from "gsap";
import { db } from "@/config/firebaseClient";
import { collection, query, where, limit, getDocs } from "firebase/firestore";

const FALLBACK_ROOM = "Kein Raum";
const iconStyle = "h-10 w-10 flex items-center justify-center p-2 cursor-pointer rounded-full transition hover:bg-containerHover hover:text-secondary";

export default function Header() {
  const { user, SignOut } = useAuth();
  const { darkMode, toggleTheme, container, containerHover } = useDarkLight();
  const router = useRouter();
  
  // Settings Tab State & Refs
  const [settingTab, setSettingTab] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Rooms Dropdown State & Refs
  const [roomsTab, setRoomsTab] = useState(false);
  const roomsMenuRef = useRef<HTMLDivElement>(null);
  const roomsButtonRef = useRef<HTMLButtonElement>(null);

  // Rooms Data & Error States
  const [rooms, setRooms] = useState<any[]>([]);
  const [hasOrphanedItems, setHasOrphanedItems] = useState(true);
  const [name, setName] = useState("");
  const [errorGet, setErrorGet] = useState<string | null>(null);
  const [errorAdd, setErrorAdd] = useState<string | null>(null);
  const [errorDel, setErrorDel] = useState<string | null>(null);
  const [errorRename, setErrorRename] = useState<string | null>(null);

  // Rename State
  const [editingRoomKey, setEditingRoomKey] = useState<string | null>(null);
  const [editRoomName, setEditRoomName] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);
  const [hasFallbackTemperatures, setHasFallbackTemperatures] = useState(false);

  // GSAP Animation for Settings Tab
  useEffect(() => {
    if (settingTab && menuRef.current) {
      gsap.fromTo(
        menuRef.current,
        { opacity: 0, y: -10, scale: 0.95 },
        { opacity: 1, y: 0, scale: 1, duration: 0.25, ease: "power2.out" }
      );
    }
  }, [settingTab]);

  // GSAP Animation for Rooms Tab
  useEffect(() => {
    if (roomsTab && roomsMenuRef.current) {
      gsap.fromTo(
        roomsMenuRef.current,
        { opacity: 0, y: -10, scale: 0.95 },
        { opacity: 1, y: 0, scale: 1, duration: 0.25, ease: "power2.out" }
      );
    }
  }, [roomsTab]);

  // Close Settings Tab with Animation
  const animateCloseSettings = (callback?: () => void) => {
    if (menuRef.current) {
      gsap.to(menuRef.current, {
        opacity: 0,
        y: -10,
        scale: 0.95,
        duration: 0.2,
        ease: "power2.in",
        onComplete: () => {
          setSettingTab(false);
          if (callback) callback();
        }
      });
    } else {
      setSettingTab(false);
      if (callback) callback();
    }
  };

  // Close Rooms Tab with Animation
  const animateCloseRooms = (callback?: () => void) => {
    if (roomsMenuRef.current) {
      gsap.to(roomsMenuRef.current, {
        opacity: 0,
        y: -10,
        scale: 0.95,
        duration: 0.2,
        ease: "power2.in",
        onComplete: () => {
          setRoomsTab(false);
          setEditingRoomKey(null);
          setEditRoomName("");
          setErrorRename(null);
          if (callback) callback();
        }
      });
    } else {
      setRoomsTab(false);
      setEditingRoomKey(null);
      setEditRoomName("");
      setErrorRename(null);
      if (callback) callback();
    }
  };

  // Outside-Click Listener
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        settingTab &&
        menuRef.current &&
        !menuRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        animateCloseSettings();
      }
      if (
        roomsTab &&
        roomsMenuRef.current &&
        !roomsMenuRef.current.contains(event.target as Node) &&
        roomsButtonRef.current &&
        !roomsButtonRef.current.contains(event.target as Node)
      ) {
        animateCloseRooms();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [settingTab, roomsTab]);


const getOwnRooms = async () => {
  try {
    setErrorGet(null);
    if (!user?.email) return;

    const result = await getOwnRoomsAction(user.email);
    if (!result.success || !result.ownRooms) {
      setErrorGet(typeof result.error === "string" ? result.error : "Fehler beim Laden der Räume.");
      setHasOrphanedItems(false);
      return;
    }

    const sortedRooms = [...result.ownRooms].sort((a: any, b: any) => {
      const timeA = new Date(a.updated_at || a.updatedAt || 0).getTime();
      const timeB = new Date(b.updated_at || b.updatedAt || 0).getTime();
      return timeB - timeA;
    });
    let hasFallbackTemps = false;
    try {
      const fallbackTempsQuery = query(
        collection(db, "temperatures"),
        where("user", "==", user.email),
        where("room", "==", FALLBACK_ROOM),
        limit(1)
      );
      const fallbackTempsSnap = await getDocs(fallbackTempsQuery);
      hasFallbackTemps = !fallbackTempsSnap.empty;
      setHasFallbackTemperatures(hasFallbackTemps);
    } catch (tempError) {
      console.error("Fehler beim Prüfen der Kein-Raum-Temperaturen:", tempError);
      setHasFallbackTemperatures(false);
    }

    setRooms(sortedRooms);
    setHasOrphanedItems(sortedRooms.length > 0 || hasFallbackTemps);
  } catch (e) {
    setErrorGet("Fehler beim Empfangen der Räume: " + (e instanceof Error ? e.message : String(e)));
    setHasOrphanedItems(false);
  }
};
  const displayedRooms = useMemo(() => {
  const existsInRooms = rooms.some(
    (r: any) => r.name && r.name.toLowerCase() === FALLBACK_ROOM.toLowerCase()
  );

  if (existsInRooms || hasFallbackTemperatures == false) {
    return rooms.map((r: any) => ({
      ...r,
      isFallbackRoom: r.name?.toLowerCase() === FALLBACK_ROOM.toLowerCase(),
    }));
  }

  return [
    ...rooms.map((r: any) => ({ ...r, isFallbackRoom: false })),
    {
      id: "kein-raum",
      name: FALLBACK_ROOM,
      isFallbackRoom: true,
    },
  ];
}, [rooms, hasFallbackTemperatures]);

  const addRoom = async () => {
    setErrorAdd(null);
    const trimmedName = name.trim(); 

    if (!trimmedName) {
      setErrorAdd("Bitte gib einen Raumnamen ein.");
      return;
    }

    if (trimmedName.toLowerCase() === FALLBACK_ROOM.toLowerCase()) {
      setErrorAdd(`"${FALLBACK_ROOM}" ist reserviert und wird automatisch bereitgestellt.`);
      return;
    }

    try {
      if (user && user.email) {
        const result = await setRoom(trimmedName, user.email, 0, 0);
        if (result.success) {
          setName("");
          setErrorAdd(null);
          getOwnRooms();
        } else {
          setErrorAdd(typeof result.error === "string" ? result.error : "Fehler beim Hinzufügen.");
        }
      }  
    } catch (e) {
      setErrorAdd(e instanceof Error ? e.message : String(e));
    }
  };

  const startEditingRoom = (roomKey: string, currentName: string) => {
    if (currentName.toLowerCase() === FALLBACK_ROOM.toLowerCase()) return;
    setErrorRename(null);
    setEditingRoomKey(roomKey);
    setEditRoomName(currentName);
  };

  const cancelEditingRoom = () => {
    setEditingRoomKey(null);
    setEditRoomName("");
    setErrorRename(null);
  };

  const saveRenamedRoom = async (oldRoomName: string) => {
    if (!user?.email || isRenaming) return;
    setErrorRename(null);

    const trimmedNewName = editRoomName.trim();
    if (!trimmedNewName) {
      setErrorRename("Bitte gib einen gültigen neuen Raumnamen ein.");
      return;
    }

    if (trimmedNewName === oldRoomName) {
      cancelEditingRoom();
      return;
    }

    setIsRenaming(true);
    try {
      const result = await renameRoomAction(oldRoomName, trimmedNewName, user.email);
      if (result.success) {
        setEditingRoomKey(null);
        setEditRoomName("");
        setErrorRename(null);
        await getOwnRooms();
      } else {
        setErrorRename(typeof result.error === "string" ? result.error : "Fehler beim Umbenennen.");
      }
    } catch (e) {
      setErrorRename(e instanceof Error ? e.message : String(e));
    } finally {
      setIsRenaming(false);
    }
  };

  const deleteRoom = async (roomName: string) => {
    if (!user?.email) return;
    if (roomName.toLowerCase() === FALLBACK_ROOM.toLowerCase()) return;
    setErrorDel(null);
    try {
      const result = await deleteRoomAction(roomName, user.email);
      if (result.success) {
        if (editingRoomKey === roomName) {
          cancelEditingRoom();
        }
        setErrorDel(null);
        getOwnRooms();
      } else {
        setErrorDel(typeof result.error === "string" ? result.error : "Fehler beim Löschen.");
      } 
    } catch (e) {
       setErrorDel(e instanceof Error ? e.message : String(e));
    }
  };

  // Sichere Navigations-Validierung beim Klick auf einen Raum (inkl. "Kein Raum")
  const handleRoomClick = async (roomName: string, isFallbackRoom = false) => {
    animateCloseRooms(async () => {
      if (!user?.email) return;

      if (isFallbackRoom || roomName.toLowerCase() === FALLBACK_ROOM.toLowerCase()) {
        const fallbackSlug = FALLBACK_ROOM.replace(/\s+/g, "-");
        router.push(`/${fallbackSlug}/allgemein`);
        return;
      }

      try {
        const result = await getOwnRoomsAction(user.email);
        if (result.success && result.ownRooms) {
          const matchedRoom = result.ownRooms.find(
            (r: any) => r.name && r.name.toLowerCase() === roomName.toLowerCase()
          );

          if (matchedRoom) {
            const slug = matchedRoom.id.replace(/\s+/g, '-');
            router.push(`/${slug}/allgemein`);
          } else {
            alert("Dieser Raum existiert nicht mehr oder ist deinem Account nicht zugeordnet.");
            getOwnRooms(); 
          }
        } else {
          alert("Fehler bei der Raum-Verifizierung.");
        }
      } catch (error) {
        console.error("Fehler bei der Raumprüfung im Header:", error);
      }
    });
  };

  useEffect(() => {
    if (user?.email) {
      getOwnRooms();
    }
  }, [user?.email]);

  let niceName = "";
  if (user && user.email) {
    const email = user.email;
    const username = email.split('@')[0]; 
    niceName = username
      .replace(/[._]/g, ' ') 
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  let headerContent = null;

  if (user) {
    headerContent = (
      <>
        <h5 className="font-bold text-lg md:text-xl tracking-tight">TempCheck</h5>
        
        {/* Räume Popover / Dropdown */}
        <div className="relative">
          <button 
            ref={roomsButtonRef}
            onClick={() => {
              if (roomsTab) animateCloseRooms();
              else {
                if (settingTab) animateCloseSettings();
                setRoomsTab(true);
              }
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm ${container} ${containerHover} border border-gray-200 dark:border-gray-800 cursor-pointer shadow-sm`}
            aria-label="Räume verwalten"
          >
            <Home size={16} className="text-indigo-500" />
            <span>Räume</span>
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 font-bold">
              {displayedRooms.length}
            </span>
          </button>

          {roomsTab && (
            <div 
              ref={roomsMenuRef}
              className={`absolute left-3/10 md:left-1/2 -translate-x-1/2 top-12 w-80 p-4 rounded-2xl ${container} shadow-2xl border border-gray-200 dark:border-gray-800 z-50 flex flex-col gap-3`}
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-2 border-b border-gray-200 dark:border-gray-700">
                <span className="text-xs font-semibold tracking-wider text-secondary uppercase">Raumverwaltung</span>
                <button onClick={() => animateCloseRooms()} className="p-1 rounded-full hover:bg-containerHover transition">
                  <X size={18} />
                </button>
              </div>

              {/* Error Handling Displays */}
              {errorGet && (
                <div className="flex items-center gap-2 p-2.5 bg-red-500/10 text-red-500 rounded-xl text-xs font-medium">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{errorGet}</span>
                </div>
              )}
              {errorAdd && (
                <div className="flex items-center gap-2 p-2.5 bg-red-500/10 text-red-500 rounded-xl text-xs font-medium">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{errorAdd}</span>
                </div>
              )}
              {errorRename && (
                <div className="flex items-center gap-2 p-2.5 bg-red-500/10 text-red-500 rounded-xl text-xs font-medium">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{errorRename}</span>
                </div>
              )}
              {errorDel && (
                <div className="flex items-center gap-2 p-2.5 bg-red-500/10 text-red-500 rounded-xl text-xs font-medium">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{errorDel}</span>
                </div>
              )}

              {/* Add Room Form */}
              <div className="flex gap-2 items-center pt-1">
                <input 
                  type="text" 
                  value={name} 
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errorAdd) setErrorAdd(null);
                  }} 
                  placeholder="Neuer Raum Name..." 
                  className="flex-grow px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  onKeyDown={(e) => { if (e.key === 'Enter') addRoom(); }}
                />
                <button 
                  onClick={addRoom}
                  className="p-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition flex items-center justify-center shadow-md shadow-indigo-500/20 cursor-pointer"
                  title="Raum hinzufügen"
                >
                  <Plus size={18} />
                </button>
              </div>

              {/* Rooms List */}
              <div className="max-h-60 overflow-y-auto flex flex-col gap-1.5 pt-1 pr-1">
                {displayedRooms.length === 0 ? (
                  <p className="text-xs text-secondary text-center py-4">Keine Räume vorhanden.</p>
                ) : (
                  displayedRooms.map((room) => {
                    const roomKey = room.id || room.name;
                    const isEditing = editingRoomKey === roomKey;
                    const isFallback = Boolean(room.isFallbackRoom);

                    return (
                      <div 
                        key={roomKey}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl ${containerHover} transition text-sm font-medium group ${isFallback ? 'border border-dashed border-gray-300 dark:border-gray-700' : ''}`}
                      >
                        {isEditing && !isFallback ? (
                          <>
                            <input
                              type="text"
                              value={editRoomName}
                              onChange={(e) => {
                                setEditRoomName(e.target.value);
                                if (errorRename) setErrorRename(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") saveRenamedRoom(room.name);
                                if (e.key === "Escape") cancelEditingRoom();
                              }}
                              disabled={isRenaming}
                              autoFocus
                              className="flex-grow min-w-0 px-2.5 py-1 text-sm rounded-lg border border-indigo-500/60 bg-transparent focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => saveRenamedRoom(room.name)}
                                disabled={isRenaming}
                                className="p-1.5 rounded-lg bg-indigo-600/15 text-indigo-500 hover:bg-indigo-600 hover:text-white transition cursor-pointer disabled:opacity-50"
                                title="Speichern"
                                aria-label="Raumnamen speichern"
                              >
                                <Check size={15} />
                              </button>
                              <button
                                onClick={cancelEditingRoom}
                                disabled={isRenaming}
                                className="p-1.5 rounded-lg text-secondary hover:bg-red-500/10 hover:text-red-500 transition cursor-pointer disabled:opacity-50"
                                title="Abbrechen"
                                aria-label="Umbenennen abbrechen"
                              >
                                <X size={15} />
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <button 
                              onClick={() => handleRoomClick(room.name, isFallback)}
                              className="truncate flex-grow text-left hover:text-indigo-500 transition bg-transparent border-none cursor-pointer p-0 font-medium text-inherit flex items-center gap-2"
                            >
                              <span className="truncate">{room.name}</span>
                              {isFallback && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-500 font-semibold shrink-0">
                                  Fallback
                                </span>
                              )}
                            </button>
                            {!isFallback && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => startEditingRoom(roomKey, room.name)}
                                  className="p-1.5 rounded-lg text-secondary hover:bg-indigo-500/10 hover:text-indigo-500 transition opacity-80 group-hover:opacity-100 cursor-pointer"
                                  title="Raum umbenennen"
                                  aria-label={`Raum ${room.name} umbenennen`}
                                >
                                  <Pencil size={15} />
                                </button>
                                <button 
                                  onClick={() => deleteRoom(room.name)}
                                  className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 hover:text-red-500 transition opacity-80 group-hover:opacity-100 cursor-pointer"
                                  title="Raum löschen"
                                  aria-label={`Raum ${room.name} löschen`}
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Einstellungs-Dropdown */}
        <div className="relative">
          <button 
            ref={buttonRef}
            onClick={() => {
              if (settingTab) animateCloseSettings();
              else {
                if (roomsTab) animateCloseRooms();
                setSettingTab(true);
              }
            }} 
            className={iconStyle} 
            aria-label="Einstellungen öffnen"
          >
            <SettingsIcon />
          </button>

          {settingTab && (
            <div 
              ref={menuRef}
              className={`absolute right-0 top-12 w-64 p-4 rounded-2xl ${container} shadow-2xl border border-gray-200 dark:border-gray-800 z-50 flex flex-col gap-3`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-gray-200 dark:border-gray-700">
                <span className="text-xs font-semibold tracking-wider text-secondary uppercase">Übersicht</span>
                <button onClick={() => animateCloseSettings()} className="p-1 rounded-full hover:bg-containerHover transition">
                  <X size={18} />
                </button>
              </div>

              <div className="flex items-center gap-3 py-1">
                <div className="p-2 rounded-full bg-slate-200 dark:bg-slate-800 text-primary dark:text-white">
                  <User size={20} />
                </div>
                <div className="flex flex-col overflow-hidden">
                  <span className="text-xs text-secondary">Eingeloggt als</span>
                  <span className="font-bold text-sm truncate">{niceName}</span>
                </div>
              </div>

              <ul className="flex flex-col gap-1 pt-1">
                <li>
                  <Link 
                    href="/einstellungen" 
                    onClick={() => animateCloseSettings()}
                    className={`flex items-center justify-between py-2 px-3 rounded-xl ${containerHover} text-sm font-medium transition`}
                  >
                    <span>Mehr... (Einstellungen)</span>
                    <ChevronRight size={16} className="text-secondary" />
                  </Link>
                </li>
              </ul>

              <button 
                onClick={() => animateCloseSettings(() =>  {
                  SignOut(); router.push("/");})}
                className="w-full flex items-center justify-center gap-2 py-2 px-4 mt-1 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white rounded-xl text-sm font-semibold transition-all duration-200 cursor-pointer"
              >
                <LogOut size={16} />
                Ausloggen
              </button>
            </div>
          )}
        </div>
      </>
    );
  } else {
    headerContent = (
      <>
        <h5 className="font-bold text-lg md:text-xl">Willkommen bei TempCheck!</h5>
        <a href="https://github.com/AlexDerAndros/temperature-checker" className={iconStyle} target="_blank" rel="noopener noreferrer">
          <GithubIcon />
        </a>
      </>
    );
  }

  return (
    <header className="w-full flex flex-row items-center justify-between px-5 py-3">
      <span className={iconStyle} onClick={toggleTheme} aria-label="Theme umschalten">
        {darkMode ? <Moon size={25} /> : <SunMoon size={25} />}
      </span>  
      {headerContent}
    </header>
  );
}