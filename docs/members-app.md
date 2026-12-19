# The members app and the Android app

The members app lives on your website at **www.ordolux.org/app**. It has five tabs: Home (news and the next events), Events, Prayer, Give and Me (log in, notifications). Members can add it to their phone's home screen from the browser, and the Android app on Google Play opens the same page in its own window, with your icon and name.

DRMA™ connects to it. Messages can post news to the app and send a notification to every phone that has it, and prayer requests sent in the app come into the Care Log.

What you need: about an hour, your WordPress admin login, a free OneSignal account for notifications, and a Google Play developer account (a one-time $25 fee) for the Android app.

## 1. Put the plugin on your site

1. In WordPress, open **Plugins → Add New → Upload Plugin**, choose `drma-members.zip`, then **Install Now** and **Activate**.
2. Open **Settings → Permalinks** and click **Save Changes** once. This turns on the `/app` address.
3. Open **Settings → DRMA Members App** and fill in:
   - **App name** and **Short name** (the short name sits under the icon on the phone, 12 letters at most).
   - **Color** for the top bar and buttons.
   - **App icon**: a square PNG, at least 512 by 512 pixels.
   - **News category**: posts in this category show on the Home tab. Announcements is the default.
   - **Giving page**, **Sign-up page** (your existing `/members` page is filled in), and the email that new prayer requests go to.
4. Open www.ordolux.org/app on your phone to check it.

The app uses The Events Calendar, which your site already has, for the Events tab. Each event links to its page on your site.

## 2. Turn on notifications (OneSignal)

1. Make a free account at onesignal.com. Add an app, choose **Web**, and enter `https://www.ordolux.org` as the site.
2. In WordPress, install and activate the **OneSignal – Web Push Notifications** plugin, and paste your OneSignal App ID into its settings.
3. In OneSignal, open **Settings → Keys & IDs**. Copy the **App ID** and create an **App API key**.
4. In DRMA™, open **Messages → Set up → Members app**, paste both, click **Save**, then **Test notification**.

Members turn notifications on from the **Me** tab in the app. iPhones get them too once the app is added to the home screen.

## 3. Connect DRMA™

1. In WordPress, **Settings → DRMA Members App**, copy the **DRMA connection key**.
2. In DRMA™, **Messages → Set up**: enter `https://www.ordolux.org` as the **Site address** (in the Website section), paste the key under **Members app**, click **Save**, then **Check the connection**.

From then on:
- **Messages → Write** has **Also send an app notification** and **Also post it on the app's news**, and **Send by → Only the members app** for news that goes only to the app.
- Prayer requests sent in the app come into the **Care Log** while DRMA™ is open (or click **Get app prayer requests** there). Each one is matched to the person by email or phone; anyone new is added to People as a visitor. Requests marked "between me and the pastors" are flagged confidential.

## 4. Make the Android app

1. Go to **pwabuilder.com**, enter `https://www.ordolux.org/app/` and click **Start**.
2. Click **Package For Stores**, then **Android → Generate Package**. Use:
   - **Package ID**: `org.ordolux.app`
   - **App name** and **Launcher name**: as in the plugin settings
   - **Signing key**: New (PWABuilder makes one)
3. Download the zip. Inside are the `.aab` file for Google Play, an `.apk` you can install on your own phone to try it, `assetlinks.json`, and the signing key with its passwords. **Keep the signing key and its passwords somewhere safe.** Every future update needs them.
4. Open `assetlinks.json`, copy everything in it, and paste it into **Settings → DRMA Members App → Android app link** in WordPress. Save. Check that www.ordolux.org/.well-known/assetlinks.json shows it. If that address shows "not found" instead, upload the file into a `.well-known` folder at the top of your site with your host's file manager.
5. In the **Google Play Console** (play.google.com/console), create a developer account. A church or organization account needs a D-U-N-S number, which is free from Dun & Bradstreet. Then:
   - **Create app**, with your app name.
   - Under **Testing → Internal testing**, upload the `.aab` and add yourself as a tester first.
   - Fill in the store listing, content rating and **Data safety**. The app collects name, email and phone only when someone sends a prayer request. Your Privacy Policy page is the privacy link.
   - When it works, promote it to **Production**.
6. Google re-signs apps it publishes. In Play Console, open **Test and release → App integrity → App signing**, copy the **SHA-256 certificate fingerprint**, and add it to the `sha256_cert_fingerprints` list in the Android app link setting. Without this, the app shows a browser address bar at the top.

Updates to the news, events and pages show in the app straight away. You only make a new Android package if the name, icon or address changes.
