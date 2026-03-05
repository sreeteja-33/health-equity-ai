/**
 * HealthEquityAI — Overview Screen
 * National risk distribution, KPI cards, gauge, top-risk table.
 */

let overviewInitialized = false;

function initOverview(data) {
    if (overviewInitialized) return;
    overviewInitialized = true;

    const container = document.getElementById('tab-overview');
    const stats = data.stats;
    const ml = data.ml_metrics;

    container.innerHTML = `
        <!-- KPI Stats Row -->
        <div class="stats-grid animate-in">
            <div class="stat-card accent-primary">
                <div class="stat-label">Counties Analyzed</div>
                <div class="stat-value">${stats.total_counties}</div>
                <div class="stat-detail">Across ${new Set(data.counties.map(c => c.state)).size} states</div>
            </div>
            <div class="stat-card accent-danger">
                <div class="stat-label">High Risk Communities</div>
                <div class="stat-value" style="color:#f87171">${stats.high_risk_count}</div>
                <div class="stat-detail">${(stats.high_risk_count / stats.total_counties * 100).toFixed(1)}% of counties</div>
            </div>
            <div class="stat-card accent-warning">
                <div class="stat-label">Medium Risk</div>
                <div class="stat-value" style="color:#fbbf24">${stats.medium_risk_count}</div>
                <div class="stat-detail">${(stats.medium_risk_count / stats.total_counties * 100).toFixed(1)}% of counties</div>
            </div>
            <div class="stat-card accent-success">
                <div class="stat-label">Low Risk</div>
                <div class="stat-value" style="color:#34d399">${stats.low_risk_count}</div>
                <div class="stat-detail">${(stats.low_risk_count / stats.total_counties * 100).toFixed(1)}% of counties</div>
            </div>
            <div class="stat-card accent-info">
                <div class="stat-label">ML Model Accuracy</div>
                <div class="stat-value">${(ml.accuracy * 100).toFixed(1)}%</div>
                <div class="stat-detail">AUC-ROC: ${ml.auc_roc.toFixed(3)}</div>
            </div>
        </div>

        <!-- Second Row: Risk Gauge + Distribution -->
        <div class="charts-grid animate-in delay-1">
            <div class="card">
                <div class="card-header">
                    <span class="card-title">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                        Average Risk Score
                    </span>
                </div>
                <div class="gauge-container" id="risk-gauge"></div>
            </div>
            <div class="card">
                <div class="card-header">
                    <span class="card-title">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
                        Risk Score Distribution
                    </span>
                    <span class="card-subtitle">All ${stats.total_counties} counties</span>
                </div>
                <div class="chart-container"><canvas id="risk-histogram"></canvas></div>
            </div>
        </div>

        <!-- Third Row: Key Indicators + Feature Importance -->
        <div class="charts-grid animate-in delay-2">
            <div class="card">
                <div class="card-header">
                    <span class="card-title">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                        Key National Indicators
                    </span>
                </div>
                <div id="national-indicators"></div>
            </div>
            <div class="card">
                <div class="card-header">
                    <span class="card-title">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                        ML Feature Importance
                    </span>
                </div>
                <div class="chart-container"><canvas id="feature-importance-chart"></canvas></div>
            </div>
        </div>

        <!-- Top Risk Counties Table -->
        <div class="card animate-in delay-3">
            <div class="card-header">
                <span class="card-title">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                    Top 15 Highest-Risk Counties
                </span>
            </div>
            <div class="data-table-wrapper">
                <table class="data-table" id="top-risk-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>County</th>
                            <th>State</th>
                            <th>Risk Score</th>
                            <th>Risk Level</th>
                            <th>ML Probability</th>
                            <th>Top Driver</th>
                        </tr>
                    </thead>
                    <tbody></tbody>
                </table>
            </div>
        </div>
    `;

    // Render components
    renderRiskGauge(stats.avg_risk_score);
    renderRiskHistogram(data.counties);
    renderNationalIndicators(data);
    renderFeatureImportance(ml.feature_importance);
    renderTopRiskTable(data.counties);
}


