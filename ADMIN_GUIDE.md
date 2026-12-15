# ClinicBill admin guide

For the person who looks after ClinicBill at the hospital: installing it, adding staff, keeping the data safe, and fixing common problems. You do not need to be a programmer, but you should be comfortable typing a few commands.

## 1. What you need

- One PC that stays on during working hours: Windows 10 or 11, or Ubuntu, with at least 2 GB of free memory and some disk space.
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed (on Ubuntu: Docker Engine with the compose plugin).
- Internet **once**, to download the program the first time. After that ClinicBill works without internet.
- Other computers in the clinic that can reach this PC over the clinic's network (Wi-Fi or cable). They only need a web browser.

Give this PC a fixed address on the clinic network (ask whoever set up your router), for example `192.168.1.10`. If the address changes, the other computers lose the link.

## 2. Install

Open a terminal (on Windows, PowerShell) in the folder where you want ClinicBill and run:

```bash
git clone https://github.com/Vikash-Prajapat-dev/clinicbill.git && cd clinicbill
cp .env.example .env
docker compose up -d
```

On Windows PowerShell, use `copy .env.example .env` for the second line.

**Before the third command**, open the file `.env` in Notepad and replace every `change-me`:

| Setting | What to put |
| --- | --- |
| `POSTGRES_PASSWORD` | A long password of letters and digits only. |
| `DATABASE_URL` | The same password in place of `change-me`. It is used only when running outside Docker, but keep it matching. |
| `AUTH_SECRET` | A long random text. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`, or type 40 random characters. |
| `APP_URL` | The address other computers use, for example `http://192.168.1.10:3003`. |
| `BACKUP_PASSPHRASE` | 12 or more characters. **Write it down somewhere other than this PC.** Without it a backup cannot be opened. |

Leave `DEMO_MODE=false`. ClinicBill refuses to start while `AUTH_SECRET` is still `change-me`.

The first start downloads and builds everything and can take several minutes. When it finishes, open `http://localhost:3003` on this PC, or `http://<this PC's address>:3003` on another. `http://localhost:3003/api/health` should answer that it is healthy.

### Create the first admin

Do **not** load the demo data on a real install: the sample bills can never be deleted. Create your own admin instead:

```bash
docker compose exec -e ADMIN_NAME="Your Name" -e ADMIN_PHONE=9XXXXXXXXX -e ADMIN_PASSWORD="a-long-password" app npm run create-admin
```

Sign in with that mobile number and password, then fill in **Hospital settings**: name, address, phone, registration number and the footer. These print on every bill.

### Trying it first with sample data

To explore with invented patients and bills, run `docker compose exec app npx prisma db seed` on a **practice** install. It only works on an empty database. The sample logins are in the README (password `ClinicBill@123`). Do not bill real patients on an install that has sample data.

## 3. People and roles

Add staff under **Users**. Each person has their own mobile number and password. Never share one login.

| Role | Can do |
| --- | --- |
| **Clerk** | Make OPD bills, admit patients, add charges, take advances, make interim and final bills, collect dues, print receipts. May cancel their own bills from the same day. Discounts up to their limit. |
| **Accounts** | Collect dues and advances, give refunds, close the day, see reports and exports. Cannot make bills. |
| **Admin** | Rate list, users, hospital settings, discount limits, audit log. Can also bill, admit, cancel any bill, give refunds, close the day and see reports. Approves discounts above a clerk's limit. Does not collect dues or advances. |
| **Doctor** | Optional role for a doctor's own consultation counts. |

Things to know:

- You cannot change your own role, status or password on the Users screen, so there is always an admin left. Everyone changes their own password under **My account**.
- People are **deactivated**, never deleted. A deactivated person is signed out at once. Resetting a password signs that person out everywhere.
- A mobile number cannot be changed after the person is added. Deactivate them and add them again.
- Five wrong passwords lock that number for 15 minutes. Restarting ClinicBill clears the lock.
- Sessions end after 12 hours.
- **Discount limits** are set in Hospital settings (a clerk starts at 10%). A bigger discount needs an admin to type their own mobile number and password on the bill. This is recorded in the audit log.

## 4. The rate list

Under **Rate list** you add and change services with a category, a price and an active switch. Services are deactivated, never deleted, so old bills keep their original prices.

