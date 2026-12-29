# Existing AgeBond installations

Open AgeBond at the same address in the same browser. Your saved family should appear automatically. **In English** replaces the previous AI tab. **Guided** remains available.

## Saved profiles

AgeBond keeps the original `agebond-family-storage` key, member IDs, birth dates and events. Older records with the ID `you` and no relationship are treated as your own profile. Gendered labels such as “mother” map to the corresponding relationship and gender. A missing event list is treated as empty.

Select a person and choose **Edit profile** to check relationships and gender. If a profile has no gender saved and no gendered relationship, AgeBond retains the previous Male default. Choose **Add yourself** if your own profile is missing. Clearing site data erases saved families.

## Frontend release

The public route stays at `/`. No database change is needed. The app calculates questions locally. The production Compose project serves the static frontend through Nginx on port 80. The build uses Node 22 and requires no Gemini key or proxy.

For a frontend release, check the root page, the configured `/health` endpoint, a saved family and a sample question. Verify that asking a question sends no request to `/api/`. To roll back the interface, restore the previous frontend build on the same origin and leave browser storage intact.
