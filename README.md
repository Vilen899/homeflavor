# Apricot & Lavash

A USD storefront for an Armenian home kitchen with English (`/`), Armenian (`/hy`), and Russian (`/ru`) pages. The owner dashboard lives at `/admin`. The deployment uses a Cloudflare Worker and a D1 binding named `DB`.

## Run locally

With Node.js 24 or newer, copy `.env.example` to `.env.local`, set a local `ADMIN_PASSWORD`, and run `npm run dev`. The preview uses a persistent SQLite file in `.preview/` and applies the project’s SQL migrations. Run `npm run build` to produce the deployable Worker. The build embeds the web assets in `dist/server/index.js` and includes the hosting manifest and migration files.

## Prepare the storefront for customers

- In the owner dashboard, set the city, state, pickup details, email, international WhatsApp number, Instagram handle, and Facebook page. Use a pickup address only if it is meant to appear on the storefront.
- Use **Storefront** to replace the sample photography and edit the headings and kitchen story. Add Armenian and Russian versions of edited copy there and in **Menu**. The storefront uses English for custom text that has no translation.
- Replace the sample menu, prices, and generated dish illustrations with the kitchen’s actual listings. Preview requests stay visible as test records and are excluded from order totals. Turn on **Pause new orders** in Settings when the kitchen needs to take a break.
- Set a new owner password as a hosting secret and disable `PREVIEW_ORDERS` for the public deployment. A request is registered in the dashboard when the message is prepared. The customer sends the message from their chosen app. With Instagram, they paste the prepared text into the chat before sending.
- Link the real domain through Sites hosting and enter it in Settings as the primary domain. The public homepage uses the configured city and state in its title and description and exposes structured menu data and `/sitemap.xml`.
- Verify the domain in Google Search Console and submit the sitemap. Use the same business name and city in the public Instagram profile and Facebook page, and link to the storefront from both. Add “Armenian home cooking in [City, State]” where it reads naturally, and name the featured dish and city in relevant posts.
