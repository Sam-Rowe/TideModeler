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
            your browser. That API resamples the <strong>Copernicus DEM GLO-90</strong>
            (a 90 m global digital surface model — not the 10–30 m DEMs some sources use).
          </li>
          <li>
            <strong>Flooding:</strong> a “bathtub” model — the sea is a flat surface at the
            scenario level; every grid cell below it is underwater. Cells that would be dry at
            the normal tide but are underwater now are newly flooded (blue, shaded by depth).
            Cells normally underwater but exposed by a negative anomaly are revealed land
            (brown) — but only where the elevation data describes real ground. See
            “Unsurveyed water” below.
          </li>
        </ol>
      </section>

      <section>
        <h2>Unsurveyed water — what we do <em>not</em> know</h2>
        <p>
          The GLO-90 model used by the elevation API describes the land surface; over open
          water it returns the <strong>water surface (0.0 m)</strong>, not the seabed. We
          investigated adding a genuine seabed source — the
          <strong>EMODnet Bathymetry DTM 2024</strong> (CC BY 4.0, ~115 m grid,
          MSL-referenced tiles) — and found that the <strong>Thames estuary around London is
          not covered by it</strong> (the cells are nodata); in this region its coverage
          begins only seaward of the Kent/Essex coast (east of about 1.2° E). We therefore
          do not attempt to show
          low-tide “revealed land” for unsurveyed water:
        </p>
        <ul>
          <li>
            At <strong>positive</strong> anomalies, water-surface cells are certainly
            submerged and are shown as flooded; their depth is a <em>lower bound</em>
            (the true seabed is at or below 0 m, so real depths are greater).
          </li>
          <li>
            At <strong>negative</strong> anomalies, we cannot tell whether foreshore would
            be revealed without seabed data, so those cells are shown as
            <strong>“unsurveyed water”</strong> (grey) and excluded from the revealed-land
            figure. Revealed land is only shown where the elevation data contains real
            below-sea-level ground.
          </li>
        </ul>
      </section>

      <section>
        <h2>Assumptions and limitations — please read</h2>
        <ul>
          <li><strong>Coarse offshore tide model, not a local prediction.</strong> The
            marine sea-level data comes from global numerical tide models with roughly
            8 km resolution. It is an <em>offshore model estimate</em> of sea level — it is
            not a local astronomical tide prediction, and it is not a Thames Barrier or
            any other defence-aware prediction. Coastal tide heights and timing can be
            significantly off in some places; treat results as illustrative, not
            predictive. The tide model only covers sea cells: for points on land or in
            narrow estuaries (for example the Thames Barrier itself) the nearest sea cell
            is used and its distance is shown in the stats.</li>
          <li><strong>Focus on abnormal high tides.</strong> The model is aimed at
            high-tide inundation scenarios. Negative (low-tide) anomalies are indicative
            only — see “Unsurveyed water” above.</li>
          <li><strong>Flat-water “bathtub” model.</strong> Water is shown as a flat surface at
            the scenario level. There is no hydrodynamic flow, no channels, no waves, no
            rivers, and no rainfall–runoff.</li>
          <li><strong>No defences.</strong> Flood defences are ignored: with the Thames
            Barrier preset you are seeing what happens <em>without</em> the barrier closed.
            Real defences would change the extent dramatically.</li>
          <li><strong>Elevation data.</strong> The elevation API resamples the Copernicus
            GLO-90 90 m surface model. Over water it returns the water surface, not the
            seabed (see above), and local artefacts exist — for example the central
            New Orleans area has been observed to return implausible values, so flood
            extents there are especially approximate. Intertidal mudflats and bathymetry
            are only approximately represented.</li>
          <li><strong>Datum.</strong> Sea levels are metres relative to mean sea level (MSL)
            as provided by the API; terrain elevations are also quoted relative to MSL.
            The abnormal offset is an additive anomaly, so it shifts the water level but
            does <em>not</em> cancel any residual datum error between the terrain and the
            water (e.g. local chart datums such as LAT differ from MSL by metres in some
            places). Results are approximate; local chart datums may differ.</li>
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
            rel="noopener">Open-Meteo Elevation API</a>, resampling the
            <strong>Copernicus DEM GLO-90</strong> (90 m digital surface model), ©
            <a href="https://copernicus.eu" rel="noopener">Copernicus</a> / ESA, available
            worldwide under a free licence; citation:
            <a href="https://doi.org/10.5270/ESA-c5d3d65" rel="noopener">doi:10.5270/ESA-c5d3d65</a>.
            API data © Open-Meteo, licensed
            <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>.
          </li>
          <li>
            <strong>Seabed (investigated, not bundled):</strong>
            <a href="https://emodnet.ec.europa.eu/geonetwork/srv/eng/catalog.search#/metadata/146b29a1-d82c-4979-a5c1-8082fa08c175"
            rel="noopener">EMODnet Bathymetry DTM 2024</a>, ©
            <a href="https://emodnet.ec.europa.eu/" rel="noopener">EMODnet</a>, licensed
            <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>
            (~115 m grid; MSL-referenced tiles). Its coverage gap around the Thames estuary
            is documented in “Unsurveyed water” above.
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