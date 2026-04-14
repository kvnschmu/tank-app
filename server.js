const express = require('express');
const axios = require('axios');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Der offizielle Key für die echten Preise & Öffnungszeiten
const API_KEY_OFFICIAL = "b36edeb6-6899-4a50-bd43-4538f8a84a41";
// Der Public-Key der Webseite für die Preistendenzen und Uhrzeiten
const API_KEY_WEB = "c716ca72-826c-44b3-a06d-a74feefd65b0";

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/prices', async (req, res) => {
    let { lat, lng, plz, radius } = req.query;
    const searchRadius = Math.min(radius || 5, 25);

    try {
        if (plz) {
            const geoUrl = `https://nominatim.openstreetmap.org/search?postalcode=${plz}&country=germany&format=json`;
            const geoRes = await axios.get(geoUrl, { headers: { 'User-Agent': 'TankApp-Private/1.0' } });
            if (geoRes.data && geoRes.data.length > 0) {
                lat = geoRes.data[0].lat;
                lng = geoRes.data[0].lon;
            } else {
                return res.status(404).json({ error: "PLZ nicht gefunden" });
            }
        }

        if (!lat || !lng) {
            return res.status(400).json({ error: "Fehlende Koordinaten oder PLZ" });
        }

        // 1. Offizielle API mit dem NEUEN Key
        const tkUrl = `https://creativecommons.tankerkoenig.de/json/list.php?lat=${lat}&lng=${lng}&rad=${searchRadius}&type=all&sort=dist&apikey=${API_KEY_OFFICIAL}`;
        
        // 2. Inoffizielle API mit dem ALTEN Web-Key
        const trendUrl = `https://tankerkoenig.de/ajax_v3_public/get_stations_near_position.php?lat=${lat}&lng=${lng}&radius=${searchRadius}&apikey=${API_KEY_WEB}`;

        // Beide APIs gleichzeitig abfragen
        const [tkRes, trendRes] = await Promise.all([
            axios.get(tkUrl).catch(() => ({ data: { ok: false } })),
            axios.get(trendUrl).catch(() => ({ data: null }))
        ]);

        if (tkRes.data && tkRes.data.ok === false) {
            return res.status(500).json({ error: tkRes.data.message || "API Fehler" });
        }

        let stations = tkRes.data.stations || [];
        const trendStations = trendRes.data?.data?.stations || [];

        // Daten zusammenführen
        stations = stations.map(s => {
            // Die inoffizielle API hat die Tendenzen unter trend.prices
            const trend = trendStations.find(t => t.id === s.id);
            if (trend && trend.prices) {
                s.e10_ch = trend.prices.e10_ch; s.e10_ts = trend.prices.e10_ts;
                s.e5_ch = trend.prices.e5_ch; s.e5_ts = trend.prices.e5_ts;
                s.diesel_ch = trend.prices.diesel_ch; s.diesel_ts = trend.prices.diesel_ts;
            }
            return s;
        });

        res.json({ stations: stations });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Fehler beim Abrufen der Daten" });
    }
});

app.listen(PORT, () => console.log(`🚀 Server läuft auf http://localhost:${PORT}`));
