# Epic Games for ikki

A plugin for [ikki](https://github.com/rurutheGeek/ikki) that adds the games you own on the
Epic Games Store to your library, once a day. Add-ons, software and Unreal Engine assets are left out.

**Experimental:** tested with sample answers of Epic Games, not yet with an account.

## Setup

1. As an administrator, add it under **Settings → Plugins → Browse** and allow it
2. Under **Settings → Integrations** choose **Epic Games: owned games** and open
   **Log in to the service**
3. After the login you see a page with an `authorizationCode`. Copy that, or all of the page,
   and paste it into the form at once: the code works once and only for some minutes

## What to know

Epic Games has no interface for this that is open to others. The plugin logs in the way its
launcher does, and this may stop working at any time. ikki does not see your password, but what
it stores (`ikki.db`, and so its backups) gives access to your account at Epic Games until
the login ends. Deleting the integration deletes it there.

Games are looked up on IGDB by their exact name, which needs a key for IGDB.

## Development

`node --test` runs the tests. They need nothing else.

GPL-3.0
