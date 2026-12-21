const assert = require('node:assert/strict');
const { version } = require('./package.json');
const lockfile = require('./package-lock.json');
const plugin = require('./com.cajigas.absence.sdPlugin/package.json');
const manifest = require('./com.cajigas.absence.sdPlugin/manifest.json');

assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, 'package.json must use a stable MAJOR.MINOR.PATCH version.');
assert.equal(lockfile.version, version, 'package-lock.json version must match package.json.');
assert.equal(lockfile.packages[''].version, version, 'The lockfile root package version must match package.json.');
assert.equal(plugin.version, version, 'The plugin package.json version must match the root package.json.');
assert.equal(manifest.Version, `${version}.0`, 'Stream Deck manifest Version must match package.json with a .0 build number.');

const tag = process.argv[2];
if (tag !== undefined) {
    assert.equal(tag, `v${version}`, 'The release tag must match the package.json version with a v prefix.');
}
