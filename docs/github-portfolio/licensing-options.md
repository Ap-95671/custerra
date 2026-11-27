# Application licensing decision for the owner

Prepared November 1, 2026. No final licence selected or applied. This is an engineering decision brief, not independent legal clearance. Keep Custerra private while rights, intended business model and the release checklist remain unresolved.

| Option | Reuse and obligations | Fit / tradeoff |
| --- | --- | --- |
| MIT | Permits commercial reuse, modification and redistribution with copyright/licence notices; derivatives can remain proprietary. No express patent grant in the text. | Simple portfolio/open-source release if broad reuse is desired. You cannot later withdraw the grant for copies already released. [Text](https://choosealicense.com/licenses/mit/) |
| Apache-2.0 | Permissive commercial reuse with notice/change conditions, an express contributor patent grant and patent-termination provisions. Existing upstream NOTICE requirements still apply. | My conditional recommendation for a reusable open-source engineering project where explicit patent/contribution terms are useful. It does not protect against competitors reusing the released code. [Authoritative text](https://www.apache.org/licenses/LICENSE-2.0) |
| GPLv3 | Allows commercial use. Conveying covered derivatives generally brings source and same-licence obligations; includes patent provisions. Merely hosting a service is not the AGPL network-source requirement. | Choose only if reciprocal source distribution is a deliberate goal. It can complicate proprietary combined products; distribution/linking analysis matters. [Text and summary](https://choosealicense.com/licenses/gpl-3.0/) |
| Public source with no open-source licence | Copyright defaults remain; GitHub terms still allow viewing/forking on the platform. This is not an open-source grant or a clear third-party contribution/reuse framework. | A deliberate portfolio-only option, but clarify permissions and contribution terms. It does not make third-party obligations disappear. [GitHub explanation](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) |
| Proprietary core plus separately licensed components | Keep the commercial product private, publish carefully bounded SDKs/tools/research under chosen terms. Dual licensing requires sufficient rights from all relevant contributors. | Prefer this direction if retaining proprietary B2B/product control is the priority. Boundaries and contributor agreements require qualified review before claiming the strategy is legally viable. |

## Concrete decision needed

If broad reuse is the goal, consider **Apache-2.0 for owner-controlled application code**, subject to third-party compatibility and rights review. If future proprietary control matters more, keep the core private and choose the scope of any separately published component first. Do not choose a permissive licence expecting it to prevent commercial reuse.

No option automatically licenses the logo, provider marks, map tiles, hosted APIs or research data. The UCI dataset is CC BY 4.0 with attribution requirements; NASA/GDACS/Open-Meteo/OSM service and data terms are independent. Native image packages include LGPL declarations, and several npm packages have MPL terms. An application Apache/MIT label cannot replace their obligations.

The npm inventory covers 372 locked package entries and declared terms. Maven inventory covers 144 resolved coordinates, 116 with direct POM licence declarations; inherited terms/NOTICE files are not fully resolved. Python transitive distributions, native bundles and container OS redistribution need further artifact-specific review. These gaps prevent a blanket legal-clearance claim.

External contributions should wait for clear inbound/outbound terms and a working private conduct/security contact. No CLA, DCO bot, copyright transfer or patent representation was introduced. Research outputs need their own provenance and author/contributor decisions; no publication or patent achievement is claimed.

Owner approval must identify the exact scope and chosen licence before a LICENSE file is added. Visibility and production deployment remain separate decisions.
