# Amber Café · QR Time Clock

Employees scan one printed QR code at the café to **clock in** and **clock out**.
Every Clock Event is saved in a **Google Sheet** that only the Owner can open.

There are no servers or monthly costs. It runs on your Google account with Google Apps Script.

```
 Printed Café QR ──scan──▶ Clock page on the Employee's phone
                              │  sends: who (phone token), GPS location, network IP
                              ▼
                      Google Apps Script (runs as the Owner)
                              │  time = Google's clock (not the phone's)
                              ▼
                      Google Sheet: ClockEvents → Shifts → Weekly Summary
```

**How cheating is limited.** Anyone can photograph the QR, so the QR itself proves nothing. Each Clock Event is checked two ways:

1. **Location:** the phone must be within **100 m** of the café. Phone GPS indoors can't measure 5 m reliably, so 100 m is the realistic limit.
2. **Café Wi-Fi:** the phone's network IP must match the café's internet connection.

If a check fails, the Clock Event is **still saved, but Flagged ⚠️** for the Owner to review. A GPS glitch never stops someone being paid for real hours.

Words used in this project (Clock Event, Shift, Open Shift, Flag, Correction…) are defined in [CONTEXT.md](CONTEXT.md).

---

## Setup (about 30 minutes, once)

You only need a computer with a Google account. Use the account the Owner will keep. The Sheet and the data live there.

### 1. Create the Sheet and paste in the code

