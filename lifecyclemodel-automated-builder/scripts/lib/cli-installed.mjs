import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

// Legacy npm package path (historical @tiangong-lca/cli <= 0.4.x only).
// Standalone Rust tiangong-lca binaries are verified directly via
// `<binary> runtime describe --json` plus independent on-disk SHA-256 checks
// with zero Node subpath import.
const inspectProgram = `
const api = await import('@tiangong-lca/cli/runtime');
let input = '';
for await (const chunk of process.stdin) input += chunk;
const runtime = api.assertCliRuntimeMatches(JSON.parse(input));
process.stdout.write(JSON.stringify(runtime));
`;

const SHA256_RE = /^[a-f0-9]{64}$/u;

function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex');
}

function isWithinOrEqual(candidate, root) {
  const rel = path.relative(root, candidate);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function findStandaloneBinary(installation) {
  const stat = statSync(installation);
  if (stat.isFile()) return installation;
  if (!stat.isDirectory()) return null;
  const binName = process.platform === 'win32' ? 'tiangong-lca.exe' : 'tiangong-lca';
  for (const candidate of [path.join(installation, 'bin', binName), path.join(installation, binName)]) {
    if (existsSync(candidate) && lstatSync(candidate).isFile()) return candidate;
  }
  return null;
}

function isLegacyNpmPackageVersion(version) {
  if (typeof version !== 'string') return false;
  return /^0\.[0-4]\.(?:0|[1-9]\d*)(?:[-+][A-Za-z0-9.-]+)?$/u.test(version);
}

function isStandaloneReleaseVersion(version) {
  if (typeof version !== 'string') return false;
  return /^0\.(?:[5-9]|[1-9]\d+)\.(?:0|[1-9]\d*)(?:[-+][A-Za-z0-9.-]+)?$/u.test(version);
}

function hasLegacyNpmRuntimePackage(installation, expectedVersion) {
  if (!existsSync(installation) || !statSync(installation).isDirectory()) return false;
  const manifestPath = path.join(installation, 'package.json');
  if (!existsSync(manifestPath) || !lstatSync(manifestPath).isFile()) return false;
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const versionMatches =
      manifest?.version === undefined ||
      (manifest.version === expectedVersion && isLegacyNpmPackageVersion(manifest.version));
    return Boolean(
      manifest &&
      typeof manifest === 'object' &&
      manifest.name === '@tiangong-lca/cli' &&
      versionMatches &&
      manifest.exports &&
      typeof manifest.exports === 'object' &&
      Object.hasOwn(manifest.exports, './runtime'),
    );
  } catch {
    return false;
  }
}

function sameFileIdentity(left, right) {
  return left.dev === right.dev && left.ino === right.ino &&
    left.size === right.size && left.mtimeNs === right.mtimeNs;
}

function verifyStandaloneBinary(binaryPath, installation, expected, args, options, expectationSha256) {
  if (!expected || typeof expected !== 'object' || Array.isArray(expected) ||
      expected.schema !== 'tiangong-lca.cli-runtime-expectation.v1' ||
      (expected.scope !== undefined && expected.scope !== 'cli-binary') ||
      typeof expected.package_version !== 'string' || !expected.package_version ||
      typeof expected.content_sha256 !== 'string' || !SHA256_RE.test(expected.content_sha256) ||
      (expected.binary_sha256 !== undefined &&
        (typeof expected.binary_sha256 !== 'string' || !SHA256_RE.test(expected.binary_sha256)))) {
    throw new Error('Installed CLI runtime expectation is invalid.');
  }
  if (expected.node_version !== undefined || expected.node_sha256 !== undefined) {
    throw new Error('Standalone CLI binary does not satisfy a Node-bound runtime expectation.');
  }
  const realInstall = realpathSync(installation);
  const realBinary = realpathSync(binaryPath);
  const beforeStat = lstatSync(realBinary, { bigint: true });
  if (!isWithinOrEqual(realBinary, realInstall) || !beforeStat.isFile()) {
    throw new Error('Installed CLI binary resolves outside the selected installation.');
  }
  const binaryBytes = readFileSync(realBinary);
  const binarySha = sha256Hex(binaryBytes);
  const contentSha = sha256Hex(JSON.stringify([{
    path: path.basename(realBinary),
    bytes: binaryBytes.byteLength,
    sha256: binarySha,
  }]));
  if (contentSha !== expected.content_sha256) {
    throw new Error('Installed CLI binary content digest does not match the approved expectation.');
  }
  if (expected.binary_sha256 !== undefined && expected.binary_sha256 !== binarySha) {
    throw new Error('Installed CLI binary SHA-256 does not match the approved expectation.');
  }
  const inspect = (options.runtimeSpawnImpl ?? spawnSync)(realBinary,
    ['runtime', 'describe', '--json'], {
      cwd: path.dirname(realBinary),
      encoding: 'utf8', shell: false, stdio: 'pipe',
      env: options.spawnOptions?.env ?? process.env,
      maxBuffer: options.spawnOptions?.maxBuffer ?? 64 * 1024 * 1024,
    });
  if (inspect.error || inspect.status !== 0) {
    throw new Error(`Installed CLI identity verification failed; no installation, build or fallback was attempted: ${inspect.error?.message ?? inspect.stderr?.trim() ?? inspect.status}`);
  }
  const afterStat = lstatSync(realBinary, { bigint: true });
  if (!afterStat.isFile() || !sameFileIdentity(beforeStat, afterStat)) {
    throw new Error('Installed CLI binary changed during verification; no fallback was attempted.');
  }
  const runtime = JSON.parse(inspect.stdout);
  const hostPlatform = `${process.platform}-${process.arch}`;
  if (runtime?.schema !== 'tiangong-lca.cli-runtime-descriptor.v1' ||
      runtime.scope !== 'cli-binary' ||
      runtime.package?.name !== '@tiangong-lca/cli' ||
      runtime.package?.version !== expected.package_version ||
      runtime.platform !== hostPlatform ||
      (expected.platform !== undefined && runtime.platform !== expected.platform) ||
      runtime.binary?.sha256 !== binarySha ||
      runtime.binary?.bytes !== binaryBytes.byteLength ||
      runtime.content_sha256 !== contentSha ||
      !path.isAbsolute(runtime.package?.root ?? '') ||
      realpathSync(runtime.package.root) !== path.dirname(realBinary) ||
      !path.isAbsolute(runtime.command?.executable ?? '') ||
      realpathSync(runtime.command.executable) !== realBinary ||
      !Array.isArray(runtime.command?.argv) ||
      runtime.command.argv.length !== 0) {
    throw new Error('Installed CLI returned an unsupported or mismatched standalone runtime descriptor.');
  }
  return {
    mode: 'installed', command: runtime.command.executable,
    args: [...runtime.command.argv, ...args], runtime,
    selectionSource: options.cliSelectionSource ?? 'explicit',
    expectationSha256,
  };
}

