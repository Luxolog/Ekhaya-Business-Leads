# Ekhaya Business Leads — South African data pipeline

Product: Ekhaya Technologies  
Repository: Luxolog/Ekhaya-Business-Leads  
Working branch: south-africa-intelligence  
Status: Initial server-side discovery adapter; not production approved.

## Product position

Ekhaya Business Leads is a South African prospecting product of Ekhaya Technologies, serving marketplace sellers, retailers, wholesalers, distributors, suppliers, tradespeople and service providers. Its advantage is verified information, not raw lead volume.

## Implemented in this branch

- Server-only ReefAPI HTTP client using REEFAPI_KEY.
- South African Google Maps discovery using region=za and English results.
- Province validation for all nine provinces.
- Keyword and city/town search.
- Maximum 20 candidates per request.
- Contact-page crawling disabled by default.
- Authenticated owner/admin/researcher-only discovery endpoint.
- Feature flag REEFAPI_DISCOVERY_ENABLED (default false; owner-controlled).
- Provider credits and completeness metadata returned for monitoring.
- Results labelled candidate_unverified and paidLeadEligible=false.
- Optional, manually selected Bing Maps and Apple Maps cross-checking. Name plus an independently matching phone, website or location is required before a source is counted as corroboration; matches still do not make a lead verified.
- Preview only; no Supabase writes are performed.

## Cost controls

Google Maps place/search is listed at 2 ReefAPI credits per successful call. Optional Bing Maps and Apple Maps cross-checks are separate calls; the current minimum charges can make a three-source search approximately 6 credits total. Confirm live endpoint pricing before broad use. Searches are never triggered on page load and have no automatic retry. A staff member must initiate each search.

Required server environment:
- REEFAPI_KEY — secret; server-side only.
- REEFAPI_DISCOVERY_ENABLED — keep false until owner approval.

Never use NEXT_PUBLIC_ for the ReefAPI key. Never expose provider credentials or raw provider payloads to browser code.

## Verification pipeline

Target lifecycle:

discovered → normalized → deduplicated → evidence_checked → contact_checked → lawful_use_review → owner_approved → published → allocated

A map listing is not a verified lead. Confirm identity, phone association, email/domain status, address, operating status, provenance, permitted use and suppression status independently. Preserve source IDs, timestamps, evidence and provider usage restrictions.

A domain MX record does not prove a mailbox exists. A map listing's open status does not prove the business is currently operating. A rating does not prove commercial fit or buyer intent.

## Initial quality score

| Dimension | Weight |
|---|---:|
| Business identity | 20 |
| Contact information | 25 |
| Location | 15 |
| Operating status | 15 |
| Website and online presence | 10 |
| Source reliability and freshness | 15 |
| Total | 100 |

Initial paid inventory threshold: 80/100 plus every mandatory eligibility gate. A numerical score cannot override a failed mandatory check.

## South African coverage

Initial sectors: retail and wholesale; marketplace sellers; household goods, beauty, fashion and electronics; construction, plumbing and electrical; automotive and transport; professional services; education and driving schools; hospitality; property and facilities services.

Pilot coverage should start in Gauteng, Western Cape and KwaZulu-Natal, then expand based on demand and source coverage.

## Additional providers — partially integrated

- Bing Maps: optional, manually selected cross-check; validate local coverage and terms.
- Apple Maps: optional, manually selected cross-check; validate local coverage and terms.
- Company Intelligence: domain-based profiles and field provenance.
- Email Health: domain email/DNS health only, not mailbox existence.
- Trustpilot: reputation where a matching company profile exists.
- Takealot: seller/product intelligence, not proof of buyer intent.

Use secondary sources selectively after deduplication. Do not query every provider for every record by default.

## POPIA, data rights and responsible use

Before storing, disclosing, reselling or using personal contact information for direct marketing, document lawful basis, purpose, source permissions, retention, suppression and objection handling. Public visibility alone is not permission for unrestricted reuse. Follow POPIA, applicable direct-marketing rules, provider terms and attribution/retention restrictions.

## Existing product boundaries

- Preserve Free 5 once-off, Starter R89/15 monthly, Growth R149/30 monthly, Business R199/50 monthly.
- Do not change payment, authentication, roles, owner approval or entitlements in this phase.
- Use the existing dedicated Business Leads Supabase project only when provisioned and approved.
- Do not modify Ekhaya Hub or Ekhaya Price Checker databases.
- Do not apply migrations, deploy or incur paid infrastructure costs without owner approval.

## Release gates

1. Make the repository private before operational data or deployment secrets are added.
2. Add REEFAPI_KEY only to the server-side secret store.
3. Keep discovery disabled until owner approval.
4. Test authorization, validation, provider errors, spend controls and security.
5. Design and review persistence, provenance, suppression and audit migrations.
6. Validate migrations against a non-production database.
7. Independently audit a sample of South African records.
8. Enable a controlled staff-only pilot.
9. Publish only after quality, legal and security acceptance.