1. Go to [sheets.new](https://sheets.new) and name the Sheet **Amber Café Time Clock**.
2. Menu **Extensions → Apps Script**. A code editor opens.
3. Delete everything in `Code.gs`, then rename it to `Config` (click ⋮ next to the file → Rename).
4. For each file below, click **＋ → Script** (or **＋ → HTML** for `.html` files), type the name *without* the extension, and paste the file's full contents from this repo's `src/` folder:

   | In the editor | Paste from |
   |---|---|
   | `Config` (script) | `src/Config.js` |
   | `Logic` (script) | `src/Logic.js` |
   | `Data` (script) | `src/Data.js` |
   | `Web` (script) | `src/Web.js` |
   | `Owner` (script) | `src/Owner.js` |
   | `Index` (HTML) | `src/Index.html` |
   | `QrDialog` (HTML) | `src/QrDialog.html` |

5. Click ⚙️ **Project Settings**, tick **Show "appsscript.json" manifest file**, go back to the editor, open `appsscript.json` and replace it with `src/appsscript.json`.
6. Click 💾 **Save**.

> Developers can use [`clasp`](https://github.com/google/clasp) instead of copy-paste. See [For developers](#for-developers).

### 2. Create the tabs

1. Go back to the Sheet and **reload the page**. A new menu **⏰ Time Clock** appears (it can take ~10 s).
2. Click **⏰ Time Clock → 1. Set up sheets (first time only)**.
3. Google asks for permission. Choose your account. You'll see *"Google hasn't verified this app"*. That's normal for your own script: click **Advanced → Go to Amber Café Time Clock (unsafe) → Allow**.
4. The tabs `Employees`, `ClockEvents`, `Corrections`, `Shifts`, `Weekly Summary` and `Settings` are created.
   The café location (14.4730087, 100.0980575) is already filled in on `Settings`.

### 3. Publish the clock page

1. In the Apps Script editor, click **Deploy → New deployment**.
2. ⚙️ **Select type → Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone**.
   (Employees don't need Google accounts. The page can only clock in a phone that has a valid setup link.)
4. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.
5. In the Sheet's `Settings` tab, paste it into **WEB_APP_URL**.

### 4. Find the café Wi-Fi IP address → `CAFE_IPS`

The clock page can't read the Wi-Fi *name*. Instead it checks the café's **public IP address**, which every device on the café Wi-Fi shares.

**Do this standing in the café:**

1. Connect your phone to the **café Wi-Fi**.
2. **Turn off mobile data** (so the phone can't use 4G/5G) and turn off any **VPN** or **iCloud Private Relay**.
3. Open **https://api.ipify.org** in the browser. It shows a number like `171.97.123.45`.
   (The clock page uses this same service, so this is exactly the number it will see.
   You can also open the clock page itself: the number appears at the bottom as *Network IP*.)
4. Put that number into **Settings → CAFE_IPS**.

**Does the IP change?** Many Thai home and shop plans (True, AIS Fibre, 3BB, NT) give a *dynamic* IP that changes after a router restart or every few days.

- Check the number once a day for a week. If it never changes, you're done.
- If it changes, every Clock Event gets Flagged *"Not on café Wi-Fi"* until you update it. You can:
  - update `CAFE_IPS` whenever it changes, listing old and new is fine: `171.97.123.45, 171.97.200.10`; or
  - ask your internet provider for a **fixed IP / static IP** (usually a paid business add-on); or
  - leave `CAFE_IPS` **empty**, which turns the Wi-Fi check off (only location is checked).
- If the café has two internet lines, list both IPs.

### 5. Print the Café QR

**⏰ Time Clock → Show Café QR to print → Print.** Stick it somewhere near the counter.

### 6. Add Employees

For each Employee:

1. In the `Employees` tab, type their **Name** in column B on a new row.
2. Click on that row, then **⏰ Time Clock → Create setup link for selected Employee**.
   An Employee ID like `EMP-01` and a **Setup Link** are created.
3. Send the link to that Employee **privately** (e.g. a LINE chat).
4. The Employee opens it **on their own phone**. It works **once**, and that phone is now theirs.
   (The link opens in Safari/Chrome automatically from LINE. If it opens inside LINE/Facebook, tap ⋯ → *Open in browser*.)

---

## Daily use (Employees)

1. Scan the Café QR with the phone camera.
2. Tap **Clock in** (เข้างาน) or **Clock out** (ออกงาน). The button you most likely need is highlighted.
3. Allow **Location** the first time the browser asks.

If the screen says **⚠️ flagged**, the Clock Event was saved anyway. The Owner will see why (no location, too far, not on café Wi-Fi).

Tapping the wrong button is refused with a clear message, for example *"You are already clocked in since 09:02."*

---

## For the Owner: reading the Sheet

| Tab | What it is |
|---|---|
| **ClockEvents** | Every Clock Event, exactly as recorded. Never edit this tab. Use Corrections. |
| **Shifts** | Each Clock-in paired with its Clock-out, with hours. Newest first. |
| **Weekly Summary** | Hours per Employee per week (Mon–Sun), with counts of problems and Flags. |
| **Corrections** | Your fixes. See below. |
| **Employees** | Staff list and setup links. |
| **Settings** | Café location, distance limit, Wi-Fi IP, web app URL. |

`Shifts` and `Weekly Summary` update **when you open the Sheet**, **every night at ~23:30**, and when you click **⏰ Time Clock → Refresh**.

**Shift Status values:**

- **Complete**: has both Clock-in and Clock-out.
- **In progress**: clocked in today, not out yet.
- **Open Shift: needs Clock-out**: a past day with no Clock-out (forgot). Add a Correction.
- **Needs Correction: …**: two Clock-ins in a row, or a Clock-out with no Clock-in.

**Flags** (in `ClockEvents`, `Shifts` and the Weekly count) mean a Presence Check failed:
`No location`, `GPS not accurate enough`, `Too far from café (… m)`, `Not on café Wi-Fi (…)`, `Network IP unknown`.

### Fixing mistakes with Corrections

Clock Events are never edited or deleted, so there's always an honest history. Add a row to **Corrections** instead, then click **Refresh**:

| Action | Employee ID | Date | Time | Event ID | Reason |
|---|---|---|---|---|---|
| Add Clock-out | EMP-01 | 2026-12-08 | 17:00 | | Forgot to clock out |
| Add Clock-in | EMP-02 | 2026-12-09 | 08:55 | | Phone battery died |
| Void Clock Event | | | | EV-20261209-231502-EMP-03 | Tapped Clock-out at home by mistake |

- To **change a wrong time**: *Void* the wrong Clock Event, then *Add* the right one.
- **Date** is `yyyy-mm-dd`, **Time** is `HH:mm` (24-hour). **Reason** is required.
- The **Check** column shows `✓ Applied`, or `⚠️ Not applied: …` with what to fix.

### Staff changes

- **Employee leaves:** set their **Status** to `Inactive`. Their phone stops working immediately, and their history stays.
- **New phone, or the phone "forgot" them** (browser data cleared): click their row → **Create setup link** again. The old phone stops working.

---

## Updating the code later

After pasting new code into the Apps Script editor: **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.**
Editing the existing deployment keeps the **same URL**, so the printed QR keeps working. Don't use *New deployment*, which makes a new URL.

## Known limits

- **The Wi-Fi check can be faked** by someone technical, because the phone reports its own IP. Location + Flags + your review are the real protection.
- **GPS** inside buildings is often ±20–50 m. That's why the limit is 100 m, not 5 m.
- The phone remembers its Employee in browser storage. Clearing browser data or using private/incognito mode means a new setup link is needed.
- Google Apps Script has daily quotas that are far above what one café with 20 staff needs.

---

## For developers

```
src/
  Config.js      tab names, headers, default settings
  Logic.js       pure logic: Presence Check, Corrections, Shift pairing, weekly totals
  Data.js        Sheet reading/writing
  Web.js         doGet + the functions the clock page calls (registerPhone, getStatus, clockIn, clockOut)
  Owner.js       ⏰ Time Clock menu: setup, setup links, refresh, QR
  Index.html     clock page (runs on Employees' phones)
  QrDialog.html  printable Café QR
tests/           node --test (no dependencies): logic + end-to-end flow on a fake Sheet
CONTEXT.md       domain glossary
```

- Run tests: `npm test` (Node 18+).
- Security model: functions ending in `_` can't be called from the page. Menu functions call `requireOwner_()`, which refuses anonymous web callers.
- Deploy with clasp instead of copy-paste: open the Sheet → Extensions → Apps Script → ⚙️ Project Settings → copy the **Script ID**, then:

  ```bash
  npm i -g @google/clasp && clasp login
  echo '{"scriptId":"<SCRIPT_ID>","rootDir":"src"}' > .clasp.json
  clasp push
  ```
