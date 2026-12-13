# HomeFlavor

A USD storefront for an Armenian home kitchen that delivers everyday meals, offers family packs, and takes orders for events. The site has English, Armenian, and Russian menu routes (`/`, `/hy`, `/ru`) and event pages (`/events`, `/hy/events`, `/ru/events`). The owner dashboard lives at `/admin`. The deployment uses a Cloudflare Worker and a D1 binding named `DB`.

## Run locally

With Node.js 24 or newer, copy `.env.example` to `.env.local`, set a local `ADMIN_PASSWORD`, and run `npm run dev`. The preview uses a persistent SQLite file in `.preview/` and applies the project’s SQL migrations. Run `npm run build` to produce the deployable Worker. The build embeds the web assets in `dist/server/index.js` and includes the hosting manifest and migration files.

## Prepare the storefront for customers

- In the owner dashboard, set the city, state, service area, delivery details, and any optional contact or social channels. Under **Delivery minimums**, edit the local city list and the two minimums. Menu orders qualify for free delivery from $50 in Sunland, Sylmar, Shadow Hills, Tujunga, Burbank, and Glendale, or from $100 in other cities by default. Customers enter a city and ZIP code so the kitchen can confirm availability and timing. Event orders receive a custom quote.
- Use **Storefront** to replace the sample photography and edit the headings and kitchen story. Add Armenian and Russian versions of edited copy there and in **Menu**. The storefront uses English for custom text that has no translation.
- In **Menu**, review the starter prices, edit what’s included in each dish, and replace illustrative photos as appropriate. Each 5-, 10-, and 20-person family pack has its own price and editable contents. Customers can order the standard pack or choose a grill dish, khachapuri and salad from the available options at that price. The order records the selections, pack contents and price at submission.
- Preview requests stay visible as test records and are excluded from order totals. Turn on **Pause new orders** in Settings when the kitchen needs to take a break.
- Start with a server-only `ADMIN_PASSWORD` hosting secret. The owner can change the password under **Settings → Change password**. The browser used to change it keeps its session, and earlier sessions expire. Set a separate random `ADMIN_AUTH_SECRET` hosting secret before the first rotation and keep it stable so the saved password continues to work.
- Use `PREVIEW_ORDERS=false` for real orders. The website option sends the order straight to **Orders** in the owner dashboard, so the kitchen can follow up using the customer's contact details. When a contact is configured, customers may also use email, WhatsApp, or Instagram to review and send a prepared message.
- Link the real domain through Sites hosting and enter it in Settings as the primary domain. Each language has distinct menu and event page titles and descriptions, alternate-language links, and structured service data. The sitemap lists the public pages after launch.
- Verify the domain in Google Search Console and submit `/sitemap.xml`. Use the same business name and delivery area in Instagram and Facebook, and link to the storefront. Publish real examples and name the dishes and cities served where relevant. Use a service-area Business Profile if the delivery-only brand meets [Google’s eligibility rules](https://support.google.com/business/answer/3038177).
