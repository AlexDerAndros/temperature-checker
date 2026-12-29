import express from "express";
import { dbAdmin } from "../config/firebaseServer.js";
import { askGemini } from "./analyse.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MAX_READINGS_PER_ROOM = 60; // Zum Testen z. B. auf 4 setzen
const WARNING_COOLDOWN_MS = 30 * 60 * 1000; // 30 Minuten Cooldown gegen doppelte Warnungen

app.use(express.json());

interface TemperatureData {
  sensor_id: string;
  device?: string;
  temperature: number;
  humidity: number;
}

const cleanupOldTemperatures = async (assignedUser: string, room: string) => {
  if (!assignedUser || assignedUser === "unknown" || !room || room === "unknown") {
    return;
  }

  const snapshot = await dbAdmin
    .collection("temperatures")
    .where("user", "==", assignedUser)
    .where("room", "==", room)
    .orderBy("timestamp", "desc")
    .get();

  if (snapshot.size <= MAX_READINGS_PER_ROOM) {
    return;
  }

  const docsToDelete = snapshot.docs.slice(MAX_READINGS_PER_ROOM);
  const batch = dbAdmin.batch();

  for (const docSnap of docsToDelete) {
    batch.delete(docSnap.ref);
  }

  await batch.commit();
};

const addWarning = async (
  assignedUser: string,
  room: string,
  time: string,
  sensorId: string,
  temp: number,
  hum: number
) => {
  if (!assignedUser || assignedUser === "unknown" || !room || room === "unknown") {
    return;
  }

  try {
    const userSnap = await dbAdmin.collection("users").doc(assignedUser).get();
    if (!userSnap.exists) {
      return;
    }

    const usersData = userSnap.data();
    const lowestTemp =
      typeof usersData?.lowestTemp === "number" ? usersData.lowestTemp : null;
    const highestTemp =
      typeof usersData?.highestTemp === "number" ? usersData.highestTemp : null;

    let warningText: string | null = null;
    let prompt = "";

    if (lowestTemp !== null && temp < lowestTemp) {
      warningText = "Zu niedrige Temperatur";
      prompt = `Du bist ein technischer Assistent für Raumklima-Sensoren. Nenne in genau einem sachlichen deutschen Satz die plausibelste Ursache für die zu niedrige Temperatur von ${temp} °C (Grenzwert: unter ${lowestTemp} °C, Luftfeuchtigkeit: ${hum} %) im Raum "${room}" am ${time} (z. B. offenes Fenster, Lüften, Heizung gedrosselt oder Außentemperatur). Keine Aufzählungen, keine Einleitung.`;
    } else if (highestTemp !== null && temp > highestTemp) {
      warningText = "Zu hohe Temperatur";
      prompt = `Du bist ein technischer Assistent für Raumklima-Sensoren. Nenne in genau einem sachlichen deutschen Satz die plausibelste Ursache für die zu hohe Temperatur von ${temp} °C (Grenzwert: über ${highestTemp} °C, Luftfeuchtigkeit: ${hum} %) im Raum "${room}" am ${time} (z. B. Sonneneinstrahlung, Wärmequelle/Geräte im Raum, fehlende Lüftung oder hohe Außentemperatur). Keine Aufzählungen, keine Einleitung.`;
    }

    if (!warningText) {
      return;
    }

    const cooldownThreshold = Date.now() - WARNING_COOLDOWN_MS;
    const recentWarnings = await dbAdmin
      .collection("warnings")
      .where("user", "==", assignedUser)
      .where("room", "==", room)
      .where("warning", "==", warningText)
      .where("timestamp", ">=", cooldownThreshold)
      .limit(1)
      .get();

    if (!recentWarnings.empty) {
      return;
    }

    let answer = "";
    try {
      const result = await askGemini(prompt);
      if (result?.ok && result.text) {
        answer = result.text.trim();
      } else {
        answer = "Gemini lieferte keine Begründung:", result?.error;
      }
    } catch (geminiErr) {
      console.log("Fehler beim Generieren der KI-Begründung:", geminiErr);
    }

    await dbAdmin.collection("warnings").add({
      room,
      sensorId,
      time,
      timestamp: Date.now(),
      temperature: temp,
      user: assignedUser,
      warning: warningText,
      reason: answer || "Error",
    });
  } catch (e) {
    console.error("Fehler beim Hinzufügen der Warnung:", e);
  }
};

