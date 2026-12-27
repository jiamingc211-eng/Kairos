const path = require('node:path');
const fs = require('node:fs');

/**
 * Inject our unified luxury blue Kairos icon directly into the packaged Windows .exe
 * using rcedit, so the desktop shortcut, taskbar, installer, and app window ALL share
 * the exact same high-res icon without needing macOS symlinks from winCodeSign.
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const icoPath = path.join(context.packager.projectDir, 'build', 'icon.ico');

  if (!fs.existsSync(exePath) || !fs.existsSync(icoPath)) {
    console.warn('[afterPack] Skipped icon injection: missing exe or icon.ico');
    return;
  }

  const rceditMod = require('rcedit');
  const rcedit = typeof rceditMod === 'function' ? rceditMod : rceditMod.rcedit;

  console.log(`[afterPack] Injecting unified Kairos icon into ${exePath}`);
  await rcedit(exePath, {
    icon: icoPath,
    'version-string': {
      ProductName: 'Kairos',
      FileDescription: 'Kairos 科研工作平台',
      CompanyName: 'Kairos',
    },
  });
  console.log('[afterPack] Icon & executable metadata injected successfully.');
};
