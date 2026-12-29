# Data Dictionary

## 1. `country_protein_height.csv`
Cross-country snapshot comparing 18 nations across adult stature, child stunting, total protein supply, and protein source composition.

| Column | Type | Unit | Description & Source |
| :--- | :--- | :--- | :--- |
| `country` | string | — | Country name |
| `iso3` | string | — | ISO 3166-1 alpha-3 country code |
| `region` | string | — | Broad geographic region used for filtering and peer benchmarking |
| `income_group` | string | — | World Bank income classification |
| `male_height_cm` | float | cm | Mean adult male height (19-year-old cohort, NCD-RisC 2019) |
| `female_height_cm` | float | cm | Mean adult female height (19-year-old cohort, NCD-RisC 2019) |
| `stunting_under5_pct` | float | % | Share of children under 5 with height-for-age below −2 SD (UNICEF/WHO/WB JME 2018–2022; high-income OECD figures are low-end WHO estimates) |
| `total_protein_g_day` | float | g/capita/day | Total dietary protein supply per capita per day (FAOSTAT Food Balance Sheets, 2021) |
| `cereals_share_pct` | float | % | Share of total protein supply derived from cereals (rice, wheat, maize, millets) |
| `pulses_share_pct` | float | % | Share of total protein supply derived from pulses and legumes |
| `dairy_eggs_share_pct` | float | % | Share of total protein supply derived from milk, dairy products, and eggs |
| `meat_fish_share_pct` | float | % | Share of total protein supply derived from meat, poultry, fish, and seafood |
| `other_share_pct` | float | % | Share of total protein from roots, vegetables, nuts, oilcrops, and fruits (ensures shares sum to 100.0%) |
| `data_notes` | string | — | Reference year and source transparency notes |

### Important Caveat on Protein Supply vs. Intake
FAOSTAT Food Balance Sheets measure **food supply available for consumption** (gross supply at retail/household entry), which is systematically higher than actual **dietary intake** measured by household recall surveys (like NSS/ICMR-NIN). Protein source shares are rounded analytical compositions grounded in FAOSTAT regional and country profiles.

---

## 2. `india_protein_gap.csv`
Long-format table capturing India's internal disparities across residence sector, wealth quintiles, and historical child stunting waves.

| Column | Type | Unit | Description & Source |
| :--- | :--- | :--- | :--- |
| `dimension` | string | — | `sector`, `income_quintile`, or `stunting_trend` |
| `category` | string | — | Subgroup or survey wave label |
| `reference_period` | string | — | Survey wave or aligned reference window |
| `protein_g_day` | float | g/capita/day | Estimated daily protein intake (blank for `stunting_trend` rows) |
| `cereal_share_pct` | float | % | Estimated share of protein from cereals |
| `animal_dairy_share_pct` | float | % | Estimated share of protein from dairy, eggs, meat, and fish |
| `stunting_under5_pct` | float | % | Under-5 stunting prevalence (%) from NFHS reports |
| `source` | string | — | Official survey or combined reference source |
| `is_estimate` | boolean | — | `true` where protein intake/source splits are NSS-pattern estimates aligned to NFHS-5 wealth/sector structure; `false` for directly published NFHS headline stunting rates |
