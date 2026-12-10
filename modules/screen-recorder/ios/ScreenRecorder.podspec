Pod::Spec.new do |s|
  s.name           = 'ScreenRecorder'
  s.version        = '1.0.0'
  s.summary        = 'Records a region of the app screen to an MP4 with ReplayKit.'
  s.description    = 'Local Expo module used to export the 3D replay as a video.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'ReplayKit', 'AVFoundation', 'CoreImage'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
