# XConnect

A private app for close friends: posts, photos, stories, chat, and finding each other for a visit or a pickup.
Built with Expo (Android, iPhone, web) and Supabase (accounts, data, photos, live updates).

## Set it up

### 1. Create the server

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste all of `supabase/migrations/20261225000000_init.sql`, and press **Run**.
   Then do the same with `supabase/migrations/20261226000000_calendar_plans_profile.sql`, and after that with
   `supabase/migrations/20261227000000_friends_phone_admin.sql` and
   `supabase/migrations/20261228000000_message_notifications.sql`.
3. Open **Authentication > Sign In / Providers > Email** and turn off **Confirm email**. (Leave it on if you want
   people to confirm their address. Set up your own email sender first, because the built-in one sends very few.)
4. To let people join with a phone number, open **Phone** on the same page, turn it on, and turn off phone
   confirmations. Supabase asks for an SMS provider's details: any text will do, because no SMS is sent. That also means
   nobody checks that a number belongs to the person who types it, and a forgotten password can't be reset by SMS.
5. Copy `.env.example` to `.env` and fill in the project URL and publishable key from **Project Settings > API keys**.

### 2. Try it

```
npm install
npm run web
```

### 3. Put it on Android phones

1. Create a free account at [expo.dev](https://expo.dev).
2. Run `npx eas-cli@latest login`, then `npx eas-cli@latest init`.
3. Run `npx eas-cli@latest build -p android --profile preview`.
4. Open the link it prints on each phone and install the app.

### 4. Turn on notifications while the app is closed (Android)

Do this before relying on pickups or SOS. Without it, friends only see them when they open the app.

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com) and add an Android app
   with the package name `com.xconnect.friends`.
2. Save its `google-services.json` in this folder, and add `"googleServicesFile": "./google-services.json"` to the
   `android` section of `app.json`.
3. In Firebase, open **Project settings > Service accounts** and generate a private key. Upload it with
   `npx eas-cli@latest credentials` (Android > Google Service Account > Push Notifications). Keep that key out of this folder.
4. Build and install again.

### iPhone

Installing on an iPhone needs a paid Apple Developer account: `npx eas-cli@latest build -p ios --profile preview`.
Without one, iPhone friends can use the web version, which shares location only while it is open. Publish it with
`npx expo export -p web`, then `npx eas-cli@latest deploy --prod`.

## Friends

Everyone who creates an account becomes friends with everyone who already has one, so share the app only with people you
want to see your posts. It happens once, when the account is made. **You > Settings > Your friends** removes somebody, and
they stay removed until one of you sends a request with **Friends > Add by username**.

## The admin page

One account runs the app. Create your account in the app first, then run this in Supabase's **SQL Editor** with your username:

```
select private.make_admin('your_username');
```

**You > Settings** then shows **Admin** on that account only. It lists every member with their email address or phone
number, removes accounts, deletes posts, and closes the app to new people. The database checks each of these, so nobody
else can do them. Running the line again with another username moves the role. The page never shows private messages, or
where anybody is.

## Directions

The arrow beside a friend on the map, on a pickup, or on a plan's place opens the way there by car or on foot, with each
turn, the distance left and the arrival time. It finds a new way when you leave the road or the friend moves.
Roads come from OpenStreetMap through [routing.openstreetmap.de](https://routing.openstreetmap.de/about.html), a free
service for light use. It is sent the start and the end of the trip, and nothing about who is travelling.
There is no live traffic, and where the footpaths on the map don't join up, walking follows the road.

## Who can see a location

One rule in the database decides, `private.location_visible`. A friend can see you only while:

- you are sharing with them and the time you chose has not run out
- you asked them for a pickup that is still open (once someone is coming, only that person)
- you sent an SOS that is still open
- you are on the way to pick them up

Only the latest position is stored. Android shows a permanent notification while a phone is sharing.

## Personal details

**You > Edit profile** has room for designation, workplace, education, birthday, home, phone, blood group and an
emergency contact. All of it is optional, and only accepted friends can read it: not people in the same group, and not
somebody who has only sent a request. A birthday is a day and month, never a year.

## Plans

**Map > New plan** makes a plan with a place, a time and guests. The person who makes it is the host: only they can invite
people, change it or cancel it. Everyone invited gets a notification, answers Going, Maybe or Can't go, and chooses
their own reminder. Each plan has its own group chat. Somebody the host unfriends or blocks can no longer see it.
Reminder texts give the time in India.

## The hidden calendar

**Chats > Hidden calendar** holds birthdays and other celebrations. Saving one starts a planning chat with the friends
you choose. Only people in that chat can see the date, and the database never lets the person it is for into it.
Everyone else is told straight away, then reminded a week before, the day before and on the day, at 9 in the morning
Indian time. On a lock screen these notifications don't say who or what they are about.

## Languages, themes and chat wallpapers

All three are chosen in **You > Settings** and kept on the phone.

- `src/lib/words-nagamese.ts` lists every label in English with its Nagamese text.
- `src/lib/words-lotha.ts` holds the Lotha labels known so far. Labels that are missing show in English.
- `src/lib/theme.ts` holds the themes. Add one there and it appears in Settings.
- `src/components/Wallpaper.tsx` draws the patterns behind chats. Their names are in `src/lib/wallpapers.ts`.

Notifications that arrive while the app is closed are written by the server, in English.

## Check it

```
npm run typecheck
npx supabase start    # needs Docker
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -v ON_ERROR_STOP=1 -f supabase/tests/privacy.sql
```

## License

All rights reserved. You may not copy, use, change or share this app or its code without written permission. See
[LICENSE](LICENSE).
