/**
 * HealthEquityAI — What-If Scenario Simulator
 * Interactive sliders to simulate SDOH changes and see risk impact in real-time.
 */

let simulatorInitialized = false;
let simCounty = null;
let simRadarChart = null;
let simOriginalValues = {};

const SIM_FACTORS = [
    { key: 'poverty_rate', label: 'Poverty Rate', unit: '%', mult: 100, icon: '💰', group: 'Economic Stability' },
    { key: 'unemployment_rate', label: 'Unemployment Rate', unit: '%', mult: 100, icon: '👷', group: 'Economic Stability' },
    { key: 'uninsured_rate', label: 'Uninsured Rate', unit: '%', mult: 100, icon: '🏥', group: 'Healthcare Access' },
    { key: 'smoking_rate', label: 'Smoking Rate', unit: '%', mult: 100, icon: '🚬', group: 'Health Behaviors' },
    { key: 'obesity_rate', label: 'Obesity Rate', unit: '%', mult: 100, icon: '⚖️', group: 'Health Behaviors' },
    { key: 'physical_inactivity', label: 'Physical Inactivity', unit: '%', mult: 100, icon: '🏃', group: 'Health Behaviors' },
    { key: 'hs_graduation_rate', label: 'HS Graduation Rate', unit: '%', mult: 100, icon: '🎓', group: 'Education', invert: true },
    { key: 'food_environment_index', label: 'Food Environment Index', unit: '', mult: 10, icon: '🥗', group: 'Neighborhood', invert: true },
    { key: 'access_to_exercise', label: 'Access to Exercise', unit: '%', mult: 100, icon: '🏋️', group: 'Neighborhood', invert: true },
];

function initSimulator(data) {
    if (simulatorInitialized) return;
    simulatorInitialized = true;

    const container = document.getElementById('tab-simulator');
    const opts = data.counties.map(c =>
        `<option value="${c.fips_code}">${c.county_name}, ${c.state} (${c.risk_level})</option>`
    ).join('');

    container.innerHTML = `
        <div class="sim-intro animate-in">
            <div class="card" style="background:linear-gradient(135deg, rgba(99,102,241,.12), rgba(168,85,247,.08)); border:1px solid rgba(99,102,241,.2)">
                <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
                    <span style="font-size:1.5rem">🔬</span>
                    <div>
                        <h3 style="font-size:1rem;margin:0">What-If Scenario Simulator</h3>
                        <p style="color:var(--text-tertiary);font-size:.82rem;margin:4px 0 0">Adjust SDOH factors to see how changes would impact a county's health risk score. Drag sliders to simulate policy interventions.</p>
                    </div>
                </div>
            </div>
        </div>

        <div class="county-selector-row animate-in">
            <label for="sim-county-select">Select County:</label>
            <div class="selector">
                <select id="sim-county-select">${opts}</select>
            </div>
        </div>

        <div class="sim-layout animate-in delay-1">
            <div class="sim-sliders-panel">
                <div class="card">
                    <div class="card-header"><span class="card-title">⚙️ Adjust SDOH Factors</span></div>
                    <div id="sim-sliders"></div>
                    <div style="display:flex;gap:8px;margin-top:16px">
                        <button id="sim-reset-btn" class="sim-btn sim-btn-secondary">↺ Reset All</button>
                    </div>
                </div>
            </div>
            <div class="sim-results-panel">
                <div class="card" id="sim-score-card">
                    <div class="card-header"><span class="card-title">📊 Projected Impact</span></div>
                    <div id="sim-score-body"></div>
                </div>
                <div class="card">
                    <div class="card-header"><span class="card-title">🕸️ SDOH Profile (Before vs After)</span></div>
                    <div class="chart-container" style="height:280px"><canvas id="sim-radar"></canvas></div>
                </div>
                <div class="card">
                    <div class="card-header"><span class="card-title">📋 Change Summary</span></div>
                    <div id="sim-changes-body"></div>
                </div>
            </div>
        </div>
    `;

    const select = document.getElementById('sim-county-select');
    select.addEventListener('change', () => loadSimCounty(data, select.value));
    document.getElementById('sim-reset-btn').addEventListener('click', () => resetSimSliders());

    loadSimCounty(data, data.counties[0].fips_code);
}

