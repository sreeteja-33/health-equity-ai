"""
HealthEquityAI — Master Pipeline Runner
Executes the full pipeline: real data download → processing → risk scoring → ML → interventions → JSON export.
"""

import sys
import os
import json
import numpy as np

# Add backend and data to path
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "backend"))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "data"))

from download_real_data import download_all_real_data
from data_pipeline import run_pipeline
from sdoh_features import add_risk_scores, get_top_risk_drivers, SDOH_GROUPS, GROUP_WEIGHTS
from ml_model import train_risk_model
from intervention_engine import generate_all_interventions


def export_dashboard_data(df_enriched, df_cleaned, ml_metrics, all_interventions, intervention_counts, output_dir):
    """Export all data as JSON for the dashboard."""
    os.makedirs(output_dir, exist_ok=True)

    # Feature labels for readability — covers both CHR and CDC column names
    feature_labels = {
        "poverty_rate": "Poverty Rate",
        "unemployment_rate": "Unemployment Rate",
        "median_income": "Median Household Income",
        "uninsured_rate": "Uninsured Rate",
        "primary_care_rate": "Primary Care Providers",
        "mental_health_providers": "Mental Health Providers",
        "hs_graduation_rate": "HS Graduation Rate",
        "college_rate": "College Education Rate",
        "food_environment_index": "Food Environment Index",
        "access_to_exercise": "Access to Exercise",
        "housing_cost_burden": "Housing Cost Burden",
        "housing_vacancy_rate": "Housing Vacancy Rate",
        "smoking_rate": "Smoking Rate",
        "obesity_rate": "Obesity Rate",
        "physical_inactivity": "Physical Inactivity",
        "excessive_drinking": "Excessive Drinking",
        "diabetes_prevalence": "Diabetes Prevalence",
        "heart_disease_mortality": "Heart Disease Mortality",
        "cancer_mortality": "Cancer Mortality",
        "infant_mortality": "Infant Mortality",
        "low_birthweight": "Low Birthweight",
        "preventable_hospital_stays": "Preventable Hospital Stays",
        "flu_vaccinations": "Flu Vaccinations",
        "mammography_screening": "Mammography Screening",
        # CDC PLACES columns
        "cdc_diabetes": "Diabetes (CDC PLACES)",
        "cdc_obesity": "Obesity (CDC PLACES)",
        "cdc_high_blood_pressure": "High Blood Pressure",
        "cdc_high_cholesterol": "High Cholesterol",
        "cdc_coronary_heart_disease": "Coronary Heart Disease",
        "cdc_stroke": "Stroke",
        "cdc_cancer": "Cancer",
        "cdc_copd": "COPD",
        "cdc_kidney_disease": "Kidney Disease",
        "cdc_asthma": "Asthma",
        "cdc_depression": "Depression",
        "cdc_smoking": "Current Smoking (CDC)",
        "cdc_binge_drinking": "Binge Drinking (CDC)",
        "cdc_physical_inactivity": "Physical Inactivity (CDC)",
        "cdc_sleep_less_7hrs": "Insufficient Sleep",
        "cdc_annual_checkup": "Annual Checkup",
        "cdc_dental_visit": "Dental Visit",
        "cdc_mammography": "Mammography (CDC)",
        "cdc_poor_mental_health": "Poor Mental Health Days",
        "cdc_poor_physical_health": "Poor Physical Health Days",
        "cdc_fair_poor_health": "Fair/Poor Health Status",
        "cdc_disability": "Any Disability",
        "cdc_no_health_insurance": "No Health Insurance (CDC)",
        "median_household_income": "Median Household Income",
        "hs_graduation_rate": "HS Graduation Rate",
        "children_in_poverty": "Children in Poverty",
    }

    # Lookup lat/lon for FIPS codes used in mapping
    county_coords = get_county_coordinates()

    # Build county data
    counties = []
    for idx, row in df_enriched.iterrows():
        fips = str(row["fips_code"]).zfill(5)

        # Get top risk drivers
        drivers = get_top_risk_drivers(row, df_enriched, n=5)

        # Get raw values from cleaned dataset
        raw_row = df_cleaned.loc[df_cleaned["fips_code"].astype(str).str.zfill(5) == fips]
        raw_values = {}
        if len(raw_row) > 0:
            raw_row = raw_row.iloc[0]
            for col in feature_labels.keys():
                if col in raw_row.index:
                    val = raw_row[col]
                    if isinstance(val, (np.floating, float)) and not np.isnan(val):
                        raw_values[col] = round(float(val), 4)
                    elif isinstance(val, (np.integer, int)):
                        raw_values[col] = int(val)

        # SDOH sub-scores
        sdoh_scores = {}
        for col in df_enriched.columns:
            if col.startswith("sdoh_") and col.endswith("_score"):
                group_name = col.replace("sdoh_", "").replace("_score", "").replace("_", " ").title()
                sdoh_scores[group_name] = round(float(row[col]), 4)

        # Get population
        pop = 0
        for pop_col in ["population", "total_population"]:
            if pop_col in row.index:
                try:
                    pop = int(row[pop_col]) if not np.isnan(row[pop_col]) else 0
                except (ValueError, TypeError):
                    pop = 0
                if pop > 0:
                    break

        # Get lat/lon from coordinates lookup
        lat, lon = county_coords.get(fips, (None, None))

        county = {
            "fips_code": fips,
            "county_name": str(row.get("county_name", "Unknown")),
            "state": str(row.get("state", "")),
            "population": pop,
            "latitude": lat,
            "longitude": lon,
            "health_risk_score": round(float(row["health_risk_score"]), 4),
            "risk_level": row["risk_level"],
            "ml_risk_probability": round(float(row.get("ml_risk_probability", 0)), 4),
            "sdoh_scores": sdoh_scores,
            "top_risk_drivers": [
                {"feature": d[0], "label": d[2], "score": round(float(d[1]), 4)}
                for d in drivers
            ],
            "raw_values": raw_values,
            "interventions": all_interventions.get(fips, []),
        }
        counties.append(county)

    # Sort by risk score descending
    counties.sort(key=lambda c: c["health_risk_score"], reverse=True)

    # Aggregate statistics
    risk_scores = [c["health_risk_score"] for c in counties]
    stats = {
        "total_counties": len(counties),
        "avg_risk_score": round(float(np.mean(risk_scores)), 4),
        "median_risk_score": round(float(np.median(risk_scores)), 4),
        "high_risk_count": sum(1 for c in counties if c["risk_level"] == "High"),
        "medium_risk_count": sum(1 for c in counties if c["risk_level"] == "Medium"),
        "low_risk_count": sum(1 for c in counties if c["risk_level"] == "Low"),
        "data_source": "Real public health data (County Health Rankings 2025, CDC PLACES 2024, US Census ACS 2022)",
    }

    # Top interventions nationally
    top_interventions = [
        {"name": name, "county_count": count}
        for name, count in intervention_counts.most_common(15)
    ]

    # Full dashboard data
    dashboard_data = {
        "stats": stats,
        "ml_metrics": ml_metrics,
        "top_interventions": top_interventions,
        "feature_labels": feature_labels,
        "sdoh_groups": {k: [f[0] for f in v] for k, v in SDOH_GROUPS.items()},
        "group_weights": GROUP_WEIGHTS,
        "counties": counties,
    }

    # Save
    output_path = os.path.join(output_dir, "dashboard_data.json")
    with open(output_path, "w") as f:
        json.dump(dashboard_data, f)

    size_mb = os.path.getsize(output_path) / (1024 * 1024)
    print(f"\n✓ Dashboard data exported to {output_path} ({size_mb:.1f} MB)")

    return dashboard_data


