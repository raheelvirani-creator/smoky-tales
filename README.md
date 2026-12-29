# Smoky Tales

An order-ahead app for a smoke shop. Customers browse by category, fill a bag and reserve or pay for pickup. Staff load products, run orders and take payment through Square.

There is nothing to install besides [Node.js](https://nodejs.org) 20 or newer.

## Put it on GitHub

1. Create a new repository on GitHub, for example `smoky-tales`. **Private** is best for a business app.
2. Choose **uploading an existing file** and drag in everything inside this folder, including the `docs` and `test` folders.
3. Press **Commit changes**.

Passwords and Square keys are never stored in these files. `.gitignore` keeps `.env` and the `data` folder out when you use git. If you drag files in through the website, don't include those two.

**Free clickable demo:** in the repository, open Settings, then Pages, and publish the `main` branch from `/docs`. That version runs in demo mode: it uses sample products and takes no real orders or payments. The real shop needs a server, below.

## Run the real app

GitHub stores the code but does not run a server. `render.yaml` sets it up on [Render](https://render.com) with a paid starter plan and a small disk for your products and orders:

1. In Render choose **New**, then **Blueprint**, and pick your GitHub repository.
2. Enter an `ADMIN_PASSWORD` of 10 characters or more. Leave the Square values blank for now.
3. When it is live, open the address and go to `/#admin`.

To try it on your own computer: copy `.env.example` to `.env`, fill in `ADMIN_PASSWORD` and `APP_SECRET` (any 32 or more random characters), run `npm start`, and open http://localhost:3000.

## Connect Square

1. Sign in at [developer.squareup.com](https://developer.squareup.com) and create an application.
2. On its **OAuth** page, in Sandbox, set the redirect URL to `https://YOUR-ADDRESS/square/callback`.
3. Copy the Application ID and Application Secret into `SQUARE_APP_ID` and `SQUARE_APP_SECRET` on your server.
4. In the Developer Console, open your sandbox seller test account. Then in the app go to Admin, Square, and **Log in with Square**.
5. Place test orders. When you are happy, switch to the Production keys and redirect URL, set `SQUARE_ENV=production`, and connect again.

Then pair your Square Terminal from the same screen.

## How payment works, and why

| Bag | In the app | Payment |
| --- | --- | --- |
| Only items for everyone, such as drinks | Order | Card online, or at the counter |
| Any 21+ item | Reserve, no payment | Tap or dip on the Square Terminal after staff check ID |

Square's terms require the card to be present for age-restricted products, so the server refuses online payment for them. New products start as 21+ until you turn that off. **Ask Square in writing** which of your products count as restricted, and whether online reservations paid in person are fine for your account.

## Before you open

- Check the starter products in Admin. They are real items with typical US prices from December 2026, not your prices. Delete what you don't carry, and set your phone, hours and tax rate. One tax rate applies to everything.
- Confirm state and local rules on licensing, product warnings, flavors, tobacco taxes and online listings.
- Apple's App Store and Google Play do not allow apps that sell tobacco or vapes. This is a web app: customers open the link and use **Add to Home Screen**.
- The 21+ question is only a first step. Staff must check a real ID at pickup.
- Refunds are made in your Square dashboard.

- A federal ban on most hemp THC products (gummies, drinks, delta-8, THC vapes) took effect December 11, 2026, so none are loaded. Ask a lawyer before listing any.
- The FDA has authorized only a short list of vapes and nicotine pouches. Check each disposable you add against it.

## Load products

Admin, Products, **Add a product** (with a photo), or **Import a spreadsheet** using the columns in `docs/products-template.csv`.

## Specials

Admin, **Specials**: pick a product, a special price and an optional last day. It shows on the Specials page and home page, and ends by itself. Some places and brand agreements limit discounts on tobacco and nicotine, so check before discounting those.

## What is where

| File | Purpose |
| --- | --- |
| `server.js` | Web server, staff sign-in, Square login and payments |
| `docs/core.js` | Shop rules: prices, stock, age limits, orders, import |
| `docs/app.js`, `app.css`, `art.js` | Screens and drawings |
| `docs/logo.png`, `wordmark.png`, `icon-*.png` | Your logo, taken from a screenshot. Replace with the original file for a sharper look |
| `docs/seed.js` | Starter products |
| `test/` | Automated checks: `npm test` |

All customer and order records live in the server's `DATA_DIR`. Back it up.
