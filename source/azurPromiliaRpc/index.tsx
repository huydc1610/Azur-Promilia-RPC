import { isPluginEnabled } from "@api/PluginManager";
import { definePluginSettings } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import { Button } from "@components/Button";
import { Card } from "@components/Card";
import { Flex } from "@components/Flex";
import { Heading } from "@components/Heading";
import { Paragraph } from "@components/Paragraph";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType, PluginNative } from "@utils/types";
import { Activity } from "@vencord/discord-types";
import { ActivityType } from "@vencord/discord-types/enums";
import { ApplicationAssetUtils, FluxDispatcher, Menu, RunningGameStore, UserStore } from "@webpack/common";

import type { NativeGameInspectionResult } from "./native";

const PLUGIN_NAME = "AzurPromiliaRPC";
const SOCKET_ID = "AzurPromiliaRPC";
const DEFAULT_INSTALL_PATH = "C:\\YostarGames";
const DEFAULT_EXECUTABLE_NAME = "AzurPromiliaJP.exe";
const DEFAULT_APP_NAME = "Azur Promilia";
const DEFAULT_GAME_URL = "https://azurpromilia.jp/";
const DEFAULT_LARGE_IMAGE = "https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/15/6c/47/156c471a-e3fc-5fba-a0be-8f640e876515/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/512x512bb.jpg";
const DEFAULT_LARGE_TEXT = "Azur Promilia (アズールプロミリア)";
const DEFAULT_SMALL_IMAGE = "https://webusstatic.yo-star.com/azurpromilia-jp/azurpromilia-jp-official-2026/prod/azurpromiliajpofficial2026/assets/poster-DGAu94FG.jpg";
const DEFAULT_BUTTON_TEXT = "Official Website";
const DEFAULT_BUTTON_URL = "https://azurpromilia.jp/";

const logger = new Logger(PLUGIN_NAME);
const Native = VencordNative.pluginHelpers.AzurPromiliaRPC as PluginNative<typeof import("./native")>;
const ShowCurrentGame = getUserSettingLazy<boolean>("status", "showCurrentGame");

interface GameSessionState {
    isRunning: boolean;
    sessionStartTime: number | null;
    detectedProcessName: string | null;
    lastCheckedAt: number;
    tag: string;
    version: string;
    executablePath: string;
    executableExists: boolean;
}

const sessionState: GameSessionState = {
    isRunning: false,
    sessionStartTime: null,
    detectedProcessName: null,
    lastCheckedAt: 0,
    tag: "AZUPRO_JP",
    version: "",
    executablePath: "C:\\YostarGames\\AZUPRO_JP\\AzurPromiliaJP.exe",
    executableExists: false
};

let pollTimer: ReturnType<typeof setInterval> | null = null;
let metadataTimer: ReturnType<typeof setTimeout> | null = null;
let revision = 0;

function onSettingUpdated() {
    if (isPluginEnabled(PLUGIN_NAME)) {
        void syncPresence();
    }
}

function onPollingIntervalUpdated() {
    if (isPluginEnabled(PLUGIN_NAME)) {
        restartPolling();
        void syncPresence();
    }
}

function validateOptionalUrl(value: string) {
    const trimmed = (value ?? "").trim();
    if (trimmed && !/^https?:\/\/.+/.test(trimmed)) return "URL must start with http:// or https://.";
    return true;
}

