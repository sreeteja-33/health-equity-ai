/**
 * HealthEquityAI — Trend Analysis Screen
 * Analyze state and national health metric trends using available data years.
 */

let trendsInitialized = false;
let trendLineChart = null;
let trendBarChart = null;

const TREND_METRICS = [
    { key: 'poverty_rate', label: 'Poverty Rate', unit: '%', mult: 100 },
    { key: 'uninsured_rate', label: 'Uninsured Rate', unit: '%', mult: 100 },
    { key: 'obesity_rate', label: 'Obesity Rate', unit: '%', mult: 100 },
    { key: 'smoking_rate', label: 'Smoking Rate', unit: '%', mult: 100 },
    { key: 'diabetes_prevalence', label: 'Diabetes Prevalence', unit: '%', mult: 100 },
    { key: 'physical_inactivity', label: 'Physical Inactivity', unit: '%', mult: 100 },
    { key: 'excessive_drinking', label: 'Excessive Drinking', unit: '%', mult: 100 },
    { key: 'hs_graduation_rate', label: 'HS Graduation Rate', unit: '%', mult: 100 },
    { key: 'primary_care_rate', label: 'Primary Care Rate', unit: '/100k', mult: 1 },
];

function initTrends(data) {
    if (trendsInitialized) return;
    trendsInitialized = true;

    const container = document.getElementById('tab-trends');

    // Build state options
    const states = [...new Set(data.counties.map(c => c.state))].sort();
    const stateOpts = states.map(s => `<option value="${s}">${s}</option>`).join('');
    const metricOpts = TREND_METRICS.map(m => `<option value="${m.key}">${m.label}</option>`).join('');

    container.innerHTML = `
        <div class="trends-intro animate-in">
            <div class="card" style="background:linear-gradient(135deg, rgba(16,185,129,.12), rgba(59,130,246,.08)); border:1px solid rgba(16,185,129,.2)">
                <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
                    <span style="font-size:1.5rem">📈</span>
                    <div>
                        <h3 style="font-size:1rem;margin:0">Health Metric Trend Analysis</h3>
                        <p style="color:var(--text-tertiary);font-size:.82rem;margin:4px 0 0">Explore how health metrics vary across states and compare state-level averages against national benchmarks. Identify geographic patterns in health disparities.</p>
                    </div>
                </div>
            </div>
        </div>

        <div class="trends-controls animate-in">
            <div class="trends-control-group">
                <label>Metric:</label>
                <select id="trend-metric-select" class="comp-select">${metricOpts}</select>
            </div>
            <div class="trends-control-group">
                <label>Highlight State:</label>
                <select id="trend-state-select" class="comp-select">
                    <option value="ALL">All States</option>
                    ${stateOpts}
                </select>
            </div>
        </div>

        <div class="charts-grid animate-in delay-1">
            <div class="card" style="grid-column: span 2">
                <div class="card-header">
                    <span class="card-title" id="trend-chart-title">📊 State-by-State Comparison</span>
                    <span class="card-subtitle" id="trend-chart-subtitle"></span>
                </div>
                <div class="chart-container" style="height:350px"><canvas id="trend-state-bar"></canvas></div>
            </div>
        </div>

        <div class="charts-grid animate-in delay-2">
            <div class="card">
                <div class="card-header"><span class="card-title">🏆 State Rankings</span></div>
                <div class="data-table-wrapper" style="max-height:400px;overflow-y:auto">
                    <table class="data-table" id="trend-rankings-table">
                        <thead><tr><th>#</th><th>State</th><th>Avg Value</th><th>Counties</th><th>vs National</th></tr></thead>
                        <tbody id="trend-rankings-body"></tbody>
                    </table>
                </div>
            </div>
            <div class="card">
                <div class="card-header"><span class="card-title">📉 Distribution Analysis</span></div>
                <div id="trend-stats-body"></div>
                <div class="chart-container" style="height:220px;margin-top:16px"><canvas id="trend-dist-chart"></canvas></div>
            </div>
        </div>

        <div class="card animate-in delay-3">
            <div class="card-header"><span class="card-title">🔥 Disparity Heatmap by State</span></div>
            <div id="trend-heatmap" style="overflow-x:auto"></div>
        </div>
    `;

    const metricSelect = document.getElementById('trend-metric-select');
    const stateSelect = document.getElementById('trend-state-select');

    metricSelect.addEventListener('change', () => renderTrends(data));
    stateSelect.addEventListener('change', () => renderTrends(data));

    renderTrends(data);
}

