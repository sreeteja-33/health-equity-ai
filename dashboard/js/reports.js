/**
 * HealthEquityAI — PDF/CSV Report Generator
 * One-click county report export with risk profile, charts, and recommendations.
 */

let reportsInitialized = false;

function initReports(data) {
    if (reportsInitialized) return;
    reportsInitialized = true;

    const container = document.getElementById('tab-reports');
    const opts = data.counties.map(c =>
        `<option value="${c.fips_code}">${c.county_name}, ${c.state} (${c.risk_level})</option>`
    ).join('');

    container.innerHTML = `
        <div class="reports-intro animate-in">
            <div class="card" style="background:linear-gradient(135deg, rgba(245,158,11,.12), rgba(239,68,68,.08)); border:1px solid rgba(245,158,11,.2)">
                <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
                    <span style="font-size:1.5rem">📄</span>
                    <div>
                        <h3 style="font-size:1rem;margin:0">Export County Reports</h3>
                        <p style="color:var(--text-tertiary);font-size:.82rem;margin:4px 0 0">Generate professional PDF reports or export raw data as CSV for use in grant proposals, presentations, and policy documents.</p>
                    </div>
                </div>
            </div>
        </div>

        <div class="county-selector-row animate-in">
            <label for="report-county-select">Select County:</label>
            <div class="selector">
                <select id="report-county-select">${opts}</select>
            </div>
        </div>

        <div class="reports-preview animate-in delay-1">
            <div class="reports-actions">
                <button id="btn-download-pdf" class="report-btn report-btn-primary">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    Download PDF Report
                </button>
                <button id="btn-download-csv" class="report-btn report-btn-secondary">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                    Export CSV Data
                </button>
                <button id="btn-download-all-csv" class="report-btn report-btn-tertiary">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
                    Export All Counties CSV
                </button>
            </div>

            <div class="card" id="report-preview-card">
                <div class="card-header"><span class="card-title">📋 Report Preview</span></div>
                <div id="report-preview-body"></div>
            </div>
        </div>
    `;

    const select = document.getElementById('report-county-select');
    select.addEventListener('change', () => renderReportPreview(data, select.value));

    document.getElementById('btn-download-pdf').addEventListener('click', () => downloadPDFReport(data, select.value));
    document.getElementById('btn-download-csv').addEventListener('click', () => downloadCountyCSV(data, select.value));
    document.getElementById('btn-download-all-csv').addEventListener('click', () => downloadAllCSV(data));

    renderReportPreview(data, data.counties[0].fips_code);
}

