# Toto Eve 2027 website

Registration, sponsorship, confirmation emails and thank-you posters for **Toto Eve 2027**: a day just for children aged 6 to 15 at BK Arena, Kigali, on Monday 28 December 2026. Organised by Casmir Foundation.

It is a plain static site: one `index.html` and an `assets` folder. There is nothing to install and no build step.

## What's in the repository

| Path | What it is |
|---|---|
| `index.html` | The whole website: sponsorship levels, registration, the gift step, thank-you posters, story, questions, help |
| `assets/` | Photos, the arena picture, the children cut-out, logos, the share picture and the icon |
| `assets/partners/` | Partner logos (see below). A partner without a file shows its name instead |
| `registrations/Code.gs` | The Google Apps Script that saves registrations into the Google Sheet |
| `registrations/*.xlsx` | A copy of the pupil list template |
| `vercel.json` | Vercel settings: clean URLs, caching, security headers |
| `404.html` | The "page not found" page |

`registrations/` and this README are not published on Vercel (see `.vercelignore`).

## Settings

All settings are at the top of the script in `index.html`. Search for `const CONFIG=`:

| Setting | What to put there |
|---|---|
| `submitUrl` | The Apps Script web app link (ends in `/exec`). Without it, nothing is saved and the form asks people to call |
| `chango.live` | `false` until Chango's payment API is connected in `Code.gs`. Then `true` (and `CHANGO.live = true` in `Code.gs`) |
| `phone` | The help number shown on the giving step and in messages: +250 789 870 584 |

## How registration works

Toto Eve is free for schools. Everyone else joins **Fill the Arena**: they pick a badge, give, post their badge poster and tag three friends, who have 48 hours to do the same.

| Badge | Gift (RWF) | Children | Seats on the day |
|---|---|---|---|
| Toto Spark | 5,000 | a child's lunch | none |
| Toto Buddy | 15,000 | half a child's day | none |
| Toto Friend (Inshuti) | 30,000 | 1 | 1 adult + 1 child |
| Toto Family (Umuryango) | 60,000 | 2 | 1 adult + 2 children |
| Toto Champion | 150,000 | 5 | 2 adults + up to 3 children, Sponsors' Wall |
| Toto Hero (Intwari) | 300,000 per 10 children | 10, 20… | 10 staff families per pack, Sponsors' Wall |
| Bus Captain | 1,350,000 | 45 | 2 adults + 2 children, name on the bus window |
| Arena Pillar (Inkingi) | 3,000,000 | 100 | 3 adults + 3 children, thanked from the stage |
| Indatwa Circle | 15,000,000 | 500 | 5 adults + 5 children, stage and big screen |
| Go beyond | any amount from 5,000 | 1 per 30,000 | the badge the amount reaches |

1. The visitor taps **Register your school** (free), a badge, **Go beyond**, or "I have an invitation".
2. They answer one short screen at a time. Badges without seats skip the "who is coming" screen.
3. Their answers go into the **Sponsors** tab of the Google Sheet, and they get a confirmation email with their reference, such as `TE27-SPN-7K2P`.
4. The last screen is the gift. Until Chango is connected, it says online giving opens very soon and offers Call and WhatsApp buttons.

The amount, the number of children and the badge are always worked out by `Code.gs`, never taken from the browser.

## The live board and the Wall of Badges

The Fill the Arena section shows a seat map, seven unlocks on the way to a full arena (no money figures), the newest badges, this week's momentum and the Wall of Badges. Every minute the page asks `Code.gs` for the totals (`?action=stats`): children and badges from every **Confirmed** gift, plus the **Board** tab. Individuals show as first name and initial ("Aline U."); Champions and up show their Sponsors' Wall name. Type a name in **In honour of** on a Sponsors row to show "in honour of …".

The board also shows **Schools on board** (rows in the Schools tab) and **Cheers sent** (each tap on the Cheer button, counted by `Code.gs` with `?action=cheer`).

The **Board** tab has five settings: **Extra children**, **Extra badges** and **Extra schools** (confirmed another way), **Encore open** (TRUE shows the second goal, Toto School) and **Encore progress** (0 to 1). Changes show on the site within a minute. Running **setup** again adds any new setting and keeps your values.

## Confirm gifts and send thank-you posters

