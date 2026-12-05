# Vulkan Tutor for macOS

Vulkan Tutor runs its server on your Mac and opens the course workspace in a native window. It includes its own Node.js runtime. The installer is a disk image that you can remove after copying the application.

## Install

1. Open [GitHub Releases](https://github.com/nimapakyari/Vulkan-Tutor/releases/latest). Download the **arm64** disk image for Apple silicon or **x64** for an Intel Mac. Vulkan requires macOS 13.5 or later.
2. Open the disk image and drag **Vulkan Tutor** to **Applications**.
3. Open Vulkan Tutor from Applications. Community builds are ad-hoc signed. If macOS blocks the first launch, open **System Settings → Privacy & Security**, find the entry for Vulkan Tutor, and choose **Open Anyway** after verifying the download.

The release includes SHA-256 checksum files. To verify a download, place its `.dmg` and `.dmg.sha256` in the same directory and run `shasum -a 256 -c Vulkan-Tutor-0.6.1-macOS-arm64.dmg.sha256`, using the filename for your Mac.

## Connect an AI provider

For Codex, sign in with the Codex CLI or through the Codex integration in the ChatGPT macOS app. Vulkan discovers the available CLI and uses its existing login. Open **Settings** in Vulkan to select the provider and model.

For another provider, place the variables in a file named `.env` inside your Vulkan data folder. Use **File → Open Data Folder** to find it and **File → Restart Workspace** after editing it. Keep credentials in this local file. For example, an Ollama server on the same Mac can use:

```dotenv
ANY_COMPATIBLE_BASE_URL=http://127.0.0.1:11434/v1
ANY_COMPATIBLE_MODEL=your-installed-model
```

See [model adapters](model-adapters.md) for API keys, model IDs, and CLI overrides. For automated checks of generated lessons and custom activities, install Google Chrome in Applications or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to a Chromium executable.

## Courses and voice

A new installation stores data in `~/Library/Application Support/Vulkan Tutor`. If you already use Vulkan from source, stop that server and choose its `.any-state` folder with **File → Choose Data Folder**. Vulkan opens the same SQLite database and voice settings in place. Switch back through the same menu to use a separate workspace. The desktop app has its own browser preferences.

Open **Settings → Voice services** for narration speed and tone. **Automatic** can use a macOS voice. Under **Advanced voice services**, choose a local or HTTPS text-to-speech or speech-recognition endpoint. Install and start the voice engine separately and grant the app microphone access if you use dictation. If an endpoint requires a token, set its environment variable in the same `.env` file. See [Voice services](../README.md#voice-services) for the request formats.

To update, quit Vulkan Tutor and replace the app in Applications with the new copy. Keep your data folder to retain course progress, saved items, and voice settings.

## Build a disk image

On macOS, install the Xcode command-line tools and Node.js 24 or later. From the repository run:

```sh
npm ci
npm run package:mac
```

The build writes the disk image and its SHA-256 checksum under `.demo-state/desktop/release/`. Pass `-- arm64` or `-- x64` to target a specific architecture. An Apple Developer ID signing identity can be supplied with `VULKAN_SIGN_IDENTITY`. To notarize and staple the disk image, also set `VULKAN_NOTARY_PROFILE` to a configured keychain profile for Apple’s notary service.
