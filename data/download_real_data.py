"""
HealthEquityAI — Real Data Downloader
Downloads real SDOH data from public sources:
  1. County Health Rankings (2025) — health outcomes & behaviors
  2. CDC PLACES (2024) — chronic disease estimates
  3. US Census Bureau API (ACS 5-Year) — socioeconomic indicators
"""

import os
import io
import urllib.request
import urllib.error
import csv
import json
import pandas as pd
import numpy as np
import ssl
import sys
import numpy as np
import ssl
import sys

DATA_DIR = os.path.dirname(os.path.abspath(__file__))

# Disable SSL verification for some government sites that may have cert issues
ssl_ctx = ssl.create_default_context()
ssl_ctx.check_hostname = False
ssl_ctx.verify_mode = ssl.CERT_NONE

# ==========================
# County Health Rankings
# ==========================
CHR_URL = "https://www.countyhealthrankings.org/sites/default/files/media/document/analytic_data2025_v3.csv"

def download_chr():
    """Download County Health Rankings 2025 analytic data."""
    cache = os.path.join(DATA_DIR, "chr_raw.csv")
    if os.path.exists(cache):
        print("  [cached] chr_raw.csv")
        return pd.read_csv(cache, low_memory=False)

    print("  Downloading County Health Rankings 2025...")
    try:
        req = urllib.request.Request(CHR_URL, headers={"User-Agent": "HealthEquityAI/1.0"})
        resp = urllib.request.urlopen(req, context=ssl_ctx, timeout=60)
        raw = resp.read().decode("utf-8-sig", errors="replace")
        with open(cache, "w") as f:
            f.write(raw)
        print(f"  ✓ Saved chr_raw.csv ({len(raw)//1024} KB)")
        return pd.read_csv(io.StringIO(raw), low_memory=False)
    except Exception as e:
        print(f"  ✗ Download failed: {e}")
        return None


def process_chr(df):
    """Extract relevant health measures from CHR data."""
    if df is None:
        return None

    # CHR CSV has a header row and a description row; the first row with '000' in the county code is state-level
    # Filter to county-level data (5-digit FIPS codes)
    # Column names vary by year — let's inspect and adapt

    # Print columns to debug
    cols = df.columns.tolist()

    # The CHR CSV typically has columns like: "State FIPS Code", "County FIPS Code", "5-digit FIPS Code"
    # Look for FIPS column
    fips_col = None
    for c in cols:
        cl = str(c).lower()
        if "5-digit fips" in cl or "fipscode" in cl or ("fips" in cl and "5" in cl):
            fips_col = c
            break
        elif cl == "fips":
            fips_col = c
            break

    if fips_col is None:
        # Try to find it based on numeric column with 5-digit values
        for c in cols:
            if "fips" in str(c).lower():
                fips_col = c
                break

    if fips_col is None:
        print(f"  Warning: Could not find FIPS column. Available: {cols[:20]}")
        # Use first column that looks like a FIPS code
        fips_col = cols[0]

    print(f"  Using FIPS column: '{fips_col}'")

    # Try to get state and county name columns
    state_col = None
    name_col = None
    for c in cols:
        cl = str(c).lower()
        if "state" in cl and "abbreviation" in cl:
            state_col = c
        elif cl == "state" or (cl == "state abbreviation"):
            state_col = c
        if "county" in cl and "name" in cl:
            name_col = c
        elif cl == "name":
            name_col = c

    # Map CHR measure columns — look for common patterns
    # CHR CSV uses numeric column indices or specific names; let's scan for them
    measure_map = {}
    search_terms = {
        "diabetes_prevalence": ["diabetes prevalence", "adult diabetes", "diagnosed diabetes"],
        "obesity_rate": ["adult obesity", "% adults with obesity"],
        "smoking_rate": ["adult smoking", "% smokers"],
        "physical_inactivity": ["physical inactivity"],
        "excessive_drinking": ["excessive drinking"],
        "primary_care_rate": ["primary care physicians rate", "primary care", "pcp rate"],
        "mental_health_providers": ["mental health provider", "mental health providers rate"],
        "preventable_hospital_stays": ["preventable hospital stays", "preventable hosp"],
        "uninsured_rate": ["% uninsured", "uninsured"],
        "median_household_income": ["median household income"],
        "food_environment_index": ["food environment index"],
        "access_to_exercise": ["access to exercise", "% with access to exercise"],
        "flu_vaccinations": ["flu vaccinations", "% vaccinated"],
        "mammography_screening": ["mammography screening", "% mammography"],
        "hs_graduation_rate": ["high school graduation", "high school completion"],
        "college_rate": ["some college", "% some college"],
        "children_in_poverty": ["children in poverty", "% children in poverty"],
        "low_birthweight": ["low birthweight", "% low birthweight"],
        "infant_mortality": ["infant mortality"],
    }

    for target, terms in search_terms.items():
        for c in cols:
            cl = str(c).lower()
            for term in terms:
                if term in cl and "ci" not in cl.split(term)[-1][:5] and "numerator" not in cl and "denominator" not in cl:
                    if target not in measure_map:
                        measure_map[target] = c
                    break

    print(f"  Matched {len(measure_map)} measures from CHR data")
    for k, v in list(measure_map.items())[:5]:
        print(f"    {k} -> '{v}'")

    # Build output dataframe
    result = pd.DataFrame()
    result["fips_code"] = df[fips_col].astype(str).str.zfill(5)

    if state_col:
        result["state"] = df[state_col]
    if name_col:
        result["county_name"] = df[name_col]

    for target, source_col in measure_map.items():
        result[target] = pd.to_numeric(df[source_col], errors="coerce")

    # Filter: keep only 5-digit FIPS (county-level), drop state & national rows
    result = result[result["fips_code"].str.len() == 5]
    result = result[~result["fips_code"].str.endswith("000")]  # remove state-level
    result = result.dropna(subset=["fips_code"])

    # Convert percentages (CHR often stores as 0-100 or 0-1, varies by measure)
    # Normalize: if max > 1, it's likely a percentage stored as 0-100
    pct_cols = [c for c in result.columns if c not in ("fips_code", "state", "county_name",
                "median_household_income", "primary_care_rate", "mental_health_providers",
                "preventable_hospital_stays", "food_environment_index", "infant_mortality")]
    for c in pct_cols:
        if c in result.columns:
            max_val = result[c].max()
            if max_val > 1:
                result[c] = result[c] / 100.0

    print(f"  ✓ Processed CHR: {len(result)} counties, {len(result.columns)} columns")
    return result


