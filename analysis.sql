-- =============================================================================
-- India Protein Supply & Adult Height Analysis
-- Author: Mayank Kochar
-- Dialect: Standard SQL (PostgreSQL / DuckDB / SQLite compatible CTEs)
-- Tables:
--   country_protein_height (data/country_protein_height.csv)
--   india_protein_gap      (data/india_protein_gap.csv)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Country Rankings: Adult Height, Total Protein & Animal/Dairy Share
--    Uses CTEs and window functions to rank all 18 countries side by side.
-- -----------------------------------------------------------------------------
WITH enriched_countries AS (
    SELECT
        country,
        iso3,
        region,
        income_group,
        male_height_cm,
        female_height_cm,
        ROUND((male_height_cm + female_height_cm) / 2.0, 2) AS avg_adult_height_cm,
        stunting_under5_pct,
        total_protein_g_day,
        cereals_share_pct,
        pulses_share_pct,
        ROUND(dairy_eggs_share_pct + meat_fish_share_pct, 1) AS animal_dairy_share_pct,
        ROUND(total_protein_g_day * (dairy_eggs_share_pct + meat_fish_share_pct) / 100.0, 1) AS animal_dairy_g_day
    FROM country_protein_height
),
ranked_countries AS (
    SELECT
        *,
        RANK() OVER (ORDER BY male_height_cm DESC) AS male_height_rank,
        RANK() OVER (ORDER BY total_protein_g_day DESC) AS protein_supply_rank,
        RANK() OVER (ORDER BY animal_dairy_share_pct DESC) AS animal_dairy_rank
    FROM enriched_countries
)
SELECT
    country,
    region,
    male_height_cm,
    male_height_rank,
    total_protein_g_day,
    protein_supply_rank,
    animal_dairy_share_pct,
    animal_dairy_g_day,
    animal_dairy_rank,
    stunting_under5_pct
FROM ranked_countries
ORDER BY male_height_rank ASC;


-- -----------------------------------------------------------------------------
-- 2. Height Comparison Across Protein-Quality Tiers
--    Classifies countries by cereal dependency and animal+dairy share.
-- -----------------------------------------------------------------------------
WITH diet_tiers AS (
    SELECT
        country,
        male_height_cm,
        female_height_cm,
        stunting_under5_pct,
        total_protein_g_day,
        cereals_share_pct,
        (dairy_eggs_share_pct + meat_fish_share_pct) AS animal_dairy_share_pct,
        CASE
            WHEN cereals_share_pct >= 45.0 THEN 'Cereal-Heavy (>=45% cereal protein)'
            WHEN (dairy_eggs_share_pct + meat_fish_share_pct) >= 45.0 THEN 'Animal/Dairy-Rich (>=45% animal+dairy)'
            ELSE 'Balanced Transition'
        END AS protein_tier
    FROM country_protein_height
)
SELECT
    protein_tier,
    COUNT(*) AS country_count,
    ROUND(AVG(male_height_cm), 1) AS avg_male_height_cm,
    ROUND(AVG(female_height_cm), 1) AS avg_female_height_cm,
    ROUND(AVG(total_protein_g_day), 1) AS avg_protein_g_day,
    ROUND(AVG(cereals_share_pct), 1) AS avg_cereal_share_pct,
    ROUND(AVG(animal_dairy_share_pct), 1) AS avg_animal_dairy_pct,
    ROUND(AVG(stunting_under5_pct), 1) AS avg_stunting_pct
FROM diet_tiers
GROUP BY protein_tier
ORDER BY avg_male_height_cm DESC;


