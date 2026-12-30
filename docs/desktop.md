# Vulkan Tutor for macOS

Vulkan Tutor runs its server on your Mac and opens the course workspace in a native window. It includes its own Node.js runtime. The installer is a disk image that you can remove after copying the application.

## Install

1. Open [GitHub Releases](https://github.com/nimapakyari/Vulkan-Tutor/releases/latest). Download the **arm64** disk image for Apple silicon or **x64** for an Intel Mac. Vulkan requires macOS 13.5 or later.
2. Open the disk image and drag **Vulkan Tutor** to **Applications**.
3. Open Vulkan Tutor from Applications. Community builds are ad-hoc signed. If macOS blocks the first launch, open **System Settings → Privacy & Security**, find the entry for Vulkan Tutor, and choose **Open Anyway** after verifying the download.

The release includes SHA-256 checksum files. To verify a download, place its `.dmg` and `.dmg.sha256` in the same directory and run `shasum -a 256 -c Vulkan-Tutor-0.9.5-macOS-arm64.dmg.sha256`, using the filename for the version and architecture you downloaded.

## Connect an AI provider

For Codex, sign in with the Codex CLI or through the Codex integration in the ChatGPT macOS app. Vulkan discovers the available CLI and uses its existing login. Open **Settings** in Vulkan to select the provider and model.

For another provider, place the variables in a file named `.env` inside your Vulkan data folder. Use **File → Open Data Folder** to find it and **File → Restart Workspace** after editing it. Then pick the corresponding provider and model in **Settings**. For hosted OpenAI and Anthropic, set `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` in that file. An Ollama server on the same Mac can use these settings with the OpenAI-compatible provider:

```dotenv
ANY_COMPATIBLE_BASE_URL=http://127.0.0.1:11434/v1
ANY_COMPATIBLE_MODEL=your-installed-model
```

See [model adapters](model-adapters.md) for API keys, model IDs, and CLI overrides. For automated checks of generated lessons and custom activities, install Google Chrome in Applications or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to a Chromium executable.

## Live sessions

Connect your model in Settings before opening a new live lesson. **Live session** works with text alone. For English speech, choose a local transcription service and an English voice in Settings. See [live setup and recovery](live-sessions.md). The app bundle does not include voice models.

## Courses and voice

A new installation stores data in `~/Library/Application Support/Vulkan Tutor`. If you already use Vulkan from source, stop that server and choose its `.any-state` folder with **File → Choose Data Folder**. Vulkan opens the same SQLite database and voice settings in place. Switch back through the same menu to use a separate workspace. The desktop app has its own browser preferences.

Open **Settings → Voice services** to switch the teacher’s voice between **Female** and **Male**. Compatible services use the chosen voice for both lessons and live turns. **Automatic** can use a macOS voice. Under **Advanced voice services**, configure text-to-speech and speech recognition independently. For a local engine, start it separately and enter its HTTP address on loopback. For a hosted service, enter its HTTPS endpoint. If it requires a token, put the token in the workspace `.env` and enter the variable name in Settings. Restart the workspace after editing `.env`. Grant microphone access if you use dictation. See [Voice services](../README.md#voice-services) for the request formats.

Once transcription is configured, select the microphone inside **New course** or another writing field. macOS may ask for microphone permission. Finish to insert a transcript, edit the draft and then submit it yourself. See [live sessions and dictation](live-sessions.md) for the controls.

The app bundle contains the workspace software and runtime. Keep your course database, `.env` credentials, and voice model files in your own data folders.

To update, quit Vulkan Tutor and replace the app in Applications with the new copy. Keep your data folder to retain course progress, saved items, and voice settings.

## Build a disk image

On macOS, install the Xcode command-line tools and Node.js 24 or later. From the repository run:

```sh
npm ci
npm run package:mac
```

The build writes the disk image and its SHA-256 checksum under `.demo-state/desktop/release/`. Pass `-- arm64` or `-- x64` to target a specific architecture. An Apple Developer ID signing identity can be supplied with `VULKAN_SIGN_IDENTITY`. To notarize and staple the disk image, also set `VULKAN_NOTARY_PROFILE` to a configured keychain profile for Apple’s notary service.