const settings = definePluginSettings({
    enablePresence: {
        type: OptionType.BOOLEAN,
        displayName: "Enable Rich Presence",
        description: "Show Azur Promilia Rich Presence on your Discord profile",
        default: true,
        onChange: onSettingUpdated
    },
    onlyWhenGameRunning: {
        type: OptionType.BOOLEAN,
        displayName: "Only Show While Game Is Running",
        description: "Automatically display RPC only when Azur Promilia is running and hide it on exit",
        default: true,
        onChange: onSettingUpdated
    },
    pollIntervalSeconds: {
        type: OptionType.NUMBER,
        displayName: "Process Check Interval (seconds)",
        description: "How often to check whether the game process is running (2-60 seconds)",
        default: 5,
        min: 2,
        max: 60,
        onChange: onPollingIntervalUpdated
    },
    gameInstallPath: {
        type: OptionType.STRING,
        displayName: "Game Install Path",
        description: "Root folder containing the Azur Promilia installation",
        default: DEFAULT_INSTALL_PATH,
        onChange: onSettingUpdated
    },
    gameExecutableName: {
        type: OptionType.STRING,
        displayName: "Game Executable Name",
        description: "Main game executable name (launcher processes are automatically ignored)",
        default: DEFAULT_EXECUTABLE_NAME,
        onChange: onSettingUpdated
    },
    appId: {
        type: OptionType.STRING,
        displayName: "Application ID",
        description: "Optional Discord Application ID (keep 0 to use external official image URLs)",
        default: "0",
        onChange: onSettingUpdated
    },
    appName: {
        type: OptionType.STRING,
        displayName: "Game Name",
        description: "Game title displayed on your Discord profile",
        default: DEFAULT_APP_NAME,
        onChange: onSettingUpdated
    },
    gameUrl: {
        type: OptionType.STRING,
        displayName: "Game Name Clickable URL",
        description: "URL opened when clicking the game name on the Discord profile card",
        default: DEFAULT_GAME_URL,
        onChange: onSettingUpdated
    },
    details: {
        type: OptionType.STRING,
        displayName: "Details (Line 1)",
        description: "First status line displayed under the game name",
        default: "Exploring Promilia",
        onChange: onSettingUpdated
    },
    detailsUrl: {
        type: OptionType.STRING,
        displayName: "Details Clickable URL",
        description: "Optional URL opened when clicking the details line",
        default: DEFAULT_GAME_URL,
        onChange: onSettingUpdated
    },
    state: {
        type: OptionType.STRING,
        displayName: "State (Line 2)",
        description: "Second status line displayed under details",
        default: "In Game (JP Server)",
        onChange: onSettingUpdated
    },
    stateUrl: {
        type: OptionType.STRING,
        displayName: "State Clickable URL",
        description: "Optional URL opened when clicking the state line",
        default: "",
        onChange: onSettingUpdated
    },
    largeImage: {
        type: OptionType.STRING,
        displayName: "Large Image URL or Asset Key",
        description: "Main icon or artwork shown on the Rich Presence card",
        default: DEFAULT_LARGE_IMAGE,
        onChange: onSettingUpdated
    },
    largeText: {
        type: OptionType.STRING,
        displayName: "Large Image Tooltip",
        description: "Hover text for the large image",
        default: DEFAULT_LARGE_TEXT,
        onChange: onSettingUpdated
    },
    largeImageUrl: {
        type: OptionType.STRING,
        displayName: "Large Image Clickable URL",
        description: "Optional URL opened when clicking the large image",
        default: DEFAULT_GAME_URL,
        onChange: onSettingUpdated
    },
    smallImage: {
        type: OptionType.STRING,
        displayName: "Small Image URL or Asset Key",
        description: "Small badge image shown in the corner of the large image",
        default: DEFAULT_SMALL_IMAGE,
        onChange: onSettingUpdated
    },
    smallText: {
        type: OptionType.STRING,
        displayName: "Small Image Tooltip",
        description: "Hover text for the small image (leave empty to use local game version)",
        default: "",
        onChange: onSettingUpdated
    },
    smallImageUrl: {
        type: OptionType.STRING,
        displayName: "Small Image Clickable URL",
        description: "Optional URL opened when clicking the small image",
        default: "",
        onChange: onSettingUpdated
    },
    showTimestamp: {
        type: OptionType.BOOLEAN,
        displayName: "Show Elapsed Time",
        description: "Display how long you have been playing in the current session",
        default: true,
        onChange: onSettingUpdated
    },
    buttonOneText: {
        type: OptionType.STRING,
        displayName: "Button Label",
        description: "Optional clickable button text shown on the profile card",
        default: DEFAULT_BUTTON_TEXT,
        onChange: onSettingUpdated
    },
    buttonOneUrl: {
        type: OptionType.STRING,
        displayName: "Button URL",
        description: "URL opened when clicking the profile button",
        default: DEFAULT_BUTTON_URL,
        onChange: onSettingUpdated
    }
}, {
    appId: {
        isValid(value: string) {
            const trimmed = (value ?? "").trim();
            if (!trimmed || trimmed === "0" || /^\d{16,21}$/.test(trimmed)) return true;
            return "Must be 0 or a valid 16-21 digit Discord Application ID.";
        }
    },
    appName: {
        isValid(value: string) {
            const trimmed = (value ?? "").trim();
            if (!trimmed) return "Game Name cannot be empty.";
            if (trimmed.length > 128) return "Game Name must be 128 characters or fewer.";
            return true;
        }
    },
    gameUrl: {
        isValid: validateOptionalUrl
    },
    detailsUrl: {
        isValid: validateOptionalUrl
    },
    stateUrl: {
        isValid: validateOptionalUrl
    },
    largeImageUrl: {
        isValid: validateOptionalUrl
    },
    smallImageUrl: {
        isValid: validateOptionalUrl
    },
    gameExecutableName: {
        isValid(value: string) {
            const trimmed = (value ?? "").trim();
            if (!/^[A-Za-z0-9_.-]+\.exe$/i.test(trimmed)) return "Executable must be a valid .exe file name.";
            if (trimmed.toLowerCase().includes("launcher")) return "Launcher executables are excluded.";
            return true;
        }
    },
    buttonOneText: {
        isValid(value: string) {
            if ((value ?? "").trim().length > 31) return "Button Label must be 31 characters or fewer.";
            return true;
        }
    },
    buttonOneUrl: {
        isValid: validateOptionalUrl
    }
});

