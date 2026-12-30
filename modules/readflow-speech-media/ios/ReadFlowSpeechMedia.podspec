Pod::Spec.new do |s|
  s.name = 'ReadFlowSpeechMedia'
  s.version = '1.0.0'
  s.summary = 'System media controls for LegadoCat narration'
  s.license = 'MIT'
  s.author = 'LegadoCat'
  s.homepage = 'https://github.com/azhu949/legado-cat-ios'
  s.source = { git: 'https://github.com/azhu949/legado-cat-ios.git' }
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.dependency 'SDWebImage', '~> 5.21.0'
  s.frameworks = 'MediaPlayer', 'AVFoundation', 'UIKit'
  s.source_files = '*.swift'
end