1. Open the **Sponsors** tab.
2. When a sponsor's money arrives (MoMo, bank or Chango), change **Gift status** to **Confirmed**. You can type the transaction ID in its column first.
3. The sponsor gets a thank-you email straight away, with a **Get your badge poster** button and a ready-made caption that passes the challenge on. Their badge joins the Wall of Badges and the live board within a minute.
4. The poster opens on the website with their name, their badge medal and what their gift does. They can share it straight to WhatsApp or Instagram, or save it. Each poster link carries a private key, so only that sponsor's link opens their poster, and only after the gift is confirmed.

Confirming the same row twice never sends a second email.

## When Chango is ready

`Code.gs` has a **Chango** section with the steps. In short:

1. Add Chango's API key in Apps Script under **Project Settings › Script Properties** as `CHANGO_KEY`.
2. Fill in `changoStart_` and `changoCheck_` with Chango's real addresses and fields.
3. Give Chango the notification address: the web app link followed by `?chango=1`.
4. Set `CHANGO.live = true` in `Code.gs` and `chango:{live:true}` in `index.html`. Deploy a new version and push.
5. Run `sendGivingLinks` once: every sponsor still waiting gets an email with a link to give online.

From then on, the gift step asks for mobile money or card, sends them to Chango, and when Chango confirms, the thank-you email and poster go out automatically.

Links in the emails bring people back to the right place: `?ref=TE27-SCH-7K2P&list=1` opens the school's list upload, `?ref=TE27-SPN-7K2P&give=60000&t=family&n=2` opens the gift step, and `?thanks=TE27-SPN-7K2P&k=…` opens the poster.

## Capacity

The Sheet holds up to 10 million cells, so 10,000 or more registrations fit easily (a school with 45 pupils uses about 700 cells). Many people can register at the same moment: only the writing to the Sheet waits in line, for about a second each, and the website retries by itself if Google is busy, without saving anything twice.

## Emails

Every registration gets a confirmation email, sent from the Google account that deploys the script. A free Gmail account can email 100 people a day; Google Workspace allows 1,500. If the limit is reached, emails wait in the **Emails** tab and go out automatically, hour by hour.

## Connect the Google Sheet (once, about 5 minutes)

1. Open the [Registrations Sheet](https://docs.google.com/spreadsheets/d/1vbCiL-taLA7Uf3xM-YMJ-xSP5PWlo5j0bGVR4HCtfGw/edit) with an account that can edit it.
2. Go to **Extensions › Apps Script**. Delete what is there, paste `registrations/Code.gs` and save.
3. At the top, pick **setup** and press **Run**. Allow access. If Google says the app is not verified, choose **Advanced › Go to project**. It prepares the tabs (including **Sponsors**), switches on the thank-you emails and sends you a test email.
4. Go to **Deploy › New deployment**, click the gear icon and choose **Web app**. Set *Execute as* to **Me** and *Who has access* to **Anyone**, then **Deploy**.
5. Copy the web app URL (it ends in `/exec`) into `submitUrl` and push.

If you change `Code.gs` later, use **Deploy › Manage deployments › Edit › New version**, so the link stays the same.

## Put it on Vercel

1. In Vercel, choose **Add New › Project** and import this GitHub repository.
2. Set *Framework Preset* to **Other**. Leave the build command empty and the output directory as the root.
3. Press **Deploy**. Every push to `main` redeploys the site automatically.
4. Add your domain under **Settings › Domains**. Vercel shows the exact DNS records to add at your domain registrar.
5. The site lives at **www.cirq360.com** (the plain domain redirects there). The share picture and canonical link in `index.html` already point to it; change them if the domain changes.

### Another host instead

Upload `index.html`, `404.html`, `robots.txt` and the `assets` folder to the web root (for example `public_html` on cPanel). Nothing else is needed.

## Partner logos

Logos live in `assets/partners/` as navy PNGs with a transparent background: `migeprof.png`, `moya.png`, `ncda.png`, `bk-arena.png`, `sinc.png`, `kigali-protocol.png`.

To add a partner, put its logo in that folder and copy one `<li>` in the Partners list of `index.html`. When you replace a logo file, raise the `?v=` number in its link so browsers fetch the new one.

## Check before going live

- [ ] `submitUrl` is set. A test Toto Friend registration appears in the Sponsors tab, and the confirmation email arrives. Delete the test rows afterwards.
- [ ] Marking that test row **Confirmed** sends the thank-you email, and its poster button opens the poster.
- [ ] A test school registration with the sample pupil list fills the Schools, Pupils and Teachers tabs, and the list appears in **Uploaded lists**.
- [ ] The page works on a phone: register a school, sponsor, the Call and WhatsApp buttons, and the poster.

## Help

Casmir Foundation · +250 789 870 584 · info@casmirfoundation.org
