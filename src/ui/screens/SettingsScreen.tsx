import { useEffect, useState } from 'preact/hooks';
import { TopBar } from '../components/TopBar';
import { useServices, useSnapshot } from '../hooks';
import { backupTimeText, summaryText } from '../model/saveText';
import type { SaveCareInfo } from '../saveCare';
import type { Route } from '../store';
import { tapVersion } from '../perf';
import { APP_VERSION } from '../version';

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange(v: boolean): void }) {
  return (
    <div class="mz-row">
      <div>
        {label}
        <small>{hint}</small>
      </div>
      <button class="mz-switch" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />
    </div>
  );
}

function ActionRow({ label, hint, action, disabled, onClick }: { label: string; hint: string; action: string; disabled: boolean; onClick(): void }) {
  return (
    <div class="mz-row">
      <div>
        {label}
        <small>{hint}</small>
      </div>
      <button class="mz-btn mz-row-btn" aria-label={label} disabled={disabled} onClick={onClick}>{action}</button>
    </div>
  );
}

function autoHint(auto: SaveCareInfo['auto'] | undefined): string {
  if (!auto) return '正在查看…';
  if (!auto.supported) return '这台设备不支持，请记得手动导出';
  return auto.last === null ? '开过盒以后，每天存一份到手机的「下载」目录' : `上次 ${backupTimeText(auto.last)}，在手机的「下载」目录`;
}

function SaveSection() {
  const { care } = useServices();
  const { game } = useSnapshot();
  const [info, setInfo] = useState<SaveCareInfo | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void care.info().then(next => { if (alive) setInfo(next); });
    return () => { alive = false; };
    // 换过存档之后 createdAt 变了，恢复位里的那份也变了
  }, [care, game.createdAt, busy]);
  const run = (task: () => Promise<void>) => () => {
    setBusy(true);
    void task().finally(() => setBusy(false));
  };
  const waiting = game.setAside ? game.setAside.cards.length + game.setAside.pets.length : 0;
  return (
    <>
      <p class="mz-section-title">存档</p>
      <div class="mz-list">
        <ActionRow label="导出存档" hint="存成一个文件，换手机或重装前先导一份" action="导出" disabled={busy} onClick={run(() => care.exportSave())} />
        <ActionRow label="导入存档" hint="从导出的文件或自动备份里恢复" action="导入" disabled={busy} onClick={run(() => care.importSave())} />
        {info?.previous && (
          <ActionRow label="之前的进度" hint={summaryText(info.previous)} action="换回" disabled={busy} onClick={run(() => care.restorePrevious())} />
        )}
        <div class="mz-row">
          <div>
            自动备份
            <small>{autoHint(info?.auto)}</small>
          </div>
        </div>
        {waiting > 0 && (
          <div class="mz-row">
            <div>
              暂存的卡和宠物
              <small>{waiting} 个来自更新的版本，先替你收着，更新后自动放回</small>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/** 设置页从哪页进来的，返回就回哪页（含款式详情这样的完整路由） */
export function SettingsScreen({ back }: { back: Route }) {
  const { store } = useServices();
  const { settings } = useSnapshot().game;
  const set = (patch: Partial<typeof settings>) => void store.dispatch({ type: 'updateSettings', patch });
  return (
    <section class="mz-screen" data-screen="settings">
      <TopBar title="设置" onBack={() => store.go(back)} />
      <div class="mz-scroll">
        <div class="mz-list">
          <Toggle label="震动反馈" hint="开盒、领奖时手机轻轻震一下" checked={settings.haptics} onChange={v => set({ haptics: v })} />
          <Toggle label="跳过开盒动画" hint="开盒直接翻开卡片看结果" checked={settings.skipAnimation} onChange={v => set({ skipAnimation: v })} />
        </div>
        <SaveSection />
        <p class="mz-section-title">关于</p>
        <div class="mz-list">
          <div
            class="mz-row"
            role="button"
            tabIndex={0}
            onClick={() => tapVersion()}
            onKeyDown={e => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              // 空格的默认动作是滚动页面
              if (e.key === ' ') e.preventDefault();
              tapVersion();
            }}
          >
            版本
            <span class="value">{APP_VERSION}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
