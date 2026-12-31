import ExpoModulesCore
import Foundation
import ImageIO

public class ReadFlowBookshelfModule: Module {
  private var backgroundDirectory: URL? {
    appContext?.config.documentDirectory?.appendingPathComponent("bookshelf-backgrounds", isDirectory: true)
  }

  public func definition() -> ModuleDefinition {
    Name("ReadFlowBookshelf")

    AsyncFunction("excludeFromBackup") { [weak self] in
      guard var directory = self?.backgroundDirectory else {
        throw CocoaError(.fileNoSuchFile)
      }
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try directory.setResourceValues(values)
    }

    // 直接从文件解码小图，避免校验时把照片写进图片加载器的磁盘缓存。
    AsyncFunction("validatePhoto") { [weak self] (fileName: String) in
      guard let directory = self?.backgroundDirectory,
            !fileName.contains("/"), fileName != ".", fileName != ".." else {
        throw CocoaError(.fileReadInvalidFileName)
      }
      let url = directory.appendingPathComponent(fileName, isDirectory: false)
      let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceThumbnailMaxPixelSize: 96
      ]
      guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
            CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) != nil else {
        throw CocoaError(.fileReadCorruptFile)
      }
    }
  }
}