# ==========================
# CDC PLACES
# ==========================
CDC_URL = "https://data.cdc.gov/api/views/swc5-untb/rows.csv?accessType=DOWNLOAD"

def download_cdc():
    """Download CDC PLACES county-level data."""
    cache = os.path.join(DATA_DIR, "cdc_places_raw.csv")
    if os.path.exists(cache):
        print("  [cached] cdc_places_raw.csv")
        return pd.read_csv(cache, low_memory=False)

    print("  Downloading CDC PLACES 2024 county data...")
    try:
        req = urllib.request.Request(CDC_URL, headers={"User-Agent": "HealthEquityAI/1.0"})
        resp = urllib.request.urlopen(req, context=ssl_ctx, timeout=120)
        raw = resp.read().decode("utf-8-sig", errors="replace")
        with open(cache, "w") as f:
            f.write(raw)
        print(f"  ✓ Saved cdc_places_raw.csv ({len(raw)//(1024*1024)} MB)")
        return pd.read_csv(io.StringIO(raw), low_memory=False)
    except Exception as e:
        print(f"  ✗ CDC download failed: {e}")
        return None


def process_cdc(df):
    """Process CDC PLACES data into county-level measures."""
    if df is None:
        return None

    cols = df.columns.tolist()
    print(f"  CDC columns: {cols[:15]}...")

    # CDC PLACES has one row per measure per location
    # Pivot: each county gets one row with measures as columns

    # Find relevant columns
    loc_col = None
    measure_col = None
    value_col = None
    fips_col_cdc = None

    for c in cols:
        cl = str(c).lower()
        if "locationid" in cl or "countyfips" in cl or ("location" in cl and "id" in cl):
            fips_col_cdc = c
        if "locationname" in cl:
            loc_col = c
        if "measureid" in cl or "short_question_text" in cl:
            measure_col = c
        if "measure" in cl and ("id" not in cl) and ("_" not in cl):
            if measure_col is None:
                measure_col = c
        if cl == "data_value" or cl == "datavalue":
            value_col = c

    # Try alternative column names
    if fips_col_cdc is None:
        for c in cols:
            if "fips" in str(c).lower() or "geoid" in str(c).lower():
                fips_col_cdc = c
                break
    if fips_col_cdc is None:
        # Try LocationID
        for c in cols:
            if "LocationID" in c:
                fips_col_cdc = c
                break

    if measure_col is None:
        for c in cols:
            if "Short_Question_Text" in c or "MeasureId" in c or "Measure" == c:
                measure_col = c
                break

    if value_col is None:
        for c in cols:
            if "Data_Value" in c:
                value_col = c
                break

    print(f"  FIPS: {fips_col_cdc}, Measure: {measure_col}, Value: {value_col}")

    if not all([fips_col_cdc, measure_col, value_col]):
        print(f"  ✗ Could not identify required columns. All columns: {cols}")
        return None

    # Filter to county level only
    if "StateAbbr" in df.columns:
        df = df[df[fips_col_cdc].astype(str).str.len() >= 4]  # counties have 4-5 digit FIPS

    # Filter to measures we care about
    measures_of_interest = {
        # Chronic diseases
        "DIABETES": "cdc_diabetes",
        "OBESITY": "cdc_obesity",
        "HIGHCHOL": "cdc_high_cholesterol",
        "BPHIGH": "cdc_high_blood_pressure",
        "STROKE": "cdc_stroke",
        "CHD": "cdc_coronary_heart_disease",
        "CANCER": "cdc_cancer",
        "COPD": "cdc_copd",
        "KIDNEY": "cdc_kidney_disease",
        "CASTHMA": "cdc_asthma",
        "DEPRESSION": "cdc_depression",
        # Risk behaviors
        "CSMOKING": "cdc_smoking",
        "BINGE": "cdc_binge_drinking",
        "LPA": "cdc_physical_inactivity",
        "SLEEP": "cdc_sleep_less_7hrs",
        # Preventive
        "CHECKUP": "cdc_annual_checkup",
        "DENTAL": "cdc_dental_visit",
        "MAMMOUSE": "cdc_mammography",
        "COLON_SCREEN": "cdc_colorectal_screening",
        # Health outcomes
        "MHLTH": "cdc_poor_mental_health",
        "PHLTH": "cdc_poor_physical_health",
        "GHLTH": "cdc_fair_poor_health",
        "DISABILITY": "cdc_disability",
        # Access
        "ACCESS2": "cdc_no_health_insurance",
    }

    # Check what measure IDs are available
    if "MeasureId" in df.columns:
        measure_id_col = "MeasureId"
    elif "measureid" in [c.lower() for c in df.columns]:
        measure_id_col = [c for c in df.columns if c.lower() == "measureid"][0]
    else:
        # Use short question text
        measure_id_col = measure_col

    available_measures = df[measure_id_col].unique() if measure_id_col in df.columns else []
    print(f"  Available measure IDs (sample): {list(available_measures[:15])}")

    # Filter and pivot
    if measure_id_col in df.columns:
        # Try matching by MeasureId
        matched = {mid: name for mid, name in measures_of_interest.items() if mid in available_measures}
        if len(matched) < 5:
            # Try case-insensitive match or short question text
            for mid, name in measures_of_interest.items():
                for avail in available_measures:
                    if str(avail).upper() == mid.upper():
                        matched[avail] = name
                        break
        print(f"  Matched {len(matched)} CDC measures")

        df_filtered = df[df[measure_id_col].isin(matched.keys())].copy()
        df_filtered["measure_name"] = df_filtered[measure_id_col].map(matched)
    else:
        print("  ✗ No MeasureId column found")
        return None

    # Convert FIPS
    df_filtered["fips_code"] = df_filtered[fips_col_cdc].astype(str).str.zfill(5)
    df_filtered[value_col] = pd.to_numeric(df_filtered[value_col], errors="coerce")

    # Pivot
    pivot = df_filtered.pivot_table(
        index="fips_code",
        columns="measure_name",
        values=value_col,
        aggfunc="mean"
    ).reset_index()

    # Convert percentages to 0-1 scale
    for c in pivot.columns:
        if c != "fips_code":
            maxv = pivot[c].max()
            if maxv > 1:
                pivot[c] = pivot[c] / 100.0

    print(f"  ✓ Processed CDC PLACES: {len(pivot)} counties, {len(pivot.columns)} columns")
    return pivot


