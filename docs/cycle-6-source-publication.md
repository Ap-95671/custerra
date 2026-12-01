# Cycle 6 source publication

The public review branch `release/cycle-6-candidate` starts from `development/custerra` at `310c01bf91fd9e9d430fa3c91575e1a404a38673`. It preserves the order and scope of the 20 reviewed Cycle 6 changes from the local review tip `6f665298fff18c20029b38139da6aa195f2182fe`. Nine unpublished commits use the existing Custerra Development GitHub no-reply identity in the public history. Two inherited documentation paths use generic private workspace examples. The local review branch and original recovery bundle retain the reviewed revisions.

| Build | Tested image source | Equivalent public source |
| --- | --- | --- |
| Web | `032bf5326dc5929978e43b124a713d2f03396d76` | `032bf5326dc5929978e43b124a713d2f03396d76` |
| API with V32 | `c8d8baa296c745fde74a6e5daa8c6b1abf9d22d0` | `71d78f01195d26afe968db5c468f5ff4be6a1b9f` |

The API image label records the original reviewed revision. The public equivalent has identical backend and infrastructure build inputs. Use the public SHA for a clean source export from a GitHub clone. Rebuilding with newer base or package resolutions can change the image digest. [Staging guide](release-acceptance/cycle-6-staging.md)

## Reproduce the source checks

Use Java 21, Node.js 24 and Python 3.14 for the versions specified by CI. The Expo project regenerates platform projects from tracked source. Full native toolchains and signing credentials are separate release inputs. [Developer setup](../README.md) · [Expo setup](../mobile/README.md) · [GitHub Actions configuration](../.github/workflows/verify.yml)

```sh
git clone --branch release/cycle-6-candidate https://github.com/Ap-95671/custerra.git
cd custerra
node --test sdk/javascript/index.test.js
PYTHONPATH=sdk/python python3 -m unittest discover -s sdk/python
classes=$(mktemp -d)
javac --release 21 -d "$classes" sdk/java/src/main/java/com/custerra/sdk/*.java sdk/java/src/test/java/com/custerra/sdk/*.java
java -cp "$classes" com.custerra.sdk.ContractSmoke
npm --prefix mobile ci
npm --prefix mobile run typecheck
npm --prefix mobile test
```

## Data distributed with the source

- The three compressed WorldPop grids are attributed modeled population counts. India retains the R2025A alpha designation and native resolution. Nepal and Bhutan retain their separate release citations and aggregate-grid method. [Population releases and acquisition](../research/exposure/worldpop-releases.json) · [WorldPop India terms](https://hub.worldpop.org/geodata/summary?id=77674)
- The two classified EMSR855 vectors and four Beryl advisory geometries retain publisher attribution, IDs and source hashes. The CEMS vectors are the publicly released delineation products. NHC products are published with their original archive provenance. [Copernicus terms](https://mapping.emergency.copernicus.eu/terms-and-conditions/) · [NWS product terms](https://www.weather.gov/disclaimer)
- The limited OurAirports inventory keeps the public site ID, name, location, type and country. Research case outputs preserve provenance and separate modeled exposure from geographic observations. Raw GHSL, complete best-track archives, raw satellite imagery, restricted feeds and private backup material are acquired separately as applicable. [OurAirports terms](https://ourairports.com/data/) · [Provider rights](provider-rights-and-access.md) · [Third-party notices](../THIRD_PARTY_NOTICES.md)

The review branch uses the existing verification and security workflows. Production deployment and merging require their own review and authorization. [Open release requirements](release-acceptance/cycle-6-provider-actions.md)

## Implementation reports

- [Cycle 1](custerra-expansion-report.md)
- [Cycle 2](custerra-expansion-continuation-2026-11-27.md)
- [Cycle 3](custerra-cycle-3-2026-11-27.md)
- [Cycle 4](custerra-cycle-4-2026-11-27.md)
- [Cycle 5](custerra-cycle-5-2026-11-27.md)
- [Cycle 6](custerra-cycle-6-2026-11-28.md)