-- -----------------------------------------------------------------------------
-- 3. India Benchmarked Against Global, South Asian & East Asian Peers
-- -----------------------------------------------------------------------------
WITH india_baseline AS (
    SELECT
        male_height_cm AS ind_male_ht,
        female_height_cm AS ind_female_ht,
        total_protein_g_day AS ind_protein,
        cereals_share_pct AS ind_cereal_pct,
        (dairy_eggs_share_pct + meat_fish_share_pct) AS ind_animal_dairy_pct,
        stunting_under5_pct AS ind_stunting
    FROM country_protein_height
    WHERE iso3 = 'IND'
),
peer_groups AS (
    SELECT 'Global Sample (n=18)' AS benchmark_group,
           AVG(male_height_cm) AS avg_male_ht,
           AVG(female_height_cm) AS avg_female_ht,
           AVG(total_protein_g_day) AS avg_protein,
           AVG(cereals_share_pct) AS avg_cereal_pct,
           AVG(dairy_eggs_share_pct + meat_fish_share_pct) AS avg_animal_dairy_pct,
           AVG(stunting_under5_pct) AS avg_stunting
    FROM country_protein_height
    UNION ALL
    SELECT 'South Asia (excl. India)',
           AVG(male_height_cm),
           AVG(female_height_cm),
           AVG(total_protein_g_day),
           AVG(cereals_share_pct),
           AVG(dairy_eggs_share_pct + meat_fish_share_pct),
           AVG(stunting_under5_pct)
    FROM country_protein_height
    WHERE region = 'South Asia' AND iso3 <> 'IND'
    UNION ALL
    SELECT 'East Asia Peers',
           AVG(male_height_cm),
           AVG(female_height_cm),
           AVG(total_protein_g_day),
           AVG(cereals_share_pct),
           AVG(dairy_eggs_share_pct + meat_fish_share_pct),
           AVG(stunting_under5_pct)
    FROM country_protein_height
    WHERE region = 'East Asia'
)
SELECT
    p.benchmark_group,
    ROUND(p.avg_male_ht, 1) AS peer_male_ht_cm,
    ROUND(i.ind_male_ht - p.avg_male_ht, 1) AS india_male_ht_gap_cm,
    ROUND(p.avg_protein, 1) AS peer_protein_g_day,
    ROUND(i.ind_protein - p.avg_protein, 1) AS india_protein_gap_g,
    ROUND(p.avg_animal_dairy_pct, 1) AS peer_animal_dairy_pct,
    ROUND(i.ind_animal_dairy_pct - p.avg_animal_dairy_pct, 1) AS india_animal_dairy_gap_pp,
    ROUND(p.avg_stunting, 1) AS peer_stunting_pct,
    ROUND(i.ind_stunting - p.avg_stunting, 1) AS india_stunting_gap_pp
FROM peer_groups p
CROSS JOIN india_baseline i;


-- -----------------------------------------------------------------------------
-- 4. India Internal Equity Gaps: Rural vs. Urban & Wealth Quintiles
-- -----------------------------------------------------------------------------
WITH sector_gap AS (
    SELECT
        MAX(CASE WHEN category = 'Urban' THEN protein_g_day END) AS urban_protein,
        MAX(CASE WHEN category = 'Rural' THEN protein_g_day END) AS rural_protein,
        MAX(CASE WHEN category = 'Rural' THEN cereal_share_pct END) AS rural_cereal_pct,
        MAX(CASE WHEN category = 'Urban' THEN cereal_share_pct END) AS urban_cereal_pct,
        MAX(CASE WHEN category = 'Rural' THEN stunting_under5_pct END) AS rural_stunting,
        MAX(CASE WHEN category = 'Urban' THEN stunting_under5_pct END) AS urban_stunting
    FROM india_protein_gap
    WHERE dimension = 'sector'
),
quintile_gap AS (
    SELECT
        MAX(CASE WHEN category LIKE 'Q5%' THEN protein_g_day END) AS q5_protein,
        MAX(CASE WHEN category LIKE 'Q1%' THEN protein_g_day END) AS q1_protein,
        MAX(CASE WHEN category LIKE 'Q1%' THEN stunting_under5_pct END) AS q1_stunting,
        MAX(CASE WHEN category LIKE 'Q5%' THEN stunting_under5_pct END) AS q5_stunting
    FROM india_protein_gap
    WHERE dimension = 'income_quintile'
)
SELECT
    ROUND(s.urban_protein - s.rural_protein, 1) AS urban_minus_rural_protein_g,
    ROUND(s.rural_cereal_pct - s.urban_cereal_pct, 1) AS rural_excess_cereal_pp,
    ROUND(s.rural_stunting - s.urban_stunting, 1) AS rural_excess_stunting_pp,
    ROUND(q.q5_protein - q.q1_protein, 1) AS q5_minus_q1_protein_g,
    ROUND(q.q5_protein / NULLIF(q.q1_protein, 0), 2) AS q5_to_q1_protein_ratio,
    ROUND(q.q1_stunting - q.q5_stunting, 1) AS q1_excess_stunting_pp,
    ROUND(q.q1_stunting / NULLIF(q.q5_stunting, 0), 2) AS q1_to_q5_stunting_ratio
FROM sector_gap s
CROSS JOIN quintile_gap q;
