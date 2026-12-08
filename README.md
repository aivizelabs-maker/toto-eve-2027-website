# Toto Eve 2027 website

Registration, payment, confirmation emails and donations for **Toto Eve 2027**: a day just for children aged 6 to 15 at BK Arena, Kigali, on Monday 28 December 2026. Organised by Casmir Foundation.

It is a plain static site: one `index.html` and an `assets` folder. There is nothing to install and no build step.

## What's in the repository

| Path | What it is |
|---|---|
| `index.html` | The whole website: registration, payment step, donations, story, questions, help |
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
| `momo.code` | Your MoMo Pay merchant code |
| `momo.name` | The exact name people see on their phone when they pay, for example `Cirq 360 Ltd` |
| `momo.dial` | The code people dial. `{code}` and `{amount}` are filled in for them |
| `payGroups` | Who pays after registering: `family` and `company`. Schools, organisations and guests do not |
| `donate` | The Chango campaign page |

Put the same `MOMO` values at the top of `registrations/Code.gs`, so the emails show the same payment steps.

## How registration works

1. The visitor taps who they are: a school, a family, a company, an organisation, or "I have an invitation".
2. They answer one short question per screen. A school can upload its pupil list now or later.
3. Their answers go into the Google Sheet **Toto Eve 2027 · Registrations**, and they get a confirmation email with their reference number, such as `TE27-FAM-7K2P`.
4. Families and companies then see the payment step: the amount, the name that will appear on MoMo, and a **Pay with MoMo** button. They type the MoMo transaction ID and press **I have paid**. Companies can ask for an invoice instead.
5. Their payment appears in the **Payments** tab as "To check".

Links in the emails bring people back to the right step: `?ref=TE27-FAM-7K2P&pay=130000` opens the payment step, and `?ref=TE27-SCH-7K2P&list=1` opens the list upload.

## Every day: confirm payments

1. Open the **Payments** tab.
2. For each "To check" row, find the MoMo transaction ID in your MoMo statement and check the amount.
3. Change the Status to **Confirmed**. The person gets a receipt email straight away, and their row in Families or Companies changes to "Paid".
4. Use **Problem** if something does not match, and call them.

## Capacity

The Sheet holds up to 10 million cells, so 10,000 or more registrations fit easily (a school with 45 pupils uses about 700 cells). Many people can register at the same moment: only the writing to the Sheet waits in line, for about a second each, and the website retries by itself if Google is busy, without saving anything twice.

## Emails

Every registration gets a confirmation email, sent from the Google account that deploys the script. A free Gmail account can email 100 people a day; Google Workspace allows 1,500. If the limit is reached, emails wait in the **Emails** tab and go out automatically, hour by hour.

## Connect the Google Sheet (once, about 5 minutes)

1. Open the [Registrations Sheet](https://docs.google.com/spreadsheets/d/1vbCiL-taLA7Uf3xM-YMJ-xSP5PWlo5j0bGVR4HCtfGw/edit) with an account that can edit it.
2. Go to **Extensions › Apps Script**. Delete what is there, paste `registrations/Code.gs`, fill in `MOMO` and save.
3. At the top, pick **setup** and press **Run**. Allow access. If Google says the app is not verified, choose **Advanced › Go to project**. It prepares the tabs, switches on receipts and sends you a test email.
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

Logos live in `assets/partners/` as navy PNGs with a transparent background: `migeprof.png`, `moya.png`, `mineduc.png`, `ncda.png`, `bk-arena.png`, `sinc.png`, `kigali-protocol.png`.

To add a partner, put its logo in that folder and copy one `<li>` in the Partners list of `index.html`. When you replace a logo file, raise the `?v=` number in its link so browsers fetch the new one.

## Check before going live

- [ ] `submitUrl` is set. A test family registration appears in the Families tab, and the confirmation email arrives. Delete the test rows afterwards.
- [ ] A test school registration with the sample pupil list fills the Schools, Pupils and Teachers tabs, and the list appears in **Uploaded lists**.
- [ ] `momo.code` and `momo.name` are set, on the website and in `Code.gs`. A small real payment shows up in the Payments tab, and marking it **Confirmed** sends the receipt.
- [ ] `donate` is set, and "Donate on Chango" opens the campaign.
- [ ] The page works on a phone: register, pay, donate and WhatsApp.

## Help

Casmir Foundation · +250 789 914 381 · info@casmirfoundation.org