export function installedInvocation(args, options) {
  const installation = options.cliInstallation;
  const file = options.cliRuntimeExpectationFile;
  const sha256 = options.cliRuntimeExpectationSha256;
  if (!path.isAbsolute(installation ?? '') || !path.isAbsolute(file ?? '') ||
      !SHA256_RE.test(sha256 ?? '')) {
    throw new Error('Installed CLI requires an absolute installation and expectation file, plus its independently trusted SHA-256. Configure the environment once; no source checkout is required.');
  }
  const bytes = readFileSync(file);
  if (sha256Hex(bytes) !== sha256) {
    throw new Error('Installed CLI runtime expectation changed; restore the approved evidence or explicitly configure newly qualified evidence. No fallback was attempted.');
  }
  let expected;
  try {
    expected = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new Error('Installed CLI runtime expectation is invalid.');
  }
  if (!expected || typeof expected !== 'object' || Array.isArray(expected) ||
      expected.schema !== 'tiangong-lca.cli-runtime-expectation.v1') {
    throw new Error('Installed CLI runtime expectation is invalid.');
  }
  const isNodeBoundExpectation = expected.node_version !== undefined || expected.node_sha256 !== undefined;
  const isStandaloneExpectation =
    expected.scope === 'cli-binary' ||
    expected.binary_sha256 !== undefined ||
    isStandaloneReleaseVersion(expected.package_version);
  if (isStandaloneExpectation && isNodeBoundExpectation) {
    throw new Error('Standalone CLI binary does not satisfy a Node-bound runtime expectation.');
  }
  const standaloneBinary = existsSync(installation) ? findStandaloneBinary(installation) : null;
  if (isStandaloneExpectation) {
    if (!standaloneBinary) {
      throw new Error('Installed standalone CLI binary is missing from the selected installation; no legacy fallback was attempted.');
    }
    return verifyStandaloneBinary(standaloneBinary, installation, expected, args, options, sha256);
  }
  if (standaloneBinary) {
    return verifyStandaloneBinary(standaloneBinary, installation, expected, args, options, sha256);
  }
  if (!hasLegacyNpmRuntimePackage(installation, expected.package_version)) {
    throw new Error('Installed CLI binary or legacy npm runtime package was not found at the selected installation; no fallback was attempted.');
  }
  const inspect = (options.runtimeSpawnImpl ?? spawnSync)(process.execPath,
    ['--input-type=module', '--eval', inspectProgram], {
      cwd: installation,
      input: bytes, encoding: 'utf8', shell: false, stdio: 'pipe',
      env: options.spawnOptions?.env ?? process.env,
      maxBuffer: options.spawnOptions?.maxBuffer ?? 64 * 1024 * 1024,
    });
  if (inspect.error || inspect.status !== 0) {
    throw new Error(`Installed CLI identity verification failed; no installation, build or fallback was attempted: ${inspect.error?.message ?? inspect.stderr?.trim() ?? inspect.status}`);
  }
  const runtime = JSON.parse(inspect.stdout);
  if (runtime?.schema !== 'tiangong-lca.cli-runtime-descriptor.v1' ||
      runtime.package?.name !== '@tiangong-lca/cli' ||
      realpathSync(runtime.package.root) !== realpathSync(installation) ||
      !path.isAbsolute(runtime.command?.executable ?? '') ||
      !Array.isArray(runtime.command?.argv) ||
      !runtime.command.argv.every((arg) => typeof arg === 'string')) {
    throw new Error('Installed CLI returned an unsupported public runtime descriptor.');
  }
  return {
    mode: 'installed', command: runtime.command.executable,
    args: [...runtime.command.argv, ...args], runtime,
    selectionSource: options.cliSelectionSource ?? 'explicit',
    expectationSha256: sha256,
  };
}
