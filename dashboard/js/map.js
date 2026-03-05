/**
 * HealthEquityAI — Interactive Risk Map
 * US choropleth map using Leaflet with circle markers for each county.
 */

let mapInitialized = false;
let mapInstance = null;

const STATE_COORDS = {
    "AL": [32.8, -86.8], "AZ": [34.2, -111.7], "CA": [36.8, -119.4],
    "CO": [39.0, -105.5], "FL": [28.0, -82.5], "GA": [32.7, -83.5],
    "IL": [40.0, -89.0], "IN": [39.8, -86.1], "KY": [37.8, -85.7],
    "LA": [30.5, -91.9], "MA": [42.2, -71.5], "MD": [39.0, -76.6],
    "MI": [43.3, -84.5], "MN": [46.0, -94.3], "MO": [38.6, -92.6],
    "MS": [32.7, -89.7], "NC": [35.6, -79.8], "NJ": [40.1, -74.7],
    "NY": [42.5, -75.5], "OH": [40.4, -82.7], "PA": [40.8, -77.6],
    "SC": [34.0, -81.0], "TN": [35.9, -86.4], "TX": [31.5, -99.3],
    "VA": [37.5, -78.8], "WA": [47.4, -120.5], "WI": [44.5, -89.8],
};

function initMap(data) {
    if (mapInitialized) return;
    mapInitialized = true;

    const container = document.getElementById('tab-map');
    container.innerHTML = `
        <div class="map-wrapper">
            <div id="risk-map"></div>
            <div class="map-info-panel" id="map-info-panel"></div>
            <div class="map-legend">
                <h4>Health Risk Score</h4>
                <div class="legend-item"><div class="legend-color" style="background:#991b1b"></div><span>Very High (0.8–1.0)</span></div>
                <div class="legend-item"><div class="legend-color" style="background:#ef4444"></div><span>High (0.6–0.8)</span></div>
                <div class="legend-item"><div class="legend-color" style="background:#f59e0b"></div><span>Medium (0.4–0.6)</span></div>
                <div class="legend-item"><div class="legend-color" style="background:#84cc16"></div><span>Low (0.2–0.4)</span></div>
                <div class="legend-item"><div class="legend-color" style="background:#059669"></div><span>Very Low (0–0.2)</span></div>
            </div>
        </div>
    `;

    mapInstance = L.map('risk-map', { center: [39.5, -98.5], zoom: 4, minZoom: 3, maxZoom: 10 });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OSM &copy; CARTO', subdomains: 'abcd', maxZoom: 19,
    }).addTo(mapInstance);

    // Add county markers
    data.counties.forEach(county => {
        const base = STATE_COORDS[county.state];
        if (!base) return;
        const jit = () => (Math.random() - 0.5) * 2.5;
        const lat = base[0] + jit(), lng = base[1] + jit();
        const color = getMapColor(county.health_risk_score);
        const r = Math.max(4, Math.min(12, county.population ? Math.sqrt(county.population) / 200 : 5));

        const marker = L.circleMarker([lat, lng], {
            radius: r, fillColor: color, color: color, weight: 1, opacity: 0.9, fillOpacity: 0.7,
        }).addTo(mapInstance);

        marker.bindTooltip(`<strong>${county.county_name}, ${county.state}</strong><br>Risk: ${county.health_risk_score.toFixed(3)} (${county.risk_level})`, { className: 'map-tooltip' });
        marker.on('click', () => showMapInfoPanel(county));
    });

    // Tooltip styling
    const s = document.createElement('style');
    s.textContent = `.map-tooltip{background:rgba(17,24,39,.95)!important;border:1px solid rgba(99,102,241,.3)!important;border-radius:8px!important;color:#f1f5f9!important;font-family:Inter,sans-serif!important;font-size:12px!important;padding:8px 12px!important}.leaflet-control-zoom a{background:rgba(17,24,39,.9)!important;color:#94a3b8!important;border-color:rgba(148,163,184,.1)!important}`;
    document.head.appendChild(s);
}

function showMapInfoPanel(county) {
    const panel = document.getElementById('map-info-panel');
    const rc = getRiskColor(county.health_risk_score);
    panel.innerHTML = `
        <h3>${county.county_name}</h3>
        <div class="state-name">${county.state} · FIPS: ${county.fips_code}</div>
        <div style="display:flex;gap:12px;margin-bottom:16px">
            <div style="flex:1;text-align:center;padding:12px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                <div style="font-size:.7rem;color:var(--text-tertiary);margin-bottom:4px">RISK SCORE</div>
                <div style="font-size:1.5rem;font-weight:800;color:${rc}">${county.health_risk_score.toFixed(3)}</div>
                <span class="risk-badge ${county.risk_level.toLowerCase()}">${county.risk_level}</span>
            </div>
            <div style="flex:1;text-align:center;padding:12px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                <div style="font-size:.7rem;color:var(--text-tertiary);margin-bottom:4px">ML RISK</div>
                <div style="font-size:1.5rem;font-weight:800">${(county.ml_risk_probability * 100).toFixed(1)}%</div>
            </div>
        </div>
        <h4 style="font-size:.82rem;margin-bottom:8px;color:var(--text-secondary)">Top Risk Factors</h4>
        ${county.top_risk_drivers.slice(0, 4).map(d => `
            <div class="driver-item">
                <div class="driver-header"><span class="driver-name" style="font-size:.78rem">${d.label}</span><span class="driver-value" style="font-size:.78rem">${(d.score * 100).toFixed(0)}%</span></div>
                <div class="driver-bar-bg"><div class="driver-bar-fill" style="width:${d.score * 100}%;background:${d.score > .7 ? 'var(--gradient-danger)' : d.score > .4 ? 'var(--gradient-warning)' : 'var(--gradient-success)'}"></div></div>
            </div>
        `).join('')}
        ${county.interventions.length ? `<h4 style="font-size:.82rem;margin:12px 0 8px;color:var(--text-secondary)">Top Interventions</h4>` +
            county.interventions.slice(0, 3).map((r, i) => `<div style="padding:8px 10px;background:var(--bg-tertiary);border-radius:var(--radius-sm);margin-bottom:6px;font-size:.78rem"><span style="color:var(--text-accent);font-weight:700">${i + 1}.</span> ${r.intervention}</div>`).join('') : ''}
        <button onclick="showCountyModal(App.data.counties.find(c=>c.fips_code==='${county.fips_code}'))" style="width:100%;margin-top:12px;padding:10px;background:var(--gradient-primary);border:none;border-radius:var(--radius-md);color:white;font-family:inherit;font-weight:600;font-size:.82rem;cursor:pointer">View Full Details</button>
        <button onclick="document.getElementById('map-info-panel').classList.remove('visible')" style="width:100%;margin-top:6px;padding:8px;background:transparent;border:1px solid var(--border-color);border-radius:var(--radius-md);color:var(--text-secondary);font-family:inherit;font-size:.78rem;cursor:pointer">Close</button>
    `;
    panel.classList.add('visible');
}
