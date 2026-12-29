/* ============================================================================
   India Protein & Adult Height Analysis — Interactive App Logic
   Reads data/summary_metrics.json (exported by analysis.py)
   ============================================================================ */

const COLORS = {
  india: "#B55233",
  indiaBorder: "#8E3E25",
  benchmark: "#264D3E",
  peer: "#737A75",
  cereal: "#C9C0AF",
  pulses: "#7F9176",
  dairy: "#264D3E",
  meat: "#B55233",
  other: "#DFDBD2",
  grid: "#E4E0D7",
  ink: "#1F2421",
  muted: "#525853",
};

const SQL_SNIPPETS = [
  {
    title: "1. Country rankings by height, protein & animal+dairy share",
    code: `WITH enriched AS (
    SELECT country, region, male_height_cm, total_protein_g_day,
           ROUND(dairy_eggs_share_pct + meat_fish_share_pct, 1) AS animal_dairy_share_pct
    FROM country_protein_height
)
SELECT country, male_height_cm,
       RANK() OVER (ORDER BY male_height_cm DESC) AS height_rank,
       total_protein_g_day,
       RANK() OVER (ORDER BY animal_dairy_share_pct DESC) AS animal_dairy_rank
FROM enriched
ORDER BY height_rank ASC;`
  },
  {
    title: "2. Height comparison across protein-quality tiers",
    code: `WITH diet_tiers AS (
    SELECT country, male_height_cm, stunting_under5_pct,
           CASE
               WHEN cereals_share_pct >= 45.0 THEN 'Cereal-Heavy'
               WHEN (dairy_eggs_share_pct + meat_fish_share_pct) >= 45.0 THEN 'Animal/Dairy-Rich'
               ELSE 'Balanced Transition'
           END AS protein_tier
    FROM country_protein_height
)
SELECT protein_tier, COUNT(*) AS n,
       ROUND(AVG(male_height_cm), 1) AS avg_male_cm,
       ROUND(AVG(stunting_under5_pct), 1) AS avg_stunting_pct
FROM diet_tiers
GROUP BY protein_tier
ORDER BY avg_male_cm DESC;`
  },
  {
    title: "3. India wealth-quintile protein & stunting ratios",
    code: `SELECT
    ROUND(MAX(CASE WHEN category LIKE 'Q5%' THEN protein_g_day END) /
          MAX(CASE WHEN category LIKE 'Q1%' THEN protein_g_day END), 2) AS q5_to_q1_protein_ratio,
    ROUND(MAX(CASE WHEN category LIKE 'Q1%' THEN stunting_under5_pct END) /
          MAX(CASE WHEN category LIKE 'Q5%' THEN stunting_under5_pct END), 2) AS q1_to_q5_stunting_ratio
FROM india_protein_gap
WHERE dimension = 'income_quintile';`
  }
];

let APP_DATA = null;
let scatterChart = null;
let mixChart = null;
let quintileChart = null;
let stuntingChart = null;

const state = {
  xMetric: "animal_dairy_share_pct",
  yMetric: "male_height_cm",
  region: "ALL",
  preset: "global",
  sortCol: "male_height_cm",
  sortDir: "desc",
  search: "",
};

const X_LABELS = {
  animal_dairy_share_pct: "Animal + dairy protein share (%)",
  total_protein_g_day: "Total protein supply (g/capita/day)",
  cereals_share_pct: "Cereal protein share (%)",
};

function pearson(xs, ys) {
  const n = xs.length;
  if (n < 2) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const den = Math.sqrt(dx * dy);
  return den === 0 ? 0 : num / den;
}

function spearman(xs, ys) {
  const rank = (arr) => {
    const sorted = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
    const out = new Array(arr.length);
    for (let i = 0; i < sorted.length; i++) out[sorted[i].i] = i + 1;
    return out;
  };
  return pearson(rank(xs), rank(ys));
}

