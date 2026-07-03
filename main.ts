import { App, Menu, Notice, Plugin, PluginSettingTab, Setting, TAbstractFile, TFolder } from "obsidian";
import { spawn, ChildProcess } from "child_process";
import * as path from "path";

type WindowsTerminalChoice = "wt" | "cmd" | "powershell";
type MacTerminalChoice = "terminal" | "iterm";
type LinuxTerminalChoice = "auto" | "gnome-terminal" | "konsole" | "xfce4-terminal" | "xterm" | "custom";

interface TerminalClaudeSettings {
	claudeCommand: string;
	showOnFiles: boolean;
	windowsTerminal: WindowsTerminalChoice;
	macTerminal: MacTerminalChoice;
	linuxTerminal: LinuxTerminalChoice;
	linuxCustomBin: string;
}

const DEFAULT_SETTINGS: TerminalClaudeSettings = {
	claudeCommand: "claude",
	showOnFiles: true,
	windowsTerminal: "wt",
	macTerminal: "terminal",
	linuxTerminal: "auto",
	linuxCustomBin: "",
};

// Quote a path for a POSIX shell (single-quote wrap, escaping embedded single quotes).
function posixQuote(value: string): string {
	return `'${value.replace(/'/g, `'\\''`)}'`;
}

// Escape a string for embedding inside an AppleScript double-quoted literal.
function appleScriptEscape(value: string): string {
	return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function spawnDetached(bin: string, args: string[]): ChildProcess {
	const child = spawn(bin, args, { detached: true, stdio: "ignore", shell: false });
	child.unref();
	return child;
}

function notifyFailure(context: string) {
	new Notice(`Impossible d'ouvrir un terminal (${context}). Vérifie les réglages du plugin.`);
}

// --- Windows ---------------------------------------------------------------

function openWithWindowsTerminal(folder: string, cmd: string, fallbackToCmd: boolean) {
	spawnDetached("wt.exe", ["-d", folder, "cmd", "/k", cmd]).on("error", (err: NodeJS.ErrnoException) => {
		if (err.code === "ENOENT" && fallbackToCmd) return openWithCmd(folder, cmd);
		notifyFailure("wt.exe introuvable");
	});
}

function openWithCmd(folder: string, cmd: string) {
	spawnDetached("cmd.exe", ["/c", "start", '""', "cmd", "/k", `cd /d "${folder}" && ${cmd}`]).on("error", () =>
		notifyFailure("cmd.exe")
	);
}

function openWithPowershell(folder: string, cmd: string) {
	spawnDetached("cmd.exe", [
		"/c",
		"start",
		'""',
		"powershell",
		"-NoExit",
		"-Command",
		`Set-Location -LiteralPath '${folder}'; ${cmd}`,
	]).on("error", () => notifyFailure("powershell.exe"));
}

function openOnWindows(folder: string, cmd: string, choice: WindowsTerminalChoice) {
	if (choice === "cmd") return openWithCmd(folder, cmd);
	if (choice === "powershell") return openWithPowershell(folder, cmd);
	return openWithWindowsTerminal(folder, cmd, true);
}

// --- macOS -------------------------------------------------------------------

function openWithMacTerminalApp(folder: string, cmd: string) {
	const inner = `cd ${posixQuote(folder)} && ${cmd}`;
	const script = `tell application "Terminal"\n\tdo script "${appleScriptEscape(inner)}"\n\tactivate\nend tell`;
	spawnDetached("osascript", ["-e", script]).on("error", () => notifyFailure("Terminal.app"));
}

function openWithIterm(folder: string, cmd: string) {
	const inner = `cd ${posixQuote(folder)} && ${cmd}`;
	const script = [
		'tell application "iTerm"',
		"\tcreate window with default profile",
		"\ttell current session of current window",
		`\t\twrite text "${appleScriptEscape(inner)}"`,
		"\tend tell",
		"end tell",
	].join("\n");
	spawnDetached("osascript", ["-e", script]).on("error", () => notifyFailure("iTerm2 (vérifie qu'il est installé)"));
}

function openOnMac(folder: string, cmd: string, choice: MacTerminalChoice) {
	if (choice === "iterm") return openWithIterm(folder, cmd);
	return openWithMacTerminalApp(folder, cmd);
}

// --- Linux ---------------------------------------------------------------

function openOnLinux(folder: string, cmd: string, choice: LinuxTerminalChoice, customBin: string) {
	const innerCmd = `${cmd}; exec bash`;

	type Candidate = { bin: string; args: string[] };
	const namedCandidates: Record<Exclude<LinuxTerminalChoice, "auto" | "custom">, Candidate> = {
		"gnome-terminal": { bin: "gnome-terminal", args: [`--working-directory=${folder}`, "--", "bash", "-c", innerCmd] },
		konsole: { bin: "konsole", args: ["--workdir", folder, "-e", "bash", "-c", innerCmd] },
		"xfce4-terminal": { bin: "xfce4-terminal", args: ["--working-directory", folder, "-e", `bash -c "${innerCmd}"`] },
		xterm: { bin: "xterm", args: ["-e", "bash", "-c", `cd ${posixQuote(folder)} && ${innerCmd}`] },
	};

	if (choice === "custom") {
		const bin = customBin.trim();
		if (!bin) return notifyFailure("aucun binaire personnalisé renseigné");
		return spawnDetached(bin, ["-e", "bash", "-c", `cd ${posixQuote(folder)} && ${innerCmd}`]).on(
			"error",
			(err: NodeJS.ErrnoException) => err.code === "ENOENT" && notifyFailure(`"${bin}" introuvable`)
		);
	}

	if (choice !== "auto") {
		const { bin, args } = namedCandidates[choice];
		return spawnDetached(bin, args).on(
			"error",
			(err: NodeJS.ErrnoException) => err.code === "ENOENT" && notifyFailure(`"${bin}" introuvable`)
		);
	}

	const candidates: Candidate[] = [
		{ bin: "x-terminal-emulator", args: ["-e", "bash", "-c", `cd ${posixQuote(folder)} && ${innerCmd}`] },
		namedCandidates["gnome-terminal"],
		namedCandidates.konsole,
		namedCandidates["xfce4-terminal"],
		namedCandidates.xterm,
	];

	const tryNext = (index: number) => {
		if (index >= candidates.length) {
			notifyFailure("aucun terminal connu détecté — choisis-en un dans les réglages");
			return;
		}
		const { bin, args } = candidates[index];
		spawnDetached(bin, args).on("error", (err: NodeJS.ErrnoException) => {
			if (err.code === "ENOENT") tryNext(index + 1);
		});
	};

	tryNext(0);
}

