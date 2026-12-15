# Google Sheets sync (optional)

The app works fully on its own: everything is saved on the phone. Set this up if you want
Dan's and Carrie's phones to share data, and to get a live spreadsheet of every day and workout.

This is a **new** backend. It doesn't touch the old Apps Script URL used by the original pages.

## Setup (about 5 minutes, once)

1. Create a new Google Sheet, e.g. "75 Hard Log".
2. In the sheet: **Extensions → Apps Script**. Delete what's there, paste in [`Code.gs`](Code.gs), save.
3. In the function dropdown choose **setup** and press **Run**. Approve the permissions.
   Open **Execution log** and copy the line `Sync passcode (TOKEN): xxxxxxxx`.
   (To choose your own passcode: Project Settings → Script Properties → set `TOKEN`.)
4. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone** (the passcode is what protects it)
   - Deploy, then copy the **Web app URL** (ends in `/exec`).
5. On each phone: open the app → **More → Google Sheets sync**, paste the URL and the passcode, tap **Sync now**.

The sheet gets three tabs: **Daily Log** and **Workouts** (readable, good for charts or sharing with a coach)
and a hidden **Records** tab the app uses to merge changes. Don't edit Records by hand.

## How syncing works

- Every day, workout, profile and the grocery list is a separate record with its own "last changed" time.
- When phones sync, the newer copy of each record wins. One phone can't wipe out another's day.
- Changes made offline are kept and sent the next time the app is online.
- Progress photos never leave the phone.

## Updating the script

After editing `Code.gs`: **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**.
The URL stays the same.
