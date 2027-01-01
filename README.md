# Shortlist

A single-user job tracker and application assistant for macOS. Run locally with Node 24+, Google Chrome, and a signed-in Codex CLI on your PATH. Tested with Node 26. Set CODEX_BIN to the executable path if needed.

## Hosted workspace

Try the [interactive demo](https://shortlist.oddfolder.com/demo) with fictional jobs. It resets on reload. For your own tracker, quit any other Shortlist server or Mac app. Run this command each time you want to work in the hosted page.

```sh
npx @oddfolder/shortlist@latest --web
```

Open [Connect your Mac](https://shortlist.oddfolder.com/app) in Chrome, choose Connect and allow local network access. Paste the private code from Terminal into the workspace. Keep the terminal open. Reloading requires the same code. Control-C stops the server and invalidates the code. Close the tab to clear the displayed data. If your browser blocks embedded loopback connections, use Open locally.

Only --web opts into embedding at https://shortlist.oddfolder.com. The personal dashboard is a separate loopback document. It signals readiness to the parent, never sending the pairing code or tracker data. The public website can serve different content in future, so only enter codes on a trusted page. Use the direct local URL for independent access. The default CLI and desktop modes keep their existing local-only behavior without the extra pairing step. People using the same macOS login share the same local files. This is not a cloud backup or cross-device sync service.

For development, `npm run site` builds only the public pages and sample dashboard into .site. Deploy only that output. Run `npm run build && npm test` before publishing the CLI. The two-workspace browser test uses temporary files and two separate ports.

## Quick start

Run `npx @oddfolder/shortlist` and open http://127.0.0.1:4317. For optional voice transcription, run `npx @oddfolder/shortlist --setup-voice` once. The npm launcher keeps the voice installation in ~/.shortlist/voice across upgrades.

## From source

Double-click Shortlist Web.command or run `npm ci && npm start` and open http://127.0.0.1:4317. Keep the server running while working. Stop with Control-C.

## Web app

Open http://127.0.0.1:4317 in a browser on this Mac. The web launcher starts the local service if needed. If the desktop app started it first, leave the Mac app running or restart using the web launcher when it closes. Both versions share the local tracker. Reload to pick up edits made in another window.

The connection indicator opens the Codex and Chrome status screen. A signed-out user can choose Sign in with ChatGPT to run the official Codex CLI browser login. Shortlist checks the login status and does not receive browser cookies or request a password. This authorizes local Codex operations. The tracker itself is for one trusted Mac user and has no separate identity gate. Never expose the local port to other computers.

The dashboard controls Playwright on the same Mac. Chrome opens a separate session, without your normal site's cookies. Switch back to Shortlist after signing in to the employer, and rescan. The app does not press Submit. Leaving the web tab open does not keep the local service running after its launcher exits.

## Workflow

1. Open My profile. Answer or skip 20 voice prompts. Save each response by continuing. Add factual details and upload a text-based PDF, DOCX or TXT résumé up to 8 MB. Check the extracted text.
2. Find jobs searches the public web through Codex using the visible query. Verify the employer and posting. Alternatively choose Add job and enter the employer and HTTPS link. Save the job to track it.
3. Expand Prepare application and choose Open & scan. Shortlist opens a separate Chrome session. Navigate to the form there and rescan if necessary. Ashby posting links go directly to the application path. A rescan may replace edits. Only work with trusted sites.
4. Review detected questions and add manual questions where needed. Draft with Codex sends your profile, résumé text, job details and questions to Codex. It preserves nonempty answers. Clear an answer to regenerate it. Check facts, eligibility, lengths and every destination origin yourself.
5. Select the résumé checkbox where appropriate. Fill reviewed answers sends data into the open page, which may autosave immediately. Check all fields and submit yourself. Some portals use custom controls, new tabs, logins, CAPTCHA or multiple steps. Use manual entry for these. Reloaded servers need a fresh scan.
6. Set Applied after confirmation. Use the status filters, search, notes and dates to track progress. Use Inbox for mailbox updates. Other chats and scheduled application runs do not sync into this local tracker.

## Local data

The server binds to loopback. Jobs, answers, résumé and extracted text live in plain files under ~/.shortlist outside Git. Protect that directory and back it up before changes. SHORTLIST_HOME and PORT override the defaults. Do not expose the server to a network or shared account. Codex requests use your account and may consume usage. The app does not store API keys.

No application history is bundled.

## Tests

Run `npm run build && npm test` with Chrome installed. Tests use an isolated temporary profile, port 4369 and a mock form. `TEST_CODEX=1 npm test` also requests a live draft with fictional data.

## Application inbox

Open Inbox. Choose a connection method for each mailbox. Avoid connecting the same account twice. Shortlist supports one connection per method. The easiest route on macOS is Apple Mail if the account is already configured there.

- **Apple Mail** — Choose List Mail accounts, allow the macOS Automation request and select your account. This uses the local Mail app and an English-named Inbox folder. Automation permission is broader than read-only. The included script only lists accounts and reads the selected inbox. No password or provider registration is needed in Shortlist.
- **Gmail** — In [Google Cloud](https://console.cloud.google.com/), enable Gmail API, configure the Google Auth Platform audience and add your account as a test user if needed. Add the Gmail read-only scope and create a Desktop app OAuth client. Enter its client ID and desktop client secret locally in Inbox. Sign in and approve read access. [Google desktop OAuth guide](https://developers.google.com/identity/protocols/oauth2/native-app).
- **Outlook** — Register a client in [Microsoft Entra](https://entra.microsoft.com/) supporting organizational and personal Microsoft accounts. Add the **Mobile and desktop applications** platform and the exact redirect URI shown in Inbox (default http://localhost:4317/oauth/outlook). Add delegated Microsoft Graph User.Read and Mail.Read. Enter only the application client ID. The app also requests offline_access for refresh. Organizations may restrict consent. [Microsoft authorization code guide](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow).

Direct sign-in uses authorization codes with PKCE. Client settings and refresh tokens for direct connections live in macOS Keychain, with access tokens used in memory. Never paste your mailbox password or share client secrets. The local server must keep running for the browser callback and background polling.

### Checking mail

Shortlist looks back 90 days initially, then checks every 15 minutes with a one-hour overlap. Sync now runs an immediate check. Large mailboxes may need several passes. Gmail searches likely recruiting terms (including archived messages). Graph checks the Inbox. Apple Mail checks likely subjects and senders in the selected Inbox. Inbox access is broader than job mail. No messages are sent, marked as read, modified or forwarded to Codex.

Rules inspect English subjects and short previews locally. The app stores matches in mail.json next to state.json, including snippets, sender, subject, message links where available and deduplication keys. Protect these files as personal data. The linked provider message may require switching accounts. Rules can miss messages and suggest incorrect stages. Check the original and the job, especially for ambiguous names, repeated applications, older messages and closed roles. Mail is evidence of a communicated update, not a live employer portal status.

Clear receipt confirmations for matching jobs already marked Applied appear in History. Otherwise select the right job and stage and click Update job, or dismiss. History allows review again. Disconnect removes the local account, stored credentials and that connection's email history, keeping applied job edits. Revoke provider consent separately through account settings, or macOS Automation permissions for Apple Mail.

The test suite simulates provider responses, Mail accounts, and the credential store. It never needs a real mailbox.

## Action required

Use the dashboard alert or open http://127.0.0.1:4317/#actions. Required empty fields, missed facts after drafting, invalid options and answers over a character limit surface here. Answer later flags optional blank questions. Save answer updates only that application. Reopen the job to review and fill it.

Detected personal declarations, signatures and unassisted writing are excluded from automatic answers and browser filling. Complete these on the employer site. Mark done records local progress only. Reopen personal steps from the job. Detection depends on visible labels, instructions, controls and the draft response. Review custom controls and site rules yourself. Rescanning can replace detected fields and reopen personal steps. Separate chat reminders are local, can be reopened and do not change application counts. Shortlist does not monitor external chats or execute their scheduled tasks.

## Voice interview

Open http://127.0.0.1:4317/#voice in Chrome. On a fresh checkout, run `npm run setup-voice` first. This Mac setup uses Apple command line tools, Python 3, a local whisper.cpp build and the English base model in the ignored .data/voice directory. It downloads the compiler helper if CMake is missing. macOS speech synthesis reads the questions.

Choose **Start voice interview** to hear the question and start listening after playback. Allow microphone access when prompted. **Record answer** skips playback. Tap **Finish answer** when done, or recording stops after three minutes. Edit the transcript and choose **Save & hear next** or **Save & exit**. Re-recording replaces the current text on success. Switching tabs while recording cancels the take. Typing is available if the microphone is off.

Microphone audio is sent only to the loopback server and passed in memory to the local transcription process. Only saved text becomes part of the profile. As with typed answers, later application drafting sends profile text to Codex. Work details and résumé upload remain separate. The voice test uses synthetic speech and a simulated microphone in a temporary profile.

## Mac desktop app

You can install a local build in `~/Applications/Shortlist.app`. Launch it from Finder or Spotlight. It uses an AppKit window with NSGlassEffectView and WKWebView, a bundled Node service and the local voice model. Data remains in ~/.shortlist. External links and sign-in pages open in your default browser. Leave the app open for mail checks. Quitting stops the service that the app starts. If you started a separate development server first, quit that process separately.

Use ⌘1 through ⌘4 for Applications, Inbox, Action required and My profile. ⌘F focuses search, ⌘N creates a job, and Escape closes a dialog. The interface respects Reduce Motion and Reduce Transparency.

To build a new bundle on macOS 26 with Apple Command Line Tools installed, run `npm ci` and `npm run build-mac`. The build script places a locally ad-hoc signed app in .data/desktop. Quit the installed app before replacing it. This is a local build for the current CPU architecture. It has not been notarized for distribution. Chrome and Codex are still required for portal automation and AI features.
