# Cake Box Planner – desktop app (Version 1.0.0)

This folder is the complete source of the Cake Box Planner desktop app for **Mac** and **Windows**.
Colleagues only ever see the finished installers; this guide is for **you (the person who publishes the app)**.

## What colleagues get
| | Windows | Mac |
|---|---|---|
| Installer | `Cake-Box-Planner-Setup-1.0.0.exe` – double-click, it installs itself (no admin password, adds a desktop icon) | `Cake-Box-Planner-1.0.0-arm64.dmg` (Apple-chip Macs) or `…-x64.dmg` (Intel Macs) – open it, drag the app into *Applications* |
| Updates | “Version X is available – Update now” appears inside the app; one click downloads it and “Restart & install” finishes it | Same prompt. See *Mac note* below |

## Where colleagues’ data is kept (and why updates never erase it)
Everything (calendar notes, images, documents, voice notes, templates, users) is stored **on each colleague’s own computer**, outside the app:

* Windows: `C:\Users\<name>\AppData\Roaming\Cake Box Planner\`
* Mac: `~/Library/Application Support/Cake Box Planner/`

Installing an update replaces only the program. That data folder is never touched, and uninstalling does not delete it either.
As extra protection, the first time a new version starts it copies all data into a `backups` folder inside that location (the last 5 are kept), and every save keeps a `.bak` copy of the previous file.
**Rule for all future versions: never change `app.setName('Cake Box Planner')` in `main.js` or the `appId` in `package.json` – that folder is named after them.**
Colleagues can open the folder from the app menu: *Open data folder*.

## One-time setup (about 20 minutes, no coding)
1. Create a free account at **github.com** and click **New repository**. Name it `cake-box-planner` and choose **Public** (needed so colleagues’ apps can read updates without passwords – the planner contains no private information).
2. Open `package.json` in this folder and replace both places that say `YOUR-GITHUB-USERNAME` with your GitHub username (the `repository` line and the `publish` section). Save it.
3. On the new repository page choose **uploading an existing file** and drag in **everything inside this folder** (including the hidden `.github` folder – if your computer hides it, use GitHub Desktop at desktop.github.com instead, which uploads everything).
4. In the repository go to **Settings → Actions → General → Workflow permissions**, choose **Read and write permissions**, and Save.

## Publishing a version (do this for 1.0.0 and for every update)
1. Open the repository’s **Actions** tab → **Build installers** → **Run workflow** (green button). Wait about 10 minutes.
2. Go to the repository’s **Releases** page. A **draft** release called `v1.0.0` now contains the Windows installer, the Mac installers and the update files. Check it, then click **Publish release**.
3. Send colleagues the link to that Releases page (or send them the files). Windows users download the `.exe`; Mac users download the `.dmg`.

## Releasing an improved version
1. Make the changes (ask Claude to update `src/index.html` – this is the whole interface).
2. Raise the number in `package.json`: `1.0.0` → `1.0.1` for small fixes, `1.1.0` for new features, `2.0.0` for big changes. The number must always go **up**.
3. Upload the changed files to GitHub, then repeat *Publishing a version*. Within a few hours (or at next start) every colleague’s app shows **“Version 1.0.1 is available”**.

## Turning on signing (removes the warnings and enables automatic Mac updates)
Signing needs accounts and certificates that only **you / Cake Box** can buy – nobody can create them for you. Everything else is already set up: once you add the details below as **secrets**, the next build signs automatically. (Never paste these into an email or chat – only into GitHub: repository **Settings → Secrets and variables → Actions → New repository secret**.)

### Mac (about £79 per year, plus 1–2 days waiting for Apple)
1. Join the **Apple Developer Program** at developer.apple.com/programs (as Cake Box Ltd you will need a free D-U-N-S number for the company; enrolling as an individual is quicker but shows your own name).
2. On a Mac, open **Xcode → Settings → Accounts** (or developer.apple.com → Certificates) and create a **“Developer ID Application”** certificate. In **Keychain Access**, right-click it → **Export** → save as `cakebox.p12` with a password.
3. Turn that file into text: in Terminal run `base64 -i cakebox.p12 | pbcopy`.
4. At appleid.apple.com → Sign-In and Security → **App-Specific Passwords**, create one called “Cake Box builds”.
5. Add these five secrets: `MAC_CERT_P12_BASE64` (the pasted text), `MAC_CERT_PASSWORD` (the .p12 password), `APPLE_ID` (your Apple ID email), `APPLE_APP_SPECIFIC_PASSWORD` (from step 4) and `APPLE_TEAM_ID` (10 characters, shown at developer.apple.com → Membership).
Result: Macs open the app with no warning, and **Update now** updates the app by itself.

### Windows (about $9.99 per month with Microsoft “Artifact Signing”, formerly Trusted Signing)
Microsoft currently offers this to **organisations in the UK, EU, USA and Canada** (the name must match the registered company, e.g. at Companies House). Eligibility rules have been changing, so check at azure.microsoft.com/products/artifact-signing before paying.
1. Create an Azure account, then an **Artifact Signing account**, complete **identity validation** for Cake Box (takes a few days), and create a **certificate profile** (Public Trust).
2. In Azure create an **app registration** (a robot login) with the role *Artifact Signing Certificate Profile Signer* on that account, and a client secret for it.
3. Add these secrets: `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` (from the app registration), `AZURE_ENDPOINT` (the regional address shown on your signing account, e.g. `https://uks.codesigning.azure.net`), `AZURE_ACCOUNT_NAME`, `AZURE_PROFILE_NAME` (your certificate profile) and `AZURE_PUBLISHER_NAME` (the company name exactly as on the certificate).
Result: the installer is signed, so “Windows protected your PC” stops appearing (a brand-new publisher can still see a milder prompt for a short while until Windows has seen the app installed by enough people).
An ordinary certificate from another seller also works, but these are now sold on hardware tokens and cannot be used by GitHub’s build servers; the service above is the simplest route.

> Signing could not be tested from here because it needs your private accounts. The first signed build is therefore worth checking: if something is mistyped, the **Actions** page shows a red cross and the reason, and nothing is released to colleagues (the release is only a draft until you publish it).

## Until signing is switched on
* **Windows:** the installer may say *“Windows protected your PC”*. Click **More info → Run anyway**.
* **Mac:** right-click the app → **Open → Open** (newer macOS: *System Settings → Privacy & Security → Open Anyway*). Once only. **Update now** opens the download page and colleagues install the new `.dmg` over the old app – their data is not affected.

## Other things to know honestly
* **AI features** (Translate, “Create a better version”) need an Anthropic API key, entered once under *AI connection…* in the app menu and stored encrypted on that computer. The first time someone uses an AI button, the app asks for it. Usage is billed to whoever owns the key.
* **Data from the browser version** does not transfer automatically – the desktop app starts empty.
* The password sign-in is a lock on that computer, not bank-grade security.
* Passwords cannot be recovered; a forgotten password means erasing that user’s data on that computer.

## For developers
```
npm install
npm start          # run the app locally
npm run dist       # build installers for the current computer into dist/
```
