const express = require('express');
const axios = require('axios');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = "c716ca72-826c-44b3-a06d-a74feefd65b0";

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/prices', async (req, res) => {
    let { lat, lng, plz, radius } = req.query;
    const searchRadius = radius || 5;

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

        // Haupt-API für Preise, Tendenzen und Zeitstempel
        const mainUrl = `https://tankerkoenig.de/ajax_v3_public/get_stations_near_position.php?lat=${lat}&lng=${lng}&radius=${searchRadius}&apikey=${API_KEY}`;
        // Zweit-API für die echten Öffnungszeiten
        const statusUrl = `https://creativecommons.tankerkoenig.de/ajax_v3_public/find_stations_near_position.php?lat=${lat}&lng=${lng}&radius=${searchRadius}&apikey=${API_KEY}`;

        // Beide abfragen, Fehler der Status-API ignorieren wir lautlos
        const [mainRes, statusRes] = await Promise.all([
            axios.get(mainUrl).catch(() => ({ data: null })),
            axios.get(statusUrl).catch(() => ({ data: null }))
        ]);

        let stations = mainRes.data?.data?.stations || [];
        
        let statusStations = [];
        if (statusRes.data && Array.isArray(statusRes.data.stations)) {
            statusStations = statusRes.data.stations;
        } else if (statusRes.data?.data && Array.isArray(statusRes.data.data.stations)) {
            statusStations = statusRes.data.data.stations;
        }

        // Öffnungszeiten patchen
        stations = stations.map(station => {
            let isOpen = station.opents === 1; 
            if (statusStations.length > 0) {
                const realStatus = statusStations.find(s => s.id === station.id);
                if (realStatus) {
                    if (typeof realStatus.isOpen !== 'undefined') {
                        isOpen = realStatus.isOpen === true || realStatus.isOpen === 1;
                    } else if (typeof realStatus.opents !== 'undefined') {
                        isOpen = realStatus.opents === 1;
                    }
                }
            }
            station.isOpen = isOpen;
            return station;
        });

        res.json({ data: { stations } });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Fehler beim Abrufen der Daten" });
    }
});

app.listen(PORT, () => console.log(`🚀 Server läuft auf http://localhost:${PORT}`));