const addTempData = async (sensorId: string, temp: number, hum: number) => {
  try {
    const timestampMs = Date.now();

    const germanTime = new Intl.DateTimeFormat("de-DE", {
      timeZone: "Europe/Berlin",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(timestampMs));

    const sensorRef = dbAdmin.collection("sensors").doc(sensorId);
    const sensorDoc = await sensorRef.get();

    let assignedUser = "unknown";
    let room = "unknown";
    if (sensorDoc.exists) {
      const sensorData = sensorDoc.data();
      assignedUser = sensorData?.user || "unknown";
      room = sensorData?.room || "unknown";
    } else {
      console.warn(`Warnung: Keine Zuordnung für Sensor-ID ${sensorId} gefunden.`);
    }

    await sensorRef.set(
      {
        lastSeen: germanTime,
        active: true,
      },
      { merge: true }
    );

    const docRef = await dbAdmin.collection("temperatures").add({
      sensorId,
      temperature: temp,
      humidity: hum,
      timestamp: timestampMs,
      datePlusTime: germanTime,
      user: assignedUser,
      room,
    });

    await addWarning(assignedUser, room, germanTime, sensorId, temp, hum);

    cleanupOldTemperatures(assignedUser, room).catch((err) => {
      console.error("Fehler beim Löschen alter Temperaturdaten:", err);
    });

    return { success: true, id: docRef.id };
  } catch (e) {
    console.error("Firebase Fehler:", e);
    return { success: false, error: "Fehler beim Speichern in Firebase" };
  }
};

app.post("/api/temperatureData", async (req: express.Request, res: express.Response) => {
  try {
    const incomingSecret = req.headers["x-device-secret"];
    const validSecret = process.env.DEVICE_SECRET;

    if (!validSecret || !incomingSecret || incomingSecret !== validSecret) {
      console.warn("Unautorisierter Zugriffsversuch abgelehnt.");
      return res.status(401).json({
        success: false,
        message: "Unauthorized: Ungültiges oder fehlendes Device Secret",
      });
    }

    const data = req.body as TemperatureData;
    if (
      typeof data?.sensor_id !== "string" ||
      !data.sensor_id.trim() ||
      typeof data?.temperature !== "number" ||
      !Number.isFinite(data.temperature) ||
      typeof data?.humidity !== "number" ||
      !Number.isFinite(data.humidity)
    ) {
      return res.status(400).json({
        success: false,
        message: "Ungültige Sensor-Nutzdaten.",
      });
    }

    const sensorId = data.sensor_id.trim();
    console.log(`\n--- Neue Daten empfangen von Sensor: ${sensorId} (${data.device || "unbekannt"}) ---`);
    console.log(`Temperatur: ${data.temperature}°C`);
    console.log(`Luftfeuchtigkeit: ${data.humidity}%`);

    const dbResult = await addTempData(sensorId, data.temperature, data.humidity);

    if (dbResult.success) {
      res.status(200).json({
        success: true,
        message: `Daten erfolgreich empfangen und in Firebase gespeichert! ID: ${dbResult.id}`,
      });
    } else {
      res.status(500).json({
        success: false,
        message: "Konnte Daten nicht in DB schreiben.",
      });
    }
  } catch (error) {
    console.error("Fehler beim Verarbeiten der Daten:", error);
    res.status(500).json({ success: false, message: "Server-Fehler" });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Backend-Server läuft live auf ${PORT}`);
});