# ==========================
# US Census Bureau API
# ==========================
CENSUS_ACS_BASE = "https://api.census.gov/data/2022/acs/acs5"

# ACS 5-Year variables
CENSUS_VARS = {
    "B19013_001E": "median_income",           # Median household income
    "B17001_002E": "poverty_count",           # Population below poverty
    "B17001_001E": "poverty_universe",        # Total for poverty calculation
    "B15003_017E": "hs_diploma",              # HS diploma/equivalent
    "B15003_018E": "ged",                     # GED
    "B15003_022E": "bachelors",               # Bachelor's degree
    "B15003_023E": "masters",                 # Master's degree
    "B15003_024E": "professional",            # Professional degree
    "B15003_025E": "doctorate",               # Doctorate
    "B15003_001E": "edu_total",               # Total population 25+
    "B23025_005E": "unemployed",              # Unemployed
    "B23025_002E": "labor_force",             # In labor force
    "B01003_001E": "total_population",        # Total population
    "B25071_001E": "median_gross_rent_pct",   # Median gross rent as % of income
    "B25003_001E": "housing_total",           # Total housing units occupied
    "B25002_003E": "housing_vacant",          # Vacant housing units
    "B25002_001E": "housing_total_all",       # Total housing units
    "B27001_001E": "health_ins_total",        # Total for health insurance
}