function renderRiskGauge(score) {
    const container = document.getElementById('risk-gauge');
    const angle = score * 180; // 0 to 180 degrees
    const color = getRiskColor(score);

    container.innerHTML = `
        <svg class="gauge-svg" viewBox="0 0 200 120">
            <!-- Background arc -->
            <path d="M 20 100 A 80 80 0 0 1 180 100"
                  fill="none" stroke="rgba(148,163,184,0.1)" stroke-width="14" stroke-linecap="round"/>
            <!-- Colored arc -->
            <path d="M 20 100 A 80 80 0 0 1 180 100"
                  fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round"
                  stroke-dasharray="${angle / 180 * 251.2} 251.2"
                  style="transition: stroke-dasharray 1.5s ease"/>
            <!-- Needle -->
            <line x1="100" y1="100" x2="${100 + 60 * Math.cos((180 - angle) * Math.PI / 180)}"
                  y2="${100 - 60 * Math.sin((180 - angle) * Math.PI / 180)}"
                  stroke="${color}" stroke-width="2.5" stroke-linecap="round"
                  style="transition: all 1.5s ease"/>
            <circle cx="100" cy="100" r="5" fill="${color}"/>
            <!-- Labels -->
            <text x="15" y="118" fill="#64748b" font-size="10" font-family="Inter">0.0</text>
            <text x="92" y="18" fill="#64748b" font-size="10" font-family="Inter">0.5</text>
            <text x="175" y="118" fill="#64748b" font-size="10" font-family="Inter">1.0</text>
        </svg>
        <div class="gauge-value" style="color:${color}">${score.toFixed(3)}</div>
        <div class="gauge-label">${score > 0.6 ? 'High' : score > 0.3 ? 'Medium' : 'Low'} National Average</div>
    `;
}


function renderRiskHistogram(counties) {
    const ctx = document.getElementById('risk-histogram').getContext('2d');
    const bins = Array(20).fill(0);
    counties.forEach(c => {
        const bin = Math.min(Math.floor(c.health_risk_score * 20), 19);
        bins[bin]++;
    });

    const labels = bins.map((_, i) => ((i / 20) + 0.025).toFixed(2));
    const colors = bins.map((_, i) => {
        const score = i / 20;
        if (score >= 0.6) return 'rgba(239, 68, 68, 0.7)';
        if (score >= 0.3) return 'rgba(245, 158, 11, 0.7)';
        return 'rgba(16, 185, 129, 0.7)';
    });

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                data: bins,
                backgroundColor: colors,
                borderColor: colors.map(c => c.replace('0.7', '1')),
                borderWidth: 1,
                borderRadius: 3,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items) => `Risk Score: ${items[0].label}`,
                        label: (item) => `${item.raw} counties`,
                    }
                }
            },
            scales: {
                x: {
                    title: { display: true, text: 'Health Risk Score', color: '#94a3b8', font: { size: 11 } },
                    ticks: { color: '#64748b', maxTicksLimit: 10, font: { size: 10 } },
                    grid: { display: false },
                },
                y: {
                    title: { display: true, text: 'Number of Counties', color: '#94a3b8', font: { size: 11 } },
                    ticks: { color: '#64748b', font: { size: 10 } },
                    grid: { color: 'rgba(148,163,184,0.08)' },
                }
            }
        }
    });
}


