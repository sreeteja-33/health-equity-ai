"""
HealthEquityAI — Intervention Recommendation Engine
Rule-based system that maps detected risk patterns to public health interventions.
"""

import pandas as pd
import numpy as np


# Intervention rules: (condition_fn, intervention_name, category, description, priority_weight)
INTERVENTION_RULES = [
    # Obesity & Nutrition
    {
        "name": "Community Nutrition Programs",
        "category": "Nutrition & Food Access",
        "description": "Fund community-based nutrition education, cooking classes, and healthy eating workshops.",
        "condition": lambda r: (r.get("obesity_rate", 0) > 0.6 or r.get("cdc_obesity", 0) > 0.6) and r.get("food_environment_index", 1) < 0.4,
        "priority_base": 0.9,
    },
    {
        "name": "Healthy Food Initiatives",
        "category": "Nutrition & Food Access",
        "description": "Establish farmers markets, subsidize healthy foods, and increase SNAP retailer participation.",
        "condition": lambda r: r.get("food_environment_index", 1) < 0.35,
        "priority_base": 0.85,
    },
    {
        "name": "School Meal Program Enhancement",
        "category": "Nutrition & Food Access",
        "description": "Improve school breakfast and lunch programs with fresh, locally-sourced meals.",
        "condition": lambda r: (r.get("obesity_rate", 0) > 0.5 or r.get("cdc_obesity", 0) > 0.5) and r.get("poverty_rate", 0) > 0.5,
        "priority_base": 0.75,
    },

    # Healthcare Access
    {
        "name": "Mobile Screening Clinics",
        "category": "Healthcare Access",
        "description": "Deploy mobile health units for screenings, vaccinations, and primary care in underserved areas.",
        "condition": lambda r: r.get("primary_care_rate", 1) < 0.35 or r.get("uninsured_rate", 0) > 0.6 or r.get("cdc_no_health_insurance", 0) > 0.6,
        "priority_base": 0.95,
    },
    {
        "name": "Insurance Outreach Programs",
        "category": "Healthcare Access",
        "description": "Community navigators to assist with Medicaid enrollment and marketplace insurance.",
        "condition": lambda r: r.get("uninsured_rate", 0) > 0.55 or r.get("cdc_no_health_insurance", 0) > 0.55,
        "priority_base": 0.9,
    },
    {
        "name": "Telehealth Expansion",
        "category": "Healthcare Access",
        "description": "Expand broadband and telehealth infrastructure for remote primary and mental health care.",
        "condition": lambda r: r.get("primary_care_rate", 1) < 0.4 and r.get("mental_health_providers", 1) < 0.35,
        "priority_base": 0.8,
    },
    {
        "name": "Community Health Worker Programs",
        "category": "Healthcare Access",
        "description": "Train and deploy community health workers for care navigation and health education.",
        "condition": lambda r: r.get("uninsured_rate", 0) > 0.45 or r.get("primary_care_rate", 1) < 0.3 or r.get("cdc_no_health_insurance", 0) > 0.45,
        "priority_base": 0.88,
    },

    # Chronic Disease Prevention
    {
        "name": "Diabetes Prevention Programs",
        "category": "Chronic Disease Prevention",
        "description": "Implement CDC-recognized Diabetes Prevention Programs (DPP) with lifestyle coaching.",
        "condition": lambda r: r.get("diabetes_prevalence", 0) > 0.55 or r.get("cdc_diabetes", 0) > 0.55,
        "priority_base": 0.85,
    },
    {
        "name": "Smoking Cessation Programs",
        "category": "Chronic Disease Prevention",
        "description": "Free smoking cessation counseling, nicotine replacement, and community support groups.",
        "condition": lambda r: r.get("smoking_rate", 0) > 0.55 or r.get("cdc_smoking", 0) > 0.55,
        "priority_base": 0.82,
    },
    {
        "name": "Physical Activity Initiatives",
        "category": "Chronic Disease Prevention",
        "description": "Develop walking trails, community fitness programs, and recreational facilities.",
        "condition": lambda r: (r.get("physical_inactivity", 0) > 0.6 or r.get("cdc_physical_inactivity", 0) > 0.6) and r.get("access_to_exercise", 1) < 0.4,
        "priority_base": 0.78,
    },
    {
        "name": "Heart Disease Screening Campaign",
        "category": "Chronic Disease Prevention",
        "description": "Blood pressure and cholesterol screening events with follow-up referrals.",
        "condition": lambda r: r.get("heart_disease_mortality", 0) > 0.6 or r.get("cdc_coronary_heart_disease", 0) > 0.6 or r.get("cdc_high_blood_pressure", 0) > 0.6,
        "priority_base": 0.8,
    },

    # Mental Health
    {
        "name": "Mental Health First Aid Training",
        "category": "Mental Health",
        "description": "Train community members and first responders in mental health crisis intervention.",
        "condition": lambda r: r.get("mental_health_providers", 1) < 0.3 or r.get("cdc_depression", 0) > 0.6,
        "priority_base": 0.75,
    },
    {
        "name": "Substance Abuse Treatment Expansion",
        "category": "Mental Health",
        "description": "Increase access to addiction treatment, counseling, and recovery support services.",
        "condition": lambda r: (r.get("excessive_drinking", 0) > 0.65 or r.get("cdc_binge_drinking", 0) > 0.65) and r.get("mental_health_providers", 1) < 0.4,
        "priority_base": 0.78,
    },

    # Economic & Social
    {
        "name": "Job Training and Workforce Development",
        "category": "Economic Stability",
        "description": "Vocational training, apprenticeships, and career counseling in high-poverty areas.",
        "condition": lambda r: r.get("unemployment_rate", 0) > 0.6 and r.get("poverty_rate", 0) > 0.6,
        "priority_base": 0.7,
    },
    {
        "name": "Affordable Housing Programs",
        "category": "Economic Stability",
        "description": "Expand affordable housing vouchers, rent assistance, and community land trusts.",
        "condition": lambda r: r.get("housing_cost_burden", 0) > 0.6,
        "priority_base": 0.72,
    },
    {
        "name": "Adult Education & GED Programs",
        "category": "Education",
        "description": "Free GED classes, adult literacy programs, and education counseling.",
        "condition": lambda r: r.get("hs_graduation_rate", 1) < 0.3,
        "priority_base": 0.65,
    },

    # Maternal & Child Health
    {
        "name": "Maternal & Infant Health Programs",
        "category": "Maternal & Child Health",
        "description": "Prenatal care access, nurse home visits, and breastfeeding support.",
        "condition": lambda r: r.get("infant_mortality", 0) > 0.55 or r.get("low_birthweight", 0) > 0.6,
        "priority_base": 0.87,
    },

    # Preventive Care
    {
        "name": "Vaccination Campaign",
        "category": "Preventive Care",
        "description": "Community vaccination drives for flu, COVID-19, and childhood immunizations.",
        "condition": lambda r: r.get("flu_vaccinations", 1) < 0.3,
        "priority_base": 0.76,
    },
    {
        "name": "Cancer Screening Outreach",
        "category": "Preventive Care",
        "description": "Mammography, colonoscopy, and cervical cancer screening with transportation support.",
        "condition": lambda r: (r.get("mammography_screening", 1) < 0.35 or r.get("cdc_mammography", 1) < 0.35) and (r.get("cancer_mortality", 0) > 0.5 or r.get("cdc_cancer", 0) > 0.5),
        "priority_base": 0.8,
    },
]


