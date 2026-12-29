# India’s Protein Gap & Adult Height: A Data & Business Analysis

**Live Demo:** https://mayankkochar25.github.io/india-protein-height-analysis/  
**Author:** Mayank Kochar  
**Stack:** SQL · Python (Pandas) · Chart.js · HTML/CSS/JS (Zero-build GitHub Pages)

---

## Executive Summary & Problem Statement

India’s average adult male height stands at **166.5 cm** (19-year-old cohort, NCD-RisC 2019)—**17.3 cm shorter** than the Netherlands (183.8 cm) and **9.2 cm shorter** than China (175.7 cm). While genetics play a role at the individual level, population-scale height differences over recent decades track early-childhood nutrition and dietary protein quality closely.

This case study tests a straightforward business/policy question: **Is India’s height and stunting gap primarily a total protein shortage, or a protein-quality and internal equity problem?**

---

## Key Metrics & Data Sources

| Indicator | Source | Reference Period | Notes |
| :--- | :--- | :--- | :--- |
| Adult male & female height (cm) | NCD-RisC | 2019 (19yo cohort) | 18-country global comparison sample |
| Total protein supply & source shares | FAOSTAT Food Balance Sheets | 2021 | Measures gross food supply, not household recall intake |
| Under-5 child stunting (%) | UNICEF/WHO/WB JME, NFHS-3/4/5 | 2005–06 to 2022 | High-income OECD figures are low-end WHO estimates |
| India rural/urban & quintile protein | NSS / ICMR-NIN patterns aligned to NFHS-5 | 2019–21 | Explicitly flagged as estimates in `data/data_dictionary.md` |

**Limitations:** Cross-country correlations are observational, not causal proofs. FAOSTAT supply figures sit systematically higher than actual dietary intake because of retail and household waste. Sanitation (WASH), maternal health, and infectious disease burden also interact strongly with protein absorption and child stunting.

---

## Analytical Approach

1. **Data Modeling (`data/`)**: Two tidy CSVs (`country_protein_height.csv` for 18 countries and `india_protein_gap.csv` for sector/quintile/trend views) documented in `data/data_dictionary.md`.
2. **SQL Analysis (`analysis.sql`)**: Interview-ready CTEs, `RANK()` window functions, `CASE`-based protein-quality tiering, and ratio queries benchmarking India against global, South Asian, and East Asian peers.
3. **Python Verification (`analysis.py`)**: Loads both CSVs in Pandas, asserts zero missing core values and share sums within ±0.2 percentage points, calculates Pearson and Spearman correlations, and exports `data/summary_metrics.json`—the single source of truth consumed by the interactive web report.

---

## Key Findings

- **India ranks 15th of 18** in average adult male height (**166.5 cm**) and reports **67.8 g/capita/day** of gross protein supply—below China (**109.8 g/day**) and the Netherlands (**108.4 g/day**).
- **Diet composition tracks stature more sharply than calories alone:**
  - Cereal protein share vs. male height: **Pearson r = −0.90**
  - Animal + dairy protein supply (g/day) vs. male height: **Pearson r = +0.87**
  - India derives **54.2%** of its protein from cereals and only **22.2%** from dairy, eggs, meat, and fish combined.
- **Internal wealth and rural–urban gaps compound the national average:**
  - Richest quintile (Q5) households consume an estimated **1.56×** the daily protein of the poorest (Q1), while Q1 faces **2.02×** the under-5 stunting burden (**46.3%** vs. **22.9%**).
  - Rural stunting (**37.3%**) exceeds urban stunting (**30.1%**) by **7.2 percentage points**.
  - Progress on stunting has decelerated: India dropped **9.6 pp** between NFHS-3 (2005–06: **48.0%**) and NFHS-4 (2015–16: **38.4%**), but only **2.9 pp** between NFHS-4 and NFHS-5 (2019–21: **35.5%**).

---

## 3 Actionable Policy Recommendations

1. **Diversify the Public Distribution System (PDS) beyond rice and wheat.**  
   Pilot subsidized pulses (dal), fortified edible oil, and state-level milk or egg vouchers for Q1–Q2 households to lower the effective price per gram of complete, lysine-rich protein.
2. **Standardize eggs and fortified milk in school and Anganwadi meals.**  
   Leverage existing PM POSHAN and ICDS distribution networks to guarantee 3–5 eggs per week (or fortified dairy/soy equivalents) during the critical early-childhood growth window.
3. **Target high-stunting rural districts with combined protein + WASH packages.**  
   Because rural stunting remains 7.2 pp above urban rates, bundling maternal protein supplementation with sanitation and clean-water interventions delivers higher marginal height gains than uniform national calorie subsidies.

---

## Running Locally

```bash
python analysis.py
python -m http.server 8000
# Open http://localhost:8000
```