function clampText(value: string | undefined, maxLength = 128): string | undefined {
    const trimmed = (value ?? "").trim();
    if (!trimmed) return undefined;
    return trimmed.slice(0, maxLength);
}

function normalizeHttpUrl(value: string | undefined): string | undefined {
    const trimmed = (value ?? "").trim();
    if (!trimmed || !/^https?:\/\/.+/.test(trimmed)) return undefined;
    return trimmed;
}

function getSafePollIntervalMs(): number {
    const raw = Number(settings.store.pollIntervalSeconds);
    const clamped = Number.isFinite(raw) ? Math.min(60, Math.max(2, Math.round(raw))) : 5;
    return clamped * 1000;
}

function findRunningGameFromStore(targetExeName: string): string | null {
    const games = RunningGameStore?.getRunningGames?.() ?? [];
    const targetLower = targetExeName.toLowerCase();
    for (const game of games) {
        if (game?.isLauncher) continue;
        const exePath = String(game?.exePath ?? "").toLowerCase();
        const cmdLine = String(game?.cmdLine ?? "").toLowerCase();
        if (exePath.includes("launcher") || cmdLine.includes("gamelauncher")) continue;
        if (exePath.endsWith(`/${targetLower}`) || exePath.endsWith(`\\${targetLower}`) || cmdLine.includes(targetLower)) {
            return targetExeName;
        }
    }
    return null;
}

async function resolveAssetId(applicationId: string, keyOrUrl: string | undefined): Promise<string | undefined> {
    const trimmed = (keyOrUrl ?? "").trim();
    if (!trimmed) return undefined;
    try {
        const resolved = await ApplicationAssetUtils.fetchAssetIds(applicationId, [trimmed]);
        return resolved?.[0] || undefined;
    } catch (error) {
        logger.warn(`Failed to resolve asset "${trimmed}"`, error);
        return undefined;
    }
}

