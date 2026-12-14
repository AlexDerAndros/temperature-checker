'use server';

import { tryLoadManifestWithRetries } from "next/dist/server/load-components";
import { dbAdmin } from "../config/firebaseServer";
import { error } from "console";

//Admin Überprüfung
export const getRole = async(email:string): Promise<string> => {
    try {
        const snapshot = await dbAdmin.collection("users").doc(email).get()
        const user = snapshot.data();
        return user?.role || "Error";
    } catch(e) {
        console.error(e);
        return "Error";
    }
}


//eigene und alle Sensoren bekommen
export const getOwnSensors = async (email: string) => {
    try {
        const snapshot = await dbAdmin.collection("sensors")
            .where("user", "==", email)
            .get();
        const ownSensors = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

        return { success: true, ownSensors };
    } catch (e) {
        console.error("Fehler beim Abrufen der Sensoren:", e);
        return { success: false, error: "Datenbankfehler", ownSensors: [] };
    }
};

export const getOwnRoomSensors = async (email: string, room: string) => {
    try {
        const snapshot = await dbAdmin.collection("sensors")
            .where("user", "==", email)
            .where("room", "==", room)
            .get();
        const ownSensors = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

        return { success: true, ownSensors };
    } catch (e) {
        console.error("Fehler beim Abrufen der Sensoren:", e);
        return { success: false, error: "Datenbankfehler", ownSensors: [] };
    }
};

export const getAllSensors = async () => {
    try {
        const snapshot = await dbAdmin.collection("sensors").get();
        const allSensors = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

        return { success: true, allSensors };
    } catch (e) {
        console.error("Fehler beim Abrufen der Sensoren:", e);
        return { success: false, error: "Datenbankfehler", allSensors: [] };
    }
};

//Einstellungen bekommen
export const getSettings = async (email: string) => {
    try {
        const docRef = await dbAdmin.collection("users").doc(email).get();

        if (!docRef.exists) {
            return { success: false, error: "Keine Einstellungen gefunden" };
        }
        const settings = docRef.data();

        return { success: true, settings };
    } catch (e) {
        console.error("Fehler beim Abrufen der Einstellungen:", e);
        return { success: false, error: e };
    }
};

// 1. Nur die Räume des eingeloggten Users abrufen
export const getOwnRooms = async (email: string) => {
    try {
        const snapshot = await dbAdmin.collection("rooms")
            .where("user", "==", email)
            .get();

        const ownRooms = snapshot.docs.map(doc => ({
            id: doc.id, 
            ...doc.data()
        }));

        return { success: true, ownRooms };
    } catch (e) {
        console.error("Fehler beim Abrufen der eigenen Räume:", e);
        return { success: false, error: "Datenbankfehler", ownRooms: [] };
    }
};

// 2. Alle Räume abrufen (für Admins in der Admin-Übersicht)
export const getAllRooms = async () => {
    try {
        const snapshot = await dbAdmin.collection("rooms").get();

        const allRooms = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

        return { success: true, allRooms };
    } catch (e) {
        console.error("Fehler beim Abrufen aller Räume:", e);
        return { success: false, error: "Datenbankfehler", allRooms: [] };
    }
};

// User Warnungen bekommen
export const getWarnings = async (email: string) => {
  if (!email) {
    return { success: false, warnings: [], error: "Keine E-Mail vorhanden" };
  }

  try {
    const snapshot = await dbAdmin
      .collection("warnings")
      .where("user", "==", email)
      .get();

    const warnings = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    return { success: true, warnings };
  } catch (e:any) {
    console.error("Fehler beim Abrufen der Warnungen:", e);
    return { success: false, warnings: [], error: "Datenbankfehler" + e };
  }
};