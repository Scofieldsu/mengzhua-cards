import { Capacitor, registerPlugin } from '@capacitor/core';

/** 存档文件：手动导出、导入，和写进「下载」目录的自动备份 */
export interface SaveFiles {
  /** 让玩家选位置存成文件；存好了 true，玩家取消 false */
  exportFile(name: string, text: string): Promise<boolean>;
  /** 让玩家选一个文件，返回内容；取消是 null */
  importFile(): Promise<string | null>;
  /** 能不能不问玩家就写进「下载」目录（安卓 10 起） */
  autoSupported(): Promise<boolean>;
  /** 同名的自动备份直接覆盖 */
  autoBackup(name: string, text: string): Promise<void>;
}

/** 安卓端 SaveFilesPlugin.java 的方法 */
export interface SaveFilesPlugin {
  exportFile(options: { name: string; text: string }): Promise<{ saved: boolean }>;
  importFile(): Promise<{ text?: string | null }>;
  autoSupported(): Promise<{ supported: boolean }>;
  autoBackup(options: { name: string; text: string }): Promise<void>;
}

export function nativeSaveFiles(plugin: SaveFilesPlugin): SaveFiles {
  return {
    exportFile: async (name, text) => (await plugin.exportFile({ name, text })).saved,
    importFile: async () => (await plugin.importFile()).text ?? null,
    autoSupported: async () => (await plugin.autoSupported()).supported,
    autoBackup: (name, text) => plugin.autoBackup({ name, text }),
  };
}

/** 网页版：下载文件、选文件；浏览器不能悄悄写文件，没有自动备份 */
export function webSaveFiles(): SaveFiles {
  return {
    async exportFile(name, text) {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return true;
    },
    importFile: () => new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.addEventListener('cancel', () => resolve(null));
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        if (file) file.text().then(resolve, reject);
        else resolve(null);
      });
      input.click();
    }),
    autoSupported: async () => false,
    autoBackup: async () => {},
  };
}

/** 真机用插件，其余用网页版 */
export function appSaveFiles(): SaveFiles {
  if (!Capacitor.isNativePlatform()) return webSaveFiles();
  return nativeSaveFiles(registerPlugin<SaveFilesPlugin>('SaveFiles'));
}
