# Folio

A local, passwordless notes demo. React, TypeScript, Tailwind CSS, Express and SimpleWebAuthn run on one origin. No database or external accounts are needed.

## How passkey sign-in works

**First visit.** Choose a username and save a passkey on your device or a nearby phone. Folio stores the credential ID and public key with your account. Your passkey provider keeps the private key.

**Return visit.** Select **Sign in with passkey**. Your browser can use a local passkey or ask a nearby phone to sign a fresh challenge. Folio identifies your account from the credential, so you can skip the username.

![Nearby iPhone sign-in. The browser gets a challenge from Folio, the phone checks proximity and signs after approval, and Folio verifies the response before opening the notebook.](docs/passkey-flow.svg)

## Run locally

Use Node.js 22.13 or newer and npm. Clone the repository over SSH and start the development server.

```sh
git clone git@github.com:aaron-trung-hoang/folio-passkeys.git
cd folio-passkeys
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in a regular browser window. Use that exact hostname. If the port is in use, run `PORT=5180 npm run dev` and open http://localhost:5180 instead. For a compiled frontend, run `npm run build` followed by `npm start`.

## Try it with an iPhone

1. Enable Bluetooth and internet access on the phone and computer. Keep them close.
2. On the computer, choose **Create account**, pick a username, and select **Create passkey**.
3. In the browser prompt, look for **Other options** or **Save on another device**. Choose a phone and scan the QR code with the iPhone camera. Approve on the phone.
4. Write and save a note. Sign out, then choose **Sign in with passkey**. No username is required.
5. Choose a nearby phone in the browser prompt and scan the QR code if one appears. Approve with Face ID, Touch ID or the device passcode. The note should reappear on the computer.

The browser controls the passkey picker, the QR code and the Bluetooth proximity check. Folio never scans for devices. Labels and available options vary. A synced passkey may be available directly on the computer. See [Apple’s passkey guide](https://support.apple.com/guide/iphone/iphf538ea8d0/ios).

If the device or browser does not support the flow on localhost, use a trusted HTTPS test domain. Run the built app with `ORIGIN=https://notes.example.com npm start` using your own domain. A local TLS reverse proxy must forward requests to localhost on the selected port with the original Host header. Register again under the new hostname. Never expose the development server to the internet.

## Scope and privacy

- One discoverable passkey per account. Verification checks the origin, relying party ID, single-use challenge, and user verification. Attempts expire after two minutes. HTTP-only sessions expire after eight hours or at sign-out.
- Notes are plain text held in server memory and displayed in the signed-in browser. Use sample data. This demo has no end-to-end encryption, recovery mechanism, or durable storage.
- Restarting the server clears accounts, notes, challenges, and sessions. A saved passkey may remain in your password manager. Create a fresh account and remove the old demo passkey there if needed. Other localhost apps may also have passkeys, so check the account name.
- The backend listens on loopback. Keep the demo private. It has no provisioning controls or public-service rate limits.

## Checks

`npm run build` type-checks the client, server and tests before building the frontend. With Google Chrome installed, run `npm test`. Playwright starts a separate server on port 5198 and uses virtual WebAuthn authenticators. Physical Bluetooth, the system picker, and iPhone approval require the manual steps above.
