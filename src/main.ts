import { cryptoRng } from './engine/rng';
import { appHaptics } from './native/haptics';
import { appSaveFiles } from './native/saveFiles';
import { bootNative } from './native/shell';
import { appStorage } from './native/storage';
import { showBootFailure, startApp } from './ui/boot';
import { browserProbe } from './ui/webview';

const root = document.getElementById('app');
if (root) {
  void bootNative(
    () => startApp(root, { kv: appStorage(), files: appSaveFiles(), now: () => Date.now(), rng: cryptoRng(), haptics: appHaptics(), probe: browserProbe() }),
    err => showBootFailure(root, err),
  );
}
