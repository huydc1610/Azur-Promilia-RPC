import { execFile } from "child_process";
import { IpcMainInvokeEvent } from "electron";
import { constants as FsConstants } from "fs";
import { access, readFile } from "fs/promises";
import { join } from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export interface NativeGameInspectionResult {
    isRunning: boolean;
    detectedProcessName: string | null;
    tag: string;
    version: string;
    executablePath: string;
    executableExists: boolean;
}

interface LauncherConfig {
    tag?: string;
    name?: string;
    version?: string;
}

const DEFAULT_INSTALL_ROOT = "C:\\YostarGames";
const DEFAULT_SUBFOLDER = "AZUPRO_JP";
const DEFAULT_EXECUTABLE = "AzurPromiliaJP.exe";
const SAFE_EXECUTABLE_PATTERN = /^[A-Za-z0-9_.-]+\.exe$/i;

function sanitizeExecutableName(executableName: string): string | null {
    const trimmed = typeof executableName === "string" ? executableName.trim() : "";
    const candidate = trimmed || DEFAULT_EXECUTABLE;
    if (!SAFE_EXECUTABLE_PATTERN.test(candidate)) {
        return null;
    }
    if (candidate.toLowerCase().includes("launcher")) {
        return null;
    }
    return candidate;
}

async function pathExists(targetPath: string): Promise<boolean> {
    try {
        await access(targetPath, FsConstants.R_OK);
        return true;
    } catch {
        return false;
    }
}

async function readLauncherConfig(dirPath: string): Promise<LauncherConfig | null> {
    const configPath = join(dirPath, "game-launcher-config.json");
    try {
        const raw = await readFile(configPath, "utf-8");
        return JSON.parse(raw) as LauncherConfig;
    } catch {
        return null;
    }
}

async function isProcessRunning(exeName: string): Promise<boolean> {
    try {
        const { stdout } = await execFileAsync(
            "tasklist.exe",
            ["/FI", `IMAGENAME eq ${exeName}`, "/FO", "CSV", "/NH"],
            { windowsHide: true, timeout: 4000 }
        );
        const targetLower = exeName.toLowerCase();
        const lines = stdout.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        for (const line of lines) {
            if (!line.startsWith("\"")) continue;
            const firstColEnd = line.indexOf("\"", 1);
            if (firstColEnd <= 1) continue;
            const imageName = line.slice(1, firstColEnd).toLowerCase();
            if (imageName === targetLower && !imageName.includes("launcher")) {
                return true;
            }
        }
        return false;
    } catch {
        return false;
    }
}

export async function inspectGameState(
    _: IpcMainInvokeEvent,
    installRootPath: string,
    executableName: string
): Promise<NativeGameInspectionResult> {
    const root = (typeof installRootPath === "string" ? installRootPath.trim() : "") || DEFAULT_INSTALL_ROOT;
    const safeExeName = sanitizeExecutableName(executableName);

    let tag = DEFAULT_SUBFOLDER;
    let version = "";
    let executablePath = join(root, DEFAULT_SUBFOLDER, safeExeName ?? DEFAULT_EXECUTABLE);
    let executableExists = false;

    const candidateDirs = [join(root, DEFAULT_SUBFOLDER), root];
    for (const dir of candidateDirs) {
        const config = await readLauncherConfig(dir);
        if (config) {
            if (typeof config.tag === "string" && config.tag.trim()) {
                tag = config.tag.trim();
            }
            if (typeof config.version === "string" && config.version.trim()) {
                version = config.version.trim();
            }
        }

        if (safeExeName) {
            const candidateExe = join(dir, safeExeName);
            if (await pathExists(candidateExe)) {
                executablePath = candidateExe;
                executableExists = true;
                break;
            }
        }
    }

    if (!safeExeName) {
        return {
            isRunning: false,
            detectedProcessName: null,
            tag,
            version,
            executablePath,
            executableExists: false
        };
    }

    const isRunning = await isProcessRunning(safeExeName);

    return {
        isRunning,
        detectedProcessName: isRunning ? safeExeName : null,
        tag,
        version,
        executablePath,
        executableExists
    };
}
