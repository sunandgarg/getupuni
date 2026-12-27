# Asset provenance and resolution

The supplied assets are used without redrawing, generated details or artificial
resolution claims. They are saved in this repository and the GetUpUni S3 website
release. Website storage does not transfer copyright, trademark or licensing rights.

The homepage uses the campus photographs already stored in this project. No
AI-generated imagery was added. The hero and directory request responsive 700 and
1200 pixel WebP versions instead of stretching 384 pixel thumbnails.
The expanded directory uses the existing campus photograph for each individual
Amity page. The combined Amity and Apex cards use their logos, so a photograph
of one campus is not presented as another. Images supplied at smaller sizes are
shown at their original resolution without artificial enlargement.

| Asset | Source | Original size |
| --- | --- | --- |
| `amity-university-logo.png` | User-supplied generic Amity logo | 263 x 73 pixels |
| `dsu-campus-supplied.png` | User-supplied DSU campus photo | 633 x 315 pixels |
| `amity-noida-supplied.png` | User-supplied Noida central-library photo | 641 x 436 pixels |

The generic Amity logo is used on every Amity page. The Noida photograph is used on
the Noida and combined Amity pages. DSU uses its supplied photograph. Original higher
resolution files or an authorized vector logo are needed for true Full HD source
quality; enlarging these files does not recover original detail.

New campus photography and programme names were read from these official sources:

- Mohali: https://mohali.amity.edu/ and https://mohali.amity.edu/programs-eligibility.aspx
- Patna: https://patna.amity.edu/ and https://patna.amity.edu/programe-list.aspx
- Kolkata: https://kolkata.amity.edu/ and https://kolkata.amity.edu/programe-list.aspx
- Ranchi: https://ranchi.amity.edu/ and https://ranchi.amity.edu/programe-list.aspx
- Greater Noida: https://greaternoida.amity.edu/ and https://greaternoida.amity.edu/programe-list.aspx

The thirteen Indian campus locations were checked against Amity's campus directory:
https://www.amity.edu/. Programme lists are selected catalogue information, not an
assurance of current intake availability or authorization to represent the university.
Official source references are documented here rather than used as outgoing website
links, as requested. Overseas campuses are outside this Indian admissions website's scope.


## Campus mastheads and UID

DSU uses the supplied 250 by 250 pixel university emblem. UID uses the institute’s published logo and its Ahmedabad photograph. The website uses lightweight logo renditions at display size and keeps the source artwork in its private S3 release. The mobile hero has its own compressed rendition. Larger campus photographs are available throughout the page.

- [UID courses and admissions](https://uid.edu.in/admission/)
- [UID logo](https://uid.edu.in/wp-content/uploads/2024/02/uid-logo.webp)
- [UID Ahmedabad image](https://uid.edu.in/wp-content/uploads/2026/09/about-uid.webp)

The following header images were retrieved from institutional sites.

- [geu masthead](https://geu.ac.in/frontend/assets/images/geu-logo.webp)
- [upes masthead](https://www.upes.ac.in/assets/images/UPES-logo.svg)
- [uttaranchal masthead](https://uudoon.in/assets/images/UU-Logo-Naac-Nirf.webp)
- [quantum masthead](https://quantumuniversity.edu.in/images/qu-logo.svg)
- [imsUnison masthead](https://www.iuu.ac/images/logo/Ims_logo_new%20.webp)
- [dbuu masthead](https://www.dbuu.ac.in/assets/images/logo/devbhoomi-logo.webp)
- [rit masthead](https://ritroorkee.com/wp-content/uploads/2023/12/rit-logo-for-website.png)
- [niu masthead](https://niu.edu.in/wp-content/uploads/2024/06/Asset-1-2.svg)
- [iilm masthead](https://iilm.edu/wp-content/uploads/2025/12/logo.png)
- [dbs masthead](https://dgu.ac.in/assets/dgu_logo_svg2.svg)
- [gniot masthead](https://www.gniotgroup.edu.in/img/gniot-logo-new-2026.webp?v=11)

- LPU masthead and seal and the Phagwara campus panorama were supplied by the site operator. Programme references use the [university admissions site](https://www.lpu.in/).

## Regional university directory

The new public and private university guides use university-published logos and,
when a suitable image was available, a photograph from that university's site.
The source URL for each institution is recorded in
[`src/region-media-sources.json`](src/region-media-sources.json). Optimized PNG
logos and WebP images are stored under `public/assets/universities/`; smaller
photo variants are in `public/assets/responsive/`. A guide without a suitable
photograph shows its own institution's logo. The DTU seal was retrieved from
Wikipedia's [DTU infobox](https://en.wikipedia.org/wiki/Delhi_Technological_University)
and cross-checked against the [seal published by DTU](https://www.dtu.ac.in/Web/quick_links/pdf/AC/25_AC.pdf#page=33).

Institution names and locations were checked against the [UGC university
directory](https://www.ugc.gov.in/universitydetails/university?type=0wBmFB1Rb4JGVzq9UP%2FiOg%3D%3D),
the [UGC consolidated university list](https://www.ugc.gov.in/oldpdf/Consolidated%20list%20of%20All%20Universities.pdf),
and, for newly established institutions, their published university notices.
The new pages describe admissions topics rather than asserting that a particular
programme or fee is currently available. The directory is a growing selection,
not a claim to cover every university in those states. The stored originals
were resized and encoded for web delivery; no campus imagery was invented.

## UPES Dehradun landing page

The site owner supplied the 753 × 407 entrance photograph used for
`public/assets/upes-dehradun-gate.webp`. The campus gallery uses photographs
from [UPES campus life](https://www.upes.ac.in/campus-life).

| Local file in `public/assets/` | UPES photograph |
| --- | --- |
| `upes-bidholi.webp` | [Bidholi campus](https://upeswebsitecdn-prod-hphqfhc0b8h2ffhf.a02.azurefd.net/drupal-data/2023-10/campus-toor-bidholi-1.webp) |
| `upes-library.webp` | [Library](https://upeswebsitecdn-prod-hphqfhc0b8h2ffhf.a02.azurefd.net/drupal-data/2023-07/campus-gallery-b.webp) |
| `upes-student-lounge.webp` | [Student lounge](https://upeswebsitecdn-prod-hphqfhc0b8h2ffhf.a02.azurefd.net/drupal-data/2023-09/campus-gallery-3.1_0.webp) |

The [UPES admissions page](https://apply.upes.ac.in/lp/brand) supplies the
school, programme and faculty counts. The [university directory](https://www.upes.ac.in/contact)
lists schools by campus. The FAQs draw on [Design Your Own Degree](https://www.upes.ac.in/design-your-own-degree)
and [Runway](https://www.upes.ac.in/research/start-ups).