def generate_interventions(row, risk_score=None):
    """
    Generate ranked intervention recommendations for a single county.
    Uses normalized feature values (0-1 scale).
    Returns sorted list of interventions with priority scores.
    """
    recommendations = []

    for rule in INTERVENTION_RULES:
        try:
            if rule["condition"](row):
                # Adjust priority based on overall risk score
                priority = rule["priority_base"]
                if risk_score is not None:
                    priority *= (0.5 + 0.5 * risk_score)  # boost for higher-risk counties

                recommendations.append({
                    "intervention": rule["name"],
                    "category": rule["category"],
                    "description": rule["description"],
                    "priority_score": round(priority, 3),
                })
        except (KeyError, TypeError):
            continue

    # Sort by priority
    recommendations.sort(key=lambda x: x["priority_score"], reverse=True)
    return recommendations


def generate_all_interventions(df_normalized):
    """
    Generate interventions for all counties in the dataset.
    Returns dict mapping fips_code -> intervention list.
    """
    print("Generating intervention recommendations...")

    all_interventions = {}
    total_recommendations = 0

    for idx, row in df_normalized.iterrows():
        fips = row["fips_code"]
        risk_score = row.get("health_risk_score", 0.5)
        interventions = generate_interventions(row, risk_score)
        all_interventions[fips] = interventions
        total_recommendations += len(interventions)

    # Stats
    counties_with_recs = sum(1 for v in all_interventions.values() if len(v) > 0)
    avg_recs = total_recommendations / max(len(all_interventions), 1)

    print(f"  Counties with recommendations: {counties_with_recs}/{len(all_interventions)}")
    print(f"  Total recommendations: {total_recommendations}")
    print(f"  Average per county: {avg_recs:.1f}")

    # Most common interventions nationally
    from collections import Counter
    intervention_counts = Counter()
    for interventions in all_interventions.values():
        for rec in interventions:
            intervention_counts[rec["intervention"]] += 1

    print("\nTop 10 Most Needed Interventions (nationally):")
    for name, count in intervention_counts.most_common(10):
        print(f"  {name}: {count} counties")

    return all_interventions, intervention_counts


if __name__ == "__main__":
    from data_pipeline import run_pipeline
    from sdoh_features import add_risk_scores

    cleaned, normalized, scaler, feature_cols = run_pipeline()
    enriched, group_scores = add_risk_scores(normalized)

    all_interventions, counts = generate_all_interventions(enriched)

    # Show example
    sample = enriched[enriched["risk_level"] == "High"].iloc[0]
    print(f"\n--- Example: {sample['county_name']}, {sample['state']} ---")
    print(f"Risk Score: {sample['health_risk_score']:.3f}")
    for rec in all_interventions[sample["fips_code"]][:5]:
        print(f"  [{rec['priority_score']:.2f}] {rec['intervention']}: {rec['description'][:80]}")
