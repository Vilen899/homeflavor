# HomeFlavor

A USD storefront for an Armenian home kitchen that delivers everyday meals and caters gatherings. The site has English, Armenian, and Russian delivery routes (`/`, `/hy`, `/ru`) and corresponding catering pages (`/catering`, `/hy/catering`, `/ru/catering`). The owner dashboard lives at `/admin`. The deployment uses a Cloudflare Worker and a D1 binding named `DB`.

## Run locally

With Node.js 24 or newer, copy `.env.example` to `.env.local`, set a local `ADMIN_PASSWORD`, and run `npm run dev`. The preview uses a persistent SQLite file in `.preview/` and applies the project’s SQL migrations. Run `npm run build` to produce the deployable Worker. The build embeds the web assets in `dist/server/index.js` and includes the hosting manifest and migration files.

## Prepare the storefront for customers

- In the owner dashboard, set the city, state, service area, delivery details, email, international WhatsApp number, Instagram handle, and Facebook page. Under **Delivery minimums**, edit the local city list and the two minimums. Menu orders qualify for free delivery from $50 in Sunland, Sylmar, Shadow Hills, Tujunga, Burbank, and Glendale, or from $100 in other cities by default. Customers enter a city and ZIP code so the kitchen can confirm availability and timing. Event catering is quoted separately.
- Use **Storefront** to replace the sample photography and edit the headings and kitchen story. Add Armenian and Russian versions of edited copy there and in **Menu**. The storefront uses English for custom text that has no translation.
- In **Menu**, enter the actual price and what’s included for each dish. Dishes with a pending price remain visible in the catalog until a price is entered, when customers can add them to the cart. Replace the illustrative photos with the kitchen’s own photography as it becomes available. Under **Family packs**, edit what’s included in the 5-, 10-, and 20-person options. Customers can request a quote for any pack from the catering page.
- Preview requests stay visible as test records and are excluded from order totals. Turn on **Pause new orders** in Settings when the kitchen needs to take a break.
- Set a new owner password as a hosting secret and disable `PREVIEW_ORDERS` for the business launch. Daily delivery requests include their cart subtotal. Catering requests collect event details for a quote. Both appear in the dashboard once the site prepares the message. The customer sends the prepared message from their chosen app. With Instagram, they paste it into the chat before sending.
- Link the real domain through Sites hosting and enter it in Settings as the primary domain. Each language has distinct delivery and catering page titles and descriptions, alternate-language links, and structured service data. The sitemap lists the public pages after launch.
- Verify the domain in Google Search Console and submit `/sitemap.xml`. Use the same business name and delivery area in Instagram and Facebook, and link to the storefront. Publish real examples and name the dishes and cities served where relevant. Use a service-area Business Profile if the delivery-only brand meets [Google’s eligibility rules](https://support.google.com/business/answer/3038177).
