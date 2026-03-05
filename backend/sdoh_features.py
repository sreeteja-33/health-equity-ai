"""
HealthEquityAI — SDOH Feature Engineering & Health Risk Scoring
Groups features into SDOH categories and computes composite risk scores.
"""

import pandas as pd
import numpy as np


# SDOH Feature Groups — maps category name to (column, weight, invert)
# invert=True means higher value = LOWER risk (e.g., income, graduation rate)
# Multiple column alternatives allow adaptation to different data sources
SDOH_GROUPS = {
    "Economic Stability": [
        ("poverty_rate", 0.35, False),
        ("unemployment_rate", 0.30, False),
        ("median_income", 0.20, True),  # inverted: high income = low risk
        ("children_in_poverty", 0.15, False),
    ],
    "Healthcare Access": [
        ("uninsured_rate", 0.25, False),
        ("cdc_no_health_insurance", 0.10, False),
        ("primary_care_rate", 0.25, True),  # inverted: more providers = lower risk
        ("mental_health_providers", 0.20, True),
        ("cdc_annual_checkup", 0.10, True),  # inverted: more checkups = lower risk
        ("preventable_hospital_stays", 0.10, False),
    ],
    "Education": [
        ("hs_graduation_rate", 0.50, True),  # inverted
        ("college_rate", 0.50, True),
    ],
    "Neighborhood & Environment": [
        ("food_environment_index", 0.35, True),  # inverted: higher = better
        ("access_to_exercise", 0.30, True),
        ("housing_cost_burden", 0.20, False),
        ("housing_vacancy_rate", 0.15, False),
    ],
    "Health Behaviors": [
        ("smoking_rate", 0.20, False),
        ("cdc_smoking", 0.10, False),
        ("obesity_rate", 0.20, False),
        ("cdc_obesity", 0.10, False),
        ("physical_inactivity", 0.15, False),
        ("cdc_physical_inactivity", 0.10, False),
        ("excessive_drinking", 0.05, False),
        ("cdc_binge_drinking", 0.05, False),
        ("cdc_sleep_less_7hrs", 0.05, False),
    ],
}

# Weights for combining SDOH group scores into final health risk score
GROUP_WEIGHTS = {
    "Economic Stability": 0.25,
    "Healthcare Access": 0.25,
    "Education": 0.15,
    "Neighborhood & Environment": 0.15,
    "Health Behaviors": 0.20,
}


def compute_group_scores(df_normalized):
    """
    Compute risk sub-scores for each SDOH category.
    All scores are on [0, 1] scale where 1 = highest risk.
    """
    group_scores = {}

    for group_name, features in SDOH_GROUPS.items():
        score = np.zeros(len(df_normalized))
        total_weight = 0

        for col, weight, invert in features:
            if col in df_normalized.columns:
                values = df_normalized[col].values.copy()
                if invert:
                    values = 1 - values  # flip so higher = more risk
                score += weight * values
                total_weight += weight

        if total_weight > 0:
            score /= total_weight  # normalize by actual weights used

        group_scores[group_name] = score

    return group_scores


def compute_health_risk_score(df_normalized, group_scores=None):
    """
    Compute composite health risk score for each county.
    Score is between 0 (lowest risk) and 1 (highest risk).
    """
    if group_scores is None:
        group_scores = compute_group_scores(df_normalized)

    risk_score = np.zeros(len(df_normalized))
    total_weight = 0

    for group_name, weight in GROUP_WEIGHTS.items():
        if group_name in group_scores:
            risk_score += weight * group_scores[group_name]
            total_weight += weight

    if total_weight > 0:
        risk_score /= total_weight

    # Normalize to [0, 1]
    risk_min, risk_max = risk_score.min(), risk_score.max()
    if risk_max > risk_min:
        risk_score = (risk_score - risk_min) / (risk_max - risk_min)

    return risk_score


def classify_risk(score):
    """Classify risk score into Low / Medium / High."""
    if score <= 0.3:
        return "Low"
    elif score <= 0.6:
        return "Medium"
    else:
        return "High"


