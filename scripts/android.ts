/**
 * 安卓打包。脚本自己找 JDK 21 和 Android SDK，不改系统环境变量。
 *
 *   node scripts/android.ts sync
 *   node scripts/android.ts debug
 *   node scripts/android.ts release
 *   node scripts/android.ts check debug
 *   node scripts/android.ts check release
 *
 * debug 是「萌爪测试版」，包名带 .debug，和正式版各装各的，存档也各存各的。
 * release 打完会自动核对签名证书、包名和版本号，不对就删掉 APK 并报错：那样的包装不到旧版上面。
 *
 * release 的密钥库默认在 %USERPROFILE%\.mengzhua\，换目录时设 MZ_KEYSTORE_DIR。
 * 密钥丢了就没法给手机上的旧版升级，所以找不到时报错，不会悄悄生成新的。密钥和密码不要提交。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertApk,
  assertReleaseCert,
  expectedIdentity,
  findJdk21,
  findSdk,
  gradleUserHome,
  localPropertiesText,
  parseAaptList,
  parseBadging,
  parseCertSha256,
  seedGradleWrapper,
  type ApkKind,
} from './lib/android-tool.ts';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const androidDir = join(root, 'android');

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function tools(): { jdk: string; sdk: string; env: NodeJS.ProcessEnv } {
  const localAppData = process.env.LOCALAPPDATA;
  const microsoft = localAppData ? join(localAppData, 'Programs', 'Microsoft') : '';
  const jdk = findJdk21(process.env.JAVA_HOME, microsoft);
  if (!jdk) fail('找不到 JDK 21。请安装到 %LOCALAPPDATA%\\Programs\\Microsoft\\jdk-21*（现在系统 JAVA_HOME 如果是 25，脚本会忽略它）。');
  const propsPath = join(androidDir, 'local.properties');
  const existing = existsSync(propsPath) ? readFileSync(propsPath, 'utf8') : null;
  const sdk = findSdk(existing, localAppData);
  if (!sdk) fail('找不到 Android SDK。请安装到 %LOCALAPPDATA%\\Android\\Sdk，或在 android/local.properties 里写 sdk.dir。');
  if (!existing) writeFileSync(propsPath, localPropertiesText(sdk));
  const env: NodeJS.ProcessEnv = { ...process.env, JAVA_HOME: jdk };
  const bin = join(jdk, 'bin');
  env.Path = process.env.Path ? `${bin};${process.env.Path}` : bin;
  return { jdk, sdk, env };
}

/** 地址和 sha256 以 gradle-wrapper.properties 为准；子进程继承同一个 GRADLE_USER_HOME。 */
function ensureGradleDist(): void {
  const properties = readFileSync(join(androidDir, 'gradle', 'wrapper', 'gradle-wrapper.properties'), 'utf8');
  try {
    const action = seedGradleWrapper({ userHome: gradleUserHome(process.env.GRADLE_USER_HOME, homedir()), properties });
    const note = { installed: '已经装好', ready: 'zip 已在缓存里', download: '已从镜像下好并校验' }[action];
    console.log(`Gradle 包装器：${note}`);
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
}

function run(cmd: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): void {
  const result = spawnSync(cmd, args, { cwd, env, stdio: 'inherit', shell: true });
  if (result.status !== 0) fail(`${cmd} ${args.join(' ')} 失败（退出码 ${result.status ?? '无'}）`);
}

function sync(env: NodeJS.ProcessEnv): void {
  run('npm', ['run', 'build'], root, env);
  run('npx', ['cap', 'sync', 'android'], root, env);
}

function keystoreDir(): string {
  return process.env.MZ_KEYSTORE_DIR && process.env.MZ_KEYSTORE_DIR.trim()
    ? process.env.MZ_KEYSTORE_DIR.trim()
    : join(homedir(), '.mengzhua');
}

function requireKeystore(): void {
  const dir = keystoreDir();
  const missing = ['mengzhua.jks', 'signing.properties'].filter(name => !existsSync(join(dir, name)));
  if (missing.length === 0) return;
  fail(`${dir} 里没有 ${missing.join(' 和 ')}。请把备份的整个 .mengzhua 目录拷回来再打包；换一把新密钥打出来的包，手机上的旧版装不上去，只能卸载重来。`);
}

function apkFile(kind: ApkKind): string {
  return join(androidDir, 'app', 'build', 'outputs', 'apk', kind, `app-${kind}.apk`);
}

/** 返回发现的问题；空数组就是可以发 */
function check(kind: ApkKind, sdk: string, jdk: string): string[] {
  const apk = apkFile(kind);
  if (!existsSync(apk)) fail(`没有 ${apk}。先跑 npm run android:${kind}。`);
  const exe = process.platform === 'win32' ? '.exe' : '';
  const aapt = join(sdk, 'build-tools', '37.0.0', `aapt${exe}`);
  if (!existsSync(aapt)) fail(`找不到 ${aapt}。需要 build-tools 37.0.0。`);
  const badging = spawnSync(aapt, ['dump', 'badging', apk], { encoding: 'utf8' });
  if (badging.status !== 0) fail(badging.stderr || 'aapt dump badging 失败');
  const xml = spawnSync(aapt, ['dump', 'xmltree', apk, 'AndroidManifest.xml'], { encoding: 'utf8' });
  if (xml.status !== 0) fail(xml.stderr || 'aapt dump xmltree 失败');
  const resources = spawnSync(aapt, ['dump', 'resources', apk], { encoding: 'utf8' });
  if (resources.status !== 0) fail(resources.stderr || 'aapt dump resources 失败');
  const list = spawnSync(aapt, ['list', '-v', apk], { encoding: 'utf8' });
  if (list.status !== 0) fail(list.stderr || 'aapt list -v 失败');
  const manifest = xml.stdout ?? '';
  const portrait = /android:screenOrientation\(0x[0-9a-f]+\)=\(type 0x10\)0x1\b/.test(manifest)
    || manifest.includes('android:screenOrientation="portrait"');
  const info = parseBadging(badging.stdout ?? '');
  const entries = parseAaptList(list.stdout ?? '');
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
  const problems = assertApk(expectedIdentity(kind, version), info, portrait ? 'android:screenOrientation="portrait"' : manifest, resources.stdout ?? '', statSync(apk).size, entries);
  if (kind === 'release') {
    // 直接跑 jar：apksigner 在 Windows 上是 .bat，Node 不经 shell 开不了
    const signer = spawnSync(join(jdk, 'bin', `java${exe}`), ['-jar', join(sdk, 'build-tools', '37.0.0', 'lib', 'apksigner.jar'), 'verify', '--print-certs', apk], { encoding: 'utf8' });
    if (signer.error) fail(`没法运行 apksigner：${signer.error.message}`);
    problems.push(...assertReleaseCert(signer.status === 0 ? parseCertSha256(signer.stdout ?? '') : []));
  }
  if (problems.length) return problems;
  const mb = (statSync(apk).size / 1024 / 1024).toFixed(1);
  console.log(`${kind} APK ${mb} MB，包名 ${info.packageName}，minSdk ${info.minSdk}，targetSdk ${info.targetSdk}，无 INTERNET，竖屏${kind === 'release' ? '，签名证书正确' : ''}`);
  console.log(`版本 ${info.versionName}（${info.versionCode}）`);
  return [];
}

function main(): void {
  const cmd = process.argv[2];
  const { jdk, sdk, env } = tools();
  if (cmd === 'sync') {
    sync(env);
    return;
  }
  if (cmd === 'debug') {
    ensureGradleDist();
    sync(env);
    run('gradlew.bat', ['assembleDebug'], androidDir, env);
    console.log(apkFile('debug'));
    return;
  }
  if (cmd === 'release') {
    ensureGradleDist();
    requireKeystore();
    sync(env);
    env.MZ_KEYSTORE_DIR = keystoreDir();
    run('gradlew.bat', ['assembleRelease'], androidDir, env);
    const problems = check('release', sdk, jdk);
    if (problems.length) {
      rmSync(apkFile('release'), { force: true });
      fail(`${problems.join('\n')}\n已删掉这个 APK。`);
    }
    console.log(apkFile('release'));
    return;
  }
  if (cmd === 'check') {
    const kind = process.argv[3];
    if (kind !== 'debug' && kind !== 'release') fail('用法：node scripts/android.ts check debug|release');
    const problems = check(kind, sdk, jdk);
    if (problems.length) fail(problems.join('\n'));
    return;
  }
  fail('用法：node scripts/android.ts sync|debug|release|check');
}

main();