def get_county_coordinates():
    """Return approximate lat/lon for US counties by FIPS code."""
    coords_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "county_coords.json")
    if os.path.exists(coords_file):
        with open(coords_file) as f:
            return json.load(f)

    # Download county coordinates (US Census Gazetteer)
    print("  Downloading county coordinates...")
    try:
        import urllib.request
        import ssl
        ssl_ctx = ssl.create_default_context()
        ssl_ctx.check_hostname = False
        ssl_ctx.verify_mode = ssl.CERT_NONE

        # US Census county centers
        url = "https://www2.census.gov/geo/docs/reference/cenpop2020/county/CenPop2020_Mean_CO.txt"
        req = urllib.request.Request(url, headers={"User-Agent": "HealthEquityAI/1.0"})
        resp = urllib.request.urlopen(req, context=ssl_ctx, timeout=30)
        raw = resp.read().decode("latin-1")

        coords = {}
        lines = raw.strip().split("\n")
        for line in lines[1:]:  # skip header
            parts = line.strip().split(",")
            if len(parts) >= 6:
                state_fips = parts[0].strip().strip('"').zfill(2)
                county_fips = parts[1].strip().strip('"').zfill(3)
                fips = state_fips + county_fips
                try:
                    lat = float(parts[-2].strip().strip('"'))
                    lon = float(parts[-1].strip().strip('"'))
                    coords[fips] = (lat, lon)
                except (ValueError, IndexError):
                    pass

        with open(coords_file, "w") as f:
            json.dump(coords, f)
        print(f"  ✓ Saved coordinates for {len(coords)} counties")
        return coords
    except Exception as e:
        print(f"  ⚠ Could not download coordinates: {e}")
        return {}