function loadSimCounty(data, fips) {
    simCounty = data.counties.find(c => c.fips_code === fips);
    if (!simCounty) return;

    simOriginalValues = {};
    const slidersContainer = document.getElementById('sim-sliders');
    let html = '';

    SIM_FACTORS.forEach(factor => {
        const raw = simCounty.raw_values[factor.key];
        if (raw == null) return;
        const val = raw * factor.mult;
        simOriginalValues[factor.key] = val;
        const min = 0;
        const max = factor.unit === '%' ? Math.min(100, val * 2.5) : val * 3;
        const step = factor.mult === 100 ? 0.5 : 0.1;

        html += `
            <div class="sim-slider-group" data-key="${factor.key}">
                <div class="sim-slider-header">
                    <span class="sim-slider-label">${factor.icon} ${factor.label}</span>
                    <span class="sim-slider-value" id="sim-val-${factor.key}">${val.toFixed(1)}${factor.unit}</span>
                </div>
                <div class="sim-slider-row">
                    <input type="range" class="sim-slider" id="sim-slider-${factor.key}"
                        min="${min}" max="${max.toFixed(1)}" step="${step}" value="${val.toFixed(1)}"
                        data-key="${factor.key}" data-mult="${factor.mult}" data-unit="${factor.unit}">
                    <span class="sim-slider-orig">Original: ${val.toFixed(1)}${factor.unit}</span>
                </div>
            </div>
        `;
    });

    slidersContainer.innerHTML = html;

    // Attach slider listeners
    slidersContainer.querySelectorAll('.sim-slider').forEach(slider => {
        slider.addEventListener('input', () => {
            const key = slider.dataset.key;
            const unit = slider.dataset.unit;
            document.getElementById(`sim-val-${key}`).textContent = `${parseFloat(slider.value).toFixed(1)}${unit}`;
            updateSimResults();
        });
    });

    updateSimResults();
}

function resetSimSliders() {
    Object.entries(simOriginalValues).forEach(([key, val]) => {
        const slider = document.getElementById(`sim-slider-${key}`);
        if (slider) {
            slider.value = val.toFixed(1);
            const unit = slider.dataset.unit;
            document.getElementById(`sim-val-${key}`).textContent = `${val.toFixed(1)}${unit}`;
        }
    });
    updateSimResults();
}

