/**
 * HealthEquityAI — Main App Controller
 * Handles data loading, tab routing, search, and modal management.
 */

// Global state
const App = {
    data: null,
    currentTab: 'overview',
    selectedCounty: null,
    initialized: false,
};

// ---- Data Loading ----
async function loadDashboardData() {
    try {
        // Try multiple paths to handle different server roots
        let response = await fetch('../output/dashboard_data.json');
        if (!response.ok) response = await fetch('./output/dashboard_data.json');
        if (!response.ok) response = await fetch('/output/dashboard_data.json');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        App.data = await response.json();
        console.log(`Loaded data for ${App.data.counties.length} counties`);
        return App.data;
    } catch (err) {
        console.error('Failed to load data:', err);
        document.getElementById('loading-screen').innerHTML = `
            <div class="loading-content">
                <h2 style="color:#f87171">Data Load Error</h2>
                <p>Could not load dashboard_data.json. Make sure to run the pipeline first.</p>
                <p style="margin-top:8px;font-size:0.75rem;color:#64748b">${err.message}</p>
            </div>
        `;
        return null;
    }
}

// ---- Tab Routing ----
function switchTab(tabName) {
    App.currentTab = tabName;

    // Update nav links
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.toggle('active', link.dataset.tab === tabName);
    });

    // Update tab content
    document.querySelectorAll('.tab-content').forEach(panel => {
        panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });

    // Update page title
    const titles = {
        overview: 'Health Equity Overview',
        map: 'Health Risk Map',
        analytics: 'SDOH Analytics',
        simulator: 'What-If Scenario Simulator',
        comparison: 'County Comparison',
        trends: 'Trend Analysis',
        recommendations: 'Intervention Recommendations',
        reports: 'Export County Report',
    };
    document.getElementById('page-title').textContent = titles[tabName] || tabName;

    // Initialize tab content if needed
    if (tabName === 'map' && typeof initMap === 'function') {
        setTimeout(() => initMap(App.data), 100);
    }
    if (tabName === 'analytics' && typeof initAnalytics === 'function') {
        initAnalytics(App.data);
    }
    if (tabName === 'recommendations' && typeof initRecommendations === 'function') {
        initRecommendations(App.data);
    }
    if (tabName === 'simulator' && typeof initSimulator === 'function') {
        initSimulator(App.data);
    }
    if (tabName === 'comparison' && typeof initComparison === 'function') {
        initComparison(App.data);
    }
    if (tabName === 'trends' && typeof initTrends === 'function') {
        initTrends(App.data);
    }
    if (tabName === 'reports' && typeof initReports === 'function') {
        initReports(App.data);
    }
}

// ---- Search ----
function initSearch() {
    const input = document.getElementById('county-search');
    const results = document.getElementById('search-results');

    input.addEventListener('input', () => {
        const query = input.value.trim().toLowerCase();
        if (query.length < 2 || !App.data) {
            results.classList.remove('visible');
            return;
        }

        const matches = App.data.counties
            .filter(c =>
                c.county_name.toLowerCase().includes(query) ||
                c.state.toLowerCase().includes(query)
            )
            .slice(0, 8);

        if (matches.length === 0) {
            results.classList.remove('visible');
            return;
        }

        results.innerHTML = matches.map(c => `
            <div class="search-result-item" data-fips="${c.fips_code}">
                <span class="county-name">${c.county_name}, ${c.state}</span>
                <span class="risk-badge-mini risk-badge ${c.risk_level.toLowerCase()}">${c.risk_level}</span>
            </div>
        `).join('');

        results.classList.add('visible');

        results.querySelectorAll('.search-result-item').forEach(item => {
            item.addEventListener('click', () => {
                const fips = item.dataset.fips;
                const county = App.data.counties.find(c => c.fips_code === fips);
                if (county) showCountyModal(county);
                results.classList.remove('visible');
                input.value = '';
            });
        });
    });

    // Close on click outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-box')) {
            results.classList.remove('visible');
        }
    });
}

