import network
import time
import dht
import machine
import urequests
import gc
import ubinascii
import secrets

# ==========================================
# 1. INITIALISIERUNG & KONFIGURATION
# ==========================================

WLAN_NAME = secrets.WLAN_NAME
WLAN_PASSWORT = secrets.WLAN_PASSWORT
DEVICE_SECRET = secrets.DEVICE_SECRET
SERVER_URL = secrets.SERVER_URL

MAX_RETRIES = 3
RETRY_PAUSE_SEKUNDEN = 3
MESS_INTERVALL_SEKUNDEN = 120

# Sensor an Pin 23 initialisieren
sensor = dht.DHT22(machine.Pin(23))

# Eindeutige Sensor-ID über die MAC-Adresse generieren
wlan = network.WLAN(network.STA_IF)
wlan.active(True)
SENSOR_ID = ubinascii.hexlify(wlan.config("mac")).decode("utf-8")


def wlan_verbinden():
    """Prüft die WLAN-Verbindung und stellt sie bei Bedarf mit Timeout her."""
    if not wlan.isconnected():
        print("Verbinde mit WLAN...")
        wlan.connect(WLAN_NAME, WLAN_PASSWORT)
        timeout = 10
        while not wlan.isconnected() and timeout > 0:
            time.sleep(1)
            timeout -= 1

        if wlan.isconnected():
            print("Verbunden! ESP32 IP ist:", wlan.ifconfig()[0])
        else:
            print("WLAN-Verbindung fehlgeschlagen (Timeout).")

    return wlan.isconnected()


def daten_mit_retry_senden(payload, headers):
    """Sendet Messdaten an SERVER_URL und versucht es bei Fehlern mehrfach."""
    for versuch in range(1, MAX_RETRIES + 1):
        if not wlan_verbinden():
            print(f"Versuch {versuch}/{MAX_RETRIES}: Kein WLAN verfügbar.")
        else:
            antwort = None
            try:
                print(f"Versuch {versuch}/{MAX_RETRIES}: Sende an {SERVER_URL}...")
                antwort = urequests.post(SERVER_URL, json=payload, headers=headers, timeout=20)
                status = antwort.status_code
                text = antwort.text
                print("Antwort Status:", status)
                print("Antwort Nachricht:", text)

                if 200 <= status < 300:
                    return True

                # Bei Server-/Gateway-Fehlern (z. B. 5xx) lohnt ein erneuter Versuch
                if status >= 500:
                    print(f"Serverfehler ({status}) – versuche es erneut.")
                else:
                    # Bei 4xx (z. B. 400/401/404) hilft blindes Wiederholen meist nicht
                    print(f"Anfrage abgelehnt ({status}) – kein weiterer Retry.")
                    return False

            except Exception as e:
                print(f"Versuch {versuch}/{MAX_RETRIES} fehlgeschlagen:", e)

            finally:
                if antwort is not None:
                    antwort.close()
                gc.collect()

        if versuch < MAX_RETRIES:
            print(f"Warte {RETRY_PAUSE_SEKUNDEN}s vor dem nächsten Versuch...")
            time.sleep(RETRY_PAUSE_SEKUNDEN)

    print("Alle Sendeversuche fehlgeschlagen. Warte auf nächsten regulären Messzyklus.")
    return False


# Erster Verbindungsversuch beim Start
wlan_verbinden()

# ==========================================
# 2. DAUERSCHLEIFE
# ==========================================
while True:
    # --- Schritt 1: Sensor auslesen ---
    try:
        print("\nMesse Temperatur und Luftfeuchtigkeit...")
        sensor.measure()
        aktuelle_temp = sensor.temperature()
        aktuelle_luft = sensor.humidity()

        daten = {
            "sensor_id": SENSOR_ID,
            "device": "ESP32_Controller",
            "temperature": aktuelle_temp,
            "humidity": aktuelle_luft,
        }
    except OSError as e:
        print("Fehler beim Sensor-Lesen:", e)
        gc.collect()
        time.sleep(30)
        continue

    headers = {
        "Content-Type": "application/json",
        "X-Device-Secret": DEVICE_SECRET,
    }

    # --- Schritt 2: Daten über HTTPS senden ---
    daten_mit_retry_senden(daten, headers)
    gc.collect()

    # Wait-Intervall bis zur nächsten Messung
    time.sleep(MESS_INTERVALL_SEKUNDEN)