- **Import:** a CSV file (UTF-8) with a header row. ClinicBill shows a preview first and imports all rows or none. It matches on category plus English name and never removes anything.
- **Export:** download the list as CSV, edit it in a spreadsheet, import it back.
- **Rate board:** a printable list in English and Hindi to put up at the counter.

A new price applies to new bills only. Existing bills never change.

## 5. The daily routine

1. Clerks bill patients. A printed bill cannot be edited. If it is wrong, cancel it with a reason and make a new one. Cancelled bills stay visible and are left out of totals.
2. A part payment leaves a due. The **Dues** screen lists them and collects the whole balance in one click.
3. At the end of the day the cashier opens **Day close**, counts the cash and enters it. If it differs from the expected amount, a note is required. **Closing is final**: it cannot be reopened or changed.
4. **Reports** show collection by payment mode, category and doctor. The Bills CSV and Tally CSV exports are for the accountant. The Tally file has not been tried in Tally, so check it with your accountant before relying on it.
5. The **Audit log** (admin only) lists every bill, cancellation, refund, price change and export.

Bill numbers look like `CB/2026-27/0001`: they run by financial year (April to March) with no gaps.

## 6. Backups: do this properly

ClinicBill saves an encrypted copy of the database into the `backups` folder once a day (or as soon as the PC is next on) and keeps 14 days. This only works if `BACKUP_PASSPHRASE` is set.

- Check it: `docker compose ps backup` should say **healthy**. Unhealthy means there is no backup from the last 26 hours.
- Back up right now: `docker compose run --rm backup now`.
- **Copy the `backups` folder to a pen drive or another PC every week.** A backup on the same disk does not survive a broken disk.
- Keep the passphrase away from this PC and away from the pen drive.

To restore (this **replaces** the current data with the backup's):

```bash
docker compose stop app
docker compose run --rm backup restore /backups/clinicbill-YYYY-MM-DD_HHMMSS.dump.gpg
docker compose start app
```

Practise a restore on a spare PC once, before you need it.

## 7. Updating ClinicBill

Take a backup first, then:

```bash
git pull
docker compose up -d --build
```

Database changes are applied automatically when it starts.

## 8. Using it as an app (optional)

On the billing PC, press **Install app** at the top of any screen. On other computers and phones, browsers only allow this over HTTPS. The README section "Install as an app" explains how to switch on HTTPS and trust the certificate on each device. Skip it if staff are happy using the browser.

## 9. Patient privacy

ClinicBill keeps a patient's name, mobile number, age, sex and an optional address, and no medical notes. A consent notice is shown at registration. Under India's Digital Personal Data Protection Act, 2023 the hospital is responsible for this data; ask your own adviser what that means for you.

After `RETENTION_DAYS` (default 90, smallest 30) with no bill, payment or stay, and nothing owed either way, a patient's name, mobile number and address are removed automatically. Bill numbers and amounts stay. **This cannot be undone** except by restoring a backup. A returning patient is registered again. Exporting or deleting one patient's data on request is not built yet.

Keep the PC physically safe, lock it when you step away, and do not let staff share logins.

## 10. When something goes wrong

| Problem | Try |
| --- | --- |
| Page will not open | On the billing PC run `docker compose ps`. Everything should be "Up". Start it with `docker compose up -d`. Is Docker Desktop running? |
| Works on the billing PC but not on others | Wrong address, or the Windows firewall is blocking port 3003. Use the PC's current address and allow Docker through the firewall. |
| "Set AUTH_SECRET in .env" | `.env` still has `change-me`. Edit it, then run `docker compose up -d`. |
| Someone is locked out | Wait 15 minutes, or run `docker compose restart app`. |
| Every admin has forgotten their password | If another admin exists, they can reset it. If you are locked out entirely, ask your technical person; do not delete the database. |
| Backups say unhealthy | Check `BACKUP_PASSPHRASE` is 12 or more characters, then run `docker compose logs backup`. |
| Wrong cash on a closed day | A closing cannot be changed. Write the difference in the next day's note and tell your accountant. |
| A bill is wrong | Cancel it with a reason and issue a new one. |
| Slow or odd behaviour | Run `docker compose restart`, then `docker compose logs app --tail 100` and send the output to your technical person. |

To stop everything cleanly run `docker compose stop`. **Never** run `docker compose down -v`: it deletes the database.
