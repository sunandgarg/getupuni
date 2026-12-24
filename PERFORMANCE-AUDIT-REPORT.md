# GetUpUni landing page performance

Across 84 cold mobile-browser visits, 84 reached both the largest visible content and the browser load event before 500 ms. Overall median largest contentful paint (LCP) was 300 ms. The slowest LCP was 436 ms. The median load event was 283 ms and the slowest load was 431 ms.

## Test conditions

Three independent Chrome browser contexts per college, 28 college URLs, a 390 by 844 CSS pixel mobile viewport and a native network connection to the Mumbai server. Tests used Chrome/159.0.8154.113. The browser cache was empty for each cold visit. Each visit fetched the page, ran the production JavaScript and observed the browser paint entries. Measurements are synthetic. Actual students use different networks and devices.

TTFB is time to the first HTML byte. FCP is the first contentful paint. LCP is the largest visible content painted during the observation window. Load is the end of the browser load event. Deliberately lazy images further down the page load when the visitor approaches them.

## Campus results

| Landing page | Median first byte | Median first paint | Median LCP | Slowest LCP | Median load |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Graphic Era University](https://getupuni.in/lp/graphic-era-university-dehradun) | 116 ms | 264 ms | 284 ms | 388 ms | 238 ms |
| [University of Petroleum and Energy Studies](https://getupuni.in/lp/upes-dehradun) | 114 ms | 164 ms | 288 ms | 332 ms | 269 ms |
| [Uttaranchal University](https://getupuni.in/lp/uttaranchal-university-uit-dehradun) | 175 ms | 244 ms | 316 ms | 348 ms | 302 ms |
| [DBS Global University](https://getupuni.in/lp/dbs-doon-business-school-dehradun) | 179 ms | 236 ms | 332 ms | 336 ms | 305 ms |
| [Quantum University](https://getupuni.in/lp/quantum) | 193 ms | 260 ms | 316 ms | 324 ms | 307 ms |
| [IMS Unison University](https://getupuni.in/lp/ims-unison-university-dehradun) | 109 ms | 320 ms | 320 ms | 332 ms | 238 ms |
| [Dev Bhoomi Uttarakhand University](https://getupuni.in/lp/dev-bhoomi-uttarakhand-university-dehradun) | 133 ms | 196 ms | 248 ms | 304 ms | 243 ms |
| [Roorkee Institute of Technology](https://getupuni.in/lp/roorkee-institute-of-technology-roorkee) | 114 ms | 240 ms | 256 ms | 344 ms | 242 ms |
| [Noida International University](https://getupuni.in/lp/noida-international-university) | 195 ms | 248 ms | 336 ms | 344 ms | 323 ms |
| [Greater Noida Institute of Technology](https://getupuni.in/lp/gniot-greater-noida) | 172 ms | 244 ms | 316 ms | 328 ms | 302 ms |
| [IILM University](https://getupuni.in/lp/iilm-university-gurugram) | 114 ms | 252 ms | 300 ms | 324 ms | 305 ms |
| [Amity University Noida](https://getupuni.in/lp/amity-university-noida) | 108 ms | 168 ms | 240 ms | 304 ms | 289 ms |
| [Amity University Gurugram](https://getupuni.in/lp/amity-university-gurugram) | 113 ms | 180 ms | 232 ms | 288 ms | 220 ms |
| [Amity University Jaipur](https://getupuni.in/lp/amity-university-jaipur) | 119 ms | 176 ms | 240 ms | 348 ms | 228 ms |
| [Amity University Mumbai](https://getupuni.in/lp/amity-university-mumbai) | 216 ms | 276 ms | 344 ms | 368 ms | 332 ms |
| [Amity University Gwalior](https://getupuni.in/lp/amity-university-gwalior) | 117 ms | 256 ms | 324 ms | 332 ms | 311 ms |
| [Amity University Raipur](https://getupuni.in/lp/amity-university-raipur) | 108 ms | 164 ms | 228 ms | 292 ms | 278 ms |
| [Amity University Lucknow](https://getupuni.in/lp/amity-university-lucknow) | 109 ms | 164 ms | 228 ms | 248 ms | 215 ms |
| [Amity University Bengaluru](https://getupuni.in/lp/amity-university-bengaluru) | 117 ms | 168 ms | 232 ms | 272 ms | 218 ms |
| [Amity University](https://getupuni.in/lp/amity-university-all-campuses) | 186 ms | 236 ms | 312 ms | 320 ms | 292 ms |
| [Dayananda Sagar University](https://getupuni.in/lp/dayananda-sagar-university-bengaluru) | 179 ms | 300 ms | 300 ms | 436 ms | 285 ms |
| [Apex University](https://getupuni.in/lp/apex-university-jaipur) | 154 ms | 208 ms | 276 ms | 344 ms | 256 ms |
| [Amity University Mohali](https://getupuni.in/lp/amity-university-mohali) | 187 ms | 248 ms | 320 ms | 320 ms | 304 ms |
| [Amity University Patna](https://getupuni.in/lp/amity-university-patna) | 110 ms | 228 ms | 296 ms | 308 ms | 281 ms |
| [Amity University Kolkata](https://getupuni.in/lp/amity-university-kolkata) | 113 ms | 172 ms | 256 ms | 336 ms | 246 ms |
| [Amity University Ranchi](https://getupuni.in/lp/amity-university-ranchi) | 114 ms | 176 ms | 224 ms | 292 ms | 212 ms |
| [Amity University Greater Noida](https://getupuni.in/lp/amity-university-greater-noida) | 195 ms | 256 ms | 312 ms | 344 ms | 298 ms |
| [Unitedworld Institute of Design](https://getupuni.in/lp/unitedworld-institute-of-design) | 202 ms | 268 ms | 336 ms | 340 ms | 314 ms |

## Lighthouse comparison

Mobile Lighthouse used the provided network connection for the before and after comparisons. A separate default simulated mobile run shows the effect of a slower connection.

| Page | Before LCP | After LCP | Final performance score | Final CLS |
| --- | ---: | ---: | ---: | ---: |
| Amity Noida | 1,759 ms | 422 ms | 100/100 | 0.0009 |
| Graphic Era | 462 ms | 435 ms | 100/100 | 0.0009 |

With Lighthouse’s slower simulated mobile network and CPU profile, Amity Noida recorded 1,227 ms LCP. The sub-500 ms result therefore applies to the measured native connection. Real-user percentile data and interaction to next paint (INP) were unavailable. The public PageSpeed service returned HTTP 429.

## Delivery changes

Campaign HTML includes first-screen styles, the mobile campus image and optimized marks. Desktop uses responsive photographs. Campaign pages render with local system fonts. The programme finder starts with its own college data, and city suggestions load after a state is chosen. The private S3 release contains every public asset. A precompressed RAM copy on the existing Lightsail instance serves visits and restores from S3 at boot.

Three cold samples for each route, warm comparisons, release information and Lighthouse results are recorded in `SUMMARY.json`.

## Amity Noida slow-mobile production retest

Cold Lighthouse 13.9.1 navigations to the live www Amity Noida URL used simulated 150 ms RTT, 1,638.4 Kbps throughput and 4× CPU slowdown. The release trimmed unused utility CSS and reduced inline header and mobile hero image bytes.

| Run | Simulated first byte (ms) | Simulated LCP (ms) | HTML transferred (bytes) |
| --- | ---: | ---: | ---: |
| Before | 603 | 1300 | 55,831 |
| After 1 | 605 | 1094 | 45,664 |
| After 2 | 633 | 1140 | 45,664 |
| After 3 | 603 | 1203 | 45,664 |

The 500 ms LCP target remains unmet. The simulated first byte alone exceeded the target on each run.
