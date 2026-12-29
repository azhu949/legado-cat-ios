import AVFoundation
import ExpoModulesCore
import MediaPlayer
import SDWebImage
import UIKit

private struct SpeechMediaInfo: Record {
  @Field var chapter: String = ""
  @Field var book: String = ""
  @Field var artworkUrl: String = ""
  @Field var chapterIndex: Int = 0
  @Field var chapterCount: Int = 0
  @Field var switching: Bool = false
  @Field var playing: Bool = false
  @Field var currentTime: Double = 0
  @Field var duration: Double = 0
}

// 系统语音没有 AVPlayer。命令交给阅读页的朗读队列处理，由队列回写实际状态。
public class ReadFlowSpeechMediaModule: Module {
  private var targets: [(MPRemoteCommand, Any)] = []
  private var audioObservers: [NSObjectProtocol] = []
  private var artwork: MPMediaItemArtwork?
  private var artworkKey: (book: String, url: String)?
  private var artworkRequest: SDWebImageCombinedOperation?
  private var artworkGeneration = 0

  public func definition() -> ModuleDefinition {
    Name("ReadFlowSpeechMedia")
    Events("onCommand", "onAudioInterruption")

    // 试听没有锁屏卡片，切章时也会禁用遥控。音频中断的生命周期只跟随订阅。
    OnStartObserving("onAudioInterruption") {
      let center = NotificationCenter.default
      let session = AVAudioSession.sharedInstance()
      self.audioObservers = [
        center.addObserver(forName: AVAudioSession.interruptionNotification,
                           object: session, queue: .main) { [weak self] notification in
          if let type = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
             type == AVAudioSession.InterruptionType.began.rawValue {
            self?.sendEvent("onAudioInterruption")
          }
        },
        center.addObserver(forName: AVAudioSession.routeChangeNotification,
                           object: session, queue: .main) { [weak self] notification in
          if let reason = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
             reason == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue {
            self?.sendEvent("onAudioInterruption")
          }
        }
      ]
    }

    OnStopObserving("onAudioInterruption") {
      self.stopObservingAudio()
    }

    AsyncFunction("update") { (info: SpeechMediaInfo) in
      self.update(info)
    }.runOnQueue(.main)

    AsyncFunction("clear") {
      self.clear()
    }.runOnQueue(.main)

    OnDestroy {
      self.stopObservingAudio()
      DispatchQueue.main.async { self.clear() }
    }
  }

  private func stopObservingAudio() {
    for observer in audioObservers { NotificationCenter.default.removeObserver(observer) }
    audioObservers.removeAll()
  }

  private func update(_ info: SpeechMediaInfo) {
    let center = MPRemoteCommandCenter.shared()
    if targets.isEmpty {
      bind(center.playCommand, "play")
      bind(center.pauseCommand, "pause")
      bind(center.togglePlayPauseCommand, "toggle")
      bind(center.nextTrackCommand, "next")
      bind(center.previousTrackCommand, "previous")
      bind(center.changePlaybackPositionCommand, "seek")
    }

    let ready = !info.switching
    let duration = info.duration.isFinite ? max(0, info.duration) : 0
    center.playCommand.isEnabled = ready
    center.pauseCommand.isEnabled = ready
    center.togglePlayPauseCommand.isEnabled = ready
    center.nextTrackCommand.isEnabled = ready && info.chapterIndex + 1 < info.chapterCount
    center.previousTrackCommand.isEnabled = ready && info.chapterIndex > 0
    center.changePlaybackPositionCommand.isEnabled = ready && duration > 0

    updateArtwork(book: info.book, rawUrl: info.artworkUrl)
    var item: [String: Any] = [
      MPMediaItemPropertyTitle: info.chapter,
      MPMediaItemPropertyArtist: info.book,
      MPNowPlayingInfoPropertyMediaType: MPNowPlayingInfoMediaType.audio.rawValue,
      MPNowPlayingInfoPropertyIsLiveStream: false,
      MPNowPlayingInfoPropertyPlaybackQueueIndex: info.chapterIndex,
      MPNowPlayingInfoPropertyPlaybackQueueCount: info.chapterCount,
      MPMediaItemPropertyPlaybackDuration: duration,
      MPNowPlayingInfoPropertyElapsedPlaybackTime: min(duration, max(0, info.currentTime)),
      MPNowPlayingInfoPropertyPlaybackRate: info.playing && ready ? 1.0 : 0.0
    ]
    item[MPMediaItemPropertyArtwork] = artwork
    MPNowPlayingInfoCenter.default().nowPlayingInfo = item
  }

