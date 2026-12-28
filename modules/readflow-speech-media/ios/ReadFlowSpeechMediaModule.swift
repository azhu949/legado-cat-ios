import AVFoundation
import ExpoModulesCore
import MediaPlayer

// 系统语音没有 AVPlayer。命令交给阅读页的朗读队列处理，由队列回写实际状态。
public class ReadFlowSpeechMediaModule: Module {
  private var targets: [(MPRemoteCommand, Any)] = []
  private var interruption: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("ReadFlowSpeechMedia")
    Events("onCommand")

    AsyncFunction("update") { (chapter: String, book: String, playing: Bool) in
      if self.targets.isEmpty {
        let center = MPRemoteCommandCenter.shared()
        self.bind(center.playCommand, "play")
        self.bind(center.pauseCommand, "pause")
        self.bind(center.togglePlayPauseCommand, "toggle")
        self.interruption = NotificationCenter.default.addObserver(
          forName: AVAudioSession.interruptionNotification,
          object: AVAudioSession.sharedInstance(), queue: .main
        ) { [weak self] notification in
          if let type = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
             type == AVAudioSession.InterruptionType.began.rawValue {
            self?.sendEvent("onCommand", ["action": "pause"])
          }
        }
      }
      MPNowPlayingInfoCenter.default().nowPlayingInfo = [
        MPMediaItemPropertyTitle: chapter,
        MPMediaItemPropertyArtist: book,
        MPNowPlayingInfoPropertyIsLiveStream: true,
        MPNowPlayingInfoPropertyPlaybackRate: playing ? 1.0 : 0.0
      ]
    }.runOnQueue(.main)

    AsyncFunction("clear") {
      self.clear()
    }.runOnQueue(.main)

    OnDestroy {
      DispatchQueue.main.async { self.clear() }
    }
  }

  private func bind(_ command: MPRemoteCommand, _ action: String) {
    command.isEnabled = true
    let token = command.addTarget { [weak self] _ in
      guard let self else { return .noSuchContent }
      self.sendEvent("onCommand", ["action": action])
      return .success
    }
    targets.append((command, token))
  }

  private func clear() {
    guard !targets.isEmpty else { return }
    for (command, token) in targets { command.removeTarget(token) }
    targets.removeAll()
    if let interruption { NotificationCenter.default.removeObserver(interruption) }
    interruption = nil
    MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
  }
}