function renderTrends(data) {
    const metricKey = document.getElementById('trend-metric-select').value;
    const highlightState = document.getElementById('trend-state-select').value;
    const metric = TREND_METRICS.find(m => m.key === metricKey);

    // Compute state averages
    const byState = {};
    data.counties.forEach(c => {
        const val = c.raw_values[metricKey];
        if (val == null) return;
        if (!byState[c.state]) byState[c.state] = [];
        byState[c.state].push(val * metric.mult);
    });

    const stateAvgs = Object.entries(byState).map(([state, vals]) => ({
        state,
        avg: vals.reduce((a, b) => a + b, 0) / vals.length,
        min: Math.min(...vals),
        max: Math.max(...vals),
        count: vals.length,
        stdDev: Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - (vals.reduce((a, b) => a + b, 0) / vals.length), 2), 0) / vals.length),
    })).sort((a, b) => b.avg - a.avg);

    const nationalAvg = stateAvgs.reduce((s, st) => s + st.avg * st.count, 0) / stateAvgs.reduce((s, st) => s + st.count, 0);

    // Title
    document.getElementById('trend-chart-title').textContent = `📊 ${metric.label} by State`;
    document.getElementById('trend-chart-subtitle').textContent = `National Avg: ${nationalAvg.toFixed(1)}${metric.unit}`;

    // Bar chart
    if (trendBarChart) trendBarChart.destroy();
    const ctxBar = document.getElementById('trend-state-bar').getContext('2d');

    const barColors = stateAvgs.map(s => {
        if (highlightState !== 'ALL' && s.state === highlightState) return 'rgba(139, 92, 246, 0.85)';
        const aboveNational = s.avg > nationalAvg;
        return aboveNational ? 'rgba(239, 68, 68, 0.6)' : 'rgba(16, 185, 129, 0.6)';
    });

    trendBarChart = new Chart(ctxBar, {
        type: 'bar',
        data: {
            labels: stateAvgs.map(s => s.state),
            datasets: [
                {
                    label: metric.label,
                    data: stateAvgs.map(s => s.avg),
                    backgroundColor: barColors,
                    borderColor: barColors.map(c => c.replace(/[\d.]+\)$/, '1)')),
                    borderWidth: 1,
                    borderRadius: 3,
                },
            ]
        },
        plugins: [{
            id: 'nationalAvgLine',
            afterDraw(chart) {
                const yScale = chart.scales.y;
                const y = yScale.getPixelForValue(nationalAvg);
                const ctx = chart.ctx;
                ctx.save();
                ctx.beginPath();
                ctx.setLineDash([6, 4]);
                ctx.strokeStyle = '#94a3b8';
                ctx.lineWidth = 1.5;
                ctx.moveTo(chart.chartArea.left, y);
                ctx.lineTo(chart.chartArea.right, y);
                ctx.stroke();
                ctx.fillStyle = '#94a3b8';
                ctx.font = '11px Inter';
                ctx.fillText(`National: ${nationalAvg.toFixed(1)}${metric.unit}`, chart.chartArea.right - 120, y - 6);
                ctx.restore();
            }
        }],
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (item) => `${metric.label}: ${item.raw.toFixed(1)}${metric.unit}`,
                        afterLabel: (item) => {
                            const st = stateAvgs[item.dataIndex];
                            return `Counties: ${st.count}\nRange: ${st.min.toFixed(1)} - ${st.max.toFixed(1)}`;
                        }
                    }
                }
            },
            scales: {
                x: { ticks: { color: '#64748b', font: { size: 9 }, maxRotation: 0 }, grid: { display: false } },
                y: { title: { display: true, text: `${metric.label} (${metric.unit || 'index'})`, color: '#94a3b8' }, ticks: { color: '#64748b' }, grid: { color: 'rgba(148,163,184,.08)' } },
            }
        }
    });

    // Rankings table
    const tbody = document.getElementById('trend-rankings-body');
    tbody.innerHTML = stateAvgs.map((s, i) => {
        const diff = s.avg - nationalAvg;
        const isHighlight = highlightState !== 'ALL' && s.state === highlightState;
        return `<tr style="${isHighlight ? 'background:rgba(139,92,246,.1)' : ''}">
            <td style="font-weight:700;${i < 3 ? 'color:#f87171' : i >= stateAvgs.length - 3 ? 'color:#34d399' : ''}">${i + 1}</td>
            <td style="font-weight:600">${s.state}</td>
            <td>${s.avg.toFixed(1)}${metric.unit}</td>
            <td style="color:var(--text-tertiary)">${s.count}</td>
            <td style="color:${diff > 0 ? '#f87171' : '#34d399'};font-weight:600">${diff > 0 ? '+' : ''}${diff.toFixed(1)}</td>
        </tr>`;
    }).join('');

    // Distribution stats
    const allVals = Object.values(byState).flat();
    const sortedVals = [...allVals].sort((a, b) => a - b);
    const median = sortedVals[Math.floor(sortedVals.length / 2)];
    const p10 = sortedVals[Math.floor(sortedVals.length * 0.1)];
    const p90 = sortedVals[Math.floor(sortedVals.length * 0.9)];
    const stdDev = Math.sqrt(allVals.reduce((s, v) => s + Math.pow(v - nationalAvg, 2), 0) / allVals.length);

    document.getElementById('trend-stats-body').innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div style="padding:10px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                <div style="font-size:.7rem;color:var(--text-tertiary)">Median</div>
                <div style="font-weight:700">${median.toFixed(1)}${metric.unit}</div>
            </div>
            <div style="padding:10px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                <div style="font-size:.7rem;color:var(--text-tertiary)">Std Deviation</div>
                <div style="font-weight:700">${stdDev.toFixed(2)}</div>
            </div>
            <div style="padding:10px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                <div style="font-size:.7rem;color:var(--text-tertiary)">10th Percentile</div>
                <div style="font-weight:700">${p10.toFixed(1)}${metric.unit}</div>
            </div>
            <div style="padding:10px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                <div style="font-size:.7rem;color:var(--text-tertiary)">90th Percentile</div>
                <div style="font-weight:700">${p90.toFixed(1)}${metric.unit}</div>
            </div>
        </div>
    `;

    // Distribution histogram
    if (trendLineChart) trendLineChart.destroy();
    const ctxDist = document.getElementById('trend-dist-chart').getContext('2d');
    const bins = Array(15).fill(0);
    const minV = Math.min(...allVals);
    const maxV = Math.max(...allVals);
    const binSize = (maxV - minV) / 15;
    allVals.forEach(v => {
        const bi = Math.min(14, Math.floor((v - minV) / binSize));
        bins[bi]++;
    });

    trendLineChart = new Chart(ctxDist, {
        type: 'bar',
        data: {
            labels: bins.map((_, i) => (minV + i * binSize).toFixed(1)),
            datasets: [{
                data: bins,
                backgroundColor: bins.map((_, i) => {
                    const v = minV + i * binSize;
                    return v > nationalAvg ? 'rgba(239,68,68,.5)' : 'rgba(16,185,129,.5)';
                }),
                borderRadius: 2,
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { title: { display: true, text: metric.label, color: '#94a3b8', font: { size: 10 } }, ticks: { color: '#64748b', font: { size: 9 } }, grid: { display: false } },
                y: { title: { display: true, text: 'Counties', color: '#94a3b8', font: { size: 10 } }, ticks: { color: '#64748b', font: { size: 9 } }, grid: { color: 'rgba(148,163,184,.06)' } },
            }
        }
    });

    // Heatmap
    renderTrendHeatmap(data, stateAvgs);
}

function renderTrendHeatmap(data, stateAvgs) {
    const heatmapDiv = document.getElementById('trend-heatmap');
    const top20 = stateAvgs.slice(0, 20);
    const metrics = TREND_METRICS.slice(0, 7); // Top 7 for readability

    const byState = {};
    data.counties.forEach(c => {
        if (!byState[c.state]) byState[c.state] = {};
        metrics.forEach(m => {
            if (c.raw_values[m.key] != null) {
                if (!byState[c.state][m.key]) byState[c.state][m.key] = [];
                byState[c.state][m.key].push(c.raw_values[m.key] * m.mult);
            }
        });
    });

    // Normalize each metric to [0,1] for color mapping
    const ranges = {};
    metrics.forEach(m => {
        let allV = [];
        Object.values(byState).forEach(st => { if (st[m.key]) allV = allV.concat(st[m.key]); });
        ranges[m.key] = { min: Math.min(...allV), max: Math.max(...allV) };
    });

    let html = `<table class="heatmap-table"><thead><tr><th>State</th>`;
    metrics.forEach(m => { html += `<th>${m.label}</th>`; });
    html += `</tr></thead><tbody>`;

    top20.forEach(st => {
        html += `<tr><td style="font-weight:600">${st.state}</td>`;
        metrics.forEach(m => {
            const vals = byState[st.state]?.[m.key];
            if (!vals || vals.length === 0) { html += `<td>—</td>`; return; }
            const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
            const r = ranges[m.key];
            const norm = r.max !== r.min ? (avg - r.min) / (r.max - r.min) : 0.5;
            const hue = (1 - norm) * 120; // 120=green, 0=red
            html += `<td style="background:hsla(${hue},70%,45%,.25);text-align:center;font-weight:600;font-size:.8rem">${avg.toFixed(1)}</td>`;
        });
        html += `</tr>`;
    });

    html += `</tbody></table>`;
    heatmapDiv.innerHTML = html;
}
