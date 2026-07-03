# Obsidian Terminal + Claude

Plugin Obsidian qui ajoute une entrée au menu contextuel (clic droit sur un dossier ou un fichier dans l'explorateur de fichiers) pour ouvrir un terminal dans ce chemin et y lancer automatiquement [Claude Code](https://claude.com/claude-code).

Multi-OS : Windows, macOS et Linux.

## Fonctionnalités

- Clic droit sur un dossier → ouvre un terminal dans ce dossier et lance `claude`.
- Clic droit sur un fichier (optionnel, activé par défaut) → ouvre un terminal dans le dossier parent du fichier.
- Terminal configurable dans les réglages du plugin :
  - **Windows** : Windows Terminal (repli automatique sur `cmd` s'il n'est pas installé), Invite de commandes, ou PowerShell.
  - **macOS** : Terminal.app ou iTerm2.
  - **Linux** : auto-détection (`x-terminal-emulator`, GNOME Terminal, Konsole, Xfce Terminal, xterm) ou binaire personnalisé (ex: `alacritty`, `kitty`, `terminator`).
- Commande lancée dans le terminal configurable (par défaut `claude`, peut être remplacée par n'importe quelle commande).

## Installation

### Via BRAT (recommandé pendant la bêta)

Ce plugin n'est pas encore soumis au catalogue officiel des plugins communautaires. En attendant, installe-le via [BRAT](https://github.com/TfTHacker/obsidian42-brat) :

1. Installe le plugin communautaire **BRAT** (Obsidian42 - BRAT) depuis Réglages → Plugins tiers → Parcourir.
2. Réglages → BRAT → **Add beta plugin**.
3. Renseigne `https://github.com/RebelliousSmile/obsidian-terminal-claude`, laisse "Enable after installing the plugin" coché, puis **Add plugin**.
4. Le plugin s'installe et s'active automatiquement. Avec "Auto-update plugins at startup" activé dans BRAT, les nouvelles releases sont récupérées automatiquement.

### Manuelle

1. Télécharge `main.js`, `manifest.json` (et `styles.css` s'il existe) depuis la [dernière release](https://github.com/RebelliousSmile/obsidian-terminal-claude/releases).
2. Place-les dans `<ton-vault>/.obsidian/plugins/terminal-claude/`.
3. Recharge Obsidian et active le plugin dans Réglages → Plugins tiers.

### Développement

```bash
pnpm install
pnpm run build   # build de production (main.js)
pnpm run dev     # build + watch
```

## Réglages

Réglages → Plugins tiers → **Open Terminal + Claude** :

- **Commande à lancer** : commande exécutée une fois le terminal ouvert (par défaut `claude`).
- **Afficher aussi sur les fichiers** : active/désactive l'entrée de menu sur les fichiers (dossier parent).
- **Windows / macOS / Linux** : choix du terminal à utiliser par OS.

## Limitations connues

- Plugin desktop uniquement (`isDesktopOnly: true`) — un terminal n'a pas de sens sur mobile.
- Les chemins macOS et Linux suivent les conventions standards de ces outils mais n'ont pas été testés sur ces OS en conditions réelles ; ouvre une issue si tu rencontres un problème.

## Licence

MIT — voir [LICENSE](LICENSE).
