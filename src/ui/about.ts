/** Static About page: full source citations and honest model assumptions. */
export function renderAboutPage(): void {
  const el = document.getElementById('view-about')!;
  el.innerHTML = `
    <div class="about-page">
      <header class="about-header">
        <a href="#" class="back-link">← Back to the map</a>
        <h1>About TideModeler</h1>
      </header>

      <section>
        <h2>What this tool does</h2>
        <p>
          TideModeler shows what a coastal area would look like if the sea stood at an
          <em>abnormal</em> level on a chosen date — for example a high tide 2 m or 6 m above
          the normal high tide, as might happen if a tidal phenomenon were stronger than usual.
          Pick an area, a date, an abnormal offset (± metres), and optionally a storm surge,
          then scrub or play through the day to see which ground is flooded and which is
          revealed.
        </p>
      </section>

      <section>
        <h2>How the model works</h2>
        <ol>
          <li>
            <strong>Normal tide:</strong> hourly sea levels for a ±15-day window around the
            chosen date are fetched from the Open-Meteo Marine Weather API and a smooth curve
            is fitted through the main tidal constituents (M2, S2, N2, K1, O1, Q1, Mf, Mm, M4)
            by least squares. This fitted curve is the “normal” tide; the abnormal scenario is
            expressed relative to it, which avoids datum mismatches between sources.
          </li>
          <li>
            <strong>Scenario level:</strong> normal tide + abnormal offset (± m) + storm surge
            (m). The offset is applied to the whole water level, like a surge.
          </li>
          <li>
            <strong>Terrain:</strong> a grid of ground elevations (150–250 m spacing) over the
            selected bounding box is fetched from the Open-Meteo Elevation API and cached in
            your browser.
          </li>
          <li>
            <strong>Flooding:</strong> a “bathtub” model — the sea is a flat surface at the
            scenario level; every grid cell below it is underwater. Cells that would be dry at
            the normal tide but are underwater now are newly flooded (blue, shaded by depth).
            Cells normally underwater but exposed by a negative anomaly are revealed land
            (brown).
          </li>
        </ol>
      </section>

      <section>
        <h2>Assumptions and limitations — please read</h2>
        <ul>
          <li><strong>Coarse tide model.</strong> The marine sea-level data comes from global
            models with roughly 8–25 km resolution. Coastal tide heights and timing can be
            significantly off in some places; treat results as illustrative, not predictive.
            The tide model only covers sea cells: for points on land or in narrow estuaries
            (for example the Thames Barrier itself) the nearest sea cell is used and its
            distance is shown in the stats.</li>
          <li><strong>Flat-water “bathtub” model.</strong> Water is shown as a flat surface at
            the scenario level. There is no hydrodynamic flow, no channels, no waves, no
            rivers, and no rainfall–runoff.</li>
          <li><strong>No defences.</strong> Flood defences are ignored: with the Thames
            Barrier preset you are seeing what happens <em>without</em> the barrier closed.
            Real defences would change the extent dramatically.</li>
          <li><strong>Elevation data.</strong> The elevation API returns terrain elevation
            (roughly 10–30 m source DEMs). Intertidal mudflats and bathymetry are only
            approximately represented; “revealed land” for negative anomalies is indicative.</li>
          <li><strong>Datum.</strong> Sea levels are metres relative to mean sea level (MSL)
            as provided by the API; terrain elevations are also quoted relative to MSL. Local
            chart datums may differ slightly.</li>
          <li><strong>Free-tier limits.</strong> Elevation requests are batched and cached;
            areas larger than about 16 × 16 km are rejected.</li>
        </ul>
      </section>

      <section>
        <h2>Data sources and credits</h2>
        <ul class="sources">
          <li>
            <strong>Sea level (tides):</strong> <a href="https://open-meteo.com/en/docs/marine-weather-api"
            rel="noopener">Open-Meteo Marine Weather API</a> — hourly
            <code>sea_level_height_msl</code>, global sea coverage, sea level archive from
            2025-11-08 with a ~15-day forecast horizon. Data © Open-Meteo, licensed
            <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>.
          </li>
          <li>
            <strong>Terrain elevation:</strong> <a href="https://open-meteo.com/en/docs/elevation-api"
            rel="noopener">Open-Meteo Elevation API</a>. Data © Open-Meteo, licensed
            <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>.
          </li>
          <li>
            <strong>Base map:</strong> © <a href="https://www.openstreetmap.org/copyright"
            rel="noopener">OpenStreetMap</a> contributors, licensed
            <a href="https://www.openstreetmap.org/copyright" rel="noopener">ODbL</a>.
          </li>
          <li>
            <strong>Location search:</strong> <a href="https://nominatim.org/" rel="noopener">Nominatim</a>,
            © OpenStreetMap contributors / <a href="https://www.openstreetmap.org/copyright" rel="noopener">ODbL</a>.
          </li>
          <li>
            <strong>Mapping library:</strong> <a href="https://leafletjs.com/" rel="noopener">Leaflet</a>,
            BSD-2-Clause.
          </li>
        </ul>
        <p class="hint">
          Open-Meteo attribution requirement (CC BY 4.0): “Based on open data by Open-Meteo.com.”
        </p>
      </section>

      <footer class="about-footer">
        <p>TideModeler is an open, serverless experiment. No user data is collected; the
        elevation cache stays in your browser.</p>
      </footer>
    </div>
  `;
}