# HealthEquityAI — Social Determinants of Health Risk Intelligence Platform

A decision-support system for public health planning that identifies communities at high health risk based on **Social Determinants of Health (SDOH)** and recommends targeted interventions.

> **"Which communities are most vulnerable to poor health outcomes and why?"**

---

## 🎯 Project Overview

Healthcare outcomes are heavily influenced by social determinants — income, education, housing, food access, and healthcare availability. **HealthEquityAI** analyzes county-level SDOH data to:

- **Compute health risk scores** using a weighted composite formula across 5 SDOH categories
- **Predict chronic disease burden** with a Random Forest ML model (80.2% accuracy)
- **Recommend public health interventions** through a rule-based engine with 19 intervention types
- **Visualize health inequities** through an interactive dashboard with maps, charts, and explainability

### Example Output

```
County: Bullock County, AL
Health Risk Score: 0.94 (High Risk)

Key Risk Drivers:
  • Unemployment Rate: 100%
  • Poverty Rate: 94%
  • Obesity Rate: 94%

Recommended Interventions:
  1. Mobile Screening Clinics
  2. Insurance Outreach Programs
  3. Community Health Worker Programs
```

---

## 📊 Datasets

The system uses three **real public health datasets** downloaded automatically:

| Dataset | Source | Key Variables |
|---------|--------|---------------|
| County Health Rankings 2025 | [countyhealthrankings.org](https://www.countyhealthrankings.org) | diabetes, obesity, smoking, physical inactivity, primary care access |
| US Census ACS 5-Year | [api.census.gov](https://api.census.gov) | income, poverty, education, employment, housing |
| CDC PLACES 2024 | [data.cdc.gov](https://data.cdc.gov) | 23 chronic disease & health behavior measures |

**3,143 US counties** across 51 states with real correlations reflecting actual health disparities.

---

## 🏗 System Architecture

```
Data Sources (3 CSVs)
      ↓
Data Processing Pipeline
  • Merge on FIPS code
  • Handle missing values
  • MinMaxScaler normalization
      ↓
SDOH Risk Scoring Engine
  • 5 SDOH category sub-scores
  • Weighted composite risk score
  • Risk classification (Low/Medium/High)
      ↓
ML Prediction Model
  • Random Forest classifier
  • 14 input features
  • Feature importance for explainability
      ↓
Intervention Engine
  • 19 rule-based interventions
  • 8 intervention categories
  • Priority-ranked recommendations
      ↓
Interactive Dashboard (SPA)
  • Overview with KPIs
  • Geographic risk map
  • SDOH analytics charts
  • Policy recommendation panel
```

---

## 🖥 Dashboard

The dashboard is a single-page web application with 4 main screens:

### 1️⃣ Health Equity Overview

- National KPI cards (counties analyzed, risk distribution, ML accuracy)
- Risk score gauge and histogram
- National indicators (poverty, insurance, obesity averages)
- ML feature importance chart
- Top 15 highest-risk counties table

### 2️⃣ Health Risk Map

- Interactive US map (Leaflet.js) with color-coded county markers
- Red = high risk, Green = low risk
- Click any county for detailed risk profile and interventions
- Pan, zoom, and explore geographic patterns

### 3️⃣ SDOH Analytics

- Poverty rate vs health risk scatter plot
- Insurance coverage vs disease burden scatter plot
- SDOH category radar chart by risk level
- Risk score by state (top 15)
- Health behaviors comparison
- Education vs healthcare access analysis

### 4️⃣ Intervention Recommendations

- County selector with risk profile and explainability
- Top risk drivers with visual bars
- Ranked intervention recommendations with descriptions
- SDOH radar for selected county
- National aggregate: most needed interventions

---

## 🚀 Setup & Run

### Prerequisites

- Python 3.8+
- pip

### Installation

```bash
cd "health equity AI"

# Create virtual environment
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### Run the Pipeline

```bash
python run_pipeline.py
```

This will:
1. **Download real data** from County Health Rankings, CDC PLACES, and US Census (auto-cached for future runs)
2. Clean, merge, and normalize all datasets (3,143 counties)
3. Compute health risk scores across 5 SDOH categories
4. Train Random Forest ML model (92.9% accuracy)
5. Generate intervention recommendations
6. Export JSON for the dashboard

### Launch the Dashboard

```bash
python -m http.server 8080
```

Open [http://localhost:8080/dashboard/index.html](http://localhost:8080/dashboard/index.html)

---

## 📁 Project Structure

```
health equity AI/
├── data/
│   ├── generate_data.py              # Synthetic dataset generator
│   ├── county_health_rankings.csv    # Generated dataset 1
│   ├── census_data.csv               # Generated dataset 2
│   └── cdc_data.csv                  # Generated dataset 3
├── backend/
│   ├── data_pipeline.py              # Load, merge, clean, normalize
│   ├── sdoh_features.py              # SDOH groups & risk scoring
│   ├── ml_model.py                   # Random Forest prediction
│   └── intervention_engine.py        # Rule-based interventions
├── dashboard/
│   ├── index.html                    # Dashboard SPA shell
│   ├── css/styles.css                # Premium dark theme
│   └── js/
│       ├── app.js                    # App controller & routing
│       ├── overview.js               # Overview screen
│       ├── map.js                    # Risk map (Leaflet)
│       ├── analytics.js              # SDOH charts (Chart.js)
│       └── recommendations.js        # Interventions panel
├── output/
│   └── dashboard_data.json           # Pipeline output for dashboard
├── run_pipeline.py                   # Master pipeline runner
├── requirements.txt                  # Python dependencies
└── README.md
```

---

## 🤖 ML Model Details

| Metric | Value |
|--------|-------|
| Algorithm | Random Forest (200 trees) |
| Accuracy | **92.9%** |
| AUC-ROC | **0.983** |
| Features | 21 SDOH indicators |
| Target | High chronic disease risk (binary) |

**Top Predictive Features:** CDC smoking rate, physical inactivity, median income, children in poverty, poverty rate.

---

## 📜 License

This project was built as a health informatics portfolio project focused on population health and health equity analysis.