function populateKPIs(data) {
  const k = data.kpis;
  document.getElementById("hero-gap-figure").textContent = `−${k.netherlands_gap_cm.toFixed(1)} cm`;
  document.getElementById("kpi-india-height").textContent = `${k.india_male_height_cm.toFixed(1)} cm`;
  document.getElementById("kpi-india-rank").textContent = `Rank ${k.india_male_height_rank} of ${data.meta.sample_size} countries`;
  document.getElementById("kpi-india-protein").textContent = `${k.india_total_protein_g.toFixed(1)} g`;
  document.getElementById("kpi-protein-vs-global").textContent = `vs. ${k.global_avg_protein_g.toFixed(1)} g global avg.`;
  document.getElementById("kpi-cereal-share").textContent = `${k.india_cereal_share_pct.toFixed(1)}%`;
  document.getElementById("kpi-animal-share").textContent = `vs. ${k.india_animal_dairy_share_pct.toFixed(1)}% animal & dairy`;
  document.getElementById("kpi-stunting").textContent = `${k.india_stunting_pct.toFixed(1)}%`;
  document.getElementById("kpi-stunting-gap").textContent = `Q1/Q5 ratio: ${k.q1_to_q5_stunting_ratio.toFixed(2)}×`;

  document.getElementById("callout-urban-gap").textContent = `${k.urban_minus_rural_protein_g.toFixed(1)} g/day`;
  document.getElementById("callout-rural-stunting").textContent = `${k.rural_excess_stunting_pp.toFixed(1)} pp`;
  document.getElementById("callout-q-protein").textContent = `${k.q5_to_q1_protein_ratio.toFixed(2)}×`;
  document.getElementById("callout-q-stunting").textContent = `${k.q1_to_q5_stunting_ratio.toFixed(2)}×`;
}

function populateRegionFilter(regions) {
  const sel = document.getElementById("region-filter");
  regions.forEach((r) => {
    const opt = document.createElement("option");
    opt.value = r;
    opt.textContent = r;
    sel.appendChild(opt);
  });
}

function renderScatter() {
  const filtered = APP_DATA.countries.filter((c) => state.region === "ALL" || c.region === state.region);
  const xs = filtered.map((c) => c[state.xMetric]);
  const ys = filtered.map((c) => c[state.yMetric]);
  const r = pearson(xs, ys);
  const rho = spearman(xs, ys);

  document.getElementById("corr-readout").innerHTML =
    r === null
      ? "Need ≥2 countries for correlation"
      : `Pearson r: <strong>${r.toFixed(2)}</strong> &nbsp;|&nbsp; Spearman ρ: <strong>${rho.toFixed(2)}</strong>`;

  const sexLabel = state.yMetric === "male_height_cm" ? "adult male height" : "adult female height";
  document.getElementById("scatter-title").textContent = `${X_LABELS[state.xMetric]} vs. average ${sexLabel}`;

  const peers = filtered.filter((c) => c.iso3 !== "IND");
  const india = filtered.filter((c) => c.iso3 === "IND");

  const ds = [
    {
      label: "Peer countries",
      data: peers.map((c) => ({ x: c[state.xMetric], y: c[state.yMetric], raw: c })),
      backgroundColor: "rgba(115, 122, 117, 0.72)",
      borderColor: COLORS.ink,
      borderWidth: 1,
      pointRadius: 7,
      pointHoverRadius: 9,
    },
    {
      label: "India",
      data: india.map((c) => ({ x: c[state.xMetric], y: c[state.yMetric], raw: c })),
      backgroundColor: COLORS.india,
      borderColor: COLORS.indiaBorder,
      borderWidth: 2,
      pointRadius: 10,
      pointHoverRadius: 12,
    },
  ];

  const cfg = {
    type: "scatter",
    data: { datasets: ds },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 250 },
      plugins: {
        legend: {
          position: "top",
          align: "end",
          labels: { boxWidth: 10, usePointStyle: true, color: COLORS.ink, font: { family: "Source Sans 3", size: 12 } },
        },
        tooltip: {
          backgroundColor: COLORS.ink,
          titleFont: { family: "Newsreader", size: 14 },
          bodyFont: { family: "IBM Plex Mono", size: 11.5 },
          padding: 12,
          callbacks: {
            title: (items) => items[0].raw.raw.country,
            label: (item) => {
              const c = item.raw.raw;
              return [
                `Male: ${c.male_height_cm} cm | Female: ${c.female_height_cm} cm`,
                `Protein: ${c.total_protein_g_day} g/day`,
                `Cereals: ${c.cereals_share_pct}% | Animal+Dairy: ${c.animal_dairy_share_pct}%`,
                `Under-5 stunting: ${c.stunting_under5_pct}%`,
              ];
            },
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: X_LABELS[state.xMetric], color: COLORS.muted, font: { family: "Source Sans 3", size: 12 } },
          grid: { color: COLORS.grid },
          ticks: { color: COLORS.muted, font: { family: "IBM Plex Mono", size: 11 } },
        },
        y: {
          title: { display: true, text: `Average ${sexLabel} (cm)`, color: COLORS.muted, font: { family: "Source Sans 3", size: 12 } },
          grid: { color: COLORS.grid },
          ticks: { color: COLORS.muted, font: { family: "IBM Plex Mono", size: 11 } },
        },
      },
    },
  };

  if (scatterChart) scatterChart.destroy();
  scatterChart = new Chart(document.getElementById("scatterChart"), cfg);
}

