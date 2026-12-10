/**
 * Ships Icon Composer (.icon) bundles as iOS *alternate* app icons.
 *
 * Expo handles the primary `.icon` via `ios.icon`; expo-alternate-app-icons only knows PNGs.
 * This copies each `.icon` into the native project, adds it as a resource and lets actool
 * compile it as an alternate icon set. The icon's name is the bundle's file name
 * (`Cume2.icon` → `setAlternateAppIcon('Cume2')`).
 *
 * Usage: ["./plugins/with-alternate-icon-composer", ["./assets/icons/Cume2.icon"]]
 */
const { IOSConfig, withDangerousMod, withXcodeProject } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

/** @type {import('expo/config-plugins').ConfigPlugin<string[]>} */
function withAlternateIconComposer(config, icons = []) {
  if (!icons.length) return config;
  const names = icons.map((p) => path.basename(p, '.icon'));

  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const { projectRoot, platformProjectRoot, projectName } = cfg.modRequest;
      for (const icon of icons) {
        const src = path.resolve(projectRoot, icon);
        if (!fs.existsSync(src)) throw new Error(`[alternate-icon-composer] not found: ${icon}`);
        const dest = path.join(platformProjectRoot, projectName, path.basename(icon));
        await fs.promises.rm(dest, { recursive: true, force: true });
        await fs.promises.cp(src, dest, { recursive: true });
      }
      return cfg;
    },
  ]);

  config = withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const { projectName } = cfg.modRequest;
    for (const name of names) {
      const filepath = `${projectName}/${name}.icon`;
      if (!project.hasFile(filepath)) {
        IOSConfig.XcodeUtils.addResourceFileToGroup({ filepath, groupName: projectName, project, isBuildFile: true });
      }
    }
    const [, target] = IOSConfig.Target.findNativeTargetByName(project, projectName);
    const appConfigs = IOSConfig.XcodeUtils.getBuildConfigurationsForListId(project, target.buildConfigurationList);
    const appIds = new Set(appConfigs.map(([id]) => id));
    // expo-alternate-app-icons writes the setting on *every* configuration, project level included,
    // which leaks into extension targets (widgets). Keep it on the app target only.
    // (This plugin is listed before expo-alternate-app-icons in app.json, so its mod runs after.)
    const all = project.pbxXCBuildConfigurationSection();
    for (const [id, c] of Object.entries(all)) {
      if (!c?.buildSettings || appIds.has(id)) continue;
      delete c.buildSettings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES;
    }
    for (const [, c] of appConfigs) {
      if (!c?.buildSettings) continue;
      const raw = c.buildSettings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES;
      const existing = (Array.isArray(raw) ? raw : String(raw ?? '').split(/[\s,]+/)).map((s) => String(s).replace(/"/g, '')).filter(Boolean);
      c.buildSettings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = `"${[...new Set([...existing, ...names])].join(' ')}"`;
      c.buildSettings.ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS = 'YES';
    }
    return cfg;
  });

  return config;
}

module.exports = withAlternateIconComposer;