def download_census():
    """Download ACS 5-Year county data via Census API."""
    cache = os.path.join(DATA_DIR, "census_acs_raw.csv")
    if os.path.exists(cache):
        print("  [cached] census_acs_raw.csv")
        return pd.read_csv(cache)

    print("  Downloading Census ACS 5-Year county data...")

    var_list = ",".join(CENSUS_VARS.keys())
    url = f"{CENSUS_ACS_BASE}?get=NAME,{var_list}&for=county:*"

    try:
        req = urllib.request.Request(url, headers={"User-Agent": "HealthEquityAI/1.0"})
        resp = urllib.request.urlopen(req, context=ssl_ctx, timeout=60)
        data = json.loads(resp.read().decode("utf-8"))

        # First row is headers
        headers = data[0]
        rows = data[1:]
        df = pd.DataFrame(rows, columns=headers)

        df.to_csv(cache, index=False)
        print(f"  ✓ Saved census_acs_raw.csv ({len(df)} counties)")
        return df
    except Exception as e:
        print(f"  ✗ Census API download failed: {e}")
        return None


def process_census(df):
    """Process Census ACS data into SDOH features."""
    if df is None:
        return None

    result = pd.DataFrame()

    # Build FIPS code from state + county
    result["fips_code"] = df["state"].astype(str).str.zfill(2) + df["county"].astype(str).str.zfill(3)
    result["county_name"] = df["NAME"].apply(lambda x: str(x).split(",")[0].strip() if "," in str(x) else str(x))
    result["state_name"] = df["NAME"].apply(lambda x: str(x).split(",")[1].strip() if "," in str(x) else "")

    # Convert all numeric
    for old_name, new_name in CENSUS_VARS.items():
        if old_name in df.columns:
            result[new_name] = pd.to_numeric(df[old_name], errors="coerce")

    # Compute derived features
    # Poverty rate
    result["poverty_rate"] = np.where(
        result["poverty_universe"] > 0,
        result["poverty_count"] / result["poverty_universe"],
        np.nan
    )

    # Unemployment rate
    result["unemployment_rate"] = np.where(
        result["labor_force"] > 0,
        result["unemployed"] / result["labor_force"],
        np.nan
    )

    # Education rates (% of 25+ with at least HS / at least Bachelor's)
    hs_plus = result[["hs_diploma", "ged", "bachelors", "masters", "professional", "doctorate"]].sum(axis=1)
    result["hs_graduation_rate"] = np.where(
        result["edu_total"] > 0,
        hs_plus / result["edu_total"],
        np.nan
    )

    college = result[["bachelors", "masters", "professional", "doctorate"]].sum(axis=1)
    result["college_rate"] = np.where(
        result["edu_total"] > 0,
        college / result["edu_total"],
        np.nan
    )

    # Housing vacancy rate
    result["housing_vacancy_rate"] = np.where(
        result["housing_total_all"] > 0,
        result["housing_vacant"] / result["housing_total_all"],
        np.nan
    )

    # Housing cost burden (median gross rent as % of income — already a percentage)
    result["housing_cost_burden"] = result["median_gross_rent_pct"]
    max_burden = result["housing_cost_burden"].max()
    if max_burden > 1:
        result["housing_cost_burden"] = result["housing_cost_burden"] / 100.0

    # Population
    result["population"] = result["total_population"]

    # Keep relevant columns
    keep = [
        "fips_code", "county_name", "state_name", "population",
        "median_income", "poverty_rate", "unemployment_rate",
        "hs_graduation_rate", "college_rate",
        "housing_cost_burden", "housing_vacancy_rate",
    ]
    result = result[[c for c in keep if c in result.columns]]
    result = result.dropna(subset=["fips_code"])

    # Filter out Puerto Rico if desired (FIPS starts with 72)
    result = result[~result["fips_code"].str.startswith("72")]

    print(f"  ✓ Processed Census: {len(result)} counties, {len(result.columns)} columns")
    return result


