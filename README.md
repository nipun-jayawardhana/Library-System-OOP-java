# Library management

Requires JDK 17 or newer and Node.js with npm. The website uses the Java backend for accounts, catalog records, members and loans.

## Run in Windows CMD

Start the backend from the project directory. Set the administrator email to an address you control, then register that same address in the website. Other registrations become ordinary student members. No public form can grant administrator privileges.

```cmd
cd /d "D:\projects\library managementOOP"
set LIBRARY_ADMIN_EMAIL=you@example.com
if not exist build mkdir build
javac -d build com\library\*.java
java -cp build com.library.AuthServer
```

In a second CMD window:

```cmd
cd /d "D:\projects\library managementOOP\frontend"
npm install
npm run dev
```

Open http://localhost:3000. Choose **Create an account**, select **Student** or **Staff**, and enter your full name, unique email and matching passwords (8–128 characters). Verify your email before signing in. Each account gets its own linked member and loans. Multiple independent accounts are supported; signing out lets another user sign in.

Staff registration creates a pending request. The account keeps the student borrowing limit until an administrator opens **Members Directory** and chooses **Approve staff registration**. Approval raises the borrowing limit to 10 and never grants administrator access. Existing accounts are preserved and receive linked members when upgrading; use **Resend verification email** to verify an older account.

## Register multiple members

As an administrator, open **Register Member**, expand **Register multiple members**, and enter one member per line:

```text
S101 | Alice Smith | student
T101 | Sarah Jones | staff
```

Submit **Register all members** to add between 1 and 50 records in one transaction. IDs must be unique, names cannot be blank, and types must be student or staff. An invalid/duplicate row rejects the whole batch without saving partial records. These are library member records; each person creates their own login through the account registration form.

## Verification and password recovery

Without SMTP settings, the local development server writes email messages to `data/outbox/`. Open the newest text file for your email address and paste its verification/reset link into the browser. This is a development outbox, not actual email delivery; keep it private and do not serve the data directory over HTTP.

**Forgot password?** sends a one-time reset link. **Resend verification email** sends another verification link. Links expire after 30 minutes, cannot be reused, and a newer link invalidates the previous one for the same purpose. A password reset invalidates the account's existing sessions. Recovery responses do not disclose whether an email is registered.

For real email delivery, set these variables in the backend CMD window before starting Java:

```cmd
set SMTP_HOST=your-smtp-host
set SMTP_PORT=465
set SMTP_FROM=your-sender@example.com
set SMTP_USER=your-smtp-username
set SMTP_PASSWORD=your-smtp-password
```

The mail transport uses implicit TLS with certificate/hostname validation (typically port 465), not STARTTLS on port 587. Actual delivery needs working provider credentials; local tests exercise the outbox transport.

## Permissions and storage

- Administrators add catalog items, register student/staff members, manage anyone's loans and reset demo data.
- Ordinary members browse the shared catalog, see only their own member details and manage only their own loans. Student accounts and pending staff requests have a borrowing limit of 3; approved staff members have a limit of 10.
- Java enforces permission checks, input validation, duplicate IDs, borrowing limits and item availability. Changing browser controls does not bypass these rules.
- Accounts, verification state, member links, books, magazines and loans persist together in `data/accounts.properties`. Updates use a temporary file and atomic replacement when supported. This is a local file store, not a SQL database. Back up the file and run only one backend against it.
- Passwords use salted PBKDF2 hashes. Verification/reset tokens are hashed in the state file. Browser sessions use HttpOnly/SameSite cookies and expire after eight hours or a backend restart.
- Authentication requests have per-address and per-email rate limits over a 15-minute window. Counters are in memory and reset on restart.
- Refreshing, signing out or restarting the backend does not delete library records. The administrator's **Reset demo data** button replaces catalog records and clears loans after confirmation; login accounts and their linked members are kept.

## Tests and deployment notes

```cmd
node tests/auth.test.cjs
node tests/frontend.test.cjs
node tests/connection.test.cjs
cd frontend
npm run build
```

Integration tests cover multiple account types, staff approval, atomic bulk registration, migration, verification, recovery, persistence, permissions, privacy, borrowing limits, sessions, rate limiting and the console reset. Frontend tests cover rendering/escaping, role visibility, bulk parsing/submission, repeated-submit protection, preserved loan selections and server-backed mutations. Browser click-through validation may depend on local browser connectivity.

This application defaults to a loopback-only development backend. `APP_ORIGIN` defaults to `http://localhost:3000`; set it to the exact public HTTPS origin if deploying behind a same-origin reverse proxy. An HTTPS origin also enables Secure session cookies. A deployed host must proxy `/api` to Java and serve the frontend build; Vite's development proxy does not configure production hosting. Configure equivalent CSP/security headers and mail delivery at deployment. The production bundle alone is not a running backend.

The original console demo is available with `java -cp build com.library.Main`. It is separate from the web backend and keeps its own temporary demo data; its reset option now clears existing records before reseeding.
