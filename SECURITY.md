# Security

ClinicBill handles billing records that include patient names and mobile numbers, so security reports are taken seriously.

## Reporting a problem

**Please do not open a public issue for a security problem.** Report it privately instead:

1. Open the repository's **Security** tab.
2. Choose **Report a vulnerability**.
3. Describe what you found, how to reproduce it, and what it could let someone do.

I will reply as soon as I can, usually within a few days. This is a small open-source project run by one person, so there is no bug bounty and no guaranteed fix time. A fix and a note in the release history are the most I can promise.

## What to include

- The screen or address (for example `/api/bills`) and the role you were signed in as.
- Steps to reproduce, and the result you expected against the one you got.
- Whether it works on the demo, on a normal install, or both.

Please test only on your own install. Do not use the public demo to probe for ways to read or change other people's data, and never enter real patient details there.

## Status of the project

ClinicBill is a **pilot release**. It has automated tests and server-side role checks on every route, but it has not had an independent security review. See the notice in the [README](README.md) before using it with real patient data.

## Good practice for hospitals running it

- Change every `change-me` value in `.env` and every demo password before real use.
- Use HTTPS (see "Install as an app" in the README) if more than one device is used.
- Keep `BACKUP_PASSPHRASE` somewhere other than the billing PC, and copy backups off the PC.
- Give each person their own login and deactivate people who leave.
- Keep the billing PC physically safe, and update ClinicBill when new versions are released.