# ==========================
# State FIPS to abbreviation mapping
# ==========================
STATE_FIPS = {
    "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA",
    "08": "CO", "09": "CT", "10": "DE", "11": "DC", "12": "FL",
    "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN",
    "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME",
    "24": "MD", "25": "MA", "26": "MI", "27": "MN", "28": "MS",
    "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
    "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND",
    "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI",
    "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT",
    "50": "VT", "51": "VA", "53": "WA", "54": "WV", "55": "WI",
    "56": "WY",
}


# ==========================
# County Coordinates (CenPop)
# ==========================
CENPOP_URL = "https://www2.census.gov/geo/docs/reference/cenpop2020/county/CenPop2020_Mean_CO.txt"

def download_county_coords():
    cache = os.path.join(DATA_DIR, "cenpop_coords.csv")
    if os.path.exists(cache):
        print("  [cached] cenpop_coords.csv")
        return pd.read_csv(cache)

    print("  Downloading Census 2020 County Coordinates...")
    try:
        req = urllib.request.Request(CENPOP_URL, headers={"User-Agent": "HealthEquityAI/1.0"})
        resp = urllib.request.urlopen(req, context=ssl_ctx, timeout=60)
        raw = resp.read().decode("utf-8-sig", errors="replace")
        
        # Parse the comma-separated text file
        df = pd.read_csv(io.StringIO(raw))
        
        # We need state fp + county fp as fips_code
        df["fips_code"] = df["STATEFP"].astype(str).str.zfill(2) + df["COUNTYFP"].astype(str).str.zfill(3)
        df = df[["fips_code", "LATITUDE", "LONGITUDE"]]
        
        df.to_csv(cache, index=False)
        print(f"  ✓ Saved cenpop_coords.csv ({len(df)} counties)")
        return df
    except Exception as e:
        print(f"  ✗ County coordinates download failed: {e}")
        return None


def download_all_real_data():
    """Download and process all three real datasets."""
    print("=" * 60)
    print("HealthEquityAI — Real Data Downloader")
    print("=" * 60)

    # 1. County Health Rankings
    print("\n[1/3] County Health Rankings 2025...")
    chr_raw = download_chr()
    chr_data = process_chr(chr_raw)

    # 2. CDC PLACES
    print("\n[2/3] CDC PLACES 2024...")
    cdc_raw = download_cdc()
    cdc_data = process_cdc(cdc_raw)

    # 3. US Census ACS
    print("\n[3/4] US Census ACS 5-Year...")
    census_raw = download_census()
    census_data = process_census(census_raw)

    # 4. County Coordinates
    print("\n[4/4] County Coordinates...")
    coords_data = download_county_coords()

    # Save processed files in the format the pipeline expects
    if chr_data is not None:
        chr_data.to_csv(os.path.join(DATA_DIR, "county_health_rankings.csv"), index=False)
        print(f"\n✓ county_health_rankings.csv: {len(chr_data)} counties")

    if census_data is not None:
        census_data.to_csv(os.path.join(DATA_DIR, "census_data.csv"), index=False)
        print(f"✓ census_data.csv: {len(census_data)} counties")

    if cdc_data is not None:
        cdc_data.to_csv(os.path.join(DATA_DIR, "cdc_data.csv"), index=False)
        print(f"✓ cdc_data.csv: {len(cdc_data)} counties")

    successful = sum(1 for d in [chr_data, census_data, cdc_data, coords_data] if d is not None)
    print(f"\n{'✓' if successful == 4 else '⚠'} Downloaded {successful}/4 datasets")

    return chr_data, census_data, cdc_data, coords_data


if __name__ == "__main__":
    download_all_real_data()