async function buildActivity(): Promise<Activity> {
    const rawAppId = (settings.store.appId ?? "").trim();
    const applicationId = /^\d{16,21}$/.test(rawAppId) ? rawAppId : "0";
    const appName = clampText(settings.store.appName, 128) ?? DEFAULT_APP_NAME;
    const gameUrl = normalizeHttpUrl(settings.store.gameUrl);
    const details = clampText(settings.store.details, 128);
    const detailsUrl = normalizeHttpUrl(settings.store.detailsUrl);
    const state = clampText(settings.store.state, 128);
    const stateUrl = normalizeHttpUrl(settings.store.stateUrl);

    const activity: Activity = {
        application_id: applicationId,
        name: appName,
        type: ActivityType.PLAYING,
        flags: 1 << 0,
        created_at: Date.now()
    };

    if (gameUrl) activity.url = gameUrl;
    if (details) {
        activity.details = details;
        if (detailsUrl) activity.details_url = detailsUrl;
    }
    if (state) {
        activity.state = state;
        if (stateUrl) activity.state_url = stateUrl;
    }

    if (settings.store.showTimestamp) {
        activity.timestamps = {
            start: sessionState.sessionStartTime ?? Date.now()
        };
    }

    const largeImageId = await resolveAssetId(applicationId, settings.store.largeImage);
    const smallImageId = await resolveAssetId(applicationId, settings.store.smallImage);
    const autoSmallText = [sessionState.tag, sessionState.version ? `v${sessionState.version}` : ""].filter(Boolean).join(" ");
    const resolvedSmallText = clampText(settings.store.smallText, 128) ?? clampText(autoSmallText, 128);
    const resolvedLargeText = clampText(settings.store.largeText, 128);
    const largeImageUrl = normalizeHttpUrl(settings.store.largeImageUrl);
    const smallImageUrl = normalizeHttpUrl(settings.store.smallImageUrl);

    if (largeImageId || smallImageId) {
        activity.assets = {};
        if (largeImageId) {
            activity.assets.large_image = largeImageId;
            if (resolvedLargeText) activity.assets.large_text = resolvedLargeText;
            if (largeImageUrl) activity.assets.large_url = largeImageUrl;
        }
        if (smallImageId) {
            activity.assets.small_image = smallImageId;
            if (resolvedSmallText) activity.assets.small_text = resolvedSmallText;
            if (smallImageUrl) activity.assets.small_url = smallImageUrl;
        }
    }

    const buttonText = clampText(settings.store.buttonOneText, 31);
    const buttonUrl = normalizeHttpUrl(settings.store.buttonOneUrl);
    if (buttonText && buttonUrl) {
        activity.buttons = [buttonText];
        activity.metadata = {
            button_urls: [buttonUrl]
        };
    }

    return activity;
}

function isAzurActivity(activity?: Activity | null): boolean {
    const activityName = (activity?.name ?? "").trim().toLowerCase();
    if (!activityName) return false;
    const configuredName = (settings.store.appName ?? "").trim().toLowerCase();
    if (configuredName && activityName === configuredName) return true;
    return activityName === "azur promilia"
        || activityName === "アズールプロミリア"
        || activityName.includes("azurpromilia")
        || activityName.includes("azur promilia");
}

function dispatchMetadataUpdate(metadata: { button_urls?: string[]; }) {
    const currentUserId = UserStore?.getCurrentUser?.()?.id;
    if (!currentUserId) return;
    FluxDispatcher.dispatch({
        type: "ACTIVITY_METADATA_UPDATE",
        userId: currentUserId,
        metadata
    });
}

function clearMetadataTimer() {
    if (metadataTimer !== null) {
        clearTimeout(metadataTimer);
        metadataTimer = null;
    }
}

function dispatchPresence(activity: Activity | null) {
    FluxDispatcher.dispatch({
        type: "LOCAL_ACTIVITY_UPDATE",
        socketId: SOCKET_ID,
        activity
    });
    const metadata = activity?.metadata ?? {};
    dispatchMetadataUpdate(metadata);
    clearMetadataTimer();
    metadataTimer = setTimeout(() => {
        metadataTimer = null;
        if (isPluginEnabled(PLUGIN_NAME)) {
            dispatchMetadataUpdate(metadata);
        }
    }, 50);
}