function updateSimResults() {
    if (!simCounty) return;

    const changes = [];
    let totalImpact = 0;

    SIM_FACTORS.forEach(factor => {
        const slider = document.getElementById(`sim-slider-${factor.key}`);
        if (!slider) return;
        const newVal = parseFloat(slider.value);
        const origVal = simOriginalValues[factor.key];
        const diff = newVal - origVal;

        if (Math.abs(diff) > 0.01) {
            const pctChange = origVal > 0 ? (diff / origVal * 100) : 0;
            // Inverted factors: higher is better (reduces risk)
            const impact = factor.invert ? -diff / factor.mult * 0.15 : diff / factor.mult * 0.15;
            totalImpact += impact;

            changes.push({
                label: factor.label,
                icon: factor.icon,
                origVal: origVal.toFixed(1) + factor.unit,
                newVal: newVal.toFixed(1) + factor.unit,
                diff: diff > 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1),
                pctChange: pctChange.toFixed(1),
                isNegative: factor.invert ? diff < 0 : diff > 0,
            });
        }
    });

    const origScore = simCounty.health_risk_score;
    const newScore = Math.max(0, Math.min(1, origScore + totalImpact));
    const scoreDiff = newScore - origScore;
    const improved = scoreDiff < -0.01;
    const worsened = scoreDiff > 0.01;

    const getLevel = (s) => s > 0.6 ? 'High' : s > 0.3 ? 'Medium' : 'Low';

    // Score display
    document.getElementById('sim-score-body').innerHTML = `
        <div class="sim-score-comparison">
            <div class="sim-score-box">
                <div class="sim-score-label">CURRENT SCORE</div>
                <div class="sim-score-value" style="color:${getRiskColor(origScore)}">${origScore.toFixed(3)}</div>
                <span class="risk-badge ${getLevel(origScore).toLowerCase()}">${getLevel(origScore)}</span>
            </div>
            <div class="sim-score-arrow ${improved ? 'improved' : worsened ? 'worsened' : ''}">
                ${improved ? '⬇️' : worsened ? '⬆️' : '➡️'}
                <span>${Math.abs(scoreDiff * 100).toFixed(1)}pts</span>
            </div>
            <div class="sim-score-box projected">
                <div class="sim-score-label">PROJECTED SCORE</div>
                <div class="sim-score-value" style="color:${getRiskColor(newScore)}">${newScore.toFixed(3)}</div>
                <span class="risk-badge ${getLevel(newScore).toLowerCase()}">${getLevel(newScore)}</span>
            </div>
        </div>
        ${improved ? `<div class="sim-impact-note positive">✅ This scenario would reduce health risk by ${Math.abs(scoreDiff * 100).toFixed(1)} points${getLevel(newScore) !== getLevel(origScore) ? `, moving from ${getLevel(origScore)} to ${getLevel(newScore)} risk` : ''}.</div>` :
            worsened ? `<div class="sim-impact-note negative">⚠️ This scenario would increase health risk by ${(scoreDiff * 100).toFixed(1)} points.</div>` :
                `<div class="sim-impact-note neutral">Adjust sliders to explore "what-if" scenarios.</div>`}
    `;

    // Changes summary
    const changesBody = document.getElementById('sim-changes-body');
    if (changes.length === 0) {
        changesBody.innerHTML = `<p style="color:var(--text-tertiary);font-size:.85rem;padding:12px">No changes made yet. Drag sliders to simulate interventions.</p>`;
    } else {
        changesBody.innerHTML = `<div class="sim-changes-list">` +
            changes.map(c => `
                <div class="sim-change-row ${c.isNegative ? 'negative' : 'positive'}">
                    <span class="sim-change-icon">${c.icon}</span>
                    <span class="sim-change-label">${c.label}</span>
                    <span class="sim-change-values">${c.origVal} → ${c.newVal}</span>
                    <span class="sim-change-diff ${c.isNegative ? 'bad' : 'good'}">${c.diff}</span>
                </div>
            `).join('') + `</div>`;
    }

    // Radar chart
    const groups = Object.keys(simCounty.sdoh_scores);
    const origScores = Object.values(simCounty.sdoh_scores);
    const newScores = origScores.map((s, i) => {
        // Approximate impact per group
        const groupName = groups[i].toLowerCase();
        let adj = 0;
        changes.forEach(c => {
            const fac = SIM_FACTORS.find(f => f.label === c.label);
            if (fac && fac.group.toLowerCase().includes(groupName.split(' ')[0].toLowerCase())) {
                adj += fac.invert ? -parseFloat(c.diff) / (fac.mult * 2) : parseFloat(c.diff) / (fac.mult * 2);
            }
        });
        return Math.max(0, Math.min(1, s + adj));
    });

    if (simRadarChart) simRadarChart.destroy();
    const ctx = document.getElementById('sim-radar').getContext('2d');
    simRadarChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: groups,
            datasets: [
                { label: 'Current', data: origScores, borderColor: '#64748b', backgroundColor: 'rgba(100,116,139,.1)', borderWidth: 2, borderDash: [5, 5], pointRadius: 3 },
                { label: 'Projected', data: newScores, borderColor: '#8b5cf6', backgroundColor: 'rgba(139,92,246,.15)', borderWidth: 2, pointRadius: 4, pointBackgroundColor: '#8b5cf6' },
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 } } } },
            scales: { r: { angleLines: { color: 'rgba(148,163,184,.1)' }, grid: { color: 'rgba(148,163,184,.1)' }, pointLabels: { color: '#94a3b8', font: { size: 10 } }, ticks: { display: false }, min: 0, max: 1 } },
        }
    });
}
