# Jol

Host a house party for free, or register an event, sell tickets and run the door. Static page, no build step: open `index.html`, or serve the folder at `/jol/`.

**This is a demo.** No payment, ID check or refund is real, and everything is saved in one browser. "Jol" is a working title.

## The rules

| | House party | Registered event |
|---|---|---|
| Cost to host | Free | R49, taken off the 10% later |
| Host ID check | No | Yes, once per host, 18 or older |
| Who sees it | Only people with the invite code | Everyone |
| Address | Hidden until the host approves you | Shown |
| Tickets | Can't be sold | Free, or R20 to R1 000 |
| Size | Up to 40 | Up to 300 |
| Also needs | An adult there | A yes from the venue |

- Jol takes 10% of ticket sales, and never less than the R49.
- Buyers pay the card fee and see the full price before paying.
- The host is paid the next working day after the event (weekends skipped, public holidays not yet).
- If the host cancels, buyers get everything back. The R49 is kept.
- Alcohol makes an event 18+.
- Each ticket works at the door once.

Every number is in `CONFIG` at the top of `rules.js`. Set `feeCountsTowardCut` to `false` to charge the R49 on top of the 10%.

## Files

`rules.js` holds money, limits and door rules with no page code. `app.js` draws the screens. `vendor/qrcode.js` is qrcode-generator 2.0.4 (MIT). Fonts are Anybody and Instrument Sans (OFL, licences alongside).

## Tests

```
node --test jol/test/rules.test.mjs
node jol/test/app.e2e.mjs
```

## Before real people use it

1. **Server.** Accounts, events and tickets in a database. Every rule in `rules.js` has to be enforced there too, because anyone can edit a page in their own browser.
2. **Payments.** Card costs use Paystack's published SA rate (2.9% + R1, excluding VAT). Confirm that ticket money can be held until after the event, and whether card fees come back on refunds.
3. **ID checks.** Use a provider's hosted page and store only pass or fail, never the ID number. VerifyNow lists R29.90 for a selfie match against Home Affairs.
4. **Under-18s.** POPIA needs a parent or guardian's consent before handling a child's information, and guests can be under 18 here.
5. **Refund terms, a report button and event safety rules.** Have someone qualified check the terms.
6. **Camera scanning at the door.** Tickets already carry a QR code, but the door types the code or taps the name for now.