async function inspectCurrentGame(): Promise<void> {
    const installPath = (settings.store.gameInstallPath ?? "").trim() || DEFAULT_INSTALL_PATH;
    const exeName = (settings.store.gameExecutableName ?? "").trim() || DEFAULT_EXECUTABLE_NAME;
    const isValidExe = /^[A-Za-z0-9_.-]+\.exe$/i.test(exeName) && !exeName.toLowerCase().includes("launcher");

    let running = false;
    let detectedProcess: string | null = null;

    if (isValidExe) {
        const storeMatch = findRunningGameFromStore(exeName);
        if (storeMatch) {
            running = true;
            detectedProcess = storeMatch;
        }

        if (typeof Native?.inspectGameState === "function") {
            try {
                const nativeResult: NativeGameInspectionResult = await Native.inspectGameState(installPath, exeName);
                sessionState.tag = nativeResult.tag || sessionState.tag;
                sessionState.version = nativeResult.version ?? "";
                sessionState.executablePath = nativeResult.executablePath || sessionState.executablePath;
                sessionState.executableExists = nativeResult.executableExists;
                if (nativeResult.isRunning) {
                    running = true;
                    detectedProcess = nativeResult.detectedProcessName ?? exeName;
                }
            } catch (error) {
                logger.warn("Native game inspection failed", error);
            }
        }
    }

    const now = Date.now();
    sessionState.lastCheckedAt = now;
    sessionState.detectedProcessName = running ? detectedProcess : null;

    if (running && !sessionState.isRunning) {
        sessionState.isRunning = true;
        sessionState.sessionStartTime = now;
    } else if (!running && sessionState.isRunning) {
        sessionState.isRunning = false;
        sessionState.sessionStartTime = null;
    }
}

async function syncPresence(): Promise<void> {
    const currentRevision = ++revision;
    if (!isPluginEnabled(PLUGIN_NAME) || !settings.store.enablePresence) {
        dispatchPresence(null);
        return;
    }

    await inspectCurrentGame();
    if (currentRevision !== revision || !isPluginEnabled(PLUGIN_NAME)) return;

    const shouldPublish = settings.store.enablePresence && (!settings.store.onlyWhenGameRunning || sessionState.isRunning);
    if (!shouldPublish) {
        dispatchPresence(null);
        return;
    }

    if (!sessionState.sessionStartTime) {
        sessionState.sessionStartTime = Date.now();
    }

    const activity = await buildActivity();
    if (currentRevision !== revision || !isPluginEnabled(PLUGIN_NAME)) return;
    dispatchPresence(activity);
}

function stopPolling() {
    if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
    }
}

function restartPolling() {
    stopPolling();
    pollTimer = setInterval(() => {
        void syncPresence();
    }, getSafePollIntervalMs());
}

function clearPresenceAndState() {
    revision++;
    stopPolling();
    clearMetadataTimer();
    sessionState.isRunning = false;
    sessionState.sessionStartTime = null;
    sessionState.detectedProcessName = null;
    dispatchPresence(null);
}

