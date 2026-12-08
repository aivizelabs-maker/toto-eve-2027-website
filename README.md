# Toto Eve 2027 website

Registration, payment and donations for **Toto Eve 2027**: a day just for children aged 6 to 15 at BK Arena, Kigali, on Monday 28 December 2026. Organised by Casmir Foundation.

It is a plain static site: one `index.html` and an `assets` folder. There is nothing to install and no build step.

## What's in the repository

| Path | What it is |
|---|---|
| `index.html` | The whole website: registration, payment step, donations, story, questions, help |
| `assets/` | Photos, logos, the share picture (`share.jpg`) and the icon |
| `assets/partners/` | Partner logos (see below). A partner without a file shows its name instead |
| `registrations/Code.gs` | The Google Apps Script that saves registrations into the Google Sheet |
| `registrations/*.xlsx` | A copy of the pupil list template |
| `vercel.json` | Vercel settings: clean URLs, caching, security headers |
| `404.html` | The "page not found" page |

`registrations/` and this README are not published on Vercel (see `.vercelignore`).

## Settings

All settings are on one line in `index.html`. Search for `const CONFIG=`:

| Setting | What to put there |
|---|---|
| `submitUrl` | The Apps Script web app link (ends in `/exec`). Without it, nothing is saved |
| `sinc` | The Sinc payment page. Families, NGOs, companies and guests are sent there after registering |
| `payGroups` | Who is sent to Sinc: `family`, `organisation`, `company`, `guest`. Schools are free |
| `donate` | The Chango campaign page |
| `templateUrl` | The pupil list template schools download |

If `submitUrl` is empty on the live site, the form refuses to submit and asks people to call. It never pretends to save.

## How a registration flows

1. The visitor picks their group (school, parent, NGO, company or invited guest) and ticks the checklist.
2. They fill in the form. Schools also list their teachers, give the bus details, upload the pupil list and confirm school uniform.
3. The page checks the pupil list straight away: age 6 to 15, parent consent "Yes", parent phone, 45 pupils at most.
4. The registration is saved to the Google Sheet **Toto Eve 2027 · Registrations** with a reference number such as `TE27-SCH-7K2P`. Uploaded lists go to the Drive folder **Uploaded lists**.
5. Schools are done. Everyone else sees **Pay on Sinc** with their amount and reference number.

Sheet tabs: Schools, Pupils, Teachers, Families, Organisations, Companies, Guests.

## Connect the Google Sheet (once, about 5 minutes)

1. Open the [Registrations Sheet](https://docs.google.com/spreadsheets/d/1vbCiL-taLA7Uf3xM-YMJ-xSP5PWlo5j0bGVR4HCtfGw/edit) with an account that can edit it.
2. Go to **Extensions › Apps Script**. Delete what is there, paste `registrations/Code.gs` and save.
3. At the top, pick **checkSetup** and press **Run**. Allow access. If Google says the app is not verified, choose **Advanced › Go to project**.
4. Go to **Deploy › New deployment**, click the gear icon and choose **Web app**. Set *Execute as* to **Me** and *Who has access* to **Anyone**, then **Deploy**.
5. Copy the web app URL (it ends in `/exec`) into `submitUrl` and commit.

If you later change `Code.gs`, deploy again with **Deploy › Manage deployments › Edit › New version**, so the link stays the same.

## Put it on Vercel

1. In Vercel, choose **Add New › Project** and import this GitHub repository.
2. Set *Framework Preset* to **Other**. Leave the build command empty and the output directory as the root.
3. Press **Deploy**. Every push to `main` redeploys the site automatically.
4. Add your domain under **Settings › Domains**. Vercel shows the exact DNS records to add at your domain registrar.
5. The site lives at **www.cirq360.com** (the plain domain redirects there). The share picture and canonical link in `index.html` already point to it; change them if the domain changes.

### Another host instead

Upload `index.html`, `404.html`, `robots.txt` and the `assets` folder to the web root (for example `public_html` on cPanel). Nothing else is needed.

## Partner logos

Put each logo in `assets/partners/` with these names (PNG, transparent background, about 300 px wide):

`migeprof.png`, `mineduc.png`, `bk-arena.png`, `chango.png`, `sinc.png`, `holy-graphics.png`, `kigali-protocol.png`

Drop the file in and push: the logo appears by itself. To add a new partner, copy one `<li>` in the "With" list of `index.html`.

## Check before going live

- [ ] `submitUrl` is set. A test family registration appears in the Families tab within seconds. Delete the test row afterwards.
- [ ] A test school registration with the sample pupil list fills the Schools, Pupils and Teachers tabs, and the list appears in **Uploaded lists**.
- [ ] `sinc` is set, and "Go to payment on Sinc" opens the right page.
- [ ] `donate` is set, and "Donate on Chango" opens the campaign.
- [ ] The page works on a phone: register, donate and WhatsApp buttons.

## Help

Casmir Foundation · +250 789 914 381 · info@casmirfoundation.org
