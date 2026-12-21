=== DRMA Members App ===
Requires at least: 6.0
Requires PHP: 7.4
Stable tag: 1.1.0

A members app at /app on your site: news, events, prayer requests and giving. No third-party services, tracking or push notifications. It installs on phones and is the start page of the church's Android app. Connects to DRMA(TM).

== Setup ==

1. Upload and activate the plugin, then open Settings, Permalinks and click Save Changes once.
2. Fill in Settings, DRMA Members App (name, icon, color, giving and sign-up pages).
3. Paste the DRMA connection key into DRMA, Messages, Set up.
4. Make the Android app at pwabuilder.com from https://your-site/app/ and paste its assetlinks.json into the plugin settings.

The full steps are in docs/members-app.md in the DRMA download.

== What it adds ==

* /app: the members app page (Home, Events, Prayer, Give, Me), with its own manifest and offline support.
* Prayer Requests in the WordPress menu: requests sent from the app, kept private until DRMA collects them, then deleted from the website for good. The notification email says only that a request arrived, never what it says or who sent it.
* /.well-known/assetlinks.json for the Android app.
* REST routes under /wp-json/drma/v1 for DRMA (protected by the connection key).

Copyright Ordo Lux Publishing. DRMA is a trademark of Ordo Lux Publishing.