// ---- County Detail Modal ----
function showCountyModal(county) {
    App.selectedCounty = county;
    const modal = document.getElementById('county-modal');
    const body = document.getElementById('modal-body');

    const riskColor = county.risk_level === 'High' ? '#ef4444' :
        county.risk_level === 'Medium' ? '#f59e0b' : '#10b981';

    body.innerHTML = `
        <div style="margin-bottom:20px">
            <h2 style="font-size:1.35rem;margin-bottom:2px">${county.county_name}</h2>
            <p style="color:var(--text-tertiary);font-size:0.85rem">${county.state} · FIPS: ${county.fips_code}${county.population ? ' · Pop: ' + county.population.toLocaleString() : ''}</p>
        </div>

        <div style="display:flex;gap:16px;margin-bottom:20px;flex-wrap:wrap">
            <div class="stat-card accent-primary" style="flex:1;min-width:140px">
                <div class="stat-label">Health Risk Score</div>
                <div class="stat-value" style="color:${riskColor}">${county.health_risk_score.toFixed(3)}</div>
                <span class="risk-badge ${county.risk_level.toLowerCase()}" style="margin-top:6px">${county.risk_level} Risk</span>
            </div>
            <div class="stat-card accent-info" style="flex:1;min-width:140px">
                <div class="stat-label">ML Risk Probability</div>
                <div class="stat-value">${(county.ml_risk_probability * 100).toFixed(1)}%</div>
                <div class="stat-detail">Random Forest prediction</div>
            </div>
        </div>

        <div class="divider"></div>

        <h3 style="font-size:0.95rem;margin-bottom:12px">🔍 Top Risk Drivers</h3>
        <div style="margin-bottom:20px">
            ${county.top_risk_drivers.map(d => `
                <div class="driver-item">
                    <div class="driver-header">
                        <span class="driver-name">${d.label}</span>
                        <span class="driver-value">${(d.score * 100).toFixed(0)}%</span>
                    </div>
                    <div class="driver-bar-bg">
                        <div class="driver-bar-fill" style="width:${d.score * 100}%;background:${d.score > 0.7 ? 'var(--gradient-danger)' :
            d.score > 0.4 ? 'var(--gradient-warning)' : 'var(--gradient-success)'
        }"></div>
                    </div>
                </div>
            `).join('')}
        </div>

        <div class="divider"></div>

        <h3 style="font-size:0.95rem;margin-bottom:12px">📊 SDOH Sub-Scores</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:20px">
            ${Object.entries(county.sdoh_scores).map(([group, score]) => `
                <div style="display:flex;justify-content:space-between;padding:8px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                    <span style="font-size:0.8rem">${group}</span>
                    <span style="font-weight:700;font-size:0.8rem;color:${score > 0.6 ? '#f87171' : score > 0.3 ? '#fbbf24' : '#34d399'
            }">${(score * 100).toFixed(0)}%</span>
                </div>
            `).join('')}
        </div>

        ${county.interventions.length > 0 ? `
            <div class="divider"></div>
            <h3 style="font-size:0.95rem;margin-bottom:12px">💡 Recommended Interventions</h3>
            ${county.interventions.slice(0, 5).map((rec, i) => `
                <div class="intervention-card">
                    <div class="intervention-rank">${i + 1}</div>
                    <div class="intervention-content">
                        <div class="intervention-name">${rec.intervention}</div>
                        <div class="intervention-category">${rec.category}</div>
                        <div class="intervention-desc">${rec.description}</div>
                        <div class="priority-bar"><div class="priority-fill" style="width:${rec.priority_score * 100}%"></div></div>
                    </div>
                </div>
            `).join('')}
        ` : ''}

        ${Object.keys(county.raw_values).length > 0 ? `
            <div class="divider"></div>
            <h3 style="font-size:0.95rem;margin-bottom:12px">📋 Raw Indicators</h3>
            <div class="data-table-wrapper">
                <table class="data-table">
                    <thead><tr><th>Indicator</th><th>Value</th></tr></thead>
                    <tbody>
                        ${Object.entries(county.raw_values).map(([key, val]) => {
                const label = App.data.feature_labels[key] || key;
                let display;
                if (key.includes('rate') || key.includes('prevalence') || key.includes('inactivity') ||
                    key.includes('drinking') || key.includes('birthweight') || key.includes('screening') ||
                    key.includes('vaccinations') || key.includes('burden') || key.includes('vacancy') ||
                    key.includes('graduation') || key.includes('college') || key.includes('exercise') ||
                    key.includes('access') || key.includes('uninsured')) {
                    display = (val * 100).toFixed(1) + '%';
                } else if (key === 'median_income') {
                    display = '$' + val.toLocaleString();
                } else if (Number.isInteger(val) || val > 10) {
                    display = Math.round(val).toLocaleString();
                } else {
                    display = val.toFixed(2);
                }
                return `<tr><td>${label}</td><td>${display}</td></tr>`;
            }).join('')}
                    </tbody>
                </table>
            </div>
        ` : ''}
    `;

    modal.classList.add('visible');
}

function closeModal() {
    document.getElementById('county-modal').classList.remove('visible');
}

// ---- Mobile Menu ----
function initMobileMenu() {
    const toggle = document.getElementById('menu-toggle');
    const sidebar = document.getElementById('sidebar');

    toggle.addEventListener('click', () => {
        sidebar.classList.toggle('open');
    });

    // Close on overlay click (mobile)
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 768 &&
            !e.target.closest('.sidebar') &&
            !e.target.closest('.menu-toggle')) {
            sidebar.classList.remove('open');
        }
    });
}

// ---- Utility Functions ----
function getRiskColor(score) {
    if (score > 0.6) return '#ef4444';
    if (score > 0.3) return '#f59e0b';
    return '#10b981';
}

function getRiskGradient(score) {
    if (score > 0.6) return 'var(--gradient-danger)';
    if (score > 0.3) return 'var(--gradient-warning)';
    return 'var(--gradient-success)';
}

function getMapColor(score) {
    // Red-Yellow-Green gradient
    if (score > 0.8) return '#991b1b';
    if (score > 0.7) return '#dc2626';
    if (score > 0.6) return '#ef4444';
    if (score > 0.5) return '#f97316';
    if (score > 0.4) return '#f59e0b';
    if (score > 0.3) return '#eab308';
    if (score > 0.2) return '#84cc16';
    if (score > 0.1) return '#22c55e';
    return '#059669';
}

// ---- Init ----
document.addEventListener('DOMContentLoaded', async () => {
    // Load data
    const data = await loadDashboardData();
    if (!data) return;

    // Update sidebar counter
    document.getElementById('county-count-sidebar').textContent = data.counties.length;

    // Setup navigation
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            switchTab(link.dataset.tab);
        });
    });

    // Setup search
    initSearch();

    // Setup modal
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('county-modal').addEventListener('click', (e) => {
        if (e.target.id === 'county-modal') closeModal();
    });

    // Setup mobile menu
    initMobileMenu();

    // Initialize overview (default tab)
    if (typeof initOverview === 'function') {
        initOverview(data);
    }

    // Hide loading screen
    const loading = document.getElementById('loading-screen');
    loading.classList.add('hidden');
    setTimeout(() => loading.remove(), 600);

    App.initialized = true;
});
