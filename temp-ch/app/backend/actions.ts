'use server';

import { dbAdmin } from "../config/firebaseServer";


export interface EditSensorInput {
  currentSensorId: string;
  newSensorId?: string;
  room?: string;
  user?: string;
  actorUser?: string; // optionaler Check, wer die Änderung ausführt
}
export const addUser = async (
  email: string | null
): Promise<{ success: boolean; error?: string }> => {
  if (!email || typeof email !== "string") {
    console.warn("addUser abgebrochen: Keine E-Mail-Adresse übergeben.");
    return { success: false, error: "Keine E-Mail vorhanden" };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  if (
    normalizedEmail.length === 0 ||
    normalizedEmail.length > 254 ||
    !emailRegex.test(normalizedEmail)
  ) {
    console.warn("addUser abgebrochen: Ungültiges E-Mail-Format.");
    return { success: false, error: "Ungültige E-Mail-Adresse" };
  }

  try {
    const userRef = dbAdmin.collection("users").doc(normalizedEmail);
    const doc = await userRef.get();

    if (!doc.exists) {
      await userRef.set({
        email: normalizedEmail,
        role: "user",
        createdAt: new Date().toISOString(),
        highestTemp: 30,
        lowestTemp: 0,
      });
      console.log("Neuer User in Firestore angelegt:", normalizedEmail);
    } else {
      console.log("User existiert bereits, Daten bleiben erhalten:", normalizedEmail);
    }

    return { success: true };
  } catch (e) {
    console.error("Fehler beim Hinzufügen des Users in Firestore:", e);
    return { success: false, error: "Datenbankfehler" };
  }
};

//Sensoren
export const addSensor = async (room: string, sensorId: string, email: string) => {
    try {
        if (!room || !room.trim() || !sensorId || !sensorId.trim() || !email || !email.trim()) {
            return { success: false, error: "Alle Felder müssen ausgefüllt werden." };
        }

        const sensorRef = dbAdmin.collection("sensors").doc(sensorId.trim());
        const doc = await sensorRef.get();

        if (doc.exists) {
            return { success: false, error: "Sensor-ID existiert bereits." };
        }

        // Erzeugt einen sauberen lesbaren Zeitstempel in deutscher Ortszeit (MEZ/MESZ)
        const nowInGermany = new Intl.DateTimeFormat('de-DE', {
            timeZone: 'Europe/Berlin',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        }).format(new Date());

        await sensorRef.set({
            room: room.trim(), 
            sensorId: sensorId.trim(),
            user: email.trim(),
            active: true,
            lastSeen: nowInGermany // Direkt lesbar als "TT.MM.JJJJ, HH:MM:SS"
        });

        return { success: true };
    } catch (e) {
        console.error("Fehler beim Hinzufügen des Sensors:", e);
        return { success: false, error: "Datenbankfehler" };
    }
};

export const deleteSensor = async(sensorId: string) => {
  try {
    await dbAdmin.collection("sensors").doc(sensorId).delete();
    return { success: true };
  }catch(e) {
    return { success: false, error: "Datenbankfehler" };
  }
  
}

async function updateFieldsInBatches(
  queryRef: FirebaseFirestore.Query<FirebaseFirestore.DocumentData>,
  data: Record<string, any>
): Promise<number> {
  let updatedCount = 0;

  while (true) {
    const snap = await queryRef.limit(BATCH_LIMIT).get();
    if (snap.empty) {
      break;
    }

    const batch = dbAdmin.batch();
    for (const docSnap of snap.docs) {
      batch.update(docSnap.ref, data);
    }

    await batch.commit();
    updatedCount += snap.size;

    if (snap.size < BATCH_LIMIT) {
      break;
    }
  }

  return updatedCount;
}

export const editSensor = async ({
  currentSensorId,
  newSensorId,
  room,
  user,
  actorUser,
}: EditSensorInput) => {
  try {
    const trimmedCurrentId = currentSensorId?.trim();
    if (!trimmedCurrentId) {
      return { success: false, error: "Aktuelle Sensor-ID fehlt." };
    }

    const oldRef = dbAdmin.collection("sensors").doc(trimmedCurrentId);
    const oldSnap = await oldRef.get();

    if (!oldSnap.exists) {
      return { success: false, error: "Sensor existiert nicht." };
    }

    const oldData = oldSnap.data() || {};
    const trimmedActor = actorUser?.trim();

    if (trimmedActor && oldData.user && oldData.user !== trimmedActor) {
      return { success: false, error: "Sensor gehört nicht zu diesem User." };
    }

    const nextRoom = room !== undefined ? room.trim() : oldData.room ?? "Kein Raum";
    const nextUser = user !== undefined ? user.trim() : oldData.user ?? "";
    const trimmedNewId = newSensorId?.trim();

    const hasIdChange = Boolean(trimmedNewId && trimmedNewId !== trimmedCurrentId);
    const hasRoomChange = nextRoom !== (oldData.room ?? "Kein Raum");

    if (!nextRoom) {
      return { success: false, error: "Raum darf nicht leer sein." };
    }

    if (!nextUser) {
      return { success: false, error: "User darf nicht leer sein." };
    }

    const targetSensorId = hasIdChange ? trimmedNewId! : trimmedCurrentId;
    const ownerFilter = oldData.user || nextUser;

    // 1. Sensor-Dokument aktualisieren (bei ID-Wechsel Set-then-Delete, sonst .update)
    if (hasIdChange) {
      const newRef = dbAdmin.collection("sensors").doc(trimmedNewId!);
      const newSnap = await newRef.get();

      if (newSnap.exists) {
        return {
          success: false,
          error: "Ein Sensor mit dieser neuen ID existiert bereits.",
        };
      }

      await newRef.set(
        {
          ...oldData,
          room: nextRoom,
          user: nextUser,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      await oldRef.delete();
    } else {
      await oldRef.update({
        room: nextRoom,
        user: nextUser,
        updatedAt: new Date().toISOString(),
      });
    }

    // 2. Verknüpfte Temperaturdaten und Warnungen nur bei ID- oder Raumwechsel nachziehen
    let updatedTemperatures = 0;
    let updatedWarnings = 0;

   if (hasIdChange || hasRoomChange) {
      const historyUpdate: Record<string, any> = {};
      if (hasIdChange) historyUpdate.sensorId = trimmedNewId!;
      if (hasRoomChange) historyUpdate.room = nextRoom;

      const tempsQuery = dbAdmin
        .collection("temperatures")
        .where("user", "==", ownerFilter)
        .where("sensorId", "==", trimmedCurrentId);

      const warningsQuery = dbAdmin
        .collection("warnings")
        .where("user", "==", ownerFilter)
        .where("sensorId", "==", trimmedCurrentId);

      updatedTemperatures = await updateFieldsInBatches(tempsQuery, historyUpdate);
      updatedWarnings = await updateFieldsInBatches(warningsQuery, historyUpdate);
    }
    return {
      success: true,
      idChanged: hasIdChange,
      roomChanged: hasRoomChange,
      oldSensorId: trimmedCurrentId,
      sensorId: targetSensorId,
      room: nextRoom,
      user: nextUser,
      updated: {
        temperatures: updatedTemperatures,
        warnings: updatedWarnings,
      },
    };
  } catch (e) {
    console.error("Fehler beim Bearbeiten des Sensors:", e);
    return { success: false, error: "Fehler beim Bearbeiten des Sensors." };
  }
};

//Einstellungen aktualisieren

export const updateSettings = async (email: string, highTemp: string | number, lowTemp: string | number) => {
  try {
    const userRef = dbAdmin.collection("users").doc(email);
    
    const newSettings = {
        highestTemp: Number(highTemp),
        lowestTemp: Number(lowTemp)
    };

    await userRef.update(newSettings);
    
    console.log(`Einstellungen für ${email} erfolgreich aktualisiert.`);
    return { success: true };
    
  } catch (e) {
    console.error("Fehler beim Aktualisieren der Einstellungen:", e);
    return { success: false, error: e };
  }
};


//Aktualisieren und Hinzufügen eines Raumes
export const setRoom = async (name: string, user: string, sensors: number, warnings: number) => {
    try {
        if ( !name.trim() || !user || !user.trim()) {
            return { success: false, error: "Raumname und User dürfen nicht leer sein." };
        }

        const trimmedName = name.trim();
        const roomRef = dbAdmin.collection("rooms").doc(trimmedName);
        const docSnap = await roomRef.get();

        if (!docSnap.exists) {
            console.log(`Erstelle neuen Raum: ${trimmedName}`);
        } else {
            console.log(`Raum ${trimmedName} existiert bereits – wird aktualisiert (Update).`);
        }
        await roomRef.set({
            name: trimmedName,
            user: user.trim(),
            sensors: Number(sensors) || 0,
            warnings: Number(warnings) || 0,
            updatedAt: new Date().toISOString()
        }, { merge: true });

        return { success: true };

    } catch (e) {
        console.error("Fehler beim Speichern/Aktualisieren des Raumes:", e);
        return { success: false, error: "Datenbankfehler beim Speichern des Raumes" };
    }
};

//Raum löschen
const FALLBACK_ROOM = "Kein Raum";
const BATCH_LIMIT = 400;

async function updateRoomFieldInBatches(
  queryRef: FirebaseFirestore.Query<FirebaseFirestore.DocumentData>,
  newRoomName: string
): Promise<number> {
  let updatedCount = 0;

  while (true) {
    const snap = await queryRef.limit(BATCH_LIMIT).get();
    if (snap.empty) {
      break;
    }

    const batch = dbAdmin.batch();
    for (const docSnap of snap.docs) {
      batch.update(docSnap.ref, { room: newRoomName });
    }

    await batch.commit();
    updatedCount += snap.size;

    if (snap.size < BATCH_LIMIT) {
      break;
    }
  }

  return updatedCount;
}

export const deleteRoom = async (name: string, user: string) => {
  try {
    const trimmedName = name?.trim();
    const trimmedUser = user?.trim();

    if (!trimmedName || !trimmedUser) {
      return { success: false, error: "Raumname und User dürfen nicht leer sein." };
    }

    const roomRef = dbAdmin.collection("rooms").doc(trimmedName);
    const docSnap = await roomRef.get();

    if (!docSnap.exists) {
      return { success: false, error: "Dokument existiert nicht mehr." };
    }

    const roomData = docSnap.data();
    if (roomData?.user && roomData.user !== trimmedUser) {
      return { success: false, error: "Raum gehört nicht zu diesem User." };
    }

    // 1. Sensoren, Temperaturdaten und Warnungen auf "Kein Raum" setzen
    const sensorsQuery = dbAdmin
      .collection("sensors")
      .where("user", "==", trimmedUser)
      .where("room", "==", trimmedName);

    const tempsQuery = dbAdmin
      .collection("temperatures")
      .where("user", "==", trimmedUser)
      .where("room", "==", trimmedName);

    const warningsQuery = dbAdmin
      .collection("warnings")
      .where("user", "==", trimmedUser)
      .where("room", "==", trimmedName);

    const updatedSensors = await updateRoomFieldInBatches(sensorsQuery, FALLBACK_ROOM);
    const updatedTemperatures = await updateRoomFieldInBatches(tempsQuery, FALLBACK_ROOM);
    const updatedWarnings = await updateRoomFieldInBatches(warningsQuery, FALLBACK_ROOM);

    // 2. Raum-Dokument löschen
    await roomRef.delete();

    return {
      success: true,
      updated: {
        sensors: updatedSensors,
        temperatures: updatedTemperatures,
        warnings: updatedWarnings,
        fallbackRoom: FALLBACK_ROOM,
      },
    };
  } catch (e) {
    console.error("Fehler beim Löschen des Raumes:", e);
    return { success: false, error: "Fehler beim Löschen des Raumes." };
  }
};

export const renameRoom = async (oldName: string, newName: string, user: string) => {
  try {
    const trimmedOldName = oldName?.trim();
    const trimmedNewName = newName?.trim();
    const trimmedUser = user?.trim();

    if (!trimmedOldName || !trimmedNewName || !trimmedUser) {
      return {
        success: false,
        error: "Alter Raumname, neuer Raumname und User dürfen nicht leer sein.",
      };
    }

    if (trimmedOldName === trimmedNewName) {
      return { success: true, unchanged: true };
    }

    const oldRoomRef = dbAdmin.collection("rooms").doc(trimmedOldName);
    const oldSnap = await oldRoomRef.get();

    if (!oldSnap.exists) {
      return { success: false, error: "Ursprünglicher Raum existiert nicht." };
    }

    const oldData = oldSnap.data() || {};
    if (oldData.user && oldData.user !== trimmedUser) {
      return { success: false, error: "Raum gehört nicht zu diesem User." };
    }

    const newRoomRef = dbAdmin.collection("rooms").doc(trimmedNewName);
    const newSnap = await newRoomRef.get();

    if (newSnap.exists && newSnap.data()?.user && newSnap.data()?.user !== trimmedUser) {
      return {
        success: false,
        error: "Ein Raum mit diesem Namen existiert bereits für einen anderen User.",
      };
    }

    await newRoomRef.set(
      {
        ...oldData,
        name: trimmedNewName,
        user: trimmedUser,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    const sensorsQuery = dbAdmin
      .collection("sensors")
      .where("user", "==", trimmedUser)
      .where("room", "==", trimmedOldName);

    const tempsQuery = dbAdmin
      .collection("temperatures")
      .where("user", "==", trimmedUser)
      .where("room", "==", trimmedOldName);

    const warningsQuery = dbAdmin
      .collection("warnings")
      .where("user", "==", trimmedUser)
      .where("room", "==", trimmedOldName);

    const updatedSensors = await updateRoomFieldInBatches(sensorsQuery, trimmedNewName);
    const updatedTemperatures = await updateRoomFieldInBatches(tempsQuery, trimmedNewName);
    const updatedWarnings = await updateRoomFieldInBatches(warningsQuery, trimmedNewName);

    await oldRoomRef.delete();

    return {
      success: true,
      renamed: {
        from: trimmedOldName,
        to: trimmedNewName,
        sensors: updatedSensors,
        temperatures: updatedTemperatures,
        warnings: updatedWarnings,
      },
    };
  } catch (e) {
    console.error("Fehler beim Umbenennen des Raumes:", e);
    return { success: false, error: "Fehler beim Umbenennen des Raumes." };
  }
};

//Warnungen löschen
export const deleteWarning = async (id: string) => {
  try {
    if (!id || !id.trim()) {
      return { success: false, error: "Ungültige Warnungs-ID" };
    }
    await dbAdmin.collection("warnings").doc(id.trim()).delete();
    return { success: true };
  } catch (e) {
    console.error("Fehler beim Löschen der Warnung:", e);
    return { success: false, error: "Datenbankfehler" };
  }
};
