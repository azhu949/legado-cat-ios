import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { requireOptionalNativeModule } from 'expo-modules-core';

import { createRepositories, getDatabase } from '@/database';
import type { ColorSchemeName } from '@/theme';
import {
  DEFAULT_BACKGROUND,
  findIllustration,
  type BackgroundAction,
  type BookshelfBackground,
  type BookshelfBackgrounds,
} from '@/theme/bookshelfBackgrounds';
import { createId } from '@/utils/id';
import { logger } from '@/utils/logger';

// 设置不随应用内备份导出。只记文件名，容器路径变化时按当前文档目录重新定位。
type BackgroundScope = 'bookshelf' | 'profile';
const settingKey = (scope: BackgroundScope, scheme: ColorSchemeName) =>
  `local.${scope}Background.${scheme}`;
// 原生模块的照片校验和备份排除固定使用该目录，两个页面只拆分设置键。
const directoryName = 'bookshelf-backgrounds';
const nativePhotos = requireOptionalNativeModule<{
  excludeFromBackup(): Promise<void>;
  validatePhoto(fileName: string): Promise<void>;
}>('ReadFlowBookshelf');

function parseBackground(
  scope: BackgroundScope,
  scheme: ColorSchemeName,
  raw: string | null,
): BookshelfBackground {
  if (!raw) return DEFAULT_BACKGROUND;
  try {
    const { choice, fileName } = JSON.parse(raw);
    let photoUri = '';
    if (
      typeof fileName === 'string' &&
      fileName.startsWith(`${scheme}_`) &&
      /^[a-z0-9_-]+\.[a-z0-9]{1,10}$/i.test(fileName)
    ) {
      const file = new File(Paths.document, directoryName, fileName);
      if (file.exists) photoUri = file.uri;
    }
    if (choice === 'plain' || (choice === 'photo' && photoUri)) return { choice, photoUri };
    return { choice: findIllustration(choice).id, photoUri };
  } catch {
    return DEFAULT_BACKGROUND;
  }
}

async function loadBackground(
  scope: BackgroundScope,
  scheme: ColorSchemeName,
): Promise<BookshelfBackground> {
  try {
    const { settings } = createRepositories(await getDatabase());
    return parseBackground(scope, scheme, await settings.get(settingKey(scope, scheme)));
  } catch {
    return DEFAULT_BACKGROUND;
  }
}

async function loadBackgrounds(scope: BackgroundScope): Promise<BookshelfBackgrounds> {
  const [light, dark] = await Promise.all([
    loadBackground(scope, 'light'),
    loadBackground(scope, 'dark'),
  ]);
  // 已有照片也要补上排除标记，失败时保留原图并在下次启动重试。
  if (nativePhotos && (light.photoUri || dark.photoUri)) {
    await nativePhotos.excludeFromBackup().catch(() => {
      logger.warn('未能将主页背景照片目录排除在系统备份之外');
    });
  }
  return { light, dark };
}

export async function loadBookshelfBackgrounds(): Promise<BookshelfBackgrounds> {
  return loadBackgrounds('bookshelf');
}

export async function loadProfileBackgrounds(): Promise<BookshelfBackgrounds> {
  return loadBackgrounds('profile');
}

function removeCopy(file: File | null) {
  try {
    if (file?.exists) file.delete();
  } catch {
    // 清理失败不覆盖原来的保存结果。
  }
}

function isPickerCacheFile(source: File) {
  const parent = source.parentDirectory.uri;
  if (parent === new Directory(Paths.cache, 'ImagePicker').uri) return true;
  // 部分 iOS 宿主的缓存路径自带末尾斜线，选图器直接在缓存根目录生成 UUID 文件。
  return (
    parent === Paths.cache.uri &&
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.[a-z0-9]{1,10}$/i.test(source.name)
  );
}

async function importPhoto(source: File, destination: File) {
  const temporary = isPickerCacheFile(source);
  try {
    destination.parentDirectory.create({ idempotent: true, intermediates: true });
    await nativePhotos?.excludeFromBackup();
    await source.copy(destination);
    if (nativePhotos) {
      await nativePhotos.validatePhoto(destination.name);
    } else {
      // Expo Go 没有本地原生模块。
      const preview = await Image.loadAsync(destination.uri, { maxWidth: 96, maxHeight: 96 });
      preview.release();
    }
  } finally {
    if (temporary) removeCopy(source);
  }
}

/** 取消返回 null。新图可解码且设置写入成功后才删除旧副本。 */
async function changeBackground(
  scope: BackgroundScope,
  scheme: ColorSchemeName,
  action: BackgroundAction,
): Promise<BookshelfBackground | null> {
  const { settings } = createRepositories(await getDatabase());
  const key = settingKey(scope, scheme);
  const previous = parseBackground(scope, scheme, await settings.get(key));
  const oldFile = previous.photoUri ? new File(previous.photoUri) : null;
  let file = oldFile;
  let choice = previous.choice;

  try {
    if (action === 'pick') {
      // 保留竖图构图，避免 iOS 编辑器强制裁成方形。
      const result = await launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
      });
      if (result.canceled) return null;
      const source = new File(result.assets[0].uri);
      const extension = /^\.[a-z0-9]{1,10}$/i.test(source.extension) ? source.extension : '.jpg';
      file = new File(Paths.document, directoryName, createId(scheme) + extension);
      await importPhoto(source, file);
      choice = 'photo';
    } else if (action === 'remove') {
      file = null;
      if (choice === 'photo') choice = DEFAULT_BACKGROUND.choice;
    } else {
      choice = action === 'photo' && !file ? DEFAULT_BACKGROUND.choice : action;
    }

    await settings.set(key, JSON.stringify({ choice, fileName: file?.name }));
  } catch (error) {
    if (file !== oldFile) removeCopy(file);
    throw error;
  }
  if (file !== oldFile) removeCopy(oldFile);
  return { choice, photoUri: file?.uri ?? '' };
}

export async function changeBookshelfBackground(
  scheme: ColorSchemeName,
  action: BackgroundAction,
): Promise<BookshelfBackground | null> {
  return changeBackground('bookshelf', scheme, action);
}

export async function changeProfileBackground(
  scheme: ColorSchemeName,
  action: BackgroundAction,
): Promise<BookshelfBackground | null> {
  return changeBackground('profile', scheme, action);
}
