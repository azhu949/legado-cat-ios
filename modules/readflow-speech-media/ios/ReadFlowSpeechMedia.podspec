Pod::Spec.new do |s|
  s.name = 'ReadFlowSpeechMedia'
  s.version = '1.0.0'
  s.summary = 'System media controls for ReadFlow narration'
  s.license = 'MIT'
  s.author = 'ReadFlow'
  s.homepage = 'https://github.com/azhu949/read-flow'
  s.source = { git: 'https://github.com/azhu949/read-flow.git' }
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.dependency 'SDWebImage', '~> 5.21.0'
  s.frameworks = 'MediaPlayer', 'AVFoundation', 'UIKit'
  s.source_files = '*.swift'
end
