Pod::Spec.new do |s|
  s.name           = 'ReplayVideo'
  s.version        = '1.0.0'
  s.summary        = 'Renders the 3D replay of an activity to an MP4, offline.'
  s.description    = 'Local Expo module: map snapshots + Core Image frames + AVAssetWriter. No screen recording.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'CoreImage', 'MapKit', 'Photos'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
