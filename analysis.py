"""
India Protein Supply & Adult Height Analysis
Loads CSV datasets, runs data quality checks, computes summary KPIs and
Pearson/Spearman correlations, and exports data/summary_metrics.json.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
COUNTRY_CSV = DATA_DIR / "country_protein_height.csv"
INDIA_GAP_CSV = DATA_DIR / "india_protein_gap.csv"
OUTPUT_JSON = DATA_DIR / "summary_metrics.json"


def load_and_validate() -> tuple[pd.DataFrame, pd.DataFrame]:
    countries = pd.read_csv(COUNTRY_CSV)
    india_gap = pd.read_csv(INDIA_GAP_CSV)

    # Check missing values in core numeric columns
    core_cols = [
        "male_height_cm",
        "female_height_cm",
        "stunting_under5_pct",
        "total_protein_g_day",
        "cereals_share_pct",
        "pulses_share_pct",
        "dairy_eggs_share_pct",
        "meat_fish_share_pct",
        "other_share_pct",
    ]
    missing = countries[core_cols].isna().sum().to_dict()
    assert all(v == 0 for v in missing.values()), f"Unexpected missing values: {missing}"

    # Verify protein share composition sums to ~100%
    share_sum = (
        countries["cereals_share_pct"]
        + countries["pulses_share_pct"]
        + countries["dairy_eggs_share_pct"]
        + countries["meat_fish_share_pct"]
        + countries["other_share_pct"]
    )
    max_dev = (share_sum - 100.0).abs().max()
    assert max_dev < 0.2, f"Protein shares deviate from 100% by {max_dev:.2f}"

    # Derived columns aligned with analysis.sql
    countries["animal_dairy_share_pct"] = (
        countries["dairy_eggs_share_pct"] + countries["meat_fish_share_pct"]
    ).round(1)
    countries["animal_dairy_g_day"] = (
        countries["total_protein_g_day"] * countries["animal_dairy_share_pct"] / 100.0
    ).round(1)
    countries["avg_adult_height_cm"] = (
        (countries["male_height_cm"] + countries["female_height_cm"]) / 2.0
    ).round(2)

    countries["male_height_rank"] = countries["male_height_cm"].rank(
        ascending=False, method="min"
    ).astype(int)
    countries["protein_supply_rank"] = countries["total_protein_g_day"].rank(
        ascending=False, method="min"
    ).astype(int)
    countries["animal_dairy_rank"] = countries["animal_dairy_share_pct"].rank(
        ascending=False, method="min"
    ).astype(int)

    def assign_tier(row: pd.Series) -> str:
        if row["cereals_share_pct"] >= 45.0:
            return "Cereal-Heavy"
        if row["animal_dairy_share_pct"] >= 45.0:
            return "Animal/Dairy-Rich"
        return "Balanced Transition"

    countries["protein_tier"] = countries.apply(assign_tier, axis=1)

    return countries, india_gap


def compute_correlations(df: pd.DataFrame) -> dict:
    features = {
        "total_protein_g_day": "Total protein supply (g/day)",
        "animal_dairy_share_pct": "Animal + dairy share (%)",
        "animal_dairy_g_day": "Animal + dairy protein (g/day)",
        "cereals_share_pct": "Cereal protein share (%)",
    }
    out = {}
    for col, label in features.items():
        out[col] = {
            "label": label,
            "pearson_male": round(float(df[col].corr(df["male_height_cm"], method="pearson")), 3),
            "spearman_male": round(float(df[col].corr(df["male_height_cm"], method="spearman")), 3),
            "pearson_female": round(float(df[col].corr(df["female_height_cm"], method="pearson")), 3),
            "spearman_female": round(float(df[col].corr(df["female_height_cm"], method="spearman")), 3),
            "pearson_stunting": round(float(df[col].corr(df["stunting_under5_pct"], method="pearson")), 3),
        }
    return out


def compute_benchmarks(df: pd.DataFrame) -> list[dict]:
    ind = df.loc[df["iso3"] == "IND"].iloc[0]
    groups = [
        ("Global sample (n=18)", df),
        ("South Asia (excl. India)", df[(df["region"] == "South Asia") & (df["iso3"] != "IND")]),
        ("East Asia peers", df[df["region"] == "East Asia"]),
        ("Europe & North America", df[df["region"] == "Europe & North America"]),
    ]
    rows = []
    for name, sub in groups:
        rows.append({
            "group": name,
            "n": int(len(sub)),
            "male_height_cm": round(float(sub["male_height_cm"].mean()), 1),
            "female_height_cm": round(float(sub["female_height_cm"].mean()), 1),
            "india_male_gap_cm": round(float(ind["male_height_cm"] - sub["male_height_cm"].mean()), 1),
            "total_protein_g_day": round(float(sub["total_protein_g_day"].mean()), 1),
            "india_protein_gap_g": round(float(ind["total_protein_g_day"] - sub["total_protein_g_day"].mean()), 1),
            "animal_dairy_share_pct": round(float(sub["animal_dairy_share_pct"].mean()), 1),
            "cereal_share_pct": round(float(sub["cereals_share_pct"].mean()), 1),
            "stunting_under5_pct": round(float(sub["stunting_under5_pct"].mean()), 1),
        })
    return rows


def sanitize_for_json(obj):
    if isinstance(obj, float) and (math.isnan(obj) or math.isinf(obj)):
        return None
    if isinstance(obj, dict):
        return {k: sanitize_for_json(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [sanitize_for_json(v) for v in obj]
    return obj


def main() -> None:
    countries, india_gap = load_and_validate()
    ind = countries.loc[countries["iso3"] == "IND"].iloc[0]
    nld = countries.loc[countries["iso3"] == "NLD"].iloc[0]
    chn = countries.loc[countries["iso3"] == "CHN"].iloc[0]

    correlations = compute_correlations(countries)
    benchmarks = compute_benchmarks(countries)

    tiers_df = (
        countries.groupby("protein_tier", as_index=False)
        .agg(
            country_count=("country", "count"),
            avg_male_height_cm=("male_height_cm", "mean"),
            avg_female_height_cm=("female_height_cm", "mean"),
            avg_protein_g_day=("total_protein_g_day", "mean"),
            avg_cereal_share_pct=("cereals_share_pct", "mean"),
            avg_animal_dairy_pct=("animal_dairy_share_pct", "mean"),
            avg_stunting_pct=("stunting_under5_pct", "mean"),
        )
        .sort_values("avg_male_height_cm", ascending=False)
    )
    tiers = [
        {k: (round(float(v), 1) if isinstance(v, float) else int(v) if k == "country_count" else v) for k, v in row.items()}
        for row in tiers_df.to_dict(orient="records")
    ]

    sector = india_gap[india_gap["dimension"] == "sector"].to_dict(orient="records")
    quintiles = india_gap[india_gap["dimension"] == "income_quintile"].to_dict(orient="records")
    stunting_trend = india_gap[india_gap["dimension"] == "stunting_trend"].to_dict(orient="records")

    q1 = next(r for r in quintiles if r["category"].startswith("Q1"))
    q5 = next(r for r in quintiles if r["category"].startswith("Q5"))
    rural = next(r for r in sector if r["category"] == "Rural")
    urban = next(r for r in sector if r["category"] == "Urban")

    summary = {
        "meta": {
            "sample_size": int(len(countries)),
            "regions": sorted(countries["region"].unique().tolist()),
            "sources": "NCD-RisC (2019), FAOSTAT Food Balance Sheets (2021), UNICEF/WHO/WB JME, NFHS-3/4/5, NSS/ICMR-NIN",
            "note": "Cross-country protein values reflect gross food supply (FAOSTAT), while India quintile/sector intakes are NSS-pattern estimates aligned to NFHS-5.",
        },
        "kpis": {
            "india_male_height_cm": float(ind["male_height_cm"]),
            "india_female_height_cm": float(ind["female_height_cm"]),
            "india_male_height_rank": int(ind["male_height_rank"]),
            "india_total_protein_g": float(ind["total_protein_g_day"]),
            "india_cereal_share_pct": float(ind["cereals_share_pct"]),
            "india_animal_dairy_share_pct": float(ind["animal_dairy_share_pct"]),
            "india_stunting_pct": float(ind["stunting_under5_pct"]),
            "global_avg_male_height_cm": round(float(countries["male_height_cm"].mean()), 1),
            "global_avg_protein_g": round(float(countries["total_protein_g_day"].mean()), 1),
            "global_avg_animal_dairy_pct": round(float(countries["animal_dairy_share_pct"].mean()), 1),
            "netherlands_gap_cm": round(float(nld["male_height_cm"] - ind["male_height_cm"]), 1),
            "china_gap_cm": round(float(chn["male_height_cm"] - ind["male_height_cm"]), 1),
            "china_protein_gap_g": round(float(chn["total_protein_g_day"] - ind["total_protein_g_day"]), 1),
            "q5_to_q1_protein_ratio": round(float(q5["protein_g_day"] / q1["protein_g_day"]), 2),
            "q1_to_q5_stunting_ratio": round(float(q1["stunting_under5_pct"] / q5["stunting_under5_pct"]), 2),
            "urban_minus_rural_protein_g": round(float(urban["protein_g_day"] - rural["protein_g_day"]), 1),
            "rural_excess_stunting_pp": round(float(rural["stunting_under5_pct"] - urban["stunting_under5_pct"]), 1),
        },
        "correlations": correlations,
        "benchmarks": benchmarks,
        "protein_tiers": tiers,
        "india_gap": {
            "sector": sector,
            "income_quintile": quintiles,
            "stunting_trend": stunting_trend,
        },
        "countries": countries.sort_values("male_height_cm", ascending=False).to_dict(orient="records"),
    }

    OUTPUT_JSON.write_text(
        json.dumps(sanitize_for_json(summary), indent=2, allow_nan=False),
        encoding="utf-8",
    )

    print("=== Validation Passed ===")
    print(f"Countries loaded: {len(countries)} | Missing core values: 0 | Share sums within +/-0.2pp")
    print(f"India male height: {ind['male_height_cm']} cm (Rank {int(ind['male_height_rank'])}/{len(countries)})")
    print(f"India protein supply: {ind['total_protein_g_day']} g/day ({ind['cereals_share_pct']}% cereals, {ind['animal_dairy_share_pct']}% animal+dairy)")
    print(f"Pearson r (Male height vs Animal+Dairy g/day): {correlations['animal_dairy_g_day']['pearson_male']}")
    print(f"Pearson r (Male height vs Cereal share %):     {correlations['cereals_share_pct']['pearson_male']}")
    print(f"Exported: {OUTPUT_JSON}")


if __name__ == "__main__":
    main()
