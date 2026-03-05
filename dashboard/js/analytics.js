/**
 * HealthEquityAI — SDOH Analytics Screen
 * Scatter plots, bar charts, radar, and correlation analysis.
 */

let analyticsInitialized = false;
let analyticsCharts = {};

function initAnalytics(data) {
    if (analyticsInitialized) return;
    analyticsInitialized = true;

    const container = document.getElementById('tab-analytics');
    container.innerHTML = `
        <div class="charts-grid animate-in">
            <div class="card">
                <div class="card-header">
                    <span class="card-title">Poverty Rate vs Health Risk</span>
                </div>
                <div class="chart-container"><canvas id="scatter-poverty"></canvas></div>
            </div>
            <div class="card">
                <div class="card-header">
                    <span class="card-title">Insurance Coverage vs Disease Burden</span>
                </div>
                <div class="chart-container"><canvas id="scatter-insurance"></canvas></div>
            </div>
        </div>
        <div class="charts-grid animate-in delay-1">
            <div class="card">
                <div class="card-header">
                    <span class="card-title">SDOH Category Scores by Risk Level</span>
                </div>
                <div class="chart-container"><canvas id="radar-sdoh"></canvas></div>
            </div>
            <div class="card">
                <div class="card-header">
                    <span class="card-title">Risk Score by State (Top 15)</span>
                </div>
                <div class="chart-container"><canvas id="bar-states"></canvas></div>
            </div>
        </div>
        <div class="charts-grid animate-in delay-2">
            <div class="card">
                <div class="card-header">
                    <span class="card-title">Health Behaviors Comparison</span>
                </div>
                <div class="chart-container"><canvas id="bar-behaviors"></canvas></div>
            </div>
            <div class="card">
                <div class="card-header">
                    <span class="card-title">Education vs Healthcare Access</span>
                </div>
                <div class="chart-container"><canvas id="scatter-edu-health"></canvas></div>
            </div>
        </div>
    `;

    renderScatterPoverty(data);
    renderScatterInsurance(data);
    renderRadarSDOH(data);
    renderBarStates(data);
    renderBarBehaviors(data);
    renderScatterEduHealth(data);
}

function scatterColor(level) {
    return level === 'High' ? 'rgba(239,68,68,0.6)' : level === 'Medium' ? 'rgba(245,158,11,0.5)' : 'rgba(16,185,129,0.5)';
}

function renderScatterPoverty(data) {
    const ctx = document.getElementById('scatter-poverty').getContext('2d');
    const points = data.counties.filter(c => c.raw_values.poverty_rate != null);
    new Chart(ctx, {
        type: 'scatter',
        data: {
            datasets: [{
                data: points.map(c => ({ x: c.raw_values.poverty_rate * 100, y: c.health_risk_score })),
                backgroundColor: points.map(c => scatterColor(c.risk_level)),
                pointRadius: 3.5,
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                legend: { display: false }, tooltip: {
                    callbacks: {
                        label: (item) => { const c = points[item.dataIndex]; return `${c.county_name}, ${c.state}: Risk ${c.health_risk_score.toFixed(3)}`; }
                    }
                }
            },
            scales: {
                x: { title: { display: true, text: 'Poverty Rate (%)', color: '#94a3b8' }, ticks: { color: '#64748b' }, grid: { color: 'rgba(148,163,184,.08)' } },
                y: { title: { display: true, text: 'Health Risk Score', color: '#94a3b8' }, ticks: { color: '#64748b' }, grid: { color: 'rgba(148,163,184,.08)' } },
            }
        }
    });
}

function renderScatterInsurance(data) {
    const ctx = document.getElementById('scatter-insurance').getContext('2d');
    const pts = data.counties.filter(c => c.raw_values.uninsured_rate != null && c.raw_values.diabetes_prevalence != null);
    new Chart(ctx, {
        type: 'scatter',
        data: {
            datasets: [{
                data: pts.map(c => ({ x: c.raw_values.uninsured_rate * 100, y: c.raw_values.diabetes_prevalence * 100 })),
                backgroundColor: pts.map(c => scatterColor(c.risk_level)),
                pointRadius: 3.5,
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                legend: { display: false }, tooltip: {
                    callbacks: {
                        label: (i) => { const c = pts[i.dataIndex]; return `${c.county_name}: Unins ${(c.raw_values.uninsured_rate * 100).toFixed(1)}%, Diab ${(c.raw_values.diabetes_prevalence * 100).toFixed(1)}%`; }
                    }
                }
            },
            scales: {
                x: { title: { display: true, text: 'Uninsured Rate (%)', color: '#94a3b8' }, ticks: { color: '#64748b' }, grid: { color: 'rgba(148,163,184,.08)' } },
                y: { title: { display: true, text: 'Diabetes Prevalence (%)', color: '#94a3b8' }, ticks: { color: '#64748b' }, grid: { color: 'rgba(148,163,184,.08)' } },
            }
        }
    });
}

function renderRadarSDOH(data) {
    const ctx = document.getElementById('radar-sdoh').getContext('2d');
    const groups = ['Economic Stability', 'Healthcare Access', 'Education', 'Neighborhood Environment', 'Health Behaviors'];
    const levels = { High: [], Medium: [], Low: [] };

    data.counties.forEach(c => {
        const scores = groups.map(g => {
            const key = Object.keys(c.sdoh_scores).find(k => k.toLowerCase().replace(/ & /g, ' ').includes(g.toLowerCase().replace(/ & /g, ' ').split(' ')[0].toLowerCase()));
            return key ? c.sdoh_scores[key] : 0;
        });
        levels[c.risk_level].push(scores);
    });

    const avg = (arr) => arr.length ? arr[0].map((_, i) => arr.reduce((s, a) => s + a[i], 0) / arr.length) : [0, 0, 0, 0, 0];

    new Chart(ctx, {
        type: 'radar',
        data: {
            labels: groups,
            datasets: [
                { label: 'High Risk', data: avg(levels.High), borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,.15)', borderWidth: 2, pointRadius: 3 },
                { label: 'Medium Risk', data: avg(levels.Medium), borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,.1)', borderWidth: 2, pointRadius: 3 },
                { label: 'Low Risk', data: avg(levels.Low), borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,.1)', borderWidth: 2, pointRadius: 3 },
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 } } } },
            scales: { r: { angleLines: { color: 'rgba(148,163,184,.1)' }, grid: { color: 'rgba(148,163,184,.1)' }, pointLabels: { color: '#94a3b8', font: { size: 10 } }, ticks: { display: false }, min: 0, max: 1 } },
        }
    });
}

