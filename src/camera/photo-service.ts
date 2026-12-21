import { Directory, File, Paths } from 'expo-file-system';

/**
 * 所有采集照片统一放在应用文档目录下的 cat-dataset/ 中。
 * 按猫咪 id 分文件夹，便于后续导出和关联。
 */
function getDatasetRoot(): Directory {
  return new Directory(Paths.document, 'cat-dataset');
}

export function getCatDirectory(catId: string): Directory {
  return new Directory(getDatasetRoot(), catId);
}

/** 拍照后把临时照片复制到永久目录，返回永久路径。 */
export async function savePhotoToDirectory(
  catId: string,
  tempUri: string
): Promise<string> {
  const dir = getCatDirectory(catId);
  if (!dir.exists) {
    dir.create({ intermediates: true });
  }

  const filename = `${Date.now()}.jpg`;
  const destination = new File(dir, filename);
  const source = new File(tempUri);

  await source.copy(destination);
  return destination.uri;
}

/** 删除某张照片文件。 */
export function deletePhotoFile(uri: string): void {
  const file = new File(uri);
  if (file.exists) {
    file.delete();
  }
}

/** 删除某只猫的整个照片目录（删除猫咪时调用）。 */
export function deleteCatDirectory(catId: string): void {
  const dir = getCatDirectory(catId);
  if (dir.exists) {
    dir.delete();
  }
}

/** 删除整个 cat-dataset 目录（清除所有采集照片）。 */
export function clearAllPhotoFiles(): void {
  const root = getDatasetRoot();
  if (root.exists) {
    root.delete();
  }
}
