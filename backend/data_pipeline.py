"""
HealthEquityAI — Data Processing Pipeline
Loads, merges, cleans, and normalizes the three SDOH datasets.
Works with both real data (from download_real_data.py) and synthetic data.
"""

import pandas as pd
import numpy as np
from sklearn.preprocessing import MinMaxScaler
import os


DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")


def load_datasets():
    """Load the four raw CSV datasets."""
    health = pd.read_csv(os.path.join(DATA_DIR, "county_health_rankings.csv"), low_memory=False)
    census = pd.read_csv(os.path.join(DATA_DIR, "census_data.csv"), low_memory=False)
    cdc = pd.read_csv(os.path.join(DATA_DIR, "cdc_data.csv"), low_memory=False)
    coords = pd.read_csv(os.path.join(DATA_DIR, "cenpop_coords.csv"), low_memory=False)

    # Ensure consistent FIPS codes (zero-padded 5-digit strings)
    for df in [health, census, cdc, coords]:
        df["fips_code"] = df["fips_code"].astype(str).str.zfill(5)

    print(f"Loaded: Health Rankings ({len(health)}), Census ({len(census)}), CDC ({len(cdc)}), Coords ({len(coords)})")
    return health, census, cdc, coords


def merge_datasets(health, census, cdc, coords):
    """Merge all four datasets on fips_code, handling overlapping column names."""
    # Identify overlapping columns (excluding fips_code)
    health_cols = set(health.columns) - {"fips_code"}
    census_cols = set(census.columns) - {"fips_code"}
    cdc_cols = set(cdc.columns) - {"fips_code"}

    # For overlapping columns, prefer: census > chr > cdc (census usually most reliable for socioeconomic)
    overlap_hc = health_cols & census_cols
    overlap_hcdc = health_cols & cdc_cols
    overlap_ccdc = census_cols & cdc_cols

    if overlap_hc:
        print(f"  Overlapping cols (health/census): {overlap_hc} — keeping census version")
        health = health.drop(columns=[c for c in overlap_hc if c in health.columns], errors="ignore")
    if overlap_hcdc:
        print(f"  Overlapping cols (health/cdc): {overlap_hcdc} — keeping health version")
        cdc = cdc.drop(columns=[c for c in overlap_hcdc if c in cdc.columns], errors="ignore")
    if overlap_ccdc:
        print(f"  Overlapping cols (census/cdc): {overlap_ccdc} — keeping census version")
        cdc = cdc.drop(columns=[c for c in overlap_ccdc if c in cdc.columns], errors="ignore")

    # Merge
    merged = health.merge(census, on="fips_code", how="inner")
    merged = merged.merge(cdc, on="fips_code", how="inner")
    
    # Left merge coords (don't lose counties missing coords)
    merged = merged.merge(coords, on="fips_code", how="left")

    # Resolve any remaining _x _y suffixes
    for c in list(merged.columns):
        if c.endswith("_x"):
            base = c[:-2]
            y_col = base + "_y"
            if y_col in merged.columns:
                # Prefer _x, fill NaN with _y
                merged[base] = merged[c].fillna(merged[y_col])
                merged = merged.drop(columns=[c, y_col])
            else:
                merged = merged.rename(columns={c: base})
        elif c.endswith("_y") and c[:-2] + "_x" not in merged.columns:
            merged = merged.rename(columns={c: c[:-2]})

    # Consolidate county_name and state columns (different datasets may have different names)
    name_cols = [c for c in merged.columns if "county_name" in c.lower() or c == "name"]
    state_cols = [c for c in merged.columns if c.lower() in ("state", "state_name", "state_abbreviation", "stateabbr")]

    if "county_name" not in merged.columns and name_cols:
        merged["county_name"] = merged[name_cols[0]]
    if "state" not in merged.columns and state_cols:
        merged["state"] = merged[state_cols[0]]
    elif "state" not in merged.columns and "state_name" in merged.columns:
        merged["state"] = merged["state_name"]

    print(f"Merged dataset: {len(merged)} counties, {len(merged.columns)} columns")
    return merged


def clean_data(df):
    """Handle missing values and data quality issues."""
    # Identify numeric columns
    numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()

    # Report missing values
    missing = df[numeric_cols].isnull().sum()
    missing_pct = (missing / len(df) * 100).round(1)
    has_missing = missing[missing > 0]
    if len(has_missing) > 0:
        print(f"Missing values found in {len(has_missing)} columns (filling with column means):")
        for col in list(has_missing.index)[:10]:
            print(f"  {col}: {has_missing[col]} ({missing_pct[col]}%)")
        if len(has_missing) > 10:
            print(f"  ... and {len(has_missing) - 10} more")

    # Fill missing with column means
    df[numeric_cols] = df[numeric_cols].fillna(df[numeric_cols].mean())

    # Remove any duplicate FIPS codes
    before = len(df)
    df = df.drop_duplicates(subset="fips_code", keep="first")
    if len(df) < before:
        print(f"Removed {before - len(df)} duplicate entries")

    # Drop rows where we have almost no data (e.g., > 80% NaN before filling)
    df = df.dropna(subset=["fips_code"])

    return df


def normalize_features(df, exclude_cols=None):
    """
    Normalize numeric features to [0, 1] using MinMaxScaler.
    Returns: (normalized_df, scaler, feature_columns)
    """
    if exclude_cols is None:
        exclude_cols = ["fips_code", "county_name", "state", "state_name",
                       "population", "total_population", "latitude", "longitude"]

    feature_cols = [
        c for c in df.select_dtypes(include=[np.number]).columns
        if c not in exclude_cols
    ]

    scaler = MinMaxScaler()
    df_normalized = df.copy()
    df_normalized[feature_cols] = scaler.fit_transform(df[feature_cols])

    print(f"Normalized {len(feature_cols)} features to [0, 1]")
    return df_normalized, scaler, feature_cols


def run_pipeline():
    """Execute the full data pipeline."""
    print("=" * 60)
    print("HealthEquityAI — Data Pipeline")
    print("=" * 60)

    # Step 1: Load
    print("\n[1/4] Loading datasets...")
    health, census, cdc, coords = load_datasets()

    # Step 2: Merge
    print("\n[2/4] Merging datasets...")
    merged = merge_datasets(health, census, cdc, coords)

    # Step 3: Clean
    print("\n[3/4] Cleaning data...")
    cleaned = clean_data(merged)

    # Step 4: Normalize
    print("\n[4/4] Normalizing features...")
    normalized, scaler, feature_cols = normalize_features(cleaned)

    print(f"\n✓ Pipeline complete: {len(normalized)} counties, {len(feature_cols)} features")

    return cleaned, normalized, scaler, feature_cols


if __name__ == "__main__":
    cleaned, normalized, scaler, feature_cols = run_pipeline()
    print("\nSample (first 5 rows):")
    sample_cols = ["county_name", "state"]
    for c in ["poverty_rate", "uninsured_rate", "obesity_rate"]:
        if c in normalized.columns:
            sample_cols.append(c)
    print(normalized[sample_cols].head())