export default definePlugin({
    name: "AzurPromiliaRPC",
    description: "Displays Discord Rich Presence when playing Azur Promilia from your local YostarGames installation",
    tags: ["Activity", "Customisation"],
    authors: [{ name: "HuyDC", id: 0n }],
    dependencies: ["UserSettingsAPI"],
    requiresRestart: false,
    settings,

    resolveGameUrl(activity?: Activity | null): string | undefined {
        if (activity?.url) return activity.url;
        if (!isAzurActivity(activity)) return undefined;
        return normalizeHttpUrl(settings.store.gameUrl);
    },

    async resolveButtonMetadata(
        activity: Activity | null | undefined,
        fallback: () => Promise<{ button_urls?: string[]; }>
    ): Promise<{ button_urls?: string[]; }> {
        if (activity?.metadata?.button_urls?.length) return activity.metadata;
        if (isAzurActivity(activity)) {
            const buttonUrl = normalizeHttpUrl(settings.store.buttonOneUrl);
            if (buttonUrl) return { button_urls: [buttonUrl] };
        }
        return await fallback();
    },

    patches: [
        {
            find: ".USER_PROFILE_ACTIVITY_BUTTONS),",
            replacement: [
                {
                    match: /\.getId\(\)===\i\.id(?!\s*&&\s*false)/,
                    replace: "$& && false",
                    noWarn: true
                },
                {
                    match: /await \(0,\i\.\i\)\((\i),(\i)\.id\)/,
                    replace: "await $self.resolveButtonMetadata($1,()=>($&))"
                },
                {
                    match: /(\(0,\i\.jsx\)\(\i\.Q,\{variant:"heading-xs\/semibold",text:(\i)\.name,id:\i\}\))(:null!=\2\.details\?)(\(0,\i\.jsx\)\(\i\.O,\{href:)\2\.details_url,(children:\(0,\i\.jsx\)\(\i\.Q,\{variant:"heading-xs\/semibold",text:\2\.details,id:\i\}\)\}\):)(\(0,\i\.jsx\)\(\i\.Q,\{variant:"heading-xs\/semibold",text:\2\.name,id:\i\}\))/,
                    replace: "$4$self.resolveGameUrl($2),children:$1})$3$4$2.details_url,$5$4$self.resolveGameUrl($2),children:$6})"
                }
            ]
        }
    ],

    toolboxActions() {
        const { enablePresence, onlyWhenGameRunning } = settings.use(["enablePresence", "onlyWhenGameRunning"]);

        return (
            <Menu.MenuGroup>
                <Menu.MenuCheckboxItem
                    id="azur-promilia-rpc-enable"
                    label="Show Azur Promilia RPC"
                    checked={enablePresence}
                    action={() => {
                        settings.store.enablePresence = !enablePresence;
                        void syncPresence();
                    }}
                />
                <Menu.MenuCheckboxItem
                    id="azur-promilia-rpc-auto"
                    label="Only While Game Running"
                    checked={onlyWhenGameRunning}
                    action={() => {
                        settings.store.onlyWhenGameRunning = !onlyWhenGameRunning;
                        void syncPresence();
                    }}
                />
            </Menu.MenuGroup>
        );
    },

    start() {
        restartPolling();
        void syncPresence();
    },

    stop() {
        clearPresenceAndState();
    },

    flux: {
        START_SESSION() {
            FluxDispatcher.wait(() => {
                void syncPresence();
            });
        },
        RUNNING_GAMES_CHANGE() {
            void syncPresence();
        }
    },

    settingsAboutComponent: () => {
        const { enablePresence, gameInstallPath, gameExecutableName } = settings.use([
            "enablePresence",
            "gameInstallPath",
            "gameExecutableName"
        ]);
        const gameActivityEnabled = ShowCurrentGame?.useSetting?.() ?? true;

        return (
            <Flex flexDirection="column" gap=".5em">
                {!enablePresence && (
                    <Card variant="warning">
                        <Flex flexDirection="column" gap=".5em" alignItems="flex-start">
                            <Heading tag="h4" weight="bold">Azur Promilia RPC Disabled</Heading>
                            <Paragraph>Enable Rich Presence below to display your Azur Promilia status when playing.</Paragraph>
                            <Button
                                variant="overlayPrimary"
                                onClick={() => {
                                    settings.store.enablePresence = true;
                                }}
                            >
                                Enable Presence
                            </Button>
                        </Flex>
                    </Card>
                )}
                {!gameActivityEnabled && (
                    <Card variant="danger">
                        <Flex flexDirection="column" gap=".5em" alignItems="flex-start">
                            <Heading tag="h4" weight="bold">Discord Activity Sharing Disabled</Heading>
                            <Paragraph>Discord Activity Sharing is turned off, so other users cannot see your Rich Presence.</Paragraph>
                            <Button
                                variant="overlayPrimary"
                                onClick={() => ShowCurrentGame?.updateSetting(true)}
                            >
                                Enable Activity Sharing
                            </Button>
                        </Flex>
                    </Card>
                )}
                <Card>
                    <Flex flexDirection="column" gap=".25em">
                        <Heading>Local Installation Detection</Heading>
                        <Paragraph>Install Path: {gameInstallPath || DEFAULT_INSTALL_PATH}</Paragraph>
                        <Paragraph>Target Process: {gameExecutableName || DEFAULT_EXECUTABLE_NAME}</Paragraph>
                        <Paragraph>
                            Detected Build: {sessionState.tag}{sessionState.version ? ` v${sessionState.version}` : ""} | Status: {sessionState.isRunning ? "Running" : "Idle"}
                        </Paragraph>
                    </Flex>
                </Card>
            </Flex>
        );
    }
});