function renderReportPreview(data, fips) {
    const county = data.counties.find(c => c.fips_code === fips);
    if (!county) return;

    const rc = getRiskColor(county.health_risk_score);
    const body = document.getElementById('report-preview-body');

    body.innerHTML = `
        <div id="report-content" style="padding:20px">
            <!-- Header -->
            <div style="text-align:center;margin-bottom:24px;padding-bottom:16px;border-bottom:2px solid var(--border-color)">
                <h2 style="font-size:1.3rem;margin:0">HealthEquityAI — County Health Risk Report</h2>
                <p style="color:var(--text-tertiary);font-size:.82rem;margin:6px 0 0">Generated ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
            </div>

            <!-- County Info -->
            <div style="display:flex;gap:16px;margin-bottom:20px">
                <div style="flex:2">
                    <h3 style="font-size:1.15rem;margin:0 0 4px">${county.county_name}, ${county.state}</h3>
                    <p style="color:var(--text-tertiary);font-size:.82rem;margin:0">FIPS Code: ${county.fips_code}${county.population ? ` · Population: ${county.population.toLocaleString()}` : ''}</p>
                </div>
                <div style="flex:1;text-align:center;background:var(--bg-tertiary);border-radius:var(--radius-md);padding:12px">
                    <div style="font-size:.7rem;color:var(--text-tertiary);margin-bottom:4px">HEALTH RISK SCORE</div>
                    <div style="font-size:1.8rem;font-weight:800;color:${rc}">${county.health_risk_score.toFixed(3)}</div>
                    <span class="risk-badge ${county.risk_level.toLowerCase()}">${county.risk_level} Risk</span>
                </div>
            </div>

            <!-- SDOH Scores -->
            <h4 style="font-size:.92rem;margin:16px 0 10px">SDOH Category Scores</h4>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:20px">
                ${Object.entries(county.sdoh_scores).map(([g, s]) => `
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                        <span style="font-size:.82rem">${g}</span>
                        <div style="display:flex;align-items:center;gap:8px">
                            <div style="width:60px;height:6px;background:rgba(148,163,184,.15);border-radius:3px;overflow:hidden">
                                <div style="width:${s * 100}%;height:100%;background:${s > .6 ? '#ef4444' : s > .3 ? '#f59e0b' : '#10b981'};border-radius:3px"></div>
                            </div>
                            <span style="font-weight:700;font-size:.82rem;min-width:35px;text-align:right;color:${s > .6 ? '#f87171' : s > .3 ? '#fbbf24' : '#34d399'}">${(s * 100).toFixed(0)}%</span>
                        </div>
                    </div>
                `).join('')}
            </div>

            <!-- Risk Drivers -->
            <h4 style="font-size:.92rem;margin:16px 0 10px">Top Risk Drivers</h4>
            ${county.top_risk_drivers.map((d, i) => `
                <div style="display:flex;align-items:center;gap:10px;padding:8px 0;${i < county.top_risk_drivers.length - 1 ? 'border-bottom:1px solid var(--border-color)' : ''}">
                    <span style="font-weight:700;color:var(--text-accent);min-width:20px">${i + 1}.</span>
                    <span style="flex:1;font-size:.85rem">${d.label}</span>
                    <div style="width:100px;height:6px;background:rgba(148,163,184,.15);border-radius:3px;overflow:hidden">
                        <div style="width:${d.score * 100}%;height:100%;background:${d.score > .7 ? '#ef4444' : d.score > .4 ? '#f59e0b' : '#10b981'};border-radius:3px"></div>
                    </div>
                    <span style="font-weight:600;font-size:.82rem;min-width:35px;text-align:right">${(d.score * 100).toFixed(0)}%</span>
                </div>
            `).join('')}

            <!-- Interventions -->
            ${county.interventions.length > 0 ? `
                <h4 style="font-size:.92rem;margin:20px 0 10px">Recommended Interventions</h4>
                <div style="display:grid;gap:8px">
                    ${county.interventions.slice(0, 6).map((rec, i) => `
                        <div style="display:flex;gap:10px;padding:10px;background:var(--bg-tertiary);border-radius:var(--radius-sm)">
                            <span style="font-weight:700;color:var(--text-accent);font-size:.85rem">${i + 1}.</span>
                            <div>
                                <div style="font-weight:600;font-size:.85rem">${rec.intervention}</div>
                                <div style="font-size:.75rem;color:var(--text-tertiary);margin-top:2px">${rec.category} · Priority: ${(rec.priority_score * 100).toFixed(0)}%</div>
                                <div style="font-size:.8rem;color:var(--text-secondary);margin-top:4px">${rec.description}</div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            ` : ''}

            <!-- Data Sources -->
            <div style="margin-top:24px;padding-top:12px;border-top:1px solid var(--border-color)">
                <p style="font-size:.72rem;color:var(--text-tertiary);margin:0">
                    <strong>Data Sources:</strong> County Health Rankings 2025, CDC PLACES 2024, US Census ACS 5-Year (2022).<br>
                    <strong>ML Model:</strong> Random Forest (Accuracy: ${(data.ml_metrics.accuracy * 100).toFixed(1)}%, AUC-ROC: ${data.ml_metrics.auc_roc.toFixed(3)})<br>
                    <strong>Generated by:</strong> HealthEquityAI — Social Determinants of Health Risk Intelligence Platform
                </p>
            </div>
        </div>
    `;
}

function downloadPDFReport(data, fips) {
    const county = data.counties.find(c => c.fips_code === fips);
    if (!county) return;

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');
    const w = doc.internal.pageSize.getWidth();
    let y = 15;

    // Title
    doc.setFontSize(18);
    doc.setTextColor(99, 102, 241);
    doc.text('HealthEquityAI', w / 2, y, { align: 'center' });
    y += 7;
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text('Social Determinants of Health Risk Intelligence', w / 2, y, { align: 'center' });
    y += 4;
    doc.setDrawColor(99, 102, 241);
    doc.setLineWidth(0.5);
    doc.line(20, y, w - 20, y);
    y += 10;

    // County Header
    doc.setFontSize(16);
    doc.setTextColor(30);
    doc.text(`${county.county_name}, ${county.state}`, 20, y);
    y += 6;
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text(`FIPS: ${county.fips_code}${county.population ? ' | Population: ' + county.population.toLocaleString() : ''} | Generated: ${new Date().toLocaleDateString()}`, 20, y);
    y += 10;

    // Risk Score Box
    doc.setFillColor(240, 240, 255);
    doc.roundedRect(20, y, w - 40, 25, 3, 3, 'F');
    doc.setFontSize(10);
    doc.setTextColor(80);
    doc.text('HEALTH RISK SCORE', w / 2, y + 8, { align: 'center' });
    doc.setFontSize(22);
    const rc = county.risk_level === 'High' ? [239, 68, 68] : county.risk_level === 'Medium' ? [245, 158, 11] : [16, 185, 129];
    doc.setTextColor(...rc);
    doc.text(county.health_risk_score.toFixed(3), w / 2 - 15, y + 19, { align: 'center' });
    doc.setFontSize(12);
    doc.text(`${county.risk_level} Risk`, w / 2 + 18, y + 19, { align: 'center' });
    y += 32;

    // SDOH Scores
    doc.setFontSize(12);
    doc.setTextColor(30);
    doc.text('SDOH Category Scores', 20, y);
    y += 7;
    doc.setFontSize(9);
    Object.entries(county.sdoh_scores).forEach(([group, score]) => {
        doc.setTextColor(60);
        doc.text(group, 24, y);
        doc.text(`${(score * 100).toFixed(0)}%`, w - 30, y, { align: 'right' });
        // Mini bar
        doc.setFillColor(230, 230, 230);
        doc.roundedRect(w - 75, y - 3, 40, 4, 1, 1, 'F');
        const barColor = score > .6 ? [239, 68, 68] : score > .3 ? [245, 158, 11] : [16, 185, 129];
        doc.setFillColor(...barColor);
        doc.roundedRect(w - 75, y - 3, 40 * score, 4, 1, 1, 'F');
        y += 6;
    });
    y += 5;

    // Risk Drivers
    doc.setFontSize(12);
    doc.setTextColor(30);
    doc.text('Top Risk Drivers', 20, y);
    y += 7;
    doc.setFontSize(9);
    county.top_risk_drivers.forEach((d, i) => {
        doc.setTextColor(99, 102, 241);
        doc.text(`${i + 1}.`, 24, y);
        doc.setTextColor(60);
        doc.text(d.label, 32, y);
        doc.text(`${(d.score * 100).toFixed(0)}%`, w - 30, y, { align: 'right' });
        y += 5.5;
    });
    y += 5;

    // Interventions
    if (county.interventions.length > 0) {
        if (y > 240) { doc.addPage(); y = 15; }
        doc.setFontSize(12);
        doc.setTextColor(30);
        doc.text('Recommended Interventions', 20, y);
        y += 7;
        county.interventions.slice(0, 8).forEach((rec, i) => {
            if (y > 270) { doc.addPage(); y = 15; }
            doc.setFontSize(9);
            doc.setTextColor(99, 102, 241);
            doc.text(`${i + 1}.`, 24, y);
            doc.setTextColor(30);
            doc.setFont(undefined, 'bold');
            doc.text(rec.intervention, 32, y);
            doc.setFont(undefined, 'normal');
            y += 4.5;
            doc.setTextColor(100);
            doc.setFontSize(8);
            doc.text(`${rec.category} | Priority: ${(rec.priority_score * 100).toFixed(0)}%`, 32, y);
            y += 4;
            const descLines = doc.splitTextToSize(rec.description, w - 56);
            doc.text(descLines, 32, y);
            y += descLines.length * 4 + 3;
        });
    }

    // Footer
    y = Math.max(y + 5, 270);
    if (y > 280) { doc.addPage(); y = 280; }
    doc.setDrawColor(200);
    doc.line(20, y, w - 20, y);
    y += 5;
    doc.setFontSize(7);
    doc.setTextColor(140);
    doc.text('Data Sources: County Health Rankings 2025, CDC PLACES 2024, US Census ACS 5-Year (2022)', 20, y);
    y += 3.5;
    doc.text(`ML Model: Random Forest (Accuracy: ${(data.ml_metrics.accuracy * 100).toFixed(1)}%, AUC-ROC: ${data.ml_metrics.auc_roc.toFixed(3)})`, 20, y);
    y += 3.5;
    doc.text('Generated by HealthEquityAI — Social Determinants of Health Risk Intelligence Platform', 20, y);

    doc.save(`HealthEquityAI_${county.county_name.replace(/\s+/g, '_')}_${county.state}.pdf`);
}

function downloadCountyCSV(data, fips) {
    const county = data.counties.find(c => c.fips_code === fips);
    if (!county) return;

    let csv = 'Category,Metric,Value\n';
    csv += `Identification,County Name,${county.county_name}\n`;
    csv += `Identification,State,${county.state}\n`;
    csv += `Identification,FIPS Code,${county.fips_code}\n`;
    csv += `Risk Assessment,Health Risk Score,${county.health_risk_score.toFixed(4)}\n`;
    csv += `Risk Assessment,Risk Level,${county.risk_level}\n`;
    csv += `Risk Assessment,ML Risk Probability,${(county.ml_risk_probability * 100).toFixed(2)}%\n`;

    Object.entries(county.sdoh_scores).forEach(([g, s]) => {
        csv += `SDOH Score,${g},${(s * 100).toFixed(1)}%\n`;
    });

    county.top_risk_drivers.forEach((d, i) => {
        csv += `Risk Driver #${i + 1},${d.label},${(d.score * 100).toFixed(1)}%\n`;
    });

    Object.entries(county.raw_values).forEach(([k, v]) => {
        const label = data.feature_labels?.[k] || k;
        csv += `Raw Indicator,${label},${v}\n`;
    });

    county.interventions.forEach((rec, i) => {
        csv += `Intervention #${i + 1},${rec.intervention},${rec.category} (Priority: ${(rec.priority_score * 100).toFixed(0)}%)\n`;
    });

    downloadFile(csv, `HealthEquityAI_${county.county_name.replace(/\s+/g, '_')}_${county.state}.csv`, 'text/csv');
}

function downloadAllCSV(data) {
    // Build header from all possible raw value keys
    const allKeys = new Set();
    data.counties.forEach(c => Object.keys(c.raw_values).forEach(k => allKeys.add(k)));
    const keys = [...allKeys].sort();

    let csv = `fips_code,county_name,state,health_risk_score,risk_level,ml_risk_probability,${keys.join(',')}\n`;

    data.counties.forEach(c => {
        const vals = keys.map(k => c.raw_values[k] != null ? c.raw_values[k] : '');
        csv += `${c.fips_code},${c.county_name.replace(/,/g, ' ')},${c.state},${c.health_risk_score.toFixed(4)},${c.risk_level},${c.ml_risk_probability.toFixed(4)},${vals.join(',')}\n`;
    });

    downloadFile(csv, `HealthEquityAI_All_Counties.csv`, 'text/csv');
}

function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