// --- Dispatch ---------------------------------------------------------------

function openTerminalAt(folder: string, cmd: string, settings: TerminalClaudeSettings) {
	if (process.platform === "win32") return openOnWindows(folder, cmd, settings.windowsTerminal);
	if (process.platform === "darwin") return openOnMac(folder, cmd, settings.macTerminal);
	return openOnLinux(folder, cmd, settings.linuxTerminal, settings.linuxCustomBin);
}

export default class TerminalClaudePlugin extends Plugin {
	settings: TerminalClaudeSettings;

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new TerminalClaudeSettingTab(this.app, this));

		this.registerEvent(
			this.app.workspace.on("file-menu", (menu: Menu, file: TAbstractFile) => {
				const isFolder = file instanceof TFolder;
				if (!isFolder && !this.settings.showOnFiles) return;

				const folder = isFolder ? file.path : path.dirname(file.path);
				const absoluteFolder = this.resolveVaultPath(folder);
				if (!absoluteFolder) return;

				menu.addItem((item) => {
					item
						.setTitle("Ouvrir un terminal ici + Claude")
						.setIcon("terminal-square")
						.onClick(() => openTerminalAt(absoluteFolder, this.settings.claudeCommand, this.settings));
				});
			})
		);
	}

	// Le vault peut être ouvert depuis un chemin absolu (desktop) : on le récupère via l'adapter.
	resolveVaultPath(relativeFolder: string): string | null {
		const adapter = this.app.vault.adapter as unknown as { getBasePath?: () => string };
		if (typeof adapter.getBasePath !== "function") return null;
		const base = adapter.getBasePath();
		return relativeFolder === "" || relativeFolder === "/" ? base : path.join(base, relativeFolder);
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}

class TerminalClaudeSettingTab extends PluginSettingTab {
	plugin: TerminalClaudePlugin;

	constructor(app: App, plugin: TerminalClaudePlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Commande à lancer")
			.setDesc("Commande exécutée dans le terminal une fois ouvert (par défaut : claude).")
			.addText((text) =>
				text.setValue(this.plugin.settings.claudeCommand).onChange(async (value) => {
					this.plugin.settings.claudeCommand = value || "claude";
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("Afficher aussi sur les fichiers")
			.setDesc("Si activé, le clic droit sur un fichier ouvre un terminal dans son dossier parent (pas seulement sur les dossiers).")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.showOnFiles).onChange(async (value) => {
					this.plugin.settings.showOnFiles = value;
					await this.plugin.saveSettings();
				})
			);

		containerEl.createEl("h3", { text: "Windows" });
		new Setting(containerEl)
			.setName("Terminal à utiliser")
			.setDesc("Windows Terminal se replie automatiquement sur cmd s'il n'est pas installé.")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ wt: "Windows Terminal", cmd: "Invite de commandes (cmd)", powershell: "PowerShell" })
					.setValue(this.plugin.settings.windowsTerminal)
					.onChange(async (value) => {
						this.plugin.settings.windowsTerminal = value as WindowsTerminalChoice;
						await this.plugin.saveSettings();
					})
			);

		containerEl.createEl("h3", { text: "macOS" });
		new Setting(containerEl)
			.setName("Terminal à utiliser")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ terminal: "Terminal.app", iterm: "iTerm2" })
					.setValue(this.plugin.settings.macTerminal)
					.onChange(async (value) => {
						this.plugin.settings.macTerminal = value as MacTerminalChoice;
						await this.plugin.saveSettings();
					})
			);

		containerEl.createEl("h3", { text: "Linux" });
		new Setting(containerEl)
			.setName("Terminal à utiliser")
			.setDesc("« Auto-détection » essaie x-terminal-emulator, gnome-terminal, konsole, xfce4-terminal puis xterm.")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({
						auto: "Auto-détection",
						"gnome-terminal": "GNOME Terminal",
						konsole: "Konsole",
						"xfce4-terminal": "Xfce Terminal",
						xterm: "xterm",
						custom: "Personnalisé…",
					})
					.setValue(this.plugin.settings.linuxTerminal)
					.onChange(async (value) => {
						this.plugin.settings.linuxTerminal = value as LinuxTerminalChoice;
						await this.plugin.saveSettings();
						this.display();
					})
			);

		if (this.plugin.settings.linuxTerminal === "custom") {
			new Setting(containerEl)
				.setName("Binaire personnalisé")
				.setDesc("Nom du binaire à lancer (ex: alacritty, kitty, terminator), invoqué comme `<bin> -e bash -c \"...\"`.")
				.addText((text) =>
					text.setValue(this.plugin.settings.linuxCustomBin).onChange(async (value) => {
						this.plugin.settings.linuxCustomBin = value;
						await this.plugin.saveSettings();
					})
				);
		}
	}
}
