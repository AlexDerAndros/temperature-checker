import express from 'express';
import { dbAdmin } from "../config/firebaseServer.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MAX_READINGS_PER_ROOM = 60; // Zum Testen auf 4; für den Livebetrieb auf 60 stellen
const WARNING_COOLDOWN_MS = 30 * 60 * 1000; // 30 Minuten Cooldown gegen doppelte Warnungen

app.use(express.json());

interface TemperatureData {
    sensor_id: string;
    device: string;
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
    temp: number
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
        const lowestTemp = typeof usersData?.lowestTemp === "number" ? usersData.lowestTemp : null;
        const highestTemp = typeof usersData?.highestTemp === "number" ? usersData.highestTemp : null;

        let warningText: string | null = null;

        if (lowestTemp !== null && temp < lowestTemp) {
            warningText = "Zu niedrige Temperatur";
        } else if (highestTemp !== null && temp > highestTemp) {
            warningText = "Zu hohe Temperatur";
        }

        // Temperatur liegt im Normalbereich oder Grenzwerte sind nicht gesetzt
        if (!warningText) {
            return;
        }

        // Prüfen, ob innerhalb der letzten 30 Minuten schon dieselbe Warnung für diesen Raum gespeichert wurde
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

        await dbAdmin.collection("warnings").add({
            room: room,
            sensorId: sensorId,
            time: time,
            timestamp: Date.now(),
            temperature: temp,
            user: assignedUser,
            warning: warningText
        });
    } catch (e) {
        console.error("Fehler beim Hinzufügen der Warnung:", e);
    }
};

const addTempData = async (sensorId: string, temp: number, hum: number) => {
    try {
        const timestampMs = Date.now();

        // Erzeugt den formatierten deutschen Zeitstring für MEZ/MESZ
        const germanTime = new Intl.DateTimeFormat('de-DE', {
            timeZone: 'Europe/Berlin',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        }).format(new Date());

        const sensorRef = dbAdmin.collection("sensors").doc(sensorId);

        // 1. Zuerst das Sensor-Dokument abrufen, um den zugehörigen User zu finden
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

        // 2. Sensor Status & lastSeen aktualisieren
        await sensorRef.set({
            lastSeen: germanTime,
            active: true
        }, { merge: true });

        // 3. Temperatur-Messwert mitsamt dem ermittelten User speichern
        const docRef = await dbAdmin.collection("temperatures").add({
            sensorId: sensorId,
            temperature: temp,
            humidity: hum,
            timestamp: timestampMs,
            datePlusTime: germanTime,
            user: assignedUser,
            room: room
        });

        // 4. Auf Warnung überprüfen
        await addWarning(assignedUser, room, germanTime, sensorId, temp);

        // 5. Im Hintergrund alte Messwerte über dem Limit pro User & Raum entfernen
        cleanupOldTemperatures(assignedUser, room).catch((err) => {
            console.error("Fehler beim Löschen alter Temperaturdaten:", err);
        });

        return { success: true, id: docRef.id };
    } catch (e) {
        console.error("Firebase Fehler:", e);
        return { success: false, error: "Fehler beim Speichern in Firebase" };
    }
};

app.post('/api/temperatureData', async (req: express.Request, res: express.Response) => {
    try {
        const incomingSecret = req.headers['x-device-secret'];
        const validSecret = process.env.DEVICE_SECRET;

        if (!incomingSecret || incomingSecret !== validSecret) {
            console.warn("Unautorisierter Zugriffsversuch abgelehnt.");
            return res.status(401).json({
                success: false,
                message: "Unauthorized: Ungültiges oder fehlendes Device Secret"
            });
        }

        // 2. Daten verarbeiten
        const data = req.body as TemperatureData;

        console.log(`\n--- Neue Daten empfangen von Sensor: ${data.sensor_id} (${data.device}) ---`);
        console.log(`Temperatur: ${data.temperature}°C`);
        console.log(`Luftfeuchtigkeit: ${data.humidity}%`);

        const dbResult = await addTempData(data.sensor_id, data.temperature, data.humidity);

        if (dbResult.success) {
            res.status(200).json({
                success: true,
                message: `Daten erfolgreich empfangen und in Firebase gespeichert! ID: ${dbResult.id}`
            });
        } else {
            res.status(500).json({ success: false, message: "Konnte Daten nicht in DB schreiben." });
        }

    } catch (error) {
        console.error("Fehler beim Verarbeiten der Daten:", error);
        res.status(500).json({ success: false, message: "Server-Fehler" });
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Backend-Server läuft live auf ${PORT}`);
});