def main():
    print("=" * 70)
    print("  HealthEquityAI — Full Pipeline Execution (REAL DATA)")
    print("=" * 70)

    base_dir = os.path.dirname(os.path.abspath(__file__))
    output_dir = os.path.join(base_dir, "output")

    # Step 1: Download real data
    print("\n" + "=" * 70)
    print("  STEP 1: Downloading Real Public Health Data")
    print("=" * 70)
    download_all_real_data()

    # Step 2: Data pipeline
    print("\n" + "=" * 70)
    print("  STEP 2: Running Data Pipeline")
    print("=" * 70)
    cleaned, normalized, scaler, feature_cols = run_pipeline()

    # Step 3: SDOH risk scoring
    print("\n" + "=" * 70)
    print("  STEP 3: Computing SDOH Risk Scores")
    print("=" * 70)
    enriched, group_scores = add_risk_scores(normalized)

    # Step 4: ML prediction
    print("\n" + "=" * 70)
    print("  STEP 4: Training ML Risk Prediction Model")
    print("=" * 70)
    model, ml_metrics, feature_importance = train_risk_model(enriched, cleaned)

    # Step 5: Intervention recommendations
    print("\n" + "=" * 70)
    print("  STEP 5: Generating Intervention Recommendations")
    print("=" * 70)
    all_interventions, intervention_counts = generate_all_interventions(enriched)

    # Step 6: Export for dashboard
    print("\n" + "=" * 70)
    print("  STEP 6: Exporting Dashboard Data")
    print("=" * 70)
    dashboard_data = export_dashboard_data(
        enriched, cleaned, ml_metrics, all_interventions, intervention_counts, output_dir
    )

    # Final summary
    print("\n" + "=" * 70)
    print("  ✓ PIPELINE COMPLETE (REAL DATA)")
    print("=" * 70)
    print(f"  Data Source: Real public health data")
    print(f"  Counties analyzed: {dashboard_data['stats']['total_counties']}")
    print(f"  High risk: {dashboard_data['stats']['high_risk_count']}")
    print(f"  Medium risk: {dashboard_data['stats']['medium_risk_count']}")
    print(f"  Low risk: {dashboard_data['stats']['low_risk_count']}")
    print(f"  ML Accuracy: {ml_metrics['accuracy']}")
    print(f"  ML AUC-ROC: {ml_metrics['auc_roc']}")
    print(f"\n  Dashboard data: {os.path.join(output_dir, 'dashboard_data.json')}")
    print(f"  To view: python -m http.server 8080")
    print(f"  Then open: http://localhost:8080/dashboard/index.html")


if __name__ == "__main__":
    main()
