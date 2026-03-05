"""
HealthEquityAI — Machine Learning Risk Prediction
Random Forest classifier to predict high chronic disease risk communities.
"""

import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score, roc_auc_score
import json
import os


# Features used for prediction
PREDICTION_FEATURES = [
    # Socioeconomic
    "median_income", "poverty_rate", "unemployment_rate",
    # Healthcare access
    "uninsured_rate", "primary_care_rate", "mental_health_providers",
    # Education
    "hs_graduation_rate", "college_rate",
    # Environment
    "food_environment_index", "access_to_exercise",
    "housing_cost_burden", "housing_vacancy_rate",
    # Health behaviors
    "smoking_rate", "physical_inactivity", "excessive_drinking",
    # CDC PLACES alternatives (used when CHR columns unavailable)
    "cdc_smoking", "cdc_physical_inactivity", "cdc_binge_drinking",
    "cdc_no_health_insurance", "cdc_sleep_less_7hrs",
    "children_in_poverty",
]

# Features used to define the target variable
# These represent disease burden — we'll use whichever are available
DISEASE_INDICATORS = [
    # CHR columns
    "diabetes_prevalence", "obesity_rate",
    "heart_disease_mortality", "cancer_mortality",
    "infant_mortality", "low_birthweight",
    "preventable_hospital_stays",
    # CDC PLACES columns (used with real data)
    "cdc_diabetes", "cdc_obesity",
    "cdc_coronary_heart_disease", "cdc_stroke",
    "cdc_high_blood_pressure", "cdc_copd",
    "cdc_kidney_disease", "cdc_cancer",
    "cdc_poor_physical_health", "cdc_fair_poor_health",
]


def create_target_variable(df_cleaned):
    """
    Create binary target: high_chronic_disease_risk
    Based on combined disease burden indicators (top 30% = high risk).
    """
    # Normalize disease indicators for combination
    disease_scores = pd.DataFrame()
    for col in DISEASE_INDICATORS:
        if col in df_cleaned.columns:
            vals = df_cleaned[col].values
            vmin, vmax = np.nanmin(vals), np.nanmax(vals)
            if vmax > vmin:
                disease_scores[col] = (vals - vmin) / (vmax - vmin)
            else:
                disease_scores[col] = 0.0

    # Composite disease burden score
    df_cleaned["disease_burden_score"] = disease_scores.mean(axis=1)

    # Top 30% = high risk
    threshold = df_cleaned["disease_burden_score"].quantile(0.70)
    df_cleaned["high_chronic_disease_risk"] = (
        df_cleaned["disease_burden_score"] >= threshold
    ).astype(int)

    pos = df_cleaned["high_chronic_disease_risk"].sum()
    neg = len(df_cleaned) - pos
    print(f"Target variable created: {pos} high-risk, {neg} low-risk")

    return df_cleaned


def train_risk_model(df_normalized, df_cleaned):
    """
    Train Random Forest to predict high chronic disease risk.
    Returns: (model, metrics_dict, feature_importance_list)
    """
    # Add target using cleaned (un-normalized) data
    df_cleaned = create_target_variable(df_cleaned)
    target = df_cleaned["high_chronic_disease_risk"]

    # Prepare features from normalized data
    available_features = [f for f in PREDICTION_FEATURES if f in df_normalized.columns]
    X = df_normalized[available_features].values
    y = target.values

    # Split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, random_state=42, stratify=y
    )

    print(f"\nTraining Random Forest on {len(X_train)} samples, testing on {len(X_test)}...")
    print(f"Features: {len(available_features)}")

    # Train
    model = RandomForestClassifier(
        n_estimators=200,
        max_depth=10,
        min_samples_split=5,
        min_samples_leaf=3,
        class_weight="balanced",
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_train, y_train)

    # Evaluate
    y_pred = model.predict(X_test)
    y_proba = model.predict_proba(X_test)[:, 1]

    accuracy = accuracy_score(y_test, y_pred)
    auc = roc_auc_score(y_test, y_proba)
    report = classification_report(y_test, y_pred, output_dict=True)

    print(f"\n--- Model Performance ---")
    print(f"Accuracy: {accuracy:.3f}")
    print(f"AUC-ROC: {auc:.3f}")
    print(classification_report(y_test, y_pred))

    # Feature importance
    importances = model.feature_importances_
    feature_importance = sorted(
        zip(available_features, importances),
        key=lambda x: x[1],
        reverse=True
    )

    print("Top Feature Importance:")
    for feat, imp in feature_importance[:8]:
        print(f"  {feat}: {imp:.4f}")

    # Predict probabilities for ALL counties (for dashboard)
    all_proba = model.predict_proba(X)[:, 1]
    df_normalized["ml_risk_probability"] = all_proba

    metrics = {
        "accuracy": round(accuracy, 4),
        "auc_roc": round(auc, 4),
        "classification_report": {
            k: {kk: round(vv, 4) for kk, vv in v.items()} if isinstance(v, dict) else round(v, 4)
            for k, v in report.items()
        },
        "feature_importance": [
            {"feature": f, "importance": round(imp, 4)}
            for f, imp in feature_importance
        ],
        "train_size": len(X_train),
        "test_size": len(X_test),
    }

    return model, metrics, feature_importance


if __name__ == "__main__":
    from data_pipeline import run_pipeline
    from sdoh_features import add_risk_scores

    cleaned, normalized, scaler, feature_cols = run_pipeline()
    enriched, group_scores = add_risk_scores(normalized)
    model, metrics, importance = train_risk_model(enriched, cleaned)
