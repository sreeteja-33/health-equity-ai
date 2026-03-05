/**
 * HealthEquityAI — County Comparison Tool
 * Side-by-side comparison of 2-3 counties with radar, bar charts, and metrics.
 */

let comparisonInitialized = false;
let compRadarChart = null;
let compBarChart = null;

const COMP_COLORS = [
    { border: '#8b5cf6', bg: 'rgba(139,92,246,.15)', point: '#8b5cf6' },
    { border: '#06b6d4', bg: 'rgba(6,182,212,.15)', point: '#06b6d4' },
    { border: '#f59e0b', bg: 'rgba(245,158,11,.15)', point: '#f59e0b' },
];

const COMP_METRICS = [
    { key: 'poverty_rate', label: 'Poverty Rate', unit: '%', mult: 100 },
    { key: 'uninsured_rate', label: 'Uninsured Rate', unit: '%', mult: 100 },
    { key: 'obesity_rate', label: 'Obesity Rate', unit: '%', mult: 100 },
    { key: 'smoking_rate', label: 'Smoking Rate', unit: '%', mult: 100 },
    { key: 'diabetes_prevalence', label: 'Diabetes Prevalence', unit: '%', mult: 100 },
    { key: 'physical_inactivity', label: 'Physical Inactivity', unit: '%', mult: 100 },
    { key: 'hs_graduation_rate', label: 'HS Graduation Rate', unit: '%', mult: 100 },
    { key: 'median_income', label: 'Median Income', unit: '$', mult: 1 },
    { key: 'primary_care_rate', label: 'Primary Care Rate', unit: '/100k', mult: 1 },
    { key: 'food_environment_index', label: 'Food Environment', unit: '', mult: 1 },
];

function initComparison(data) {
    if (comparisonInitialized) return;
    comparisonInitialized = true;

    const container = document.getElementById('tab-comparison');
    const opts = data.counties.map(c =>
        `<option value="${c.fips_code}">${c.county_name}, ${c.state} (${c.risk_level})</option>`
    ).join('');

    // Pre-select a high-risk and low-risk county for immediate insight
    const highRisk = data.counties.find(c => c.risk_level === 'High');
    const lowRisk = data.counties.find(c => c.risk_level === 'Low') || data.counties[data.counties.length - 1];

    container.innerHTML = `
        <div class="comp-intro animate-in">
            <div class="card" style="background:linear-gradient(135deg, rgba(6,182,212,.12), rgba(99,102,241,.08)); border:1px solid rgba(6,182,212,.2)">
                <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
                    <span style="font-size:1.5rem">⚖️</span>
                    <div>
                        <h3 style="font-size:1rem;margin:0">County Comparison Tool</h3>
                        <p style="color:var(--text-tertiary);font-size:.82rem;margin:4px 0 0">Compare health equity metrics side-by-side between counties. Useful for benchmarking, grant proposals, and identifying best practices.</p>
                    </div>
                </div>
            </div>
        </div>

        <div class="comp-selectors animate-in">
            <div class="comp-select-group">
                <label style="color:${COMP_COLORS[0].border}">● County A</label>
                <select id="comp-select-a" class="comp-select">${opts}</select>
            </div>
            <div class="comp-vs">VS</div>
            <div class="comp-select-group">
                <label style="color:${COMP_COLORS[1].border}">● County B</label>
                <select id="comp-select-b" class="comp-select">${opts}</select>
            </div>
        </div>

        <div class="comp-summary animate-in delay-1" id="comp-summary"></div>

        <div class="charts-grid animate-in delay-1">
            <div class="card">
                <div class="card-header"><span class="card-title">🕸️ SDOH Profile Comparison</span></div>
                <div class="chart-container" style="height:300px"><canvas id="comp-radar"></canvas></div>
            </div>
            <div class="card">
                <div class="card-header"><span class="card-title">📊 Key Metrics Comparison</span></div>
                <div class="chart-container" style="height:300px"><canvas id="comp-bar"></canvas></div>
            </div>
        </div>

        <div class="card animate-in delay-2">
            <div class="card-header"><span class="card-title">📋 Detailed Metric Comparison</span></div>
            <div class="data-table-wrapper">
                <table class="data-table" id="comp-table">
                    <thead><tr><th>Metric</th><th id="comp-th-a" style="color:${COMP_COLORS[0].border}">County A</th><th id="comp-th-b" style="color:${COMP_COLORS[1].border}">County B</th><th>Difference</th><th>Better</th></tr></thead>
                    <tbody id="comp-table-body"></tbody>
                </table>
            </div>
        </div>

        <div class="card animate-in delay-2">
            <div class="card-header"><span class="card-title">💡 Overlapping Interventions</span></div>
            <div id="comp-interventions-body"></div>
        </div>
    `;

    const selA = document.getElementById('comp-select-a');
    const selB = document.getElementById('comp-select-b');

    // Pre-select
    if (highRisk) selA.value = highRisk.fips_code;
    if (lowRisk) selB.value = lowRisk.fips_code;

    const update = () => renderComparison(data, selA.value, selB.value);
    selA.addEventListener('change', update);
    selB.addEventListener('change', update);
    update();
}