function renderNationalIndicators(data) {
    const container = document.getElementById('national-indicators');
    // Compute averages of raw values
    const indicators = [
        { key: 'poverty_rate', label: 'Avg Poverty Rate', format: 'pct' },
        { key: 'uninsured_rate', label: 'Avg Uninsured Rate', format: 'pct' },
        { key: 'obesity_rate', label: 'Avg Obesity Rate', format: 'pct' },
        { key: 'smoking_rate', label: 'Avg Smoking Rate', format: 'pct' },
        { key: 'diabetes_prevalence', label: 'Avg Diabetes Prevalence', format: 'pct' },
        { key: 'median_income', label: 'Avg Median Income', format: 'dollar' },
        { key: 'primary_care_rate', label: 'Avg Primary Care Rate', format: 'per100k' },
        { key: 'hs_graduation_rate', label: 'Avg HS Graduation Rate', format: 'pct' },
    ];

    let html = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">';
    indicators.forEach(ind => {
        const values = data.counties
            .filter(c => c.raw_values[ind.key] !== undefined)
            .map(c => c.raw_values[ind.key]);
        if (values.length === 0) return;
        const avg = values.reduce((s, v) => s + v, 0) / values.length;

        let display;
        if (ind.format === 'pct') display = (avg * 100).toFixed(1) + '%';
        else if (ind.format === 'dollar') display = '$' + Math.round(avg).toLocaleString();
        else display = avg.toFixed(1) + ' per 100k';

        html += `
            <div style="padding:10px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                <div style="font-size:0.72rem;color:var(--text-tertiary);margin-bottom:4px">${ind.label}</div>
                <div style="font-size:1.1rem;font-weight:700">${display}</div>
            </div>
        `;
    });
    html += '</div>';
    container.innerHTML = html;
}


function renderFeatureImportance(importance) {
    const ctx = document.getElementById('feature-importance-chart').getContext('2d');
    const top8 = importance.slice(0, 8);

    const labelMap = {
        poverty_rate: 'Poverty Rate',
        median_income: 'Median Income',
        mental_health_providers: 'Mental Health Providers',
        primary_care_rate: 'Primary Care Rate',
        uninsured_rate: 'Uninsured Rate',
        physical_inactivity: 'Physical Inactivity',
        smoking_rate: 'Smoking Rate',
        unemployment_rate: 'Unemployment Rate',
        hs_graduation_rate: 'HS Graduation',
        college_rate: 'College Rate',
        food_environment_index: 'Food Access',
        access_to_exercise: 'Exercise Access',
        housing_cost_burden: 'Housing Burden',
        excessive_drinking: 'Drinking',
    };

    new Chart(ctx, {
        type: 'bar',
        data: {
            labels: top8.map(f => labelMap[f.feature] || f.feature),
            datasets: [{
                data: top8.map(f => f.importance),
                backgroundColor: 'rgba(99, 102, 241, 0.6)',
                borderColor: 'rgba(99, 102, 241, 1)',
                borderWidth: 1,
                borderRadius: 4,
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (item) => `Importance: ${(item.raw * 100).toFixed(1)}%`,
                    }
                }
            },
            scales: {
                x: {
                    title: { display: true, text: 'Feature Importance', color: '#94a3b8', font: { size: 11 } },
                    ticks: { color: '#64748b', font: { size: 10 } },
                    grid: { color: 'rgba(148,163,184,0.08)' },
                },
                y: {
                    ticks: { color: '#94a3b8', font: { size: 11 } },
                    grid: { display: false },
                }
            }
        }
    });
}


function renderTopRiskTable(counties) {
    const tbody = document.querySelector('#top-risk-table tbody');
    const top15 = counties.slice(0, 15);

    tbody.innerHTML = top15.map((c, i) => `
        <tr onclick="showCountyModal(App.data.counties.find(x => x.fips_code === '${c.fips_code}'))">
            <td>${i + 1}</td>
            <td>${c.county_name}</td>
            <td>${c.state}</td>
            <td>
                <div style="display:flex;align-items:center;gap:8px">
                    <div class="risk-bar-container" style="width:80px">
                        <div class="risk-bar ${c.risk_level.toLowerCase()}" style="width:${c.health_risk_score * 100}%"></div>
                    </div>
                    <span style="font-weight:600;color:${getRiskColor(c.health_risk_score)}">${c.health_risk_score.toFixed(3)}</span>
                </div>
            </td>
            <td><span class="risk-badge ${c.risk_level.toLowerCase()}">${c.risk_level}</span></td>
            <td>${(c.ml_risk_probability * 100).toFixed(1)}%</td>
            <td style="color:var(--text-tertiary);font-size:0.8rem">${c.top_risk_drivers[0]?.label || '—'}</td>
        </tr>
    `).join('');
}
