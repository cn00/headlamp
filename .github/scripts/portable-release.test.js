const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const workflow = fs.readFileSync(path.join(__dirname, '../workflows/app.yml'), 'utf8');
const match = workflow.match(
  /    - name: Publish portable ZIPs\r?\n[\s\S]*?      run: \|\r?\n((?:        .*(?:\r?\n|$))+)/
);
assert.ok(match, 'Portable release script not found');
const script = match[1].replace(/^ {8}/gm, '');
const macMatch = workflow.match(
  /    - name: Verify macOS ad-hoc signatures\r?\n      run: \|\r?\n((?:        .*(?:\r?\n|$))+)/
);
assert.ok(macMatch, 'macOS signature verification script not found');
const macScript = macMatch[1].replace(/^ {8}/gm, '');
const mockGh = `
gh() {
  printf '%s\\n' "$*" >> calls.log
  case "$*" in
    *git/ref/heads/main*) printf '%s\\n' "$MAIN_SHA" ;;
    "release view "*) return "$VIEW_STATUS" ;;
  esac
}
`;

function runPublish(t, { refType = 'branch', refName = 'main', mainSha = 'commit', view = '0', missing = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'headlamp-portable-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const portable = path.join(dir, 'portable');
  fs.mkdirSync(portable);
  for (const [platform, arches] of [
    ['linux', ['x64', 'arm64', 'armv7l']],
    ['win', ['x64', 'arm64']],
    ['mac', ['x64', 'arm64']],
  ]) {
    for (const arch of arches) {
      if (missing && platform === 'linux' && arch === 'x64') continue;
      fs.writeFileSync(path.join(portable, `Headlamp-portable-${platform}-${arch}.zip`), 'fixture');
    }
  }
  const result = spawnSync(process.env.HEADLAMP_TEST_BASH || 'bash', [], {
    cwd: dir,
    input: mockGh + script,
    encoding: 'utf8',
    env: {
      ...process.env,
      REPO: 'owner/repo',
      REF_TYPE: refType,
      REF_NAME: refName,
      GITHUB_SHA: 'commit',
      MAIN_SHA: mainSha,
      VIEW_STATUS: view,
    },
  });
  assert.ifError(result.error);
  const log = path.join(dir, 'calls.log');
  return { result, calls: fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '' };
}

test('main creates and updates latest before overwriting portable assets', t => {
  const { result, calls } = runPublish(t, { view: '1' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(calls, /release create latest .*--prerelease --latest=false/);
  assert.match(calls, /git\/refs\/tags\/latest .*sha=commit .*force=true/);
  assert.match(calls, /release upload latest .*--clobber/);
});

test('version tags create or reuse their own release without moving latest', t => {
  for (const view of ['0', '1']) {
    const { result, calls } = runPublish(t, { refType: 'tag', refName: 'v1.2.3', view });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(calls.includes('release create v1.2.3'), view === '1');
    if (view === '1') assert.match(calls, /--verify-tag/);
    assert.match(calls, /release upload v1\.2\.3 .*--clobber/);
    assert.doesNotMatch(calls, /git\/refs\/tags\/latest/);
  }
});

test('stale main and incomplete builds cannot publish', t => {
  for (const options of [{ mainSha: 'newer' }, { missing: true }]) {
    const { result, calls } = runPublish(t, options);
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(calls, /release (create|upload)|git\/refs\/tags\/latest/);
  }
});

test('macOS signature checks require valid ad-hoc signatures for both architectures', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'headlamp-mac-signature-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const archDir of ['mac', 'mac-arm64']) {
    fs.mkdirSync(path.join(dir, 'app', 'dist', archDir, 'Headlamp.app'), { recursive: true });
  }
  const mockCodesign = `
codesign() {
  printf '%s\\n' "$*" >> codesign.log
  if [ "$1" = --display ]; then
    echo "$SIGNATURE" >&2
  elif [ "$FAIL_ARM64" = true ] && [[ "$*" == *mac-arm64* ]]; then
    return 1
  fi
}
`;
  for (const [signature, failArm64, expected] of [
    ['Signature=adhoc', 'false', 0],
    ['Signature=Developer ID', 'false', 1],
    ['Signature=adhoc', 'true', 1],
  ]) {
    const log = path.join(dir, 'codesign.log');
    if (fs.existsSync(log)) fs.unlinkSync(log);
    const result = spawnSync(process.env.HEADLAMP_TEST_BASH || 'bash', [], {
      cwd: dir,
      input: mockCodesign + macScript,
      encoding: 'utf8',
      env: { ...process.env, SIGNATURE: signature, FAIL_ARM64: failArm64 },
    });
    assert.ifError(result.error);
    assert.equal(result.status, expected, result.stderr);
    if (expected === 0) {
      const calls = fs.readFileSync(log, 'utf8');
      assert.match(calls, /--verify .*app\/dist\/mac\/Headlamp\.app/);
      assert.match(calls, /--verify .*app\/dist\/mac-arm64\/Headlamp\.app/);
    }
  }
});
