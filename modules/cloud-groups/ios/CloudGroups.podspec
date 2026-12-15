Pod::Spec.new do |s|
  s.name           = 'CloudGroups'
  s.version        = '1.0.0'
  s.summary        = 'Group expeditions over the CloudKit public database.'
  s.description    = 'Local Expo module: creates/joins expeditions and syncs each member’s name, avatar and climbed altitude. Never routes or locations.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CloudKit', 'UIKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