function renderBarStates(data) {
    const ctx = document.getElementById('bar-states').getContext('2d');
    const byState = {};
    data.counties.forEach(c => { if (!byState[c.state]) byState[c.state] = []; byState[c.state].push(c.health_risk_score); });
    const stateAvg = Object.entries(byState).map(([st, scores]) => ({ state: st, avg: scores.reduce((a, b) => a + b, 0) / scores.length }))
        .sort((a, b) => b.avg - a.avg).slice(0, 15);

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: stateAvg.map(s => s.state),
            datasets: [{ data: stateAvg.map(s => s.avg), backgroundColor: stateAvg.map(s => s.avg > 0.55 ? 'rgba(239,68,68,.7)' : s.avg > 0.4 ? 'rgba(245,158,11,.7)' : 'rgba(16,185,129,.7)'), borderRadius: 4 }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: i => `Avg Risk: ${i.raw.toFixed(3)}` } } },
            scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
                y: { title: { display: true, text: 'Avg Risk Score', color: '#94a3b8' }, ticks: { color: '#64748b' }, grid: { color: 'rgba(148,163,184,.08)' } },
            }
        }
    });
}

function renderBarBehaviors(data) {
    const ctx = document.getElementById('bar-behaviors').getContext('2d');
    const behaviors = ['smoking_rate', 'obesity_rate', 'physical_inactivity', 'excessive_drinking'];
    const labels = ['Smoking', 'Obesity', 'Physical Inactivity', 'Excessive Drinking'];
    const levels = ['High', 'Medium', 'Low'];
    const colors = ['rgba(239,68,68,.7)', 'rgba(245,158,11,.7)', 'rgba(16,185,129,.7)'];

    const datasets = levels.map((lev, i) => {
        const counties = data.counties.filter(c => c.risk_level === lev);
        const avgs = behaviors.map(b => {
            const vals = counties.filter(c => c.raw_values[b] != null).map(c => c.raw_values[b]);
            return vals.length ? (vals.reduce((a, v) => a + v, 0) / vals.length * 100) : 0;
        });
        return { label: lev + ' Risk', data: avgs, backgroundColor: colors[i], borderRadius: 3 };
    });

    new Chart(ctx, {
        type: 'bar',
        data: { labels, datasets },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 } } } },
            scales: {
                x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
                y: { title: { display: true, text: 'Rate (%)', color: '#94a3b8' }, ticks: { color: '#64748b' }, grid: { color: 'rgba(148,163,184,.08)' } },
            }
        }
    });
}

function renderScatterEduHealth(data) {
    const ctx = document.getElementById('scatter-edu-health').getContext('2d');
    const pts = data.counties.filter(c => c.raw_values.college_rate != null && c.raw_values.primary_care_rate != null);
    new Chart(ctx, {
        type: 'scatter',
        data: {
            datasets: [{
                data: pts.map(c => ({ x: c.raw_values.college_rate * 100, y: c.raw_values.primary_care_rate })),
                backgroundColor: pts.map(c => scatterColor(c.risk_level)),
                pointRadius: 3.5,
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { title: { display: true, text: 'College Education Rate (%)', color: '#94a3b8' }, ticks: { color: '#64748b' }, grid: { color: 'rgba(148,163,184,.08)' } },
                y: { title: { display: true, text: 'Primary Care Rate (per 100k)', color: '#94a3b8' }, ticks: { color: '#64748b' }, grid: { color: 'rgba(148,163,184,.08)' } },
            }
        }
    });
}