function renderComparison(data, fipsA, fipsB) {
    const a = data.counties.find(c => c.fips_code === fipsA);
    const b = data.counties.find(c => c.fips_code === fipsB);
    if (!a || !b) return;

    // Summary cards
    document.getElementById('comp-summary').innerHTML = `
        <div class="comp-cards-row">
            ${[a, b].map((c, i) => `
                <div class="comp-county-card" style="border-top:3px solid ${COMP_COLORS[i].border}">
                    <h3>${c.county_name}, ${c.state}</h3>
                    <div class="comp-card-stats">
                        <div><span class="comp-card-label">Risk Score</span><span class="comp-card-value" style="color:${getRiskColor(c.health_risk_score)}">${c.health_risk_score.toFixed(3)}</span></div>
                        <div><span class="comp-card-label">Risk Level</span><span class="risk-badge ${c.risk_level.toLowerCase()}">${c.risk_level}</span></div>
                        <div><span class="comp-card-label">ML Probability</span><span class="comp-card-value">${(c.ml_risk_probability * 100).toFixed(1)}%</span></div>
                        <div><span class="comp-card-label">Top Driver</span><span class="comp-card-value" style="font-size:.78rem">${c.top_risk_drivers[0]?.label || '—'}</span></div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;

    // Radar chart
    const groups = Object.keys(a.sdoh_scores);
    if (compRadarChart) compRadarChart.destroy();
    const ctxR = document.getElementById('comp-radar').getContext('2d');
    compRadarChart = new Chart(ctxR, {
        type: 'radar',
        data: {
            labels: groups,
            datasets: [a, b].map((c, i) => ({
                label: `${c.county_name}, ${c.state}`,
                data: groups.map(g => c.sdoh_scores[g] || 0),
                borderColor: COMP_COLORS[i].border,
                backgroundColor: COMP_COLORS[i].bg,
                borderWidth: 2, pointRadius: 4, pointBackgroundColor: COMP_COLORS[i].point,
            }))
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 } } } },
            scales: { r: { angleLines: { color: 'rgba(148,163,184,.1)' }, grid: { color: 'rgba(148,163,184,.1)' }, pointLabels: { color: '#94a3b8', font: { size: 10 } }, ticks: { display: false }, min: 0, max: 1 } },
        }
    });

    // Bar chart
    const available = COMP_METRICS.filter(m => a.raw_values[m.key] != null && b.raw_values[m.key] != null);
    if (compBarChart) compBarChart.destroy();
    const ctxB = document.getElementById('comp-bar').getContext('2d');
    compBarChart = new Chart(ctxB, {
        type: 'bar',
        data: {
            labels: available.map(m => m.label),
            datasets: [a, b].map((c, i) => ({
                label: c.county_name,
                data: available.map(m => c.raw_values[m.key] * m.mult),
                backgroundColor: COMP_COLORS[i].border + '99',
                borderColor: COMP_COLORS[i].border,
                borderWidth: 1, borderRadius: 3,
            }))
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 } } } },
            scales: {
                x: { ticks: { color: '#64748b', font: { size: 9 }, maxRotation: 45 }, grid: { display: false } },
                y: { ticks: { color: '#64748b' }, grid: { color: 'rgba(148,163,184,.08)' } },
            }
        }
    });

    // Table headers
    document.getElementById('comp-th-a').textContent = a.county_name;
    document.getElementById('comp-th-b').textContent = b.county_name;

    // Table body
    const tbody = document.getElementById('comp-table-body');
    tbody.innerHTML = available.map(m => {
        const va = a.raw_values[m.key] * m.mult;
        const vb = b.raw_values[m.key] * m.mult;
        const diff = va - vb;
        const fmt = (v) => m.unit === '$' ? '$' + Math.round(v).toLocaleString() : m.unit === '/100k' ? v.toFixed(1) + '/100k' : v.toFixed(1) + '%';
        // For most metrics, lower is better (except graduation, income, food env, exercise, primary care)
        const lowerIsBetter = !['hs_graduation_rate', 'median_income', 'food_environment_index', 'access_to_exercise', 'primary_care_rate'].includes(m.key);
        const better = lowerIsBetter ? (va < vb ? 'A' : va > vb ? 'B' : '=') : (va > vb ? 'A' : va < vb ? 'B' : '=');

        return `<tr>
            <td>${m.label}</td>
            <td style="font-weight:600">${fmt(va)}</td>
            <td style="font-weight:600">${fmt(vb)}</td>
            <td style="color:${Math.abs(diff) < 0.5 ? 'var(--text-tertiary)' : diff > 0 ? '#f87171' : '#34d399'}">${diff > 0 ? '+' : ''}${fmt(diff).replace('$', diff > 0 ? '+$' : '-$').replace('%-', '% -')}</td>
            <td><span class="comp-better-dot" style="color:${better === 'A' ? COMP_COLORS[0].border : better === 'B' ? COMP_COLORS[1].border : 'var(--text-tertiary)'}">${better === 'A' ? '● ' + a.county_name : better === 'B' ? '● ' + b.county_name : '—'}</span></td>
        </tr>`;
    }).join('');

    // Overlapping interventions
    const intA = new Set(a.interventions.map(i => i.intervention));
    const intB = new Set(b.interventions.map(i => i.intervention));
    const shared = [...intA].filter(x => intB.has(x));
    const onlyA = [...intA].filter(x => !intB.has(x));
    const onlyB = [...intB].filter(x => !intA.has(x));

    document.getElementById('comp-interventions-body').innerHTML = `
        <div class="comp-intervention-groups">
            ${shared.length ? `<div class="comp-int-group">
                <h4 style="color:var(--text-accent)">🔗 Shared Needs (${shared.length})</h4>
                ${shared.map(s => `<div class="comp-int-item shared">${s}</div>`).join('')}
            </div>` : ''}
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
                <div class="comp-int-group">
                    <h4 style="color:${COMP_COLORS[0].border}">● Only ${a.county_name} (${onlyA.length})</h4>
                    ${onlyA.length ? onlyA.map(s => `<div class="comp-int-item">${s}</div>`).join('') : '<p style="color:var(--text-tertiary);font-size:.82rem">None</p>'}
                </div>
                <div class="comp-int-group">
                    <h4 style="color:${COMP_COLORS[1].border}">● Only ${b.county_name} (${onlyB.length})</h4>
                    ${onlyB.length ? onlyB.map(s => `<div class="comp-int-item">${s}</div>`).join('') : '<p style="color:var(--text-tertiary);font-size:.82rem">None</p>'}
                </div>
            </div>
        </div>
    `;
}
