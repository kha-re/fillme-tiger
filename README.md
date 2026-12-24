# Tourist Profile Filler

Cross-browser extension built with Vite and Vue, compatible with Chrome and Firefox. It stores six tourist profiles locally and fills compatible full-vehicle forms on the current page.

## Setup

```bash
npm install
```

## Development

```bash
npm run dev
```

## Build

```bash
npm run build
```

## Load Extension

**Chrome:** Go to `chrome://extensions`, enable Developer mode, click "Load unpacked", select `dist` folder.

**Firefox:** Go to `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on", select any file in `dist` folder.

For offline `file://` test pages in Chrome, open the extension details page and enable **Allow access to file URLs**, then reload the local HTML page.

## Usage

1. Open the extension popup and enter up to six tourist profiles.
2. Click **Save profiles**.
3. Open the booking page or an offline test form.
4. Click **Fill current page**.
5. Optionally enable **Auto-fill compatible pages** to fill detected forms when they load.

The extension does not fill CAPTCHA fields, accept declarations, or submit bookings automatically.

## Icons

The extension includes 16px, 48px, 64px, and 128px PNG icons in `public/icons/`.