function getPresetCountries(preset) {
  const all = APP_DATA.countries;
  let subset;
  if (preset === "south_asia") {
    subset = all.filter((c) => c.region === "South Asia");
  } else if (preset === "east_asia") {
    subset = all.filter((c) => c.region === "East Asia" || c.iso3 === "IND");
  } else if (preset === "top_tall") {
    subset = [...all.slice(0, 5), all.find((c) => c.iso3 === "IND")];
  } else {
    const keep = new Set(["IND", "NLD", "USA", "CHN", "JPN", "BRA", "BGD", "PAK", "NGA", "ETH"]);
    subset = all.filter((c) => keep.has(c.iso3));
  }
  return subset.sort((a, b) => b.cereals_share_pct - a.cereals_share_pct);
}

function renderMixChart() {
  const rows = getPresetCountries(state.preset);
  const labels = rows.map((c) => (c.iso3 === "IND" ? "India ★" : c.country));

  const cfg = {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Cereals", data: rows.map((c) => c.cereals_share_pct), backgroundColor: COLORS.cereal },
        { label: "Pulses / legumes", data: rows.map((c) => c.pulses_share_pct), backgroundColor: COLORS.pulses },
        { label: "Dairy & eggs", data: rows.map((c) => c.dairy_eggs_share_pct), backgroundColor: COLORS.dairy },
        { label: "Meat & fish", data: rows.map((c) => c.meat_fish_share_pct), backgroundColor: COLORS.meat },
        { label: "Other", data: rows.map((c) => c.other_share_pct), backgroundColor: COLORS.other },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "top",
          align: "end",
          labels: { boxWidth: 11, color: COLORS.ink, font: { family: "Source Sans 3", size: 12 } },
        },
        tooltip: {
          backgroundColor: COLORS.ink,
          bodyFont: { family: "IBM Plex Mono", size: 11.5 },
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.raw.toFixed(1)}%`,
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          max: 100,
          grid: { color: COLORS.grid },
          ticks: {
            color: COLORS.muted,
            font: { family: "IBM Plex Mono", size: 11 },
            callback: (v) => `${v}%`,
          },
        },
        y: {
          stacked: true,
          grid: { display: false },
          ticks: { color: COLORS.ink, font: { family: "Source Sans 3", size: 12 } },
        },
      },
    },
  };

  if (mixChart) mixChart.destroy();
  mixChart = new Chart(document.getElementById("mixChart"), cfg);
}

function renderIndiaDeepDive() {
  const qRows = APP_DATA.india_gap.income_quintile;
  if (quintileChart) quintileChart.destroy();
  quintileChart = new Chart(document.getElementById("quintileChart"), {
    data: {
      labels: qRows.map((r) => r.category.replace(" ", "\n")),
      datasets: [
        {
          type: "bar",
          label: "Protein intake (g/day)",
          data: qRows.map((r) => r.protein_g_day),
          backgroundColor: COLORS.benchmark,
          yAxisID: "y",
          order: 2,
        },
        {
          type: "line",
          label: "Under-5 stunting (%)",
          data: qRows.map((r) => r.stunting_under5_pct),
          borderColor: COLORS.india,
          backgroundColor: COLORS.india,
          borderWidth: 2.5,
          pointRadius: 5,
          yAxisID: "y1",
          order: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "top",
          align: "end",
          labels: { boxWidth: 10, color: COLORS.ink, font: { family: "Source Sans 3", size: 12 } },
        },
        tooltip: {
          backgroundColor: COLORS.ink,
          bodyFont: { family: "IBM Plex Mono", size: 11.5 },
        },
      },
      scales: {
        y: {
          position: "left",
          title: { display: true, text: "g/day", color: COLORS.muted, font: { size: 11 } },
          grid: { color: COLORS.grid },
          ticks: { color: COLORS.muted, font: { family: "IBM Plex Mono", size: 11 } },
        },
        y1: {
          position: "right",
          title: { display: true, text: "Stunting %", color: COLORS.india, font: { size: 11 } },
          grid: { drawOnChartArea: false },
          ticks: { color: COLORS.india, font: { family: "IBM Plex Mono", size: 11 }, callback: (v) => `${v}%` },
        },
        x: {
          grid: { display: false },
          ticks: { color: COLORS.ink, font: { family: "Source Sans 3", size: 11 } },
        },
      },
    },
  });

  const tRows = APP_DATA.india_gap.stunting_trend;
  if (stuntingChart) stuntingChart.destroy();
  stuntingChart = new Chart(document.getElementById("stuntingChart"), {
    type: "line",
    data: {
      labels: tRows.map((r) => r.category),
      datasets: [
        {
          label: "Under-5 stunting (%)",
          data: tRows.map((r) => r.stunting_under5_pct),
          borderColor: COLORS.india,
          backgroundColor: "rgba(181, 82, 51, 0.12)",
          fill: true,
          borderWidth: 2.5,
          pointRadius: 6,
          pointBackgroundColor: COLORS.india,
          tension: 0.15,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: COLORS.ink,
          bodyFont: { family: "IBM Plex Mono", size: 12 },
          callbacks: { label: (ctx) => `${ctx.raw.toFixed(1)}% of children under 5` },
        },
      },
      scales: {
        y: {
          min: 25,
          max: 55,
          grid: { color: COLORS.grid },
          ticks: { color: COLORS.muted, font: { family: "IBM Plex Mono", size: 11 }, callback: (v) => `${v}%` },
        },
        x: {
          grid: { display: false },
          ticks: { color: COLORS.ink, font: { family: "Source Sans 3", size: 12 } },
        },
      },
    },
  });
}

function renderSQLBlocks() {
  const container = document.getElementById("sql-blocks");
  container.innerHTML = SQL_SNIPPETS.map(
    (s, idx) => `
      <div class="sql-card">
        <div class="sql-card-head">
          <span>${s.title}</span>
          <button type="button" class="copy-btn" data-sql-idx="${idx}">Copy SQL</button>
        </div>
        <pre><code>${s.code}</code></pre>
      </div>
    `
  ).join("");

  container.querySelectorAll(".copy-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = Number(btn.dataset.sqlIdx);
      try {
        await navigator.clipboard.writeText(SQL_SNIPPETS[idx].code);
        btn.textContent = "Copied";
        setTimeout(() => (btn.textContent = "Copy SQL"), 1500);
      } catch {
        btn.textContent = "Copy failed";
      }
    });
  });
}

function renderTable() {
  const q = state.search.trim().toLowerCase();
  const rows = APP_DATA.countries
    .filter((c) => {
      if (!q) return true;
      return (
        c.country.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q) ||
        c.protein_tier.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const va = a[state.sortCol];
      const vb = b[state.sortCol];
      const dir = state.sortDir === "asc" ? 1 : -1;
      if (typeof va === "string") return va.localeCompare(vb) * dir;
      return (va - vb) * dir;
    });

  document.getElementById("table-count").textContent = `Showing ${rows.length} of ${APP_DATA.countries.length} countries`;

  document.getElementById("table-body").innerHTML = rows
    .map(
      (c) => `
      <tr class="${c.iso3 === "IND" ? "is-india" : ""}">
        <td>${c.country}</td>
        <td>${c.region}</td>
        <td class="num">${c.male_height_cm.toFixed(1)}</td>
        <td class="num">${c.female_height_cm.toFixed(1)}</td>
        <td class="num">${c.total_protein_g_day.toFixed(1)}</td>
        <td class="num">${c.cereals_share_pct.toFixed(1)}%</td>
        <td class="num">${c.animal_dairy_share_pct.toFixed(1)}%</td>
        <td class="num">${c.stunting_under5_pct.toFixed(1)}%</td>
        <td>${c.protein_tier}</td>
      </tr>
    `
    )
    .join("");
}

function bindEvents() {
  document.querySelectorAll("[data-x]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-x]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.xMetric = btn.dataset.x;
      renderScatter();
    });
  });

  document.querySelectorAll("[data-y]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-y]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.yMetric = btn.dataset.y;
      renderScatter();
    });
  });

  document.getElementById("region-filter").addEventListener("change", (e) => {
    state.region = e.target.value;
    renderScatter();
  });

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-preset]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.preset = btn.dataset.preset;
      renderMixChart();
    });
  });

  document.getElementById("table-search").addEventListener("input", (e) => {
    state.search = e.target.value;
    renderTable();
  });

  document.querySelectorAll("#country-table th[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const col = th.dataset.sort;
      if (state.sortCol === col) {
        state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.sortCol = col;
        state.sortDir = typeof APP_DATA.countries[0][col] === "string" ? "asc" : "desc";
      }
      renderTable();
    });
  });
}

async function init() {
  try {
    const res = await fetch("data/summary_metrics.json?v=2", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    APP_DATA = await res.json();
    populateKPIs(APP_DATA);
    populateRegionFilter(APP_DATA.meta.regions);
    renderScatter();
    renderMixChart();
    renderIndiaDeepDive();
    renderSQLBlocks();
    renderTable();
    bindEvents();
  } catch (err) {
    console.error("Failed to load summary_metrics.json:", err);
  }
}

document.addEventListener("DOMContentLoaded", init);
