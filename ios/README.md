# VBazaar iPhone release

The two launch bakeries are Nuttime and Oranous Bakery. In the app, Explore opens the Iranian Pastry Rasteh. Both tours run inside the app for guests. Orders need verified phone sign-in and go to one bakery, with pickup or delivery notes and an order chat. Each bakery collects its own payments.

## Release configuration

Create or select the separate VBazaar iOS app record in App Store Connect under the existing Apple team. Register its explicit bundle identifier. `app.vbazaar.ios` is the identifier used for local simulator builds. Set the identifier actually registered for VBazaar as the `VBAZAAR_BUNDLE_ID` GitHub Actions repository variable. Set `VBAZAAR_BASE_URL` if this build should use a separate HTTPS staging deployment. The default is `https://vbazaar.app`.

Set these GitHub Actions secrets using the signing credentials for the Apple team.

| Secret | Value |
| --- | --- |
| `APPLE_TEAM_ID` | The Apple Developer team identifier |
| `ASC_KEY_ID` | App Store Connect team API key ID |
| `ASC_ISSUER_ID` | App Store Connect team API issuer identifier |
| `ASC_KEY_P8` | Contents of the team API key's `.p8` file |

Deploy the website API and configure its existing private R2 storage, the two live store records, and `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_VERIFY_SERVICE_SID` for phone verification. Set `VB_SHOPPER_SECRET` to a strong, persistent random secret. The existing `STORE_SECRET` or `ADMIN_TOKEN` can serve as fallbacks. Set up Twilio Verify's destination and fraud controls for the pilot market. Keep real merchant credentials and API keys in their respective secret stores.

## TestFlight and App Review

1. Run **VBazaar iPhone** in GitHub Actions and enter the desired app version. The workflow uses GitHub’s `xcode-27` runner and checks that the archive uses iOS SDK 27 or later. A manual run archives and uploads for TestFlight. Pushes and pull requests compile for the simulator.
2. Once Apple processes the build, assign it to the internal TestFlight tester group for VBazaar. Test on an iPhone using the actual TestFlight build.
3. As a guest, open **Explore → Iranian Pastry Rasteh**. Open Nuttime and Oranous Bakery. For each, play and interact with **Shelf Tour** and **Free Tour**, tap a product and return to the store. Try pastry search across both shops.
4. Verify phone sign-in, a test pickup or delivery order with each bakery, an owner reply, and the shopper reply. Verify the shop password, product edits, a photo and product assignment for an existing shelf, and a tour-update request with the operators' cooperation.
5. After approval of the TestFlight build, select that build in App Store Connect, supply the App Review notes, and submit it. Provide reviewer access for the signed-in order and owner features. Include the guest path to the four tours in the notes.