def get_top_risk_drivers(row, df_normalized, n=5):
    """
    Identify the top N risk-driving features for a specific county.
    Returns list of (feature_name, contribution_score, readable_label).
    """
    feature_labels = {
        "poverty_rate": "Poverty Rate",
        "unemployment_rate": "Unemployment Rate",
        "median_income": "Low Median Income",
        "children_in_poverty": "Children in Poverty",
        "uninsured_rate": "Uninsured Rate",
        "primary_care_rate": "Limited Primary Care",
        "mental_health_providers": "Mental Health Provider Shortage",
        "preventable_hospital_stays": "Preventable Hospital Stays",
        "hs_graduation_rate": "Low HS Graduation",
        "college_rate": "Low College Education",
        "food_environment_index": "Poor Food Environment",
        "access_to_exercise": "Limited Exercise Access",
        "housing_cost_burden": "Housing Cost Burden",
        "housing_vacancy_rate": "Housing Vacancy",
        "smoking_rate": "Smoking Rate",
        "obesity_rate": "Obesity Rate",
        "physical_inactivity": "Physical Inactivity",
        "excessive_drinking": "Excessive Drinking",
        # CDC PLACES columns
        "cdc_diabetes": "Diabetes Prevalence",
        "cdc_obesity": "Obesity (CDC)",
        "cdc_high_blood_pressure": "High Blood Pressure",
        "cdc_coronary_heart_disease": "Coronary Heart Disease",
        "cdc_depression": "Depression",
        "cdc_smoking": "Smoking (CDC)",
        "cdc_physical_inactivity": "Physical Inactivity (CDC)",
        "cdc_binge_drinking": "Binge Drinking",
        "cdc_sleep_less_7hrs": "Insufficient Sleep",
        "cdc_poor_mental_health": "Poor Mental Health",
        "cdc_poor_physical_health": "Poor Physical Health",
        "cdc_fair_poor_health": "Fair/Poor Health Status",
        "cdc_no_health_insurance": "No Health Insurance",
        "cdc_annual_checkup": "Low Annual Checkup Rate",
    }

    invert_cols = {
        "median_income", "primary_care_rate", "mental_health_providers",
        "hs_graduation_rate", "college_rate", "food_environment_index",
        "access_to_exercise", "cdc_annual_checkup",
    }

    contributions = []
    for col, label in feature_labels.items():
        if col in df_normalized.columns:
            val = row[col] if col in row.index else df_normalized.loc[row.name, col]
            risk_val = (1 - val) if col in invert_cols else val
            contributions.append((col, risk_val, label))

    contributions.sort(key=lambda x: x[1], reverse=True)
    return contributions[:n]


def add_risk_scores(df_normalized):
    """
    Add risk scores and classifications to the normalized dataframe.
    Returns: (enriched_df, group_scores_dict)
    """
    print("Computing SDOH group scores...")
    group_scores = compute_group_scores(df_normalized)

    # Add group scores as columns
    for group_name, scores in group_scores.items():
        col_name = f"sdoh_{group_name.lower().replace(' & ', '_').replace(' ', '_')}_score"
        df_normalized[col_name] = scores

    print("Computing composite health risk scores...")
    risk_scores = compute_health_risk_score(df_normalized, group_scores)
    df_normalized["health_risk_score"] = risk_scores
    df_normalized["risk_level"] = df_normalized["health_risk_score"].apply(classify_risk)

    # Stats
    risk_counts = df_normalized["risk_level"].value_counts()
    print(f"\nRisk Distribution:")
    for level in ["High", "Medium", "Low"]:
        count = risk_counts.get(level, 0)
        print(f"  {level}: {count} counties ({count/len(df_normalized)*100:.1f}%)")

    avg_score = df_normalized["health_risk_score"].mean()
    print(f"\nAverage Health Risk Score: {avg_score:.3f}")

    return df_normalized, group_scores


if __name__ == "__main__":
    from data_pipeline import run_pipeline

    cleaned, normalized, scaler, feature_cols = run_pipeline()
    enriched, group_scores = add_risk_scores(normalized)

    print("\nTop 10 Highest Risk Counties:")
    top10 = enriched.nlargest(10, "health_risk_score")[
        ["county_name", "state", "health_risk_score", "risk_level"]
    ]
    print(top10.to_string(index=False))
