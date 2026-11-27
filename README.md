# Azur-Promilia-RPC

A local [Vencord](https://vencord.dev/) userplugin for Windows that automatically displays **Azur Promilia (アズールプロミリア)** Discord Rich Presence on your profile while playing the game from your local `C:\YostarGames` installation.

## Features

- **Automatic Game Detection (Launcher-Safe)**: Detects the main game executable (`AzurPromiliaJP.exe`) via Discord's `RunningGameStore` and Windows `tasklist.exe` while explicitly ignoring launcher processes (`AZUPRO_JP_Gamelauncher.exe`).
- **AntiCheatExpert (ACE) Safe**: Performs zero memory reading/writing and never modifies game files. Local metadata (`tag`, `version`) is read in strict read-only mode from `game-launcher-config.json`.
- **Official Game Branding**: Preconfigured with the official Azur Promilia 512×512 app icon, Yostar key-visual small badge, automatic build/version tooltip (`AZUPRO_JP v1.0.2`), and elapsed session timer.
- **Clickable Game Title & Profile Button**: Includes custom Vencord Webpack patches so both the **game title** (`Azur Promilia`) and the **Official Website** button (`https://azurpromilia.jp/`) are clickable directly on your own Discord profile card.
- **100% Local & Customizable**: Runs completely locally with no external backend. Customize install path, executable name, status lines, artwork URLs, timestamps, polling interval, and toggle presence on the fly via Vencord Settings or Vencord Toolbox.

## Project Structure

```text
Azur-Promilia-RPC/
├── source/
│   └── azurPromiliaRpc/
│       ├── index.tsx    # Vencord plugin definition, settings UI, Flux RPC dispatcher, and Webpack patches
│       └── native.ts    # Electron Main Process read-only process & game-launcher-config.json inspector
├── pyproject.toml
├── uv.lock
└── README.md
```

## Prerequisites

- **OS**: Windows 10 / 11
- **Game**: Azur Promilia installed locally (default root path: `C:\YostarGames\AZUPRO_JP\AzurPromiliaJP.exe`)
- **Discord & Vencord**: Discord Desktop client injected with a local [Vencord](https://github.com/Vendicated/Vencord) source build (`pnpm`)

## Installation

1. Clone this repository:
   ```powershell
   git clone https://github.com/huydc1610/Azur-Promilia-RPC.git
   ```
2. Copy the `source/azurPromiliaRpc/` folder into your local Vencord `userplugins` directory:
   ```text
   <Vencord>/src/userplugins/azurPromiliaRpc/
   ├── index.tsx
   └── native.ts
   ```
3. Build Vencord from the root of your Vencord repository (and run `pnpm inject` if Discord is not already injected with your local build):
   ```powershell
   pnpm build
   ```
4. **Fully quit Discord** (right-click the Discord icon in the Windows System Tray → **Quit Discord**) and reopen it so Vencord loads the compiled bundle and Webpack patches.
5. Open Discord **Settings → Vencord → Plugins**, search for **AzurPromiliaRPC**, and enable it.

## Configuration

All options are available under **Settings → Vencord → Plugins → AzurPromiliaRPC** and apply immediately without restarting the game:

| Setting | Default | Description |
|---|---|---|
| **Enable Rich Presence** | `true` | Master toggle to publish or clear the Rich Presence. |
| **Only Show While Game Is Running** | `true` | Show RPC only while the game executable is detected; clears automatically on exit. |
| **Process Check Interval (seconds)** | `5` | How frequently to check running processes (`2`–`60` seconds). |
| **Game Install Path** | `C:\YostarGames` | Root folder containing the Azur Promilia installation (`AZUPRO_JP`). |
| **Game Executable Name** | `AzurPromiliaJP.exe` | Target game process name (launcher executables are excluded automatically). |
| **Application ID** | `0` | Optional Discord Application ID (`0` uses external official image URLs). |
| **Game Name** | `Azur Promilia` | Game title displayed on your Discord profile card. |
| **Game Name Clickable URL** | `https://azurpromilia.jp/` | URL opened when clicking the game title on your profile card. |
| **Details (Line 1)** | `Exploring Promilia` | First status line shown under the game title. |
| **Details Clickable URL** | `https://azurpromilia.jp/` | Optional URL opened when clicking the details line. |
| **State (Line 2)** | `In Game (JP Server)` | Second status line shown under details. |
| **State Clickable URL** | `""` | Optional URL opened when clicking the state line. |
| **Large Image URL or Asset Key** | Official 512×512 icon URL | Main artwork displayed on the Rich Presence card. |
| **Large Image Tooltip** | `Azur Promilia (アズールプロミリア)` | Hover tooltip text for the large image. |
| **Large Image Clickable URL** | `https://azurpromilia.jp/` | Optional URL opened when clicking the large image. |
| **Small Image URL or Asset Key** | Official Yostar poster URL | Small badge artwork shown in the corner of the large image. |
| **Small Image Tooltip** | `""` | Hover text for the small image (auto-fills local build tag & version if empty). |
| **Small Image Clickable URL** | `""` | Optional URL opened when clicking the small image. |
| **Show Elapsed Time** | `true` | Displays session playtime starting when the game opens. |
| **Button Label** | `Official Website` | Optional clickable button label (max 31 characters). |
| **Button URL** | `https://azurpromilia.jp/` | URL opened when clicking the profile button. |

## Troubleshooting & Notes

- **Buttons or game title link not clickable after updating**: Pressing `Ctrl + R` is not always enough when Webpack patches change. Fully **Quit Discord** from the System Tray and reopen it.
- **Presence not visible to others**: Ensure Discord's **Activity Privacy → Share your detected activities with others** (`ShowCurrentGame`) is enabled.
- **Custom drive/folder**: If you moved the game outside `C:\YostarGames`, update **Game Install Path** in the plugin settings.

## Disclaimer

This is an unofficial, local-only personal Vencord userplugin. **Azur Promilia** and all related game assets belong to Manjuu Games and Yostar.