  private func bind(_ command: MPRemoteCommand, _ action: String) {
    let token = command.addTarget { [weak self] event in
      guard let self, event.command.isEnabled else { return .noSuchContent }
      if let seek = event as? MPChangePlaybackPositionCommandEvent {
        self.sendEvent("onCommand", ["action": action, "seconds": seek.positionTime])
      } else {
        self.sendEvent("onCommand", ["action": action])
      }
      return .success
    }
    targets.append((command, token))
  }

  // 与 expo-image 共用缓存。同一本书换段、暂停、切章都复用已加载的封面。
  private func updateArtwork(book: String, rawUrl: String) {
    if artworkKey?.book == book && artworkKey?.url == rawUrl { return }
    resetArtwork()
    artworkKey = (book, rawUrl)
    artwork = makeArtwork(titleCover(book))

    guard let url = URL(string: rawUrl),
          let scheme = url.scheme?.lowercased(),
          ["file", "https", "http", "data"].contains(scheme) else { return }
    let generation = artworkGeneration
    artworkRequest = SDWebImageManager.shared.loadImage(
      with: url,
      options: [.decodeFirstFrameOnly],
      context: [
        .imageThumbnailPixelSize: CGSize(width: 768, height: 768),
        .imagePreserveAspectRatio: true
      ],
      progress: nil
    ) { [weak self] image, _, _, _, finished, _ in
      guard finished else { return }
      DispatchQueue.main.async {
        guard let self, self.artworkGeneration == generation else { return }
        self.artworkRequest = nil
        guard let image, var latest = MPNowPlayingInfoCenter.default().nowPlayingInfo else { return }
        self.artwork = self.makeArtwork(image)
        latest[MPMediaItemPropertyArtwork] = self.artwork
        MPNowPlayingInfoCenter.default().nowPlayingInfo = latest
      }
    }
  }

  private func makeArtwork(_ image: UIImage) -> MPMediaItemArtwork {
    MPMediaItemArtwork(boundsSize: image.size) { _ in image }
  }

  // 本地纯文本书和加载失败的图片也保留可识别的书名封面。
  private func titleCover(_ book: String) -> UIImage {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let size = CGSize(width: 512, height: 512)
    return UIGraphicsImageRenderer(size: size, format: format).image { context in
      UIColor(red: 0.13, green: 0.27, blue: 0.34, alpha: 1).setFill()
      context.fill(CGRect(origin: .zero, size: size))
      let style = NSMutableParagraphStyle()
      style.alignment = .center
      style.lineBreakMode = .byTruncatingTail
      let attributes: [NSAttributedString.Key: Any] = [
        .font: UIFont.systemFont(ofSize: 54, weight: .semibold),
        .foregroundColor: UIColor.white,
        .paragraphStyle: style
      ]
      let title = (book.isEmpty ? "ReadFlow" : book) as NSString
      let bounds = CGSize(width: 416, height: 320)
      let options: NSStringDrawingOptions = [.usesLineFragmentOrigin, .truncatesLastVisibleLine]
      let height = title.boundingRect(with: bounds, options: options, attributes: attributes, context: nil).height
      let rect = CGRect(x: 48, y: (size.height - min(bounds.height, height)) / 2,
                        width: bounds.width, height: bounds.height)
      title.draw(with: rect, options: options, attributes: attributes, context: nil)
    }
  }

  private func resetArtwork() {
    artworkGeneration += 1
    artworkRequest?.cancel()
    artworkRequest = nil
    artworkKey = nil
    artwork = nil
  }

  private func clear() {
    guard !targets.isEmpty else { return }
    for (command, token) in targets {
      command.removeTarget(token)
      command.isEnabled = false
    }
    targets.removeAll()
    resetArtwork()
    MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
  }
}
