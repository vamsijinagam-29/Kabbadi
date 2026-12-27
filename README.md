# Nadimivalasa Kabaddi Tournament, Season 8

## Deploy
1. Unzip. On GitHub, create a **private** repository and upload the files and the `api` folder (not the zip).
2. On vercel.com: Add New > Project > import the repository > Deploy. No build settings needed.
3. In the project: Storage > add **Upstash Redis** (free plan) and connect it to the project.
4. Settings > Environment Variables: add `ADMIN_PIN` (use a long one, 8+ characters).
5. Deployments > Redeploy.

## Use
- Register: after collecting ₹400, enter the team and send the ticket on WhatsApp.
- Match day: Scan > Start camera > Confirm check-in > tick each verified player.

## Aadhaar
The app does not store Aadhaar numbers or photos, only a "verified" tick. Ask each player's consent,
scan the QR on their Aadhaar with UIDAI's official app, and match name and photo with the person.
