ChatGPT Voice Reader

ChatGPT Voice Reader is a Firefox extension that adds a "Download voice" button to ChatGPT responses.
It lets you save ChatGPT answers as audio files using OpenAI's voice models.

Features

Adds a download button to the action bar of each ChatGPT response, next to "Read aloud"

Uses your logged-in ChatGPT session to fetch audio

Saves responses as .aac files

Works with any ChatGPT voice model (default: ember), selectable from the extension popup

Lightweight and open source, no external API keys needed

Installation

Download the latest signed .xpi file from the Releases page, then in Firefox open about:addons, click the gear icon and choose "Install Add-on From File".

Build

python tools/build/build.py creates an unsigned package in dist/.
npx web-ext sign --channel=unlisted --artifacts-dir dist --ignore-files "tools/**" "dist/**" "readme.md" ".gitignore" creates a signed package, with WEB_EXT_API_KEY and WEB_EXT_API_SECRET set.
