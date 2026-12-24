const fs = require('fs');
const path = require('path');

const sharedDir = __dirname;
const filesToSync = ['package.json', 'roles.js', 'errorCodes.js'];

const syncTarget = (appRoot) => {
  const destDir = path.join(appRoot, 'node_modules', '@xlurn', 'shared');
  fs.mkdirSync(destDir, { recursive: true });
  for (const fileName of filesToSync) {
    const srcFile = path.join(sharedDir, fileName);
    const destFile = path.join(destDir, fileName);
    fs.copyFileSync(srcFile, destFile);
  }
};

const cliTargets = process.argv.slice(2);
if (cliTargets.length > 0) {
  for (const target of cliTargets) {
    syncTarget(path.resolve(target));
  }
} else {
  syncTarget(process.cwd());
}
