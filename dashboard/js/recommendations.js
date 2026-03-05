/**
 * HealthEquityAI — Intervention Recommendations Screen
 * County selector, risk drivers, ranked interventions, national aggregate.
 */

let recsInitialized = false;

function initRecommendations(data) {
    if (recsInitialized) return;
    recsInitialized = true;

    const container = document.getElementById('tab-recommendations');

    // Build county options sorted by risk
    const opts = data.counties.map(c =>
        `<option value="${c.fips_code}" ${c.health_risk_score > 0.8 ? 'style="color:#f87171"' : ''}>${c.county_name}, ${c.state} (${c.risk_level})</option>`
    ).join('');

    container.innerHTML = `
        <div class="county-selector-row animate-in">
            <label for="rec-county-select">Select County:</label>
            <div class="selector">
                <select id="rec-county-select">${opts}</select>
            </div>
        </div>

        <div class="two-col animate-in delay-1">
            <div>
                <div class="card" id="rec-risk-card" style="margin-bottom:20px">
                    <div class="card-header"><span class="card-title">🔍 Risk Profile & Explainability</span></div>
                    <div id="rec-risk-body"></div>
                </div>
                <div class="card" id="rec-sdoh-card">
                    <div class="card-header"><span class="card-title">📊 SDOH Sub-Scores</span></div>
                    <div class="chart-container" style="height:260px"><canvas id="rec-radar"></canvas></div>
                </div>
            </div>
            <div class="card" id="rec-interventions-card">
                <div class="card-header"><span class="card-title">💡 Recommended Interventions</span></div>
                <div id="rec-interventions-body"></div>
            </div>
        </div>

        <div class="divider"></div>

        <div class="card animate-in delay-2">
            <div class="card-header"><span class="card-title">🌐 Most Needed Interventions (Nationally)</span></div>
            <div id="rec-national-body"></div>
        </div>
    `;

    // Render national aggregate
    renderNationalInterventions(data);

    // County selection handler
    const select = document.getElementById('rec-county-select');
    select.addEventListener('change', () => renderCountyRecommendations(data, select.value));

    // Initial render
    renderCountyRecommendations(data, data.counties[0].fips_code);
}

let recRadarChart = null;

function renderCountyRecommendations(data, fips) {
    const county = data.counties.find(c => c.fips_code === fips);
    if (!county) return;

    const rc = getRiskColor(county.health_risk_score);

    // Risk profile
    document.getElementById('rec-risk-body').innerHTML = `
        <div style="display:flex;gap:12px;margin-bottom:16px">
            <div style="flex:1;text-align:center;padding:14px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                <div style="font-size:.7rem;color:var(--text-tertiary);margin-bottom:4px">HEALTH RISK SCORE</div>
                <div style="font-size:1.8rem;font-weight:800;color:${rc}">${county.health_risk_score.toFixed(3)}</div>
                <span class="risk-badge ${county.risk_level.toLowerCase()}" style="margin-top:4px">${county.risk_level} Risk</span>
            </div>
            <div style="flex:1;text-align:center;padding:14px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                <div style="font-size:.7rem;color:var(--text-tertiary);margin-bottom:4px">ML PREDICTION</div>
                <div style="font-size:1.8rem;font-weight:800">${(county.ml_risk_probability * 100).toFixed(1)}%</div>
                <div style="font-size:.72rem;color:var(--text-tertiary);margin-top:4px">Chronic Disease Prob.</div>
            </div>
        </div>
        <h4 style="font-size:.85rem;margin-bottom:10px">Top Risk Drivers</h4>
        ${county.top_risk_drivers.map(d => `
            <div class="driver-item">
                <div class="driver-header"><span class="driver-name">${d.label}</span><span class="driver-value">${(d.score * 100).toFixed(0)}%</span></div>
                <div class="driver-bar-bg"><div class="driver-bar-fill" style="width:${d.score * 100}%;background:${d.score > .7 ? 'var(--gradient-danger)' : d.score > .4 ? 'var(--gradient-warning)' : 'var(--gradient-success)'}"></div></div>
            </div>
        `).join('')}
    `;

    // Interventions
    const intBody = document.getElementById('rec-interventions-body');
    if (county.interventions.length === 0) {
        intBody.innerHTML = '<div class="empty-state"><p>No specific interventions triggered for this county.</p></div>';
    } else {
        intBody.innerHTML = county.interventions.map((rec, i) => `
            <div class="intervention-card">
                <div class="intervention-rank">${i + 1}</div>
                <div class="intervention-content">
                    <div class="intervention-name">${rec.intervention}</div>
                    <div class="intervention-category">${rec.category}</div>
                    <div class="intervention-desc">${rec.description}</div>
                    <div class="priority-bar"><div class="priority-fill" style="width:${rec.priority_score * 100}%"></div></div>
                </div>
            </div>
        `).join('');
    }

    // Radar chart
    const groups = Object.keys(county.sdoh_scores);
    const scores = Object.values(county.sdoh_scores);

    if (recRadarChart) recRadarChart.destroy();
    const ctx = document.getElementById('rec-radar').getContext('2d');
    recRadarChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: groups,
            datasets: [{
                label: county.county_name,
                data: scores,
                borderColor: '#8b5cf6',
                backgroundColor: 'rgba(139,92,246,.15)',
                borderWidth: 2,
                pointRadius: 4,
                pointBackgroundColor: '#8b5cf6',
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { r: { angleLines: { color: 'rgba(148,163,184,.1)' }, grid: { color: 'rgba(148,163,184,.1)' }, pointLabels: { color: '#94a3b8', font: { size: 10 } }, ticks: { display: false }, min: 0, max: 1 } },
        }
    });
}

function renderNationalInterventions(data) {
    const body = document.getElementById('rec-national-body');
    body.innerHTML = `<div class="aggregate-grid">` +
        data.top_interventions.map((ti, i) => `
            <div class="intervention-card" style="margin-bottom:0">
                <div class="intervention-rank" style="font-size:.75rem">${i + 1}</div>
                <div class="intervention-content">
                    <div class="intervention-name" style="font-size:.82rem">${ti.name}</div>
                    <div style="font-size:.75rem;color:var(--text-tertiary);margin-top:4px">Needed in <strong style="color:var(--text-accent)">${ti.county_count}</strong> counties</div>
                    <div class="priority-bar"><div class="priority-fill" style="width:${ti.county_count / data.stats.total_counties * 100}%"></div></div>
                </div>
            </div>
        `).join('') +
        `</div>`;
}
